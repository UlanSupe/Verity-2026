# Deploying your own copy of Verity

For judges, the quicker path is [JUDGES.md](../JUDGES.md). This page is for running Verity from source on your own
Atlassian site.

## Requirements

- An Atlassian Cloud site with Confluence and Jira. A free developer site works: https://go.atlassian.com/cloud-dev
- Rovo enabled on the site (only needed for the chat agent; the page badge, Verity Health and the Jira panel work without it).
- Node.js 22 (or 24) and the Forge CLI: `npm install -g @forge/cli`, then `forge login`.

## Steps

1. Clone the repository and install dependencies: `npm ci`.
2. Check the code: `npm run typecheck && npm test`.
3. Register your own copy (this replaces `app.id` in `manifest.yml`): `forge register`.
4. Deploy: `forge deploy -e development`.
5. Install on your site, in both products:
   `forge install -s <your-site>.atlassian.net -p confluence -e development`
   `forge install -s <your-site>.atlassian.net -p jira -e development`
6. Open any Confluence page and click the **Verity** badge under the title. Allow access when asked (each user
   consents once, because Verity reads as the user to respect page permissions).
7. Load the demo data: Confluence **Settings → Verity settings → Load demo space** (Confluence admins only). It
   creates the space `PAYDEMO` and the Jira project `PAY` with planted problems, then scans.
8. Rovo: open Rovo chat, pick the **Verity** agent, ask "What port does the notifications service use?".
9. MCP (optional): an admin enables the Verity tools under **Admin → Connected apps → Verity**, then follow
   [skills/verity/SKILL.md](../skills/verity/SKILL.md).

## Scripts

- `scripts/seed.ts`: the same demo data from the command line (needs an API token in `.env`; `.env` is git-ignored).
- `scripts/realdocs.ts`: the benchmark on public Apache Confluence pages (see `docs/eval/real-docs-2026-12-09.md`).
