# FINAL-COMPLETION 전수조사 — A. 프로그램·엔진 통합 · F. 작품 상태·데이터 관리 (2026-11-26)

- 조사자: 전수조사 에이전트(A·F) · 가지 `claude/ui-r5` HEAD d7d715f3 · **제품 코드·문서 안 고침**(이 파일만 씀).
- 읽은 원문(READ-STAGE-01): FINAL_COMPLETION_DIRECTIVE.txt 전문 · SURVEY_COMMON.md · AGENTS.md·CLAUDE.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY · CONTINUOUS_CREATIVE_DESIGN_CHARTER(전문) → CORE_REMAINING_DEV_GUIDE(전문) · CORE_GUIDE_STATUS P0-01~03 · R4_REMAINING 1~9절 · DECISION_REQUESTS 11-25~11-26 절 · HANDOFF_20261126_0915 · ART_INTERPLAY_20261125 전문 · CURRENT_STATE 맨 위~STIME-01 절 · USER_ACTION_QUEUE 12·50·55·76·80·82·86~101 줄 · **Notion 체크리스트 전문(fetch 성공, 마지막 편집 11-21 22:37)** · GitHub 열린 이슈/PR(REST).
- 읽은 코드: `app/undo-group.ts` · `loop/external-group.ts` · `app/external-group.ts` · `app/external-tx.ts` · `model/ext-state.ts` · `loop/ext-state.ts` · `loop/one-graph.ts`·`one-graph-edit.ts` · `loop/mesh.ts`·`mesh-chain.ts` · `loop/lat-comp.ts` · `app/sched-audio.ts` · `desktop/pd-bridge.cjs`·`renderer-crash.cjs`·`autosave-disk.cjs` · `npm run arch`.
- 이번에 직접 돌린 시험(모두 통과):
  - 단위 31파일 226개(undo-group·external-group·external-transaction·ext-state 셋·recovery 넷·world-clock(-run)·lat-comp(-run)·latency-events·mesh·mesh-runner·mesh-chain·mesh-embed·one-graph(-ui)·adapter-caps·td-back(-run)·external-history·external-tx·external-edits·external-undo-unknown·external-build-undo·history) + 7파일 59개(stime·comp-schedule·sched-audio·world-lanes·world-lane-touch·route-undo·causal-external).
  - 데스크톱 node 10파일 51개(renderer-crash·autosave-disk·max-reattach·live-reattach·td-back·bridges·save-download·bridge-home·route-undo-value·pd-app-tx).
  - e2e(가짜 다리) 14개: undo-group 2 · crash-recovery · one-graph · i119-chain · i119-reopen 2 · stime-loop · ext-state 2(EXT-STATE·EXT-RESTORE) · world-timeline 4.
  - **진짜 엔진 e2e 2개**(Electron 45 + bpy 5.3 + libpd wasm, xvfb): `artwork-interplay-real`(면적 48값·Pd 44값·시퀀서 UDP pulse 48·놓침 0 · 실행 취소 뒤 = 원본 바이트 · 다시 열기 같음) · `i119-chain-real`(진짜 bpy 면적 → Max 계산 → 받기 → 보내기 같은 사건). 참고: VM에서 그물 `lastRttMs 1124`(부하 — 지연 판정 근거로 쓰지 않음).

## 1. 영역 요약

- **지금 실제로 되는 것:** 앱 안 Blender(bpy 사이드카)·앱 안 Pd(libpd wasm)·시퀀서/편곡·월드 타임라인은 한 작품 파일 안에서 서로 움직이고, 저장→종료→다시 열기·실행 취소가 바이트까지 같다(VM 진짜 종단 + **PC P55 INTERPLAY 4고리 PASS** — Blender↔Pd↔TD↔시퀀서). 진짜 TD·Max는 값 보내기/받기·월드 박 수신·지연 왕복 측정(TD p50 7.6 ms · Max 1.3 ms)까지 PC에서 확인됨. 여러 앱 값 묶음 = 화면 실행 취소 한 칸(UNDO-GROUP-01), 강제 종료·렌더러 죽음 복구, 디스크 자동 저장, 바깥 앱 "우리 몫" 작품 파일 저장·차이 보고 고르기 복원이 코드·VM 시험까지 있음.
- **가장 큰 구멍 1 — 바깥 앱(TD·Max·Live)의 "구조"는 앱에서 편집·저장·되돌리기가 안 된다:** 하나로 그래프에서 TD·Max 안쪽 선은 보기만(`NO_WIRE_EDIT`), 작품 파일은 우리가 보낸 값·꽂은 조각·지은 것 + 구조 사본만 담고 .toe/.maxpat/.als 전체 상태는 없음, 외부 앱 자체 Undo 통합 0. → "네 앱 전체 상태 한 번의 Undo/복원"(Notion 혁신 문턱 1)은 미달.
- **구멍 2 — PC 실기기 확인이 쌓여 있음:** UNDO-GROUP·EXT-STATE/RESTORE·CRASH-REC·AUTOSAVE-DISK·EXT-EDIT-IN·I119-B 안정 ID·I119-C 다단·BLEND-MAX·LAT-COMP 보정 효과가 모두 가짜 다리/VM까지만(요청표 91~100 '대기'). Ableton Live는 한 번도 실제로 안 붙임(사용자 11-25 "나중에 하자").
- **구멍 3 — 시간 동기화의 정밀 몫이 기본 꺼짐·미측정:** 지연 보정(LAT-COMP) 기본 끔·효과 미검증, 샘플 정확 예약(sched-audio) 기본 꺼짐, 외부 앱 포함 장시간 드리프트 측정 0, 그물 한 바퀴 100 ms 단위, 공통 예약의 TD 실행기는 왕복 표본이 안 쌓여 늘 '정확도 모름'.
- 덧붙여 **코드 결함 하나**: 묶음 거래 `recover`(다시 켠 뒤 끝나지 않은 여러 앱 묶음 되돌리기)가 엔진·단위엔 있으나 **앱 시작에 안 이어져 있음**(호출처 0 — 아래 3절 D-1).

