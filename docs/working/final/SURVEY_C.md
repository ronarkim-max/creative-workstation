# FINAL-COMPLETION 전수조사 — C. 음악 제작 시스템 (2026-11-26)

조사: 조사 에이전트 C(Claude) · 브랜치 `claude/ui-r5` HEAD `d7d715f3` · 제품 코드·문서는 고치지 않음(이 파일만 씀).
방법: 문서 주장 → 코드에서 해당 함수 찾아 읽기 → 관련 단위 시험 실행 → **"한 곡을 만든다"고 가정한 시험 실행 4개**(저장소 밖 일회용 vitest, `/home/claude/survey-c-scratch/c.test.ts` 판들 · 결과 `out*.json`).
돌린 시험: `vitest run src/loop/music- src/loop/pd src/app/pd- src/app/sched-audio src/app/music- src/app/audio-engine src/loop/seq src/loop/stime src/worklets` → **41파일 370개 통과**(226 s). 전체 check는 안 돌림(지시).
주의: VM은 2코어이고 다른 조사 에이전트 넷이 같이 돌아서 **시간 수치는 거칠다**(상대 비교로만 쓸 것).

읽은 원문(READ-STAGE-01): FINAL_COMPLETION_DIRECTIVE.txt 전문 · SURVEY_COMMON.md 전문 · AGENTS.md·CLAUDE.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY · CONTINUOUS_CREATIVE_DESIGN_CHARTER 전문 · CORE_REMAINING_DEV_GUIDE 전문 · CORE_GUIDE_STATUS 1·P0-01·P0-02·P1-07·P2-10절 · DECISION_REQUESTS 11-23~11-26절 전문 · HANDOFF_20261126_0915 · USER_ACTION_QUEUE 31·32·34·35·36·38·39·53·64·75·77·102줄 · PD_MCP_PORT_STATUS 전문 · PD_ENGINE_RUN 1·2절 · ART_INTERPLAY 1·2절 · MUSIC_V1 모듈·결정 절 · CURRENT_STATE SOAK-01·DEN-01·PD-OUT 절 · 스킬 `.claude/skills/pure-data/SKILL.md`·`max-msp-reference/SKILL.md`(기준으로 씀 — "들을 수 없으니 렌더해서 수치로", "로드됐다고 된 게 아님").
코드: `model/music.ts`·`music-seqtypes.ts`·`music-arr-check.ts`·`music-pd.ts`·`music-edit.ts`·`timeline.ts` · `loop/music-render.ts`·`music-player.ts`·`music-plan-clip.ts`·`music-graph.ts`·`midi-file.ts`·`ai-music-ops.ts`·`music-samples.ts`·`music-wav.ts` · `worklets/pd-kernel.ts`·`music-dsp.ts`(일부) · `app/music-editor.tsx`(내보내기)·`music-transport.ts`·`seq-out-run.ts`·`blend-link-run.ts`·`pd-panel.tsx`·`midi-device.ts` · `desktop/connections-seq.cjs`·`ai-mcp-app.cjs` · `tools/pd-engine.test.ts`.

---

## 1. 영역 요약

- **지금 실제로 되는 것:** 스텝(확률·조건·연타·락·Fill)·MIDI 클립·끝없는 편곡 클립·CV 레인으로 패턴과 곡 꼴을 짓고, 체인 모듈 22종·Chassis식 랙·Cardinal(VCV 36종)·앱 안 Pd(0.56.5 + cyclone/ELSE 569 클래스) 네 엔진으로 소리를 내며, 실시간 = WAV 비트 같음·리미터·LUFS·디더까지 있다. 시퀀서 박·음이 TD·Max·Blender로 나가고(INTERPLAY에서 PC 진짜 TD 확인), Blender 잰 값·TD 값이 소리 값을 바꾼다. Pd는 MCP 35도구·자동 DSP 검사·Max→Pd 옮기기·External 짓기(PC 확인)까지 있다.
- **증거 등급:** 거의 모두 단위·VM 진짜 엔진(libpd wasm·Electron·bpy) 수준. PC에서 확인된 것은 '음악 v1 재생(청취 빼고)'·'20분 놓침 0'·'INTERPLAY 시퀀서→TD'·'Pd LUFS 표시' 정도. **귀로 들은 확인은 0건**(요청표 39·75·77·102 모두 대기).
- **가장 큰 구멍 1 — 곡을 끝까지 만들어 가져갈 수 없다:** 가져온 WAV 샘플은 작품에 안 담겨 다시 열면 소리가 사라지고(C-11), 오디오 트랙·녹음·라이브 연주 입력이 없고(C-03·C-12), 내보내기는 화면 줄에서 동기로 돌아 3분 곡에 UI가 수십 초 멈추며(C-17 · VM 50.7 s), 스템도 없다(C-18).
- **가장 큰 구멍 2 — 시청각 상호작용 작품을 '들은 그대로' 남길 수 없다:** WAV 내보내기에는 Blender→소리·TD→Pd 같은 실시간 연결 값이 안 들어가고(C-19, 코드에 ASSUMPTION PD-LINK-LIVE), 마스터 실시간 녹음도 없다. 그리고 체인·랙·Cardinal 트랙의 **실제 소리(크기·스펙트럼)를 영상 쪽으로 보낼 길이 없다**(Pd `[env~]→[s cw_out_]`만 — C-42). 시퀀서 출력 → Pd는 화면에 고를 수 있으나 '결합 대기'로 안 나간다(C-39).
- **가장 큰 구멍 3 — Pd가 '전문가용'에 못 미친다:** Pd 트랙은 단음(화음 [60,64,67] → 67만, `[clone]` 생성 실패 — C-30), 음 시작이 64프레임 블록 경계로 밀림(6000→6016·18000→18048 — C-31, 기존 시험은 64 배수 프레임만 봐서 못 잡음), 편집은 FUDI 글 + 읽기 구조뿐(그림 편집·하위 패치 짓기·.pd 가져오기/내보내기·사용자 PC Pd 0.57 GUI와 왕복 없음 — C-32·C-33), 그리고 Pd 패치를 바꿀 때 wasm 인스턴스를 **오디오 스레드에서** 다시 만든다(VM 7~61 ms/회 vs 블록 예산 2.67 ms — C-24).

