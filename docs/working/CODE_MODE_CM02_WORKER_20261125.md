# CODE-MODE-HYBRID-01 · CM-02 — 제한 worker(격리 실행기) + MCP façade(읽기 중심)
작성: 2026-11-25 KST · 브랜치 `claude/cm-worker`(claude/cm-core의 CM-01 계약 1.0.0을 합침) · main 병합 없음 · 기본 꺼짐(`CW_CODE_MODE=hybrid-preview`일 때만)
정본 설계: [CODE_MODE_HYBRID_ARCHITECTURE_20261125.md](CODE_MODE_HYBRID_ARCHITECTURE_20261125.md) 2·3·6절 · 계약: [상태표 "CM-01 계약"](CODE_MODE_STATUS_20261125.md) · 위협 모델: [CM-00 4·5절](CODE_MODE_CM00_INVENTORY_20261125.md)

## 1. 무엇이 새로 되나
AI(구독 Claude CLI)가 MCP 도구 네 개(`cm_search`·`cm_describe`·`cm_execute`·`cm_inspect`)만 받고, `cm_execute`로 **짧은 async JS 프로그램 하나**를 보내 그 안에서 조건·반복·여러 읽기·데이터 가공을 한 번에 한다. 프로그램은 격리 worker 안에서만 돌고, 바깥과는 SDK 다섯 가지로만 닿는다:
`capabilities.search(q)` · `capabilities.describe(ids)` · `tools.call(id, args)` → CallResult(계약) · `artifacts.read(handle, {offset, limit})` · `project.inspect()` (+ `console.log`, 8KiB까지).
worker 안 `tools.call`은 **진짜 CM-01 broker**(`cm-broker.cjs` — 등록 ∩ 연결 · run 허락 목록 · schema · 공통 정책 `checkCall` · journal)를 지나 broker의 mcp route = **기존 `ai-mcp.cjs`의 `call()`** 로 간다 → 직접 MCP 길과 같은 정책·같은 세션 상한(MAX_CALLS 120)·같은 기록. runId(`run_…`)·한도·허락 목록은 `broker.createRun`이 만든다. CM-02는 **읽기(effect `read`)만** 허락한다(쓰기는 CM-03).

| 파일 | 역할 |
|---|---|
| `desktop/cm-sandbox.cjs` | 호스트 쪽: 격리 프로세스 띄우기·한도·CPU 감시·벽시계·취소(SIGKILL)·동시 2/줄 8·줄 JSON 검사·SDK 이름 허락 목록 |
| `desktop/cm-sandbox-child.cjs` | 안쪽: QuickJS(wasm) 엔진에 SDK만 넣고 실행 · 메모리/스택/CPU/반환 상한 · 위험 열쇠 버리는 JSON 해석 · 네트워크·파일 모듈 로드 막기 |
| `desktop/cm-facade.cjs` | façade 도구 4개 · broker 위(앱 경로): createRun(읽기 capability만 요청)→call→endRun · 큰 답(>4KiB)은 run 범위 handle · broker 없을 때(단위 시험)의 임시 등록(ASSUMPTION CM02-REG) |
| `desktop/ai-mcp.cjs` | 플래그 켤 때만 façade 도구를 목록에 더하고 `cm_*`를 façade로(그 밖 경로 무변경) |
| `tools/cm-claude-proof.cjs` | 사람 PC의 구독 CLI로 실제 증명(아래 5절) |
| `desktop/cm-sandbox.test.cjs` | 공격·한도·façade·통합 시험 18개 |

