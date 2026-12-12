export type ParsedPage = {
  headings: { level: number; text: string }[];
  tables: { heading: string; header: string[] | null; rows: string[][] }[];
  labelLines: { heading: string; label: string; value: string }[];
  envVars: { heading: string; name: string; value: string }[];
  jiraKeys: string[];
  text: string;
};

export type Fact = { subject: string; attribute: string; value: string; normValue: string; excerpt: string };
export type StoredFact = Fact & { pageId: string };
export type ConflictCandidate = { pageA: string; pageB: string; subject: string; attribute: string; valueA: string; valueB: string };
export type ConflictState = 'open' | 'confirmed' | 'dismissed';

export type SignalKind =
  | 'linked-work-abandoned'
  | 'drift'
  | 'owner-gone'
  | 'fact-conflict'
  | 'superseded'
  | 'stale-verification'
  | 'dead-reference'
  | 'agent-instructions'
  | 'jira-unchecked'
  | 'unchecked-claim'
  | 'fix-task';
export type Signal = { kind: SignalKind; weight: number; message: string; evidence: Record<string, unknown> };
export type TrustStatus = 'trusted' | 'warn' | 'risk';
/** What an agent should do with a page: answer from it, answer with a warning, or not use it. */
export type Verdict = 'USE' | 'CAUTION' | 'DONT_USE';

export type LinkedIssue = {
  key: string; exists: boolean; resolution: string | null; updated: Date | null;
  /** Status category is done; when it was resolved and who it was assigned to (fix tasks use both). */
  done: boolean; resolvedAt: Date | null; assigneeId: string | null;
};

export type PageEvidence = {
  pageId: string;
  lastModified: Date;
  ownerActive: boolean | null;
  linkedIssues: LinkedIssue[] | null;
  conflicts: {
    otherPageId: string;
    otherLastModified: Date;
    subject: string;
    attribute: string;
    mine: string;
    theirs: string;
    state: ConflictState;
  }[];
  supersededBy: { pageId: string } | null;
  verifiedAt: Date | null;
  /** Who verified: an account id, or `fix:KEY` when closing a Verity fix task did. */
  verifiedBy?: string | null;
  /** The Verity fix task that is still open for this page. */
  openFixTask?: string | null;
  /** Confluence version number now, and the one a person verified (null: verified before versions were stored). */
  version: number | null;
  verifiedVersion: number | null;
  source: 'twg' | 'text';
  /** What in the page addresses an AI agent (findAgentInstructions); empty when nothing does. */
  agentInstructions: string[];
  /** Changes stated in prose with a value Verity cannot compare (uncheckedClaims); a hint, never a conflict. */
  uncheckedClaims?: string[];
};

export type Settings = {
  spaces: string[] | 'all';
  projectBySpace: Record<string, string>;
  verificationDays: number;
  driftDays: number;
};
