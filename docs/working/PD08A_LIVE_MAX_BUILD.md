# PD-08A — Ableton Live·Max 연결 구현 기록 (A0~A2 첫 판 + A6 기반)

작성: Claude(Opus 5.5), 2026-11-07 저녁 KST, 브랜치 `claude/pd-00-02-first-artwork`. 실행 정본(계획): PR #61 `PD08A_ABLETON_MAX_INTEGRATION_20261107.md`(전문 읽음). 판정: **NOT COMPLETE — 진짜 Live·Max 실앱 확인 전(UAT-LIVE-01 미실행)**.

## 읽은 원문
PD08A 계획 전문(A0~A7·UAT-LIVE-01·안전/제한) · 마스터 플랜 PD-08A 항목 · 기존 `integrations/README.md`·`max_receiver.js`·`creative_workstation.maxpat` · desktop `makePictureServer`(TD·Blender 연결 모양).

## 구현 선택 (Claude 결정, 이유)
- **TD·Blender와 같은 연결 모양**(사용자 "TD·Blender 연결하듯이"): 그 프로그램이 앱의 로컬 TCP 포트에 붙어 실제 구조(CWS1)·실시간 값(CWV1)·답(CWK1)을 보내고, 앱은 명령(CWC1)을 보냄. Ableton 7423, Max 7424. 앱 구조 화면에 "Ableton 실제 구조"·"Max 실제 구조" 탭 — 같은 구조 보기·값 바꾸기·시간 기록·실행 취소를 그대로 씀(새 패널·새 엔진 없음).
- **Live = Max for Live 장치 `CW Bridge.amxd`**(계획 1절 "M4L LOM 우선"): [js cw_live.js](Live API) ⇄ [node.script cw_max_net.js 7423]. 처음엔 Python Remote Script로 만들었다가 뺌 — 트랙 위 장치가 악기로 MIDI를 바로 보낼 수 있고(A2), Max 단독과 같은 연결 코드를 써서 중복 시스템이 없음.
- **Max 단독 = `creative_workstation_bridge.maxpat`**: [js cw_max_patch.js](그 패치의 물체·연결·UI 값) ⇄ 같은 [node.script cw_max_net.js](7424). 기존 숫자 하나 왕복(`max_receiver.js`, 7400)은 그대로 둠.

## 한 것
| 계획 | 무엇 | 등급 |
|---|---|---|
| A1 | Live 세트 실제 구조: 템포·재생·메트로놈 · 트랙(볼륨·팬·뮤트) · 장치와 파라미터(꺼진/매크로 연결 파라미터는 뺌) · 세션 클립(이름·길이·재생 중) · 소리 흐름(장치 순서 → 트랙 → 마스터) | loopback + fake-sdk(가짜 LiveAPI) |
| A1 | 값 바꾸기: 그 파라미터 범위 안에서만, 앱이 마지막에 본 값과 다르면 덮지 않음("changed in Ableton since the app saw it"), 답을 기다림 · 앱 실행 취소 = 앞 값을 같은 규칙으로 | loopback + e2e-fake |
| A1 | 실시간 값 10번/초: 템포·곡 위치(박)·재생·마스터/트랙 1~4 세기 → 구조 탭 위 줄 | loopback + e2e-fake |
| A2 | **작품 → Live 클립**: 지금 작품의 실제 출력(3D 표면·소리 변조·입자 정렬도·발진기 질서도 중 고름)을 결과 바퀴로 4마디 돌려 16분음표 노트로 → MIDI 트랙의 **빈 칸에만** 새 클립(있는 클립은 덮지 않음) | unit + loopback + e2e-fake |
| A2 | 노트 하나 바로: CW Bridge 장치의 MIDI out → 그 트랙 악기 | loopback |
| A6 기반 | Max 패치: 물체(이름·종류·자리)·패치 선 연결·UI 물체 값 · 값 바꾸기(최소~최대 안, 그동안 바뀌면 거절) · 소리 세기(peakamp~) | loopback + fake-sdk |
| 설치 | 사용자 PC: Live User Library `Presets/MIDI Effects/Max MIDI Effect/Creative Workstation/` · `문서/Creative-Workstation/max/` · 앱 업데이트 | 파일 넣음(실행 확인 전) |

