# Codex 독립 검토 4차 — W1-ai (3차 지적 해소 확인)

- 날짜: 2026-11-26 · 중계: Claude 서브에이전트(코드 안 고침) · 검토자: Codex (route model `gpt-6-astra`, model_verified true)
- consultation_id: `c77ade50-f0b2-40f4-aa69-5d85120efa77`(1~3차와 같은 대화로 이어짐) · conversation_label "Renat W1-ai 독립 검토" · capability review · source_mode document
- 입력: `/tmp/rv-ai4.txt` 전체(3차 지적 + 고친 diff, 줄이지 않음)
- 추가 질문: 3차 지적마다 해소/부분/미해소 표 · 이번 고침이 만든 새 문제(clipText 전 JSON 분기·CLIP_MIN·minimalKeep 200자 여유·maxRead 과잉 거절·'?<이유>' 규약·façade runId 칸) · 모든 지적 해소 + 새 P1 없음이면 '종합 PASS'라고 분명히, 아니면 '종합 FAIL'과 남은 P1 목록(실앱 TD/Max 검증은 범위 밖 미검증으로만 표시)
- Codex 메모: 시험은 실행하지 않고 diff를 정적으로 봄.

## 판정(Codex 답 원문)

종합 FAIL입니다. 큰 쓰기 후보 응답의 runId·알림 회귀와 이유 혼선은 해소됐습니다. 남은 P1은 Max 연결 구조를 읽지 못했는데도 유효한 지문으로 인정하는 문제입니다. 실앱 검증 부족 자체를 FAIL 근거로 삼지는 않았습니다. 시험 실행 없이 제공된 코드와 시험을 정적으로 검토했습니다.

| 3차 지적 | 상태 | 근거 |
|---|---|---|
| P1 큰 cm_execute의 runId·후보 알림 누락 | 해소 | createWriteFacade.call이 runId를 별도 반환하고 hook이 이를 사용. 축약 JSON에도 top 필드 보존 |
| P2 큰 성공 결과 없이 시험 통과 | 해소 | 새 Blender 시험은 실제 truncated.chars>100000, status=ok, preview, 알림, inspect·rollback을 필수 검사 |
| P2 keep 필드 무표시 생략 | 해소 | minimalKeep에 keepOmitted.count·keys 추가. 다만 아래 길이 계산 결함은 별도 |
| P2 clipText의 작은 limit | 해소 | CLIP_MIN 미만 거절로 계약 명시 |
| P2 최상위 JSON scalar 처리 | 해소 | 모든 JSON.parse 성공 값을 JSON 분기로 처리 |
| P1 Max 오류 응답을 지문으로 인정 | 부분 해소 | 오류·비JSON·목록 누락은 거절하지만 연결 항목의 형식은 검증하지 않음 |
| FX-04(a) 해당 앱 쓰기만 거절 | 부분 해소 | TD 실패 후 Max 동작, Max 실패 후 같은 Max 읽기 시험 존재. 같은 TD 읽기는 별도 미검증 |
| FX-04(b) 최신 why 전달 | 해소 | detailed의 fp·why를 한 결과로 전달하고 revRaw가 해당 호출의 이유 사용. 공유 why 제거 |
| FX-04(c) 지문 실패 후 정리 | 부분 해소 | Max 후보의 AI·사람 정리와 실제 삭제 시험 추가. TD 정리·전체 Undo는 미검증 |
| FX-04(d) 직접 MCP 적용 범위 | 해소 | Code Mode broker에만 적용되는 기존 범위 유지 |
| 4절 큰 preview·알림·runId 검증 | 해소 | 실제 큰 preview를 만드는 통합 시험 추가 |
| 4절 Max 비정상 응답 거절 | 부분 해소 | 연결 항목 오류 사례 누락 |
| 4절 실패 후 정리·동일 앱 읽기 | 부분 해소 | Max 경로 확인, TD 대응 사례는 없음 |

FX-03 — FAIL: 주요 제품 회귀는 해결됐지만 공통 축약 함수의 상한 계약에 P2가 남습니다.

