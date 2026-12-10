// Recall on real pages: for 100 Apache pages with a fact, a copy states one fact differently; does Verity report it?
// Run: node scripts/recall.ts .cache/realdocs   (uses the cached pages from scripts/realdocs.ts, no network)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeSpace, type RealPage } from './realdocs-lib.ts';
import { mulberry32, plantConflict } from './recall-lib.ts';

const SEED = 20261210;
const N = 100;
const OUT = 'docs/eval/recall-2026-12-10';
const [cacheDir] = process.argv.slice(2);
if (!cacheDir) throw new Error('usage: node scripts/recall.ts <cacheDir>');

const pages: RealPage[] = readdirSync(cacheDir).filter((f) => f.endsWith('.json')).sort().flatMap((f) =>
  (JSON.parse(readFileSync(join(cacheDir, f), 'utf8')).results ?? []).map((r: any) => ({
    id: String(r.id), title: r.title, url: `https://cwiki.apache.org/confluence${r._links?.webui ?? ''}`,
    when: new Date(r.version?.when ?? 0), storage: r.body?.storage?.value ?? '',
  })));
const rng = mulberry32(SEED);
const shuffled = pages.map((p) => ({ p, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.p);

const trials: { title: string; url: string; subject: string; attribute: string; from: string; to: string; found: boolean }[] = [];
let tried = 0;
for (const page of shuffled) {
  if (trials.length === N) break;
  tried++;
  const planted = plantConflict(page, rng);
  if (!planted) continue;
  const copy = { ...planted.page, id: `${page.id}-planted`, when: new Date(page.when.getTime() + 86_400_000) };
  const { conflicts } = analyzeSpace('recall', [page, copy]);
  const { subject, attribute, value } = planted.planted;
  const from = conflicts.find((c) => c.subject === subject && c.attribute === attribute);
  trials.push({ title: page.title, url: page.url, subject, attribute, from: from?.older.value ?? '', to: value, found: !!from });
}
const found = trials.filter((t) => t.found).length;
writeFileSync(`${OUT}.json`, JSON.stringify({ date: '2026-12-10', seed: SEED, pagesInCache: pages.length, pagesTried: tried, trials: trials.length, found, trialsDetail: trials }, null, 2));
console.log(`pages ${pages.length}, tried ${tried}, trials ${trials.length}, found ${found}`);
for (const t of trials.filter((t) => !t.found)) console.log('MISS', t.title, '|', t.subject, t.attribute, '→', t.to);
