import { describe, expect, it, vi } from 'vitest';
import type { ConflictCandidate, Fact, LinkedIssue, Signal, StoredFact } from '../types';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
const { DEFAULT_SETTINGS, orderConflict, pairHash } = await import('../data/db');
const { scanPage } = await import('./scanPage');
type PageRow = import('../data/db').PageRow;
type ScanDeps = import('./scanPage').ScanDeps;

const NOW = new Date('2026-12-06T00:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const page = (id: string, title: string, storage: string, age: number) =>
  ({ pageId: id, spaceKey: 'PAY', title, url: `/p/${id}`, storage, lastModified: daysAgo(age), ownerId: 'owner', authorId: 'owner' });

function fakeDeps(o: {
  pages: Record<string, ReturnType<typeof page>>;
  issues?: Record<string, Partial<LinkedIssue>>;
  twg?: { issueKeys: string[]; contributorIds: string[] } | null;
}) {
  const rows = new Map<string, PageRow>();
  const facts = new Map<string, Fact[]>();
  const conflicts = new Map<string, ConflictCandidate & { state: 'open' }>();
  const signals = new Map<string, Signal[]>();
  const links = new Map<string, string[]>();
  const enqueued: string[] = [];
  const deps: ScanDeps = {
    cloudId: 'cloud',
    getPage: async (id) => o.pages[id],
    getIssues: async (keys) => keys.map((key) => ({ key, exists: true, resolution: null, updated: null, ...o.issues?.[key] })),
    isUserActive: async () => true,
    getPageGraph: async () => o.twg ?? null,
    enqueue: async (ids) => { enqueued.push(...ids); },
    db: {
      getSettings: async () => DEFAULT_SETTINGS,
      getPages: async (ids) => ids.flatMap((id) => (rows.has(id) ? [rows.get(id)!] : [])),
      upsertPage: async (r) => { rows.set(r.pageId, r); },
      replaceFacts: async (id, f) => { facts.set(id, f); },
      factsMatching: async (keys) => [...facts].flatMap(([pageId, fs]) => fs
        .filter((f) => keys.some((k) => k.subject === f.subject && k.attribute === f.attribute))
        .map((f): StoredFact => ({ ...f, pageId }))),
      syncConflicts: async (id, found) => {
        for (const [h, c] of conflicts) if (c.pageA === id || c.pageB === id) conflicts.delete(h);
        for (const c of found) conflicts.set(pairHash(c), { ...orderConflict(c), state: 'open' });
      },
      conflictsForPage: async (id) => [...conflicts.values()].filter((c) => c.pageA === id || c.pageB === id).map((c, i) => ({
        ...c, id: i, titleA: rows.get(c.pageA)!.title, titleB: rows.get(c.pageB)!.title,
        lastModifiedA: rows.get(c.pageA)!.lastModified, lastModifiedB: rows.get(c.pageB)!.lastModified,
      })),
      replaceLinks: async (id, keys) => { links.set(id, keys); },
      replaceSignals: async (id, s) => { signals.set(id, s); },
    },
  };
  return { deps, rows, conflicts, signals, links, enqueued };
}

const oldRunbook = page('1', 'Payments API Runbook', '<h2>payments-api</h2><table><tr><td>Port</td><td>8080</td></tr></table><p>Epic PAY-120</p>', 200);
const newRunbook = page('2', 'Payments API Runbook v2', '<h2>payments-api</h2><table><tr><td>Port</td><td>9090</td></tr></table>', 1);

describe('scanPage', () => {
  it('scans page: links, facts, conflicts on both pages, signals, score', async () => {
    const f = fakeDeps({ pages: { '1': oldRunbook, '2': newRunbook }, issues: { 'PAY-120': { resolution: "Won't Do", updated: daysAgo(12) } } });
    await scanPage('2', f.deps, NOW);
    const row = await scanPage('1', f.deps, NOW);
    expect(row.status).toBe('risk');
    expect(f.conflicts.size).toBe(1);
    expect(f.signals.get('1')!.map((s) => s.kind)).toContain('linked-work-abandoned');
    expect(f.signals.get('1')!.map((s) => s.kind)).toContain('fact-conflict');
    expect(f.enqueued).toEqual(['2']); // the other side of a new conflict is rescanned once
    await scanPage('2', f.deps, NOW);
    expect(f.signals.get('2')!.map((s) => s.kind)).not.toContain('fact-conflict'); // newer page not penalized
    expect(f.enqueued).toEqual(['2']); // no ping-pong: the conflict already existed
  });

  it('rescan after the value is fixed removes the conflict', async () => {
    const f = fakeDeps({ pages: { '1': oldRunbook, '2': newRunbook } });
    await scanPage('2', f.deps, NOW);
    await scanPage('1', f.deps, NOW);
    f.deps.getPage = async (id) => (id === '1' ? { ...oldRunbook, storage: oldRunbook.storage.replace('8080', '9090') } : newRunbook);
    await scanPage('1', f.deps, NOW);
    expect(f.conflicts.size).toBe(0);
    expect(f.signals.get('1')!.map((s) => s.kind)).not.toContain('fact-conflict');
  });

  it('TWG null → source "text"; TWG keys merged with text keys → source "twg"', async () => {
    const f = fakeDeps({ pages: { '1': oldRunbook } });
    await scanPage('1', f.deps, NOW);
    expect(f.links.get('1')).toEqual(['PAY-120']);
    const g = fakeDeps({
      pages: { '1': oldRunbook }, twg: { issueKeys: ['PAY-131'], contributorIds: [] },
      issues: { 'PAY-131': { resolution: 'Duplicate', updated: daysAgo(2) } }, // gives a link-based signal to carry the source
    });
    await scanPage('1', g.deps, NOW);
    expect(g.links.get('1')).toEqual(['PAY-120', 'PAY-131']);
    expect(g.signals.get('1')!.some((s) => s.evidence.source === 'twg')).toBe(true);
  });

  it('keeps verification and superseded marks across rescans', async () => {
    const f = fakeDeps({ pages: { '1': oldRunbook } });
    await scanPage('1', f.deps, NOW);
    f.rows.set('1', { ...f.rows.get('1')!, verifiedAt: daysAgo(3), verifiedBy: 'u' });
    const row = await scanPage('1', f.deps, NOW);
    expect(row.verifiedAt).toEqual(daysAgo(3));
    expect(f.signals.get('1')!.find((s) => s.kind === 'stale-verification')!.weight).toBe(15);
  });
});
