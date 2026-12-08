// Runs Verity's fact engine over public Apache Confluence spaces and writes docs/eval/real-docs.json.
// Run: node scripts/realdocs.ts <cacheDir> KAFKA FLINK ...   (one request at a time, ≥1 s apart, responses cached)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeSpace, conflictId, precision, sample, type RealConflict, type RealPage } from './realdocs-lib.ts';

const BASE = 'https://cwiki.apache.org/confluence';
const PER_REQ = 50;
const MAX_PAGES = 500;
const SAMPLE = 40;
const SEED = 2026;
const OUT = 'docs/eval/real-docs.json';
const LABELS = 'docs/eval/real-docs-labels.json';

const [cacheDir, ...spaces] = process.argv.slice(2);
if (!cacheDir || !spaces.length) throw new Error('usage: node scripts/realdocs.ts <cacheDir> SPACE...');
mkdirSync(cacheDir, { recursive: true });

let last = 0;
async function fetchJson(url: string, file: string): Promise<any | null> {
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const wait = last + 1000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'verity-benchmark', Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    writeFileSync(file, JSON.stringify(body));
    return body;
  } catch (e) {
    console.warn(`skip ${url}: ${(e as Error).message}`);
    return null;
  }
}

async function spacePages(key: string): Promise<RealPage[]> {
  const pages: RealPage[] = [];
  for (let start = 0; start < MAX_PAGES; start += PER_REQ) {
    const url = `${BASE}/rest/api/content?spaceKey=${encodeURIComponent(key)}&type=page&expand=body.storage,version&limit=${PER_REQ}&start=${start}`;
    const body = await fetchJson(url, join(cacheDir, `${key}-${start}.json`));
    const results: any[] = body?.results ?? [];
    for (const r of results)
      pages.push({ id: String(r.id), title: r.title, url: BASE + (r._links?.webui ?? ''), when: new Date(r.version?.when ?? 0), storage: r.body?.storage?.value ?? '' });
    if (results.length < PER_REQ) break;
  }
  return pages;
}

const counts: Record<string, ReturnType<typeof analyzeSpace>['counts']> = {};
const all: RealConflict[] = [];
const flagged: ReturnType<typeof analyzeSpace>['flagged'] = [];
for (const key of spaces) {
  const r = analyzeSpace(key, await spacePages(key));
  counts[key] = r.counts;
  all.push(...r.conflicts);
  flagged.push(...r.flagged);
  console.log(key, JSON.stringify(r.counts));
}
const totals = Object.values(counts).reduce((t, c) => {
  for (const k of Object.keys(c) as (keyof typeof c)[]) t[k] = (t[k] ?? 0) + c[k];
  return t;
}, {} as Record<string, number>);
const picked = sample(all, SAMPLE, SEED).map((c) => ({ id: conflictId(c), ...c }));
writeFileSync(OUT, JSON.stringify({ date: new Date().toISOString().slice(0, 10), source: BASE, spaces: counts, totals, agentFlagged: flagged, sample: picked }, null, 2));
console.log('totals', JSON.stringify(totals));
if (existsSync(LABELS)) {
  const labels = JSON.parse(readFileSync(LABELS, 'utf8'));
  const sampled = Object.fromEntries(picked.filter((c) => labels[c.id]).map((c) => [c.id, labels[c.id]]));
  console.log('precision', JSON.stringify(precision(sampled)), `labelled ${Object.keys(sampled).length}/${picked.length}`);
}
