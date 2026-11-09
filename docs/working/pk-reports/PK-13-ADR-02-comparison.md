# 미완성 — 여기까지 (2026-11-09 18:5x 사용자 "멈춰 — 플랜 수정"으로 총괄이 중단 지시. 새 조사 없이 그때까지 쓴 것 그대로)

# PK-13 / ADR-02(CODE-NODE-Q) 코드 노드·커널·IR 후보 비교 [GATED · 설계 전용]

상태: **설계 문서만**. 제품 코드 0줄(앞 작업자가 넣었던 `app/src/runtime/kernel-ir*.ts`·`expr-ir-v1.test.ts`는 "제품 코드 구현 금지" 지시에 따라 이 브랜치에서 뺐다 — 원문은 커밋 `6eddbcb`과 scratchpad `pk13/prototype-6eddbcb/`, 통합 브랜치 475259d 위에서 임시로 돌려 54/54 통과 확인 후 다시 뺌).
사용자 결정: CODE-NODE-Q = "비교 보고 뒤 결정"(DECISIONS_CURRENT 14:3x). 새 코드 실행은 켜지 않음.

**읽은 원문:** common.md·resume.md · AGENTS.md·CLAUDE.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY · CONTINUOUS_CREATIVE_DESIGN_CHARTER 전문 · Issue #40 본문+댓글 전부(인터뷰 22라운드 포함) · Issue #7 1절 · Issue #49·#51 본문 · PR #50 감사 7절 F-01~F-16 · PARALLEL_PLAN 전체 · BUILD_SPEC §7·§8·§14·§14.1·§17·PK-13·§26·§27·§29·§31 · DECISIONS_CURRENT 맨 위~11-08 절(14:3x·SCRIPT-CONSOLE-01 포함) · DECISION_REQUESTS 14:3x·SCRIPT-CONSOLE-Q · archive 08 161행(DL-073 절) · 앞 작업자 `requests/PK-13-kernel.md`·`PK-13.md` · 코드 `model/expr.ts`·`loop/templates.ts`·`loop/executor-contract.ts`·`loop/max-to-expr.ts`·`loop/maxpat-analyze.ts`(CodeAsset)·`loop/blend-toe-knowledge.ts`·`loop/toe-source.ts`·`loop/blend-source.ts`(pythonToExpr)·`vite.config.ts` PACKAGED_CSP·`desktop/main.cjs` webPreferences.

## 0. 한 줄 요약 (권장안)
**후보 1(지금 식 노드를 넓히고, 우리 손으로 기계어까지 만드는 길 — Max gen~ 원리)을 뼈대로 먼저 하고, 후보 3(TD·Blender·Max 코드는 원문 그대로 보관하고 그 프로그램이 돌림)의 "원문 보관" 규칙을 같은 그릇에 같이 넣고, 후보 2(자유 자바스크립트 칸)는 버리지 않고 측정 시제품 뒤 따로 묻는다.** 후보 4(Faust 같은 기존 DSP 언어 채택)는 원리만 빌린다.

## 1. 지금 있는 것(코드로 확인)
- 식 언어 `model/expr.ts`: 숫자·x·t·prev·px·dt·정한 함수 19개·사칙/비교/조건, 이름 붙인 상태 8개(gen~ History 차용), 글 2000자·노드 400개 상한, eval 없음. 소리 스레드 해석기 `worklets/cw-expr-voice.ts`(트리 해석).
- 외부 코드 읽기: `.maxpat` gen~ codebox 글 그대로 보관(`maxpat-analyze.ts` CodeAsset `lang:'genexpr'`, SOURCE_VERIFIED) · Max 상자 사슬 → 식(`max-to-expr.ts`, 못 옮기면 멈추고 이유) · Blender 드라이버 파이썬 식 부분집합 → 식(`pythonToExpr`) · TD Script DAT는 "글만 읽음, 실행 안 함"(`toe-source.ts`).
- 노드 `code?: { lang: 'expr'; source }` 한 종류만(`model/types.ts` 175행). 노드 종류는 닫힌 목록 `CATALOG`(templates.ts) — 감사 F-03의 위험.
- 보안: 배포본 CSP `script-src 'self'; connect-src 'none'`(unsafe-eval·wasm-unsafe-eval 없음), 창 `sandbox:true·contextIsolation:true·nodeIntegration:false`.
- 새 사용자 결정 **SCRIPT-CONSOLE-01(18:2x)**: 앱 안 콘솔에서 Blender·TD(Python)·Max(JS) 스크립트 실행, AI도 "자유 사용" 스위치로. → "무엇이든 쓰는 코드" 자유는 **외부 프로그램 안에서는 이미 열리는 중**. 이 비교에 큰 영향(후보 2의 급함이 줄고 후보 3이 실제 길이 됨).

