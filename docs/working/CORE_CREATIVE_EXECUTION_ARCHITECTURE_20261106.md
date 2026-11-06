# 열린 창작 실행 체계 — 없는 능력을 만들고, 결과에서 원리를 조작하며, 매체의 생성 관계를 연결하기

> **유형:** ACTIVE-CORE-DEEPENING / FULL_DESIGN 잠정 제안. [별도 요약](summaries/CORE_CREATIVE_EXECUTION_ARCHITECTURE_SUMMARY_20261106.md). 이전 DOMINO 기능을 새로 여러 개 추가하는 문서가 아니다.
> **철학:** [PROJECT_VISION](PROJECT_VISION.md), [DOMINO 핵심 축소 결정](DOMINO_CORE_PRUNING_DECISION_20261106.md). 창작 자유는 프리셋/모드 수가 아니라 **사용자가 아직 정의되지 않은 창작 방식을 발명할 수 있는 실행 능력**에서 나온다. AI는 기술적 난점을 자율 해결, 기본 Result View는 단순, 실제 노드/코드/신호/상태는 선택적으로 열림.
> **사용자 최신 요청의 의미:** “실질적으로 우리 프로그램에서 필요한 기능을 구상하자. 내가 하고싶은게 뭔지 알잖아 그걸 할려면. 거기다가 더 발전시켜서 더 자유롭게 원하는 창작을 장벽 없이 할려면 뭘 더 구상해야할까. 단순히 추가가 아니라 방식의 혁신을 추구해봐”
> **상태:** 설계 제안/실제 실행 미검증. 2026-11-03 CURRENT_STATE의 근거상 UI/연결 골격은 존재하나 창작 핵심 루프(잡기→뜯기→꽂기→재창작)·실제 미디어 엔진은 미완성. 이후 변경 여부는 코드를 직접 다시 확인해야 함.

## 1. 존재 이유와 하나의 경험

사용자가 “바람의 무질서가 발진기 집단의 **결합 법칙**을 바꾸고, 내가 화면에서 입자들을 끌어당기면 그 법칙 자체가 변하게 해”라고 요청. 프로그램은 Wind→Pitch 같은 기존 파라미터 연결을 답으로 강제하지 않고 (1) 연결·상태·시간의 실제 의미 파악, (2) 필요한 알고리즘 생성/재사용, (3) 실행/안전/지연 검증, (4) 즉시 결과 직접 조작과 구조 편집, (5) 새 원리의 다른 매체 재사용까지 수행해야 함.

**핵심 차별화 가설:** Max/TD/Blender가 이미 제공하는 노드 편집/스크립트/절차적 시스템을 부정하지 않는다. '노드 자동 연결'만으로는 독창성이 증명되지 않는다. 차별화는 **새 창작 행동의 정의→없던 연산의 연구/발명→실제 실행→결과에서 원리로 왕복 편집→어떤 매체로든 이식/재도구화**가 하나의 지속적이고 사용자가 통제하는 과정이 되는 데 있다.

## 2. 필요한 세 가지 메커니즘(독립 모드/엔진 세 개가 아니다)

### A — 없는 계산 능력을 만들어 실제 작업에 편입: capability synthesis

1. **작품과 기술 환경 탐색:** 요청의 실제 입·출력/선택/타입·단위·장치/시간·권한/실시간 조건 파악. 기존 Skill/연산 그래프/외부 전문 엔진에 대응 가능한지 조사.
2. **충분한 기존 방법 우선:** 표준 DSP, 노드, 도메인 모델·공식 기술을 조합/변형해 해결 가능하면 재사용. 새 기능을 발명하기 위한 발명은 피함.
3. **실제 부족한 능력만 구현:** 없으면 적절한 도메인용 작은 코드/그래프/알고리즘을 생성. 입력/출력·state·rate·effect contract·editable source·dependencies·기술 근거를 저장.
4. **격리 검증:** 정적 타입·단위·신호/상태·자원/실시간 안전·실제 작은 입력/출력·결과 재생/코드 정합성 검증. 실행 불가하면 이유와 원본 유지. AI 설명만으로 '검증' 통과 불가.
5. **편집 가능한 실행 결과:** 실행 graph/코드/미리보기·측정 정보와 함께 작품에 연결. AI가 스스로 도구를 만들더라도 사용자가 내부를 전부 바꿀 수 있음.
6. **반복 사용되면 재사용:** 여러 작업에서 검증된 사용자 작업이 반복되는 경우 별도 사용자 도구/Skill로 저장. 무단으로 사용자 취향 또는 전역 설정 확정 금지.

