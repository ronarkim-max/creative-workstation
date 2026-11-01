# ARCH T03 — 작품 모델 분리 · 실행 가능성 · Command/Undo 설계

Status: **MODEL-20261031-001의 5개 선택 USER_APPROVED (2026-11-01), T03-1 구현 착수**.
승인: Issue #1 댓글6554921115 및 DECISION_REQUESTS. rev2의 아래 비교/연구 이력은 보존한다.
전체 T03 구현 완료나 새 의존성 설치 승인과 구별한다. Immer/fast-check 설치는 별도 검토/승인 대상이다.
근거: `docs/research/R-UI001-T03-command-undo.md`. rev 2 = GitHub Issue #1 기술 지적 반영(§7 변경 이력).
각 항목에 `[승인 필요]` / `[Claude 자율]`을 표시한다(DEV_PROCESS §6).

---

## 1. T02 모델 검토

| 항목 | 판정 | 근거 |
|---|---|---|
| 안정 문자열 ID, 노드/포트/엣지 구조, 포트 방향 검사, 중복 검사 | **유지** | 명령·패치·AI 제안이 ID로 대상을 가리켜야 함(ARCHIVE 08) |
| `mock` 플래그, React 비의존, 순수 함수 검사, `schemaVersion` | **유지** | UX_V0_SPEC 구현 원칙 |
| 검사 결과를 issue 목록으로 반환 | **유지·확장** | "구조 오류"와 "실행 불가"를 같은 방식으로 보고 가능 |
| `GraphNode.position` | **분리** → Editor Layout | 좌표는 실행 의미가 없음. Max는 같은 객체에 `patching_rect`/`presentation_rect` 두 배치를 둠(FACT) |
| `nodes: GraphNode[]`, `edges: Edge[]` (배열) | **변경** → `Record<Id, …>` + 명시적 순서 | 배열 인덱스 경로는 삭제·삽입 시 바뀌어 rebase·부분 채택이 깨짐 |
| `Param.value` | **이름 변경** → `base` | DL-067: base / 자동화 / 모듈레이션 / 최종값 구분 |
| `Port`에 신호 종류·수용 정책 없음 | **추가** `domain`, `accepts` | 화면 연결 vs 실행 가능 연결 판정(§3) |
| 노드 종류에 "입력→출력 즉시 의존" 정보 없음 | **추가** 포트 단위 `feedthrough` 선언 | 피드백 판정은 노드가 아니라 포트 간 즉시 의존으로만 정확히 가능(§3, Issue #1) |
| 순환을 조건 없이 허용 (T02 ASSUMPTION) | **변경** | 저장은 허용, 실행 분석에서 0-지연 순환은 "실행 불가"(ARCHIVE 14 §5) |
| 한 입력 포트 다중 엣지 무조건 허용 | **변경** | 포트별 정책. 결합 정책 없는 다중 입력은 의미 미정 |
| `Selection`이 모델 파일에 있음 | **이동** → Workspace | 선택은 작품 데이터가 아님 |
| 현재 `src/model`은 화면 미연결·임시 T02 가정 | **명시** | 구현 사실로 취급하지 않음. 외부 프로그램 선례는 FACT/INFERENCE 분리 유지 |

## 2. MODEL-20261031-001 — 승인된 3계층 방향

| 계층 | 담는 것 | 저장 | Undo | 분기·부분 채택 |
|---|---|---|---|---|
| **Composition Graph** | 노드(kind, mock, ports, params base, feedthrough 선언), 엣지, 결합 정책 | 프로젝트 파일 | 예 | 기본 대상 |
| **Editor Layout** | 뷰별 노드 좌표·크기, 시각 프레임(향후) | 프로젝트 파일, 별도 섹션 | 예 | 기본 제외, 명시적 선택 시 포함 |
| **Workspace State** | 탭/분할, zoom/pan, 선택, Follow/Pinned | 로컬 | 아니오(선택은 복원 meta) | 제외 |

당시 비교와 선택지는 §6. 현재 승인 범위는 DECISION_REQUESTS의 2026-11-01 기록을 따른다.

## 3. 화면 연결 vs 실행 가능 연결 (rev 2: 판정 알고리즘 수정)

1. `validateStructure(composition)` — 문서가 성립하는가(중복 ID, 없는 끝점, 방향, single 포트 위반, 범위). 실패 = 명령 커밋 거부.
2. `analyzeExecution(composition)` — **구조적 실행 가능성**. 문서는 유효하나 실행 불가인 상태를 허용하고 이유를 보고.

### 3.1 0-지연 순환 판정 (Issue #1 지적 1 반영)
- **rev 1 결함:** "SCC 안에 delay 노드가 있으면 실행 가능"은 틀림. 반례: `A→B→A`(즉시) + `A→Delay→A` → SCC {A, B, Delay}에 Delay가 있어도 A↔B 루프는 0-지연.
- **공식 정의(FACT, Simulink):** algebraic loop은 "a signal loop in a model contains only blocks that have direct feedthrough", direct feedthrough는 "use the input value for the current time step". 상태를 가진 블록(Unit Delay, Integrator)은 direct feedthrough가 없음.
- **수정안:**
  1. 노드 종류마다 포트 단위 `feedthrough: [inPort, outPort][]` 선언(같은 시각의 입력이 같은 시각의 출력에 영향을 주는 쌍). 선언이 없는 모듈은 **모든 입력→모든 출력**으로 보수적으로 간주.
  2. **즉시 의존 그래프 G0**: 정점 = (노드, 포트). 간선 = 연결 엣지(out→in) + 선언된 feedthrough(in→out). Delay는 feedthrough 없음 → 내부 의존이 G0에서 끊김.
  3. G0의 SCC 중 크기 ≥ 2 또는 자기 간선이 있는 것 = 0-지연 루프. 그 SCC에 속한 **연결 엣지**를 `zero-delay-cycle`로 blocked 표시. 반례에서 A→B, B→A는 blocked, A→Delay, Delay→A는 executable.
  4. Delay의 지연량 최소값은 1 단위(파라미터 범위로 강제). 0을 허용하면 feedthrough가 생겨 판정이 무효가 되기 때문.
- **판정 범위 명시:** 선언된 feedthrough 기준의 **구조 판정**이며 v0에서는 Mock. 실제 엔진에서의 스케줄 가능성(블록 처리에서의 1-샘플 루프 비용, 실제 지연, 상태 이관)은 보장하지 않음. UI 문구는 "구조상 실행 가능 (Mock)".
- 다른 이유 코드: `domain-mismatch`(Bridge 필요, 자동 변환 없음), `delay-unit-mismatch`(지연 단위가 루프 도메인과 다름), `combine-policy-required`(multi 포트에 엣지 ≥ 2인데 결합 정책 없음 — §6 결정 5에 따라), `unreachable`(정보성).
- Simulink는 algebraic loop을 반복 solver로 풀 수 있다(FACT). 우리는 **풀지 않고 차단**한다: 숨은 수치 해법은 사용자 모르게 결과를 결정하는 것이기 때문. 명시적 solver 모듈은 향후 별도 제안.

## 4. Command / Undo 아키텍처

```
Document  = { composition, layout }            // 저장·Undo 대상, plain JSON만
Workspace = { selection, viewports, panels }   // 별도 store, Undo 없음

Command     = 순수 함수 (draft, args) → void | throw CommandError   // ID는 호출자가 생성
Op          = { type, args }                                       // 의미 단위 변경
Transaction = { label, origin: 'user'|'ai'|'system', ops: Op[] }
Entry       = { id, label, origin, ops, patches, inversePatches,
                revisionBefore, revisionAfter, readKeys, writeKeys, meta{selectionBefore, selectionAfter} }
Snapshot    = { document, committedRevision, previewSeq, gesture: {key, baseRevision} | null }  // 불변

DocumentStore
  dispatch(tx) → { ok:true, revision, entry } | { ok:false, error, issues }
  dryRun(tx)   → { nextDocument, issues, execution, diff }  // 상태·히스토리 불변
  beginGesture / updateGesture / commitGesture / cancelGesture
  undo / redo / canUndo / canRedo / undoLabels
  subscribe(listener) ; getSnapshot(): Snapshot
```

### 4.1 명령 (v0)
| 명령 | 계층 | 실패 조건 | writeKeys (요약) |
|---|---|---|---|
| `node.add` | C+L | ID 중복, 정의 불량 | `node:{id}`, `layout:{id}` |
| `node.remove` | C+L | 없는 노드. 연결 엣지 제거를 ops에 명시 포함 | `node:{id}`, `incidence:{id}`, 제거 엣지·상대 노드 incidence, `layout:{id}` |
| `node.move` | L | 없는 노드, 비유한수 | `layout:{id}` |
| `edge.connect {edge, replace?}` | C | 없는 끝점, 방향, single 점유(replace 없을 때), 중복 | `edge:{id}`, `occupancy:{node}/{port}`(single), 양끝 `incidence` |
| `edge.disconnect` | C | 없는 엣지 | `edge:{id}`, `occupancy`, `incidence` |
| `param.set {nodeId, paramId, base}` | C | 없는 대상, 범위 밖·NaN — clamp 없이 거부 | `param:{node}/{param}` |
| `node.rename` | C | 없는 노드 | `node:{id}/label` |

- `occupancy`·`incidence` 키를 두는 이유: 서로 다른 edge ID로 같은 single 포트에 연결하는 두 변경, 또는 노드 삭제 계획 이후 새 엣지가 그 노드에 붙는 경우는 edge 키만으로는 충돌로 잡히지 않음.
- `replace`: 기존 엣지 disconnect(원래 ID 기록) + 새 connect를 **한 트랜잭션**으로. Undo 시 원래 엣지가 같은 ID로 복원.

### 4.2 트랜잭션·무결성과 Undo의 범위 (Issue #1 지적 3 반영)
- 트랜잭션 = Immer draft 하나 → `validateStructure` 실패 시 draft 폐기(상태·revision·히스토리 불변).
- **rev 1 표현 정정:** "역연산이 구성상 정확"을 철회. Immer는 "patches are correct when applied to an equal base"만 말하며 최적성을 보장하지 않는다(FACT). 우리 Undo의 정확성은 **테스트로 검증하는 속성**이다.
- 보장 범위: **Document(plain JSON)만**. 함수·클래스 인스턴스·Map/Set·Date 금지(JSON 왕복 동등 테스트로 강제). 다음은 Undo가 되돌리지 않으며 UI가 되돌린다고 암시하지 않는다: Workspace, 런타임·엔진 상태(위상·버퍼), AI/네트워크 호출, 외부 출력, 파일 저장.
- 적용 기반 보장: inverse를 적용하기 전 현재 committed document가 `entry` 직후 문서와 **동일 참조**인지 확인(선형 히스토리 불변식). 불일치 = 버그로 중단, 상태 변경 없음.
- `revision`은 커밋·undo·redo마다 증가.
- 실행 불가(`analyzeExecution`)는 커밋 실패가 아님.

### 4.3 연속 조작 (드래그·슬라이더)
- 제스처: begin 시 base 문서 고정 → update마다 **base에서 ops 재적용**한 미리보기 문서 발행 → commit = base 대비 단일 `produceWithPatches` 1회로 entry 1개 → cancel = base 복귀, 흔적 없음.
- 이산 반복 병합(같은 `coalesceKey`, 연속, 시간창 이내): **패치를 손으로 합성하지 않는다**. 첫 entry 직전 문서에 두 entry의 ops를 이어서 다시 `produceWithPatches` → 병합 entry로 교체. (Issue #1: 시간/제스처 병합에서의 패치 기반 검증)
- 시간창 `[Claude 자율, ASSUMPTION]` 500ms 시작(Yjs 기본값 참고).

### 4.4 미리보기와 화면 갱신 (Issue #1 지적 4 반영)
- **rev 1 결함:** "같은 snapshot(같은 revision)" 기준 캐시는 제스처 중 revision이 바뀌지 않아 미리보기가 멈출 수 있음.
- React 계약(FACT): `getSnapshot`은 store가 변하지 않으면 **같은 값**을 반환해야 하고, `Object.is`로 다르면 리렌더, 매번 새 객체를 반환하면 무한 루프.
- 수정안: Snapshot은 불변 객체로 **커밋·undo·redo·미리보기 update마다 새로 생성**, 그 외에는 캐시된 같은 객체 반환. `previewSeq`가 미리보기마다 증가.
- 파생 데이터 selector는 `snapshot.document` **참조**로 memoize(revision 숫자로 캐시 금지).
- 사용처 구분: 화면(Result/Structure) = `snapshot.document`(미리보기 포함). AI base revision·dryRun·충돌 검사·저장 = **committed document**만.

### 4.5 AI 변경 Proposal (Issue #1 지적 5 반영)
- **rev 1 결함:** writeKeys 교집합만 검사 → 오래된 값을 읽고 계산한 제안(stale read), 참조 대상 삭제, 구조 의존 변화를 놓침. ARCHIVE 18 §4-1이 이미 `readSet`을 요구했는데 rev 1에서 누락.
- `Proposal = { baseRevision, ops, readKeys, writeKeys(ops에서 산출), scope, intent, author }`
  - `readKeys` = 제안자가 계획에 읽은 키 선언 ∪ ops에서 자동 산출한 참조(끝점 노드·포트, occupancy, 삭제 대상의 incidence, 파라미터 정의).
  - `scope` = 사용자가 승인한 쓰기 범위. 범위 밖 writeKey가 하나라도 있으면 **제안 전체 거부**(ARCHIVE 10 §5: 범위 밖 변경은 새 승인).
- 적용 규칙: `changed = base 이후 entry들의 writeKeys 합집합(undo/redo 포함)`. `changed ∩ (readKeys ∪ writeKeys) ≠ ∅` → 자동 적용 금지, 충돌 목록 제시 → keep mine / accept AI / review(ARCHIVE 18 §5).
- 겹침 없음 → ops를 **현재 committed 문서에 재실행**(패치 재생 아님) → 구조 검사 + 실행 분석. dryRun 때 없던 blocked 항목이 생기면 재확인 요청.
- 열린 제스처의 키와 겹치면 제스처 종료까지 보류. AI 적용 = Undo 1단계(origin 'ai').
- 근거 구분: readSet 검증은 일반적인 낙관적 동시성 제어 원리 `[INFERENCE]` + ARCHIVE 18 §4 `[ARCHIVE]`. 특정 전문 프로그램 공식 문서 근거는 없음.

### 4.6 기술 선택 `[Claude 자율]`
- `immer`(MIT): 패치 생성. `fast-check`: 속성 기반 테스트.
- 히스토리 한도 `[ASSUMPTION]` 200 entry.

## 5. 위험과 검증

| 위험 | 검증 |
|---|---|
| 적용→undo가 원상태와 다름 | fast-check 무작위 명령열(≥1,000), undo 전체 = 초기, redo 전체 = 최종, 매 단계 구조 검사 |
| 실패 명령이 상태를 일부 바꿈 | 실패 코드별 문서·revision·히스토리 deep equal 불변 |
| 노드 삭제 undo 시 엣지 누락 / replace undo 시 원래 엣지 ID 상실 | 각각 ID·끝점 정확 복원 테스트 |
| 병합 entry의 패치가 틀림 | 병합 후 undo 1회 = 첫 entry 이전 문서와 deep equal; 병합 없는 경우와 결과 동일 |
| inverse가 다른 기반에 적용됨 | 불변식 위반을 강제로 만들어 중단·상태 불변 확인(음성) |
| **0-지연 우회 순환을 실행 가능으로 오판** | `A→B→A + A→Delay→A` = A↔B blocked·Delay 경로 executable / 자기 루프 / 3노드 순환 / delay만 거친 순환 executable / feedthrough 미선언 모듈 = 보수적 blocked / Delay 지연량 0 거부 |
| domain bridge 누락 | 서로 다른 domain 직결 = blocked, 자동 변환 없음 |
| **제스처 중 화면 정지** | update 3회 → 서로 다른 snapshot 3개, committedRevision 불변, 파생 위치 갱신 / 변화 없을 때 getSnapshot 2회 = 같은 객체 |
| **AI stale read·참조 무효화·범위 밖 쓰기** | (a) 쓰기 키 무관하지만 읽은 param이 바뀜 → 거부 (b) 제안이 연결할 노드를 사용자가 삭제 → 거부 (c) 같은 single 포트에 다른 edge ID → occupancy 충돌 (d) 삭제 계획 후 새 엣지 → incidence 충돌 (e) scope 밖 쓰기 → 전체 거부 (f) 무관 키 → 적용 |
| Undo가 외부 효과까지 되돌린다는 오해 | 문서·UI 문구 점검(Undo 범위 = 작품 문서만) |
| 선택적(비선형) undo | v0 범위 밖 명시 |

## 6. 사용자 결정 비교 이력 (5개 선택은 2026-11-01 승인됨)

| # | 항목 | rev 1 권고 | Issue #1 제안 | Claude 검토 |
|---|---|---|---|---|
| 1 | 3계층 분리 | Layout은 Undo 대상, 분기·부분 채택 기본 제외 | 동일 + 명시적 선택 시 포함 | 차이 없음. 설계에 "명시적 포함" 반영 |
| 2 | 0-지연 순환 | 그리기 허용·실행 불가 표시 | 동일 + 자동 삭제·숨은 수정 금지 | 차이 없음 |
| 3 | 피드백 경계 | 명시적 Delay 노드로만 | 명시적·검증 가능한 시간/상태 경계 일반(Delay/History/State, 상태가 정의된 사용자 모듈), v0 구현은 Delay부터 | §3.1 feedthrough 선언 방식이면 일반화해도 판정 정확도 손실 없음 → **Issue 안이 더 정확한 일반화**. 단 사용자 모듈의 선언이 틀릴 위험 → 선언 검증 수단(테스트·런타임 확인)이 생기기 전까지 사용자 모듈은 보수적(전 입력→전 출력) 처리 |
| 4 | single 포트 | 두 번째 연결 실패, 명시적 교체만 | 동일 + 교체 시 변경 내역·Undo | 차이 없음. §4.1에 replace 단일 트랜잭션·ID 복원 명시 |
| 5 | multi 포트 결합 | 기본값 정하지 않고 명시 필드 | 암묵적 sum/last-wins 금지, 명시 정책(reducer/mixer/collection) 없으면 실행 불가·설정 필요 | 사실상 같은 방향, Issue 안이 **판정 동작까지 정의**해 더 명확. 남는 질문: 엣지 1개일 때 정책 불필요로 볼지, 정책 종류 목록(오디오 mixer·제어 reducer(DL-067 레이어)·이벤트 merge·collection)을 v0에 어디까지 둘지 |

`[Claude 자율]` 위 결정과 무관한 기술 수정(§3.1 알고리즘, §4.2~4.5)은 rev 2에 반영.

## 7. 변경 이력
- rev 1 (2026-10-31): 최초 제안.
- rev 2 (2026-10-31): GitHub Issue #1 반영 — 0-지연 판정을 SCC-노드 기준에서 포트 단위 feedthrough 즉시 의존 그래프로 수정(Simulink 정의 근거), Delay 최소 지연 1 단위, Undo 보장 범위 축소·명시 및 "구성상 정확" 철회, 병합 시 패치 재계산, Snapshot 불변성·previewSeq(React 계약 근거), AI Proposal readKeys·scope·occupancy/incidence 키, 검증 항목 추가. 사용자 결정 5개는 미확정 유지.
