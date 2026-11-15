# Creative Workstation — Claude 실행·ChatGPT 독립 검증 마스터 플랜

> **2026-11-10 ORCA-AUTONOMY-01 사용자 운영 결정:** [Codex 총괄 → Claude 개발 → Codex 독립 검증, 고정 Acceptance Criteria, 사용자 개입 요청 큐 및 명시 무인 모드 규약](https://github.com/ronarkim-max/creative-workstation/blob/claude/pk-00-20-build/docs/working/ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL_20261110.md)과 [단일 사용자 요청 대기열](https://github.com/ronarkim-max/creative-workstation/blob/claude/pk-00-20-build/docs/working/USER_ACTION_QUEUE.md)을 참조. 레퍼런스 파일·사용자 판단 등이 필요하면 큐에 모으고 해당 종속 작업만 보류; 사용자가 무인 모드를 명시한 경우 나머지 안전한 R0~R4 작업은 계속. 원본/권한/비용/미승인 코드 실행/main 병합은 건너뛰지 않으며 구현·검증 없는 PASS 금지. **이 운영 문서 갱신만으로 Orca Run이 자동 설정되거나 실행된 것은 아님.**

**문서 ID:** CW-MASTER-EXEC-20261106  
**작성:** 2026-11-06 KST  
**상태:** AI 작성 실행 계획 초안 / 사용자 작업 지시용. 이 계획이 신규 비용·설치·코드 실행 권한·main 병합 또는 미승인 기능을 자동 승인하지 않음.  
**유형:** 살아 있는 **실행 순서와 검증 게이트** 문서. 개별 결정·현재 상태의 단일 원본(SSOT)을 대체하지 않음.  
**관리 브랜치:** docs/master-execution-plan-20261106; main에 자동 병합하지 않음.

> **2026-11-15 내부 음악 랙 — Chassis 디자인·모듈 대응.** [랙 디자인과 공식 34개 모듈 명세](MUSIC_CHASSIS_RACK_DESIGN_20261115.md). 3단 랙, 직접 조작할 수 있는 모듈 전면, 포트·케이블·기본 버스·스코프의 동작을 우선 재현한다. 첫 동작은 노트 입력부터 실제 패치·소리·저장까지, 이후 대표 전면 6개와 전체 대응표 순으로 진행한다. 기존 스텝 편집기 흐름에서 랙을 열 수 있게 한다.

> **2026-11-15 내부 음악 패칭 — 사용자 정정.** [Bitwig The Grid·Lux Cache Chassis 동작 재현 명세](MUSIC_GRID_CHASSIS_PARITY_20261115.md). Bitwig 비교의 중심은 The Grid다. 최신 #104의 스텝 시퀀서에서 음을 쓰고, 모듈 팔레트·단자·케이블·기본 버스·오디오/노트 입력과 출력을 갖춘 패치를 연결한다. 공식 매뉴얼을 기준으로 구현하고 미상 동작은 레퍼런스 실앱의 입출력으로 확인한다.

> **2026-11-15 내부 음악 제작 v1 — 사용자 확정 범위.** [멀티트랙 스텝 시퀀서 구현 명세](MUSIC_STEP_SEQUENCER_V1_20261115.md) · [음악 모듈 카탈로그와 모듈별 인수 시험](MUSIC_MODULE_CATALOG_V1_20261115.md) · [Chassis·Bitwig 비교 인수와 스텝 시간 계약](MUSIC_SEQUENCER_BENCHMARK_20261115.md) · [음악 모듈 DSP·청취 인수](MUSIC_MODULE_DSP_ACCEPTANCE_20261115.md). 첫 버전 시퀀서는 트랙을 추가할 수 있는 스텝 그리드 한 종류다. Chassis와 Bitwig Stepwise·Note FX·Grid의 음악적 동작을 우선 재현하고, 악기·이펙트·변조·믹서를 실제 재생에 연결한다. **v1 완료는 시퀀서와 v1A·v1B 모듈로 음악을 제작·재생·저장·재열기·WAV 출력할 수 있는 상태**다. UI 마감·경쟁 제품 비교와 20% 목표·상세 부하 및 청취 비교는 후속으로 둔다. Claude는 첫 단계에서 트랙 추가 → 스텝 입력 → FM·원샷 소리 → 저장·재열기를 만든다. 실행은 P3/P4, 기존 DAW 연동은 PD-08A에 연결한다. 제품 기준 R4 #100 및 #102를 확인한 뒤 별도 구현 브랜치에서 작업하며 설계 문서 상태는 구현 전이다.

> **2026-11-10 노드 창작 자율성·실험 확장 연구 (USER-REQUESTED-DOCUMENTATION / PROPOSED):** [열린 노드 창작 실험실 — 관계 자체의 편집, 구조 이식, 자기 변형 그래프, 다매체 피드백, 결과에서 원리 추출, AI·진화 실험](OPEN_ENDED_GRAPH_CREATIVE_EXPERIMENTS_20261110.md). 사용자 핵심 요구는 기존 노드/매체의 기능 목록 안에 갇히지 않고, "이게 연결이 된다고?" 싶은 이종 관계와 예상 밖의 작품을 직접·AI 협업으로 실험하는 것. 상세 문서에 **6개 방향·12개 작품 사례·제약·기존 모듈 매핑·첫 실험 인수 조건**을 기록했다. 그래프/Mapping/Fragment·Closure/Result↔Structure/Branch/Skill/Adapter를 우선 재사용하고, **새 독립 엔진·전용 모드·무제한 자동 그래프 변경을 기본으로 강제하지 않는다.** 현재 CW-ITERATIVE-WHOLE-01의 통합 시연/실행 순서와 모든 기존 승인·보류·기각·안전 게이트를 유지한다. 문서 기록 요청은 기술 명세·코드 변경·비용/설치·main 병합 자동 승인 아님.

> **2026-11-09 최신 사용자 실행 전략 CW-ITERATIVE-WHOLE-01 (USER_APPROVED):** [전체 기능군 동시 성장·통합 시연 우선 순환 개발 계획](ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md). **개별 PK/PD/CW를 번호 순서대로 100% 끝내는 방식이 아니라**, 전체 창작 능력을 대표하는 A~H 기능군을 실제 사용 가능한 첫 경로로 연결하여 통합 시연본(R0/R1)을 만들고 여러 순환(R2~R4)에서 함께 폭·깊이·정밀도·UX를 높인다. **기존 21 PK·16 PD·101 CW와 사용자 원문, 최종 수용 조건은 삭제/축소 금지.** 순서에 관한 기존 지시보다 이 최신 개발 전략이 우선. 테스트·권리·안전 승인 게이트는 유지, UI는 마지막까지 기다리지 않고 병행한다. Claude/Codex 작업 전에 이 문서와 기존 원문 crosswalk를 함께 읽을 것.

> **2026-11-09 상세 실행 정본 / PK-00~PK-20:** [Creative Workstation 의도 보존형 완성 개발 정본](CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) — 기존 GitHub 설계·사용자 정정·구현 결함·공식 기술 근거를 연결한 세부 구현 계약, 코드 수정 대상, 실패 재현과 실제 프로그램 검증, 제품 수용 게이트. **PK-00부터 순차 구현할 때 반드시 이 문서와 기존 PD/CW 원문 추적표를 함께 읽는다.** 기존 101 CW/16 PD·원문/기각/보류 결정은 삭제하거나 대체하지 않는다. 신규 제안은 사용자 승인과 별개이며, 이 링크 자체가 설치·비용·병합·원본 파일 수정 허가는 아니다.

> **2026-11-08 사용자 확정 연동 우선순위 CW-EXT-ROLE-DEDUP:** [외부 창작 도구 역할 분담·중복 연결 정리 — 상세 결정·검증 계획](EXTERNAL_TOOL_ROLE_DEDUP_20261108.md). 기존 Blender/TouchDesigner/Max/MSP/Ableton Live 4종을 기본 유지하고, Houdini(고급 절차적 생성/시뮬레이션)·Unreal(대규모 인터랙티브 3D)·Resolume(공연/VJ·다중 출력)는 고유 가치 입증 시에만 연결한다. 중복 앱은 일반 연동에서 제외하되 연구/특수 요구로 보존. **도구 7개 상시 구동 강제 없음**, 설치/구현/비용/기존 도구 삭제 승인 아님. PD-13에 실행 게이트 지정.

> **2026-11-08 사용자 신규 방향 EPL-01 — 외부 실물 프로젝트 분석→원리·능력 획득→자유 생성:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 사용자가 가져온 Max/TD/Blender 등의 실제 파일을 MCP로 조작하는 수준을 넘어 구조·상태·실행 출력·인과 관계를 조사/실험하고, 지식·Fragment/Closure·Skill·실행 가능한 새 생성기로 축적한다. 이를 다른 작품·매체의 새로운 제작법과 AI의 새 코드/알고리즘 발명에 사용하되 **기존 스킬/앱 기능 목록이 창작 자유의 한계가 되지 않게 한다.** 사용자 목적/방향 승인, 구체 기술 PROVISIONAL, 구현·검증 NOT IMPLEMENTED/NOT VERIFIED. 기존 PD/CW·UCR/Skill Studio/Knowledge/Branch/Result↔Structure를 재사용하며 새 제품 시스템·단계 중복을 강제하지 않는다.

> **2026-11-09 최신 사용자 결정 EPL-OPEN-CORPUS-01:** [비공식 창작자·커뮤니티 실제 프로젝트 수집→실행 분석→재사용 창작 능력 축적 계획](COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md). **사용자 파일 제공을 기다리지 말고**, 인터넷에서 다양한 공개 창작자 Max/Max for Live, Blender, TouchDesigner 작품/모듈의 원본 파일을 합법적으로 찾고 다운로드하여 실제 엔진에서 검증·실험하고 다른 작품에 원리를 이식할 것. 공식 데모/fixture는 보조. PK-13~17·20, EPL-01 및 관련 PD/CW에 적용. 라이선스·실기기 제3자 코드 실행·유료/계정·재배포에는 기존 승인 게이트 적용. 이전 원문과 기각/보류 결정 유지.

> **2026-11-09 외부 전문 AI 스킬 활용 방향:** [Blender 94종·TouchDesigner 19종·Max/MSP·Ableton 전문 스킬 카탈로그 및 skill-aware 조작 정책](EXTERNAL_AI_SKILLS_CATALOG_20261109.md). 사용자가 Blender 94종 스킬 설치 및 네 앱의 기존 MCP 설치를 보고함. AI가 Blender를 실제 조작할 때 관련 스킬을 먼저 찾아 참고한 뒤 **기존 MCP/Blender API로 실행하고 실앱 결과를 검증**한다. TD/Max/Live도 대응 스킬을 선택·검증하되 기존 MCP 중복 설치/변경은 피한다. PD-07·PD-08A·PD-10·PD-13, PK-13~17, CW-100/605/606/700 관련 실행 시 필독. 스킬은 창작 자유의 상한선이나 공개 프로젝트 원리 학습의 대체물이 아니다. 설치/실앱 검증은 별도 기록하고 main 자동 병합·신규 권한을 포함하지 않는다.

# 최상위 실행 개정: PRODUCT-FIRST-COMPLETION-20261107

> **사용자 최신 지시(2026-11-07):** 이 프로그램을 실제로 완성한다. AI가 제작에 참여하고, Result 탭에서 완성된 하나의 작품을 보고, 작품의 실제 구성요소와 생성 원리를 뜯어내고 변형하여 재조립할 수 있어야 한다. 기존 기능이나 단위 테스트를 많이 끝냈다는 것과 이 제품이 완성됐다는 것은 다르다.

**실행 우선순위 규칙:** 이 절이 기존 P0~P11의 순서보다 우선한다. 기존 101개 CW는 유지하여 세부 기술·검증 명세로 활용한다. 새 PD(Product Deliverable)는 실제로 완성해야 하는 사용자 경험의 납품 단위다. CW 확인·기술 연구는 그 PD를 구현하는 데 필요한 만큼 수행하고, 서류·인프라·검사에만 시간을 쓰면서 AI/Result/뜯기/조립 개발을 미루지 않는다.

**실제 현황:** PR #63의 최신 head 23d7a692에서 Web Audio FM, CPU/Canvas 2D 입자, 식·관계 노드, 일부 Closure/Library/Skill과 AI 구조 제안 코드는 보인다. 그러나 실제 AI 모델을 통해 한 작품을 제작하고 그 작품의 실제 소리·영상·3D 구조를 Result에서 자유롭게 해체·조립하여 새 전체 결과를 얻는 경험은 입증되지 않았다. Windows CI와 일부 사용자 TD/Blender 테스트 성공은 인정하지만 실제 제품 전체 수용과 구별한다.

## 완성의 정의: 하나의 살아 있는 작품, AI, 직접 편집, 해체·조립

Result는 단순 Mock 프리뷰, 고정된 와이어 큐브, 오디오 모듈별 개별 창, 외부 프로그램 영상 나열이 아니다. 소리·영상·3D·공간·센서/빛이 하나의 Composition graph·runtime·시간/상태/관계에서 실시간으로 생성된 **하나의 완성된 다매체 작품**을 보는 공간이다. Structure는 그 실제 생성 구조로 내려가는 동등한 편집 View다. 두 View는 같은 소스·수정·Undo/버전·선택을 공유하며 AI/CLI/GUI도 동일한 작품을 바꾼다.

**인수 시험 A — AI로 작품 제작:** 사람이 자연 데이터와 입자 상호작용으로 새로운 시청각 작품을 만들어 달라고 **실제 접근 가능한 모델**에게 요청 → AI가 기존 능력을 찾고 필요한 새 계산/모듈/코드를 생성·검증 → Result에서 실제 장면·오디오·3D/공간 요소가 표현됨 → 사람의 코드/관계 수정이 진짜 결과를 바꿈. 프리셋 랜덤·가짜 LLM 응답·JSON 유효성만으로는 실패.

**인수 시험 B — 결과를 뜯어서 다시 조립:** Result에서 입자·물체·소리의 일부/구간/관계를 선택 → 실제 원인/생성 법칙과 상태·불명확한 부분 조회 → Fragment+Closure로 뜯기 → 노드·코드·상태·바깥 입력·관계를 자유롭게 해체·변형 → 다른 소리/3D/입자/작품에 조립 → 같은 전체 작품의 실제 영상·소리·공간 결과가 바뀜. 원본 보존·Undo·분기·저장·다시 열기 포함. 단순 샘플/그래프 저장, Mock 재생은 실패.

**인수 시험 C — 닫힌 기능 밖의 자유:** 급진 실험에서 AI가 기존 목록 밖 계산법을 창작하고 서로 다른 법칙/상태/관계의 분기를 실제로 실행. 미학 점수로 임의 정렬하지 않는다. 사람은 일부 원리만 채택해 기존 작품에 붙이고 시연한 제스처를 새 도구/Skill로 저장·다른 작품에서 사용한다. 사용자는 AI 없이도 정밀 코드를 수정할 수 있다.

**규칙:** 매체 동등성, 무목적 실험/의도 작품 분리, 특정 모드/템플릿/노드 목록/컨트롤 카탈로그로 한정하지 않기, 실제 code/graph vs baked sample vs AI 추정 정직한 분리, 원본/보안·권한, 실제 사용자 의도 우선. Result의 상시 타임라인 강제 금지. UI 배치/동작의 큰 틀 유지하면서 외관 전면 리디자인.

## COMPLETENESS-SOURCE-GATE-20261107 — 모든 PD·CW 착수 시 의무 출처/누락 검산

> **2026-11-07 최신 사용자 직접 지시:** GitHub에 기록한 모든 설계·의견·정정·기각·원본·Draft PR·DOMINO·22개 사진의 모든 관련 내용을 실제 개발 계획에 포함한다. **매 PD 및 CW는 어떤 자료의 어느 부분을 읽고 구현할지 정한 출처표를 먼저 확인**한다. 빠르게 체크박스를 채우거나 문서 감사만 하는 게 아니라 Result에 살아 있는 완성 작품/실제 AI 제작/해체·변형·재조립/UI·UX의 사용자 행동을 실제 코드와 시험으로 완성할 것.

**Claude 필수 실행 문서 (하나도 생략하지 말 것):**

**인계용 첫 실행 지시문:** [prompts/CLAUDE_FULL_PRODUCT_HANDOFF_20261107.md](../../prompts/CLAUDE_FULL_PRODUCT_HANDOFF_20261107.md) — 다음 Claude Code 세션은 이 파일을 먼저 읽고, 아래 출처를 실제 열어본 후 **W0부터 구현**해야 한다. 이것은 출처/작업 계획만 작성하고 종료하라는 지시가 아니다.

1. [CW_SOURCE_ROUTING_MATRIX_20261107.md](CW_SOURCE_ROUTING_MATRIX_20261107.md) — **PD-00~15 각각 + CW 101개 각각**에 해당 원문 문서·섹션/결정 ID·이슈/PR·미디어·실제로 구현할 결과를 지정. 작업 지시가 PD/CW 번호를 가리키면 반드시 그 행의 자료를 직접 읽는다.
2. [PRODUCT_COMPLETION_BLUEPRINT_20261107.md](PRODUCT_COMPLETION_BLUEPRINT_20261107.md) — 7개 사용자 경험 개발 WAVE + 104개 기존 제품 요구 + 22장 개별 사진 매핑 + 22라운드 인터뷰·DOMINO·전체 101 CW의 제품 수용 단계.
3. [REQUIREMENT_GAP_AND_CONFLICT_AUDIT_20261107.md](REQUIREMENT_GAP_AND_CONFLICT_AUDIT_20261107.md) — **이번에 더 발견한 15개 누락·약기술 요구(GAP-001~015) 및 11개 결정 충돌(CONF-01~011)**, 해당 PD/CW와 실제 인수 조건. 미정·기각안을 신규 기능으로 자동 격상하지 않는다.
4. [GITHUB_SOURCE_INVENTORY_20261107.md](GITHUB_SOURCE_INVENTORY_20261107.md) — main 및 설계/코드/Draft 주요 13개 참조에서 발견한 MD/JSON/PNG **177개 경로**, 실제 source ref·blob과 PR/Issue의 HEAD 및 링크.
5. [ARCHIVE_SECTION_INDEX_20261107.md](ARCHIVE_SECTION_INDEX_20261107.md) — docs/archive **00~28의 원문 파일별 실제 섹션·행 번호**, 기각/채택/연구 배경/결정 계보.
6. [GITHUB_ISSUE_COMMENT_INDEX_20261107.md](GITHUB_ISSUE_COMMENT_INDEX_20261107.md) — **GitHub Issue 32건/댓글 151건** 개별 ID/원문 위치. 오래된 이슈 본문보다 댓글의 최신 사용자 정정 우선할 수 있다.
7. [GITHUB_PR_COMMENT_INDEX_20261107.md](GITHUB_PR_COMMENT_INDEX_20261107.md) — **PR 31건**의 Issue-style 토론 댓글 직접 링크. PR 파일 리뷰·diff·Draft HEAD의 FULL_DESIGN도 별도로 읽는다.
8. [GITHUB_IMPLEMENTATION_AND_PROMPT_INVENTORY_20261107.md](GITHUB_IMPLEMENTATION_AND_PROMPT_INVENTORY_20261107.md) — 코드·도구·AI 세션 지침·테스트/CI 등 **문서 밖 314개 고유 추적 경로**, 현재 branch/배포본과 대조.
9. [GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md](GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md) — **GitHub 전체 36개 브랜치**의 main 대비 사용자 설계·프롬프트·연구 원문 추가/변경 경로와 SHA. 이전 13개 대표 브랜치 인벤토리만 믿고 잔여 브랜치의 문서를 누락하지 않음.
10. [GITHUB_PR_CODE_REVIEW_INDEX_20261107.md](GITHUB_PR_CODE_REVIEW_INDEX_20261107.md) — PR 31건의 inline Code Review 댓글 조사(조회 시점 0건); PR 본문/일반 댓글/changed files·Draft HEAD 추가 확인 필수.

**개발 방법(강제):** ① 첫 결과가 실제로 무엇을 하게 하는지 정의 → ② 해당 PD/CW 원문과 승인/정정/배제된 대안 전문 정독 → ③ 현재 구현 코드/테스트의 실제 한계 확인 → ④ 필요할 때 공식 기술/논문/전문 프로그램 심화조사 → ⑤ 구현(한 작품에서 사용자 행동 완결) → ⑥ 사용자 창작 결과·코드·AI model/PCM/scene·Undo·검증 등급 기록 → ⑦ 새 세부 요구 발견 시 GAP/PD/CW에 연결.

**새로 분명히 된 요구(구현 책임 생략 금지):** 앱 기존 설치본 업데이트(CW-1003), AI의 **의미 있는 기능 묶음 기반 호출**(CW-701), 사람의 TD 수동 변경을 앱에서 Undo하는 미래 계약(CW-103/206, 현 동작 변경 유예), 자연 기반 직접/규칙형/자율 창작 흐름(CW-303/800), 센서의 보간 기본과 raw timestamp 보존(CW-303/407), Value Ladder·특수 컨트롤의 실제 적용 실험(CW-905), 실행 불가 랜덤 구조 보존(CW-600/802), 외부 TD expression 안전 대체 정책(CW-103), TD/Blender 스크립트 영속 자동 시험과 고정 sleep 제거(CW-004/005), 사용자 구상 원문의 지속적인 누락 탐지·동기화(CW-001/009). 각각 위 GAP 원문·최신 권한 정책 참조.

**중요:** 이 자료들은 발견·출처 매핑한 스냅샷이며, 외부 개인 대화·아직 push하지 않은 로컬 파일·미래 생성 댓글까지 전부 열람했다는 거짓 보장이 아니다. Claude는 착수 시 새 source와 최신 수정 사항을 다시 검색하고 빠진 요구를 발견하면 반드시 보강한다. 문서 보강만 하고 본체 개발을 멈추면 실패. 사용자 승인 없는 비용·권한·main 병합은 여전히 금지.

## 구현 순서 — 한 사용자 작품을 끝까지 돌리는 수직 슬라이스

### [ ] PD-00 — 실제 코드 기준선과 첫 작품 시나리오 확정

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-00 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-00) · 관련 자료: VISION, REQ, Archive 22, Archive 23, P3 · 관련 DL: DL-004, DL-005, DL-012, DL-026, DL-027; **필수 GAP:** GAP-017, GAP-031. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **구현:** 실제 브랜치/PR #62·#63에서 Result, UCR, Web Audio FM, sim-live, AI, Fragment, 조합 경로를 읽고 재사용할 코드·연결되지 않은 경로를 식별. 첫 작품: 자연/바람+입자 관계+발진기+실제 시각/공간 객체, 그 안에서 뜯기/조립을 실행할 두 대상과 원본/branch fixture 고정. 코드 작업과 병행.
- **완료 조건:** 실제 화면·PCM·소스·원인·편집/저장 추적이 가능한 하나의 fixture와 첫 변경 커밋. 문서만 만들고 종료하지 말 것.
- **원문과 기존 CW:** CW-007/300~309; Issue #39/#40; archive 22~26.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 사용자 요구 GAP-004/010: 자연 직접 제어·규칙 내 패턴 생성·자율 상호작용의 세 창작 흐름을 같은 작품에서 혼합 가능하게 보존하고, 대화 원문·결정의 지속 기록 요구를 실행 출처에 연결한다.

### [ ] PD-01 — Result에 하나의 실제 완성된 생성 작품 구현

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-01 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-01) · 관련 자료: Archive 14, Archive 15, Archive 21, UCR, P3 · 관련 DL: DL-002, DL-017; **필수 GAP:** GAP-006, GAP-009, GAP-013, GAP-024. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-001, UIR-002, UIR-003, UIR-004, UIR-056, UIR-057, UIR-058, UIR-059 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 현재 실제 Web Audio·CPU 입자를 재사용하되 실제 3D/시각 결과·상호작용/변화와 Composition Runtime을 결합. Result/Structure/Split은 같은 artwork/revision/source/state를 사용; 현재 Mock 큐브·고정 미리보기를 실제 graph-driven 처리로 단계적 대체. GPU backend 및 3D 기술은 공식 비교/필요 실측 후 최선 선택.
- **완료 조건:** 노드·상태·연결·코드 변경이 실제 PCM/영상·3D 상태를 바꾸고 Result에서 한 작품으로 보인다. 고정 Mock이나 별도 demo가 아닌 실제 scene/source가 증거.
- **원문과 기존 CW:** CW-301~309/400/901; UCR 14~15.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 사용자 결정 GAP-012/013: Result의 완성품/외부 실제 합성·원본 생성 인과를 정직하게 구별, 시작 카드·상시 재생/타임라인 금지 등 최신 정정 확인.

### [ ] PD-02 — 실제 AI가 작품 생성·수정

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-02 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-02) · 관련 자료: Archive 08, AIHIST, AIPLAN, AICAP, AIGAP · 관련 DL: DL-006, DL-009, DL-010, DL-013, DL-014, DL-015, DL-018, DL-025, DL-047, DL-048, DL-049, DL-051, DL-053, DL-073; **필수 GAP:** GAP-001, GAP-007, GAP-016, GAP-021, GAP-022, GAP-035, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-027, UIR-028, UIR-029, UIR-030, UIR-052, UIR-053, UIR-054, UIR-055, UIR-065, UIR-066, UIR-067, UIR-068 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 현재 AI panel/CLI/AI plan/local provider를 살려 모델 실제 호출, capability discover→원문 이해→실제 node/graph/code 생성→run→Result 관찰/오류 수정. 최소 한 건은 기존 NodeKind 밖 새 알고리즘이 필요하다. 실제 모델이 없을 때 Mock 테스트와 구별, 승인 없는 API 과금 금지.
- **완료 조건:** 사용자 자연어로 AI가 실제 모델/도구 호출을 거쳐 하나의 다매체 작품과 실행 가능한 소스/구조를 만들고 화면·소리가 실제로 바뀜. 코드가 있더라도 실제 모델 호출 0이면 PARTIAL.
- **원문과 기존 CW:** CW-700~707/800; PR #48/#59; archive 23/27/28.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 사용자 정정 GAP-002/011/015: Issue #33의 AI 기본 진입은 의미 있는 기능 묶음. 새 이름/의미 사용자 수정, 실제 모델·로컬/클라우드/비용·권한 검증.

### [ ] PD-03 — Result에서 구성요소·관계 직접 선택 및 제어

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-03 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-03) · 관련 자료: Archive 24, Archive 26, Issue #40 댓글 6600051884, Visual Master · 관련 DL: DL-008, DL-014, DL-017, DL-034, DL-035; **필수 GAP:** GAP-005, GAP-038. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-056, UIR-057, UIR-058, UIR-059 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 실제 입자/3D 물체/소리 구간/움직임/관계/조건 선택을 source/revision/time과 연결. 먼저 복잡한 구조를 알아야 결과를 고를 수 있는 방식 금지. 순간 상태에 힘을 주는 것과 생성 법칙 변경을 구별. 시점/이벤트/AI 도움/구성요소 목록도 접근 경로.
- **완료 조건:** 결과를 직접 선택해 실제 같은 작품의 원인 node·state·계산식으로 이동하고 변경한 결과를 바로 본다. 선택 불가한 매체나 부분은 정직히 표시.
- **원문과 기존 CW:** CW-500~503/801/805; Issue #40 CAP-01; archive 24/26.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

### [ ] PD-04 — 완성품의 실제 생성 부분 뜯기/해체

- **EPL-01 필독(2026-11-08):** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부 프로젝트의 구조·실행 관측/가설/통제 실험에서 확인한 원리와 특정 출력의 선택 영역을 연결해 해체. CW-503/507/508에 인수 조건 반영.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-04 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-04) · 관련 자료: Archive 25, Archive 26, HANDOFF, DM4, DM5 · 관련 DL: DL-008, DL-019, DL-036, DL-072; **필수 GAP:** GAP-038. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-009, UIR-010, UIR-011, UIR-012, UIR-077, UIR-078, UIR-079, UIR-080 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** Observation/Selection Boundary와 실제 Dependency Cut을 별개로 구현. 소리·영상·3D 객체·관계·상태·event/feedback·새 code를 Fragment+Interface+Bindings+Lineage+Trace로 보존/편집. baked/live slice/reconstructed hypothesis를 구분하고 원본 종속성·누락 state·시간 기록 참조 노출.
- **완료 조건:** 조각을 펼쳐 원래 생성 법칙/입력/상태/매체 연결을 직접 바꾸고 재실행할 수 있다. 움직임 곡선 저장이나 스크린샷만으로 뜯기 완료라고 하지 않는다.
- **원문과 기존 CW:** CW-501~508; Issue #39/#40 CUT/TRAJ; archive 24~26.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

### [ ] PD-05 — 뜯은 조각을 다른 부분과 실제 재조립

- **EPL-01 필독(2026-11-08):** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부 프로젝트에서 추출한 규칙·생성 구조의 Fragment/Closure 이식과 새 계산 원리로의 변형. CW-604/607, 타입·시간·상태·권한과 Lineage 확인.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-05 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-05) · 관련 자료: Archive 25, Archive 16, DM3, DM9, P6 · 관련 DL: DL-072. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-005, UIR-006, UIR-007, UIR-008, UIR-018, UIR-019, UIR-020, UIR-021, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-077, UIR-078, UIR-079, UIR-080, UIR-084, UIR-085, UIR-086 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 조각을 결과나 Structure의 다른 대상·다른 작품·다른 매체에 드래그/명령으로 다시 연결. 필수 포트/속성/상태/타입/단위/time/rate/feedback·원본 링크/독립 복제를 명시하고 여러 방법을 미리 본 후 채택. 인스턴스 개별 편집과 묶어 편집 모두.
- **완료 조건:** 조각을 다른 3D·소리·입자에 연결하고 실제 **전체 작품**의 영상·PCM·구조가 바뀌며 Undo·저장·재열기 성공. Mock 3D 큐브만 움직였다면 미완료.
- **원문과 기존 CW:** CW-504~507/604/804; DOMINO-003; archive 25~26.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

### [ ] PD-06 — 실제 제품 핵심 한 바퀴 사용자 통합 시연

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-06 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-06) · 관련 자료: Archive 23, Archive 25, DOMARCH, P3, P5 · 관련 DL: DL-010, DL-021. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **구현:** PD-01~05가 하나의 사용자 작품/세션에서 진행: AI 생성 또는 직접 제작→Result에서 실제 작품 보기→잡기→원리 해체·변형→다른 대상에 꽂기→원래 전체 결과 재조립→원본과 비교/되돌리기→재저장. 실제 미디어 결과·AI 기록/코드/화면 동시 증명.
- **완료 조건:** UAT-A/B를 사용자 실제 조작 순서로 끝까지 실행한 프로젝트/소리/화면/3D/graph/fragment/Undo 증거. 단위 기능이 분리된 채 있으면 코어 완성 인정 금지.
- **원문과 기존 CW:** CW-306/607/806/1000; archive 23~26.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

### [ ] PD-07 — 새 계산 원리·코드·도구를 AI가 실제 발명/실행

- **EPL-01 필독(2026-11-08):** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부 사례의 제작 원리·알고리즘·반례를 검색/검증하고 부족한 기술을 AI가 실제 코드·노드·시뮬레이션으로 새로 구현. CW-700~705/707; 독립 실행과 직접 편집 증명.

- **새 사용자 도구 계획(2026-11-07):** [MCP·Tripo·vork 통합/기존 계획 변경정본](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §5 P-MCP-00/P-MCP-BLENDER/P-TRIPO/P-VORK. AI tool registry의 단일 의도·권한·실제 결과 검증을 먼저 세우고 Blender MCP와 Tripo를 **짧은 실제 창작 수직 슬라이스**에서 시험한다. MCP의 외부 AI 조작과 독립 앱의 내장 MCP-client 구현/자체 임의 계산 발명은 다르다. 기존 PD-07 핵심 구현 지연 금지. Tripo 서비스 과금·외부 이미지 전송은 사전 승인 — **지금 규칙 'API 종량제 금지'와 부딪혀 BLOCKED-COST**, 앱 내장 AI의 MCP 도구 사용도 새 권한 게이트([개편정본 §9](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md)).

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-07 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-07) · 관련 자료: Archive 08, Archive 13, TECH, AIHIST, AIPLAN · 관련 DL: DL-004, DL-009, DL-018; **필수 GAP:** GAP-007, GAP-022, GAP-031, GAP-035, GAP-036, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **구현:** 현재 제한 수식 언어 이후 필요한 임의 계산/상태형 DSP·GPU/시각/3D 알고리즘의 안전한 sandbox/compile/실행과 사용자 소스 편집. 기존 라이브러리·공식 기술의 차용/변형/비교 후 AI가 코드 작성·실행 오류 관찰·수정. multi-model은 실익 검증 때만.
- **완료 조건:** AI가 실제 novel calculation/관계 제안·실행/교정, 사용자가 코드 한 줄 고쳐 실제 음향·시각 변형, 원본/보안/latency 유지.
- **원문과 기존 CW:** CW-703~707/800; PR #48/#59; CORE A.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

### [ ] PD-08 — 진짜 생성 관계의 매체 간 변환

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-08 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-08) · 관련 자료: DM3, SIX, Archive 16, Archive 17, UCR · 관련 DL: DL-002, DL-005, DL-066, DL-067. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-041 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **구현:** 단순 신호값 복사와 생성 법칙 이식을 구별. 입자 coupling, 지연, feedback, 상태 전이, 조건 이벤트 등을 audio/3D/light/sensor 사이 다른 계산 관계로 재조립. 원래 수학적 특성과 달라진 의미·단위·지연을 검사.
- **완료 조건:** 입자와 발진기 또는 3D가 같은 신호값을 먹는 데 그치지 않고 인과 규칙/상태가 서로 실제로 바뀌고 양방향 가능한 범위 직접 편집.
- **원문과 기존 CW:** CW-307/804/300~309; DOMINO-003; CORE C.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

### [ ] PD-08A — 긴급 Ableton Live·Max 양방향 창작 연동 (PD-08 직후, PD-09 이전)

- **연동 전략 갱신:** [MCP·Tripo·vork 통합 개편정본](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §3/§5 P-ABLETON-MCP/P-MAX-MCP 필독. A0에서 Producer Pal(Live 12.3 일부 제한, M4L+REST/MCP)·windmonarch(AbletonMCP)를 먼저 Windows 실제 Live에서 비교하고 가능한 clip/track/edit 작업은 재사용. 미지원·승인 불가 기능만 소형 M4L/LOM 추가 구현. **MCP는 Live의 sample-accurate/연속 오디오가 아님**: 실시간 MIDI·param·Link·native audio bridge 및 S1 관계 변환 인수는 유지. Max9 구조 편집 MCP 후보도 A6에서 평가하고 기존 OSC 유지.

> **2026-11-07 사용자 직접 우선순위 요청.** 기존 PD-00~15 번호/101개 CW/원문·기각 결정은 보존한다. 이 패킷은 별도 중간 납품이며 기존 **PD-13의 전체 외부 전문 프로그램 심화 연동을 대체하지 않는다.** 구현 방식은 PROPOSED. 현재(2026-11-07 22:40): A1·A2 일부 구현·실앱 일부 확인, S1 첫 조각 가짜 Live까지(PR #65) — UAT-LIVE-01 미실행.

- **실행 정본:** [PD08A_ABLETON_MAX_INTEGRATION_20261107.md](PD08A_ABLETON_MAX_INTEGRATION_20261107.md) — A0~A7 작업 패킷·구조/제약/공식 근거·실제 Live/Max 인수시험(UAT-LIVE-01)을 **반드시 열어** 개발한다.
- **철학 기반 심화 구상:** [PD08A_CREATIVE_INTEGRATION_DEEP_DESIGN_20261107.md](PD08A_CREATIVE_INTEGRATION_DEEP_DESIGN_20261107.md) — S1~S4 창작 사례/단일 외부 포트·원본·추정 구별/Live automation 제어 충돌/실시간 audio 경로 선택 게이트. **PROPOSED**이며 제품 철학 검증 후 채택.
- **필독 원문/기존 코드:** PD-08·PD-13, `CW_SOURCE_ROUTING_MATRIX_20261107.md` PD-08A, archive 16·17·19·20, Issue #40 인터뷰 17라운드, `CONNECT001.md`, `integrations/README.md`, `integrations/max_receiver.js`, `integrations/creative_workstation.maxpat`, PR #61/#65 최신 브랜치 실제 코드. Live 공식 LOM/M4L/Link 확인 후 실앱 검증.
- **사용자 제품 동작:** 우리 그래프의 MIDI·모듈레이션·생성 사운드 → Ableton 악기/클립/Arrangement; Live의 MIDI/clip/파라미터(지원되면 오디오 포함) → 우리 생성 관계; Max 패치와도 실제 양방향 연동. Live에서 클립을 실제 생성·편집하고 재생할 것. **실시간 오디오 왕복은 네이티브 엔진+VST3 DSP 브리지 별도 게이트**, MIDI/control/렌더가 먼저 사용 가능해져도 오디오 완성이라고 오기하지 않는다.
- **실행 순서:** A0 기능/Live 에디션 확인 → A1 Max for Live 양방향 LOM/parameter 연결 → A2 MIDI·Clip/Arrangement·WAV → A3 Live 입력 피드백 → A4 네이티브 VST3 실제 실시간 오디오 → A5 Link/transport/실측 지연 → A6 standalone Max 및 M4L 확장 → A7 사용자 Live/Max 실앱 통합 인수시험. **A1~A3 사용 가능 결과를 가장 먼저** 전달하며 필요 기술 엔진 작업은 병행.
- **안전/제한:** M4L 버전·에디션 제약을 확인. Link는 박자/템포 동기이며 Arrangement song-position 동기 아님. Live/Max 원본 덮어쓰기 금지, 외부 Undo 보장 금지, OSC를 PCM 오디오 전송으로 오인 금지. 원본 저장/타입·timestamp/ACK/재연결/RT/latency·드롭아웃 측정. 
- **완료 조건:** 실제 Windows Live와 Max 9를 써서 UAT-LIVE-01을 실행하고 사용자가 앱→Live→앱→Max→앱→Live를 통해 4마디 MIDI·오디오 클립/모듈레이션/생성 관계의 실제 영향을 청취·확인, 기능별 실제/미구현/부분 구현·복구 범위 기록. 코드·CLI/mock 시험만으로 합격 처리 금지.
- **CW 연결:** CW-100~110(기존 외부 연동), CW-300~309/307/804(진짜 생성 관계), CW-400~408(시간), CW-900~(실제 UI), PD-12(실제 오디오 엔진), PD-13(전문 호환 확장). 기존 구현을 우선 재사용한다. 미완성 세부 조건은 갭으로 등록한다.
- **인계:** Implemented by / Reviewed by / Tested with(실제 Live판본·M4L·Max·오디오) / 남은 제한 및 사용자 승인 대기. 독립 디자인·구현 미완료를 완료로 표시 금지.

### [ ] PD-09 — 급진 실험·분기·A/B·부분 채택

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-09 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-09) · 관련 자료: Archive 10, DM4, DM6, DM8, DM9 · 관련 DL: DL-019, DL-022, DL-056, DL-062, DL-063; **필수 GAP:** GAP-004, GAP-010, GAP-016, GAP-018, GAP-019, GAP-020, GAP-023. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-005, UIR-006, UIR-007, UIR-008, UIR-031, UIR-032, UIR-033, UIR-034, UIR-065, UIR-066, UIR-067, UIR-068, UIR-069, UIR-070, UIR-071, UIR-072, UIR-081, UIR-082, UIR-083, UIR-084, UIR-085, UIR-086 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 무목적 실험에서 취향/대중성 점수 강제 금지, 법칙 자체가 다른 후보·실행 불가 구조도 보존. 의도 중심 작품은 사용자가 보존 조건 정의. Branch Gallery 동기 비교, 결과/관계/코드 일부만 3-way 병합, 실제 상태·외부 effect 충돌 가시화.
- **완료 조건:** 완성된 한 작품을 세 가지 다른 생성법으로 분기, 실제 결과를 비교 후 한 성질만 원본 작품에 가져와 Undo/Redo 가능.
- **원문과 기존 CW:** CW-600~603/802~803; DOMINO-004/006/009; archive 10/23.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 사용자 승인 GAP-009: 자유 실험 구조가 실행 불가여도 가끔 보존하고 정확한 오류/편집 방법 표기(RANDOM-BROKEN-Q).

### [ ] PD-10 — 개인 창작 도구·Skill Studio·AI UI 생성

- **EPL-01 필독(2026-11-08):** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 실제 가져온 프로젝트에서 얻은 원리·작업 절차·관계를 Knowledge/Fragment/Skill/Capability에 각각 적절히 축적. CW-605/606, 스킬 후보/검증/승인/버전 고정 구분.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-10 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-10) · 관련 자료: Archive 08, Archive 09, DM2, Archive 07, Visual Master · 관련 DL: DL-043, DL-044, DL-045, DL-046, DL-057, DL-058, DL-059, DL-060, DL-061; **필수 GAP:** GAP-022, GAP-028, GAP-038. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-009, UIR-010, UIR-011, UIR-012, UIR-018, UIR-019, UIR-020, UIR-021, UIR-077, UIR-078, UIR-079, UIR-080 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 시연/제스처를 재사용 가능한 역할/입출력 가진 Tool·Skill로 변환, AI 초안→격리 테스트→사용자 등록·버전 pin; 작품별 새 조작기/커스텀 노브/제스처·기본 UI 비교/전환/삭제·휴지통. 기존 직접 편집권 유지.
- **완료 조건:** 다른 작품·노드에 새 도구가 실제 재바인딩되고 수정·Undo·되돌리기, AI가 UI 무단 강제 교체하지 않음.
- **원문과 기존 CW:** CW-605/606/805/905; DL-039~046/057~061; DOMINO-002.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 사용자 연구 GAP-005: Value Ladder·특수 정밀 컨트롤의 실제 과제별 성능/조작 실험, 종류를 기능 개수로 무작정 늘리지 않음.

