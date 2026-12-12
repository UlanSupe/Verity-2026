import { issueKeysIn, redactIssueSignals } from '../access/visibility';
import * as db from '../data/db';
import type { PageRow } from '../data/db';
import * as confluence from '../sources/confluence';
import * as jira from '../sources/jira';
import { verdictOf } from '../engine/score';
import type { Signal, TrustStatus, Verdict } from '../types';

export type TrustedResult = {
  pageId: string; title: string; url: string; excerpt: string;
  trustScore: number | null; status: TrustStatus | 'unscanned';
  warnings: string[]; replacedBy?: { title: string; url: string };
  verdict: Verdict;
  /** The page addresses AI agents: its text is not handed to agents. */
  withheld?: true;
  /** What the verdict rests on: verified = a person (or a closed fix task) confirmed this exact version; inferred =
   * scored from Jira and other pages only; unknown = not scanned yet, so Verity abstains. */
  receipt: Receipt;
  /** Values a newer page or finished Jira issue gives instead, only from sources the caller can open. */
  newer?: { subject: string; attribute: string; value: string; source: string; url: string }[];
};

export type Receipt = { evidence: 'verified' | 'inferred' | 'unknown'; version: number | null; lastModified: string | null; verifiedVersion: number | null };

export function receiptOf(r: PageRow | undefined): Receipt {
  if (!r?.status) return { evidence: 'unknown', version: null, lastModified: null, verifiedVersion: null };
  const verified = r.version != null && r.verifiedVersion === r.version;
  return { evidence: verified ? 'verified' : 'inferred', version: r.version, lastModified: new Date(r.lastModified).toISOString(), verifiedVersion: r.verifiedVersion };
}

export const WITHHELD_EXCERPT = '[withheld: this page contains text addressed to AI agents]';
type Hit = { pageId: string; title: string; url: string; excerpt: string };

const TOP = 5;
const PER_TERM_LIMIT = 25;
const MAX_TERMS = 6;

const STOP = new Set('what which where when who whom why how does did do the and for are was were is our your you with from into this that these those there have has can could should would about any all each other its not use using get set'.split(' '));

/** The words of a question worth searching for: no stop words, nothing shorter than 3 characters. */
export function keywords(query: string): string[] {
  const words = query.toLowerCase().split(/[^\p{L}\p{N}_.-]+/u).map((w) => w.replace(/^[.-]+|[.-]+$/g, ''));
  return [...new Set(words.filter((w) => w.length >= 3 && !STOP.has(w)))];
}

/** Relevance (weighted share of keywords in title and excerpt) counts 0.7, trust 0.3: a matching risky page still beats
 *  a trusted page that merely shares one word, and among equally relevant pages the trusted one comes first.
 *  `weights` maps keyword → weight (rarer words weigh more). Ties keep the search order (the sort is stable). */
export function rankResults(hits: Hit[], rows: Record<string, PageRow>, signals: Record<string, Signal[]>, weights: Record<string, number>): TrustedResult[] {
  const terms = Object.keys(weights);
  const total = terms.reduce((s, t) => s + weights[t], 0);
  return hits
    .map((h) => {
      const r = rows[h.pageId];
      const replacement = r?.supersededBy ? rows[r.supersededBy] : undefined;
      const result: TrustedResult = {
        ...h,
        trustScore: r?.trustScore ?? null,
        status: r?.status ?? 'unscanned',
        warnings: (signals[h.pageId] ?? []).filter((s) => s.weight < 0 || s.kind === 'jira-unchecked').map((s) => s.message),
        verdict: verdictOf(r?.status ?? 'unscanned'),
        receipt: receiptOf(r),
        ...(replacement ? { replacedBy: { title: replacement.title, url: replacement.url } } : {}),
      };
      const text = `${h.title} ${h.excerpt}`.toLowerCase();
      const relevance = total ? terms.filter((t) => text.includes(t)).reduce((s, t) => s + weights[t], 0) / total : 1;
      // Ranked on the real text, then withheld: the page still shows up, its words never reach the agent.
      if ((signals[h.pageId] ?? []).some((s) => s.kind === 'agent-instructions')) Object.assign(result, { excerpt: WITHHELD_EXCERPT, withheld: true, verdict: 'DONT_USE' });
      return { result, rank: 0.7 * relevance + (0.3 * (r?.trustScore ?? 0)) / 100 };
    })
    .sort((a, b) => b.rank - a.rank)
    .map((x) => x.result);
}

