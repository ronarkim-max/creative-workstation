# 첫 Claude Code 세션에 그대로 붙여넣기

이 저장소는 AI-native 다매체 예술 창작 프로그램의 첫 **조작 가능한 UI 프로토타입**을 만들기 위한 프로젝트다. 사용자는 이미 즉시 UI 프로토타입 개발 시작을 승인했다. 더 이상의 광범위한 요구사항 인터뷰로 시간을 보내지 말 것.

먼저 `AGENTS.md`, `docs/working/PROJECT_VISION.md`, `docs/working/CURRENT_STATE.md`, `docs/working/DECISIONS_CURRENT.md`, `docs/working/UX_V0_SPEC.md`, `docs/working/TASKS.md`를 확인해라. 필요할 때만 `docs/archive/`의 관련 원문을 찾아라. 29개 원본 문서를 전부 상시 컨텍스트에 넣지 마라.

목표: Windows/WSL2에서 실제 브라우저로 실행되는 Desktop-first React/TypeScript UI v0를 빠르게 구현한다. React + Vite + @xyflow/react를 첫 후보로 보되, 대안이 더 적합하면 간단한 근거를 제시하고 선택하라. 외부 DSP/Max/TD/Blender/GPU 엔진, Laya/LLM API는 지금 연결하지 않고 명확히 Mock으로 표시한다.

핵심 데모: Result View↔Structure View(Tab/분할) 전환, 노드 이동/연결, Inspector 세부 값 편집, 결과 선택→관련 생성 노드 강조, Mock AI 명령이 같은 작품 상태를 수정, Undo/원본 보존/기초 분기. 인터페이스는 과장된 데모가 아니라 실제로 조작 가능해야 한다. 창작의 자유와 원본 정밀 편집을 희생하는 편의성 타협 금지.

가장 작은 실행 가능한 변경부터 작업하라. 필요한 패키지 설치, 실행·빌드·테스트, 브라우저 스크린샷/직접 조작 확인까지 수행하라. 완료한 기능과 시뮬레이션 중인 기능을 명확히 구분하라. 작업 종료 시 `CURRENT_STATE.md`·`TASKS.md`를 실제 상태로 갱신하고 Git 변경분과 다음 하나의 작업을 요약하라. 위험한 명령/외부 접근/비용 발생은 승인받아라.

먼저 저장소를 조사하고, 1차로 실제 구동되는 화면과 기본 프로젝트 상태를 만든 후, 사용자에게 실행 방법을 제시하라.
