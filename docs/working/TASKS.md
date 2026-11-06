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
- [ ] STREAM-PICKER-REACH: TD로 보낼 것 고르기(실제 소리 변조 지수 등)가 "꽂힌 것" 패널 안에만 있어서, 3D 물체에 움직임을 꽂기 전에는 보이지 않음 — 실제 TD 그림이 앞에 있으면 MOCK 장면(꽂을 3D 물체)이 숨어 사실상 도달 불가(real-app 1.10에서 발견, 2026-11-06 20:40). 목록 1.10·1.11이 이 때문에 막힘. 고칠 방향: 연결 상태 옆에 항상 보이게(UX-SIMPLE-01). 실행본 새로 묶어야 확인 가능(WIN-BUILD-Q)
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
- **EDGE-VCV — 설계 요청(사용자 2026-11-06 21:17 답), 아직 구현 안 함:** "VCV Rack에서 선 연결하는 방식을 훔쳐오자." 조사·차용 철학(CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY)에 따라 원리를 이해한 뒤 우리 명령 모델(`edge.connect`/`edge.disconnect`, 실행 취소)에 맞게 옮긴다. 후보 원리(VCV 조작, 확인 필요): 출력 잭에서 끌어 새 선 / 이미 선이 꽂힌 입력 잭을 끌면 그 선 끝을 집어 옮김 / 빈 곳에 놓으면 끊김 / 한 출력에 선 여러 개 / 선 색·굵기로 구분. 구현 전 VCV 동작을 조사해 비교표 + 권장안 하나를 사용자에게 보인다.

## Blender 그림 (사용자 2026-11-06 21:34, 실제 Blender에서 그림이 뜬 뒤 첫 느낌)
- **BLENDER-PIC-QUALITY — 요구, 고침 없음:** 화질이 낮고(지금 가로 약 480px) 프레임이 낮다(최대 초당 15장). 올리면 Blender CPU·전송량이 늘어(체크리스트 2.10) 크기·초당 장수를 고를 수 있어야 하는지, 압축 없는 RGBA 대신 다른 전송을 쓸지 설계가 먼저. 실제 숫자(Blender에서 실제 몇 장/초가 나오는지) 측정 후 권장안 하나를 보인다.
- **BLENDER-PIC-INTERACT — 요구, 고침 없음:** 결과 화면의 Blender 그림을 직접 만지는 상호작용(원문 "화면 그 결과물과 내 직접 상호작용"; "사고 적용" 부분은 뜻 확인 필요).
