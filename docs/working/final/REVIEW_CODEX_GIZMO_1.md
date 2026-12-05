# Codex 독립 검토 1차 — Renat GIZMO-COMMIT-01 (3D G/R/S 확정은 마지막 이동 입력값으로)

- 날짜: 2026-11-26
- **consultation_id: d2619629-54ba-4e37-9a7e-b65ec6a819af** (새 대화 · conversation_label "Renat GIZMO-COMMIT-01 독립 검토")
- 중계: Claude(독립 검토 중계자 — 코드 고치지 않음, 판정 바꾸지 않음)
- 검토자: Codex (route: codex / gpt-6-astra, model_verified=true), capability review, source_mode document
- 대상: claude/w1-gizmo 645a19f2의 고유 변경(부모 818f71fd 위 커밋 하나 · 지금 claude/ui-r5에 합쳐짐)
- 자료: ① docs/working/final/GIZMO_COMMIT_01.md 전문 ② DECISION_REQUESTS.md 해당 사용자 답 줄 ③ `git show 645a19f2`의 app/ diff 전문(e2e·단위 시험·blend-viewport.tsx·latest-state.ts) ④ 645a19f2 app/src/app/blend-viewport.tsx 파일 전체. 줄인 것(정직하게): 같은 커밋의 docs diff(GIZMO_COMMIT_01·DECISION_REQUESTS는 ①②와 같음, MESH_CHAIN_ROWS_FEATURE_MEMO·USER_ACTION_QUEUE는 다른 문제라 뺌), e2e 도우미와 blend-orbit.ts·blend-multi.ts(바뀌지 않음). 시험 실행 로그는 보내지 않음.
- 추가 질문: 요구 충족(바쁠 때 Enter·왼쪽·손잡이 놓기·축/G↔R↔S·Esc·오른쪽, 그려진 state를 읽는 처리기가 남았는지) · useLatest 안전성(StrictMode·동시 렌더, 함수형 갱신 없음, 확정 뒤 같은 일감 이벤트) · 시험 검출력(act 배칭, slow=busy 순환 여부, 시계 고정, CPU 8배·합성 이벤트, ±0.0015) · 새 결함 · 숫자 입력 범위 판단 · 종합 PASS/FAIL.
- 사용량: prompt 24,867 · completion 2,448 토큰 · 약 82초

## Codex 원문 (answer)

종합 판정: PASS — 제공된 코드의 정적 검토 기준. 이번 변경에서 확정적인 결함은 발견하지 못했다. 시험 통과 실적과 실제 Blender 환경까지 독립 검증했다는 뜻은 아니다.

1. 마지막 입력으로 확정: PASS
- `latest-state.ts:9–12`에서 setter가 ref를 먼저 바꾸고 state 갱신을 요청한다. `blend-viewport.tsx:180–184`의 이동 처리기는 이 ref에서 읽은 modal에 최신 좌표를 넣는다. 따라서 다음 처리기가 렌더 전 modal 갱신을 읽을 수 있도록 변경되어 있다.
- `blend-viewport.tsx:207–218`의 key는 지역 변수 `modal = live.current`를 사용한다. Enter, 축 변경·해제, G/R/S 전환, Esc 및 `!modal` 판정 모두 이 값을 따른다. 여기의 `modal`은 렌더 state를 읽는 것이 아니다.
- `blend-viewport.tsx:169–174`의 왼쪽 확정·다른 버튼 취소와 `:235–236`의 손잡이 이동·놓기도 ref를 읽는다. 왼쪽 누름과 손잡이 놓기는 마지막 pointermove 좌표보다 해당 down/up 이벤트 좌표를 우선한다. 이는 기존 동작을 보존한 것으로, ‘최신 포인터 입력으로 확정’이라는 요구에 부합한다. 다만 문구를 엄밀히 해석하면 항상 마지막 move 이벤트 좌표를 확정하는 것은 아니다.

