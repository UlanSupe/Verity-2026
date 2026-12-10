import { asUser, assumeTrustedRoute } from '@forge/api';
import Resolver from '@forge/resolver';
import { hiddenSides, redactConflicts } from '../access/visibility';
import { pageTrust } from '../actions/readModel';
import { readableSignals } from '../access/visibility';
import { readDeps, serviceDeps } from '../actions/rovo';
import { createFixTask, markSuperseded, readSettings, recordVerdict, saveSettings, verifyPage } from '../actions/service';
import * as db from '../data/db';
import { loadDemo, type Call } from '../demo/demo';
import { cloudIdOf, enqueuePages, requestSweep } from '../scan/handlers';
import * as confluence from '../sources/confluence';
import { badgeTitle, spaceIndex } from '../ui/format';
import * as jira from '../sources/jira';
import * as twg from '../sources/twg';
import type { Settings } from '../types';

type Ctx = { accountId?: string; cloudId?: string; installContext?: string; extension?: { content?: { id?: string | number; type?: string }; space?: { key?: string } } };
type Req = { payload: Record<string, any>; context: Ctx };

const accountOf = (c: Ctx) => {
  if (!c.accountId) throw new Error('Sign in to use Verity');
  return c.accountId;
};
const pageOf = (req: Req) => String(req.payload.pageId ?? req.context.extension?.content?.id ?? '');

const resolver = new Resolver();

resolver.define('getPageTrust', async (req: Req) => {
  await db.migrate();
  const cloudId = cloudIdOf(req.context);
  const ext = req.context.extension;
  return pageTrust(pageOf(req), accountOf(req.context), cloudId, readDeps(cloudId), { spaceKey: ext?.space?.key, contentType: ext?.content?.type });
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
  const sidesVisible = await confluence.visiblePageIds([...new Set(openConflicts.flatMap((c) => [c.pageA, c.pageB]))]);
  // Rescan on view: a trashed page's scan forgets it and its conflicts.
  // ponytail: a restricted (not gone) page is requeued on every view; remember "checked recently" if that costs too much.
  const hidden = hiddenSides(openConflicts, sidesVisible);
  if (hidden.length) await enqueuePages(hidden, cloudIdOf(req.context));
  return {
    index: spaceIndex(scored.map((r) => r.trustScore!)),
    counts: {
      trusted: scored.filter((r) => r.status === 'trusted').length,
      warn: scored.filter((r) => r.status === 'warn').length,
      risk: scored.filter((r) => r.status === 'risk').length,
    },
    riskPages: await Promise.all(atRisk.map(async (r) => ({
      ...r, topWarning: (await readableSignals(await db.getSignals(r.pageId), jira.canBrowse)).filter((s) => s.weight < 0).sort((a, b) => a.weight - b.weight)[0]?.message ?? '',
    }))),
    conflicts: redactConflicts(openConflicts, sidesVisible),
    progress: await db.getScanProgress(),
  };
});

resolver.define('getSettings', async (req: Req & { context: { moduleKey?: string } }) => {
  // The space list and mappings are admin data: only the admin settings page reads them.
  if (req.context.moduleKey !== 'verity-settings') throw new Error('Settings can only be read from Verity settings');
  await db.migrate();
  return readSettings(serviceDeps(cloudIdOf(req.context)), () => confluence.listSpaceKeys());
});

resolver.define('saveSettings', async (req: Req & { context: { moduleKey?: string } }) => {
  // Resolvers are shared by every UI module: only the admin settings page may change settings, and only for admins.
  if (req.context.moduleKey !== 'verity-settings') throw new Error('Settings can only be changed from Verity settings');
  await saveSettings(req.payload.settings as Settings, serviceDeps(cloudIdOf(req.context)));
});

/** REST as the signed-in user: the demo is created with their permissions, never more. */
const userCall: Call = async (method, path, body) => {
  const init = { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) };
  const product = path.startsWith('/wiki/') ? asUser().requestConfluence.bind(asUser()) : asUser().requestJira.bind(asUser());
  const res = await product(assumeTrustedRoute(path), init);
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path.split('?')[0]} failed (${res.status}): ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
};

resolver.define('loadDemo', async (req: Req & { context: { moduleKey?: string } }) => {
  if (req.context.moduleKey !== 'verity-settings') throw new Error('Demo data can only be loaded from Verity settings');
  if (!(await confluence.isConfluenceAdmin())) throw new Error('Forbidden: you need Confluence admin permission');
  return loadDemo(userCall, { projectKey: req.payload.projectKey, spaceKey: req.payload.spaceKey });
});

// Jira has no trigger into the Confluence installation's database: finished issues are read by the sweep.
resolver.define('scanJiraNow', async (req: Req & { context: { moduleKey?: string } }) => {
  if (req.context.moduleKey !== 'verity-settings') throw new Error('Scans can only be started from Verity settings');
  if (!(await confluence.isConfluenceAdmin())) throw new Error('Forbidden: you need Confluence admin permission');
  await requestSweep(cloudIdOf(req.context));
});

resolver.define('getConnections', async () => ({ jira: await jira.ping(), twg: await twg.ping() }));

// The scored pages and the pages this issue made stale come from issue properties the scan publishes, filtered to
// the pages this user can open.
// ponytail: a leftover of separate Jira/Confluence installations; the shared installation could read the database directly.
resolver.define('getIssueDocs', async (req: Req & { context: { extension?: { issue?: { key?: string } } } }) => {
  const issueKey = String(req.payload.issueKey ?? req.context.extension?.issue?.key ?? '');
  if (!issueKey) return { docs: [], stale: [] };
  const [docs, stale] = await Promise.all([jira.linkedDocs(issueKey), jira.staleDocs(issueKey)]);
  // Titles and links as this reader sees them; pages they cannot open are left out.
  const pages = await confluence.visiblePages([...new Set([...docs, ...stale].map((d) => d.pageId))]);
  const named = <T extends { pageId: string }>(list: T[]) => list.flatMap((d) => (pages.has(d.pageId) ? [{ ...d, ...pages.get(d.pageId)! }] : []));
  return { docs: named(docs), stale: named(stale) };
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