## 2. 항목표

판정: 완료·검증됨 / 구현 완료·검증 필요 / 부분 구현 / 결함 있음 / 미구현 / 사용자 결정·실기기 필요 / 차세대. 등급: 단위 · 가짜 연결 · 실제 엔진(VM) · 실제 Windows(PC) · 실제 사용자 경험.

### 2-1 시퀀서·편곡·시간

| ID | 항목 | 원천 | 판정 | 근거(코드·시험·증거) | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| C-01 | 스텝 시퀀서(트랙별 길이·분할·강세·게이트·이음·연타·오프셋·확률·조건·Fill·락) | MUSIC-V1 · #104 · 가이드 07 | 구현 완료·검증 필요 | `model/music.ts` Step · `loop/music-plan.ts` · 시험 music-plan/music-player/seq-types(이번 실행 통과) · 요청표 34①(PC 재생, 청취 빼고) | 단위 + e2e + PC(재생만) | 귀로 박 고름·재생 중 편집 확인(요청표 34②) | S | 사용자 청취 |
| C-02 | MIDI 클립·피아노롤·퀀타이즈·SMF 읽기/쓰기 | SEQ-TYPES-01 | 구현 완료·검증 필요 | `music-seqtypes.ts` · `loop/midi-file.ts`(쓰기 = 형식 0·한 클립·4/4·첫 템포만, 읽기 = 템포 바뀜 무시) · `music-piano-roll.tsx` | 단위 + e2e | SMF에 편곡 전체(여러 트랙·템포 지도) 쓰기 없음 — 다른 DAW로 곡을 넘길 때 막힘 | M | — |
| C-03 | **라이브 연주 입력(MIDI 음·컴퓨터 건반)과 음 녹음** | 가이드 07 "실제 음악 제작" · 지시 C | 미구현 | `app/midi-device.ts:28` `parseCc`만 — 음 켬(0x90)을 아무 데서도 안 받음 · 피아노롤에 녹음 없음 | 코드 확인 | MIDI 음 입력 → 선택 트랙 악기 실시간 발음 + 클립/편곡에 기록(퀀타이즈 선택) | M | 사용자 MIDI 장치(요청표 53) |
| C-04 | 편곡 클립(끝없는 시간줄·되풀이 구간·여러 클립 옮기기/복제) | ARRANGE-01~3 | 구현 완료·검증 필요 | `model/music-arrange*.ts` · `ARR_MAX_TICK` 40억 틱 · e2e music-arrange | 단위 + e2e | 귀로 확인(요청표 75·77) | S | 사용자 |
| C-05 | **박자(4/4 밖)** | 지시 C · CW-302(beatsPerBar) | 결함 있음 | 음악 엔진·편곡·내보내기·SMF가 `TICKS_PER_BAR = 4박` 고정(`model/music.ts`, `barBeat` in music-arrange.ts:251) — 월드 타임라인은 `beatsPerBar 1..32`(`model/timeline.ts`)라 3/4·7/8 작품에서 편곡 마디 번호와 월드 마디 번호가 어긋남. `ai-music-ops.ts:170`도 beatsPerBar 4 고정 | 코드 확인 | 편곡 격자·마디 표시·내보내기 마디·SMF 박자 메타가 작품 박자를 따름(엔진 틱은 그대로) | M | — |
| C-06 | 템포 지도(바뀜) | CW-302 S2 · STIME-01 | 부분 구현 | 계단 바뀜만(`tempoAtTick`) — 가속·감속(램프) 없음 · 재생기·Pd 시계·월드 같은 지도(stime.test 9) | 단위 | 템포 램프(선형/곡선) — 전자음악 빌드업·리타르단도 | M | — |
| C-07 | 전역 스윙·그루브 | 지시 C(실제 제작) | 미구현 | 스텝마다 offset·트랙 offset만 · 스윙은 랙 clavier 아르페지오 안에만(`music-rack-defs-d.ts:88`) · `loop/groove.ts`는 Live 노트 분석(다른 기능) | 코드 확인 | 트랙/작품 스윙(16분·8분, %) — 계획기 한 곳 | S | — |
| C-08 | 샘플 단위 시간 묶기(되풀이 이음매·템포 경계) | STIME-01 | 구현 완료·검증 필요 | `loop/stime.test.ts` 9 · e2e stime-loop | 단위 + e2e | PC 귀로(CORE_GUIDE P0-02) | S | 사용자 |
| C-09 | '다음 박에' 샘플 정확 길(sched-audio) | TIME-01 · 요청표 31 | 사용자 결정·실기기 필요 | `app/sched-audio.ts` 기본 꺼짐 | 단위 + e2e(sched-worklet) | 요청표 32 PC 측정 뒤 기본 켜기 결정 | S | PC·사용자 |

