# 아직 해결 안 된 것 — 한 장 (OPEN ISSUES)

작성: Claude, 2026-11-07. **색인일 뿐** — 상세는 각 줄의 정본(DECISION_REQUESTS·TASKS·STATUS_REGISTRY·보고서)이 이긴다. 끝나면 이 줄을 지우고 정본을 고친다.

## 1. 사용자 결정 대기 (질문 원문은 `DECISION_REQUESTS.md`)
| ID | 무엇 | 누가 물었나 |
|---|---|---|
| TIMELINE-EDIT-Q | 시간 막대에서 고른 순간을 "편집" = 새 분기 vs 기록 자체 고치기 | loop-d 세션 |
| UNDO-TD-HAND-Q | 앱 실행 취소가 TD에서 손으로 한 조작까지 되돌릴까 | loop-d 세션 |
| ROUTE-UNDO-VALUE-Q | 잇기 되돌릴 때 Blender 값도 되돌릴까 | loop-d 세션 |
| BLENDER-PIC-INTERACT · BLENDER-TD-ONE-WORK | Blender 그림 위 직접 조작 · Blender와 TD를 한 작업물로 | loop-d 세션 |
| main 병합 | PR #43 · #52 · loop-d · #62 | 조건: Windows 실제 확인 뒤 |
| TIMELINE-DRIVEN ASSUMPTION | 식이 정하는 값만 바뀐 순간은 따로 안 남김 — 승인 확인 필요 | loop-d 세션 |
| SHADOW-LATE ASSUMPTION | 준비가 늦으면 기본 = 취소(원본 유지). 문서 19의 기본 후보는 "다음 경계로 연기"였음 — 특정 순간 의도를 지키려 취소로 둠, 연기는 고를 때만 | P4 CW-402 |
| CODE-NODE-Q | 작품 안 **임의 코드 노드**(JS·GLSL·WASM·DSP 컴파일)를 허용할까 — 새 보안 경계. 지금은 바깥에 닿을 수 없는 식 언어만 넣음(P7 CW-703). 권장: 승인하되 첫 판은 브라우저 Worker 안 JS + 시간·메모리 상한 + 네트워크·DOM 없음, 오디오는 AudioWorklet 밖 미리 계산 | P7 CW-703 |
| EFFECT-KINDS ASSUMPTION | effect 선언 7항목(pure·stateful·reads-time·random·external-read·external-write·device-output) | P3 CW-300 |

## 2. 승인됨, 구현 남음 (2026-11-07 "전부 허용할게")
| ID | 상태 | 어디 |
|---|---|---|
| LIB-STORE-Q | **구현됨**(unit·node·e2e·Windows 실행본 켜기). 사용자 PC 실제 확인 남음 | `LIBRARY_STORE_CW204.md` |
| PORT-TOKEN-Q | **구현됨**(node·loopback·fake-sdk). 실제 TD·Blender 확인 남음 — **TD 시작 파일·Blender 자동 시작 다시 설치 필요**(사용자 PC 연결 때 Claude가 함) | `TRUST_BOUNDARY_CW207.md` |

## 3. 사용자 PC에서만 확인 가능 (CW-101~108, 표는 `REAL_APP_CHECKLIST.md`)
- **한 번도 기록 없음**: 소리 1.10·1.11 · Max(CW-106) · 오디오 장치(CW-108) · Windows 버전
- 칸이 비어 있음: 1.1~1.9 · 2.6(조건 안 맞음) · 2.10 · 3.1 · 3.4
- 다른 세션이 스스로 확인만 함(독립 확인 원하면): 1.13 · 2.2~2.5 · 2.7~2.9 · 3.2 · 3.3 · 3.5
- 새로 생긴 확인: CW-206(TD를 멈춘 채 실행 취소 → 다시 켜면 정리) · CW-208(구조 화면 글)

## 4. 기술적으로 열린 것
| 무엇 | 왜 열림 | 정본 |
|---|---|---|
| 포트 가로채기 | PORT-TOKEN으로 닫음(그림 포트 7421·7422) — UDP 신호(OSC·TD/Max 값)는 여전히 인증 없음(값만, 연결을 빼앗지는 못함) | `TRUST_BOUNDARY_CW207.md` |
| 저장소 한도 | 라이브러리는 파일/IndexedDB로 옮김(LIB-STORE). 자동 저장·버전은 여전히 localStorage(약 520만 글자) | `LIBRARY_STORE_CW204.md` |
| MOCK 그림 | MOCK 입자 노드는 여전히 그래프를 안 따름. 실제 입자 시뮬레이션 노드는 따름(P3 CW-305, 예제 `?start=sim`) — 기본 예제를 바꿀지는 미정 | `P3_UCR_SLICE_CW300.md` |
| 시계 섞어 빼기 | `route-runner`가 Date.now 차이로 3초 창(중복 제거용, 시간 측정 아님) — 실측에 쓰면 안 됨 | `P4_TIME_LATENCY_CW400.md` |
| Shadow 적용이 UI에 없음 | 준비→arm→commit은 모델만 — AI 적용 경로 연결은 CW-701 | `P4_TIME_LATENCY_CW400.md` |
| 실제 장치 수치 0개 | 소리 장치 drift·TD/Blender 왕복·xrun 모두 사용자 PC(CW-403/404) | `P4_TIME_LATENCY_CW400.md` |
| TD 전용 가게 5개 | 같은 책임이 나뉨 → P3 실행기 계약 때 | `CONCEPT_MAP.md` |
| 화면 시험 브라우저 판 | 이 클라우드 환경엔 Chromium 1243만 — PR CI(1248)가 최종 | PR #62 CI |
| Windows 실행본 | 이제 PR마다 GitHub Windows가 묶고 켜 봄(`windows.yml`) — TD·Blender·Max·소리 장치는 거기 없어 여전히 사용자 PC | `DEV_CHECKS.md` §8 |
| fake-sdk 한계 | 가짜 TD·bpy·max-api가 진짜와 다를 수 있음 | `DEV_CHECKS.md` §5 |

## 5. 원문에는 있는데 아직 어느 작업에도 안 붙은 것 (REQUIREMENT-GAP 후보)
| 원문 | 내용 | 붙일 곳(제안) |
|---|---|---|
| CORE 아키텍처 §2-B | 결과 조작이 "지금 상태에 한 번 힘"인지 "앞으로의 생성 규칙 변경"인지 구별 | **입자는 P5 CW-501에서 붙임**(소리·3D 남음) |
| CORE 아키텍처 §2-A | AI가 만든 능력(Ability)의 출처·검증 기록 | CW-702·703 |
| Issue #40 인터뷰 7라운드 | AI 적용 "작은 건 바로 / 큰 건 승인 / 실험 중 바로" — 지금은 모두 승인 | CW-701 |
| Issue #40 인터뷰 16라운드 | 결과 화면 직접 만지기(입자 흩뜨리기)와 손동작 자체를 재료로 | 직접 만지기 첫 조각(방향 뒤집기)은 CW-501 · 손동작 자체를 재료로는 CW-605 |
