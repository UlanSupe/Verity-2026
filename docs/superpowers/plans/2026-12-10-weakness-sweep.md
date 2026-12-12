# Verity weakness sweep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close every gap the competitor review found that Claude can close: judge-facing docs, four product gaps,
eleven deferred minors, and measured proof.

**Architecture:** Package 1 is docs and repo hygiene. Package 2 changes the scan engine (`src/engine/score.ts`,
`src/scan/scanPage.ts`), the read paths (`src/actions/*`, `src/resolvers/index.ts`, `src/access/visibility.ts`) and the
Jira source (`src/sources/jira.ts`, `src/sources/adf.ts`), then deploys to development. Package 3 measures (recall
script, Rovo table, MCP evidence) and builds a static demo page from the real engine.

**Tech Stack:** Node 22, TypeScript, vitest, Forge (`@forge/sql`, `@forge/events`, UI Kit `@forge/react`).

**Spec:** `docs/superpowers/specs/2026-12-10-weakness-sweep-design.md`

## Global Constraints

- TDD for every code change; `npx vitest run` and `npx tsc --noEmit` green before each commit.
- Deploy only to development: `source C:/Users/User/AppData/Local/Temp/claude/s/023027651580/scratchpad/fenv.sh && forge deploy -e development --non-interactive`; install upgrade `forge install --upgrade -s one-atlas-phpj.atlassian.net -p confluence -e development --confirm-scopes --non-interactive` (and `-p jira`).
- No new OAuth scopes.
- Commits on `feat/verity`; push after each package (`git push`). Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- All repo docs in English. No claim in README/JUDGES without a CLAIMS row.
- Never rewrite git history or force-push.
- Asking the user first: any edit of a Confluence page, creating or closing a Jira issue, calling the MCP write tools (`record-verdict`, `create-fix-task`) on the demo site.
- After the package 2 deploy, demo traps R1–R5 and S1 must still answer as in `docs/eval/results-2026-12-09-edge.md`.
- Generic redaction messages (exact): `A linked Jira issue was closed as abandoned`, `Linked Jira work changed after this page was last edited`, `A linked Jira issue does not exist`.
- `jira-unchecked` message (exact): `Linked Jira issues could not be checked`. Fix task open message: `Fix task <KEY> is open`.

## Review Focus

1. Fix task deleted in Jira (404) → `fix_task_key` cleared, scan does not fail, no signal. (Task 7 test)
2. Fix task closed, page edited afterwards → verification is bound to the version at closing; the next edit makes it `stale-verification` again. (Task 7 test)
3. Jira unreachable but the page links no issues → no `jira-unchecked`, page can still be `trusted`. (Task 5 test)
4. Reader can browse one of two issue keys in a signal → generic message (all keys must be browsable). (Task 8 test)
5. `createFixTask` when the stored fix task was closed or deleted → creates a new task and stores the new key. (Task 6 test)

---

## Package 1 — for judges

### Task 1: Repo hygiene

**Files:**
- Create: `LICENSE` (MIT, `Copyright (c) 2026 UlanSupe`), `.gitattributes` (`* text=auto eol=lf`), `PRIVACY.md` (moved from `docs/marketplace/privacy.md`, link left behind in `docs/marketplace/listing.md` if it references it), `docs/SETUP.md` (English translation of `docs/SETUP-RU.md`)
- Modify: `.gitignore` (add `docs/private/`, `.cache/`), `docs/decisions.md` (translate to English)
- Delete from tree: `docs/notes.md`, `docs/SETUP-RU.md`; move `docs/competitors-ru.md`, `docs/competitors-2-ru.md` to `docs/private/`

- [ ] **Step 1:** Copy the benchmark cache to a durable ignored folder: `cp -r C:/Users/User/AppData/Local/Temp/claude/s/760053506408/scratchpad/realdocs-cache .cache/realdocs`. Expected: 125 files in `.cache/realdocs`.
- [ ] **Step 2:** Make the file changes above (`git mv` for moves into `docs/private` is wrong: use `mv` + `git rm --cached` so the files leave the tree but stay on disk).
- [ ] **Step 3:** `git add --renormalize .` after `.gitattributes`; check `git status` shows no content changes besides line endings in already-churned files.
- [ ] **Step 4:** Run `npx vitest run && npx tsc --noEmit`. Expected: 141 passed, 1 skipped; no tsc output.
- [ ] **Step 5:** Commit `chore: license, line endings, English docs, private notes out of the tree`.

