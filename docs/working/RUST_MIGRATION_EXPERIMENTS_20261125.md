# Rust 이전 실험 기록 — 2026-11-25 (Agent D)

> 사용자 지시(11-25 21:00 "RustAnything 도입 및 핵심 엔진 점진적 Rust 전환")의 Agent D 몫: 효과가 클 독립 모듈 하나부터 — 기존 동작 기록 → 기존 성능 → Rust 구현 → 잇는 곳 → 입출력 비교(차등) → 성질 기반 → 벤치(목표 −30%, 절대 기준 아님) → 기존과 병행·기능 스위치(기본 기존) → 실패 시 기존 복귀.
> 'Rust로 썼다'는 성과가 아니다. 이 문서는 **무엇이 실제로 확인됐고 무엇이 막혔는지**를 나눠 적는다.
> 읽은 원문: 위 지시 · AGENTS.md · PROJECT_VISION.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md · DEV_CHECKS.md · `app/src/loop/particles.ts`·`sim-live.ts`·`port-state.ts`(되살리기)·`trajectory.ts`(기록)·`perf-model.test.ts`(CW-405·CW-408)·`expr-wasm.ts`(우리 wasm 선례) 본문. 병렬 `RUST_INTEGRATION_ARCHITECTURE_20261125.md`(claude/rust-anything)는 실험 도중 원격에 없었고(→ 처음엔 ASSUMPTION), 21:55 뒤 올라온 판(7459c9b) §1.2 공통 ABI·§1.7(첫 이전 = 입자 → 형태 → 밀어내기)을 읽고 ABI를 맞춤(4절).

## RUST-PART-01 — CPU 입자 시뮬레이션(`particles.ts ParticleSim`)

### 1. 왜 이것부터(측정 근거: PERF_BOTTLENECK_MAP_20261125.md)
- 1000노드 dense 작품의 결과 한 바퀴 82 ms 중 약 절반이 CPU 상태 계산(3D 형태 29% · 입자 12% · 밀어내기 7%). 입자 하나(2000개 · radius 3 · attract · lag 4)가 혼자 평균 17 ms(60fps 예산 16.7 ms를 넘음).
- 입력·출력이 Float32Array 상태라 경계가 좁고, **결정적**이라 차등 시험이 "비트까지 같음"으로 판정할 수 있다. 이미 JS 쪽에 고정 지문 시험(CW-408)이 있어 기준이 단단하다.
- 후보 중 제외: 식·모듈레이션(이미 우리가 짠 wasm — EXPR-WASM-01), 이벤트 정렬(5백만 개/초 — 병목 아님), 그래프 순회(plan·controlAt — 원인이 알고리즘, Rust 경계가 작품 객체 복사를 늘림), 바이너리 처리(메시 base64 — 이미 네이티브, 원인은 형식).

### 2. 기존 동작 기록(뜻의 기준 = JS 판)
- 상태: x·y·a(Float32Array, 입자 수 10~2000) · t · lastSpeed. 숨은 상태: 난수 생성기(mulberry32, `seededRandom(seed·7919+1)`) · lag 고리(지난 방향 0~8단계).
- 생성: 입자마다 x, y, a 순으로 난수 3개(합 3n). 단계: 입자마다 1개(n).
- 단계: ① 12×12 칸에 입자를 번호 순으로 넣음 ② lag>0이면 지금 방향을 고리에 넣고 lag+1개만 남김 → 본 방향 = 가장 오래된 것 ③ 본 방향의 cos·sin(f64) ④ 입자마다 (2R+1)² 칸을 ox→oy 순, 칸 안은 번호 순으로 cos·sin 합(+ attract면 감싼 거리 d − round(d) 합) → 평균 방향 atan2 → 각 차이를 atan2(sin, cos)로 감싸 coupling만큼 돎(+ attract) + noise·(난수 − 0.5)·π → f32로 저장 ⑤ 빠르기 v = speed·(0.15 + 0.6·force)·0.12, 위치 = ((x + cos(a)·v·dt) mod 1 + 1) mod 1 → f32.
- 거르기: dt가 양의 유한수가 아니면 아무것도 안 함 · force는 유한하면 0~4로 자름, 아니면 0 · lag·radius는 round 후 자름(NaN이면 lag = 안 씀, radius = 이웃 고리가 안 돎).
- 바깥에서 쓰는 곳(모양을 지켜야 하는 것): SimLive(만들기·단계) · `entrain`(a를 직접 바꿈) · `neighbourGraph`·`coherence`(x·y·a 읽기) · 되살리기(port-state: x.set·t·lastSpeed + **더미 단계로 난수 위치 맞추기**) · 궤적 기록(trajectory: x·y·a 복사 + t·lastSpeed) · 결과 화면(lastSpeed) · 그리기.
- 고정 지문: `perf-model.test.ts` CW-408(n = 10·300·2000, seed 3, 300단계, force (i%17)/8).

### 3. 기존 성능(같은 VM, JS)
PERF-MAP 본 실행: step 300 평균 0.157 ms · 2000 1.84 ms · 1000 radius3·attract·lag4 4.39 ms · 2000 radius3·attract·lag4 **17.0 ms**(p99 25.9). 아래 벤치(번갈아)도 같은 크기.

