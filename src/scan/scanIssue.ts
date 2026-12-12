import * as db from '../data/db';
import { diffFacts } from '../engine/conflicts';
import { extractFacts } from '../engine/facts';
import { findAgentInstructions } from '../engine/injection';
import { parsePage } from '../engine/parse';
import { isAbandoned } from '../engine/score';
import { adfToStorage } from '../sources/adf';
import * as jira from '../sources/jira';

export type IssueScanDeps = {
  getIssueForFacts: typeof jira.getIssueForFacts;
  getSettings: typeof db.getSettings;
  enqueue: (ids: string[]) => Promise<void>;
  publishStaleDocs: typeof jira.publishStaleDocs;
  db: Pick<typeof db, 'getPages' | 'upsertPageMeta' | 'removePage' | 'replaceFacts' | 'factsMatching' | 'syncConflicts' | 'conflictsForPage'>;
};

/** Pages no longer stale because of this issue leave its panel list; their own scan only sees conflicts that still exist. */
async function withdraw(deps: IssueScanDeps, key: string, pageIds: string[]): Promise<void> {
  for (const p of pageIds.filter((p) => !p.startsWith('jira:')))
    await deps.publishStaleDocs(key, p, null).catch((err) => console.warn(`verity: withdrawing ${p} from ${key} failed`, err));
}

const MAX_AGE_MS = 90 * 86_400_000;
const otherSide = (id: string, c: { pageA: string; pageB: string }) => (c.pageA === id ? c.pageB : c.pageA);

/**
 * A finished Jira issue as a fact source, stored as the pseudo-page "jira:KEY". It is never scored itself: it only
 * makes pages edited before it was resolved the older side of a conflict. An issue that no longer qualifies is forgotten.
 */
export async function scanIssue(id: string, deps: IssueScanDeps, now = new Date()): Promise<void> {
  const key = id.slice('jira:'.length);
  const [issue, settings, [previous]] = await Promise.all([deps.getIssueForFacts(key), deps.getSettings(), deps.db.getPages([id])]);
  if (!issue) return; // Jira unreachable: keep what is stored rather than wipe every issue.
  const mapped = Object.values(settings.projectBySpace);
  const counts = !issue.gone && issue.done && !isAbandoned(issue.resolution ?? null)
    && (!issue.resolvedAt || now.getTime() - issue.resolvedAt.getTime() <= MAX_AGE_MS) // same window as the sweep's JQL
    && (!mapped.length || mapped.includes(issue.project ?? ''));
  if (!counts) {
    const dependents = await deps.db.removePage(id);
    if (dependents.length) await deps.enqueue(dependents);
    if (!issue.gone) await withdraw(deps, key, dependents); // a deleted issue has no panel left
    return;
  }
  const lastModified = issue.resolvedAt ?? now;
  const storage = adfToStorage(issue.description);
  // Issue text is untrusted: text addressed to AI agents gives no facts, and its summary never reaches an agent as a title.
  const addressesAgents = findAgentInstructions(adfToStorage({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: issue.summary ?? '' }] }] }) + storage).length > 0;
  await deps.db.upsertPageMeta({
    pageId: id, spaceKey: `jira:${issue.project}`,
    title: addressesAgents ? `${key} (summary withheld: addressed to AI agents)` : `${key}: ${issue.summary}`, url: issue.url ?? '',
    lastModified, ownerId: null, version: null, lastEditorId: null,
  });
  // A summary often states the new value ("Move fx-rates to port 7204"); that is not a release page, whose facts the
  // extractor scopes to the page. Tokens with digits leave the title.
  const title = (issue.summary ?? '').replace(/\S*\d\S*/g, ' ');
  const facts = addressesAgents ? [] : extractFacts(parsePage(storage), title);
  await deps.db.replaceFacts(id, facts);
  const before = new Set((await deps.db.conflictsForPage(id)).map((c) => otherSide(id, c)));
  // Issues are compared with pages only: two issues disagreeing says nothing about any page.
  const others = (await deps.db.factsMatching(facts.map(({ subject, attribute }) => ({ subject, attribute }))))
    .filter((f) => !f.pageId.startsWith('jira:'));
  await deps.db.syncConflicts(id, diffFacts(id, facts, others), now);
  const after = new Set((await deps.db.conflictsForPage(id)).map((c) => otherSide(id, c)));
  // The pages' scores change when their conflict set changes, or when the resolution date (which side is older) moved.
  const moved = !!previous && previous.lastModified.getTime() !== lastModified.getTime();
  const changed = [...new Set([...before, ...after])].filter((p) => moved || before.has(p) !== after.has(p));
  if (changed.length) await deps.enqueue(changed);
  await withdraw(deps, key, [...before].filter((p) => !after.has(p)));
}
