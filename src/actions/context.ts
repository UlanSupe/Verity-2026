import * as db from '../data/db';
import type { PageRow } from '../data/db';
import * as confluence from '../sources/confluence';
import type { Signal, TrustStatus } from '../types';

export type TrustedResult = {
  pageId: string; title: string; url: string; excerpt: string;
  trustScore: number | null; status: TrustStatus | 'unscanned';
  warnings: string[]; replacedBy?: { title: string; url: string };
};
type Hit = { pageId: string; title: string; url: string; excerpt: string };

const TOP = 5;
const SEARCH_LIMIT = 20;

/** Search relevance and trust count equally: a trusted second hit beats a risky first hit. */
export function rankResults(hits: Hit[], rows: Record<string, PageRow>, signals: Record<string, Signal[]>): TrustedResult[] {
  return hits
    .map((h, position) => {
      const r = rows[h.pageId];
      const replacement = r?.supersededBy ? rows[r.supersededBy] : undefined;
      const result: TrustedResult = {
        ...h,
        trustScore: r?.trustScore ?? null,
        status: r?.status ?? 'unscanned',
        warnings: (signals[h.pageId] ?? []).filter((s) => s.weight < 0).map((s) => s.message),
        ...(replacement ? { replacedBy: { title: replacement.title, url: replacement.url } } : {}),
      };
      return { result, rank: 0.5 / (1 + position) + (0.5 * (r?.trustScore ?? 0)) / 100 };
    })
    .sort((a, b) => b.rank - a.rank)
    .map((x) => x.result);
}

export type ContextDeps = {
  search: typeof confluence.search;
  visiblePageIds: typeof confluence.visiblePageIds;
  db: Pick<typeof db, 'getPages' | 'getSignals'>;
};
export const realContextDeps: ContextDeps = { search: confluence.search, visiblePageIds: confluence.visiblePageIds, db };

/** The best pages for a question, as the calling user may see them, ordered by relevance and trust. */
export async function getTrustedContext(query: string, spaceKey: string | undefined, deps = realContextDeps): Promise<TrustedResult[]> {
  const text = query.replace(/["\\]/g, ' ').trim();
  if (!text) return [];
  const cql = `type = page AND siteSearch ~ "${text}"${spaceKey ? ` AND space = "${spaceKey.replace(/["\\]/g, '')}"` : ''}`;
  const hits = await deps.search(cql, SEARCH_LIMIT); // asUser: only pages the caller can open

  const found = await deps.db.getPages(hits.map((h) => h.pageId));
  const replacementIds = found.flatMap((r) => (r.supersededBy ? [r.supersededBy] : []));
  // A replacement page is only named if the caller can open it.
  const visibleReplacements = replacementIds.length ? await deps.visiblePageIds(replacementIds) : new Set<string>();
  const replacements = await deps.db.getPages([...visibleReplacements]);
  const rows = Object.fromEntries([...found, ...replacements].map((r) => [r.pageId, r]));
  const signals = Object.fromEntries(await Promise.all(found.map(async (r) => [r.pageId, await deps.db.getSignals(r.pageId)] as const)));

  return rankResults(hits, rows, signals).slice(0, TOP);
}
