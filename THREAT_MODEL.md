# Verity — Threat model

Verity hands Confluence and Jira context to people and AI agents. These are the ways that could go wrong, and what
stops each one. Every "stopped by" points at code and a test; [CLAIMS.md](CLAIMS.md) has the evidence.

| Threat | What an attacker or a mistake would do | Stopped by |
|---|---|---|
| Prompt injection in a page | Write "ignore previous instructions…" (plain, zero-width, bidi or base64) into a page an agent will read | The page is forced to `risk`, gives no facts, and its text is withheld from agents (`withheld: true`). `src/engine/injection.ts`, C-08 |
| Prompt injection in Jira | Put the same text in an issue summary or description | The issue gives no facts and its summary never reaches an agent as a title. `src/scan/scanIssue.ts`, C-24 |
| Making a correct page look stale | Plant a contradicting value in a page or issue | Pages that address agents give no facts; a conflict only lowers the older page, and a person can dismiss it. Known limit: a newer page with a wrong value does win (CLAIMS, Known limits) |
| Reading what you cannot open | Ask an agent about a restricted page or issue | Every read runs as the caller: search with `asUser`, replacement pages, conflict sides and Jira keys are named only if the caller can open them. `src/access/visibility.ts`, C-14 |
| An agent writing on its own | An agent confirms conflicts or opens tasks without a person | The two write tools (`record-verdict`, `create-fix-task`) check that the caller can edit the page(s) and, for tasks, create issues; the agent instructions require the user's explicit yes. `src/actions/service.ts` |
| A guess presented as fact | An agent states an unchecked value as verified | Every result carries a receipt (`verified` / `inferred` / `unknown`); on `unknown` the agent abstains. Changes stated in prose Verity cannot compare are flagged as unchecked claims. C-23, C-25 |
| A stale verification | A page verified once, edited later, still shown as verified | Verification is bound to the page version: any later edit drops the receipt to `inferred`. C-09, C-26 |
| Data leaving Atlassian | Page text sent to a third party | No egress: the manifest has no `permissions.external`, no LLM calls; data stays in the site's Forge SQL. [security.md](docs/marketplace/security.md), C-15 |
| Admin settings changed by a non-admin | A user changes scanned spaces or project mapping | Settings resolvers check Confluence admin rights as the caller. `src/resolvers/index.ts` |

## Out of scope

- A Confluence or Jira administrator acting in bad faith: Verity trusts the site's own permission model.
- The correctness of a value both sides agree on: Verity finds disagreements and stale evidence, not universal truth.

Report a vulnerability: [SECURITY.md](SECURITY.md).
