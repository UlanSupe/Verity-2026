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
    const f = extractFacts(parsePage('<h2>Overview</h2><p>Owner: Team Falcon</p>'), 'Payments Runbook');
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
    expect(normalizeValue('8080.')).toBe(normalizeValue('8080'));
    expect(normalizeValue('eu-west-1;')).toBe('eu-west-1');
  });
});

import { diffFacts } from './conflicts';
describe('template pages', () => {
  const runbook = (title: string, owner: string, url: string) => ({
    title,
    facts: extractFacts(parsePage(`<h2>Rollback</h2><p>Owner: ${owner}</p><p>Note: call the on-call first</p>
      <table><tr><th>Environment</th><th>URL</th></tr><tr><td>Production</td><td>${url}</td></tr></table>`), title),
  });
  it('generic section headings and environment rows are scoped to their page, so templated pages do not conflict', () => {
    const a = runbook('Orders Runbook', 'Alice', 'https://orders.example.com');
    const b = runbook('Billing Runbook', 'Bob', 'https://billing.example.com');
    expect(diffFacts('2', b.facts, a.facts.map((f) => ({ ...f, pageId: '1' })))).toEqual([]);
  });
  it('free-text label lines only count for known attributes', () => {
    expect(runbook('X', 'Alice', 'https://x.io').facts.map((f) => f.attribute)).not.toContain('note');
  });
});