## 2. ADR — 격리 기술 결정 (CM-00 5절 후보 비교 → 채택)
| 후보 | 실측/확인 | 판정 |
|---|---|---|
| A. Node `vm` 단독 | 보안 경계 아님(호스트 함수로 탈출 — 기존 patch-control-code 머리말·CM-00 T-04 실측) | 쓰지 않음 |
| B. 별도 Node + `--permission` | 파일 쓰기·다른 파일 읽기·자식 프로세스·worker가 `ERR_ACCESS_DENIED`(시험 14). **네트워크는 Node 22.23이 못 막음**(`--allow-net` 없음 — `node --help` 확인) | 바깥 겹으로 채택 |
| C. B + QuickJS-wasm | `quickjs-emscripten-core` 0.32.0 + `@jitl/quickjs-singlefile-browser-release-sync`가 **이미 app 의존성**(JS-BOX-01, 요청표 9번 USER_APPROVED 11-13) → **새 설치 없음**(CM-00이 "새 설치 필요 → BLOCKED"로 적은 것은 이 점에서 고침). MIT. Node에서 로드 13ms | **안쪽 언어 경계로 채택** |
| D. OS 격리 | Linux: `unshare -rn`(사용자+네트워크 이름공간)이 이 VM에서 됨 → 쓸 수 있으면 자동 사용(시험 14: 1.1.1.1:443 → ENETUNREACH). Windows Job Object/AppContainer는 네이티브 코드 필요 → **BLOCKED**(승인 전) | Linux만 추가 겹 |

채택: **C + B + (Linux) D 일부**, 세 겹.
1. AI 코드는 QuickJS 안에서만 돈다. 그 엔진에는 `require`·`import`·`process`·`fs`·`fetch`·`setTimeout`·env가 **처음부터 없다**(시험 6: `Function('return typeof process')()`·`({}).constructor.constructor(...)`·`import('node:fs')` 모두 없음/거절). 바깥으로는 JSON 글만 나가고 호스트가 다시 해석·검사한다.
2. 그 Node 프로세스는 `--permission`(읽기 = 자기 파일 + QuickJS 세 패키지 폴더만) · `--max-old-space-size=64` · `--disallow-code-generation-from-strings` · **빈 env**(`ELECTRON_RUN_AS_NODE=1`만, Windows는 `SystemRoot`) · 안쪽 파일이 `net/http/https/http2/dgram/dns/tls/child_process/worker_threads/cluster/inspector/vm/fs/module/repl/wasi/v8` 로드와 `process.binding`을 막음(QuickJS가 뚫렸을 때를 위한 심층 방어 — 시험 14).
3. Linux에서 되면 `unshare -rn`로 띄워 네트워크 자체가 없음. **Windows에는 이 겹이 없다** — 네트워크는 1·2겹(엔진에 기능 없음 + 모듈 막기)에만 기댄다(한계 7절).
Electron 안에서는 `findNode`가 고른 node(시스템 node, 없으면 `process.execPath` + `ELECTRON_RUN_AS_NODE=1`)를 쓴다 — **Electron의 `--permission` 지원은 이 VM에 Electron이 없어 미확인(UNVERIFIED, 요청표 CM-T05)**.

