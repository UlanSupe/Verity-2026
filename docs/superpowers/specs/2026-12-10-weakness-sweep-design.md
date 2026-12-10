# Verity: weakness sweep before submission — design

Date: 2026-12-10. Submission deadline: 2026-12-22 12:00 PT.
Inputs: `docs/competitors-ru.md`, `docs/competitors-2-ru.md` (competitor analysis), branch `feat/verity`,
PR to `main` on https://github.com/UlanSupe/Verity-2026.

## Intent

Judges compare Verity with ~600 Codegeist repositories. We found 17 places where a strong competitor has something
Verity lacks, or where Verity looks unfinished. The user wants every one of them that Claude can close, closed, so
that no judging criterion (Implementation, Design, Impact, Innovation, Presentation) has an obvious hole.

## Goals

Three packages, in this order (user's choice: all three, 1 → 2 → 3).

### Package 1 — for judges (first impression)

1. **README.md** (English) at the repo root: the problem in two sentences, what Verity does, a 60-second tour,
   the measured results table (from package 3), install, architecture sketch, links to JUDGES/CLAIMS/PRIVACY.
   CI badge. Screenshots (see "Needs the user").
2. **JUDGES.md**: a 10-minute path on a fresh site: install → Load demo space → Scan → Verity Health (expected
   numbers) → open the stale page (expected score and signals) → Rovo questions R1, R5, S1 with expected answers →
   MCP call. Every step states what the judge should see.
3. **CLAIMS.md**: every claim the README makes, each with a level: *live* (checked on the demo site; date and
   evidence file), *tested* (unit/calibration test name), *not verified*. Nothing in the README without a row here.
4. **LICENSE**: MIT (Claude's call: the most common choice for hackathon entries, no obligations on judges).
5. **CI**: `.github/workflows/ci.yml` running `npm ci`, `npm run typecheck`, `npm test` on push and PR. Badge in README.
6. **Docs cleanup**:
   - `docs/competitors-ru.md` and `docs/competitors-2-ru.md` move to a git-ignored `docs/private/`
     (kept on disk, removed from the tree). Git history is not rewritten (see Anti-goals).
   - `docs/notes.md` (stale "PENDING forge login") is deleted; what is still true goes into README/CLAIMS.
   - `docs/SETUP-RU.md` → `docs/SETUP.md` in English; `docs/decisions.md` translated to English.
   - `docs/marketplace/privacy.md` becomes the source of root `PRIVACY.md` (link or move; builder's call).
   - `.gitattributes` with `* text=auto eol=lf` to stop CRLF/LF churn (deferred minor l).

### Package 2 — product gaps

7. **Fix task closes the loop** (like Receipts).
   - New nullable column `pages.fix_task_key` (migration `v009_fix_task`).
   - `createFixTask`: if the page has a fix task that is still open, return that issue instead of creating a new one
     (no duplicates). Otherwise create it and store its key.
   - `scanPage` fetches the fix task together with the linked issues (same `getIssues` call).
     - Open: info signal `fix-task` (weight 0), message `Fix task PAY-12 is open`.
     - Done with a non-abandoned resolution: the page counts as verified at its current version
       (`verified_at` = scan time, `verified_version` = current version), and `fix_task_key` is cleared.
       Claude's call: closing the task is a person's statement that the page was reviewed; the version binding from
       feature C keeps that honest — any later edit makes it stale again.
     - Abandoned (Won't Do etc.) or deleted: `fix_task_key` is cleared, nothing else changes.
   - The byline and the Rovo `get-page-trust` result show the fix task key and its state.
8. **Verdict for agents**: `get-trusted-context` and `get-page-trust` results gain
   `verdict: 'USE' | 'CAUTION' | 'DONT_USE'` (trusted → USE, warn → CAUTION, risk or withheld → DONT_USE).
   The agent prompt (`prompts/verity-agent.txt`) and `skills/verity/SKILL.md` tell agents to act on it.
9. **Jira not checked is said out loud** (idea E, like 9081-ux/shipcheck): when a page links Jira issues and
   `getIssues` returns null, add signal `jira-unchecked` (weight 0, message `Linked Jira issues could not be checked`)
   and cap the status at `warn` (a page is never `trusted` on unchecked evidence).
10. **Deferred minors**, each fixed with a test, or ruled out with a written reason:
    - a. `getSettings` exposes space keys to every UI module → only the settings module (admin) gets them.
    - b. Byline on blog posts re-enqueues forever → do not enqueue content that is not a page.
    - c. `getPageTrust` enqueue ignores the space scope setting → respect it.
    - d. `replaceFacts` runs without a transaction → use a transaction if `@forge/sql` supports one; otherwise
      ruling with the cost.
    - e. Jira resolutions and dates appear in signals shown to users who cannot open the issue → hide issue details
      in signals unless `jira.canBrowse` allows the key (show "a linked issue" instead).
    - f. Done-issue search: 200 cap, no order → `ORDER BY resolved DESC`, paginate up to 500.
    - g. Stored Jira issues kept after the 90-day window → `scanIssue` removes an issue resolved more than 90 days ago.
    - h. Issue without a resolution date uses `now()` and rescans its pages every sweep → fall back to `updated`.
    - i. ADF `hardBreak` renders as nothing → render `<br/>`.
    - j. `markSuperseded` accepts a `jira:` id → reject.
    - k. `verity-docs` / `verity-stale-docs` issue properties store page titles readable by anyone who sees the issue →
      store page ids only; the Jira panel resolves titles and urls through `visiblePageIds` at read time.
    - m. `canBrowse` has no concurrency cap → batches of 10.
    - (l is in package 1.)

### Package 3 — proof

11. **Full Rovo table**: 12 questions from `docs/eval/questions.md` (T1–T5, R1–R5, S1, C1), each asked to plain Rovo
    and to the Verity agent, one new chat per question, on the demo site through the built-in browser. Scoring as in
    `results-2026-12-09.md` (correct / stale / no answer). Result file `docs/eval/results-<date>-full.md`; the
    summary row goes into README. Numbers are whatever comes out — no re-running a question until it passes.
    If "Rovo Agent Evaluations" is available on the site, use it as well; if not, say so in CLAIMS.
12. **Recall on real pages** (answers "0 false conflicts but recall unknown"): take N pairs of real Apache pages from
    the cached benchmark, plant one contradicting fact per pair by editing a copy of one page's text (a value the
    engine already extracts, e.g. a port or version in a table or key-value line), run the engine, count how many
    planted conflicts are found. Script next to `scripts/realdocs.ts`, results in `docs/eval/`. Claude's call:
    N = 100 pairs, seeded RNG so the run repeats.
13. **MCP evidence**: call all five MCP tools from Claude Code against the demo site, record request/response
    (redacted of account ids) in `docs/evidence/mcp-all-tools-<date>.md`.
14. **Browser demo without an account**: a static `docs/demo/index.html` generated by a script that runs the real
    engine over the demo fixtures (`src/demo/demo.ts` pages): Health table, the stale page with its signals, a conflict
    side by side, and the agent answer with and without Verity (taken from the measured table, labelled as recorded).
    No network calls. Served by GitHub Pages from `/docs` once the user enables Pages.

## Non-goals

- Teamwork Graph writes (`graph:connector`): TWG is off on the demo site, nothing could be shown live.
- New Confluence write scopes. A new scope forces every install to re-consent.
- Production deploy, Marketplace submission, video recording: the user's actions (see below). Claude prepares
  materials only.

## Anti-goals (a failure even if it works)

- Any claim in README/JUDGES without a CLAIMS row and evidence.
- Breaking the live demo traps: after package 2 is deployed to development, R1–R5 and S1 must still answer as in
  `results-2026-12-09-edge.md`.
- Rewriting git history or force-pushing. The competitor notes already pushed stay in history; if the repo is
  public, the user decides whether that matters.
- Tuning the engine to make the recall number look better during the measurement.

## Constraints

- Node 22, TypeScript, vitest, Forge (`@forge/sql` migrations, `@forge/events` queue, UI Kit).
- TDD for every code change; suite and `tsc` green before each commit.
- Deploy only to `development` (`forge deploy -e development`); install upgrades on the demo site only.
- Every commit on `feat/verity`, pushed to the open PR.
- Communication with the user in Russian; all repo docs in English.

## Approaches considered

- **A. Docs first, then product, then proof (chosen by the user).** Judges' first impression is fixed early; product
  fixes land before the final measurement so the numbers describe the shipped code.
- B. Product first. Better code sooner, but the repo stays empty-looking longest and the measurement might need redoing.
- C. Proof first. Numbers early, but they would be re-measured after package 2 changes scoring.

## Needs the user

- Screenshots for README (4: Verity Health, page byline with signals, Jira issue panel, Rovo answer). Claude can view
  the site but cannot save images to disk; the user saves them to `docs/img/` with the listed names.
- Enable GitHub Pages (`/docs` on `main` after merge, or on `feat/verity`).
- Later, separately: production deploy + install link, Marketplace listing, video.

## Settled after the builder check

Answered by the project:
- **Live access.** Forge CLI is logged in (deploys in this session): `source <scratchpad>/fenv.sh && forge deploy -e
  development --non-interactive`, then `forge install --upgrade -s one-atlas-phpj.atlassian.net -p confluence|jira -e
  development --confirm-scopes --non-interactive`. Rovo exists only on one-atlas-phpj (demo data PAYDEMO/PAY seeded);
  the built-in browser is signed in there. MCP tools are reachable from this Claude Code session (`mcp__verity__*`).
  `docs/notes.md` is stale, which is why item 6 deletes it.
- **Benchmark cache.** `C:/Users/User/AppData/Local/Temp/claude/s/760053506408/scratchpad/realdocs-cache` (125 JSON
  chunks, 15 spaces, 5,933 pages). Scratchpad can be cleared: item 12 runs before anything else in package 3.

Claude's calls (minor):
- **Item 7, verifier and "Done".** `getIssues` also fetches `status` and `resolutiondate`. Done = status category
  `done` and resolution not abandoned (same rule as `getIssueForFacts`). `verified_by` = the fix task's assignee if
  set, otherwise null with the byline reading "verified by closing PAY-12". `verified_at` = the resolution date.
- **Item 10e, hiding issue details.** The stored message stays as is (no migration). At read time, for signal kinds
  `linked-work-abandoned`, `drift`, `dead-reference`: if the reader cannot browse every issue key in the signal's
  stored items, the message is replaced by a generic one per kind ("A linked Jira issue was closed as abandoned",
  "Linked Jira work changed after this page was last edited", "A linked Jira issue does not exist"). The score is
  the same for everyone; the generic message still explains the drop.
- **Item 8, verdict placement.** Per result, plus a top-level `verdict` for the whole answer = the best verdict among
  returned results. Withheld results stay in the list (as today) with verdict `DONT_USE`, so when every match is
  withheld the top-level verdict is `DONT_USE` (S1 still answers "Payments FAQ was withheld").
- **Item 10k, existing properties.** After deploy, run a full sweep (Scan Jira now + page sweep): every scan rewrites
  the properties in the new id-only format. Verify on PAY-4 that no title is stored.
- **Item 10a.** The `getSettings` resolver is gated on `moduleKey === 'verity-settings'` (same pattern as
  `saveSettings`); other modules get an error. The builder checks every UI module that calls `getSettings` (today only
  `settings.tsx`) so Verity Health is not broken.
- **CI.** `npm test` runs offline (all sources are mocked; the one skipped test is a documented false positive).
  `docs/demo/index.html` is committed; the generator is deterministic (fixed "now" date) so CI can check it is
  up to date.

Nothing is left for the user to decide in this design.

## Left to the builder

File layout of new scripts; exact README wording; whether PRIVACY.md is moved or linked; test names; how the
demo HTML is styled (plain, readable, no frameworks).
