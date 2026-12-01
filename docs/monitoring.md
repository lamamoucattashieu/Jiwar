# Monitoring

Both services write one JSON line per request to stdout ([`requestLogger.js`](../services/learning/src/requestLogger.js)):

```json
{"method":"GET","path":"/courses","status":200,"duration_ms":12.3}
```

Container Apps sends stdout to the Log Analytics workspace of the environment, `sdd-3a-g4-logs`, table `ContainerAppConsoleLogs_CL`. Request bodies, query strings and tokens are never logged; the level stays at one line per request, so log volume stays far under the free 5 GB a month.

Everything below is declared in [`infra/monitoring.bicep`](../infra/monitoring.bicep) and deployed by [`infra/setup.sh`](../infra/setup.sh) (ADR-5).

## Dashboard

Azure portal → resource group `rg-sdd-3a-g4` → **Jiwar: requests, errors, response time and SLO** (an Azure Workbook) → Open. It has a time-range picker (1 hour to 30 days) and shows, for both services:

1. the SLO table (always the last 7 days),
2. requests per hour,
3. error rate (% of requests answered with a 5xx),
4. response time p50 and p95,
5. the slowest and most failing paths of the last 24 hours.

The same queries are saved in the workspace (Logs → Queries → category **Jiwar**), so they can also be run one by one.

## Service Level Objective

> **99% of `GET /courses` requests (the catalogue, course pages and their content) are answered without a server error in under 500 ms, measured over 7 days.**

Why this one: the course pages are what every visitor and trainee opens first, and they hit the database, so they show both slowness and failures. Health checks are excluded: they are the platform's probes, not users.

The query that measures it (saved as **SLO: 99% of GET /courses requests under 500 ms over 7 days**):

```kusto
ContainerAppConsoleLogs_CL
| where ContainerAppName_s in ("sdd-3a-g4-learning", "sdd-3a-g4-projects")
| where Log_s startswith '{"method"'
| extend r = parse_json(Log_s)
| extend service = replace_string(ContainerAppName_s, "sdd-3a-g4-", ""),
    method = tostring(r.method), path = tostring(r.path),
    status = toint(r.status), duration_ms = todouble(r.duration_ms)
| where path !startswith "/health"
| where TimeGenerated > ago(7d)
| where service == "learning" and method == "GET" and path startswith "/courses"
| summarize requests = count(), fast = countif(duration_ms < 500 and status < 500)
| extend good_pct = round(100.0 * fast / requests, 2), objective_pct = 99.0
| extend slo_met = good_pct >= objective_pct, error_budget_left_pct = round(good_pct - objective_pct, 2)
```

First measurement (1 Dec 2026): 69 requests, 100% good, SLO met. The first request after an idle period is slower because the container starts and the serverless database resumes (ADR-2); those requests count against the error budget, which is what the 1% is for.

## The other queries

All start from the same parsed request lines as the SLO query above (the first eight lines).

| Saved query | What it adds |
|---|---|
| Requests per hour, by service | `summarize requests = count() by service, bin(TimeGenerated, 1h) \| render timechart` |
| Error rate | `summarize errors = countif(status >= 500), requests = count() by service, bin(TimeGenerated, 1h) \| extend error_rate_pct = round(100.0 * errors / requests, 2)` |
| Response time p50 and p95 | `summarize p50 = percentile(duration_ms, 50), p95 = percentile(duration_ms, 95) by service, bin(TimeGenerated, 1h)` |
| Slowest and most failing paths | `summarize requests = count(), p95_ms = percentile(duration_ms, 95), errors = countif(status >= 500) by service, method, path \| top 20 by p95_ms desc` |

## Partial failure

When the learning service is down, the projects service keeps working: its calls to learning have a 3-second timeout and a circuit breaker (3 failures open it for 30 seconds), and only the features that need learning (assigning a trainee, the candidate list) fail, with a clear message and a 503. They show up in the error-rate chart for `projects`, and the rest of the product is unaffected (ADR-4).

To read the raw logs of one service:

```bash
az containerapp logs show -n sdd-3a-g4-learning -g rg-sdd-3a-g4 --follow
```
