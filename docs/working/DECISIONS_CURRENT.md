# 최신 결정 요약 (옛 연구 가설과 구별)
## 2026-12-04 19:1x — 18:15 요청 "남은것 해결하고 직접 컴퓨터 조작해서 프로그램으로 작품 만드는거 보여줘" (FIX-OR-FEATURE-01 상시 답 "코드로" · IMPLEMENTED · TESTED 컨테이너 + PC P74~P77)
- **CM-FINAL-EMPTY-01**: Claude가 Code Mode 후보만 남기고 빈 단계로 답하면 '정리 답을 못 보냈어요'·실패 대신 "작품에 넣을 후보 N개 — 채택하면 들어가요"(자동 채택 없음).
- **CM-STACK-01**(독립 검토 반영): 같은 짓기의 후보 조각은 앞 조각을 넣은 뒤에도 '이것도 넣기'로 이어 넣음 — 판이 Code Mode 채택으로만 바뀌었을 때만(작품 history 칸의 전/후 판 고리 · 작품마다 따로). 사람 편집·실행 취소가 끼면 그대로 stale 거절.
- **TD-SHOW-01**(독립 검토 4건 반영 · 가짜 TD 시험 3장면): td_build가 지은 마지막 TOP(또는 show)을 /cw_probe ai_in_live → out_picture에 이어 결과 화면에 TD 실제 그림이 나옴 · 원래 입력 저장 · 되돌리기 때 사람이 바꾼 배선은 덮지 않음.
- **SCENE-PICK-01**: Blender를 빼고 골랐으면 첫 짓기가 빈 3D 장면을 열지 않음(결과 화면이 TD 그림을 보임).
- **SONG-LOOP-01**(P77 PC에서 찾음): AI 시퀀서 연산이 편곡(클립)을 처음 만들고 되풀이 구간이 없으면 곡 1.1–끝을 되풀이(같은 music.set 한 칸 · 요약에 "곡 1.1–X 되풀이"). 전에는 킥·스네어(기본 패턴, 끝없이)는 계속 나고 베이스 클립만 5마디 뒤 영영 멎어 Max가 따를 음이 없었음.
- **CM-WHY-01**: 다른 안 후보를 이어 넣을 때 "input node-result/image is occupied by …" 대신 "결과 화면의 그림 입력에 이미 다른 노드가 이어져 있어요 … Ctrl+Z로 앞의 것을 빼고 채택하세요 · 작품 그대로".
- PC P77 시연(Claude가 agent-desktop로 직접): 요청 "킥·스네어·베이스 100BPM 8마디 · 킥마다 TD 원 · 저음 붉게·고음 파랗게 · Max는 베이스 음높이 사인파" → 카드 한 장 → 채택 → ▶ 재생: 결과 화면 "TouchDesigner 실제 화면 · 초당 14장"(장마다 그림이 바뀜) · Outputs Live TD 933 · Max 933 · late ≤8ms. 남은 것: 베이스 무음(→ SONG-LOOP-01, P78) · 다른 안 후보 거절 글(→ CM-WHY-01).

## 2026-12-04 18:1x — CM-CARD-BRIEF-01 후보 카드 한 장 · SEQ-FOLLOW-01 시퀀서가 곡의 시계 (사용자 17:53 FIX-OR-FEATURE-01 답 '코드로 고치기' · IMPLEMENTED · TESTED 컨테이너 + PC P73)
- 사용자 원문: "그 카드가 겹치는 게 존나 문제고 너무 내용이 많아 그 안에 … 그 존나 많은 거를 채택을 했더니 그냥 아무것도 안 돼".
- 후보는 AI 짓기 카드 안(따로 떠서 겹치지 않음) · 앞에는 하나(넣은 게 있으면 그것) · 나머지는 '다른 후보 N개' 안 · 하나를 넣으면 나머지 미리 보기는 superseded(채택 단추 없음 — 작품이 바뀌어 넣어도 stale로 거절되므로) · diff·쓴 곳·journal·계산 값·되돌림은 '자세히' 안(글은 그대로) · stale 거절 이유를 사람 말로 · 시퀀서 후보를 넣으면 "음악 탭에서 ▶ 재생하면 움직여요". 원본 보호·실행 취소 한 칸·stale 거절은 그대로.
- SEQ-FOLLOW-01: 동시 짓기 계약에 SONG CLOCK(곡이 있으면 시퀀서가 시계 — 다른 프로그램은 자기 metro/LFO/absTime 박을 만들지 않음) · 단일 짓기 SEQ_LISTEN에도 한 줄. PC P73: Max가 시퀀서 note를 받아 베이스 음높이를 따름.

## 2026-12-04 16:20 — PC 실측으로 찾은 Code Mode 결함 4개 고침 (FIX-OR-FEATURE-01 "코드로" 상시 답 · IMPLEMENTED · TESTED 컨테이너 + PC P68~P71)
- 사용자 원문: "아직 안 한 것 끝내놔"(실제 PC에서 Claude 첫 짓기 · 시퀀서 ↔ TD/Max).
- **CM-QJS-PKG-01**: 설치본에 QuickJS가 없어 AI 프로그램(Code Mode)이 늘 "QuickJS 파일이 없어요"로 거절 → `tools/package-windows.sh`가 resources/app/node_modules에 QuickJS 3묶음(약 4MB)을 넣음. PC P68: 프로그램이 실제로 돎.
- **CM-JOURNAL-WHY-01**: 카드 실행 기록이 'failed · tool-error'만 보여 줬음 → 이유 글도 함께(`cm-create.cjs` runView).
- **CM-MUSIC-OPS-01**: Code Mode `app.music.apply` 설명에 직접 길 `app_music`의 연산 목록 + 킥·베이스 예.
- **CM-FWD-01**(독립 검토 OK): 메인 다리 `app-work-main.cjs`가 cm- 질문에서 steps만 넘기고 **music·pd·ext·blender.pin을 버렸음** → PC에서 시퀀서 후보가 늘 "후보가 비었어요", 앱 안 Pd 후보도 화면에 안 감, Max/TD만 채택하면 실행 취소 칸이 안 생김. 같은 한도로 넘김(화면이 다시 검사). PC P70: `app.music.apply(ok)` · 채택 → kick·bass 트랙.
- **CM-SEQ-LINK-01**(독립 검토 → 범위 좁힘): Code Mode로 **빈 시퀀서에 트랙이 처음 들어오면** 박·음(beat·note → TD·Max)·대역 보내기도 같은 채택 한 칸에(`seqLinkMusic` — 첫 짓기 끝 잇기와 같은 함수). 이미 트랙이 있으면 잇지 않음(사람이 끊은 연결을 되살리지 않게).
- PC 결과(P71 da04a49): 후보 요약 "시퀀서: 템포 120 · 트랙 kick · bass … · 시퀀서 → touchdesigner·max 잇기" · TD는 `/cw_probe/seq_beat`로 킥 번쩍임 · `/cw_probe/band_low`로 붉기를 지음. P70에서 대역 보내기 실측: 재생 중 크기 0.51 · 저음 0.71 · 보냄 TD 115 · Max 115. **P71 채택 뒤 Outputs 숫자는 PC 쪽 확인 못 함**(사용자가 PC를 쓰는 중이라 조작 멈춤).

## 2026-12-04 15:38 — LIB-PROJECTS-01 라이브러리 '프로젝트' · BAND-LINK-01 소리 크기·대역 반응 (USER_APPROVED 요청 · IMPLEMENTED · TESTED 컨테이너)
- 사용자 원문: "그 라이브러리에서 프로젝트 선택할 수 있게 하자. 프로젝트 선택할 수 있는 거에다가 일단 예시작품 5개 넣어놓고 … 소리 크기나 주파수 대역별로 해가지고 특정 대역의 소리가 커지면은 거기에 반응한다던가 이런 식으로 연결하는 걸 만들면 좋을 것 같아".
- **LIB-PROJECTS-01**: 라이브러리 맨 위 '프로젝트' = 앱에 든 예시 작품 5개(`desktop/example-works.cjs` · cw:example-list/open). 여는 길 = 작품 파일 열기(검사·직전 작업·실행 취소) · 3D 장면 사본은 예시 폴더의 같은 지문 .blend에서(blend-near · base = 예시 폴더 맨 위). 예시 원본은 읽기만. ASSUMPTION LIB-PROJ-ONLY-EXAMPLES: 지금 목록은 예시 5개뿐(사람 작품 목록·최근 작품은 다음 — "일단").
- **BAND-LINK-01**: 공용 소리 장치에 분석기 하나(`shared-audio meter` — 그래프 소리·시퀀서의 리미터 뒤 갈래, 소리 길 그대로 · 소리 스레드 코드 없음) → 화면 타이머 약 30번/초로 값 넷(`loop/sound-bands.ts`): level(RMS −60..0 dBFS) · low 20–250 Hz · mid 250 Hz–2 kHz · high 2–10 kHz(대역 칸 파워 **합** −80..−20 dB → 0..1).
  - 보내기(작품 `music.bands.to` — 음악 탭 '소리 크기·대역'에서 고름, 실행 취소 한 칸): TD·Max = OSC /cw/band/<이름>(TD 7401 → /cw_probe/band_* · Max 7405) · Pd = [r cw_band_<이름>] · 앱 안 Blender = 3D 잇기 원천 '소리 · 대역'(값 band:<이름>). 소리가 없으면 0을 한 번 보내고 멈춤.
  - AI: 안내에 같은 이름(시퀀서 안내·동시 짓기 계약·Max·Pd 안내) · 첫 짓기 끝 자동 잇기(SEQ-LINK-01)가 같은 프로그램으로 music.bands도(사람이 정했으면 그대로).
  - ASSUMPTION BAND-RANGE: 대역 경계·dB 범위는 정한 값(헤드리스 실측: 앱 예시 음악 크기 ≈0.6 · 저음 ≈0.4–0.6 · 고음은 평균 방식이면 0이라 합으로 바꿈). 섞인 소리 전체(트랙별 아님) · 분석기 평활 + 타이머로 수십 ms 늦음.

## 2026-12-04 12:37 — SEQ-LINK-01 시퀀서도 고르기 · AI가 시퀀서로 음악 · 프로그램끼리 서로 (USER_APPROVED 요청 · IMPLEMENTED · TESTED 컨테이너)
- 사용자 원문: "그 처음에 선택할떄 맥스 블렌더 퓨데 말고도 우리 음악 프로그램도 선택하게 해놓고 ai가 우리 음악시퀀서도 쓰게 만들어놔 그리고 중요한건 서로 상호작용 되게".
- 시작 카드 '쓸 프로그램'에 **Renat 음악(시퀀서)**(`music` — 앱 안이라 확인 없음 · 기본 켬). 고르면(또는 알아서) AI 안내에 `app_music`으로 반드시 음악(리듬·선율, 시각 위주 요청도 최소 박 하나) + 서로 듣는 이름. 빼기로 고르면 `app_music` 도구 자체가 없음(`desktop/ai-apps.cjs` seqTools).
- 서로 잇기(새 엔진 없음 — 기존 시퀀서 출력 SEQ-OUT-01 `music.outs`): 첫 짓기가 끝나면 **정해진 이름** beat(리듬 트랙 게이트)·note(선율 트랙 음높이 0..1)를 고른 TD·Max(알아서면 둘 다)·Pd(트랙이 있을 때)로 — 작품 명령 한 칸, 카드 '실행 취소(빈 작품으로)'에 함께 빠짐(`model/seq-link.ts` · `app/ai-seq-link.ts`). 같은 앱·같은 이름 출력이 있으면 덮지 않음.
- 받는 쪽: TD `op('/cw_probe/seq_beat')`·`seq_note`(새 다리 setup.py · TD를 열 때 다리 새로 고침이 LIMITS를 읽어 채움 · 이미 열린 TD는 AI TD 짓기 앞 조각 `desktop/td-seq-link.cjs`가 한 번 채움 — /cw_probe 안만) · Max `[udpreceive 7405] → [route /cw/seq/beat /cw/seq/note]` · Pd `[r cw_seq_beat]`·`[r cw_seq_note]`. 거꾸로(이미 있던 길만 안내): TD·Max가 OSC `/cw/td/<이름>` → 127.0.0.1:7414 → Pd 트랙 `[r cw_td_<이름>]` · Blender 잰 면적 → 시퀀서 FM. 동시 짓기(SPEED-PAR-01) 계약에도 같은 이름.
- ASSUMPTION SEQ-LINK-PICK: 리듬 트랙 = 이름(킥·드럼·퍼커·스네어·햇·beat) 첫 것, 없으면 첫 트랙 · 선율 = 이름(베이스·리드·화음·패드·아르프) 또는 MIDI 클립 트랙, 없으면 리듬 트랙. 사람이 출력을 고치거나 끌 수 있음(음악 탭 Seq outputs).
- 한계(정직하게): 실제 TD·Max가 /cw/seq를 받는 것은 가짜 TD(파이썬)·데스크톱 시험으로만 확인 — 진짜 TD·Max·진짜 AI 짓기는 PC 몫. 제어율(약 10 ms 화면 타이머 · UDP) — 샘플 단위 아님.

## 2026-12-03 21:52 — P3-AUTO·P3-PIN 사용자 승인 12-03 21:52 (USER_APPROVED · 구현 가지 claude/p3-apply · 독립 검토 전)
- 사용자 결정(총괄 전달 요약): 우선순위로 **자동 섬 나누기 + 경계 고정**. 기존 제안기·검증기·계획 저장 공유(별도 분석 시스템 금지).
- **P3-AUTO 자동 섬 나누기**: 기본은 제안 + 수동. 작품(`music.pdIslandAuto`)·트랙(`MusicPd.islandAuto`)·하위 패치(`MusicPd.islandAutoSub` — 맨 위 상자 번호, 안쪽 덮어쓰기가 이김) 단위 '자동 적용 허용'(위를 물려받고 아래가 덮어씀). 허용 안 된 영역은 제안기에서 한 섬으로 묶음.
  - 검증 = 같은 `loop/pd-island-verify.ts`를 **Worker**(`app/pd-island-worker.ts`)에서 — 메인 스레드를 막지 않음(스레드를 못 띄우면 메인 다음 차례 · `__cwIslandAutoWhere`). 트랙마다 최신 판 하나(새 편집 → 앞 요청 취소 · 안 시작한 것은 안 돌림 · 돌린 결과는 버림 · 결과가 왔을 때 글이 다르면 버림).
  - 증분: 검증기가 섬마다 따로 그린 결과를 스레드 안에서 기억(48개) → 바뀐 섬과 트랙만 다시 그림. 섬마다 따로 그려 더한 것 = 섬 커널 실행 길(비트 같음 — 시험).
  - 검증하는 동안 지금 실행 그대로. 통과만 시스템 작품 명령 한 칸(`plan.auto` = 원인·바뀌기 전 섬·시각 + `plan.check`) — 실행 취소 가능. 한 번 판단한 글(계획 칸 뺀 지문)은 다시 판단하지 않아 실행 취소 뒤 같은 글로 다시 넣지 않음. 실제 섬 실행으로 바꾸는 것은 처리기가 정지 중에만(앞 결정). 출력 표본·메시지 순서·[s cw_out] 값을 못 맞추거나 판정 불가면 자동 적용 안 함 + 이유(화면 상태만).
  - 한계: 편집 뒤 **같은 나눔** 다시 검증은 여전히 작품 명령 안 동기(메인 63~171 ms — P3-SYNC). 상태(위상·카운터)는 바꿀 때 이어지지 않음(P3-SWAP-STATE).
