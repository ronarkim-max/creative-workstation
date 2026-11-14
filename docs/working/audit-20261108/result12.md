# 조각 12 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` @ `1677c27` (브랜치 claude/pd-00-02-first-artwork). 시험 실행 안 함(grep·파일 읽기만). "짐작"이라고 쓴 곳은 코드 검색만으로 판단한 것.

## 읽은 파일

| # | 파일 | 줄 수 | 다 읽음 |
|---|---|---|---|
| 1 | corpus-docs/docs_master-execution-plan-20261106__GITHUB_ISSUE_COMMENT_INDEX_20261107.md | 236 | 예 |
| 2 | corpus-docs/docs_master-execution-plan-20261106__MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md | 104 | 예 |
| 3 | corpus-docs/codex_ui-detail-references-2026-11-03__VISUAL_REDESIGN_MASTER_RECORD_20261104.md | 212 | 예 |
| 4 | corpus-docs/dm9__DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md | 248 | 예 |
| 5 | corpus-head/docs_working_DEV_CHECKS.md | 181 | 예 |
| 6 | corpus-head/docs_working_STATUS_REGISTRY.md | 162 | 예 |
| 7 | corpus-docs/docs_external-project-knowledge-20261108__EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md | 187 | 예 |
| 8 | corpus-docs/docs_ai-pro-01-complete-record-20261104__AI_PRO_01_TOOL_CAPABILITY_MATRIX_20261104.md | 91 | 예 |
| | **합계** | **1421** | |

(줄 수는 `wc -l` 기준. 파일 1은 댓글 색인이라 요구는 끝의 "특별주의" 절과 사용 규칙뿐.)

## 항목 표

약어: F2 = 파일 2(인터뷰 90항목). 인터뷰 항목의 출처 종류는 문서가 "사용자 요구 원문(당시 기록)"이라 적은 대로 `사용자 원문`. 경로는 `app/src/` 기준.

