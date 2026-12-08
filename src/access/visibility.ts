import type { ConflictRow } from '../data/db';
import type { ConflictState } from '../types';

type Side = { pageId: string; title: string; value: string };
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
    const a: Side = { pageId: r.pageA, title: r.titleA, value: r.valueA };
    const b: Side = { pageId: r.pageB, title: r.titleB, value: r.valueB };
    const aFirst = perspectivePageId ? r.pageA === perspectivePageId : visible.has(r.pageA);
    const [mine, other] = aFirst ? [a, b] : [b, a];
    if (!visible.has(mine.pageId)) return [];
    const newer = r.lastModifiedB > r.lastModifiedA ? r.pageB : r.pageA;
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
