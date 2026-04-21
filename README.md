# OpenClaw Scout

초기 OpenClaw 사용자가 `openclaw.json`, agent routing, model 선택, plugin load, restart 이후 상태를 이해하기 쉽게 보여주는 설치형 scouting UI의 첫 MVP입니다.

## 왜 만들었나

기존 Control UI는 조작은 가능하지만, 아래 질문에 답해주기 어렵습니다.

- 왜 지금 이 agent가 응답했지?
- 왜 exec가 막혔지?
- 왜 docs/skill 경로가 계속 ENOENT지?
- 왜 restart 후에도 문제가 그대로지?
- pairing / allowlist / gateway / plugin 문제 중 어디가 진짜 원인이지?

이 MVP는 그 틈을 메우기 위한 첫 버전입니다.

## 이번 조사에서 확인한 기존 대안

- `TianyiDataScience/openclaw-control-center`
  - observability, hall collaboration, settings insight 중심
  - non-technical operator를 위한 설명형 control center 지향
- `robsannaa/openclaw-mission-control`
  - dashboard, chat, cron, usage, memory, doctor를 브라우저에서 통합
  - thin-layer GUI 철학 강조

둘 다 유용하지만, **초기 사용자용 troubleshooting scout**에 완전히 집중한 도구는 아직 빈틈이 있습니다.

## 이 MVP가 보여주는 것

- 생태계 내 기존 UI 대안 비교
- 실제 로컬 transcript/config에서 뽑은 pain point
- scout형 제품 모듈 제안
- 다음 단계 로드맵

## 실행

```bash
cd /Users/yong/.openclaw/workspace/openclaw-scout
npm install
npm run dev
```

기본 포트: `4317`

## 다음 구현 추천

1. `scripts/collect-openclaw-state.py` 추가
   - `openclaw status`
   - `openclaw plugins list --json`
   - config summary
   - transcript error scan
2. UI에서 JSON ingest
3. 에러 taxonomy
   - docs drift
   - plugin missing
   - pairing / allowlist
   - model/provider auth
   - restart needed vs restart ineffective
4. 이후 plugin 형태로 이식
   - read-only mode 기본
   - 위험 작업은 명시적 opt-in

## 제품 방향

### 버전 A: Local Health Dashboard
상태를 한눈에 보여주는 관제형

### 버전 B: Config Linter / Doctor
문제 구간을 구조적으로 짚는 진단형

### 버전 C: Build Flow Explainer
binding → agent → model → tools → plugin 흐름 설명형

### 버전 D: Guided Fix Recommender
초보자가 바로 따라할 수 있는 복구형

추천은 **B + C + D를 섞은 Scout**입니다.
