# PD-DSP-TEST — 오디오 피드백·자동 DSP 검증·엔진 introspection (PD-MCP-PORT-01 가이드 6A·6B·6D)

정본 요구: [PD_MCP_PORT_GUIDE_20261125.md](PD_MCP_PORT_GUIDE_20261125.md) 6A(Engine Introspection)·6B(Audio Feedback)·6D(Automated DSP Testing)·9절(실제 엔진 실행으로 입증). 상태표: [PD_MCP_PORT_STATUS_20261125.md](PD_MCP_PORT_STATUS_20261125.md) 7행.
브랜치 `claude/pd-dsptest`. 다른 몫: 조사·대응표·객체 DB·Skill = `claude/pd-survey`, 공통 조작 계층·Pd 어댑터·pd-serve = `claude/pd-engine`.

## 무엇이 되나(한 줄씩)
- **오프라인 실행 틀**: 패치 글(앱 FUDI 꼴 또는 `.pd` 파일 꼴, 이름 있는 하위 패치 포함) + 초 → 진짜 Pd에서 블록(64) 처리 → 출력 채널 + 프로브 신호(Float32Array). 실시간 아님·결정적(같은 입력 → 같은 비트).
- **가상 프로브**: 그래프의 임의 지점(`경로[:출구]`, 하위 패치 안은 `3/1`)에 보이지 않는 `[dac~ N]` 탭을 **패치 사본**에만 붙임(원본 글·상자 번호·연결 그대로 — 시험이 원본 글 동일·출력 비트 동일 확인).
- **분석 라이브러리**(순수 함수): RMS·Peak·DC·크레스트·클리핑·NaN/Inf/denormal·무음 · Welch FFT 스펙트럼·주 성분(포물선 보간)·배음 · 창별 시간 변화 · 트랜지언트·낟알 세기 · 엔벨로프 어택/릴리스 · 감쇠(dB/s·T60) · 지연(교차 상관) · 주파수 응답 H=Sxy/Sxx·−3dB 지점.
- **자동 DSP 검증(6D)**: 의도 명세 JSON → 진짜 엔진 실행 → 검사기마다 `{pass, measured, reason}`. 검사기 등록 구조(`registerCheck`). 지금 있는 것: `sine` `filter`(lowpass/highpass) `fm` `am`(AM/링) `delay` `decay`(피드백) `envelope` `density`(그래뉼러) `healthy` `silent` + (PD-EXT-GEN) `harmonics`(f0 사인 → 있어야 할/없어야 할 배음) `quantized`(값 수 ≤ maxLevels · 평균 유지 ≥ minHold). 다른 wasm으로 시험: 환경 `PD_DSPTEST_WASM`(승인된 External을 넣은 pd-lite-ext.wasm).
- **Introspection(6A) 중 실제로 되는 것**: DSP 실행 순서(**실제** = 계측 / **재구성** = 그래프), 객체별 출력 신호 측정(모든 신호 출구에 프로브), 연결 오류·비정상 감지(끊긴 신호 입력, 지연 없는 신호 고리, 못 만든 상자, 출력 없음, 엔진 로그 오류), 객체별 CPU·RSS(네이티브 계측).

## 어디에
| 파일 | 역할 |
|---|---|
| `app/tools/pd-dsptest/engine.ts` | 실행 틀 `runPatch(patch, {seconds, probes, engine:'wasm'|'native', before})` |
| `app/tools/pd-dsptest/patch.ts` | 글 ↔ 캔버스 나무(`parsePatch`·`toFudi`), 프로브 사본 `withProbeTaps` |
| `app/tools/pd-dsptest/analysis.ts` | 분석 순수 함수 |
| `app/tools/pd-dsptest/checks.ts` | 검사기 등록·`verify(patch, spec, engine)` |
| `app/tools/pd-dsptest/introspect.ts` | `dspOrderReconstructed`·`lint`·`measureObjects`·`cpuPerObject` |
| `app/tools/pd-dsptest/examples.ts` | 종류별 예제 패치 + 의도 명세 + 일부러 틀린 패치, 고장 패치 3개 |
| `app/tools/pd-dsptest/cli.ts` | 명령줄(AI·Code Mode: 한 번 불러 실행·분석·판정 JSON만 받음) |
| `integrations/pd-port/dsptest/native/dsptest_host.c` · `build.sh` | 계측 네이티브 주인(실제 DSP 순서·객체별 CPU·다채널 프로브) |
| `app/tools/pd-dsptest.test.ts` · `app/tools/pd-dsptest-engine.test.ts` | 분석 단위 시험 5 · 진짜 엔진 시험 17(test-inventory에 손으로 22줄) |

