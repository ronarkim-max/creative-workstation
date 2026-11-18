# AI 모델 비교 — 같은 네 과제를 로컬 2개·구독 CLI 2개로 (CW-706 · 2026-11-17)

> 사용자 R4-FINISH(11-17 07:59 · 09:11). 이 표는 **메인 세션이 사용자 PC에서 실제로 돌린** `app/tools/ai-real-run.ts` 결과 JSON 9개(`docs/working/evidence/AI-BUILD/`)를 그대로 옮긴 것. 이 문서를 쓴 세션은 모델을 부르지 않음. 등급: real-ai(실제 모델 답) · 관찰은 Node 사본(GPU 셰이더 실제 컴파일 없음).

## 결론(한 줄)
**로컬 4B(qwen3:4b-instruct)·20B(gpt-oss:20b)는 실패, 구독 CLI(Claude Code·Codex)는 성공.** 11-17 아침 판: qwen 1/4 · gpt-oss 0/4 · claude 4/4 · codex 4/4(그중 1개는 문제 남은 채 받아짐). 11-16 판도 같은 방향(qwen 0/4 · gpt-oss 0/4 두 번 · claude 3/4 · codex 4/4).

## 요약 표(과제 4개 × 판)
| 모델 | 길 | 판(KST) | 성공 | 첫 시도 성공(≈A) | 고친 뒤 성공(≈C) | 평균 초 | 주로 막힌 것 |
|---|---|---|---|---|---|---|---|
| qwen3:4b-instruct | 로컬 Ollama | 11-16 22:47 | 0/4 | 0 | 0 | 23 | invalid-expr · bad-alias · 없는 노드 · 모델 오류 |
| qwen3:4b-instruct | 로컬 Ollama | 11-17 08:22 | 1/4 | 0 | 1(outside) | 26 | 같음 |
| gpt-oss:20b | 로컬 Ollama | 11-16 22:55 | 0/4 | 0 | 0 | 119 | JSON이 아닌 답(not-json) |
| gpt-oss:20b | 로컬 Ollama | 11-16 23:02 | 0/4 | 0 | 0 | 79 | invalid-expr · 없는 노드·포트 |
| gpt-oss:20b | 로컬 Ollama | 11-17 08:30 | 0/4 | 0 | 0 | 108 | invalid-expr · bad-alias |
| cli:claude | 구독 CLI | 11-16 23:11 | 3/4 | 3 | 0 | 27 | breath: 이름 붙인 상태가 있는 식을 셰이더로 못 옮김(3번 다 실패) |
| cli:claude | 구독 CLI | 11-17 08:31 | 4/4 | 3 | 1(breath) | 23 | — |
| cli:codex | 구독 CLI | 11-16 23:15 | 4/4 | 1 | 3 | 51 | 첫 답 invalid-expr → 고쳐짐 |
| cli:codex | 구독 CLI | 11-17 08:35 | 4/4(1개 문제 남음) | 1 | 3 | 52 | outside: 끊긴 출력이 남은 채 받아짐 |

- "첫 시도 성공" = 고치기 없이 첫 답이 검사·관찰을 통과(마스터 플랜 CW-706의 **A 기본+도구**에 가장 가까움). "고친 뒤 성공" = 관찰·검사 문제를 돌려주고 다시 받아 통과(**C +관찰·기술 수리**에 가장 가까움). 고치기가 실제로 이득을 냈음: codex 11-16 판 3개, claude 11-17 breath, qwen 11-17 outside.
- 모든 판 **바깥 보냄 0 · 읽음 0**(world = 연결된 바깥 앱 없음) — TD/Max/Blender/Live로 실제 쓰기·읽기는 이 표가 보이지 않음.
- 발명(새 식 법칙): 받아진 과제마다 1 — 구독 CLI 두 모델 모두. 로컬은 qwen 11-17 outside 1개뿐.

## 과제
- breath: 소리와 빛이 같이 숨쉬기 · swarm-skin: 입자 → 3D 떨림 → 낮은 소리(매체 순서 강제 아님) · new-law: 새 상태 식 법칙 하나를 그림으로 · outside: 바깥 값이 있으면 쓰고, 없으면 앱 안에서.

## 판별 원자료

**qwen3:4b-instruct** · `real-run-2026-11-16T13-47-57-098Z.json` · route local-ollama 127.0.0.1:11434 · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 0, "successRate": 0, "repairsTotal": 8, "fixedByRepair": 0, "msAvg": 22819}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | FAIL | model-error | 3 | 2 | 30 | hallucinated-node, invalid-expr | model-error | 0 | 0 | 0/0 |
| swarm-skin | FAIL | retries-exhausted | 3 | 2 | 29 | invalid-expr, bad-alias, not-expr-node | invalid-expr | 0 | 0 | 0/0 |
| new-law | FAIL | retries-exhausted | 3 | 2 | 17 | disconnected-output | hallucinated-node, bad-alias | 0 | 0 | 0/0 |
| outside | FAIL | retries-exhausted | 3 | 2 | 15 | invalid-expr | bad-alias | 0 | 0 | 0/0 |

