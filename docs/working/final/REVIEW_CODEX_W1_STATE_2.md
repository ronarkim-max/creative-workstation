# Codex 독립 검토 원문 — W1 통합·상태 갈래 2차(1차 지적 고침 확인)

- 중계: Claude 서브에이전트(코드 안 고침) · 2026-11-26 · conversation_label "Renat W1-state 독립 검토"
- 경로: orchestrator_consult capability=review · target=codex · source_mode=document · model gpt-6-astra(model_verified true) · consultation_id 80372a71-8106-4b5a-8d6c-f6ffe0282496(1차와 같은 대화를 이어감)
- 자료: /tmp/review-w1-state-2.txt 전체(1차 지적 원문 + 고친 diff — 줄이지 않음). Codex는 시험을 돌리지 않았고 diff만 정적으로 검토함.
- 추가 질문: 1차 FAIL 지적마다 해소/미해소 · 고치며 새로 생긴 문제.

## answer (원문)

종합: FAIL. FX-01의 1차 표시 결함은 해소됐고 연결 상태·시험도 보강됐습니다. FX-02는 대부분의 개별 지적을 고쳤지만, 복원 요청 수명과 전역 저장 잠금에 결함이 남습니다. 정적 검토이며 시험은 실행하지 않았습니다. 위치는 제공 diff의 함수와 hunk 기준입니다.

1. FX-01 — PASS(제공 코드 범위)

• recoveredText 표시 — 해소. group-recover.ts @@ -26,+28에서 undone과 not-applied를 따로 계산합니다. 실제 되돌린 수와 적용되지 않았던 수를 구분하므로 1차의 과장 표시는 없어졌습니다. 추가 시험은 전부 not-applied인 경우와 혼합 상태를 직접 검증합니다.
• readyPorts 현재 연결 — 부분 해소. connectedNow는 앱 실행기가 connected가 아니거나 Max·Live 다리가 waiting이면 경로를 제외합니다. 구조가 남아 있는 reconnecting 상태를 준비됨으로 오인하던 사례는 차단됩니다. 다만 상태 정보가 없으면 구조만으로 허용하는 기본값은 유지됩니다. ‘현재 연결을 항상 확인한다’는 보장은 아닙니다.
• 연결 이벤트·재진입 시험 — 보강됨. group-recover.ts @@ -73,+91은 구조 외에 appRunStore와 bridgeValues도 구독합니다. group-recover-hook.test.tsx는 실제 훅을 통해 연결 전 무전송, 구조 도착 후 복구, 연속 구조 이벤트 중 최대 동시 요청 1개와 총 2회 전송을 확인합니다. 이는 유의미한 시험입니다. 다만 이 훅 시험은 앱 실행기·다리 상태 이벤트 자체를 발생시키지는 않습니다.
• CAS·사람 편집 보호 — 증거 강화. group-recover.test.ts의 실제 groupPorts 사용 시험은 가짜 StepPort 대신 제품 포트 경로를 통과해 사람 값 45 보존과 앱 값 복원을 확인합니다. 실제 TD 다리의 CAS 구현까지 입증하지는 않지만 이전 시험보다 검증 범위가 넓습니다.
• Undo·원본 보호 규칙을 변경하는 코드는 이번 diff에 없습니다. 실제 엔진과 다리의 안전성은 아래 불확실성으로 남깁니다.

2. FX-02 — FAIL

1차 지적별 판정:

• A, 최신 빈 목록 — 해소. version-autosave.ts restoreVersions(@@ -73,+85)는 목록 길이 대신 at을 비교합니다. 양방향 빈 목록 시험도 정확히 해당 회귀를 검증합니다. 앞 대화의 parseVersions는 workId 불일치 시 at 없는 결과를 반환하므로 ‘다른 작품인데 theirs.at만 있어 선택됨’ 문제는 제공 코드에서는 발생하지 않습니다.
• B, 늦은 복원 답 — 부분 해소, 미완료. restoreVersionsInto는 더 최신 복원 요청과 현재 다른 작품을 걸러냅니다. 하지만 작품 전환 자체가 restoreGen을 갱신하지 않고 currentWork는 effect 실행 시의 ID만 보관합니다. 아래 재현에서 이전 답이 다시 유효해집니다.
• C, 전환 직전 미저장 flush — 정상 단일 훅·복원 비진행 상태에서는 해소. keepPreviousVersionsAll이 flushNow로 현재 값을 저장하고 복사합니다. 추가 시험은 저장 대기 중의 값 0.55가 두 저장 대상에 반영되고 기존 타이머가 취소되는지 확인합니다. 복원 진행 중에는 flushNow가 저장을 생략하므로 모든 전환 상황에서 해결된 것은 아닙니다.
• 디스크 실패 경고 — 해소. persistVersions는 동기 예외·Promise 거절·빈 응답에도 diskFail을 호출합니다. 추가 시험은 동기 예외와 Promise 거절을 확인합니다. 끝나지 않는 Promise에 대한 감지나 시간 제한은 없습니다.
• 2초 정확성·effect 재실행 시험 — 공백 보강. 추가 시험 ⑥은 0.3초마다 새 versions 배열로 effect를 재실행하고 1.8초 미저장, 2.0초 저장을 확인합니다. 초기 변경 후 지속적인 목록 재실행을 대상으로 하는 의미 있는 시험입니다. 디스크 완료 시간이나 복원 중 2초 보장은 검증하지 않습니다.
• previous/previous-versions 칸 분리 — 앞 검토의 PASS 유지. 이번 diff에는 해당 구현 변경이 없습니다.

남은 결함 및 새 위험:

[P1] 폐기된 복원 요청이 다른 작품의 자동 저장까지 계속 막음.
근거: version-autosave.ts 모듈 변수 restoring, useVersionAutosave의 flush(@@ -47,+54), restoreVersionsInto의 finally. restoring은 현재 유효한 요청 여부와 무관하게 모든 미완료 요청을 셉니다.
재현: A의 디스크 복원 읽기를 지연시킨 뒤 B로 전환하고 B 버전을 수정합니다. A 요청이 끝나기 전까지 B의 flush는 200ms 타이머만 반복하며 저장하지 않습니다. A 요청이 계속 대기하면 B도 계속 저장되지 않습니다. 같은 작품에서 두 번째 복원은 완료됐지만 첫 번째 요청이 남은 경우에도 같습니다. 느린 과거 요청 때문에 현재 작업의 2초 저장과 전환 전 flush가 무력화됩니다.
수정 방향: 무효화된 요청은 현재 작품의 저장 잠금에서 즉시 제외하고, 잠금을 활성 복원 세대에 귀속시켜야 합니다.

[P1] A→B→A 전환 후 오래된 A 복원 응답을 적용함.
근거: restoreVersionsInto는 gen과 현재 ID만 검사하고 작품 전환 이력을 검사하지 않습니다. useVersionAutosave는 currentWork만 대입합니다.
재현: A 복원을 지연시킵니다. B를 열었다가 새 복원 호출 없이 A를 다시 열어 버전을 편집합니다. 이전 A 읽기가 완료되면 currentWork===A이고 restoreGen도 그대로여서 apply가 호출됩니다. App.tsx @@ -506의 콜백은 이전 버전 목록·선택·experiment를 설정하여 현재 사람 편집을 밀어낼 수 있습니다.
수정 방향: 작품을 교체할 때마다 수명 세대를 갱신하고, 복원 시작 시의 세대와 적용 시의 세대를 비교해야 합니다. 추가 시험 ③은 A→B와 연속 복원만 검사하므로 이 경로를 놓칩니다.