저장소 관례 때문에 TS는 `app/tools/`(vitest logic 프로젝트·tsc·oxlint가 덮는 곳), C만 `integrations/pd-port/dsptest/`.

## 엔진 두 길(같은 C)
둘 다 Pure Data `f009fd8`(0.56.5) + libpd `ba0dc63` + `engine/puredata-lite/pd_engine.c`, `-O2 -ffp-contract=off`.
- **wasm**(기본, 늘 있음): 앱이 실제로 쓰는 `app/src/worklets/pd/pd-lite.wasm`을 Node에서 새 인스턴스로 연다(읽기만, 앱 AudioWorklet 코드는 안 고침). 출력이 2채널이라 프로브는 "2개당 한 번 더 그림": 사본에서 원래 `dac~`는 범위 밖 채널(999, 입구 수 같음 → Pd가 조용히 버림)로, 프로브 탭은 `dac~ 1`·`dac~ 2`로. 엔진이 결정적이라 다른 그림에서 잰 같은 지점이 비트까지 같다(시험).
- **native = pd-serve INTROSPECT**(11-25 PD-INTEG에서 한 바이너리로 합침 — `engine/puredata-lite/build-serve.sh` → `/home/claude/pd-native/pd-serve`; 아래 옛 따로 주인은 `PD_DSPTEST_HOST`로 주거나 pd-serve가 옛 판일 때만 씀). 계측 내용은 같다.
- **(옛) native 계측 주인**(있으면): `bash integrations/pd-port/dsptest/native/build.sh` → `/home/claude/pd-native-c/dsptest-host`(저장소 밖, 시스템 패키지 설치 없음, gcc만). `engine/puredata-lite/build.sh native`의 같은 오브젝트에 `dsptest_host.c`만 더해 링크. **Pd 소스는 고치지 않는다**:
  - 실제 DSP 순서: 패치 안 모든 클래스의 `dsp` 메서드 포인터(`t_class.c_methods[].me_fun`)를 트램펄린으로 바꿔, `d_ugen.c ugen_done_graph → ugen_doit → mess1(obj,"dsp")` 호출 순서를 그대로 기록.
  - 객체별 CPU: 링커 `--wrap=dsp_add,dsp_addv`로 각 객체가 DSP 사슬에 넣는 perform 칸을 기록 → 정렬 뒤 그 칸만 시간 재는 트램펄린으로 바꿈. d_ugen 내부 칸(팬인 합산·복사·block 머리)은 'pd 내부'(`otherNs`, 지금은 내부 칸을 감싸지 않아 0).
  - 채널 = 2 + 프로브 수 → 프로브가 한 번의 그림에 다 들어감. RSS는 `/proc/self/statm`.
  - `pd-engine`의 `pd-serve`(같은 오브젝트 + `pd_serve.c`)와 같은 폴더에 지어도 됨(`main`이 있는 다른 주인 오브젝트는 링크에서 뺌). 합칠 때는 이 계측을 pd-serve의 한 명령(예 `RENDERX`)으로 옮기면 된다 — 계측 코드는 독립 함수 3개(`hook_class`·`__wrap_dsp_add(v)`·`patch_chain`).

