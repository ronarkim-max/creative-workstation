# R4 PC 실측 2차 기록 (2026-11-18 아침 · 실행본 PC-a9a4c07)

사용자 Windows PC에서 agent-desktop(접근성 트리 · headless)으로 잰 기록. **실측 기록 · 판정 대기**(독립 판정은 Codex 몫).
사용자 11-18 결정 "닫아도 됨"에 따라 메인이 11-16 예전 Renat Table 창을 닫은 뒤(포트 7421 풀림) 잼.

- `win-out/` — 1차(`../R4-PC-20261117/out`) 그대로 + 이번에 더한 것: `port-20261118-071119.json`(점유 150초) · `port-20261118-071459.json`(가짜 연결) · `device-log-2026-11-17T22-11-23-674Z.jsonl`(점유 중 켬) · `…T22-14-24-942Z.jsonl`(풀린 뒤 다시 켬 + 가짜 연결) · `manual.json`(cw207 두 칸만 채움). device-log는 1차처럼 `kind:"call"` 줄을 뺌(이번 두 파일 94·67줄). `win-verdict-3.*`가 판정.
- `device-out/` — 새 작업 폴더(`r4-kit\dev-20261118`, 별도 프로필) 기록 두 개 + `manual.json`(전부 빈 칸 그대로). 뺀 것: `cw:blender-to-td` 호출 줄(297·208) · 1초마다 되풀이된 TD 거절 상태 줄(처음 4줄만 남기고 822줄). 뺀 뒤 `--json` 판정이 원본과 같음을 확인. `device-verdict-2.*`가 판정.
- 스크린샷·접근성 스냅샷·사용자 파일은 넣지 않음. 기록에 사람 이름·계정·경로 없음(확인: `Users` 문자열 0).

## 무엇을 쟀고 무엇을 못 쟀나
- 잼: CW-207(점유 안내 · 풀린 뒤 · 가짜 연결) · PD-13/PK-02/PK-18의 Blender 짓기↔되돌리기 31회 연속 · MCP 짓기 Max·TD 한 번씩(거절) · 그림 방향 시험(not-connected).
- 못 잼(이유):
  - **TD가 필요한 것 전부(CW-105 · CW-103 · PK-04의 TD 몫)** — PC의 TD 시작 파일 다리가 옛것이라 앱이 `refused:old-script`로 끊음. 새 다리는 TD Textport에서 스크립트를 한 번 돌려야 하는데, TD 화면은 접근성 트리가 없고 headless agent-desktop은 마우스·포커스 이동이 막혀 있음. computer use도 TouchDesigner를 앱 이름으로 못 찾음.
  - **Max 값 바꾸기(CW-106 · PK-04의 Max 몫)** — Max 구조(물체 94개)는 앱에 들어옴. 그러나 구조 그림의 노드 94개가 접근성 이름이 모두 같아(React Flow 기본 안내문) 하나를 집을 수 없음. 값 칸은 노드를 골라야 나옴.
  - **PK-06 · PK-02 새 장/장면 바꾸기 · PK-18 짓기 중 끊김** — Blender 화면 조작(접근성 없음)과 결과 그림의 좌표 누르기가 필요. Blender를 닫는 일은 이 세션의 안전 규칙이 막음.
  - **PK-03 Live 부하** — Live 빈 시험 세트가 준비돼 있지 않음(사용자 세트를 열지 않음).
- 중간에 생긴 일: 07:27 Claude 데스크톱 앱이 다시 켜지면서(재부팅 아님 — 다른 사용자 창은 그대로) 이 세션이 띄웠던 TD·Max·Blender·Renat Table이 함께 꺼짐. 그 뒤 TD(인자 없이 = 사용자의 TD 시작 설정) · Blender(다리 스크립트) · Max(시험 패치 복사본)를 다시 켬. 그래서 TD·Max·Blender 창은 처음 상태(11-16에 연 것)와 다름.
- 조작 실수 하나: 키보드로 노드를 고르려다 Tab→Enter가 "저장" 단추에 들어가 저장 창이 떴음 — 바로 취소(아무것도 저장 안 함). 그 뒤 눈먼 키 입력은 안 씀.