**gpt-oss:20b** · `real-run-2026-11-16T13-55-53-843Z.json` · route local-ollama 127.0.0.1:11434 · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 0, "successRate": 0, "repairsTotal": 5, "fixedByRepair": 0, "msAvg": 119108}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | FAIL | no-progress | 2 | 1 | 132 | not-json | not-json | 0 | 0 | 0/0 |
| swarm-skin | FAIL | retries-exhausted | 3 | 2 | 135 | not-json | not-json | 0 | 0 | 0/0 |
| new-law | FAIL | no-progress | 2 | 1 | 105 | not-json | not-json | 0 | 0 | 0/0 |
| outside | FAIL | no-progress | 2 | 1 | 104 | not-json | not-json | 0 | 0 | 0/0 |

**gpt-oss:20b** · `real-run-2026-11-16T14-02-21-082Z.json` · route local-ollama 127.0.0.1:11434 · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 0, "successRate": 0, "repairsTotal": 8, "fixedByRepair": 0, "msAvg": 79289}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | FAIL | retries-exhausted | 3 | 2 | 97 | invalid-expr | not-json | 0 | 0 | 0/0 |
| swarm-skin | FAIL | retries-exhausted | 3 | 2 | 81 | invalid-expr, hallucinated-node | hallucinated-node, invalid-expr | 0 | 0 | 0/0 |
| new-law | FAIL | retries-exhausted | 3 | 2 | 59 | invalid-expr | invalid-expr, wrong-port-direction | 0 | 0 | 0/0 |
| outside | FAIL | retries-exhausted | 3 | 2 | 79 | invalid-expr | invalid-expr, hallucinated-port | 0 | 0 | 0/0 |

**cli:claude** · `real-run-2026-11-16T14-11-39-218Z.json` · route subscription-cli cli:claude · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 3, "successRate": 0.75, "repairsTotal": 2, "fixedByRepair": 0, "msAvg": 26983}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | FAIL | retries-exhausted | 3 | 2 | 68 | invalid-expr | invalid-expr | 0 | 0 | 0/0 |
| swarm-skin | OK | accepted | 1 | 0 | 11 | — | — | 1 | 0 | 0/0 |
| new-law | OK | accepted | 1 | 0 | 12 | — | — | 1 | 0 | 0/0 |
| outside | OK | accepted | 1 | 0 | 17 | — | — | 1 | 0 | 0/0 |

**cli:codex** · `real-run-2026-11-16T14-15-03-228Z.json` · route subscription-cli cli:codex · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 4, "successRate": 1, "repairsTotal": 3, "fixedByRepair": 3, "msAvg": 50756}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | OK | accepted | 2 | 1 | 73 | invalid-expr | — | 1 | 0 | 0/0 |
| swarm-skin | OK | accepted | 1 | 0 | 27 | — | — | 1 | 0 | 0/0 |
| new-law | OK | accepted | 2 | 1 | 49 | invalid-expr | — | 1 | 0 | 0/0 |
| outside | OK | accepted | 2 | 1 | 54 | invalid-expr | — | 1 | 0 | 0/0 |

**qwen3:4b-instruct** · `real-run-2026-11-16T23-22-47-776Z.json` · route local-ollama 127.0.0.1:11434 · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 1, "successRate": 0.25, "repairsTotal": 8, "fixedByRepair": 1, "msAvg": 26345}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | FAIL | model-error | 3 | 2 | 36 | hallucinated-node, invalid-expr | model-error | 0 | 0 | 0/0 |
| swarm-skin | FAIL | retries-exhausted | 3 | 2 | 33 | invalid-expr, bad-alias, not-expr-node | invalid-expr | 0 | 0 | 0/0 |
| new-law | FAIL | retries-exhausted | 3 | 2 | 20 | disconnected-output | hallucinated-node, bad-alias | 0 | 0 | 0/0 |
| outside | OK | accepted | 3 | 2 | 16 | invalid-expr | — | 1 | 1 | 0/0 |

**gpt-oss:20b** · `real-run-2026-11-16T23-30-00-013Z.json` · route local-ollama 127.0.0.1:11434 · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 0, "successRate": 0, "repairsTotal": 8, "fixedByRepair": 0, "msAvg": 107990}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | FAIL | retries-exhausted | 3 | 2 | 142 | invalid-expr | invalid-expr | 0 | 0 | 0/0 |
| swarm-skin | FAIL | retries-exhausted | 3 | 2 | 111 | hallucinated-node, invalid-expr | not-expr-node | 0 | 0 | 0/0 |
| new-law | FAIL | retries-exhausted | 3 | 2 | 77 | invalid-expr | invalid-expr | 0 | 0 | 0/0 |
| outside | FAIL | retries-exhausted | 3 | 2 | 102 | invalid-expr, bad-alias | bad-alias | 0 | 0 | 0/0 |

