# Codex 독립 검토 원문 — W1 통합·상태 갈래(FX-01·FX-02·FX-19 일부)

- 중계: Claude 서브에이전트(코드 안 고침) · 2026-11-26 · conversation_label "Renat W1-state 독립 검토"
- 경로: orchestrator_consult capability=review · target=codex · source_mode=document · model gpt-6-astra(model_verified true) · consultation_id 80372a71-8106-4b5a-8d6c-f6ffe0282496
- 자료: /tmp/review-w1-state.txt 전체(요구·구현 기록·git diff — 줄이지 않음). Codex는 시험을 돌리지 않았고 diff만 정적으로 검토함.

## answer (원문)

종합: FAIL. FX-01은 복구 결과 표시, FX-02는 복구 기록 선택과 비동기 복원에서 수정이 필요합니다. FX-19 일부는 제공된 다리 규칙을 전제로 PASS입니다. 시험은 실행하지 않았으며, 아래 판정은 제공된 diff 검토 결과입니다. 위치는 파일과 함수·diff hunk로 표시합니다.

1. FX-01 — FAIL
• 요구 충족: App.tsx의 useGroupRecovery(store) 연결과 group-recover.ts의 시작 시 호출·구조 구독으로 ‘제품 호출 0곳’ 문제는 해소되었습니다. busy/again으로 이 훅 내부의 복구 호출을 직렬화합니다.
• CAS·waiting: group-recover.test.ts는 한 앱이 없으면 TD도 보내지 않는 사례와 사람 변경값 9를 보존하는 사례를 확인합니다. 다만 fake.send 자체가 CAS를 구현하므로 실제 groupPorts의 CAS 안전성을 증명하지는 못합니다. readyPorts는 구조를 한 번 받은 앱을 준비됨으로 취급하므로 현재 연결 상태까지 보장하지 않습니다.
• 확정 결함: group-recover.ts recoveredText에서 back에 'undone'과 'not-applied'를 모두 세고, 이를 ‘앞서 바뀐 N곳을 원래 값으로 되돌렸어요(앱이 답함)’라고 표시합니다. 적용되지 않은 걸음을 실제 되돌림으로 보고하여 정직한 표시 원칙을 어깁니다.
• 재현: recoveredText에 phase='rolled-back', state=['not-applied','not-applied']인 두 걸음 묶음을 전달하면 ‘바뀐 곳이 없었어요’가 아니라 ‘앞서 바뀐 2곳을 … 되돌렸어요’가 나옵니다. undone 수와 not-applied 수를 분리해야 합니다.
• 시험 평가: 제공된 세 단위 시험은 준비 경로 필터·waiting·충돌 보존을 실제로 확인하지만, 위 표시 사례와 훅의 연결 이벤트·재진입은 확인하지 않습니다. e2e 통과는 구현 기록에만 있으며 본문은 없습니다.

2. FX-02 — FAIL
• 요구 충족: version-autosave.ts useVersionAutosave는 pendingSince를 ref에 유지하고 effect 정리 시 타이머만 취소합니다. 목록 변경으로 effect가 재실행되어도 최초 변경 시각을 유지하려는 구현과 보고는 일치합니다. 정확한 2초 보장은 autosaveDelay 본문이 없어 확정할 수 없습니다.
• 디스크 칸 분리 — PASS: desktop/autosave-disk.cjs mine에서 정규식 캡처 m[1] === slot로 비교하므로 previous가 previous-versions 파일을 고르는 접두어 혼동은 제거됐습니다. 추가 node 시험도 읽기·형식 거부·칸별 보존을 직접 확인합니다.
• 결함 A: version-autosave.ts restoreVersions는 최신성보다 versions.length를 먼저 판단합니다. 최신의 정상적인 빈 버전 목록도 유효한 저장 상태인데 버립니다.
  재현: localStorage에 at=100의 버전 1개, 디스크에 같은 workId·at=200·versions=[]를 두면 오래된 1개를 복구합니다. 반대로 localStorage가 최신 빈 목록이고 디스크가 오래된 비어 있지 않은 목록이어도 디스크를 선택합니다. 삭제한 버전을 되살리므로 ‘더 새 기록 선택’ 보고와 불일치합니다. 유효성·작품 일치 여부를 목록 길이와 분리해야 합니다.
• 결함 B: App.tsx @@ -503의 restoreVersions(...).then(...)에는 현재 작품이나 복원 요청의 유효성을 확인하는 장치가 없습니다.
  재현: 작품 A 복원을 시작하고 디스크 읽기를 지연시킨 뒤 작품 B로 전환합니다. A의 읽기가 완료되면 A 버전으로 setVersions·setVersionId·setExperiment가 실행됩니다. 이후 자동 저장은 original의 현재 document.id를 사용하므로 잘못 붙은 버전이 B의 기록으로 저장될 위험도 있습니다. 요청 세대와 작품 ID를 검사하고, 복원 완료까지 저장을 보호해야 합니다.
