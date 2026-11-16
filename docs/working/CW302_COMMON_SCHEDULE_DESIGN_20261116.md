# CW-302 공통 실행 계약 · 공통 시간표 — 설계안 (2026-11-16, Claude 작성 · **승인 전 — 제품 코드 변경 없음**)

사용자 결정(11-16 14:5x, `DECISIONS_CURRENT.md` CW302-DESIGN): "Claude·Codex가 설계안 만들어 가져오기 (권장)" — 설계안(후보 비교·권장안 하나)을 문서로, **승인 전에는 구현하지 않음**.
질문할 때 쓴 말: "TD·Blender·Max·Live·앱 안 소리가 한 작품 안에서 '같은 박자·같은 시각'에 맞춰 도는 공통 시간표(스케줄) 구조".

## 0. 읽은 원문
- 마스터 플랜(PR #61 `MASTER_EXECUTION_PLAN_20261106.md` CW-302 절 전문, `MASTER_SOURCE_CROSSWALK_20261107.md` CW-302 절, `PRODUCT_COMPLETION_BLUEPRINT_20261107.md` W0/W5 줄) · R4 감사 CW-302 줄(`R4_PRECHECK_AUDIT_20261112.md` 107·209·283줄).
- 코드: `app/src/loop/executor-contract.ts`(PK-04 읽어 내는 계약) · `time.ts`(CW-400 시계 이름·짝 맞춤) · `shadow.ts`(CW-402 prepare→arm→commit, SHADOW-TICK-01·SHADOW-LATE-01) · `sched-msg.ts`(EXP-SAMPLE-SCHED-01 v1 예약 메시지) · `music-player.ts`(MUSIC-PRO 3 — 소리 스레드 안 템포 구간·계획) · `adapter-caps.ts`(외부 쓰기 표) · `work-timeline.ts`(RESULT-TIMELINE-01 — TD tree_clock) · `latency.ts`(CW-403 부품별 지연) · `desktop/connections-live-max.cjs`(CWV1: Live tempo·beat·playing).
- 결정: DL-068(RT-01) · DL-069(TIME-01 D+E) · DL-070(LAT-01 D) · DECISIONS_CURRENT 31번(샘플 정확 예약 스위치) · GAP-008(Shadow 늦은 적용 → 다음 경계, ASSUMPTION) · DOMINO-008("여러 시간을 하나의 숫자로 오인하지 않기").

## 1. 원문 범위 — 질문보다 넓다
CW-302 원문(마스터 플랜 그대로):
- **작업명:** 분야별 실행기의 공통 계약
- **구현·검토 범위:** Audio RT, GPU/Video/3D, Event/Control, Sensor/External의 **init/update/read/write/dispose · time unit · state effect · resource cost · error recovery** 계약을 최소 수직 기능에 맞춰 정의한다.
- **완료 수용 조건:** 실제 수행 영역별 특수성을 유지하면서 **동일 Composition에서 스케줄되고** 임시 Mock fallback은 결과에 명시된다.
- **독립 검증 증거:** executor contract tests, unsupported kind, hot reload cleanup, cross-domain connect 음성 테스트.

즉 "같은 박자·같은 시각"(시간표)은 원문의 **time unit + 스케줄** 몫이고, 나머지(생명주기·상태 효과·비용·오류 복구·Mock 명시)도 같은 계약에 들어간다. 이 설계안은 둘을 함께 다룬다. (질문의 말만 보고 시간표만 하면 원문 수용 조건을 못 채움.)

## 2. 지금 있는 것 / 없는 것
| 있음 | 어디 | 한계 |
|---|---|---|
| 노드마다 계산 주인(엔진)·근거 등급·시간 영역(audio-samples·project-beats·video-frames·monotonic-ms·external-clock)·쓰기 권한을 **읽어 내는** 설명 | executor-contract | 설명일 뿐 — 실행기에게 시키는 인터페이스(init/update/…)가 아님 |
| 시계 이름 9개·사건을 시계마다 따로 적음·관측 짝이 있을 때만 선형 맞춤 | time.ts (CW-400) | 맞춘 관계를 실행기 예약에 쓰는 길이 없음 |
| 구조 변경의 준비→경계 arm→commit, 늦음 정책 defer/cancel/asap | shadow.ts (CW-402) | 경계가 **앱 결과 바퀴(1/30초)·작품 위치**뿐 — 외부 앱 박/프레임 경계 없음 |
| 샘플 정확 예약 v1(목표 프레임·epoch·그래프 판·늦음 정책·결과 상태 8가지) | sched-msg · sched-worklet (31번) | 앱 소리 한 경로(FM 변조)만 |
| 소리 스레드 안 템포 구간(tick→frame)·편집 다음 블록 | music-player (MUSIC-PRO 3) | 음악 편집기 안에서만 — 작품 결과의 다른 엔진과 박을 나누지 않음 |
| Live 템포·박·재생 받기(CWV1) · TD tree_clock(작품 시간 = TD가 셈, 앱은 seek·rate만) · Blender frame | connections-live-max · work-timeline | 서로 다른 시계를 같은 작품 시간으로 묶는 규칙 없음 · Ableton Link 미사용 |

**없는 것(CW-302의 남은 몫):** (a) 실행기 생명주기 인터페이스 (b) 작품 하나의 시간축과 엔진별 시계 사이의 대응 (c) 그 시간축 위에서 여러 엔진에 같은 순간을 예약·확인 (d) Mock/대체 실행을 결과에 표시하는 공통 자리.

## 3. 바깥 조사(짧게)
- **Ableton Link**: 네트워크의 참가자들이 **템포·박 위치(beat timeline)·위상(quantum 단위)**을 서로 맞추는 세션 — 주인 없이 대등, 각자 자기 시계(호스트 마이크로초)에서 박을 계산하고 출력 지연은 각자 보정. 시작/정지 동기는 선택. 박만 맞추고 절대 시각·프레임은 다루지 않음. 출처: [Ableton Link](https://ableton.github.io/link), [Link.hpp](https://hackage-content-origin.haskell.org/package/tidal-link-1.0/candidate/src/link/include/ableton/Link.hpp).
- **TouchDesigner**: Ableton Link CHOP으로 Link 세션의 박·마디·템포를 받음. 출처: [Ableton Link CHOP](https://docs.derivative.ca/Ableton_Link_CHOP). 여러 대 프레임 맞춤은 synchroFrame 계열(출처: [synchroFrameOut](https://derivative.ca/UserGuide/Palette:synchroFrameOut)).
- **Max**: Link를 transport에 붙이는 길이 있음〔세부 미확인 — Max 8 이후 transport의 Link 지원으로 알고 있음, 원문 미확인〕. Max↔TD 저지연 공유 메모리 같은 서드파티도 있음(출처: [VOID Shared Memory](https://forum.derivative.ca/t/void-shared-memory-low-latency-data-exchange-between-ableton-live-max-and-touchdesigner/929115)).
- **Blender**: 장면 시계는 frame_current·fps — Link 기본 지원 없음〔추론 — 공식 문서 미확인〕. 앱이 프레임을 정하거나 Blender 프레임을 받아 맞춰야 함.
- **CLAP**: 호스트가 블록마다 transport 이벤트(박 위치·초 위치·템포·마디 시작·재생 상태)를 플러그인에 넘김 — "시간표는 하나(호스트), 실행기는 자기 단위로 받아 씀" 모양〔원문 `events.h` 미확인 — 기억〕.
- **DAW 다중 엔진**: 오디오 장치 시계가 기준, 다른 출력(비디오·MIDI)은 지연 보상(PDC)으로 같은 순간에 나오게 미리 보냄 — 이 저장소의 MUSIC-PRO 조사 노트(engine_architecture)와 같음.

## 4. 후보
### A. 앱 소리 시계가 기준(앱 = 지휘자)
작품 시간 = 앱 AudioContext 샘플 시계. 외부 앱은 앱이 보낸 "지금 박/시각"(OSC·기존 다리)에 따라가고, CW-400 짝 맞춤으로 지연을 빼서 미리 보냄.
- 좋음: 이미 있는 MusicPlayer·sched-worklet·time.ts를 그대로 씀, 새 설치 0, 샘플 정확은 앱 소리에서 가장 강함.
- 나쁨: **소리 중심 강제**(매체 동등 위반 소지 — 영상·3D가 기준인 작품이 앱 소리를 켜야 시간이 감), Live가 이미 재생 중이면 Live가 따라와야 해서 Live의 자기 템포 자동화와 충돌, 외부 앱이 "보낸 시각을 받은 때" 오차가 그대로.

### B. Ableton Link 공용 세션(대등한 참가자)
앱도 Link 참가자가 되고(Electron 메인 쪽 네이티브 모듈), Live·Max·TD는 원래 지원으로 같은 박·위상을 공유. Blender는 앱이 Link 박 → 프레임으로 바꿔 보냄.
- 좋음: 업계 표준, 주인 없음(대등 — 매체 동등에 맞음), 외부 앱끼리는 앱이 없어도 맞음, 네트워크의 다른 기기·공연 장비와도 맞음.
- 나쁨: **새 네이티브 패키지·설치**(별도 승인 대상) + LAN 멀티캐스트, **박만** 맞춤(초·프레임·반복 epoch·되감기·seek는 Link 밖), Blender·앱 그림 바퀴는 Link가 모름, 작품 파일에 시간 규칙이 남지 않음(재현성 약함).

### C. 작품 시간축 하나 + 엔진별 시계 대응(권장)
작품(Composition)에 **시간축 하나**를 둔다: 템포 지도(박↔초) · 반복/epoch · 재생 상태 · **누가 이끄나(leader)**. 각 실행기는 자기 시계(샘플·프레임·TD 초·Live 박)와 이 시간축 사이의 대응(CW-400 짝 맞춤)과 자기 지연(CW-403)을 선언하고, 예약은 **작품 시간**으로 받아 자기 단위로 바꿔 실행한 뒤 실제로 실행한 작품 시간을 돌려준다("준비됨 ≠ 적용됨"). Link는 이 구조 안의 **선택 대응기 하나**(Live·Max·TD와 박을 나눌 때)로 나중에 붙인다.
- 좋음: 이끄는 쪽을 작품마다 고름(앱 소리 · Live · TD · 자유 시계 — **소리 중심 강제 없음**), 초·박·프레임·epoch를 다 담음, 작품 파일에 시간 규칙이 남아 재현·되돌리기 가능, 이미 있는 조각(time.ts·shadow·sched-msg·MusicPlayer·work-timeline)이 각자 자리에 들어감, 새 설치 없이 시작 가능.
- 나쁨: 가장 많이 만듦, 외부 앱 대응 정확도는 그 앱이 시각을 얼마나 잘 알려 주느냐에 달림(정직하게 "추정"으로 표시해야 함), 이끄는 쪽이 바뀔 때의 규칙이 필요.

## 5. 철학 표로 비교(PHILOSOPHY-OPS-01)
| 항목 | A 앱 소리 기준 | B Link 공용 | C 작품 시간축 + 대응 |
|---|---|---|---|
| 창작 가능성 | 소리 없는 작품의 시간 제어가 어색 | 박 기반 작품은 넓음, 초·프레임·반복 기반은 못 함 | 박·초·프레임·반복 모두 · 이끄는 쪽 바꾸기 자체가 창작 수단 |
| 직접 편집 자유 | 템포·위치는 앱에서만 | 시간 규칙이 세션에 있어 작품 안에서 못 고침 | 시간축이 작품 안 데이터 — 노드처럼 보고 고침 |
| 두 작업 흐름 | 같음 | 같음 | 같음(자유 시계·무박 실험 가능) |
| 매체 동등 | **위반 소지(소리 → 나머지)** | 대등(단 Blender·앱 그림 밖) | 대등 — leader를 아무 매체나 |
| 정직한 추출 | 외부 시각 오차가 숨기 쉬움 | Link 안은 정확, 밖은 모름 | 실행기마다 실제/추정/모름 등급 + 실제 실행 시각 반환 |
| 원본·되돌리기 | 시간 변경 Undo는 음악 편집기만 | 세션 변경은 Undo 밖 | 시간축 변경 = 명령(Undo 한 칸), Shadow 경계와 같은 시간 |
| 타협 | 기준 시계 하나로 단순함 — 매체 동등 자체를 줄인다고 단정하진 못함(기준 시계 선택 ≠ 편집 권한, Codex) | 박 시간만 다룸 — 작품 안 저장·편집 불가라는 단정은 근거 부족(Codex) | 줄이는 것이 없다고 하지 않음: leader 정책·공통 시간 모델 자체가 매체별 자유도·정확도·복잡도 사이의 선택(Codex 지적으로 고침) |

## 6. 권장안 — C (Link는 C 안의 선택 대응기로 뒤에)
이유: 원문 수용 조건("영역별 특수성을 유지하면서 **동일 Composition에서** 스케줄")을 그대로 채우는 유일한 안이고, A는 매체 동등, B는 시간 종류·설치·재현성에서 줄어드는 것이 있다. C는 이미 만든 조각을 버리지 않고 제자리에 끼운다.

### 6.1 실행기 계약(원문 목록 그대로)
```ts
// 설계 초안 — 이름·모양은 승인 뒤 확정
type ExecutorDomain = 'audio-rt' | 'gpu-video-3d' | 'event-control' | 'sensor-external'
interface Executor {
  id: EngineId; domain: ExecutorDomain
  init(ctx): Promise<Ready | Refused>           // 자원 확보 · 거절 이유(없는 앱·권한·장치)
  update(graphSlice, version): Applied | Refused // 그래프 판 바뀜(hot reload) — 이전 자원 정리 포함
  read(): Observation                            // 값 + 그 값의 시각(자기 시계 Stamp) + 근거 등급
  write(change, at: CompTime | 'now'): Ticket    // 예약 — 실행 뒤 actual: CompTime | null, status(sched-msg 8가지 재사용)
  dispose(): void                                // hot reload cleanup 시험 대상
  time: { unit: 'samples'|'frames'|'seconds'|'beats'; clock: ClockId; latency: LatencyPart[] }   // CW-400·403
  effects: EffectKind[] | null                   // state effect — 없으면 null(지어내지 않음)
  cost: { cpu?: number; gpu?: number; memMB?: number; basis: 'measured'|'estimated'|'unknown' }
  recover: 'restart' | 'reconnect' | 'fallback-mock' | 'stop'   // error recovery — (11.1에서 고침: 제품엔 fallback-mock 없음, 'wait' 추가)
}
```
- 앱 소리(MusicPlayer·cw-expr-voice·FM) · 앱 그림(결과 바퀴) · 앱 조절(control-graph) · TD · Blender · Max · Live · MIDI · 마이크가 각각 Executor 하나. 지금 executor-contract의 "읽어 내는 설명"은 이 인터페이스의 `describe()`로 남음(버리지 않음).
- **Mock 명시**: `recover: 'fallback-mock'`로 대체될 때 결과 화면·구조 보기·계약 문제 목록에 같은 표시(원문 "임시 Mock fallback은 결과에 명시"). EXTERNAL-BASE-01(11-16)로 사용자에게 보이는 MOCK 예제는 없어지므로, 남는 것은 "외부 앱 없음 → 대기/정지"이고 가짜 값으로 채우지 않음이 기본.

### 6.2 작품 시간축(Composition Timeline)
```ts
interface CompTimeline {           // 작품 파일에 더하는 칸(없으면 지금 동작 = 앱 결과 시계)
  leader: { kind: 'app-audio' | 'app-result' | 'live' | 'td' | 'max' | 'free'; nodeId?: NodeId }
  tempo: { segments: { atBeat: number; bpm: number }[] }   // 박 ↔ 초(MusicPlayer 템포 구간과 같은 식)
  loop?: { startBeat: number; lengthBeats: number }         // 반복 = epoch 증가(time.ts composition epoch)
  quantum?: number                                          // 경계(마디) — Shadow arm 'next-boundary'가 씀, Link quantum과 같은 뜻
}
type CompTime = { beat: number; epoch: number } | { seconds: number; epoch: number }
```
- **leader가 시계를 낸다**: app-audio면 AudioContext 샘플, live면 CWV1 박(또는 Link), td면 tree_clock, free면 monotonic. 다른 실행기는 leader 시계 → 작품 시간 → 자기 시계로 바꿈(짝 맞춤·지연 보정). 바꾸는 관계는 늘 근거 등급과 함께(실측 짝 n개·흔들림 ms / 추정 / 모름).
- **예약**: `write(change, at)`는 작품 시간으로 받고, 실행기는 자기 지연만큼 미리 보냄(DAW의 지연 보상). 결과 Ticket에 목표·실제 작품 시간·늦음·상태. Shadow commit과 sched-msg 결과가 같은 Ticket 모양을 씀.
- **leader 바꾸기**: 바꾸는 순간 작품 시간을 이어 붙임(epoch +1, 구간 끊김 — time.ts 규칙: 끊김을 넘어 바꿔 계산하지 않음). Undo 한 칸.

### 6.3 외부 앱별 대응(처음 판)
| 실행기 | 자기 시계 | 작품 시간에 맞추는 길 | 정확도 표시 |
|---|---|---|---|
| 앱 소리 | AudioContext 샘플 | MusicPlayer 템포 구간 그대로 · sched-worklet 목표 프레임 | 실제(샘플) — 장치 출력 지연은 CW-403 |
| 앱 그림·조절 | 결과 바퀴(1/30초) | 바퀴 경계에 가장 가까운 작품 시간 | 실제(바퀴) · 바퀴 간격만큼 오차 |
| TD | tree_clock(초) | 기존 seek·rate + 받은 시각 짝 | 추정(왕복 짝) → 실측은 실기기 |
| Blender | frame_current/fps | 앱이 프레임을 정해 보냄(Blender가 이끌지 않는 기본) | 추정 |
| Live | CWV1 박·템포(나중에 Link) | leader가 Live면 박을 받고, 아니면 Live 템포를 맞춤(사람이 정한 범위 안에서만 — Live 자동화를 몰래 덮지 않음) | 추정(CWV1) / Link면 박은 실측급 |
| Max | transport(받는 값) | Live와 같은 길(Max 다리) | 추정 |

## 7. 단계별 구현 계획(승인 뒤) — **11.5가 이 절을 대신함**(Codex 검토 반영), 아래는 첫 판 기록
1. **S0 계약 형만**: `Executor` 형 + 지금 앱 실행기 셋(소리·그림·조절)을 감싼 어댑터 + 원문 독립 검증 증거 시험 4종(contract · unsupported kind · hot reload cleanup · cross-domain connect 음성). 동작 변화 0(비트 같음 시험).
2. **S1 시간축**: 작품 파일에 `timeline` 칸(없으면 지금 동작) · 명령·Undo·저장 왕복 · leader = app-result 기본 · 구조 보기에 시간축 노드처럼 보이기(직접 편집).
3. **S2 앱 안 셋을 시간축에**: MusicPlayer·결과 바퀴·Shadow arm 경계가 같은 CompTime을 씀(음악 편집기 템포 = 작품 템포 — 따로 셈 금지 DEDUP).
4. **S3 TD·Blender 대응**: 받은 시각 짝으로 맞춤·지연 보정·Ticket 반환(가짜 다리 시험 → 실기기 요청 표).
5. **S4 Live·Max**: CWV1 박으로 leader/follower · (별도 승인 뒤) Link 대응기.
6. **S5 Mock/대체 표시**: recover 결과를 결과 화면·구조 보기·계약 문제 목록에 같은 표시.

## 8. 시험 계획
- 원문 증거 4종(S0) · 비트 같음(S0~S2 — MUSIC-PRO 동일성 시험 재사용) · 시간축 저장·Undo·leader 바꾸기 epoch(S1) · 같은 작품 시간 예약이 앱 소리(샘플)·결과 바퀴·가짜 TD/Blender에서 각자 실제 실행 시각과 함께 돌아옴(S2~S3) · 늦음 정책 defer/cancel/asap가 실행기 모두 같은 뜻(S2) · 외부 시각 짝이 없으면 "모름"으로 남고 빼지 않음(S3) · 실기기: Windows에서 Live·TD·앱 소리를 같은 마디에 맞춰 왕복 오차 측정(요청 표).

## 9. 위험
- 시간축이 작품 파일에 들어가면 저장 형식 판 올림(옛 작품 = 칸 없음 = 지금 동작으로 열림을 시험으로 지킴).
- 외부 앱 시각은 받는 순간의 시각이라 실제 발생 시각이 아님 — 정확도를 과장하면 안 됨(표시 필수).
- leader가 외부 앱인데 그 앱이 끊기면: 작품 시간이 멈출지, 앱 결과 시계로 넘어갈지 정해야 함(아래 질문).
- Live를 follower로 맞출 때 사용자의 Live 템포 자동화와 부딪힘 — 몰래 덮지 않는 규칙 필요.
- 만드는 양이 큼 — S0~S2만으로도 원문 수용 조건의 앱 안 몫은 채워지고, S3~S5는 실기기 의존.

## 10. 사용자에게 물을 것 — **11.6이 이 절을 대신함**, 아래는 첫 판 기록
1. **C(작품 시간축 하나 + 엔진별 대응)로 진행해도 되나?** (권장)
2. 새 작품의 기본 leader: 앱 결과 시계(권장 — 지금 동작 그대로) / 앱 소리 / Live.
3. leader인 외부 앱이 끊기면: 작품 시간 멈춤(권장 — 몰래 다른 시계로 바꾸지 않음) / 앱 시계로 넘어가 계속.
4. Ableton Link 대응기(새 네이티브 패키지 · LAN 멀티캐스트)를 S4에서 붙일지 — 그때 다시 물음(권장: 지금은 안 함).
5. 시간축을 작품 파일에 저장(형식 판 올림)해도 되나 — 권장: 예(재현·되돌리기·직접 편집 때문에).

## 11. 검토 의견과 반영 — Codex(gpt-6-astra, orchestrator 상담 `a6b12b80…`, 11-16 06:27Z, skeptic)
**판정: PASS-조건부** — "C 방향은 타당하나 지금 문서만으로 CW-302 수용 조건을 채우는 실행 설계라고 승인하기 어렵다. 사용자에게 'C 방향 채택'과 '구현 범위 승인'을 나눠 물어야 한다."

| Codex 지적 | 판단 | 반영 |
|---|---|---|
| 공통 메서드·시간 변환만으로 "동일 Composition에서 스케줄"이 보장되지 않음 — 예약 접수·거절·완료 통지·취소·중복·판 변경·외부 실행 확인의 뜻, Ticket이 즉시인지 나중인지 불명 | 맞음 | 11.1 Ticket 상태 기계 |
| 영역별 특수성: 블록/샘플 경계·RT 호출 제약·GPU 작업 완료·외부의 예약/취소 불가를 **capability**로 — 공통 메서드가 같은 능력을 뜻하면 안 됨 | 맞음 | 11.1 capability |
| 원문 증거 4종이 이름만 — 합격 조건을 적어야 | 맞음 | 11.2 |
| `recover: 'fallback-mock'`을 두면서 가짜 값 금지·표시는 S5로 미룬 것은 모순 | 맞음 | 11.1: 제품 실행에 mock 대체 없음, 'wait'/'stop'만 · 표시는 S0부터 |
| 시계 대응: 구간 안 선형 맞춤은 **미래 예약** 정확도를 보장 안 함 — 유효 기간·오차 범위·드리프트·낡았을 때 정책, 받은 시각 ≠ 실행 시각 | 맞음 | 11.3 |
| CompTime에 프레임·프레임률·반올림 규칙 없음, 템포 바뀔 때 박 예약을 다시 계산할지 | 맞음 | 11.3 |
| epoch: seek·재시작·역방향·일시정지와 미래 반복 예약의 식별 규칙 · leader 교체 전 이미 보낸 취소 불가 명령은 epoch만으로 무효화 안 됨 | 맞음 | 11.3 |
| 지연 선전송: 전달·큐 대기·처리·출력 지연 구분, 목표가 처리 시작인지 관객에게 나오는 순간인지 · 이미 늦은 요청 | 맞음 | 11.3 |
| Live 템포: "사람이 정한 범위"는 자동화 충돌을 풀지 못함 — 템포의 주인·우선순위·충돌 때 예약 처리 · Max = Live 같은 길은 검증 안 됨 | 맞음 | 11.4 · Max 줄은 〔미확인〕으로 |
| 오프라인 WAV 동일성은 MusicPlayer 안에서만 — 외부 leader·외부 장치가 든 작품의 렌더 시간축·지원 불가 범위 | 맞음 | 11.4 |
| Shadow: quantum ≠ 지금 4초 반복·1/30초 경계, 템포·반복 변경과 경계 예약 겹침 순서·graphVersion·준비 지연 · 구조 commit 성공 ≠ 외부 실행 성공 | 맞음 | 11.4 |
| **더 작은 첫 단계**: 작품 시간축 저장·편집을 CW-302 선행 조건으로 둘 필요 없음 — 지금 Composition·시계를 두고 lifecycle·capability·오류/결과 계약 + 제한된 스케줄 조정 + 명시적 시계 변환, **네 영역마다 최소 실제 경로 하나**로 동일 Composition 예약과 증거 4종 증명 · 지금 S0("앱 셋 · 동작 변화 0")은 외부 영역·공통 예약을 증명 못 함 | 맞음 — 받아들임 | 7절을 11.5로 바꿈 |
| Link: 뒤에 두되 Live/Max를 첫 실증 대상으로 고르면 짧은 검증을 앞당길 이유 있음 · Link만으로 전체 계약 대체 근거 없음 | 맞음 | 11.5 S1 선택지 |
| 철학 표: "C 줄이는 것 없음" 삭제 · A·B 판정이 근거보다 셈 · C의 실제 시각 반환·Undo도 조건부(외부 실행 시각은 모를 수 있고, 이미 나온 소리·외부 부작용은 작품 Undo로 되돌아가지 않음) | 맞음 | 5절 표 고침 · 11.4 Undo 한계 |
| 사용자 질문 고칠 것(① 방향/범위 나누기 ② app-result 기본값과 EXTERNAL-BASE-01 관계 ③ 끊김 때 이미 보낸 작업·재접속 재동기 ④ Link는 첫 대상 앱 고른 뒤 ⑤ "무엇을 작품에 저장·재현할지"부터) · 더할 것: 첫 실제 앱/장치·허용 동기 오차·정확도를 못 확인할 때 계속/중단·Mock 허용 범위 | 맞음 | 10절 → 11.6 |

### 11.1 계약 보강
- **Ticket 상태 기계**(sched-msg 8가지 + 앞 단계): `requested → accepted | rejected(이유)` → `scheduled(실행기가 받은 목표)` → `applied(actual) | deferred-applied | cancelled | late-cancelled | stale-epoch | stale-graph | unknown-outcome(외부가 실행했는지 모름)`. write는 **즉시 accepted/rejected**, 결과는 나중(통지). 같은 requestId 다시 = duplicate. 취소는 `cancellable` capability가 있을 때만 — 없으면 거절하고 "이미 보냄" 표시.
- **capability**(실행기마다 선언, 공통 메서드가 같은 능력이라고 가정하지 않음): `schedule: 'sample' | 'block' | 'frame' | 'tick' | 'on-receive' | 'none'` · `cancellable` · `reportsActualTime: 'exact' | 'observed' | 'none'` · `rtSafe`(소리 스레드 안 호출 제약) · `gpuCompletion`(그림 완료를 알 수 있나) · `hotReload: 'swap' | 'restart' | 'none'`.
- **Mock 없음**: 제품 실행의 recover는 `'restart' | 'reconnect' | 'wait' | 'stop'`만. 가짜 값으로 대체하지 않음(EXTERNAL-BASE-01). 대기·정지·미지원은 **S0부터** 결과 화면·구조 보기·계약 문제 목록에 같은 표시. 시험 장면(fixture)의 가짜 실행기는 시험 입구 전용으로만.

### 11.2 원문 증거 4종 — 합격 조건
- **executor contract tests**: 네 영역 실행기 각각 init→update→read→write→dispose가 선언한 capability대로 동작(지원 안 하는 것은 거절 이유와 함께) · Ticket 상태 전이 표 전부.
- **unsupported kind**: 실행기가 모르는 노드 종류·영역을 받으면 명시적 rejected + 이유 · 작품의 다른 부분은 계속 · 결과에 "미지원" 표시(조용히 무시·가짜 값 금지).
- **hot reload cleanup**: 그래프 판을 바꾸면 이전 판의 예약(아직 안 실행)은 stale-graph로 끝나고, 이전 자원(노드·소켓·버퍼·타이머)이 남지 않음을 셈으로 확인 · 취소 불가로 이미 보낸 외부 명령은 "이미 보냄"으로 남김.
- **cross-domain connect 음성**: 허용 안 되는 조합(예: 소리 스트림 → 외부 앱 값 칸 직접, 단위·레이트 변환 없는 연결, 0 지연 고리)을 연결하면 거절 + 이유 · 변환 노드를 넣으면 통과(CW-307 타입·단위·레이트 규칙과 같은 표).

### 11.3 시간 규칙 보강
- **CompTime** = `{ beat } | { seconds } | { frame, fps }` + `epoch` + `rounding: 'floor' | 'nearest'`(실행기 단위로 바꿀 때). 예약은 **만든 단위를 기억**: 박으로 예약한 것은 템포가 바뀌어도 그 박에(다시 계산), 초로 예약한 것은 그 초에 — Ticket에 적음.
- **대응의 유효성**: 시계 대응마다 `fittedAt`·유효 기간·오차 범위(잔차)·드리프트(ppm)·짝 수. 유효 기간이 지났거나 오차가 허용치를 넘으면 그 실행기의 예약은 `accepted`가 아니라 "정확도 모름"으로 받거나(사용자 정책) 거절. 받은 시각은 실행 시각이 아님(`reportsActualTime`).
- **epoch**: 반복·seek·재시작·역방향·leader 교체마다 +1. 일시정지는 epoch 유지(위치 그대로). 미래 반복의 예약은 `(epoch, 위치)`로 식별하고 반복마다 다시 쓸지(`repeat: true`)를 Ticket에 적음. 취소 불가로 이미 보낸 명령은 epoch가 바뀌어도 무효가 아님 → `unknown-outcome`으로 남김.
- **지연**: 부품을 따로(전달·큐 대기·처리·출력 — CW-403 부품 표). 목표의 뜻을 Ticket에 적음: `target: 'process-start' | 'output'`(기본 output — 관객에게 나오는 순간). 지연을 빼면 이미 지난 요청은 늦음 정책(defer/cancel/asap).

### 11.4 앱별·경계 보강
- **Live 템포의 주인**: 작품에 "템포 주인" 하나(leader와 같을 필요 없음). Live가 주인이 아니면 Live 템포를 **쓰지 않고** 따라가기만(Live 자동화 우선) — 앱 쪽 예약을 Live 박에 맞춰 바꿔 계산. Live를 바꿔야 할 때는 사람이 Live를 템포 주인으로 정하는 것만. Max 길은 〔미확인 — Max transport 실측 전〕.
- **오프라인 렌더**: 외부 leader·외부 실행기가 든 작품은 WAV 렌더에서 "외부 몫 미포함"을 명시(앱 소리만 렌더) 또는 외부 녹음을 받아 붙이는 길(나중) — 지금 MusicPlayer 동일성은 앱 소리 안에서만이라고 적음.
- **Shadow 경계**: quantum(마디)은 지금 4초 반복·1/30초 틱과 다른 경계로 **더함**(같은 뜻이라고 가정하지 않음). 템포·반복 변경과 경계 예약이 겹치면: 템포 변경이 먼저 그 경계에서 적용되고 같은 경계의 구조 commit은 새 템포 기준으로 다시 계산 · graphVersion 검사 · 준비가 늦으면 기존 늦음 정책. 구조 commit 성공 ≠ 외부 실행 성공(외부는 Ticket으로 따로).
- **Undo의 한계**: 작품 데이터는 Undo로 되돌아가지만 이미 나온 소리·외부 앱에 생긴 부작용(Live 녹음 등)은 되돌아가지 않음 — 화면에 그렇게 말함.

### 11.5 단계(7절을 바꿈 — Codex "더 작은 첫 단계" 받아들임)
1. **S1 — 수용 조건 최소 판**: 지금 Composition·지금 시계를 그대로 두고(작품 시간축 저장 없음) Executor 계약 + capability + Ticket 상태 기계 + 명시적 시계 변환(CW-400 대응, 유효성 포함) + 제한된 스케줄 조정(같은 작품 시간 → 실행기마다 예약). **네 영역마다 최소 실제 경로 하나**: Audio RT = 앱 소리(sched-worklet·MusicPlayer), GPU/Video/3D = 앱 결과 그림(또는 TD 그림), Event/Control = 조절 그래프, Sensor/External = 외부 앱 하나(첫 대상 — 사용자 질문). 원문 증거 4종(11.2 합격 조건). 대기·정지·미지원 표시. → 여기서 CW-302 수용 조건 판정 가능(외부 몫은 가짜 다리 + 실기기 요청 표).
2. **S2 — 작품 시간축 저장**(사용자 질문 ⑤ 뒤): 템포 지도·반복·leader를 작품에 · 명령·Undo · 음악 편집기 템포 = 작품 템포(DEDUP).
3. **S3 — 나머지 외부 앱 대응**(TD·Blender·Live·Max — 실기기).
4. **S4 — Link 대응기**(별도 승인 — 새 네이티브 패키지). 첫 대상 앱이 Live/Max면 S1에서 짧은 Link 실측을 앞당길 수 있음.

### 11.6 사용자에게 물을 것(10절을 바꿈)
1. **C 방향**(작품 시간축 하나 + 엔진별 대응)을 채택하고, 지금은 **S1(수용 조건 최소 판, 작품 파일 형식 그대로)만** 구현 승인? (권장)
2. S1의 **첫 실제 외부 앱**: TouchDesigner(권장 — 이미 tree_clock·그림 다리가 가장 깊음) / Live / Max / Blender.
3. **허용 동기 오차**(같은 순간이라고 볼 범위) — 권장: 앱 안 소리끼리 1샘플, 앱 그림 1바퀴(33 ms), 외부 앱 ±20 ms(실측 전 목표치).
4. 정확도를 확인 못 하거나 오차를 넘으면: **예약하되 "정확도 모름" 표시하고 계속**(권장 — 실험 흐름을 막지 않음) / 중단.
5. leader인 외부 앱이 끊기면: 작품 시간 **멈춤**(권장) / 앱 시계로 계속 — 둘 다 이미 보낸 명령은 "이미 보냄"으로 남기고, 다시 이어지면 지금 작품 시간으로 다시 맞춘 뒤 이어감.
6. (S2 전에) **작품에 무엇을 저장해 재현할지**: 템포 지도·반복·leader까지(권장) / 템포만 / 저장 안 함.
7. Mock: 제품 실행에서는 **전면 없음**, 시험 장면 입구에서만(권장 — EXTERNAL-BASE-01과 같음).
