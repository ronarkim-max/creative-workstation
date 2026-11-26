# CMO-BTX — Blender Code Mode run = 트랜잭션 하나(32칸 한도를 코드로)
작성: 2026-11-25 KST · Claude(claude/ui-r5 — 18:18에 시작한 서브에이전트 브랜치 claude/cmo-btx는 GitHub에 올라오지 않고 옛 VM과 함께 사라져 이 세션이 처음부터 다시 함) · main 병합 없음

## 사용자 결정(원문 요지 — DECISION_REQUESTS.md 11-25 18:18 2번)
Blender 되돌리기 32칸 한도 → **코드로**: 한도 늘리기 임시방편 금지. Code Mode 실행 단위를 한 트랜잭션으로, 내부 변경 횟수와 사용자 Undo 횟수 분리, 시작 상태 보존·수십~수백 번 변경도 전체 복구. 스냅샷·변경 기록·체크포인트 조합 설계(메모리·저장 효율). 부분 채택·원본 보호·동시 편집 충돌 감지·Ctrl+Z 한 칸 유지. 32·33·100+회·중간 실패·취소·응답 유실 시험. 복구 보장 못 하면 시작 전 제한 또는 안전 중단.

읽은 원문(이 단계): AGENTS.md·CLAUDE.md · PROJECT_VISION·OPEN_CREATIVE·CREATIVE_TECHNOLOGY·CONTINUOUS_CHARTER 전문 · Issue #40 1·2절 · CODE_MODE_OPTIMIZATION 정본 전문 · DECISION_REQUESTS 11-25 · CODE_MODE_STATUS · CM07 BENCH · 코드: integrations/blender_mcp_socket.py·blender_sidecar.py(mcp)·desktop/blender-sidecar.cjs·cm-run-tx·cm-write·cm-broker(revision)·ai-mcp(undoOne)·app cm-blender-port·cm-work.

## 1. 문제(재현)
사이드카 기록(`McpJournal`)은 `execute_code`마다 실행 전 장면 사본(.blend)을 뜨고 `MAX_ENTRIES = 32`를 넘으면 가장 오래된 기록과 사본을 지운다. Code Mode run의 rollback·Ctrl+Z는 "이 run의 첫 기록"으로 되돌리므로, run 안 쓰기가 33번째가 되는 순간 시작 사본이 사라져 **blocked**(복구 불가 — CMO-5 측정: 물체 100개 개별 쓰기 = rollback blocked). 쓰기마다 사본을 뜨는 비용도 큼(100번 2968 ms).

## 2. 설계(고른 것) — run 체크포인트(pin)
| 칸 | 무엇 | 어디 |
|---|---|---|
| **pin** | run 시작 때(lock 다음) 장면 사본 **1개**를 뜸 · `from` = 다음 기록 번호 · 그 run이 쓰는 동안 기록 번호 ≥ from인 쓰기는 **사본을 따로 안 뜨고** 기록(전후 지문·code_sha)만 남김 | `McpJournal.pin` · 사이드카 `mcp pin`(앱 본체만) |
| 내부 변경 | run 안 쓰기 수(기록) — 32칸과 무관, run이 끝날 때까지 기록이 지워지지 않음 · 상한 `MAX_TX_ENTRIES` 5000(닿으면 **실행 전** 거절 = 안전 중단 · 장면 그대로 · pin으로 전부 되돌림) · broker `maxCalls` 120이 보통 먼저 닿음 | `record`·`tx_full` |
| rollback | 기록 사슬 검사(baseline 지문 → 기록마다 before=앞 after → 마지막 after = 지금) + 남의 쓰기(code_sha가 이 run 것이 아님) 검사 → 깨끗하면 `mcp restore <pin>` → readback 지문 = baseline이면 rolled-back, 아니면 blocked(UNKNOWN) | cm-run-tx `rollbackBlender` |
| 채택 | 화면 `cm-commit`이 성공하면 `mcp keep <pin>` → 그 pin = **사용자 Ctrl+Z 한 칸**(run 하나) · Ctrl+Z = 화면 걸음 `cm-blender`가 `mcp restore <pin>`(화면은 채택된 pin만 — 관리자가 `only_kept`를 강제) | cm-run-tx `commit` · cm-work(`where.pin`) · cm-blender-port |
| 사용자 Undo 칸 | 채택한 run의 pin `MAX_KEPT_PINS` 32 — 넘으면 가장 오래된 run의 Ctrl+Z가 "체크포인트 없음"으로 **정직하게 거절**(조용히 틀리지 않음) · 내부 변경 횟수와 따로 셈 | `keep_pin` |
| 정리 | 끝난 run(rolled-back·빈 채택·Blender 후보 없는 미리 보기·이 run 쓰기 없이 남이 바꾼 blocked)의 pin은 바로 지움 · 이 run 쓰기가 남은 blocked는 pin을 남김(사람이 확인 뒤 되돌릴 수 있게) | `dropPin` |
| 시작 전 제한 | pin을 못 뜨면(디스크·열린 pin 4개) **run을 시작하지 않음** · pin을 뜨는 사이 장면이 바뀌면 거절 | `begin` |
| 다른 장면 | pin에 연 사본 경로를 적음 — 다른 장면이 열려 있으면 restore 거절(stale) | `restore` |
| 직접 MCP 부름 | 체크포인트 없는 직접 MCP 기록 칸 = **예전 그대로 32**(한도 안 늘림) | `MAX_ENTRIES` |

