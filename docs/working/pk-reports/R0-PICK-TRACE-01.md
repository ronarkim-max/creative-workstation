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

---

# 이어서 — 구현·시험 제출(코드 쪽 PT01~PT04·PT06) · **PT05 네이티브 UNVERIFIED** (2026-11-11 12:5x~13:1x KST, 클라우드 세션)

Implemented by: Claude Fable 5.2(claude.ai 클라우드 세션 — Orca 워커가 아님. 사용자가 12:51 KST에 이 브랜치를 가리키며 "이거 읽고 해"라고 지시) · Reviewed by: **없음(Codex 독립 검토 대기 — 자체 PASS 선언 아님)** · Verified with: unit(jsdom, 진짜 App) + 진짜 Chromium 화면 시험(가짜 데스크톱) — **진짜 Windows·진짜 Blender 아님**
같은 계약(PT01~PT06 그대로, 수용 기준을 더하거나 낮추지 않음) · 고쳐 다시 낸 횟수 0/3 그대로(첫 구현의 이어하기). 기준: `ronarkim-max/r0-first-fable52` 3ffd90b. 커밋은 `node app/tools/where.ts R0-PICK-TRACE-01`.

## 계약과 달라진 조건 (숨기지 않음)
- **PT05를 못 했다.** 이 세션은 사용자 PC에 이어져 있지 않다(컴퓨터 사용 연결 없음) → 현재 Windows 앱 재빌드·공장 Blender·agent-desktop 조작·전후 스크린샷·번들 해시가 없다. 계약: "passing unit/build alone is insufficient" → **이 작업은 완료가 아니다.** PC에서 도는 세션이 PT05만 이어서 하면 된다(아래 "PT05 재개 순서").
- 계약 소유 밖 파일 하나를 **새로** 만들었다: `app/e2e/pick-structure-trace.spec.ts`. 이유: jsdom에서는 구조 그래프(React Flow)가 그려지지 않아 "손으로 다른 물체를 고른 뒤"를 시험할 수 없고, PT05를 못 하는 대신 진짜 브라우저 화면에서라도 고른 표시·손 고르기를 보려고. 계약은 "No browser UI verification in this task"(= 네이티브로 검증하라)라고 했으므로 이 시험은 **보조 증거**이고 PT05를 대신하지 않는다. 총괄이 범위 밖이라고 판단하면 이 파일 하나만 빼면 된다(제품 코드와 무관).
- 실행 창·쿼터 조항은 Orca 워커용이라 이 세션에는 해당 수단이 없다(사용량 확인 길 없음). 유료 API·설치·계정 전환 없음.

## 읽은 원문 (소스 게이트)
- 전문: 계약 · 재개 수정(RESUME-20261111) · 인계 README · MODEL-POLICY · 이 보고서 위 절 · `R0-EXTERNAL-PATH-01.md` · `AGENTS.md`·`CLAUDE.md`(이 브랜치판) · `PROJECT_VISION.md` · `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md` · `CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md` · `CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md` · `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md`(R0·A~H) · `ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL_20261110.md` · `pk-reports/PK-06.md` · `parallel/requests/PK-06-blender-pick.md`(원 요청 (e) 마지막 줄: "구조 화면에서 그 경로를 바로 골라 주는 길(`structureTabRequest.open(source, path?)`)은 지금 없음 — 있으면 `onShowPath(path)`의 path를 넘겨 주면 좋음" — 이번 고침이 그 줄이다).
- 해당 절만: BUILD_SPEC(계획 브랜치 7ee55db) PK-05·PK-06 절 · MASTER_EXECUTION_PLAN CW-104 절 · `REQUIREMENTS-INDEX.md` 1~80행 · `REAL_APP_CHECKLIST.md` 2C · `DECISIONS_CURRENT.md`에서 PK-06·"구조에서 보기" 검색(해당 줄 하나: 실기기 검증 지시).
- **안 읽음:** `MASTER_SOURCE_CROSSWALK` CW-104 절 · `DECISIONS_CURRENT.md` 전문 · Issue #40 · Issue #7 본문(최근 댓글 제목만 봄 — 11-09 이후 새 인계 댓글 없음) · BUILD_SPEC §10~11 전문. 이 미독 때문에 "원문과 충돌 없음"을 단정하지 않는다. 읽은 범위에서는 충돌을 못 찾음.

