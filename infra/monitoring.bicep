// Monitoring for Jiwar (ADR-5): saved Log Analytics queries and an Azure
// Workbook dashboard on the Container Apps environment's workspace. Nothing
// here holds a secret, so it can be deployed on its own:
//
//   az deployment group create -g rg-<prefix> -n jiwar-monitoring \
//     --template-file infra/monitoring.bicep --parameters prefix=<prefix>
//
// Every service writes one JSON line per request to stdout (requestLogger.js):
// {"method":"GET","path":"/courses","status":200,"duration_ms":12.3}
// Container Apps sends stdout to ContainerAppConsoleLogs_CL.

@description('Group prefix, for example sdd-3a-g4.')
param prefix string

param location string = resourceGroup().location

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = {
  name: '${prefix}-logs'
}

// The requests of both services, parsed. Health checks are left out: they are
// the platform's probes, not users.
var requests = '''ContainerAppConsoleLogs_CL
| where ContainerAppName_s in ("PREFIX-learning", "PREFIX-projects")
| where Log_s startswith '{"method"'
| extend r = parse_json(Log_s)
| extend service = replace_string(ContainerAppName_s, "PREFIX-", ""),
    method = tostring(r.method), path = tostring(r.path),
    status = toint(r.status), duration_ms = todouble(r.duration_ms)
| where path !startswith "/health"'''

var base = replace(requests, 'PREFIX', prefix)

var queries = [
  {
    name: 'jiwar-request-count'
    title: 'Requests per hour, by service'
    query: '${base}\n| summarize requests = count() by service, bin(TimeGenerated, 1h)\n| render timechart'
  }
  {
    name: 'jiwar-error-rate'
    title: 'Error rate (% of requests answered with 5xx), by service'
    query: '${base}\n| summarize errors = countif(status >= 500), requests = count() by service, bin(TimeGenerated, 1h)\n| extend error_rate_pct = round(100.0 * errors / requests, 2)\n| project TimeGenerated, service, error_rate_pct\n| render timechart'
  }
  {
    name: 'jiwar-response-time'
    title: 'Response time p50 and p95 (ms), by service'
    query: '${base}\n| summarize p50 = percentile(duration_ms, 50), p95 = percentile(duration_ms, 95) by service, bin(TimeGenerated, 1h)\n| render timechart'
  }
  {
    name: 'jiwar-slo-courses'
    title: 'SLO: 99% of GET /courses requests under 500 ms over 7 days'
    query: '${base}\n| where TimeGenerated > ago(7d)\n| where service == "learning" and method == "GET" and path startswith "/courses"\n| summarize requests = count(), fast = countif(duration_ms < 500 and status < 500)\n| extend good_pct = round(100.0 * fast / requests, 2), objective_pct = 99.0\n| extend slo_met = good_pct >= objective_pct, error_budget_left_pct = round(good_pct - objective_pct, 2)'
  }
  {
    name: 'jiwar-slowest-paths'
    title: 'Slowest and most failing paths (last 24 h)'
    query: '${base}\n| where TimeGenerated > ago(24h)\n| summarize requests = count(), p95_ms = percentile(duration_ms, 95), errors = countif(status >= 500) by service, method, path\n| top 20 by p95_ms desc'
  }
]

resource savedSearches 'Microsoft.OperationalInsights/workspaces/savedSearches@2020-08-01' = [
  for q in queries: {
    parent: workspace
    name: q.name
    properties: {
      category: 'Jiwar'
      displayName: q.title
      query: q.query
      version: 2
    }
  }
]

// The dashboard: a text header, the three charts and the SLO table, each
// running one of the queries above over the chosen time range.
func queryItem(q object, visualization string, size int) object => {
  type: 3
  content: {
    version: 'KqlItem/1.0'
    query: q.query
    size: size
    title: q.title
    timeContextFromParameter: 'TimeRange'
    queryType: 0
    resourceType: 'microsoft.operationalinsights/workspaces'
    visualization: visualization
  }
  name: q.name
}

var workbookContent = {
  version: 'Notebook/1.0'
  items: [
    {
      type: 1
      content: {
        json: '## Jiwar in production\nRequests, errors and response times of the learning and projects services, from their request logs. The SLO table always covers the last 7 days.'
      }
      name: 'header'
    }
    {
      type: 9
      content: {
        version: 'KqlParameterItem/1.0'
        parameters: [
          {
            id: 'time-range'
            version: 'KqlParameterItem/1.0'
            name: 'TimeRange'
            type: 4
            value: { durationMs: 604800000 }
            typeSettings: {
              selectableValues: [
                { durationMs: 3600000 }
                { durationMs: 86400000 }
                { durationMs: 604800000 }
                { durationMs: 2592000000 }
              ]
            }
          }
        ]
      }
      name: 'parameters'
    }
    queryItem(queries[3], 'table', 4)
    queryItem(queries[0], 'timechart', 0)
    queryItem(queries[1], 'timechart', 0)
    queryItem(queries[2], 'timechart', 0)
    queryItem(queries[4], 'table', 0)
  ]
}

resource dashboard 'Microsoft.Insights/workbooks@2022-04-01' = {
  name: guid(resourceGroup().id, prefix, 'jiwar-dashboard')
  location: location
  kind: 'shared'
  properties: {
    displayName: 'Jiwar: requests, errors, response time and SLO'
    category: 'workbook'
    sourceId: workspace.id
    serializedData: string(workbookContent)
  }
}

output dashboardId string = dashboard.id
