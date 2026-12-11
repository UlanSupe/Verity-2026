// Demo data for Verity: a Jira project and a Confluence space with planted drift. Dev utility, not part of the app.
import { loadDemo } from '../src/demo/demo.ts';
// Run: node --env-file=.env scripts/seed.ts   (Node >= 22.18 runs TypeScript directly)
// .env: ATLASSIAN_SITE=your-site.atlassian.net (https:// optional)  ATLASSIAN_EMAIL=you@example.com  ATLASSIAN_API_TOKEN=...

const SITE = process.env.ATLASSIAN_SITE?.trim().replace(/\/$/, '').replace(/^(?!https?:\/\/)/, 'https://');
const EMAIL = process.env.ATLASSIAN_EMAIL;
const TOKEN = process.env.ATLASSIAN_API_TOKEN;
if (!SITE || !EMAIL || !TOKEN) throw new Error('Set ATLASSIAN_SITE, ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN in .env');

const PROJECT = process.env.SEED_PROJECT ?? 'PAY';
const SPACE = process.env.SEED_SPACE ?? 'PAYDEMO';
const AUTH = 'Basic ' + Buffer.from(`${EMAIL}:${TOKEN}`).toString('base64');

async function call(method: string, path: string, body?: unknown): Promise<any> {
  const res = await fetch(SITE + path, {
    method,
    headers: { Authorization: AUTH, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 300)}`), { status: res.status });
  return text ? JSON.parse(text) : null;
}

// ---------- Jira ----------
async function ensureProject(): Promise<void> {
  try {
    await call('GET', `/rest/api/3/project/${PROJECT}`);
    return;
  } catch (e: any) {
    if (e.status !== 404) throw e;
  }
  const me = await call('GET', '/rest/api/3/myself');
  await call('POST', '/rest/api/3/project', {
    key: PROJECT, name: 'Payments Platform', projectTypeKey: 'software', leadAccountId: me.accountId,
    projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
  });
  console.log(`created Jira project ${PROJECT}`);
}

// ---------- Confluence ----------
async function ensureSpace(): Promise<string> {
  const found = await call('GET', `/wiki/api/v2/spaces?keys=${SPACE}`);
  if (found.results?.length) return found.results[0].id;
  const s = await call('POST', '/wiki/rest/api/space', { key: SPACE, name: 'Payments Platform (Verity demo)' });
  console.log(`created space ${SPACE}`);
  return String(s.id);
}

async function main() {
  await ensureProject();
  await ensureSpace();
  const r = await loadDemo(call, { projectKey: PROJECT, spaceKey: SPACE });
  console.log(`issues ${r.issues.join(', ')}; pages created ${r.pagesCreated}, existing ${r.pagesExisting}`);
  if (!r.wontDo) console.warn(`! ${r.issues[0]}: set resolution "Won't Do" by hand (the workflow refused it)`);
  console.log('done. Open the Verity Health page of the space after the scan finishes.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
