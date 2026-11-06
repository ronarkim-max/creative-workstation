# TASKS — 남은 일 (지금 기준)

문서 역할은 `README.md`. 끝난 것·구현 상태는 `STATUS_REGISTRY.md`(여기에 되풀이하지 않음). 2026-11-05까지의 옛 목록은 `history/TASKS_2026-10-31_to_2026-11-05.md`(그대로 옮김) — 거기서 아직 남은 것은 아래로 옮겼다.
끝나면 이 목록에서 지우고 `STATUS_REGISTRY.md`를 고친다(이야기는 `CURRENT_STATE.md`).

## 사용자가 할 것
- [ ] 실제 프로그램 확인(Windows · TD · Blender · Max) — `REAL_APP_CHECKLIST.md`. 특히 아직 한 번도 실제로 안 본 것: TD `send_from_td` Value Change 콜백(TD → 앱), 여러 신호·`/cw/sound`, Blender 화면·잇기, Max 양방향, COMBINE-01 결합, 장시간 사용(GPU·메모리)
- [ ] 직접 써 본 느낌 → 다음 우선순위 다시 정하기
- [ ] WIN-BUILD-Q 답(Windows 묶기·켜 보기 작업을 둘까, `DECISION_REQUESTS.md`)
- [ ] main 병합 결정(조건: 위 실제 확인 뒤) — PR #52(`loop-c`) · PR #43(`loop-b`)

## 실제 확인 뒤 Claude
- [ ] A6 MOCK 그림 제거 — Windows 실제 TD 확인 직후(화면이 비는 기간 금지, `VISUAL01_A_DESIGN.md` A6)
- [ ] 확인에서 안 된 칸 고치기

## Claude — 지금 (승인 범위)
- [ ] real-app 버그 수정 순서: `BUGFIX_PLAN_20261106.md` 2절(STREAM-PICKER-REACH → EXT-UNKNOWN-NOTICE → RESUME-FLUSH·NODE-DRAG-015 확인 → AUTO-RECONNECT-CHECK)
- [ ] WIN-BUILD-Q 답이 오면: 손으로 시작하는 Windows 묶기·켜 보기 작업 만들기(`DEV_CHECKS.md` §8)

## Claude — 품질 감사(PR #50) 남은 것
- [x] Q-08 매체 다리 계약(지금 있는 Blender → TD 길, MEDIA-CONTRACT-01) — 남은 것: 그림 시각·번호, 범용 다리(소리·센서·임의 방향), real-app 2.8·2.9
- [x] Q-15 첫 조각(LAT-STAGE-01): 잇기 지연 예산 + Blender 빠른 확인 — 남은 것: 값에 시각, 잇기 중계를 앱 밖으로(같은 계산을 두 곳에 두지 않는 방법부터), 앱에서 지연 보이기, real-app 2.10
- [ ] Q-13 AI 전문 작업 전체 · Q-24 · Q-27 · Q-30
- [x] Q-12 LOOP-FIX-01: Delay 없는 고리 — 소리도 판정대로, 계산 폭발 막음, 사람 말 이유 + "Delay 넣어 풀기"
- [x] Q-12 RANDOM-BROKEN-01: 랜덤이 Delay 없는 고리 후보도 남김(사용자 승인 RANDOM-BROKEN-Q)
- [ ] Q-12 다음: 다른 종류의 실행 불가 후보, 자라난 그물을 MOCK 그림도 따르게(또는 그림 쪽 실제 실행), 새 노드 종류
- [x] Q-20 CAUSE-PROBE-01: 하나씩 꺼 보기(소리) — 남은 것: MOCK 그림·TD 픽셀 → 원인
- [x] Q-16 AUDIO-REAL-01: 진짜 Web Audio로 FM 공식·클리핑·NaN·끄기 확인 — 남은 것: 실제 장치·xrun(real-app)
- [ ] 근본이 남은 것: Q-05 DB·자산 저장소 · Q-10 Closure 나머지(EXT-CLOSURE-01·BIND-EDIT-01 뒤: 실제 상태 슬롯·effect 선언을 다리에서 받기, Capture/Trace/Evidence 참조, 앱 안 움직임 재료, Blender 부모 채우기) · Q-12 원리 자체를 만드는 급진 탐색 · Q-18 외부 식 근본 격리 · Q-20 픽셀 → 원인

