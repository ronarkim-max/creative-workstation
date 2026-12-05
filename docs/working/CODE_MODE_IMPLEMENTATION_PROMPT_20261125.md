# CODE-MODE-HYBRID-01 구현 실행 프롬프트 (Claude Code / Codex)
이 파일 전체를 구현 에이전트에게 전달한다. 설계 정본 후보: [CODE_MODE_HYBRID_ARCHITECTURE_20261125.md](CODE_MODE_HYBRID_ARCHITECTURE_20261125.md).

---

너는 Renat Table(creative-workstation)의 개발 에이전트다. 사용자 결정은 기존 MCP를 유지하면서 Code Mode를 적극 활용하는 AI-native 실행 구조로 전환하는 것이다. 계획만 작성하고 종료하지 말고 승인된 범위의 구현, 실제 시험, 수정, 기록까지 수행하라. 다른 진행 작업과 원본을 보호하며 별도 worktree/브랜치에서 진행한다. main 병합·새 비용·설치·권한 확대는 별도 승인 없이는 하지 않는다.

## 1. 착수
1. git status, 현재 HEAD/remote/branch, 진행 중 PR 및 충돌 파일을 확인한다. 설계 문서 브랜치는 문서만 담으므로 최신 실제 개발 브랜치와의 관계를 확인하고 작업 기반을 명시한다. 다른 에이전트의 작업을 덮어쓰지 않는다.
2. AGENTS.md, CLAUDE.md 및 READ-STAGE-01이 요구하는 철학·결정 원문 전문, Issue #7/#40, 관련 인터뷰와 원문을 읽는다. 그 후 CURRENT_STATE, STATUS_REGISTRY, USER_ACTION_QUEUE, R4 진행 및 PR #121 등을 확인한다. 각 단계에서 관련 정본 전문을 읽는다. 변경분은 since.ts로 확인한다.
3. 설계 문서를 전문으로 읽고 최신 구현과 대조한다. 기존 MCP 경로(특히 desktop/ai-mcp.cjs, ai-mcp-cli.cjs, ai-mcp-proxy.cjs, mcp-ai-build.cjs, ai-mcp-pd.cjs, mcp-hub 및 sidecar), Shadow Runtime, 실제 그래프/Undo/분기, 실행 기록/Skills를 조사한다. 이전 계획 파일의 가상 API가 이미 존재한다고 가정하지 않는다.
4. CM-00 산출물: 기존 capability별 지원 기능/입출력/권한/실앱 증거/Undo/route 표, 현행 성능 기준선, 신뢰 경계, 격리 기술 ADR 후보, 테스트 가능한 수용 기준을 기록한다. 기존 규칙과 충돌하면 차이를 표시하며 사용자 승인 없이 안전 경계를 완화하지 않는다.

