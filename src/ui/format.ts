import type { TrustStatus } from '../types';

const LABEL: Record<TrustStatus, string> = { trusted: 'Trusted', warn: 'Warn', risk: 'Risk' };

export function badgeTitle(row: { trustScore: number | null; status: TrustStatus | null } | null): string {
  if (!row || row.trustScore == null || !row.status) return 'Verity · scanning…';
  return `Verity ${row.trustScore} · ${LABEL[row.status]}`;
}

/** Lozenge appearance per status (UI Kit Lozenge appearances). */
export const LOZENGE: Record<TrustStatus | 'unscanned', 'success' | 'moved' | 'removed' | 'default'> = {
  trusted: 'success', warn: 'moved', risk: 'removed', unscanned: 'default',
};
