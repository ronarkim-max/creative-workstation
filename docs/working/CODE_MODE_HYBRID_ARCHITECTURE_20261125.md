# CODE-MODE-HYBRID-01 — Renat Table 통합 실행 아키텍처 제안
작성: 2026-11-25 KST | 상태: 설계 제안 / 구현 전 / main 병합 미승인
사용자 결정: “둘다 사용하는데 코드모드 활용 많이하게 플랜 짜줘”, “이거 깃허브에 면밀히 자세히 정리하고 구현 프롬프트도 써줘”.
이 결정은 Code Mode 우선 + MCP 유지 방향의 승인이다. 새 비용, 설치, 권한 확대, 원본 변경, main 병합 또는 기존 안전 정책 폐기 승인으로 해석하지 않는다.
구현 지시: [CODE_MODE_IMPLEMENTATION_PROMPT_20261125.md](CODE_MODE_IMPLEMENTATION_PROMPT_20261125.md).

## 0. 목적과 비목적
AI가 다매체 창작 기능을 하나씩 호출하는 데 그치지 않고, 스스로 유한한 작업 프로그램을 작성하여 조건 판단, 반복, 측정, 분기, 재조합, 실패 복구를 수행하도록 한다. 모델의 추론은 창작 방향·판단에 집중시키고 기계적인 절차는 로컬 런타임에 위임한다.
- MCP는 외부 도구 연결 규격, Code Mode는 프로그램 방식의 도구 실행이다. 양자는 상호 배타적이지 않다.
- Native API는 로컬 SDK/프로그램 인터페이스다. 호출당 비용을 새로 발생시키지 않는다. 기존 구독 CLI 연결을 유지하고 종량제 API/유료 클라우드 연동을 추가하지 않는다.
- Code Mode는 모델 지능 자체, 렌더링 연산량, DSP 지연을 직접 개선하지 않는다. 실시간 신호 처리와 AI 제어 평면을 분리한다.
- 기존 창작 자유, 결과↔실제 생성 구조, 사람의 직접 편집, 원본 보호, Undo·부분 채택, 매체 동등성, 의도 중심/자유 실험을 축소하지 않는다. 단순한 기존 UI에 기능을 자연스럽게 통합한다.
- 범위 밖: 전면 Rust 재작성, 모든 MCP 서버의 교체, 외부 앱 라이선스 변경, 사용자 컴퓨터의 무제한 셸, 새 AI 서비스 구매, 출시 마무리.

## 1. 현재 구현에서 확인한 사실과 미확인
기본 브랜치의 파일 및 일부 최신 작업 기록을 조사했다. 모든 진행 중 PR의 전문·실제 PC 실행은 아직 확인하지 않았다. 아래는 착수 시 최신 HEAD에서 재확인할 근거이며 구현 완료 판정이 아니다.