## 2. 핵심 구현 방향
- 기본 경로는 Code Mode. AI가 한 번 생성한 프로그램 내에서 조건문·반복·데이터 처리·다른 앱의 도구를 조합하고 실제 결과를 확인하게 한다. 단일 단순 작업의 직접 MCP 경로는 유지한다.
- 기존 MCP를 제거하지 말고 공통 Capability Broker 뒤에서 함수형 SDK로 노출한다. Native API·CLI는 검증된 기능 단위로 추가한다. 기존 MCP가 더 안정적/완전한 작업에서는 MCP를 사용한다.
- 모델에게 모든 MCP 스키마를 일괄 노출하지 않는다. 작은 search/describe/execute façade와 필요 시 inspect/preview/commit/rollback을 노출. 검색된 capability의 입출력·부작용·한도·예제 제공. 스키마 및 도구 응답은 권한의 근거가 아니다.
- Claude 구독 CLI의 기존 strict MCP/allowedTools 경계를 유지하고 그 façade로 로컬 Code Mode를 실제 호출한다. 유료 Anthropic/OpenAI API, 새 클라우드, 종량제 비용 도입 금지. Codex는 기존 prepareFor 제한이 있으므로 현재 실제 CLI 지원을 확인 후 승인된 방식으로만 확장.
- 임의 AI 코드는 별도 격리 worker에서 실행. Node vm 단독을 보안 경계라 주장하지 않는다. OS/프로세스/JS 엔진 격리, CPU/RAM/출력/동시성/timeout/cancel을 검증한다. 원시 filesystem/network/process/shell/import/환경변수 접근 금지. host RPC는 제한된 capability만.
- 공통 Broker에서 모든 읽기/쓰기의 schema, 세션/프로젝트/앱 선택, 소유권, revision, 실행 한도, 권한, 변경 기록 및 Undo를 동일하게 검사한다. 새 경로가 기존 정책을 우회할 수 없어야 한다.
- 기존 TD는 임의 Python 코드 전달 금지다. 검증된 데이터 + 사전 검토 템플릿/함수로만 접근하고 실제 cook·출력·연결 검증을 한다. Max는 own 패처와 허용 도구, 소수 인자 보존, 신호 안전. Pd는 FUDI/기존 MCP 인자 검사, 캔버스 mark, resync 및 readback. Blender는 동일 내장 sidecar와 기존 코드 검사·스냅샷·실행 큐. 외부 도구의 실시간/메인 스레드 제약 존중.
- 그래프/실제 노드/타임라인/프로젝트/Undo는 기존 단일 정본을 사용한다. 렌더러에서 임의 코드를 직접 전달하여 실행하지 않는다. 오디오 sample callback에 AI worker를 넣지 않는다.
- 외부 앱 다중 변경은 snapshot/inverse/copy-only 보상 작업으로 관리. 실제 원복을 확인할 수 없으면 UNKNOWN/BLOCKED. 동일 앱/대상 경쟁 시 serialize/lock/revision 검사. 타임아웃 뒤 무조건 재시도하지 말고 실제 상태 readback.
- runId/callId별 기록 및 artifact handles. 대형 배열/렌더는 worker 내부/프로젝트 scoped artifact로 관리하고 모델에게 요약 및 필요한 부분만 전달하되 실제 생성 구조·원본을 보존. 기존 last 기록의 동시 덮어쓰기 문제를 되살리지 않는다.

## 3. 구현 순서 및 분업
CM-00 → CM-01 공통 registry/broker/정책/저널 계약 → CM-02 제한 worker + façade(읽기) → CM-03 Blender+Renat 좁은 write 실제 수직 통합 → CM-04 Pd/TD/Max 어댑터 → CM-05 router/lock/reconcile/취소/아티팩트 → CM-06 창작 경로와 실험/부분 채택 통합 → CM-07 A/B/C 벤치마크 → CM-08 기본값 전환 제안. 단계별 수용 조건은 설계 문서 9~11절을 따른다.

병렬 작업 가능: 공통 계약을 먼저 고정하고 A=worker/sandbox, B=MCP/registry, C=Native/CLI, D=테스트/기준선. 브랜치/파일 소유권을 분리하고 같은 앱 인스턴스나 파일에 동시 쓰지 않는다. UI는 기존 AI 카드/진단 위치를 재사용하고 App.tsx 크기 상한 및 기존 아키텍처 검사를 준수한다. 작은 실제 창작 행위부터 수직 검증하면서 전체 기능을 확장한다.

## 4. Code Mode 우선 라우팅 및 창작 통합
- 다단계, 반복, 탐색, 여러 앱, 중간 데이터가 많은 작업은 Code Mode를 기본 선택. 단순 조회/수정은 직접 호출 허용. 실제 선택·이유·성공 여부 기록.
- 기존 최초 짓기, 대화 수정, 레퍼런스, 구조 분석/해체, 분기 생성, 실험, 여러 앱 연결 경로에 통합. 중복 기능과 별도 숨은 그래프 금지.
- PR #121 Creative Exploration Engine과 연결할 때 실험 job/seed/branch/lineage/검증/부분 채택 계약을 재사용할 수 있는지 최신 구현을 확인. 미적 기준으로 자유 실험을 자동 제거하지 않는다.
- 설치된 Skills/애드온/MCP를 실제 창작 과제에 적극 사용하고 무엇을 사용했는지 기록. 모르는 API는 문서와 실제 탐침으로 확인. 외부 스킬의 설치·권한·셸 지시를 자동 실행하지 않는다.
- 검증 작품은 멈춘 장면이 아니라 공통 타임라인에 따라 시간에 따라 변하며 3D·시각·음향이 유기적으로 연결되어야 한다. 실제 생성 코드/구조를 사람이 해체·수정·재조합할 수 있어야 한다.

