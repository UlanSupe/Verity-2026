import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
const { redactConflicts, hiddenSides, askFor } = await import('./visibility');
type ConflictRow = import('../data/db').ConflictRow;

const row = (a: string, titleA: string, valueA: string, b: string, titleB: string, valueB: string): ConflictRow => ({
  id: 1, pageA: a, pageB: b, titleA, titleB, lastModifiedA: new Date(0), lastModifiedB: new Date(0),
  subject: 'payments-api', attribute: 'port', valueA, valueB, state: 'open',
  editorA: null, editorB: null, ownerA: null, ownerB: null,
});

describe('redactConflicts', () => {
  it('hides the other page of a conflict when the user cannot see it', () => {
    const [c] = redactConflicts([row('1', 'Old', '8080', '2', 'Secret', '9090')], new Set(['1']));
    expect(c.other).toEqual({ hidden: true });
    expect(c.mine).toEqual({ pageId: '1', title: 'Old', value: '8080' });
    expect(JSON.stringify(c)).not.toContain('Secret');
    expect(JSON.stringify(c)).not.toContain('9090');
  });

  it('drops conflicts where the user sees neither page', () => {
    expect(redactConflicts([row('1', 'A', 'x', '2', 'B', 'y')], new Set())).toEqual([]);
  });

  it('puts the given page on the "mine" side', () => {
    const [c] = redactConflicts([row('1', 'A', 'x', '2', 'B', 'y')], new Set(['1', '2']), '2');
    expect(c.mine.pageId).toBe('2');
    expect(c.other).toEqual({ pageId: '1', title: 'A', value: 'x' });
  });
});

describe('hiddenSides', () => {
  it('lists conflict pages the caller cannot open (trashed pages show up here until a scan forgets them), once each', () => {
    const rows = [row('1', 'Runbook v2', '9090', 'gone', 'Copy', '8080'), row('2', 'Runbook', '8080', 'gone', 'Copy', '9090'), row('1', 'v2', '9090', '2', 'Runbook', '8080')];
    expect(hiddenSides(rows, new Set(['1', '2']))).toEqual(['gone']);
  });
});

describe('who to ask', () => {
  const r = (o: Partial<ConflictRow>): ConflictRow => ({ ...row('1', 'Old', '8080', '2', 'New', '9090'), lastModifiedB: new Date(1000), ...o });
  it('askFor names the last editor of the newer side', () => {
    expect(askFor(r({ editorA: 'u1', editorB: 'u2' }))).toBe('u2');
  });
  it('falls back to the owner of the newer side', () => {
    expect(askFor(r({ editorB: null, ownerB: 'o2' }))).toBe('o2');
  });
  it('askAccountId is undefined when newer side has no editor or owner', () => {
    expect(askFor(r({ editorA: 'u1' }))).toBeUndefined();
    expect(redactConflicts([r({ editorA: 'u1' })], new Set(['1', '2']))[0].askAccountId).toBeUndefined();
  });
  it('names nobody when the caller cannot see the newer page', () => {
    expect(redactConflicts([r({ editorB: 'u2' })], new Set(['1']))[0].askAccountId).toBeUndefined();
    expect(redactConflicts([r({ editorB: 'u2' })], new Set(['1', '2']))[0].askAccountId).toBe('u2');
  });
});
