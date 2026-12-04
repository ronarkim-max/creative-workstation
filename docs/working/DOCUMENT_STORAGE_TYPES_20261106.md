# 창작 기획 저장 유형 — 전문 · 요약 · 결정 · 대화 원문 구분

> **상태:** DOCUMENTATION POLICY / 저장 방식의 기록·구분. 기존 사용자 의도/승인 내용을 새로 확정하거나 기존 연구를 삭제·이동하는 변경 아님.
>
> **사용자 요청(2026-11-06):** “지금 깃허브를 보면 전문이 저장된거랑 요약본이 저장된게 따로 있을텐데 그걸 구분해서 저장해줘”
>
> **목표:** ChatGPT/Codex/Claude가 문서 길이나 제목 때문에 상세 설계·요약·역사적 원문·사용자 승인 결정을 서로 오인하지 않게 한다. 짧은 요약은 최신 진입점이지만 세부 근거·사용자 의도를 대체하지 못한다.

## 1. 실재 저장소 확인에 근거한 유형 구분

| 유형 코드 | 현재 실제 위치/예시 | 의미와 신뢰 범위 | 절대 혼동 금지 |
|---|---|---|---|
| `FULL_DESIGN` | `docs/working/DOMINO_001_...md` ~ `DOMINO_005_...md`, `docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md`, PR #48의 상세 설계 파일 | 창작 문제의 출발 이유, 사용 사례, 실제 동작 가설, 수식/상태, 반례, 배제한 해석, 연구 출처, 다음 도미노까지 담은 **상세 설계 전문** | 사용자와 AI의 대화 **축어록(verbatim transcript)**이라고 주장하지 않는다 |
| `SUMMARY` | `docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md`, 이번에 추가된 `docs/working/summaries/DOMINO_*_SUMMARY.md`, PR #48의 `AI_PRO_01_INDEX_20261104.md` | 검색/대시보드/AI 빠른 인계를 위한 압축 설명. 반드시 원본 상세 링크·상태·다음 주제 포함 | 해당 요약에 없는 제약을 '없던 조건'으로 판단하거나, 요약을 세부 구현 정본으로 사용하지 않는다 |
| `DECISION_LOG` | `docs/working/DECISIONS_CURRENT.md`, Issue #40, `docs/archive/03_...md` | 사용자 실제 확정·보류·기각·기술 제안/구현·검증의 상태를 구분해 추적 | ChatGPT의 설계 추천 ≠ USER_APPROVED ≠ IMPLEMENTED ≠ VERIFIED |
| `HISTORICAL_SOURCE_DOCUMENT` | `docs/archive/00_...md` ~ `28_...md`, `docs/ARCHIVE_INDEX.md` | 과거 시점의 자세한 연구·기획 **원본 문서**와 당시 의사결정 흔적. 원형 보존 | **현재 최신 승인 정본**이라고 간주하지 않는다. 연구 문서 원본 ≠ 대화 축어록 |
| `VERBATIM_TRANSCRIPT` | 전용 장소가 실제 존재하는 경우에만 경로를 기록; 현재 이번 조사에서는 GitHub에서 이 대화 전체의 축어록을 확인하지 못함 | 실제 발언/시간/화자 순서를 변형 없이 복원할 수 있는 원대화 기록(사본/내보내기 등) | AI가 재구성한 회고, 발언 일부 인용, 논의 요약을 축어록이라 명명하지 않는다 |
| `IMPLEMENTATION_EVIDENCE` | `docs/working/CURRENT_STATE.md`, Task/PR/test results | 실제 코드·테스트·실앱 검증·성능 결과 | 설계 문서의 '가능/계획'을 실행 증거로 포장하지 않는다 |

**현재의 중요한 관찰:** `docs/archive/`는 '옛 연구 문서 원본', `docs/working/DOMINO_*.md`는 '지금 구성한 상세 설계 전문', `docs/working/summaries/`는 '별도 요약본'이다. 이 셋은 단어가 비슷해도 동일한 저장물이 아니다.

## 2. DOMINO 시리즈의 실제 파일 배치 규칙

**기존 상세 설계 파일은 정본으로 그대로 유지**한다. 이미 연결된 링크와 GitHub 이슈·PR 참조를 끊지 않기 위해 파일 이동·삭제·전면 복제를 하지 않는다.

- 전문: `docs/working/DOMINO_NNN_<TOPIC>_YYYYMMDD.md` — `FULL_DESIGN`.
- 요약: `docs/working/summaries/DOMINO_NNN_SUMMARY.md` — `SUMMARY`. 1:1로 해당 전문 Markdown 링크를 첫머리에 둔다.
- 인덱스: `docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md` — `SUMMARY/INDEX`, 전문과 요약 **두 링크를 동시에** 제공하며 상태·다음 주제를 표시한다.
- 사용자 결정: 기존 `DECISIONS_CURRENT.md` / Issue #40 등 별도 `DECISION_LOG` 유지; **AI가 설계한 것만으로 자동 사용자 승인 로그에 올리지 않는다**.
- 대화 축어록: 완전한 원문이 실제 제공되면 별도 `VERBATIM_TRANSCRIPT`로 불변 저장하고 정확한 출처를 연결한다. 현재 상세 설계 텍스트를 이 타입으로 잘못 지정하지 않는다.

