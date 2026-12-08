// Verity's fact engine over real, public documentation (offline benchmark, not part of the app).
import { diffFacts } from '../src/engine/conflicts.ts';
import { extractFacts } from '../src/engine/facts.ts';
import { parsePage } from '../src/engine/parse.ts';
import type { StoredFact } from '../src/types.ts';

export type RealPage = { id: string; title: string; url: string; when: Date; storage: string };
type Side = { id: string; title: string; url: string; value: string; excerpt: string };
export type RealConflict = { space: string; older: Side; newer: Side; subject: string; attribute: string };
export type Label = 'real' | 'false' | 'unclear';

export const conflictId = (c: RealConflict) => `${c.older.id}|${c.newer.id}|${c.subject}|${c.attribute}`;

/** Every page's facts against every other page's, as Verity's scan does; each pair once, older side by edit date. */
export function analyzeSpace(space: string, pages: RealPage[]) {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const seen: StoredFact[] = [];
  const conflicts: RealConflict[] = [];
  let pagesWithFacts = 0;
  for (const p of pages) {
    const facts = extractFacts(parsePage(p.storage), p.title);
    if (facts.length) pagesWithFacts++;
    for (const c of diffFacts(p.id, facts, seen)) {
      const mine = facts.find((f) => f.subject === c.subject && f.attribute === c.attribute && f.value === c.valueA)!;
      const theirs = seen.find((f) => f.pageId === c.pageB && f.subject === c.subject && f.attribute === c.attribute && f.value === c.valueB)!;
      const a: Side = { id: p.id, title: p.title, url: p.url, value: c.valueA, excerpt: mine.excerpt };
      const o = byId.get(c.pageB)!;
      const b: Side = { id: o.id, title: o.title, url: o.url, value: c.valueB, excerpt: theirs.excerpt };
      const [older, newer] = p.when < o.when ? [a, b] : [b, a];
      conflicts.push({ space, older, newer, subject: c.subject, attribute: c.attribute });
    }
    seen.push(...facts.map((f) => ({ ...f, pageId: p.id })));
  }
  return {
    counts: { pages: pages.length, pagesWithFacts, facts: seen.length, conflicts: conflicts.length, penalizedPages: new Set(conflicts.map((c) => c.older.id)).size },
    conflicts,
  };
}

/** Seeded shuffle (mulberry32 + Fisher–Yates): the same sample on every run. */
export function sample<T>(items: T[], n: number, seed: number): T[] {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** Labels are a bare label or { label, why }. Precision = real / (real + false); unclear is left out. */
export function precision(labels: Record<string, Label | { label: Label }>) {
  const n = { real: 0, false: 0, unclear: 0 };
  for (const l of Object.values(labels)) n[typeof l === 'string' ? l : l.label]++;
  return { ...n, precision: n.real + n.false ? n.real / (n.real + n.false) : null };
}
