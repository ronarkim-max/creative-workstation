# R-UI001-T03 — 모델 분리·피드백·Command/Undo 선례 조사 (2026-10-31)

등급 A. 표기: `[FACT]` 이번 세션에 공식 문서에서 직접 확인 / `[ARCHIVE]` 기존 연구 문서 결론(재사용) / `[INFERENCE]` 우리 추론.
확인하지 못한 것은 근거로 쓰지 않는다(§4).

## 1. 기존 연구 재사용 (재조사하지 않음)
- `[ARCHIVE 18 §3]` Definition state(그래프 구조·base·routes, Undo/merge 대상) / Runtime control state(센서·LFO·노브 드래그의 빠른 변경, 프로젝트 revision 충돌로 다루지 않음) / Published execution plan 구분. DL-068 D 방향 승인.
- `[ARCHIVE 18 §4]` 명령은 `{projectRevision, objectID, readSet, writeSet, intent}`를 기록하고, 쓰기 겹침은 preview/rebase/선택, 실패 시 기존 정상 버전 유지. §5: 같은 대상 충돌 시 `keep mine / accept AI / merge after review`, 거짓 성공 금지.
- `[ARCHIVE 08 원칙 1·4, DL-057]` GUI/AI/CLI가 동일한 Typed Command·고유 ID·불변 버전 참조를 사용. 실행 계약 `plan → validate → dry run → apply → verify → record`.
- `[ARCHIVE 10]` `StructuredChangeSet`(의미 단위 변경, 전후 값), 적용 직전 revision·참조 재검사. V1 = 파라미터 하나 독립 채택 + Undo + Diff 정확성.
- `[ARCHIVE 14 §5]` 동일 시각 0-delay 순환은 계산 순서를 정의할 수 없음 → 명시적 상태·Delay·프레임/샘플 경계 필요. 필수 실험 (6) "Feedback cycle 오류·명시 Delay 허용". `ExecutionPlanner`가 순환/명시 Delay 분석. 도메인 경계는 검증된 Bridge로만.
- `[ARCHIVE 17]` ParameterDefinition과 ParameterState(base, automation, mod routes, provenance) 분리. AI는 값 소스가 아니라 변경의 provenance.
- `[ARCHIVE 02 §345, A-제안]` 작품 상태 / 작업공간·편집기 상태(활성 도구, 선택, 도킹) / AI 작업 상태 구분.

## 2. 이번에 확인한 공식 자료

