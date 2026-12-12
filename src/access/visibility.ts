import type { ConflictRow } from '../data/db';
import type { ConflictState, Signal, SignalKind } from '../types';

/** editedAt/version show why one side counts as newer: the newer edit wins a conflict. */
type Side = { pageId: string; title: string; value: string; editedAt: string; version: number | null; newer: boolean };
export type PublicConflict = {
  id: number; subject: string; attribute: string; state: ConflictState;
  mine: Side; other: Side | { hidden: true };
  /** The person to ask: last editor (else owner) of the newer page; only when the caller can see that page. */
  askAccountId?: string;
};

/** Last editor, else owner, of the newer side of a conflict. */
export function askFor(r: ConflictRow): string | undefined {
  const bNewer = r.lastModifiedB > r.lastModifiedA;
  return (bNewer ? r.editorB ?? r.ownerB : r.editorA ?? r.ownerA) ?? undefined;
}

/**
 * Conflicts as a given user may see them: a page they cannot open never leaks its title or value.
 * `perspectivePageId` (when visible) is put on the "mine" side.
 */
export function redactConflicts(rows: ConflictRow[], visible: Set<string>, perspectivePageId?: string): PublicConflict[] {
  return rows.flatMap((r) => {
    const bNewer = r.lastModifiedB > r.lastModifiedA;
    const a: Side = { pageId: r.pageA, title: r.titleA, value: r.valueA, editedAt: r.lastModifiedA.toISOString(), version: r.versionA ?? null, newer: !bNewer };
    const b: Side = { pageId: r.pageB, title: r.titleB, value: r.valueB, editedAt: r.lastModifiedB.toISOString(), version: r.versionB ?? null, newer: bNewer };
    const aFirst = perspectivePageId ? r.pageA === perspectivePageId : visible.has(r.pageA);
    const [mine, other] = aFirst ? [a, b] : [b, a];
    if (!visible.has(mine.pageId)) return [];
    const newer = bNewer ? r.pageB : r.pageA;
    const ask = visible.has(newer) ? askFor(r) : undefined;
    return [{
      id: r.id, subject: r.subject, attribute: r.attribute, state: r.state,
      mine, other: visible.has(other.pageId) ? other : { hidden: true as const },
      ...(ask ? { askAccountId: ask } : {}),
    }];
  });
}

/** Conflict pages the caller cannot open: restricted, or trashed/deleted (Verity is not told about those, since the
 *  trash events need a write scope). Scanning them makes Verity forget the gone ones. */
export function hiddenSides(rows: ConflictRow[], visible: Set<string>): string[] {
  return [...new Set(rows.flatMap((r) => [r.pageA, r.pageB]))].filter((id) => !visible.has(id));
}

/** Signals whose message names Jira issues (key, resolution, dates), with what a reader without access sees instead. */
const ISSUE_GENERIC: Partial<Record<SignalKind, string>> = {
  'linked-work-abandoned': 'A linked Jira issue was closed as abandoned',
  drift: 'Linked Jira work changed after this page was last edited',
  'dead-reference': 'A linked Jira issue does not exist',
  'fix-task': 'A fix task for this page is open',
};
const itemKeys = (s: Signal) => ((s.evidence.items as { key?: string }[] | undefined) ?? []).flatMap((i) => (i.key ? [i.key] : []));

export const issueKeysIn = (signals: Signal[]): string[] =>
  [...new Set(signals.filter((s) => ISSUE_GENERIC[s.kind]).flatMap(itemKeys))];

/** Scores are the same for everyone; only the words change: a reader sees issue details only if they can open every issue named. */
export function redactIssueSignals(signals: Signal[], browsable: Set<string>): Signal[] {
  return signals.map((s) => {
    const generic = ISSUE_GENERIC[s.kind];
    if (!generic || itemKeys(s).every((k) => browsable.has(k))) return s;
    return { ...s, message: generic, evidence: { ...s.evidence, items: [] } };
  });
}

/** Signals as this reader may see them: issue details only for issues they can open (one access check per request). */
export async function readableSignals(signals: Signal[], canBrowse: (keys: string[]) => Promise<Set<string>>): Promise<Signal[]> {
  const keys = issueKeysIn(signals);
  return redactIssueSignals(signals, keys.length ? await canBrowse(keys) : new Set());
}
