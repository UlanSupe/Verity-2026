// A static page that shows Verity on the demo space without an Atlassian account: the real engine, fixed dates.
import { demoPages } from '../src/demo/demo.ts';
import { diffFacts } from '../src/engine/conflicts.ts';
import { extractFacts } from '../src/engine/facts.ts';
import { findAgentInstructions } from '../src/engine/injection.ts';
import { parsePage } from '../src/engine/parse.ts';
import { computeSignals, receiptOf, scoreFrom, verdictOf, type Receipt } from '../src/engine/score.ts';
import type { ConflictCandidate, LinkedIssue, PageEvidence, Settings, StoredFact, TrustStatus, Verdict } from '../src/types.ts';

export type DemoData = {
  pages: { title: string; score: number; status: TrustStatus; verdict: Verdict; signals: string[] }[];
  /** a is the newer page; va/vb are the values each page states. */
  conflicts: { subject: string; attribute: string; a: string; b: string; va?: string; vb?: string }[];
  /** Jira issues the pages link, with what became of them. */
  links: { page: string; key: string; state: string }[];
  /** The stale runbook through the fix loop, each step scored by the engine. */
  fixStory: { step: string; score: number; status: TrustStatus; verdict: Verdict; evidence: Receipt['evidence'] }[];
};
export type RovoRow = { question: string; plain: string; verity: string };

const SETTINGS: Settings = { spaces: 'all', projectBySpace: {}, verificationDays: 90, driftDays: 14 };
const DAY = 86_400_000;

