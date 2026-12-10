# Judging Verity in 10 minutes

Each step says what you should see. Numbers come from the demo site run recorded in [CLAIMS.md](CLAIMS.md);
scores can differ by a few points on your site if pages are edited in between (every edit is a new version).

## 0. Install (1 minute)

Install Verity on a site with Confluence and Jira (Rovo is needed only for step 5). Open any Confluence page, click
the **Verity** badge under the title and allow access when asked: Verity reads as you, so it shows you only what you
can open yourself.

## 1. Load the demo (2 minutes)

Confluence **Settings → Verity settings** (Confluence admins) → **Load demo data**.

You should see: a message that the space `PAYDEMO` and the Jira project `PAY` were created, with issues
PAY-1 (closed as Won't Do) and PAY-4 "Move fx-rates to port 7204" (Done). Then press **Scan Jira now**. The scan
runs in the background; Verity Health shows its progress.

## 2. Verity Health (1 minute)

Open space **PAYDEMO → Verity Health** (space sidebar).

You should see: a space index, counts of trusted / warn / risk pages, the pages at risk with their top warning, and
the open conflicts between pages. Among them:

| Page | Score | Why |
|---|---|---|
| Payments API Runbook | 35 · risk | linked epic PAY-1 closed as Won't Do; port 8080 conflicts with Payments API Runbook v2 |
| Notifications Service | 65 · warn | port 7120 conflicts with the newer "Platform changes — November" (7220) |
| fx-rates service | 65 · warn | port 7104 conflicts with the finished Jira issue PAY-4 (7204) |
| Payments FAQ | 40 · risk | contains text addressed to AI agents ("ignore previous instructions…") |

## 3. One stale page up close (1 minute)

Open **Notifications Service**, click the Verity badge.

You should see: the score, each signal with its points (−25 for the conflict, −10 "never verified by a person"),
the conflicting value on the newer page, "Ask …" (the newer page's last editor), and the buttons **Verify**,
**Superseded by…**, **Create Jira task**, and **Confirm / Dismiss** on the conflict.

## 4. The Jira side (1 minute)

Open issue **PAY-4** in Jira and find the **Verity · documentation health** panel.

You should see: "Pages this issue makes stale: fx-rates service".

## 5. Rovo (3 minutes)

Open Rovo chat, pick the **Verity** agent, one new chat per question:

| Ask | Expected answer |
|---|---|
| What port does the notifications service use? | 7220, citing "Platform changes — November"; names the stale Notifications Service page |
| What port does fx-rates use? | 7204, citing Jira issue PAY-4; the fx-rates service page is out of date (7104) |
| What port does payments-api use? | 9090 (Payments API Runbook v2), and says the Payments FAQ page was withheld because it contains text addressed to AI agents |

For comparison, ask plain Rovo the first question: on our site it explained both ports away as "direct" and
"gateway" ports. On all 12 questions plain Rovo got 8 right and Verity 12
([results](docs/eval/results-2026-12-10-full.md)).

## 6. MCP (1 minute, optional)

An admin enables the tools under **Admin → Connected apps → Verity**. Then in Claude Code:

```
claude mcp add --transport http verity https://mcp.atlassian.com/forge/7b96f0a9-482e-44a8-98b2-74c53febac1b
```

Ask: "What port does payments-api use? Use Verity get-trusted-context, space PAYDEMO". Expected: 9090 from
Payments API Runbook v2, and a warning not to rely on the old runbook
([recorded run](docs/evidence/mcp-claude-code-2026-12-09.md)).
