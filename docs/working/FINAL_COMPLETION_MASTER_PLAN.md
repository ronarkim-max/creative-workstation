# FINAL-COMPLETION 마스터 플랜 — Renat Table 첫 실질 완성본

- **작성:** 2026-11-26 13:xx 총괄. 기준은 `claude/ui-r5` d7d715f3 + 조사 5갈래.
- **지시 원문:** 사용자 11-26 12:02 FINAL-COMPLETION 지시. 사본: 세션 폴더 `final-brief/FINAL_COMPLETION_DIRECTIVE.txt`.
- **정본 성격:** 이 문서는 **최종 개발 체크리스트와 완성도의 정본**이다. 항목별 상세(코드 경로·시험·증거 등급)는 조사 파일에 있다: [SURVEY_A_F](final/SURVEY_A_F.md) · [SURVEY_B_G](final/SURVEY_B_G.md) · [SURVEY_C](final/SURVEY_C.md) · [SURVEY_D_H](final/SURVEY_D_H.md) · [SURVEY_E_R4](final/SURVEY_E_R4.md). 옛 목록(TASKS·STATUS_REGISTRY R4 줄·R4_TALLY 4절·CORE_GUIDE_STATUS)은 이 문서로 합쳤다. 옛 문서는 지우지 않고 기록으로 남긴다.

**판정 규칙.** 문서에 '완료'라고 적힌 것만으로 완료라 하지 않았다. 조사 에이전트가 코드를 읽었고, 관련 시험을 다시 돌렸다(단위 1천여 개, 진짜 엔진 e2e 포함).

**증거 등급.** 다섯 단계로 구분한다: 단위 · 가짜 연결 · 실제 엔진(VM) · 실제 Windows(PC) · 실제 사용자 경험. 단, **이 판정은 조사 에이전트의 것이며 독립 판정이 아니다.** 독립 검토는 Codex(PC orchestrator)로 따로 받는다(7절).

## 1. 지금의 완성도(정직하게)

| 영역 | 실제로 되는 것 | 가장 큰 구멍 | 조사 표 판정 (완료·검증 / 검증 필요 / 부분 / 결함 / 미구현 / 사용자·실기기) |
|---|---|---|---|
| A 통합 · F 상태 | 앱 안 Blender·앱 안 Pd·시퀀서·월드 타임라인이 한 작품으로 움직인다. 저장→다시 열기·실행 취소가 바이트까지 같다. 확인: VM 진짜 종단, PC INTERPLAY 4고리. | ① 바깥 앱(TD·Max·Live)의 구조 편집·전체 상태 Undo가 없다. ② 가짜 연결까지만 검증된 기능이 많다. ③ 지연 보정·샘플 정확 예약이 기본 꺼짐이고 측정도 안 됐다. | 5 / 11 / 17 / 1 / 4 / 1 |
| B AI · G 철학 | MCP·CLI로 4앱을 짓고 고친다. Code Mode(BTX·후보·채택)가 있다. 원인 추적·개입 실험·원리 추출·결합·이식, Max→Pd 의미 이식(실 Max 대조)이 된다. | ① Code Mode가 환경변수로만 켜진다(CM-08 결정 대기). ② 구조 탐색·개입 흐름이 제품 밖(tools)에 있다. ③ 경계 넘는 원인 사슬이 TD·Max·Pd까지 가지 않는다. 작품 읽기가 표시 없이 잘린다. | 12 / 15 / 10 / 1 / 4 / 3 |
| C 음악 | 스텝·MIDI·편곡·CV 레인, 4엔진(체인·랙·Cardinal·Pd). 실시간 = WAV 비트 같음. | ① 가져온 샘플이 작품에 안 담긴다. 녹음·오디오 트랙·MIDI 음 입력이 없다. 내보내기가 UI를 멈춘다. ② 상호작용 작품을 들은 그대로 남길 수 없다. ③ Pd가 단음이고, 음 시작이 64프레임 블록에 밀린다. 귀로 들은 확인은 0건. | 1 / 15 / 10 / 6 / 9 / 3 |
| D 시각 · H UI | 내장 Blender 편집(GN·재질·G/R/S·여러 물체), RT 뷰포트, 다섯 보기, 하나로 캔버스, 명령 검색. | ① **RT 켬 장면에서 내장 Blender 그림이 TD로 안 간다(조용한 실패).** ② 직접 3D 편집 깊이가 얕다(숫자 입력·눈금·키프레임·GN 존). ③ 진짜 종단 묶음이 하루 끝 검사 밖이다. 사람 UAT는 0건. | 0 / 15 / 10 / 2 / 4 / 2 |
| E 성능 · R4 | 소리는 워크릿 안에서 돌고, 화면이 렉이어도 놓침 0. 1000노드 값 바꾸기 3.5 ms. Rust wasm은 PC에서 기본으로 켜져 있다. | ① 1000노드 끌기 2~4 s를 재현했다(기록 0.6 s). dense 한 바퀴 56 ms. ② PC 장시간 SOAK를 돌린 적이 없다. ③ R4 장부가 낡았다. | R4 139: 53 / 34 / 13 / 4 / 1 / 27 (차세대 7) |

**종합 판정(9절 완료 조건 대비):**

