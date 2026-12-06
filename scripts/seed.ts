// Demo data for Verity: a Jira project and a Confluence space with planted drift. Dev utility, not part of the app.
import { demoPages } from './demoPages.ts';
// Run: node --env-file=.env scripts/seed.ts   (Node >= 22.18 runs TypeScript directly)
// .env: ATLASSIAN_SITE=https://your-site.atlassian.net  ATLASSIAN_EMAIL=you@example.com  ATLASSIAN_API_TOKEN=...

const SITE = process.env.ATLASSIAN_SITE?.replace(/\/$/, '');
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

async function ensureIssue(summary: string): Promise<string> {
  const found = await call('POST', '/rest/api/3/search/jql', {
    jql: `project = ${PROJECT} AND summary ~ "\\"${summary.replace(/"/g, '')}\\""`, fields: ['summary'], maxResults: 5,
  });
  const hit = found.issues?.find((i: any) => i.fields.summary === summary);
  if (hit) return hit.key;
  const created = await call('POST', '/rest/api/3/issue', {
    fields: { project: { key: PROJECT }, issuetype: { name: 'Task' }, summary },
  });
  console.log(`created ${created.key} ${summary}`);
  return created.key;
}

/** Close an issue as Won't Do. Simplified workflows may not accept a resolution: then say what to do by hand. */
async function closeAsWontDo(key: string): Promise<void> {
  const { transitions } = await call('GET', `/rest/api/3/issue/${key}/transitions`);
  const done = transitions.find((t: any) => t.to?.statusCategory?.key === 'done');
  if (!done) return console.warn(`! ${key}: no done transition — close it as Won't Do by hand`);
  try {
    await call('POST', `/rest/api/3/issue/${key}/transitions`, { transition: { id: done.id }, fields: { resolution: { name: "Won't Do" } } });
  } catch {
    await call('POST', `/rest/api/3/issue/${key}/transitions`, { transition: { id: done.id } });
    console.warn(`! ${key}: closed, but set resolution "Won't Do" by hand (workflow has no resolution screen)`);
  }
}

// ---------- Confluence ----------
async function ensureSpace(): Promise<string> {
  const found = await call('GET', `/wiki/api/v2/spaces?keys=${SPACE}`);
  if (found.results?.length) return found.results[0].id;
  const s = await call('POST', '/wiki/rest/api/space', { key: SPACE, name: 'Payments Platform (Verity demo)' });
  console.log(`created space ${SPACE}`);
  return String(s.id);
}

async function ensurePage(spaceId: string, title: string, storage: string): Promise<void> {
  const found = await call('GET', `/wiki/api/v2/spaces/${spaceId}/pages?title=${encodeURIComponent(title)}`);
  if (found.results?.length) return;
  await call('POST', '/wiki/api/v2/pages', { spaceId, status: 'current', title, body: { representation: 'storage', value: storage } });
  console.log(`created page "${title}"`);
}

async function main() {
  await ensureProject();
  const epic = await ensureIssue('Epic: migrate payments-api to the legacy 8080 gateway');
  const refunds = await ensureIssue('Refund flow: partial refunds for split payments');
  await ensureIssue('Ledger: upgrade to 2.3.0');
  await closeAsWontDo(epic);

  const spaceId = await ensureSpace();
  for (const p of demoPages({ epic, refunds, missing: `${PROJECT}-9999` })) await ensurePage(spaceId, p.title, p.storage);
  console.log('done. Open the Verity Health page of the space after the scan finishes.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
