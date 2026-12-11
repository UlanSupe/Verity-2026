import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
vi.mock('@forge/api', () => ({ asApp: vi.fn(), asUser: vi.fn(), route: vi.fn(), assumeTrustedRoute: vi.fn() }));
const { recordVerdict, createFixTask, defaultProject, verifyPage, markSuperseded, saveSettings, readSettings } = await import('./service');
type ServiceDeps = import('./service').ServiceDeps;
type PageRow = import('../data/db').PageRow;

const page = (id: string, o: Partial<PageRow> = {}): PageRow => ({
  pageId: id, spaceKey: 'PAY', title: `Page ${id}`, url: `https://x/p/${id}`, lastModified: new Date(0), ownerId: 'owner',
  trustScore: 38, status: 'risk', verifiedBy: null, verifiedAt: null, supersededBy: null, scannedAt: null,
  version: 7, verifiedVersion: null, lastEditorId: 'editor', fixTaskKey: null, ...o,
});

function deps(o: {
  editors?: Record<string, string[]>; active?: boolean; assignable?: boolean; projects?: Record<string, number>; mapping?: Record<string, string>;
  visible?: string[]; canCreate?: boolean; admin?: boolean; gone?: boolean; conflicts?: string[];
  fixTaskKey?: string; fixIssue?: Partial<import('../types').LinkedIssue> | null;
} = {}) {
  const created: Parameters<ServiceDeps['createIssue']>[0][] = [];
  const pages = new Map([['1', page('1', { fixTaskKey: o.fixTaskKey ?? null })], ['2', page('2')]]);
  const fixKeys: [string, string | null][] = [];
  const states: Record<number, string> = {};
  const enqueued: string[] = [];
  const saved: unknown[] = [];
  const d: ServiceDeps = {
    visiblePageIds: async (ids) => new Set(ids.filter((id) => (o.visible ?? ['1', '2']).includes(id))),
    canCreateIssues: async () => o.canCreate ?? true,
    isAdmin: async () => o.admin ?? false,
    canEdit: async (pageId, accountId) => (o.editors?.[pageId] ?? []).includes(accountId),
    isUserActive: async () => o.active ?? true,
    isAssignable: async () => o.assignable ?? true,
    createIssue: async (input) => { created.push(input); return { key: 'PAY-500', url: 'https://x/browse/PAY-500' }; },
    enqueue: async (ids) => { enqueued.push(...ids); },
    getIssues: async (keys) => (o.fixIssue === null ? null : keys.map((key) => ({
      key, exists: true, resolution: null, updated: null, done: false, resolvedAt: null, assigneeId: null, ...o.fixIssue,
    }))),
    displayNames: async (ids) => Object.fromEntries(ids.filter((i) => i === 'u2').map((i) => [i, 'Ann Lee'])),
    getPage: async (id) => (o.gone ? null : { pageId: id, spaceKey: 'PAY', title: `Page ${id}`, url: '', storage: '', lastModified: new Date(0), ownerId: 'owner', authorId: 'owner', version: 7, lastEditorId: 'editor' }),
    db: {
      getPages: async (ids) => ids.flatMap((id) => (pages.has(id) ? [pages.get(id)!] : [])),
      setVerified: async (id, verifiedBy, verifiedAt, verifiedVersion) => { pages.set(id, { ...pages.get(id)!, verifiedBy, verifiedAt, verifiedVersion }); },
      setSupersededBy: async (id, supersededBy) => { pages.set(id, { ...pages.get(id)!, supersededBy }); },
      setFixTask: async (id, key) => { fixKeys.push([id, key]); pages.set(id, { ...pages.get(id)!, fixTaskKey: key }); },
      saveSettings: async (s) => { saved.push(s); },
      getConflict: async (id) => (id === 7 ? {
        id: 7, pageA: '1', pageB: '2', titleA: 'A', titleB: 'B', lastModifiedA: new Date(0), lastModifiedB: new Date(0),
        subject: 's', attribute: 'a', valueA: 'x', valueB: 'y', state: 'open', editorA: null, editorB: null, ownerA: null, ownerB: null,
      } : null),
      setConflictState: async (id, state) => { states[id] = state; },
      getSignals: async () => [
        { kind: 'linked-work-abandoned', weight: -30, message: "Linked PAY-120 was closed as Won't Do", evidence: {} },
        { kind: 'stale-verification', weight: 15, message: 'Verified recently', evidence: {} },
      ],
      getSettings: async () => ({ spaces: 'all', projectBySpace: o.mapping ?? {}, verificationDays: 90, driftDays: 14 }),
      projectCounts: async () => o.projects ?? { PAY: 3, OPS: 1 },
      conflictsForPage: async () => (o.conflicts ?? []).map((c, i) => ({
        id: i, pageA: '1', pageB: '2', titleA: 'Page 1', titleB: 'Platform changes — November', lastModifiedA: new Date(0), lastModifiedB: new Date(1000),
        subject: 'notifications', attribute: 'port', valueA: '7120', valueB: '7220', state: 'open' as const,
        editorA: null, editorB: c, ownerA: null, ownerB: null,
      })),
    },
  };
  return { d, created, pages, states, enqueued, saved, fixKeys };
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
    expect(t.pages.get('1')!.verifiedVersion).toBe(7);
    expect(t.enqueued).toEqual(['1']);
  });

  it('verifyPage on a page that is gone is not found', async () => {
    await expect(verifyPage('1', 'editor', deps({ editors: { '1': ['editor'] }, gone: true }).d)).rejects.toThrow('not found');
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

  it('markSuperseded refuses a replacement page the caller cannot open', async () => {
    const t = deps({ editors: { '1': ['editor'] }, visible: ['1'] });
    await expect(markSuperseded('1', '2', 'editor', t.d)).rejects.toThrow('not found');
    expect(t.pages.get('1')!.supersededBy).toBeNull();
    const ok = deps({ editors: { '1': ['editor'] } });
    await markSuperseded('1', '2', 'editor', ok.d);
    expect(ok.pages.get('1')!.supersededBy).toBe('2');
  });

  it('createFixTask needs the caller to be allowed to create issues in the project', async () => {
    const t = deps({ editors: { '1': ['editor'] }, canCreate: false });
    await expect(createFixTask('1', 'editor', undefined, t.d)).rejects.toThrow('Forbidden');
    expect(t.created).toEqual([]);
  });

  it('readSettings is for Confluence admins only', async () => {
    await expect(readSettings(deps({}).d, async () => ['PAY'])).rejects.toThrow('Forbidden');
    expect((await readSettings(deps({ admin: true }).d, async () => ['PAY'])).spaces).toEqual(['PAY']);
  });

  it('saveSettings is for Confluence admins only, and cleans the input', async () => {
    const t = deps();
    await expect(saveSettings({ spaces: 'all', projectBySpace: {}, verificationDays: 90, driftDays: 14 }, t.d)).rejects.toThrow('Forbidden');
    expect(t.saved).toEqual([]);
    const a = deps({ admin: true });
    await saveSettings({ spaces: ['PAY', 7] as never, projectBySpace: { PAY: ' pay ', X: 'bad key!' }, verificationDays: -1, driftDays: 30 }, a.d);
    expect(a.saved).toEqual([{ spaces: ['PAY', '7'], projectBySpace: { PAY: 'PAY' }, verificationDays: 90, driftDays: 30 }]);
  });
});

