import { beforeEach, describe, expect, it, vi } from 'vitest';

type Reply = { status: number; body?: unknown } | Error;
const twgKeys: string[] = [];
const routes = { app: new Map<RegExp, Reply>(), user: new Map<RegExp, Reply>(), twg: null as Reply | null };

const puts: unknown[] = [];
const respond = (table: Map<RegExp, Reply>) => vi.fn(async (url: string, opts?: { method?: string; body?: string }) => {
  if (opts?.method === 'PUT') puts.push(JSON.parse(opts.body!));
  for (const [re, reply] of table) if (re.test(url)) {
    if (reply instanceof Error) throw reply;
    return { ok: reply.status < 300, status: reply.status, json: async () => reply.body, text: async () => JSON.stringify(reply.body) };
  }
  return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
});

vi.mock('@forge/api', () => ({
  assumeTrustedRoute: (s: string) => s,
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  asApp: () => ({ requestJira: respond(routes.app), requestConfluence: respond(routes.app) }),
  asUser: () => ({
    requestJira: respond(routes.user), requestConfluence: respond(routes.user),
    requestTeamworkGraph: vi.fn(async (query: string, vars?: { queryKey?: string }) => {
      if (vars?.queryKey) twgKeys.push(vars.queryKey);
      // As the live API does (seen 2026-12-12): an operation without a `company_operation` name is refused with 200 + errors.
      if (!/^\s*query\s+[A-Za-z]{3,}_[A-Za-z0-9]{4,}\b/.test(query)) return { ok: true, status: 200, json: async () => ({ errors: [{ message: 'You must set an operation name of the shape `[company]_[operation]`' }] }) };
      const r = routes.twg!;
      if (r instanceof Error) throw r;
      return { ok: r.status < 300, status: r.status, json: async () => r.body };
    }),
  }),
}));

const { getIssues, getIssueForFacts, doneIssueKeys, publishStaleDocs, publishDocs } = await import('./jira');
const { getPageGraph, ping } = await import('./twg');
const { visiblePageIds, visiblePages, isConfluenceAdmin } = await import('./confluence');
const { canBrowse } = await import('./jira');

beforeEach(() => { routes.app.clear(); routes.user.clear(); routes.twg = null; puts.length = 0; });