## 3. 한도 — 실측(이 Linux VM · Node 22.23.4 · 평균이 아닌 한 번 값)
| 한도 | 값(모델이 못 올림) | 강제 방법 | 실측 |
|---|---|---|---|
| CPU | 2,000ms(엔진이 도는 시간 합, 호스트 답 기다림 제외) | QuickJS 중단 처리기 + **호스트 CPU 감시**(호스트 답을 기다리지 않는 동안 2,000+1,000ms 넘으면 SIGKILL) | `while(true){}` → cpu-limit, 벽 2.16s. 배열 폭증은 GC 때문에 엔진 중단 검사가 6.6~8.2s 늦었음 → 호스트 감시 추가 후 3.1s에 종료 |
| 메모리 | 64MiB(QuickJS 런타임) + Node 힙 64MB | `setMemoryLimit` · `--max-old-space-size` | 40·60MiB 할당 됨 · 70·200MiB → memory-limit(0.3s) |
| 스택 | 256KiB(QuickJS) | `setMaxStackSize` | 512KiB면 Node 스택이 먼저 넘쳐 worker-failed였음 → 256KiB로 stack-limit(0.2s) |
| 반환 | 64KiB(JSON) | 안쪽 + 호스트 재검사 | 200KB → output-too-big |
| 로그 | 8KiB | 안쪽 | 5,000줄 → 8KiB까지만 |
| 호출 | run 120 + 세션 MAX_CALLS 120 공유 | 안쪽·호스트·ai-mcp 세 곳 | maxCalls 3 → 넷째 call-limit |
| 동시 | 2 실행 + 줄 8(넘으면 busy) | 호스트 | 셋째 줄 섬·넷째 busy |
| 벽시계 | 15s(호스트 답 기다림 포함) | 호스트 SIGKILL | 답 안 오는 호스트 → wall-timeout 1.5s(시험 값) |
| 시작 비용 | — | — | 빈 프로그램 벽 163~370ms(프로세스 + wasm 로드, unshare 포함 시 +~150ms) · 3e6 반복 CPU 0.6~0.8s |
CM-00 기준선(patch-control-code vm 격리 프로세스 p50 67ms)보다 시작이 ~3~5배 느리다 — QuickJS wasm 로드 비용. 실행 하나에 여러 읽기를 묶을 때만 이득(CM-07에서 비교).

## 4. 공격 시험 — 실제 실행 결과(`node --test desktop/cm-sandbox.test.cjs` 18/18 통과, ai-mcp.test 등 회귀 0)
| # | 공격 | 결과 | 호스트 |
|---|---|---|---|
| 2 | 무한 루프 | cpu-limit(엔진 중단) | 무변경 |
| 3 | 메모리 폭증(배열·글 두 배·70MiB) | memory-limit 또는 호스트 감시 cpu-limit · "string too long" 거절 | 살아 있음 · 다음 실행 정상 |
| 4 | 깊은 재귀 | stack-limit | 무변경 |
| 5 | 거대 출력·로그 폭주 | output-too-big · 로그 8KiB | 무변경 |
| 6 | require/import/process/fs/net/env/Function 탈출 | 안쪽에 없음 · import 거절 | 무변경 |
| 7 | prototype pollution(`__proto__`·`constructor.prototype` JSON, 안쪽 Object.prototype 오염) | 열쇠가 호스트에 안 옴 · 호스트 답의 `__proto__`도 버림 | `Object.prototype` 이름 목록 그대로 |
| 8 | 모르는 SDK·호출 상한 | unknown-method · call-limit | 무변경 |
| 9 | 취소·같은 runId 재사용·없는 runId 취소 | cancelled(SIGKILL) · bad-run · 거절 | 무변경 |
| 10 | 호스트 답 안 옴 | wall-timeout(SIGKILL) | 무변경 |
| 11 | worker 고장(QuickJS 못 읽음) | worker-failed · 다음 실행 정상 | 무변경 |
| 12 | QuickJS 없음(포장본 등) | runtime-unavailable — 자유 코드 안 엶(설계 6절) | — |
| 14 | 바깥 겹 탐침(같은 플래그) | 쓰기·다른 파일 읽기·spawn·Worker = ERR_ACCESS_DENIED · net/http/dns/fs 모듈 throw · env 0 · (Linux) 네트워크 ENETUNREACH | 파일 안 생김 |
| 16 | 위조 runId(AI가 runId·한도 지정) · 권한 밖 capability(쓰기 `blender.execute_code`) · 위조 handle · 다른 run의 handle · 위조 inspect | 서버 runId로 덮음 · capability-not-allowed(호스트 도구까지 안 감) · bad-handle · run-unknown | 쓰기 도구 호출 0 |
| 17 | ai-mcp 통합(플래그 꺼짐/켜짐, **진짜 broker**) | 꺼지면 cm_ 없음 · 켜면 cm_execute → broker(`run_…`) → 같은 call() → blender_get_scene_info(direct) · 쓰기 `blender.code.execute`는 capability-not-allowed(검색에도 안 나옴) · cm_inspect에 journal | 기록: code-mode·direct·code-mode(쓰기 0) |
| 18 | CM-01 broker 표면 위 façade(가짜 broker) | runId = broker · 허락 밖 거절 · createRun→call→endRun | — |
등급: 진짜 격리 프로세스·진짜 stdio RPC·진짜 MCP 프록시(시험 17·증명 스크립트) / **가짜 Blender·가짜 broker**(실앱·실 broker 아님).