### [ ] PD-11 — 전면 시각 디자인과 실제 창작 UX

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-11 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-11) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Images manifest, UI Research · 관련 DL: DL-028, DL-031, DL-032, DL-033, DL-037, DL-038, DL-039, DL-040, DL-041, DL-042, DL-043, DL-044, DL-045, DL-046, DL-047, DL-054, DL-055; **필수 GAP:** GAP-001, GAP-014, GAP-015, GAP-017, GAP-018, GAP-021, GAP-028, GAP-032, GAP-039. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-041, GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-009, UIR-010, UIR-011, UIR-012, UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-018, UIR-019, UIR-020, UIR-021, UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-027, UIR-028, UIR-029, UIR-030, UIR-048, UIR-049, UIR-050, UIR-051, UIR-060, UIR-061, UIR-062, UIR-063, UIR-064, UIR-073, UIR-074, UIR-075, UIR-076, UIR-087, UIR-088, UIR-089, UIR-090 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 사용자 22장 레퍼런스를 직접 관찰, 기존 Result/Structure/Split, 도킹·패널·Inspector·AI·Library 배치/시스템은 보존, 폰트·색·형태·노브·슬라이더·포트·우클릭·상태 디자인은 전부 교체. PD-01부터 병행 개발, 원본과 실제 앱 화면/조작 비교.
- **완료 조건:** 시안 세 장이 아닌 실제 Windows 앱의 바뀐 전면 디자인, 완성품 보기·뜯기·조립·AI 조작이 더 쉽게 이루어짐.
- **원문과 기존 CW:** CW-900~906; Issue #45/#47; 22 PNG branch.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 원문 GAP-002/005/013 및 사용자 22개 원본: 모든 사진을 실제로 보고, AI 기능 묶음·결과/선택/포착·노브/포트/Library/Mapping 등 UI 전체에 적용, 기존 배치 유지.

### [ ] PD-12 — UCR·실행기·실시간·센서/자연 데이터 확장

- **선택적 연구 게이트:** [MCP·Tripo·vork 통합 개편정본](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §5 P-VORK. vork는 agent-native GPU VFX code/scene renderer **research-preview**로, 지원 GPU·license·성능·기능 제한·안전 확인을 거쳐 특정 오프라인 장면에서만 비교한다. **자체 DSP/GPU/센서/실시간 실행을 대체하거나 PD-12를 지연하는 필수 의존성으로 만들지 않는다.**

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-12 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-12) · 관련 자료: Archive 13, Archive 14, Archive 15, Archive 18, Archive 19 · 관련 DL: DL-025, DL-064, DL-065, DL-066, DL-067, DL-068, DL-069, DL-070, DL-071; **필수 GAP:** GAP-004, GAP-008, GAP-009, GAP-010, GAP-023, GAP-024, GAP-025, GAP-030, GAP-039. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-001, UIR-002, UIR-003, UIR-004, UIR-035, UIR-036, UIR-037, UIR-038, UIR-052, UIR-053, UIR-054, UIR-055, UIR-060, UIR-061, UIR-062, UIR-063, UIR-064, UIR-069, UIR-070, UIR-071, UIR-072, UIR-073, UIR-074, UIR-075, UIR-076 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 한 typed Composition과 audio RT·GPU/video/3D·event/control·sensor/external 전문 executor. Graph→실제 실행 plan, effect/state/time/feedback/latency/CPU/GPU resource, Fast Path와 Shadow Runtime 실제 코드 교체, raw sensor 기록과 재생. 미지원 구조는 저장/수정 가능하며 실행 불가 이유 명시.
- **완료 조건:** 실제 코드를 바꾸면서 안정적으로 시청각 작품 실행; 물리 시간·장치 수치는 실측 근거, 개발 중 임시 Mock을 엔진 완성으로 주장 금지.
- **원문과 기존 CW:** CW-300~408; archive 14~21; Issue #39.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 사용자 승인 GAP-004/007: 직접/규칙기반/자율 네트워크 생성, 일반 센서 입력 기본 보간과 raw timestamp 원본 보전, 고급 DSP Raw Step 분리.

### [ ] PD-13 — 외부 전문 프로그램·호환성·AI 기술자

- **CW-EXT-ROLE-DEDUP 사용자 확정(2026-11-08, 신규 필독):** [외부 창작 도구 역할 분담·중복 연결 정리 — 상세 문서](EXTERNAL_TOOL_ROLE_DEDUP_20261108.md) §1~§8. **기본 유지 4종 = Blender·TouchDesigner·Max/MSP/Jitter·Ableton Live.** **조건부 전문 확장 3종 = Houdini(고급 절차적/시뮬레이션), Unreal Engine(대규모 실시간 인터랙티브 3D), Resolume Arena/Wire(실제 공연 영상 운영·다중 출력).** Bitwig/REAPER/Pd/VCV Rack/Unity/Godot/vvvv/Notch/Isadora/Rhino/Grasshopper/QLab 등은 기본 직접 연동 목록에서 제외하고 연구·특수 작업 시에만 재평가. ossia score는 통합 시간/이벤트 엔진 연구 선례로 유지. **Tripo·vork·이미 승인된 MCP 후보와 그 실험 기록은 이전 정본대로 유지하며 삭제·무효화하지 않음.** 사용자 지시는 *연동 우선순위/중복 경로 정리*이지 신규 설치/유료 라이선스/실제 구현 승인이 아님.
- **PD-13 실행 계획 EXT-ROLE-01→03:** (01) 네 기본 도구의 실제 capability·이미 만든 커넥터·중복 기능 파악, 각 후보 공식 API/포맷·Windows·라이선스·구조 접근/원본·Undo 범위 조사 → (02) **동일한 실제 작품 과제**로 기본 경로와 Houdini·Unreal·Resolume 각각 A/B 비교: 고유 표현·퍼포먼스/지연·편집 가능한 원리·운영비용·복잡성·복구 검증; 차별성 없으면 미연동 유지 → (03) 차별성이 실증된 대상만 **작품별 선택적 어댑터**로 read→edit/create→Result 확인→restore 최소 수직 슬라이스; CW Artwork/UCR/AI capability·외부 충돌·단일 작성자 정책 재사용. 미검증/보류/승인 대기 구분. **PD-00~08A 본체 구현 지연 금지**, PD-12 동기·실시간 경계와 PD-14/15 공연/배포 검증에 연결. 세부 인수 조건은 위 상세 문서 §7 필독.



- **EPL-01 필독(2026-11-08):** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). Max(.maxpat), TouchDesigner(.toe), Blender(.blend) 실물 프로젝트를 파일/공식 앱 API로 수용→구조·상태 관측→사본의 개입 실험→실제 인과 근거 추출. CW-205/207/503/507/508/700. 포맷·외부 라이선스·숨은 상태에 따른 미지원 범위 표시.

- **실행 출처 추가(사용자 2026-11-07 요청):** [MCP·Tripo·vork 통합/중복 개발 조정정본](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §2~§6. **Blender MCP 도입 계획 = 사용자 요청으로 추가 확정**, 커뮤니티 ahujasid와 Blender Foundation Lab의 실제 Windows/Blender 버전·Python 실행 위험 비교 후 채택. **TouchDesigner 공식 TDMCP, Max MCP, Ableton MCP 후보, Tripo 3D 생성(기본 Blender MCP generate_3d), vork 실험 렌더** 평가/연동. 기성 MCP는 AI의 inspect/build/edit용; 기존 OSC·실시간 신호·오디오·UCR 원본·상태/Closure·AI 기술자 UX는 보존. TDMCP 재배포 라이선스, 트리포 비용/데이터 전송, vork source-available/지원 GPU 확인 및 원본 보호·진짜 앱 화면 검증. 각 후보 채택은 실기기 테스트/라이선스/사용자 권한을 거쳐 결정.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-13 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-13) · 관련 자료: Archive 11, Archive 12, Archive 13, Issue #30, Issue #46 · 관련 DL: DL-020, DL-064, DL-073; **필수 GAP:** GAP-002, GAP-003, GAP-005, GAP-006, GAP-011, GAP-012, GAP-013, GAP-027, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-044 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-031, UIR-032, UIR-033, UIR-034 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** TD/Blender/Max 실제 앱의 OP/object/patch·장면·소리/값을 inspect/create/set/observe/Undo 가능한 범위 연결, 안전한 외부 원본/복사본·ACK/재연결. AI의 전문 앱 제작 작업 실제 시험. 자체 엔진을 외부 중계 앱만으로 대체하지 않는다.
- **완료 조건:** 사용자 PC 실제 TD·Blender·Max에서 필요한 각 시나리오 확인, 불가·부분 지원/복구 범위 분리, AI 실제 도구 사용 증거.
- **원문과 기존 CW:** CW-100~110/700~707; Issue #46; PR #48.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 정정 GAP-003/008/012: TD 손수 편집 Undo는 현재 정책 보존+미래 사용자 결정; 외부 expression 안전 목록 실패 시 값만 넣고 알림; 진짜 앱간 원본 구조 합성.

### [ ] PD-14 — 제품화·저장·복구·성능·배포·비교

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-14 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-14) · 관련 자료: Archive 22, Archive 23, Archive 05, Archive 08, REQ · 관련 DL: DL-001, DL-003, DL-007, DL-011, DL-016, DL-023, DL-029, DL-030, DL-037, DL-050, DL-051, DL-052; **필수 GAP:** GAP-020, GAP-021, GAP-026, GAP-027, GAP-029, GAP-032, GAP-033, GAP-034, GAP-037. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043, GAP-044 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-001, UIR-002, UIR-003, UIR-004, UIR-031, UIR-032, UIR-033, UIR-034, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-048, UIR-049, UIR-050, UIR-051, UIR-052, UIR-053, UIR-054, UIR-055, UIR-087, UIR-088, UIR-089, UIR-090 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** Closure·Skill·AI source·Branch·모든 미디어 자산/상태를 실제 저장·재실행/타 PC 이전, 안전/사용성·장시간 음향/렌더/메모리/Windows 패키징, 기존 Max+TD+Blender+AI와 동등한 창작 과제 비교. 실제 사용자 세션 A/B/C.
- **완료 조건:** 첫 사용자가 AI/직접 제작→Result→뜯기→조립→다시 작품→Undo→저장·다시 열기 수행, 전체 품질/누락 검증과 배포 성공.
- **원문과 기존 CW:** CW-200~209/1000~1005; archive 01/22/23.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

- **COMPLETENESS-SOURCE-GATE 추가 필수 확인:** 추가 요구 GAP-001/006/010/014: 사용자 기존 앱 제자리 안전 업데이트(별도 승인/보안 필요), 조건 기반 테스트 대기·TD/Blender 영속 검증 자산, 출처/철학 상시 동기화와 제품 수용 검증.

