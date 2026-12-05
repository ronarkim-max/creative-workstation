# Codex 독립 검토 3차 — W1-ai (FX-03 · FX-04 · CM-08 · 사용자 결정 '모르면 쓰지 않음')

- 날짜: 2026-11-26 · 중계: Claude 서브에이전트(코드 안 고침) · 검토자: Codex (route model `gpt-6-astra`, model_verified true)
- consultation_id: `c77ade50-f0b2-40f4-aa69-5d85120efa77`(1·2차와 같은 대화로 이어짐) · conversation_label "Renat W1-ai 독립 검토" · capability review · source_mode document
- 입력: `/tmp/review-w1-ai-3.txt` 전체(2차 지적 + 사용자 결정 11-26 14:4x + 고친 diff, 줄이지 않음)
- 추가 질문: 2차 지적마다 해소/미해소 · 사용자 결정 정확 구현(모르면 그 쓰기만 거절·이유 보임·읽기/되돌리기 길 유지·직접 MCP 길 적용 범위) · 새 문제(clipText 하위 소비자, exec 이름 공간, READ_MIN_CHARS, minimalKeep 상한)
- Codex 메모: 시험은 실행하지 않고 diff를 정적으로 봄. 위치는 파일·함수·구문으로 적음.

## 판정(Codex 답 원문)

종합 FAIL입니다. 주요 수정은 타당하지만, clipText가 runId를 제거하여 후보 알림을 누락시키는 새 회귀가 있습니다. 또한 Max의 비정상 응답을 유효한 지문으로 인정하는 기존 동작은 새 사용자 결정인 “모르면 쓰지 않음”을 충족하지 못합니다. 정적 검토이며 시험은 실행하지 않았습니다. 위치는 파일·함수·구문으로 표시합니다.

| 2차 지적 | 해소 여부 | 판정 근거 |
|---|---|---|
| FX-03① 큰 scalar·keep 보존 | 부분 해소 | 큰 문자열 축약과 짧은 revision 우선 보존은 수정됨. minimalKeep은 예산에 못 들어가는 필드를 표시 없이 건너뛰므로 “keep은 늘” 주석은 여전히 과장 |
| FX-03② 마지막 반환 상한 | 해소 | max≥2000 계약과 minimalKeep의 직렬화 길이 검사로 마지막 응답 공간 확보 |
| FX-03③ 시퀀서 생략 이유 | 해소 | range/size 이유를 구분하고 시험 추가 |
| FX-03④ 종단 JSON 절단 | 부분 해소 | 객체·배열 JSON 문법 보존은 개선됨. 필요한 메타데이터 제거 회귀 발생 |
| FX-04① 필수 속성 누락 | 해소 | TD 필수 속성을 직접 읽고 실패 시 null 처리, 누락 시험 추가 |
| FX-04② 기존 전역 충돌 | 해소 | 새 dict에서 exec하여 사용자 이름 보존, 기존 바인딩 비교 시험 추가 |
| FX-04③ 모를 때 쓰기 정책 | 부분 해소 | TD 실패 거절·이유 전달은 연결됨. Max 비정상 응답 인정 및 정리 경로 검증이 남음 |
| CM-08 메모 | 기존 PASS 유지 | 정상 prepare의 모드 고정 유지. 고정 시점은 여전히 서버 조회 이후 |
| ④ 범위 입력 검증 | 해소 | 비객체·추가 키 거절, 내부 질문에서는 범위 필드만 분리하여 검사 |
| ④ 최소 반환·충돌 시험 | 부분 해소 | 주요 사례 추가. 모든 keep 보존 및 종단 소비자 시험은 부족 |
| ④ IPC·실앱 검증 | 기존 한계 유지 | 주입한 신뢰 검사 시험은 유효하나 실제 구현·TD/Max 검증은 별도 |

### 1. FX-03 — FAIL: JSON 문법 보존과 제품 응답 계약을 함께 지켜야 합니다.

[P1] 큰 cm_execute 응답에서 후보 알림이 사라집니다.
위치: cm-clip.cjs/clipText, cm-write-facade.cjs/createWriteFacade.call 및 aiMcpWriteHook.call 마지막 cm_execute 분기.
clipText는 큰 JSON을 {truncated, head}로 교체합니다. 이후 hook은 `JSON.parse(r.text).runId`로 후보 알림을 보내므로 runId가 undefined가 되어 push를 건너뜁니다.
재현: 외부 앱에 후보 쓰기를 만든 뒤 큰 값을 반환하여 façade JSON이 100,000자를 넘도록 합니다. 축약 응답은 유효한 JSON이지만 해당 hook의 run 알림은 전송되지 않습니다. 이는 후보 확인·채택·되돌리기 접근성에 영향을 주는 회귀입니다. 다른 알림 경로가 이를 보완하는지는 확인되지 않았습니다.
수정: 알림·정리용 runId를 직렬화 이전 객체에서 전달하고, 축약 응답에도 runId·상태·오류·필요한 핸들을 독립 필드로 보존해야 합니다. head 안의 문자열에서 복원하도록 의존하면 안 됩니다.

