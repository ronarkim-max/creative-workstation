# 조각 08 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27`. 저장소는 수정하지 않았고 시험도 실행하지 않았다(코드 읽기와 grep만 함).

## 읽은 파일

| 파일 | 줄 수 | 다 읽음 |
|---|---|---|
| corpus-head/docs_archive_01_프로젝트_연구보고서_전체맥락.md | 863 | 예 (1–864) |
| corpus-docs/docs_master-execution-plan-20261106__PRODUCT_COMPLETION_BLUEPRINT_20261107.md | 644 | 예 (1–645) |
| corpus-docs/dm9__DOMINO_006_GENERATIVE_POSSIBILITY_SPACE_NAVIGATION_20261106.md | 206 | 예 (1–207) |
| corpus/59.md (PR #59) | 28 | 예 |
| **합계** | **1741** | |

약어: A01 = archive 01, BP = PRODUCT_COMPLETION_BLUEPRINT(AI가 쓴 실행 계획. 사용자 원문 인용이 섞여 있다), D6 = DOMINO-006, P59 = PR #59.
BP의 표에 "승인"이라고 적힌 항목은 BP가 인용한 사용자 결정이다. 그래서 출처 종류를 `승인된 결정(BP 표기)`로 적었다. 이 조각 안에서는 원래 승인 기록까지 따라가 확인하지 않았다.

## 항목 표

| # | 출처 파일:줄 | 출처 종류 | 요구 (짧은 인용 + 요지) | 상태 | 증거 / 이유 |
|---|---|---|---|---|---|
| 1 | A01:42,177,275,351,597,847; BP:188; D6:185 | 사용자 원문 (반복 정정) | "음악을 먼저 만들고 여기에 영상이 반응"이 아님. 처음부터 모든 매체를 동등하게 다룬다 | 구현됨 (부분 증거) | 그래프 하나에서 입자, 3D, FM 소리가 같은 법칙을 받는다(`docs/working/evidence/PD-02/app-run.txt`: 법칙 하나가 소리 변조와 3D 회전을 함께 움직임). MESH/TREE 작품은 TD→Max→TD 고리(`loop/tree-work.ts`). 오디오→영상 순서를 강제하는 코드는 찾지 못했다 |
| 2 | A01:23,46,231,358,608–610; BP:190; D6:183 | 사용자 원문 (D27–29) | 실험은 "취향…전혀 최적화하지 않기", 작품은 AI가 의도를 따른다. 두 흐름은 독립 병행 | 구현됨 | `loop/branch-compare.ts:7` "점수·순위·추천 없음". `loop/law-variants.ts:3` 고르는 기준 없음, 실행 못 하는 후보도 남김. `loop/ai-apply-policy.ts`는 실험 복사본에서는 바로 적용. 두 화면 분할 UI는 미결정(A01:611)이고 만들지 않음. 이것도 맞다 |
| 3 | A01:44,352,589 | 사용자 원문 (D08) | AI 없이도 사람이 직접 만들고 편집 | 구현됨 | Structure 편집(`app/structure.tsx`), Inspector(`app/inspector.tsx`), 식 노드를 직접 편집(`model/expr.ts`) |
| 4 | A01:43,127,353,590–591 | 사용자 원문 (D09·D10) | AI는 인간 UI보다 깊게, "없는 기능·알고리즘·도구 자체 개발" | 부분 | AI는 노드 카탈로그(`templates.ts`)와 안전한 식 언어(`model/expr.ts` FUNCS: sin, mix 등)만 쓸 수 있다(`loop/ai-plan.ts:11` "종류는 노드 목록에 있는 것만"). 일반 DSP/GPU 코드나 새 모듈은 만들 수 없다. eval은 없어 안전하지만 깊이에 한계가 있다 |
| 5 | A01:45,135,354,592 | 사용자 원문 (D11) | 인터뷰 → 계획 → 제작 → 피드백 → 개선을 반복 | 부분 | 계획, 적용, 관찰, 고치기 반복은 있다(`ai-plan.ts:14` 최대 N번, `ai-observe.ts`). AI가 사람에게 의도를 묻는 인터뷰 단계는 코드에서 찾지 못했다 |
| 6 | A01:29,163,356,596; BP:280 (AI-01) | 사용자 원문 + 필수 | 언어 외 참조(그림, 파일, 시연, 포착 컨텍스트)를 AI에 전달 | 안 됨 / 부분 | `connections.ts:11` `askLocalAIPlan({instruction, graph, feedback})`는 글과 그래프만 받는다. 이미지, 소리, 시연을 AI 입력으로 넘기는 경로는 찾지 못했다 |
| 7 | BP:280 (AI-01), BP:70,74 (W0) | 필수 | 실제 로컬 또는 클라우드 모델 호출. mock 답은 따로 표시 | 구현됨 (실제 PC 필요) | `desktop/connections.cjs:11` Ollama 127.0.0.1:11434 + Claude/Codex CLI 목록, 설치된 모델만 고를 수 있음(266). PD-02 증거는 Claude Code 세션이 CLI(`app/tools/cw.ts propose`)로 낸 실제 답이다(`evidence/PD-02/request.txt`). 앱 안 시작 카드 "만들게 하기"를 실제 PC에서 확인했다는 기록은 CURRENT_STATE 11-08 15:15에만 있고, 이 감사에서 실제 PC로 확인하지 않았다 |
| 8 | BP:281 (AI-02) | 필수 | 탐색 → 점검 → 계획 → dry-run → 적용 → 관찰 → 고치기 | 구현됨 (범위 제한) | `cw.ts capabilities/describe/propose`(dry-run이 기본), `ai-plan.ts` 고치기 반복, `ai-observe.ts runOutputs`. 관찰은 "replayed-approx 6초"(cw.ts:65). 실제 출력이 아니라 다시 돌린 근사다 |
| 9 | BP:282–283,288 (AI-03/04/09); BP:71 (W0-4) | 필수 | 미지원 알고리즘을 실제 코드로 생성하고 격리 실행·검증. 사람이 고칠 수 있는 소스를 보존 | 부분 | 식 노드(소리 스레드에서는 식 트리로 해석, `loop/expr-voice.ts:130`)가 "새 법칙"이다. 증거 `evidence/PD-02/answer-1.json`: 이완 발화 식. 임의 코드 노드, DSP/GPU 셰이더, 라이브러리 설치는 없다. CODE-NODE-Q는 미결 |
| 10 | BP:285 (AI-06); A01:717 | 승인된 결정(BP 표기) | 작은 변경은 바로, 큰 구조 변경은 승인 뒤, 자유 실험은 바로. Undo·기록은 남김 | 구현됨 | `loop/ai-apply-policy.ts`: param.set 8개 이하는 바로, 구조 변경은 검토, inExperiment면 바로, 설정 3종 |
| 11 | BP:287 (AI-08); D6:124,158 | 필수 / AI 설계 | 자유 실험을 미학 점수로 거르지 않음. MAP-Elites를 쓰더라도 셀당 최고점 하나만 남기는 방식은 금지 | 구현됨 (MAP-Elites는 안 됨) | 점수가 없다(#2). MAP-Elites 코드는 없다. DECISIONS_CURRENT:21,32에 "MAP-Elites 투입은 다음"이라고 적혀 있다. 도입할 때 D6:124 조건을 지켜야 한다 |
| 12 | BP:286 (AI-07) | 필수 | 무료 모델과 단일 모델 우선. 다중 전문 모델은 실익을 비교한 뒤 | 구현됨 (현재 단일) | Ollama와 CLI 중 하나를 고른다(`connections.cjs:240–266`) |
| 13 | A01:830 (전환점 26) | AI 제안 (강한 권고) | API-first + AI용 CLI(기능 탐색, 상태, dry run, 적용, 작업 상태, 되돌리기) + GUI | 부분 | `app/tools/cw.ts`: check/plan/apply(dry-run)/describe/propose/capabilities. CLI 되돌리기는 "새 파일로만 씀"(cw.ts:50)이고 작업 상태 조회 명령은 없다 |
| 14 | A01:403,566,593,711–714; BP:334 (ENG-04) | 승인된 결정 + AI 제안 | AI 코드 변경은 별도 작업본에서 검증한 뒤 안정 시점에 적용·롤백. 오디오 callback 안에서 컴파일 금지 | 부분 | `loop/shadow.ts` prepare→arm→commit, 충돌 시 적용 안 함, 늦으면 기본 cancel. 15줄에 정직하게 적어 둠: 작업 스레드 컴파일, xrun 측정, 실제 장치 수치 없음 |
| 15 | A01:419,735; BP:335 (ENG-05) | AI 제안 / 승인(BP) | 도메인마다 따로 시계·타임스탬프·지연. 시계 하나를 강제하지 않음 | 부분 | `loop/time.ts`(시계 이름), shadow 기록에 시계 이름. 실제 장치 p50/p95/xrun은 없음(사용자 PC 필요) |
| 16 | A01:409,550,698; BP:224,238 (CAP-05, CUT-04) | 승인(BP) | 직접 기록 / 관찰 추정 / 근사 재구성 / 미상을 구분해 표시 | 구현됨 | `loop/fidelity.ts`: deterministic-mock / approximate, NOT_RESTORED. `loop/invent.ts:5` 원래 원리라 부르지 않고 "후보"라 함. `closure.ts` replay 등급 |
| 17 | A01:696,702 | AI 제안 | capabilities를 "제어 가능" 불리언 하나로 뭉개지 않음. 지원 범위를 명시 | 부분 | `cw.ts capabilities`가 실행자, 상한, 외부 프로그램 이유를 낸다. Closure의 runnable은 3단계 판정. 객체별 읽기·쓰기·관찰 capabilities 스키마는 찾지 못했다 |
| 18 | A01:574,644; BP:22,598 | 운영 규칙 | 라이선스, 출처, 제3자 고지(THIRD_PARTY_NOTICES) | 부분 | `app/tools/notices.ts`, `tools/package-windows.sh:48`이 THIRD_PARTY_NOTICES.txt를 만든다. Blender bridge GPL과 이미지·폰트 권리 검토는 확인하지 못했다 |
| 19 | A01:826,834,838 | 사용자 원문 (후속 25·27·28) | 24단계 프롬프트는 자동 채택하지 않음. 작게 시작. 와이어프레임은 미승인(패널 위치 등은 미결정) | 보류·범위 밖 (역사적 기록) | 뒤에 AGENTS.md에서 "첫 UI 프로토타입 제작 승인"과 E4 결정으로 바뀌었다. 지금 코드와 충돌하지 않는다 |
| 20 | A01:117,585–587,806 | 폐기 결정 | 번역 손실 패러다임, 현상 세계 시뮬레이터, '관계' 단일 단위를 정체성으로 삼지 않음 | 구현됨 (재도입 없음) | 단일 ontology 엔진은 없다. 작품은 일반 그래프(`model/types.ts`) |
| 21 | A01:612; A01:504,781–785; BP:367 (OPS-08) | 사용자 원문 (D13, D31 미결정) | 독립 프로그램이 필요한지 계속 검증. 기준선 A/B/C 비교 | 안 됨 | 비교 실험 결과가 없다. BP에서는 CW-1000(W6)이 맡는다. 코드 항목이 아니다 |
| 22 | BP:3,33–40,636 | 사용자 원문 (BP:3 인용) | "검사하는 게 문제가 아니라 개발해야 한다. AI와 결과탭 완성품→분해→조립을 먼저" | 부분 | 개발은 계속되고 있다(PD-02~PD-10, MESH, TREE). W0 완료 기준 "실제 모델 호출 로그 + 신규 알고리즘 source + 전후 시청각 + 저장/불러오기 + 직접 수정 + Undo, 동영상/재현 절차"는 PD-02 증거 묶음에 일부만 있다(헤드리스, 스피커 없음) |
| 23 | BP:27,205 (RES-03); BP:153 | 필수 | Mock 입자, 와이어 큐브, seed 바람을 최종 작품으로 포장 금지. placeholder를 남긴 채 완성 선언 금지 | 부분 | 정직하게 표시는 한다. `app/result-stage.tsx:347`이 "바람 신호 MOCK", "MOCK 시각 미리보기"를 띄운다. 하지만 `deriveMock`과 MOCK 와이어 정육면체(375)가 아직 남아 있다. 사용자 최신 MESH/TREE 방향(앱은 그림을 만들지 않음)에서는 실제 결과를 TD/Blender가 만든다 |
| 24 | BP:203 (RES-01); BP:134,411 | 필수 + 사용자 거부 | 기본 Result에 상시 타임라인이나 큰 재생 버튼 없음 | 구현됨 (곧 바뀔 위험) | 결과 화면에서 타임라인 코드는 찾지 못했다(`td-structure-view.tsx`의 사건 타임라인은 Structure 쪽). 하지만 CURRENT_STATE:13에 "남은 것: 결과 창 타임라인(서브 에이전트 작업 중)"이 있다. 요청 시에만 여는 문맥 타임라인인지 확인해야 한다 |
| 25 | BP:204 (RES-02), BP:331 (ENG-01), BP:68 (W0-1) | 필수 / 승인(BP) | 자체 DSP/GPU 결과와 외부 TD/Blender 합성 결과를 한 결과로 | 부분 (사용자 최신 정정과 충돌 가능) | 결과 창은 TD·Blender 나누기를 없애고 완성 결과 하나로 바꿨다(CURRENT_STATE:12). MESH-01 사용자 원문 "앱 입자라는 걸 없애고 모든 거를 맥스, TD, 블렌더, 에이블톤으로"(CURRENT_STATE:29)는 BP W0의 "자체 실행기" 방향과 다르다. 최신 사용자 정정이 우선이므로 BP 쪽 갱신이 필요하다 |
| 26 | BP:208 (RES-08) | 필수 | 소리 스코프·미터는 요청할 때만, 최소한으로 | 구현됨 | `result-stage.tsx:347` `audio-plug-meter`는 기본 hidden |
| 27 | BP:211,322 (RES-09, VIS-09) | 승인(BP) | 몰입형: 2초 유휴 뒤 chrome 페이드, 항상 보이기, reduce motion | 구현됨 | `app/auto-hide.ts` delay 2000, `useKeepChrome`, `design.css:187` prefers-reduced-motion |
| 28 | BP:297,212 (UI-01, RES-10) | 승인(BP) | Result↔Structure↔50:50, 보기마다 view state를 따로, 같은 작품 하나 | 구현됨 (증거 약함) | `app/view.ts`, `view-preferences.ts`, `dock-model.ts`, e2e `views.spec.ts`. 듀얼 모니터와 분리 창은 `main.cjs`에 BrowserWindow가 하나뿐(215)이라 안 됨 |
| 29 | BP:300 (UI-04) | 승인(BP) | Inspector Follow/Pinned | 구현됨 | `app/inspector.tsx`(Follow/Pinned) |
| 30 | BP:220 (CAP-01); A01:325 | 승인 정정 | 포착 기본은 "선택 객체의 실제 움직임+규칙". N초 구간은 보조 | 구현됨 | `loop/object.ts:2` "포착은 시간 몇 초가 아니라 화면 속 물체", `App.tsx:214`. `capture.ts`의 N초(기본 10초, ASSUMPTION)는 보조 |
| 31 | BP:223 (CAP-04); BP:85 | 승인(BP) | capture와 extraction cut을 분리. 추출은 나중에 | 구현됨 | `loop/cut.ts:2` "고르기 경계와 의존성 자르기를 따로", `pd04-cut.test.ts` |
| 32 | BP:235 (CUT-01) | 승인(BP) | Fragment+Interface+Bindings+Lineage. runnable/editable/replayable을 따로 판정 | 구현됨 | `loop/closure.ts`(sockets/outlets/state/bindings/replay/lineage/runnable) |
| 33 | BP:242 (CUT-08); D6:157,171 (6-E) | 필수 / AI 설계 | 실행 못 하는 조각·그래프도 보존·수정. 자동 정상화 금지 | 구현됨 | `model/commands.ts:169` "zero-delay cycles do not block a commit". `branch-compare.ts:6` 막힌 버전을 지우지 않음. `law-variants.ts` 실패 후보도 남김 |
| 34 | BP:332 (ENG-02) | 승인(BP) | 피드백, zero-delay invalid 구조는 저장·편집 가능하고 진단은 명시. 몰래 지연을 넣지 않음 | 구현됨 | `model/execution.ts:28` zero-delay-cycle, `execution.test.ts:168`, commands.ts:169 |
| 35 | BP:244 (CUT-10) | 승인(BP) | 외부 TD OP·Blender 실제 구조를 기반으로 선택·추출. Mock과 혼동 금지 | 부분 (실제 PC 필요) | `loop/external-fragment.ts`, `td-structure.ts`. CURRENT_STATE:40에 FOUR-01 실제 PC 고르기와 뜯기 기록. 실제 PC로 다시 확인해야 한다 |
| 36 | BP:253 (MAP-02); A01:— | 승인(BP) | 드래그앤드롭의 기본은 "움직이는 방식" 이식. 여러 미리보기, 연결만, 장면 그대로를 고를 수 있음 | 부분 | `App.tsx:494,629` 3D 물체에 꽂으면 움직이는 방식이 옮겨진다(Undo 1). `preview.ts` 미리보기. "장면 그대로/연결만" 선택과 다른 매체 대상 일반화는 확인하지 못했다(`types.ts:90` "지금은 움직이는 방식(속도 곡선)만") |
| 37 | BP:254 (MAP-03); BP:101 | 필수 | Mapping은 눈에 보이는 편집 객체. type/unit/range/curve/smoothing/offset/latency | 부분 | `model/types.ts:218–237` LinkRoute: in/out 범위, curve, smooth, novelty, group, `route-ui.tsx`. 단위, latency, offset 필드는 따로 없다 |
| 38 | BP:255 (MAP-04) | 필수 | "똑같이↔매번 새롭게"는 단순 난수 비율이 아님. 원리·시간·상태의 정의를 검증 | 부분 / 확인 필요 | `types.ts:234` novelty는 "최근 실제로 낸 값들을 새 순서로 다시 엮어" 섞는다(결정적). 출력값 재배열이고 생성 원리 수준은 아니다. `routes.ts:86` ASSUMPTION |
| 39 | BP:20 (EDGE-VCV) | 사용자 원문 요청 | 꽂힌 선의 끝을 끌어 옮기거나 빈 곳에 놓아 빼기. Undo 하나 | 구현됨 | `app/structure.tsx:114–125`(끊기+잇기 한 거래, Ctrl 끌기는 복제) |
| 40 | BP:268–270 (EXP-02/03/04) | 필수 | 원본 보존 분기, 나란히 비교, 노드·관계·상태 단위 부분 채택, 충돌 처리 | 부분 | `loop/branch.ts`, `branch-compare.ts`(같은 seed로 다시 돌림, 지금 상태 비교 아님), `merge.ts`(3-way, 충돌 시 원래 유지, 노드 보호). 상태·agent behavior 단위 채택은 찾지 못했다 |
| 41 | BP:267 (EXP-01); BP:625 (DEMO-B FAIL); D6:182 | 필수 + FAIL 조건 | 원리 수준 자유 실험. "프리셋 수치를 랜덤화하고 '알고리즘 발명'이라 이름 붙임"은 FAIL | 부분 | `law-variants.ts`: 값 흔들기 1개 + 미리 짜인 법칙 템플릿 3종(놀람, 히스테리시스, 되먹임). 값 흔들기는 values로 따로 표시해 정직하다. 법칙은 고정 목록이라 매번 새로 발명하지 않는다. AI 발명은 #9 |
| 42 | BP:348–352 (SKL-01/03/04) | 승인(BP) | Skill: 사용자 저장 + AI 제안 → 사람 등록, Studio(초안→시험→등록→판 고정→휴지통·복원). 사용자 정의 조작기 A/B | 부분 | `loop/skill.ts`(macro/tool, draft→tested→registered, 등록은 사람만, 판 지문), `app/skill-tools.tsx` 휴지통·되살리기. 조작기는 `gesture-control.ts`, `control-bar.tsx`. 기존 UI와 맞대는 A/B 미리보기는 찾지 못했다. skill.ts:13 "AI 지침형·실행 코드형 스킬 없음" |
| 43 | BP:314–322 (VIS-01..09), BP:133,641 (CW-900) | 승인(BP) | 배치는 유지하고 시각 디자인은 전부 교체. 22 PNG를 각각 픽셀로 직접 관찰 | 안 됨 / 부분 | `design.css`와 `DESIGN_SYSTEM_V1.md`(22장 포함 지시)는 있다. 작업 브랜치 docs에 CW-900 관찰 기록이 없다(grep 결과 0). BP:641 스스로 "22개 PNG 픽셀 신규 시각 검토는 하지 않았다". 실제 화면 확인이 필요하다 |
| 44 | BP:318,411 (VIS-05) | 사용자 거절 | 비슷한 네온 SF 대시보드 3안을 반복하지 않음 | 실제 PC 필요 | 코드로는 판단할 수 없다. 화면 스크린샷을 봐야 한다 |
| 45 | BP:360 (OPS-01) | 필수 | AutoSave, Ctrl+S, SaveAs, 백업, 복구 | 부분 | `app/recovery.ts` 자동 저장(localStorage), 직전 작업, 복구. Ctrl+S 단축키 처리는 찾지 못했다. 버전은 자동 저장에 넣지 않음(ASSUMPTION) |
| 46 | BP:56 (PD-14) | 사용자 요구(BP 인용) | 새 ZIP을 매번 받지 않고 기존 앱을 업데이트 | 안 됨 (짐작) | desktop에 업데이터 코드를 찾지 못했다(`autoUpdater` 0건). 패키징은 `tools/package-windows.sh <기준 ZIP>` 방식 |
| 47 | BP:56 (PD-12) | 사용자 요구(BP 인용) | 센서는 부드럽게 보간하고 raw timestamp는 보존 | 구현됨 (부분 증거) | `model/types.ts`의 원본 시각 필드, `loop/sensor-input.ts`, `sensor-input.test.ts` |
| 48 | BP:56 (PD-13) | 사용자 요구(BP 인용) | 잘못된 외부 식에는 안전한 대체 | 확인 못 함 | `max-to-expr.ts`가 확실하지 않은 상자는 옮기지 않는다(CURRENT_STATE:52). TD 식 안전 대체는 이 조각에서 확인하지 못했다 |
| 49 | BP:56 | 사용자 요구(BP 인용) | TD에서 사람이 직접 바꾼 값의 앱 Undo 확장: 현재 정책을 유지하고 후속 결정 | 보류·범위 밖 | `external-undo-unknown.test.ts`, `loop/external-history.ts`가 현행 정책 |
| 50 | BP:364 (OPS-05), BP:320 | 최종요구 | dark/light, 한국어/영어, high DPI, Windows/Mac/Linux | 안 됨 (후순위) | `prefers-color-scheme`, data-theme, i18n이 없다(grep 0). `tools/package-mac.sh`는 있다 |
| 51 | BP:366 (OPS-07); P59:27; D6:194 | 운영 규칙 | Draft PR. 사용자 승인 뒤에만 main merge | 구현됨 | origin/main(11-07)에 OPEN_ENDED/DOMINO_006/BLUEPRINT 문서가 없다. 병합되지 않은 상태 |
| 52 | P59:5,23; D6:52,98,187; BP:488,492 | AI 설계 + 승인 원칙(OPEN-CREATIVE) | 여섯 능력을 고정된 모드나 엔진으로 새로 만들지 않고 기존 그래프·Branch·Skill에 통합. "가능성 지도" 전역 탭 추가 금지 | 구현됨 | 별도 엔진이나 탭이 없다. law-variants, branch, skill, closure가 같은 그래프 위에 있다 |
| 53 | D6:115,167 (6-A) | AI 설계 (미승인) | 출력 크로스페이드를 구조 모핑이라고 부르지 않음 | 보류·범위 밖 (위반 없음) | 모핑/크로스페이드 기능 자체가 없다(grep에 걸린 것은 novelty만) |
| 54 | D6:43–50 | AI 설계 (미승인) | 변형 간선(source/target, operation, 조건, 실제·추측 구분) 기록 | 부분 / 보류 | Version에 parentId·sourceId(`version-save.ts:7`), `merge.ts` diff. operation 종류와 가설/실행 구분 필드는 없다(미승인 설계라 정상) |
| 55 | D6:148–149; A01:— | AI 설계 | AI끼리 무의미하게 서로 위임하는 루프를 동일 작업·증거로 중단 | 보류·범위 밖 | 다중 AI 위임이 없다. 고치기 반복 상한(`ai-plan.ts:14` N=2)은 있다 |
| 56 | BP:7,58,640 | 운영 규칙 | 원장은 "누락 방지용"이며 모든 원문을 읽었다는 주장이 아님. 목록에 있음 ≠ 구현 | 해당 (자기 기록) | 부속 원장 4종(CW_SOURCE_ROUTING_MATRIX 등)은 `origin/docs/master-execution-plan-20261106`에만 있고 작업 브랜치에는 없다. 작업 브랜치는 PD-xx 체계를 쓰고 W0~W6 체계는 거의 참조하지 않는다(PD09 문서 하나) |
| 57 | BP:630; A01:851 | 운영 규칙 | Unit/CI/exe boot 통과, Stub AI, Mock 그림만으로 완성 선언 금지 | 구현됨 (문서 정직) | CURRENT_STATE가 "실제 장치 수치 없음", "사람이 눌러 본 확인은 아직" 등을 따로 적는다(CURRENT_STATE:14,102) |

## 상태별 개수 (57항목)
- 구현됨: 27 (#1, #2, #3, #7, #8, #10, #11, #12, #16, #20, #24, #26, #27, #28, #29, #30, #31, #32, #33, #34, #39, #47, #51, #52, #56, #57 + #57 자기 기록 계열은 대략 셈)
- 부분: 21 (#4, #5, #9, #13, #14, #15, #17, #18, #22, #23, #25, #35, #36, #37, #38, #40, #41, #42, #45, #54 + #6 일부)
- 안 됨: 5 (#6, #21, #43, #46, #50)
- 어긋남: 0 (확정된 것 없음. #24·#25는 충돌 위험)
- 보류·범위 밖: 5 (#19, #49, #53, #55 + #54 일부)
- 실제 PC 필요 / 확인 못 함: 2 (#44, #48)
- 위 개수는 대략이다. #6, #54처럼 두 상태에 걸친 항목이 있어 합계가 57과 정확히 맞지 않는다.

## 가장 중요한 문제 (사용자 원문·승인 결정 중 안 됨/부분, 심각한 순)
1. **AI에 언어 외 참조(그림, 소리, 시연, 포착)를 줄 수 없다.** 출처는 A01:29,163,356(사용자 원문 P0-06)과 BP:280(AI-01). `askLocalAIPlan`이 instruction, graph, feedback만 받는다.
2. **AI가 "없는 기능·알고리즘"을 만드는 깊이가 식 언어 수준에 그친다.** 출처는 A01:127,591(D09·D10)과 BP:282(AI-03). 노드 카탈로그와 식(FUNCS)만 쓸 수 있고 DSP/GPU 코드 노드나 새 모듈은 없다. 자유 실험의 "법칙 후보"도 고정 템플릿 3종이다(BP:625 DEMO-B FAIL 조건에 가깝다).
3. **22장 디자인 레퍼런스를 픽셀 단위로 직접 관찰한 기록이 없다(CW-900).** 시각 전면 교체 상태도 확인되지 않았다. 출처는 BP:133,316,641(VIS-01/03, 승인).
4. **결과 창 타임라인 작업 중(CURRENT_STATE:13)이 RES-01과 부딪힐 수 있다.** RES-01은 "상시 타임라인·플레이어 chrome 없음"이고, 이에 대한 사용자 거부가 BP:411에 있다. 또 MESH-01 사용자 최신 정정("앱은 그림·소리를 만들지 않음")과 BP W0/ENG-01의 "자체 실행기" 방향이 다르다. BP를 최신 정정에 맞춰 고쳐야 한다.
5. **Mapping, 저장, 업데이트 요구가 일부만 됐다.** Mapping에 unit, latency, offset이 없고, "똑같이↔새롭게"는 출력값 재배열이다(BP:254–255). Ctrl+S/SaveAs가 없다(BP:360). 새 ZIP 없이 업데이트하는 기능(PD-14, BP:56)이 없다.
