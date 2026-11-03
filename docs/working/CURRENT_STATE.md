# CURRENT STATE — 반드시 유지하는 단일 상태 파일

## 최신 — 2026-11-04 A안 A2: 외부 조각 뜯기 → 라이브러리 (LIB-EXT 승인) (Claude, `claude/loop-b`)
- TD·Blender 구조 화면에서 단계를 고르고, 그 단계를 만드는 위쪽 단계 중 함께 넣을 것을 체크(기본은 이 단계만) → "라이브러리로 뜯기". 우리 형식(단계 종류·바뀐 값·식·안쪽 연결 + 바깥과 이어지던 자리 = 소켓)으로 저장, TD는 그 단계의 실제 그림도 함께(data URL, 실행본은 blob 주소 재읽기가 막혀 원본 바이트로 만듦). 라이브러리 서랍의 "외부 조각 · 실제 구조" 구역: 검색·폴더·이름·태그·지우기/되돌리기, 다시 켜도 남음. 꽂기는 A4.
- 저장 형식: `LibraryState.externals`(옛 저장본은 빈 목록으로 읽음, 손상 항목 버림). 기존 라이브러리 함수가 다른 필드를 버리던 구조를 `...state`로 고침.
- 검증: 단위 394(+5) · e2e 39(+1) · 린트 새 경고 0 · 스크린샷.

## 최신 — 2026-11-04 트랙 E 디자인 시작: E1 취향 인터뷰 + E2·E3 디자인 시스템 v1 적용 (Claude, `claude/loop-b`)
- E1(사용자 답): 기본 어두운 스튜디오 + 미니멀, 세부 편집·처리는 실험실/해커 / 결과 탭은 평소 결과만, 구조 탭은 전부 펼침 / 매체마다 다른 색 / 특정 프로그램 모방 X·장점만, GitHub 레퍼런스 22장(`codex/ui-detail-references-2026-11-03`) 반드시 반영.
- 레퍼런스 22장을 직접 보고 장점 정리 → `DESIGN_SYSTEM_V1.md`(원칙·토큰·매체 색). 앱 적용: 새 토큰(`index.css`, 옛 변수 이름은 새 값으로), `design.css`(버튼·입력·패널 이름표, 결과 화면 미니멀: MOCK 표시 한 줄로·평소 흐리게·도구 흐리게, 구조 화면 해커: 고정폭·점 격자·노드 왼쪽 매체 색 줄·포트 매체 색, 외부 구조 카드 출처별 매체 색). 옛 "MOCK 호박색" 일반 강조 → 흰색 계열(호박색은 빛 매체). 그래프 확대 단추 아이콘이 안 보이던 것 고침.
- 검증: 단위 389 · e2e 38 · 린트 새 경고 0 · 시작/결과/구조/나란히 스크린샷 확인.
- 다음: E4 시안 비교(결과 화면 도구 숨김 방식·노브·사건 타임라인 2~3안), E5 Windows 확인.

## 최신 — 2026-11-04 TD 화면 품질 선택 (Claude, `claude/loop-b`, 자율 진행)
- 실제 TD에서 매 프레임 JPEG 비용을 잴 수 없어, 느려질 때 코드를 고치지 않고 앱에서 낮음/보통/높음을 고르게 함(우리 송신기·우리 `out_small`만). 기억·재연결 시 재전송. 데스크톱 21(+1) · e2e 38(+1) · 가짜 TD ↔ 실제 Node(낮음 → 초당 14장).

## 최신 — 2026-11-04 결과 화면 단계 띠(VISUAL01_A_DESIGN A1, 쓰기 없음) (Claude, `claude/loop-b`, 자율 진행)
- TD 그림이 앞에 있고 구조를 받았으면 결과 화면 오른쪽 아래에 체인의 TOP 단계 띠(실제 단계 그림, TD 배치 순서). 누르면 그 단계를 결과 화면에 크게(우리 `/cw_probe` 안만), 원래 결과를 누르면 돌아감. 픽셀 위 클릭으로 OP를 맞히지는 않음(정확히 알 수 없음). A안 중 승인이 필요 없는 첫 단계만 구현 — A안 자체 채택은 여전히 사용자 확인 대기.
- 검증: e2e(띠 순서·누르기·상태 문구·돌아가기) · 단위 389 · e2e 37 · 린트 새 경고 0 · 스크린샷.

## 최신 — 2026-11-04 결과 화면 → 실제 구조 바로 가기 (Claude, `claude/loop-b`, 자율 진행)
- TD·Blender 실제 그림이 앞에 보이고 그 구조를 받았으면 결과 화면에 "이 화면을 만드는 실제 구조 보기" 단추 → 구조 화면의 해당 출처 탭이 바로 열린다(읽기 전용). e2e 37(+1).

## 최신 — 2026-11-04 Blender 실제 생성 구조(읽기 전용) (Claude, `claude/loop-b`, 자율 진행)
- TD와 같은 모양으로 Blender 장면 구조(물체·부모·모디파이어 순서·드라이버 식/참조)를 7422 연결로 받아 "Blender 구조 · 읽기 전용" 탭에 표시. 구조 보관소를 출처별(`structureStores.td/blender`)로 나눔, 구조 보기 화면도 출처별. 단계 그림·단계 보기는 TD만.
- 검증: 단위 389 · e2e 36(+1) · 데스크톱 20 · 가짜 bpy ↔ 실제 Node 서버(검증 통과) · 스크린샷(장면 노드를 가장 긴 모디파이어 줄 바로 오른쪽에 둬 읽을 수 있게 고침).
- 실제 Blender 미확인.

## 최신 — 2026-11-04 아침: TD 설치 스크립트 결함 수정(실제 TD에서 중간에 멈췄을 것) (Claude, `claude/loop-b`)
- **발견**: Execute DAT·CHOP Execute DAT에는 `callbacks` 매개변수가 없다(코드는 DAT 자신의 글, Derivative 문서 확인). 2026-11-03 밤 양방향 잇기부터 넣은 `sender.par.callbacks = …`/`picture.par.callbacks = …`는 실제 TD에서 AttributeError로 **설치 스크립트를 그 줄에서 멈추게 했을 것**(그 뒤 TD→앱 잇기·실제 화면·구조가 전부 안 만들어짐). 가짜 TD가 아무 매개변수 이름이나 받아 줘서 놓쳤다.
- **수정**: 코드를 각 DAT의 `text`로 직접 넣고 별도 text DAT 2개 제거. CHOP Execute 콜백 이름도 TD 템플릿대로(`whileOn`/`whileOff`).
- **재발 방지**: 문서로 확인한 매개변수 이름만 있는 **엄격한 가짜 TD**로 설치 스크립트 전체 실행 — 옛 스크립트는 정확히 그 줄에서 실패, 새 스크립트는 건너뛴 것 없이 끝까지 실행. 스크립트가 쓰는 모든 매개변수 이름(Select `top`, Noise `period/mono/tz`, Transform `rotate/extend`, 공통 `outputresolution/resolutionw/h`, Audio Oscillator `frequency/amp`, Audio Device Out `active`, CHOP Execute `chop/valuechange`, Execute `frameend/active`)을 문서와 대조.
- 실제 TD에서는 여전히 미확인.

## 최신 — 2026-11-04 TD 체인의 한 단계를 결과 화면에서 크게 보기 (Claude, `claude/loop-b`, 자율 진행)
- "결과 → 실제 생성 단계"를 실제 엔진에서: TD 구조에서 TOP을 골라 "결과 화면에서 이 단계 보기"/"원래 결과로". 앱→TD 명령 `CWC1`을 같은 연결로 보내고, TD는 자기 스냅숏에 있는 경로일 때만 우리 `/cw_probe/view_src`를 바꾼다(사용자 네트워크 불변 → TD-WRITE 승인 대상 아님으로 판단). 상태 줄에 "○○ 단계 보는 중", 카드의 "앱 화면" 표시가 옮겨 감, TD 재연결 시 다시 보냄, 사라진 단계면 원래 결과로.
- 검증: e2e(보기·CHOP엔 단추 없음·돌아가기) · 데스크톱 20(+1: 우리 쪽 검증, 연결된 TD에만 전송) · 실제 Node ↔ 가짜 TD 왕복(스냅숏 밖 경로 무시). 단위 389. 실제 TD 미확인.

