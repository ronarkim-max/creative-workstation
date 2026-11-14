# EXP-SAMPLE-SCHED-01 — Rust 처리기 `cw_sched` 보고 (2026-11-14)

브랜치 `claude/exp-sample-sched-rust`(코드 커밋 `52aa8d4`) · 실험 코드(제품 코드 밖) · 제품 기본 경로 전환은 비교 결과를 본 뒤 사용자가 정함.
(이 보고 본문은 서브 작업자가 쓴 것을 주 작업자가 파일로 옮김 — 서브 작업 환경이 보고 파일 쓰기를 막았음.)

읽은 원문: AGENTS.md 전문 · CLAUDE.md 전문 · `docs/working/EXP_SAMPLE_SCHED_20261114.md` 전문(메시지 v1·TIME-01 늦음 정책·취소·중복·세대) · `app/src/loop/shadow.ts` 전문 · `app/src/app/audio-engine.ts` 165–244줄(FM 목소리 chain/update).

## 무엇을 만들었나
- `src/fm.rs` `FmVoice`: 앱 FM과 같은 구조. 변조기 → (depth = index × modFreq) → 운반파 주파수, modFreq = carrier × modRatio. 위상 누적 sin(f64), 값이 바뀌어도 위상은 이어짐. 샘플 n에서 바꾼 값은 샘플 n의 출력부터 들림(시험: 처음 달라지는 샘플 = targetFrame).
- `src/msg.rs` `ScheduleRequest`/`ScheduleResult` v1: 필드 이름 명세 그대로(camelCase) · 상태 kebab-case · `wire_field_names_match_spec`이 키 목록 확인.
- `src/control.rs` 제어 쪽(실시간 밖): JSON·구조 검사 → 힙 없는 고정 크기 명령(Copy)으로 SPSC에 넣음 · 숫자만 담긴 결과를 사람이 읽는 reason으로 바꾸는 것도 여기서(실시간 스레드는 문자열을 만들지 않음).
- `src/engine.rs` `Processor`(실시간 쪽): `process(block)`이 블록 시작에 명령을 꺼내고 적용할 샘플에서 블록을 쪼개 그 샘플부터 새 값. 한 블록에 여럿이면 (샘플, 도착 순서) 순.
- `src/bin/cw-sched-exec.rs`: 실행기(Electron ↔ 실행기 IPC 대역) · `src/bin/cw-sched-bench.rs`: 벤치.

## 정책(TIME-01 — shadow.ts와 같은 뜻)
| 경우 | 결과 |
|---|---|
| 목표 전에(또는 바로 그 블록 시작에) 닿음 | applied, actualFrame = targetFrame, 그 샘플에서 한 번(계단) |
| 늦음 + defer + boundaryFrames | 닿은 샘플 이상인 첫 경계 target + k·b에 deferred-applied, deferred = k, reason `late: …` |
| 늦음 + defer + 경계 없음 | late-cancelled(미룰 곳이 없어 원본 유지 — shadow.ts의 'at'·'now'와 같음) |
| 늦음 + cancel | late-cancelled, 원본 유지 |
| 늦음 + asap | 닿은 첫 샘플(블록 시작)에 applied, actualFrame > targetFrame, reason에 늦음 |
| 적용 전 cancel | cancelled(미뤄서 기다리던 것 포함) |
| 적용 뒤 cancel | rejected `already-applied: …` |
| 같은 requestId 두 번째 | duplicate(실행 안 함) |
| restart_device() | 세대 +1, 샘플 0, 기다리던 것 전부 stale-epoch · 옛 세대 요청 → stale-epoch · 아직 없는 세대 → rejected future-epoch |
| graphVersion < 지금 판 | stale-graph · 판이 올라가면 더 오래된 판으로 준비해 기다리던 것도 stale-graph |
| 모르는 v / 유한하지 않은 값 | rejected schema-version / rejected non-finite |
| 기다리는 자리 64개가 다 참 | rejected slots-full(조용히 버리지 않음) |
| 입력 고리 256칸이 다 참 | 제어 쪽에서 바로 rejected queue-full |

몰래 다음 반복으로 미루지 않음(defer + 경계를 준 때만, 결과에 deferred-applied·미룬 수). reason 형식 `"고정코드: 사람이 읽는 말"` — 받는 쪽은 `:` 앞 코드로 판단(`reason_code()`).

## 실시간 안전(RT) 선택
- 할당·해제 없음: 명령·결과는 Copy 구조, id는 64바이트 고정 배열, 기다리는 자리 64·최근 id 고리 256·목소리 배열은 처음 한 번만 할당. `tests/rt_alloc.rs`가 process 안 할당·해제 0을 셈(세는 장치가 실제로 세는지도 확인).
- 잠금 없음: 큐는 `rtrb` 0.3(잠금·대기 없는 SPSC). 직접 짜지 않은 까닭: unsafe 원자 코드를 새로 쓰면 그것을 따로 검증해야 함. 잠금이 없다는 점은 코드를 읽어 확인(시험으로 증명하지 않음).
- 역압: 결과 고리 빈칸이 기다리는 예약 수보다 많을 때만 새 명령을 꺼냄 → 결과 낼 자리가 늘 있음(`result_overflow` 모든 시험·벤치에서 0).

