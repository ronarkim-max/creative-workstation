# 연속 창작 설계 인덱스 — 도미노 연구 기록

> **상태:** 사용자 승인된 자율 연속 기획 워크플로, 아래 창작 기능의 개별 상세 설계는 PROVISIONAL-AI-DESIGN이며 미구현/미검증.
>
> **운영 헌장:** [이유·의도 보존·철학 감사·자율 진행·권한 경계](CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md).
>
> **예약:** ‘워크스테이션 연속 설계’, 한국 시간 기준 **매시간** 반복 (Automation ID `6aebe9e7965c8191a5ad161fbf686b78`). 실행 스케줄은 지속 실행의 기회를 제공하지만 GitHub 쓰기·동일 도구 접근·매번 설계 성공을 자동 보장하지 않는다. 사용자가 중단을 지시하면 자동화 일시정지/비활성화 요청을 수행해야 한다.

## 왜 이 기록을 시작했나

사용자는 ‘다음’을 반복 입력하거나 AI 제안에 형식적으로 승인하는 과정을 불필요하게 보고, 하나의 설계가 다음 설계의 필요성을 낳는 **도미노식 자율 구상**을 요청했다. 다만 **본질에서 벗어나지 않는 감사와 훼손 없는 정교한 근거 기록**을 강하게 요구한다. 따라서 결론만 짧게 나열하지 않고 **원인→사용자 행동→실제 연산→반례/경계→다음 문제**를 별도 문서로 보존한다.

## 현재까지 기록된 도미노

| 순서 | 문서 | 이번 설계에서 해결하려는 창작의 문제 | 필연적인 다음 문제 | 상태 |
|---|---|---|---|---|
| 001 | [언어·제스처·포착·생성 구조의 참조 연결](DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md) | “이거를 이렇게”를 실제 대상·시간·revision·의도에 정확히 연결 | 이렇게 수행된 행동을 재사용할 수 있는가? | PROVISIONAL-AI-DESIGN |
| 002 | [시연과 행동에서 개인용 도구로](DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) | 사용자의 실제 시연/반복 행동을 의미·조건을 유지한 편집 가능 도구로 전환 | 다른 작품·매체로 옮겨도 같은 창작 개념인가? | PROVISIONAL-AI-DESIGN |
| 003 | [창작 개념과 생성 규칙의 매체 간 이식](DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) | 신호/관계/알고리즘/사용자 의미를 구분해 새로운 매체에 적용 | 이식된 결과의 원인·차이를 어떻게 비교할까? | PROVISIONAL-AI-DESIGN |

### 다음 설계 프런티어

**004 — Counterfactual Creative Interaction & Preview.** 작품의 특정 현상이 어떤 실제 구조에서 발생했는지 추적하고, 조건 하나를 바꿨을 때의 대안 결과를 원본과 나란히 보여주며, 다른 매체/도구로 이식했을 때 무엇이 바뀌었는지를 **기술적 증거와 사용자 창작 판단을 분리**하여 비교한다. 기존 Branch/Undo/Trace/Closure의 재사용, 실제·재구성·추정 차이, 실시간 안전/지연, preview가 참된 재생이 아닐 때 정확한 표시, 임의 미학 점수 없이 개방적 실험 보존을 반드시 다룬다.

다음 문제는 004의 설계 결과에서 새로 추론해야 한다. 고정된 장기 목록을 순서대로 채우지 말고 새로운 사용자 창작 행위를 중심으로 확장하라.

## 최상위 근거(새 설계 전 확인)

- [Issue #40: 2026-11-02~03 사용자 승인 및 기각 의도](https://github.com/ronarkim-max/creative-workstation/issues/40)
- [Issue #46: AI 전문성 아키텍처 연구](https://github.com/ronarkim-max/creative-workstation/issues/46)
- [Draft PR #48: AI-PRO-01 논의 전체 기록](https://github.com/ronarkim-max/creative-workstation/pull/48)
- [Draft PR #49: 기존 전문 기술의 연구·차용·변형 개발 철학 및 열린 창작/단순 조작](https://github.com/ronarkim-max/creative-workstation/pull/49)
- [Draft PR #43: 병행 중인 외부 프로그램/작품 실제 통합 구현](https://github.com/ronarkim-max/creative-workstation/pull/43)
- `AGENTS.md`, `docs/working/PROJECT_VISION.md` (정본; PR의 최신 철학 보강은 main에 미병합일 수 있음)

**상태 구분:** USER_APPROVED (철학·지속 설계 위임) / PROVISIONAL-AI-DESIGN (기술 설계) / PENDING-USER (창작 본질·큰 비가역 권한 등) / NOT IMPLEMENTED / NOT VERIFIED. GitHub 자동 기록 성공은 매 회차 실제 확인 시에만 표시.

## 실행 인계

1. Index를 읽고 기존 DOMINO 마지막 번호/마지막 주제/상태 및 다른 Draft PR 변화 확인.
2. 다음 설계의 실제 창작 문제를 분석하고, 공식 기술/논문 선례를 비교한 뒤 하나의 상세 Markdown으로 기록한다.
3. 사용자 원문을 만들어내지 않는다. '사용자가 승인한 원칙'과 'AI 자율 초안'을 구분하고 이유·배제한 오해·반론·테스트 방안을 남긴다.
4. 새 DOMINO 문서를 커밋하고 이 표·프런티어를 업데이트한다. 여러 실행 중 파일 충돌이 있으면 최신 상태와 중복 여부를 재확인한다.
5. GitHub 접근/성공이 없으면 저장했다고 말하지 않는다. 사용자 원본 작품·실제 제품 구현·사용량 유료 과금·main 병합은 진행하지 않는다.
6. 새 주제의 권한이 미승인이라면 그 부분만 PENDING-USER로 남기고 별개의 안전한 설계를 이어간다.

**연속 설계의 판단 질문:** “이 연구가 우리의 새로운 창작 가능성을 실제로 넓히는가, 아니면 기존 프로그램을 복제하거나 불필요한 기능명을 추가하는가?”
