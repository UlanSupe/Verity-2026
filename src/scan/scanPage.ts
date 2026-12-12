import * as db from '../data/db';
import type { PageRow } from '../data/db';
import { diffFacts } from '../engine/conflicts';
import { extractFacts, uncheckedClaims } from '../engine/facts';
import { findAgentInstructions } from '../engine/injection';
import { parsePage } from '../engine/parse';
import { computeSignals, isAbandoned, scoreFrom } from '../engine/score';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';
import type { PageEvidence } from '../types';

export type ScanDeps = {
  getPage: typeof confluence.getPage;
  getIssues: typeof jira.getIssues;
  isUserActive: typeof jira.isUserActive;
  projectKeys: typeof jira.projectKeys;
  publishDocs: typeof jira.publishDocs;
  publishStaleDocs: typeof jira.publishStaleDocs;
  enqueue: (ids: string[]) => Promise<void>;
  db: Pick<typeof db, 'getSettings' | 'getPages' | 'upsertPageMeta' | 'setPageScore' | 'removePage' | 'replaceFacts' | 'factsMatching'
    | 'syncConflicts' | 'conflictsForPage' | 'replaceLinks' | 'replaceSignals' | 'twgLinksFor' | 'adoptVerifiedVersion'
    | 'setVerified' | 'setFixTask'>;
};

/** Signals whose evidence comes from page↔issue links: the UI says where the link was found. */
const LINK_KINDS = new Set(['linked-work-abandoned', 'drift', 'dead-reference']);

const otherSide = (pageId: string, c: { pageA: string; pageB: string }) => (c.pageA === pageId ? c.pageB : c.pageA);