### [ ] PD-15 — 선택적 확장 — 당장 본체 완료 요건 아님

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [PD-15 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#pd-15) · 관련 자료: DM7, DM8, DM9, DM10, TIMING · 관련 DL: DL-024, DL-053; **필수 GAP:** GAP-026, GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-005, UIR-006, UIR-007, UIR-008, UIR-035, UIR-036, UIR-037, UIR-038, UIR-039, UIR-040, UIR-041, UIR-042, UIR-073, UIR-074, UIR-075, UIR-076, UIR-081, UIR-082, UIR-083 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **구현:** 공연 구조 변형, 전시 무인 운영, 다자 협업, 외부 플러그인, 새 모델·매체·하드웨어, 장기 재현성은 실제 작품 맥락·사용자 승인·계측에서 필요할 때 수행. DOMINO의 가지치기에서 보류한 별도 가능성 지도/현상 Identity Lens/새 contrast 엔진은 일괄 구현하지 않는다.
- **완료 조건:** 선택적 후순위 연구로 보존하되 본체 UAT A/B/C가 완성되기 전 선행 강제 금지.
- **원문과 기존 CW:** CW-1100~1105; DOMINO-007~011.
- **인계:** 구현 파일/커밋/실제 Result 화면·PCM/3D/조각/AI 호출(해당 시)/구조·Undo·테스트와 미검증 사항을 보고한다. 단위 시험 통과만으로 완료 선언 금지.

## EPL-01 — 외부 실물 프로젝트에서 재사용 가능한 창작 능력을 획득하는 실행 연결

**원문과 인수 시험:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 사용자 목표 확정 / 세부 추론·스키마·수용 구현 미확정. 기존 PRODUCT-FIRST와 16 PD·101 CW는 유지하고 이 항목을 해당 개발 작업의 **필독 추가 원문**으로 사용한다. 어떤 파일이든 과거 제작 순서나 예술가의 의도를 완전히 복원할 수 있다고 주장하지 않는다.

| 병행 단계 | 연결되는 기존 납품·작업 | 실제 개발·검증할 내용 |
|---|---|---|
| EPL-0/1 프로젝트 수용·구조 분석 | PD-13, CW-205/207/700 | 원본 파일 읽기 전용 보존·출처·해시·의존성/저작권, 공식 프로그램을 통한 노드·코드·상태 조사, 미지원/불투명 영역 명시 |
| EPL-2 실제 원인 탐구 | PD-04, CW-500/503/507/508, TRAJ | 결과의 특정 시간/영역을 구조와 연결; 사본에서 변수·노드 개입→관측 차이와 재현성·원인 후보 근거 구분 |
| EPL-3 축적·새 작품에 이식 | PD-05/10, CW-504/505/604/605/606 | 지식·Fragment/Closure·Skill 후보·검증된 Capability를 종류별 보존, 버전·권한·Lineage·다른 작품 재적용 |
| EPL-4 의도에 따른 새로운 계산법 개발 | PD-02/07, CW-701~705/707 | 부족한 기능은 AI가 신규 연산·코드/노드로 제작·격리 검증; 사람이 내부 코드를 고쳐 실제 소리/화면 결과 바꾸기 |
| EPL-5 다수 사례 비교·자유 변형 | PD-08/09/14, CW-604/804/806/1000 | 여러 프로젝트 원리의 공통점/반례·매체 간 생성 규칙 변형, 분기·부분 채택·작품 비교 및 실제 유용성 |

**종단간 수용 시험 UAT-EPL-01 (계획, 수행 안 됨):** 실제 TD 또는 Max 프로젝트 1개 수용 → 구조·실행 값 조사 → 흥미로운 출력 부분 선택 → 관련 원인 가설과 사본 통제 개입·비교 → 검증 가능한 원리/조각/스킬 초안 축적 → 다른 작품에 적용 → 새로운 계산 규칙으로 변형 → 사용자가 직접 구조/코드 수정 → 결과·원본 보존/Undo/부분 채택을 실제 앱에서 확인. MCP 연결 성공이나 스킬 설명 생성만으로 완료 선언 금지. 프로젝트/외부 파일의 스크립트 실행은 불신 입력·별도 격리/권한 정책을 적용하고 라이선스/재배포·외부 장비·개인 자료를 보호한다.

## 하위 CW의 실제 배정 순서와 누락 관리

**첫 작업:** PD-00→01→02로 실제 AI와 한 작품 Result를 만든다. PD-03→04→05→06으로 **완성품 선택·원리 분해·실제 재조립을 하나의 사용자 작품에서 끝까지 성공**시킨다. PD-01에 필요한 PD-12의 3D/DSP와 PD-02에 필요한 PD-07의 생성 코드는 즉시 앞당긴다. 디자인 PD-11도 PD-01 직후 병행. PD-07~10은 열려 있는 창작의 폭을 넓히고, PD-12~14는 해당 핵심에 필요한 기반을 병행·심화한다. PD-15는 필수 완료 숫자에서 제외.

**모든 구상 연결 규칙:** 아래 원문 및 각 CW 관련 Issue·PR·Draft/DOMINO FULL_DESIGN을 다시 직접 읽고 요구 하나마다 **원문 링크/결정 상태 → PD/CW 책임 → 실제 코드 → 실제 검증 또는 G2~G5 유예**를 남긴다. 기존 원문·기각안은 원본 보존. 담당이 없는 항목은 REQUIREMENT-GAP으로 계획에 다시 반영. 사용자가 설계한 아이디어와 AI가 제안한 미승인 설계를 구분하고, 과거 가설은 최신 사용자 결정을 덮지 않는다.

| 원본 archive | 책임 분야와 연결 PD |
|---|---|
| 00 | 인계와 DL-039~073 후속 결정: PD 전체 |
| 01 | 창작 병목·제품 철학·두 흐름·차별성: PD-00/02/09/14 |
| 02 | 프로토타입·CLI/API·UI 승인/보류의 상세 계약: PD 전체 |
| 03 | DL-001~073 결정/정정/기각 연대기: PD 전체 |
| 04 | 구현 vs 계획·QA/UX 검증: PD-00/06/14 |
| 05 | 공식 매뉴얼·전문 툴·신호/UX 선례: PD-02/07/12/13 |
| 06 | 비정형 조작과 제스처: PD-03/10/11 |
| 07 | 세밀 노브·슬라이더·숫자/XY 후보: PD-10/11 |
| 08 | 기본/사용자/AI Skill·AI-friendly CLI/코드: PD-02/10 |
| 09 | Skill Studio·검증·버전: PD-10/14 |
| 10 | 실험 A/B·부분 채택·충돌: PD-09 |
| 11 | 외부 호환성과 자율성 실제 범위: PD-13/14 |
| 12 | Max/TD 외부 의존 실패 대비 자체 엔진: PD-12/13 |
| 13 | DL-065 ArtCraft식 clean-room 독립 실행기: PD-01/12 |
| 14 | typed audio/GPU/Event/Sensor 실행: PD-01/12 |
| 15 | UCR 한 작품·저지연·결과 편집: PD-01/12 |
| 16 | 스마트 연결·unit/time/rate 변환: PD-05/08/12 |
| 17 | 다중 모듈레이션/자동화/합성 정책: PD-08/12 |
| 18 | Fast Path·Shadow·AI/사용자 동시 편집: PD-02/12 |
| 19 | 적용 시점·cue/beat/공통 시간: PD-05/12 |
| 20 | 지연 실측·오디오 loopback/photodiode: PD-12/14 |
| 21 | 실행계획 compiler·CPU↔GPU 최적화: PD-12/14 |
| 22 | 존재 목적·CREATIVE-01·진짜 성공 시연: PD 전체 |
| 23 | 생성→발견→원리·창작법 전환·두 흐름: PD-00~10 |
| 24 | 포착/원리 조사/도구화: PD-03/04/10 |
| 25 | 원본 해체/Fragment/실제 재조립: PD-04/05/06 |
| 26 | 자유 선택식/Observation vs Dependency Cut: PD-03/04/05 |
| 27 | Laya/Jev/비LLM 협업 AI 기술 후보: PD-02/07 |
| 28 | 전문 모델 포트폴리오/단일 baseline: PD-02/07 |

**Issue #40 인터뷰 22라운드 전부:** 라운드 1~3(매체/입력/AI/원인/이식/미리보기)→PD-01~05/13, 4~6(포착/라이브러리/조각/구조 조작)→PD-03~05/11, 7~8(AI 위험/자동 적용·직접 제어)→PD-02/07, 9~12(공연/전시/보관/공유/배포)→PD-14/15, 13~16(시작/AI/Result/직접 조작)→PD-01~03/09, 17~22(시간/3D/관계/조립/장치/세부 요구)→PD-03~05/08/12~14. **이 표는 라운드 전문을 다시 읽을 때의 길잡이이며 세부 요구 전수 매핑 완료 증거가 아니다.** Issue #39/#40 본문과 댓글, Issue #7/#45/#46/#47, PR #48/#50/#53/#58/#59 및 최신 구현 PR #62/#63에서 최신 정정과 기술 가능성을 대조한다.

**DOMINO FULL_DESIGN 보존/연결:** #51의 001 Intent grounding→PD-02/03, 002 Demonstration→Tool→PD-10, 003 Cross-media semantic transfer→PD-05/08; #54의 004 Counterfactual→PD-04/09와 005 Inverse creative design→PD-04/07; #55의 006 Generative possibility space는 독립 모드 금지·PD-09에 흡수; #56의 007 Transformation as Instrument는 PD-15 선택적; #57의 008 Creative temporality는 PD-12 TIME-01; #58의 009 Temporal branch weaving은 PD-09, 010 Phenomenon identity는 PD-04/05 Lineage/증거, CORE 3개 활성 + 별도 시스템 가지치기; #59의 6개 심화 제안은 PD-02/04/07/08/10에 흡수. **별도 Draft 브랜치에서 원문 전문을 열어야 한다.** DOMINO-011 관련 대비/확장은 가지치기 문서에서 독립 contrast 엔진으로 만들지 말라고 정리된 영역이므로 원본 출처를 별도 확인 후 PD-15에서 필요 시 취급.

**각 PD의 실패 조건:** 마스터에 체크해도 사용자가 작품을 만들고 뜯고 조립하지 못하면 해당 PD는 미완료. AI 모델 호출 없이 가짜 응답만; 프리셋/Mock을 완성 작품이라고 표현; 결과 선택 없이 내부 노드만 수동 편집; 조각을 저장만 하고 재실행/재조립하지 않음; output mix만으로 생성 원리 이식 주장; GitHub CI와 Windows exe 켜기만으로 사용자 실제 창작 완성 선언 — 모두 금지.

### Claude에게 바로 전달할 실행 명령

PR #61의 MASTER_EXECUTION_PLAN_20261106.md를 최신 버전으로 읽고, 상단 PRODUCT-FIRST-COMPLETION-20261107에 따라 **PD-00~06을 먼저 실제 구현**하라. 재고 조사 문서만 만들지 말고 현재 PR #63 코드에서 기능을 재사용해 AI가 실제로 만든 한 작품을 Result에서 보여 주고, 해당 작품의 실제 소리/3D/움직임/원리를 뜯어 다른 구성요소에 다시 조립해 새 실제 결과를 얻는 통합 경험을 개발하라. 각 PD가 필요로 하는 CW, 외부 기술·원문 조사와 테스트를 구현 과정에 결합해라. 설계는 Issue/PR/Draft/DOMINO FULL_DESIGN과 사용자 승인·기각된 안을 읽고 철학을 준수해 선택하며, 배제할 기능을 사용자 몰래 폐기하지 마라. 매 작은 PR에는 코드/Result 실제 영상/PCM/3D/fragment/AI 실제 호출(해당 시)과 검증 증거를 제출하라. 승인 없는 main 병합·유료 API·사용자 원본 파일 변경은 하지 마라. 설계/새 창작 코어는 Opus High, 명세가 결정된 실구현·테스트는 Sonnet Medium. **사용자가 직접 창작할 수 있는 제품이 완성되기 전 '마스터 플랜 완료'라는 표현을 쓰지 마라.**

---

> **2026-11-07 최신 사용자 지시 — 제품 완성 중심 실행 우선순위(이 마스터의 필수 상위 오버레이):** [**PRODUCT_COMPLETION_BLUEPRINT_20261107.md**](PRODUCT_COMPLETION_BLUEPRINT_20261107.md)를 **이 문서의 CW 수행 순서에 앞서** 읽고 적용한다. 본문 P0~P11은 분류/원자 요구와 테스트·승인 조건을 보존하지만, **P0/P1/P2 감사·인프라를 일괄 선행하고 P9 디자인을 마지막에 밀어 두는 기계적 진행은 금지**한다. 핵심 창작 경험은 **실제 한 완성품 Result → 실제 AI 알고리즘/작품 생성 → 직접 대상/관계 선택·원인 추적 → Closure 해체·변형 → 다른 매체/작품 재조립 → 분기·부분 채택·재창작**이며 이 경험을 실현하는 기술·UI/UX·외관을 **각 수직 슬라이스에서 함께 개발**한다. 별도 청사진은 **7개 WAVE, 사용자 구상 104항목, 제공 사진 22장 각각, 인터뷰 22라운드, archive 00~28, DOMINO/Draft PR 출처, 기존 101개 CW 전수 연결**을 포함한다. **작업할 게 많으므로 검토 서류만 작성하고 실제 개발을 종료하는 것은 실패**다. 필수 실제 사용자 작품 시나리오를 통과하지 않은 CW 그룹/마스터 '전체 완료' 선언 금지. 사용자 직접승인·권한·비용·main 병합 제한은 그대로 유지.

## FULL-DECISION-ROUND-LEDGER-20261107 — 73개 결정 ID와 22개 인터뷰 라운드별 추적

이 표는 초기 사용자 구상 전체의 **누락 방지 색인**이다. 과거 archive/03에 있는 DL-001~063 및 DL-065~073 원문 표제 **72개**, archive/00에서 확인한 DL-064를 합쳐 **73개의 결정 ID**를 각각 연결했다. 표제의 APPROVED/REJECTED/DEFERRED는 **당시 원문 상태**이며, 최신 Issue #39/#40 본문·22라운드·후속 사용자 댓글과 Draft PR의 정정을 읽고 최종 상태를 다시 평가해야 한다. PD 연결이 곧 모든 요구가 구현됐다는 뜻이 아니다. 각 PD의 하위 CW·실제 코드·테스트와 연결되지 않으면 REQUIREMENT-GAP으로 후속 명세화한다.

### 의사결정 73개 제목별 추적

| 결정 ID | 당시 원문 의제 및 결정 상태 | 담당 제품 PD | 원문 |
|---|---|---|---|
| DL-001 | Max 중복에 대한 문제 제기 — APPROVED-PRINCIPLE | PD-00/09/14 | archive/03, DL-001 |
| DL-002 | 매체의 경계 없는 예술 — APPROVED-PRINCIPLE | PD-00/09/14 | archive/03, DL-002 |
| DL-003 | 독보적 제품 가치 요구 — APPROVED-PRINCIPLE | PD-00/09/14 | archive/03, DL-003 |
| DL-004 | '현상/세계'가 기본 창작 단위라는 제안 — REJECTED | PD-00/09/14 | archive/03, DL-004 |
| DL-005 | '관계'를 최상위 창작 단위로 둔 제안 — REJECTED / OPEN | PD-00/09/14 | archive/03, DL-005 |
| DL-006 | 언어·번역 손실 가설 — CORRECTED / REJECTED as product identity | PD-00/09/14 | archive/03, DL-006 |
| DL-007 | 열린 질문·독립적 반론 방식 — APPROVED-PRINCIPLE | PD-00/09/14 | archive/03, DL-007 |
| DL-008 | 인간 직접 편집의 보장 — APPROVED-PRINCIPLE | PD-02/07/09/14 | archive/03, DL-008 |
| DL-009 | AI의 비대칭적 기술 권한 — APPROVED-PRINCIPLE | PD-02/07/09/14 | archive/03, DL-009 |
| DL-010 | AI 협업 루프 — APPROVED-PRINCIPLE | PD-02/07/09/14 | archive/03, DL-010 |
| DL-011 | 기능이 무제한일 때 프로그램이 필요한가 — OPEN (상위 논점) | PD-02/07/09/14 | archive/03, DL-011 |
| DL-012 | 50시간 구현, 초기 의도 휘발과 숙련 분산 — APPROVED-PRINCIPLE | PD-02/07/09/14 | archive/03, DL-012 |
| DL-013 | 아이디어는 불완전하고 비언어적일 수 있다 — APPROVED-PRINCIPLE | PD-02/07/09/14 | archive/03, DL-013 |
| DL-014 | 참조 기반 인간-AI 소통 — APPROVED-DIRECTION / OPEN details | PD-02/07/09/14 | archive/03, DL-014 |
| DL-015 | Command Center 구상 — APPROVED-DIRECTION | PD-02/07/09/14 | archive/03, DL-015 |
| DL-016 | ossia score 등 경쟁 도구 비교 — APPROVED-PRINCIPLE | PD-02/07/09/14 | archive/03, DL-016 |
| DL-017 | 통합 최종 결과물에서 수정 — APPROVED-DIRECTION | PD-01~10 | archive/03, DL-017 |
| DL-018 | AI가 아니었다면 어려운 새로운 창작 방식 — APPROVED-DIRECTION | PD-01~10 | archive/03, DL-018 |
| DL-019 | AI의 우연에서 소재 포착 — APPROVED-DIRECTION | PD-01~10 | archive/03, DL-019 |
| DL-020 | 기존 전문 도구로 원본 수정 — APPROVED-DIRECTION | PD-01~10 | archive/03, DL-020 |
| DL-021 | 창작 방법론의 통합 설명 — APPROVED-DIRECTION | PD-01~10 | archive/03, DL-021 |
| DL-022 | AI 실험과 의도 중심 작품 제작을 분리·병행 — APPROVED-PRINCIPLE | PD-01~10 | archive/03, DL-022 |
| DL-023 | 연구 보고서로 전체 과정을 기록 — APPROVED-DIRECTION | PD-01~10 | archive/03, DL-023 |
| DL-024 | Claude 24단계 프롬프트 패키지 — DEFERRED | PD-00/11/14 | archive/03, DL-024 |
| DL-025 | AI-friendly CLI와 공통 API — APPROVED-DIRECTION | PD-00/11/14 | archive/03, DL-025 |
| DL-026 | '먼저 프로토타입'으로 전환 — APPROVED-DIRECTION | PD-00/11/14 | archive/03, DL-026 |
| DL-027 | '코드부터 만들자'는 선행 선언의 교정 — CORRECTED | PD-00/11/14 | archive/03, DL-027 |
| DL-028 | 중앙 미리보기·좌/우 패널 와이어프레임 — OPEN / NOT APPROVED | PD-00/11/14 | archive/03, DL-028 |
| DL-029 | 새 대화의 맥락 손실 관리 — APPROVED-DIRECTION | PD-00/11/14 | archive/03, DL-029 |
| DL-030 | 연구·설계·결정·구현 네 문서 분리 — APPROVED-DIRECTION | PD-00/11/14 | archive/03, DL-030 |
| DL-031 | 결과/구조 View 전환 — APPROVED-DIRECTION | PD-01/03/04/11 | archive/03, DL-031 |
| DL-032 | 가변 도킹·듀얼 모니터 및 화면별 표시 선택 — APPROVED-DIRECTION | PD-01/03/04/11 | archive/03, DL-032 |
| DL-033 | Follow Selection과 Pinned 패널 — APPROVED-DIRECTION | PD-01/03/04/11 | archive/03, DL-033 |
| DL-034 | 관련 구조의 점진적 확장 — APPROVED-DIRECTION | PD-01/03/04/11 | archive/03, DL-034 |
| DL-035 | 비시각적 대상의 복수 탐색 경로 — APPROVED-DIRECTION | PD-01/03/04/11 | archive/03, DL-035 |
| DL-036 | 모호한 결과의 다중 원인 탐색 — APPROVED-DIRECTION | PD-01/03/04/11 | archive/03, DL-036 |
| DL-037 | 공식 전문도구 매뉴얼 중심 공동설계 — APPROVED-PRINCIPLE | PD-01/03/04/11 | archive/03, DL-037 |
| DL-038 | 모호한 클릭 UX의 최소 간섭 기본안 — RESEARCH-HYPOTHESIS (미승인) | PD-01/03/04/11 | archive/03, DL-038 |
| DL-039 | 혼합형 직접 편집 인터페이스(C안) — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-039 |
| DL-040 | 기본 조작기 최소 표시 후 단계적 확장 — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-040 |
| DL-041 | 대상별 기본 조작기 + 마지막 조작기 기억 + 선택적 AI 추천 — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-041 |
| DL-042 | 대상 유형·작업 공간별 마지막 도구 기억 및 구현 가능성 병행 검토 — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-042 |
| DL-043 | 기능 스키마 기반 기본 UI + AI 전용 UI 확장 — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-043 |
| DL-044 | AI 특수 UI 미리보기 + 기존 UI와 선택 비교 — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-044 |
| DL-045 | 복수 편집 UI 유지·선택 전환 및 삭제 기능 — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-045 |
| DL-046 | 작품별 제거 및 공용 라이브러리 삭제를 모두 제공, 휴지통 복원 — APPROVED-DIRECTION (2026-10-29) | PD-03/10/11 | archive/03, DL-046 |
| DL-047 | 전역 AI 협업 패널 + 맥락형 AI 호출 병행 — APPROVED-DIRECTION (2026-10-29) | PD-02/07/11/15 | archive/03, DL-047 |
| DL-048 | 연결된 구조는 넓게 조회하되 수정 권한은 명확하게 제한 — APPROVED-DIRECTION (2026-10-29) | PD-02/07/11/15 | archive/03, DL-048 |
| DL-049 | 위험도 기반 AI 변경 승인 채택 — APPROVED-DIRECTION (2026-10-29) | PD-02/07/11/15 | archive/03, DL-049 |
| DL-050 | 설계 대안·선례의 적극적 발굴 및 교차 적용 제안 의무 — APPROVED-PRINCIPLE (2026-10-29) | PD-02/07/11/15 | archive/03, DL-050 |
| DL-051 | 다층 실행 정책(D) + 사용자별 자율성 설정(E) — APPROVED-DIRECTION (2026-10-29) | PD-02/07/11/15 | archive/03, DL-051 |
| DL-052 | 공식 매뉴얼 조사 대상의 적극적 확대·비교 레지스터 — APPROVED-PRINCIPLE (2026-10-29) | PD-02/07/11/15 | archive/03, DL-052 |
| DL-053 | AI 자율성 설정 UX(D) + 공연·전시 운영 보호층(E) — APPROVED-DIRECTION (2026-10-29) | PD-02/07/11/15 | archive/03, DL-053 |
| DL-054 | 비정형 창작 컨트롤·제스처 인터페이스 대규모 비교 조사 요청 — APPROVED-RESEARCH / DEFERRED DESIGN (2026-10-29) | PD-10/11 | archive/03, DL-054 |
| DL-055 | 작은 노브/슬라이더 변형을 광범위하게 조사해 후속 상세 UI에 활용 — APPROVED-RESEARCH / NO CONTROL APPROVED (2026-10-29) | PD-10/11 | archive/03, DL-055 |
| DL-056 | AI 실험 브랜치·비교·부분 채택·재변형 E안 — APPROVED-DIRECTION (2026-10-29) | PD-09 | archive/03, DL-056 |
| DL-057 | 다량의 사전 스킬 + AI 친화적 코드 아키텍처 — APPROVED-PRINCIPLE (2026-10-29) | PD-10 | archive/03, DL-057 |
| DL-058 | 사전 기본 스킬 + 사용자 직접 저장 + AI 제안·테스트·승인 등록 — APPROVED-DIRECTION (2026-10-29) | PD-10 | archive/03, DL-058 |
| DL-059 | 스킬 발견·실행 D+E 결합 — APPROVED-DIRECTION (2026-10-29) | PD-10 | archive/03, DL-059 |
| DL-060 | 통합 Skill Studio (D안) — APPROVED-DIRECTION (2026-10-29) | PD-10 | archive/03, DL-060 |
| DL-061 | 스킬 단계적 검증(D) + 작품별 스킬 버전 고정(V-C) — APPROVED-DIRECTION (2026-10-29) | PD-10 | archive/03, DL-061 |
| DL-062 | AI 실험 결과 적응형 비교 UX(E) — APPROVED-DIRECTION (2026-10-29) | PD-09/14 | archive/03, DL-062 |
| DL-063 | 부분 채택 의존성·충돌 처리 E(C+D) — APPROVED-DIRECTION (2026-10-29) | PD-09/14 | archive/03, DL-063 |
| DL-065 | ArtCraft식 AI 기반 자체 엔진 독립 재구현을 주 개발 전략으로 전환 — APPROVED-DIRECTION (2026-10-29) | PD-12/13 | archive/03, DL-065 |
| DL-066 | Smart Connection C+D+E — APPROVED-DIRECTION (2026-10-29) | PD-05/08/12 | archive/03, DL-066 |
| DL-067 | 다중 파라미터 C+D 합성 방식 — APPROVED (2026-10-29) | PD-05/08/12 | archive/03, DL-067 |
| DL-068 | 실시간 안전한 인간+AI 병행 편집 D안 승인 — APPROVED (2026-10-29) | PD-01/02/12/14 | archive/03, DL-068 |
| DL-069 | TIME-01 D+E 적용 시점 및 공통 발표 시각 정책 — APPROVED (2026-10-29) | PD-01/02/12/14 | archive/03, DL-069 |
| DL-070 | LAT-01 적응형 출력 지연·실측 보정 D안 — APPROVED (2026-10-30) | PD-01/02/12/14 | archive/03, DL-070 |
| DL-071 | PERF-01 D 비용·지연 인식 선택적 컴파일/메모리 최적화 — APPROVED-DIRECTION (2026-10-30) | PD-01/02/12/14 | archive/03, DL-071 |
| DL-072 | CREATIVE-02 D 현상 포착→원리 탐구→새 도구화 승인 및 자유 해체·변형·활용 최우선 요구 — USER APPROVED (2026-10-30) | PD-03/04/05/06 | archive/03, DL-072 |
| DL-073 | LLM 이외 Jev·Laya 및 전문 AI의 적극적 결합 방향 승인 / UX-BOUNDARY-01 일시 킵 (2026-10-30) | PD-02/07 | archive/03, DL-073 |
| DL-064 | ALT-01 — 외부 도구 의존성 실패 시 AI-first 자체 엔진으로 단계적 대체 (후속 DL-065 주전략 변경 반영) | PD-12/13 | archive/00 DL-064 · archive/12 |

### 인터뷰 22라운드 — 각 원문별 실제 요구와 제품 책임

**원문:** https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6591988840 (22라운드. 이후의 CAP-01·AI 직접 적용 등 정정과 대조). 일부 문장은 후속 결정에서 바뀌었을 수 있으므로 최종 승인 사양이 아니라 확인해야 할 출처다.

#### 인터뷰 1라운드 

**담당:** PD-01/02/03/05/13. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 매체: 어떤 것이든 상관없음. 소리 단독부터 여러 매체 결합까지 모두 가능해야 함.
- 시작 재료: 자연 데이터 파일, 실시간 입력, 직접 만든 생성기, AI에게 말로 요청. 모두.
- 조작: 마우스·키보드, MIDI 컨트롤러, 터치·펜, 말·채팅. 모두.
- 쓰는 상황: 작업실 작품 제작, 라이브 공연, 설치 작품. 모두.

#### 인터뷰 2라운드 

**담당:** PD-01/02/03/05/13. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 끌어다 놓기 기본: "움직이는 방식"이 옮겨감. 장면 그대로 붙이기 / 여러 방식 미리보기 / 연결만 하기도 설정 가능. 여러 방식 미리보기는 적극 사용(눈에 잘 띄게).
  - 정정: 앞서 "결과에서 뜯으면 재료로" 정한 기본값을 이 답에 맞게 변경.
- "막 해 봐": 여러 개 펼치기 / 하나씩 주고받기 / 계속 변해 가기. 사용자가 고르거나 AI에게 방식 선택을 맡김.
- 공연 중 실행 불가: 이전 결과 계속 유지 + 조용히 알림. "그 부분만 멈추기", "깨진 대로 내 보기"를 선택지로 제안.
- AI 설명: "조용히(물으면 설명)"와 "한두 줄 요약" 중 선택. 요약에 [자세히] 버튼.

#### 인터뷰 3라운드 

**담당:** PD-01/02/03/05/13. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- "왜 이렇게 됐지?": 구조 화면에서 관련 부분 강조 + AI 설명이 동시에. AI 설명은 매뉴얼 탭 또는 AI 탭 안의 설명 영역에 표시. 원인 후보를 하나씩 꺼 보며 확인하는 것도 가능.
- 조각·AI 도구 사용 범위: 이 작품 안, 내 보관함(다른 작품에서 재사용), 다른 사람과 공유. 모두.
- AI가 만든 새 도구: 사용자가 "저장"할 때만 남음.
- "여기서부터 다시" 비교: 나란히 / 번갈아 전환은 그때그때 선택. 겹쳐 섞어 보기는 따로 제안.

#### 인터뷰 4라운드 (잡기)

**담당:** PD-03/04/05/10/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- **전체 UI 원칙**: 버튼을 늘리기보다 우클릭 메뉴를 적극 사용. 우클릭과 단축키를 함께 자주 쓰는 방식.
- 잡기 방법: 화면 버튼, 키보드 단축키, 말로. (MIDI 패드·페달은 선택하지 않음)
- 잡는 길이: 사용자가 그때그때 조절 (기본값은 있음).
- 잡혔다는 표시: 작은 표시 / 화면 살짝 반응 / 내 귀에만 소리 — 상황에 따라 다르게 설정.
- 이름: AI가 내용을 보고 자동으로 이름을 만들고, 사용자가 수정 가능.

#### 인터뷰 5라운드 (조각·꽂기)

**담당:** PD-03/04/05/10/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 조각 보관: 프로그램 안에 **라이브러리 기능**을 만들어 저장. 마우스를 올리면 작은 창(미리보기)으로 표시.
- 한 조각을 여러 곳에 꽂은 뒤 고치면: 기본은 꽂은 곳마다 따로. 원하면 묶어서 같이 바꿀 수 있음.
- 세기 조절: 우클릭 슬라이더, 마우스 휠·끌기.
- 없애기: Ctrl+Z, 우클릭 삭제, 잠깐 끄기(다시 켤 수 있음), 끌어내서 버리기. 모두.

#### 인터뷰 6라운드 (구조 화면)

**담당:** PD-03/04/05/10/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 노드 표시: 기본은 이름만. 접힌 걸 펼치면 세부 값.
- **사용자 발언 (기존 결정과 충돌 가능 — 확인 중)**: 아주 세부적인 조정은 TouchDesigner/Max/Blender로 넘어가서 하도록 연결. 우리 프로그램 안에서는 너무 자세한 것까지 보여주지 않음.
- 코드 고치기: 노드 안에서 바로, AI에게 말로.
- 정리: 직접 배치, 자동 정리, 묶어서 접기, AI 정리 제안. 모두.
- 연결: 선 끌기, 우클릭으로 대상 고르기, 단축키+검색, 말로. 모두.

#### 인터뷰 7라운드 (세부 조정·AI)

**담당:** PD-02/07/10. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 세부 조정 충돌에 대한 답: "외부 프로그램을 우리 프로그램 안에서 작동시켜. 아예 복제를 해서 우리 것으로 만들고 합치는 게 좋을 듯" → 해석 확인 중 (외부 프로그램에 넘기지 않고, 필요한 능력을 우리 프로그램 안에 직접 구현).
- AI 대화 자리: 구조 화면 AI 탭, 결과 화면 위 입력창, 우클릭 "AI에게 묻기", 보이스 투 텍스트. 모두.
- AI 적용 방식: 작은 변경은 바로 / 큰 변경(구조)은 승인, 급진 실험 중에는 바로, 상황별 설정 가능. (기존 "모든 AI 제안은 미리보기 후 승인" 규칙을 사용자가 이렇게 바꿈. 바로 적용된 것도 되돌리기와 기록은 항상 남김.)
- AI 말투: 설정에서 고름.

#### 인터뷰 8라운드 

**담당:** PD-02/07/10. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 외부 프로그램: 사용자 의도는 리버스 엔지니어링으로 복제, "이 프로그램은 나만 쓸 것". → 대응 방침은 아래 "외부 프로그램 방침" 참고.
- 실험/작품: 공식적인 구분은 없음. 따로따로 여는 기능과 서로 전환하는 기능은 적용.
- 되돌리기: 프로그램을 껐다 켜면 되돌리기 기록은 초기화. 목록 보기는 가능. (분기와 잡은 것들은 작업물이라 되돌리기 기록과 별개로 남음)
- 저장: 자동 저장 + 이름 붙여 저장 + 직접 저장(Ctrl+S). 모두.

#### 인터뷰 9라운드 (공연)

**담당:** PD-12/13/15. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 관객 화면과 내 화면: 공연마다 설정 (출력 화면 여러 개, 무엇을 보낼지 선택).
- 비상 버튼: 무엇을 할지 설정에서 정함 (소리 끄기, 화면 검게, 안전 상태로, 장치 멈추기 중 조합).
- MIDI 연결: 우클릭 후 노브 돌리기(learn), 말로.
- 진행: 공연은 미리 준비한 장면 + 즉흥을 섞어서. 전시는 자동으로 진행.

#### 인터뷰 10라운드 (전시)

**담당:** PD-12/13/15. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 자동 진행 요소: 정한 순서 반복, 관객·센서 반응, 시간대별 스케줄, AI 계속 변주, 그 밖의 경우도. 모두 가능.
- 무인 중 문제: 자동 재시작, 안전 상태로, 폰 알림, 원격 조작. 작품마다 선택 가능.
- 오래 돌아가는 동안: 전부 기록을 남김. (며칠 단위 기록 → 용량 관리 필요, 구현 측에서 처리)
- 며칠간 변화: 작품마다 설정 (매일 같게 / 서서히 변함 / 누적 반영 중 선택).

#### 인터뷰 11라운드 (라이브러리·공유·기록)

**담당:** PD-10/14. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 라이브러리 정리: 폴더, 태그.
- 찾기: 이름 검색, 말로 설명, 비슷한 것 찾기, 최근 순. 모두.
- 배포: 프로그램도 나중에는 배포함. (앞의 "나만 쓸 것"을 바꿈 → Blender 코드 사용 여부에 영향, 확인 중)
- 공유 방법: 파일로 내보내기. 녹음·녹화(사람이 찍힌 카메라·마이크 기록)는 기본으로 뺌.
- **기록 남기기는 사용자가 설정할 수 있게** (무엇을, 얼마나 오래 남길지).

#### 인터뷰 12라운드 (배포·환경)

**담당:** PD-10/14. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- Blender 코드: 쓰지 않고 우리 코드로 다시 만듦 (배포 방식을 자유롭게 고를 수 있게).
- 화면 분위기: 어두운/밝은을 설정에서 고름.
- 언어: 한국어/영어 둘 다, 설정에서 전환.
- 운영체제: Windows, Mac, Linux 모두.

#### 인터뷰 13라운드 (AI 위치·내보내기·장비·시작)

**담당:** PD-01/02/03/09/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- AI 실행 위치: 내 컴퓨터 안 AI와 인터넷 AI 둘 다. 사용자가 선택.
- 내보내기: 소리 파일, 영상 파일, 3D 파일, 실시간 방송. 모두.
- 장비: 오디오 인터페이스·여러 스피커, 카메라·깊이 센서, 아두이노(구매 예정). (조명 DMX는 이번에 선택하지 않음)
- 시작 화면: 빈 화면.

#### 인터뷰 14라운드 (결과 화면·성능)

**담당:** PD-01/02/03/09/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 결과 화면에서 직접 만지기: 예 (입자 흩뜨리기, 3D 물체 잡아 돌리기 등).
- 여러 매체: 처음부터 하나로 합쳐진 작품을 만듦. 매체별로 따로 나눠 보는 것이 기본이 아님.
- 소리 그림: 스코프나 DAW의 작은 미터 느낌으로 여러 미터를 보여 줌. 항상은 아니고 보고 싶을 때만.
- 무거울 때: 아무것도 포기하지 않음. 최적화를 최대한. 지금 당장 여러 프로그램을 같이 돌리기 버거우면, 작품 품질은 낮추지 않으면서 작업은 가볍게 할 수 있는 방법을 찾을 것.

#### 인터뷰 15라운드 

**담당:** PD-01/02/03/09/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 가벼운 미리보기: 무엇을 고품질로, 무엇을 가볍게 볼지 그때그때 설정. 예: 영상 고칠 땐 영상이 고품질, 음악 고칠 땐 음악이 고품질. (공연·전시·내보내기는 원래 품질)
- 매뉴얼 탭: 지금 작품 설명, 선택한 노드 설명, 기능 사용법, "왜 이렇게 됐지" 설명. 모두.
- 확인창: 정말 큰 일에만 (작품 전체 삭제, 라이브러리 삭제 등).
- 단축키: 익숙한 프로그램(Ableton·Blender 등)과 비슷한 것을 기본으로, 사용자가 바꿀 수 있게.
- **시작 화면 변경**: 처음 켜면 AI 추천이나 랜덤 생성이 나오게 (13라운드 "빈 화면"을 바꿈).

#### 인터뷰 16라운드 (시작·직접 조작)

**담당:** PD-01/02/03/09/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 시작 시 AI 추천 기준: 내 취향과 전혀 상관없는 것, 지금 환경(날씨, 연결된 센서·마이크 등), 내 라이브러리 조각 조합. (내 지난 작업의 연장은 선택하지 않음)
- 랜덤 생성: 구조부터 랜덤 (노드와 연결 자체가 매번 다름).
- 마음에 안 들면: 다시 굴리기, 좋은 부분은 남기고 일부만 다시.
- 결과 화면에서 직접 만진 것: 내 손동작 자체를 재료로 잡아서 다른 곳에 꽂을 수 있게.

#### 인터뷰 17라운드 (장면·시간)

**담당:** PD-01/03/05/08/12/13. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 장면 만들기: 지금 상태를 장면으로 저장, 잡은 것을 장면으로, 분기를 장면으로, AI에게 말로. 모두.
- 장면 전환: 즉시, 서서히, 박자·마디에 맞춰, 노브로 섞기. 모두.
- 박자·템포: 그때그때 선택 (작품마다 켜고 끔).
- 박자 맞추기: Ableton과 맞춤(Ableton Link 등), MIDI 클록.

#### 인터뷰 18라운드 (3D·장비·협업·비용)

**담당:** PD-01/03/05/08/12/13. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 3D 둘러보기: 설정에서 고름 (Blender식, 게임식, 터치 등).
- 장비 꽂기: 기본은 자동 인식 + 입력 목록에 표시. 아주 부수적으로 AI 연결 제안도 가능.
- 동시 협업: 나중에.
- AI 사용료: 비싼 요청은 물어봄. 남은 사용량 표시 기능이 있으면 좋음.

#### 인터뷰 19라운드 (옮기기·관계·AI 요청·합치기)

**담당:** PD-01/03/05/08/12/13. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 옮긴 움직임: 노브 하나로 "똑같이 따라함 ↔ 같은 성격으로 매번 새롭게" 사이를 조절.
- 관계 잡기: 둘을 골라 우클릭, 말로, AI가 찾아서 보여줌(요청 시), 잡은 것 안에서 선으로 잇기. 모두.
- AI에게 새 도구 요청: 말·글, 예시 보여주기(파일·잡은 것), 손동작 시연, 그림. 모두.
- 두 작품 합치기: 라이브러리에서 끌어오기, 나란히 열고 끌어다 놓기, 통째로 합치기, AI에게 말로. 모두.

#### 인터뷰 20라운드 

**담당:** PD-03/04/05/08/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- "막 해 봐"로 펼친 결과 중 고르지 않은 것: 프로그램을 끌 때까지만 남았다 사라짐. 사용자가 별표 표시한 것만 계속 남음. (사용자가 정한 규칙이라 "분기 자동 삭제 금지"와 충돌하지 않음: AI가 취향으로 지우는 게 아님)
- 원격 확인·조작: 폰 앱, 폰·노트북 웹 브라우저, 다른 컴퓨터의 이 프로그램. 모두.
- (질문 이해 안 됨 → 쉬운 말로 다시 질문: 잡은 것과 조각의 보관 위치, 분기 보기)

#### 인터뷰 21라운드 

**담당:** PD-03/04/05/08/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- **잡은 덩어리와 조각의 경계 없음**: 작은 덩어리가 조각이고 큰 조각이 덩어리. 같은 라이브러리에 저장. (사용자 이해가 맞음. 화면에서는 하나의 연속된 개념으로 보여 주고, 내부의 정직성 표시(무엇이 기록이고 무엇이 구조인지)는 유지)
- 버전들 보기: 나뭇가지 그림, 목록, 평소엔 숨기고 우클릭으로 꺼냄.
- AI가 여러 결과를 펼쳤을 때 소리: 클릭한 것만 소리가 남.

#### 인터뷰 22라운드 

**담당:** PD-03/04/05/08/11. **진행:** 각 항목별 관련 CW·코드/검증·유예 게이트에 하위 연결 필수.

- 패널 배치: 자유롭게 옮기기, 배치 저장("작업용", "공연용" 등), 모니터 여러 대.
- 저장 위치: 작품마다 사용자가 고름 (내 컴퓨터 / 클라우드 백업).
- 갑자기 꺼짐: 다시 켜면 복구하고, 왜 꺼졌는지도 알려 줌.
- 진행 방식: 이미 만들고 있는 프로젝트가 있고, 그걸 발전시키는 것이 지금 하는 일. Claude는 저장소를 못 읽어서 현재 상태를 모름 → 프로젝트 파일 확보 필요.

### 실제 출처를 읽고 요구사항의 완료를 판정하는 절차

1. 인계 프롬프트에서 CW 또는 PD가 지정되면 위 DL 73개·인터뷰 22라운드 **색인**에서 관련 결정/세부 요구·반례·기각/정정까지 찾는다. 관련 FULL_DESIGN·Issue/PR·DOMINO 세부 원문을 전문으로 읽는다.
2. 원문 단위 요구마다 SOURCE_REGISTER에 id, 원문 link/commit, USER_APPROVED/PROPOSED/SUPERSEDED/DEFERRED, target PD/CW, 관련 코드 경로, 실제 동작, 시험 등급을 기록한다. 큰 라운드에서 여러 불변 요구가 발견되면 하위 항목을 나눠 추적한다.
3. 실제 사용자 작업에 중요한 요구가 마스터의 PD/CW 어느 곳에도 없으면 REQUIREMENT-GAP으로 항목을 생성·계획을 보강한다. 과거 기각 아이디어는 자료 보전만, 사용자 최신 지시 없이 새 엔진/모드로 구현하지 않는다.
4. **마스터 플랜에 모든 원문을 복붙하는 것과 구현 책임을 놓치지 않는 것은 다르다.** 이 색인은 완전한 추적 완료 확인서가 아니라, 빠뜨리지 않을 범위를 명시한 출발 근거다. 실제 완료 여부는 해당 기능의 연속적인 창작 결과로 검사한다.

---

## 2026-11-07 원문·누락 감사: 작업별 필독 계약

사용자의 최신 지시에 따라 16 PD·101 CW **각 작업에 바로 연결된 원문/결정/세부 누락 조건**을 넣었다. 이 자료로 실제 AI가 한 작품을 생성→Result에서 선택→해체→재조립해 새 결과를 만드는 **작동 코드 개발**을 우선한다.

- [101 CW·16 PD별 GitHub 원문/정확한 섹션](MASTER_SOURCE_CROSSWALK_20261107.md)
- [GitHub에 있는 Archive 29·Issue 32·PR 31·일반 댓글 168·PNG 22 전체 주소](MASTER_GITHUB_SOURCE_INVENTORY_20261107.md)
- [DL-001~073와 19개 초기 OPEN 의제별 담당 개발 작업](MASTER_DECISION_BY_DECISION_TRACE_20261107.md)
- [추가로 확인한 44개의 누락·명세 부족·충돌·보류 항목](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md)

이 링크들이 있다는 사실만으로 코어 완료/모든 대화 회수 주장 금지. 관련 원문 FULL_DESIGN·승인/정정·PNG 픽셀을 직접 읽고 source_register에 기록한 뒤 실제 구현/재사용/검증. GitHub 밖 원문·미push 설계는 새 자료로 회수해 연결해야 한다.

### 이슈 댓글 168개·인터뷰 90개 추가 원문 인계

- [**22라운드 인터뷰 90개 문장별 담당 PD/CW와 정확한 원문 줄**](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md) — 이전 사용자 발언의 정정 및 후속 사용조건 포함.
- [**Issue/PR 일반 댓글 168개 각각의 원문 링크·관련 개발 책임 후보**](MASTER_168_GITHUB_COMMENTS_TRACE_20261107.md) — 후보가 USER_APPROVED라는 뜻 아님; 착수 시 실제 댓글 전문 확인.

위 자료와 29 Archive, 73 DL, 19개 OPEN 의제, 22장 PNG, 40 GAP를 대조하고 **실제 AI 제작·Result·해체·재조립**의 완성을 위해 코드 작업한다.

## 0. 목적과 작동 방식

이 문서는 **Claude Code에 아주 작은 작업 패킷을 하나씩 지시**하고, 사용자가 “CW-번호부터 CW-번호까지 처리했고 PR은 #번호”라고 보고하면 **ChatGPT가 실제 GitHub 코드·테스트·근거를 재조회해 독립 감사**하는 절차다. 일정표보다 **선행 조건, 실체 구현, 증거, 실패 처리**를 우선한다.

프로그램은 AI-native 독립 다매체 예술 창작 워크스테이션. 소리·영상·3D·빛·센서가 한 작품에서 상호작용하고, 사람은 결과를 직접 만지면서 실제 노드/코드/수식/상태/상호작용의 원리까지 해체·재창작한다. AI는 기존 전문 알고리즘을 조사·차용·개편·발명하되 작품의 예술적 의도를 강제하거나 사람의 직접 편집 자유를 대신하지 않는다.

가장 중요한 **고정하지 않는 자유**: 특정 기능/매체/노브/현상 분류가 창작 가능성을 제한하지 않는다. 기능을 많이 늘려 복잡한 프로그램을 만드는 게 아니라, 소수 공통 창작 능력을 실제로 실행하고 확장할 수 있게 만든다.

활성 창작 능력의 세 묶음: **CORE 1** 상상한 생성 규칙의 실제 구현·직접 조작; **CORE 2** 결과 포착·인과 탐색·자유 해체·대안 원리 발명; **CORE 3** 생성 관계 매체 간 전이·시연의 개인 도구화. 2026-11-06 DOMINO 가지치기(PR #58)에서는 구조 변형 연주를 선택적 후순위로 둔다. 여섯 개의 창작 연구 주제(PR #59)는 **여섯 개의 신규 엔진/모드 요구가 아니다**.

### 현재 코드와 설계의 구별 — 이 문서를 읽기 전 반드시 파악

- 정본: AGENTS.md와 CLAUDE.md, docs/working/README.md, PROJECT_VISION.md, DECISIONS_CURRENT.md, DECISION_REQUESTS.md. 최신 사용자 발언이 오래된 요약/초안보다 우선.
- 작업 사실: docs/working/TASKS.md가 현재 남은 일, STATUS_REGISTRY.md가 구현·시험 등급, CURRENT_STATE.md가 최근 작업 기록. PLAN_20261103.md와 ROADMAP_UI.md는 과거 계획·마일스톤의 참고/이력.
- 실제 코드 베이스: main 99d8e06f65e7069c313cc17f9b24c546a1fc0be9(문서 기준 시점), claude/loop-c 3d1ccd832eb09f64b5582f183dd1a76cba053ab9(Draft PR #52), claude/loop-d 1fbe1bb4d266dae1ad979ea5c5b7657da6df3257(loop-c보다 1 커밋 추가), packaging/loop-c-3d1ccd8 c12c907085759c8824387f4d94dfc07b7edb1f93(별도 실험). 시작할 때 최신 SHA 재확인.
- 고급 기획 브랜치들은 별도 Draft 상태: PR #50 종합 감사, #48 AI-PRO, #53 결정 시점 G0~G5, #58 핵심 3+선택적 1로 가지치기, #59 여섯 연구 주제; 실제 작업 코드에 병합된 상태로 간주 금지.
- 현재 실제 출력: Web Audio FM은 Chromium OfflineAudioContext 측정까지 있는 첫 실제 오디오 수직 슬라이스. 실제 스피커·드라이버·xrun 검증과 여러 신시사이저/DSP는 별도. 시각 deriveMock은 실제 graph 연결과 완전히 일치하지 않음; TD·Blender 외부 실제 화면은 수신 경로 코드가 있으나 실제 전문 앱 검증이 대부분 필요함.
- TD·Blender·Max fake-sdk/loopback은 실제 프로그램 검증이 아니다. 일부 과거 TD 결과 관찰을 전체 기능 real-app 검증으로 승격 금지. 동시 외부 변경/Undo·상태 복원·모든 노드 인과 관계·실시간 프로덕션 DSP/GPU가 아직 보장되지 않는다.
- 재실행/타입/비용 한도(2MB project, 200 library items, 8 FM voices 등)는 임시 구현 한도이며 예술적 영구 상한으로 정하지 않는다.
- 정확한 코드 상태는 P0에서 반드시 재검증한다. 이 문서의 작업 ID가 존재한다는 이유만으로 해당 작업을 미구현이라 단정하지 않고, 최신 브랜치에서 이미 끝났으면 **RECONCILED / ALREADY DONE**으로 처리해 중복 구현하지 않는다.

## 1. 문서 사용 계약: 누가 무엇을 해야 하나

1. **작업 선택:** 아래 선행 관계 순서에서 첫 미검증 패킷을 고른다. [ ] 작업만 보고 현재 상태를 추정하지 말고 STATUS_REGISTRY·코드·PR을 재조회한다.
2. **원문·현재 구현 조사 먼저:** 새 Claude 세션은 AGENTS.md PHILOSOPHY-OPS-01과 READ-STAGE-01에 따라 철학/사용자 결정 **전문**을 읽고, 각 CW 착수 시 관련 원문·반론·정정, 현재 코드·테스트를 조사한다. 새로운 기술 판단이 필요할 때만 공식 자료·논문·전문 프로그램을 깊게 연구하며, 변경 없는 기존 조사는 버전 근거와 함께 재사용한다. 상세 의무: **RESEARCH-PER-CW-01**.
3. **선택한 Task만 변경:** 패킷별 자기 브랜치·최소 diff. 계획에 따라 20개 Task를 일괄 만들어 가짜 성공 표시하지 않는다. 상호 의존이 없고 충돌 위험이 없을 때에만 엄격한 독립성이 증명된 병렬 작업 허용.
4. **실제 과제 먼저:** 매 CW에서 어떤 창작 행위를 새로 열거나 지켜야 하는지 기술한다. 기술 선택의 중요도가 높다면 공식 문서·논문·전문 프로그램과 실제 구현을 충분히 비교하되, 단순 수정은 외부 연구 불필요 이유만 남기고 바로 실행한다. 매번 GitHub 전체를 처음부터 다시 읽거나 무목적 실험에 강제 조사 대기열을 만드는 것은 금지.
5. **설계→구현→시험→실제 화면→검토:** app/src, desktop, integrations 및 실제 사용자 장치에 각각 적절한 수준으로. 테스트를 지우거나 skip해 통과시키지 않는다. 빠른 검사만으로 완료하지 않는다.
6. **보안·비용:** 외부 API 과금, 모델 다운로드, 인증정보 복사, sudo/신규 설치, 상시 서비스, 코드 실행 권한, 임의 외부 사용자 작품 수정, 자동 배포 및 main 병합은 별도 명시 승인. 승인 범위 내 수정은 매번 형식적 재승인을 반복하지 않음.
7. **사용자 작업:** 실기기 설치·실앱 검증·예술적 판단·어느 시각 스타일을 택할지와 같은 G2/G4/G5의 선택, 큰 되돌릴 수 없는 변경·main merge.
8. **Claude 작업:** 구현 판단·코드·기계적 테스트·연구·자체 검증·문서 상태 업데이트. 미실행 명령을 실행했다고 쓰지 않음.
9. **ChatGPT 작업:** 작업 번호를 받으면 실제 PR/base/head/변경 파일/회귀 시험과 최신 사용자 결정 정합성을 독립 확인. 필요할 때 코드 단위의 실패 경로를 찾아 수정 요청서 작성. 파일을 단지 읽었다는 이유로 실제 테스트 PASS를 주장하지 않음.
10. **단일 상태 정본:** 작업 완료 표기는 TASKS.md에서 제거·STATUS_REGISTRY.md에 실체/시험 등급 갱신·CURRENT_STATE.md에 간결한 이력. 이 마스터 문서는 순서·의존성·추가 근거를 바꿀 때만 개정; 모든 커밋번호를 이 파일에 수동 복제하지 않는다.

## 2. 결정 게이트, 상태, 등급 — 섞으면 안 됨

| 분류 | 의미 | 승인/증거 |
|---|---|---|
| USER_APPROVED | 사용자 원문으로 승인한 의미·창작 행위·방향 | Issue #40, DECISIONS_CURRENT 원문 |
| PROVISIONAL-AI-DESIGN | AI가 제안한 구현/새 창작 기술 | 설계·시험 가능하지만 승인 아님 |
| RECONCILE | 구현 여부가 브랜치마다 다르거나 지금 파일을 읽어야 함 | 코드와 PR 상태 재확인 전까지 DONE 금지 |
| CODE_PRESENT | 관련 구현 코드 있음 | 커밋과 변경 파일 증명 |
| UNIT / E2E-FAKE | 코드 동작/화면·가짜 연결 검사 | 로그와 테스트 출처 |
| FAKE-SDK / LOOPBACK | 가짜 TD·bpy/Max에서 스크립트 논리/실제 TCP 검사 | 전문 앱 동작 성공 증거가 아님 |
| REAL-APP | 진짜 TD·Blender·Max/Windows에서 실사용 검증 | OS/앱 빌드·동작 화면·재현 로그 |
| USER-TRIED | 사용자가 본래 창작 작업으로 직접 써 봄 | 실제 체감·작업 결과·문제 |
| VERIFIED | 구현·명세·현실적 수용 기준에 필요한 모든 등급 확인 | ChatGPT 독립 검증 PASS; 별도 실행 증거 필수 |

**G0** 지금 원문·결정 대조 / **G1** 기능 개발 직전 최소 계약 / **G2** 조작 UI 사용 후 / **G3** DSP·GPU·센서 실제 구현 및 실측 / **G4** 실제 TD·Blender·Max·Windows·전시 장비 / **G5** 구체 작품·작가 표현 의도. 결정을 유예할 때는 prerequisite, owner, revisit trigger, provisional decision, test evidence를 반드시 남긴다. 선행 정보 없는 수치/조작기 위치/원리 이식의 예술적 의미를 지금 강제하지 않는다.

## 3. 실제 수정·검증 프로세스 (Task 패킷 표준)

각 CW-ID를 작은 PR/커밋으로 진행한다. 완료 보고에는 정확히 다음 필드가 있어야 한다.

| 증거 필드 | 내용 |
|---|---|
| task_ids | 수행한 ID(연속 구간이라도 하나씩) 및 보류/실패 ID |
| snapshot | 기준 브랜치/base SHA, 결과 head SHA, PR URL/번호 |
| sources_read | AGENTS/관련 철학·사용자 원문 전문·관련 감사/코드 경로/버전 |
| research_scope | 해당 CW의 창작 과제·불확실성·조사 깊이 |
| source_register | Issue/댓글·PR/Draft·DOMINO FULL_DESIGN/요약·원문·코드 자료의 URL/경로, 브랜치·SHA/버전, 전문 열람 등급과 재사용 여부 |
| prior_decisions_and_rejections | 구상 배경·반론·이미 기각된 대안·보류 조건 |
| external_research | 관련 기술/논문/프로그램 비교 또는 NOT_NEEDED의 이유 |
| research_decision | 선택한 방법·대안·실패 조건·창작 자유/복잡도 평가 |
| baseline | 시작 전 테스트 결과, 실제로 확인한 기존 동작과 미구현 목록 |
| file_diff | 생성/수정/삭제 경로, 파일별 변경 책임, 실행 graph 영향 |
| design_compare | 기존 기술·재사용·새 구현 대안과 선택 이유, 기능 카탈로그 남발 검사 |
| test_run | 명령·실행 환경·종료 코드·test inventory 변화·실제 로그 링크 |
| evidence_grade | unit, e2e-fake, fake-sdk, loopback, real-app, user-tried 각 구분 |
| artifacts | 재현 프로젝트·WAV/PCM·화면 캡처/영상·trace·measurement·hash |
| safety | 원본 보존, effect·권한·설치·비용·코드 실행·라이선스 |
| outstanding | 비구현·가설·위험·보류 원인·다음 Task |
| verdict_requested | Claude 자체 판정과 ChatGPT가 독립 판정해야 할 질문 |

### CW별 필수 조사·연구 운영 규칙 — RESEARCH-PER-CW-01

> **적용 대상:** 이 문서의 모든 CW-000~CW-1105 작업 패킷과 후속 수정·재검증 작업. **관련 설계·현 코드 확인은 매 CW 필수, 외부 웹 검색·논문 조사는 기술적 필요에 따라 선택.** 작업이 작다고 원문 맥락을 생략하지 않으며, 매번 GitHub 전체를 처음부터 다시 조사하지 않는다.
>
> **최우선 판단:** 해당 CW가 실제 창작 가능성을 넓히거나 사용자 의도를 지키는가? 기능·UI 모드 개수를 늘리기보다 공통 실행 기반·사용자의 직접 편집 자유·실제 인과·검증을 중시한다. AGENTS.md READ-STAGE-01 / PHILOSOPHY-OPS-01 원칙이 우선한다.

#### R0 — 문제·조사 범위 설정 (필수)

- Task ID, 선행 조건, 구체적인 창작 행동과 보호해야 할 기존 기능, 예상 입력→처리→출력·상태·실행기, 사용자 승인 게이트를 정의한다.
- **단순 버그 / 기존 구조 확장 / 새 알고리즘 / 전문 프로그램·실장비 / UI·UX / 파일·보안·시간 계약** 중 어떤 성격인지 분류해 기술 연구의 깊이를 정한다.
- USER_APPROVED, PROPOSED, DEFERRED, IMPLEMENTED, TESTED, REAL-APP VERIFIED를 별도 축으로 기록한다. 설계 승인을 구현·실측으로 바꾸어 주장하지 않는다.

#### R1 — GitHub의 관련 사용자 구상·설계 원문 조사 (매 CW 필수)

1. 새 Claude 세션 시작 때 AGENTS.md, CLAUDE.md, PROJECT_VISION 및 Issue #40 등 최상위 철학·결정 원문 전문을 읽고, **각 CW 착수 때 그 Task에 직접 관계되는 원문 전문을 읽는다.** 같은 세션에서 같은 SHA의 원문을 이미 전문 정독했다면 근거를 남기고 재사용하되 최신 수정·정정은 확인한다.
2. 매 CW에서 **SOURCE-DISCOVERY-PER-CW-01** 순서로 관련 **Issue 본문·댓글, 일반 PR과 Draft PR, DOMINO 상세 원문·요약, 관련 head 브랜치 파일**을 검색한다. docs/working 및 docs/archive 00~28 원문, 반론·사용자 정정도 대조한다. main에 없는 설계는 PR head ref에서 직접 읽으며 요약만을 최종 근거로 삼지 않는다.
3. **무엇을 만들기로 했는가뿐 아니라 왜 구상했는가, 과거에 무슨 대안을 기각했는가, 어떤 예외·반례·세부 조건을 남겼는가, 왜 어떤 결정은 보류했는가**까지 확인한다.
4. 관련 원문이 없으면 찾은 경로·검색어·한계를 포함해 **원문 미발견**으로 기록한다. 검색 결과가 없다는 이유로 기존 논의도 없었다고 단정하지 않는다.
5. 최신 사용자 결정이 예전 연구 문서의 제안과 충돌하면 최신 결정을 우선하고, 실제 충돌을 evidence packet에 남긴다. 사용자 승인 없는 알고리즘·UI 모양·수치나 창작 제한은 새로 승인된 것으로 기록하지 않는다.

### CW 착수 시 추가 조사 자료 탐색 지도 — SOURCE-DISCOVERY-PER-CW-01

> **사용자 지시:** 마스터 플랜은 **작업 순서의 인덱스**다. 작업의 자세한 근거, 구상 배경, 기각된 대안, 인터뷰에서 정한 예외 조건은 GitHub **Issue·댓글·PR·Draft PR·DOMINO 상세 원문·별도 요약·실제 코드**에 있다. 마스터의 몇 줄만 보고 개발하지 않는다. 다만 모든 CW에서 모든 PR을 매번 전문 정독하지 말고, **전체 관련 자료를 검색·색인한 뒤 그 작업에 관련된 원문을 전문 정독**한다.
>
> **시점 주의:** 아래 PR 번호/브랜치 상태는 문서 작성 시점의 출처 지도다. 실제 작업 전에는 PR의 open/closed/merged/draft, latest head SHA, 신규 댓글을 다시 확인한다. Draft PR은 아직 main에 없는 문서일 수 있다. PR에 있다는 사실은 사용자 승인·구현·실앱 검증의 증거가 아니다.

#### 자료 탐색 순서 — 매 CW 착수 시 R1과 함께 수행

1. **CW의 의미 기반 검색어 도출:** CW-505의 경우 Closure, CUT, TRAJ, CAP, BIND, Fragment, state/effect 같은 관련 개념·한국어/영어 표현·과거 결정 ID·코드 파일을 사용한다. 신규 CW ID는 옛 PR에 등장하지 않을 수 있으므로 **번호 검색만으로 끝내지 않는다.**
2. **GitHub Issues 전체:** 열린/닫힌 이슈의 제목, 본문, 결정 ID, 사용자 원문·정정, 댓글, 관련 PR 링크, 보류 사유를 검색한다. 최신 사용자 정정이 오래된 이슈 본문을 바꿨는지 확인한다.
3. **GitHub Pull Requests 전체:** 열린/닫힌/병합된/Draft PR의 설명·댓글·diff·changed files·head SHA를 확인한다. main에 없는 설계는 **해당 Draft PR의 head branch/ref를 지정해 FULL_DESIGN 원문을 직접 연다**. 닫힌 미병합 PR도 기각된 접근이나 역사 자료가 될 수 있다.
4. **DOMINO 전문과 요약:** CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105와 DOMINO_CORE_PRUNING_DECISION_20261106에서 현재의 **활성 핵심/기존 구조에 흡수/선택적 후순위/폐기 또는 보류** 분류를 확인하고, 해당 DOMINO-001~010의 FULL_DESIGN 원문과 summary를 대조한다. 요약은 길잡이이고 최종 근거는 원문이다. DOMINO 번호 하나가 곧 별도 신규 기능/엔진이라는 뜻이 아니다.
5. **다른 설계 원문·기록:** docs/working, docs/archive/00~28, docs/research, 사용자 인터뷰, DECISIONS_CURRENT, DECISION_REQUESTS, STATUS_REGISTRY, CURRENT_STATE, PLAN_20261103 및 기록 보존 history를 관련성에 따라 찾아 읽는다. history의 당시 TODO를 현재 상태로 오인하지 않는다.
6. **실제 코드·검증 연결:** 설계와 관련된 PR diff, 현재 실행 브랜치 코드, 테스트, 외부 실앱 검증 항목을 대조한다. **원문 요구→실제 코드→테스트 또는 아직 남은 CW/결정 게이트**의 연결을 만든다.
7. **누락 점검:** 원문에서 발견한 중요한 기능·예외·반례가 어떤 CW에도 연결돼 있지 않다면 REQUIREMENT-GAP으로 남기고 계획 갱신 후보로 제시한다. 신규 제안을 사용자 확정 결정으로 속이거나 당장 기능 추가하지 않는다.

#### 실제 조사 출처: 작업 영역별 우선 진입점

| GitHub 위치 | 열어볼 내용 | 관련 CW의 주요 예 | 주의 |
|---|---|---|---|
| **Issue #7** | 장기 개발 맥락, 원문 안내, 자동 협업·보안 제한 | CW-000~009, 운영 전반 | 과거 인계이므로 최신 결정과 대조 |
| **Issue #39, #40** | UCR/분야별 실행기, CUT/TRAJ/상태, 사용자 철학·승인과 인터뷰 원문 | CW-200~209, 300~309, 500~508, 700~806 | 설계 승인=기능 구현 아님 |
| **Issue #45** | 보기별 독립 시점, 구조 정밀화, 화면 레이아웃 후속 | CW-900~906 | 사용자 요청과 Claude 제안 구분 |
| **Issue #46 + Draft PR #48** | AI-PRO-01, 전문 앱 조작 연구·아키텍처·검증 프로토콜·논의 이력 | CW-700~707, 800~806 | PROPOSED 연구, 실앱 제작 검증 아님 |
| **Issue #47 + 별도 ui-detail 브랜치** | 사용자 디자인 원본 PNG 22장, VISUAL_REDESIGN_MASTER_RECORD, REFERENCE_ATLAS_22, Claude 실행 브리프 | CW-900~906 | 설명표만 보지 말고 원본 이미지도 직접 검토 |
| **Draft PR #50** | COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT: Q 항목별 품질 문제·철학 감사·수정 패킷 | CW-003~009, 100~110, 200~209 및 전 단계 리뷰 | STATUS_REGISTRY·실제 최신 코드와 완료 여부 재대조 |
| **Draft PR #43, #52** | loop-b/loop-c 외부 TD·Blender·Max 통신, Web Audio FM, 감사 수정 | CW-000~009, CW-100~110, CW-200~400 | Draft여도 구현 코드가 있을 수 있음; diff 확인 |
| **Merged PR #51** | CONTINUOUS_CREATIVE_DESIGN_CHARTER/INDEX, DOMINO-001 의도 grounding, 002 시연→도구, 003 원리 매체 이전 | CW-500~508, 604~607, 800~806 | 원문 세부 모두 개별 USER_APPROVED라고 가정 금지 |
| **Draft PR #54** | DOMINO-004 반사실적 창작·005 결과에서 생성 원리 역발명; 001~005의 별도 요약 | CW-503, 508, 802~804 | 실제 엔진 구현 여부는 코드로 따로 확인 |
| **Draft PR #55** | DOMINO-006 가능성 공간·생성 구조의 변화 경로 | CW-600~603, CW-802 | 별도 상위 UI 모드로 강제하지 않음 |
| **Draft PR #56** | DOMINO-007 구조 자체의 변형을 연주·작곡 | CW-400~408, CW-1100 | 가지치기 기준 선택적·후순위 |
| **Draft PR #57** | DOMINO-008 창작 시간 다중성 | CW-400~408, CW-600~603 | 기존 TIME/Branch 설계와 중복 검사 |
| **Draft PR #58** | DOMINO-009/010 원문·요약, CORE_PURPOSE_DRIFT_AUDIT, DOMINO_CORE_PRUNING_DECISION, CORE_CREATIVE_EXECUTION_ARCHITECTURE | **전체 철학 및 CW-300~806** | 핵심 3개+선택적 1개로 재분류한 현재 방향 확인 |
| **Draft PR #59** | OPEN_ENDED_CREATIVE_CAPABILITIES_FULL와 SUMMARY: 6개 창작 연구 구상 | CW-700~707, CW-800~806 | 6개 독립 엔진이나 사용자 세부 승인 아님 |
| **Draft PR #53** | DECISION_TIMING_PLAN/SOURCE_RECORD/SUMMARY: G0~G5와 결정 유예 근거 | 모든 CW 특히 CW-505/805/905 | 시기상조인 UI·성능·미학 결정을 미리 고정하지 않음 |
| **현재 코드·관리 문서** | AGENTS, CLAUDE, TASKS, STATUS_REGISTRY, CURRENT_STATE, app/src, desktop, integrations, app/e2e, CI | 실제 구현을 다루는 모든 CW | 코드 존재/자동 시험/real-app/사용자 체험 구별 |

**진입 링크:** [Issues 전체](https://github.com/ronarkim-max/creative-workstation/issues) · [PR 전체](https://github.com/ronarkim-max/creative-workstation/pulls) · [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) · [PR #58 CORE 정리](https://github.com/ronarkim-max/creative-workstation/pull/58) · [PR #59 6개 심화](https://github.com/ronarkim-max/creative-workstation/pull/59) · [PR #53 결정 유예](https://github.com/ronarkim-max/creative-workstation/pull/53) · [PR #50 감사](https://github.com/ronarkim-max/creative-workstation/pull/50).

**이 표는 고정된 전체 목록이 아니다.** 각 CW는 이후 새로 생성/수정된 Issue·PR·Draft·댓글·설계 원문도 검색한다. 활성 설계의 상위 구상 요약만 읽고 이전 세부 원문이 사라졌다고 판단하지 않는다.

#### 조사 출처 원장 필수 (각 CW evidence packet의 source_register 확장)

| 필드 | 기록해야 하는 것 |
|---|---|
| search_scope | CW 내용에 따른 한국어·영어·결정 ID 키워드, 탐색한 Issue/PR(Draft 포함)/DOMINO/원문/코드 범위 |
| source_locator | Issue 번호·댓글 URL / PR 번호·Draft 여부 / head 브랜치·commit SHA·문서 경로·원문 섹션 |
| source_authority | USER_APPROVED / USER_CORRECTION / PROPOSED / RESEARCH / AUDIT / CODE_PRESENT / TEST_EVIDENCE 구별 |
| rationale_and_detail | 이 구상을 하게 된 배경, 구현에 필요한 예외 조건, 배제된 대안, 반례, 선택을 유예한 이유 |
| implementation_mapping | 해당 요구가 담당 CW·코드·테스트 중 어디에 반영되는지, 누락 시 REQUIREMENT-GAP |
| inspection_grade | FULL_READ / REUSED_SAME_SHA / INDEX_ONLY / NOT_RELEVANT / UNAVAILABLE; 미열람을 전문 정독으로 표기 금지 |
| conflicts_and_resolution | 최신 사용자 결정·다른 PR·코드와 충돌하는 지점, 근거, 아직 유예된 사항 |

**착수/종료 체크:** “현재 CW와 관련된 Issue·PR·Draft PR·DOMINO FULL_DESIGN·사용자 정정 중 빠진 게 있는가? 반영되지 않은 세부 요구는 다른 CW 또는 G2~G5에 연결했는가? 이미 기각된 해법이 다시 구현되지 않았는가?”

**ChatGPT 독립 검증:** 출처 검색/원문 비교 없이 마스터나 요약 몇 줄만 보고 구현했거나, Draft PR을 승인된 개발 사양으로 격상하거나, 이미 알려진 중요한 사용자 정정·반례를 누락하면 조사 완료 판정을 내리지 않는다. 검증할 때 source_register의 출처를 실제로 열어 diff·테스트와 대조한다.


#### R2 — 현재 코드·실제 테스트 조사 (매 CW 필수)

1. 착수 시 최신 base/head SHA, 관련 PR의 병합/미병합 상태를 확인한다. 작업과 관련된 main/loop-c/loop-d/디자인·패키징 분기 diff를 필요 범위에서 비교한다. TASKS나 STATUS_REGISTRY의 완료 문구만 믿지 않는다.
2. **요구사항 → 실제 코드 호출 경로 → 모델·타입·명령 → DSP/GPU/외부 실행 → UI/출력 → Undo·저장 → 단위·E2E·실앱 테스트** 순서로 관련 파일을 읽는다. 바꾸는 파일뿐 아니라 상류·하류 의존성을 추적한다.
3. 상태를 CODE_PRESENT / MOCK·STUB / UNIT TESTED / E2E-FAKE / FAKE-SDK·LOOPBACK / REAL-APP VERIFIED / USER-TRIED / MISSING으로 구분한다. 특히 **전송 성공≠상대 적용 확인**, **그림 미리보기≠진짜 생성 그래프**, **기록 일부≠모든 런타임 상태 복원**을 지킨다.
4. 이미 있는 구현·검증을 재사용한다. 이미 완료된 항목은 RECONCILED/ALREADY DONE으로 표시하고 근거를 기록하며 다시 만들지 않는다. 단 검증되지 않은 결함은 다음 세부 패킷으로 분리한다.

#### R3 — 필요한 경우 외부 기술을 심화 조사 (조건부 필수)

**다음 중 하나라도 있으면 해당 영역을 조사한다:** 새로운 DSP·GPU·물리·시간·상태·AI 알고리즘, 서로 다른 구현 선택의 성능·정확도·창작 자유 차이, Max·TouchDesigner·Blender·DAW·SDK 버전 호환성, 안전/라이선스 문제, 새 기술 차용·변형으로 열리는 예술적 가능성.

- **근거 우선순위:** 현재 버전의 공식 매뉴얼·API·프레임워크 문서, 구현 소스·재현 실험, 적절한 학술 논문과 기술 문헌, 실제 전문 프로그램의 작동 사례, 커뮤니티 경험. 출처의 사실·추정·경험담을 구분한다.
- **대안 비교:** 기존 코드/전문 프로그램 재사용, 기존 알고리즘 변형·결합, 새 알고리즘/실행 도구 직접 제작, 실증 전 보류 중 관련성이 있는 후보만 비교한다. 형식적인 후보 수 채우기는 금지.
- **비교 기준:** 창작자가 실제로 할 수 있게 되는 행위, 알고리즘과 신호 흐름의 인과적 타당성, 직접 수정·해체 자유, 시간·연산자원·결정성, 복잡도·유지보수·안전, 원본 보존, 외부 의존성·라이선스·배포 위험.
- **선택 근거:** 자료 이름만 나열하지 말고 기술 내부 작동을 이해해 권장 구현안 하나와 반례·실패 조건을 설명한다. 전문 기술을 무조건 재구현하거나 외부 라이브러리를 무조건 설치하지 않는다.
- **간단한 수정:** 기술 선택이 변하지 않는 UI 문구/버그/테스트 수정은 **R3: NOT_NEEDED — 구체적 이유**를 쓰고 외부 조사를 건너뛴다. 조사를 생략한 사실 자체를 감추지 않는다.
- 외부 자료가 최신인지 중요한 경우에는 해당 시점에 재검증하고 확인 불가하면 UNVERIFIED로 표시한다. 새로운 API 과금·모델 설치·실제 전문 앱의 사용자 파일 변경은 별도 승인 대상이다.

#### R4 — 설계 판단·구현 착수 체크리스트 (매 CW 필수)

- [ ] 관련 사용자 결정·원문·구상 배경·반례·기각 대안·보류 사유 확인
- [ ] 관련 현재 코드·테스트와 기존 구현/Mock/미검증·미구현의 경계 확인
- [ ] 필요한 공식 기술/논문/외부 전문 프로그램 조사 완료 **또는 NOT_NEEDED 사유 기록**
- [ ] 구현 후보를 실제 창작 행동·직접 편집 자유·실행/시간·성능·안전·복잡도로 비교
- [ ] 선택한 설계의 이유, 실패 가능성, 수정 파일·테스트·보호 범위 작성
- [ ] 지금 결정 불가능한 G2/G3/G4/G5 사항은 임시 가정·재검토 시점·관찰 방법 명시

**R4 결과 기록 필드:** research_scope, source_register(경로/URL, SHA·버전, 원문/요약, 재사용 여부), prior_decisions_and_rejections, existing_implementation_and_grade, external_research(조사 근거 또는 NOT_NEEDED), alternatives_and_choice, creative_freedom_risk, unverified_and_deferred, implementation_plan, test_plan.

이 필드는 각 CW의 시작·완료 evidence에 간결하게 넣는다. 설계 원문 전체를 복제하지 말고 파일·섹션·결정 ID로 정확하게 연결한다. 장문 조사가 실제로 필요하면 별도 연구 원문을 작성하고 이 마스터 플랜은 링크로 연결한다.

#### R5 — 구현 중 재조사 및 완료 검증 (매 CW 필수)

- 개발 중 예상과 다른 실제 신호·결과·API, 기존 결정과 충돌, 새 위험·대안이 나타나면 **해당 부분만 다시 조사**하고 설계/구현/시험을 업데이트한다.
- 선행 CW 조사 결과는 **자료 버전·코드 SHA·가정·검증 등급이 유효할 때** 재사용한다. 소스가 갱신됐거나 라이브러리의 현재 동작이 중요하면 다시 확인한다.
- 완료 시 조사 때 선택한 설계와 실제 구현의 차이, 누락된 아이디어·검증 수준·실패/다음 작업을 정직하게 기록한다. 조사 문서 작성만으로 CW 구현 완료가 되지 않는다.
- ChatGPT 독립 검증은 R1/R2 출처가 실제 코드·테스트로 이어지는지, R3가 필요한데 빠졌는지, 기각한 방식을 다시 들여왔는지, 기술을 도입하면서 창작 자유와 단순성이 줄었는지 검사한다. 누락은 조건부/불합격 사유다.
- **조사→구현→실제 실험→새 의문→필요한 재조사**의 반복 루프다. 처음부터 모든 세부 선택을 확정하라는 뜻이 아니며 사용자가 작품을 만들기 전에는 결정할 수 없는 UX/미학 판단은 G2/G5에 유예한다.

#### 조사 깊이 판단 예시

| CW | 내부 조사(항상) | 외부 조사 | 최소 결과 |
|---|---|---|---|
| CW-304 오디오 그래프 | UCR/RT 원문, model/execution, control-graph, fm, audio-engine, 오디오 테스트 | 실제 엔진 선택에 영향을 줄 때 Web Audio/Max·gen~/JUCE/Faust 등의 공식 DSP 기술 비교 | 샘플·지연·상태·PCM 근거, 실제 음악 편집 자유 검증 |
| CW-305 실제 시각 | Result↔Structure 결정, result-stage, plan, 기존 Mock·외부 이미지 | 실제 그래프 기반 GPU 렌더러를 고르기 위한 공식 API/성능 검증 | 노드 변경이 픽셀을 바꾸는 증거 |
| CW-505 Closure | Issue #40, CUT/TRAJ 원문, external-fragment, binding·state | 실제 TD/Blender 상태·리소스 API가 필요할 때 버전별 확인 | 원본 구조/재구성/추정/미보존 구분 |
| CW-703 새 코드 노드 | CORE 1, UCR/state/effect, session·Undo, 현재 보안 경계 | 런타임 격리·RT/JIT·라이선스·자원 예산 기술 비교 필수 | 코드 수정→진짜 출력 변화 및 실패 rollback |
| UI 문구/간단 버그 | 관련 UI 사용자 결정, 컴포넌트·테스트 | **NOT_NEEDED**: 외부 기술 선택 없음 | 짧은 근거·수정·회귀 시험 |
| 이미 완료된 작업 | 관련 사용자 원문·현재 코드 SHA·검증 테스트 | 새로운 기술 질문 없으면 **NOT_NEEDED** | 재개발 대신 근거를 적은 RECONCILED 판정 |


### ChatGPT 독립 검사 절차

**V0 증거 식별:** PR의 base/head SHA와 작성자 설명·diff 대조. 선행 브랜치 변경이 섞였으면 잘라서 검토.  
**V1 원문 추적:** Task 목적, 승인된 Issue/철학/보류된 세부 결정이 정확히 이행되는지 전문 확인.  
**V2 코드 추적:** 바뀐 파일뿐 아니라 실제 실행 경로·undo·모델·실제 결과·인접 모듈 영향까지 확인.  
**V3 테스트 검증:** 추가/수정 테스트가 실제 오류를 잡는지 반례, 통과 로그·명령·CI 인증; 선언·Mock을 실제 증거로 대체했는지 검사.  
**V4 실기기/시각:** real-app 필요하면 사용자 Windows 실물 증거 없이는 CONDITIONAL; 스크린샷 없는 UI 변경도 CONDITIONAL.  
**V5 철학 감사:** 새 모드/분류/데이터베이스 중복, 사용자 의미 강제, 무목적 급진 실험 미학 필터, 직접 편집의 삭제, 과도한 단순화, 가짜 원인 설명, 불필요한 복잡도 점검.  
**V6 판정:** PASS(필요 등급 모두), CONDITIONAL(작동하지만 필요한 실앱·승인·실측 미완료), FAIL(결함/근거 없음/철학 위반). FAIL에는 재현과 최소 수정 패킷 명시.

### Claude에게 넘기는 한 번의 작업 지시 형식

**문장 예시:** “PRODUCT_COMPLETION_BLUEPRINT_20261107의 W0 목표와 연결해 MASTER_EXECUTION_PLAN의 CW-300과 CW-301을 실제 작품 생성에 필요할 때 진행. 각 CW별 RESEARCH-PER-CW-01의 R0~R5와 SOURCE-DISCOVERY-PER-CW-01을 적용해 관련 GitHub Issue·댓글·일반/Draft PR·DOMINO 상세 원문/요약을 검색하고, 관련 USER_APPROVED 원문·반론·정정 전문과 현재 코드·테스트를 조사하며 출처 원장에 기록하고 최신 작업 브랜치·STATUS_REGISTRY와 중복 대조. 필요한 기술 선택에 한해 공식 문서·논문·전문 프로그램을 심화 연구하고 불필요하면 NOT_NEEDED 사유를 기록해. P0 선행 조건을 확인하고 해당 Task 목적/작업/합격 기준을 충족하도록 작은 커밋으로 구현. 전체 테스트와 변경 스크린샷(해당 시)을 실제로 검증. main merge 금지. 완료 후 evidence packet 형식으로 Task별 보고 및 Draft PR URL 제공. 승인 필요는 해당 부분만 분리하고 다른 승인 범위 작업은 중단하지 말 것.”  

**작업 모델 권장:** 일반 단위 기능·테스트·문서와 안정적인 리팩터링은 Sonnet / Medium. 고위험 UCR·스케줄러·새 알고리즘·다매체 실행·철학적 큰 UX 판단은 Opus / High(또는 그 시점 사용 가능한 동등한 상위 추론 모델). 짧은 사소한 수정만 Sonnet / Low. 실제 모델 메뉴·가격은 시점마다 확인. 모델 전환은 작업 목적/품질 기반, 모델 수/토큰 낭비 자체가 목적 아님.

### 최신 실행 우선순위 — PRODUCT-FIRST-20261107

**이 섹션은 이전의 단순 P0→P1→…→P11 순차 분류보다 실제 배정 순서에서 우선한다.** 원자 CW 번호/요구·증거 계약/원문·안전 게이트는 그대로 보존한다.

| 새로운 우선 순서 | 제품에 반드시 실제로 작동해야 하는 경험 | 기존 CW와 디자인 |
|---|---|---|
| **W0 첫 번째** | 사용자가 AI로 **없는 계산/알고리즘까지 실제 제작**해 하나의 시청각 완성 작품 Result를 보고, 직접 구조를 편집·Undo | CW-302/304/305/306, CW-700~704, CW-800 및 실제 Result 디자인 파일럿 |
| **W1** | 완성품에서 객체·소리·관계·부분 현상을 선택하고 실제 원본·state/Trace/원리와 연결하여 Closure로 뜯음 | CW-500~508 + 관련 Result/Structure/Inspector UX |
| **W2** | 뜯은 것을 변형·다른 매체/작품에 재조립, 매핑·분기·A/B·부분 채택·재발견 | CW-600~607, CW-802~805 + Mapping/Library/Branch UI |
| **W3** | 실제 AI가 구현→관찰→수정·Skill/새 조작기 제작하며 인간은 직접 편집/승인 | CW-700~707 + CW-605/606 + AI/Skill/Custom UI |
| **W4 (W0부터 병행)** | **22개 PNG 실제 픽셀 참고 기반 전면 비주얼 리디자인**, Result/노드/포트/노브/슬라이더/AI/Fragment/Library/Mapping/상태까지 실앱 적용 | CW-900~906 + Issue #44/#47 디자인 정본 |
| **W5 (W0부터 병행)** | 실제 자체 UCR 전문 DSP/GPU·시간/센서/외부 프로그램/기기와 완성품 생성 경로 증명 | CW-100~110, CW-200~209, CW-300~309, CW-400~408 |
| **W6** | 사용자 완성 작품 제작·보존·내보내기·비교 평가·제품화. 협업/실사용 전 공연 확장은 선택적 | CW-1000~1005, 필수 회귀/실사용, CW-1100~1105 조건부 |

**작업 우선 규칙:** 필요한 최소 소스 조사·현재 코드 대조와 중요한 선행 안전 계약을 먼저 하고 **바로 실제 결과를 만드는 개발**에 들어간다. Mock 테스트 통과·Windows CI green·AI 구조 제안 계약·CSS 테마만으로 어떤 WAVE도 완료 판정하지 않는다. 이번 사용자 불만의 직접 원인은 **기본 작품/AI/분해·조립이라는 제품 본체가 미완성**이라는 점이며, 문서 감사가 아니라 그 동작을 만들기 위한 설계·구현이 먼저다.

**디자인을 마지막에 몰아 처리하지 않는다:** 22개 원본·`VISUAL_REDESIGN_MASTER_RECORD_20261104.md`·`REFERENCE_ATLAS_22_20261104.md`를 `codex/ui-detail-references-2026-11-03` 브랜치에서 읽고, 각 새로운 Result/Structure/AI/Closure/Skill 화면을 구현할 때 동시에 실제 스타일·상태·조작을 고친다. 기존 배치/작동 원칙은 유지하되 **색·글꼴·아이콘·패널·노드·포트·노브·슬라이더 등을 전부 교체**한다. 사진 설명문만 보고 픽셀 직접 관찰을 생략하거나 이전에 불채택한 유사 네온 SF 시안을 반복하지 않는다.

**미완 항목은 지워서 끝내지 말 것:** 별도 청사진의 104개 요구와 101개 CW의 소스 대조를 하면서 새로운 세부 조항이 발견되면 요구 추적표와 해당 수직 슬라이스에 추가한다. 오래된 PROPOSED 문서를 USER_APPROVED로 승격하지 않는다. 전수 세부 검사를 앞세워 구현을 다시 멈추지 않는다.

## 4. 순차 실행 규칙과 병렬성

**중요 순서:** P0 기준선 → P1 실물 검증(물리 장치 필요 부분은 사용자/Claude 각자 준비) + P2 데이터 신뢰 → P3 실행 가능한 UCR 수직 슬라이스 → P4 실제 시간/부하 → P5 포착/Closure → P6 분기·도구화 → P7 AI 전문 제작 → P8 새로운 생성 원리 활용 → P9 전면 디자인 → P10 비교/제품화 → P11 선택적.
단, P9의 레퍼런스·Foundation 연구는 P1 이후 P3~P8과 병행 가능하고, P2의 순수 검증은 물리 Windows 작업 대기 중 계속 진행한다. **장치 검증이 없어 모든 개발이 멈추는 설계는 피한다.** 의존하는 최종 확정/병합/실제 엔진 성능 판정만 게이트에 둔다.

**병렬 금지:** 동일한 모델 스키마·작품 저장·external ACK/Undo·result renderer·같은 docs/working/TASKS.md를 두 에이전트가 동시에 바꾸는 상황.  
**병렬 허용 예시:** 독립적인 이미지 레퍼런스 분석과 실장비 테스트 준비; release notice 조사와 오디오 golden 테스트. 각각 단독 커밋/리뷰 및 마지막 정합성 재검사 필수.

## 5. 선행 작업 지도 (검증된 것과 미래 기능의 구별)

| 범위 | 지금 존재하는 것(코드 수준) | 진짜 남은 것 | 주요 근거 |
|---|---|---|---|
| 작품 상태/Undo | v3 typed graph, Command, dryRun, 외부 mapping graph migration | 장기 상태·effect·리소스·다중 매체 실행 계약 | model/types/commands/session, UCR_DESIGN_01 |
| 소리 | Web Audio FM 오실레이터·합성 및 OfflineAudioContext 테스트 | 실제 오디오 하드웨어, DSP 확장, RT compiler | audio-engine, loop/fm, audio-real E2E |
| 시각 | Mock renderer + 외부 TD·Blender 그림 중계 | 그래프 기반 진짜 자체 GPU/비주얼 실행, 실앱 검증 | result-stage, plan, VISUAL01_A_DESIGN |
| 외부 | TD/Blender 스크립트, Electron IPC, Max, loopback/fake-sdk | 실제 빌드별 API·성능·화면·안전/복구 | integrations, REAL_APP_CHECKLIST |
| 포착 | Mock/부분 trajectory Capture, 동작 기반 Fragment, 외부 OP snapshot Closure | 진짜 상태/원인·부분 관계 추출·Replay Contract | capture/trace/external-fragment/fidelity |
| 분기 | Version tree/3-way merge/부분 채택, 일부 외부 복사본 | 실시간 외부 effect 상태와 정확 재생/동기 A/B | branch/merge/external-history |
| AI | 제한된 로컬 parameter/route 제안·지원 기능 목록·CLI | 새 알고리즘/노드·실행·관찰·기술 수정 루프 | connections, cw.ts, PR #48 |
| 스킬 | 컨셉/일부 라이브러리·제스처 데이터 | 시연을 일반화하는 개인 도구·Skill Studio end-to-end | archive/08/09, DOMINO 002 |
| QA | CI unit/e2e-fake/fake-sdk/loopback, 시험목록 보존 | user-tried, real-app, long-run 장치, 제품 비교 | DEV_CHECKS, STATUS_REGISTRY |
| 디자인 | Result/Structure/50:50 배치, E3 토큰, 일부 E4 UI | 사용자 22장 원본을 직접 보고 전체 새 비주얼 적용 | Issue #47, 별도 reference branch |

### 실패할 때 다음으로 넘어가지 않는 기준

1. 같은 작품의 저장·원본·Undo가 깨졌으면 재현 및 수정까지 선행.
2. 실제 출력이 Mock이나 버전별 그림에만 나타나면 실제 엔진 성공 처리 금지.
3. 새로운 AI 생성 코드가 창작자가 직접 수정할 수 없으면 CORE 1 불합격.
4. 현상 포착이 원본 데이터만 저장하고 인과/가설을 구분하지 못하면 CORE 2는 미완료.
5. 매체 이동이 단순 값 매핑인데 생성 원리 이식으로 주장하면 CORE 3 미완료.
6. 새 기능명·메뉴·AI 모드가 하나 늘었다는 사실은 어떤 마일스톤의 성공 근거도 아니다.
7. 실제 사용자 작품에 대한 영향·미학적 선택이 필요하면 G5에 유예하고 기술 검증은 임시 작품에서 진행.

---

## 6. Claude에 바로 배정할 원자적 작업 패킷


### P0 — 증거 고정·기준선·중복 제거 (모든 작업 선행)

**목표/존재 이유:** 과거 계획의 완료 표시와 최신 실행 코드를 대조하여 동일한 일을 다시 개발하지 않는다. 이 단계는 제품 기능을 늘리지 않는다.

**담당 모델 권장:** Sonnet / Medium; 아키텍처·승인 충돌은 Opus / High. 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-000 — 현재 저장소 기준선 재획득

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-000 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-000) · 관련 자료: VISION, Issue #7, DOCSTATE, TASKS, OPEN. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** 없음; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** main, claude/loop-b, loop-c, loop-d, packaging, 별도 설계 브랜치 및 열린 PR·Issue의 head/base SHA를 다시 조회하고 DAG를 작성한다. 실행할 코드 베이스를 명확히 한 뒤 이전 커밋과 달라진 파일을 수집한다.
- **완료 수용 조건:** 단일 표에 코드 기준선, 계획 브랜치, 미병합 PR, 충돌 가능 파일, 검증일이 있고 어떤 브랜치를 대상으로 하는지 한 문장으로 재현 가능.
- **독립 검증 증거:** git rev-parse, git merge-base, git log --graph, 각 PR URL과 SHA, 변경 파일 목록을 제출.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-001 — 모든 파일 유형과 소스 근거 인덱싱

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-001 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-001) · 관련 자료: VISION, Issue #7, DOCSTATE, Archive 00 · 관련 DL: DL-029, DL-030; **필수 GAP:** GAP-029. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-000; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 루트·app·desktop·integrations·tools·docs/research·working·history·archive 00~28·prompts·워크플로를 실제 트리 기준으로 인덱싱한다. 바이너리와 원본 사진은 텍스트 소스와 분리하고 hash/파일 크기/확인 방법을 기록한다. 각 구현 Task에 관련 소스와 승인 원문 링크를 역으로 매핑한다.
- **완료 수용 조건:** 트리의 모든 경로가 인덱스에 1회 존재하며 텍스트·바이너리·미조회·읽기 오류와 검증된 내용을 혼동하지 않는다.
- **독립 검증 증거:** git ls-files, git hash-object, 경로별 source ledger, 누락 경로 수 0. 바이너리는 별도 검사 명시.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-002 — READ-STAGE-01 실제 준수 검증

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-002 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-002) · 관련 자료: VISION, Issue #7, DOCSTATE, TECH, TIMINGSRC · 관련 DL: DL-050. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-000; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** AGENTS.md와 CLAUDE.md, PROJECT_VISION, 기술 차용/개방성 철학, Issue #40 최신 결정 원문을 처음에 전문으로 읽는다. 다음 Task 시작마다 그 작업의 승인 원문·설계 원문 전체를 먼저 읽고 요약은 뒤에 활용한다. 최신 사용자 정정을 대조한다.
- **완료 수용 조건:** 각 Task 시작 기록에 정독 원문 경로·버전·충돌 여부와 적용 철학 판단이 있고 오래된 요약이 승인을 덮지 않는다.
- **독립 검증 증거:** task evidence에 read_sources_full, sha, corrections, acceptance alignment 기재.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-003 — 설계 상태와 구현 상태 재분류

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-003 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-003) · 관련 자료: VISION, Issue #7, DOCSTATE, DEC, AUDIT · 관련 DL: DL-007, DL-027; **필수 GAP:** GAP-031. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-000,CW-001,CW-002; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** PLAN_20261103, ROADMAP_UI, TASKS, STATUS_REGISTRY, CURRENT_STATE, PR #50의 Q01~Q30, Issue #39/#40 및 PR #58/#59를 한 행씩 대조한다. USER_APPROVED/PROPOSED/DEFERRED, CODE_PRESENT/TESTED/REAL_APP와 별도로 G0~G5 결정을 부여한다.
- **완료 수용 조건:** 완료한 작업은 재작업 목록에서 제외되고 부분 완료는 정확히 남은 검증 단위로 나뉜다. 과거 파일의 TODO를 그대로 현재 TODO로 옮기지 않는다.
- **독립 검증 증거:** 각 요구 ID마다 근거 PR·코드 파일·테스트 파일·측정 증거·결정 게이트·정합성 판정.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-004 — 자동·수동 검사 기준선 실제 실행

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-004 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-004) · 관련 자료: VISION, Issue #7, DOCSTATE, PROCESS, OPEN; **필수 GAP:** GAP-033, GAP-037. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-000,CW-003; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 확정한 코드 브랜치에서 의존성의 기존 잠금 파일을 이용해 app의 npm run check, desktop의 node --test, Python fake-sdk 및 loopback을 정해진 실행 절차로 재실행한다. 새 설치나 네트워크 요구는 별도 승인으로 격리한다.
- **완료 수용 조건:** 검사가 모두 통과하거나 실패별 재현·원인·해결 Task가 등록된다. e2e-fake를 real-app이라고 부르지 않는다.
- **독립 검증 증거:** 정확한 command, OS·Node·npm·Python 버전, 종료 코드, 로그/시험 목록, 실패 테스트명, 실행 SHA.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-005 — TEST-INVENTORY와 CI 커버리지 무결성

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-005 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-005) · 관련 자료: VISION, Issue #7, DOCSTATE, AUDIT, P3; **필수 GAP:** GAP-033. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-004; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** app/test-inventory.json과 unit/E2E/desktop/fake-sdk 테스트 목록 및 CI job을 대조한다. skip·rename·삭제로 검사 시간이 줄어든 착시를 탐지하고, 브랜치 전용 패키징 워크플로와 공식 CI 차이를 표시한다.
- **완료 수용 조건:** 누락 시험/새 시험/실행하지 않은 시험을 명시하며 CI 전체 검사와 로컬 빠른 검사 구별. 테스트 성공만으로 하드웨어 성공을 주장하지 않는다.
- **독립 검증 증거:** node app/tools/test-inventory.ts, CI 실행 URL 또는 미실행 이유, 검사 목록 diff.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-006 — 중복 구현·상태 저장소 책임 지도

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-006 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-006) · 관련 자료: VISION, Issue #7, DOCSTATE, Archive 15, UCR. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-003,CW-004; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** CONCEPT_MAP와 UCR_DESIGN_01 및 code의 composition/links/pictures, 문서·외부 Undo, AI·GUI·CLI 경로, Library/Fragment/Branch 상태 저장소를 추적해 동일 책임 중복과 파생 뷰를 구별한다.
- **완료 수용 조건:** 기술적으로 진짜 독립 책임만 남고, 기능 이름마다 새 엔진·전역 탭·영속 DB를 만들자는 제안이 명확히 배제된다.
- **독립 검증 증거:** 단일 source-of-truth 책임표, 실현된 코드 호출 그래프, 제거 후보별 보존 기능 및 회귀 테스트.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-007 — 두 가지 종단간 창작 기준 작품 고정

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-007 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-007) · 관련 자료: VISION, Issue #7, DOCSTATE, Archive 22, Archive 23 · 관련 DL: DL-001, DL-003, DL-011, DL-012, DL-026, DL-027; **필수 GAP:** GAP-017. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-003,CW-004; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 시험 A는 기록된 바람→실제 입자 생성→실제 FM 소리 제어, 시험 B는 현상 포착→원리 조사→편집 가능한 추출→다른 매체 이식→개인 도구화로 준비한다. 성공 전의 가짜 영상/음향과 실제 실행을 별도 표시한다.
- **완료 수용 조건:** 각 과제에 입력·기대 구조 변화·대체 불가한 창작 행동·원본 보전·측정·실패 시나리오가 있고 동일 시드/데이터로 재현 가능.
- **독립 검증 증거:** 작품 fixture 2개, 시나리오 서술과 요구 ID, 실행 전 baseline 장면/오디오/검사 로그.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-008 — 문서 진실성 및 오래된 안내 정리

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-008 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-008) · 관련 자료: VISION, Issue #7, DOCSTATE, DEC, AUDIT · 관련 DL: DL-023, DL-029, DL-030; **필수 GAP:** GAP-029. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-003; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** app/README.md, PROTOTYPE.md, manual-data.ts, PLAN_20261103 및 옛 ROADMAP의 Mock-only 서술과 현재 FM 음향 구현·UCR v3 현황이 충돌하는지 확인한다. 참조 원문과 history는 수정하지 않는다.
- **완료 수용 조건:** 실제 제공되는 기능과 불가능한 기능 안내가 일치하고 오디오 실출력·MOCK 시각·외부 앱 연동의 정확한 경계가 분명하다.
- **독립 검증 증거:** 변경 전후 문장 근거, app UI/manual 문구 테스트, 소스 기록 링크.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-009 — Claude→ChatGPT 검증 인계 자동 형식 확립

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-009 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-009) · 관련 자료: VISION, Issue #7, DOCSTATE, PROCESS · 관련 DL: DL-030; **필수 GAP:** GAP-029, GAP-033. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-003,CW-005; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 매 Task 종료 때 한 개 JSON/Markdown 증거 패킷에 Task ID, branch/base/head SHA, 파일 diff, 재현 명령, test-grade, 사용자 체험 필요 여부, 리스크, 스크린샷 링크, 승인 게이트, 미완료를 기록한다. 비밀·기기 경로·사용자 개인 파일은 제외한다.
- **완료 수용 조건:** 사용자가 Task ID와 PR만 알려도 ChatGPT가 실제 변경과 상태를 독립 조회하여 PASS/CONDITIONAL/FAIL을 매길 수 있다.
- **독립 검증 증거:** 예시 evidence packet 1건을 작성하고 관련 SHA를 의도적으로 바꿔 검증 거부하는 음성 검사.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P1 — Windows 실행·실제 전문 프로그램 검증 (P0 후, 병합 전)