| S1(심화 설계 5절, PROPOSED의 첫 조각) | **Live MIDI 클립 → 작품 리듬**: 있는 클립 노트를 읽기만(원본 그대로 노드에 저장) → "Live 리듬" 노드(타격·밀림·당김·멈춤 출력) → 조절 입력에 잇기 → **원래 타격 시각 그대로** 새 Live 클립(높이 = 작품 출력, 음계 반올림 없음). 측정(노트)·해석(박자 칸 — 사람이 바꾸는 값)·모름(원래 생성 규칙)을 나눠 보여 줌. AI 구조 제안에도 리듬 사실이 감 | unit + loopback(가짜 LiveAPI) + e2e-fake · **real-app 대기**(사용자 PC 화면이 알 수 없는 앞 창에 막혀 확인 못 함 — 22:20) |
| A3 | **Live 값 → 작품 입력**: Live 값(장치 노브·볼륨·팬·템포, ≤8개)을 작품의 입력 노드로(kind source · external-read · external `ableton`). Live 장치가 10번/초 그 값을 보내고(watch, 판 rev로 순서 맞춤), 결과 바퀴가 지금 값을 읽어 3D·입자·소리를 움직임. 0..1 범위는 Live 범위로 시작, 사람이 바꿈. 끊기면 0("안 옴"), 다시 붙으면 목록을 다시 보냄. 읽기만 | unit + loopback(가짜 LiveAPI) + e2e-fake · real-app 대기 |
| A2 | **작품 소리 → Live 오디오 클립**: 화면에서 듣는 같은 소리 엔진(FM·식 소리)을 OfflineAudioContext로 4마디 그려(결과 바퀴 1/30초마다 설정) 16비트 48kHz WAV → 앱 폴더 `문서/Creative-Workstation/renders`에만 새 파일(덮지 않음) → 그 id로만 Live 오디오 트랙 빈 칸에 `create_audio_clip`. 잘린 샘플 수를 알림 | unit(파일 모양) + loopback(가짜 Live) + e2e(진짜 Chromium Web Audio, 소리 RMS>0) · real-app 대기 |
| A2 | **Arrangement(곡 줄)**: 작품 4마디를 고른 마디부터 MIDI 트랙 곡 줄에 새 클립(`Track.create_midi_clip`) — 그 자리의 클립과 겹치면 **앞에서 거절**(Live가 덮어쓰지 않게) | loopback(가짜 Live) + e2e-fake · real-app 대기 |
| A6 · S4 | **Max 계산 → 우리 식(규칙 이식)**: Max 패치에서 고른 상자까지 첫 입력을 따라 이어진 실제 계산 상자(+ − × ÷ · !- · !/ · pow · scale · clip · expr($f1) · mtof · ftom · abs · sqrt, 소리 신호 ~판 포함)를 우리 식 노드로. 숫자 상자·슬라이더에서 멈춰 그것이 x. 모르는 상자·$f2·정수 계산·~ 상자는 거절 또는 주의로 말함. Max 원본은 그대로 | unit(같은 값) + e2e-fake |
| A6 · S4 반대 | **우리 식 → 새 Max 패치 창**: 같은 뜻을 확인한 것만 Max [expr] 글로(x→$f1 · ^→pow · %→fmod · clamp/mix/step/sign 풀어 씀), 시계·지난 값·상태·조건식·round는 거절. **새** 패치 창에 [flonum]→[expr]→[flonum] — 사용자 패치는 그대로 | unit(되읽어 같은 값) + loopback(가짜 Patcher) + e2e-fake · real-app 대기 |
| A5 첫 조각 | **결과 시계를 Live 재생 위치에 맞추기**(켜고 끔): Live 재생 중이면 결과 시계 = 곡 위치(박)×60/템포 + 마지막 값 뒤 지난 시간, 0.25초 넘게 어긋나면 뛰어 맞추고 작으면 조금씩. Live가 멈추면 제 빠르기 · 1초 넘게 값이 없으면 따라가지 않음. **Link 아님**(10번/초 값, 0.1초 안팎 어긋남) | unit + e2e-fake · real-app 대기 |

