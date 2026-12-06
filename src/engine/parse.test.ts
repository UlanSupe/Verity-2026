import { describe, expect, it } from 'vitest';
import { parsePage } from './parse';

describe('parsePage', () => {
  it('extracts headings, 2-col tables, entity tables, label lines, env vars and jira keys', () => {
    const p = parsePage(`<h2>payments-api</h2>
    <table><tbody><tr><td>Port</td><td>8080</td></tr></tbody></table>
    <table><tbody><tr><th>Service</th><th>Port</th></tr><tr><td>ledger</td><td>7000</td></tr></tbody></table>
    <p>Owner: Team Falcon</p>
    <ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[DB_HOST=db.internal]]></ac:plain-text-body></ac:structured-macro>
    <p>See PAY-120 and PAY-131, again PAY-120.</p>`);
    expect(p.headings).toEqual([{ level: 2, text: 'payments-api' }]);
    expect(p.tables[0]).toEqual({ heading: 'payments-api', header: null, rows: [['Port', '8080']] });
    expect(p.tables[1].header).toEqual(['Service', 'Port']);
    expect(p.tables[1].rows).toEqual([['ledger', '7000']]);
    expect(p.labelLines).toContainEqual({ heading: 'payments-api', label: 'Owner', value: 'Team Falcon' });
    expect(p.envVars).toContainEqual({ heading: 'payments-api', name: 'DB_HOST', value: 'db.internal' });
    expect(p.jiraKeys).toEqual(['PAY-120', 'PAY-131']);
    expect(p.text).toContain('Team Falcon');
  });

  it('never throws on empty, broken or macro-heavy input', () => {
    for (const s of ['', '<table><tr><td>x', '<ac:layout><ac:layout-section/></ac:layout>', '<p>Label: ' + 'x'.repeat(500) + '</p>'])
      expect(() => parsePage(s)).not.toThrow();
    expect(parsePage('<p>Label: ' + 'x'.repeat(500) + '</p>').labelLines).toEqual([]);
  });

  it('finds jira keys inside jira macros and adjacent table cells', () => {
    const p = parsePage(`<ac:structured-macro ac:name="jira"><ac:parameter ac:name="server">System JIRA</ac:parameter>
      <ac:parameter ac:name="serverId">1a2b3c4d5e</ac:parameter><ac:parameter ac:name="key">PAY-120</ac:parameter></ac:structured-macro>
      <table><tr><td>Rollback</td><td>PAY-131</td></tr></table>`);
    expect(p.jiraKeys).toEqual(['PAY-120', 'PAY-131']);
  });
});
