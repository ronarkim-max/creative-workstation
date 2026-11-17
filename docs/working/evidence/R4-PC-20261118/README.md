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