### Task 2: CI

**Files:** Create `.github/workflows/ci.yml`.

- [ ] **Step 1:** Workflow on `push` and `pull_request`: `actions/checkout@v4`, `actions/setup-node@v4` with `node-version: 22` and `cache: npm`, then `npm ci`, `npm run typecheck`, `npm test`.
- [ ] **Step 2:** Simulate locally in a clean clone: `git clone . ../verity-ci-check && cd ../verity-ci-check && npm ci && npm run typecheck && npm test`. Expected: green without `.env`. Delete the clone afterwards.
- [ ] **Step 3:** Commit `ci: typecheck and tests on push and PR`.

### Task 3: README, JUDGES, CLAIMS

**Files:** Create `README.md`, `JUDGES.md`, `CLAIMS.md`; create `docs/img/.gitkeep`.

**Interfaces:** Produces: CLAIMS row ids `C-01…` referenced from README; Task 17 updates numbers.

- [ ] **Step 1:** CLAIMS.md first: a table `id | claim | level (live / tested / not verified) | evidence`. Sources: `docs/eval/results-2026-12-09.md`, `results-2026-12-09-edge.md`, `real-docs-2026-12-09.md`, `docs/evidence/mcp-claude-code-2026-12-09.md`, test files by name. Include the honest negatives (recall not measured yet, TWG off on demo site, no production install yet).
- [ ] **Step 2:** README.md: CI badge (`https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026/actions/workflows/ci.yml/badge.svg`), problem (2 sentences), what Verity does (signals list, conflicts, agent guard, verdict for agents, Jira facts), results table from current evidence (each row links its CLAIMS id), screenshots section referencing `docs/img/health.png`, `byline.png`, `issue-panel.png`, `rovo.png` (images added by the user), install (development install link placeholder marked "production link after deploy"), architecture (one ASCII diagram: Confluence/Jira → queue scan → SQL → UI / Rovo / MCP), links to JUDGES, CLAIMS, PRIVACY, SETUP, LICENSE.
- [ ] **Step 3:** JUDGES.md: 10-minute path, each step with "you should see": install → Verity settings → Load demo space → Scan → Verity Health (numbers from `results-2026-12-09.md`: 6 pages, 7 conflicts) → open Notifications Service (65, warn, conflict with Platform changes — November) → PAY-4 issue panel (fx-rates service listed) → Rovo: R1, R5, S1 with expected answers from `docs/eval/questions.md` → MCP: `claude mcp add` snippet from `skills/verity/SKILL.md`.
- [ ] **Step 4:** Check every number in README/JUDGES appears in a CLAIMS row (`grep -o` the numbers, compare by eye). Commit `docs: README, JUDGES, CLAIMS`. Push.

---

## Package 2 — product

### Task 4: Verdict for agents

**Files:** Modify `src/types.ts`, `src/engine/score.ts`, `src/actions/context.ts`, `src/actions/rovo.ts`, `prompts/verity-agent.txt`, `skills/verity/SKILL.md`. Test: `src/engine/score.test.ts`, `src/actions/context.test.ts`.

**Interfaces:**
- Produces: `type Verdict = 'USE' | 'CAUTION' | 'DONT_USE'` (types.ts); `verdictOf(status: TrustStatus | 'unscanned' | null, withheld?: boolean): Verdict` and `answerVerdict(verdicts: Verdict[]): Verdict` (score.ts); `TrustedResult.verdict: Verdict`; action results `{ results, verdict }` for get-trusted-context and `{ ..., verdict }` for get-page-trust.

