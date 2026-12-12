# What we claim, and how each claim was checked

Levels:
- **live**: checked on the demo site (one-atlas-phpj.atlassian.net, Forge development environment), with the date and
  the file that records it;
- **tested**: covered by an automated test in this repository (run by CI on every push);
- **not verified**: we have not checked it, or it is not true yet.

| id | Claim | Level | Evidence |
|---|---|---|---|
| C-01 | Verity scores every Confluence page in scope 0–100 from Jira and page signals, and shows the score in the page byline and in Verity Health | live 2026-12-08 | [docs/eval/results-2026-12-09.md](docs/eval/results-2026-12-09.md) |
| C-02 | Two pages that state different values for the same thing (port, version, host, URL, owner…) are flagged as a conflict, and only the older page loses points | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md); `src/engine/conflicts.test.ts`, `src/engine/calibration.test.ts` |
| C-03 | On the demo space the engine finds all 7 planted conflicts and none on the background pages | tested | `src/engine/calibration.test.ts` |
| C-04 | On 5,933 real pages from 15 public Apache Confluence spaces the final engine raises 0 fact conflicts; on 1,118 pages it never saw it flags 1 page (0.09%) for text addressed to AI agents (a false positive) | live 2026-12-09 | [docs/eval/real-docs-2026-12-09.md](docs/eval/real-docs-2026-12-09.md), `docs/eval/real-docs-final.json` |
| C-05 | Of 100 conflicts planted in real Apache pages (a fact's value changed in a newer copy), Verity reports 100. This measures detection once a fact is extracted, not extraction: 77% of sampled pages had no extractable fact, and conflicts stated only in prose are missed | measured 2026-12-10 | [docs/eval/recall-2026-12-10.md](docs/eval/recall-2026-12-10.md), `scripts/recall-lib.test.ts` |
| C-06 | On 12 questions (5 trap, 5 realistic trap, 1 page addressed to agents, 1 control), one new chat each: plain Rovo 8 correct, 2 stale, 2 miss; the Verity agent 12 correct | live 2026-12-10 | [results-2026-12-10-full.md](docs/eval/results-2026-12-10-full.md) |
| C-07 | Plain Rovo's answers vary between runs (R2 right on 2026-12-09, a miss on 2026-12-10); one run per question is a sample, not a rate | live 2026-12-09, 2026-12-10 | [results-2026-12-09.md](docs/eval/results-2026-12-09.md), [results-2026-12-10-full.md](docs/eval/results-2026-12-10-full.md) |
| C-08 | A page with text addressed to AI agents ("ignore previous instructions…", hidden zero-width or tag characters) is forced to risk, contributes no facts, and its text is withheld from agents | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md) (Payments FAQ 40 · risk, S1); `src/engine/injection.test.ts`, `src/actions/context.test.ts` |
| C-09 | A person's "Verify" counts only for the page version they verified; any later edit turns it into a −10 signal | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md) section C; `src/engine/score.test.ts` |
| C-10 | Each conflict names who to ask: the last editor of the newer page, only if the reader can open that page | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md); `src/access/visibility.test.ts` |
| C-11 | Jira issues finished in the last 90 days (newest first, up to 500 per sweep) are a fact source: a page that still states what a finished issue changed gets a conflict, and the issue's Verity panel lists it | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md) (PAY-4, R5); `src/scan/scanIssue.test.ts` |
| C-12 | `get-trusted-context` gives agents the newer value and its source when a result is the older side of a conflict | live 2026-12-09; tested | R5 in [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md); `src/actions/context.test.ts` |
| C-13 | Claude Code calls Verity through Atlassian's MCP endpoint and answers from the trusted page; all five tools, including `record-verdict` and `create-fix-task`, were called live | live 2026-12-09, 2026-12-10 | [mcp-claude-code-2026-12-09.md](docs/evidence/mcp-claude-code-2026-12-09.md), [mcp-all-tools-2026-12-10.md](docs/evidence/mcp-all-tools-2026-12-10.md) |
| C-14 | Nothing is shown to a user or an agent about a page or issue they cannot open themselves | tested | `src/access/visibility.test.ts`, `src/actions/readModel.test.ts`, `src/actions/context.test.ts` |
| C-15 | No data leaves Atlassian: the manifest declares no external egress and Verity makes no LLM calls | tested (manifest) | `manifest.yml` has no `permissions.external`; [PRIVACY.md](PRIVACY.md) |
| C-16 | "Load demo data" in Verity settings creates the demo space and Jira project on any site, as the signed-in admin | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md); `src/demo/demo.test.ts` |
| C-17 | Teamwork Graph tells agents who worked on a page; page ↔ issue links are read from it when the graph has them | live 2026-12-12; tested | A persisted Cypher query saved for the Verity app in the Teamwork Graph Query Builder (key `56d75ad1-…`, `atlassian_user_contributed_to_confluence_page`) runs as the viewer on every `get-page-trust` call. Live on the demo site it returned the runbook's contributor, shown as `contributors: [{ name: "Ulan Omarov", source: "teamwork-graph" }]`. The graph on that site has no page → Jira work item relationship (the Query Builder offers none, and `content_entity_links_entity` errors), so linked issues come from Jira search, not the graph. Teamwork Graph sometimes answers `PERMISSION_RATE_LIMITED`; Verity then returns the page without contributors and tries again on the next view. `src/sources/twg.ts`, `src/actions/readModel.ts`, `src/sources/sources.test.ts` |
| C-18 | Production install link | live 2026-12-10 | Version 2.0.0 deployed to production; the link in [README.md](README.md) opens the install page for Confluence and Jira. Marketplace listing: **not done** |
| C-19 | Eligible for Runs on Atlassian | live 2026-12-10 (production) | `forge deploy -e production` reports version 2.0.0 eligible (development 7.14.0 too) |
| C-20 | JQL finds issues by Verity data: `verityStaleDocs`, `verityMinTrust`, `verityDocs` | live 2026-12-10; tested | On the demo site `verityStaleDocs > 0` returned PAY-4, `verityMinTrust < 50` returned PAY-1; `src/sources/sources.test.ts`, `manifest.yml` (`jira:entityProperty`) |
| C-21 | Ports, timeouts and current versions stated in prose sentences are compared too, without new false conflicts | tested; measured 2026-12-11 | `src/engine/facts.test.ts` (prose sentences); rerun over the same 5,933 Apache pages: 7,441 facts (was 7,432), still 0 conflicts ([real-docs-prose-2026-12-11.json](docs/eval/real-docs-prose-2026-12-11.json)) |
| C-22 | The fix loop, scored by the engine on the demo runbook: stale 35 (risk) → values fixed and fix task Done, page verified: 100 → edited again after the close: 90 | tested | `scripts/demo-site-lib.test.ts` (fix loop); shown on the [demo page](https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/); the page panel shows the same steps (`src/ui/format.ts` `fixLoop`) |
| C-23 | Every `get-trusted-context` result carries a receipt: `verified` (a person or a closed fix task confirmed that exact page version), `inferred` (scored from Jira and other pages) or `unknown` (not scanned: the agent abstains), with the version and edit time it was scored at | live 2026-12-12; tested | The page panel and Verity Health show the same verdict and receipt in words ("Agents are told: DONT_USE · inferred from signals (version 1, edited 2026-12-08)"), seen live on the demo site. `src/actions/context.test.ts` (receipt), `src/ui/format.test.ts` (panel line); rules in `prompts/verity-agent.txt` and `skills/verity/SKILL.md` |
| C-24 | Jira issue text is untrusted: a summary or description addressed to AI agents gives no facts, and the summary is withheld from the title agents read | tested | `src/scan/scanIssue.test.ts` (summary addresses AI agents) |
| C-25 | A change stated in prose with a value ("switched from port 8080 to 9090", "/v1/pay is deprecated") is shown to people and agents as "Unchecked claim in prose, check the source": a hint that never changes a score or makes a conflict. On the Apache pages it marks 54 of 5,818 pages; false conflicts stay 0 | tested | `src/engine/facts.test.ts` (uncheckedClaims), `src/engine/score.test.ts`, [unchecked-claims-2026-12-12.txt](docs/eval/unchecked-claims-2026-12-12.txt) |
| C-26 | The fix loop shows what an agent is told at each step: stale → `DONT_USE`, receipt `inferred`; fixed and closed → `USE`, receipt `verified`; edited again → receipt back to `inferred` | tested | `scripts/demo-site-lib.test.ts`, [demo page](https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/) |

