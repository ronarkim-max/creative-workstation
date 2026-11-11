# 2026-11-07 — 기존 마스터/청사진 추가 누락·약기술·최신 정정 충돌 감사

> **목적:** 기존 마스터·PRODUCT_COMPLETION_BLUEPRINT의 범위만으로는 특히 약하게 서술되거나 문서상 분명하지 않았던 실제 사용자 구상·정정·운영 요구를 명시하고, **정확한 출처→담당 PD/CW→개발/수용 조건**을 추가한다. 새 기능 리스트를 형식적으로 늘리는 문서가 아니라 다음 코드 작업에서 빠뜨리지 못하게 만드는 실행 원장이다.

> **정확도 표기:** 아래 항목은 `NEWLY_MAPPED`, `UNDER-SPECIFIED`, `ALREADY_BROADLY_MAPPED BUT NEEDS DETAIL`, `DEFERRED`, `CONFLICT`로 구별한다. GitHub에 원문 위치를 확인하지 못하고 과거 대화 맥락에서 회복한 정보는 **그 사실을 표시**한다. 전수 기록을 독립 검증한 후에만 누락 0을 주장할 수 있다.

## A. 발견·보강한 사용자 구상/정책 15건

| ID | 누락 또는 불충분하게 명시된 내용 | 정확한 원문·근거 | 개발 책임 | 구현 수용 기준 | 상태 |
|---|---|---|---|---|---|
| GAP-001 | 기존 설치된 앱의 제자리 업데이트·변경 파일만 교체 | 이전 사용자 대화 2026-11-06: 매번 Windows ZIP을 다시 다운로드하지 않고 기존 Creative Workstation을 업데이트하고 싶음. GitHub 정본 경로는 아직 확인되지 않아 이번 계획에 사용자 요구 출처로 기록 | PD-14, CW-1001/1003/1002 | 기존 EXE/사용자 프로젝트·Skill·Library 변경 없이 버전/체크섬 확인·변경 부분만 안전하게 교체, 실행 중 교체·실패 롤백, 비공개 repo 인증/토큰 보관이 필요하면 승인. 기존 설치 기반 적용 UX, Windows 실앱 실제 검증 | USER_STATED in prior conversation / repo 미등록였음, 신규 명세화 |
| GAP-002 | AI 진입의 기본 단위는 의미 있는 기능 묶음 | Issue #33 comments 6557897267·6557927113; Issue #7 comment 6558074657. 기존 노드/파라미터마다 상시 AI 버튼과 큰 작업영역 하나의 버튼 모두 사용자가 정정 | PD-02/11, CW-701/903/901 | AI는 음색/움직임 등 실제 존재하는 의미 있는 기능 묶음에서 기본 호출, 더 세부/전역 문맥형도 지원. AI가 볼 수 있는 범위/수정 권한/화면 과밀/Undo 검증. 미승인 임시 분류를 제품 고정 ontology로 만들지 않음 | USER_CORRECTION |
| GAP-003 | TouchDesigner에서 사람이 직접 바꾼 값의 앱 Undo 확대 | docs/working/DECISIONS_CURRENT.md `UNDO-TD-HAND-Q` 및 Issue #7 최신 댓글 6695033247. 현재 수동 TD 변경은 앱 Undo에서 덮지 않는 정책을 유지하라고 함. 나중 확장을 원함 | PD-13/14, CW-103/206/107 | 현행 값 보호 유지. 후속 TD→app user edit capture·시간순 undo·scope·충돌/확인 UX를 실기기에서 연구·사용자 결정 후 구현. 지금 즉시 기존 Undo 동작을 깨뜨리면 안 됨 | USER_STATED FUTURE / DEFERRED |
| GAP-004 | 창작의 세 가지 실행 흐름을 조작 자유로 보존 | 2026-10-21 이전 프로젝트 인터뷰 대화: A 자연 신호가 사용자가 직접 만든 작곡/연주·제어를 조절, B 자연 신호가 사용자 지정 규칙 안에서 패턴/구조 생성, C 여러 요소가 상호작용하며 자율 구조 생성. 기록/승인 상태는 당시 대화 원문과 재대조 필요 | PD-00/01/09/12, CW-303/306/700/800~802/806 | 세 능력이 서로 끊긴 별도 강제 모드가 아니라 같은 graph에서 연속·혼합할 수 있어야 함. A·B·C 사용자 시나리오 각 1개 실제 작품으로 증명, 사용자가 중간에 규칙과 상태를 직접 바꿀 수 있게 | PRIOR DESIGN / DESIGN SOURCE TO CONFIRM |
| GAP-005 | Houdini식 Value Ladder·특수 정밀 조작기 사용처 | docs/archive/07_세부_파라미터_컨트롤_패턴_카탈로그.md; VISUAL_REDESIGN_MASTER_RECORD_20261104.md §6; Issue #47/사용자 사진 COMBFIELD/Hex | PD-10/11, CW-805/905/903 | 정밀 수치/범위/벡터·시간곡선/공간 방향별 컨트롤 비교. 실제 어떤 파라미터에 새 조작기가 적합한지는 그 입력·창작 과제가 생겼을 때 실사용 평가, 모든 값을 Value Ladder/hex 형태로 강제하지 않음 | APPROVED RESEARCH; UI MAPPING DEFERRED G2/G5 |
| GAP-006 | 개발 검사 5분×반복 병목과 전문 앱 임시 테스트의 정식 자산화 | Issue #7 comments 6659116990·6660788433; 2026-11-05 개발 속도 논의: 1.5초 고정 대기 약 56개, 70여개 화면 검사, TD/Blender 임시 스크립트 반복, status 문서 갱신 | PD-14 운영, CW-004/005/009/209 | 지연 테스트부터 measured 최적화, 고정 sleep→실제 상태 ready 확인, 실제 TD/Blender/Max 재현 스크립트를 테스트 저장소에 영속 보관, 영향 범위/전체검사 균형·사용자 철학 원문 검증 생략 금지 | USER_REQUESTED DEV PROCESS |
| GAP-007 | 일반 센서 연결의 부드러운 보간 기본 + Raw 원본 보존 | 사용자 2026-10-21 세부 답변/정정; docs/archive/02_프로토타입_설계명세서_협의용.md § UCR 실시간 경계 및 archive/16~19. Raw Step/Zero Order Hold는 고급 DSP/Max 단계 직접 편집에만 노출 | PD-12, CW-303/307/401/407/905 | 일반 노브/센서→파라미터 변화를 자동 보간하여 매끄럽게, raw timestamps/sample 원본은 보존. 고급 DSP는 hold/step/보간을 명시 선택. 물리 의미가 없는 무단 smoothing/필요한 event edge 손실 금지 | USER_APPROVED DIRECTION (direct conversation) |
| GAP-008 | TouchDesigner 외부 expression 안전 목록 실패 시 값만 넣고 알림 | docs/working/DECISIONS_CURRENT.md `TD-EXPR-Q`; Issue #7 comment 6674875919; PR #52 EXPR-SAFE-01 | PD-13, CW-103/206/207/110 | 안전 AST subset만 실행. 목록 밖 식은 실행하지 않고 현재 값으로 삽입하고 사용자에게 어느 식이 비활성 됐는지 고지; 원래 식은 Library fragment에 보존. 이후 구현/실기기 여부를 최신 코드와 대조 | USER_APPROVED |
| GAP-009 | 랜덤 구조가 실행 불가해도 가끔 보존 | docs/working/DECISIONS_CURRENT.md `RANDOM-BROKEN-Q`; Issue #7 comment 6673573710; PR #52 | PD-09, CW-301/600/802/208 | delay 없는 feedback 등의 invalid 구조를 항상 고치거나 몰래 제거하지 않는다. 일부 실험은 생성된 형태를 보존하고 실행 안 되는 이유·수정 방법을 보여주며 원본·분기 안전 | USER_APPROVED |
| GAP-010 | 개발 대화/철학/원문을 장기 기록으로 수동 중계 없이 동기화하려는 운영 요구 | 2026-10-21 이전 대화: 채팅에서 합의한 원문·변경·정정·결정이 기존 로컬 Work 프로젝트 기억과 GitHub에 안전하게 보존되길 원함. Issue #7/AGENTS.md READ-STAGE-01. 자동 원문 전체 동기화가 이미 동작한다는 증거 없음 | PD-00 운영, CW-001/002/008/009 | 원문 소스 레지스트리(서식·SHA·지위), 새 결정 발생 시 자동 또는 명시적 안전 인계, 중복·초과수집 방지, 누락 탐지. 개인정보/외부 ChatGPT 채팅에 대한 무권한 백그라운드 읽기 불가를 정직하게 표시 | USER_REQUESTED PROCESS / AUTOMATION NOT VERIFIED |
| GAP-011 | AI가 만든 모델/동작을 기존 앱에서 자동으로 이름 붙이고 사용자가 의미·구조 수정 | Issue #40 인터뷰 4/16/19; archive 23~26; DOMINO-001/002 | PD-02/03/10, CW-501/605/700/805 | AI 의미 해석은 사용자의 실제 선택 영역·code provenance를 기반으로 editable metadata로, 이름은 사용자 수정 가능. 새 기술이 사용자 직접 편집 불가능한 블랙박스로 고정되는 것 금지 | REQUIREMENT DETAIL UNDER-SPECIFIED |
| GAP-012 | 외부 전문 앱을 대체/확장하는 자체 AI-first 실행기와 실제 합성 결과를 단계별로 구별 | Issue #40/#7; docs/working/DECISIONS_CURRENT.md COMBINE-01/VISUAL-01; archive 11~15; PR #43/#52/#63 | PD-01/12/13, CW-102/105/110/300~309 | 단순 TD+Blender 두 화면 overlay, 원격 값 전송, CPU Canvas fallback, 브라우저 구동 가능이 곧 전체 독립 창작·하나의 실제 시각 작품이 아님. 실제 그래프와 Pixel/PCM/3D/AI 생성 관계·외부 tool capability를 구분 | IMPORTANT EXISTING GOAL / NOT VERIFIED |
| GAP-013 | 앱 시작 화면·Capture 기본·Result 시간선 정책의 변경 역사 | Issue #40 인터뷰 13→15/16, CAP-01 comment 6600051884; docs/working/DECISIONS_CURRENT.md 2026-11-03 최신, Issue #38/#37 | PD-00/01/03/11, CW-500/502/902/903 | 빈 시작→AI 추천/구조 랜덤 및 이후 시작 카드의 사용자 변경 기록 비교; CAP 기본은 '물체 실제 움직임+생성 규칙', 시간 N초 잡기는 우클릭 보조; Result 상시 timeline/playback 금지, 실제 작품 자연 지속 | USER CORRECTIONS; LATEST SOURCE PRIORITY |
| GAP-014 | 제품 기능 문서와 개발 실행 계획의 상태·승인·추적을 독립 유지 | Issue #7, PR #53, AGENTS/CLAUDE, 사용자 2026-11-06~07 반복 지시 | PD-00/14, CW-001~009/1004 | 설계 원문·요약·현재 구현·검사 증거·미결정 게이트 분리. 설계 있는 모든 항목은 PD/CW/언제·코드·test와 역추적. 설계 원문을 일부 작업 Done 이유로 삭제/기각 금지 | USER REQUESTED PROCESS |
| GAP-015 | 개인 모델·자율 AI 동작/비용/업데이트 정책의 단계 구별 | Issue #2 비용 정책 6544578857; Issue #46; archive/27/28; Issue #40 인터뷰 13/18; 사용자 모델 성능 논의 | PD-02/07/14, CW-207/700~707/1003 | 로컬/클라우드 선택 가능, 추가 종량제/새 설치 승인, 사용자 미학 판단과 AI 자동 코드 적용 영역 분리, 단일 모델 baseline 우선/전문 협업은 성능 입증 때 | USER POLICY + FUTURE SUPPORT |

