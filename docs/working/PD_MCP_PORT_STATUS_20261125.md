# PD-MCP-PORT-01 상태표 (정본 가이드: PD_MCP_PORT_GUIDE_20261125.md)

시작 11-25 14:20. 브랜치: claude/pd-survey · claude/pd-engine · claude/pd-dsptest → claude/ui-r5로 합침.

| 결과물(가이드 11절) | 상태 | 증거 |
|---|---|---|
| 1 실제 작동 Pd MCP | 진행(VM 진짜 엔진에서 작동 · 앱/PC 연결 전) | `desktop/pd-mcp-server.cjs`(도구 35개 — 11-25 `pd_render_check` 더함, jfboisvenue 이름 호환) + CLI `desktop/pd-cli.cjs` + `engine/puredata-lite/pd_serve.c`(진짜 Pd 0.56.5) · 시험 `desktop/patch-control.test.cjs` 11개 통과 · [PD_ENGINE_RUN](PD_ENGINE_RUN_20261125.md) — 남음: Windows 빌드·앱 연결·Claude Code 실제 붙임 확인 |
| 2 Max MCP 전체 기능 대응표 | 초안 완료(A) — 진짜 엔진 확인 0건 | `docs/working/PD_MCP_FEATURE_MAP_20261125.md`: 설치된 Max MCP 갈래(ersatzben) 32도구 + 앱 Max 기능 8 + 가이드 필수 19항목 각각 6분류·대응 방법 · 외부 저장소 11개 커밋·라이선스(직접 clone해 읽음) · 공개 Pd MCP 4개 비교 |
| 3 Max↔Pd 객체 호환 DB | 엔진 확인(VM 진짜 Pd 0.56.5) — 입출구 102개 `io_basis:engine`, 예제 152 중 97 verified(의도 44·신호 유한 12·구조 41) · cyclone/ELSE 54 = 엔진 없음 · PC 미확인 | `integrations/pd-port/objects.json`(+스키마 `verified_level`·`engine_note`·`engine_check`) · 확인기 `app/tools/pd-dsptest/verify-db.ts` · 증거 `integrations/pd-port/engine-check/db-engine-check.json` · [RESULTS 8-A](PD_MCP_RESULTS_20261125.md) · 시험 `test_pd_port_objects.py` 5 통과 · 남음: 63개 역할 글, cyclone/ELSE(승인) |

