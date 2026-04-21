import { useEffect, useState } from 'react'
import {
  fetchDashboardData,
  formatRefreshTimestamp,
  type DashboardData,
  type Finding,
  type Severity,
  type SummaryMetric
} from './diagnostics'

function severityLabel(severity: Severity) {
  if (severity === 'high') return '높음'
  if (severity === 'medium') return '중간'
  return '낮음'
}

function SummaryCard({ metric }: { metric: SummaryMetric }) {
  return (
    <div className={`summaryCard ${metric.tone ?? 'default'}`}>
      <span className="summaryLabel">{metric.label}</span>
      <strong>{metric.value}</strong>
      <p>{metric.detail}</p>
    </div>
  )
}

function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`badge ${severity}`}>{severityLabel(severity)}</span>
}

function FindingCard({
  finding,
  onCopy
}: {
  finding: Finding
  onCopy: (finding: Finding) => void
}) {
  return (
    <article className="findingCard">
      <div className="row between start">
        <div>
          <div className="findingTitleRow">
            <SeverityBadge severity={finding.severity} />
            <h3>{finding.title}</h3>
          </div>
          <p className="findingLead">{finding.whyItMatters}</p>
        </div>
        <button className="ghostButton" onClick={() => onCopy(finding)} type="button">
          Copy
        </button>
      </div>

      <div className="findingColumns">
        <div>
          <h4>Evidence</h4>
          <ul className="cleanList">
            {finding.evidence.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Next Action</h4>
          <p>{finding.nextAction}</p>
        </div>
      </div>
    </article>
  )
}

function App() {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copiedFindingId, setCopiedFindingId] = useState<string | null>(null)

  const loadDashboard = async (signal?: AbortSignal) => {
    setIsLoading(true)
    setError(null)

    try {
      const data = await fetchDashboardData(signal)
      setDashboardData(data)
      setLastRefreshed(formatRefreshTimestamp(data.updatedAt))
    } catch (fetchError) {
      if (signal?.aborted) {
        return
      }

      const message = fetchError instanceof Error ? fetchError.message : 'unknown dashboard error'
      setError(message)
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false)
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void loadDashboard(controller.signal)
    return () => controller.abort()
  }, [])

  const copyFinding = async (finding: Finding) => {
    const text = [
      `[${severityLabel(finding.severity)}] ${finding.title}`,
      `Why: ${finding.whyItMatters}`,
      'Evidence:',
      ...finding.evidence.map((item) => `- ${item}`),
      `Next: ${finding.nextAction}`
    ].join('\n')

    try {
      await navigator.clipboard.writeText(text)
      setCopiedFindingId(finding.id)
      window.setTimeout(() => setCopiedFindingId((current) => (current === finding.id ? null : current)), 1800)
    } catch {
      setCopiedFindingId(null)
    }
  }

  const handleRefresh = () => {
    void loadDashboard()
  }

  if (isLoading && !dashboardData) {
    return (
      <div className="appShell centeredState">
        <div className="backgroundGlow backgroundGlowLeft" />
        <div className="backgroundGlow backgroundGlowRight" />
        <section className="panel statePanel">
          <p className="panelEyebrow">Live Collector</p>
          <h1>실제 OpenClaw 데이터를 불러오는 중</h1>
          <p className="subtitle">`~/.openclaw/openclaw.json` 과 `openclaw status` 스냅샷을 읽고 있습니다.</p>
        </section>
      </div>
    )
  }

  if (!dashboardData) {
    return (
      <div className="appShell centeredState">
        <div className="backgroundGlow backgroundGlowLeft" />
        <div className="backgroundGlow backgroundGlowRight" />
        <section className="panel statePanel">
          <p className="panelEyebrow">Collector Error</p>
          <h1>실제 진단을 수집하지 못했습니다</h1>
          <p className="subtitle">{error ?? 'unknown collector error'}</p>
          <div className="buttonRow singleButtonRow">
            <button className="primaryButton" onClick={handleRefresh} type="button">
              Retry Fetch
            </button>
          </div>
        </section>
      </div>
    )
  }

  const topFinding = dashboardData.findings[0]

  return (
    <div className="appShell">
      <div className="backgroundGlow backgroundGlowLeft" />
      <div className="backgroundGlow backgroundGlowRight" />

      <header className="topbar">
        <div>
          <p className="eyebrow">OpenClaw Scout</p>
          <h1>진단 메인 스크린</h1>
          <p className="subtitle">
            현재 로컬 OpenClaw 구성을 실제 스냅샷으로 점검하는 read-only MVP. 설정 파일과 status 결과에서
            현재 운영 리스크와 라우팅 구조를 바로 보여줍니다.
          </p>
        </div>

        <div className="operatorBox">
          <div className="operatorMeta">
            <span className="statusDot" />
            <span>{dashboardData.environmentName}</span>
          </div>
          <p>Last refresh: {lastRefreshed ?? 'n/a'}</p>
          <p className="small">{isLoading ? 'collector refreshing…' : 'collector ready'}</p>
          {error ? <p className="small errorText">Last error: {error}</p> : null}
          <div className="buttonRow">
            <button className="primaryButton" disabled={isLoading} onClick={handleRefresh} type="button">
              {isLoading ? 'Refreshing…' : 'Refresh Snapshot'}
            </button>
            <button className="ghostButton" disabled={!topFinding} onClick={() => topFinding && copyFinding(topFinding)} type="button">
              Copy Top Finding
            </button>
          </div>
          <ul className="cleanList compactList sourceList">
            {dashboardData.sourceNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </header>

      <section className="summaryStrip">
        {dashboardData.summary.map((metric) => (
          <SummaryCard key={metric.label} metric={metric} />
        ))}
      </section>

      <main className="mainGrid">
        <section className="panel findingsPanel">
          <div className="panelHeader">
            <div>
              <p className="panelEyebrow">Priority Queue</p>
              <h2>주요 진단 결과</h2>
            </div>
            <span className="panelMeta">{dashboardData.findings.length} findings</span>
          </div>

          <div className="findingStack">
            {dashboardData.findings.map((finding) => (
              <div key={finding.id}>
                <FindingCard finding={finding} onCopy={copyFinding} />
                {copiedFindingId === finding.id ? <p className="copyHint">finding copied to clipboard</p> : null}
              </div>
            ))}
          </div>
        </section>

        <aside className="sideStack">
          <section className="panel spotlightPanel">
            <div className="panelHeader">
              <div>
                <p className="panelEyebrow">Why This Matters Now</p>
                <h2>지금 가장 위험한 지점</h2>
              </div>
            </div>
            <div className="spotlightBody">
              <SeverityBadge severity={topFinding.severity} />
              <h3>{topFinding.title}</h3>
              <p>{topFinding.whyItMatters}</p>
              <p className="muted">권장: {topFinding.nextAction}</p>
            </div>
          </section>

          <section className="panel nextActionsPanel">
            <div className="panelHeader">
              <div>
                <p className="panelEyebrow">Do First</p>
                <h2>다음 액션</h2>
              </div>
            </div>
            <ol className="orderedList">
              {dashboardData.nextActions.map((action) => (
                <li key={action}>{action}</li>
              ))}
            </ol>
          </section>

          <section className="panel">
            <div className="panelHeader">
              <div>
                <p className="panelEyebrow">Diagnostics Notes</p>
                <h2>Status excerpt</h2>
              </div>
            </div>
            <ul className="cleanList compactList">
              {dashboardData.statusExcerpt.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        </aside>
      </main>

      <section className="overviewGrid">
        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="panelEyebrow">Config Overview</p>
              <h2>Gateway</h2>
            </div>
          </div>
          <dl className="definitionGrid">
            <div>
              <dt>Mode</dt>
              <dd>{dashboardData.gateway.mode}</dd>
            </div>
            <div>
              <dt>Bind</dt>
              <dd>{dashboardData.gateway.bind}</dd>
            </div>
            <div>
              <dt>URL</dt>
              <dd>{dashboardData.gateway.url}</dd>
            </div>
            <div>
              <dt>Approval</dt>
              <dd>{dashboardData.gateway.approvalMode}</dd>
            </div>
            <div>
              <dt>Runtime</dt>
              <dd>{dashboardData.gateway.sessionState}</dd>
            </div>
          </dl>
          <ul className="cleanList compactList">
            {dashboardData.gateway.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="panelEyebrow">Config Overview</p>
              <h2>Agents</h2>
            </div>
            <span className="panelMeta">{dashboardData.agents.length}</span>
          </div>
          <div className="miniCardGrid">
            {dashboardData.agents.map((agent) => (
              <article key={agent.name} className="miniCard">
                <div className="row between start">
                  <strong>{agent.name}</strong>
                  <span className="pill">{agent.status}</span>
                </div>
                <p>{agent.role}</p>
                <p className="muted">{agent.model}</p>
                <p className="small">Tools: {agent.tools.join(', ')}</p>
                <p className="small">Policy: {agent.policy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="panelEyebrow">Config Overview</p>
              <h2>Bindings</h2>
            </div>
            <span className="panelMeta">{dashboardData.bindings.length}</span>
          </div>
          <div className="tableLike">
            {dashboardData.bindings.map((binding) => (
              <article key={binding.name} className="rowCard">
                <div className="row between start">
                  <strong>{binding.name}</strong>
                  <span className={`policyTag ${binding.groupPolicy === 'open' ? 'danger' : 'safe'}`}>
                    {binding.groupPolicy}
                  </span>
                </div>
                <p>{binding.route}</p>
                <p className="small">
                  agent={binding.agent} / channel={binding.channel}
                </p>
                <p className="muted">{binding.notes}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="panelEyebrow">Config Overview</p>
              <h2>Channels</h2>
            </div>
          </div>
          <div className="miniCardGrid">
            {dashboardData.channels.map((channel) => (
              <article key={channel.name} className="miniCard">
                <div className="row between start">
                  <strong>{channel.name}</strong>
                  <span className="pill">{channel.state}</span>
                </div>
                <p>{channel.inbound}</p>
                <p className="small">Policy: {channel.policy}</p>
                <p className="muted">{channel.notes}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="panelEyebrow">Config Overview</p>
              <h2>Plugins</h2>
            </div>
          </div>
          <div className="miniCardGrid">
            {dashboardData.plugins.map((plugin) => (
              <article key={plugin.name} className="miniCard">
                <div className="row between start">
                  <strong>{plugin.name}</strong>
                  <span className="pill">{plugin.state}</span>
                </div>
                <p>{plugin.purpose}</p>
                <p className="small">Exposure: {plugin.exposure}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="panelEyebrow">Config Overview</p>
              <h2>Tool Policy</h2>
            </div>
          </div>
          <dl className="definitionGrid">
            <div>
              <dt>Exec Security</dt>
              <dd>{dashboardData.toolPolicy.execSecurity}</dd>
            </div>
            <div>
              <dt>Approval Flow</dt>
              <dd>{dashboardData.toolPolicy.approvalFlow}</dd>
            </div>
            <div>
              <dt>Workspace Access</dt>
              <dd>{dashboardData.toolPolicy.workspaceAccess}</dd>
            </div>
          </dl>
          <ul className="cleanList compactList">
            {dashboardData.toolPolicy.riskyPatterns.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </section>

      <section className="panel routingPanel">
        <div className="panelHeader">
          <div>
            <p className="panelEyebrow">Routing Explainer</p>
            <h2>message {'->'} binding {'->'} agent {'->'} model {'->'} tools/plugins</h2>
          </div>
        </div>

        <div className="routeFlow">
          {dashboardData.routing.map((step, index) => (
            <div key={step.label} className="routeStep">
              <span className="routeIndex">{index + 1}</span>
              <p className="routeLabel">{step.label}</p>
              <strong>{step.value}</strong>
              <p>{step.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export default App