### 2-2 소리 엔진·모듈

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| C-10 | 체인 모듈 22종(음원 5 · 음표 효과 8 · 조절 4 · 소리 효과 5) | MUSIC-V1 | 구현 완료·검증 필요 | `model/music-modules.ts` · music-modules.test | 단위 | 체인에 EQ·컴프레서·코러스류 없음(필터 3모드·드라이브·딜레이·리버브만) — 믹스 단계에서 막힘 | M | — |
| C-11 | **가져온 샘플이 작품에 안 담김** | MUSIC-V1 결정 7 | 결함 있음 | `model/music.ts:120` "소리 자체는 이 앱 세션 보관" · `app/music-transport.ts:39` `sessionSamples = new Map` · 다시 열면 "샘플 파일 없음 — 다시 연결"(`music-editor.tsx:198`) · 브라우저 형식 때 결정이 데스크톱에도 그대로 | 코드 확인 | 데스크톱: 작품 옆 자산 폴더(sha256 이름) 또는 작품 묶음 파일에 PCM 저장 · 다시 열면 자동 연결 · 원본 파일은 건드리지 않음. 저장 형식이 바뀌므로 사용자 확인 권장(되돌리기 비쌈 여부 판단) | M | 형식 결정 |
| C-12 | **오디오 트랙(파일을 시간줄에)·녹음·늘이기** | 지시 C | 미구현 | 모델에 오디오 클립 형식 없음 · 랙 sortie "녹음·파일 저장은 미구현"(`music-rack-defs-e.ts:32`) · 마이크는 그래프 입력 노드(MIC-INPUT-01)일 뿐 녹음 없음(원본 저장 금지 결정 R3-Q1) | 코드 확인 | 오디오 클립 트랙(가져온 WAV·리샘플 결과) · 녹음은 R3-Q1(원본 오디오 저장·전송 안 함)과 부딪힘 → 사용자 결정 | L | 사용자 결정(녹음) |
| C-13 | Chassis식 랙(모듈 38종 — implemented/partial/planned 섞임) | MUSIC-RACK · #105 | 부분 구현 | `model/music-rack-defs*.ts` status 칸(예: presse partial · envoi partial · bac planned) · 랙 UI 개편 진행(요청표 64) | 단위 | partial·planned 목록 정리 · 레퍼런스 실측(요청표 38 사용자 PC 앱) | L | 사용자(38·64) |
| C-14 | Cardinal(VCV 36종 wasm) 트랙 | CARDINAL-01/RACK-01 | 구현 완료·검증 필요 | `worklets/cardinal-*` · tools/cardinal-*.test | 단위 + VM | PC 청취·부하 | M | PC |
| C-15 | 앱 안 Pd 트랙(libpd wasm, cyclone·ELSE 함께) | PD-LITE-01 · PD-LIBS-01 | 구현 완료·검증 필요 | `worklets/pd-kernel.ts` · `tools/pd-engine.test.ts` · 이번 탐침: hsl·tgl·vline~·expr~·rfft~·bob~·sigmund~·cycle~·bl.saw~ 만들어짐 | 단위(진짜 wasm) + VM Electron + PC(LUFS 표시) | 아래 C-30~C-34 한계 | — | — |
| C-16 | DSP 품질(실시간=WAV 비트 같음·ADAA·PolyBLEP·FM 피드백·리미터·LUFS·디더) | MUSIC-PRO 1~9 · #106 | 구현 완료·검증 필요 | `MUSIC_PRO_IMPLEMENTATION_20261115.md` 측정 · music-osc-aa/drive-aa/fm-fb/dither/parity 시험(이번 통과) | 단위 | 귀로(요청표 39) | S | 사용자 |
| C-17 | 지퍼·비정규 수 대책 | ZIP-01 · DEN-01 | 부분 구현 | DEN-01·ZIP-01은 체인 효과·마스터만(`worklets/music-fx.ts`) — `worklets/rack/*`·Cardinal·악기 안 값에는 flush·스무딩 없음(grep 0건) · CS DEN-01 '대가·한계' 스스로 적음 | 단위 | 랙 공명 모듈(frappe·corde)·악기 값에 같은 처리 · 침묵 뒤 CPU 재기 | M | — |

