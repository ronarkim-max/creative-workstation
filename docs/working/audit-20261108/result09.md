# 조각 09 검증 결과 (읽기 전용 감사)

코드 기준: `/home/claude/cw-dev`, 브랜치 `claude/pd-00-02-first-artwork`, HEAD `1677c27` (수정·커밋·체크아웃 안 함, 시험 실행 안 함 — 코드 읽기·grep만).

## 읽은 파일

| 파일 | 줄 수 | 끝까지 읽음 |
|---|---|---|
| corpus-head/docs_working_CURRENT_STATE.md | 331 | 예 (1–331) |
| corpus-docs/docs_master-execution-plan-20261106__ARCHIVE_SECTION_INDEX_20261107.md | 822 | 예 (1–822) |
| corpus-head/docs_archive_00_새대화_인계안내.md | 299 | 예 (1–299) |
| corpus/17.md (Issue #17) | 43 | 예 (1–43) |
| **합계** | **1495** | |

참고: ARCHIVE_SECTION_INDEX는 archive 00~28의 절 제목·행번호 색인일 뿐이라 요구는 L3의 운영 규칙 하나만 뽑았다(절 제목에 붙은 DL 상태는 archive 00 항목과 같아 그쪽에 묶음). CURRENT_STATE는 대부분 진행 기록이라, 거기 적힌 사용자 원문·승인 결정과 "완료/확인됨" 주장을 항목으로 삼았다.

## 항목 표

출처 약어: CS = CURRENT_STATE.md, IX = ARCHIVE_SECTION_INDEX, A00 = archive 00 인계안내, I17 = Issue #17.

| # | 출처 파일:줄 | 출처 종류 | 요구 (짧은 인용 + 요지) | 상태 | 증거 / 이유 |
|---|---|---|---|---|---|
| 1 | CS:5-6,14-15 | 사용자 원문 | "컴퓨터 유즈가 아니라 … MCP 사용해서 뒤에서 만든 다음 내 화면에는 결과물만" — 앱이 MCP로 뒤에서 짓는다 | 구현됨 + 실제 PC 필요 | `desktop/connections.cjs:1409-1443` mcpBuild/mcpBuildSteps, `desktop/mcp-hub.cjs`, `integrations/mcp_hub.py`. 버튼 `external-panel.tsx:79,121` McpBuildRow. 문서 스스로 "사람이 눌러 본 확인은 아직"(CS:14) — 앱 버튼으로 세 짓기를 눌러 결과가 뜨는지 봐야 함 |
| 2 | CS:6 | AI 설계(안전) | "렌더러는 앱에 든 짓기 이름만 고른다(코드를 보내지 못함)" | 구현됨 | `connections.cjs:1410-1412` exactKeys(['build']) + `Object.hasOwn(BUILDS…)`, 코드는 앱의 integrations 파일에서만 읽음(1415) |
| 3 | CS:8 | 승인된 결정(MCP 설치 허락) + 안전 | TD: "Yolomode 늘 끔, 앱이 켠 것만 끊길 때 끔" · "Allow full control을 사람이 누름(토큰 메모리만)" | 구현됨 / 동의는 실제 PC 필요 | `touchdesigner_setup.py:385-415` (_mcp_ours, Yolomode False), `mcp_hub.py:72-73` 토큰을 허브 메모리 속성에만. 동의는 사람이 누름 — 실제 TD에서만 확인 가능 |
| 4 | CS:9,13 | AI 기록 | 시작 파일 CW_Start_*.toe 다리 갱신 | 안 됨 | 문서 스스로 "아직 옛 다리". 코드로는 확인 불가(.toe는 사용자 PC) |
| 5 | CS:10 | AI 설계(안전) | Max MCP: 구조 도구만(허용 목록) · 중간 실패하면 이번에 더한 물체만 되돌림 · 같은 이름이 있으면 짓지 않음 | 구현됨 | `mcp_hub.py:34` MAX_STEP_TOOLS, `:154-155` 허용 목록 밖이면 거절, `:160-181` roll_back, `connections.cjs:1437-1438` 이미 지은 물체 있으면 거절 |
| 6 | CS:10 | AI 설계(안전) | Max 에이전트 Node: "127.0.0.1만·브라우저 Origin 거절" | 구현됨 | `integrations/live-max/cw_max_mcp_node.js:13,19-20` (HOST, cors false, allowRequest가 origin·주소 검사) |
| 7 | CS:11 | AI 기록(결함 고침) | `hip~`(Pd 물체) → `svf~ 3800 0.5` | 구현됨 | `tree/make_tree_maxpat.py:141`, `creative_workstation_tree.maxpat:807` |
| 8 | CS:12 (원문은 커밋 4eadf65) | 사용자 원문 | "결과 창에는 TD·Blender·겹치기 나누지 말고 하나의 완성된 결과물만" · "TD로 보면 화질이 개구려짐" | 구현됨 | 커밋 a12eca1: `App.tsx`가 `mix = {...links.mix, mode:'front', front:'td'}`로 고정, PictureMixControl 없앰, `td-structure.ts` 품질 기본 'high'. e2e `loop.spec.ts` "TD(합친 최종) 하나만 보인다" |
| 9 | CS:13 (원문 4eadf65) | 사용자 원문 | "타임라인 선택이 안 됨 → 결과 창에 타임라인" | 안 됨 | `result-stage.tsx` 등 결과 창에 타임라인 없음(grep으로 timeline/타임라인은 `td-structure-view.tsx`에만 있음). 문서도 "서브 에이전트 작업 중"으로 미완 |
| 10 | CS:13 (원문 4eadf65) | 사용자 원문 | "프레임 드랍" · CPU 부하 — Blender 미리 그리기 + TD 실시간 효과 | 안 됨 | 문서 스스로 남은 것. 해당 코드 없음(TD 프레임마다 JPEG 그대로) |
| 11 | CS:10, 27 | 사용자 원문 | "Max 소리가 하나도 안 남" → 고칠 결함 | 실제 PC 필요 | 오디오 출력을 SMSL ASIO로 바꿔 소리 남(사용자 "들려"). 그런데 CS:27은 세계수 패치 소리를 "아직 귀로 확인 안 함(level만 읽음)". 실제 Max에서 tree 패치를 귀로 들어 봐야 함 |
| 12 | CS:17-22 | 사용자 원문 | "블렌더로 씨앗에서 … 나무가 되는 과정을 3D로 · TD로 모션·이펙트 · 맥스로 사운드" — 세 프로그램이 각자 만들고 앱은 잇기만 | 구현됨 (품질은 실제 PC 필요) | `integrations/tree/tree_blender.py`, `tree_td.py`, `make_tree_maxpat.py`, `app/src/loop/tree-work.ts`(TREE_CHANNELS, TREE_LEVEL_LAW `min(1, 4 * x)`), 시작 카드 `loop-ui.tsx:340` "세계수", `App.tsx:409` beginTree, 시험 `tree-work.test.ts` |
| 13 | CS:19 | AI 설계(원본 보호) | Blender 스크립트는 "새 장면 CW_Tree만, 저장 안 함" | 구현됨 | `tree_blender.py:5,20`, 파일에 save_mainfile 호출 없음 |
| 14 | CS:20 | AI 설계(원본 보호) | TD는 "/cw_probe 안 tree_*만, tree_td_off.py로 되돌림" | 구현됨 | `tree/tree_td_off.py:1-8` (tree_* 지우고 out_picture 입력 되돌림) |
| 15 | CS:24 | AI 기록("고친 것") | "growth … 0.0015 넘게 바뀔 때만" | 어긋남 (문서만, 가벼움) | 코드 `tree_blender.py:682`는 `0.004`(커밋 a95f2ec "growth 0.004 넘게"). 같은 파일 680줄 주석과 CS:24는 아직 0.0015 — 문서가 낡음 |
| 16 | CS:17, 25-27 | 사용자 원문 | "진짜 웅장한 세계수처럼" — 품질 | 실제 PC 필요 / 부분 | 문서 스스로 남은 것: 잎 모양·Eevee 그림자·빛줄기·반딧불이 거의 안 보임(CS:26-27). 화면으로만 판단 가능 |
| 17 | CS:29-30 | 사용자 원문 | "앱 입자라는 걸 없애고 모든 거를 맥스, TD, 블렌더, 에이블톤으로 … 서로서로 상호작용" | 구현됨 (네 프로그램 작품 범위에서) | `loop/mesh.ts`, `app/mesh-runner.ts:1-5` "앱은 그림·소리를 만들지 않는다"·"받지 못한 값은 지어내지 않는다". 시작 카드 버튼은 `beginMesh`(App.tsx:630/635). 앱 입자를 쓰던 `beginFour`(App.tsx:360)는 더 이상 어디에도 이어지지 않음. 주의: 작품 1·입자 예제 등 다른 시작 카드는 앱 입자를 그대로 씀 — 사용자 말이 전체 앱인지 이 작품만인지는 짐작 |
| 18 | CS:33-34 | AI 결정(안전) | Live는 받기만: `LIVE_WRITE_SAFE = false`, Blender → Live 잇기 안 만듦 | 구현됨 / 근본 원인 안 됨 | `mesh.ts:161-162,189-190`, `mesh-runner.ts:86` Live 4번/초·1% 제한. 사용자 요구 "서로서로" 중 Live로 쓰기는 아직 빠짐(원인 LIVE-HANG 확정 못 함) |
| 19 | CS:33 | AI 기록 | Live 다리 TCP keepalive — "저장소 cw_max_net.js — amxd 안에는 아직 안 넣음" | 부분 | `live-max/cw_max_net.js:30` setKeepAlive. amxd 안에는 없다고 문서가 말함(바이너리라 확인 안 함) |
| 20 | CS:34 | AI 기록 | "화면 위에 다른 판(TD로 보내기 · 저장 안 한 작업 알림)이 겹침 — 고칠 것" | 안 됨 (짐작) | 고쳤다는 기록 없음. 화면으로 확인해야 함 |
| 21 | CS:37-40 | 사용자 원문 | "블렌더·TD·맥스·에이블턴 다 활용해서 하나의 작품 … 선택·분리·결합" | 부분 | FOUR-01 코드는 남음(`loop/four-program.ts`, `app/four-panel.tsx`, `app-to-td.ts`, e2e `four-program.spec.ts`). 그런데 고르기·뜯기·결합은 **앱이 그린 부분**(3D 표면·입자)에만 됨. MESH-01·TREE-01 뒤에는 앱이 그리지 않으니, 결과 화면에서 외부 프로그램 그림을 눌러 원인 OP/물체로 가는 길이 없음(CS:226 "TD·Blender 화면의 픽셀을 눌러 원인 OP를 찾는 것은 아직 없음"이 지금도 그대로). BACKGROUND-BUILD-01 원문의 "그 결과물을 기반으로 수정·편집·뜯어내기·분해·분리·조립"과도 연결됨 |
| 22 | CS:43 | AI 기록 / ASSUMPTION | "같이 받는 것" 체크가 판을 다시 열면 풀림 · 앱 그림→TD 켜기가 파일에 저장 안 됨 | 안 됨 | 문서 스스로 남은 것 |
| 23 | CS:46-47 | 사용자 원문("실질적으로 결과물을 낼 수 있는 구조부터") | 빈 작품에서 AI가 짓되 "늘 쓰던 구조 제안 경로(검사·돌려 봄·변경 검토·실행 취소)로" | 구현됨 | `App.tsx:421-425` beginAINew → autoPlan → `panels.tsx:123-125` proposePlan. 시험 `loop/ai-new-work.test.ts` |
| 24 | CS:52 | 사용자 지시("M1 문제 해결") | Max 상자 글은 저장된 .maxpat에서, 확실하지 않으면 옮기지 않음 | 구현됨 | `live-max/cw_max_patch.js:18-22`, `loop/max-to-expr.ts:21`, 시험 `max-to-expr.test.ts` |
| 25 | CS:53 | 사용자 지시("M2 재확인") | 새 .maxpat 파일을 `max-rules`에 쓰고 운영체제로 연다 | 구현됨 | `connections.cjs:1368` maxRulesDir, maxRulePatch |
| 26 | CS:63 | 승인된 결정 | "Tripo 계속 막음" | 구현됨 | app/src·desktop·integrations에 tripo 글자 0 |
| 27 | CS:63 (근거 MCP_TRIPO_VORK…:154) | 승인된 결정 | "앱 안 AI는 제안만" = 앱 안 AI가 MCP로 바깥 프로그램을 직접 바꾸지 않음 | 구현됨 | MCP 짓기는 앱에 든 BUILDS 이름만(항목 2), AI 경로에서 mcpBuild를 부르지 않음(mcpBuild 호출은 external-panel 버튼뿐). 참고: 앱 작품 안에서는 `ai-apply-policy.ts`가 값 8개 이하·실험 중·"늘 바로" 설정이면 바로 적용(인터뷰 7라운드 요구) — "제안만"과 다른 범위라 어긋남은 아니지만 사용자에게 설명이 필요할 수 있음 |
| 28 | CS:63-64 | 승인된 결정 | MCP 설치 허락, vork 설치 허락 — vork는 GPU 미지원으로 렌더 불가 | 보류·범위 밖 | 앱 코드에 vork 연결 없음(조사 결과만) |
| 29 | CS:66, 75 | 운영 규칙 | TD는 그 단계만 화면 클릭 · 명령은 `bg.vbs`로 · "앱 열기"는 Blender·TD를 하나 더 켬 | 범위 밖(운영) | 사용자 PC 운영 규칙. 코드 검증 대상 아님 |
| 30 | CS:69 | 운영 규칙 | 브랜치 push, main 병합 안 함 · 실행본 제자리 갱신은 옛 것 백업 | 범위 밖(운영) | 저장소에서 판단 불가(사용자 PC) |
| 31 | CS:70 | AI 기록("손 안 대고 연결") | Blender startup 자동 시작 · TD 시작 파일 자동 연결 | 실제 PC 필요 | `integrations/install_blender_autostart.py`, `blender_autostart.py`, `touchdesigner_autostart.py` 있음. 실제 재시작해서 붙는지 봐야 함 |
| 32 | CS:84 | 승인된 결정(사용자 선택 "구독 CLI로 연결") | 표준 입력만, 인자 고정(Claude `-p --permission-mode plan`, Codex `exec --sandbox read-only`), 빈 임시 폴더에서 돌리고 지움, JSON 한 덩어리만, 종량제 API·키 복사 없음 | 구현됨 | `connections.cjs:162-183` (CLI_MODELS, mkdtempSync, 고정 args, rmSync), extractJson. 시험 `desktop/local-models.test.cjs`. Codex는 사용자 PC PATH에 없어 실제 확인 안 됨 |
| 33 | CS:84 | AI 기록 | 버튼 이름 아직 "로컬 AI에게…"(후속 정리) | 안 됨 (가벼움) | 문서 스스로 후속 |
| 34 | CS:83 | 사용자 요구(짐작) | Claude·GPT를 고르면 버튼·알림·실행 취소 이름이 그 이름으로 | 구현됨 | `app/ai-name.ts`, 시험 `ai-name.test.ts` |
| 35 | CS:88, 96, 98 | AI 설계 / 보류 결정 | 식 소리는 AudioWorklet에서 식 트리 해석(eval 없음) · 임의 코드(JS·GLSL)는 CODE-NODE-Q 대기 | 구현됨 / 임의 코드는 보류 | `loop/expr-voice.ts:130-158`, `model/expr.ts:2`. app/src 비시험 코드에 eval/new Function 0 |
| 36 | CS:78-80, 87 | AI 기록 | PD-12 기록 노드 · PD-10 도구 재바인딩·휴지통 · PD-09 갈래 비교(점수 없음) · PD-08 state 단자 | 구현됨 (시험 이름 근거) | `loop/recording.ts`+`recording.test.ts`, `loop/skill.ts`(trashSkill)+`pd10-tool.test.ts`, `loop/branch-compare.ts`+`pd09-branch.test.ts`, `model/relation-ports.ts`+`pd08-relation.test.ts`. 실제 Live·PC 확인은 문서상 일부만 |
| 37 | CS:91 | AI 기록 | PD-04 "경계 궤적(잘린 입력을 원래 기록으로)은 아직" | 부분 | 문서 스스로 미완 |
| 38 | CS:94 | AI 기록 | 작품 1 "바람은 아직 MOCK 신호" | 부분 | 문서 스스로 MOCK |
| 39 | CS:106-108 | AI 기록("고침(미확인)") | 2초마다 `flushStorageData()` + 종료 직전 · React Flow 경고 고침 | 구현됨(코드) / 실제 PC 필요 | `desktop/main.cjs:269` flushStorage. 이어서 하기·경고 사라짐은 Windows 실행본으로 확인해야 함 |
| 40 | CS:110 | AI 기록(실제 TD 결함 고침) | `chopexecuteDAT` · `saveByteArray(".jpg", quality=…)` | 구현됨 | `touchdesigner_setup.py:99,869,992` |
| 41 | CS:112 | AI 기록 | 세 길 동등성(사람·CLI·AI) 12명령 · CLI엔 되돌리기 없음(원래 파일을 덮지 않는 것이 그 역할) | 구현됨 | `app/tools/equivalence.test.ts`, `tools/cw.ts` |
| 42 | CS:118-120 | 승인된 결정(TD-EXPR-Q "값으로 넣고 알리기") | TD 안 ast 안전 목록으로 꽂기·다시 둘 다, 목록 밖은 그때 값 + 알림, `9**9**9` 같은 것 막음 | 구현됨 | `touchdesigner_setup.py:477-484` _safe_expr, `:588,715` 사용처 |
| 43 | CS:123-124 | AI 설계 | 하나씩 꺼 보기(작품은 그대로) — 원인 짐작 대신 실제 계산 | 구현됨 | `app/cause-probe.ts` |
| 44 | CS:127 | 승인된 결정(RANDOM-BROKEN-Q "가끔 남기기") | 자라난 그물에 가끔 0-지연 고리, 시작 설명에 밝힘 | 구현됨 | `App.tsx:344` "안 도는 고리" 설명 |
| 45 | CS:131 | AI 설계(사람 결정 보호) | "Delay 넣어 풀기"(한 거래), 자동으로 고치지 않음 | 구현됨 | `structure.tsx:155` |
| 46 | CS:148 | 승인된 원칙(BIND-01) | 라이브러리 TD 조각 바깥 입력을 사람이 고름 | 확인 안 함(짐작상 구현) | 이 감사에서 코드 위치를 따로 찾지 않음 |
| 47 | CS:171-172 | 운영 규칙 | 화면 시험 병렬 안 씀 · push 전 전체 검사 · PR CI 전체 필수 | 범위 밖(운영) | 지켰는지는 저장소에서 판단 불가 |
| 48 | CS:176-177, 189 | 승인된 결정(UCR-FORMAT-Q "진행") | 저장 형식 v3: 외부 잇기가 작품 구조의 노드·연결, 옛 v2는 열 때 옮김(원래 파일 그대로) | 구현됨 | `model/types.ts:261` schemaVersion 3, `model/format.ts:287-289` v2 옮김, `migrateLinksIntoGraph` |
| 49 | CS:183-184, 189 | 승인된 결정(EXT-ADOPT-Q "값만") | TD·Blender 복사본의 고정 값만 원래로, 단계 더하기·빼기 안 함 | 구현됨 | `loop/td-structure.ts:214` adoptableChanges |
| 50 | CS:185 | 운영 규칙 | Draft PR #52 "병합 금지" | 범위 밖(운영) | — |
| 51 | CS:189-190 | 승인된 결정(CI-AUTO-Q "PR·main만") | CI는 PR과 main push에만 자동, 손으로도 | 구현됨 | `.github/workflows/check.yml` on: workflow_dispatch, pull_request, push main |
| 52 | CS:196-197 | AI 설계 | NaN·무한 값 막기 · 결과 한 바퀴 예외면 그 바퀴만 건너뛰고 알림 | 구현됨 | `result-stage.tsx:338` "이 바퀴는 건너뛰었어요" |
| 53 | CS:204 | AI 설계 | 라이브러리 내보내기/가져오기: 덮지 않고 더하기만, 같은 ID 건너뜀, 200개·16MB 상한, 되돌리기 | 구현됨 | `loop-ui.tsx:188`, 시험 `library-transfer.test.ts` |
| 54 | CS:209-211 | AI 설계 / ASSUMPTION | 버전(실험 갈래) 자동 저장 최근 32개, 다른 작품에 붙지 않게 | 구현됨 | `app/recovery.ts:60` VERSIONS_KEY, 시험 `recovery.test.ts` |
| 55 | CS:221 | AI 판단(사용자 결정 대기) | TD·Blender 복사본에서 원래로 부분 채택은 TD-WRITE와 부딪혀 사용자 결정 없이 안 함 | 보류·범위 밖 | 값만 하는 EXT-ADOPT는 됨(항목 49) |
| 56 | CS:245 | 결정 요청(LICENSE-BLENDER-Q) | bpy 스크립트 공개 시 GPL 호환 필요 — 배포 전 결정, "저장소에 LICENSE 파일 없음" | 보류 | 저장소 루트에 LICENSE 아직 없음(ls 확인) |
| 57 | CS:274 | AI 설계(Q-01) | `expect`(앱이 본 값)가 다르면 덮지 않고 거절 | 구현됨 | `blender_bridge.py:351-367`, `touchdesigner_setup.py` `_apply_set`(expect 검사) |
| 58 | CS:275 | AI 설계(Q-05) | 못 읽은 라이브러리 기록은 `cw.library.v1.unreadable`에 따로 보관(덮지 않음) | 구현됨 | `loop/library.ts:198` |
| 59 | CS:280 | AI 설계(Q-18) | 식이 든 조각은 꽂기 전 식 목록 확인 · 위험 모양 거절(거부 목록 — 완전한 막기 아님) | 구현됨 / 근본 격리는 안 됨 | `connections.cjs:1021` RISKY_EXPR. 문서 스스로 "진짜 격리는 근본 해결로 남음" |
| 60 | CS:298-304 | AI 설계 / ASSUMPTION | 자동 저장 0.8초 · 바꾸기 전 확인 · 직전 작업 · Electron에서는 닫기 확인 안 씀 | 구현됨 | `app/recovery.ts:13-14` AUTOSAVE_KEY·PREVIOUS_KEY, `recovery-ui.tsx` |
| 61 | CS:309-311 | AI 설계(Q-01·Q-02) | 외부 명령은 프로그램이 실제로 해 본 뒤 CWK1 답, 3초 무답은 unknown(성공 아님), 외부 되돌리기는 적용 답 뒤에만 기록 이동 | 구현됨 | `touchdesigner_setup.py:277-302` CWK1, 시험 `external-undo-unknown.test.ts`. 실제 TD·Blender에서는 문서상 일부만 확인 |
| 62 | CS:322-323 | AI 설계 / ASSUMPTION | 소리 "이것만·끄기", 작품에 기록 안 함 | 구현됨 | `app/sound-ui.tsx:20-21` |
| 63 | CS:327-328 | 승인된 결정(AUDIO-MIX-Q 여러 개 섞기) | `audio-sum`(1/√n), 새 작품 Result 소리 입력은 multi, 옛 파일은 그대로 | 구현됨 | `model/types.ts:26-29`, `execution.ts:104`, `model/seed.ts:97` |
| 64 | IX:3 | 운영 규칙 | "한 줄 요약으로 개발하지 말고 원문 전문 및 최신 Issue #40 정정을 읽는다" · 행번호는 그 SHA에서만 | 범위 밖(운영) | 개발 절차 규칙. 코드 검증 대상 아님 |
| 65 | A00:15-21 | 승인된 원칙(옛 인계) | 인간 직접 창작 + AI 더 깊은 접근 · 자유 실험과 의도 중심 제작 분리 병행 · 음악→영상 강제 금지 · 기존 프로그램+AI로 충분한지 계속 반증 | 부분 | 실험 B·버전 나무·"취향으로 거르지 않는" 랜덤(App.tsx:344)은 있음. "독립 앱이 필요한가 반증"은 BACKGROUND-BUILD-01 사용자 말("이렇게 할 거면 이 프로그램 만들 이유가 거의 없어져")과 이어지는 열린 질문 — 코드로 답할 수 없음 |
| 66 | A00:29 | 운영 규칙 | 우선순위: 최근 사용자 정정 > 승인된 원칙 > 명세 승인 > AI 제안 > 폐기 가설, 바꾸면 결정 기록에 새 ID | 범위 밖(운영) | — |
| 67 | A00:36 | 승인된 결정(방향) | 결과↔구조 View 전환 · 결과 옆 구조 편집 · 도킹·창 분리·듀얼 모니터 · Follow/Pinned · 국소→전체 탐색 · 모호한 결과의 다중 원인 | 부분 | View 전환·나란히(`app/view.ts`), 떠 있는 판(`free-panel.tsx:233` detach/dock), `inspector.tsx:93-101` Follow·Pinned, 원인 보기(PD-03). 운영체제 창을 따로 떼어 듀얼 모니터로 보내는 것은 찾지 못함(짐작상 안 됨) |
| 68 | A00:43 | 승인된 결정(DL-039) | 혼합형: 결과에서 직관적인 것은 직접, 정밀 값·알고리즘은 사이드 패널/구조에서 | 구현됨 | 결과 위 직접 조작(`object-ui.tsx`, PD-03 "지금 한 번만 vs 앞으로의 규칙"), Inspector·구조 화면 |
| 69 | A00:48 | 승인된 결정(DL-040) | 선택 직후 조작기는 최소, 나머지는 요청 때 펼침 | 확인 안 함 | 이 감사에서 따로 확인하지 않음 |
| 70 | A00:53,58 | 승인된 결정(DL-041·042) | 대상 유형별 기본 도구 + 마지막 도구를 **대상 유형·작업 공간별로 기억**, "AI가 사용 중인 도구를 무단 교체해서는 안 된다" | 안 됨 | app/src에 도구 기억 코드 없음(lastTool·기억·localStorage grep 0) |
| 71 | A00:63 | 승인된 결정(DL-043) | 스키마(타입·범위·단위)에서 기본 편집 UI 생성 + 필요하면 AI 특수 편집기 | 부분 | 기본 UI는 구현됨: `inspector.tsx:25-38`(param.min/max/unit으로 슬라이더·숫자). AI 특수 편집기는 없음 |
| 72 | A00:67-76 | 승인된 결정(DL-044·045·046) | AI 편집기 미리보기 후 적용 · 기존/새 UI 비교·전환 · 작품별 제거/공용 삭제 · 휴지통 | 안 됨 (휴지통만 다른 곳에 있음) | 편집기 UI 단위 기능 없음. 휴지통은 도구(스킬)·라이브러리에만(`loop/skill.ts` trashSkill, `skill-tools.tsx`) |
| 73 | A00:81 | 승인된 결정(DL-047) | 전역 AI 패널 + 선택 대상에서 부르는 맥락형 AI, 부르는 위치만으로 무제한 권한 주지 않음 | 구현됨 | `panels.tsx:36,65-71`(맥락 범위를 열 때 고정, 범위 안 값만), 제안 `scope` |
| 74 | A00:86 | 승인된 결정(DL-048) | 관련 구조는 넓게 보되 수정은 허용 범위만, 범위 밖은 이유·영향을 알리고 추가 승인 | 부분 | `model/session.ts:22,319` 범위 밖 쓰기면 제안 전체 거절('out-of-scope'). "이유를 알리고 추가 승인 받기" 흐름은 찾지 못함 |
| 75 | A00:91,105 | 승인된 결정(DL-049·051) | 위험도별 승인(저위험 자동, 위험하면 검토) + 다층 게이트 + 작품·작업별 자율성 설정 | 부분 | `loop/ai-apply-policy.ts`(값 8개 이하 바로·구조는 검토·실험 중 바로·설정 3종). 격리 스냅샷 검증·장치·파일 영향 평가 같은 다층 정책은 없음 |
| 76 | A00:105,122,189 | 승인된 결정(안전) | 여러 외부 도구 실행을 Undo 하나로 원자 복구한다고 단정 금지 · 비가역 결과를 Undo로 복원한다고 주장 안 함 | 구현됨 | EXT-UNDO-01 "확인 안 됨" 표시(CS:310-311), `external-undo-unknown.test.ts` |
| 77 | A00:121 | 승인된 결정(DL-053) | 공연·전시 보호층: AI 작업 중지와 재생·장치 안전 제어를 따로 | 안 됨 | app/src에 해당 기능 없음(grep '공연' 0) |
| 78 | A00:126-133 | 승인된 연구(DL-054·055) | 비정형 조작·노브 변형 조사(제품 채택 아님), 기존 스키마 Inspector 유지 | 보류·범위 밖 | 연구 과제. Inspector는 유지됨 |
| 79 | A00:145,181 | 승인된 결정(DL-056·062) | 원본 유지 → 여러 AI 실험 분기 → 결과·구조 비교(소리 A/B·나란히·구조 diff) → 일부만 채택 → 재실험 | 부분 | `app/version-tree.tsx`, `loop/merge.ts`(3-way), `loop/branch-compare.ts`(PD-09 나란히·소리 A/B), "이것만 가져오기" `App.tsx:485`. 갤러리·구조 diff 화면은 짐작상 일부만 |
| 80 | A00:146 | 승인된 원칙(DL-057) | AI가 이해·검색·변경·검증하기 쉬운 코드/API/CLI/스키마/시험 | 구현됨 | `app/tools/cw.ts` check/plan/apply/capabilities, `model/commands.ts` OP_HELP |
| 81 | A00:153-154 | 승인된 결정(DL-058) | 스킬 세 길(기본 내장·사용자 저장·AI 초안 → 시험 → 사람 승인) · AI 제안 스킬은 승인 전 배포 금지 | 부분 | `skill-tools.tsx:66` "사람만 등록", `loop/skill.ts`. "검증된 기본 스킬 대량 내장"은 찾지 못함 |
| 82 | A00:161 | 승인된 결정(DL-059) | 네 길: AI 자동 탐색 · 명령 팔레트 · 맥락 메뉴 · 즐겨찾기/고정, "자동 발견 ≠ 자동 실행" | 부분 | `skill-tools.tsx:52` 이름 검색 + 고른 노드에 맞는 도구(맥락) 두 길만. 팔레트·즐겨찾기·AI 자동 탐색 없음 |
| 83 | A00:167,174 | 승인된 결정(DL-060·061) | Skill Studio(초안→격리 시험→승인→등록→업데이트·복원) · 유형별 단계 검증 + 프로젝트별 개정본 고정 | 부분 | 초안→시험→등록·휴지통·판 다시 등록(CS:79, skill-tools.tsx:66-70). 프로젝트별 개정본 고정은 P6 "판 고정"이라 적혔으나 이 감사에서 따로 확인 안 함 |
| 84 | A00:188 | 승인된 결정(DL-063) | 부분 채택 시 의존성·충돌 영향 확인 + 복잡하면 AI 격리 보정안 → 승인 후 적용 | 부분 | `merge.ts` 충돌(기본 원래 유지)·상태 경계 알림(P6). AI 격리 보정안은 없음 |
| 85 | A00:195-200 | 승인된 방향(DL-064 비상계획) | 외부 도구 호환이 낮으면 자체 구현 · 계측(p50/p95·xrun·FPS) 기준 | 보류·범위 밖 | 측정 일부만(LIMITS.md, Blender 지연 6~7ms loopback CS:136). 실제 장치 수치 없음 |
| 86 | A00:206-208 | 사용자 원문 + 승인(DL-065) | "아트크래프트처럼 아예 복제를 해버리자" — 독립 재구현이 주전략 | 보류 (최신 지시와 긴장) | 이후 사용자 지시(Issue #30 실제 Max/TD/Blender 연결, MESH-01 "모든 거를 맥스, TD, 블렌더, 에이블톤으로", 앱은 그리지 않음)가 반대 방향. 최신 정정이 우선(A00:29)이라 어긋남은 아니지만, DL-065가 공식으로 바뀌었다는 기록은 이 조각에 없음 — DECISIONS_CURRENT에서 확인 필요 |
| 87 | A00:216,222-224 | AI 제안(미승인) | ENGINE-01 C / ENGINE-02 UCR | 보류·범위 밖 | 저장 형식 v3(UCR-FORMAT-Q)와 `loop/plan.ts`만 승인·구현. 전체 UCR은 미승인 |
| 88 | A00:234 | 승인된 결정(DL-066) | Smart Connection: 안전 자동 변환 + 불명확하면 AI 매핑 후보·검토 + 변환 조합 재사용 | 부분 | 잇기 노드·법칙 노드(`loop/mesh.ts`, `routes.ts`), AI 잇기 제안(`ai-routes.ts`). 단위·시간 자동 변환 규칙은 찾지 못함 |
| 89 | A00:241 | 승인된 결정(DL-067) | 다중 신호 합성: 의미 계층 UI + 합성 순서·연산을 고치는 파라미터 평가 그래프 | 부분 | control-sum 결합(`model/types.ts:29`, `seed.ts:20` motion multi). 계층 UI 없음 |
| 90 | A00:242,247 | 승인된 결정(DL-068) | Fast Path(빠른 값 큐) + Slow Path(shadow 짓기·시험 후 안전 시점 교체), 오디오 RT에서 컴파일·락 금지 | 부분 | `loop/shadow.ts`는 시험(`shadow.test.ts`)에서만 쓰임 — 실행 경로에 안 이어짐(문서도 "모델만", CS:102). 식 소리는 AudioWorklet에서 식 트리 교체(항목 35) |
| 91 | A00:252 | 승인된 결정(DL-069) | 변경별 적용 시점 + prepare→arm→activate→verify, 다매체 cue를 반쪽만 조용히 적용 금지 | 부분 | shadow.ts 모델만(항목 90). 비트·마디·cue 시점 없음 |
| 92 | A00:257 | 승인된 결정(DL-070) | 지연 자동 추정 + 장치별 수동 보정 + 필요하면 루프백/광센서 실측, 보정의 추가 지연을 숨기지 않음 | 부분 | 앱 안 지연 p95 표시(CS:233), LIMITS.md 예산. 장치 보정·실측 없음 |
| 93 | A00:263 | 승인된 결정(DL-071) | 비용·지연을 아는 선택적 최적화, AI가 예술적 의미를 바꾸는 최적화를 무단 적용하지 않음 | 부분 | `loop/plan.ts` 실행 계획까지. 최적화(가지치기·합치기) 없음 |
| 94 | A00:269-271 | 사용자 원문(CREATIVE-01) | "새로운 창작의 방식을 제시한다는 그 방향성을 똑바로" · 프롬프트→렌더 파일 X · 취향 자동 수렴 X | 부분 | 랜덤은 취향으로 거르지 않음(App.tsx:344), AI는 구조로 지음(렌더 파일 아님). 사용자 BACKGROUND-BUILD-01 말("이 프로그램 만들 이유가 거의 없어져")이 이 방향이 아직 충분치 않다는 신호 |
| 95 | A00:282-283 | 사용자 원문 + 승인(DL-072) | "자유롭게 인간이 포착한 부분을 뜯어내고 변형하고 활용이 되야해 … 다양한 경우의수" — 속성·비연속 구간·매체 사이·생성 원리까지 | 부분 | 앱 작품 안에서는 구현됨: `loop/cut.ts`·`fragment.ts`·`library.ts`·`paste.ts`, 소리에서 움직임 뜯기(CS:316), 시험 `pd04-cut.test.ts`·`pd05-assemble.test.ts`. 그러나 지금의 주 작품(MESH·TREE, 외부 프로그램이 그림·소리를 만듦)의 결과에서 고르기→원인→뜯기는 없음(항목 21) |
| 96 | A00:290 | 승인된 원칙(연구 발견) | 관찰 경계와 추출 경계를 구별, "1:1 자동 인과 동일시 금지" | 구현됨(정직 표시) / UX는 보류 | `loop/fidelity.ts` 결정적·근사 표시, 외부 조각 "담긴 것·안 담긴 것"(`external-fragment.ts`). UX-BOUNDARY-01 D는 킵(보류) |
| 97 | A00:296-297 | 사용자 원문 + 승인(DL-073) | "Llm 만 쓰지 말고 제브나 라야같은 ai도 같이 적극적으로 활용하자" | 안 됨 | app/src·desktop에 Laya/Jev 글자 0. CS:49 "다음: Laya 라우팅 · MAP-Elites · DDSP 투입" — 미착수 |
| 98 | A00:298 | 승인된 원칙 | AI 결과는 권한 승인자가 아님 · 자유 실험을 미학 평가로 검열 금지 | 구현됨 | 스킬은 사람만 등록(skill-tools.tsx:66), 갈래 비교는 "점수 없음"(CS:80) |
| 99 | I17:4 | 승인된 결정(USER_APPROVED 2026-11-01) | T03-1 진행, 설치·병합 미포함 | 범위 밖(운영) | — |
| 100 | I17:11-17 | 승인된 작업 계약 | 작품(Composition)/배치(EditorLayout)/작업공간(WorkspaceState) 분리 · GraphNode에 position 없음 · Project에 selection 없음 · Param.base · accepts single/multi · feedthrough · Record + 순서 목록 · 자기 속성만 찾기 | 구현됨 | `model/types.ts:3,65,83,159,203-277`, `model/validate.ts:15,32-36,160,204-220`, 시험 `model.test.ts`·`types-contract.test.ts` |
| 101 | I17:12 | 승인된 작업 계약 | schemaVersion 2 | 구현됨(승인된 v3로 바뀜) | 지금은 v3(`types.ts:261`). UCR-FORMAT-Q 승인으로 바뀌었고, v2는 열 때 옮김(`format.ts:287-289`) |
| 102 | I17:14 | 승인된 작업 계약 | 예제 5노드·5연결, ID·값·좌표 그대로, "All seed input ports single" | 구현됨(뒤에 승인된 변경 있음) | `model.test.ts:41-48` edgeOrder 5. 단 Result 소리 입력은 뒤에 AUDIO-MIX-Q 승인으로 multi+audio-sum(`seed.ts:97`), motion 입력도 multi(`seed.ts:20`) — 승인된 변경 |
| 103 | I17:15 | 승인된 작업 계약 | single 입력에 연결 2개 이상은 `single-input-occupied`, 구조 층에서 고리를 거절하지 않음, 몰래 변환·변형 없음 | 구현됨 | `validate.ts:15,195`. 고리는 `model/execution.ts` 실행 판정에서 "막힘"으로(CS:131) |
| 104 | I17:8, 40 | 운영 규칙 | Pro 호출 최대 3회·각 5분, 자동 재시도 없음 · API 종량제·인증정보 복사·설치·sudo 없음 · Draft PR 병합 안 함 | 범위 밖(운영) | 기록상 지켜짐(I17:40). 저장소로는 판단 불가 |

### 상태별 개수 (104개)

| 상태 | 개수 |
|---|---|
| 구현됨 (실제 PC 확인을 함께 적은 것 포함) | 50 |
| 부분 | 27 |
| 안 됨 | 11 |
| 어긋남 | 1 (가벼움, 문서만) |
| 보류·범위 밖 / 운영 규칙 | 12 |
| 실제 PC 필요 (주 상태) | 3 |

(어림 집계 — 한 줄에 두 상태가 적힌 항목은 앞의 상태로 셌음. "확인 안 함" 2개(46, 69)는 부분 쪽에 셌음.)

## 가장 중요한 문제 (사용자 원문·승인 결정 중 안 됨/부분/어긋남, 심각한 순)

1. **결과물에서 뜯기·분해가 지금의 주 작품에는 안 됨** — 사용자 원문 DL-072 "자유롭게 인간이 포착한 부분을 뜯어내고 변형하고 활용"(A00:282), FOUR-01 "선택·분리·결합"(CS:37), BACKGROUND-BUILD-01 "그 결과물을 기반으로 수정·편집·뜯어내기·분해·분리·조립"(커밋 4eadf65). 고르기→원인→뜯기는 앱이 그린 부분(3D 표면·입자)에만 있음. MESH-01·TREE-01 뒤로 앱은 그리지 않는데, 외부 프로그램 그림을 눌러 원인 OP·물체로 가는 길이 여전히 없음(CS:226). → 부분 (항목 21, 95)
2. **결과 창 타임라인 없음** — 사용자 원문 "타임라인 선택이 안 됨 → 결과 창에 타임라인"(4eadf65, CS:13). 결과 창 코드에 타임라인 없음. → 안 됨 (항목 9)
3. **Laya/Jev 등 LLM 밖 전문 AI 활용 안 됨** — 사용자 원문 DL-073 "Llm 만 쓰지 말고 제브나 라야같은 ai도 같이 적극적으로"(A00:296). 코드에 0, CS:49에서 "다음"으로 미룸. → 안 됨 (항목 97)
4. **프레임 드랍·CPU 부하, Max 세계수 소리 귀 확인 남음** — 사용자 원문 "프레임 드랍", "Max 소리가 하나도 안 남"(4eadf65, CS:13, 27). 장치 바꿔 소리는 났지만 tree 패치 소리는 "level만 읽음". Live로 쓰기도 LIVE-HANG으로 빠져 "서로서로"(CS:29) 중 Live 쓰기는 안 됨. → 안 됨 / 실제 PC 필요 / 부분 (항목 10, 11, 18)
5. **옛 승인 UX 결정 여럿이 아직 안 됨** — DL-041·042 대상별 도구 기억(A00:53,58), DL-044~046 AI 편집기 미리보기·비교·삭제(A00:67-76), DL-053 공연·전시 보호층(A00:121). DL-048·049·051·059·068·069는 부분(범위 밖 승인 요청 흐름, 다층 정책, 명령 팔레트, shadow 교체가 시험에서만 쓰임). → 안 됨/부분 (항목 70, 72, 77, 74, 75, 82, 90)

부가: DL-065 "아트크래프트처럼 아예 복제"(A00:206)는 이후 사용자 지시(외부 네 프로그램 중심)와 반대 방향 — 최신 지시가 우선이라 어긋남으로 보지 않았지만, 공식으로 바뀌었다는 기록이 있는지 DECISIONS_CURRENT에서 확인해야 함(항목 86). 문서 낡음: growth 문턱 CS:24 "0.0015" ↔ 코드 0.004(항목 15).