## 3차(11-18 · 실행본 `Renat-Table-BLEND-84ffde6-Windows` — r4-core의 실측 수정(REACH-LINE-01 · CW-405-RATE · MUSIC-OPEN-INBAR · 창 최소 크기)을 담은 #112 가지 실행본)
- `win-out-3/` — 화면 점검 9번(결과·구조·나란히 × 창 1920×984 · 1907×1019 · 947×939 · 앱 배율 2) · 프레임 10초 4번(결과 2 · 구조 · 나란히) · `display.ps1`(주사율 30Hz). 작품: 시작 카드 '구조부터 랜덤 생성'(노드 11 · 연결선 12). device-log에서 `kind:"call"` 987줄 뺌(뺀 뒤 `--json` 판정 같음 확인).
- 누르기는 `app/tools/win-probe-run.mjs`(playwright-core로 앱 단추를 누름 — 사람 손이 아님 · 프레임 재는 동안 창이 앞에 있었음 `focused:true`). `win-probe-run.json`이 누른 순서.
- `win-verdict-4.*` — 판정 출력 그대로: CW-906·PK-19 화면 점검 9번 모두 0(→ NEEDS-MANUAL: 사람 칸) · CW-405 NEEDS-MANUAL(290장 · 끊김 0% · p95 35ms · 화면 30Hz — `cw405.rateJudged`) · 이번에 안 잰 항목은 NO-DATA.
- 알아둘 것: `display.ps1`은 화면을 1920×1080·배율 1로 적지만 앱이 본 배율은 2(물리 3840×2160) — PowerShell이 DPI를 모르는 채로 읽음(키트 한계 · 판정은 앱 기록의 배율을 씀).

## 4차(11-18 낮 · 실행본 `Renat-Table-BLEND-3718464-Windows` — #115 최신: Codex의 요청표 56·58 수정 · 화면 접근 검사 새 기준 · 저장 보호 포함) — 실측 기록 · 판정 대기
묶인 Blender는 3차와 같은 공식 ZIP(지문 `3ac567a6…eabfa8`)을 `embed-local.ps1`로 새 실행본에 다시 넣음(파일 6,629 · 95초).
- `win-out-4/` — `display-*.json`(주사율 30Hz) · `win-probe-run.json`(누른 순서) · `device-log-…T03-13-30…jsonl`(화면 점검 12번 = 세 보기 × 창 1920×984 · 1907×1019 · 947×939 · **947×640(창 최소 크기 960×700)** + 프레임 10초 4번 · `kind:"call"` 1,531줄 뺌) · `port-*.json` 둘과 `device-log-…T03-52-26…jsonl`(키트 `port.ps1 -Hold 40초` → 풀림 → `-Impostor` · call 줄 뺌) · `r4-win-d.json`(아래 단계 결과를 합친 것). 작품: 랜덤 구조(노드 7 · 연결선 6).
- `device-out-4/` — 결과 화면에서 Blender 그림을 6번 누른 기록 · Max 구조 탭을 연 기록(`cw:blender-to-td` 호출 줄 12·19줄만 뺌).
- 판정 출력 그대로: `win-verdict-5.*` · `device-verdict-3.*`.
- 누르기는 `app/tools/win-probe-run.mjs`(창 크기 하나 더함) · `app/tools/blend-win-run.mjs` · 새 `app/tools/r4-win-d.mjs`(playwright-core로 앱 단추만 누름 — 사람 손 아님 · 단계마다 새 프로필 · 사용자 파일 안 엶). 스크린샷·접근성 스냅샷 없음. 경로의 사용자 이름은 `<user>`.

### 도구 판정(win-verdict-5 · device-verdict-3)
- **CW-906 · PK-19: FAIL(도구 · 새 기준)** — 9번(세 보기 × 큰 창 셋)은 닿을 수 없음/가려짐 0. **창 최소 크기(안쪽 947×640)의 구조 보기에서 2건**: `가려짐: summary "고른 것·실제 소리 증거 함께 보내기" ← div.free-panel-content` · `닿을 수 없음: summary "외부 프로그램 연결 · Max / TouchDesigner / Blend…"`. 같은 크기의 결과·나란히 보기는 0. → 제품 결함 후보(고치지 않음 · 요청표).
- **CW-405: NEEDS-MANUAL** — 290장(네 번) · p95 35.1ms · 끊김 0% · 힙 +0MB · 화면 30Hz(`cw405.rateJudged`). 3차와 같음.
- **CW-207: NEEDS-MANUAL(도구 — 2차 FAIL)** — 점유 중 `picture-port` inUse true · 가짜 연결 붙음 → 앱이 9ms에 끊음 · `refused:bad-token`. 사람 칸은 안 채움(자동 조작이라). 아래 "요청표 56 ①" 수치가 그 칸의 재료.
- PK-05 NEEDS-MANUAL(그림 배율 1 · 네 크기) · PK-06 NEEDS-MANUAL(외부 Blender 고르기 6/6 성공 — 사람 칸 셋은 빈 채) · PK-04 NEEDS-MANUAL(`cw:blender-set` 38/38 — 앱이 스스로 보낸 값, status sent) · 나머지 NO-DATA.

