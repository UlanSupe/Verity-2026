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
  db: Pick<typeof db, 'getPages' | 'conflictsForPage' | 'getSignals' | 'twgLinksFor' | 'replaceTwgLinks'>;
};

const STALE_MS = 10 * 60_000;
const sameKeys = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** What the caller may know about one page's trust. A page they cannot open is "not found". */
export async function pageTrust(pageId: string, accountId: string, cloudId: string, deps: ReadDeps) {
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
  if (!row || linksChanged || stale) await deps.enqueue([pageId]);
  if (!row) return { row: null, replacement: null, signals: [], conflicts: [], canEdit: false };

  const conflicts = await deps.db.conflictsForPage(pageId);
  const visible = await deps.visiblePageIds([...new Set([
    ...conflicts.flatMap((c) => [c.pageA, c.pageB]), ...(row.supersededBy ? [row.supersededBy] : []),
  ])]);
  const [replacement] = row.supersededBy && visible.has(row.supersededBy) ? await deps.db.getPages([row.supersededBy]) : [];
  return {
    row,
    replacement: replacement ? { title: replacement.title, url: replacement.url } : null,
    signals: await readableSignals(await deps.db.getSignals(pageId), deps.canBrowse),
    conflicts: redactConflicts(conflicts, visible, pageId),
    canEdit: await deps.canEdit(pageId, accountId),
  };
}