## 2. 표

판정: 완료·검증됨 / 구현 완료·검증 필요 / 부분 구현 / 결함 있음 / 미구현 / 사용자 결정·실기기 필요 / 차세대. 증거 등급: 단위 · 가짜(fake/loopback) · 엔진(VM bpy·libpd·Electron) · PC(Windows 실앱) · 사용자.
원천 약칭: GUIDE=CORE_REMAINING_DEV_GUIDE P0-xx · NOTION=Notion 체크리스트 절 번호 · DIR=FINAL 지시 4절 A/F · Q=USER_ACTION_QUEUE 번호 · #119=GitHub 이슈.

### A. 프로그램·엔진 통합

| ID | 항목 | 원천 | 판정 | 근거(코드·시험·증거) | 증거 등급 | 남은 일(구체적) | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| A-01 | 앱 안 Blender ↔ 앱(시퀀서·Pd·잇기) 양방향 | DIR A1 · GUIDE P0-01 · NOTION 3 | 완료·검증됨 | `blend-sidecar`·blend.links · `artwork-interplay-real.spec.ts`(이번 통과) · PC P55 ①(면적 190값→Pd 175값) | 엔진+PC | 없음(값 하나하나 Twist 기록은 그물 칸에 없음 — A-14) | – | – |
| A-02 | 앱 안 Pd ↔ 그물·잇기(Pd `[s cw_out_…]` → TD·Blender·Max, `[r]` 받기) | DIR A1 · PD-OUT-01 · PD-SNAP-01 | 구현 완료·검증 필요 | `loop/pd-out.ts` · INTERPLAY ②(PC: Pd level→TD 63값) | 엔진+PC(TD 쪽만) | Pd→Max·Pd→Blender 길 PC 확인 · 그물에서 Pd는 '보냄'까지(적용 확인 길 없음 `mesh-chain.ts:171`) | S | PC |
| A-03 | 진짜 TD ↔ 앱(값 쓰기·그림 받기·TD 값 되돌림 TD-BACK·월드 박) | GUIDE P0-01 · Q76③·Q80 · TD-BACK-01 | 구현 완료·검증 필요(대부분 PC 확인) | INTERPLAY ②③④ PC PASS · CORE-GUIDE R1 TD `/cw_probe world_*` PC 확인 · TD-FROMAPP-01 고침 | PC | Tidewell TD 몫(Q80) · 그물 TD 사건 칸 '못 봄'(R2·R5 — 앱 받기 쪽 의심) 원인 | S~M | PC |
| A-04 | 진짜 Max ↔ 앱(값·패치 짓기·월드 박) | GUIDE P0-01 · Q76④·Q92 | 부분 구현 | PC: Claude가 MCP로 Max 패치 지음 · 월드 박 318개 수신(R1) · MAX-REOPEN 실사용(R2) / VM: BLEND-MAX `blend-max-real` | PC 일부 | 내장 Blender 잰 값 → 진짜 Max 숫자 상자(Q92) PC · **Node for Max가 사라지는 원인 미확정(Q86·Q88)** | M | PC·사용자(Max 껐다 켜기) |
| A-05 | Ableton Live 연결 | GUIDE P0-01 · NOTION 3 · Q12·Q89 | 사용자 결정·실기기 필요 | `desktop/live-*`·`live-reattach.test.cjs`(가짜 Live, 이번 통과) · **실제 Live 0회** · 사용자 11-25 13:42 "나중에 하자" | 가짜 | 빈 시험 세트+CW Bridge(Q12) 뒤 Q89 · 템포 주인 Live 확인 | M | 사용자 |
| A-06 | 다단 연결(TD→Max→Blender 등)·합류·게이트·사건 id | #119-C · GUIDE P0-01 | 구현 완료·검증 필요 | `loop/mesh-chain.ts` · `i119-chain.spec.ts`(가짜) · `i119-chain-real`(진짜 bpy+가짜 Max, 이번 통과) | 엔진(부분) | 진짜 TD·Max 다단(Q93) · 시퀀서 박→GN은 사건 장부 밖 | M | PC |
| A-07 | 프로그램을 지나 닫히는 피드백 고리 | DIR A2 · GUIDE P0-01 | 부분 구현 | `mesh.ts` 10~11행: 고리는 프로그램을 지나서만 닫힘(숨은 0-지연 되먹임 없음) · 고리 표시(`mesh.ts:181`) · INTERPLAY ③→①(TD→Twist→면적→Pd→TD) PC | PC(한 고리) | 고리 속도 = 그물 10회/초 바퀴(정밀 피드백·오디오율 되먹임은 앱 안 Pd/식 안에서만) · 고리 안정성(발산·진동) 검사·경고 없음 | M | – |
| A-08 | 통합 그래프 '하나로'에서 전체 관계 보기·직접 수정 | GUIDE P0-01 · ONE-GRAPH-01/UI | 부분 구현 | `loop/one-graph.ts`·`one-graph-edit.ts` · `one-graph.spec.ts`(이번 통과) — 앱·트랙·TD·Max·Blender·Live·Pd·GN 한 캔버스, 프로그램 사이 잇기 = 실행 취소 한 칸 | 가짜 | **TD·Max·바깥 Blender·Live 안쪽 선은 보기만**(`NO_WIRE_EDIT`) · 앱 안 Pd 구조·GN 그룹 안쪽은 하나로에 부분만 · PC에서 고친 잇기가 실제 값 옮기는지(Q92) | L | 핵심 파일 one-graph*.ts |
| A-09 | 통합 그래프 ↔ 개별 프로그램 구조·상태 일치(바깥에서 고친 것 반영) | DIR A3 · GUIDE P0-01 · NOTION 3 · EXT-EDIT-IN-01 | 부분 구현 | Blender 고친 파일 받아들이기 22종류 22/22·거절 7/7(`evidence/EXT-EDIT-20261125`, 진짜 bpy 스크립트) · TD·Max 선 번호가 구조 스냅숏에 · 구조 감시 | 엔진(Blender) · 가짜(TD·Max) | PC에서 사람이 창에서 고친 것(Q100) · 못 옮기는 것(메시 점·새 재질 데이터·영역/그룹 노드·드라이버·빛/카메라) · TD·Max는 "읽어서 보여 줌"까지 | M | PC |
| A-10 | 외부 고유 기능을 손실 없이 활용·임의 깊이 직접 편집 | DIR A5 · NOTION 3·13 | 부분 구현 | 앱 안 Blender GN·재질 노드 직접 편집(GN-NODES·MAT-NODES-01/02) · Max 되먹임·GN 물리 옮기기(모르는 꼴은 이유와 거절) · AI가 MCP로 TD·Max 안에 지음 | 엔진+PC(짓기) | MAT-NODES '안 한 것'(이미지 고르기·안쪽 그룹·월드 노드·재질 새로) · TD·Max 연산자/상자 구조 사람 편집 길 없음(=A-08) · RayTK 등 팔레트 PC 미확인 | L | A-08 |
| A-11 | 이름 변경·재실행·연결 해제 뒤 같은 대상 재연결(안정 ID) | #119-B · GUIDE P0-01 · Q91·Q101 | 구현 완료·검증 필요 | `loop/adapter-caps.ts`·target-resolve · `i119-reopen.spec.ts` 2(이번 통과) · MAX-ID(uid 같은 상자) · 그림 포트 0.6~2 s 자동 재개 PC 확인 | 가짜 + PC(포트만) | 진짜 TD `OP.id`·Max 저장 uid 실측(Q91) | S | PC |
| A-12 | 연결 실패·재연결 지킴이(Max·Live·TD·Pd·사이드카) | DIR A6 · NOTION 7 | 구현 완료·검증 필요 | max-reattach·live-reattach·bridges node 시험(이번 통과) · CRASH-REC-01 "다시 붙기 시험 통과(검증만)" · Notion 7절 대부분 ✅ | 단위+가짜 · PC(Max 사람 재시작 뒤 7424) | Max node 사라짐(Q86·88) · "반복적으로 죽는 앱 장시간"(NOTION 7 ⚪) 시험 없음 | M | PC |
| A-13 | 상태 불일치 감지(그새 사람이 바꾼 값 덮지 않음·CAS·unknown) | DIR A6 · NOTION 4·7 | 완료·검증됨(값 범위) | external-tx·external-group CAS `expect` · undo-group e2e "그새 사람이 바꾼 값은 덮지 않고 알림"(이번 통과) · Notion 4 ✅ | 단위+가짜+엔진(bpy) | 구조 쓰기(꽂기·짓기)의 불일치는 '다시 짓기' 거절까지 | S | – |
| A-14 | 공통 타임라인(월드 시간)을 모든 엔진이 따름 | DIR A4 · GUIDE P0-02 · NOTION 5 · WORLD-TIME · STIME-01 | 부분 구현 | `loop/world-clock.ts`·`app/world-clock-run.ts` · world-timeline e2e 4·stime-loop(이번 통과) · PC: 실시간 3D가 프레임 따라옴 · TD·Max 박 수신(R1) · INTERPLAY 박 0→47.9 | PC(일부) | TD·Max·Live가 **반복 구간·템포 변경을 실제로 따라가는지**(Q50·Q76 ⑤까지) · 시뮬(입자 장)은 레인 값만 시간 따라감 | M | PC |
| A-15 | 프로그램별 지연 자동 측정 | GUIDE P0-02 · #119-A · NOTION 5 | 구현 완료·검증 필요 | `loop/latency-events.ts` · `tools/latency-measure.ts` · PC P50 TD 왕복 p50 7.6/p95 10.3 · Max 1.3/2.9 ms(20/20) | PC(측정) | Q82 전체 표(Blender·Pd·loopback 200회) PC · 공통 예약 TD 실행기 왕복 표본 안 쌓임(D-3) | S | PC |
| A-16 | 지연 자동 보정 | GUIDE P0-02 · LAT-COMP-01 | 구현 완료·검증 필요 | `loop/lat-comp.ts`(`defaultLatSettings` 모두 'off') · `app/lat-comp-run.ts` · 단위 9 · e2e 1 | 단위+가짜 | **기본 끔** — 켠 뒤 박이 실제로 맞는지 귀·눈 확인(Q94②) → 기본값 결정 · 템포 지도 중간 바뀜 때 첫 템포로 환산(ASSUMPTION) | S | 사용자(귀)·PC |
| A-17 | 샘플 단위 예약(내부 오디오)·외부 앱으로 이음매 | GUIDE P0-02 · TIME-01 · Q31·Q32 | 부분 구현 | `app/sched-audio.ts`(기본 꺼짐) · Notion 5 ✅ 내부 1,902음 샘플 일치(Windows) · STIME 이음매 VM | PC(내부만) | 실제 출력 xrun·장치 분리(Q32) → 기본 켜기 결정 · 외부 앱 쪽은 ms 예약(±20 ms TD 목표 미실측) | M | PC·사용자 |
| A-18 | 장시간 드리프트·지터·프레임 손실(외부 앱 포함) | GUIDE P0-02 · NOTION 5 ⚪ | 미구현(측정) | PC 20분 내장 Blender 놓침 0(11-18) · SOAK-01 틀(VM 3·9분) · 외부 앱 포함 측정 0 | PC(내장만) | SOAK 틀에 TD·Max·월드 박 수신 시각 기록 넣어 30~60분 PC 판 · 드리프트 = 박 수신 시각 − 예정 시각 추세 | M | PC |
| A-19 | 공연 중 한 앱이 반복해서 죽어도 작품 유지 | NOTION 7 ⚪ | 미구현(시험) | 각 다리 다시 붙기는 있음(A-12) — 반복 죽임 장시간 시험 없음 | – | 가짜 다리를 주기적으로 죽이는 SOAK 변형(VM) → PC에서 TD·Max | M | – |
| A-20 | AI가 전체 구조 + 바깥 앱 상태 읽기 | NOTION P2 🟡 · GUIDE P1-05 | 부분 구현 | AI-GRAPH-FIT-01(60,000자 넘으면 둘레 요약) · 150노드 15/15(진짜 CLI) | PC(구조) | 실제 바깥 앱 상태 포함 큰 작품으로 재기(B 영역과 겹침 — B 조사가 주인) | M | PC·B |
| A-21 | 세부 수정 때 그 프로그램 그 객체·화면 자동 열기·돌아오기 · OS 창 관리 | NOTION 14 🟡/⚪ | 부분 구현 | APP-RUN 뒤에서 켜기 · AUTO-OPEN-01 | PC 일부 | 정확한 객체로 창 열기(TD 네트워크 위치·Max 상자 선택) · 창 배치 관리 없음 | M | PC · H 영역 |
| A-22 | 네 앱 동시 한 작품(실작품) | NOTION 3 🟡 · 사용자 중간 목표 11-25 21:10 | 부분 구현 | INTERPLAY-01 PC P55: Blender(앱 안)·Pd(앱 안)·TD(진짜)·시퀀서 4고리 PASS · Max·Live 없음 | PC | Max까지 낀 다섯 프로그램 판(Q86·88 뒤) · Live(사용자 보류) · 소리 귀 확인 | M | PC·사용자 |
| A-23 | 외부 앱 자체 Undo와 우리 Undo 통합 | NOTION 4 ⚪ · GUIDE P0-03 | 미구현 · 사용자 결정 필요 | 코드에 TD `ui.undo`·Blender `ed.undo` 사용 흔적 0(grep) · R4_REMAINING 4절 "새 기능 결정일 수 있음" | – | FIX-OR-FEATURE-01로 물음: 우리 기록만 쓸지 / 그 앱 Undo 블록으로 감쌀지 | L | 사용자 |
| A-24 | Pd를 앱 밖 진짜 Pd(바닐라 Pd 앱)로 쓰는 길 | DIR A1 | 차세대(현재 결정은 앱 안 Pd) | PD-LITE-01(11-19 사용자): 앱 안 libpd + Pd MCP 다리(`desktop/pd-bridge.cjs`) | – | 결정 바뀌기 전엔 할 일 없음(Cyclone·ELSE도 앱 안에 빌드 결정 11-25) | – | – |

