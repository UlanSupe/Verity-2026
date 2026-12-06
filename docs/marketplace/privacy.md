# Verity — Privacy

- **Where data lives:** only in the app's Forge SQL database on Atlassian's platform. Verity declares no external egress; no data leaves Atlassian.
- **What is stored:** page id, title, URL, space key, last-modified date, owner account id, derived facts (short attribute/value pairs and excerpts up to 255 characters), Jira keys linked from pages, trust scores and their evidence, verification and verdict records (account id and time).
- **What is not stored:** full page bodies, Jira issue contents, personal data beyond Atlassian account ids.
- **AI:** Verity makes no LLM calls. Reasoning in chat is done by Rovo, under your organization's Rovo settings.
- **Retention:** data is recomputed on every scan; removing the app removes its database.
