import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
vi.mock('@forge/api', () => ({ asApp: vi.fn(), asUser: vi.fn(), route: vi.fn(), assumeTrustedRoute: vi.fn() }));
vi.mock('@forge/events', () => ({ Queue: class { push = vi.fn(); } }));
const { rankResults } = await import('./context');
const { accountIdOf } = await import('./rovo');
type PageRow = import('../data/db').PageRow;

const hit = (pageId: string) => ({ pageId, title: pageId, url: `/p/${pageId}`, excerpt: `about ${pageId}` });
const row = (pageId: string, trustScore: number, status: PageRow['status'], o: Partial<PageRow> = {}): PageRow => ({
  pageId, spaceKey: 'PAY', title: `T ${pageId}`, url: `/p/${pageId}`, lastModified: new Date(0), ownerId: null,
  trustScore, status, verifiedBy: null, verifiedAt: null, supersededBy: null, scannedAt: new Date(0), ...o,
});
const abandoned = { kind: 'linked-work-abandoned' as const, weight: -30, message: "Linked PAY-120 was closed as Won't Do", evidence: {} };

describe('rankResults', () => {
  it('rank = 0.5/(1+position) + 0.5*trust/100; risk page below trusted page even if it ranks first in search', () => {
    const r = rankResults([hit('old'), hit('new')], { old: row('old', 20, 'risk'), new: row('new', 91, 'trusted') }, { old: [abandoned] });
    expect(r.map((x) => x.pageId)).toEqual(['new', 'old']);
    expect(r[1].warnings).toEqual(["Linked PAY-120 was closed as Won't Do"]);
    expect(r[0].warnings).toEqual([]);
  });

  it('superseded page carries replacedBy; unscanned page gets status "unscanned" and trust 0 for ranking', () => {
    const r = rankResults([hit('a'), hit('b')], { a: row('a', 30, 'risk', { supersededBy: 'c' }), c: row('c', 95, 'trusted') }, {});
    expect(r.find((x) => x.pageId === 'a')!.replacedBy).toEqual({ title: 'T c', url: '/p/c' });
    const b = r.find((x) => x.pageId === 'b')!;
    expect(b).toMatchObject({ status: 'unscanned', trustScore: null });
    expect(r.map((x) => x.pageId)).toEqual(['a', 'b']); // 0.5+0.15=0.65 vs 0.25+0
  });
});

describe('accountIdOf', () => {
  it('reads the caller from the invocation context, never from action inputs', () => {
    expect(accountIdOf({ accountId: 'attacker' }, { accountId: 'real' })).toBe('real');
    expect(accountIdOf({ accountId: 'attacker' }, { principal: { accountId: 'real' } })).toBe('real');
    expect(() => accountIdOf({ accountId: 'attacker' }, {})).toThrow();
  });
});
