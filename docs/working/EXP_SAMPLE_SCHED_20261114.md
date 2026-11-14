# 실험 EXP-SAMPLE-SCHED-01 — "다음 박자에 소리의 변조 관계 바꾸기"를 지정한 오디오 샘플에서 정확히 한 번 (2026-11-14 밤)

브랜치: `claude/exp-sample-sched` (R4 기준점 `8aac5af`에서 분기 · 실험 — 제품 기본 경로는 비교 결과를 본 뒤 사용자 결정)

사용자 원문(11-14 21:58): "첫 과제는 화면이 버벅여도 '다음 박자에 소리의 변조 관계 바꾸기'가 지정한 오디오 샘플에서 정확히 한 번 실행되게 하는 거야. … 기존 TIME-01 정책을 따라가고, 제품 기본 경로 전환은 비교 결과를 본 뒤 결정할 수 있게 해."

읽은 원문: AGENTS.md 전문 · 감사표 PK-04·CW-302·PD-12·CW-401·CW-405 줄 · archive 03 RT-01·DL-068·TIME-01·DL-069·LAT-01·DL-070 전문 · `loop/shadow.ts`·`app/shadow-apply.ts` 전문 · `worklets/cw-expr-voice.ts` 전문 · `app/audio-engine.ts` FM 갱신 부분.

## 지금 길(기준 — 재현 대상)
결과 화면 바퀴(requestAnimationFrame) → `ShadowRuntime.tick(결과 시각)` → `store.dispatch`(실행 취소 한 칸) → 다음 바퀴의 `FmVoice.update` → `setTargetAtTime(값, ctx.currentTime, GLIDE=0.03)`.
그래서 실제로 소리가 바뀌는 샘플 = (목표 박 경계를 지난 **첫 화면 바퀴**의 시각 + 다음 바퀴까지) 뒤, 그리고 30ms 시정수로 서서히. 화면이 버벅이면 그만큼 늦어진다. `shadow.ts` 머리 주석이 이미 "샘플 정확 아님"이라고 말함.

## 공통 메시지 한 쌍(버전 1) — 예약 요청 / 실행 결과
모든 쪽(AudioWorklet 처리기 · Rust 처리기 · Electron 메인 · 앱)이 같은 뜻을 쓴다. 필드 이름은 아래 그대로(camelCase, JSON).

`ScheduleRequest`
| 필드 | 형 | 뜻 |
|---|---|---|
| `v` | 정수 = 1 | 스키마 판 — 모르는 판이면 결과 `rejected` · `reason: "schema-version"` |
| `kind` | `"schedule"` \| `"cancel"` | 예약 / 취소(취소는 `requestId`만 의미) |
| `requestId` | 문자열(≤64) | 같은 id가 두 번 오면 두 번째는 `duplicate`(실행 안 함, 첫 결과 그대로) |
| `graphVersion` | 정수 ≥ 0 | 예약할 때의 작품 판(revision). 처리기의 지금 판이 이보다 크면 `stale-graph`로 거절(준비한 뒤 작품이 바뀜 — 덮어쓰지 않음) |
| `clockEpoch` | 정수 ≥ 0 | 오디오 시계 세대. 장치를 다시 시작하면 세대가 오르고 **그 전 세대의 예약은 모두 무효**(`stale-epoch`) |
| `targetFrame` | 정수 ≥ 0 | 그 세대의 샘플 번호(장치 시작 = 0). 이 샘플부터 새 값 |
| `nodeId` | 문자열 | 바꿀 소리 노드 |
| `change` | `{ param: "modRatio" \| "index", value: 실수 }` | 변조 관계(변조기 주파수 비 · 변조 지수). 유한한 수만 |
| `late` | `"defer"` \| `"cancel"` \| `"asap"` | 늦게 도착했을 때(TIME-01 DL-069 — 명시적 정책, 기본 `defer`) |
| `boundaryFrames` | 정수 > 0 (선택) | `defer`가 갈 다음 경계 간격(박 = 샘플률 × 60/BPM). 없으면 `defer`는 갈 곳이 없어 `cancel`처럼(원본 유지) |

`ScheduleResult`
| 필드 | 형 | 뜻 |
|---|---|---|
| `v` | 1 | |
| `requestId`·`graphVersion`·`clockEpoch` | 요청 그대로 | |
| `status` | `"applied"` \| `"deferred-applied"` \| `"cancelled"` \| `"late-cancelled"` \| `"duplicate"` \| `"stale-epoch"` \| `"stale-graph"` \| `"rejected"` | |
| `targetFrame` | 정수 | 요청한 목표(미뤘으면 원래 목표) |
| `actualFrame` | 정수 \| null | 새 값이 처음 쓰인 샘플(적용 안 했으면 null) |
| `deferred` | 정수 | 미룬 경계 수 |
| `reason` | 문자열 \| null | 실패·거절 까닭(사람이 읽는 말 + 고정 코드 앞머리, 예 `"late: 도착 1234 > 목표 1000"`) |

