import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile } from 'node:fs/promises'

const execFileAsync = promisify(execFile)
const port = Number(process.env.OPENCLAW_SCOUT_API_PORT ?? 4318)
const configPath = path.join(os.homedir(), '.openclaw', 'openclaw.json')

function safeString(value, fallback = 'n/a') {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'string') return value
  return String(value)
}

function countBySeverity(findings) {
  return findings.reduce(
    (acc, finding) => {
      acc[finding.severity] += 1
      return acc
    },
    { high: 0, medium: 0, low: 0 }
  )
}

function maskTelegramDetail(detail) {
  return detail.replace(/\b(\d{4})\d+(\w{4})\b/g, '$1…$2')
}

async function collectStatusText() {
  try {
    const { stdout, stderr } = await execFileAsync('openclaw', ['--no-color', 'status'], {
      timeout: 30000,
      maxBuffer: 1024 * 1024
    })
    return `${stdout}${stderr ? `\n${stderr}` : ''}`.trim()
  } catch (error) {
    const stdout = error?.stdout ?? ''
    const stderr = error?.stderr ?? ''
    const combined = `${stdout}${stderr ? `\n${stderr}` : ''}`.trim()
    if (combined) return combined
    throw error
  }
}

function parseOverview(statusText) {
  const lines = statusText.split(/\r?\n/)
  const overview = {}
  let inOverview = false

  for (const rawLine of lines) {
    const line = rawLine.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').trimEnd()
    if (line === 'Overview') {
      inOverview = true
      continue
    }
    if (!inOverview) continue
    if (line === 'Security audit') break
    if (!line.startsWith('│')) continue

    const parts = line.split('│').map((part) => part.trim())
    if (parts.length < 3) continue
    const key = parts[1]
    const value = parts[2]
    if (!key || key === 'Item' || !value) continue
    if (overview[key]) {
      overview[key] = `${overview[key]} ${value}`.trim()
    } else {
      overview[key] = value
    }
  }

  return overview
}

function parseSecuritySummary(statusText) {
  const match = statusText.match(/Summary:\s*(\d+) critical\s*·\s*(\d+) warn\s*·\s*(\d+) info/i)
  if (!match) return null
  return {
    critical: Number(match[1]),
    warn: Number(match[2]),
    info: Number(match[3])
  }
}

function parseChannelRows(statusText) {
  const lines = statusText.split(/\r?\n/)
  const channels = []
  let inChannels = false

  for (const rawLine of lines) {
    const line = rawLine.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').trimEnd()
    if (line === 'Channels') {
      inChannels = true
      continue
    }
    if (!inChannels) continue
    if (line === 'Sessions') break
    if (!line.startsWith('│')) continue

    const parts = line.split('│').map((part) => part.trim())
    if (parts.length < 5) continue
    const [_, name, enabled, state, detail] = parts
    if (!name || name === 'Channel') continue
    channels.push({ name, enabled, state, detail: maskTelegramDetail(detail) })
  }

  return channels
}

