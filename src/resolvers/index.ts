import Resolver from '@forge/resolver';
import { redactConflicts } from '../access/visibility';
import { serviceDeps } from '../actions/rovo';
import { createFixTask, markSuperseded, recordVerdict, verifyPage } from '../actions/service';
import * as db from '../data/db';
import { DEFAULT_SETTINGS } from '../data/db';
import { cloudIdOf, enqueuePages } from '../scan/handlers';
import * as confluence from '../sources/confluence';
import { badgeTitle, spaceIndex } from '../ui/format';
import * as jira from '../sources/jira';
import * as twg from '../sources/twg';
import type { Settings } from '../types';

type Ctx = { accountId?: string; cloudId?: string; installContext?: string; extension?: { content?: { id?: string | number } } };
type Req = { payload: Record<string, any>; context: Ctx };

const accountOf = (c: Ctx) => {
  if (!c.accountId) throw new Error('Sign in to use Verity');
  return c.accountId;
};
const pageOf = (req: Req) => String(req.payload.pageId ?? req.context.extension?.content?.id ?? '');

const resolver = new Resolver();

resolver.define('getPageTrust', async (req: Req) => {
  const pageId = pageOf(req);
  const accountId = accountOf(req.context);
  await db.migrate();
  const [row] = await db.getPages([pageId]);
  if (!row) {
    // First visit before the sweep reached this page: scan it now.
    await enqueuePages([pageId], cloudIdOf(req.context));
    return { row: null, signals: [], conflicts: [], canEdit: false };
  }
  const conflicts = await db.conflictsForPage(pageId);
  const visible = await confluence.visiblePageIds([...new Set(conflicts.flatMap((c) => [c.pageA, c.pageB]))]);
  const replacement = row.supersededBy ? (await db.getPages([row.supersededBy]))[0] : undefined;
  return {
    row,
    replacement: replacement && (await confluence.visiblePageIds([replacement.pageId])).has(replacement.pageId)
      ? { title: replacement.title, url: replacement.url } : null,
    signals: await db.getSignals(pageId),
    conflicts: redactConflicts(conflicts, visible, pageId),
    canEdit: await confluence.canEdit(pageId, accountId),
  };
});

resolver.define('verify', async (req: Req) =>
  verifyPage(pageOf(req), accountOf(req.context), serviceDeps(cloudIdOf(req.context))));

resolver.define('markSuperseded', async (req: Req) =>
  markSuperseded(pageOf(req), String(req.payload.byPageId), accountOf(req.context), serviceDeps(cloudIdOf(req.context))));

resolver.define('createFixTask', async (req: Req) =>
  createFixTask(pageOf(req), accountOf(req.context), req.payload.projectKey, serviceDeps(cloudIdOf(req.context))));

resolver.define('recordVerdict', async (req: Req) =>
  recordVerdict(Number(req.payload.conflictId), req.payload.verdict, accountOf(req.context), serviceDeps(cloudIdOf(req.context))));

/** Page picker for "Superseded by…": title search as the user. */
resolver.define('searchPages', async (req: Req) => {
  const text = String(req.payload.query ?? '').replace(/["\\]/g, ' ').trim();
  if (text.length < 2) return [];
  return confluence.search(`type = page AND title ~ "${text}*"`, 10);
});

resolver.define('getSpaceHealth', async (req: Req & { context: { extension?: { space?: { key?: string } } } }) => {
  const spaceKey = String(req.payload.spaceKey ?? req.context.extension?.space?.key ?? '');
  await db.migrate();
  const rows = await db.listPagesBySpace(spaceKey);
  const visible = await confluence.visiblePageIds(rows.map((r) => r.pageId));
  const seen = rows.filter((r) => visible.has(r.pageId));
  const scored = seen.filter((r) => r.trustScore != null);
  const atRisk = scored.filter((r) => r.status !== 'trusted').sort((a, b) => a.trustScore! - b.trustScore!).slice(0, 20);
  const openConflicts = await db.conflictsForSpace(spaceKey, 'open');
  return {
    index: spaceIndex(scored.map((r) => r.trustScore!)),
    counts: {
      trusted: scored.filter((r) => r.status === 'trusted').length,
      warn: scored.filter((r) => r.status === 'warn').length,
      risk: scored.filter((r) => r.status === 'risk').length,
    },
    riskPages: await Promise.all(atRisk.map(async (r) => ({
      ...r, topWarning: (await db.getSignals(r.pageId)).filter((s) => s.weight < 0).sort((a, b) => a.weight - b.weight)[0]?.message ?? '',
    }))),
    conflicts: redactConflicts(openConflicts, await confluence.visiblePageIds([...new Set(openConflicts.flatMap((c) => [c.pageA, c.pageB]))])),
    progress: await db.getScanProgress(),
  };
});

resolver.define('getSettings', async () => {
  await db.migrate();
  return { settings: await db.getSettings(), spaces: await confluence.listSpaceKeys() };
});

resolver.define('saveSettings', async (req: Req & { context: { moduleKey?: string } }) => {
  // Resolvers are shared by every UI module: only the admin settings page may change settings.
  if (req.context.moduleKey !== 'verity-settings') throw new Error('Settings can only be changed from Verity settings');
  const s = req.payload.settings as Settings;
  const days = (n: unknown, d: number) => (Number.isInteger(Number(n)) && Number(n) > 0 ? Number(n) : d);
  await db.saveSettings({
    spaces: s.spaces === 'all' || !Array.isArray(s.spaces) ? 'all' : s.spaces.map(String),
    projectBySpace: Object.fromEntries(Object.entries(s.projectBySpace ?? {})
      .map(([k, v]) => [k, String(v).trim().toUpperCase()]).filter(([, v]) => /^[A-Z][A-Z0-9]{1,9}$/.test(v))),
    verificationDays: days(s.verificationDays, DEFAULT_SETTINGS.verificationDays),
    driftDays: days(s.driftDays, DEFAULT_SETTINGS.driftDays),
  });
});

resolver.define('getConnections', async () => ({ jira: await jira.ping(), twg: await twg.ping() }));

resolver.define('getIssueDocs', async (req: Req & { context: { extension?: { issue?: { key?: string } } } }) => {
  const issueKey = String(req.payload.issueKey ?? req.context.extension?.issue?.key ?? '');
  await db.migrate();
  const ids = await db.pagesLinkedTo(issueKey);
  const visible = await confluence.visiblePageIds(ids);
  return (await db.getPages(ids.filter((id) => visible.has(id))))
    .map(({ pageId, title, url, trustScore, status }) => ({ pageId, title, url, trustScore, status }));
});

export const handler = resolver.getDefinitions();

/** Byline title per page ("Verity 38 · Risk"); never fails the page render. */
export async function bylineProperties(payload: { extension?: Ctx['extension']; context?: { extension?: Ctx['extension'] } }) {
  try {
    const id = String(payload.extension?.content?.id ?? payload.context?.extension?.content?.id ?? '');
    const [row] = id ? await db.getPages([id]) : [];
    return { title: badgeTitle(row ?? null) };
  } catch {
    return { title: badgeTitle(null) };
  }
}

export { resolver };
