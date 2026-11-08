# 최신 결정 요약 (옛 연구 가설과 구별)

## 2026-11-08 외부 작품 원리 분석·창작 능력 획득 — USER_APPROVED-DIRECTION / NOT IMPLEMENTED

- **요구:** 사용자가 가져온 실제 Max/TouchDesigner/Blender 프로젝트를 AI가 구조·실행·원인 수준으로 분석하고, 검증 가능한 원리·알고리즘·제작 방법을 Knowledge/Fragment/Skill/Capability로 축적하여 새로운 작품 생성·변형·기술 재발명에 사용한다. 단순 MCP 원격조작·스킬 매크로에 한정하지 않는다.
- **구현 경계:** 외부 프로젝트에서 실제 확인 가능한 정보와 추정/재구성을 구분하고, 격리 개입 실험·원본 보호·직접 편집·사용자 승인·버전/라이선스 검증을 유지한다. 범용 자동 원리 추론/모델 파인튜닝/새 AI 엔진을 이미 구현·승인한 것으로 보지 않는다.
- **문서:** [마스터플랜 D2-EPL](PLAN_20261103.md), [상세 설계·검증 기준](EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md). 기존 DL-065·DOMINO-002/003·Skill Studio·UCR·CAP/TRAJ와 연결.

## 2026-11-03 최신 — Claude 공동 설계 결정 (Issue #40, USER_APPROVED · NOT IMPLEMENTED)
- 정본: GitHub Issue #40, 사본 `DESIGN_CLAUDE_20261103.md`. 이 항목이 아래 옛 서술보다 우선한다.
- **작업 방식**: 사용자는 "원하는 것"만 말하고 구현 방식은 Claude·Codex가 결정·기록. 사용자에게는 쉬운 말. 사용자 확인은 창작 가능성 증감·철학 충돌·되돌리기 비싼 결정·안전·main 병합에만.
- **개발 철학 기준선**: 2026-11-02 사용자 철학 문서(Issue #40 1절 요지)를 최상위 판단 기준으로 한다.
- **확정 결정**: CUT-01(+정밀화, D⊇C 정정), TRAJ-01(+라벨 확장), TRAJ-02(+희소 강등), 계산형 Replay Contract, 경계 궤적, 앙상블 재생, 소급 Pin·gap, 기록 예산 우선순위, pull 병합, FRAG-01, UX-SIMPLE-01, MAP-01/02, LOOP-01, TYPE-01, STATE-01, AI-MOD-01, BRANCH-01, BIND-01, CUT-02, CAP-01, 지나간 순간 편집=그 순간에서 분기.
- **사용자 최신 요구로 갱신되는 옛 항목**: (1) #38 "라이브러리 개념 미도입" → 라이브러리 도입(잡은 덩어리와 조각을 같은 곳에). (2) "모든 AI 변경은 미리보기 후 승인" → 작은 변경은 바로, 큰(구조) 변경은 승인, 급진 실험 중엔 바로, 상황별 설정(Undo·기록은 항상). (3) 시작 화면 → AI 추천 또는 구조부터 랜덤 생성. (4) 외부 프로그램 → DL-065 clean-room 재구현 유지, 디컴파일 금지, 배포 예정이므로 Blender(GPL) 코드 미사용.
- 사용자 요구 인터뷰 22라운드: `USER_REQUIREMENTS_INTERVIEW.md`. 계획: `PLAN_20261103.md`. 최신 코드 대조: `GAP_UI28_20261103.md`.


## 승인/최상위 요구
- 2026-11-01 최신 지시: 독립 EXE를 중간 단계로 두고 실제 AI·Max·TouchDesigner·Blender 연결을 계속 구현한다(Issue #30). 초기 UI의 mock-only 범위는 해당 연결에 한해 갱신. 설치/과금/토큰복사/권한/상시서비스/main 병합 제한 유지. 기존 로컬 모델과 전용 시험 어댑터 사용은 첫 구현의 ASSUMPTION이며 최종 AI 모델/전체 엔진 채택 승인으로 기록하지 않는다.
- 창작 철학: 인간의 발견·선택·직접 조작, AI가 새로운 알고리즘·조작기를 만들 수 있음; 급진 실험과 의도 중심 발전 별도 흐름.
- 개발 품질 철학: '어정쩡한 타협 금지', 쉬움·정확성 양립이 검증 불가능하면 한계를 드러내고 인간의 의도/정밀함을 보존.
- 기술 방향: AI-native 독립 다매체 창작 프로그램. Max/TD/Blender 식 깊은 원본 구조 편집, 공통 작품 시스템.
- UI: Result View 기본 ↔ Structure View(Tab/동시 보기/분리), 패널 도킹·Follow/Pinned, 결과 선택→국소 생성 구조, 개별 파라미터 직접/정밀 조작.
- AI 전역 패널 + 문맥 호출, 기본 UI 스키마 + 새로운 UI 제작, UI 미리보기/원본 보존, 실험 분기/부분 채택.
- Smart Connection C+D+E, 파라미터 계층형+내부 계산 그래프(C+D), Fast/Slow Path, 공통 시간축·지연 보정, 비용·지연 인식 최적화 **방향 승인**. 구체 엔진 구현은 별도 검증.
- 포착→원본 생성 구조 추적→자유 해체/재조합. Result View와 Structure View 연동 추출 경계 D안 **사용자 승인**(근거: 2026-10-31 확정 항목 참조). Extraction Cut Inspector 상세 UI와 '의도 기반 검증형 추출' 세부 설계는 **미확정**.
- Laya는 **선호하는 로컬 AI 후보**일 뿐 실제 채택·설치는 미승인. LLM+특화 AI 적극 활용, 다만 여러 AI가 실질적 이득 없으면 단일/직접 경로 선택. RAVE 등의 생성 악기는 운영 계층과 별도 선택 모듈.
- **UI 프로토타입 즉시 착수 승인**, 실제 엔진은 아직 범위 아님.

## 2026-10-31 확정 (CHANGE-20261031-001, USER_APPROVED)
근거: 2026-10-31 사용자 메시지 — "아래 사항은 이미 사용자와 ChatGPT가 결정한 내용이므로 추가 승인 없이 반영해라." archive 원문은 수정하지 않으며, archive의 보류 기록(UX-BOUNDARY-01 'D안 일시 보류·미승인', DL-073, CREATIVE-01의 '프로토타입 착수 승인으로 해석 금지', 00/02의 '승인 전 코딩 금지')은 **당시의 역사적 상태**이고 이 항목이 갱신한다.
1. **추출 경계 D안 APPROVED**: Result View↔Structure View 연동, 사용자가 실제 생성 구조와 추출 경계를 직접 조절하는 방향. 단 Extraction Cut Inspector 상세 인터페이스·의도 기반 검증형 추출 세부는 **미확정**. UI-001은 결과 선택→관련 구조 강조까지, 복잡한 추출은 후속 Milestone(UI-002).
2. **UI 프로토타입 개발 착수 APPROVED** (v0 UI 범위. 실제 DSP/GPU 엔진·AI 모델 연동은 범위 밖).
3. **Laya**: 선호 로컬 AI 후보. 채택·설치 **미승인**.
4. **개발 절차 APPROVED**: Research → Compare → Design → Implement → Test → Visual Verify → Review → Integrate, Milestone → Task → 검증 항목 분해. 상세 `DEV_PROCESS.md`, 로드맵 `ROADMAP_UI.md`.

## 2026-11-01 확정 — T03 모델 의미
- MODEL-20261031-001의 기존 5개는 2026-11-01 USER_APPROVED로 전환했다. 작품/배치/작업공간 분리, 편집 가능한 v0 미지원 순환, 검증 가능한 상태/시간 경계(v0 Delay), single 입력 명시 교체, multi 입력 명시 결합 정책. 단일 호환 입력 pass-through 및 v0 control 합/event 시간순 merge의 Mock 범위 포함. 승인 원문과 상세는 DECISION_REQUESTS 및 Issue #1 댓글6554921115. T03-1 착수 승인, T03 전체 구현 완료나 새 설치/병합 승인은 아님.

## 보류/미확정
- UCR 전체 스레드/프로세스 구조 및 스택과 성능 SLA, 통합 모델별 실제 배치/벤치마크, 실제 원본 Max/TD 프로젝트 호환, 세부 Extraction UX, 고급 이식·융합 UI, 노드/조각의 최종 데이터 형식.
- 일부 '다음에 D안 확정할까?' 질문에 사용자가 응답하지 않은 것은 **승인한 것으로 간주하지 않는다**.
- 사용자 직접 철학과 최근 UX 정정이 옛 가설/제안보다 우선한다.

## 문서 충돌 시
1) 최신 사용자 명시적 의사 2) `AGENTS.md` + 이 파일 3) `CURRENT_STATE.md` + `UX_V0_SPEC.md` 4) 원본 결정 로그의 승인 결정 5) 옛 제안/연구.

## 승인 여부 표시
APPROVED / PROPOSED / DEFERRED / REJECTED / IMPLEMENTED / TESTED 를 혼동 금지. 구현/테스트는 승인만으로 성립하지 않는다.
