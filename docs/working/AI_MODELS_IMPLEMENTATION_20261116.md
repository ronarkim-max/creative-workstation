# AI 모델 탑재 — Laya 라우팅 → MAP-Elites → DDSP → 재료 모델 (2026-11-16)

사용자 원문(11-16 07:41): "AI 모델 탑재 — DECISIONS_CURRENT.md의 11월 8일 AI-STRUCT-CORE·LAYA-01·NO-PAID-API-01, DECISION_REQUESTS.md의 AI-MODELS-20261108, 마스터 플랜 CW-706~707을 읽고 진행해. 기존 Claude Code·Codex 구독 CLI와 Ollama 호출을 재사용해. Laya로 정해진 작업 유형과 도구를 고르고, 열린 창작·코드 작성은 LLM에 맡겨. Laya → MAP-Elites → DDSP → 추가 재료 모델 순으로 진행하고, 전문 모델을 붙였을 때 단일 모델 대비 실제 이득을 확인해. 기존 종량제 기본 차단을 지키고, 설치·계정이 필요한 건 요청표에 적어."

읽은 원문: DECISIONS_CURRENT 2026-11-08 절 전체(AI-STRUCT-CORE·AI-OVERLAP-OUT·AI-NETWORK-FREE·LAYA-01·NO-PAID-API-01) · DECISION_REQUESTS AI-MODELS-20261108 · P7_AI_MAKING_CW700.md 전체(CW-700~707 판정표) · R4 감사 CW-706·707 원문 줄 · archive 28(Laya 우선 포트폴리오 — 후보 표·원칙 6개) · desktop/connections.cjs AI 다리 전체(askLocalAI·Plan·Routes·postLocalAI·runCli·subscriptionOnlyEnv) · panels.tsx AI 제안 경로.
브랜치 `claude/ai-models`(기반 `claude/music-pro` 3b6ec04).

## 무엇이 실제고 무엇이 자리표시인가

| 단계 | 들어간 것 | 실제 | 자리표시·안 한 것 |
|---|---|---|---|
| 1 Laya 라우팅 | `loop/ai-router.ts`: 요청 → 정해진 유형 7개(값·구조·잇기·탐색·재합성·재료·열린 창작) → 도구 하나. 열린 창작·코드는 LLM 구조·식 도구(`askLocalAIPlan` — 기존 구독 CLI·Ollama 다리)로. 화면 `app/ai-router-panel.tsx`(AI 제안 칸 안 "라우터로 도구 고르기" → 유형·도구·확신 표시 → 도구 바꾸기 → 실행) | **규칙 라우터**(결정적·비LLM·네트워크 없음)가 지금 실제로 고름. 답에 언제나 "규칙 라우터 · Laya 아님". `desktop/connections-laya.cjs`: 사용자 PC의 Laya 실행기(127.0.0.1:8765 `/classify`)가 있으면 그 답을 씀 — 가짜 실행기로 계약 시험 | **실제 Laya 모델은 안 붙음**(가중치 내려받기·실행기 = 요청표). Laya 공식 사용법 카드를 이 세션에서 못 읽음(승인 응답 없음) → 다리 계약은 우리 쪽 모양, 실행기가 감싸야 함 |
| 2 MAP-Elites | `loop/map-elites.ts`: 보관소(칸마다 하나) + Iso+LineDD 변이 · 성질 = 실제 렌더(WAV와 같은 엔진)의 밝기(스펙트럼 무게중심) × 음량(RMS) · 유전자 = 음악 편집에서 사람이 고치는 모듈 값 그대로 · 후보 → 제안 → 검토 → 적용(실행 취소 한 칸) | 실제(순수 TS, 새 의존성 없음) | 칸 안 '품질'은 대표성(칸 가운데 가까움)뿐 — 취향 점수 없음(archive 28 원칙). 무음·깨짐은 버리지 않고 이유와 셈 |
| 3 DDSP | `loop/ddsp.ts`: YIN f0 · 하모닉 진폭(k·f0에서 직접 DFT) · 하모닉 사이 빈으로 잡음 대역(σ 단위, 레일리 평균으로 보정) · 하모닉 가산 + 걸러진 잡음 합성 · 다중 스케일 스펙트럼 손실 · 구조 고치기(이조·기울기·잡음 양·하모닉 하나). 화면: 트랙 소리를 뜯어 f0·하모닉·잡음 표시, 값 고쳐 WAV + 구조 JSON | 실제 — **학습 없는 DDSP 신호 구조**(신경망 인코더·디코더 없음 — 값을 예측하지 않고 잰다). 화면에 "신경망 예측 아님" | 학습된 DDSP(Magenta 가중치·음색 전이)는 안 함. 음량은 RMS(원 논문 A-가중 — 근사) |
| 4 재료 모델 | `loop/ai-materials.ts`: ACE-Step 1.5·RAVE·AudioSep·SAM 3·VGGT — 무엇을 주는지·무엇이 구조가 아닌지·라이선스·출처, 상태 모두 `not-installed`. 라우터가 '재료'를 고르면 화면에 이 목록 + "설치 전" | 목록·표시만 | 설치·내려받기·GPU = 요청표. AI-OVERLAP-OUT대로 Magenta RealTime·Qwen3-Coder는 넣지 않음 |

