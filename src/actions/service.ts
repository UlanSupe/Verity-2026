import { redactConflicts } from '../access/visibility';
import * as db from '../data/db';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';
import type { Settings } from '../types';

export class Forbidden extends Error {
  constructor(need = 'edit permission on this page') {
    super(`Forbidden: you need ${need}`);
  }
}
export class NotFound extends Error {}

export type ServiceDeps = {
  canEdit: typeof confluence.canEdit;
  visiblePageIds: typeof confluence.visiblePageIds;
  isAdmin: typeof confluence.isConfluenceAdmin;
  canCreateIssues: typeof jira.canCreateIssues;
  isUserActive: typeof jira.isUserActive;
  isAssignable: typeof jira.isAssignable;
  createIssue: typeof jira.createIssue;
  getIssues: typeof jira.getIssues;
  enqueue: (ids: string[]) => Promise<void>;
  getPage: typeof confluence.getPage;
  displayNames: typeof confluence.displayNames;
  db: Pick<typeof db, 'getPages' | 'setVerified' | 'setSupersededBy' | 'setFixTask' | 'getConflict' | 'setConflictState' | 'getSignals' | 'getSettings'
    | 'saveSettings' | 'projectCounts' | 'conflictsForPage'>;
};

async function editablePage(pageId: string, accountId: string, deps: ServiceDeps): Promise<db.PageRow> {
  if (!(await deps.canEdit(pageId, accountId))) throw new Forbidden();
  const [row] = await deps.db.getPages([pageId]);
  if (!row) throw new NotFound(`Verity has not scanned page ${pageId} yet`);
  return row;
}

/** Confluence and Jira share one site: the issue link is built from the page's address. */
const browseUrl = (pageUrl: string, key: string) => `${new URL(pageUrl).origin}/browse/${key}`;

export async function verifyPage(pageId: string, accountId: string, deps: ServiceDeps): Promise<void> {
  await editablePage(pageId, accountId, deps);
  // The person verified what they see now: the live version, not the last scanned one.
  const page = await deps.getPage(pageId);
  if (!page) throw new NotFound(`Page ${pageId} not found`);
  await deps.db.setVerified(pageId, accountId, new Date(), page.version);
  await deps.enqueue([pageId]);
}

export async function markSuperseded(pageId: string, byPageId: string, accountId: string, deps: ServiceDeps): Promise<void> {
  if (pageId === byPageId) throw new Error('A page cannot replace itself');
  if (pageId.startsWith('jira:') || byPageId.startsWith('jira:')) throw new Error('Only Confluence pages can replace a page');
  await editablePage(pageId, accountId, deps);
  // The replacement is named to everyone who can open it: the marker must be able to open it too.
  if (!(await deps.visiblePageIds([byPageId])).has(byPageId)) throw new NotFound(`Page ${byPageId} not found`);
  await deps.db.setSupersededBy(pageId, byPageId);
  await deps.enqueue([pageId]);
}