**정확한 기술 제약:** 실시간 audio callback에서 LLM/동적 컴파일/무제한 할당 금지. RT-01 Fast Path/Shadow Runtime/TIME-01 활용. 전문 프로그램의 코드 생성·조합이 각 매체에서 가능한지, 외부 라이선스/실행 위험은 실측 검증.

### B — '결과'가 '원리'를 바꿀 수 있는 조작 표면: bidirectional result–structure editing

기존의 Result View↔Structure View를 표시 기능에 그치지 않고 **양방향 변화의 계약**으로 강화.

1. 사용자가 특정 입자/소리 구간/동작 또는 물체를 직접 선택·변형.
2. 시스템은 **현재 상태에 일회성 힘/수정**인지 **앞으로의 생성 규칙 변경**인지 가능한 연산을 문맥상 구별. 의미가 실제로 갈릴 때만 짧게 후보 제시.
3. 내부 접근 가능한 작품 그래프·Trace의 실제 기여 관계를 추적. 원인이 여러 개면 변경 가능한 후보·국소 영향·검증 부족을 명시. 출력만 보고 원본 알고리즘을 유일하게 역산할 수 없다는 사실 인정.
4. 요청에 맞는 graph patch/operation을 제한된 영향 영역에서 preview, 원본/Undo 유지. 사용자가 유지할 조건(예: 큰 흐름은 보존, 내부 사건만 바꾸기)을 **작업별 constraint**로 표현하되 미적 점수로 일반화하지 않음.
5. 변경된 실제 그래프를 Result에 다시 반영하고 사용자가 원하면 정확한 수식·입력/출력/상태·해석 근거 편집.
6. 입력 제스처→생성 규칙 연산의 대응 자체를 사용자 정의 도구로 저장 가능(기존 Skill Studio).

**예:** 원래 파티클 위치만 끌어당기는 조작과, 개체 사이의 attraction/coupling 법칙을 바꾸는 조작은 다른 것. AI는 첫 요청을 둘째로 가짜 승격하지 않음.

### C — 고정된 매체 쌍을 넘어선 실제 생성 관계의 결합: media-agnostic relational coupling

오디오·영상·3D·빛·센서의 표현과 실행율은 실제로 다르므로 억지로 한 데이터형으로 만들지 않음. 대신 기존 **typed artwork graph**에서 '누가 누구에게 어떤 조건에서 어떻게 영향을 주나'를 실행·편집 가능한 관계로 표현.

- signal/event/field/agent state/operation/relationship이 각 도메인에 실제로 존재하는지 확인하고 typed Bridge로 연결.
- 단순 수치 mapping, 특징 추출, 실제 coupling/feedback rule, algorithm/graph rewrite는 서로 다른 기술적 결과. 시스템이 사용자 의도를 몰래 쉬운 output mix로 바꾸지 않음.
- domain clock/sampling/state/latency, 부동소수/단위, GPU/CPU/RT·외부 device permission을 기존 TIME-01/LAT-01/PERF-01 정책에서 검증.
- 한 방향 고정(소리→영상) 아님; 실제로 성립하는 경우 양방향/상호작용 구조와 사용자 정의 새 연산을 허용.
- 기존 Branch/Closure/Fragment/Skill을 통해 다른 작품으로 가져가되 원본 실제 구조/근거와 추정 후보를 구별.

**예:** 입자 간 국소적 연결·억제/증폭이 다중 오디오 발진기의 피드백 연결 구조를 바꾸고, 새 음향 사건이 다시 입자 생존·관계 규칙을 변화시킨다. '빛의 색을 cutoff로 map'한 것으로 축소하지 않는다.

## 3. 복잡도를 늘리지 않는 운영/UI 원칙

