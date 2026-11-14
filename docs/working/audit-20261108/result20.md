# 조각 20 검증 결과 (읽기 전용 감사)

코드 기준: `/home/claude/cw-dev` HEAD `1677c27` (브랜치 claude/pd-00-02-first-artwork). 저장소는 shallow clone이라 브랜치 조상 관계는 `git merge-base`로 확인할 수 없음 → 트리 내용 비교로 대신함.

## 읽은 파일 (29개, 총 339줄 — 모두 처음부터 끝까지 읽음)

| 파일 | 줄 수 |
|---|---|
| corpus-head/docs_working_evidence_PD-07_observe-1.txt | 10 |
| corpus-head/docs_working_DESKTOP001.md | 11 |
| corpus/21.md | 11 |
| corpus/52.md | 25 |
| corpus/25.md | 9 |
| corpus/20.md | 11 |
| corpus/04.md | 39 |
| corpus/64.md | 24 |
| corpus-head/prompts_CODEX_INDEPENDENT_REVIEW.md | 11 |
| corpus-head/docs_working_evidence_PD-07_repair-note-1.txt | 9 |
| corpus/24.md | 11 |
| corpus/23.md | 11 |
| corpus/60.md | 12 |
| corpus/26.md | 9 |
| corpus-head/docs_working_evidence_PD-02_answer-3.json | 41 |
| corpus-head/docs_research_INDEX.md | 8 |
| corpus-head/docs_working_evidence_PD-02_answer-2.json | 11 |
| corpus-head/docs_working_evidence_PD-02_app-run.txt | 5 |
| corpus-head/docs_working_evidence_PD-02_request.txt | 4 |
| corpus-head/docs_working_evidence_PD-02_answer-1.json | 10 |
| corpus-head/docs_working_evidence_PD-07_request.txt | 4 |
| corpus/03.md | 15 |
| corpus-head/prompts_DESIGN_CHANGE_HANDOFF.md | 5 |
| corpus/42.md | 10 |
| corpus-head/docs_working_evidence_PD-07_answer-2.json | 5 |
| corpus-head/prompts_CLAUDE_EVERY_SESSION.md | 3 |
| corpus-head/docs_working_evidence_PD-02_observe-2.txt | 7 |
| corpus-head/docs_working_evidence_PD-02_observe-1.txt | 7 |
| corpus-head/docs_working_evidence_PD-02_repair-note-2.txt | 1 |

## 항목 표