## 최신 — 2026-11-04 VISUAL-01: Blender의 실제 화면도 결과 화면에 (Claude, `claude/loop-b`, 자율 진행)
- 사용자 목표 "TD·Blender 같은 외부 프로그램을 결합해 만든 최종 결과물을 화면에". TD에 이어 Blender 3D 뷰의 실제 그림을 TCP 7422로(압축 없는 RGBA, 초당 ≤15, 파일 안 씀). 앱은 TD·Blender 중 오는 것을 MOCK 대신 보여 주고, 둘 다 오면 앞에 둘 화면을 고른다.
- 코드: `desktop/connections.cjs`(그림 서버 공통 `makePictureServer`, `CWR1`), `main.cjs`(공통 `latestOnly` 전달기), `preload.cjs`, `app/src/app/external-picture.tsx`(TD·Blender 공통 층, 옛 `td-picture.tsx` 대체), `picture-names.ts`, `App.tsx`, `integrations/blender_bridge.py`(`PictureSender`).
- 검증: 단위 389 · e2e 35(+1) · 데스크톱 19(+2) · 가짜 bpy/gpu ↔ 실제 Node 서버 · 린트 새 경고 0 · 스크린샷(위아래 바로 섬, 두 상태 줄, 고르기 단추).
- 안 된 것: 실제 Blender 미확인(버퍼 변환·draw_view3d ASSUMPTION). "결합"은 지금 앞에 둘 것 고르기까지 — 실제 합성(겹치기·섞기)은 아직.

## 최신 — 2026-11-04 외부 연결 4단계: Max와 양방향 + 잇기 공통 로직 결함 3개 수정 (Claude, `claude/loop-b`, 자율 진행)
- Max: 패치에 `from_max` 숫자 상자 추가, `max_receiver.js`가 그 값을 `127.0.0.1:7413`으로 전송, 앱 "Max 잇기 시작/멈추기". 데스크톱은 TD·Max 수신을 공통 `makeOscLink`로 정리. 실제 Max 미확인(가짜 `max-api`로 실제 스크립트 ↔ 실제 수신기 왕복 확인).
- **발견·수정한 결함(TD·Blender·Max 잇기 모두 해당)**: (1) 상관없는 다시 그리기(노드 클릭 등)마다 같은 값을 다시 보냄 → 받은 값을 상대에게 되돌려 보내는 메아리 발생, (2) 빠르게 끌 때 마지막 값이 초당 제한에 걸려 버려짐 → 상대가 옛 값에 머묾, (3) 지금 값과 같은 값을 받으면 "한 번 건너뛰기"가 남아 다음 진짜 변경을 삼킴. "실제로 바뀐 값만 보내기 + 받은 값은 이미 맞춰진 값으로 기억 + 제한에 걸리면 잠시 뒤 최신 값 전송"으로 수정. 시험 4개(`use-external-link.test.tsx`)가 옛 코드에서 3개 실패·새 코드에서 모두 통과함을 확인.
- 검증: 단위 389(+4) · e2e 34(+1) · 데스크톱 17(+1) · 린트 새 경고 0.

## 최신 — 2026-11-04 VISUAL-01-Q 준비: TouchDesigner 실제 생성 구조 읽기(읽기 전용) (Claude, `claude/loop-b`, 자율 진행)
- 왜: MOCK을 지우려면 지금 MOCK 장면 위에서 되는 고르기·뜯기·꽂기를 외부 결과 위로 옮겨야 하고, 권고안 A는 "외부 프로그램의 실제 구조를 대상으로". 그 첫 조각으로, 되돌리기 쉬운 **읽기만** 먼저 구현(쓰기는 승인 대기).
- 구현(IMPLEMENTED/TESTED, 클라우드): TD `send_picture`가 1초마다(바뀌었을 때만) `out_picture` 위쪽 구조(연결 + 식 안 `op()` 참조 + 바뀐 매개변수) 스냅숏을 같은 TCP 연결로 전송 → 데스크톱 엄격 검증 → 구조 자리 "TouchDesigner 구조 · 읽기 전용" 탭(React Flow, 앱 화면 OP 초록 표시, 참조는 움직이는 점선, OP 고르면 매개변수·식 + 그 OP를 만드는 구조 강조).
- 코드: `desktop/connections.cjs`(`validateTdStructure`, `FrameParser` CWS1), `main.cjs`/`preload.cjs`(`cw:td-structure`), `app/src/loop/td-structure.ts`(+시험 4), `app/src/app/td-structure-view.tsx`, `td-picture.tsx`, `App.tsx`, `integrations/touchdesigner_setup.py`(`_snapshot`).
- 검증: 단위 385(+4) · e2e 33(+1) · 데스크톱 15(+1, 11가지 어긋난 모양 거부) · 가짜 TD 객체 모델 ↔ 실제 Node 서버 TCP 왕복. 스크린샷 확인.
- 추가(A1): 체인의 각 TOP이 지금 그리는 160×90 그림을 OP 카드에 표시(우리 `/cw_probe` 안 Select TOP으로만 읽음, 초당 최대 8장). 가짜 TD ↔ 실제 Node 서버로 경로-그림 짝 확인. 데스크톱 16(+1).
- 안 된 것: 실제 TD 미확인(객체 API 이름). 앱→TD 쓰기 없음(승인 대기).

## 최신 — 2026-11-04 VISUAL-01 1단계: TouchDesigner 실제 화면 → 앱 결과 화면 (Claude, `claude/loop-b`, 사용자 취침 중 자율 진행)
- 사용자 결정(2026-11-03 23:47): MOCK 비주얼은 원래 목표가 아님 → 외부 프로그램이 실제로 만든 결과를 띄운다. 순서는 "TD 영상 통로 먼저 → 그걸로 MOCK 교체". `DECISIONS_CURRENT.md` VISUAL-01.
- 구현(IMPLEMENTED/TESTED, 클라우드): TD `out_picture`(Null TOP)에 들어간 그림을 640×360 JPEG로 매 프레임(≤30장/초) TCP 127.0.0.1:7421 → 데스크톱이 검증·최신 장만 전달 → 결과 화면이 MOCK 대신 TD 그림을 보여 줌(머리 표시·상태 표시 변경, MOCK 위 고르기 막고 이유 표시, 끊기면 1.5초 뒤 임시 MOCK으로 복귀). 설치 스크립트가 실제 TD 그림(`look`→`turn`→`out_picture`, 우리 amount/spin을 따름)과 실제 TD 소리(`tone`→`speaker`, 처음엔 꺼짐)를 만든다.
- 코드: `desktop/connections.cjs`(`FrameParser`, `startTdPicture`/`stopTdPicture`), `main.cjs`(최신 장만 ≤30/초 전달, `cw:td-picture-*`, `cw:td-frame`), `preload.cjs`, `app/src/loop/picture-monitor.ts`(+시험 4), `app/src/app/td-picture.tsx`, `result-stage.tsx`(`external`), `App.tsx`, `integrations/touchdesigner_setup.py`.
- 검증: 타입·린트·단위 381(+4)·build·e2e 32(+1) · 데스크톱 14(+2) · 설치 스크립트의 송신 코드를 실제 Python으로 돌려 실제 Node 서버와 TCP 왕복(재시도·초당 30장·앱 재시작 재연결·145장 온전). 스크린샷 확인(빨간 시험 프레임이 비율 유지로 MOCK을 덮음).
- ASSUMPTION: 독립 실행 프로그램은 켜질 때 TD 화면 받기를 자동 시작(루프백만). TD 매개변수 이름·`saveByteArray` 비용은 실제 TD 미확인.
- **안 된 것**: 실제 TouchDesigner에서 실행 안 해 봄. MOCK 코드 자체 삭제는 아직(VISUAL-01-Q 답 필요: MOCK 장면 위에서 되는 고르기·뜯기·꽂기·여기서부터 다시를 외부 결과 위에서 어떻게 할지). Windows 재패키징 안 함.

