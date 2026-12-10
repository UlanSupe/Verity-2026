# Verity — verified context for people and agents

[![CI](https://github.com/UlanSupe/Verity-2026/actions/workflows/ci.yml/badge.svg)](https://github.com/UlanSupe/Verity-2026/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Tests: 195 passing](https://img.shields.io/badge/tests-195%20passing-brightgreen.svg)](src)
[![Runs on Atlassian: eligible](https://img.shields.io/badge/Runs%20on%20Atlassian-eligible-0052CC.svg)](CLAIMS.md)

Codegeist 2026 · Apps for Software Teams · Atlassian Forge app for Confluence and Jira, with a Rovo agent and MCP tools.

**See it without installing:** [the demo space, rendered by the real engine](https://ulansupe.github.io/Verity-2026/demo/) ·
**Judges:** [JUDGES.md](JUDGES.md) (10 minutes)

## The problem

Every Confluence has pages that were right once: the runbook that still says port 8080, the setup page for an epic
closed as Won't Do. People hesitate; AI agents don't — they quote the stale page with full confidence.

## What Verity does

Verity reads your Confluence and Jira and gives every page a **trust score (0–100)** with the reasons, so people and
agents can tell which page to believe.

- **Conflicts between pages.** Two pages give different values for the same thing (a port, a version, a host, a URL,
  an owner). Verity flags the conflict and lowers only the older page. ([C-02](CLAIMS.md))
- **Signals from Jira.** Linked work closed as Won't Do, work that moved on after the page stopped, issue keys that no
  longer exist. ([C-01](CLAIMS.md))
- **Finished Jira issues as a source of truth.** "Move fx-rates to port 7204" is Done, the page still says 7104:
  the page is flagged and the issue's Verity panel lists it. ([C-11](CLAIMS.md))
- **People in the loop.** Verify a page (it counts only until the next edit), confirm or dismiss a conflict, see who
  to ask, create a fix task in Jira. ([C-09](CLAIMS.md), [C-10](CLAIMS.md))
- **A trust layer for agents.** `get-trusted-context` returns ranked excerpts with scores, the newer value when a page
  is stale, and withholds pages that contain text addressed to AI agents. ([C-08](CLAIMS.md), [C-12](CLAIMS.md))
- **Searchable in Jira.** `verityStaleDocs > 0` finds finished issues whose pages still say the old thing;
  `verityMinTrust < 50` finds issues linked to risky docs. Works in any JQL filter or board. ([C-20](CLAIMS.md))
- **Zero setup.** No repository to index, no LLM calls, no data leaves Atlassian. ([C-15](CLAIMS.md))

Where it shows up: the page byline (badge + panel), **Verity Health** for each space, **Verity settings** (with
"Load demo data"), a **Jira issue panel**, the **Verity agent** in Rovo, and five **MCP tools** for Claude Code and
other clients.

## Results

| What | Result | Claim |
|---|---|---|
| 12 questions in Rovo chat, one new chat each, without and with the Verity agent | plain Rovo 8/12 correct (2 stale values stated as current); Verity 12/12, 0 stale | [C-06](CLAIMS.md) |
| Real documentation: 5,933 pages in 15 public Apache Confluence spaces | 0 false conflicts; 1 page (0.09%) wrongly flagged for agent text | [C-04](CLAIMS.md) |
| Planted conflicts in the demo space | 7 of 7 found, none elsewhere | [C-03](CLAIMS.md) |
| 100 conflicts planted in real Apache pages | 100/100 reported, once the fact is extracted (only 23% of pages had an extractable fact) | [C-05](CLAIMS.md) |
| All five MCP tools called live from Claude Code, the two write tools included | all worked; one wrong link found and fixed | [C-13](CLAIMS.md) |

A static page built from the real engine shows the demo space without installing anything:
[ulansupe.github.io/Verity-2026/demo](https://ulansupe.github.io/Verity-2026/demo/).

Every number here has a row in [CLAIMS.md](CLAIMS.md) saying how it was checked, including what we have **not**
verified.

## Screenshots

| Verity Health | Page byline |
|---|---|
| ![Verity Health](docs/img/health.png) | ![Byline](docs/img/byline.png) |
| **Jira issue panel** | **Rovo agent** |
| ![Issue panel](docs/img/issue-panel.png) | ![Rovo](docs/img/rovo.png) |

## Try it

- **Judges:** [JUDGES.md](JUDGES.md) — a 10-minute path with what you should see at each step.
- **Install:** production install link — after the production deploy (see C-18).
- **From source:** [docs/SETUP.md](docs/SETUP.md).
- **MCP (Claude Code):**

  ```
  claude mcp add --transport http verity https://mcp.atlassian.com/forge/7b96f0a9-482e-44a8-98b2-74c53febac1b
  ```

  Agent rules: [skills/verity/SKILL.md](skills/verity/SKILL.md).

## How it works

```
Confluence page events ─┐                       ┌─► Page byline · Verity Health · Settings (UI Kit)
Daily sweep ────────────┼─► Forge queue ─► scan ─┤
Finished Jira issues ───┘     (parse → facts →   ├─► Jira issue panel (issue properties)
                               conflicts → score)│
                                    │            └─► Rovo agent + actions · MCP tools
                                    ▼
                               Forge SQL (pages, facts, conflicts, signals)
```

- `src/engine`: pure functions — parse storage format, extract facts, find conflicts, compute signals and the score.
- `src/scan`: queue consumers that scan pages and finished Jira issues.
- `src/actions`: what the Rovo actions and MCP tools return; every read is filtered by the caller's own permissions.
- `src/ui`: UI Kit modules.

Tests: `npm test` (vitest), types: `npm run typecheck`.

## Docs

[JUDGES.md](JUDGES.md) · [CLAIMS.md](CLAIMS.md) · [PRIVACY.md](PRIVACY.md) · [docs/SETUP.md](docs/SETUP.md) ·
[evaluation](docs/eval/) · [decisions](docs/decisions.md) · [LICENSE](LICENSE) (MIT)