| # | 출처 파일:줄 | 출처 종류 | 요구(짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | PD-02_request.txt:1-4 | 승인된 결정(마스터 플랜 인수 시험 A의 "취지"라고 적힘 — 승인 기록 자체는 이 조각에 없음) | "노드 목록에 있는 것만으로 안 되면 새 계산 법칙을 직접 만들어서, 소리와 3D가 같은 법칙에서" — AI가 새 법칙을 만들어 소리·3D를 함께 구동 | 구현됨(웹/헤드리스 기준) | `app/fixtures/benchmarks/W2-ai-fire-law.v3.json`에 `이완 발화 법칙(AI)`, 식 `prev >= 1 ? 0 : min(1.2, prev * 0.97 + x * 0.05)`가 node-audio-fm.mod·node-form3d.twist·pulse에 연결됨. 시험: `app/src/loop/pd02-ai.test.ts`, `app/e2e/artwork.spec.ts:214`(W2 열기). 단 요청의 "바람(자연 신호)"은 답에서 직접 쓰이지 않고 입자 정렬도·표면 출렁임을 입력으로 씀(바람은 W1에서 입자를 몰고 간다는 짐작 — 이 조각에서 확인 안 함). 관찰에서 입자 정렬도 "안 바뀜"(observe-2:6) → 고리가 입자 쪽으로는 닫히지 않음 |
| 2 | PD-02_request.txt:4; PD-07_request.txt:4 | AI 제안·설계 | "앱 CLI(tools/cw.ts capabilities/describe/propose)만으로 … 앱 안 AI와 같은 계약(ai-plan.ts planFromAI)·같은 관찰(ai-observe.ts)" | 구현됨 | `app/tools/cw.ts:27-28`이 `planFromAI`, `observeChange`를 앱 코드에서 그대로 import. capabilities/describe/propose 하위명령 존재. 시험 `app/tools/cw.test.ts` |
| 3 | PD-02_observe-1.txt:7; observe-2.txt:7; PD-07_observe-1.txt:10; cw.ts 머리말 | 운영 규칙(원본 보호) | "미리 해 보기(쓰지 않음)" / "새 파일로 저장" — 원본 작품을 덮지 않고 새 파일로만 저장, 문제 있으면 안 씀 | 구현됨 | `app/tools/cw.ts:6`("있는 파일·원래 파일에는 안 씀"), `:82`(problems 있으면 "문제가 있어 쓰지 않음") |
| 4 | PD-02_repair-note-2.txt:1; answer-3.json:8 | AI 제안·설계 | "앱 계약에 add.label을 더하고(사람이 언제든 바꿈)" — AI가 더한 노드에 이름을 붙일 수 있어야 구조에서 알아볼 수 있음 | 구현됨 | `app/src/loop/ai-plan.ts:79`(label 1~60자 검사), `:8` 설명. W2 fixture에 label `이완 발화 법칙(AI)` |
| 5 | PD-02_observe-1/2, PD-07_observe-1:1-9 | AI 제안·설계 | "돌려 본 결과(근사)" — 바꾸기 전→후 출력 범위를 실제 계산해 사실로 보여 줌(취향 점수 아님) | 구현됨 | `app/src/loop/ai-observe.ts`(observeChange), cw.ts:82 출력 형식이 증거 파일과 일치 |
| 6 | PD-02_app-run.txt:1-5 | AI 제안·설계(검증 기록) | "쌓였다 터지는(톱니) 법칙이 실제 소리 엔진에 들어감 … 페이지 오류 0" | 실제 PC 필요 | 헤드리스 Chromium·SwiftShader·"스피커 없음"에서만 확인. 실제 스피커로 들리는지, Windows 데스크톱 앱에서 W2를 열어 변조 지수가 톱니처럼 움직이는지 보면 됨 |
| 7 | PD-07_request.txt:1-2 | AI 제안·설계("사용자 외출 중, 사용자 원문 요청 아님"이라고 명시) | "소리 샘플마다 계산하는 새 소리 법칙으로 만들어 결과 소리에 더해" — 식 소리(expr-voice) | 구현됨 | `app/src/loop/expr-voice.ts`, 시험 `app/src/loop/expr-voice.test.ts`(W2·W3 import), e2e `app/e2e/artwork.spec.ts:291`(W3 열기). ai-plan.ts:113에 expr-voice 설명. 요청 자체가 AI가 정한 시연이라 사용자 요구로 셈하지 않음 |
| 8 | PD-07_repair-note-1.txt:3-5; answer-2.json:2 | AI 제안·설계 | "r = 2.6 + 1.4x → x 0.13에서 2.78(1주기 = 110Hz 그대로)" — 고요할 때 규칙적, 출렁이면 혼돈이 되도록 식 수정 | 구현됨 | `app/fixtures/benchmarks/W3-ai-chaos-voice.v3.json`에 `2.6 + clamp(x, 0, 1) * 1.4` 들어 있음. 단 observe-1(고치기 전 관찰)만 corpus에 있고 고친 뒤 관찰 출력은 이 조각에 없음 → "고친 뒤 실제로 110Hz·반복성 1에서 시작"은 이 조각에서 확인 못 함 |
| 9 | PD-07_repair-note-1.txt:7-9; observe-1.txt:5 | 운영 규칙(정직한 관찰) | "0.5초마다 '되풀이 주기·반복성'(자기상관, 첫 언덕 건너뛰기)을 더했고(같은 관찰을 앱 AI도 받음)" | 구현됨 | `app/src/loop/ai-observe.ts:89-96`(0.5초 칸마다 periodHz·periodicity). 앱 AI와 CLI가 같은 ai-observe를 씀(항목 2) |
| 10 | DESKTOP001.md:3-4 | 승인된 결정 | "공식 Electron45.2.1 Windows x64 runtime 프로젝트 한정 다운로드/포터블 패키징" | 구현됨 | `tools/package-windows.sh:4,54`("Electron 45.2.1 … same runtime files"), `desktop-package.ps1` 존재 |
| 11 | DESKTOP001.md:7 | AI 제안·설계(안전) | "renderer Node 비노출/sandbox/contextIsolation" | 구현됨 | `desktop/main.cjs:222-224` sandbox:true, nodeIntegration:false, contextIsolation:true; `desktop/preload.cjs`; 시험 `desktop/shell.test.cjs`, `desktop/trust.test.cjs`(이름 기준 짐작) |
| 12 | DESKTOP001.md:6 | AI 제안·설계 | "로컬 번들 CSP/상대 경로" | 구현됨 | `tools/package-windows.sh:41-42,70`(meta CSP 주입, 없으면 실패), `desktop/main.cjs:17-21` |
| 13 | DESKTOP001.md:7 | AI 제안·설계(검증 한계) | "네이티브 저장 대화상자의 수동 클릭은 미검증" | 실제 PC 필요 | `desktop/main.cjs:52` will-download 처리 있음. Windows에서 저장 버튼 → 실제 저장 대화상자 → 파일 생성 → 다시 열기를 손으로 해 보면 됨 |
| 14 | DESKTOP001.md:9,11 | 운영 규칙 | "시스템 PATH/레지스트리/관리자권한 설치/상시서비스/병합 없음"; 코드서명·설치 프로그램·자동업데이트 없음 | 보류·범위 밖(서명·설치) / 지켜짐(포터블) | package-windows.sh는 포터블 ZIP만 만듦(짐작 — 스크립트 전체 정독은 안 함). #60:9 "서명하지 않음" |
| 15 | 21.md:4 | 승인된 결정(Refs #19, 설계 승인은 다른 조각) | "포트 단위 즉시 의존 그래프의 순환만 blocked … 잘못된 Delay·domain·multi 결합 정책도 이유 코드로 … 구조 판정(Mock)" | 구현됨 | `app/src/model/execution.ts`(반복형 Tarjan SCC :277, delayIssuesOf :212, 'zero-delay-cycle'/'invalid-delay'/'delay-unit-mismatch'), `execution.test.ts:154-207`, 2만 노드 시험 `:459` |
| 16 | 24.md:4 | 승인된 결정(Refs #22) | "7명령을 단일 Immer 트랜잭션 … 실패는 상태와revision불변 … 실행blocked는 구조오류가 아니므로 저장 허용" | 구현됨 | `app/src/model/commands.ts:171 executeTransaction`, 명령 node.add/remove/move/rename, edge.connect/disconnect, param.set(+후속 확장 명령). `:195-198` 구조 오류만 실패시키고 execution blocked는 막지 않음. 시험 `commands.test.ts`(27개) |
| 17 | 25.md:6-8; 26.md:4,6 | 승인된 결정("승인된 설계T03-4,5,6") | "Immer inverse/forward기반 선형Undo/Redo … 200entry한도 … 500ms 내에만 병합 … 제스처begin/update/commit/cancel:100updates=entry1" | 구현됨 | `app/src/model/history.ts:16`(200), `:18`(500ms), `:83-84`(committedRevision/previewSeq), `:122-125`(begin/cancelGesture), `:464 createWorkspaceStore`(별도 store). 시험 `history.test.ts:93`(fast-check numRuns 1000), `:158`(선택 복원), `:252`(100 미리보기 = 1 entry) |
| 18 | 25.md:6 | AI 제안·설계 | "React연결은후속UI에서 useSyncExternalStore" | 구현됨 | `app/src/app/App.tsx`, `external-panel.tsx`, `external-picture.tsx`에서 useSyncExternalStore 사용 |
| 19 | 20.md:4 | 승인된 결정("사용자 명시 승인으로 Immer11.2.9와 … fast-check4.10.2") | 정확한 버전으로 프로젝트에만 추가, 기존 패키지 업그레이드 없음 | 구현됨 | `app/package.json:22` "immer": "11.2.9", `:35` "fast-check": "4.10.2"(정확 고정) |
| 20 | 20.md:6 | AI 제안·설계 | "fsModuleCachePath만 기존 임시 .vite 쓰기 영역으로" | 구현됨 | `app/vite.config.ts:9` fsModuleCachePath './node_modules/.vite/vitest-modules' |
| 21 | 23.md:4-6 | 승인된 결정("승인된 호출상한600초/Task누적900초") + 운영 규칙 | 부분응답을 성공으로 적용하지 않음, 생각내용/인증정보 저장 안 함, STOP/자동retry 없음, durable ledger | 부분 | 코드는 미병합 Draft 브랜치 `origin/codex/streamed-opus:tools/claude-runner/pro-stream-provider.mjs:15,19`(900000/600000 한도)에만 있음. 현재 작업 브랜치 `tools/claude-runner/`에는 pro-stream-provider.mjs 없음(pro-provider.mjs만). PR 자체가 Draft라 의도된 상태일 수 있음 |
| 22 | AGENTS.md(cw-dev):53 vs 25.md:4, 26.md:6, streamed-opus 브랜치 | 승인된 결정(2026-11-01 "Claude Opus는 최소 Medium, Low 자동 하향 금지") | Opus를 Low로 낮추지 말 것 | 어긋남(미병합 브랜치 한정) / 현재 브랜치는 지켜짐 | `origin/codex/streamed-opus` 최신 커밋 `af3be2e "perf: use Opus low for fixed designs"`가 `effort:'low'`(pro-stream-provider.mjs:19)로 고정. #25·#26도 "Opus low effort"로 진행 기록. 현재 HEAD `tools/claude-runner/*.mjs`에는 effort/low 설정 없음. 이 브랜치를 나중에 합치면 규칙과 충돌함 |
| 23 | 52.md:4,19-21 | 승인된 결정(REAL-AUDIO-01·AUDIO-MIX-Q·CI-AUTO-Q·EXT-ADOPT-Q) + 운영 규칙 | "Draft — 병합하지 마세요(main 병합은 Windows 실제 확인 뒤 사용자 승인)" | 지켜짐 | origin/main의 app/src·desktop은 ui28 브랜치와 동일(`git diff --stat origin/codex/ui28-prototype-demo origin/main -- app/src desktop` 변경 0), loop-c 내용 없음 |
| 24 | 52.md:9 | 승인된 결정(REAL-AUDIO-01, AUDIO-MIX-Q) | "실제 소리: Web Audio FM, 여러 소리 섞기(audio-sum), 고른 소리만 듣기" | 구현됨(웹) / 실제 PC 필요(스피커) | `app/src/app/audio-engine.ts:18`(OscillatorNode FM 체인), `:47-48,197-198`(solo/mute, 작품에 저장 안 함), audio-sum은 `app/src/model/seed.ts`·`execution.ts`·`format.ts`. e2e `app/e2e/audio-real.spec.ts`. "소리에서 움직임 뜯기"는 이 조각에서 확인 안 함 |
| 25 | 52.md:20 | 승인된 결정(CI-AUTO-Q "PR·main만") | GitHub 자동 검사는 PR과 main push에만 | 구현됨 | `.github/workflows/check.yml:5-10`(workflow_dispatch, pull_request, push: branches [main]), 주석에 CI-AUTO-Q 승인 기록 |
| 26 | 52.md:17 | 운영 규칙 | "실제 TD·Blender(Windows)에서는 확인하지 않음 — REAL_APP_CHECKLIST.md" | 실제 PC 필요 | `docs/working/REAL_APP_CHECKLIST.md` 존재. check.yml:3-4도 "이 검사가 통과해도 실앱 검증이 아님" 명시 |
| 27 | 52.md:21 | 보류 | "남은 결정: LICENSE-BLENDER-Q(배포 전) · main 병합" | 보류·범위 밖 | 배포 전 결정 필요, 이 조각에서 승인 기록 없음 |
| 28 | 64.md:8-15 | AI 제안·설계(PR 병합됨) | codex-verify: "codex exec --sandbox read-only", "실패는 FAIL", "push와 main 병합은 이 스킬이 하지 않음" | 부분 | origin/main에 `.claude/skills/codex-verify/{SKILL.md,verify.ps1,verify-prompt.md}`와 `.gitignore`의 `.verify/` 있음; verify.ps1:6-13 실패→FAIL 확인. 그러나 (a) 실제 PASS 판정 시험은 아직 안 됨(64.md:18), (b) 현재 작업 브랜치 claude/pd-00-02-first-artwork에는 `.claude/skills/` 자체가 없음 → 이 브랜치에서 일하는 세션은 이 스킬을 못 씀 |
| 29 | 60.md:4-9 | AI 제안·설계(패키징 실행) | 정확한 소스 SHA 3d1ccd8에서 Windows ZIP, SHA256 검증, 서명 안 함, 병합 안 함 | 구현됨(패키징 브랜치) / 실제 PC 필요 | `origin/packaging/loop-c-3d1ccd8:.github/workflows/package-loop-c.yml` 존재, PR closed(미병합). 압축을 풀어 `Creative Workstation.exe`가 Windows에서 열리는지와 TD/Blender/Max 연결은 실제 PC에서 확인 필요 |
| 30 | 03.md:6-14; 04.md:6,36 | 운영 규칙 | 러너 자동 PR은 "사람 검토 전 병합 금지", "병합은 사람이 합니다" | 지켜짐 | 시험 파일 `docs/research/runner-e2e-test.md`가 현재 브랜치에 없음 = #4 미병합(open) 상태와 일치. `tools/claude-runner/` 존재 |
| 31 | 42.md:4 | 승인된 결정(사용자 "올려", 2026-11-03) | ui28 시제품 브랜치를 main으로; 옛 Draft PR들은 건드리지 않음 | 구현됨 | origin/main의 app/src·desktop이 `origin/codex/ui28-prototype-demo`와 동일(차이는 docs 등 13파일 추가뿐) |
| 32 | CODEX_INDEPENDENT_REVIEW.md:3-11 | 운영 규칙 | 독립 검증자는 코드 수정 금지, 근거 있는 오류만, 6) PHILOSOPHY-OPS-01 항목 축소 지점 점검 | 구현됨(문서 근거 존재) | cw-dev `AGENTS.md:12` PHILOSOPHY-OPS-01 절 존재, `:65` Philosophy fit. 참고: 이 세션에 시스템으로 주입된 `/home/claude/creative-workstation/AGENTS.md`에는 PHILOSOPHY-OPS-01 절과 "Philosophy fit"이 없음 → 그 복사본은 옛 판(작업 트리 간 문서 차이) |
| 33 | CLAUDE_EVERY_SESSION.md:3 | 운영 규칙 | "지난 세션의 대화 기억이 아니라 파일/실제 Git 상태가 기준 … 사용자 승인 없는 창작 철학/UX 변경은 제안만" | 구현됨(문서) | `docs/working/CURRENT_STATE.md`, `TASKS.md`, `DECISION_REQUESTS.md` 존재 |
| 34 | DESIGN_CHANGE_HANDOFF.md:3 | 운영 규칙 | 승인된 디자인 변경은 먼저 DECISION_REQUESTS.md에 USER_APPROVED로 기록 | 구현됨(문서) | `docs/working/DECISION_REQUESTS.md`에 USER_APPROVED 17회 |
| 35 | research_INDEX.md:7 | AI 제안·설계(채택 기록) | "Vite + React 19 + TS(strict) + @xyflow/react + Vitest + Playwright 채택" | 구현됨 | `app/package.json`(vite ^8.3.5, react ^19.3.1, @xyflow/react ^12.12.0, vitest ^5.0.5, @playwright/test ^1.64.1), `tsconfig.app.json:20` strict |
| 36 | research_INDEX.md:8 | AI 제안·설계 | "의미 명령 + Immer 역패치 + 트랜잭션 + 명시적 제스처 채택, 피드백 = 명시적 Delay 노드 권고" | 구현됨 | 항목 15~17 증거; Delay는 `execution.ts:212-231` kind 'delay' |
| 37 | 21.md:10; 24.md:10; 26.md:8 | 운영 규칙(정직한 표시) | "결과는 구조 판정(Mock)입니다. 실제 엔진 실행 아님", "시연완료아님" — Mock을 완료처럼 말하지 말 것 | 구현됨 | `execution.ts:4` "v0에서는 Mock", `execution.test.ts:155` "구조 판정(Mock) 라벨" |

상태별 개수(37항목, 행마다 주 상태 하나로 셈): 구현됨 27 · 지켜짐(하지 말 것 준수) 2(#23, #30) · 부분 2(#21, #28) · 어긋남 1(#22) · 보류·범위 밖 2(#14, #27) · 실제 PC 필요 3(#6, #13, #26). #24·#29는 구현됨이지만 실제 PC 확인도 필요하고, #1·#8은 구현됨에 주석(입자 고리 안 닫힘 / 고친 뒤 관찰 출력 미확인)이 붙음.

## 가장 중요한 문제 (사용자 원문·승인된 결정 기준, 심각한 순)

1. **어긋남 — Opus Low 하향 금지 규칙 vs streamed-opus 브랜치** (AGENTS.md:53 승인 규칙; 25.md:4, 26.md:6, `origin/codex/streamed-opus` af3be2e `effort:'low'`). 현재 작업 브랜치에는 없음. 그 브랜치/#23 PR을 합치면 규칙 위반이 들어옴 → 합치기 전 effort를 medium 이상으로 바꾸거나 PR을 닫아야 함.
2. **부분 — 승인된 호출 한도(600초/누적 900초) 장부·부분응답 보호 코드가 현재 브랜치에 없음** (23.md:6). 미병합 Draft `origin/codex/streamed-opus`에만 존재.
3. **부분 — codex-verify 검증 순환** (64.md:18): main에는 있으나 실제 PASS 판정 시험이 아직 없고, 현재 작업 브랜치에는 `.claude/skills/` 자체가 없음.
4. **실제 PC 필요 — 실제 소리·실제 TD/Blender·저장 대화상자·Loop C ZIP 실행** (52.md:17, DESKTOP001.md:7, PD-02_app-run.txt:1, 60.md:9): 지금까지 증거는 헤드리스·가짜 SDK·자동 저장 경로 지정뿐.
5. **주석 — PD-02 "바람과 입자 무리 상호작용" 요청**(PD-02_request.txt:2): AI 답이 바람을 직접 쓰지 않고, 관찰상 입자 정렬도는 "안 바뀜" → 입자 쪽으로는 고리가 닫히지 않음. 시험 A의 취지(같은 법칙에서 소리·3D)는 충족하나 "상호작용"을 얼마나 만족하는지는 사용자 판단 필요.
