# 조각 03 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27`. 다른 브랜치는 `git show origin/...`로만 봄. 수정·커밋·시험 실행 없음.

## 읽은 파일

| 파일 | 줄 수 | 다 읽음 |
|---|---|---|
| corpus/07.md (Issue #7 본문 + 댓글 전체) | 1358 | 예 (1–1358) |
| corpus-docs/docs_master-execution-plan-20261106__MASTER_DECISION_BY_DECISION_TRACE_20261107.md | 113 | 예 (1–113) |
| corpus-head/docs_working_DEV_PROCESS.md | 97 | 예 (1–97) |
| 합계 | 1568 | |

출처 표기: `07:L` = corpus/07.md 줄, `MT:L` = MASTER TRACE 줄, `DP:L` = DEV_PROCESS 줄.

## 항목 표

| # | 출처 | 종류 | 요구 (짧은 인용 + 요지) | 상태 | 증거 / 이유 |
|---|---|---|---|---|---|
| 1 | 07:15, 07:366, MT:8 (DL-002) | 승인된 결정 | "모든 매체는 동등하다… DAW 트랙/피아노롤… 강제하지 않는다" | 구현됨(구조 차원) | 피아노롤·트랙 UI 없음. 그래프 + 결과(입자·3D·FM 소리)를 같은 작품으로 다룸 (`app/src/loop/plan.ts`). 소리에서 뜯기 (`App.tsx` "소리에서 움직임 뜯기(매체 동등성)"). |
| 2 | 07:16, 07:369, MT:78 (DL-072) | 승인된 결정 | "포착 → … 코드·노드… 조사 → 경계를 지정해 추출 → 해체·변형" 왕복, 결과만 뽑고 성공이라 하지 말 것 | 부분 | 고른 물체 → 실제 움직임 + 규칙 노드 + 같이 갈 것을 조각으로 뜯음 (`App.tsx:214-238` `tear` → `cutFragment`, `loop/cut.ts`), 꽂기·붙이기 있음. 임의 외부 작품 코드 수준 추출·재조합은 문서에도 "미완료" (07:548, 07:576). |
| 3 | 07:17, 07:368, MT:28 (DL-022) | 승인된 결정 | "(A) 무목적/급진적 실험 (B) 의도 중심… 절충 금지" — 독립된 동등한 두 흐름 | 부분 | 랜덤 생성이 "취향으로 거르지 않아요" (`App.tsx:344`), 실험 복사본/버전 나무 (`loop/branch.ts`, `version-tree.tsx`), AI 적용 정책에 실험 모드 (`loop/ai-apply-policy.ts`). 두 흐름을 따로 고르는 작업 흐름 수준의 분리는 확인 못 함(짐작). |
| 4 | 07:18, MT:14 (DL-008), AGENTS | 승인된 결정 | "정확성 및 직접 편집 자유가 최상위… 언제든 전체 시스템을 직접 조작" | 부분 | 노드·값 정밀 입력, 구조 편집, CLI (`app/tools/cw.ts`)는 있음. Mapper Curve 직접 편집은 "아직 미구현" (`inspector.tsx:109`). |
| 5 | 07:23 | 승인된 결정 | 큰 캔버스 "자유 배치·줌/팬·그룹/계층/폴딩·내부 편집" | 부분 | React Flow 자유 배치·줌·팬 있음. 그룹/계층 폴딩/서브그래프 내부 편집 코드 못 찾음. |
| 6 | 07:24 | 승인된 결정 | 계층형 모듈 내부 "뜯고 바꿀 수 있음", "모듈레이션 amount/curve/offset/smoothing" | 부분 | Mapper에 amount/offset/smoothing 값 있음 (`loop/start.ts:191`). curve 편집 없음 (`inspector.tsx:109`), 내부 발진기·필터까지 여는 계층 모듈 없음. TASKS.md:82 "T07 Curve/모듈레이션" 열림. |
| 7 | 07:25 | AI 제안·설계 (장기) | 자연 데이터 (A) 제어 / (C) 관계가 구조로 확장 — "장기 기획… v0 엔진 승인과 다름" | 보류·범위 밖 | 문서상 장기. |
| 8 | 07:26, MT:26 (DL-020) | 승인된 결정 | "핵심 외부 프로그램을 무조건 자체 재구현하거나 호환성을 희생하지 않는다" | 구현됨(방향) | TD/Blender/Max/Ableton 다리 유지 (`integrations/*`, `desktop/connections.cjs`). |
| 9 | 07:29, MT:37-39 (DL-031~033) | 승인된 결정 | 결과 ↔ 구조 보기 전환·동시 배치, Follow/Pinned | 구현됨 | 결과/구조/나란히 버튼과 Alt+1/2/3 (`App.tsx:609`, `view-preferences.test.ts:110`). Inspector "Follow · 고정" (`inspector.tsx:93-101`). |
| 10 | 07:29, MT:38 (DL-032) | 승인된 결정 | "듀얼 모니터", 화면마다 무엇을 보일지 고르기 | 안 됨 | BrowserWindow가 하나뿐 (`desktop/main.cjs:215`). 앱 안에서 떼어 내기만 있음. 07:576·07:593에 "OS 다중창 미구현". |
| 11 | 07:30, MT:41-42 (DL-035/036) | 승인된 결정 | 직접 잡기 어려운 대상: 시간 구간 조회, 구성요소 목록, AI 원인 후보 | 부분 | "하나씩 꺼 보기" 원인 확인 (`loop/control-graph.ts:184 soundEffectOf`, `app/cause-probe.ts`)은 소리만. 시간 구간 이벤트 조회 UI는 TD 기록 쪽만, 결과 쪽은 확인 못 함. |
| 12 | 07:31, 07:649 | 승인된 결정 | 결과 ↔ 구조 연동 + 사용자 주도 추출 경계 D안 승인. Extraction Cut Inspector 세부는 미확정 — "세부 설계 전체 승인으로 확대하지 말 것" | 구현됨(D안) / 보류(세부) | 구조 선택 → 결과 강조 (07:487), 자르기 선택 `CutChoice` (`App.tsx:217`). 세부 Inspector는 #40으로 넘어감(이 조각 밖). |
| 13 | 07:32, MT:47-52 (DL-041~046) | 승인된 결정 | 대상별 기본 조작기 + "마지막 조작기 기억" + AI 추천, 새 UI는 "제안→미리보기 비교→채택", 복수 UI 유지·삭제 | 안 됨 | `lastTool`/마지막 조작기, AI가 만든 편집 UI 후보·비교 코드 못 찾음(grep 0건). 휴지통·복원은 스킬에만 있음 (`loop/skill.ts:34,160-161`). |
| 14 | 07:33, MT:53-55 (DL-047~049) | 승인된 결정 | 전역 AI + 맥락 AI, 위험도에 따라 승인 | 구현됨(부분 범위) | 기능 묶음 AI (`app/ai-groups.ts`), 위험도 정책 "작은 값은 바로 / 구조는 검토 / 실험 중엔 바로" (`loop/ai-apply-policy.ts`). |
| 15 | 07:540, MT:109 (Issue #33 정정) | 사용자 원문 | "AI기본진입은 큰작업영역과 최소노드/파라미터 사이의 의미있는기능묶음" | 부분 | 묶음이 2개뿐(파티클 count/speed, FM carrier/index), 노드 id 고정 (`ai-groups.ts:5-9`). 다른 노드 종류에는 묶음 없음. |
| 16 | 07:36, MT:31 (DL-025) | 승인된 결정 | AI-friendly API-first + CLI: 탐색·JSON·"dry-run·실행·undo·오류" | 부분 | `app/tools/cw.ts` check/plan/apply(기본 dry-run)/capabilities/describe/propose, 앱과 같은 `executeTransaction`. CLI에 undo 명령은 없음(원본 파일을 덮지 않는 것으로 대신). |
| 17 | 07:37 | 승인된 결정 | 원본 timestamp 보존, "일반 노브에 저수준 Raw Step 선택지를 강제 표시하지 않는다" | 부분 | Raw Step 강제 표시 없음. 값에 시각이 없다고 문서가 스스로 밝힘 (07:1148 "값에 시각이 없음"). |
| 18 | 07:38, MT:74-77 (DL-068~071) | 승인된 결정 (장기) | RT-01 Fast Path + Shadow, TIME-01 prepare→arm→commit, LAT-01, PERF-01 — "장기 방향과 구현 약속을 구별" | 부분 | `loop/shadow.ts` prepare/arm/commit + 충돌 검사(사람이 바꾼 것은 덮지 않음), `fast-path.test.ts`. 스스로 "샘플 정확 적용 아님·xrun 측정 안 함"이라고 밝힘 (shadow.ts 머리말). 물리 지연 실측 없음 (07:1150). |
| 19 | 07:39, 07:373, MT:79 (DL-073) | 승인된 결정 | Laya는 "채택·설치 승인 아님" | 구현됨(금지 지킴) | Laya 코드 없음. 로컬 Ollama + 구독 CLI만 (`desktop/connections.cjs:156-162`). |
| 20 | 07:40, MT:63-67 (DL-057~061) | 승인된 결정 (장기) | Skill Studio·검증·버전 고정 — "현재 구현됐다고 하지 않는다" | 부분 | 스킬 판(revision) 지문·작품별 pin·draft/tested/registered·휴지통 (`loop/skill.ts:10,126,160`, `app/skill-tools.tsx`). 통합 Studio 전체는 아님. |
| 21 | 07:47-52, 07:271 | 승인된 결정 | T03 5개(07:271에서 USER_APPROVED): 작품/배치/작업공간 분리, 0-지연 순환 보존 + 실행 차단, single 입력 두 번째 연결은 replace 없이 거부, multi 입력 combine policy 필수 | 구현됨 | `model/commands.ts:417` (replace 없으면 거부), `model/execution.ts:342` (포트 SCC 0-지연 blocked), `:138-141,348-352` (combine-policy-required/incompatible), `types.ts:66`. 시험 `model/execution.test.ts`, `commands.test.ts`. |
| 22 | 07:53 | AI 제안·설계 → 승인 | 노드 단위 아닌 "포트 수준 feedthrough 즉시 의존 그래프와 SCC" | 구현됨 | `model/execution.ts:277,390-391` (Tarjan, 엣지만 blocked, Delay 경로는 실행 가능). |
| 23 | 07:68 | 운영 규칙 | 러너: `ronarkim-max`만, flock 하나만, #1/#2 제외, API 인증 환경변수면 거부, 자동 재시도 없음 | 구현됨 | `tools/claude-runner/lib.mjs:6-7,27,30,63`, `run.sh:8`. `--once`는 막힘 (`runner.mjs:8` "--once disabled pending Claude isolation approval"). |
| 24 | 07:72 | 운영 규칙 | "bwrap 실패→비격리 fallback은 금지" | 구현됨(짐작) | `runner.mjs`는 `--check-only`만, `isolation.mjs` runCheck. fallback 분기는 못 찾음(전수 확인은 안 함). |
| 25 | 07:75, 07:116, 07:147 | 승인된 결정 / 운영 규칙 | "상시·반복 Anthropic API 종량제 운영은 사용하지 않는다" | 부분 | 앱 AI는 Ollama 또는 구독 CLI(`claude -p`, `codex exec`) (`connections.cjs:156-179`), API 엔드포인트·키 코드 없음. **위험:** `spawn(...)`에 env를 따로 주지 않아 사용자 환경에 `ANTHROPIC_API_KEY`가 있으면 `claude -p`가 종량제로 돌 수 있음(러너는 이런 env를 거부하는데 앱 경로는 안 함, `connections.cjs:181`). |
| 26 | 07:76-77, 07:195, DP:89 | 운영 규칙 | main 직접 push·force push·자동 merge 금지, GitHub push는 승인 대상 | 실제 기록 확인 필요 | 코드로 판단할 수 없음. main 병합은 사용자 승인 기록과 함께 있음 (07:1058 "ㄱㄱ"·"허용할게"). CI는 PR·main push만 (`.github/workflows/check.yml:5-9`). |
| 27 | 07:119, 07:152, AGENTS | 운영 규칙 | 보고마다 Implemented by / Reviewed by / Verified with / Remaining risks / Approval pending | 구현됨(기록) | 07:793-796, 07:880-888 등 Claude 인계마다 있음. |
| 28 | 07:190-194, 07:262, 07:288 | 사용자 원문 | "깃허브를 뒤져서 뭘 해야하는지 알아내서 나한테 보고하고 맞는지 검사받아", "질문하지 말고 다음작업 알아서 실행", 작은 Task 뒤에 멈추지 말 것 | 운영(코드 밖) | AGENTS.md "작은 Task 완료만으로 상위 목표를 종료하지 않는다"에 반영됨. |
| 29 | 07:288, 07:483 | 사용자 원문 / 승인된 결정 | "모델은 오퍼스 사용해서 만들어", "Claude Opus는 Low가 아닌 최소 Medium" — 07:485는 보호 실행기 effort를 Medium으로 바꿨다고 함 | 어긋남 (GitHub 기준) | GitHub에 있는 보호 실행기는 그대로임: `origin/codex/streamed-opus:tools/claude-runner/pro-stream-provider.mjs:19,56` = `effort:'low'`, `'--effort','low'`. 작업 브랜치 `tools/claude-runner/pro-provider.mjs:6` = `MODEL = 'claude-sonnet-5-5'`. Medium으로 바꾼 것은 Work 로컬에만 있고 어느 브랜치에도 push되지 않음(모든 원격 브랜치 검색). 지금 러너는 쓰지 않으니 영향은 적지만, "구현/시험함"이라는 주장이 GitHub로 확인되지 않음. |
| 30 | 07:459, 07:474, MT:111 (Issue #44) | 사용자 원문 / 승인된 결정 | 지금 외관은 임시, 나중에 "깔끔하고 세련되고 섹시하게", 배치·작동 원칙은 유지하고 비주얼 전체 교체, 22 PNG는 참고일 뿐 | 부분 | `docs/working/DESIGN_SYSTEM_V1.md`, `app/src/app/design.css` 있음. 최종 디자인 완료라는 근거는 없음(이 조각 범위에서는 확인 못 함). |
| 31 | 07:466-476, AGENTS | 사용자 원문 | 매 작업 시작에 철학·필수 요소를 짧게 리마인드 | 구현됨(문서) | AGENTS.md "착수 전 의도 리마인드". 실제로 지키는지는 대화 기록을 봐야 함. |
| 32 | 07:433 | AI 제안·설계 (UI28 구현 주장) | 결과 기본·구조·분할, Inspector, 드래그/연결/삭제·Undo/Redo, 모의 제안 diff/적용/거부/충돌, A/B 실험·선택 채택, JSON 저장/열기/손상 거부 | 구현됨 | `model/history.ts`, `model/session.ts`(parseProject), `loop/branch.ts`·`merge.ts`, `App.test.tsx`, `e2e/smoke.spec.ts`. |
| 33 | 07:442 | AI 제안·설계 (결함 수정 주장) | 파일을 연달아 열면 늦게 끝난 옛 파일이 새 파일을 덮는 결함을 고침 | 구현됨 | `App.test.tsx:59` "ignores a stale read failure after a newer file has opened". |
| 34 | 07:487 | AI 제안·설계 (T08) | 구조 선택 → 결과 강조는 실제 upstream 경로로, 선택해도 문서/Undo 안 바뀜 | 구현됨(주장 + 이름 확인) | 07:487에 E2E가 적혀 있음. 시험 이름은 따로 확인 안 함(짐작). |
| 35 | 07:494, 07:519 | AI 제안·설계 (T05) | 분할 비율 25~75%, 키보드, Alt+1/2/3, 입력 중 단축키 막기, 재시작 뒤 복원 | 구현됨 | `App.tsx:583`(입력 중·조합 중 막기), `view-preferences.test.ts:110`. |
| 36 | 07:501 | 운영 규칙 / 안전 | Electron renderer Node 차단, sandbox, contextIsolation | 구현됨 | `desktop/main.cjs:222-224` `sandbox:true, nodeIntegration:false, contextIsolation:true`. |
| 37 | 07:510, 07:521 | AI 제안·설계 (#30) | 실제 AI 제안→검토→적용→Undo, Max/TD OSC, Blender set/inspect | 실제 PC 필요 | 코드 `desktop/connections.cjs`, `integrations/*`, 시험 `desktop/*.test.cjs`, `integrations/tests`. 실제 Max/TD/Blender/Ollama 동작은 사용자 PC에서 `REAL_APP_CHECKLIST.md`로 봐야 함. |
| 38 | 07:528 | AI 제안·설계 (#32) | 정밀 입력 + 취소 + Undo | 구현됨(짐작) | `app/parameter-step.ts`+시험. 자세한 확인은 안 함. |
| 39 | 07:530 | 사용자 원문 | "패널 각자 자유 크기/위치, 하단에만 두지 않는 여러 작업 위치의 AI 호출" | 부분 | 칸 교환·8손잡이 크기·떼어 내기 (`resize-math.ts:1` EDGES 8개, `dock-model.ts`). "임의 새 분할 트리/탭/OS 다중창은 미구현"이라고 스스로 밝힘 (07:576). |
| 40 | 07:569 | AI 제안·설계 | "작업을 버리는 닫기 버튼은 추가하지 않음" | 구현됨(짐작) | 이 조각에서 전수 확인은 안 함. |
| 41 | 07:586-587 | 사용자 원문(지시 반영) | 앱 전체 가로·세로 스크롤 없음, 고정 글자 선택 금지, 입력 칸은 선택 가능 | 구현됨 | `workspace.css:107-108` `overflow:hidden; user-select:none` + input/textarea/contenteditable `user-select:text`. |
| 42 | 07:604, 07:656 | 사용자 원문 / 승인된 결정 | 결과 화면은 시간 UI 없는 연속 흐름, "상시 타임라인/재생 버튼을 강제하지 않음", 구조에서 미리보기 제거, 나란히 50:50 | 구현됨 | `result-stage.tsx:346-347` 캔버스 + 상태 표시뿐, 재생/타임라인 없음. TD 단계 띠는 TD 그림일 때만 (`td-filmstrip.tsx`, `App.tsx:627`). |
| 43 | 07:611-632, MT:107 | 승인된 결정 (USER_APPROVED, "NOT IMPLEMENTED") | UCR: 작품 그래프 하나 + 타입이 있는 의존·실행 계획 + 매체별 실행기 + 명시적 다리 + 공통 시간. 외부 도구는 "선택적 어댑터이며 원본 작품 모델의 주인이 아님" | 부분 | 하나의 인과 그래프·노드별 실제 실행자 `loop/plan.ts`, 저장 형식 v3로 외부 잇기를 그래프 노드로 (`model/format.ts:2,281-326`). 매체별 독립 실행기(오디오 RT 스레드 등)는 없음 — 브라우저 메인 스레드 + Web Audio (`shadow.ts` 머리말). 언어·스레드 구조는 문서상 보류. |
| 44 | 07:652 | 승인된 결정 (UX-BOUNDARY-02) | Capture: 원인을 몰라도 관찰만 따로 저장, "관찰만 저장하고 추출을 진행하지 않는 것도 유효한 완료 상태", "복수 비연속 시점" | 부분 | 잡기 = 최근 구간 + 그때 구조를 라이브러리 항목 `kind:'capture'`로 (`loop/capture.ts:1-10`). 비연속 여러 시점·다매체 관계를 관찰 객체로 저장하는 기능은 못 찾음. |
| 45 | 07:653 | 승인된 결정 | Investigate: "직접 확인된 구조 / 실험으로 검증된 인과 / 상관 / AI 추정 / 자료 부족"을 구분, 한 노드가 유일 원인이라고 추측 금지 | 부분 | 꺼 보기 = 계산으로 확인한 인과 (`control-graph.ts:134,184`), 외부 조각 Closure의 "[짐작]" 표시 (`loop/external-fragment.ts`, `loop-ui.tsx`), 포착 보증 수준 (`loop/fidelity.ts`). 다섯 등급을 하나의 증거 모델로 두지는 않음. TD 픽셀 → 원인 OP는 하지 않음(정직하게 표시). |
| 46 | 07:654 | 승인된 결정 | Extract: 경계를 사람이 고침, "원본 복제와 AI 재구성을 동등한 출처로 가장하지 않음" | 부분 | `CutChoice` cutOut/carry, Lineage·지문 (07:1078). 세부 UI는 다음 결정으로 미룸. |
| 47 | 07:655 | 승인된 결정 | Capture→Investigate→Extract는 순서를 강제하는 마법사가 아님 | 구현됨 | 뜯기·꽂기·꺼 보기가 각각 따로 불림 (`App.tsx` tear, cause-probe). 마법사 없음. |
| 48 | 07:657 | 승인된 결정 | 조사·AI 추론이 오디오 RT callback을 막지 않기, 미리보기·승인·안전 commit·Undo | 구현됨(짐작) | AI는 데스크톱 프로세스에서 비동기 (`connections.cjs`), 적용은 같은 제안/Undo 경로 (`ai-apply-policy.ts`). |
| 49 | MT:110 (CAP-01 정정) | 사용자 원문 (정정) | "결과 객체의 실제 움직임+생성 규칙 선택이 기본, '직전 N초' 소급은 보조" | 구현됨 | `App.tsx:214-238` "실제로 움직인 모습 + 만드는 규칙(실제 구조) + 사람이 고른 같이 움직이는 것". |
| 50 | 07:839, 07:866 | 감사 Q-01 (AI 제안·설계) | 외부 명령은 TD/Blender가 실제로 해 본 뒤 CWK1 답, 3초 무응답 = 결과 불명, expect가 다르면 덮지 않음 | 실제 PC 필요 | `connections.cjs:697` CWK1·3000ms, `touchdesigner_setup.py:430` expect. fake-sdk/loopback 시험 있음. 실제 TD·Blender는 사용자 PC에서 봐야 함. |
| 51 | 07:867 | 감사 Q-02 | 외부 Undo 기록은 적용 답을 받은 뒤에만 옮기고, 결과 불명은 "확인 안 됨" | 구현됨(unit) / 실제 PC 필요 | `app/external-undo-unknown.test.ts:4`. |
| 52 | 07:868, 07:944 | 감사 Q-03 | 저장 안 된 변경 표시·자동 저장·다시 켰을 때 복구, 버전도 | 구현됨 | `app/recovery.ts`, `recovery.test.ts`, `recovery-bounds.test.ts`. |
| 53 | 07:870 | 감사 Q-05 | 깨진 라이브러리 기록은 `cw.library.v1.unreadable`에 보관 + 경고 | 구현됨 | `loop/library.ts`에 그 키 있음. |
| 54 | 07:872, 07:907 | 감사 Q-14 | CLI apply는 dry-run이 기본, 원래 파일·있는 파일을 덮지 않음 | 구현됨 | `app/tools/cw.ts:1-13`, 시험 `cw.test.ts`. |
| 55 | 07:969, 07:974 | 승인된 결정 (CI-AUTO-Q "PR·main만 자동") | PR과 main push에만 자동 CI | 구현됨 | `.github/workflows/check.yml:5-9` (workflow_dispatch, pull_request, push main). |
| 56 | 07:969, 07:975 | 승인된 결정 (EXT-ADOPT-Q "값만") | TD/Blender 복사본에서 원래로 가져올 때 고정 값만, 단계 추가·삭제 없음 | 구현됨 | `app/version-tree.tsx:122-140`. |
| 57 | 07:969, 07:976 | 승인된 결정 (UCR-FORMAT-Q "진행") | 저장 형식 v3, v2는 열 때 옮기고 원래 파일은 그대로 | 구현됨 | `model/format.ts:2,286-326`. |
| 58 | 07:910 | 승인 대기였다가 승인 (DECISION_REQUESTS:111) | LICENSE-BLENDER-Q: bpy 스크립트만 GPL | 구현됨 | `integrations/blender_bridge.py:1-2`, `blender_autostart.py`, `install_blender_autostart.py`에 SPDX GPL-3.0-or-later. 앱 본체는 별도. |
| 59 | 07:1131 | 사용자 원문 (READ-STAGE-01) | "작업 들어가기 전에 일단 전문을 한번 읽고… 메인 규칙으로 md에 저장해" | 구현됨(문서) | `AGENTS.md:26`, `CLAUDE.md:5`, `DECISIONS_CURRENT.md:9` (cw-dev 기준). 참고: `/home/claude/creative-workstation/CLAUDE.md`(이 세션에 실린 다른 사본)에는 READ-STAGE-01 줄이 없음 — 옛 사본. |
| 60 | 07:1168-1177 | 승인된 결정 (RANDOM-BROKEN-Q "가끔 남기기") | 랜덤 그물 일부에 진짜 0-지연 고리를 남기고 이름·설명에 밝힘, "Delay 넣어 풀기", 자동으로 고치지 않음 | 구현됨 | `loop/start.ts:166-178` (r()<0.2), `:200` 이름 "· 안 도는 고리 N", `structure.tsx:155` 버튼, `model/fixes.ts:29` delayFixOps, `start.test.ts:51`. 확률은 0.2 × (Mapper가 있을 때)라 "약 1/6"과 대체로 맞음. |
| 61 | 07:1170-1171 | AI 제안·설계 (LOOP-FIX-01) | 막힌 연결은 소리도 읽지 않음, 같은 (노드, 시각)은 한 번만 계산 | 구현됨(짐작) | `control-graph.ts` + `control-graph.test.ts`. 줄 단위 확인은 안 함. |
| 62 | 07:1238-1244 | 승인된 결정 (TD-EXPR-Q "값으로 넣고 알리기") | TD 식은 ast 안전 목록으로, 목록 밖은 실행하지 않고 값으로 넣고 알림, 다시 하기에도 검사 | 구현됨 / 실제 PC 필요 | `touchdesigner_setup.py:234,474-484` `_safe_expr`, `connections.cjs:1061,1080` `frozen`. 진짜 TD의 ast는 확인 목록 1.13. |
| 63 | 07:1209-1213 | AI 제안·설계 (CAUSE-PROBE-01) | 잠깐 꺼 보기 = 듣기 설정만, 작품·Undo 기록은 그대로 | 구현됨 | `control-graph.ts:134` off 집합, `app/cause-probe.ts`. 소리만 해당(그림은 아님)이라고 밝힘. |
| 64 | 07:1272 | AI 제안·설계 (AUDIO-REAL-01) | 진짜 Web Audio로 FM 옆띠가 Bessel 값과 맞는지 확인 | 구현됨 | `app/e2e/audio-real.spec.ts`. |
| 65 | 07:1305-1310 | AI 제안·설계 (real-app 수정 주장) | TIMELINE-DRIVEN, TD-PAUSED-SYNC, RELOAD-REPLAY 등 | 구현됨(코드) / 실제 PC 필요 | `route-runner.ts:63`, `td-structure.ts:63`, `touchdesigner_setup.py:1004-1015` op.TDResources, `connections.test.cjs:269` RELOAD-REPLAY. |
| 66 | 07:1138 | AI 제안·설계 (Q-15) | Blender 다리가 값이 오면 10ms마다 확인 | 구현됨 | `blender_bridge.py:57` `FAST_TICK_SECONDS = 0.01`. CPU 부담은 실제 Blender 필요(확인 목록 2.10). |
| 67 | 07:1313 | AI 제안·설계 (ASSUMPTION) | 식이 정하는 값만 바뀐 순간은 따로 남기지 않음 — "사용자 승인 필요 여부 확인 바람" | 보류·범위 밖 | 사용자 확인 대기(TIMELINE-EDIT-Q 등, 07:1315). |
| 68 | MT:10-11 (DL-004/005) | 승인된 결정 (REJECTED) | 현상/세계, 관계를 강제 최상위 단위로 만들지 않음 | 구현됨(금지 지킴) | `model/types.ts`에 World/Phenomenon 최상위 타입 없음 (grep에 걸린 것은 3D 좌표 `vertexWorld`뿐). |
| 69 | MT:34, MT:44, MT:60-61 (DL-028/038/054/055) | 승인된 결정 (OPEN/미승인) | 초기 좌우 와이어프레임, 모호한 클릭 팝오버, 특이한 노브/슬라이더를 승인된 것으로 보지 말 것 | 보류·범위 밖 | 금지 계약. 어긴 흔적은 못 찾음. |
| 70 | MT:30 (DL-024) | 승인된 결정 (DEFERRED) | Claude 24단계 프롬프트를 강제 의식으로 만들지 않음 | 보류·범위 밖 | — |
| 71 | MT:59 (DL-053) | 승인된 결정 | AI 자율성 설정 UX + "공연·전시 운영 보호층" | 부분 | 자율성 설정 3단계 있음 (`ai-apply-policy.ts` situational/always-review/always-apply). 공연·전시 보호층(잠금 등) 코드 못 찾음(grep 0건). |
| 72 | MT:62, MT:68-69 (DL-056/062/063) | 승인된 결정 | 실험 갈래 비교·부분 채택·재변형, 의존성/충돌 처리 | 구현됨(부분 범위) | `loop/branch.ts`, `branch-compare.ts`, `merge.ts`(3-way, 충돌은 원래 유지, 07:790), `version-tree.tsx`. 브리지(의존성 자동 동반) 세부는 확인 못 함. |
| 73 | MT:72 (DL-066) | 승인된 결정 | Smart Connection C+D+E | 안 됨(짐작) | "smart" 관련 코드 못 찾음. 잇기 매핑 곡선은 있음 (07:789). 원문 DL-066 세부를 이 조각에서 못 봄. |
| 74 | MT:73 (DL-067) | 승인된 결정 | 다중 파라미터: 계층형 UI + 타입이 있는 합성 그래프 | 부분 | combine policy (control sum / event merge) `execution.ts:150`. 계층형 UI는 없음. |
| 75 | MT:113 | 운영 규칙 (AI 제안) | 개발 시작 때 결정마다 담당 CW의 "원문→구현 파일→테스트"로 잇기 | 부분 | 이 추적표는 `docs/master-execution-plan-20261106` 브랜치에만 있고 작업 브랜치에는 없음. `STATUS_REGISTRY.md`(162줄)에 CW-id가 55번 나옴. |
| 76 | DP:7-9 | 승인된 결정 (CHANGE-20261031-001) | Milestone→Task→검증 항목, "실행된다 ≠ 완료", 시험을 통과시키려고 요구를 약하게 하지 않음 | 운영(판단 불가) | 코드로 판단할 수 없음. |
| 77 | DP:13, DP:43 | 운영 규칙 | "Task 시작 시 등급을 정하고 ROADMAP에 적는다" ↔ "ROADMAP_UI는 11-03 기록(동결)" | 어긋남(문서 내부) | 같은 DEV_PROCESS 안에서 두 지시가 부딪힘. 지금 등급을 어디에 적는지 정하지 않음. |
| 78 | DP:21, DP:39 | 운영 규칙 | `npm run check` = typecheck → lint → unit → build → E2E | 구현됨 | `app/package.json` check: tsc -b, oxlint, vitest, check:outside, playwright. build는 Playwright webServer에서 `vite build` (`playwright.config.ts` webServer). |
| 79 | DP:27, DP:59-64 | 운영 규칙 | 새 연구는 `docs/research/R-<TaskID>-*.md`, `[FACT]/[INFERENCE]/[UNVERIFIED]`, INDEX에 한 줄 | 부분 | `docs/research`에 R- 문서가 2개뿐(T01, T03). 그 뒤 연구는 `docs/working/*` 여러 문서에 흩어짐. |
| 80 | DP:31 | 운영 규칙 | 단위 + 상호작용 + Playwright E2E + 실패해야 하는 시험 | 구현됨 | 단위 다수, e2e 12개 spec, "일부러 망가뜨린 변형" 기록 (07:1180 등). |
| 81 | DP:32 | 운영 규칙 | 스크린샷은 `app/test-results/*.png`, 커밋하지 않음 | 구현됨 | `.gitignore:6`, `app/.gitignore:27`, git에 test-results 0개. |
| 82 | DP:42 | 운영 규칙 | Mock/임시 기능은 화면과 문서 모두에 Mock으로 표시 | 구현됨 | `result-stage.tsx:347` "MOCK 시각 미리보기 · 바람 신호 MOCK", Inspector "Mock 노드" (`inspector.tsx:102`). |
| 83 | DP:47 | 운영 규칙 | 작품 상태는 모두 명령 계층 하나를 거침 | 구현됨 | `executeTransaction` (`model/commands.ts`)을 GUI·CLI·AI가 같이 씀 (`cw.ts:18`, `shadow.ts`). |
| 84 | DP:52 | 운영 규칙 | "콘솔 오류 0 (E2E에서 검사)" | 부분 | pageerror/console error 검사는 `e2e/smoke.spec.ts:5`, `node-tools.spec.ts:6` 두 곳뿐. 나머지 10개 spec은 콘솔 오류를 보지 않음. |
| 85 | DP:54 | 운영 규칙 | 1440×900과 좁은 폭 1280에서 레이아웃 확인 | 부분 | 기본 viewport 1440×900, 390px 시험 있음 (`dock.spec.ts:48`). 1280 시험은 없음(07:437에 Windows에서 손으로 봤다는 기록만). |
| 86 | DP:84-90 | 운영 규칙 | 사용자 승인 필요: 창작 철학, 화면 기본 원칙, 데이터 모델 의미, 실제 엔진/AI 도입, push, 기존 결정과 부딪히는 변경 | 보류·범위 밖 | 운영 규칙. 이 조각에서 위반 근거는 못 찾음. |
| 87 | 07:54 | AI 제안·설계 | CURRENT_STATE의 "remote 없음·커밋 2개" 옛 문장 고치기 | 구현됨 | 지금 `CURRENT_STATE.md`에 그 문장 없음. |
| 88 | 07:446, 07:560 | AI 제안·설계 (남은 일) | Curve 편집/모듈레이션, 전체 키보드, 성능 기준, 임의 그래프 실행 | 안 됨 | `TASKS.md:82` "[ ] T06 성능 목표 · T07 Curve/모듈레이션 · T08 양방향 관계 세부 · T12 전체 키보드 검증". |

## 상태별 개수 (88개 항목)

- 구현됨 (부분 범위·"짐작" 표시 포함): 48 — 그중 "짐작"은 #24·#34·#38·#40·#48·#61
- 부분: 24
- 안 됨: 4 (#10, #13, #73, #88)
- 어긋남: 2 (#29, #77)
- 보류·범위 밖: 5 (#7, #67, #69, #70, #86)
- 실제 PC / 실제 기록 확인 필요 (단독): 3 (#26, #37, #50). #51·#62·#65는 "구현됨 / 실제 PC 필요"라 구현됨에 셈.
- 운영(코드로 판단 불가): 2 (#28, #76)

(두 상태를 같이 적은 항목은 앞에 적은 상태로 셈.)

## 가장 중요한 문제 (사용자 원문·승인된 결정 가운데 어긋남/안 됨/부분, 심각한 순)

1. **Opus 최소 Medium 지시가 GitHub에 없음 (#29, 07:288·07:483 사용자 원문/USER_APPROVED)** — 07:485는 "IMPLEMENTED/TESTED: 보호 Opus 실행기 effort를 Medium으로"라고 하지만, GitHub에 있는 유일한 stream 실행기 `origin/codex/streamed-opus:tools/claude-runner/pro-stream-provider.mjs:19,56`는 `effort 'low'`이고, 작업 브랜치의 `pro-provider.mjs:6`은 `claude-sonnet-5-5`. 로컬에만 있는 변경을 완료라고 기록한 것. 지금은 러너를 쓰지 않아 실제 피해는 적음.
2. **API 종량제 금지의 빈틈 (#25, 07:75 확정 제약)** — 앱의 구독 CLI 호출(`desktop/connections.cjs:181`)이 환경 변수를 그대로 넘김. `ANTHROPIC_API_KEY`가 있으면 `claude -p`가 종량제로 돌 수 있음. 러너(`lib.mjs:30`)는 이런 env를 거부하는데 앱 경로는 거부하지 않음.
3. **직접 편집: Curve/모듈레이션과 계층 모듈 (#4·#6·#88, 07:24 승인 방향 + T07)** — Mapper 곡선 편집이 "아직 미구현"(`inspector.tsx:109`), 모듈 내부(발진기·필터)를 여는 계층 편집과 그룹/폴딩이 없음. 직접 정밀 편집이 최상위 원칙이라 영향이 큼.
4. **조작기 기억·AI가 만든 편집 UI 비교·공연 보호층·듀얼 모니터 없음 (#10·#13·#71, DL-032·041~046·053 APPROVED-DIRECTION)** — `lastTool`, 편집 UI 후보·A/B, 공연/전시 잠금, OS 다중 창 모두 코드 없음. 장기 방향이지만 승인된 결정.
5. **UX-BOUNDARY-02 Capture/Investigate가 일부만 됨 (#44·#45, 07:652-653 USER_APPROVED)** — 관찰 객체가 "최근 구간 + 구조" 하나뿐이고 비연속 여러 시점·다매체 관계를 관찰로 저장할 수 없음. 증거 다섯 등급(직접 확인/실험/상관/AI 추정/자료 부족)이 하나의 모델로 없음. 꺼 보기는 소리에만 됨.

(그 밖: AI 기능 묶음이 2개뿐이고 노드 id가 고정됨 #15 · UCR 매체별 실행기가 없음 #43 · 콘솔 오류 검사가 e2e 2곳뿐 #84 · DEV_PROCESS 안에서 ROADMAP 동결과 등급 기록 지시가 부딪힘 #77.)
