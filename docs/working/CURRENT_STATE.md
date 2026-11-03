# CURRENT STATE — 반드시 유지하는 단일 상태 파일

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