| 3 Max↔Pd 객체 호환 DB | 초안 완료(A) — 168개, 예제 verified 0 | `integrations/pd-port/objects.json`(+`objects.schema.json`·`check_names.py`) · 이름은 pure-data/cyclone/ELSE 소스로 기계 확인 · Max 입출구는 docs.json과 맞댐 · 시험 `integrations/tests/test_pd_port_objects.py` 5개 통과 · **11-25 PD-LIBS-01(claude/pd-libs)**: cyclone·ELSE를 앱 안 Pd(wasm)·pd-serve에 함께 지음(569 클래스, [LIBS.md](../../integrations/pd-port/LIBS.md)) → cyclone/ELSE 칸 137개를 진짜 엔진 PROBE(`pd.lib_engine`, 119 만들어짐 · 18은 ELSE abstraction·뺀 GUI·없는 이름) · 대표 10개 소리·값 측정(cycle~ 440.04Hz 등, wasm=네이티브) — examples[].verified는 안 건드림 |
| 4 Pd용 AI 조작 Skill | 초안(A) — 조작 인터페이스 절은 B 대기 | `integrations/pd-port/skill/SKILL.md`(기존 `.claude/skills/pure-data`와 겹치지 않게: 주소·동적 패칭·실행 순서·신호·트랜잭션·Max 지식 이전) · 근거 표시 [src]/[doc]/[?] · `[run]` 0건 |
| 5 MCP·CLI/Code Mode 공통 백엔드 | 진행(Pd 진짜 엔진 검증 · Max는 가짜 call만) | `desktop/patch-control.cjs`(연산·사전 검사·미리 보기·적용·바이트 되돌림) · Pd/Max 어댑터 · Code Mode(`patch-control-code.cjs`, 따로 프로세스) · 100+100 = 부름 1번 · 남음: 실제 Max 확인·앱 Undo/Preview UI 연결 |
| 6 Renat Table 통합 | 진행(VM 진짜 Pd·진짜 Chromium e2e · PC·Electron 실기 미확인) | 브랜치 `claude/pd-integ`. ① 엔진 하나: 계측(실제 DSP 순서·객체별 CPU·다채널 프로브)을 `pd-serve` `INTROSPECT`로 옮김 — dsptest native 길이 pd-serve를 씀(옛 판 pd-serve면 옛 `dsptest-host`로 물러남) ② 앱 AI 길: `pd_apply`·`pd_run_code`(새) + 직접 길 옛 이름(`pd_create_*`·`pd_connect`·`pd_disconnect`)이 `desktop/pd-app-tx.cjs` → `runTx`(사전 검사·전후 비교) → 끝난 글을 화면에 **한 번**(`ask set` = `music.set` 한 칸 · CAS: 사람이 그새 고쳤으면 안 덮음) · 부름 전체 되돌리기(mark/revert)·Max 길 그대로 ③ 구조 칸 상자·선 ↔ 패치 글 선택 맞춤(`app/src/app/pd-select.ts`) ④ 넣은 뒤 dsptest verify(명세 + 늘 healthy, 따로 node 프로세스) → 도구 답·카드 줄·실패 알림 ⑤ Blender→Pd `[r 이름]`·TD→Pd `[r cw_td_…]`는 있음, **Pd→TD/Blender(`[s cw_out_…]`)는 앱이 듣기만 하고 아무 데도 안 보냄** — 새 그물 프로그램이 필요해 FIX-OR-FEATURE 결정 대기(AI 안내 글은 정직하게 고침) · 시험: node `pd-app-tx.test.cjs` 4 · `patch-control` +1 · `ai-mcp` +1 · 단위 `pd-select` 3 · `pd-bridge` +1 · e2e `pd-integ.spec.ts` 1 — 남음: 설치한 Pd MCP 길(jfboisvenue 서버)은 그 서버가 FUDI를 바로 보내 거래 밖(번호 맞춤만) · Pd 트랙이 없을 때 첫 거래는 트랙 만들기+넣기 두 칸 · runGrouped(여러 프로그램 한 칸)에는 안 넣음 · Windows에 pd-serve 없음 → 앱 wasm 길(신호→제어 규칙 못 봄, 경고) |
| 7 자동 DSP 검증 | 구현·진짜 엔진 검증(의도 검사기 8종(AM·링 하나) + 건강·무음, 예제 9 통과·틀린 9 실패, wasm·계측 네이티브 비트 동일) — 자동 고침 루프·Windows 네이티브 미확인 | [PD_DSP_TEST_20261125.md](PD_DSP_TEST_20261125.md) · `app/tools/pd-dsptest*` · 시험 22 |
| 8 실제 패치 실행·성능 결과 | VM 실측 완료 · Windows wav 대기 | [RESULTS 8](PD_MCP_RESULTS_20261125.md): 9절 과제 10개 진짜 엔진 성공(FFT도 11-25 결함 1 고친 뒤 우회 없이 첫 시도) — 부름 수·ms·지연·답 바이트·그리기 ms·RSS·오류/복구 5/5 · 변환기 18 파일(17 열림·연결 17/17·의도 2/2) · `app/tools/pd-dsptest/bench.ts`·`convert-check.ts` · 증거 `engine-check/bench.json`·`convert-check.json` · Windows 패치 4 + `wintest/run-wintest.ps1` + `wintest-analyze.ts`(VM 기대 4/4) — PC 실행 대기 |
| 9 Max MCP와 비교표 | 완료(우리 것 실측 · 공개 Pd MCP·Max MCP는 소스 기준 **추정**) — 같은 AI 모델 비교·토큰 실측·Max PC 실측 안 함 | [RESULTS 9](PD_MCP_RESULTS_20261125.md) |
| 10 설치·사용 가이드 | 완료(VM/WSL · Windows는 검증 길만) | [PD_MCP_GUIDE_INSTALL_20261125.md](PD_MCP_GUIDE_INSTALL_20261125.md) — 엔진 짓기·MCP 등록(Claude Code·Codex)·CLI/Code Mode 예(돌려 확인)·PC wintest |
| 11 미구현·한계 | 완료(엔진으로 찾은 결함 4 — 11-25 사용자 "코드로 해결" → **4개 모두 고침**, `claude/pd-fix`, 진짜 엔진 회귀 시험) | [RESULTS 11](PD_MCP_RESULTS_20261125.md): ① syncParent가 inlet~/outlet~를 제어로 셈(정상 연결 거절) ② 변환기 `in N`/`out~ N` 인자 ③ 깨진 .maxpat에서 변환기 죽음 ④ dsptest wasm이 ASCII 아닌 글을 조용히 무음으로 |
| 12 후속 계획 | 완료(계획) | [RESULTS 12](PD_MCP_RESULTS_20261125.md) |
| 6E Custom External 생성(사용자 11-25 14:55 "PC에서도 짓기") | 구현·VM 진짜 엔진 검증 — PC zig·pd.com 실행 전 · 앱 화면 승인 단추 없음 | 브랜치 `claude/pd-ext` · [PD_EXT_GEN_20261125.md](PD_EXT_GEN_20261125.md): 찾기(objects.json) → 칸만 채우는 템플릿(신호·제어) → 정적 검사(본문 낱말 허용 목록·헤더 화이트리스트·금지 이름) → 격리 gcc(`unshare -rn`·prlimit·timeout) → 바깥 기호 허용 목록 → 별도 격리 pd-serve 로드 + dsptest(healthy + 의도) → 사람 승인(TTY `ext-approve.cjs`, AI 도구는 요청만) → 사용(`PD_EXT_USE=1` 승인 폴더 · 앱 wasm은 승인 후 재빌드 `ext-wasm.cjs`, 앱 파일 안 바꿈) · 예제 `cw_wavefold~`(배음 3 +3.1dB·5 −4.2dB·2 −120.8dB)·`cw_bitcrush~`(값 17·유지 9.68) 통과, 틀린 쓰기 실패 · system·토큰 붙인 system·포인터·무한 반복·SIGFPE·NaN 거절/격리 · wasm 출력 = 네이티브 비트 같음 · PC ps1 3개(zig 0.15.2 sha256 고정) — 시험 `desktop/pd-ext-gen.test.cjs` 13(제어 External 포함) |



