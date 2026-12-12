# Verity — Marketplace listing (draft)

**Name:** Verity — Trust Guard for Confluence & Jira (short name in the product: Verity)
**Devpost title:** Verity — Trust Guard for Confluence & Jira
**Category:** Codegeist 2026 track "Apps for Software Teams"
**Tagline:** Verified context for people and agents
**Products:** Confluence Cloud, Jira Cloud · **Category:** Documentation, Artificial Intelligence

## Summary
AI agents now read your knowledge base. Verity tells them — and your team — which pages to trust. It scores every Confluence page from what is actually happening in Jira and Teamwork Graph, finds pages that state different values for the same fact, and gives Rovo and MCP agents only verified context with sources and warnings.

## Highlights
1. **Explainable Trust Score on every page.** Linked epic closed as Won't Do, work that moved on after the page, a deactivated owner, a newer page that says 9090 where this one says 8080 — each with the evidence, right in the byline.
2. **Conflicts found for you.** Verity compares facts across pages (ports, versions, hosts, owners, env vars) and lets editors confirm or dismiss each conflict — in the page, the space dashboard or by chatting with the Verity agent.
3. **Trusted context for every agent.** The Verity Rovo agent answers only from verified pages, and the same tools are available to any Rovo agent and to Claude, Cursor and other clients over MCP — always with the caller's own permissions.

## Screenshots (ready, 1:1 from the demo site)
1. `docs/img/byline.png` — page badge and panel: Trust 65, conflict port 7120 vs 7220.
2. `docs/img/health.png` — Verity Health: space trust 83, pages to fix first.
3. `docs/img/issue-panel.png` — Jira issue PAY-4: pages this finished issue makes stale.
4. `docs/img/rovo.png` — Verity agent in Rovo answers port 7204 and cites PAY-4.
5. Optional: the "How it connects" graph from the demo page (https://ulansupe.github.io/Verity-Trust-Guard-for-Confluence-Jira-2026/demo/).

## Links for the form
- Documentation: https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026#readme
- Support: https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026/issues
- Privacy policy: https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026/blob/main/PRIVACY.md
- Security: https://github.com/UlanSupe/Verity-Trust-Guard-for-Confluence-Jira-2026/blob/main/SECURITY.md
- Data: stores Atlassian account IDs (owner, who verified, verdicts) in Forge SQL; no egress, no LLM calls.
- Pricing: free.

## Steps (owner only: they create an account and accept agreements)
1. Create a Marketplace vendor (partner) account at https://marketplace.atlassian.com/manage/vendors/create and accept
   the Marketplace Partner Agreement.
2. Link the vendor to the developer console (Developer console → Verity → Distribution → List on Marketplace).
3. **Before submitting, decide which app is listed.** Atlassian: once an app is submitted to Marketplace it can no
   longer be shared by installation link. To keep the judges' install link working, list a copy registered as a new
   app (`forge register`, deploy it to production) and keep this app on the link.
4. Create the listing with the texts and screenshots above, price: free, and submit for review (review takes days, so
   submit well before 2026-12-22).