## 2. 기존 프로그램 원리 조사 (CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY)
| 선례 | 원리(확인한 출처) | 빌릴 것 | 바꿀 것 / 경계 |
|---|---|---|---|
| Max gen~ / GenExpr | 패치(=그래프)가 먼저 코드를 만들고 그것을 기계어 한 덩어리로 컴파일, codebox 글과 상자 그림은 같은 그래프의 두 모습, History = 한 샘플 지연, 샘플률이 필요 없는 계산은 느린 주기로 [docs.cycling74.com/userguide/gen/_gen_overview] | "보이는 원문(식·노드) → 우리가 만든 코드 → 컴파일" 순서. 사람은 원문만 고치고 기계어는 늘 다시 만들어짐 → 직접 편집 자유와 속도 양립 | gen~ 자체를 앱에 넣지 않음(Max 의존·라이선스). 원리만 독립 구현 |
| TouchDesigner Script CHOP/TOP · GLSL TOP/POP | Script OP는 cook마다 파이썬 `cook` 실행, numpy 배열↔채널, 의존을 스스로 추적 [derivative.ca/UserGuide/Script_CHOP] · GLSL TOP은 사람이 쓴 셰이더를 GPU에서 | 외부 코드는 그 프로그램 안에서 돈다(후보 3) | 우리 앱은 TD 파이썬을 실행하지 않음 — 읽기·보관·콘솔(SCRIPT-CONSOLE-01)로만 |
| Blender Geometry Nodes 5.0 Closures·Bundles | "Closure는 노드 그룹 안에 평가할 노드를 주입", Bundle은 여러 값을 한 선으로 [developer.blender.org/docs/release_notes/5.0/geometry_nodes] | 계산을 값처럼 들고 다니며 다른 곳에 꽂기 = 우리 CUT-01 Closure와 같은 방향 | Blender 코드(GPL) 안 씀 |
| Blender 드라이버 "simple expression" | (지식 기준 — 매뉴얼 본문을 이 환경에서 못 읽음, 원문 대조 UNVERIFIED) 파이썬 식의 작은 부분집합은 파이썬 없이 빠르게 계산되고 자동 실행 꺼져도 동작 | 안전한 작은 언어 + 필요할 때만 큰 언어 — 지금 우리 식 노드 구조와 같음 | — |
| Faust | 함수형 DSP 언어 → C++/WASM 등, 컴파일러는 LGPL이지만 "생성된 코드의 라이선스는 입력 파일 라이선스만 따름" [faustdoc.grame.fr/manual/faq] | 신호 그래프 IR·`~` 되먹임·정적 검사 | 컴파일러를 넣으면 새 패키지(수 MB)·설치 승인 → 원리만 |
| Hydra | JS 함수 사슬 하나하나가 GLSL 조각, 사슬 전체를 한 프래그먼트 셰이더로 합침, `setFunction`으로 사용자 GLSL 함수 추가 [hydra.ojack.xyz/docs/docs/learning/extending-hydra/glsl] | 그림 쪽 "우리 IR → GLSL 생성" | — |
| quickjs-emscripten | WASM 안 JS 해석기, 기본으로 바깥 기능 0, 인터럽트(무한 반복 끊기)·메모리 상한 API, "감사받지 않음" 경고 [cdn.jsdelivr.net/npm/quickjs-emscripten@0.32.0/README.md] | 후보 2의 한 방식(소리 스레드 안에서도 끊을 수 있음) | 새 패키지 = 설치 승인 대상, 라이선스 미확인 |

