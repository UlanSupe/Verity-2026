import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/sql', () => ({ sql: {}, migrationRunner: {} }));
vi.mock('@forge/events', () => ({ Queue: class { push = vi.fn(); } }));
vi.mock('@forge/api', () => ({ asApp: vi.fn(), asUser: vi.fn(), route: vi.fn(), assumeTrustedRoute: vi.fn() }));
const { toBatches, cloudIdOf, isJiraInstallation } = await import('./handlers');

describe('scan handlers helpers', () => {
  it('toBatches splits ids into groups of 25', () => {
    const ids = Array.from({ length: 60 }, (_, i) => String(i));
    expect(toBatches(ids, 25).map((b) => b.length)).toEqual([25, 25, 10]);
  });

  it('cloudIdOf reads the cloud id from event context or install context ARI', () => {
    expect(cloudIdOf({ context: { cloudId: 'c-1' } })).toBe('c-1');
    expect(cloudIdOf({}, { installContext: 'ari:cloud:confluence::site/abc-123' })).toBe('abc-123');
    expect(cloudIdOf({ cloudId: 'c-2' })).toBe('c-2');
  });

  it('isJiraInstallation: the Jira installation has its own (empty) database and must not scan', () => {
    expect(isJiraInstallation({}, { installContext: 'ari:cloud:jira::site/abc' })).toBe(true);
    expect(isJiraInstallation({ installContext: 'ari:cloud:confluence::site/abc' })).toBe(false);
    expect(isJiraInstallation({}, {})).toBe(false);
  });
});
