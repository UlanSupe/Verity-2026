import { Queue } from '@forge/events';
import * as db from '../data/db';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';
import { scanIssue, type IssueScanDeps } from './scanIssue';
import { scanPage, type ScanDeps } from './scanPage';

const BATCH = 25;
const MAX_PAGES = 2000;
const queue = new Queue({ key: 'scan-queue' });

type Ctx = { cloudId?: string; installContext?: string; context?: { cloudId?: string } } | undefined;

export const toBatches = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

/** Forge passes the site id in different places depending on the module kind. */
export function cloudIdOf(event: Ctx, context?: Ctx): string {
  for (const c of [event, context]) {
    const id = c?.context?.cloudId ?? c?.cloudId ?? /site\/([^/]+)$/.exec(c?.installContext ?? '')?.[1];
    if (id) return id;
  }
  return '';
}

/**
 * Forge SQL is per installation: the Jira installation of this app has its own, empty database.
 * All data lives in the Confluence installation; the Jira one never scans.
 */
export const isJiraInstallation = (event: Ctx, context?: Ctx) =>
  /^ari:cloud:jira:/.test(context?.installContext ?? event?.installContext ?? '');

export async function enqueuePages(ids: string[], cloudId: string): Promise<void> {
  // A push takes at most 50 events.
  for (const events of toBatches(toBatches(ids, BATCH), 50)) {
    await queue.push(events.map((pageIds) => ({ body: { pageIds, cloudId } })));
  }
}

/** A full sweep in the queue consumer (900 s): pages, gone pages and finished Jira issues. */
export const requestSweep = (cloudId: string) => queue.push([{ body: { sweep: true, cloudId } }]);

export const realDeps = (cloudId: string): ScanDeps => ({
  getPage: confluence.getPage,
  publishDocs: jira.publishDocs,
  publishStaleDocs: jira.publishStaleDocs,
  getIssues: jira.getIssues,
  isUserActive: jira.isUserActive,
  projectKeys: jira.projectKeys,
  enqueue: (ids) => enqueuePages(ids, cloudId),
  db,
});

const issueDeps = (cloudId: string): IssueScanDeps => ({
  getIssueForFacts: jira.getIssueForFacts,
  publishStaleDocs: jira.publishStaleDocs,
  getSettings: db.getSettings,
  enqueue: (ids) => enqueuePages(ids, cloudId),
  db,
});

async function inScope(spaceKey: string | undefined): Promise<boolean> {
  const { spaces } = await db.getSettings();
  return spaces === 'all' || (!!spaceKey && spaces.includes(spaceKey));
}

async function fullSweep(cloudId: string): Promise<void> {
  await db.migrate();
  const { spaces, projectBySpace } = await db.getSettings();
  const ids: string[] = [];
  const known = await db.allPageIds();
  for (const key of spaces === 'all' ? await confluence.listSpaceKeys() : spaces) {
    for await (const id of confluence.listPageIds(key)) {
      ids.push(id);
      if (ids.length >= MAX_PAGES) break;
    }
    if (ids.length >= MAX_PAGES) break;
  }
  // Finished Jira issues are fact sources too. Jira unreachable (null): the stored issues are rescanned like gone
  // pages below, and scanIssue keeps them while it cannot reach Jira.
  const mapped = Object.values(projectBySpace);
  const issues = await jira.doneIssueKeys(mapped.length ? [...new Set(mapped)] : null);
  ids.push(...(issues ?? []).map((k) => `jira:${k}`));
  // Pages Verity knows that are no longer listed (trashed, deleted, archived): their scan finds them gone and forgets them.
  // Trash/delete triggers would need the write:confluence-content scope, so removal waits for this sweep.
  const listed = new Set(ids);
  const gone = known.filter((id) => !listed.has(id));
  await db.resetScanProgress(ids.length + gone.length);
  await enqueuePages([...ids, ...gone], cloudId);
}

// ---------- Forge handlers ----------
export async function onPageChange(event: { content?: { id?: string | number; space?: { key?: string } } } & Ctx, context?: Ctx) {
  const id = event.content?.id;
  if (id && (await inScope(event.content?.space?.key))) await enqueuePages([String(id)], cloudIdOf(event, context));
}

/** Install triggers cannot run long: the sweep itself runs in the queue consumer (900 s). */
export async function onInstall(event: Ctx, context?: Ctx) {
  if (isJiraInstallation(event, context)) return;
  await requestSweep(cloudIdOf(event, context));
}

export async function dailySweep(event: Ctx, context?: Ctx) {
  if (isJiraInstallation(event, context)) return;
  await fullSweep(cloudIdOf(event, context));
}

export async function scanConsumer(event: { body: { pageIds?: string[]; sweep?: boolean; cloudId: string } }, context?: { installContext?: string; installation?: unknown }) {
  if (event.body.sweep) return fullSweep(event.body.cloudId);
  const pageIds = event.body.pageIds ?? [];
  await db.migrate();
  const deps = realDeps(event.body.cloudId);
  for (const id of pageIds) {
    try {
      if (id.startsWith('jira:')) await scanIssue(id, issueDeps(event.body.cloudId));
      else await scanPage(id, deps);
    } catch (e) {
      // One broken or deleted page must not stop the batch.
      console.error(`verity: scan of page ${id} failed`, e);
    }
  }
  await db.addScanDone(pageIds.length);
}
