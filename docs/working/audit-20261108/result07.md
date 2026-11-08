# 조각 07 검증 결과 (읽기 전용 감사)

코드 기준: `/home/claude/cw-dev` 브랜치 `claude/pd-00-02-first-artwork` HEAD `1677c27` (작업 트리 깨끗, 수정·실행 없음, grep/읽기만).

## 읽은 파일

| # | 파일 | 줄 수 | 읽음 |
|---|---|---|---|
| A | corpus-head/docs_archive_03_의사결정기록_연대기_채택보류폐기.md | 764 | 1~764 전부 |
| B | corpus-head/docs_working_history_CURRENT_STATE_2026-10-31_to_2026-11-04.md | 513 | 1~513 전부 |
| C | corpus-head/docs_working_BORROWING_LEDGER.md | 44 | 1~44 전부 |
| | 합계 | 1321 | |

주의: A는 2026-10-28~30 설계 단계 기록(당시 "코드 없음")이고, B는 2026-10-31~11-04 동결 기록입니다. A의 승인 결정 중 일부는 뒤의 정본(`DECISIONS_CURRENT.md`)이 갱신했을 수 있습니다. 갱신 여부는 항목마다 다 확인하지 못했고, 확인한 것만 적었습니다(예: DECISIONS_CURRENT.md:68은 archive의 "코딩 금지"류 보류를 역사적 상태로 돌림).

## 항목 표

출처 종류: 사용자원문 / 승인 / AI제안 / 운영

