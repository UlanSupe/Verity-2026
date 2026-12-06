import type { ConflictRow } from '../data/db';
import type { ConflictState } from '../types';

type Side = { pageId: string; title: string; value: string };
export type PublicConflict = {
  id: number; subject: string; attribute: string; state: ConflictState;
  mine: Side; other: Side | { hidden: true };
};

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
    return [{
      id: r.id, subject: r.subject, attribute: r.attribute, state: r.state,
      mine, other: visible.has(other.pageId) ? other : { hidden: true as const },
    }];
  });
}