describe('fix task names who to ask', () => {
  it('adds one "Ask" line per open conflict, with the newer page', async () => {
    const t = deps({ editors: { '1': ['editor'] }, conflicts: ['u2', 'u9'] });
    await createFixTask('1', 'editor', 'PAY', t.d);
    expect(t.created[0].descriptionLines).toContain('Ask Ann Lee (last edited Platform changes — November)');
    expect(t.created[0].descriptionLines).toContain('Ask the last editor of Platform changes — November');
  });
});

describe('one fix task per page', () => {
  const editor = { editors: { '1': ['editor'] } };

  it('an open fix task is returned instead of creating a second one', async () => {
    const t = deps({ ...editor, fixTaskKey: 'PAY-12', fixIssue: { done: false } });
    expect(await createFixTask('1', 'editor', undefined, t.d)).toEqual({ key: 'PAY-12', url: 'https://x/browse/PAY-12', existing: true });
    expect(t.created).toHaveLength(0);
  });

  it('no second fix task while the stored one cannot be checked', async () => {
    const t = deps({ ...editor, fixTaskKey: 'PAY-12', fixIssue: null });
    await expect(createFixTask('1', 'editor', undefined, t.d)).rejects.toThrow(/could not be checked/);
    expect(t.created).toHaveLength(0);
  });

  it('the open fix task is not named to someone who cannot create issues in its project', async () => {
    const t = deps({ ...editor, fixTaskKey: 'PAY-12', fixIssue: { done: false }, canCreate: false });
    await expect(createFixTask('1', 'editor', undefined, t.d)).rejects.toThrow(/permission to create issues in PAY/);
  });

  it('a closed fix task is replaced by a new one, and the new key is stored', async () => {
    const t = deps({ ...editor, fixTaskKey: 'PAY-12', fixIssue: { done: true, resolution: 'Done' } });
    expect((await createFixTask('1', 'editor', undefined, t.d)).key).toBe('PAY-500');
    expect(t.created).toHaveLength(1);
    expect(t.fixKeys).toEqual([['1', 'PAY-500']]);
  });

  it('a deleted fix task is replaced by a new one', async () => {
    const t = deps({ ...editor, fixTaskKey: 'PAY-12', fixIssue: { exists: false } });
    expect((await createFixTask('1', 'editor', undefined, t.d)).key).toBe('PAY-500');
  });

  it('the first fix task is created and its key stored', async () => {
    const t = deps(editor);
    await createFixTask('1', 'editor', undefined, t.d);
    expect(t.fixKeys).toEqual([['1', 'PAY-500']]);
  });
});

describe('replacement pages', () => {
  it('only Confluence pages can replace a page, or be replaced', async () => {
    const t = deps({ editors: { '1': ['editor'], 'jira:PAY-4': ['editor'] }, visible: ['1', 'jira:PAY-4'] });
    await expect(markSuperseded('1', 'jira:PAY-4', 'editor', t.d)).rejects.toThrow('Only Confluence pages can replace a page');
    await expect(markSuperseded('jira:PAY-4', '1', 'editor', t.d)).rejects.toThrow('Only Confluence pages can replace a page');
  });
});

describe('fix task link', () => {
  it('links to the site, even when Jira answers through the API gateway (Rovo and MCP calls)', async () => {
    const t = deps({ editors: { '1': ['editor'] } });
    t.d.createIssue = async () => ({ key: 'PAY-5', url: 'https://api.atlassian.com/browse/PAY-5' });
    expect((await createFixTask('1', 'editor', undefined, t.d)).url).toBe('https://x/browse/PAY-5');
  });
});