[P2] clipText의 extra 대체 결과는 다시 크기를 제한하지 않습니다.
위치: desktop/cm-clip.cjs/clipText의 `top = { keepOmitted: { keys: Object.keys(top).slice(0, 20), ... } }` 및 k≤0 반환.
재현: limit=1000, 5000자보다 긴 JSON, extra에 길이 5000자인 키 하나를 전달합니다. top이 큰 것으로 판정되어도 keepOmitted.keys가 그 긴 키를 그대로 담습니다. k=0 분기에서 상한을 넘는 JSON을 반환합니다. 현재 제품의 top 키들은 고정된 짧은 이름이므로 이 재현은 공통 함수 계약의 결함이며, 정상 쓰기 façade의 새 P1로 분류하지 않습니다.
수정: 키 목록도 실제 JSON 직렬화 길이로 제한하고 최종 반환을 검사해야 합니다.

[P2] minimalKeep의 200자 예약은 JSON 이스케이프를 고려하지 않습니다.
위치: app/src/loop/ai-read-fit.ts/minimalKeep의 `size(names) + k.length + 3 > 120`.
재현: 예산을 채울 짧은 필드들과 따옴표 또는 제어문자가 반복된 키를 keep에 넣어 그 키가 skipped에 들어가도록 합니다. 원래 키 길이는 120자 이하여도 JSON 직렬화에서는 크게 늘어 keepOmitted가 예약한 200자를 넘을 수 있습니다. 중간 반환은 fits가 방어하지만 마지막 반환은 검사하지 않으므로 ‘항상 상한 안’의 증명이 깨집니다.
수정: names 후보 전체와 keepOmitted 전체의 직렬화 크기를 재고 room을 엄격히 지켜야 합니다. 현재 추가 시험은 짧은 f0… 키만 사용합니다.

큰 쓰기 응답의 제품 계약 수정은 PASS입니다. runId를 내부 객체에서 꺼내 알림에 사용하는 방식은 head 문자열 의존을 제거합니다. 새 시험도 작은 실패 결과로 쉽게 우회할 수 없습니다. 다만 rollback 응답 성공 외에 Blender 장면 복구까지 검사하지는 않습니다.

FX-04 — FAIL.

[P1] Max 연결 항목이 잘못되어도 모름으로 처리하지 않습니다.
위치: desktop/cm-ext-revision.cjs/maxRead의 `r.lines.map(...)` 및 source/destination 기본값 처리.
boxes와 lines가 배열인지만 검사한 뒤, 잘못된 연결 항목을 빈 출발점·빈 도착점·0번 포트로 정규화합니다.
재현: 유효한 boxes와 `lines:[{}]` 또는 `lines:[{"patchline":{"unrecognized":true}}]`를 전달하면 fp가 null이 아닌 m: 지문입니다. 이처럼 실제 연결을 추출하지 못한 응답이 반복되면 사람의 연결 편집을 알 수 없는데도 broker는 ‘지문을 안다’고 취급합니다. 이는 “모르면 쓰지 않음”에 직접 어긋납니다.
수정: 각 연결의 출발·도착 식별자와 포트 형식을 검증하고 해석 불가능하면 fp:null과 why를 반환해야 합니다. 상자 식별자도 현재 필수가 아니므로 동일하게 검토해야 합니다. 오류 응답 거절 시험에 이러한 부분 구조 오류와 제품 경로의 쓰기 미전송 검사를 추가해야 합니다.

비JSON·error·boxes/lines 누락 처리 자체는 PASS입니다. 다만 ‘구조를 실제로 읽은 답만 지문으로’라는 주석은 현재 항목 검증 수준보다 강합니다. 인자 변경이 응답에 없어서 감지되지 않는다는 제한은 이번 주석에 정직하게 명시됐으며, 모든 사람 편집을 잡는다고 보고해서는 안 됩니다.

why의 호출 간 혼선 수정은 PASS입니다. extRevision.detailed → revisionOf의 ?이유 → revRaw의 {v,why}로 같은 결과가 이어집니다. ?로 시작하는 revision을 모름으로 취급하는 것은 이전 unknownRev에도 있었으므로 이번 변경이 새로 다른 앱의 정상 revision 공간을 침범한 것은 아닙니다.

