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

### 1.7 측정이 바꾼 순서 (11-25 21:55 — rust-perf `PERF_BOTTLENECK_MAP_20261125.md` 81979be 반영)
- rust-perf 실측: 소리 블록은 평균 예산의 3~11%(이미 여유 큼 — 마스터는 그중 24%) · **가장 큰 병목은 소리가 아니라 결과 한 바퀴의 CPU 상태 계산**(1000노드 dense `SimLive.step` 82ms — 그중 `form3d` 29%·`particles` 12%·`push-field` 7%) · 입자 2000·radius3 하나가 17ms로 60fps 예산을 넘음. 이 설계의 독립 재현은 §7.
- 그래서 **실제 첫 Rust 이전은 입자(`particles.ts`) → 형태(`form3d.ts`) → 밀어내기 장(`push-field.ts`)**, 오디오 `cw_master`는 "실시간 경로용 계약을 증명하는 작은 조각"으로 뒤로(이득 약 1%p — §6 실측). 이 절이 §1.1 표보다 우선.
- 같은 계약(§1.2)을 비실시간 상태 계산에 쓰는 법(입자 실험 `particles-rs.ts`가 이미 이 꼴 — 그쪽 미푸시 작업 파일을 읽어 확인):
  - 상태는 **wasm 메모리 위 Float32Array 보기**(x·y·a)를 JS 쪽 다른 코드(그리기·되살리기·궤적)가 그대로 읽고 씀 → 복사 0(진짜 zero-copy — 오디오와 달리 출력 배열을 우리가 소유).
  - 할당은 `init(count, seed)` 한 번 · 이후 grow 없음 → 보기가 떨어지지 않음. 숨은 상태(난수 위치)도 wasm 안 → 되살리기·분기 맞추기가 JS 판과 같음(원본·Undo 보호).
  - 초월함수는 JS `Math`를 들여와(import) V8과 비트까지 같게 — 마스터 시험(§6)의 1ulp 차를 피하는 좋은 방법. **권장: 오디오 커널도 기준이 JS인 동안은 같은 방법(sin·tanh·exp를 import)을 고려** — 다만 처리기 안에서는 import 호출 비용을 M8로 잼.
  - 스위치 기본 끔 · 파일 없음/올리기 실패 → JS 판 + 이유 기록(`particlesRsStatus`) = §1.5와 같은 뜻.
  - 어디서 도나: 지금 길 그대로(결과 바퀴 — 메인 또는 PERF-WORKER-01의 Worker). wasm이라 렌더러·Worker·Node 시험이 같은 바이트.

---

## 2. 기존 구조 분석 (읽은 코드 기준 — 2026-11-25 `dd61571`)

