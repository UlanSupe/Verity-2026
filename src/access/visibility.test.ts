import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
const { redactConflicts } = await import('./visibility');
type ConflictRow = import('../data/db').ConflictRow;

const row = (a: string, titleA: string, valueA: string, b: string, titleB: string, valueB: string): ConflictRow => ({
  id: 1, pageA: a, pageB: b, titleA, titleB, lastModifiedA: new Date(0), lastModifiedB: new Date(0),
  subject: 'payments-api', attribute: 'port', valueA, valueB, state: 'open',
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
