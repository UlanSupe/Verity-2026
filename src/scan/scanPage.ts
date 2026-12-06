import * as db from '../data/db';
import type { PageRow } from '../data/db';
import { diffFacts } from '../engine/conflicts';
import { extractFacts } from '../engine/facts';
import { parsePage } from '../engine/parse';
import { computeSignals, scoreFrom } from '../engine/score';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';
import * as twg from '../sources/twg';
import type { PageEvidence } from '../types';

export type ScanDeps = {
  cloudId: string;
  getPage: typeof confluence.getPage;
  getIssues: typeof jira.getIssues;
  isUserActive: typeof jira.isUserActive;
  getPageGraph: typeof twg.getPageGraph;
  enqueue: (ids: string[]) => Promise<void>;
  db: Pick<typeof db, 'getSettings' | 'getPages' | 'upsertPage' | 'replaceFacts' | 'factsMatching' | 'syncConflicts'
    | 'conflictsForPage' | 'replaceLinks' | 'replaceSignals'>;
};

/** Signals whose evidence comes from page↔issue links: the UI says where the link was found. */
const LINK_KINDS = new Set(['linked-work-abandoned', 'drift', 'dead-reference']);

const otherSide = (pageId: string, c: { pageA: string; pageB: string }) => (c.pageA === pageId ? c.pageB : c.pageA);

/** Recompute everything Verity knows about one page and store it. */
export async function scanPage(pageId: string, deps: ScanDeps, now = new Date()): Promise<PageRow> {
  const [page, settings, [existing]] = await Promise.all([deps.getPage(pageId), deps.db.getSettings(), deps.db.getPages([pageId])]);
  const kept = {
    verifiedBy: existing?.verifiedBy ?? null, verifiedAt: existing?.verifiedAt ?? null, supersededBy: existing?.supersededBy ?? null,
  };
  // The row must exist before conflicts are read back: they are joined with page titles.
  const base: PageRow = {
    pageId, spaceKey: page.spaceKey, title: page.title, url: page.url, lastModified: page.lastModified, ownerId: page.ownerId,
    trustScore: existing?.trustScore ?? null, status: existing?.status ?? null, ...kept, scannedAt: existing?.scannedAt ?? null,
  };
  await deps.db.upsertPage(base);

  // Facts and conflicts.
  const parsed = parsePage(page.storage);
  const facts = extractFacts(parsed, page.title);
  await deps.db.replaceFacts(pageId, facts);
  const before = new Set((await deps.db.conflictsForPage(pageId)).map((c) => otherSide(pageId, c)));
  const others = await deps.db.factsMatching(facts.map(({ subject, attribute }) => ({ subject, attribute })));
  await deps.db.syncConflicts(pageId, diffFacts(pageId, facts, others), now);
  const conflicts = await deps.db.conflictsForPage(pageId);
  const after = new Set(conflicts.map((c) => otherSide(pageId, c)));
  // Pages whose conflict set changed need their own score refreshed (once: unchanged pairs don't re-enqueue).
  const changed = [...new Set([...before, ...after])].filter((id) => before.has(id) !== after.has(id));
  if (changed.length) await deps.enqueue(changed);

  // Links: keys in the page text plus what Teamwork Graph knows.
  const graph = await deps.getPageGraph(pageId, deps.cloudId);
  const issueKeys = [...new Set([...parsed.jiraKeys, ...(graph?.issueKeys ?? [])])];
  await deps.db.replaceLinks(pageId, issueKeys);
  const [linkedIssues, ownerActive, superseded] = await Promise.all([
    issueKeys.length ? deps.getIssues(issueKeys) : Promise.resolve([]),
    deps.isUserActive(page.ownerId ?? page.authorId),
    kept.supersededBy ? deps.db.getPages([kept.supersededBy]) : Promise.resolve([]),
  ]);

  const evidence: PageEvidence = {
    pageId, lastModified: page.lastModified, ownerActive, linkedIssues,
    conflicts: conflicts.map((c) => {
      const mineIsA = c.pageA === pageId;
      return {
        otherTitle: mineIsA ? c.titleB : c.titleA, otherLastModified: mineIsA ? c.lastModifiedB : c.lastModifiedA,
        subject: c.subject, attribute: c.attribute, mine: mineIsA ? c.valueA : c.valueB, theirs: mineIsA ? c.valueB : c.valueA, state: c.state,
      };
    }),
    supersededBy: superseded[0] ? { pageId: superseded[0].pageId, title: superseded[0].title } : null,
    verifiedAt: kept.verifiedAt,
    source: graph ? 'twg' : 'text',
  };
  const signals = computeSignals(evidence, now, settings).map((s) =>
    (LINK_KINDS.has(s.kind) ? { ...s, evidence: { ...s.evidence, source: evidence.source } } : s));
  await deps.db.replaceSignals(pageId, signals);

  const { score, status } = scoreFrom(signals);
  const row: PageRow = { ...base, trustScore: score, status, scannedAt: now };
  await deps.db.upsertPage(row);
  return row;
}