### 4. Rust 구현과 잇는 곳
| 파일 | 무엇 |
|---|---|
| `engine/rust-particles/src/lib.rs` | `Sim`(같은 순서·같은 연산) · `abi` 층(모든 대상에서 컴파일·cargo test — wasm 전용은 가져오기·할당기·패닉 처리뿐) · mulberry32(u32 산술 = `>>>0`·`Math.imul`) · JS `Math.round`/`floor` 규칙 · **step 안 할당 없음**(칸 나누기 = 미리 잡은 CSR, lag 고리·작업 칸 미리) · 칸 감기 표(입자·칸마다 % 두 번 대신 — 값 같음) · 감싼 거리를 비교 셋으로(d ∈ [−1,1]에서 d − round(d)와 IEEE 연산이 같음 — 주석에 이유) · 삼각함수는 **밖에서 받음**(`Trig`) · wasm C ABI(`abi_version`=1 · `init`→1/0(입자 수 > 100,000이면 0) · `ptr_x/y/a`·`get/set_t`·`get/set_last_speed`·`step`) + 늘리기만 하는 할당기(init 한 번) |
| `engine/rust-particles/src/fdlibm.rs` | **네이티브 시험 전용** fdlibm cos·sin·atan2(Sun 1993 허락 문구 유지) — V8 `ieee754.cc`와 같은 식. 큰 각도(> 2^19·π/2) 줄이기는 안 옮김(그 범위면 멈추고 알림) |
| `engine/rust-particles/src/bin/particles-cli.rs` | 네이티브 차등·벤치 입구(run·trig·bench) |
| `engine/rust-particles/tests/fingerprint.rs` | CW-408 지문이 JS와 같음 · mulberry32 처음 값 · round/floor 규칙 · 나쁜 dt/force · 긴 실행 범위 |
| `engine/rust-particles/build-wasm.sh` | wasm 짓기 → `app/src/loop/rust/cw_particles.wasm` (**BLOCKED**, 6절) |
| `app/src/loop/particles-rs.ts` | 스위치 `PARTICLES_RS.on`(기본 **false**) · `makeParticleSim` · `ParticleSimRs extends ParticleSim`(x·y·a = wasm 메모리 위 Float32Array 보기, t·lastSpeed = wasm 접근) · 삼각함수 가져오기 `{ m: { jcos: Math.cos, jsin: Math.sin, jatan2: Math.atan2 } }`(→ V8과 같은 값) · 시뮬레이션마다 인스턴스 하나(메모리가 init 뒤 안 커짐 → 보기가 떨어지지 않음) |
| `app/src/loop/sim-live.ts` | 한 줄: `new ParticleSim(…)` → `makeParticleSim(…)`(스위치 꺼짐이면 같은 생성자) |

- 잇는 방식: 기존 선례(EXPR-WASM-01 — 우리 wasm + JS Math 가져오기 · CSP 'wasm-unsafe-eval' 이미 있음)를 따랐고, 구조 문서 §1.2 공통 ABI(abi_version·init 1/0·문자열 없음·init 뒤 메모리 안 커짐·패닉 = 트랩 → JS)와 맞췄다. 다른 점(의도): 오디오 커널의 'f64 표본 + in/out 칸 복사' 대신 상태를 **wasm 메모리 위 Float32Array 보기**로 바깥과 나눠 씀(JS 판이 f32 상태라 — 복사 0) · 단계 중 트랩이면 그 시뮬레이션을 JS로 몰래 이어 가지 않고 예외를 올림(난수 위치가 wasm 안이라 이어 가면 결정성이 깨짐 — §1.5의 '되돌림'은 다음에 만드는 시뮬레이션부터). 보기 방어: 단계 전 `x.buffer !== memory.buffer`면 멈춤(조용히 옛 보기 안 씀). wasm-bindgen 같은 생성 도구는 쓰지 않음(의존 0, C ABI 10개).
- 물러나기: 스위치 꺼짐 = JS · 켜도 wasm 파일 없음/못 올림/인스턴스 실패 = JS + 이유(`particlesRsStatus().why`) · 단계 중 wasm이 실패하면 스위치를 끄고 **그 예외를 감추지 않음**(다른 난수로 조용히 이어 가면 결정성이 깨지므로).
- 실시간 오디오 경로는 건드리지 않음(입자는 결과 화면 바퀴 — 메인 스레드).

### 5. 검증(증거 등급)
| 무엇 | 등급 | 결과 |
|---|---|---|
| 삼각함수 비트 비교 — V8 Math ↔ Rust(`tools/perf/particles-trig-diff.ts`, 각 2,000,000개: ±2π·±1000 누적각·f32 각·±700 이웃 합) | 실측(네이티브) | **glibc: cos 66,367 · sin 65,846 · atan2 432,633개 다름** → 네이티브 표준 함수로는 비트가 안 맞음. **fdlibm 옮긴 판: 0 · 0 · 0** |
| 고정 사례 차등(JS ↔ Rust 네이티브, a·x·y 바이트 전부 + t·lastSpeed) | 실측(네이티브) | CW-408 세 조건 + 넓은 설정 셋(n 2000 radius3·attract·lag4 / n 1000 speed 5·noise 1·attract −1·lag 8·force 4 / dt 0.25·speed 0) **6/6 비트 같음** |
| 성질 기반(fast-check — 입자 수·seed(음수 포함)·단계·dt(1e-9 포함)·설정 전 범위·force 범위 밖(−2~10)) | 실측(네이티브) | 100(seed 42) + 60(seed 7) + 60(seed 9) + 300(seed 2026, ABI 층 고친 뒤) = **520/520 비트 같음**, 반례 없음 |
| 긴 실행(누적 각이 커짐) | 실측(네이티브) | n 300 · 20,000단계 · noise 1(최대 |a| 385 rad) / n 200 · 10,000단계 · radius3·attract 0.5·lag 6(최대 655 rad) — **둘 다 비트 같음** |
| JS 대조군(그때 `particles-js-opt.ts` — Rust와 같은 구조의 JS, 지금은 제품 particles.ts에 들어감 → 11절)도 같은 시험 | 실측 | 같은 520사례 + 고정 6 **비트 같음**(구조 바꿈이 뜻을 바꾸지 않음) |
| cargo test(`tests/fingerprint.rs`) | 실측(네이티브) | 6/6 — **Rust 판이 JS CW-408 고정 지문을 그대로 냄** · ABI 층(init 거절·포인터·접근)이 Sim과 같음 |
| 잇는 곳(`src/loop/particles-rs.test.ts`) | unit + **가짜 wasm 출구**(진짜 Memory, 안은 JS 기준 판) | 5/5 — 기본 꺼짐 = 같은 생성자 · 보기·접근·기본값 넘기기 · 바깥 수정(entrain·x.set·t)이 다음 단계에 · SimLive 켜고 끈 정렬도 흐름 같음 · 물러나기(인스턴스 실패·ABI 판 다름·init 거절)·실패를 감추지 않음. **진짜 Rust wasm은 아님** — wasm 전용 줄(가져오기·할당기·패닉)은 **컴파일도 못 해 봄** |
| 기존 시험 | unit | `check:changed` 단위 3,138 통과 · 1 실패 = `tools/notices.test.ts`(이 worktree의 node_modules 링크에서 `npm ls`가 ELSPROBLEMS — 이 변경을 빼도 같음, 환경 문제) · 화면 핵심 묶음 **@core 17/17 통과**(실제 빌드 · 2.7분) |
| **wasm 판 차등·벤치** | — | **NOT RUN(BLOCKED, 6절)** — `particles-diff.ts --wasm`은 만들어 두었지만 한 번도 돌지 않음 |

