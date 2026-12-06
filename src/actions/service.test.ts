import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
vi.mock('@forge/api', () => ({ asApp: vi.fn(), asUser: vi.fn(), route: vi.fn(), assumeTrustedRoute: vi.fn() }));
const { recordVerdict, createFixTask, defaultProject, verifyPage } = await import('./service');
type ServiceDeps = import('./service').ServiceDeps;
type PageRow = import('../data/db').PageRow;

const page = (id: string, o: Partial<PageRow> = {}): PageRow => ({
  pageId: id, spaceKey: 'PAY', title: `Page ${id}`, url: `https://x/p/${id}`, lastModified: new Date(0), ownerId: 'owner',
  trustScore: 38, status: 'risk', verifiedBy: null, verifiedAt: null, supersededBy: null, scannedAt: null, ...o,
});

function deps(o: { editors?: Record<string, string[]>; active?: boolean; assignable?: boolean; projects?: Record<string, number>; mapping?: Record<string, string> } = {}) {
  const created: Parameters<ServiceDeps['createIssue']>[0][] = [];
  const pages = new Map([['1', page('1')], ['2', page('2')]]);
  const states: Record<number, string> = {};
  const enqueued: string[] = [];
  const d: ServiceDeps = {
    canEdit: async (pageId, accountId) => (o.editors?.[pageId] ?? []).includes(accountId),
    isUserActive: async () => o.active ?? true,
    isAssignable: async () => o.assignable ?? true,
    createIssue: async (input) => { created.push(input); return { key: 'PAY-500', url: 'https://x/browse/PAY-500' }; },
    enqueue: async (ids) => { enqueued.push(...ids); },
    db: {
      getPages: async (ids) => ids.flatMap((id) => (pages.has(id) ? [pages.get(id)!] : [])),
      upsertPage: async (r) => { pages.set(r.pageId, r); },
      getConflict: async (id) => (id === 7 ? {
        id: 7, pageA: '1', pageB: '2', titleA: 'A', titleB: 'B', lastModifiedA: new Date(0), lastModifiedB: new Date(0),
        subject: 's', attribute: 'a', valueA: 'x', valueB: 'y', state: 'open',
      } : null),
      setConflictState: async (id, state) => { states[id] = state; },
      getSignals: async () => [
        { kind: 'linked-work-abandoned', weight: -30, message: "Linked PAY-120 was closed as Won't Do", evidence: {} },
        { kind: 'stale-verification', weight: 15, message: 'Verified recently', evidence: {} },
      ],
      getSettings: async () => ({ spaces: 'all', projectBySpace: o.mapping ?? {}, verificationDays: 90, driftDays: 14 }),
      projectCounts: async () => o.projects ?? { PAY: 3, OPS: 1 },
    },
  };
  return { d, created, pages, states, enqueued };
}

describe('service', () => {
  it('recordVerdict requires edit permission on at least one page', async () => {
    await expect(recordVerdict(7, 'dismissed', 'reader', deps().d)).rejects.toThrow('Forbidden');
    const ok = deps({ editors: { '2': ['editor'] } });
    await recordVerdict(7, 'dismissed', 'editor', ok.d);
    expect(ok.states[7]).toBe('dismissed');
    expect(ok.enqueued.sort()).toEqual(['1', '2']);
  });

  it('verifyPage stamps who and when, then rescans', async () => {
    const t = deps({ editors: { '1': ['editor'] } });
    await verifyPage('1', 'editor', t.d);
    expect(t.pages.get('1')!.verifiedBy).toBe('editor');
    expect(t.pages.get('1')!.verifiedAt).toBeInstanceOf(Date);
    expect(t.enqueued).toEqual(['1']);
  });

  it('createFixTask assigns owner only if active and assignable, else unassigned with a triage note', async () => {
    const a = deps({ editors: { '1': ['editor'] } });
    expect(await createFixTask('1', 'editor', undefined, a.d)).toEqual({ key: 'PAY-500', url: 'https://x/browse/PAY-500' });
    expect(a.created[0]).toMatchObject({ projectKey: 'PAY', assigneeId: 'owner', summary: 'Verity: review "Page 1" (trust 38)' });
    expect(a.created[0].descriptionLines).toContain("Linked PAY-120 was closed as Won't Do");
    expect(a.created[0].descriptionLines.join('\n')).not.toContain('Verified recently');

    const b = deps({ editors: { '1': ['editor'] }, active: false });
    await createFixTask('1', 'editor', undefined, b.d);
    expect(b.created[0].assigneeId).toBeNull();
    expect(b.created[0].descriptionLines.join('\n')).toContain('owner is not available');
  });

  it('defaultProject picks the mapped project, else the most linked one', async () => {
    expect(await defaultProject('PAY', deps().d)).toBe('PAY');
    expect(await defaultProject('PAY', deps({ mapping: { PAY: 'OPS' } }).d)).toBe('OPS');
    expect(await defaultProject('PAY', deps({ projects: {} }).d)).toBeNull();
  });
});