- **3차 검토 고침(12-03):** ① 둔 메시지는 도착 차례대로만 나감(바로 보낼 때 둔 것이 있으면 먼저 내보내고, 아직 짓는 섬 몫이 남으면 새 것도 그 뒤에 둠 — 다른 섬 메시지도 그동안 잠깐 늦을 수 있음) · 칸(32)이 차면 둔 것을 차례대로 짓는 섬의 시각 큐로(잃지 않음 · 늦음으로 셈). ② 판정 불가(엔진 준비 전 · 렌더 오류)는 기억하지 않고 엔진이 준비되면(ready) 또는 1.5초 뒤 다시(같은 글 3번까지). ③ 상자를 지우면 islandFix·islandCut·islandAutoSub 번호를 같은 작품 명령 안에서 내용으로 맞춰 고치고(4차: 글·자리 최장 공통 부분열 → 자리만 옮김(글이 하나뿐) → 같은 번호·자리(글만 고침)), 지웠거나 확신 없는 상자를 가리킨 것은 풀고 알림(`model/pd-island-policy.ts`). 4차 a: 칸이 차면 그 [r]가 글에 있는 짓는 섬(들)의 큐로. 4차 b: 다시 해 보기를 다 쓴 판정 불가도 ready()면 다시.
- **P3-PIN 경계 고정**: 묶기(`MusicPd.islandFix` — 늘 같은 섬) + 나누기(`MusicPd.islandCut` — 두 상자를 다른 섬으로). 제안기·자동이 반영, 고정 안쪽은 자동 나누기 계속. 나누기가 의미 보존과 부딪치면 의미 우선 — 구체 원인(선 #a→#b · 이름 'x' · 씨앗 · 고정 · 자동 허용 안 한 영역 · 실행 중 이름 바꿈)과 대안(공유 [dac~]를 덩어리마다 · 이름 쓰는 상자를 함께 옮기기 · 고정 풀기 …) 표시. 지정·해제는 작품 명령 한 칸. 지금 제안기는 가장 잘게 나누므로 지킬 수 있는 나누기는 늘 지켜짐(비용 기반 합치기는 없음).

## 2026-12-03 20:00 — P3 · D2 적용 단계 구현 (ASSUMPTION · 가지 claude/p3-apply · 독립 검토 전) · 사용자 원문 "명세상 막힌 것은 적용해"
- 범위: 제안 우선 + **명시적 채택만**(Pd 구조 칸 '실행 섬 계획' — 적용(검증 뒤)·되돌리기·다시 검증). 작품에는 `MusicPd.plan`(정책 'suggest' · 섬 · 섬 실행 글(정본에서 이끌어 냄 — patch처럼 저장 때 다시 만들어 대조) · 엔진 판 · 검증 지문 · 비교 요약). 시간 계측은 화면 상태만. 적용·되돌리기 = 작품 명령 한 칸. `.pd` 정본·patch는 바이트 그대로.
- ASSUMPTION P3-EXEC: 섬마다 Pd 엔진(wasm 인스턴스) 하나(`worklets/pd-islands.ts` — 기존 커널 상태를 섬마다 그대로 씀) → 글이 같은 섬은 그대로, 바뀐 섬만 줄이고·나눠 짓고·그 섬만 `__dsp 1`. 섬 출력 = 합(같은 64 블록 경계 → 추가 지연 0). 원래 계획(트랙 = 엔진 하나)은 비교군·복구 경로로 그대로.
- ASSUMPTION P3-VERIFY: 적용 전·편집 뒤 같은 명령 안에서 오프라인 차등 렌더(12288프레임 · 같은 새 엔진 · 같은 음(미리 보기·늦게)·[r] 메시지·고정 씨앗 소리 입력) — L·R·[dac~ 3..] 비트까지 같음 · 블록마다 인쇄 줄이 섬별 줄의 섞기(섬 안 차례 유지) · [s cw_out_…] 값 같음. 다르거나 판정 불가면 적용 안 함/stale → 원래 track. 편집 뒤 다시 검증할 엔진이 없는 자리(헤드리스 등)면 stale.
- ASSUMPTION P3-SUM-ORDER: 엔진 하나 안 [dac~] 합은 Pd 정렬 차례(VM: 나중 덩어리 먼저) — 섬 합 차례를 '거꾸로'·'그대로' 둘만 시험해 맞는 쪽으로 섬 목록을 저장. 둘 다 아니면 적용 안 함.
- ASSUMPTION P3-LIMITS(실행 1판): [s cw_out_…]가 여러 섬이면 안 나눔(사건 보고 세대가 엔진 하나 몫) · 옛 실행 글 판(rt 1)·맨 위 원문 보존 레코드는 안 나눔. 새 엔진 만들기는 아래 P3-PREP.
- **독립 검토 1차 REVISE 고침(12-03 21시 · 사용자 "나머지는 권장대로" = 코드로):**
  - P3-PREP(1): 새 섬 엔진이 필요하면(트랙 → 섬 · 섬 수가 바뀜 · 작품 열 때) 지금 소리(트랙 또는 지금 섬들)는 그대로 두고 **준비** — 처리기 부름 하나에 무거운 걸음 하나(① wasm 인스턴스 ② 초기화, `worklets/pd-engine.ts` pdEngineSteps — 컴파일은 처리기가 받은 모듈 하나를 재사용), 숨겨서 나눠 짓고 모두 다 지으면 겹쳐 바꿈. 줄어든 엔진은 2개까지 남겨 다시 씀. **한계[VM 실측]: 걸음이 든 부름 1.1~27 ms(대부분 2.67 ms 넘음 — 쪼갤 수 없는 wasm 인스턴스·pde_init), 걸음 없는 부름 최대 1.3~3.8 ms.** 끊김 0은 못 맞춤 → PC 확인(FC-13b). WAV·검증은 처음부터 섬(eager — 같은 초기 상태).
  - **2차 검토 뒤(12-03 21시 사용자 "코드로: 정지 중에만"):** 준비(엔진 만들기 걸음·숨겨 짓기·바꾸기)는 **재생이 멈춘 동안에만**(처리기는 MusicPlayer.playing으로 앎). 재생 중 새 섬이 필요하면 엔진을 만들지 않고 지금 계획(트랙 또는 지금 섬)으로 계속 · 처리기 상태 줄과 '실행 섬 계획'에 '정지하면 적용'. 시험(Node 오프라인 값 — 실제 장치 아님): 재생 중 새 섬 필요 → 준비 걸음 0번, 부름 최대 약 1.7 ms. 정지 중 준비 걸음이 든 부름은 여전히 1~12 ms(VM) — 멈춘 동안 Pd가 내는 소리(드론 등)는 그때 튈 수 있음. 실제 장치에서 들리는지는 PC 몫(FC-13b).
  - P3-SWAP-STATE(2차 검토 B): 정지 중에 바꿔도 **새 섬은 처음 상태에서 시작**(오실레이터 위상·[metro] 시각·[f]/카운터 값) — 바꾸는 순간 트랙이 돌던 상태를 잇지 않음(기존 트랙 통째 다시 짓기와 같은 성질, 다만 소리를 0으로 줄이지 않고 PD_FADE 겹침). 정지 중이라 음(시퀀서)은 끊긴 뒤지만, 정지 중에도 스스로 소리를 내는 패치는 그 순간 상태가 바뀜. 준비 동안 [r] 메시지는 준비 중인 섬에도 보내 마지막 값은 잇게 함. 상태 이전은 P4(계획 §5).
  - P3-HOLD(2차 검토 C): 짓는 중인 섬에 온 바로 메시지(시각 없음)는 이름마다 마지막 것 하나를 미리 잡은 칸(32)에 두었다가 다 지은 뒤 그 [r]의 섬에 배달(시각 있는 메시지는 커널 큐 그대로).
  - P3-FIX(사용자 12-03 21시 '권장' 승인 새 기능 — 섬 경계 고정): `MusicPd.islandFix`(늘 같은 섬이어야 하는 맨 위 상자 번호 묶음 — 실행 계획 정책, .pd 정본 아님 · 저장/열기 · 바꿈마다 한 칸). '실행 섬 계획'에서 '섬 k·k+1 나누지 않음(고정)'·'묶기(고정)'·'풀기'. 제안기는 고정을 지키는 안에서만 나누고, 없는 번호(상자를 지워 번호가 당겨짐)면 못 나눔 + 이유. 채택 계획이 고정과 다르면 실행은 track · 편집 명령 안에서 stale. 자동 분할은 안 만듦.
  - P3-ALLOC(2): 평상시 할당의 근원 = 소리 길에서 실수를 주고받는 작은 함수 부름(V8이 인라인하지 않으면 인자·돌림값이 수 상자)과 닫힘 let 실수 대입. 고침: `master-dsp.ts` 표본 길을 한 고리(`run`)로 풀어 쓰고 상태는 Float64Array 칸 · `music-dsp.ts` 마스터를 덩어리째(float64 칸) · 글라이드는 칸에서. 비트 그대로(pd-bitsame·loudness·music-render 통과). pd-io-alloc 'on' 992 MB → 9.6 MB/60000블록(블록당 약 160 B — 남은 것은 modBlock·renderFx 등 격자마다의 작은 함수 돌림값으로 보임[추정]) · 저장소 폴더에서도 통과. `music-dsp.ts` 크기 상한 40200 → 40600.
  - P3-SCAN(3): [random]·[noise~]·[array random](엔진 전역 씨앗 — Pd 소스 x_misc.c·d_osc.c·x_array.c)은 한 섬. 이름 객체(tab*·delread~·throw~·[v]·GUI…) 입구로 수·bang만 내는 객체 밖에서 선이 오면(예: [list prepend set]) 이름 쓰는 덩어리 전부 한 섬.
  - P3-STALE(4): 편집 뒤 같은 나눔(섬 수·구성 같음, 옛 상자 번호 다 남음)만 같은 명령 안에서 다시 검증해 이어 감. 나눔이 바뀜·엔진 판 바뀜·검증할 엔진 없음(wasm 안 실림 = 판정 불가)·검증 다름 → stale → 원래 track, '다시 검증'은 사람이(T05).
  - P3-SYNC(5, 기록만): 편집마다 메인 스레드 동기 검증 63~171 ms(검토자 측정) — 그대로 둠.
- (P3-AUTO는 12-03 21:52 사용자 승인으로 구현 — 위 절)
- ASSUMPTION P3-MEM: 섬마다 엔진 시작 메모리 32 MB[사실 — wasm 첫 메모리] → (섬 수 − 1) × 32 MB 이상 더 씀. 화면에 추정으로 적음.

## 2026-12-03 00:08 — 모델 선택 완화 (USER_DECIDED · 토큰 절약) · 옛 "Opus Low 자동 하향 금지"를 일부 대체
- 사용자 원문: "그냥 다 오퍼스 미디움으로 돌리면 안 되나? 좀 간단한 거는 오퍼스 로우에서 소네트 하이 그 정도로 하고 기본적으로는 오퍼스 5.5를 미디움으로 하는 걸로 이 정도로 타협하자."
- 기본 Opus 5.5 Medium. 단순한 작업만 Opus Low ~ Sonnet High. 독립 검토·오디오 스레드·데이터·Undo·원본 보호·보안은 Medium 이상. 종량제 API 금지·자동 재시도 금지·구독 한도는 그대로.

## 2026-12-03 00:04 — 에이전트 지침 슬림화 (USER_DECIDED · 토큰 절약) · READ-STAGE-01·상시 철학 전문 읽기 **대체**
- 사용자가 `CLAUDE.md`(약 0.4KB)·`AGENTS.md`(약 3.8KB)를 직접 줄임(옛 약 27KB). 사용자 원문: "빠져서 위험한 것은 되살려줘."
- **대체됨:** READ-STAGE-01(작업·단계마다 철학·결정 전문 읽기)·PHILOSOPHY-OPS-01 1절의 상시 전문 읽기·이슈 #7 자동 읽기·`since`/`where` 안내·ORCA/ICP/SKILLS-ADDONS 절. 이제는 "작업에 필요한 것만 읽는다"가 기준이다. 옛 규칙의 원문은 git 이력(`4c638fff` 등)에 남아 있고, 결정 기록(위 310줄 근처)은 보존한다.
- **되살림(AGENTS.md "반드시 지킬 것"):** FIX-OR-FEATURE-01 · PROGRAM-FIRST-01 · 가짜 데모·기능 축소 금지(CW-ITERATIVE-WHOLE-01) · CHECK-BATCH-01 · 보고에 Philosophy fit 한 줄.
- 동시 서브에이전트 2개 이하·TF 만들지 않기·main 병합 금지는 대화 지시로 유지(파일에는 없음).

## 2026-12-02 17:26 — D1~D9 새 기능 설계 승인 (USER_APPROVED · 구현 진행 중) · 정본 명세 `spec/D1-D9_APPROVED_20261202.html` · 원문 DECISION_REQUESTS 같은 시각 절
- 사용자 원문: "D1~D9 설계 방향을 승인한다. D2: 제안 우선 및 선택적 자동 분할. D3: Feature·Live·Capture 허용. 모드별 명시적 권한 및 원음 외부 전송 금지."
- D1 Pd 계층형 그래프(하위 패치·abstraction·clone, .pd 손실 없는 왕복) · D2 AGP 기본 = 제안만, 사용자가 허용한 작품/영역만 자동(RUE 계획 §3-3 '이득 확실하면 자동'을 이 결정으로 고침) · D3 마이크 Feature/Live/Capture · D4 공통 사건 흐름(FC-7+FC-12) · D5 과제별 라우터 Auto/Direct/Code Mode(FC-10) · D6 의존성 인식 부분 채택 · D7 단일 트랜잭션 기록 + 선택적 되돌리기 · D8 Blender 기반 점·변·면 편집(A→B/C→D 단계) · D9 Max·TD 구조 편집 + 관측 Undo 통합(FC-3·FC-4).
- **MIC-INPUT-01 개정(D3):** 마이크 기본 꺼짐, 모드별 명시적 권한. Feature = 숫자만(예전 동작), Live = 로컬 실시간 DSP(원음 저장 없음), Capture = 별도 녹음 동작으로 로컬 작품 자산 저장. 원음 외부 전송 금지, 모니터링은 따로 허용 전 차단, 다시 열기·Undo가 권한을 되살리지 않음.
- 구현 순서(명세 10절): D1 + D7 최소 기반 → D2/P3 → D4 + D5 → D6 + D7 완성 → D9 → D8. D3는 P1-io/P1.5와 충돌 없는 범위에서 병렬. RUE P1.5 → P2 → P3 선행 조건 유지. COOP/COEP·로드 방식 변경·SAB/wasm threads는 여전히 별도 승인.
- **1단 D1+D7 최소 기반 구현 선택(ASSUMPTION · 12-02 · 가지 claude/d1-d7 · 독립 검토 전):**
  - D1-STORE: 트랙 Pd = `{ patch, source?, defs?, use?, rt? }`(+ P1-io ins·outs·fx). source(.pd 레코드, `model/pd-record.ts`)가 있으면 정본이고 patch는 그 실행 글. **rt = 실행 글 판**(1차 검토 E2): 지금 판이면 patch = 정본의 실행 글이어야 하고, 옛 판이면 그 판의 글을 그대로 받아 그대로 돌림(작품이 안 열리거나 뜻이 몰래 바뀌지 않음) — Pd 계층 칸이 '새 판으로 다시 만들기(한 칸)'를 알림.
  - D1-PIN-TRACK: abstraction 판 고정은 트랙 단위(`use`) · 정의 수정 = 새 판 · 교체는 명시적 한 칸. 외부 원본은 읽기만(작품 사본 + sha256).
  - D1-RUNTIME(판 2, 1차 검토 E1·E3·E4·E5 고침): 실행 글 = `__pdx 1;` + .pd 레코드(맨 위 머리 빼고) + `__pdx 0;` — 엔진(`pd_engine.c`)이 Pd 자신의 평가기(binbuf_eval)로 pd-canvas 안에 파일처럼 짓고 끝에 canvas_loadbang. 그래서 하위 패치 이름($0·숫자 이름·같은 이름 여럿)·쉼표(`, f N`)·배열 #A·[loadbang]이 진짜 Pd와 같음(시험이 네이티브 `pd open`과 비트·[print] 대조). 엔진 pde_fudi 쉼표 = 메시지 나눔(예전엔 상자 원자로 들어감). 넣지 않는 것: #X declare·#N struct·모르는 머리말(Pd도 상자를 안 만듦), #X scalar는 같은 번호 자리에 주석. abstraction·[clone]은 앱 안 Pd에 파일이 없어 못 돌림(P2) — 이유 표시. wasm sha256 80c3d71c…(같은 도구로 옛 C를 지으면 옛 sha e6a55c31과 같음).
  - D1-GUARD: 정본이 있는 트랙을 평평한 글 `{ patch }`만으로 덮는 길은 거절(보호 그대로).
  - D1-AI(1차 검토 E6 · 명세 00 "사람·AI·MCP·Code Mode 동일한 구조 편집"): 평평한 글만 아는 AI·MCP·다리·Code Mode 길은 정본 트랙의 **맨 위 캔버스 평평한 보기**(pdRootView, ASCII)를 읽고 고쳐 돌려주며, 앱이 그 차이를 D1 변경 연산(글·자리·지우기·끝에 더하기·선)으로 정본에 넣음(실행 취소 한 칸, CAS). 도구가 다시 지은 글이 잃는 것(폭·숫자 상자 설정)은 바뀐 것으로 안 침. 가운데 끼우기·clear·하위 캔버스 안은 이유와 거절(그곳은 Pd 구조 칸·정본 글). .pd 전체를 주면 정본 교체(명시적).
  - D1-KERNEL-TRAP: Pd wasm이 트랩하면 그 트랙만 멈춤(이유) · 다음 새 글이면 새 엔진(`worklets/pd-guard.ts`).
  - D7-REPLAY: 선택적 되돌리기 = 대상만 빼고 뒤 칸의 명령(ops)을 다시 실행한 문서를 새 칸 하나로(`model/selective-revert.ts`). immer 역패치를 지금 문서에 덧대지 않음(번호가 밀리면 다른 것을 지움 — 시험). 같은 열쇠를 뒤에서 쓰거나 읽으면 넣지 않고 이유 + 선택지(그대로 / 함께 되돌리기). music.set은 음악 절 전체 열쇠라 음악끼리는 늘 부딪힘으로 보임(D6에서 잘게).
  - ASSUMPTION D7-KEEP(12-03 · D7-T08): 실행 취소 기록은 **작품이 열린 동안만**. 파일 저장·자동 저장은 기록을 바꾸지 않고 기록을 파일에 넣지도 않음 → 다시 열면 빈 기록, AI 카드 되돌리기도 없는 칸을 가리키지 않음(시험 `model/selective-revert.test.ts` D7-T08). 기록을 파일에 남기는 것은 새 기능(사용자 결정 몫).
- **D3 구현 선택(ASSUMPTION · 가지 `claude/d3-mic` · 검토 전):** 새 패널 없이 Pd 입력 상자(pd-io-box) 안 "마이크 모드" 하나(꺼짐/Feature/Live/Capture — 작품 `music.mic.mode`, Undo 됨). 권한·장치·Live 길·모니터링·녹음 중은 **런타임만**(작품·Undo·다시 열기에 안 들어감 — 열면 늘 꺼짐). Live = 공용 AudioContext(P1.5)의 마이크 버스 → 처리기 둘째 입력 → Pd 원천 `@mic`(t −3, `@app` 꼴). Capture = 같은 처리기 녹음 자리에서 **DSP 전** 마이크 입력을 앱 프레임 시계로 받아 32비트 WAV 로컬 작품 자산(기존 표본 저장 keepSample + 파일 자산) → `music.mic.rec` → Pd 원천 `@mic-rec`(t −4).
  - **USER_DECIDED D3-MONITOR(사용자 답 2026-12-02 AskUserQuestion — 원문 DECISION_REQUESTS 같은 날 줄, 총괄 전달: "녹음 재생은 허락 없이 (권장)"):** 모니터링 허락이 필요한 것은 **실시간 마이크(`@mic`)뿐** — 허락 전에는 `@mic`이 닿는 트랙(간접 Pd·보내기 포함, 전이 닫힘)이 스피커 합에서 0. Capture 녹음 자산(`@mic-rec`) 재생은 일반 샘플처럼 허락 없이 재생되고 WAV에도 들어감(검토 Q1 — 이 줄이 옛 ASSUMPTION을 대신함).
  - ASSUMPTION D3-REC-TEMPO: `@mic-rec`은 박 자리로 읽음(index = round((박 − beat0)/한 표본 박)) — 템포를 바꾸면 늘어나지 않고 건너뛰거나 겹쳐 읽힘(시간 늘이기는 범위 밖).
  - ASSUMPTION D3-REC-SLOT: 처리기 녹음 자리는 하나 — 마스터 녹음과 마이크 Capture는 동시에 못 함("busy"). Live 마이크가 든 채로 마스터 녹음은 막음(원음이 파일로 새지 않게 — 마이크 Capture로 따로 남기라고 알림).
  - ASSUMPTION D3-EXPORT: WAV 내보내기 때 Live 마이크가 들어 있으면 묻는다: 녹음 자산으로(`@mic`→`@mic-rec`) · 무음으로 · 취소. 원음은 앱 밖(바깥 앱 다리·네트워크)으로 가는 길이 없음(정적 시험 `tools/d3-mic-boundary.test.ts`).
  - 실행본 권한 목록은 넓히지 않음(MIC-INPUT-01 예전 처리기 그대로 — 소리만 허락). 실제 마이크·OS 권한·전체 지연은 PC 실측 전.
  - D3 1차 검토 REVISE 고침(`docs/working/final/REVIEW_CLAUDE_D3_1_20261202.md`):
    - M1 마이크 문: 허락 전 마이크가 닿는 트랙(`micGate`)은 **그 블록부터 스피커 0**(음량 램프 없음). 전환 부류 전체(원천 더함·모드 올림·뮤트 풀기·솔로·보내기·모니터링 거둠·간접)를 시험(`tools/d3-mic-leak.test.ts` — 마스터 표본 정확히 0).
      ASSUMPTION D3-GATE-FLUSH: 모니터링을 거둘 때 그 트랙이 보내기를 쓰고 있었으면 리턴(딜레이·잔향) 상태를 비움 — 다른 트랙의 꼬리도 함께 끊김. 막힌 채 마이크 길에서 빠지면(원천 뺌·모드 내림) 그 트랙의 Pd·효과를 새로 지어 속에 남은 원음을 비움(그 트랙 Pd 상태도 처음부터).
    - M2: 작품 모드가 Live·Capture가 아니면 엔진은 `@mic`을 조용함(−1)으로, 화면(앱 맨 위 `useMicModeGuard`)은 런타임 Live 길·모니터링을 바로 닫음(실행 취소·후보 채택·AI 편집 포함). 모드가 Live로 돌아와도 권한은 안 되살아남. 장치(Feature 권한)는 켜진 채 — 배지가 보임.
    - M3: 녹음 지우기(확인 창 뒤) — 앱 관리 사본(데스크톱 `cw:sample` drop · 브라우저 IndexedDB)·세션 메모리·처리기 PCM을 지우고 '지운 표'(데스크톱 `userData/samples/dropped.json` · 브라우저 localStorage `cw.samples.dropped.v1`)에 남김 → 옛 판·자동 저장·분기를 열어도 되살리지 않고 '지운 녹음'. 같은 소리를 사람이 다시 가져오면 표에서 빠짐. 작품에서는 mic.rec를 빼고, 그 자산을 다른 모듈이 안 쓰면 자산도 뺌(실행 취소 한 칸).
    - M4: 배지는 아래 설명 줄 안 자기 칸(MUSIC-OPEN-INBAR와 같은 길). 줄이 숨으면(결과 화면 도구 숨김) 오른쪽 아래에 뜸. 모든 화면 겹침 0 e2e(`e2e/mic-badge-overlap.spec.ts`).
    - Q2: 녹음 중 마이크를 끄면(Live 닫힘·모드 내려감 포함) 그때까지 녹음을 자산으로 만들지 않고 배지에서 묻는다 — 남기기 / 버리기(버리면 파일 없음). 재생 정지로 끝난 녹음은 예전대로 남김.
- **D8-B·C 구현 선택(ASSUMPTION · 12-03 · 가지 `claude/d8-bc` · 독립 검토 전 · 사용자 "명세상 막힌 것은 적용해"로 'A 검증 뒤' 막힘 풂):** 새 패널 없이 기존 내장 Blender 3D 뷰포트에 편집 모드(Tab, 고른 메시 물체 하나) — 1/2/3 점·변·면 · 누르기·B 상자·A/Alt+A · G·R·S(숫자 입력·축·Ctrl 눈금) · E 밀어내기 · M 가운데로 합치기 · 나누기(단추, 한 단계). 사이드카 `integrations/blender_mesh_edit.py`가 실제 메시를 bmesh로 고침(Blender 재구현 없음). 화면 케이지 = 사이드카가 읽어 준 기본 메시(수정자 전) 그대로.
  - ASSUMPTION D8-BC-UNDO: 점 옮기기 = `mesh-verts`(바뀐 점만 · 절대 로컬 값 · 되돌리기 = 사이드카가 읽어 준 이전 float32 값 → 비트까지 같음). 위상 연산 = `mesh-op`, 되돌리기 = `mesh-restore`(그 메시만의 메모리 사본 — 전체 .blend 복제 없음). 편집 하나 = `blend.edit` 한 칸(D7 같은 기록).
  - ASSUMPTION D8-BC-CKPT: bmesh 결과의 새 요소 차례가 실행마다 다름(5.3 실측 — 같은 밀어내기가 프로세스마다 다른 변·면 차례). 그래서 위상 연산의 **결과 메시 하나만**(재질·물체 없이) 관리 폴더 `mesh/<ckpt>.mesh.blend`에 처음 한 번 쓰고, 다시 열기·기록 다시 적용 때 그것을 씀(그 뒤 번호 편집이 같은 점을 가리킴). 폴더는 데스크톱이 정함(화면이 보낸 meshDir 버림). 그 파일이 없으면(다른 PC 등) 연산을 다시 돌리고, 차례가 달라 뒤 번호 편집이 맞지 않으면 위상 지문으로 이유와 거절(지어내지 않음). 그 파일들은 지우지 않음(정리는 별도).
  - ASSUMPTION D8-BC-INDEX: 점 번호는 영구 ID가 아님 — 편집마다 고른 때의 위상 지문(`topo`)을 싣고 다르면 사이드카가 거절. 위상이 바뀌면 고른 번호를 다시 정함(밀어내기 = 새 점, 나누기 = 예전 + 새 점, 합치기·실행 취소 = 없음) · 그 물체 포트의 잇기를 '다시 확인'으로 띠에(T06, 저절로 고치지 않음). MeshBinding(objectId·meshAssetRef·topologyRevision·attributeBindings·selectionSets = 정점 그룹 이름)은 읽은 답에서 만듦(`model/blend-mesh.ts`) — 작품 파일에 따로 저장하지 않음.
  - ASSUMPTION D8-BC-REFUSE(T07): 셰이프 키·다중 해상도 수정자·링크/오버라이드 메시·점 65,536개 넘음 = 편집 모드가 이유와 거절. 위상 연산은 먼저 버릴 사본에서 미리 시험해 속성(사용자 속성·UV 등, Blender 안쪽 '.' 속성 제외)을 하나라도 잃으면 거절(사이드카도 적용 뒤 다시 확인해 되돌림). 편집 하나 점 20,000개까지. 밀어내기 모드 = 점(점마다)·변(양 끝 골라진 변)·면(점이 다 골라진 면 묶음). Blender M 메뉴의 다른 합치기·Bevel 등은 없음(새 기능).
  - ASSUMPTION D8-BC-T08: 끌기 중 미리 보기는 앱 안 계산(케이지)만 — 사이드카 부름 0(e2e로 셈). 확정 = 쓰기 1번(+ 위상 연산은 미리 시험 1번) · 메시 다시 읽기는 작품 기록이 바뀐 뒤 새 평가에 한 번(재생 잇기로 평가가 돌아도 안 읽음). 끄는 동안 실제 평가 메시(수정자 결과)는 확정 뒤에 바뀜.
  - 검토 1차 REVISE 고침(12-03, 사용자 '권장대로'): 결과 파일은 재질 칸을 빈 칸으로 남겨 면 재질 번호 유지 · 결과 파일은 앞 상태 전체 지문(위상 + 모든 속성 값 + 정점 가중치, `state_fp`)과 연산이 같을 때만 다시 쓰고 아니면 연산을 다시 돌림 · 결과 파일 쓰기 실패 = 메시 되돌림 + 오류 · 메모리 되돌리기 사본 상한(32개·점 200만 — 넘으면 가장 오래된 것을 `mesh/<ckpt>.before.mesh.blend`로, 폴더 없으면 버림 → not-found) · mesh-restore는 지금 메시가 그 연산 결과와 다르면 needs-person으로 거절 · 값이 전부 기본값(0)인 층을 bmesh가 떨어뜨린 것은 손실 아님.
  - ASSUMPTION D8-BC-XRAY: 상자 고르기는 가려진 요소도 고름(엑스레이처럼) · 누르기 면 고르기는 화면에서 가장 앞 면 · 변 2만 개 넘으면 고른 변만 그림.
- **D8-CKPT-LIFE · D8-OPS 사용자 승인 12-03 21:52**(21시 '권장: 2·3·4(Bevel만)' — 체크포인트 '확인 후 지우기' + Bevel 하나 — 를 넓힘 · 가지 `claude/d8-more` · 독립 검토 전). ICP: 기존 저장·기록·복구·mesh-op 길 재사용, 별도 데이터 관리 체계·연산별 따로 구현 금지.
  - 체크포인트 수명주기(`desktop/blend-mesh-gc.cjs` · 화면 `app/blend-mesh-gc-view.tsx` 내장 Blender 칸 '메시 기록 정리'): 참조 = 화면(열린 작품 문서 + 실행 취소/다시 하기 기록 + 실험·저장 판 + localStorage 자동 저장 — `app/mesh-refs.ts`, complete여야) ∪ 저장 장부 `mesh/kept-refs.json`(작품·라이브러리 .json을 저장할 때 쓰기 **전에** 그 바이트의 "ckpt" 값) ∪ 앱 데이터 `autosave/`·라이브러리 폴더 파일 바이트에 그 이름이 어디든 있음 ∪ 사이드카로 가는 중인 편집. 유효 참조 0만 대상 · 모르면(화면이 다 못 줌·장부 깨짐·자동 저장 폴더에 링크/못 읽음·저장 때 장부 못 씀) 아무것도 안 함. 즉시 삭제 없음: 확인 → 같은 관리 폴더 `mesh/quarantine/<시각>-<무작위>/`로 이름 바꾸기 → 유예 7일 뒤 '기한 지난 것 지우기'(한 번 더 확인)에서만 삭제, 지우기 직전 참조 다시 보고 쓰이면 되돌림 · 그 사이 '모두 되돌리기' · 메시 편집이 그 체크포인트를 찾으면 사이드카에 보내기 전에 저절로 되돌림. 자동 정리 = 설정(기본 끔, localStorage `cw.meshGcAuto.v1`) — 켜면 내장 Blender 칸이 처음 보일 때 같은 검사로 격리 + 기한 지난 것 삭제. 검사 뒤 바뀐 파일(dev·ino·크기·수정 시각 stamp)·1분 안에 쓰인 파일·장부가 생기기 전 파일·링크는 보존. 기록 파일 없이 이름 바꾸기 한 번씩이라 중간에 죽어도 파일은 mesh/ 아니면 격리에 그대로(시험: SIGKILL). 링크 안 따라가는 읽기는 `desktop/managed-fs.cjs`(sample-store.cjs에서 그대로 옮겨 함께 씀).
  - ASSUMPTION D8-CKPT-DEDUP: 내용 해시 이름은 하지 않음 — 사이드카가 체크포인트 이름(<ckpt>)으로 결과 파일을 찾는 지금 구조와 맞지 않음. 대신 체크포인트마다 한 번만 씀(있으면 다시 안 씀 — 기존).
  - ASSUMPTION D8-CKPT-LEDGER: 저장한 작품 파일은 다시 읽을 길이 없어(사람이 고른 아무 자리) 저장 때 장부에 적고 장부에서는 빼지 않음(보존 쪽). 장부가 생기기 전(이 기능 전) 파일은 어느 저장 파일이 가리켰는지 몰라 늘 보존. 검토 REVISE 1 고침: 저장 때 장부를 못 쓰면 장부와 다른 폴더에 보류 표식(`blend-scenes/mesh-gc-hold.json` — 그 저장의 체크포인트 + 시각)을 남겨 다시 켜도 그 체크포인트와 표식 시각 이전 파일은 보존(격리된 것은 지우지 않고 되돌림) · 저장 답에 경고(앱 알림, 저장은 막지 않음) · 표식이 깨지면 정리 안 함 · 앱은 표식을 지우지 않음. 2차 검토 고침: 표식도 못 쓰면(held:false) 저장 답의 체크포인트 이름을 화면이 localStorage `cw.meshHold.v1`에 남김(mesh-refs가 읽어 늘 참조 · 앱은 지우지 않음) + 그 뒤 30일은 정리 자체를 멈춤(complete 아님). 남은 틈: localStorage마저 못 쓰면 모름. 검토 REVISE 2: 격리 폴더·묶음이 링크면 멈춤.
  - D8-OPS 연산 표 하나(정본 `integrations/blender_mesh_ops.json` — 사이드카가 읽음 · 앱 `model/blend-mesh-ops.ts`는 같은 표, 시험이 같은지 봄): bevel(Ctrl+B — 끌어서 폭·휠/PageUp·Down 분할·S 분할 숫자·V 변/점, 끄는 동안 사이드카 0 · 근사 그림) · inset(I) · merge-distance · merge-first · merge-last. `mesh-op` + `params`(표의 기본값·범위·형식 — 밖은 거절, 깎아 맞추지 않음) · 모드마다 고른 것 요구(needs). 사이드카는 표의 bmesh 연산 한 번(Blender 기본값 그대로). 편집 칸(`app/blend-mesh-op-panel.tsx`): 표를 읽어 매개변수 칸을 그림 · 바꾸면 0.25초 뒤 미리 보기 = 버릴 사본(사이드카 `mesh` try + geometry — 장면 그대로) · 확정 = `blend.edit` 한 칸 · 취소 = 미리 보기만 지움. AI·자동화 = 같은 표를 `model/op-help.ts` blend.edit 설명에 붙임(AI 제안은 기존 미리 보기 → 채택 한 칸 길 · 검사는 같은 meshEditProblem). 진짜 bpy 시험: 연산마다 사이드카 결과 = 같은 값으로 bmesh 직접 부른 결과(점·면 재질 번호·UV·면 법선·속성·정점 가중치).
  - ASSUMPTION D8-OPS-KEYS: Ctrl+B 깎기 · I 안쪽 면(편집 모드 — 물체 모드 I 키프레임은 그대로) · M = 가운데로 합치기 그대로, 거리로/처음/마지막 합치기는 연산 칸에서(Blender M 메뉴 대신). 처음·마지막 = 고른 차례(앱 고르기는 넣은 차례를 지킴 · 상자·A는 번호 차례). 깎기 폭 = 그 메시 로컬 단위, 끈 거리는 물체 크기 기하 평균으로 나눔. 연산 뒤 고르기는 비움(새 요소 번호를 지어내지 않음).

## 2026-11-22 — I118 내장 WebGPU 입자 1~2단계: 점 밀어내기 규칙 · CPU↔GPU 대조 (USER_STATED 이슈 #118 · 구현 선택은 ASSUMPTION · 무인 작업) · 원문: DECISION_REQUESTS 같은 이름 절 · 설계·실측 `I118_PARTICLES_20261122.md`
- ASSUMPTION I118-WGSL: 첫 구현은 얇은 WebGPU/WGSL(Three.js WebGPURenderer+TSL 아님) — 앱에 three 없음 · CPU와 같은 연산 순서를 고정해야 대조가 뜻을 가짐 · 결과 화면 렌더러 교체는 범위 밖. 3단계에서 다시 비교.
- ASSUMPTION I118-RULE: 오른손 XYZ(Y 위)·단위 없는 길이·[−bound, bound]³ 상자 · 중심 자리·radius ≤ 0·NaN = 힘 0 · 음수 세기 = 끌어당김 · 감쇠 k = exp(−damping·dt)를 호스트가 한 번 계산 · 반-암시 오일러 · 거울 반사 벽 · 요약 = 반경 안 비율.
- ASSUMPTION I118-TOL: 합의 오차(사용자 합의 전 임시) 위치 1e-4 · 속도 1e-3 · 반경 안 수 차 ≤ 0.1% · id 어긋남 0. (SwiftShader 실측은 0.)
- ASSUMPTION I118-CPU-MAX: WebGPU를 못 쓰면 CPU 길 1만 개까지(넘으면 앞 1만만 돌고 이유·상한을 글로, 저장값은 그대로).
- 앱 `desktop/main.cjs`에 `--enable-unsafe-webgpu`를 넣지 않음(묶음 보안 경계) — 실제 GPU Windows에서 깃발 없이 되는지 요청표 83.
- 기존 Vicsek 입자 노드(`loop/particles.ts`)의 계산기는 바꾸지 않음(이슈: 포트 의미·시간 계약 보존 · 벡터 힘은 별도 규칙).

## 2026-11-22 — WORLD-LANE-PD-01 월드 타임라인 레인이 앱 안 Pd `[r 이름]`을 겨눔 (ASSUMPTION · 사용자 확인 전 · 무인 작업) · 근거: ARTWORK_TIDEWELL 6-I 결함 1
- 왜: 실전 작품 ART-TIDEWELL-01 고리 5(시간 → 소리) — 레인은 그래프 노드 값만 겨눠 Pd 패치 안 값을 시간에 따라 움직일 수 없었음(구조적 한계).
- 길(새 엔진·패널·저장 형식 없음): 같은 레인 형식 `{ node: 'pd:<음악 트랙 id>', param: <받는 이름> }`. 시계 이름(cw_time·cw_beat·cw_bpm·cw_play)은 작품 검사가 막음. 값은 소리 엔진의 재생기가 블록마다 그 박의 레인 값(실시간과 WAV가 같은 길). 재생용 음악 식은 `loop/play-music.ts` 하나(예전 app 두 곳).
- ASSUMPTION WORLD-LANE-PD-ADD: 화면에서 Pd 받는 이름으로 레인을 더하면 **점 없이** 더함(앱이 Pd의 지금 값을 모름 — 첫 점을 찍기 전에는 Pd 값을 안 건드림). 범위 0..1.
- ASSUMPTION WORLD-FOLLOW-STOPPED: 멈춘 채 월드 자리를 옮겨도 타임라인 보기가 재생 막대를 따라감(자리가 바뀔 때만 — 손 스크롤은 덮지 않음).
- FIX-OR-FEATURE-01: "코드로 해결"로 분류(기존 레인 안에서 겨누는 곳 하나 · 사용자 11-22 00:55 사전 구두 승인 · 지시 3절 근본 수정). 사용자가 "기능으로"를 고르면 되돌리거나 바꿈 — 요청표 81.
- 하지 않은 것: 레인이 내장 Blender 노출 입력을 겨눌 때 사이드카로 보내기(지금은 결과 계산 사본에만) · Max·TD 받는 이름으로 레인(OSC 주소) · Pd → 앱 값.
## 2026-11-22 — TD-BACK-01 TD가 계산한 값을 앱으로 되돌림 (ASSUMPTION · 사용자 확인 전 · 무인 작업) · 원문: DECISION_REQUESTS 같은 이름 절
- 왜: 실전 작품 ART-TIDEWELL-01의 고리 4(빛·형태 → 소리)를 지으려다 찾은 구조적 한계 — TD → 앱 값은 `/cw/amount` 하나와 out_picture **위쪽** CHOP watch(8개)뿐이라, 최종 그림에서 잰 밝기·움직임 같은 값을 Max·Pd로 넘길 수 없었음.
- 길: TD가 OSC 한 수 `/cw/td/<이름>`(,f)을 127.0.0.1:**7414**로 → 데스크톱 `desktop/td-back.cjs`(화면이 켤 때만 소켓을 엶 · 같은 PC만 · 이름 `^[a-z][a-z0-9_]{0,31}$` · 32개 · |값| ≤ 1e6 · 30번/초 묶음) → 화면.
- 쓰는 곳(새 엔진·새 패널·새 저장 형식 없음): 기존 TD 받기 노드(MESH-01 readNode) — external `{program:'td', path:'/cw/td', chan:<이름>}` → 법칙 식 → Max/Blender/Live 보내기. 앱 안 Pd 트랙은 `[r cw_td_<이름>]`으로 바로(월드 시계 `[r cw_time]`과 같은 꼴). '외부 연결' 판 안 한 묶음: 받은 이름·지금 값·지켜본 범위 · '받기 노드로'(실행 취소 한 칸 · 범위 = 지켜본 범위).
- ASSUMPTION TD-BACK-LISTEN: 받기는 작품이 쓰는 동안(받기 노드 · Pd `[r cw_td_…]`) 또는 사람이 켰을 때만. 작품이 쓰면 사람이 꺼도 계속(작품이 끊기지 않게).
- ASSUMPTION TD-BACK-PORT: 7414(7411 TD 잇기 · 7413 Max 잇기 다음 빈 자리).
- FIX-OR-FEATURE-01: 사용자가 자는 무인 작업이라 묻지 못함 → 기존 받기 노드 안에서 고치는 **"코드로 해결"**로 분류해 진행(새 UX는 기존 판 안 한 묶음뿐). 사용자가 "기능으로"를 고르면 이 길을 되돌리거나 바꿈 — 요청표 79.
- 하지 않은 것: 그림 다리(CWV1) watch 쪽 8개 상한·out_picture 위쪽 제한은 그대로 · TD 쪽 보내기를 앱에서 고르는 화면(TD 안 frame DAT 글이 정함 — 그 글은 TD에서 바로 고침) · Ableton으로 보내기(LIVE-HANG 그대로).

## 2026-11-22 — I119-A·B 지연 사건 짝짓기 · 포트 계약 · 같은 대상 재연결 (USER_STATED 이슈 #119 · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절 · 설계·수용 기준 원문 `I119_LATENCY_PORTS_20261122.md`
- 지연: 사건 하나 = 세대+ID, 단계(input·send·recv·applied·done·shown)마다 시계 이름이 붙은 시각과 증거(sent·received·applied·readback·observed). 같은 시계 = 실측 · 다른 시계 = NTP 네 시각 어긋남이 있을 때만 '추정 ±RTT/2' · 없으면 모름(`loop/latency-events.ts`).
- ASSUMPTION I119-JITTER: 지터 = 이웃 표본 차의 평균 절댓값(RFC 3550 평활 전) · p50/p95 = 가장 가까운 순위(표본에 있는 값만).
- ASSUMPTION I119-PD-SPAN: 내장 Pd 구간 = 메시지 → 커널 출력 표본(표본 시계). 메인→처리기·출력 버퍼·스피커는 그 이름으로 부르지 않음.
- 포트: 모든 로컬 포트 한 표 `desktop/port-table.cjs`(원본 상수 대조 · 충돌 0) · TD-BACK-01 7414는 가지 `claude/artwork-tidewell` 줄로 자리 잡음(겹침 없음). 외부 값 계약 `loop/port-contract.ts` — 예약(수신 쪽 그 시각 적용)은 **모두 false**(확인된 대상 없음).
- ASSUMPTION I119-RESOLVE: 다시 열 때 안정 ID가 있으면 ID가 이김(옮겨졌으면 그 경로) · 없으면 경로+종류+값 종류 확인 · 경로가 없으면 **후보가 하나여도 고르지 않음**(이름만으로는 같은 대상의 증거가 아님 — 미해결로 보이고 사람이 다시 고름) · expect 없는 옛 작품은 예전 동작 · 구조를 아직 못 받았으면 expect 있는 잇기는 보내지 않고 기다림.
- ASSUMPTION I119-GN-ID: 내장 Blender GN 입력은 Blender 소켓 identifier(`inputId`)로 다시 찾음(이름이 바뀌면 새 이름으로 보냄 · 작품 문서는 그대로).
- ASSUMPTION I119-UID-SCOPE(11-23 `claude/i119-rest`): 다리 ID 두 갈래 — `s:<자리>:<값>` = 그 프로그램 세션에서만(TD OP.id · Blender 물체 session_uid · 자리 = 다리를 불러온 때+난수) → 자리가 같을 때만 비교, 다르면 경로+종류로 · 그 밖 = 파일에 저장(Max box id `p:max:<패치>#obj-N` · Blender 모디파이어 persistent_uid `p:bmod:`) → 늘 비교. 같은 ID가 여럿이면 원래 경로의 것, 없으면 미해결. Max는 저장 안 된 바뀜이면 ID를 보내지 않음(옮긴 상자가 다른 상자의 옛 자리에 있을 수 있어 틀린 ID보다 없음).
- ASSUMPTION I119-REPICK(11-23): 미해결 잇기의 '바로 다시 고르기' = 그물 판 미해결 줄 안 후보 단추(같은 종류·같은 값 · 같은 이름 먼저 · 8개) — 사람이 누른 것만 잇고(앱은 고르지 않음) 기존 명령 한 묶음(실행 취소 한 칸). FIX-OR-FEATURE-01: 사용자 사전 지시(과제 '기존 연결 UI 안에서 최소로')로 진행 · 새 패널 없음.
- ASSUMPTION I119C-MERGE(11-23 `claude/i119-chain` · 이슈 C절 "합류에는 sum/max/priority 등 의도한 정책을 직접 정하게 한다"): 합류 정책 셋 — 더하기(기존 control-sum) · 가장 큰 값(control-max) · 우선순위(control-priority = 연결 순서). 그물에서 값이 안 온 연결: 더하기·큰 값은 **보내기 전체가 쉼**(지어내지 않음), 우선순위는 건너뛰고 다음 연결 · 게이트가 닫힌 연결은 셋 다 뺌(모두 닫히면 쉼). 소리 조절(controlAt) 쪽: 우선순위 = 첫 연결, 닫힌 게이트 = 0.
- ASSUMPTION I119C-GATE-DELAY: 게이트 = 기존 mapper 노드 + 태그 gate(입력 in·open, 값 threshold 기본 0.5, open > 문턱이면 통과 · open이 안 이어지면 닫힘). 지연 = 기존 delay(control-ticks · 1/30초 · 1~300틱) — 그물은 받기 값의 시각 기록(10초 · 2.5초 넘게 끊기면 없음)에서 읽음. 둘 다 노드 추가 목록에도. 새 명령 없음(바꾸기 = node.remove/add 한 거래).
- ASSUMPTION I119C-EVENT: 다단 사건 짝짓기 = 시각 순서(보낸 뒤 그 단계의 다음 입력이 처음 바뀐 것 · same-value는 보낸 값과 같아야) — 바깥 앱이 사건 id를 돌려주지 않으므로. '못 봄' 3초. 1초 되보냄(같은 값)은 사건에 안 넣음. 시계 = 앱 단조 시계 하나(그물 바퀴 100 ms 단위 관찰).
- ASSUMPTION I119C-BEAT: '예약 실행' = 보내기 노드 값 `beats`(N박마다 · 작품에 저장) → 다음 박 0.3초 앞에서 그 박에 걸린 보내기를 모아 CompSchedule 한 예약(requestId 하나) — 값은 예약 건 때의 값. 작품 시간이 멈췄으면 보내지 않음. 수신 쪽 예약 없음(우리 시각에 보냄 — port-contract 그대로). FIX-OR-FEATURE-01: 과제 지시(#119-C VM 몫, 기존 그래프·판 안에서)로 진행 · 새 패널 없음.
## 2026-11-22 — MAT-NODES-02 재질 노드의 색 램프·곡선·숫자/참거짓 설정 편집 (USER_STATED 11-21 19:09 "아직 안된것 일단 구현하고" · 11-22 13:48 "병렬로 빨리" · 사전 구두 승인 11-22 00:55 · 구현 선택은 ASSUMPTION)
- 사이드카 read가 노드마다 `ramp`(보간·색 공간·색조 보간·점[자리·선형 RGBA]) · `curves`(곡선마다 점[x·y·손잡이] · 자르는 상자) · `props`(재질 노드의 숫자·참거짓 설정 — 예: Mix clamp_factor·clamp_result, Math use_clamp, Output is_active_output)를 줌.
- 새 구조 편집 셋(`blender_struct_edit.py` · model/blend-struct.ts): `ramp-set`(램프 통째) · `curve-set`(곡선 점 통째) · `node-prop`(숫자·참거짓 하나). 되돌리기 = 사이드카가 보내기 전에 만든 **그 전 상태 통째** → 실행 취소 한 칸. 써 넣은 뒤 다시 읽어 요청과 다르면(32비트 정밀도 1e-6 밖) 되돌려 놓고 거절.
- ASSUMPTION MAT-WHOLE-STATE: 점 하나를 고쳐도 램프·곡선 통째를 보냄(점 번호는 Blender가 자리순으로 다시 매겨 번호로 가리키면 되돌리기가 어긋남 — 통째면 정확).
- 화면: 노드 상자 **안**(새 패널 없음 — 기존 숫자 칸·색 칸 재사용): 램프 띠(누르면 그 자리에 점 · 점 끌기 = 손 뗄 때 한 번) · 고른 점의 자리·색 · +/− · 보간·색 공간 / 곡선 그림(누르면 점 · 점 끌기) · 곡선 고르기(R·G·B·C · X·Y·Z) · 점 x·y·손잡이 · +/− / 설정은 체크·숫자 칸. 곡선 그림의 선은 점을 곧게 이은 **어림**(Blender는 손잡이로 부드럽게) — 정확한 값은 숫자 칸.
- 정직한 거절(되살릴 수 없음): 같은 자리 램프 점 둘 · 한 곡선에 같은 x 둘 · 곡선 자르는 상자 밖 점(Blender가 잘라 버림) · 곡선 수 다름 · 33번째 램프 점 · 종류 틀린 값(참거짓 자리에 숫자) · Geometry Nodes 트리의 `node-prop`(GN 빼기 되돌리기가 그 설정을 담지 않아서). 지금 파일에 같은 자리 점이 이미 있으면 그 노드 편집 거절(Blender에서 먼저 떼어 놓기).
- 그림 범위(정직): 앱 실시간 3D·Solid 그림은 여전히 Principled/Glass 기본 값만(MAT-PREVIEW 그대로) — 램프·곡선은 이어진 입력 뒤라 EEVEE·Cycles 그림에서만 보임(진짜 bpy 시험이 EEVEE 그림이 바뀌는 것을 확인). 재질 지문(materialKey)은 읽은 트리를 담아 결과 화면 Blender 그림을 다시 그림.
- 하지 않은 것: 램프·곡선 노드를 **빼기/더하기**(SHADER_REFUSED 그대로 — 곡선의 tone·black/white level·extend는 아직 되살리는 목록에 없음) · 곡선의 black/white level·tone·extend 편집 · GN 트리 안 램프·곡선 화면 편집(사이드카는 받지만 GN 화면에 칸을 안 둠) · 이미지 고르기 · 안쪽 그룹 편집(칸은 보이되 잠김) · 월드 노드 트리.
## 2026-11-21 19:09 — MAT-NODES-01 내장 Blender 재질(셰이더) 노드 그래프 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 사이드카 read가 **장면 물체가 쓰는 재질**마다 실제 셰이더 노드 트리(노드·소켓·값·연결·설정·Frame·안쪽 그룹)를 줌(`matTrees` · 안쪽 그룹 `matGroups` · 60개 넘으면 `matSkipped`). 안 쓰는 재질은 안 읽음.
- 화면: 구조 › 내장 Blender 탭 위 'Geometry Nodes | 재질 노드' 전환(재질 트리를 못 읽은 장면은 전환 줄 없이 옛 화면 그대로). 그래프는 GN과 **같은 캔버스·같은 컴포넌트**(GnGraph) — 새 엔진 없음. 장면 그래프의 재질 칸 옆 '노드' 단추로도 열림. 빵부스러기: 장면 › 물체 › 재질 › (안쪽 그룹 = 읽기만).
- 고치기: 값(숫자·벡터·**색 = 선형 RGBA 숫자 넷이 정본 + 색 고르기 단추**) · 출력에 든 값(Value·RGB 노드) · 끌어 잇기 · × 끊기 · 노드 더하기/빼기 · 끄기 · 고르는 설정(그 노드의 모든 ENUM) — 모두 기존 명령 blend.edit(되돌리는 짝) = 실행 취소 한 칸.
- 참조 모양: `GnRef`에 `material`(있으면 modifier는 '' · group = 재질 이름). 값 편집의 `out: true` = 출력 소켓. 옛 GN 참조·기록은 그대로.
- 정직한 한계(구현함): Blender가 그 설정에서 안 보이는 소켓(`off`)은 줄·선을 그리지 않음 · 이미지·색 램프·곡선·스크립트·그룹 노드는 **보이지만 더하거나 빼지 않음**(값만으로 정확히 되살릴 수 없음 — 사이드카가 거절) · 포인터·배열 설정이 든 노드도 빼기 거절.
- 그림: 재질 지문(`materialKey` — 3D 화면 재질 값 + 읽은 노드 트리)이 바뀌면 결과 화면의 Blender 그림을 다시 그림(전에는 점 자리만 봐서 재질만 바꾸면 옛 그림이 남았을 것).
- ASSUMPTION MAT-PREVIEW: 앱의 실시간 3D와 Solid 그림은 Principled/Glass의 **기본 값**만 따라감(이어진 입력은 '어림' 표시) — 이어진 색·무늬는 EEVEE(GPU)·최종 렌더에서만 정확.
- 하지 않은 것: 숫자·참거짓 노드 설정(예: Mix의 Clamp) 고치기 · 색 램프·곡선 편집 · 이미지 고르기 · 안쪽 그룹 편집 · 월드(배경) 노드 트리 · 재질 새로 만들기 · 노드 자리를 파일에 저장.
## 2026-11-21 19:09 — NO-SOLARPUNK-01 솔라펑크 예제·세계수를 제품·데이터에서 지움 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 지운 것: 시작 카드의 '세계수 · Blender·TD·Max'·'내장 Blender 예제' 단추와 그 길(App beginTree · `loop/tree-work.ts`) · `integrations/tree/` 전체(Blender·TD 짓기 글 · Max 패치) · 배포본 예제 장면 `integrations/blender-embed/examples/`의 예제 .blend(이제 `empty.blend`만) · 데스크톱 예제 이름표의 그 항목. 아래 TREE-01·AIX-BASE(기본 장면 = 그 예제) 줄은 이 결정으로 **폐기**.
- 남긴 능력(줄이지 않음): 네 프로그램 그물(외부 앱 잇기) · 박 → Geometry Nodes 입력 · 평가 면적 → 소리 잇기(`loop/beat-area-example.ts` — AI 짓기가 열린 장면의 진짜 입력에 맞춰 씀) · '뒤에서 짓기'(MCP 짓기 + 실행 취소) 길.
- ASSUMPTION NO-EX-TEST-SCENE: 진짜 Blender 종단 시험(가져오기 → GN 편집 → 박 ↔ 면적 → 저장·렌더)은 지우지 않고 **시험 전용 자산** `app/e2e/assets/blend/test-gn-scene.blend`(같은 구조 — 낱말 없음)로 옮김. 입구는 시험 열쇠(`cw.testScenes.v1`)가 켜졌을 때만 보이는 '내장 Blender 시험 장면' 단추 + 데스크톱 환경 변수 `CW_TEST_BLEND`(배포본에는 파일이 없어 사용자에게는 길이 없음).
- ASSUMPTION NO-EX-PROBE-BUILD: '뒤에서 짓기' 표의 세계수 시험 짓기 3개는 작은 중립 시험 짓기(`integrations/probe-build/` — Blender 'CW_Probe' 장면의 정육면체 · TD probe_* 그림 · Max 숫자 상자 3개, 이름 `probe-test`·`probe-test-td`·`probe-test-max`)로 바꿈 — 길(MCP 짓기·되돌리기 파일·실기기 키트 판정)을 지키려는 것. **새 짓기 글은 실제 Blender·TD·Max에서 아직 돌려 보지 않음**(요청표 78).
- ASSUMPTION NO-EX-RESULT-TIMELINE: 결과 화면 타임라인(RESULT-TIMELINE-01)은 그대로 — TD 구조에 tree_ctrl·tree_clock이 있으면 뜸. 그 시계를 만들던 짓기 글이 없어져 지금은 띄울 길이 사람이 직접 만든 TD 작품뿐(월드 타임라인 WORLD-TIME-01이 시간축의 주 화면). 단계 이름 한 칸을 '다 자람'으로 바꿈.
- 실기기 기록의 옛 이름(`tree-test`)은 새 판정기(`probe-test`)에서 자료 없음(NO-DATA)으로 나옴 — 옛 증거 문서는 그대로 둠.
## 2026-11-21 15:26 — GN-NODES-01 내장 Blender 구조 편집 = 노드 그래프 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 그룹 그래프: 사이드카가 읽은 **실제** Geometry Nodes 노드 = 상자(소켓 = 손잡이) · 실제 연결 = 선 · 값·끄기(Mute)·설정·빼기는 노드 안 · 출력 소켓 → 입력 소켓 끌어 잇기 · 선의 ×로 끊기(들어가는 소켓 바로 앞) · 끌기·확대. Frame은 바탕. 그룹 노드는 '안 보기'(읽기만).
- 장면 그래프: 물체 → 수정자(계산 차례) → 평가된 결과가 선으로 이어진 노드 · GN 수정자의 '노드 그래프 열기' → 그 그룹(빵부스러기로 돌아감). 부모 관계는 점선.
- 새 그래프 엔진을 만들지 않음: 구조 보기와 같은 캔버스(@xyflow/react · .module-node 모양). 편집은 모두 기존 명령(blend.edit·구조 편집) — 되돌리는 짝·실행 취소 한 칸 그대로. 읽은 구조에 없는 노드·선은 그리지 않음.
- ASSUMPTION GN-LAYOUT: 자리는 Blender 노드 자리에서(우리 상자가 더 커서 1.3배로 벌리고 겹치면 아래로만 밂). 이 화면에서 끌어 옮긴 자리는 파일에 쓰지 않음('Blender 자리로' 단추 — 정직하게 표시).
- ASSUMPTION GN-KEYS: 끌기의 키보드 대안('키보드로 잇기' 고르기 두 개 + 잇기)은 남김. 물체가 60개를 넘으면 장면 그래프는 고른 것 + 앞에서부터만(안 그린 수를 적음).
- 하지 않은 것: 재질 노드 트리 그래프(읽기 전용도 아직 없음) · 노드 자리를 Blender 파일에 저장.
## 2026-11-21 19:09 — WORLD-TIME-4 타임라인이 잡은 값 표시·레인 편집 (USER_STATED "아직 안된것 일단 구현하고" · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 표시: 값 레인(점이 있고 쉬지 않음)이 잡은 노드 값은 속성의 노브·숫자가 **지금 자리의 타임라인 값**을 보이고 '⏱ 타임라인 값' 표시 · 구조의 노드 카드에 ⏱(잡힌 값 수). 둘 다 누르면 타임라인 칸이 열리고 그 레인이 보임.
- ASSUMPTION WORLD-LANE-TOUCH(사용자 확인 전 · 권장안): 잡힌 값을 손으로 고치면 재생 막대 자리(1/16박 격자)에 점 — 값 + 점 = 실행 취소 한 칸. 재생 중에 끌면 지나간 자리마다 적히고 그 사이 옛 점은 덮어씀. 적용된 곳: 속성(노브·숫자·키보드) · 꽂힌 움직임 칸 · (11-22 FIX-MULTI-LANE) 장면 막대 '남기기' · 끌기 조작기(XY — 가로·세로 둘 다) · AI 값 바꾸기(AI 칸 적용·검토 뒤 적용·AI 협업 채택 — 적용하는 때의 재생 막대 자리 · 범위 검사는 AI 명령만). 계산은 하나(`model/world-lanes.ts` touchHeldLanes). (11-23 08:12 사용자 확정 · 11-23 LANE-TOUCH-REST) 박자에 맞춰 적용(두 길 — 적용하는 순간의 자리) · 버전 '이것만 가져오기' · 실험 채택 · GN 노출 입력 막대 · AI 계획 카드에 '점도 생김' 표시. **아직 아닌 곳**: Blender '순간' 패널의 '그 순간으로'·'.blend에서 고친 것 받아들이기'(값만 — 레인이 이김).
- 쉬기(lane.off — 저장 형식에 선택 칸 하나): 점은 남고 결과·노브는 손 값 그대로. 다시 켜면 타임라인 값.
- 레인 편집: 여러 점 고르기(Ctrl/Shift+누르기 · Ctrl+A · Shift+끌기 상자) · 같이 옮기기(끌기·방향키 — 한 칸) · 고른 점의 곡선(직선·부드럽게·계단 — 점에서 다음 점까지) · 복사/붙이기(Ctrl+C/V — 재생 막대 자리 · 다른 레인에도) · 눈금 맞춤(마디·박·1/2·1/4·1/16박 — 점 찍기·옮기기·붙이기에). 고르기·복사한 것은 보기 상태(저장 안 함).

## 2026-11-21 15:27 — WORLD-TIME-01 월드 타임라인 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 시계는 하나: 음악 재생기의 소리 시계(ASSUMPTION WORLD-AUDIO-MASTER) — `loop/world-clock.ts`가 읽기만 함(박·초·템포·재생 중·반복). 편곡(ARRANGE-01)의 시작 자리(arrangePos)와 같은 수(틱 = 박 × 3840).
- 따라가는 프로그램: 앱 안 Blender 장면 프레임 = 시작 프레임 + 초 × fps(사이드카 `frame`) · TouchDesigner /cw_probe world_seconds·world_beat·world_bpm·world_playing(OSC /cw/world/…) · Max `/cw/world/…` · Pure Data(앱 안) `[r cw_time] [r cw_beat] [r cw_bpm] [r cw_play]`. TD·Max는 UDP라 '보냄'까지만 말함(받았는지 모름).
- 타임라인 칸(Alt+5 · 위 막대 '타임라인'): 눈금자(마디.박 + 초) · 재생/멈추기/옮기기/처음 · 반복 · 값 레인(노드 값마다 점 — hold/linear/smooth · `project.timeline.lanes` · 편집마다 실행 취소 한 칸 · 결과 계산이 그 박의 값을 씀).
- ASSUMPTION WORLD-STOP-MARKER: 타임라인의 멈추기 = 그 자리에 머묾(이어서 재생) · 시퀀서 화면의 정지 = 편곡 시작 자리로 돌아감(시퀀서의 예전 동작 그대로).
- ASSUMPTION WORLD-LOOP-ARR: 반복 구간은 `timeline.loop`가 먼저, 없으면 편곡의 `music.loop`를 그대로 보임(그때는 재생기가 샘플 단위로 넘김). 계약의 "편곡 구간을 timeline.loop에"는 하지 않음 — 편곡 구간(틱 · 재생기가 넘김)과 타임라인 구간(박 · 다시 켜서 넘김 = ASSUMPTION WORLD-LOOP-GAP, 아주 짧게 끊길 수 있음)이 다른 방식이라 하나로 합치면 편곡의 이음매 없는 되풀이를 잃음.
- ASSUMPTION WORLD-RESULT-CLOCK: 결과 화면의 계산 시계(쉬지 않고 흐르는 초)는 그대로 — 월드 타임라인이 움직이는 것은 시퀀서·값 레인·다른 프로그램.
- **11-25 STIME-01이 위 WORLD-LOOP-ARR·WORLD-LOOP-GAP·WORLD-RESULT-CLOCK을 끝냄(가이드 P0-02 — 있는 기능의 결함·임시 선택 정리, 새 화면 없음):** 되풀이 구간은 작품에 하나(`model/world-loop.ts` — 읽기는 timeline.loop가 먼저 그다음 music.loop, 쓰기는 지금 사는 자리에·다른 사본 지움 · ASSUMPTION STIME-LOOP-HOME: 구간이 없으면 고친 화면의 자리 — 타임라인·공통 시간표 → timeline.loop, 편곡·AI → music.loop) · 타임라인 구간도 재생기가 샘플 단위로 넘김 · 결과 계산 시계는 재생 중 월드 초를 따름(멈추면 제 빠르기 · Live 따라가기가 먼저). ASSUMPTION STIME-LOOP-AFTER: 구간 끝 뒤에서 재생을 시작하면 되풀이하지 않고 앞으로(편곡·에이블톤 규칙 — 예전 타임라인 구간은 바로 구간 처음으로 끌어감). 상세: CURRENT_STATE STIME-01 절.
- AI에게: 짓기 규칙 한 줄(loop/ai-xbuild.ts)로 위 이름들을 알림 — 지은 작품이 월드 시간에 맞추게.

## 2026-11-22 — ARRANGE-3 편곡의 남은 넷 (USER_STATED 11-21 15:27 "진짜 에이블톤 같은 시퀀서" · 19:09 "아직 안된것 일단 구현하고" · 11-22 13:48 "병렬로 빨리" · 사용자 사전 구두 승인 11-22 00:55 · 구현 선택은 ASSUMPTION)
- 여러 클립을 같이 다른 트랙으로(끌기·Alt+↑↓): 묶음의 트랙 간격·시간 간격 그대로. ASSUMPTION ARR3-CLAMP: 묶음이 맨 위·맨 아래 트랙이나 0틱을 넘으면 닿는 만큼만 감(넘는 클립만 따로 멈추지 않음 — 모양을 지킴). 다른 트랙으로 가는 클립은 ARRANGE-2 규칙(ARR2-LOCKS 포함).
- 여러 클립 복제(Ctrl+D·복제 단추): 고른 것 전부를 묶음 길이(맨 앞 시작~맨 뒤 끝)만큼 뒤에 — Ableton과 같음 · 복제가 골라짐.
- 클립 이름: 두 번 누르기·F2·'이름' 단추 → 트랙 이름 칸 모양의 칸 · Enter 저장(실행 취소 한 칸) · Esc 취소 · 빈 글 = 이름 뺌. (두 번 누르기는 전처럼 아래 편집 칸으로도 스크롤.)
- 편곡 길이 CV 레인: 편곡 보기와 같은 확대·같은 가로 스크롤. ASSUMPTION ARR3-LANE-ALIGN: 왼쪽 시작점은 안 맞춤(레인 머리 칸 폭만큼 어긋남).
- AI app_music: rename · shift · dup(같은 함수).
## 2026-11-21 19:09 — ARRANGE-2 편곡의 남은 것 (USER_STATED "아직 안된것 일단 구현하고" · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- AI: MCP 도구 app_music(ops — 박 단위)로 트랙·클립·되풀이 구간·템포를 지음. 사람과 같은 편집 함수 · 한 부름 = 실행 취소 한 칸. 첫 짓기 요청 대응표는 시퀀서 트랙 id도 받음(그 트랙이 실제로 낼 음으로 확인).
- 사람: 앞 자르기(왼쪽 끝) · 트랙 사이 옮기기 · 여러 클립 고르기. ARR-SAME-TRACK 가정은 끝남.
- 오토메이션: 레인 span 'arr'(편곡 길이 — 되풀이 없음). 없으면 옛 방식 그대로.
- ASSUMPTION ARR2-LOCKS: 다른 트랙으로 옮긴 클립의 스텝 락은 뺌(그 트랙 모듈의 값이라 뜻이 없음 — 화면이 몇 개 뺐는지 알림). ASSUMPTION ARR2-TRACK-INTENT: 트랙의 periodic = 음 자리가 어떤 간격으로 되풀이(고른 박이 아니어도), follows는 노드끼리만.
## 2026-11-21 15:27 — ARRANGE-01 시퀀서를 편곡(클립 · 길이 제한 없음)으로 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS WORLD-TIME-01 절(같은 말)
- 사용자: "시퀀서는 16비트 시퀀서가 아니라 진짜 에이블톤 같은 시퀀서로 무한히 길게 할 수 있는 그런 식으로 만들자" · 월드 타임라인과 연동(계약: 편곡 위치 = 재생기 틱 = 박 × 3840 — 시계는 하나).
- 모델: 트랙이 클립(start·length 틱 · 클립 안 되풀이 · from)을 끝없는 시간줄에 놓음(track.arr). 클립 내용 = 스텝 패턴 | MIDI 음표 | 없음(트랙 기본 패턴을 같이 쓰는 '연결 클립'). 곡 길이 없음 — 끝 = 마지막 클립의 끝. music.loop = 되풀이 구간.
- 옛 작품: track.arr가 없으면 예전 그대로(기본 패턴이 0부터 끝없이 되풀이) — 파일 글자도 소리(표본)도 같음. '편곡 시작'을 눌러야 그 트랙이 클립 방식이 됨(실행 취소 한 칸).
- 엔진: 실시간 재생·WAV·시퀀서 출력이 같은 계획기(arrRange) — 아무 위치에서 재생 · 범위 그리기 · 표본 정확 되풀이 구간.
- 화면(음악 탭 위쪽 '편곡'): 눈금자(마디) · 트랙 줄 · 클립 블록 — 두 번 누르기/‘+ 클립’ = 새 클립 · 끌기/방향키 = 옮기기 · 오른쪽 끝/Shift+방향키 = 길이 · Alt+끌기/Ctrl+D = 복제 · Ctrl+E = 재생 위치에서 자르기 · Delete · L = 클립 안 되풀이 · 눈금자 Shift+끌기/‘구간’ = 되풀이 구간 · 맞춤(마디·박·1/16·끔) · 확대/축소 · 재생 위치 선이 따라감. 고른 클립의 내용은 아래 스텝 그리드·피아노롤이 그대로 고침(스텝 시퀀서 느낌 유지).
- ASSUMPTION ARR-LATER-WINS: 겹치게 놓으면 나중에 놓는 클립이 이김(에이블톤과 같음 — 덮인 부분은 잘림). ASSUMPTION ARR-SAME-TRACK: 클립은 같은 트랙 안에서만 옮김(트랙 사이 옮기기는 아직 없음). ASSUMPTION ARR-4-4: 눈금자는 4/4 마디.
- 안 한 것(정직): AI가 클립을 놓는 단계 말(AI 계획 말에 음악 단계 자체가 아직 없음) · 오토메이션(CV 레인)을 클립/편곡 길이로 늘리기 · 클립 왼쪽 끝 줄이기 · 트랙 사이 옮기기 · 클립 이름 바꾸기 화면.
## 2026-12-02 — VIEW3D-05 직접 3D 편집 기본기(숫자 입력·눈금·상자 고르기·키프레임·GN 존·안쪽 그룹) (USER_STATED — FINAL_COMPLETION_MASTER_PLAN 3절 승인 범위 · 구현 선택은 ASSUMPTION)
- 숫자 입력(Blender NumInput): G/R/S 중 숫자·'.'·'-'(부호)·Backspace → 마우스 대신 그 값(옮기기 = 묶은 축 거리, 축 없으면 X · 돌리기 = 도 · 크기 = 배율). 다 지우면 다시 마우스. 계산 `app/src/app/blend-precise.ts`.
- 눈금(Ctrl을 누른 동안): 옮기기 1 · 돌리기 5° · 크기 0.1. ASSUMPTION VIEW3D-SNAP: 옮기기 눈금 1 고정(Blender는 확대에 따라 격자가 바뀜) · 숫자 입력이 있으면 입력이 이김.
- 상자 고르기: B → 끌기 = 화면에 그려진 면이 상자에 닿는 물체를 더 고름 · Shift+끌기 = 빼기 · Esc 취소 · 앞(활성) 물체 그대로. 왼쪽 끌기 = 둘러보기는 그대로(B 없이). ASSUMPTION VIEW3D-BOX: 가려진 물체도 고름(X-ray 상자와 같음). 선택은 보기 상태(작품 기록 아님 — VIEW3D-04 ③과 같음). `blend-box.ts`.
- 키프레임(I): 고른 물체의 지금 위치·회전(오일러)·크기 → 월드 타임라인 지금 시각의 장면 프레임(frameAtSeconds — RT3·world-clock-run과 같은 연결)에 기존 구조 편집 fcurve-set 9곡선 × 물체 = 작품 명령 하나(실행 취소 한 칸 · 되돌리기 = invert가 읽은 그 전 곡선). 같은 프레임이면 값만 바꿈. 쿼터니언·축각은 이유를 말하고 안 보냄. ASSUMPTION VIEW3D-KEY-VALUE(`blend-keyframe.ts` 머리말). 진짜 bpy: `integrations/tests/test_blender_keyframe_insert.py`.
- GN 존: 사이드카 읽기가 존 입력 노드의 짝(zone.kind·output — paired_output)을 줌 → 노드 그래프에 존 칸(시뮬레이션·반복·요소마다 · 존 입력에 기대는 노드를 감쌈). 존 안 노드 값·잇기는 기존 편집 그대로. 진짜 bpy: `test_blender_gn_zones.py`.
- 그룹 노드: '안 보기'로 들어간 안쪽 그룹을 이제 **고침**(GN-NODES-01의 '안쪽은 읽기만'을 넓힘 — ref.group = 그 그룹 · 사이드카 _resolve가 이미 받음). Blender처럼 그 그룹을 쓰는 곳이 모두 바뀜 — 쓰는 곳 수를 보임.
- 안 한 것(정직 · 새 기능이 될 몫): 존 노드 더하기·빼기 · 존 상태 항목(state items) 편집 · 그룹 노드 더하기·빼기 · Blender 곡선을 월드 레인 화면에 '블렌더 곡선'으로 보이기(D-10 — 넣기만 함) · 회전 중심·지역/전역 축 바꾸기 · 확대에 따른 눈금.
## 2026-11-21 19:09 — VIEW3D-04 손잡이(돌리기·크기) · 여러 물체 함께 고치기 (USER_STATED "아직 안된것 일단 구현하고" · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 손잡이: 도구 단추로 고름(처음 = 옮기기 — 예전 화면 그대로) · '모두'는 화살·고리·상자를 한꺼번에. 고리 끌기 = 잡은 점의 접선 방향으로 끈 길이 ÷ 고리 반지름(고리가 누워 보여도 됨), 상자 = 축의 화면 방향으로 끈 길이 ÷ 축 길이, 흰 고리 = 중심까지 거리의 비.
- 여러 물체: 중심 = 고른 물체 원점의 평균(Blender Median Point). 돌리기·크기는 물체마다 값 + 위치를 같이 → 모두 작품 명령 **하나**(blend.edit 여러 개 · 사이드카 요청 하나 · 실행 취소 한 번). 하나라도 못 고치면(예: XYZ 오일러가 아닌 회전) 아무것도 안 보내고 이유를 말함(일부만 바뀌지 않게).
- ASSUMPTION: ① 하나만 골랐을 때 크기 상자는 그 물체의 축을 따름(크기 값이 물체 축 기준이라 본 대로 바뀜) ② 여러 물체에 축 묶은 크기는 원점은 세계 축으로, 크기 값은 물체의 같은 이름 축으로 — 물체가 돌아가 있으면 Blender 전역 축 크기와 모양이 다를 수 있음(기울기는 크기 값에 못 담음) ③ 선택은 이 화면 동안만(작품 데이터 아님 — 예전 chosen과 같음).
- 안 한 것(정직): 상자 끌어 고르기(B) · 회전 중심 바꾸기(커서·개별 원점) · 지역/전역 축 바꾸기 · 눈금 맞춤(Ctrl) · 숫자 입력. (부모·자식을 함께 고르면 자식이 두 번 움직이던 것은 11-22 FIX-MULTI-LANE에서 Blender 규칙대로 고침 — 고른 조상이 있는 자식은 건너뛰고 중심도 남은 것들로 · 사이드카 xform.parents)

- 안 한 것(정직): (클립 이름 바꾸기 화면은 ARRANGE-3에서 함. AI의 클립 놓기 · 편곡 길이 오토메이션 · 앞 자르기 · 트랙 사이 옮기기는 ARRANGE-2에서 함.)
## 2026-11-21 15:26 — VIEW3D-01 내장 Blender 3D 화면 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 결과 화면의 내장 Blender 칸(큰 화면·작은 칸 공용 `blend-viewport.tsx`)은 실시간 WebGL2 화면이 기본이고 자유 시점이 기본 시점. 장면 카메라는 '시점'에서 고름(끌면 자유 시점으로 나옴).
- 고친 것은 작품 명령 blend.edit(set-transform: location/rotation/scale · 되돌리는 값 = 지금 값) 한 칸 → 사이드카가 실제 장면을 고침.
- ASSUMPTION VIEW3D-GL: three.js를 들이지 않고 작은 자체 WebGL2 그리기(blend-gl.ts) — 재질은 기본색·금속·거칠기·투명만(실제 Blender 재질 노드의 모습은 '그림'(EEVEE)·'최종 렌더'(Cycles)가 보여 줌).
- ASSUMPTION VIEW3D-STUDIO: 세계가 검은 장면의 EEVEE 미리보기에만 임시 스튜디오 조명(요청 안에서 넣고 되돌림 · 응답에 studio 표시 · 화면에 '미리보기 조명'). 최종 렌더에는 안 넣음.
- ASSUMPTION VIEW3D-KEYS: 마우스가 화면 위에 있으면 글쇠가 그 화면으로(글 칸·대화상자에 초점이 있으면 뺏지 않음). 키프레임이 있는 물체를 고치면 재생 때 덮일 수 있다고 알림.

## 2026-11-21 14:50 — SPEED-PAR-01 첫 짓기를 프로그램마다 동시에 (USER_STATED 위임 · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 화면 `app/src/app/ai-parallel-build.ts`: 장면을 연 뒤 프로그램별 부름(cw:local-ai-part)을 한꺼번에 띄움 · 본래 부름은 `parallel: true, apps: []`(앱 안 노드만 · 바깥 앱 짓기 단계·꼭 넣을 앱 없음) · 본래 부름이 끝나면 프로그램별 부름을 기다린 뒤 결과 · 카드에 프로그램마다 줄.
- 데스크톱 `desktop/ai-parallel.cjs`: 부름마다 자기 임시 폴더·MCP 다리·출입증(ai-mcp prepare `withApp: false` — 앱 안 작품 도구 없음) · 자기 멈춤 모음(멈추기 = 모두 끊음) · 생각 medium · 종량제 막음 그대로.
- ASSUMPTION SPEED-PAR-AUTO: '알아서'(고르지 않음)면 넷 모두 띄우고, 요청에 필요 없는 프로그램은 그 부름이 needed:false로 바로 끝냄 — 카드에도 안 나옴.
- ASSUMPTION SPEED-PAR-CONTRACT: 서로 잇는 길은 앱이 이미 주고받는 신호 이름(sound·surface·swarm → TD·Max · cw_pitch·cw_gate·cw_area → Pd · Blender 물체 측정 → 앱 소리)을 모든 부름에 같은 규칙으로 줌(먼저 계획을 받는 순서 부름은 두지 않음 — 그만큼 빨라짐, 대신 각 프로그램 설계는 서로를 보지 않음).
- ASSUMPTION SPEED-PAR-UNDO: 카드의 '실행 취소'가 되돌리는 바깥 앱 기록은 마지막에 끝난 부름의 것만(앱 안 노드·장면은 그대로 전부 되돌림) — 남은 위험. (11-22 PC-CARD-01에서 고침: 본래 부름 + 겹쳐 돈 프로그램별 부름의 바깥 기록을 모두 되돌림 · 카드 MCP 줄도 합친 기록)
- 데스크톱 ai-mcp: 부름이 끝날 때 Pd 다리는 Pd를 쓴 부름만 닫음(동시에 도는 Pd 부름을 끊지 않게).
## 2026-11-21 14:50 — SPEED-SLIM-01 첫 짓기를 빨리: 시작 조각(app_recipe) + 요청 줄이기 (USER_STATED "작품 만드는 시간이 너무 느리니까 … 빨리빨리 할 수 있는 방법 생각해봐. 그렇게 수정해봐" · 14:48 "알아서 작업해" · 구현 선택은 ASSUMPTION) · 원문 위치: DECISION_REQUESTS 같은 시각 절(SPEED-PAR와 함께)
- **app_recipe**(새 MCP 도구, `desktop/ai-mcp-app.cjs` · 조각 `app/src/loop/ai-recipes.ts`): 결과의 소리·그림까지 이미 닿는 검사된 시작 조각 4개(form-breath · swarm-voice · picture-voice · fm-form)를 **한 번 부름**으로 넣음. law·voice·picture 식은 Claude가 요청에 맞게 줌. 화면이 app_apply_steps와 같은 검사(planFromAI)·실행 취소 한 칸으로 넣음 — 보통 노드라 사람이 바로 고침.
- ASSUMPTION SPEED-RECIPES: 조각은 출발점(지시문: "only a starting point, change or replace it freely") — 기성 창작법을 강제하지 않음. 앱 안 노드만(Blender·Pd·TD는 각 MCP).
- 첫 짓기 요청 줄이기(검사 규칙은 그대로): 노드 종류의 포트를 짧은 글로(`in mod:control`) · 이어지지 않은 바깥 앱은 이름·connected만, 이어진 앱이 없으면 read·send 설명 뺌 · 짓기 문법 예시는 지을 수 있는 앱 것만. 그래프 글 9,486 → 6,6xx자(빈 작품·Blender+Pd 기준).
- ASSUMPTION SPEED-SLIM-HONEST: 요청 글 크기는 느림의 주원인이 아님(전체 약 18~20K자 ≈ 7K 토큰) — 시간은 Claude의 생각·도구 왕복이 씀. 그래서 큰 효과는 app_recipe(첫 결과까지 도구 한 번)에서 기대 · PC 실측 전.

## 2026-11-21 14:36 — KEEP-BUILT-01 · FIRST-SCENE-EMPTY-01 · PICK-APPS-OFF-01 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- KEEP-BUILT-01: 첫 짓기가 시간 초과·오류로 최종 답 없이 끝나도, 짓는 동안 실제로 지은 것(앱 안 노드 = app_apply_steps · Blender MCP로 고친 장면 · 바깥 앱 쓰기)이 있으면 '실패'가 아니라 결과로 띄움(카드: "시간이 다 된 때까지 지은 것: …" + 문제 줄에 이유). 아무것도 못 지었을 때만 실패. 실행 취소 한 번 = 빈 작품 그대로. (`ai-first-build.ts` firstBuildEnd · `ai-live-work.ts` 끝난 뒤에도 지은 수를 기억)
- FIRST-SCENE-EMPTY-01: 첫 짓기의 3D는 늘 빈 장면(카메라·빛만, 배포본 `integrations/blender-embed/examples/empty.blend`의 사본)에서 시작 — solarpunk 예제도, 전에 열려 있던 장면도 다시 쓰지 않음(사람이 붙인 .blend만 예외). AI에게 주는 Blender 설명도 '빈 장면에서 직접 지음'으로.
- PICK-APPS-OFF-01: 사람이 뺀 앱은 AI에게 주는 앱 목록·꼭 넣을 앱·카드의 앱 줄·MCP 줄 어디에도 안 나옴('연결 안 됨'으로 보이지 않음) · AI에게는 "그 앱은 짓지도 말하지도 말 것"만.
- ASSUMPTION QUICK-FIRST-MINUTE: 5분(7분 이하) 짓기 지시문에 "첫 1분 안에 app_apply_steps로 Result의 소리·그림까지 닿는 작은 사슬을 먼저 넣고 그다음 다듬기"를 넣음 — 시간이 끊겨도 결과가 남게.
- ASSUMPTION KEEP-BUILT-SCENE: 장면은 작품에 넣은 뒤 Blender MCP 쓰기가 1번 이상일 때만 '지은 것'으로 침(빈 장면만 연 것은 결과가 아님).

## 2026-11-21 12:09 — AI-TIME-5MIN-01 시험 중 첫 짓기 5분 상한 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 첫 짓기(시작 카드) 전체 시간 = 사람이 고른 상한(기본 5분 · 15 · 45 — 이 창 동안, 작품 데이터 아님). 부를 때마다 남은 시간을 데스크톱에(deepMs 60초~45분) → CLI를 그 시간에 끊음.
- ASSUMPTION AI-TIME-EFFORT: 7분 이하 --effort medium · 20분 이하 high · 그 위 max(전에는 늘 max). 지시문: 5분이면 QUICK BUILD(다듬기 없음 · 4분 안에 답).
- ASSUMPTION AI-TIME-LATE: 고쳐 묻기 차례에 1분도 안 남으면 다시 부르지 않고 앞 답을 다시 씀(같은 답 → 반복 멈춤 → 검사 통과한 앞 답이 화면에). 사용자 "퀄리티가 낮더라도".

## 2026-11-21 12:07 — PICK-APPS-01 쓸 프로그램 고르기 · 긴 부름 전 연결 확인 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 시작 카드 '만들게 하기'와 AI 대화 칸에 '쓸 프로그램' 줄: 'Claude가 알아서'(기본 — AUTO-OPEN-01처럼 요청을 보고 Claude가 고름, 부름에 apps를 싣지 않음) · 끄면 Blender·TouchDesigner·Pure Data·Max를 체크. 고른 것은 이 창 동안만 기억(sessionStorage `cw.ai-apps` · 작품 데이터 아님).
- 고르면: 고른 앱의 MCP 도구만 붙임 · 안 고른 앱은 연결을 묻지도 켜지도(AUTO-OPEN wake) 않음 · Claude에게 '사람이 고른 것 / 뺀 것 — 뺀 곳에는 짓지 말 것'을 알림(desktop/ai-apps.cjs). 바깥 앱을 모두 빼면 앱 안 작품만.
- 첫 짓기: 장면을 연 뒤, 긴 부름 **전에** 고른 앱이 붙는지 확인(cw:ai-apps-check — Blender 장면 열림·앱 안 Pd·TD/Max 연결, 안 붙은 TD·Max는 그 앱만 깨워 보고 최대 45초) → 안 붙은 게 있으면 짓기 카드에 이름·이유 + '빼고 계속'(붙은 것만으로) / '멈추기'(부르지 않음). 카드의 멈추기도 그대로 통함.
- ASSUMPTION PICK-APPS-AUTO-NOCHECK: '알아서'일 때는 미리 확인하지 않음(예전 흐름 그대로 — 못 붙은 앱은 Claude에게 '못 씀'으로 알림). ASSUMPTION PICK-APPS-CHAT: 대화는 고르기만 적용하고 미리 확인 질문은 없음(대화 부름은 10분 상한).
- 줄인 창작 행위: 없음(기본은 그대로 알아서 · 사람이 좁힐 때만 좁아짐).
## 2026-11-21 09:20 — LIVE-BUILD-01 짓는 과정이 앱 위에 바로 뜨기 (USER_APPROVED "둘 다" · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 뜻(구현) ① 3D: 첫 짓기가 연 장면을 AI를 부르기 **전에** 작품에 '장면 노드'로 넣음(실행 취소 한 칸) → 결과 화면 전체에 내장 Blender 장면이 짓는 동안 떠 있고, 4초마다 사이드카에서 다시 읽고 평가해(쉴 때만 · 사본을 다시 열지 않음 — MCP로 고친 장면 보존) 따라 보임. 부름이 실패·멈춤·시간 초과여도 장면은 작품에 남음(예전: 닫음).
- 뜻(구현) ② 앱 노드: Claude에게 MCP 도구 `app_read_work`·`app_apply_steps({steps})`를 엶(첫 짓기 중에만) — 최종 답과 같은 단계 말·같은 검사(지어낸 id·없는 포트·식 오류 거절 → 이유·고칠 길이 Claude에게), 통과한 한 번 = 실행 취소 한 칸으로 구조 화면·결과 화면에 바로. 카드에 '앱 안: …' 줄이 하나씩.
- 최종 답: 남은 것만(모두 바로 넣었으면 빈 단계도 됨 — 그때는 바로 넣은 것 전체를 시작 판에서 다시 돌려 같은 검사·돌려 보기·요청 대응표로 확인, 다시 넣지 않음). 남은 단계는 **지금 판**에 검사.
- 시간: 첫 짓기 상한 45분 그대로(사용자 "높은 퀄리티를 만들려면 시간이 오래 걸리는 건 어쩔 수 없는 거지") · Claude 작업 순서에 '약 30분 안에 답하기, 고치기 두 바퀴까지, 답 쓸 시간 남기기'를 더함(끊겨도 지은 것은 남지만 무엇을 지었는지는 답이 알려 주므로).
- ASSUMPTION LIVE-SCOPE: 바로 넣기는 첫 짓기만(대화·AI 요청 칸의 '큰 변경은 먼저 보여 줌'을 건너뛰지 않게) · 장면 따라 읽기 간격 4초 · 바로 넣기 한 번 최대 64단계.
- 줄인 창작 행위: 없음(첫 짓기 '실행 취소(빈 작품으로)'는 장면·바로 넣은 칸까지 모두 되돌림).
## 2026-11-21 09:26 — AUTO-OPEN-01 앱 켤 때 TD·Max도 켜기 · 앱 고르기는 Claude (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 앱 시작 3초 뒤 설치된 TD·Max만 최소화 창으로 켬(APP-RUN-01 관리자 그대로: 이미 붙어 있으면 이어 씀 · **이미 켜져 있으면 두 번째 창을 켜지 않음**(tasklist) · 앱의 다리 파일만 · 끄지 않음). 설정 '앱 켤 때 TD·Max도 켜기'(기본 켬, userData/app-autoopen.json).
- Claude 부르기 직전 TD·Max MCP가 안 붙어 있으면 켜고 최대 45초 기다린 뒤 붙은 것만 도구로 줌. Claude에게: 요청을 보고 프로그램을 스스로 고를 것(3D→Blender · 실시간 영상→TD · 소리·패치→Max/Pd · 여러 매체면 같이) + 지금 못 쓰는 앱과 이유.
- ASSUMPTION AUTO-OPEN-WAIT: 45초(TD 첫 켜기가 느림 — PC 실측 전 값). ASSUMPTION AUTO-OPEN-RUNNING: 사람이 이미 연 TD·Max(다른 작품)는 건드리지 않고 다리가 붙기만 기다림 — 그 창에 다리가 없으면 그 앱은 '못 씀'으로 Claude에게 알림.
## 2026-11-21 09:51 — TD-TOKEN-01 TD MCP 허가를 암호화해 기억 (USER_APPROVED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- **바뀐 규칙:** 전에는 TDMCP OAuth 출입증을 허브 메모리에만(디스크에 안 씀 — 앱을 켤 때마다 브라우저 동의 창). 이제 출입증 + 등록된 앱 정보(client info — 없으면 다시 등록해 또 물음)를 **Electron safeStorage(Windows = DPAPI, 이 Windows 사용자만 풂)로 암호화해** `userData/td-mcp-auth.bin` 하나에 둔다(`desktop/td-auth.cjs`).
- 암호화를 쓸 수 없으면 **평문으로 쓰지 않고** 예전처럼 메모리만 — 연결 칸에 그렇게 알림. 깨진 파일은 버리고 한 번 다시 허가.
- 허브(`integrations/mcp_hub.py`)는 파일을 쓰지 않음: 첫 줄로 받고, 새 출입증을 받으면 앱에 돌려줌(앱이 암호화). 만료 → SDK가 갱신용 표로 조용히 갱신. 기억한 것이 TD에서 거절되면(등록이 사라짐 등) 한 번 지우고 다시 물음(TD가 꺼짐·사람이 시간 안에 안 누름은 지우지 않음).
- '뒤에서 실행·연결 유지' 칸에 상태 한 줄 + 'TD 허가 지우기'. 값은 화면·기록·오류 글 어디에도 없음.
- ASSUMPTION TD-TOKEN-REJECT: "거절됨" 판단 = 오류 이름에 OAuth 또는 글에 invalid_client·invalid_grant·unauthorized·401·invalid_token(시간 초과·연결 오류 제외). PC에서 TD를 다시 켠 뒤에도 기억한 등록이 통하는지는 아직 모름(USER_ACTION_QUEUE 72).
- 줄인 창작 행위: 없음. 안전: 허가 절차는 그대로 켜 둠(②안 아님) — 다른 프로그램은 여전히 허가 없이 TD를 못 조작.
## 2026-11-21 09:22 — BLEND-QUALITY-01 결과 화면의 내장 Blender를 일반 Blender처럼 (USER_STATED 지시 · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 뜻(구현): 큰 결과 화면은 장면이 멈추면 저절로 **내장 Blender가 실제로 그린 그림**(Solid → GPU면 EEVEE)을 칸의 실제 픽셀 크기로 · '최종 렌더'(Cycles · 노이즈 제거 · 4K까지) · 띠에 실제로 그린 엔진과 크기 · '메시 보기'로 평가 메시와 비교 · 물체 고르기는 그림 위에서도(같은 시점의 면으로).
- ASSUMPTION BLEND-QUALITY-AUTO: 편집·평가·다른 렌더·AI 짓기 중에는 저절로 그리지 않음(실행기는 하나) · GPU 없음이면 EEVEE를 저절로 하지 않음 · 저절로 그림은 앱 관리 폴더 views/에 최근 4장만(사람이 누른 렌더는 renders/ 그대로) · 장면 카메라를 고른 보기에서는 평가 메시(그 카메라 렌더는 아직).
- 줄인 창작 행위: 없음(메시 보기·시점 고르기·세부 수정 그대로).

## 2026-11-21 08:53 — AI-CHAT-01 Claude와 대화하며 작품 만들기 (USER_APPROVED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 뜻(구현): 'AI 요청' 칸의 맨 위 기본 = Claude 대화(예전 요청 방식은 그 아래 '다른 요청 방식'에 그대로) · 결과 화면 오른쪽 아래 '대화'로 같은 대화를 떠 있는 창으로.
- 한 번 말하면: AI가 지금 작품(구조·값)과 최근 대화를 보고 답 글 + 바꿀 것(없으면 말만). 바꿀 것은 구조 제안과 같은 길 — 앱 검사·고쳐 묻기(3번)·돌려 보기 → 'AI 적용' 설정대로 작은 변경은 바로, 큰 변경은 먼저 보여 주고 대화 안 '적용·거부' · 실행 취소 한 칸. 지어낸 노드는 앱이 받지 않고 작품 그대로.
- ASSUMPTION AI-CHAT-HISTORY: 대화 기록은 이 창 동안만(작품 데이터 아님), AI에게는 최근 대화 5000자만 · Claude CLI 세션 이어 쓰기(--resume)는 쓰지 않음(부를 때마다 새 임시 폴더) · 열린 Blender·TD·Max·Pd는 앱이 붙여 주는 MCP로(첫 짓기와 같은 권한) · 목소리 대화는 아직(선택지에 있었으나 고르지 않음).

## 2026-11-20 23:26 — MOCK-REMOVE-01 화면에서 MOCK 전부 지우기 (USER_STATED · 범위 USER_APPROVED) · 원문: DECISION_REQUESTS 같은 이름 절
- 뜻(구현): 고정 이름으로 값을 읽던 'MOCK 그림'이 없어짐 — 예제의 궤도 입자(Particle Motion)는 **force 입력을 연결대로** 읽고(끊으면 안 읽음) 결과 그림 입력에 이어졌을 때만 그려짐 · 실행자 'mock-visual' → 'orbit'(앱 그림) · 모든 노드 mock 표시 끔 · 노드 이름의 '(Mock)' 없앰 · 배지·결과 아래 글·Inspector·구조 판정·신호 이름·기록 등급·매뉴얼에서 MOCK 글자 없앰 · 그릴 것이 없으면 '앱 그림 없음'(가짜 그림 없음).
- 노드 목록: 예전 시연용 궤도 입자 종류('visual' Particle Motion)는 목록에서 뺌(예제 작품의 그 노드 하나만 그려지므로 새로 더하면 거짓) — 입자는 '입자 시뮬레이션(실제)'. Sensor/Noise는 '잡음(정해진 식)'으로 남김(seed·rate 식 — 장치 아님).
- 남긴 것(정직하게): 저장 형식의 mock 칸(옛 파일 읽기) · 옛 파일에 mock 표시가 있으면 실행 계약이 알리는 규칙 · 내부 이름(예: 기록 등급 키 'deterministic-mock', CSS 'mock-badge')은 화면에 안 보임.
- 줄인 창작 행위: 없음(궤도 입자 고르기·잡기·꽂기는 그대로 — 이제 연결대로). 새 작품에 궤도 입자를 더하는 길만 없어짐(대신 실제 입자 시뮬레이션).

## 2026-11-20 23:03 — AI-SHOW-BLEND-01 · AI-DEEP-01 · AI-ATTACH-01 첫 짓기: Blender가 결과 화면에 · 깊고 길게 · 파일 붙이기 (USER_STATED · 구현 선택은 ASSUMPTION) · 원문: DECISION_REQUESTS 같은 이름 절
- 사용자 원문(줄임): "클로드가 블렌더로 만든 거 안 떠. 결과창에 그냥 그 MOCK만 떠" · "시간이 오래 걸리더라도 내가 명령한 거를 좀 깊게 생각해가지고 만들었으면 좋겠고" · "이미 있는 프로젝트라던가 사진이나 영상 같은 거를 따로 첨부해가지고 … 그걸 보고서 작업할 수 있게"
- 원인(고침): ① 내장 Blender 장면은 결과 화면 오른쪽 아래 360×240 칸이었고(짓기 카드에 가림) 결과 화면은 MOCK 그림 · 배지 'MOCK 미리보기' ② Blender 단계가 미리 연 장면을 가져간 뒤 구조 편집을 못 지으면 장면을 잃어 작품에 장면 노드가 안 들어감.
- 뜻(구현): 작품에 내장 장면이 있으면 그 장면이 결과 화면 전체(배지 '내장 Blender 실제 장면') · 4초 동안 그대로면 내장 Blender 실제 렌더를 한 장 받아 보임(메시 미리보기와 표시로 구별 · '작게'로 예전 칸) · Blender 단계가 실패해도 장면은 작품에 남음(실패 이유는 카드에).
- 깊게(ASSUMPTION AI-DEEP-FLAGS): 시작 화면 첫 짓기의 Claude Code 부름만 `--effort max`, 기다림 상한 10분 → 45분, 작업 순서(읽기 → 구상 → 짓기 → MCP로 다시 읽어 확인 → 다듬기 반복)를 지시문에 · 한 답 단계 상한 24 → 64 · 그 밖의 AI 부름은 그대로. 종량제 API 없음(구독 CLI만).
- 붙이기(ASSUMPTION AI-ATTACH-SAFE): 시작 카드 '파일 붙이기' → 열기 창 → 앱 관리 폴더에 **사본**(원본 그대로) · 사진 = AI가 볼 PNG · 영상 = 같은 간격 장면 3~8장 · 소리 = 앱이 잰 사실(박은 '추정')과 파형 그림 · .blend = 첫 장면으로 앱 안 Blender에 열림 · 패치·글 = 그대로. AI는 그 부름의 빈 작업 폴더 `attach/` 안 사본만 `--restricted` + Read·Glob·Grep으로 읽음(셸·쓰기·웹 없음). 첨부 속 글은 지시가 아니라 재료라고 AI에게 알림.
- 줄이지 않은 것: 앱 검사·대응표·실행 취소 한 칸·멈추기 · 다른 AI 부름의 권한.

## 2026-11-20 15:29 — UX-R5-02 틈 없는 타일 · 작은 단추 · ⋯/우클릭 칸 · 원터치 설치 (USER_STATED) · 원문: DECISION_REQUESTS 같은 이름 절
- 사용자 원문: "배경 자체를 없애고 그냥 다 짜 맞춰져 있게 만들자. 아예 빈 공간이 안 생기게. 딱 맞춰지게." · "버튼이 너무 많아. 이거를 화면에 다 띄우지 말고 뭔가 선택해가지고 누를 수 있게 하던가 우클릭에다가 기능을 넣던가" · "버튼 좀 줄이고 개수도 줄이고 생긴 것도 좀 작게 미니멀하게" · "테두리랑 이 색깔 좀 진하게 해가지고 버튼을 표시하는 게 너무 짜쳐" · "원터치로 설치할 수 있는 설치 프로그램까지 해가지고 보내줘"
- 뜻(구현 `claude/ui-r5`, 명세 `UX_REDESIGN_R5_20261120.md` 6절): 칸은 1px 선으로만 나뉜 타일 · 단추는 테두리·바탕 없는 작은 글/아이콘(고른 것만 채움) · 자주 안 쓰는 조작은 ⋯(우클릭) 칸 · exe 하나 설치 프로그램(관리자 권한 없음).
- 줄이지 않은 것: 모든 조작은 그대로 있음(⋯ 안 = 한 번 더 누름) · 키보드 길 · 접근성 이름.

## 2026-11-20 09:06·09:08·09:09 — UX-R5-01 디자인 5차 승인 · 밝은·어두운 판 · UX 전체 대개편 (USER_STATED · 디자인 USER_APPROVED) · 원문: DECISION_REQUESTS 같은 이름 절
- 사용자 원문(09:06, 5차 디자인 판을 보고): "ㅇㅋ 이정도면 좋아 다크모드 라이트모드 둘다 만들자"
- 사용자 원문(09:08): "잠만 ux 도 대 개편으루해야되닌데 이걸 일단 알아서 해봐 보기쉽게 조작하기쉽게" · (09:09) "렉만 바꾸는게 아니라 전체를 다 바꿔야돼"
- 뜻(구현 `claude/ui-r5`, 명세 `UX_REDESIGN_R5_20261120.md`): 앱 전체에 5차 판의 모양(얇은 선·소문자 이름·신호 색·그래프)과 테마 두 벌 · 음악을 보기 전환의 하나로 · 위 막대 한 줄 · 랙 모듈 그래프는 진짜 값. 접근성 이름·직접 편집·키보드 길·MOCK/실제 배지는 그대로.
- ASSUMPTION(사용자 확인 대상): 기본 테마 어두운 판 · 모서리 작은 둥글기(5차 판대로 — CRISP-01 "각지게"보다 둥긂) · 엔진이 안 보내는 미터(RMS·상관·고니오)는 그리지 않음.

## 2026-11-19 22:13 · 22:19 — PD-LITE-01 Pure Data를 앱 안에 합치고 Pd MCP로 AI가 다룸 (USER_STATED · 받기 USER_APPROVED) · 원문: DECISION_REQUESTS 같은 이름 절
- 사용자 원문(22:13): "그리고 맥스도 연결을 하긴 하는데 맥스는 오픈소스가 아니잖아. 그러니까 맥스랑 비슷한데 오픈소스로 나와 있는 것 중에서 퓨어 데이터라는 게 있거든. 퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자. 그리고 퓨어 데이터에 MCP도 있거든. MCP도 다운로드를 하고, 그렇게 해서 AI가 퓨어 데이터를 자유자재로 조정할 수 있게."
- 받기·설치 허락(22:19, 선택 응답 — 조율자 전달): "Pure Data·Pd MCP 받기·설치" 허락 — 공식/GitHub에서만, 코드를 읽고 나서, 클라우드 작업 폴더·PC 사용자 폴더에만(관리자·시스템 설치 없음), 필요하면 MCP용 uv/npm 패키지를 그 폴더 안에. PC 쪽 스크립트는 BOM 있는 UTF-8 .ps1.
- Max 연결은 그대로 둔다(사용자: "맥스도 연결을 하긴 하는데").
- 뜻(구현 `claude/r10-puredata-s`): ① Pd 0.56.5 vanilla + libpd(BSD-3)를 wasm으로 앱 안에(Cardinal과 같은 길 — 트랙 "Pd" 단추 · 실시간 처리기와 WAV가 같은 wasm) ② 설치한 Pd MCP = jfboisvenue/pd-mcp-server(MIT · 커밋 a4e9143 고정) — 데스크톱이 127.0.0.1:3000에서 FUDI를 받아(AI 부름 동안만) 앱 안 Pd 트랙 패치로 넣음 ③ AI-MCP-01 부름마다 Pd 도구 · 쓰는 곳은 앱이 만든 Pd 패치만 · 되돌리기 ④ AI 첫 짓기에 pd 단계(Blender 면적 → Pd [r 이름] · Pd 소리 → 앱 믹스) ⑤ Pd 구조 칸에서 사람이 패치 글을 직접 고침.
- 하지 않은 것(사용자 확인 대상 아님 — 기술 한계): 진짜 Pure Data 프로그램을 따로 띄우지 않음 · 앱 안 Pd에는 파일·네트워크·하위 프로세스 물체(netsend·netreceive·pd~·soundfiler 파일 등)가 없음(ASSUMPTION PD-LITE-NET).

## 2026-11-18 23:05·23:06 — AI-MCP-01 AI 요청은 항상 MCP로 · 앱 안 Blender도 설치한 Blender MCP로 (USER_STATED, 사용자 대화 원문) · 원문: DECISION_REQUESTS 같은 이름 절
- 사용자 원문(23:05): "블렌더 MCP로 내 앱 안에서 실행하고 있는 MCP를 조작하지 못한다고? 어차피 똑같은 MCP, 아니 똑같은 블렌더인데? 똑같은 블렌더를 똑같은 클로드가 조작하는데 안 된다고? 일단 대답을 해봐."
- 사용자 원문(23:06): "아니, 가능하면은 내가 항상 AI한테 요청을 할 때 항상 MCP를 사용하게 해. 항상 MCP를 사용하게 해."
- 뜻(구현 `claude/r8-mcp-n`): ① Claude 부름마다 그 부름만의 MCP 서버('cw')를 붙이고 그 도구만 허락(셸·파일 쓰기·웹 막음) ② 앱 안 Blender는 사용자가 설치한 Blender MCP(blender-lab-server) → 127.0.0.1:9876 → 앱 안 Blender 사이드카가 같은 말로 받음(부름 동안만 열림) ③ TD·Max는 앱 MCP 허브의 설치한 MCP ④ 쓰기는 앱 쪽 정책으로 own 자리만(앱 안 Blender 장면 사본 · TD /cw_ai · Max cwai_ 물체) ⑤ 바깥에 지은 것은 카드의 실행 취소 한 번으로 되돌림. 쓸 MCP가 없으면 이유를 카드에 적고 지금 방식. Codex·로컬 모델 부름은 아직 MCP 없음(이유 기록).

## 2026-11-18 22:07 — BLEND-ALL-01 내장 Blender로 전부 (USER_STATED, 사용자 대화 원문) · 원문: DECISION_REQUESTS 같은 이름 절
- 사용자 원문: "그럼 앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자."
- 직전 맥락(Claude 질문): Blender 편집 화면을 앱 안에 넣는 '새 기능' vs 우리 화면의 편집 종류를 넓히는 '코드로 해결(권장)'. 사용자는 이 결정으로 답함 → **편집 넓히기는 '코드로'로 보고 진행**, 진짜 Blender 편집 창을 앱에 넣는 것은 **하지 않음**(새 기능 — 사용자가 GPT와 상의할 몫, FIX-OR-FEATURE-01).
- 뜻(구현 `claude/r7-blendall-j`): ① 따로 설치한 Blender는 **기본 꺼짐** — 켜지도 붙지도 않음(그림 7422·값 다리·뒤에서 켜기). 사람이 '외부 프로그램 연결'의 "따로 설치한 Blender도 쓰기"를 켤 때만(이 컴퓨터 설정). ② 3D는 앱에 든 Blender(내장 사이드카)로 · 구조 편집 13종(노드 더하기·빼기·끄기·설정 · 수정자 더하기·빼기·켜고 끄기·차례 · 재질 칸 · 기본 도형 물체 더하기·빼기 · 숨김 · 부모) — 편집마다 정확한 되돌리기를 사이드카에 먼저 물어 실행 취소 한 칸. ③ 바깥 Blender에만 기대는 예제 부분(세계수·네 프로그램 그물의 Blender 쪽)은 아직 내장으로 못 옮김 — 화면에 그렇게 말함.

## 2026-11-18 — PC 실측 뒤 결정 3건 (USER_APPROVED, 선택 응답) · 원문: DECISION_REQUESTS 같은 이름 절
- **AI-AUTO-PLAN-CLI**: AI가 구조를 지을 때(plan 역할) 자동으로 고르는 모델 = **Claude Code CLI(구독)**. 사용자 답 "구조 짓기만 Claude Code (권장)". 나머지 역할(식·코드 · 설명 · 고르기 · 분류)은 그대로(ASSUMPTION AI-AUTO-LOCAL 로컬 먼저). Claude Code CLI가 없으면 예전 순서로 넘어가고 화면 까닭 글에 그렇게 적음. 사람이 'AI 모델' 칸에서 언제든 바꿈. 구독 사용량(종량제 아님 — NO-PAID-API-01 그대로).
- **R4-PC 실측 FAIL 셋(CW-405 · CW-906 · PK-19)은 코드로 해결**: 사용자 답 "코드로 해결 (권장)" — 원인을 재현해 확정하고 제품 결함이면 제품을, 잘못 재는 것이면 측정 규칙을 고침. 기준은 느슨하게 하지 않음. 고친 것: REACH-LINE-01(점검 규칙) · MUSIC-OPEN-INBAR(제품) · WIN-MIN-01(제품 · ASSUMPTION) · CW-405-RATE(측정 — 문턱 그대로). 판정은 여전히 "실측 기록 · 판정 대기".
- **11-16에 켜 둔 예전 Renat Table 창 닫기 허락**: 사용자 답 "닫아도 됨 (권장)" — 메인이 닫고 남은 외부 앱 실측을 이어 감.

## 2026-11-16 21:59 — R4 핵심 기능 우선 (USER_APPROVED, 선택 응답)
- 사용자 원문: "R4 중에서도 좀 핵심적인 기능이랑 관련 있는 것부터 해나가자. 뭔가 그냥 부수적인 기능이라던가 세세한 거 말고 좀 핵심적으로 크게 있는 기능 같은 거를 먼저 만들자." → 네 묶음을 모두 고름(병렬): ① AI가 작품을 짓기(PC의 Ollama 무료 로컬로 실제 모델까지) ② 외부 앱 실제 구조 짓기·뽑기(PC에서 agent-desktop으로 실제 실행) ③ 공통 시간표 다음 단계(**CW-302 S2·S3 승인**: 작품에 템포 지도·반복·leader 저장 + 박/프레임 단위 예약 · Blender·Live·Max) ④ 외부 앱 기반 랜덤 생성·추천(요청표 49 권장안 승인: 연결된 앱 구조 위에서 무작위로 잇는 생성기, 앱 없으면 이유와 함께 꺼짐).

## 2026-11-16 14:5x — 말로 정할 수 있는 결정 6건 (USER_APPROVED, 선택 응답 · 사용자 "일단 내가 지금 말로 할 수 있는거부터 하자") · 원문: DECISION_REQUESTS 같은 이름 절
- **EXTERNAL-BASE-01(방향)**: 사용자 원문 "결과적으로는 mock가 존재하면 안되니까 이건 그리 중요한 문제가 아님. 우리는 작품을 외부 워크스테이션에 기반으로 만드는게 지금의 방향성임" + 고른 처리 "지금 MOCK 예제를 외부 앱 기반으로 교체". → 사용자에게 보이는 MOCK 예제를 TD·Blender·Max·Live 기반 예제로 바꿈(요청표 30·CW-110은 이 방향으로 닫음). 앱이 없는 PC에서는 예제가 그 앱을 기다린다고 정직하게 말함.
- **ARCHIVE-RESTORE-01(요청표 28 · CW-1002)**: 원리 기록이 가득 차면 비우는 것을 **보관 칸으로 옮기고 되살리기**(권장안 (나)).
- **PICK-AMBIG-01(요청표 24 · CW-501)**: 겹친 후보가 둘 이상이고 거리가 비슷할 때만 **작은 고르기 목록** — 평소 한 번 클릭은 그대로(권장안).
- **IMAGE-LAYERS-01(요청표 26 · PK-13)**: 식 그림을 **레이어처럼 여러 개** 결과에 연결 · 연결마다 합치는 방식(더하기·덮기·곱하기…, 기본 더하기)(권장안).
- **CW306-FIX(FIX-OR-FEATURE)**: CW-306 전체 실행 때 가끔 실패 → **코드로 해결**.
- **DEPLOY-01(CW-1003)**: 배포 대상 **Windows만 · 서명 없이**(ZIP, 비용 없음).
- **ADR-02-②(R3-Q2)**: "진행 (권장)" → 식 언어에 기억·반복 + 우리가 만든 WASM으로 실행, 배포본 CSP에 WASM 허용 한 줄(`'wasm-unsafe-eval'`) — 바깥 코드는 여전히 못 돌림, 값은 지금과 비트 같아야 함. **③(자유 JS 격리 상자)**: "② 끝난 뒤 다시 (권장)" — 지금 하지 않음.
- **PK09-FIX**: "코드로 해결 — 원인 재현부터 (권장)" → 새 수용 조건(옛 R0-STATE-FEEDBACK-01 AC는 낮추지 않음): 알림이 안 뜨는 원인을 먼저 재현·확정하고 그 원인만 고침.
- **CW302-DESIGN**: "Claude·Codex가 설계안 만들어 가져오기 (권장)" → 공통 시간표 설계안(후보 비교·권장안 하나) 문서로 — **승인 전 구현 안 함**.
- **CW302-C-S1(공통 시간표, 11-16 오후 선택 응답)**: 설계안 `CW302_COMMON_SCHEDULE_DESIGN_20261116.md` 권장안 **C 채택 · 첫 단계(S1)만 구현**(작품 파일 형식 그대로) · 첫 외부 앱 **TouchDesigner** · 허용 오차 권장 목표치(앱 안 소리끼리 1샘플 · 앱 그림 1프레임 33ms · 외부 앱 ±20ms) · 확인 불가 시 **"정확도 모름" 표시하고 계속** · leader 외부 앱이 끊기면 **작품 시간 멈춤**(보낸 명령은 남기고 다시 이어지면 다시 맞춤) · S2 저장은 **템포 지도·반복·leader** · Mock은 EXTERNAL-BASE-01대로(제품 없음, 시험 장면 입구만).

## 2026-11-18 밤 — Cardinal 엔진 개조 (사용자 직접 결정)
- **CARDINAL-01 (23:10·23:11·23:12 원문):** 23:10 "VCV보다는 카디널을 쓰는 게 나은가? 만약에 카디널을 쓴다고 일단 가정을 하고, 카디널도 블렌더처럼 그 백그라운드에서 따로 돌리는 걸로 하자. 그리고 우리가 만들어 놓은 시퀀서 있잖아. 시퀀서랑 렉 기능. 이거를 다 카디널로 다시 만들자. 그러면은 또 카디널이 있는 거를 우리가 가져올 수도 있고, 우리가 개발할 수도 있고 그런 거잖아. 더 좋을 것 같아." → 23:11 "아니야. 생각해보니까 카디날을 뒤에서 따로 돌릴 필요가 없고, 카디날 소스가 오픈 소스니까 그걸 개조해가지고 우리만의 시퀀서 렉으로 만들자. 그냥 뒤에서 백그라운드에서 돌릴 필요 없어. 그냥 새로 만들면 돼. 개편시키면 돼. 우리 방식대로." → 23:12 GPL 질문에 "GPL 괜찮음 — 개조해서 합치기".
  - 뜻: 별도 프로세스 없음. Cardinal(Rack 엔진 + GPLv3+ 모듈)을 앱 안(AudioWorklet, wasm)으로 개조해 시퀀서·랙 엔진으로. 화면은 우리 React. 기존 시퀀서·랙은 새 길이 검증될 때까지 그대로(은퇴는 사용자 확인).
  - 게이트: 앱 LICENSE·THIRD_PARTY_NOTICES·대응 소스 안내 변경은 **main 병합 전 사용자·변호사 최종 확인**(요청표). 설계·실측: `CARDINAL_ENGINE_20261118.md`.

## 2026-11-15 — 이름 변경·프로토타입 릴리즈 (사용자 직접 결정)
- **2026-11-15 20:06 MUSIC-RACK(사용자 지시):** #103 Chassis 랙 디자인·34개 모듈·The Grid 패칭 명세대로 #104에서 분기해 구현 — 3단 랙·모듈별 전면 패널·케이블이 실제 소리를 바꿈, 첫 경로(스텝 → 랙 → 재생 → Undo·저장·재열기·WAV) 먼저, 대표 6 → 34개 표 순, 공식 매뉴얼 기준 · 문서에 없는 동작은 실앱 확인, 작동 검증 먼저 · 디자인 마감 나중, Draft PR. ASSUMPTION 2개(되먹임 한 구간 늦게 · 옛 체인 자동 이전 안 함)는 `MUSIC_RACK_IMPLEMENTATION_20261115.md` 2절.
- **2026-11-15 16:12·16:1x NAME-RENAT-01(사용자 원문):** "지금까지 작업한거 정리해서 릴리즈에 올려. 프로토타입이야. … 이름도 바꿔놔. 르네상스 테이블 줄여서 르네트 테이블이야. 영어로" → 영어 철자 후보 중 사용자 선택 **"Renat Table"**.
  - 바꾼 것: 앱 머리 제목·창 제목·오류 창 제목·HTML 제목·Max로 옮긴 조각의 출처 주석·Windows 묶음 이름과 exe 파일 이름(`Renat Table.exe`).
  - **ASSUMPTION(호환):** 저장 위치(문서/Creative-Workstation/Library, Electron userData를 정하는 desktop/package.json 이름)·작품 파일 형식·내부 ID·저장소 이름은 그대로 — 바꾸면 이미 저장한 라이브러리·설정을 못 찾음. exe 안의 Windows 설명 문자열은 기준 런타임 그대로(리눅스에서 다시 쓰지 않음).
  - 릴리즈: GitHub 프리릴리즈(프로토타입) — main 병합 아님.
- **2026-11-15 18:4x FIX-OR-FEATURE 답(사용자):** 실제 Windows 결함 ①오류 띠(음악 편집과 겹침) ②손상 파일 안내(영어 원문뿐) ③WAV 저장 창 두 번 — 셋 다 "코드로 해결". (같은 원인인 확인 창 깔림은 ①로 묶어 고침)

## 2026-11-12 — R3 사용자 결정 (17:44)
- **2026-11-12 17:44 MIC-INPUT-01(사용자 직접 결정):** "자연 입력: 마이크부터 구현해. 사용자가 켤 때만 작동하고 원본 오디오는 저장·전송하지 않도록 해. 카메라는 이후로 미뤄." → 마이크는 사람이 켤 때만, 소리는 화면 안에서 세기·음높이 숫자로만 쓰고 저장·전송하지 않음. 실행본 권한은 소리(마이크)만 허락 — 카메라·화면 캡처는 그대로 거절. (전의 NIGHT-SENSOR-01 "마이크·카메라 안 씀"은 마이크에 한해 이 결정으로 바뀜.)
- **2026-11-13 20:13 결정(사용자 원문):** "요청 표 21번은 (가)로 확정해. 그림 식에 가로 위치 u와 세로 위치 v를 0~1 범위로 추가하고, x와 t의 기존 의미는 유지해. 좌표 원점과 축 방향은 기존 그림 좌표계에 맞추고 시험으로 확인해." → EXPR-PICTURE-01: `u`·`v`는 **그림 식(영상 노드의 식)에서만** 켜짐(다른 식에서 `u`·`v`를 상태 이름으로 쓴 작품은 그대로) · 원점 = 왼쪽 위, v는 아래로 · 칸 가운데 기준. 같은 지시: 자유 JS "다시 돌려 견주기"를 화면에서 검증 — (A) 기록 재현은 구현·검증, (B) 고친 코드로 다시 계산은 **아직 없음**(남은 범위). 통합 재검사 + PR #100 기록.
- **2026-11-13 12:34 결정(사용자 원문):** "좁은 창에서 알림이 조작 UI를 가리는 문제는 기존 코드 수정으로 해결하고, 보류한 디자인 개선을 다시 검증해줘." · "자유 JS의 Inspector 직접 적용은 실행 승인으로 인정하는 방식을 유지해. 단, 외부 파일·AI 코드의 별도 승인 절차와 격리는 유지해." · "식의 delay 기능은 유지해." · "자유 JS가 WAV 내보내기에서 0으로 처리되는 문제를 우선 개선해. 실시간 결과와 내보낸 결과의 일치성을 검증해줘." · "간헐적으로 실패하는 형태 끌기 시험의 실제 원인을 조사하고 안정화해줘." · "기존 창작 자유도와 안전성을 유지하고 불필요한 기능 추가는 피할 것. 결과는 Draft PR에 기록하고 main 병합은 하지 마." → 요청 표 16(`delay` 유지 — **USER_APPROVED**, EXPR-MEMORY-01의 ASSUMPTION 해제) · 17("본 글" 방식 유지 — **USER_APPROVED**, 세션에만 두는 것·상한 숫자는 그대로) · 18(코드로 — **USER_APPROVED**). main 병합은 여전히 승인 밖.
- **2026-11-13 07:18 승인(사용자 원문):** "내가 해야하는건 일단 하지 말고 승인 필여한건 승인해줄게. 나머지 작업 다 끝나면 보고해" → 범위를 물음(07:2x, 고르기 창) → **사용자가 넷 다 고름 = USER_APPROVED:** ① **보안 설정 한 줄**(식을 우리가 만든 WASM·셰이더로 돌리기 위한 CSP — 사람이 쓴 글은 실행기에 닿지 않음) ② **구조 개선 브랜치 통합**(전체 검사 + 독립 검토 통과 시, 작업 브랜치에 — main 아님) ③ **디자인 권장안으로 진행**(방향은 Claude가 정하고 결과를 보고 고칠 수 있게) ④ **새 패키지(자유 JS 상자 — QuickJS)**. **승인하지 않은 것(그대로):** main 병합 · 코드 서명·유료 비용 · 사용자 세트/마이크/스피커를 사용자 없이 쓰는 것 · `eval`/`new Function`으로 사람 글 실행(기각 유지). **사용자가 해야 하는 것(UAT·귀·장치·파일·Live 세트·릴리즈)은 하지 않고 미검증으로 둔다.**
- **2026-11-13 00:01(사용자 원문):** "이번엔 r4 작업해. 작업이 완전히 끝날때까지 말 하지 말고. R4를 끝내고 보고해" → 혼자 할 수 있는 R4 줄기를 이어감. **ASSUMPTION(Claude, 사용자 승인 아님):** 식 언어에 `delay(값, 초)` 추가(EXPR-MEMORY-01 — 창작 행위가 느는 결정이라 원래는 확인 대상; 위임 아래 진행하고 한 장 16번으로 확인 요청). CSP·패키지·구조 브랜치·디자인·main 병합은 여전히 열지 않음.
- **2026-11-12 22:19 위임(사용자 원문):** "내 개발철학에 맞게 내 의도에 맞게 알아서 해줘" — 직전 물음(ADR-02 ①을 시작해도 되는가)과 "사용자 요청 한 장"에 대한 답. **Claude의 해석(승인 범위를 넓히지 않게 좁게 읽음):** ① 권장안 중 되돌리기 쉽고 권한·비용·원본·창작 행위 축소가 없는 것은 권장안대로 진행하고 이유를 적는다 — ADR-02 ①(EXPR-CLOSURE-01, 권한 변화 0) 시작 · GAP-008은 "다음 경계로 미루고 알림" · MOCK 예제는 남기고 기본만 실제 예제로(행위 축소 없음) · macOS는 지금 안 만듦 · STATE-FEEDBACK은 원인 재현만. 이들은 **ASSUMPTION(위임에 따른 Claude 선택 — USER_APPROVED로 올리지 않음, 말 한마디로 되돌림)**. ② 연속 창작 헌장 3절의 "명시적 확인이 필요한 경계"는 그대로 **PENDING-USER**: CSP 넓히기(ADR-02 ②) · 새 패키지/서명(③) · 구조 브랜치 통합 · 디자인 방향 · main 병합 · 사용자 세트/마이크/스피커를 사용자 없이 쓰는 것.
- **2026-11-12 17:44 ADR-02(사용자):** "실행 방식들을 비교·검증하고 권장안을 제시해줘. 아직 범용 코드 실행 권한은 임의로 열지 마." → 비교·측정 보고 `pk-reports/ADR-02-comparison-R3.md`, 결정 요청 R3-Q2. 실행 권한·보안 설정은 그대로.
- **2026-11-12 17:44 R3 일반화 유지(사용자):** "AI 조정·외부 연결을 임의 노드로 확장한 기존 변경은 유지해." → AI-GROUP-ANY·EXT-LINK-ANY 승인.

## 2026-11-09 — CW-ITERATIVE-WHOLE-01: 시연 가능한 전체 제품부터, 기능군을 함께 반복 고도화 (USER_APPROVED)
- **사용자 원문(요지):** PK·마스터 플랜·기타 정리 자료를 근거로 우선 시연 가능한 형태를 만들고, 그 단계에 도달하면 여러 기능의 완성도를 균형 있게 반복해서 높인다. 기능을 작게 쪼개 하나씩 끝내는 방식이 아니라 전체 프로그램을 고루 발전시킨다. 이어서 현재 업데이트된 GitHub를 다시 읽고 이 방침의 계획을 만들라고 요청.
- **실행 정본:** [ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md](ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md). 순차 PK 100% 완료 방식을 중지하고 R0~R4 순환, A~H 전체 기능군의 실제 작동하는 좁은 사용자 경로, DEMO-00~04 병렬 통합을 우선. 이전 21 PK·16 PD·101 CW 요구와 사용자 원문, 깊은 창작 자유 및 최종 수용은 그대로 유지. 기능군별 동일한 진도율 강제가 아니라 가장 막히는 실제 창작 경로 우선. 시연은 가짜 출력 금지. 테스트·원본·라이선스·안전/비용/실행 승인 게이트 유지.
- **기존 결정과 양립:** PK-13 ADR-02 새 임의 코드 실행은 승인 대기이며 기존 Expression v1을 우선 활용. PK-19는 이미 부분 착수했고 UI를 마지막 순서로 미루지 않음. SCRIPT-CONSOLE-01과 FIX-OR-FEATURE-01, 파일 소유권·PR 통합 규칙은 보존.


- **UNDO-TD-HAND-Q (USER_STATED 2026-11-06 20:21, real-app 1.6 확인 중):** 사용자 원문: "어디에서 바꾼 값은 내 프로그램에서 언도를 해도 안 돌아가는데, 나는 프로그램에서 언도를 하면은 터디에서 한 값까지 돌아가면 좋겠는데, 그 전으로. 일단 기억만 해도." → "이거 수정하지 말자. 그냥 안 나오는 게 맞는 걸로 하고, 나중에 내 프로그램에서 언도를 하면은 터치 디자이너에서 조작한 것도 언도가 되게 하자."
  - 지금 동작은 **그대로**: TD에서 사람이 손으로 바꾼 값이 있으면 앱 실행 취소는 덮지 않음(Q-01). 안내가 눈에 안 띄는 점은 사용자가 "그대로 두자"고 함(고치지 않음).
  - **나중에 할 일(설계 전, 승인된 세부 없음):** 앱 실행 취소가 TD에서 손으로 한 조작까지 되돌림. 필요한 것: TD에서 사람이 바꾼 값을 앱이 기억(TD→앱 값 바꿈 기록, 시각·출처 구별), 어떤 순서로 되돌릴지, 덮기 전 확인 여부. Q-01(원래 작업 보호)와 부딪힐 수 있으므로 설계 때 차이·근거·권장안을 따로 묻는다.

- **PHILOSOPHY-OPS-01** (USER_STATED 2026-11-05 22:45): 사용자 개발 철학을 모든 개발 작업의 기본 판단 기준으로 — 시작 때 확인, 설계·구현·검증마다 정합성 평가, 속도·토큰 절감을 이유로 창작 가능성·설계 깊이·직접 편집 자유·급진 실험·의도 중심 작업을 줄이지 않음, 같은 세션은 바뀐 것만 다시 읽기(중요 설계·철학 충돌 땐 원문 다시), 모든 에이전트 공통. 운영 규칙 본문: `AGENTS.md`.
- **PHILOSOPHY-OPS-01 보강** (USER_STATED 2026-11-06 07:21): 새 세션 시작 때 요약이 아닌 철학·결정 **전문**을 한 번 읽는다 — 사용자 원문: "기록한거 요약한거는 내 의도가 전달이 안될 가능성이 있잖아 그러니까 작업 시작할땐 요약되지 않은 전문을 한번 읽게 하는거 어때" · "그 원래 깃허브에 있는 철학 정리된거 있잖아"(Draft PR #49·#51 등의 철학 문서). 목록: `AGENTS.md`.
- **READ-STAGE-01 메인 규칙** (USER_STATED 2026-11-06 08:50): "작업 들어가기 전에 일단 전문을 한번 읽고 그 다음에 요약본을 보면서 작업해줘 작업의 단계마다 그 작업에 대한 내용 전문을 한번씩 읽자" · "그리고 이건 메인 규칙으로 md에 저장해". 본문: `AGENTS.md` PHILOSOPHY-OPS-01 1절(모든 에이전트 공통).
- **TD-EXPR-Q = 값으로 넣고 알리기** (USER_APPROVED 2026-11-06, 이 세션 선택 응답 — 권장안): 앱에서 TD로 가는 식(꽂는 조각·여기서부터 다시의 기록)은 안전 목록(계산·OP/채널/매개변수 읽기·시간·순수 함수, TD 쪽 ast 검사)에 있는 모양만 실행. 목록 밖 식은 실행하지 않고 그때 값으로 넣고, 몇 개·어느 것인지 알림(원래 식은 라이브러리 조각에 그대로). 여기서부터 다시는 원래 OP의 지금 식과 같으면 그 사람의 식이므로 그대로.
- **RANDOM-BROKEN-Q = 가끔 남기기** (USER_APPROVED 2026-11-06, 이 세션 선택 응답 — 권장안): '구조부터 랜덤'이 Delay 없는 고리(그대로는 안 도는 연결)가 있는 후보도 가끔 그대로 남긴다. 그 연결만 계산하지 않고 구조 화면에 이유와 'Delay 넣어 풀기'. 지금까지의 "랜덤은 늘 다 도는 구조"(B4 때 Claude 구현 선택)를 바꿈.
- **LICENSE-BLENDER-Q = 스크립트만 GPL** (USER_APPROVED 2026-11-05 17:5x): `integrations/blender_bridge.py`만 GPL-3.0-or-later(파일 머리에 SPDX 표시), 앱 본체는 네트워크로만 이야기하는 별도 프로그램. 배포 때 GPL 전문을 그 스크립트와 함께 넣는다. (Claude는 변호사가 아님 — 법률 검토 대신이 아님)

- **2026-11-05 16:3x 사용자 승인 3건 (USER_APPROVED, 이 세션 선택 응답)**: ① **CI-AUTO-Q = PR·main으로 가는 것에만 자동 검사**(브랜치 push마다는 아님, 새 비용 범위). ② **UCR-FORMAT-Q = 진행** — 저장 형식 v3에서 외부 잇기를 노드 구조 안으로(옛 파일은 계속 열리고 원본은 덮지 않음). LINKS-DOC(ASSUMPTION)를 대체할 예정. ③ **EXT-ADOPT-Q = 값만 허락** — TD·Blender 복사본에서 고른 고정 값을 원래 OP·물체로(바꾸기 전 값 기록 + 앱 실행 취소 + 적용 확인), OP·물체 더하기·빼기는 계속 금지(TD-WRITE 안전장치의 예외는 이 범위만).

- **(2026-11-05 대체됨 — UCR-FORMAT-Q 승인으로 v3에서 잇기가 그래프 노드·연결이 됨, `UCR_DESIGN_01.md` 7절)** ~~ASSUMPTION LINKS-DOC~~ (Claude, 2026-11-04): 외부 잇기·합성은 별도 노드가 아니라 작품의 `links` 칸(전용 Op 5개)으로 둔다 — 실행 취소·저장·충돌 검사를 지금 바로 얻기 위한 임시 선택. Mapping 노드/펼침 화면(MAP-01/02)이 설계되면 그쪽으로 옮길 수 있다(파일 형식은 `links` 선택 칸이라 옛 파일과 호환).
- **COMBINE-01 (USER_STATED 2026-11-04 14:03)**: 사용자가 원하는 "결합"은 두 화면을 겹쳐 띄우는 것이 아니라 **TD·Blender 등 외부 프로그램이 실제로 이어져 만든 하나의 결합된 작업물**을 보여 주는 것. 오늘 만든 "겹치기"(우리 화면에서 두 그림을 섞어 보이기)는 이 목표가 아님 — 미리보기 보조로만 남기고 목표 달성으로 표시하지 않는다. 다음 구현 방향(Claude 권장, 사용자 확인 대기): 앱이 두 프로그램을 잇는 중계자 — ① Blender 화면 → 앱 → TD 우리 전용 공간의 "Blender 화면" 단계(TD에서 효과·합성, 최종 결과 = 결합물, 구조 화면·A안 그대로 사용) ② TD 값 → 앱 → Blender(반대 방향 제어). TD-WRITE 안전장치(우리 공간 안에만, 원래 OP 불변) 유지.
- **E4-RESULT-Q = 2안 "몰입"** (사용자 2026-11-04): 결과 화면은 그림이 창 전체(제목·탭은 그림 위에 겹침), 2초 가만히 있으면 위 띠·아래 도구·단계 띠·상태 글자·매뉴얼 띠가 흐려짐(오른쪽 아이콘 띠는 남음), 마우스·클릭·휠·키·초점 이동이면 바로 보임. 입력 중·도구 위에 마우스·라이브러리/메뉴/선택/미리보기/시작 카드/오류가 있으면 계속 보임. "도구 계속 보이기"로 끌 수 있음(이 컴퓨터에 기억). 매뉴얼 띠는 다른 도구를 가리지 않게 겹치지 않고 아래 자리 유지(ASSUMPTION). 움직임 줄이기 설정이면 전환 효과 없음.
- **E4-LAYOUT-Q = 2안 "구조 넓게"** (사용자 2026-11-04 08:50): 노드 도구와 원본/실험을 한 줄로, 아래 패널 기본 높이 14%(옛 기본 66:34였으면 새 기본으로, 사람이 바꾼 높이는 유지), 매뉴얼 처음엔 접힘(열고 닫은 것 기억). 패널 배치·끌기·초기화는 그대로.
## 2026-11-09 18:2x — 앱 안 스크립트 콘솔 (USER_APPROVED, 채팅 원문) · 원문: DECISION_REQUESTS 같은 이름 절
- **SCRIPT-CONSOLE-01:** 사용자 제안 원문 18:21 "그냥 아예 앱 안에다가 스크립트 콘솔을 넣는거 어때. 블렌더 터디 맥스랑 연결되는." → Claude 권장(1단계 읽기 전용 다리 기록 창 · 2단계 사람이 친 스크립트 실행, 실행 전 "되돌리기 안 됨" 표시, 시험 사본 먼저) → 사용자 18:22 "진행해 근데 콘솔을 인간이 명령하거나 허락하면 ai도 사용 가능하게 해야지."
  - 1단계: 프로그램별(Blender·TD·Max·Live) 다리 기록·오류·상태를 앱 안에서 읽기.
  - **넓힘 18:24(사용자 원문 "넓히고싶어 자유롭게 사용하게" — Claude가 "허락은 그 스크립트 한 번"으로 해석했다고 알린 뒤):** AI는 콘솔을 **스크립트마다 허락받지 않고 자유롭게** 쓴다. 구현(ASSUMPTION — 자유를 줄이지 않는 최소 장치): 사람이 켜는 "AI 콘솔 자유 사용" 스위치(켜 있는 동안 AI가 바로 실행) · 모든 실행이 실시간 기록에 보임 · 언제든 "멈추기" · 스위치를 끄면 다시 스크립트마다 허락. 실행 전 "되돌리기 안 됨" 표시는 사람 실행·허락 화면에만(자유 사용 중 AI 실행은 기록에 표시).
  - 2단계: 앱 콘솔에서 Blender·TD(Python)·Max(JS)에 스크립트 실행. 사람이 친 것은 바로 실행 가능. **AI도 쓸 수 있음 — 사람이 그렇게 하라고 명령했거나, 그 스크립트를 보고 허락했을 때만**(AI가 스스로 실행하지 않음 · 허락은 그 스크립트 한 번 — Claude 해석, 넓히려면 다시 묻기). 실행 전 "되돌리기 안 됨"(앱이 무엇이 바뀌는지 다 알 수 없음) 분명히 · 시험 사본에서 먼저 · 실행 기록(누가·무엇을·어디에·결과)을 남김.

## 2026-11-09 14:3x — 결정 7건 (USER_APPROVED, 선택 응답 — 사용자 "결정 필요한거 나한테 지금 물어봐" 뒤 Claude 질문 2번에 모두 권장안 선택) · 원문: DECISION_REQUESTS 같은 이름 절
- **STATE-SWITCH-01 = 떠날 때 상태(권장안):** 버전(분기)에서 원래 작품으로 돌아오면 원래는 **떠나던 순간 상태**에서 이어 움직인다. 버전에서 돈 상태는 사람이 노드마다 고른 것만 가져온다("상태 가져가기", 되돌리기 있음). (requests/PK-11-state.md의 diff)
- **ROUTE-UNDO-VALUE-01 = 켜기 전 값으로(권장안):** 잇기(예: TD→Blender)를 실행 취소·지우면 받는 자리를 잇기를 켜기 전 값으로 한 번 되돌린다 — CAS(잇기가 마지막에 넣은 값 그대로일 때만, 사람이 그 뒤 바꾼 값은 덮지 않음), 그 프로그램이 적용했다고 답해야 되돌린 것으로 셈. 다시 실행하면 다시 잇기. "끄기"만 하면 값은 그대로.
- **TIMELINE-EDIT-01 = 새 분기로(권장안):** 시간 막대에서 고른 순간·구간을 편집 = 그 순간 값으로 새 분기를 만들어 거기서 바꿈. 기록·원래 작품은 그대로.
- **LIVE-SOAK-01 = 진행·멈추면 강제 종료(권장안):** 3A-PK03 H1~H6을 빈 시험 세트에서 시험용 부하 장치(`desktop/live-soak.cjs`, CW_LIVE_SOAK 있을 때만)로 진행. Live가 멈추면 그 순간 기록을 남기고 Live를 강제 종료 → 새 빈 세트로 다음 단계. 평소 실행본·`LIVE_WRITE_SAFE=false`는 그대로(켜기는 통과 뒤 따로 묻기).
- **PK18-REAL-01 = 시험 사본에서 진행(권장안):** PK-18 실기기 T1~T6(답 없음·사람과 동시 변경·중복 클릭·도중 강제 종료 등)을 새 TD 프로젝트·공장 Blender 장면·빈 Live 세트 같은 시험 사본에서만, 손으로 하는 쓰기로. 자동 쓰기는 켜지 않음 — 통과하면 켜기 결정을 따로 묻기.
- **W5-ACL-01 = 사본 폴더만, 끝나면 복구(권장안):** 실행 권한 거부 시험은 우리가 만든 시험 실행본 사본 폴더 하나의 권한만 잠깐 막고, 끝나면 되돌린 뒤 권한을 다시 확인해 기록. 시스템·다른 폴더는 건드리지 않음.
- **CODE-NODE-Q(ADR-02) = 비교 보고 뒤 결정(권장안):** 지금은 안전한 식 언어 확장·검사기까지만(PK-13). 실행기 후보 비교·측정이 나오면 권장안 하나로 다시 묻는다. 새 코드 실행은 켜지 않음.

## 2026-11-09 13:59 — 권장안 일괄 채택 (USER_APPROVED, 채팅 원문 "권장하는대로 하자") — 바로 앞 14:00 보고·13:25 질문의 권장안 전부(Claude 해석: 마지막 목록 전체)
- **LIVE-RECOVER-01 = No:** Live의 "Untitled" 복구 창은 No(복구 자료 버림) → 새 빈 세트에서만 시험.
- **MCP-TEST-ADDON-01 = 예:** Blender MCP 짓기 성공 경로 확인을 위해 시험 창(공장 장면)에서만 MCP 애드온을 켬 · 환경설정은 저장하지 않음.
- **STATE-DEFAULT-01 = 뜯은 그 순간 상태에서 시작(BIND-01 문장):** 조각을 붙일 때 기본 출발 상태 = 담은 상태(`PORT_STATE_DEFAULT = 'captured'`). 뜯을 때 사람이 노드마다 고른 것은 그대로 따름.
- **PK16-Q1 = 지금은 사람이 연다:** 앱이 Blender·TD에서 분석 사본을 직접 열지 않음(사람이 작업 중인 장면이 닫히지 않게). **PK16-Q2 = 원본과 같은 폴더:** 사본은 원본 옆에(상대 경로 링크·그림이 그대로 찾아짐 — 원본 폴더에 새 파일이 생김, 원본은 덮지 않음). **PK16-Q3 = PK-18 실기기 T1~T6 뒤**에 사본 실험 켜기.

## 2026-11-09 10:54 — PK 병렬 결정 4건 (USER_APPROVED, 채팅 원문) · 원문: DECISION_REQUESTS 같은 이름 절
- **MESH-RESTORE-01 = 자동으로 되돌리지 않음(권장안):** 그물(MESH)이 멈춰도 Live·Max 등 외부 값은 그대로 둔다. 사람이 그대로 두거나 직접 "원래대로"를 누른다. 되돌릴 때는 CAS — 우리가 넣은 값 그대로인 곳만, 사람이 나중에 바꾼 값은 덮지 않음. (`mesh-runner.ts` MESH_AUTO_RESTORE=false 유지)
- **AUTOMATION-WRITE-01 = 자동화 걸린 파라미터에 그물 쓰기 기본 차단(권장안):** 차단 이유를 분명히 보인다. 사람이 특정 파라미터의 제어권을 명시적으로 넘기는 길은 **넓힐 자리만 남기고 지금 켜지 않는다**(승인 없이 켜지 않음).
- **FUSE-01 = 개발 중 Electron 퓨즈는 지금대로(권장안):** PK-20에서 시험용·배포용 묶음을 나누고 보안 강화(퓨즈 끔)를 검토 — 보안과 "시험한 것 = 나가는 것" 둘 다 해치지 않는 방법으로.
- **REAL-APP-INSTALL-01 = 제한적 승인:** 실제 PC에서 Windows 실행본과 Blender·TD·Max·Live 연동 검증. 기존 실행본·설정·시작 파일·작품은 백업, 덮지 않음 · 새 실행본은 별도 폴더 · 시험용 사본·빈 Set에서만 · 유료 설치·결제·불필요한 시스템 변경 없음 · 프로그램을 바꾸는 동작은 기존 승인 안전 범위 안에서만 · 끝나면 변경 내역과 복원 방법 보고.
- 같이 받은 검증 지시: 최신 통합 SHA로 Windows 실행·묶기·실패 주입 다시 · PK-02 Blender 그림 복구, PK-03 Live·Max 안정성, PK-06·07 외부 결과 고르기를 실제 프로그램에서 · PK-08 소리 고르기는 실제 오디오 출력과 신호 분석으로(사람이 들어 판단할 부분은 따로 남김) · 통과/미검증을 구분.

## 2026-11-09 07:28 — 아침 결정 3건 (USER_APPROVED, 선택 응답) · "오늘 하루종일 일해서 남은거 다 끝내고 테스트까지 해"
- **SCENE-01 = 기존 버전을 장면으로(권장안):** 버전(분기)이 곧 장면. 새로 붙이는 것은 전환 방식(즉시·N초 서서히·다음 박·노브로 섞기)과 작품마다 켜고 끄는 템포. (DECISION_REQUESTS SCENE-Q)
- **HOUDINI-01 = 조사로 끝(권장안):** PD-13은 `PD13_EXT_ROLE_01_RESEARCH.md`로 마감, 설치·A/B는 필요해질 때.
- **KNOB-01 = 막대 B가 기본(권장안):** Inspector 숫자 조절기 기본 = 막대, 링은 설정·명령 검색에서 고름.

## 2026-11-08 23:3x — 밤샘 마스터 플랜 진행 승인 (USER_APPROVED, 이 세션 선택 응답)
- 사용자 원문(23:35): "PD 10일(=PD-11) 전체 완료하고 난 자러 갈 거니까 … PD 12, PD 13, PD 14 계속 해가지고 마스터 플랜이 있는 거 전부 완료해놔. 나한테 승인이 필요한 거는 냅두고 미리 이런 승인이 필요할 것 같다고 생각이 되는 거는 나한테 미리 요청을 해 … 컴퓨터 유즈도 적극적으로 이용해가지고 테스트".
- **NIGHT-EXT-01 = 동의 창까지 허락:** 자는 동안 Claude가 PC의 TD·Blender·Max·Ableton을 켜고 조작·종료, TD "Allow full control" 동의 창도 Claude가 누름(이 밤 작업 범위). 지우기·보내기·계정·설정 같은 큰 영향 동작은 여전히 안 함.
- **NIGHT-INSTALL-01 = 무료만 설치, 유료는 조사 문서만:** PD-13 비교용 Houdini(무료판)·Unreal(무료) 설치 가능, Resolume 등 유료(체험판 포함)는 조사 문서만.
- **NIGHT-SENSOR-01 = 실제 장치 쓰지 마:** 마이크·카메라를 쓰지 않음. 센서 시험은 기록 파일·가짜 센서로만.
- **NIGHT-DEPLOY-01 = 제자리 업데이트 + 새 ZIP:** 쓰는 실행본을 백업 뒤 계속 갱신하고, 남에게 줄 수 있는 새 ZIP도 따로 만듦.
- **NIGHT-FILES-01 (23:38 원문):** "내 파일 관리자에 접근해야 될 수도 있으니까 파일 관리자도 허용해 줄게. 그러니까 터미널 사용하는 것도 허용해 주고." → 이 밤 작업에서 Windows 파일 관리자(탐색기)·터미널(PowerShell/cmd) 사용 허락. 지우기는 여전히 안 함(옮기기·백업으로).
- 그대로인 제한: main 병합·API 종량제·유료 결제·사용자 파일 바깥 전송은 승인 없이 안 함.

## 2026-11-08 — AI 모델 투입 기준 (USER_STATED · 사용자 원문 근거, 일부 NOT IMPLEMENTED)
- **AI-STRUCT-CORE (USER_STATED 2026-11-08):** 사용자 원문 "구조랑 구조에 대한 결과물까지를 통째로 뜯을 수 있어야 돼. 그게 불가능하면 기본적으로 안 돼 … 추가적으로 에이스 스텝 같은 것도 사용하는 거지." → **기본 기능** = 구조(노드·식·연결)와 그 결과를 함께 뜯을 수 있는 AI: Claude(구조 제안), TD/Blender/Max/Live MCP, Laya(라우팅), MAP-Elites, DDSP, Wekinator식, CLAP(검색). **추가 기능("구조 없는 재료")** = ACE-Step, RAVE, AudioSep, SAM 3, VGGT — 결과만 있는 재료로 표시하고 구조 뜯기에 성공했다고 하지 않는다.
- **AI-OVERLAP-OUT (USER_STATED):** 용도가 겹치는 Magenta RealTime·Qwen3-Coder는 넣지 않는다.
- **AI-NETWORK-FREE (USER_STATED):** 무거운 모델은 네트워크로 써도 됨, 무료 먼저("AI 수입하는 거에 대해서는 그렇게 하고"). 유지되는 제한: API 종량제 금지·Tripo 막음·사용자 파일을 바깥 서버로 보내기 전엔 묻기.
- **PD-11 시작 (USER_STATED 2026-11-08 21:52~21:54, 원문):** "디자인이랑 UIX 외관 전체를 교체를 하자. GitHub에 있는 걸 기반으로 하고, 노드나 포트, 메뉴 이런 것들은 다 이미 있는 오픈 소스로 나와 있는 UI를 사용해. UX도 … 애니메이션 효과라던가 그런 거 다 있는 거 사용하고, 있는 걸 그대로 가져오는 게 아니라 가져와서 변형시키고 우리 방식대로 맞춤으로 만들어서 적용 … 에이블톤·어도비·블렌더·터디 등등에서 많이 훔쳐와서 사용해." · "사용성을 유저 친화적으로 … 마치 애플 기기에서 만든 것처럼 이렇게 하면 되지 않을까 싶은 걸 하면 진짜로 그게 되는 … 애플 UIX도 많이 베껴봐." · 진행 방식 답 "네가 말한 대로 하자"(실제 앱에 한 방향을 입혀 전후 화면, 해결 방식이 다른 부품만 2안).
  - **UI-OSS-01:** 오픈소스 UI·UX·애니메이션 라이브러리 도입 허락(설치 포함, 비용 없음 — 라이선스는 MIT/Apache/ISC/OFL만, `BORROWING_LEDGER.md`·배포 고지에 기록). 그대로 쓰지 않고 우리 토큰·동작에 맞게 바꿔 씀. 배치·작동(VISUAL_REDESIGN_MASTER_RECORD §4)은 그대로.
  - **APPLE-UX-01:** "이렇게 하면 되겠지" 싶은 동작이 실제로 되게(예측 가능한 직접 조작·끌어 놓기·Spotlight식 검색·대상 옆 팝오버·스프링 움직임·관대한 되돌리기·점진적 펼침·큰 누를 자리). Apple HIG를 적극 차용.
  - **CRISP-01 (USER_STATED 2026-11-08 23:02~23:04, 원문):** "깔끔하긴 한데 좀 딱딱한 것 같아. 딱딱한 거 좋긴 하거든? 근데 딱딱하면서도 좀 예쁘게" · "버튼이나 칸이나 이런 걸 좀 더 작게 해주고, 그 테두리도 둥글게 하지 말고 그냥 각지게 하자. 웬만하면 각지게" · "AI 티가 난다고". → 모서리 0(원이어야 뜻이 있는 단자·점·노브만 둥글게), 조작기 24px(WCAG 2.2 최소), 흐린 유리·알약 배지·크게 번지는 그림자·✦ 장식 걷어냄. 예쁨은 장비식 디테일(1px 선·매체 색 띠·고정폭 번호 이름표)로. `DESIGN_SYSTEM_V2_PD11.md` §3 모서리 수치(6/8/12px)·§6 누를 자리(28/32px)를 **대체**. 구현: `app/src/app/theme-crisp.css`.
- **RUE-01 (USER_STATED 2026-11-26 19:45):** "기본적으로 네가 제안한 B′ 아키텍처를 채택하는 방향으로 진행하자." Pd를 앱 내부 핵심 오디오 엔진 중 하나로 승격한다. 편집 단위는 객체, 실행 단위는 Pd 섬이고, 기존 작품 그래프를 확장한다. AudioContext 통합·공통 표본 시계로 간다. 전문·ID 목록·단계: `PD_UNIFIED_ENGINE_PLAN_20261126.md`.
  - **DIRECTION-01 개정(같은 결정):** "기존 DIRECTION-01의 방향은 이에 맞게 수정한다. 단, 외부 엔진 연결 및 오케스트레이션의 중요성은 유지한다." → 앱은 독자적인 통합 창작 실행 환경이고 Pd는 그 핵심 오디오 엔진 중 하나다. 외부 엔진 연결·오케스트레이션은 계속 주력이다. 아래 옛 DIRECTION-01 줄은 이 개정을 따라 읽는다.
- **2026-11-08 21:13~21:16 사용자 결정 묶음 (전수 검증 `GITHUB_FULL_AUDIT_20261108.md` 뒤, USER_STATED — 원문 인용):**
  - **DIRECTION-01(프로그램의 주력):** "앱 자체 엔진이 주력이라기보다는 여러 가지 워크스테이션을 연결하고 기능을 끌어와서 사용을 하는데, 거기다가 AI를 활용해가지고 새로운 창작의 프로세스, 결과물을 먼저 가지고 와서 그 결과물을 중심으로 해서 포착하고 분해하고 결합하고 재생산하고, 이 프로세스를 거치는 거를 우리 프로그램의 주력으로 삼는 거야." → 마스터 플랜·DL-065·인터뷰 12라운드의 "자체 엔진 주력/외부 중계로 대체 금지"를 이것으로 바꿈.
  - **LEGACY-DOCS-01:** 최신 지시와 반대인 옛 정본 줄(마스터 플랜 Result 정의·GAP-012/013, DL-065 등)은 "옛날 문서 이거는 안 보는 걸로" — 판단 근거로 쓰지 않는다(삭제하지 않고 보존, 이 결정이 우선).
  - **LAYA-01:** "라야 같은 LLM이 아닌 AI를 쓰기로 한 거는 라야를 쓰는 걸로 하고 승인해줄게" → DL-073 채택, DECISIONS의 "Laya 미승인" 줄은 이것으로 대체(설치·비용이 생기면 그때 따로 묻기 — 기존 비용 규칙 유지).
  - **BLENDER-CODE-01:** "블렌더 코드는 그대로 쓰고"(bpy·Blender MCP 그대로, 인터뷰 12라운드 "우리 코드로 다시"를 대체). 배포할 때 라이선스 고지(GPL·제3자 고지)는 "나중에 배포하는 과정에서" — 마스터 플랜 배포 검증(THIRD_PARTY_NOTICES)에 이미 있음.
  - **NO-PAID-API-01:** "API는 절대 사용 안 하게 바꾸자. 나중에 내가 딱히 설정하지 않으면 API는 안 쓰게" → 앱이 구독 CLI를 부를 때 종량제 인증 환경 변수를 지움, 사용자가 직접 `CW_ALLOW_PAID_API=1`을 설정했을 때만 예외. **Opus 설정은 "내가 알아서 설정할게, 그때그때"** — 에이전트가 바꾸지 않음.
  - **MAP-02 재확인:** "관찰한 범위에서 대상 범위로" → 새 잇기 기본 = TD 채널을 지켜본 실제 범위 → Blender가 선언한 조절 범위(선언 없으면 지금 값부터, 화면에 밝힘).
  - **DEDUP 재확인:** "같은 계산 두 번 하지 않기. 이거는 적용해야 돼."
  - **TEAR-SEPARATE-01(뜯은 조각):** "같이 가져오는 게 아니라 그 움직임이랑 그 물체랑 따로따로 가져올 수 있게 … 통째로 뜯을 수도 있는 거고, 기본적으로는 움직임 따로, 물체 따로, 빛 따로 이런 식으로 따로따로 다 가져올 수 있게" → BIND-01 "상태 기본 스냅샷"을 대체: 기본 = 요소별(움직임·물체·빛…)로 나눠 고르기, 통째로도 가능.
  - **KEEP-STARRED-01("막 해 봐" 보관):** "다 저장하면 안 되고 내가 원하는 것만 저장시켜야 돼" → 별표 한 것만 남고 나머지 후보는 끌 때 사라짐.
  - **VIEW-POS-01:** 보기마다 마지막 화면 위치·확대를 따로 기억(Issue #45) — "바꿔야지".
  - **MCP-UNDO-01 / MCP-COPY-01:** 권장안대로 — 앱의 실행 취소 한 번으로 방금 MCP로 지은 것을 통째로 되돌림 · 사용자 작품 파일이면 복사본에 짓고 결과만 열고, 앱이 새로 만든 시험 장면이면 바로 지음.
  - **SHADOW-LATE-01:** 권장안대로 — 정해진 순간을 놓친 구조 변경은 버리지 않고 다음 순간으로 미룸(기본 "미루기").
  - **나중에(마스터 플랜에 넣기):** 결과 화면에서 고르고 뜯기(외부 프로그램 작품 — "굉장히 중요", 킵) · AI 쪽 계획(킵) · 외부 실물 프로젝트 분석(EPL-01, "나중에") · 곡선·모듈레이션 정밀 편집 · 공연·설치용 기능 · 배포 때 라이선스 고지.
- **RESULT-TIMELINE-01 (USER_STATED 2026-11-08 20:5x, 질문 답 원문 "평소엔 숨김, 필요할 때 나타남"):** 결과 창 타임라인(BACKGROUND-BUILD-01 "결과 창에 타임라인")은 평소에는 보이지 않고 사람이 불러낼 때만 나타난다(예: 결과 아래쪽으로 마우스 · 단축키, 안 쓰면 사라짐). 옛 승인 설계 RES-01 "상시 타임라인·플레이어 chrome 없음"과 둘 다 지킴. 기본 결과 화면에는 플레이어 단추·막대가 안 보임.
- **BACKGROUND-BUILD-01 (USER_STATED 2026-11-08 19:16, TREE-01을 시험으로 돌림):** 사용자 원문 요지: "지금 만든 거는 테스트용 … 버리고 · 컴퓨터 유즈가 아니라 이 프로그램을 사용하고 MCP 사용해서 뒤에서 만든 다음 내 화면에는 결과물만 띄워주고, 그 결과물을 기반으로 수정·편집·뜯어내기·분해·분리·조립 … 이렇게 할 거면 이 프로그램 만들 이유가 거의 없어져 · 너무 오래 걸려 → 완성 프로젝트를 보내 분석(EPL-01)해서 업그레이드 · CPU 부하 생각해 보자 · 결과 창에는 TD·Blender·겹치기 나누지 말고 하나의 완성된 결과물만 · TD로 보면 화질이 개구려짐 · 프레임 드랍 · Max 소리가 하나도 안 남 · 타임라인 선택이 안 됨 → 결과 창에 타임라인".
  - 확정: 짓기·고치기는 앱이 뒤에서(MCP·연결) — computer use로 짓지 않음 · 결과 화면 = 하나의 완성 결과(프로그램별 보기 전환 없음) · 결과 화면에 작품 시간 타임라인(고르기·되감기) · 화질·프레임·Max 소리는 고칠 결함.
  - 미정(사용자 확인 중): MCP 설치 범위(Blender 평소 설정에 MCP 추가 등) · 결과를 실시간으로 그릴지/뒤에서 미리 그려 둘지(CPU·화질) · Live 강제 종료(소리 장치 점유 의심).
- **[폐기 2026-11-21 — NO-SOLARPUNK-01로 제품·데이터에서 지움] TREE-01 (USER_STATED 2026-11-08 17:44·17:54):** 세계수 — Blender가 3D(씨앗→새싹→나무), TD가 움직임·이펙트, Max가 그 움직임으로 소리. ASSUMPTION(Claude): 움직임의 원천은 TD(성장 주기·바람) · 주 담당: 그림 = TD(Blender 그림을 받아 합성), 소리 = Max · 소리 크기가 TD 빛으로 돌아옴 · 각 프로그램 원본은 시험 장면/프로젝트에만 씀.
- **CW-EXT-ROLE-DEDUP · EPL-01 (USER_APPROVED 2026-11-08, 원문은 PR #61 갈래 `docs/master-execution-plan-20261106`의 `EXTERNAL_TOOL_ROLE_DEDUP_20261108.md`·`EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md`):** 기본 4개(Blender·TD·Max·Live) 유지, Houdini·Unreal·Resolume은 고유 가치가 증명될 때만, 나머지는 기본 연결 목록에서 뺌. 4개도 모든 작품의 필수 경로가 아님 · 작품마다 주 담당 실행기 하나 · 같은 계산 두 번·불필요한 왕복 금지 · 외부 앱 쓰기는 한 작성자·다시 읽기·되돌리기 한계 확인. EPL-01: 가져온 실제 프로젝트의 구조·실행·개입 실험으로 원리를 찾고 증거 등급(SOURCE_VERIFIED…HYPOTHESIS)을 구분해 쌓음. 계획·방향 승인이지 설치·구현 승인 아님.
  - MESH-01/FOUR-01 대조(Claude 2026-11-08 17:50): 그물은 시작 카드의 한 선택지(강제 아님)·없는 프로그램은 빼고 이유 → 맞음. 고칠 것: ① 그물을 멈춰도 TD·Max·Blender 값을 원래대로 안 돌림 ② FOUR-01은 Max가 계산하는 scale→mtof를 앱도 따로 계산(같은 계산 두 번) ③ 판의 값에 증거 등급 표시 없음 ④ 주 담당(그림=TD) 기록 없음.
- **MESH-01 (USER_STATED 2026-11-08 16:36, FOUR-01을 바꿈):** "앱 입자라는 걸 없애고 모든 거를 맥스, 터치 디자이너, 블렌더, 에이블톤으로 만들게 하자 … 에이블톤이 TD를 움직였다가 TD가 맥스를 움직였다가 맥스가 블렌더를 … 서로서로 상호작용". → 앱 = 잇기·구조·고르기 자리(그림·소리 안 만듦). ASSUMPTION(Claude): 받기·보내기·법칙 노드(새 엔진 없이 그래프·식 재사용) · 고리는 프로그램을 지나 닫힘 · 첫 그물 길은 받은 구조에서 이을 수 있는 첫 것(사람이 바꿈) · 10번/초. Live는 받기만(LIVE-HANG, 원인 찾을 때까지 — Claude 임시 선택, 창작 가능성을 줄이므로 사용자에게 알림).
- **FOUR-01 (USER_STATED 2026-11-08 15:33):** "이 4개를 다 활용을 해가지고 하나의 작품으로 만들어서 화면에 띄우고, 그 작품에서 특정 부분을 선택하고 분리하고 결합하고 그런 거를 다 가능하게 만들어 오늘 안에." → 구현·실제 PC 확인(CURRENT_STATE). ASSUMPTION(Claude): ① 최종 그림은 TD 안에서 합침(COMBINE-01 "겹쳐 보이기가 아니라 실제로 이어진 결합물"과 같은 방향) — 앱 그림은 TD from_app으로 ② Max는 규칙 자리(브리지 패치의 rule_in → scale → mtof → freq)에서 실제 계산 + 같은 계산을 앱 식으로 옮김 ③ 어느 Live 값·Max 상자·Blender 값을 쓸지는 "받은 구조에서 이을 수 있는 첫 것"(사람이 구조에서 바꿈) ④ 앱 그림 → TD 켜기는 작품 문서가 아니라 앱 상태 ⑤ Max·Live 다리는 보내는 중인 연결을 조용한 새 연결이 밀어내지 못함.
- **PROTO-TODAY (USER_STATED 2026-11-08):** "실질적으로 결과물을 낼 수 있는 구조부터 … 오늘 안에" → 시작 카드 "Claude에게 새 작품 만들게 하기"(빈 작품에서 AI가 노드를 골라 짓고, 같은 검사·검토·실행 취소 경로) 구현·실제 앱 확인. Laya·MAP-Elites·DDSP 투입은 다음.

## 2026-11-04 07:4x KST — 밤사이 승인 대기 4건 사용자 승인 (USER_APPROVED)
- **VISUAL-01-Q = A안**: MOCK을 지울 때 고르기·뜯기·꽂기·여기서부터 다시를 외부 프로그램의 **실제 구조 단위**(TD OP·Blender 물체/모디파이어)로 옮긴다. 라이브러리에 "외부 조각" 종류 추가(LIB-EXT) 포함. 설계 `VISUAL01_A_DESIGN.md`.
- **TD-WRITE = 허락(안전장치 포함)**: 앱에서 TD/Blender 작품의 값을 바꾸고 조각을 꽂을 수 있다. 안전장치: 원래 OP/물체는 건드리지 않고 우리 전용 COMP(`/cw_plugged`, `/cw_versions`)·컬렉션 안에만 새로 만든다 / 바꾸기 전 값을 기록해 앱 실행 취소로 되돌린다 / 식(expression) 매개변수는 기본 잠금.
- **AUTO-PIC = 유지**: 독립 실행 프로그램이 켜질 때 TD·Blender 화면 받기 자동 시작(루프백만).
- **MERGE = Windows 실제 확인 후** `claude/loop-b` → main.

## 2026-11-03 23:47 KST — VISUAL-01 결과 화면의 정체 (USER_APPROVED · 진행 중)
- 사용자 원문 요지: "MOCK 비주얼은 내가 애초에 원한 게 아니다. 결국 TouchDesigner·Blender 같은 외부 프로그램을 결합해 만든 최종 결과물을 화면에 띄우는 게 목표다. 결국 없애야 한다."
- 순서(사용자 선택, Claude 권고안): **TD가 실제로 그린 영상을 앱 화면에 띄우는 통로를 먼저 만들고 → 그 영상으로 MOCK 비주얼을 교체**한다. 화면이 비는 기간을 만들지 않는다. 최종 상태 = MOCK 비주얼 완전 제거.
- 사용자 위임: "네 계획대로 하자 … GitHub에 써놓은 대로." 구현 방식은 Claude가 정하고 기록한다.
- 미확정(사용자 확인 필요, `DECISION_REQUESTS.md` VISUAL-01-Q): 지금 MOCK 장면 위에서 동작하는 잡기·물체 고르기·뜯기·꽂기·여기서부터 다시를 외부 프로그램 결과물 위에서 어떻게 할지(외부 프로그램의 실제 구조를 읽어 오는 D2 "외부 프로그램 불러오기"와 연결됨). 이 답 전에는 MOCK 의존 기능을 지우지 않는다.

## 2026-11-03 최신 — Claude 공동 설계 결정 (Issue #40, USER_APPROVED · NOT IMPLEMENTED)
- 정본: GitHub Issue #40, 사본 `DESIGN_CLAUDE_20261103.md`. 이 항목이 아래 옛 서술보다 우선한다.
- **작업 방식**: 사용자는 "원하는 것"만 말하고 구현 방식은 Claude·Codex가 결정·기록. 사용자에게는 쉬운 말. 사용자 확인은 창작 가능성 증감·철학 충돌·되돌리기 비싼 결정·안전·main 병합에만.
- **개발 철학 기준선**: 2026-11-02 사용자 철학 문서(Issue #40 1절 요지)를 최상위 판단 기준으로 한다.
- **확정 결정**: CUT-01(+정밀화, D⊇C 정정), TRAJ-01(+라벨 확장), TRAJ-02(+희소 강등), 계산형 Replay Contract, 경계 궤적, 앙상블 재생, 소급 Pin·gap, 기록 예산 우선순위, pull 병합, FRAG-01, UX-SIMPLE-01, MAP-01/02, LOOP-01, TYPE-01, STATE-01, AI-MOD-01, BRANCH-01, BIND-01, CUT-02, CAP-01(**2026-11-03 사용자 정정**: 포착의 기본은 "방금 몇 초"가 아니라 화면에서 물체를 골라 그 물체의 실제 움직임 + 만드는 규칙을 함께 뜯는 것. 고르기=클릭·끌어서 영역·Shift 더하기·말로. 같이 움직이는 것은 보여 주고 사람이 고름. 시간 통째 잡기는 우클릭 보조로만), 처음 켜면 아무것도 돌지 않고 "무엇으로 시작할까요?"만(사용자 요청 2026-11-03), 지나간 순간 편집=그 순간에서 분기.
- **사용자 최신 요구로 갱신되는 옛 항목**: (1) #38 "라이브러리 개념 미도입" → 라이브러리 도입(잡은 덩어리와 조각을 같은 곳에). (2) "모든 AI 변경은 미리보기 후 승인" → 작은 변경은 바로, 큰(구조) 변경은 승인, 급진 실험 중엔 바로, 상황별 설정(Undo·기록은 항상). (3) 시작 화면 → AI 추천 또는 구조부터 랜덤 생성. (4) 외부 프로그램 → DL-065 clean-room 재구현 유지, 디컴파일 금지, 배포 예정이므로 Blender(GPL) 코드 미사용.
- 사용자 요구 인터뷰 22라운드: `USER_REQUIREMENTS_INTERVIEW.md`. 계획: `PLAN_20261103.md`. 최신 코드 대조: `GAP_UI28_20261103.md`.


## 승인/최상위 요구
- 2026-11-01 최신 지시: 독립 EXE를 중간 단계로 두고 실제 AI·Max·TouchDesigner·Blender 연결을 계속 구현한다(Issue #30). 초기 UI의 mock-only 범위는 해당 연결에 한해 갱신. 설치/과금/토큰복사/권한/상시서비스/main 병합 제한 유지. 기존 로컬 모델과 전용 시험 어댑터 사용은 첫 구현의 ASSUMPTION이며 최종 AI 모델/전체 엔진 채택 승인으로 기록하지 않는다.
- 창작 철학: 인간의 발견·선택·직접 조작, AI가 새로운 알고리즘·조작기를 만들 수 있음; 급진 실험과 의도 중심 발전 별도 흐름.
- 개발 품질 철학: '어정쩡한 타협 금지', 쉬움·정확성 양립이 검증 불가능하면 한계를 드러내고 인간의 의도/정밀함을 보존.
- 기술 방향: AI-native 독립 다매체 창작 프로그램. Max/TD/Blender 식 깊은 원본 구조 편집, 공통 작품 시스템.
- UI: Result View 기본 ↔ Structure View(Tab/동시 보기/분리), 패널 도킹·Follow/Pinned, 결과 선택→국소 생성 구조, 개별 파라미터 직접/정밀 조작.
- AI 전역 패널 + 문맥 호출, 기본 UI 스키마 + 새로운 UI 제작, UI 미리보기/원본 보존, 실험 분기/부분 채택.
- Smart Connection C+D+E, 파라미터 계층형+내부 계산 그래프(C+D), Fast/Slow Path, 공통 시간축·지연 보정, 비용·지연 인식 최적화 **방향 승인**. 구체 엔진 구현은 별도 검증.
- 포착→원본 생성 구조 추적→자유 해체/재조합. Result View와 Structure View 연동 추출 경계 D안 **사용자 승인**(근거: 2026-10-31 확정 항목 참조). Extraction Cut Inspector 상세 UI와 '의도 기반 검증형 추출' 세부 설계는 **미확정**.
- Laya는 **선호하는 로컬 AI 후보**일 뿐 실제 채택·설치는 미승인. LLM+특화 AI 적극 활용, 다만 여러 AI가 실질적 이득 없으면 단일/직접 경로 선택. RAVE 등의 생성 악기는 운영 계층과 별도 선택 모듈.
- **UI 프로토타입 즉시 착수 승인**, 실제 엔진은 아직 범위 아님. → **2026-11-05 갱신: REAL-AUDIO-01 승인** — 실제 소리 출력(Web Audio FM, 처음엔 꺼짐·음량 상한·리미터)은 지금 단계 범위. **AUDIO-MIX-Q 승인** — 결과의 소리 입력은 여러 개를 받아 `audio-sum`(각 1/√n 같은 세기 합)으로 섞는다(명시 결합 정책, 구조에 "섞기"로 보임). 그 밖의 실제 엔진(GPU 입자 등)은 따로.

## 2026-10-31 확정 (CHANGE-20261031-001, USER_APPROVED)
근거: 2026-10-31 사용자 메시지 — "아래 사항은 이미 사용자와 ChatGPT가 결정한 내용이므로 추가 승인 없이 반영해라." archive 원문은 수정하지 않으며, archive의 보류 기록(UX-BOUNDARY-01 'D안 일시 보류·미승인', DL-073, CREATIVE-01의 '프로토타입 착수 승인으로 해석 금지', 00/02의 '승인 전 코딩 금지')은 **당시의 역사적 상태**이고 이 항목이 갱신한다.
1. **추출 경계 D안 APPROVED**: Result View↔Structure View 연동, 사용자가 실제 생성 구조와 추출 경계를 직접 조절하는 방향. 단 Extraction Cut Inspector 상세 인터페이스·의도 기반 검증형 추출 세부는 **미확정**. UI-001은 결과 선택→관련 구조 강조까지, 복잡한 추출은 후속 Milestone(UI-002).
2. **UI 프로토타입 개발 착수 APPROVED** (v0 UI 범위. 실제 DSP/GPU 엔진·AI 모델 연동은 범위 밖).
3. **Laya**: 선호 로컬 AI 후보. 채택·설치 **미승인**.
4. **개발 절차 APPROVED**: Research → Compare → Design → Implement → Test → Visual Verify → Review → Integrate, Milestone → Task → 검증 항목 분해. 상세 `DEV_PROCESS.md`, 로드맵 `ROADMAP_UI.md`.

## 2026-11-01 확정 — T03 모델 의미
- MODEL-20261031-001의 기존 5개는 2026-11-01 USER_APPROVED로 전환했다. 작품/배치/작업공간 분리, 편집 가능한 v0 미지원 순환, 검증 가능한 상태/시간 경계(v0 Delay), single 입력 명시 교체, multi 입력 명시 결합 정책. 단일 호환 입력 pass-through 및 v0 control 합/event 시간순 merge의 Mock 범위 포함. 승인 원문과 상세는 DECISION_REQUESTS 및 Issue #1 댓글6554921115. T03-1 착수 승인, T03 전체 구현 완료나 새 설치/병합 승인은 아님.

## 보류/미확정
- UCR 전체 스레드/프로세스 구조 및 스택과 성능 SLA, 통합 모델별 실제 배치/벤치마크, 실제 원본 Max/TD 프로젝트 호환, 세부 Extraction UX, 고급 이식·융합 UI, 노드/조각의 최종 데이터 형식.
- 일부 '다음에 D안 확정할까?' 질문에 사용자가 응답하지 않은 것은 **승인한 것으로 간주하지 않는다**.
- 사용자 직접 철학과 최근 UX 정정이 옛 가설/제안보다 우선한다.

## 문서 충돌 시
(2026-11-05: 충돌 순서의 단일 원본은 `README.md` 문서 지도 — 아래는 당시 기준으로 남김.)
1) 최신 사용자 명시적 의사 2) `AGENTS.md` + 이 파일 3) `CURRENT_STATE.md` + `UX_V0_SPEC.md` 4) 원본 결정 로그의 승인 결정 5) 옛 제안/연구.

## 승인 여부 표시
APPROVED / PROPOSED / DEFERRED / REJECTED / IMPLEMENTED / TESTED 를 혼동 금지. 구현/테스트는 승인만으로 성립하지 않는다.
