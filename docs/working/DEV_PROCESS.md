# DEV PROCESS — 정밀 개발 절차 (정본)

Adopted: 2026-10-31 (사용자·ChatGPT 결정, CHANGE-20261031-001)
`AGENTS.md`는 원칙만, 이 문서는 실제 절차를 담는다.

## 0. 원칙 요약
- 모든 중요 기능은 **Milestone → Task → 검증 항목**으로 분해한다. 한 번에 하나의 Task만 진행.
- **"실행된다" ≠ 완료.** 실제 동작·UX를 눈과 테스트로 확인해야 완료.
- **어정쩡한 타협 금지.** 편의와 정밀도의 양립이 검증되지 않으면 한계를 문서화하고 사용자에게 보고한다. 테스트를 통과시키기 위해 요구사항을 약화하지 않는다.
- 외형 복제 금지. 전문 프로그램 조사는 **작동 원리·조작 방식**을 비교해 우리 목적에 맞게 재설계하기 위한 것.

## 0.5 작업 등급 — 절차를 매번 전부 수행하지 않는다 (2026-10-31 채택)
Task 시작 시 등급을 정하고 ROADMAP에 적는다. **확정된 설계는 재검토하지 않는다.** 새 연구는 이전에 없던 질문에만 한다.

| 등급 | 해당 | 수행 | 생략 |
|---|---|---|---|
| S 단순 | 확정 설계의 구현, 모델/내부 구조, 버그 수정, 리팩터링 | 기존 설계 재사용 → 구현 → 테스트 → (UI면 Visual Verify) → Integrate | 신규 연구·비교, Codex 리뷰 |
| U 새 UX | 새 화면/조작/상호작용, 사용자가 처음 만지는 흐름 | 관련 공식 자료 조사 → 대안 비교 → 구현 → 테스트 → Visual Verify | 이미 `docs/research`에 있는 주제 |
| A 중요 아키텍처 | 데이터 모델 의미·명령/Undo·분기·저장 형식·실시간 경로 | 심층 연구 → 설계 검토(사용자 승인 사항은 PROPOSED) → 작은 단위 구현 → 독립 검증(Codex) | 없음 |

공통으로 항상 수행: `npm run check`, 문서 갱신, 어정쩡한 타협 금지, Mock 표시, 완료 기준 §2.

## 1. 공식 절차 (8단계)

| 단계 | 할 일 | 산출물 | 생략 가능 조건 |
|---|---|---|---|
| 1 Research | 기존 조사(`docs/archive/05`~`28`, `docs/research/`)를 먼저 검색. 구현에 영향을 주는 **새 문제**만 공식 문서로 추가 조사 | `docs/research/R-<TaskID>-*.md` (사실/추론 분리, 출처) | 순수 기술 작업이고 기존 자료로 충분할 때 → "재사용: <문서 §>" 한 줄 기록 |
| 2 Compare | 후보 2~4개를 작동 원리·조작 비용·정밀도·우리 원칙 적합성으로 비교 | 같은 연구 문서의 비교표 + 채택/기각 이유 | 대안이 실질적으로 없을 때 (이유 기록) |
| 3 Design | 데이터 모델·명령 흐름·UI 상호작용·완료 조건을 정의. 임시 선택은 `ASSUMPTION` 표시 | ROADMAP의 Task 항목 갱신(완료 조건/검증 항목) | 불가 |
| 4 Implement | 최소 변경. 작품 모델(React 비의존)과 UI 상태 분리 | 코드 | 불가 |
| 5 Test | 단위(Vitest) + 상호작용(Testing Library) + 브라우저 E2E(Playwright). 음성 테스트(실패해야 하는 경우)도 포함 | 테스트 코드, 실행 로그 | 불가 |
| 6 Visual Verify | Playwright 스크린샷을 **직접 열어서** 확인(깨진 글자, 겹침, 빈 화면, 잘림, Mock 표시) | `app/test-results/*.png` (커밋 안 함), 확인 결과를 CURRENT_STATE에 기록 | UI 변화가 없는 Task |
| 7 Review | 체크리스트 자가 리뷰 + 철학 정합성 표(`AGENTS.md` PHILOSOPHY-OPS-01). 고위험 변경만 Codex 독립 리뷰(§5) | 리뷰 결과 요약 | 저위험 Task는 자가 리뷰만 |
| 8 Integrate | `npm run check` 통과, `STATUS_REGISTRY.md`(상태)·`TASKS.md`(남은 일)·`CURRENT_STATE.md`(짧은 이야기) 갱신 — `README.md` 문서 지도, 작은 커밋 | Git 커밋 | 불가 |

## 2. Task 완료 기준 (Definition of Done)
모두 충족해야 `DONE`. 하나라도 빠지면 `PARTIAL`로 표시하고 빠진 항목을 적는다.
1. ROADMAP의 해당 Task 완료 조건을 **모두** 실제로 확인했다.
2. `cd app && npm run check` 성공 (typecheck → lint → unit → build → E2E).
3. 새 동작마다 최소 1개의 자동 테스트. 버그 수정은 재현 테스트 먼저.
4. UI 변경은 스크린샷을 직접 확인했다.
5. Mock/임시 기능은 화면과 문서 모두에 Mock으로 표시된다.
6. 문서 갱신: STATUS_REGISTRY(상태·시험 등급), TASKS(남은 일), CURRENT_STATE(실제 동작/가짜/버그/다음 작업을 짧게). ROADMAP_UI는 11-03 기록(동결).
7. 승인되지 않은 UX·철학 결정을 확정하지 않았다(필요 시 `ASSUMPTION` 또는 DECISION_REQUESTS).