describe('jira adapter', () => {
  it('getIssues: missing key → exists:false', async () => {
    routes.app.set(/issue\/PAY-1\b/, { status: 200, body: { key: 'PAY-1', fields: {
      resolution: { name: "Won't Do" }, updated: '2026-11-20T00:00:00.000+0000', status: { statusCategory: { key: 'done' } },
      resolutiondate: '2026-11-19T00:00:00.000+0000', assignee: { accountId: 'acc-1' },
    } } });
    routes.app.set(/issue\/PAY-2\b/, { status: 200, body: { key: 'PAY-2', fields: { resolution: null, updated: null, status: { statusCategory: { key: 'indeterminate' } } } } });
    routes.app.set(/issue\/PAY-404\b/, { status: 404, body: {} });
    expect(await getIssues(['PAY-1', 'PAY-2', 'PAY-404'])).toEqual([
      { key: 'PAY-1', exists: true, resolution: "Won't Do", updated: new Date('2026-11-20T00:00:00.000Z'),
        done: true, resolvedAt: new Date('2026-11-19T00:00:00.000Z'), assigneeId: 'acc-1' },
      { key: 'PAY-2', exists: true, resolution: null, updated: null, done: false, resolvedAt: null, assigneeId: null },
      { key: 'PAY-404', exists: false, resolution: null, updated: null, done: false, resolvedAt: null, assigneeId: null },
    ]);
  });

  it('visiblePageIds: jira: ids are checked with a Jira browse call, the rest with Confluence', async () => {
    routes.user.set(/wiki\/api\/v2\/pages/, { status: 200, body: { results: [{ id: 123 }] } });
    routes.user.set(/issue\/PAY-20\b/, { status: 200, body: { key: 'PAY-20' } });
    routes.user.set(/issue\/PAY-21\b/, { status: 403, body: {} });
    expect(await visiblePageIds(['123', 'jira:PAY-20', 'jira:PAY-21'])).toEqual(new Set(['123', 'jira:PAY-20']));
  });

  it('getIssueForFacts: done issue, gone issue, unreachable Jira', async () => {
    routes.app.set(/issue\/PAY-20\b/, { status: 200, body: {
      key: 'PAY-20', self: 'https://x.atlassian.net/rest/api/3/issue/10020',
      fields: { summary: 'Move', description: { type: 'doc' }, status: { statusCategory: { key: 'done' } }, resolution: { name: 'Done' }, resolutiondate: '2026-11-20T00:00:00.000+0000' },
    } });
    routes.app.set(/issue\/PAY-404\b/, { status: 404, body: {} });
    expect(await getIssueForFacts('PAY-20')).toEqual({
      key: 'PAY-20', summary: 'Move', description: { type: 'doc' }, done: true, resolution: 'Done',
      resolvedAt: new Date('2026-11-20T00:00:00.000Z'), project: 'PAY', url: 'https://x.atlassian.net/browse/PAY-20',
    });
    expect(await getIssueForFacts('PAY-404')).toEqual({ key: 'PAY-404', gone: true });
    routes.app.clear();
    routes.app.set(/issue\/PAY-20\b/, { status: 500, body: {} });
    expect(await getIssueForFacts('PAY-20')).toBeNull();
  });

  it('issue links point at the site, not at api.atlassian.com (what asApp calls return in self)', async () => {
    routes.app.set(/serverInfo/, { status: 200, body: { baseUrl: 'https://one-atlas.atlassian.net' } });
    routes.app.set(/issue\/PAY-4\b/, { status: 200, body: {
      key: 'PAY-4', self: 'https://api.atlassian.com/ex/jira/c-1/rest/api/3/issue/10004', fields: { summary: 'Move', status: { statusCategory: { key: 'done' } } },
    } });
    expect((await getIssueForFacts('PAY-4'))?.url).toBe('https://one-atlas.atlassian.net/browse/PAY-4');
  });

  it('doneIssueKeys: keys from JQL search, null on failure', async () => {
    routes.app.set(/search\/jql/, { status: 200, body: { issues: [{ key: 'PAY-20' }, { key: 'PAY-21' }] } });
    expect(await doneIssueKeys(['PAY'])).toEqual(['PAY-20', 'PAY-21']);
    routes.app.clear();
    routes.app.set(/search\/jql/, { status: 400, body: {} });
    expect(await doneIssueKeys(null)).toBeNull();
  });

  it('getIssues: Jira 403 or network failure → null (signals skipped, never dead-reference)', async () => {
    routes.app.set(/issue\//, { status: 403, body: {} });
    expect(await getIssues(['PAY-1'])).toBeNull();
    routes.app.set(/issue\//, new Error('network'));
    expect(await getIssues(['PAY-1'])).toBeNull();
  });
});

describe('stale-docs issue property', () => {
  it('publishStaleDocs adds the page to verity-stale-docs, and writes nothing when unchanged', async () => {
    const entry = { pageId: '7', attribute: 'port', subject: 'fx-rates' };
    routes.app.set(/properties\/verity-stale-docs/, { status: 404, body: {} });
    await expect(publishStaleDocs('PAY-20', '7', entry)).rejects.toThrow(/jira 404/); // the PUT goes to the same 404 route
    routes.app.clear();
    routes.app.set(/properties\/verity-stale-docs/, { status: 200, body: { value: { pages: [entry] } } });
    await expect(publishStaleDocs('PAY-20', '7', entry)).resolves.toBeUndefined();
  });

  it('carries a page count JQL can search, and adds it to values written before it existed', async () => {
    const entry = { pageId: '7', attribute: 'port', subject: 'fx-rates' };
    routes.app.set(/properties\/verity-stale-docs/, { status: 200, body: { value: { pages: [entry] } } });
    await publishStaleDocs('PAY-20', '7', entry);
    expect(puts).toEqual([{ pages: [entry], count: 1 }]);
  });

  it('removing a page from an issue that has no property writes nothing', async () => {
    await publishStaleDocs('PAY-20', '7', null);
    expect(puts).toEqual([]);
  });

  it('linked docs carry the lowest trust score for JQL', async () => {
    routes.app.set(/properties\/verity-docs/, { status: 200, body: { value: { pages: [{ pageId: '1', trustScore: 90, status: 'trusted' }], count: 1, minTrust: 90 } } });
    await publishDocs('PAY-20', '2', { pageId: '2', trustScore: 35, status: 'risk' });
    expect(puts).toEqual([{ pages: [{ pageId: '1', trustScore: 90, status: 'trusted' }, { pageId: '2', trustScore: 35, status: 'risk' }], count: 2, minTrust: 35 }]);
  });
});

describe('twg adapter', () => {
  it('returns null when TWG errors or returns nothing', async () => {
    routes.twg = new Error('preview disabled');
    expect(await getPageGraph('1', 'cloud')).toBeNull();
    routes.twg = { status: 200, body: { data: { customQuery: { edges: [] } } } };
    expect(await getPageGraph('1', 'cloud')).toBeNull();
  });

  it('collects issue keys and contributor ids from the query result', async () => {
    routes.twg = { status: 200, body: { data: { customQuery: { edges: [
      { node: { columns: [{ key: 'item', value: { __typename: 'CypherQueryResultNode', id: 'ari:cloud:jira:c:issue/1', data: { __typename: 'JiraWorkItem', key: 'PAY-120' } } }] } },
      { node: { columns: [{ key: 'user', value: { __typename: 'CypherQueryResultNode', id: 'ari:cloud:identity::user/u-1', data: null } }] } },
      { node: { key: 'PAY-120' } },
    ] } } } };
    expect(await getPageGraph('1', 'cloud')).toEqual({ issueKeys: ['PAY-120'], contributorIds: ['u-1'] });
  });

  it('asks only the persisted query registered in the Query Builder, by its key', async () => {
    routes.twg = { status: 200, body: { data: { customQuery: { edges: [] } } } };
    twgKeys.length = 0;
    await getPageGraph('1', 'cloud');
    expect(twgKeys).toEqual(['56d75ad1-82cb-4635-9aba-3ca332756eb9']);
  });

  it('ping: a named operation that answers means Teamwork Graph is on', async () => {
    routes.twg = { status: 200, body: { data: { echo: 'verity' } } };
    expect(await ping()).toBe(true);
  });
});

describe('confluence adapter', () => {
  it('visiblePageIds returns only ids the user API returned', async () => {
    routes.user.set(/\/wiki\/api\/v2\/pages\?/, { status: 200, body: { results: [{ id: '1' }] } });
    expect(await visiblePageIds(['1', '2', '3'])).toEqual(new Set(['1']));
  });
});

describe('isConfluenceAdmin', () => {
  beforeEach(() => routes.user.clear());

  it('reads the administer operation', async () => {
    routes.user.set(/user\/current/, { status: 200, body: { operations: [{ operation: 'administer', targetType: 'application' }] } });
    expect(await isConfluenceAdmin()).toBe(true);
    routes.user.clear();
    routes.user.set(/user\/current/, { status: 200, body: { operations: [{ operation: 'use', targetType: 'application' }] } });
    expect(await isConfluenceAdmin()).toBe(false);
  });

  it('lets a missing-consent error through, so the UI can ask the user to allow access', async () => {
    routes.user.set(/user\/current/, Object.assign(new Error('NEEDS_AUTHENTICATION_ERR'), { name: 'NeedsAuthenticationError' }));
    await expect(isConfluenceAdmin()).rejects.toThrow('NEEDS_AUTHENTICATION_ERR');
  });
});

describe('page titles come from Confluence, as the reader', () => {
  it('visiblePages maps the pages the caller can open to their title and link', async () => {
    routes.user.set(/wiki\/api\/v2\/pages/, { status: 200, body: {
      results: [{ id: 7, title: 'fx-rates service', _links: { webui: '/spaces/PAY/pages/7' } }], _links: { base: 'https://x.atlassian.net/wiki' },
    } });
    expect(await visiblePages(['7', '8'])).toEqual(new Map([['7', { title: 'fx-rates service', url: 'https://x.atlassian.net/wiki/spaces/PAY/pages/7' }]]));
  });
});

describe('canBrowse', () => {
  it('checks at most 10 issues at a time', async () => {
    let inFlight = 0; let peak = 0;
    const api = await import('@forge/api');
    const spy = vi.spyOn(api, 'asUser').mockReturnValue({ requestJira: async () => {
      inFlight++; peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      return { ok: true, status: 200 };
    } } as any);
    const keys = Array.from({ length: 25 }, (_, i) => `PAY-${i}`);
    expect((await canBrowse(keys)).size).toBe(25);
    expect(peak).toBeLessThanOrEqual(10);
    spy.mockRestore();
  });
});

describe('Jira fact source edge cases', () => {
  it('doneIssueKeys: newest first, follows nextPageToken, stops at 500 keys', async () => {
    const api = await import('@forge/api');
    const bodies: any[] = [];
    let page = 0;
    const spy = vi.spyOn(api, 'asApp').mockReturnValue({ requestJira: async (_u: string, init: { body: string }) => {
      bodies.push(JSON.parse(init.body));
      page++;
      return { ok: true, status: 200, json: async () => ({
        issues: Array.from({ length: 100 }, (_, i) => ({ key: `PAY-${page * 1000 + i}` })), nextPageToken: `t${page}`,
      }) };
    } } as any);
    const keys = await doneIssueKeys(null);
    spy.mockRestore();
    expect(bodies[0].jql).toMatch(/ORDER BY resolved DESC$/);
    expect(bodies[0].nextPageToken).toBeUndefined();
    expect(bodies[1].nextPageToken).toBe('t1');
    expect(keys).toHaveLength(500);
    expect(bodies).toHaveLength(5);
  });

  it('getIssueForFacts: no resolution date → the last update stands in', async () => {
    routes.app.set(/issue\/PAY-21\b/, { status: 200, body: {
      key: 'PAY-21', self: 'https://x.atlassian.net/rest/api/3/issue/10021',
      fields: { summary: 'Move', status: { statusCategory: { key: 'done' } }, resolution: null, updated: '2026-11-25T00:00:00.000+0000' },
    } });
    expect((await getIssueForFacts('PAY-21'))!.resolvedAt).toEqual(new Date('2026-11-25T00:00:00.000Z'));
  });
});