## 3. 후보
- **후보 1 — 식 노드 확장 + 우리 컴파일러.** 식 v1 → Typed IR v2(벡터·버퍼·정해진 횟수 반복·순수 함수·시드 난수·그래프 이웃, 닫힌 연산 묶음 — 연산 목록은 열려서 늘어남). 실행: 지금 해석기 → 다음에 우리 AST에서 WASM(소리)·GLSL(그림)을 직접 생성. 사람의 글이 eval에 닿지 않음. 바뀌는 보안 줄: WASM이면 CSP `'wasm-unsafe-eval'` 한 줄(사용자 확인 대상).
- **후보 2 — 샌드박스 자유 코드 노드.** 2a 따로 떨어진 프로세스/출처의 JS(Electron utilityProcess 등, 소리 스레드 밖) · 2b QuickJS-WASM(새 패키지) · 2c 사람이 쓴 GLSL(WebGL 안, 바깥 접근 없음, 대신 GPU 멈춤 위험 — Windows TDR이 같은 GPU 쓰는 TD·Blender에도 영향 가능).
- **후보 3 — 외부 코드를 그대로 두는 IR.** `code: { lang: 'genexpr'|'td-python'|'glsl'|'bpy'|…(열린 이름), source, owner, sourceHash }`를 원문 그대로 저장·버전·비교, 실행은 주인 프로그램(SCRIPT-CONSOLE-01·PK-18 거래), 옮길 수 있는 부분만 우리 식으로(exact/approximate/none — 이미 max-to-expr·pythonToExpr 방식). 앱 단독으로는 못 돎(Max·TD 필요).
- **후보 4 — 기존 DSP 언어(Faust) 채택.** 정밀·검증된 DSP, 대신 의존성·설치·소리 외 매체에는 안 맞음.

## 4. 철학 표 비교 (◎ 넓힘 · ○ 지킴 · △ 조건부 · × 줄임)
| 항목 | 1 식+컴파일러 | 2 자유 코드 | 3 외부 원문 IR | 4 Faust |
|---|---|---|---|---|
| 창작 가능성 | ○→◎ 연산 늘릴수록. **한계: 닫힌 언어라 "무엇이든"은 아님(정직하게 말함)** | ◎ 무엇이든 | ◎ 그 프로그램이 하는 것 전부 | △ 소리 DSP만 |
| 직접 편집 자유 | ◎ 원문=작은 언어, 숫자 하나 고치면 바로, 노드로도 | ○ 원문 그대로, 대신 구조(상태·포트)는 선언에 의존 | ○ 원문 그대로, 실행 결과 관찰은 다리 의존 | ○ |
| 두 작업 흐름 | ○ 실험 후보로 저장, 점수 없음 | ○ | ○ | ○ |
| 매체 동등 | ◎ 같은 IR이 소리·그림·조절·관계 | △ 소리 실시간 못 함(2a) | △ 프로그램마다 다름 | × 소리 중심 |
| 정직한 추출 | ◎ 상태·효과·결정성을 구조로 앎 | △ 선언을 믿어야(검사로 확인 필요) | ○ 원문은 SOURCE_VERIFIED, 실행은 RUNTIME_OBSERVED | ○ |
| 원본·되돌리기 | ◎ 명령·Undo 한 칸 그대로 | ○ 앱 안이면 같음 | △ 외부 실행은 "되돌리기 안 됨"(SCRIPT-CONSOLE-01 표시) | ○ |
| 타협 | 연산 묶음을 상한으로 고정하면 타협 → 후보 2를 **버리지 않고 대기**로 둬야 함 | 안전 측정 없이 켜면 타협 | 앱 독립성(F-01) 약화 위험 | 매체 동등 타협 |

