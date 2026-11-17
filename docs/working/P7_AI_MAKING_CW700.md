# P7 — AI 전문 제작·새 알고리즘의 첫 바탕 (CW-700~707)

작성: Claude, 2026-11-07, 브랜치 `cw/p3-p7`. **실제 AI 모델은 한 번도 부르지 않았다**(이 환경에 Ollama 없음). AI 쪽 시험은 정해 둔 가짜 답이다.

## 읽은 원문
| 출처 | 등급 |
|---|---|
| PR #48 AI_PRO_01_REPO_GAP_HANDOFF · AI_PRO_01_ARCHITECTURE_DRAFT(discover→inspect→plan→preview→apply→observe→validate→revise→record, "명령을 보낼 수 있다 ≠ 실제 수행", 단일 orchestrator baseline) | FULL_READ |
| PR #48 AI_PRO_01_EVALUATION_PROTOCOL · TOOL_CAPABILITY_MATRIX | INDEX_ONLY(CW-706 A/B/C는 실제 모델·앱 필요 — 이번엔 안 함) |
| CORE 아키텍처 §2-A(없는 능력만 작은 코드로, 격리 검증, 편집 가능한 결과) · §4 Ability | FULL_READ(P3) |
| Issue #40 AI-MOD-01 · 인터뷰 7라운드(작은 건 바로/큰 건 승인/실험 중 바로) | REUSED(P3 전문) |
| 코드: ai-groups · panels(AI 제안 경로) · session(createProposal·dryRun·apply) · tools/cw.ts · node-tools | FULL_READ(해당 부분) |

## 판정
| CW | 판정 | 한 것 | 등급 |
|---|---|---|---|
| 700 | DONE(작품 범위) | `cw capabilities`에 더할 수 있는 노드(화면 노드 도구와 **같은 목록** `templates.ts`)·포트 단위·값 범위·effect·상태 슬롯 · TD/Blender/Max는 CLI에서 **"unknown"**(설치·연결을 가정하지 않음) · 되돌리기 범위. **고친 결함**: AI "파티클" 묶음이 고정 이름(MOCK 입자)만 봐서 실제 입자 예제에서 AI 조절이 안 됐음 → 결과에 이어진 실제 시뮬레이션의 결합·잡음 | unit(CLI 실제 실행) |
| 701 | PARTIAL(11-16 — 남은 것: 실제 모델) | **11-16 갱신(이 표의 11-07 '없음'은 그 뒤 채워졌음 — 코드 대조)**: observe→repair가 화면 AI에 붙어 있음(PK-12 `panels.tsx` proposePlan → `planWithRepair` + `observerFor` 복사본 돌려 보기 → 문제를 다음 시도에) · Shadow arm 연결(PD-12 `ScheduleApply` — 검토한 AI 제안을 다음 박·마디에 준비→arm→commit, 늦으면 다음 경계) · 인터뷰 7라운드 '작은 건 바로'(`ai-apply-policy.ts` aiApplyMode — 작은 값 = 바로, 구조 = 검토, 실험 중 = 바로, 설정). **이번(11-16)**: 수용 조건의 마지막 칸 **'변경 전 계획 + 비용/권한 경계'** — `app/ai-plan-card.tsx`(그래프 변화를 명령 그대로 · 읽기/쓰기 키 · 기준 수정 vs 지금 수정과 사람 수정 보전 · 경계: 구독 CLI/로컬·종량제 막힘/사용자가 켬·네트워크·AI 도구 권한·작품 쓰기 없음) — 경계는 다리(`desktop/connections.cjs` aiBoundary)가 실제 길에서 만듦. **없음**: 실제 모델로(가짜 답 시험만) | unit + e2e(가짜 모델) |
| 702 | PARTIAL(남은 것: 실제 모델) | `ai-plan.ts`: AI 답 `{steps:[add/connect/set/disconnect/code]}` → 노드는 목록 종류만, **ID는 앱이 만듦**, 없는 노드·포트·연결·모르는 단계는 무엇이 틀렸는지 전부 대며 거절, 값 범위는 명령이 검사, 한 트랜잭션(origin ai) 제안. 로컬 AI 프롬프트(`connections.cjs` PLAN_SYSTEM_PROMPT + `describeGraph`: 종류·포트·값·식 언어·capability/unable 단계)와 화면 연결(PK-12) 있음. **없음**: 한 문장 → 새 구조를 실제 모델로(요청표 41) | unit + e2e(가짜 답) · **11-17 실제 모델**(`AI_MODEL_COMPARE_20261117.md`): 구독 CLI가 한 문장 → 새 구조 8/8, 로컬 1/8 · 실패는 실패로 멈춤 — 남은 것: 바깥 앱 권한 경로를 실제 모델로 |
| 703 | PARTIAL(첫 조각) — **CODE-NODE-Q 대기** | **식 노드**: 작품 안에 글로 쓴 계산 규칙(x·t·함수·조건). 자바스크립트 실행 없음(자체 해석기, 크기 상한). `node.code.set` 명령(틀린 식 거절, 실행 취소 한 칸, effect 자동 pure/reads-time), Inspector 편집기(틀린 곳 표시). 식 한 줄 바꾸면 실제 소리 엔진이 받는 변조 지수가 바뀜(unit) · 화면 편집 e2e. **없음**: 상태(이전 값), 오디오 샘플 단위 DSP, GLSL·JS·WASM — 새 보안 경계라 사용자 승인 필요 | unit + e2e + 화면 확인 |
| 704 | PARTIAL(남은 것: 실제 모델) | `planWithRepair`: 문제 목록을 다시 주고 최대 3번(화면, 상한 5), 같은 답·같은 문제면 멈춤(no-progress), 모델 부르기 실패는 다시 안 부름, 판정은 명령·실행 판정(AI 자기 점수 안 받음). 화면 경로에 붙음(PK-12). **이번(11-16)**: 시도·부름·시간·멈춘 이유·사람이 한 일을 **AI 실행 기록**(`loop/ai-run-log.ts`, CW-706 run manifest — 토큰·돈은 다리가 알려 주지 않아 unknown)으로 남기고 화면에서 JSON 내보내기. **없음**: 실패한 셰이더·DSP를 실제 모델이 고치기 | unit + e2e(가짜 답) · **11-17 실제 모델**: 첫 실패→고친 뒤 성공(codex 3 · claude 1 · qwen 1), 계속 실패는 상한 3에서 멈춤 — 남은 것: GPU 실제 컴파일·DSP 실행 실패를 화면에서 |
| 705 | DONE(기록) | 아래 표 — 차용한 기법, 코드 가져오기 없음, 새 의존성 없음 | 문서 |
| 706 | PARTIAL(11-16) | **실제 Laya 측정(사용자 PC)**: 규칙 95.7% · Laya 단독 66.0% · 섞기 97.9%(규칙에 유리한 묶음 — 정직 표시) → 라우터 섞기로. 비LLM 쪽 이득 측정(라우터·MAP-Elites vs 무작위·DDSP vs 기준선 — `AI_MODELS_IMPLEMENTATION_20261116.md`) · 단일 LLM 쪽은 스크립트만(`tools/ai-gain-bench.ts --llm`, 사용자 PC). TD·Max·Blender 과제 A/B/C는 여전히 실제 앱 필요 | unit + 측정 스크립트 · **11-17 LLM 모델 간 실제 표**(`AI_MODEL_COMPARE_20261117.md`): 로컬 4B·20B 실패, 구독 CLI 성공 · A≈첫 시도/C≈고친 뒤 — B 갈래·TEST 01~04는 아직 |
| 707 | PARTIAL(11-16) | 라우터는 LLM 앞에서 고르기만·확신 낮으면 LLM으로 · LLM끼리 고리 없음 · 탐색 이득이 작다는 측정을 그대로 적음. 실제 Laya·재료 모델 미탑재 | unit · **11-17**: 로컬 실패 뒤 사람이 한 번 눌러 구독 CLI로 다시 시도(`ai-retry.ts`·`ai-retry-offer.tsx` · 자동 아님 · 기록 retryOf) — 기본 바꾸기는 요청표 'N?' |

