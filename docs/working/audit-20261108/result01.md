# 조각 01 감사 결과 — MASTER_EXECUTION_PLAN_20261106 (docs/master-execution-plan-20261106 브랜치)

검사 코드: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27` (origin/main `c9d75bc`에 병합 안 됨 확인). 읽기만 했고 시험은 돌리지 않음(grep·파일 읽기로 근거 확인).

## 읽은 파일

| 파일 | 줄 수 | 읽음 |
|---|---:|---|
| corpus-docs/docs_master-execution-plan-20261106__MASTER_EXECUTION_PLAN_20261106.md | 3252 | 1~3252 전부(250·200·160·230·160·180·180·170·170·260·330·335·430줄 나눠 읽음) |

문서 성격: 1~7행에 "AI 작성 실행 계획 초안 … 비용·설치·main 병합·미승인 기능을 자동 승인하지 않음"이라고 스스로 밝힘. 그래서 PD/CW 패킷은 기본적으로 `AI 제안·설계`이고, 사용자 말로 인용된 곳(2026-11-07 PRODUCT-FIRST 지시, COMPLETENESS 지시, PD-08A 우선순위, 2026-11-08 EXT-ROLE-DEDUP·EPL-01, 인터뷰 22라운드)은 `사용자 원문`/`승인된 결정`으로 따로 표시했다. 2160~3252행은 2026-11-06 기준 파일 목록(경로·크기·blob)이라 요구가 아님. 이 목록에서는 요구를 뽑지 않았다.

## 항목 표

상태: 구현됨 · 부분 · 안 됨 · 어긋남 · 보류·범위 밖 · 실제 PC 필요

### A. 운영·안전 규칙

| # | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | 4-7, 56, 686, 2151 | 운영 규칙 | "main에 자동 병합하지 않음" · 승인 없는 main 병합·유료 API·원본 변경 금지 | 구현됨 | `git merge-base --is-ancestor HEAD origin/main` → 병합 안 됨. 앱 AI는 Ollama(`desktop/connections.cjs:11`)·구독 CLI(`connections.cjs:157-179`, `claude -p --permission-mode plan`)만 쓰고 API 종량제는 없음 |
| 2 | 67, 80, 334, 891 | 운영 규칙 | "단위 시험 통과만으로 완료 선언 금지", Mock·CI만으로 WAVE 완료 판정 금지 | 구현됨 | `docs/working/PD00~PD12_*.md`가 모두 "PARTIAL"/"NOT COMPLETE"로 판정하고 등급(unit/e2e/real-app)을 나눠 적음 |
| 3 | 685, 1268 | 운영 규칙 | "테스트를 지우거나 skip해 통과시키지 않는다" | 부분 | `app/src`·`app/e2e`에 `.skip`·`.only`·`fixme` 없음(grep). 다만 TASKS의 "전체 검사·시험 목록 복구"가 아직 열려 있고, 최근 BACKGROUND-BUILD 작업 뒤 전체 `npm run check`를 다시 돌리지 않음(CURRENT_STATE 11행 "전체 검사 다시") |
| 4 | 35-56 | 사용자 원문(2026-11-07) | COMPLETENESS-SOURCE-GATE: "매 PD 및 CW는 … 출처표를 먼저 확인" | 부분 | PD00~PD12 문서에는 "읽은 원문" 표가 있음. 그러나 2026-11-08 MESH-01·TREE-01·BACKGROUND-BUILD-01은 CURRENT_STATE와 DECISIONS_CURRENT에 요지만 있고 PD/CW 출처표는 찾지 못함 |
| 5 | 338 | 운영 규칙 | "제품 완성 전 '마스터 플랜 완료' 표현 금지" | 구현됨 | TASKS는 "PD-00~08 첫 판·첫 조각 완료"라고만 씀. 전체 완료라는 주장은 없음 |
| 6 | 675, 701-702, 814 | 운영 규칙 | fake-sdk/loopback ≠ real-app. 전송 성공 ≠ 상대 적용 | 구현됨 | 문서마다 등급을 나눔(예: TASKS FPS-QUANT "fake-sdk 1", real-app은 시각과 함께) |
| 7 | 676 | 운영 규칙 | 임시 한도(2MB·200개·8 voices)는 예술적 상한이 아님 | 구현됨 | `docs/working/LIMITS.md`가 존재하고 PD-07 문서가 GAP-043("상한은 임시값")을 인용 |
| 8 | 690 | 운영 규칙 | 단일 정본: TASKS·STATUS_REGISTRY·CURRENT_STATE 갱신 | 부분 | 세 문서 모두 2026-11-08 20:25까지 갱신됨. 그런데 이 마스터 플랜 167행("현재 A1·A2 일부")과 PD-01 정의는 2026-11-08 사용자 방향 전환(#8)을 반영하지 않아 정본끼리 모순(#9 참조) |
| 9 | 290, 1247 | 운영 규칙 | 외부 프로젝트·스크립트는 불신 입력 + 격리 + 권한. 새 임의 코드 실행 금지 | 부분 | `desktop/mcp-hub.cjs:2-16`: 렌더러는 코드를 못 보내고 앱에 든 짓기 이름만 고름. Max MCP는 허용 목록(CURRENT_STATE 9행). 외부 실물 프로젝트 import 격리는 아직 만들지 않음 |
| 10 | 143 | 운영 규칙 | 앱 내장 AI의 MCP 도구 사용은 새 권한 게이트 | 구현됨 | `mcp-hub.cjs` 짓기는 사람이 검토한 고정 파일만 실행. CURRENT_STATE 63행 사용자 답 "앱 안 AI는 제안만" |
| 11 | 143, 242 | 승인된 결정 | Tripo는 과금·이미지 전송 때문에 BLOCKED-COST | 구현됨(지켜짐) | 코드에 tripo가 없음(grep 0). CURRENT_STATE 63행 "Tripo 계속 막음" |
| 12 | 220 | AI 제안·설계 | vork는 선택적 연구일 뿐, PD-12의 필수 의존이 아님 | 구현됨(지켜짐) | 코드 의존 없음. CURRENT_STATE 64행 "GPU 미지원으로 렌더 불가" |
| 13 | 242 | 운영 규칙 | TDMCP 재배포 라이선스·Tripo 비용·vork 라이선스 확인 | 안 됨 | 작업 브랜치 `docs/working`에서 TDMCP 라이선스 기록을 찾지 못함(grep). LICENSE-BLENDER-Q도 대기 중(CURRENT_STATE 245행) |
| 14 | 172, 174 | 운영 규칙 | OSC/MIDI를 PCM 오디오 완성으로 오기 금지. Live/Max 원본 덮어쓰기 금지 | 구현됨 | `PD08A_LIVE_MAX_BUILD.md` "NOT COMPLETE". Max MCP 짓기는 "같은 이름 물체가 있으면 짓지 않음 · 실패하면 더한 것만 되돌림"(CURRENT_STATE 9행, 코드 줄은 짐작) |

### B. 제품 완성 정의 — 사용자 최신 지시 2026-11-07 (13-31행)

| # | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 15 | 15, 23 | 사용자 원문 | "Result … 외부 프로그램 영상 나열이 아니다 … 하나의 Composition graph·runtime에서 실시간 생성된 하나의 완성된 다매체 작품" | **어긋남(최신 사용자 지시로 방향 바뀜, 정본 미정리)** | 2026-11-08 사용자 MESH-01("앱 입자라는 걸 없애고 모든 거를 맥스·TD·블렌더·에이블톤으로") · BACKGROUND-BUILD-01("결과 창에는 … 하나의 완성된 결과물만")을 따라 결과 = TD가 합친 최종 화면(커밋 a12eca1, DECISIONS_CURRENT 24-30행). 앱은 그림·소리를 만들지 않음(`loop/mesh.ts`). 최신 지시가 우선이라 코드는 사용자 뜻에 맞다. 하지만 이 문서의 PD-01 정의와 GAP-012("TD 화면 overlay … 곧 하나의 실제 시각 작품이 아님")가 고쳐지지 않아 다음 세션이 거꾸로 돌릴 위험이 있음 |
| 16 | 25 | 사용자 원문 | 인수 A: 실제 접근 가능한 모델이 새 계산을 만들고 Result가 바뀜. 가짜 LLM 응답·JSON 유효성만으로는 실패 | 부분 | 앱 → Claude Code CLI 경로가 있음(`connections.cjs:162-179`). TASKS: "빈 작품에서 Claude가 짓기 → 적용 → 결과 (실제 PC 앱 확인 2026-11-08 15:12)". e2e `artwork.spec.ts:69`(PD-02)는 가짜 답. Ollama 경로 실제 호출 0회(PD02 문서). 외부 프로그램 그물(MESH)은 AI가 지을 수 없음(TASKS "Claude가 그물을 짓게" 남음) |
| 17 | 27 | 사용자 원문 | 인수 B: Result 선택 → 원인 → Fragment+Closure 뜯기 → 다른 대상에 조립 → 전체 결과 변화 · Undo · 분기 · 저장 · 다시 열기 | 부분 | 앱 자체 작품: e2e `artwork.spec.ts:105/134/169/208`(PD-03~06)와 unit `pd03-pick`·`pd04-cut`·`pd05-assemble`. 외부: FOUR-01 "TD 합친 화면 위 고르기·뜯기·결합(실제 PC 16:20)". 최신 방향(MESH·세계수)의 외부 작품에서 뜯기·재조립을 한 기록은 없음. 사용자 UAT 미실행 |
| 18 | 29 | 사용자 원문 | 인수 C: 목록 밖 계산법 · 법칙이 다른 분기 실행 · 시연 → 도구 · AI 없이 정밀 코드 수정 | 부분 | 식 노드(`model/expr.ts`, `loop/expr-voice.ts`) · 법칙 다른 후보(`loop/law-variants.ts`, e2e PD-09) · 도구 재바인딩(`pd10-tool.test.ts`). 임의 코드는 CODE-NODE-Q 대기 |
| 19 | 31 | 사용자 원문(정정, GAP-013) | "Result의 상시 타임라인 강제 금지" | 보류·범위 밖(충돌 주의) | 지금 코드에는 결과 타임라인이 없음(`app/*.tsx` grep → td-structure-view 사건 타임라인뿐). 그런데 2026-11-08 사용자 요구 "결과 창에 타임라인"(DECISIONS_CURRENT 24-25행)이 TASKS 최상단에 있음. 늘 보이게 만들면 이 규칙과 부딪히므로 "부를 때만 보이게"인지 확인해야 함 |
| 20 | 31, 211, 893 | 사용자 원문 | 배치는 유지하고 외관을 전면 리디자인. 22장 원본 픽셀을 직접 관찰 | 안 됨 | PD-11 문서 없음. TASKS에 PD-11 착수 기록 없음 |
| 21 | 31, 664 | 사용자 원문 | 매체 동등성. 특정 모드·템플릿·노드 목록으로 한정 금지 | 부분 | 시작 카드가 여럿(작품 1·네 프로그램·세계수 등)이고 강제 아님(DECISIONS_CURRENT 29행). 다만 세계수·그물은 앱에 고정된 짓기 파일(`mcp-hub.cjs` BUILDS 3개)이라 사용자가 새 외부 작품을 지을 길이 아직 좁음 |

### C. PD 납품 단위 (AI 제안·설계 — PRODUCT-FIRST 지시 아래의 실행 계획)

| # | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 22 | 60-69 | AI 제안·설계 | PD-00: fixture 하나 + 첫 변경 커밋. 자연 직접·규칙·자율 세 흐름 혼합 보존(GAP-004/010) | 부분 | `PD00_PD01_FIRST_ARTWORK.md` · e2e `artwork.spec.ts:61`. 세 흐름 혼합은 확인 못 함 |
| 23 | 71-82 | AI 제안·설계 | PD-01: 노드·연결 변경 → 실제 PCM·3D가 바뀜. Mock 큐브 대체. GPU는 비교 후 선택 | 부분 | e2e `artwork.spec.ts:25,44`(연결을 끊으면 형태가 사라지고 Undo로 돌아옴) · `loop/form3d.ts`. GPU 아님(CPU Canvas). #15의 방향 전환으로 정의 자체가 흔들림 |
| 24 | 84-94 | AI 제안·설계 | PD-02: 실제 모델 호출. 최소 한 건은 NodeKind 밖 새 알고리즘. 모델 호출 0이면 PARTIAL. AI 진입 = 의미 있는 기능 묶음(Issue #33) | 부분 | `loop/ai-plan.ts` code 단계 · `pd02-ai.test.ts`(14개) · `app/ai-groups.ts`. 앱 안 실제 호출은 실제 PC 1회 기록(TASKS) |
| 25 | 96-104 | AI 제안·설계 | PD-03: 결과를 직접 골라 원인 node·state·식으로 이동. 순간 상태와 법칙 변경 구별. 못 고르는 매체는 정직하게 표시 | 부분 | `pd03-pick.test.ts`(8) · e2e PD-03("지금 한 번만"). 소리 구간 고르기는 확인 못 함 |
| 26 | 106-116 | AI 제안·설계 | PD-04: 관찰 경계 ≠ 의존성 컷. 펼쳐 고쳐 재실행. 곡선·스크린샷 저장만으로 완료 금지 | 부분 | `pd04-cut.test.ts` · `loop/cut.ts`·`closure.ts` · e2e PD-04 |
| 27 | 118-128 | AI 제안·설계 | PD-05: 다른 3D·소리·입자·**다른 작품**에 조립 → 전체 PCM·영상 변화 · Undo · 저장 · 다시 열기 | 부분 | `pd05-assemble.test.ts` · e2e PD-05. PD05 문서 판정 "같은 작품 안 매체 건너기"뿐 — 다른 작품은 아님 |
| 28 | 130-137 | AI 제안·설계 | PD-06: UAT-A/B를 사용자 조작 순서로 끝까지 | 부분 | e2e `artwork.spec.ts:208`(한 바퀴, 가짜 없이 W2 파일). 사용자가 직접 해 본 기록 없음 |
| 29 | 139-151 | AI 제안·설계 | PD-07: AI가 새 계산을 실제 발명·실행. 코드 한 줄로 소리·시각 변화. sandbox | 부분 | e2e `audio-real.spec.ts:114`(AudioWorklet 식 소리). 시각·3D 쪽 새 계산 원리 없음. 임의 코드 = 보류(CODE-NODE-Q) |
| 30 | 153-161 | AI 제안·설계 | PD-08: 값 복사가 아니라 관계·상태 이식 | 부분 | `pd08-relation.test.ts`(12) · state 단자 · `loop/oscillators.ts`(Kuramoto). 사건·조건 관계 없음 |
| 31 | 163-177 | 사용자 원문(2026-11-07 직접 우선순위) | PD-08A: 앱 ↔ Live ↔ Max 양방향 · Live 클립 실제 생성·재생 · UAT-LIVE-01(앱 → Live → 앱 → Max → 앱 → Live) | 부분 / 실제 PC 필요 | `integrations/live-max/CW Bridge.amxd`·`cw_live.js`·`creative_workstation_bridge.maxpat` · e2e `bridges.spec.ts:58,76,133`(A2/S1/A3, 가짜). **`loop/mesh.ts:189 LIVE_WRITE_SAFE = false`** → 그물에서 앱 → Live 값 보내기 꺼짐(LIVE-HANG, 원인 모름). UAT-LIVE-01 미실행. A4(VST3 오디오)·A5(Link) 없음 |
| 32 | 179-189 | AI 제안·설계 | PD-09: 세 생성법 분기 · 동기 비교 · 한 성질만 원본에 · Undo. 실행 불가 구조도 보존(RANDOM-BROKEN-Q 승인) | 부분 | `pd09-branch.test.ts`(10) · e2e `artwork.spec.ts:349,386` · TASKS RANDOM-BROKEN-01 [x]. 사람 확인 전 |
| 33 | 191-203 | AI 제안·설계 | PD-10: 시연 → Tool·Skill · 다른 작품에 재바인딩 · 버전 고정 · 휴지통 · AI가 UI를 무단 교체하지 않음 | 부분 | `pd10-tool.test.ts` · `app/skill-tools.tsx` · `loop/skill.ts`. Skill Studio 전체·제스처 조작기 비교 없음(PD10 문서) |
| 34 | 205-216 | AI 제안·설계 | PD-11: 실제 Windows 앱의 전면 디자인 | 안 됨 | #20과 같음 |
| 35 | 218-231 | AI 제안·설계 | PD-12: 실행기·Fast Path/Shadow·센서 raw timestamp·실행 불가 이유 | 부분 | `loop/sensor-input.ts`·`PD12_RECORDED_INPUT.md` · `fast-path.test.ts`·`shadow.test.ts`·`time.test.ts`. 실제 RT·GPU·장치 실측 없음 |
| 36 | 233-253 | AI 제안·설계 | PD-13: TD·Blender·Max 실앱 inspect/create/set/observe/Undo · AI가 도구를 실제로 사용 | 부분 / 실제 PC 필요 | 다리 `integrations/touchdesigner_setup.py`·`blender_bridge.py`·`live-max/*` · MCP 짓기 `desktop/mcp-hub.cjs` + `integrations/mcp_hub.py`(실제 PC 20.4초/7.4초/8.1초, CURRENT_STATE 5-12행). **AI의** 전문 앱 도구 사용은 없음(사람이 검토한 고정 짓기) |
| 37 | 248, 415, 424 | 승인된 결정(DL-064/065) + AI 제안 | "자체 엔진을 외부 중계 앱만으로 대체하지 않는다" · ArtCraft식 자체 엔진이 주전략 | **어긋남(최신 사용자 지시와 충돌, 정본 미정리)** | MESH-01(USER_STATED 2026-11-08) 뒤의 새 작품은 외부 4개 프로그램 중계만 함(`loop/mesh.ts`, `app/mesh-runner.ts`). 자체 엔진 코드는 남아 있음(`App.tsx:64 FmVoice`, `:76 SimLive`). 최신 지시가 우선이지만 DL-065·PD-13 문장이 그대로라 어느 쪽이 정본인지 사용자 확인 필요 |
| 38 | 255-266 | AI 제안·설계 | PD-14: 저장 · 다른 PC로 옮기기 · 패키징 · 기존 설치본 제자리 업데이트(GAP-001) | 부분 | `app/recovery.ts`·`version-save.ts`·`desktop/library-store.cjs`. 배포는 WIN-BUILD-Q 대기. TASKS "앱 실행본 다시 배포" 남음 |
| 39 | 268-276 | AI 제안·설계 | PD-15: 선택적, 본체 UAT 전에 강제하지 않음 | 보류·범위 밖 | 해당 코드 없음 = 계획대로 |
| 40 | 9, 235-236 | 승인된 결정(CW-EXT-ROLE-DEDUP, 2026-11-08) | 기본 4종 유지 · Houdini·Unreal·Resolume는 고유 가치가 입증될 때만 · 7개 상시 구동 강제 없음 · 설치/구현 승인 아님 | 구현됨(지켜짐) | 연결은 Blender·TD·Max·Live뿐. houdini/unreal/resolume 코드 0(grep). EXT-ROLE-01~03 A/B 비교는 아직 안 함(보류) |
| 41 | 11, 278-290 | 승인된 결정(EPL-01 방향, 2026-11-08) | 외부 실물 .maxpat/.toe/.blend 수용 → 구조·실행 관측 → 사본에서 개입 실험 → 원리·Fragment·Skill 축적 → 새 작품. UAT-EPL-01 | 안 됨 | 문서 스스로 "계획, 수행 안 됨"(290행). 실물 파일 import·분석 코드 없음(실시간 TD 구조 읽기 `loop/td-structure.ts`만 기반). DECISIONS_CURRENT 24행: 사용자가 "완성 프로젝트를 보내 분석(EPL-01)해서 업그레이드"를 다시 요구 |
| 42 | 242 | 승인된 결정 | Blender MCP 도입 확정. ahujasid와 Blender Foundation Lab을 실제 Windows에서 비교한 뒤 채택 | 부분 | Blender Lab MCP 채택·실제 PC 사용(`mcp-hub.cjs` · CURRENT_STATE 7행). 작업 브랜치에서 ahujasid 비교 기록을 찾지 못함(grep 0 — 계획 브랜치 개편안 §9.7에 있을 수 있음, 짐작) |
| 43 | 165 | AI 제안·설계 | MCP는 sample-accurate 오디오가 아님 → 실시간 MIDI·param·다리 유지 | 구현됨 | MCP 짓기와 별도로 TCP 다리 유지(`live-max/cw_max_net.js`, Ableton 7423·Max 7424 — PD08A 문서) |

### D. 인터뷰 22라운드 (사용자 원문 — 428행: "최종 승인 사양이 아니라 확인해야 할 출처")

| # | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 44 | 434-437 | 사용자 원문 | R1: 모든 매체 · 모든 시작 재료 · 마우스·MIDI·펜·말 · 작업실·공연·설치 | 부분 | 마우스·키보드·채팅 AI만 있음. MIDI 입력(PD-08A A3 Live 노브)은 부분. 펜·음성 없음 |
| 45 | 443 | 사용자 원문 | R2: 끌어 놓기 기본 = "움직이는 방식"이 옮겨감. 여러 방식 미리보기를 눈에 띄게 | 부분 | PD-05 "어디에 다시 이을까" 후보 + 전체 미리 돌려 보기(`bindings.ts` suggestBindings). 여러 방식을 동시에 미리 보는 것은 확인 못 함 |
| 46 | 446 | 사용자 원문 | R2: 공연 중 실행 불가 → 이전 결과 유지 + 조용히 알림 | 안 됨(짐작) | 해당 코드를 찾지 못함 |
| 47 | 453 | 사용자 원문 | R3: "왜 이렇게 됐지" = 구조 강조 + AI 설명 + 원인 하나씩 꺼 보기 | 부분 | `app/cause-probe.ts` · TASKS Q-20 CAUSE-PROBE-01(소리) [x]. 그림·TD 픽셀 → 원인은 남음 |
| 48 | 455 | 사용자 원문 | R3: AI가 만든 새 도구는 사용자가 "저장"할 때만 남음 | 부분(짐작) | PD-10 "사람이 다시 등록" 흐름이 있음. 자동 저장 금지를 확인한 시험은 못 봄 |
| 49 | 462, 474 | 사용자 원문 | R4·R5: 버튼보다 우클릭 + 단축키. 세기 = 우클릭 슬라이더·휠 | 부분 | `app/context-menu.tsx`가 있음. 세기 슬라이더는 확인 못 함 |
| 50 | 466 | 사용자 원문 | R4: 잡은 것의 이름은 AI가 자동으로, 사용자 수정 가능 | 구현됨 | `app/ai-name.ts` + `ai-name.test.ts` |
| 51 | 472-473 | 사용자 원문 | R5: 라이브러리 + 마우스 올리면 미리보기. 여러 곳에 꽂은 조각은 기본 따로, 원하면 묶어서 | 부분 | `loop/library.ts`·`app/library-backend.ts`. 미리보기는 `loop-ui.tsx` onMouseEnter만(짐작). 묶어 바꾸기는 확인 못 함 |
| 52 | 475 | 사용자 원문 | R5: 없애기 = Ctrl+Z · 우클릭 삭제 · 잠깐 끄기 · 끌어내 버리기 | 부분 | Ctrl+Z(`App.tsx:587`) · Delete(TASKS UX-MULTISELECT). 잠깐 끄기·끌어내 버리기는 확인 못 함 |
| 53 | 482, 491 | 사용자 원문 | R6·R7: 세부 조정은 외부 프로그램 vs "복제해서 우리 것으로" — 해석 확인 중 | 보류·범위 밖 | 원문이 "확인 중". 이후 MESH-01이 외부 프로그램 쪽으로 결정한 것으로 보임(짐작) |
| 54 | 493 | 사용자 원문 | R7: AI 적용 — 작은 건 바로 / 구조는 승인 / 실험 중엔 바로 / 설정 가능 / 기록·되돌리기는 항상 | 구현됨 | `loop/ai-apply-policy.ts:1-24`(situational·always-review·always-apply, 8개 이하 param.set) |
| 55 | 494 | 사용자 원문 | R7: AI 말투를 설정에서 고름 | 안 됨 | grep 0 |
| 56 | 502 | 사용자 원문 | R8: 껐다 켜면 Undo 초기화. 분기·잡은 것은 남음 | 구현됨 | 버전 자동 저장 `app/version-save.ts:1`(Undo는 저장 안 함). 참고: `recovery.ts:8`의 주석("버전은 자동 저장에 넣지 않는다")은 옛 내용이라 틀림 |
| 57 | 503 | 사용자 원문 | R8: 자동 저장 + 이름 붙여 저장 + Ctrl+S | 부분 | 자동 저장 `recovery.ts:13-27`. **Ctrl+S 단축키 없음**(`App.tsx:587`은 Z만 처리) |
| 58 | 509-512 | 사용자 원문 | R9: 출력 화면 여러 개 · 비상 버튼 · MIDI learn · 장면 + 즉흥 | 안 됨 | grep(learn·panic·비상) 0. PD-12/13/15 후속 |
| 59 | 518-521 | 사용자 원문 | R10: 전시 자동 진행·무인 복구·장기 기록 | 보류·범위 밖 | PD-15·CW-1101 선택적 |
| 60 | 527-531 | 사용자 원문 | R11: 폴더·태그 · 이름·말·비슷한 것·최근 검색 · 파일 내보내기 · 녹음 기본 제외 · 기록 남기기 설정 | 부분 | 라이브러리 폴더(TASKS UX-MULTISELECT "폴더 정하기")·내보내기(`loop/library.ts`). 말·비슷한 것 검색과 기록 설정은 확인 못 함 |
| 61 | 537 | 사용자 원문 | R12: "Blender 코드: 쓰지 않고 우리 코드로 다시 만듦"(배포 자유) | **어긋남(최신 지시와 충돌 가능)** | `integrations/blender_bridge.py`(bpy), `tree/tree_blender.py`를 Blender Lab MCP로 실행 — Blender 자체에 기대는 구조. LICENSE-BLENDER-Q 대기(CURRENT_STATE 245행). MESH-01이 이를 바꿨는지 사용자 확인 필요 |
| 62 | 538-540 | 사용자 원문 | R12: 어두운/밝은 설정 · 한/영 전환 · Windows/Mac/Linux | 안 됨 | theme·data-theme·i18n grep 0. `tools/package-mac.sh`만 있고 Mac·Linux 검증 없음 |
| 63 | 546 | 사용자 원문 | R13: 내 컴퓨터 AI와 인터넷 AI 둘 다, 사용자 선택 | 구현됨 | `connections.cjs:11`(Ollama) · `:162`(Claude/Codex CLI) · `:266` 설치 확인 |
| 64 | 547 | 사용자 원문 | R13: 내보내기 = 소리·영상·3D·실시간 방송 | 부분 | `app/render-wav.ts`(WAV) · Live 클립 · Max 패치. 영상·3D 파일·방송 없음 |
| 65 | 549, 568 | 사용자 원문 | R13 → R15 정정: 시작 화면은 AI 추천이나 랜덤 | 구현됨 | `App.tsx:347 recommend(...)` · `loop/start.ts:183,216` |
| 66 | 555, 577 | 사용자 원문 | R14·R16: 결과 화면에서 직접 만지기(입자 흩뜨리기·3D 돌리기). 손동작을 재료로 | 부분 | PD-03 "지금 한 번만"(`pd03-pick.test.ts`) · `loop/gesture-control.ts`(CW-805). 외부 TD 결과 위 직접 만지기는 고르기만 |
| 67 | 556 | 사용자 원문 | R14: 처음부터 하나로 합친 작품. 매체별로 나눠 보는 게 기본이 아님 | 구현됨 | BACKGROUND-BUILD-01 "결과 화면 하나 · 고르기·겹치기 단추 없앰"(커밋 a12eca1) |
| 68 | 557 | 사용자 원문 | R14: 소리 미터는 보고 싶을 때만 | 부분(짐작) | `audio-engine.ts`에 meter 관련 코드. UI 확인은 못 함 |
| 69 | 558, 564 | 사용자 원문 | R14·R15: 무거울 때 품질을 낮추지 않고 최적화 · 무엇을 고품질로 볼지 설정 | 부분 | TD 기본 품질 high(c18aa05). 프레임 드랍은 열린 결함(TASKS). 매체별 미리보기 품질 설정은 없음 |
| 70 | 565 | 사용자 원문 | R15: 매뉴얼 탭(작품·노드·사용법·"왜") | 부분 | `app/manual-panel.tsx`·`manual-data.ts`·`manual-truth.test.ts` |
| 71 | 566-567 | 사용자 원문 | R15: 확인창은 큰 일에만. 단축키는 익숙한 기본값 + 사용자 변경 | 부분 | Shift·Ctrl 선택(`list-selection.ts`). 사용자 단축키 바꾸기 없음 |
| 72 | 574-576 | 사용자 원문 | R16: 추천 기준(취향 무관·환경 날씨/센서·라이브러리 조각) · 구조부터 랜덤 · 좋은 부분 남기고 일부만 다시 | 부분 | `start.ts:183 randomProject(seed, base, parts)`(부분 다시) · `:216 recommend(seed, now, libraryIds)`. 날씨·연결된 센서 기준은 없음(짐작). 랜덤 위상은 5종 + grown(`start.ts:68`) |
| 73 | 583-586 | 사용자 원문 | R17: 장면 만들기·전환(즉시·서서히·박자·노브) · Ableton Link · MIDI 클록 | 안 됨 | Link·clock grep 0 |
| 74 | 592-595 | 사용자 원문 | R18: 3D 둘러보기 방식 설정 · 장비 자동 인식 · 비싼 AI 요청은 물어봄 · 남은 사용량 | 안 됨 | grep 0(구독 CLI라 과금은 없지만, 묻기 UI도 없음) |
| 75 | 601-604 | 사용자 원문 | R19: "똑같이 ↔ 매번 새롭게" 노브 · 관계 잡기 4방식 · AI에 새 도구 요청 4방식 · 두 작품 합치기 4방식 | 부분(짐작) | 관계 잇기(PD-08) · 라이브러리 붙이기(`loop/paste.ts`). 노브와 그림·손동작 요청은 확인 못 함 |
| 76 | 610 | 사용자 원문 | R20: "막 해 봐" 결과 중 별표한 것만 계속 남음 | 안 됨 | star·별표 grep 0 |
| 77 | 611 | 사용자 원문 | R20: 원격 확인·조작(폰·웹·다른 PC) | 안 됨 | 코드 없음 |
| 78 | 618-620 | 사용자 원문 | R21: 덩어리와 조각은 한 라이브러리(정직성 표시 유지) · 버전 나무/목록/우클릭 · 여러 결과 중 클릭한 것만 소리 | 부분 | `app/version-tree.tsx` · 라이브러리 하나. 클릭한 것만 소리는 확인 못 함 |
| 79 | 626-628 | 사용자 원문 | R22: 패널 배치 저장("작업용"·"공연용") · 여러 모니터 · 작품마다 저장 위치 · 꺼짐 복구 + 왜 꺼졌는지 | 부분 | `app/dock-model.ts`·`recovery-ui.tsx`(복구는 있음). 배치 이름 저장·꺼진 이유 안내 없음(grep 0) |

### E. 결정 기록 73개(352-424행) 중 실행에 걸리는 것

| # | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 80 | 359, 373 | 승인된 결정(DL-008, DL-022) | 사람 직접 편집 보장 · 자유 실험과 의도 작품을 분리·병행 | 부분 | 실험 복사본(`loop/branch.ts`) · PD-09 "점수 없음". 외부 MESH 작품의 직접 편집은 구조 화면 노드 |
| 81 | 400, 402, 404 | 승인된 결정(DL-049/051/053) | 위험도 기반 AI 승인 · 사용자별 자율성 · 공연 보호층 | 부분 | #54가 구현됨. 공연·전시 보호층은 없음 |
| 82 | 407, 413-414 | 승인된 결정(DL-056/062/063) | 실험 분기·적응형 비교·부분 채택 충돌 처리 | 부분 | `loop/merge.ts`·`branch-compare.ts` · e2e PD-09 DL-063(가짜 AI 답) |
| 83 | 408-412 | 승인된 결정(DL-057~061) | 기본 스킬 + 사용자 저장 + AI 제안·테스트·승인 · Skill Studio · 단계 검증 + 작품별 버전 고정 | 부분 | `loop/skill.ts`·`pd10-tool.test.ts`(V-C 판 고정). 통합 Skill Studio는 없음 |
| 84 | 416-417 | 승인된 결정(DL-066/067) | Smart Connection C+D+E · 다중 파라미터 합성 | 부분(짐작) | `model/units.ts`·`relation-ports.ts`가 있음. 이번에 정책 일치는 확인 못 함 |
| 85 | 418-421 | 승인된 결정(DL-068~071) | RT 병행 편집 · TIME-01 · LAT-01 실측 보정 · PERF-01 | 부분 / 실제 PC 필요 | `fast-path.test.ts`·`shadow.test.ts`·`time.test.ts`·`perf-model.test.ts`. 장치 실측 없음 |
| 86 | 422 | 승인된 결정(DL-072) | 포착 → 원리 탐구 → 새 도구화. 자유 해체·변형·활용 최우선 | 부분 | #17·#33 참조 |
| 87 | 423 | 승인된 결정(DL-073) | LLM 외 Jev·Laya·전문 AI 결합 | 안 됨 | TASKS "AI 투입(사용자 2026-11-08): Laya 라우팅 → MAP-Elites → DDSP …" 미착수 |
| 88 | 379, 389 | 당시 원문(DL-028 OPEN, DL-038 미승인) | 와이어프레임·클릭 UX 기본안은 승인 안 됨 | 보류·범위 밖 | 해당 없음 |

### F. COMPLETENESS 추가 요구(54행) · CW 묶음(P0~P11)

| # | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 89 | 54 | AI 제안·설계(GAP 연결) | 센서 기본 보간 + raw timestamp 보존 | 구현됨(unit) | `loop/sensor-input.ts` · `sensor-input.test.ts` · `PD12_RECORDED_INPUT.md` |
| 90 | 54, 189 | 승인된 결정(RANDOM-BROKEN-Q) | 실행 불가 랜덤 구조도 보존하고 이유 표시 | 구현됨 | TASKS Q-12 RANDOM-BROKEN-01 [x] · LOOP-FIX-01 [x] |
| 91 | 54, 253 | AI 제안·설계(GAP-003/008) | TD 손 편집 Undo는 미래 계약(지금 동작 유예) · 위험 TD 식은 값만 넣고 알림 | 부분 | `app/external-undo-unknown.test.ts` · TRUST_BOUNDARY_CW207. Q-18 "외부 식 근본 격리" 남음(TASKS) |
| 92 | 54 | AI 제안·설계 | TD·Blender 스크립트 영속 자동 시험 · 고정 sleep 제거(CW-004/005) | 부분 | `integrations/tests/test_touchdesigner.py`·`test_blender.py`(fake-sdk). sleep 제거는 확인 못 함 |
| 93 | 54, 1993-2003 | AI 제안·설계 | 기존 설치본 제자리 업데이트 · 릴리스 · 서드파티 고지(CW-1003) | 부분 | `app/tools/notices.ts`(고지 글만). 배포는 WIN-BUILD-Q 대기 |
| 94 | 941-1039 | AI 제안·설계 | P0 CW-000~009 기준선·인덱스·READ-STAGE·증거 패킷 | 부분 | PD 문서의 "읽은 원문" 표 · `docs/working/EVIDENCE_PACKET.md`가 있음. CW-001 전수 인덱스·CW-009 음성 검사는 못 봄 |
| 95 | 1047-1155 | AI 제안·설계 | P1 CW-100~110 실제 Windows·TD·Blender·Max | 실제 PC 필요 | `REAL_APP_CHECKLIST.md` · TASKS에 real-app 확인 다수(2026-11-07~08). Max 양방향·장시간은 미확인(TASKS 첫 줄). CW-110 A6 MOCK 제거는 실제 확인 뒤로 미룸(보류, 계획대로) |
| 96 | 1163-1271 | AI 제안·설계 | P2 CW-200~209 명령·동등성·이주·복구·라이브러리·ACK·신뢰 경계·지원 표시 | 부분 | `model/commands.test.ts`·`session.test.ts`·`tools/equivalence.test.ts`·`regression-cw209.test.ts`. LIB-STORE-Q·PORT-TOKEN-Q 사용자 답 대기 |
| 97 | 1279-1384 | AI 제안·설계 | P3 CW-300~309 UCR 실행 · CW-305 실제 GPU 입자 | 부분 | `loop/ucr-slice.test.ts`·`plan.ts`·`particles.ts`. GPU 아님(CPU) |
| 98 | 1392-1484 | AI 제안·설계 | P4 CW-400~408 시간·지연·장치 실측 | 부분 / 실제 PC 필요 | #85와 같음 |
| 99 | 1492-1590 | AI 제안·설계 | P5 CW-500~508 선택·Capture·Trace·Fragment·Closure·충실도·역발명 | 부분 | `loop/capture.ts`·`trace.ts`·`fidelity.ts`·`inverse.ts`·`p5-capture.test.ts`. Q-10 Closure 나머지는 남음(TASKS) |
| 100 | 1598-1687 | AI 제안·설계 | P6 CW-600~607 분기·병합·A/B·Skill·시험 B | 부분 | `p6.test.ts`·`branch.test.ts`·`merge.test.ts`. CW-607 전체 시험 B는 사람 확인 전 |
| 101 | 1695-1785 | AI 제안·설계 | P7 CW-700~707 capability · AI 계약 · 코드 노드 · 반복 수정 · A/B/C 비교 | 부분 | `p7.test.ts`·`ai-plan.ts`·`ai-observe.ts`. CW-703 임의 코드는 보류(CODE-NODE-Q). CW-706 비교는 안 됨 |
| 102 | 1793-1864 | AI 제안·설계 | P8 CW-800~806 새 법칙·관계 편집·원리 실험·관계 이식·제스처 조작기 | 부분 | `p8.test.ts`·`oscillators.ts`·`law-variants.ts`·`gesture-control.ts` |
| 103 | 1874-1951 | AI 제안·설계 | P9 CW-900~906 디자인·독립 시점·접근성·국제화 | 안 됨 | #20·#62와 같음(view-preferences.ts가 있어 CW-904는 일부일 수 있음 — 짐작) |
| 104 | 1959-2024 | AI 제안·설계 | P10 CW-1000~1005 기존 도구와 비교·장시간·릴리스 | 안 됨 | SOAK-RENDERER(TASKS, 400초 heap)뿐 |
| 105 | 2032-2093 | AI 제안·설계 | P11 CW-1100~1105 선택적 | 보류·범위 밖 | 계획대로 |

## 상태별 개수 (105항목)

구현됨 19 · 부분 61 · 안 됨 15 · 어긋남 3 · 보류·범위 밖 6 · 실제 PC 필요 1 (합 105). "부분 / 실제 PC 필요"인 4개(#31·#36·#85·#98)는 부분에 셈. 구현됨 가운데 일부(#1·#11·#12·#40 등)는 "지켜짐", 곧 어겨진 흔적이 없다는 확인이다.

## 가장 중요한 문제 (사용자 원문·승인된 결정 가운데, 심각한 순)

1. **#15·#37 Result 정의와 자체 엔진 주전략이 최신 사용자 지시와 정면으로 다름. 정본이 정리되지 않았다.** 이 문서(PD-01 정의 15·23행, PD-13 248행, DL-065)는 "앱 runtime이 만든 하나의 작품, 외부 영상 아님, 외부 중계로 자체 엔진 대체 금지"를 요구한다. 그런데 2026-11-08 MESH-01·BACKGROUND-BUILD-01 사용자 지시로 결과 = TD 합성 화면, 앱은 그림·소리를 만들지 않음(`loop/mesh.ts`, 커밋 a12eca1). 코드는 최신 지시를 따랐지만 마스터 플랜·GAP-012가 그대로라, 다음 세션이 옛 기준으로 되돌릴 위험이 있다 → 사용자 확인 후 정본 갱신 필요.
2. **#31 PD-08A(사용자 직접 우선순위) — 앱 → Live 보내기가 꺼져 있음.** `mesh.ts:189 LIVE_WRITE_SAFE = false`(LIVE-HANG, 원인 모름). UAT-LIVE-01 미실행, A4 오디오·A5 Link 없음. "양방향"이 아직 한쪽뿐이다.
3. **#41 EPL-01(사용자 승인 방향, 2026-11-08 다시 요구됨) — 외부 실물 프로젝트 분석은 코드가 0.** UAT-EPL-01 "수행 안 됨"(290행).
4. **#16·#17 인수 A·B — 최신 방향(외부 4개 프로그램 작품)에서는 AI가 짓지 못하고, 뜯기·재조립도 확인되지 않음.** 앱 자체 작품에서만 e2e가 있고, 그물·세계수는 고정 짓기 파일(`mcp-hub.cjs` BUILDS 3개). 사용자 UAT 없음.
5. **#61·#19 인터뷰 원문 충돌 두 건.** R12 "Blender 코드는 쓰지 않고 우리 코드로"와 현재의 Blender(bpy·MCP) 의존(LICENSE-BLENDER-Q 대기). 그리고 GAP-013 "Result 상시 타임라인 금지"와 2026-11-08 "결과 창에 타임라인" 요구. 둘 다 사용자 확인 필요. 그 밖에 인터뷰 원문 가운데 안 된 것: Ctrl+S(#57), 테마·한영(#62), 별표 보존(#76), Link·MIDI learn·비상 버튼(#58·#73), AI 말투(#55).
