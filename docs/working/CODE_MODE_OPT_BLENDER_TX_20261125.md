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