**cli:claude** · `real-run-2026-11-16T23-31-32-437Z.json` · route subscription-cli cli:claude · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 4, "successRate": 1, "repairsTotal": 1, "fixedByRepair": 1, "msAvg": 23008}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | OK | accepted | 2 | 1 | 42 | invalid-expr | — | 1 | 0 | 0/0 |
| swarm-skin | OK | accepted | 1 | 0 | 16 | — | — | 1 | 0 | 0/0 |
| new-law | OK | accepted | 1 | 0 | 16 | — | — | 1 | 0 | 0/0 |
| outside | OK | accepted | 1 | 0 | 18 | — | — | 1 | 0 | 0/0 |

**cli:codex** · `real-run-2026-11-16T23-35-00-803Z.json` · route subscription-cli cli:codex · paidApi none · world {'td': None, 'blender': None, 'max': None, 'ableton': None} · totals {"tasks": 4, "succeeded": 4, "successRate": 1, "repairsTotal": 4, "fixedByRepair": 3, "msAvg": 51950}

| 과제 | 결과 | 멈춘 이유 | 부름 | 고침 | 초 | 처음 실패 | 남은 문제 | 새 법칙 | 바로잡음 | 바깥 보냄/읽음 |
|---|---|---|---|---|---|---|---|---|---|---|
| breath | OK | accepted | 2 | 1 | 84 | invalid-expr | — | 1 | 0 | 0/0 |
| swarm-skin | OK | accepted | 1 | 0 | 25 | — | — | 1 | 0 | 0/0 |
| new-law | OK | accepted | 2 | 1 | 43 | invalid-expr | — | 1 | 0 | 0/0 |
| outside | OK | accepted-with-problems | 3 | 2 | 56 | disconnected-output | disconnected-output | 1 | 1 | 0/0 |


## 정직한 한계(이 표가 말하지 않는 것)
- **B(+문서·기술 묶음) 갈래와 TEST 01 TD·02 Max DSP·03 Blender·04 Max↔TD 과제는 안 돌림.** 마스터 플랜 CW-706의 A/B/C 전체는 아직 아님 — 이 표는 '모델 간' 비교 + A≈첫 시도/C≈고친 뒤.
- Node 사본 관찰: GPU 셰이더 실제 컴파일·실제 소리 장치 없음(근사 관찰). 앱 화면에서 실제 모델로 채택→화면·소리가 바뀐 것은 이 표의 증거가 아님.
- 토큰·구독 사용량: 다리가 알려 주지 않아 unknown. 시간은 실제 벽시계 ms.
- 과제 4개 · 판 1~3번 — 작은 표본. 같은 모델도 판마다 달랐음(claude breath 실패→성공, qwen 0→1).
- codex 11-17 outside는 'accepted-with-problems'(끊긴 출력 남음) — 성공으로 세되 문제를 그대로 적음.

## 이 표로 한 것
- CW-707: 로컬이 실패로 멈추면 **사람이 한 번 눌러** 구독 CLI로 같은 요청을 다시 시도하는 단추(`app/src/app/ai-retry.ts`·`ai-retry-offer.tsx` · 자동 아님 · 사용량 표시 · 실행 기록에서 두 시도가 이어짐).
- 자동 고르기 기본(ASSUMPTION AI-AUTO-LOCAL '로컬 먼저')은 사용자 결정이라 **안 바꿈** — 바꿀지는 `USER_ACTION_QUEUE.md` 'N?' 줄.
- **11-18 사용자 결정 "구조 짓기만 Claude Code (권장)" → AI-AUTO-PLAN-CLI 구현**: 구조 짓기(plan) 자동 기본 = Claude Code CLI(위 표 4/4). 식·코드·설명 역할은 로컬 먼저 그대로. Claude Code CLI가 없는 컴퓨터는 예전 순서(가장 큰 Ollama → 구독 CLI)로 넘어가고 'AI 모델' 칸 까닭 글에 "Claude Code CLI 없음 → …"이 보임. 'AI 모델' 칸을 연 적이 없어도(찾기 전) 적용됨(CLI가 있는지만 한 번 봄). 사람이 고른 모델·기본 모델이 언제나 먼저. 한계 그대로: 이 표는 네 과제·Node 관찰 — Claude Code가 모든 요청에서 낫다는 뜻 아님. 시험: `desktop/ai-models.test.cjs`(자동 고르기 · 찾기 전 · 배선 — 진짜 CLI는 부르지 않음) · `e2e/ai-models.spec.ts`.