### 6. 벤치 — 번갈아 5라운드(`tools/perf/particles-bench.ts`, 원자료 `evidence/PERF-20261125/particles-bench-native.json`, 라운드마다 차례를 돌림, 부하 2.8~3.3)
| 설정 | JS 평균 | JS 대조군(같은 구조 JS) | **Rust 네이티브** | 대조군 −% | Rust −%(JS 대비) | Rust −%(대조군 대비) |
|---|---|---|---|---|---|---|
| n=300 기본 | 0.230 | 0.201 | 0.132 | 12.7 | 42.9 | 34.6 |
| n=2000 기본 | 2.264 | 2.189 | 1.156 | 3.3 | 49.0 | 47.2 |
| n=1000 radius3·attract·lag4 | 6.313 | 4.886 | 2.424 | 22.6 | 61.6 | 50.4 |
| n=2000 radius3·attract·lag4 | 25.98 | 18.49 | **8.28** | 28.8 | **68.1** | 55.2 |
(ms, 라운드 중앙값. p95도 같은 꼴: 2000·r3 JS 34.1 → Rust 12.9)
- 읽는 법: 같은 구조로 바꾼 JS가 3~29%, 그 위에 **언어(네이티브 컴파일)** 가 35~55% 더. 첫 Rust 판은 attract 경우 오히려 20~39% **느렸다**(감싼 거리 round를 정수 변환 floor로 셈) → 같은 값의 비교 셋으로 바꾼 뒤 위 표. 이 고침은 JS 대조군에도 넣어 공정하게 비교.
- **이것은 네이티브 x86_64 값이지 wasm 값이 아니다.** 제품은 wasm(화면 스레드)이고 삼각함수를 JS에서 가져와 부르는 비용(단계당 약 9n번)이 더해진다. 목표 −30%를 wasm에서 넘는지는 **모름**.

### 7. 막힌 것 — BLOCKED
- **wasm32 대상 표준 라이브러리**: `rustup target add wasm32-unknown-unknown` → `static.rust-lang.org` 연결이 프록시 정책으로 거절(403, 재시도 안 함 · 다른 길로 돌아가지 않음). 이 VM의 rustc 1.97.0에는 x86_64 표준 라이브러리만 있다(rust-src 없음 → build-std도 불가). crates.io는 열려 있지만 core/std는 거기 없다.
- 그래서: wasm 판 짓기·wasm 차등(`--wasm`)·wasm 벤치·Electron 화면 안 측정 = 못 함. 스위치는 켜도 JS 판이다(이유가 상태에 남음).
- 풀리면 순서: `engine/rust-particles/build-wasm.sh` → `npx vitest run src/loop/particles-rs.test.ts` → `node tools/perf/particles-diff.ts --wasm --runs 300` → 벤치(Node + Chromium 화면 스레드) → 결과가 −30%를 넘고 비트가 같으면 스위치 기본값을 바꿀지 **사용자에게 묻기**(지금은 바꾸지 않음).

### 8. 판단
- 지금: **기존 JS 판 유지(기본)**. Rust 판은 스위치 뒤에만 있고 wasm이 없어 실제로는 꺼져 있는 것과 같다.
- 네이티브 증거로는 뜻(비트)이 같고 빨라질 여지가 크다. 다만 그 이득이 wasm에서 남는지가 핵심이고 그것은 막혀 있다.
- 같은 구조의 JS(대조군)만으로도 무거운 설정에서 23~29%가 나온다 → Q-RUST-2 '코드로'로 제품 JS에 넣음(11절).

### 9. Philosophy fit
- 넓힌 것: 큰 입자 수·넓은 이웃(radius 3)·attract·lag를 실시간 예산 안에서 쓸 여지(창작 가능성 — 지금은 2000개 radius 3가 혼자 예산을 넘음).
- 지킨 것: 결정성(같은 seed·같은 입력 = 같은 상태, 비트까지) · 되살리기의 난수 위치 맞추기 · 직접 편집(상태 배열을 그대로 읽고 씀 — entrain·고르기·궤적) · Undo/원본(작품 문서 무관) · 기본 동작 그대로.
- 줄인 것: 없음. 임시 선택(ASSUMPTION): 잇는 방식(C ABI + 인스턴스 하나당 시뮬레이션 하나).

### 10. 남은 위험
- wasm→JS 삼각함수 부르기 비용 미측정. 큰 각도(> 82만 rad) fdlibm 줄이기 미이식 — 네이티브 시험 전용이라 제품 wasm에는 해당 없음(제품은 JS Math를 씀).
- 인스턴스마다 wasm 메모리(최소 64 KB) — 1000노드 dense 작품(입자 약 70개)이면 약 4.5 MB.
- 바깥 코드가 x·y·a를 **새 배열로 바꿔 끼우는** 곳이 생기면(지금은 없음 — set·직접 쓰기만) 보기와 어긋난다 → `readonly` 형식이 막고 있음.

