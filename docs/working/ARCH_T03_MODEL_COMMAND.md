# ARCH T03 — 작품 모델 분리 · 실행 가능성 · Command/Undo 설계

Status: **PROPOSED (2026-10-31)**. 사용자 승인 기록 아님. 근거: `docs/research/R-UI001-T03-command-undo.md`.
각 항목에 `[승인 필요]` / `[Claude 자율]`을 표시한다(DEV_PROCESS §6).

---

## 1. T02 모델 검토

| 항목 | 판정 | 근거 |
|---|---|---|
| 안정 문자열 ID, 노드/포트/엣지 구조, 포트 방향 검사, 중복 검사 | **유지** | 명령·패치·AI 제안이 ID로 대상을 가리켜야 함(ARCHIVE 08) |
| `mock` 플래그, React 비의존, 순수 함수 검사, `schemaVersion` | **유지** | UX_V0_SPEC 구현 원칙 |
| 검사 결과를 issue 목록으로 반환 | **유지·확장** | "구조 오류"와 "실행 불가"를 같은 방식으로 보고 가능 |
| `GraphNode.position` | **분리** → Editor Layout | 좌표는 실행 의미가 없음. Max는 같은 객체에 `patching_rect`/`presentation_rect` 두 배치를 둠(FACT). 작품에 섞이면 AI diff·부분 채택이 좌표 변경을 의미 변경처럼 취급 |
| `nodes: GraphNode[]`, `edges: Edge[]` (배열) | **변경** → `Record<Id, …>` + 명시적 순서 | 패치 경로가 배열 인덱스면 삭제·삽입 시 경로가 바뀌어 rebase·부분 채택이 깨짐. ID 경로는 안정적 |
| `Param.value` | **이름 변경** → `base` | DL-067: base / 자동화 / 모듈레이션 / 최종값 구분. 지금 바꾸는 비용이 가장 낮음 |
| `Port`에 신호 종류·수용 정책 없음 | **추가** `domain`, `accepts` | 화면 연결 vs 실행 가능 연결 판정(아래 §3)에 필요 |
| 순환을 조건 없이 허용 (T02 ASSUMPTION) | **변경** | 순환은 **저장은 허용**하되 실행 분석에서 0-지연 순환을 "실행 불가"로 표시(ARCHIVE 14 §5). 지금은 조용히 통과시켜 정확성 위반 |
| 한 입력 포트 다중 엣지 무조건 허용 | **변경** | 포트별 정책으로. 합성 규칙 없는 다중 입력은 의미가 정의되지 않음 |
| `Selection`이 모델 파일에 있음 | **이동** → Workspace | 선택은 작품 데이터가 아님(ARCHIVE 02 §345, Yjs는 선택을 undo 대상이 아닌 복원 meta로 다룸) |

## 2. MODEL-20261031-001 권고: 세 계층

| 계층 | 담는 것 | 저장 | Undo | 분기·부분 채택 | 쓰는 주체 |
|---|---|---|---|---|---|
| **Composition Graph** (작품 의미) | 노드(kind, mock, ports, params base), 엣지, Delay/History 노드, 이름 | 프로젝트 파일 | 예 | 기본 대상 | 사용자·AI 명령 |
| **Editor Layout** (편집 배치) | 뷰별 노드 좌표·크기, 시각적 프레임/메모(향후) | 프로젝트 파일, 별도 섹션 | **예** (노드 이동은 의도적 편집) | 기본 제외, 요청 시 포함 | 사용자·AI(자동 정렬) 명령 |
| **Workspace State** (작업 공간) | 탭/분할 비율, zoom/pan, 선택, Follow/Pinned, 펼침 상태 | 로컬(사용자·기기별) | **아니오** — 선택은 undo 시 복원용 meta로만 | 제외 | UI |

- 하위 그룹(Subpatch/Node Group처럼 실행 구조를 묶는 것)은 Composition, 순수 시각 프레임은 Layout. (향후 Task)
- `[승인 필요]` 위 3계층 경계, 특히 **노드 이동을 Undo 대상으로 하되 분기 비교·부분 채택에서는 기본 제외**하는 것.

