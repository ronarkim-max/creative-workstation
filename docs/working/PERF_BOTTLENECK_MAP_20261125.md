# 전체 성능 병목 지도 — 2026-11-25 (PERF-MAP-01, Agent B)

> 사용자 지시(11-25 21:00 "RustAnything 도입 및 핵심 엔진 점진적 Rust 전환")의 Agent B 몫. **측정만**(제품 동작은 바꾸지 않음). 'Rust로 쓰면 빨라진다'를 전제로 하지 않고, 원인이 언어·알고리즘·메모리 구조·외부 프로그램·통신 중 무엇인지 먼저 가른다.
> 읽은 원문(READ-STAGE-01): AGENTS.md · CLAUDE.md · PROJECT_VISION.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md · DEV_CHECKS.md(전문) · I119_LATENCY_PORTS_20261122.md · CODE_MODE_CM07_BENCH_20261125.md(측정 부분) · 측정한 제품 파일 본문(particles.ts · sim-live.ts · control-graph.ts · form3d.ts · music-render.ts · blend-store.cjs · connections-seq.cjs · expr-wasm.ts).
> 병렬 에이전트의 `docs/working/RUST_INTEGRATION_ARCHITECTURE_20261125.md`(claude/rust-anything)는 이 측정 동안 원격에 없었음(`git fetch origin claude/rust-anything` → 없는 ref) — 이 문서의 연결 방식 판단은 내 판단 + ASSUMPTION.

## 1. 기계·부하·명령(다시 재는 법)
| 항목 | 값 |
|---|---|
| 기계 | 클라우드 작업 VM · Intel Xeon @ 2.10GHz **2코어** · 메모리 8.4 GB · Linux 6.18 x64 · Node v22.23.5 (V8 12.4.254.21) · rustc 1.97.0 |
| 부하 | **같은 VM에서 다른 에이전트의 화면 시험(Chromium)·C 컴파일(cc1)이 같이 돌았다**(21:13 `ps`: vitest 53% · chrome renderer 45% · gpu 30% · cc1 21%×2). 실행마다 시작·끝 loadavg를 JSON에 적음: 첫 실행 2.9 → 8.1(겹침 심함), 본 실행 3.5 → 3.2 |
| 사용자 PC 아님 | 아래 수치는 이 VM 값이다. Windows 실행본·실제 TD/Max/Blender 앱 안의 시간은 **재지 않음**(아래 6절) |

```
cd app
npx vitest run -c tools/perf/vitest.perf.config.ts                       # 전 영역(약 30초) → .check/perf-map/<시각>.json (표본 원자료 포함)
PERF_ONLY=graph PERF_PROF=1 npx vitest run -c tools/perf/vitest.perf.config.ts   # 영역별 CPU 프로파일 → .check/perf-prof/<영역>.cpuprofile
node tools/perf/prof-top.ts .check/perf-prof/graph.cpuprofile --top 20          # 자기·포함 시간 위 함수
```
- 측정 틀(`tools/perf/perf-map.perf.ts`)은 **제품 함수를 그대로 부른다**(소리 = 실제 music-dsp + Cardinal wasm + Pd wasm + 마스터·드라이브, 그래프 = PERF-GRAPH-01의 큰 작품 `test/big-graph.ts`, 메시 = 데스크톱 `blend-store.cjs typedMeshes`, OSC = `connections-seq.cjs`). 평소 시험(`npm test`·`check`)에는 안 들어감(`*.perf.ts`).
- 통계: 표본마다 ms → 평균·p50·p95·p99·최대(가장 가까운 순위). 데우기 뒤. heap 차이(gc 뒤)·RSS도 기록. 기존 측정 재사용: PERF-GRAPH-01(같은 큰 작품·같은 함수), CW-405(입자 단계), I119(통신 지연 — 그대로 인용), CM07(AI 도구 호출 — 인용).
- 원자료: `docs/working/evidence/PERF-20261125/` — `2026-11-25T12-35-48-127Z.json`(본 실행, 아래 표) · `…12-07-49…`·`…12-11-39…`(첫 두 실행 — **그래프 줄은 잘못 잰 것**, 2절 정정) · `…12-35-15…`(프로파일과 같이 돈 실행) · `…13-00-58…`(반복) · `particles-bench-native.json`(RUST-PART-01) · `prof/*-top.txt`(영역별 프로파일 위 함수).

