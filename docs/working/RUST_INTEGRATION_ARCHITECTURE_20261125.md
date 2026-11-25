# Rust 통합 아키텍처 설계 (Agent C · 2026-11-25)

> 상태: **ASSISTANT PROPOSAL(설계 제안 — 사용자 승인 전)**. 제품 기본 경로는 바꾸지 않는다. 전면 재작성 금지 · 실시간 오디오 스레드에서 할당·잠금·블로킹 금지.
> 사용자 지시(11-25 21:00 요지): "RustAnything 도입 및 핵심 엔진 점진적 Rust 전환" — 기존 작업 중단 없이 병렬. 목적은 실시간 성능·안정성·확장성·다매체 창작 능력 향상이지 언어 전환 자체가 아님.
> 병렬 작업: `claude/rust-perf`(폴더 `/home/claude/wt-rust-perf`)가 프로파일링·첫 Rust 이전 실험을 한다. **이 문서의 §1 "첫 후보 모듈 인터페이스"가 그쪽이 읽을 계약**이다(`git fetch origin claude/rust-anything` → `git show FETCH_HEAD:docs/working/RUST_INTEGRATION_ARCHITECTURE_20261125.md`).
>
> 읽은 원문(이 단계): AGENTS.md · CLAUDE.md · PROJECT_VISION.md · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md 전문 · 코드 `app/src/worklets/{cw-music,pd-kernel,cardinal-kernel(앞부분),master-dsp,drive-dsp(앞·끝),music-dsp(앞·끝)}.ts` · PR #101(`claude/exp-sample-sched`, Draft) `experiments/sample-sched/rust/REPORT.md`·`Cargo.toml`·`docs/working/EXP_SAMPLE_SCHED_20261114.md` 60–95줄.

---

## 1. 첫 후보 모듈 인터페이스 (rust-perf가 먼저 읽을 절)

### 1.0 한 줄 요약
**AudioWorklet은 그대로 두고, 그 안에서 JS 커널 하나를 같은 모양의 Rust→wasm 커널로 바꿔 끼운다.** 앱은 이미 이 꼴을 두 번 했다(Pd = libpd wasm `pd-kernel.ts`, 카디널 = Rack wasm `cardinal-kernel.ts`). 새 프로세스·새 IPC·새 오디오 장치 경로를 만들지 않는다. JS 커널은 지우지 않고 **되돌림 길(fallback)이자 기준(oracle)**으로 남긴다.

