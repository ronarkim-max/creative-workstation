# 음악 랙 구현 기록 — Chassis식 3단 랙과 케이블 패칭 (MUSIC-RACK, 2026-11-15)

사용자 지시(11-15 20:06 원문): "PR #103의 Chassis 랙 디자인·34개 모듈 명세와 The Grid 패칭 명세를 읽고, 최신 #104에서 분기해 구현해. 화면은 Lux Cache Chassis처럼 3단 랙과 모듈별 전면 패널로 만들고, The Grid처럼 케이블을 꽂거나 바꾸면 실제 소리가 달라지게 해. 먼저 기존 스텝 시퀀서 → 랙 패칭 → 재생 → Undo·저장·재열기·WAV 출력을 연결해. 그다음 `ton`, `fracas`, `coupe`, `qmod`, `vanne`, `tresse`부터 만들고, 나머지는 34개 대응표 순으로 진행해. 공식 매뉴얼의 조작과 입출력을 기준으로 구현하고, 문서에 없는 동작은 실앱에서 확인해. 작동 검증을 먼저 끝내고 디자인 마감은 나중에 해. 결과는 Draft PR로 올려."

읽은 원문: #103 `MUSIC_CHASSIS_RACK_DESIGN_20261115.md` · `MUSIC_GRID_CHASSIS_PARITY_20261115.md` 전문과 카탈로그·시퀀서·마스터 플랜에 붙은 줄 · Lux Cache Chassis 공식 매뉴얼(Patching · Buses · Voltage · Layout · 각 모듈 장 — 세 구간으로 나눠 읽음) · #104 음악 엔진·그래프·처리기·편집 코드.

## 1. 구조(어디에 무엇이)
| 층 | 파일 | 하는 일 |
|---|---|---|
| 정의 | `app/src/model/music-rack-defs*.ts` | 모듈마다 단자(종류·버스·스테레오)·값(범위·기본값)·폭(hp)·줄·근거(`src`: 매뉴얼 숫자 / 추정)·상태. 화면·검사·엔진이 같은 표를 읽음 |
| 작품 | `app/src/model/music-rack.ts` · `MusicTrack.rack?` | 모듈·케이블·연결 정책 · 검사 · 편집 함수(새 값 → `music.set` 한 번 = 실행 취소 한 칸) · qmap/liasse 대상(안정 ID) |
| 그래프 | `app/src/loop/music-graph.ts` `engineRack` | 케이블 위상 정렬 → 실행 순서 · 되먹임 표시(back) · 버스 노멀(chassis) · qmap 의존 |
| 실행기 | `app/src/worklets/rack-dsp.ts` | 입력 만들기(합산·감쇠·오프셋·slew) · 노트/클록 버스 · 보이스 배정 · 스코프 · 출력 |
| 모듈 | `app/src/worklets/rack/*.ts` · `rack-impls*.ts` | 모듈마다 바깥을 가져오지 않는 계산 함수(처리기에 글로 실림) |
| 화면 | `app/src/app/music-rack.tsx` · `music-rack-links.tsx` · `music-rack.css` | 3줄 랙 · 전면 패널 · 단자 · 케이블 · 팔레트 · 대응표 · 스코프 · coupe 파형 · tresse 마당 · qmap/liasse |

실시간(AudioWorklet `cw-music`)과 WAV 내보내기가 **같은 함수**(music-dsp → rack-dsp → 모듈 함수)를 씀. 트랙에 rack이 있으면 그 트랙 소리는 체인 대신 랙이 냄(체인은 그대로 남아 랙을 빼면 돌아옴).