## 쓰기
```
cd app
node tools/pd-dsptest/cli.ts verify 패치.fudi 명세.json [--native]     # 판정 JSON, 통과 0 / 실패 1
echo '{"patch":"…","spec":{…}}' | node tools/pd-dsptest/cli.ts verify-stdin   # 같은 판정(앱 AI 거래 뒤 — 파일 안 씀)
node tools/pd-dsptest/cli.ts probe  패치.pd 1 0 3/1 5:1 [--native]     # 지점별 stats·주 성분
node tools/pd-dsptest/cli.ts inspect 패치.fudi [--native]               # DSP 순서·점검·객체별 신호(·CPU)
node tools/pd-dsptest/cli.ts report                                     # 아래 표
```
명세 예: `{"seconds":2,"probes":[{"id":"in","path":"0"}],"checks":[{"kind":"filter","type":"lowpass","cutoffHz":1000,"input":"in","output":"out0"},{"kind":"healthy"}]}`
신호 이름 = `out0`·`out1`(dac~ 1·2) 또는 프로브 id. `before`(FUDI, 예 `__send trig bang;`)는 시간 0에 보냄 — FUDI로 지은 상자엔 loadbang이 오지 않기 때문(Pd 동작).
새 검사기: `registerCheck('이름', (spec, ctx) => ({pass, measured, reason}))` — `ctx.sig(이름, skip초)`로 신호를 받는다.

## 실제 실행 결과(11-25 14:35, 브랜치 claude/pd-dsptest 끝, `cli.ts report` 출력 그대로)
엔진: wasm = app/src/worklets/pd/pd-lite.wasm(앱과 같은 파일) · native = 계측 주인(있음) · 48kHz · 블록 64 · 오프라인

| 예제 | 의도 | wasm 판정 | 측정값(의도 검사) | 틀린 패치 → | native 판정 | DSP 순서 실제=재구성 |
|---|---|---|---|---|---|---|
| sine | 440Hz 사인 | 통과 (24ms, 그림 1) | dominantHz 440.039 · amp 0.196 · worstHarmDb -145.211 | [phasor~ 440] — 440Hz지만 톱니(배음): **실패** — 배음 -5.881dB > -40dB(사인 아님) | 통과 / 틀린 것 실패 | 같음 (0,1,2) |
| lowpass | 1kHz 저역 통과 −3dB 근처 | 통과 (19ms, 그림 2) | cutoffHz 1071.515 · attenuationAt8xDb -17.132 · passbandDb -6.026 | [hip~ 1000] — 고역 통과: **실패** — −3dB 지점 없음(거르지 않음) | 통과 / 틀린 것 실패 | 같음 (0,1,2,3) |
| fm | FM 측대역 fc±n·fm (fc 1000, fm 200, β=1) | 통과 (4ms, 그림 1) | sidebandsDb [-3.963, -4.172, -15.816, -15.784] · betweenDb -99.793 | 변조 깊이 0 — 측대역 없음: **실패** — 빠진 측대역: 1200Hz -119.604dB, 800Hz -119.471dB, 1400Hz -138.117dB, 600Hz -138.288dB | 통과 / 틀린 것 실패 | 같음 (0,1,2,3,4,5) |
| ring | 링 변조 500×120 → 620·380, 반송파 없음 | 통과 (4ms, 그림 1) | sumDb 0.674 · diffDb 0.604 · carrierDb -109.379 | AM 패치(반송파 남음)를 링으로 검사: **실패** — 반송파 남음 0.78dB(링 변조 아님) | 통과 / 틀린 것 실패 | 같음 (1,0,2,3,4) |
| am | AM 500 (120Hz, 깊이 0.5) → 합·차 + 반송파 | 통과 (5ms, 그림 1) | sumDb -11.225 · diffDb -11.295 · carrierDb 0.78 | 링 패치(반송파 억압)를 AM으로 검사: **실패** — 반송파 없음 -109.379dB(AM 아님) | 통과 / 틀린 것 실패 | 같음 (1,2,3,0,4,5,6) |
| delay | 지연 250ms | 통과 (20ms, 그림 2) | delayMs 250 · corr 0.936 | [delread~ d1 100]: **실패** — 지연 100ms ≠ 250ms | 통과 / 틀린 것 실패 | 같음 (2,3,4,0,1) |
| feedback | 피드백 감쇠(100ms 고리, 이득 0.5 → T60≈1s) | 통과 (11ms, 그림 1) | t60 0.997 · slopeDbPerSec -60.206 · peak 0.3 | 고리 이득 1.1 — 줄지 않고 커짐: **실패** — 감쇠하지 않음(NaNdB/s) | 통과 / 틀린 것 실패 | 같음 (7,8,3,2,4,5,9,10,6) |
| envelope | 엔벨로프 어택 50ms · 릴리스 200ms | 통과 (7ms, 그림 1) | attack10to90Ms 40 · release90to10Ms 164 · peak 0.5 | 어택 5ms: **실패** — 어택 4ms≠40ms | 통과 / 틀린 것 실패 | 같음 (3,2,4,5,6) |
| granular | 그래뉼러 밀도 초당 20낟알 | 통과 (6ms, 그림 1) | grainsPerSec 20 · onsets 40 | [phasor~ 5] — 초당 5낟알: **실패** — 초당 5낟알 ≠ 20 | 통과 / 틀린 것 실패 | 같음 (4,0,1,2,3,5,6,7) |