## 3. 상세 설계 전문은 무엇을 담아야 하나?

기술과 예술적 이유를 뺀 기능 요약만 남기는 행위 금지. 특히 다음을 전문에 보존한다.

1. 직전 주제가 다음 주제를 낳은 정확한 이유와 사용자가 추구하던 창작 목적.
2. 입력/출력/상태/시간/알고리즘/작품 그래프 등 실제 생성 동작 가설(확정된 실제 코드와 분리).
3. 사용자 창작 행위·인터랙션 사례 최소 2개 및 작품의 깊은 편집 가능성.
4. 다른 전문 기술의 정직한 선례, 차용/변형 이유, 라이선스·실앱 검증 한계.
5. 대안·반례·장기 복잡성·AI 루프/비용/검증·권한 문제.
6. 명시적인 `USER_APPROVED / PROVISIONAL / PENDING / IMPLEMENTED / VERIFIED` 분리 및 배제한 해석.
7. 다음 도미노와 연결의 인과적 이유.

상세 설계는 문장량 자체가 아니라 **의도를 왜곡하지 않을 만큼 모든 결정 이유와 제약을 담고 있는가**로 품질을 평가한다.

## 4. 요약본의 역할과 금지 사항

요약본은 다음을 담는 짧은 읽기용 기록이다.
- 무엇이 새로 가능해지는가?
- 전문 문서 링크와 계보/상태.
- 핵심 작동 원리 2~4줄.
- 반드시 유지할 사용자 철학·기술적 진실성.
- 무엇이 미확정·미검증인가?
- 다음 도미노의 이유.

요약은 구현 명세를 단독으로 대체할 수 없다. 다른 AI가 코드를 실제 작성하거나 권한/창작 자유 관련 결정을 내릴 때는 반드시 링크된 `FULL_DESIGN`과 관련된 사용자 승인 기록을 읽는다. 요약의 기술 용어를 하나의 필수 엔진·UI 메뉴·결정 사항으로 변환하지 않는다.

## 5. AI 공동 작업 읽기 절차(효율과 정확성 양립)

- **빠른 파악:** 인덱스·해당 `SUMMARY` → 관련 의도·핵심 제약 확인.
- **설계/구현/철학 검증:** 해당 `FULL_DESIGN` 전문 → 연결된 이전 상세 설계/Issue의 승인 상태 → 실제 코드를 검증.
- **사용자 원문 확인:** 직접 기록된 발언만 정확히 인용. 원문 전체가 없으면 '요약 기준', '일부 원문 인용'이라고 명시하고 인용문을 만들어내지 않는다.
- **새 기록 작성:** 상세 전문 먼저 완성 → 1:1 요약 생성 → 인덱스 갱신 → GitHub 읽기 재확인. 요약 먼저 만들고 전문을 생략하는 습관 금지.
- **변경 시 동기화:** 상세 내용을 바꾸면 대응 요약과 인덱스를 같은 문서 PR에서 갱신; 서로 충돌하면 전문을 우선 읽되 사용자 최신 명시 결정이 최우선.
- **작업 중인 PR:** 미병합 브랜치에만 존재하는 파일은 `main`에 있다고 주장하지 않는다. PR #48/49/54의 실제 상태를 매번 확인.
- **과거 자료:** `docs/archive/00~28`은 통째로 재작성하지 않고 교차 참조만 보강; 훼손·삭제·이동 없이 원본 보존.

## 6. 초기 DOMINO 대응 관계

| ID | 상세 설계 정본(FULL_DESIGN) | 요약(SUMMARY) |
|---|---|---|
| 001 | `DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md` | `summaries/DOMINO_001_SUMMARY.md` |
| 002 | `DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md` | `summaries/DOMINO_002_SUMMARY.md` |
| 003 | `DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md` | `summaries/DOMINO_003_SUMMARY.md` |
| 004 | `DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md` | `summaries/DOMINO_004_SUMMARY.md` |
| 005 | `DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md` | `summaries/DOMINO_005_SUMMARY.md` |

## 7. 성공/실패 확인

- 각 요약에서 상세 설계로 직접 연결되고, 인덱스에서 두 종류 모두 명확히 구별돼야 함.
- 상세 문서에 수학/작동 원리/사용자 목적/대안/반론/결정 경계가 남아 있어야 함.
- 요약에 없는 내용이 상세 문서에서 삭제되거나 반대로 해석되지 않아야 함.
- 원문 대화가 GitHub에 없는데 있다고 주장하지 않아야 함.
- 사용자 원본·제품 코드·별도 Draft PR의 미승인 영역·main에는 변경 없이 문서 PR에서 확인할 것.
