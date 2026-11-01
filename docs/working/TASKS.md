# TASKS — Claude Code가 작은 작업으로 진행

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
- 최신 실행본: outputs/Creative-Workstation-Connect-002/시제품 실행.lnk. #30 실제 연결 포함. 전체 개발 완료 아님; UI 디자인은 임시. push/merge/추가 설치 없음.

## CONNECT-001 (Issue #30)
- [x] 독립 EXE, 실제 로컬 AI 제안/preview/apply/Undo, 범위 검증/오래된 응답 보호.
- [x] Max 전용 패치 실제 수신, Blender 전용 장면 실제 값 왕복과 실패 보존.
- [x] TouchDesigner 실제 수신/저장/재실행 시험, 사용자 시연용 연결 묶음. 상세 CONNECT001.md.
- [ ] 임의 프로젝트 연동, AI 구조/코드 제안 확대, 실제 매체 엔진은 별도 후속 구현. 최종 핵심 설계 미확정 항목은 제안과 승인을 분리.

## 2026-11-01 최신 UI28 체크포인트
- [x] P1 모의 결과·파생값, P2 실제 구조/Inspector/Undo, P3 모의 제안/실험/JSON 화면 연결.
- [x] P4 Work 독립 시험: 162unit+6E2E 및 실제 Windows Chrome 1440/768/390. 단위별 근거와 미구현은 PROTOTYPE.md 및 CURRENT_STATE.md.
- [x] 파일 연속 열기 순서 역전 재현/수정, 로딩 중 편집 보존, 오래된 실패 무시 회귀시험.
- [x] 사용자 시연 피드백 수신: 현재 UI/UX 만족, GitHub 기준 대체로 부합. 현재 외관은 점검용이며 최종 디자인은 추후 별도 작업.
- [ ] T06 성능 목표, T07 Curve/모듈레이션, T08 양방향 관계 세부, T12 전체 키보드 검증 등은 남아 있음. 아래 옛 TODO는 모두 DONE으로 바꾸지 않고 위 완료 부분과 구분한다.

## 인프라 선행 작업 (2026-11-01)
- [x] 무자격증명 check-only bwrap 실행, 의존성 스냅샷 검증, 로컬 중단·출력 보호 구현 및 로컬 시험.
- [x] 원본 앱 격리 check 통과(18 단위 테스트 + 1 E2E). 기존 환경/캐시 재사용, 설치 없음.
- [x] Draft PR #8 제출, Claude 정적 검토 및 Work 재현·독립 시험. 확인된 5개 경우 수정, 81/81 통과. 상세 PR8_REVIEW_FOLLOWUP.md.
- [x] Issue #9 준비 단계 취소/deadline 승인 패키지: Claude 코드/시험 작성, Work 독립 보완/검증. 112/112 및 실제 앱 check 통과, 기존 seal 호환. 상세 INFRA_PREP_001.md.
- [x] Issue #10 제한형 문서1줄 실제E2E: 시험 #11 → 기존 Pro1회 → 격리check exit0 → Draft PR #12 → Work 실제diff검토. 전체130개 사전시험.
- [x] 일반 개발 Task용 manifest bridge/운영 전환(Issue #13 승인, Sonnet 기본). Draft PR #15, 회귀181/181. #14 실제 소스2개 E2E → Draft PR #16 → Work GitHub 독립검토 통과. 활성 Work 조율형 연결 완료, 상시 수신/서비스 제외.
- [ ] 전체 Claude/Issue 파이프라인의 자격증명·egress 통합(별도 결정), GitHub 라벨 취소, 폴링/서비스(별도 승인).
- 상세: `tools/claude-runner/CHECK_STAGE.md`. T03 5개 결정은 2026-11-01 사용자 승인.

> 2026-10-31부터 세부 Task·완료 조건의 정본은 `ROADMAP_UI.md`. 이 파일은 요약 체크리스트.
> 현재: UI-001-T01·T02 DONE → T03 5개 선택 승인 → T03-1 구현/검증(Draft PR #18, 미병합) → T03-2 구현/검증(Draft #21) → T03-3 진행.

## 첫 UI Sprint
- [x] 개발 도구와 버전 확인. 실제 repo 상태·설치 명령·스크립트 기록. (UI-001-T01)
- [x] 기초 UI 앱 생성. 브라우저에서 실행, 테스트/빌드 통과. (UI-001-T01, `app/`)
- [x] 공통 ProjectState/Node/Edge/Selection 모델 구축, 예제 작품 seed. (UI-001-T02)
- [x] 작품/배치/작업공간 분리·schema2·구조검증/시험 이전. (T03-1, Issue #17 / Draft PR #18 미병합)
- [ ] Result View & Structure View 전환/분할, 노드 이동·연결.
- [ ] Inspector: 선택 값과 직접 조작, 모듈레이션/최종값(예시).
- [ ] 결과 요소 선택→관련 노드 구조 강조 / Follow·Pinned.
- [ ] AI 패널: Mock 작업 명령으로 같은 ProjectState 갱신.
- [ ] Undo/Redo 및 1차 실험 분기/원본 비교.
- [ ] 저장/복원(최소 JSON), 기본 접근성/키보드 조작 확인.
- [ ] Playwright 등으로 주요 기능 E2E, build/typecheck, 스크린샷, 사용자 리뷰.
- [ ] 사용자 실제 조작 피드백 수집 후 다음 우선순위 재정렬.

## 아직 하지 않기
- [ ] DSP/3D/GPU 실시간 프로덕션 엔진
- [ ] Laya/Jev/SAM/RAVE 실제 모델 실행/비싼 연동
- [ ] 전문 Max/TouchDesigner/Blender 원본 프로젝트 호환
- [ ] 거대한 자동 다중 AI 워크플로 및 예술성 평가기

매 작업 완료 시 `CURRENT_STATE.md`에 실제 동작 여부, 버그, 다음 작업, Git commit 기록.

- [x] 사용자 승인 의존성(Immer/fast-check) 준비 및 캐시 경로 회귀 검증. OPUS_DEMO_HANDOFF.md.
- [x] T05 분할 비율 조절 및 키보드/문서 Undo 분리 시험. 영속 저장·전환 단축키는 남음.
- [x] DESKTOP001 Windows 포터블 프로그램 패키징과 실제 실행/편집/Undo/파일 왕복/종료 검증. DESKTOP001.md.
