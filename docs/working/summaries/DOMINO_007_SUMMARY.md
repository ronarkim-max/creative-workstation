# DOMINO-007 요약 — 생성 구조 변형 자체를 연주·작곡하는 악기

> **문서 유형:** SUMMARY. 자세한 이유·내부 작동·수식·사례·반론·테스트는 [상세 설계 전문(FULL_DESIGN)](../DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md) 참조. 대화 축어록이 아니다.
>
> **상태:** PROVISIONAL-AI-DESIGN / NOT IMPLEMENTED / NOT VERIFIED. 사용자 “다음 ㄱ”는 공동 기획을 진행하라는 지시이지 기능 구현과 외부 장치/새 과금 승인 아님.

## 왜 다음 문제인가?

DOMINO-005에서 하나의 결과를 만드는 다른 생성 원리들을 발명하고, DOMINO-006에서 그 원리 사이의 실제 변형 경로를 만들었다면, 다음은 **변형하는 행위의 순서·시점·리듬·속도·조건과 피드백 자체를 연주/작곡**하는 창작 방식이다. 파라미터 오토메이션을 넘어 실제 노드·연결·알고리즘·상태 전이의 변화를 작품의 시간적 사건으로 다룸.

## 작동 원리

- **Fast Control / 준비한 구조 전환 / 그래프 변경 / 알고리즘 발명 / 외부 장치 변화**는 다른 실행 경로. 구조가 실제로 바뀌었는지, 출력만 crossfade했는지 정확히 구분.
- 기존 graph revision/Intent Anchor와 연결된 **Mutation Event**: 조작 대상, typed operation, 시간/센서/cue trigger, 필요 state·preconditions, 준비/commit 실행 방식, 권한·자원, 실제 결과·provenance·rollback.
- 여러 event의 시퀀스가 **Transformation Score**. T₂(T₁(G))와 T₁(T₂(G))는 다를 수 있지만 항상 다른 건 아니고, 어떤 순서는 아예 실행 불가. AI는 순서/충돌/실행 실패를 무단 정규화하지 않는다.
- 실시간 오디오 경로에는 무거운 compile/LLM 호출을 놓지 않고 **Fast Path + Shadow Runtime + TIME-01 prepare→arm→commit**, 상태 이동과 공통 시계/지연 실측/Replay Fidelity 사용.
- **Gesture capture / 변형 시퀀스 / 실제 생성 구조와 결과 출력 기록**은 다르다. 사후 재연할 때 seed·외부 입력·상태/버전이 없으면 Unreplayable 등 정직하게 표기.

## 창작 사례

1. 결합 발진기/사건 생성기의 연결·피드백 규칙을 음악의 박/마디·제스처에 맞춰 바꿔 구조 변형의 순서 자체를 음악적 사건으로 사용.
2. 입자·빛·소리 관계를 공연 중 끊고 뒤집고 새로 연결하면서, 실제 관계 변화를 자기 악기로 포착·저장해 다른 작품에서 재사용.

## 선례에서 가져올 부분과 한계

- SuperCollider JITLib NodeProxy: 실행 중 소스 교체, quant/fadeTime.
- TidalCycles: 시간 패턴에 변형 함수를 적용하고 중첩.
- Max/MSP scripting: 실제 객체·연결 구조 변경.
- ossia score: 조건부 이벤트·시간 동기화, 모듈러/시간 관점 전환.
- Faust: DSP 실행 중 컴파일과 결과 crossfade.

**기존 기술을 최초 발명이라고 주장하지 않음.** 우리 설계는 실제 다매체 작품 구조의 **변형 행위를 기록·연주·다시 도구화하는 통합 경험**을 지향. 모든 구조를 즉시 연주할 수 있다는 증거는 아직 없음.

## 철학·위험·미확정

- USER_APPROVED: 인간의 자유 실험, 구조 직접 편집, 다매체 동등성, 원본 보호, 간단한 조작/전문적 깊이, 자기 도구 발전.
- PROVISIONAL: Mutation Event/Transformation Score 필드·UI·변형 연주 UX.
- NOT VERIFIED: 실제 DSP/GPU/장치 실시간 구조 변경, 상태 이동/재연, 성능·사용성/라이선스.
- **배제:** 단순 결과 믹스를 구조 변형이라고 부름, 변형이 모두 매끄러워야 한다고 요구, 미적 점수로 불협화·불연속·실패 분기 자동 삭제, 기존 UI에 독립 탭/엔진 무조건 추가, 미리 기록되지 않은 외부 물리 효과까지 Undo할 수 있다고 주장.

## 다음 DOMINO-008

**Creative Temporal Multiplicity:** 실시간 제스처, 박/마디에 따른 변경, 센서 조건, AI가 나중에 준비한 구조, 과거 분기 재생이 동시에 존재할 때 **사용자가 말하는 ‘지금/직전/다음 마디/변형 후’가 어떤 실제 작품 시점인가?** 기존 시간·지연 엔진과 중복되지 않게 창작 행위의 여러 시간 의미를 설계.

> 상세 필드·두 사례의 절차·반례 8개·검증 패킷 11개·공식 출처·철학 감사는 [전문](../DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md) 참조.