정책(TIME-01 그대로 · `shadow.ts`와 같은 뜻):
- 정시: 요청이 목표 샘플 **전에** 처리기에 닿으면 `actualFrame === targetFrame`, 그 샘플에서 **한 번** 바뀜(서서히 아님 — 바뀌는 순간이 뜻. 딸깍 소리를 줄이는 짧은 crossfade는 별도 선택, 이번 실험은 계단).
- 늦음: 닿은 순간의 첫 샘플 > 목표 → `late`대로. `defer` = 그 뒤 첫 경계(`targetFrame + k·boundaryFrames`)에 적용(`deferred-applied`, `deferred = k`) · `cancel` = 적용 안 함(`late-cancelled`) · `asap` = 닿은 첫 샘플에 적용(`applied`, `actualFrame > targetFrame`, reason에 늦음 적음). 몰래 다음 반복으로 미루지 않음.
- 취소: 적용 전 `cancel`이 오면 `cancelled`. 이미 적용됐으면 취소는 결과 `rejected`·`reason: "already-applied"`(되돌리기는 새 예약 — 작품 Undo는 앱 쪽).
- 장치 재시작: 세대가 오르면 기다리던 예약 전부 `stale-epoch`(조용히 새 세대 번호로 옮기지 않음 — 샘플 번호의 뜻이 바뀌었으므로).

## 실험 자리
- `experiments/sample-sched/` — 제품 코드 밖. `contract/`(.contract 스키마·생성물·호환 시험) · `rust/`(작은 Rust 오디오 처리기) · `bench/`(같은 작품·같은 부하 비교 결과 JSON)
- 앱 쪽 기준선: `app/src/worklets/cw-sched-fm.ts`(AudioWorklet 처리기 원문 — 샘플 번호 예약) + 시험(실제 Chromium OfflineAudioContext로 샘플 단위 확인)

## 결과(이 아래에 채움)

### ① 지금 길 재현 — "다음 박에 변조 비 바꾸기"(진짜 앱 빌드본 · 같은 작은 작품: FM 하나 → 결과 · 모의 제안으로 ratio 한 칸)
시험 `app/e2e/exp-sched-current.spec.ts` · 결과 `experiments/sample-sched/bench/current-path.json`(Chromium) · `packaged-current-path.json`(묶인 앱). 장치 = 이 기계의 가짜 출력(44.1kHz). 재는 것 = 박 경계(예약 순간의 결과 시계↔오디오 시계로 옮긴 "뜻한 샘플") 대비 Web Audio에 "새 변조 주파수로 가라"를 처음 말한 시각. 그 뒤 30ms 시정수로 서서히(90%까지 +69ms 더).

| 조건 | Chromium | 묶인 앱 |
|---|---|---|
| 버벅임 없음(5번) | 3.9~29.3ms 늦게 시작(172~1,291샘플) | 9.6~62.5ms(424~2,757샘플) |
| 버벅임(100ms마다 70ms 메인 막음, 5번) | 35.5~178.3ms(1,567~7,862샘플) | 28.2~109.0ms(1,246~4,805샘플) |

왜: 적용은 결과 화면 바퀴가 박을 지난 뒤 처리하고(shadow.ts는 그 지연을 lateBy로 정직하게 기록), 실제 소리 변경은 **그 다음 바퀴의** 소리 갱신에서 일어난다(적용→Web Audio 호출 8~170ms). 게다가 박 격자가 결과 시계 위에 있어 오디오 시계와 어긋난다(이 기계에서 결과 시계 1초당 오디오 0.81~1.02초). 즉 지금 길은 "몇 번째 샘플"을 정할 수 없다 — 기존 주석("샘플 정확 아님")이 맞음을 수치로 확인.

### ② AudioWorklet 샘플 번호 예약(기준선) — `app/src/worklets/cw-sched-fm.ts`
시험 `app/e2e/exp-sched-worklet.spec.ts`(Chromium·묶인 앱 둘 다 4/4 통과).
- A 오프라인(OfflineAudioContext): 정시(블록 가운데 24000 · 블록 경계 25600 · 같은 샘플에 두 값) / 늦음 defer(→ 다음 박 48000, deferred 1) · cancel(원본 그대로) · asap(닿은 첫 샘플 28800) · 경계 없는 defer(취소) / 겹친 요청(한 번만) / 적용 전 취소 · 적용 뒤 취소(already-applied) / 옛 세대 · 옛 판 · 모르는 판 — **그린 소리 전체가 같은 식의 기준 계산과 같음**(최대 차 < 1e-12 · Chrome과 Node의 Math.sin 끝자리 차 2e-15 때문에 정확히 0은 아님) · 바뀌는 샘플을 하나 앞·뒤로 옮긴 기준과는 1e-6보다 크게 다름(= 한 샘플 차이를 가려냄). 결과 메시지는 모두 v1 검사 통과.
- B 실시간 + 버벅임: 앞 300ms로 보낸 예약 12개(버벅임 없음 6 · 있음 6) **전부 실제 = 목표 샘플**. 목표를 정한 뒤 40ms 막혀 늦게 보내면 defer 8/8 다음 박(+24000) · cancel 8/8 late-cancelled · asap 8/8 +1680샘플(35ms) — 정책대로만.
- C 부하(30초 · 매 박 59개 예약): N = 0·16·64 모두 59/59 정확히 한 번.