### 11. Q-RUST-2 '코드로'(총괄 지시 11-25) — 같은 구조를 JS 판(particles.ts)에 먼저
- 바꾼 것(`app/src/loop/particles.ts` `ParticleSim.step`만): 바퀴마다 새 배열 없음(칸 나누기 = 생성 때 잡은 CSR · next·cos·sin · lag 고리 9칸) · 칸 감기 표 · 감싼 거리 비교 셋. 더하는 순서·난수 순서·f32/f64 자리 그대로. 옛 단계는 `tools/perf/particles-js-old.ts`에 그대로 남겨 대조군으로(제품 아님).
- 뜻 같음: CW-408 고정 지문 시험 통과(`perf-model.test.ts` — 지문 글 그대로) · `particles-diff.ts` 고정 6 + fast-check **300/300**(seed 1125) — **옛 JS = 새 JS = Rust** 비트 같음 · 긴 실행 2개(20,000·10,000단계, 최대 |a| 655 rad) 새 JS = Rust 비트 같음 · 단위(logic) 2,148 통과(1 실패 = notices.test, 위 환경 문제) · e2e **@core 17/17**(실제 빌드).
- 벤치(번갈아, `evidence/PERF-20261125/particles-bench-qrust2.json` 5라운드 + 7라운드 한 번 더 — 라운드 중앙값, ms):

| 설정 | 옛 JS | 새 JS(제품) | Rust 네이티브 | 새 JS −% | 
|---|---|---|---|---|
| n=300 기본 | 0.193 / 0.209 | 0.178 / 0.220 | 0.120 / 0.152 | +8.2 / −5.5 |
| n=2000 기본 | 1.843 / 2.070 | 2.153 / 2.327 | 1.040 / 1.032 | **−16.8 / −12.4**(느려짐) |
| n=1000 radius3·attract·lag4 | 5.357 / 5.623 | 3.500 / 5.114 | 1.936 / 2.395 | +34.7 / +9.1 |
| n=2000 radius3·attract·lag4 | 18.43 / 25.29 | **12.75 / 17.36** | 7.44 / 7.86 | **+30.9 / +31.3** |
(왼쪽/오른쪽 = 두 번의 벤치. −%의 + = 빨라짐)
- 읽는 법: 무거운 설정(넓은 이웃·attract)에서 30% 안팎 줄어 2000·r3가 60fps 예산(16.7 ms) 근처로 내려옴. 기본 설정(radius 1)은 **이 벤치(단계마다 시계)로는 12~17% 느리게** 나왔으나, 같은 VM에서 300단계를 이어 재는 방식(`/tmp` 임시 비교, 6회 중앙값)에서는 옛 3.08 → 새 2.59 ms로 빨랐다 — 부하 흔들림 안의 차이로 보고 판정 보류. **기본 설정의 회귀 여부는 PC에서 다시 잼**(아래 PC 실행 4). 1 ms 단위라 바퀴 예산에 주는 영향은 작다.
- 판단: 무거운 설정 이득이 크고 뜻이 같아 넣음(스위치 없음 — 같은 함수의 같은 값). 기본 설정이 PC에서도 느리면 그 부분만 옛 구조로 되돌릴지 다시 묻는다.

### 12. PC 실행(Windows — VM에서 wasm 대상이 막혀 PC에서 할 일)
VM에서 `rustup target add wasm32-unknown-unknown`이 막혀 있으므로(7절) 아래를 **사용자 PC(Windows, PowerShell)** 에서. Rust 설치가 없으면 1번은 새 설치라 사용자 승인 뒤.
```powershell
# 0) 브랜치 받기(작업 폴더는 사용자 저장소 사본 — main은 건드리지 않음)
git fetch origin claude/rust-perf
git worktree add ..\cw-rust-perf origin/claude/rust-perf
cd ..\cw-rust-perf
# 1) (없을 때만 — 설치 승인 필요) Rust: https://rustup.rs 의 rustup-init.exe, 또는
winget install Rustlang.Rustup
# 2) wasm 대상
rustup target add wasm32-unknown-unknown
# 3) Rust 시험(네이티브) + wasm 짓기
cd engine\rust-particles
cargo test --release                       # 6/6 바람 (CW-408 지문)
cargo build --release                      # particles-cli.exe (차등·벤치용)
cargo rustc --release --lib --target wasm32-unknown-unknown --crate-type cdylib
New-Item -ItemType Directory -Force ..\..\app\src\loop\rust | Out-Null
Copy-Item target\wasm32-unknown-unknown\release\cw_particles.wasm ..\..\app\src\loop\rust\cw_particles.wasm
cd ..\rust-push
cargo test --release                       # 1/1 (ABI 층)
cargo build --release                      # push-cli.exe
cargo rustc --release --lib --target wasm32-unknown-unknown --crate-type cdylib
Copy-Item target\wasm32-unknown-unknown\release\cw_push.wasm ..\..\app\src\loop\rust\cw_push.wasm
cd ..\rust-form3d
cargo build --release                      # form3d-cli.exe (차등·벤치만 — 제품에 잇지 않음)
cd ..\..\app
npm ci
# 4) 확인 — 순서대로, 결과 파일은 docs\working\evidence\PERF-20261125\ 에
npx vitest run src/loop/push-rs.test.ts src/loop/form3d-fingerprint.test.ts src/loop/incremental-check.test.ts   # 잇는 곳·지문·Q-PERF 차등
node tools/perf/push-diff.ts --runs 300                                         # 네이티브 Rust push = JS
node tools/perf/form3d-diff.ts --runs 300                                       # 옛 JS = 새 JS · Rust form(네이티브)
node tools/perf/pow-diff.ts 2000000                                             # Windows V8 pow ↔ fdlibm 옮긴 판(참고)
node --expose-gc tools/perf/push-bench.ts --rounds 5
node --expose-gc tools/perf/form3d-bench.ts --rounds 5
node tools/perf/particles-trig-diff.ts 2000000                                   # 네이티브 fdlibm = V8 (mismatches 0·0·0 바람)
npx vitest run src/loop/particles-rs.test.ts src/loop/perf-model.test.ts          # 잇는 곳 5 + 지문
node tools/perf/particles-diff.ts --runs 300 --seed 42                           # 네이티브 Rust = JS (옛·새)
node tools/perf/particles-diff.ts --wasm --runs 300 --seed 42                    # ★ wasm Rust = JS — 처음 도는 길
node --expose-gc tools/perf/particles-bench.ts --rounds 5 --out ..\docs\working\evidence\PERF-20261125\particles-bench-pc-native.json
node --expose-gc tools/perf/particles-bench.ts --rounds 5 --wasm --out ..\docs\working\evidence\PERF-20261125\particles-bench-pc-wasm.json   # ★ 목표: Rust(wasm)가 새 JS보다 −30%
npx vitest run -c tools/perf/vitest.perf.config.ts                               # 전체 지도 PC 판(.check\perf-map\*.json)
```
- push wasm은 아직 차등·벤치 도구에 `--wasm` 길이 없다(다음 일 — 지금은 잇는 곳 시험만). 입자 wasm이 PC에서 통과하면 같은 꼴로 더한다.
- 바라는 결과: `--wasm` 차등이 "고정 6/6 · 성질 300/300 비트 같음". 하나라도 다르면 스위치를 켜지 않고 그 반례(출력에 나옴)를 보낸다.
- 그 뒤(별도 결정): wasm 바이트를 커밋할지, `PARTICLES_RS.on` 기본값을 바꿀지 — **사용자에게 묻는다**(지금은 기본 꺼짐). Electron 화면 안 확인(결과 바퀴에서 실제로 Rust 판이 도는지)은 스위치를 켜는 길(설정 칸)이 아직 없어 다음 일.
- `bash engine/rust-particles/build-wasm.sh`(Git Bash)도 3번의 wasm 짓기·복사와 같은 일.

