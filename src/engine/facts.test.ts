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

describe('real-docs false positives (Apache Confluence, 2026-12-09)', () => {
  it('prose cells are not settings: a type/description table gives no facts', () => {
    const f = extractFacts(parsePage('<table><tr><td>int</td><td>First page row count</td></tr><tr><td>string</td><td>Default schema for the query</td></tr></table>'), 'Protocol');
    expect(f).toEqual([]);
  });
  it('an options table keeps typed defaults and drops descriptions', () => {
    const f = extractFacts(parsePage('<table><tr><th>Name</th><th>Default</th><th>Description</th></tr><tr><td>consumer.initialDelay</td><td>1000</td><td>Milliseconds before the polling starts.</td></tr></table>'), 'Mail');
    expect(f.map((x) => [x.subject, x.attribute, x.value])).toEqual([['mail / consumer.initialdelay', 'default', '1000']]);
  });
  it('known attributes still count with free-text values (owner, region)', () => {
    const f = extractFacts(parsePage('<table><tr><td>Owner</td><td>Team Orca</td></tr><tr><td>Region</td><td>eu-west-1</td></tr></table>'), 'Ledger');
    expect(f.map((x) => x.attribute).sort()).toEqual(['owner', 'region']);
  });
});

describe('real-docs false positives, round 2', () => {
  const clash = (a: [string, string], b: [string, string]) => {
    const fa = extractFacts(parsePage(a[1]), a[0]).map((f) => ({ ...f, pageId: '1' }));
    return diffFacts('2', extractFacts(parsePage(b[1]), b[0]), fa);
  };
  const env = (v: string) => `<h2>Create a release branch</h2><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[RELEASE_VERSION="${v}"]]></ac:plain-text-body></ac:structured-macro>`;
  it('a multi-word section heading is not a component name: each page speaks about itself', () => {
    expect(clash(['Creating a Flink ML Release', env('2.0.0')], ['Creating a Flink Kubernetes Operator Release', env('2.1.0')])).toEqual([]);
  });
  it('an options table describes the own component of its page', () => {
    const opts = (d: string) => `<table><tr><th>Name</th><th>Default Value</th><th>Description</th></tr><tr><td>consumer.delay</td><td>${d}</td><td>Delay between polls.</td></tr></table>`;
    expect(clash(['Mail', opts('60000')], ['Atom', opts('500')])).toEqual([]);
  });
  it('a multi-word row label is scoped to its page', () => {
    const row = (v: string) => `<table><tr><th>Component</th><th>Configuration</th></tr><tr><td>JVM Metaspace</td><td>${v}.memory.jvm-metaspace.size</td></tr></table>`;
    expect(clash(['FLIP-104 Jobmanager', row('jobmanager')], ['FLIP-102 TaskManager', row('taskmanager')])).toEqual([]);
  });
  it('a short heading or row that names a service still meets across pages (final review, 2026-12-09)', () => {
    const kv = (v: string) => `<h2>Payments Service</h2><table><tr><td>Port</td><td>${v}</td></tr></table>`;
    expect(clash(['Runbook', kv('8080')], ['Architecture', kv('9090')])).toHaveLength(1);
    const overview = (v: string) => `<table><tr><th>Service</th><th>Port</th></tr><tr><td>Auth Gateway</td><td>${v}</td></tr></table>`;
    expect(clash(['Services overview', overview('7001')], ['Network map', overview('7002')])).toHaveLength(1);
  });
  it('single-token headings and entity tables still meet across pages', () => {
    const kv = (v: string) => `<h2>payments-api</h2><table><tr><td>Port</td><td>${v}</td></tr></table>`;
    expect(clash(['Runbook', kv('8080')], ['Runbook v2', kv('9090')])).toHaveLength(1);
  });
});

describe('real-docs false positives, held-out round', () => {
  const clash = (a: [string, string], b: [string, string]) => {
    const fa = extractFacts(parsePage(a[1]), a[0]).map((f) => ({ ...f, pageId: '1' }));
    return diffFacts('2', extractFacts(parsePage(b[1]), b[0]), fa);
  };
  const plan = (n: string) => `<table><tr><th>Stage</th><th>Total</th></tr><tr><td>Beta</td><td>${n}</td></tr></table>`;
  it('pages about different releases do not contradict each other', () => {
    expect(clash(['Airflow 3.1 Test Plan', plan('24')], ['Airflow 3.2 Test Plan', plan('5')])).toEqual([]);
    expect(clash(['1.0.0-incubating.M2 Release', plan('1')], ['1.0.0-incubating.M1 Release', plan('2')])).toEqual([]);
  });
  it('a new edition of a page (v2) is still compared with the old one', () => {
    const kv = (v: string) => `<h2>payments-api</h2><table><tr><td>Port</td><td>${v}</td></tr></table>`;
    expect(clash(['Payments API Runbook', kv('8080')], ['Payments API Runbook v2', kv('9090')])).toHaveLength(1);
  });
});