### 다중 연결·피드백 권고
- 포트: `domain: 'control' | 'audio' | 'event' | 'image'`, `accepts: 'single' | 'multi'`. multi 포트는 합성 규칙을 명시해야 함(DL-067: 합성 규칙은 사용자 선택). v0 기본 규칙 값은 정하지 않고 Inspector에 표시되는 명시 필드로 둔다.
- single 포트에 두 번째 연결 시도: 명령은 **실패**(조용한 교체 금지). UI가 "교체" 의도를 명시적으로 보낼 수 있음(`edge.connect { replace: true }`).
- 피드백: 순환 자체는 문서에 그릴 수 있다. 실행 가능하려면 순환 안에 **명시적 상태 노드 `delay`**(파라미터: 지연량, 단위 = 도메인 단위(sample/block/frame/event), 초기값, 리셋)가 하나 이상 있어야 한다. 숨은 엣지 속성으로 만들지 않는 이유: 상태·초기값·리셋이 보이고 편집·추출(DL-072 의존성 컷)이 가능해야 함. 선례: gen `history`, TD Feedback TOP(FACT).
- 편의: UI는 0-지연 순환에 "Delay 삽입"을 제안할 수 있으나 자동 삽입하지 않음(ENGINE-02 A/B/C 미결정, ARCHIVE 14).
- `[승인 필요]` ① 0-지연 순환을 "그릴 수 있되 실행 불가 표시" ② 피드백 = 명시적 Delay 노드 ③ single 포트 중복 연결 = 실패(명시적 교체만).

## 3. 화면 연결 vs 실행 가능 연결
두 단계 검사를 분리한다.
1. `validateStructure(composition)` — **문서가 성립하는지**(중복 ID, 없는 노드·포트, 방향, single 포트 위반, 범위). 실패하면 명령이 커밋되지 않음.
2. `analyzeExecution(composition)` — **실행 계획을 만들 수 있는지**. 문서는 유효하지만 실행 불가인 상태를 허용하고 이유를 보고:
   - `zero-delay-cycle`: 강결합 요소(SCC) 안에 delay 노드가 없음 → 해당 엣지 전부 표시
   - `domain-mismatch`: 서로 다른 domain 직결(Bridge 필요) → 자동 변환하지 않음
   - `delay-unit-mismatch`: delay 단위가 순환 도메인과 맞지 않음
   - `unreachable`: Result에 도달하지 않는 노드(정보성)
   - 결과: 엣지별 `executable | blocked(reason)`. Structure View는 blocked 엣지를 다르게 그리고, Result View는 실행 가능한 부분만 Mock 렌더.
- `[Claude 자율]` 분석 알고리즘(Tarjan SCC 등), 이유 코드 이름.

## 4. Command / Undo 아키텍처 (선택: 의미 명령 + 자동 역패치 + 트랜잭션)

```
Document = { composition, layout }          // 저장·Undo 대상
Workspace = { selection, viewports, panels } // 별도 store, Undo 없음

Command    = 순수 함수 (draft, args) → void | throw CommandError
             IDs는 호출자가 생성해 args로 전달(결정성·재생·AI 제안이 ID 참조 가능)
Op         = { type, args }                   // 의미 단위 변경(ChangeSet의 원소)
Transaction= { label, origin: 'user'|'ai'|'system', ops: Op[], baseRevision? }
Entry      = { id, label, origin, ops, patches, inversePatches,
               revisionBefore, revisionAfter, writeKeys, meta{selectionBefore, selectionAfter} }

DocumentStore
  dispatch(tx)  → { ok:true, revision, entry } | { ok:false, error, issues }
  dryRun(tx)    → { nextDocument, issues, execution, diff }   // 히스토리·상태 변화 없음
  beginGesture(key, label) / updateGesture(ops) / commitGesture() / cancelGesture()
  undo() / redo() / canUndo / canRedo / undoLabels
  subscribe(listener) ; getSnapshot()
```