## 5. 보안·성능·되돌리기 비용
| | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| 새 보안 경계 | 없음(해석기) / 작음(WASM CSP 한 줄) | 큼(임의 코드, 같은 출처면 IndexedDB 라이브러리·fetch에 닿음 → 별도 출처·프로세스 필수) | 외부 프로그램 쪽(이미 SCRIPT-CONSOLE-01로 사용자가 연 경계) | 중(큰 의존성) |
| 무한 반복 | 언어에 없음(정적 상한) | 끊기 필요(terminate/kill, QuickJS 인터럽트) | 그 프로그램 책임 | 없음 |
| 성능(아래 측정) | 해석기: 큰 식 한 목소리가 블록 예산 30~63% → 컴파일하면 약 20배 빨라짐 | 2a 소리 불가, 2b 해석기 수준 | 그 프로그램 | 빠름 |
| 설치 | 0 | 2a 0 / 2b 새 패키지 | 0(콘솔은 별도 과제) | 새 패키지 |
| 되돌리기 비용 | 낮음: 저장 형식에 `code.lang` 더하기만(ADR-09), 해석기 경로는 남음 | 중: CSP·프로세스 구조 변경, 사용자 작품이 JS 노드에 의존하기 시작하면 빼기 어려움 | 낮음~중: 원문 보관은 더하기만, 외부 실행은 되돌릴 수 없음 | 높음: 언어에 작품이 묶임 |

**측정(이 클라우드 Node 22, 사용자 PC Chromium 소리 스레드 아님 — UNVERIFIED, 참고값):** 48kHz 128샘플 블록 p50, 예산 2.667ms, 3번씩. 스크립트 scratchpad `pk13/bench/bench.ts`(제품 코드 아님; `new Function`은 "컴파일하면 얼마나 빨라지나"의 근사용으로 시험 스크립트에서만).
| 식 | 지금 트리 해석 | 같은 AST에서 만든 JS(JIT) | 값 같음 |
|---|---|---|---|
| `sin(2·pi·220·t)` | 0.027~0.028 | 0.002~0.007 | 비트 같음 |
| `sin(t·k)` 66개 합 | 1.66~1.75 | 0.084 | 비트 같음 |
| `x·k` 99개 합 | 1.01~1.07 | 0.007(x가 상수라 JIT가 반복 밖으로 뺐을 가능성 — 과대) | 비트 같음 |
앞 작업자 측정(`requests/PK-13-kernel.md` §C)과 같은 방향: **해석기로는 목소리 4개면 예산 초과, 우리 AST에서 코드를 만들면 넉넉함** → 후보 1의 "우리 컴파일러" 단계가 소리 실시간의 열쇠.

