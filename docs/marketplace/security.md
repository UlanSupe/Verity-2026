# Verity — Security notes

- **Caller permissions everywhere.** Scans run as the app, so the database contains data from restricted pages. Every read path (byline panel, space dashboard, Jira panel, all Rovo actions and MCP tools) filters results through the calling user's own Confluence permissions (`asUser` page lookup or `asUser` CQL search). A conflict with a page the user cannot open shows no title and no value.
- **Changes need edit rights.** Verify, Superseded by, and conflict verdicts require edit permission on the page (for a verdict, on at least one of the two pages), checked server-side with the Confluence permission-check API. Settings can only be saved from the admin-only Verity settings page.
- **Identity from context.** Actions take the caller's account id from the invocation context, never from inputs an agent could fill in.
- **No egress, no LLM calls, no secrets stored.**
- **Agent safety.** The Verity agent records verdicts or creates Jira tasks only after explicit user agreement; Rovo does not run UPDATE/CREATE actions from automation.