고르지 않은 것: ① `MAX_ENTRIES`를 늘림 — 사용자 금지 · 저장 비용도 쓰기 수만큼 늚. ② 쓰기마다 역연산(inverse) 기록 — AI가 쓴 임의 bpy의 역연산을 앱이 만들 수 없음(정직하지 않음). ③ Blender undo stack(`bpy.ops.ed.undo`) — 창 없는 사이드카에선 undo 기록이 보장되지 않고 깊이도 설정값.

## 3. 시험(증거 등급: **진짜 bpy 5.3 모듈 + 진짜 사이드카·관리자 + 진짜 QuickJS worker·broker + 화면 진짜 TS 모듈** — Electron 화면 아님 · 실모델 아님 · Windows 아님)
`CW_BPY_PYTHON=<bpy python> node --test desktop/cm-blender-tx.test.cjs` **10/10**
| 시험 | 결과 |
|---|---|
| 32회 쓰기 → 미리 보기 → 채택 → Ctrl+Z 한 번 | 기록 32 모두 · 열린 pin 1 · 채택 뒤 kept · Ctrl+Z 한 번 = baseline 지문 · 원본·사본 파일 지문 그대로 (run 367 ms) |
| 33회 | 같음 (356 ms) — 예전 코드라면 첫 기록이 지워져 blocked |
| 110회 | 같음 (892 ms — 예전 개별 쓰기 100번 2968 ms·blocked) |
| 중간 실패(40회 뒤 throw) | rolled-back · "체크포인트로 되돌림(이 run 쓰기 40번)" · 열린 pin 0 |
| 취소(50회 뒤 사람이 취소) | rolled-back · readback = baseline |
| 응답 유실(35번째 답 버림) | AI 프로그램은 unknown · 자동 재시도 없음(35번만 보냄) · 답 잃은 것까지 사이드카 기록으로 찾아 함께 되돌림 |
| 사람 동시 편집(broker 검사와 보내기 사이 틈) | 후보가 되더라도 채택 = blocked(stale) · 되돌리기도 blocked(사람 쓰기까지 지워지므로 덮지 않음) · 사람 값 그대로 |
| 화면 권한 | 화면은 열린(채택 전) pin restore 거절 · pin 만들기 거절(앱 본체만) |
| 사이드카 기록 단위(진짜 bpy) | 체크포인트 하나로 300번 변경 → restore = 시작 지문(300번 55 ms · 사본 0개) · 다른 장면 pin 거절 · 상한(시험에서 5로 낮춤)에서 6번째는 실행 전 거절·장면 그대로 · kept 상한 넘으면 오래된 것 정리(그 restore는 not-found) · 체크포인트 없는 직접 기록 = 32칸 예전 그대로 |
회귀: `cm-write.test` 13/13(처음엔 2 실패 = 체크포인트가 정리 안 돼 쌓임 → `dropPin` 고침) · `blender-sidecar.test` 통과 — 셋 합쳐 37/37.

