# 조각 14 감사 결과 (읽기 전용)

코드 기준: `/home/claude/cw-dev` 브랜치 claude/pd-00-02-first-artwork, HEAD `1677c27`. 시험은 실행하지 않음(코드·시험 파일 이름 대조만).

## 읽은 파일 (전부 처음부터 끝까지)

| # | 파일 | 줄 수 |
|---|---|---|
| 1 | corpus-head/docs_working_DESIGN_CLAUDE_20261103.md | 145 |
| 2 | corpus/43.md (PR #43 본문+댓글) | 238 |
| 3 | corpus-docs/…PD08A_CREATIVE_INTEGRATION_DEEP_DESIGN_20261107.md | 93 |
| 4 | corpus-docs/dm9__DOMINO_CORE_PRUNING_DECISION_20261106.md | 126 |
| 5 | corpus-docs/…MASTER_FOUND_REQUIREMENT_GAPS_20261107.md | 61 |
| 6 | corpus-head/docs_working_ARCH_T03_MODEL_COMMAND.md | 154 |
| 7 | corpus-head/docs_archive_07_세부_파라미터_컨트롤_패턴_카탈로그.md | 90 |
| 8 | corpus-docs/…PD08A_ABLETON_MAX_INTEGRATION_20261107.md | 65 |
| 9 | corpus-head/docs_working_CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md | 124 |
| 10 | corpus-docs/codex_ui-detail-references-2026-11-03__README.md | 89 |
| 11 | corpus-head/AGENTS.md | 95 |
| 12 | corpus-head/docs_archive_26_자유포착경계_선택식_의존성컷_다매체_UX_연구.md | 111 |
| 13 | corpus/33.md (Issue #33) | 56 |
| | **합계 13개** | **1447** |

약어: D=DESIGN_CLAUDE, P43=corpus/43.md, DEEP=PD08A 심화, DOM=도미노 감사, GAP=MASTER_FOUND_REQUIREMENT_GAPS, T03=ARCH_T03, A07=archive 07, PD8A=PD08A 본문, CTR=연구 철학, UIR=ui-detail README, AG=AGENTS.md, A26=archive 26, I33=Issue #33.

## 항목 표

| 번호 | 출처 파일:줄 | 출처 종류 | 요구 (짧은 인용 + 요지) | 상태 | 증거/이유 |
|---|---|---|---|---|---|
| 1 | D:14-18, AG:4-7 | 사용자 원문 | "구현은 너랑 코덱스가 알아서" — 사용자는 원하는 것만, 쉬운 말, 권장안 1개, 확인은 창작 증감·철학 충돌·비가역·안전·main 병합만 | 운영 규칙(코드 대상 아님) | AG 정본에 반영됨(AG:3-10). 코드 판정 대상 아님 |
| 2 | AG:12-31 | 사용자 원문(PHILOSOPHY-OPS-01, READ-STAGE-01) | "단계마다 그 작업에 대한 내용 전문을 한번씩 읽자" — 단계별 원문 읽기, 결과에 Philosophy fit 줄 | 운영 규칙 | 코드 아님. `app/tools/since.ts` 언급(AG:25) — 존재 여부 미확인 |
| 3 | D:23-32, CTR:9-17, AG:68-76 | 승인된 결정(철학 기준선) | "편의를 늘리는가, 새 창작 가능성을 여는가?" 결과만이 아닌 실제 구조, 실제/재구성/추정 구분 | 부분 | 정직 표기는 곳곳에 있음(`loop/fidelity.ts`, `loop/groove.ts` 머리말 "모름: … 지어내지 않는다"). 철학 전체 충족은 판정 불가 |
| 4 | D:42-43 | 승인된 결정(CUT-01, "다 승인할게") | Closure = Fragment+Interface+Bindings+Lineage, 유효성 3단계(편집/실행/재현 가능) | 부분 | `loop/closure.ts:20-29` sockets/outlets/state/bindings/lineage 있음. 그러나 내부 Closure의 `runnable`은 'runnable/needs-inputs/needs-binding' 1축뿐, 편집·재현 3단계 아님. **외부 조각만** `loop/external-fragment.ts:178,245,257`에 editable/runnable/reproducible 3단계. `bindings`는 "어떻게 채우나"가 아니라 effect 목록(채우기 후보는 `loop/bindings.ts suggestBindings`로 분리) — Interface/Bindings 경계가 설계와 다름 |
| 5 | D:43,112 | 승인된 결정 | Capture·Trace·Evidence는 Closure 밖 독립 객체(0..n 참조) | 부분 | Capture는 `loop/capture.ts` 별도. Closure가 Capture를 참조하는 필드 없음. Evidence 객체 미발견 |
| 6 | D:45-46 | 승인된 결정(TRAJ-01) | 충실도 라벨 Exact/Equivalent/Diverged/재현 불가/미검증, **출력별×시간 구간별**, Equivalent는 지표·허용치 동반 | 부분 | `loop/fidelity.ts:43` 등급이 'deterministic-mock' / 'approximate' 2개, 포착 전체 하나. 출력별·구간별·지표 없음. 정직한 축소판 |
| 7 | D:47-48 | 승인된 결정(TRAJ-02) | 비결정 노드 기본 = 출력 기록(유한 예산), 초과 시 표시하며 강등(출력→희소→자유), 결정화 기본 금지, 선언 없는 노드 "비결정일 수 있음" | 부분 | 선언 없는 노드 표시는 있음(`fidelity.ts` "effect 선언이 없는 노드 … 비결정일 수 있음", `model/replay.ts` 등급). 출력 기록 예산·강등 순서 미발견 |
| 8 | D:52-53 | 승인된 결정 | 링버퍼 소급, AI "흥미로운 순간" 자동 보존 금지, 기록 손실을 gap으로 기록, 예산 우선순위 | 부분 | `loop/trace.ts:1-6` 링버퍼+gap 기록 있음, AI 자동 보존 코드 없음(grep "흥미로운" 0건). 예산 우선순위는 미구현(수치 DEFERRED, D:135) |
| 9 | D:54, D:72 | 승인된 결정(pull 병합·BRANCH-01) | Lineage 기반 3-way 병합, 원할 때만, 노드 보호(Clone Immune), 충돌 나란히 | 구현됨 | `loop/merge.ts:1-9,145` mergeOps(protect), 시험 `loop/merge.test.ts`, `loop/pd09-branch.test.ts`, e2e `loop.spec.ts:2161` "pull 병합 … 충돌(기본 원래 유지)" |
| 10 | D:55 | 승인된 결정(CUT-02) | 기술 검증 조용히, 실행 차단/경고 2단계, 저장 절대 안 막음; 창작 비교는 원할 때만, **점수 없음** | 구현됨(검증) / 부분(증거 기록) | `model/execution.ts` 이유 코드(저장은 막지 않음, T03 4.2), `loop/branch-compare.ts:7,18` "점수·순위 없음", `app/version-tree.tsx:15` 누르면 계산. 증거 기록(개입·지표·환경·충실도) 객체 미발견 |
| 11 | D:56 | 승인된 결정(BIND-01 "가자") | 분리 시 고를 것 없음, 기본 복제 격리; **외부 장치 출력은 기본 분리(시뮬레이션)** | 부분 | `loop/fragment.ts:6` "꽂을 때마다 독립 복사본(BIND-01 격리 우선)". device-output effect는 `closure.ts:56`에서 목록만 — 꽂을 때 장치 출력을 시뮬레이션으로 분리하는 코드 미발견(짐작: 식 소리 노드는 그대로 소리 냄) |
| 12 | D:57, D:125, UIR:72 | 승인된 결정(CAP-01) | 한 번에 직전 N초 **전 매체** 소급 포착, 좁히기는 잡은 것 안에서만, Result View 타임라인 금지, Selection Expression | 부분 | `loop/capture.ts:7-10` 5/10/30/60초, 기본 10(ASSUMPTION). 기록은 바람·빠르기·구조뿐(전 매체 아님). Selection Expression 코드 0건(grep). Result 타임라인 없음(`app/result-stage.tsx` grep 0) |
| 13 | D:58 | AI 제안·설계(Claude 결정, 사용자 이의 없음) | 지나간 순간 편집 = 분기 "여기서부터 다시", 원본 계속, 나란히 비교, "이것만 가져오기" | 구현됨 | `app/loop-ui.tsx`, `app/version-tree.tsx` "여기서부터"; `app/App.tsx:485` proposalFromPicks "이것만 가져오기"; TD는 P43:173 `/cw_versions` |
| 14 | D:64 | 승인된 결정(FRAG-01) | Fragment 종류 열어 둠, 같은 Interface, 근거 등급(직접 추적/관찰/추정) | 부분 | closure.ts는 "고정 카탈로그가 아니다"(1-4줄). 근거 등급은 groove(측정/해석/모름), inverse 후보("후보")에 부분적 |
| 15 | D:65, DOM:13-21, AG:8 | 사용자 원문(UX-SIMPLE-01, OPEN-CREATIVE) | "너무 조작이 복잡하면 안돼 … 간단하게 포착하고 분리하고 결합" 복잡 설정은 원할 때만 | 실제 PC 필요 | 단순 제스처 여부는 화면 체감 판단. 우클릭 미리보기·꽂기 경로 존재(P43:61) |
| 16 | D:66-67 | 승인된 결정(MAP-01/02) | 끌어 놓으면 Mapping 객체 자동 생성·연결 위에 보임, 기본 = 관찰 범위→선언 범위 **선형 고정**, AI는 요청 시만 | 부분 | `loop/routes.ts:12-19` mapValue 선형+곡선 수정, `model/links.ts:51` kind 'mapping' 노드. 입력 범위가 "포착 데이터의 관찰 범위"에서 자동 잡히는지 미확인 |
| 17 | D:67-68 | 승인된 결정(MAP-02/LOOP-01) | 주기 다르면 **Bridge 자동** + 보간; 매체 건너는 루프는 고정 지연 Bridge 기본, 같은 도메인 순환은 "지연 노드 넣기" 한 번 해결 | 부분 | Bridge 노드 종류 없음(`model/types.ts:14` NodeKind에 bridge 없음), 다른 도메인 직결은 `domain-mismatch`로 차단(`execution.ts:343`). 같은 도메인 0-지연 순환 진단+Delay 해결은 `model/fixes.ts`·`execution.ts` 있음. "고정 지연" grep 0 |
| 18 | D:69 | 승인된 결정(TYPE-01) | 값 형태·도메인·단위 강제, 의미 태그 열림, 같은 차원 자동 변환+배지, 저장은 막지 않음 | 구현됨 | `model/types.ts:45-60`, `model/units.ts:19-27` same/convert/mismatch, `execution.ts:343-345` |
| 19 | D:70 | 승인된 결정(STATE-01) | 상태 = 타입 붙은 슬롯(불투명 허용), "상태 꺼내기", 슬롯 버전 | 부분 | `model/types.ts:136` StateSlot{shape|'opaque', version}. 꺼내기는 `loop/cut.ts`에 흔적(grep). 알고리즘 교체 시 슬롯 이어받기 미확인 |
| 20 | D:71 | 승인된 결정(AI-MOD-01) | AI 출력 = 그래프/읽을 수 있는 소스 코드 노드, 학습 모델 "가중치 편집 불가" 표시, 실행 2단계(미검증=RT 밖 격리·장치 출력 차단 → 검증됨) | 부분 | 식 노드(`loop/templates.ts exprNode`, `loop/invent.ts` "후보") 있음. 미검증/검증 2단계 실행·장치 출력 차단 코드 미발견(grep "격리" RT 관련 0) |
| 21 | D:121 | 사용자 원문(최신 요구) | 라이브러리 도입, 잡은 덩어리와 조각 같은 라이브러리(크기만 다름) | 구현됨 | `loop/capture.ts:3` 주석, `loop/library.ts`, `desktop/library-store.cjs`+test |
| 22 | D:122, GAP:43 (GAP-035), UIR:71 | 사용자 원문 / 승인된 결정 | "작은 변경은 바로, 큰(구조) 변경은 승인, 급진 실험 중엔 바로, 상황별 설정", Undo·기록 항상 | 구현됨 | `loop/ai-apply-policy.ts:1-22` aiApplyMode(situational/always-review/always-apply, SMALL_MAX_OPS 8) |
| 23 | D:123, GAP:35 (GAP-027), CTR:75-79 | 승인된 결정 → 갱신 | 디컴파일 금지·동작 관찰 재구현, Blender GPL 코드 미사용 → 이후 LICENSE-BLENDER-Q로 `blender_bridge.py`만 GPL 별도 | 구현됨 | `integrations/blender_bridge.py:1-2` "SPDX GPL-3.0-or-later … 앱 본체는 TCP/UDP로만". D:123의 "Blender 코드 쓰지 않음"은 이후 결정으로 대체됨 |
| 24 | D:128, P43:46, GAP:25 (GAP-017) | 사용자 원문 / CONFLICT_HISTORY | 처음 켜면 아무것도 안 돌고 "무엇으로 시작할까요?" + AI 추천/구조 랜덤 | 구현됨 | `app/loop-ui.tsx:342,353`, `loop/start.ts:1-8` 구조 랜덤·규칙 기반 추천(실제 AI 아님 표시), 시험 `loop/start.test.ts` |
| 25 | GAP:18 (GAP-010), start.ts | 승인된 결정(RANDOM-BROKEN-Q) | 실행 불가 무지연 loop 후보도 보존, 표시, AI 몰래 정상화 금지 | 구현됨 | `loop/start.ts:6-7` "Delay 없는 고리를 그대로 남긴다", `start.test.ts`·`pd09-branch.test.ts`에 zero-delay-cycle |
| 26 | P43:61-62 | 사용자 원문(인터뷰 2라운드) | "여러 방식 미리보기는 적극 사용, 눈에 잘 띄게", 순위·점수 없음, Esc는 아무것도 안 바꿈 | 구현됨(주장) | `app/preview-ui.tsx`, `loop/preview.ts`+`preview.test.ts`. e2e 세부 미대조 |
| 27 | P43:78 | AI 제안·설계(사용자 수용 "가장 좋은 방법으로") | TD로 `/cw/motion` 127.0.0.1:7401 초당 ~30, 밀리면 건너뜀, 자동 재시도 없음, 상한 16 | 구현됨 + 사용자 실제 확인 | `desktop/connections.cjs:24,494 streamMotion`, `connections.test.cjs`, P43:91-93 사용자가 실제 TD에서 확인 |
| 28 | P43:104-119, P43:132, P43:152 | AI 제안·설계 | TD·Blender·Max 양방향 잇기(7411/7412/7413), 메아리 방지 | 실제 PC 필요 | `desktop/connections.cjs`(7411/7412/7413), `integrations/max_receiver.js`, `blender_bridge.py`, 가짜 TD/bpy 시험(`integrations/tests/test_*.py`). TD `onValueChange` 실제 호출은 실제 TD에서 `from_td.value0` 드래그 시 앱 Amount가 바뀌는지 봐야 함 |
| 29 | P43:4, P43:134, P43:153 | 사용자 원문(VISUAL-01) | "결과 화면 = 외부 프로그램이 실제로 만든 결과" TD JPEG 7421·Blender RGBA 7422, 끊기면 임시 MOCK | 실제 PC 필요 | `touchdesigner_setup.py`, `blender_bridge.py`, `desktop/integrations.test.cjs`, `tests/loopback_peer.py`. 실제 TD/Blender에서 결과 화면에 그림이 뜨는지 확인 필요 |
| 30 | P43:150, P43:171 | AI 제안·설계 / 승인(A안) | TD 구조 읽기 전용; A3 값 바꾸기는 constant 숫자·참거짓만, **식은 잠금** | 구현됨(가짜 TD) / 실제 PC 필요 | `touchdesigner_setup.py:420,428` "Expressions are never …", `_par_mode == "constant"`; `tests/test_touchdesigner.py` |
| 31 | GAP:19-20 (GAP-011, GAP-012) | 승인된 결정(TD-EXPR-Q, TD-WRITE) | 안전 목록 밖 식 실행 금지, 외부 원본엔 범위 고정 값만, OP 임의 추가·삭제 금지 | 부분 / 실제 PC 필요 | 값만 쓰기는 위 30. 단 A4 꽂기·A5 다시는 `/cw_plugged/…`·`/cw_versions/…`에 **새 OP 생성**(P43:172-173) — "우리 영역 안에만"이므로 원본 OP 추가·삭제는 아님. 원래 OP 불변은 가짜 TD 시험만 |
| 32 | P43:173 | AI 제안·설계 | A5 다시: 장치·네트워크 OP는 복사 안 함 | 구현됨(가짜 TD) | `touchdesigner_setup.py` copyOPs·skip 목록, `tests/fake_td.py`. 실제 TD 장치 OP 종류 이름 목록 차이는 P43:181 위험으로 남음 |
| 33 | P43:174 | 사용자 원문(결정) | "화면이 비는 기간 금지" — MOCK 제거는 실제 TD 확인 직후 | 보류·범위 밖 | 계획 문서(A6). 이 조각에서 실행 여부 판단 불가 |
| 34 | P43:195,226, P43:201 | AI 제안·설계(ASSUMPTION) | "똑같이 ↔ 새롭게" 노브 뜻 — 사용자 확인 필요 | 부분(승인 대기) | `app/loop-ui.tsx:292-299` 노브 있음. 뜻 확인 기록 이 조각에 없음 |
| 35 | P43:200,227, GAP:28 (GAP-020) | 사용자 인터뷰 | 앱 종료 후 Undo 초기화, Branch·프로젝트는 지속 (P43 당시 "버전은 이번 실행 동안만") | 구현됨(현재) | `app/version-save.ts:1` "버전 안의 실행 취소 기록은 저장하지 않는다" + toSaved로 버전 저장. P43의 한계는 이후 해소된 것으로 보임 |
| 36 | DEEP:9, PD8A:6 | AI 제안·설계(PROPOSED) | Live/Max 요소 = 같은 그래프의 외부 포트, DAW 모드·별도 라이브러리 금지 | 부분 / 실제 PC 필요 | `loop/live-input.ts:1-10` Live 값 → kind 'source'+effect external-read 노드(같은 그래프). "원격 포트 카드" UI는 미대조 |
| 37 | DEEP:13,21, PD8A:8,36 | AI 제안·설계 / 운영 안전 | Live Set/Max 원본 무단 덮어쓰기 금지, 새 클립은 빈 칸에만, 우리 Undo가 Live 변경을 자동 되돌린다고 표시 금지 | 구현됨(코드) / 실제 PC 필요 | `integrations/live-max/cw_live.js:8,132,162,180` "never overwrites a clip", has_clip 검사. 외부 Undo 불명 표시 `app/external-undo-unknown.test.ts` |
| 38 | DEEP:25, PD8A:13 | AI 제안·설계 | live.remote~ 사용 시 관찰/임시 점유/커밋 구분, Automation 손실 표시 | 보류·범위 밖 | `cw_live.js`에 live.remote~ 사용 없음(grep 0). D-3 열린 결정(DEEP:80) |
| 39 | DEEP:38-43, DEEP:75, PD8A:12 | AI 제안·설계(조기 납품 판정) | S1: Live MIDI 클립 노트 원값 보존 → d=t−Q(t) 등 리듬 성질 → 입자/FM Mapping → 새 Live 클립. 원래 생성 규칙 지어내지 않음 | 부분 / 실제 PC 필요 | `loop/groove.ts:1-14`(hit/push/rest, Grid는 사람 값, "모름 … 지어내지 않는다"), `cw_live.js:201` get_all_notes_extended 읽기, `loop/live-clip.ts` 새 클립(대응 규칙 ASSUMPTION). `groove.test.ts`·`live-clip.test.ts`. PD8A:3 "S1 첫 조각은 가짜 Live까지" — 실제 Live에서 S1 끝까지는 미확인 |
| 40 | DEEP:30-31, PD8A:35 | AI 제안·설계 | Link·LOM·sample 시계 혼동 금지, sample-accurate 주장 금지 | 구현됨(표기) / 안 됨(Link) | `groove.ts:12`, `live-clip.ts:5` "Link 아님 — A5". Ableton Link 코드 없음(grep 0) |
| 41 | PD8A:49,51 | 사용자 원문(우선순위) + 운영 | "에이블톤이랑 맥스 연결 … 특히 에이블톤"; UAT-LIVE-01 통과 전 "Ableton 연동 완료" 표기 금지 | 부분 / 실제 PC 필요 | A1·A2·A3 일부 코드 있음(`cw_live.js`, `CW Bridge.amxd`, `live-input.ts`). A4(VST3·실시간 PCM)·A5(Link) 코드 없음 → UAT 미통과가 맞는 상태 |
| 42 | PD8A:18 | AI 제안·설계 + 운영 | Producer Pal/AbletonMCP 비교, 설치는 사용자 승인 뒤; MCP로 A3~A5 대체 금지 | 실제 PC 필요 | `desktop/mcp-hub.cjs`, `integrations/mcp_hub.py`, `live-max/cw_max_mcp_node.js` 존재. 설치 승인 여부는 이 조각 밖 |
| 43 | DOM:25-61, DOM:106-112, GAP:44 (GAP-036) | 사용자 원문 + AI 판정 | "본질에서 벗어나서 너무 갔다 싶은건 과감하게 쳐내고" — 도미노 번호별 독립 엔진/모드 금지(Identity Lens·가능성 지도·Weave·Counterfactual 모드 등) | 구현됨(금지 준수) | grep "identity lens/counterfactual/가능성 지도/weave/contrast" 코드 0건 |
| 44 | DOM:13-15 | 사용자 원문 | "기능이 존나 많아서 자유로운게 아니라 정해져있는게 없어서 자유로운게" | 실제 PC 필요 | 원칙. 코드로 판정 불가 |
| 45 | DOM:96-100 | AI 제안·설계 | 시험 A(바람→입자→오디오 실제 생성 관계, mock 성공 금지), 시험 B(포착→이식→Skill 저장→재사용) | 부분 | `loop/particles.ts`, `loop/sim-live.ts`, `loop/skill.ts`, `pd10-tool.test.ts` 있음. 실제 앱에서의 비교 검증은 이 조각에서 확인 불가 |
| 46 | GAP:9, I33:22-33 | 사용자 원문(I33 정정 2회) | "노드 파라미터같이 … 최소 단위에다가 AI를 넣는 거는 좀 아쉬운" — 의미 있는 기능 묶음이 기본 AI 진입점, 범위 밖 응답 거부, 다중값 Undo 1회 | 부분 | `app/ai-groups.ts:4-9` 묶음은 '파티클 생성과 움직임'·'오디오 FM 음색' **2개뿐**(임시 분류, 주석 명시). `model/session.ts:319-344` scope 밖 쓰기 전체 거부. 다른 매체·노드 종류엔 묶음 없음 |
| 47 | I33:5-11 | 사용자 원문 | "UI 각각 창 크기 자율적인 조정과 위치 자유롭게 변경", AI 여러 곳에서 | 구현됨(앱 내부 창) | `app/free-panel.tsx`, `app/dock-model.ts`+test, `app/panel-rect.ts`+test, e2e `dock.spec.ts`. OS 다중 창은 미구현(I33:46 기록 그대로) |
| 48 | GAP:10-11 (GAP-002/003) | DEFERRED / OPEN | TD 사람이 바꾼 값까지 앱 Undo, Blender 값 rollback 경계 | 보류·범위 밖 | 문서상 미결 |
| 49 | GAP:12 (GAP-004) | 사용자 거절 기록 | Result 상시 timeline 거절 | 구현됨(없음) | result-stage에 타임라인 없음(위 12) |
| 50 | GAP:14 (GAP-006) | 사용자 진술 | TD와 Blender가 실제 결합해 한 결과, 그림 두 장 overlay만으로 완료 금지 | 부분 / 실제 PC 필요 | `loop/routes.ts:1-4` TD 값→Blender 값 잇기(앱 중계), `loop/picture-mix.ts`(그림 섞기). 실제 결합 작품 확인 필요 |
| 51 | GAP:15 (GAP-007) | OPEN_HIGH_RISK | 새 계산법 코드 노드 실행 격리·권한, 외부 파일·네트워크 자동 승인 금지 | 부분 | 식(expr) 노드만(`model/expr.ts`) — 임의 코드 실행 없음. 격리 실행 체계는 없음 |
| 52 | GAP:17 (GAP-009) | 승인된 결정 | 여러 오디오 합산 audio-sum | 구현됨 | `model/execution.ts:104` 'audio-sum', `model/types.ts`, `app/structure.tsx` |
| 53 | GAP:21 (GAP-013) | 승인된 결정 | 실행 시 TD/Blender 영상 수신 자동 시작·루프백 | 구현됨 / 실제 PC 필요 | `app/external-picture.tsx:85` "켜질 때 바로 기다린다 … 루프백만" (주석엔 아직 "ASSUMPTION AUTO-PIC"이라 적힘 — 승인 반영 문구 갱신 안 됨) |
| 54 | GAP:22 (GAP-014) | 승인된 결정(E4-RESULT-Q) | 몰입 2초 idle chrome fade, 선택/입력 예외, reduced motion | 구현됨 | `app/auto-hide.ts:15` delay=2000, BUSY/typing 예외, `app/design.css:187` prefers-reduced-motion, `auto-hide.test.ts` |
| 55 | GAP:23 (GAP-015) | 승인된 결정(E4-LAYOUT-Q) | 하단 기본 14%, 매뉴얼 접힘, 사용자 layout 우선 | 구현됨 | `app/fit-workspace.tsx:7` rows [86,14], 12-13줄 사람이 바꾼 높이 유지, `app/manual-panel.tsx:7` 처음 접힘 |
| 56 | GAP:24 (GAP-016) | 사용자 인터뷰 | AI 첫 추천 취향 무관·환경·Library 조각 조합 | 부분 | `loop/start.ts:4-5` 규칙 기반 추천(실제 AI 아님) |
| 57 | GAP:26 (GAP-018) | 사용자 인터뷰 | 여러 후보 오디오가 모두 울리지 않고 선택한 것만 | 부분(짐작) | `app/audio-engine.ts:47-198` solo/mute(이것만 듣기)는 있음. 미리보기·분기 후보 소리가 자동으로 하나만 울리는지 미확인 |
| 58 | GAP:27 (GAP-019) | 사용자 인터뷰 | 별표/저장한 것만 영속, 미선택 후보 종료 후 정리, AI 임의 삭제 금지 | 안 됨(짐작) | grep "별표/star" 0건 |
| 59 | GAP:29 (GAP-021) | 사용자 인터뷰 | AI 로컬/클라우드 선택, 유료 요청 사전 확인, 사용량 표시 | 부분 | 로컬(Ollama)+구독 CLI(`desktop/connections.cjs:156-162`, 종량제 아님) 선택 있음. 사용량 표시 미발견 |
| 60 | GAP:30-33 (GAP-022~025) | 사용자 인터뷰 | AI 다중 입력, 장면·Ableton Link·MIDI clock, 매체별 preview 품질, 센서 자동인식·MIDI Learn | 안 됨(대부분) | Link·MIDI Learn grep 0건. `app/control-bar.tsx`·`loop/gesture-control.ts` 손동작 일부. 후순위로 보임 |
| 61 | GAP:38 (GAP-030) | 사용자 결정 | 센서 기본 보간 + Raw 보존(ZOH 가능), 일반 노브에 복잡 설정 강요 금지 | 구현됨 | `loop/sensor-input.ts:10,20,77` exact/interpolated/held/gap 등급, `model/types.ts:122` raw 기록, `model/types.ts:232` 선택 보간 |
| 62 | GAP:39 (GAP-031) | REJECTED_GUARD | 현상/관계 한 개만 기본 단위로 강제하는 옛 기각안 부활 금지 | 구현됨(위반 없음) | closure.ts "고정 카탈로그가 아니다" |
| 63 | GAP:50 (GAP-041) | 사용자 요청 | 꽂힌 선 끝을 잡아 다른 포트로 옮기기/빈 곳 놓으면 떼기, Undo 1회 | 구현됨 | `app/structure.tsx:117-127` reconnect/reconnectEnd(+Ctrl 복제는 후보라는데 구현까지 됨 — 별도 승인 아님이라 GAP 문서에 적힘) |
| 64 | GAP:52 (GAP-043) | 사용자 원칙 | 크기·목소리·장치 상한은 임시, 조용히 자르지 않고 제한·이유 표시 | 부분 | `loop/routes.ts` MAX_ROUTES 8, `commands.ts:294` 상한 초과 시 거절+이유, `capture` truncated 표시. 전 상한 대조는 안 함 |
| 65 | GAP:53 (GAP-044) | 배포 요구 | THIRD_PARTY_NOTICES.txt 패키지 포함, Electron·Chromium·Blender GPL 고지 | 안 됨 | 저장소 전체에서 THIRD_PARTY*/NOTICE 파일 0건, `desktop/package.json`·`desktop-package.ps1`에 고지 포함 설정 없음 |
| 66 | GAP:57 | 운영 규칙 | 가장 중요한 결과: 실제 AI가 작품을 만들고 원인 선택→Closure 뜯기→다른 매체 재조립 한 세션. 가짜 모델 응답으로 완료 판정 금지(GAP-040) | 실제 PC 필요 | `loop/ai-observe.ts`, `loop/ai-plan.ts`, `ai-new-work.test.ts` 있음. 실제 모델 왕복 확인은 실제 PC 필요 |
| 67 | T03:2-3,28-34 | 승인된 결정(MODEL-20261031-001) | Composition / Editor Layout / Workspace 3계층 분리, 선택은 Undo 대상 아님 | 구현됨 | `model/types.ts:3,265,276`, `model/model.test.ts` |
| 68 | T03:43-53, T03:145 | 승인된 결정 | 포트 단위 feedthrough, G0 SCC로 0-지연 순환 판정, 미선언=보수적, Delay 최소 1, 풀지 않고 차단, 자동 삭제·숨은 수정 금지 | 구현됨 | `model/types.ts:159` feedthrough, `model/execution.ts:341,390`, `execution.test.ts` |
| 69 | T03:147-148 | 승인된 결정 | single 포트 두 번째 연결 실패/명시 교체(Undo 시 원래 ID), multi 포트 결합 정책 없으면 실행 불가 | 구현됨 | `execution.ts:32,45` combine-policy-required, `model/commands.ts` replace, `commands.test.ts` |
| 70 | T03:84 | AI 설계(승인 범위 내) | param.set 범위 밖·NaN은 clamp 없이 거부 | 구현됨 | `model/commands.ts:453` out-of-range 거부 |
| 71 | T03:98-101,122 | Claude 자율 | 제스처 1 entry, 병합 500ms, 히스토리 200 | 구현됨 | `model/history.ts:16,18` DEFAULT_HISTORY_LIMIT 200, COALESCE_WINDOW_MS 500 |
| 72 | T03:110-118 | AI 설계 | AI Proposal readKeys·scope, 범위 밖 전체 거부, stale read 충돌 | 구현됨 | `model/session.ts:66-77,319-344`, `model/session.test.ts` |
| 73 | T03:93,137 | 운영 안전 | Undo는 작품 문서만 — 외부 효과를 되돌린다고 암시 금지 | 부분 | 외부 TD 값은 앱 Undo로 되돌리기를 시도(P43:171)하나 "결과 불명" 표시(`external-undo-unknown.test.ts`) — 정직 표시는 됨. 문서 원칙(외부 미포함)과 이후 결정 TD-WRITE Undo는 갱신 관계 |
| 74 | A07:3,59,90 | AI 제안·설계(HYPOTHESIS, 미채택) | 노브·숫자 필드 패턴 카탈로그; 전문가 숫자 직접 입력 반드시 보존 | 보류·범위 밖 | 개별 조작기 미채택 문서. 직접 입력 보존은 `app/parameter-step.ts`·inspector 입력 칸으로 짐작 |
| 75 | CTR:7,71,122 | 승인된 원칙 + 운영 | 연구 원칙 승인 ≠ 도구 설치·채택 승인; 라이선스 검토 | 운영 규칙 | 코드 대상 아님 |
| 76 | UIR:10-13, AG:59 | 승인 / PROPOSED | Result/Structure 50:50·도킹·팝업 구조 유지, 최종 색·글꼴·노브 미승인 | 구현됨(구조 유지) | `fit-workspace.tsx:7` result [50,50], center 50:50 |
| 77 | UIR:80 | 운영(저작권) | 사용자 첨부 레퍼런스 이미지는 배포 자산 사용 금지 | 확인 불가 | 이 브랜치 app 자산 대조 안 함 |
| 78 | A26:4,110 | AI 제안·설계(연구, 일시 보류) | 관찰 경계와 추출 경계 분리, Selection Expression, Dependency Cut Inspector | 보류·범위 밖 | 문서가 보류. 코드 grep 0건(위 12) |
| 79 | AG:80-83 | 운영(옛 범위) | MOCK 우선 / 실제 연동은 Issue #30 이후 계속 | 운영 규칙 | 현재 코드는 실제 연동 다수 — AG 서술 일부 구식(사실 기록) |

## 상태별 개수 (79개)

- 구현됨: 32 (그중 "실제 PC 필요" 병기: 27, 30, 37, 53)
- 부분: 28 (40은 표기 구현·Link 없음이라 부분으로 셈)
- 안 됨: 3 (58, 60, 65)
- 어긋남: 0
- 보류·범위 밖: 5 (33, 38, 48, 74, 78)
- 실제 PC 필요(주 상태): 6 (15, 28, 29, 42, 44, 66)
- 운영 규칙/확인 불가: 5 (1, 2, 75, 77, 79)

## 가장 중요한 문제 (사용자 원문·승인된 결정 중 안 됨/부분, 심각한 순)

1. **TRAJ-01 충실도 라벨이 크게 축소됨** (D:45-46, 승인 "다 승인할게"): Exact/Equivalent/Diverged/재현 불가/미검증 × 출력별 × 시간 구간 + 지표·허용치 대신 `loop/fidelity.ts`는 포착 전체에 2등급('deterministic-mock'/'approximate')뿐. 정직하게 표시는 하지만 승인된 형식이 아님.
2. **CUT-01 Closure 유효성 3단계가 내부 조각엔 없음** (D:43): 외부 조각(`external-fragment.ts`)만 편집/실행/재현 3단계, 내부 `closure.ts`는 runnable 1축. Capture·Evidence 참조 없음.
3. **MAP-02/LOOP-01의 Bridge 자동·고정 지연 기본 없음** (D:67-68): Bridge 노드 종류가 없고, 다른 도메인 직결은 막기만 함. "매체를 건너는 피드백 루프 = 고정 지연 Bridge" 승인 내용 미구현.
4. **CAP-01 전 매체 소급 포착·Selection Expression 없음** (D:57): 포착 기록은 바람·빠르기·구조뿐이고 Selection Expression 코드 0건. BIND-01 "외부 장치 출력 기본 분리(시뮬레이션)"(D:56)와 AI-MOD-01 2단계 실행(미검증 격리→검증됨, D:71)도 코드 미발견.
5. **AI 진입 기능 묶음이 2개뿐** (I33:31-33 사용자 원문, GAP-001 APPROVED): `app/ai-groups.ts`에 '파티클 생성과 움직임'·'오디오 FM 음색' 임시 묶음만. 3D·TD·Blender·Live 등 다른 영역엔 AI 진입 묶음 없음. (배포 시: GAP-044 제3자 저작권 고지 파일 전무.)