### A. 인터뷰 22라운드 90항목 (F2)

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | F2:7 UIR-001 | 사용자 원문 | "소리 단독부터 여러 매체 결합까지" | 부분 | 소리(Web Audio FM)·입자·3D 정육면체·TD/Blender 그림 받기는 있음. 빛·센서 매체는 없음(`loop/sensor-input.ts`는 계약만, 주석 "실제 장치 연결은 G4") |
| 2 | F2:8 UIR-002 | 사용자 원문 | 시작 재료: 자연 데이터 파일·실시간 입력·생성기·말로 요청 | 부분 | 생성기(랜덤 `loop/start.ts`)·AI 새 작품(`App.tsx:421 beginAINew`) 있음. 데이터 파일 가져오기·실시간 장치 입력 없음 |
| 3 | F2:9 UIR-003 | 사용자 원문 | 조작: 마우스·키보드·MIDI 컨트롤러·터치펜·말 | 부분 | 마우스·키보드만. Web MIDI(`requestMIDIAccess`) 없음, 음성 인식 없음(`object-ui.tsx:158` "음성 인식 아님") |
| 4 | F2:10 UIR-004 | 사용자 원문 | 작업실·라이브 공연·설치 작품 모두 | 부분 | 작업실 편집만. 공연·설치 기능 없음(아래 35~42) |
| 5 | F2:11 UIR-005 | 사용자 원문 | 끌어다 놓기 기본 = 움직이는 방식 옮김, 여러 방식 미리보기 눈에 띄게 | 부분 | `app/preview-ui.tsx`·`loop/preview.ts` 여러 방식 미리보기(규칙 기반) 있음. "장면 그대로 붙이기/연결만" 설정은 못 찾음 |
| 6 | F2:12 UIR-006 | 사용자 원문 | "막 해 봐": 펼치기/주고받기/계속 변해 가기 | 안 됨 | "막 해" 기능·세 방식 선택을 코드에서 못 찾음(짐작) |
| 7 | F2:13 UIR-007 | 사용자 원문 | 공연 중 실행 불가 → 이전 결과 유지 + 조용히 알림, "그 부분만 멈추기" | 안 됨 | 공연 모드·해당 선택지 없음. 막힌 고리는 알림만(`LOOP-FIX-01`) |
| 8 | F2:14 UIR-008 | 사용자 원문 | AI 설명 "조용히/한두 줄 요약 + [자세히]" 선택 | 안 됨 | "자세히" 설정 없음 |
| 9 | F2:15 UIR-009 | 사용자 원문 | "왜 이렇게 됐지": 구조 강조 + AI 설명 + 하나씩 꺼 보기 | 부분 | `app/cause-probe.ts`·Inspector "잠깐 꺼 보기"(CAUSE-PROBE-01, 소리만). 그림·TD 픽셀 → 원인 없음, AI 설명 아님 |
| 10 | F2:16 UIR-010 | 사용자 원문 | 조각 범위: 이 작품·내 보관함·공유 | 부분 | 라이브러리 + 내보내기/가져오기(`loop-ui.tsx:141` JSON). 공유는 파일뿐 |
| 11 | F2:17 UIR-011 | 사용자 원문 | AI가 만든 새 도구는 사용자가 "저장"할 때만 남음 | 구현됨 | `app/skill-tools.tsx:6` "등록·쓰기·버리기 모두 사람이 누름"(AI가 만든 도구 경로는 가짜 AI) |
| 12 | F2:18 UIR-012 | 사용자 원문 | "여기서부터 다시" 비교: 나란히/번갈아, 겹쳐 보기는 제안 | 부분 | `version-tree.tsx`에 나란히·번갈아 듣기. 버전 겹쳐 보기 없음(그림 섞기는 TD/Blender 그림용 `picture-mix-ui.tsx`) |
| 13 | F2:19 UIR-013 | 사용자 원문 | 버튼보다 우클릭 + 단축키 | 구현됨 | `app/context-menu.tsx`, `onContextMenu` 17곳, 단축키 C·L·Ctrl+Z(`App.tsx:583-587`) |
| 14 | F2:20 UIR-014 | 사용자 원문 | 잡기: 화면 버튼·단축키·말로 | 부분 | 버튼·C키 있음, 말로 잡기 없음 |
| 15 | F2:21 UIR-015 | 사용자 원문 | 잡는 길이 그때그때 조절(기본값 있음) | 구현됨 | `App.tsx:137 captureLength`·`readCaptureLength` |
| 16 | F2:22 UIR-016 | 사용자 원문 | 잡힘 표시: 작은 표시/화면 반응/내 귀에만 소리, 상황별 설정 | 안 됨 | 알림 글만 보임, 표시 방식 설정 못 찾음(짐작) |
| 17 | F2:23 UIR-017 | 사용자 원문 | AI가 자동으로 이름, 사용자 수정 | 구현됨 | `app/ai-name.ts`, `autoName`+`nameEdited`(`App.tsx:232`), 이름 고치기 `renameItem` |
| 18 | F2:24 UIR-018 | 사용자 원문 | 라이브러리 + 마우스 올리면 미리보기 창 | 구현됨 | `loop-ui.tsx:211,254-257` `library-hover` |
| 19 | F2:25 UIR-019 | 사용자 원문 | 여러 곳에 꽂은 조각: 기본 따로, 원하면 묶어서 같이 | 부분 | 따로 꽂힘은 있음(짐작). "묶어서 같이 바꾸기"는 못 찾음 |
| 20 | F2:26 UIR-020 | 사용자 원문 | 세기: 우클릭 슬라이더·휠·끌기 | 부분 | 꽂힌 움직임 목록의 슬라이더(`loop-ui.tsx:292-299`). 우클릭 슬라이더·휠은 못 찾음 |
| 21 | F2:27 UIR-021 | 사용자 원문 | 없애기: Ctrl+Z·우클릭 삭제·잠깐 끄기·끌어내서 버리기 | 부분 | Ctrl+Z·Delete·끄기 있음. 끌어내서 버리기 없음 |
| 22 | F2:28 UIR-022 | 사용자 원문 | 노드 기본 이름만, 펼치면 세부 값 | 부분 | CW-208 노드 머리 한 줄. 정본(F3:114)이 지적한 대로 `structure.tsx` Module이 포트 행을 늘 그림 — 이름만 기본인지 화면 확인 필요 |
| 23 | F2:29 UIR-023 | 사용자 원문 | 세부 조정은 TD/Max/Blender로 | 보류·범위 밖 | 문서가 SUPERSEDED_OR_CONFLICT_RECHECK로 표시(7라운드로 바뀜) |
| 24 | F2:30 UIR-024 | 사용자 원문 | 코드 고치기: 노드 안에서·말로 | 부분 | 식 노드(`model/expr.ts`, CW-703)만. 임의 코드 노드는 CODE-NODE-Q 대기(F6:149) |
| 25 | F2:31 UIR-025 | 사용자 원문 | 정리: 직접 배치·자동 정리·묶어 접기·AI 정리 제안 모두 | 부분 | 직접 배치만 확인. 자동 정리·AI 정리 제안 없음 |
| 26 | F2:32 UIR-026 | 사용자 원문 | 연결: 선 끌기·우클릭 대상·단축키+검색·말로 모두 | 부분 | 선 끌기(@xyflow)만. 나머지 셋 못 찾음 |
| 27 | F2:33 UIR-027 | 사용자 원문 | 외부 능력을 우리 프로그램 안에 직접 구현(해석 확인 중) | 보류·범위 밖 | 해석 확인 중 표시. 일부 이식은 있음(`loop/max-to-expr.ts`) |
| 28 | F2:34 UIR-028 | 사용자 원문 | AI 자리: 구조 AI 탭·결과 위 입력창·우클릭 "AI에게 묻기"·음성 | 부분 | "AI 요청" 탭(`App.tsx:652`), 기능 묶음 버튼(`App.tsx:651`). 우클릭 "AI에게 묻기"·음성 없음 |
| 29 | F2:35 UIR-029 | 사용자 원문 | AI 적용: 작은 건 바로/구조 승인/실험 중 바로/설정 가능, 되돌리기·기록 늘 | 구현됨 | `loop/ai-apply-policy.ts` 3가지 설정 + `panels.tsx:12` 사용. 단 AI는 가짜(F6:161) |
| 30 | F2:36 UIR-030 | 사용자 원문 | AI 말투 설정 | 안 됨 | 말투 설정 없음 |
| 31 | F2:37 UIR-031 | 사용자 원문 | 리버스 엔지니어링·나만 쓸 것 | 보류·범위 밖 | 11·12라운드로 바뀜(문서 표시) |
| 32 | F2:38 UIR-032 | 사용자 원문 | 실험/작품 공식 구분 없음, 따로 열기·전환 | 구현됨 | 실험 쪽 열기 `App.tsx:307`(mode 'b'), 버전 나무 |
| 33 | F2:39 UIR-033 | 사용자 원문 | 껐다 켜면 되돌리기 기록 초기화, 목록 보기 가능 | 부분 | 초기화는 맞음(버전 안 실행 취소 기록 저장 안 함 `version-save.ts:1`). 실행 취소 **목록 보기** 화면 못 찾음 |
| 34 | F2:40 UIR-034 | 사용자 원문 | 저장: 자동 저장 + 이름 붙여 저장 + Ctrl+S | 부분 | 자동 저장(`recovery.ts`)·JSON 내려받기(`App.tsx:301`). **Ctrl+S 단축키 없음**(키 처리 `App.tsx:570-595`에 z만), 이름 붙여 저장 못 찾음 |
| 35 | F2:41 UIR-035 | 사용자 원문 | 관객 화면/내 화면, 출력 여러 개 | 안 됨 | 출력 창 코드 없음 |
| 36 | F2:42 UIR-036 | 사용자 원문 | 비상 버튼(설정에서 동작 조합) | 안 됨 | 없음 |
| 37 | F2:43 UIR-037 | 사용자 원문 | MIDI learn(우클릭 후 노브), 말로 | 안 됨 | learn·Web MIDI 없음 |
| 38 | F2:44 UIR-038 | 사용자 원문 | 공연 준비 장면+즉흥, 전시 자동 | 안 됨 | 없음 |
| 39 | F2:45-48 UIR-039~042 | 사용자 원문 | 설치 자동 진행·무인 문제 대응·전부 기록·며칠 변화 | 안 됨 | 해당 코드 없음(재시작·폰 알림·스케줄 검색 결과 없음) |
| 40 | F2:49 UIR-043 | 사용자 원문 | 라이브러리 폴더·태그 | 구현됨 | `loop-ui.tsx:10` `folders/setFolder/setTags` |
| 41 | F2:50 UIR-044 | 사용자 원문 | 찾기: 이름·말로 설명·비슷한 것·최근 순 모두 | 부분 | 이름 검색 `searchItems`. 말로·비슷한 것 없음 |
| 42 | F2:51 UIR-045 | 사용자 원문 | 나중에 배포 | 보류·범위 밖 | 방향만. 제3자 고지 생성은 있음(Q-26, `tools/notices.ts`) |
| 43 | F2:52 UIR-046 | 사용자 원문 | 공유 = 파일 내보내기, 사람 녹음·녹화 기본 제외 | 부분 | 라이브러리 JSON 내보내기만. 카메라·마이크 기록 자체가 없음 |
| 44 | F2:53 UIR-047 | 사용자 원문 | 기록 남기기 사용자 설정(무엇·얼마나) | 안 됨 | 설정 없음 |
| 45 | F2:54 UIR-048 | 사용자 원문 | Blender 코드 쓰지 않고 우리 코드로 | 구현됨 | 앱은 자체 코드. bpy 스크립트만 GPL 표시(`integrations/blender_bridge.py:1` SPDX) — LICENSE-BLENDER-Q 승인과 일치 |
| 46 | F2:55 UIR-049 | 사용자 원문 | 어두운/밝은 설정에서 고름 | 안 됨 | `index.css` `color-scheme: dark` 고정, 테마 설정 없음 |
| 47 | F2:56 UIR-050 | 사용자 원문 | 한국어/영어 설정 전환 | 안 됨 | i18n·영어 전환 없음 |
| 48 | F2:57 UIR-051 | 사용자 원문 | Windows·Mac·Linux | 부분 | Windows 묶기·켜기 CI(`.github/workflows/windows.yml`). Mac은 이슈상 미리보기 묶음만, Linux 배포 묶음 없음 |
| 49 | F2:58 UIR-052 | 사용자 원문 | 내 컴퓨터 AI·인터넷 AI 사용자 선택 | 부분 | 로컬 모델 경로(`ai-routes.ts`, `local-ai-error.ts`, `desktop/local-models.test.cjs`). 인터넷 AI 선택 UI는 확인 못 함(짐작) |
| 50 | F2:59 UIR-053 | 사용자 원문 | 내보내기: 소리·영상·3D·실시간 방송 모두 | 부분 | 소리 WAV만(`app/render-wav.ts`). 영상·3D·방송 없음 |
| 51 | F2:60 UIR-054 | 사용자 원문 | 오디오 인터페이스·카메라·깊이 센서·아두이노 | 부분 | 계약만(`loop/sensor-input.ts`), 장치 연결 없음 |
| 52 | F2:61,70 UIR-055/064 | 사용자 원문 | 시작 화면: AI 추천 또는 랜덤(빈 화면을 바꿈) | 부분 | `StartCard`(`loop-ui.tsx:309`) 랜덤·추천 있음. 추천은 "규칙 기반, 실제 AI 아님"(`loop/start.ts:5`) |
| 53 | F2:71 UIR-065 | 사용자 원문 | 추천 기준: 취향 무관·환경(날씨·센서)·라이브러리 조합 | 부분 | 시각·라이브러리 조합 규칙(`start.ts:216-226`). 날씨·연결된 센서 없음 |
| 54 | F2:72 UIR-066 | 사용자 원문 | 랜덤은 구조부터(노드·연결 매번 다름) | 구현됨 | GROWN-01, `loop/start.ts`, 시험 300 seed(F6:87) |
| 55 | F2:73 UIR-067 | 사용자 원문 | 다시 굴리기·일부만 다시 | 구현됨 | `loop-ui.tsx:360-361`, `App.tsx:353 reroll` |
| 56 | F2:74 UIR-068 | 사용자 원문 | 결과에서 내 손동작을 재료로 잡아 다른 곳에 꽂기 | 부분 | `loop/gesture-control.ts`(CW-805 "기본 노출은 유예" F6:158) |
| 57 | F2:62 UIR-056 | 사용자 원문 | 결과 화면에서 직접 만지기(입자 흩뜨리기·3D 돌리기) | 부분 | 물체 고르기·뜯기(`object-ui.tsx`), 입자 한 번의 힘(`loop/sim-live.ts`, CW-501 PARTIAL). 3D 잡아 돌리기 확인 못 함 |
| 58 | F2:63 UIR-057 | 사용자 원문 | 처음부터 하나로 합쳐진 다매체 작품 | 부분 | UCR-SLICE-01·CW-306(바람→입자→소리) 있음, 매체 범위 좁음 |
| 59 | F2:64 UIR-058 | 사용자 원문 | 소리 미터: 여러 미터, 보고 싶을 때만 | 부분 | `audio-plug-meter`·`sound-ui.tsx` 있음(짐작: 여러 미터 묶음은 아님) |
| 60 | F2:65 UIR-059 | 사용자 원문 | 무거울 때 아무것도 포기하지 않음, 최적화 최대 | 부분 | CW-408 병목 1개(F6:130), 비용 모델 첫 조각 |
| 61 | F2:66 UIR-060 | 사용자 원문 | 무엇을 고품질/가볍게 볼지 설정 | 안 됨 | 미리보기 품질 설정 없음 |
| 62 | F2:67 UIR-061 | 사용자 원문 | 매뉴얼 탭: 작품·노드·사용법·"왜" 설명 모두 | 부분 | `manual-panel.tsx`·`manual-data.ts`. "왜" 설명은 Inspector 쪽 일부 |
| 63 | F2:68 UIR-062 | 사용자 원문 | 확인창은 정말 큰 일에만 | 부분 | 작은 지우기는 확인창 없이 되돌리기 알림(`loop-ui.tsx:120-130`) — 맞음. 작품 전체 삭제·라이브러리 전체 삭제 확인창은 그런 기능 자체를 못 찾음 |
| 64 | F2:69 UIR-063 | 사용자 원문 | 단축키 Ableton/Blender 비슷하게 + 사용자가 바꿈 | 부분 | 고정 단축키뿐, 바꾸기 설정 없음 |
| 65 | F2:75 UIR-069 | 사용자 원문 | 장면 만들기 4가지 | 안 됨 | 장면 기능 없음 |
| 66 | F2:76 UIR-070 | 사용자 원문 | 장면 전환: 즉시·서서히·박자·노브 | 안 됨 | 없음 |
| 67 | F2:77 UIR-071 | 사용자 원문 | 박자·템포 작품마다 켜고 끔 | 부분 | Live 재생 따라가기(`app/transport-follow.ts`) — 켜고 끄기 있음(짐작) |
| 68 | F2:78 UIR-072 | 사용자 원문 | Ableton Link·MIDI 클록 | 부분 | `transport-follow.ts:2` "Link 아님", LOM 10번/초 따라가기. Link·MIDI 클록 없음 |
| 69 | F2:79 UIR-073 | 사용자 원문 | 3D 둘러보기 방식 설정 | 안 됨 | 없음 |
| 70 | F2:80 UIR-074 | 사용자 원문 | 장비 자동 인식 + 입력 목록 | 안 됨 | 없음 |
| 71 | F2:81 UIR-075 | 사용자 원문 | 동시 협업 나중에 | 보류·범위 밖 | 사용자가 "나중에" |
| 72 | F2:82 UIR-076 | 사용자 원문 | 비싼 AI 요청은 물어봄, 남은 사용량 표시 | 안 됨 | 비용 확인·사용량 표시 없음 |
| 73 | F2:83 UIR-077 | 사용자 원문 | 노브 "똑같이 ↔ 매번 새롭게" | 구현됨 | `loop-ui.tsx:299` 슬라이더, `model/types.ts:234`. 뜻은 ASSUMPTION(F6:48) |
| 74 | F2:84 UIR-078 | 사용자 원문 | 관계 잡기 4방식 | 부분 | 관계 포트(`model/relation-ports.ts`, PD-08). 우클릭·말로·AI 찾기 확인 못 함 |
| 75 | F2:85 UIR-079 | 사용자 원문 | 새 도구 요청: 말·예시·손동작·그림 | 부분 | 글 요청만(가짜/로컬 AI). 그림·손동작 요청 없음 |
| 76 | F2:86 UIR-080 | 사용자 원문 | 두 작품 합치기 4방식 | 부분 | `app/merge-ui.tsx`(버전 → 원래 작품 가져오기, Q-11). 라이브러리에서 끌어 합치기·통째 합치기 전부인지 확인 못 함 |
| 77 | F2:87 UIR-081 | 사용자 원문 | 펼친 결과 중 안 고른 것은 끌 때 사라짐, 별표만 남음 | 안 됨 | 별표 기능 없음(검색 "별표·starred" 0) |
| 78 | F2:88 UIR-082 | 사용자 원문 | 원격 확인·조작(폰 앱·웹·다른 컴퓨터) | 안 됨 | 없음 |
| 79 | F2:90 UIR-084 | 사용자 원문 | 잡은 덩어리와 조각 경계 없음, 같은 라이브러리 | 구현됨 | 라이브러리 항목 `kind: 'capture'` 한 저장소(`App.tsx:232-270`), 담긴 것 표시(Q-10) |
| 80 | F2:91 UIR-085 | 사용자 원문 | 버전 보기: 나뭇가지·목록·평소 숨김·우클릭 | 부분 | `version-tree.tsx`(나무), Esc 닫기. 우클릭으로 꺼내기 여부 확인 못 함 |
| 81 | F2:92 UIR-086 | 사용자 원문 | AI가 여러 결과 펼칠 때 클릭한 것만 소리 | 부분 | 버전 듣기는 하나씩(`version-tree.tsx:38`). AI 펼치기 기능 자체가 없음 |
| 82 | F2:93 UIR-087 | 사용자 원문 | 패널 자유 이동·배치 저장("작업용/공연용")·모니터 여러 대 | 부분 | 자유 도킹·떠 있는 패널(`free-panel.tsx`, `dock-model.ts`), 마지막 배치 기억. 이름 붙인 배치 저장·여러 모니터 없음 |
| 83 | F2:94 UIR-088 | 사용자 원문 | 저장 위치 작품마다(내 컴퓨터/클라우드) | 안 됨 | 없음 |
| 84 | F2:95 UIR-089 | 사용자 원문 | 갑자기 꺼짐 → 복구 + 왜 꺼졌는지 | 부분 | 자동 저장 복구(`recovery.ts`, `recovery-ui.tsx`). 꺼진 이유 알림 없음 |
| 85 | F2:89,96 UIR-083/090 | 사용자 원문 | 질문 다시 묻기·프로젝트 파일 확보 | 보류·범위 밖 | 진행 메모, 제품 요구 아님 |
| 86 | F2:100-104 | 운영 규칙 | fixture·Fake SDK 시험만으로 끝 아님, 사용자 체험에 연결 못 하면 완성 금지 | 부분 | 문서들은 등급 구분을 지킴(STATUS_REGISTRY). 위 표처럼 상당수 항목이 아직 없음 → "전체 완성" 아님이 맞음 |