**목표/존재 이유:** fake-sdk/loopback을 실제 사용자 PC와 구별한다. WIN-BUILD-Q 미승인은 일괄 배포 자동화를 차단하지만 기존 수동 시제품 시험을 멈추지는 않는다.

**담당 모델 권장:** Sonnet / Medium(체크·수정), Opus / High(외부 상태/Undo 충돌). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-100 — Windows 빌드 경로와 승인 게이트 판단

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-100 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-100) · 관련 자료: DEC, OPEN, CONNSTAT, Issue #30. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-004; **결정/승인 게이트:** G4·WIN-BUILD-Q 승인 전 자동 빌드 금지.
- **구현·검토 범위:** 기존 desktop-package.ps1, tools/package-windows.sh, packaging/loop-c-3d1ccd8의 workflow와 DEV_CHECKS §8, WIN-BUILD-Q를 대조한다. 이미 만들어진 실행본 수동 구동과 신규 GitHub 자동 패키징을 분리한다.
- **완료 수용 조건:** 무단 GitHub Actions 자동 빌드·다운로드·서명/배포가 시작되지 않고 현재 조건에서 가능한 수동 검증 경로가 확정된다.
- **독립 검증 증거:** 패키징 입력/해시/출력 경로 표와 WIN-BUILD-Q 질문 원문, 시도하지 않은 작업 명시.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-101 — 깨끗한 Windows 시제품 실행

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-101 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-101) · 관련 자료: DEC, OPEN, CONNSTAT, Issue #7, Issue #7 댓글 6691849274; **필수 GAP:** GAP-013, GAP-037. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-100; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 고정된 개발 SHA를 실제 Windows 독립 창에서 시작하고 첫 실행·종료·재시작·잠금 파일·데이터 경로·로그·한글 폰트·안전한 종료를 확인한다. 서버 수동 실행 없이 사용 가능한 범위를 따로 판정한다.
- **완료 수용 조건:** 앱이 실제 창으로 열리고 오류와 사용 데이터 위치를 재현 가능하게 보고하며 Web UI 성공을 EXE 성공으로 바꾸어 말하지 않는다.
- **독립 검증 증거:** Windows 버전, 빌드 파일 해시, 화면 캡처, 시작/종료 로그, 실패한 경우 빈 화면/오류 스택.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-102 — TouchDesigner 설치 및 영상 수신

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-102 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-102) · 관련 자료: DEC, OPEN, CONNSTAT, Issue #30, EXT · 관련 DL: DL-020; **필수 GAP:** GAP-013. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-101; **결정/승인 게이트:** G4·사용자 실제 PC 필요.
- **구현·검토 범위:** REAL_APP_CHECKLIST #1.1~1.3과 #1.12를 새 TD 프로젝트에서 수행한다. touchdesigner_setup.py를 적용하되 기존 /cw_probe가 있으면 거절, 실제 JPEG/OP·TOP 필름 스트립/연결/드롭 프레임을 관찰한다.
- **완료 수용 조건:** 실제 TD가 생성한 결과 영상과 노드 구조가 앱에서 맞게 보이고 느릴 때 상태가 정직하다; 수행하지 못한 항목은 미확인.
- **독립 검증 증거:** TD 정확한 빌드·새 프로젝트·설치 콘솔·앱 FPS/구조 화면 사진·로그·원본 불변 확인.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-103 — TouchDesigner 쓰기·Undo·신호 왕복·식 안전

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-103 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-103) · 관련 자료: DEC, OPEN, CONNSTAT, EXT, Issue #7; **필수 GAP:** GAP-002, GAP-011, GAP-012. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-102; **결정/승인 게이트:** G4·새 전용 프로젝트만.
- **구현·검토 범위:** 체크 #1.4~1.11 및 #1.13을 실행한다. 고정 값 수정/Undo, 동시 수정 충돌, TD 종료 중 미확인 ACK, 조각 바인딩과 식 안전 목록, /cw/sound 실제 음향 조절과 send_from_td Value Change를 확인한다.
- **완료 수용 조건:** 수신/적용/미확인 구분, 외부 값 충돌시 무단 덮어쓰기 금지, 표현식 실행 여부 표시, 되먹임 루프 없음이 실제 TD에서 확인된다.
- **독립 검증 증거:** 변경 전후 TD 값·앱 상태·ACK·Textport 오류·원본 회복·음향 기록.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-104 — Blender 실제 구조·값·실시간 화면

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-104 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-104) · 관련 자료: DEC, OPEN, CONNSTAT, EXT, Issue #30 · 관련 DL: DL-020; **필수 GAP:** GAP-003, GAP-005, GAP-012. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-101; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** REAL_APP_CHECKLIST #2.1~2.6 수행. 새 Blender 장면과 blender_bridge.py로 객체/모디파이어 구조 관찰, 숫자 편집/Undo/동시 수정 충돌, TD→Blender 맵핑·앱 중계 재연결을 검증한다.
- **완료 수용 조건:** fake_bpy가 아닌 Blender 버전에서 구조가 올바르고 대상 사용자 파일을 바꾸지 않으며 ACK와 관측이 일치한다.
- **독립 검증 증거:** Blender 버전/장면/전후값/스크린샷·브리지 로그, Undo 후 정확한 값.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-105 — Blender 영상→TD 합성과 이미지 계약

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-105 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-105) · 관련 자료: DEC, OPEN, CONNSTAT, EXT, Issue #7 · 관련 DL: DL-064; **필수 GAP:** GAP-006, GAP-013. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-102,CW-104; **결정/승인 게이트:** G4·정확한 픽셀 속성 실측.
- **구현·검토 범위:** 체크 #2.7~2.9와 MEDIA-CONTRACT-01 실행. Blender->Desktop->TD 실제 텍스처의 줄 방향, 종횡비, 픽셀 형식, 색 공간, 알파, 사이즈 변경, 화면 끄기/재연결을 구별한다.
- **완료 수용 조건:** 위아래 뒤집힘·색/알파/크기 문제를 재현하고 고치며 거짓 프레임/오래된 프레임 표시를 막는다.
- **독립 검증 증거:** 실제 TD Script TOP/Blender viewport 동시 캡처, 프레임 metadata와 적용 로그.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-106 — Max 9 양방향 연동

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-106 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-106) · 관련 자료: DEC, OPEN, CONNSTAT, Issue #30, CONN · 관련 DL: DL-020. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-101; **결정/승인 게이트:** G4·새 Max 테스트 패치만.
- **구현·검토 범위:** creative_workstation.maxpat, max_receiver.js를 실제 Max 9의 Node for Max 환경에서 실행. /cw/amount, 읽기 요청, from_max, 전송 횟수·값 범위·재연결·노드 포트와 충돌 검증한다.
- **완료 수용 조건:** 가짜 max-api 테스트 밖의 실제 객체/메시지 왕복이 확인되고 실패시 원인과 안전한 복구를 남긴다.
- **독립 검증 증거:** Max 버전·패치/Max Console·UDP 캡처·편집 Undo/상태 비교.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-107 — 작품 저장·라이브러리·버전 Windows 복구

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-107 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-107) · 관련 자료: DEC, OPEN, CONNSTAT, Archive 08, Archive 09; **필수 GAP:** GAP-020. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-101; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** REAL_APP_CHECKLIST #3.1~3.5: 저장 안 한 변경/실험 버전 복구, 파일 import/export, 실제 소리와 그래프 연결, Inspector 실제 실행 경로. 손상 프로젝트·용량 초과도 시험한다.
- **완료 수용 조건:** 원본 파일을 덮어쓰지 않고 복구 가능, library 손상은 조용히 삭제하지 않으며 음향 on/off와 그래프가 연결된다.
- **독립 검증 증거:** 강제 종료 전후 JSON 해시, 버전 tree, Undo 확인, 오류/복구 UX 영상.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-108 — Windows 장치 기반 오디오·부하 확인

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-108 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-108) · 관련 자료: DEC, OPEN, CONNSTAT, Archive 19, Archive 20. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-101,CW-107; **결정/승인 게이트:** G3·실제 장치 필요.
- **구현·검토 범위:** 실제 오디오 인터페이스·스피커/헤드폰에서 FM 발음을 청취하고 장치/샘플레이트 전환, 음량 0·NaN, 8 voice 임시 상한, 클릭·xrun·CPU 부하를 기록한다. 위험 출력 방지를 위해 초기 음량 낮게.
- **완료 수용 조건:** Chromium OfflineAudioContext 공식 측정과 실제 장치 결과를 구분하고, 음량 안전/실패/브라우저 정책·메모리·지연 문제를 분리한다.
- **독립 검증 증거:** 장치/드라이버 버전·샘플레이트·버퍼·소리 파일·CPU/xrun 관찰, 무음/클립 분석.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-109 — 실앱 결함 수정 패킷과 본류 병합 후보

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-109 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-109) · 관련 자료: DEC, OPEN, CONNSTAT, AUDIT, Issue #7 댓글 6695033247. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-102,CW-103,CW-104,CW-105,CW-106,CW-107,CW-108; **결정/승인 게이트:** main 병합은 사용자 명시 승인.
- **구현·검토 범위:** 각 fail을 재현 테스트 먼저 추가해 작은 커밋으로 해결한다. PR #43/#52와 loop-d의 선후 관계, 본류와 역사 코드 변경을 세 방향 비교해 사용자 병합 승인에 필요한 자료만 준비한다.
- **완료 수용 조건:** 전부 PASS가 아니어도 정확한 실패와 복구 근거가 있고 중복 cherry-pick·원본 소실·무단 main merge가 없다.
- **독립 검증 증거:** 버그별 재현 로그, 변경 diff, unit/fake/loopback/real-app 등급, 충돌 해결 목록.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-110 — 시각 MOCK 제거의 기능 보존 게이트

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-110 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-110) · 관련 자료: DEC, OPEN, CONNSTAT, EXT, Issue #38. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-102,CW-105,CW-109; **결정/승인 게이트:** G4·창작 기능 축소 시 사용자 승인.
- **구현·검토 범위:** VISUAL01_A_DESIGN A6을 재검토한다. 실제 TD/Blender 출력으로 대체되는 장면/결과 선택/캡처/프리뷰·랜덤 시작 등의 기존 기능이 사라지는지 식별하고, 영상 통로 검증 후 단계별 제거 또는 명시적 임시 유지로 결정한다.
- **완료 수용 조건:** 실제 결과가 보이는데 Mock이 성공인 듯 남지 않고, 외부 프로그램이 없을 때 빈 화면으로 사용자 작업을 예고 없이 삭제하지 않는다. 기존 직접 창작 행위 감소는 사용자 확인 전 진행하지 않는다.
- **독립 검증 증거:** Mock 코드 사용처 목록, before/after E2E, 실제 Windows 시연, 기능 동등성/미지원 표.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P2 — 작품 데이터 신뢰성과 공통 명령 기반

