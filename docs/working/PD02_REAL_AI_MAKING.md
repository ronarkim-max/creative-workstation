# PD-02 — 실제 AI가 작품을 만들고 고친다 (첫 실제 실행)

작성: Claude(Opus 5.5), 2026-11-07 15시 KST, 브랜치 `claude/pd-00-02-first-artwork`. 마스터 플랜 PR #61 PD-02.
판정: **PARTIAL(실제 모델 호출 있음 — 경로는 CLI 에이전트)**. 앱 안 로컬 모델(Ollama qwen3:4b) 경로는 이 클라우드에서 **0회**(모델 없음·외부 모델 저장소 막힘).

## 읽은 원문
| 출처 | 등급 |
|---|---|
| 마스터 플랜 PD-02 절 · CROSSWALK PD-02 · UIR-027~030·052~055·065~068 | FULL_READ |
| Issue #33 댓글 6557927113(AI 진입 단위 = 의미 있는 기능 묶음, 최소 노드/값 아님) | FULL_READ |
| `AI_PRO_01_REPO_GAP_HANDOFF_20261104.md`(docs/ai-pro-01-complete-record 브랜치) | FULL_READ |
| `P7_AI_MAKING_CW700.md`(discover→inspect→plan→preview→apply→observe→validate→revise→record 요약 포함) | FULL_READ |
| 코드: ai-plan · panels(AI) · desktop connections(askLocalAIPlan) · expr · ai-apply-policy · tools/cw | FULL_READ(해당 부분) |
| 아직: archive 08 전문, AI_PRO_01 ARCHITECTURE·CAPABILITY 전문, Issue #46 본문 | NOT_READ — PD-07에서 |

## 무엇이 생겼나
1. **AI가 새 계산 법칙을 쓴다** — AI 답 계약(`ai-plan.ts`)에 `code` 단계와 add의 `code`·`label`. 식 노드(자바스크립트 아닌 자체 식 언어, 상태 prev·px 가능)로 **노드 목록에 없는 법칙**을 만든다. 틀린 식은 몇 번째 글자가 왜 틀렸는지 그대로 돌려줌(고치기 재료). AI에게 보여 주는 그래프에 지금 식과 **식 언어(실제 함수 목록에서 만듦)** 포함.
2. **돌려 보고 고친다(observe→validate→revise)** — `ai-observe.ts`: 구조 검사를 통과한 제안을 결과 바퀴와 같은 함수로 6초 돌려, 새 노드가 결과까지 닿는지·식이 숫자를 깨는지(문제) / 출력 범위가 어떻게 바뀌었는지·아무것도 안 바뀌었는지(사실·주의)를 낸다. 문제는 다음 AI 호출에 실려 감(최대 3번). **취향·점수 판정 없음.**
3. 앱 안 AI 버튼("로컬 AI에게 구조 제안 받기")이 같은 관찰을 쓰고, 검토 화면에 "돌려 본 결과(근사)"·남은 문제를 보여 줌. 로컬 모델 프롬프트에 code 단계·고치기 설명 추가.
4. **CLI** `tools/cw.ts describe`(AI가 보는 작품 + 실제 출력 관찰) · `propose`(AI 답을 같은 계약으로 검사·적용해 보기·관찰, 문제 있으면 안 씀). 어떤 AI 에이전트든 앱과 **같은 계약**으로 작품을 만들 수 있는 길.

## 실제 AI 실행 기록 (evidence/PD-02/)
- 모델: **Claude Opus 5.5(이 Claude Code 세션)** — 앱 CLI만 사용(capabilities → describe → propose). 사람의 열린 요청 원문: `request.txt`.
- 시도 1 `answer-1.json`: 새 법칙 "이완 발화"(`prev >= 1 ? 0 : min(1.2, prev*0.97 + x*0.05)` — 무리 정렬도 + 3D 출렁임을 쌓다가 1을 넘으면 0으로 터짐) → 소리 변조·3D 회전. 관찰 `observe-1.txt`: 소리는 바뀜, **3D 표면 출렁임 "안 바뀜"**.
- AI가 관찰을 읽고 고침(`repair-note-1.txt`): 요청은 "소리와 3D가 같은 법칙에서" — twist는 보는 각도뿐이라 표면 상태와 무관 → 같은 발화를 3D pulse에도. 시도 2 `answer-2.json` → `observe-2.txt` 문제 없음.
- 시도 3 `answer-3.json`: 같은 법칙·연결 + 이름(앱에서 열어 보니 노드 이름이 무엇인지 안 보여 계약에 label을 더함, `repair-note-2.txt`). → **작품 W2** `app/fixtures/benchmarks/W2-ai-fire-law.v3.json`.
- 앱에서 W2를 열어 실제 실행 `app-run.txt` + `w2-result.png`·`w2-split.png`: WebGL2 3D·실제 Web Audio, 변조 지수가 0.15초 간격으로 2.30 → 0.79 → … 쌓였다 터짐.
- 사람의 직접 수정: AI가 쓴 식의 0.97 → 0.9 한 줄을 명령(`node.code.set`)으로 바꾸면 실제 소리 변조가 달라지고 원본은 그대로(unit 시험 — **사람 실제 조작은 아님**, 같은 명령 경로).

