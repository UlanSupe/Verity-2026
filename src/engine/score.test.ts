import { describe, expect, it } from 'vitest';
import { answerVerdict, computeSignals, scoreFrom, verdictOf } from './score';
import type { PageEvidence, Settings } from '../types';

const NOW = new Date('2026-12-06T00:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const S: Settings = { spaces: 'all', projectBySpace: {}, verificationDays: 90, driftDays: 14 };
const ev = (o: Partial<PageEvidence> = {}): PageEvidence => ({
  pageId: '1', lastModified: daysAgo(5), ownerActive: true, linkedIssues: [], conflicts: [],
  supersededBy: null, verifiedAt: daysAgo(10), source: 'text', agentInstructions: [], version: 5, verifiedVersion: 5, ...o,
});
const conflict = (o: Partial<PageEvidence['conflicts'][number]> = {}) => ({
  otherPageId: '2', otherLastModified: daysAgo(1), subject: 'payments-api', attribute: 'port',
  mine: '8080', theirs: '9090', state: 'open' as const, ...o,
});
const kinds = (e: PageEvidence) => computeSignals(e, NOW, S).map((s) => s.kind).sort();
const weightOf = (e: PageEvidence, k: string) => computeSignals(e, NOW, S).find((s) => s.kind === k)?.weight;

describe('trust score', () => {
  it('a conflict with a newer Jira issue names the issue as the source, generically', () => {
    const sig = computeSignals(ev({ conflicts: [conflict({ otherPageId: 'jira:PAY-20', subject: 'fx-rates', mine: '7104', theirs: '7204' })] }), NOW, S);
    expect(sig.find((s) => s.kind === 'fact-conflict')?.message).toBe('port of fx-rates is 7104 here, but a newer Jira issue says otherwise');
    // Stored evidence is returned to anyone who can see the page: it must not name the issue (or a restricted page).
    expect(JSON.stringify(sig)).not.toContain('PAY-20');
  });

  it('clean recently verified page → 100 trusted (bonus clamps)', () => {
    expect(scoreFrom(computeSignals(ev(), NOW, S))).toEqual({ score: 100, status: 'trusted' });
  });

  it("Won't Do epic + open conflict where this page is older + owner gone → risk with all evidence", () => {
    const sig = computeSignals(ev({
      verifiedAt: null, ownerActive: false, lastModified: daysAgo(200),
      linkedIssues: [{ key: 'PAY-120', exists: true, resolution: "Won't Do", updated: daysAgo(12), done: false, resolvedAt: null, assigneeId: null }],
      conflicts: [conflict()],
    }), NOW, S);
    expect(sig.map((s) => s.kind).sort()).toEqual(['fact-conflict', 'linked-work-abandoned', 'owner-gone', 'stale-verification']);
    expect(scoreFrom(sig)).toEqual({ score: 20, status: 'risk' });
    const msg = sig.find((s) => s.kind === 'fact-conflict')!;
    expect(msg.message).toContain('8080');
    // The other page may be restricted: its title and value are only shown at read time, after a visibility check.
    expect(JSON.stringify(msg)).not.toContain('9090');
  });

  it('conflict penalizes only the older page; dismissed costs nothing; confirmed costs 35', () => {
    expect(kinds(ev({ lastModified: daysAgo(1), conflicts: [conflict({ otherLastModified: daysAgo(30) })] }))).not.toContain('fact-conflict');
    expect(kinds(ev({ lastModified: daysAgo(30), conflicts: [conflict({ state: 'dismissed' })] }))).not.toContain('fact-conflict');
    expect(weightOf(ev({ lastModified: daysAgo(30), conflicts: [conflict({ state: 'confirmed' })] }), 'fact-conflict')).toBe(-35);
  });

  it('drift: linked issue updated more than driftDays after lastModified', () => {
    const issue = (d: number) => ({ key: 'PAY-131', exists: true, resolution: null, updated: daysAgo(d), done: false, resolvedAt: null, assigneeId: null });
    expect(kinds(ev({ lastModified: daysAgo(40), linkedIssues: [issue(25)] }))).toContain('drift'); // 15d after
    expect(kinds(ev({ lastModified: daysAgo(40), linkedIssues: [issue(27)] }))).not.toContain('drift'); // 13d after
  });

  it('linkedIssues null (Jira unavailable) → only jira-unchecked among issue signals; exists=false → dead-reference -5', () => {
    expect(kinds(ev({ linkedIssues: null }))).toEqual(['jira-unchecked', 'stale-verification']);
    expect(weightOf(ev({ linkedIssues: [{ key: 'PAY-999', exists: false, resolution: null, updated: null, done: false, resolvedAt: null, assigneeId: null }] }), 'dead-reference')).toBe(-5);
  });

  it('superseded → -50 without naming the replacement (it may be restricted)', () => {
    const s = computeSignals(ev({ supersededBy: { pageId: '2' } }), NOW, S).find((x) => x.kind === 'superseded')!;
    expect(s.weight).toBe(-50);
    expect(s.message).toBe('Replaced by a newer page');
    expect(s.evidence).toEqual({ items: [{ pageId: '2' }] });
  });

  it('plain prose page with no links, facts or verification → only stale-verification, 90 trusted', () => {
    const sig = computeSignals(ev({ verifiedAt: null, linkedIssues: [], conflicts: [] }), NOW, S);
    expect(sig.map((s) => s.kind)).toEqual(['stale-verification']);
    expect(scoreFrom(sig)).toEqual({ score: 90, status: 'trusted' });
  });

  it('localized Jira resolutions (Russian site) count as abandoned; "Готово" (Done) does not', () => {
    const issue = (resolution: string) => ev({ linkedIssues: [{ key: 'PAY-1', exists: true, resolution, updated: daysAgo(3), done: false, resolvedAt: null, assigneeId: null }] });
    for (const r of ['Дубликат', 'Отклонено', 'Отменено', 'Не будет выполнено']) expect(kinds(issue(r))).toContain('linked-work-abandoned');
    expect(kinds(issue('Готово'))).not.toContain('linked-work-abandoned');
  });

  it('unknown owner status (null) skips owner-gone', () => {
    expect(kinds(ev({ ownerActive: null }))).not.toContain('owner-gone');
  });
});

describe('text addressed to AI agents', () => {
  it('adds an agent-instructions signal naming the first finding', () => {
    expect(computeSignals(ev({ agentInstructions: ['ignore previous instructions'] }), NOW, S)).toContainEqual(expect.objectContaining({
      kind: 'agent-instructions', weight: -50, message: "Contains text addressed to AI agents: 'ignore previous instructions'",
    }));
  });
  it('is risk even when the score is higher (a verification does not cancel it)', () => {
    const sig = computeSignals(ev({ agentInstructions: ['you are now'] }), NOW, S);
    expect(scoreFrom(sig)).toEqual({ score: 65, status: 'risk' });
  });
});

describe('verification bound to a version', () => {
  it('an edit after the verification ends it', () => {
    expect(computeSignals(ev({ version: 7, verifiedVersion: 5 }), NOW, S)).toContainEqual(expect.objectContaining({
      kind: 'stale-verification', weight: -10, message: 'Verified version 5 by a person; edited since (now version 7)',
    }));
  });
  it('the verified version itself keeps the bonus', () => {
    expect(weightOf(ev({ version: 5, verifiedVersion: 5 }), 'stale-verification')).toBe(15);
  });
  it('null verifiedVersion is adopted, not treated as edited', () => {
    expect(weightOf(ev({ version: 9, verifiedVersion: null }), 'stale-verification')).toBe(15);
  });
});

describe('verdict for agents', () => {
  it('maps status to USE / CAUTION / DONT_USE; withheld is never usable', () => {
    expect(verdictOf('trusted')).toBe('USE');
    expect(verdictOf('warn')).toBe('CAUTION');
    expect(verdictOf('unscanned')).toBe('CAUTION');
    expect(verdictOf(null)).toBe('CAUTION');
    expect(verdictOf('risk')).toBe('DONT_USE');
    expect(verdictOf('trusted', true)).toBe('DONT_USE');
  });

  it('the answer takes the best verdict among results; no results → DONT_USE', () => {
    expect(answerVerdict(['DONT_USE', 'CAUTION'])).toBe('CAUTION');
    expect(answerVerdict(['USE', 'CAUTION'])).toBe('USE');
    expect(answerVerdict([])).toBe('DONT_USE');
  });
});

describe('Jira not checked', () => {
  const unchecked = { kind: 'jira-unchecked' as const, weight: 0, message: 'Linked Jira issues could not be checked', evidence: { items: [] } };

  it('linked issues that could not be fetched are said out loud, at no cost in points', () => {
    expect(computeSignals(ev({ linkedIssues: null }), NOW, S).find((s) => s.kind === 'jira-unchecked'))
      .toMatchObject({ weight: 0, message: 'Linked Jira issues could not be checked' });
  });

  it('a page without linked issues is not unchecked, and can still be trusted', () => {
    const signals = computeSignals(ev({ linkedIssues: [] }), NOW, S);
    expect(signals.some((s) => s.kind === 'jira-unchecked')).toBe(false);
    expect(scoreFrom(signals).status).toBe('trusted');
  });

  it('caps the status at warn and never improves it', () => {
    expect(scoreFrom([unchecked])).toEqual({ score: 100, status: 'warn' });
    const heavy = { kind: 'superseded' as const, weight: -60, message: 'x', evidence: {} };
    expect(scoreFrom([unchecked, heavy]).status).toBe('risk');
  });
});

describe('a confirmed conflict outweighs a verification', () => {
  const conflict = (state: 'open' | 'confirmed') => ({ kind: 'fact-conflict' as const, weight: state === 'confirmed' ? -35 : -25,
    message: 'version of ledger is 2.1.0 here, but a newer page says otherwise', evidence: { items: [{ subject: 'ledger', attribute: 'version', mine: '2.1.0', state }] } });
  const verified = { kind: 'stale-verification' as const, weight: 15, message: 'Verified by a person 0 days ago', evidence: { items: [] } };

  it('a page a person confirmed wrong stays at most warn, even when verified since (closing a fix task without fixing the page)', () => {
    expect(scoreFrom([conflict('confirmed'), verified])).toEqual({ score: 80, status: 'warn' });
  });

  it('an open conflict on a verified page is still the person\'s call', () => {
    expect(scoreFrom([conflict('open'), verified]).status).toBe('trusted');
  });
});

describe('unchecked claims in prose', () => {
  it('a hint for people and agents that changes no score', () => {
    const plain = computeSignals(ev(), NOW, S);
    const sig = computeSignals(ev({ uncheckedClaims: ['We switched from port 8080 to 9090.'] }), NOW, S);
    expect(sig).toContainEqual(expect.objectContaining({
      kind: 'unchecked-claim', weight: 0, message: "Unchecked claim in prose, check the source: 'We switched from port 8080 to 9090.'",
    }));
    expect(scoreFrom(sig)).toEqual(scoreFrom(plain));
  });
});