## Known limits

These are deliberate bounds of the engine, chosen to keep false conflicts at zero; none is a bug.

- **The newer edit wins a conflict.** A conflict lowers only the page edited earlier, because "the latest edit is
  the current truth" is the one rule that needs no guessing. An edit that does not touch the value still makes a
  page newer, so a trivial edit to a stale page can move the penalty to the correct page. Seen live and recorded in
  [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md). Confirming or dismissing the conflict
  (`record-verdict`, or Verity Health) settles it by hand. Each conflict shows when both pages were last edited, to
  the second, with their versions, and marks the newer one "newer, wins", so a person sees why the rule fired.
- **Finished Jira work: last 90 days, newest first, up to 500 issues per sweep** (`ORDER BY resolved DESC`, paged).
  Older work has usually reached the docs already; on a project closing more than 500 issues in 90 days the oldest
  of them are skipped, never the newest (C-11).
- **Facts are what the engine can read**: tables, "Label: value" lines, environment variables in code blocks, and
  prose sentences in a few fixed forms ("listens on port 7204", "the timeout is 30s", "the current version is 2.3.0").
  Other prose is not compared, and a page that states two values for one attribute in prose gives none (C-21).
  A sentence that states a change with a value is not silent either: it is shown as an unchecked claim (C-25).
- **Labels were made by one reviewer** (Claude), with the reason for each label written down.