## 무엇을 고쳤나
| 파일 | 바뀐 것 |
|---|---|
| `app/src/loop/td-structure.ts` | `structureTabRequest.open(source, path?)` — 요청에 경로를 선택으로 실음(빈 경로는 안 실음). `settle(n)` — 그 번호의 경로를 다 썼음/버림(번호·출처는 그대로라 탭이 다시 열리지 않음). 출처만 여는 기존 호출은 그대로 |
| `app/src/app/td-structure-view.tsx` | `StructureArea`: 요청의 경로를 **그 출처의 구조 화면에만** 넘김 · 사람이 탭을 손으로 바꾸면 그 요청은 끝. `TdStructureView`: 받은 구조에 그 경로가 있으면 그 단계를 고르고 요청을 끝냄(한 번만) · 없으면 **아무것도 고르지 않고**(앞서 보던 다른 물체 값을 남기지 않음) 기존 빈 안내 칸에 한 줄 "고른 /… — 받은 Blender 구조에 아직 없어요(다른 것을 대신 고르지 않았어요 · 구조가 오면 골라요)" · 구조가 오면 고름 · 그 전에 사람이 직접 고르면(빈 곳 포함) 요청을 버림 |
| `app/src/app/App.tsx` | 한 곳: `onShowPath={(path) => { structureTabRequest.open('blender', path); … }}`(전에는 인자를 버림) |

화면 상태만 바꾼다: 구조 보관소·다리 메시지·작품 문서·저장 형식·실행 취소 기록·CSS·의존성은 안 건드림. 새 패널·새 엔진 없음(빈 안내 칸 안의 한 줄뿐).

## PT별 결과 (구현자 자체 확인 — 독립 판정 아님)
| ID | 결과 | 증거 | 한계 |
|---|---|---|---|
| PT01 | 코드·unit·브라우저 **충족** / 네이티브 **미확인** | `pick-structure-trace.test.tsx` PT01(진짜 App → 진짜 `BlenderPickPanel` 단추 → 진짜 요청 → 진짜 구조 화면에 `/Front`·값 1.25, Back의 -7.5 아님) · 고치기 전 빨강 → 고친 뒤 초록 · 브라우저 사진 `pick-trace-2-structure-front.png`(Front 고른 표시 + `/Front Location X 1.25`) | 네이티브 전후 스크린샷 없음(PT05) |
| PT02 | unit·브라우저 **충족** | 다른 경로·같은 경로 다시(번호 +1) · 탭 다녀와도 안 되살아남 · 결과↔구조 다녀와도 안 되살아남 · 없는 경로는 안 고르고 이유 → 구조 오면 고름 · 기다리는 중 탭 바꾸면 버림 · 출처 다른 요청(TD)은 Blender에서 같은 이름을 안 고름 · 브라우저: 손으로 Back 고른 뒤 새 구조가 와도 Back 그대로 | "없는 경로"는 보관소에 직접 요청해 만든 상황(패널은 구조에 있는 경로에만 단추를 줌) |
| PT03 | unit·브라우저 **충족** | `open(source)`만 = 탭만 열고 안 고름 · 실행 취소 단추 비활성 그대로 · 다리 쓰기 함수 6개 0번 호출 · 구조 보관소 같은 객체·순간 수 그대로 · 브라우저: 손 고르기 동작, 다리 쓰기 0 | 네이티브 손 고르기 확인 없음 |
| PT04 | **충족** | 아래 명령·종료 코드. 새 시험은 고립된 도우미가 아니라 App 콜백 → 요청 보관소 → 구조 화면 경계를 그대로 돌림(가짜는 결과 canvas와 그림 받는 층 둘뿐, 다리 답은 진짜 다리가 낸 답 파일) | fixture이며 진짜 Blender 아님 |
| PT05 | **UNVERIFIED** | 없음 | 위 |
| PT06 | typecheck·lint·focused 0 · build는 화면 시험 서버가 매번 새로 빌드(통과) · `git diff --check` 깨끗 | 아래 | 새 시험은 시험 목록에 **미등록**(계약: inventory 안 고침) |