• 결함 C: version-autosave.ts keepPreviousVersionsAll은 현재 버전을 저장하지 않고 lastText 또는 이미 저장된 기록만 복사합니다. recovery-ui.tsx guard/proceed는 이를 호출한 뒤 곧바로 작품을 전환합니다.
  재현: 저장된 버전 값을 변경한 뒤 자동 저장 타이머 전에 다른 작품으로 전환하면 previous-versions에는 변경 전 기록이 복사됩니다. 목록 교체로 effect가 정리되면 대기 중 타이머도 취소됩니다. ‘바꾸기 전 직전 작업 보존’에는 현재 상태를 먼저 flush하는 경로가 필요합니다.
• 표시 위험: persistVersions에서 디스크 호출이 throw/reject하고 localStorage 쓰기는 성공한 경우 경고가 없습니다. 디스크 기록이 실패했음을 사람이 알 수 없습니다.
• 시험 평가: 연속 변경 시험은 2.4초 뒤 값이 기록됐는지만 확인하므로 정확히 2초 이내인지 증명하지 않습니다. versions prop을 계속 교체하는 effect 재실행 사례도 없습니다. 디스크 호출 인자·저장소 실패 경고·비어 있지 않은 기록의 시각 비교는 확인하지만, 최신 빈 목록·늦은 복원 응답·전환 직전 미저장 변경은 빠져 있습니다. 원본 파일을 변경하는 코드는 제공된 diff에 없지만, 복원 선택이 사람의 삭제와 현재 작업을 보호하지 못합니다.

3. FX-19 일부 — PASS(제공된 다리 규칙과 앱 측 수정 범위에 한정)
• 요구 충족: route-watch.ts watchRequest는 base→extra 순서로 중복 제거, 구조 경로 필터링, 앞 8개 제한을 적용합니다. 앱과 다리가 같은 구조를 보는 조건에서는 요청 목록을 다리가 다시 압축해도 순서가 바뀌지 않습니다.
• 보고 일치: route-runner.ts @@ -63과 @@ -88에서 연결 시 fresh=true, 첫 유효 구조 수신 시 강제 재요청을 수행합니다. 이후 구조 변경으로 목록이 달라져도 다시 보냅니다. 구조 알림은 refreshWatch만 호출하여 sendWatch의 잇기 상태 처리와 분리되어 있습니다.
• 시험 평가: 단위 시험은 누락 경로가 앞에 있는 경우의 인덱스 불일치와 수정 후 목록, 중복·8개 제한을 확인합니다. 다만 bridgeAccepts 역시 이 변경에서 작성한 모형이므로 실제 TD 규칙의 독립 검증은 아닙니다. 첫 구조 수신·재연결 이벤트 시험은 제공된 단위 시험에 없습니다.
• 안전 한계: 구조가 아직 없으면 필터링하지 않으며, 앱 구조와 다리 구조가 일시적으로 다르면 순서 안전성이 보장되지 않습니다. 구현 주석도 다음 구조에서 다시 맞춘다는 가정을 명시합니다. 따라서 PC 원인 확정 또는 실제 TD에서 완전 해결됐다는 판정은 아닙니다. Max Node 및 download 문제는 이 부분 검토의 해결 범위에 포함되지 않습니다.

## assumptions (원문)
- FX-19의 TD 다리는 구현 기록에 적힌 대로 마지막 구조에 포함된 경로만 받고 목록을 압축하며, 값을 그 순서로 보낸다고 조건부로 가정했습니다.
- FAIL 재현은 제공 코드에 대한 정적 분석으로 도출한 시나리오이며 실제 실행 결과가 아닙니다.

## uncertainties (원문)
- loop/external-group.ts와 GroupStore.recover 본문이 없어 실제 복구의 상태 전이, waiting 판정, 재시도 및 동시 실행 안전성을 확정할 수 없습니다.
- undo-group.ts groupPorts 및 실제 포트 본문이 없어 실제 앱의 CAS, 관찰, 내부 작품 Undo 처리와 재연결 안전성을 확정할 수 없습니다. 가짜 포트 시험으로 이를 대체할 수 없습니다.
- recovery.ts autosaveDelay 본문이 없어 정확한 2초 상한을 확정할 수 없습니다. 디스크 쓰기 완료까지 2초라는 보장도 제공 자료에는 없습니다.
- App.tsx의 작품 전환 전체 흐름이 없어 비동기 복원 경합 시 UI에서 가능한 정확한 조작 순서와 외부 보호 장치의 존재는 확인할 수 없습니다. 제공된 복원 콜백 자체에는 유효성 검사가 없습니다.
- TD 다리 원문과 실제 메시지 순서가 없어 구조 동기화 가정, 전환 중 이전 목록의 값 수신, 실제 PC 증상의 원인을 확정할 수 없습니다.
- 구현 기록의 e2e 및 기존 회귀 시험은 본문과 실행 로그가 없어 통과 여부와 검증 범위를 독립 확인할 수 없습니다. 실제 TD·Max 및 실행본 강제 종료 검증도 기록상 남아 있습니다.
- 원자적 디스크 쓰기 전체 구현과 IPC·preload 전달 경로가 생략되어 데스크톱 통합 경로 전체의 정상 작동은 확정할 수 없습니다.

## follow_up_questions
(없음)

## usage
prompt 35,827 · completion 2,420 · total 38,247 토큰 · 지연 79.5초