- 기본 동작은 **작품을 보고 → 잡거나 지시하고 → 실제 새 결과를 보고 → 필요할 때만 구조를 연다.**
- Result/Structure/Inspector/AI/Branch/Skill 기존 체계를 사용. 신규 고정 모드/탭·전용 ontology·가능성 지도/정체성 엔진/엄청난 노브 카탈로그 없음.
- 인풋은 언어/움직임/그림/센서/음악·결과 포착 등 사용자 선택. '사용자에게 4단계 마법사 입력' 강요 안 함.
- 사용자 창작 행동에서 필요성이 나타나면 **일회용 작은 조작 인터페이스**(예: 힘을 문지르는 2D 제스처, 연결의 밀도/방향 편집)를 생성할 수 있음. 새 특이한 컨트롤을 기본 도구 목록에 무단 추가하지 않음. 본질적 데이터 계약은 기존 그래프/Skill에 둠.
- 급진적·무목적 실험과 의도·보존 조건이 있는 창작은 모두 가능. AI가 미학적으로 가장 예쁜 후보만 남기지 않음.
- 기술적 불가/권한/물리적 위험은 정직하게 설명하고 최소한의 질문만.
- AI의 실제 자율성은 탐색·계획·코드·테스트·검증/고장 복구를 스스로 진행하는 것; 미학적 가치/본래 의도 변경 권한까지 가져가는 게 아님.

## 4. 기술 실행 계약 — 기존 작품 그래프에 더할 최소 책임

필요한 '새 엔진' 목록이 아니라 기존 graph와 tooling에 명시적으로 보강할 수 있는 field/역할:
- `Ability`: supported existing operation / newly generated operation + source/typed input/output/state/time/effect/budget/permissions/verification metadata.
- `CreativeEdit`: user-selected target (ID/revision/window), operation intent (one-time state vs generating rule), preservation constraints, read/write scope, candidate patch, evidence, preview, actual result/Undo.
- `DomainBridge`: source/target value vs field/event/state/relationship contract, units/time/rate mapping, state migration, feedback/latency/safety.
- `Experiment`: original revision, candidate, tests/observed media, branch/lineage, verified vs conjecture. 기존 Branch/Trace를 사용.
  
**이 이름을 새 중앙 프레임워크/객체 계층을 만들라는 지시로 오인 금지.** 기존 typed artwork graph·Skill/Fragment/Closure·time/branch/permission에 필요한 최소 필드를 재사용. 다음 구현에서 실제 코드 스키마/엔진 경계를 검토한 후만 책임 분리.

## 5. 현재 구현 상태와 현실적 우선순위

2026-11-03 저장된 `docs/working/CURRENT_STATE.md`는 UI(결과/구조/편집/Undo/A/B/외부 프로그램 연결)가 있으나 **핵심 창작 루프와 실제 오디오/미디어 엔진이 완성되지 않음**을 명시한다. 최신 코드 상태는 별도 검증 필요.

**우선 1: 실제 한 바퀴를 먼저 연결.** 기록된 바람/노이즈→입자 시스템(실제 상태·결합)→실제 오디오 DSP/발진기 네트워크(듣고 측정 가능)→사용자가 입자 일부를 잡아 변화 유도→Graph/Undo/Branch 반영. 단순 fake UI나 오디오 mock을 통과로 처리하지 않음.

**우선 2: 실제 결과 조작과 graph patch 왕복.** 같은 작업에서 한 번의 위치 변경과 한 번의 생성 규칙 변경을 각각 수행해, 어디가 바뀌었는지 코드·그래프·결과/원본 보존으로 확인.

**우선 3: 없는 간단한 DSP 규칙을 추가.** 기존 graph에 없는 발진기 간 결합 규칙 하나를 AI가 Faust 같은 전문 기법을 활용해 만들고 offline/Shadow에서 컴파일·실험 후 실제 DSP로 실행. 처음엔 하나의 도메인에서 검증한 후 확장.

**우선 4: 사용자 시연을 작은 수정 가능한 개인 도구로 재사용.** 이전 결과에서 동일 관계 변형을 다른 목표에 다시 적용하고 타입/상태가 맞지 않으면 실패를 표시.