**목표/존재 이유:** 실제 창작에서 잃을 수 없는 것은 원본, Undo, 상태와 신호의 진실성이다. 신규 엔진보다 기존 기반을 먼저 신뢰 가능하게 만든다.

**담당 모델 권장:** Sonnet / Medium(테스트·마이그레이션), Opus / High(저장 구조·외부 상태). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-200 — 통합 명령 계약과 타입 보호

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-200 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-200) · 관련 자료: HANDOFF, UCR, OPEN, Archive 25, Command research. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-041 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-003,CW-004; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** model/types, validate, commands, history, session의 프로젝트 v3 데이터 경계·리비전·원자적 transaction·AI scope·읽기/쓰기 key를 실제 예시로 감사한다. UI·CLI·외부 변경 경로를 같은 정책으로 매핑한다.
- **완료 수용 조건:** invalid edges/type/delay, stale read/write, delete-incidence, multi input, payload limits가 조용히 통과하지 않는다. 실행 불가 미디어 구조도 보존하고 왜 실행 못하는지 알려 준다.
- **독립 검증 증거:** commands/session/model 단위·property-based 음성 시험, 동일 입력의 before/after hash.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-201 — GUI·CLI·AI 변경 의미 동등성 확장

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-201 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-201) · 관련 자료: HANDOFF, UCR, OPEN, Archive 08, Issue #33 · 관련 DL: DL-008, DL-025. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-200; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** loop-d equivalence.test.ts의 12개 명령을 실제 UI 행동과 단지 문서 저장소 호출 간 차이로 분류한다. cw.ts check/plan/apply, 외부 파라미터/분기/Undo까지 공통 실행 결과·오류 코드·한계 비교를 확대한다.
- **완료 수용 조건:** API-first common core가 명령/오류/Undo에서 일치하며 불일치한 경로는 고쳐지거나 공개적으로 지원하지 않는다고 표기된다.
- **독립 검증 증거:** 추가 동등성 테스트, CLI JSON, UI E2E, 사용자·AI 권한 차이 표.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-202 — 데이터 형식·v2→v3 호환성

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-202 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-202) · 관련 자료: HANDOFF, UCR, OPEN, DEC, REQQUEUE. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-200; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 외부 링크가 composition의 TD→mapping→Blender 노드로 이주하는 변환을 재검사한다. 순서·ID 충돌·누락 데이터·동일 링크 중복·schemaVersion 변화를 검사하고 레거시 fixture를 보전한다.
- **완료 수용 조건:** 모든 지원 이전 파일을 원본 불변으로 열며 저장→다시 열기의 의미가 변하지 않는다. 알 수 없는 상태는 오류와 복구 선택지 제시.
- **독립 검증 증거:** v2/v3 corpus 왕복·golden JSON·fuzz 오류 테스트, 이주 diff.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-203 — 안전한 작업 복구의 범위 확장

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-203 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-203) · 관련 자료: HANDOFF, UCR, OPEN, Archive 10, Command research; **필수 GAP:** GAP-020. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-031, UIR-032, UIR-033, UIR-034, UIR-087, UIR-088, UIR-089, UIR-090 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-202; **결정/승인 게이트:** 영속 포맷 변경은 별도 사용자 확인.
- **구현·검토 범위:** recovery.ts의 단일 프로젝트 자동저장·버전 32개·Undo 기록 미포함을 확인하고, 작품/라이브러리/버전/외부 의존성과 사용자 기대를 분리하여 내구성 계약과 충돌 정책을 정한다.
- **완료 수용 조건:** 강제 종료·부분쓰기·창 중복·버전 교체·저장소 부족에서 최소한 원본과 정상 백업을 보호하며 잃은 범위를 정직히 표시한다.
- **독립 검증 증거:** 충돌 상황 fixture, 복구 후 revision·library·branch hash 비교, E2E 재시작.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-204 — 라이브러리 자산 저장 기반

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-204 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-204) · 관련 자료: HANDOFF, UCR, OPEN, Archive 08, Archive 09. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-018, UIR-019, UIR-020, UIR-021, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-084, UIR-085, UIR-086 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-203; **결정/승인 게이트:** G3·새 영속 포맷 승인 필요.
- **구현·검토 범위:** 현재 localStorage MAX_ITEMS 200과 2MB 프로젝트 한도, thumbnail base64, 외부 조각을 측정한 후 원자적 DB+파일 blob 스토어·검증된 쓰기/복구·검색·이주 전략을 소규모 실험한다. 영구 무제한을 주장하지 않는다.
- **완료 수용 조건:** 대량 캡처에서 저장 실패/손상/부분 쓰기·복구가 안전하고 실제 저장·검색 성능과 임시 limit 완화 근거가 존재한다.
- **독립 검증 증거:** 이주 전후 item ID/lineage/bytes hash, 수천 작은 asset 스트레스 및 파일/용량 실패 시험.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-205 — 라이브러리 파일 import/export와 전송

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 실물 프로젝트 import의 원본 보존·외부 에셋/의존성·구조 분석 범위 기록.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-205 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-205) · 관련 자료: HANDOFF, UCR, OPEN, Archive 08, REQ · 관련 DL: DL-061; **필수 GAP:** GAP-034. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-043, UIR-044, UIR-045, UIR-046, UIR-047 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-204; **결정/승인 게이트:** 외부 설치·재배포는 사용자 승인.
- **구현·검토 범위:** 기존 import/export + 훼손 경고에서 외부 파일, media asset ref, binding 누락, 버전 충돌을 포함하는 패키징 경로를 설계한다. 절대 경로·숨김 파일·스크립트 권한의 유출을 거부한다.
- **완료 수용 조건:** 작품을 다른 작업환경에서 열 때 없어진 자산은 추적 가능하고 원본과 복사본이 무심코 결합되지 않는다.
- **독립 검증 증거:** 작은·큰 자산 왕복, tampered ZIP/JSON, 상대 경로 탈출, ID 충돌·부분 실패 테스트.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-206 — 외부 ACK·Undo와 작품 트랜잭션 일관성

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-206 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-206) · 관련 자료: HANDOFF, UCR, OPEN, EXT, DEC; **필수 GAP:** GAP-002, GAP-003, GAP-012. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-200,CW-103,CW-104; **결정/승인 게이트:** G4·원본 외부 파일 변경 승인 별도.
- **구현·검토 범위:** DocumentStore Undo, ExternalHistory, external-edits의 적용됨/거절/알 수 없음, expect precondition, 시간순 재실행을 비교한다. TD/Blender 물리 부작용은 순수 그래프 Undo와 다르므로 분산 경계 및 보상 전략을 정의한다.
- **완료 수용 조건:** 외부 명령이 실패하면 내부 history가 성공으로 이동하지 않고, 연결 끊김 중 복구·이미 수정된 상태의 충돌이 명시된다.
- **독립 검증 증거:** external-edits + desktop + fake-sdk + real-app 경쟁 조건, 재전송/idempotency/ack-loss 시뮬레이션.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-207 — 외부 코드와 파일 접근 신뢰 경계

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 불신 프로젝트 코드/파일/장치·외부 네트워크 접근 격리·사전 승인·비밀 보호.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-207 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-207) · 관련 자료: HANDOFF, UCR, OPEN, Archive 11, Issue #2; **필수 GAP:** GAP-011, GAP-027, GAP-037. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-044 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-200,CW-206; **결정/승인 게이트:** 새 프로세스 권한·코드 실행은 사용자 승인.
- **구현·검토 범위:** Electron sandbox, preload IPC allowlist, TD safe AST, Blender driver/외부 URL, localhost 포트, 플러그인 파일, 무해한 코드 이식과 악성 페이로드 거부를 모델링한다. 새 임의 코드 실행을 현재 권한으로 열지 않는다.
- **완료 수용 조건:** 외부 프로그램 내 위험 식은 값으로 고정+알림, 상대 프로세스/디스크/네트워크 권한 상승이 없고 취약 부분이 테스트된다.
- **독립 검증 증거:** 보안 음성 테스트, IPC payload size/type, path traversal, expression bypass, port attacker threat matrix.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-208 — 실행 지원 여부의 정확한 표시

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-208 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-208) · 관련 자료: HANDOFF, UCR, OPEN, Archive 11, Archive 23. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-200,CW-201; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** plan.ts executor, control-graph 지원 부분, model/execution Mock checker, audio/visual/relay 연결 범위와 GUI 안내를 하나로 정리한다. 동일 노드라도 소리만 실제/그림은 Mock일 수 있음을 유지한다.
- **완료 수용 조건:** 각 노드·출력·매체 연결이 wired/fixed/mocked/unsupported/reconstructed/unknown으로 의미상 정확히 표시되며 사용자는 제한을 확인할 수 있다.
- **독립 검증 증거:** Plan/GUI/CLI 공통 report golden tests, 한 연결 제거 시 실제 출력·표시 변화.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-209 — 기본 품질·안전 회귀 세트 강화

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-209 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-209) · 관련 자료: HANDOFF, UCR, OPEN, Archive 11, Issue #2. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-202,CW-207,CW-208; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 랜덤/과도 graph, feedback, NaN/Inf, 파일 오류, 대량 포트, 빈 프로젝트, Unicode, 키보드 초점, Undo 중 외부 응답 늦음 등을 smoke에서 재현한다. 테스트 우회/skip 금지와 CHECK-ONCE 규칙을 유지한다.
- **완료 수용 조건:** 발견한 모든 회귀에 최소 1개 검사가 있고 PR full check와 위험도별 quick check의 경계가 명확하다.
- **독립 검증 증거:** app npm run check + desktop tests + Python fake SDK, test-inventory 차이, 수동 회귀 보고.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P3 — UCR가 실제로 결과를 만드는 수직 슬라이스

**목표/존재 이유:** 그래프 모델에서 사용자가 바꾸는 노드가 실제 생성 결과를 움직이도록 한다. 선행 실험 A(바람→입자→FM 소리)를 최우선으로 실증하며 외부 프로그램 단순 중계를 완성으로 보지 않는다.

**담당 모델 권장:** Opus / High(컴파일·실행 경계), Sonnet / Medium(모듈 구현·회귀). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-300 — UCR typed 작품/상태/effect 계약 보완

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-300 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-300) · 관련 자료: UCR, Archive 15, P3, Archive 13, Archive 14. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-001, UIR-002, UIR-003, UIR-004 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-200,CW-208; **결정/승인 게이트:** G1·데이터 의미/저장 형식 영향은 승인.
- **구현·검토 범위:** Composition/Node/PortDomain의 장기 의미, 내부 state slot, pure/nonpure effect, 모듈 업데이트 시간, 실행 불가 구조 보존, 원본·revision·Lineage를 정한다. 기존 v3를 함부로 폐기하지 말고 migration안을 비교한다.
- **완료 수용 조건:** 새 코드 노드/시뮬레이션/센서 입력을 같은 작품에 저장할 수 있고 상태 의존성과 외부 부작용을 검증 가능하게 표현한다.
- **독립 검증 증거:** TYPE-01/STATE-01/CUT-01 원문, schema+validation fixture, 이전 파일 roundtrip.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-301 — 편집 그래프→실행 계획 수직 일치

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-301 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-301) · 관련 자료: UCR, Archive 15, P3, Archive 14; **필수 GAP:** GAP-010. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-300; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** plan(project)의 정적 executor 보도 기능을 확장해 매체별 실행기, cross-rate connection, feedback/delay, resource ownership, outputs를 컴파일 대상에 실제 연결한다. 0-delay cycle은 몰래 64회 펼치지 않는다.
- **완료 수용 조건:** 실행 불가 graph를 보존하면서 명확한 차단 원인을 출력하고, graph 수정 후 실제 output plan이 갱신된다.
- **독립 검증 증거:** cyclic/split/merge/missing-resource fixtures, check/plan GUI/CLI 동일성.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-302 — 분야별 실행기의 공통 계약

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-302 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-302) · 관련 자료: UCR, Archive 15, P3, Archive 14, Archive 21 · 관련 DL: DL-064, DL-065. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-301; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** Audio RT, GPU/Video/3D, Event/Control, Sensor/External의 init/update/read/write/dispose·time unit·state effect·resource cost·error recovery 계약을 최소 수직 기능에 맞춰 정의한다.
- **완료 수용 조건:** 실제 수행 영역별 특수성을 유지하면서 동일 Composition에서 스케줄되고 임시 Mock fallback은 결과에 명시된다.
- **독립 검증 증거:** executor contract tests, unsupported kind, hot reload cleanup, cross-domain connect 음성 테스트.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-303 — 실제 제어 실행기와 데이터 원천

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-303 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-303) · 관련 자료: UCR, Archive 15, P3, Archive 16, Archive 17; **필수 GAP:** GAP-025, GAP-030. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-001, UIR-002, UIR-003, UIR-004, UIR-052, UIR-053, UIR-054, UIR-055 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-302; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** seeded wind, mapper, delay, control sum을 고정 ID가 아닌 실제 그래프의 source→port→edge로 평가한다. 원래 seed의 소리/시각이 분기되어도 계산이 일치해야 한다. 센서가 없으면 기록된 샘플을 시간/지터와 함께 활용한다.
- **완료 수용 조건:** 임의의 새 sensor·mapper·delay를 추가하거나 연결을 바꾸면 실제 downstream output이 변하고 orphan node는 반영되지 않는다.
- **독립 검증 증거:** 위상/시간 단위/피드백 golden tests, 100개 seed 회귀, 성능 추적.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-304 — FM 이후 확장 가능한 실제 오디오 그래프

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-304 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-304) · 관련 자료: UCR, Archive 15, P3, Archive 14, Archive 21; **필수 GAP:** GAP-009. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-302,CW-303; **결정/승인 게이트:** G3·임의 코드 RT 실행은 엄격한 격리 후.
- **구현·검토 범위:** 현재 FM oscillator/voice mixer/soft limiter에서 오디오 입출력, 다수 source, sample-accurate control, metering, offline render와 안전한 오류 경계를 가진 DSP 실행 계획으로 작은 확장을 한다. 프로 오디오 엔진 완성을 과장하지 않는다.
- **완료 수용 조건:** 새 DSP 코드 노드가 실제 PCM을 바꾸고 Graph 결과에 연결되지 않으면 소리가 없으며 NaN/클립/CPU 과부하가 격리된다.
- **독립 검증 증거:** OfflineAudioContext 주파수·스펙트럼·에너지/NaN 테스트, 실제 장치 G3 보고.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-305 — 실제 GPU 입자/비주얼 첫 조각

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-305 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-305) · 관련 자료: UCR, Archive 15, P3, Archive 14, Archive 21; **필수 GAP:** GAP-024. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-056, UIR-057, UIR-058, UIR-059 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-302,CW-303; **결정/승인 게이트:** G3·새 엔진 기술 선택 검토.
- **구현·검토 범위:** result-stage의 deriveMock 고정 시각에서 벗어나 그래프를 따른 실제 GPU 또는 검증 가능한 영상 시뮬레이션 노드와 출력계를 만든다. 기존 TD/Blender 영상은 독립 전문 실행 경로로 유지한다.
- **완료 수용 조건:** 두 개의 전혀 다른 생성 그래프가 서로 다른 실제 픽셀을 만들고 값을 변경하면 렌더가 바뀐다. source를 삭제하면 결과도 사라지며 데모 전용 하드코딩 없음.
- **독립 검증 증거:** 고정 시드 프레임 hash/픽셀 변화/비교 영상, 계측 GPU·CPU, fallback 설명.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-306 — 하나의 바람→입자→FM 실제 상호작용

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-306 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-306) · 관련 자료: UCR, Archive 15, P3, Archive 23, DM3 · 관련 DL: DL-002; **필수 GAP:** GAP-006, GAP-009. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-001, UIR-002, UIR-003, UIR-004, UIR-056, UIR-057, UIR-058, UIR-059 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-303,CW-304,CW-305; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 기록된 바람 변화로 입자 상호작용을 구동하고, 입자 상태가 FM modulation index나 사용자 정의 DSP 관계를 다시 바꾸는 실제 순환 작품을 만든다. 매체간 단위/레이트 및 Delay를 작품 안에 표시한다.
- **완료 수용 조건:** 단일 작품에서 노드 값을 바꾸면 픽셀과 PCM에 실제로 인과 변화가 생기며, 각각 원본 JSON에서 재현 가능한 실행 경로가 남는다.
- **독립 검증 증거:** 시험 A 실제 스크린+WAV+graph/plan trace, controls off test, A/B 기존 외부 체인 대비 검증.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-307 — 타입·단위·레이트 변환/명시적 피드백

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-307 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-307) · 관련 자료: UCR, Archive 15, P3, Archive 16, Archive 17 · 관련 DL: DL-002, DL-066, DL-067; **필수 GAP:** GAP-009, GAP-010, GAP-030. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-041 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-306; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** control/audio/image/event 포트 경계를 기술하고 Hz·dB·거리·색·벡터 등의 물리 단위와 샘플/프레임/틱 사이 변환, 보간, aliasing, Delay 상태를 표현한다. 자동 변환이 거짓 의미를 만들면 거부하고 직접 선택할 수 있게 한다.
- **완료 수용 조건:** 연결이 실제 입력 신호를 보존/변환하는 범위가 정확하고 0-delay loop·불명 단위는 침묵 속에서 정상화하지 않는다.
- **독립 검증 증거:** cross-rate ramp/impulse tests, anti-alias/latency 측정, broken loop preservation.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-308 — 구조 수정→실제 출력 일치 회귀

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-308 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-308) · 관련 자료: UCR, Archive 15, P3, Archive 25; **필수 GAP:** GAP-006. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-306,CW-307; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 추가·복제·삭제·연결 교체·Parameter 변경·Undo/Redo·AI propose 같은 단일 명령으로 실제 audio/visual output이 일치하게 한다. Mock 단계 정직성 표시도 갱신한다.
- **완료 수용 조건:** 화면의 인과 선과 실제 엔진의 의존 그래프가 동일; 노드를 꺼 보면 해당 기여만 사라지고 다른 원본 상태는 보존된다.
- **독립 검증 증거:** 구조·소리·프레임 동시 snapshot 테스트, 외부 연결 없는 localhost 수직 E2E.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-309 — RT·GPU 실행 자원 수명 안전

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-309 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-309) · 관련 자료: UCR, Archive 15, P3, Archive 18, Archive 21 · 관련 DL: DL-071. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-302,CW-308; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 그래프 재구축 중 오디오 callback 차단, GPU buffer 누수, 렌더 구독 중복, 비동기 폐기 상태, 실패한 shader/computation 격리를 검사한다. 실패 시 원본과 마지막 정상 실행 계획을 보존한다.
- **완료 수용 조건:** 50회 반복 수정·작품 전환·Undo 후 자원이 누수되지 않고 패닉·오디오 폭음/영상 결손이 제어된다.
- **독립 검증 증거:** stress/regression trace, resource alloc/release counters, 오류 rollback golden tests.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P4 — RT-01·TIME-01·LAT-01·PERF-01 실측 심화

**목표/존재 이유:** 실시간 직접 조작이 AI의 코드 생성 지연에 끌려가지 않도록 하며, 시간·지연·비용을 측정에 따라 결정한다.

**담당 모델 권장:** Opus / High(스케줄러·RT 경계), Sonnet / Medium(계측/테스트). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-400 — 공통 시간·타임스탬프 계약

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-400 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-400) · 관련 자료: Archive 18, P4, DEC, Archive 19, Archive 20 · 관련 DL: DL-069; **필수 GAP:** GAP-004, GAP-008, GAP-023. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-035, UIR-036, UIR-037, UIR-038, UIR-069, UIR-070, UIR-071, UIR-072 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-307; **결정/승인 게이트:** G3 실측 전 임계 수치 임시.
- **구현·검토 범위:** audio samples, render frames, event/control ticks, 외부 TD/Blender 시각, cue/beats, recording clocks 사이 timestamp domain과 monotonic order를 명시한다. wall-clock과 engine time을 혼동하지 않는다.
- **완료 수용 조건:** 동일 이벤트가 영역별 정확한 표시 시점과 변환된 timestamp를 가지며 오디오/영상/센서 버퍼 지연과 누락을 표현한다.
- **독립 검증 증거:** clock drift/speed-up/pauses/replay 단위 테스트, time domain schema.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-401 — Fast Path 사용자 조작 및 RT 안전

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-401 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-401) · 관련 자료: Archive 18, P4, DEC, Archive 17, Archive 19 · 관련 DL: DL-067, DL-068; **필수 GAP:** GAP-038. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-400; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 노브·센서·MIDI 이벤트는 AI 호출 없이 bounded update 경로로 전송한다. smoothing·atomic parameter snapshot·error clamp를 분리하고 높은 입력 빈도에서 렌더와 소리의 지터를 관찰한다.
- **완료 수용 조건:** 입력 burst에도 UI·오디오 처리 생존, 최신 값 유실 범위가 보고되며 실시간 경로에서 임의 코드 컴파일이 수행되지 않는다.
- **독립 검증 증거:** input burst/latency jitter 테스트, callback deadline/queue overflow trace.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-402 — Shadow Runtime 준비·arm·commit

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-402 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-402) · 관련 자료: Archive 18, P4, DEC, Archive 19, OPEN · 관련 DL: DL-068, DL-069; **필수 GAP:** GAP-008, GAP-023, GAP-039. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-301,CW-401; **결정/승인 게이트:** G3·실제 장치 측정.
- **구현·검토 범위:** 새 그래프/코드 변경은 작업 쓰레드에서 검증/컴파일/리소스 사전 준비→선택한 적용 시점 arm→실시간 영역 안전 교체 commit을 구현한다. 실패/취소/이전 실행 계획 복원을 제공한다.
- **완료 수용 조건:** 다음 비트/마디/cue/즉시 등의 사용자 지정된 적용 시점에서 안전 전환되고 실패는 원본 계획으로 되돌아간다.
- **독립 검증 증거:** 경계 timestamp diff, 100회 취소·중복 적용·phase reset, xrun 측정.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-403 — 외부 영상·오디오 레이턴시 계측

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-403 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-403) · 관련 자료: Archive 18, P4, DEC, Archive 19, Archive 20 · 관련 DL: DL-070; **필수 GAP:** GAP-039. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-400,CW-401,CW-105; **결정/승인 게이트:** G3/G4 실측 필요.
- **구현·검토 범위:** TD→Blender 현재 loopback p50/p95와 실제 Blender CPU·출력 경로를 각각 측정하고 캡처 timestamp, frame number, overflow, stale input을 기록한다. 포토다이오드/loopback 장치를 쓰는 경우 기준을 별도 표기한다.
- **완료 수용 조건:** 같은 시계/다른 시계의 시간차를 잘못 빼지 않고 부품별 delay와 최종 perceptual latency를 분리한다.
- **독립 검증 증거:** 환경·장치·샘플수·p50/p95/최댓값·방법·raw trace, GPU/CPU idle 비교.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-404 — 오디오 전문성의 검증 경계

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-404 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-404) · 관련 자료: Archive 18, P4, DEC, Archive 14, Archive 20 · 관련 DL: DL-070. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-304,CW-402; **결정/승인 게이트:** G3·플랫폼별 드라이버 별도.
- **구현·검토 범위:** 실제 오디오 장치의 sample-rate switching, ASIO/WASAPI 후보, multichannel, jitter, limiter, metering, 장치 연결 해제·재연결, 안전한 지연 보상을 시험한다. 외부 DAW와 동급이라고 선언하지 않는다.
- **완료 수용 조건:** 음향 엔진이 부하/장치 변화에서 정직한 상태를 나타내고 비교 오디오의 수학적 지표와 청감 검증이 따로 존재한다.
- **독립 검증 증거:** PCM/FFT/peak/RMS, 실제 디바이스 xrun, 드라이버·버퍼·CPU, hearing-safe limit.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-405 — 실제 시각 실행 자원/퍼포먼스 모델

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-405 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-405) · 관련 자료: Archive 18, P4, DEC, Archive 21, Archive 14 · 관련 DL: DL-071; **필수 GAP:** GAP-024. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-305,CW-403; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** GPU 작업·렌더/후처리·영상 인코드·메모리 복사·외부 프레임 큐 비용을 실측하여 graph/perf inspector에 필요한 최소 정보만 기록한다. 항상 표시할 UI는 만들지 않는다.
- **완료 수용 조건:** 생성 그래프 변화 후 지연이 늘어나는 구간을 구분하며 오래된 프레임/메모리 누수·프레임 드롭을 확인 가능.
- **독립 검증 증거:** 10분/1시간 반복 workload, p95 rendering, heap/GPU/copy bytes counters.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-406 — 센서·MIDI·외부 IO 첫 실제 입력

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-406 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-406) · 관련 자료: Archive 18, P4, DEC, Archive 16, Archive 19; **필수 GAP:** GAP-025, GAP-030. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-035, UIR-036, UIR-037, UIR-038, UIR-073, UIR-074, UIR-075, UIR-076 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-401,CW-403; **결정/승인 게이트:** G4·장치/권한은 사용자 승인.
- **구현·검토 범위:** 기록 파일로 시작한 wind 입력을 실제 장치 값과 바꿀 수 있도록 typed event/control I/O 계약을 개발한다. 장치 없는 컴퓨터에선 deterministic playback으로 진행하고 live camera/Arduino/MIDI 확장은 검증 뒤 한다.
- **완료 수용 조건:** 센서 unplug/replug/rate change로 같은 작품 정의가 깨지지 않고 입력 원본 타임스탬프는 보존된다.
- **독립 검증 증거:** record/replay parity, unplug/reconnect, out of range and jitter, 원본 raw samples.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-407 — 샘플·프레임·이벤트 기록 계약(TRAJ)

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-407 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-407) · 관련 자료: Archive 18, P4, DEC, Archive 24, Archive 25; **필수 GAP:** GAP-025, GAP-030. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-400,CW-406; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** TRAJ-01/02를 실제 입력과 상태 이벤트에 연결해 원본 샘플 시간·Command/effect log·checkpoint·gap·replay grade를 저장한다. 원본 sensor raw와 편집용 interpolation을 분리한다.
- **완료 수용 조건:** 과거 현상 재실행이 정확히 같은 것/근사인 것/미복원인 것이 자동 명시되며 소급 포착이 장치 메모리 한계를 숨기지 않는다.
- **독립 검증 증거:** time series with drops, replay diff, gap labels, memory budget measurements.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-408 — 실행 계획 성능 최적화의 선택적 적용

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-408 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-408) · 관련 자료: Archive 18, P4, DEC, Archive 21, DOMAUD · 관련 DL: DL-071; **필수 GAP:** GAP-024. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-060, UIR-061, UIR-062, UIR-063, UIR-064 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-405,CW-407; **결정/승인 게이트:** G3·벤치 수치 실측 후 선택.
- **구현·검토 범위:** typed graph에서 변경된 부분만 재계산, resource reuse, DAG batching, bounded snapshot 등 병목이 실측된 곳만 전문 기술을 연구·채택한다. 최적화 때문에 feedback·정밀도·모듈 자유를 몰래 축소하지 않는다.
- **완료 수용 조건:** 같은 작품의 신호·PCM·영상 차이를 수치로 비교하면서 이전 대비 실제 p95/자원 지표 개선 또는 기각 이유가 남는다.
- **독립 검증 증거:** pre/post profile, audio delta/null test, image diff, sample accuracy, fallback.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P5 — 발견→포착→원리 조사→해체 가능한 Closure

**목표/존재 이유:** 결과를 단순 파일로 보존하는 것이 아니라 실제 생성 구조·조건·상태·의존성과 함께 선택적으로 추출한다.

