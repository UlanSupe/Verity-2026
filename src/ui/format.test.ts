import { describe, expect, it } from 'vitest';
import { badgeTitle, fixLoop } from './format';

describe('badgeTitle', () => {
  it('shows scanning state before the first scan', () => {
    expect(badgeTitle(null)).toBe('Verity · scanning…');
  });
  it('shows score and capitalized status', () => {
    expect(badgeTitle({ trustScore: 38, status: 'risk' })).toBe('Verity 38 · Risk');
    expect(badgeTitle({ trustScore: 91, status: 'trusted' })).toBe('Verity 91 · Trusted');
  });
});

import { spaceIndex } from './format';
describe('spaceIndex', () => {
  it('is the rounded average of scored pages, null when none', () => {
    expect(spaceIndex([90, 50, 20])).toBe(53);
    expect(spaceIndex([])).toBeNull();
  });
});

describe('fixLoop', () => {
  it('no fix task and not verified by one: nothing to show', () => {
    expect(fixLoop({ fixTaskKey: null, verifiedBy: null })).toBeNull();
    expect(fixLoop({ fixTaskKey: null, verifiedBy: 'acc-1' })).toBeNull();
  });
  it('an open fix task: what closing it will do', () => {
    expect(fixLoop({ fixTaskKey: 'PAY-12', verifiedBy: null })).toEqual(['Problem found', 'Fix task PAY-12 open', 'Done in Jira verifies this page']);
  });
  it('verified by closing the task, the key hidden when the reader cannot open it', () => {
    expect(fixLoop({ fixTaskKey: null, verifiedBy: 'fix:PAY-12' })).toEqual(['Problem found', 'Fix task PAY-12 done', 'Page verified']);
    expect(fixLoop({ fixTaskKey: null, verifiedBy: 'fix' })).toEqual(['Problem found', 'Fix task done', 'Page verified']);
  });
});
