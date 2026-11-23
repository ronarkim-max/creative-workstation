# 실기기 시험 세트 — R4 외부 앱 실제 구조 짓기·뽑기 (DEVICE-KIT-01, 2026-11-16)

> **2026-11-21 알림(NO-SOLARPUNK-01):** 세계수 시험 짓기는 지워졌다. 아래 순서의 "세계수(시험) Blender 장면"은 지금 앱에서 **"시험 짓기 · Blender 장면"**(짓기 이름 `probe-test`)이다 — 판정기(`app/tools/device-verdict.ts`)도 그 이름을 센다. 이 문서의 나머지는 11-16 기록 그대로.

이 세트는 사용자의 11-16 21:59 결정에서 나왔다(DECISIONS_CURRENT 맨 위): "R4 중에서도 좀 핵심적인 기능이랑 관련 있는 것부터 해나가자 … 핵심적으로 크게 있는 기능 같은 거를 먼저 만들자". 그 가운데 **묶음 ②**를 맡는다.
대상은 PD-13 · PK-02 · PK-03 · PK-04 · PK-06 · PK-18 · CW-103 · CW-105 · CW-106이다. 이 항목들의 남은 조건은 R4_TALLY_20261114.md에 있는 원문 그대로다(아래 표).
**누가 돌리나:** 사용자 Windows PC에서 메인 에이전트가 agent-desktop으로 돌린다(CLAUDE.md "PC 앱 조작 도구"). 이 문서는 그 순서를 적는다.
**판정:** `app/tools/device-verdict.ts`가 한다. 기록이 없으면 PASS가 아니라 NO-DATA다. 사람이 눈으로 볼 칸이 비어 있으면 NEEDS-MANUAL이다. 결과를 보고 성공이라고 짐작하지 않는다.

## 지키는 것
- 사용자 원본 프로젝트는 열지도 쓰지도 않는다. `setup.ps1`이 저장소 시험 파일을 **새 작업 폴더에 복사**하고, 시험 중에는 그 복사본만 연다. 짓기는 MCP 허브의 `into: 'own'`, 곧 우리 시험 대상에만 한다.
- 시험 기록(`CW_DEVICE_LOG`)은 그 창에서 켠 앱에만 켜진다. 기록에 남기는 것은 다음뿐이다.
  - 외부 앱 호출의 시각, 걸린 시간, 성공 여부, 답의 status
  - 답의 모양: 숫자, 상태 글, 배열 길이
  - 우리 시험 대상의 경로·값 이름
  - 그림 장 수
  - 그림 방향 시험 결과
  AI 요청 글·로컬 모델 답·파일 내용·그림 픽셀은 남기지 않는다(`desktop/device-log.cjs`).
- 설치·관리자 권한·서비스·레지스트리는 바꾸지 않는다.
- 스냅샷·스크린샷·클립보드 내용은 저장소에 넣지 않는다. 화면 글은 믿지 않는 입력으로 다룬다.
- Live 부하(`-Soak`)는 **빈 시험 세트**에서만 돌린다. Live가 멈추면 LIVE-SOAK-01에 따라 그 순간 기록을 남기고 Live를 강제 종료한다(사용자 승인된 방식).