### 4.1 명령 목록 (v0)
| 명령 | 계층 | 실패 조건 (CommandError) |
|---|---|---|
| `node.add {node, layout}` | C+L | ID 중복, 포트/파라미터 정의 불량 |
| `node.remove {nodeId}` | C+L | 없는 노드. **연결된 엣지 제거를 ops에 명시적으로 포함**(Undo 시 정확히 복원) |
| `node.move {nodeId, x, y}` | L | 없는 노드, 비유한수 |
| `edge.connect {edge, replace?}` | C | 없는 끝점, 방향, single 포트 점유(replace 없을 때), 중복 연결 |
| `edge.disconnect {edgeId}` | C | 없는 엣지 |
| `param.set {nodeId, paramId, base}` | C | 없는 대상, 범위 밖·NaN — **clamp하지 않고 거부**(정밀 입력의 진실성). 입력 UI가 범위를 보여 줌 |
| `node.rename {nodeId, label}` | C | 없는 노드 |

### 4.2 트랜잭션과 무결성
- 하나의 트랜잭션 = Immer draft 하나. 모든 op 적용 → `validateStructure` → 이슈가 있으면 **draft 폐기**(상태·revision·히스토리 불변). 성공 시 entry 1개.
- 여러 노드 동시 수정(다중 선택 이동, 여러 파라미터 일괄 변경) = ops 여러 개의 단일 트랜잭션 = Undo 1단계.
- `revision`은 커밋·undo·redo마다 **증가**(undo가 숫자를 되돌리지 않음) → AI 제안의 base revision 검사가 단순·정확.
- 실행 불가(`analyzeExecution`)는 커밋 실패가 아님. 사용자 작업을 지우지 않고 표시만.

### 4.3 연속 조작 (드래그·슬라이더)
- 제스처: `beginGesture` 시 base 문서 고정 → `updateGesture(ops)`마다 **base에서 다시 적용한 미리보기 문서**를 발행(누적 오차 없음, 값은 절대값) → `commitGesture` 시 최종 ops로 트랜잭션 1개 → `cancelGesture`(Esc)면 base 복귀·흔적 없음. Blender 모달 오퍼레이터의 "성공 시 undo step"과 동일한 계약.
- React Flow: `NodePositionChange.dragging` true→begin/update, false→commit (FACT). 다중 노드 드래그는 하나의 제스처.
- 이산 반복(방향키 nudge, 휠): 같은 `coalesceKey`(명령+대상)가 연속이고 시간창 이내면 직전 entry에 병합. 다른 명령이 끼면 병합 종료(Yjs `stopCapturing`과 같은 효과). 시간창 값은 `[Claude 자율, ASSUMPTION]` 500ms에서 시작(Yjs 기본값 참고).
- 실시간 엔진이 생기면 제스처 중 값은 fast control path로 흐르고 문서 커밋은 제스처 종료 시 1회(ARCHIVE 18 Definition vs Runtime). v0에서는 미리보기 문서가 그 역할.

### 4.4 AI 변경 (Proposal)
- `Proposal = { baseRevision, ops, intent, author }` → `dryRun`으로 diff·구조 검사·실행 분석 표시 → 사용자 승인 → `dispatch({origin:'ai', label:intent})` = **Undo 1단계**.
- 현재 revision ≠ base: 제안의 writeKeys와 base 이후 entry들의 writeKeys 교집합 검사. 겹치지 않으면 현재 문서에 재검증 후 적용, 겹치면 **적용 거부 + 충돌 목록** → UI가 keep mine / accept AI / review 선택(ARCHIVE 18 §5, DL-068 방향).
- 제스처가 열려 있는 키와 겹치는 제안은 제스처 종료까지 보류.
- 부분 채택(일부 ops만): 의존성 폐쇄(엣지가 새 노드에 의존 등) 검사가 필요 → T10/UI-005에서 구현, 이 구조는 ops 단위 보관으로 대비만.