| 고장 패치 | 찾은 것(근거) |
|---|---|
| unconnected | unconnected-signal-input @1 (그래프(재구성)) |
| loop | feedback-loop-no-delay @1 (그래프(재구성)); engine-error @- "error: DSP loop detected (some tilde objects weren't scheduled)"(엔진(실제)) |
| failed | failed-object @1 (엔진(실제)); engine-error @- "error: ... couldn't create"(엔진(실제)) |

객체별 CPU(실제 계측, feedback 예제 1초=750블록, 시간 재기 몫 35ns/호출 뺀 추정 · 전체 그리기 1.014ms(계측 포함) · RSS 2100→3624→3912kB):

| 상자 | ns/블록 | 몫 |
|---|---|---|
| 3 noise~ | 98.419 | 34% |
| 6 delwrite~ fb 1000 | 61.605 | 21% |
| 2 vline~ | 54.795 | 19% |
| 10 dac~ | 41.509 | 14% |
| 7 delread~ fb 100 | 35.157 | 12% |
| 4 *~ | 0 | 0% |
| 5 +~ | 0 | 0% |
| 8 *~ 0.5 | 0 | 0% |
| 9 *~ 0.3 | 0 | 0% |


추가로 확인한 것(시험 `pd-dsptest-engine.test.ts`): 9 예제 모두 **wasm 출력 = 네이티브 출력 비트 동일**, 네이티브 프로브 채널이 출력·프로브 값을 바꾸지 않음(wasm 프로브와 비트 동일), `.pd` 꼴 하위 패치 안 지점 프로브(`1/1` = 0.25), FUDI의 FM 패치에서 객체별 출력 진폭이 계산값(osc~ 1 · *~ 200 → 200 · +~ 1000 → 1200 · 끝 0.2).
시간: 예제 하나 판정 4–21ms(wasm, 1–2초 오디오). 진짜 엔진 시험 17개 약 1초.

## 판정 기준(왜 이렇게 쟀나)
- sine: Welch 16384 Hann 주 성분 ±1Hz, 2–5배음 < −40dB(톱니 `phasor~`가 같은 440Hz로 통과하지 않게).
- filter: 입력 프로브(잡음)↔출력 H=Sxy/Sxx, 50Hz 기준 −3dB 지점 ±25% + 8배 지점 < −10dB. `lop~ 1000`(한 극)은 1071Hz로 측정 — Pd `lop~`의 계수 근사(k=2πf/sr) 때문에 이산 −3dB가 명목값보다 조금 높다(실제 동작, 허용 안).
- fm: fc±k·fm(k≤n) 측대역이 최대 성분 대비 −30dB 위 + 측대역 사이(fc+fm/2)는 비어야.
- am/ring: f1±f2 둘 다 있고, 링이면 반송파 < −30dB, AM이면 > −30dB.
- delay: 교차 상관 최대 지연 ±1ms, 상관 > 0.3.
- decay: 피크 뒤 창 RMS(dB) 직선 맞춤 기울기 < 0, T60 범위. 이득 1.1은 기울기를 못 맞춤(커지기만) + 클리핑으로 실패.
- envelope: 명세는 램프 시간, 측정은 10→90%(직선 램프면 0.8배)와 비교. 4ms 창 피크(300Hz 반송파 주기 포함).
- density: 2ms 창 RMS 엔벨로프가 최대 50%를 위로 넘는 횟수(20% 아래로 내려가야 다시 셈) / 초. 급한 시작용 `method:'onsets'`(트랜지언트)도 있음.