### 2-3 믹스·자동화·내보내기

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| C-18 | 믹서 | MUSIC-V1 | 부분 구현 | 트랙마다 gain·pan·센드 **하나** · 리턴 버스 하나 · 마스터 = gain·클립·리미터뿐(`MusicMaster`) · 그룹/버스·여러 센드·마스터 효과 체인 없음 | 코드 확인 | 버스(그룹) 트랙·센드 여럿·마스터 체인(기존 모듈 재사용) | M | — |
| C-19 | **자동화 범위** | SEQ-TYPES-01 · 가이드 07 | 부분 구현 | CV 레인 → `lock` 사건 → **체인 모듈 값만**(`music-plan-clip.ts:63` laneRange · `music-dsp.ts` Mod.lock) · 믹서 gain/pan/send·마스터·랙 노브·Cardinal 값·Pd `[r]`은 레인으로 못 움직임(랙 버스는 pitch/gate/vel/trig/clock 5개) | 코드 확인 | 레인 과녁을 믹서·마스터·랙·Pd receive로 넓힘(같은 lock 길) | M | — |
| C-20 | 사이드체인(follower 덕킹) | MUSIC-V1 MOD | 구현 완료·검증 필요 | music-modules.test '사이드체인 덕킹' | 단위 | — | S | — |
| C-21 | WAV 내보내기(16·24·32f·디더·이벤트 JSON·LUFS) | MUSIC-V1 · PRO-6 | 구현 완료·검증 필요 | `music-editor.tsx` exportWav · music-wav/render 시험 | 단위 + e2e | DAW에서 열기(요청표 39④) | S | 사용자 |
| C-22 | **내보내기가 화면 줄에서 동기로 돎** | 지시 E·H | 결함 있음 | `music-editor.tsx:178` `renderMusic(...)` 직접 호출(Worker·진행·취소 없음). 이번 측정: 8트랙(기본 프리셋)·64마디 120 s → 79.5 s(첫 판, JIT 차가움), 96마디 180 s → **50.7 s**; supersaw 트랙 하나 30 s → 7.6 s(FM 베이스 1.0 s) | VM 측정(거침) | Worker로 그리기 + 진행 표시·취소(같은 renderMusic — 결과 바이트 같음 시험) | M | — |
| C-23 | 스템(트랙별) 내보내기 | 지시 C | 미구현 | exportWav는 스테레오 믹스 하나 | 코드 확인 | 트랙/버스별 WAV(같은 렌더러 솔로 반복 또는 다중 출력) | S | C-22 |
| C-24 | **들은 그대로 남기기(실시간 연결 값 포함·마스터 녹음)** | 지시 C·5절(상호작용 작품) | 미구현 | WAV에 blendLinkRun 덮어쓰기 안 들어감(`exportWav`는 `playMusic`만 — `play`는 `blendLinkRun.perform`) · Pd 링크는 "WAV 내보내기에는 안 들어감 — ASSUMPTION PD-LINK-LIVE"(`blend-link-run.ts:198`) · MediaRecorder·마스터 탭 녹음 없음 | 코드 확인 | ① 실시간 마스터를 처리기에서 받아 WAV로(녹음 = 작품 출력, 마이크 아님) ② 또는 연결 값 기록 → 오프라인 다시 그리기 | M | — |

### 2-4 실시간 안정성

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| C-25 | AudioWorklet 음악 엔진(놓침·늦음·넘침 보고) | MUSIC-V1·PRO-3 | 구현 완료·검증 필요 | cw-music 처리기 · music-rt-safety.test · PC 20분 놓침 0(청취 아님) | 단위 + PC(수치) | xrun·장치 분리(요청표 32·53) | S | PC·사용자 |
| C-26 | **Pd·Cardinal 그래프 교체를 오디오 스레드에서 함** | 지시 E(오디오 끊김) | 결함 있음(실기기 확인 필요) | `worklets/pd-kernel.ts` build → `new WebAssembly.Instance` + `pde_init` + 패치 전체 fudi가 처리기 메시지 처리(`cw-music.ts:50`→`music-dsp.ts:148`) 안에서 동기. 이번 측정: Pd 기본 패치 한 번 짓기 **7~61 ms**(8회) vs 128프레임 블록 2.67 ms. 이어 붙이기(MCP 한 줄씩)만 빠른 길 — 사람이 글을 고치거나 실행 취소하면 전체 다시 짓기 | VM 측정 | 인스턴스를 처리기 밖(메인/Worker)에서 미리 만들어 넘기거나 처리기 안에서 두 벌 교차(앞 것 소리 유지) · PC에서 재생 중 Pd 글 고칠 때 xrun 재기 | M | PC 확인 |
| C-27 | 음악 부하 한계(16트랙·64보이스·supersaw 여럿) | 요청표 35·34③ | 사용자 결정·실기기 필요 | 위 측정: supersaw 한 트랙이 FM보다 ~7배 무거움(VM) · 16트랙 장시간 p95/p99 미측정 | VM 측정(거침) | PC에서 트랙 8·16 부하 표 | S | PC |
| C-28 | 장시간 구동(SOAK) | SOAK-01 · 가이드 04 | 구현 완료·검증 필요 | 틀·VM 3분 판·Electron 1분 판 · 찾아 고친 SOAK-NOTE-TEXT-01 · PC 60분 판 기록 없음(evidence에 soak 없음) | 단위 + VM | PC 60분 판(CS SOAK-01 '켜는 법') | S | PC |