### A. 의사결정 기록(archive 03)

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| A1 | A:23-28, 37-42, 90-95, 123-127, 475-482 | 승인 | "독립 프로그램이 필요하다는 근거" — 기존 도구(+공식 MCP)와 비교로 독립 가치를 검증, ossia 과소평가·과장 금지 | 보류·범위 밖 | 연구/검증 과제. 코드로 판정하지 않음 |
| A2 | A:30-35, 733-734 | 승인 | "음악이 중심이고 비주얼은 보조라는 관계를 강제하지 않음" — 매체 동등성 | 부분 | 소리(Web Audio FM `app/src/app/audio-engine.ts`), 시각, TD/Blender 화면이 각각 결과에 들어감. 소리는 FM 목소리 수준이고 빛·공간 출력은 없음 |
| A3 | A:44-63, 222-232 | 승인(폐기 결정) | World/Phenomenon/Relation을 최상위 객체로 쓰지 않음, 연쇄 번역 엔진을 정체성으로 쓰지 않음 | 구현됨(지켜짐) | 모델은 노드·연결 그래프(`app/src/model/types.ts` composition). 그런 최상위 객체 없음 |
| A4 | A:65-69, 449-455 | 승인(운영) | "열린 질문", 대안을 A/B/C로 제한하지 말고 D/E/F도 제시, 추측을 구현으로 단정 금지 | 보류·범위 밖 | 대화 운영 규칙. 코드 대상 아님 |
| A5 | A:71-75 | 승인 | "인간이 직접 만들고 값을 조정할 수 있어야 함" | 구현됨 | Inspector 슬라이더·숫자(`app/inspector.tsx`), 구조 편집·노드 도구(`node-tools.tsx`, e2e `node-tools.spec.ts`), Undo(`model/history.ts`) |
| A6 | A:77-88 | 승인 | AI가 더 깊이 다루고 새 기능·도구도 만듦, 협업 루프(인터뷰→플랜→제작·테스트→수정) | 부분 | CLI `app/tools/cw.ts`(check/plan/apply/capabilities/describe/propose), AI 제안 경로. AI가 실행 중 새 엔진·모듈을 만드는 경로는 없음 |
| A7 | A:97-108 | 승인 | 초기 아이디어 보존·빠른 체험, 아이디어는 비언어적일 수 있음 | 부분 | 잡기 70초(`loop/trace.ts:29`)·라이브러리, 말로 고르기(규칙 기반, `object-ui.tsx:158`). 음성·이미지 같은 비언어 입력은 없음 |
| A8 | A:110-114 | 승인(방향, 세부 OPEN) | 참조 기반 소통(작품·자연현상을 가리켜 설명) | 보류·범위 밖 | 세부 미정. 코드 없음 |
| A9 | A:116-154 | 승인 | 통합 결과에서 바로 수정, 결과↔원본 편집 화면 왕복, 기존 도구 역할을 다 대체하지 않음 | 실제 PC 필요 | TD/Blender 실제 화면·구조·값 쓰기·꽂기 코드 있음(`external-picture.tsx`, `external-edits.ts`, `integrations/touchdesigner_setup.py`, `blender_bridge.py`). 실제 TD/Blender에서 결과 클릭→구조 수정→원본 반영을 보면 판단 가능 |
| A10 | A:136-147 | 승인 | AI의 우연에서 소재 포착 후 원리를 묻고 발전 | 부분 | 시작 카드 랜덤·일부만 다시(`loop/start.ts`, 시험 `start.test.ts:32` 300 seed), 역발명 후보(`loop/inverse.ts`). "실제 AI 아님"이라 표시됨 |
| A11 | A:163-168 | 승인 | 실험은 취향·완성도에 맞추지 않고, 작품 제작 때만 의도에 충실, 두 흐름 별도 병행 | 부분 | 원본 보호 버전·A/B 실험, 비교에 점수·순위 없음(`loop/branch-compare.ts` 주석 "점수·순위·추천 없음"), 실험 중 AI 바로 적용(`loop/ai-apply-policy.ts`). 두 흐름을 나누는 명시 작업 공간은 없음(UI는 원래 미정) |
| A12 | A:178-206, 264 | 승인(당시) | 24단계 로드맵 강제 금지, "지금은 코드 이후" 공동설계 단계, 와이어프레임은 승인 아님 | 보류·범위 밖 | 뒤의 사용자 승인으로 갱신됨(DECISIONS_CURRENT.md:68). 지금은 역사 기록 |
| A13 | A:184-188 | 승인(방향) | AI용 CLI(JSON 상태, 기능 탐색, 계획/실행/취소/Undo) + 공통 API | 부분 | `app/tools/cw.ts`가 GUI와 같은 함수로 check/plan/apply(dry run·--out)/capabilities/--json. CLI에서 Undo/취소 명령은 없음(원래 파일을 덮지 않는 방식) |
| A14 | A:214-218 | 운영 | 실제 작동을 확인했을 때만 구현 현황 갱신 | 보류·범위 밖 | 운영 규칙. B 기록은 "실제 TD 미확인"을 대체로 정직하게 적음 |
| A15 | A:271-274 | 승인 | 결과/구조 두 View를 빠르게 전환, 같은 작품 유지 | 구현됨 | `app/view.ts`, `view-preferences.ts`(Alt+1/2/3 시험 `view-preferences.test.ts:110`), e2e `views.spec.ts` |
| A16 | A:276-280 | 승인 | 가변 도킹·크기·**창 분리·재결합·듀얼 모니터**·레이아웃 저장, 화면 숨김≠실행 정지 | 부분 | 앱 안 칸 교환·크기·저장(`dock-model.ts`), 패널을 결과 위 팝업으로 분리(`free-panel.tsx`). OS 창은 하나뿐(`desktop/main.cjs:215` BrowserWindow 1개, :62 새 창 거부) → 듀얼 모니터로 창을 나눌 수 없음 |
| A17 | A:282-285 | 승인 | **패널별** Follow/Pinned 모드, 자동으로 바뀌는 창 + 고정 창 함께 | 부분 | Inspector 하나에만 Follow/Pinned(`inspector.tsx:93-101`). 여러 패널 각자 모드, 두 편집창 동시 사용은 확인 못 함 |
| A18 | A:287-289 | 승인 | 선택 대상의 가까운 관련 구조부터, 필요 시 범위 확장 | 부분 | 고른 물체의 "만드는 규칙"(upstream)·구조→결과 강조(B:428). 단계적으로 범위를 넓히는 조작은 확인 못 함 |
| A19 | A:291-293 | 승인(사용자 직접) | 클릭 불가 소리·사건: 시간/구간 조회, 구성요소 목록, AI에게 원인 후보 묻기 세 가지 모두 | 부분 | 시간 잡기·사건 타임라인(B:183), 구조 목록 있음. "AI에게 설명해 원인 후보 찾기" 경로는 못 찾음(`app/cause-probe.ts`는 수동 "잠깐 꺼 보기") |
| A20 | A:295-298 | 승인 | 모호한 결과는 원인 후보 탐색, 확인된 것/추정 구분, 픽셀=객체 1:1 가정 금지 | 부분 | `loop/inverse.ts` 후보 여러 개. TD 픽셀 클릭으로 OP를 맞히지 않음(B:231). 확인/추정 증거 수준을 일반적으로 표시하는 UI는 확인 못 함 |
| A21 | A:304-307 | AI제안(미승인) | 모호 클릭 후보 팝오버 | 보류·범위 밖 | 미승인 가설 |
| A22 | A:311-318 | 승인("c ㄱㄱ") | C안: 위치·크기·회전은 결과 View에서 핸들/기즈모, 정밀 값·연결은 패널/구조, 같은 작품 상태 | 부분 | 결과 화면 끌기→값(`loop/gesture-control.ts`, `App.tsx:171` controlDrag), 정밀 편집은 Inspector. 위치·회전·크기 기즈모/핸들은 없음(result-stage에 gizmo 없음) |
| A23 | A:321-328 | 승인("2") | 선택 시 핵심 조작기 몇 개만 결과 위에, 나머지는 확장 | 안 됨 | 대상 선택 시 결과 위에 조작기를 보이는 코드 못 찾음(짐작: 위 A22의 끌기 조작기만 있음) |
| A24 | A:331-354 | 승인(ㄱㄱ) | 대상별 기본 조작기 + **대상 유형·작업 공간별 마지막 도구 기억**, 미지원 시 기본값, AI는 조작기를 임의로 바꾸지 않음 | 안 됨 | `lastTool`/`activeTool` 같은 상태 없음(grep 0건). "AI가 몰래 화면을 바꾸지 않음"은 지켜짐(`gesture-control.ts` 주석) |
| A25 | A:357-370 | 승인(ㄱㄱ하자) | 파라미터 스키마(타입·범위·단위)로 기본 UI + 예외는 AI 전용 UI | 부분 | min/max/unit 기반 슬라이더(`model/types.ts:84-86`, 단위 `model/units.ts`). AI가 전용 UI를 만드는 경로는 없음 |
| A26 | A:372-408 | 승인("b로…비교", "a로…삭제기능도", "c") | AI 특수 UI 미리보기·기존과 비교, 복수 편집 UI 유지·전환·삭제, 작품별 제거/라이브러리 삭제·휴지통 | 안 됨 | 편집 UI 정의/바인딩 개념 없음(EditorDefinition 등 0건). 휴지통은 라이브러리·스킬에만 있음(`loop/library.ts`, `loop/skill.ts` trashed) — 편집 UI용은 아님 |
| A27 | A:411-421 | 승인("C") | 전역 AI 패널 + 객체·구조·시간 구간 선택에서 부르는 맥락형 AI 병행 | 부분 | AI 요청 칸(`app/panels.tsx`), 기능 묶음 AI(`app/ai-groups.ts`: 입자 움직임·소리 음색 2개). 객체·시간 구간 선택에서 바로 부르는 경로는 확인 못 함 |
| A28 | A:424-435 | 승인("C") | 관련 구조는 넓게 읽고 쓰기는 허용 범위만, 범위 밖은 이유·영향 설명 후 추가 승인 | 부분 | 기능 묶음 범위 검토·제안 충돌 검사, AI 잇기는 번호 목록만 보게 함(B:119). read/write/effect scope를 나누는 코드는 없음(grep 0건) |
| A29 | A:438-473 | 승인("C", "ㄱㄱ") | 위험도별 승인(저위험 자동, 중요·비가역·외부 영향은 사전 확인) + 다층 정책 + 사용자 자율성 설정 | 부분 | `loop/ai-apply-policy.ts`: 값 8개 이하 바로·구조 검토·실험 중 바로·설정 3가지(SMALL_MAX_OPS=8). 격리 준비 `loop/shadow.ts`. 외부 효과·비가역 판정 층은 없음 |
| A30 | A:494-500 | 승인("니 의견대로") | E: 공연·전시에서 AI 작업 중단과 작품 출력·실물 장치 안전 정지를 구분하는 운영 보호층 | 안 됨 | Show/Panic/공연 보호 코드 0건 |
| A31 | A:502-516 | 승인(조사만) | 비정형 조작·마이크로 컨트롤 넓게 조사, 개별 컨트롤은 미승인 | 보류·범위 밖 | 조사 원칙. (일부 차용: 곡선 편집·똑같이↔새롭게 노브) |
| A32 | A:519-531 | 승인(ㄱㄱ하자) | 실험 분기, 원본 보존, 비교, 일부만 채택, 재분기, 취향 순위로 자동 수렴 금지 | 구현됨 | 버전·버전 나무(`loop/branch.ts:42,59`), 이것만 가져오기(`branch.ts:118,137`), pull 병합(`loop/merge.ts:32,145`), 시험 `branch.test.ts`, `merge.test.ts`, 점수 없음(`branch-compare.ts`) |
| A33 | A:533-545 | 사용자원문+승인 | "복잡한 작업들은…스킬로 저장을 존나 많이", AI가 쓰기 쉬운 코드, 사전 스킬·사용자 저장·AI 제안은 시험·승인 후 등록 | 부분 | `loop/skill.ts`(user/ai origin, 등록은 사람만), `skill-tools.tsx`, CLI capabilities. 미리 깔린 기본 스킬이 "많이" 있는지는 확인 못 함 |
| A34 | A:554-568 | 승인(ㄱㄱ) | 스킬 발견 4경로(자연어·검색 팔레트·맥락 메뉴·즐겨찾기) + Skill Studio(초안→권한 확인→격리 시험→등록→판 갱신) | 부분 | 도구 목록·시험·등록·휴지통 UI(`skill-tools.tsx`). 검색 팔레트·즐겨찾기·자연어 스킬 찾기는 확인 못 함. skill.ts 주석도 "Studio 화면 없음, AI 지침형·코드형 없음" |
| A35 | A:578-583 | 승인(ㄱㄱ) | 스킬 단계적 활성화 + 작품별 판 고정, 업데이트는 검토 후 선택 | 구현됨 | `loop/skill.ts` draft→tested→registered, revision=FNV-1a, 판 고정(pin), 시험 `p6.test.ts`, `pd10-tool.test.ts` |
| A36 | A:593-596 | 승인(ㄱㄱ) | 적응형 비교: 갤러리→A/B·동기 분할·시간 구간→구조 Diff→일부 채택 | 부분 | 나란히 보기, 다시 돌려 나란히 재기(`branch-compare.ts`), 합치기 판 diff. 여러 후보 갤러리·청각 A/B 듣기는 확인 못 함 |
| A37 | A:606-609 | 승인(ㄱㄱ하자) | 부분 채택 때 필수 의존성·간접 영향·충돌 표시, 복잡하면 AI가 격리 분기에서 브리지안 | 부분 | 의존 노드 없으면 "그 노드도 함께 골라 주세요"(B:73), 3-way 충돌·노드 보호(`merge-ui.tsx:34-82`). AI 격리 브리지 제안 없음 |
| A38 | A:619-637 | 사용자원문+승인 | "아트크래프트처럼 아예 복제" = Max/TD 핵심 기능 독립 재구현(clean-room, 사유 소스·디컴파일 금지) | 부분 | 자체 Web Audio FM·CPU 입자·WebGL 3D 형태(`form-render.ts`). 위반 증거 없음(BORROWING_LEDGER §3). Max형 패칭·TD형 GPU 그래프 재구현은 아직 작음 |
| A39 | A:640-666, 673-677, 685-698, 704-707, 714-717, 738-742, 753-757 | AI제안(미승인) | ENGINE-01 C, UCR, PARAM-01, AUTO-01, PARAM-02, RT-01, TIME-01, LAT-01, PERF-01, UX-PHENOMENON-01, UX-BOUNDARY-01 연구안 | 보류·범위 밖 | 승인 전 연구. `loop/plan.ts`는 "UCR-DESIGN-01 첫 조각"이라 스스로 밝힘 |
| A40 | A:668-671 | 승인(ㄱㄱㄱ) | 안전한 단위 변환만 자동, 불명확 매핑은 비용 공개·AI 대안, 검증된 조합 재사용 | 부분 | `model/units.ts`(같은 차원 자동, 다른 차원 Mapping 필요), AI 잇기 제안. 검증된 연결 조합 재사용(프리셋)은 확인 못 함 |
| A41 | A:681-683 | 승인(ㄱㄱ) | 기준값/자동화/모듈레이션/실시간 손 조작 레이어 구별 + AI 변경 author·provenance | 부분 | 여러 신호 합(control-sum, `model/execution.test.ts:311`), 제안에 origin ai. 레이어 구분·평가값 표시 코드는 못 찾음(거의 안 됨) |
| A42 | A:691-693 | 승인(ㄱㄱ) | 빠른 값은 제한된 빠른 경로, 무거운 변경은 그림자 준비·검증 후 경계에서 교체, 충돌 검사, 실패 시 기존 유지 | 부분 | `loop/shadow.ts` prepare→arm→commit·겹침 시 conflict, 값 30ms 따라가기(`audio-engine.ts:11`). 상태 이관·크로스페이드 없음(주석에 정직하게 적힘) |
| A43 | A:701-702 | 승인(ㄱㄱ) | 작업별 적용 시점(즉시·경계·박자·cue·검토 후) + prepare→arm→activate→verify, 늦으면 원본 유지 | 부분 | `shadow.ts`: 지금/다음 경계/작품 위치/검토 뒤, 늦음 defer/cancel/asap(기본 cancel). 박자·마디·timecode 정렬은 확인 못 함 |
| A44 | A:710-712 | 승인(ㄱㄱ) | 보고된 지연 추정 + 수동 offset + 필요 시 물리 실측 | 부분 | `loop/time.ts` 시계 이름 붙이기·관측 짝이 있을 때만 변환. 수동 offset·실측 보정 코드는 없음(grep 0건) |
| A45 | A:720-723 | 승인 | 비용·지연 인식 컴파일, 의미를 바꾸는 최적화 무단 금지 | 부분 | `loop/plan.ts`가 실행자 계획까지. 최적화 컴파일 없음 |
| A46 | A:725-735 | 사용자원문 | "새로운 창작의 방식을 제시한다는 방향성", 창작법을 단일 절차로 강요 금지 | 보류·범위 밖 | 원칙. 코드로 판정하지 않음 |
| A47 | A:745-750 | 사용자원문+승인 | "자유롭게 인간이 포착한 부분을 뜯어내고 변형하고 활용…다양한 경우의 수" | 부분 | 물체 고르기·뜯기(실제 그래프 부분), 규칙/장면 붙이기(`loop/paste.ts`), 외부 조각 뜯기·꽂기, 의존성 컷(`loop/cut.ts`, `closure.ts`), 바인딩 후보(`bindings.ts`). 소리 질감·여러 매체 관계 같은 성질 단위 포착은 제한적 |
| A48 | A:760-764 | 사용자원문 | "Llm 만 쓰지 말고 제브나 라야같은 ai도 같이 적극적으로" | 안 됨 | 코드에 Laya/Jev 없음. 현행 정본은 Laya 채택·설치 미승인(DECISIONS_CURRENT.md:64,71). 원칙 승인은 이행 안 됨 |
| A49 | A:763 | 승인 | 모델 확률을 권한·안전의 최종 관문으로 쓰지 않음, DSP 콜백 안 추론 금지 | 구현됨(지켜짐) | AI 잇기 답은 엄격 검사 후 제안·검토 경로(`app/connections.ts:122`, B:119-120). 소리 콜백에 추론 없음(Web Audio 노드만) |
| A50 | A:430, 446 | 승인 | 출력 영향과 직접 수정 구별, 외부 장치·비가역 행동은 Undo 보장 주장 금지 | 부분 | UDP "보냄≠받음" 표시(`streamed-unconfirmed`, `connections.ts:16`), 외부 쓰기는 앱이 답을 받아야 기록(manual-data.ts:101). 일반적 영향/직접 수정 구분 UI는 없음 |