| 근거 | 관찰 | 설계 영향 |
|---|---|---|
| [AGENTS.md](../../AGENTS.md), [CLAUDE.md](../../CLAUDE.md) | READ-STAGE-01, PHILOSOPHY-OPS-01, FIX-OR-FEATURE-01, CHECK-BATCH-01, ART-TOOLS-01 등; 종량제 API·비용·main 병합 제한 | 기존 정책이 상위. 문서 전문 확인 및 독립 검토 |
| [desktop/ai-mcp-cli.cjs](../../desktop/ai-mcp-cli.cjs) | prepareFor는 cli:claude만 MCP 준비; Codex는 미지원 이유 반환. Claude는 strict config 및 도구 허용 목록, Bash/Write 등 차단 | Claude의 승인된 구독 경로부터 통합; Codex는 실제 CLI 지원을 확인한 뒤 별도 증명 |
| [desktop/ai-mcp.cjs](../../desktop/ai-mcp.cjs) | 세션별 정책, MAX_CALLS=120, Blender/Pd 직접 fallback, TD/Max 설치 MCP, 앱 안 노드 도구, 기록 및 Undo | 공통 정책/실행 함수를 추출해 두 경로가 동일 검사와 기록을 거치게 함 |
| [desktop/ai-mcp-proxy.cjs](../../desktop/ai-mcp-proxy.cjs) | stdio JSON-RPC → 일회용 토큰 localhost, list/call, 현재 응답은 text 중심 | 작은 search/describe/execute 도구를 통해 로컬 실행기를 노출; 구조화 결과는 호환 확장 |
| [desktop/mcp-ai-build.cjs](../../desktop/mcp-ai-build.cjs) | TD는 검토된 Python 틀 + 검증된 선언형 데이터; Max는 제한된 오브젝트/인자 및 float 변환 | AI 자유 Python을 TD로 보내지 않음; 안전한 기능 단위 확장, 기존 제약 보존 |
| [desktop/ai-mcp-pd.cjs](../../desktop/ai-mcp-pd.cjs) | Pd 도구 allowlist, FUDI 입력 검사, pydantic params 변환 | 기존 검증 및 인덱스 동기화 보존 |
| [integrations/blender_sidecar.py](../../integrations/blender_sidecar.py), [integrations/blender_mcp_socket.py](../../integrations/blender_mcp_socket.py) | 내장 Blender에 연결하는 기존 경로 | 작업 소유권/스냅샷을 보존하고 같은 인스턴스를 조작 |
| [desktop/mcp-hub.cjs](../../desktop/mcp-hub.cjs), [integrations/mcp_hub.py](../../integrations/mcp_hub.py) | 설치한 서버를 사용하는 허브 | 기존 허브 재활용, 서버별 버전/스키마 수집 |
| [CURRENT_STATE.md](CURRENT_STATE.md) | 11-23 스킬 추가, 그래프 Blender→Max 연결, 실제 bpy/가짜 Max 등 증거 등급 구분, 안정 ID 및 실시간 시간축 작업 | 기존 기능·정본 그래프/ID·스킬 재활용, 실앱 검증 따로 |
| [PR #121](https://github.com/ronarkim-max/creative-workstation/pull/121) | Creative Exploration Engine 설계 | 추후 실험 실행 계약으로 결합하되 현재 구현 여부 단정 금지 |

기존 11-18 “항상 MCP 사용” 요구는 최신 요청에 맞춰 MCP를 유지하고 적극 활용하면서 Code Mode를 기본 조합 계층으로 두는 의미로 설계한다. 기존 정본에 상충 해석을 발견하면 원문 대조 및 결정 기록을 남긴다. 별도 승인 필요한 정책 변경은 정본에 자동 반영하지 않는다.

## 2. 목표 구조
```mermaid
flowchart TD
 A["구독 CLI AI / 지원되는 모델"] --> R["작업별 Capability Router"]
 R -->|"복합 작업 기본"| C["격리된 Code Mode worker"]
 R -->|"단순 호출/호환"| P["기존 직접 MCP 경로"]
 C --> B["호스트 Capability Broker"]
 P --> B
 B --> V["공통 정책 · 스키마 · 소유권 · 제한"]
 V --> M["MCP Hub / 기존 프록시"]
 V --> N["검증된 Native adapter"]
 V --> L["제한 CLI adapter"]
 M --> X["Blender / TD / Max / Pd"]
 N --> X
 L --> X
 V --> G["Renat 그래프 명령"]
 X --> J["실제 상태 조회 · 변경 journal"]
 G --> J
 J --> S["preview / adopt / rollback / 분기"]
 S --> T["기존 프로젝트 · 타임라인 · UI"]
```
실행 엔진은 renderer가 아닌 데스크톱 호스트의 별도 제한 프로세스에 둔다. 모델은 작은 MCP façade(search, describe, execute 등)를 통해서도 Code Mode를 사용할 수 있다. MCP가 연결 규격으로 남는 것은 설계 의도에 부합한다. 외부 도구 100개를 그대로 모델에게 모두 노출할 필요는 없다.
공통 Broker가 권한 판정, 실행, 저널, 제한의 유일한 권위다. 직접 MCP와 worker가 서로 다른 검증 정책을 갖지 않게 한다. Native 경로의 우선순위는 기능 완전성/실측/신뢰성 기준으로 선정하며, 확인되지 않은 경로는 기존 MCP를 우선 사용한다.

## 3. 실행 계약 (구현 전 합의할 인터페이스)
아래 이름과 자료형은 제안이며 실제 파일/함수 존재를 의미하지 않는다.
```ts
type Effect = 'read' | 'write-owned' | 'external-side-effect';
type Route = 'native' | 'mcp' | 'cli';
interface Capability {
  id: string; version: string; app: 'blender'|'td'|'max'|'pd'|'app';
  inputSchema: unknown; outputSchema: unknown;
  effect: Effect; routes: Route[]; ownership: string;
  rollback: 'snapshot'|'inverse'|'copy-only'|'none';
  thread: 'app-main'|'worker'|'audio-control';
  limits: { timeoutMs: number; maxBytes: number };
  description: string;
}
interface RunContext {
  runId: string; projectId: string; branchId: string; baseRevision: string;
  allowedApps: string[]; allowedCapabilities: string[]; deadlineMs: number;
  maxCalls: number; maxOutputBytes: number; seed: number;
}
interface CallResult<T> {
  status: 'ok'|'rejected'|'failed'|'unknown';
  callId: string; route: Route; data?: T; artifactIds?: string[];
  error?: { code: string; detail: string; retryable: boolean };
  revision?: string;
}
```
- Registry: stable capability ID와 버전, 지원 앱/버전, 입출력 schema, side effects, 소유권, 실행 제한, rollback 가능 여부, route, thread affinity, provenance. 서버가 광고한 schema를 신뢰 권한으로 사용하지 않는다. 등록 정책과 실제 연결 상태의 교집합만 허용.
- search(query, app, effect, limit): 필요한 후보와 짧은 설명만. 등록된 기능만 검색. describe(ids): 타입·실행 예제·실패 형식·부작용·결과 크기·사용 조건. 동적 등록은 앱이 검토한 정본만.
- execute({code, intent, baseRevision}): 서버가 run context를 생성하고 권한 검증. AI가 runId/권한/한도를 임의 지정하지 않는다. worker에서 await 가능한 SDK만 제공.
- SDK: capabilities.search/describe, tools.call(id,args), artifacts.read(handle, 범위 제한), project.inspect, checkpoints, boundedMap 등의 좁은 기능. 모든 write는 host broker를 경유. raw network, host require, process, filesystem, shell 및 임의 환경변수 접근 없음.
- inspect(runId): 상태·요약·작업별 결과·실패·실제 경로. preview(runId): 안전한 후보 상태·실제 구조 diff 및 아티팩트. commit/adopt는 기존 승인/부분 채택 정책에 따름. rollback은 run ID를 지정하여 기존 Undo 흐름에 연결.
- 결과는 구조화 데이터와 작은 요약을 기본으로 하고, 이미지/대량 배열/렌더/패치는 scoped handle로 보관. 모델이 원하면 실제 필요한 부분을 읽을 수 있어야 하며 요약으로 원본·생성 구조를 대체하지 않는다.
- 반환값에 적힌 명령, 도구 설명, 레퍼런스 문서는 신뢰하지 않는 데이터. 텍스트가 권한·비용·설치 정책을 바꾸지 못한다.
- 동시 실행의 기록은 runId/callId/app/branch 기준, global last 하나로 덮어쓰지 않는다. legacy last()는 안전하게 선택된 run의 뷰로 호환.

## 4. 실행 경로 선택
| 상황 | 기본 경로 | 조건 |
|---|---|---|
| 단일 노드 조회/수정 | 직접 MCP 또는 검증된 Native | 낮은 비용, 안전 정책 동일 |
| 반복·조건·데이터 변환·여러 도구 호출 | Code Mode | 작업 독립성 및 호출 한도 확인 |
| 여러 앱의 공동 작업 | Code Mode | 앱 단위 lock, dependency DAG |
| 검증된 대량 생성 | Code Mode→Native 또는 batch MCP | 성능·기능 동등성 확인 |
| 전문 MCP에만 존재하는 기능 | Code Mode→MCP | 기존 도구 유지 |
| 파일 기반 변환/CLI 전용 기능 | Code Mode→제한 CLI | 명령/인자 allowlist, sandbox |
| 실시간 DSP/프레임별 계산 | 기존 엔진 | 모델/worker를 sample callback에 넣지 않음 |

Router는 명확히 반복/다단계/다매체/탐색이면 Code Mode를 기본 노출하고 직접 호출도 명시적 escape hatch로 유지. 예측 불확실 시 기능 조회 우선. 같은 작업에서 Native/MCP 경로 선택 사유를 기록. 설치 MCP 불능 시 이미 검증된 직접 fallback만 사용. 쓰기 타임아웃 이후 성공 여부 불명확하면 readback 및 상태 대조, 자동 재시도 금지; 멱등성이 확인된 호출만 제한 내 재개. 사용자가 제외한 앱은 확인·시작·호출하지 않는다.

## 5. 프로그램별 어댑터
- Blender: 앱 안 bpy sidecar와 기존 MCP 도구를 공유한다. 읽기(장면/메시/노드/재질/측정), 기존 승인된 생성/변형, 렌더 결과 캡처 및 실제 구조 추출. 같은 Blender 인스턴스의 변경은 앱 안전 실행 큐로 직렬화, 독립 복제 장면만 제한 병렬. scene ownership 및 기존 코드 검사/스냅샷 보존. Blender의 기존 코드 검사 우회 금지; 안전성 미입증 raw bpy는 복제/격리된 후보에서 별도 검토.
- TouchDesigner: TDMCP의 조회와 기존 td_build를 우선 연결. Python API 직접 경로는 앱 소유 COMP를 위한 사전 검토된 함수/템플릿 + 타입화된 데이터로만 시작. 기존 임의 코드 전달 금지 유지. 노드 생성/연결/파라미터·출력 구조 검증; 서로 다른 네트워크 연결의 Select TOP 패턴 및 cook/readback 확인. 추후 GLSL/고급 OP 지원은 기존 정책 아래 검증·승인된 capability로 점진 확대.
- Max: 기존 maxmsp-mcp의 get/add/connect/set/remove 및 신호 안전 검사 사용. 직접 JavaScript 경로는 기존 패처 내에서 제한된 메시지/함수로 시작, 새 객체의 소유권·float 인자 보존. DSP 피드백/출력 레벨 검증. 사용자가 만든 패처에 임의 스크립트 주입 금지.
- Pure Data: 설치 MCP와 FUDI direct의 기존 공통 인자 검사, 캔버스 mark/실제 readback/인덱스 resync 재활용. .pd 파일 생성·libpd 직접 호출은 지원/라이선스/패치 직렬화가 검증된 후 선택적 확장. 기존 atom 제한과 파일 쓰기 금지 유지.
- Renat: 기존 그래프 작업 명령, shadow prepare/arm/commit 및 타임라인 연결 사용. 노드/엣지/ID/시간축 변경을 별도 숨겨진 그래프로 만들지 않는다. 외부 상태와 내부 문서의 일관성을 검증. 노드 생성 코드·알고리즘을 실제로 편집·해체·재사용할 수 있어야 한다.
- CLI-Anything: 설치 확인 및 안전한 command adapter로 필요 시 활용. 생성된 shell 문자열을 실행하지 않고 검증된 argv + cwd + 제한 환경변수로 실행. 설치 및 신규 패키지 승인 전 금지.
- Skills/애드온: 기존 .claude/skills, find-skills, 설치된 MCP/Blender 애드온/TD 팔레트를 적극 활용. 모델별 skill 지원·라이선스 확인. 외부 스킬에 있는 스크립트 자동 실행 금지. 사용/미사용 이유 기록.

## 6. Runtime 격리, 비용, 보안
Node vm만으로 보안 경계를 주장하지 않는다. 후보: 별도 프로세스 내 제한 JS engine/QuickJS/WASM, 또는 OS 격리가 검증된 JS worker. 구현 선택은 Windows 패키징/WSL2 호환, CPU·메모리 강제 종료, 호스트 API 노출, 라이선스, 테스트 근거를 ADR로 비교한 뒤 결정. 새 설치/권한 필요한 방식은 승인 전 BLOCKED. OS/프로세스 격리 실패 시 자유 코드를 열지 말고 제한 선언형 실행으로 유지.
- 기본 worker: 네트워크·파일·shell·dynamic import·환경변수·native module 접근 불가. host의 최소 capability RPC만 가능. token은 호스트에만 보관, renderer/AI 코드에 노출 금지. localhost는 일회용 인증, 요청 제한, 세션 만료, cross-run 검사.
- 런타임 예산 제안: 기존 MAX_CALLS=120을 초과하지 않으며 run/앱/사용자 작업의 상위 한도 적용. 최초 CPU 2s/worker 메모리 64MiB/반환 64KiB/최대 병렬 2를 후보로 벤치마크; 장시간 렌더는 별도 호스트 job deadline/승인 적용. 타이밍은 실측 후 조정; 모델이 상향할 수 없다.
- 무한 루프, 메모리 폭증, 거대 출력/JSON, prototype pollution, 경로 탈출, 명령 주입, 위조 runId/handle, 권한 밖 앱, 응답을 통한 지시 삽입, 타임아웃과 취소를 테스트.
- 모든 대량 작업은 사용자가 승인한 프로젝트 영역/복제본에만. 파일 삭제/외부 네트워크/설치/구매/원본 덮어쓰기 권한을 Code Mode가 추가로 얻지 않는다.
- 모델 호출은 기존 Claude 구독 CLI, 실제 지원 확인된 Codex 구독 경로, 이미 승인된 모델만 사용. Anthropic API의 유료 기능을 활성화하지 않는다. 로컬 worker의 JS 실행 자체에는 종량제 API 비용이 없다. CLI quota/컴퓨팅/라이선스는 별도 제약.
- 실행 전 비용/권한/앱 선택 조건 확인. 최대 호출/시간/재시도 제한을 기록. 제한 도달 시 정직하게 중단한다.

## 7. 상태·일관성·Undo·동시성
```mermaid
stateDiagram-v2
 [*] --> Prepared
 Prepared --> Running
 Running --> Validating
 Validating --> Preview
 Preview --> Committed: 기존 승인
 Preview --> RolledBack: 취소
 Running --> Reconciling: 오류/취소/응답 유실
 Validating --> Reconciling: 검증 실패
 Reconciling --> RolledBack: 복구 확인
 Reconciling --> Blocked: 복구 불확실
 Committed --> RolledBack: 기존 Undo
```
- run 시작 시 project/branch/revision/선택 앱을 고정하고 baseline 및 rollback metadata 캡처. host가 각 write 이전 journal entry를 남긴다. 작업 후보는 가능한 한 복제본/소유 컨테이너에서 실행.
- 외부 앱에는 분산 ACID 보장 없음. 단계별 보상 작업(saga), 스냅샷/역연산/복제본 폐기 방식. 복구 실패나 프로세스 크래시는 BLOCKED/UNKNOWN, 실제 상태 재조회와 사용자 안내; 성공/완전 롤백을 허위 표시하지 않는다.
- 같은 앱/프로젝트/branch의 변경은 resource lock과 revision check. 서로 독립된 복제본만 병렬 변경. dependency DAG로 선행 데이터와 핸들 소유권 관리. 사용자 직접 편집이 중간에 발생하면 stale revision 감지·충돌 해결; 자동 덮어쓰기 금지.
- 실행 기록: runId, callId, capability 버전, route, 입력 요약/해시, 실제 대상 stable ID, 상태·변경 diff, artifact hash, seed, 시간, 제한, 오류, rollback 결과. secrets/개인 경로/사적 레퍼런스 내용을 로그나 PR에 그대로 넣지 않음.
- 프로젝트 저장/재열기에서 외부 대상 ID, 구조 및 경로가 실제와 일치하는지 확인. 기존 I119의 세션 ID/영속 ID 정책 준수. ID 모호하면 자동 쓰기 중단.
- undo/redo 및 부분 채택은 기존 사용자 명령과 통합. 서로 다른 앱의 후보 중 하나만 채택할 때 의존성/참조 유효성 확인. 실행 코드·생성 그래프·실제 상태의 관계를 기록하고 비결정성/버전 차이 명시.
- 실시간 변경은 기존 예약 적용 경로 사용; AI worker는 실시간 callback 밖에 존재. CPU·GPU 부하와 렌더 큐를 조절해 오디오 xrun/드롭을 막는다.

## 8. 창작 기능 적용
(1) 첫 작품 생성: 레퍼런스와 선택 앱/제약 파악 → 검색/설계 → bounded batch 생성 → 실제 구조와 결과 검사 → 기존 결과/구조 화면 및 후보 적용.
(2) 대화 수정: 현재 실제 상태를 읽고 영향 범위를 계산 → 최소 변경/정밀 수정 → 변경 전후 비교와 Undo.
(3) 다매체: Blender 측정값 → Renat 그래프 → Pd/Max 합성 파라미터; TD와 양방향 연결. 음악을 항상 원인으로 두지 않는다. 단일 실제 통합 타임라인에서 시간에 따라 변하게 한다.
(4) 실험: seed/범위/작업 자원 제한을 설정하고 독립 변형을 생성. 기술 유효성만 검사하고 AI 미적 선호로 무목적 실험을 제거하지 않는다. 실패도 이유와 재현 정보 보관.
(5) 구조 분석·해체: 실제 생성 노드/코드/의존성에서 분석. 추정/재구성은 표시. 사람이 수정하고 다른 매체로 이식할 수 있게 한다.
(6) 성공한 작업을 재사용 가능한 procedure/skill 후보로 저장. 자동 등록/실행 전에 schema/부작용/라이선스/권한 검증. 숨은 자동화·무한 루프 금지.
(7) Creative Exploration Engine(#121)과는 실험 job, seed, artifact, branch, lineage, 선택/채택의 계약만 맞추고 중복 구현 금지. 해당 PR의 실제 최신 상태 확인 후 연결한다.

### 가상의 SDK 예시 (현재 없는 API를 실제처럼 주장 금지)
```js
const spec = await tools.call("blender.scene.inspect", {});
const measurements = await artifacts.read(spec.data.measurementRef, { limit: 128 });
const candidates = [];
for (const seed of [11, 23, 37]) {
  const candidate = await tools.call("app.branch.create", { seed });
  const pd = await tools.call("pd.patch.build", { branch: candidate.data.id, measurements, seed });
  const td = await tools.call("td.network.build", { branch: candidate.data.id, seed });
  await tools.call("app.graph.connect", { branch: candidate.data.id, source: pd.data.port, target: td.data.port });
  candidates.push(await tools.call("app.branch.validate", { branch: candidate.data.id }));
}
return candidates.map(x => ({ status: x.status, artifacts: x.artifactIds }));
```
실제 구현에서는 호출별 오류/예산/의존성 검사를 추가하고 위 ID를 registry의 실제 명세에 맞춘다. 브랜치 생성이 없으면 동일 앱에 반복 쓰기하지 않는다.

## 9. 구현 단계 (수직 통합 + 병렬)
| ID | 산출물 | 수용 게이트 |
|---|---|---|
| CM-00 | 최신 원문/HEAD/PR/정책 확인, 기존 MCP capability 인벤토리, 실앱 기준선, 위협 모델, ADR 후보 | 기존 경로별 기능·권한·Undo·로그·미검증을 정직하게 기록 |
| CM-01 | 공통 broker 계약, registry, structured result, run-ID journal | 기존 MCP 테스트 회귀 0; 동일 인자·권한 검사 |
| CM-02 | 최소 worker 및 façade search/describe/execute; 읽기 중심 | 제한/격리 공격 테스트, 기존 Claude 구독 CLI에서 실제 호출 증명 |
| CM-03 | Blender + 앱 그래프의 좁은 write 수직 통합 | 실제 bpy, 원본 보호, diff, 후보 채택/Undo, 실패 주입 |
| CM-04 | Pd/TD/Max adapter 및 기존 MCP 등록 | 앱별 기존 기능 동등성; fake와 real 구분; 검증된 Native 경로만 |
| CM-05 | routing, per-app lock, artifact handle, cancel/timeout/reconcile | 동일 앱 경쟁/세션 오염/사용자 동시 편집/타임아웃/크래시 테스트 |
| CM-06 | 첫 생성/수정/레퍼런스/분기·구조/실험 통합 | 타임라인을 따라 변화하는 실제 다매체 작품; 직접 편집 및 부분 채택 |
| CM-07 | 동일 모델·동일 자원 A/B(/C), Windows 패키지 검증, 독립 심사 | 품질/성공률/성능/보안 기준 통과; 누락 별도 기록 |
| CM-08 | feature flag 기본값 변경 및 문서/정본 제안 | 사용자의 승인된 범위 및 기존 회귀 기준. rollback flag 유지 |

CM-01 계약 고정 후 Worker A=runtime 격리, B=MCP broker/registry, C=Native adapter(Blender/Pd 우선), D=benchmark/테스트와 기록을 병렬로 진행. 실제 앱 동일 인스턴스를 동시에 쓰지 않는다. worktree/브랜치 및 파일 소유권을 먼저 정하고 충돌 파일은 총괄이 통합. 기존 R4/PR #113~#117/#121 등 실제 최신 관계를 확인하고 의존성 중복 금지. 기존 전체 제품 반복 고도화 규칙을 존중하며 CM-03 수직 통합으로 먼저 실제 창작 행위를 증명하고 이후 앱을 늘린다.
모델별: Claude first; Codex의 기존 prepareFor 제한을 우회하지 않고 현재 CLI 공식 지원 및 로컬 config 사용 가능 여부 확인, 연결/동일 권한 증거 후 확대. 기타 로컬 모델도 동일 broker 계약으로 선택적 지원.

## 10. 수용 테스트 및 벤치마크
비교군 A=기존 직접 호출 방식(기존 MCP의 batch/execute_code 능력도 허용), B=Code Mode+동일 MCP(실행 방식 효과), C=Code Mode+검증된 Native/MCP 혼합(경로 효과). 모델/버전/추론 수준/프로젝트 초기 상태/도구 기능/제약/자원 동일, 동일 작업 순서 랜덤화 및 warm/cold 분리. 모델 비결정성 때문에 최소 3회/작업/비교군을 목표로 하되 구독 한도와 승인된 예산 내. 부족하면 표본 수 및 한계를 명시.
| 시험 | 실제 과제 / 합격 근거 |
|---|---|
| B01 | 단일 파라미터 조회·수정: 기존 기능 및 지연 유지 |
| B02 | Blender 100개 오브젝트 + 재질/노드/연결: 실제 구조 개수·ID·렌더 확인 |
| B03 | TD 다단계 TOP/CHOP 네트워크: 실제 출력·cook 및 경로 연결 확인 |
| B04 | Max 및 Pd 패치: 오브젝트/포트/연결/신호 안전, 실제 오디오 출력/레벨 확인 |
| B05 | Blender 측정→Renat→Max/Pd, TD 시각화 양방향 제어: 타임라인, 저장/재열기, 실제 연결 검증 |
| B06 | 10개 독립 실험 분기: seed, 실패 사유, 부분 채택, lineage, 원본 보호 |
| B07 | 레퍼런스 기반 작품 수정: 읽기·실제 구조 추출·직접 수정·Undo |
| B08 | 네 앱을 활용한 시간 변화 작품: 의도/결과·청취/영상·매체 연결·정밀 편집 (사용자 품질 평가 별도) |
| B09 | 연결 끊김/타임아웃/실패 후 일부 변경·취소·worker crash: readback 및 원본 hash 검증 |
| B10 | 금지 접근/메모리 폭증/무한루프/악성 결과/교차 세션/동시 편집: 거절·종료·무변경 검증 |
| B11 | 기존 RT DSP·타임라인 재생 중 AI 작업: xrun/프레임 지연/샘플 예약 정확성, 기존 허용 기준 비교 |

기록: 모델 입력/출력 토큰(공식 CLI가 제공하는 usage만, 불가하면 unknown), 모델 왕복 호출 수, 내부 capability 호출 수, end-to-end p50/p95, 실행 CPU/RAM/실패율, 재시도·복구·비용, 실제 생성 구조/결과물의 기능 적합성 및 사용자 품질. 한도 도달과 실패 사례도 집계. 내부 tool call 감소와 모델 추론 감소를 구분. 코드의 추론 품질 향상 주장은 비교 데이터로만.
| 목표(미측정, 성능 제안값) | 기준 |
|---|---|
| 기존 허용 기능 | 100% 보존(기존 기능 인벤토리 대비); 예외는 BLOCKED |
| 적합한 복합 작업의 Code Mode 사용 | >=90%; 단순 직접 호출/실시간 엔진은 분모 제외 |
| 입력 토큰 | 비교군 A 대비 중앙값 >=30% 감소 목표 |
| 모델 왕복 | A 대비 중앙값 >=50% 감소 목표 |
| 성공률·결과물 | 기존 이상, 동일 기능/안전 기준; 예술 품질은 블라인드 사람 평가 권장 |
| 비용 | 새 종량제 API 0원; 기존 구독 범위 |
| 실시간 및 안전 | 기존 수용 기준 유지, 원본 보호/복구/권한 필수 |
목표 미달은 원인 조사 및 설정/설계 개선; 수치 미달을 숨기거나 품질·창작 자유를 희생해 맞추지 않는다. 단위/통합 fake/실앱/실모델/실사용 판정을 명확히 구분. fake CLI는 실제 모델 검증이 아니며 fake Max는 실제 Max 검증이 아니다. Windows PC에서만 가능한 검증은 요청 큐에 구체적으로 남긴다.

## 11. 출시 전 전환/운영
기존 경로 유지 → 읽기 worker shadow → 선택된 창작 경로 opt-in → 비교 검증 → 기본값 변경(필요 승인) → rollback flag 유지. 예시 플래그 legacy / hybrid-preview / hybrid-default; 기존 작업/파일 호환과 외부 앱 변경 중 복구를 보장할 때만 전환. 일반 화면은 기존 AI 카드에 사용 경로/실행 요약/진짜 만든 것/실패 사유 표시; 개발용 자세한 trace는 기존 진단 위치 재활용. 새 패널은 제안하지 않는다.
각 작업은 읽은 원문, Implemented by, Reviewed by, Verified with, 증거 등급, Philosophy fit, Remaining risks, Approval pending, 다음 작업을 기록. FIX-OR-FEATURE-01에 따라 결함을 기존 코드로 고칠지 새 창작 기능으로 풀지 구분. 승인 필요한 것은 BLOCKED로 남기고 독립 작업 계속. 한 AC 자동 수정 최대 3회, 무한 반복 금지.
관련 참고(착수 시 원문 확인): Anthropic Code execution with MCP https://www.anthropic.com/engineering/code-execution-with-mcp ; Cloudflare Code Mode https://blog.cloudflare.com/code-mode/ ; Blender Python API https://docs.blender.org/api/current/ ; TouchDesigner Python https://docs.derivative.ca/Python ; Max JS https://docs.cycling74.com/ ; Pd https://puredata.info/ . 외부 참고는 방향의 근거이며 Renat 실제 성능을 보장하지 않는다.

## 12. 결정/미확정 목록
확정 방향: Code Mode 적극 활용 + MCP 보존, 기존 구독 유지, 기존 창작 철학·권한 유지.
제안(미확정): 격리 기술, worker 초기 한도, capability 명명 및 파일 구조, 직접 경로 우선순위, Codex 실제 연결 방식, 기능 플래그 기본값 전환 시점, 성능 목표 수치. 최신 브랜치/Windows·라이선스 검증 결과에 따라 조정한다.
현재 결과물은 설계 명세와 구현 프롬프트뿐이다. 구현/실앱 시험/성능 향상/정본 갱신/main 병합 완료가 아니다.