2. 남은 렌더 클로저: PASS
- `blend-viewport.tsx:78–79`의 nowOf와 `:143–158`의 confirm은 전달받은 modal로 변환을 계산한다. confirm이 렌더 state modal을 다시 읽어 최신 입력을 잃는 경로는 없다.
- sel·pivot·view 등은 여전히 렌더에서 얻는다. 이번 변경이 즉시 동기화하는 대상은 modal이며, 제공된 재현처럼 선택·시점·메시가 고정된 상태의 연속 변환 입력에서는 이것이 결함이라는 근거가 없다.
- `:227–228`의 손잡이 위치·표시 계산과 JSX의 modal 참조는 그리기에 사용된다. 표시가 렌더를 기다리는 것과 확정 처리기가 이전 modal을 읽는 문제는 구분된다.

3. useLatest 및 종료 처리: PASS
- 제공된 사용처는 완성된 Modal 또는 null을 setter에 넘긴다. 최신 ref를 읽어 다음 값을 만들므로 이번 용도에 함수형 갱신이 없다는 이유만으로 갱신 손실이 발생하는 구조는 아니다.
- `blend-viewport.tsx:144`에서 confirm은 먼저 setModal(null)을 호출한다. 이후 같은 일감의 pointermove는 modal 갱신 분기로 들어가지 않는다. move 자체에는 새 modal을 시작하는 호출도 없다. Esc·취소 역시 즉시 null을 넣는다.
- `latest-state.ts:12`의 ref 쓰기는 setter 내부에 있고, 제공된 viewport에는 렌더 도중 setModal을 호출하는 경로가 보이지 않는다. 렌더마다 ref를 과거 state로 덮어쓰는 코드도 없다.
- `blend-viewport.tsx:122–126`의 그리기 effect는 modal state 변경을 따른다. ref는 입력 처리용, state는 표시용이라는 구현 설명과 일치한다. StrictMode·동시 렌더 전체에 대한 안전성 입증은 별도 미확인 사항이다.

4. 시험의 핵심 회귀 검출력: PASS
- `blend-viewport-commit.test.tsx:36–48, 52–72`는 동일 입력의 순차 실행과 한 act 안 실행을 비교한다. 결과가 둘 다 빈 배열이면 통과하는 시험이 아니다. slow 결과가 정확히 한 번의 명령이며 초기값과 달라야 한다고 먼저 검사한다.
- 비교 대상에는 edit뿐 아니라 inverse와 label도 포함되며, inverse는 초기 변환값과 별도로 비교한다. slow=busy는 렌더 시점에 따른 결과 차이를 검사하는 데 적합하다. 변환 수학 자체의 절대 정확성까지 증명하는 기준은 아니다.
- clock 고정 및 렌더러 mock은 modal→명령 경로 검사를 가능하게 한다. 다만 재생·렌더러와의 통합 검증은 제공하지 않는다.
- `e2e/blend-view3d.spec.ts:353–404`는 CPU 지연 경로 외에 한 evaluate 안의 이동 6회와 Enter를 검사한다. 명령 개수 증가와 최종 z를 모두 확인하므로 ‘아무 명령도 안 보냄’ 회귀를 놓치는 구조는 아니다. 합성 이벤트 검사는 브라우저 이벤트 처리 경로의 회귀 시험으로 의미가 있지만 실제 하드웨어 입력 전체를 대표하지는 않는다.

5. 시험 범위와 보고의 일치: PASS, 단 범위 제한
- 자료1에 열거한 단위 5가지 변환·혼합 입력과 이동 없는 Enter·Esc 사례는 추가된 시험 코드와 일치한다. e2e의 지연·합성 입력·명령·Undo 검사도 코드에 존재한다.
- 변경된 왼쪽 확정, 오른쪽 취소, 손잡이 down/move/up에 대해서는 이번에 추가된 시험 안에 직접적인 회귀 사례가 없다. 해당 처리기의 정적 구현은 타당하지만, 키보드 시험 통과를 이 경로들의 직접 검증으로 해석해서는 안 된다.
- ‘고치기 전 5/6 실패’, ‘고친 뒤 6/6’, ‘전체 16/16 두 번’은 작업 기록의 보고이며 실행 로그로 확인하지 못했다.