## 5. 실제 Claude 구독 CLI 호출 — **UNVERIFIED**
- 이 클라우드 VM의 `claude` 2.1.332로 `tools/cm-claude-proof.cjs`를 두 번(첫 번째는 증명 스크립트의 spawnSync 교착 결함 — 고친 뒤 한 번) 돌렸으나 둘 다 **CLI 인증 실패**("Authentication error"), 도구 호출 0, usage 0 토큰(비용 0). 이 VM의 CLI는 사람 구독으로 로그인돼 있지 않다 → 실모델 증거 없음. 자동 재시도 안 함.
- 같은 스크립트를 가짜 claude(진짜 프록시 프로세스·JSON-RPC)로 돌리면 PASS(cm_execute code-mode → blender_get_scene_info direct, 값 `["Cube","Light","Camera"]`, capability `blender.scene.inspect`) — **배선 증거일 뿐 실모델 아님**.
- 사람 PC 절차: 요청표 CM-T05.

## 6. Philosophy fit
넓힌 것: AI가 한 번의 프로그램으로 여러 앱 상태를 읽고 가공(조건·반복)할 수 있는 길 — 결과 요약이 아니라 큰 실제 답을 handle로 끝까지 나눠 읽게 함(정직한 추출). 줄인 것: 없음 — 기본 꺼짐이고 기존 직접 MCP 도구·정책·되돌리기는 그대로, 쓰기는 아직 열지 않음(CM-03에서 broker·journal·Undo와 함께). 새 패널·새 그래프 없음.

## 7. 한계·남은 위험
- **Windows 네트워크 겹 없음**: QuickJS(기능 없음) + 모듈 막기뿐. QuickJS/V8 wasm 탈출 취약점이 있으면 그 Node 프로세스는 네트워크를 쓸 수 있다(파일·프로세스는 `--permission`이 막음). Job Object/AppContainer는 네이티브 → BLOCKED.
- **포장본에 QuickJS 파일이 없음**: 포장 스크립트는 `desktop/*.cjs`만 복사 → 포장본에서는 runtime-unavailable(안전하게 꺼짐). 세 패키지(~1.5MB, MIT)를 포장에 넣는 일은 CM-07(Windows 포장)에서.
- Electron `ELECTRON_RUN_AS_NODE` + `--permission` 동작, 시스템 node가 20 이하일 때(`--permission` 이름 다름) — PC 미확인. 실패하면 worker-crashed로 정직하게 실패(자유 코드 안 돎).
- CPU 한도는 "엔진 시간"이며 여러 RPC를 동시에 기다리는 동안 GC 폭주는 벽시계 15s로만 잡힘.
- 앱 경로는 진짜 broker를 씀. broker 없는 `createFacade`(임시 등록 ASSUMPTION CM02-REG)는 단위 시험용으로만 남음. broker는 64KiB 넘는 답을 자르고(큰 결과 handle은 CM-05), façade는 4KiB~64KiB를 handle로 나눠 읽게 함 — 64KiB 넘는 원본은 아직 끝까지 못 읽음(CM-05).
- `patch-control-code.cjs`(Pd `pd_run_code`)는 아직 옛 vm+--permission 격리(CM-00 T-04: env 상속·네트워크). 이 worker로 옮기는 것은 CM-T04 사용자 답(코드로/기능으로) 뒤 CM-04에서 — 지금 손대지 않음.