## 2. 약속(매뉴얼 그대로 · 바꾼 곳)
- 전압: 오디오 ±5V 보통 · 피치 1V/옥, C4 = 0V · 게이트 10V, 1V 위 켬 · 0.1V 아래 끔(사이는 유지) · 트랙 출력은 5V = 최대.
- chassis: 출력 하나 → 여러 입력 · 여러 케이블 → 합산 · 같은 단자 쌍에 케이블 하나 · 케이블이 언제나 버스를 이김(사슬 표시를 눌러 버스 끊기/잇기) · 케이블 조작 감쇠 −2..2 · 오프셋 −10..10V(감쇠 뒤) · slew 0..1(1 ≈ 1/3초) · 모양(왼쪽 = 내림, 오른쪽 = 오름).
- grid: 입력당 케이블 하나(새 케이블이 옛 것을 바꿈) · 합치려면 믹서 · 지연 없는 되먹임은 잇기·검사에서 거절. pre-cord(Grid의 기본 연결)는 아직 없음 — grid 패치는 버스 노멀이 없고 모두 명시 케이블.
- 폴리: 케이블의 채널 수 = 보이스 수(최대 8). 노트 버스 채널 수 = 지금까지 쓴 보이스 칸(모노 선율 = 1채널). 트랙 출력은 채널을 더함.
- **ASSUMPTION**: chassis 되먹임은 한 구간(이벤트로 쪼갠 구간, 보통 128프레임) 늦게 읽음 — 매뉴얼에 되먹임 지연이 적혀 있지 않음. 옛 체인을 랙 패치로 자동 옮기지 않음 — "랙 만들기"는 기본 소리 패치(스텝 입력 → 네 파형 톱니 → 필터 → 밸브 vca ← ADSR → 출력)로 시작.

## 3. 34개 대응표 상태
표기: 문서 확인 / 레퍼런스 실측 / 구현 / 우리 앱 검증 / 두 제품 동작 일치(명세 6절). **레퍼런스 실앱 실측은 하나도 하지 않음** — 이 환경에 Chassis·Bitwig가 없음(요청 표 38). "구현" = 매뉴얼 절의 조작·입출력을 다 넣음, "부분" = 일부(빠진 것은 `src`에), "정의만" = 팔레트에 안 보임.

