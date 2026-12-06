import Resolver from '@forge/resolver';
import { redactConflicts } from '../access/visibility';
import { serviceDeps } from '../actions/rovo';
import { createFixTask, markSuperseded, recordVerdict, verifyPage } from '../actions/service';
import * as db from '../data/db';
import { cloudIdOf, enqueuePages } from '../scan/handlers';
import * as confluence from '../sources/confluence';
import { badgeTitle } from '../ui/format';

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
