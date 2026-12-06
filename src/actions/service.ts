import * as db from '../data/db';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';

export class Forbidden extends Error {
  constructor(what = 'this page') {
    super(`Forbidden: you need edit permission on ${what}`);
  }
}
export class NotFound extends Error {}

export type ServiceDeps = {
  canEdit: typeof confluence.canEdit;
  isUserActive: typeof jira.isUserActive;
  isAssignable: typeof jira.isAssignable;
  createIssue: typeof jira.createIssue;
  enqueue: (ids: string[]) => Promise<void>;
  db: Pick<typeof db, 'getPages' | 'upsertPage' | 'getConflict' | 'setConflictState' | 'getSignals' | 'getSettings' | 'projectCounts'>;
};

async function editablePage(pageId: string, accountId: string, deps: ServiceDeps): Promise<db.PageRow> {
  if (!(await deps.canEdit(pageId, accountId))) throw new Forbidden();
  const [row] = await deps.db.getPages([pageId]);
  if (!row) throw new NotFound(`Verity has not scanned page ${pageId} yet`);
  return row;
}

export async function verifyPage(pageId: string, accountId: string, deps: ServiceDeps): Promise<void> {
  const row = await editablePage(pageId, accountId, deps);
  await deps.db.upsertPage({ ...row, verifiedBy: accountId, verifiedAt: new Date() });
  await deps.enqueue([pageId]);
}

export async function markSuperseded(pageId: string, byPageId: string, accountId: string, deps: ServiceDeps): Promise<void> {
  if (pageId === byPageId) throw new Error('A page cannot replace itself');
  const row = await editablePage(pageId, accountId, deps);
  await deps.db.upsertPage({ ...row, supersededBy: byPageId });
  await deps.enqueue([pageId]);
}

export async function recordVerdict(conflictId: number, verdict: 'confirmed' | 'dismissed', accountId: string, deps: ServiceDeps): Promise<void> {
  if (verdict !== 'confirmed' && verdict !== 'dismissed') throw new Error('verdict must be "confirmed" or "dismissed"');
  const c = await deps.db.getConflict(conflictId);
  if (!c) throw new NotFound(`Conflict ${conflictId} not found`);
  const [a, b] = await Promise.all([deps.canEdit(c.pageA, accountId), deps.canEdit(c.pageB, accountId)]);
  if (!a && !b) throw new Forbidden('at least one of the two pages');
  await deps.db.setConflictState(conflictId, verdict, accountId);
  await deps.enqueue([c.pageA, c.pageB]);
}

export async function defaultProject(spaceKey: string, deps: ServiceDeps): Promise<string | null> {
  const mapped = (await deps.db.getSettings()).projectBySpace[spaceKey];
  if (mapped) return mapped;
  const counts = Object.entries(await deps.db.projectCounts(spaceKey)).sort((x, y) => y[1] - x[1]);
  return counts[0]?.[0] ?? null;
}

export async function createFixTask(pageId: string, accountId: string, projectKey: string | undefined, deps: ServiceDeps) {
  const row = await editablePage(pageId, accountId, deps);
  const project = projectKey || (await defaultProject(row.spaceKey, deps));
  if (!project) throw new Error(`No Jira project is mapped to space ${row.spaceKey}. Set one in Verity settings.`);

  const owner = row.ownerId;
  const ownerOk = !!owner && (await deps.isUserActive(owner)) === true && (await deps.isAssignable(project, owner));
  const problems = (await deps.db.getSignals(pageId)).filter((s) => s.weight < 0).map((s) => s.message);
  return deps.createIssue({
    projectKey: project,
    summary: `Verity: review "${row.title}" (trust ${row.trustScore ?? '?'})`,
    assigneeId: ownerOk ? owner : null,
    descriptionLines: [
      `Verity flagged this Confluence page as ${row.status ?? 'unscored'}: ${row.url}`,
      ...problems,
      ...(ownerOk ? [] : ['The page owner is not available (inactive or not in this project): please triage.']),
    ],
  });
}