function buildFindings({ config, overview, securitySummary, channelRows }) {
  const findings = []
  const execSecurity = config?.tools?.exec?.security
  const nonInteractivePermissions = config?.plugins?.entries?.acpx?.config?.nonInteractivePermissions
  const telegram = config?.channels?.telegram ?? {}
  const bindings = Array.isArray(config?.bindings) ? config.bindings : []
  const openGroupPaths = []

  if (telegram.groupPolicy === 'open') {
    openGroupPaths.push('channels.telegram.groupPolicy=open')
  }

  for (const [accountId, account] of Object.entries(telegram.accounts ?? {})) {
    if (account?.groupPolicy === 'open') {
      openGroupPaths.push(`channels.telegram.accounts.${accountId}.groupPolicy=open`)
    }
    for (const [groupId, group] of Object.entries(account?.groups ?? {})) {
      if (group?.groupPolicy === 'open') {
        openGroupPaths.push(`channels.telegram.accounts.${accountId}.groups.${groupId}.groupPolicy=open`)
      }
    }
  }

  if (execSecurity === 'full') {
    findings.push({
      id: 'exec-full-security',
      title: 'tools.exec.security 가 full 입니다',
      severity: 'high',
      whyItMatters: '실행 권한 면적이 넓어서 실수나 과도한 자동화가 바로 시스템 영향으로 이어질 수 있습니다.',
      evidence: [
        `tools.exec.security=${execSecurity}`,
        overview['Security audit'] ?? 'status 보안 감사에서 critical 이 감지됨',
        `security audit summary: ${securitySummary?.critical ?? 0} critical / ${securitySummary?.warn ?? 0} warn`
      ],
      nextAction: '가능하면 allowlist 계열로 낮추고, exec 가 필요한 에이전트만 예외적으로 유지하세요.'
    })
  }

  if (openGroupPaths.length > 0) {
    findings.push({
      id: 'telegram-open-group-policy',
      title: 'Telegram groupPolicy=open 노출이 있습니다',
      severity: 'high',
      whyItMatters: '오픈 그룹에서 exec/filesystem 성격의 에이전트까지 닿으면 운영 리스크가 커집니다.',
      evidence: openGroupPaths.slice(0, 5),
      nextAction: 'groupPolicy 를 allowlist 또는 pairing 쪽으로 줄이고, 노출 에이전트의 tool profile 을 분리하세요.'
    })
  }

  if (config?.gateway?.bind === 'loopback') {
    findings.push({
      id: 'gateway-loopback',
      title: 'gateway.bind 가 loopback 입니다',
      severity: 'medium',
      whyItMatters: '로컬 운영에는 안전하지만 외부 장치나 원격 진단 UI 재사용에는 제약이 있습니다.',
      evidence: [
        `gateway.bind=${config.gateway.bind}`,
        safeString(overview.Gateway),
        safeString(overview['Gateway self'])
      ],
      nextAction: '원격 읽기 전용 화면이 필요하면 reverse proxy 또는 별도 ingress 를 설계하세요.'
    })
  }

  if (bindings.length >= 4) {
    findings.push({
      id: 'config-fragmentation',
      title: 'bindings 와 channel 설정이 분산돼 있습니다',
      severity: bindings.length >= 6 ? 'medium' : 'low',
      whyItMatters: '메시지 하나의 실제 라우팅 경로를 사람이 빠르게 추적하기 어려워집니다.',
      evidence: [
        `bindings=${bindings.length}`,
        `channels=${Object.keys(config?.channels ?? {}).length}`,
        `agents=${Array.isArray(config?.agents?.list) ? config.agents.list.length : 0}`
      ],
      nextAction: 'effective route 계산을 collector 에서 먼저 만들어서 UI 한 곳에서 보이게 하세요.'
    })
  }

  if (nonInteractivePermissions === 'deny' && config?.plugins?.entries?.acpx?.enabled) {
    findings.push({
      id: 'acpx-noninteractive-deny',
      title: 'ACPX nonInteractivePermissions 가 deny 입니다',
      severity: 'medium',
      whyItMatters: '비대화형 경로에서 권한 기대와 실제 실행 결과가 어긋나면 승인 혼선이 반복됩니다.',
      evidence: [
        `plugins.entries.acpx.config.nonInteractivePermissions=${nonInteractivePermissions}`,
        `plugins.entries.acpx.config.permissionMode=${safeString(config?.plugins?.entries?.acpx?.config?.permissionMode)}`,
        `${channelRows.length} channel rows detected from status`
      ],
      nextAction: 'UI 에 effective permission 설명을 붙여서 어떤 경로가 왜 막히는지 먼저 명확히 보여주세요.'
    })
  }

  return findings
}