| 레퍼런스 | 우리 이름 | 상태 | 문서 | 실측 | 우리 앱 | 일치 | 근거·추정·빠진 것 |
|---|---|---|---|---|---|---|---|
| corde | 파동 마당 신스 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 corde: 지형 6(기본 double well) · relief 기본 반 조금 넘음(0이면 평평) · warp 양쪽(가운데) · energy 3모드(다음 re-seed 때) · size 약 1/5 · throw 가운데 조금 오른쪽(가운데면 멈춘 채 시작) · motion 6(기본 breathe) · XY 가로 = 빠르기(제곱)·세로 = 깊이(가운데) · re-seed 끔(바닥) 위로 30초..1/60초 주기 · dir 앞/뒤(뒤 = 진화를 되돌림) · couple 약 1/4 · spread 약 1/5 · 읽기 3(기본 rectified) · smooth·pinch 0 · 음높이 기본 C2 · 필터 끔/lp/bp/hp · clip 0..200%(기본 100%) · 게이트 메뉴(켜면 게이트가 re-seed) · sidechain이 지형을 누름 · 두 마당 240스텝/초 · 출력 왼·오 = 마당 하나씩. 추정: 지형 6개의 모양·이름(double well 말고는 우리 것), 진화식(Visscher 엇갈림 적분 · 칸 64 · 스텝당 4회 × 빠르기), energy 3모드 모양, 모션 6개 식, binaural 5모드는 spread(두 마당 throw 차이)로만, 읽기 smooth/pinch 식, attack 기본 5ms · release 0.4s |
| fracas | 네 FM 북 | 구현 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 fracas: 보이스당 10 조작(wave sine→tri→square→saw · bend 양쪽 · time · mult 기하 · feedback 양쪽 · pitch 1V/oct 링에 더함 · amp/FM 슬라이더 어택 위·디케이 아래 · trig 입출력), 시작 킷 50·180·600·260Hz, 라우터 4칸·5V = 최대·두 칸 합산. 시간·배율 범위 수치는 추정 |
| frappe | 두드림 공명 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 frappe: body 9(타일링 7 + rod + chime) · pitch 24Hz..3kHz 지수 기본 110 · decay 20ms..6s · matr 높은 모드 감쇠(모드 최소 4ms) · disp 0 보통 간격 → 끝 = 제곱 비 · aspt 쌍둥이 모드 ±18% · bend 0..24반음 기본 5 · exciter 9종 기본 tap(앞 6 단일 접촉 press·tick·brush 포함, 뒤 3 bounce·geiger·bow) · hit 5ms..0.25ms · noiz 기본 5% · pos 가운데 0 · 단자 trigger·pitch·audio(타격 힘·geiger 게이트). 타일링 7종 모드 비 표·decay/matr/disp/aspt 기본값·위치 가중·exciter 파형은 추정 · bow·geiger는 단순화(partial) · 64샘플 안 다시 짓기는 칠 때 잡음으로 대신 |
| scie | 톱니 떼 | 구현 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 scie: tune C0..C6 반음 단위(우리 −48..+24, 0 = C4) · voices 1..16 시작 7 · 10V cv가 15개 더함 · detune 최대 181센트 · image width 0이면 L = R · blend 가운데 톱니 대 옆(홀수 보이스) · sub 한 옥타브 아래 둥근 톱니 모노 · drift off/a/b/c/d = 0·2·5·9·16센트 · 1..16 보이스 레벨 3dB 안. detune 기본 30센트·width 기본 0.6·blend 기본 0.5는 추정 · 디튠 분포(균등)·표류 속도는 추정 |
| ton | 네 파형 | 구현 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 ton: tune −120..+24반음(0 = 한 음 · 아래 약 0.25Hz · 위 1046Hz → 0반음 = C4 261.6Hz), 피치 단자 4개 아래로 노멀, 출력 sine·tri·saw·pulse·sum, 펄스만 폭 슬라이더. 합계 비율 수치는 추정(사인 > 삼각 > 톱니 > 펄스) |
| coupe | 여덟 헤드 샘플러 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 coupe: 헤드당 start·end·speed(0% = 멈춤)·direction·tone·level·pan·repeats(∞는 체인을 붙듦) · 전역 pitch·tone·res·lvl·pan·crossfade(4ms 시작 ~1s, 바닥 = 끔)·choke(기본 끔) · tone 가운데 아래 LP ~40Hz까지 · 위 HP ~8kHz까지 · 폴리 게이트가 체인을 시작 · 입력 clk·gate·pitch. 체인 7모드 중 앞으로(forward)만 구현 · 헤드별 트리거·출력 단자는 매뉴얼에 없음(추정) · 모듈레이터 6·녹음·트랜지언트 슬라이스는 미구현 |
| bac | 샘플 고르개 | 정의만 | 문서 확인 | 미측정 | — | 미검증 | 명세 3절 bac: 파일 검색·미리듣기, 파일·파형을 coupe로 드래그, 캐시·분석 분류. DSP가 아니라 화면 몫 — 화면 묶음에서(지금은 coupe의 샘플 고르기·WAV 가져오기로 대신). planned |
| clavier | 화음·아르페지오 건반 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 clavier: arp on/off · hold · mode up-dn · rate 16분 · octaves 2 · gate 반 조금 넘음 · swing 약 60%(반을 넘으면 둘째 스텝마다 늦춤) · 화음(arp 끔) 형 7th · spread 1옥(더한 음을 위아래 2옥까지) · strum 약 30ms · velocity 높음 · out poly · poly 4(1..16, 줄이면 넘친 게이트는 바로 닫힘) · 화음 음 5개까지 · arp 9모드 · rate 15단 · out 모양 중 rotate = 가장 오래 쉰 보이스. 추정: 화음 형 목록 7개, spread 식(12 = 붙은 배치, 24면 둘째·넷째 음을 한 옥 위, 0이면 한 옥 아래), arp 모드 중 up·down·up-dn·dn-up·random·order·converge·diverge·chord 순서 식, rate 15단 목록, poly 상한 8(우리 엔진 채널 상한), 건반·페이지·phrase·quant·마이크 경로는 미구현 |
| grille | XY 드럼 지도 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 grille: 레인 4(kick·snare·hat·aux) · x/y 지도 · density = 레인 문턱(최대 = 세기 있는 칸 전부 · 0 = 최대 세기만) · length 기본 32 · brk 0 시작(마디마다 확률, 벗어난 동안 약 3/10 다시 씀) · ratchet(낮음: 타 뒤 빈 칸을 낮은 세기로 · 높음: 반 스텝 3/4 세기 두 번째 타) · chaos(최대 약 1/5 뒤집음) · fill(evry 4마디 · chc · dur · amt) · turing(같은 씨앗 재사용 확률, 창 1마디) · clk 단자 · 씨앗 하나가 창 안 모든 결정. 상용 뱅크(7개 × 5×5 패턴)는 복제 금지 → 우리 표 4모서리 16스텝(추정) · humanise·뱅크·dur·chc 미구현 |
| volet | 여덟 게이트 링 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 volet: 채널 8 · steps 4..32(32 저장) · res 6값(1/4·1/8·1/8t·1/16·1/16t·1/32, 기본 1/32) · att 0 · dec 67% · sus 100% · rel 0(스텝의 몫, att+dec>100%면 줄임) · slew(초) · shift(제 길이에서 감음) · mix · inv(기본 끔) · 지수 곡선 기본/직선 · 채널별 입출력·레인·게이트·master amount 단자. 길이 기본 16·패턴·slew 범위 0..1s는 추정 · smoothing·rotation·depth·output mode·poly audio는 미구현(rotation은 shift로) |
| xtrack | 스텝 입력 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 xtrack: 트랙마다 gate·v/o·trig 단자 · Notes 버스(피치·세기·게이트) · Transport 버스. 클록 16분·위상 0..10V는 우리 기본안 |
| xarrange | 씬 배열 | 정의만 | 문서 확인 | 미측정 | — | 미검증 | 매뉴얼 xarrange: 4hp · 씬 16 · quant 1마디 기본(1/8·1/16·끔) · scene 노브(+CV) · chain 끔/5모드 · loop scene·reset playhead · CV 단자. 명세 3절: "별도 씬 UI는 후속이며 첫 랙에서는 구현 완료로 세지 않는다" — planned(넣기 팔레트에 없음) |
| biais | 주파수 밀기 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 biais: shift 약 ±2kHz 가운데 정확히 0 · ms 4ms..1s 기본 149 · bal 바로/루프 동일 출력 섞기(끝까지 내리면 보통 주파수 이동기) · dir 위/아래 옆띠 균형 가운데 = 링 변조 · spread 채널 사이 · feed 계단 단수 · mix 동일 출력. 가운데 40%가 4Hz 안인 곡선 대신 선형 Hz, feed = 되먹임 양(0..0.95 — 단수 아님), shift cv = 200Hz/V, sync·blur는 미구현(추정) |
| crible | 체 보코더 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 crible: bands 1..64 · placement log/scale(scale이면 범위 안 조성 음 수까지) · span 낮/높 한계 · width 0.25..4반음(기본 1, cv 10V = 전체) · ring 0..100%(기본 0, 대역을 4배까지 좁힘) · depth 0 = 평평한 필터뱅크 · 100% 보코더 · 200% 제곱 · attack/release 공통(긴 release 600ms) · sens −12..+12dB(0) · gate 끔 또는 −48..0dB(문턱 12dB 아래면 닫힘) · mix 0..100%(cv 10V = 전체) · formant ±2옥 · key 크로매틱 또는 12뿌리 × 5(minor·major·pentatonic·harmonic·fifths), 기본 C minor, key 입력 1V/oct · carrier self(기본)·ext·tone · unvoiced(캐리어에 잡음, 0). 추정: span 기본 80Hz..8kHz, 대역 수 기본 16, attack 기본 5ms · release 120ms, gate 값 −60 = 끔으로 표현, 대역 필터 = 2차 SVF 대역통과, fifths 스케일 = 뿌리·5도 |
| essaim | 공진 무리 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 essaim: 마디 7 + rake 25(직렬 봉우리 32) · morph 0..100%(a↔b, cv 10V = 전체, 프리셋을 넣으면 100%) · 프리셋 이름 10 · shift ±2옥(가운데) · pinch 위로 더 멂 · spread 아래로 더 멂 · scale 쉼 1 · rake(배음열 쪽 + 마디 25까지) · tilt 20dB까지 한쪽 · bite 약 2.5배(바깥 종이 선반으로) · tooth 0..100 · stretch ±15% · teeth 18dB까지 · 매크로 cv 단자. 추정: 프리셋 10개의 마디 값(우리가 정함), a/b를 프리셋 고르기로 표현, pinch −1..1 → Q × 4^pinch, spread −1..1 → 간격 × 2^spread, rake 기본 음 = 첫 마디 주파수, bite의 선반 바꿈·tooth·stretch·teeth·여덟째 매크로는 미구현 |
| foudre | 두 겹 필터 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 foudre: routing série·cœur·meute·boucle · cutoff 20Hz..16kHz 로그 300Hz 조금 위에서 시작 · spacing 두 필터 비 기본 반보다 조금 위 · drive 고정 무릎 · resonance série에서 Q 약 16 · level ±12dB · stereo 반음 오프셋 반씩 · key 0..100%(100% = 1V/oct) · 단자 fm(지수)·v/oct·audio. spacing → 비 2^(4·spacing − 2), 라우팅별 결선 세부, 팔로워(rise·fall·세 양)는 미구현(추정) |
| nef | 배 안 잔향 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 nef: time 100ms..60s 지수 · colour 600..2000 pulses/s · texture 펄스 밀도 · mod 0.3..3Hz 선 속도·깊이 · warp repitch(기본)/crossfade · mix 젖은 소리만에서 시작 · frz 게이트. colour → 감쇠 필터 차단 = colour × 5Hz, texture → 확산 올패스 이득, 초기 반사 갈래 위치는 추정 · shape(엔벨로프 꼭짓점)·warp는 미구현 |
| pli | 접힘 | 구현 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 pli: drive 0% = 1dB · 100% = 40dB · stages 1..16 연속 · bias −1..+1 천장의 60%까지 · spread 0..100% 채널마다 반대 bias · noise 기본 0 제곱 곡선 100% = −12dB · mix 기본 100% · 5V 천장. 곡선 = tanh, 직류 제거 방식, 잡음은 백색만(분홍·갈색·따라가기 미구현)은 추정 |
| presse | 세 띠 압축 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 presse: amount 압축 배율 · time 여섯 어택/릴리즈 1/20..4× · 크로스오버 둘 25Hz..16kHz 로그 8차 · 대역 3개 이득·스위치 · 5dB 입력 트림 · 6dB 소프트 무릎. 크로스오버는 4차 Linkwitz-Riley(8차 아님)·기본 200/2000Hz·비율 3:1·문턱 −18dB(5V 기준)·어택 10ms·릴리즈 120ms는 추정 · 위로 압축·voicing은 미구현 |
| ruban | 버킷 메아리 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 ruban(위 줄): delay 1..900ms 로그 · feedback 100% 넘게(예 110%) 줄 끝에서 · spread 머리 배치 · width 머리 팬 · mix · cross/ping-pong 기본 켬 · instability 기본 켬 wow 약 0.5Hz flutter 약 5.5Hz · drive 되먹임 포화 · 클록 단자가 지연 값을 씀 · 오디오 입출력. BBD 단수 4096·대역 = 클록/4·흔들림 깊이·핑퐁 결선은 추정 · 필터 탭(중심·폭·차수)·route 탭·diffuse·spray·sync 나눔은 미구현 |
| trame | 스펙트럼 베틀 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 trame: 효과 16(thru · movers shift·rotate · band twist·mirror·bandpass · frame spread·compress·corrupt·lofi · memory stretch·scatter·cascade·smear·reverb·freeze) · 고리 3개 0..1(효과가 단위를 고름 — Hz·옥타브·초·ms·배율·부호·%), 고리마다 cv 단자 · 대역 효과 freq 40Hz..8kHz 지수, width 1/4옥..6옥 · FFT 크기 7단(snap·edge·near·even(기본)·wide·bloom·wash), wash가 가장 커서 8192점 약 170ms · overlap 2/4/8. 추정: 다른 크기의 점 수(128·256·512·1024·2048·4096·8192), overlap 기본 4, 효과마다 고리 뜻(아래 주석 표), 9개만 구현 |
| brin | 여덟 채널 스트립 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 brin: 8줄 사다리(GR 1px/dB 14dB까지 · 응답 45점) · EQ = 고역 통과(처음 끔, 40Hz 아래) · 로우 셸프 · 벨 · 하이 셸프(500Hz 위는 기울기) · 톤 3대역 · 저역 통과(처음 끔, 16kHz 위) · 컴프 문턱·비율·어택·릴리즈 · 메이크업은 문턱 −12dB 아래부터 · 팬 ±45° 에너지 보존 · trim ±12dB 마지막 · 지연 2샘플. 추정: 각 범위·기본 주파수·Q, 메이크업 식 = (−12 − 문턱)·(1 − 1/비율)/2, 톤 3대역은 벨 하나로 · 하이 셸프 기울기 동작·사다리 그림·지연 2샘플 재현은 미구현. tresse 왼쪽 확장 연결은 미구현(독립 모듈: 채널 입력 8 → 채널 출력 8) |
| envoi | 공유 센드 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 envoi: 8 send(모두 없음에서 시작, 12ms 디클릭) · tap post/pre · return level(가운데 1, 위 ≈ +6dB) · 단자 chnl·cv·send 출력 2·return 입력 2 · tresse 바로 오른쪽에서만 동작. 우리 랙: 독립 모듈(채널 입력 8 → send·out) — tresse 확장 연결 미구현이라 tap(pre/post)은 값만 저장(소리 차이 없음) · chnl은 값(1..8)으로 · out = 채널 합 + 리턴(추정) |
| sortie | 마스터 출력 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 sortie: 4hp · 입력 2 · 램프 off/grab/take/snip · 큰 단추 · 미터 10칸 −54..0dB(초록 −9까지·노랑 −6·−3·빨강 0) · 최고값 1/4초 · tape speed 슬라이더(1로 돌아옴, 아래 줄에 속도). 추정: 속도 범위 0.25..2 · 볼륨 범위 −60..+6dB · 테이프 버퍼 = 50ms 창 두 헤드 · peak 출력(0..10V = 0..5V 피크) · 녹음·파일은 미구현 |
| tresse | 방 믹서 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 tresse: 8 점·십자 · 35px = 반 레벨 · 페이더·솔로·뮤트 16 · 12ms 페이드 · 미터 포스트 페이더 5V · 한계기 −0.3dBFS(4.83V) 순간/100ms · 앞뒤·좌우 위치 CV. 마당 크기 200×200px · 거리 곡선 1/(1+(d/35)²) · 좌우 팬 계산은 추정 · walk·brin/envoi 확장은 미구현 |
| atelier | 논리 작업대 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 atelier: 셀 8 · a·b·verb 14·number(cmp·xfd·cn%·s+h·sft·r+f)·cv·out −12..+12V · and = 낮은 쪽 · or = 높은 쪽 · xor = 차 · nnd/nor/xnr = 10V − 그것 · s+h는 a가 없으면 −5..+5V 잡음 · cv는 숫자에 더함(10V = 전체) · 버스 줄 클록 4출력 ÷8·÷4·÷2·×2 · ×4..÷16 · 반 주기 게이트. 매뉴얼에 동작이 없는 것(추정): sum = a+b · rng = a(±5V)를 0..숫자×10V로 · cmp = a가 문턱(숫자 −10..+10V)을 넘으면 b 아니면 0 · xfd = a→b 섞기 · cn% = a 상승마다 숫자 확률로 b(없으면 10V)를 내보냄 · s+h = b 상승에 a를 잡음 · sft = b 상승마다 a를 1+숫자×7칸 밀기 레지스터로 · r+f = a의 오름·내림마다 숫자×100ms 게이트 · 박 기준 = 4분음표 |
| gamme | 여덟 양자화 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 gamme: 8레인·8hp · root c..b · scale 15 프리셋 + custom · 바퀴로 음 켜고 끔 · atn −100..+100%(기본 +100%) · off 반음(양자화 전) · oct −4..+4(뒤) · slw 0..1초 미만(0.5ms 이하 끔) · 링크(조성 공유). 프리셋 이름·순서는 우리 것(매뉴얼이 일부만 이름) · 같은 거리면 아래 음 · 트리거 샘플 단자·custom 비트 표현은 추정 · 조성 버스 링크 미구현 |
| liasse | 묶음 조종 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 liasse: 3hp · 멤버 8까지(고르개) · per 1..8(기본 1) · dir 걷기 순서 4(shuffle 포함) · skew·slew·quantise · 노드 양 0..100%(약 90px 끌기, 두 번 누름 = 100%) · fire·bypass·hold 단추 · 입력 rnd·step(+ 이름 없는 하나) · 출력 pas(발사한 멤버마다 트리거 하나). 추정: 무작위 = 지금 값 + 양 × (무작위 − 지금, 값 막대 위치로) · 고르는 값(choices·int)은 건드리지 않음 · skew·slew·quantise·per는 값만 저장(소리 차이 없음) · rnd/step 입력은 실시간에 값을 바꾸지 않고 pas만 냄(값 바꾸기는 편집 명령 — 명세 "실시간 처리 밖에서") |
| qmap | 열여섯 매핑 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 qmap: 3hp · 8행 × 2단자 · 단추(armed·mapped·empty·arriving-unmapped) · 슬롯마다 attenuator(기본 1)·offset(기본 0)·polarity(기본 단극, 양극 −5..+5V) · 학습 = 단추 누르고 조작 · 오른쪽 클릭 지우기 · 메뉴 arm all·clear all·initialise · qmod와 위치로 짝지음(번호 1..16, 다음 qmap 17부터). 추정: cv → 값 이동 = 막대 위치에 더함(단극 cv/10V, 양극 cv/10V), 오프셋도 막대 몫(−1..1), 구간마다 한 번(블록 rate) · qmod 짝짓기·번호 17부터·arm all은 미구현 |
| qmod | 열여섯 조절기 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 qmod: 5hp 16출력 · 행 rate 0.01×..100× 로그 가운데 1× · 전역 0.0001..1000Hz · 위 trigger 단자 · 모드 smo·lfo·s+h·trg(0..5V)·gat(0..5V)·tsh · 파형 sine(기본)·tri·square·saw up·saw down·peaks·valleys · 초기값: 두 열 smo, 범위 −5..+5V, 전역 4.5Hz, 사인. 칸별 감쇠·오프셋·slew는 케이블 조작으로 대신(칸 메뉴는 미구현) · 같은 행 두 칸의 위상 관계는 추정(b = a + 1/4주기) |
| qmod+ | 열여섯 조절기+ | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 qmod+: 3hp 16출력 · 2열 × 8단자 · 열마다 방식 · qmod와 같은 6방식·범위 · stagger 켬/끔(메뉴) · spread(초기 0.100) · 각 칸이 앞 칸보다 느림 · 전역 rate 초기 4.5Hz · stagger 끄면 모두 전역 rate(배열 안 qmod가 있으면 그 행 배율 — 미구현). 느려지는 식 rate/(1+spread)^칸·칸 순서 a1..a8 b1..b8·범위는 열마다(칸마다 아님)는 추정 |
| quatre | 네 매크로 곡선 | 부분 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 quatre: 매크로 링 4(가운데 cv 단자) · 매크로마다 레인 4 × 50칸(2%) · 출력 16(매크로당 한 줄) · 0..10V 기본 / ±5V · smooth 6단(1·3·5·7·9·11칸) · 기본 지도(훑기·경사와 선반·게이트 4·내림/섬/오름/선반). 칸 50개 대신 곡선당 점 8개로 줄여 저장(추정 — 붓으로 칸 칠하기 미구현) · cv 10V = 전체 폭(추정) |
| sillage | 두 엔벨로프 팔로워 | 구현 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 sillage: atk 0.1..300ms 로그(기본 a 3 · b 20) · rel 1ms..2s · thr −60..0dBFS(기본 a −24 · b −30) · hysteresis(예 3) · rms detector · dB-linear · dc-coupled · 단자 in·env·gate. rel 기본 150ms·히스테리시스 범위 0..12dB·dc 끔일 때 5Hz 직류 막기는 추정 · dB-linear 미구현 |
| vanne | 여덟 밸브 | 구현 | 문서 확인 | 미측정 | 단위 시험 | 미검증 | 매뉴얼 vanne: 위 그대로. cv: "the cv scales it" → 꽂혔으면 cv/10V를 곱함(10V = 그대로, 추정) · cv 노멀링 메뉴(꽂지 않은 cv가 위 행 cv를 받음, 기본 끔 — 기본값은 추정) |
합계: 구현 7 · 부분 25 · 정의만 2(xarrange — 명세상 씬 UI는 후속 · bac — 파일 고르기 화면 몫). 보조(우리 것): 트랙 출력 · ADSR · 필터 · 믹서(Grid 합류).