### 2-5 Pure Data 전문 활용·세부 편집

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| C-30 | **Pd 트랙이 단음** | 지시 C(Pd 전문 활용) | 결함 있음(설계 한계) | `pd-kernel.ts` noteOn: `noteId` 하나 · cw_pitch/cw_vel/cw_gate 수 하나씩 · 이번 시험: 화음 [60,64,67] → `[r cw_pitch]` 값 **67만 남음** · `[clone voice 4]` 만들기 실패(추상화 파일 없음 — WASI `path_open` NOSYS) | 실제 엔진(wasm) | 보이스 번호를 붙여 보냄(`cw_note voice pitch vel` 리스트 + 앱이 보이스 배정) — 리스트 받기도 필요(C-34) · 앱 안 추상화(작품 안 하위 글)를 [clone]에 | M | C-32 |
| C-31 | **Pd 음 시작이 64프레임 블록 경계로 밀림** | 가이드 02 "샘플 단위" | 결함 있음(작음) | `pdKernel.process`가 64프레임을 미리 그려 둠 → 블록 중간 음은 다음 블록부터. 이번 시험(120 BPM 16분): 6000→**6016** · 18000→**18048** · 30000→30016(최대 63프레임 = 1.3 ms). 다른 엔진 트랙은 샘플 정확 → Pd 트랙만 플램. 기존 `pd-engine.test.ts`는 '사건 도착 프레임 = 목표'만 보고 음은 64 배수 프레임(0·24000·48000·72000)에만 둬서 **못 잡음**(시험 등급 문제) | 실제 엔진(wasm) | 전체를 64프레임 늦추는 정렬(지연 보고) 또는 블록 안 오프셋을 함께 보내 `[vline~]`이 쓰게 · 64 배수 아닌 음 시험 추가 | S | — |
| C-32 | Pd 세부 편집 화면 | PD-LITE · PD-INTEG | 부분 구현 | `app/pd-panel.tsx`: FUDI 글 고치기 + 진짜 Pd 구조(상자·선·못 만든 상자) + 글↔구조 선택 맞춤 + [r]에 값 보내기. **없는 것:** 끌어 놓기·선 긋기 그림 편집, 숫자 상자·슬라이더를 화면에서 만지기, 하위 패치 짓기(09:15 질문 5 — '새 기능', 기록만), 추상화, 파일 읽기(`soundfiler`·`readsf~`는 만들어지나 파일 없음 → 샘플을 Pd 배열에 못 넣음) | 코드 + 실제 엔진 탐침 | 하위 패치 짓기(새 기능 — 사용자 결정) · 그림 편집(새 화면 — FIX-OR-FEATURE) · 앱 샘플 → Pd 배열 다리(soundfiler 대신 앱이 배열 채움) | L | 사용자 결정 |
| C-33 | **.pd 파일 가져오기/내보내기 · 사용자 PC Pd 0.57 GUI와 왕복** | 지시 C "세부 편집" · 가이드 01 "외부에서 직접 고친 것" | 미구현 | 앱 Pd 트랙에 `#N canvas` 읽기/쓰기 없음(grep 0건 — 변환은 Max→FUDI 상자 `pd-port-box.tsx`만) · pd MCP의 `pd_export_pd`는 pd-serve 쪽 | 코드 확인 | Pd 트랙 ↔ .pd(하위 패치·배열 포함) · '바깥 Pd에서 열기 → 고친 파일 받아들이기'(EXT-EDIT-IN-01 Blender 길과 같은 꼴) | M | — |
| C-34 | Pd 글 다시 짓기·값 받기 손실 | PD-ATOM · PD-OUT | 부분 구현 | `graphToFudi`: floatatom 설정 버림(ASSUMPTION PD-ATOM), 다시 못 짓는 상자는 자리 글로 · 원소 여럿 list(`[pack]`·다채널 `snapshot~`)는 앱이 안 받음(CS PD-OUT '남은 것') | 단위 | atom 설정 보존 · list 받기(이름당 여러 값) | S | — |
| C-35 | Pd MCP(35도구)·CLI·Code Mode 공통 층(runTx·되돌리기·CAS) | PD-MCP-PORT-01 | 구현 완료·검증 필요 | `desktop/pd-mcp-server.cjs`·`patch-control*.cjs`·`pd-app-tx.cjs` · PORT_STATUS 1·5·6 | 실제 엔진(VM pd-serve) | **Windows에 pd-serve 없음**(앱 wasm 길로 물러남 — 신호→제어 규칙 못 봄) · Claude Code에 실제로 붙여 쓴 확인 없음 · PD-RESYNC는 됨 | M | PC |
| C-36 | 자동 DSP 검사(pd_render_check·의도 검사기 8종) | PD-MCP 7 | 완료·검증됨 | `app/tools/pd-dsptest*` 시험 22 · PC Windows Pd 0.57 wintest 4/4 | 실제 엔진 + PC | AI가 고치는 루프(자동 고침)는 없음 | S | — |
| C-37 | Max→Pd 옮기기(maxpat2pd·의미 계약·AIX-1 칸) | PD-MCP 5 · AIX-1 · SIG-OUTLET | 구현 완료·검증 필요 | `integrations/pd-port/maxpat2pd.py` · convert-check 17/17 · SIG-OUTLET 고침(실제 Pd) | 실제 엔진(VM) | 하위 패치 있는 Max 패치는 앱 Pd로 다 못 옮김(C-32) · Windows 배포본 Python 길(ASSUMPTION AIX1-PY) PC 확인 | M | PC |
| C-38 | AI가 새 Pd External 짓기(6E) | PD-EXT-GEN | 부분 구현 | PC zig로 짓기·Pd 0.57 소리 판정 pass · 승인은 터미널 `ext-approve.cjs`(앱 단추 없음 — ASSUMPTION PD-EXT-APPROVE-UI) · 앱 wasm 다시 짓기는 사람 손(PD-EXT-WASM-MANUAL) · 템플릿은 한 샘플/수 하나 꼴로 좁힘 | 실제 엔진 + PC | 승인 화면(FIX-OR-FEATURE) · 블록 단위 템플릿 넓힐지(결정) | M | 사용자 결정 |