## 최신 — 2026-11-03 외부 연결 3단계: Blender와 양방향으로 잇기 (Claude, `claude/loop-b`)
- TD 다음 순서(Issue #40 기록: TD → Blender → Max). 사용자 "가장 좋은 방법으로" 위임 범위.
- 구현(IMPLEMENTED/TESTED, 클라우드): "외부 연결" 패널 **Blender 잇기 시작/멈추기**. 우리 → Blender는 기존 `set` 요청(응답으로 수신 확인), Blender → 우리는 브리지가 매 틱 `CW_Probe`의 크기·`cw_amount` 직접 편집을 감지해 `127.0.0.1:7412`로 `{"value"}` 전송. 앱이 보낸 값은 브리지가 기억해 되돌려 보내지 않음. 앱 쪽은 TD와 공통 훅 `use-external-link.ts`로 정리(고리 방지·초당 20회·토글 생애주기 한 곳). 버튼 이름에 대상 이름을 붙여 두 토글을 구분.
- 검증: 타입·린트·단위 377·build·e2e 31(+1 Blender: 없으면 비활성, 켜면 현재값 set, 바꾸면 set·확인 문구, 받으면 적용·메아리 없음, Undo로 되돌림) · 데스크톱 12(+2: 7412 실제 UDP, 모양이 다른 JSON 거부) · 가짜 `bpy` 브리지 단독 시험 · 실제 Node 어댑터 ↔ 실제 브리지 왕복. 스크린샷 확인.
- 안 된 것: 실제 Blender 안에서 실행 안 해봄. Windows 재패키징 안 함.

## 최신 — 2026-11-03 외부 연결 앞당김 2단계: TouchDesigner와 양방향으로 잇기 (Claude, `claude/loop-b`)
- 사용자 지시: "터디를 좀더 제대로 연결해가지고 우리 프로그램에서 터디를 조작할 수 있게. 우리가 프로그램에서 조작을 하면은 터디 안에 있는 값이 바뀌고 터디 안에 있는 값이 바뀌면은 우리 프로그램 안에 있는 저 비주얼이 변하게." 1단계(우리→TD 모션 내보내기, 위 항목)에 이어 **양방향**으로 확장.
- 구현(IMPLEMENTED/TESTED, 클라우드): "외부 연결" 패널의 **잇기 시작/잇기 멈추기**. 켜면 Mapper Amount가 바뀔 때마다 `/cw/amount` float를 초당 최대 20번으로 눌러서 `127.0.0.1:7401`로 보내고, 동시에 `127.0.0.1:7411`에서 받는 `/cw/amount` float를 Mapper Amount에 바로 적용(결과 화면 입자 속도 반영, Undo 목록엔 '시스템' 변경으로 구분 기록). 받은 값을 적용한 바로 다음 한 번은 다시 내보내지 않아 고리를 막는다(TD 쪽도 받는 자리 `amount`와 보내는 자리 `from_td`를 분리해 둬 이중으로 방지).
- 코드: `app/src/loop/td-link.ts`(순수 고리 방지+초당 제한 클래스 `TdLinkState`, 단위시험 4개), `app/src/app/external-panel.tsx`(잇기 토글·양방향 UI), `app/src/app/editing.ts`(`systemTransaction` — 외부 기원 변경을 'system'으로 구분), `desktop/connections.cjs`(`startTdLink`/`stopTdLink`: 포트 7411 UDP 수신, OSC 디코드·주소·발신지·범위 검증, 실제 바인드 완료까지 기다리는 Promise), `main.cjs`/`preload.cjs`(IPC `cw:td-link-start/stop`, 값 수신 시 `cw:td-value` 푸시, 기존 창·프레임 검사 그대로, 종료 시 자동 닫음), `integrations/touchdesigner_setup.py`(`from_td` CHOP + `send_from_td`(Chop Execute DAT)로 `/cw/amount`를 7411로 전송).
- 검증: 타입 · 린트(새 경고 0) · 단위 377(+4, `td-link.test.ts`: 고리 방지 1회만 건너뜀·초당 20회 제한·여러 번 받아도 1회만 건너뜀·reset) · build · 브라우저 e2e 30(+1, 가짜 연결 다리로 "연결 다리 없으면 비활성 → 켜면 바로 한 번 나감 → 우리 값 바뀌면 나감 → 받으면 적용되지만 안 돌려보냄 → 끄면 안 나가고 안 받음" 전체 확인) · 데스크톱 10(+2, **실제 UDP 127.0.0.1:7411에서 바이트 수신, 잘못된 주소/발신지/범위 거부, 멈추면 실제 포트 닫힘 확인**) · TD 쪽 OSC 인코더·값 걸러내기 로직은 독립 Python AST 검증으로 Node.js 구현과 바이트 단위 일치 확인.
- 고친 결함: `startTdLink`가 OS 바인드 완료 전에 "듣는 중"이라고 응답해, 켜자마자 온 값이 조용히 버려지던 경쟁 상태(단위 시험이 발견) → 실제 바인드 콜백 안에서만 응답하도록 수정(기존 `blenderRequest`와 같은 패턴).
- **안 된 것(정직)**: `send_from_td`(Chop Execute DAT)의 "Value Change" 콜백이 실제 TouchDesigner에서 `from_td.value0`를 드래그했을 때 정말 `onValueChange`를 부르는지는 **확인 못 함**(ASSUMPTION — 이 작업 공간에 TD가 없어 TD 고유 API까지는 검증 불가). Windows 실행본 재패키징 안 함.
- 사용자 다음 행동: Windows에서 `claude/loop-b` 재패키징 → TD 새 프로젝트에서 `touchdesigner_setup.py` 실행 → 앱 "외부 연결" 패널에서 "잇기 시작" → Mapper Amount를 바꿔 TD의 `amount` CHOP이 따라가는지, TD에서 `from_td`의 `value0`를 바꿔 앱의 "외부 연결" 메시지와 결과 화면이 따라가는지 확인.

## 최신 — 2026-11-03 외부 연결 앞당김 1단계: 꽂은 움직임 → TouchDesigner 실시간 (Claude, `claude/loop-b`)
- 사용자 판단: "내 프로그램은 다른 프로그램에 연결해야 뭔가 만들 수 있다 → 연결부터." Claude 권고(사용자 수용 "가장 좋은 방법으로"): 연결을 앞당기되 이번엔 **우리 → 외부로 내보내기**만. 외부 작품 구조 불러오기는 별도 구상(D2) 후. 순서 TouchDesigner → Blender → Max. 근거: TD가 연속 값 받기에 가장 맞고 받는 쪽이 이미 있음.
- 구현(IMPLEMENTED/TESTED, 클라우드): "꽂힌 것" 패널의 **TouchDesigner로 계속 보내기** 켜기/끄기. 첫 3D 물체의 속도 배율(꽂은 움직임 합, 1=원래 속도·0=멈춤, 결과 화면과 같은 값)을 OSC `/cw/motion` float로 127.0.0.1:7401에 초당 약 30번. 앞 전송이 안 끝났으면 그 프레임은 건너뜀(쌓지 않음), 실패하면 자동 재시도 없이 멈추고 이유 표시, 상한 16(자르면 표시), 꽂은 것을 다 빼면 저절로 멈춤, 결과 화면이 보일 때만 보냄. 브라우저(연결 다리 없음)에서는 비활성 + 이유 표시.
- 코드: `app/src/loop/stream.ts`(보내기 조절), `app/src/app/stream-ui.tsx`, `result-stage.tsx`(매 프레임 배율 전달), `desktop/connections.cjs`(`streamMotion`: 주소·범위·대상 고정, 재사용 소켓, 종료 시 닫음), `main.cjs`/`preload.cjs`(IPC `cw:motion`, 기존 창·프레임 검사 그대로), `integrations/touchdesigner_setup.py`(`/cw/motion` → `motion` CHOP + `spin` Speed CHOP, 기존 `/cw/amount` 유지).
- 검증: 타입 · 린트(새 경고 0) · 단위 373(+7) · build · 브라우저 29(+1, 가짜 연결 다리로 초당 횟수·값 범위·세기0=1·멈춤·다 빼면 멈춤) · 데스크톱 8(+1, **실제 UDP 127.0.0.1:7401에서 바이트 수신 확인**) · TD 콜백 로직을 가짜 TD로 확인. 스크린샷 직접 확인.
- 고친 결함: 60fps 화면에서 프레임 간격 반올림 때문에 초당 30번이 아니라 약 20번만 나가던 문제(단위 시험이 발견) → 간격에 10% 여유.
- **안 된 것(정직)**: 실제 TouchDesigner 안에서 스크립트를 돌려 받는 것은 **확인 못 함**(이 작업 공간에 TD 없음, Speed CHOP 연결 포함). Windows 실행본 재패키징 안 함. 저장소의 `.toe` 예제는 예전 것(`/cw/amount`만). 보내는 값은 첫 3D 물체 하나뿐(물체 고르기·여러 채널·입자·소리 값 없음). UDP라 "보냄"≠"받음".
- 사용자 다음 행동: Windows에서 `desktop-package.ps1`로 `claude/loop-b` 패키징 → TD 새 프로젝트에서 `touchdesigner_setup.py` 실행 → 앱에서 움직임 꽂고 "계속 보내기" → `/cw_probe/motion` 값이 움직이는지 확인.
- **2026-11-03 23:02 KST 사용자 직접 확인 완료**: Windows 실제 TouchDesigner에서 실행, 앱의 "TouchDesigner로 계속 보내기"를 켜자 `/cw_probe/motion` 값이 실제로 바뀌는 것을 사용자가 직접 봄. 우리 프로그램 → TouchDesigner 실시간 연결의 첫 단계가 실제 환경에서도 동작함을 확인.

## 최신 — 2026-11-03 여러 방식 미리 보고 고르기 (Claude, `claude/loop-b`)
- 사용자 요청: "Windows 확인은 미루고 개발 시작." 인터뷰 2라운드("여러 방식 미리보기는 적극 사용, 눈에 잘 띄게")에 따라 우클릭 메뉴에서 비활성이던 항목을 구현했다. 선택 이유: 결과 화면에서 바로 보이고(MOCK 결과가 기본 노드만 그리는 한계에 걸리지 않음), 뜯은 규칙 붙이기보다 위험이 작다.
- 구현(IMPLEMENTED/TESTED, 클라우드): 라이브러리 항목 우클릭 → "여러 방식 미리 보고 고르기" → 가운데에 네 가지 방식(똑같이 / 살짝 새롭게 / 많이 새롭게 / 크게 흔들기)이 **실제로 도는 3D 물체 + 속도 변화 곡선**으로 나란히 뜬다. "이걸로 꽂기" 또는 숫자 1~4로 고르면 그 세기·새롭게 값으로 꽂히고(Undo 1단계), Esc·×로 닫으면 아무것도 바뀌지 않는다. 미리 본 것과 꽂은 뒤 움직임이 같은 계산임을 단위 시험으로 확인(`previewFactor` = `plugFactor`).
- 코드: `app/src/loop/preview.ts`(후보·계산), `app/src/app/preview-ui.tsx`(화면), `app/src/app/cube.ts`(결과 화면과 공유하는 물체 그리기), `fragment.ts`(꽂을 때 처음 설정 인자 추가, 기본값은 기존과 동일).
- 고친 결함: 결과 화면용 CSS `.stage-picture canvas`가 그 안의 모든 그림에 적용돼 미리보기 그림이 화면을 덮던 문제 → `.stage-picture > canvas`로 범위 축소(브라우저 시험이 가려진 버튼으로 발견, 스크린샷으로 확인).
- 정직성/한계(MOCK): 후보 4개는 **정해진 간격의 규칙 기반 대안**이며 실제 AI가 만든 것이 아니다. 좋고 나쁨의 순위·점수를 매기지 않는다. 미리보기는 작은 정육면체 칸에서 도는 것이지 내 작품 결과 화면 위에서 도는 것이 아니다. 한 번에 하나만 고른다(여러 개 동시 꽂기, 대상 물체 고르기, 입자·소리에 꽂기는 아직 없음). 드래그로 놓을 때는 기존처럼 바로 꽂히고 미리보기를 거치지 않는다.
- 검증: 타입 · 린트(새 경고 0, 기존 11개 그대로) · 단위 366(354+12) · build · 브라우저 28(27+1) 통과, 미리보기 스크린샷 직접 확인. 시험을 돌리려고 `app/`에서 `npm ci`(lockfile 그대로, 새 부품 없음, sudo 없음)를 사용자 승인으로 실행. 브라우저는 이미 있는 Chrome을 커밋하지 않는 로컬 설정으로 지정.
- 여전히 안 한 것: Windows 재패키징·사용자 직접 사용(사용자가 뒤로 미룸), main 병합(사용자 확인 필요).

## 최신 — 2026-11-03 사용자 정정 반영: 빈 시작 + 물체 고르기·뜯기 (Claude, `claude/loop-b`)
- 사용자 요청: "시작하면 아무것도 안 뜨고 무엇으로 시작할까만" / "잡기는 시간 몇 초가 아니라 화면에서 물체를 고르면 그 움직임과 연결된 소리 등이 뜯어져 나오는 것". 답: 둘 다 뜯기(실제 움직임+규칙), 고르기=클릭·끌어서 영역·Shift 더하기·말로, 연결된 것은 보여 주고 내가 고름, 시간 잡기는 보조.
- 구현:
  - 빈 시작: 결과를 그리지도 기록하지도 않고 가운데 카드(랜덤/추천/예제로)만. 보기 전환·Undo·저장·매뉴얼·우클릭 메뉴도 시작 전엔 없음(파일 "열기"로도 시작 가능). `?start=example`은 시험·바로가기용.
  - 물체 고르기(`app/src/loop/object.ts`, `app/src/app/object-ui.tsx`): 클릭=입자 하나 또는 3D 물체, 끌기=영역, Shift=더하기/빼기, Esc=지우기, "말로 고르기" 입력(규칙 기반, 실제 AI·음성 인식 아님, 못 알아들으면 고르지 않음). 고른 것은 화면에 고리·지나온 길로 표시.
  - 고른 물체 패널: 실제로 움직인 모습(방금 10초, 기록된 위상에서 정확히 재구성) · 만드는 규칙(실제 그래프 upstream, 노드 누르면 구조에서 보기) · 같이 움직이는 것(예: Audio FM, 기본 체크 안 됨) → "뜯기"(C). 라이브러리 항목에 `object`(고른 것·궤적·규칙 노드·같이 넣은 것·그래프 부분 JSON) 저장. 기존 꽂기/여기서부터 다시는 그대로 동작.
  - 시간 통째 잡기: 버튼과 C에서 빠지고 우클릭 메뉴 "보조"에만.
- 검증: 타입·린트(새 경고 0)·단위 354·build·브라우저 27 통과, 빈 시작·물체 고르기·나란히 스크린샷 직접 확인.
- 한계(MOCK): 입자 하나하나는 같은 규칙(같은 입자 노드)에서 나오므로 "이 입자만의 규칙"은 없다 — 규칙은 입자 노드 전체 + upstream이고, 고른 입자의 개별 궤적은 실제 움직임으로 따로 담는다. 뜯은 규칙 그래프 부분을 다른 작품에 그대로 붙이는 기능, 소리만 따로 듣기, 실제 음성 입력은 아직 없음. Windows 재패키징 아직.

## 최신 — 2026-11-03 한 바퀴 B4: 시작 카드 / 한 바퀴 1차 완성 (Claude, `claude/loop-b`)
- IMPLEMENTED/TESTED(클라우드): 처음 켜면 결과 화면 오른쪽 위 **시작 카드** — "구조부터 랜덤 생성"(변환 단계 수·Delay·쓰는 매체까지 무작위, 300개 seed 모두 구조 검사·실행 분석·파일 왕복 통과), "추천 받기"(**규칙 기반, 실제 AI 아님**: 취향 무관 / 지금 시각 / 라이브러리 움직임 꽂기 중 하나), "다시 굴리기", "일부만 다시"(입력·변환·입자·소리 중 고른 것만), "예제로", "이걸로 시작". Esc·×로 닫기.
- 한계: MOCK 결과 화면은 기본 노드(node-mapper 등)의 값만 그리므로 랜덤으로 추가된 변환 단계는 구조에만 있고 결과 그림에는 반영되지 않는다(실제 엔진 C7 이후).
- **한 바퀴(B1~B4) 1차 완성**: 시작 → 잡기 → 라이브러리 → 뜯어서 꽂기 → 여기서부터 다시 → 나란히 비교 → 실험 패널로 값 가져오기. 검증: 타입·린트(새 경고 0)·단위 344·build·브라우저 26 통과, 단계별 스크린샷 직접 확인. **Windows 실행본 재패키징과 Windows 실제 화면 확인은 아직 안 함**(사용자 PC에서 `desktop-package.ps1` 필요).


## 최신 — 2026-11-03 한 바퀴 B3: 여기서부터 다시 (Claude, `claude/loop-b`)
- IMPLEMENTED/TESTED(클라우드): 라이브러리 항목 우클릭 "여기서부터 다시 (새 버전)" → 잡은 순간의 작품 구조(JSON)로 새 버전을 만들고, 결과 시계를 잡은 구간 시작 시각부터 돌린다(MOCK 결과는 같은 seed·시각이면 같으므로 차이는 고친 부분에서만 생김).
- 결과 화면 아래 버전 막대 **원래 / 다시 / 나란히**. 나란히는 원래 작품과 새 버전을 같은 순간부터 좌우로 동시에 보여 준다. 새 버전에서 고친 값은 원래 작품에 영향 없음. 우클릭 메뉴에 버전 목록(이전 버전은 지우지 않음). 기존 "원본 보호 실험"도 버전 목록에 들어간다.
- "이것만 가져오기"는 기존 실험 비교 패널의 값 단위 선택 채택을 그대로 사용(결과 화면에서 고르면 기여 변경을 찾아 주는 방식은 아직 아님). 버전 나무 그림은 아직 없음(목록만).


## 최신 — 2026-11-03 한 바퀴 B2: 뜯어서 꽂기 (Claude, `claude/loop-b`)
- IMPLEMENTED/TESTED(클라우드 환경): 라이브러리 항목을 결과 화면에 **끌어다 놓거나 우클릭 "3D 물체에 꽂기"** → 잡은 구간의 "움직이는 방식"(관찰한 속도 곡선, 평균 1로 정규화 = MAP-02 관찰 범위 기반)이 3D 물체(MOCK 와이어 정육면체)의 회전에 옮겨감. 물체가 없으면 같이 만든다. 한 번 꽂기 = Undo 1단계.
- 작품 구조: 꽂은 움직임은 **조각 노드**(kind source, `material` = 속도 곡선 + 출처 이름/ID, Lineage)이고 3D 물체(kind visual, motion 입력 multi + control-sum)로 가는 **엣지가 곧 Mapping**. 구조 화면에도 그대로 보이고 JSON 저장·열기 왕복(파일 검사기에 `material` 필드 검증 추가). 꽂을 때마다 독립 복사본(BIND-01).
- "꽂힌 것" 패널: 세기(슬라이더·마우스 휠), **똑같이 ↔ 새롭게**(0=잡은 곡선 그대로 반복, 올릴수록 같은 구간 어휘로 매 반복 새 배열, 결정적), 잠깐 끄기/다시 켜기, 빼기. 모두 작품 Undo.
- 우클릭 메뉴의 "장면 그대로 붙이기", "여러 방식 미리 보고 고르기"는 **비활성(다음 단계)**로 표시. 사용자 요구상 여러 방식 미리보기는 적극 사용 대상이므로 후속 필요.
- ASSUMPTION/한계: 3D 물체는 2D 캔버스 투영 MOCK이며 Result 노드에 연결되지 않아 실행 분석에서 '도달 안 함' 정보가 생길 수 있음(실행 차단 아님). 입자·소리에 꽂기는 아직 없음(입자 입력 포트가 이미 점유 → 명시적 결합 정책 필요).
- 검증: 타입·린트(새 경고 0)·단위 338·build·브라우저 24 통과, 스크린샷 확인(정육면체 크기/위치, 라벨 줄바꿈 수정).


## 최신 — 2026-11-03 한 바퀴 B1: 잡기 + 라이브러리 (Claude, 브랜치 `claude/loop-b`)
- IMPLEMENTED/TESTED(이 클라우드 환경): 결과가 흐르는 동안 최근 70초를 계속 기록(링버퍼, 기록 손실은 gap으로 표시). `C` 단축키·결과 우클릭 메뉴·화면 `잡기` 버튼으로 직전 N초(5/10/30/60초, 우클릭에서 선택·기억, 기본 10초 ASSUMPTION) 소급 포착. 잡은 것은 그때 작품 구조(JSON)와 함께 **라이브러리**에 저장(`L`로 열기, 브라우저 저장소, 다시 켜도 유지).
- 라이브러리: 최근 순, 이름·태그·폴더 검색, 마우스 올리면 미리보기(속도 곡선·길이·멈칫 횟수·불규칙성·기록 손실), 더블클릭/F2 이름 바꾸기, 우클릭 태그·폴더·지우기, 지운 뒤 되돌리기. 저장 실패(용량 등)는 숨기지 않고 표시. 최대 200개.
- MOCK 정직성: 결과 움직임은 Sensor/Noise의 seed·rate로 결정되는 **MOCK 바람 신호**로 가끔 멈칫한다(실제 센서·소리 아님). 자동 이름은 **규칙 기반이며 실제 AI 아님**(화면에 표시). 잡기는 작품 Undo를 만들지 않는다.
- 검증: 타입·린트(새 경고 0)·단위 331(기존 316+새 15)·build·브라우저 23(기존 21+새 2) 통과, 스크린샷 직접 확인. 수정한 결함: 라이브러리 우클릭이 결과 메뉴까지 여는 문제, 결과 영역 안 모든 작은 글씨가 구석으로 튀는 기존 CSS 범위 문제. Windows 실행본 재패키징·Windows 실제 화면 확인은 아직 안 함.
- 범위 밖(다음 단계): 뜯어서 꽂기(B2), 여기서부터 다시(B3), 시작 화면(B4), 말로 잡기, 실제 AI 이름.


## 최신 — 2026-11-03 설계 동기화 (Claude, Issue #40)
- 이 브랜치(`codex/ui28-prototype-demo` e56b607)가 2026-11-03 GitHub에 push됨. Claude가 코드와 #40 결정·요구를 대조: 화면 틀(보기·패널·편집·Undo·제안·A/B 실험·저장·매뉴얼·외부 연결)은 있음, **핵심 창작 루프(잡기·라이브러리·뜯기·꽂기·여기서부터 다시)는 없음**. 상세 `GAP_UI28_20261103.md`.
- 다음 단일 작업: 계획 v2 트랙 B "첫 한 바퀴"(`PLAN_20261103.md`). 문서 정리 외 코드 변경 없음, 시험 재실행 없음.


## 최신 — Issue #38 연속 결과·순수 구조·반반 보기·결과 도구 (2026-11-01)
- 사용자 정정: 결과 시간/재생 UI 제거, 60초 루프 제거, 자연스럽게 연속 시각 Mock. 구조에서 파티클/오디오 미리보기 패널 제거(해당 노드/매개변수·기능 묶음 AI는 유지).
- 나란히 50:50 고정. 오른쪽 그래프를 크게 표시하고 하단 작품 목록/속성/AI/실험/검토/외부연결을 한 번에 한 도구 탭으로 전환. 기존 저장 비율 75%도 50%로 적용.
- 추가 사용자 요청: 결과 오른쪽 아이콘 레일로 같은 패널 서랍 켜기/끄기. 구조에서 분리한 패널은 결과 위 팝업으로 유지·이동·크기·복귀. 별도 라이브러리 개념은 도입하지 않은 구현 선택. #37의 분리 패널 결과 숨김은 대체됨.
- 같은 패널 인스턴스를 재배치하여 초안/선택/수정/Undo 보존. 옛 9칸 배치를 7칸으로 이행하며 남은 칸/패널 유실 없이 보존. 매뉴얼도 새 동작에 맞춰 갱신.
- Claude Opus5.5 Medium 기존Pro 1회85.701초: 배치 이행/시험. Work UI 통합·검토·독립시험. 316unit/21E2E/타입/build PASS, 린트 오류0·11경고. Windows 실제 실행/한글화면·연속그림변화·서랍·팝업·반반·초안/Undo PASS.
- 최신 실행본 outputs/Creative-Workstation-Connect-010/시제품 실행.lnk, 증거 outputs/views38-verification. 상세 UI003_CLEAN_VIEWS.md. 추가 승인 대기 없음. API과금/설치/인증복사/push/merge 없음.
- 디스크0으로 자동시험 중단: Work 자동검증 전용 임시 프로필과 해결된 실패 trace.zip만 정리; 사용자 user-data/작품/실행본/로그/스크린샷 보존. 이후 검증 완료. 실제 미디어 엔진·오디오 출력·전체 상세매뉴얼·최종디자인 완료 아님.


## 최신 — Issue #37 결과/구조 분리와 문맥 매뉴얼 (2026-11-01)
- 사용자가 #36 안내 자리 보류를 변경: 하단 매뉴얼을 실제 설명 패널로 구현. 클릭/키보드 초점에 맞춰 단일 매뉴얼 원문의 설명을 표시하며 13개 항목 목차 제공. 전체 제품의 초상세 매뉴얼은 후속 작성.
- 결과: 편집 패널 없는 시각 Mock + 0~60초 시간 선택/재생/정지. 구조: 작품 목록·노드·속성·AI·실험·외부연결. 나란히: 깨끗한 결과와 전체 편집 공간. 실제 오디오 출력 미연결.
- 보기 전환 시 AI 초안/수정/Undo/분리 패널 상태 보존. 결과에서는 분리 편집 패널도 숨김. 옛 820px 최소 높이로 오디오가 밀리던 문제 재현·수정.
- Claude Opus 5.5 Medium/기존 Pro 1회 86초: 매뉴얼 자료/46단위시험. Work: UI 통합/설명 사실검토/독립 검증. 308unit·22E2E·타입·빌드 PASS, 린트 오류0(기존 포함13경고). Windows EXE 실제 조작·한글 화면 확인 PASS.
- 최신 실행본 outputs/Creative-Workstation-Connect-009/시제품 실행.lnk. 증거 outputs/views37-verification/result.json 및 화면. 상세 UI003_MANUAL_VIEWS.md.
- API 과금/인증복사/새 설치/push/merge 없음. 추가 승인 대기 없음. 이전 상세 매뉴얼 보류 문구는 이번 요청으로 대체하며 과거 기록은 보존.


## 최신 — Issue #36 화면 맞춤 공유 경계 (2026-11-01)
- 제목 드래그 시 패널이 포인터 추적, 모든 변/꼭짓점 조절, 인접 패널 자동 축소·공간 보존. 전체 앱 외부 스크롤 제거, 패널 내부만 스크롤. 비율 저장·취소·재실행·초기화.
- 고정 UI 텍스트 선택 불가/편집 입력 선택 허용. 하단 사용 안내 자리만 구현; 상세 매뉴얼/선택 문맥 연결은 사용자 지시로 후속 보류.
- Claude Opus Medium 수학함수/17시험41.6초, Work UI·상태통합/타입수정/독립검증. 262unit/20E2E/타입/build/린트 오류0 및 Windows EXE 공유경계·드래그·8손잡이·재시작·텍스트·안내 PASS.
- 최신 실행본 outputs/Creative-Workstation-Connect-008/시제품 실행.lnk. 상세 UI003_FIT_RESIZE.md. 오늘은 이 수정까지 마무리. 기존 비용/설치/인증/병합 제한 유지, 추가 승인 대기 없음. 전체 창작 기능 완료 아님.

## 최신 — Issue #35 칸 배치·크기·아이콘 (2026-11-01)
- 사용자 정정 구현: 정해진 9개 자리 간 원하는 패널 교환(제목 드래그/격자 아이콘), 각 칸 크기·취소·저장·복원. 기존 분리/복귀 유지. 배치/접기/최대화/분리 조작 아이콘+툴팁/접근성.
- AI 초안·구조 viewport·작품 Undo 보존. 245unit/18E2E/타입/린트 오류0/build, Windows EXE 실제 드래그·Esc 취소·재시작·아이콘·초기화 PASS.
- Claude Opus Medium 순수 상태 모듈/시험 생성45.7초, Work 통합·수정·독립 검증. #34 실패 호출 재시도 아님. API 과금/설치/인증복사/push/merge 없음.
- 최신 실행본 outputs/Creative-Workstation-Connect-007/시제품 실행.lnk. 상세 UI003_DOCK_SLOTS.md. 기존 9칸 교환이며 임의 분할 트리/OS창/최종 디자인/레퍼런스 추출 재조합 완료 아님.
- 사용자가 이 작업 후 오늘 종료 요청: 검증·기록 후 종료. 다음 착수는 GitHub #7 최신 인계부터. 신규 승인 대기 없음.

## 최신 — Issue #34 구조 만들기 (2026-11-01)
- 5종 기존 Mock 노드 추가, 선택 노드 독립 복제(연결 제외), 삭제를 기존 transaction/Undo/JSON 저장 경로에 연결. 임의 새 노드 실행 엔진은 미구현이며 UI에 명시.
- Work 직접 구현·검증. Claude Opus Medium 기존 Pro 1회는 도구 호출 모양의 텍스트를 출력한 후 600029ms 시간 초과; 코드 산출물 없음. tools 비활성, 실제 도구 실행/자동 재시도 없음. issue-34-node-tools/STOP 유지. Claude 구현으로 기록하지 않음.
- 타입/린트/234 unit/build/16 Playwright PASS. 실제 Windows EXE 추가/복제/삭제/Undo PASS. 좁은 창 구조 캔버스 빈 화면을 스크린샷으로 재현하고 명시 높이로 수정, 회귀 시험 통과. Windows 한글·데스크톱 및 390px 화면 확인.
- 실행본 outputs/Creative-Workstation-Connect-006/시제품 실행.lnk. 증거 outputs/nodes34-verification, work/ui28-artifacts/test-results/node-tools-mobile.png.
- 다음: 실제 매체 연결 확장과 남은 T07/추출 설계 구분. 전체 프로젝트 완료 아님. 별도 신규 설치/과금/병합/권한 확대 없음. Claude 실패 재호출은 승인 없이 하지 않는다.

## 최신 — Issue #33 기능 묶음 AI / 자유 패널 (2026-11-01)
- 사용자 정정: 큰 영역과 최소 노드/파라미터 사이의 의미 있는 기능 묶음에 AI. 파티클 생성/움직임 및 오디오 FM 음색을 초기 구현; 전체/개별값 버튼 도배 대신 묶음 범위 검토·적용·Undo.
- 9개 패널 분리/자유 이동/크기 조절/취소/복귀/배치 초기화/재시작 복원 구현. 작품 Undo와 분리. OS 다중창/임의 도킹 고도화는 미구현.
- Claude Opus Medium 코드작성, Work 통합·독립 검증. 타입/린트/226unit/build/15E2E 및 실제 로컬AI 두값 제안→단일Undo, 실제EXE 배치 재시작/구조뷰포트 보존 PASS. 실제 화면에서 재현한 미리보기0높이·하단축소 수정.
- 최신 실행본 outputs/Creative-Workstation-Connect-005/시제품 실행.lnk. 상세 UI003_CONTEXT_AI.md. 전체엔진/외부임의작품/최종디자인 완료 아님. 신규승인대기 없음, 기존비용·설치·병합제한 유지.

## 최신 체크포인트 — T07 정밀 입력 / #32, UI 확장 요구 #33 (2026-11-01)
- 숫자 ↑↓ 일반 조절, Shift 미세 조절, Enter/blur 확정·Esc 취소. 확정 전 작품 불변, 확정 후 Undo. 슬라이더와 숫자의 실제 값 일치. 단계 크기는 임시 UI 선택(범위/200 및 /2000).
- Claude Opus Medium 기존Pro 37.6초: 순수 조절 함수와 시험 작성. Work: 통합/독립 검증. 극소값이 0으로 반올림되는 제안 코드와 step에 의해 슬라이더 표시가 0.6045→0.605로 바뀌는 결함을 재현·수정.
- 타입/린트/208 unit/build/11 Playwright 통과. 실제 Connect-003 EXE 미세 조정·취소·Undo·슬라이더 일치 및 화면 확인 PASS. 증거 outputs/precision32-verification/.
- 디스크 공간 부족으로 초기 새 패키징 실패. 실패한 새 출력만 제거, 기존 Connect-002 런타임을 NTFS hard link로 공유하고 앱/UI/사용자 데이터는 별도 유지. 일반 패키징은 공간 사전검사와 예외 전파를 추가; 공간 부족 시 출력 미생성 확인. runtime 공유 파일을 직접 수정하면 안 된다. 전체 폴더를 다른 위치로 복사하면 일반 파일로 독립 전달 가능.
- 최신 실행본 outputs/Creative-Workstation-Connect-003/시제품 실행.lnk. 기존 시제품/사용자 데이터 보존. Curve/모듈레이션은 미구현, T07 전체 완료 아님.
- #33 사용자 요구 확정: 패널별 자유 크기·위치, 하단에 한정하지 않는 작업 위치별 AI 호출. 기존 UI-003/UX_V0_SPEC에 연결. 구체 도킹/OS창 구성은 미확정; 현재는 요구 기록 및 문맥·범위·검토/Undo 공통 경로 분석, 구현 완료 아님.

## 최신 체크포인트 — UI-001-T05 / Issue #31 (2026-11-01)
- 보기(결과/구조/나란히)와 분할 비율을 로컬에 기억하고 독립 EXE 완전 종료 후 복원한다. 작품·AI 입력·Undo는 저장하지 않는다.
- Alt+1/2/3, 캔버스 자체에 포커스가 있을 때만 Tab 전환. 입력 중/IME/일반 Tab 이동 보호. 손상되거나 사용할 수 없는 저장소는 기본값으로 복구한다.
- Claude Opus Medium: 순수 설정/단축키 모듈과 32개 시험 작성(도구 없는 기존 Pro 호출 약72초). Work: 앱 통합, 독립 검토/전체 검사/EXE 재시작 시험.
- 타입/린트/198 단위/10 Playwright/build 통과. Windows 독립 EXE 종료·재실행 후 split75 복원, 입력 보호, Undo 불변 확인. 호스트 증거 outputs/layout31-verification/.
- 추가 독립 EXE 시험: 확대 후 빈 공간 드래그로 이동하고 결과→나란히→구조 전환, 선택/transform 정확히 보존·Undo 불변 PASS. 증거 outputs/layout31-verification/viewport-result.json. 첫 제한 실행의 프로세스 기동 실패는 승인된 외부 실행 경로로 해결했으며 기능 실패가 아니었다.
- 최신 실행본: outputs/Creative-Workstation-Connect-002/시제품 실행.lnk. #30 실제 연결 포함. 전체 개발 완료 아님; UI 디자인은 임시. push/merge/추가 설치 없음.

## 최신 체크포인트 — CONNECT-001 (2026-11-01, Issue #30 진행)
- 아래 UI28/초기 mock-only 기록은 이력이다. 독립 Electron45.2.1 포터블 EXE 구현·검증 완료(8a2470a). 최신 사용자는 실제 AI/Max/TouchDesigner/Blender 연결을 계속 구현하도록 명시했다.
- 실제 기존 로컬 qwen3:4b-instruct → 제한된 파라미터 제안 → 검토/적용/Undo를 새 EXE에서 실행 검증. 호출 전 문서 revision 고정, 기다리는 중 편집은 충돌 검토, 문서 전환 시 오래된 응답 폐기. 최종 모델 채택 아님.
- Max9 loopback 전용 Node for Max 수신 패치: 실제 표시값0.73 수신 확인. Blender5.2.2 새 factory 장면: set/inspect0.73 왕복, 잘못된 요청4개 거부·기존값보존 확인. TouchDesigner 전용 .toe: 실제0.73 수신/영상 값 반영, 배포본 재실행 후0.42 수신 확인. 세 수신기는127.0.0.1만 바인딩.
- Claude Opus5.5 Medium이 connections.cjs/Blender bridge 생성(기존Pro, 도구 없음, 220.6초). Work가 UI/IPC/Max/TD 통합과 독립 시험. 166unit+8Playwright, adapter5+IPC2 통과. 실제 Electron AI 제안/apply/Undo/Node비노출/OSC전송 E2E 통과.
- 임의 외부 작품 구조 편집/파일호환/외부Undo, 실제 DSP/GPU 엔진, 최종 디자인은 아직 미완료. 작은 체크포인트를 전체 완료로 보고하지 않는다. 승인 대기 없음; 현재 안전 범위 후속 계속.

Updated: 2026-11-01 (UI-001 조작 시제품 로컬 구현/검증, 사용자 시연 대기; 최종 디자인 아님)

## 최신 체크포인트 — UI28 프로토타입
- 후속 보완: T08 구조→결과 강조를 실제 upstream 경로로 연결. Mapper 선택은 두 출력, Particle Motion 선택은 해당 출력만 강조하며 선택만으로 Undo 이력을 만들지 않는다. 수정 전 브라우저 재현 실패 후 타입/린트/162unit/build/7E2E 통과, Windows Chrome 실제 화면 확인. 모의 출력의 실제 실행 엔진 구현을 뜻하지 않는다.
- 최신 모델 결정: 사용자 GPT Astra 전환 예정, Claude Opus 최소 Medium. 프로젝트 보호 실행의 예약/CLI 인자/요청 메타데이터를 Medium으로 변경하고 모의 회귀14/14 통과. 추가 Claude 모델 호출은 하지 않았으며 기존 UI28 예약900초/STOP/자동재시도 제한 유지. 실제 GPT 전환 완료는 확인하지 않았다.
- 로컬 구현: 93eb7b1(제안/분기/JSON 서비스 복구 및 결함 수정), c2ac004(결과/구조/Inspector/Undo 연결), a741ed9(모의 제안/실험/파일 UI). 아래 오래된 운영/Sprint 기록은 해당 시점 이력이며 이 체크포인트를 우선한다.
- Claude Opus가 view 모델/결과 렌더러/관련 시험 작성. Work가 서비스 복구·확인된 결함 수정·UI 통합·독립 시험/실제 화면 검토. Claude의 자체 도구 시험으로 보고하지 않는다.
- 최종 검증: 기존 bwrap/의존성 스냅샷 재사용, 타입/린트/162unit/build/6Playwright 통과. 별도 설치·sudo·API 종량제·인증정보 복사·서비스 등록·병합 없음.
- 시연: 현재 PC http://127.0.0.1:5188 임시 서버, PROTOTYPE.md 참고. 독립 데스크톱 패키징은 아직 없음.
- Windows Chrome 1440/768/390 화면과 한글 확인. 숨긴 노드 노출/캔버스 겹침 2건 수정. 파일 연속 열기의 완료 순서 역전 결함을 실패 시험으로 재현 후 수정; 읽는 동안 편집한 문서 보존 및 오래된 읽기 실패 무시 회귀시험 추가.
- 사용자 피드백: 인터페이스 방향 긍정, 현재 외관은 최종안 아님. 최종 디자인은 더 세련되고 섹시한 인상을 요구. 아직 구체 시각안을 승인한 것은 아니다. 사용자가 바쁜 동안 Work는 독립 검증/기록을 진행하고 필요한 확인은 한 번에 모은다.
- 남은 사용자 확인: 3분 직접 조작에서 막히는 곳/불편한 점; 추후 시각안에 대한 선호. 새로운 승인 요구 없음. UI-001 전체 DONE 아님.
- 후속 사용자 시연 피드백 수신: 현재 UI/UX 만족, GitHub의 의도와 대체로 맞게 구현됐다고 평가. 위 3분 시연 피드백 대기는 해소. 기존 구조/동선을 유지하고 GitHub 기준으로 후속 개발한다. 시각 디자인은 추후 별도 단계에서 깔끔하고 세련되고 섹시하게 다듬으며 현재 외관은 최종안으로 승인된 것이 아니다. 모든 수용조건/미구현 기능의 승인을 뜻하지 않는다.

## 2026-11-01 최신 운영 변경
- Opus로 구현하며 승인 명세 검증 후 후속 Task를 자율 진행. 사용자 시연이 상위 목표. 상세 OPUS_DEMO_HANDOFF.md 및 Issue #19.
- 사용자 승인으로 Immer11.2.9/fast-check4.10.2/pure-rand8.4.2 추가, 기존 패키지 불변. 격리 전체 check 통과29+E2E1. T03-2 첫 호출 timeout 후 승인된 추가1회 성공. Draft PR #21 구현/검증 완료, UI 시연은 아직 아님.

## 실제 구현 여부
- **실행 가능한 UI 앱 기반: 있음** (`app/`, Vite 8 + React 19 + TypeScript 7 strict + @xyflow/react 12). 근거 `docs/research/R-UI001-T01-stack.md`.
- 화면: 결과 기본/구조/분할, 실제 seed 5노드·5엣지, Inspector Follow/Pinned와 수치/슬라이더 편집, 드래그/연결 교체/해제·삭제 및 Undo/Redo.
- 작품 상태 모델(`app/src/model/`)과 화면 연결됨. 같은 문서의 변경이 모의 파티클/오디오 표시 및 구조에 반영됨.
- 모의 제안 미리보기/적용/거부/충돌 재검증, 원본 보호 A/B 실험·선택 파라미터 채택, JSON 다운로드/열기/손상 거부 구현·시험됨. 실제 AI 아님.
- 음향 엔진, GPU 엔진, 실제 AI 모델 연동: **없음** (범위 밖).
- 00~28 원본 연구 문서 29개는 `docs/archive/`에 그대로 보존.

## 실행·검증 명령 (`app/` 안에서)
- 설치: `npm install` / 개발 서버: `npm run dev` → http://localhost:5173
- 전체 검증: `npm run check` (typecheck → lint → unit → build → E2E)
- 2026-10-31 우회 없이 `npm run check` exit 0: typecheck·oxlint·build 통과, Vitest 18/18(모델 15 + 앱 3), Playwright 1/1. 검사 로직을 임시 무력화하면 해당 음성 테스트가 실패함을 확인(mutation). 스크린샷은 T01에서 확인(T02는 UI 변화 없음).
- 환경: Chromium용 시스템 라이브러리 설치 완료(libnspr4/libnss3/libasound2t64). 새 WSL 환경에서는 `sudo apt-get install -y libnspr4 libnss3 libasound2t64` 필요.

## Git
- 2026-11-01 정정: 기존 "원격 없음 / 커밋 2개"는 과거 상태다. GitHub private 저장소 `ronarkim-max/creative-workstation`와 Draft PR #6이 존재한다. 인계 기준 main은 `55ab8156`, 러너 PR head는 `199befd`.
- 이번 작업은 `199befd`에서 분리한 `codex/runner-check-isolation` 브랜치. origin은 기존 로컬 저장소이며, 별도 명시한 GitHub URL로 승인된 PR #8 브랜치를 push했다. PR #8은 infra/claude-runner를 base로 하는 Draft이며 병합하지 않았다.

## 러너 보안 작업 — 2026-11-01
- 사용자 승인: 실제 토큰 없이 검증 단계 격리·스냅샷·취소·출력 보호·모의시험.
- IMPLEMENTED: `--check-only`, 실제 bwrap 격리, 스냅샷 무결성, 로컬 PAUSE/SIGINT/SIGTERM/타임아웃, 출력 원문 폐기. 미보호 `--once` 및 기존 `--dry-run`은 비활성화.
- TESTED: 새 실제 bwrap 시험과 기존 50개 역사적 회귀시험은 구분한다. 앱 격리 check 통과(Vitest 18/18, Playwright 1/1). 상세 `tools/claude-runner/CHECK_STAGE.md`.
- PARTIAL: 전체 자동 러너. Claude 토큰·egress·GitHub 라벨 중단·자동 게시·폴링은 미구현. 설치/sudo/상시 서비스/병합 없음. T03 승인 상태는 변경 없음.
- 독립 정적 검토: 기존 Pro Claude Code가 5660a19를 1회 검토. 후속: Work 재현 5건 → Claude 최소 코드 수정안 → Work 독립 검토·시험. 실제 격리 31 + 역사적 50 = 81/81 통과, 기존 앱 격리 check 통과. 상세 PR8_REVIEW_FOLLOWUP.md.
- 운영 기본 방식: OPERATING_HANDOFF.md. Work는 조율·검토, Claude는 주 구현·테스트 파트너. 현재 도구 없는 코드 작성 경로에서는 실제 시험을 Work가 수행하며 역할을 구분해 기록.
- Issue #9 승인 패키지 구현·검증: 준비 hash/copy가 async/64KiB chunk로 전환되고 준비+실행 단일 deadline 적용. 전체 112/112 및 기존 snapshot 기반 앱 check 통과. 세부 INFRA_PREP_001.md. OS syscall/cleanup의 절대 시간 보장은 아님.
- Issue #10/#11 이전 문서1줄 시험: Draft PR #12, 사전130/130. 이후 승인된 Issue #13 일반 코드 연결 결과는 아래 및 CONNECTION_STATUS.md 참조.

## 현재 Sprint
- 인프라 Issue #13 APPROVED: Sonnet 기본·활성 Work 대화에서 제한적 일반 개발 연결.
  Work가 task manifest/검증/호출 예산/검토 후 게시 구현 및 음성시험. Sonnet의 구현 요청은
  5분 제한으로 중단되어 재호출하지 않았고 해당 작업 STOP 보존. 별도 시험 #14에서
  실제 소스2개 생성→격리검사→Draft PR #16→GitHub 독립검토 완료. 연결 구현 Draft PR #15,
  회귀181/181, main 불변·미병합. 활성 Work 조율형 일반 개발 연결 완료(상시 서비스 제외).
- Milestone UI-001 (세부: `ROADMAP_UI.md`). 절차: `DEV_PROCESS.md`.
- T03의 5개 선택은 Issue #1 댓글6554921115에서 사용자 승인. T03-1은 Draft PR #18에 구현/검증, 미병합. schema2 composition/layout/workspace 분리, Record+순서, base/domain/accepts/feedthrough. 기존 seed의 ID·값·좌표 보존.
- 기존15개 모델시험 의미를 유지한 모델시험26개와 전체 격리 check 통과. Work의 별도 bwrap 원본 대조/음성검증 PASS. 코드/시험 작성 Claude Sonnet, 실제 실행·독립검토 Work. 상세 T03_1_IMPLEMENTATION.md.
- T03-2 구현/검증: Draft PR #21, Opus5.5. 포트 SCC·Delay 검증·domain/multi 정책·unreachable·Mock 합/안정merge. 전체 check69+E2E1, Work 별도 oracle160 PASS. 다음 T03-3 Command core 자동 진행.

## 알려진 문제·한계
- React Flow 대규모 그래프 성능 미측정(현재 영향 없음).
- 임시 화면 배치는 사용자 승인된 레이아웃이 아님.
- 실제 그래프 실행 엔진 없음. 모의 출력은 지정 seed ID의 값으로 계산하며 임의 연결 변경을 실행하는 DSP가 아니다. 오디오는 시각 표시만 있고 소리 없음.
- 노드 추가 UI, Curve 편집, 자유 추출, 레이아웃 비율 조절/저장/도킹, 독립 설치 파일 미구현. T05/T07/T08/T12/T13 전체 완료 선언 금지.
- Native Chrome rAF120개 평균33.33ms/최대33.5ms. T06의 60fps 근처 성능 기준은 확인 못함. 대형 그래프/장시간 실사용/전체 키보드 조작은 미검증.

## 사용자 확인 대기
- **2026-11-04 밤사이 자율 진행분: `MORNING_20261104.md`에 한 것·직접 해 볼 것·승인 대기(VISUAL-01-Q, TD-WRITE, LIB-EXT, AUTO-PIC, MERGE)를 모아 둠.**
- MODEL-20261031-001의 5개는 승인 완료. 새 설치(Immer/fast-check 등), 병합, 실제 엔진은 별도. 후속 작업 우선순위는 Work가 GitHub를 확인해 사용자에게 제안한다.

## 후순위 (삭제 아님)
- 실제 Max/TD/Blender형 생성 시스템 재구현, DSP/GPU/센서 장치, Laya·RAVE 전문 AI 도입, 실측 지연·동기화, 고급 알고리즘 이식 UX, 완전한 스킬/권한/버전 및 실시간 코드 교체.

## 근거 상태
- 상세 과거 결정은 `docs/archive/03_의사결정기록_연대기_채택보류폐기.md`.
- UI 개념 승인 ≠ 실제 구현/성능 검증.
- 지난 연구 문서의 '사용자 승인 전 코딩 금지' 규칙은 **최신 사용자의 UI 프로토타입 개발 승인**으로 v0 UI 범위에 한해 갱신. 실제 엔진 구현은 별도 논의.

## 반드시 실제 개발할 때 갱신할 항목
- 현 스프린트 작업/브랜치/최근 커밋/실행 및 테스트 명령
- 실제 작동하는 기능과 가짜로 시뮬레이션하는 기능
- 확인된 버그/미구현/다음 단일 우선 작업
- 사용자 승인 대기 변경 사항

## T05 후속 — 분할 비율
Work가 기존 UI에 결과/구조 분할 비율25~75% 조절을 통합. 키보드 Home/End/화살표, View 전환 후 비율 유지, 문서 Undo 불변,390px 스택 회귀 확인.162unit+8E2E/type/lint/build 통과 및 실제 화면 확인. 새로고침 이후 레이아웃 영속 저장은 아직 없음. Claude 추가 호출 없음.

## 오늘 목표 정정 — DESKTOP-001 / Issue29
사용자 최신 지시: 오늘 완료 목표는 웹 시연이 아닌 직접 실행하는 독립 Windows 프로그램 프로토타입. 작은 Task 완료마다 사용자 명령을 기다리지 말고 승인 범위에서 다음 단계로 진행한다. Opus Medium이 데스크톱 셸 작성56초 완료, Work 구문/경로·네트워크·창종료 모의시험2/2 통과. 공식 Electron45.2.1 Windows runtime 프로젝트 한정 다운로드 승인 대기; 아직 실제 EXE 실행 미검증. 기존 웹UI 모의엔진 범위는 유지.

- DESKTOP001 구현/실행 검증 완료: 공식 Electron45.2.1 포터블 EXE, 로컬 file 번들, 실제 편집/Undo/JSON저장·열기/종료 PASS. 상세 DESKTOP001.md. 현재 사용자 실행 가능; 최종 디자인/실제 엔진은 후속.