| 조건 | 판정 |
|---|---|
| 1 핵심 기능 | 대부분 있다. 다만 음악(샘플·녹음·내보내기)과 바깥 앱 구조 편집에 구멍이 있다. |
| 2 유기적 통합 | 앱 안 3엔진은 됨. 바깥 앱은 값 수준이다. |
| 3 AI·사람 같은 작품 | 됨. 다만 Code Mode가 꺼져 있고, AI 카드 되돌리기가 Ctrl+Z와 따로 논다. |
| 4 복잡한 작품을 처음부터 끝까지 | 시각 쪽은 됨. 음악은 샘플·내보내기에서 막힌다. |
| 5 안정성 | VM은 됨. PC 장시간은 측정이 없다. |
| 6 기존 도구 대비 이점 | 비교 측정이 없다. |
| 7 철학 | 유지된다. |
| 8 결함 정리 | 이 문서에서 시작한다. |
| 9 독립 검증 | 남았다. |

## 2. 결함 목록(합본 · 코드에서 재현되거나 코드로 확인한 것)

| ID | 결함 | 원천 | 크기 | 상태 |
|---|---|---|---|---|
| FX-01 | 묶음 거래 `recover`(다시 켠 뒤 끝나지 않은 여러 앱 묶음 되돌리기)를 부르는 곳이 없다. 앱이 꺼진 뒤 TD·Max에 반쯤 들어간 값이 알림 없이 남는다. | A·F D-1 | S | 승인: 코드로(11-26 13:3x) |
| FX-02 | 버전(갈래) 자동 저장: "계속 바뀌면 안 씀" 결함, 디스크 저장 안 됨. | A·F D-2 | M | 〃 |
| FX-03 | `app_read_work`가 150,000자에서 표시 없이 JSON을 자른다. | B·G D1 | S | 〃 |
| FX-04 | TD·Max revision 지문이 연결 안 됐다. 사람이 바깥 앱에서 고친 것을 Code Mode가 stale로 못 잡는다. | B·G D4 | M | 〃 |
| FX-05 | 가져온 WAV 샘플이 작품에 안 담긴다. 다시 열면 무음이 된다. | C D-C1 | M | 〃 (저장 형식 — 사용자 확인 권장) |
| FX-06 | WAV 내보내기가 화면 줄에서 동기로 돈다. 3분 곡에 50 s 멈춘다. 진행·취소가 없다. | C D-C2 | M | 〃 |
| FX-07 | Pd 트랙이 단음이다(화음 → 마지막 음만). `[clone]`이 실패한다. | C D-C3 | M | 〃 |
| FX-08 | Pd 음 시작이 64프레임 블록 경계로 밀린다(6000→6016). 기존 시험이 못 잡는다. | C D-C4 | M | 〃 |
| FX-09 | 재생 중 Pd 다시 짓기를 오디오 스레드에서 한다(7~61 ms). xrun은 PC에서 확인 필요. | C D-C5 | M | 〃 |
| FX-10 | 월드 박자 3/4에서 편곡 마디 번호가 어긋난다. 내보내기 마디 수가 4/4 기준이다. | C D-C6 | S | 〃 |
| FX-11 | 시퀀서 출력 '앱 = Pd'가 "결합 대기"로 나오고 0개를 보낸다. | C D-C7 | S | 〃 |
| FX-12 | 들은 것 ≠ 내보낸 것: WAV에 실시간 연결 값이 빠진다. | C D-C8 | M | 〃 |
| FX-13 | **RT 켬 장면에서 내장 Blender 그림이 TD로 안 간다(자동 렌더 없음).** | D·H H-D1 | M | 〃 (FIX-OR-FEATURE 필요 — 렌더 정책) |
| FX-14 | 진짜 종단 `blend-mat-real` 깨짐(FX-13과 같은 원인). 진짜 종단 묶음이 하루 끝 검사 밖이다. | D·H H-D2·D3 | S | 검사 운영(총괄) |
| FX-15 | e2e 흔들림: blend-view3d(마우스 이동 전 글쇠), causal-recorded·perf-model(부하), cm-route d·i119-chain·sched-worklet B. | D·H H-D4 · E-D5 · B·G D2 | S | 시험 결함(코드로 — 기준 그대로, 기다림만) |
| FX-16 | 결과 안내 글('끌어서 고르기')이 실제(시점 돌림)와 다르다. '나란히' 굵게 남음. | D·H H-D6·D7 | S | 〃 |
| FX-17 | 1000노드 구조 끌기 2.1~3.9 s(기록 0.61~0.71 s 재현 안 됨). | E-D1 | L | 재측정 먼저(부하 낮을 때) |
| FX-18 | 공통 예약 TD 실행기 왕복 표본이 안 쌓인다. 늘 '정확도 모름'. | A·F D-3 | S | 사용자 FIX-OR-FEATURE(이미 질문 거리) |
| FX-19 | 그물 TD 사건 칸 '못 봄' · Max Node for Max 사라짐 · `<a download>` 원인 미상. | A·F D-4·5·6 | ? | 원인 조사(PC) |
| FX-20 | 장부 낡음: STATUS_REGISTRY R4 줄(11-14), 요청표 상태 어긋남(76·55·82·88·AIX-2·CM-T05). | E-D7·8 · B·G D3 | S | 총괄 정리(문서) |

## 3. 완성 범위(확정안 — 사용자 승인 대기 항목은 표시)

지시 3절: 기능을 빼서 줄이지 않는다. 기존 목표와 직접 관계없는 새 확장은 6절(차세대)로 보낸다.

