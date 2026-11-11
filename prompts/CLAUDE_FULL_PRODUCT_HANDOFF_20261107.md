# Claude Code — Creative Workstation 전체 제품 구현 인계 (2026-11-07)

> **사용자의 최신 직접 지시:** “마스터 플랜을 다 끝냈다”는 보고는 실제 핵심 기능이 없다면 인정하지 않는다. AI를 넣고, Result 탭에 하나의 완성된 작품을 보여주고, 사용자가 그 작품의 실제 요소와 생성 원리를 **선택→뜯기→해체·변형→다른 매체/작품에 재조립→실제 결과 확인**하는 기능부터 개발한다. 이 프로그램을 끝까지 완성한다. 시각 디자인·인터랙션·22장 사용자 레퍼런스·나머지 GitHub 구상을 빠뜨리지 않는다.

> **2026-11-08 최신 사용자 구상 EPL-01 (누락 금지):** [EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md](../docs/working/EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md)를 원문으로 읽어라. 사용자가 가져온 Max/TouchDesigner/Blender 실제 프로젝트의 생성 구조·실행 상태·원인 후보를 조사하고, 통제 실험으로 확인된 원리를 Knowledge/Fragment/Skill/새 코드·생성기에 축적해 새로운 작품 생성·변형·재발명에 활용한다. MCP로 외부 앱을 조작하는 것은 시작일 뿐이며 외부 프로젝트 역추론을 사실처럼 단정하지 않는다. **[최신 마스터플랜](../docs/working/MASTER_EXECUTION_PLAN_20261106.md) EPL-01/UAT-EPL-01**, [CW 출처 라우팅표](../docs/working/CW_SOURCE_ROUTING_MATRIX_20261107.md)의 EPL 별칭을 PD-04/05/07/10/13·CW-205/207/503/507/508/604/605/606/700/703/704/705/1000에서 함께 확인. 방향 승인=기술 구현 완료가 아니다. 기존 Product-first W0~W6 우선순위, 원본/안전·권한·비용·main 병합 게이트 유지.

## 절대 생략할 수 없는 GitHub 원문 로딩

저장소: ronarkim-max/creative-workstation

1. **마스터 실행 파일:** Draft PR #61 head, docs/working/MASTER_EXECUTION_PLAN_20261106.md의 COMPLETENESS-SOURCE-GATE-20261107, PRODUCT-FIRST-COMPLETION, PD-00~15, 모든 CW-000~1105 수용 조건.
2. **제품 중심 구현 순서:** docs/working/PRODUCT_COMPLETION_BLUEPRINT_20261107.md (W0~W6, 104 제품 요구 분류, 사진 22개 개별 매핑, 사용자 22라운드).

   - **2026-11-07 후속 사용자 확정 변경:** [MCP·Tripo·vork 기존 계획 재배치](../docs/working/MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) 필독. Blender MCP는 계획에 반드시 포함; Tripo는 Blender MCP generate_3d 우선, 공식 TDMCP/Max·Ableton MCP 후보 실제 앱 선정, vork는 GPU/라이선스 검증 후 선택적 renderer. **AI MCP 편집과 RT OSC/M4L/MIDI/PCM을 구별**하고 중복 CRUD/M4L/Max/TD/Blender 구현을 줄이되 원본 보호·Closure·자체 엔진·PD-08A 실제 Live 연결은 절대 빼먹지 않는다. 별도 설치/비용/원본 수정·main 병합 무승인. 
3. **PD/CW마다 필독 자료:** docs/working/CW_SOURCE_ROUTING_MATRIX_20261107.md. 16 PD와 101 CW **각 행**에서 기록한 실제 파일/부분을 읽는다. 마스터의 몇 줄만 읽고 작업하지 않는다.
   - **긴급 추가 (2026-11-07 사용자 직접 요청): PD-08 직후 PD-08A Ableton Live·Max 연동을 반드시 실행하고 PD-09로 진행.** 기존 16 PD/101 CW의 번호·범위 보존. [PD-08A 상세](../docs/working/PD08A_ABLETON_MAX_INTEGRATION_20261107.md)의 A0~A7, 실앱 인수 UAT-LIVE-01 필독. 특히 M4L/Live LOM을 통한 MIDI·Clip·Arrangement·Parameter 양방향을 조기 사용 가능 상태로 만들고, VST3 실시간 PCM은 별도 엔진 실측 게이트로 구분. PD-13 후순위 심화에 미루지 않는다.