**담당 모델 권장:** Opus / High(Closure/원인 경계), Sonnet / Medium(캡처·인터페이스). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-500 — 결과 화면의 실제 대상 선택/참조

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-500 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-500) · 관련 자료: Archive 25, P5, Archive 23, Archive 24, Archive 26 · 관련 DL: DL-017, DL-034; **필수 GAP:** GAP-005. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-056, UIR-057, UIR-058, UIR-059 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-305,CW-308; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 현재 Mock 입자 좌표/외부 TD TOP 필름 스트립 선택을 조사하고 실제 GPU 결과 요소/외부 단계/소리 구간을 안전한 stable ID·timestamp·revision에 연결한다. 불가능한 픽셀→OP 매핑은 추정 표시한다.
- **완료 수용 조건:** Result 선택→실제 Structure의 정확한 producer가 강조되며 하나의 클릭이 잘못된 그래프 수정으로 이어지지 않는다.
- **독립 검증 증거:** hit-test/selection stable ID, 2개 출력 소유권 fixture, 외부 pixel ambiguity tests.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-501 — 다중 입구와 Selection Expression

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-501 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-501) · 관련 자료: Archive 25, P5, Archive 26, Issue #7 댓글 6565352059 · 관련 DL: DL-013, DL-014, DL-019, DL-033, DL-035, DL-039. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-500; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** CAP-01 최신 사용자 정정대로 물체/움직임/생성 규칙 함께 선택, 시간은 보조로 한다. 드래그·제스처·음성 아닌 텍스트·AI 지시·구간 선택을 동일한 선택 대상으로 연결하되 처음부터 다단계 wizard를 강요하지 않는다.
- **완료 수용 조건:** 한 결과의 일부와 다중 비연속 대상·관련 생성 경로를 표시할 수 있고 모호할 때 사용자가 고를 대상만 묻는다.
- **독립 검증 증거:** pixel/3D/audio/graph sample selection and ambiguity tests, Undo irrelevant check.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-502 — Capture와 실시간 타임 윈도우 연결

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-502 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-502) · 관련 자료: Archive 25, P5, Archive 24, Archive 26, Issue #40 댓글 6600051884; **필수 GAP:** GAP-004, GAP-038. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-407,CW-501; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** capture.ts와 trace.ts의 5/10/30/60초·30Hz 고정 예제를 실제 timestamped window로 연결한다. 이벤트·음향·영상·물체 상태·변경된 revision의 보존 범위/프레임 손실을 구분한다.
- **완료 수용 조건:** 잡은 순간이 원래 작품을 변경하지 않고 저장·검색되며 data gap, missing history, truncation 경고와 다음 재생 가능성 등급을 정확히 알려 준다.
- **독립 검증 증거:** capture-before/after hash, continuous vs dropped traces, long/short windows, file reload.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-503 — 원인 Trace: 실제 구조와 AI 추정 분리

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 원본 구조·실행 관측과 결과의 인과 후보 구분, 개입 전후 근거.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-503 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-503) · 관련 자료: Archive 25, P5, Archive 24, DM4 · 관련 DL: DL-034, DL-035, DL-036, DL-072; **필수 GAP:** GAP-005. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-009, UIR-010, UIR-011, UIR-012 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-301,CW-500,CW-502; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** plan influence/CAUSE-PROBE-01 knock-out을 실제 GPU, audio, external OP까지 확대한다. 구조 실행 경로·관찰된 신호 기여·상관관계·AI 가설의 증거 등급을 별도로 기록한다.
- **완료 수용 조건:** 사용자가 왜 생겼는지 조사할 때 실제로 읽은 node/edge/state와 검증되지 않은 추론을 구별하고 결과 하나에서 여러 원인 가능성을 유지한다.
- **독립 검증 증거:** remove-one/perturb-one counterfactual 실험, known-cause synthetic fixtures, TD unknown pixels 실패 설명.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-504 — Fragment의 열린 편집 단위

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-504 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-504) · 관련 자료: Archive 25, P5, Archive 26, DM3. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-077, UIR-078, UIR-079, UIR-080 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-501,CW-503; **결정/승인 게이트:** 새 작품 데이터 의미 변화는 승인.
- **구현·검토 범위:** 고른 물체뿐 아니라 비연속 signal segment, 상호작용 관계, 수식, state, feedback, visual chain, 오디오 조각 등을 편집 가능한 graph substructure 형태로 추출하는 공통 표현을 정한다. 고정 카탈로그는 최소화한다.
- **완료 수용 조건:** 조각이 재생 가능한 실제 source를 포함하거나 부족한 의존성 목록이 있고, 어떤 새 종류의 생성 규칙도 사전에 닫힌 메뉴 때문에 잘리지 않는다.
- **독립 검증 증거:** small/recursive/feedback/external dependency cut fixtures, serializer roundtrip.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-505 — Closure: Interface/Bindings/Lineage/state/effect

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-505 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-505) · 관련 자료: Archive 25, P5, HANDOFF, Archive 26 · 관련 DL: DL-072; **필수 GAP:** GAP-011. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-300,CW-504; **결정/승인 게이트:** G3/G4 외부 상태 실제 API 검증.
- **구현·검토 범위:** external-fragment의 input/ref/socket·guessed state/effect, BIND-EDIT-01을 실제 resource/state/event 선언으로 확장한다. 원본 fingerprint·버전·바깥 입력·권한·재생 의존성을 명시한다.
- **완료 수용 조건:** Dependency missing 상태에선 실행 불가·부분 가능·재구성 중 구분, 원본 구조를 임의 변경하거나 없는 내부 상태를 발명해 넣지 않는다.
- **독립 검증 증거:** TD/Blender/own DSP 조각별 side-effect/feedback fixture, Lineage hash, missing binding reports.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-506 — Extraction Cut Inspector의 최소 상호작용

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-506 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-506) · 관련 자료: Archive 25, P5, Archive 26, Visual Master · 관련 DL: DL-008; **필수 GAP:** GAP-039. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-504,CW-505; **결정/승인 게이트:** G2 실제 사용자 조작 후 기본 UI 확정.
- **구현·검토 범위:** 이미 결정된 관찰 경계와 실행 의존성 컷을 분리해 사용자에게 기본 결과 선택 후 꼭 필요한 외부 입력 소켓만 보여준다. 원할 때 실제 code/graph/state/effects까지 펼치고 임시 수정 결과를 미리 본다.
- **완료 수용 조건:** 기본 조작 단계를 늘리지 않으며 사용자가 어떤 외부 값을 유지/제거/새로 대체할지 이해하고 되돌릴 수 있다.
- **독립 검증 증거:** 2~3가지 실제 컷 과제 UI 녹화, missing dependencies/error/Undo tests.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-507 — 실제 원리 추출의 충실도 검증

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 원본 확인/관측/실험 지지/재구성/미검증 가설의 정확한 증거 등급.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-507 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-507) · 관련 자료: Archive 25, P5, HANDOFF, OPEN · 관련 DL: DL-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-502,CW-505; **결정/승인 게이트:** G3/G4 실측.
- **구현·검토 범위:** 현재 deterministic-mock/approximate 표시를 실제 audio/GPU/TD/Blender 상태의 replay contract와 결합하고, 원본과 일치하는 범위, 상태 미복원, 외부 파일 접근 불가 등을 구체적으로 보여 준다.
- **완료 수용 조건:** 소리만 같고 상태가 다른 결과를 정확 재현으로 표시하지 않으며 측정 가능한 오류와 확인 불가능한 항목이 함께 제시된다.
- **독립 검증 증거:** PCM/frames/graph/state diff, captured replay, negative case unknown runtime.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-508 — 재구성·역발명 후보의 정직한 출발점

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 유일하지 않은 원리 복원은 복수의 가설·재구성 후보로 표현.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-508 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-508) · 관련 자료: Archive 25, P5, DM5, SIX, Archive 24. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-503,CW-507; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 알고리즘 소스가 없는 관찰 결과에는 여러 가능한 생성 모델을 제시하고 원본 원인 복원이라고 속이지 않는다. 실제 원본 구조가 있는 경우에는 cause probe를 우선한다.
- **완료 수용 조건:** 사용자가 원인 분석과 대체 원리 발명을 구별해서 선택하며 AI 가설이 작품을 자동 덮어쓰지 않는다.
- **독립 검증 증거:** 동일 출력/다른 알고리즘 반례, source-present vs source-absent UX, evidence provenance.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P6 — Branch·A/B 비교·부분 채택·개인 도구의 보존

**목표/존재 이유:** 기존 Undo와 3-way merge를 근간으로 부분 결과와 생성 원리를 안전하게 편집·재사용한다.

**담당 모델 권장:** Sonnet / Medium, 충돌/외부 효과는 Opus / High. 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-600 — 분기 스냅샷과 버전 트리

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-600 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-600) · 관련 자료: Archive 10, P6, DM9, REQ · 관련 DL: DL-022, DL-056; **필수 GAP:** GAP-004, GAP-019, GAP-020, GAP-023. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-031, UIR-032, UIR-033, UIR-034, UIR-069, UIR-070, UIR-071, UIR-072, UIR-081, UIR-082, UIR-083, UIR-084, UIR-085, UIR-086 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-203,CW-502; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** branch.ts/recovery.ts의 base/current snapshots, parent IDs, capture timestamp, branch history와 external revision을 연결한다. 옛 저장본·삭제된 부모·원본 변경/새 분기의 의미를 정리한다.
- **완료 수용 조건:** 원본을 수정하지 않는 실험 분기, 트리 재구성, 저장/불러오기/복구에서 branch ID와 lineage 보존.
- **독립 검증 증거:** A→B→C/분기 merge/file roundtrip, restarted app E2E, orphan parent report.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-601 — 3-way 병합의 의존성·효과 경계

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-601 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-601) · 관련 자료: Archive 10, P6, Archive 08, Archive 25 · 관련 DL: DL-056, DL-063. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-600,CW-505,CW-206; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** mergePlan/mergeOps의 param/node/edge/route/pictures를 외부 resources, dynamic state, effect dependencies로 넓히고 충돌을 선택적으로 해결한다.
- **완료 수용 조건:** 서로 다른 편집을 자동 합칠 수 있지만 같은 리소스/port/실제 외부 오브젝트 충돌은 사용자에게 보여주며 어떤 버전을 왜 채택했는지 남는다.
- **독립 검증 증거:** conflicting graph/TD/Blender file-state scenario, error and Undo one step.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-602 — 원본과 실험의 A/B 결과 동기 비교

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-602 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-602) · 관련 자료: Archive 10, P6, DM4, DM8 · 관련 DL: DL-019, DL-062; **필수 GAP:** GAP-018, GAP-019. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-005, UIR-006, UIR-007, UIR-008 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-600,CW-400; **결정/승인 게이트:** G2/G3.
- **구현·검토 범위:** 버전별 소리/영상/3D/그래프를 같은 시간 기준에서 비교하고 같은 장면의 재생 정확도 등급을 붙인다. 실제 두 실행기가 동시에 불가능하면 그 제한을 보여준다.
- **완료 수용 조건:** 변화가 소리에서만/시각에서만/둘 다에 영향을 주는지 확인 가능하며 audio crossfade만으로 graph morph라고 주장하지 않는다.
- **독립 검증 증거:** sync frames/PCM diff, side-by-side UI, external unverified labels.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-603 — 결과 일부 선택→구조까지 가져오기

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-603 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-603) · 관련 자료: Archive 10, P6, DM9, Archive 25 · 관련 DL: DL-056, DL-062, DL-063; **필수 GAP:** GAP-019. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-601,CW-602,CW-507; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 현재 objectDiff, picked node/edge/param/route merge 기능을 실제 Fragment Closure로 확장해 선택한 특성에 필요한 node/state/binding만 합친다.
- **완료 수용 조건:** 원본을 보존하며 선택하지 않은 media/모듈레이션/상태는 바뀌지 않고 실패 시 전체 transaction 롤백.
- **독립 검증 증거:** partial adoption positive/negative tests, dependency missing, Undo exact.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-604 — 조각 재사용의 외부 독립성

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부 원리 조각을 다른 작품/매체에 재바인딩·변형·원본 보호.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-604 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-604) · 관련 자료: Archive 10, P6, Archive 25, DM3, Archive 16 · 관련 DL: DL-072. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-005, UIR-006, UIR-007, UIR-008, UIR-018, UIR-019, UIR-020, UIR-021, UIR-077, UIR-078, UIR-079, UIR-080, UIR-084, UIR-085, UIR-086 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-603,CW-505; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 한 작품에서 추출한 Fragment를 다른 작품·매체·장치에 적용할 때 binding wizard 아닌 필요한 최소 연결 탐색을 제공한다. 특정 TD/Blender 경로가 없으면 대체 입력 소켓으로 제시한다.
- **완료 수용 조건:** 도구가 원래 전용 프로젝트 경로에 하드코딩되지 않으며 원본이 없어진 경우도 고장 이유·수정 경로를 안다.
- **독립 검증 증거:** cross-project scene copy, renamed paths, missing asset, binding fallback and replay.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-605 — 시연 행동의 Skill 후보 도출

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부 제작 사례의 절차·원리 Skill 후보와 실제 시연 Skill을 구별.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-605 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-605) · 관련 자료: Archive 10, P6, Archive 08, DM2 · 관련 DL: DL-043, DL-044, DL-057, DL-058, DL-059; **필수 GAP:** GAP-022, GAP-038. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-009, UIR-010, UIR-011, UIR-012, UIR-077, UIR-078, UIR-079, UIR-080 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-600,CW-604; **결정/승인 게이트:** G5 어떤 행동을 도구화할지는 실제 작업.
- **구현·검토 범위:** 사용자의 반복 gestures/commands를 기록해 단순 매크로 재생과 조건화된 재사용 도구를 구별한다. AI가 일반화한 가설은 별도 branch와 실험 증거를 가지며 사용자 의도 대신 자동 채택하지 않는다.
- **완료 수용 조건:** 한 번 만든 도구를 다른 조건에서도 수정 가능하고 오작동 시 이전 안정 revision으로 되돌릴 수 있다.
- **독립 검증 증거:** macro vs reusable-tool comparison, variable binding tests, no accidental global changes.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-606 — Skill Studio 버전/테스트/권한

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). Skill 승인·버전/권한·검증에 사용자의 등록 선택 유지.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-606 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-606) · 관련 자료: Archive 10, P6, Archive 09, Archive 08, Visual Master · 관련 DL: DL-045, DL-046, DL-057, DL-058, DL-059, DL-060, DL-061. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-009, UIR-010, UIR-011, UIR-012 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-605,CW-207; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 기존 DL-058~061에 맞게 기본/시연/AI 추출 스킬의 내용, 테스트, 실패시 차단, 버전 pin, 삭제/복원/마이그레이션을 설계·시범 구현한다. 별도 거대 스킬 시스템을 재발명하지 않는다.
- **완료 수용 조건:** 실행 가능한 검증된 스킬과 제안·미검증 스킬을 분리하며 사용자의 작품이 선택한 revision을 고정한다.
- **독립 검증 증거:** skill dry-run/negative/undo/versioning tests, library roundtrip, permissions.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-607 — 시험 B 전체 포착→이식→도구화 검증

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-607 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-607) · 관련 자료: Archive 10, P6, Archive 23, Archive 25, DM2. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-508,CW-604,CW-606; **결정/승인 게이트:** G3/G5.
- **구현·검토 범위:** 흥미로운 실제 입자/오디오 현상 포착, 인과 조사·추출, 다른 매체·다른 작품 적용, 수정 가능한 개인 Skill 저장 및 재사용을 하나의 프로젝트 세트로 수행한다.
- **완료 수용 조건:** 원본 포착과 이식된 생성 원리, 새로운 도구가 각기 실제 코드/graph로 남고 결과 출력만 복제한 데모가 아니라는 사실을 제3자가 검증할 수 있다.
- **독립 검증 증거:** 시험 B 녹화, fixture/PCM/frames, provenance, independent ChatGPT acceptance.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P7 — AI 전문 제작·새 알고리즘 발명 능력

**목표/존재 이유:** LLM의 답변이 아니라 실제 편집 가능한 프로젝트 구조와 동작 결과를 만드는 능력. 한 개 baseline agent가 입증되기 전 다중 에이전트 엔진을 늘리지 않는다.

**담당 모델 권장:** Opus / High(새 AI 기술·계약), Sonnet / Medium(도구 래퍼·실험 반복). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-700 — 전문 창작 도구 capability discovery

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부 앱의 실제 프로젝트 구조 조회/실행 관찰 API capability 검증.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-700 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-700) · 관련 자료: AIHIST, P7, Issue #46, Archive 08, Archive 27 · 관련 DL: DL-015; **필수 GAP:** GAP-021, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-052, UIR-053, UIR-054, UIR-055 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-201,CW-206; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 기존 OP_HELP/cw capabilities/TD·Blender snapshot/Max 연동을 AI가 실제 지원하는 읽기/쓰기/관찰/Undo/권한 목록으로 일관되게 발견하도록 한다. 설치 안 된 전문 프로그램은 자동 있다고 가정하지 않는다.
- **완료 수용 조건:** AI에게 지원하지 않는 기능을 자신 있게 제안하지 않고 정확한 범위와 오류 코드를 반환한다.
- **독립 검증 증거:** CLI/GUI/AI 공통 capability snapshot, TD/Blender/Max 없는 환경 음성 시험.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-701 — 단일 AI 작업 계약과 안전한 계획 제안

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-701 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-701) · 관련 자료: AIHIST, P7, Issue #46, Archive 08, AIPLAN · 관련 DL: DL-006, DL-009, DL-010, DL-013, DL-014, DL-015, DL-025, DL-047, DL-048, DL-049, DL-051; **필수 GAP:** GAP-001, GAP-016, GAP-021, GAP-022, GAP-035, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-027, UIR-028, UIR-029, UIR-030, UIR-065, UIR-066, UIR-067, UIR-068 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-700,CW-207; **결정/승인 게이트:** 새 비용/모델 설치는 승인.
- **구현·검토 범위:** Issue #46/PR #48을 연구 근거로 사용자 입력을 inspect→plan→dry-run→apply→observe→repair로 변환한다. 단일 모델·bounded tool calls를 baseline으로 하고 모델 수/미학 점수로 의도를 판단하지 않는다.
- **완료 수용 조건:** AI가 실제 graph 변화, read/write key, base revision, 사용자 수정 보전, 비용/권한 경계를 제시하며 변경 전 계획을 볼 수 있다.
- **독립 검증 증거:** 신선한 프로젝트와 stale revision, 위험 scope, malformed AI JSON, zero calls fallback.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-702 — AI가 실제 구조를 만들 수 있는 명령 확장

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-702 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-702) · 관련 자료: AIHIST, P7, Issue #46, HANDOFF, AIPLAN · 관련 DL: DL-048, DL-049, DL-051, DL-053; **필수 GAP:** GAP-001, GAP-021, GAP-022, GAP-035, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-027, UIR-028, UIR-029, UIR-030 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-701,CW-300; **결정/승인 게이트:** 새 code 실행 범위는 별도 승인.
- **구현·검토 범위:** 기존 parameter suggestion/route suggestion을 넘어 typed node/edge/ports/state/code/asset/branch generation으로 확장하되 모든 변경은 동일 transaction·undo·lineage로 제출한다.
- **완료 수용 조건:** 한 문장으로 새 node topology를 구성할 수 있고 제약 위반/지원 불가를 거짓 성공으로 반환하지 않는다.
- **독립 검증 증거:** different graph plans, single transaction atomicity, hallucinated ids, external app permission.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-703 — 안전한 사용자 정의 코드 노드 첫 수직 슬라이스

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부에서 배운 원리 기반의 새 코드/노드 실제 실행·사용자 편집.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-703 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-703) · 관련 자료: AIHIST, P7, Issue #46, Archive 08, Archive 13 · 관련 DL: DL-008, DL-009, DL-018, DL-065; **필수 GAP:** GAP-007, GAP-022, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-022, UIR-023, UIR-024, UIR-025, UIR-026 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-702,CW-309; **결정/승인 게이트:** 코드 실행 권한·보안 경계 사용자 승인.
- **구현·검토 범위:** 매체별 작은 코드 계약과 입력/출력/상태/effect 선언을 사용하고 구조화된 source editing, 제한된 API, compile-time schema, resource budget, 명시적인 실패 rollback을 구현한다. RT callback에서 무제한 AI 코드를 eval하지 않는다.
- **완료 수용 조건:** 기존 노드가 지원하지 않는 생성 규칙을 새 코드로 실행하며 코드를 한 줄 바꾸면 실제 PCM 또는 픽셀이 변한다.
- **독립 검증 증거:** unit sandbox + build/compile + offline render + malicious code negative + source diff.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-704 — 새 알고리즘 제안→검증→수정 반복

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 원리 연구→새 계산법 생성→실험→실제 작품 결과 루프.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-704 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-704) · 관련 자료: AIHIST, P7, Issue #46, AIPLAN, AIEVAL · 관련 DL: DL-010; **필수 GAP:** GAP-007, GAP-035, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-703,CW-701; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** AI가 결과/오류/예상 신호/실제 signal/구조를 읽고 기술적으로 수정하는 제한된 재시도 루프를 설계한다. 사용자 미학과 감정을 AI 자체 점수로 대체하지 않는다.
- **완료 수용 조건:** 실패한 shader/DSP는 마지막 정상 작품을 보존하고 모델의 자기평가가 아닌 객관 신호·구조·성능 기준으로 기술 오류를 수정한다.
- **독립 검증 증거:** first-fail/second-success/always-fail examples, retry cap, costs, material rollback.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-705 — 기술 선례 조사·차용·변형 체계

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 타인의 프로젝트 원리와 공식 문헌 비교, 차용/변형/독립 구현의 법적·기술적 근거.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-705 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-705) · 관련 자료: AIHIST, P7, Issue #46, TECH, Archive 05 · 관련 DL: DL-037, DL-050, DL-052; **필수 GAP:** GAP-032, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-703; **결정/승인 게이트:** 새 라이브러리/설치/상업적 배포 승인.
- **구현·검토 범위:** 학술·전문 원자료를 실제 문제와 관련 있을 때 조사하고 외부 연결·허용 라이브러리·독립 구현·신규 변형·보류를 비교한다. GPL/특허/재배포와 기능 개방성까지 기록한다.
- **완료 수용 조건:** 같은 유명 알고리즘을 새 발명이라 포장하지 않고, 활용 결과가 사용자가 실제로 조작할 수 있는 구조인지 확인한다.
- **독립 검증 증거:** 기술 비교표·공식 원자료·코드 출처·라이선스·기술 범위·제품 효과.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-706 — AI 전문 과제 A/B/C 정당 비교

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-706 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-706) · 관련 자료: AIHIST, P7, Issue #46, AIEVAL, AIGAP · 관련 DL: DL-073; **필수 GAP:** GAP-037, GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-701,CW-705; **결정/승인 게이트:** G3/G4·유료 호출은 별도 승인.
- **구현·검토 범위:** PR #48 TEST 01 TD, TEST 02 Max DSP, TEST 03 Blender 절차 3D, TEST 04 Max↔TD 합작을 A 기본 모델+tools, B A+docs/skills, C B+관찰/기술 수정으로 비교한다. 동일 예산·과제·제약을 유지한다.
- **완료 수용 조건:** 단일/복수 모델의 실제 이득과 기술 자율성 한계를 측정하고 unsupported tools/비밀/비용을 숨기지 않는다.
- **독립 검증 증거:** 모델·비용·토큰·시도·성공/실패·사용자 개입·구조 수정가능성의 run manifest.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-707 — 필요할 때만 전문 모델 협업

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-707 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-707) · 관련 자료: AIHIST, P7, Issue #46, Archive 27, Archive 28 · 관련 DL: DL-073; **필수 GAP:** GAP-040. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-706; **결정/승인 게이트:** 모델 설치·추가 과금/권한 명시 승인.
- **구현·검토 범위:** Laya/LLM/오디오·3D 모델 등 후보를 반드시 단일 baseline 대비 성능·지연·비용이 나아질 때만 제안한다. 특정 후보를 설치·통합한 것처럼 표시하지 않는다.
- **완료 수용 조건:** 다중 모델은 옵션이며 실제 개선이 없으면 단일 모델을 유지; AI 간 무한 피드백·토큰 낭비를 방지한다.
- **독립 검증 증거:** A/B 성능표, bounded orchestration tests, failure budget.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P8 — 열린 생성 규칙의 직접 창작 (CORE 1~3)

**목표/존재 이유:** 여섯 가지 새 구상은 여섯 모드가 아니다. P3·P5·P7 위에서 하나의 작업 경험에 필요한 능력으로 합친다.

**담당 모델 권장:** Opus / High(창작 원리 설계), Sonnet / Medium(세부 구현/검증). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-800 — 미지원 생성 법칙 요구를 실제 코드로

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-800 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-800) · 관련 자료: DOMCORE, SIX, P8, Archive 23, AIPLAN · 관련 DL: DL-004, DL-005, DL-006, DL-018; **필수 GAP:** GAP-007, GAP-031, GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-703,CW-704; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 예측 오류에 따라 발진기 변조량이 바뀌는 신호 생성 또는 동등한 사용자 정의 실험을 코드·graph/state로 표현하고, 기존 FM preset의 이름만 바꾼 것이 아닌 실제 계산 차이를 보여준다.
- **완료 수용 조건:** 프로그램 개발자의 기존 NodeKind에 없는 알고리즘이 실행·미리보기·수식 수정·저장·Undo되고 물리/수학적 안정성 제한을 설명한다.
- **독립 검증 증거:** 원본과 수정된 PCM/FFT·source diff, 동적 입력 파형, 단위·테스트.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-801 — 개체 간 생성 관계 직접 수정

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-801 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-801) · 관련 자료: DOMCORE, SIX, P8, DM3, DOMARCH · 관련 DL: DL-004, DL-005; **필수 GAP:** GAP-031, GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-041 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-500,CW-800; **결정/승인 게이트:** G2 실사용 검토.
- **구현·검토 범위:** 두 입자 또는 발진기 사이 결합 규칙을 Result에서 선택해 Structure의 코드/상태/피드백에 연결한다. 관계를 기본 최상위 객체로 강제하지 않고 존재하는 graph 계산을 편집하는 문맥 도구로 구현한다.
- **완료 수용 조건:** 관계 방향·시간 지연·제어법칙을 바꾸면 실제 시뮬레이션/오디오 결과가 바뀌며 사용자 수정과 AI proposal이 동일 Undo 경로를 쓴다.
- **독립 검증 증거:** before/after graph/PCM/video evidence, hidden default wizard 없음.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-802 — 원리 수준의 자유 실험

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-802 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-802) · 관련 자료: DOMCORE, SIX, P8, DM6, Archive 23 · 관련 DL: DL-019, DL-022; **필수 GAP:** GAP-010, GAP-016, GAP-018, GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-065, UIR-066, UIR-067, UIR-068 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-800,CW-600; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 기존 start.ts의 5 fixed topologies 이상으로 계산 규칙 자체가 달라지는 최소 3가지 독립 알고리즘 후보를 실행하여 원본과 branch 비교한다. 취향·장르·미학 점수로 잘라내지 않고 실패한 구조도 보존한다.
- **완료 수용 조건:** 값만 무작위화한 후보와 법칙 자체가 달라진 후보를 구조 diff로 판별할 수 있고 모든 후보를 보존/선택적 채택 가능하다.
- **독립 검증 증거:** fixed seed 3 variants, graph algorithm diff, actual output samples, same budget test.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-803 — 결과에서 원리 재발명

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-803 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-803) · 관련 자료: DOMCORE, SIX, P8, DM5, Archive 24; **필수 GAP:** GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-508,CW-802; **결정/승인 게이트:** G5 작품 의도는 사용자가 정함.
- **구현·검토 범위:** 정렬·붕괴 등 관찰된 현상에서 실제 cause report와 별도로 대안 생성 모델을 여러 개 설계하고 원본과 충실도 비교한다. 실제 원본 미접근이라면 추정이라고 명시한다.
- **완료 수용 조건:** 동일 관찰을 생성하는 구조적으로 다른 후보가 편집 가능하며 AI의 설명이 인과 확정인 것처럼 나오지 않는다.
- **독립 검증 증거:** original vs alternatives, model source/parameter, counterexample tests.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-804 — 매체 사이 값 복사 아닌 관계 이전

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-804 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-804) · 관련 자료: DOMCORE, SIX, P8, DM3, Archive 16 · 관련 DL: DL-002, DL-066; **필수 GAP:** GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-307,CW-504,CW-801; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 입자 사이의 coupling/feedback/delay law를 발진기 사이의 변조 관계 또는 그 역으로 재해석하고 값 매핑과 법칙 이식을 분리한다. 타입·단위·업데이트 속도·상태 reset/hold를 명시한다.
- **완료 수용 조건:** 원래 규칙의 보존된 수학적 구조와 의도적으로 달라진 부분이 비교 가능, 단순 amplitude mapping으로 통과시키지 않는다.
- **독립 검증 증거:** two-media graph/semantic mapping provenance, audio+frames and math check.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-805 — 사용자 조작 행동에서 컨트롤 생성

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-805 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-805) · 관련 자료: DOMCORE, SIX, P8, DM2, Archive 06; **필수 GAP:** GAP-028, GAP-036, GAP-038. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-605,CW-801; **결정/승인 게이트:** G2/G5 어느 조작기를 언제 기본 노출할지는 유예.
- **구현·검토 범위:** 입자 드래그 방향/시간/속도를 특정 관계 parameter/state에 연결하는 사용자 정의 조작기를 Skill와 Parameter 공통 명령 위에 생성한다. 기존 노브·숫자 입력 경로도 보존한다.
- **완료 수용 조건:** 새 UI가 실제 parameterId/Command/Undo에 바인딩되고 독립 작품으로 옮겨도 binding 수정 가능하며 AI의 무단 UI 교체 없음.
- **독립 검증 증거:** gesture replay and quantitative value trace, UI comparison, reset and accessibility.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-806 — 단일 작품에서 여섯 능력 결합 시험

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-806 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-806) · 관련 자료: DOMCORE, SIX, P8, Archive 23, Archive 25 · 관련 DL: DL-010, DL-021; **필수 GAP:** GAP-016, GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-800,CW-803,CW-804,CW-805,CW-607; **결정/승인 게이트:** G5 실제 사용자 작품으로 확인.
- **구현·검토 범위:** 상상한 새 법칙 구현→관계 직접 변경→다른 후보 실험→매체 이식→개인용 조작기 저장→결과에서 다른 생성법 역발명하는 하나의 시나리오를 사용자가 원하는 순서로 자유롭게 교차 실행한다.
- **완료 수용 조건:** 고정 6단계 마법사 없이 어느 지점에서든 시작하고 원본/부분 채택/Undo/실제 소리·영상/코드가 일관된다.
- **독립 검증 증거:** 한 작품의 사용자 조작 영상·재현 파일·진행 역순 사례·실제 출력 패키지.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#> **최신 실행 시점:** P9의 문서상 배치는 아래에 있으나 **실제 UI/UX 디자인 연구와 파일럿은 W0부터 병행**한다. 모든 관련 W0~W3 실제 창작 화면에서 사진 22장·사용자 승인 UI를 확인하고 적용한다. 별도 세부 추적: [PRODUCT_COMPLETION_BLUEPRINT_20261107.md](PRODUCT_COMPLETION_BLUEPRINT_20261107.md) §3 VISUAL/UI, §4 22장, §5 인터뷰.

## P9 — UI의 완전 시각 리디자인·상호작용 검증

**목표/존재 이유:** 기존 배치·정보 구조·창작 시스템은 유지하며 버튼·노브·폰트·색·도킹 세부 표현의 외관을 교체한다. 사용자 22장 원본을 정본으로 사용한다.

**담당 모델 권장:** Opus / High(전체 비주얼/인터랙션 판단), Sonnet / Medium(컴포넌트/회귀). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-900 — 사용자 원본 22장 직접 관찰과 기록 대조

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-900 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-900) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Issue #44, Images manifest · 관련 DL: DL-028, DL-037, DL-038, DL-054, DL-055; **필수 GAP:** GAP-032. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-003,CW-101; **결정/승인 게이트:** G2·사용자 주요 미학 판단.
- **구현·검토 범위:** codex/ui-detail-references-2026-11-03의 originals 22장 전부를 실제 픽셀로 열고 VISUAL_REDESIGN_MASTER_RECORD, REFERENCE_ATLAS_22, MANIFEST, CLAUDE_VISUAL_REDESIGN_BRIEF와 대조한다. 사진의 개별 표현 요소를 승인된 제품 색상으로 오인하지 않는다.
- **완료 수용 조건:** 각 원본 SHA/특징/적용 가능 인터랙션/금지된 유사 네온 시안 문제를 근거 사진과 연결한다.
- **독립 검증 증거:** 22장 관찰·전면/디테일 비교판, 디자인 결정의 사진 provenance.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-901 — 결과·구조·Inspector 시각 기반 교체

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-901 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-901) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Issue #44, Issue #38 · 관련 DL: DL-017, DL-028, DL-031, DL-032, DL-039, DL-040; **필수 GAP:** GAP-014, GAP-015, GAP-032. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-060, UIR-061, UIR-062, UIR-063, UIR-064 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-900; **결정/승인 게이트:** G2·사용자 조작시안 비교.
- **구현·검토 범위:** 현재 Result↔Structure/50:50 split/작품/AI/docks/선택 연동 동작을 보존하고 시각 토큰·타이포·버튼·노브·슬라이더·선택 강조·상태를 새 시스템으로 설계한다.
- **완료 수용 조건:** 사용자가 이전에 합의한 배치/기능을 잃지 않고 세 화면의 디자인이 한 시스템으로 보이며 접근성 대비를 보존한다.
- **독립 검증 증거:** baseline & after screenshots at 1440x900/1280/mobile narrow, keyboard E2E.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-902 — 새 디자인의 한 화면 파일럿

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-902 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-902) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Issue #44, UI Research · 관련 DL: DL-026; **필수 GAP:** GAP-014, GAP-017. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-901; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** RESULT 또는 Structure에서 한 화면을 실제 코드로 교체하고 idle/active/AI 제안·외부 연결·오류·긴 한글·좁은 창 상태까지 시각 검증한다.
- **완료 수용 조건:** 정적 레퍼런스 이미지만 만드는 것이 아니라 앱 실행본과 상태 전환 UI가 개선된다. 세 개의 유사한 시안 반복 지양.
- **독립 검증 증거:** before/after 동일 과제 E2E GIF/screens, Visual regression 및 사용자 직접 비교.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-903 — 전체 공통 컴포넌트 정밀화

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-903 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-903) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Issue #44, UI Research · 관련 DL: DL-032, DL-033, DL-040, DL-041, DL-042, DL-047; **필수 GAP:** GAP-001, GAP-014, GAP-015, GAP-018. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-041, GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-013, UIR-014, UIR-015, UIR-016, UIR-017, UIR-018, UIR-019, UIR-020, UIR-021, UIR-022, UIR-023, UIR-024, UIR-025, UIR-026, UIR-027, UIR-028, UIR-029, UIR-030, UIR-087, UIR-088, UIR-089, UIR-090 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-902; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 확정된 visual foundation을 기반으로 dock/float, Inspector, Library, Mapping, branch tree, contextual menu, AI, waveform/meter, error badges까지 변경한다. UI 자체가 프로젝트의 editor algorithm을 바꾸지 않는다.
- **완료 수용 조건:** 어떤 panel에 가도 control 의미와 정밀 입력/Undo 동일, CSS 중복·숨겨진 누락이 줄어든다.
- **독립 검증 증거:** 컴포넌트별 state gallery, 22장 참조 매핑, regression screenshot.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-904 — 보기별 독립 시점·확대 위치

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-904 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-904) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Issue #44, Issue #45 · 관련 DL: DL-031; **필수 GAP:** GAP-015. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-901; **결정/승인 게이트:** G2 기본 UI 사용 검증.
- **구현·검토 범위:** Issue #45의 각 Result/Structure/Split 보기별 pan/zoom 저장을 작품 데이터와 분리한다. 다른 보기에서 편집하면 같은 작품에 반영되며 기본 선택/고정/Follow는 원래 정책을 지킨다.
- **완료 수용 조건:** 서로 다른 세 시점을 보존한 채 창 전환/재시작해도 viewport가 뒤섞이지 않고 Undo 기록이 증가하지 않는다.
- **독립 검증 증거:** view-specific coordinate tests, 3 tabs E2E, selection consistency.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-905 — 특수 컨트롤·모듈 관계 조작 UX 실험

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-905 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-905) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Issue #44, Archive 06 · 관련 DL: DL-038, DL-041, DL-042, DL-043, DL-044, DL-045, DL-046, DL-054, DL-055; **필수 GAP:** GAP-028, GAP-032, GAP-039. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-041, GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-801,CW-903; **결정/승인 게이트:** G2/G5 최종 기본 매핑 유예.
- **구현·검토 범위:** 노브+정밀 수치 입력을 baseline으로 2D XY/범위/양극성/시간 곡선/사용자 정의 제스처 후보를 FM 변조량·입자 분포·힘 방향 등 서로 다른 실제 과제에서 비교한다.
- **완료 수용 조건:** 예쁜 노브를 미리 파라미터별로 1:1 고정하지 않고 조작 정확성/오작동/학습 시간과 실제 음향·영상 변화를 함께 평가한다.
- **독립 검증 증거:** 실사용 G2/G5 비교 기록, 입력 path/정밀도/undo test.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-906 — 접근성·키보드·국제화·고DPI

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-906 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-906) · 관련 자료: Visual Master, Visual Atlas 22, Visual Brief, Issue #44, REQ · 관련 DL: DL-032; **필수 GAP:** GAP-021. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-042 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-048, UIR-049, UIR-050, UIR-051, UIR-073, UIR-074, UIR-075, UIR-076, UIR-087, UIR-088, UIR-089, UIR-090 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-903; **결정/승인 게이트:** G2/G4.
- **구현·검토 범위:** T12 키보드 완전 검증, 초점 이동, screenreader 동적 값 폭주 방지, 색각/대비, 혼합 한영 길이, HDR/고DPI 및 듀얼 모니터 배치를 점검한다.
- **완료 수용 조건:** 모든 주요 조작에 키보드/수치 접근이 있고 단축키가 텍스트 입력과 충돌하지 않으며 화면 잘림과 스크롤 가림이 없다.
- **독립 검증 증거:** keyboard focus walk-through, axe-like checks, screenshot matrices, dual monitor G4.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P10 — 경쟁 도구 대비 실제 창작 성공·제품화

**목표/존재 이유:** 기능 수보다 기존 Max+TD+Blender+AI 조합에서 어려운 창작 행위가 얼마나 가능해졌는지 검증하고 결과로 우선순위를 재조정한다.

**담당 모델 권장:** Opus / High(평가·제품 철학), Sonnet / Medium(패키징·QA). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-1000 — 기존 도구와 같은 예술 과제 비교 프로토콜