## 4. Philosophy fit · Remaining risks
**Philosophy fit**: 넓힌 것 — AI·사람이 Code Mode로 Blender를 수십~수백 번 고치는 실험(물체 하나씩 다루는 급진 실험 포함)을 해도 시작 상태·Ctrl+Z 한 칸·원본 보호가 지켜짐(되돌리기 자유) · 정직한 판정(복구를 확인 못 하면 blocked, 상한에서 실행 전 멈춤, 오래된 Ctrl+Z는 거절로 말함). 줄인 것: 없음 — 직접 MCP 32칸 그대로, 새 패널·새 기능 없음, 권한 넓히지 않음(화면은 채택된 pin만).
**Remaining risks**: ① **직접 MCP AI 부름(Code Mode 아님)** 은 여전히 32칸 — 한 부름이 33번 넘게 쓰면 그 부름의 AI 카드 되돌리기가 "못 되돌림"(같은 체크포인트를 ai-mcp 부름에도 쓸지는 새 질문 거리 · FIX-OR-FEATURE-01). ② 사이드카가 다시 켜지면 pin(임시 폴더)이 사라짐 → 그 run rollback·Ctrl+Z는 blocked/거절(정직). ③ 기록 사슬 검사는 장면 지문(_describe)에 들어가는 것만 봄 — 지문 밖 변경(예: 지문에 없는 데이터)은 못 알아봄(예전과 같은 경계). ④ Windows·Electron·실모델 미검증(PC P52에서 확인 거리). ⑤ kept pin은 장면 사본 파일 하나씩(큰 장면이면 디스크) — 32개 상한.

## 5. 직접 MCP AI 부름도 체크포인트 하나(2026-11-26 · 사용자 06:0x "코드로 (권장) — 코드 모드 체크포인트 방식을 그대로 씀")
읽은 원문(이 단계): AGENTS.md·CLAUDE.md · PROJECT_VISION·OPEN_CREATIVE·CREATIVE_TECHNOLOGY·CONTINUOUS_CHARTER 전문 · Issue #40 1절 · DECISION_REQUESTS 11-25 18:18·11-26 01:10·06:04~06:10 · 이 문서 1~4절 · 코드: blender_mcp_socket.py(McpJournal)·blender_sidecar.py(mcp)·blender-sidecar.cjs(MCP_SCREEN/INTERNAL)·cm-run-tx·ai-mcp·ai-mcp-cli·ai-mcp-report/line·cm-blender-port·cm-work·undo-group.

**문제(4절 Remaining risks ①)**: Code Mode 밖 직접 길(`blender_execute_code` — 설치한 Blender MCP 또는 앱이 바로)은 쓰기마다 실행 전 사본 + 32칸. 한 부름이 33번 넘게 쓰면 카드 '실행 취소'(`aiMcpUndo` → `undoLast` → 첫 기록 `revert`)가 "그 기록이 없어요"로 **못 되돌림**. 되돌릴 때 사람 편집을 보지 않고 첫 기록으로 덮는 것도 같은 길.

**고친 것(새 엔진·패널·권한 없음 · 화면 그대로 · 32칸 안 늘림)**
| 칸 | 무엇 | 어디 |
|---|---|---|
| 공통 | 기록 사슬·남의 쓰기 가르기(`chainState`)·restore 뒤 readback(`restorePin`)·기록 읽기(`readLog`)를 한 파일로 — Code Mode(`cm-run-tx` runEntries·rollback)와 직접 부름이 **같은 함수** | `desktop/blender-checkpoint.cjs` |
| 부름 시작 | `prepare`가 Blender를 쓸 수 있으면 `mcp pin` 하나(부름 = 거래 하나) | `callCheckpoint.begin` · ai-mcp prepare |
| 부름 안 | 쓰기는 사본 없이 기록만(pin이 덮음) · 보내기 **전에** code_sha를 부름에 적음(답이 사라져도 기록에서 알아봄) | ai-mcp direct |
| 부름 끝 | 성공·실패·취소·응답 끊김 모두(connections `finally`): 이 부름 뒤 기록이 있으면 `keep`(사용자 되돌리기 한 칸 — 답 잃은 쓰기·멈춘 직후 늦게 닿은 쓰기까지) · 없으면 `unpin` · 체크포인트가 사라졌으면(실행기 재시작) 되돌릴 수 없다고 기록 | `callCheckpoint.end` |
| 되돌리기 | 카드 '실행 취소' 한 번 = 부름 하나: 사슬 검사(사람 화면 편집 = 기록 밖 → 덮지 않음) · 남의 쓰기(겹친 다른 AI 부름) → 덮지 않음 · pin 없음 → 거절 · 깨끗하면 `restore` → 지문 = 부름 전일 때만 '됨' | `callCheckpoint.undo` · ai-mcp undoOne |
| 요약 기록 | 남긴 체크포인트의 기록을 한 줄 요약(첫 before·마지막 after·안의 끊김 gaps·code_sha 목록)으로 — 끝난 뒤 32칸에 밀려 사슬 검사를 못 하게 되지 않게 · 다른 열린 pin이 있으면 안 함 | `McpJournal._compact` (keep_pin) |
| 시작 전 제한 | pin을 못 뜨면(디스크·열린 pin 4개) 예전 32칸으로 쓰되 **33번째 쓰기는 실행 전 거절**(안전 중단 — 장면 그대로, 되돌리기 가능) | `callCheckpoint.guard` |