종량제: 새 코드는 LLM을 직접 부르지 않는다 — LLM 도구는 기존 `askLocalAI*` 단추 경로(구독 CLI는 `subscriptionOnlyEnv`로 종량제 인증 변수를 지운 환경, `CW_ALLOW_PAID_API=1`일 때만 예외 — 그대로). Laya 다리는 127.0.0.1만, 프록시·리다이렉트 없음.

## 이득 측정(같은 과제 묶음 — `node app/tools/ai-gain-bench.ts`, 11-16 이 세션 실행)

### A. 도구 고르기 — 규칙 라우터 vs 단일 LLM
| | 정확도 dev(27개) | 정확도 held(20개) | 결정 1번 시간 | LLM 호출 |
|---|---|---|---|---|
| 규칙 라우터(Laya 아님) | 96.3% | 95.0% | 0.059 ms | 0 |
| 단일 LLM(같은 47개) | **측정 못 함** | **측정 못 함** | — | 47 |
| 실제 Laya | **측정 못 함**(안 붙음) | | | 0 |
- 틀린 것: dev: "이 소리의 배음 구조를 분석해서 뜯어 줘" 정답 resynth → open · held: "generate a full song in the style of lo-fi" 정답 material → open.
- **정직**: 과제 묶음을 규칙을 쓴 같은 사람(Claude)이 썼다. held는 규칙을 다 쓴 뒤 쓴 문장이지만 같은 머리에서 나와 95%는 실제 성능의 증거가 아니다(과적합 위험). 진짜 평가는 사용자 문장 묶음으로(요청표).
- 측정 중 찾아 고친 결함 1: "블렌더 크기"의 "더 크"가 "더 크게"로 읽혀 값 고치기로 갔음(낱말 경계) — 시험(TD·Blender 잇기)이 잡음.

### B. 다양하게 탐색 — MAP-Elites vs 무작위 뽑기(같은 예산: 실제 렌더 96번, 격자 6×6=36칸)
| 예시 | 시드 | MAP-Elites 칸 | 무작위 칸 |
|---|---|---|---|
| drums-fm | 1 | 26 | 21 |
| drums-fm | 2 | 21 | 21 |
| drums-fm | 3 | 22 | 25 |
| poly-filter | 1 | 24 | 21 |
| poly-filter | 2 | 21 | 19 |
| poly-filter | 3 | 24 | 23 |
| perc-send | 1 | 13 | 12 |
| perc-send | 2 | 16 | 11 |
| perc-send | 3 | 14 | 15 |
| **평균** | | **20.1** | **18.7** |
- 결과: 음악 값 공간(트랙 14~49개 값 → 밝기×음량)에서 이득은 **작음**(평균 +8%, 9번 중 6번 앞섬 · 2번 뒤짐 · 1번 같음). 처음 기본 변이(σ 0.02/0.3)는 오히려 무작위보다 적게 덮어(drums-fm 48번: 13·9·17 vs 16·19·18) 0.2/0.5로 바꿈 — 이 측정으로 고른 값이라 다른 작품에선 다시 재야 함.
- 무작위 뽑기가 가운데로 몰리는 공간(16차원 평균 — 시험 `map-elites.test.ts`)에서는 MAP-Elites 70칸 vs 무작위 35칸(600번) — 2배. 즉 이득은 공간 모양에 달림.
- 단일 LLM으로 "다른 변형 12개"를 받아 같은 격자에 넣는 비교: **측정 못 함**(스크립트 `--llm`에 있음).

