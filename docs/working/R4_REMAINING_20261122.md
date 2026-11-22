# R4 · Notion 체크리스트 남은 일 조사 (2026-11-22 새벽 · NIGHT-ART-R4 · 가지 `claude/r4-survey`)

> 근거 지시: 사용자 첨부 지시(11-22 00:55) **5절**. 남은 일을 1~6 순서로 나누고, 순서는 창작 기능 영향·심각도·의존성·구현 가능성·검증 가능성으로 정한다.
> 이 문서는 **조사·분류만** 한다. 코드는 고치지 않았다. Notion에는 아무것도 쓰거나 체크하지 않았다. 판정을 "완료"로 바꾼 항목은 없다.
> 기준 코드: `claude/ui-r5` c6345ec(11-22 01:40). 집계 정본은 `R4_TALLY_20261114.md`(139개 수용 조건). 이 문서는 그 위에 11-16~11-22 기록과 Notion·GitHub 상태를 더한 것이다.
> 표시: **VM** = 이 클라우드 VM에서 할 수 있음(Linux · bpy 5.3 · Electron/xvfb · Chromium · libpd wasm · 소프트웨어 GL) · **PC** = 사용자 Windows PC에서 에이전트가 할 수 있음(agent-desktop) · **사람** = 사용자만 가능(귀·눈·승인·자료·장치 뽑기) · **결정** = 사용자 결정 필요.

## 0. 읽은 원문
첨부 지시 전문 · `AGENTS.md` · `PROJECT_VISION.md` · `DECISIONS_CURRENT.md`(11-16~11-21 절 + R4 핵심 우선 11-16 21:59) · `DECISION_REQUESTS.md`(11-18~11-21 절 · 열린 질문 grep) · `USER_ACTION_QUEUE.md` 전문(1~79) · `CURRENT_STATE.md` 맨 위~UX-R5-01 · `TASKS.md` 앞부분 · `STATUS_REGISTRY.md` 앞부분 · `R4_TALLY_20261114.md` 전문 · `R4_REVIEW_CODEX_20261114.md` 전문 · `R4_CODEX_VERIFICATION_20261118.md` 전문 · `R4_LOOP_PROGRESS_20261114.md` 전문 · `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` R4 줄 · GitHub 열린 이슈 목록(REST) · #116·#118·#119 본문 · #7 최근 댓글 3개 · 열린 PR 목록 · Notion 「Renat Table — 필요성·혁신 검증 체크리스트」 전문.
- 한계: `gh issue/pr list`는 GraphQL 403 → REST(`gh api`)로 읽음. `R4_PRECHECK_AUDIT_20261112.md`의 139줄 원문 표는 다시 읽지 않고 TALLY(같은 원문에서 센 표)를 썼다 — 각 작업을 시작할 때 그 항목 원문 줄을 읽어야 한다(READ-STAGE-01).

## 1. 이미 됨 — 다시 만들지 말 것 (근거 한 줄씩)
| 항목 | 상태 | 근거 |
|---|---|---|
| 139개 중 원문 충족 51 · 자동 범위 19(+11-16 CW-501·PK-09 = 21) | 완료(원문/자동 범위) | `R4_TALLY` 1~3절 · 6절(CW-501 PICK-AMBIG-01 · PK-09 PK09-FIX) |
| CW-110 MOCK 예제 → 외부 앱 기반 · MOCK 화면 전부 제거 | 결정 몫 닫힘 | EXTERNAL-BASE-01(11-16) · MOCK-REMOVE-01(11-20) · EXT-RANDOM-01 |
| CW-1002 원리 기록 보관·되살리기 | 결정 몫 닫힘(장시간 실측만 남음) | ARCHIVE-RESTORE-01 · `principle-archive.test.ts` |
| PK-13 식 그림 여러 장(레이어) | 결정 몫 닫힘 | IMAGE-LAYERS-01 · `image-layers.spec.ts` |
| CW-304 ADR-02 ②(유계 반복·WASM) | 넓어짐 · ③은 결정 대기 | `expr-loop.test.ts` 22 |
| CW-302 S1·S2·S3 공통 시간표 · 월드 타임라인 | 코드·시험 완료, 실기기 오차만 남음 | `comp-schedule`·`comp-timeline` 시험 · WORLD-TIME-01/-4 |
| 요청표 56(포트 회복·날 오류·가림·이름) · 58(재생 중 렌더) · 59(최소 창 배치) · 60·61(AI 식 설명 제한·큰 작품 둘레 요약) | 코드 반영 · 56/58은 Windows 4차에서 확인(판정 대기) · 59는 PC 재측정 대기 | `R4_TALLY` 7절 4차 · CURRENT_STATE WIN-MIN-01·AI-LANG-LIMITS-01 |
| #116 1번(근거 ID 콜론) · 2번(58) · 3번(56 중 ①②④⑤) | 코드 반영 | `R4_CODEX_VERIFICATION_20261118.md` 표 · 4차 실측 |
| CW-405 30Hz 화면 | Codex "30Hz 판에 한해 PASS" | `R4_TALLY` 7절 Codex 판정 |
| CW-204·402·403·407 | PASS(PC 도구 · Codex 대조) | `R4_TALLY` 7절 |
| CW-706·707 | 미구현 → 부분(A/B/C 24판 · 사람이 누르는 다시 시도) | `R4_TALLY` 7절 11-17·11-18 |
| 요청표 51(구조 짓기 기본 = Claude Code CLI) | 닫음 | AI-AUTO-PLAN-CLI |
| Notion 체크된 ✅ 항목 전부(원인 사슬·원리 추출·결합·이식·자율 등) | Notion에 이미 체크(실측 링크 있음) | Notion 페이지 각 줄의 실측 링크 |
| 11-21 사용자 요청분(VIEW3D-01/04 · GN/MAT-NODES · WORLD-TIME-01/4 · ARRANGE-01/2 · NO-SOLARPUNK · SPEED-* · KEEP-BUILT · LIVE-BUILD · AUTO-OPEN · TD-TOKEN · BLEND-QUALITY · AI-CHAT) | 구현·시험(대부분 e2e-fake) 끝 · ui-r5에 합침 · 전체 check 273ed16 통과 | CURRENT_STATE "지금" 절 |