**완성 범위에 넣는 것(기존 목표 · 이미 승인된 방향):**
- 2절 결함 전부.
- 음악으로 곡을 끝까지 만들어 가져가는 길: 샘플 저장(FX-05), 내보내기 Worker·진행·스템(FX-06), 들은 그대로 녹음(FX-12), Pd 다음·샘플 정확(FX-07·08·09).
- 직접 3D 편집 기본기: 숫자 입력·눈금 맞춤·상자 고르기, 키프레임을 월드 레인으로, GN 존·그룹 노드.
- 큰 작품 구조 화면 성능(FX-17).
- AI 쪽: 구조 탐색·개입을 제품 길(Pd MCP·Code Mode capability, 읽기 + 후보)로 올린다. 원인 사슬을 Pd·TD 받은 값까지 넓힌다.
- 검증:
  - PC 묶음 확인(요청표 91~100 · 83·84 · SOAK 60분).
  - 진짜 종단 묶음을 하루 끝 검사에 넣는다.
  - Codex 재판정(PK-04·CW-903·CW-906/PK-19).
  - 실모델 Code Mode 재벤치 n≥3.
- **실제 작품 제작 순환(지시 5절):** 전자음악 한 곡, 고품질 3D 시각 작품, 음악↔영상 상호작용 작품, 규칙·시뮬레이션 생성 작품, 실시간 인터랙티브 작품을 만든다. 만들다 발견한 문제는 개발 과제로 바꾼다. PROGRAM-FIRST-01에 따라 기존 작품(조수정)은 고치지 않고 새 작품으로 한다.
- 기존 도구 대비 비교 측정: 연결 시간·앱 전환·오류 찾기·복원 시간(Notion 16절). 에이전트가 할 수 있는 몫만 하고, 사람 몫은 대기로 둔다.

**사용자 결정이 필요한 것(4절에 질문으로):** CM-08 Code Mode 기본값 · 샘플 저장 형식 · 녹음 범위 · 바깥 앱 구조 편집(Max 선 잇기 = 새 기능?) · 바깥 앱 자체 Undo 통합 · RT 장면 진짜 그림 정책(FX-13) · 메시 편집 모드(D-04) · AI 카드 되돌리기를 Ctrl+Z로 · 부분 채택(GPT 대기).

## 4. 사용자에게 물을 것(FIX-OR-FEATURE-01 · 권장안 하나씩)

`DECISION_REQUESTS.md` 11-26 13:xx 절에 원문으로 남긴다. 답이 오기 전에는 그 항목을 만들지 않는다. 재현·원인 정리는 해 둔다.

## 5. 개발 물결(병렬 · 핵심 파일 겹침 관리)

| 물결 | 갈래(서로 겹치지 않는 파일) | 조건 |
|---|---|---|
| W1 결함 | ① 통합·상태: FX-01·02(external-group·자동 저장 — **App.tsx·main.cjs 상한 0 → 자기 파일로**) ② AI: FX-03·04(ai-live-work · cm-route/허브) ③ 음악 엔진: FX-07·08·09(pd-kernel·music-dsp — 한 에이전트) ④ 음악 저장·내보내기: FX-05·06·10·11·12 ⑤ 시각: FX-13·14·16(blend-stage·blend-to-td) ⑥ 시험 흔들림 FX-15 | '코드로' 답 뒤 |
| W2 깊이 | 3D 직접 편집(숫자·눈금·상자·키프레임·GN 존) · 구조 화면 성능(FX-17) · 구조 탐색 제품 길 · 원인 사슬 확장 · 큰 작품 구조 파악(H-02) · 음악↔구조 이동(H-04) | W1 갈래가 끝난 뒤 같은 파일 |
| W3 작품·검증 | 작품 5종 제작(VM 진짜 엔진 → PC) · PC 묶음 확인 · SOAK 60분 · Codex 재판정 · 실모델 재벤치 · 비교 측정 | 각 물결 뒤 PC 실행본 |

## 5-1. D1~D9 승인 명세 구현 지도 (2026-12-02 17:26 승인 · 정본 [spec/D1-D9_APPROVED_20261202.html](spec/D1-D9_APPROVED_20261202.html))
ICP: 새 엔진·패널을 만들지 않고 아래 기존 체계를 늘린다. 수용 기준 ID(D1-T01 등)는 명세 그대로 시험 이름에 붙인다.
| D | 재사용할 기존 체계(코드) | 빈 곳(새로 할 것) | 차례·담당 |
|---|---|---|---|
| D1 Pd 계층 | `loop/one-graph.ts` pdObjects·pdConnects(평평한 FUDI), music.pd.patch 글, pd-bridge·후보 층 글 편집 | 손실 없는 .pd 레코드 정본(중첩 canvas·restore·좌표·주석·이스케이프·$0·배열), 하위 canvas·abstraction 정의/인스턴스·clone, 같은 변경 연산으로 글↔그래프 | 1단 · P1.5와 병렬(모델 층) |
| D2 AGP | RUE 계획 §3, PoC-0 도구(claude/rue-poc0) | 의존성 분석·후보 검증(오프라인 렌더 비교)·제안 UI, 작품/영역별 자동 허용 | 2단 · P2 뒤(P3) |
| D3 마이크 | `app/mic-device.ts`(Feature = 숫자만), P1-io 입력 길(`music-pd-io.ts`) | Live(로컬 DSP → Pd [adc~]), Capture(로컬 자산 녹음·표본 시계 정렬), 모니터링 차단·권한 비복원, 내보내기 때 미기록 입력 선택지 | 병렬 · P1-io 병합 뒤 |
| D4 사건 | `loop/mesh-chain.ts` ChainTracker/chainRows, Pd 사건 큐(`worklets/pd-ev.ts`·`loop/pd-out.ts`) | 방문 전부 표시·오류 요약·검색/최신 따라가기, typed event 포트와 Pulse/Counter/S&H/Route 등 기존 연산 재사용, correlation confirmed/inferred | 3단 |
| D5 라우터 | `desktop/cm-opt-router.cjs`·H arm 추천 글, CM-08 설정(`cm-setting.cjs`·`code-mode-setting.ts`) | Auto/Direct/Code Mode 선택, 과제 구조 판단 규칙, AI 카드에 경로·이유·비용, TaskRoute 기록, 재벤치 | 3단 |
| D6 부분 채택 | `desktop/cm-candidates.cjs`·`app/cm-candidates.ts`(전체 채택), 버전·분기 | ChangeSet 3-way(Base/Current/Candidate), 의존 제안·충돌 표시, 한 트랜잭션 채택 | 4단 · D7 위 |
| D7 공통 Undo | `model/history.ts`(origin user/ai/system · patches/inversePatches · readKeys/writeKeys), `app/undo-group.ts`·`loop/external-group.ts`(TXN-GROUP-01), `loop/external-history.ts`, `app/external-tx.ts` | 선택적 되돌리기(과거 트랜잭션의 안전한 역변경 = 새 트랜잭션, 충돌 이유), AI 카드 되돌리기를 이 기록에 잇기, prepared/committed/unknown/partial 상태 | 1단 최소 기반 → 4단 완성 |
| D8 메시 | `loop/blend-sidecar.ts`·`blend-precise.ts`, 외부 편집 들이기(EXT-EDIT-IN-01, Edit Mode는 지금 '못 옮김') | A: Edit Mode 변경 반영 → B/C 앱 뷰포트 선택·변형·기본 연산 → D 속성·GN 신호 연결 | 6단 |
| D9 Max·TD 구조 | `loop/td-structure.ts` TdOp(plug·branch), Max 구조 들이기(1초 관측), external-history | 앱에서 객체 생성·연결·삭제 → 실제 엔진 적용 → readback, echo 중복 제거, unknown/partial | 5단 |
- 진행 중 선행: RUE P1-io(검토 REVISE 고침 중) → P1.5 → P2(=D1 엔진 몫) → P3(=D2).
- 동시 서브에이전트 ≤ 2(사용자 12-02 14:16). 같은 핵심 파일(history.ts·music.ts·pd-kernel.ts)을 두 일이 동시에 고치지 않게 나눈다.

