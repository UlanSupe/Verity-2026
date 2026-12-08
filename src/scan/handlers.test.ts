import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ pushed: [] as { body: { pageIds?: string[] } }[] }));
vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
vi.mock('@forge/events', () => ({ Queue: class { push = vi.fn(async (e: never[]) => { h.pushed.push(...e); }); } }));
vi.mock('@forge/api', () => ({ asApp: vi.fn(), asUser: vi.fn(), route: vi.fn(), assumeTrustedRoute: vi.fn() }));
vi.mock('../data/db', async (orig) => ({
  ...(await orig<typeof import('../data/db')>()),
  migrate: vi.fn(async () => {}),
  getSettings: vi.fn(async () => ({ spaces: ['PAYDEMO'], projectBySpace: {}, verificationDays: 90, driftDays: 14 })),
  allPageIds: vi.fn(async () => ['1', 'jira:PAY-20']),
  resetScanProgress: vi.fn(async () => {}),
  addScanDone: vi.fn(async () => {}),
}));
vi.mock('../sources/confluence', () => ({
  getPage: vi.fn(async () => null),
  listSpaceKeys: vi.fn(async () => []),
  listPageIds: async function* () { yield '1'; yield '2'; },
}));
vi.mock('../sources/jira', () => ({
  getIssueForFacts: vi.fn(async () => null), doneIssueKeys: vi.fn(async () => null),
  getIssues: vi.fn(), isUserActive: vi.fn(), projectKeys: vi.fn(), publishDocs: vi.fn(), publishStaleDocs: vi.fn(),
}));
const { toBatches, cloudIdOf, isJiraInstallation, scanConsumer } = await import('./handlers');
const confluence = await import('../sources/confluence');
const jira = await import('../sources/jira');

describe('scan handlers helpers', () => {
  it('toBatches splits ids into groups of 25', () => {
    const ids = Array.from({ length: 60 }, (_, i) => String(i));
    expect(toBatches(ids, 25).map((b) => b.length)).toEqual([25, 25, 10]);
  });

  it('cloudIdOf reads the cloud id from event context or install context ARI', () => {
    expect(cloudIdOf({ context: { cloudId: 'c-1' } })).toBe('c-1');
    expect(cloudIdOf({}, { installContext: 'ari:cloud:confluence::site/abc-123' })).toBe('abc-123');
    expect(cloudIdOf({ cloudId: 'c-2' })).toBe('c-2');
  });

  it('isJiraInstallation: the Jira installation has its own (empty) database and must not scan', () => {
    expect(isJiraInstallation({}, { installContext: 'ari:cloud:jira::site/abc' })).toBe(true);
    expect(isJiraInstallation({ installContext: 'ari:cloud:confluence::site/abc' })).toBe(false);
    expect(isJiraInstallation({}, {})).toBe(false);
  });
});

describe('Jira issues in the scan queue', () => {
  it('scanConsumer routes jira: ids to scanIssue', async () => {
    await scanConsumer({ body: { pageIds: ['jira:PAY-20'], cloudId: 'c' } });
    expect(confluence.getPage).not.toHaveBeenCalled();
    expect(jira.getIssueForFacts).toHaveBeenCalledWith('PAY-20');
  });

  it('fullSweep enqueues pages when doneIssueKeys returns null', async () => {
    h.pushed.length = 0;
    await scanConsumer({ body: { sweep: true, cloudId: 'c' } });
    expect(h.pushed.flatMap((e) => e.body.pageIds ?? []).sort()).toEqual(['1', '2', 'jira:PAY-20']);
  });

  it('fullSweep adds done issues as jira: ids', async () => {
    vi.mocked(jira.doneIssueKeys).mockResolvedValueOnce(['PAY-20', 'PAY-21']);
    h.pushed.length = 0;
    await scanConsumer({ body: { sweep: true, cloudId: 'c' } });
    expect(h.pushed.flatMap((e) => e.body.pageIds ?? []).sort()).toEqual(['1', '2', 'jira:PAY-20', 'jira:PAY-21']);
  });
});
