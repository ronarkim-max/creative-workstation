# 실제 조작 가능한 UI Prototype v0 — 초안 사양

## 목적
지금까지 승인한 Result/Structure/AI-native 조작 경험의 실제 사용성을 검증. 현재 엔진 없음. **Mock 데이터/UI 행동임을 분명히 표시**. 디자인이 화려한 것보다 핵심 선택·편집 루프가 자연스러운지 우선.

## 화면 (사용자 승인 방향)
- Desktop-first, 세련되되 정보 밀도 조절 가능한 작업용 UI, 결과 중심 메인 캔버스.
- **Result View** 기본: 화면/오디오 결과를 직접 선택·조작(우선 mock 파티클/움직임 예시).
- **Structure View**: 자유 배치 노드, 연결, 그룹, zoom/pan, local→expanded navigation, Tab 전환 및 나란히 보기. 뷰 분리·듀얼 모니터는 순차 구현 가능.
- **Inspector**: 선택된 노드/결과의 기본 컨트롤 최소 표시, 펼치면 수치/Amount/Curve/Offset/Smoothing/연결, 기본/자동화/모듈레이션과 최종값 구분. 실제 DSP는 mock.
- **Panel Layout**: 위치 변경·폭 조절·기본 도킹, 선택 추적 Follow vs 고정 Pinned, 레이아웃 기억. 고급 OS 다중 창은 후순위.
- **AI Panel**: 전역+선택 문맥 호출. 초반은 **Mock AI**로 프로젝트 스냅샷·노드·파라미터를 변경하고 변경분 표시; 실제 AI 네트워크 호출 금지/미구현 표시.
- **Capture / Dependency**: 결과의 특정 영역·시간 클릭→관련 실제 Mock 그래프 node IDs 강조; 후속 추출 Cut Inspector를 한 번에 완성하려 들지 말고 원본/선택/연결 관계의 UI를 검증.
- **Experiment**: 원본 보호→branch→A/B 비교→부분 채택의 최소 기능 테스트; Undo/Redo.

## 예제 작품
- `Sensor/Noise` → `Mapper` → `Audio FM(Mock)` 및 `Particle Motion(Mock)` → `Result`.
- 제어값 하나가 두 매체를 바꾸는 시각적 반응을 보이되 오디오/DSP가 실제 없으면 반드시 Mock 표기.
- 선택한 파티클 결과와 실제 생성 노드의 안정 ID 매핑을 제공한다.

## 첫 완성 판정
1. `npm install && npm run dev` 등 실제 실행 명령과 브라우저 URL 제공.
2. Result↔Structure 전환·분할, 노드 편집, Inspector 변경, 선택→구조 강조, Mock AI로 작품 변경이 **작동**.
3. 저장/불러오기(최소 JSON/local state), Undo, 기본 테스트, 오류 없이 build.
4. 모든 가짜 기능은 Mock/Prototype이라고 사용자에게 표시. 스크린샷 및 조작 데모와 알려진 한계 제공.

## 구현 원칙
- 프레임워크 라이브러리로 UI를 빨리 구현하되, React 컴포넌트 상태와 실제 작품 모델을 분리해 후속 DSP/3D 엔진 교체에 대비.
- 고급 타입/실시간 엔진은 v0에 넣지 않음. 미래 기술 방향을 완성된 기능처럼 구현하지 않음.
- 사용자 승인 없는 창작 워크플로 강제·화려한 임의 비주얼 콘셉트·고정된 소리→영상 경로 금지.
