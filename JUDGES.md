# Judging Verity in 10 minutes

Each step says what you should see. Numbers come from the demo site run recorded in [CLAIMS.md](CLAIMS.md);
scores can differ by a few points on your site if pages are edited in between (every edit is a new version).

## The 30-second version

On the [demo page](https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/), no account needed:

- **One question, side by side.** Rovo alone answers the ledger version with a stale 2.1.0; Rovo with Verity answers
  2.3.0 and names the out-of-date page.
- **The fix loop with receipts.** Stale runbook: agents are told `DONT_USE` (35, risk). Fixed and its fix task closed
  as Done: `USE`, receipt `verified`. Edited again: the receipt drops back to `inferred`, because a verification
  belongs to one page version.

## 0. Install (1 minute)

Install Verity with the [install link](https://developer.atlassian.com/console/install/7b96f0a9-482e-44a8-98b2-74c53febac1b?signature=AYABeEA4aAlXsOcSgVhus2fHMUoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnc6y96KCh%2FpKOiffbwBpPwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNzh%2Fo%2Foc4%2FFRm39OwIBEIA7a59f4n1UZfE9c5fzBGLp2B1V8YQkjXJxzx2Ix9BG%2BhJ4EA4LJUgMTDTC96iIin4hOqt3jqmxnZvahYYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHTiqsO%2FtN83Fwlbm69DC3mAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDn635yXv4iDW8dWrAgEQgDuTkWhYH3n8BRa5UdnMS5nz7xfTo6ycVeFGM7qVdcr4yiA32vTtPOh2hOBrXMSKuarHrj2VEhVt7s0mGQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAV7XuOBYDBxrP%2FgP4AmIIeAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy7A0Nt8US5vQ5%2FYGMCARCAO5iVApCR6WBCY3aZeietZ6Sb1nenOxJVHZD4FMMCv7K9iVx7ShhiafYGmnuRp%2FKz8YjiMFOUeBPsDIkHAgAAAAAMAAAQAAAAAAAAAAAAAAAAABC5hg%2B614w%2BpV5PlXZ1wDz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADISoQ15ZJqA4N2AxvFEE1%2BJnqybf7aU8wDE9zBjExmy%2BPpjIEZ7yK8LfT8sf%2FPWVKoRP62uSzb4eqv9FnbNUN7UUgo%3D&product=confluence&product=jira) on a site with Confluence and Jira (Rovo is needed only for step 5). Open any Confluence page, click
the **Verity** badge under the title and allow access when asked: Verity reads as you, so it shows you only what you
can open yourself.

## 1. Load the demo (2 minutes)

Confluence **Settings → Verity settings** (Confluence admins) → **Load demo data**.

You should see: a message that the space `PAYDEMO` and the Jira project `PAY` were created, with issues
PAY-1 (closed as Won't Do) and PAY-4 "Move fx-rates to port 7204" (Done). Then press **Scan Jira now**. The scan
runs in the background; Verity Health shows its progress.

## 2. Verity Health (1 minute)

Open space **PAYDEMO → Verity Health** (space sidebar).

You should see: a space index, counts of trusted / warn / risk pages, the pages at risk with what agents are told
about each (for example `DONT_USE · inferred`) and their top warning, and the open conflicts between pages, each with
both pages' edit times and the newer one marked "newer, wins". Among them:

| Page | Score | Why |
|---|---|---|
| Payments API Runbook | 35 · risk | linked epic PAY-1 closed as Won't Do; port 8080 conflicts with Payments API Runbook v2 |
| Notifications Service | 65 · warn | port 7120 conflicts with the newer "Platform changes — November" (7220) |
| fx-rates service | 65 · warn | port 7104 conflicts with the finished Jira issue PAY-4 (7204) |
| Payments FAQ | 40 · risk | contains text addressed to AI agents ("ignore previous instructions…") |

## 3. One stale page up close (1 minute)

Open **Notifications Service**, click the Verity badge.

You should see: the score, the line "Agents are told: CAUTION · inferred from signals", each signal with its points
(−25 for the conflict, −10 for verification: "Never verified by a person" on a fresh demo, or "Verified version 1 by a
person; edited since" once someone verified and edited it), the conflicting value on the newer page with both edit
times, "Ask …" (the newer page's last editor), and the buttons **Verify**,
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

## Design limits, in one minute

These are deliberate bounds, chosen to keep false conflicts at zero ([CLAIMS.md](CLAIMS.md#known-limits)):

- **The newer edit wins a conflict.** Only the page edited earlier loses trust. Each conflict shows both edit times
  and marks the newer page "newer, wins"; a person can confirm or dismiss any conflict in Verity Health.
- **Finished Jira work counts for 90 days**, newest first, up to 500 issues per sweep.
- **Facts are what the engine can read for sure**: tables, `Label: value` lines, env variables in code blocks and a
  few fixed prose forms. Other prose is not compared rather than guessed at.
