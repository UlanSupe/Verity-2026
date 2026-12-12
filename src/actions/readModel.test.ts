import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
vi.mock('@forge/api', () => ({ asApp: vi.fn(), asUser: vi.fn(), route: vi.fn(), assumeTrustedRoute: vi.fn() }));
const { pageTrust } = await import('./readModel');
type ReadDeps = import('./readModel').ReadDeps;
type PageRow = import('../data/db').PageRow;

const row = (id: string, o: Partial<PageRow> = {}): PageRow => ({
  pageId: id, spaceKey: 'PAY', title: `Page ${id}`, url: `/p/${id}`, lastModified: new Date(0), ownerId: null,
  trustScore: 40, status: 'risk', verifiedBy: null, verifiedAt: null, supersededBy: null, scannedAt: new Date(0), version: null, verifiedVersion: null, lastEditorId: null, fixTaskKey: null, ...o,
});

function deps(o: { visible: string[]; graph?: string[] | null; stored?: string[]; scannedAt?: Date; browsable?: string[]; signals?: import('../types').Signal[]; spaces?: string[] | 'all'; page1?: Partial<PageRow>; contributors?: string[] }) {
  const pages = new Map([['1', row('1', { supersededBy: '2', scannedAt: o.scannedAt ?? new Date(), ...o.page1 })], ['2', row('2')]]);
  const enqueued: string[] = [];
  const twg: Record<string, string[]> = { '1': o.stored ?? [] };
  const d: ReadDeps = {
    visiblePageIds: async (ids) => new Set(ids.filter((id) => o.visible.includes(id))),
    canEdit: async () => false,
    canBrowse: async (keys) => new Set(keys.filter((k) => (o.browsable ?? []).includes(k))),
    getPageGraph: async () => (o.graph || o.contributors ? { issueKeys: o.graph ?? [], contributorIds: o.contributors ?? [] } : null),
    enqueue: async (ids) => { enqueued.push(...ids); },
    db: {
      getPages: async (ids) => ids.flatMap((id) => (pages.has(id) ? [pages.get(id)!] : [])),
      conflictsForPage: async () => [],
      getSignals: async () => o.signals ?? [],
      getSettings: async () => ({ spaces: o.spaces ?? 'all', projectBySpace: {}, verificationDays: 90, driftDays: 14 }),
      twgLinksFor: async (id) => twg[id] ?? [],
      replaceTwgLinks: async (id, keys) => { twg[id] = keys; },
    },
  };
  return { d, enqueued, twg };
}

describe('pageTrust', () => {
  it('refuses a page the caller cannot open: nothing about it leaks', async () => {
    await expect(pageTrust('1', 'reader', 'cloud', deps({ visible: [] }).d)).rejects.toThrow('not found');
  });

  it('names the replacement page only when the caller can open it', async () => {
    expect((await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1'] }).d)).replacement).toBeNull();
    expect((await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1', '2'] }).d)).replacement).toEqual({ title: 'Page 2', url: '/p/2' });
  });

  it('refreshes Teamwork Graph links as the viewer and rescans only when they changed', async () => {
    const t = deps({ visible: ['1'], graph: ['PAY-131'] });
    await pageTrust('1', 'reader', 'cloud', t.d);
    expect(t.twg['1']).toEqual(['PAY-131']);
    expect(t.enqueued).toEqual(['1']);
    await pageTrust('1', 'reader', 'cloud', t.d);
    expect(t.enqueued).toEqual(['1']);
  });

  it('passes on who Teamwork Graph says contributed to the page, as the viewer sees it', async () => {
    expect((await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1'], contributors: ['u-1'] }).d)).contributorIds).toEqual(['u-1']);
    expect((await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1'] }).d)).contributorIds).toEqual([]);
  });

  it('a score older than 10 minutes is rescanned when someone opens the page (linked issues may have changed)', async () => {
    const stale = deps({ visible: ['1'], scannedAt: new Date(Date.now() - 11 * 60_000) });
    await pageTrust('1', 'reader', 'cloud', stale.d);
    expect(stale.enqueued).toEqual(['1']);
    const fresh = deps({ visible: ['1'], scannedAt: new Date(Date.now() - 60_000) });
    await pageTrust('1', 'reader', 'cloud', fresh.d);
    expect(fresh.enqueued).toEqual([]);
  });
});

describe('pageTrust hides issue details from readers without Jira access', () => {
  const abandoned = { kind: 'linked-work-abandoned' as const, weight: -30, message: "Linked PAY-1 was closed as Won't Do",
    evidence: { items: [{ key: 'PAY-1', exists: true, resolution: "Won't Do", updated: null }] } };

  it('generic message for a reader who cannot open PAY-1', async () => {
    const t = await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1'], signals: [abandoned] }).d);
    expect(t.signals[0].message).toBe('A linked Jira issue was closed as abandoned');
  });

  it('full message for a reader who can', async () => {
    const t = await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1'], signals: [abandoned], browsable: ['PAY-1'] }).d);
    expect(t.signals[0].message).toBe("Linked PAY-1 was closed as Won't Do");
  });

  it('no fix-task key for a reader who cannot open it', async () => {
    const fixTask = { kind: 'fix-task' as const, weight: 0, message: 'Fix task PAY-12 is open', evidence: { items: [{ key: 'PAY-12' }] } };
    const t = await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1'], signals: [fixTask], page1: { fixTaskKey: 'PAY-12', verifiedBy: 'fix:PAY-12' } }).d);
    expect(t.signals[0].message).toBe('A fix task for this page is open');
    expect(JSON.stringify(t.row)).not.toContain('PAY-12');
  });

  it('the fix-task key for a reader who can open it', async () => {
    const t = await pageTrust('1', 'reader', 'cloud', deps({ visible: ['1'], browsable: ['PAY-12'], page1: { fixTaskKey: 'PAY-12', verifiedBy: 'fix:PAY-12' } }).d);
    expect(t.row).toMatchObject({ fixTaskKey: 'PAY-12', verifiedBy: 'fix:PAY-12' });
  });
});

describe('pageTrust scans only what Verity covers', () => {
  it('a page outside the chosen spaces is not queued for a scan', async () => {
    const out = deps({ visible: ['3'], spaces: ['PAYDEMO'] });
    await pageTrust('3', 'reader', 'cloud', out.d, { spaceKey: 'OTHER' });
    expect(out.enqueued).toEqual([]);
    const inside = deps({ visible: ['3'], spaces: ['PAYDEMO'] });
    await pageTrust('3', 'reader', 'cloud', inside.d, { spaceKey: 'PAYDEMO' });
    expect(inside.enqueued).toEqual(['3']);
  });

  it('a blog post is not scored or queued', async () => {
    const b = deps({ visible: [] }); // the v2 pages API does not list blog posts
    expect((await pageTrust('3', 'reader', 'cloud', b.d, { contentType: 'blogpost' })).row).toBeNull();
    expect(b.enqueued).toEqual([]);
  });
});