## 한계(정직하게)
- DSP 순서 **재구성**은 이름 휴리스틱(`~`로 끝남·하위 패치 = 신호 객체, `env~`·`snapshot~` 등은 제어 출구)으로 신호 연결을 고른다 — 외부 라이브러리 객체·제어 입구에 신호를 꽂는 경우는 틀릴 수 있다. 그래서 '재구성'으로 표시하고, 네이티브가 있으면 **실제** 순서를 쓴다(9 예제에서 둘이 같음 = 규칙 재현 확인).
- 프로브는 `dac~` 탭이라 그 탭 자체가 DSP 순서에 한 칸 끼어든다(출력·신호 값은 비트 동일 확인, 순서 기록에는 보임). 재블록된 하위 패치(`block~` 크기가 64가 아님) 안 지점은 `dac~`가 "vector size" 오류 → 지금은 못 잼(outlet~로 올려 재는 길 필요). 제어(수) 출구를 프로브하면 계단 신호로 보인다.
- `.pd` 꼴: 이름 없는 하위 패치·같은 이름 하위 패치 둘·`#X array`/`#A`(그래프 배열 내용)·추상화(abstraction) 파일은 아직 못 짓는다(`extra`에 남김). 배열은 `[array define]` 상자로 쓰면 된다.
- 객체별 CPU는 시간 재기 몫(≈30ns/호출)을 뺀 **추정**; 아주 싼 객체(`*~`)는 몫이 그 오차 안. d_ugen 내부 칸(팬인 합산 등)은 아직 따로 안 잼. 메모리는 프로세스 RSS뿐 — 객체별 메모리는 못 잼(Pd에 객체 크기 정보가 없음, getbytes 감싸기가 후속 후보).
- 객체 내부 상태 조회·메시지 전달 경로 추적(6A 나머지)은 이 몫에서 안 함. "분석 결과를 바탕으로 한 자동 수정"(6B 끝)은 판정 `reason`·`measured`를 AI가 읽고 고치는 데까지 — 자동 고침 루프는 공통 조작 계층(pd-engine)의 거래·되돌림과 묶어야 해서 후속.
- 네이티브 계측 주인은 Linux(gcc)에서만 확인. Windows PC 실행은 미확인(wasm 길은 Node만 있으면 PC에서도 같은 파일).
- ASCII 밖 글자(11-25 결함 4 고침): 앱 wasm은 ASCII만 받는다. 주석은 엔진 전에 `U+00B7` 꼴로 바꾼 사본으로 그리고(`RunResult.commentsEscaped`), 상자·메시지 글에 있으면 wasm 길은 경로를 말하는 오류(pd-serve 길은 UTF-8 그대로). `fudi()`가 −1이면 조용한 무음 대신 오류.
- MCP에서 한 부름으로: `pd_render_check`(desktop/pd-render-check.cjs → `cli.ts verify-stdin`, 오류는 `{pass:false,error}` 종료 코드 2).
- 실시간(AudioWorklet) 경로는 건드리지 않았다 — 이것은 오프라인 시험 도구다(오디오 스레드에 AI·파일 I/O 없음).

## 후속 후보
pd-serve에 계측 명령 합치기 · 재블록 하위 패치 프로브(outlet~ 경유) · 내부 칸 CPU · getbytes 감싸 객체별 메모리 · 메시지 경로 추적(outlet 메서드 감싸기) · 공통 조작 계층의 "적용 전 검증" 단계에 `verify` 연결 · Cyclone/ELSE가 설치되면(사용자 승인 후) 같은 검사를 그 객체로.
