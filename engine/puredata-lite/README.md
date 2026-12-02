# puredata-lite — 앱 안 Pure Data (PD-LITE-01)

사용자 11-19 22:13: "맥스랑 비슷한데 오픈소스로 나와 있는 것 중에서 퓨어 데이터라는 게 있거든. 퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자."

- 소스(저장소에 복사하지 않음, `sources.sh`가 작업 폴더에 받음): Pure Data `f009fd8d7b537e209e09898d487fdf1bf547da2b`(0.56.5) = libpd `ba0dc63262901d658af8bbda5e619a60fa975e78`이 가리키는 판.
  라이선스: 둘 다 "Standard Improved BSD License"(BSD-3, LICENSE.txt — Miller Puckette 외). 배포본에는 이 저작권 글을 넣어야 함(바이너리 배포 조건 2).
- `pd_engine.c`: libpd 위 얇은 층. `pde_fudi`가 Pd MCP(jfboisvenue/pd-mcp-server)의 `mcp_host.pd`와 같은 뜻(`__dsp`·`__send`·나머지 → `pd-canvas`).
  `pde_graph`는 pd-canvas 구조 JSON, `pde_render`는 64프레임 블록 스테레오.
- `build.sh native` → `build-native/pd-host`(시험 기준) · `build.sh wasm` → `build-wasm/pd-lite.wasm`(wasi-sdk 34, 사용자 11-18 23:15 승인) → `app/src/worklets/pd/pd-lite.wasm`로 복사.
  두 빌드 모두 `-O2 -ffp-contract=off`, fast-math 없음. 사인 시험에서 네이티브와 wasm 최대 차 < 1e-6.
- `[s cw_out_…]` 받기(PD-SNAP-01, 11-25): libpd 수신자는 float는 floathook, list는 listhook으로 넘긴다. Pd 0.56의 `[snapshot~]`은 수 하나도 원소 하나짜리 list로 내므로 `pde_listhook`이 원소 하나인 수 list만 수로 받는다(Pd `pd_defaultlist`와 같은 규칙 · 여러 원소 list는 받지 않음). pd-serve도 같은 `pd_engine.o`를 쓰므로 같이 고쳐짐.
  - 짓기 재현(이 고침 전 HEAD를 새 OUT에서 다시 지어 저장소 wasm과 sha256 같음 확인 → 고친 뒤 두 번 새 OUT에서 같은 값): wasm 1,056,335 → 1,056,544바이트(+209) · sha256 `dceea7da159be92f1ff18ac52e20478d3ee971592d67286e5ee98c5e0451cc88`.
- wasm에서 빠진 것(ASSUMPTION PD-LITE-NET): [netsend]·[netreceive]·[pd~] — 소켓·프로세스가 없음(`pd_wasm_stubs.c`가 '안 됨'). 앱 밖과의 말은 앱이 FUDI·[r]·[s cw_out_…]로 대신.
- **PD-LIBS-01(사용자 11-25 14:55 "Cyclone·ELSE를 앱 안 Pd에 함께 빌드")**: `sources.sh`가 cyclone `397dc79`·ELSE `d55f1ae`도 같은 방식(복사 안 함·고정 커밋)으로 받고,
  `build.sh`가 `libs/build_libs.py`(파일별 라이선스 검사·고르기·기호 겹침 풀기·setup 부르기 파일)로 함께 짓는다 — wasm·네이티브 같은 물체 집합(569 클래스). 이름 규칙·뺀 것·크기·확인: `integrations/pd-port/LIBS.md`.
  고지: `libs/THIRD_PARTY_NOTICES.txt`(앱 `tools/notices.ts`가 붙임). `PD_LIBS=0`이면 예전처럼 vanilla만.
- **W1 FX-07·FX-08(11-26, 보이스·샘플 정확 음 시작)**: `pde_at(len, n, frames)` + `pde_argbuf()` — 이름(pde_buf)·값 n개(최대 8)를 frames 표본 뒤 **Pd 자신의 시계**(`clock_delay`, `clock_setunit(…, 1, 1)` = 표본 단위)로 `[r 이름]`에 보냄(수 하나 = `pd_float`, 여럿 = `pd_list`). 시계 256칸은 `pde_init`에서 미리 만듦(소리 스레드에서 할당 없음), 같은 시각은 보낸 차례(`m_sched.c clock_set`). 칸이 차면 바로 보내고 2를 돌려줌. 커널(`app/src/worklets/pd-kernel.ts`)이 그 블록을 그리기 전에 블록 안 음을 오프셋과 함께 보냄 → `[vline~]`은 정확한 표본, `[sig~]`·`[line~]`은 Pd 규칙대로 블록 단위(Pd 안 `[del]`로 같은 시각을 잡은 것과 표본까지 같음 — `app/tools/pd-voices.test.ts`).
  - 짓기 재현: 이 고침 전 HEAD(817fae49)를 새 OUT에서 다시 지어 저장소 wasm과 sha256 같음(`50303517…e280d`) 확인 → 고친 뒤 2,426,214 → 2,427,126바이트(+912) · sha256 `2e41d47d1ac7c75df5c234476d1475f8db6e4632d1d953a3167dd4f9995c760b`. pd-serve(`build-serve.sh`)도 같은 `pd_engine.c`로 지어짐(새 함수는 쓰지 않음).
- **W1 검토 뒤(11-26 오후)**: 시계 칸 256 → 2048 + `pde_at_free()`(남은 칸 — 커널이 모자라면 미리 보내지 않아 순서를 지킴) · `pde_clear_some(n)`(pd-canvas 상자를 앞에서 n개 `glist_delete` → 남은 수, 큰 패치 지우기를 블록마다 나눔). 2,427,126 → 2,427,373바이트 · sha256 `305d7b30a85a37cdcc3479e6474e148c598c6173c221b81ec8ed69f85a1848a6`(같은 OUT에서 이어 지음 — pd_engine.o만 새로).
- **W1 2차 검토 뒤(11-26 저녁)**: `pde_clear_some`이 남은 목록을 세지 않고 1(더 있음)·0(끝)·−1(캔버스 없음)만 돌려줌. 새 OUT(`/tmp/pdw-w1pd`)에서 지음: 2,427,373 → 2,427,339바이트 · sha256 `9b670c73927c4fcf14a5b6ff273bdd7e128d69318f43e59dde391c1b3c4d3179`. 기록: `docs/working/PD_ENGINE_RUN_20261125.md` 7-2절.
- **RUE P1-io(12-02, Pd 오디오 입력·다채널)**: `pde_io(nin, nout)`(입력 0..8 · 출력 2..8 → `libpd_init_audio` — Pd가 DSP를 다시 짬, 그리기 밖에서만) · `pde_audioin()`(입력 칸, 채널 교차) · `pde_chans(0 입력|1 출력)` · `pde_maxch()`. `pde_in`·`pde_out`을 4096 × 8로. 처음은 예전 그대로 입력 0 · 출력 2(기존 경로 비트 같음 — `pd-bitsame` 고정 지문 통과). 짓기 재현: 고치기 전 C를 새 OUT(`/tmp/pdw-p1io-base`)에서 → 저장소와 같은 `d7077321…48e6` 확인 → 고친 뒤 2,432,822 → 2,433,038바이트 · sha256 `e6a55c3113a8d50425df655ee678972dc1894d56db5ce133d47addd6272660c5`. 기록: `docs/working/PD_UNIFIED_ENGINE_PLAN_20261126.md` §12.
