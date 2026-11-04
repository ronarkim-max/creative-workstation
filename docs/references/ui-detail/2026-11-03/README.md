# UI/UX 디테일 레퍼런스 연구 — 2026-11-03

> **2026-11-04 디자인 인계:** 이 연구는 [전면 비주얼 리디자인 정본](./VISUAL_REDESIGN_MASTER_RECORD_20261104.md), [사용자 원본 22장 개별 응용 지도](./REFERENCE_ATLAS_22_20261104.md), [Claude 실행 패킷](./CLAUDE_VISUAL_REDESIGN_BRIEF.md)과 함께 사용한다. 사용자 지시: **기존 배치·작동 시스템은 유지하고 시각 디자인 전체를 교체**. 이전 정적 3안 이미지 생성 결과는 불채택이다. 이미 확정된 팔레트/노브 스타일은 없다.

> **2026-11-03 원본 복구 완료:** 기존 10장을 보존하고 누락 12장을 추가하여 GitHub originals/에 원본 PNG 22장 모두 저장했다. 미업로드 0장. 파일명·크기·SHA-256은 [MANIFEST.md](MANIFEST.md), 복구 근거와 기존 관찰은 [RECOVERY_12.md](RECOVERY_12.md)를 참조한다.


## 상태와 범위
이번 기록은 연구 보존이다. 코드·실행 UI 변경, PR 생성, main 수정/병합을 하지 않는다.
- **APPROVED**: 기존 Result / Structure, 50:50 동시 보기, 도킹·팝업 패널 구조 유지. 인간의 정밀 편집, 다매체 동등성, 결과↔실제 생성 구조 왕복, 독립적인 급진 실험과 의도 중심 발전, 공통 작품 상태·Undo·부분 채택의 원칙 유지.
- **USER-SUPPLIED REFERENCES**: originals/의 사용자 첨부 PNG. 참고 이미지 제출은 개별 색·제품·UI 전체 채택 승인이 아니다.
- **PROPOSED**: 이 문서의 적용 후보, 우선순위, 검증 계획 모두.
- **NOT APPROVED**: 최종 색상·글꼴·노브 형태·발광량·여백 수치.
- 확인 기준: [#7](https://github.com/ronarkim-max/creative-workstation/issues/7)의 최신 인계, [#40](https://github.com/ronarkim-max/creative-workstation/issues/40), main의 DECISIONS_CURRENT / UX_V0_SPEC / ROADMAP_UI. 옛 초안보다 #40의 최신 결정 우선. 기존 구현에 대한 과거 AI의 코드 평가를 이번 실측으로 재포장하지 않는다.

## 원본 보존 완료 — 22장
이전 대화: `6ae7c4ac-fc14-83ee-8e55-fab7be9e82ec` (깃허브 정독 분석).
기존 10장과 추가 복구 12장, 총 22장의 PNG 원본을 이 브랜치 originals/에 보존했다. 미업로드 0장.
추가 12장은 ChatGPT Library의 `creative_workstation_ui_refs_missing12.zip`을 실제 다운로드하여 추출했다. 각 파일명·해상도·bytes·SHA-256이 [복구 원장](RECOVERY_12.md)의 12개 항목과 일치하며 기존 10장은 바이트 그대로 유지했다. 리사이즈·재인코딩·대체 이미지 사용 없음.
[첨부 원장](MANIFEST.md)과 [기계 판독 원장](manifest.json)은 22장 전체 기준이다. 예전 10장만 접근 가능/12장 미업로드 기록은 당시의 상태이며 현재 상태가 아니다.

## 이미지 관찰과 해석의 경계
아래 표는 최초 10장 조사 당시의 관찰 기록이다. 당시 “확보 없음/미확인”은 현재 파일 보존 상태가 아니다. 추가 12장의 관찰·해석은 [RECOVERY_12.md](RECOVERY_12.md)를 함께 읽는다.
스틸 이미지로 움직임, 호버, 드래그 동작, 실행 성능, 실제 제품 기능을 확정하지 않는다. 아래 영문은 눈으로 확인한 화면 문자열이며 상표나 제품 정체를 검증한 것이 아니다.

| 요청한 그룹 | 확인된 원본 | 관찰 / 한계 |
|---|---|---|
| 1. VORTEX / OPTIMAL ENGINE 네트워크·HUD·패널 | 174418, 174423 | VORTEX, LUNA, CONFLICT CHECK, APPROVE / MODIFY / REJECT 등의 문자열. 어두운 바탕, 중앙의 푸른 선·점 관계망, 주변 원형 요소, 작은 패널, 하단 이벤트형 그래프. OPTIMAL ENGINE 문자열은 확보본에서 확인하지 못함 |
| 2. 검은 배경 컬러 모듈러 신시 / 작은 노브·스코프·패치선 | 확보 없음 | 사용자 설명만 보존. 제품명·개별 노브 형태·텍스트·동작은 미확인 |
| 3. AI / 지식 / 메모리 그래프 | 174313, 174322 | Brain, MEMORY LAYER 문자열. 어두운 공간의 여러 색 점 군집과 얇은 연결선, 좌측 탐색·분류 UI(174313). AI 실제 작동이나 의미 관계의 정확성은 이미지로 증명되지 않음 |
| 4. 색분리 거래 / 데이터 모니터 | 174510, 174516, 174522, 174526 | 청록/분홍 묶음, 카드형 수치, 차트·분포·연결선. 174516에서 BULLISH / BEARISH, +3.80%, -0.45%가 보임. 174522는 다색 점·궤적 그래프이지만 라벨이 작아 구체 내용·제품명 보류 |
| 5. COMBFIELD / 육각 플레이그라운드 | 확보 없음 | 사용자 지정 그룹명만 보존. 정확한 이미지 텍스트·제품명 확인 불가 |
| 6. 현대적 오디오 recipe / variation / waveform | 175310, 175316 | Presets, RECIPE COLLECTIONS, Positive Comb, Variations, Phrase builder, Play loop. 왼쪽 분류/목록, 행별 작은 파형·작업 버튼, 오른쪽 파형 블록. 오디오 중심 배치를 전체 워크스테이션 구조로 이식하지 않음 |

**PROPOSED 해석**: 전문 도구의 밀도와 수치 질서를 유지하면서, 관계·흐름·변형 결과 자체를 시각적 정체성으로 활용하는 방향을 연구한다. 네트워크 이미지를 그대로 복제하거나 모든 노드에 발광·스코프를 상시 배치하는 결정은 아니다. 이미지가 화려하다는 사실과 오랜 작업에서 읽기 쉽다는 평가는 별개다.

## 공식 자료 — 확인한 기능과 적용 후보
확인일 2026-11-03. 공식 설명은 선례이며 우리 구현 또는 사용성 개선의 실증이 아니다. 실제 제품 설치·조작 비교는 하지 않았다.

| 선례 / 공식 출처 | 확인한 내용 | Creative Workstation 적용 **PROPOSED** |
|---|---|---|
| [FabFilter Pro-Q 4 display/workflow](https://prod.fabfilter.com/help/pro-q/using/eqdisplay), [parameter popup](https://prod.fabfilter.com/help/pro-q/using/solo) | EQ 점 직접 조작, 더블클릭 값 입력, Tab으로 값 이동; 포인터 근처 파라미터 표시 | Parameter Row와 결과 대상 옆 정밀 팝오버. 직접 조작과 수치 입력이 같은 값에 연결되게 하고 단위·취소·Undo를 일관되게 |
| [Phase Plant / Kilohearts modulation](https://kilohearts.com/docs/modulation) | 소스의 + 선택 → 가능한 대상에 조절기 → 대상 조절기 드래그로 연결·깊이 설정. 연결 상태와 양 표시 | 포트/Mapping 연결 가능 대상 피드백, 연결 뒤 amount 접근. 단순히 케이블을 드래그하는 기능과 같은 것으로 설명하지 않음 |
| [Max Inspector](https://docs.cycling74.com/userguide/inspector/) | Basic / Layout / Recent / All, 속성 필터, 속성 행을 패치로 끌어 attrui 만들기 | 기본·최근 변경·전체·검색 후보. 압축 화면에서도 전체 속성과 직접 편집 경로를 유지 |
| [Houdini Value Ladder](https://www.sidefx.com/docs/houdini/basics/ladder.html) | 가운데 버튼 유지, 상하로 증분 선택·좌우로 값 변경. 슬라이더 고정 범위와 다른 조절 방식 | 좁은 parameter row에서 넓은 수치 범위·미세 조절을 함께 제공. 가운데 버튼 없는 입력 장치의 대체 경로 필요 |
| [TouchDesigner Parameter Mode](https://docs.derivative.ca/Parameter%20Mode) | Constant / Expression / Export / Bind와 활성 모드 표현 | 값의 출처와 편집 가능 여부를 표시. TD 모드를 우리 base/modulation/final과 동일한 데이터 모델로 가정하지 않음 |
| [Bitwig Interactive Help](https://www.bitwig.com/userguide/latest/device_descriptions/), [UI scaling/contrast](https://www.bitwig.com/userguide/latest/the_dashboard/) | F1/Inspector/문맥 메뉴 도움말에 편집 가능한 장치 사본, 크기·대비 설정 | 밀도와 도움말을 함께 설계. 정적 힌트/실제 편집/안전한 예제 사본을 구분 |
| [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh), [editor command menu](https://linear.app/docs/editor) | 주요 작업과 탐색 UI의 시각적 위계, 명령 메뉴 | Panel chrome은 덜 두드러지게, 관련 액션·단축키 위치는 일관되게. 기능 발견 경로를 지우지 않음 |
| [Raycast Action Panel](https://manual.raycast.com/action-panel) | 선택 항목에 맞춘 액션과 키보드 탐색 | 노드·포트·파라미터·Capture에 맞는 문맥 메뉴/명령 검색. 전역과 선택 문맥을 구분 |
| [Cursor review](https://cursor.com/learn/reviewing-testing) | 변경 중 diff 관찰·중단·되돌리기. 이전 /docs/agent/review URL은 이 페이지로 이동 | 변경된 객체·값·의존 변경을 묶어 비교. 특정 파일/라인별 accept UX는 이번 공식 페이지에서 별도 확인하지 않았으며 우리 적용은 후보 |

추가 조사용 공식 링크(전문 재검증 전): [FabFilter knobs](https://prod.fabfilter.com/help/pro-q/using/knobs), [Houdini parameter editor](https://www.sidefx.com/docs/houdini/network/parms.html), [Edit Parameter Interface](https://www.sidefx.com/docs/houdini/ref/windows/edit_parameter_interface.html), [Kilohearts basic usage](https://kilohearts.com/docs/basic_usage). 이 목록의 세부 동작은 이미 검증된 사실로 인용하지 않는다.

## 커뮤니티 의견 — 공식 기능 문서와 분리
정성적 경험담이며 대표 표본·합의·성능 측정이 아니다. 제품 버전과 장비에 따라 다를 수 있다. 비판을 사용자 취향 금지 규칙으로 승격하지 않는다.
- [Plugin UIs/design 불만](https://www.reddit.com/r/audioengineering/comments/1ftj8re/what_annoys_you_most_about_plugin_uisdesign/): 읽기 어려운 기능 명칭·설명, 불필요한 하드웨어 그림자, 원형 마우스 동작 노브에 대한 비판. 반대로 감각적인 이름이 초보자에게 유용하다는 의견도 있다.
- [Plugin GUI question](https://www.reddit.com/r/audioengineering/comments/1msr16g/plugin_gui_question/): 기능 숨김·과도한 단순화·장식적 스큐어모피즘에 반대하는 의견과, 실물형 UI가 즐겁고 유용하다는 의견이 공존한다. 스타일보다 작업 맥락으로 평가할 근거다.
- [Phase Plant 연결 양 끝이 한눈에 안 보임](https://www.reddit.com/r/phaseplant/comments/1spxhio/cant_see_both_the_origin_and_destination_of/): 같은 종류의 생성기가 많을 때 대상 툴팁만으로 구별하기 어렵다는 경험. 우리 후보 검증에는 객체명·경로·양 끝 강조를 포함한다.
- [Bitwig HiDPI plugin 크기](https://www.reddit.com/r/Bitwig/comments/1cpe1mz): 화면 배율과 플러그인 크기가 맞지 않는다는 경험. 실제 Windows 배율에서 작은 조작기 확인 필요.
- 이전 대화의 [Bitwig 6 대비 논평](https://www.reddit.com/r/Bitwig/comments/1nb9ui0/)은 이번 재조회 실패: **미검증 링크**. 대비 악화가 보편적 사실인 것처럼 쓰지 않는다.
- 아이콘 의미 불명, 중첩 팝업, 지나친 숨김, 색/대비 가독성은 요청에서 보존한 **연구 질문**이다. 이 문서에서 개별 발언의 정확한 출처가 복구되지 않은 주장을 실증된 커뮤니티 결론으로 단정하지 않는다.

## 적용 후보와 검증 계획 — 전부 PROPOSED
| 우선 | 대상 | 후보 | 다음 실제 검증 |
|---|---|---|---|
| P0 | 노브·슬라이더·Parameter Row | 이름/단위/현재값/조작기를 정렬, 직접 수치·미세 조절·초기화·취소의 공통 규칙 | 같은 값으로 세 조작 경로 왕복; 한 제스처 Undo; 스크롤 중 오조작; 긴 한글 이름과 큰/작은 값 |
| P0 | 노드·포트 | 평소 필수 정보, 선택/연결 중 양 끝과 호환성 피드백 | 밀집 그래프에서 연결 대상 찾기; 확대율별 hit area; 비호환 사유; 키보드 대체 |
| P0 | Mapping | 연결 위의 작은 객체, 펼치면 범위·곡선·대상·Bridge 정보 | MAP-01/02의 고정 선형 기본 유지; 자동 변환/지연 배지와 직접 수정; AI 요청 전 몰래 변경 없음 |
| P0 | Context Menu / popover | 관련 명령·단축키·검색, 대상 주변 열기 | 가장자리 잘림, Esc/포커스 복귀, hover→팝오버 이동, 중첩 메뉴 없이 핵심 액션 발견 |
| P1 | Inspector 밀도 | 기본/최근/전체/검색, 폭에 따른 행 구성 | 정보 누락 없는 좁은 도킹; Follow/Pinned 유지; 스크롤 위치·선택 보존 |
| P1 | AI 변경 검토 | before/after·변경 원인·범위·의존 변경·Undo 접근 | #40 정책: 작은 변경 즉시, 구조 변경 승인, 급진 실험 즉시/상황별 설정. 모든 변경 강제 사전승인으로 회귀하지 않음 |
| P1 | Capture / Fragment | 포착 피드백, 목록 미리보기, 드래그 재사용, 출처/근거 표시 | CAP-01 소급 포착; 시간 좁히기는 Capture 안에서만. Fragment 종류 고르기 강요 없음; 실제 구조/재구성/추정 구분 |
| P1 | 시각 상태 | 선택·hover·keyboard focus·연결 가능·오류·AI 변경·미검증·gap을 구별 | 색 이외 텍스트/형태 단서; 겹친 상태의 우선순위; 상시 성공 표시로 소음 만들지 않음 |
| P2 | 사용자/AI 생성 조작 UI | 공통 편집 언어와 상태 표현을 재사용 | 생성 UI 자체 직접 편집; 사용자 조작기 임의 교체 없음; 매체별 값 의미에 맞는 조절기 |

다음 단계: 현재 실행 UI에서 동일 작업의 기준 화면·시간·오조작을 확보 → 컴포넌트 수준 시안 비교 → 승인 범위에서 구현 → 실제 Windows desktop/좁은 도킹·배율/핵심 상태 검증. 모바일 지원이 별도 범위로 정해질 때 모바일 확인을 추가한다. 이번에는 구현·브라우저 시제품 검증을 수행하지 않았다.
실패 기준: 읽을 수 있는 값 감소, 발견 경로 소실, 정밀 입력/Undo 손실, 매체 위계 강제, 원본 오염, 실제/추정 혼동, 기존 Result 구조 변경. 단순 화면 면적 절약만으로 성공 판정하지 않는다.

## 저작권·비공개·용량
GitHub 조회에서 저장소 visibility=private 확인. 사용자 요청에 따라 비공개 내부 연구용으로 첨부 원본만 보존한다. 사용자 첨부는 이미지 저작권 소유/재배포 허가 증명이 아니며 원저작자·라이선스는 확인되지 않았다. 원본 내 표기·워터마크를 유지하고 공개 홍보물·배포 자산으로 사용하지 않는다. 향후 저장소 공개 전 해당 이미지의 권한·삭제 및 Git 이력 잔존을 별도로 검토한다.
용량은 manifest의 실제 bytes 합계로 기록. 중복 해시 확인, PNG 재압축/리사이즈 없음, 불필요한 썸네일·웹 검색 이미지·동영상 다운로드 없음. 이번 작은 묶음에 새 LFS 도구/설정은 도입하지 않는다.

## 작업·검토 기록
작성·원본 확인: Codex(Work). Claude 호출·독립 에이전트 리뷰 없음. Aura와 WSL Taste 2.1.5 앱 화면 지침의 가독성·밀도·정직한 상태 표시를 참고했으나 사용자 이미지에 대한 기본 색/발광 금지를 적용하지 않는다. 스타일 추첨·새 화면 제작은 이 보존 작업 범위가 아니다.
최초 검증: 10개 실파일 열람, PNG signature/픽셀 크기/bytes/SHA-256 원장, 업로드 blob hash 및 main 불변 확인. 파일·공식 문서 확인과 실제 상호작용 검증은 구분한다.
잔여: 미확인 제품 정체·권리, 실제 조작 비교, 최종 시각 디자인. 후속 구현 승인 요청이나 main 병합 요청을 만들지 않는다.


후속 원본 복구 검증: 기존 10장의 원격 바이트를 보존하고 누락 12장의 파일명·해상도·bytes·SHA-256을 복구 원장과 대조했다. 최종 22장 전체 해시 원장은 manifest.json을 참조한다. 이번 작업은 원본 보존이며 디자인 승인·시제품 변경이 아니다.
