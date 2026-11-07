# P3 — UCR가 실제로 결과를 만드는 첫 한 바퀴 (CW-300~309)

작성: Claude, 2026-11-07, 브랜치 `cw/p3-p7`(PR #62 위). 상태는 칸마다. 등급을 섞지 않는다.

## 읽은 원문 (source_register 요약)
| 출처 | 위치·판 | 등급 |
|---|---|---|
| CORE_CREATIVE_EXECUTION_ARCHITECTURE "우선 1: 실제 한 바퀴" · DOMINO_CORE_PRUNING_DECISION(CORE 1~3, 시험 A·B) | PR #58 head a056bc9c | FULL_READ |
| Issue #39 ENGINE-01/02(UCR + 분야별 실행기, 아직 보류: 스택·스레드·SLA) · UX-BOUNDARY-02 | Issue #39 본문 | FULL_READ |
| Issue #40 TYPE-01 · STATE-01 · CUT-01 정밀화 · TRAJ-02 · LOOP-01 · AI-MOD-01 · DEFERRED("effect 선언 항목·형식은 구현 때") | Issue #40 본문, DESIGN_CLAUDE_20261103 | FULL_READ |
| "작성형 Replay Contract — REJECTED(effect 선언과 이중 진실)" | DESIGN_CLAUDE_20261103 111행 | FULL_READ |
| UCR_DESIGN_01 · CONCEPT_MAP · 코드(types·execution·control-graph·fm·plan·result-stage·view) | loop-d 9ed4b230 | FULL_READ(해당 부분) |
| 외부: Vicsek et al. 1995(국소 정렬 모형) | 기법 차용 근거 | 원리만(논문 원문 재열람 안 함 — 널리 알려진 모형) |

## 판정
| CW | 판정 | 무엇 | 등급 |
|---|---|---|---|
| 300 | DONE(형식은 v3 안 선택 칸) | TYPE-01 단위·형태(실행 때만 막음, 저장은 안 막음)·태그 열림 · STATE-01 슬롯 + 이어받기 규칙 · effect 선언 → 다시 돌리기 보증은 플래너가 계산. **ASSUMPTION**: effect 항목 7개(pure·stateful·reads-time·random·external-read·external-write·device-output) | unit |
| 301 | DONE | 계획이 편집 즉시 바뀜 · 상태를 거친 되먹임은 막지 않음, Delay 없는 고리는 막고 보존(몰래 펼치지 않음) | unit |
| 302 | PARTIAL | 실행자 = 결과 · 실제 소리 · **실제 입자 시뮬레이션(새)** · MOCK 그림 · TD · Blender · 앱 중계. 공통 init/update/dispose 인터페이스는 아직 코드로 하나가 아님(시뮬레이션은 결과 화면 고리가 만들고 지움). 타입 하나로 묶는 것은 BRIDGE-SEMANTICS 때(TD 가게 5개 통합과 함께) | unit |
| 303 | DONE | 제어 값은 고정 이름이 아니라 그래프대로(100개 랜덤 + 새 바람·Mapper) · 고아 노드 무반영 | unit |
| 304 | CONDITIONAL(G3 · CW-703 뒤) | 지금 있는 것: FM 여러 목소리(audio-sum)·NaN 격리·OfflineAudioContext 측정(AUDIO-REAL-01). 새 DSP 노드가 PCM을 바꾸는 것은 코드 노드(P7) 뒤. 실제 장치는 사용자 | e2e(진짜 Web Audio) |
| 305 | DONE(첫 조각) | **실제 입자 시뮬레이션 노드**: 상태(위치·방향)·결합↔잡음·force는 그래프로. 다른 그래프 → 다른 픽셀, 결과에서 빼면 사라짐(MOCK로 바꿔 그리지 않음). CPU + Canvas 2D — GPU 아님 | unit + e2e-fake + 화면 확인 |
| 306 | DONE(시험 A의 실제 부분) | 예제 `?start=sim`: 바람 → Mapper → 입자 force · **입자 정렬도 → FM 변조** · 입자 그림 → 결과. 화면 시험: 진짜 Web Audio 그래프의 지수 = 기본 × 정렬도, 연결 끊으면 0, 실행 취소. 바람 자체는 여전히 MOCK 신호(seed) | unit + e2e(진짜 Web Audio, 장치 없음) |
| 307 | PARTIAL | 단위 차원 검사·변환 배율·비선형은 Mapping으로(몰래 안 바꿈). 주기 사이 보간·aliasing 측정은 P4 시간 계약 뒤 | unit |
| 308 | DONE(소리·계획) | 편집·실행 취소 뒤 소리 계산·계획이 원래와 같음 · 꺼 보기는 그 노드 기여만 | unit |
| 309 | PARTIAL | 결과에서 빠진 시뮬레이션은 지움(화면 시험) · 화면 메모리 400초 soak(기존). 50회 반복 수정 자원 계수기는 없음 | e2e-fake |

## 이번에 찾은 거짓 표시 2개 (고침)
1. MOCK 입자 노드가 없는데도 plan이 바람·Mapper를 "MOCK 그림이 읽음"이라고 함 → MOCK 입자 노드가 있을 때만.
2. Inspector "빼면 소리가 … 그대로"가 상태(입자)를 거친 소리에 대해 0%를 말함 → "공식으로 비교할 수 없음 — 잠깐 꺼 보기로" (지어내지 않음).

## Philosophy fit
넓힘: 실제 상태를 가진 생성 규칙(입자 결합)이 다른 매체(소리)의 원인이 됨 — 출력 섞기가 아니라 상태 특징 → 변조(CORE 아키텍처 §2-C "단순 출력 mix로 축소 금지"). 고정 메뉴 아님(새 노드는 카탈로그 한 줄, 규칙을 바꾸려면 P7 코드 노드). 줄인 것: 없음. MOCK 입자 노드는 그대로(A6 전 화면 공백 금지).