## RUST-FORM-01 — 3D 형태 표면 단계(`form3d.ts SurfaceForm.step`) · 11-25 22:4x(총괄 지시 2)
- 측정: 1000노드 dense 한 바퀴의 자기 시간 29%(가장 큼). 한 단계(dt 1/60 = 하위 단계 4번 · 바람 2 · 입자 600 누르기): detail 4(642점) 0.21 ms · detail 5(2562점) 0.78 ms.
- **JS 판 구조 먼저**(`form3d.ts`): 누르기 칸을 생성 때 잡아 비움(바퀴마다 새 배열 없음) · 자리 찾기 표를 한 번 꺼냄(vertexAt과 같은 식) · `max(0, dot)`이 +0이면 거듭제곱을 부르지 않음((+0)**6 = +0, 곱셈 식은 그대로라 0의 부호까지 같음). 옛 단계는 `tools/perf/form3d-js-old.ts`.
- 뜻 같음: **새 고정 지문 시험** `src/loop/form3d-fingerprint.test.ts`(바꾸기 전 코드로 뽑음 — detail 3·4·5 · 바람·숨·입자 누르기·큰 값) 통과 · `form3d-diff.ts` 고정 5 + fast-check 300(seed 1125) **옛 JS = 새 JS 305/305**.
- Rust 판 `engine/rust-form3d`: 같은 순서·같은 연산, 메시(pos·이웃)·자리 찾기 표는 **JS가 만든 것을 받음**(Math.hypot 등 생성 식은 옮기지 않음 — 상태 아님), step 안 할당 없음.
  - 삼각 = fdlibm 옮긴 판(V8과 비트 같음). **pow는 V8과 같게 옮기지 못함**: glibc pow는 V8과 약 10%, fdlibm e_pow 옮긴 판도 약 4.5%(밑 [0,1]·지수 6, 200만 개 — `tools/perf/pow-diff.ts`) 끝자리가 다르다. 두 예에서 옮긴 판이 참값에 더 가까웠음(V8은 다른 알고리즘으로 보임 — 무엇인지 못 찾음). 제품 wasm은 JS Math.pow를 가져오므로 이 차이가 없다(설계).
  - 차등(네이티브): 바람 0인 155열 **비트 같음**(pow가 값에 안 닿음) · 바람이 있는 150열도 **150/150 비트 같음**(pow의 f64 끝자리 차이가 f32 상태로 저장될 때 사라짐 — 늘 그렇다는 보장은 아님).
- 벤치(번갈아 5라운드, `evidence/PERF-20261125/form3d-bench-native.json`, ms 평균 중앙값): detail 4 옛 JS 0.211 · 새 JS 0.206(−2.7%) · Rust 0.163(−23%) / detail 5 옛 0.780 · 새 0.815(+4.4%, 흔들림 안) · Rust 0.563(−28%, 새 JS 대비 −31%).
- **판단: 목표(−30%)에 못 미쳐 Rust 판은 잇지 않음(스위치 없음 — 기존 JS 유지).** 원인: 하위 단계마다 꼭짓점 절반에서 pow를 부르는데 그 비용(네이티브는 소프트웨어 fdlibm)이 Rust 단계 시간의 상당 부분이고, 이웃 모으기는 메모리 접근이 대부분이라 언어 차이가 작다. wasm에서는 pow를 JS에서 가져오므로 더 나아질지 나빠질지 모름. JS 구조 바꿈은 뜻이 같고 할당을 없애 남김(속도는 흔들림 안).