[P2, 여러 훅 인스턴스가 허용된다면] currentWork와 flushNow의 소유자가 구분되지 않음.
근거: 두 변수는 모듈 전역이며 모든 훅 effect가 덮어쓰고 모든 cleanup이 flushNow=null을 수행합니다.
재현: 훅 A와 B를 순서대로 마운트한 뒤 A만 해제하면 B의 flushNow까지 사라집니다. 이후 전환 직전 저장은 B의 대기 변경을 flush하지 못합니다. currentWork도 마지막 effect가 실행된 인스턴스의 값이므로 다른 인스턴스의 복원을 잘못 거부할 수 있습니다. 실제 제품이 단일 인스턴스만 사용한다면 이 재현의 제품 영향은 제한됩니다.

paused 상태에서는 이전 effect의 cleanup이 flushNow를 지우고 새 effect가 등록하지 않으므로, 단일 훅에서 ‘복구 질문 전 기록을 덮지 않음’은 유지됩니다. 그러나 currentWork는 cleanup에서 무효화하지 않아 해제된 소유자의 복원 콜백을 차단하는 장치는 없습니다. 관련 동작은 기존 시험에 없습니다.

3. FX-19 일부 — PASS 유지(조건부)

이번 diff에는 route-watch·route-runner 변경이 없습니다. 앱과 TD 다리가 같은 구조를 보는 경우의 경로 필터링·순서 일치와 첫 구조 후 재요청에 대한 이전 판정을 유지합니다. 실제 TD 원인 확정, 구조 전환 중 값 순서 안전성, Max Node·download 문제의 해결을 뜻하지 않습니다.

최종적으로 FX-02의 폐기 요청 잠금과 작품 전환 세대 검증을 수정하고, 지연된 과거 읽기 중 현재 작품 저장 및 A→B→A 회귀 시험을 추가해야 합니다.

## assumptions (원문)
- 앞 대화에 제공된 기존 코드에 이번 고침 diff가 적용되고, 이번 diff에 없는 부분은 그대로라고 해석했습니다.
- 재현 시나리오는 정적 분석에서 도출했으며 실제 실행 결과가 아닙니다.
- FX-19는 구현 기록에 설명된 TD 다리의 경로 필터링·압축·순서 규칙을 조건부로 전제했습니다.

## uncertainties (원문)
- 시험 실행 로그가 없어 추가 시험의 실제 통과 여부는 확인하지 못했습니다.
- 복구 엔진과 실제 포트·TD 다리 구현 전체가 없어 CAS, waiting 상태 전이, 전송 도중 연결 해제의 안전성은 확정할 수 없습니다.
- appRunStore와 bridgeValues의 전체 상태 정의·초기화·갱신 순서가 없어 connectedNow가 모든 실제 단절 상태를 걸러내는지는 확정할 수 없습니다.
- App.tsx의 작품 교체 전체 흐름이 없어 동일 DocumentStore 내부 ID 교체가 반드시 훅 effect 재실행을 유발하는지, A→B→A 재현을 UI의 다른 장치가 막는지는 확인할 수 없습니다. 제공된 복원 도우미 자체에는 전환 세대 검증이 없습니다.
- 제품에서 useVersionAutosave가 여러 인스턴스로 마운트되는지는 제공 자료로 확인할 수 없습니다. 다중 인스턴스 결함은 해당 조건에서의 판정입니다.
- autosaveDelay 본문과 디스크 전체 처리 경로는 이번 자료에도 없어 실제 시간 상한과 디스크 영속화 완료 시간을 독립 확인할 수 없습니다.
- restoreVersions가 최신의 모든 항목이 손상된 기록과 정상 빈 목록을 어떻게 구분해야 하는지는 별도 복구 정책이 제공되지 않아 판정하지 않았습니다.
- 실제 TD·Max 및 데스크톱 강제 종료·재시작 검증 결과는 제공되지 않았습니다.

## follow_up_questions
(없음)

## usage
prompt 85,961 · completion 5,090 · total 91,051 토큰 · 지연 82.3초