## 판정
| 완료 조건(마스터 플랜) | 상태 |
|---|---|
| 자연어 → 실제 모델/도구 호출 → 작품 구조·실행 가능한 소스 → 화면·소리 실제 변화 | **됨(CLI 에이전트 경로, Claude Opus 5.5, 호출 3회)** |
| 최소 한 건 NodeKind 밖 새 알고리즘 | **됨**(이완 발화 법칙 — 상태 있는 식) |
| 앱 안 AI 패널에서 실제 모델 | **0회**(이 환경에 모델 없음) — 사용자 PC Ollama로 확인 필요 |
| 승인 없는 API 과금 | 없음(새 비용 0) |
| GPU·오디오 샘플 단위·임의 코드(JS·GLSL) | 없음 — CODE-NODE-Q(사용자 결정 대기), PD-07 |

## 검사
타입 · 린트(새 경고 0) · 단위 730 · 화면 113 · 바깥 60 · 시험 목록 954. 바뀐 기존 시험 1개: `connections.test.tsx`의 "고친 답"이 결과에 닿지 않는 노드만 더하던 것 → 이제 앱이 "닿지 않아요"로 다시 물으므로 소리까지 잇는 답으로 바꿈(의도한 행동 변화).

## Philosophy fit
넓힘: AI가 **목록 밖 계산 법칙**을 글로 만들어 실제 소리·3D를 바꿈(AI-MOD-01: 읽을 수 있는 소스 노드), 사람은 그 한 줄을 직접 고칠 수 있음. 관찰은 기술 사실만 — 취향 점수·자동 정렬 없음(급진 실험 보호). 출력이 그대로인 구조(통과 자리)는 문제로 막지 않고 '주의'로만. 줄인 것: 없음. 정직: CLI 에이전트 = 앱 안 AI 버튼이 아님, 바람은 MOCK 신호, 관찰은 근사(간격 1/30초).

## 사용자에게 필요한 것
앱 안 로컬 AI(Ollama)로 같은 일을 확인하려면 사용자 PC에서 실행본 + Ollama가 필요 — 또는 이 대화를 데스크톱 앱에서 열어 연결하면 Claude가 직접 확인 가능.

## 2026-11-07 17시 — 사용자 PC 앱 안 로컬 AI 실제 호출 (qwen3:4b-instruct, Ollama 사용자 설치)
앱 "로컬 AI에게 구조 제안 받기", 같은 요청(영어): "Invent a new expression law that accumulates particle coherence and 3D surface energy and resets when it passes 1, then connect it to the FM sound and to the 3D pulse."
| 판 | 결과(실제 모델 호출) | 고친 것 |
|---|---|---|
| 1 | 3번 다 거절 — 더한 노드를 `$` 없이 별명(`law-coherence`)으로 부름 | 이 답에서 선언한 별명은 `$` 없이도 그 노드로(있는 노드와 겹치면 있는 노드), 거절 글에 "$를 붙여 부르세요" |
| 2 | **통과한 구조 제안**: 새 식 노드 2개("Coherence Accumulator"·"3D Surface Energy Accumulator") — 관찰: 소리 변조 0.10~1.06 → **0.00~0.00**, 3D 안 바뀜. 검토 후 적용 → 구조에 생김 → 실행 취소로 원래대로. 식을 열어 보니 **프롬프트 예시의 식을 그대로 베낌** | 예시를 자리표시자로 바꾸고 "베끼지 말 것·입력 x를 이을 것"; 전에는 움직이던 출력이 늘 0이 되면 관찰이 **문제**로 돌려줌 |
| 3 | 3번 다 거절 — 출력 포트 `node-form3d.energy`를 `to`에 씀(명령 검사 영어 오류) | 방향을 미리 보고 "출력 포트라 to에 못 써요(입력 포트: push, pulse, twist, field)" |
| 4 | 3번 다 같은 방향 실수 — 쉬운 말 안내를 받고도 고치지 못함 | (고치지 않음 — 모델 한계로 기록) |
**판단:** 앱 쪽 계약·관찰·고치기 경로는 실제 로컬 모델로 끝까지 돌았고(제안 → 관찰 → 검토 → 적용 → 실행 취소), 거절 이유도 정확했다. 그러나 4B 모델은 이 작품 크기(노드 7개·포트 20여 개)에서 새 법칙을 제대로 잇지 못함. 같은 계약으로 Claude(CLI)는 2번 만에 해냄(위 W2). **사용자 결정 필요(UIR-052 "내 컴퓨터 AI와 인터넷 AI 둘 다, 사용자가 선택")**: 더 큰 로컬 모델(예: 8B 이상, 받기 수 GB)로 시험할지, 인터넷 AI 경로를 열지(비용·키 = 별도 승인).