## 6. 권장안과 근거
권장: 0절 그대로. 근거:
1. 소리 실시간(1초 4만8천 번)은 후보 2(따로 떨어진 JS)로 못 간다 — 소리 스레드 밖. 후보 1의 컴파일만 철학의 매체 동등을 지키며 소리·그림·조절을 같은 그릇으로.
2. "무엇이든 쓰는 코드" 자유는 SCRIPT-CONSOLE-01로 외부 프로그램 안에서 이미 열리는 중 → 앱 안 자유 JS를 지금 서둘러 보안 경계를 넓힐 이유가 약함. 그래도 F-01(앱 독립성)·AI-MOD-01("읽을 수 있는 코드 노드")을 위해 후보 2는 **대기**이지 기각이 아님.
3. AI-MOD-01(Issue #40): AI 출력 = 그래프 또는 읽을 수 있는 코드 노드, 미검증 실행(격리·장치 출력 차단) → 검증됨. 후보 1은 처음부터 이 두 단계를 구조로 지킴. "불투명 컴파일 모듈"·"AI는 기존 노드 조합만"은 #40에서 기각 → 후보 1의 기계어는 늘 원문에서 다시 만들어지는 캐시일 뿐(원문이 진실), 연산 목록은 열림.
4. 되돌리기 비용이 가장 낮음(더하기만).
약점(정직): 닫힌 언어라 알고리즘에 따라 못 쓰는 것이 남음 — 그때 "이 언어로는 못 씀"이라 말하고 후보 2·3으로 안내. 연산 묶음을 늘리는 일이 계속 필요.

## 7. 사용자에게 물을 질문 초안 (쉬운 말 — 총괄이 다듬어 묻기)
**ADR-02 — 작품 안에서 직접 쓴 계산(코드)을 어떻게 돌릴까요?**
지금은 "식 한 줄"만 돼요. 예: `ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)` 는 220Hz 소리를 만들어요. 안전하지만, "줄 하나를 튕기면 울리는 현(소리를 잠깐 기억했다 되돌려 넣기)"이나 "점들이 이웃끼리 평균을 내며 퍼지는 규칙" 같은 건 아직 못 써요.
- **(권장) 우리 식 언어를 넓히고, 우리가 직접 빠른 기계어로 바꿔 돌리기.** 예: 위 "튕기는 현"을 식으로 쓰면 소리·그림 어디에든 꽂을 수 있고 숫자 하나 고치면 바로 바뀌고 실행 취소 한 칸이면 원래대로. 큰 식도 지금보다 약 20배 빨라져 소리 목소리 여러 개를 동시에(클라우드 참고 측정). TD·Blender·Max에서 가져온 코드는 원문 그대로 보관하고 그 프로그램이 돌려요(스크립트 콘솔과 같은 길). 자유 자바스크립트 칸은 버리지 않고, 안전 측정 시제품을 만든 뒤 다시 여쭤요. 나중에 "빠른 기계어 허용" 보안 설정 한 줄을 바꿀 때 다시 물어요.
- **자유 자바스크립트 칸부터.** 무엇이든 쓸 수 있지만 소리 실시간에는 못 쓰고(멈추면 소리가 끊겨서 소리 스레드에 못 넣음), 앱 보안 설정을 더 크게 바꿔야 해요.
- **식 언어만 그대로.** 가장 안전하지만 못 쓰는 계산이 계속 남아요.
어느 쪽이든 그대로인 것: 검증 안 된 계산이 작품을 말없이 덮지 않음 · 소리 스레드에 인터넷·파일·끝없는 반복 금지 · 표현 종류를 목록으로 막지 않음(기계가 못 버티면 "실시간은 못 돎, 미리 그리기는 됨"이라고만).

## 8. 하지 못한 것(미완성 부분)
- 후보별 측정 시제품(WASM 생성·격리 JS·GLSL)은 만들지 않음(게이트 + 중단). 2b QuickJS·Faust는 문서만.
- Blender 드라이버 simple expression은 매뉴얼 본문을 이 환경에서 못 읽어 지식 기준(UNVERIFIED).
- FIX-OR-FEATURE-01: 앞 작업자가 찾은 지금 해석기 문제 2건(R-2 함수 호출마다 배열 할당 → 소리 스레드 GC 위험, R-3 함수 이름 hasOwn 없음 — 지금 닿는 길 없음)은 두 길로 총괄에게: **코드로**(`cw-expr-voice.ts` 한 줄, `requests/PK-13-kernel.md` R-2 diff) / **새 기능으로**(후보 1 컴파일러가 해석기를 대신). 큰 식 4목소리 예산 초과도 같은 두 길.
- Philosophy fit: 넓힌 것 = 비교·권장안이 노드 목록 밖 계산을 소리·그림 같은 그릇에서 직접 편집·Undo 가능하게 하는 방향, 외부 코드 원문 보존. 줄인 것 = 없음(자유 JS는 대기, 기각 아님). ASSUMPTION = 측정은 클라우드 Node 참고값.
- 구현 0 / 검증 = 측정 스크립트 E0~E1 참고 수준, real-app UNVERIFIED, 독립 검토 없음.
