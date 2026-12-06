import { describe, expect, it } from 'vitest';
import { parsePage } from './parse';
import { extractFacts, normalizeValue } from './facts';

describe('extractFacts', () => {
  it('2-col table row → subject=heading, attribute=normalized label', () => {
    const f = extractFacts(parsePage('<h2>Payments-API</h2><table><tr><td>Порт</td><td>8080</td></tr></table>'), 'Runbook');
    expect(f).toContainEqual(expect.objectContaining({ subject: 'payments-api', attribute: 'port', value: '8080' }));
  });

  it('entity table → subject=first cell, attribute=header', () => {
    const f = extractFacts(parsePage('<table><tr><th>Service</th><th>Version</th></tr><tr><td>ledger</td><td>v2.1.0</td></tr></table>'), 'T');
    expect(f).toContainEqual(expect.objectContaining({ subject: 'ledger', attribute: 'version', normValue: '2.1.0' }));
  });

  it('generic heading falls back to page title as subject', () => {
    const f = extractFacts(parsePage('<h2>Overview</h2><p>Status: Draft</p>'), 'Payments Runbook');
    expect(f[0].subject).toBe('payments runbook');
  });

  it('env vars become facts keyed by the variable name', () => {
    const f = extractFacts(
      parsePage('<h2>ledger</h2><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[DB_HOST=db.internal]]></ac:plain-text-body></ac:structured-macro>'),
      'T',
    );
    expect(f).toContainEqual(expect.objectContaining({ subject: 'ledger', attribute: 'db_host', value: 'db.internal' }));
  });
});

describe('normalizeValue', () => {
  it('makes equivalent spellings equal', () => {
    expect(normalizeValue('"8080"')).toBe(normalizeValue('8080'));
    expect(normalizeValue('v2.1.0')).toBe(normalizeValue('2.1.0'));
    expect(normalizeValue('https://a.io/')).toBe(normalizeValue('https://A.io'));
    expect(normalizeValue('`db.internal`')).toBe('db.internal');
  });
});