규칙: 코드·Mock 통과만으로 완료 아님(실제 Pd 엔진 실행 결과 필요). 기존 Max 연동 삭제 금지. 오디오 스레드에 AI·네트워크·파일 I/O 금지. PC 새 설치(Cyclone·ELSE 등)는 사용자 승인 후.


## Windows 실기기(11-25 14:45, 사용자 PC Pure Data 0.57-0 `pd.com -nogui -batch`)
- 시험 패치 `Documents\Creative-Workstation\pd-wintest\sine440.pd`(osc~ 440 → *~ 0.5 → writesf~ 1초, `; pd dsp 1`·`; pd quit`) → wav 192080바이트(48 kHz·float32·48000표본).
- VM의 pd-dsptest 분석(analysis.ts)으로 잼: 주 성분 **440.04 Hz**, RMS **0.35355**(=0.5/√2), peak 0.5, DC −2e−8, 배음 −60 dB 아래 없음, 잘림 0 → **Windows 진짜 Pd에서 의도(440 Hz 사인) 확인**.
- 처음 두 번 실패(기록): ① [t b b] 오른쪽이 writesf~에 bang → 'no method for bang' ② -batch에서 `pd dsp 1` 없이 → 헤더만(80바이트). 둘 다 시험 패치 결함(Pd 규칙: batch도 DSP를 켜야 함) — Skill에 넣을 지식.

결과물 5 곁가지(A): `integrations/pd-port/maxpat2pd.py`(.maxpat→.pd/FUDI, 못 옮긴 상자는 `max/<이름>`으로 자리·선 유지) + 시험 8개 — RECONSTRUCTED, 진짜 Pd에서 연 것 0건(B·C).

- **15:11 PC 4개 과제 실측(Windows Pd 0.57, run-wintest.ps1 -nosound)**: sine440 → 440.039 Hz(배음 −145 dB) · fm → 측대역 fc±k·fm(k≤2) 모두 · lowpass(lop~ 1000) → −3 dB 1073.9 Hz(VM 1071 Hz와 같음) · delay → 250 ms — **4/4 통과**, 모두 healthy. 처음엔 -batch라 writesf~가 잘려 3/4 실패('Bad file descriptor') → -nosound로 고침(스크립트 반영).

- **16:30 PC Windows에서 AI External 짓기·검증 끝까지(6E)**: 휴대용 zig 0.15.2(ziglang.org 공식 zip 88.3 MB, sha256 일치 확인 · %LOCALAPPDATA%\Renat Table\toolchain\zig · 사용자 승인 11-25 15:30) → `build-ext.ps1` `zig cc`로 cw_wavefold~.dll·cw_bitcrush~.dll → 가져오기 표 검사 통과 → `test-ext.ps1`(PC Pd 0.57 `pd.com -nogui -batch`) 실제 소리 판정: wavefold 배음 [0, −171.8, **+3.0**, −186.6, **−4.5**] dB(VM +3.1/−4.2와 같음) **pass** · bitcrush levels **17**·meanHold **9.68**(VM 17/9.68) **pass**, 둘 다 healthy(NaN·잘림 0). 고친 것 2: get-zig.ps1(Expand-Archive가 .part 거절 → 지문 확인 뒤 .zip으로 이름 바꿈), ext-win.cjs 금지 이름표가 `_?exec\w*`라 MinGW CRT 시작 함수 `_execute_onexit_table`까지 거절 → exec 계열만(`_?w?exec[lv]p?e?`) — system·execv 등은 여전히 거절(확인).