### B. CURRENT_STATE 기록(2026-10-31~11-04)

| 번호 | 출처 | 종류 | 요구/주장 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| B1 | B:8-12 | AI제안→승인(AUDIO-MIX-Q) | 소리 노드마다 목소리(최대 8), 1/√n 섞기 | 구현됨 | `loop/fm.ts:39` MAX_VOICES=8, `audio-engine.ts:139`, 시험 `audio-engine.test.ts:35` |
| B2 | B:9, 21 | 운영(원칙) | 결과 소리 입력에 이어진 노드만 소리 — "구조에 없는 소리를 지어내지 않음" | 구현됨 | `fm.ts:72-80` |
| B3 | B:22 | 승인(REAL-AUDIO-01) | 처음 꺼짐, 음량 최대 0.5, 리미터, 30ms 따라가기, 깊이 상한 8000Hz | 구현됨 | `audio-engine.ts:10,11,68`, `fm.ts:18`, 시험 `audio-engine.test.ts:53-55`. 실제 스피커는 사용자 확인 몫 |
| B4 | B:10 | 결정 대기→승인 | REAL-AUDIO-01, AUDIO-MIX-Q 확인 | 구현됨 | DECISIONS_CURRENT.md:65 승인 기록, `model/execution.ts:104` audio-sum |
| B5 | B:27-31 | AI제안 | TD로 보낼 것 고르기 /cw/motion·wind·particles·fm·hesitate, 범위 고정, 127.0.0.1:7401, 모르는 채널 거절 | 실제 PC 필요 | `loop/stream.ts:20-33`, `desktop/connections.cjs:23`, 시험 `connections.test.cjs:98`. 멈칫 규칙(바람 0.35·0.15초) 위치는 못 찾음. TD `/cw_probe` CHOP이 실제로 움직이는지 보면 됨 |
| B6 | B:33-41 | 승인("pull 병합"+BRANCH-01) | 3-way 비교, 충돌은 나란히·기본 원래 유지, 노드 보호, 실행 취소 1번 | 구현됨 | `merge.ts:32,145`, `merge-ui.tsx:34-82`, `merge.test.ts` |
| B7 | B:43-53 | AI제안 | 장면/규칙 붙이기: 결과 노드 빼고, 새 ID, 엄격 검사, 실행 취소 1번 | 구현됨 | `loop/paste.ts`, 시험 `paste.test.ts` |
| B8 | B:55-61 | 승인(MODEL-20261031-001) | 입자·소리에 꽂기, motion 입력만 multi·control-sum | 구현됨 | `execution.test.ts:311-316`, 결합 정책. 문서가 "실제 소리 출력 없음"이라 했던 부분은 뒤에 B1~B3으로 해소 |
| B9 | B:63-68, 84-90 | 승인(BRANCH-01 "버전 나무, 평소 숨김") | 버전 나무 + TD/Blender 복사본, 모르는 부모는 지어내지 않음 | 구현됨 | `branch.ts:42,59`, `app/version-tree.tsx:93-111`. 외부 복사본은 실제 PC 미확인 |
| B10 | B:70-82 | 승인(BRANCH-01) | 결과에서 "이것만 가져오기" 값·노드·연결, 충돌 시 덮어쓰기 확인 | 구현됨 | `branch.ts:118,137`, `App.tsx:485` |
| B11 | B:92-97 | AI제안(ASSUMPTION) | 잇기 "똑같이↔새롭게" 노브(novelty 0~1, 결정적) | 구현됨 | `model/types.ts:235`, `commands.ts:56` |
| B12 | B:99-104 | 승인(MAP) | 결합 보기 TD ⇄ Blender, 선 위 Mapping 그림 | 구현됨 | `td-structure-view.tsx:528` |
| B13 | B:106-109 | 승인(MAP) | 여러 Blender 값 묶기, 같은 묶음 = 같은 TD 채널 | 구현됨 | `types.ts:237`, `model/links.ts:85,126-130` |
| B14 | B:111-116 | 승인(MAP-01/02) | 곡선·부드럽게·관찰 범위, 범위 밖 자르지 않음 | 구현됨 | `types.ts:231-233`, `commands.ts:56` |
| B15 | B:118-121, 420 | AI제안 | 로컬 AI 잇기 제안: 번호만 보여 줌, 엄격 검사, 기존 검토 경로 | 실제 PC 필요 | `app/panels.tsx:131-134`, desktop `askLocalAIRoutes`(main.cjs:81). 실제 qwen3:4b로 범위를 잘 고르는지 실제 PC에서 확인 필요 |
| B16 | B:123-128 | AI제안(C4) | Project.links 작품 안(최대 8, Op 5종), 이 컴퓨터 기억 저장소 제거 | 구현됨 | `loop/routes.ts:9`, 시험 `model/links.test.ts:22-40`, 옛 localStorage 키 사용 0건 |
| B17 | B:130-135 | 승인(COMBINE-01) | TD 값 → Blender 중계(watch/CWV1, ≤8, 초당 30) | 실제 PC 필요 | `touchdesigner_setup.py:353`, `connections.cjs:800`, 시험 `connections.test.cjs:448` |
| B18 | B:137-142 | 사용자원문(정정 14:03) | "겹쳐 띄우기가 아니라 실제로 이어진 결합 작업물" — Blender 화면을 TD 안 from_blender→combine | 실제 PC 필요 | `connections.cjs:690` CWB1, 시험 `connections.test.cjs:414`, `App.tsx:206-207`. TD 화면에서 from_blender에 Blender 그림이 실제로 들어오는지 보면 됨(행 순서 ASSUMPTION) |
| B19 | B:209-214 | 승인(TD-WRITE) | 앱에서 TD 값은 constant 숫자·참거짓만, 식 잠금, 실행 취소 | 실제 PC 필요 | `touchdesigner_setup.py:420-429`("expressions are never overwritten") |
| B20 | B:187-192 | 승인(TD-WRITE를 Blender에) | Blender 값 쓰기: 드라이버·범위 밖·타입 다름 조용히 맞추지 않고 거절 | 실제 PC 필요 | `blender_bridge.py:398,487` hard_min/max 검사 |
| B21 | B:194-198 | 승인(TD-WRITE) | 여기서부터 다시 → 우리 /cw_versions에만, 장치·네트워크 OP는 복사하지 않음, 원래 불변 | 실제 PC 필요 | `touchdesigner_setup.py:642-645`(_LIVE 장치 이름 목록 — 실제 TD 종류 이름과 대조 필요) |
| B22 | B:161-171, 200-207 | 승인(TD-WRITE) | 외부 조각 꽂기: TD /cw_plugged, Blender CW_Plugged에만, 원래 불변, Blender 복사본 CW_Versions | 실제 PC 필요 | `connections.ts:90,103`, `external-edits.ts:110,186`, `loop-ui.tsx:243` |
| B23 | B:216-219 | 승인(LIB-EXT) | 외부 조각 뜯기 → 라이브러리 externals | 구현됨 | `loop-ui.tsx:83,110` |
| B24 | B:221-225 | 사용자원문(E1 답) | 어두운 스튜디오·미니멀, 결과는 결과만·구조는 전부, 매체마다 다른 색, 특정 프로그램 모방 X, "레퍼런스 22장 반드시 반영" | 부분 | `docs/working/DESIGN_SYSTEM_V1.md`, `design.css` 있음. 22장 반영 여부는 코드로 판정 못 함(화면 확인 필요) |
| B25 | B:155-159, 173-175 | 사용자 선택 | E4 결과 "몰입"(2초 가만히 → 도구 숨김), 구조 "구조 넓게" | 구현됨 | `app/auto-hide.ts`, 시험 `auto-hide.test.ts` |
| B26 | B:242-246 | AI 발견 | Execute DAT·CHOP Execute에 `callbacks` 매개변수 없음 → 결함 수정 | 실제 PC 필요 | `.par.callbacks`는 oscinDAT 한 곳만(`touchdesigner_setup.py:92`, oscinDAT는 callbacks 있음), `whileOn/whileOff` :125-131, 엄격 가짜 TD `integrations/tests/fake_td.py` |
| B27 | B:252-256, 271-277 | 사용자 결정(VISUAL-01, 11-03 23:47) | "MOCK 비주얼은 원래 목표가 아님" → 외부 프로그램 실제 결과를 띄움, 그걸로 MOCK 교체 | 부분 | 외부 그림 7421/7422(`external-picture.tsx:41,64`). MOCK 그림 코드 그대로 남음(result-stage "MOCK 시각 미리보기") — 문서도 "MOCK 삭제 아직" |
| B28 | B:258-261 | AI제안 | Max 양방향 from_max → 7413 | 실제 PC 필요 | 시험 `desktop/max.test.cjs:53`, `creative_workstation.maxpat`에 from_max 3번 |
| B29 | B:260 | AI 발견 | 잇기 결함 3개(메아리·마지막 값 버림·건너뛰기 남음) 수정 | 구현됨 | 시험 `app/use-external-link.test.tsx` |
| B30 | B:248-250, 263-269 | AI제안 | TD 구조 읽기(CWS1)·단계 보기(우리 view_src만)·실제 화면 | 실제 PC 필요 | `connections.test.cjs:211-220`, `touchdesigner_setup.py:45,217` |
| B31 | B:285-292 | 사용자원문 | "우리가 프로그램에서 조작을 하면은 터디 안에 있는 값이 바뀌고 터디 안에 있는 값이 바뀌면은 우리 프로그램 안에 있는 저 비주얼이 변하게" | 실제 PC 필요 | `loop/td-link.ts:10` TdLinkState(고리 방지), 7411 수신(`connections.test.cjs:107`). 실제 TD에서 from_td 드래그 → onValueChange 호출은 미확인(문서 :291) |
| B32 | B:294-302 | 사용자 판단+확인 | 꽂은 움직임 → TD /cw/motion 실시간, 2026-11-03 23:02 사용자 직접 확인 | 구현됨 | `stream.ts`, `streamMotion`(main.cjs:81), 사용자 확인 기록 B:302 |
| B33 | B:304-311 | 사용자원문(인터뷰) | "여러 방식 미리보기는 적극 사용, 눈에 잘 띄게" — 순위·점수 없음, 실제 AI 아님 표시 | 구현됨 | `loop/preview.ts`, `preview-ui.tsx:32`, 시험 `preview.test.ts`(previewFactor = plugFactor) |
| B34 | B:313-321 | 사용자원문(정정) | "시작하면 아무것도 안 뜨고 무엇으로 시작할까만", "화면에서 물체를 고르면 그 움직임과 연결된 소리 등이 뜯어져 나오는 것", 시간 잡기는 보조 | 구현됨 | `App.tsx:146-147`(빈 시작, ?start=example), `loop/object.ts:88`, `object-ui.tsx:158-163` |
| B35 | B:323-326 | AI제안 | 시작 카드: 랜덤(300 seed 검사), 추천(규칙 기반), 일부만 다시 | 구현됨 | `start.test.ts:32` |
| B36 | B:329-332 | AI제안 | 여기서부터 다시(새 버전), 원래/다시/나란히, 이전 버전 지우지 않음 | 구현됨 | `branch.ts`, `version-tree.tsx` |
| B37 | B:344-349 | AI제안 | 잡기 70초 링버퍼, C/L 단축키, 라이브러리 최대 200, 저장 실패 숨기지 않음 | 구현됨 | `trace.ts:29`, `library.ts:17,211` |
| B38 | B:357-364 | 사용자원문(정정 #38) | 결과 시간/재생 UI·60초 루프 제거, 구조의 파티클/오디오 미리보기 패널 제거, 나란히 50:50 | 구현됨 | `view-preferences.ts:26` splitRatio 50, 재생/60초 UI 문자열 0건 |
| B39 | B:367-400 | 사용자 정정(#33~#37) | 매뉴얼 패널, 공유 경계 크기 조절, 칸 교환, 노드 추가·복제·삭제, 기능 묶음 AI·자유 패널 | 구현됨 | `manual-panel.tsx`/`manual-data.ts`, `resize-math.ts`, `dock-model.ts`, `node-tools.tsx`(e2e `node-tools.spec.ts`), `ai-groups.ts`, `free-panel.tsx` |
| B40 | B:402-415 | AI제안 | 정밀 입력(Shift 미세, Enter/Esc), 보기 기억·Alt+1/2/3, 입력 중 보호 | 구현됨 | `parameter-step.ts`(시험), `view-preferences.test.ts:110` |
| B41 | B:421 | 운영(안전) | 세 수신기 127.0.0.1만 바인딩 | 구현됨 | `max_receiver.js:9,35`, `touchdesigner_setup.py:57`, `blender_bridge.py:49` |
| B42 | B:435-437 | 사용자원문 | 현재 외관은 최종 아님, 나중에 "깔끔하고 세련되고 섹시하게" | 보류·범위 밖 | 후속 디자인 단계 |
| B43 | B:391-394, 429, 432, 465 | 운영 | 실패한 Claude 호출 승인 없이 재호출 금지, 자동 재시도·API 종량제·인증 복사·main 병합 금지, GPT 전환을 확인 없이 완료라 하지 않음 | 보류·범위 밖 | 운영 규칙. 코드 대상 아님 |
| B44 | B:487 | 운영(검증 기준) | T06 60fps 근처 성능 기준 | 부분 | 확인 못 함이라 기록됨. 지금은 화면 성능 표시(`stage-perf`)만 확인 |

### C. 차용·라이선스 기록부

| 번호 | 출처 | 종류 | 요구 | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| C1 | C:6-14 | 운영 | 배포 의존 MIT/ISC/BSD 고지 생성, 시험이 확인 | 구현됨 | `app/tools/notices.ts`, `notices.test.ts` |
| C2 | C:15 | 운영 | "배포 전 할 일: 고지 파일을 패키지에 넣기(아직 패키지 스크립트에 없음)" | 부분 | `tools/package-windows.sh:48`은 이미 넣음(문서가 낡음). `tools/package-mac.sh`, `desktop-package.ps1`에는 없음 |
| C3 | C:16 | 운영 | Electron 고지(LICENSES.chromium.html)가 실제 패키지 안에 있는지 확인 | 실제 PC 필요 | 패키지 산출물을 열어 보면 됨 |
| C4 | C:19-26 | 운영 | 생각만 빌림: FM(Chowning), mulberry32, 3-way, OSC 위치 | 구현됨 | `fm.ts:5`, `signal.ts:8`, `merge.ts`, `connections.cjs:455` |
| C5 | C:32 | 승인(2026-11-05) | blender_bridge.py만 GPL-3.0-or-later(SPDX), 배포 때 GPL 전문 동봉 | 구현됨(SPDX) | `blender_bridge.py:1-2`(+ autostart 2개 파일도 SPDX). GPL 전문 파일은 없음 — 배포 전 할 일 |
| C6 | C:32 vs 43-44 | 문서 자체 | §3 "결정: 2026-11-05 승인" vs §5 "LICENSE-BLENDER-Q 아직 묻지 않음" | 어긋남(문서) | 같은 문서 안 모순. §5가 낡음 |
| C7 | C:37 | 운영 | 저장소 LICENSE 없음 — 사용자 결정 | 보류·범위 밖 | 사실 맞음(LICENSE 파일 없음) |
| C8 | C:38 | 운영 | 시스템 글꼴만 | 구현됨 | `app/src`·`index.html`에 @font-face·woff·Google Fonts 0건 |
| C9 | C:34 | 승인(DL-065) | clean-room: Blender 소스 복사 없음, TD·Max 디컴파일 없음 | 보류·범위 밖 | 코드 검색으로 증명할 수 없음(위반 흔적은 못 찾음) |
| C10 | C:40-41 | 사용자원문 | "VCV에서 선 연결하는 방식을 훔쳐오자" — 플러그 옮기기, 빈 곳에 놓으면 빠짐, 실행 취소 한 번 | 구현됨 | `app/structure.tsx:120-134`(onReconnect, 빈 곳 → edge.disconnect). 문서는 "Ctrl+끌기 선 복제 아직"이라 하지만 코드에 이미 있음(:124 "선 복제(Ctrl+끌기)") → 기록부가 낡음 |

## 상태별 개수 (총 104)

- 구현됨 38 (A3·A5·A15·A32·A35·A49, B 27개, C1·C4·C5·C8·C10)
- 부분 33
- 안 됨 5 (A23·A24·A26·A30·A48)
- 어긋남 1 (C6, 문서 안 모순)
- 보류·범위 밖 13
- 실제 PC 필요 14

## 가장 중요한 문제 (사용자 원문·승인 결정 중 안 됨/부분, 심각한 순)

1. **A26 (승인 DL-044/045/046, 사용자 "b로 하는데 … 비교", "a로 하는데 삭제기능도", "c")**: AI가 만든 편집 UI의 미리보기·기존과 비교, 여러 편집 UI 유지·전환·삭제, 작품별 제거/라이브러리 삭제·휴지통이 **없음**. 편집 UI를 따로 다루는 개념이 코드에 없음. 뒤의 정본이 이 결정을 바꿨는지는 확인 못 함.
2. **A24·A23 (승인 DL-040/041/042)**: 대상별 기본 조작기, 최소 표시 후 확장, 대상 유형·작업 공간별 마지막 도구 기억이 **없음**(lastTool/activeTool 0건).
3. **A30 (승인 DL-053 E)**: 공연·전시 보호층(AI 중단 ≠ 출력·장치 안전 정지)이 **없음**.
4. **A48 (사용자 원문 DL-073 "Llm 만 쓰지 말고 … 라야같은 ai도")**: LLM이 아닌 AI 결합이 **안 됨**. 현행 정본은 Laya 설치·채택을 미승인으로 둠(DECISIONS_CURRENT.md:64,71). 사용자 확인이 필요한 간극.
5. **A16·A17·A22 (승인 DL-032/033/039)**: OS 창이 하나라 듀얼 모니터로 결과/구조를 나눌 수 없음(`main.cjs:215`). Follow/Pinned가 Inspector 하나에만 있음. 결과 화면에 위치·회전·크기 기즈모가 없음. 셋 다 **부분**.
6. (그다음) A41 DL-067 파라미터 레이어 구분이 거의 없음. B27 VISUAL-01 MOCK이 아직 남아 있음. A19 "AI에게 원인 후보 묻기" 경로가 없음. 기록부 C6·C10·C2가 낡았거나 서로 모순됨.
