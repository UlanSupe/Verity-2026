import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
const { orderConflict, placeholders, pairHash } = await import('./db');

describe('db helpers', () => {
  it('orderConflict sorts page ids numerically and swaps values with them', () => {
    expect(orderConflict({ pageA: '10', pageB: '9', subject: 's', attribute: 'a', valueA: 'x', valueB: 'y' }))
      .toEqual({ pageA: '9', pageB: '10', subject: 's', attribute: 'a', valueA: 'y', valueB: 'x' });
  });

  it('pairHash is the same whichever page found the conflict', () => {
    const c = { pageA: '1', pageB: '2', subject: 's', attribute: 'a', valueA: 'x', valueB: 'y' };
    expect(pairHash(c)).toBe(pairHash({ ...c, pageA: '2', pageB: '1', valueA: 'y', valueB: 'x' }));
    expect(pairHash(c)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('placeholders builds a bound-parameter list', () => {
    expect(placeholders(3)).toBe('?,?,?');
  });
});