## 6. 차세대로 분리(지금 범위 밖 — 기존 목표와 직접 관계 약함 또는 결정·근거 부족)

- 바깥 앱 프로젝트 파일(.toe/.maxpat/.als) 전체 상태를 작품에 품기 · 바깥 앱 자체 Undo 통합 — 사용자 결정에 따라 범위가 바뀐다.
- OS 창 배치 관리.
- 메시 편집 모드 전체(점·변·면) — 결정에 따라.
- form3d Rust(목표 미달 — 알고리즘 개선이 먼저).
- 결과 계산 Worker 전면 이전(설계 결정 필요).
- 숙련자 5명 검증 · 판매·배포·서명(지시 8절 제외).
- 조사 파일 각 5절의 차세대 목록.
- RUE(Pd 통합) P1-msg 뒤 단계 전부(PoC-0 시간 측정·P1-io·P1.5·P2~P7) — 사용자 12-02 09:38 "나머지는 다음 단계로 분리".

## 7. 독립 검토

PC orchestrator로 Codex(gpt-6-astra)를 쓸 수 있음을 확인했다(11-26). 물결마다 diff·명세·질문만 문서 모드로 보내 PASS/FAIL을 받는다. FAIL이면 고친 뒤 다시 받는다. 결과는 이 문서 8절에 적는다.

## 8. 진행 기록

- 11-26 13:xx 조사 5갈래 완료, 이 문서 작성. Notion 하위 페이지 'FINAL-COMPLETION 마스터 플랜 (11-26)'.
- 11-26 13:3x 사용자 답: FX 묶음 모두 코드로 · FX-13 코드로 · CM-08 재벤치 뒤 결정(설정 한 줄, 기본 끔) · 샘플은 앱 관리 사본. 2절 표의 '사용자 승인 대기'는 모두 승인으로 본다(FX-18은 예전 질문 거리 그대로, FX-17은 재측정 먼저). W1 시작.
- 11-26 14:2x W1 진행:
  - w1-ai(FX-03·04·CM-08 설정)·w1-state(FX-01·02·FX-19 일부)를 합쳤다. 합친 뒤 관련 단위·데스크톱·e2e 통과.
  - **Codex 독립 검토는 둘 다 FAIL**(원문: final/REVIEW_CODEX_W1_AI.md · REVIEW_CODEX_W1_STATE.md).
    - ai: 큰 작품 읽기에서 revision·staged가 사라짐 · TD 부분 읽기 예외에도 지문이 나옴 · CM-08이 도는 부름에도 바로 먹힘 · focus 모양 거절 안 함.
    - state: not-applied를 '되돌림'으로 셈 · 빈 새 목록을 버림 · 늦은 답 거르기 없음 · 작품 전환 때 지금 상태를 안 씀.
  - 같은 에이전트에게 고치게 했다(다시 검토 예정). 그래서 이 두 갈래는 **'구현 완료·검증 필요'가 아니라 '결함 있음(고치는 중)'** 이다.
- 11-26 16:3x W1 상태:
  - **W1-ai는 Codex 5차에서 종합 PASS**(final/REVIEW_CODEX_W1_AI_5.md). 남은 것은 실 TD·Max·Windows 확인뿐이다.
  - 나머지 다섯 갈래는 Codex 지적을 고치는 중이다: state 4차 · pd 2차 · music 1차 · visual 2차 · flaky 1차. 세션이 끊겨 갈래 에이전트가 멈췄고, 새 에이전트가 남은 변경을 이어받았다. 고칠 목록은 세션 폴더 `final-brief/fix/*.md`에 있다.
  - 임시 시연판 **P58(76062bc)**을 사용자에게 전달했다(전체 묶음 · Blender 미포함). 하루 끝 전체 검사는 세션이 끊겨 단위 통과까지만 돌았고, W1을 합친 뒤 다시 돌린다.

