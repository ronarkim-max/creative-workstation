# puredata-lite — 앱 안 Pure Data (PD-LITE-01)

사용자 11-19 22:13: "맥스랑 비슷한데 오픈소스로 나와 있는 것 중에서 퓨어 데이터라는 게 있거든. 퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자."

- 소스(저장소에 복사하지 않음, `sources.sh`가 작업 폴더에 받음): Pure Data `f009fd8d7b537e209e09898d487fdf1bf547da2b`(0.56.5) = libpd `ba0dc63262901d658af8bbda5e619a60fa975e78`이 가리키는 판.
  라이선스: 둘 다 "Standard Improved BSD License"(BSD-3, LICENSE.txt — Miller Puckette 외). 배포본에는 이 저작권 글을 넣어야 함(바이너리 배포 조건 2).
- `pd_engine.c`: libpd 위 얇은 층. `pde_fudi`가 Pd MCP(jfboisvenue/pd-mcp-server)의 `mcp_host.pd`와 같은 뜻(`__dsp`·`__send`·나머지 → `pd-canvas`).
  `pde_graph`는 pd-canvas 구조 JSON, `pde_render`는 64프레임 블록 스테레오.
- `build.sh native` → `build-native/pd-host`(시험 기준) · `build.sh wasm` → `build-wasm/pd-lite.wasm`(wasi-sdk 34, 사용자 11-18 23:15 승인) → `app/src/worklets/pd/pd-lite.wasm`로 복사.
  두 빌드 모두 `-O2 -ffp-contract=off`, fast-math 없음. 사인 시험에서 네이티브와 wasm 최대 차 < 1e-6.
- wasm에서 빠진 것(ASSUMPTION PD-LITE-NET): [netsend]·[netreceive]·[pd~] — 소켓·프로세스가 없음(`pd_wasm_stubs.c`가 '안 됨'). 앱 밖과의 말은 앱이 FUDI·[r]·[s cw_out_…]로 대신.
- **PD-LIBS-01(사용자 11-25 14:55 "Cyclone·ELSE를 앱 안 Pd에 함께 빌드")**: `sources.sh`가 cyclone `397dc79`·ELSE `d55f1ae`도 같은 방식(복사 안 함·고정 커밋)으로 받고,
  `build.sh`가 `libs/build_libs.py`(파일별 라이선스 검사·고르기·기호 겹침 풀기·setup 부르기 파일)로 함께 짓는다 — wasm·네이티브 같은 물체 집합(569 클래스). 이름 규칙·뺀 것·크기·확인: `integrations/pd-port/LIBS.md`.
  고지: `libs/THIRD_PARTY_NOTICES.txt`(앱 `tools/notices.ts`가 붙임). `PD_LIBS=0`이면 예전처럼 vanilla만.