### C. 소리 뜯기 — DDSP 구조 재합성 vs 기준선(우리 엔진의 예시 트랙 12개, 다중 스케일 스펙트럼 손실 — 작을수록 원래에 가까움)
| 예시 | 트랙 | 하모닉+잡음 | 하모닉만 | 사인(f0·음량만) | 무음 |
|---|---|---|---|---|---|
| basic | 킥 | 0.834 | 0.862 | 1.175 | 1.164 |
| basic | 햇 | 0.818 | 1.236 | 1.236 | 1.236 |
| basic | FM 베이스 | 0.650 | 0.715 | 1.324 | 1.132 |
| drums-fm | 킥 | 0.787 | 0.824 | 1.132 | 1.165 |
| drums-fm | 스네어 | 0.709 | 1.380 | 1.380 | 1.380 |
| drums-fm | 햇 | 0.877 | 1.433 | 1.433 | 1.433 |
| drums-fm | FM 베이스 | 0.655 | 0.698 | 1.260 | 1.095 |
| poly-filter | 패드 | 0.676 | 1.037 | 1.395 | 1.398 |
| slice-lock | 슬라이스 | 0.833 | 1.285 | 1.401 | 1.535 |
| slice-lock | 킥 | 0.818 | 0.759 | 1.013 | 1.081 |
| perc-send | 메탈 | 1.019 | 1.080 | 1.429 | 1.683 |
| perc-send | FM 킥 | 0.488 | 0.683 | 0.922 | 1.260 |
- 하모닉+잡음이 사인 기준선보다 원래에 가까움: **12/12** · 평균 손실 0.764 vs 사인 1.258. 햇·스네어처럼 음높이 없는 소리는 하모닉=사인=무음(전부 잡음 몫). 시험 신호(톱니+잡음)에서는 0.281 · 0.399 · 1.442 · 2.021.
- 단일 LLM 대비: LLM은 소리를 직접 듣지 못하므로(이 경로엔 오디오 입력 없음) 같은 과제를 줄 수 없음 → 비교 대상 없음. 이득은 "구조 없이(사인)"에 대한 것.

### CW-706·707 판정
- 706(단일/복수 모델 실제 이득 측정): **PARTIAL** — 비LLM 쪽(라우터·탐색·재합성)은 잼, 단일 LLM 쪽은 측정 스크립트만(사용자 PC에서 `--llm`). 숨긴 것 없음: 실제 Laya 미탑재 · LLM 미측정.
- 707(이득 있을 때만 다중 모델): 지켜짐 — 라우터는 LLM을 대신하지 않고 앞에서 고르기만, 확신이 낮으면 LLM으로 넘김. LLM끼리 주고받는 고리 없음(호출 수 상한 그대로). 탐색 이득이 작다는 측정을 그대로 적음.

## ASSUMPTION(되돌리기 쉬움)
- 라우터 유형 7개·도구 표·확신 문턱 0.25(1등과 2등 점수 차이 / 합) — Laya가 붙으면 Laya 점수 0.5 아래면 LLM으로.
- Laya 다리 계약(POST /classify {text, labels} → {id, score, model})은 우리가 정함 — 실행기가 감쌈.
- MAP-Elites 성질 두 축(밝기·음량)·6×6 칸·예산 48(화면)·Iso+LineDD 0.2/0.5. 고르는 값·보이스 수는 탐색에서 뺌(구조 선택이라).
- DDSP 창 1024·홉 256·하모닉 32·잡음 대역 16(로그 간격)·16 kHz 분석.

## 남은 것
- 실제 Laya 탑재와 규칙 라우터 대비 비교 · 단일 LLM 측정(사용자 PC) · 사용자 문장 과제 묶음 · DDSP 결과를 음악 샘플러에 바로 넣기(지금은 WAV·JSON 내보내기) · Wekinator식·CLAP(AI-STRUCT-CORE 기본 기능 중 이번 순서 밖).

## Philosophy fit
넓힘: LLM 없이도 "여러 개 막 해 봐"(MAP-Elites — 점수로 거르지 않음)와 "이 소리 뜯기"(DDSP — 결과가 아니라 f0·하모닉·잡음 숫자 구조를 사람이 고침)를 할 수 있음, 열린 창작은 그대로 LLM. 줄인 것 없음: 라우터는 제안일 뿐 도구를 사람이 바꿀 수 있고, 모든 적용은 제안 → 검토 → 실행 취소. 정직: 규칙 라우터를 Laya라 부르지 않음, 학습 없는 DDSP를 신경망 DDSP라 하지 않음, 재료 모델은 "설치 전·결과만".