### B. 댓글 색인의 특별주의 (F1)

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 87 | F1:3, 146 | 운영 규칙 | "이 목록만으로 승인·구현 완료 처리 금지", 최신 정정과 옛 제안 혼동 금지 | 구현됨 | 운영 규칙(문서상 준수). 코드 판단 대상 아님 |
| 88 | F1:232 | 사용자 원문(#33 정정 인용) | AI 진입점은 노드/파라미터마다 버튼이 아니라 **의미 있는 기능 묶음** | 구현됨 | `app/ai-groups.ts`(`particle-behavior`·`audio-timbre`), `App.tsx:651` 묶음 버튼 2개 |
| 89 | F1:233 | 승인된 결정(#38/#40) | Result 상시 타임라인·재생 UI 삭제 | 구현됨 | `result-stage.tsx`·`control-bar.tsx`에 재생/정지·타임라인 없음(검색 결과 0, 버전 듣기 버튼만 `version-tree.tsx`) |
| 90 | F1:233 | 승인된 결정 | Structure에 상시 프리뷰 금지 | 구현됨(짐작) | `structure.tsx`에 결과 캔버스·미리보기 없음(검색). 화면 확인은 안 함 |
| 91 | F1:233 | 승인된 결정(CAP-01) | 포착 기본 = 실제 객체/생성 규칙 | 부분 | 물체 고르기 → 만든 노드(CW-500 구현), 입자 쪽만. 그림(MOCK)·TD 픽셀은 원인 없음 |
| 92 | F1:234 | 운영 규칙 | 사용자 원본 22장, 옛 10장 본문을 최종으로 오인 금지 | 구현됨 | `DESIGN_SYSTEM_V1.md`가 22장 브랜치를 참조 |
| 93 | F1:235-236 | 운영 규칙 | 초기 실제 시험을 인정하되 제품 완성과 별개 | 구현됨 | STATUS_REGISTRY 시험 등급 체계(F6:8-17) |

### C. 전면 비주얼 리디자인 정본 (F3)

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 94 | F3:36, 85-87 | 승인된 결정(VISUAL-REDESIGN-01) | "배치랑 시스템만 냅두고 디자인적인 거는 싹 다" 교체 | 부분 | `index.css` 토큰 + `app/design.css`(284줄)가 `workspace.css`(513줄) 위에 덮어씀(DESIGN_SYSTEM_V1). 옛 CSS가 그대로 아래에 남아 "전면 교체"인지는 화면 확인 필요. 링 노브 등은 "이후"(DESIGN_SYSTEM_V1 표) |
| 95 | F3:65 | 승인된 결정 | Result↔Structure, 나란히 50:50 유지 | 구현됨 | `view-preferences.ts:26` `splitRatio: 50` 기본 |
| 96 | F3:66 | 승인된 결정 | Result에 상시 재생/정지·편집 타임라인 금지 | 구현됨 | 89번과 같음 |
| 97 | F3:67 | 승인된 결정 | Structure에 상시 결과 미리보기 구획 금지 | 구현됨(짐작) | 90번과 같음 |
| 98 | F3:69 | 승인된 결정 | 노드 기본 이름 중심 간결, 펼치면 깊은 편집 | 부분 | 22번과 같음 |
| 99 | F3:71 | 승인된 결정 | Inspector Follow/Pinned, 베이스·모듈레이션·자동화·최종값 구분, 정밀 입력 | 부분 | Pinned 검색됨(`inspector.tsx`), ↑↓/Shift 미세/Enter/Esc(`inspector.tsx:48`). 모듈레이션·자동화는 "미연결" 글뿐 |
| 100 | F3:72 | 승인된 결정 | 포착: 직전 N초 소급, 작은 피드백, 세부 선택은 포착 안에서만, 포착 직전 질문 금지 | 부분 | 직전 N초 통째 잡기(`App.tsx:259-261`, 우클릭 보조). 포착 안 시간·공간·스펙트럼 선택 확인 못 함 |
| 101 | F3:73 | 승인된 결정 | 덩어리·조각 한 라이브러리, 폴더·태그·검색·최근·호버·드래그 | 부분 | 40·41·18·79번. 의미·유사도 검색 없음 |
| 102 | F3:74 | 승인된 결정 | Mapping 객체를 보이게, AI가 몰래 매핑 변경 금지 | 구현됨 | 꽂힌 움직임 목록 = 연결 위 Mapping(`loop-ui.tsx:273`), 모든 변경 Undo. AI 쪽 `ai-apply-policy`가 구조 변경은 검토 |
| 103 | F3:75 | 승인된 결정 | 실험: 원본 보호·분기·부분 채택, AI 미학 점수로 정렬·삭제 금지, 미선택 후보 종료 시 소멸/별표 보존 | 부분 | 원본 보호·부분 채택(@core 시험), 미리보기 "순위 매기지 않음"(`preview.ts`). 별표 보존 없음(77번) |
| 104 | F3:76 | 승인된 결정 | AI 상황별 적용 정책, 한 종류 강제 팝업 금지 | 구현됨 | 29번 |
| 105 | F3:78 | 승인된 결정 | 매체 동등, DAW 건반/파형을 전체 기본 구조로 만들지 않기 | 구현됨(짐작) | 매체 색 토큰 6개(`index.css`), DAW식 트랙 UI 없음 |
| 106 | F3:105, 186 | 승인된 결정 | 미구현 엔진을 가짜 미터·가짜 버튼으로 포장 금지 | 구현됨 | MOCK 배지(`App.tsx:608 mock-badge`), "규칙 기반·실제 AI 아님" 표시 다수(`App.tsx:211`, `start.ts:226`) |
| 107 | F3:161-166 | AI 제안·설계 | D-00~D-05 패킷(Windows 1440×900·125% DPI·한영·키보드 검증 등) | 실제 PC 필요 | 코드로 판단 불가. 125% DPI·좁은 dock 실측 기록은 이 조각에 없음 |
| 108 | F3:185 | 승인된 결정 | 회귀 실패: 50:50·패널 구조 임의 변경 | 구현됨 | 95번, 도킹 시험 `e2e/dock.spec.ts` |
| 109 | F3:196-198 | 운영 규칙 | 작은 별도 코드 브랜치, 사용자 승인 없는 main push/merge 금지 | 구현됨(문서상) | 작업 브랜치 claude/pd-00-02-first-artwork. 확인은 git 이력 범위 밖 |
| 110 | F3:207 | 운영 규칙 | 타인 UI 이미지를 배포 자산으로 쓰지 않음 | 구현됨(짐작) | 앱 소스에 레퍼런스 이미지 없음(검색 안 걸림) |

### D. DOMINO-007 변형을 연주하는 악기 (F4) — 문서 스스로 PROVISIONAL-AI-DESIGN / NOT IMPLEMENTED

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 111 | F4:7, 223-225 | AI 제안·설계 | Mutation Event/Transformation Score 전체 | 보류·범위 밖 | "다음 ㄱ"는 세부 구현 승인 아님(F4:7). 코드에 Mutation 개념 없음(`model/history.ts`의 일반 mutation 단어뿐) |
| 112 | F4:65 | AI 제안·설계 | 같은 "바꿔"도 실행 경로(fast/prebuilt/graph mutation)를 정직하게 구분, 준비 안 됐으면 '즉시' 약속 금지 | 부분 | `loop/fast-path.test.ts`, `loop/shadow.ts`(prepare·arm·commit 모델만, CW-402 PARTIAL) |
| 113 | F4:81, 167 | AI 제안·설계 | 역연산이 늘 있다고 가정 금지, 물리 효과는 소급 취소 불가 표시 | 보류·범위 밖 | 물리 장치 출력이 아직 없음 |
| 114 | F4:164, 173 | AI 제안·설계 | 샘플 경로에 LLM·코드 생성·외부 API 금지, 매 노트 LLM에 묻지 않기 | 구현됨(짐작) | 소리는 `audio-engine.ts`·`expr-voice.ts`(AudioWorklet)에서 순수 계산. LLM 호출은 AI 요청 패널 경로뿐 |
| 115 | F4:168 | 승인된 결정(이전 철학) | 위험 출력은 막되 불협화·무질서를 미적으로 나쁘다며 막지 않음 | 부분 | 랜덤이 안 도는 고리도 남김(RANDOM-BROKEN-01), NaN 방어(Q-16). 청력 보호 리미터 이상의 안전 체계는 확인 못 함 |
| 116 | F4:219 | AI 제안·설계 | 'Mutation Instrument' 독립 엔진·전역 화면 추가 금지 | 구현됨 | 그런 엔진·화면 없음 |

### E. 검사·기록 체계 (F5)

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 117 | F5:9 | 운영 규칙 | push 전 `npm run check` = 타입→린트→단위→앱 밖→화면→목록 지킴→기록 | 구현됨 | `app/package.json` scripts.check 순서 그대로 |
| 118 | F5:10 | 승인된 결정(CI-AUTO-Q) | PR·main push만 자동, 새 push면 앞 실행 취소 | 구현됨 | `.github/workflows/check.yml` `on: pull_request / push: [main]`, `cancel-in-progress: true` |
| 119 | F5:28 | 운영 규칙 | 시험 목록 지킴(빠지면 실패) | 구현됨 | `app/tools/test-inventory.ts`, `app/test-inventory.json`(시험 952개 — 문서의 609/614보다 늘었음, 정상 갱신으로 봄) |
| 120 | F5:38 | 운영 규칙 | 커밋 번호 손으로 안 적음, `where.ts <ID>`로 찾음 | 부분 | `app/tools/where.ts` 있음. 단 `where.ts CW-306`(F6:122가 그렇게 찾으라 함)은 커밋 0개 — ID가 코드 주석에만 있고 커밋 메시지에 없음 |
| 121 | F5:50,55 | 운영 규칙 | 가짜 TD는 OP 종류별 아는 파라미터만(모르면 오류) | 구현됨 | `integrations/tests/fake_td.py:16 KNOWN` |
| 122 | F5:57 | 운영 규칙 | from_blender 시험은 진짜 numpy 필요, CI가 numpy==2.2.6 설치, 건너뛰지 않음 | 구현됨 | `check.yml` pip install numpy==2.2.6, `windows.yml:74` |
| 123 | F5:56, F6:17 | 운영 규칙 | loopback 통과를 "TD에서 된다"고 말하지 않음 | 구현됨 | `check.yml` 머리 주석, STATUS_REGISTRY 등급 칸 |
| 124 | F5:70-81 | ASSUMPTION(WAIT-COND-01) | 고정 기다림 대신 조건 기다림, "없음"만 고정+이유 주석 | 부분 | `e2e/wait.ts` `recordedAtLeast·appRuns·timersPass`. 그러나 `waitForTimeout`이 11곳(문서는 5곳 남김) — 대부분 표본 모으기 루프, `loop.spec.ts:1419`의 3초·`bridges.spec.ts:171-172`는 이유 주석이 없음 |
| 125 | F5:127-147 | ASSUMPTION(VCLOCK-01) | 시험마다 page.clock, `@realtime`은 시계 안 깜, `CW_REAL_TIME=1` | 구현됨 | `e2e/fixtures.ts:10-18` |
| 126 | F5:150 | ASSUMPTION(QUICK-TIER-01) | @core 13개 | 구현됨 | `@core` 13곳(loop 4·node-tools 1·smoke 7·views 1), `tools/check-changed.ts` |
| 127 | F5:167-168 | ASSUMPTION | `since.ts`·`passed.ts` | 구현됨 | `app/tools/since.ts`, `passed.ts`, scripts.check 끝 `passed.ts --mark` |
| 128 | F5:114-115 | 승인된 결정(2026-11-07) | Windows 묶기+켜기 시험을 PR마다(D안), Electron 45.2.1 지문 고정, ZIP 3일 | 구현됨 | `.github/workflows/windows.yml:3-19,83,91`, `app/e2e-electron/smoke.spec.ts` |
| 129 | F5:24, 157 | 운영 규칙 | 화면 시험 병렬 안 함, 페이지 나눠 쓰기 안 함(격리) | 구현됨(짐작) | 설정 파일까지 열어 보진 않음 |
| 130 | F5:53 | 운영 규칙 | real-app은 저장소·CI에 없음 → 사용자 Windows 확인 목록 | 실제 PC 필요 | `docs/working/REAL_APP_CHECKLIST.md` 존재. 실제 결과는 사용자 PC에서 봐야 함 |

### F. 상태 등록부 주장 검증 (F6)

| 번호 | 출처 | 종류 | 요구/주장 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 131 | F6:29 | 승인된 결정 | MERGE(loop-b→main) "NOT STARTED(확인 대기)" | 어긋남(문서) | 색인 F1:91 "main 병합 (2026-11-06 07:26 KST, 사용자 승인)" — 등록부 줄이 11-05에 멈춰 있음 |
| 132 | F6:40 vs F6:162 | 승인된 결정 | WIN-BUILD-Q "대기·NOT STARTED"인데 같은 표 끝에 "구현" | 어긋남(문서) | F5:114 11-07 승인·`windows.yml` 존재. 40행이 안 고쳐짐 |
| 133 | F6:112 vs F6:160 | 승인된 결정 | CW-204 "설계만 — LIB-STORE-Q 승인 대기"인데 160행 "LIB-STORE-Q 구현" | 어긋남(문서) | `desktop/library-store.cjs`·`library-store.test.cjs`·`link-token.cjs` 존재 → 112행이 낡음 |
| 134 | F6:25-26 | 승인된 결정(VISUAL-01) | 결과 = 외부 프로그램 실제 결과, MOCK 제거(A6) 대기 | 부분 | TD/Blender 그림 받기(`external-picture.tsx`), MOCK 배지 아직 있음. 실제 TD는 사용자 PC 필요 |
| 135 | F6:27 | 승인된 결정(TD-WRITE) | 우리 공간만·식 잠금·실행 취소 | 실제 PC 필요 | fake-sdk·loopback 시험(`integrations/tests/test_touchdesigner.py`, `desktop/integrations.test.cjs`) 있음. 진짜 TD는 사용자 PC |
| 136 | F6:33-34 | 승인된 결정 | REAL-AUDIO-01·AUDIO-MIX-Q | 구현됨 | `app/audio-engine.ts`, `e2e/audio-real.spec.ts`. 실제 스피커는 사용자 PC |
| 137 | F6:37 | 승인된 결정 | LICENSE-BLENDER-Q 스크립트만 GPL | 구현됨 | SPDX 줄 `integrations/blender_*.py:1` |
| 138 | F6:62-99 | AI 제안·설계(감사 Q 항목) | Q-01~Q-29 각 "구현" 주장 | 구현됨(표본) | 커밋 ID 검색 결과 있음: EXPR-SAFE-01·AUDIO-REAL-01·GROWN-01·EXT-CLOSURE-01·BIND-EDIT-01·MEDIA-CONTRACT-01·LAT-STAGE-01·LOOP-FIX-01·RANDOM-BROKEN-01·CAUSE-PROBE-01 각 1~2커밋. 파일(`cause-probe.ts`, `closure.ts`, `control-graph.ts` 등) 존재. 내용 전부 대조는 안 함 |
| 139 | F6:102-161 | AI 제안·설계(CW 행) | CW-007~CW-806 상태 | 구현됨(파일 존재 확인) | 표가 가리키는 시험 파일 9개(`fast-path`·`shadow`·`perf-model`·`sensor-input`·`p5-capture`·`p6`·`recovery-bounds`·`regression-cw209`·`ucr-slice`.test.ts)와 소스(`skill.ts`·`bindings.ts`·`inverse.ts`·`invent.ts`·`law-variants.ts`·`oscillators.ts`·`gesture-control.ts`·`ai-plan.ts`) 모두 존재. PARTIAL/CONDITIONAL 표시는 정직하게 남아 있음 |
| 140 | F6:122 | AI 제안·설계 | CW-305·306 "찾기: where.ts CW-306" | 부분 | 커밋 메시지에 CW-306 없음(검색 0). 코드 주석(`loop/particles.ts` 등)에만 있음 |
| 141 | F6:161 | 사용자 원문(인터뷰 7라운드) | AI 적용 규칙 "구현(가짜 AI)" | 구현됨 | 29번 |

### G. 외부 프로젝트 원리 학습 (F7) — USER_APPROVED-DIRECTION / 구체 설계 PROVISIONAL / NOT IMPLEMENTED

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 142 | F7:5, 11 | 승인된 결정(방향) | 사용자가 가져온 Max/TD/Blender 프로젝트를 AI가 해부·원리 추출·축적해 새 작품 생성 | 부분 | 살아 있는 TD·Max·Blender 구조 읽기(`loop/td-structure.ts`, `td-structure-view.tsx`), Max 계산 상자 → 우리 식 이식(`loop/max-to-expr.ts`, 모르는 상자는 멈춤). 파일 가져와 해부·지식 축적 경로는 없음 |
| 143 | F7:29, 97 | AI 제안·설계 | 거대한 학습 엔진·새 Skill 시스템 신설 금지, 기존 구조 재사용 | 구현됨 | 별도 엔진 없음, `loop/skill.ts`·`library.ts` 재사용 |
| 144 | F7:42 | AI 제안·설계 | 주장마다 신뢰도 라벨(SOURCE_VERIFIED…), 단일 "AI가 이해함" 배지 금지 | 부분 | 이 라벨 자체는 없음. 비슷한 정직 표시는 있음: 충실도(`loop/fidelity.ts`), Closure "[짐작]"·"확인 안 됨"(EXT-CLOSURE-01) |
| 145 | F7:49-51 | AI 제안·설계 | 원본 읽기 전용·해시 기록, 스크립트 자동 실행은 격리·승인 | 부분 | 외부 원본 안 덮음(TD는 `/cw_probe`·`/cw_versions` 안에만, EXPR-SAFE-01 ast 안전 목록), Lineage 내용 지문(EXT-CLOSURE-01). 가져온 파일 해시 보관은 없음(파일 가져오기 자체가 없음) |
| 146 | F7:111 | AI 제안·설계 | AI만 유일한 인터페이스가 되지 않게 직접 편집 경로 보장 | 구현됨 | 구조 화면·Inspector 직접 편집, CLI 동등성(`tools/equivalence.test.ts`) |
| 147 | F7:173 | AI 제안·설계 | 실물 프로젝트 e2e 전에는 "외부 프로젝트 학습 완료" 표시 금지 | 구현됨 | 그런 표시 없음 |
| 148 | F7:181 | 승인된 결정(DL-065·Blender GPL 미사용) | 외부 앱 코드·바이너리 비허용 복제 금지 | 구현됨(짐작) | 앱에 외부 앱 코드 없음, bpy 스크립트만 GPL |

### H. AI-PRO-01 도구 매트릭스 (F8) — RESEARCH INVENTORY, 승인 아님

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 149 | F8:3, 55 | 운영 규칙 | 목록 29개는 후보일 뿐, 일괄 연결·구매·설치 승인 없음 | 구현됨 | 연동은 Max·TD·Blender·Ableton만(`integrations/`, `integrations/live-max`, `desktop/mcp-hub.cjs`) |
| 150 | F8:83 | AI 제안·설계 | PR #43의 자체 브리지를 새 API 핑계로 없애거나 다시 만들지 않음 | 구현됨 | 브리지 그대로: `desktop/connections.cjs`, `integrations/touchdesigner_*.py`, `blender_bridge.py`, `max_receiver.js`. MCP 허브(`mcp-hub.cjs`, `mcp_hub.py`)는 추가로 붙음 |
| 151 | F8:70 | AI 제안·설계 | 도구 연결 = discovery·버전/스키마 검증·상태 조회·재검증 함께 | 부분 | capability discovery(Q-13/14, `tools/cw.ts capabilities`), 기대값 검사(EXT-ACK-01). 버전/스키마 검증은 확인 못 함 |
| 152 | F8:91 | AI 제안·설계 | 잠정 순서: PR #43 실사용 검증 → TD 파일럿 → Blender/Max 공통 계약 | 보류·범위 밖 | 순서 제안일 뿐 |

## 상태별 개수 (152항목)

| 상태 | 개수 |
|---|---|
| 구현됨 (짐작 표시 포함) | 53 |
| 부분 | 62 |
| 안 됨 | 22 |
| 어긋남 (모두 문서 내부 낡은 줄) | 3 |
| 보류·범위 밖 | 9 |
| 실제 PC 필요 | 3 |

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 안 됨/부분/어긋남, 심각한 순)

1. **공연·설치 쪽 사용자 요구가 통째로 없음** (F2:41-48, 75-78, 88 — UIR-035~042, 069~070, 082): 관객/출력 화면 여러 개, 비상 버튼, 장면 저장·전환, 전시 자동 진행·무인 대응·원격 조작. "모두"라고 답한 1라운드 쓰는 상황(F2:10) 셋 중 둘이 코드에 없음.
2. **"모두"라고 한 조작 경로가 대부분 한 가지뿐** (F2:9, 20, 27, 31-34, 50): MIDI 컨트롤러·MIDI learn·음성 없음. 연결은 선 끌기만(우클릭 대상·단축키+검색·말로 없음), 정리는 직접 배치만(자동 정리·AI 정리 제안 없음), 우클릭 "AI에게 묻기" 없음, 끌어내서 버리기 없음, 말로·비슷한 것 찾기 없음.
3. **설정 요구가 비어 있음** (F2:36, 55-56, 66, 69, 79, 82, 94): 어두운/밝은 테마(`index.css` 어두움 고정), 한국어/영어, AI 말투, 미리보기 품질, 단축키 바꾸기, 3D 둘러보기 방식, AI 비용 확인·남은 사용량, 저장 위치.
4. **저장·되돌리기·버전 요구 일부 빠짐** (F2:39-40, 87, 95): Ctrl+S 없음(키 처리 `App.tsx:570-595`), 이름 붙여 저장 없음, 실행 취소 목록 보기 없음, "막 해 봐" 펼치기와 별표 보존 없음(F3:75 승인 계약에도 들어 있음), 꺼진 이유 알림 없음.
5. **상태 등록부(STATUS_REGISTRY)가 자기 표 안에서 모순** (F6:29, 40/162, 112/160): main 병합(11-06 승인·완료, F1:91)을 아직 NOT STARTED로, WIN-BUILD-Q·LIB-STORE-Q를 "대기"와 "구현"으로 동시에 적음. `where.ts CW-306`도 커밋 0개. 단일 색인이라는 문서가 낡은 줄 때문에 판단을 흐림.

(참고: 시각 리디자인 승인(F3:36)은 `design.css`를 옛 `workspace.css` 위에 덮어쓴 1판이라 "부분". 1440×900·125% DPI·한영 검증(D-04)은 사용자 PC에서 실행본을 봐야 판단 가능.)