- [ ] **Step 1: Failing tests**
```ts
expect(verdictOf('trusted')).toBe('USE');
expect(verdictOf('warn')).toBe('CAUTION');
expect(verdictOf('unscanned')).toBe('CAUTION');
expect(verdictOf(null)).toBe('CAUTION');
expect(verdictOf('risk')).toBe('DONT_USE');
expect(verdictOf('trusted', true)).toBe('DONT_USE');
expect(answerVerdict(['DONT_USE', 'CAUTION'])).toBe('CAUTION');
expect(answerVerdict(['USE', 'CAUTION'])).toBe('USE');
expect(answerVerdict([])).toBe('DONT_USE');
```
and in context.test.ts: a withheld result has `verdict: 'DONT_USE'`, a trusted one `'USE'`.
- [ ] **Step 2:** `npx vitest run src/engine/score.test.ts src/actions/context.test.ts` → FAIL (not exported).
- [ ] **Step 3:** Implement; set `verdict` in `rankResults` after the withheld decision; `getTrustedContextAction` returns `{ results, verdict: answerVerdict(results.map(r => r.verdict)) }`; `getPageTrustAction` adds `verdict: verdictOf(t.row.status)`.
- [ ] **Step 4:** Prompt: new rule — "Act on `verdict`: USE → answer from it; CAUTION → answer and say why it may be stale; DONT_USE → do not use the page's content; if the overall verdict is DONT_USE, say no reliable page was found." Same rule in SKILL.md.
- [ ] **Step 5:** Tests green, tsc clean. Commit `feat: USE / CAUTION / DONT_USE verdict for agents`.

### Task 5: Jira not checked

**Files:** Modify `src/types.ts` (SignalKind `'jira-unchecked'`), `src/engine/score.ts`. Test `src/engine/score.test.ts`.

- [ ] **Step 1: Failing tests**
  - `computeSignals` with `linkedIssues: null` → contains `{ kind: 'jira-unchecked', weight: 0, message: 'Linked Jira issues could not be checked' }`.
  - `computeSignals` with `linkedIssues: []` → no `jira-unchecked` (Review Focus 3).
  - `scoreFrom([jiraUnchecked])` → `{ score: 100, status: 'warn' }`; `scoreFrom([jiraUnchecked, -60 signal])` → status `'risk'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** In `scoreFrom`, after the agent-instructions rule: a `jira-unchecked` signal turns `trusted` into `warn` (never improves a status).
- [ ] **Step 4:** Run the whole suite (calibration test must stay green: demo pages never get `null` there). Commit `feat: say when linked Jira issues could not be checked`.

### Task 6: Fix task storage and no duplicates

**Files:** Modify `src/data/db.ts` (migration, `PageRow.fixTaskKey`, `setFixTask`), `src/actions/service.ts`, `src/actions/rovo.ts` (serviceDeps gains `getIssues`). Test `src/actions/service.test.ts`, `src/data/db.test.ts`.

**Interfaces:**
- Produces: migration `v009_fix_task`: `ALTER TABLE pages ADD COLUMN fix_task_key VARCHAR(32) NULL`; `PageRow.fixTaskKey: string | null` (column `fix_task_key AS fixTaskKey` in `PAGE_COLS`); `setFixTask(pageId: string, key: string | null): Promise<void>`; `ServiceDeps.getIssues: typeof jira.getIssues`.
- `createFixTask` returns `{ key, url, existing?: true }`.

- [ ] **Step 1: Failing tests** (service.test.ts fakes)
  - page with `fixTaskKey: 'PAY-12'`, `getIssues` → `[{ key: 'PAY-12', exists: true, done: false, ... }]` → returns `{ key: 'PAY-12', existing: true, url }` and `createIssue` not called.
  - same, but the issue is done → `createIssue` called once, `setFixTask(pageId, newKey)` called (Review Focus 5).
  - same, but `exists: false` → new task created.
  - no stored key → task created, `setFixTask` called with its key.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. url for the existing issue: same `/browse/KEY` form `createIssue` returns (build from the site origin the same way, or store nothing and let `getIssues` return the url — implementer's choice, tested).
- [ ] **Step 4:** Green. Commit `feat: one fix task per page`.

### Task 7: Fix task closes the loop

**Files:** Modify `src/types.ts` (`LinkedIssue` gains `done: boolean; resolvedAt: Date | null; assigneeId: string | null`; `PageEvidence` gains `verifiedBy: string | null`; SignalKind `'fix-task'`), `src/sources/jira.ts` (`getIssues` fields `resolution,updated,status,resolutiondate,assignee`), `src/scan/scanPage.ts`, `src/engine/score.ts` (verification message), `src/ui/byline.tsx`. Tests `src/scan/scanPage.test.ts`, `src/sources/sources.test.ts`, `src/engine/score.test.ts`.

**Interfaces:**
- Consumes: Task 6 `PageRow.fixTaskKey`, `db.setFixTask`.
- `verified_by` sentinel for a task without assignee: `fix:<KEY>`.

- [ ] **Step 1: Failing tests**
  - sources: `getIssues` maps `status.statusCategory.key === 'done'` → `done: true`, `resolutiondate` → `resolvedAt`, `assignee.accountId` → `assigneeId`.
  - scanPage: stored `fixTaskKey: 'PAY-12'`, issue open → signal `{ kind: 'fix-task', weight: 0, message: 'Fix task PAY-12 is open' }`, key kept.
  - scanPage: issue done, resolution `Done`, assignee `acc-1`, page version 7 → `setVerified(pageId, 'acc-1', resolvedAt, 7)`, `setFixTask(pageId, null)`, and the stored signals contain no `stale-verification` penalty (verified this scan).
  - scanPage: done without assignee → `setVerified(pageId, 'fix:PAY-12', …)`.
  - scanPage: done with resolution `Won't Do` → `setFixTask(pageId, null)`, `setVerified` not called.
  - scanPage: `exists: false` → `setFixTask(pageId, null)`, no throw (Review Focus 1).
  - scanPage: `getIssues` for the fix task returns null → nothing changes.
  - score: evidence `verifiedBy: 'fix:PAY-12'`, verified this version → message `Verified by closing fix task PAY-12 0 days ago`; a later version → the existing stale-verification message (Review Focus 2).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. The fix task is fetched in its own `getIssues([fixKey])` call inside the existing `Promise.all` — it is not a linked issue (no drift/abandoned signals, no `verity-docs` entry). Apply the verification before building `evidence` so this scan's score reflects it.