| 출처 | `[FACT]` 확인 내용 | 우리 설계에 주는 의미 `[INFERENCE]` |
|---|---|---|
| [Houdini `hou.undos`](https://www.sidefx.com/docs/houdini/hom/hou/undos.html) | `group(label)`: "within which all changes to Houdini are recorded as a single action on the undo stack". 파라미터 콜백은 이미 undo group 안에서 실행. `disabler()`로 undo 기록 제외. `undoLabels()/redoLabels()`, `memoryUsage()/memoryUsageLimit()`, 커스텀 `add(undo, label)` | 여러 변경을 **이름 붙은 하나의 트랜잭션**으로 묶는 것이 전문 도구의 기본. 기록 제외 경로(뷰 상태 등)와 메모리 한도도 1급 개념 |
| [TouchDesigner Undo Class](https://docs.derivative.ca/Undo_Class) | `ui.undo.startBlock(name)`/`endBlock()`, 콜백 끝에 열린 블록 자동 종료, 편집기가 되돌릴 줄 모르는 변경은 `addCallback`으로 직접 복원, undo는 역순·redo는 정순, `undo()`/`redo()`가 열린 블록 종료 | 블록이 열린 채 남는 경우의 처리 규칙 필요. "자동으로 되돌릴 수 있는 변경"과 "직접 복원 로직이 필요한 변경"의 구분 → 우리는 모든 작품 변경을 자동 역연산 가능한 형태로 제한 |
| [Blender Operator Type Flags](https://docs.blender.org/api/current/bpy_types_enum_items/operator_type_flag_items.html) | `UNDO`: 성공 종료 시 undo step 생성, Blender 데이터를 바꾸면 필수. `UNDO_GROUPED`: 반복 실행을 하나의 undo step으로 결합. `REGISTER`: redo 패널 지원. `BLOCKING`/`GRAB_CURSOR`: 모달 조작 중 커서 점유 | **성공한 조작만** undo step이 된다(실패는 흔적 없음). 반복 조작 병합은 명령 단위 속성 |
| [Ableton LOM Song](https://docs.cycling74.com/apiref/lom/song/) | `undo`, `redo`, `can_undo`, `can_redo`만 제공. begin/end undo step은 문서에 없음 | 외부 스크립트가 undo 단위를 직접 묶을 공개 수단이 이 문서상 없다 → AI 변경 묶음 단위를 **우리 쪽에서** 보장해야 하는 이유 |
| [Max gen `history`](https://docs.cycling74.com/api/latest/max8/refpages/gen_dsp_history) | "allows feedback in the gen patcher through the insertion of a single-sample delay". 이름(외부에서 설정 가능)과 초기값(기본 0) 인자 | 피드백은 **보이는 상태 연산자(초기값 포함)**로 명시. 숨은 엣지 속성이 아님 |
| [TouchDesigner Feedback TOP](https://docs.derivative.ca/Feedback_TOP) | Target TOP(하류 노드)을 소스로 출력, Reset/Reset Pulse로 피드백 초기화 | 영상 도메인 피드백도 **전용 노드 + 리셋 가능한 상태**. (페이지는 cook loop 회피 원리나 "이전 프레임"을 명시하지 않음 → 그렇게 주장하지 않음) |
| [Max Common Box Attributes (Max 8)](https://docs.cycling74.com/legacy/max8/refpages/gen_common_e) | `patching_rect`: 패처 창에서 위치·크기. `presentation_rect`: 프레젠테이션에서 위치·크기, "leaving its patching position unchanged". `presentation`: 프레젠테이션 소속 여부 | **같은 객체가 의미는 하나, 배치는 여러 개**. 좌표는 실행 의미와 분리된 레이아웃 데이터 |
| [Y.UndoManager](https://docs.yjs.dev/api/undo-manager) | `captureTimeout`(기본 500ms) 안의 편집 병합, `stopCapturing()`으로 병합 끊기, `trackedOrigins`로 출처별 추적, StackItem `meta`에 커서 위치를 저장했다가 undo 시 복원 | 시간창 병합은 **보조** 수단, 명시적 경계(stopCapturing)가 필요. 출처(user/AI) 태깅, 선택 상태는 undo 대상이 아니라 **복원용 메타** |
| [Immer Patches](https://immerjs.github.io/immer/patches) | `produceWithPatches` → `[nextState, patches, inversePatches]`, `applyPatches`, `enablePatches()` 필요, JSON Patch 유사(경로는 배열), "does not guarantee the generated set of patches will be optimal" | 역연산을 손으로 쓰지 않고 **자동 생성**. 패치는 같은 base에서만 정확 → 선형 undo에는 적합, 부분 채택·rebase에는 의미 단위 연산을 따로 보관해야 함 |
| [React Flow NodeChange](https://reactflow.dev/api-reference/types/node-change) | `NodePositionChange { id, position, positionAbsolute, dragging }`, `select`, `dimensions { resizing }`, `add`, `remove`, `replace` | `dragging` 플래그로 제스처 시작/종료 판별 가능. `select`·`dimensions`는 작품 변경이 아님 → Workspace로 보내야 함 |

### 2.1 추가 확인 (2026-10-31, Issue #1 검토)
| 출처 | `[FACT]` | 의미 `[INFERENCE]` |
|---|---|---|
| [Simulink Algebraic Loops](https://www.mathworks.com/help/simulink/ug/algebraic-loops.html) | "An algebraic loop occurs when a signal loop in a model contains only blocks that have direct feedthrough." Direct feedthrough = 현재 time step의 입력을 사용해 같은 step 출력을 계산. 상태를 가진 블록(Integrator, Unit Delay)은 direct feedthrough 없음. Simulink는 반복 solver로 풀거나 진단을 error로 설정해 중단 가능 | 판정 단위는 SCC가 아니라 **포트 간 즉시 의존 루프**. Delay가 SCC 안에 있다는 사실만으로는 부족 |
| [React useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore) | `getSnapshot`은 store가 변하지 않으면 같은 값을 반환, `Object.is`로 다르면 리렌더, 매번 새 객체면 무한 루프; snapshot은 불변이어야 함 | 미리보기 update마다 새 불변 snapshot, 그 외에는 캐시. revision 숫자 기반 캐시는 미리보기를 멈추게 함 |

## 3. 대안 비교 (Undo 저장 방식)

| 후보 | 장점 | 결정적 약점 | 판정 |
|---|---|---|---|
| A. 전체 스냅샷 스택 | 구현 단순, 복원 확실 | 무엇이 바뀌었는지 의미 정보 없음 → AI 변경 검토·부분 채택(DL-056/063)·충돌 검사 불가 | 기각 |
| B. 손으로 쓴 do/undo 명령(GoF) | 의미 정보 풍부 | 명령마다 역연산을 직접 작성 → 누락·불일치 버그가 구조적으로 발생, 중간 실패 시 부분 적용 | 기각 |
| **C. 의미 명령 + 자동 역패치(Immer) + 트랜잭션** | 역연산을 손으로 쓰지 않음(정확성은 같은 base 전제이며 테스트로 검증 — rev 2 정정), 트랜잭션 원자성(draft 폐기), 의미 연산 로그를 함께 저장해 AI 검토·부분 채택에 사용 | 패치는 비최적·같은 base 전제 → 선택적(비선형) undo는 별도 설계 필요 | **채택** |
| D. 이벤트 소싱(연산 로그 재생) | 감사·재현 | 재생 비용, 결국 스냅샷 필요, v0 과잉 | 기각(C의 로그가 필요 부분을 대체) |
| E. CRDT(Yjs) | 다중 사용자, 출처별 undo | 같은 키 충돌을 자동 병합 → ARCHIVE 18의 "겹침 시 사용자 선택" 원칙과 충돌(조용한 덮어쓰기) | 기각(실제 다중 사용자 단계에서 재검토) |

연속 조작 병합: 시간창만(Yjs 방식)은 느린 드래그를 여러 단계로 쪼개거나 서로 다른 조작을 합칠 위험 → **명시적 제스처(시작/갱신/확정/취소) + 반복 이산 조작에만 같은 대상·시간창 병합**(Blender UNDO_GROUPED 유사) 채택.

## 4. 확인하지 못해 근거로 쓰지 않은 것
- Blender 매뉴얼 Undo & Redo 본문(Adjust Last Operation, Undo Steps 한도): 페이지 추출 실패.
- Max MSP 신호 피드백 규칙(tapin~/tapout~ 최소 지연 등), TouchDesigner cook dependency loop 처리: 공식 문서 미확인.
- Max 9 문서의 동일 속성(확인한 것은 Max 8 legacy 레퍼런스).