## 한계·증명하지 않은 것
- 실제 오디오 장치·xrun은 재지 않음(`--realtime`은 sleep 흉내) — 실제 장치(WASAPI/ASIO 등) 시험은 사용자 Windows PC.
- 벤치 시간은 2코어 공유 컨테이너·부하 평균 7~8(다른 Chromium 시험과 함께)·실시간 우선순위 없음 → p99·최대에 다른 프로세스에 밀린 시간이 섞임. p50가 계산량에 가까움.
- 늦음 판단 단위는 블록 시작(블록 한가운데 도착은 다음 블록 시작에 닿은 것으로 봄).
- 최근 id 256개만 기억(넘치면 같은 id를 새 요청으로 받음 — 시험으로 고정).
- `1e999`처럼 범위 밖 수는 parse로 거절되고 그 결과의 requestId는 비어 있음.
- 계단 변경이라 앱의 GLIDE 30ms와 소리가 다르고 딸깍 소리가 날 수 있음.
- 앱·Electron과 이어 붙여 시험하지 않음.

## 시험 — 23개 통과(`cargo test`)
- `tests/behaviour.rs` 20: 행동마다 하나 · actualFrame과 함께 **그린 샘플 전체를 기준 렌더와 비트 단위로** 비교 · 블록 128·64·480·37 · 목표는 블록 경계 −1/0/+1과 한가운데 · 한 샘플 앞·뒤 적용 렌더와는 다름도 확인. 일부러 망가뜨려 봄: 적용을 한 샘플 늦추면 11개, 늦음 판단을 한 샘플 느슨하게 하면 1개 실패 → 되돌려 모두 통과.
- `tests/rt_alloc.rs` 1: 적용·늦음 세 정책·취소·중복·자리 참·판 올림·재시작을 모두 process 안에서 처리하게 하고 할당 0.
- `tests/exec.rs` 2: 실행기를 따로 띄워 JSON 줄로 — 빠른 모드(applied · 늦은 asap · 재시작으로 stale-epoch · 새 세대 적용) · 실시간 모드(200ms 앞 예약 actualFrame = targetFrame · 지난 목표는 defer/cancel/asap 각각).

## 벤치(48000Hz · 블록 128 · 120BPM 매 박 modRatio 변경 · 30초 = 11,250블록 · 블록 예산 2,666,666ns)
| 부하 N | 평균 ns | p50 ns | p99 ns | 최대 ns | 예산 넘긴 블록 | 정확히 한 번 | actual − target | 샘플 = 기준 |
|---|---|---|---|---|---|---|---|---|
| 0 | 9,886 | 2,703 | 3,740 | 18,399,252 | 9 | 60/60 | 모두 0 | 같음 |
| 16 | 102,162 | 45,160 | 2,364,940 | 24,112,632 | 103 | 60/60 | 모두 0 | 같음 |
| 64 | 506,092 | 181,664 | 8,182,859 | 108,459,985 | 500 | 60/60 | 모두 0 | 같음 |

늦음 장면(59개 중 40개를 늦게): defer = applied 19 · deferred-applied 39 · 1개는 30초 끝 뒤 경계로 미뤄져 기다리는 중 / cancel = applied 19 · late-cancelled 40 / asap = applied 59. 따로 계산한 기대값과 어긋난 것 0. 결과 파일 `experiments/sample-sched/bench/rust-N{0,16,64}.json`(기계 정보·부하 평균 포함).

## 실행기 사용법
한 줄에 JSON 하나. 입력: ScheduleRequest v1 · `{"kind":"restart"}`(장치 재시작 흉내) · `{"kind":"graph","graphVersion":N}` · `{"kind":"clock"}` · `{"kind":"advance","frames":N}`(빠른 모드에서만). 모드: 기본 = advance로 허락한 만큼 최대한 빨리 · `--realtime` = 벽시계에 맞춰. 옵션 `--block --sr --nodes fm1,fm2 --carrier --ratio --index --max-frames`. 끝날 때 `{"kind":"exit",…,"resultOverflow":0}`.

## 채택하면 Rust로 옮겨 갈 부분(제안 — 결정 아님)
- 옮김: `audio-engine.ts`의 FM 소리 만들기·매개변수 적용 · `shadow.ts` 늦음 정책 중 소리 매개변수 변경의 마지막 단계(목표 샘플 적용·defer/cancel/asap·세대·중복).
- 남김(앱): 작품 문서·명령·Undo·충돌 검사(prepare/commit의 dispatch, 읽은/쓴 키 비교)·결과 화면. 앱은 commit 뒤 ScheduleRequest를 보내고 ScheduleResult를 받아 "준비됨 ≠ 적용됨" 기록(CW-400)에 실제 적용 샘플을 남김 — 문서 쪽 적용과 소리 쪽 적용 기록을 맞추는 방법은 미정.
- 연결: Electron 메인 ↔ 실행기 프로세스(JSON 줄 또는 공유 메모리 고리) · 장치 연결은 아직 없음.

Philosophy fit: 넓힌 것 — 화면이 버벅여도 "다음 박자에 변조 관계 바꾸기"가 지정한 샘플에서 정확히 한 번 실행되는 길(정밀도·사람이 정한 순간 보호) · 늦음은 사람이 고른 명시적 정책대로만, 실제 적용 샘플·미룬 수·까닭을 그대로 남김 · 작품 판이 바뀌면 덮어쓰지 않음. 줄인 것 없음(계단 변경이라 앱 소리와 다름·실제 장치 검증 남음 · 제품 기본 경로 전환은 승인 전).

Implemented by: Claude(서브 작업자) · Reviewed by: 없음(독립 검토 전) · Verified with: cargo test 23개 · 일부러 망가뜨려 본 확인 · release 벤치.
