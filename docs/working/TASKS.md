> **2026-11-11 GitHub 백업 체크포인트(최신 상태):** SIMREACH·STATE-REDO는 좁은 계약 범위 PASS. OPS-COST는 독립 검토 PASS(고침2/3,17개 시험); 아래 과거 검토 대기 문구는 이 기록으로 대체. STATE-FEEDBACK은3/3 소진·UNVERIFIED로 제품 변경을 WIP 보존. EXTERNAL-PATH는 Blender 실기기 관찰 확보·원문 게이트 미완. PICK-TRACE는 구현 미완·고침0/3, 실제 Claude 세션 한도에 걸린 이력. 전체 R0 완료 아님. 현재 상태·재개 지점·검증 한계: [인계 체크포인트](orca-handoff-20261111/README.md). 사용자 GitHub 업로드 승인; main 병합 승인 아님.
# TASKS — 남은 일 (지금 기준)

문서 역할은 `README.md`. 끝난 것·구현 상태는 `STATUS_REGISTRY.md`(여기에 되풀이하지 않음). 2026-11-05까지의 옛 목록은 `history/TASKS_2026-10-31_to_2026-11-05.md`(그대로 옮김) — 거기서 아직 남은 것은 아래로 옮겼다.
끝나면 이 목록에서 지우고 `STATUS_REGISTRY.md`를 고친다(이야기는 `CURRENT_STATE.md`).

## 사용자가 할 것
- [ ] RUE P2(12-03 · `claude/rue-p2`): Pd 상자·섬(섬 = 트랙 하나 · 계약 자리) · 작품 안 정의(abstraction·[clone]) 앱 안 실행 = 진짜 Pd(D1-T05) · 옛 작품 자동 이전 + 실행 취소 한 칸 · 하나로 보기 Pd 계층 — 엔진 wasm 바뀜 → 독립 검토 대기(기록 PD 계획 §15)
- [x] FAKE-TD-NET-01(11-22~23 무인 · `claude/fake-td-net`): 가짜 TD도 다른 망 사이 선을 안 이음 · Pick 시험 9개 Select TOP 경유 · 숨은 결함 둘 고침(사본 실험 Select가 원본을 읽음 · AI 짓기 TD 틀의 다른 망 선) · 파이썬 전체 297 통과(망 분리 안 — 7414 Frame 포함) → `claude/ui-r5`에 합치기 · PC: AI 짓기 TD 그림이 결과에 나오는지(CURRENT_STATE FAKE-TD-NET-01)

- [ ] FLAKY-CHAIN(11-22 무인 · `claude/flaky-chain`): 진짜 종단 TRACE-01·CHAIN-01 부하 흔들림 원인 셋 고침(제품 BAR-STILL-01 보기 단추 30px 움직임 · 시험 TRACE-SIZE-01·PROFILE-FRESH-01) — 부하 중 5/5 → `claude/ui-r5`에 합치기 · 전체 `npm run check` · PC에서 결과 화면 도구가 숨은 채 '구조' 바로 누르기 확인 · 결정: BAR-STILL-01 코드로 처리(DECISION_REQUESTS 같은 이름)
- [ ] PK-06 외부 다리 VM 몫(11-22 무인 · `claude/pk06`): 진짜 bpy로 다리 고르기 정답표 18/24 → 결함 둘 고쳐 24/24(인스턴스 주인 = `parent` · 컬렉션 원본) · 시험 8 — ui-r5에 합치기 · 남은 것: PC Windows Blender에서 실제 뷰포트 클릭(PC 묶음 10번)

- [ ] PK-02·PK-18(11-22 무인 · `claude/pk0218`): 내장 Blender 길 — 새 장면 뒤 구조가 옛 장면을 붙잡던 것 · 가져오기 실행 취소 뒤 빠진 사본 · 짓는 도중 끊김을 '지었음'으로 보이던 것 고침 · 진짜 종단 2(고치기 전 실패 확인) → ui-r5에 합치기 · 전체 검사 · PC: Windows Blender File > New·장면 목록(기기 키트 3·4단계) · 결정: 끊기기 전 AI 장면 되살리기(DECISION_REQUESTS PK18-KEEP-MIDBUILD)
- [ ] AI-MAX-LINK-01(11-22 무인 · `claude/ai-max-link`): 대화 → Max 값 잇기(그 부름 안에 지은 숫자 상자 · 보내기 노드) · Max MCP 줄에 월드 시계 받기 — 구현·VM 시험 끝 → ui-r5에 합침 · PC: 같은 대화로 다시(요청표 87) · 결정: Blender 면적 → Max 길 (가)/(나)/(다)(DECISION_REQUESTS)
- [ ] BLEND-MAX-01(11-23 · `claude/blend-max` · 사용자 결정 ①(가)): 그물이 내장 Blender 잰 값(사이드카 지금 값)을 읽어 기존 Max 보내기 노드로 — 구현·VM 시험(단위 · e2e 가짜 사이드카+가짜 Max · 진짜 bpy+가짜 Max TCP) 끝 · PC: 진짜 Max 숫자 상자(요청표 92) · 소리 엔진은 이 값을 아직 안 받음(그물만)

- [ ] LIVE-REATTACH-01(11-22 무인 · `claude/live-reattach`): Live 장치에도 MAX-REATTACH-01 지킴이(cw_live.js alive 감시 · 장치 다리 상자 `@restart 1`) 구현·VM 시험 끝 → ui-r5에 합치기 · PC: 새 CW Bridge.amxd를 넣은 뒤 Live 켜 둔 채 앱만 껐다 켜기 확인(요청표 89)
- [ ] MAX-REATTACH-01(11-22 무인 · `claude/max-reattach`): 다리 js 멈춤 막기·[js] 지킴이·`@restart 1` 구현·VM 시험(진짜 Node 자식 프로세스 + 진짜 7424) 끝 → ui-r5에 합침 · PC: 지금 Max는 `script start` 한 번(요청표 85) · 업데이트 뒤 Max 켜 둔 채 앱만 껐다 켜기 확인 · Live 장치(CW Bridge.amxd)는 같은 지킴이 아직 없음

