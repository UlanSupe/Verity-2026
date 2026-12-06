import type { ConflictCandidate, Fact, StoredFact } from '../types';

/** Facts of this page vs facts already stored for other pages: same subject+attribute, different value. */
export function diffFacts(pageId: string, mine: Fact[], others: StoredFact[]): ConflictCandidate[] {
  const byKey = new Map<string, StoredFact[]>();
  for (const o of others) {
    if (o.pageId === pageId) continue;
    const k = `${o.subject}|${o.attribute}`;
    byKey.set(k, [...(byKey.get(k) ?? []), o]);
  }
  const seen = new Set<string>();
  const out: ConflictCandidate[] = [];
  for (const m of mine) {
    for (const o of byKey.get(`${m.subject}|${m.attribute}`) ?? []) {
      if (o.normValue === m.normValue) continue;
      const id = `${o.pageId}|${m.subject}|${m.attribute}|${m.normValue}|${o.normValue}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ pageA: pageId, pageB: o.pageId, subject: m.subject, attribute: m.attribute, valueA: m.value, valueB: o.value });
    }
  }
  return out;
}