### ③ Rust 처리기 — `experiments/sample-sched/rust/`(보고 `rust/REPORT.md`)
Rust 시험 26개(행동 20 · 할당 0 확인 1 · 실행기 왕복 2 · 같은 견본 호환 3). 일부러 한 샘플 늦추면 11개 실패 — 시험이 잡음.
Electron 메인 쪽 중계 `desktop/sched-exec.cjs` + `sched-exec.test.cjs`: 진짜 실행기(실시간 흉내)에 앞 100ms 15개 전부 목표 샘플 · 40ms 막힘 늦음 defer/cancel/asap 정책대로 · **장치 재시작 → 기다리던 예약 stale-epoch · 옛 세대 번호 거절 · 새 세대는 적용** · 파이프 왕복 p50 0.26ms(최대 6.5ms).

### 같은 작품·같은 부하 비교(48kHz · 블록 128 · 120BPM 매 박 · 30초) — 조용한 기계에서 차례로(11-14 22:38, 부하 평균 ~2)
| 목소리 N | Rust 블록당 평균 | Rust p99 | Worklet 블록당 평균(오프라인 렌더) | 묶인 앱 Worklet | 정확히 한 번 |
|---|---|---|---|---|---|
| 0 | 2.8µs | 3.8µs | 35µs | 34µs | 둘 다 전부 |
| 16 | 50µs | 91µs | 449µs | 410µs | 둘 다 전부 |
| 64 | 189µs | 282µs | 1,682µs(예산 2,667의 63%) | 1,571µs | 둘 다 전부 |
같지 않은 것(정직): Worklet 숫자는 OfflineAudioContext 전체 시간 ÷ 블록 수(Web Audio 그래프·목소리마다 처리기 하나 포함, p99를 못 잼) · Rust는 한 프로세스 고리 안 N 목소리(Web Audio 그래프 없음). 실시간 장치에서의 xrun은 둘 다 안 잼.

### 판단 거리(사용자 결정 — 요청 표 31)
- 정확성: 샘플 번호 예약이면 **둘 다** 화면이 버벅여도 목표 샘플에서 한 번(늦게 닿을 때만 정책대로). 지금 길(결과 바퀴 + GLIDE)은 수십~수백 ms 늦고 서서히.
- 차이: Rust는 계산이 약 9배 가볍고 할당·잠금 없음을 시험으로 확인, 대신 별도 프로세스·장치 연결(아직 없음)·IPC가 생김. Worklet은 지금 앱 안에서 바로 쓰고 묶인 앱에서도 됨(소리 장치는 브라우저가 맡음).
- 권장(근거와 함께, 결정 아님): **1단계 = Worklet 샘플 예약을 "다음 박에 소리 값 바꾸기"의 기본 길로**(앱 안·묶인 앱에서 확인됨, 기존 Web Audio 목소리를 이 처리기로 바꾸는 범위). Rust 실행기는 목소리 수·DSP가 Worklet 예산을 넘을 때(N=64에서 63%) 옮길 후보로 — Windows 실장치 측정 뒤.

### .contract 생성기 — 이 세션에서 빌드·실행이 안전 검사에 막힘(`contract/REPORT.md`). 소스를 읽어 본 예측: 지금 판은 상태 글자("deferred-applied")·null·갈래를 그대로 못 담아 실사용 어려움(실행 확인 아님). 대신 버전 있는 스키마 v1 + TS·Rust 형 + 같은 견본 18개로 세 곳(앱 TS · Electron 메인 · Rust) 호환을 시험함.

### 남은 실기기·사용자 확인(요청 표 31·32)
- Windows 실제 오디오 장치(WASAPI)에서 Worklet 길: 샘플 예약이 실장치 출력에서도 맞는지(루프백 녹음으로 바뀐 샘플 찾기) · xrun.
- Rust 실행기를 실제 장치에 잇기(cpal 등 — 아직 없음)와 그 측정.
- 귀로 듣기: 계단 변경의 딸깍 소리가 문제인지(짧은 crossfade 여부는 그 뒤 결정).

읽은 원문(결과 단계): 위 "읽은 원문" + Rust 보고 · 서브 작업 보고 원문.
Philosophy fit: 정밀도(사람이 정한 그 순간)를 넓힘 · 늦음은 사람이 고른 정책대로만, 실제 적용 샘플·까닭을 그대로 남김 · 원본·작품 판 보호(stale-graph). 줄인 것 없음 — 제품 기본 경로는 바꾸지 않음(결정 대기).
