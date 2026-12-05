# INTERPLAY-01 「공명 나선 — Interplay」: 네 프로그램이 서로 움직이는 작품 (11-25)

사용자 중간 목표 원문(11-25 21:10, DECISION_REQUESTS.md 끝): Blender·TouchDesigner·Pure Data·앱 시퀀서 넷이 서로 상호작용하며 변하는 작품 하나.
3D 조형의 움직임이 소리를 바꾸고, 소리가 TD를 바꾸고, TD가 Blender를 바꾸며, 앱의 노래도 Pd·TD·Blender를 바꾼다.
PROGRAM-FIRST-01: 이 작품은 프로그램 기능을 확인하는 시험대다(새 작품 · 11-25 13:42 허용). 기존 작품(Tidewell)의 파일은 건드리지 않았다.

## 1. 고리(무엇이 무엇을 움직이나)

| # | 길 | 앱 기능(새 엔진 없음) |
|---|---|---|
| ① | 3D → 소리: Helix의 진짜 평가 **면적** → Pd `[r cw_area]` → FM 비·지수·필터 | blend.links 출력(measure area) |
| ① | 노래 → 3D: '맥박' 트랙 박 → Helix GN `Bloom` | blend.links 입력(step-envelope) |
| ② | 소리 → TD: Pd `[s cw_out_level]`(env~ 소리 크기) → 그물 법칙 → TD `/interplay/from_app value0` → 잡음 진폭·밝기 | PD-OUT-01 받기 + 그물(MESH-01) td-par 보내기 |
| ③ | TD → 3D: TD 그림 밝기(32×18) → OSC `/cw/td/brightness`(7414) → 그물 법칙 `1 + 8x` → Helix GN `Twist` | TD-BACK-01 + MESH-EMBED-01 |
| ④ | 노래 → TD: 시퀀서 출력 `/cw/seq/ip_pulse`·`ip_note`(OSC 7401) → TD 고리 번짐·색 | SEQ-OUT-01 |
| 시간 | 32마디 96 BPM 되풀이 · Helix `Phase`·회전 키 1920프레임 · 장마다 Pd 음 · TD 흐름 = 월드 박 | 월드 타임라인 |

