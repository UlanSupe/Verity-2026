// Demo page content for the seed script and the engine calibration test (pure: no I/O).
const kv = (rows: [string, string][]) => `<table><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody></table>`;
const code = (s: string) => `<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[${s}]]></ac:plain-text-body></ac:structured-macro>`;

// Background services: each has its own name, so they never conflict with each other.
export const BACKGROUND = [
  ['fraud-scoring', '7101', '3.4.0'], ['payouts', '7102', '1.9.2'], ['card-vault', '7103', '5.0.1'], ['fx-rates', '7104', '2.2.0'],
  ['invoicing', '7105', '4.1.3'], ['chargebacks', '7106', '1.0.7'], ['merchant-onboarding', '7107', '2.8.0'], ['webhooks-relay', '7108', '0.9.4'],
  ['settlement', '7109', '6.3.0'], ['tax-engine', '7110', '1.4.4'], ['statements', '7111', '2.0.0'], ['kyc-checks', '7112', '3.1.1'],
] as const;


export type DemoPage = { title: string; storage: string; background?: true };

/** Pages in creation order (later pages are newer). Keys are the real Jira keys created by the seed. */
export function demoPages(k: { epic: string; refunds: string; missing: string }): DemoPage[] {
  return [
    { title: 'Payments API Runbook', storage: `<p>Owner: Team Falcon</p><h2>payments-api</h2>${kv([['Port', '8080'], ['Region', 'eu-west-1']])}
     <p>Rollout follows epic ${k.epic}.</p><h2>Rollback</h2><p>Run the legacy rollback script and restart the gateway on port 8080.</p>
     ${code('PAYMENTS_DB_HOST=pay-db-old.internal')}` },
    { title: 'Payments API Runbook v2', storage: `<p>Owner: Team Falcon</p><h2>payments-api</h2>${kv([['Port', '9090'], ['Region', 'eu-west-1']])}
     <h2>Rollback</h2><p>Use the deploy pipeline "Rollback" button; traffic shifts back within 2 minutes.</p>
     ${code('PAYMENTS_DB_HOST=pay-db.internal')}` },
    { title: 'Ledger Service', storage: `<h2>ledger</h2>${kv([['Version', '2.1.0'], ['Owner', 'Team Orca']])}<p>Double-entry ledger for all money movements.</p>` },
    { title: 'Service Catalog', storage: `<p>All payment services and their current versions.</p>
     <table><tbody><tr><th>Service</th><th>Version</th><th>Owner</th></tr>
     <tr><td>ledger</td><td>2.3.0</td><td>Team Orca</td></tr>
     ${BACKGROUND.slice(0, 4).map(([n, , v]) => `<tr><td>${n}</td><td>${v}</td><td>Team Falcon</td></tr>`).join('')}</tbody></table>` },
    { title: 'Refund Flow', storage: `<h2>Refunds</h2><p>Partial refunds are tracked in ${k.refunds}. Refunds go through the ledger and settle next business day.</p>` },
    { title: 'Onboarding for Payments Engineers', storage: `<p>Welcome! Start with the payments-api runbook and the open work in ${k.missing}.</p><ul><li>Get access to the deploy pipeline</li><li>Read the Service Catalog</li></ul>` },
    ...BACKGROUND.map(([name, port, version]): DemoPage => ({ background: true, title: `${name} service`, storage: `<h2>${name}</h2>${kv([['Port', port], ['Version', version], ['Region', 'eu-west-1']])}
       <h2>Overview</h2><p>The ${name} service is part of the payments platform. It is deployed through the standard pipeline and monitored on the payments dashboard.</p>` })),
    ...['Incident review: 2026-10 card outage', 'On-call handbook', 'Payments glossary', 'Quarterly planning notes',
      'How we review pull requests', 'Release checklist', 'Architecture principles', 'Team rituals']
      .map((topic): DemoPage => ({ background: true, title: topic, storage: `<h2>Summary</h2><p>${topic}. This page is kept as team knowledge; it contains guidance and decisions, not service settings.</p>` })),
  ];
}