## RUST-PUSH-01 — 입자 밀어내기 장 CPU 단계(`push-field.ts stepPushCpu`) · 11-25 22:5x
- 측정: 1000노드 dense 한 바퀴 자기 시간 7%. 제품 기본은 WebGPU(CPU 판은 GPU를 못 쓸 때·다시 돌리기·시험의 기준).
- JS 판 구조: **바꿀 것 없음**(이미 형식 배열·할당 없음·Math.fround로 f32 흉내) → 대조군 없음.
- Rust 판 `engine/rust-push`: f32 연산 그대로(f32 두 수의 +−×÷√를 f64로 한 뒤 f32로 반올림 = f32로 바로 한 것 — 이중 반올림 없음). 초월함수 없음.
- 차등(네이티브): 고정(입자 1만·120단계·중심 움직임) + fast-check **300/300 비트 같음**(입자 0~4000·1만, limit 작음/큼, 반경 0, 힘 ±50, 감쇠 0~20, 상자 1e-6~4, dt 0·1e-9·0.5) — pos·vel 바이트 + 단계마다 반경 안 수·돌린 수 · cargo test ABI 층 1/1.
- 벤치(번갈아 5라운드, `evidence/PERF-20261125/push-bench-native.json`): 입자 2천 JS 0.126 → Rust **0.028 ms(−77%)** · 1만 0.585 → **0.152 ms(−74%)**.
- 잇는 곳 `app/src/loop/push-rs.ts`: 스위치 `PUSH_RS.on` **기본 끔** · `stepPushCpuSel`이 sim-live·push-traj의 CPU 단계 자리(한 줄씩). 상태는 JS 배열이 주인 — 단계마다 wasm 칸으로 복사·되복사(1만 = 왕복 320 KB, **이 비용은 wasm이 없어 못 잼**). wasm 실패 = 그 단계를 JS 판으로 다시(상태 그대로라 값 같음) + 스위치 끔. 시험 `src/loop/push-rs.test.ts` 3/3(가짜 wasm 출구 — 진짜 Rust wasm 아님).
- 판단: 네이티브로는 목표를 크게 넘음 → 스위치 뒤에 둠(기본 끔). 켤지는 PC wasm 결과(복사 비용 포함) 뒤 사용자에게.

### 질문 거리
- **Q-RUST-1** wasm 대상 내려받기 허용(`static.rust-lang.org`) 또는 사용자 PC에서 `rustup target add wasm32-unknown-unknown` 후 build-wasm.sh — 승인 대기.
- **Q-RUST-2** → 총괄 답 '코드로' — 11절에서 함.
- **Q-RUST-3** 기본 설정(radius 1)에서 새 JS가 느려졌는지 — PC 벤치로 확인 뒤, 느리면 그 경우만 옛 구조로(코드로) 할지.

### 13. Q-RUST-1 PC 실행 결과(11-26 06:10~06:33 · 사용자 06:04 "러스트 관련은 허가할게")
- PC: i5-12400F · Windows · node v24.22.1 · rustc/cargo 1.100.0 stable (msvc). **Rust는 이미 깔려 있었다.** 새로 받은 것은 `rustup target add wasm32-unknown-unknown`(rust-std) 하나. 작업 사본은 ui-r5 git archive → `Documents\Creative-Workstation\rustq1\cw-rust`(PC에는 저장소 사본이 없음).
- 짓기: particles 네이티브 시험 6/6 · wasm 12,713바이트. **push wasm은 처음에 실패**했다: `core::arch::wasm32::f32_sqrt`가 stable에서 불안정 기능(E0658 wasm_numeric_instr)이었다. 코드로 고쳤다(0d58abac): wasm 쪽만 std로 짓고 `f32::sqrt`(f32.sqrt 명령, IEEE 정확 반올림)를 쓴다. 패닉은 abort 트랩 그대로다. 그 뒤 push 시험 1/1, wasm 12,862바이트. sha256은 `evidence/PERF-20261125/pc-q1/wasm-sha256.txt`.
- 차등(PC 실측):
  - 입자 네이티브 Rust = JS, 고정 6/6 · 성질 300/300 비트 같음.
  - **입자 wasm Rust = JS, 고정 6/6 · 성질 300/300 비트 같음(seed 42).**
  - 같은 wasm 바이트를 VM(Linux V8)에서 seed 7로 다시 돌려도 6/6 · 300/300 같았다.
  - trig cos/sin/atan2 0/0/0.
  - push 네이티브 차등 300 통과.
  - form3d: 옛 JS = 새 JS = Rust, 0 어긋남.
  - pow-diff는 참고용(fdlibm 옮긴 판 ≠ Windows V8 pow — 제품은 JS Math를 가져오므로 쓰지 않음).
- 벤치(PC, 평균 ms · 5회 × 200, 같은 프로세스 · `pc-q1/particles-bench-pc-*.json`). '줄어듦'은 wasm이 지금 JS보다 얼마나 빠른가다.

| 설정 | 옛 JS | 지금 JS | Rust 네이티브 | **Rust wasm** | 줄어듦(wasm, 지금 JS 대비) |
|---|---|---|---|---|---|
| n=300 기본 | 0.134 | 0.106 | 0.080 | 0.076 | **−28.1%** (목표 −30% 조금 못 미침) |
| n=2000 기본 | 1.213 | 1.303 | 0.713 | 0.686 | **−47.4%** |
| n=1000 r3·attract·lag4 | 3.053 | 2.411 | 1.427 | 1.634 | **−32.2%** |
| n=2000 r3·attract·lag4 | 10.18 | 8.158 | 4.783 | 5.399 | **−33.8%** |

- Q-RUST-3(기본 설정 회귀): PC에서도 n=2000 기본은 지금 JS가 옛 JS보다 **6~7% 느렸다**(두 번 모두: −6.2%, −7.4%). 무거운 설정은 20~25% 빨랐다. 절대 차는 0.08 ms다. 11절 판단대로, 그 부분만 옛 구조로 되돌릴지는 묻는다. wasm 스위치를 켜면 이 경로는 쓰이지 않는다.
- push: 네이티브 Rust가 JS보다 4~5배 빠르다(2000 0.08→0.018 ms, 10000 0.39→0.087 ms). **push wasm의 차등·벤치 길(`--wasm`)은 아직 없다**(다음 일).
- form3d: Rust가 이득 없음(detail 5에서 오히려 느림). 잇지 않는다는 결정 그대로.
- 남은 것: wasm 바이트를 커밋할지 · `PARTICLES_RS.on` 기본값 · Electron 화면 안에서 결과 바퀴가 실제로 Rust 판으로 도는지 확인(스위치를 켜는 설정 칸이 아직 없음) → 사용자에게 묻는다.

