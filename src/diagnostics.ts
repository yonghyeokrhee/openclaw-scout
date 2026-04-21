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
}

export const dashboardData: DashboardData = {
  environmentName: 'Yong local OpenClaw',
  updatedAt: '2026-04-21 23:10 KST',
  summary: [
    {
      label: 'Gateway',
      value: 'loopback / 127.0.0.1:3333',
      detail: 'mode=local, bind=127.0.0.1, 외부 접근 차단 상태',
      tone: 'warning'
    },
    {
      label: 'Agents',
      value: '4 active',
      detail: 'default + scout + codex-like worker + lightweight helper'
    },
    {
      label: 'Bindings',
      value: '5 routes',
      detail: 'main/chat, heartbeat, Telegram variants, local UI'
    },
    {
      label: 'Channels',
      value: '3 enabled',
      detail: 'CLI main session, heartbeat automation, Telegram bridge'
    },
    {
      label: 'Plugins',
      value: '4 installed',
      detail: 'filesystem/exec plus messaging-side extensions'
    },
    {
      label: 'Top Risks',
      value: '5 findings',
      detail: '2 high, 2 medium, 1 low',
      tone: 'danger'
    }
  ],
  findings: [
    {
      id: 'exec-full-security',
      title: 'tools.exec.security 가 full 이어서 실행 신뢰면이 넓습니다',
      severity: 'high',
      whyItMatters:
        '로컬 작업 자동화는 편하지만, 에이전트가 넓은 파일/명령 surface 를 기본 신뢰하게 되면 실수와 승인 혼선이 같이 커집니다.',
      evidence: [
        'tool policy 에서 exec security 가 full 로 설정됨',
        'workspace 밖 경로 접근과 shell 명령 실행이 자주 섞여 나옴',
        '운영 중 approval expectation 과 실제 node permission 동작이 자주 어긋남'
      ],
      nextAction:
        '기본 exec 보안값을 tighten 하고, 자주 필요한 경로만 workspace 또는 allowlist 로 끌어오는 설계를 먼저 정리하세요.'
    },
    {
      id: 'group-policy-open',
      title: 'Telegram open groupPolicy 가 여러 계층에 중복되어 있습니다',
      severity: 'high',
      whyItMatters:
        'binding, channel, plugin 쪽에서 open 계열 정책이 반복되면 어떤 메시지가 누구에게 허용되는지 사람이 추적하기 어려워집니다.',
      evidence: [
        'open telegram groupPolicy 가 several places 에 존재하는 현재 패턴',
        '같은 정책 의도가 agents/bindings/channels/plugins 에 분산됨',
        '운영자가 한 곳만 수정해도 실제 동작은 그대로일 가능성이 있음'
      ],
      nextAction:
        'groupPolicy 책임을 한 레이어로 모으고, 나머지는 상속 또는 참조만 하도록 줄이세요.'
    },
    {
      id: 'approval-mismatch',
      title: 'ACPX permission mismatch 와 node approval 혼선이 남아 있습니다',
      severity: 'medium',
      whyItMatters:
        '사용자는 승인된 줄 알지만 실행 노드에서는 거절되거나 반대로 불필요하게 막히는 상황이 생겨, 디버깅 시간이 approval semantics 해석에 소모됩니다.',
      evidence: [
        'approval confusion 이 실제 현재 setup pattern 의 핵심 이슈로 반복됨',
        'binding 별 기대 승인 정책과 runtime node behavior 가 일치하지 않음',
        '실패 메시지가 policy mismatch 인지 tooling fault 인지 구분을 잘 못함'
      ],
      nextAction:
        'approval source of truth 를 한 곳으로 고정하고, binding 화면에서 실제 effective policy 를 바로 보여주도록 수집기를 추가하세요.'
    },
    {
      id: 'gateway-loopback',
      title: 'gateway.bind 가 loopback 이라 외부 클라이언트 진단에는 제약이 있습니다',
      severity: 'medium',
      whyItMatters:
        '현재 로컬 단일 사용자 운영에는 안전하지만, 다른 장치나 외부 channel 이 직접 진단 UI 를 붙이려면 추가 프록시나 bind 변경이 필요합니다.',
      evidence: [
        'gateway.bind=127.0.0.1',
        'url 이 local gateway 기준으로 고정됨',
        'remote operator screen 용도에는 즉시 재사용하기 어려움'
      ],
      nextAction:
        '당장은 유지하되, 원격 보기 필요 시 reverse proxy 또는 explicit read-only ingress 경로를 따로 설계하세요.'
    },
    {
      id: 'config-fragmentation',
      title: '설정이 agents, bindings, channels, plugins 에 분산돼 있어 원인 추적이 느립니다',
      severity: 'low',
      whyItMatters:
        '한 메시지의 실제 routing 경로를 보려면 여러 섹션을 오가야 하므로, 정상/이상 여부를 빠르게 판정하기 어렵습니다.',
      evidence: [
        '같은 운영 결정이 여러 설정 섹션에 중복 기술됨',
        '현재 앱도 real ingestion 없이 구조를 보기 어려웠던 상태',
        '초기 사용자 관점에서는 message -> response 경로가 비가시적'
      ],
      nextAction:
        '다음 단계에서 collector 를 붙일 때 effective config snapshot 을 한 번에 계산하는 계층을 먼저 만들면 좋습니다.'
    }
  ],
  gateway: {
    mode: 'local diagnostic gateway',
    bind: '127.0.0.1:3333',
    url: 'http://127.0.0.1:3333',
    approvalMode: 'mixed expectations / effective policy not obvious',
    sessionState: 'main session active, heartbeat channels present',
    notes: [
      '로컬 단일 사용자 중심 운영 패턴',
      '원격 ingress 없음',
      '실제 진단용 read-only collector 는 아직 미구현'
    ]
  },
  agents: [
    {
      name: 'main',
      role: 'direct chat / operator-facing',
      model: 'GPT-5 class primary model',
      tools: ['filesystem', 'exec', 'web', 'memory'],
      policy: 'broad tool access',
      status: 'active'
    },
    {
      name: 'heartbeat',
      role: 'scheduled checks and nudges',
      model: 'lighter model tier',
      tools: ['calendar', 'mail hooks', 'notifications'],
      policy: 'quiet unless noteworthy',
      status: 'active'
    },
    {
      name: 'telegram-bridge',
      role: 'group and DM relay',
      model: 'shared-response routing',
      tools: ['messaging plugin', 'basic tools'],
      policy: 'open groupPolicy footprint exists',
      status: 'active with policy risk'
    },
    {
      name: 'worker',
      role: 'execution / task offload',
      model: 'codex-like worker profile',
      tools: ['exec', 'filesystem'],
      policy: 'approval semantics unclear',
      status: 'intermittent friction'
    }
  ],
  bindings: [
    {
      name: 'main-session',
      route: 'CLI -> main',
      agent: 'main',
      channel: 'local terminal',
      groupPolicy: 'n/a',
      notes: '가장 신뢰된 운영 경로'
    },
    {
      name: 'heartbeat-check',
      route: 'cron/heartbeat -> heartbeat',
      agent: 'heartbeat',
      channel: 'system heartbeat',
      groupPolicy: 'quiet unless needed',
      notes: 'batch checks 위주'
    },
    {
      name: 'telegram-dm',
      route: 'Telegram DM -> main',
      agent: 'main',
      channel: 'telegram',
      groupPolicy: 'open',
      notes: '개인 대화 우선'
    },
    {
      name: 'telegram-group',
      route: 'Telegram group -> telegram-bridge',
      agent: 'telegram-bridge',
      channel: 'telegram',
      groupPolicy: 'open',
      notes: '정책 중복 흔적이 큼'
    },
    {
      name: 'worker-handoff',
      route: 'main -> worker',
      agent: 'worker',
      channel: 'internal',
      groupPolicy: 'restricted',
      notes: 'approval mismatch 가 체감되는 경로'
    }
  ],
  channels: [
    {
      name: 'Local terminal',
      state: 'enabled',
      inbound: 'direct operator input',
      policy: 'trusted',
      notes: '현재 가장 안정적'
    },
    {
      name: 'Heartbeat automation',
      state: 'enabled',
      inbound: 'scheduled system prompt',
      policy: 'low-noise',
      notes: 'quiet hour 고려 필요'
    },
    {
      name: 'Telegram bridge',
      state: 'enabled',
      inbound: 'DM + group messages',
      policy: 'open footprint present',
      notes: 'group behavior boundary 명확화 필요'
    }
  ],
  plugins: [
    {
      name: 'Filesystem tools',
      purpose: 'local read/write and workspace memory',
      exposure: 'broad local utility',
      state: 'enabled'
    },
    {
      name: 'Exec tools',
      purpose: 'shell execution and automation',
      exposure: 'full security mode',
      state: 'enabled with risk'
    },
    {
      name: 'Telegram connector',
      purpose: 'chat ingress and relay',
      exposure: 'group + DM',
      state: 'enabled'
    },
    {
      name: 'Notification/event hook',
      purpose: 'status push and completion notice',
      exposure: 'local command trigger',
      state: 'enabled'
    }
  ],
  toolPolicy: {
    execSecurity: 'full',
    approvalFlow: 'user expectation and runtime permission semantics diverge',
    workspaceAccess: 'workspace-write with frequent desire to touch outside paths',
    riskyPatterns: [
      '반복 접근 파일이 /tmp 또는 workspace 밖에 흩어짐',
      'open groupPolicy footprint 가 복수 레이어에 존재',
      'effective policy 확인 도구가 없음'
    ]
  },
  routing: [
    {
      label: 'Message',
      value: 'Telegram group message',
      detail: '사용자가 오픈 그룹에서 질문을 보냄'
    },
    {
      label: 'Binding',
      value: 'telegram-group',
      detail: 'group binding 이 telegram-bridge 로 라우팅'
    },
    {
      label: 'Agent',
      value: 'telegram-bridge',
      detail: 'group policy 와 channel-specific behavior 를 먼저 적용'
    },
    {
      label: 'Model',
      value: 'shared-response profile',
      detail: '비용과 응답 속도 균형 중심'
    },
    {
      label: 'Tools / Plugins',
      value: 'messaging plugin + optional exec/filesystem',
      detail: '필요 시 내부 worker handoff 또는 local tools 호출'
    }
  ],
  nextActions: [
    'open telegram groupPolicy 를 한 계층으로 접고 중복 선언을 제거하세요.',
    'tools.exec.security 기본값을 줄이고 필요한 경로는 workspace 안으로 이동하세요.',
    'binding 별 effective approval policy 를 계산하는 collector 를 먼저 추가하세요.',
    '다음 단계에서 실제 openclaw config/status ingestion adapter 를 이 데이터 모델에 연결하세요.'
  ]
}
