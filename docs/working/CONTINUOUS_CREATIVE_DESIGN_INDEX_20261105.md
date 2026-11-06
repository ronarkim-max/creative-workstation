# 연속 창작 설계 인덱스 — 도미노 연구 기록

> **2026-11-06 최우선 활성 계획:** [DOMINO 핵심 축소 결정 — 3개의 창작 능력 + 1개의 선택적 확장](DOMINO_CORE_PRUNING_DECISION_20261106.md). 아래 001~010 표는 원문 전문·요약의 **보존용 연구 기록**이지 독립 구현할 기능 10개의 목록이 아님. DOMINO-011 자동 진행은 취소.

> **문서 유형: SUMMARY / INDEX.** 이 인덱스는 각 주제의 전문을 대체하지 않는다. [문서 저장 유형 및 읽기 규칙](DOCUMENT_STORAGE_TYPES_20261106.md)을 먼저 참고.
>
> **별도 전문과 요약:** 표의 '상세 설계 전문'은 이유·작동 원리·반례·기술 증거를 보존하고, '별도 요약본'은 빠른 파악용. 상세 문서는 대화 축어록이 아님.

> **상태:** 사용자 승인된 자율 연속 기획 워크플로, 아래 창작 기능의 개별 상세 설계는 PROVISIONAL-AI-DESIGN이며 미구현/미검증.
>
> **운영 헌장:** [이유·의도 보존·철학 감사·자율 진행·권한 경계](CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md).
>
> **예약:** ‘워크스테이션 연속 설계’, 한국 시간 기준 **현재 일시정지** (이전에는 매시간 반복; Automation ID `6aebe9e7965c8191a5ad161fbf686b78`). 사용자는 2026-11-05 '그냥 나랑 같이 하자'라고 말해 자동 반복을 중단했고 대화에서 공동 구상하는 방식으로 변경했다. **자동화는 일시정지 상태**이며 사용자가 재개를 요청하기 전에는 백그라운드 지속 설계를 수행하지 않는다. 실행 스케줄은 지속 실행의 기회를 제공하지만 GitHub 쓰기·동일 도구 접근·매번 설계 성공을 자동 보장하지 않는다. 사용자가 중단을 지시하면 자동화 일시정지/비활성화 요청을 수행해야 한다.

## 왜 이 기록을 시작했나

사용자는 ‘다음’을 반복 입력하거나 AI 제안에 형식적으로 승인하는 과정을 불필요하게 보고, 하나의 설계가 다음 설계의 필요성을 낳는 **도미노식 자율 구상**을 요청했다. 다만 **본질에서 벗어나지 않는 감사와 훼손 없는 정교한 근거 기록**을 강하게 요구한다. 따라서 결론만 짧게 나열하지 않고 **원인→사용자 행동→실제 연산→반례/경계→다음 문제**를 별도 문서로 보존한다.

> **2026-11-06 자율성/복잡성 요구:** 사용자는 “자율성은 높이되 너무 복잡하게는 만들지마. 선택적으로 복잡할수 있게 만들자”라고 직접 지시. 앞으로 AI는 기존 권한 범위 내의 기술 판단/검증/실행을 최대한 자율적으로 처리하되, 일반 화면은 결과와 필요한 상태만 표시하고 사용자가 원할 때 실제 구조·시간·증거로 깊게 내려갈 수 있어야 한다. 이는 상세 기능의 자동 확정이나 사용자의 미학적 권한 위임이 아니다. [DOMINO-008 상세 전문](DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md).

> **2026-11-06 쉬운 설명 원칙:** 사용자는 “앞으로는 마지막에 간단히 이해되게 설명을 추가”할 것을 명시. 각 DOMINO 답변과 해당 FULL_DESIGN·SUMMARY 문서 맨 마지막에 일반 문장 + 한 가지 실제 창작 사례 + 사용자가 무엇을 하는지로 **짧고 쉬운 설명**을 덧붙인다. 기술 설명·근거를 삭제하는 대체 요약이 아니라 별도 마무리다.

