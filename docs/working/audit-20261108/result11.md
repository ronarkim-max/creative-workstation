# 조각 11 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27`. 수정·커밋·체크아웃 없음. 시험 실행 없음(grep·읽기만).

## 읽은 파일

| 파일 | 줄 수 | 끝까지 읽음 |
|---|---|---|
| corpus-head/docs_archive_05_공식매뉴얼_비교조사_레지스터.md (A05) | 259 | 예 |
| corpus-head/docs_working_TASKS.md (TK) | 124 | 예 |
| corpus/02.md (I2, Issue #2) | 300 | 예 |
| corpus-docs/docs_master-execution-plan-20261106__CW_SOURCE_ROUTING_MATRIX_20261107.md (RM) | 225 | 예 |
| corpus-docs/docs_master-execution-plan-20261106__MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md (MCP) | 184 | 예 |
| corpus-head/docs_working_DECISIONS_CURRENT.md (DC) | 87 | 예 |
| corpus/41.md (PR #41) | 13 | 예 |
| **합계 7개** | **1192** | |

(파일 줄 수는 wc -l 기준. A05는 연구 레지스터라 요구는 적고, PR #41은 문서만 바꾼 PR이라 요구 없음.)

## 항목 표

| # | 출처 파일:줄 | 출처 종류 | 요구(짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | DC:3-5, RM:198(GAP-003), TK:78 | 사용자 원문 | "이거 수정하지 말자 … 나중에 … 언도가 되게" — 지금은 TD에서 손으로 바꾼 값을 앱 Undo가 덮지 않음(Q-01) 유지, 손조작 Undo는 나중 | 구현됨(현재 동작) / 손조작 Undo는 보류·범위 밖 | `integrations/touchdesigner_setup.py:430-431` expect 불일치면 안 덮음, `app/src/app/external-edits.ts:17`. 손조작 되돌리기 설계 없음(TK:78 미완) |
| 2 | DC:7-9 | 사용자 원문/운영 규칙 | PHILOSOPHY-OPS-01·READ-STAGE-01 "작업 들어가기 전에 일단 전문을 한번 읽고" | 보류·범위 밖(운영 규칙, 코드 대상 아님) | AGENTS.md에 규칙 있음(이번 조각 밖). 코드로 확인할 대상 아님 |
| 3 | DC:10, RM:203(GAP-008) | 승인된 결정 | TD-EXPR-Q "목록 밖 식은 실행하지 않고 그때 값으로 넣고, 몇 개·어느 것인지 알림" | 구현됨 | `touchdesigner_setup.py:474-503` `_safe_expr` ast 검사, `:588`, `:715`(원래 OP 식과 같으면 그대로); 알림 `app/src/app/external-edits.ts:54-66` |
| 4 | DC:11, RM:204(GAP-009), TK:46 | 승인된 결정 | RANDOM-BROKEN-Q "Delay 없는 고리 … 가끔 그대로 남긴다 … 'Delay 넣어 풀기'" | 구현됨 | `app/src/loop/start.ts:7,168-169`, `app/src/app/structure.tsx:155`, `App.tsx:344` 안내 글 |
| 5 | DC:12 | 승인된 결정 | LICENSE-BLENDER-Q "blender_bridge.py만 GPL-3.0-or-later(SPDX)" | 구현됨(배포 때 GPL 전문 동봉은 실제 배포 시 확인 필요) | `integrations/blender_bridge.py:1-2` SPDX 머리. 배포 묶음에 GPL 전문 포함 여부는 확인 못 함 |
| 6 | DC:14① | 승인된 결정 | CI-AUTO-Q "PR·main으로 가는 것에만 자동 검사" | 구현됨 | `.github/workflows/check.yml` on: pull_request·push[main]·workflow_dispatch; `windows.yml` pull_request·dispatch만 |
| 7 | DC:14②, DC:16 | 승인된 결정 | UCR-FORMAT-Q "v3에서 외부 잇기를 노드 구조 안으로(옛 파일은 계속 열리고 원본은 덮지 않음)" | 구현됨 | `app/src/model/format.ts:2,281,326-332` v2→v3 옮김, 충돌 시 "원래 파일은 그대로" |
| 8 | DC:14③ | 승인된 결정 | EXT-ADOPT-Q "값만 허락 … OP·물체 더하기·빼기는 계속 금지" | 구현됨(실제 PC 확인은 이 조각 밖) | `app/src/loop/td-structure.ts:208-212` AdoptItem 고정 값만, `app/src/app/version-tree.tsx:122-125` expect·실행 취소 |
| 9 | DC:17, RM:84(CW-105), RM:207(GAP-012), TK:102-103 | 사용자 원문 | COMBINE-01 "두 화면을 겹쳐 띄우는 것이 아니라 … 실제로 이어져 만든 하나의 결합된 작업물" | 구현됨(코드) · 실제 PC 필요 | 결과 화면이 TD 최종 하나로 고정 `App.tsx:193-195`(mix mode 'front' td), 겹치기 UI `PictureMixControl`은 어디서도 렌더 안 됨(grep 0건). Blender→TD from_blender 합성은 실제 TD에서 봐야 함 |
| 10 | DC:18 | 승인된 결정 | E4-RESULT-Q "2초 가만히 있으면 … 흐려짐 … '도구 계속 보이기'로 끌 수 있음" | 구현됨 | `app/src/app/auto-hide.ts:14-29`(delay 2000, KEEP_CHROME_KEY), `App.tsx:607` 단추, `auto-hide.test.ts:47` |
| 11 | DC:19 | 승인된 결정 | E4-LAYOUT-Q "아래 패널 기본 높이 14%" | 구현됨 | `app/src/app/fit-workspace.tsx:7` rows:[86,14] |
| 12 | DC:21, TK:35 | 사용자 원문 | AI-STRUCT-CORE "구조랑 … 결과물까지를 통째로 뜯을 수 있어야" — 기본: Laya·MAP-Elites·DDSP·Wekinator식·CLAP; 추가 재료는 "구조 없는 재료" 표시 | 안 됨 | app/desktop/integrations 어디에도 MAP-Elites·DDSP·Laya·CLAP·Wekinator·"구조 없는 재료" 없음(grep 0건). TK:35 미완 |
| 13 | DC:22 | 사용자 원문 | AI-OVERLAP-OUT "Magenta RealTime·Qwen3-Coder는 넣지 않는다" | 구현됨(없음 확인) | grep 0건. 쓰는 로컬 모델은 `qwen3:4b-instruct`(Coder 아님, `panels.tsx:229`) |
| 14 | DC:23, MCP:133,153 | 사용자 원문/승인된 결정 | AI-NETWORK-FREE "API 종량제 금지·Tripo 막음·파일 바깥 서버 전 묻기"; Tripo "계속 막아 두기" | 구현됨(Tripo·종량제 경로 없음) / 파일 업로드 묻기는 해당 기능 없음 | Tripo 코드 0건. AI 호출은 구독 CLI/로컬(`desktop/connections.cjs:179`). 바깥 서버로 파일 보내는 기능 자체가 없어 "묻기"는 시험할 대상 없음 |
| 15 | DC:24-25, TK:22 | 사용자 원문 | BACKGROUND-BUILD-01 "컴퓨터 유즈가 아니라 … MCP 사용해서 뒤에서 만든 다음 … 결과물만" | 부분 | 짓기는 MCP 허브로 뒤에서: `desktop/mcp-hub.cjs:10-16` BUILDS(세계수 시험 3개만), `desktop/connections.cjs:1409-1427`, `integrations/mcp_hub.py`. 그러나 짓기 목록은 고정 파일 3개뿐 — 사용자가 원하는 작품을 뒤에서 짓는 일반 경로 아님. 그리고 MCP 짓기는 앱 실행 취소·외부 기록에 안 남음(아래 #48) |
| 16 | DC:25 | 사용자 원문 | 결과 화면 = 하나의 완성 결과(프로그램별 보기 전환 없음) | 구현됨 | `App.tsx:193-195`, 겹치기/고르기 단추 미렌더(커밋 a12eca1) |
| 17 | DC:24-25, TK:23 | 사용자 원문 | "결과 창에 타임라인"(고르기·되감기) | 안 됨 | result-stage/result-tools에 타임라인 없음(grep 0건). TK:23 미완. ※ 문서 충돌: RM:208 GAP-013 "Result 상시 타임라인 금지", TK:76 "결과 화면에는 시간 UI를 두지 않음" — 11-08 사용자 원문이 더 최신인데 옛 문장이 정정 안 됨 |
| 18 | DC:24-25, TK:24-25 | 사용자 원문 | 화질("TD로 보면 화질이 개구려짐")·프레임 드랍·Max 소리 없음 = 고칠 결함 | 부분 | TD 기본 품질 high 1280×720(`touchdesigner_setup.py:786`, 커밋 a12eca1). 프레임 드랍(TD 프레임마다 JPEG) 재기·줄이기 미완(TK:25). Max 소리는 실제 PC 필요 |
| 19 | DC:26 | 사용자 원문(미정) | MCP 설치 범위·실시간/미리 그리기·Live 강제 종료 미정 | 보류·범위 밖 | 사용자 확인 중 |
| 20 | DC:27, TK:27-28 | 사용자 원문 + ASSUMPTION | TREE-01 세계수: Blender 3D·TD 움직임/이펙트·Max 소리, 소리 크기 → TD 빛, 원본은 시험 장면만 | 구현됨(코드) · 실제 PC 필요 | `app/src/loop/tree-work.ts:1-25`, `integrations/tree/tree_blender.py:5`(새 장면 CW_Tree만, 저장 안 함), `tree_td.py:4`(/cw_probe 안 tree_*만), `tree_td_off.py` 되돌리기. 품질·Max 귀 확인·Blender 최소화 시 멈춤 남음(TK:28) |
| 21 | DC:28 | 승인된 결정 | CW-EXT-ROLE-DEDUP "기본 4개 … 같은 계산 두 번·불필요한 왕복 금지 · 작품마다 주 담당 실행기 하나" | 부분 | 기본 목록에 Houdini·Unreal·Resolume 없음(grep 0건) → 맞음. 하지만 FOUR-01은 여전히 Max의 scale→mtof를 앱도 계산(`loop/four-program.ts:19,58` maxRule, `loop/max-to-expr.ts:38` mtof) = 같은 계산 두 번. 주 담당 기록 없음(grep 0건) |
| 22 | DC:28 | 승인된 결정(방향) | EPL-01 실제 프로젝트 구조·실행·개입 실험, 증거 등급 구분 | 안 됨(방향 승인, 구현 승인 아님) | 증거 등급(SOURCE_VERIFIED…HYPOTHESIS) 코드 0건. 문서상 "설치·구현 승인 아님" → 보류에 가까움 |
| 23 | DC:29 | AI 제안·설계(Claude 대조) | MESH-01 고칠 것 ① 그물 멈추면 값 원래대로 ② 두 번 계산 ③ 판에 증거 등급 ④ 주 담당 기록 | 안 됨 | `app/src/app/mesh-runner.ts`(100줄)에 되돌리기 없음, ②는 #21, ③④ grep 0건 |
| 24 | DC:30, TK:29-30 | 사용자 원문 | MESH-01 "앱 입자라는 걸 없애고 모든 거를 맥스, TD, 블렌더, 에이블톤으로 … 서로서로 상호작용" | 부분 | 그물 자체는 구현: `loop/mesh.ts:1-60`(받기·법칙·보내기, 앱 그림·소리 없음), `mesh-runner.ts` 10Hz. Live는 받기만(`mesh.ts:186-190` LIVE_WRITE_SAFE=false) — 창작 가능성을 줄인 임시 선택. 앱 입자는 다른 시작 선택지(`loop-ui.tsx:344` "입자 → 소리 예제"·"작품 1")와 FOUR-01(`four-program.ts:109` simNode)에 그대로 남음 — 원문 "없애고"를 FOUR-01 대체로만 해석한 것(짐작) |
| 25 | DC:31, TK:31-32 | 사용자 원문 | FOUR-01 "4개를 다 활용 … 하나의 작품 … 선택하고 분리하고 결합" | 구현됨(코드, 실제 PC 2026-11-08 16:20 주장) · 남은 것 있음 | `loop/four-program.ts`, `app/e2e/four-program.spec.ts`, `loop/four-program.test.ts`. TK:32 남은 것(체크 유지·CW_Start 재설치·AI 외부 노드) 미완 |
| 26 | DC:32, TK:34 | 사용자 원문 | PROTO-TODAY "Claude에게 새 작품 만들게 하기"(빈 작품에서 AI가 짓고 같은 검사·검토·실행 취소) | 구현됨(실행본 확인은 문서 주장) | `app/src/app/loop-ui.tsx:335-339` 시작 카드 폼, `loop/ai-new-work.test.ts`. TK:36 내보내기 실제 확인 남음 |
| 27 | DC:35, RM:89(CW-110) | 승인된 결정 | VISUAL-01-Q A안: 고르기·뜯기·꽂기·여기서부터 다시를 외부 실제 구조 단위로, LIB-EXT | 부분 | 외부 조각·꽂기·복사본 있음(`touchdesigner_setup.py:518-621` /cw_plugged, `:642-750` /cw_versions, `loop/external-fragment.ts`). MOCK 그림 제거(A6)는 미완(TK:18) |
| 28 | DC:36 | 승인된 결정 | TD-WRITE "원래 OP/물체는 건드리지 않고 /cw_plugged·/cw_versions … 식 매개변수 기본 잠금" | 구현됨 | `touchdesigner_setup.py:518,537,649,666`, 식은 `_safe_expr` 통과만; Blender 드라이버 잠금 `blender_bridge.py:245-248` |
| 29 | DC:37 | 승인된 결정 | AUTO-PIC "켜질 때 TD·Blender 화면 받기 자동 시작(루프백만)" | 구현됨 | `app/src/app/external-picture.tsx:85`, `desktop/connections.cjs:10` LOOPBACK 127.0.0.1, `:1095` |
| 30 | DC:38, TK:12 | 승인된 결정/운영 규칙 | MERGE = Windows 실제 확인 후, main 병합은 사용자 결정 | 구현됨(지켜짐) | `origin/claude/loop-b`가 `origin/main`에 병합 안 됨(merge-base 확인) |
| 31 | DC:41-44, TK:18 | 사용자 원문 | "MOCK 비주얼 … 결국 없애야 한다", 화면이 비는 기간 금지, 답 전엔 MOCK 의존 기능 안 지움 | 부분 | MOCK 아직 있음(`App.tsx` deriveMock 사용). 순서 원칙은 지킴. 최종 제거는 실제 TD 확인 뒤(TK:18) |
| 32 | DC:50 | 승인된 결정 | CAP-01 정정: 기본은 물체 골라 실제 움직임 + 만드는 규칙 함께 뜯기, 시간 통째는 우클릭 보조 | 구현됨(이 조각 밖 세부는 다른 조각) | `App.tsx:211-213` 주석·뜯기 함수("실제로 움직인 모습 + 만드는 규칙"); 세부 시험은 이 조각 범위 밖 |
| 33 | DC:50 | 사용자 원문 | 처음 켜면 아무것도 돌지 않고 "무엇으로 시작할까요?"만 | 구현됨 | `loop-ui.tsx:342`, `App.tsx:630` `!started` 때 시작 카드 |
| 34 | DC:51(2) | 승인된 결정 | AI 변경: 작은 건 바로, 구조는 승인, 실험 중 바로, 설정 가능, Undo·기록 항상 | 구현됨 | `app/src/loop/ai-apply-policy.ts:1-22` |
| 35 | DC:51(1) | 승인된 결정 | 라이브러리 도입(잡은 덩어리·조각 같은 곳) | 구현됨 | `loop/library.ts`, `desktop/library-store.cjs` |
| 36 | DC:51(4) | 승인된 결정 | clean-room 재구현, 디컴파일 금지, Blender GPL 코드 미사용 | 구현됨(확인 범위 내) | 앱 본체에 bpy/GPL 코드 없음, GPL은 bridge 스크립트만(#5). 디컴파일 흔적 없음(짐작, 전수 아님) |
| 37 | DC:56, DC:70 | 승인된 결정 | 실제 AI·Max·TD·Blender 연결 계속(Issue #30), 설치·과금·토큰·main 병합 제한 유지 | 구현됨(연결) | `desktop/connections.cjs`, `integrations/*`, `integrations/live-max/*` |
| 38 | DC:64, DC:71, TK:87 | 승인된 결정 | Laya는 선호 후보일 뿐 채택·설치 미승인 | 구현됨(없음) · 문서 충돌 | Laya 코드 0건. 단 DC:21(11-08) 사용자가 Laya를 "기본 기능"으로 지정 → TK:87 "지금 범위 밖: Laya/RAVE"와 DC:64가 최신 지시와 충돌한 채 남음 |
| 39 | DC:65 | 승인된 결정 | REAL-AUDIO-01 실제 소리(처음엔 꺼짐·음량 상한·리미터), AUDIO-MIX-Q audio-sum 1/√n | 구현됨 | `app/src/app/audio-engine.ts:3,68-72`(최대 0.5·DynamicsCompressor), `:139` 1/√n; `model/seed.ts:96-97`, `model/types.ts:26` |
| 40 | DC:75 | 승인된 결정 | T03 모델 5개(single 교체·multi 명시 결합·v0 Delay 등) | 구현됨(부분 확인) | `model/format.ts:136` combine 목록, `model/execution.ts:104`; 세부는 다른 조각 |
| 41 | DC:79 | 운영 규칙 | 사용자가 답하지 않은 질문은 승인으로 보지 않음 | 보류·범위 밖(운영) | — |
| 42 | TK:9-11 | 운영 규칙(문서 상태) | "사용자가 할 것": WIN-BUILD-Q·LIB-STORE-Q·PORT-TOKEN-Q 답 대기 | 어긋남(문서가 낡음) | 코드는 이미 승인·구현으로 적음: `.github/workflows/windows.yml:1` "WIN-BUILD (사용자 승인 2026-11-07)", `desktop/library-store.cjs:2` "LIB-STORE-Q (사용자 승인 2026-11-07)", `desktop/link-token.cjs:2` "PORT-TOKEN-Q(사용자 승인 2026-11-07)". TASKS가 대기라고 거짓 표시. TK:39도 같음 |
| 43 | TK:53 | 사용자 원문(2026-11-06 21:07) | UX-MULTISELECT Shift 범위·Ctrl 더하기·Ctrl+A, 공통 규칙 하나 | 부분 | `app/src/app/list-selection.ts`(+test). 시간 막대 순간·버전 목록은 남음(문서도 [~]) |
| 44 | TK:54 | 실앱 버그 | STREAM-PICKER-REACH TD로 보낼 것 고르기를 늘 보이게 | 구현됨(문서 [x]) · 문서 불일치 | TK:38 수정 순서에 아직 첫 항목으로 남음(낡음) |
| 45 | TK:55 | 사용자 원문 | COPY-DELETE TD 복사본 앱에서 지우기, /cw_versions 안만, 실행 취소 | 구현됨 | `version-tree.tsx`·`external-edits.ts`·`loop/external-history.ts` "복사본 지우기", TD unbranch `integrations/tests/test_touchdesigner.py` |
| 46 | TK:56 | 실앱 버그 | FPS-QUANT 15% 일찍 허용 | 구현됨 | `touchdesigner_setup.py:989-990`, `blender_bridge.py:820` |
| 47 | TK:58-73 | 실앱 버그(여러 개) | AI-ERR-TEXT·EDGE-HALO·SPLIT-CROWD·TOAST-STUCK·PANE-REFIT·HINT·LIBRARY-ESC·BLENDER-F32·OSC-F32·MANUAL-STALE·EDGE-LIST-TEXT·NODE-ADD-OVERLAP·TD-REFIT·TD-PLUG-OVERLAP·RELOAD-REPLAY·TIMELINE-DRIVEN | 구현됨(코드 흔적 확인, 실앱은 문서 주장) | `local-ai-error.ts`, `design.css`/`workspace.css` `.react-flow__edge-path`·`@container`·`max-height:none`, `pane-refit.ts`(+test), `toast.test.tsx`, `blender_bridge.py` 32비트 짧은 소수, `desktop/connections.cjs` Math.fround, `manual-truth.test.ts`, `node-tools.tsx:20-24`(+160), `td-structure.ts` shapeKey |
| 48 | TK:74 | 사용자 판단 필요 | ROUTE-UNDO-VALUE 잇기 실행 취소 시 받은 값을 켜기 전 값으로? | 보류·범위 밖 | 사용자 결정 대기, 코드 없음 |
| 49 | TK:75 | 사용자 원문 계열 | TIMELINE-HAND 앱이 안 한 변화 표시(momentChanges) | 구현됨 | `loop/td-structure.ts` momentChanges, `td-structure-view.tsx`, `external-history` touch |
| 50 | TK:76 | 사용자 원문 | TIMELINE-UP 확대·축소·집기·"시간 단위로 편집" | 부분 | 확대·이동은 됨(문서). 편집은 TIMELINE-EDIT-Q 답 대기 |
| 51 | TK:77 | 사용자 원문 | TD-PAUSED-SYNC 멈춘 TD에서도 값·구조 이어짐 | 구현됨 | `touchdesigner_setup.py:924-925,1003-1008` 펌프 |
| 52 | TK:79-84 | 여러 요구 | E3 후속·미리보기 결과 위·음성 입력·외부 구조 불러오기·T06~T12 등 | 안 됨/보류 | 문서상 미완 |
| 53 | TK:90 | 사용자 원문 | EDGE-CLICK-DELETE 선 눌러 Backspace/Delete로 끊기(실행 취소) | 구현됨 | `structure.tsx:42-53` edge.disconnect |
| 54 | TK:91 | 사용자 원문 | EDGE-VCV "VCV Rack에서 선 연결하는 방식을 훔쳐오자" — 끝 옮기기·빈 곳 끊기·색·Ctrl+끌기 복제 | 구현됨 | `structure.tsx:105,114-129`, `app/e2e/node-tools.spec.ts`. ※ 원문은 "구현 전 VCV 비교표+권장안을 사용자에게" — 비교표 제시 여부는 이 조각에서 확인 못 함 |
| 55 | TK:94 | 사용자 원문 | BLENDER-PIC-QUALITY 화질 낮음(480px)·프레임 낮음 | 안 됨 | 문서 "고침 없음". Blender 상한 초당 10장(TICK_SECONDS 0.05, `blender_bridge.py:52`) 그대로 |
| 56 | TK:95 | 사용자 원문 | BLENDER-PIC-INTERACT "화면 그 결과물과 내 직접 상호작용" | 안 됨 | 문서 "고침 없음", 코드 없음 |
| 57 | TK:98-100 | 사용자 원문 | BLENDER-EDIT-TRANSFORM 위치·회전·크기 고치기(전 값·실행 취소·드라이버 잠금), PROBE 이름표 | 구현됨 | `blender_bridge.py:245-248` 드라이버=식, 이름표 "cw_amount → CW_Probe" `blender_bridge.py` |
| 58 | TK:103-104 | 사용자 원문/버그 | BLENDER-TD-ONE-WORK·PICTURE-BADGE 제목 줄 "Blender 화면이 TD 안에서 합쳐짐" | 구현됨 | `App.tsx:206` tdHasBlender + 제목 글 |
| 59 | TK:107-109, 117-123 | 사용자 원문 | ZERO-TOUCH-CONNECT "무조건 내가 아무것도 안 해도 … 바로 연결" | 부분 | Blender startup 자동(`integrations/blender_autostart.py`, `install_blender_autostart.py`), TD 시작 파일(`touchdesigner_autostart.py:5-48`). 2단계(앱이 TD를 CW_Start로 직접 켜기)는 승인 대기. TDMCP는 매번 사람이 동의 창을 눌러야 함(`mcp_hub.py` 머리글) → "아무것도 안 해도"와는 아직 거리 |
| 60 | TK:112 | 버그(거짓 표시) | ROUTE-TARGET-MISSING "Blender 장면에 이 값이 없어요 · 잇기는 그대로" | 구현됨 | `app/src/app/route-ui.tsx` |
| 61 | TK:115 | 버그 | PANEL-FILL 패널 안쪽이 칸을 채움 | 구현됨 | `workspace.css` `.free-panel-content > .external-panel{max-height:none}` |
| 62 | TK:43 | AI 제안·설계 | Q-15 남은 것: 잇기 중계를 앱 밖으로(같은 계산 두 곳 금지), 지연 보이기 | 안 됨 | 문서 남은 것 |
| 63 | I2:13,19,29,81,105,146-149 | 승인된 결정(사용자 비용 정책 2026-10-31) | "상시/반복 API 종량제 과금은 사용하지 않는다", API 키 있으면 중단, Secrets만 | 구현됨 | `tools/claude-runner/lib.mjs:30` ANTHROPIC_API_KEY 금지 목록, `test/e2e-fake.test.mjs:67-69`; 앱 AI는 구독 CLI `--permission-mode plan`(`desktop/connections.cjs:179`) |
| 64 | I2:27, 105, 183 | 운영 규칙 | main 직접 push·강제 push·자동 병합 금지, `claude/issue-N-*` 브랜치만 | 구현됨 | `tools/claude-runner/lib.mjs:82` 브랜치 이름 검사 |
| 65 | I2:24, 105, 186 | 운영 규칙 | 단일 인스턴스·이슈당 1회·재시도 없음·킬 스위치(PAUSE) | 구현됨(테스트는 가짜 gh/claude) | `tools/claude-runner/runner.mjs:14` PAUSE 파일, test 폴더 |
| 66 | I2:232, 263, 267, 291 | AI 제안(ChatGPT 검토) | package.json·lockfile·스크립트 변경 거부 가드 + 격리 전 무인 운영 금지 | 구현됨(가드) · 무인 실행은 꺼 둠 | `lib.mjs:131` lockfile 변경 거부, `runner.mjs:8` "--once disabled pending Claude isolation approval"(check-only만) |
| 67 | I2:31, 117, 172, 286 | 운영 규칙 | 실제 통과 전 "완전 자동화됨" 보고 금지 | 구현됨(지켜짐) | 러너는 check-only. 상시 서비스 없음 |
| 68 | A05:168 | AI 제안·설계 | "'연결됨' 하나로 호환을 광고하지 않고 … 별도 capability로 표시" | 부분 | 노드 실행 지원 한 줄(`loop/plan.ts` supportLine, `support-line.test.ts` CW-208). 외부 앱별 capability(구조 편집/왕복/Undo/장치 안전) 따로 표시는 확인 못 함 |
| 69 | A05:55 | AI 제안·설계 | 상태 라벨 DOCUMENTED/HYPOTHESIS/TESTED/USER-APPROVED 구분 | 보류·범위 밖(문서 규칙) | 코드 대상 아님 |
| 70 | A05:37, 52-54 | AI 제안·설계 | TDMCP 등 공식 MCP+AI 기준선 B2 비교 먼저 | 부분 | MCP 실제 시험 기록 MCP:159-184. 같은 과제 3방식 비교 측정은 없음 |
| 71 | RM:3, 214-220 | 운영 규칙(마스터 플랜) | "요약·테스트 개수만 읽고 DONE 금지", 원문→결정→구현→증거 연결 | 보류·범위 밖(운영) | — |
| 72 | RM:197(GAP-002) | 사용자 원문(Issue #33) | AI 기본 호출은 의미 있는 기능 묶음, 노드/파라미터마다 버튼 강제 금지 | 구현됨(짐작 수준) | `app/src/app/ai-groups.ts`(+test) 존재. 노드마다 AI 단추 여부는 이 조각에서 전수 확인 안 함 |
| 73 | RM:199(GAP-004) | 사용자 원문(이전 대화) | 직접 제어/규칙 기반 생성/자율 상호작용 모두 같은 작품에서 | 부분(짐작) | 노드 편집·랜덤·그물은 있으나 세 흐름 통합 시험은 확인 못 함 |
| 74 | RM:205(GAP-010) | 사용자 원문 | 대화 원본/결정 누락 탐지·원문 저장, 자동화 검증 전 완료 주장 금지 | 보류·범위 밖(운영) | — |
| 75 | MCP:5, 75-78 | 사용자 원문 | "Blender MCP를 계획에 추가" = 사용자 직접 확정 | 구현됨(연결) | `desktop/mcp-hub.cjs`, `integrations/mcp_hub.py` blender 서버(Blender Lab MCP), 실제 PC 20.4초(문서) |
| 76 | MCP:154 | 승인된 결정(9.6 사용자 선택) | 앱 내장 AI의 MCP 권한 "제안만 유지 — … 앱 안 AI가 MCP로 바깥 프로그램을 직접 바꾸지 않음" | 구현됨 | 렌더러는 코드를 못 보내고 고정 짓기 이름만 고름(`mcp-hub.cjs:4,10`, `connections.cjs:1409-1414` exactKeys·BUILDS만). 앱 AI는 plan 모드(`connections.cjs:179`) |
| 77 | MCP:135,155 | 승인된 결정 | 임의 코드 실행 도구는 읽기·검사부터, 쓰기는 복사본 장면/패치에서 | 부분 / 어긋남 가능성 | 앱이 `execute_blender_code`·TD `execute_code`로 **쓰기**를 실행(`connections.cjs:1404-1406`) — 사람이 검토한 고정 코드이고 새 장면 CW_Tree·/cw_probe 안 tree_*만 짓지만, 평소 Blender 파일·TD 프로젝트 안에서 돈다(복사본 아님). 사용자가 BACKGROUND-BUILD-01(11-08 19:16)로 MCP 짓기를 지시했으므로 최신 지시가 우선일 수 있음 — 판단은 사용자 확인 필요 |
| 78 | MCP:139 | AI 제안·설계(Claude 9.3) | AI·MCP가 바꾼 것도 외부 변경 기록에 "무엇을·전 값"으로, 사람이 되돌릴 수 있게; 조용히 바뀐 외부 상태 금지; single writer | 안 됨 | MCP 짓기 결과는 상태 글만(`external-panel.tsx:121-136`), 외부 기록·실행 취소 없음. Blender Lab MCP는 "중간 오류 시 변경 남음"(MCP:163)인데 롤백 없음 |
| 79 | MCP:163 ③, MCP:165 | 사용자 승인 아래 설치 조건 | Blender MCP add-on은 평소 설정에서 Auto Start 꺼야(코드 실행 서버) — "앱이 연결할 때만 켬" | 구현됨(코드 주장) · 실제 PC 필요 | 커밋 e23470e "평소 설정·자동 시작 끔·앱이 연결할 때만 켬", `connections.cjs:1419` mcp start 요청. 실제 Blender add-on 설정은 PC에서 확인 |
| 80 | MCP:164 ①②, MCP:171 | 실제 확인 기록 | TDMCP Yolomode 끔, 동의 창은 사람이 | 구현됨(허브가 대신 누르지 않음) · 실제 PC 필요 | `mcp_hub.py` 머리글 "허브는 그 창을 대신 누르지 않는다" |
| 81 | MCP:65, 106 | AI 제안·설계 | MCP 전용 UI·에이전트 4개 만들지 않음, 하나의 Tool Intent → Provider 선택 | 부분 | 전용 패널 없음(외부 패널 한 줄 `external-panel.tsx:79`). 공통 Capability Router는 없음(BUILDS 표뿐) |
| 82 | MCP:142 | AI 제안·설계 | 이미 있는 브리지 기능을 MCP로 다시 만들지 않음 | 구현됨 | 값·구조·클립은 기존 다리 그대로, MCP는 짓기에만 |
| 83 | MCP:86, MCP:20 | 라이선스 규칙 | TDMCP .tox 재배포물에 포함 금지 | 구현됨(확인 범위) | 저장소에 TDMCP.tox 없음(integrations 목록) |
| 84 | MCP:168 | 실제 확인 기록 | vork 렌더 불가(GTX 1660 SUPER) | 보류·범위 밖 | 코드 연동 없음 |
| 85 | MCP:36, 90-93 | 사용자 요청 반영 계획 | Ableton MCP 후보 비교·Live 원래 커넥터 유지 | 부분 | 기존 `integrations/live-max/CW Bridge.amxd`·`cw_live.js` 유지. MCP는 시험만(앱 연결 없음, `mcp-hub.cjs` BUILDS에 Live 없음) |
| 86 | PR41:4-7 | 운영 규칙 | 문서만, 기존 내용 삭제 안 함, 병합은 사용자 확인 후 | 보류·범위 밖 | 닫힌 PR, 요구 없음 |

## 상태별 개수 (86항목)
- 구현됨: 52 (그중 "실제 PC 필요" 단서 붙은 것 포함)
- 부분: 19
- 안 됨: 9 (#12, #17, #22, #23, #52, #55, #56, #62, #78)
- 어긋남: 1 확정(#42 문서 거짓 대기 표시) + 1 가능성(#77)
- 보류·범위 밖: 11
(일부 항목은 두 상태를 함께 적어 합이 정확히 86이 아니다.)

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 어긋남/안 됨/부분, 심각한 순)

1. **결과 창 타임라인 없음 + 문서 충돌** — BACKGROUND-BUILD-01 사용자 원문 "타임라인 선택이 안 됨 → 결과 창에 타임라인"(DC:24-25)이 코드에 없음(TK:23 미완). 게다가 옛 규칙 "Result 상시 타임라인 금지"(RM:208 GAP-013, TK:76)가 정정되지 않아 다음 작업자가 반대로 판단할 위험.
2. **AI 투입 기본 기능 전부 없음** — AI-STRUCT-CORE(DC:21) Laya·MAP-Elites·DDSP·Wekinator식·CLAP, "구조 없는 재료" 표시 모두 코드 0건. 또 TK:87·DC:64의 "Laya 범위 밖/미승인"이 11-08 지시와 충돌한 채 남음.
3. **MCP 짓기가 되돌릴 수 없고 기록이 없음** — BACKGROUND-BUILD-01은 MCP로 뒤에서 짓지만(`connections.cjs:1409`) 결과가 외부 기록·앱 실행 취소에 안 남고, Blender MCP는 중간 오류 때 변경이 남음(MCP:163). 원본 보호·Undo 원칙 대비 부족. 9.6의 "임의 코드 도구는 읽기·검사부터·복사본에서"와도 어긋날 수 있음(#77, 사용자 확인 필요). 짓기 목록도 세계수 시험 3개뿐(#15 부분).
4. **같은 계산 두 번·그물 정지 시 값 복구 없음** — 승인된 CW-EXT-ROLE-DEDUP "같은 계산 두 번 금지"(DC:28)인데 FOUR-01이 Max의 scale→mtof를 앱도 계산(`four-program.ts:58`); MESH-01 그물을 멈춰도 TD·Max·Blender 값 원래대로 안 돌림(`mesh-runner.ts`), 증거 등급·주 담당 표시 없음(DC:29).
5. **TASKS가 사실과 다름** — WIN-BUILD-Q·LIB-STORE-Q·PORT-TOKEN-Q를 "사용자 답 대기"라고 하지만 코드에는 2026-11-07 승인·구현으로 적혀 있음(`windows.yml:1`, `library-store.cjs:2`, `link-token.cjs:2`). 그 밖에 Blender 그림 화질·직접 상호작용(TK:94-95), ZERO-TOUCH(TDMCP 동의를 매번 사람이)도 아직 부분/안 됨.