### 2-6 다른 매체와의 연결

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| C-40 | 시퀀서 출력 → TD·Max(OSC)·앱 안 Blender | SEQ-OUT-01 | 부분 구현 | `app/seq-out-run.ts` · PC 진짜 TD가 pulse·note 받음(INTERPLAY ④ `td_log_*.csv`) · **10 ms `setInterval`(화면 줄)** 로 보냄 → 화면이 바쁘면 흔들림 · 시간표(OSC time tag) 없이 앞당김(LAT-COMP)만 | PC(TD) + 단위 | 보내기 계산을 처리기 시계/Worker로 · 받는 쪽 예약용 시각 붙이기 | M | — |
| C-41 | **시퀀서 출력 → Pd** | SEQ-OUT-01 | 미구현(정직 표시) | 화면이 Pd를 고르게 함(`music-seq-extras.tsx:115`) · 데스크톱 `connections-seq.cjs:52` `'no-adapter'` · `registerSeqAdapter('pd')` 부르는 곳 0 · 화면 "Pd: 결합 대기" | 코드 확인 | 앱 안 Pd 트랙 `[r cw_seq_…]`로(같은 처리기 — 샘플 정확) + 바깥 Pd FUDI UDP | S | — |
| C-42 | **음악의 실제 소리 특징(크기·스펙트럼) → 영상·3D** | 가이드 07 "음악 신호를 영상·3D에" | 미구현 | 나가는 것은 사건 값(gate·pitch·vel·note·lane · Blender step-envelope)뿐 · 트랙 미터(`MusicReport.meters`)는 화면 표시만(`rack-graphs.tsx:148`) · INTERPLAY ②는 Pd `[env~]→[s cw_out_level]`로만 해냄 | 코드 확인 | 트랙/마스터 RMS·밴드 에너지·온셋을 처리기에서 계산해 기존 잇기·그물의 원천으로(Pd 출력과 같은 자리) | M | — |
| C-43 | 3D·TD → 소리(Blender 잰 값 → 체인 값·Pd [r] · TD → Pd [r cw_td_]) | BLEND-LINK · TD-BACK · INTERPLAY ① | 구현 완료·검증 필요 | `blend-link-run.ts` onMusic · INTERPLAY ① VM 진짜(면적 99값 → Pd 86값) · PC 재생 소리만 | 실제 엔진(VM) + PC(부분) | PC에서 값 확인(요청표 80·92) · 체인 값 덮어쓰기는 `musicTransport.update`(그래프 교체) 길 — 사건 시각 없음 | S | PC |
| C-44 | 음악 모듈을 작품 그래프(구조 보기·뜯기·이식)에 | 요청표 36 · PR #107 | 사용자 결정·실기기 필요 | 하나로 보기에 트랙은 pseudo 노드(`one-graph.ts:222`)·Pd 상자는 노드 · 체인/랙 모듈은 노드 아님 · **PR #107 MUSIC-STRUCT-01(Draft, `claude/music-structure-link`) 11-16 뒤 멈춤 · ui-r5에 안 합쳐짐**(where.ts '커밋 없음') | 코드 + GitHub | 요청표 36 결정(① 읽기 전용 노드 권장) → #107을 지금 판에 다시 맞추거나 닫기 | M | 사용자 결정 |

### 2-7 AI와 음악

| ID | 항목 | 원천 | 판정 | 근거 | 증거 등급 | 남은 일 | 크기 | 의존 |
|---|---|---|---|---|---|---|---|---|
| C-45 | AI 음악 짓기 범위(`app_music`) | ARRANGE-2 · CMO-CAND | 부분 구현 | `loop/ai-music-ops.ts` ops = bpm·track(프리셋)·pattern·clip·move·resize·remove·loop·rename·shift·dup — **모듈 넣기·값·락·레인·믹서·마스터·랙·Cardinal은 AI가 못 고침**(Pd는 pd 도구로 됨). Code Mode 후보에 music은 들어감(CMO-CAND) | 단위 + 가짜 모델 | 소리 설계·믹스 ops(사람 편집 함수 그대로 — insertModule·setModuleParam·updateLane·updateTrack mix) | M | — |
| C-46 | AI가 자기가 만든 음악을 듣고 재기 | 가이드 05 "직접 평가하고 개선" | 미구현(Pd 빼고) | AI 도구에 음악 렌더·LUFS·스펙트럼 읽기 없음(desktop에서 renderMusic 부르는 곳 0) · Pd만 `pd_render_check` | 코드 확인 | `app_music_listen`(구간 렌더 → 수치 보고: LUFS·트루피크·스펙트럼 띠·온셋·무음 — pure-data 스킬의 '렌더해서 수치로' 원칙) | S | C-22 |