ASSUMPTION AIMCP-OWN: 사이드카 기록은 앱 본체의 AI 길만 씀(화면은 command 불가 — MCP_SCREEN). code_sha를 모르는 기록(같은 부름 안 Code Mode native 쓰기)은 그 사이 Blender를 쓴 **다른 부름이 없을 때만** 이 부름 것 · 겹쳤으면 남의 것(덮지 않음).
ASSUMPTION AIMCP-INSTALLED-SHA: 설치한 Blender MCP는 code를 그대로 넘김(Code Mode mcp 길과 같은 가정) — 바꿔 넘기면 그 기록은 남의 것으로 보여 되돌리기가 거절됨(덮지 않는 쪽).

**시험(증거 등급: 진짜 bpy 5.3 모듈 + 진짜 사이드카·관리자 + 진짜 ai-mcp 다리(prepare → 직접 길 call → finish → undoLast) — 프록시·CLI·실모델·Electron 화면·Windows 아님)**
`CW_BPY_PYTHON=<bpy python> node --test desktop/ai-mcp-btx.test.cjs` **11/11**
| 시험 | 결과 |
|---|---|
| 32·33·110회 쓰기 한 부름 → 카드 '실행 취소' 한 번 | 열린 pin 1 · 기록 n개 모두 pin 아래 · 끝나면 kept · 되돌리기 한 번 = 부름 전 지문 · 원본·사본 파일 그대로 |
| 중간 실패(41번째 글이 바꾸고 예외) | 부름 전 장면(쓰기 41번) |
| 취소(50번째에서 멈춤 + 늦게 닿은 2번) | 멈출 때 kept · 늦은 쓰기까지 함께 부름 전 장면(52번) |
| 응답 끊김(35번째 답 버림 — 사이드카는 실행) | 다시 안 보냄 · 성공 34로 셈 · 되돌리기는 35번 모두 |
| 사람 동시 편집(부름 중 화면 edit) | "기록 밖 Blender 변경 — 덮지 않음" · 사람 값·장면 그대로 |
| 겹친 부름(본래 + Blender 부름 섞여 씀) | 둘 다 "다른 AI 쓰기 — 덮지 않음" · 장면 그대로 |
| 쓰기 없는 부름 | pin 바로 정리 · 체크포인트 밖 쓰기는 예전 사본 기록(32칸 그대로) |
| 체크포인트 못 뜨는 관리자(가짜) | 32번까지 · 33번째 실행 전 거절(사이드카에 안 보냄) · 되돌리기 = 예전 첫 기록 |
회귀: `cm-blender-tx`(진짜 bpy) 10/10 · `ai-mcp`·`cm-write`·`blender-sidecar` 통과(넷 합쳐 52/52) · `node --test desktop/*.test.cjs`(동시 4) 562 중 547 통과·11 실패 → 실패 파일만 혼자 다시(cm-opt-router 10/10 · connections 42/42 · cm-sandbox·integrations·mcp-build-picture·app-work-main — TD 그림 서버 포트 시험 하나만 다른 시험과 포트가 겹쳐 흔들림, 이 변경과 무관한 길) · Python `integrations/tests/run.py`(진짜 bpy) 374 OK(7 건너뜀) · `npm run check:changed` 타입·린트 통과, 단위 실패 1(5초 시간 초과 — 혼자 다시 3/3 통과 · 다른 갈래 TS 변경 묶음).