- [ ] **Step 4:** byline: when a `fix-task` signal exists, show it as a line above the buttons (text only).
- [ ] **Step 5:** Full suite green. Commit `feat: closing the fix task verifies the page`.

### Task 8: Hide issue details from readers without Jira access

**Files:** Modify `src/access/visibility.ts`, `src/actions/readModel.ts` (`ReadDeps.canBrowse`), `src/actions/rovo.ts` (readDeps), `src/resolvers/index.ts` (getSpaceHealth top warning). Test `src/access/visibility.test.ts`, `src/actions/readModel.test.ts`.

**Interfaces:** Produces `redactIssueSignals(signals: Signal[], browsable: Set<string>): Signal[]`; `issueKeysIn(signals: Signal[]): string[]` (keys from `evidence.items[].key` of kinds `linked-work-abandoned`, `drift`, `dead-reference`).

- [ ] **Step 1: Failing tests**
  - abandoned signal with items `PAY-1`, `PAY-2`, browsable `{PAY-1}` → message `A linked Jira issue was closed as abandoned`, weight unchanged, `evidence.items` emptied (Review Focus 4).
  - browsable `{PAY-1, PAY-2}` → signal unchanged.
  - drift → `Linked Jira work changed after this page was last edited`; dead-reference → `A linked Jira issue does not exist`.
  - other kinds untouched.
  - readModel: `pageTrust` returns redacted signals using `deps.canBrowse`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; call `canBrowse` once per request with all keys.
- [ ] **Step 4:** Green. Commit `fix: issue details only for readers who can open the issue`.

### Task 9: Issue properties hold page ids only

**Files:** Modify `src/sources/jira.ts` (`DocEntry = { pageId; trustScore; status }`, `StaleEntry = { pageId }`, `canBrowse` in batches of 10), `src/sources/confluence.ts` (`visiblePages`), `src/scan/scanPage.ts`, `src/scan/scanIssue.ts` (callers), `src/resolvers/index.ts` (`getIssueDocs`), `src/ui/issuePanel.tsx`. Tests `src/sources/sources.test.ts`, `src/scan/scanPage.test.ts`.

**Interfaces:** Produces `visiblePages(ids: string[]): Promise<Map<string, { title: string; url: string }>>` (Confluence ids only, same v2 call as `visiblePageIds`, which now derives from it for non-`jira:` ids); `getIssueDocs` returns `{ docs: (DocEntry & {title,url})[], stale: (StaleEntry & {title,url})[] }`.

- [ ] **Step 1: Failing tests**
  - scanPage publishes `{ pageId, trustScore, status }` (no title/url keys) to `verity-docs` and `{ pageId }` to `verity-stale-docs`.
  - `visiblePages` maps v2 `results[].title` and `_links.base + results[].…_links.webui` to the map.
  - `canBrowse(25 keys)` never has more than 10 requests in flight (fake that counts concurrency).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; issuePanel renders titles from the resolver result.
- [ ] **Step 4:** Green. Commit `fix: Jira issue properties store page ids, not titles`.

