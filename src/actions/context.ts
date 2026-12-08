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
const SEARCH_LIMIT = 50;

const STOP = new Set('what which where when who whom why how does did do the and for are was were is our your you with from into this that these those there have has can could should would about any all each other its not use using get set'.split(' '));

/** The words of a question worth searching for: no stop words, nothing shorter than 3 characters. */
export function keywords(query: string): string[] {
  const words = query.toLowerCase().split(/[^\p{L}\p{N}_.-]+/u).map((w) => w.replace(/^[.-]+|[.-]+$/g, ''));
  return [...new Set(words.filter((w) => w.length >= 3 && !STOP.has(w)))];
}

/** Relevance (share of keywords in title and excerpt) counts 0.7, trust 0.3: a matching risky page still beats a
 *  trusted page that merely shares one word, and among equally relevant pages the trusted one comes first.
 *  Ties keep Confluence's order (the sort is stable). */
export function rankResults(hits: Hit[], rows: Record<string, PageRow>, signals: Record<string, Signal[]>, terms: string[]): TrustedResult[] {
  return hits
    .map((h) => {
      const r = rows[h.pageId];
      const replacement = r?.supersededBy ? rows[r.supersededBy] : undefined;
      const result: TrustedResult = {
        ...h,
        trustScore: r?.trustScore ?? null,
        status: r?.status ?? 'unscanned',
        warnings: (signals[h.pageId] ?? []).filter((s) => s.weight < 0).map((s) => s.message),
        ...(replacement ? { replacedBy: { title: replacement.title, url: replacement.url } } : {}),
      };
      const text = `${h.title} ${h.excerpt}`.toLowerCase();
      const relevance = terms.length ? terms.filter((t) => text.includes(t)).length / terms.length : 1;
      return { result, rank: 0.7 * relevance + (0.3 * (r?.trustScore ?? 0)) / 100 };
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
  // siteSearch returns every page in no useful order, and text ~ "a whole question" needs every word: so OR the
  // keywords (letters, digits, _ . - only, so they are safe inside CQL quotes) and rank the candidates ourselves.
  const terms = keywords(query);
  if (!terms.length) return [];
  const cql = `type = page AND (${terms.map((t) => `text ~ "${t}"`).join(' OR ')})${spaceKey ? ` AND space = "${spaceKey.replace(/["\\]/g, '')}"` : ''}`;
  const hits = await deps.search(cql, SEARCH_LIMIT); // asUser: only pages the caller can open

  const found = await deps.db.getPages(hits.map((h) => h.pageId));
  const replacementIds = found.flatMap((r) => (r.supersededBy ? [r.supersededBy] : []));
  // A replacement page is only named if the caller can open it.
  const visibleReplacements = replacementIds.length ? await deps.visiblePageIds(replacementIds) : new Set<string>();
  const replacements = await deps.db.getPages([...visibleReplacements]);
  const rows = Object.fromEntries([...found, ...replacements].map((r) => [r.pageId, r]));
  const signals = Object.fromEntries(await Promise.all(found.map(async (r) => [r.pageId, await deps.db.getSignals(r.pageId)] as const)));

  return rankResults(hits, rows, signals, terms).slice(0, TOP);
}