## CW-705 차용한 기법 (이번 P3~P7)
| 기법 | 어디 | 가져온 방식 | 라이선스·출처 |
|---|---|---|---|
| Vicsek 국소 정렬 모형(1995) | 입자 시뮬레이션 | 원리만, 직접 구현 · 결합/잡음/force 변형 | 논문 원리(코드 없음) |
| GStreamer clock/running-time · MF presentation clock · TD Time Slicing | 시계 이름·바꾸기 | 원리만 | 공식 문서(archive 19 인용) |
| NTP/PTP식 offset+skew 최소제곱 | ClockMap | 원리만 | 표준 원리 |
| JUCE·VST3 큐 / Max SIAI(문서 18·19) | Shadow arm·commit | 원리만 | 공식 문서 |
| DOMINO-005 블랙박스 탐색 | 역발명 후보 | 작은 격자 탐색 | 원리 |
| GitHub Actions SHA 고정(DL-061) · Node-RED subflow | 스킬 판 고정 · 역할 변수 | 원리만 | 공식 문서 |
| Pratt 연산자 우선순위 파싱(1973) · Max [expr]·TD 식 | 식 언어 | 원리만, 직접 구현 | 논문·제품 관례 |
새 패키지·복사 코드 없음 → GPL·재배포 문제 없음. "새 발명"이라고 부르지 않음.

## Philosophy fit
넓힘: 노드 목록에 없는 계산 규칙을 사람이 글로 직접 써서 실제 소리를 바꿈(직접 편집 자유), AI가 값뿐 아니라 구조(노드·연결)를 제안할 바탕. 줄인 것 없음. 안전: 식 언어는 바깥에 닿을 수 없음, 임의 코드는 승인 전 안 함, AI 답은 믿지 않는 입력으로 검사.