- **EPL-01 추가 필독:** [외부 프로젝트 원리 분석·AI 창작 능력 획득 — 상세 설계](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 외부 프로젝트 학습→새 작품 생성의 효율·원리 정확성·창작 자유를 기존 전문 프로그램+AI와 비교.

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1000 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1000) · 관련 자료: VISION, OPEN, AUDIT, Archive 01, Archive 22 · 관련 DL: DL-001, DL-003, DL-011, DL-016, DL-052. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-806; **결정/승인 게이트:** G5 실제 아티스트 작업.
- **구현·검토 범위:** 동일 brief·입력 데이터·완료 기준으로 현재 프로그램과 Max/MSP+TD+Blender+AI 작업을 비교한다. 새 알고리즘 구현·직접 수정·결과 포착·원리 이식·부분 채택과 창작 막힘을 시간/행동 수준으로 기록한다.
- **완료 수용 조건:** 우리 프로그램이 이미 잘하는 것과 기존 도구가 더 잘하는 것을 공정하게 구분하며 '혁신'을 선언만으로 통과시키지 않는다.
- **독립 검증 증거:** 동일 작업 결과·시간·필수 행동 횟수·재시도·오류·기술 숙련 의존·user choice.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1001 — 세 분야 창작 수용 시나리오

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1001 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1001) · 관련 자료: VISION, OPEN, AUDIT, Archive 23, Archive 25. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-001, UIR-002, UIR-003, UIR-004 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-1000; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 사운드 중심, 시각/3D 중심, 센서/다매체 중심 과제를 각각 구성하고 한 분야만 제품의 핵심이라고 가정하지 않는다. 자유 실험과 의도 중심 작품 발전을 각각 평가한다.
- **완료 수용 조건:** 프로그램의 매체 동등성과 AI·직접 편집 경로가 최소 두 종류의 입구에서 유효하고 치명적 결손이 다음 우선순위로 반영된다.
- **독립 검증 증거:** 실제 작품 파일/결과 기록, 만족도 강요 없는 관찰 회고, 독립 검토.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1002 — 지속 실행·복구·자원 스트레스

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1002 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1002) · 관련 자료: VISION, OPEN, AUDIT, Archive 18, Archive 20; **필수 GAP:** GAP-026. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-043 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-405,CW-406,CW-600; **결정/승인 게이트:** G3/G4.
- **구현·검토 범위:** 대형 창작 프로젝트, 장시간 공연/전시 연결, 반복 AI 편집/재시작, asset library 증가, 프레임 드롭, 늦은 ACK를 실기기에서 시험한다.
- **완료 수용 조건:** 자원 상한과 오류가 사용자 창작을 갑자기 삭제하거나 영원히 막지 않고 실제 관리·복구 수준이 정직하게 설명된다.
- **독립 검증 증거:** hours-long run logs, memory/CPU/GPU slope, audio dropout, save integrity.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1003 — 실제 릴리스 파일과 서드파티 고지

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1003 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1003) · 관련 자료: VISION, OPEN, AUDIT, Archive 11, Archive 12; **필수 GAP:** GAP-027, GAP-034. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-044 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-031, UIR-032, UIR-033, UIR-034, UIR-043, UIR-044, UIR-045, UIR-046, UIR-047, UIR-048, UIR-049, UIR-050, UIR-051, UIR-052, UIR-053, UIR-054, UIR-055 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-101,CW-1002; **결정/승인 게이트:** 자동 릴리스·서명·새 설치 사용자 승인.
- **구현·검토 범위:** Windows 포터블/설치형 우선경로의 재현 가능한 빌드·시그니처/해시·외부 스크립트/라이선스·Electron 보안 정책·오프라인 구동을 점검한다. Mac/Linux 지원은 단순 스크립트로 보장하지 않는다.
- **완료 수용 조건:** 사용자 허가된 배포 대상에서 압축 해제/새 계정 실행/종료/제거/복구 검증되고 GPL bridge와 앱 바이너리 고지 경계를 위반하지 않는다.
- **독립 검증 증거:** 빌드 manifest, SHA256, THIRD_PARTY_NOTICES, 실제 clean VM/Windows 결과.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1004 — 문서·매뉴얼·샘플 작품 제품 진실성

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1004 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1004) · 관련 자료: VISION, OPEN, AUDIT, Archive 08, Archive 23 · 관련 DL: DL-012, DL-021, DL-023; **필수 GAP:** GAP-034. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **새로 찾아낸 원문 결정(GAP-041~044):** GAP-044 — [원문·상태·실제 구현 체크](MASTER_FOUND_REQUIREMENT_GAPS_20261107.md). 이미 구현된 것과 사용자 요청·Claude의 후보를 구분하고 본 작업에서 반영한다.

- **선행:** CW-1001,CW-1003; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 매뉴얼과 실제 앱 화면에서 무엇이 지원되고 무엇이 부분/Mock/외부 의존인지 동일하게 표기한다. 22개 참고 사진·과거 FULL_DESIGN 원문은 원본 그대로 보존한다.
- **완료 수용 조건:** 신규 사용자가 첫 작품/재현/Undo/외부 파일 권한을 따라 하면서 설명과 실제 동작이 충돌하지 않는다.
- **독립 검증 증거:** 한글/영어 가이드, screenshot walkthrough, fresh installation user test.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1005 — 결과로 다음 마일스톤 다시 선택

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1005 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1005) · 관련 자료: VISION, OPEN, AUDIT, DOMCORE, DOMAUD · 관련 DL: DL-007, DL-016; **필수 GAP:** GAP-033. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-1001,CW-1002,CW-1004; **결정/승인 게이트:** G1·기존 승인 범위.
- **구현·검토 범위:** 표준 수용 시험에서 막힌 핵심 창작 행위만 근거로 우선순위를 바꾼다. 이미 승인된 철학·사용자 원문·CORE 1~3을 자동 변경하지 않는다.
- **완료 수용 조건:** '기능 많이 만들기'로 도망가지 않고 실제로 바뀌어야 하는 최소 기반만 추가/교체한다.
- **독립 검증 증거:** PASS/FAIL 근거, Task 재우선순위 diff, 사용자 승인 포인트 한눈 표.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

### P11 — 필요가 발생했을 때만 선택적 확장 (본류 출시 선행 아님)

**목표/존재 이유:** 이 항목은 사용자 승인 없이 구현하지 않는 미래 가능성의 잠재 backlog다. 초기 계획에 있다고 해서 반드시 순서대로 기능화하는 목록이 아니다.

**담당 모델 권장:** Opus / High(개념·위험 검토), Sonnet / Medium(수용된 소규모 코드). 실제 사용 가능한 모델·승인된 요금 범위를 우선한다.

#### [ ] CW-1100 — 구조 변형을 연주하는 공연 실험

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1100 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1100) · 관련 자료: REQ, DOMCORE, TIMING, DM7, Archive 19; **필수 GAP:** GAP-026. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-005, UIR-006, UIR-007, UIR-008, UIR-035, UIR-036, UIR-037, UIR-038 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-402,CW-806; **결정/승인 게이트:** G4/G5·선택적.
- **구현·검토 범위:** 기존 RT-01/TIME-01과 실제 검증된 그래프 구조 A/B를 MIDI cue/마디 경계에서 교체하는 작은 연주 과제를 시험한다. 새로운 Mutation 전용 음악 소프트웨어·샘플 정확도 AI 코드생성 주장을 도입하지 않는다.
- **완료 수용 조건:** 즉시/경계 전환이 실제 무중단으로 검증되고 공연에서 이 창작 행위가 필요한 이유가 생긴 경우에만 채택.
- **독립 검증 증거:** 세션 기록, audio/noise/latency tests.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1101 — 전시 무인 운영·센서·원격 복구

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1101 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1101) · 관련 자료: REQ, DOMCORE, TIMING, Archive 20 · 관련 DL: DL-053; **필수 GAP:** GAP-026. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-039, UIR-040, UIR-041, UIR-042, UIR-081, UIR-082, UIR-083 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-1002; **결정/승인 게이트:** G4/G5·상시 서비스/원격 접근 승인.
- **구현·검토 범위:** 실제 설치 작품이 생길 때 지속 입력·장치 재연결·작품별 스케줄/원격 상태 조회·안전한 종료/복구를 최소 설계로 비교한다.
- **완료 수용 조건:** 자동 변주가 사람의 의미와 외부 작품을 무단 수정하지 않으며 장애를 재현할 수 있다.
- **독립 검증 증거:** real installation recovery and power cycle tests.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1102 — 동시 공동 편집과 퍼블리싱

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1102 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1102) · 관련 자료: REQ, DOMCORE, TIMING, Archive 08. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.
- **인터뷰 원문 문장별 추적 (INTERVIEW-90-LINKS-V1):** UIR-073, UIR-074, UIR-075, UIR-076 — [22라운드 원문 90개·줄번호/담당 작업](MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md). 이 항목의 최신 정정과 실행 증거를 확인.

- **선행:** CW-1005; **결정/승인 게이트:** 신규 데이터·계정·네트워크 승인.
- **구현·검토 범위:** 다자간 실시간 편집/클라우드 버전/사적 작품 공유가 실제 창작 상황에서 필요한 경우 충돌·권한·원본 보존·비용을 별도 분석한다.
- **완료 수용 조건:** 기존 single-user 작품 모델을 임의로 분산 DB로 바꾸지 않고 새 창작 동작이 명확할 때만 확장한다.
- **독립 검증 증거:** multiuser concurrency feasibility brief.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1103 — 플러그인·전문 엔진 확장성

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1103 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1103) · 관련 자료: REQ, DOMCORE, TIMING, Archive 11, Archive 12. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-703,CW-1005; **결정/승인 게이트:** 새 SDK·설치·배포 승인.
- **구현·검토 범위:** Max/TD/Blender 외 엔진·VST/GLSL/Faust/3D 모델/외부 하드웨어가 필요해질 때 공통 계약과 라이선스를 검증하고 가장 작은 접점을 시험한다.
- **완료 수용 조건:** 분야별 실행기의 실제 장점을 보존하며 플러그인 SDK/패널 난립을 막는다.
- **독립 검증 증거:** one expert extension PoC, resource/permission and license memo.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1104 — 제품이 만든 개인 기술의 장기 보존

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1104 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1104) · 관련 자료: REQ, DOMCORE, TIMING, Archive 08, Archive 09. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-606,CW-1005; **결정/승인 게이트:** G5 장기 사용 증거.
- **구현·검토 범위:** 시간이 흐른 뒤 사용자 코드 노드/Skill/Fragment가 버전 변경·실행기 교체·외부 API 단종 후 어떻게 재현되는지 검토하고 migration과 fallback을 검증한다.
- **완료 수용 조건:** 오래된 작품의 의미와 미지원 이유를 확인하고, AI가 임의로 작품 철학을 재해석하지 않는다.
- **독립 검증 증거:** two historical versions opened and diffed, migration fixtures.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.

#### [ ] CW-1105 — 후속 연구 주제의 진입 기준

