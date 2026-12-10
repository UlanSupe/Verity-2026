# Verity — decisions made during implementation

Recorded while executing `docs/superpowers/plans/2026-12-06-verity.md` (format: `Ruling: what was decided — why — cost if wrong`). Later decisions live in the ledgers of the plans in `docs/superpowers/plans/` and in the commit history.

## Rulings


- Pre-flight: Ruling: drift counts only linked issues whose resolution is NOT an abandoned resolution — an abandoned issue is already the `linked-work-abandoned` signal; double-counting one issue would over-penalize — cost if wrong: drift missed for abandoned epics (already penalized −30).
- Pre-flight: Ruling: forge CLI not logged in (credentials are the user's). Build the skeleton by hand and run all offline TDD work (Tasks 2–12 code + unit tests); batch every deploy/tunnel/spike verification step until the user runs `forge login` + `forge register` — cost if wrong: spike findings (cross-product calls, TWG) may force rework in src/sources only.
- Task 1: partial — skeleton committed; Steps 4–5 (deploy, install, spikes) deferred: forge CLI needs Node >=24.22.1 and user login. Ruling: continue offline tasks — cost if wrong: src/sources rework after spikes.
- Task 3: Ruling: entity table = any table with a header row of >=2 columns (plan Step 3 said >=3, but the plan's own test uses a 2-col Service|Version table) — headerless 2-col tables stay key-value — cost if wrong: headed 2-col key|value tables read as entity tables (subject=key cell).
- Task 5: Ruling: conflict uniqueness via pair_hash CHAR(64) (sha256 of ordered tuple) instead of a 6-column UNIQUE key — utf8mb4 VARCHAR(255)x4 exceeds MySQL/TiDB index length — cost if wrong: none functional. Step 4 forge round-trip deferred (no forge login).
- Task 6: Ruling: getIssues does one GET /rest/api/3/issue/{key} per key (max 50) instead of JQL search — JQL 'key in (...)' fails entirely when any key does not exist, which would turn dead references into 'Jira unavailable' — cost if wrong: up to 50 requests per page scan.
- Task 6: Ruling: getPageGraph(pageId, cloudId) takes cloudId (plan signature had only pageId) — the page ARI needs it — cost if wrong: none.
- Task 6: Ruling: TWG result parsed by walking for key/accountId fields (ponytail-marked) until the spike confirms the customQuery result shape.
- Task 7: Ruling: scanPage enqueues only pages whose conflict set with this page changed (symmetric difference before/after) — enqueueing every conflicting page would ping-pong forever between two conflicting pages — cost if wrong: a conflicting page's score lags until its own next event/daily sweep.
- Task 7: Ruling: cloudId travels in each queue event body (pushed by the trigger) instead of being read from the consumer context — consumer context shape is not confirmed offline — cost if wrong: none.
- Task 7: Ruling: scan progress counters live in kv rows updated with SQL arithmetic (atomic across parallel consumers). Step 4 deploy/forge logs verification deferred (no forge login).
- Task 8: Ruling: unavailable-owner fix task says 'owner is not available … please triage' instead of mentioning the last active editor — the last editor is not stored in PageRow and an ADF mention needs a verified accountId — cost if wrong: task lands unassigned without a named person.
- Task 8: Ruling: redactConflicts takes optional perspectivePageId so the page panel always shows its own side as 'mine'.
- Task 9: Ruling: app.rovo block filled from the manifest reference (tag 'verity', description <=100, keywords 31 chars) — required for rovo:mcp from 2027-01-05.
- Task 9: Ruling: replacement pages are only named to agents if the caller can open them (visiblePageIds), matching spec §11.1 — cost if wrong: none.
- Task 9: Ruling: accountIdOf reads context.accountId ?? context.principal.accountId and throws otherwise — exact context field unverified offline; covered by a test that inputs are never trusted. Step 4 (Rovo chat + Claude MCP check) deferred (no forge login).
- Task 10: Ruling: opening the badge on a not-yet-scanned page enqueues its scan (judges see results without waiting for the sweep) — cost if wrong: extra scans for viewed pages only.
- Task 10: Ruling: badgeTitle/LOZENGE live in src/ui/format.ts (pure, tested) so resolvers and later UI share them. Step 4 on-site check deferred (no forge login).
- Task 11: Ruling: saveSettings checks context.moduleKey === 'verity-settings' — all UI modules share one resolver, so without it any page viewer could change settings via the bridge — cost if wrong: if Forge reports moduleKey differently, saving fails closed (visible in the deploy check).
- Task 11: Ruling: settings validation (project keys /^[A-Z][A-Z0-9]{1,9}$/, positive integer day counts) done server-side in the resolver. Step 4 on-site check deferred (no forge login).
- Task 12: Ruling: drift and owner-gone are not seeded — Confluence page dates cannot be backdated and deactivating a user is not scriptable; documented in scripts/README.md — cost if wrong: demo shows 4 of 7 signal kinds from the seed; drift/owner-gone need a real or hand-prepared space.
- Task 12: Ruling: page content moved to scripts/demoPages.ts (pure) and an offline calibration test (src/engine/calibration.test.ts) runs the engine over the whole demo space: exactly 3 planted conflicts, 0 on 20 background pages. Step 2 (run seeder on site) and Step 3 (hand-built second space) deferred: need the user's API token/site.
- Task 12: Ruling: issues are Tasks named 'Epic: …' (simplified kanban template has no Epic type guaranteed); Won't Do falls back to a manual instruction if the workflow has no resolution screen.
- Task 13: Ruling: replaced read:confluence-content.all with read:confluence-content.permission (needed by the permission-check API; v2 reads use read:page/read:space) — final scope list must be confirmed with 'forge lint' after login — cost if wrong: a 401 on one endpoint, caught at deploy.
- Task 13: Ruling: Steps 3 (production deploy, listing creation, submission) deferred — needs forge login, and publishing/submitting to Marketplace is an outward-facing action that needs the user's explicit go-ahead.

## Deferred minors (since fixed or ruled on in the 2026-12-10 weakness sweep)


- getSettings exposes space keys to any UI module
- byline on blog posts keeps re-enqueueing (blog posts are never scanned)
- getPageTrust enqueue ignores the space scope setting
- replaceFacts runs without a transaction
- Jira resolution/dates shown in signals to users without Jira access

## Decisions made while deploying to the first site (2026-12-08)

- Ruling: deleted or trashed pages are forgotten by the daily sweep, not by triggers — the trashed/deleted triggers need `write:confluence-content` (permission to write pages) — cost if wrong: a deleted page stays visible in Verity for up to a day.
- Ruling: the install trigger enqueues one "sweep" job — install functions cannot have a 900 s timeout, queue consumers can — cost: none.
- Ruling: all data lives in the Confluence installation. Forge SQL is separate per installation (Jira/Confluence), so the Jira on-issue-change trigger was removed: linked issues are refreshed by rescanning a page when it is opened and its score is older than 10 minutes, plus the daily sweep — cost: a Jira status change shows in Verity the next time the page is opened.
- Ruling: the Jira panel reads the issue property `verity-docs` written by the Confluence installation (scope `write:jira-work` was already granted) — v1 page property writes were removed (410) and v2 needs `write:page:confluence` — cost: two simultaneous scans of one issue can drop one entry until the next scan.
- Ruling: editing one side of a conflict rescans the other side — which side is older (and penalized) may have changed — cost: one extra scan per edit.
- Ruling: Russian Jira resolution names ("Дубликат", "Отклонено", …) count as abandoned work — the demo site runs in Russian.
