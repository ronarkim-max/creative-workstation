# GitHub 전수 검증 (2026-11-08) — 지금까지 만든 것이 GitHub 기록과 맞나

사용자 요청 원문(2026-11-08 20:50): "지금까지 만든 모든 거를 GitHub에 있는 거를 싹 뒤져가지고 한 글자도 빠짐없이 싹 뒤져가지고 모든 걸 다 뒤져가지고 GitHub에 있는 거에 맞게 만들었나 한번 검증을 해보자."

## 어떻게 했나
- 원문 떠 오기: 이슈·PR 66개의 본문과 모든 댓글·리뷰 댓글(53만 자), 작업 브랜치 `claude/pd-00-02-first-artwork`의 문서 135개(결정 기록 원본 archive 29개 포함), 다른 브랜치에만 있는 문서 67개 — 합계 약 4.7MB.
- 20조각으로 나눠 서브 에이전트 20개가 **각자 맡은 파일을 처음부터 끝까지** 읽음(파일마다 줄 수 기록 — `audit-20261108/result*.md` 맨 위 표). 조각 목록 `audit-20261108/SLICES.md`, 지시문 `audit-20261108/AUDIT_PROMPT.md`.
- 뽑은 요구·결정·안전 규칙 **1,463행**을 코드(HEAD 1677c27, 읽기 전용)와 대조. 출처 파일:줄 + 출처 종류(사용자 원문 / 승인된 결정 / AI 제안 / 운영 규칙) + 증거(코드 위치·시험 이름).
- 상태 집계(조각 사이 중복 포함, 대략): 구현됨 572 · 부분 414 · 안 됨 116 · 보류·범위 밖 109 · 실제 PC 필요 29 · 어긋남 27.
- 같은 날 검사: typecheck·lint 통과, 단위 시험 98파일 829개 통과, 바깥 시험(desktop node + integrations python 62) 통과. e2e는 이 환경 기본 설정에 브라우저가 없어 기본 설정으로는 못 돎 → 로컬 설정으로 따로 돌림(결과는 CURRENT_STATE에).
- 한계: 조각마다 다른 에이전트라 같은 요구가 여러 조각에 겹쳐 나옴(아래는 묶은 것). "구현됨"의 일부는 grep 근거라 짐작 표시가 있음. 실제 PC 동작은 이 검증으로 판단하지 않음.

