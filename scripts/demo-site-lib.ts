// A static page that shows Verity on the demo space without an Atlassian account: the real engine, fixed dates.
import { demoPages } from '../src/demo/demo.ts';
import { diffFacts } from '../src/engine/conflicts.ts';
import { extractFacts } from '../src/engine/facts.ts';
import { findAgentInstructions } from '../src/engine/injection.ts';
import { parsePage } from '../src/engine/parse.ts';
import { computeSignals, scoreFrom, verdictOf } from '../src/engine/score.ts';
import type { ConflictCandidate, LinkedIssue, PageEvidence, Settings, StoredFact, TrustStatus, Verdict } from '../src/types.ts';

export type DemoData = {
  pages: { title: string; score: number; status: TrustStatus; verdict: Verdict; signals: string[] }[];
  conflicts: { subject: string; attribute: string; a: string; b: string }[];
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
  return {
    pages: out.sort((a, b) => a.score - b.score || a.title.localeCompare(b.title)),
    conflicts: found.map((c) => ({ subject: c.subject, attribute: c.attribute, a: byId.get(c.pageA)!.title, b: byId.get(c.pageB)!.title })),
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const COLOR: Record<TrustStatus, string> = { trusted: '#1f845a', warn: '#b65c02', risk: '#c9372c' };

export function renderDemo(d: DemoData, rovo: RovoRow[]): string {
  const rows = d.pages.map((p) => `<tr><td>${esc(p.title)}</td><td class="n" style="color:${COLOR[p.status]}">${p.score} · ${p.status}</td>`
    + `<td>${p.verdict.replace('_', ' ')}</td><td>${p.signals.map(esc).join('<br>') || '—'}</td></tr>`).join('\n');
  const conflicts = d.conflicts.map((c) => `<li><b>${esc(c.subject)} ${esc(c.attribute)}</b>: ${esc(c.a)} ↔ ${esc(c.b)}</li>`).join('\n');
  const answers = rovo.map((r) => `<tr><td>${esc(r.question)}</td><td>${esc(r.plain)}</td><td>${esc(r.verity)}</td></tr>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Verity — demo without an account</title>
<style>
body{font:15px/1.5 system-ui,sans-serif;max-width:980px;margin:2rem auto;padding:0 1rem;color:#172b4d}
h1{margin-bottom:.2rem} .sub{color:#626f86;margin-top:0} table{border-collapse:collapse;width:100%;margin:1rem 0}
table{table-layout:fixed} th,td{border-bottom:1px solid #dcdfe4;padding:.45rem .5rem;text-align:left;vertical-align:top;overflow-wrap:anywhere} th{background:#f7f8f9}
.n{font-weight:600} li{margin:.2rem 0}
</style></head><body>
<h1>Verity on the demo space</h1>
<p class="sub">Generated by <code>npm run demo:build</code> from Verity's real engine over the demo pages. No Atlassian account needed.</p>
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