### 14. RUST-ON-01 — 입자·밀어내기 Rust wasm 기본 켬 + 설정 한 줄(11-26 06:4x 사용자 "켜기 + 화면 확인 (권장)" · `claude/rust-on`)
> 읽은 원문(이 단계): AGENTS.md · CLAUDE.md · PROJECT_VISION.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md · RUST_INTEGRATION_ARCHITECTURE_20261125.md 전문(M1–M8 · §1.5 되돌림) · 이 문서 전문(12·13절) · DECISION_REQUESTS.md 끝(11-26 06:04·06:4x 답) · DEV_CHECKS CHECK-BATCH-01.

**한 것**
- wasm 바이트 커밋: `app/src/loop/rust/cw_particles.wasm`(12,713) · `cw_push.wasm`(12,862) — PC rustc/cargo 1.100.0 stable, 소스 커밋 0d58abac(그 뒤 engine/ 바뀜 없음), sha256 = `evidence/PERF-20261125/pc-q1/wasm-sha256.txt`. 출처·다시 짓기 = `app/src/loop/rust/wasm-manifest.json`, 대조 시험 `app/tools/rust-wasm-manifest.test.ts`(크기·sha256·ABI 1).
- 배포본에 실제로 들어가는가: `vite build` 결과 `index-*.js`와 `replay-worker-*.js` 안 base64를 풀면 두 파일 모두 **sha256 그대로**(package-windows.sh는 이 app/dist를 씀). **찾아서 고친 결함**: 다시 돌려 보기 스레드 묶음(vite worker)에는 `?b64` 플러그인이 없어, wasm 파일이 생기자 빌드가 실패했다(파일이 없던 동안은 빈 목록이라 안 보였음) → `vite.config.ts worker.plugins`에 같은 플러그인(코드로 — 기존 동작 안의 빌드 설정 결함).
- `PARTICLES_RS.on`·`PUSH_RS.on` 기본 **켬**. `on`은 사람이 고른 설정이고, 되돌아감은 설정을 바꾸지 않고 `available = false + why`로 보인다.
- 입자 되돌림 길(전에는 단계 중 트랩이면 예외를 올리고 스위치를 껐음 → 이제 이어 감):
  - 만들기 실패(못 올림·CSP·인스턴스·ABI 판·init 거절) → 그 시뮬레이션은 JS + 까닭.
  - 단계 중 트랩 → Rust 판일 때 단계마다 JS 쪽에 둔 **단계 전 상태**(x·y·a·t·lastSpeed + 숨은 상태: 뽑은 난수 수·lag 고리 거울)로 JS 판을 만들어 **그 단계를 JS로 다시**, 그 뒤 JS. 결과 = JS만으로 돈 것과 비트 같음(상태를 반쯤 바꾼 뒤 트랩을 내는 시험).
  - **켜고 끄면 도는 시뮬레이션이 같은 객체 그대로 다음 단계부터 옮겨 감**(기록기 `objs`가 "처음부터 다시 생김"으로 보지 않음). Rust→JS = `ParticleSim.resume`(난수는 `seededRandomAt` — mulberry32는 뽑을 때마다 상태가 상수만큼 늘어 O(1)로 건너뜀). JS→Rust = wasm init에 줄 seed를 **골라** 난수 위치를 맞추고(Rust `Mulberry32::new(seed·7919+1)`의 상태가 원하는 값이 되는 수 — JS에서 같은 IEEE 식으로 확인) lag 고리는 더미 단계(빠르기·결합·잡음 0, lag 8)로 오래된 것부터 채운 뒤 보이는 상태를 덮어씀. wasm ABI·바이트는 그대로(새로 짓지 않음).
  - JS `ParticleSim`에는 `hidden()`·`resume()`·뽑은 수 세기만 더함 — step 계산 그대로(CW-408 지문 통과).
- 밀어내기: `tools/perf/push-diff.ts --wasm`(제품 잇는 곳 `stepPushCpuSel` 그대로, wasm 단계 수를 세서 0번이면 실패) — 고정 1 + 성질 300 × seed 42·1126 **비트 같음**(wasm 단계 6,741·6,940번, JS로 물러난 단계 0) · 일부러 상수 1ulp를 바꾸면 반례를 찾음 → 같은 방식으로 기본 켬. 트랩이면 그 단계를 JS로 다시(상태가 JS 배열 주인이라 값 같음) + 그 뒤 JS.
- 설정 한 줄(새 패널 없음): 명령 검색(⌘K) '설정' 묶음 `Rust 계산 켜짐 — 입자: Rust wasm · 밀어내기(CPU 길): Rust wasm · 누르면 끄기(JS로)` / 꺼짐이면 `JS(꺼 둠)` / 못 쓰면 `JS로 되돌아감 — <까닭>`. 이 컴퓨터에만 기억(`localStorage cw.rustEngine.v1` — 작품 파일과 따로). 다시 켜면 되돌아갔던 것을 한 번 다시 올려 봄. 결과 무대 `data-sim-impl`(입자마다 rs/js) · 다시 돌려 보기 스레드도 이 설정을 받음. 코드 `app/src/app/rust-engine-setting.ts`(App.tsx는 두 줄).
- 정직: 밀어내기 장의 제품 기본은 WebGPU — CPU 길(Rust wasm)은 GPU를 못 쓸 때·다시 돌리기·기록 재현에서만 돈다(줄 글에 "CPU 길"이라 씀).