## ASSUMPTION
- A2 WAV: Live 12 `ClipSlot.create_audio_clip(path)` 가정(없는 Live면 "만들지 못함"으로 답함). 바깥 입력(Live 값)은 그릴 때 0.
- A3: 2초 넘게 값이 안 오면 없음(0). 매크로·오토메이션에 묶여 바꾸기는 막힌 파라미터도 **읽기**는 허용(바꾸지 않으므로).
- S1: Live 확률(probability)은 Live가 재생 때 정하므로 타격은 기대값(세기×확률). 시계는 작품 초 × 템포/60(Live 재생 위치와 맞춘 것 아님 — A5). Live 11+ `get_all_notes_extended`가 [js]에서 JSON 글로 온다고 가정, 아니면 옛 `get_notes`로 읽음(둘 다 가짜 Live로만 시험).
- `CW Bridge.amxd` 파일 틀(ampf/meta/ptch)은 Claude가 만든 것 — 진짜 Live 12에서 열리는지 확인 전. 안 열리면: Live에서 빈 Max MIDI Effect를 만들고 같은 상자를 넣는 방법으로 바꿈.
- 클립 노트 대응 규칙(16분음표 · 단조 5음 2옥타브 · 같은 음은 이어 붙임 · 세기 = 값)은 임시 — 고를 수 있게 하는 건 다음 조각.
- js 파일은 장치와 같은 폴더에서 찾는다고 가정(Max 검색 경로).

## 아직 없음(계획대로 따로 표시)
A3의 Live **오디오** 입력(분석 — 실시간 오디오 게이트와 함께) · A4 실시간 오디오 왕복(VST3 — 별도 게이트, 완성 아님) · A5 Link(박 위상 공유)·지연 실측 · 우리 그래프 → Live 파라미터 **연속 흐름**(잇기) · A7 UAT-LIVE-01.

## Philosophy fit
넓힘: Live·Max의 실제 구조와 값이 우리 작품 옆에서 같은 방식(보기·고치기·되돌리기)으로 다뤄지고, 우리 생성 계산이 Live의 실제 클립이 됨. 원본 보호: 있는 클립·값은 덮지 않음, 범위 밖은 말없이 자르지 않음. 정직: 실제 Live·Max 확인 전이라 NOT COMPLETE.

## 실앱 확인 (2026-11-07 20:05~20:30, Claude가 사용자 PC에서 화면 조작 — Windows · Ableton Live 12 Suite(12.4.7 업데이트 대기 중) · Max 9(9.2.1 업데이트 알림))
| 확인 | 결과 |
|---|---|
| CW Bridge.amxd가 Live에서 열림(Claude가 만든 파일 틀) | **됨** |
| 앱 "Ableton 실제 구조" 탭(템포·트랙·장치·Reverb·Delay·Master·클립) | **됨** |
| 작품 4마디 → Live 1번 트랙 새 MIDI 클립(노트 33개, Live 클립 화면에서 노트·세기 확인) | **됨** |
| 앱 → Live 값: Operator Tone 0.7 → 0.3(Live 노브 30%) | **됨** |
| Live → 앱: Live에서 Tone 노브를 100%로 → 앱 값 1 | **됨** |
| 그사이 Live에서 바뀐 값을 앱 실행 취소가 덮지 않음("changed in Ableton since the app saw it") | **됨** |
| 앱 실행 취소: Tone 0.5 → 되돌리기 → 1 | **됨** |
| Max 패치 열기 → 앱 "Max 실제 구조"(물체·연결선·값) | **됨(고친 뒤)** |
| 앱 → Max: freq 220 → 330 · 실행 취소 → 220 | **됨** |
| 노트 하나(장치 MIDI out) · 소리 세기 값 · Live 재생 위치 · 재시작/세트 다시 열기 | 못 해 봄 |

### 실앱에서 찾아 고친 것
1. **PD-07·08 때 PC에 넣은 앱 업데이트가 빈 화면** — 빌드를 `--base ./` 없이 해서 파일 경로가 틀렸음. 고친 판 배포(이전 두 판은 PC에서 안 열렸음 — 정직하게 기록).
2. Live 장치가 Max 포트(7424)로 붙음 — Node for Max는 상자 인자를 `process.argv[2]`에 두지 않음 → 짝 [js]가 `port`로 알려 주고 붙기 전까지 다시 알림.
3. Max 연결선이 안 보임 — `patchcords`의 `srcobject`는 매번 새 감싸개라 `===`로 못 찾음 → 종류+자리로 찾음.
4. Max가 2초마다 다시 붙음 — Live가 지운 장치를 되돌리기용으로 살려 두어 옛 장치가 Max 포트로 붙고 Max 패치와 서로 끊음(ping-pong). → 인사에 `role`(live/max)을 넣고 포트마다 맞는 프로그램만 받음. 끊을 때 이유를 앱 알림으로(조용히 끊지 않음).
5. 자잘: Max를 끌 때 "저장할까요?"가 뜸 — 앱이 숫자 상자 값을 바꿔 패치가 바뀐 것으로 표시됨(원본 보호 위해 "저장 안 함"을 고름 — 안내 필요).