## 2. 분류 ① — R4에서 아직 구현되지 않은 핵심 기능
R4 139개 중 "미구현"으로 남은 것은 CW-905·CW-1000·CW-1001(+선택 보류 CW-1100~1105·PD-15)뿐이고 셋 다 결정·사람 몫이다. 그 밖에 R4 범위의 사용자 요청 이슈 중 **착수조차 안 된 핵심 기능**이 둘 있다(#118·#119 — 사용자 11-21 요청, 이슈에 명세).

| ID / 출처 | 남은 것 | 근거 | 창작 영향 · 심각도 | 의존성 | 가능 | 검증 방법 |
|---|---|---|---|---|---|---|
| **#119-A** [이슈](https://github.com/ronarkim-max/creative-workstation/issues/119) 지연 계측 사건 짝짓기 | 입력/예약 → 송신 → 수신·적용 → 계산 완료 → 표시를 같은 사건 ID로 잇고 증거 등급(송신/수신/적용/관찰) 구분 | 코드에 흔적 없음(`git log`·CURRENT_STATE에 #119 작업 없음) · `loop/latency.ts`·`meshTrace`·`ClockMap` 재사용 대상 | 높음 — 실시간 퍼포먼스·작품의 소리↔빛 고리(지시 2절 실전 검증 3·7번)의 근거 | 없음(먼저 할 것) | **VM**: 내장 Blender·앱 안 Pd·loopback까지 · **PC**: TD·Max 구간 | 단위(사건 짝·시계 변환) + 진짜 bpy 종단 p50/p95 · PC에서 같은 씬 전후 |
| **#119-B** 포트 호환성 계약 확장 | `ExternalBinding`·`adapter-caps.ts`에 대상·읽기/쓰기·단위·예약/적용 확인 가능 여부 · 다시 열 때 같은 대상 재연결(안정 ID 우선, 모호하면 미해결로 표시) | 이슈 B절 · `adapter-caps.test.ts`가 원본 대조 틀 | 높음 — 저장·재열기 뒤 조용히 다른 대상에 쓰지 않음(원본 보호) | #119-A와 병렬 가능 | **VM**(Blender·Pd·fake TD/Max) · PC 확인 | 원본 대조 시험 + 저장·재열기 e2e |
| **#119-C** 다단 연결·예약 실행 실앱 | 여러 앱을 거치는 신호 흐름 편집·검증 | 이슈 본문 | 높음(작품 고리 4) | A·B · 요청표 55(TD 다리) | **PC** | 실앱 다단 경로 왕복 |
| **#118** [이슈](https://github.com/ronarkim-max/creative-workstation/issues/118) 내장 WebGPU 입자 1만 | 묶인 앱 GPU 가능 여부 → 점 밀어내기 힘 CPU 기준식 + GPU 같은 규칙 대조 → 구조 보기 편집 · 결과 보기 · Undo · 시간축 | 코드에 흔적 없음 · 기존 CPU 상한 2,000(`loop/particles.ts`) | 중~높음 — 새 표현 규모(1만 인스턴스) | 1단계(묶인 Electron의 `navigator.gpu`)는 PC 하드웨어 필요 | CPU 기준·대조 틀·그래프 연결은 **VM**(소프트웨어 WebGPU가 되는지 먼저 확인 — 안 되면 GPU 몫은 PC) · 1만 실측 **PC** | CPU↔GPU 같은 seed 수치 대조 · PC FPS·프레임 드롭 |
| CW-905 특수 컨트롤 실험 | 설계 자체 | `R4_TALLY` 4절 [결정] | 중 | 기능 결정 | **결정** | — |
| CW-1000 · CW-1001 | 기존 도구와 공정 비교 · 세 분야 수용 시나리오 | `R4_TALLY` 4절 [사용자] | 높음(제품 판정) | 사람 세션 | **사람** | Notion 16·17절과 같은 것 |

## 3. 분류 ② — 구현됐지만 검증 실패·수용 조건 미충족
### 3-1. 판정 FAIL 또는 독립 검토 FAIL이 남은 것
| ID | 남은 것 | 근거 | 영향 · 심각도 | 의존 | 가능 | 검증 |
|---|---|---|---|---|---|---|
| CW-906 · PK-19 | 4차 도구 FAIL(새 기준 · 최소 창 구조 보기 2건) → WIN-MIN-01 배치 고침 뒤 **PC 재측정 안 함** · 점검기의 남은 맹점 둘(굽은 선은 9점 중 한 점만 닿아도 통과 · 단추는 가운데 한 점만 봄 — **11-22 보강, 8번 상태**) · `keyboardAll` 사람 칸 | `R4_TALLY` 7절 판정 정리 · CURRENT_STATE WIN-MIN-01 | 중(조작에 못 닿음 = 직접 편집 자유) | 새 실행본(요청표 79 뒤) | 점검기 보강 **VM** · 재측정 **PC** · keyboardAll·2시간·두 모니터 **사람** | `pk19-access.spec.ts` + `win-probe.ts` 같은 규칙 · PC `win-kit` |
| CW-207 | 4차 도구 NEEDS-MANUAL(회복 0.6~2초 확인) — Codex 앞 판 FAIL을 아직 새 판정으로 닫지 않음 · TD 실제 그림 수신 | `R4_TALLY` 7절 | 중 | 요청표 55(TD) | **PC** + 사람 칸 2 | win-kit `port.ps1` |
| CW-105 | 도구 FAIL = 전제 불충족(TD 미연결) | 같음 | 중(TD 그림 방향·색·알파) | 55 | **PC** | device-kit |
| PK-04 | Codex 4차 FAIL 뒤 5·6차 고침 — **Codex 재판정 안 받음** · TD·Max·Live 쓰기 수락 기록 없음(Blender 38/38만) | `R4_REVIEW_CODEX` 5차 · `R4_TALLY` 4차 | 높음(계산 주인의 정직한 표시) | 55·요청표 29 | Codex 재검토 **VM/PC 상담** · 실측 **PC** | 어댑터 표 대 실제 호출 |
| CW-903 | Codex 4차 FAIL — Mapping 편집 즉시 반영·TD 값 칸 범위 없음·CSS 중복 | `R4_REVIEW_CODEX` 4차 | 낮~중 | "CW-902 디자인 승인 뒤"로 묶었으나 **디자인 5차는 11-20 승인됨(UX-R5-01)** → 막힘 풀렸을 수 있음 → **11-22 풀림 확인 · Mapping·TD 값 칸 고침(8번 상태)** | **VM** | 숫자 칸 뜻 통일 시험 확장 |
| CW-601 · 자유 JS 다시 계산 · CW-407 · CW-309 · CW-402 · CW-506 | Codex PASS-조건부 — 조건이 사람·장치 몫 | `R4_REVIEW_CODEX` | 낮음 | — | 사람·PC | — |

### 3-2. 부분 완료 — 남은 것이 기기·모델·자료(코드로 닫을 수 없는 것이 대부분)
`R4_TALLY` 4절의 67줄이 정본. 11-22 기준으로 **VM에서 넓힐 수 있는 것**만 골라 적는다(나머지는 4절 표 그대로 · 7절 PC 판정 대기).
| ID | VM에서 할 수 있는 남은 몫 | 근거 |
|---|---|---|
| PK-06 | ~~외부 Blender 다리 쪽 진짜 bpy~~ **11-22 VM 몫 완료(`claude/pk06`)**: 진짜 bpy 5.3 위 다리 코드로 같은 정답표 18/24 → 결함 둘 고쳐 24/24(인스턴스 주인 `.parent` · 장면 밖 컬렉션 원본) · 남은 것: PC 실제 뷰포트 클릭 | `R4_TALLY` 4절 PK-06 · TRACE-20261118 |
| PK-18 | "짓는 도중" 끊김 시점 맞추기(평가 2ms라 못 맞춤) — 진짜 bpy 사이드카에 느린 짓기를 넣어 재현 | 7절 판정 정리 |
| PK-02 | 새 장·장면 바꾸기 뒤 그림·구조 — 내장 Blender 길은 VM 진짜 종단으로 가능 | 7절 |
| CW-706 B · TEST 01~04 | 원문 TEST는 실제 TD·Max·Blender 짓기 — **Blender 몫(TEST 03)은 VM 진짜 bpy로** 가능, TD·Max는 PC | 7절 11-18 AI 2차 |
| PK-12 | 실제 앱 화면에서 고른 소리·그림 증거 묶음 → 실제 모델: 구독 CLI가 VM에 없음 → **PC** | 7절 |
| CW-1002 · CW-407 · CW-108 등 장시간 | 장시간 실측은 실기기 | 4절 |

### 3-3. 시험 흔들림·회귀(검사 신뢰도)
| ID | 남은 것 | 근거 | 가능 |
|---|---|---|---|
| MusicTransport 갱신 폭주(React #185) | 부하 때 `blend-embed-real` #112에서 음악 '정지'를 못 누름 — **제품 결함 가능성**(시험 탓으로 확정 안 됨) | CURRENT_STATE BLEND-QUALITY-01 남은 것 · GN-NODES-01 | **VM** |
| CHAIN-01 · TRACE-01 부하 실패 | 단독 통과·부하 실패 · TRACE-01은 11-22에 진짜 회귀 하나(STREAM-FOLD-01)를 잡아냈음 → 나머지 흔들림도 같은 종류일 수 있음 | CURRENT_STATE "지금" · NO-SOLARPUNK-01 검사 | **VM**(조용한 기계 조건 재현) |
| 묶인 앱(Electron) 묶음 | #116 4번 "#113 실제 Electron 89개" — ui-r5에서 최근 실행 기록 없음(전체 check는 "실제 exe 4 건너뜀") | `R4_CODEX_VERIFICATION` 검사 절 · CURRENT_STATE 6줄 | **VM**(xvfb Electron은 진짜 종단에서 이미 씀) |
| 새 시험 짓기(probe-build) | 실제 앱에서 한 번도 안 돌림 | 요청표 78 | **PC** |

## 4. 분류 ③ — Notion 체크리스트 미완료 항목
페이지: [Renat Table — 필요성·혁신 검증 체크리스트](https://app.notion.com/p/41bb6c3b1e5b81aaac0ffa4bc16a75ef) (마지막 편집 11-19 17:34 · 기준 소스 a44b9e3 — **11-20~22 작업은 반영 안 됨**). 접근: 읽기 성공(검색·전문 fetch). 쓰기·체크 안 함.
같은 워크스페이스에서 "개발 체크리스트"·"Renat Table"·"Creative Workstation 개발"로 찾았을 때 Renat Table 체크리스트는 이 한 장뿐이었다.

| Notion 줄 | 지금 상태 | 11-20~22 사이 생긴 근거(체크 근거 아님) | 남은 것 | 가능 |
|---|---|---|---|---|
| P0-1 외부 프로젝트와 작품 대응 저장 🟡 | 분석 사본·경로 기록 | — | 네 앱 프로젝트 재개 | PC |
| P0-1 우리 프로젝트 하나로 Max·TD·Blender·Ableton 작업 상태 모두 복구 ⚪ | — | 내장 Blender·앱 안 Pd·편곡·타임라인은 작품 파일 안에 있음(각각 저장·재열기 시험) | **내장 쪽 전부를 한 작품으로 저장 → 앱 종료 → 재실행 → 같은 결과**를 한 시험으로 묶은 적 없음 · 외부 TD·Max·Live | 내장 몫 **VM** · 외부 몫 PC |
| P0-1 장기 작품 다음 날 모든 외부 상태까지 이어 작업 ⚪ | — | — | 실작품 + 외부 앱 | PC·사람 |
| P0-3 외부 앱 직접 변경의 양방향 반영 🟡 | Blender 9/19 종류 | GN-NODES·MAT-NODES로 우리 쪽 편집 종류는 늘었음 — **Blender 쪽에서 사람이 한 편집의 반영 종류는 다시 안 잼** | 거절 10종류 중 넓힐 것 | **VM**(진짜 bpy) |
| P0-3 네 앱 동시 한 작품 🟡 | Max·Pd·Blender 3/4(P13) · TD 없음 · Live 없음 | ART-TIDEWELL 진행 중 | TD(요청표 55) · Live 세트(12) | PC·사람 |
| P0-3 고유 노드·장치 임의 구조 손실 없이 ⚪ | — | MAT-NODES '하지 않은 것'(색 램프·이미지·숫자 설정·안쪽 그룹) | 같음 | 일부 **VM** |
| P0-4 앱을 가로지르는 변경을 한 작업으로 🟡 · 실패 시 앞선 앱까지 자동 복구 🟡 | TXN-GROUP-01 124판(TD·Max·Live·바깥 Blender는 대역) | — | 실앱 TD·Max·Live | PC |
| P0-4 네 앱 전체 상태 한 번의 Undo ⚪ · 외부 앱 자체 Undo 통합 ⚪ | — | — | 설계 — 외부 앱 자체 Undo와의 통합은 **새 기능 결정**일 수 있음 | 결정 |
| P0-5 TD ±20ms 실측 🟡 | 코드 있음 | — | 요청표 50 | PC |
| P0-5 네 앱이 같은 재생·정지·이동·반복 ⚪ | — | **WORLD-TIME-01/4가 구현**(TD·Max는 '보냄'까지, 내장 Blender·Pd는 앱 안) — e2e-fake·진짜 UDP·진짜 libpd까지 | 실앱 수신 확인(요청표 76) | PC |
| P0-5 외부 앱별 지연 자동 측정·보정 ⚪ | — | — | **#119-A와 같은 일** | VM+PC |
| P0-5 장시간 드리프트 없음 ⚪ | — | Windows 20분 내장 Blender 재생 0 놓침(11-18) | 외부 앱 포함 장시간 | PC |
| P0-7 부분 적용 자동 전체 복구 🟡 · 반복적으로 죽는 앱 장시간 ⚪ | — | — | 실앱 · 장시간 | PC |
| P1-13 고유 전문 기능 임의 깊이 🟡 · 모든 직접 수정 손실 없는 왕복 ⚪ | — | GN·재질 노드 그래프(11-21) | MAT-NODES·VIEW3D-04 '안 한 것' | 일부 **VM** |
| P1-14 세부 수정 때 정확한 객체·화면 자동 열기 🟡 · 맥락 복귀 🟡 · OS 창 관리 ⚪ | — | APP-RUN 뒤에서 켜기·AUTO-OPEN-01 | 실앱 | PC |
| P2 AI가 전체 구조·모든 외부 앱 상태 읽기 🟡 | 상한 안 15/15 | **AI-GRAPH-FIT-01**(60,000자 넘으면 둘레 요약 — 11-18 밤) | 큰 작품에서 다시 재기 · 실제 외부 앱 상태로 재기 | 큰 작품 재기는 **VM 불가(구독 CLI 없음)** → PC |
| 16 최초 연결 시간 · 앱 전환 횟수 · 오류 원인 찾는 시간 · 전체 상태 복원 시간 ⚪ | — | — | 같은 과제로 두 방식 측정 — 연결·복원 시간은 에이전트가 PC에서 잴 수 있음 · 사람 작업 시간은 사람 | PC·사람 |
| 16 시도하지 않았을 연결 · 인지 부담·재사용 의향 ⚪ | — | — | 사람 기록 | 사람 |
| 17 실제 창작자 검증 전부 ⚪/🔵 | — | — | 숙련자 5명 · 사용자 최종 승인 | 사람 |
| 혁신 문턱: 하나의 상태·전체 Undo · 경계 넘는 전체 원인 추적 · 숙련자 재선택 | — | 원인 사슬은 르네트↔내장 Blender까지(CHAIN-01) | TD·Max·Live 경계 · 사람 | PC·사람 |

- **Notion 갱신 후보(체크 아님 — 주 세션이 근거를 확인한 뒤에만):** P0-5 "네 앱 같은 재생·정지·이동·반복"과 P2 "AI 전체 구조 읽기"의 🟡/⚪ 설명 줄에 11-18 밤·11-21 구현 사실(WORLD-TIME-01/4 · AI-GRAPH-FIT-01)을 적을 수 있음. 실기기 확인 전이므로 체크 표시는 바꾸지 않는 것이 체크리스트 규칙(머리말 callout)에 맞음.

## 5. 분류 ④ — 실전 작품에서 드러날 구조적 한계
(지시대로 비워 둠 — ART-TIDEWELL-01 「조수정」 진행 결과가 나오면 채운다. 미리 보이는 후보: 작품 고리 4 "TD → 앱 값 길" — `ARTWORK_TIDEWELL_20261122.md` 3절이 스스로 적어 둠.)

## 6. 분류 ⑤ — 성능·안정성·프로그램 간 호환
| ID | 남은 것 | 근거 | 영향 | 가능 |
|---|---|---|---|---|
| STAB-MUSIC-185 (새 이름 — 위 3-3) | MusicTransport 갱신 폭주 재현·원인 | CURRENT_STATE | 높음(재생 중 정지 못 누름 = 퍼포먼스 사고) | **VM** |
| STAB-REAL-E2E (새 이름) | CHAIN-01·TRACE-01 부하 흔들림 원인 — **고침 11-22 FLAKY-CHAIN**(BAR-STILL-01 제품 결함 + 시험 2) · 11-23 지금 HEAD에서 부하 중 2/2 다시 통과 | CURRENT_STATE "지금" | 중(검사 신뢰도) | **VM** |
| CW-405 60Hz 이상 화면 | 미측정 | Codex 판정 | 중 | PC(다른 모니터) |
| #119-A 실측 지연 | 위 ① | — | 높음 | VM+PC |
| VIEW3D-04 부모·자식 함께 고름 → 자식 두 번 움직임 | DECISIONS_CURRENT VIEW3D-04 '안 한 것'에 적힌 **정확성 결함** | 중(직접 편집 정밀도) | **VM**(진짜 bpy) — 고침 11-22 FIX-MULTI-LANE |
| WORLD-LANE-TOUCH 남은 곳 | 장면 막대·XY·AI 값 바꾸기로 잡힌 값을 고치면 점이 안 생겨 레인이 손 값을 덮음(고친 것이 말없이 사라짐) — 세 곳 고침 11-22 FIX-MULTI-LANE · 남은 셋도 11-23 LANE-TOUCH-REST(사용자 11-23 08:12 확정 — ASSUMPTION 아님) · 남음: Blender '순간' 두 단추 | DECISIONS_CURRENT WORLD-TIME-4 | 중(사람 편집이 소리 없이 무효) | **VM** — 단 WORLD-LANE-TOUCH 자체가 사용자 확인 전 ASSUMPTION |
| SPEED-PAR-01 바깥 앱 되돌리기 | ~~마지막 부름 것만 되돌림~~ **고침 11-22 PC-CARD-01**(본래 + 프로그램별 부름 모두 — CURRENT_STATE 331줄 근처) | CURRENT_STATE SPEED-PAR-01 | 중(원본·되돌리기) | 설계 VM · 확인 PC |
| AI-SHOW-BLEND: AI가 MCP로 장면을 직접 고친 것(blender_execute_code)이 작품 편집 기록에 안 남음 | 다시 열면 사라짐 — **고침 11-22 AI-BLEND-KEEP-01(`claude/fix-ai-blend-keep`)**: 부름 끝에 새 앱 관리 사본으로 떠 둬 작품에 한 칸(진짜 bpy·진짜 Electron 종단 통과) · 남은 것: ui-r5 합침·전체 check·PC | TASKS "Claude — 지금" | 높음(AI 작업 결과 손실 · 공통 상태) | **VM**(진짜 bpy 사이드카) — 코드로(사전 구두 승인) |
| 저장 직후 종료 · 강제 종료 | 다운로드 시작 통지 전 종료·강제 종료는 보호 범위 밖 | `R4_CODEX_VERIFICATION` | 중 | 설계 VM · 실측 PC |
| CW-203·107 사람 칸 · CW-108·401·404·406·PD-12 청취·장치 | 요청표 52·53 | 7절 | — | 사람 |

## 7. 분류 ⑥ — 그 밖의 핵심
| ID | 남은 것 | 근거 | 가능 |
|---|---|---|---|
| MAT-NODES-01 '하지 않은 것' | 숫자·참거짓 노드 설정 · 색 램프·곡선 · 이미지 고르기 · 안쪽 그룹 편집 · 월드 노드 · 재질 새로 만들기 · Principled 상자 접기 | DECISIONS_CURRENT MAT-NODES-01 | **VM**(진짜 bpy) |
| VIEW3D-04 '안 한 것' | 상자 고르기(B) · 회전 중심 · 지역/전역 축 · 눈금 맞춤 · 숫자 입력 | 같음 VIEW3D-04 | **VM** |
| ARRANGE-01/2 '안 한 것' | 여러 클립 다른 트랙으로 같이 옮기기 · 여러 클립 복제 · 클립 이름 · 편곡 레인 확대 보기 | CURRENT_STATE ARRANGE-2 | **VM** |
| WORLD-TIME '안 된 것' | 편곡 구간과 타임라인 구간 합치기 · 샘플 단위 이음매 · 결과 계산 시계 묶기 | WORLD-TIME-01/4 | **VM**(설계 선택은 ASSUMPTION 기록) |
| CARDINAL 엔진 · 라이선스 | 앱 LICENSE·GPL 정리(요청표 65) | DECISIONS_CURRENT CARDINAL-01 | 결정(변호사) |
| 열린 Draft PR 정리 | #4(draft 아님 · 10-31 자동 PR) 등 50여 개 — 닫을지는 사용자 결정 | `gh api pulls` | 결정 |

## 8. 사용자만 할 수 있는 것(묶음 — 요청표 번호)
- **지금 막고 있는 것:** 79 Renat Table 닫기(P29+ 설치 → PC 확인 전부가 여기에 걸림) · 55 TD 다리 한 줄(CW-103·105·207의 TD 몫·PK-04·50·56③·#119-C·작품 고리 3·4).
- **귀·눈:** 13·20·32·34·39·45·53·73·75·77(청취 · 실제 GPU 화질 · 시퀀서 표시).
- **장치:** 53(오디오·MIDI·마이크 뽑기/꽂기 · 실제 MIDI 폭주) · CW-405 다른 주사율 모니터.
- **자료:** 10·23(직접 만든 .blend/.toe/.maxpat) · 12(Live 빈 세트 + CW Bridge) · 42(라우터 평가 문장).
- **사람 칸:** 52(win-kit 11칸 — 2시간 사용·두 모니터·keyboardAll 포함) · 14(UAT 1~2시간 × 2 — PD-06·PK-10·PK-11·CW-607·806·1001) · CW-1000·1004 · Notion 16·17절.
- **승인·결정:** 960×700 최소 창(WIN-MIN-01 ASSUMPTION) · 57(GPL 고지 · Blender 없는 PC) · 65(앱 GPL 라이선스 — 변호사) · ADR-02 ③ · 62(11-18 새 칸 낱말) · WORLD-LANE-TOUCH(DECISION_REQUESTS) · 63(알림 모음 — 보류) · CW-905 · main 병합.
- **설치·비용:** 43(재료 모델 GPU·라이선스) · 47(CLAP) · 15·37(GitHub 릴리즈 — 이 세션 403).

## 9. 권장 순서(상위 10 — 안정화 먼저, VM 가능한 것 우선, PC 몫은 79가 풀리면 묶어서)
| 순 | 작업 | 분류 | 왜 이 자리 | 가능 |
|---|---|---|---|---|
| 1 | **STAB-MUSIC-185** MusicTransport 갱신 폭주 재현·원인 → 코드로 고침(FIX-OR-FEATURE-01: 있는 기능의 결함 — 재현·원인은 먼저, 고침은 요청표에 "코드로" 권장 기록) | ⑤ | 작품 공연 중 정지 못 누름은 실전 작품(지시 2절)에 직접 닿는 최악 결함 · 새 기능보다 안정화 우선(지시 5절 끝) | VM |
| 2 | **STAB-REAL-E2E** CHAIN-01·TRACE-01 부하 흔들림 원인(진짜 회귀를 숨길 수 있음 — 11-22에 하나 찾음) + 묶인 Electron 묶음(#116 4번) 한 번 | ②/⑤ | 이후 모든 작업의 검사 근거 | VM |
| 3 | **#119-A** 지연 사건 짝짓기 · 증거 등급(내장 Blender·Pd·loopback) — **부분 완료(11-22 `claude/i119-latency-ports`)**: 장부·증거 등급·VM 실측 끝 · Windows·TD·Max 실측 미검증(요청표 82) · `I119_LATENCY_PORTS_20261122.md` | ① | 사용자 요청 핵심 기능 · Notion P0-5 '지연 자동 측정' · 작품 실시간 고리 | VM(+PC 몫 나중) |
| 4 | **#119-B** 포트 계약 확장 · 다시 열 때 같은 대상 재연결(모호하면 미해결) — **부분 완료(11-22 `claude/i119-latency-ports`)**: 포트 한 표·계약·그물/내장 Blender 재연결 끝 · 다리 쪽 안정 ID·바로 다시 고르기 단추 남음 | ① | 저장·재열기 안전(원본 보호) · 3과 병렬 | VM |
| 5 | **AI MCP 장면 편집이 작품 기록에 안 남는 문제** 재현(진짜 bpy) → 요청표에 코드/기능 물음 — **부분 완료(11-22 `claude/fix-ai-blend-keep`, AI-BLEND-KEEP-01)**: 재현·원인 확정 · 코드로 고침(사전 구두 승인) · 단위·e2e·진짜 bpy·진짜 Electron 종단 통과 · 남은 것: ui-r5 합침·전체 검사·PC(진짜 Claude) · 사이드카가 짓는 도중 죽으면 그때까지의 MCP 고침은 여전히 잃음(CURRENT_STATE AI-BLEND-KEEP-01) | ⑤ | AI 작업 결과가 다시 열면 사라짐 = 공통 상태·원본 원칙 위반 | VM(재현) · 결정 |
| 6 | **Notion P0-1 내장 몫 "한 작품 저장 → 종료 → 재실행 → 같은 결과"** 진짜 종단 하나(내장 Blender + Pd + 편곡 + 타임라인 레인 + 레이어) — **대부분 됨: ART-TIDEWELL-01 진짜 종단 E7**(Blender·Pd·편곡·잇기·레인 저장 → 종료 → 다시 켜 열기 → 바이트 같음) · 그림 레이어는 그 시험에 없음 | ③ | 지시 2절 실전 검증 8번과 같음 · 체크리스트 줄의 내장 몫 근거 | VM |
| 7 | **VIEW3D-04 부모·자식 이중 적용** 고침(진짜 bpy 시험) + WORLD-LANE-TOUCH 남은 세 곳(장면 막대·XY·AI 값)에서 손 편집이 말없이 무효가 되는 것 — **부분 완료(11-22 `claude/fix-multi-lane`)**: 둘 다 코드로 고침·단위·e2e·진짜 bpy 통과 · 남은 것: ui-r5 합침·전체 검사·PC · 버전 가져오기·실험 채택·박자 적용 길(CURRENT_STATE FIX-MULTI-LANE) → **11-23 고침(`claude/notion-r4` LANE-TOUCH-REST)**: 박자 적용 두 길·버전 가져오기·GN 노출 입력 막대 · 실험 채택은 이미 됨(시험 확인) · 남음: Blender '순간' 두 단추·PC | ⑤ | 직접 편집 정밀도 · 결함이 이미 문서에 적혀 있음 | VM |
| 8 | **CW-906 점검기 맹점 둘** 보강(선 위 누를 수 있는 길이 비율 · 사각형 여러 점) → 새 실행본으로 PC 재측정 준비 · CW-903 남은 차이(디자인 5차 승인으로 막힘 풀렸는지 확인) | ② | FAIL 판정 둘을 정직하게 닫는 길 | VM(+PC 재측정) · **상태(11-22 `claude/cw906-checker`): VM 몫 끝** — 맹점 둘 증명(옛 점검기 3/4 실패)·보강(REACH-RATIO-01 절반 이상) · 새로 잡힌 제품 배치 결함 둘 고침 · CW-903 막힘 풀림(UX-R5-01) → Mapping·TD 값 칸 공통 숫자 칸 · 남음: PC 재측정(요청표 84) · CSS 중복(디자인 확인과) |
| 9 | **#118 1~2단계**: 소프트웨어 WebGPU 가능 여부 확인 → CPU 기준 '점 밀어내기' 규칙 + CPU↔GPU 대조 틀 · 그래프·Undo 연결(1만 실측은 PC) — **부분 완료(11-22 `claude/i118-particles`)**: 1단계(VM은 `--enable-unsafe-webgpu`일 때만 SwiftShader) · 2단계(CPU 기준·WGSL·대조 차 0 · CPU 대체 글) 끝 · **3단계 VM 몫 부분 완료(11-23 `claude/i118-step3`)**: 노드(값·조절 입력·inside 출력) · 결과 화면 GPU/CPU 그리기 · 실행 취소·저장·월드 레인 · 늦은 답·세대·손실·해제 — 남은 것: 결과에서 입자 고르기 · 상태 포착·재생 · 오디오 전후 · Windows 1만 실측(요청표 83) · `I118_PARTICLES_20261122.md` 6절 | ① | 새 표현 규모 · 사용자 요청 | VM 일부 · PC |
| 10 | **PC 묶음(79 해제 뒤 한 번에)**: P29+ 설치 → CW-906·PK-19 재측정 · probe-build(78) · WORLD-TIME 수신(76) · PK-06/PK-02 외부 Blender · CW-706 TEST 01~04 · PK-12 실제 화면 · 55가 되면 CW-103·105·207·PK-04·50 | ②/③ | 대부분의 남은 판정이 여기서만 닫힘 | PC(+사람 칸) |

그다음: MAT-NODES·VIEW3D·ARRANGE '안 한 것'(⑥ · VM) · PK-06 외부 다리 정답표(VM) · Notion 16절 연결·복원 시간 측정(PC).

- 중복 방지 메모: CW-501·PK-09·CW-110·CW-1002 정책·IMAGE-LAYERS·요청표 51·56·58·59·60·61은 이미 코드에 있음 — 다시 만들지 말고 PC 재측정만. CW-302는 S1~S3 끝, 남은 것은 실기기 오차와 Link(S4 · 별도 승인).

**Philosophy fit:** 조사 문서라 창작 행위를 늘리거나 줄인 것 없음. 순서를 정할 때 "편의 vs 새 창작 가능성"·직접 편집 자유(1·5·7)·원본·되돌리기(4·5·6)·정직한 추출(2·3·8)을 기준으로 삼았고, 실기기·사람 확인이 남은 것을 완료로 올리지 않았다.
**Implemented by** Claude(조사 서브 작업) · **Reviewed by** 없음(독립 검토 전) · **Verified with** 문서·GitHub REST·Notion 읽기만(시험 안 돌림) · **Remaining risks** R4 원문 139줄을 다시 읽지 않고 TALLY에 기댐 · Notion 페이지가 11-19 기준 · **Approval pending** 위 8절 · **사용자 다음 행동** 79(앱 닫기) · 55(TD 한 줄).