### F. 작품 상태·데이터 관리

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| F-01 | 한 작품 파일로 앱 안 매체 전체 저장·복원(Blender·Pd·편곡·잇기·레인) | DIR F1 · GUIDE P0-03 · NOTION 1 | 완료·검증됨 | E7 `artwork-tidewell-real` · `artwork-interplay-real`(이번: reopen sameAsBeforeClose true) · PC P55 다시 열기 PASS | 엔진+PC | 그림 레이어는 E7에 없음(시험 더함) | S | – |
| F-02 | 바깥 앱(TD·Max·Live) 상태를 작품 파일에 | GUIDE P0-03 · NOTION 1 ⚪ · EXT-STATE-01 | 부분 구현 | `model/ext-state.ts`: 우리가 보낸 값·꽂은 조각·지은 것 + 구조 사본(40만 자 상한) · `ext-state.spec.ts`(이번 통과) · PC P55: 구조 사본이 저장 바이트에 들어감 | 가짜(복원) · PC(담기) | **사람이 그 앱에서 만든 구조·.toe/.maxpat/.als는 담지 않음(설계상)** — "네 앱 전체 상태 복구"는 이 설계로 안 닫힘 → 범위 결정 필요 · 'Max 새 패치로' 파일·밖 Blender·branch 사본은 안 담음 · 담긴 몫을 빼는 단추 없음 · PC 확인(Q98) | L | 사용자(범위)·PC |
| F-03 | 다시 열 때 바깥 앱 차이 보여 주고 고르기 복원 | Q99 결정(11-25 "차이 보여 주고 고르기") · EXT-RESTORE-01 | 구현 완료·검증 필요 | `app/ext-state-section.tsx`·`ext-state-run.ts`(여러 개 = runGrouped 한 칸) · e2e EXT-RESTORE-01(이번 통과) | 가짜 | PC(Q98 ③④) · 조각 여러 개는 조각마다 한 칸 · 지은 것은 하나씩 '다시 짓기' | S | PC |
| F-04 | 모두 끈 뒤 다음 날 같은 상태로 이어서(외부 포함) | NOTION 1 ⚪ · GUIDE P0-03 | 부분 구현 | 앱 쪽 = F-01 PC 확인 · CW-203 강제 종료 복구 PC | PC(앱 쪽) | 외부 앱까지 끄고 다음 날 열기 시나리오(F-02 범위 안에서) PC 시험 — 연결 시간·복원 시간 기록(NOTION 16 비교 몫 겸) | M | PC·F-02 |
| F-05 | 여러 프로그램 편집 = 실행 취소 한 칸(Ctrl+Z) | DIR F3 · GUIDE P0-03 · NOTION 4 · UNDO-GROUP-01 | 구현 완료·검증 필요 | `app/undo-group.ts` `runGrouped` — 호출처: version-tree·ext-state-run·ai-collab-host·cm-work · `undo-group.spec.ts` 2(이번 통과) | 가짜(TD·Max) | PC 실앱 · **작품+외부 값을 한 사람 행동에 섞는 화면 길 없음**(API만) · AI 짓기(바깥 앱 짓기·MCP 쓰기) 카드 되돌리기를 Ctrl+Z 한 칸으로(설계 — FIX-OR-FEATURE) · 값 하나는 묶지 않음 | M | PC·사용자(AI 짓기 몫) |
| F-06 | 일부 실패 시 앞서 적용한 변경까지 되돌림 | GUIDE P0-03 · NOTION 4·7 🟡 · TXN-GROUP-01 | 구현 완료·검증 필요 | `loop/external-group.ts` runGroup/rollback · TXN 124판(`evidence/TXN-20261118` — TD·Max·Live 대역) · e2e "일부 실패 → 앞서 바꾼 값까지 원래대로"(이번 통과) | 엔진(bpy)+가짜 | 실앱 TD·Max 같은 측정 · 구조 쓰기(꽂기·짓기) 걸음은 묶음 밖 | M | PC |
| F-07 | 앱이 꺼진 뒤 끝나지 않은 여러 앱 묶음 찾아 되돌리기 | NOTION 4 · TXN-GROUP-01 · UNDO-GROUP-01 '남은 것' | **결함 있음(미연결)** | 엔진 `recover()`(`loop/external-group.ts:186`) · `ExternalGroups.recover`(`app/external-group.ts:128`) — **제품 호출처 0**(grep). 하나짜리 거래는 `previousRunNotice`로 알림만(`external-edits.ts:193`) | 단위 | 다리가 붙은 뒤(앱별 연결 사건) `recover` 부르기 · 아직 안 붙은 앱 묶음은 waiting으로 두기(엔진이 이미 지원) · 결과를 기존 알림 줄로 | S | 코드로(있는 기능 결함) |
| F-08 | AI·사람 편집 일치(AI가 MCP로 고친 것이 작품 상태에) | DIR F4 · GUIDE P0-03 | 부분 구현 | AI-BLEND-KEEP-01 · 직접 MCP 부름 체크포인트 = 실행 취소 한 번(진짜 bpy 11/11) · LANE-TOUCH-REST · UNDO-WHY-01(거절 이유 보임) | 엔진 | 짓는 **도중** 사이드카 죽으면 그때까지 고친 것 잃음(PK18-KEEP-MIDBUILD — 11-22부터 사용자 결정 대기) · Blender '순간' 두 단추는 값만 · 사람이 바깥 앱에서 고치는 동안 AI가 같은 대상 쓰기 실기기(PK-18 T1~T6) · Code Mode 후보 부분 채택은 '새 기능으로'(GPT 대기) | M | 사용자·PC |
| F-09 | 강제 종료·렌더러 죽음 복구 | DIR F5 · GUIDE P0-03 · CRASH-REC-01 | 구현 완료·검증 필요 | `desktop/renderer-crash.cjs`(1분 넷째면 물음) · `crash-recovery.spec.ts`(진짜 Chromium 렌더러 죽임, 이번 통과) · 2초 자동 저장 · PC: CW-203 앱 전체 강제 종료 복구 | 엔진(Chromium) · PC(옛 판) | PC 렌더러만 죽이기(Q96) · 사이드카 도중 죽음·다운로드 통지 전 종료는 보호 밖 | S | PC |
| F-10 | 자동 저장을 디스크 파일로도 | Q97 결정(11-25 "디스크 파일도") · AUTOSAVE-DISK-01 | 부분 구현 | `desktop/autosave-disk.cjs`(원자적 쓰기·최근 5·깨진 파일 .broken) · `recovery-disk.test.tsx` · node 시험(이번 통과) | 단위 | **버전(실험 갈래) 자동 저장은 아직 localStorage만 + '계속 바뀌면 안 씀' 기다림 결함**(App.tsx 안 — 자기 파일로 빼며 고칠 것) · `main.cjs` 상한 40100 바이트에 0 남음 | S | App.tsx 상한(핵심 파일) |
| F-11 | 원본 보호(사람 파일·배포본 장면을 덮지 않음) | DIR F6 · NOTION | 완료·검증됨(설계 범위) | 원본 읽기만 사본(blend-store) · 바깥 앱 파일에 쓰지 않음(ext-state 머리말) · 손상 파일 열어도 지금 작품 그대로(CW-107 PC) · 저장 창 물은 뒤 씀(SAVE-WIN-01 PC P55) | PC | 앱이 떠 둔 사본이 관리 폴더에 쌓임(지우기 없음 — 정리 정책 결정) | S | 사용자(정리 정책) |
| F-12 | 작품 저장(PC 배포본에서 파일이 실제로 남음) | SAVE-WIN-01(INTERPLAY 4b) | 부분 구현 | `desktop/save-download.cjs` · `app/desktop-download.ts` · PC P55 작품 저장 확인 · Chromium 내려받기가 파일을 지운 원인은 못 밝힘 | PC(작품 저장만) | WAV·MIDI·SVG·기록 내려받기도 PC에서 하나씩 · 원인 미상 기록 유지 | S | PC |
| F-13 | 실행 취소 뒤 파일 = 처음 파일(바이트) — 외부 구조 사본 포함 시 | INTERPLAY 4b '남은 것' | 부분 구현 | VM: equalsOriginalFile true(이번) · PC: 살아 있는 TD 구조 사진·시각만 다름 | 엔진+PC | 비교 기준을 '작품 편집 내용'으로 정하는 시험(구조 사본·시각 제외) 더함 | S | – |
| F-14 | 바깥 앱 "전체 상태" 한 번의 Undo로 정확히 | NOTION 4 ⚪ · 혁신 문턱 1 | 미구현 | F-05는 "우리가 보낸 값" 범위만 · 사람이 바깥 앱에서 만든 구조·TD 연산자 추가 등은 기록 밖 | – | A-23(자체 Undo 통합) 결정 + F-02 범위 결정에 달림 | L | 사용자 |
| F-15 | 지연 보정 설정 저장 자리 | Q95 결정 "이 컴퓨터에만" | 완료·검증됨(결정대로) | lat-comp 설정 localStorage · e2e "다시 열어도 그대로" | 가짜 | 없음 | – | – |
| F-16 | 오래된·중복 요청표 상태 정리 | 조사 중 발견 | 부분 구현(기록) | Q76 ③④·Q82(TD·Max 왕복)는 CORE-GUIDE R1·R3에서 PC 확인됐는데 요청표 상태는 '대기/설명 문장' 그대로 · Q88 상태칸에 본문이 들어감 | 문서 | 총괄이 Q76·82·88 상태를 근거와 함께 갱신 | S | – |