- [ ] CW-906·CW-903(11-22 무인 · `claude/cw906-checker` · R4 남은 일 8번): 점검기 맹점 둘 보강(REACH-RATIO-01) · 새로 잡힌 배치 결함 둘(Result 뒤로 도는 선 · 법칙 간격) 고침 · Mapping·TD 값 칸 공통 숫자 칸 → ui-r5에 합치기 · 전체 검사 · PC에서 새 실행본 화면 점검 다시(요청표 84) · 남음: CSS 중복 정리(디자인 확인과 함께) · `keyboardAll`·두 모니터·2시간(사람 칸)
- [ ] I118 1~2단계(#118, 11-22 무인): 점 밀어내기 CPU 기준 · WGSL compute·draw · CPU↔GPU 대조(SwiftShader 차 0) · CPU 대체 표시 구현·VM 시험 끝(`claude/i118-particles`) → ui-r5에 합치기 · 전체 검사 · Windows 실제 GPU 1만 실측(요청표 83) · 3단계 VM 몫 부분(11-23 `claude/i118-step3`: 노드·결과 보기·Undo·저장·월드 레인·늦은 답/세대/손실/해제) · 남은 것: 결과에서 입자 고르기·상태 포착·재생·오디오 전후·ui-r5 합치기 · Three.js TSL 비교 확인(DECISION_REQUESTS I118)
- [ ] ART-TIDEWELL-01 통합(11-22 무인 · `claude/art-int`): 작품 파일·진짜 종단·WAV 끝 → `claude/artwork-tidewell`에 합침 · PC에서 작품 파일 열고 TD·Max·AI 확인(요청표 81) · 판단 둘: 성능 병목(잇기마다 장면 전체 메시 — 고칠지) · 박 봉우리가 확률로 안 들린 박도 따를지(ARTWORK 6-I 결함 2·7)

- [ ] OPEN-BLEND-NEAR-01(11-22 무인 · `claude/open-blend-near`): 작품 파일 옆 같은 지문 .blend를 열 때 가져옴 — 구현·진짜 종단 통과 → `claude/ui-r5`에 합침 · PC에서 작품 파일+.blend 한 폴더로 「조수정」 열기 확인 · 형제 폴더 판단(DECISION_REQUESTS)
- [ ] SOAK-01(11-25 · `claude/core-soak`): 장시간 구동 틀·VM 짧은 판 통과·SOAK-NOTE-TEXT-01 고침 → 합침 · PC 설치본에서 CW_SOAK로 소리 시험 작품 60분(CURRENT_STATE SOAK-01 '켜는 법') · 그다음 조수정(내장 Blender·그물) 같은 틀
- [ ] PERF-LINK-01(11-22 무인 · `claude/perf-link`): 잇기 한 바퀴·화면 멈춤 고침·진짜 종단 단언 끝 → `claude/artwork-tidewell`(또는 ui-r5)에 합침 · PC(GPU)에서 Tidewell 재생 중 3D 갱신·화면 멈춤 확인 · 재생 중 월드 프레임 2.5 s 간격(ASSUMPTION PERF-FRAME-BUSY) 괜찮은지
- [ ] ART-TIDEWELL-01 통합(11-22 무인 · `claude/art-int`): 작품 파일·진짜 종단·WAV 끝 → `claude/artwork-tidewell`에 합침 · PC에서 작품 파일 열고 TD·Max·AI 확인(요청표 81) · 판단 둘: 성능 병목(잇기마다 장면 전체 메시 — **PERF-LINK-01로 고침**, 위 줄) · 박 봉우리가 확률로 안 들린 박도 따를지(ARTWORK 6-I 결함 2·7)
- [ ] ART-TIDEWELL-01 TD + TD-BACK-01(11-22 무인): TD 빌드 글·GLSL·되돌림 길 구현·시험 끝(`claude/art-td`) → `claude/artwork-tidewell`에 합침 · PC 진짜 TD에서 빌드 글 실행 + 밝기 → Max 잔향 확인(요청표 80) · "코드로/기능으로" 답(DECISION_REQUESTS TD-BACK-01)

- [ ] I119-A·B(#119, 11-22 무인): 지연 사건 짝짓기·포트 한 표·같은 대상 재연결 구현·VM 시험 끝(`claude/i119-latency-ports`) → ui-r5에 합치기 · 전체 검사 · Windows·TD·Max 지연 실측(요청표 82) · 11-23 `claude/i119-rest`: TD·창 Blender·Max 다리가 안정 ID를 줌 + 그물 판 미해결 줄에 '바로 다시 고르기' 단추(VM 시험) — 남음: TD·Max 실앱 확인(요청표 91) · 내장 Blender GN 잇기 판의 다시 고르기 단추 · Live 다리 ID · 사건 장부를 진단 화면에
- [ ] LAT-COMP-01(11-25 `claude/core-lat`): 앱별 지연 재기·보정(공통 시간표 칸 안 · 기본 끔) 구현·VM 시험 끝 → ui-r5에 합치기 · PC 재기·귀 확인(요청표 94) · 저장 자리 결정(95) · 공통 예약 TD 실행기 확인 없이 보냄(왕복 안 쌓임) 물을 것
- [ ] MAT-NODES-01(11-21 19:09): 재질 노드 그래프 구현·시험 끝(`claude/mat-nodes`) → ui-r5에 합침 · 전체 검사 · PC에서 눈으로 · 숫자 설정·색 램프·이미지·안쪽 그룹 편집은 안 함
- [ ] MAT-NODES-02(11-22): 색 램프·곡선 점·숫자/참거짓 설정 편집 구현·시험 끝(`claude/mat-nodes-2`) → ui-r5에 합침 · 전체 검사 · PC에서 눈으로 · 진짜 Electron 종단에 램프·곡선 단계 더하기 · 램프·곡선 노드 빼기/더하기·곡선 tone/level·GN 화면 편집은 안 함
- [ ] NO-SOLARPUNK-01(11-21 19:09): 솔라펑크 예제·세계수 제거 끝(`claude/no-solarpunk`) → ui-r5에 합치기 · 전체 검사 · 새 시험 짓기(probe-build)를 실제 Blender·TD·Max에서 한 번(요청표 77)
- [ ] GN-NODES-01(11-21 15:26): 구현·시험 끝(`claude/gn-nodes`) → ui-r5에 합침 · 전체 검사 · PC에서 눈으로 · 재질 노드 그래프는 안 함
- [ ] WORLD-TIME-4(11-21 19:09 "아직 안된것 일단 구현하고"): 타임라인이 잡은 값 표시(노브·노드 카드 ⏱·그 레인으로) · 손 고침 = 그 자리에 점(ASSUMPTION WORLD-LANE-TOUCH — 사용자 확인 대기) · 쉬기 · 여러 점 편집·곡선·복사/붙이기·눈금 · 진짜 libpd/진짜 UDP 검증 구현·시험 끝(`claude/world-time-4`). 남음: ui-r5 합치기 · 전체 검사 · PC 확인 목록(CURRENT_STATE) · 장면 막대·XY·AI 값 바꾸기의 점 넣기.
- [ ] WORLD-TIME-01(11-21 15:27): 시계·따라가기·타임라인 칸·값 레인·편곡 잇기 구현·시험 끝(`claude/world-time`) → ui-r5에 합치기 · 전체 검사 · PC에서 TD·Max·Blender가 따라가는지(요청표 76)
- [ ] ARRANGE-3(11-22): 여러 클립 트랙 사이 같이 옮기기 · 여러 클립 복제 · 클립 이름 · 편곡 길이 레인 확대 구현·시험 끝(`claude/arrange-3`) → ui-r5에 합치기 · 전체 검사 · @realtime 편곡 e2e를 조용한 기계에서 다시 · PC 확인
- [ ] ARRANGE-2(11-21 19:09): Claude의 시퀀서 짓기(app_music) · 앞 자르기 · 트랙 사이 옮기기 · 여러 클립 · 편곡 길이 오토메이션 구현·시험 끝(`claude/arrange-2`) → 합치기 → PC에서 진짜 Claude로 확인(남음)
- [ ] ARRANGE-01(11-21 15:27): 모델·엔진·편곡 화면 구현·시험 끝(`claude/arrange`) → 합치기(월드 타임라인 seek 잇기) · 전체 검사 · 남은 것(AI 단계 말 · 레인 늘리기 · 왼쪽 끝 · 트랙 사이) · 사용자 청취(요청표 75)
- [ ] VIEW3D-04(11-21 19:09): 돌리기·크기 손잡이 · 여러 물체 함께 고치기 · 머리글 잘림 — 구현·시험 끝(`claude/view3d-4`) → ui-r5에 합침 · 전체 검사 · PC 확인
- [ ] VIEW3D-01(11-21 15:26): 구현·시험 끝(`claude/view3d`) → 합침 · 전체 검사 · PC에서 화질·둘러보기·G/R/S 확인
- [ ] SPEED-PAR-01(11-21 14:50): 구현·시험(fake) 끝(`claude/speed-par`) → 합치기 · PC에서 진짜 Claude 여럿이 동시에 짓는지·시간
- [ ] SPEED-SLIM-01(11-21 14:50): app_recipe·요청 줄이기 구현·시험(fake) 끝(`claude/speed-slim`) → 합치기 · PC에서 첫 결과까지 걸린 시간 재기
- [ ] PHYS-TO-MAX-01 뒤: 실제 Max 9에서 `evidence/PHYS2MAX-20261118/maxpat/*.maxpat`을 열어 gen~ 값이 Max 뜻 모형과 같은지(PC) · 앱 안 내장 Blender 장면에서 바로 "Max로 다시 짓기" 길(화면 — FIX-OR-FEATURE-01로 물을 것) · 사람이 만든 실제 .blend로 재기
- [ ] ISOLATE-01·COMBINE-01 뒤: 사람이 만든 실제 복잡한 Max·Blender 작품으로 원리 분리 재기 · 잘라 낸 .maxpat을 실제 Max에서 열기(PC) · 형상·필드 노드까지 · "원리 하나만 잘라 내기" 칸 낱말·자리 사용자 확인(ASSUMPTION) · 결합 전용 화면이 필요한지(FIX-OR-FEATURE-01)
- [ ] MAX-FEEDBACK-01 뒤: 실제 Max에서 같은 패치의 수열을 재서 Max 뜻 모형과 대조(PC) · "되먹임 고리 옮기기" 칸의 자리·낱말·기본 입력/그림 식 사용자 확인(ASSUMPTION) · 내장 Blender 장면으로 바로 들여오기 · Windows 묶인 Blender에서 `gn_feedback_from_spec.py` 한 번 — 근거 `evidence/MAXFB-20261118/`
- [ ] **PRINCIPLE-MAP-01 확인(11-18)**: 구조 → 도구 → "원리 지도"의 역할 낱말(입력·처리·출력·상태·시간·모름)과 그 자리가 괜찮은지 · 실제 Max에서 내보낸 `.maxpat`을 열어 값이 맞는지(에이전트는 Max 뜻 모형으로만 견줌) · 자기 프로젝트(.maxpat·.blend)로 역할·빠진 것 목록이 맞는지 — 기록 `evidence/EXTRACT-20261118/README.md`.
- [x] **#112 BLEND-EMBED-01 Windows 실기기(11-18 실측 · 판정 대기)**: 사용자 PC에서 배포 exe + 묶인 `blender.exe`(5.3.0)로 예제 → 물체 클릭 → GN 값·연결 편집 → Undo/Redo → 박 → Spread → 면적 → FM → 저장·앱 다시 켜 열기 → 최종 렌더 → 사람 .blend 가져오기 → #111 첨부 읽기 — 확인 47 통과 · 1 실패(재생 중 최종 렌더 · 요청표 58). 기록 `evidence/BLEND-EMBED-WIN-20261118/` · 도구 `app/tools/blend-win-run.mjs`·`blend-win-slow.mjs`·`integrations/blender-embed/embed-local.ps1`.
- [ ] #112 남은 것: Blender가 설치된 적 없는 PC · `--blender` 한 ZIP 그대로 · GPL 고지 사람 확인(요청표 57) · 재생 중 최종 렌더(요청표 58 결정 뒤).
- [ ] TRACE-01(원인 추적 · 11-18) 남은 것: Windows 배포본 `blender.exe`로 같은 길(시점 고르기·꺼 보기) · 사람이 만든 실제 .blend로 고르기·구조 줄 확인 · 꺼 본 소리 차이를 귀로 · 새 칸 자리·낱말(확정/측정/추정) 사용자 확인. 기록 `evidence/TRACE-20261118/`.
- [ ] 실제 프로그램 확인(Windows · TD · Blender · Max) — `REAL_APP_CHECKLIST.md`. 특히 아직 한 번도 실제로 안 본 것: (TD `send_from_td` Value Change 콜백(TD → 앱)은 2026-11-07 04:41 확인 · Blender "실시간으로 잇기" 양방향(앱 0.6 → Blender "받은 걸 확인했어요", Blender cw_amount 0.27 → 앱이 따라옴)은 04:44 확인), 여러 신호·`/cw/sound`, Blender 화면·잇기, Max 양방향, COMBINE-01 결합, 장시간 사용(GPU·메모리)
- [ ] 직접 써 본 느낌 → 다음 우선순위 다시 정하기
- [ ] WIN-BUILD-Q 답(Windows 묶기·켜 보기 작업을 둘까, `DECISION_REQUESTS.md`)
- [ ] LIB-STORE-Q 답(라이브러리를 이 컴퓨터의 파일로 옮길까, `LIBRARY_STORE_CW204.md` — CW-204)
- [ ] PORT-TOKEN-Q 답(다른 프로그램이 TD·Blender 연결을 가로채지 못하게 비밀 값, `TRUST_BOUNDARY_CW207.md` — CW-207, Windows 확인 묶음과 함께 권장)
- [ ] main 병합 결정(조건: 위 실제 확인 뒤) — PR #52(`loop-c`) · PR #43(`loop-b`)

- [ ] PC 화면의 알 수 없는 앞 창 치우기(Live CW Bridge 장치 화면을 누른 뒤 뜸, 2026-11-07 22:20) → Live의 옛 CW Bridge 장치를 지우고 새로 넣기 — 그 뒤 Claude가 PD-08A 실앱 확인(S1 리듬 가져오기 포함)

## 실제 확인 뒤 Claude
- [ ] MAX-RECONNECT-STORM(7424 연결 되풀이) · LIVE-INPUT-RATE(10초에 30개) · Live 값 글 자릿수 다듬기 · 앱 실행본 다시 배포(렌더 볼륨·잇기 글) · L3 귀로 듣기 · A1
- [ ] A6 MOCK 그림 제거 — Windows 실제 TD 확인 직후(화면이 비는 기간 금지, `VISUAL01_A_DESIGN.md` A6)
- [ ] 확인에서 안 된 칸 고치기

## Claude — 지금 (승인 범위)
- [ ] RUST-PART-01(`claude/rust-perf`): 입자 Rust 판 wasm 짓기·wasm 차등(`particles-diff.ts --wasm`)·벤치 — **BLOCKED**(wasm32 대상 내려받기 403, 질문 Q-RUST-1) · form3d(잇지 않음 — 목표 미달)·push-field(스위치 기본 끔) 끝 · 남은: push wasm 차등 도구(--wasm)·Electron 안 확인
- [ ] CODE-MODE-HYBRID-01 CM-02~08(CM-00 PARTIAL · CM-01 PASS — `claude/cm-core`) · 단계별 상태는 [CODE_MODE_STATUS_20261125.md](CODE_MODE_STATUS_20261125.md)
- [ ] AI-BLEND-KEEP-01(11-22 무인 · R4 남은 일 5번 · `claude/fix-ai-blend-keep`): AI가 MCP로 고친 Blender 장면을 부름 끝에 새 사본으로 떠 둬 작품에(`blend.keep` 한 칸) — 재현·고침·단위·e2e·진짜 bpy·진짜 Electron 종단 끝 → ui-r5에 합침 · 전체 `npm run check` · 다음 업데이트 파일 · PC에서 진짜 Claude로 첫 짓기 → 저장 → 다시 열기 · 남은 것: 부름 도중 사이드카가 죽으면 그때까지의 MCP 고침 잃음 · 떠 둔 사본 정리
- [x] PC-CARD-01 · PC-SMALLBOX-01(11-22 · `claude/pc-fix-card-box`): 동시 짓기 카드 MCP 줄(늦게 끝난 프로그램별 부름 기록이 덮음 · off 빠짐) · TD 그림 앞 작은 칸 겹침 — 고침·desktop·단위·e2e 2 → PC 사람 확인은 다음 업데이트 파일 뒤
- [x] PC-PART-01(11-22 · `claude/pc-part` · 코드로 — 사전 구두 승인): 앱별 부름이 시간 안에 끝 답을 못 줘도 MCP로 고친 것이 있으면 '실패 — 못 지음' 대신 '일부 지음 · 시간 다 됨 — MCP로 N번 고침(남김 · 실행 취소로 되돌림)' · Pd만 고친 부름도 카드 실행 취소가 되돌림 — 단위·e2e(가짜 다리)·desktop 끝 → PC 사람 확인은 다음 업데이트 파일 뒤
- [ ] FIX-MULTI-LANE(11-22 무인 · R4 남은 일 7번 · `claude/fix-multi-lane`): 부모·자식 이중 적용 · 장면 막대/XY/AI가 레인 값을 고칠 때 점 — 고침·단위·e2e·진짜 bpy 끝 → ui-r5에 합침 · 전체 `npm run check` · 다음 업데이트 파일 · 남은 길(버전 가져오기·실험 채택·박자 적용)은 같은 alsoOps로
- [ ] STAB-MUSIC-185(11-22 무인 · `claude/stab-185`): 원인 확정·고침·단위 회귀 시험 끝 → ui-r5에 합침 · 전체 `npm run check` · 진짜 종단 #112를 부하 때 여러 번 · 다음 업데이트 파일에 넣음
- [ ] KEEP-BUILT-01 · FIRST-SCENE-EMPTY-01 · PICK-APPS-OFF-01(11-21 14:36): 구현·시험(단위·e2e) 끝 → P22 업데이트 · PC에서 5분 짓기 결과가 뜨는지(빈 장면에서 · 뺀 Max 안 보임)
- [ ] AI-TIME-5MIN-01(11-21 12:09): 구현·시험(fake) 끝 → 전체 검사 · 업데이트 · PC에서 5분 안에 답이 뜨는지
- [ ] PICK-APPS-01(11-21 12:07): 구현·시험(fake) 끝(`claude/pick-apps`) → 합치기·전체 검사 · 업데이트에 넣기 · PC에서 Max를 끈 채 Max 체크 → 짓기 카드가 긴 부름 전에 묻는지 확인 · 이번 45분 실패의 Max 연결 원인은 따로 조사
- [ ] LIVE-BUILD-01(11-21 09:20 "둘 다"): 구현·시험(e2e-fake) 끝(`claude/live-build`) → ui-r5에 합침 · 전체 검사 · 다음 업데이트 파일에 넣음 · PC에서 진짜 Claude로 첫 짓기를 하며 장면·노드가 짓는 동안 생기는지, 끊겨도 남는지 확인
- [ ] TD-TOKEN-01(11-21 09:51): 구현·시험(fake) 끝 → 합치기·전체 검사 · 업데이트에 넣기 · PC 확인(한 번 허가 → 앱 다시 켬 → 창 없이 연결 · USER_ACTION_QUEUE 72)
- [ ] BLEND-QUALITY-01(11-21 09:22 "일반 블렌더에서 보는 것처럼"): 구현·시험 끝(`claude/blend-quality`) → 합치기·전체 검사 · PC에서 GTX 1660으로 Solid→EEVEE 화질·시간 눈으로 확인
- [ ] AI-SHOW-BLEND-01·AI-DEEP-01·AI-ATTACH-01(11-20 23:03): 구현·시험(e2e-fake) 끝 → 전체 검사 · P19 설치본 · PC에서 진짜 Claude로 첨부+깊게 짓기 한 번 확인(결과 화면 전체에 Blender) · 남은 한계였던 'AI가 MCP로 장면을 직접 고친 것이 다시 열면 사라짐'은 AI-BLEND-KEEP-01에서 고침(위 줄)
- [ ] AUTO-OPEN-01(11-21 09:26): 앱 켤 때 TD·Max도 켜기(기본 켬·끌 수 있음 · 이미 켜져 있으면 두 번째 창 없음) + Claude 부르기 전 깨우기(최대 45초) + 고르기 안내 글 — 단위·e2e 통과 · 남은 것: 전체 검사 · 업데이트 묶음 · PC 확인(요청표 71)
- [ ] AI-R4-01 뒤 남은 것(11-18): CW-706 원문 TEST 01~04를 실제 TD·Max·Blender에서(요청표 55 뒤) · PK-12를 실제 앱 화면에서 고른 소리·그림으로 · 군당 3~5회 반복 · #114 고친 판(3f26d57)을 실제 모델로 다시 · 결정 대기: 식 그림의 상태 줄 거절을 AI 설명에 밝힐지 / 60,000자 넘는 작품의 AI 읽기(`evidence/AI-R4-20261118/README.md`)
- [ ] R0-NOTICE-SWALLOW-01 뒤 전체 `npm run check` 한 번(고친 뒤에는 focused만 돌림) · Codex가 R0-STATE-FEEDBACK-01 판정을 재현 근거로 다시 볼지 결정
- [ ] **R0-PICK-TRACE-01 PT05**(PC에서 도는 세션): 이 커밋으로 네이티브 묶음 다시 만들기 → 공장 Blender에서 Cube 고르기 → "구조에서 보기" → /Cube가 골라져 값이 바로 보이는지 전후 사진 → 손 고르기 → 다시 요청. 순서 `pk-reports/R0-PICK-TRACE-01.md` "PT05 재개 순서". 코드·unit·브라우저는 제출됨(Codex 검토 대기)
- [ ] R0 다음 후보(클라우드에서 가능): TD 고르기 패널의 "구조에서 보기"도 고른 단계로(같은 `open(source, path)` 길 — 새 계약 필요) · 도구 줄의 내부 이름(`node-…tension`)을 노드·값 이름으로 · 외부 그림에서 고른 것을 외부 조각 뜯기(A2)로 잇는 길이 어디서 끊기는지 가짜 데스크톱으로 재현(TEAR-SEPARATE-01 준비)
- [ ] 미병합 PR #88(SCRIPT-CONSOLE-01 — 실기기 확인 먼저)·#89(PK-19 부분)·#90(PK-13 설계, GATED) 처리 순서 정하기(총괄)
- [ ] R0-EXTERNAL-PATH-01(실제 Blender 그림·구조·선택 경로 네이티브 진단): 그림·구조·물체 선택은 지금 실기기에서 됨, "구조에서 보기"가 고른 물체를 선택 안 함(제품 결함, 고침은 새 계약 R0-PICK-TRACE-01 제안) · TD 미실행 · Codex 검토 대기. `pk-reports/R0-EXTERNAL-PATH-01.md`
- [ ] R0-STATE-FEEDBACK-01(담은 상태를 넣지 못하고 처음부터 시작해도 말이 없던 것 + 붙일 때 "그 상태에서 시작"이라고 미리 말하던 것): 구현·자체 시험 제출 → **독립 검토 1 = FAIL**(SF05가 요구한 입자 수 속성 칸 브라우저 증거가 없음 — 낸 것은 3D 형태 Detail · 필수 원문을 구현 전에 안 읽음 · 제품 결함은 못 찾음) → **고침 1/3 제출(입자 수 Count 300→200 브라우저 시험 두 크기 + 원문 감사), Codex 검토 대기 · PASS 아님, 커밋 전**(전체 명령 한 번 원인 미확인 실패 기록 — 보고서 맨 아래 절). 등급: 실패 알림은 "고친 대로 붙이기" 길을 브라우저(화면 두 크기)에서, 붙이고 잇기·도구 쓰기 길은 unit + 소스. 계약이 든 원문 일부 미독(보고서에 목록). 전체 검사·전체 e2e 안 돌림. `pk-reports/R0-STATE-FEEDBACK-01.md`
- [ ] OPS-COST-01(적은-호출 Orca 파이프라인: 상태·대기열·고침 횟수·봉인·기계 검사·짧은 인계를 `tools/orca-pipeline/`로): 구현·활성화, 검토 1·2 FAIL → 고침 2/3 제출(시험 17/17) → **Codex 검토 대기, PASS 아님.** `pk-reports/OPS-COST-01.md`
- [x] R0-STATE-REDO-01(붙이기를 실행 취소했다 다시 실행하면 고른 출발 상태가 말없이 처음부터가 되던 것): 구현·자체 시험 제출 → Codex 판정 1 = **FAIL(SR03: 아직 안 들어간 상태가 같은 ID의 다른 작품으로 샘)** → 고침 1(화면에 있는 작품의 것만 대기열에) 다시 냄 → **Codex 독립 판정 2 = PASS(고정된 SR01~SR06 이 좁은 계약만 — R0 전체·PK·PD·CW·전체 CI 아님, 고쳐 다시 낸 횟수 1/3)**, 로컬 커밋(push·병합 안 함). 증거 등급 그대로: 갈래 바꾸기·파일 열기·도구 쓰기의 다시 실행은 unit + 소스(브라우저 조작 아님), 소리는 브라우저 Web Audio 값(스피커 아님). 남은 것(따로 할 일): 갈래 바꾸기·파일 열기·도구 쓰기의 다시 실행을 브라우저에서 조작하는 시험, 화면 밖 작품의 기록이 움직였을 때의 다시 넣기 · 갈래가 원래 작품의 아직 안 쓴 출발 상태를 물려받게 할지(둘 다 따로 다룰 질문 — 만들지 않음), 기존 `e2e/skill-reuse.spec.ts` 75행의 낡은 기대(소스 근거뿐 — 기준 커밋에서 돌려 재현하지 않음, 범위 밖), 새 시험 26개 시험 목록 등록, `tools/notices.test.ts` 실패(전부터), 전체 검사·전체 e2e·Electron·실제 스피커·사람 확인 안 함. `pk-reports/R0-STATE-REDO-01.md`
- [x] R0-SIMREACH-01(소리로만 결과에 닿는 입자의 거짓 "반영 안 됨" 표시): 구현·자체 시험 제출 → **Codex 독립 판정 PASS(이 좁은 계약만 — R0 전체·PK·전체 CI 아님)**, 로컬 커밋(push·병합 안 함). `ucr-slice.test.ts`의 옛 기대는 총괄이 넓혀 준 범위(그 시험 본문 하나)에서 고침. 남은 것(따로 할 일): 새 시험 7개 시험 목록 파일 등록, `tools/notices.test.ts` 실패(이 PC에 `npm.cmd` 없음 — 전부터, 범위 밖), 전체 검사·전체 e2e·Electron·실제 스피커·사람 확인 안 함. `pk-reports/R0-SIMREACH-01.md`
- [x] PD-11 D-02 파일럿(갈래 `claude/pd-11-pilot`): 토큰·글꼴·한 줄 위쪽 줄·패널 머리줄·노드/단자·ScrubNumber+노브 A/B·명령 검색·알림·우클릭 재질 + 전후 화면(`evidence/PD-11/`) — **사용자 확인 전**, 실제 Windows·Electron 화면 확인 안 함
- [x] PD-11 두 갈래 합치기(A 바탕 + B 라이선스 원문·촬영 도구) · 다듬기 2 CRISP-01(각지고 작게) — 클라우드 검사 통과(e2e 1개 부하 시간 초과, 따로 4번 통과), 실제 PC 확인 전
- [x] PD-11 D-03·D-04: 남은 화면 같은 언어로(버전 나무·나란히 재기·합치기·고른 물체·라이브러리) + 실제 PC 조작 확인
- [x] PD-12 조각 2·3: MIDI 우클릭 배우기(GAP-025) · 기록 노드 기본 보간(GAP-030)
- [ ] PD-12 장면(GAP-023): SCENE-Q 사용자 결정 뒤 · Ableton Link·MIDI clock은 그다음
- [x] PD-13 EXT-ROLE-01 조사(설치는 계정 로그인 필요 — 사용자 결정)
- [x] PD-14 배포 버그(mcp-hub 빠짐·글꼴 경로) 고침 + 새 ZIP 실제 Windows 켜짐 확인
- [ ] PD-11 D-05(사용자): 써 보고 피드백 · 노브 A/B 고르기 · 그다음 반영 · 노브 A/B 중 하나로 정하기(사용자) · 범위 밖 화면(라이브러리·버전 나무·AI 검토·Capture) 같은 언어로 · 우클릭 메뉴를 React Aria Menu로 옮길지(시험 역할 이름 대응 필요) · 남은 11px 한글(라이브러리·버전 나무 등 범위 밖 화면)
- [x] NO-PAID-API-01: 구독 CLI에 종량제 인증 환경 변수 안 넘김(시험: local-models.test.cjs)
- [x] MAP-02 기본 범위: 관찰 범위 → 대상 선언 범위(Blender soft 범위를 구조에 실음)
- [x] DEDUP: FOUR-01 — Max가 이어져 있으면 앱은 같은 계산(scale→mtof·소리)을 안 함(Max 없을 때만 앱이 맡음)
- [ ] 그물(MESH-01) 멈출 때 TD·Max·Blender 값 원래대로 돌리기(감사 result11)
- [x] SHADOW-LATE-01 기본 "미루기"(경계가 있을 때 · at·now는 미룰 곳이 없어 취소)
- [x] KEEP-STARRED-01: 한꺼번에 만든 후보 버전(법칙 후보)은 별표(☆ 남기기) 한 것만 저장 — 버전 나무에서 켜고 끔
- [x] VIEW-POS-01: 구조·나란히 보기마다 구조 화면 위치·확대 따로 기억(e2e)
- [x] MCP-UNDO-01: 뒤에서 지은 것은 앱 실행 취소 한 번으로 통째로 지움(Blender·TD 되돌리기 파일, Max 짓기 물체만) · 다시 실행 = 다시 짓기 — 시험(가짜 데스크톱), **실제 PC 확인 아직**
- [x] MCP-COPY-01(지금 몫): 짓기마다 into 표시, "own"(앱이 새로 만든 시험 장면)만 바로 짓고 사용자 작품 파일 짓기는 받지 않음 — 복사본에 짓고 결과만 여는 길은 사용자 파일 짓기를 만들 때
- [x] 결과 창 타임라인(RESULT-TIMELINE-01): 평소 숨김 · 결과 아래쪽 마우스·T 키로 나타남 · 재생/멈춤·시간 고르기 → TD tree_ctrl(playing·seek·seekid), 작품 시간은 TD tree_clock이 셈 — e2e, **실제 TD 확인 아직**
- [x] BACKGROUND-BUILD-01: Blender·TD·Max를 MCP로 뒤에서 짓기(실제 PC 확인: 20.4초·7.4초·8.1초)

- [ ] Blender가 뒤 프로세스로 자람 프레임 미리 그리기 + TD 실시간 효과(고칠 때만 다시 그림)
- [ ] 프레임 드랍 원인(TD 프레임마다 JPEG) 재기 · 줄이기
- [ ] TD 시작 파일 다리 갱신 · 전체 검사·시험 목록 복구
- [x] TREE-01 세계수(Blender 3D·TD 움직임·이펙트·Max 소리) — 실제 PC에서 잇기 11개 돎 · **2026-11-21 사용자 지시로 제품·데이터에서 지움(NO-SOLARPUNK-01)**
- [ ] TREE-01 남은 것: 스크립트 실행을 MCP로 · 품질 다듬기 · Max 소리 귀로 확인 · Blender 최소화 때 그림 멈춤
- [x] MESH-01 네 프로그램 그물(서로 움직임) — 실제 PC에서 Blender·TD·Max 고리 확인
- [x] MESH-EMBED-01 그물의 Blender 몫을 앱 안 Blender 장면(노출 GN 입력 몰기 + 사이드카 잰 값)으로 — VM 진짜 bpy 종단 통과 · PC 확인 대기(CURRENT_STATE 같은 이름 절)
- [ ] MESH-01 남은 것: LIVE-HANG(Live로 보내면 멈춤, 실제 세 번 — 지금 Live는 받기만) 원인 찾기 → Live 보내기 되살리기 · 결과 화면에 다른 판이 겹침 · Blender 받기는 구조(1초)로 느림 → Blender 값 빠른 길 · 판에서 잇기 더하기(지금은 구조 화면에서 노드로) · Claude가 그물을 짓게(받기·보내기를 AI 노드 목록에)
- [x] FOUR-01 네 프로그램 한 작품 + TD 합친 화면 위 고르기·뜯기·결합(실제 PC 2026-11-08 16:20)
- [ ] FOUR-01 남은 것: "같이 받는 것" 체크 유지 · TD 시작 파일(CW_Start) 새 /cw_probe로 다시 설치(사용자 TD에서) · 앱 그림→TD를 작품 설정으로 저장할지(사용자 확인) · Claude가 외부 프로그램 노드까지 골라 짓기(AI 노드 목록에 외부 연결)
- [ ] MAX-AUTO-RELOAD: Max가 바뀐 패치를 저절로 다시 열면 loadbang이 안 돌아 다리가 멈춤 — 다리 쪽에서 스스로 다시 시작하는 방법 찾기
- [x] 오늘 프로토타입: 빈 작품에서 Claude가 짓기 → 적용 → 결과(소리·3D) → 뜯기 (실제 PC 앱 확인 2026-11-08 15:12)
- [ ] AI 투입(사용자 2026-11-08, 기본 = 구조+결과): Laya 라우팅 → MAP-Elites → DDSP → Wekinator식·CLAP → 추가 재료(ACE-Step·RAVE·AudioSep·SAM 3·VGGT, "구조 없는 재료" 표시) — 11-16 부분(`AI_MODELS_IMPLEMENTATION_20261116.md`): 규칙 라우터(Laya 아님)+Laya 다리 · MAP-Elites · 학습 없는 DDSP · 재료 목록(설치 전). 남음: 실제 Laya·단일 LLM 측정(요청표 40·41) · Wekinator식·CLAP · 재료 설치
- [ ] AI 새 작품의 내보내기(WAV·Live 클립·Max 패치·저장)도 실제 앱에서 한 번씩 — 지금은 다른 작품에서만 확인
- [ ] 마스터 플랜(PR #61) PD 순서: PD-00~08 첫 판·첫 조각 완료(PR #65, 각 `PD0x_*.md`) → 다음 PD-09 · PD-08 남은 것: 다른 노드·소리 샘플·사건 관계, 대응 규칙 고르기 · PD-07 남은 것: 그림·3D 쪽 새 계산 원리, 임의 코드(CODE-NODE-Q 답 필요)
- [ ] real-app 버그 수정 순서: `BUGFIX_PLAN_20261106.md` 2절(STREAM-PICKER-REACH → EXT-UNKNOWN-NOTICE → RESUME-FLUSH·NODE-DRAG-015 확인 → AUTO-RECONNECT-CHECK)
- [ ] WIN-BUILD-Q 답이 오면: 손으로 시작하는 Windows 묶기·켜 보기 작업 만들기(`DEV_CHECKS.md` §8)

## Claude — 품질 감사(PR #50) 남은 것
- [x] Q-08 매체 다리 계약(지금 있는 Blender → TD 길, MEDIA-CONTRACT-01) — 남은 것: 그림 시각·번호, 범용 다리(소리·센서·임의 방향), real-app 2.8·2.9
- [x] Q-15 첫 조각(LAT-STAGE-01): 잇기 지연 예산 + Blender 빠른 확인 — 남은 것: 값에 시각, 잇기 중계를 앱 밖으로(같은 계산을 두 곳에 두지 않는 방법부터), 앱에서 지연 보이기, real-app 2.10
- [ ] Q-13 AI 전문 작업 전체 · Q-24 · Q-27 · Q-30
- [x] Q-12 LOOP-FIX-01: Delay 없는 고리 — 소리도 판정대로, 계산 폭발 막음, 사람 말 이유 + "Delay 넣어 풀기"
- [x] Q-12 RANDOM-BROKEN-01: 랜덤이 Delay 없는 고리 후보도 남김(사용자 승인 RANDOM-BROKEN-Q)
- [ ] Q-12 다음: 다른 종류의 실행 불가 후보, 자라난 그물을 MOCK 그림도 따르게(또는 그림 쪽 실제 실행), 새 노드 종류
- [x] Q-20 CAUSE-PROBE-01: 하나씩 꺼 보기(소리) — 남은 것: MOCK 그림·TD 픽셀 → 원인
- [x] Q-16 AUDIO-REAL-01: 진짜 Web Audio로 FM 공식·클리핑·NaN·끄기 확인 — 남은 것: 실제 장치·xrun(real-app)
- [ ] 근본이 남은 것: Q-05 DB·자산 저장소 · Q-10 Closure 나머지(EXT-CLOSURE-01·BIND-EDIT-01 뒤: 실제 상태 슬롯·effect 선언을 다리에서 받기, Capture/Trace/Evidence 참조, 앱 안 움직임 재료, Blender 부모 채우기) · Q-12 원리 자체를 만드는 급진 탐색 · Q-18 외부 식 근본 격리 · Q-20 픽셀 → 원인

## 나중 (우선순위 미정 — 옛 목록에서 옮김)
- **마스터 플랜에 더함(사용자 2026-11-08 21:13):** ① 결과 화면에서 고르고 뜯기 — 외부 프로그램 작품에서(요소별: 움직임·물체·빛 따로, 통째로도 · TEAR-SEPARATE-01) "굉장히 중요" ② AI 쪽(Laya 승인 LAYA-01 · 그림·소리 입력 · 기능 묶음) ③ 외부 실물 프로젝트 분석(EPL-01) ④ 곡선·모듈레이션 정밀 편집(DL-067 파라미터 레이어) ⑤ 공연·설치용 기능(관객 화면 여러 개·비상 버튼·장면 저장·전환·전시 자동 진행·원격·MIDI learn) ⑥ 배포 때 라이선스 고지(GPL·THIRD_PARTY_NOTICES — 마스터 플랜 배포 검증에 이미 있음)
- [~] UX-MULTISELECT(2026-11-07 첫 조각: 공통 규칙 `app/src/app/list-selection.ts`(단위 5) + 작품 목록에 적용(Shift 범위·Ctrl 더하기/빼기·Ctrl+A, 구조 화면에 같이 표시, Delete로 함께 지우고 실행 취소 한 번 — e2e, **real-app 2026-11-07 01:21 Windows 실행본 확인**: Shift 4개·Ctrl로 하나 빼기·Delete 3개·Ctrl+Z 한 번에 연결까지 복구). TD/Blender 구조 OP: Ctrl/Shift+클릭 = 함께 뜯을 위쪽 단계 더하기/빼기, 아래쪽 단계를 누르면 새 기준, 흐름 밖 단계는 이유를 말하고 더하지 않음 — e2e 2026-11-07, **real-app 01:33 실제 TD에서 turn+look → out_picture로 기준 옮김 확인**. 라이브러리: 클릭·Shift·Ctrl·Ctrl+A, 여럿이면 함께 지우기·폴더 정하기(되돌리기 한 번) — e2e 2026-11-07, real-app 01:42 Shift 3개·풀기 확인. 남은 자리: 시간 막대 순간. 버전 목록은 누르면 그 버전으로 가는 목록이라 여러 개 고르기와 겹침 — 쓸 곳은 "여러 복사본 한꺼번에 지우기"뿐이라 미룸(실행 취소 묶음 설계가 필요)): 익숙한 프로그램식 선택 편의를 여러 곳에(사용자 2026-11-06 21:07): 클릭 뒤 Shift+클릭으로 사이 항목 전체 선택, Ctrl+클릭으로 하나씩 더하고 빼기, Ctrl+A. 후보 자리: 라이브러리 목록, 작품 목록, 버전 목록, TD·Blender 구조의 OP 고르기, 시간 막대의 순간. 기존 "익숙한 프로그램식 기본값 + 사용자 변경" 단축키 요구(GAP 단축키)와 한 묶음으로. 기존 동작(한 개 선택·Undo)은 줄이지 않고 더하기만. 목록마다 따로 만들지 말고 하나의 공통 선택 규칙으로
- [x] STREAM-PICKER-REACH(2026-11-07 고침, real-app에서 "TouchDesigner로 보내기" 칸이 꽂힌 것 없이 보임 확인 · 소리 켜기 확인은 밤이라 소리를 내지 않으려고 미룸): TD로 보낼 것 고르기(실제 소리 변조 지수 등)가 "꽂힌 것" 패널 안에만 있어서, 3D 물체에 움직임을 꽂기 전에는 보이지 않음 — 실제 TD 그림이 앞에 있으면 MOCK 장면(꽂을 3D 물체)이 숨어 사실상 도달 불가(real-app 1.10에서 발견, 2026-11-06 20:40). 목록 1.10·1.11이 이 때문에 막힘. 고칠 방향: 연결 상태 옆에 항상 보이게(UX-SIMPLE-01). 실행본 새로 묶어야 확인 가능(WIN-BUILD-Q)
- [x] COPY-DELETE(2026-11-07 구현, e2e: 버전 나무의 "복사본 지우기" → TD unbranch, 실행 취소로 같은 id·같은 값으로 다시 만듦; 이번 실행에서 만든 복사본만 — 되살릴 기록이 없으면 단추를 막고 이유. **real-app 확인 2026-11-07 01:10**: 실제 TD 복사본을 지우고 Ctrl+Z로 되살림, TD가 둘 다 적용 답): TD 복사본(`/cw_versions/v_*`)을 앱에서 직접 지우는 기능(사용자 2026-11-06 20:38, real-app 1.9 뒤). 지금은 실행 취소로만 지워짐. 지울 때도 우리 `/cw_versions` 안만, 실행 취소/다시 가능하게 · **알림(2026-11-07 02:30, e2e)**: 지운 복사본은 목록에서(마지막이면 버전 나무 칸도) 사라져 그 자리의 결과 글이 안 보였음 → 결과를 앱 알림으로도(`app-notice.ts`). real-app 02:23 실제 TD 복사본 지우기에서 알림 확인.
- [x] FPS-QUANT(real-app 2026-11-07 발견·수정, fake-sdk 1 — 옛 코드에서 2초 40장(초당 20) 확인): 앱 상태 줄에 TD 그림이 "보통·초당 30장"인데 초당 15장. 원인: TD가 프레임마다(60fps=16.7ms) 부르는데 "지난 그림에서 33.3ms 이상"을 두 번째 프레임(33.2ms)에서 아슬아슬하게 놓쳐 세 번째까지 기다림 + 단계 그림이 끼면 더 줄어듦. 15% 일찍 허용 → 60fps TD에서 2프레임마다(초당 30). Blender 그림(15장 목표, 9장 보임)에도 같은 여유. **real-app 03:14**: 실제 TD에 새 글을 넣고(시작 파일도 다시 저장) Blender 다리도 다시 불러온 뒤 앱 상태 줄 TD 약 27장/초(전 15장). Blender는 9장 그대로 — 원인(코드): 다리가 3D 화면 다시 그리기를 50ms마다만 요청(TICK_SECONDS)하므로 15장 목표에서 2번에 1번 = 초당 10장이 상한. 30ms마다 요청하면 15장이 되지만 Blender 화면 그리기가 50% 늘어 2.10(Blender 버벅임) 기준과 부딪힐 수 있어 그대로 둠 — 사용자와 함께 2.10을 볼 때 정하기.
- [x] SOAK-RENDERER(2026-11-07, 도구 `app/tools/soak.mjs`, 검사 묶음 밖): 가짜 TD·Blender가 실제 속도로 그림·구조를 보내는 동안 화면의 JS heap — 150초 4.0→5.4MB, 400초 4.0→5.1MB(늘지 않음), DOM 431→415. 확인 못 함: GPU·blob 메모리·Electron 본체(작업 관리자가 관리자 권한이라 이 연결로 못 봄).
- [x] AI-ERR-TEXT(real-app 2026-11-07 발견·수정, 단위 2 + e2e 1 — 옛 CSS에서 실패 확인): 사용자 PC에 Ollama가 꺼져 있어 "로컬 AI에게 제안 받기"가 실패하는데 ① AI 패널을 최대화하면 오류 띠가 패널 밑에 가려 아무 일 없는 것처럼 보였고 ② 글이 "Error invoking remote method 'cw:local-ai': Error: Local AI unavailable: connect ECONNREFUSED…" 개발용 그대로. 이제 오류 띠는 패널 위로, 글은 "로컬 AI(Ollama)가 켜져 있지 않아 … Ollama를 켠 뒤 다시" + 원래 원인. Ollama를 켜는 것은 하지 않음(사용자 PC에서 서비스 시작). real-app 02:48 실행본: 최대화한 AI 패널 위에 새 글로 보임 확인.
- [x] EDGE-HALO(real-app 2026-11-07 발견·수정, e2e — 옛 CSS에서 실패 확인): 결합 보기·TD 구조에서 식 참조 선이 굵은 회색 띠로 보임. 원인: `.td-ref-edge path { stroke-opacity:.8 }`처럼 `path` 전체를 고른 규칙이 React Flow의 잡기용 투명 길(interaction, 굵기 20)까지 보이게 함. 선 모양 규칙을 `.react-flow__edge-path`로 좁힘. real-app 02:41 결합 보기에서 가는 선으로 보임 확인.
- [x] SPLIT-CROWD(real-app 2026-11-07 발견·수정, 화면 확인): "나란히"에서 결과 칸이 좁으면 아래 단추가 글자마다 줄바꿈(라/이/브/러/리)되고 안내 글·"실제 구조 보기"가 버전 막대·단계 띠와 겹침. 결과 칸 너비 기준(container query 980px): 안내 글 숨김, 단추 줄 감싸기, 버전 막대·단계 띠를 위로. real-app 02:35 실행본 "나란히"에서 겹침 없음 확인.
- [x] TOAST-STUCK(real-app 2026-11-07 발견·수정, 단위 1 — 옛 코드에서 실패 확인): 아래 알림이 몇 분씩 안 닫힘. 원인: Toast의 닫기 시계가 부모가 그릴 때마다 새로 만드는 onDone에 걸려 있어, TD 그림·구조가 올 때마다 처음부터 다시 돎. 이제 시계는 글·단추가 바뀔 때만. real-app 02:29 실행본: TD가 붙은 채 "버전 1개도 되살렸어요" 알림이 몇 초 뒤 닫힘.
- [x] PANE-REFIT(real-app 2026-11-07 발견·수정, e2e 1 — 옛 코드에서 실패 확인): 구조 → 나란히로 칸이 좁아지면 TD/Blender 실제 구조가 옛 칸 크기로 맞춰져 Scene 노드가 오른쪽 패널 밑에, Camera가 아래로 잘렸다. 크기 변화 뒤 React Flow가 새 크기를 잰 다음(두 프레임 뒤) 다시 맞춘다. 직접 확대·이동한 뒤에는 그대로 둠. 실제 앱(04:57): 나란히에서 Blender 구조 5개 노드가 모두 칸 안에 보임. 우리 구조(structure.tsx)는 칸 크기가 바뀌어도 아예 다시 맞추지 않아 아래 줄이 잘렸다 → 같은 방식 적용(e2e 1, 옛 코드에서 실패 확인). 실제 앱(05:03): 나란히에서 우리 구조 9개 노드가 모두 보임. 보강: 선 하나 빼서 아래 목록이 한 줄 줄어드는 작은 높이 변화나 누르고 끄는 중에는 다시 맞추지 않음(폭 24px·높이 120px 이상만), 확대/축소 버튼도 '직접 옮김'으로 쳐서 그대로 둠, 맞추기 버튼은 자동 맞춤을 되살림(단위 4·EDGE-VCV/칸 교환 5회 반복 통과 — 처음 버전에서 이 두 시험이 가끔 실패해 찾음). 실제 앱(05:20) 다시 확인.
- [x] HINT-ON-PICTURE(real-app 2026-11-07 발견·수정, e2e 1): 결과 화면 아래 안내 글("오른쪽 아래 단계 띠에서…")이 밝은 TD 그림 위에서 회색 글이라 읽히지 않았다 → 어두운 받침 + 밝은 글. 실제 앱(05:20): 읽힘 확인.
- [x] LIBRARY-ESC(real-app 2026-11-07 발견·수정, e2e 1 — 옛 코드에서 실패 확인): 라이브러리가 Esc로 닫히지 않았다(L·× 버튼만). Esc는 맨 위에 열린 라이브러리를 먼저 닫음, 글 입력 중 Esc는 입력 쪽이 먼저(라이브러리 그대로). 실제 앱(05:40): L로 열고 Esc로 닫힘 확인. 버전 나무도 같은 규칙(e2e 1, 옛 코드에서 실패 확인) — 실제 앱(05:55): 나무 열고 Esc로 닫힘. 합치기 창도 Esc로 닫힘(닫기 = 아무것도 안 바꿈, e2e — 옛 코드에서 실패 확인; 실제 앱엔 우리 버전이 없어 실제 앱 확인 못 함).
- [x] BLENDER-F32-NOISE(real-app 2026-11-07 발견·수정, fake-sdk 1): Blender 구조에 Camera Location X가 7.358891487처럼 보임(32비트 실수를 64비트로 넓힌 자국). 다리가 32비트로 정확히 나타나는 값만 같은 32비트 실수인 가장 짧은 소수로(7.3588915) 보냄 — 사용자 속성 같은 64비트 값은 그대로. 짧게 보인 값으로 고치기·실행 취소(expect)도 그대로 됨. 실제 앱(04:31): 다리 다시 불러온 뒤 Blender 상세 구조 Camera Location X = 7.3588915, Rotation Z = 0.8149282로 짧게 보임 확인.
- [x] OSC-F32-NOISE(real-app 2026-11-07 발견·수정, loopback 단위 1): TD의 `send_from_td`(Value Change 콜백 → OSC 7411)를 처음 실제로 확인 — TD에서 from_td를 0.73으로 바꾸니 앱 Mapper Amount가 따라옴(받은 값은 실행 취소로 돌아감). 그런데 값이 0.7300000190734863으로 저장·표시됨(OSC ,f = 32비트 실수를 64비트로 넓힌 자국). 이제 같은 32비트 실수인 가장 짧은 소수(0.73)로 받음 — 잃거나 만들어 내는 값 없음. real-app 04:41 새 실행본: TD에서 0.37 → 앱 "전송할 값: 0.37" · "TouchDesigner에서 받음 · 0.37". 시험 뒤 Mapper 0.6·from_td 0.5로 되돌림.
- [x] MANUAL-STALE(real-app 2026-11-07 발견·수정, 단위 + e2e): 앱 안 매뉴얼이 지금과 틀린 말을 함 — "실제 오디오는 생성·재생되지 않습니다"(지금은 소리 켜기로 Web Audio), "실행 취소는 문서 변경에만"(지금은 TD·Blender 값 바꾸기·꽂기·복사본도 함께), "TD로 OSC만 보내고 수신 확인 안 함"(지금은 TD·Blender가 적용했다고 답함). 고치고 "실제 구조(TouchDesigner·Blender)"·"라이브러리" 항목을 더함(뜯기·여기서부터 다시·시간 막대·여러 개 고르기·내보내기/가져오기).
- [x] EDGE-LIST-TEXT(real-app 2026-11-07 발견·수정, e2e): "연결 편집 · 키보드 대안" 목록이 내부 id(edge-sensor-mapper, 새 선은 긴 무작위 id)만 보여 줌 → "Sensor/Noise · Signal → Mapper · Signal"처럼 노드·단자 이름으로(id는 마우스를 올리면). real-app 04:22 확인.
- [x] NODE-ADD-OVERLAP(real-app 2026-11-07 발견·수정, 단위 1): "노드 추가"한 노드가 늘 왼쪽 위 근처에 놓여 Mapper를 덮음. 이제 지금 노드들 아래 빈 줄 왼쪽 끝에(가장 아래 노드 + 160). real-app 04:05 확인. 복제도 원래 노드 아래 빈 자리로(전에는 +40px로 원래를 덮음, 단위 1). + NODE-REVEAL(e2e — 옛 코드에서 실패): 고른 노드가 화면 밖이면(새로 추가·작품 목록에서 고름) 확대는 그대로 두고 그 노드로 옮겨 보여 줌. real-app 04:11: 노드 추가 → 새 노드가 화면 가운데로.
- [x] TD-REFIT(real-app 2026-11-07 발견·수정, e2e — 옛 코드에서 실패 확인): 꽂기를 실행 취소한 뒤 TD 구조가 화면 왼쪽 위에 몰린 채 남음(화면 맞추기는 칸 크기가 바뀔 때만). 사람이 직접 옮기거나 확대하지 않았으면, 보이는 단계 목록이 바뀔 때 다시 맞춤(값만 바뀌면 그대로).
- [x] TD-PLUG-OVERLAP(real-app 2026-11-07 발견, 단위 1, real-app 02:15 다시 꽂아 겹치지 않음 확인): TD 구조 화면에서 꽂힌 /cw_plugged 안의 OP가 /cw_probe OP 위에 겹쳐 보임(TD 자리 값은 COMP마다 따로). TD만: 결과 COMP는 그대로, 다른 COMP 묶음은 그 아래로 차례로(보이는 자리만, 값·연결 그대로). Blender는 예전 그대로.
- [x] RELOAD-REPLAY(real-app 2026-11-07 발견·수정, loopback 1): 창을 다시 읽으면(View → Reload) Blender 구조 탭이 사라짐 — 다리는 연결된 채 구조를 바뀔 때만 보내는데, 데스크톱은 두 번째 시작을 무시해 새 화면이 구조를 못 받음. 이제 두 번째 시작은 새 화면의 받는 곳으로 바꾸고 가장 최근 구조·연결 상태를 바로 다시 넘김. **real-app 01:49 확인**: 새 실행본에서 View → Force Reload 뒤에도 Blender·결합 탭이 그대로.
- [x] TIMELINE-DRIVEN(real-app 2026-11-07 발견·수정, 단위): 실제 TD에서 식(absTime 등)이 움직이는 값 때문에 스냅숏이 1초마다 달라져 "바뀔 때만" 기록이 1초에 하나씩 쌓임 → 300개가 5분 만에 차서 사람이 바꾼 순간이 밀려남. `shapeKey`(식이 정하는 지금 값 제외)로 같은 모양이면 마지막 순간의 구조만 새것으로 바꾸고 시각은 처음 그 모양이 된 때로. 고정 값·식·연결·OP가 바뀌면 새 순간. ASSUMPTION(Claude): 식이 정하는 값은 식+시간으로 다시 나오므로 순간마다 따로 남기지 않음. **잇기 확장(03:55, 단위 1)**: 켜진 TD → Blender 잇기가 보내는 Blender 자리도 같은 취급(잇기를 켜 두면 초당 몇 번 값이 바뀌어 300개가 금방 참) — 잇기를 끄면 다시 새 순간. **real-app 03:58**: spin.motion → CW_Probe Location X 잇기를 40초 켜 두는 동안 Blender 기록 1개 그대로(값은 계속 바뀜). **real-app 01:32 확인**: 실제 TD에서 10초 넘게 기록 1개(전에는 1초에 1개).
- [ ] ROUTE-UNDO-VALUE(real-app 2026-11-07 관찰, 사용자 판단 필요): 잇기를 만들고 실행 취소하면 잇기는 없어지지만, 잇기가 그동안 바꿔 놓은 Blender 값(예: CW_Probe Location X 3 → 41543)은 그대로 남는다(잇기가 보낸 값은 외부 기록에 하나하나 남기지 않으므로). 실행 취소가 "잇기를 켜기 전 값"까지 돌려야 하는지는 원본·되돌리기 원칙과 관련된 결정 — 권장안: 잇기를 켤 때 받는 자리의 값을 기억해 두고, 잇기를 실행 취소·지우면 그 값으로 되돌림(한 번의 기록). 이번엔 손으로 3으로 돌려 둠.
- [x] TIMELINE-HAND(2026-11-07, 단위 1 + e2e): 시간 막대에 앱이 하지 않은 변화(그 프로그램에서 사람이 바꾼 고정 값·식·연결·단계 더함/뺌)를 따로 표시(세로 막대, 범례 "TouchDesigner에서 바뀜"), 마우스를 올리면 무엇이 바뀌었는지(`momentChanges`). 순간 바로 앞 2초 안에 앱이 그 프로그램을 건드렸으면(기록·실행 취소·다시 실행·잇기가 보낸 값 — `externalHistory.touch`) 앱이 한 일로 보고 표시 안 함(ASSUMPTION). real-app 03:40에서 실행 취소한 꽂기가 "TD에서 바뀜"으로 잘못 보여 고침(되돌린 기록이 목록에서 빠지며 그 시각도 사라졌음 + 되돌리기는 TD 답을 받은 뒤 기록돼 구조보다 늦음 → 보낼 때 시각을 남기고 뒤로 1.5초도 봄). real-app 03:51 실행본: 꽂기 → 실행 취소 뒤 파란 표시 없음. 읽기만 — UNDO-TD-HAND-Q(손으로 한 조작 되돌리기) 설계의 바탕. real-app 03:32: TD Textport에서 amount 값을 손으로 바꾸니 시간 막대에 파란 세로 막대가 생김.
- [~] TIMELINE-UP(2026-11-07 첫 조각, e2e: 확대·축소(막대 위 휠·+/− 키·단추)·옮기기(Shift+휠·◀▶)·전체(두 번 누르기·0 키), 확대한 채로 순간 집기. **real-app 2026-11-07 01:22 확인**: 실제 TD 기록에서 확대 2번 → 18초·2.3배, ◀ 옮기기·▶ 켜짐. **남은 것 = 사용자 질문 TIMELINE-EDIT-Q**: "시간 단위로 편집"이 기록된 순간을 바꾸는 것인지 새 분기인지): TD 구조 화면 아래 시간 막대 업그레이드(사용자 2026-11-06 20:38): 확대·축소, 특정 지점을 집어 지정, 시간 단위로 편집. 제약: 결과 화면에는 시간 UI를 두지 않음(승인된 결과 화면 원칙 유지) — 구조 화면 쪽 도구로. 편집이 "기록된 순간"을 바꾸는 것인지 "새 분기"인지는 설계 때 원본·되돌리기 기준으로 사용자에게 묻기
- [~] TD-PAUSED-SYNC(2026-11-07: real-app로 재현 — 멈추면 구조 받은 시각이 그대로 · 실제 TD에서 `run(..., delayRef=op.TDResources)`는 멈춘 채로도 돈다는 것 확인 → send_picture에 펌프: 멈춘 동안만 33ms마다 onFrameEnd 대신 호출, 다시 설치·지우면 옛 펌프 멈춤 — fake-sdk 3. **real-app 01:40 확인**: 멈춘 TD에서 손으로 바꾼 값(0.33)이 앱 구조에 오고, 앱에서 바꾼 값(0.55)을 TD가 적용, 화면 배지도 TD로 돌아옴. `.module`이 프레임 콜백과 같은 모듈임(같은 토큰) → 설치 때 바로 펌프 시작. 시작 파일 CW_Start.1.toe 다시 저장(새 글 포함). autostart 다시 돌릴 때 뜨던 "이미 있음, 바꿀까요?" 창은 늘 새 이름(CW_Start_<시각>.toe)으로 저장해 없앰 — fake-sdk, real-app 03:03 다시 설치해도 묻는 창 없이 CW_Start_20261107_030347…toe로 저장·환경설정 갱신): TD 타임라인을 멈춰도 앱과 값·구조·그림이 이어지게(사용자 2026-11-06 20:25, real-app 1.7 중 발견: 멈춘 채 TD에서 값을 바꾸면 TD를 다시 재생해야 앱에 반영됨). 원인(코드): 송신이 Execute DAT 프레임 콜백(onFrameEnd)에서만 돌아 멈추면 안 불림 → 송신을 프레임과 분리하는 설계 필요(Timer·run() 지연 호출 등, 실제 TD에서 확인할 것)
- [ ] UNDO-TD-HAND-Q: 앱 실행 취소가 TD에서 손으로 한 조작까지 되돌리게(사용자 2026-11-06 20:21, `DECISIONS_CURRENT.md`) — TD에서 사람이 바꾼 값을 앱이 기억하는 것부터 설계
- [ ] 디자인 E3 후속: 링 노브·고정폭 값 행·사건 타임라인 컴포넌트 · E5 Windows 실제 화면
- [ ] 미리보기를 내 결과 화면 위에서 보기 · 실제 음성 입력 · 기록 설정
- [ ] 외부 작품 구조 불러오기(Max 패치 텍스트, TD 내 스크립트 내보내기) — 구상(D2) 먼저
- [ ] T06 성능 목표 · T07 Curve/모듈레이션 · T08 양방향 관계 세부 · T12 전체 키보드 검증
- [ ] 임의 프로젝트 연동, AI 구조/코드 제안 확대 — 핵심 설계 미확정 항목은 제안과 승인을 분리
- [ ] Claude/Issue 파이프라인의 자격증명·egress 통합, GitHub 라벨 취소, 폴링/서비스 — 별도 결정·승인

## 지금 범위 밖 (승인 없이 하지 않음)
- 실시간 프로덕션 DSP/3D/GPU 엔진 · Laya/Jev/SAM/RAVE 실제 모델(Laya 채택은 **미승인**) · 전문 Max/TD/Blender 원본 프로젝트 완전 호환 · 거대한 자동 다중 AI 워크플로·예술성 평가기

## 구조 화면 연결선 (사용자 2026-11-06, 실제 프로그램 3.5 확인 중)
- **EDGE-CLICK-DELETE — 구현, real-app 미확인:** 선을 굵게(3px, 눌리는 범위 32px), 눌러서 고르면 주황색, Backspace/Delete로 끊기(`edge.disconnect`, 실행 취소 가능). 고른 노드는 같이 지워지지 않음. 시험: e2e(진짜 마우스 클릭) 1건.
- **EDGE-VCV — 첫 조각 구현(2026-11-07, e2e 3가지: 빈 곳에 놓으면 빠짐·다른 입력에 옮김·종류 다른 입력도 옮김+이유 표시, 모두 실행 취소 한 번; 차용 기록 BORROWING_LEDGER 4b; **real-app 확인 2026-11-07 01:04**: 선 끝을 빈 곳에 끌어 놓으니 빠지고 Ctrl+Z로 돌아옴). 남은 것: Ctrl+끌기 복제·포트 밝히기·선 색.** 원래 기록: "VCV Rack에서 선 연결하는 방식을 훔쳐오자." 조사·차용 철학(CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY)에 따라 원리를 이해한 뒤 우리 명령 모델(`edge.connect`/`edge.disconnect`, 실행 취소)에 맞게 옮긴다. 후보 원리(VCV 조작, 확인 필요): 출력 잭에서 끌어 새 선 / 이미 선이 꽂힌 입력 잭을 끌면 그 선 끝을 집어 옮김 / 빈 곳에 놓으면 끊김 / 한 출력에 선 여러 개 / 선 색·굵기로 구분. 구현 전 VCV 동작을 조사해 비교표 + 권장안 하나를 사용자에게 보인다. · **둘째 조각(2026-11-07, e2e)**: 선 색 = 보내는 단자 종류(단자 글자와 같은 색), 끄는 동안 놓을 수 있는 입력 단자를 크게·밝게, 단자 위에 올리면 커짐. real-app 01:55 실행본에서 색 선 확인 · **셋째 조각(e2e)**: Ctrl+끌기 = 선 복제(원래 선 그대로, 실행 취소 한 번, 빈 곳에 놓으면 아무 일 없음)

## Blender 그림 (사용자 2026-11-06 21:34, 실제 Blender에서 그림이 뜬 뒤 첫 느낌)
- **BLENDER-PIC-QUALITY — 요구, 고침 없음:** 화질이 낮고(지금 가로 약 480px) 프레임이 낮다(최대 초당 15장). 올리면 Blender CPU·전송량이 늘어(체크리스트 2.10) 크기·초당 장수를 고를 수 있어야 하는지, 압축 없는 RGBA 대신 다른 전송을 쓸지 설계가 먼저. 실제 숫자(Blender에서 실제 몇 장/초가 나오는지) 측정 후 권장안 하나를 보인다.
- **BLENDER-PIC-INTERACT — 요구, 고침 없음:** 결과 화면의 Blender 그림을 직접 만지는 상호작용(원문 "화면 그 결과물과 내 직접 상호작용"; "사고 적용"은 음성 오인식, 뜻은 "상호작용"(사용자 확인 2026-11-06 21:35)).

## Blender 구조에서 만질 수 있는 것 (사용자 2026-11-06 21:37, 2.3 확인 중)
- **현재 범위(승인된 TD-WRITE를 Blender에 옮긴 것):** 앱이 고칠 수 있는 건 물체의 숫자/참거짓 **사용자 속성**과 **모디파이어** 속성뿐. 위치·회전·크기(구조 화면엔 보이지만)는 못 고친다. 기본 장면의 큐브·라이트·카메라엔 사용자 속성도 모디파이어도 없어서 앱에서 고칠 게 없다. `CW_Probe`의 `cw_amount`는 숫자 속성이지만 그 자체로는 눈에 보이는 일이 없다(스케일을 바꾸는 건 앱 "Blender 잇기" 경로).
- **BLENDER-EDIT-TRANSFORM — 구현(2026-11-07, 사용자 전체 승인 아래, fake-sdk 시험; real-app 확인 전):** 물체 위치·회전(라디안)·크기를 축마다 숫자로, 바꾸기 전 값 확인·실행 취소·드라이버면 잠금. **real-app 확인 2026-11-07 01:03**: Cube Location Z 0→1.5(Blender가 적용) → 실행 취소 → 0. 원래 기록: 위치·회전·크기 같은 기본 값도 앱에서 고치기. 원본 보호·실행 취소·"Blender에서 바뀌었음" 확인(Q-01)을 똑같이 적용해야 함.
- **BLENDER-PROBE-VISIBLE — 고침(2026-11-07): 이름표가 "cw_amount → CW_Probe size 0.5 + 2 × value".** 원래 기록: `cw_amount`를 앱에서 바꾸면 무엇이 바뀌는지 보이게(설명 또는 실제로 눈에 보이는 연결).

## TD + Blender가 함께 나올 때 (사용자 2026-11-06 21:52, 2.5 시작 전)
- **BLENDER-TD-ONE-WORK — 상태(2026-11-07 Claude real-app 확인):** 지금 기본 결과 화면은 TD의 최종 결과이고, 그 안에 Blender 화면이 TD `from_blender` → `combine`으로 **실제로 합쳐져** 나온다(겹쳐 보이기가 아님, 제목 줄도 "Blender 화면이 TD 안에서 합쳐짐"). 남은 설계 질문(사용자): 합치는 방식을 앱에서 고를 수 있게(TD combine의 섞기·위치) 할지, 겹치기 단추(앱에서 섞기)를 없앨지. 원래 기록: 두 그림이 서로 겹쳐 보이는 건 원하는 것이 아니다. TD와 Blender가 **하나의 작품으로 이어져 하나로 나와야** 한다. 지금 결과 화면은 두 실제 그림을 앱에서 위아래로 겹치는 방식(앞에 둘 화면 고르기·섞기)이고, 진짜로 합치는 길은 COMBINE-01(Blender 화면 → TD 안 `from_blender` → `combine`)인데 이건 체크리스트 2.7에서 확인 전. 사용자 의도와 현재 구현의 차이를 정리해 권장안 하나로 다시 제안한다(미승인 설계를 임의 확정하지 않음).
- **PICTURE-BADGE-WRONG — 버그, 고침(2026-11-07, e2e + real-app 확인: 제목 줄 "TouchDesigner 실제 화면(Blender 화면이 TD 안에서 합쳐짐)"):** 제목 줄이 "TouchDesigner 실제 화면(Blender 화면이 TD 안에서 합쳐짐)"이라고 말함(TD 구조에 from_blender·Blender 그림 옴·TD로 보내기 켜짐일 때). 원래 기록: 두 그림이 같이 나오는데 맨 위 제목 줄에는 "TouchDesigner 실제 화면"만 표시됨(Blender가 같이 나오는 걸 말해 주지 않음). 거짓 표시 → 트랙 A.

## 최우선: 손 안 대고 연결 (사용자 2026-11-06 22:14, Blender가 겨우 붙은 뒤)
- **ZERO-TOUCH-CONNECT — 최우선 요구, 설계 필요:** 사용자 원문: "다음에 업데이트 할 때 제대로 해가지고 무조건 내가 아무것도 안 해도 그냥 TD랑 Blender랑 바로 연결되게 해놔라. 진짜 존나 답답하니까." 오늘 실제 확인에서 막힌 곳: TD는 Textport에 설치 줄을 붙여 넣어야 하고(경로·들여쓰기 실수), Blender는 Scripting 탭에서 스크립트를 열고 Run Script를 눌러야 하며(눌렀는데 안 돈 경우 있었음), 둘 다 앱보다 먼저/나중에 켜는 순서·재시작에 약했다. 목표: 설치 한 번(또는 0번) 뒤에는 앱·TD·Blender를 아무 순서로 켜도 알아서 붙고, 껐다 켜도 다시 붙으며, 안 붙으면 앱이 이유를 말한다(상태 표시).
  - 짐작 후보(설계 때 비교, 권장안 하나로 제안): TD = 설치 스크립트를 `.tox`/Startup으로 한 번 깔아 프로젝트를 열 때 자동 실행 · Blender = 앱이 `scripts/startup`에 애드온을 한 번 설치해 Blender가 켜질 때 자동 시작 · 앱 쪽 "연결 상태·이유" 한 곳(UX-SIMPLE-01).
  - 철학 정합: 설치·연결 편의(편의)지만 직접 편집 자유·원본 보호는 그대로. 원본 TD 프로젝트·Blender 파일에 손대지 않는 방식(전용 시작 파일/애드온)을 우선. 새 설치·권한이 걸리면 사용자 승인 대상.

## 잇기가 받을 곳 없을 때의 표시 (사용자 2026-11-06 22:27, 2.6)
- **ROUTE-TARGET-MISSING — 버그(거짓 표시), 고침(2026-11-07, e2e; real-app 확인 전):** 최신 Blender 구조에 받는 값이 없으면 "Blender 장면에 이 값이 없어요 · 잇기는 그대로 둠". 원래 기록: Blender 장면에 잇기의 받는 값(예: `/Cube/Subdivision.levels`)이 없어졌는데도 잇기 줄이 "보내는 중(적용 확인 전)"이라고 말한다. 최신 Blender 구조에 그 경로·값이 없으면 "Blender에 그 값이 없어요(장면이 바뀌었나요?)"로 말해야 한다. 앱은 잇기를 지우지 않고 그대로 두며(장면을 다시 열면 되살아남), 표시만 정직하게. 트랙 A.

## 패널이 크기를 못 채움 (사용자 2026-11-06 22:31, 2.7 확인 중)
- **PANEL-FILL — UI 버그, 고침(ed755b2 `.free-panel-content > .external-panel{max-height:none}`) · real-app 2026-11-07 02:50 확인: 외부 연결 패널을 최대화하면 안쪽이 칸을 채우고 아래 내용(잇기·화면 품질·결합)이 스크롤 없이 보임:** (옛 설명) "외부 연결" 패널을 가장 크게 키워도 안쪽 스크롤 영역의 높이가 **고정**이라 패널 칸을 다 채우지 않는다(스크롤바가 패널의 절반쯤까지만, 나머지는 빈 공간). 그래서 아래쪽 내용(TouchDesigner 잇기·화면 품질·"Blender 화면을 TD 안으로 보내기 · 결합")이 빈 공간이 있는데도 스크롤해야만 보여 **기능이 숨은 것처럼** 보였다. 패널 크기를 따라 안쪽이 늘어나야 한다. 다른 패널(결과·구조·라이브러리 등)에도 같은 고정 높이가 있는지 함께 점검(`docs/working/UX_V0_SPEC.md` 패널 규칙). 시각 디자인 개선 트랙(#47)과 별개로 **동작 버그**로 먼저 고친다.

- **ZERO-TOUCH-CONNECT, TD 쪽 조사 결과(2026-11-06 23:50):** Blender는 사용자 startup 폴더에 파일을 두면 켤 때마다 실행돼 자동 연결 완료(real-app 확인됨). TD는 같은 "전역 시작 폴더"를 문서에서 확인하지 못했다. 확인된 것: Execute DAT의 `onStart`는 **그 프로젝트 안에서** TD가 시작할 때 실행(docs.derivative.ca/Execute_DAT) · TD는 `.toe` 경로를 인자로 받아 실행할 수 있음(포럼) · `project.save`/`COMP.save`로 프로젝트·컴포넌트를 파일로 저장할 수 있음. 확인 못 한 것: 환경설정의 "시작 프로젝트" 항목(문서 페이지를 못 불러옴), 전역 시작 스크립트.
  - **1단계(구현함, 미확인):** 설치 스크립트가 끝에 `Documents\Creative-Workstation\cw_probe.tox`를 저장 → 어느 프로젝트든 이 파일을 끌어다 놓으면 `/cw_probe`가 생기고 송신은 알아서 앱에 붙음. 사용자가 한 번 `CW_Start.toe`로 저장해 두면 그 파일을 열기만 해도 됨.
  - **2단계(승인 필요, 아직 안 함):** 앱이 TD를 `CW_Start.toe`로 직접 실행(앱 시작 때 자동 또는 단추). 사용자 컴퓨터에서 다른 프로그램을 띄우는 일이라 별도 승인 대상.

- **ZERO-TOUCH-CONNECT, 실제 확인(2026-11-06 23:58, 컴퓨터 직접 조작, real-app):** Blender를 저장 없이 끄고 새로 켰더니 아무것도 안 했는데 앱 결과 화면에 Blender 그림(큐브)이 자동으로 들어옴. TD 창을 Blender 위로 최대화해 가린 뒤에도 앱에 Blender 그림이 계속 들어옴(타이머 그리기 동작). 못 본 것: 앱을 껐다 켜는 경우, 오래 가려진 뒤의 끊김, TD 자동 연결(조사만 됨, 구현 전).

- **ZERO-TOUCH-CONNECT, TD 쪽 구현(2026-11-07 00:45, Claude, 사용자 전체 승인 아래):** `integrations/touchdesigner_autostart.py` — 새 TD 프로젝트에서 한 번 실행하면 /cw_probe를 만들고 그 프로젝트를 `Documents/Creative-Workstation/CW_Start.toe`(실제는 TD가 붙인 번호로 `CW_Start.1.toe`)로 저장한 뒤 TD 환경설정 `general.startupfilemode=2`(Custom File) · `general.startupfilename`을 그 파일로 바꾼다. **real-app 확인:** 그 뒤 TD를 새로 켜니 /cw_probe가 있는 채로 시작(이름은 늘 보던 Desktop/NewProject.N.toe — TD가 시작 파일을 틀로만 써서 덮이지 않음), 앱 결과 화면에 TD 그림(Blender 합성 포함). 사용자 PC에 이미 설치함. 되돌리기: Textport `ui.preferences['general.startupfilemode'] = 0; ui.preferences.save()`. 한계: 자기 .toe를 열 때는 그 안에 /cw_probe가 없으면 안 붙음(cw_probe.tox 끌어다 놓기). 확인함(00:52): 앱에서 바꾼 값이 새로 켠(시작 파일) TD에 들어가고 실행 취소로 돌아옴 → 새 TD가 붙은 것.
- **새로 찾은 운영 주의(Claude 컴퓨터 조작):** `computer_open_application("Blender"/"Touchdesigner")`는 이미 켜진 창을 앞으로 가져오지 않고 **새로 하나 더 켠다** → 작업 표시줄 미리보기로 고를 것. Blender·TD가 여러 개 켜지면 포트를 옛 것이 쥐어 혼란(Blender는 이제 넘겨받기로 해결).
