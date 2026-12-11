# Package 2 live re-check (2026-12-10)

Development install on one-atlas-phpj (Confluence and Jira), after deploying the product fixes of 2026-12-10
(fix-task loop, issue-key redaction, Jira issue properties without titles, Jira sweep paging, scope checks).

## Scores

| Page | Expected (JUDGES.md) | Live |
|---|---|---|
| Notifications Service | 65 · warn | 65 · warn |
| Platform changes — November | 90 · trusted | 90 · trusted |
| fx-rates service | 65 · warn | 65 · warn |
| Payments FAQ | 40 · risk (agent instructions) | 40 · risk |

## Jira

- "Scan Jira now" in Verity settings started a sweep; the settings page refused to load from any other module.
- The PAY-4 issue property `verity-stale-docs` holds page ids, attribute and subject only, no page title.
- The PAY-4 panel still lists "fx-rates service still gives the old port of fx-rates": the title is read at view
  time, as the viewing user.

## Fix-task loop

1. The MCP tool `create-fix-task` on Ledger Service created PAY-5. A second call returned PAY-5 with
   `existing: true` instead of a duplicate.
2. PAY-5 was closed as Done. On the next scan Ledger Service showed `verifiedBy` = PAY-5's assignee, verified
   version 1, and `fixTaskKey` cleared.

## Bugs found live and fixed

| Found | Fix | Test |
|---|---|---|
| Rovo and MCP calls failed with "Unknown SQL execution error" after the new column: only the scan path ran migrations | every query first runs the migrations once per runtime | `src/data/migrate.test.ts` |
| The fix-task link was `https://api.atlassian.com/browse/PAY-5` in agent calls (Jira's `self` goes through the gateway) | the link is built from the page's own site | `fix task link` in `service.test.ts` |
| Closing PAY-5 made Ledger Service 80 · trusted, verdict USE, while a person had confirmed its version conflict | a confirmed conflict caps the status at warn | `a confirmed conflict outweighs a verification` in `score.test.ts` |

After the third fix and a fresh scan, Ledger Service reads 80 · warn, verdict CAUTION.

Rovo answers for R1, R5 and S1, with and without Verity, are in [results-2026-12-10-full.md](results-2026-12-10-full.md).