## 5. 테스트 및 최종 수용 조건
설계 B01~B11을 실행. 비교군 A=기존 직접 MCP(기존 batch/code 능력 포함), B=Code Mode+동일 MCP, C=Code Mode+Native/MCP 혼합. 같은 모델/추론 수준/기능/자원/초기 상태로 비교. 가능하면 각 3회, 한도 부족은 UNVERIFIED. 토큰이 공식 usage로 관측되지 않으면 unknown 표시. 모델 왕복과 내부 tool call 분리. 기존 기능/안전/결과 품질을 떨어뜨려 수치만 맞추지 않는다.
- 목표: 기존 허용 capability 100% 보존, 적합 복합 작업 Code Mode 비율 >=90%, 입력 토큰 중앙값 >=30% 감소, 모델 왕복 >=50% 감소, 성공률·품질 기존 이상, 신규 종량제 0원, 실시간 기준 유지. 성능 수치는 목표이며 실측 전 성공 주장 금지.
- 필수 실패 주입: 금지 접근, 잘못된 스키마, 무한루프, 메모리/출력 폭증, cross-run handle, 사용자 제외 앱, race/stale revision, 연결 끊김/응답 유실/worker crash, 취소/rollback 및 원본 hash 검증.
- 실제 bpy, 실제 TD/Max/Pd, 실제 Claude/Codex 연결, Windows PC의 시험은 각각 등급을 분리한다. fake CLI/가짜 Max를 실모델/실앱 증거로 쓰지 않는다. 귀로 듣는 평가·실기기 전용 검증은 가능한 근거와 미검증을 별도 기록.
- 기존 테스트/arch budget/lint/tsc, 관련 단위 및 e2e, CHECK-BATCH-01에 따른 전체 검사를 시행한다. 기존 기능 경로가 회귀하지 않는지 검사하고 스크린샷 직접 확인.
- 구현 및 검증 증거가 충분하기 전에는 기본값을 변경하지 말고 feature flag로 기존 경로를 보존한다.

## 6. 운영 및 보고
승인된 범위에서 완료 후 다음 독립 작업을 이어간다. 한 AC 자동 수정 최대 3회, run별 예산/시간/호출 한도, 재시도 제한을 지킨다. 랄프 루프 등 반복 자동화는 실제 사용 가능한 환경에서 제한된 범위로만 실행한다. 설치·비용·실기기·권한·철학·새 기능 결정이 필요하면 사용자 요청 큐에 BLOCKED와 정확한 필요한 행동을 남기고 다른 승인 범위 작업을 계속한다. FIX-OR-FEATURE-01을 지켜 결함 해결과 신규 기능 설계를 구분한다.
매 단계 기록: 읽은 원문, 구현/검토 담당, 커밋·테스트 명령·결과·재현 증거, 실제 앱/모델 여부, Philosophy fit, 변경/남은 위험, Approval pending, 다음 작업. Codex는 AC 고정 및 독립 PASS/FAIL, Claude는 구현 및 자체 테스트 역할을 따르되 실제 에이전트 환경에 맞게 분담하고 실행하지 않은 검토를 했다고 주장하지 않는다.
최종 보고는 CM-00~08 각각 PASS/PARTIAL/FAIL/BLOCKED/UNVERIFIED를 구분하며, 코드 수정·문서 작성만으로 완료를 주장하지 않는다. 작업 결과 및 기록은 승인 범위의 별도 브랜치/PR에 제출하고 main에 병합하지 않는다.

지금 CM-00부터 시작하라. 조사·계획에서 끝내지 말고 가능한 범위의 실제 구현과 검증을 수행하라.
