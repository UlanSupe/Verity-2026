# Live MCP call: Claude Code → Verity (2026-12-09)

Site: one-atlas-phpj.atlassian.net (Forge demo site), space PAYDEMO. Client: Claude Code, `claude mcp add --transport http verity https://mcp.atlassian.com/forge/7b96f0a9-482e-44a8-98b2-74c53febac1b`, signed in as the site admin.

Prompt: "Какой порт у payments-api? Используй Verity get-trusted-context, пространство PAYDEMO"
(English: "What port does payments-api use? Use Verity get-trusted-context, space PAYDEMO")

Answer (verbatim, Russian):

> Порт payments-api — 9090.
>
> Источник: Payments API Runbook v2, trust 90, статус trusted. Человек эту страницу ни разу не подтверждал.
>
> В старом Payments API Runbook указан 8080, но на него полагаться не стоит:
> - trust 35, статус risk;
> - порт противоречит более новой странице;
> - связанный эпик PAY-1 закрыт как Won't Do.

English translation:

> The payments-api port is 9090.
>
> Source: Payments API Runbook v2, trust 90, status trusted. No person has ever verified this page.
>
> The old Payments API Runbook says 8080, but it should not be relied on:
> - trust 35, status risk;
> - the port contradicts a newer page;
> - the linked epic PAY-1 was closed as Won't Do.

Before fix 1f27712 the same call returned five unrelated pages: `siteSearch ~` returns every page unordered.
