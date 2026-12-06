import { describe, expect, it } from 'vitest';
import { badgeTitle } from './format';

describe('badgeTitle', () => {
  it('shows scanning state before the first scan', () => {
    expect(badgeTitle(null)).toBe('Verity · scanning…');
  });
  it('shows score and capitalized status', () => {
    expect(badgeTitle({ trustScore: 38, status: 'risk' })).toBe('Verity 38 · Risk');
    expect(badgeTitle({ trustScore: 91, status: 'trusted' })).toBe('Verity 91 · Trusted');
  });
});
