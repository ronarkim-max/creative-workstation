# 개념 지도 (CONCEPT MAP) — 새 기능은 어느 개념을 넓히는가

품질 감사 Q-25 대응(2026-11-05, Claude 작성). 기능마다 따로 상태·이름·패널이 늘어나면 사람과 AI가 작품 전체의 인과를 따라가기 어렵다.
**새 기능을 만들기 전에 아래 표에서 어느 개념을 넓히는지 먼저 정하고, 같은 책임을 다른 이름으로 또 만들지 않는다.** 기술적 분리(실시간 스레드·보안·자원 격리)가 필요하면 이유를 여기에 적는다.

## 핵심 개념과 그 정본(한 곳)
| 개념 | 정본(코드) | 무엇 | 실행 취소·저장 |
|---|---|---|---|
| 작품 문서 | `model/types.ts` Project · `model/session.ts` 파일 형식(v3, v2는 열 때 옮김) | 노드 그래프(composition, 외부 잇기 포함) + 배치(layout) + 그림 설정(pictures) | 저장 O |
| 명령 | `model/commands.ts` executeTransaction | 문서를 바꾸는 유일한 길(GUI·AI·CLI `tools/cw.ts apply` 공통) | 실행 취소 1번 = Transaction 1개 |
| 기록(실행 취소) | `model/history.ts` DocumentStore | 앱 작품의 실행 취소·다시 실행 | — |
| 외부 기록 | `loop/external-history.ts` + `app/external-edits.ts` makeUnifiedUndo | TD·Blender에 한 일(프로그램이 적용했다고 답한 것만) | 앱 실행 취소와 한 줄로 합침 |
| **무엇이 무엇을 움직이나** | `loop/plan.ts` plan | 그래프 + 외부 잇기를 하나의 인과 그래프로, 노드별 실제 실행자 | 계산(저장 안 함) |
| 조절 신호 계산 | `loop/control-graph.ts` controlAt/traceControl/mapperGain | 연결대로 바람·Mapper·Delay | 계산 |
| 실제 소리 | `loop/fm.ts` fmVoices → `app/audio-engine.ts` | 결과에 이어진 FM 노드마다 목소리 | 소리 켜기는 작품 밖(이 컴퓨터) |
| 구조 판정 | `model/execution.ts` analyzeExecution | 연결이 실행 가능한지(MOCK 판정) | 계산 |
| 포착 | `loop/capture.ts` + `loop/fidelity.ts` | 지나간 순간을 잡기 + 보증 수준 | 라이브러리에 저장 |
| 외부 조각 | `loop/external-fragment.ts` | TD·Blender 구조 스냅숏 + 담긴 것·안 담긴 것 | 라이브러리에 저장 |
| 라이브러리 | `loop/library.ts` + `app/library-hooks.ts` | 잡은 것·조각(이 컴퓨터, 상한 `LIMITS.md`) | 이 컴퓨터에 저장 |
| 버전·병합 | `loop/branch.ts` · `loop/merge.ts` | 갈래 만들기·3-way로 가져오기 | 실행 동안(버전 나무는 저장 안 함) |
| 외부 구조 보기 | `loop/td-structure.ts` structureStores | TD·Blender가 보낸 실제 구조(읽기 전용) + 순간 기록 | 실행 동안 |
| 복구 | `app/recovery.ts` | 자동 저장·직전 작업 | 이 컴퓨터 |

## 같은 책임이 두 곳에 있던 것 (정리함 / 남음)
| 무엇 | 상태 |
|---|---|
| "결과가 읽는 노드" 손 목록(view.ts) ↔ 실제 소리 규칙(fm.ts) | **정리** → `plan` 하나 (341e019) |
| Mapper 세기 식: MOCK 그림(view.ts) ↔ 실제 소리 | **정리** → `mapperGain` 하나 b93182e |
| 옛 한-노드 소리 함수 `fmSettings`·`fmReachesResult`·`resultProducer`(고정 이름, 시험만 씀) | **지움** b93182e |
| 바람: MOCK 그림은 고정 이름 센서 ↔ 실제 소리는 연결대로 | 남음 — MOCK 그림은 A6에서 지움 |
| 외부 잇기가 그래프 밖(`links`) | **정리** — v3에서 그래프 노드·연결, `linksOf`는 읽어 낸 보기 |
| TD 전용 가게 여러 개(tdThumbStore·tdViewStore·tdQualityStore·tdVersionsStore) | 남음 — 외부 프로그램 실행자 계약(BRIDGE-SEMANTICS-01) 때 하나로 |

## 새 기능 점검 질문 (만들기 전)
1. 작품 문서에 들어가나(저장·실행 취소), 이 컴퓨터 설정인가, 실행 동안만인가?
2. 문서를 바꾸면 `executeTransaction`을 거치나? (다른 길 금지)
3. "무엇이 무엇을 움직이나"를 바꾸면 `plan`도 같이 바뀌나? (구조 화면·CLI가 거짓말하지 않게)
4. 이미 있는 개념(위 표)의 한 경우인가? 그렇다면 새 이름·새 가게를 만들지 않는다.
5. 상한이 생기면 `LIMITS.md`, 빌린 것이 있으면 `BORROWING_LEDGER.md`, 결정이면 `STATUS_REGISTRY.md`.
