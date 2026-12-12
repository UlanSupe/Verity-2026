import { readableSignals, redactConflicts } from '../access/visibility';
import * as db from '../data/db';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';
import * as twg from '../sources/twg';
import { NotFound } from './service';

export type ReadDeps = {
  visiblePageIds: typeof confluence.visiblePageIds;
  canEdit: typeof confluence.canEdit;
  canBrowse: typeof jira.canBrowse;
  getPageGraph: typeof twg.getPageGraph;
  enqueue: (ids: string[]) => Promise<void>;
  db: Pick<typeof db, 'getPages' | 'conflictsForPage' | 'getSignals' | 'twgLinksFor' | 'replaceTwgLinks' | 'getSettings'>;
};

const STALE_MS = 10 * 60_000;
const sameKeys = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** What the caller may know about one page's trust. A page they cannot open is "not found". */
const NOT_SCORED = { row: null, replacement: null, signals: [], conflicts: [], canEdit: false, contributorIds: [] as string[] };

export async function pageTrust(pageId: string, accountId: string, cloudId: string, deps: ReadDeps,
  opts: { spaceKey?: string; contentType?: string } = {}) {
  // Verity scores pages only; a blog post's byline says "not scanned" and nothing is queued.
  if (opts.contentType && opts.contentType !== 'page') return NOT_SCORED;
  if (!pageId || !(await deps.visiblePageIds([pageId])).has(pageId)) throw new NotFound(`Page ${pageId} not found`);

  // Teamwork Graph needs a user, so its links are refreshed here, as the viewer; the queue scan reads them from storage.
  // ponytail: a graph that empties out (null) keeps the old links until it returns something again.
  const graph = await deps.getPageGraph(pageId, cloudId);
  const linksChanged = !!graph && !sameKeys(graph.issueKeys, await deps.db.twgLinksFor(pageId));
  if (graph && linksChanged) await deps.db.replaceTwgLinks(pageId, graph.issueKeys);

  const [row] = await deps.db.getPages([pageId]);
  // First visit before the sweep, new links to score, or a score old enough that linked issues may have changed
  // (Jira events reach the Jira installation, which cannot write this database).
  const stale = !row?.scannedAt || Date.now() - row.scannedAt.getTime() > STALE_MS;
  if ((!row || linksChanged || stale) && await inScope(opts.spaceKey, deps)) await deps.enqueue([pageId]);
  if (!row) return NOT_SCORED;

  const conflicts = await deps.db.conflictsForPage(pageId);
  const visible = await deps.visiblePageIds([...new Set([
    ...conflicts.flatMap((c) => [c.pageA, c.pageB]), ...(row.supersededBy ? [row.supersededBy] : []),
  ])]);
  const [replacement] = row.supersededBy && visible.has(row.supersededBy) ? await deps.db.getPages([row.supersededBy]) : [];
  // The fix task's key is Jira data: only for readers who can open the issue.
  const fixKeys = [row.fixTaskKey, row.verifiedBy?.startsWith('fix:') ? row.verifiedBy.slice(4) : null].filter((k): k is string => !!k);
  const fixOk = fixKeys.length ? await deps.canBrowse(fixKeys) : new Set<string>();
  return {
    row: {
      ...row,
      fixTaskKey: row.fixTaskKey && fixOk.has(row.fixTaskKey) ? row.fixTaskKey : null,
      verifiedBy: row.verifiedBy?.startsWith('fix:') && !fixOk.has(row.verifiedBy.slice(4)) ? 'fix' : row.verifiedBy,
    },
    replacement: replacement ? { title: replacement.title, url: replacement.url } : null,
    signals: await readableSignals(await deps.db.getSignals(pageId), deps.canBrowse),
    conflicts: redactConflicts(conflicts, visible, pageId),
    canEdit: await deps.canEdit(pageId, accountId),
    // Teamwork Graph's contributors, read as the viewer: people to ask besides the owner.
    contributorIds: graph?.contributorIds ?? [],
  };
}


/** Spaces the admin left out are not scanned on view either. An unknown space (agent calls) is let through. */
async function inScope(spaceKey: string | undefined, deps: ReadDeps): Promise<boolean> {
  if (!spaceKey) return true;
  const { spaces } = await deps.db.getSettings();
  return spaces === 'all' || spaces.includes(spaceKey);
}