**Philosophy fit**: 넓힌 것 — AI가 직접 MCP로 Blender를 수십~수백 번 고치는 부름도 시작 장면·되돌리기 한 번이 지켜짐(급진 실험의 되돌리기 자유) · 되돌릴 때 사람 편집·다른 AI 쓰기를 덮지 않음(예전엔 첫 기록으로 덮었음 — 원본·사람 작업 보호) · 못 하면 이유로 말함(정직). 줄인 것: 체크포인트를 못 뜨는 드문 경우 33번째 직접 쓰기를 막음(예전엔 쓰고 나서 되돌릴 수 없었음 — 사용자 결정 "복구 보장 못 하면 시작 전 제한 또는 안전 중단").
**Remaining risks**: ① 되돌리기가 사람 편집 때문에 거절되면 카드에서 "그래도 되돌리기"는 없음(새 기능 거리 — FIX-OR-FEATURE-01로 물을 것) · 카드는 예전처럼 한 번 누르면 '되돌림'으로 표시됨(Blender 줄에 거절 이유). ② 지문(_describe) 밖 변경은 못 봄(4절 ③과 같음) — 애니메이션 물체가 있는 장면에서 프레임 이동이 지문을 바꾸면 기록 밖 변경으로 보여 거절될 수 있음(덮는 쪽이 아니라 거절 쪽). ③ 겹친 부름·같은 부름 안 Code Mode native 쓰기는 AIMCP-OWN 가정. ④ 사이드카 재시작이면 pin이 사라짐(거절 · 정직). ⑤ Windows·Electron·실모델·설치한 Blender MCP 실연결 미검증.

## 6. 되돌리기 거절 이유를 카드에 정직하게(UNDO-WHY-01 · 2026-11-26 · 사용자 09:2x 1번 "코드로 (권장)": 카드에 거절 이유를 정직하게 보인다 · 강제 되돌리기는 넣지 않음)
읽은 원문(이 단계): AGENTS.md·CLAUDE.md · PROJECT_VISION·OPEN_CREATIVE·CREATIVE_TECHNOLOGY·CONTINUOUS_CHARTER 전문 · Issue #40 1절 · DECISION_REQUESTS 11-26 09:15 목록·09:2x 답 · 이 문서 1~5절 · 코드: ai-mcp(undoLast·undoOne)·ai-mcp-cli·blender-checkpoint(undo)·cm-ext-undo·app ai-mcp-report·ai-mcp-line·ai-build-overlay·ai-blend-keep·app-notice.

**문제(5절 Remaining risks ①, 예전부터)**: `undoLast`가 앱마다 결과를 보지 않고 늘 `ok: true`·`undone: true` → 카드 줄 끝이 ' · 되돌림'. Blender가 거절해도(사람 편집·다른 부름 섞임·실행기 재시작으로 체크포인트 사라짐·옛 첫 기록 revert 실패) 화면은 `undoMcpToo` 결과 글을 버렸고, 카드 '실행 취소(빈 작품으로)'는 앱 작품만 되돌린 채 카드를 닫음 · 줄의 '바깥에 지은 것 되돌리기'는 Blender가 거절돼도 '되돌린 3D 장면을 작품에 남김'(onUndone)을 함.

