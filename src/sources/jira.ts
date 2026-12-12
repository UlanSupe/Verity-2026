import { asApp, asUser, route } from '@forge/api';
import type { LinkedIssue } from '../types';

const MAX_KEYS = 50;

/**
 * Status of linked issues. One GET per key: JQL `key in (...)` fails outright when any key does not exist.
 * 404 → exists:false. Any auth or network failure → null, so callers skip issue signals instead of guessing.
 */
export async function getIssues(keys: string[]): Promise<LinkedIssue[] | null> {
  try {
    return await Promise.all(keys.slice(0, MAX_KEYS).map(async (key): Promise<LinkedIssue> => {
      const res = await asApp().requestJira(route`/rest/api/3/issue/${key}?fields=resolution,updated,status,resolutiondate,assignee`);
      if (res.status === 404) return { key, exists: false, resolution: null, updated: null, done: false, resolvedAt: null, assigneeId: null };
      if (!res.ok) throw new Error(`jira ${res.status}`);
      const body = await res.json();
      return {
        key, exists: true,
        resolution: body.fields?.resolution?.name ?? null,
        updated: body.fields?.updated ? new Date(body.fields.updated) : null,
        done: body.fields?.status?.statusCategory?.key === 'done',
        resolvedAt: body.fields?.resolutiondate ? new Date(body.fields.resolutiondate) : null,
        assigneeId: body.fields?.assignee?.accountId ?? null,
      };
    }));
  } catch {
    return null;
  }
}

export async function isUserActive(accountId: string): Promise<boolean | null> {
  try {
    const res = await asApp().requestJira(route`/rest/api/3/user?accountId=${accountId}`);
    if (!res.ok) return null;
    return Boolean((await res.json()).active);
  } catch {
    return null;
  }
}

export async function isAssignable(projectKey: string, accountId: string): Promise<boolean> {
  try {
    const res = await asApp().requestJira(route`/rest/api/3/user/assignable/search?project=${projectKey}&accountId=${accountId}`);
    return res.ok && ((await res.json()) as unknown[]).length > 0;
  } catch {
    return false;
  }
}

export async function createIssue(input: {
  projectKey: string; summary: string; descriptionLines: string[]; assigneeId: string | null;
}): Promise<{ key: string; url: string }> {
  const description = {
    type: 'doc', version: 1,
    content: input.descriptionLines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
  };
  const res = await asApp().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: input.projectKey }, issuetype: { name: 'Task' }, summary: input.summary.slice(0, 250), description,
        ...(input.assigneeId ? { assignee: { id: input.assigneeId } } : {}),
      },
    }),
  });
  if (!res.ok) throw new Error(`Could not create Jira issue (${res.status}): ${await res.text()}`);
  const body = await res.json();
  return { key: body.key, url: await browseUrl(body.key, body.self) };
}

let siteBase: string | undefined;
/** The issue's page on the site. `self` from an asApp call is on api.atlassian.com, which does not open in a browser. */
async function browseUrl(key: string, self: string): Promise<string> {
  if (!siteBase) {
    const res = await asApp().requestJira(route`/rest/api/3/serverInfo`).catch(() => null);
    const base = res?.ok ? (await res.json()).baseUrl : undefined;
    if (typeof base === 'string') siteBase = base.replace(/\/$/, '');
  }
  return `${siteBase ?? new URL(self).origin}/browse/${key}`;
}

// ponytail: 10-minute in-memory cache per function instance; new projects show up after that.
let projectCache: { at: number; keys: Set<string> } | null = null;
/** Keys of the site's Jira projects, so "UTF-8" or "SHA-256" in page text are not taken for issues. null if Jira is unreachable. */
export async function projectKeys(): Promise<Set<string> | null> {
  if (projectCache && Date.now() - projectCache.at < 600_000) return projectCache.keys;
  try {
    const keys = new Set<string>();
    for (let startAt = 0; ; startAt += 100) {
      const res = await asApp().requestJira(route`/rest/api/3/project/search?startAt=${startAt}&maxResults=100`);
      if (!res.ok) return null;
      const body = await res.json();
      for (const p of body.values ?? []) keys.add(p.key);
      if (body.isLast !== false || !body.values?.length) break;
    }
    projectCache = { at: Date.now(), keys };
    return keys;
  } catch {
    return null;
  }
}

