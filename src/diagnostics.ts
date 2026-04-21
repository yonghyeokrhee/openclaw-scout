export type Severity = 'high' | 'medium' | 'low'

export type SummaryMetric = {
  label: string
  value: string
  detail: string
  tone?: 'default' | 'warning' | 'danger'
}

export type Finding = {
  id: string
  title: string
  severity: Severity
  whyItMatters: string
  evidence: string[]
  nextAction: string
}

export type GatewayOverview = {
  mode: string
  bind: string
  url: string
  approvalMode: string
  sessionState: string
  notes: string[]
}

export type AgentOverview = {
  name: string
  role: string
  model: string
  tools: string[]
  policy: string
  status: string
}

export type BindingOverview = {
  name: string
  route: string
  agent: string
  channel: string
  groupPolicy: string
  notes: string
}

export type ChannelOverview = {
  name: string
  state: string
  inbound: string
  policy: string
  notes: string
}

export type PluginOverview = {
  name: string
  purpose: string
  exposure: string
  state: string
}

export type ToolPolicyOverview = {
  execSecurity: string
  approvalFlow: string
  workspaceAccess: string
  riskyPatterns: string[]
}

export type RoutingStep = {
  label: string
  value: string
  detail: string
}

export type DashboardData = {
  environmentName: string
  updatedAt: string
  summary: SummaryMetric[]
  findings: Finding[]
  gateway: GatewayOverview
  agents: AgentOverview[]
  bindings: BindingOverview[]
  channels: ChannelOverview[]
  plugins: PluginOverview[]
  toolPolicy: ToolPolicyOverview
  routing: RoutingStep[]
  nextActions: string[]
  sourceNotes: string[]
  statusExcerpt: string[]
}

export async function fetchDashboardData(signal?: AbortSignal): Promise<DashboardData> {
  const response = await fetch('/api/dashboard', { signal })

  if (!response.ok) {
    let detail = `dashboard request failed: ${response.status}`

    try {
      const payload = (await response.json()) as { error?: string }
      if (payload.error) {
        detail = payload.error
      }
    } catch {
      // Fall back to the status-only message when the error body is not JSON.
    }

    throw new Error(detail)
  }

  return (await response.json()) as DashboardData
}

export function formatRefreshTimestamp(value: string) {
  return `${new Intl.DateTimeFormat('ko-KR', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Asia/Seoul'
  }).format(new Date(value))} KST`
}