## 나중 (우선순위 미정 — 옛 목록에서 옮김)
- [ ] UX-MULTISELECT: 익숙한 프로그램식 선택 편의를 여러 곳에(사용자 2026-11-06 21:07): 클릭 뒤 Shift+클릭으로 사이 항목 전체 선택, Ctrl+클릭으로 하나씩 더하고 빼기, Ctrl+A. 후보 자리: 라이브러리 목록, 작품 목록, 버전 목록, TD·Blender 구조의 OP 고르기, 시간 막대의 순간. 기존 "익숙한 프로그램식 기본값 + 사용자 변경" 단축키 요구(GAP 단축키)와 한 묶음으로. 기존 동작(한 개 선택·Undo)은 줄이지 않고 더하기만. 목록마다 따로 만들지 말고 하나의 공통 선택 규칙으로
- [x] STREAM-PICKER-REACH(2026-11-07 고침, real-app에서 "TouchDesigner로 보내기" 칸이 꽂힌 것 없이 보임 확인 · 소리 켜기 확인은 밤이라 소리를 내지 않으려고 미룸): TD로 보낼 것 고르기(실제 소리 변조 지수 등)가 "꽂힌 것" 패널 안에만 있어서, 3D 물체에 움직임을 꽂기 전에는 보이지 않음 — 실제 TD 그림이 앞에 있으면 MOCK 장면(꽂을 3D 물체)이 숨어 사실상 도달 불가(real-app 1.10에서 발견, 2026-11-06 20:40). 목록 1.10·1.11이 이 때문에 막힘. 고칠 방향: 연결 상태 옆에 항상 보이게(UX-SIMPLE-01). 실행본 새로 묶어야 확인 가능(WIN-BUILD-Q)
- [ ] COPY-DELETE: TD 복사본(`/cw_versions/v_*`)을 앱에서 직접 지우는 기능(사용자 2026-11-06 20:38, real-app 1.9 뒤). 지금은 실행 취소로만 지워짐. 지울 때도 우리 `/cw_versions` 안만, 실행 취소/다시 가능하게
- [ ] TIMELINE-UP: TD 구조 화면 아래 시간 막대 업그레이드(사용자 2026-11-06 20:38): 확대·축소, 특정 지점을 집어 지정, 시간 단위로 편집. 제약: 결과 화면에는 시간 UI를 두지 않음(승인된 결과 화면 원칙 유지) — 구조 화면 쪽 도구로. 편집이 "기록된 순간"을 바꾸는 것인지 "새 분기"인지는 설계 때 원본·되돌리기 기준으로 사용자에게 묻기
- [ ] TD-PAUSED-SYNC: TD 타임라인을 멈춰도 앱과 값·구조·그림이 이어지게(사용자 2026-11-06 20:25, real-app 1.7 중 발견: 멈춘 채 TD에서 값을 바꾸면 TD를 다시 재생해야 앱에 반영됨). 원인(코드): 송신이 Execute DAT 프레임 콜백(onFrameEnd)에서만 돌아 멈추면 안 불림 → 송신을 프레임과 분리하는 설계 필요(Timer·run() 지연 호출 등, 실제 TD에서 확인할 것)
- [ ] UNDO-TD-HAND-Q: 앱 실행 취소가 TD에서 손으로 한 조작까지 되돌리게(사용자 2026-11-06 20:21, `DECISIONS_CURRENT.md`) — TD에서 사람이 바꾼 값을 앱이 기억하는 것부터 설계
- [ ] 디자인 E3 후속: 링 노브·고정폭 값 행·사건 타임라인 컴포넌트 · E5 Windows 실제 화면
- [ ] 미리보기를 내 결과 화면 위에서 보기 · 실제 음성 입력 · 기록 설정
- [ ] 외부 작품 구조 불러오기(Max 패치 텍스트, TD 내 스크립트 내보내기) — 구상(D2) 먼저
- [ ] T06 성능 목표 · T07 Curve/모듈레이션 · T08 양방향 관계 세부 · T12 전체 키보드 검증
- [ ] 임의 프로젝트 연동, AI 구조/코드 제안 확대 — 핵심 설계 미확정 항목은 제안과 승인을 분리
- [ ] Claude/Issue 파이프라인의 자격증명·egress 통합, GitHub 라벨 취소, 폴링/서비스 — 별도 결정·승인

## 지금 범위 밖 (승인 없이 하지 않음)
- 실시간 프로덕션 DSP/3D/GPU 엔진 · Laya/Jev/SAM/RAVE 실제 모델(Laya 채택은 **미승인**) · 전문 Max/TD/Blender 원본 프로젝트 완전 호환 · 거대한 자동 다중 AI 워크플로·예술성 평가기