[P2] 새 cm_execute 시험은 큰 성공 응답 없이도 통과할 수 있습니다.
위치: cm-setting.test.cjs의 마지막 추가 시험.
시험은 실행 성공이나 실제 truncated 존재를 필수로 검사하지 않습니다. worker가 제한으로 종료되어 작은 JSON 결과를 반환하면 길이·JSON.parse 검사를 통과하고 조건부 truncated 검사를 건너뜁니다. 직접 Max 응답 부분은 축약을 실제 확인하지만, cm_execute 후보 알림 회귀는 확인하지 않습니다.
큰 결과가 성공적으로 생성됐다는 증거와 함께 runId 보존·후보 push·inspect·rollback까지 검사해야 합니다.

[P2] keep 보존 설명은 수정이 필요합니다.
위치: ai-read-fit.ts/minimalKeep의 `if (size(...) > room) continue`.
재현: revision:'9'와 짧은 값의 필드 수백 개를 keep에 넣고 max=2000으로 호출합니다. revision은 우선 보존되지만 일부 키는 omitted 필드 없이 빠집니다. 전체 partial 안내는 있으므로 완전히 무표시인 응답은 아니지만 “keep은 늘”이라는 계약은 충족하지 않습니다. 제품 keep의 실제 필드 집합을 기준으로 필수 보존 필드를 명시하고 나머지 생략을 표시하는 편이 정확합니다.
마지막 길이 계산 자체는 정상적인 JSON 입력과 max≥2000에서 충분한 여유를 확보합니다. fitKeep이 자체 budget을 초과할 수 있어도 후속 fits가 응답 초과를 막습니다.

[P2, 일반 함수 경계] clipText의 “어느 쪽이든 ≤limit”은 모든 인자에 대해 참이 아닙니다.
재현: `clipText('x'.repeat(100), 10)`은 tail 자체가 10자를 넘어갑니다. JSON 분기의 최소 안내도 작은 limit을 넘을 수 있습니다. 현재 기본 100,000자 사용의 결함과는 구분해야 합니다. 최소 limit 검증 또는 안내 자체의 축약이 필요합니다.
또한 큰 JSON 문자열·숫자 같은 최상위 scalar는 객체·배열 검사에 걸리지 않아 일반 텍스트로 처리됩니다. “JSON이면 온전한 JSON”이라는 주석의 범위를 객체·배열로 한정하거나 구현을 맞춰야 합니다.

### 2. FX-04 — FAIL: TD 개선은 확인되나 Max의 ‘모름’ 판정이 불충분합니다.

[P1] Max 읽기 실패 내용을 구조 지문으로 인정할 수 있습니다.
위치: cm-ext-revision.cjs/maxFingerprint의 원래 `mr:` fallback 및 extRevision의 Max 분기.
재현: 허브가 `{ok:true, text:'{"error":"patch unavailable"}'}`를 반환합니다. boxes 배열이 없는데도 응답 전체 해시를 유효한 mr: 지문으로 반환합니다. 같은 오류 응답이 반복되면 broker는 현재 지문을 안다고 판단하여 Max 쓰기를 허용할 수 있습니다. 비JSON 오류 글도 같은 문제입니다. boxes가 있지만 lines가 없는 응답은 연결 목록을 빈 배열로 인정합니다.
새 결정은 읽지 못하면 거절하라는 것이므로, 응답 글의 안정성과 실제 구조 읽기 성공을 구분해야 합니다. 유효한 구조 응답을 검증하지 못하면 null과 이유를 반환해야 합니다. 실제 Max 응답 형식 확인도 필요합니다.

TD의 필수 필드 실패 처리와 exec 격리는 PASS입니다. 새 dict가 함수의 전역 공간으로 사용되어 skip·walk·st 등의 재귀 이름 해석도 같은 공간에서 이루어집니다. 기존 사용자 이름을 덮거나 지우던 문제는 해결됐습니다. 실제 TD 속성 접근의 런타임 영향까지 입증된 것은 아닙니다.

새 사용자 결정의 세부 판정:

(a) 앱별 쓰기 거절 — 부분 PASS.
cm-run-tx의 EXT_BLOCK과 broker 분기는 td·max의 revision 미상만 block으로 설정합니다. 추가 시험은 TD 거절 뒤 같은 run의 Max 읽기와 Max 쓰기가 계속되는 것을 확인합니다. 다만 같은 TD 앱의 읽기 지속과 Max 미상 거절 시험은 없습니다.

(b) 이유 전달 — 시험된 TD 경로는 PASS, 동시성 보장은 미확인.
extRevision.why → revisionWhy → broker error.detail → worker 결과까지 연결됐고 시험이 partial read 이유를 확인합니다. 사용자 UI 표시는 확인하지 않습니다. why는 runId가 아니라 extRevision 인스턴스의 앱별 변경 가능한 상태입니다. 해당 객체의 공유 범위와 모든 동시 호출 직렬화가 제공되지 않아 최신 원인 불일치 가능성을 배제할 수 없습니다. 지문과 이유를 한 결과로 반환하면 이 의존성을 줄일 수 있습니다.