### 2.1 소리 경로 (실시간)
```
메인(화면) ──postMessage(epoch 붙은 메시지: music·play·stop·fill·sample·probe·cardinal-wasm·pd-wasm·pd-send)──▶ AudioWorklet 'cw-music'
                                                                                               │ MusicPlayer(시퀀서 시계 — 소리 스레드 안)
                                                                                               │ musicDsp(sr, epoch, makeRack, makeMaster, makeDrive)
                                                                                               │   ├ 트랙·모듈(JS: music-fx·rack-dsp·music-dsp)
                                                                                               │   ├ 랙 커널 = withPd(withCardinal(카디널 랙 wasm, 카디널 wasm), Pd wasm)  ← 트랙마다 고름
                                                                                               │   ├ 드라이브 커널 driveDsp(JS)
                                                                                               │   └ 마스터 커널 masterDsp(JS) — 표본마다 MS.step
◀──report(약 4096프레임마다)·seg·pong─────────────────────────────────────────────────────────────┘
```
- 실시간 안전 규칙은 이미 코드 주석·시험으로 지켜짐: process 안 새 배열 없음(보고 묶음만 report에서), 보이스·지연선은 graph()에서 미리, wasm 인스턴스는 build(메시지 처리) 때만.
- 블록 길이는 고정이라 가정하지 않음(renderQuantumSize). 조절 신호는 절대 프레임 32칸 격자 — 블록 크기와 무관하게 같은 소리.
- WAV 내보내기(`loop/music-render.ts`)는 **같은 공장**을 같은 순서로 부름 → 듣는 소리 = 내보내는 소리. Rust 커널도 이 규칙을 지켜야 함(§1.5).
- 다른 처리기: `cw-tap`(분석용 탭 — postMessage 덩어리 2048샘플, SharedArrayBuffer는 교차 출처 격리가 필요해 안 씀 — `audio-engine.ts` 400줄), `cw-sched-fm`(PR #101 실험 — 샘플 번호 예약), `cw-expr-voice`.

### 2.2 이미 있는 "다른 언어 → wasm" 엔진 (같은 꼴의 선례)
| 엔진 | 언어·빌드 | 라이선스 | wasm 크기 | 처리기 안 꼴 |
|---|---|---|---|---|
| `engine/puredata-lite` | C, wasi-sdk 34, `-O2 -ffp-contract=off` | BSD-3 | 2.43MB | `pde_*` C ABI · 고정 입력/출력/답 칸 · WASI 함수는 막대 stub(시계 0 — 결정적) |
| `engine/cardinal-lite` | C++, wasi-sdk | GPL-3.0-or-later(병합 전 변호사 게이트) | 0.57MB | `cl_*` C ABI · 같은 꼴 |
→ Rust 커널은 **이 두 엔진과 같은 꼴**(C ABI·고정 칸·결정적)로 만들면 처리기·메시지·로더·시험 틀을 그대로 재사용한다. wasm32-unknown-unknown이면 WASI stub도 필요 없다.

### 2.3 Electron 메인·IPC·사이드카
- `desktop/*.cjs`: 메인 프로세스가 Blender 사이드카(`blender-sidecar.cjs`), Pd 실행(`pd-main.cjs`·`pd-app-tx.cjs`), MCP 허브(`mcp-hub.cjs`), Code Mode 샌드박스(`cm-sandbox*.cjs`)를 자식 프로세스로 띄운다. 오디오 장치는 메인이 아니라 렌더러의 Web Audio가 잡는다.
- 묶인 앱 CSP: `script-src 'self' 'wasm-unsafe-eval'` — wasm은 이미 허용. 교차 출처 격리(COOP/COEP)는 없음 → SharedArrayBuffer·Atomics를 렌더러↔처리기 사이에 못 씀(지금 결정).

### 2.4 기존 Rust 실험 (PR #101 `claude/exp-sample-sched`, Draft · 병합 금지)
- `experiments/sample-sched/rust/` 크레이트 `cw_sched`: FM 목소리 + 샘플 번호 예약(TIME-01 늦음 정책) · `rtrb` 0.3 SPSC · 할당 0 시험 · 실행기 `cw-sched-exec`(JSON 줄 stdin/stdout) · Electron 중계 `desktop/sched-exec.cjs`.
- 같은 부하 비교(그 문서 표): 블록당 평균 Rust 2.8/50/189µs vs Worklet(오프라인 렌더, Web Audio 그래프 포함) 35/449/1,682µs (목소리 0/16/64). **같은 조건 비교가 아님**(그 문서가 스스로 밝힘) — Rust 쪽은 Web Audio 그래프가 없음.
- 그 문서의 권장: 1단계는 Worklet 샘플 예약, Rust 실행기는 Worklet 예산을 넘을 때 옮길 후보 — Windows 실장치 측정 뒤. **이 설계는 그 권장과 부딪히지 않는다**: Worklet은 그대로 두고 그 안의 계산만 Rust(wasm)로.

### 2.5 이 저장소에 지금 Rust가 없는 곳
`find . -name Cargo.toml -not -path '*/node_modules/*'` → 이 브랜치에는 0개(Rust는 PR #101 브랜치에만). `git grep -iw rust`는 주석·문서 몇 줄(sched-msg·cw-sched-fm·계획 문서)뿐.

## 3. 기술 후보 비교 (무조건 도입 금지 — 필요성·근거로)

판단 질문: 이 기술이 **지금 막힌 창작 행위**(목소리·모듈 수를 늘려도 끊기지 않는 소리, 정확한 순간, 더 깊은 DSP)를 여는가, 아니면 언어만 바꾸는가.

| 후보 | 무엇 | 이 앱에서의 득 | 비용·위험 | 근거(등급) | 판단 |
|---|---|---|---|---|---|
| **Rust → wasm 커널(처리기 안)** | 같은 AudioWorklet 안에서 JS 커널을 wasm으로 | 계산 속도(JIT 워밍업·GC 없음, 예측 가능한 시간) · 같은 바이트로 실시간·WAV 같음 · 장치 경로 그대로 | wasm 빌드 사슬(cargo+target 하나) · JS↔wasm 블록 복사 · 디버깅이 JS보다 어려움 | 앱 안 Pd·카디널 wasm 선례(실측) · PR #101 Rust 계산 9배 가벼움(조건 다름 — 참고) | **권장(1단계)** |
| Native Rust 사이드카(별도 프로세스 + 자기 오디오 장치) | cpal 등으로 Rust가 장치를 직접 | Web Audio 블록·스케줄 한계를 벗어남 · ASIO/WASAPI 독점 · 최저 지연 | 장치 경로 둘(브라우저와 Rust) · 동기화·클럭 드리프트 · IPC · 프로세스 수명 · 묶인 앱 배포 · Windows 실측 필수 | PR #101 IPC p50 0.26ms/최대 6.5ms(장치 없음) · 장치 연결 코드 없음 | 보류 — Worklet 예산을 실측으로 넘을 때(요청 표 32) |
| napi-rs (Node 네이티브 애드온) | 메인/렌더러 Node 쪽에서 Rust 함수 | 무거운 비실시간 일(분석·변환·파일)·Node API 직접 | **AudioWorklet 안에서는 못 씀**(처리기 범위에 Node 없음) · 플랫폼별 .node 빌드·서명 · Electron ABI 맞춤 | 구조상 사실(처리기 범위) | 실시간 오디오엔 불가 · 비실시간 무거운 일의 후보로만(§4 3단계) |
| FFI(C ABI) | 같은 프로세스 안 C ABI로 | wasm·native 둘 다 같은 내보내기 꼴 | native면 napi와 같은 배포 비용 | §1.2가 이미 C ABI | **ABI 꼴로 채택**(wasm에서도 extern "C") |
| Shared Memory(SharedArrayBuffer) | 렌더러↔처리기가 같은 메모리 | 메시지 객체 할당 없음(탭 덩어리·보고) · 큰 표본 전달 zero-copy | **교차 출처 격리(COOP/COEP) 필요** — 묶인 앱 보안 헤더 변경 · 외부 자원 로드 영향 | `audio-engine.ts` 400줄 한계 기록 | 보류 — 헤더 변경은 별도 승인, 측정으로 필요가 보일 때 |
| lock-free queue / ring buffer | SPSC 고리 | 실시간 쪽 잠금 없음 | SAB 없으면 같은 스레드 안에서만 의미 | PR #101 `rtrb`(Rust 안) | wasm 커널 **안**에서는 고정 고리(할당 없음)로 · 스레드 사이 고리는 SAB 승인 뒤 |
| SIMD(wasm simd128) | 4×f32 / 2×f64 벡터 | FIR·바이쿼드 묶음·여러 목소리 | f64x2만 — 이득 작을 수 있음 · f32로 내리면 소리 차이 → 청취 판단 필요 | 미측정 | 2단계 실험(측정 뒤) |
| typed buffer | Float64Array 보기로 wasm 메모리를 직접 | 객체 없이 숫자 칸 | grow 때 보기 무효 → init 뒤 grow 금지 규칙 | Pd 커널 선례 | **채택**(§1.2-3) |
| zero-copy | 처리기 출력 배열에 wasm이 바로 씀 | 블록 복사 2KB 없앰 | Web Audio 출력 배열은 JS 소유 — wasm 메모리 밖이라 **완전 zero-copy 불가**, 내부 단계 사이(마스터·드라이브 연결)는 wasm 안에서 가능 | 구조상 사실 | 커널을 여러 개 옮긴 뒤 wasm 안에서 이어 붙여 복사를 줄임(§4 2단계) |

## 4. 권장안·단계 (각 단계는 따로 되돌릴 수 있음)
- **0단계(지금)**: 계약(§1)·받아들임 기준(M1–M8)·되돌림 길 고정. 제품 기본 경로 그대로.
- **1단계 — `cw_master` wasm 커널(rust-perf 실험과 맞춤)**: `engine/rust-dsp` 크레이트 · `master-rust.ts` 공장 · 고르기 스위치 기본 'js' · M1–M6 unit/integration · M7 VM e2e · M8 bench. 빨라지지 않으면 멈추고 기록(채택 안 함).
- **2단계 — 드라이브·예약 FM**: `cw_drive`(핸들 표) · PR #101 `cw_sched`를 wasm 타깃으로(사용자 결정 뒤 — Draft 코드) · 마스터·드라이브를 wasm 안에서 이어 복사 줄이기 · SIMD 측정.
- **3단계 — 비실시간 무거운 일(선택)**: 분석(`audio-selection`·`groove`·`ddsp`·`loudness` 내보내기 뒤 계산)처럼 화면을 막는 계산이 측정으로 보이면 같은 wasm(Worker) 또는 napi-rs. RustAnything `profile`·`record/diff`가 이 층에 맞음(순수 함수·JSON 인자 — RUST_ANYTHING_ADOPTION 문서).
- **4단계 — 사이드카(조건부)**: Worklet 예산을 Windows 실장치에서 넘을 때만(요청 표 32 측정). 지금은 설계만.
- **하지 않는 것**: 시퀀서·작품 그래프·Undo·명령 층의 Rust 재작성 · 실시간 스레드에서 문자열·할당·잠금 · 결과를 숨기는 자동 전환(Rust가 실패하면 늘 보고에 보임).

### 실시간 규칙(모든 Rust 커널 — 시험으로 지킴)
1. `process` 안 할당·해제 0(세는 할당기 시험) · `memory.grow` 0.
2. 잠금·대기 없음(스레드 하나 안 — wasm은 단일 스레드, 원자 연산 없음).
3. 블로킹 호출 없음(시계·파일·로그 없음 — 로그는 숫자 칸에 세고 report에서 JS가 글로).
4. 패닉 = abort → JS가 잡아 JS 커널로(조용히 무음이 되지 않음).
5. NaN/Inf: 입력이 유한하지 않으면 JS와 같은 처리(`music-dsp.ts`는 마스터 앞에서 0으로) — 시험 항목.

### 실패 시 기존 구현으로 복귀
- 실행 중: §1.5 자동 되돌림(보고에 까닭). 배포: 스위치 기본 'js'. 코드: 새 파일 + 작은 주입 변경이라 커밋 되돌림 하나. JS 커널 파일은 지우지 않음(기준·되돌림 길) — 둘을 같이 유지하는 비용은 M1 시험이 늘 같은 결과를 확인해 갚음.

## 5. Philosophy fit
- **창작 가능성**: 넓힘 후보 — 같은 기계에서 더 많은 목소리·모듈·오버샘플·더 깊은 마스터 처리를 끊김 없이(측정으로 증명해야 함 — M8 전에는 "가능성"일 뿐).
- **직접 편집**: 줄이지 않음 — 매개변수·설정은 같은 작품 값(`masterCfg` 등) 그대로, 화면·노드 편집 그대로. DSP 식 자체는 JS와 Rust 두 곳에 있게 되므로 "식을 고치는 사람"에게는 두 곳 — 기준 시험(M1)이 어긋남을 바로 알림. **ASSUMPTION RUST-EDIT-01**: 사용자가 DSP 코드를 직접 고치는 길(앱 안 코드 편집)이 JS 커널에 있다면 Rust 커널은 그 길을 막지 않도록 스위치로 JS를 고를 수 있어야 함 — 그래서 JS를 남김.
- **구조 추출·정직**: 보고에 어느 구현이 소리를 냈는지(`masterImpl`)·되돌림 까닭을 실음 — 결과만 같다고 숨기지 않음.
- **매체 연결**: 영향 없음(마스터·드라이브는 소리 내부 단계, 매체 순서 강제 없음).
- **원본 보호·Undo**: 영향 없음 — 작품 문서·명령·Undo 층은 건드리지 않음(커널은 상태를 작품에 쓰지 않음).
- **타협**: 빠르지 않거나 소리가 기준과 다르면 채택하지 않는다고 기준에 적음(M1·M8).

## 6. 남은 위험·승인 대기
- 승인 대기(사용자): ① 1단계 결과를 보고 Rust 커널을 기본으로 켤지 ② PR #101 `cw_sched` 코드를 wasm 커널로 옮겨 올지(Draft·병합 금지 코드) ③ SharedArrayBuffer를 위한 교차 출처 격리 헤더(보안 설정 변경) ④ 사이드카·자체 장치 경로는 Windows 실장치 측정 뒤.
- 시험 근거(11-25 Agent A, `RUST_ANYTHING_ADOPTION_20261125.md` §4): `masterDsp` 클립·리미터·계량을 Rust로 옮긴 판이 native(x86-64)에서 실제 쓰는 범위 36사례 **비트까지 같음**, K-가중 계수만 8000Hz에서 1ulp 차 → M1 허용치 1e-12가 맞는 크기. napi 다리 포함 4.0배(VM 참고값). 옮길 때 지킬 세부: 리미터 지연선은 **Float32Array**(f32로 반올림됨) · `W = max(T+4, Math.round(0.0015·sr))`(JS 반올림) · `Math.max` NaN 전파.
- 블록 시간(11-25 VM 2코어 · 부하 평균 3.7 · 48kHz 블록 128 · 클립+리미터 켬 · 입력 sin 계산 포함): Rust native 평균 18.4µs(p99 37µs) vs JS 49.6µs(p99 131µs) = 예산 2,667µs의 0.7% vs 1.9%. **정직한 뜻**: 마스터만 옮겨서 버는 것은 예산의 약 1%p — 마스터는 "길을 증명하는 안전한 첫 조각"이지 큰 이득이 아니다. 큰 이득은 목소리·모듈 수에 비례하는 부분(드라이브 오버샘플·랙/트랙 DSP)에서 나와야 하므로 **rust-perf의 실제 작품 프로파일로 2순위를 정한다**. `step` 할당 0(세는 할당기, 20만 표본·reset 경로 포함)도 native에서 확인(`experiments/rust-anything-trial/rt_alloc.rs`).
- BLOCKED(VM): `wasm32-unknown-unknown` 표준 라이브러리 받기가 막힘(static.rust-lang.org 거절) → wasm 커널 빌드·M1(wasm)·M5·M7은 허용 목록이 열리거나 PC에서. native 판으로 식·기준은 먼저 확인 가능.
- 위험: 초월함수 끝자리 차(V8 fdlibm vs Rust libm) — 기준을 1e-12로 둠, 넘으면 같은 식의 다항 근사를 두 곳에서 쓰는 방법 검토 · wasm 빌드 사슬을 PC(Windows)에서 재현(rustup target add wasm32-unknown-unknown — 실 Windows 검증 남음) · Rust·JS 두 구현 유지 비용 · VM 벤치는 2코어 공유 기계라 숫자는 참고.
- 새 결함 질문 거리(FIX-OR-FEATURE-01): 지금 발견한 결함 없음. (마스터 `step` 표본 호출 구조는 결함이 아니라 Rust 경계에 맞지 않을 뿐 — 블록 모으기로 바꾸는 것은 "코드로" 범위로 봄.)

## 7. 독립 검증 (Agent F 일부 — rust-perf 결과)
### 7.1 PERF-MAP-01(81979be) 재현 — 11-25 21:53, 같은 VM, 그쪽 측정 틀을 이 작업 폴더에 잠깐 풀어 `PERF_ONLY=dsp,particles,graph`로 한 번(틀 파일은 커밋 안 함·지움)
- 부하: 내 실행 loadavg 7.8 → 9.0(그쪽 본 실행 3.5 → 3.2) — 같은 조건이 아님. 그래서 **p50과 순위**만 비교.
| 측정 | 내 p50 | 그쪽 p50 | 내 평균 / 그쪽 평균 |
|---|---|---|---|
| DSP block128 basic · drums-fm · poly-filter · perc-send | 0.048 · 0.060 · 0.068 · 0.180 ms | 0.038 · 0.058 · 0.065 · 0.248 ms | 1.29 · 1.35 · 1.33 · 0.90배 |
| SimLive.step 200 dense / 1000 dense | 17.2 / 105.1 ms | 16.1 / 73.7 ms | 1.53 / 1.61배 |
| SimLive.step 200 unfrozen(제품 길 아님) | 57.5 ms | 46.1 ms | 1.69배 — 얼린 것보다 3.3배 느림, 그쪽 정정(§2)과 같은 방향 |
| ParticleSim 2000 radius3·attract·lag4 | 26.5 ms | 16.3 ms | 2.42배 |
| ParticleSim 1000 | 0.663 ms | 0.652 ms | 같음 |
- 판정: **재현됨(방향·순위)** — 가장 큰 것은 결과 한 바퀴(dense 1000)와 큰 입자, 소리 블록은 p50이 예산의 2~7%. 절대값은 부하 때문에 내 쪽이 1~4배 큼(p99는 더 흔들림 — 그쪽 문서의 "VM 부하가 p99를 흔든다"와 같음). 등급: 같은 VM 재실행(독립 실행자, 같은 측정 틀 — 틀 자체의 독립 검토는 아님).
- 맞는지 따로 본 것: 마스터 커널 몫 — 그쪽 프로파일 "master-dsp step 24%" vs 내 직접 측정(리미터 켬, 입력 sin 포함) JS 블록당 50µs·Rust 18µs(§6). 마스터 기본 설정은 리미터 꺼짐이라 그쪽 몫이 더 작게 나오는 것이 자연스러움 — 어긋남 없음.
### 7.2 RUST-PART-01(3413dfe) 독립 검증 — 11-25 21:58~22:02, 그쪽 파일을 이 작업 폴더에 잠깐 꺼내 돌린 뒤 지움(커밋 안 함)
| 확인 | 방법 | 결과 | 등급 |
|---|---|---|---|
| 지문 기준이 진짜 JS 기준인가 | Rust `tests/fingerprint.rs`의 FINGERPRINT 글을 기반 커밋 `dd61571`의 `app/src/loop/perf-model.test.ts` 32줄(CW-408, 이번 작업 전부터 있던 JS 시험)에서 `git grep` | 같은 세 값 — Rust 쪽이 스스로 만든 기준이 아님 | 코드 대조 |
| cargo test | `cargo test --release`(다른 target 폴더) | 5/5 통과(CW-408 지문·mulberry32 처음 값·round/floor·나쁜 dt/force·긴 실행) | 재실행 |
| 차등 — **그쪽이 안 쓴 seed** | `node tools/perf/particles-diff.ts --runs 80 --seed 1234`(그쪽은 42·7·9) | 고정 6/6 · 성질 기반 80/80 비트 같음 | 재실행(native) |
| 시험이 차이를 잡는가(일부러 망가뜨림) | `lib.rs` 200줄 빠르기 상수 `0.12` → `0.12000000000000001`(1ulp) 후 같은 차등 | 고정 5/6 · 성질 기반 반례 찾음(65번 줄임) → 되돌린 뒤 원래대로 | 변이 시험 |
| 벤치 | `particles-bench.ts --rounds 3`(부하 3.9~4.8) | Rust native가 JS 대비 −42~68%(2000·r3: JS 19.7 → Rust 7.8 ms), 같은 구조 JS 대조군 대비 −37~57% — 그쪽 표(−43~68%)와 같은 크기 | 재실행(VM 공유) |
- 판정: **RUST-PART-01의 native 주장(비트 같음·빠름)은 재현됨.** 단 벤치의 Rust는 별도 CLI 프로세스 안에서 fdlibm(native)으로 잰 계산 시간이라 **제품 길(wasm + JS Math 들여오기 · 단계당 약 9n번 경계 넘기)** 의 시간이 아니다 — 그쪽 문서도 같은 말(−30% 목표를 wasm에서 넘는지 모름). wasm은 BLOCKED라 아무도 못 잼.
- 설계 계약과의 맞음(§1.2·§1.5·§1.7): C ABI(9개 내보내기) · init 한 번 할당·grow 없음 · Float32Array 보기 · 기본 JS·실패 시 JS + 이유 · 단계 중 실패는 감추지 않음 — 모두 맞음. 다른 점 하나: 그쪽은 wasm 파일을 `app/src/loop/rust/`(제안은 `app/src/worklets/rust/` — 처리기용). 결과 바퀴 쪽 모듈이라 `loop/` 자리가 더 맞음 → 이 설계를 그쪽에 맞춤(처리기 커널만 `worklets/rust/`).
- 권장(사용자 결정 거리): Q-RUST-1(wasm 대상 허용)이 풀리기 전까지 스위치 기본 JS 그대로. Q-RUST-2(같은 구조를 JS에 먼저 넣기 −8~36%, 비트 같음 확인됨)는 Rust를 기다리지 않고 얻는 몫이라 **"코드로"를 권장**(언어 전환이 목적이 아니라는 지시와 맞음).