export async function recordVerdict(conflictId: number, verdict: 'confirmed' | 'dismissed', accountId: string, deps: ServiceDeps): Promise<void> {
  if (verdict !== 'confirmed' && verdict !== 'dismissed') throw new Error('verdict must be "confirmed" or "dismissed"');
  const c = await deps.db.getConflict(conflictId);
  if (!c) throw new NotFound(`Conflict ${conflictId} not found`);
  const [a, b] = await Promise.all([deps.canEdit(c.pageA, accountId), deps.canEdit(c.pageB, accountId)]);
  if (!a && !b) throw new Forbidden('edit permission on at least one of the two pages');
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
  // One fix task per page: while the last one is open, it is the answer.
  if (row.fixTaskKey) {
    const found = await deps.getIssues([row.fixTaskKey]);
    if (!found) throw new Error(`Fix task ${row.fixTaskKey} could not be checked in Jira; try again`);
    const [open] = found;
    if (open?.exists && !open.done) {
      const openProject = open.key.slice(0, open.key.lastIndexOf('-'));
      // Named only to someone who could have created it: the key and its status are Jira data.
      if (!(await deps.canCreateIssues(openProject))) throw new Forbidden(`permission to create issues in ${openProject}`);
      return { key: open.key, url: browseUrl(row.url, open.key), existing: true as const };
    }
  }
  const project = projectKey || (await defaultProject(row.spaceKey, deps));
  if (!project) throw new Error(`No Jira project is mapped to space ${row.spaceKey}. Set one in Verity settings.`);
  // The issue is created by the app: the caller must be allowed to create it themselves.
  if (!(await deps.canCreateIssues(project))) throw new Forbidden(`permission to create issues in ${project}`);

  const owner = row.ownerId;
  const ownerOk = !!owner && (await deps.isUserActive(owner)) === true && (await deps.isAssignable(project, owner));
  const problems = (await deps.db.getSignals(pageId)).filter((s) => s.weight < 0).map((s) => s.message);
  // Who to ask: the newer page's last editor, named only if the caller can see that page.
  const rows = (await deps.db.conflictsForPage(pageId)).filter((c) => c.state === 'open');
  const visible = await deps.visiblePageIds([...new Set(rows.flatMap((c) => [c.pageA, c.pageB]))]);
  const asks = redactConflicts(rows, visible, pageId).flatMap((c) => ('hidden' in c.other || !c.askAccountId ? [] : [{ id: c.askAccountId, page: c.other.title }]));
  const names = asks.length ? await deps.displayNames(asks.map((a) => a.id)) : {};
  const askLines = [...new Set(asks.map((a) => (names[a.id] ? `Ask ${names[a.id]} (last edited ${a.page})` : `Ask the last editor of ${a.page}`)))];
  const issue = await deps.createIssue({
    projectKey: project,
    summary: `Verity: review "${row.title}" (trust ${row.trustScore ?? '?'})`,
    assigneeId: ownerOk ? owner : null,
    descriptionLines: [
      `Verity flagged this Confluence page as ${row.status ?? 'unscored'}: ${row.url}`,
      ...problems,
      ...askLines,
      ...(ownerOk ? [] : ['The page owner is not available (inactive or not in this project): please triage.']),
    ],
  });
  await deps.db.setFixTask(pageId, issue.key);
  // Called from Rovo or MCP, Jira answers through the API gateway: the page's own site is the link people can open.
  return { key: issue.key, url: browseUrl(row.url, issue.key) };
}

/** Settings and the space list are admin data. */
export async function readSettings(deps: ServiceDeps, listSpaceKeys: () => Promise<string[]>) {
  if (!(await deps.isAdmin())) throw new Forbidden('Confluence admin permission');
  return { settings: await deps.db.getSettings(), spaces: await listSpaceKeys() };
}

/** Settings are for Confluence admins; the input is cleaned before it is stored. */
export async function saveSettings(s: Settings, deps: ServiceDeps): Promise<void> {
  if (!(await deps.isAdmin())) throw new Forbidden('Confluence admin permission');
  const days = (n: unknown, d: number) => (Number.isInteger(Number(n)) && Number(n) > 0 ? Number(n) : d);
  await deps.db.saveSettings({
    spaces: s.spaces === 'all' || !Array.isArray(s.spaces) ? 'all' : s.spaces.map(String),
    projectBySpace: Object.fromEntries(Object.entries(s.projectBySpace ?? {})
      .map(([k, v]) => [k, String(v).trim().toUpperCase()]).filter(([, v]) => /^[A-Z][A-Z0-9]{1,9}$/.test(v))),
    verificationDays: days(s.verificationDays, db.DEFAULT_SETTINGS.verificationDays),
    driftDays: days(s.driftDays, db.DEFAULT_SETTINGS.driftDays),
  });
}