/** Recompute everything Verity knows about one page and store it. A deleted or trashed page is forgotten (returns null). */
export async function scanPage(pageId: string, deps: ScanDeps, now = new Date()): Promise<PageRow | null> {
  const [page, settings, [previous]] = await Promise.all([deps.getPage(pageId), deps.db.getSettings(), deps.db.getPages([pageId])]);
  if (!page) {
    const dependents = await deps.db.removePage(pageId);
    if (dependents.length) await deps.enqueue(dependents);
    return null;
  }
  // The row must exist before conflicts are read back: they are joined with page titles.
  const { spaceKey, title, url, lastModified, ownerId, version, lastEditorId } = page;
  await deps.db.upsertPageMeta({ pageId, spaceKey, title, url, lastModified, ownerId, version, lastEditorId });
  const [stored] = await deps.db.getPages([pageId]);
  const legacyVerification = !!stored?.verifiedAt && stored.verifiedVersion == null && version != null;
  if (legacyVerification) await deps.db.adoptVerifiedVersion(pageId, version!);

  // Facts and conflicts.
  const parsed = parsePage(page.storage);
  // A page that addresses AI agents contributes no facts: it must not be able to make a correct page look stale.
  const agentInstructions = findAgentInstructions(page.storage);
  const facts = agentInstructions.length ? [] : extractFacts(parsed, page.title);
  await deps.db.replaceFacts(pageId, facts);
  const before = new Set((await deps.db.conflictsForPage(pageId)).map((c) => otherSide(pageId, c)));
  const others = await deps.db.factsMatching(facts.map(({ subject, attribute }) => ({ subject, attribute })));
  await deps.db.syncConflicts(pageId, diffFacts(pageId, facts, others), now);
  const conflicts = await deps.db.conflictsForPage(pageId);
  const after = new Set(conflicts.map((c) => otherSide(pageId, c)));
  // Pages whose conflict set changed need their own score refreshed (once: unchanged pairs don't re-enqueue).
  // After an edit every conflicting page does: which side is older (and penalized) may have flipped.
  const edited = !!previous && previous.lastModified.getTime() !== page.lastModified.getTime();
  const changed = [...new Set([...before, ...after])].filter((id) => edited ? after.has(id) || before.has(id) : before.has(id) !== after.has(id));
  if (changed.length) await deps.enqueue(changed);

  // Links: keys in the page text that name a real Jira project (not UTF-8 or SHA-256), plus stored Teamwork Graph links.
  const [twgKeys, projects] = await Promise.all([deps.db.twgLinksFor(pageId), deps.projectKeys()]);
  const textKeys = projects ? parsed.jiraKeys.filter((k) => projects.has(k.slice(0, k.lastIndexOf('-')))) : parsed.jiraKeys;
  const issueKeys = [...new Set([...textKeys, ...twgKeys])];
  const previousKeys = await deps.db.replaceLinks(pageId, issueKeys);
  const fixKey = stored?.fixTaskKey ?? null;
  const [linkedIssues, ownerActive, fixIssues] = await Promise.all([
    issueKeys.length ? deps.getIssues(issueKeys) : Promise.resolve([]),
    deps.isUserActive(page.ownerId ?? page.authorId),
    // The fix task is fetched on its own: it is not a linked issue (no drift, no Jira panel entry).
    fixKey ? deps.getIssues([fixKey]) : Promise.resolve(null),
  ]);

  // Closing the fix task as done is a person saying the page was reviewed: it verifies this version.
  let verification = {
    verifiedAt: stored?.verifiedAt ?? null, verifiedBy: stored?.verifiedBy ?? null,
    verifiedVersion: legacyVerification ? version : stored?.verifiedVersion ?? null,
  };
  let openFixTask: string | null = null;
  const fix = fixIssues?.[0];
  if (fixKey && fix) {
    if (fix.exists && !fix.done) openFixTask = fixKey;
    else {
      const at = fix.resolvedAt ?? now;
      // A person's own verification made after the task closed is newer evidence: it stays.
      const newerByHand = !!stored?.verifiedAt && stored.verifiedAt > at;
      if (fix.exists && !isAbandoned(fix.resolution) && !newerByHand) {
        const by = fix.assigneeId ?? `fix:${fixKey}`;
        // Edited after the task closed: the person reviewed the version before that edit, not this one.
        const reviewed = version != null && page.lastModified > at ? version - 1 : version;
        verification = { verifiedAt: at, verifiedBy: by, verifiedVersion: reviewed };
        await deps.db.setVerified(pageId, by, at, reviewed);
      }
      await deps.db.setFixTask(pageId, null);
    }
  }

  const evidence: PageEvidence = {
    pageId, lastModified: page.lastModified, ownerActive, linkedIssues,
    conflicts: conflicts.map((c) => {
      const mineIsA = c.pageA === pageId;
      return {
        otherPageId: mineIsA ? c.pageB : c.pageA, otherLastModified: mineIsA ? c.lastModifiedB : c.lastModifiedA,
        subject: c.subject, attribute: c.attribute, mine: mineIsA ? c.valueA : c.valueB, theirs: mineIsA ? c.valueB : c.valueA, state: c.state,
      };
    }),
    supersededBy: stored?.supersededBy ? { pageId: stored.supersededBy } : null,
    ...verification,
    version,
    openFixTask,
    source: twgKeys.length ? 'twg' : 'text',
    agentInstructions,
    uncheckedClaims: agentInstructions.length ? [] : uncheckedClaims(parsed.text),
  };
  const signals = computeSignals(evidence, now, settings).map((s) =>
    (LINK_KINDS.has(s.kind) ? { ...s, evidence: { ...s.evidence, source: evidence.source } } : s));
  await deps.db.replaceSignals(pageId, signals);

  const { score, status } = scoreFrom(signals);
  console.log(`verity: scanned ${pageId} → ${score} ${status}; text keys ${parsed.jiraKeys.join(',') || '-'}, projects ${projects ? projects.size : 'unknown'}, `
    + `linked ${issueKeys.join(',') || '-'}, issues ${linkedIssues ? linkedIssues.map((i) => `${i.key}:${i.exists ? i.resolution ?? 'open' : 'missing'}`).join(',') : 'Jira unavailable'}`
    + `; edited ${page.lastModified.toISOString()}, conflicts ${evidence.conflicts.map((c) => `${c.otherPageId}@${new Date(c.otherLastModified).toISOString()}:${c.state}`).join(',') || '-'}`);
  await deps.db.setPageScore(pageId, score, status, now);
  // The Jira panel's copy: on issues that exist (not on dead or unknown keys), withdrawn from issues no longer linked.
  // Best effort: a failure leaves the panel stale until the next scan, never fails the scan.
  const entry = { pageId, trustScore: score, status };
  const publish = [
    ...(linkedIssues ?? []).filter((i) => i.exists).map((i) => [i.key, entry] as const),
    ...previousKeys.filter((k) => !issueKeys.includes(k)).map((k) => [k, null] as const),
  ];
  for (const [key, e] of publish)
    await deps.publishDocs(key, pageId, e).catch((err) => console.warn(`verity: publishing to ${key} failed`, err));
  // Finished issues this page is older than and still disagrees with list it on the issue; others withdraw it.
  const stale = new Map(evidence.conflicts
    .filter((c) => c.otherPageId.startsWith('jira:') && c.state !== 'dismissed' && page.lastModified < c.otherLastModified)
    .map((c) => [c.otherPageId.slice(5), { pageId, attribute: c.attribute, subject: c.subject }] as const));
  const withdrawn = [...before].filter((id) => id.startsWith('jira:') && !stale.has(id.slice(5))).map((id) => [id.slice(5), null] as const);
  for (const [key, e] of [...stale, ...withdrawn])
    await deps.publishStaleDocs(key, pageId, e).catch((err) => console.warn(`verity: publishing stale docs to ${key} failed`, err));
  return { ...stored!, trustScore: score, status, scannedAt: now };
}
