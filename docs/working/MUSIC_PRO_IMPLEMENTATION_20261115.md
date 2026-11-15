# MUSIC-PRO — 음악 엔진 전문가 품질 1~9 (2026-11-15)

사용자 원문(11-15 22:36): "모든걸 다 적용해 랄프루프로 돌리고 9번까지 다 적용되면 보고해 자러갈게" · (22:37) "그냥 아홉개 다 병렬로 돌리자 빨리 끝나게".
근거: 조사 보고서 `reports/음악 워크스테이션 품질 설계.md`(세션 작업 폴더, 저장소 밖) 적용 계획 표 1~9 · 조사 노트 `engine_architecture`·`sequencer_design`·`generation_dsp`·`effects_dsp`.
브랜치 `claude/music-pro`(기반 `claude/music-rack-chassis`, PR #105 위). main 병합 아님.

## 무엇이 바뀌었나(항목별)

| # | 무엇 | 어디 | 시험(고치기 전 실패 확인) | 옛 작품 소리 |
|---|---|---|---|---|
| 1 | 실시간 = WAV 동일성: 조절·믹서·리턴·마스터를 **절대 프레임 32칸 격자** 덩어리로 → 처리기 블록 크기(64·96·128·256·333)·lookahead와 무관하게 비트 같음. DSP 안 `Math.random`·`Date.now`·`performance.now` 금지 감시 | `worklets/music-dsp.ts` process/chunk | `loop/music-parity.test.ts` 10(예시 5 · 랙 기본 · 랙 대표 · 리미터 켠 작품 · 소스 감시 2) — 고치기 전 poly-filter 블록 64에서 최대차 0.065 | 조절 신호가 128 → 32프레임마다 갱신(조금 더 매끄러움) |
| 2 | 실시간 안전: 샘플마다 만들던 함수(`lim`·`rd`) · 블록마다 만들던 배열(박자 표·리버브 이득/탭·랙 모듈 표·문자열 이름 찾기) 없앰 · 큐 `shift` → 머리 번호 + 블록 끝 한 번 당김 · `renderQuantumSize`로 처음 한 번 버퍼 준비 | music-dsp · cw-music · rack/{ton-vanne,ruban,gamme,quatre,grille,trame,crible} | `loop/music-rt-safety.test.ts` 9(엔진·나눈 효과·마스터·드라이브·랙 실행기·랙 모듈 전부의 블록 경로 글 감시 · 감시기 자체 · 처리기 · 블록 64~512 같음 · 버퍼 한 번만 커짐) | 비트 같음 |
| 3 | **시퀀서 시계를 소리 스레드 안으로**: `MusicPlayer`가 워클릿 안에서 스스로 계획(남은 계획 < 1024프레임이면 2048 앞까지). 편집은 다음 블록에 들림(경계 뒤 셀 취소·다시 계획, BPM 바뀌면 새 구간). 처리기는 rolldown 묶음(IIFE 하나) — 개발 서버·빌드·시험이 같은 묶음 함수 | `loop/music-player.ts` · `worklets/cw-music.ts`(입구) · `tools/music-worklet-bundle.ts` · `vite.config.ts` · `app/music-transport.ts` · `loop/music-render.ts`(WAV도 같은 재생기) | `loop/music-player.test.ts` 7 · `tools/music-worklet.test.ts` 4 · e2e SEQ-05 바뀜(아래) | 비트 같음(예전 한꺼번에 계획한 렌더와 비교) |
| 4 | 기본값/조절 분리 + 값 램프: 들리는 값 = 목표(락 ?? 기본값, τ 5 ms 한 극 램프) + 조절 합 → 조절을 빼면 기본값 정확 · 고르는 값·정수는 즉시 · 음 시작 프레임엔 트랙 값이 목표로 바로(트리그 락 = 즉시) | music-dsp(target·snap·smooth·computeEff) · `loop/music-graph.ts`(정수 표시 `it`) | `loop/music-mod-split.test.ts` 8 | 그래프 교체·락 켜고 끌 때 계단 대신 5 ms 램프 |
| 5 | 마스터 정직화: 예전 0.8→1.0 tanh = 이름 붙은 **클립** 단계(켬/끔·문턱) · **룩어헤드 트루피크 리미터**(천장 −1 dBTP·놓기 0.1 s·4배 보간 피크·지연 1.5 ms — 실시간과 WAV 같은 지연, WAV는 앞을 잘라 계획 프레임에 맞춤) · LUFS(순간·단기·통합 −70/−10 게이트)·트루피크 계량(WAV 알림, 재생 중 상태 줄) | `worklets/master-dsp.ts` · `loop/loudness.ts` · model `music.ts`·`music-edit.ts` · `app/music-chain.tsx`·`music-editor.tsx` | `loop/loudness.test.ts` 11 | **옛 작품(칸 없음) = 클립 0.8 켬·리미터 끔 → 비트 같음.** 새 작품 기본 = 리미터 켬·클립 끔 |
| 6 | WAV 형식 고르기: 16·24비트 PCM(TPDF 디더 ±1 LSB, 시드 고정, 선택 1차 노이즈 셰이핑) · 32비트 float · 예전 16비트 디더 없음 | `loop/music-wav.ts` · music-editor | `loop/music-dither.test.ts` 11 | 기본 내보내기가 "16비트 디더 없음" → "16비트 디더"(예전 방식은 고를 수 있음) |
| 7 | 드라이브 앨리어싱: 1차 ADAA(ln cosh·하드 클립) + 선택 오버샘플링 1×/2×/4×(지연 0 다상 반대역 IIR, 기본 2×) · 건조 신호도 같은 위상 · 랙 `pli` 단계마다 ADAA | `worklets/drive-dsp.ts` · music-fx · `rack/pli.ts` · modules `aa`·`os` | `loop/music-drive-aa.test.ts` 13 + 묶음 실림 1(tools) | 곡선·저음 음색 같음(100 Hz 배음 < 0.5 dB), 앨리어싱만 줄어듦 |
| 8 | 오실레이터: 톱니·펄스 4차 B-spline PolyBLEP(펄스 두 모서리 각각) · 삼각 BLAMP 직접 생성(표류 없음) · `aa`=0이면 예전 2차 그대로 | music-dsp osc·supersaw · rack `ton`·`scie` · `rack-dsp.ts` K.blep4·K.blamp | `loop/music-osc-aa.test.ts` 14 | 높은 음이 아주 조금 다름(`aa`=0이면 비트 같음) |
| 9 | FM 자기 피드백 = 직전 두 출력 평균(DX7 anti-hunting) · 선택 `kscale`(C4 위 인덱스 감소, 곡선은 추론) | music-dsp fm · modules | `loop/music-fm-fb.test.ts` 4 | 피드백 0 = 비트 같음 · 피드백 > 0은 '사냥'이 없어져 다름 |

측정(에이전트 보고, 시험에 고정):
- 드라이브(48 kHz, 5 kHz 사인, +24 dB): 앨리어스/배음 −11.4 dB(예전) → ADAA −18.3 · 2× −22.8 · ADAA+2×(기본) −37.7 · ADAA+4× −51.0. 랙 pli 3단 −10.8 → −33.7.
- 오실레이터(비배음 에너지 / 배음): 톱니 2·4·7 kHz에서 9.6~13.0 dB 줄어듦, 삼각 3951 Hz −31.4 → −59.8, 펄스 −30.7 → −44.2. (논문은 지각 척도라 수치가 직접 같지 않음.)
- FM 최대 피드백: 나이퀴스트 근처 비율 예전 6.9e−3~2e+1 → 새 식 ≤ 2.3e−4.
- 디더: −90 dBFS 사인, 디더 없으면 3배음 −21.9 dB, 디더 있으면 고조파가 잡음 아래.
- LUFS: 1 kHz −23 dBFS 사인 → −23.0 ±0.1(48k·44.1k).

## 바꾼 시험과 이유(약화 아님)
- e2e SEQ-05: "메인 600 ms 멈춤 → 놓침 > 0"은 예전 구조(메인이 계획)의 성질. 이제 계획이 소리 스레드에 있으니 **메인이 멈춰도 놓침 0 · 모든 적용 = 목표 프레임**으로 더 강하게 바꿈(예전 코드는 이 단언에 실패). "소리 스레드가 늦으면 놓침으로 세고 몰아 치지 않음"은 단위 시험(`music-player.test.ts`·dsp 시험)으로 옮겨 유지.
- 처리기 글(MUSIC_WORKLET 문자열)을 쓰던 단위 시험: 처리기가 rolldown 묶음이 되어 묶음 함수로 만든 글을 씀(`tools/music-worklet.test.ts`로 옮김 — Node 쪽 묶음 함수가 필요). 내용은 같고 메시지만 새 형식.
- `music-rt-safety` 감시 목록: 합치며 생긴 블록 경로 함수(chunk·smooth·snap·target·lim)와 나눈 파일(music-fx)·마스터·드라이브 샘플 경로를 **더함**.
- 파일 크기 상한(arch-budget 40 KB): music-dsp가 45 KB가 되어 체인 효과를 `worklets/music-fx.ts`로 나눔(상한을 올리지 않음, 소리 비트 같음).

## ASSUMPTION(되돌리기 쉬운 임시 선택 — 사용자 확인 대기 아님, 기록)
- 옛 작품을 열면: 마스터는 예전 소리 그대로(5) · 드라이브는 새 방식(7) · 오실레이터는 4차(8) · FM 피드백은 새 식(9) — 7·8은 '앨리어싱만 줄어듦', 8은 `aa`=0, 7은 `aa` 끔·`os` 1×로 예전 비트 그대로 되돌릴 수 있음. 9는 예전 식 선택지 없음(사냥은 결함으로 봄).
- 리미터·LUFS 계수: BS.1770 원문을 직접 못 읽음 — K-가중 48k 공개 값과 다른 샘플레이트 해석식이 1e−6 안에서 맞는 것을 시험으로 확인. 리미터 알고리즘은 자체 설계(시험은 천장·지연 일정·끔 = 비트 같음만).
- 오실레이터 논문의 선택 2탭 고역 보정 필터는 노트의 계수 합이 1이 아니어서 빼둠(원문 확인 후).
- 계획기(planRange)는 소리 스레드에서 약 1024프레임마다 배열·객체를 만듦 — 할당 없는 계획기는 후속.
- 팔로워는 아직 블록마다 재는 트랙 피크를 읽지 않고 격자 칸 끝 피크를 씀(항목 1) — 블록 크기와 무관.

## 남은 것
- 귀로 듣기(사용자) · 실제 Windows에서 리미터·LUFS 표시 확인 · 할당 없는 계획기 · 오실레이터 2탭 보정 · 트레이스(trame) FFT 크기 바꿀 때 setup 경로 감사 · 블록 > 2048(랙 MAXN) 쪼개기.

## 병렬 작업 사고 기록
9개 서브에이전트가 같은 저장소의 git worktree 9개에서 일하다 몇이 `git stash`를 씀 — stash 목록은 worktree끼리 공유라 남의 변경을 꺼내 감(항목 2·4·7·8·9 트리 섞임). 각자 패치로 구해 자기 트리를 다시 맞췄고, 합치기 전 각 브랜치 diff가 자기 항목 파일만인지 확인함. 다음 병렬 작업 규칙: **worktree 병렬에서 `git stash` 금지**(비교는 `git show <기준>:<경로>`).