export function buildDemo(now: Date): DemoData {
  const keys = { epic: 'PAY-1', refunds: 'PAY-2', missing: 'PAY-9999' };
  // The Jira side of the demo story: the epic was closed as Won't Do, refunds is open, PAY-9999 never existed.
  const issue = (key: string, o: Partial<LinkedIssue>): LinkedIssue =>
    ({ key, exists: true, resolution: null, updated: new Date(now.getTime() - DAY), done: false, resolvedAt: null, assigneeId: null, ...o });
  const issues: Record<string, LinkedIssue> = {
    [keys.epic]: issue(keys.epic, { resolution: "Won't Do", done: true, updated: new Date(now.getTime() - 12 * DAY) }),
    [keys.refunds]: issue(keys.refunds, {}),
    [keys.missing]: issue(keys.missing, { exists: false, updated: null }),
  };
  // Pages in creation order, one hour apart, the last one an hour before now.
  const raw = demoPages(keys);
  const pages = raw.map((p, i) => ({ ...p, id: String(i + 1), when: new Date(now.getTime() - (raw.length - i) * 3_600_000) }));
  const stored: StoredFact[] = [];
  const found: ConflictCandidate[] = [];
  for (const p of pages) {
    const facts = findAgentInstructions(p.storage).length ? [] : extractFacts(parsePage(p.storage), p.title);
    found.push(...diffFacts(p.id, facts, stored));
    stored.push(...facts.map((f) => ({ ...f, pageId: p.id })));
  }
  const byId = new Map(pages.map((p) => [p.id, p]));
  const out: DemoData['pages'] = pages.filter((p) => !p.background).map((p) => {
    const parsed = parsePage(p.storage);
    const e: PageEvidence = {
      pageId: p.id, lastModified: p.when, ownerActive: true,
      linkedIssues: parsed.jiraKeys.map((k) => issues[k] ?? issue(k, {})),
      conflicts: found.filter((c) => c.pageA === p.id || c.pageB === p.id).map((c) => {
        const mineA = c.pageA === p.id;
        const other = byId.get(mineA ? c.pageB : c.pageA)!;
        return { otherPageId: other.id, otherLastModified: other.when, subject: c.subject, attribute: c.attribute,
          mine: mineA ? c.valueA : c.valueB, theirs: mineA ? c.valueB : c.valueA, state: 'open' as const };
      }),
      supersededBy: null, verifiedAt: null, version: 1, verifiedVersion: null, source: 'text',
      agentInstructions: findAgentInstructions(p.storage),
    };
    const signals = computeSignals(e, now, SETTINGS);
    const { score, status } = scoreFrom(signals);
    return { title: p.title, score, status, verdict: verdictOf(status), signals: signals.filter((s) => s.weight < 0).map((s) => s.message) };
  });
  // The fix loop on the stale runbook: the editor fixes the values and drops the abandoned epic, closes the fix task
  // as Done (Verity verifies that version), then someone edits the page again.
  const runbook = pages.find((p) => p.title === 'Payments API Runbook')!;
  const fixedStorage = runbook.storage.replace(/8080/g, '9090').replace('pay-db-old.internal', 'pay-db.internal')
    .replace(/<p>Rollout follows epic [^<]*<\/p>/, '');
  const fixedFacts = extractFacts(parsePage(fixedStorage), runbook.title);
  const fixedConflicts = diffFacts(runbook.id, fixedFacts, stored.filter((f) => f.pageId !== runbook.id));
  const rescore = (version: number) => {
    const e: PageEvidence = {
      pageId: runbook.id, lastModified: now, ownerActive: true, linkedIssues: parsePage(fixedStorage).jiraKeys.map((k) => issues[k] ?? issue(k, {})),
      conflicts: fixedConflicts.map((c) => ({ otherPageId: c.pageB, otherLastModified: byId.get(c.pageB)!.when, subject: c.subject,
        attribute: c.attribute, mine: c.valueA, theirs: c.valueB, state: 'open' as const })),
      supersededBy: null, verifiedAt: now, verifiedBy: 'fix:PAY-12', version, verifiedVersion: 2, source: 'text', agentInstructions: [],
    };
    const s = scoreFrom(computeSignals(e, now, SETTINGS));
    return { ...s, verdict: verdictOf(s.status), evidence: receiptOf({ status: s.status, version, verifiedVersion: 2, lastModified: now }).evidence };
  };
  const before = out.find((p) => p.title === runbook.title)!;
  const fixStory = [
    { step: 'Stale: port 8080, epic PAY-1 closed as Won\'t Do', score: before.score, status: before.status, verdict: before.verdict,
      evidence: receiptOf({ status: before.status, version: 1, verifiedVersion: null, lastModified: now }).evidence },
    { step: 'Fixed, fix task Done in Jira: page verified', ...rescore(2) },
    { step: 'Edited again after the task closed', ...rescore(3) },
  ];
  const links = pages.filter((p) => !p.background).flatMap((p) => parsePage(p.storage).jiraKeys.map((k) => {
    const i = issues[k] ?? issue(k, {});
    return { page: p.title, key: k, state: !i.exists ? 'does not exist' : i.resolution ?? (i.done ? 'Done' : 'open') };
  }));
  return {
    links,
    fixStory,
    pages: out.sort((a, b) => a.score - b.score || a.title.localeCompare(b.title)),
    conflicts: found.map((c) => ({ subject: c.subject, attribute: c.attribute, a: byId.get(c.pageA)!.title, b: byId.get(c.pageB)!.title, va: c.valueA, vb: c.valueB })),
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const COLOR: Record<TrustStatus, string> = { trusted: '#1f845a', warn: '#b65c02', risk: '#c9372c' };

/** One row per connection: stale page → what contradicts it (a newer page or a Jira issue). Plain SVG, no script. */
const short = (v: string) => (v.length > 20 ? `${v.slice(0, 19)}…` : v);
function renderGraph(d: DemoData): string {
  const status = new Map(d.pages.map((p) => [p.title, p.status]));
  const rows = [
    ...d.conflicts.map((c) => ({ left: c.b, label: c.attribute, values: `${short(c.vb ?? '')} → ${short(c.va ?? '')}`, right: c.a, rightColor: COLOR[status.get(c.a) ?? 'trusted'] })),
    ...d.links.filter((l) => l.state !== 'open').map((l) => ({ left: l.page, label: 'links', values: '', right: `${l.key} · ${l.state}`, rightColor: '#0c66e4' })),
  ];
  const H = 50;
  const box = (x: number, y: number, text: string, color: string) =>
    `<rect x="${x}" y="${y}" width="290" height="32" rx="6" fill="#fff" stroke="${color}" stroke-width="2"/>`
    + `<text x="${x + 145}" y="${y + 21}" text-anchor="middle">${esc(text)}</text>`;
  const body = rows.map((r, i) => {
    const y = 10 + i * H;
    return box(10, y, r.left, COLOR[status.get(r.left) ?? 'warn'])
      + `<line x1="300" y1="${y + 16}" x2="590" y2="${y + 16}" stroke="#8590a2" marker-end="url(#arrow)"/>`
      + `<text x="445" y="${y + 10}" text-anchor="middle" class="lbl">${esc(r.label)}</text>`
      + (r.values ? `<text x="445" y="${y + 31}" text-anchor="middle" class="lbl">${esc(r.values)}</text>` : '')
      + box(600, y, r.right, r.rightColor);
  }).join('\n');
  return `<svg role="img" aria-label="How pages, conflicts and Jira issues connect" viewBox="0 0 900 ${20 + rows.length * H}" width="100%">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#8590a2"/></marker></defs>
<style>text{font:13px system-ui,sans-serif;fill:#172b4d}.lbl{font-size:12px;fill:#44546f}</style>
${body}
</svg>`;
}

export function renderDemo(d: DemoData, rovo: RovoRow[]): string {
  const rows = d.pages.map((p) => `<tr><td>${esc(p.title)}</td><td class="n" style="color:${COLOR[p.status]}">${p.score} · ${p.status}</td>`
    + `<td>${p.verdict.replace('_', ' ')}</td><td>${p.signals.map(esc).join('<br>') || '—'}</td></tr>`).join('\n');
  const conflicts = d.conflicts.map((c) => `<li><b>${esc(c.subject)} ${esc(c.attribute)}</b>: ${esc(c.a)} ↔ ${esc(c.b)}</li>`).join('\n');
  // The first question plain Rovo got wrong, shown before anything else: the whole point in one row.
  const miss = rovo.find((r) => !/\(correct\)\s*$/.test(r.plain));
  const sideBySide = miss ? `<h2>One question, side by side</h2>
<p class="sub">${esc(miss.question)}</p>
<table><thead><tr><th>Rovo alone</th><th>Rovo with Verity</th></tr></thead><tbody>
<tr><td>${esc(miss.plain)}</td><td>${esc(miss.verity)}</td></tr></tbody></table>
` : '';
  const answers = rovo.map((r) => `<tr><td>${esc(r.question)}</td><td>${esc(r.plain)}</td><td>${esc(r.verity)}</td></tr>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Verity — Trust Guard for Confluence &amp; Jira — demo without an account</title>
<style>
body{font:15px/1.5 system-ui,sans-serif;max-width:980px;margin:2rem auto;padding:0 1rem;color:#172b4d}
h1{margin-bottom:.2rem} .sub{color:#626f86;margin-top:0} table{border-collapse:collapse;width:100%;margin:1rem 0}
table{table-layout:fixed} th,td{border-bottom:1px solid #dcdfe4;padding:.45rem .5rem;text-align:left;vertical-align:top;overflow-wrap:anywhere} th{background:#f7f8f9}
.n{font-weight:600} li{margin:.2rem 0}
.proof{background:#f7f8f9;border-left:4px solid #0c66e4;padding:.6rem .8rem}
.graph{overflow-x:auto} .graph svg{min-width:760px}
</style></head><body>
<h1>Verity — Trust Guard for Confluence &amp; Jira: the demo space</h1>
<p class="sub">Generated by <code>npm run demo:build</code> from Verity's real engine over the demo pages. No Atlassian account needed.</p>
<p class="proof"><b>0</b> false conflicts on 5,933 real Apache pages · Rovo <b>8/12 → 12/12</b> with Verity ·
<b>5</b> MCP tools tested live · fix loop <b>35 → 100</b> · JQL <code>verityStaleDocs &gt; 0</code> ·
<a href="https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026/blob/main/CLAIMS.md">how each number was checked</a></p>
${sideBySide}<h2>How it connects</h2>
<p class="sub">Left: the page Verity flags (border colour = trust status). Right: what contradicts it, a newer page or a Jira issue.</p>
<div class="graph">${renderGraph(d)}</div>
<h2>The fix loop</h2>
<p class="sub">The stale runbook, rescored by the engine at each step.</p>
<ol>
${d.fixStory.map((f) => `<li>${esc(f.step)} → <span class="n" style="color:${COLOR[f.status]}">${f.score} · ${f.status}</span> · agents told <code>${f.verdict}</code>, receipt <code>${f.evidence}</code></li>`).join('\n')}
</ol>
<h2>Trust scores</h2>
<table><thead><tr><th style="width:26%">Page</th><th style="width:15%">Score</th><th style="width:15%">Verdict for agents</th><th>Why</th></tr></thead><tbody>
${rows}
</tbody></table>
<h2>Conflicts found</h2>
<ul>
${conflicts}
</ul>
<h2>Rovo, with and without Verity</h2>
<p class="sub">Answers recorded on the live demo site; see docs/eval.</p>
<table><thead><tr><th>Question</th><th>Rovo alone</th><th>Rovo with Verity</th></tr></thead><tbody>
${answers}
</tbody></table>
</body></html>
`;
}