### 요청표 56(코드 반영분) Windows 결과 — `r4-win-d.json`
1. **포트 회복(① · CW-207)**: 다른 프로그램이 7421을 쥔 채 켬 → 화면 글 "TouchDesigner 화면을 받을 수 없어요 · 포트 7421을 다른 프로그램이 쓰고 있어요. 자리가 나면 자동으로 다시 연결해요." → 앱이 2초마다 다시 시도(키트 판 19번 실패 기록) → **풀린 뒤 0.6초(키트 `port.ps1` 판) · 2초 안(node로 쥔 판)에 앱을 끄지 않고 `listening`** · 안내 글 사라짐 · 그 뒤 가짜 연결을 앱이 3~9ms에 끊음. TD 실제 그림이 들어오는 것은 못 봄(TD가 앱에 안 이어짐 — 요청표 55).
2. **날 오류 글(②)**: 위 안내에 `Error invoking`·`EADDRINUSE`·`listen` 없음(화면 글 기준 · 기기 기록 파일에는 원래 오류가 그대로 남음 — 기록용).
3. **TD 거절 이유(③)**: **NO-DATA** — 이번에는 TD가 앱에 붙으려 하지 않음(`cw:td-watch` not-connected · 구조 고르기에 TD 탭 없음 · `refused:old-script` 기록 0). TD 창은 조작하지 않음.
4. **덮임(④)**: 포트 오류가 떠 있는 동안 구조 보기(1440×900)에서 `.workspace-error` 띠는 없었고(이 오류는 결과 화면 안내 글로 나옴) '음악' 단추(`music-open in-bar`)가 덮는 조작 0/179 · 외부 연결 패널을 크게 한 뒤 0/187. 2차 때의 "오류 띠가 패널 첫 줄을 덮음"은 **띠가 안 떠서 같은 상황을 다시 못 만듦**(부분 확인).
5. **접근성 이름(⑤)**: 우리 구조 7/7 · "Blender 실제 구조" 26/26 · "Max 실제 구조" 101/101(Max 94 포함) 모두 서로 다른 이름(`Max · /max/o0` 꼴) · 이름 없는 노드 0.

### 그 밖에 잰 것
- **저장 직후 창 닫기**: 새 이름·이미 있는 시험 사본 × 내려받기 끝나기 전(누른 뒤 67·88ms에 닫기 — 상태 progressing)·끝난 뒤(251·264ms에 completed) 네 경우 모두 파일 있음 · 온전한 JSON(노드 수 = 화면 노드 수) · 남은 임시 파일 0 · 다시 켜 열림. 닫기 요청부터 프로세스 끝까지 1.35~1.62초(앱이 내려받기 끝을 기다린 뒤 닫힘). 덮어쓴 사본은 새 내용으로 바뀜(0바이트·반쪽 없음).
- **CW-106(Max 값 쓰기): NO-DATA** — Max 노드 94개를 이름으로 집을 수 있게 됐으나, 앞 60개를 차례로 골라도 값 칸(숫자 입력)이 하나도 안 나옴 → `cw:max-set` 0번. 나머지 34개·다른 조작 길은 안 봄.
- **PK-06(외부 Blender 길)**: 결과 화면 Blender 그림 6곳 누름 → `cw:blender-pick` 6/6 applied(4~47ms) · 고르기 판 "고른 것 · Blender CW_Tree_Ground" · "읽기만". 가림·GN 인스턴스·여러 카메라 장면은 Blender 창 조작이 필요해 못 만듦.
- **PK-02 새 장/장면 바꾸기 · PK-18(외부 MCP 짓기 중 끊김) · PK-03 · CW-103 · CW-105**: 못 잼(Blender·TD 창 조작 필요 / TD 안 이어짐 / Live 빈 세트 없음).

### 알아둘 것
- 측정 중 TD·Max·Blender 창은 건드리지 않았으나, 창 목록의 제목이 아침과 다름(TD `NewProject.1.toe` · Max `creative_workstation_tree`). 앱이 외부 앱을 뒤에서 켜는 기능 탓인지 다른 까닭인지 확인 안 함.
- 스크립트 결함으로 버린 실행 하나: `save` 첫 실행이 결과 보기에서 저장 단추를 못 눌러 멈춤(그 뒤 사례가 못 뜸) → 구조 보기에서 누르게 고쳐 다시 잼. 그 첫 기록은 안 옮김.
- PowerShell이 이미 떠 있으면 agent-desktop `launch --no-attach`가 "already running"으로 거절 → `wscript.exe` + 한 줄 vbs로 PowerShell을 켬(설치·권한 변화 없음).
