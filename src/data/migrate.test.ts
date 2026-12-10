import { describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
const runner: any = { enqueue: () => runner, run: vi.fn(async () => { calls.push('migrate'); }) };
vi.mock('@forge/sql', () => ({
  migrationRunner: runner,
  sql: { prepare: () => ({ bindParams: () => ({ execute: async () => { calls.push('query'); return { rows: [] }; } }) }) },
}));
const db = await import('./db');

describe('schema before every query', () => {
  it('the first query of a runtime migrates first, once (agent calls never open a UI that migrates)', async () => {
    await db.getPages(['1']);
    await db.getPages(['2']);
    expect(calls).toEqual(['migrate', 'query', 'query']);
  });
});