(c) 읽기·rollback·Undo 유지 — 미입증.
추가 시험 제목에는 ‘사람 정리 길은 그대로’가 있지만 본문은 지문 실패 상태에서 이미 존재하는 TD/Max 후보를 실제 rollback하고 제거 결과를 검사하지 않습니다. rig의 종료 정리도 오류를 잡아 무시하므로 증거가 되지 않습니다.
필요한 시험은 정상 지문으로 후보 생성 → 지문 실패로 전환 → cm_rollback 및 사람 정리 실행 → 실제 객체 제거·잠금 해제 확인입니다. 제공된 rollback/undo 전체 구현이 없어 broker의 쓰기 검사로 정리가 막히는지는 확정할 수 없습니다.

(d) 직접 MCP 경로 — 새 block 정책은 직접 적용되지 않습니다.
변경은 createRunTx가 생성하는 broker에 주입됩니다. ai-mcp의 직접 도구 경로에 같은 revision block을 추가한 내용은 없습니다. 사용자 결정의 범위가 ‘Code Mode 쓰기’이므로 이 구분은 요구와 맞습니다. 모든 TD/Max 쓰기를 보호한다고 보고하면 부정확합니다.

### 3. CM-08 — PASS 유지.

정상 prepare 경로의 모드 고정, 다음 부름부터 설정 반영, 기존 부름의 rollback 라우팅 유지에는 이번 diff로 확인되는 회귀가 없습니다. 다만 clipText에 의한 후보 알림 누락은 모드와 별개로 Undo 접근성을 훼손할 수 있습니다.

### 4. 회귀·안전·시험 — FAIL.

큰 JSON에 생략 안내를 붙이고 TD 실패 시 쓰기를 막는 방향은 요구와 맞습니다. 하지만 ‘JSON.parse 가능’만으로 후보 관리 계약까지 검증한 것은 아닙니다. 완료 전 최소한 큰 preview의 알림·runId 보존, Max 비정상 응답 거절, 이미 생성한 후보의 지문 실패 후 정리, 동일 앱 읽기 지속을 확인해야 합니다. 실제 TD/Max 검증은 별도의 미검증 항목으로 유지해야 합니다.

## Codex가 확신 못 한 것(uncertainties 원문)
1. 시험 실행 결과와 전체 회귀 통과 여부는 확인하지 않았습니다.
2. 큰 성공 결과를 반환하는 실제 worker 경로의 제한은 제공되지 않았습니다. clipText가 적용된 큰 façade 응답에서 runId 소비가 실패하는 것은 코드상 확인됩니다.
3. 후보 push 누락을 보완하는 다른 UI 알림 경로와 실제 사용자의 채택·Undo 접근성 전체는 제공되지 않았습니다.
4. extRevision 인스턴스의 전체 수명·공유 범위 및 읽기 동시성 제어가 없어 why의 run별 최신성은 확정할 수 없습니다.
5. rollback·사람 정리·Undo 전체 구현이 없어 revision 미상 정책이 해당 경로를 막는지는 확정할 수 없습니다.
6. broker의 baseline 취득, revOf 정규화, 검사와 쓰기 사이 외부 변경에 대한 원자성은 전체 구현 없이 확인할 수 없습니다.
7. 실제 Max 응답의 오류 표시·구조 스키마와 TD API 호환성·실행 시간은 미검증입니다.
8. 실제 Code Mode의 keep 필드 수와 revision 길이는 전체 계약이 제공되지 않았습니다. 일반 함수의 모든 keep 보존 주석은 구현보다 강합니다.
9. READ_MIN_CHARS보다 작은 값을 사용하는 다른 호출자가 있는지는 전체 호출 목록 없이 확인할 수 없습니다. 제공된 기존 시험의 3000 이상 상한과 기본값은 새 최소값을 충족합니다.
10. TD 실패 이유가 최종 사용자 화면에 표시되는지와 실제 IPC 신뢰 판별 구현의 보안성은 확인되지 않았습니다.

## 중계자 메모(Claude — Codex 판정과 별개, 판정을 바꾸지 않음)
- 새 P1(runId 빠짐)은 이번 고침(clipText 도입)이 만든 회귀. 단, 100,000자를 넘는 cm_execute 결과일 때만 생김. cm-write-facade.cjs의 hook 마지막 `JSON.parse(r.text).runId` 줄은 diff 둘레에 이미 보였던 줄.
- Max P1(`mr:` 답 글 전체 지문)은 1차부터 있던 동작이지만, 사용자 결정 '모르면 쓰지 않음' 이후 의미가 바뀜(오류 글도 '안다'로 취급 → 거절 안 됨). 실제 Max MCP의 오류 답 모양은 PC 확인 대상.
- (c) rollback·사람 정리 길이 지문 실패 때 막히지 않는지는 Codex가 전체 구현을 못 봐 '미입증'. 그 경로의 코드(cm-run-tx rollback·cm-ext-undo)를 다음 자료에 넣으면 판정 가능.
- (d) 직접 MCP 길 미적용은 Codex도 요구 범위(Code Mode 쓰기)와 맞다고 봄 — 보고에 범위를 정확히 적으면 됨.
