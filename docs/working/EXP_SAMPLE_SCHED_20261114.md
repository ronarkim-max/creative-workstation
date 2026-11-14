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
