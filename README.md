# Verity — Trust Guard for Confluence & Jira

Verified context for people and agents.

[![CI](https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026/actions/workflows/ci.yml/badge.svg)](https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Tests: 217 passing](https://img.shields.io/badge/tests-217%20passing-brightgreen.svg)](src)
[![Runs on Atlassian: eligible](https://img.shields.io/badge/Runs%20on%20Atlassian-eligible-0052CC.svg)](CLAIMS.md)

Codegeist 2026 · Apps for Software Teams · Atlassian Forge app for Confluence and Jira, with a Rovo agent and MCP tools.

**Install:** [one-click install link for Confluence and Jira](https://developer.atlassian.com/console/install/7b96f0a9-482e-44a8-98b2-74c53febac1b?signature=AYABeEA4aAlXsOcSgVhus2fHMUoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnc6y96KCh%2FpKOiffbwBpPwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNzh%2Fo%2Foc4%2FFRm39OwIBEIA7a59f4n1UZfE9c5fzBGLp2B1V8YQkjXJxzx2Ix9BG%2BhJ4EA4LJUgMTDTC96iIin4hOqt3jqmxnZvahYYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHTiqsO%2FtN83Fwlbm69DC3mAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDn635yXv4iDW8dWrAgEQgDuTkWhYH3n8BRa5UdnMS5nz7xfTo6ycVeFGM7qVdcr4yiA32vTtPOh2hOBrXMSKuarHrj2VEhVt7s0mGQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAV7XuOBYDBxrP%2FgP4AmIIeAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy7A0Nt8US5vQ5%2FYGMCARCAO5iVApCR6WBCY3aZeietZ6Sb1nenOxJVHZD4FMMCv7K9iVx7ShhiafYGmnuRp%2FKz8YjiMFOUeBPsDIkHAgAAAAAMAAAQAAAAAAAAAAAAAAAAABC5hg%2B614w%2BpV5PlXZ1wDz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADISoQ15ZJqA4N2AxvFEE1%2BJnqybf7aU8wDE9zBjExmy%2BPpjIEZ7yK8LfT8sf%2FPWVKoRP62uSzb4eqv9FnbNUN7UUgo%3D&product=confluence&product=jira) ·
**See it without installing:** [the demo space, rendered by the real engine](https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/) ·
**Judges:** [JUDGES.md](JUDGES.md) (10 minutes)

| Proof at a glance | |
|---|---|
| **0 false conflicts** on 5,933 real pages from 15 Apache Confluence spaces | [C-04](CLAIMS.md), [C-21](CLAIMS.md) |
| **Rovo 8/12 → 12/12** on the same questions, 0 stale answers with Verity | [C-06](CLAIMS.md) |
| **5 MCP tools** called live from Claude Code, the 2 write tools included | [C-13](CLAIMS.md) |
| **Fix loop:** stale page 35 → fix task Done in Jira → verified 100; an edit after the close drops it to 90 | [C-22](CLAIMS.md), [C-09](CLAIMS.md) |
| **JQL:** `verityStaleDocs > 0`, `verityMinTrust < 50` | [C-20](CLAIMS.md) |
| **Permissions:** nothing about a page or issue (keys included) reaches a user or agent who cannot open it | [C-14](CLAIMS.md) |
| **Runs on Atlassian:** eligible, no egress, no LLM calls; 217 tests passing | [C-15](CLAIMS.md), [C-19](CLAIMS.md) |

## Built for

- **Track: Apps for Software Teams.** Docs that drift from the work in Jira are a software-team problem first.
- **Best Rovo Agent:** the Verity agent answers only from trusted pages and names the newer value ([C-06](CLAIMS.md)).
- **Best MCP App:** five tools through Atlassian's MCP endpoint, tested live from Claude Code ([C-13](CLAIMS.md)).
- **Best Teamwork Graph Integration:** Verity talks to the Teamwork Graph API live on the demo site; page ↔ issue links come from it once its persisted queries are registered ([C-17](CLAIMS.md)).
- **Best Marketplace Published App:** listing pack ready in [docs/marketplace/listing.md](docs/marketplace/listing.md).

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

## How it connects

```mermaid
flowchart LR
  old["Payments API Runbook<br/>port 8080 · trust 35 · risk"]
  new["Payments API Runbook v2<br/>port 9090 · trust 90 · trusted"]
  epic["PAY-1 epic<br/>closed as Won't Do"]
  fx["fx-rates page<br/>says port 7104"]
  done["PAY-4 Done<br/>Move fx-rates to port 7204"]
  task["Fix task in Jira"]
  agent["Rovo agent / MCP client"]
  old -- "conflict: port" --> new
  old -- "links" --> epic
  fx -- "contradicted by" --> done
  done -. "JQL: verityStaleDocs > 0" .-> fx
  old -- "Create Jira task" --> task
  task -- "Done → page verified" --> old
  agent -- "get-trusted-context: USE" --> new
  agent -. "DONT_USE + newer value" .-> old
  classDef risk stroke:#c9372c,stroke-width:2px
  classDef ok stroke:#1f845a,stroke-width:2px
  classDef jira stroke:#0c66e4,stroke-width:2px
  class old,fx risk
  class new ok
  class epic,done,task jira
```

The same picture, drawn by the real engine over the demo pages: [demo page](https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/).

## Why agents can trust what Verity gives them

| Guard | What it does | Proof |
|---|---|---|
| Stale values never reach the agent as current | the older side of a conflict is `DONT_USE`, and the agent gets the newer value with its source page | [C-12](CLAIMS.md) |
| Rovo answers checked live | 12 questions, one new chat each: plain Rovo 8/12 (2 stale values stated as current), Verity agent 12/12, 0 stale | [C-06](CLAIMS.md) |
| Every answer has a receipt | `verified` (a person confirmed that exact version), `inferred` or `unknown`; on `unknown` the agent abstains instead of guessing | [C-23](CLAIMS.md) |
| Jira text is untrusted too | an issue summary or description addressed to agents gives no facts and never reaches an agent as a title | [C-24](CLAIMS.md) |
| Text addressed to agents is quarantined | "ignore previous instructions", hidden zero-width or tag characters: the page is forced to risk, gives no facts, its text is withheld | [C-08](CLAIMS.md) |
| Low false-alarm rate on real docs | 5,933 Apache pages: 0 false conflicts, 1 page (0.09%) wrongly flagged for agent text | [C-04](CLAIMS.md) |
| Agents see only what the user can open | every read goes through the caller's Confluence and Jira permissions; issue keys and fix-task keys too | [C-14](CLAIMS.md) |
| Works from any MCP client | five tools (`get-trusted-context`, `get-page-trust`, `list-conflicts`, `record-verdict`, `create-fix-task`) called live from Claude Code | [C-13](CLAIMS.md) |
| Writes need a person | verdicts and fix tasks only after the user agrees, under their own edit rights | [docs/marketplace/security.md](docs/marketplace/security.md) |
| No model in the loop | Verity makes no LLM calls; scores come from Jira and page facts, so they cannot be talked into a different answer | [C-15](CLAIMS.md) |

## Results

| What | Result | Claim |
|---|---|---|
| 12 questions in Rovo chat, one new chat each, without and with the Verity agent | plain Rovo 8/12 correct (2 stale values stated as current); Verity 12/12, 0 stale | [C-06](CLAIMS.md) |
| Real documentation: 5,933 pages in 15 public Apache Confluence spaces | 0 false conflicts; 1 page (0.09%) wrongly flagged for agent text | [C-04](CLAIMS.md) |
| Planted conflicts in the demo space | 7 of 7 found, none elsewhere | [C-03](CLAIMS.md) |
| 100 conflicts planted in real Apache pages | 100/100 reported, once the fact is extracted (only 23% of pages had an extractable fact) | [C-05](CLAIMS.md) |
| All five MCP tools called live from Claude Code, the two write tools included | all worked; one wrong link found and fixed | [C-13](CLAIMS.md) |

A static page built from the real engine shows the demo space without installing anything:
[ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo](https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/).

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
- **Install:** [production install link](https://developer.atlassian.com/console/install/7b96f0a9-482e-44a8-98b2-74c53febac1b?signature=AYABeEA4aAlXsOcSgVhus2fHMUoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnc6y96KCh%2FpKOiffbwBpPwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNzh%2Fo%2Foc4%2FFRm39OwIBEIA7a59f4n1UZfE9c5fzBGLp2B1V8YQkjXJxzx2Ix9BG%2BhJ4EA4LJUgMTDTC96iIin4hOqt3jqmxnZvahYYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHTiqsO%2FtN83Fwlbm69DC3mAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDn635yXv4iDW8dWrAgEQgDuTkWhYH3n8BRa5UdnMS5nz7xfTo6ycVeFGM7qVdcr4yiA32vTtPOh2hOBrXMSKuarHrj2VEhVt7s0mGQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAV7XuOBYDBxrP%2FgP4AmIIeAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy7A0Nt8US5vQ5%2FYGMCARCAO5iVApCR6WBCY3aZeietZ6Sb1nenOxJVHZD4FMMCv7K9iVx7ShhiafYGmnuRp%2FKz8YjiMFOUeBPsDIkHAgAAAAAMAAAQAAAAAAAAAAAAAAAAABC5hg%2B614w%2BpV5PlXZ1wDz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADISoQ15ZJqA4N2AxvFEE1%2BJnqybf7aU8wDE9zBjExmy%2BPpjIEZ7yK8LfT8sf%2FPWVKoRP62uSzb4eqv9FnbNUN7UUgo%3D&product=confluence&product=jira) — Confluence and Jira, version 2.0.0 (see C-18).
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

[JUDGES.md](JUDGES.md) · [CLAIMS.md](CLAIMS.md) · [PRIVACY.md](PRIVACY.md) · [TERMS.md](TERMS.md) · [THREAT_MODEL.md](THREAT_MODEL.md) · [docs/SETUP.md](docs/SETUP.md) ·
[evaluation](docs/eval/) · [decisions](docs/decisions.md) · [video script](docs/video-script.md) · [LICENSE](LICENSE) (MIT)