- **필독 출처·원문 결정 (TASK-SOURCE-TRACE-V1):** [CW-1105 필독 자료와 해당 원문 섹션](MASTER_SOURCE_CROSSWALK_20261107.md#cw-1105) · 관련 자료: REQ, DOMCORE, TIMING, DOMINDEX · 관련 DL: DL-024; **필수 GAP:** GAP-036. 본문을 직접 읽고 구현 코드·실제 출력/테스트에 연결하며 미구현, 보류, 기각은 구분한다.

- **선행:** CW-1005; **결정/승인 게이트:** 사용자 철학 충돌 시 승인.
- **구현·검토 범위:** 새로운 구상이 실제로 기존 CORE가 해결하지 못하는 창작 동작을 제공하는지, 기존 구현으로 흡수 가능한지, 실험과 실패 기준이 있는지를 점검한다.
- **완료 수용 조건:** 새 모드·엔진·DB는 독립 책임이 증명된 경우에만 추가하고 예술적 자유를 제한하는 고정 taxonomy를 거부한다.
- **독립 검증 증거:** 제안 전/후 창작 행동 매트릭스, 대체 가능성·비용·복잡도 반론.
- **진행 제약:** 현재 코드/STATUS_REGISTRY와 대조하여 이미 구현된 부분은 재작성하지 않고 실제 남은 부분만 수행. 소스·테스트·안전·철학 검사, 완료 후 evidence packet 보고.


---

## 7. 마일스톤별 승격 조건 (최소 PASS 관문)

| 관문 | 필요 증거 | 그 전까지 금지할 주장 |
|---|---|---|
| M0 BASELINE | P0: 최신 source/PR DAG·기존 테스트 실제 실행·SSOT 재분류 | 저장소 모든 상태가 이미 하나로 정리됨 |
| M1 REAL-APP | P1: TD/Blender/Max/Windows 각 실제 체크 항목과 버전·증거 | fake-sdk 또는 loopback = real app |
| M2 TRUST | P2: 데이터·Undo·import·CLI·AI 동등성의 실제 실패/복구 시험 | 파일이 열린다 = 장기 저장 안전 |
| M3 EXECUTOR | P3: 하나의 graph가 실제 PCM+픽셀의 생성 원인을 제어 | Mock 미리보기 = 완성된 다매체 실행기 |
| M4 TEMPORAL | P4: clock/latency 실제 측정·안전한 RT 전환·장치 지터 | loopback latency = 물리 출력 지연 |
| M5 CAPTURE | P5: 실제 원인·재구성·추정, state/effect/Closure, 재생 정확도 표기 | 화면 녹화 = 생성 원리 추출 |
| M6 COMPOSE | P6: Branch 원본 보전, 부분 채택·다른 작품·개인 Skill 재사용 | 매크로 기록 = 일반화된 스킬 |
| M7 AI-CREATION | P7: 미지원 계산을 실제 코드 노드로 생성/실행/수정·실패 복구 | LLM 설명 = 새로운 알고리즘 실행 |
| M8 ARTISTIC OPENNESS | P8: 실제 창작 경험에서 6 연구 관점의 CORE 1~3 구현 | 여섯 기능명 추가 = 자유로운 창작 |
| M9 UX | P9: 사용자 22장 참조와 배치 보전, 직접 사용/스크린샷 | 정적 시안 = 실제 프로그램 적용 |
| M10 PRODUCT | P10: 기존 전문 도구와 동등 과제 비교·장기 실행·릴리스 검증 | 데모 통과 = 완성된 제품 |

## 8. 현재 드러난 선행 블로커와 작업 우선순위

**우선 실행:** CW-000부터 CW-009까지 실제 repo 재조회, baseline/full check, 각 branch code status; 이어서 CW-100~CW-110의 Windows 실앱 검증 준비와 P2 안전성 작업. WIN-BUILD-Q는 기존 승인 대기이므로 새로운 자동 패키징을 임의 시작하지 않는다. real-app 확인 전 A6 Mock 제거 금지. main merge는 사용자 승인 전에 하지 않는다.

**실제 하드웨어/사용자 피드백이 필요한 경우:** 관련 Task를 CONDITIONAL/G4-NEEDS-EVIDENCE로 표시하고, 무관한 P2 검증이나 P3 계획/계약 작업을 이어서 진행한다. 필요한 장비가 없다고 성공이나 실패를 지어내지 않는다.

**현재 감사에서 남은 대표 Gap:** PR #50 Q05 DB/assets, Q08 범용 매체 다리, Q09/19 전문 앱, Q10 Closure, Q12 새 생성 원리, Q13 전문 AI 제작, Q15 진짜 RT/지연, Q16 실제 장치, Q18 trust, Q20 실제 시각 원인, Q23 장시간 부하, Q24 공연·전시, Q27 제품 차별성, Q30 릴리스. 구현된 Q01/Q02/Q03/Q06/Q07/Q11/Q14/Q17 일부를 통째로 다시 만드는 일은 금지; 실제 누락 세부만 재현.

## 9. 어느 파일을 기준으로 각 과제를 시작하는가

| 기술/설계 영역 | 우선 읽을 원문 및 코드 |
|---|---|
| 미션·전반 철학 | AGENTS.md; PROJECT_VISION.md; CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md; OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md; Issue #40 원문; archive 22/23 |
| 기록 규칙 | docs/working/README.md; TASKS.md; STATUS_REGISTRY.md; CURRENT_STATE.md; DEV_PROCESS.md; DEV_CHECKS.md; AGENTS의 READ-STAGE-01 |
| 이전 계획 | PLAN_20261103.md(역사적 제안), ROADMAP_UI.md, PR #50 전체 감사, Issue #39/#40 최신 결정 |
| CORE 가지치기 | PR #58 DOMINO_CORE_PRUNING_DECISION; CORE_PURPOSE_DRIFT_AUDIT; CORE_CREATIVE_EXECUTION_ARCHITECTURE; 기존 DOMINO FULL_DESIGN 및 별도 SUMMARY는 원문으로 보존 |
| 신규 창작 심화 | PR #59 OPEN_ENDED_CREATIVE_CAPABILITIES_FULL와 SUMMARY (PROPOSED, 6개 독립 기능 아님) |
| 결정 시점 | PR #53 DECISION_TIMING_PLAN와 SOURCE_RECORD/요약(G0~G5) |
| 데이터/Undo/UCR | app/src/model/types, validate, commands, history, session, links, execution; app/src/loop/plan, control-graph; UCR_DESIGN_01; archive 14~21 |
| 외부 연결 | desktop/main, preload, connections; integrations/touchdesigner_setup, blender_bridge, max_receiver 및 tests; REAL_APP_CHECKLIST; MEDIA-CONTRACT, Q-01/02/08/09/18/22 |
| 실제 소리/화면 | app/src/app/audio-engine, result-stage, view; app/src/loop/fm, stream, start, signal, picture-monitor; app/e2e/audio-real, loop |
| 포착/이식 | app/src/loop/capture, trace, fidelity, object, external-fragment, fragment, library, paste, branch, merge, routes; archive 24~26, DOMINO 001~003 |
| AI | app/src/app/connections, ai-groups, ai-routes; desktop/connections; app/tools/cw; PR #48 AI_PRO_01_ARCHITECTURE_DRAFT 및 EVALUATION_PROTOCOL |
| 디자인 | Issue #47, 별도 브랜치 codex/ui-detail-references-2026-11-03: 22 PNG 원본, REFERENCE_ATLAS_22, VISUAL_REDESIGN_MASTER_RECORD, CLAUDE_VISUAL_REDESIGN_BRIEF |
| 검증 인프라 | app/test-inventory.json, app/tools/check-changed/passed/since/where/equivalence, .github/workflows/check.yml, tools/claude-runner/README와 TEST/TASK_BRIDGE |
| 장기 연구 출처 | docs/archive/00~28의 원본 29개, docs/ARCHIVE_INDEX.md, docs/research/INDEX.md 및 Task별 공식 자료 |

## 10. 사용자→Claude→ChatGPT 실제 운용 예시

**사용자:** “Claude에 CW-000~CW-004를 맡긴다.”  
**Claude:** 각 작업별 source 전문 정독→현 코드 확인→diff 최소화→단위·full test→Draft PR→증거 보고. 수행 전 이미 완료된 항목이 있으면 RECONCILED라고 보고 재개발하지 않는다.  
**사용자:** “CW-000~CW-004, PR #N, head SHA는 ... 검증해.”  
**ChatGPT:** 실제 GitHub PR·코드·테스트를 독립 조회해 각각 PASS/CONDITIONAL/FAIL, 빠진 반례, 철학 충돌, 무엇을 Claude에게 수정 지시할지 제공.  
**진행 재개:** PASS된 작업만 다음 단계의 선행 충족으로 간주하고 STATUS_REGISTRY/TASKS/CURRENT_STATE를 정본에 갱신한다. 계획 번호는 순서 정의일 뿐 구현 완료의 증거가 아니다.

## 11. 마지막 주의 사항과 감사 범위

이 문서는 새 기능 자동 승인서가 아니다. 사용자 소유의 원본 작품·외부 전문 프로젝트는 전용 복사본 없이 고치지 않는다. 라이선스·API·비용·보안·권한·실제 운영 리스크는 개발 편의와 무관하게 승인 게이트를 통과한다.

**리포지터리 열람 범위:** 2026-11-06의 claude/loop-d 텍스트 소스·테스트·원문 연구·가이드·실행 스크립트 구조를 조사하고 파일별 메타데이터를 아래에 전수 수록했다. 하지만 서버에 의존한 정적 열람만으로 모든 코드 줄의 정확한 실행이나 모든 바이너리의 시각적 내용을 증명할 수는 없다. 특히 PNG는 목록·hash·기존 설명을 조회했을 뿐 각 픽셀을 이번 검사에서 직접 검수한 것이 아니고, TouchDesigner .toe 바이너리는 UTF-8 경로로 열 수 없었다. 계획의 P0/CW-001 및 P9/CW-900에서 원본 바이트/시각과 런타임을 검증하도록 명시했다. **이 문서를 작성하며 실제 Windows·TD·Blender·Max 프로그램 실행이나 전체 npm run check 성공을 주장하지 않는다.**

### 파일 전수 색인 해석

아래 파일 경로·크기·Git blob SHA는 GitHub API의 특정 **claude/loop-d 커밋 시점** 기준이다. 텍스트 파일은 구조와 주요 내용/테스트/내보내기 함수·누락을 직접 읽어 분류했으며, 필요할 때 Claude는 원문 전체를 다시 읽는다. PNG 및 .toe는 파일 존재·경로·크기·blob 기반 증거만 확인, 이번에 이미지 바이트를 눈으로 보았다고 주장하지 않는다. 미병합 별도 설계 문서는 해당 PR/head에서 추가로 읽었으며, **main에 있는 파일인 것처럼 간주하지 않는다.**


## 12. 작업 코드 브랜치 파일별 전수 색인 — claude/loop-d SHA 1fbe1bb4...


| 경로 | 크기(Byte) | Git blob(앞12) | 조회 등급 |
|---|---:|---|---|

| .github/workflows/check.yml | 2881 | ec648e61f937 | 텍스트 구조·내용 조사 |

| .gitignore | 173 | ffe0d0a9c618 | 텍스트 구조·내용 조사 |

| AGENTS.md | 15119 | 1f286fd2cb02 | 텍스트 구조·내용 조사 |

| CLAUDE.md | 2034 | 84c8291a6ce2 | 텍스트 구조·내용 조사 |

| PROTOTYPE.md | 4167 | bc53dc79d31b | 텍스트 구조·내용 조사 |

| README_START_HERE.md | 2778 | 176e814fbfec | 텍스트 구조·내용 조사 |

| app/.gitignore | 352 | 42719b9a5683 | 텍스트 구조·내용 조사 |

| app/.oxlintrc.json | 245 | 6fa991dad24b | 텍스트 구조·내용 조사 |

| app/README.md | 647 | 08ca550bf367 | 텍스트 구조·내용 조사 |

| app/e2e/audio-real.spec.ts | 6587 | adda721388ba | 텍스트 구조·내용 조사 |

| app/e2e/dock.spec.ts | 4054 | 5eb2c92c2f6e | 텍스트 구조·내용 조사 |

| app/e2e/fit.spec.ts | 4277 | 4db188fa2424 | 텍스트 구조·내용 조사 |

| app/e2e/fixtures.ts | 2268 | beac944c0c27 | 텍스트 구조·내용 조사 |

| app/e2e/loop.spec.ts | 186168 | 614c253519f0 | 텍스트 구조·내용 조사 |

| app/e2e/node-tools.spec.ts | 2908 | af979c65f8e9 | 텍스트 구조·내용 조사 |

| app/e2e/smoke.spec.ts | 28652 | e45da337c5c1 | 텍스트 구조·내용 조사 |

| app/e2e/views.spec.ts | 10106 | 4be876cd5e98 | 텍스트 구조·내용 조사 |

| app/e2e/wait.ts | 3169 | 83d21557523c | 텍스트 구조·내용 조사 |

| app/index.html | 399 | cffb4de89623 | 텍스트 구조·내용 조사 |

| app/package-lock.json | 98864 | 36db324f063e | 텍스트 구조·내용 조사 |

| app/package.json | 1640 | 189a2ff5a182 | 텍스트 구조·내용 조사 |

| app/playwright.config.ts | 1864 | d473ac2fd375 | 텍스트 구조·내용 조사 |

| app/public/favicon.svg | 9522 | 6893eb132370 | 텍스트 구조·내용 조사 |

| app/src/app/App.test.tsx | 5508 | 50d4246f8f0e | 텍스트 구조·내용 조사 |

| app/src/app/App.tsx | 49871 | d657f7bc1539 | 텍스트 구조·내용 조사 |

| app/src/app/StackCheckCanvas.tsx | 1511 | 0f5e848f32bf | 텍스트 구조·내용 조사 |

| app/src/app/ai-groups.test.ts | 1163 | 901e54b8a916 | 텍스트 구조·내용 조사 |

| app/src/app/ai-groups.ts | 964 | a3aad61cf97b | 텍스트 구조·내용 조사 |

| app/src/app/ai-routes.ts | 3551 | 39ed6a633428 | 텍스트 구조·내용 조사 |

| app/src/app/audio-engine.test.ts | 3335 | a0afb7faf36f | 텍스트 구조·내용 조사 |

| app/src/app/audio-engine.ts | 8853 | 12114a5b2e1a | 텍스트 구조·내용 조사 |

| app/src/app/auto-hide.test.ts | 2580 | 80bbf7ecdc7f | 텍스트 구조·내용 조사 |

| app/src/app/auto-hide.ts | 2273 | 35c8a522cf1b | 텍스트 구조·내용 조사 |

| app/src/app/cause-probe.ts | 1002 | 7a7becadb172 | 텍스트 구조·내용 조사 |

| app/src/app/connections.test.tsx | 3770 | 04daadc7c35d | 텍스트 구조·내용 조사 |

| app/src/app/connections.ts | 9643 | 2ddb0dee4be9 | 텍스트 구조·내용 조사 |

| app/src/app/context-menu.tsx | 2333 | d58845ee8f5a | 텍스트 구조·내용 조사 |

| app/src/app/cube.ts | 1065 | a094d1a9917a | 텍스트 구조·내용 조사 |

| app/src/app/design.css | 18232 | 3d7c43f6618c | 텍스트 구조·내용 조사 |

| app/src/app/dock-model.test.ts | 8231 | d08305becc67 | 텍스트 구조·내용 조사 |

| app/src/app/dock-model.ts | 4294 | 4456c18be802 | 텍스트 구조·내용 조사 |

| app/src/app/dock-workspace.tsx | 4335 | 01e0cad6d2c2 | 텍스트 구조·내용 조사 |

| app/src/app/editing.ts | 487 | 9ec8ca686f05 | 텍스트 구조·내용 조사 |

| app/src/app/external-edits.test.ts | 1436 | f8c2e1a2f6d2 | 텍스트 구조·내용 조사 |

| app/src/app/external-edits.ts | 14149 | 87c069e4f9f2 | 텍스트 구조·내용 조사 |

| app/src/app/external-panel.tsx | 8565 | 22a44fb4d11f | 텍스트 구조·내용 조사 |

| app/src/app/external-picture.tsx | 9692 | 17f9bd13ebf8 | 텍스트 구조·내용 조사 |

| app/src/app/fit-workspace.tsx | 8388 | 78073ed1ebf0 | 텍스트 구조·내용 조사 |

| app/src/app/free-panel.tsx | 11785 | 4506140aeb51 | 텍스트 구조·내용 조사 |

| app/src/app/inspector.tsx | 9275 | d890501175e8 | 텍스트 구조·내용 조사 |

| app/src/app/library-hooks.ts | 2803 | ff95f4013cf5 | 텍스트 구조·내용 조사 |

| app/src/app/links-doc.ts | 2088 | b0d04402377f | 텍스트 구조·내용 조사 |

| app/src/app/loop-ui.tsx | 28294 | 8d0cd9337201 | 텍스트 구조·내용 조사 |

| app/src/app/manual-data.test.ts | 4180 | ba3fd59fff62 | 텍스트 구조·내용 조사 |

| app/src/app/manual-data.ts | 7374 | a08554c92776 | 텍스트 구조·내용 조사 |

| app/src/app/manual-panel.tsx | 2345 | e786626fc32c | 텍스트 구조·내용 조사 |

| app/src/app/merge-ui.tsx | 5455 | ce7b9007ab36 | 텍스트 구조·내용 조사 |

| app/src/app/node-tools.test.ts | 2997 | ed94a4b5d203 | 텍스트 구조·내용 조사 |

| app/src/app/node-tools.tsx | 4296 | 9d790cfdde10 | 텍스트 구조·내용 조사 |

| app/src/app/object-ui.tsx | 7371 | c9bddf14abbf | 텍스트 구조·내용 조사 |

| app/src/app/panel-icon.tsx | 660 | 79ecb64e3b19 | 텍스트 구조·내용 조사 |

| app/src/app/panel-rect.test.ts | 4527 | a01354f9850a | 텍스트 구조·내용 조사 |

| app/src/app/panel-rect.ts | 1928 | 17cba06d5b71 | 텍스트 구조·내용 조사 |

| app/src/app/panels.tsx | 13663 | 83944e50ba68 | 텍스트 구조·내용 조사 |

| app/src/app/parameter-step.test.ts | 2574 | 243e23eb4683 | 텍스트 구조·내용 조사 |

| app/src/app/parameter-step.ts | 1062 | bca2bba94ec6 | 텍스트 구조·내용 조사 |

| app/src/app/picture-mix-ui.tsx | 1904 | 1bb8782e8574 | 텍스트 구조·내용 조사 |

| app/src/app/picture-names.ts | 213 | 1ba717e6bc64 | 텍스트 구조·내용 조사 |

| app/src/app/preview-ui.tsx | 4481 | 4e9525d3c012 | 텍스트 구조·내용 조사 |

| app/src/app/recovery-ui.tsx | 8212 | 0b5bee7293cb | 텍스트 구조·내용 조사 |

| app/src/app/recovery.test.ts | 3974 | 0ed2857cce7e | 텍스트 구조·내용 조사 |

| app/src/app/recovery.ts | 7367 | fa028af815d2 | 텍스트 구조·내용 조사 |

| app/src/app/resize-math.test.ts | 3579 | 1cf7466fac30 | 텍스트 구조·내용 조사 |

| app/src/app/resize-math.ts | 2339 | 8179247f018d | 텍스트 구조·내용 조사 |

| app/src/app/result-stage.tsx | 19735 | 31af4fad063c | 텍스트 구조·내용 조사 |

| app/src/app/result-tools.tsx | 1780 | 9ccc596e0bc4 | 텍스트 구조·내용 조사 |

| app/src/app/route-runner.ts | 6674 | f6fac74a74a2 | 텍스트 구조·내용 조사 |

| app/src/app/route-ui.tsx | 17254 | e228c93d10e2 | 텍스트 구조·내용 조사 |

| app/src/app/sound-ui.tsx | 2304 | 0c9ce4ed8afa | 텍스트 구조·내용 조사 |

| app/src/app/stream-ui.tsx | 2664 | 94a3a59de31f | 텍스트 구조·내용 조사 |

| app/src/app/structure.tsx | 9576 | a96eb2274b7b | 텍스트 구조·내용 조사 |

| app/src/app/td-filmstrip.tsx | 1645 | 19a0c848d1f4 | 텍스트 구조·내용 조사 |

| app/src/app/td-structure-view.tsx | 27763 | 4a581acb9b16 | 텍스트 구조·내용 조사 |

| app/src/app/use-external-link.test.tsx | 3593 | b3bef5b5b0a5 | 텍스트 구조·내용 조사 |

| app/src/app/use-external-link.ts | 5159 | 85e548f5df22 | 텍스트 구조·내용 조사 |

| app/src/app/version-save.ts | 1155 | 5c476aef5ed1 | 텍스트 구조·내용 조사 |

| app/src/app/version-tree.tsx | 8785 | 681f567efa1e | 텍스트 구조·내용 조사 |

| app/src/app/view-coverage.test.ts | 1245 | ed7cb978d01c | 텍스트 구조·내용 조사 |

| app/src/app/view-preferences.test.ts | 7354 | 8159bf89cd3c | 텍스트 구조·내용 조사 |

| app/src/app/view-preferences.ts | 3031 | 5779426c49eb | 텍스트 구조·내용 조사 |

| app/src/app/view.test.ts | 3692 | a74d62f80336 | 텍스트 구조·내용 조사 |

| app/src/app/view.ts | 3739 | 4867b9d7a57a | 텍스트 구조·내용 조사 |

| app/src/app/workspace.css | 49207 | e4d2c75dc170 | 텍스트 구조·내용 조사 |

| app/src/index.css | 2088 | 0fb34bcce397 | 텍스트 구조·내용 조사 |

| app/src/loop/branch.test.ts | 4889 | fb37b84e8356 | 텍스트 구조·내용 조사 |

| app/src/loop/branch.ts | 11542 | 056584986b49 | 텍스트 구조·내용 조사 |

| app/src/loop/capture.ts | 4185 | dc46f0167c7d | 텍스트 구조·내용 조사 |

| app/src/loop/control-graph.test.ts | 8735 | 1d3831b9063c | 텍스트 구조·내용 조사 |

| app/src/loop/control-graph.ts | 9482 | 100c8e23d4ed | 텍스트 구조·내용 조사 |

| app/src/loop/external-fragment.test.ts | 14398 | 31e63acb8a4c | 텍스트 구조·내용 조사 |

| app/src/loop/external-fragment.ts | 19182 | bf6808cf3e66 | 텍스트 구조·내용 조사 |

| app/src/loop/external-history.test.ts | 3013 | 628e24668e62 | 텍스트 구조·내용 조사 |

| app/src/loop/external-history.ts | 5357 | 5199a34ccda9 | 텍스트 구조·내용 조사 |

| app/src/loop/fidelity.test.ts | 1487 | ea672fd41b08 | 텍스트 구조·내용 조사 |

| app/src/loop/fidelity.ts | 3036 | 6b4e37888083 | 텍스트 구조·내용 조사 |

| app/src/loop/fm.test.ts | 2903 | f96528c0147c | 텍스트 구조·내용 조사 |

| app/src/loop/fm.ts | 4627 | 1b75f2298f70 | 텍스트 구조·내용 조사 |

| app/src/loop/fragment.test.ts | 9255 | 4bc8983fa7a7 | 텍스트 구조·내용 조사 |

| app/src/loop/fragment.ts | 9040 | 26c8b1f65175 | 텍스트 구조·내용 조사 |

| app/src/loop/frame-times.ts | 885 | b938ffae9368 | 텍스트 구조·내용 조사 |

| app/src/loop/library.test.ts | 2483 | 828c65a2d21b | 텍스트 구조·내용 조사 |

| app/src/loop/library.ts | 13125 | 82006339c8e2 | 텍스트 구조·내용 조사 |

| app/src/loop/loop.test.ts | 7710 | 940fcc816aac | 텍스트 구조·내용 조사 |

| app/src/loop/merge.test.ts | 8228 | f7aabc732c2f | 텍스트 구조·내용 조사 |

| app/src/loop/merge.ts | 12453 | 42e9defa1927 | 텍스트 구조·내용 조사 |

| app/src/loop/object.test.ts | 5201 | 5d71234d4c04 | 텍스트 구조·내용 조사 |

| app/src/loop/object.ts | 8873 | a7bbe7a64a03 | 텍스트 구조·내용 조사 |

| app/src/loop/paste.test.ts | 3380 | dda70ace9a9e | 텍스트 구조·내용 조사 |

| app/src/loop/paste.ts | 5027 | cd6d8aecd8f1 | 텍스트 구조·내용 조사 |

| app/src/loop/picture-mix.test.ts | 1413 | 19e7a89db937 | 텍스트 구조·내용 조사 |

| app/src/loop/picture-mix.ts | 2862 | 49825aed03e6 | 텍스트 구조·내용 조사 |

| app/src/loop/picture-monitor.test.ts | 2276 | f07057298b7a | 텍스트 구조·내용 조사 |

| app/src/loop/picture-monitor.ts | 2674 | 5818c32adc96 | 텍스트 구조·내용 조사 |

| app/src/loop/plan.test.ts | 4598 | 176893a2679d | 텍스트 구조·내용 조사 |

| app/src/loop/plan.ts | 10118 | 005f59614831 | 텍스트 구조·내용 조사 |

| app/src/loop/preview.test.ts | 5145 | 5ec5cada650b | 텍스트 구조·내용 조사 |

| app/src/loop/preview.ts | 2595 | eb4746fb42a6 | 텍스트 구조·내용 조사 |

| app/src/loop/routes.test.ts | 4806 | 6a1f53dff94f | 텍스트 구조·내용 조사 |

| app/src/loop/routes.ts | 7038 | 3237329b0675 | 텍스트 구조·내용 조사 |

| app/src/loop/signal.ts | 1897 | c45bf90a5fc7 | 텍스트 구조·내용 조사 |

| app/src/loop/start.test.ts | 10297 | 843585695a76 | 텍스트 구조·내용 조사 |

| app/src/loop/start.ts | 18160 | 3ccae3b2c0e3 | 텍스트 구조·내용 조사 |

| app/src/loop/stream.test.ts | 5722 | cc0fe37d3872 | 텍스트 구조·내용 조사 |

| app/src/loop/stream.ts | 8646 | f4f7f0382b91 | 텍스트 구조·내용 조사 |

| app/src/loop/td-link.test.ts | 1578 | aa0f31dedfcb | 텍스트 구조·내용 조사 |

| app/src/loop/td-link.ts | 1495 | ca130942ed01 | 텍스트 구조·내용 조사 |

| app/src/loop/td-structure.test.ts | 5331 | 9ae13f2f5d8c | 텍스트 구조·내용 조사 |

| app/src/loop/td-structure.ts | 9921 | 3d307469ff91 | 텍스트 구조·내용 조사 |

| app/src/loop/trace.ts | 3097 | b8c2ce26dbcc | 텍스트 구조·내용 조사 |

| app/src/main.tsx | 385 | 21c59aa6d168 | 텍스트 구조·내용 조사 |

| app/src/model/commands.test.ts | 14866 | d770d9df583a | 텍스트 구조·내용 조사 |

| app/src/model/commands.ts | 30704 | 5c5b867eef1b | 텍스트 구조·내용 조사 |

| app/src/model/execution.test.ts | 19153 | 60466b10e17d | 텍스트 구조·내용 조사 |

| app/src/model/execution.ts | 15484 | 6dd25636394e | 텍스트 구조·내용 조사 |

| app/src/model/fixes.test.ts | 2744 | 047b83b3db3e | 텍스트 구조·내용 조사 |

| app/src/model/fixes.ts | 3248 | 1daa209a7a1f | 텍스트 구조·내용 조사 |

| app/src/model/history.test.ts | 15001 | e8ca155cb8a9 | 텍스트 구조·내용 조사 |

| app/src/model/history.ts | 17400 | 666b4b590060 | 텍스트 구조·내용 조사 |

| app/src/model/links.test.ts | 12328 | 7eb35b310636 | 텍스트 구조·내용 조사 |

| app/src/model/links.ts | 9594 | b5dc849e6507 | 텍스트 구조·내용 조사 |

| app/src/model/model.test.ts | 12374 | 4c395b357562 | 텍스트 구조·내용 조사 |

| app/src/model/seed.ts | 4485 | 1586fbacb438 | 텍스트 구조·내용 조사 |

| app/src/model/session.test.ts | 19623 | 4b9932bdbbc4 | 텍스트 구조·내용 조사 |

| app/src/model/session.ts | 35286 | 161b16ee8406 | 텍스트 구조·내용 조사 |

| app/src/model/types.ts | 7829 | 3c5a6a81719e | 텍스트 구조·내용 조사 |

| app/src/model/validate.ts | 9870 | 6fc83c0ebf0c | 텍스트 구조·내용 조사 |

| app/src/test/setup.ts | 531 | c79202daeb83 | 텍스트 구조·내용 조사 |

| app/test-inventory.json | 87371 | c6fbdf974211 | 텍스트 구조·내용 조사 |

| app/tools/check-changed.ts | 7054 | d91f1d00f926 | 텍스트 구조·내용 조사 |

| app/tools/cw.test.ts | 4087 | 03073ac25b96 | 텍스트 구조·내용 조사 |

| app/tools/cw.ts | 5516 | 45fc49faec64 | 텍스트 구조·내용 조사 |

| app/tools/e2e-impact.ts | 2536 | d6e29866874b | 텍스트 구조·내용 조사 |

| app/tools/equivalence.test.ts | 8996 | 42ebd86e6199 | 텍스트 구조·내용 조사 |

| app/tools/notices.test.ts | 731 | b152ddebf426 | 텍스트 구조·내용 조사 |

| app/tools/notices.ts | 2044 | 399fba787632 | 텍스트 구조·내용 조사 |

| app/tools/passed.ts | 2662 | 9d851d17e47e | 텍스트 구조·내용 조사 |

| app/tools/since.ts | 3264 | 497e8e60f468 | 텍스트 구조·내용 조사 |

| app/tools/test-inventory.ts | 5062 | 33f8a746b9b4 | 텍스트 구조·내용 조사 |

| app/tools/where.ts | 1277 | 23ab09ea595d | 텍스트 구조·내용 조사 |

| app/tsconfig.app.json | 713 | 900b5974d799 | 텍스트 구조·내용 조사 |

| app/tsconfig.json | 119 | 1ffef600d959 | 텍스트 구조·내용 조사 |

| app/tsconfig.node.json | 618 | d2b3ed50a99e | 텍스트 구조·내용 조사 |

| app/vite.config.ts | 1028 | 2354cb6b6dc2 | 텍스트 구조·내용 조사 |

| desktop-package.ps1 | 2702 | 292b090d8594 | 텍스트 구조·내용 조사 |

| desktop/connections.cjs | 59857 | 11ada4232fb9 | 텍스트 구조·내용 조사 |

| desktop/connections.test.cjs | 37791 | 8acbbc896e8d | 텍스트 구조·내용 조사 |

| desktop/integrations.test.cjs | 14094 | 8715be667731 | 텍스트 구조·내용 조사 |

| desktop/main.cjs | 10474 | 20f103751532 | 텍스트 구조·내용 조사 |

| desktop/max.test.cjs | 5141 | 27573eb615a8 | 텍스트 구조·내용 조사 |

| desktop/package.json | 108 | 5979d65fb70c | 텍스트 구조·내용 조사 |

| desktop/preload.cjs | 5049 | 6cca6d5a1a3d | 텍스트 구조·내용 조사 |

| desktop/shell.test.cjs | 2740 | d3e6f97abcb8 | 텍스트 구조·내용 조사 |

| docs/ARCHIVE_INDEX.md | 4801 | ed7fcfc83182 | 텍스트 구조·내용 조사 |

| docs/archive/00_새대화_인계안내.md | 52154 | 204eb2d1e492 | 텍스트 구조·내용 조사 |

| docs/archive/01_프로젝트_연구보고서_전체맥락.md | 93935 | 998d46313819 | 텍스트 구조·내용 조사 |

| docs/archive/02_프로토타입_설계명세서_협의용.md | 135687 | 7ea387c8eb1b | 텍스트 구조·내용 조사 |

| docs/archive/03_의사결정기록_연대기_채택보류폐기.md | 102930 | b056e2dd10e2 | 텍스트 구조·내용 조사 |

| docs/archive/04_구현현황_프로토타입범위_검증계획.md | 66020 | 7cf29140dff1 | 텍스트 구조·내용 조사 |

| docs/archive/05_공식매뉴얼_비교조사_레지스터.md | 39581 | faedae895dc9 | 텍스트 구조·내용 조사 |

| docs/archive/06_비정형_창작조작_공식선례_탐색.md | 13339 | 4d919ca32a3f | 텍스트 구조·내용 조사 |

| docs/archive/07_세부_파라미터_컨트롤_패턴_카탈로그.md | 16126 | 58e3ef797929 | 텍스트 구조·내용 조사 |

| docs/archive/08_AI_스킬_라이브러리_및_AI친화_코드_아키텍처_연구.md | 22804 | fb1603e2e523 | 텍스트 구조·내용 조사 |

| docs/archive/09_스킬_제작_테스트_관리_UX_비교연구.md | 13816 | e5a845e6e2ca | 텍스트 구조·내용 조사 |

| docs/archive/10_실험결과_부분채택_충돌해결_UX_연구.md | 7792 | 7c5f727c94b6 | 텍스트 구조·내용 조사 |

| docs/archive/11_호환성_자율성_보장범위_아키텍처_검증연구.md | 12956 | 8ac419468073 | 텍스트 구조·내용 조사 |

| docs/archive/12_외부도구_대체_AI우선_자체엔진_비상계획.md | 10360 | 4c3ec0916616 | 텍스트 구조·내용 조사 |

| docs/archive/13_ArtCraft식_AI기반_독립재구현_주전략.md | 10054 | 48d8e389d88a | 텍스트 구조·내용 조사 |

| docs/archive/14_오디오_GPU_이벤트_통합그래프_실행모델_공식비교연구.md | 12753 | 62fe797311cb | 텍스트 구조·내용 조사 |

| docs/archive/15_단일작품_통합실행_저지연_아키텍처_재검토.md | 20839 | 8a90dd476394 | 텍스트 구조·내용 조사 |

| docs/archive/16_스마트_매체간_연결_단위_시간_변환_UX_연구.md | 9681 | a6213ff968ec | 텍스트 구조·내용 조사 |

| docs/archive/17_다중_파라미터_모듈레이션_자동화_AI수정_합성정책_연구.md | 9075 | e7aa9a318bbb | 텍스트 구조·내용 조사 |

| docs/archive/18_실시간_AI_인간_동시편집_무중단_적용_아키텍처_연구.md | 9622 | d8224bca9326 | 텍스트 구조·내용 조사 |

| docs/archive/19_변경적용시점_공통시간축_교차매체_동기화_UX_연구.md | 10344 | 4fbb2306f260 | 텍스트 구조·내용 조사 |

| docs/archive/20_저지연_출력_실측동기화_캘리브레이션_연구.md | 10363 | 8674349fee6b | 텍스트 구조·내용 조사 |

| docs/archive/21_통합그래프_컴파일러_메모리_GPU_CPU_저지연_최적화_공식연구.md | 13336 | 3c093829c806 | 텍스트 구조·내용 조사 |

| docs/archive/22_프로젝트_목적_예술적방향_개발판단기준_리마인드.md | 10152 | 8f1f2234ef3c | 텍스트 구조·내용 조사 |

| docs/archive/23_새로운_창작방식_핵심원리와_작업경험_선언서.md | 13843 | 1f7cc9707564 | 텍스트 구조·내용 조사 |

| docs/archive/24_현상포착_원리탐구_새표현도구화_창작UX_연구.md | 12036 | 2be45e71e1f9 | 텍스트 구조·내용 조사 |

| docs/archive/25_포착부분_자유해체_변형_재조합_이식_창작시스템_연구.md | 14518 | c385ca0441bb | 텍스트 구조·내용 조사 |

| docs/archive/26_자유포착경계_선택식_의존성컷_다매체_UX_연구.md | 15026 | 9b2184cae508 | 텍스트 구조·내용 조사 |

| docs/archive/27_Laya_Jev_비LLM_전문AI_협업_창작_아키텍처_연구.md | 8054 | 88a5a39f823d | 텍스트 구조·내용 조사 |

| docs/archive/28_Laya_우선_전문AI_후보_창작모델_포트폴리오.md | 6793 | e7f23919aa73 | 텍스트 구조·내용 조사 |

| docs/guides/AI_COLLABORATION_GUIDE.md | 4436 | 2bd1b6b7bd8d | 텍스트 구조·내용 조사 |

| docs/guides/SETUP_WINDOWS_WSL2.md | 3989 | 9a5869c3210d | 텍스트 구조·내용 조사 |

| docs/research/INDEX.md | 731 | 21ceb137d6e3 | 텍스트 구조·내용 조사 |

| docs/research/R-UI001-T01-stack.md | 4758 | dcad3bdaf8ac | 텍스트 구조·내용 조사 |

| docs/research/R-UI001-T03-command-undo.md | 9441 | 1c0fd895497a | 텍스트 구조·내용 조사 |

| docs/working/ARCH_T03_MODEL_COMMAND.md | 16577 | 24dae96e95f4 | 텍스트 구조·내용 조사 |

| docs/working/BORROWING_LEDGER.md | 4248 | 1e5329517a60 | 텍스트 구조·내용 조사 |

| docs/working/CONCEPT_MAP.md | 4191 | 9425872d14a9 | 텍스트 구조·내용 조사 |

| docs/working/CONNECT001.md | 4505 | d68967e396b6 | 텍스트 구조·내용 조사 |

| docs/working/CONNECTION_STATUS.md | 6577 | 2bb730a82871 | 텍스트 구조·내용 조사 |

| docs/working/CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md | 12880 | 618c9bea610d | 텍스트 구조·내용 조사 |

| docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md | 5492 | 7264722cf92f | 텍스트 구조·내용 조사 |

| docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md | 15963 | e3efbf6956e5 | 텍스트 구조·내용 조사 |

| docs/working/CURRENT_STATE.md | 45003 | 21b9195b3513 | 텍스트 구조·내용 조사 |

| docs/working/DECISIONS_CURRENT.md | 15447 | 76a695b885f2 | 텍스트 구조·내용 조사 |

| docs/working/DECISION_REQUESTS.md | 17135 | f8f80ea74272 | 텍스트 구조·내용 조사 |

| docs/working/DESIGN_CLAUDE_20261103.md | 20036 | 2a4f4ea55abb | 텍스트 구조·내용 조사 |

| docs/working/DESIGN_SYSTEM_V1.md | 4448 | d1d1a3e414aa | 텍스트 구조·내용 조사 |

| docs/working/DESKTOP001.md | 1512 | c41a47286a92 | 텍스트 구조·내용 조사 |

| docs/working/DEV_CHECKS.md | 27503 | ae8da78358e1 | 텍스트 구조·내용 조사 |

| docs/working/DEV_PROCESS.md | 9116 | f2cb2087cd92 | 텍스트 구조·내용 조사 |

| docs/working/DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md | 13540 | 1e698db6d1fb | 텍스트 구조·내용 조사 |

| docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md | 12610 | d1abdfe45295 | 텍스트 구조·내용 조사 |

| docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md | 13418 | bacfddf4508d | 텍스트 구조·내용 조사 |

| docs/working/GAP_UI28_20261103.md | 5194 | 39b49aed5534 | 텍스트 구조·내용 조사 |

| docs/working/INFRA_PREP_001.md | 4917 | f257880d0e96 | 텍스트 구조·내용 조사 |

| docs/working/LIMITS.md | 12100 | f4e7fdd857bb | 텍스트 구조·내용 조사 |

| docs/working/MORNING_20261104.md | 6026 | 452fcf61d7a8 | 텍스트 구조·내용 조사 |

| docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md | 10363 | 82edfa419852 | 텍스트 구조·내용 조사 |

| docs/working/OPERATING_HANDOFF.md | 2499 | 81b3f086c932 | 텍스트 구조·내용 조사 |

| docs/working/OPUS_DEMO_HANDOFF.md | 3321 | ccfe8783f6f3 | 텍스트 구조·내용 조사 |

| docs/working/PLAN_20261103.md | 9771 | 49a7fe8d71e3 | 텍스트 구조·내용 조사 |

| docs/working/PR8_REVIEW_FOLLOWUP.md | 3769 | 103d89d7969e | 텍스트 구조·내용 조사 |

| docs/working/PROJECT_VISION.md | 3730 | 23453cc43baf | 텍스트 구조·내용 조사 |

| docs/working/PROTOTYPE_REVIEW.md | 2602 | 200281faa4ba | 텍스트 구조·내용 조사 |

| docs/working/README.md | 5831 | a6c284a64bd0 | 텍스트 구조·내용 조사 |

| docs/working/REAL_APP_CHECKLIST.md | 5526 | 9d47d4eab36b | 텍스트 구조·내용 조사 |

| docs/working/ROADMAP_UI.md | 12167 | e493c7b63117 | 텍스트 구조·내용 조사 |

| docs/working/STATUS_REGISTRY.md | 17392 | c2d0d66d2fd6 | 텍스트 구조·내용 조사 |

| docs/working/T03_1_IMPLEMENTATION.md | 3024 | f080779048a7 | 텍스트 구조·내용 조사 |

| docs/working/TASKS.md | 3958 | 8d9f42e099c8 | 텍스트 구조·내용 조사 |

| docs/working/UCR_DESIGN_01.md | 7406 | a324d45ce7e4 | 텍스트 구조·내용 조사 |

| docs/working/UI003_CLEAN_VIEWS.md | 4214 | 082f37631a9e | 텍스트 구조·내용 조사 |

| docs/working/UI003_CONTEXT_AI.md | 3889 | 9fae065cd9d7 | 텍스트 구조·내용 조사 |

| docs/working/UI003_DOCK_SLOTS.md | 3136 | e236ffc16483 | 텍스트 구조·내용 조사 |

| docs/working/UI003_FIT_RESIZE.md | 3066 | 2fe24e9e89b0 | 텍스트 구조·내용 조사 |

| docs/working/UI003_MANUAL_VIEWS.md | 2950 | 672a52eac35b | 텍스트 구조·내용 조사 |

| docs/working/USER_REQUIREMENTS_INTERVIEW.md | 12636 | f33e3c37d954 | 텍스트 구조·내용 조사 |

| docs/working/UX_V0_SPEC.md | 2929 | 05fa3860fe18 | 텍스트 구조·내용 조사 |

| docs/working/VISUAL01_A_DESIGN.md | 6722 | c16544f15216 | 텍스트 구조·내용 조사 |

| docs/working/design-e4/e4_result_1_now.png | 613524 | 037423abcdaf | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_result_2_immersive_active.png | 630656 | 389d4696e4cd | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_result_2_immersive_idle.png | 590778 | 3e146e5d1156 | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_result_3_thin.png | 607903 | da9efdb7cd1f | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_result_chosen_2_active.png | 59635 | 4f4532897f6b | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_result_chosen_2_idle.png | 28593 | 04479fc4a8e1 | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_structure_1_now.png | 261675 | 19bfe93740d9 | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_structure_2_wide.png | 260656 | c91b8b3ac80e | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_structure_3_full.png | 222813 | 3f871442a606 | 바이너리/이미지 메타만 |

| docs/working/design-e4/e4_structure_chosen_2.png | 260268 | aa61c0d564a5 | 바이너리/이미지 메타만 |

| docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md | 101693 | 2372583ad330 | 텍스트 구조·내용 조사 |

| docs/working/history/TASKS_2026-10-31_to_2026-11-05.md | 22195 | 6063bb07b628 | 텍스트 구조·내용 조사 |

| integrations/.gitignore | 103 | ded050f6376e | 텍스트 구조·내용 조사 |

| integrations/README.md | 21987 | 25e19d10a3c5 | 텍스트 구조·내용 조사 |

| integrations/blender-start.ps1 | 451 | ed0235622be3 | 텍스트 구조·내용 조사 |

| integrations/blender_bridge.py | 43128 | 2174cc5b8138 | 텍스트 구조·내용 조사 |

| integrations/creative_workstation.maxpat | 4423 | 044294675fde | 텍스트 구조·내용 조사 |

| integrations/creative_workstation.toe | 4442 | bddde665d60a | 바이너리/이미지 메타만 |

| integrations/max_receiver.js | 1931 | 04f8e88290ad | 텍스트 구조·내용 조사 |

| integrations/tests/fake_bpy.py | 7945 | 7c9de5454a58 | 텍스트 구조·내용 조사 |

| integrations/tests/fake_td.py | 10047 | b169b020d1fb | 텍스트 구조·내용 조사 |

| integrations/tests/loopback_peer.py | 3312 | e17241cf4160 | 텍스트 구조·내용 조사 |

| integrations/tests/run.py | 1864 | d48ae25c5c52 | 텍스트 구조·내용 조사 |

| integrations/tests/test_blender.py | 9689 | 992b9cc4c73f | 텍스트 구조·내용 조사 |

| integrations/tests/test_touchdesigner.py | 23113 | 4daef1593ee8 | 텍스트 구조·내용 조사 |

| integrations/touchdesigner_setup.py | 48120 | d97e406077c9 | 텍스트 구조·내용 조사 |

| prompts/CHATGPT_DESIGN_REVIEW.md | 756 | b3097f966add | 텍스트 구조·내용 조사 |

| prompts/CLAUDE_EVERY_SESSION.md | 557 | 4b76c764a59b | 텍스트 구조·내용 조사 |

| prompts/CLAUDE_FIRST_SESSION.md | 2098 | ca233d52c603 | 텍스트 구조·내용 조사 |

| prompts/CODEX_INDEPENDENT_REVIEW.md | 1189 | 702d7bceec62 | 텍스트 구조·내용 조사 |

| prompts/DESIGN_CHANGE_HANDOFF.md | 604 | 46ee09f87036 | 텍스트 구조·내용 조사 |

| tools/claude-runner/CHECK_STAGE.md | 6446 | 829768c125c7 | 텍스트 구조·내용 조사 |

| tools/claude-runner/ISOLATION.md | 9392 | cfe09d005fa5 | 텍스트 구조·내용 조사 |

| tools/claude-runner/README.md | 3536 | 3f2328814fd3 | 텍스트 구조·내용 조사 |

| tools/claude-runner/RESTRICTED_BRIDGE.md | 3462 | 635bc4742643 | 텍스트 구조·내용 조사 |

| tools/claude-runner/TASK_BRIDGE.md | 5164 | 10c2637b7696 | 텍스트 구조·내용 조사 |

| tools/claude-runner/isolation.mjs | 9486 | d902cf8287a4 | 텍스트 구조·내용 조사 |

| tools/claude-runner/lib.mjs | 8572 | 6db5cebfac77 | 텍스트 구조·내용 조사 |

| tools/claude-runner/poc/bwrap-poc.sh | 291 | adedfa422b7b | 텍스트 구조·내용 조사 |

| tools/claude-runner/preparation.mjs | 8536 | b8a86016b2c4 | 텍스트 구조·내용 조사 |

| tools/claude-runner/pro-provider.mjs | 5976 | 5fec321a8567 | 텍스트 구조·내용 조사 |

| tools/claude-runner/restricted-bridge.mjs | 3421 | 8a4a55e43098 | 텍스트 구조·내용 조사 |

| tools/claude-runner/restricted-e2e-once.mjs | 7810 | 8b6020a5daec | 텍스트 구조·내용 조사 |

| tools/claude-runner/run.sh | 413 | 6618611a6907 | 텍스트 구조·내용 조사 |

| tools/claude-runner/runner.mjs | 954 | 3bd713d6e5aa | 텍스트 구조·내용 조사 |

| tools/claude-runner/seal-snapshot.mjs | 352 | 0ef9ce906550 | 텍스트 구조·내용 조사 |

| tools/claude-runner/task-artifact.mjs | 7364 | 9478bbca2022 | 텍스트 구조·내용 조사 |

| tools/claude-runner/task-git.mjs | 1776 | 00d8500ce59b | 텍스트 구조·내용 조사 |

| tools/claude-runner/task-runner.mjs | 6300 | f04d85f78643 | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/e2e-fake.test.mjs | 8972 | 1f33d2f8ef1a | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/fake-claude.mjs | 2354 | d111254027ca | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/fake-gh.mjs | 1795 | d1a2f623770b | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/fake-npm.mjs | 286 | 0d62ffcadbdc | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/isolation.test.mjs | 14332 | 2a4f990e2dfb | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/legacy-runner.fixture.mjs | 10159 | 86d4cca0a290 | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/lib.test.mjs | 4120 | 265e61938878 | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/preparation.test.mjs | 19290 | 1cedf0ba77c5 | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/pro-provider.test.mjs | 3528 | c538da809afd | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/restricted-bridge.test.mjs | 4517 | a714913ee6f8 | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/task-artifact.test.mjs | 6051 | ac31b236cf58 | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/task-git.test.mjs | 3337 | 95334046575b | 텍스트 구조·내용 조사 |

| tools/claude-runner/test/task-runner.test.mjs | 6506 | 7d9e47362c8a | 텍스트 구조·내용 조사 |

| tools/package-mac.sh | 7558 | 122194abf49a | 텍스트 구조·내용 조사 |

| tools/package-windows.sh | 5256 | 1c6149fb825c | 텍스트 구조·내용 조사 |


## 13. 별도 브랜치에만 있는 파일·자료

각 파일을 main의 실행 코드로 오인하지 않는다. 사용자 승인과 적용 여부는 원문·PR별로 별도 조사해야 한다.


### docs/domino-009-temporal-branch-weaving-20261106 — design, 215개 tracked file, main 대비 신규 경로 22개


- docs/working/CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md (14950 byte; 브랜치 원문/파일 존재)

- docs/working/CORE_PURPOSE_DRIFT_AUDIT_20261106.md (5450 byte; 브랜치 원문/파일 존재)

- docs/working/DOCUMENT_STORAGE_TYPES_20261106.md (8463 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md (8071 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md (20560 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_006_GENERATIVE_POSSIBILITY_SPACE_NAVIGATION_20261106.md (26372 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md (30957 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md (20632 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md (20135 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_010_PHENOMENON_IDENTITY_CONTINUITY_20261106.md (10715 byte; 브랜치 원문/파일 존재)

- docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md (17561 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/CORE_CREATIVE_EXECUTION_ARCHITECTURE_SUMMARY_20261106.md (2820 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_001_SUMMARY.md (2211 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_002_SUMMARY.md (2062 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_003_SUMMARY.md (2064 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_004_SUMMARY.md (2013 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_005_SUMMARY.md (2222 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_006_SUMMARY.md (3830 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_007_SUMMARY.md (4498 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_008_SUMMARY.md (3987 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_009_SUMMARY.md (4092 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/DOMINO_010_SUMMARY.md (2413 byte; 브랜치 원문/파일 존재)



### docs/creative-capabilities-six-20261106 — design, 195개 tracked file, main 대비 신규 경로 2개


- docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md (22784 byte; 브랜치 원문/파일 존재)

- docs/working/summaries/OPEN_ENDED_CREATIVE_CAPABILITIES_SUMMARY_20261106.md (3348 byte; 브랜치 원문/파일 존재)



### docs/decision-timing-evidence-20261106 — design, 196개 tracked file, main 대비 신규 경로 3개


- docs/working/DECISION_TIMING_PLAN_20261106.md (13719 byte; 브랜치 원문/파일 존재)

- docs/working/DECISION_TIMING_SOURCE_RECORD_20261106.md (12486 byte; 브랜치 원문/파일 존재)

- docs/working/DECISION_TIMING_SUMMARY_20261106.md (5592 byte; 브랜치 원문/파일 존재)



### codex/ui-detail-references-2026-11-03 — visual, 215개 tracked file, main 대비 신규 경로 29개


이미지 원본 22장, 시각 분석·master brief·atlas·manifest는 다른 브랜치에 보존되며 22개 PNG를 이번 분석에서 시각적 직접 검증한 것은 아님.


- docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md (16978 byte; 브랜치 원문/파일 존재)

- docs/references/ui-detail/2026-11-03/MANIFEST.md (5131 byte; 브랜치 원문/파일 존재)

- docs/references/ui-detail/2026-11-03/README.md (15857 byte; 브랜치 원문/파일 존재)

- docs/references/ui-detail/2026-11-03/RECOVERY_12.md (5148 byte; 브랜치 원문/파일 존재)

- docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md (11327 byte; 브랜치 원문/파일 존재)

- docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md (31190 byte; 브랜치 원문/파일 존재)

- docs/references/ui-detail/2026-11-03/manifest.json (11537 byte; 브랜치 원문/파일 존재)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174313.png (170923 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174322.png (269668 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174418.png (250690 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174423.png (251140 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174435.png (278586 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174510.png (362497 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174516.png (419816 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174522.png (66451 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174526.png (241632 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174547.png (327447 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174559.png (360694 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174614.png (423703 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174627.png (376801 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174648.png (147927 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174659.png (189204 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174714.png (215955 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 174723.png (499347 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 175223.png (596702 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 175243.png (273639 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 175304.png (374027 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 175310.png (206575 byte; 이미지 메타)

- docs/references/ui-detail/2026-11-03/originals/스크린샷 2026-11-03 175316.png (419922 byte; 이미지 메타)



### docs/ai-pro-01-complete-record-20261104 — design, 192개 tracked file, main 대비 신규 경로 6개


- docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md (11165 byte; 브랜치 원문/파일 존재)

- docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md (8776 byte; 브랜치 원문/파일 존재)

- docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md (11083 byte; 브랜치 원문/파일 존재)

- docs/working/AI_PRO_01_INDEX_20261104.md (2051 byte; 브랜치 원문/파일 존재)

- docs/working/AI_PRO_01_REPO_GAP_HANDOFF_20261104.md (8182 byte; 브랜치 원문/파일 존재)

- docs/working/AI_PRO_01_TOOL_CAPABILITY_MATRIX_20261104.md (7623 byte; 브랜치 원문/파일 존재)



### docs/comprehensive-audit-20261105 — audit, 187개 tracked file, main 대비 신규 경로 1개


- docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md (80147 byte; 브랜치 원문/파일 존재)



### packaging/loop-c-3d1ccd8 — packaging, 326개 tracked file, main 대비 신규 경로 133개


- .github/workflows/check.yml (2881 byte; 브랜치 원문/파일 존재)

- .github/workflows/package-loop-c.yml (2982 byte; 브랜치 원문/파일 존재)

- app/e2e/audio-real.spec.ts (6587 byte; 브랜치 원문/파일 존재)

- app/e2e/fixtures.ts (2268 byte; 브랜치 원문/파일 존재)

- app/e2e/loop.spec.ts (186168 byte; 브랜치 원문/파일 존재)

- app/e2e/wait.ts (3169 byte; 브랜치 원문/파일 존재)

- app/src/app/ai-routes.ts (3551 byte; 브랜치 원문/파일 존재)

- app/src/app/audio-engine.test.ts (3335 byte; 브랜치 원문/파일 존재)

- app/src/app/audio-engine.ts (8853 byte; 브랜치 원문/파일 존재)

- app/src/app/auto-hide.test.ts (2580 byte; 브랜치 원문/파일 존재)

- app/src/app/auto-hide.ts (2273 byte; 브랜치 원문/파일 존재)

- app/src/app/cause-probe.ts (1002 byte; 브랜치 원문/파일 존재)

- app/src/app/context-menu.tsx (2333 byte; 브랜치 원문/파일 존재)

- app/src/app/cube.ts (1065 byte; 브랜치 원문/파일 존재)

- app/src/app/design.css (18232 byte; 브랜치 원문/파일 존재)

- app/src/app/external-edits.test.ts (1436 byte; 브랜치 원문/파일 존재)

- app/src/app/external-edits.ts (14149 byte; 브랜치 원문/파일 존재)

- app/src/app/external-picture.tsx (9692 byte; 브랜치 원문/파일 존재)

- app/src/app/library-hooks.ts (2803 byte; 브랜치 원문/파일 존재)

- app/src/app/links-doc.ts (2088 byte; 브랜치 원문/파일 존재)

- app/src/app/loop-ui.tsx (28294 byte; 브랜치 원문/파일 존재)

- app/src/app/merge-ui.tsx (5455 byte; 브랜치 원문/파일 존재)

- app/src/app/object-ui.tsx (7371 byte; 브랜치 원문/파일 존재)

- app/src/app/picture-mix-ui.tsx (1904 byte; 브랜치 원문/파일 존재)

- app/src/app/picture-names.ts (213 byte; 브랜치 원문/파일 존재)

- app/src/app/preview-ui.tsx (4481 byte; 브랜치 원문/파일 존재)

- app/src/app/recovery-ui.tsx (8212 byte; 브랜치 원문/파일 존재)

- app/src/app/recovery.test.ts (3974 byte; 브랜치 원문/파일 존재)

- app/src/app/recovery.ts (7367 byte; 브랜치 원문/파일 존재)

- app/src/app/route-runner.ts (6674 byte; 브랜치 원문/파일 존재)

- app/src/app/route-ui.tsx (17254 byte; 브랜치 원문/파일 존재)

- app/src/app/sound-ui.tsx (2304 byte; 브랜치 원문/파일 존재)

- app/src/app/stream-ui.tsx (2664 byte; 브랜치 원문/파일 존재)

- app/src/app/td-filmstrip.tsx (1645 byte; 브랜치 원문/파일 존재)

- app/src/app/td-structure-view.tsx (27763 byte; 브랜치 원문/파일 존재)

- app/src/app/use-external-link.test.tsx (3593 byte; 브랜치 원문/파일 존재)

- app/src/app/use-external-link.ts (5159 byte; 브랜치 원문/파일 존재)

- app/src/app/version-save.ts (1155 byte; 브랜치 원문/파일 존재)

- app/src/app/version-tree.tsx (8785 byte; 브랜치 원문/파일 존재)

- app/src/app/view-coverage.test.ts (1245 byte; 브랜치 원문/파일 존재)

- app/src/loop/branch.test.ts (4889 byte; 브랜치 원문/파일 존재)

- app/src/loop/branch.ts (11542 byte; 브랜치 원문/파일 존재)

- app/src/loop/capture.ts (4185 byte; 브랜치 원문/파일 존재)

- app/src/loop/control-graph.test.ts (8735 byte; 브랜치 원문/파일 존재)

- app/src/loop/control-graph.ts (9482 byte; 브랜치 원문/파일 존재)

- app/src/loop/external-fragment.test.ts (14398 byte; 브랜치 원문/파일 존재)

- app/src/loop/external-fragment.ts (19182 byte; 브랜치 원문/파일 존재)

- app/src/loop/external-history.test.ts (3013 byte; 브랜치 원문/파일 존재)

- app/src/loop/external-history.ts (5357 byte; 브랜치 원문/파일 존재)

- app/src/loop/fidelity.test.ts (1487 byte; 브랜치 원문/파일 존재)

- app/src/loop/fidelity.ts (3036 byte; 브랜치 원문/파일 존재)

- app/src/loop/fm.test.ts (2903 byte; 브랜치 원문/파일 존재)

- app/src/loop/fm.ts (4627 byte; 브랜치 원문/파일 존재)

- app/src/loop/fragment.test.ts (9255 byte; 브랜치 원문/파일 존재)

- app/src/loop/fragment.ts (9040 byte; 브랜치 원문/파일 존재)

- app/src/loop/frame-times.ts (885 byte; 브랜치 원문/파일 존재)

- app/src/loop/library.test.ts (2483 byte; 브랜치 원문/파일 존재)

- app/src/loop/library.ts (13125 byte; 브랜치 원문/파일 존재)

- app/src/loop/loop.test.ts (7710 byte; 브랜치 원문/파일 존재)

- app/src/loop/merge.test.ts (8228 byte; 브랜치 원문/파일 존재)

- app/src/loop/merge.ts (12453 byte; 브랜치 원문/파일 존재)

- app/src/loop/object.test.ts (5201 byte; 브랜치 원문/파일 존재)

- app/src/loop/object.ts (8873 byte; 브랜치 원문/파일 존재)

- app/src/loop/paste.test.ts (3380 byte; 브랜치 원문/파일 존재)

- app/src/loop/paste.ts (5027 byte; 브랜치 원문/파일 존재)

- app/src/loop/picture-mix.test.ts (1413 byte; 브랜치 원문/파일 존재)

- app/src/loop/picture-mix.ts (2862 byte; 브랜치 원문/파일 존재)

- app/src/loop/picture-monitor.test.ts (2276 byte; 브랜치 원문/파일 존재)

- app/src/loop/picture-monitor.ts (2674 byte; 브랜치 원문/파일 존재)

- app/src/loop/plan.test.ts (4598 byte; 브랜치 원문/파일 존재)

- app/src/loop/plan.ts (10118 byte; 브랜치 원문/파일 존재)

- app/src/loop/preview.test.ts (5145 byte; 브랜치 원문/파일 존재)

- app/src/loop/preview.ts (2595 byte; 브랜치 원문/파일 존재)

- app/src/loop/routes.test.ts (4806 byte; 브랜치 원문/파일 존재)

- app/src/loop/routes.ts (7038 byte; 브랜치 원문/파일 존재)

- app/src/loop/signal.ts (1897 byte; 브랜치 원문/파일 존재)

- app/src/loop/start.test.ts (10297 byte; 브랜치 원문/파일 존재)

- app/src/loop/start.ts (18160 byte; 브랜치 원문/파일 존재)

- app/src/loop/stream.test.ts (5722 byte; 브랜치 원문/파일 존재)

- app/src/loop/stream.ts (8646 byte; 브랜치 원문/파일 존재)

- app/src/loop/td-link.test.ts (1578 byte; 브랜치 원문/파일 존재)

- app/src/loop/td-link.ts (1495 byte; 브랜치 원문/파일 존재)

- app/src/loop/td-structure.test.ts (5331 byte; 브랜치 원문/파일 존재)

- app/src/loop/td-structure.ts (9921 byte; 브랜치 원문/파일 존재)

- app/src/loop/trace.ts (3097 byte; 브랜치 원문/파일 존재)

- app/src/model/fixes.test.ts (2744 byte; 브랜치 원문/파일 존재)

- app/src/model/fixes.ts (3248 byte; 브랜치 원문/파일 존재)

- app/src/model/links.test.ts (12328 byte; 브랜치 원문/파일 존재)

- app/src/model/links.ts (9594 byte; 브랜치 원문/파일 존재)

- app/test-inventory.json (87371 byte; 브랜치 원문/파일 존재)

- app/tools/check-changed.ts (7054 byte; 브랜치 원문/파일 존재)

- app/tools/cw.test.ts (4087 byte; 브랜치 원문/파일 존재)

- app/tools/cw.ts (5516 byte; 브랜치 원문/파일 존재)

- app/tools/e2e-impact.ts (2536 byte; 브랜치 원문/파일 존재)

- app/tools/notices.test.ts (731 byte; 브랜치 원문/파일 존재)

- app/tools/notices.ts (2044 byte; 브랜치 원문/파일 존재)

- app/tools/passed.ts (2662 byte; 브랜치 원문/파일 존재)

- app/tools/since.ts (3264 byte; 브랜치 원문/파일 존재)

- app/tools/test-inventory.ts (5062 byte; 브랜치 원문/파일 존재)

- app/tools/where.ts (1277 byte; 브랜치 원문/파일 존재)

- desktop/integrations.test.cjs (14094 byte; 브랜치 원문/파일 존재)

- desktop/max.test.cjs (5141 byte; 브랜치 원문/파일 존재)

- docs/working/BORROWING_LEDGER.md (4248 byte; 브랜치 원문/파일 존재)

- docs/working/CONCEPT_MAP.md (4191 byte; 브랜치 원문/파일 존재)

- docs/working/DESIGN_SYSTEM_V1.md (4448 byte; 브랜치 원문/파일 존재)

- docs/working/DEV_CHECKS.md (27503 byte; 브랜치 원문/파일 존재)

- docs/working/LIMITS.md (12100 byte; 브랜치 원문/파일 존재)

- docs/working/MORNING_20261104.md (6026 byte; 브랜치 원문/파일 존재)

- docs/working/README.md (5831 byte; 브랜치 원문/파일 존재)

- docs/working/REAL_APP_CHECKLIST.md (5526 byte; 브랜치 원문/파일 존재)

- docs/working/STATUS_REGISTRY.md (17206 byte; 브랜치 원문/파일 존재)

- docs/working/UCR_DESIGN_01.md (7406 byte; 브랜치 원문/파일 존재)

- docs/working/VISUAL01_A_DESIGN.md (6722 byte; 브랜치 원문/파일 존재)

- docs/working/design-e4/e4_result_1_now.png (613524 byte; 이미지 메타)

- docs/working/design-e4/e4_result_2_immersive_active.png (630656 byte; 이미지 메타)

- docs/working/design-e4/e4_result_2_immersive_idle.png (590778 byte; 이미지 메타)

- docs/working/design-e4/e4_result_3_thin.png (607903 byte; 이미지 메타)

- docs/working/design-e4/e4_result_chosen_2_active.png (59635 byte; 이미지 메타)

- docs/working/design-e4/e4_result_chosen_2_idle.png (28593 byte; 이미지 메타)

- docs/working/design-e4/e4_structure_1_now.png (261675 byte; 이미지 메타)

- docs/working/design-e4/e4_structure_2_wide.png (260656 byte; 이미지 메타)

- docs/working/design-e4/e4_structure_3_full.png (222813 byte; 이미지 메타)

- docs/working/design-e4/e4_structure_chosen_2.png (260268 byte; 이미지 메타)

- docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md (101693 byte; 브랜치 원문/파일 존재)

- docs/working/history/TASKS_2026-10-31_to_2026-11-05.md (22195 byte; 브랜치 원문/파일 존재)

- integrations/tests/fake_bpy.py (7945 byte; 브랜치 원문/파일 존재)

- integrations/tests/fake_td.py (10047 byte; 브랜치 원문/파일 존재)

- integrations/tests/loopback_peer.py (3312 byte; 브랜치 원문/파일 존재)

- integrations/tests/run.py (1864 byte; 브랜치 원문/파일 존재)

- integrations/tests/test_blender.py (9689 byte; 브랜치 원문/파일 존재)

- integrations/tests/test_touchdesigner.py (23113 byte; 브랜치 원문/파일 존재)

- tools/package-mac.sh (7558 byte; 브랜치 원문/파일 존재)

- tools/package-windows.sh (5256 byte; 브랜치 원문/파일 존재)