4. **정확한 원문 섹션/행:** docs/working/ARCHIVE_SECTION_INDEX_20261107.md (docs/archive 00~28 전체). 이 인덱스가 가리키는 해당 원문 전문을 열어 확인한다.
5. **설계·PR·이슈 전체 출처 지도:** docs/working/GITHUB_SOURCE_INVENTORY_20261107.md, GITHUB_ALL_BRANCH_SOURCE_DELTA_20261107.md (36개 branch의 원문 차이), GITHUB_ISSUE_COMMENT_INDEX_20261107.md (151 comments), GITHUB_PR_COMMENT_INDEX_20261107.md, GITHUB_PR_CODE_REVIEW_INDEX_20261107.md (31 PRs), GITHUB_IMPLEMENTATION_AND_PROMPT_INVENTORY_20261107.md.
6. **최신 결정/누락·충돌 감사:** docs/working/REQUIREMENT_GAP_AND_CONFLICT_AUDIT_20261107.md (GAP 001~015, CONF 01~11), docs/working/DECISIONS_CURRENT.md, Issue #40 전체 본문·17개 댓글 및 22라운드, Issue #7 인계 댓글, AGENTS.md.
7. **디자인은 별도 작업이 아니라 모든 수직 슬라이스의 일부:** Issue #44/#47, codex/ui-detail-references-2026-11-03 브랜치의 originals 22장 PNG를 **직접 픽셀로 열어보고**, VISUAL_REDESIGN_MASTER_RECORD_20261104.md, REFERENCE_ATLAS_22_20261104.md, CLAUDE_VISUAL_REDESIGN_BRIEF.md와 대조. 기존 Result/Structure/50:50/도킹 동작 유지·전면 그래픽/컨트롤 교체.
8. **철학/권한:** 사용자의 실제 승인/최신 정정은 AI 제안·기각안·대화 요약보다 우선. 무조건 기능/모드 증식 금지; 기본 조작 단순, 실제 편집 구조 끝까지 개방. 비용·설치·외부 파일 변경·main merge 승인과 사용자 안전은 기존 게이트 유지.

## 작업할 때

각 PD/CW 착수:
- 실제 새 결과가 사용자의 어떤 창작 행위를 열어 주는지 먼저 명확히 한다.
- 관련 FULL_DESIGN·사용자 원문·Issue/PR 댓글·이미지·버전 SHA를 읽고, 보류/승인/기각을 각각 표시한다.
- 현재 코드/브랜치/CI/Mock/실기기/실제 모델 상태를 사실로 확인한 뒤 **이미 된 코드는 재사용한다**.
- 기술적 선택이 필요하면 전문 프로그램 공식 문서/논문/라이브러리의 내부 작동을 조사하고, 선택 이유·실패 조건을 남긴다. 단순 변경에는 중복 조사 강제 금지.
- **문서만 만들고 종료 금지.** GUI/CLI/AI가 동일한 작품을 바꾸는 작은 실제 실행 수직 슬라이스를 만들어 소리·3D/영상·Result·원본 graph·Undo·저장을 실제로 연결한다.
- CW 관련 자료에서 새 사용자 세부 설계를 발견하면 REQUIREMENT-GAP을 누적하고, 대응 PD/CW/코드/실험 계획을 갱신한다. 업데이트 후 실제 개발을 계속한다.

## 지금 시작할 개발

**W0/PD-00~02/PD-07의 최소 실제 작품**: 실제 승인된 AI provider 한 경로 → 사용자의 열린 요청 → 실제 새 알고리즘/graph 코드 생성 → 실행 가능한 오디오+시각/공간 작품 → Result 단일 작품으로 표현 → Structure에서 직접 수정 → 실제 PCM/픽셀 변화 → Undo/원본 유지.

다음은 **W1/PD-03~04**의 실제 결과 선택과 Closure 분해; 그다음 **W2/PD-05~06**의 타 매체/타 작품 재조립과 실제 재생·부분 채택. **PD-11 전면 UI/UX는 W0부터 병행**, PD-12/13 엔진·장치 제약은 각 작품에 필요한 부분부터 깊게 구현한다. 제품화/설치 업데이트 등 후속 요구도 계획에서 삭제하지 않는다.

## 작업 완료/완성 선언의 엄격한 정의

제출할 결과: 변경 브랜치/PR/커밋 SHA, 직접 열 수 있는 실제 작품 파일·스크린샷·영상/PCM(가능한 범위), AI의 **실제** 모델/도구 호출과 실행 로그(비밀 마스킹), 원문 요구→코드 diff→테스트/실장비→검증 등급/미결정 게이트 표.

- Mock 시각 / 가짜 LLM 답 / JSON schema 테스트 / Windows CI green / 개별 Storybook UI = 제품 완료 **아님**.
- AI가 만든 작품을 실제로 보고, 구성원/인과를 직접 뜯고 다른 매체에 조립한 전 과정이 실동작하지 않으면 **핵심 완료 선언 금지**.
- 사용자 22장 디자인/정정/기각 요구를 무시한 시안·가짜 컨트롤러·Result 상시 재생 타임라인 복원 금지.
- W0 작업은 문서 감사가 아니라 코드 개발이 우선이다. 사용자 승인 필요 작업만 별도 표시하고 그 외 작업은 이어간다.
- 사용자 요청 없이 main 병합 금지.

권장 모델: 제품 구조·새 창작 엔진·창작/AI 자유 설계에는 **Opus / High effort**, 일상적인 컴포넌트 구현·테스트에는 **Sonnet / Medium**. 실제 모델 이용권·현행 프로젝트 비용 제한을 우선한다.