## B. 최신 결정·기각안·기존 계획 충돌 11건

| ID | 혼동하기 쉬운 내용 | 원문 | 반드시 적용할 현재 해석 |
|---|---|---|---|
| CONF-01 | '창작 재료=현상/관계' 같은 단일 ontology | DL-004/005/006는 기각/정정 | 개별 고정 엔진/전용 모드 추가하지 않고 타입/코드/관계에 열린 모델 |
| CONF-02 | 초기 ‘모든 AI 변경 승인’ | Issue #40 인터뷰 7 및 DL-049~053 | 작은 변경 즉시/큰 구조 승인/급진 실험 즉시+Undo |
| CONF-03 | 사용자 원문을 대신한 Claude 제안/PR Draft | PR #48/#53~59, Decision Timing | PROPOSED를 승인으로 바꾸지 않음, 실제 사용 때 G2~G5 |
| CONF-04 | 그림 Mock 위에서 선택/뜯기/조립했다는 완료 주장 | Issue #40 VISUAL-01/A; PR #43/#52/#63 | 실제 생성 관계/TD OP/Blender object/PCM 기반으로 교체 완료 전 NOT-DONE |
| CONF-05 | UI 22장 레퍼런스의 곧바로 채택 | Issue #44 comment 6600378614; Atlas/MASTER_RECORD | 사용자 제공 이미지=탐색 근거, 최종 스타일·폰트/색·레이아웃 자동 확정 아님 |
| CONF-06 | 사전 결과/구조 레이아웃 훼손 | Issue #37→#38 최신, #45, #40 | Result 기본·Structure 편집·50:50·도킹 유지, 상시 Result 타임라인 금지 |
| CONF-07 | 외부 TD 사람이 편집한 값의 현재 Undo 의미 | DECISIONS_CURRENT UNDO-TD-HAND-Q | 기존 보호 동작 현재 유지, 확장은 사용자 선택·실장비 증명 후 |
| CONF-08 | Blender 소스 사용 금지의 단순화 | Issue #40 인터뷰 12·DECISIONS_CURRENT LICENSE-BLENDER-Q | 본체 clean-room 원칙/배포권, 독립 GPL 스크립트 범위의 사용자 최신 결정 존중 |
| CONF-09 | 실행되지 않는 랜덤 그래프 자동 교정 | RANDOM-BROKEN-Q | 사용자 정한 빈도로 invalid 구조 보존·실행불가 표시, 임의 기능 축소 금지 |
| CONF-10 | 대형 시스템 분류가 곧 기능 10개 추가 | PR #58 CORE_PRUNING, 사용자 반복 지시 | 창작 자유 극대화, UI/개념 복잡도 축소, 3개 Core에 흡수/선택 보류 |
| CONF-11 | 음향/영상/외부의 완벽한 물리적 원자성 | archive 18~20 TIME/LAT | physical timing 실제 계측, output-specific drift/jitter/latency 보정과 한계 표시 |