**Acceptance tests:**
1. 결과·오디오가 실제로 작동하고 그래프/코드의 변경 내용과 일치하는지.
2. 사용자 단순 조작과 깊은 구조 편집이 같은 실제 작품을 수정하는지.
3. 기존 Max+TouchDesigner+AI 등 전문 작업과 동일한 과제를 실행해, 사전 설정·코드 재작성·매체 간 수동 변환·설계 의도 손실이 줄거나 전혀 새로운 창작 행위가 열리는지.
4. AI가 새 코드를 만들어도 미준비/무효/블랙박스 추정/임시 출력 크로스페이드가 원본 연산 실제 실행으로 둔갑하지 않는지.
5. 코드/드라이버/라이선스·RT/CPU/GPU/latency/latency measurement/외부 장치 권한·사용자 원본/Undo 실측.

## 6. 공식 기술 선례 및 채택하지 않은 결정

- Max scripting: https://docs.cycling74.com/userguide/scripting_overview/ — 이미 patcher 동적 생성/수정 가능.
- TouchDesigner Python COMP: https://docs.derivative.ca/COMP_Class — `create()`로 OP 생성 가능. 단순 auto-graph는 혁신이 아님.
- Houdini VEX: https://www.sidefx.com/docs/houdini/vex/sopnodes.html — 기존 SOP/particle에 새 계산 작성 가능.
- Faust libfaust embedded compiler: https://faustdoc.grame.fr/manual/embedding/ — 오디오 DSP 구조의 컴파일/실행을 위한 실제 기술 후보(성능·호환·라이선스/본 제품 채택 미확정).

**이번에 제안한 'AI가 필요한 능력을 생성한다'는 것은 코드 생성만으로 달성되지 않음.** 반드시 실제 코드의 유효성·실시간 처리·그래프 연결·편집 가능한 원리·사용자의 예술적 의도·결과의 증거가 함께 있어야 함.

## 7. 보류/폐기할 것

- DOMINO-006 독립 가능성 지도, 008 별도 시간 시스템, 010 Identity Lens/현상 철학 분류, 011 contrast 전용 엔진.
- 별도 'AI 아이디어 생성 기능' 'AI 창작 방식 발명 모드' 'AI 툴 만드는 모드' 추가.
- 모든 창작을 하나의 고정 템플릿/장르/노드 목록으로 강제.
- 첫 단계부터 임의 외부 프로젝트/모든 DSP/모든 미디어를 자동 연동한다는 검증 없는 약속.
- 기능 수 증가가 자유의 증명이라는 생각.

## 8. 앞으로 더 구체적으로 설계할 실제 기술 질문

1. 사용자 '규칙을 바꿔' 요청을 현재 상태 수정과 **지속적인 생성 법칙 수정**으로 어떻게 정확하게 매핑할까? 조작·원인 불확실성이 큰 경우의 최소 확인?
2. 새 알고리즘을 쓰기 전에 graph/environment가 **현재 할 수 있는 것과 불가능한 것**을 어떻게 신뢰 가능하게 조사할까?
3. 알고리즘 후보를 실제로 테스트할 때 보존해야 할 속성(관계/시간/에너지/파형/사용자 감각)을 어떻게 표현하며 미학적 점수 강요는 피할까?
4. 센서 field→particle interaction→audio coupling의 타입/스케줄/상태/실시간 계약을 최소 graph primitive로 어디까지 표현할 수 있을까? 어떤 도메인 전용 실행기를 남겨야 하나?
5. 사용자가 작업하다 만든 **자기만의 조작 행동**을 UI 설정 수십 개 추가 없이 어떻게 재사용 가능한 Skill/악기로 포착할까?

## 9. 아주 쉬운 설명

**사용자가 원하는 창작 방법이 기존 프로그램에 없어도 AI가 필요한 계산·도구를 만들어 실제로 실행하고, 사용자는 결과를 손으로 바꾸거나 내부 법칙까지 열어 수정할 수 있게 하는 프로그램**이야. 바람에 움직이는 입자들이 스스로 소리를 만들고, 손으로 입자들의 관계를 바꾸면 소리 생성 법칙도 바뀌게 하는 것처럼. 기능 수를 늘리지 않고 이런 자유로운 창작을 가능하게 할 실행 구조에 집중한다.