## 이전 도미노 연구 기록 — 활성 기능 10개 아님

| 순서 | 상세 설계 전문 · FULL_DESIGN | 별도 요약본 · SUMMARY | 도미노 인과관계 | 상태 |
|---|---|---|---|---|
| 001 | [언어·제스처 참조 연결](DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md) | [001 요약](summaries/DOMINO_001_SUMMARY.md) | 실제 대상·시간·구조를 알아야 시연을 도구화할 수 있음 | FOUNDATION → CORE 1·2 |
| 002 | [시연→개인 창작 도구](DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) | [002 요약](summaries/DOMINO_002_SUMMARY.md) | 도구화된 관계를 다른 매체로 가져가려면 무엇을 보존할지 정의해야 함 | KEEP → CORE 3 |
| 003 | [창작 개념 매체 간 이식](DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) | [003 요약](summaries/DOMINO_003_SUMMARY.md) | 이식된 생성 관계의 인과와 변형 결과를 비교해야 함 | KEEP → CORE 3 |
| 004 | [반사실적 창작 실험](DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md) | [004 요약](summaries/DOMINO_004_SUMMARY.md) | 원인을 바꿔 결과를 얻었다면 결과로부터 다른 원리를 발명할 수 있음 | MERGE → Branch·Capture |
| 005 | [새로운 생성 원리 역발명](DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md) | [005 요약](summaries/DOMINO_005_SUMMARY.md) | 여러 원리가 만드는 가능성 자체를 탐색·조합하는 작업 방식이 필요함 | KEEP → CORE 2 (R&D) |
| 006 | [원리들의 가능성 탐험 · 변형 경로](DOMINO_006_GENERATIVE_POSSIBILITY_SPACE_NAVIGATION_20261106.md) | [006 요약](summaries/DOMINO_006_SUMMARY.md) | 서로 다른 구조/원리를 변형하는 행위 자체를 연주·작곡할 수 있게 됨 | DROP 독립 지도 / CORE 2에 흡수 |
| 007 | [구조 변형 자체를 연주·작곡](DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md) | [007 요약](summaries/DOMINO_007_SUMMARY.md) | 변형 사건의 시간/순서/조건을 다루려면 서로 다른 창작 시간축의 의미를 정확히 연결해야 함 | OPTIONAL LATER |
| 008 | [여러 창작 시간의 자율적 의미 연결](DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md) | [008 요약](summaries/DOMINO_008_SUMMARY.md) | 서로 다른 시간/분기를 참조할 수 있게 되면 그 현상·규칙을 새로운 작품 시간 관계로 엮을 수 있음 | MERGE → TIME-01 |
| 009 | [여러 분기·시간의 생성 원리 엮기](DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md) | [009 요약](summaries/DOMINO_009_SUMMARY.md) | 원리를 다른 분기로 이식해 변형했다면 그 현상의 정체성과 연속성을 다시 생각해야 함 | MERGE → CORE 3·Branch |
| 010 | [현상의 정체성·연속성](DOMINO_010_PHENOMENON_IDENTITY_CONTINUITY_20261106.md) | [010 요약](summaries/DOMINO_010_SUMMARY.md) | 서로 다른 현상의 보존·차이를 구별할 수 있다면 차이 자체를 새 창작 재료로 쓸 수 있음 | DROP Identity Lens |

> **2026-11-06 사용자 본질 복귀 지시 — DOMINO-011 보류:** 사용자 원문 “아니 점점 이상한데로 빠지는거같다 좀 더 본질로 돌아와야해”. 연속 도미노의 개념적 자기증식보다 **사람이 실제로 할 수 있는 새로운 창작 행동과 기존 도구 대비 차이**를 우선 검증. DOMINO-008~010은 독립 기능 확정이 아닌 지원 설계 후보로 재평가. 기존 모든 전문/요약과 승인·기각 근거는 삭제하지 않음. [이탈 감사 및 방향 재설정](CORE_PURPOSE_DRIFT_AUDIT_20261106.md).