### 명령과 결과
- 고치기 전(제품 세 파일만 되돌린 채 새 시험): `npx vitest run src/app/pick-structure-trace.test.tsx src/loop/td-structure.test.ts` → **7 실패**/16 통과(PT01·PT02 셋·PT03 읽기만[값이 안 보여서]·보관소 둘). 통과한 16은 기존 시험과 "안 고른다" 쪽 시험.
- 고친 뒤: `npx vitest run src/app/pick-structure-trace.test.tsx src/loop/td-structure.test.ts src/app/App.test.tsx` → 3 파일 **30 통과** · `npm run typecheck` 0 · `npm run lint` 오류 0(경고는 기존 것).
- 브라우저(설치된 Chrome for Testing 153, 배포 빌드): `npx playwright test e2e/pick-structure-trace.spec.ts e2e/external-pick.spec.ts` → 3 통과.
- 전체 `npm run check`(이 변경 포함, 한 번): typecheck·lint 통과 · unit 1302 통과 · node 175/python 143(건너뜀 4 — 이 기계에 Electron 바이너리 없음·root) · 화면 시험 **166 통과/실패 0** · 마지막 시험 목록 단계는 **exit 1**(건너뜀 4를 통과 안 함으로 셈 + 목록에 없는 시험 543개 — 이 변경 전부터 낡은 목록, 새 시험 3묶음도 **미등록**. 목록 파일은 계약대로 안 고침). `git diff --check` 깨끗.

## PT05 재개 순서 (PC에서 도는 세션이 그대로)
1. 이 커밋으로 앱을 다시 빌드해 작업용 네이티브 묶음을 새 이름으로 준비(기존 로컬 런타임, 내려받기·설치 없음) → 묶음 해시 기록.
2. 공장 Blender(`--factory-startup` + 다리 작업용 사본) — EXTERNAL-PATH 때와 같은 방법. TD·Blender는 `open_application` 금지(두 번째 인스턴스 사고) — agent-desktop 창 id로만.
3. 결과에서 Cube 누르기 → 사진(전) → 패널 "구조에서 보기" → **/Cube가 골라져 있고 Location 0,0,0 · Scale 1이 바로 보이는지** 사진(후) → 그래프에서 Light를 손으로 누름 → /Light 값 → 결과로 돌아가 다시 "구조에서 보기" → 다시 /Cube.
4. 아무 값도 바꾸지 않음 · Blender 저장 안 함 · 라이브러리 원래 9개 그대로.

Philosophy fit: 넓힘 — 결과의 한 점에서 그것을 실제로 만든 구조로 가는 길의 끊긴 한 발(고른 물체를 다시 찾아 눌러야 했음)을 이음. 정직한 추출 — 구조에 없는 경로는 다른 물체로 대신하지 않고 없다고 말함. 직접 편집 — 사람이 손으로 고른 것을 요청이 덮지 않음. 줄인 것 없음. 새 조작·패널 없음.
Remaining risks: 네이티브 미확인(진짜 다리의 경로 표기가 구조 스냅숏과 글자 그대로 같은지는 EXTERNAL-PATH 관찰 "Cube" 한 건뿐 — 인스턴스 계보는 패널이 `#` 앞까지만 넘김) · 모디파이어 경로(`/Front/Subdivision`) 요청은 같은 길이지만 따로 시험하지 않음 · TD 고르기 패널의 "구조에서 보기"는 여전히 탭만 엶(계약 범위 밖 — 다음 후보).
Approval pending: 없음. 다음: Codex 독립 검토 · PT05.