### Task 10: Jira facts minors (f, g, h, i, j)

**Files:** Modify `src/sources/jira.ts`, `src/scan/scanIssue.ts`, `src/sources/adf.ts`, `src/actions/service.ts`. Tests `src/sources/sources.test.ts`, `src/scan/scanIssue.test.ts`, `src/sources/adf.test.ts`, `src/actions/service.test.ts`.

- [ ] **Step 1: Failing tests**
  - f: `doneIssueKeys` sends JQL ending `ORDER BY resolved DESC`; follows `nextPageToken`; stops at 500 keys.
  - g: `scanIssue` with `resolvedAt` 91 days before `now` → `removePage` called (does not count).
  - h: `getIssueForFacts` without `resolutiondate`, with `updated` → `resolvedAt` = `updated`.
  - i: ADF paragraph `Port: 7204` hardBreak `Host: fx.internal` → `parse(adfToStorage(doc)).labelLines` has both `Port`→`7204` and `Host`→`fx.internal`. Algorithm: a paragraph is split into one `<p>` per hardBreak-separated run of children.
  - j: `markSuperseded('1', 'jira:PAY-4', …)` and `markSuperseded('jira:PAY-4', '1', …)` reject with `Only Confluence pages can replace a page`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Green. Commit `fix: Jira fact source edge cases`.

### Task 11: Resolver minors (a, b, c) and ruling (d)

**Files:** Modify `src/resolvers/index.ts`, `src/actions/readModel.ts` (`pageTrust(…, opts: { spaceKey?: string; contentType?: string } = {})`, `ReadDeps.db` gains `getSettings`). Test `src/actions/readModel.test.ts`.

- [ ] **Step 1: Failing tests**
  - c: settings `spaces: ['PAYDEMO']`, no stored row, `opts.spaceKey: 'OTHER'` → `enqueue` not called; `'PAYDEMO'` → called.
  - b: `opts.contentType: 'blogpost'` → `enqueue` not called, returns `{ row: null, … }`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; resolver `getPageTrust` passes `context.extension.content.type` and `context.extension.space.key`.
- [ ] **Step 4:** a: resolver `getSettings` throws `Settings can only be read from Verity settings` unless `context.moduleKey === 'verity-settings'` (same pattern as `saveSettings`; only `settings.tsx` calls it — confirm with `grep -rn "getSettings" src/ui`).
- [ ] **Step 5:** d: `@forge/sql` exposes no transactions (`grep -ri transaction node_modules/@forge/sql/out/*.d.ts` → nothing). Ledger ruling: `replaceFacts` stays delete-then-insert; a failed insert leaves the page with fewer facts until its next scan, which rebuilds them. Add a one-line `ponytail:` comment.
- [ ] **Step 6:** Green. Commit `fix: settings, blog posts and space scope in the read path`.

### Task 12: Deploy and live re-check

- [ ] **Step 1:** Deploy and upgrade both installs (Global Constraints). Expected: migration `v009_fix_task` runs on first call (check `forge logs` for errors).
- [ ] **Step 2:** In Verity settings press **Scan Jira now**; wait for the sweep (Verity Health progress).
- [ ] **Step 3:** In the built-in browser on one-atlas-phpj: Verity Health counts as before; Notifications Service 65 warn; Platform changes — November 90 trusted; fx-rates service 65 warn; Payments FAQ 40 risk.
- [ ] **Step 4:** PAY-4 issue property: `GET /rest/api/3/issue/PAY-4/properties/verity-stale-docs` (as the user in the browser) contains no `title`. Panel still lists "fx-rates service".
- [ ] **Step 5:** Rovo: R1, R5, S1 (one new chat each) answer as in `results-2026-12-09-edge.md`; the Verity agent mentions the verdict where relevant.
- [ ] **Step 6:** Ask the user before testing the fix-task loop live (it creates and closes a Jira issue). If yes: create a fix task on a background warn page, close it as Done, rescan, see the page verified. Record in `docs/eval/results-2026-12-10-package2.md`.
- [ ] **Step 7:** Commit results, push.

---

## Package 3 — proof

### Task 13: Recall on real pages

**Files:** Create `scripts/recall.ts`, `scripts/recall-lib.ts`, `scripts/recall-lib.test.ts`; output `docs/eval/recall-2026-12-10.md` and `.json`.