## 3. 결함 목록

- **D-1 묶음 거래 다시 켠 뒤 복구가 안 이어짐(F-07)** — 재현: `grep -rn "recover(" app/src --include=*.ts --include=*.tsx | grep -v test` → 정의 둘뿐, 부르는 곳 없음. 결과: 여러 앱 묶음 도중 앱이 꺼지면 다시 켠 뒤 앞서 바뀐 TD·Max 값이 그대로 남고 알림도 없음(하나짜리 거래는 알림만). 엔진 시험 36판은 엔진 함수를 직접 불러서 통과. 이미 '남은 것'에 적혀 있으나(UNDO-GROUP-01) Notion 4절 "다시 켠 앱이 끝나지 않은 묶음을 찾아 되돌린다" 문장과 제품 동작이 다름. 고침 방향: 다리 연결 사건 뒤 `externalGroups.recover(ports)` — 안 붙은 앱은 waiting(엔진 지원).
- **D-2 버전 자동 저장 기다림 결함(F-10)** — CRASH-REC-01이 일반 자동 저장의 "계속 바뀌면 안 씀"은 고쳤으나 버전(갈래) 자동 저장(App.tsx 안)은 같은 결함 그대로 + 디스크 저장도 안 함. App.tsx 상한(91712/92000) 때문에 미룸.
- **D-3 공통 예약 TD 실행기 왕복 표본 안 쌓임(A-15)** — `tdSet`을 확인 없이 보내('sent') RTT/2 보정이 PC에서 늘 '정확도 모름'. LAT-COMP-01 '남은 것'에 "FIX-OR-FEATURE로 물을 것"으로 남아 있음(아직 안 물음).
- **D-4 그물 TD 사건 칸 '못 봄'(A-03)** — PC R2·R5: TD spin은 TD에서 계속 바뀌는데 그물 다단 사건 줄이 '다음 입력에서 관찰'로 안 감 → 앱 받기 쪽 의심. 원인 미확정.
- **D-5 Max Node for Max 프로세스 사라짐(A-04)** — 앱 업데이트·재시작 때 node.exe 0개(Q86·88). 원인 미확정, 사람이 Max 재시작·`script start`로 우회 중.
- **D-6 PC 배포본 `<a download>` 파일 사라짐 원인 미상(F-12)** — 우회(IPC 저장)는 됨. 원인은 모름 그대로.
- (관찰, 결함 단정 아님) VM 진짜 종단에서 그물 `lastRttMs` 1124 ms · coalesced 282/sent 28 — 부하 때 그물 한 바퀴가 길어짐. PC 측정(A-18)에서 같은 칸을 같이 기록할 것.

