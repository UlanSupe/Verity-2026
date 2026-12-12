# Verity — demo video script (about 3 minutes)

Record on the demo site (space PAYDEMO, project PAY) in a clean browser profile, 1080p, browser zoom 110%.
Narration is in quotes. Every number on screen is in [CLAIMS.md](../CLAIMS.md).

| Time | Screen | Narration |
|---|---|---|
| 0:00–0:15 | Rovo chat, plain Rovo: "What port does fx-rates use?" → answers the old 7104 | "This is the problem: the agent quotes a page that was right once. Jira already says the port moved." |
| 0:15–0:35 | Open the fx-rates page: Verity badge in the byline, panel open: risk, "a newer Jira issue says otherwise", PAY-4 | "Verity scores every page from Jira and from the other pages. This one is contradicted by PAY-4, which is Done." |
| 0:35–0:55 | Verity Health for the space: space trust, pages to fix first, open conflicts; a conflict row with **Ask** and the owner | "Verity Health shows where docs drift, and who to ask. Everything is filtered by the viewer's own permissions." |
| 0:55–1:10 | Jira: PAY-4 issue panel "Pages this issue makes stale"; issue search `verityStaleDocs > 0` | "From the Jira side: finished work that left a page stale, and a JQL field to find all of them." |
| 1:10–1:40 | Page panel → **Create Jira task**; the panel shows "Problem found → Fix task PAY-… open → Done in Jira verifies this page". Fix the port, close the task as Done, reload: verified, score up | "The fix loop closes itself: fix the page, close the task, and Verity verifies that exact version." |
| 1:40–1:55 | Edit the page again (any small change), reload: verification note "edited since", score drops; MCP `get-trusted-context` shows the receipt going from `verified` to `inferred` | "Verification is bound to the version. An edit after the close does not inherit it, and the agent's receipt says so." |
| 1:55–2:20 | Rovo chat with the **Verity agent**, same question → 7204, cites PAY-4, warns about the old page | "With Verity, Rovo answers 7204 and says why. On 12 questions: 8 of 12 without Verity, 12 of 12 with it." |
| 2:20–2:45 | Claude Code terminal: `get-trusted-context` over Atlassian MCP → 7204 with source and trust | "The same trust layer works in any MCP client: five tools, two of them write, tested live." |
| 2:45–3:00 | Demo page "How it connects" and the proof block | "Zero false conflicts on 5,933 real Apache pages. No egress, no LLM calls, runs on Atlassian. Verity." |

If asked about limits, one calm line is enough: "Verity compares only what it can read for sure, the newer edit
wins a conflict, and finished Jira work counts for 90 days. Those bounds are why there are zero false conflicts."

Before recording: run "Load demo data" in Verity settings, open the Rovo chats in new windows, and have the
fx-rates page at its stale version (7104).
