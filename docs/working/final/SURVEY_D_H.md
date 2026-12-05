# FINAL-COMPLETION 전수조사 — D. 시각예술 제작 시스템 · H. UI·UX·조작 완성도

- 조사: 2026-11-26 12:00~13:00 KST · 가지 `claude/ui-r5` HEAD `d7d715f3` · 조사 에이전트(D·H) · **제품 코드·문서 안 바꿈**(이 파일만 씀).
- 읽은 원문(READ-STAGE-01): 사용자 지시 `FINAL_COMPLETION_DIRECTIVE.txt` 전문 · `SURVEY_COMMON.md` 전문 · AGENTS.md·CLAUDE.md · `PROJECT_VISION.md`·`OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md`·`CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md`·`CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md` 전문 · `CORE_REMAINING_DEV_GUIDE_20261125.md` 전문 · `CORE_GUIDE_STATUS_20261125.md` 요약·P1-08·P1-09·P2-10 · `HANDOFF_20261126_0915.md` · `DECISION_REQUESTS.md` 11-21~11-26 절 · `DECISIONS_CURRENT.md` GN-NODES·MAT-NODES·VIEW3D·I118·WORLD-LANE 절 · `CURRENT_STATE.md` 지금·GRAPH-NAV-01·RT-CAUSTIC-01·VIEW3D-04·MAT-NODES-01/02·GN-NODES-01·RT-VIEW-01 ASSUMPTION 줄 · `R4_REMAINING_20261122.md` 표 · `USER_ACTION_QUEUE.md` 14·44·57·62·65·68·71·72·80·81·83·94줄 · GitHub 열린 이슈 #112·#118·#47·#45(REST) · 스킬 `blender-core`·`renat-tools`·`td-fundamentals` 앞부분.
- 코드 직접 읽음: `integrations/blender_struct_edit.py`(편집 종류·거절 목록) · `blender_sidecar.py`(요청 종류·bake·mcp) · `blender_rt.py`(시간 변화 판정) · `app/src/app/blend-viewport.tsx`(글쇠·손잡이) · `blend-multi.ts` · `blend-stage.tsx`(자동 그림 조건 `rtOn`) · `blend-anim*.ts` · `blend-gl.ts`·`blend-rt-renderer.ts` 머리말 · `blend-to-td.ts`·`app-to-td.ts`·`td-filmstrip.tsx`·`td-structure-view.tsx` 머리말 · `graph-nav*.ts` · App.tsx 결과 안내 글.
- 직접 돌린 시험(이번 조사): **단위** 41파일 446개 통과(`src/app/blend*`·`src/loop/blend*`·graph-nav·one-graph·world-lane-touch·blend-rt) · **진짜 bpy 5.3 파이썬** 35개 통과(struct_edit·mat_nodes·mat_nodes2·view3d·view3d_multi·edit_in·rt_q2) · **e2e(가짜 사이드카·진짜 Chromium)** 14개 중 13 통과 + 1 흔들림(아래 결함 H-D4) · **진짜 종단(Electron 45 + 진짜 bpy)** 10개: 통과 6(blend-all-real · blend-embed-real #112·TRACE-01·CHAIN-01 · open-blend-near · PK-02 · PK-18) · **실패 4(blend-mat-real 2/2 · blend-to-td-real · blend-rt-time-real · tide-anim-real 시간 초과)** — 원인은 3절. 스크린샷 13장 직접 봄(`/tmp/dhcfg/shots/` — 저장소 밖).
- 쓴 스킬·부가기능: blender-core·renat-tools·td-fundamentals를 판정 기준으로만 읽음(설치·실행 없음). 시험 격리: 내 Playwright 설정·빌드 폴더는 `/tmp/dhcfg`(공유 `dist/`·`.check/` 안 건드림).

## 1. 영역 요약(5줄)

1. **지금 실제로 되는 것(VM 진짜 bpy까지 확인):** 앱 안 Blender(사이드카)로 .blend 열기·평가·저장·다시 열기, 결과 화면 3D 둘러보기·고르기·G/R/S·손잡이·여러 물체, GN 노드 그래프(값·끄기·잇기·끊기·노드 더하기/빼기·설정)·재질 노드(색·램프·곡선·숫자 설정), 수정자 더하기/빼기/차례·물체 더하기, 모든 편집 = 정확한 역편집으로 실행 취소 한 칸, 장면 빛 실시간 렌더(그림자·투과·물·AgX·품질 단계)·Cycles 최종 렌더·애니메이션 렌더 캐시, 원인 사슬(TRACE·CHAIN) — 진짜 종단 통과.
2. **H 쪽:** 결과/구조/나란히/타임라인/음악 다섯 보기 · '하나로' 한 캔버스 · 명령 검색 노드 찾기·바로 가기·자동 정리 · 월드 타임라인 레인 — e2e(가짜 연결)까지. 사람이 실제로 써 본 확인(UAT)은 0.
3. **가장 큰 구멍 ① — 실시간(RT) 기본 켬 뒤 '내장 Blender 진짜 그림' 자동 길이 끊김(결함, 이번에 재현):** RT가 켜진 장면(빛이 있는 보통 장면)은 멈춰도 자동 렌더가 없음(RT-NO-AUTO-STILL) → **EMBED-TO-TD-01(내장 Blender 그림 → TD from_blender)가 사람이 '최종 렌더'를 누르기 전에는 아무것도 안 보냄** · 진짜 종단 `blend-to-td-real`·`blend-mat-real` 2/2 실패. 이 진짜 종단 묶음(`playwright.blend-real.config.ts`)은 `npm run check`에 없어 11-22 이후 아무도 못 봄.
4. **구멍 ② — 사람의 직접 3D 편집 깊이가 Blender 본체에 한참 못 미침:** 메시 편집 모드(점·변·면) 없음 · 상자 고르기·눈금 맞춤·숫자 입력·회전 중심·지역/전역 축 없음 · 앱 안 키프레임/드라이버 편집 칸 없음 · GN 존(시뮬레이션·반복·각 요소)·그룹 노드·Capture/Bake·이미지 텍스처·재질 새로 만들기·월드 노드는 사람 편집에서 **거절**(AI의 execute_code 길로만 가능). 시뮬레이션(Cloth·리지드·GN 시뮬레이션 존)의 앱 안 편집·되감기 검증 없음.
5. **구멍 ③ — 실기기·사람 확인 0:** P1-08·P1-09 어느 줄도 PC(Windows 실제 GPU)에서 편집 조작·RT 품질·WebGPU 입자(요청표 83)·TD 그림 섞임을 사람이 본 증거가 없음 · UAT(요청표 14)·새 칸 낱말(62)·테마(68) 미완 · 큰 실제 작품에서 구조 파악(하나로 기본 확대가 글을 못 읽을 만큼 작음)·음악 ↔ 구조 이동 길 없음.

## 2. 항목 표

판정 7종: 완료·검증됨 / 구현 완료·검증 필요 / 부분 구현 / 결함 있음 / 미구현 / 사용자 결정·실기기 필요 / 차세대. 증거 등급: 단위 · 가짜 연결 · 실제 엔진(VM bpy·Electron) · 실제 Windows(PC) · 실제 사용자 경험.

### D. 시각예술 제작 시스템

| ID | 항목 | 원천 | 판정 | 근거(코드·시험·증거) | 증거 등급 | 남은 일(구체적) | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| D-01 | 내장 Blender(사이드카) 열기·평가·저장·재열기·원본 보호 | #112 · BLEND-ALL-01 · Notion P0-1(내장 몫) · 가이드 08 | 구현 완료·검증 필요 | `blender_sidecar.py` read/evaluate/save · `desktop/blend-store.cjs` · 이번에 `blend-embed-real` #112(가져오기→편집→Undo/Redo→박→면적→FM→저장·앱 다시 켜 열기→렌더) · `open-blend-near-real` · PK-02·PK-18 진짜 종단 통과 | 실제 엔진(VM) · PC는 열기·시점(CS PC 실측 아홉째)만 | PC에서 편집→저장→앱 종료→재열기 같은 바이트(요청표 96) · Blender 미설치 PC(57) | S | PC·사용자(57) |
| D-02 | 결과 화면 3D 둘러보기·고르기·G/R/S·손잡이·여러 물체 | VIEW3D-01·04 · 가이드 08 '복잡한 장면 선택·변형' | 구현 완료·검증 필요 | `blend-viewport.tsx`·`blend-multi.ts`·`blend-gizmo.tsx` · e2e `blend-view3d` 6/6(1개 흔들림 H-D4) · 진짜 bpy `test_blender_view3d(_multi)` 통과 | 가짜 연결 + 실제 엔진 | PC에서 사람 손 조작(마우스·글쇠) 확인 · 흔들림 시험 고침 | S | PC |
| D-03 | Blender식 정밀 조작: 숫자 입력(G Z 2 Enter)·눈금 맞춤(Ctrl)·상자 고르기(B/끌기)·회전 중심(커서·개별 원점)·지역/전역 축 | VIEW3D-04 '안 한 것'(DECISIONS_CURRENT 11-21) · 사용자 "진짜 블렌더 안에서 수정하는 것처럼"(VIEW3D-01 원문) | 미구현 | 코드 확인: `blend-viewport.tsx` 글쇠 처리에 숫자·Ctrl 없음(modal 중 x/y/z·Enter·Esc·g/r/s만), 상자 고르기 없음 · 결과 안내 글은 "끌어서 고르기"라 말함(결함 H-D1) | — | 다섯 가지 모두(숫자 입력이 가장 급함 — 직접 정밀 편집) | M | 없음(VM) |
| D-04 | 메시 편집 모드(점·변·면 고르기·옮기기·돌출·자르기) · 조각(스컬프트) | 가이드 08 '내장 Blender 세부 편집 확대' · VIEW3D-01 원문 | 미구현 | 사이드카 `STRUCT_OPS`에 메시 자료 편집 없음 · `blend-moments-panel`이 '메시 점 고침'(mesh-edit)을 바깥 Blender에서 한 변경의 **종류 이름**으로만 보임 | — | 최소: 사람이 바깥 Blender에서 고친 메시 받아들이기(EXT-EDIT-IN 넓히기) 또는 앱 안 점 편집 — 창작 범위·비용이 커서 FIX-OR-FEATURE 물음 | L | 사용자 결정(FIX-OR-FEATURE-01) |
| D-05 | GN 노드 그래프 편집(값·끄기·설정·잇기·끊기·노드 더하기/빼기·노출 입력) | GN-NODES-01 · #112 · 가이드 08 | 구현 완료·검증 필요 | `blend-gn-editor.tsx`·`blend-node-graph.tsx` · `blender_struct_edit.py` · e2e `blend-gn-graph` · 진짜 `blend-all-real` 통과 · python struct_edit 통과 | 가짜 연결 + 실제 엔진 | PC 사람 확인 · 노드 자리를 파일에 저장(지금 '보기만' — ASSUMPTION GN-LAYOUT) | S | PC |
| D-06 | GN 깊은 구조: 존(시뮬레이션·반복·각 요소)·그룹 노드 더하기/빼기·안쪽 그룹 편집·Capture·Bake·Menu Switch · GN 안 램프/곡선 칸 | GN-NODES-01·MAT-NODES-02 '하지 않은 것' · Notion '외부 고유 노드 손실 없이 읽고 쓰기' | 부분 구현 | `NODE_REFUSED`(GeometryNodeGroup·Simulation/Repeat/Foreach·Bake·MenuSwitch·CaptureAttribute) — 이유를 말하며 거절 · 그룹은 '안 보기'(읽기) · AI는 `execute_code`(AI-MCP-01, 체크포인트·되돌리기)로 가능 | 실제 엔진(거절 확인) | 존 쌍을 한 거래로 더하기/빼기(역편집 = 쌍 + state items) · 그룹 노드 더하기/빼기 · 안쪽 그룹 열어 편집 — 사람과 AI의 편집 깊이 차이를 줄임 | L | 없음(VM bpy로 가능) |
| D-07 | 재질 노드 편집(색·숫자·잇기·노드 더하기/빼기·램프·곡선·숫자/참거짓 설정) | MAT-NODES-01/02 | 구현 완료·검증 필요 + 결함 | python `test_blender_mat_nodes`·`mat_nodes2` 13개 통과(EEVEE 그림이 바뀜까지) · e2e `blend-mat-graph` 통과 · **진짜 종단 `blend-mat-real` 이번 2/2 실패**(H-D2 — 시험이 RT 기본 켬 전 '자동 그림'을 기다림) | 실제 엔진(python) · 진짜 종단 빨강 | 진짜 종단을 RT 규칙에 맞게 고침('최종 렌더' 또는 RT 끈 장면) · 램프·곡선 단계도 진짜 종단에 · PC 눈 확인 | S | 없음 |
| D-08 | 재질 남은 것: 이미지 텍스처 고르기·재질 새로 만들기·월드(배경) 노드·안쪽 그룹·Principled 접기(소켓 30개) · 램프/곡선 노드 더하기/빼기 | MAT-NODES-01/02 '하지 않은 것' | 미구현 | `SHADER_REFUSED`(TexImage·Environment·ValToRGB·Curves·Group·Script…) · 월드 트리 읽기 없음 | — | 이미지 고르기(파일 = 원본 보호·앱 관리 사본) · 재질 새로 만들기 · 월드 노드(빛 분위기 편집의 핵심) · Principled 접기 | M | 없음 |
| D-09 | 수정자·물체 구조 편집(더하기/빼기/켜기/차례/설정·물체 더하기/빼기·숨김·부모·재질 칸) | BLEND-ALL-01 · EXT-EDIT-IN-01 | 구현 완료·검증 필요 | `MOD_TYPES` 15종 · `OBJ_KINDS` 7종 · 역편집 계산 · python struct_edit·edit_in 통과 | 실제 엔진 | 수정자 종류 넓히기(Boolean·Lattice·Curve·Shrinkwrap 등 — 포인터 대상 규칙) · 사람이 만들지 않은 물체 지우기(메시 자료 보존 사본) · PC | M | 없음 |
| D-10 | 앱 안 키프레임·드라이버 편집(곡선 보기·점 옮기기) | 가이드 08 '복잡한 장면의 애니메이션 편집' · CORE_GUIDE_STATUS P1-08 | 미구현(받기만) | 사이드카 `fcurve-set`(EXT-EDIT-IN-01)은 바깥 Blender에서 고친 곡선을 **받아들이기**만 · 앱 화면에 키프레임 칸 없음(grep 확인) · 월드 레인(WORLD-TIME-4)은 **앱 값**의 시간 곡선 | 실제 엔진(받기) | 고른 물체의 F-curve를 월드 레인 화면(이미 점 편집·곡선·실행 취소 있음)에 '블렌더 곡선'으로 보이고 `fcurve-set`으로 쓰기 — 새 패널 없이 재사용 | M | 없음 |
| D-11 | 실시간 화면(장면 빛 RT) 품질 — 그림자·투과·물·톤·품질 단계·GPU 문맥 잃음 복구 | RT-VIEW-01 · RT-Q2~Q4 · RT-TDR · RT-CAUSTIC-01 · 가이드 08 '실시간 ↔ 최종 차이 최소화' | 부분 구현 | `blend-rt-renderer.ts` 차례 15단 · rt-compare(진짜 bpy ↔ Cycles) SSIM I 0.64·II 0.39·IV 0.60, ΔE II 7.0 · e2e rt-* 통과(소프트웨어 GL) · PC NVIDIA 장면 그려짐(PC 실측 열일곱째) | 실제 엔진(VM 소프트웨어 GL) + PC(일부) | 커스틱 무늬·색 투과 그림자·방출 간접광 · 절차 텍스처는 굽기(bake)에 기댐 — 굽지 않은 노드 효과는 근사 · PC 오른쪽 아래 흰 덩이·'낮음' 단계 원인 · SSIM 목표치 합의 | L | PC |
| D-12 | 최종 렌더(Cycles·GPU)·애니메이션 렌더 캐시(타임라인 따라 진짜 프레임) | BLEND-QUALITY-01 · TIDE-ANIM-01 · RENDER-GPU-01 | 구현 완료·검증 필요 | `blend-anim.ts`·사이드카 `render frame` · `tide-anim-real` 진짜 종단 이번: 프레임 5/5장·타임라인 따라 바뀜까지 보였고 마지막 '편집하면 무효' 단계에서 20분 시간 초과(끝 기록) · PC 1080p GPU 최종 판정 없음(TIDE-REAL-01) | 실제 엔진 | PC GPU 렌더 시간·품질 · 실시간 잇기 값(소리→형태)을 굽기(ASSUMPTION TIDE-ANIM-LIVE '다음 판') · 캐시가 앱 다시 켜면 사라짐 | M | PC |
| D-13 | **RT 켬 장면에서 자동 진짜 그림이 없음 → 내장 Blender 그림이 TD로 안 감** | EMBED-TO-TD-01 ↔ RT-NO-AUTO-STILL(RT-VIEW-01 ASSUMPTION) 충돌 | **결함 있음** | `blend-stage.tsx:126` `busy: … \|\| rtOn` → `nextAuto` 쉼 · `blend-to-td.ts` 규칙 3 "보내는 것은 사이드카가 실제로 그린 그림뿐" → 빛 있는 장면은 '최종 렌더'를 누르기 전 from_blender 비어 있음 · **진짜 종단 `blend-to-td-real` 이번 실패**(data-blend-picture 'mesh' 그대로 120 s) | 실제 엔진(재현) | FIX-OR-FEATURE 물음 후: (가) RT 켬이어도 TD 스위치가 켜져 있으면 멈출 때 자동 렌더를 TD용으로 그림 (나) 실시간 RT 화면을 TD로 보냄(근사 표시) — 지금은 조용히 안 감. 같은 조건의 ASSUMPTION 글('트랙을 받은 장면')과 코드('RT 켬 전부')도 어긋남 | S~M | 사용자(FIX-OR-FEATURE-01) |
| D-14 | 시간 이동(끌기) 때 실시간 화면이 정해진 시간 안에 그 프레임 | RT-VIEW-01 RT3 | 결함 의심 | **진짜 종단 `blend-rt-time-real` 이번 실패**: 끌기 뒤 `tFrameMs` 24674 > 6000(부하 평균 3~15인 2코어 VM) · 가짜 `blend-rt-time` e2e는 통과 | 실제 엔진 | 조용한 기계에서 다시 재기 · 계속 넘으면 프레임 요청 줄 세우기 원인 찾기 | S | 없음 |
| D-15 | 시뮬레이션: GN 시뮬레이션 존·Cloth·리지드바디·유체를 앱 안에서 편집·되감기·굽기 | 가이드 08 '입자·물리 시뮬레이션' · blender-simulation 스킬 | 부분 구현 | 시간 판정(`blender_rt._tree_uses_time` — 시뮬레이션 존·CLOTH 등은 '시간 변화'로 표시) · `gn_sim_read.py`(PHYS-TO-MAX — 읽기·순서대로 걸음) · 존 노드 편집 거절 · **사이드카 길에서 시뮬레이션 장면을 건너뛰어 끌 때(frame_set 비순차) 상태가 맞는지 시험 없음**(시험 파일 검색: 해당 없음) | 실제 엔진(읽기만) | 시뮬레이션 장면 진짜 bpy 시험(앞으로/건너뛰기/되감기) · 굽기(Bake) 요청 · 물리 설정 값 편집(Cloth 질량·강성 등 — 수정자 `mod-set` 넓히기) | M~L | 없음 |
| D-16 | 앱 안 입자(Vicsek CPU · WebGPU 밀어내기 장 1만~15만 · Rust wasm 기본 켬) | #118 · I118 · RUST-ON-01 | 구현 완료·검증 필요 | `loop/particles.ts`·`particles-rs.ts` · push-field WGSL · CPU↔GPU 대조(SwiftShader 오차 0) · PC P56/P57 Rust 화면 5/5 | 실제 엔진(소프트웨어 GPU) + PC(Rust 판만) | **실제 GPU WebGPU 1만·5만·15만 측정(요청표 83)** · 입자 상태 직접 바꾸기(StateEvent) 없음 | M | PC |
| D-17 | 앱 자체 그림(식 그림 GLSL·form3d·입자·레이어) — 내부 그래픽 엔진 | EXPR-PICTURE-01 · ADR-02 · VISUAL01 | 구현 완료·검증 필요 | `expr-picture-render.ts`(GPU/CPU 정직 표시) · 단위 통과 | 단위·가짜 연결 | 큰 해상도·여러 층 성능 PC 측정 · 내장 Blender RT 그림과 한 화면에서 섞기(지금은 따로 칸) | M | PC |
| D-18 | TD ↔ 내부 그래픽 통합: 앱 그림 → TD from_app · 내장 Blender → TD from_blender · TD 그림 → 결과 화면·단계 띠 · TD 값 → 앱(TD-BACK) · TD 값 바로 바꾸기 | FOUR-01·COMBINE-01 · EMBED-TO-TD-01 · TD-BACK-01 · TD-WRITE | 부분 구현 + 결함(D-13) | `app-to-td.ts`(640px·12장/초) · `blend-to-td.ts` · `td-filmstrip.tsx` · `td-structure-view.tsx`(숫자·켜기 바로 바꾸기·식 잠금·글 읽기만) · PC: 진짜 TD에 조수정 망 지어짐(TD-COMP-OUT-01) · 그물 Blender → TD motion 실사용(R2) | 가짜 연결 + PC(일부) | D-13 고침 · TD 연산자 더하기/잇기를 사람이 앱에서(지금은 AI MCP·TD에서 직접) · TD 그림을 내장 RT 장면의 텍스처로(역방향) · 앱 화면에 TD 그림 섞임 PC 확인(요청표 80) | M | PC · D-13 결정 |
| D-19 | 외부 시각 도구 전문 기능: Blender 확장(bool_tool·cell_fracture·looptools·node_arrange…) · TD 팔레트(PoST·RayTK·MediaPipe) | ART-TOOLS-01 · SKILLS-ADDONS-01 · renat-tools | 부분 구현 | 조수정 짓기 글에서 쓴 기록(tw_tools) · PoST PC 확인 · RayTK·MediaPipe **PC 미검증**(renat-tools 표) · 사람이 앱 화면에서 이 기능을 부르는 길 없음(AI·짓기 글만) | PC(일부) | RayTK 켜는 길 PC 확인 · 확장 연산자를 사이드카에서 부르는 안전 목록(맥락 temp_override · 결과는 수정자로 남김) | M | PC |
| D-20 | 결과에서 실제 생성 구조로(고른 물체 → GN·수정자·원인 사슬·꺼 보기) | PICK-TRACE · TRACE-01 · CHAIN-01 · 가이드 06 | 구현 완료·검증 필요 | 진짜 종단 TRACE-01·CHAIN-01 이번 통과 · 겹친 것 목록(PICK-AMBIG-01) | 실제 엔진 | 원인 사슬의 TD·Max 경계(요청표 — A 영역과 겹침) · PC | S | PC |
| D-21 | AI가 Blender를 임의 깊이로(execute_code · 체크포인트 · 32칸 넘는 되돌리기 · 작품에 남김) | AI-MCP-01 · AI-BLEND-KEEP-01 · CMO 18:18 결정 2 | 구현 완료·검증 필요 | 진짜 bpy 11/11(HANDOFF 09:15) · `ai-blend-keep-real` 진짜 종단(이번엔 안 돌림) | 실제 엔진 | 실모델·Windows 확인(HANDOFF 'PC 몫') — B 영역과 공유 | S | PC |
| D-22 | 복잡·정교한 시각예술 작품을 처음부터 끝까지(고품질 3D·시뮬레이션·시간 변화) | 지시 5절 · 가이드 P2-10 · ART-TIME-01 | 사용자 결정·실기기 필요 | 조수정(Tidewell)은 11-23부터 품질 반복 멈춤(PROGRAM-FIRST-01) · 11-25 13:42 "시험용 새 작품만 허용" · INTERPLAY-01(PC P55 PASS — 4앱 상호작용 시험 작품) | PC(시험 작품) | 지시 5절의 '실제 예술 작품' 제작과 PROGRAM-FIRST-01의 관계를 다시 물음(새 지시는 '실제 예술 작품'을 요구) · 그 뒤 D-03·D-06·D-10·D-15가 작품 제작 중 병목인지 측정 | L | 사용자 결정 |

### H. UI·UX·조작 완성도

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| H-01 | 기존 디자인 방향 유지(UX-R5 5차 · 밝은·어두운 판 · 틈 없는 타일 · 작은 단추) | #47 · UX-R5-01/02(USER_APPROVED 11-20) · PR #117 | 구현 완료·검증 필요 | 스크린샷 13장: 다섯 보기·도킹 칸·Inspector·상단 한 줄이 같은 체계 · `ui-redesign.spec.ts` | 가짜 연결 + 사용자 승인(디자인 판) | 기본 테마·모서리 결정(요청표 68) · 시작 판 '결과 계산이 느려요' 띠가 첫 화면에 늘 보임(소프트웨어 GL에서 — PC 확인) | S | 사용자(68) |
| H-02 | 복잡한 작품 구조 파악: '하나로' 한 캔버스(6개 프로그램 틀)·원리 지도·원인 추적 | ONE-GRAPH-UI · 가이드 09 | 부분 구현 | `one-graph-view.tsx`·e2e `one-graph` 통과 · **스크린샷: 노드 5개뿐인데 기본 맞춤에서 노드 글이 읽히지 않을 만큼 작음**(6개 틀을 늘 그림) · 확대 수준별 보이는 정도(#45 2절 후보)·중계 접기(flows, ASSUMPTION ⑤) 없음 | 가짜 연결 | 기본 맞춤을 '내용 있는 틀' 중심으로 · 확대에 따른 요약(멀리 = 덩어리 · 가까이 = 값) · 중계 접기 토글(DECISION_REQUESTS 권장안) · 큰 실제 작품(수백 노드)에서 사람 확인 | M | 사용자(14) |
| H-03 | 큰 그래프 탐색·찾기·자동 정리 | GRAPH-NAV-01 · PERF-GRAPH-01 · PERF-WORKER-01 | 구현 완료·검증 필요 | 명령 검색 노드 찾기(바깥 프로그램 5000개까지)·자동 정리(실행 취소 한 칸) · e2e `graph-nav` 이번 통과 · 1000노드 화면 다시 그리기 느림 남음(PERF-WORKER-01 '남은 것') | 가짜 연결 | 1000노드 React 다시 그리기 · 수천 줄 검색 목록 속도 측정 · 하나로 보기 바깥 연산자 정리 | M | 없음(E 영역과 겹침) |
| H-04 | 결과 ↔ 구조 ↔ 음악 ↔ 타임라인 이동 | 가이드 09 · BAR-STILL-01 · GRAPH-NAV-01 | 부분 구현 | 노드 → 나란히·구조·그 값 레인 바로 가기 있음 · **음악 보기로 가는 길 없음**(graph-nav.ts ASSUMPTION — 노드 ↔ 트랙 자료 없음) · 결과 물체 → 그 노드 고르기 없음(노드 → 결과 물체 대응 없음) · 음악 탭을 눌러도 '나란히' 단추가 굵게 남아 두 보기가 눌린 듯 보임(스크린샷 09) | 가짜 연결 + PC(타임라인 단추만) | 음악 트랙 ↔ 작품 노드(잇기·Pd 트랙·음악 식) 대응을 모델에서 읽어 바로 가기 · 결과 물체 → 노드 · 보기 단추 눌림 표시 정리 | M | 없음 |
| H-05 | 결과 화면 안내 글이 지금 화면과 맞음 | — (이번 조사) | **결함 있음** | `App.tsx:753` 안내 '마음에 드는 물체를 클릭하거나 **끌어서 고르기**' — 내장 Blender 장면이 결과를 채울 때(frontPicture 아님)에도 같은 글 → 그 화면에서 끌기 = 둘러보기(상자 고르기 없음, D-03) | 가짜 연결(스크린샷 06·07) | 내장 Blender 칸이 앞일 때는 그 칸의 실제 조작 글(끌기 = 돌기 · Shift+끌기 = 밀기 · 누르기 = 고르기) | S | 없음 |
| H-06 | 직접 편집의 정밀성(숫자 칸이 정본 · 끌기는 편의) | MAT-NODES-02 철학 · #32 | 부분 구현 | 노드·재질·레인·Inspector는 숫자 칸 있음 · 3D 화면 변환은 숫자 입력 없음(D-03) · 3D 물체 변환 값을 숫자로 고치는 Inspector 칸 없음(위치·회전·크기는 손잡이·글쇠로만 — `set-transform` 호출은 `blend-viewport.tsx` 하나) | 가짜 연결 | 고른 물체의 위치·회전·크기 숫자 칸(같은 `set-transform` · 실행 취소 한 칸) | S | 없음 |
| H-07 | 노드 그래프 가독성(GN·재질) | GN-NODES-01·MAT-NODES-01 | 부분 구현 | 스크린샷 04·05: 재질 그래프 기본 맞춤에서 노드 안 글이 매우 작음 · Principled BSDF 접기 없음(소켓 30개) · 노드 머리 글자가 네모 칸 낱자로 보임(글쇠 표시 꼴) | 가짜 연결 | 처음 확대 하한 · 쓰지 않는 소켓 접기(Blender Ctrl+H와 같은 뜻 — 보기만, 구조 그대로) | S | 없음 |
| H-08 | 불필요한 조작·전환 제거(원터치 설치·앱 자동 켜기·뒤에서 실행·세부 수정 때만 편집 탭) | UX-R5-02 · AUTO-OPEN-01 · APP-RUN-01 · TD-TOKEN-01 | 구현 완료·검증 필요 | 코드·e2e 있음 · PC 확인은 요청표 44·71·72에 걸림 | 가짜 연결 + PC(일부) | 최소화 창·연결 유지·TD 허가 한 번 PC 확인 · 앱 전환 횟수 비교(Notion '기존 방식 비교') | S | PC·사용자 |
| H-09 | 실제 창작 중 UX 문제 수집·해결(UAT) | 가이드 09 · 요청표 14·62 · Notion '창작자 검증 5명' | 사용자 결정·실기기 필요 | PC 실측마다 결함 고침(RT-PC-A11Y-01·PC-CARD-01·WIN-MIN-01 등) — 에이전트가 agent-desktop으로 본 것뿐, 사람 사용 0 | PC(에이전트) | 사용자 직접 조작 1~2시간 × 2(14) · 새 칸 낱말(62) · 불편 목록을 R4_REMAINING 5절에 쌓기 | M | 사용자 |
| H-10 | 시점 고르기 칸 모양 | RT-Q4 | 부분 구현 | 스크린샷 06: '시점' 칸에 자유 시점 줄 아래 물체 이름(Tree·Rock)이 한 줄에 떠서 무엇인지 알기 어려움(가짜 사이드카 장면 — 진짜에서 같은지 확인 필요) | 가짜 연결 | 진짜 장면에서 확인 후 칸 글 정리 | S | 없음 |
| H-11 | 접근성·키보드 대안(노드 키보드 잇기·이름 붙은 조작) | PK-19 · RT-PC-A11Y-01 · GN-KEYS | 구현 완료·검증 필요 | agent-desktop이 PC에서 타임라인·재생·시점을 이름으로 누름(PC 실측 여덟째) | PC(에이전트) | 고대비·화면 읽기 사람 확인 | S | PC |
| H-12 | 보기별 자리 기억·패널 자유 배치·Inspector Follow/고정 | #45 1절 · #33·#35·#36 · dock | 구현 완료·검증 필요 | `dock.spec.ts`·보기별 자리 기억(CORE_GUIDE_STATUS) | 가짜 연결 | 사람 확인(14) | S | 사용자 |

## 3. 결함 목록(재현 방법)

- **H-D1 = D-13 · 빛 있는 장면에서 내장 Blender 그림이 TD로 안 감 (중요 · 조용한 실패)**
  재현: `cd app && CW_ELECTRON_LINUX_DIR=/home/claude/ext/electron/dist CW_BLENDER_SIDECAR=/home/claude/bpyenv/bin/python xvfb-run -a npx playwright test -c playwright.blend-real.config.ts blend-to-td-real --reporter=list` → `section.blend-stage`의 `data-blend-picture`가 120초 동안 'mesh'(머리글 '실시간(근사) · 멈춤')·가짜 TD가 받은 장 0. 원인: `blend-stage.tsx` 자동 그림 조건 `busy: playing || blendAnim.isRunning() || rtOn`(RT-NO-AUTO-STILL) + `blend-to-td.ts`는 사이드카 렌더만 보냄. 문서 ASSUMPTION은 "트랙을 받은 장면"인데 코드는 RT 켬 전부. → FIX-OR-FEATURE 물음 필요(위 D-13 (가)/(나)).
- **H-D2 · 진짜 종단 `blend-mat-real` 깨짐(시험이 낡음)** — 같은 원인: 시험 `renderColour`가 자동 그림(`data-blend-picture='render'`)을 기다림 → RT 켬 장면에서 영영 안 옴(이번 2/2 실패, 진단 판에서 8초×8번 상태 그대로 확인). 재질 편집이 Blender 그림에 닿는 것은 python `test_blender_mat_nodes(2)`가 따로 확인(통과) — 진짜 종단 몫만 빨강.
- **H-D3 · 진짜 종단 묶음이 정기 검사 밖** — `playwright.blend-real.config.ts`(16 파일)는 `npm run check`에 없음 → H-D1·H-D2가 11-22 RT-VIEW-01 이후 '전체 검사 통과' 보고에 안 잡힘. `.check/e2e-blend-real.json`은 마지막이 AIX-1 1건(09:50)뿐. 하루 끝 검사(CHECK-BATCH-01)에 이 묶음을 넣을지 결정·기록 필요(DEV_CHECKS).
- **H-D4 · e2e `blend-view3d.spec.ts:26` 흔들림** — 부하(평균 15)에서 3번 중 2번 실패, 두 번 다 같은 값 `rotation z 0.193667 < 0.2`(87줄). 'r' 누르기 직전 `mouse.move(cx+150)`가 처리되기 전에 글쇠가 들어가 시작점이 앞 자리로 잡히는 것으로 보임(제품 `mouse.current`는 포인터 이벤트로만 갱신) — 시험에 마우스 자리 확인 대기 필요(제품 결함 아님으로 추정, 확인 필요).
- **H-D5 · D-14 `blend-rt-time-real` 끌기 뒤 프레임 24.7 s(기준 6 s)** — 같은 명령에 `blend-rt-time-real` · 부하 영향 가능 → 조용한 기계 재측정.
- **H-D6 · 결과 안내 글 불일치(H-05)** — `/?start=example` → 구조 → 'Blender 장면 가져오기' → 결과: 안내 '끌어서 고르기'인데 끌면 시점이 돎.
- **H-D8 · 결과 화면 왼쪽 위에서 'TD 보내기' 칸이 3D 도구 단추(옮기기·돌리기·크기·모두)를 덮음** — 진짜 종단 tide-anim-real 1280×800 창 스크린샷 a2·b-frame 모두에서 겹침(조수정 작품 열기 · 내장 Blender 장면이 결과를 채움). 도구 단추를 누를 수 없거나 가려짐 → 칸 자리 규칙 고침(작음 · 코드로).
- **H-D9 · 조수정 장 IV(프레임 3029) 멈춘 뒤 실시간 화면이 빈 회색** — 머리글 '화면 문제: 실시간 길 그리는 중 GPU 문맥 잃음(다시 열었음) → 안전 길(P43 방식)으로 그림'인데 그림이 없음(VM SwiftShader). RT-BLANK-01·RT-TDR-01 계열 — 소프트웨어 GL만의 일인지 PC NVIDIA에서도 그런지 확인 필요(PC 실측 열여섯·열일곱째는 '그려짐').
- **H-D7 · 음악 보기에서 '나란히' 단추가 굵게 남음(H-04)** — 나란히 → 음악을 차례로 누름(스크린샷 09). 실제 상태가 둘인지 표시만인지 확인 필요(작음).

## 4. 완성을 위해 바로 개발할 일 순위 10

| 순 | 일 | 왜(창작 가능성·철학) | 겹치는 핵심 파일 |
|---|---|---|---|
| 1 | **D-13 결정 받고 고침**(RT 켬 장면의 진짜 그림 → TD) + H-D2 진짜 종단 고침 | 매체 사이 실제 그림 흐름이 조용히 끊기는 것은 '정직한 추출'·통합 위반 — 사용자가 TD 쪽에서 아무 이유 없이 빈 그림을 봄 | `blend-stage.tsx`·`blend-to-td.ts` (**A 영역 TD 통합과 겹침**) |
| 2 | **진짜 종단 묶음을 하루 끝 검사에 넣기**(H-D3) + 실패 4건 다시 녹색 · H-D8(TD 보내기 칸이 3D 도구를 덮음) 고침 | 실제 엔진 증거가 없는 채 '전체 통과'라고 보고하지 않게(지시 7·9절) | `tools/`·DEV_CHECKS(문서) — 총괄 |
| 3 | **D-03 숫자 입력·눈금 맞춤·상자 고르기 + H-06 변환 숫자 칸** | "진짜 블렌더 안에서 수정하는 것처럼"(사용자 원문) · 직접 정밀 편집 자유의 기본 | `blend-viewport.tsx`·`blend-multi.ts` |
| 4 | **D-10 앱 안 키프레임 편집**(Blender F-curve를 월드 레인 화면으로 보이고 `fcurve-set`으로 씀) | 시간에 따라 변하는 작품(ART-TIME-01)을 사람이 직접 — 새 패널 없이 기존 레인 재사용(OPEN-CREATIVE) | `world-lane-row.tsx`·`world-timeline.tsx`·`blender_struct_edit.py` |
| 5 | **D-06 GN 존·그룹 노드 더하기/빼기·안쪽 그룹 편집** | 실제 생성 구조 끝까지 사람이 접근(지금은 AI만 임의 깊이 — 사람과 AI 동등 원칙과 어긋남) | `blender_struct_edit.py`·`blend-node-graph.tsx` |
| 6 | **D-15 시뮬레이션 장면 진짜 bpy 시험(앞/건너뛰기/되감기)·굽기 요청·물리 값 편집** | 복잡한 규칙·시뮬레이션 기반 작품(지시 5절)의 바탕 · 지금 정확성 미확인 | `blender_sidecar.py`·`blender_rt.py` |
| 7 | **D-08 재질: 이미지 고르기·재질 새로 만들기·월드 노드 · H-07 Principled 접기** | 재질·빛 분위기를 사람이 끝까지 · 원본 보호(이미지 사본) | `blender_struct_edit.py`·`blend-mat-editor.tsx` |
| 8 | **H-02 큰 작품 구조 파악**(하나로 기본 맞춤·확대별 요약·중계 접기 토글) | 복잡한 작품에서 구조 이해(지시 H) — 실제 구조는 숨기지 않고 보기만 바꿈 | `one-graph-view.tsx`·`one-graph-layout.ts` |
| 9 | **H-04 음악 ↔ 구조 ↔ 결과 물체 이동 길** | 매체 동등 — 음악만 섬처럼 떨어져 있음 | `graph-nav.ts`·`music-host.tsx`(App.tsx는 상한 288바이트 남음 — 자기 파일로) |
| 10 | **D-11 RT 남은 차이(방출 간접광·색 투과 그림자) + D-14 재측정** | 실시간 ↔ 최종 차이 최소화(가이드 08) — 실시간 탐색에서 본 것이 최종과 같아야 발견을 믿을 수 있음 | `blend-rt-renderer.ts`·`blend-rt-shaders.ts` |

(1·2는 결함, 3~7은 D 깊이, 8~9는 H, 10은 품질. D-04 메시 편집 모드는 크기·범위가 커서 FIX-OR-FEATURE 질문으로 6절에.)

## 5. 차세대로 분리할 것

- 앱 안 조각(스컬프트)·리토폴로지·UV 편집 화면 — Blender 본체 기능 복제에 가까움(필요하면 '세부 수정' 탭으로 Blender 창을 여는 기존 길).
- 내장 RT 렌더러를 경로 추적(실시간 Cycles급)으로 바꾸기 · Three.js/WebGPU 렌더러 교체(I118-WGSL ASSUMPTION — 결과 화면 렌더러 교체는 범위 밖).
- TD 그림을 내장 3D 장면 텍스처로 실시간 넣기(역방향 GPU 공유) — D-18에서 값·그림 한 장 길은 있음, GPU 공유는 확장.
- Creative Exploration Engine(PR #121 설계) 쪽의 시각 탐색 화면 — G·B 영역 판정에 맡김.
- RayTK ROP를 앱 그래프에서 직접 짓기(공식 파이썬 짓기 길 미확인 — renat-tools).

## 6. 사용자만 할 수 있는 것(USER_ACTION_QUEUE 후보)

1. **(결정 · 새)** D-13: RT가 켜진 장면에서 TD로 보낼 그림 — (가) 멈출 때 TD용 진짜 렌더를 저절로 그림(권장: 'Blender 화면을 TD 안으로' 스위치가 켜졌을 때만 · 실행기 하나라 편집과 차례) / (나) 실시간 근사 화면을 보냄 / (다) 지금처럼 '최종 렌더'를 눌렀을 때만(대신 TD 칸에 이유를 글로). FIX-OR-FEATURE-01.
2. **(결정 · 새)** D-04 메시 편집 모드를 앱 안에 둘지(새 기능) 또는 바깥 Blender 고친 메시 받아들이기만 넓힐지(코드로).
3. **(결정 · 새)** 지시 5절 '실제 예술 작품'과 PROGRAM-FIRST-01("작품 수정은 하지 마") — 새 시각예술 작품 제작을 개발 검증 수단으로 다시 열지(D-22).
4. (기존 83) 실제 GPU WebGPU 입자 1만·5만·15만 측정.
5. (기존 14·62·68) UAT 1~2시간 × 2 · 새 칸 낱말 · 기본 테마.
6. (기존 44·71·72·80) 최소화 창·연결 유지·TD 허가·진짜 TD Tidewell 그림 섞임 PC 확인.
7. (기존 57) Blender 없는 Windows PC에서 한 번 켜기 · GPL 고지 사람 확인.
8. (새) PC 실행본에서 3D 화면 사람 손 조작(고르기·G/R/S·손잡이·여러 물체·실행 취소)과 RT 품질(흰 덩이·'낮음' 단계) 눈 확인.

## 기록

- tide-anim-real(TIDE-ANIM-01 진짜 종단): **시간 초과(20분)로 실패** — 애니메이션 렌더 프레임 5/5장(481~3041)까지는 그려졌고 결과 화면이 타임라인 자리에 맞는 프레임을 보임(스크린샷 b-frame-*), 마지막 '편집하면 무효' 단계(GN 값 고친 뒤 다시 그림)에서 시간이 다 됨(부하 VM · Cycles) → D-12 판정 그대로 '구현 완료·검증 필요'(조용한 기계 재실행 필요). 같은 실행에서 본 것 둘을 결함 H-D8·H-D9로 올림.
- 한계: Notion 체크리스트 원문은 안 봄(공통 지시의 요지만) · PC·실제 GPU 확인 없음 · 스크린샷은 가짜 사이드카(결과 화면 그림이 파란 판 — 실제 품질 판단에 못 씀) · 부하가 높은 공유 VM이라 시간 기준 시험(H-D4·H-D5)은 다시 재야 함.
- Philosophy fit: 조사라 창작 행위를 늘리거나 줄인 것 없음 · 문서의 '완료'를 진짜 종단으로 다시 재서 빨강 3건을 정직하게 드러냄 · 사람 편집 깊이가 AI보다 얕은 곳(D-06·D-10)을 '사람·AI 동등' 원칙 위반 후보로 올림 · 새 패널 없이 기존 레인·노드 그래프를 재사용하는 길을 먼저 권함.
- Implemented by Claude(조사 서브 에이전트) · Reviewed by 없음 · Verified with 위 시험 실행(단위·python 진짜 bpy·e2e 가짜·진짜 Electron+bpy) · Approval pending 6절 1~3.