## 4. 인수 시험(명세 6절)과 지금 증거
| ID | 지금 | 증거 |
|---|---|---|
| GRID-01 | 부분 | 스텝 pitch→발진기, gate→ADSR→VCA, 오디오→VCA→출력 · 케이블 바꾸면 PCM 달라짐 · 실행 취소(e2e music-rack 첫 경로) · 2음 동시는 ton 폴리 단위 시험 — 화면에서 "기존 선 사이에 필터 넣기" 제스처는 아직 없음(끊고 두 번 잇기) |
| GRID-02 | 부분 | 두 케이블 합산·케이블별 감쇠(단위 + e2e) · qmod 하나 → 두 대상(케이블 두 개) · 믹서 합류 — 한 LFO를 cutoff에 잇는 화면 시험은 아직 |
| GRID-03 | 부분 | sillage(팔로워) → env/gate(단위) · 병렬 dry/wet은 vanne·믹서로 가능 — 같은 시험 파일 대조 e2e는 아직 |
| GRID-04 | 부분 | 스텝 입력 clk·phase 출력 · atelier 로직·클록 분주(단위) — Gates/Pitches 데이터 모듈은 없음 |
| GRID-05 | 부분 | grid 지연 없는 되먹임 거절(단위) · chassis 되먹임 한 구간 늦게(단위) — Long Delay 모듈·지연 실측은 아직 |
| CH-01 | 됨(자동) | 버스 → 케이블 → 케이블 빼면 버스로(검사·엔진 같은 규칙 · 사슬 표시) |
| CH-02 | 됨(자동) | coupe 비대칭 램프: 구간 경계·reverse·속도·팬·반복·체인 다음 헤드(단위) |
| CH-03 | 됨(자동) | fracas 네 트리거 독립 · 피드백·두 감쇠(단위) |
| INT-01 | 됨(자동) | e2e: 스텝 → 랙 → 재생(적용 프레임 = 목표) → 케이블 옮김 → PCM 다름 → 실행 취소·다시 → 저장·다시 열기 → WAV — Windows 실기기·청취는 요청 표 |

## 5. 남은 것
- 레퍼런스 실앱 실측·두 제품 일치 판정(요청 표 38 — Chassis·Bitwig 데모/정식 앱이 있는 PC에서).
- 디자인 마감(사용자 지시: 나중) — 지금 좁은 패널(vanne·ton 등)이 세로로 길어 랙이 화면보다 높음 · 패널 중심 그래픽은 coupe·tresse만 · 케이블 애니메이션 없음.
- 부분 모듈의 빠진 조작(각 줄 `src`) · Grid pre-cord · Long Delay · 4× 오버샘플링 · 모듈 끌어 옮기기 · 패널 붙여넣기 UI · coupe 헤드 구간 끌기 · qmap 학습(다음 조작 기다리기 — 지금은 고르는 칸).
- 구조 보기 연결(요청 표 36 — 그대로).