## 2. 정정 — 첫 실행의 "1000노드 한 바퀴 1.6초"는 제품 길이 아니었음
첫 두 실행에서 `SimLive.step`(1000노드) 평균 **1,622 ms**, `plan` 1,652 ms, `controlAt` 3.6 ms/번이 나왔다. 프로파일: 59%가 `control-graph.ts cycleSignature`.
원인: 측정 틀이 `bigGraphProject()`의 **얼리지 않은** 객체를 바로 넘김 → `zeroDelayCycleEdges`의 캐시(얼린 구성만 같은 객체로 기억 — PERF-GRAPH-01이 만든 것)가 안 들어 `controlAt`마다 구성 서명을 다시 만듦(O(노드) × 부르기 수 = O(n²)).
제품 작품은 작품 기록(immer)이 얼린 문서라 캐시가 든다 → 틀을 `createDocumentStore(p).getSnapshot().document`로 고쳐 다시 잼(아래 표). 얼리지 않은 판은 `(unfrozen — 제품 길 아님)` 줄로 남김(200노드 56 ms vs 얼린 것 16.8 ms).
- 남는 질문(결함 후보 — **코드로/새 기능으로** 아래 7절): 얼리지 않은 작품 객체가 제품의 다른 길(도구·AI 미리보기 등)에서 `controlAt`에 들어가면 같은 O(n²)가 난다. 지금 그런 길이 있는지는 확인하지 않음.