## 구조 화면 연결선 (사용자 2026-11-06, 실제 프로그램 3.5 확인 중)
- **EDGE-CLICK-DELETE — 구현, real-app 미확인:** 선을 굵게(3px, 눌리는 범위 32px), 눌러서 고르면 주황색, Backspace/Delete로 끊기(`edge.disconnect`, 실행 취소 가능). 고른 노드는 같이 지워지지 않음. 시험: e2e(진짜 마우스 클릭) 1건.
- **EDGE-VCV — 첫 조각 구현(2026-11-07, e2e 3가지: 빈 곳에 놓으면 빠짐·다른 입력에 옮김·종류 다른 입력도 옮김+이유 표시, 모두 실행 취소 한 번; 차용 기록 BORROWING_LEDGER 4b; **real-app 확인 2026-11-07 01:04**: 선 끝을 빈 곳에 끌어 놓으니 빠지고 Ctrl+Z로 돌아옴). 남은 것: Ctrl+끌기 복제·포트 밝히기·선 색.** 원래 기록: "VCV Rack에서 선 연결하는 방식을 훔쳐오자." 조사·차용 철학(CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY)에 따라 원리를 이해한 뒤 우리 명령 모델(`edge.connect`/`edge.disconnect`, 실행 취소)에 맞게 옮긴다. 후보 원리(VCV 조작, 확인 필요): 출력 잭에서 끌어 새 선 / 이미 선이 꽂힌 입력 잭을 끌면 그 선 끝을 집어 옮김 / 빈 곳에 놓으면 끊김 / 한 출력에 선 여러 개 / 선 색·굵기로 구분. 구현 전 VCV 동작을 조사해 비교표 + 권장안 하나를 사용자에게 보인다.

## Blender 그림 (사용자 2026-11-06 21:34, 실제 Blender에서 그림이 뜬 뒤 첫 느낌)
- **BLENDER-PIC-QUALITY — 요구, 고침 없음:** 화질이 낮고(지금 가로 약 480px) 프레임이 낮다(최대 초당 15장). 올리면 Blender CPU·전송량이 늘어(체크리스트 2.10) 크기·초당 장수를 고를 수 있어야 하는지, 압축 없는 RGBA 대신 다른 전송을 쓸지 설계가 먼저. 실제 숫자(Blender에서 실제 몇 장/초가 나오는지) 측정 후 권장안 하나를 보인다.
- **BLENDER-PIC-INTERACT — 요구, 고침 없음:** 결과 화면의 Blender 그림을 직접 만지는 상호작용(원문 "화면 그 결과물과 내 직접 상호작용"; "사고 적용"은 음성 오인식, 뜻은 "상호작용"(사용자 확인 2026-11-06 21:35)).

## Blender 구조에서 만질 수 있는 것 (사용자 2026-11-06 21:37, 2.3 확인 중)
- **현재 범위(승인된 TD-WRITE를 Blender에 옮긴 것):** 앱이 고칠 수 있는 건 물체의 숫자/참거짓 **사용자 속성**과 **모디파이어** 속성뿐. 위치·회전·크기(구조 화면엔 보이지만)는 못 고친다. 기본 장면의 큐브·라이트·카메라엔 사용자 속성도 모디파이어도 없어서 앱에서 고칠 게 없다. `CW_Probe`의 `cw_amount`는 숫자 속성이지만 그 자체로는 눈에 보이는 일이 없다(스케일을 바꾸는 건 앱 "Blender 잇기" 경로).
- **BLENDER-EDIT-TRANSFORM — 구현(2026-11-07, 사용자 전체 승인 아래, fake-sdk 시험; real-app 확인 전):** 물체 위치·회전(라디안)·크기를 축마다 숫자로, 바꾸기 전 값 확인·실행 취소·드라이버면 잠금. **real-app 확인 2026-11-07 01:03**: Cube Location Z 0→1.5(Blender가 적용) → 실행 취소 → 0. 원래 기록: 위치·회전·크기 같은 기본 값도 앱에서 고치기. 원본 보호·실행 취소·"Blender에서 바뀌었음" 확인(Q-01)을 똑같이 적용해야 함.
- **BLENDER-PROBE-VISIBLE — 고침(2026-11-07): 이름표가 "cw_amount → CW_Probe size 0.5 + 2 × value".** 원래 기록: `cw_amount`를 앱에서 바꾸면 무엇이 바뀌는지 보이게(설명 또는 실제로 눈에 보이는 연결).

