import type { ConflictCandidate, Fact, StoredFact } from '../types';

/** Facts of this page vs facts already stored for other pages: same subject+attribute, different value. */
export function diffFacts(pageId: string, mine: Fact[], others: StoredFact[]): ConflictCandidate[] {
  const byKey = new Map<string, StoredFact[]>();
  for (const o of others) {
    if (o.pageId === pageId) continue;
    const k = `${o.subject}|${o.attribute}`;
    byKey.set(k, [...(byKey.get(k) ?? []), o]);
  }
  // A key stated on 3+ pages with 3+ different values is a template row (every release page has its own
  // "Windows Distribution" file), not one fact the pages disagree about.
  // ponytail: a pair found before the third page existed stays until one of its pages is rescanned (daily sweep at most).
  const template = (k: string, mine: Fact[]) => {
    const all = [...(byKey.get(k) ?? []), ...mine.map((f) => ({ ...f, pageId }))];
    return new Set(all.map((f) => f.pageId)).size >= 3 && new Set(all.map((f) => f.normValue)).size >= 3;
  };
  const seen = new Set<string>();
  const out: ConflictCandidate[] = [];
  for (const m of mine) {
    const k = `${m.subject}|${m.attribute}`;
    if (template(k, mine.filter((f) => `${f.subject}|${f.attribute}` === k))) continue;
    for (const o of byKey.get(k) ?? []) {
      if (o.normValue === m.normValue) continue;
      const id = `${o.pageId}|${m.subject}|${m.attribute}|${m.normValue}|${o.normValue}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ pageA: pageId, pageB: o.pageId, subject: m.subject, attribute: m.attribute, valueA: m.value, valueB: o.value });
    }
  }
  return out;
}
