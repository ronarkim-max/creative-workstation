# R-UI001-T01 — UI 기술 스택 선택 (2026-10-31)

범위: UI-001-T01. 결정 권한: Claude 자율(DEV_PROCESS §6 — 기술 도구 선택). 실제 엔진/AI와 무관.
표기: `[FACT]` 공식 문서·실측 / `[INFERENCE]` 우리 추론 / `[UNVERIFIED]` 공식 확인 안 함.

## 1. 요구 (UX_V0_SPEC에서)
- Desktop-first 브라우저 UI, 빠른 반복.
- Structure View: 자유 배치 노드, 연결, 그룹, zoom/pan → 노드 에디터 라이브러리 필요.
- 노드 안/옆에 임의 UI(파라미터 컨트롤, AI 생성 UI 미리보기 — DL-043) 배치 가능해야 함.
- **React 컴포넌트 상태와 작품 모델 분리**(UX_V0_SPEC 구현 원칙) → 라이브러리가 외부 상태를 진실 원천으로 받아들일 수 있어야 함.
- 테스트: 단위·상호작용·실제 브라우저 E2E·스크린샷.

## 2. 확인한 사실
- `[FACT]` React Flow(`@xyflow/react`): MIT 라이선스. 설치 `npm install @xyflow/react`, `@xyflow/react/dist/style.css` import 필수, `<ReactFlow />` 부모에 명시적 크기 필요. nodes/edges를 React state로 두고 `applyNodeChanges`/`applyEdgeChanges`/`addEdge`로 갱신하는 controlled 방식 지원. 커스텀 노드·핸들·엣지·subflow 문서 존재. — https://reactflow.dev/learn (2026-10-31 확인)
- `[FACT]` Rete.js v2: MIT. React/Vue/Angular/Svelte/Lit 렌더 플러그인, **dataflow·control flow 처리 엔진 내장**. — https://retejs.org/docs (2026-10-31 확인)
- `[FACT]` Vite: Node 20.19+ 또는 22.12+ 필요, `npm create vite@latest <dir> -- --template react-ts`. — https://vite.dev/guide/ (2026-10-31 확인)
- `[FACT 실측]` 2026-10-31 npm 최신: vite 8.3.5, react 19.3.1, @xyflow/react 12.12.0, typescript 7.0.2, vitest 5.0.5, @playwright/test 1.64.1, rete 2.0.6, litegraph.js 0.7.18, @xyflow/svelte 1.7.0. 공식 create-vite 9.3.3 react-ts 템플릿은 TypeScript ~7.0.2 + oxlint를 기본 사용.
- `[FACT 실측]` 이 환경(WSL2 Ubuntu 26.04, Node 22.22.1)에서 typecheck·lint·unit·build·E2E 모두 통과. TS 7 `tsc -b`가 타입 오류를 실제로 검출함(음성 테스트).
- `[UNVERIFIED]` LiteGraph.js: Canvas 2D 기반 노드 그래프(ComfyUI 등에서 사용된 것으로 알려짐). 이번에 공식 문서로 재확인하지 않음.

## 3. 비교 (노드 에디터)

| 후보 | 장점 | 우리 원칙과의 충돌/위험 | 판정 |
|---|---|---|---|
| **@xyflow/react** | 노드가 DOM/React 컴포넌트 → 임의 컨트롤·AI 생성 UI 삽입 쉬움 `[INFERENCE]`; controlled 모드로 외부 모델을 진실 원천으로 둘 수 있음 `[FACT]`; MIT | DOM 기반이라 수천 노드에서 성능 저하 가능 `[UNVERIFIED]` → 대규모 그래프 시점에 측정 필요 | **채택** |
| Rete.js v2 | 프레임워크 중립, 처리 엔진 내장 | 내장 엔진이 우리 작품 모델/명령 계층과 **진실 원천을 이중화**할 위험 `[INFERENCE]`. 엔진은 v0 범위 밖 | 기각(현 단계) |
| LiteGraph.js | Canvas 렌더로 대규모 그래프 유리 `[UNVERIFIED]` | 노드 내부 임의 UI·접근성(aria, 키보드)이 DOM보다 어려움 `[INFERENCE]` | 기각(현 단계), 성능 문제 발생 시 재검토 |
| 직접 구현(SVG/Canvas) | 완전 통제 | v0 속도 목표와 충돌, 연결/줌/선택의 기본기 재구현 비용 | 기각 |
| Svelte Flow | 같은 xyflow 계열 | React 생태계(Testing Library 등)와 팀 지침의 React 가설에서 이탈할 이유 없음 | 기각 |

## 4. 나머지 도구
- 빌드: Vite(공식 React 템플릿 그대로). 대안(Next.js 등)은 SSR/라우팅이 불필요해 기각 `[INFERENCE]`.
- 타입: 템플릿의 TS 7 유지, `strict` + `noUncheckedIndexedAccess` 명시. 위험: TS 7 미지원 도구(예: typescript-eslint 계열)가 생길 수 있음 → lint는 템플릿의 oxlint 사용으로 회피.
- 단위: Vitest(Vite 설정 공유) + Testing Library + jsdom. jsdom은 레이아웃이 없으므로 **렌더/크기 검증은 E2E에서만**.
- E2E: Playwright Chromium(1440×900), 콘솔 오류 0 검사, 스크린샷.

## 5. 검증 중 발견한 사실 (재발 방지)
- `fitView` 기본 maxZoom(2) 때문에 노드가 적으면 과확대되고 Zoom In이 비활성화됨 → `fitViewOptions={{ maxZoom: 1 }}`.
- 자동 테스트는 통과했지만 스크린샷에서 **한글이 tofu로 깨짐**(WSL에 한글 폰트 없음). 테스트만으로는 못 잡는 결함 → Visual Verify 단계가 필수임을 확인. 앱 font-family에 `Malgun Gothic` 등 명시.

## 6. 남은 위험
- React Flow의 대규모 그래프 성능: UI-001에서는 노드 수 소수라 영향 없음. Milestone 이후 측정 Task 필요.
- React Flow 내부 상태와 ProjectState 동기화 방식은 T04에서 설계(controlled 모드 사용 예정).