## 3. 결과(본 실행 2026-11-25 21:35, 부하 3.5 → 3.2) — 단위는 ms
| 영역 | 측정 | 평균 | p95 | p99 | 최대 | 비고 |
|---|---|---|---|---|---|---|
| DSP | 128표본 블록 basic | 0.067 | 0.096 | 0.221 | 8.14 | 실시간의 40배 · p99 = 예산(2.667 ms)의 8% |
| DSP | 블록 drums-fm | 0.099 | 0.141 | 0.317 | 6.97 | 27배 · 12% |
| DSP | 블록 poly-filter | 0.103 | 0.162 | 0.408 | 10.76 | 26배 · 15% |
| DSP | 블록 slice-lock | 0.103 | 0.128 | 0.262 | 12.13 | 26배 · 10% |
| DSP | 블록 perc-send | 0.292 | 0.405 | 1.951 | 8.25 | 9배 · **73%** |
| 스케줄러 | planRange 1마디(예시 5개) | 0.03–0.20 | 0.02–0.08 | 0.04–4.1 | 3–23 | 재생기가 2048표본마다 부르는 단위 |
| 스케줄러 | sortEvents 1만 개 | 1.87 | 2.17 | 5.44 | 5.44 | 535만 개/초 |
| 그래프 | SimLive.step 200노드(dense) | 16.8 | 23.0 | 29.0 | 29.0 | 결과 한 바퀴 — 60fps 예산 16.7 ms와 같음 |
| 그래프 | SimLive.step 200노드(light) | 4.7 | 13.3 | 18.7 | 18.7 | 같은 그래프·상태 크기만 작게 |
| 그래프 | SimLive.step **1000노드(dense)** | **81.6** | **135.2** | **162.1** | 162.1 | 예산의 5–10배 |
| 그래프 | SimLive.step 1000노드(light) | 10.7 | 20.7 | 22.1 | 22.1 | → 비용 대부분은 그래프 크기가 아니라 **상태 계산(입자·형태·밀어내기)** |
| 그래프 | controlAt 소리 166개 한 번씩(1000노드) | 2.0 | 13.0 | 13.1 | 13.1 | |
| 그래프 | plan 1000노드 | 19.4 | 35.5 | 40.5 | 40.5 | 작품이 바뀔 때·화면이 부름 |
| 식 | 1초 소리(48000표본) 해석기 | 88.9 | 110.5 | 111.0 | 111.0 | 기본 길 아님 |
| 식 | 1초 소리 닫힘 함수 | 3.7 | 5.7 | 9.2 | 9.2 | |
| 식 | 1초 소리 **우리가 짠 wasm**(기본 길) | 4.0 | 4.5 | 8.5 | 8.5 | 이미 wasm(EXPR-WASM-01) |
| 입자 | step 300 | 0.157 | 0.180 | 0.246 | 0.85 | |
| 입자 | step 2000 | 1.84 | 2.14 | 2.75 | 8.62 | |
| 입자 | step 1000 radius3·attract·lag4 | 4.39 | 5.33 | 7.55 | 7.74 | |
| 입자 | step **2000 radius3·attract·lag4** | **17.0** | **22.7** | **25.9** | 34.4 | 이것 하나로 60fps 예산을 넘음 |
| 메시 | 사이드카 답 한 줄 풀기(JSON + base64 → 형식 배열) 1만 점 | 1.36 | 2.48 | — | 2.48 | 470 MB/s |
| 메시 | 같은 것 10만 점 | 11.0 | 43.7 | — | 43.7 | 583 MB/s (줄 6.4 MB) |
| 메시 | 같은 것 **50만 점** | **59.2** | 78.2 | — | 78.2 | 541 MB/s (줄 32 MB) |
| 메시 | 화면으로 IPC(구조적 복제) 50만 점 | 9.9 | 30.3 | — | 30.3 | |
| 메시 | (비교) 옛 JSON 숫자 배열 50만 점(위치만) | 123.2 | 136.7 | — | 136.7 | RT-VIEW-01 전 방식 |
| 통신 | OSC 인코딩 1만 개 | 18.6 | 20.9 | 21.0 | 21.0 | 54만 개/초(보내는 빈도는 초당 약 30) |
| 통신 | FUDI 1만 개 | 8.7 | 11.7 | 13.4 | 13.4 | 116만 개/초 |
| 저장 | serializeProject 1000노드(1.96 MB) | 41.8 | 72.6 | — | 72.6 | |
| 저장 | parseProject 1000노드 | 35.9 | 43.2 | — | 43.2 | |
| 상태 | 값 바꾸기 거래(dispatch) 1000노드 | 13.4 | 19.4 | 23.1 | 23.1 | 끌기·노브 한 걸음 |
| 상태 | Undo 1000노드 | 2.2 | 5.6 | 9.7 | 9.7 | |
| IPC | 작품 통째 구조적 복제 1000노드 | 11.7 | 21.2 | — | 21.2 | |

첫 실행(부하 2.9 → 8.1)과 비교하면 같은 함수가 1.5~3배 느렸다(예: DSP perc-send p99 4.36 ms = 예산의 163%) — **VM 부하가 p99를 크게 흔든다**. 판단에는 본 실행 + 같은 조건 번갈아 잰 비교(RUST-PART-01 벤치)만 쓴다.