**검증(등급)**
| 무엇 | 등급 | 결과 |
|---|---|---|
| `particles-rs.test.ts` 9 — 저장소 진짜 wasm: 기본 켬 · CW-408 지문(Rust 판이 JS 고정 지문 그대로) · attract·lag·radius 비트 같음 · lag 1~8 고리 찬 채 양방향 옮기기 · 켜고 끄기 fast-check 150(옮겨 감 100번 넘게, 고리 든 채 50번 넘게) · 트랩 25번째 단계 → 그 뒤 JS 비트 같음 · 만들기 실패 3종 · SimLive 켬=끔=섞음 같은 흐름·같은 객체 | unit(진짜 wasm) | 9/9 · **변이 3개**(건너뛰기에서 고리 몫 빼기 · 고리 하나 덜 채우기 · 거울에 단계 뒤 a)를 모두 잡음 |
| `push-rs.test.ts` 3(진짜 wasm 3000입자 90단계 켬·끔 비트 같음 포함) · `rust-engine-setting.test.ts` 4 · `rust-wasm-manifest.test.ts` 2 | unit | 통과 |
| `particles-diff.ts --wasm --runs 300 --seed 1126`(VM · 새 잇는 곳) | 차등 | 고정 6/6 · 성질 300/300 비트 같음 |
| 관련 단위(vitest related, 바뀐 소스 9개) | unit | 177파일 · 1,375 통과 |
| e2e `rust-engine.spec.ts`(vite preview = 배포본 CSP 머리글): 줄 글 Rust wasm → 끄면 결과 입자 js(정렬도 계속 나옴) → 켜면 rs · 두 판 비교 같음(`__cwRust.compare` — 제품 묶음 안 진짜 wasm) · 끔을 다시 열어도 기억 | e2e | 1/1 · 화면 사진 눈 확인(줄 글 보임) |
| e2e @core 17 · `sim.spec.ts` 6 | e2e | 17/17 · 6/6 |
| `rust-engine-real.spec.ts` — **진짜 Electron 45.2.1**(file:// · 배포본 CSP 메타): `__cwRust.describe()` 입자·밀어내기 Rust wasm · 비교 같음 · 입자 예제 결과 화면 rs → 끄면 js → 켜면 rs · 화면 오류 0 | e2e-real-electron(Linux) | 1/1 · 화면 사진 눈 확인 |
| 벤치(VM, 같은 프로세스, `evidence/PERF-20261125/rust-on/particles-bench-vm-wasm-newbridge.json`) | bench(VM 참고) | wasm/지금 JS: n300 −25% · n2000 −47% · 무거운 둘 −4%·+2%. **옛 잇는 곳으로 바로 이어 잰 것도 같은 숫자**(−24 · −54 · −5 · −1%) → 새 되돌림 길(단계 전 복사)의 비용은 잴 수 없을 만큼 작음. 무거운 설정의 VM 이득이 PC(−32~34%)보다 작은 까닭은 모름(VM 2코어 공유 · 이 V8 판의 가져오기 부르기 비용 추정 — 확인 안 함). **판단 근거는 PC 값**(13절). |
| 전체 `npm run check` | — | 안 함(CHECK-BATCH-01 — PC 실행본 전·하루 끝에 부모가) |

**Philosophy fit**: 넓힘 — 같은 기계에서 더 큰 입자 수·넓은 이웃을 예산 안에서(PC 실측 −28~47%). 지킴 — 결과 비트 같음(작품·되살리기·궤적·고른 입자 그대로) · 직접 편집(x·y·a 배열을 그대로 읽고 씀, 판을 바꿔도 같은 객체) · 원본·Undo(작품 문서 무관 — 설정은 작품 밖) · 정직(어느 판인지·되돌아간 까닭이 줄 글·data-sim-impl에 보임, 조용한 전환 없음). 줄인 것 없음. ASSUMPTION RUST-ON-SET: 설정 하나로 입자·밀어내기를 같이 켜고 끔(사용자가 "같은 설정 칸"이라 함 — 따로 고를 필요가 생기면 둘로).

**남은 위험**: Windows 배포본 화면에서 실제로 Rust 판이 도는지·속도 체감은 PC 확인 전 · 상태 0인 난수 위치(확률 2^-32)는 JS→Rust로 못 옮김(JS 그대로 + 까닭) · 단계마다 3n+lag n 복사(측정 차 없음) · 다시 돌려 보기 스레드는 설정을 요청마다 받음(스레드 안 되돌아감 까닭은 화면 줄 글에 안 보임 — 결과는 같음).

### 15. PC P56(4adbb7a) 화면 확인 — RUST-ON-01 (11-26 09:10 · 진짜 Windows 배포본)
- 설치: Renat-Table-Update-P56.exe(sha256 f88e3114…) · install-check Commit 4adbb7a. 시험 도구: PC `ipf/rs1.cjs`(배포본을 `--inspect`·`--remote-debugging-port`로 켜 Playwright connectOverCDP로 누르고 읽음. 앱·작품은 고치지 않음). 증거: `evidence/PERF-20261125/rust-on/pc-p56/`.
- PC 확인 목록 14절 결과:
  1. 명령 검색 줄에 "Rust 계산 켜짐 — 입자: Rust wasm · 밀어내기(CPU 길): Rust wasm · 누르면 끄기(JS로)"가 보였다. 되돌아감(fallbacks)은 0. **PASS**
  2. 입자 → 소리 예제의 결과 입자가 `node-particles-sim:rs`였다. **PASS**
  3. `__cwRust.compare(120).same` = true(rs·bigImpl rs / js). describe = on·particlesRs·pushRs. **PASS**
  4. 줄을 누르니 `:js`로 바뀌었고, 줄 글이 "꺼짐 — 입자: JS(꺼 둠) · 밀어내기(CPU 길): JS(꺼 둠)"이 됐다. 화면 오류 0. **PASS**
  5. 앱을 껐다 켜도 꺼짐이 기억됐고, 다시 켜면 Rust wasm으로 돌았다. **PASS**
  6. (선택) 체감 속도는 재지 못했다: 자동 창이 앞에 있지 않아 rAF 120프레임이 켬·끔 모두 4.1 s(약 29 fps — 창 가림 조절로 보임). 속도 판단 근거는 13절 PC 벤치.
- 시험용 열쇠 `cw.testScenes.v1`는 원래대로(null) 되돌렸다. 시험 중 '입자 → 소리 예제로 시작'을 눌렀으므로, 그 앱의 '직전 작업' 자동 기록은 그 예제로 바뀌었을 수 있다(작품 파일은 건드리지 않음).