function buildDashboard(config, statusText) {
  const overview = parseOverview(statusText)
  const securitySummary = parseSecuritySummary(statusText)
  const channelRows = parseChannelRows(statusText)
  const findings = buildFindings({ config, overview, securitySummary, channelRows })
  const counts = countBySeverity(findings)
  const agents = Array.isArray(config?.agents?.list) ? config.agents.list : []
  const bindings = Array.isArray(config?.bindings) ? config.bindings : []
  const plugins = Object.entries(config?.plugins?.entries ?? {}).map(([name, plugin]) => ({
    name,
    purpose:
      name === 'acpx'
        ? 'ACP runtime and coding harness bridge'
        : name === 'brave'
          ? 'web search provider'
          : name === 'browser'
            ? 'browser automation'
            : name === 'telegram'
              ? 'Telegram ingress and messaging'
              : `${name} plugin`,
    exposure: plugin?.config ? Object.keys(plugin.config).join(', ') || 'config present' : 'default',
    state: plugin?.enabled === false ? 'disabled' : 'enabled'
  }))
  const telegram = config?.channels?.telegram ?? {}
  const agentDefaultModel = safeString(config?.agents?.defaults?.model?.primary)
  const toolProfile = safeString(config?.tools?.profile)
  const topBinding = bindings[0] ?? null

  return {
    environmentName: `${os.hostname()} local OpenClaw`,
    updatedAt: new Date().toISOString(),
    summary: [
      {
        label: 'Gateway',
        value: safeString(config?.gateway?.bind),
        detail: safeString(overview.Gateway),
        tone: config?.gateway?.bind === 'loopback' ? 'warning' : 'default'
      },
      {
        label: 'Agents',
        value: String(agents.length),
        detail: `default model ${agentDefaultModel}`
      },
      {
        label: 'Bindings',
        value: String(bindings.length),
        detail: bindings.slice(0, 2).map((binding) => `${binding.match?.channel ?? 'any'} -> ${binding.agentId}`).join(' / ') || 'no bindings'
      },
      {
        label: 'Channels',
        value: String(channelRows.length || Object.keys(config?.channels ?? {}).length),
        detail: channelRows.map((row) => `${row.name}:${row.state}`).join(' / ') || Object.keys(config?.channels ?? {}).join(', ')
      },
      {
        label: 'Plugins',
        value: String(plugins.length),
        detail: plugins.filter((plugin) => plugin.state === 'enabled').map((plugin) => plugin.name).join(', ')
      },
      {
        label: 'Top Risks',
        value: String(findings.length),
        detail: `${counts.high} high, ${counts.medium} medium, ${counts.low} low`,
        tone: counts.high > 0 ? 'danger' : counts.medium > 0 ? 'warning' : 'default'
      }
    ],
    findings,
    gateway: {
      mode: safeString(config?.gateway?.mode),
      bind: `${safeString(config?.gateway?.bind)} / ${safeString(config?.gateway?.port)}`,
      url: safeString(overview.Dashboard),
      approvalMode: `${safeString(config?.plugins?.entries?.acpx?.config?.permissionMode)} / nonInteractive=${safeString(config?.plugins?.entries?.acpx?.config?.nonInteractivePermissions)}`,
      sessionState: safeString(overview.Sessions),
      notes: [safeString(overview.Gateway), safeString(overview['Gateway service']), safeString(overview['Node service'])]
    },
    agents: agents.map((agent) => ({
      name: safeString(agent.name, agent.id),
      role: agent.default ? 'default route candidate' : `workspace ${path.basename(safeString(agent.workspace, '/'))}`,
      model: safeString(agent?.model?.primary, agentDefaultModel),
      tools: [safeString(agent?.tools?.profile, toolProfile), agent?.tools?.elevated?.enabled ? 'elevated' : 'standard'].filter(Boolean),
      policy: agent?.tools?.elevated?.enabled ? 'elevated enabled' : 'standard policy',
      status: agent.default ? 'default' : 'configured'
    })),
    bindings: bindings.map((binding, index) => ({
      name: `binding-${index + 1}`,
      route: `${safeString(binding.match?.channel, 'any')} -> ${binding.agentId}`,
      agent: binding.agentId,
      channel: safeString(binding.match?.channel),
      groupPolicy:
        binding.match?.channel === 'telegram'
          ? safeString(telegram.accounts?.[binding.match?.accountId ?? 'default']?.groupPolicy, safeString(telegram.groupPolicy))
          : 'n/a',
      notes: binding.match?.accountId ? `account=${binding.match.accountId}` : safeString(binding.type, 'default match')
    })),
    channels: channelRows.length
      ? channelRows.map((row) => ({
          name: row.name,
          state: row.enabled === 'ON' ? 'enabled' : row.state.toLowerCase(),
          inbound: row.detail,
          policy: row.name === 'Telegram' ? `dm=${safeString(telegram.dmPolicy)} / group=${safeString(telegram.groupPolicy)}` : row.state,
          notes: row.detail
        }))
      : Object.entries(config?.channels ?? {}).map(([name, channel]) => ({
          name,
          state: channel?.enabled === false ? 'disabled' : 'enabled',
          inbound: `configured channel ${name}`,
          policy: `dm=${safeString(channel?.dmPolicy)} / group=${safeString(channel?.groupPolicy)}`,
          notes: `${Object.keys(channel?.accounts ?? {}).length} accounts`
        })),
    plugins,
    toolPolicy: {
      execSecurity: safeString(config?.tools?.exec?.security),
      approvalFlow: `${safeString(config?.tools?.exec?.ask)} / acpx=${safeString(config?.plugins?.entries?.acpx?.config?.permissionMode)}`,
      workspaceAccess: safeString(config?.agents?.defaults?.workspace),
      riskyPatterns: [
        safeString(overview['Gateway service']),
        `telegram groupPolicy=${safeString(telegram.groupPolicy)}`,
        `tools.profile=${toolProfile}`
      ]
    },
    routing: [
      {
        label: 'Message',
        value: safeString(topBinding?.match?.channel, 'webchat'),
        detail: topBinding?.match?.accountId ? `account ${topBinding.match.accountId}` : 'default incoming route sample'
      },
      {
        label: 'Binding',
        value: topBinding ? `${safeString(topBinding.match?.channel, 'any')} -> ${topBinding.agentId}` : 'no binding',
        detail: topBinding ? JSON.stringify(topBinding.match) : 'binding not configured'
      },
      {
        label: 'Agent',
        value: topBinding?.agentId ?? safeString(agents.find((agent) => agent.default)?.id, 'default agent'),
        detail: 'binding result selects target agent'
      },
      {
        label: 'Model',
        value:
          agents.find((agent) => agent.id === topBinding?.agentId)?.model?.primary ?? agents.find((agent) => agent.default)?.model?.primary ?? agentDefaultModel,
        detail: 'agent primary model or defaults.model.primary'
      },
      {
        label: 'Tools / Plugins',
        value: `${toolProfile} / ${plugins.filter((plugin) => plugin.state === 'enabled').map((plugin) => plugin.name).join(', ')}`,
        detail: 'effective execution surface after routing'
      }
    ],
    nextActions: [
      counts.high > 0 ? 'high severity findings 부터 줄이세요.' : '현재 high severity 는 없습니다.',
      execFileAsync ? 'Refresh Snapshot 으로 현재 상태를 다시 수집할 수 있습니다.' : 'collector runtime 확인이 필요합니다.',
      '다음 단계로는 effective permission matrix 와 config diff 를 붙이면 좋습니다.',
      '지금은 read-only 이므로 수정은 앱 밖에서 하되, 이 화면은 진단용 source of truth 로 쓰세요.'
    ],
    sourceNotes: [
      `config: ${configPath}`,
      'status: openclaw --no-color status',
      `collected: ${new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} KST`
    ],
    statusExcerpt: [
      safeString(overview.Gateway),
      safeString(overview['Gateway service']),
      safeString(overview.Agents),
      safeString(overview.Tasks),
      securitySummary
        ? `security audit: ${securitySummary.critical} critical / ${securitySummary.warn} warn / ${securitySummary.info} info`
        : 'security audit summary unavailable'
    ]
  }
}

async function collectDashboard() {
  const [configText, statusText] = await Promise.all([readFile(configPath, 'utf8'), collectStatusText()])
  const config = JSON.parse(configText)
  return buildDashboard(config, statusText)
}

const server = http.createServer(async (req, res) => {
  if (!req.url) {
    res.writeHead(400)
    res.end('missing url')
    return
  }

  if (req.url === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true }))
    return
  }

  if (req.url !== '/api/dashboard') {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: 'not found' }))
    return
  }

  try {
    const dashboard = await collectDashboard()
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(dashboard))
  } catch (error) {
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
    res.end(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'collector error'
      })
    )
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`OpenClaw Scout API listening on http://127.0.0.1:${port}`)
})