### 4.5 Result/Structure 일관 갱신
- 단일 `DocumentStore`(+ 제스처 미리보기)만 진실 원천. 두 View는 `useSyncExternalStore`로 같은 snapshot(같은 revision)을 구독.
- 파생 데이터(실행 분석, Result 렌더 모델, React Flow nodes/edges)는 snapshot에서 memoized selector로 계산 → 한 revision에 대해 두 View가 다른 값을 볼 수 없음.
- React Flow의 `select`·`dimensions` 변경은 Workspace로, `position`은 명령으로. React Flow 내부 상태를 작품 원본으로 쓰지 않음.

### 4.6 기술 선택 `[Claude 자율]`
- `immer`(MIT, 패치·자동 freeze) 도입. 패치는 정확한 선형 undo용, 의미 ops는 검토·충돌·부분 채택용으로 **둘 다** 저장(Immer 패치 비최적성 FACT 대응).
- `fast-check`(속성 기반 테스트) 도입: 임의 명령열 적용 후 전부 undo = 초기 상태.
- 히스토리 한도 `[ASSUMPTION]` 200 entry, 초과 시 가장 오래된 것부터 폐기(UI에 표시).

## 5. 위험과 검증

| 위험 | 검증 |
|---|---|
| 명령 적용→undo가 원상태와 다름 | fast-check: 무작위 명령열 1,000회, `undo*n == 초기`, `redo*n == 최종`, 매 단계 `validateStructure` 통과 |
| 실패 명령이 상태를 일부 바꿈 | 각 실패 코드별 테스트: 실패 후 문서·revision·히스토리 길이 불변 (deep equal) |
| 노드 삭제 후 undo 시 엣지 누락 | 연결 4개 노드 삭제→undo→엣지 ID·끝점 정확 복원 |
| 드래그가 여러 undo 단계로 쪼개짐 / 취소 후 흔적 | 업데이트 100회 제스처 → entry 1개; cancel → base와 deep equal, entry 0 |
| 병합이 서로 다른 조작을 합침 | 서로 다른 대상·다른 명령 사이 병합 금지 테스트 |
| 두 View가 다른 revision을 봄 | 같은 store를 구독하는 두 소비자가 dispatch 후 같은 revision·같은 파생 값(E2E는 T04/T08) |
| AI 제안이 사용자 최신 변경을 조용히 덮음 | base 이후 같은 param 수정 → 제안 적용 거부·충돌 보고; 무관한 키면 적용 |
| 0-지연 순환을 실행 가능으로 오판 / delay 있는 순환을 차단 | SCC 테스트: delay 없는 2·3노드 순환 blocked, delay 포함 순환 executable, 자기 루프 |
| 히스토리 메모리 증가 | 제스처 병합 + 한도 테스트, 대형 문서 측정은 후속 |
| 선택적(비선형) undo 불가 — 예: 이전 AI 변경만 되돌리기 | **v0 범위 밖으로 명시**. 선형 undo만 보장 |
| 외부 효과(소리·빛 출력) 되돌림 | v0에는 외부 출력 없음. 향후 "되돌릴 수 없음" 표시(ARCHIVE 18 §4-8) |

## 6. 승인 필요 vs 자율 요약
- `[승인 필요]` (1) 3계층 경계와 Layout의 Undo/분기 정책 (2) 0-지연 순환 = 그리기 허용·실행 불가 표시 (3) 피드백 = 명시적 Delay 노드 (4) single 포트 = 중복 연결 실패, 명시적 교체만 (5) multi 포트 합성 규칙의 기본값(현재 미정, DL-067)
- `[Claude 자율]` Immer 패치 방식, Record 정규화, `value→base` 이름, revision 증가 규칙, 제스처 API, 병합 시간창 초기값, 히스토리 한도, 범위 밖 값 거부(clamp 안 함), 테스트 방식