## A. 안전·규칙 위반 — 먼저 고칠 것
1. **API 종량제 금지에 빈틈** (#25·#7:75 확정 제약): 앱의 구독 CLI 호출(`desktop/connections.cjs:181` 근처)이 환경 변수를 그대로 넘김 → PC에 `ANTHROPIC_API_KEY`가 있으면 종량제로 돌 수 있음. 러너(`tools/claude-runner/lib.mjs:30`)는 막는데 앱은 안 막음. [result03, result11]
2. **Opus 최소 Medium·Low 하향 금지** (AGENTS.md 사용자 결정): #7:485는 "Medium으로 바꿈·시험함"이라 적었지만 GitHub 어디에도 없음. `origin/codex/streamed-opus`의 `pro-stream-provider.mjs:19`는 `effort:'low'`, 작업 브랜치 `pro-provider.mjs:6`은 Sonnet. 그 브랜치를 합치면 위반이 들어옴. [result03, result19, result20]
3. **MCP 짓기에 되돌리기·기록 없음** (원본 보호·Undo 원칙, MCP 개편안 9.6 "임의 코드 도구는 읽기·검사부터·복사본에서"): Blender·TD 짓기는 열린 파일에 바로 쓰고 앱 Undo·외부 기록에 안 남음. Blender MCP는 중간 오류 때 변경이 남음. (Max는 실패 때 이번에 더한 물체만 되돌림.) [result11]
4. **TD 다리 주석의 모순**: `touchdesigner_setup.py` 머리말 "/cw_probe 밖에는 절대 쓰지 않음" ↔ 사용자 OP 상수 값 바꾸기(EXT-ADOPT-Q로 허락된 값만) + 이번에 더한 `/TDMCP` Active. 주석·근거를 사실대로 고쳐야 함. [result10]
5. **라이선스**: LICENSE-BLENDER-Q는 SPDX 머리말만, GPL 전문 없음 · `integrations/tree/tree_blender.py`는 머리말 자체가 없음 · 제3자 고지가 일부 패키지 스크립트에 없음. [result06, result07, result13, result14]

## B. 결정과 반대로 만들어진 것(어긋남)
1. **BIND-01 상태 기본값** (#40:59 사용자 "가자" = 기본 "포착 시점 스냅샷"): 코드 기본은 "안 담음"(`app/src/app/object-ui.tsx:120-121`). [result10]
2. **MAP-02 기본 Mapping 범위** (#40:70 사용자 "ㄱㄱ" = "관찰 범위 → 대상 선언 범위"): 코드 기본은 0~1 → 지금 값 근처(`route-ui.tsx:31,51`), 관찰 범위는 버튼으로만. [result10]
3. **"막 해 봐" 보관 규칙** (인터뷰 원문 "고르지 않은 건 끌 때 사라지고 별표 한 것만 남음"): 별표 없음, 후보 32개까지 모두 자동 저장(`recovery.ts:62`). 지우지 않는 쪽이라 위험은 낮음. [result16, result12]
4. **같은 계산 두 번 금지** (CW-EXT-ROLE-DEDUP 승인): FOUR-01이 Max의 scale→mtof를 앱도 계산(`four-program.ts:58`) · MESH-01 그물을 멈춰도 값 원래대로 안 돌림 · 주 담당·증거 등급 표시 없음. [result11]
5. **Shadow 늦음 기본값** cancel ↔ DL-069 기본 후보 "연기" — 사용자 확인 없음. [result18]
6. **정본 문서가 최신 사용자 지시와 반대인 채 남음** (코드는 최신 지시를 따름 — 다음 작업자가 되돌릴 위험):
   - 마스터 플랜·DL-065 "앱이 직접 만든 작품, 외부 중계로 자체 엔진 대체 금지" ↔ MESH-01·BACKGROUND-BUILD-01(결과 = TD가 합친 화면, 앱은 그림·소리 안 만듦). [result01, result08, result09, result17]
   - GAP-013/RES-01 "Result 상시 타임라인 금지" ↔ "결과 창에 타임라인" — **RESULT-TIMELINE-01(평소 숨김·필요할 때 나타남)로 사용자 결정 완료**, 옛 문서 줄들은 아직 안 고침. [result01, result02, result11, result13]
   - DECISIONS_CURRENT:64,71·TASKS:87 "Laya 미승인/범위 밖" ↔ DL-073 사용자 원문 "Llm 만 쓰지 말고 제브나 라야같은 ai도"·AI-STRUCT-CORE. [result07, result09, result11]
   - 인터뷰 12라운드 "Blender 코드는 쓰지 않고 우리 코드로" ↔ 지금의 bpy·MCP 의존. [result01]

## C. 승인·요구됐는데 아직 없는 것(안 됨) — 큰 것부터
- **결과에서 고르기·뜯기·분해가 지금 주 작품(외부 프로그램 화면)에는 안 됨** — 앱이 그린 3D·입자에만 있음. 외부 화면을 눌러 원인 OP·물체로 가는 길 없음(이름표 그림 계획 = Blender 미리 그리기와 묶음). 소리를 결과에서 고르기도 없음. [result09, result15, result19]
- **결과 창 타임라인** (BACKGROUND-BUILD-01, RESULT-TIMELINE-01) — 아직 없음. [여러 조각]
- **AI**: 그림·소리·시연을 AI에 줄 수 없음 · 새 알고리즘은 식 언어 수준 · AI 진입 기능 묶음 고정 2개 · Laya/MAP-Elites/DDSP/Wekinator식/CLAP 0 · AI가 외부 4개 프로그램 작품을 짓지 못함(짓기 파일 3개 고정) · AI 만든 노드의 미검증→검증 2단계·출처 기록 없음. [result01, result08, result11, result14, result10]
- **EPL-01 외부 실물 프로젝트(.maxpat/.toe/.blend) 분석** — 코드 0. [result01]
- **직접 정밀 편집**: Curve/Offset/Smoothing·모듈레이션(DL-067 파라미터 레이어) 없음 · 모듈 안쪽 계층 편집·그룹 없음. [result03, result04, result17, result19]
- **충실도·기록**: TRAJ-01 출력별×구간별 라벨(Exact/Equivalent/Diverged/미검증) 대신 2등급 · 비결정 출력 기록·경계 궤적·앙상블 없음 · 증거 5단계 공통 표시 없음 · CUT-01 3단계 유효성 내부 조각엔 없음 · Selection Expression 없음 · Bridge 자동/고정 지연 없음. [result10, result14, result15, result03]
- **UI 결정**: #45 보기마다 화면 위치·확대 따로 기억(가장 먼저 하기로 했던 것) · DL-041/042 도구 기억 · DL-044~046 AI 편집기 미리보기·비교·삭제·휴지통 · DL-053 공연·전시 보호층 · 듀얼 모니터(창 하나) · 결과 화면 기즈모 · 포트 올리면 이어진 선 밝히기. [result04, result06, result07, result18]
- **인터뷰 요구**: Ctrl+S·다른 이름으로 저장 · 되돌리기 목록 · 꺼진 이유 알림 · 테마(어두움 고정)·한/영 · 단축키 바꾸기 · AI 말투·사용량 표시 · MIDI 컨트롤러·MIDI learn·음성 · 공연/설치(관객 화면 여러 개·비상 버튼·장면 저장·전환·전시 자동 진행·원격) · 우클릭 "AI에게 묻기" · 말로/비슷한 것 찾기. [result12, result16, result10]
- **스킬**: Skill Studio 화면, 작품별 스킬 판 고정(V-C, `pinMatches` 안 쓰임), 찾기 4경로 중 검색만, 기본 내장 스킬. [result13, result19]
- **기타**: shadow(준비→적용) 경로가 앱에 안 이어짐(시험만) · PD-05 다른 작품에 다시 잇기·담은 상태 저장 · 앱 제자리 업데이트(새 ZIP 없이) · 22장 레퍼런스로 시각 전면 교체(사용자 "PD-11 전에 멈춰"로 보류) · MOCK 그림 제거(VISUAL-01 A6, 착수 조건 판정 안 함). [result17, result19, result08, result02, result18]

## D. 코드는 있는데 실제 PC 확인이 없는 것
- 새로 지은 Max 세계수 소리를 귀로 듣기 · Live로 보내기(LIVE_WRITE_SAFE=false, LIVE-HANG) · TD에서 실행 취소·손으로 바꾼 값 덮지 않기(REAL_APP_CHECKLIST 1.5/1.6) · Blender→TD 합성 화면 · PD-06 한 바퀴를 사용자 PC·실제 AI로 · 저장 대화상자 손으로 · Loop C ZIP 풀어 실행 · 앱 버튼으로 세 MCP 짓기 · 시각 디자인 Windows 화면. [result05, result09, result13, result19, result20]

## E. 문서가 사실과 다른 곳(고쳐 적을 것)
- TASKS·STATUS_REGISTRY: WIN-BUILD-Q·LIB-STORE-Q·PORT-TOKEN-Q를 "답 대기"로(이미 승인·구현) · main 병합을 NOT STARTED로 · UCR-FORMAT-Q "승인 대기"(이미 구현) · ROADMAP T04·T06~T13 TODO(코드 있음). [result11, result12, result13, result16]
- BORROWING_LEDGER: 이미 된 Ctrl 복제·선 색을 "아직" · LICENSE-BLENDER-Q "아직 안 물음"↔"승인" 모순. [result06, result07]
- TRUST_BOUNDARY_CW207 "포트 가로채기 열린 위험"(PORT-TOKEN 구현됨) · UI003 "적용 전 문서 불변"(작은 값 바로 적용으로 바뀜) · OPEN_ISSUES·P7 "AI 작은 변경 바로 적용 없음"(있음) · CURRENT_STATE growth 문턱 0.0015(코드 0.004) · `recovery.ts:8` 주석 · REAL_APP_CHECKLIST 브랜치 옛 값 · P8 "원본 22장 필요"(GitHub 브랜치에 있음) · LIMITS 상한 이유(localStorage → 파일 저장으로 바뀜). [result05, result09, result13, result15, result18, result19]
- **다른 브랜치에만 있는 규칙·정본**: 사용자 원문 "마지막에 간단히 이해되게 설명을 추가해주고 다음 가자"(#58)는 domino-009 브랜치 AGENTS.md에만 · MASTER_EXECUTION_PLAN·CROSSWALK·인벤토리·BLUEPRINT·DOMINO_004~010이 작업 브랜치에 없어 링크가 깨짐. [result05, result06, result02]
- 결정 질문이 DECISION_REQUESTS에 없음: CODE-NODE-Q·UNDO-TD-HAND-Q·BLENDER-PIC-INTERACT·SHADOW-LATE·EFFECT-KINDS · 저장 형식 v3에 `state` 단자 추가(옛 앱 못 엶) 승인 기록 없음. [result18]
- CURRENT_STATE 331줄(기준 약 200줄), 문서 지도에 없는 새 문서 11개 이상. [result18]

## F. 사용자가 정해야 할 것
1. 정본 방향: "앱 자체 엔진이 주, 외부 연동은 보조"(DL-065·마스터 플랜)를 MESH-01/BACKGROUND-BUILD-01("모든 것을 Max·TD·Blender·Ableton으로")에 맞춰 공식으로 바꿀지.
2. Laya 등 LLM 밖 AI: DL-073 사용자 원문대로 채택 진행할지(지금 정본엔 "미승인").
3. MCP 짓기를 열린 원본 파일에 바로 할지, 복사본에서 짓고 결과만 열지(9.6 원칙).
4. Blender 코드 의존(인터뷰 12라운드 "우리 코드로" vs 지금 bpy·MCP) · LICENSE-BLENDER 배포 형태.
5. Shadow 늦음 기본값(취소 vs 연기) · 저장 형식 v3 `state` 단자 추가 소급 승인.

## 결과 파일
조각별 전체 표(출처·인용·상태·증거): `docs/working/audit-20261108/result01.md` ~ `result20.md`.
