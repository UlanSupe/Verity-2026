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
| C-05 | How many real conflicts the engine misses on real documentation (recall) | not verified | Planned: planted-conflict recall run (see C-04 "What this does not show") |
| C-06 | Plain Rovo answered 7 of 9 trap questions correctly, 1 with the stale value, 1 without picking a value; the Verity agent answered the 2 it missed correctly | live 2026-12-09 | [results-2026-12-09.md](docs/eval/results-2026-12-09.md) |
| C-07 | The Verity agent was not run on the 7 trap questions plain Rovo already answered | not verified | [results-2026-12-09.md](docs/eval/results-2026-12-09.md) |
| C-08 | A page with text addressed to AI agents ("ignore previous instructions…", hidden zero-width or tag characters) is forced to risk, contributes no facts, and its text is withheld from agents | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md) (Payments FAQ 40 · risk, S1); `src/engine/injection.test.ts`, `src/actions/context.test.ts` |
| C-09 | A person's "Verify" counts only for the page version they verified; any later edit turns it into a −10 signal | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md) section C; `src/engine/score.test.ts` |
| C-10 | Each conflict names who to ask: the last editor of the newer page, only if the reader can open that page | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md); `src/access/visibility.test.ts` |
| C-11 | Jira issues finished in the last 90 days are a fact source: a page that still states what a finished issue changed gets a conflict, and the issue's Verity panel lists it | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md) (PAY-4, R5); `src/scan/scanIssue.test.ts` |
| C-12 | `get-trusted-context` gives agents the newer value and its source when a result is the older side of a conflict | live 2026-12-09; tested | R5 in [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md); `src/actions/context.test.ts` |
| C-13 | Claude Code calls Verity through Atlassian's MCP endpoint and answers from the trusted page | live 2026-12-09 | [docs/evidence/mcp-claude-code-2026-12-09.md](docs/evidence/mcp-claude-code-2026-12-09.md) |
| C-14 | Nothing is shown to a user or an agent about a page or issue they cannot open themselves | tested | `src/access/visibility.test.ts`, `src/actions/readModel.test.ts`, `src/actions/context.test.ts` |
| C-15 | No data leaves Atlassian: the manifest declares no external egress and Verity makes no LLM calls | tested (manifest) | `manifest.yml` has no `permissions.external`; [PRIVACY.md](PRIVACY.md) |
| C-16 | "Load demo data" in Verity settings creates the demo space and Jira project on any site, as the signed-in admin | live 2026-12-09; tested | [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md); `src/demo/demo.test.ts` |
| C-17 | Teamwork Graph links between pages and issues are read when available | tested | `src/sources/twg.ts`, `src/actions/readModel.test.ts`; Teamwork Graph is off on the demo site, so **not verified live** |
| C-18 | Production install link and Marketplace listing | not verified | Not deployed to production yet |

## Known limits

- **The older side loses.** A conflict lowers only the page edited earlier. An edit that does not touch the value
  still makes the page newer, so a trivial edit to a stale page can move the penalty to the correct page. Seen live
  and recorded in [results-2026-12-09-edge.md](docs/eval/results-2026-12-09-edge.md).
- **Facts are what the engine can read**: tables, "Label: value" lines and environment variables in code blocks.
  Values stated only in running prose are not compared.
- **Labels were made by one reviewer** (Claude), with the reason for each label written down.