### 3.1 반복(같은 틀, 22:00 · 부하 3.4 → 4.3 — `…13-00-58…json`)
| 측정 | 본 실행 평균 / p99 | 반복 평균 / p99 |
|---|---|---|
| SimLive.step 1000 dense | 81.6 / 162.1 | 69.5 / 100.4 |
| SimLive.step 200 dense | 16.8 / 29.0 | 16.4 / 27.6 |
| plan 1000 | 19.4 / 40.5 | 32.5 / 60.4 |
| 입자 2000 radius3·attract·lag4 | 17.0 / 25.9 | 16.0 / 32.9 |
| DSP 블록 perc-send | 0.29 / 1.95 | 0.33 / 4.25 |
| 메시 50만 점 풀기 | 59.2 / 78.2 | 99.6 / 173.2 |
| 거래 1000 | 13.4 / 23.1 | 16.0 / 38.4 |
- 순위는 같다(1위 결과 한 바퀴의 상태 계산 · 큰 입자). 평균은 ±0~70%, p99는 2배까지 흔들림 — 부하가 높을수록 메시·저장·DSP p99가 크게 늘었다. 절대값은 이 정도 폭으로 읽는다.

## 4. 원인 가르기(프로파일 근거)
| 영역 | 프로파일(자기 시간) | 원인 | Rust로 풀리나 |
|---|---|---|---|
| **그래프 한 바퀴(dense 1000)** | `form3d.ts SurfaceForm.step` 29% · `particles.ts step` 12% · `push-field.ts stepPushCpu` 7% · GC 5.5% · `cycleSignature` 4.7%(얼린 것 확인 비용) · `plan`·색인 나머지 | **언어(촘촘한 수 계산 고리) + 메모리 구조(바퀴마다 새 배열: 입자 칸 144개·next·cos/sin, 형태 press)** | **예 — 1순위.** 입력·출력이 Float32Array 상태라 경계가 좁고, 결정적(비트 같음)으로 옮길 수 있다 |
| 입자 단계 단독 | 이웃 고리(칸 9~49개 × 칸 안 입자) | 같음. radius 3이면 이웃 수가 49칸분 → O(n·k) | 예(RUST-PART-01에서 실측) |
| plan · controlAt | 그래프 거슬러 오르기(traceControl·incoming)·소리마다 다시 | **알고리즘**(소리 노드마다 같은 위쪽을 다시 걷기 — 결과 나눠 쓰기 없음) | 아니오 — JS 안에서 기억(memo)이 먼저. Rust로 옮기면 작품 객체를 넘기는 복사가 더 듦 |
| 저장·열기·검사·거래 | `format.ts checkJson` 14% · `serializeProject` 10% · `validate structureFresh` 9% · GC 9% · immer | **알고리즘**(거래마다 구조 전체 검사·JSON 전체 검사) | 아니오 — 바뀐 곳만 검사(증분)가 먼저. 상태는 JS 객체(immer·Undo)라 Rust 경계가 오히려 손해 |
| 메시 답 | `JSON.parse`(32 MB 한 줄) · base64 풀기 11% · 구조적 복제 | **통신 형식**(큰 바이트를 JSON 글 안 base64로) — 계산은 이미 네이티브(V8 JSON·Buffer) | 아니오(계산). 바이트를 JSON 밖 별도 틀로 보내면 줄일 수 있음 → Agent E 후보(아래 5절) |
| DSP | `master-dsp step` 24% · `music-dsp renderInst` 16% · `chunk` 11% · FX 6% | 평균은 예산의 3~11%. p99 흔들림은 VM 부하·GC(heap 차이 ≈ 0 — 블록마다 할당 없음 확인) | 지금은 아니오. 평균에 여유가 크고, 실시간 경로를 바꾸는 위험이 이득보다 큼. Cardinal·Pd는 이미 wasm(C/C++) |
| 식 | wasm 길이 닫힘 함수와 같은 수준 | 이미 우리가 짠 wasm 바이트 | 아니오 — 같은 일을 Rust wasm으로 바꿀 이득 없음 |
| 스케줄러 | `sortEvents` 비교 함수 48% · GC 28% | 한 번에 1마디 창이라 작음 | 아니오(병목 아님) |
| 통신(OSC·FUDI·TCP) | — | 인코딩 수십만 개/초 ≫ 보내는 빈도. I119 실측: OSC UDP loopback p50 0.07 ms, FUDI 0.06 ms | 아니오 |
| Blender 한 바퀴 | I119 실측: 전체 송신 → 답 p50 5.06 ms 중 **GN 평가 3.49 ms**(Blender 안), 전송 왕복 1 ms 안 | **외부 프로그램(Blender 엔진)** | 아니오 — Blender 엔진은 그대로 둔다. 통신 계층을 Rust로 바꿔 Blender 계산이 빨라졌다고 말하지 않음 |
| AI 도구 호출 | CM07 VM 판(가짜 CLI): 직접 길 e2e p50 83 ms · Code Mode worker 띄우기 약 100~300 ms. 실모델 시간은 이 VM에서 못 잼(인증 없음) | 모델·네트워크가 지배, 우리 쪽은 worker 띄우기 | 아니오 |