### 2026-11-26 19:5x — Pd 통합(RUE-01 · B′) 승인
- 계획·결정·검증 기준: `PD_UNIFIED_ENGINE_PLAN_20261126.md`. 검토서: `PD_UNIFIED_ENGINE_REVIEW_CLAUDE_20261126.md`.
- 지금 병렬 착수: PoC-0 측정(브랜치 `claude/rue-poc0`), P1 메시지 형식화(`claude/rue-p1-msg`).
- 엔진 통합(P1-io·P1.5)·그래프 핵심 변경(P2·P3)은 W1 안정화 뒤에 한다. 이 계획은 위 FINAL 완성도 추정(35~45%)에 넣지 않았다.

- 11-26 20:0x W1-music 병합(ui-r5 63927b2c — fast-forward), Codex 4차 P1 없음, FX-05 5차 고침(관리 폴더 고정 읽기 readManaged)은 Codex 미검토 — 다음 검토 묶음에서 확인.
- 11-26 W1-state 병합(ui-r5에 fast-forward). 7차 고침(읽기 시도 번호 · 거절 뒤 문구 · 같은 수명 재설치)은 Codex 미검토 — 합본 검토에서 확인(같은 기준의 자동 수정 3회 초과 · ORCA-AUTONOMY-01). 기록: `final/W1_STATE_20261126.md`.
- 11-26 20:1x GIZMO-COMMIT-01 병합(ui-r5 — 3D G/R/S 확정을 마지막 이동 입력값으로 · `latest-state.ts` useLatest · 단위 blend-viewport-commit 6 · e2e blend-view3d GIZMO-COMMIT-01), Codex 미검토 — 합본 검토에서 확인. 사건 줄 표시는 새 기능(USER_ACTION_QUEUE FC-7, GPT 상의 대기).
- 11-26 20:3x W1-visual 병합(ui-r5 — fast-forward). Codex 4차 지적(overflow 안내·getRev 화면 회귀 시험)과 보기 전환 멈춤 3단계(식 그림 그림판 다시 잡기 — 프로파일로 확정)는 Codex 미검토 몫이라 합본 검토에서 확인. 남은 것: 보기 전환이 여전히 느림(부하 11~12에서 2~24 s), 7단계 React Flow 노드 사라짐은 원인 미확정. 둘 다 RT_VIEW_CONTRACT 'Codex 4차' 절에 적음.
- 11-26 21:xx W1-visual2 병합(ui-r5 — fast-forward): canOffscreen 한 번만 재기 · 7단계 원인 확정(React Flow 노드가 크기를 잃어 숨음) 후 고침 · blend-mat-real 통과. 보기 전환이 아직 느린 것(0.5~6 s, 화면 스레드는 쉼)은 미해결. Codex 미검토 — 합본 검토에서 확인.
- 11-26 20:4x W1-flaky 병합(ui-r5 — fast-forward): FX-15 3차(Codex 2차 FAIL 고침) — i119-chain 보낸 뒤 단계만·덮임 기록일 때만 다시 보냄·직접 결과·④ 겹침 시험 따로·사건 고르기 지킴이 · input-sync 마지막 자리 값으로 기다림(valueAt) · check:real JSON 깨짐→실패·잠금(종료 3)·실행 경로 시험 · registry-tally 날짜 경계·'갱신 예정'·#/## 절. 병합 때 GIZMO-COMMIT-01 시험의 옛 settledAttr를 valueAt로. 작은 것 2개(cm-route aHeld 한도·sched-worklet 단추 확인)는 안 함. Codex 3차 미검토 — 합본 검토에서 확인. check:real 전체는 총괄 하루 끝 검사.
- 11-26 21:5x W1-flaky 4차 병합(ui-r5 — fast-forward): Codex 3차 FAIL 고침 — i119 막힌 뒤 이어짐을 관찰과 따로(continuedAfterBlocked, 음성 시험) · ⑤·④ 겹침 줄 화면 조건 없이(가는 중 TD 단계 없는 순간에 보내 그 단계가 사건 첫 단계) · 덮임은 앱이 실제로 읽은 값(observe)으로 · check:real 잠금 link 원자적·빈 잠금은 살아 있음·걷기 한 번에 하나(프로세스 8개 경쟁 시험) · R4X · DEV_CHECKS G 225 정정. 확인: tsc -b · 단위 6파일 40 · e2e i119-chain·input-sync·blend-view3d 22/22(되풀이 2, 부하 8~11). Codex 4차 미검토 — 합본 검토에서.
- 11-27 00:5x W1-flaky 5차 병합(ui-r5 — fast-forward): Codex 4차 FAIL 고침 — kick 사건으로 묶은 준비 · '④ 이어 붙는 겹침' 시험 따로(장부·바깥 호출) · 덮임 읽기는 받기 이름(readsOf, 음성 시험) · 잠금 걷기 rename 뒤 확인·제자리 돌림(끼워 넣기 재현 + 죽은 .reclaim 경쟁) · 시각 일치 한계 기록 · i119-chain 도우미를 i119-chain-kit.ts로 나눔(40 KB 상한). 확인: tsc -b · 단위 6파일 43 · i119-chain 3시험 되풀이(병합 뒤 6/6). 남은 흔들림: ⑤ 지연 12번 중 1번(원인 못 봄 — 진단 메시지 넣음). Codex 5차 미검토.
- 11-27 01:5x W1-flaky 6차 병합(ui-r5 — fast-forward): check:real 잠금을 커널 잠금 flock으로(걷기 코드 뺌 · fd를 playwright에 물려줌 · playwright 직접 실행도 globalSetup으로 같은 잠금 · flock 없으면 종료 4 · 8개 경쟁·SIGKILL 시험 · 실기: 도는 중 직접 실행·두 번째 check:real 막힘) · ⑤ 지연 흔들림 원인 확정(시험 쪽: 입력이 한 바퀴만 살아 지연 표본이 건너뜀 · 같은 ms 순서 모호) — 줄 번호 순서·TD 답 직후 보내기·짧게 덮이면 기록하고 다시 보냄·실패는 다시 재지 않음. 확인: CPU 3배 15/15 · 3시험×5 15/15 · 병합 뒤 3/3 · 단위 45 · tsc -b. Codex 6차 미검토.
- 11-27 02:0x W1-flaky 7차 병합(ui-r5 — fast-forward): 남긴 작은 것 마저 — orderRace aHeld 한도·잠금 거절 처리(시험 3, 옛 도우미 재현) · sched-worklet 페이지 안 클릭 전 보임·켜짐·가려짐 확인(actionable 시험) · passed.json 일부(-- 이름)·안 돌림이 전체 real을 덮던 결함(재현) → realSubset·realNotRun에 따로 · FC-8 질문 후보(지연과 짧은 입력). 확인: tsc -b · 단위 46 · desktop 20 · e2e actionable·sched-worklet 5/5. Codex 6차(FAIL)는 이 병합 전 판 대상 — 따로.
- 12-02 W1-delay 8차 병합(ui-r5 — fast-forward): 사용자 결정 11-27 '코드로: 짧은 입력도 보장' — 지연 끼우기가 바뀐 값을 사건(값·시각)으로 적어 지연 뒤 빠짐없이 같은 순서·간격으로 보냄(loop/mesh-delay · 장부 원인도 그 값을 읽은 때로) · 시험 (가) 유지 입력 >450 ms · (나) 한 바퀴 펄스 바쁠 때/안 바쁠 때(고치기 전 실패 재현) · ⑤ cutShort 다시 보냄 뺌 · check:real 잠금(물려받은 fd 확인 · npx 대신 node로 cli · lost·release 기다림 · fd 상속·부모 죽음 시험). DEV_CHECKS §19 8차. Codex 7차 미검토.
- 12-02 W2-3d 병합(ui-r5 — fast-forward): 직접 3D 편집 기본기 VIEW3D-05 — G/R/S 숫자 입력·Ctrl 눈금 · B 상자 고르기 · I 키프레임(월드 시각 → fcurve-set, 실행 취소 한 칸) · GN 존 칸 · 안쪽 그룹 고치기. 단위·e2e(가짜)·진짜 bpy(keyframe_insert·gn_zones). 존·그룹 노드 더하기/빼기·Blender 곡선 레인 표시는 범위 밖(DECISIONS_CURRENT VIEW3D-05). Codex 미검토.
- 12-02 FIX-TF-01 키프레임 여러 물체 병합(ui-r5 — fast-forward): REVIEW_CLAUDE_VIEW3D05_1 D1 — I의 되돌리기 묻기를 16개씩 나눠 invert(사이드카 상한) · 보내기는 여전히 명령 하나(실행 취소 한 칸) · 하나라도 거절이면 아무것도 안 보냄. 가짜 사이드카에도 같은 상한(고치기 전 e2e가 진짜와 같은 'edits(1~16) 없음'으로 실패 재현). 확인: 단위 10 · e2e blend-view3d-precise 4 + 가짜 사이드카 쓰는 12파일 29 · 진짜 bpy keyframe_insert 6(물체 둘·셋 — 넣기 뒤 되돌리면 지문 같음). 남음: 키 없는 G 값이 같은 프레임 되돌리기에 덮이는 것(검토 확인 1)은 그대로.
- 12-02 FIX-TF-01 덧붙임: blend-client.ts invertOnOpened(AI-XBUILD)는 같은 결함이 **재현되지 않음** — 편집은 AI 답을 읽는 blenderSpec(loop/ai-xbuild.ts)이 16개까지만 받고(17개부터 '0~16개' 이유로 거절) 여러 blender 단계는 합치지 않고 뒤의 것이 바꿈. 그래서 invert는 늘 16개 이하(가짜 사이드카도 이제 같은 상한). 고침 없음. (나누기로 고친다면 주의: 이 길의 invert는 앞 편집이 들어간 장면에서 다음 되돌리기를 만들므로 16개씩 따로 묻기는 틀림 — partial(256)이 맞는 길.) 같은 프레임 G 값 덮임은 기록으로만 둠.
- 12-02 W2-ai 병합(ui-r5 — fast-forward): 구조 탐색·개입을 앱 안 Code Mode로 — 읽기 `pd.struct.explore`·`pd.struct.intervene` + 후보 `pd.struct.stage`(채택 = 실행 취소 한 칸 · 바로 넣는 길 없음) · 원인 사슬을 TD 되돌림 값·앱 안 Pd [r cw_td_…] → [s cw_out_…]까지(loop/pd-chain.ts). 단위·desktop(진짜 pd-serve)·e2e(가짜 다리 + 진짜 Pd wasm). 기록: AI_EXT_20261125 W2-AI 절. Codex 미검토.
- 12-02 W2-perf 병합(ui-r5 — fast-forward): FX-17 큰 작품 구조 화면 — 1000노드 끌기(자리만 바뀐 작품에 분석 다시 안 함 · 보기 막대 motion 배치 재기 막음 · 400개 넘으면 화면 밖 노드 안 그림: 끌기 한 걸음 565 ms, 20걸음 스크립트 14~17 s → 3~4 s) · 값 바꾸기(닫힌 원리 지도는 계산 안 함 · 같은 판 plan 한 번: 스크립트 −35~57%, 부하 8~12에서 865~1279 ms — 부하 낮을 때 재측정 남음) · 찾기 길 시험(BIG-GRAPH-CULL). PERF_BOTTLENECK_MAP 10·11절. 끌기 쪽은 Undo에 안 닿아 독립 검토 없이 닫음(총괄).
- 12-02 W3-demo 병합(ui-r5 — fast-forward): 사용자 결정 12-02 09:40 데모 5종(장점 하나씩·따로) — 작품 `integrations/artworks/demo-01~05`(짓기 글·작은 .blend·Pd 패치) · 순서 글 `docs/working/demos/DEMO_01~05.md`·그림 · 재현 시험 `app/e2e/demos-real.spec.ts` 5개(check:real 묶음 · 진짜 Electron+bpy+Pd wasm, 데모 03만 모델 답 가짜 CLI) VM 5/5 통과 6.0분. 찾은 결함 1(보고·우회): TD 되돌림 받기 노드 값이 결과 바퀴의 식 그림 입력에 닿지 않음(늘 0 — DEMO_05.md).
- 12-02 FIX-TF-01 데모 결함 병합(ui-r5 — fast-forward): TD 받기 노드 값이 결과 바퀴 입력(식 그림 등)에 닿지 않던 것 — tdChannelValues를 loop/td-back.ts로 옮겨 장부 externalValueFor가 함께 읽음(새 장부 없음 · normalizedRead · 2.5초 지나면 없음) · 노출 입력 슬라이더 눈금(6 → 6.045) 고침 · FM 지수 5 상한은 설계(mod 0..2) — 문서만 · DEMO-05에 받기 → 식 그림 길 · 데모 묶음 5/5(5.0분). 남김: 값 없을 때 화면 이유 줄 없음 · Pd cw_out 받기도 같은 장부에 없음.
- 12-02 RUE P1-msg 병합(ui-r5 — fast-forward · 독립 검토 8차 PASS — final/REVIEW_CLAUDE_RUE_P1MSG_8.md): 앱 → Pd 시각 붙은 형식 메시지(symbol·list·bang·anything, `pde_msg`) · Pd → 앱 `[s cw_out_*]` 사건(순번·시각·넘침 셈, 연속 값과 따로) · 수 사건 이름별 공평 분배(드문 이름 먼저) · 할당 예외 승인값 안(정상 상태 — 1B 판정 밖, USER_ACTION_QUEUE FC-9b). 기록 PD_ENGINE_RUN 8~8-8.
- 12-02 FIX-TF-01 CM-08 결함·기본값 병합(ui-r5 — fast-forward · `claude/fix-hub`): D1 앱 안 Blender 소켓이 설치한 Blender Lab MCP 1.0.3 말(`{"type":"execute"}`+\\0)에 답함 — 예전엔 답을 안 해 첫 execute_blender_code가 허브 120 s 상한 뒤 직접 길로(122 s) · D2 cm-bench LIMIT_RE에 'session limit' · CM-08 임시 기본 켬(과제별 라우터 대기 · 끔 기억은 지킴 · 줄 글 '기본 켬(임시·라우터 대기)' · 도구 0 부름엔 cm_* 안 붙임). 시험: 파이썬 Lab 말 3(고치기 전 2 실패)+진짜 bpy 1단계 · cm-bench D2 · cm-setting 3 · code-mode-setting 4 · e2e 1 · desktop ai-mcp*·cm-* 19파일 통과 · check:changed 통과. PC 다시 잴 것: M01 A·H 첫 Blender 쓰기 시간 · 켬 기본으로 실 Electron 부름.
- 12-02 ai-mcp unknown 다시 보내기 막음(ui-r5 — fast-forward · `claude/fix-hub`): 설치한 Blender MCP가 보낸 뒤 답이 없으면(unknown) execute_code를 사이드카에 다시 안 보냄(두 번 도는 것 막음) — '됐는지 모름'으로 알리고 부름 체크포인트로 되돌림 · 안 보낸 게 확실한 실패·읽기만 바로. 시험 ai-mcp.test.cjs 1(고치기 전 실패) · ai-mcp·cm-* 묶음 통과.
- 12-02 하루 끝 검사 → P59 패키지: 검사 80383b5a로 시작 → 중간에 RUE P1-msg·fix-hub(unknown 다시 안 보냄 f9f1e48f까지)가 들어와 f9f1e48f에서 바뀐 곳 다시. 타입·린트 0 · 단위 3527/3529(건너뜀 2) · 앱 밖(진짜 bpy) 데스크톱·loopback 610 · 스크립트 395 · 화면 449/477(80383b5a 전체; 실패 4 = blend-rt-time RT-VIEW-01·i119-chain·loop-quality Q-23·music-seq 시작 마디 → f9f1e48f에서 그 파일 + pd·music·code-mode-setting 14파일 49개 다시 통과 · 거기서 새로 흔들린 RT-PLAYGEO-01은 혼자 3/3). 시험 목록 5011(새 107 · 없어진 7 = 이름 바뀜) — 남은 '통과 안 함' 37은 모두 환경 건너뜀(진짜 종단은 check:real · win electron.exe · root PK-16 · Blender 실행 파일). check:real(f9f1e48f) **19/25 — 실패 6**: 혼자 다시 → DEMO-02·DEMO-05 통과(부하) · blend-embed-real은 시험 결함(FX-13 'TD로:' 글도 role=status → strict 위반)이라 고쳐 3/3(d50e0358) · **ART-TIDEWELL-01(잇기 왕복 10.2 s > 4 s) · RT-VIEW-01 RT3 real(장 건너 끌기 프레임 11.0 s > 6 s) · TIDE-ANIM-01(20분 시간 초과)은 다시 돌려도 실패 = 결함(FIX-TF-01 보고, 앞 기록에도 같은 실패)**. 그래서 check:passed:day 미통과. P59(d50e035, Blender 미포함): `/home/claude/pkg/p59/Renat-Table-P59-d50e035-Windows.zip`(169,206,037 B · sha256 5193fdfe…571546) · slim `/home/claude/pkg/s59/Renat-Table-P59-d50e035-Windows.zip`(10,837,708 B · sha256 e2c77331…148370). PC 설치는 다음 단계(위 3결함을 알고 설치할지 총괄 판단).
- 12-02 P59(d50e035) PC 설치 — **하루 끝 검사 미통과 진단판**(정식 통과판 아님): 갱신판 Renat-Table-Update-P59.exe(sha256 8e94f55d…37d35efc) 설치 · chk 확인(BUILD d50e0358 · resources/blender 그대로). 3결함 PC 실측(설치본을 connectOverCDP · 실행마다 새 프로필 · 작품은 원본 사본만 엶, 스크립트 Creative-Workstation/ipf/p59m): ① RT-VIEW-01 RT3 화면 프레임 [PC] 최대 88~284 ms(4번 · [VM] 11,004) → VM 원인. 단 [PC] 트랙 표본이 한 번 35.3 s(> 30 s) — TD가 붙은 PC에서 멈출 때마다 FX-13 TD용 EEVEE 한 장이 9~20 s 실행기를 잡음(남은 한계 · 질문 거리). ② ART-TIDEWELL-01 잇기 왕복 [PC] 4324~5006 ms(4번) → 제품 결함: 실행기 줄에서 실시간 화면 tracks·지오메트리 프레임이 잇기 앞에 섬 → SIDECAR-LANE-01 고침(8d6b8a0a) 뒤 [PC] 3368·3439·3604 ms(설치본 그 파일만 바꿔 잼 → P59 원본으로 되돌림). ③ TIDE-ANIM-01 [PC] 애니메이션 렌더 13.2~14.7 s([VM] 37.8 s) · 프레임 5장·자리 따라감·재생 따라감 통과 · 편집 → 무효 단계는 미확인(GN 칸이 탭을 연 뒤 약 2 s 잠김 · 고친 뒤 렌더 프레임이 그대로 보인 판 하나 — 측정 스크립트 흐름 문제와 아직 못 가름). 대기 측정(Blender 첫 실행·Code Mode 실제 AI·1000노드·보기 전환)은 이번에 못 함.
- 12-02 P59 진단 이어서(총괄 지시: RT3 한계 · TIDE-ANIM 편집 단계): ① RT-TD-STILL-02(c9bdba74) — TD용 한 장을 2.5 s 멈춘 뒤 · 실시간 화면이 지금 자리를 받은 뒤 · EEVEE 16표본(전 32 — TD로 가는 그 한 장만 알갱이 조금 더) → [PC] RT3 끌기 트랙 표본 최대 35.3 s → 1.54·1.53 s(두 번). 끊기 기능은 만들지 않음. ② RT-GEO-SPIN-01(d1f8f7fd) — 제품 결함: GN 값을 고치면 GeoScheduler가 null 답을 마이크로태스크로 끝없이 다시 물어 화면 스레드 멈춤([PC] 90 s+, Debugger.pause 스택으로 확인) → 250 ms 뒤 다시 → [PC] TIDE-ANIM 같은 길 전체 통과 · [VM] tide-anim-real 통과(전 20분 초과). 진짜 종단 편집 단계에 칸 풀림 기다림·60 s 한도(기준 그대로). GN 칸이 busy 동안 잠기는 것은 입력을 버리는 길이 아님으로 판단(쓰는 도중 잠김은 미확인). [PC] 값은 설치본 resources/app을 P59c(d1f8f7f — RUE P1.5 포함)로 바꿔 잼 → P59 원본으로 되돌림. [VM] RT3 화면 프레임 14.9 s는 그대로(VM 원인). 대기 측정은 못 함.
- 12-03 16~18시 V1 최종 검사(Claude, 컨테이너): 진짜 도구를 갖춤 — Pd 소스(sources.sh) · 네이티브 pd-serve(gcc, build-serve.sh) · bpy 5.3.0(격리 venv `/home/claude/bpy-venv`, CW_BPY_PYTHON). 그 덕에 예전엔 건너뛰던 진짜 Pd·bpy 시험이 돌았고 **회귀 둘을 찾음**: ① D8-A 새 IPC 채널 `blendAdoptFile`이 형식 대조표·조용한 채널 표에 빠짐 → 등록 ② FIX-PD-SERVE-SEND(사용자 '코드로') — D1 2차 N1이 엔진에서 `__send pd-canvas`를 막은 뒤 Pd 조작 어댑터(patch-control-pd·pd-app-tx·verify-db·ext-gen)가 그 길로 짓고 있어 진짜 Pd에 상자 0개(데스크톱 진짜 Pd 시험 45개 실패) → 맨 위는 평평한 글로 · 독립 검토 2차 PASS. D3 P3 메모 ①② 고침(검토 2차 PASS). 결과: 단위 3785/3789(실패 1 = pd-io-alloc 저장소 폴더 환경 · 건너뜀 3) · 데스크톱 전부 통과 · 스크립트 396(건너뜀 1).