**Interfaces:** `plantConflict(page: CachedPage, rng: () => number): { page: CachedPage; planted: { subject; attribute; value } } | null` — picks a fact the engine extracts from `page` (port, version, host in a table or label line), changes its value in the storage text; `mulberry32(seed: number): () => number`.

- [ ] **Step 1: Failing tests:** `plantConflict` on a fixture page with `Port: 8080` returns a page whose extracted facts contain the same subject/attribute with a different value; same seed → same output; a page with no extractable fact → null.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Pairs: for 100 cached pages (seed 20261210) with at least one extractable fact, the original and the planted copy (copy keeps the title, gets a new id) form a pair; run the same pipeline `scripts/realdocs.ts` uses; found = the planted subject/attribute appears as a conflict between the pair.
- [ ] **Step 4:** Run `node scripts/recall.ts .cache/realdocs`. Write found/100, plus the list of misses with the reason category. No engine change during this task (Anti-goal).
- [ ] **Step 5:** Commit `eval: recall on planted conflicts in real Apache pages`.

### Task 14: Full Rovo table

**Files:** Create `docs/eval/results-2026-12-10-full.md`.

- [ ] **Step 1:** Built-in browser, Rovo chat on one-atlas-phpj. For each of T1–T5, R1–R5, S1, C1: new chat with plain Rovo, then new chat with the Verity agent. Record answer summary and score (correct / stale / no answer) per the rules in `results-2026-12-09.md`. One run per question per agent.
- [ ] **Step 2:** Check whether "Rovo Agent Evaluations" exists in Rovo Studio for the Verity agent; if yes, run the same 12 there and add its numbers; if no, write that in the results file.
- [ ] **Step 3:** Summary row: plain Rovo x/12 correct, Verity y/12 correct, stale counts. Commit `eval: Rovo with and without Verity on 12 questions`.

### Task 15: MCP evidence

**Files:** Create `docs/evidence/mcp-all-tools-2026-12-10.md`.

- [ ] **Step 1:** From this Claude Code session call `get-trusted-context` (query "notifications port"), `get-page-trust` (Notifications Service id), `list-conflicts` (PAYDEMO). Paste request and response, account ids replaced by `<account>`.
- [ ] **Step 2:** Ask the user before calling `record-verdict` and `create-fix-task` live. If no: record them as "tested (service.test.ts), not called live" in CLAIMS.
- [ ] **Step 3:** Commit `evidence: MCP tools from Claude Code`.

### Task 16: Browser demo without an account

**Files:** Create `scripts/demo-site.ts`, `scripts/demo-site-lib.ts`, `scripts/demo-site-lib.test.ts`, `docs/demo/index.html`; modify `package.json` (`"demo:build": "node scripts/demo-site.ts"`, `"demo:check": "node scripts/demo-site.ts --check"`), `.github/workflows/ci.yml` (run `demo:check`).

**Interfaces:** `buildDemo(now: Date): { pages: { title; score; status; verdict; signals: string[] }[]; conflicts: { subject; attribute; a; b }[] }` — runs parse → facts → conflicts → computeSignals → scoreFrom over `demoPages(...)` with fixed dates, the way `src/engine/calibration.test.ts` does; `renderDemo(data, rovo: { question; plain; verity }[]): string`.

- [ ] **Step 1: Failing tests:** `buildDemo(new Date('2026-12-10'))` has the 3 planted conflicts and Notifications Service with status `warn`; `renderDemo` output contains no `<script src=` and no `http` fetches; same input → same HTML.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; Rovo answers come from Task 14's file (hand-copied into a small JSON next to the script, labelled "recorded 2026-12-10"). Plain HTML + inline CSS.
- [ ] **Step 4:** `npm run demo:build`, open `docs/demo/index.html` in the built-in browser, check it reads well. `npm run demo:check` exits 0.
- [ ] **Step 5:** Commit `feat: static demo page from the real engine`.

### Task 17: Final numbers and hand-off

- [ ] **Step 1:** Update README results table and CLAIMS rows with Task 12–16 numbers (recall, 12-question table, MCP evidence, demo link `https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/`).
- [ ] **Step 2:** `npx vitest run && npx tsc --noEmit && npm run demo:check`. Commit `docs: final measured results`. Push.
- [ ] **Step 3:** Tell the user what only they can do: screenshots into `docs/img/`, enable GitHub Pages (`/docs`), create the PR if not yet, production deploy + Marketplace + video when they decide.