## TD + Blender가 함께 나올 때 (사용자 2026-11-06 21:52, 2.5 시작 전)
- **BLENDER-TD-ONE-WORK — 요구, 고침 없음(설계 필요):** 두 그림이 서로 겹쳐 보이는 건 원하는 것이 아니다. TD와 Blender가 **하나의 작품으로 이어져 하나로 나와야** 한다. 지금 결과 화면은 두 실제 그림을 앱에서 위아래로 겹치는 방식(앞에 둘 화면 고르기·섞기)이고, 진짜로 합치는 길은 COMBINE-01(Blender 화면 → TD 안 `from_blender` → `combine`)인데 이건 체크리스트 2.7에서 확인 전. 사용자 의도와 현재 구현의 차이를 정리해 권장안 하나로 다시 제안한다(미승인 설계를 임의 확정하지 않음).
- **PICTURE-BADGE-WRONG — 버그, 고침(2026-11-07, e2e + real-app 확인: 제목 줄 "TouchDesigner 실제 화면(Blender 화면이 TD 안에서 합쳐짐)"):** 제목 줄이 "TouchDesigner 실제 화면(Blender 화면이 TD 안에서 합쳐짐)"이라고 말함(TD 구조에 from_blender·Blender 그림 옴·TD로 보내기 켜짐일 때). 원래 기록: 두 그림이 같이 나오는데 맨 위 제목 줄에는 "TouchDesigner 실제 화면"만 표시됨(Blender가 같이 나오는 걸 말해 주지 않음). 거짓 표시 → 트랙 A.

## 최우선: 손 안 대고 연결 (사용자 2026-11-06 22:14, Blender가 겨우 붙은 뒤)
- **ZERO-TOUCH-CONNECT — 최우선 요구, 설계 필요:** 사용자 원문: "다음에 업데이트 할 때 제대로 해가지고 무조건 내가 아무것도 안 해도 그냥 TD랑 Blender랑 바로 연결되게 해놔라. 진짜 존나 답답하니까." 오늘 실제 확인에서 막힌 곳: TD는 Textport에 설치 줄을 붙여 넣어야 하고(경로·들여쓰기 실수), Blender는 Scripting 탭에서 스크립트를 열고 Run Script를 눌러야 하며(눌렀는데 안 돈 경우 있었음), 둘 다 앱보다 먼저/나중에 켜는 순서·재시작에 약했다. 목표: 설치 한 번(또는 0번) 뒤에는 앱·TD·Blender를 아무 순서로 켜도 알아서 붙고, 껐다 켜도 다시 붙으며, 안 붙으면 앱이 이유를 말한다(상태 표시).
  - 짐작 후보(설계 때 비교, 권장안 하나로 제안): TD = 설치 스크립트를 `.tox`/Startup으로 한 번 깔아 프로젝트를 열 때 자동 실행 · Blender = 앱이 `scripts/startup`에 애드온을 한 번 설치해 Blender가 켜질 때 자동 시작 · 앱 쪽 "연결 상태·이유" 한 곳(UX-SIMPLE-01).
  - 철학 정합: 설치·연결 편의(편의)지만 직접 편집 자유·원본 보호는 그대로. 원본 TD 프로젝트·Blender 파일에 손대지 않는 방식(전용 시작 파일/애드온)을 우선. 새 설치·권한이 걸리면 사용자 승인 대상.

## 잇기가 받을 곳 없을 때의 표시 (사용자 2026-11-06 22:27, 2.6)
- **ROUTE-TARGET-MISSING — 버그(거짓 표시), 고침(2026-11-07, e2e; real-app 확인 전):** 최신 Blender 구조에 받는 값이 없으면 "Blender 장면에 이 값이 없어요 · 잇기는 그대로 둠". 원래 기록: Blender 장면에 잇기의 받는 값(예: `/Cube/Subdivision.levels`)이 없어졌는데도 잇기 줄이 "보내는 중(적용 확인 전)"이라고 말한다. 최신 Blender 구조에 그 경로·값이 없으면 "Blender에 그 값이 없어요(장면이 바뀌었나요?)"로 말해야 한다. 앱은 잇기를 지우지 않고 그대로 두며(장면을 다시 열면 되살아남), 표시만 정직하게. 트랙 A.