## 3. 품질 체크리스트 (자가 리뷰)
- [ ] 작품 상태 변경이 모두 단일 경로(명령/command 계층)를 거치는가? (Undo·AI·분기의 전제, T03 이후 적용)
- [ ] Result/Structure가 같은 작품 상태를 보는가? 별도 사본이 생기지 않았는가?
- [ ] 노드·결과 요소 ID가 안정적인가(렌더 순서·인덱스에 의존하지 않음)?
- [ ] 정밀 조작 경로(수치 입력, 키보드)가 편의 조작과 함께 존재하는가?
- [ ] 원본 보호: 파괴적 변경에 Undo 또는 분기가 있는가?
- [ ] 오류가 조용히 삼켜지지 않는가? 콘솔 오류 0 (E2E에서 검사)
- [ ] 키보드 포커스·aria 라벨이 핵심 조작에 있는가?
- [ ] 한글 렌더링, 1440×900 및 좁은 폭(1280)에서 레이아웃 확인
- [ ] 미구현을 완료로 표현한 문구가 없는가?

## 4. 연구 재사용 방법
- 검색 순서: `docs/research/INDEX.md` → `docs/archive/05_공식매뉴얼_비교조사_레지스터.md`(제품별 공식 링크·UX 선례) → 주제별 archive(07 파라미터 조작, 10 부분 채택, 16 Smart Connection, 17 모듈레이션, 25·26 포착/추출 경계 등). `grep -rn "<키워드>" docs/archive docs/research`.
- 새 연구 문서는 `docs/research/R-<TaskID>-<주제>.md` 하나로, 다음 형식을 지킨다:
  - `[FACT]` 공식 문서에서 직접 확인한 내용 + URL + 확인일
  - `[INFERENCE]` 우리의 해석·추론 (검증 방법 명시)
  - `[UNVERIFIED]` 기억/2차 자료에 기반, 공식 확인 안 됨
  - 비교표, **채택/기각 이유**, 남은 위험
- 연구가 끝나면 `docs/research/INDEX.md`에 한 줄 추가. archive 원문은 수정하지 않는다.
- 같은 질문을 다시 조사하지 않는다. 기존 결론의 전제가 바뀌었을 때만 재조사(이유 기록).

## 5. Claude Skill · Subagent · Codex 사용 규칙
기본은 **Claude 단독 직접 작업**. 아래 조건에서만 추가 도구를 쓴다.

| 도구 | 사용 조건 | 사용 금지 |
|---|---|---|
| Explore/검색 subagent | archive 전체를 가로지르는 키워드 탐색이 여러 문서에 걸칠 때 | 위치를 이미 아는 파일 읽기 |
| general-purpose/Plan subagent | 서로 독립적인 대규모 조사 2개 이상을 병렬로 해야 할 때 | 일상 구현, 단일 질문 |
| Skill (`/code-review`, `/simplify` 등) | Milestone 종료 시 또는 300줄 이상 diff | 매 Task 자동 실행 |
| Codex 독립 리뷰 (`prompts/CODEX_INDEPENDENT_REVIEW.md`) | 데이터 모델·명령/Undo·분기·저장 형식 변경, 대규모 리팩터링, 원인 불명 버그 | 스타일·문구·작은 UI 수정 |
| Orchestrator MCP | Codex 리뷰를 Claude 세션 안에서 호출해야 할 때만 | 상시 자동 호출 |

리뷰를 맡길 때: 현재 diff + 관련 명세 + 구체적 검증 질문만 보낸다. 근거 없는 제안은 채택하지 않는다.

## 6. 결정 권한 구분

| 사용자 승인 필요 (DECISION_REQUESTS에 PROPOSED로 기록) | Claude 자율 진행 (결과만 보고) |
|---|---|
| 창작 철학·워크플로 강제 여부 | 라이브러리·빌드·테스트 도구 선택(비교 근거 기록) |
| 화면 구성의 기본 원칙(View/패널의 의미·기본 동작) | 파일/폴더 구조, 코드 리팩터링(동작 불변) |
| 작품 데이터 모델의 의미(노드/파라미터/선택/분기 개념) | 데이터 모델의 내부 표현(의미 불변), 타입 정의 |
| 추출 경계·Extraction Cut Inspector 상세 UX | 접근성·성능·버그 수정 |
| 실제 엔진/AI 모델 도입, 외부 서비스·비용 발생 | Mock 데이터·Mock 시나리오 세부 값 |
| GitHub push·원격 연결, 공개 범위 | 로컬 커밋(사용자 Git 신원 설정 후) |
| 기존 승인 결정과 충돌하는 변경 | `ASSUMPTION`으로 표시한 임시 UI 배치(다음 리뷰에서 확인) |

애매하면: 구현은 되돌릴 수 있게 `ASSUMPTION`으로 진행하고 보고 시 질문으로 올린다. 비가역적이거나 외부에 영향을 주는 것은 먼저 묻는다.

## 7. 실행 환경 메모 (WSL2)
- 앱 위치: `app/`. 명령: `npm run dev`(http://localhost:5173), `npm run check`.
- 새 WSL에서 E2E가 `libnspr4.so` 오류로 실패하면: `sudo apt-get update && sudo apt-get install -y libnspr4 libnss3 libasound2t64` (`playwright install-deps`는 불필요한 패키지까지 설치).
- 한글 폰트가 없으면 스크린샷의 한글이 깨짐(테스트는 통과함). 사용자 레벨 Nanum 설치 또는 앱 font-family의 `Malgun Gothic` 등에 의존.
