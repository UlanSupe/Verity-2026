// Recall benchmark: plant a known conflict in a copy of a real page and check Verity finds it (offline, not part of the app).
import { extractFacts } from '../src/engine/facts.ts';
import { parsePage } from '../src/engine/parse.ts';
import type { RealPage } from './realdocs-lib.ts';

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const factsOf = (p: RealPage) => extractFacts(parsePage(p.storage), p.title);

/** A different value of the same shape: the last digit moves by one, or a word gets a "-new" suffix. */
function mutate(value: string): string {
  const m = value.match(/^(.*)(\d)(\D*)$/);
  return m ? `${m[1]}${(Number(m[2]) + 1) % 10}${m[3]}` : `${value}-new`;
}

/** A copy of `page` in which one extracted fact (picked by `rng`) states a different value; null if no fact can be changed. */
export function plantConflict(page: RealPage, rng: () => number): { page: RealPage; planted: { subject: string; attribute: string; value: string } } | null {
  const facts = factsOf(page);
  // Try the facts in a seeded order: the first one whose new value the engine reads back is planted.
  const order = facts.map((f) => ({ f, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.f);
  for (const f of order) {
    const value = mutate(f.value);
    if (!page.storage.includes(f.value)) continue;
    const copy = { ...page, storage: page.storage.split(f.value).join(value) };
    if (factsOf(copy).some((g) => g.subject === f.subject && g.attribute === f.attribute && g.value === value))
      return { page: copy, planted: { subject: f.subject, attribute: f.attribute, value } };
  }
  return null;
}
