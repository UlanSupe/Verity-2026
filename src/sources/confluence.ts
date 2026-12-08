import { asApp, asUser, assumeTrustedRoute, route } from '@forge/api';

export type ConfluencePage = {
  pageId: string; spaceKey: string; title: string; url: string; storage: string;
  lastModified: Date; ownerId: string | null; authorId: string;
};

async function json(res: { ok: boolean; status: number; json: () => Promise<any>; text: () => Promise<string> }) {
  if (!res.ok) throw new Error(`confluence ${res.status}: ${await res.text()}`);
  return res.json();
}

const spaceKeyById = new Map<string, string>();
async function spaceKeyOf(spaceId: string): Promise<string> {
  if (!spaceKeyById.has(spaceId)) {
    const s = await json(await asApp().requestConfluence(route`/wiki/api/v2/spaces/${spaceId}`));
    spaceKeyById.set(spaceId, s.key);
  }
  return spaceKeyById.get(spaceId)!;
}

/** null when the page is gone: deleted (404) or no longer current (trashed, archived). */
export async function getPage(id: string): Promise<ConfluencePage | null> {
  const res = await asApp().requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`);
  if (res.status === 404) return null;
  const p = await json(res);
  if (p.status && p.status !== 'current') return null;
  return {
    pageId: String(p.id),
    spaceKey: await spaceKeyOf(String(p.spaceId)),
    title: p.title,
    url: `${p._links?.base ?? ''}${p._links?.webui ?? ''}`,
    storage: p.body?.storage?.value ?? '',
    lastModified: new Date(p.version?.createdAt ?? p.createdAt),
    ownerId: p.ownerId ?? null,
    authorId: p.version?.authorId ?? p.authorId,
  };
}

/** Follows v2 cursor pagination (`_links.next` is a path relative to the site). */
async function* paginate(first: ReturnType<typeof route>): AsyncIterable<any> {
  let next: ReturnType<typeof route> | null = first;
  while (next) {
    const body: any = await json(await asApp().requestConfluence(next));
    yield* body.results ?? [];
    // The cursor link comes from Atlassian's own response, so it is trusted as-is.
    const link: string | undefined = body._links?.next;
    next = link ? assumeTrustedRoute(link.startsWith('/wiki') ? link : `/wiki${link}`) : null;
  }
}

export async function listSpaceKeys(): Promise<string[]> {
  const keys: string[] = [];
  for await (const s of paginate(route`/wiki/api/v2/spaces?type=global&status=current&limit=250`)) keys.push(s.key);
  return keys;
}

export async function* listPageIds(spaceKey: string): AsyncIterable<string> {
  const spaces = await json(await asApp().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`));
  const spaceId = spaces.results?.[0]?.id;
  if (!spaceId) return;
  for await (const p of paginate(route`/wiki/api/v2/spaces/${spaceId}/pages?status=current&limit=250`)) yield String(p.id);
}

/** CQL search as the calling user: results are already limited to what they may see. */
export async function search(cql: string, limit: number): Promise<{ pageId: string; title: string; url: string; excerpt: string }[]> {
  const params = new URLSearchParams({ cql, limit: String(limit) });
  const body = await json(await asUser().requestConfluence(route`/wiki/rest/api/search?${params}`));
  const base = body._links?.base ?? '';
  return (body.results ?? [])
    .filter((r: any) => r.content?.id)
    .map((r: any) => ({
      pageId: String(r.content.id),
      title: r.content.title ?? r.title,
      url: `${base}${r.url ?? r.content._links?.webui ?? ''}`,
      excerpt: String(r.excerpt ?? '').replace(/@@@(end)?hl@@@/g, ''),
    }));
}

/** Which of these pages the calling user can open. */
export async function visiblePageIds(ids: string[]): Promise<Set<string>> {
  const visible = new Set<string>();
  for (let i = 0; i < ids.length; i += 250) {
    const params = new URLSearchParams({ limit: '250' });
    ids.slice(i, i + 250).forEach((id) => params.append('id', id));
    const body = await json(await asUser().requestConfluence(route`/wiki/api/v2/pages?${params}`));
    for (const p of body.results ?? []) visible.add(String(p.id));
  }
  return visible;
}

const TRUST_PROP = 'verity-trust';
type Trust = { score: number; status: string };

/**
 * Publishes a page's score as a content property. The Jira installation of this app has its own database,
 * so the Jira issue panel reads scores from here. Only written when it changed (no write per scan).
 */
export async function publishTrust(pageId: string, value: Trust): Promise<void> {
  const list = await json(await asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties?key=${TRUST_PROP}`));
  const cur = list.results?.[0];
  if (cur && cur.value?.score === value.score && cur.value?.status === value.status) return;
  const init = (method: string, body: unknown) => ({
    method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body),
  });
  await json(await asApp().requestConfluence(
    cur ? route`/wiki/api/v2/pages/${pageId}/properties/${cur.id}` : route`/wiki/api/v2/pages/${pageId}/properties`,
    cur ? init('PUT', { key: TRUST_PROP, value, version: { number: cur.version.number + 1 } }) : init('POST', { key: TRUST_PROP, value })));
}

/** Pages the calling user can open that mention an issue key, with their published score. */
export async function pagesMentioning(issueKey: string): Promise<{ pageId: string; title: string; url: string; trustScore: number | null; status: string | null }[]> {
  const hits = await search(`type = page AND text ~ "\\"${issueKey.replace(/[^A-Z0-9-]/gi, '')}\\""`, 10);
  return Promise.all(hits.map(async (h) => {
    const body = await json(await asUser().requestConfluence(route`/wiki/api/v2/pages/${h.pageId}/properties?key=${TRUST_PROP}`)).catch(() => null);
    const t: Trust | undefined = body?.results?.[0]?.value;
    return { pageId: h.pageId, title: h.title, url: h.url, trustScore: t?.score ?? null, status: t?.status ?? null };
  }));
}

/** Whether the calling user is a Confluence administrator. */
export async function isConfluenceAdmin(): Promise<boolean> {
  try {
    const body = await json(await asUser().requestConfluence(route`/wiki/rest/api/user/current?expand=operations`));
    return (body.operations ?? []).some((o: any) => o.operation === 'administer' && o.targetType === 'application');
  } catch {
    return false;
  }
}

export async function canEdit(pageId: string, accountId: string): Promise<boolean> {
  try {
    const body = await json(await asApp().requestConfluence(route`/wiki/rest/api/content/${pageId}/permission/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ subject: { type: 'user', identifier: accountId }, operation: 'update' }),
    }));
    return Boolean(body.hasPermission);
  } catch {
    return false;
  }
}