/** Whether the calling user may create issues in the project. */
export async function canCreateIssues(projectKey: string): Promise<boolean> {
  try {
    const res = await asUser().requestJira(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=CREATE_ISSUES`);
    return res.ok && Boolean((await res.json()).permissions?.CREATE_ISSUES?.havePermission);
  } catch {
    return false;
  }
}

const DOCS_PROP = 'verity-docs';
/** Page ids only: an issue property is readable by anyone who can see the issue, so titles come from Confluence per reader. */
export type DocEntry = { pageId: string; trustScore: number; status: string };
const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

/**
 * Keeps a list of pages in an issue property. The Jira installation of this app has its own database, so the Jira
 * panel reads from here. `entry` null removes the page. Written only on change.
 * ponytail: read-modify-write, two pages scanned at the same instant can drop one entry until the next scan.
 */
async function publishEntry<T extends { pageId: string }>(
  prop: string, issueKey: string, pageId: string, entry: T | null, extra: (pages: T[]) => object = () => ({}),
): Promise<void> {
  const path = route`/rest/api/3/issue/${issueKey}/properties/${prop}`;
  const res = await asApp().requestJira(path);
  if (!res.ok && res.status !== 404) throw new Error(`jira ${res.status}`);
  const stored: { pages?: T[] } | null = res.ok ? ((await res.json()).value ?? null) : null;
  const cur: T[] = stored?.pages ?? [];
  const byId = (a: T, b: T) => a.pageId.localeCompare(b.pageId);
  const next = [...cur.filter((p) => p.pageId !== pageId), ...(entry ? [entry] : [])].sort(byId);
  // count (and minTrust) are indexed by the manifest's jira:entityProperty, so JQL can search them.
  const value = { pages: next, count: next.length, ...extra(next) };
  if (JSON.stringify(value) === JSON.stringify(stored) || (!stored && !next.length)) return;
  const put = await asApp().requestJira(path, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(value) });
  if (!put.ok) throw new Error(`jira ${put.status}: ${await put.text()}`);
}

/** The issue's linked, scored pages. */
export const publishDocs = (issueKey: string, pageId: string, entry: DocEntry | null) =>
  publishEntry(DOCS_PROP, issueKey, pageId, entry, (pages) => (pages.length ? { minTrust: Math.min(...pages.map((p) => p.trustScore)) } : {}));

const STALE_PROP = 'verity-stale-docs';
/** A page edited before this finished issue that still states something the issue changed. */
/** `attribute` and `subject` are the issue's own fact (what it changed), not the page's text. */
export type StaleEntry = { pageId: string; attribute: string; subject: string };
export const publishStaleDocs = (issueKey: string, pageId: string, entry: StaleEntry | null) =>
  publishEntry(STALE_PROP, issueKey, pageId, entry);

/** The pages this issue made stale, read as the calling user (who must be able to see the issue). */
export async function staleDocs(issueKey: string): Promise<StaleEntry[]> {
  const res = await asUser().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${STALE_PROP}`);
  return res.ok ? ((await res.json()).value?.pages ?? []) : [];
}

/** The scored pages linked to an issue, read as the calling user (who must be able to see the issue). */
export async function linkedDocs(issueKey: string): Promise<DocEntry[]> {
  const res = await asUser().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${DOCS_PROP}`);
  return res.ok ? ((await res.json()).value?.pages ?? []) : [];
}

export type IssueForFacts = {
  key: string; gone?: true; summary?: string; description?: unknown; done?: boolean; resolution?: string | null;
  resolvedAt?: Date | null; project?: string; url?: string;
};

/** A finished issue's text, as the app. 404 → gone; any other failure → null, so the caller changes nothing. */
export async function getIssueForFacts(key: string): Promise<IssueForFacts | null> {
  try {
    const res = await asApp().requestJira(route`/rest/api/3/issue/${key}?fields=summary,description,status,resolution,resolutiondate,updated`);
    if (res.status === 404) return { key, gone: true };
    if (!res.ok) return null;
    const { fields = {}, self } = await res.json();
    return {
      key, summary: fields.summary ?? '', description: fields.description ?? null,
      done: fields.status?.statusCategory?.key === 'done', resolution: fields.resolution?.name ?? null,
      // Done without a resolution date (a workflow with no resolution screen): the last update is the closest date.
      resolvedAt: fields.resolutiondate ? new Date(fields.resolutiondate) : fields.updated ? new Date(fields.updated) : null,
      project: key.slice(0, key.lastIndexOf('-')), url: await browseUrl(key, self),
    };
  } catch {
    return null;
  }
}

const MAX_DONE = 500;
/** Issues finished in the last 90 days, newest first, at most 500, in the given projects (null = all). null when Jira cannot be searched. */
export async function doneIssueKeys(projects: string[] | null): Promise<string[] | null> {
  const scope = projects ? ` AND project in (${projects.map((p) => `"${p.replace(/"/g, '')}"`).join(',')})` : '';
  try {
    const keys: string[] = [];
    let nextPageToken: string | undefined;
    do {
      const res = await asApp().requestJira(route`/rest/api/3/search/jql`, {
        method: 'POST', headers: JSON_HEADERS,
        body: JSON.stringify({ jql: `statusCategory = Done AND resolved >= -90d${scope} ORDER BY resolved DESC`, fields: ['summary'], maxResults: 100, nextPageToken }),
      });
      if (!res.ok) return null;
      const body = await res.json();
      keys.push(...(body.issues ?? []).map((i: { key: string }) => i.key));
      nextPageToken = body.nextPageToken;
    } while (nextPageToken && keys.length < MAX_DONE);
    return keys.slice(0, MAX_DONE);
  } catch {
    return null;
  }
}

/** The keys the calling user may open. Any failure hides the issue. */
export async function canBrowse(keys: string[]): Promise<Set<string>> {
  const ok: boolean[] = [];
  // 10 at a time: a page linking many issues must not burst the Jira rate limit.
  for (let i = 0; i < keys.length; i += 10) ok.push(...await Promise.all(keys.slice(i, i + 10).map(async (key) => {
    try {
      return (await asUser().requestJira(route`/rest/api/3/issue/${key}?fields=summary`)).ok;
    } catch {
      return false;
    }
  })));
  return new Set(keys.filter((_, i) => ok[i]));
}

/** True when the app can reach Jira on this site. */
export async function ping(): Promise<boolean> {
  try {
    return (await asApp().requestJira(route`/rest/api/3/myself`)).ok;
  } catch {
    return false;
  }
}