## 3. 결함 목록(재현 방법)

1. **D-C1 샘플 사라짐(C-11):** 음악 → 샘플러 트랙 → 'WAV 가져오기' → 작품 저장 → 앱 닫고 다시 켜 열기 → 트랙 경고 "샘플 파일 없음: … — 체인에서 다시 연결", 재생 시 그 트랙 무음(`music-transport.ts:207` missing). 원인: PCM이 `sessionSamples` Map에만.
2. **D-C2 내보내기 UI 멈춤(C-22):** 8트랙 이상 · 편곡 3분 → '⋯ → WAV' → 끝날 때까지 화면 반응 없음. VM 재현: 일회용 시험에서 `renderMusic(m, {range: 0..96마디})` 50.7 s.
3. **D-C3 Pd 단음(C-30):** Pd 트랙(`r cw_pitch → sig~ → dac~`) 스텝 0에 pitches [60,64,67] → 렌더 L[1000]=L[5000]=67. 화음 셋 중 하나만.
4. **D-C4 Pd 음 시작 밀림(C-31):** Pd 트랙(`r cw_gate → sig~ → dac~`), 120 BPM 1/16, 스텝 1·3·5 켬 → 첫 0 아닌 표본 6016·18048·30016(기대 6000·18000·30000). 기존 시험이 못 잡는 이유: 음을 64 배수 프레임에만 둠.
5. **D-C5 Pd 다시 짓기 오디오 스레드 정지(C-26, 실기기 확인 필요):** 재생 중 Pd 패치 글을 앞부분부터 고치거나 실행 취소 → 처리기 안에서 wasm 인스턴스 새로 만듦(VM 7~61 ms). PC에서 재생 중 고쳐 xrun·딸깍 확인 필요.
6. **D-C6 박자 어긋남(C-05):** 월드 타임라인 beatsPerBar 3 → 월드 마디 표시 `barBeatText(beats,3)`와 편곡 `barBeat`(4박)이 다른 마디 번호 · 내보내기 마디 수도 4/4 기준.
7. **D-C7 시퀀서 출력 Pd(C-41):** 출력 칸에서 앱 = Pure Data로 더함 → 재생 → 'Pd: 결합 대기', 보낸 수 0(데스크톱 'no-adapter'). 정직하게 표시되지만 고를 수 있는 기능이 안 됨.
8. **D-C8 들은 것 ≠ 내보낸 것(C-24):** INTERPLAY처럼 Blender 면적 → Pd [r cw_area] 작품 → 재생(소리가 면적 따라 바뀜) → WAV 내보내기 → 연결 값 없는 고정 소리.
9. (시험 등급) `tools/pd-engine.test.ts` '음 켜기 = 목표 프레임'은 사건 전달만 확인 — 들리는 시작은 확인 안 함(D-C4).
10. (위험·미확인) 랙·Cardinal·악기 내부 비정규 수(C-17) — DEN-01이 덮지 않음. 침묵 120초 뒤 CPU 재기로 확인 가능(DEN-01과 같은 방법).

## 4. 완성을 위해 바로 개발할 일 순위 10