## 5. Rust 이전 우선순위(측정 근거)
1. **CPU 상태 계산 묶음: 입자(particles.ts) → 3D 형태(form3d.ts) → 밀어내기 장 CPU(push-field.ts)**. 1000노드 dense 한 바퀴의 약 절반, 입자 하나(2000·radius3)가 혼자 예산을 넘음. 입력·출력이 형식 배열이고 결정적이라 차등 시험으로 비트 같음을 확인할 수 있다. → 첫 실험은 **입자**(이미 고정 지문 시험 CW-408이 있어 기준이 가장 단단함). 결과: `RUST_MIGRATION_EXPERIMENTS_20261125.md`.
2. (Rust 아님) plan·controlAt 결과 나눠 쓰기, 거래마다 전체 검사 → 증분 — JS 알고리즘 고침이 먼저(질문 7절).
3. (Rust 아님, Agent E 후보) 큰 메시 답을 JSON 글 밖 바이트 틀로 — 지금 50만 점 59 ms. 사이드카(Python)·데스크톱 양쪽 형식을 바꾸는 일이라 원본·되읽기 시험과 같이 별도 설계. 이번엔 측정만.
4. 보류: DSP(평균 여유 큼, 실시간 경로 위험), 식(이미 wasm), 스케줄러·OSC(병목 아님).

## 6. 재지 못한 것 · 막힌 것
- **Windows 실행본·사용자 PC**: 이 VM 수치를 사용자 PC 성능이라 하지 않음. Windows에서 같은 틀을 돌리려면 `npx vitest run -c tools/perf/vitest.perf.config.ts`(PC 몫 — 승인 대기).
- **진짜 TD·Max 앱 안 시간**: 이 VM에 없음. Blender는 I119의 진짜 bpy 실측을 인용(이번에 다시 재지 않음).
- **화면 그리기(Canvas·WebGL)·Electron IPC 실제 왕복**: 이 틀은 Node 안 계산만. 화면 쪽 프레임 시간은 기존 Q-23·frame-times 계측 몫.
- AI 실모델 호출 시간: 인증 없음(CM07과 같음).

## 7. 질문 거리(새 결함 — FIX-OR-FEATURE-01: "코드로" / "새 기능으로")
- **Q-PERF-1** 얼리지 않은 작품 객체로 `controlAt`·`SimLive.step`을 부르면 0-지연 순환 판정을 부를 때마다 다시 계산(200노드 3.3배, 1000노드 15배 느림). 제품 길에서 그런 호출이 있는지 찾고 막을지(코드로) — 아니면 그대로(측정 도구만의 문제로 둠).
- **Q-PERF-2** 1000노드 dense 작품의 결과 한 바퀴 82 ms(p99 162 ms) — 60fps의 5배. 상태 계산을 Rust/wasm으로(지금 실험 방향) + plan·controlAt 결과 나눠 쓰기(JS)로 줄일지(코드로), 큰 작품에서 계산 빈도를 사용자가 고르게 할지(새 기능으로).
- **Q-PERF-3** 거래(값 바꾸기) 한 번에 1000노드 13 ms(p99 23 ms) — 끌기 중 매 걸음 전체 검사. 증분 검사(코드로).
