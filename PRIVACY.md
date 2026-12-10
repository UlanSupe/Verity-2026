# Verity — Privacy

- **Where data lives:** only in the app's Forge SQL database on Atlassian's platform. Verity declares no external egress; no data leaves Atlassian.
- **What is stored:** page id, title, URL, space key, last-modified date, owner account id, derived facts (short attribute/value pairs and excerpts up to 255 characters), Jira keys linked from pages, trust scores and their evidence, verification and verdict records (account id and time). For finished Jira issues (resolved in the last 90 days): issue key, summary and the facts extracted from the description, so that pages contradicting a finished issue can be flagged.
- **What is not stored:** full page bodies, full Jira issue descriptions, comments, personal data beyond Atlassian account ids.
- **Who sees what:** every read is checked against the reader's own Confluence and Jira permissions; a page or issue the reader cannot open is never named to them or to an agent acting for them.
- **AI:** Verity makes no LLM calls. Reasoning in chat is done by Rovo, under your organization's Rovo settings.
- **Retention:** data is recomputed on every scan; removing the app removes its database.
