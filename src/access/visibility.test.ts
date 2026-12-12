import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
const { redactConflicts, hiddenSides, askFor, redactIssueSignals, issueKeysIn } = await import('./visibility');
type ConflictRow = import('../data/db').ConflictRow;

const row = (a: string, titleA: string, valueA: string, b: string, titleB: string, valueB: string): ConflictRow => ({
  id: 1, pageA: a, pageB: b, titleA, titleB, lastModifiedA: new Date(0), lastModifiedB: new Date(1000), versionA: 2, versionB: null,
  subject: 'payments-api', attribute: 'port', valueA, valueB, state: 'open',
  editorA: null, editorB: null, ownerA: null, ownerB: null,
});

describe('redactConflicts', () => {
  it('hides the other page of a conflict when the user cannot see it', () => {
    const [c] = redactConflicts([row('1', 'Old', '8080', '2', 'Secret', '9090')], new Set(['1']));
    expect(c.other).toEqual({ hidden: true });
    expect(c.mine).toEqual({ pageId: '1', title: 'Old', value: '8080', editedAt: '1970-01-01T00:00:00.000Z', version: 2, newer: false });
    expect(JSON.stringify(c)).not.toContain('Secret');
    expect(JSON.stringify(c)).not.toContain('9090');
  });

  it('drops conflicts where the user sees neither page', () => {
    expect(redactConflicts([row('1', 'A', 'x', '2', 'B', 'y')], new Set())).toEqual([]);
  });

  it('puts the given page on the "mine" side', () => {
    const [c] = redactConflicts([row('1', 'A', 'x', '2', 'B', 'y')], new Set(['1', '2']), '2');
    expect(c.mine.pageId).toBe('2');
    expect(c.other).toEqual({ pageId: '1', title: 'A', value: 'x', editedAt: '1970-01-01T00:00:00.000Z', version: 2, newer: false });
    expect(c.mine).toMatchObject({ editedAt: '1970-01-01T00:00:01.000Z', version: null, newer: true });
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

describe('issue details in signals', () => {
  const issue = (key: string) => ({ key, exists: true, resolution: "Won't Do", updated: null });
  const abandoned = { kind: 'linked-work-abandoned' as const, weight: -30, message: "Linked PAY-1 was closed as Won't Do 3 days ago (and 1 more)",
    evidence: { items: [issue('PAY-1'), issue('PAY-2')], source: 'text' } };
  const drift = { kind: 'drift' as const, weight: -15, message: 'PAY-3 changed 20 days after this page was last edited', evidence: { items: [issue('PAY-3')] } };
  const dead = { kind: 'dead-reference' as const, weight: -5, message: 'PAY-9 does not exist', evidence: { items: [issue('PAY-9')] } };
  const conflict = { kind: 'fact-conflict' as const, weight: -25, message: 'port differs', evidence: { items: [] } };

  it('collects the issue keys of issue-based signals only', () => {
    expect(issueKeysIn([abandoned, drift, dead, conflict]).sort()).toEqual(['PAY-1', 'PAY-2', 'PAY-3', 'PAY-9']);
  });

  it('a reader who cannot open every issue in a signal gets a generic message; points stay', () => {
    const [a] = redactIssueSignals([abandoned], new Set(['PAY-1']));
    expect(a).toMatchObject({ kind: 'linked-work-abandoned', weight: -30, message: 'A linked Jira issue was closed as abandoned' });
    expect(a.evidence.items).toEqual([]);
    expect(a.evidence.source).toBe('text');
  });

  it('a reader who can open every issue sees the signal unchanged', () => {
    expect(redactIssueSignals([abandoned], new Set(['PAY-1', 'PAY-2']))).toEqual([abandoned]);
  });

  it('generic messages for drift and dead references; other kinds untouched', () => {
    const out = redactIssueSignals([drift, dead, conflict], new Set());
    expect(out.map((s) => s.message)).toEqual([
      'Linked Jira work changed after this page was last edited', 'A linked Jira issue does not exist', 'port differs',
    ]);
  });
});