파일: `integrations/artworks/interplay/` — `blender/build_interplay.py`(GN 조형) · `pd/build_interplay_pd.py`(+ `check_interplay_pd.py`) ·
`project/build_project.ts`(앱 명령 13개 → `interplay.cw.json`) · `td/build_interplay_td.py`(TD Textport에서 한 번). PC 사본: `Documents\Creative-Workstation\projects\interplay-20261125\`.

## 2. 연결별 결과

| # | 상태 | 증거 |
|---|---|---|
| ① 3D→소리·노래→3D | **PASS(VM 진짜 Electron+bpy+libpd)** · PC: 재생·소리 확인(아래) · 값은 화면으로 못 읽음 | `evidence/INTERPLAY-20261125/vm-e2e.json`: Bloom 91값 · 면적 99값(2.48..34.70) · Pd cw_area 86값(면적 맵과 5자리 일치) · 놓침 0 |
| ② 소리→TD | **PASS(PC 진짜 TD)** | `td_log_232459.csv`: TD가 받은 level 0..0.906(97값, 241표본 중 184 > 0) · VM에서 Pd level 81값 |
| ③ TD→3D | **부분 PASS** — TD가 진짜로 보냄(PC) + 앱이 받아 Twist→면적이 바뀜(VM, 같은 OSC 모양) · PC에서 Twist 값 읽기는 못 함(화면 길) | PC TD 밝기 0.025..0.692(127값, level과 상관 0.675) · VM 밝기 0.05/0.95/0.05 → 면적 3.49/19.86/3.49 |
| ④ 노래→TD | **PASS(PC 진짜 TD)** | `td_log_*.csv`: pulse 0..1(47값) · note 5값 · TD 받은 줄 96~106 · 앱 '보냄 TouchDesigner 1514' (`pc_app_playing.png`) |
| 시간 변화 | **PASS** | Blender 면적 프레임마다 6.0→9.0→6.3(bpy) · 장별 Pd 음 · TD 그림(`pc_td_out_playing.png`) |
| 사람 고치기 | **PASS(VM)** | 재생 중 'Bloom 범위 끝' 0.95 → 0.2 → Bloom 최대 0.76 → 0.19 · TD 손잡이 gain·trail·swirl(Constant CHOP) |
| 실행 취소 | **PASS(VM)** | 취소 뒤 저장 = 원래 작품 파일 바이트(sha 같음) |
| 저장→다시 열기 | **PASS(VM)** · PC: 작품 파일 열기·가져오기 PASS | 앱 끄고 다시 켜 연 작품을 저장 = 끄기 전 바이트 |
| 소리 | **PC 재생**: 보이스 6 · 놓침 0 · LUFS −18.0 · TP −22.0(앱 미터) — 귀로 듣지 않음 | `pc_app_playing.png` |

시험: `app/e2e/artwork-interplay-real.spec.ts`(진짜 종단 1 통과 1.8분) · `integrations/tests/test_interplay_td.py`(3) · `check_interplay_pd.py`(3/3) · 단위 `world-clock-run.test.ts`(시퀀서 출력 고침 — 고침 끄면 실패).

## 3. 이 작업에서 고친 결함(코드로 · 사전 구두 승인)

1. **시퀀서 출력이 음악 편집 화면을 열어야만 나감**(SEQ-OUT-01): 화면 `music-editor`만 `seqOutRun.setMusic`을 불러, 타임라인 재생에서는 TD·Max로 안 나갔음. 월드 실행기가 작품이 바뀔 때마다 알림(`world-clock-run.ts`). P52에는 없음 — PC는 음악 편집을 연 채로 확인. **P53부터 들어감.**
2. TD 몫(작품 글): 잡음 'sparse'가 CPU로 프레임마다 467 ms → 진짜 TD FPS 3(앱 다리·Textport까지 느려짐) → 'simplex3d'(GPU 0.65 ms, FPS 60 실측) · 잔상 더하기 포화(밝기 1.0) → maximum · 받은 OSC 줄 읽기를 끝에서부터만.
3. 작품: 32마디 되풀이(없으면 끝을 지나 소리·시퀀서 출력이 멈춤 — PC에서 30분 무음으로 봄).
4. 앱 TD 보내기는 앱이 받은 TD 구조에 대상이 있어야 감(I119-B 대조) → TD 작품 그림을 `/cw_probe/out_picture`로(조수정과 같은 방법 · 앞 입력은 `/interplay/unwire`로 되돌림).
5. 시험·진단용 `__cwMesh`(받기·보내기 지금 값) 전역 하나.

## 4. 남은 것 · 막힌 것

- ~~PC에서 ③의 앱 쪽 값과 저장→다시 열기·실행 취소~~ → 4b절 PC P54 최종(P55)에서 확인.
- TD 화면 클릭이 FPS가 낮을 때 글쇠를 잃음 → 시험 도구 `/interplay/inbox`(파일 `ip_inbox.py`가 바뀌면 TD가 실행 · 작품 아님 · `/interplay`를 지우면 사라짐)로 PC 명령을 넘김. PC 시험 길이 필요하면 정식 기능으로 할지는 사용자 판단.
- TD 그림 품질은 다듬지 않음(PROGRAM-FIRST-01).
- /TDMCP/dialog glslCOMP가 프레임마다 34+12 ms(사용자 TD의 것 · 건드리지 않음) — TD FPS 31의 원인 후보.

## 4b. PC P54 최종(11-26 · 진짜 PC 배포본 · 진짜 TD · 앱 안 Blender 사이드카 · 앱 안 Pd)

P54(`d18ef3d9`, `/cw/td` 미해결 고침) 설치 확인(`logs/install-check.txt` Commit d18ef3d9) → 시험 중 **저장 결함**을 찾아 고침 → **P55(`0d0a35f8`) 설치**(install-check Commit 0d0a35f8) → 끝까지 다시 돎.
시험 도구: PC `ipf/run4.cjs`(배포본을 `--inspect`+`--remote-debugging-port`로 켜 Playwright로 화면을 누르고 값을 읽음 · TD는 시험 도구 `/interplay/inbox`로 잠깐 멈춤·기록만) · `run5.cjs`(다시 열기만 — run4가 앱 끄기에서 시험 도구 결함(끊긴 연결을 기다림)으로 멈춰서 따로). 증거: `evidence/INTERPLAY-20261125/pc-p55/`.

| 연결 | PC 결과 | 증거(pc-p55/) |
|---|---|---|
| ① 3D→소리(면적→Pd) | **PASS(PC)** | 재생 30초 190표본: 진짜 평가 면적 190값(1.98..19.04) → Pd cw_area 175값 · 맵 법칙 일치(pdMapOk) · 앱 안 Pd(wasm) · 놓침 0 (`run4-result.json` play) |
| 노래→3D(시퀀서 맥박→Bloom) | **PASS(PC)** | Bloom 160값(0.12..0.73) · 박 0→47.9 |
| ② 소리→TD | **PASS(PC)** | 앱이 Pd level 139값(0..0.914)을 TD로 보냄(td-par 'sent') · TD가 받은 level 63값(0..0.918, `td_log_024832.csv`) |
| ③ TD 밝기→앱→Twist→면적 | **PASS(PC, 앱 쪽)** · TD가 계산한 진짜 밝기를 재생 중 앱이 177값(0..0.576) 받음 | 박 32 멈춤에서 TD 보내기를 잠깐 끄고 같은 OSC 모양 0.05/0.95/0.05 → 진짜 면적 3.488/19.86/3.488(`pc-p55-bright-hi` 그림은 PC `ipf/out-11251747`). P53은 여기서 '/cw/td 없음' 미해결로 멈췄음(P54 고침 확인) |
| ④ 노래→TD(시퀀서 출력) | **PASS(PC)** · 음악 편집 화면 닫힌 채(editorOpen false) | 앱 시퀀서 출력 TD 113 보냄 · 오류 0 · TD 받은 pulse 55값(0..1) · note 5값 |
| 시간 변화 | **PASS(PC)** | 타임라인 재생 박 0.1→47.9(30초) 동안 위 값들이 계속 바뀜 · `pc-p55-playing.png` |
| 사람 고치기 | **PASS(PC)** | 재생 중 'Bloom 범위 끝' 0.95→0.2 → Bloom 최대 0.73→0.19 |
| 실행 취소 | **PASS(PC)** | 취소 뒤 칸 값 0.95 · 고친 파일과 취소 뒤 파일 다름. (취소 뒤 파일 = 처음 작품 파일 바이트는 아님 — 가져온 .blend·TD 구조가 함께 적힘, VM 시험도 이 조건은 안 봄) |
| 저장→앱 닫기→다시 열기 | **PASS(PC, 작품 내용)** | 다시 연 작품: 잇기 2 · 'Bloom 범위 끝' 0.2(고친 값 그대로). 저장 바이트는 `external.apps.td.structure`(앱이 다시 이어진 **살아 있는 TD 구조** 사진 · 시각)만 다름 — 작품 편집 내용 차이 없음(`run5-reopen-result.json`) |

**이번에 고친 결함 — SAVE-WIN-01(코드로 · 사전 구두 승인, `0d0a35f8`):** PC 배포본에서 '저장'이 아무 파일도 남기지 않았다. 화면의 `<a download>` 내려받기가 Electron에서 "completed"(2008/2008 바이트)로 끝나는데 파일이 없음 — 시험이 정한 자리, **사람이 저장 창으로 고른 자리**(문서 폴더, agent-desktop으로 확인), 임시 폴더, will-download 처리기를 다 뗀 상태 모두. 같은 앱 메인 프로세스의 fs 쓰기는 됨(`save-win-diag.txt`). 원인(Chromium 내려받기 경로의 무엇이 파일을 지우는지)은 못 밝힘 · 바이러스 검사 기록·폴더 보호 꺼짐. 고침: 데스크톱에서는 화면이 내려받을 바이트를 IPC(`cw:save-download`)로 넘기고 메인이 **저장 창으로 물은 뒤** 씀(`desktop/save-download.cjs` — 파일 이름만·크기 상한·취소면 안 씀·WAV+events 짝 그대로·작품 저장 중 창 닫기 미룸) · 화면 쪽은 내려받기 클릭 한 곳(`app/src/app/desktop-download.ts` — 앱의 모든 `<a download>`가 이 길 · 배포본 CSP `connect-src 'none'` 때문에 Blob을 createObjectURL에서 기억). 시험: 단위 3 · node 4 · VM 진짜 종단 interplay·ai-blend-keep·blend-embed 통과(저장 창 대역) · PC P55에서 저장 파일 생김.

남은 것(PC P54 최종):
- 실행 취소 뒤 파일 = 처음 파일 바이트 조건은 PC·VM 모두 확인 안 함(위 이유) — 필요하면 비교 기준을 '작품 편집 내용'으로 정하는 시험을 더함.
- ③ 재생 중 '진짜 TD 밝기 값 하나하나가 Twist로 들어갔는지'는 따로 떼어 재지 않음(Twist 보낸 값 기록이 그물 칸에 없음) — 멈춤 시험(같은 OSC 모양)과 재생 중 받은 값으로 대신.
- 다른 내려받기(WAV·MIDI·SVG·기록 등)도 같은 길로 바뀜 — PC에서 저장 창으로 하나씩 눌러 보지는 않음(작품 저장만 PC 확인).
- 소리는 귀로 듣지 않음.
- tidewell 진짜 종단은 VM에서 시간 상한(왕복 6.6 s > 4 s · 14.6 s > 10 s)으로 실패 — 이 변경 전에도 같음(부하).

## 5. 쓴 스킬·도구

blender-geometry-nodes(GN 규칙·5.3 입력 API) · pure-data(바닐라 Pd 진짜 실행 확인) · td-python·td-perf 관점(쿡 시간 측정) · agent-desktop(PC 앱 조작) · renat-tools: 이번엔 Blender 애드온·TD 팔레트를 쓰지 않음(조형이 GN만으로 충분 — 품질 반복 금지).

**Philosophy fit**: 새 엔진·패널 없이 기존 잇기·그물·시퀀서 출력·TD 되돌림만으로 네 매체가 서로 움직임(매체 동등 — 음악이 먼저가 아님, 3D·TD도 소리를 바꿈). 모든 고리 값은 사람이 고치는 법칙·범위(실행 취소 한 칸). 줄인 것 없음.

읽은 원문: CLAUDE.md · AGENTS.md · 사용자 11-25 21:10 원문 · `seq-out-run.ts`·`world-clock-run.ts`·`mesh-runner.ts`·`mesh-resolve.ts`·`td-back-run.ts` · `touchdesigner_setup.py`(구조 걷기) · `build_tidewell_td.py`(out_picture 잇기).