Max 실패 후 정리 시험은 의미 있습니다. 정상 지문으로 만든 후보가 실제로 삭제되는 것을 AI·사람 경로에서 확인합니다. 이어진 쓰기의 오류가 locked가 아닌 revision-unknown인지도 검사하여 잠금 해제의 근거를 제공합니다. 다만 5초 미만이라는 벽시계 단언은 부하에 따라 흔들릴 수 있습니다. TD 대응 정리와 사용자 UI Undo까지 입증하는 시험은 아닙니다.

CM-08 — PASS 유지.

정상 prepare에서 부름별 모드를 고정하는 기존 수정에 이번 diff로 확인되는 회귀는 없습니다. façade 반환에 추가한 runId는 내부 반환값이며 ai-mcp.cjs가 외부 응답을 text·isError로 다시 구성하므로, 보이는 정상 경로에서 MCP 응답 모양을 깨지는 않습니다.

기타 변경은 다음과 같이 판단합니다. 모든 JSON scalar를 파싱하는 변경은 기존 문법 손상 문제를 해결합니다. CLIP_MIN은 제공된 제품 호출의 기본 100000과 충돌하지 않으며 cm_procedures·job도 기본값을 사용합니다. Max 검증 강화가 실제 응답 형식을 과잉 거절하는지는 실앱 검증 항목입니다. 제공된 ‘실 Max 답’ 주석과 재작성한 fixture만으로 독립 확인할 수는 없습니다.

남은 P1 목록:

- Max의 잘못된 연결 항목을 빈 연결 정보로 정규화하여 유효한 지문으로 인정함. 구조를 모르는 상태의 Code Mode 쓰기를 허용할 수 있음.

종합 FAIL.

## Codex가 확신 못 한 것(uncertainties 원문)
1. 시험은 실행하지 않았으며 새 시험과 전체 회귀의 실제 통과 여부는 확인하지 않았습니다.
2. 실 TD/Max API·응답 형식·성능 검증은 별도 범위입니다. PC 벤치 원자료는 제공되지 않아 주석의 실제 응답 주장까지 검증하지 않았습니다.
3. TD 지문 실패 후 같은 TD 읽기, 기존 TD 후보의 rollback·사람 정리, 전체 UI Undo는 제공된 추가 시험으로 확인되지 않습니다.
4. 최종 사용자 화면에 실패 이유가 표시되는지는 확인되지 않았습니다. broker 결과까지 이유 전달되는 경로는 확인됩니다.
5. broker의 지문 검사와 실제 쓰기 사이 외부 편집에 대한 원자성은 전체 구현 없이 확인할 수 없습니다.
6. 일반 함수의 긴 키·이스케이프 키 재현이 현재 제품 keep·extra의 실제 입력에서 가능한지는 확인되지 않았습니다. 두 P2는 공개된 함수 계약과 상한 보장에 관한 지적입니다.
7. cm-facade의 읽기 전용 큰 응답은 이번 top 보존 수정 대상에 포함되지 않았습니다. 그 경로의 runId·artifact 핸들 소비 요구와 영향은 전체 소비자 구현 없이 확정할 수 없습니다.
8. CLIP_MIN 미만을 사용하는 다른 호출자가 있는지는 전체 호출 목록 없이 확인할 수 없습니다.

## 중계자 메모(Claude — Codex 판정과 별개, 판정을 바꾸지 않음)
- 남은 P1은 하나: maxRead가 lines 항목 모양을 검증하지 않음(`lines:[{}]` → 빈 src/dst·0번 포트로 정규화돼 m: 지문). 같은 꼴로 상자 식별자(varname·id 둘 다 없음)도 Codex가 함께 보라고 함.
- 새 P2 두 개는 일반 함수 상한 계약(clipText keepOmitted.keys 긴 키, minimalKeep 이스케이프 키) — Codex가 제품 입력에서는 키가 짧아 새 P1이 아니라고 분류.
- '부분 해소'로 남은 TD 쪽(같은 TD 읽기 지속, TD 후보 지문 실패 후 정리)은 시험 부재가 이유 — Max 판 시험과 같은 꼴의 TD 시험을 더하면 판정 가능.
- 5초 벽시계 단언은 부하 시 흔들릴 수 있다는 지적(판정 사유는 아님).
