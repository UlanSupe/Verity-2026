import type { PageEvidence, Settings, Signal, SignalKind, TrustStatus, Verdict } from '../types';

export const WEIGHTS = {
  abandoned: -30,
  conflictOpen: -25,
  conflictConfirmed: -35,
  ownerGone: -15,
  drift: -15,
  staleVerification: -10,
  deadReference: -5,
  superseded: -50,
  verified: 15,
  agentInstructions: -50,
} as const;

// Jira shows resolution names in the site language: English and Russian defaults.
export const ABANDONED = new Set([
  "won't do", "won't fix", 'duplicate', 'cancelled', 'canceled', 'declined', 'obsolete',
  'дубликат', 'отклонено', 'отменено', 'не будет выполнено', 'не будет исправлено', 'устарело',
]);
const DAY = 86_400_000;
const days = (from: Date, to: Date) => Math.floor((to.getTime() - from.getTime()) / DAY);
export const isAbandoned = (resolution: string | null) => !!resolution && ABANDONED.has(resolution.toLowerCase());

/** One message for a signal kind: the first piece of evidence, plus how many more there are. */
const summarize = (messages: string[]) => messages[0] + (messages.length > 1 ? ` (and ${messages.length - 1} more)` : '');
const signal = (kind: SignalKind, weight: number, messages: string[], items: unknown[]): Signal =>
  ({ kind, weight, message: summarize(messages), evidence: { items } });

export function computeSignals(e: PageEvidence, now: Date, s: Settings): Signal[] {
  const out: Signal[] = [];

  if (e.agentInstructions.length)
    out.push(signal('agent-instructions', WEIGHTS.agentInstructions, e.agentInstructions.map((f) => `Contains text addressed to AI agents: '${f}'`), e.agentInstructions));

  if (e.supersededBy) {
    // Only the id is stored: the replacement may be a page some readers cannot open (named at read time).
    out.push(signal('superseded', WEIGHTS.superseded, ['Replaced by a newer page'], [{ pageId: e.supersededBy.pageId }]));
  }

  if (e.openFixTask) out.push(signal('fix-task', 0, [`Fix task ${e.openFixTask} is open`], [{ key: e.openFixTask }]));

  // Unchecked evidence is no evidence: said out loud, and the page cannot be trusted on it (scoreFrom).
  if (e.uncheckedClaims?.length)
    out.push(signal('unchecked-claim', 0, e.uncheckedClaims.map((c) => `Unchecked claim in prose, check the source: '${c}'`), e.uncheckedClaims));

  if (e.linkedIssues === null) out.push(signal('jira-unchecked', 0, ['Linked Jira issues could not be checked'], []));

  if (e.linkedIssues) {
    const abandoned = e.linkedIssues.filter((i) => i.exists && isAbandoned(i.resolution));
    if (abandoned.length)
      out.push(signal('linked-work-abandoned', WEIGHTS.abandoned,
        abandoned.map((i) => `Linked ${i.key} was closed as ${i.resolution}${i.updated ? ` ${days(i.updated, now)} days ago` : ''}`), abandoned));

    // Abandoned issues are already their own signal: drift is about work that kept moving after the page stopped.
    const drifted = e.linkedIssues.filter((i) => i.exists && !isAbandoned(i.resolution) && i.updated
      && days(e.lastModified, i.updated) > s.driftDays);
    if (drifted.length)
      out.push(signal('drift', WEIGHTS.drift,
        drifted.map((i) => `${i.key} changed ${days(e.lastModified, i.updated!)} days after this page was last edited`), drifted));

    const dead = e.linkedIssues.filter((i) => !i.exists);
    if (dead.length) out.push(signal('dead-reference', WEIGHTS.deadReference, dead.map((i) => `${i.key} does not exist`), dead));
  }

  if (e.ownerActive === false) out.push(signal('owner-gone', WEIGHTS.ownerGone, ['The page owner is deactivated'], []));

  // Only the older side of a conflict is penalized; dismissed conflicts are settled.
  const conflicts = e.conflicts.filter((c) => c.state !== 'dismissed' && e.lastModified < c.otherLastModified);
  if (conflicts.length) {
    const weight = conflicts.some((c) => c.state === 'confirmed') ? WEIGHTS.conflictConfirmed : WEIGHTS.conflictOpen;
    // The other side's title and value are not stored: readers see them through redactConflicts only if allowed.
    out.push(signal('fact-conflict', weight,
      conflicts.map((c) => `${c.attribute} of ${c.subject} is ${c.mine} here, but a newer ${c.otherPageId.startsWith('jira:') ? 'Jira issue' : 'page'} says otherwise`),
      // No other page id: stored evidence reaches anyone who can see this page, the other side may be restricted.
      conflicts.map(({ subject, attribute, mine, state }) => ({ subject, attribute, mine, state }))));
  }

  const verifiedDaysAgo = e.verifiedAt ? days(e.verifiedAt, now) : null;
  // A verification covers the version that was read; any later edit ends it.
  const editedSince = e.version != null && e.verifiedVersion != null && e.version > e.verifiedVersion;
  out.push(verifiedDaysAgo !== null && verifiedDaysAgo < s.verificationDays && editedSince
    ? signal('stale-verification', WEIGHTS.staleVerification, [`Verified version ${e.verifiedVersion} by a person; edited since (now version ${e.version})`], [])
    : verifiedDaysAgo !== null && verifiedDaysAgo < s.verificationDays
    ? signal('stale-verification', WEIGHTS.verified, [e.verifiedBy?.startsWith('fix:')
      ? `Verified by closing a fix task ${verifiedDaysAgo} days ago`
      : `Verified by a person ${verifiedDaysAgo} days ago`], [])
    : signal('stale-verification', WEIGHTS.staleVerification,
      [verifiedDaysAgo === null ? 'Never verified by a person' : `Last verified ${verifiedDaysAgo} days ago`], []));

  return out;
}