## 패널이 크기를 못 채움 (사용자 2026-11-06 22:31, 2.7 확인 중)
- **PANEL-FILL — UI 버그, 고침 없음:** "외부 연결" 패널을 가장 크게 키워도 안쪽 스크롤 영역의 높이가 **고정**이라 패널 칸을 다 채우지 않는다(스크롤바가 패널의 절반쯤까지만, 나머지는 빈 공간). 그래서 아래쪽 내용(TouchDesigner 잇기·화면 품질·"Blender 화면을 TD 안으로 보내기 · 결합")이 빈 공간이 있는데도 스크롤해야만 보여 **기능이 숨은 것처럼** 보였다. 패널 크기를 따라 안쪽이 늘어나야 한다. 다른 패널(결과·구조·라이브러리 등)에도 같은 고정 높이가 있는지 함께 점검(`docs/working/UX_V0_SPEC.md` 패널 규칙). 시각 디자인 개선 트랙(#47)과 별개로 **동작 버그**로 먼저 고친다.

- **ZERO-TOUCH-CONNECT, TD 쪽 조사 결과(2026-11-06 23:50):** Blender는 사용자 startup 폴더에 파일을 두면 켤 때마다 실행돼 자동 연결 완료(real-app 확인됨). TD는 같은 "전역 시작 폴더"를 문서에서 확인하지 못했다. 확인된 것: Execute DAT의 `onStart`는 **그 프로젝트 안에서** TD가 시작할 때 실행(docs.derivative.ca/Execute_DAT) · TD는 `.toe` 경로를 인자로 받아 실행할 수 있음(포럼) · `project.save`/`COMP.save`로 프로젝트·컴포넌트를 파일로 저장할 수 있음. 확인 못 한 것: 환경설정의 "시작 프로젝트" 항목(문서 페이지를 못 불러옴), 전역 시작 스크립트.
  - **1단계(구현함, 미확인):** 설치 스크립트가 끝에 `Documents\Creative-Workstation\cw_probe.tox`를 저장 → 어느 프로젝트든 이 파일을 끌어다 놓으면 `/cw_probe`가 생기고 송신은 알아서 앱에 붙음. 사용자가 한 번 `CW_Start.toe`로 저장해 두면 그 파일을 열기만 해도 됨.
  - **2단계(승인 필요, 아직 안 함):** 앱이 TD를 `CW_Start.toe`로 직접 실행(앱 시작 때 자동 또는 단추). 사용자 컴퓨터에서 다른 프로그램을 띄우는 일이라 별도 승인 대상.

- **ZERO-TOUCH-CONNECT, 실제 확인(2026-11-06 23:58, 컴퓨터 직접 조작, real-app):** Blender를 저장 없이 끄고 새로 켰더니 아무것도 안 했는데 앱 결과 화면에 Blender 그림(큐브)이 자동으로 들어옴. TD 창을 Blender 위로 최대화해 가린 뒤에도 앱에 Blender 그림이 계속 들어옴(타이머 그리기 동작). 못 본 것: 앱을 껐다 켜는 경우, 오래 가려진 뒤의 끊김, TD 자동 연결(조사만 됨, 구현 전).

- **ZERO-TOUCH-CONNECT, TD 쪽 구현(2026-11-07 00:45, Claude, 사용자 전체 승인 아래):** `integrations/touchdesigner_autostart.py` — 새 TD 프로젝트에서 한 번 실행하면 /cw_probe를 만들고 그 프로젝트를 `Documents/Creative-Workstation/CW_Start.toe`(실제는 TD가 붙인 번호로 `CW_Start.1.toe`)로 저장한 뒤 TD 환경설정 `general.startupfilemode=2`(Custom File) · `general.startupfilename`을 그 파일로 바꾼다. **real-app 확인:** 그 뒤 TD를 새로 켜니 /cw_probe가 있는 채로 시작(이름은 늘 보던 Desktop/NewProject.N.toe — TD가 시작 파일을 틀로만 써서 덮이지 않음), 앱 결과 화면에 TD 그림(Blender 합성 포함). 사용자 PC에 이미 설치함. 되돌리기: Textport `ui.preferences['general.startupfilemode'] = 0; ui.preferences.save()`. 한계: 자기 .toe를 열 때는 그 안에 /cw_probe가 없으면 안 붙음(cw_probe.tox 끌어다 놓기). 확인함(00:52): 앱에서 바꾼 값이 새로 켠(시작 파일) TD에 들어가고 실행 취소로 돌아옴 → 새 TD가 붙은 것.
- **새로 찾은 운영 주의(Claude 컴퓨터 조작):** `computer_open_application("Blender"/"Touchdesigner")`는 이미 켜진 창을 앞으로 가져오지 않고 **새로 하나 더 켠다** → 작업 표시줄 미리보기로 고를 것. Blender·TD가 여러 개 켜지면 포트를 옛 것이 쥐어 혼란(Blender는 이제 넘겨받기로 해결).