## 4. 완성을 위해 바로 개발할 일 순위 10

| 순 | 일 | 왜(창작 가능성·철학) | 핵심 파일 겹침 |
|---|---|---|---|
| 1 | **F-07 묶음 `recover`를 앱 시작(다리 연결 뒤)에 잇기**(코드로 — 있는 기능 결함) | 앱이 꺼져도 여러 프로그램에 반쯤 들어간 변경이 조용히 남지 않음 = 원본·되돌리기 보장. 작고 확실함 | `app/external-group.ts`·`external-edits.ts` |
| 2 | **PC 묶음 확인 한 판(P57+)**: Q91·92·93·94·96·98·100을 agent-desktop으로 한 번에 + 요청표 상태 갱신(F-16) | 가짜 다리까지만 검증된 A·F 기능 7개가 실사용 근거를 얻음(규칙 5: 가짜를 실사용으로 안 올림) | – |
| 3 | **A-18·A-19 장시간 외부 포함 SOAK**: SOAK-01 틀에 TD·Max 박 수신 시각·그물 RTT·다리 다시 붙기 횟수 기록 + 가짜 다리 주기적 죽이기(VM) → PC 30~60분 | 공연(실시간 인터랙티브 작품)에서 드리프트·끊김이 없는지가 직접 창작 가능성 | `app/` SOAK 시험 |
| 4 | **D-3 공통 예약 TD 확인 왕복** → 사용자에게 FIX-OR-FEATURE로 먼저 물음, '코드로'면 TD 실행기도 확인 답으로 표본 쌓기 | 시간 정확도를 '모름'이 아니라 잰 값으로 정직하게 → A-16 보정의 근거 | `loop/comp-sched.ts`·lat-comp |
| 5 | **A-16·A-17 보정·샘플 정확 길 기본값 판정 준비**: PC 귀·눈 확인 절차를 한 장으로(Q94②·Q32) | 매체 동등한 시간축(소리↔빛 고리)이 실제로 맞아야 시청각 작품 | – |
| 6 | **F-10·D-2 버전 자동 저장을 자기 파일로 빼며 디스크 + 기다림 결함 고침**(코드로) | 갈래(실험) 작업이 강제 종료에 잃지 않음 = 무목적 실험 흐름 보호 | **App.tsx(상한 288바이트 남음)** · main.cjs(0 남음) |
| 7 | **F-05 AI 짓기(바깥 앱 MCP 짓기) 카드 되돌리기를 Ctrl+Z 한 칸으로** — 설계 질문(다시 실행 = AI 다시 부름 문제)을 FIX-OR-FEATURE로 | AI와 사람 편집이 같은 Undo 체계 = 지시 F "AI와 사람의 편집 상태 일치" | `undo-group.ts`·`ai-mcp-undo.cjs` |
| 8 | **A-08·A-10 하나로에서 Max 패치 선 잇기/끊기(값만 → 구조)** — 다리에 이미 connect 길이 있는지 확인 뒤, 없으면 FIX-OR-FEATURE로 | "하나의 작품 그래프에서 전체 관계를 직접 수정"(GUIDE P0-01 원문) — 지금은 TD·Max 안쪽을 보기만 | **one-graph*.ts**·max_receiver.js |
| 9 | **A-22 Max 포함 다섯 프로그램 INTERPLAY 판**(D-5 원인 조사와 함께 — Max 재시작 뒤 node 자동 재기동 확인 길) | 사용자 중간 목표 + Notion "네 앱 동시 한 작품" | `desktop/max-*.cjs` |
| 10 | **F-13 '작품 편집 내용' 비교 시험 + F-02 범위 정리 문서**(무엇을 담고 무엇을 안 담는지 사용자 질문 한 장) | "네 앱 전체 상태 복구"를 거짓으로 완료 표시하지 않고 경계를 정직하게 | `model/ext-state.ts` |

