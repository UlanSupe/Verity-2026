# Verity — Security notes

- **Caller permissions everywhere.** Scans run as the app, so the database contains data from restricted pages. Every read path (byline panel, space dashboard, Jira panel, all Rovo actions and MCP tools) filters results through the calling user's own Confluence permissions (`asUser` page lookup or `asUser` CQL search). A conflict with a page the user cannot open shows no title and no value.
- **Changes need edit rights.** Verify, Superseded by, and conflict verdicts require edit permission on the page (for a verdict, on at least one of the two pages), checked server-side with the Confluence permission-check API. Settings can only be saved from the admin-only Verity settings page.
- **Identity from context.** Actions take the caller's account id from the invocation context, never from inputs an agent could fill in.
- **No egress, no LLM calls, no secrets stored.**
- **Agent safety.** The Verity agent records verdicts or creates Jira tasks only after explicit user agreement; Rovo does not run UPDATE/CREATE actions from automation.

## Why each scope

Every scope below is used by a call in `src/`; none is requested "for later". `asUser` calls fail with an endless
consent loop when a scope is missing, so the list is the minimum that works, checked live.

| Scope | Used for |
|---|---|
| `read:page:confluence` | page bodies and versions for scoring (`/wiki/api/v2/pages`) |
| `read:space:confluence` | space ids and keys (`/wiki/api/v2/spaces`) |
| `search:confluence`, `read:confluence-content.summary` | CQL search for `get-trusted-context`, and every read filtered by the caller's own access (`/wiki/rest/api/search`) |
| `read:confluence-content.permission` | "can this user edit the page?" before Verify, verdicts and fix tasks (`/content/{id}/permission/check`) |
| `read:confluence-user` | owner still active; admin-only settings (`/wiki/rest/api/user`, `/user/current`) |
| `write:page:confluence` | "Load demo data" only: creates the demo pages, as the signed-in admin |
| `read:jira-work` | linked issues, finished issues (`/search/jql`), project list, create permission |
| `write:jira-work` | "Create Jira task"; the `verity-docs` issue properties behind the JQL fields; demo issues |
| `read:jira-user` | assignee of a fix task, the current user (`/user`, `/myself`, `/user/assignable/search`) |
| `read:graph:page:confluence`, `read:graph:issue:jira`, `read:graph:user:atlassian` | page ↔ issue links from Teamwork Graph, when it is on |

No `manage:*` or admin scopes, no `permissions.external` (no egress).
