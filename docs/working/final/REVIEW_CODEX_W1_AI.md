# Codex 독립 검토 — W1-ai (FX-03 · FX-04 · CM-08)

- 날짜: 2026-11-26 · 중계: Claude 서브에이전트(코드 안 고침) · 검토자: Codex (route model `gpt-6-astra`, model_verified true)
- consultation_id: `c77ade50-f0b2-40f4-aa69-5d85120efa77` · conversation_label "Renat W1-ai 독립 검토" · capability review · source_mode document
- 입력: `/tmp/review-w1-ai.txt`(사용자 승인 요지 · 마스터 플랜 줄 · 구현 문서 8·9절 · git diff 제품+시험). 중계 때 diff에서 **바뀌지 않은 둘레 줄 일부와 index/hunk 머리 줄을 `...`로 줄였다**(예: app_apply_steps·app_recipe·app_music 설명, cm-ext-undo undo/check 몸통, aiMcpWriteHook registry/journal 기본값). 바뀐 줄(+/-)과 시험 diff는 전부 보냄.
- Codex 메모: 시험은 실행하지 않고 diff를 정적으로 봄. diff에 줄 번호가 없는 곳은 함수·구문으로 위치를 적음.

## 판정(Codex 답 원문)

종합: FAIL. FX-03의 마지막 축약 경로, FX-04의 부분 읽기 오류 처리, CM-08의 실행 중 설정 변경 처리가 보완되어야 합니다. 시험 실행 없이 제공된 diff를 정적으로 검토했습니다. diff에 줄 번호가 없는 곳은 함수·코드 구문으로 위치를 표시합니다.

### (1) FX-03 — FAIL
- 정상 크기의 범위 없는 읽기는 PASS입니다. ai-read-fit.ts의 `!ranged && size(whole) <= max` 분기는 전체 JSON을 그대로 반환합니다. 일반적인 큰 그래프 축약에도 omitted·partial 표시가 있습니다.
- 확정 결함: ai-read-fit.ts/readWorkText 마지막 반환은 tiny가 상한을 넘으면 `keep` 전체를 버립니다. 따라서 문서의 “revision·staged는 늘 실음”은 사실이 아닙니다. 재현: keep에 revision과 150,000자를 넘는 staged 내용을 넣으면 결과에 revision·staged 대신 keepOmitted만 남습니다. JSON 문법은 유지되지만 Code Mode 읽기 계약은 깨집니다.
- 같은 마지막 반환은 길이를 다시 검사하지 않습니다. 재현: 서로 다른 긴 kind 문자열을 가진 노드를 충분히 전달하면 omitted.byKind 자체가 상한보다 커져 최종 결과도 상한을 넘습니다. 실제 제품에서 가능한 kind 집합은 제공되지 않았습니다.
- 범위 계약도 일관되지 않습니다. readWorkText는 작은 시퀀서에서 트랙 하나를 focus해도 전체 트랙의 클립을 반환합니다. 재현: 전체가 상한 이하이고 시퀀서가 40,000자 이하인 두 트랙에서 focus를 한 트랙으로 지정합니다. “작아도 범위대로”라는 보고와 다릅니다.
- 제공된 직렬화 가능한 입력 경로에서 문자열 slice로 JSON을 깨뜨리는 기존 문제는 제거되었습니다. 다만 이것만으로 모든 입력과 후속 전달 경로까지 보장되지는 않습니다.

### (2) FX-04 — FAIL
- 지문에 포함된 Max 물체·글·연결 및 TD 노드·상수·식·DAT·입력 연결 변경을 비교하는 구현과 가짜 허브 시험은 있습니다. 두 쓰기 사이의 변경을 stale로 거절하는 시험도 적절합니다.
- 핵심 결함: cm-ext-revision.cjs/TD_FP_CODE에서 inputs·pars()·개별 파라미터·DAT text 읽기 예외를 잡고 오류 이름을 해시에 넣지만 `why`를 설정하지 않습니다. 따라서 부분 읽기에 실패해도 유효한 t: 지문을 반환합니다. 재현: pars()가 계속 같은 예외를 내는 객체의 파라미터를 사람이 변경하면 전후 지문이 같아집니다. 이 경우 revision-unknown 경고도 발생하지 않습니다. “읽기 오류면 모름”이라는 보고와 직접 충돌합니다. 필수 필드 읽기 오류는 전체 지문 실패로 처리해야 합니다.
- 완전한 허브 실패 때는 revision-unknown 경고와 함께 쓰기를 허용합니다. 이는 제공된 마지막 회귀 시험이 명시적으로 확인합니다. 따라서 실패 시 쓰기 차단은 구현되지 않았습니다. 경고가 있으므로 코드 수준에서 완전히 조용한 처리는 아니지만, 사람 변경 보호를 보장하지는 않습니다.
- 파이썬에는 명시적인 OP 생성·삭제·파라미터 대입이 없습니다. 그러나 시험의 정규식 검사만으로 “부작용 없음”을 입증할 수는 없습니다. 특히 실행 전역에 h·n·why·walk 등을 정의하며 실행 환경의 격리 여부는 제공되지 않았습니다.