**고친 것(새 패널·새 버튼·강제 되돌리기 없음 · 거절 판정 자체는 5절 그대로)**
| 칸 | 무엇 | 어디 |
|---|---|---|
| 앱마다 결과 | `undoParts` → `[{app, ok, text}]`(TD·Max·Pd·Blender) · `undoOne`(cm-ext-undo가 씀)은 같은 글 목록 그대로 | ai-mcp |
| 되돌릴 기록 없음 | Blender를 고쳤는데 `undo.blender`가 없음(체크포인트가 사라짐 등) → `Blender: 못 되돌림(<blenderNote>)` — 예전엔 조용히 빠져 '되돌림' | ai-mcp undoLast |
| 결과 | `ok` = 다 됨 · `partial` = 일부만 · `parts` · 기록 `undoResult {ok, partial, text}` · 한 번만 해 봄(`undone: true` — 다시 눌러 덮는 길 없음) · 다리 status `applied`/`partial`/`rejected` | ai-mcp · ai-mcp-cli |
| 카드 줄 | 다 됐을 때만 ' · 되돌림' · 아니면 ' · 일부만 되돌림 — …' / ' · 되돌리지 못함 — …'(앱마다 데스크톱 글 그대로 — 무엇이 섞였는지) · 옛 실행본 기록(undoResult 없음)은 예전 그대로 | ai-mcp-report `mcpLineText` |
| 카드 '실행 취소' | 앱 작품을 되돌리고 카드를 닫은 뒤 바깥 결과가 거절·일부면 알림: "앱 작품은 빈 작품으로 되돌렸어요 · 바깥 앱은 일부만 되돌렸어요/되돌리지 못했어요 — <이유>"(앱 작품만 되돌았다고) | ai-build-overlay · `undoOutsideNotice` · app-notice |
| 줄의 '바깥에 지은 것 되돌리기' | Blender 부분이 거절이면 onUndone(되돌린 장면을 작품에 남김)을 안 함 — 장면이 안 돌아갔으니 | ai-mcp-line `blenderBack` |

**시험(처음에 예전 코드로 실패 확인 → 고친 뒤 통과)** 증거 등급: 데스크톱 = 진짜 ai-mcp 다리 + 가짜 관리자(거절·체크포인트 사라짐) / **진짜 bpy 5.3** 사이드카(사람 편집·겹친 부름 거절이 `ok:false`·`undoResult`) · 화면 단위 = vitest(진짜 TS 모듈) · e2e = 진짜 Chromium·진짜 카드·알림 길 + 가짜 데스크톱 다리(e2e-fake) · Electron·Windows·실모델 아님.
- `desktop/ai-mcp.test.cjs` UNDO-WHY-01 3건(일부 거절 · 체크포인트 사라짐 · 다 됨) — 예전 코드 3/3 실패 → 18/18.
- `CW_BPY_PYTHON=… desktop/ai-mcp-btx.test.cjs` 11/11(사람 동시 편집·겹친 부름에 `ok:false`·`undoResult` 단언 더함 — 예전 코드면 ok:true로 실패).
- `app/src/app/ai-mcp-report.test.ts` 7/7(새 2 · 바뀐 2 — 예전 코드 4 실패).
- `app/e2e/ai-mcp-undo-why.spec.ts` 2/2(카드 줄 "일부만 되돌림 — TD: 지움 · Blender: 못 되돌림(…)" · 다시 되돌리기 단추 없음 · '되돌린 장면 남김' 없음 / 실행 취소 뒤 알림) — 예전 화면 코드 2/2 실패(줄 끝 ' · 되돌림') · 스크린샷 직접 확인 · `ai-mcp-line`·`pc-card-mcp-line` 회귀 통과.
- 회귀: `pd-bridge`·`local-models`·`cm-write`·`cm-blender-tx`(진짜 bpy) 통과.

**Philosophy fit**: 넓힌 것 — 정직(앱 쪽 실행 취소와 Blender 쪽 거절이 어긋난 상태를 그대로 말함 · 무엇이 섞였는지 데스크톱 판정 글 그대로) · 사람 편집·다른 AI 쓰기 보호(덮지 않음은 그대로, 거짓 '되돌린 장면 남김'도 안 함). 줄인 것: 없음(새 패널·단추 없음 · 강제 되돌리기 없음 — 사용자 결정).
**Remaining risks**: ① 한 번 해 본 뒤에는 실패한 부분(일시 오류 포함)을 같은 단추로 다시 해 볼 수 없음(예전과 같음 — 다시 해 보기는 '강제'로 보일 수 있어 넣지 않음). ② 실행 취소 알림은 몇 초 뒤 사라짐(카드 줄은 카드가 닫혀 안 보임) — 결과는 데스크톱 기록(aiMcpLast의 undoResult)에 남음 — 다음 부름 전까지. ③ Electron 화면·Windows PC 미확인(PC 확인 거리).