핵심 아키텍처 겹침 주의: 6(App.tsx·main.cjs 상한 거의 0) · 1과 7(external-group/undo-group) · 8(one-graph)은 한 에이전트씩.

## 5. 차세대로 분리할 것

- A-24 앱 밖 바닐라 Pd 앱 연결(결정은 앱 안 Pd).
- 오디오율 프로그램 사이 되먹임(외부 앱을 지나는 샘플 단위 고리) — 지금 설계는 고리가 프로그램을 지나 10회/초로 닫힘(숨은 0-지연 없음). 넘어서려면 오디오 장치 라우팅 엔진이 필요해 기존 목표 밖.
- OS 창 배치 관리(NOTION 14 ⚪)는 H와 함께 판단하되, 여러 모니터 작업 공간 관리 엔진은 차세대.
- 바깥 앱 원본 파일(.toe/.maxpat/.als) 자체를 작품 파일에 묶기·버전 관리 — F-02 사용자 결정에 따라 지금 범위 또는 차세대.
- FUDI로 Pd 하위 패치 짓기(11-26 09:2x 기록만).

## 6. 사용자만 할 수 있는 것(USER_ACTION_QUEUE 후보)

- **결정**: (a) F-02/F-14 "네 앱 전체 상태"의 범위 — 우리 몫+구조 사본(지금)으로 완성 판정할지, 사람이 만든 바깥 구조까지 담을지 · (b) A-23 바깥 앱 자체 Undo 통합 방식(FIX-OR-FEATURE) · (c) PK18-KEEP-MIDBUILD(11-22부터 대기) · (d) D-3 TD 확인 왕복(코드로/기능으로) · (e) F-05 AI 짓기 되돌리기의 '다시 실행' 설계 · (f) F-11 관리 폴더 사본 정리 정책 · (g) LAT-COMP·sched-audio 기본 켜기(귀 확인 뒤).
- **실기기·사람**: Q12+Q89 Ableton(사용자가 "나중에" — 다시 물을 시점 정하기) · Q86/88 Max 재시작·`script start` · Q94② 보정 귀·눈 · Q32 오디오 장치·xrun · Q52 2시간 사용 · INTERPLAY 소리 귀 확인 · Notion 16·17(기존 방식 비교의 사람 몫·창작자 5명).
- 에이전트가 PC에서 할 수 있으나 PC 실행본·앱이 켜져 있어야 하는 것: Q76⑤·Q80·Q82·Q91~Q100(위 순위 2).

**Philosophy fit**: 조사만 함 — 줄인 것 없음. 판정은 "가짜 다리·VM 통과 ≠ 실사용"을 지켰고, 바깥 앱 구조 편집·전체 상태 Undo처럼 직접 편집 자유와 원본·되돌리기에 닿는 빈칸을 완료로 올리지 않음.
