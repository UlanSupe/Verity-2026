import { redactConflicts } from '../access/visibility';
import * as db from '../data/db';
import { cloudIdOf, enqueuePages } from '../scan/handlers';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';
import type { ConflictState } from '../types';
import { getTrustedContext } from './context';
import { createFixTask, recordVerdict, type ServiceDeps } from './service';

type Payload = Record<string, unknown> & { context?: { cloudId?: string } };
type InvocationContext = { accountId?: string; principal?: { accountId?: string }; cloudId?: string } | undefined;

/** The caller always comes from the invocation context: an action input could be spoofed by the agent. */
export function accountIdOf(_payload: unknown, context: InvocationContext): string {
  const id = context?.accountId ?? context?.principal?.accountId;
  if (!id) throw new Error('Verity actions need a signed-in user');
  return id;
}

export const serviceDeps = (cloudId: string): ServiceDeps => ({
  canEdit: confluence.canEdit, isUserActive: jira.isUserActive, isAssignable: jira.isAssignable, createIssue: jira.createIssue,
  enqueue: (ids) => enqueuePages(ids, cloudId), db,
});

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

async function respond(fn: () => Promise<Record<string, unknown>>) {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export const getTrustedContextAction = (payload: Payload) => respond(async () => {
  const query = str(payload.query);
  if (!query) throw new Error('query is required');
  return { results: await getTrustedContext(query, str(payload.spaceKey)) };
});

export const getPageTrustAction = (payload: Payload) => respond(async () => {
  const pageId = str(payload.pageId);
  if (!pageId) throw new Error('pageId is required');
  if (!(await confluence.visiblePageIds([pageId])).has(pageId)) throw new Error(`Page ${pageId} not found`);
  const [row] = await db.getPages([pageId]);
  if (!row) return { pageId, status: 'unscanned' };
  const conflicts = await db.conflictsForPage(pageId);
  const visible = await confluence.visiblePageIds([...new Set(conflicts.flatMap((c) => [c.pageA, c.pageB]))]);
  return { page: row, signals: await db.getSignals(pageId), conflicts: redactConflicts(conflicts, visible, pageId) };
});

export const listConflictsAction = (payload: Payload) => respond(async () => {
  const spaceKey = str(payload.spaceKey);
  if (!spaceKey) throw new Error('spaceKey is required');
  const state = (str(payload.state) ?? 'open') as ConflictState;
  const rows = await db.conflictsForSpace(spaceKey, state);
  const visible = await confluence.visiblePageIds([...new Set(rows.flatMap((c) => [c.pageA, c.pageB]))]);
  return { conflicts: redactConflicts(rows, visible) };
});

export const recordVerdictAction = (payload: Payload, context?: InvocationContext) => respond(async () => {
  const conflictId = Number(payload.conflictId);
  const verdict = str(payload.verdict);
  if (!Number.isInteger(conflictId)) throw new Error('conflictId must be an integer');
  if (verdict !== 'confirmed' && verdict !== 'dismissed') throw new Error('verdict must be "confirmed" or "dismissed"');
  await recordVerdict(conflictId, verdict, accountIdOf(payload, context), serviceDeps(cloudIdOf(payload, context)));
  return { conflictId, verdict };
});

export const createFixTaskAction = (payload: Payload, context?: InvocationContext) => respond(async () => {
  const pageId = str(payload.pageId);
  if (!pageId) throw new Error('pageId is required');
  return { issue: await createFixTask(pageId, accountIdOf(payload, context), str(payload.projectKey), serviceDeps(cloudIdOf(payload, context))) };
});