### 현재 다음 작업 — 추가 도미노 대신 실사용 창작 검증

- [핵심 축소 결정](DOMINO_CORE_PRUNING_DECISION_20261106.md)이 최신 우선 문서다. **001~010은 10개 구현 과제가 아니며, 011은 취소된 독립 기능 제안**이다.
- **시험 A:** 센서/바람 입력 → 입자 → 오디오 생성 관계. AI·사용자 공동으로 만들고 실제 결과/구조를 직접 편집.
- **시험 B:** 흥미로운 현상 포착 → 실제 생성 구조 또는 재구성 가설 → 다른 매체/알고리즘으로 변형 → 사용자 Skill 도구 저장·재사용.
- **선택적 후속:** DOMINO-007의 구조 변형 연주는 실제 핵심 실행 경로가 검증된 후 필요하면 확장.
- 모든 옛 FULL_DESIGN/SUMMARY 원문은 훼손 없이 보존하며 실제 매뉴얼에서는 구현 여부를 구별한다.

## 최상위 근거(새 설계 전 확인)

- [Issue #40: 2026-11-02~03 사용자 승인 및 기각 의도](https://github.com/ronarkim-max/creative-workstation/issues/40)
- [Issue #46: AI 전문성 아키텍처 연구](https://github.com/ronarkim-max/creative-workstation/issues/46)
- [Draft PR #48: AI-PRO-01 논의 전체 기록](https://github.com/ronarkim-max/creative-workstation/pull/48)
- [Draft PR #49: 기존 전문 기술의 연구·차용·변형 개발 철학 및 열린 창작/단순 조작](https://github.com/ronarkim-max/creative-workstation/pull/49)
- [Draft PR #43: 병행 중인 외부 프로그램/작품 실제 통합 구현](https://github.com/ronarkim-max/creative-workstation/pull/43)
- `AGENTS.md`, `docs/working/PROJECT_VISION.md` (정본; PR의 최신 철학 보강은 main에 미병합일 수 있음)

**상태 구분:** USER_APPROVED (철학·지속 설계 위임) / PROVISIONAL-AI-DESIGN (기술 설계) / PENDING-USER (창작 본질·큰 비가역 권한 등) / NOT IMPLEMENTED / NOT VERIFIED. GitHub 자동 기록 성공은 매 회차 실제 확인 시에만 표시.

## 실행 인계

1. [핵심 축소 결정](DOMINO_CORE_PRUNING_DECISION_20261106.md) 및 관련 원문을 읽고 실제 사용자 창작 시나리오와 현재 코드 결손을 파악한다. 새 DOMINO 번호를 자동으로 늘리지 않는다. 해당 주제의 상세 의도·기술 판단에는 반드시 FULL_DESIGN 참조.
2. 실제 작품 작업과 프로토타입에 필요한 결손만 분석·검증한다. 새 연구가 정말 필요할 때만 전문/별도 요약을 기록한다.
3. 사용자 원문을 만들어내지 않는다. '사용자가 승인한 원칙'과 'AI 자율 초안'을 구분하고 이유·배제한 오해·반론·테스트 방안을 남긴다.
4. 새 DOMINO 상세 문서와 1:1 요약본을 커밋하고 이 표의 **전문/요약 각각의 링크**·프런티어를 업데이트한다. 여러 실행 중 파일 충돌이 있으면 최신 상태와 중복 여부를 재확인한다.
5. GitHub 접근/성공이 없으면 저장했다고 말하지 않는다. 사용자 원본 작품·실제 제품 구현·사용량 유료 과금·main 병합은 진행하지 않는다.
6. 새 주제의 권한이 미승인이라면 그 부분만 PENDING-USER로 남기고 별개의 안전한 설계를 이어간다.

**연속 설계의 판단 질문:** “이 연구가 우리의 새로운 창작 가능성을 실제로 넓히는가, 아니면 기존 프로그램을 복제하거나 불필요한 기능명을 추가하는가?”
