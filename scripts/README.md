# Demo seed

Creates Jira project `PAY` and Confluence space `PAYDEMO` with planted problems for the Verity demo. Re-running skips what exists.

```
node --env-file=.env scripts/seed.ts
```

`.env` (never commit it): `ATLASSIAN_SITE`, `ATLASSIAN_EMAIL`, `ATLASSIAN_API_TOKEN` (create a token at id.atlassian.com → Security → API tokens). Optional `SEED_PROJECT`, `SEED_SPACE`.

## Expected signals after the scan

| Page | Planted problem | Expected |
|---|---|---|
| Payments API Runbook | port 8080 vs 9090 in v2, DB host differs, links the epic closed as Won't Do | linked-work-abandoned, fact-conflict, stale-verification → **risk** |
| Payments API Runbook v2 | newer side of the conflicts | click **Verify** in the demo → **trusted** |
| Ledger Service | ledger 2.1.0 vs 2.3.0 in Service Catalog (Catalog is newer) | fact-conflict → warn |
| Onboarding for Payments Engineers | links `PAY-9999`, which does not exist | dead-reference |
| 12 service pages + 8 prose pages | background | **no** risk, **no** fact-conflict |

Not seedable (recorded in the ledger): **drift** needs linked work updated more than 14 days after the page edit, and **owner-gone** needs a deactivated user. Show them on a real space or set them up by hand days ahead.
