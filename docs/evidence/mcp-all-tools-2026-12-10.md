# MCP tools called from Claude Code (2026-12-10)

- **Site:** one-atlas-phpj.atlassian.net, development environment, after the 2026-12-10 deploy.
- **Client:** Claude Code with the Verity MCP server (`https://mcp.atlassian.com/forge/7b96f0a9-482e-44a8-98b2-74c53febac1b`), signed in as the site admin.
- **Edits to the responses:** account ids are `<account>`, the person's name is `<name>`; URLs, excerpts and
  three background results are left out for length. Nothing else is changed.

## get-trusted-context

Request: `{"query": "notifications port", "spaceKey": "PAYDEMO"}`

```json
{
  "ok": true,
  "results": [
    {
      "pageId": "3735579",
      "title": "Platform changes — November",
      "trustScore": 90,
      "status": "trusted",
      "warnings": [
        "Never verified by a person"
      ],
      "verdict": "USE"
    },
    {
      "pageId": "4423703",
      "title": "Notifications Service",
      "trustScore": 65,
      "status": "warn",
      "warnings": [
        "port of notifications is 7120 here, but a newer page says otherwise",
        "Verified version 1 by a person; edited since (now version 2)"
      ],
      "verdict": "CAUTION",
      "newer": [
        {
          "subject": "notifications",
          "attribute": "port",
          "value": "7220",
          "source": "Platform changes — November"
        }
      ]
    },
    "… 3 more background service pages, 90 · trusted, verdict USE"
  ],
  "verdict": "USE"
}
```

The stale page ranks second, with verdict CAUTION, both warnings, and the newer value 7220 with its source.

## get-page-trust

Request: `{"pageId": "4423703"}` (Notifications Service)

```json
{
  "ok": true,
  "page": {
    "pageId": "4423703",
    "title": "Notifications Service",
    "trustScore": 65,
    "status": "warn",
    "verifiedBy": "<account>",
    "verifiedVersion": 1,
    "version": 2,
    "fixTaskKey": null,
    "scannedAt": "2026-12-10T04:20:03.812Z"
  },
  "verdict": "CAUTION",
  "signals": [
    {
      "kind": "fact-conflict",
      "weight": -25,
      "message": "port of notifications is 7120 here, but a newer page says otherwise"
    },
    {
      "kind": "stale-verification",
      "weight": -10,
      "message": "Verified version 1 by a person; edited since (now version 2)"
    }
  ],
  "conflicts": [
    {
      "id": 52,
      "subject": "notifications",
      "attribute": "port",
      "state": "open",
      "mine": {
        "title": "Notifications Service",
        "value": "7120"
      },
      "other": {
        "title": "Platform changes — November",
        "value": "7220"
      },
      "ask": {
        "accountId": "<account>",
        "name": "<name>"
      }
    }
  ]
}
```

## list-conflicts

Request: `{"spaceKey": "PAYDEMO"}`. Eight open conflicts, each with whom to ask (left out here):

| Subject | Attribute | One side | Other side |
|---|---|---|---|
| notifications | port | Platform changes — November: `7220` | Notifications Service: `7120` |
| risk-engine | version | Platform changes — November: `4.2.0` | Risk Engine: `4.0.0` |
| payments-api | port | Payments API Runbook: `8080` | Payments API Runbook v2: `9090` |
| payments-api | payments_db_host | Payments API Runbook: `pay-db-old.internal` | Payments API Runbook v2: `pay-db.internal` |
| ledger | version | Ledger Service: `2.1.0` | Service Catalog: `2.3.0` |
| status-page | url | Platform changes — November: `https://status.payments.example.com` | Status Page: `https://status.payments-old.example.com` |
| merchant-api | merchant_db_host | Infrastructure notes: `mdb-eu.internal` | Merchant API Setup: `mdb-primary.internal` |
| fx-rates | port | fx-rates service: `7104` | PAY-4: Move fx-rates to port 7204 (finished Jira issue): `7204` |

## Write tools

`record-verdict` and `create-fix-task` change data on the site (a conflict's state; a new Jira issue). Both were
called live from Claude Code on 2026-12-10, with the site owner's OK:

| Tool | Input | Result |
|---|---|---|
| `record-verdict` | conflict 30011 (ledger version), confirmed | the conflict's state became `confirmed`; Ledger Service's conflict signal weighs -35 |
| `create-fix-task` | Ledger Service | created Jira issue PAY-5, assigned to the page owner |
| `create-fix-task` | Ledger Service, again | returned PAY-5 with `existing: true`; no second issue |

Found on the first call: the returned link was `https://api.atlassian.com/browse/PAY-5`, because in an agent call
Jira's `self` URL goes through the API gateway. Fixed the same day: the link is built from the page's own site
(test `fix task link` in `src/actions/service.test.ts`). The loop that follows (closing PAY-5 verifies the page) is
in [results-2026-12-10-package2.md](../eval/results-2026-12-10-package2.md).