### (3) CM-08 — FAIL, 기본 기능은 부분 PASS
- 기본 state.on=false, 저장값 없는 화면 기본 끔, 환경변수 활성 상태를 화면 설정으로 끌 수 없는 동작, IPC assertTrustedFrame 호출 및 boolean 검사는 코드상 PASS입니다. 환경변수가 꺼진 상태에서 설정을 끄고 새 prepare를 하면 cm_ 도구가 빠지는 시험도 있습니다.
- 확정 결함: cm-setting.cjs/flags와 cm-write-facade.cjs/handles가 도구 호출마다 전역 설정을 다시 읽습니다. “다음 AI 부름부터”라는 표시와 달리 진행 중인 부름의 라우팅도 바뀝니다. 재현: 켜진 상태로 prepare하고 preview를 만든 뒤 설정을 끄면, 같은 부름의 cm_rollback은 handles에서 제외되고 ai-mcp.cjs의 읽기 façade 조건도 false가 됩니다. 이미 제공한 도구로 후보를 정리하려는 호출이 막힙니다. 직접 codeModeWrite.rollback 경로의 존재와 별개로 모델 도구 경로의 회귀입니다.
- 반대 재현: 환경변수로 hybrid-read인 부름을 prepare한 뒤 화면 설정을 켜면 같은 cm_execute가 쓰기 고리로 들어갈 수 있습니다. 부름 시작 시 도구 목록·설명과 실행 시 권한이 달라집니다. 모드는 run별로 고정하고 기존 후보 정리 경로는 유지하는 것이 필요합니다.

### (4) 회귀·보안·시험 — FAIL
- ai-read-big.test.ts는 실제 저장소를 통한 기존 잘림 재현을 다루고, cm-ext-revision.test.cjs는 broker까지 연결한 변경 거절을 다룬다는 장점이 있습니다.
- 누락된 핵심 시험: oversized staged와 revision 보존, 최종 반환 길이, TD 부분 읽기 예외, 실행 중 설정 변경 및 cm_rollback 접근성입니다.
- ai-mcp-app.cjs/appArgsProblem은 focus가 배열인지만 확인합니다. readArgs는 잘못된 원소를 삭제하고 64개로 자릅니다. 재현: focus:[3]은 거절되지 않고 빈 배열로 전달되어 기본 범위 읽기가 됩니다. “틀린 모양은 거절”이라는 보고·스키마와 불일치하며 app-work-main.test.cjs는 오히려 일부 정제를 정상으로 승인합니다.
- IPC 시험의 assertTrustedFrame은 빈 함수입니다. 신뢰 검사 호출 자체는 보이지만 비신뢰 송신자 거절은 시험으로 입증되지 않았습니다.
- 실 TD/Max 검증 전 완료 판정은 부적절합니다. 구현 보고도 해당 API·응답 모양·시간 비용을 미검증으로 명시합니다.

## Codex가 확신 못 한 것(uncertainties 원문)
1. 실 TD 2025.x의 API 및 ParMode 문자열, 실제 Max 응답의 boxes/lines 형식은 제공된 가짜 객체·허브 시험으로 확인할 수 없습니다.
2. broker 전체 구현이 제공되지 않아 최초 baseline 취득 시점, 지문 검사와 실제 쓰기 사이의 외부 편집, 쓰기 후 지문을 읽는 동안의 편집을 어떻게 처리하는지 확정할 수 없습니다.
3. revision-unknown 경고가 최종 사용자 화면에 실제 표시되는지는 제공된 코드로 확인할 수 없습니다.
4. Max 자리·숫자 값 제외가 모든 허용 쓰기와 충돌하지 않는다는 구현 보고의 가정은 입증되지 않았습니다.
5. TD execute_code의 실행 네임스페이스 격리와 속성 접근 시 실제 런타임 부작용 여부는 확인되지 않았습니다.
6. 실제 제품 입력에서 staged 크기와 kind 집합을 제한하는 별도 검증, 응답 전달 단계의 크기 제한·잘림 처리는 제공되지 않았습니다.
7. 설정을 끈 뒤 후보를 자동 정리하거나 다른 UI로 정리하는 전체 수명주기는 제공되지 않았습니다.
8. 보고된 시험 통과와 cpu-limit 실패가 변경과 무관하다는 판단은 실행 로그 없이 독립적으로 확인할 수 없습니다.
9. 마스터 플랜의 App.tsx 상한 0 문구가 이번 CM-08 연결 변경에도 적용되는지는 해당 발췌만으로 확정할 수 없습니다.

## 중계자 메모(Claude — Codex 판정과 별개, 판정을 바꾸지 않음)
- 중계 때 바뀌지 않은 둘레 줄을 줄였음(위 "입력" 줄). Codex 지적은 모두 바뀐 줄 기준이라 판정에 영향 없다고 보지만, 확인은 안 함.
- FX-03 staged 지적: cm-work.ts는 staged를 `slice(0, 64)` 단계로 자르지만 단계 하나의 글 크기 상한은 이 diff에 없음 → 150,000자를 넘는 staged는 이론상 가능. kind 집합 지적은 제품 kind가 정해진 목록이면 실제로는 생기기 어려울 수 있음(목록 확인 필요).
- FX-04 "허브 실패 = 경고 뒤 씀"은 구현 보고가 의도한 동작(예전과 같은 길)임. Codex는 이를 "보호 안 됨"으로 봄 — 쓰기를 막을지는 사용자 결정 대상일 수 있음(FIX-OR-FEATURE-01).
- CM-08 실행 중 바꾸기 지적은 `flags`가 부름마다가 아니라 **도구 부름마다** 읽어서 생김. 코드 주석("부름(prepare)마다 · 도구 부름마다")과 줄 글("다음 AI 부름부터")이 서로 다름.