왜 이 길인가(근거만 — 비교 전체는 §3):
- 소리 장치·시계는 지금 브라우저(Chromium Web Audio)가 맡고, 사용자 결정(요청 표 31)도 "샘플 예약의 길은 AudioWorklet". Rust 사이드카(PR #101 `cw-sched-exec`)는 장치 연결(cpal 등)이 아직 없고 IPC 왕복(p50 0.26ms · 최대 6.5ms, 장치 없는 측정)이 생긴다.
- 커널 주입점이 이미 있다: `musicDsp(sr, epoch, makeRack, makeMaster, makeDrive)` — 세 번째~다섯 번째 인자가 바꿔 끼울 커널 공장. 실시간(`cw-music.ts`)과 WAV 내보내기(`loop/music-render.ts`)가 **같은 공장**을 부르므로 Rust 커널도 두 길에서 같은 소리가 된다(듣는 소리 = 내보내는 소리 규칙 유지).
- wasm 바이트를 앱 묶음에 base64로 싣고(`vite.config.ts cwWasmB64`) 처리기로 `bytes`를 보내 처리기 안에서 `new WebAssembly.Module(bytes)` — 이미 실측된 길(Module 객체 자체를 보내면 messageerror, 11-18 Chrome 실측).

### 1.1 후보 순서 (프로파일 결과가 오면 바뀔 수 있음 — rust-perf의 측정이 우선)
| 순서 | 커널 | 지금 JS | 왜 후보인가 | 왜 안전한가 |
|---|---|---|---|---|
| **1** | `cw_master` — 마스터 클립·룩어헤드 트루피크 리미터·K-가중 LUFS·트루피크 계량 | `app/src/worklets/master-dsp.ts` `masterDsp(sr)` | 표본마다 4배 보간 FIR(12탭×3위상×2채널, 리미터 켜면 그 두 배) + 바이쿼드 4개 + 단조 덱 — 트랙 수와 상관없이 늘 도는 고정 비용. 바깥을 가져오지 않는 함수 하나(상태가 닫혀 있음). | 소리를 바꾸는 단계가 "선택"(클립·리미터)이고 계량은 소리를 안 바꿈. 같은 식의 JS가 기준으로 남음. |
| 2 | `cw_drive` — ADAA + 다상 반대역 IIR 2×/4× 오버샘플 | `app/src/worklets/drive-dsp.ts` `driveDsp()` | 드라이브 모듈 개수 × 오버샘플 배수만큼 커짐. | 모듈마다 상태(`make()`)가 따로라 핸들 표가 필요(§1.4) — 1번 뒤에. |
| 3 | `cw_sched_fm` — 샘플 번호 예약 + FM 목소리 | `app/src/worklets/cw-sched-fm.ts` + PR #101 Rust `cw_sched`(사이드카용) | Rust 코드가 이미 있음(시험 26개 · 할당 0 시험). 사이드카 대신 **같은 크레이트를 wasm으로** 빌드하면 IPC 없이 처리기 안에서 돈다. | PR #101은 Draft·병합 금지 — 코드를 옮길지 사용자 결정 필요(§6). |
| 보류 | 시퀀서·이벤트 큐·그래프(`music-dsp.ts` 본체, `MusicPlayer`) | | JS 객체·작품 그래프와 얽힘 — 옮기면 사실상 재작성. | 전면 재작성 금지 규칙. |

### 1.2 공통 wasm ABI (모든 Rust 커널)
타깃: `wasm32-unknown-unknown`(WASI 불필요 — 파일·시계·소켓 없음. Pd·카디널은 C라 wasi-sdk였음). `#![no_std]`는 강제하지 않되 **`process` 경로는 `core`만 쓴다**.

내보내는 함수(C ABI, `#[no_mangle] extern "C"`) — 이름 앞에 커널 접두사(`cwm_` = master, `cwd_` = drive …):
```
abi_version() -> u32                 // 1. 처리기가 다르면 쓰지 않고 JS로 (§1.5)
init(sample_rate: f64, max_frames: u32) -> i32   // 1 = ok. 모든 메모리를 여기서 한 번 잡음. 이후 memory.grow 금지
in_ptr()  -> *mut f64                // 입력 고리: 채널 교차 아님 — [L(max_frames) | R(max_frames)] 연속 f64
out_ptr() -> *mut f64                // 출력: 같은 모양(제자리 처리 커널은 in_ptr()과 같을 수 있음)
set_f64(key: u32, v: f64) -> i32     // 설정(숫자 키 — 문자열 없음). 1 = 받음, 0 = 모르는 키(무시하지 않고 JS가 보고)
process(n: u32) -> u32               // n ≤ max_frames 표본 처리 → 처리한 수. 할당·잠금·패닉 없음
read_ptr() -> *const f64             // 보고 칸(고정 길이 숫자 배열 — 키 순서는 커널마다 표로 고정)
read() -> u32                        // 보고 칸을 채우고 길이 반환(보고 사이 최대값 리셋 같은 뜻도 JS와 같음)
reset()
```
규칙:
1. **표본 형은 f64.** 지금 JS DSP는 Number(f64)로 계산하고 마지막에만 Float32Array에 담는다. Rust도 f64로 계산해야 JS 기준과 1e-12급으로 맞출 수 있다. f32·SIMD로 내리는 것은 측정·청취 뒤 별도 판(§4).
2. **경계 넘기는 블록 단위.** JS→wasm 호출은 블록마다 한 번(표본마다 부르지 않음). 그래서 `music-dsp.ts`의 `MS.step(l, r)` 표본 호출은 Rust 판에서 "마스터 입력 칸에 블록을 모은 뒤 `process(n)` 한 번"으로 바꾼다 — 이 부분은 `music-dsp.ts` 마지막 섞기 고리 몇 줄의 변경(커널 쪽 `process(L,R,n)`은 이미 있음 — `master-dsp.ts` 155줄).
3. **메모리 보기 캐시 + 다시 잡기.** `init` 뒤 grow가 없으므로 `Float64Array(memory.buffer, ptr, …)`를 build 때 한 번 만든다. 그래도 `pd-kernel.ts`처럼 `view.buffer !== memory.buffer`면 다시 잡는 한 줄을 둔다(방어).
4. **패닉 = 중단.** `panic = "abort"`, 오버플로 검사 끔(release), 경계 검사는 남김(인덱스는 init에서 정한 고정 길이 안). 패닉이 나면 wasm `unreachable` 트랩 → JS에서 잡아 그 커널을 끄고 JS 커널로 되돌림(§1.5). 처리기 `process`가 예외로 죽지 않게 try는 **커널 교체 지점 한 곳**에만.
5. **문자열 없음.** 실시간 쪽은 숫자만. 사람이 읽는 까닭(reason)은 JS가 숫자 코드에서 만든다(PR #101 `control.rs`와 같은 원칙).
6. **결정적.** 시계·난수 없음(난수가 필요하면 시드를 `set_f64`로 받음). 같은 입력 → 같은 출력(실시간·WAV 같음).

### 1.3 `cw_master` 인터페이스 (첫 후보 — JS `masterDsp`와 1:1)
JS 쪽 모양(바꾸지 않음 — `music-dsp.ts`가 쓰는 것): `{ set(cfg), step(l,r), io, process(L,R,n), read(), reset(), latency, truePeakAll, k, fir, window, box, lookahead }`.

Rust 판 공장 `masterRust(sr)`(새 파일 `app/src/worklets/master-rust.ts`)는 **같은 모양**을 돌려준다:
- `set(cfg)` → `set_f64` 키: `0 clipOn(0/1) · 1 clipAt · 2 clipW · 3 limOn(0/1) · 4 ceiling(dB) · 5 release(초)`. 기본값·하한(release ≥ 0.005, clipAt > 0 아니면 0.8 …)은 JS `set`과 같은 식을 **Rust 안에서** 적용(JS가 미리 고치지 않음 — 한 곳).
- `process(L, R, n)`(제자리) → in 칸에 복사 → `process(n)` → out 칸에서 복사. 블록 128 × 2채널 × 8바이트 = 2KB 복사 — 측정 대상(rust-perf). 더 줄이려면 §4 zero-copy 판.
- `step(l, r)` → 호환용으로 남김(시험·도구). 실시간 경로에서는 쓰지 않게 `music-dsp.ts`를 블록 모으기로 바꿈(규칙 2).
- `read()` 보고 칸 순서: `[lufsM, lufsS, tpDb, grDb, latency, clipped, limited]` — JS `read()`와 같은 이름의 객체로 다시 묶음(`-Infinity`는 f64 그대로 지나감).
- `latency`·`truePeakAll`·`window`·`box`·`lookahead` → 보고 칸 또는 별도 내보내기 `cwm_latency()` 등.
- `k`·`fir`(계수)는 **JS 쪽 것을 계속 씀** — `loop/loudness.ts`(내보내기 뒤 통합 LUFS)가 `masterDsp(sr).k/.fir`를 꺼내 쓴다. Rust는 같은 식으로 계수를 만들고, 시험이 두 계수의 차를 확인(아래).
- 세부: JS `meter(Math.fround(l), Math.fround(r))` — 계량 입력을 f32로 반올림한다. Rust도 `(l as f32) as f64`로 같게.

받아들임 기준(rust-perf와 Agent F가 같이 쓸 것 — 시험 등급을 같이 적음):
| # | 무엇 | 기준 | 등급 |
|---|---|---|---|
| M1 | 같은 입력(사인·잡음·0 dBFS 넘는 피크·무음·NaN 없는 극값) · 블록 128/64/480/37 · 설정 조합(clip on/off × lim on/off × ceiling −1/−0.1 dB × release) | 출력 표본 최대 차 ≤ 1e-12(초월함수 끝자리 차 허용 — V8 fdlibm vs Rust libm) · `clipped`·`limited` 수 같음 | unit(Node, 같은 wasm 바이트) |
| M2 | 트루피크 천장 | 리미터 켬: 출력의 4배 보간 피크 ≤ 천장(+1e-9) — JS 시험과 같은 성질 | unit |
| M3 | 지연 | `latency` = JS 값(W − 1) · 리미터 끔 → 0, 출력 = 입력(클립 끔이면 비트까지 같음) | unit |
| M4 | 계량 | `lufsM·lufsS·tpDb·grDb` 차 ≤ 1e-9 dB | unit |
| M5 | 할당·성장 | `process` 뒤 `memory.buffer.byteLength` 변화 0 · Rust 쪽 할당 0(세는 할당기 — PR #101 `rt_alloc.rs` 방식) | unit |
| M6 | 같은 작품 WAV | `music-render`로 같은 작품을 JS 마스터·Rust 마스터로 내보내 표본 차 ≤ 1e-9 · LUFS 같음 | integration(Node) |
| M7 | 실시간 | Chromium·묶인 앱에서 처리기 안 실제 사용 — 보고 `masterImpl: 'rust'`·끊김(놓침) 늘지 않음 | e2e(VM) · Windows 실장치는 남은 일 |
| M8 | 속도 | 같은 입력 블록당 시간 JS vs Rust(p50·p99) — **빨라지지 않으면 채택 안 함**(목적은 성능·안정성) | bench(VM — 2코어 공유, 숫자는 참고) |

### 1.4 `cw_drive` 인터페이스 (두 번째 — 상태 여럿)
JS 모양: `{ make() → st, process(st, L, R, o, n, pre, hard, mix, out, aa, osIdx), processR(st, L, R, o, n, PRE[], hard, MIX[], OUT[], aa, osIdx), latency(os, aa), coefs, shape }`.
- 상태 = 정수 핸들: `cwd_make() -> u32`(init에서 미리 잡은 고정 개수 칸 중 하나 — 다 차면 `u32::MAX` → 그 모듈은 JS 드라이브로; 조용히 버리지 않음) · `cwd_free(h)`(그래프 교체 때만 — 메시지 처리 쪽, 실시간 밖).
- `processR`의 램프 배열(PRE·MIX·OUT, 표본마다 값)은 in 칸 뒤 고정 칸 3개로 복사.
- `make`는 그래프 교체(`music-fx.ts` 49줄)에서만 불림 → 실시간 밖이라 핸들 배정이 안전.

### 1.5 고르기·되돌림 (실패 시 기존 구현으로)
- 고르는 곳 하나: 처리기 옵션 `processorOptions.kernels = { master: 'js' | 'rust' }`(기본 **'js'** — 사용자 승인 전 기본 경로 불변). WAV 내보내기도 같은 설정을 받음(소리 같게).
- 바이트 전달: `music-transport.ts`가 Pd·카디널처럼 `{ kind: 'rust-wasm', epoch, bytes }`를 보냄 → 처리기가 컴파일·`abi_version()` 확인·`init` → 짧은 **자기 시험**(고정 입력 1블록을 JS 커널과 같이 돌려 M1 기준) → 통과하면 그래프 갱신 때부터 Rust 커널.
- 되돌림 조건(하나라도): 컴파일 실패 · ABI 판 다름 · init 0 · 자기 시험 실패 · 처리 중 트랩. → JS 커널로 그 자리에서 바꾸고 보고에 `rustNote: '<까닭>'`(조용히 넘어가지 않음 — 화면 상태줄에 보임). 상태(리미터 덱·계량 고리)는 이어지지 않으므로 바뀌는 순간 계량이 다시 셈 — 보고에 표시.
- 끄는 스위치 하나로 이전 동작 그대로(JS 파일은 그대로 있음). 코드 되돌림은 커밋 단위(새 파일 + 작은 주입 변경).

### 1.6 파일 자리 (제안)
- Rust 크레이트: `engine/rust-dsp/`(작업 공간 하나 — `crates/cw_master`, `crates/cw_drive`, 공통 `crates/cw_abi`) · 빌드 `engine/rust-dsp/build-wasm.sh`(→ `app/src/worklets/rust/cw-dsp.wasm`, Pd·카디널과 같은 "만든 wasm을 커밋" 꼴) · `Cargo.lock` 커밋 · 의존성 0개 목표(libm이 필요하면 `libm` 크레이트, MIT/Apache-2.0).
- JS: `app/src/worklets/master-rust.ts`(공장) · `app/src/worklets/rust-module.ts`(모듈 보관 — `pd-module.ts`와 같은 꼴) · `app/src/app/rust-wasm-load.ts`.
- 시험: `app/src/loop/master-rust.test.ts`(M1–M6) · `engine/rust-dsp` 안 `cargo test`(Rust 쪽 단위·할당 0).
- **rust-perf가 다른 자리를 고르면 그쪽 실측·실험이 우선** — 이 표는 제안이다.

---

## 2. 기존 구조 분석
(작성 중 — 다음 커밋)

## 3. 기술 후보 비교
(작성 중)

## 4. 권장안·단계
(작성 중)

## 5. Philosophy fit
(작성 중)

## 6. 남은 위험·승인 대기
(작성 중)