## C. 실제 구현 계획에 반드시 반영하는 방법

1. 각 GAP 항목은 위 PD/CW의 **완료 기준에 추가되는 조건**이다. 이 파일만 만들었다고 완료가 아님. 해당 CW 시작 때 연결한 Issue 댓글/Archive 섹션/Draft PR FULL 원문을 읽고, 코드/테스트와 불일치하면 다시 단계 분할해 실제 개발한다.
2. **W0~W3(한 작품 AI 제작→직접 선택→실제 해체·재조립)이 최초 최우선**이고, W4 디자인은 W0부터 병행한다. 새 운영/문서 작업 때문에 본체 개발 지연 금지.
3. NEWLY_MAPPED와 미래 보류 기능의 경계는 명시된 결정/실사용 트리거를 존중한다. 앱 자동 업데이터와 대화 자동 기록 같은 항목은 시스템 권한·비공개 저장소·인증/사용자 데이터 안전 설계가 수반되므로 허가 없이 무조건 자동화하지 않는다.
4. 실행 불가 구조 보존·임의 조작기·새 media mapping·AI custom code 모두 직접 편집/원본 보전/창작 자유를 보장. 기존 core 재사용이 가능하면 독립 시스템 신설 금지.
5. 과거 모든 ChatGPT 대화의 원문이 GitHub에 저장돼 있다는 근거는 현재 없다. 사용자가 이미 말한 요구는 가능한 범위에서 역구성했으며 **확실한 출처가 없는 건 없는 것으로 단정하거나 사용자 승인으로 꾸미지 않는다**.
6. 각 GAP/CONF는 연결 PD·CW 소스 원장에 검색 키워드/커밋 SHA/현 코드·검증 상태를 추가한 다음, 해당 작업 PR의 실제 Result/Code/AI/기기 근거로 승인. 신규 ChatGPT/Claude 세션마다 전체 최신 지시 확인.