## 11-16 오후 — AI-MODELS-02(역할별 모델 · Laya 마무리)
- 역할별 모델 고르기 `desktop/ai-models.cjs`(사람 > 사람이 고른 기본 > 자동[로컬 Ollama 먼저] · Laya/규칙) · 화면 'AI 모델' · 모델 카드 `loop/ai-models.ts`.
- **Laya 실행기에 기대하는 모양**(실행기 `integrations/laya/server.py`가 Laya choice 질문 하나로 바꿈):
  - 요청 `POST /classify` `{"text":"더 밝게 해줘","labels":[{"id":"tune","description":"change the values of existing parameters (brighter, louder, faster, a number)"}, … 7개 — ai-router.ts LAYA_LABELS]}`
  - Laya 쪽 질문: `{"task_type":{"type":"choice","instructions":"Which kind of creative-tool task is this request?","criteria":[labels[i].description …]}}`, state = `{"request": text}` → 고른 criteria 자리 → id
  - 답 `{"id":"tune","score":0.83,"model":"laya-multilingual","scores":{"tune":0.83,"open":0.09,…}}` · `GET /health` → `{"ok":true,"model":"laya-multilingual"}`
- 라우터: Laya 확률 < 0.5(LAYA_ESCALATE_BELOW)면 열린 창작(LLM) · Laya 답에 같은 글의 규칙 답을 나란히 붙임(`alt`) · `ai-gain-bench --laya`로 규칙 vs Laya(가짜 실행기로 길만 확인 — 실제 수치는 사용자 PC).



## 11-16 오후 — 실제 Laya 설치·측정 (사용자 10:07 "라야 설치해 컴퓨터유즈로")
- 설치(메인, agent-desktop으로 사용자 PC에서): `C:\Users\User\orca\workspaces\laya-runner` — 파이썬이 없어 **winget Python 3.12(사용자 범위)** → venv → `pip install laya`(0.4.34, Convai Innovations, Apache-2.0 · PyPI) → 가중치 Hugging Face `convaiinnovations/laya`(영어 약 808MB · multilingual 약 647MB). 공식 `laya-serve`는 0.0.0.0·인증 없음이라 쓰지 않고 `integrations/laya/server.py`(127.0.0.1 전용)로 감쌈. 켜기 `start.cmd`(창 없음, pythonw) · 다시 켜기 `restart.ps1`(8765를 듣는 우리 server.py만 멈춤).
- 실측 답 모양(probe.json): `answers.task_type = {choice, probabilities{…}, confidence(보정된 결정 확신), answer_confidence(고른 답 확률)}` · `routing.model` = 한글이면 multilingual, 영어면 english. 실행기 score = answer_confidence.
- 속도(CPU): 첫 적재 약 75초(체크포인트마다) · 그 뒤 한 요청 중앙값 139 ms(최대 1.3초 — 두 체크포인트를 오갈 때).
- **규칙 vs 실제 Laya(같은 47문장, 사용자 PC에서 실제로 돌림 — `bench-result.json`)**: 규칙 95.7%(dev 96.3 · held 95.0) · **Laya 단독 66.0%**(dev 74.1 · held 55.0, 0.5 문턱을 걸면 61.7%) · 두 답이 같음 61.7%. 틀린 것 대부분 값 고치기→탐색(4), 잇기→탐색(2), 재합성↔재료(3).
  - 정직: 문장 묶음과 규칙을 같은 사람이 만들어 **규칙에 유리**함. Laya는 영점(zero-shot) 분류 — 모델 카드도 zero-shot typed decision에서 약하다고 적음.
  - **섞기(규칙이 확신하면 규칙, 규칙이 애매할 때만 Laya)**: 97.9%(dev 100 · held 95.0) — 규칙이 놓친 dev 1문장을 Laya가 맞힘. → 라우터를 이 섞기로 바꿈(LAYA-HYBRID-01, `ai-router.ts route()`), Laya 답은 늘 나란히(alt) 기록.
  - 남은 측정: 사용자 실제 문장(요청표 42) · 단일 LLM 비교(요청표 41).
- **실제 앱에서 끝까지(사용자 Windows PC, 묶인 앱 AI-07ea9cc · 따로 만든 프로필, agent-desktop으로 조작)**: 구조 보기 → AI 요청 칸 → "라우터로 도구 고르기"
  - "음 그냥 이 느낌 살려서 해봐" → 화면 글 `규칙이 애매 → Laya(laya/multilingual) 확신 낮음(0.40) → 열린 창작(LLM)` · Laya 확률 나란히.
  - "더 밝게 해줘" → `규칙 라우터 · Laya 아님 — 더/덜·올려/내려 (규칙이 확신 — Laya는 값 고치기 0.73)` · Laya 답 나란히.
  - 확인 못 함: 'AI 모델' 칸 열기(접근성 누름이 details를 열지 못함 — 화면 확인은 요청표 48) · 실제 LLM 답(요청표 41·46).
