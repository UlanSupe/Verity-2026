import { beforeEach, describe, expect, it, vi } from 'vitest';

type Reply = { status: number; body?: unknown } | Error;
const routes = { app: new Map<RegExp, Reply>(), user: new Map<RegExp, Reply>(), twg: null as Reply | null };

const respond = (table: Map<RegExp, Reply>) => vi.fn(async (url: string) => {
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
    requestTeamworkGraph: vi.fn(async () => {
      const r = routes.twg!;
      if (r instanceof Error) throw r;
      return { ok: r.status < 300, status: r.status, json: async () => r.body };
    }),
  }),
}));

const { getIssues } = await import('./jira');
const { getPageGraph } = await import('./twg');
const { visiblePageIds, isConfluenceAdmin } = await import('./confluence');

beforeEach(() => { routes.app.clear(); routes.user.clear(); routes.twg = null; });

describe('jira adapter', () => {
  it('getIssues: missing key → exists:false', async () => {
    routes.app.set(/issue\/PAY-1\b/, { status: 200, body: { key: 'PAY-1', fields: { resolution: { name: "Won't Do" }, updated: '2026-11-20T00:00:00.000+0000' } } });
    routes.app.set(/issue\/PAY-404\b/, { status: 404, body: {} });
    expect(await getIssues(['PAY-1', 'PAY-404'])).toEqual([
      { key: 'PAY-1', exists: true, resolution: "Won't Do", updated: new Date('2026-11-20T00:00:00.000Z') },
      { key: 'PAY-404', exists: false, resolution: null, updated: null },
    ]);
  });

  it('getIssues: Jira 403 or network failure → null (signals skipped, never dead-reference)', async () => {
    routes.app.set(/issue\//, { status: 403, body: {} });
    expect(await getIssues(['PAY-1'])).toBeNull();
    routes.app.set(/issue\//, new Error('network'));
    expect(await getIssues(['PAY-1'])).toBeNull();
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
      { node: { key: 'PAY-120' } }, { node: { accountId: 'u-1' } }, { node: { key: 'PAY-120' } },
    ] } } } };
    expect(await getPageGraph('1', 'cloud')).toEqual({ issueKeys: ['PAY-120'], contributorIds: ['u-1'] });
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