| 순 | 일 | 왜(창작 가능성·철학) | 겹치는 핵심 파일 |
|---|---|---|---|
| 1 | **샘플을 작품과 함께 저장·자동 다시 연결**(C-11) | 자기 소리 재료로 곡을 만들고 다음 날 이어 가는 가장 기본 행위가 지금 깨짐 — 원본 보호·이어서 작업(F)과 직결 | `model/music.ts`(MusicAsset 형식) · 저장 길(desktop) — **형식 바뀜: 사용자 확인 권장** |
| 2 | **들은 그대로 남기기**: 처리기 마스터 녹음 → WAV(C-24) | 상호작용·실시간 작품의 결과를 보존할 유일한 길 — 매체가 서로 바꾸는 소리를 '작품'으로 꺼냄 | `worklets/cw-music.ts` · `app/music-transport.ts` |
| 3 | **내보내기를 Worker로 + 진행·취소 + 스템**(C-22·C-23) | 긴 곡·여러 트랙에서 UI가 멎지 않게(H·E) · 스템은 다른 도구로 넘겨 더 다듬는 자유 | `app/music-editor.tsx` · `loop/music-render.ts`(그대로 재사용) |
| 4 | **Pd 그래프 교체를 오디오 스레드 밖으로**(C-26) | 재생 중 Pd를 뜯어고치는 실험이 소리를 깨지 않게 — 급진 실험의 실시간성 | `worklets/pd-kernel.ts` · `worklets/music-dsp.ts`(graph) — **C-30·C-31과 같은 파일: 한 에이전트가** |
| 5 | **Pd 다음·샘플 정확 음·보이스**(C-30·C-31·C-34 list) | Pd를 단음 신스가 아닌 전문 악기·화음·폴리로 — 다른 엔진 트랙과 박이 맞음 | `worklets/pd-kernel.ts` · `model/music-pd.ts` |
| 6 | **소리 특징 → 영상·3D 원천**(트랙/마스터 RMS·밴드·온셋, C-42) + **시퀀서 출력 → Pd**(C-41) | 매체 동등·양방향: 지금은 Pd를 거쳐야만 '소리'가 그림을 움직임 | `worklets/cw-music.ts` 보고 · 잇기·그물 원천(`model/links.ts`·mesh) · `desktop/connections-seq.cjs` |
| 7 | **라이브 연주 입력·녹음(MIDI 음·건반)**(C-03) | 손으로 연주해 재료를 만드는 기본 창작 행위 — 직접 조작의 정밀성 | `app/midi-device.ts` · `loop/midi-input.ts` · 피아노롤 |
| 8 | **자동화·믹스 넓히기**: 레인 과녁 = 믹서·마스터·랙·Pd receive · 버스·센드 여럿·마스터 체인(C-18·C-19) | 곡의 시간 변화(빌드업·브레이크)를 어떤 값에도 — 고정 enum으로 닫지 않음(열린 창작) | `model/music-seqtypes.ts`(LaneParam) · `loop/music-plan-clip.ts` · `worklets/music-dsp.ts` — **4·5와 dsp 파일 겹침** |
| 9 | **.pd 가져오기/내보내기 + 바깥 Pd에서 고친 것 받아들이기**(C-33) | Pd 숙련자가 익숙한 GUI로 세부 편집하고 다시 작품으로 — '외부에서 직접 고친 것 반영'(가이드 01) | `model/music-pd.ts` · `app/pd-panel.tsx` · desktop |
| 10 | **AI 소리 설계·믹스 ops + 듣기 도구**(C-45·C-46) | AI가 만든 것을 스스로 재고 고치는 순환(가이드 05) — 결과만이 아니라 체인·값까지 AI와 사람이 같은 함수로 | `loop/ai-music-ops.ts` · `desktop/ai-mcp-app.cjs` |

덧: 박자(C-05)·스윙(C-07)·템포 램프(C-06)는 작고 같은 계획기 파일(`loop/music-plan.ts`)이라 한 묶음(S~M)으로 8번 다음에.

## 5. 차세대로 분리할 것

- 시간 늘이기·피치 시프트 오디오 클립 편집(워프), 오디오 녹음 편집기 전체(C-12 중 녹음·워프 — 오디오 트랙 '재생'만 이번 범위 후보).
- Pd 그림 편집기 전체(Pd GUI 재현) — 대신 C-33(바깥 Pd GUI와 왕복)으로 같은 창작 행위를 먼저 연다.
- 랙 planned 모듈 전부 채우기(bac 등) · Chassis·Bitwig 동등 비교 CMP-01~08(요청표 35, 이미 '후속').
- MIDI 하드웨어 출력·MPE·CLAP/VST 플러그인 호스팅.
- AI External 블록 단위(FFT) 템플릿 넓히기(PD-EXT-TEMPLATE 결정 뒤).

## 6. 사용자만 할 수 있는 것(USER_ACTION_QUEUE 후보)

- (새 후보) **샘플 저장 형식 결정**(C-11): 작품 옆 자산 폴더 vs 작품 묶음 파일 하나 — 권장: 작품 옆 `<작품>.assets/<sha256>.wav`(옛 작품 그대로 열림, 원본 파일 안 건드림).
- (새 후보) **녹음 범위 결정**(C-12·C-24): '작품 마스터 출력 녹음'은 R3-Q1(마이크 원본 저장 금지)과 다른 것으로 봐도 되는지 · 마이크 녹음은 여전히 금지인지.
- (새 후보) **Pd 하위 패치 짓기·그림 편집**(C-32): 09:15 질문 5 '새 기능' — GPT와 설계.
- (기존) 요청표 36(음악 모듈 그래프 노드) 결정 + PR #107 처리.
- (기존) 청취: 39(엔진 품질)·75·77(편곡)·102(지퍼)·34②③⑤.
- (기존) PC 실측: 32(샘플 정확 길·xrun·장치 분리) · 53(장치 뽑기) · SOAK 60분 · C-26 재생 중 Pd 고치기 xrun(새로 32에 덧붙일 줄).
- (기존) 38(Chassis·Bitwig 레퍼런스 앱) · 64(랙 UI 개편 승인).

---
- Implemented by: 조사만(제품 변경 없음) · Reviewed by: 없음 · Verified with: 단위 41파일 370개 통과 + 일회용 측정 시험 4판(저장소 밖) + 코드 읽기 · 스킬: pure-data·max-msp-reference를 판정 기준으로 읽음(find-skills 안 씀 — 조사라 설치·외부 스킬 불필요).
- Philosophy fit: 넓힌 것 없음(조사). 판정에서 '실제 곡을 끝까지 만들어 가져가기'·'상호작용 결과 보존'·'Pd 깊이'를 창작 행위 기준으로 봤고, 문서의 '완료'를 코드·측정으로 다시 확인해 낮춘 곳(Pd 샘플 정확·내보내기·자동화)을 정직하게 적음. 줄인 것 없음.
- Remaining risks: VM 시간 수치가 거침(동시 부하) · PC·귀 확인 0 · 랙/Cardinal 비정규 수는 미측정.
