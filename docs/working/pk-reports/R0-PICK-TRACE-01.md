# R0-PICK-TRACE-01 — 체크포인트: 미완료(UNVERIFIED, 제품 코드 안 바꿈) (2026-11-11 02:47~02:48Z)

Implemented by: Claude Fable 5.2(워커) — **구현 없음** · Reviewed by: 대기(Codex) · Verified with: 없음(시험·네이티브 실행 안 함)
계약: `outputs/orca-supervision-20261110/R0-PICK-TRACE-01-CONTRACT.md`(sha256 ab6254ac…f62039fa) 전문 읽음.

## 왜 멈췄나
- 이 워커가 일을 받은 실제 시각은 **02:47:28Z**, 계약의 닫힌 창은 **02:57:00Z**(늘리지 말 것). 남은 약 9분으로는 계약의 소스 게이트(편집 전 필수) + 구현 + 시험 + 네이티브 재빌드·agent-desktop 검증(PT05)을 정직하게 끝낼 수 없다.
- 계약: "If insufficient time, save exact resume point and hashes, no fake completion." → 편집을 시작하지 않고 이 재개 지점을 남긴다. 반쯤 고친 코드를 공유 작업 폴더에 두지 않기 위해서다.
- 사용량: 이 세션에서 확인할 길을 찾지 못함(`orca usage` 명령 없음) → **unknown**. 계약상 unknown이면 비싼 작업 전 멈춤 사유이기도 하다.

## PT 상태 (전부 미충족 — PASS 아님)
| ID | 상태 | 비고 |
|---|---|---|
| PT01~PT03 | 미구현 | 제품 코드 변경 0줄 |
| PT04 | 미실행 | `pick-structure-trace.test.tsx` 없음 → 계약의 focused 검사는 지금 실패가 정상 |
| PT05 | UNVERIFIED | 재빌드·네이티브 실행 안 함. Blender·CW를 켜거나 닫지 않음 |
| PT06 | 미실행 | typecheck·lint·build 안 돌림 |

## 읽은 원문 (소스 게이트 — **미완료**)
- 읽음(전문): 계약, 핸드오프 `runtime/handoff/R0-PICK-TRACE-01.md`, `docs/working/pk-reports/R0-EXTERNAL-PATH-01.md`, `AGENTS.md`·`CLAUDE.md`(세션 문맥 전문).
- 읽음(해당 줄만, 읽기 전용): `App.tsx` 825~826·837·839행, `td-structure.ts` 120~159행, `td-structure-view.tsx` 251~272·700~728행, `object-ui.tsx` 188~210행(grep 줄).
- **안 읽음**: PROJECT_VISION, DECISIONS_CURRENT, OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE, ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN R0/A~H, PK-06 보고서·`docs/working/parallel/requests/PK-06-blender-pick.md`, REQUIREMENTS-INDEX의 고정 계획 참조(PK-05/06·CW-104), Issue #7 최신 변화. → 재개하는 쪽이 편집 전에 읽어야 한다. 이 보고서는 그 읽기를 대신하지 않는다.

## 재개 지점 (읽기 전용 판독 — 실행 추적 아님)
기준 HEAD `78012666e882…`, 소유 파일 지금 해시(sha256, 내가 바꾸지 않음):
- `app/src/app/App.tsx` 77acffda…fc9c6e (다른 작업의 미커밋 변경 포함 — 보존)
- `app/src/app/td-structure-view.tsx` f3dcd34b…e80319
- `app/src/loop/td-structure.ts` fd5661a9…ae01ff
- `app/src/app/App.test.tsx` 22878400…fcfcca5 · `app/src/loop/td-structure.test.ts` 39dfe0a4…74db34
- `docs/working/CURRENT_STATE.md` ee1a526b…73e0e4 · `docs/working/TASKS.md` fda099f7…bf2273 (**이번에 갱신 안 함** — 시간 부족, 다른 작업의 변경이 들어 있어 안 읽고 고치지 않음)
- `app/src/app/pick-structure-trace.test.tsx`, `outputs/r0-pick-trace/` 아직 없음.

끊긴 자리(판독):
1. `App.tsx:826` `onShowPath={() => { structureTabRequest.open('blender'); … }}` — `BlenderPickPanel`이 넘기는 경로(`object-ui.tsx:210` `onShowPath!(at)`)를 버림.
2. `td-structure.ts:134~140` `structureTabRequest`는 `{ source, n }`만 실음 — 경로 자리가 없음.
3. `td-structure-view.tsx:710~712` `StructureArea`는 요청으로 탭만 바꿈. `:725` `<TdStructureView key={tab} …>`는 선택을 안에서만 가짐(`:256` `useState`, `:260` `pick`) — 밖에서 선택을 넣을 길이 없음.

구현할 때 조심할 점(제안, 승인된 설계 아님):
- 요청에 경로를 선택적으로 싣고(`open(source, path?)` — 기존 출처만 여는 호출들(App.tsx 825·837·839행 등)은 그대로), 요청 번호 `n`으로 같은 경로 반복 요청도 다시 적용.
- `key={tab}` 때문에 탭을 바꾸면 구조 화면이 새로 만들어짐 → 요청은 번호별로 한 번만 쓰고, 사람이 손으로 고른 뒤나 탭을 오간 뒤 옛 요청이 다시 살아나 선택을 덮지 않게(PT02).
- 받은 구조(`snap.structure.ops`)에 그 경로가 없으면 선택하지 않음 — 다른 물체를 대신 고르지 않음(PT02). 요청의 출처와 화면 출처가 다르면 무시.
- 선택은 화면 상태만: `tdViewStore`·다리 메시지·저장·Undo를 건드리지 않음(PT03).

## 원본·쓰기
- 제품·시험·설정·통합 소스 변경 없음. 새 파일은 이 보고서 하나. 커밋·push 없음. 외부 프로그램(Blender·TD·Live·Max)·네이티브 앱 조작 없음. 다른 작업의 미커밋 변경 그대로.

Philosophy fit: 넓힌 것·줄인 것 없음(구현 없음). 철학 전문은 이번 세션에 다시 읽지 않았으므로 정합성 판정을 내리지 않는다.
Remaining risks: 결과→구조 추적 끊김 그대로 · 소스 게이트 미완 · 원인은 소스 판독.
Approval pending: 없음. 다음: 총괄(Codex)이 새 실행 창을 정해 같은 계약으로 다시 보내는지 결정(이 워커는 창·횟수를 늘리지 않음).