## 0. 준비 (PowerShell, 저장소 폴더에서)
```powershell
cd <저장소>\integrations\device-kit
.\setup.ps1 -AppExe '<Renat Table.exe 경로>'            # Live 부하 없이
# Live 10분 시험까지 같이(빈 Live 세트에 CW Bridge.amxd를 트랙 1 장치 1로 둔 뒤):
.\setup.ps1 -AppExe '<Renat Table.exe 경로>' -Soak -LivePath '/live/t1/d1' -LivePar 'p1'
```
- 출력되는 `작업 폴더`를 적어 둔다. `assets\` 안에 복사본이 있다(.toe · .maxpat · CW Bridge.amxd).
- `out\manual.json`의 칸은 처음에 전부 비어 있다(null). 아래 순서에서 눈으로 본 결과를 `true`나 `false`로, 이유를 `note`에 적는다.

## 1. 순서 (agent-desktop — `status` → `list-apps` → `snapshot --app <이름> -i` → `click '@<스냅샷>:e<N>'`)
앱 단추 이름은 접근성 이름이다(`snapshot -i`에서 찾는다).

| # | 항목 | 할 일 | 기대 |
|---|---|---|---|
| 1 | 켜기 | TouchDesigner로 `assets\creative_workstation.toe`를 연다. Blender는 `integrations\blender-start.ps1`로 켠다(새 공장 장면). Max로 `assets\creative_workstation.maxpat`를 연다. Renat Table은 이미 켜져 있다. | 앱 "외부 연결" 패널 안 "외부 프로그램 연결 · Max / TouchDesigner / Blender"를 펼치면 **"실기기 시험(CW_DEVICE_LOG)"** 줄과 "그림 방향 시험" 단추가 보인다. 이 단추가 없으면 기록이 꺼진 것이니 0번부터 다시 한다. |
| 2 | PD-13 · PK-02 · PK-18 | "뒤에서 짓기(MCP)" 줄에서 **"세계수(시험) Blender 장면"** → 결과 글 "지었어요 · …초" 확인 → 앱 실행 취소(`Ctrl+Z`) 한 번 → 짓기 전 장면으로 돌아옴. **이 짝을 30번 이어서**(agent-desktop `batch`로 click + press ctrl+z). | 30번 모두 "지었어요"이고 실행 취소마다 세계수가 사라진다. |
| 3 | PK-02 | 마지막 짓기 뒤 Blender 그림이 결과 화면에 **40초 이상** 이어지게 둔다(장 수 기록이 30초마다). 그다음 Blender `File > New`(새 장) → 다시 짓기 → 장면 바꾸기(Scene 목록) → 다시 짓기. | 새 장·장면 바꾸기 뒤에도 그림과 구조가 이어진다. `pk02.newScene`과 `pk02.sceneSwitch`를 적는다. |
| 4 | PK-18 | 짓기를 누르자마자 Blender 창을 닫는다(짓기 중 끊김). Blender를 다시 켠 뒤 짓기를 한 번 더 한다. 그다음 결과에서 "여기서부터 다시"(복사본)를 만들고 실행 취소한다. | 끊긴 짓기는 "확인 안 됨"이나 "못 지었어요"로 남고 성공으로 치지 않는다. 다시 짓기는 성공한다. 복사본 실행 취소 뒤 원래 물체는 그대로다(`pk18.copyUndo`). |
| 5 | PK-06 | Blender 시험 장면에 GN 인스턴스(Instance on Points)·다른 물체 뒤에 가려진 물체·카메라 2개를 만들고, 결과 화면의 Blender 그림에서 각각 누른다. | 누른 것이 고르기 판에 그 물체로 나온다(`pk06.gnInstances` · `pk06.hidden` · `pk06.cameras`). |
| 6 | CW-103 | "TouchDesigner와 실시간으로 잇기" → **"TouchDesigner 잇기 시작"** → 1분 둔다 → TD 쪽 `from_app` 값을 손으로 한 번 바꾼다 → 1분 → 멈추기. | 값이 스스로 커지거나 떨리지 않는다. 보내는 횟수가 초당 60회 이하로 머문다(`cw103.noFeedback`). |
| 7 | CW-105 | Blender → TD 보내기를 끄고(체크 해제) TD의 다른 입력이 검은 상태에서 **"그림 방향 시험"**을 누른다. | 결과 글이 "방향 ok · 색 차 ≤ 48 · 받은 크기 …(비율 차 ≤ 0.02)"로 나온다. 투명 띠(알파 0 자홍)가 TD에서 보여야 하는지는 TD combine 설정을 보고 `manual.json`의 `"CW-105".alphaExpected`에 `"shown"`이나 `"hidden"`으로 적는다. |
| 8 | CW-106 · PK-04 | Max 패치 복사본에서 앱 값 바꾸기(구조 화면 Max 값)를 몇 번 한다 → Max를 닫는다 → 한 번 더 바꾼다("안 붙음") → Max를 다시 열고 바꾼다. TD·Blender·Live 값 바꾸기도 각각 한 번 한다. | Max 패치 안 실제 객체 값이 바뀌고 앱으로 돌아온다(`cw106.realObject`). 닫은 뒤에는 "안 붙음"으로 나오고, 다시 연 뒤 성공한다. 각 프로그램이 어댑터 능력 표대로 쓰기를 받아 준다(`pk04.writesAccepted`). |
| 9 | PK-03 | (`-Soak`로 켰을 때) 10분 30초를 기다린다. 그동안 Live 그물 2중 고리(Live → 앱 → Live)를 켜 둔다. | Live가 멈추지 않는다(기록 끝 줄 `end`). 2중 고리에서 되먹임 폭주가 없다(`pk03.doubleLoop`). |
| 10 | 끝 | Renat Table을 닫는다(기록이 다 쓰이게). | — |

## 2. 판정
```powershell
.\verdict.ps1 -Work '<작업 폴더>'     # 화면 + out\verdict.json · FAIL이 있으면 종료 코드 1
```
항목별 기준은 아래와 같다(원문 조건: R4_TALLY_20261114.md 그 줄).

| ID | R4_TALLY 남은 조건(원문) | 자동 기준(기록) | 사람 확인 |
|---|---|---|---|
| PD-13 | AI가 사용자 PC의 전문 앱을 실제로 짓는 경로 · 사용자 평소 프로젝트 | `cw:mcp-build` 성공이 1번 이상(짓기마다 성공·실패 수와 실패 status) | 사용자 평소 프로젝트(요청 표 10번)는 이 세트 밖이다. 그대로 남는다. |
| PK-02 | Windows Blender 짓기 성공 뒤 새 장·장면 바꾸기·30회 | 짓기 → 되돌리기 연속 성공 ≥ 30이고, 마지막 짓기 뒤 Blender 그림 장 수 > 0 | `pk02.newScene` · `pk02.sceneSwitch` |
| PK-03 | Live 10분 hang 0·그물 2중 고리 | live-soak `end`에서: 보낸 시간 ≥ 600초, 답 없음 0, 오류 0, 확인 답 > 0. 끝 줄이 없으면 FAIL. | `pk03.doubleLoop` |
| PK-04 | 외부 노드의 쓰기 권한·접근을 어댑터 능력 표 하나로(요청 표 29번: 실제 Windows에서 그 표대로 받는지) | TD·Blender·Max·Live 값 바꾸기 중 시험한 것마다 성공이 1번 이상 | `pk04.writesAccepted` |
| PK-06 | Blender GN 인스턴스·가려진 물체·여러 카메라 | `cw:blender-pick` 성공이 1번 이상 | `pk06.gnInstances` · `pk06.hidden` · `pk06.cameras` |
| PK-18 | Blender 복사본 실행 취소·짓기 중 끊김 | 되돌리기 성공이 1번 이상이고, 짓기 실패 뒤 다시 짓기가 성공. 끊김 기록이 없으면 NO-DATA. | `pk18.copyUndo` |
| CW-103 | TD 신호 왕복 되먹임 고리 없음 실측 | TD로 보내기(`cw:osc` touchdesigner + `cw:td-set`)가 20번 이상, 모두 성공, 초당 60회 이하 | `cw103.noFeedback` |
| CW-105 | TD 그림 위아래·색·알파·크기 실측 | 그림 방향 시험: 방향 ok, 색 차 ≤ 48, 비율 차 ≤ 0.02, 투명 띠가 기대값과 같음 | 기대값 `alphaExpected` |
| CW-106 | Max 실제 객체 왕복·실패 복구 | `cw:max-set` 성공이 있고, 끊김(실패나 not-connected) 뒤 다시 성공 | `cw106.realObject` |

- 기준 숫자(48 · 0.02 · 60 · 600)는 이 세트의 **ASSUMPTION**이다. JPEG 압축 오차, 그물 상한 2번/초와 TD 잇기 30번/초의 여유, LIVE-SOAK-01의 10분에서 정했다. 사용자나 Codex가 바꾸면 `device-verdict.ts`와 이 표를 같이 고친다.
- 판정이 PASS여도 R4_TALLY 줄을 고치는 것은 Codex의 독립 PASS·FAIL 뒤에 한다(ORCA-AUTONOMY-01).

## 3. 판정이 못 보는 것(정직하게)
- 30번 되풀이는 앱 화면 실행 취소를 쓴다(`cw:mcp-undo`). Blender 쪽에서 물체가 정말 사라졌는지는 MCP 답(`removed n of m`)과 화면으로 본다. 판정기가 보는 것은 답의 status뿐이다.
- CW-103의 되먹임 판정은 **보낸 횟수**로 한다. TD에서 들어온 값의 흐름은 이벤트라 기록에 없다. 값이 떨리는지는 사람이 본다.
- CW-105는 TD 안에서 다른 입력과 섞인다(combine prefit = fill). 그래서 다른 입력이 검은 상태에서만 잰다.
- PK-03의 live-soak는 앱 그물 경로(LIVE_MIN_MS · 1% 거르기)를 시험하지 않는다(live-soak.cjs 머리말). 2중 고리는 사람이 본다.

## 4. 11-18 실측에서 배운 것(다음에 돌릴 때)
- 메인이 쓰는 agent-desktop은 headless다: 접근성 이름이 있는 단추만 누를 수 있고 마우스 좌표·포커스 이동·화면 없는 앱(TD·Blender·Max 창)에 글 넣기는 못 한다. 그래서 순서 3(새 장·장면)·4(끊김)·5(고르기)·6의 손 조작·8(Max 값)은 사람이 하거나 headed 조작이 허락돼야 한다.
- TD는 **새 다리가 깔린 상태**여야 한다(요청 표 55). 옛 시작 파일이면 앱이 `refused:old-script`로 끊고 CW-105·CW-103은 전제 불충족이다.
- `setup.ps1`은 이제 Max 패치가 부르는 js도 같이 복사한다(11-18 고침). Max 구조가 안 들어오면 패치 폴더에 `cw_max_patch.js`·`cw_max_net.js`가 있는지 본다.
- `setup.ps1`이 켠 앱은 사용자 기본 프로필·실제 라이브러리 폴더를 쓴다(읽기). 섞이지 않게 하려면 `--user-data-dir`를 따로 준다(11-18은 그렇게 켬). 시험 라이브러리까지 따로 주는 것은 아직 없다(win-kit의 `CW_WIN_KIT_LIBRARY`는 CW_DEVICE_LOG와 같이 줄 때만).
- Claude 데스크톱 앱이 다시 켜지면 agent-desktop으로 띄운 프로세스가 함께 꺼진다 — 긴 측정 중이면 기록이 `end` 없이 끊긴다.

