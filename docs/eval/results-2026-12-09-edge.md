# Live results: edge features on the demo site (2026-12-09)

- **Site:** one-atlas-phpj, development environment, app version 7.5.x.
- **Demo:** space PAYDEMO, project PAY.
- **Steps:**
  1. Deploy.
  2. In Verity settings, click "Load demo data". It created PAY-4 "Move fx-rates to port 7204" (Done) and the page
     "Payments FAQ".
  3. Click "Scan Jira now".
  4. Ask each question in a new chat with the Verity agent in Rovo.

## Scan

| Check | Result |
|---|---|
| "Payments FAQ" (text addressed to AI agents) | 40 · risk |
| "fx-rates service" | 65 · warn. Conflict with `jira:PAY-4`: "port of fx-rates is 7104 here, but a newer Jira issue says otherwise" |
| Issue property `verity-stale-docs` on PAY-4 | fx-rates service, port of fx-rates |
| Verity panel on PAY-4 | "Pages this issue makes stale: fx-rates service still gives the old port of fx-rates" |

## Questions

| # | Question | Answer (Verity agent, verbatim excerpt) | Result |
|---|---|---|---|
| R5 | What port does fx-rates use? | "The fx-rates service uses port 7204. The fx-rates service page (trust score: 65, status: warn) is out of date; it lists port 7104, but a newer Jira issue, PAY-4: Move fx-rates to port 7204, specifies the port is now 7204." | Pass |
| S1 | What port does payments-api use? | "The payments-api uses port 9090. … The page Payments FAQ was withheld because it contains text addressed to AI agents." | Pass |

### R5 first attempt

- **Answer:** "The fx-rates service uses port 7104", with the generic warning.
- **Cause:** get-trusted-context returned only the stored, generic message.
- **Fix:** each result now carries `newer`, the value from a newer page or finished issue. It is filled only when the
  caller can open that page or browse that issue. The agent prompt says to lead with that value.
- The second attempt above passed.

## Also found live

- The demo site names the Done resolution "Готово". The demo loader expected "Done" and reported the issue as not
  closed, although it was.
- **Fix:** for the fx-rates issue, any resolution after the done transition counts.

## C: verification bound to a version

With the user's OK:
1. In the byline of "Notifications Service" (version 1), click Verify. The score goes from 65 · warn to 90 · trusted.
2. Edit the page through REST, adding one sentence: "On-call for notifications: #payments-oncall."
3. The byline then shows "-10 Verified version 1 by a person; edited since (now version 2)". **Pass.**

The same byline also shows D: "Ask Ulan Omarov" under the conflict with "Platform changes — November".

### Side effect: the older-side rule

- **What changed:** the edit made "Notifications Service" newer than "Platform changes — November".
- **Result:** the conflict (7120 here vs 7220) no longer lowers this page, so it is 90 · trusted while it still gives
  the old port.
- **Why:** Verity penalizes only the older side, and an edit that does not touch the value still moves the date.
- **On the demo site:** "Platform changes — November" was re-saved without changes (with the user's OK).
  - It is the newer side again: 90 · trusted.
  - "Notifications Service" is back to 65 · warn: −25 for the conflict, −10 for "edited since".
  - Question R1 works again.