6. 사람 편집·원본 보호·Undo·표시 및 범위: PASS
- diff는 변환 계산이나 명령 형식을 바꾸지 않는다. `blend-viewport.tsx:149–157`은 읽기 전용·실패 처리와 기존 dispatchBlendEdits 단일 호출, e.before 기반 inverse를 유지한다. Esc·취소는 명령을 보내지 않는 경로다.
- 단위 시험은 한 dispatch와 inverse를, e2e는 한 번의 Undo 뒤 초기 메시 hash 복귀와 [0,0,0] 전송을 검사한다. 제공된 단일 물체 이동 사례의 Undo 확인으로는 적절하다.
- 미리보기·상태 표시는 state 기반으로 유지되며, 확정 실패 표시를 제거하는 변경도 없다. 원본 저장 계층의 보호까지 이 자료만으로 입증할 수는 없다.
- 숫자 입력은 제공된 key 처리기에 없고 자료1도 기존 미지원임을 명시한다. 이를 추가하지 않은 것은 자료2의 ‘코드로 수정’ 범위와 부합한다.

확정된 FAIL 항목이 없으므로 결함 재현 시나리오는 없다. 보강한다면 렌더 사이 없이 손잡이 시작→이동→놓기, 이동→왼쪽 확정, 이동→오른쪽 취소, 확정→추가 이동을 직접 검사하는 시험이 우선이다.

## assumptions (원문)
- PASS는 제공된 고유 변경에 대한 정적 검토 판정이며, 시험 실행이나 제품 전체의 동작 보증을 의미하지 않는다.
- ‘마지막 이동 입력값’은 기존 down/up 좌표 우선 동작을 포함한 최신 포인터 입력으로 해석했다.
- 주요 재현 범위는 한 변환 입력 묶음 동안 선택 대상·시점·기준 메시가 바뀌지 않는 경우로 해석했다.

## uncertainties (원문)
- React 19 act가 이 시험 환경에서 정확히 어느 시점에 렌더를 flush하는지는 제공된 소스만으로 입증할 수 없다. 이전 코드의 실패 양상은 구조적으로 설명되지만 5/6이라는 실적은 확인할 수 없다.
- StrictMode, 동시 렌더 및 렌더 중단에서의 실제 실행 결과는 제공되지 않았다. ref와 state의 일시적인 차이는 설계상 존재하지만, 모든 스케줄링 조건에서 영구적인 불일치가 없다는 보장은 이 자료만으로 확정할 수 없다.
- e2e 도우미 구현과 실행 로그가 없어 명령 수집·hash 계산·렌더 대기의 정확성 및 보고된 전체 통과 실적을 독립 확인할 수 없다.
- 변환 계산 구현과 실제 want 값이 없어 ±0.0015가 모든 이전 한 단계 좌표값을 구분하는지 확인할 수 없다. want > 0.1 조건 때문에 시작값 0과의 차이는 구분하지만, 바로 전 단계와의 차이는 별도 확인이 필요하다.
- 실제 Blender 사이드카, 사람이 조작하는 바쁜 PC 장면, 비신뢰 합성 이벤트와 실제 입력 사이의 차이는 검증되지 않았다.
- 선택·시점·메시 갱신과 변환 입력이 겹치는 경우, 연속 확정 후 재평가 전 다시 편집하는 경우의 정확성은 추가 자료 없이는 판단할 수 없다. 이번 변경이 해당 문제를 새로 만든다는 증거도 없다.
- 다중 물체·비초기 변환값에서의 Undo, 저장 원본 보호 및 실제 사이드카의 명령 적용 정확성은 제공된 시험만으로 입증되지 않는다.

## follow_up_questions
(없음)

## 중계자 메모(판정 바꾸지 않음)
- 줄 번호는 645a19f2 app/src/app/blend-viewport.tsx 기준(Codex가 적은 그대로). 중계자가 세어 본 실제 자리: nowOf :80 · confirm :143~156 · 왼쪽 확정 down :169~176 · move :177~193 · key :206~223 · gizmoMove/Up :235~236 — Codex의 일부 줄(:78–79, :122–126, :227–228)은 한두 줄 어긋남.
- 차단 아님 · 보강 권고: 왼쪽 확정·오른쪽 취소·손잡이 down/move/up의 '바쁠 때' 직접 시험이 없음 · e2e ±0.0015가 한 걸음 전 값과 구분되는지 미확인.