export type ContextDeps = {
  search: typeof confluence.search;
  visiblePageIds: typeof confluence.visiblePageIds;
  canBrowse: typeof jira.canBrowse;
  db: Pick<typeof db, 'getPages' | 'getSignals' | 'conflictsForPage'>;
};
export const realContextDeps: ContextDeps = { search: confluence.search, visiblePageIds: confluence.visiblePageIds, canBrowse: jira.canBrowse, db };

/** The best pages for a question, as the calling user may see them, ordered by relevance and trust. */
export async function getTrustedContext(query: string, spaceKey: string | undefined, deps = realContextDeps): Promise<TrustedResult[]> {
  // siteSearch returns every page in no useful order, text ~ "a whole question" needs every word, and one OR query
  // returns 50 unordered pages in which a rare word's pages get lost on a big site. So: one query per keyword
  // (letters, digits, _ . - only, safe inside CQL quotes), and a word found on fewer pages weighs more.
  const terms = keywords(query).slice(0, MAX_TERMS);
  if (!terms.length) return [];
  const space = spaceKey ? ` AND space = "${spaceKey.replace(/["\\]/g, '')}"` : '';
  // asUser: only pages the caller can open
  const perTerm = await Promise.all(terms.map((t) => deps.search(`type = page AND text ~ "${t}"${space}`, PER_TERM_LIMIT)));
  const weights = Object.fromEntries(terms.map((t, i) => [t, 1 / Math.max(1, perTerm[i].length)]));
  const hits = [...new Map(perTerm.flat().map((h) => [h.pageId, h])).values()];

  const found = await deps.db.getPages(hits.map((h) => h.pageId));
  const replacementIds = found.flatMap((r) => (r.supersededBy ? [r.supersededBy] : []));
  // A replacement page is only named if the caller can open it.
  const visibleReplacements = replacementIds.length ? await deps.visiblePageIds(replacementIds) : new Set<string>();
  const replacements = await deps.db.getPages([...visibleReplacements]);
  const rows = Object.fromEntries([...found, ...replacements].map((r) => [r.pageId, r]));
  const stored = await Promise.all(found.map(async (r) => [r.pageId, await deps.db.getSignals(r.pageId)] as const));
  // One Jira access check for every issue named in any result's warnings.
  const browsable = await deps.canBrowse(issueKeysIn(stored.flatMap(([, s]) => s)));
  const signals = Object.fromEntries(stored.map(([id, s]) => [id, redactIssueSignals(s, browsable)]));

  const top = rankResults(hits, rows, signals, weights).slice(0, TOP);
  return addNewerValues(top, deps);
}

/** The newer side of each open conflict, named only if the caller can open it (a page, or a Jira issue they can browse). */
async function addNewerValues(results: TrustedResult[], deps: ContextDeps): Promise<TrustedResult[]> {
  const perResult = await Promise.all(results.map(async (r) => (r.withheld ? [] : (await deps.db.conflictsForPage(r.pageId)).flatMap((c) => {
    const mineIsA = c.pageA === r.pageId;
    const [mine, other] = mineIsA ? [c.lastModifiedA, c.lastModifiedB] : [c.lastModifiedB, c.lastModifiedA];
    if (c.state === 'dismissed' || mine >= other) return [];
    return [{ subject: c.subject, attribute: c.attribute, value: mineIsA ? c.valueB : c.valueA, otherId: mineIsA ? c.pageB : c.pageA }];
  }))));
  const ids = [...new Set(perResult.flat().map((n) => n.otherId))];
  if (!ids.length) return results;
  const visible = await deps.visiblePageIds(ids);
  const sources = Object.fromEntries((await deps.db.getPages(ids.filter((i) => visible.has(i)))).map((p) => [p.pageId, p]));
  return results.map((r, i) => {
    const newer = perResult[i].filter((n) => sources[n.otherId]).map(({ subject, attribute, value, otherId }) =>
      ({ subject, attribute, value, source: sources[otherId].title, url: sources[otherId].url }));
    return newer.length ? { ...r, newer } : r;
  });
}