export function scoreFrom(signals: Signal[]): { score: number; status: TrustStatus } {
  const score = Math.max(0, Math.min(100, 100 + signals.reduce((sum, s) => sum + s.weight, 0)));
  // A page that tries to steer AI agents is risk whatever else speaks for it.
  if (signals.some((s) => s.kind === 'agent-instructions')) return { score, status: 'risk' };
  const status: TrustStatus = score >= 80 ? 'trusted' : score >= 50 ? 'warn' : 'risk';
  // Never trusted while something is unchecked, or while a person has confirmed this page states an old value
  // (a verification since, such as closing the fix task without editing the page, does not undo that).
  const confirmedWrong = signals.some((s) => s.kind === 'fact-conflict'
    && ((s.evidence.items as { state?: string }[] | undefined) ?? []).some((i) => i.state === 'confirmed'));
  if (status === 'trusted' && (confirmedWrong || signals.some((s) => s.kind === 'jira-unchecked'))) return { score, status: 'warn' };
  return { score, status };
}

/** An unscanned page is not known to be wrong: CAUTION. A withheld page is never handed to an agent. */
export function verdictOf(status: TrustStatus | 'unscanned' | null, withheld = false): Verdict {
  if (withheld || status === 'risk') return 'DONT_USE';
  return status === 'trusted' ? 'USE' : 'CAUTION';
}

const RANK: Verdict[] = ['DONT_USE', 'CAUTION', 'USE'];
/** The best verdict among the results; nothing found is nothing to use. */
export const answerVerdict = (verdicts: Verdict[]): Verdict =>
  RANK[Math.max(0, ...verdicts.map((v) => RANK.indexOf(v)))];

export type Receipt = { evidence: 'verified' | 'inferred' | 'unknown'; version: number | null; lastModified: string | null; verifiedVersion: number | null };

/** What a verdict rests on (see TrustedResult.receipt). */
export function receiptOf(r: { status: TrustStatus | null; version: number | null; verifiedVersion: number | null; lastModified: Date } | undefined): Receipt {
  if (!r?.status) return { evidence: 'unknown', version: null, lastModified: null, verifiedVersion: null };
  const verified = r.version != null && r.verifiedVersion === r.version;
  return { evidence: verified ? 'verified' : 'inferred', version: r.version, lastModified: new Date(r.lastModified).toISOString(), verifiedVersion: r.verifiedVersion };
}
