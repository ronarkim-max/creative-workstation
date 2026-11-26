# 내부 음악 제작 v1 — 구현 기록(제품 PR #104)

- 2026-11-15 KST · 구현 Claude(Opus 5.5) · 설계 [#103](https://github.com/ronarkim-max/creative-workstation/pull/103) 최신 `1137a0c`(v1 완료 = 기능 기준) · 기반 R4 #100 `22cc0fe` → #102 `0be9bf2`
- 상태: **구현·자동 검증(클라우드 Chromium · 클라우드 Electron 묶인 앱)** / Windows 실기기·청취는 요청 표 34 / 제품 비교·부하·청취는 후속(요청 표 35)
- 커밋 번호는 이 문서에 옮겨 적지 않는다 — `node app/tools/where.ts MUSIC-V1`.

## 1. 읽은 원문

#103의 네 문서 전문(기본 명세 · 모듈 카탈로그 · 벤치마크 · DSP 인수 — 11:28 갱신 5커밋 다시 읽음) · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY · CONTINUOUS_CREATIVE_DESIGN_CHARTER · DECISIONS_CURRENT(관련 줄) · 기존 코드 `model/types·commands·format·validate·history`, `app/audio-engine·render-wav`, `worklets/*`, `vite.config`.

## 2. 무엇이 되는가(사용자 경로)

결과 화면 오른쪽 아래 **음악**(또는 Alt+4) → 음악 편집(같은 작품, 같은 실행 취소).

1. 빈 음악에서 트랙 종류(킥·햇·스네어 원샷, FM 베이스, 화음, FM 퍼커션, 디튠드 소우, 슬라이스, 빈 트랙)를 고르고 **+ 트랙** — 개수 제한 64(검사 상한).
2. 스텝 클릭(켬↔끔) · Alt+클릭/A(강세 +24) · 드래그 칠하기(실행 취소 한 칸) · Shift 범위 · 방향키 · Delete · `[` `]` 밀기 · 반전 · 복제 · 순서 · 삭제.
3. 트랙마다 길이(1~64, 줄여도 뒤 스텝 보관) · 분할(1/4·1/8·1/16·1/32·1/8t·1/16t) · 기본 음정·세기·게이트 · 트랙 미세 타이밍 · Pulse/Gate · 뮤트/솔로.
4. 셀 상세: 음정/화음(8음) · 세기 · 게이트 · 이음 · 미세 타이밍(±49%) · 확률(시드 고정) · 연타 2~8타(균등·가속·감속 곡선 → 명시 위치, 직접 고침) · 조건(첫 회차 · N회차 중 k번째 · Fill · Fill 아님) · 파라미터 락(체인 모듈의 값) · 락만. 여러 셀이면 "여러 값", `= 값` / `+ 더하기`.
5. **고른 속성만 복사·붙여넣기**(셀 기준 — 길이 밖은 버리고 개수 표시, 락은 같은 종류 모듈로만 옮김).
6. **예정 보기**: 고른 회차의 켜기·끄기·락(틱·프레임), 생략 사유, 재생 중이면 "실제로 적용(목표 프레임 그대로)" / "늦어서 놓침" / "보냄".
7. 체인: 음표 효과 → 음원(하나) → 소리 효과, 조절 신호는 끝(값 보내기). 넣기·위아래·빼기·바이패스·초기화·값(막대+숫자). 샘플: 생성음 5개 · WAV 가져오기 · 없으면 "다시 연결". 믹서(음량·팬·센드) · 센드 리턴 체인 · 마스터.
8. 재생/정지 · BPM · 루프·내보내기 마디 · Fill(연주 상태) · **WAV 내보내기**(+ 이벤트 로그 JSON) · 예시 5개(기본 + 네 조합).
9. 작품 저장·다시 열기(작품 파일 `music` 칸 — 옛 파일은 음악 없이 그대로).

## 3. 구조(새 것과 재사용)

| 층 | 파일 | 책임 |
|---|---|---|
| model | `music.ts` · `music-modules.ts` · `music-edit.ts` · `music-examples.ts` | 형식·검사(형식 열기·명령이 같은 함수) · 모듈 표(화면·검사·계획기·엔진이 같은 표) · 순수 편집 함수 · 예시 |
| model | `commands.ts` `music.set` | 작품 명령 하나(실행 취소 한 칸 · 바뀐 트랙 단위 충돌 열쇠) — 기존 명령·이력·저장 경로 재사용 |
| loop | `music-plan.ts` | 계획기(실시간·WAV 공용) |
| loop | `music-graph.ts` · `music-render.ts` · `music-samples.ts` · `music-wav.ts` | 작품 → 엔진 표 · 틱 → 프레임 · WAV(같은 엔진) · 생성음 · WAV 읽기/쓰기 |
| worklets | `music-dsp.ts` · `cw-music.ts` | **엔진 함수 하나**(바깥 가져오기 없음) — 처리기는 그 글을 그대로 싣고, WAV·시험은 그 함수를 부름 |
| app | `music-transport.ts` · `music-editor/detail/chain/host/shared/store` · `music.css` | 오디오 시계 lookahead 예약 · 화면(App.tsx는 저장소 알려 주는 한 줄만) |

새 실행기 1(`AudioWorklet:cw-music`) — 실시간 오디오라는 독립 책임. 책임 지도(BASELINE_AND_RESPONSIBILITY)와 `tools/responsibility.test.ts`에 적음.

## 4. 시간·이벤트 계약(벤치마크 3절 대응)

- 3840 PPQ · 절대식 `frame = seg.frame + round((tick − seg.tick) × sr × 60 / (PPQ × BPM))` — 명세 고정 데이터(127 BPM 48k/44.1k, 120 BPM 연타 31500…34125, 경계 34500)와 일치(단위 시험).
- 셀 = (트랙 ID, 스텝 ID, 절대 회차). 트랙은 공통 위치 위에서 각자 순환(16·7 → 112스텝에 다시 맞음, 마디선 리셋 없음).
- 난수 = FNV-1a 32 + fmix32 over `seed|track|step|cycle|목적`(음악 칸 v1의 알고리즘). 확률(셀 단위) · 노트 반복(반복마다, 따로) · S&H(음마다) 목적이 다름.
- 창 소속 = 셀의 가장 이른 이벤트 틱(앞당긴 타격 포함) — 25ms 창으로 나눠도 한 번에 계획한 것과 같음(단위 시험).
- 같은 프레임: 끄기 → 락 풀기 → 락 → 켜기. 락 주인 = 셀(새 락이 먼저면 옛 풀기는 새 값을 지우지 않음). 락 풀기 = max(셀 끝, 마지막 타격 + 1).
- 실시간: 25ms마다 200ms 앞까지 예약. 편집은 지금 + 30ms 뒤 가장 이른 틱의 셀 묶음 취소 → 그 틱부터 새 음 번호로 다시 계획. BPM은 그 경계에서 새 구간.
- 처리기: 블록 안 이벤트 프레임에서 나눠 그림. 블록 시작보다 이른 켜기는 **놓침(missed)** 으로 세고 울리지 않음 — 몰아 치지 않음. 늦은 끄기·락은 바로 적용(걸린 음 없음). 세대(epoch)가 다른 메시지는 버리고 셈. 보고는 약 4096프레임마다(샘플마다 아님).

## 5. 검증(무엇으로 확인했나 — 등급)

| ID | 확인한 것 | 시험 | 등급 |
|---|---|---|---|
| SEQ-01 | 빈 작품 → 트랙 추가(5·9·16번째 구조 상한 64) · 독립 악기 · 순서·복제·삭제 뒤 다른 트랙 출력 그대로 | `e2e/music.spec.ts` 1·2 · `music-plan.test.ts` | 진짜 Chromium · 묶인 Electron |
| SEQ-02 | 16·7·5스텝 폴리미터 112스텝까지 · 메인 스레드 70ms/100ms 막힘 중 **실제 적용 = 목표 프레임, 놓침 0** · 분할 변경 Undo | `e2e/music-seq.spec.ts` 1 | 진짜 Chromium · 묶인 Electron |
| SEQ-03 | 강세·게이트·이음·연타·오프셋·확률 0/1/중간(시드 고정·재계산 같음)·조건·Fill · 블록 128/256/77에서 같은 프레임 · 1샘플 늦춤 감지 | 단위 + `music-seq.spec.ts` 3·6 | 단위 + 화면 |
| SEQ-04 | 모듈 22개 전부 화면에서 넣고 바이패스 전후 소리/음표 다름 · 스텝 락 적용/복귀 엔진 값 · LFO → 두 값 | `e2e/music-modules.spec.ts` 1 · `music-modules.test.ts` | 화면 + 단위 |
| SEQ-05 | 연주 중 편집(경계 뒤 반영) · 600ms 정지 → 놓침 기록·몰아 치지 않음 · 뮤트 · 장치 재시작 → 새 세대만 · 정지 보이스 0 · 다른 세대 메시지 버림 | `music-seq.spec.ts` 2 · 단위(처리기 글) | 진짜 Chromium(가짜 출력) |
| SEQ-06 | 저장(파일에 music 칸) · 다시 열기 · 재생 · 리턴 센드 소리 지문 같음 · WAV(루프 길이 스테레오) + 이벤트 로그 · 샘플 없음 → 표시·소리 없음(작품은 열림) | `music.spec.ts` 1·4 · `music-modules.spec.ts` 2 · 단위 | 화면(브라우저 내려받기 · 묶인 앱 Blob) |
| SEQ-07 | 묶인 앱에서 편집·재생·정지(지원 범위) | 묶인 앱 음악 13개 | 클라우드 Electron(file://·배포본 CSP) — Windows 미검증 |
| SEQ-08 | 키보드 이동·켜기·강세·범위·지우기 · 앱 단축키(C·L)가 끼어들지 않음 · 입력 칸 우선 | `music.spec.ts` 3 · `music-seq.spec.ts` 6 | 화면 |
| CMP-02~05 | 같은 그리드·같은 셀 상세에서 기능 재현(폴리미터 · 필 · 속성만 옮기기 · 화음 이음+락) | `music-seq.spec.ts` | 기능 재현만 — **제품 간 시간·조작 수 비교 안 함**(후속) |
| MOD-01~05 | FM 측파대 · 화음 독립 보이스 · 샘플러 시작/끝·역재생·피치·원샷 · 신스 배음 · 필터 3모드 · 믹서 · 음표 효과 8종 목록 · 퍼커션 감쇠 · 소우 레벨 · 슬라이스 락 · 딜레이 반복 위치 · 드라이브 유한 · 리버브 꼬리 · 센드 공유 · 사이드체인 덕킹 · 예시 네 조합 | `music-modules.test.ts` · `music-examples.test.ts` | 단위(같은 엔진) |
| MOD-06 | 복수 트랙 재생·정지·장치 재시작 뒤 이전 보이스 무효 | 화면·단위 | 상세 부하 계측은 후속 |

**전체 검사:** 마지막 `npm run check`(610bba3) 단위 1,697/1,697 · 화면 232/232 · 데스크톱 180 · 스크립트 148(root라 건너뛴 데스크톱 1개는 nobody로 따로 통과). 앞선 3회차에서 음악 첫 경로 시험의 미터 판정이 한 번 흔들림 → 판정 방식 고침(원인 추정). 묶인 Electron 음악 16/16.

**우리 앱에서 잰 것(직접 측정, 비교 아님):** CMP-01 경로를 자동 시험이 누른 조작 수 — 빈 작품에서 킥 4칸 + FM 베이스 3칸 + 재생 = 트랙 종류 고르기 2 · 트랙 추가 2 · 셀 7 · 재생 1(12회, 화면 이동 0). 사람의 시간·Chassis·Bitwig 비교는 하지 않았다(요청 표 35).

## 6. ASSUMPTION(구현 임시 선택 — 사용자·GPT 승인 아님)

1. 음악은 **자기 AudioContext**(앱 FM 소리와 섞지 않음 — 음악만 듣게). 듣기 보호는 앱과 같은 설정(볼륨 상한 0.5 · 리미터 −12dB/12:1). 엔진 안 마스터 뒤 부드러운 한계(0.8 → 1.0)는 실시간·WAV 공용, 넘친 샘플 수를 보고. 기본 마스터 −6dB.
2. 이음·Gate 이어감은 **트랙 순환 끝을 넘지 않음**(마지막 셀 → 첫 셀은 다시 침).
3. 팬 법칙 = 균형(가운데 1·1, 끝에서 반대쪽 0) — 레벨 급증 없음.
4. 조절 신호는 블록 rate(128프레임). 팔로워는 원본 트랙의 앞 블록 피크(한 블록 늦음).
5. 노트 반복 "횟수"는 원래 음 포함. 아르페지에이터는 같은 시작 틱 음들을 화음으로 묶어 그 음 길이 안에서. 클록 나누기는 마스터 박 0에 맞춘 트랙 스텝 번호.
6. 원샷 샘플러는 음 끄기에 잘리지 않음 · 게이트 방식은 릴리즈 · 초크는 같은 번호끼리(트랙 넘어).
7. 가져온 WAV는 작품에 이름·바이트·sha256만(파일 경로를 못 가지는 브라우저와 같은 형식) — PCM은 이 세션만. 다시 열면 "파일 없음 → 다시 연결"(지문이 다르면 알리고 바꿔 연결). **→ 11-26 FX-05에서 바뀜(사용자 "앱 관리 사본") — 아래 9절.**
8. Fill은 연주 상태(작품에 저장 안 함) — 회차를 계획할 때의 상태로 그 회차를 고정. WAV는 `fillCycles`로만.
9. 재생·내보내기 **시작 마디**(보기 상태 — 작품에 저장 안 함). 시작점 앞에서 시작해 시작점을 덮는 지속음·락은 시작점에서 다시, 시작점 앞 셀의 뒤 타격(연타·반복)은 그대로 — 딜레이·리버브 꼬리는 프리롤 없이 보장하지 않음(명세 v1 기본안).
10. 락은 음표 효과 값이면 계획기에서, 고르는 값(choices)은 샘플러(슬라이스·역재생·방식)만.
11. lookahead 200ms · 계획 25ms · 편집 경계 30ms · 시작 앞당김 80ms.

## 7. 차용 기록(카탈로그 1절)

공개 매뉴얼의 **동작**만 참고하고 우리 코드·이름·생성음으로 구현: Bitwig Stepwise(행별 스텝 off/normal/accent, 행 길이·분할) · Note FX(Transpose·Length·Filter·Repeats·Arpeggiator·Multi-note) · Grid(Clock Divide·Gate Repeat·AD/ADSR·LFO) · Chassis xtrack(트랙별 길이·스텝별 게이트·롤·확률) · coupe(슬라이스) · fracas(FM 퍼커션 감쇠) · scie(디튠드 톱니) · nef(초기 반사/잔향 분리) · envoi(공유 센드). 일반 기법: PolyBLEP · TPT 상태 변수 필터 · 하우스홀더 FDN. 상용 프리셋·샘플·문장·UI 리소스 없음. 정확한 음색 일치는 주장하지 않음.

## 8. 남은 것

- 요청 표 34(Windows 실기기·청취) · 35(제품 비교·부하·청취 — 후속).
- 요청 표 36(결정): 음악 모듈 ↔ 구조 보기·Inspector 잇는 방식 — 명세 3절 "깊은 연결은 기존 구조/Inspector 경로"는 아직 안 함(아키텍처 결정이라 임의로 정하지 않음).
- 후속 후보(#103 4·5절): 미리 듣기 A/B · 트래커·피아노롤·씬 런처 · 모듈 카탈로그 확장 목록 · UI 마감.

## 9. W1 결함 고침(2026-11-26 · 사용자 13:3x "모두 코드로" · 샘플 "앱 관리 사본 (권장)")

읽은 원문: W1_COMMON · FINAL_COMPLETION_MASTER_PLAN 전문 · SURVEY_C 전문(C-05·C-11·C-22·C-23·C-24·C-41, D-C1·2·6·7·8) · DECISION_REQUESTS 11-26 13:3x · 이 문서 · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · 스킬 pure-data.

### 9.1 FX-05 가져온 WAV 샘플을 작품과 함께 이어 가기(D-C1 · C-11)
- 재현(고치기 전 실패): `e2e/music-sample.spec.ts` 'FX-05 … 저절로 다시 연결' — 다시 열면 빠진 샘플 1개(기대 0).
- 원인: PCM이 화면의 세션 보관함(`sessionSamples`)에만 있었고 작품에는 지문만(브라우저 형식 때 결정이 데스크톱에도 그대로).
- 고침(내장 Blender 장면 사본과 같은 방식): 가져올 때 원본은 **읽기만** 하고 앱 데이터에 지문 이름 사본 — 데스크톱 `desktop/sample-store.cjs`(`userData/samples/<sha256>.wav`, 채널 `cw:sample` 하나, 원래 경로는 preload가 고른 File에서만 읽음) · 브라우저(데스크톱 다리 없음)는 그 브라우저 저장소(IndexedDB `cw-samples`). 작품에는 이름·크기·지문 + `path`(원래 경로, 데스크톱만) · `seconds`(길이). 소리 자체는 작품 파일에 들어가지 않는다(형식 칸만 늘어남 — 옛 작품 그대로 열림).
- 다시 열면 자동(`app/music-sample-store.ts` restoreSamples — 음악 편집이 열릴 때와 재생이 빠진 샘플을 볼 때): ① 사본(지문 다시 확인) → ② 사본이 없으면 원래 경로에서 지문이 같을 때만 다시 들임(사본도 다시 만듦, 알림) → ③ 원본이 바뀌었거나 둘 다 없으면 **바꿔 연결하지 않고** 지금 경고 그대로 + 까닭("샘플 파일 없음: … (원래 자리의 파일이 바뀌었어요…) — 체인에서 다시 연결"). 깨진 사본은 지우지 않고 `.broken`으로 옆에.
- 시험: 단위 `src/loop/music-sample-asset.test.ts` 3 · 데스크톱 `desktop/sample-store.test.cjs` 5(진짜 파일 — 원본 바이트·mtime 그대로, 한글 이름) · 브라우저 e2e `music-sample.spec.ts` 3(사본에서 저절로 · 사본 없음 → 경고 → 다시 연결) · **진짜 Electron** `e2e/music-sample-real.spec.ts`(preload webUtils 경로·file://·배포 CSP: 사본 → 껐다 켜 저절로 → 사본 지움 → 원래 경로에서 → 원본 바뀜 → 정직한 경고).
- 남은 것(PC): Windows 경로(드라이브 글자·한글 폴더)·실제 열기 창. 한글 이름 경로는 Playwright(Electron)의 setInputFiles가 change를 일으키지 않아 진짜 Electron 시험에서는 영문 이름(앱 문제인지 PC에서 확인 필요).

### 9.2 FX-10 작품 박자(4/4 밖)를 마디 번호·내보내기 마디 수가 따름(D-C6 · C-05)
- 재현(고치기 전 실패): `src/loop/music-meter.test.ts` — 3/4에서 3박째(틱 11520) 편곡 `barBeat` = '1.4'(월드 타임라인 `barBeatText` = '2.1').
- 원인: 편곡·내보내기·눈금이 `TICKS_PER_BAR = 4박` 고정. 월드 타임라인은 `beatsPerBar 1..32`.
- 고침: `ticksPerBar(beatsPerBar)`(model/music.ts) · 작품 박자 `musicBeatsPerBar(작품)` = 시간축 → timing → 4(model/timeline.ts). 엔진 틱(1박 = 3840)은 그대로 — 마디만 작품 박자: 편곡 마디.박·눈금자·'마디' 맞춤 · 스텝 그리드 마디 눈금 · 피아노롤 위치·클립 마디 · CV 레인 마디 · WAV 시작 마디·Bars 길이·편곡 끝 올림·알림(`(3박 마디)`) · AI 읽기 요약 `describeMusic(m, 박)`(부르는 쪽 `ai-live-work.ts`·`cm-work.ts`는 다른 갈래 파일이라 아직 4를 줌 — 넘길 일). 박자를 모르는 옛 작품·4/4는 전과 같음.
- 시험: 단위 `music-meter.test.ts` 5 · e2e `e2e/music-meter.spec.ts`(3/4 작품: 13번째 1/16 칸이 마디 2 · 눈금자 두 칸 = '3.1'(6박) · WAV 2마디 = 3.00초) · 4/4 그대로 `music-arrange.spec.ts` 4 · `seq-types.spec.ts` 3(CV 레인 출력 시험 한 개는 부하 때 흔들림 — 아래 보고).
- 남은 것: SMF 쓰기의 박자 메타(C-02/C-05 — 내보내기 SMF는 여전히 4/4 표기) · 템포 램프(C-06) · 박자 바뀜(시간축에 박자 하나뿐).

### 9.3 FX-06 WAV 내보내기를 화면 줄 밖으로 · 진행·취소 · 스템(D-C2 · C-22 · C-23)
- 재현(고치기 전 실패): 기본 예시 64마디 내보내기 동안 화면 타이머의 가장 긴 멈춤 **20,185 ms**(VM, 일회용 시험 — 옛 `exportWav`가 `renderMusic`을 화면 줄에서 동기로).
- 고침: `loop/music-render.ts`에 `startMusicRender`(같은 계산을 블록 묶음으로 끊어 그림 — `renderMusic`은 이것을 한 번에 끝까지 돈 것이라 **비트 같음**) · 일꾼 스레드 `app/music-export-worker.ts`(진행을 약 1초 분량마다 알림 · 취소 = 스레드 끝냄 · WAV 글쓰기·음량 재기·이벤트 로그·스템 ZIP도 스레드에서 — 긴 곡에서 그것만으로 6.5 s 멈췄음) · 화면이 이미 컴파일한 카디널·Pd wasm 모듈을 스레드에 그대로 넘김 · `app/music-export.ts`(스레드를 못 띄우면 화면 줄에서 1초 분량씩 끊어 양보 — 그렇다고 알림) · 내보내기 줄 `app/music-export-row.tsx`(⋯ 칸 안 · 진행 %와 취소는 음악 막대에).
- 스템: 들리는 트랙마다(뮤트·솔로를 따름) 그 트랙만 솔로로 같은 엔진·같은 마스터 → WAV들을 **ZIP 하나**(압축 없음, `loop/zip-store.ts` — 브라우저가 여러 내려받기를 막고 데스크톱은 저장 창이 한 번). 리미터가 스템마다 따로 걸려 스템의 합은 섞은 것과 조금 다를 수 있음(알림에 적음).
- 덤: 작품 이름의 `\ / : * ? " < > |`를 `_`로(예제 이름 'Seed: …'의 ':' 때문에 브라우저가 이름을 버리고 'download'로 받았음 · Windows도 못 씀).
- 시험: 단위 `music-render-step.test.ts` 4(1·333·48000프레임씩 끊어도 PCM 비트·적용·계획 같음 · 스템) · `tools/zip-store.test.ts` 2(python zipfile이 한글 이름·바이트 그대로) · e2e `music-export.spec.ts` 3(64마디 내보내는 동안 가장 긴 멈춤 < 1.5 s · 진행 % · 취소 → 파일 없음 · 일꾼 결과 = 화면 줄 renderMusic 비트 같음 · 스템 ZIP 항목 수 = 들리는 트랙 수). 기존 WAV 시험 3개(music·music-rack·cardinal-track)는 내보내기가 비동기가 되어 기다리는 방법만 바꿈(문자열 `waitForFunction`은 배포 CSP에서 eval이 막혀 `expect.poll`로 — 판정은 그대로).

### 9.4 FX-12 들은 것 = 남긴 것: 실시간 녹음(D-C8 · C-24)
- 재현: `e2e/music-record.spec.ts` — Pd `[r cw_td_x]`(TD 되돌림 값과 같은 pdSend 길)로 소리를 켠 작품을 오프라인 WAV로 내보내면 조용함(연결 값 없음 — ASSUMPTION PD-LINK-LIVE·blendLinkRun 덮어쓰기가 내보내기에 안 들어감).
- 고침(새 패널 없이 내보내기 줄에 단추 하나): **● 녹음** = 처리기(cw-music)가 실제로 낸 마스터 출력을 조각(16384프레임 × 16, 시작 메시지에서 미리 만듦 — 그리기 중 할당 없음 · 메인이 받은 조각을 돌려줌 · 모자라면 버린 프레임을 세어 알림)으로 받아 재생을 멈추거나 다시 누르면 WAV(일꾼 스레드에서 글쓰기)로 — 실시간 연결 값·재생 중 고친 값이 들어간 그대로. 듣기 볼륨·장치 앞 듣기 보호 리미터 **앞**의 소리(작품 출력). 재생 중이 아니면 "재생 중에 녹음해요". 마이크·바깥 소리는 녹음하지 않음(R3-Q1과 무관).
- 오프라인 WAV·스템은 그대로 두고, 작품에 실시간에만 소리를 바꾸는 연결(3D 잰 값 → 소리 · TD → Pd · 시퀀서 → Pd — `loop/music-live-inputs.ts`)이 있으면 알림에 "⚠ 실시간 연결 값(…)은 빠진 소리예요 — 들은 그대로는 ● 녹음".
- 시험: 단위 `music-live-inputs.test.ts` 2 · e2e `music-record.spec.ts`(진짜 Pd wasm: 녹음 WAV RMS > 0.05 · 오프라인 WAV는 그 1/20 아래 + ⚠ 알림 · 재생 전 녹음은 정직한 거절).
- 남은 것: 녹음 중 화면이 오래 멈춰 조각을 돌려받지 못하면 그 프레임이 빠짐(셈·알림 — 16조각 ≈ 5.5초 여유) · 손으로 보낸 Pd 값(Pd 칸 '보낼 수')·MIDI CC는 알림 목록에 없음(녹음에는 들어감) · PC 실기기 확인 전.

### 9.5 검토 11-26(Codex FAIL, docs/working/final/REVIEW_CODEX_W1_MUSIC.md) 뒤 고침 — FX-05·06·10·12
고치기 전 회귀 시험을 옛 코드에 돌려 실패를 확인한 뒤 고침(옛 파일을 임시로 되돌려 실행).
- **FX-05** 같은 지문 다시 연결: `addFileAsset`이 새로 안 원래 경로·길이를 채움(같은 작품 명령 — 실행 취소 한 칸, 이름은 그대로) · `writeCopy`가 있는 사본의 지문을 다시 보고 다르면 `.broken`으로 옆에 두고(못 옮기면 그 위에) 새로 쓴 뒤 다시 확인 — `kept`는 정상 사본이 확보됐을 때만 · 원래 경로 읽기는 **이 컴퓨터에서 사람이 그 지문으로 고른 적 있는 경로**(`userData/samples/picked.json`, 지문마다 8개)일 때만 — 아니면 'missing · 원래 경로 확인 안 함 — 다시 연결'(작품 파일에 적힌 경로로 파일 존재를 재 보는 창을 막음) · 심볼릭 링크(파일·위 폴더)는 따라가지 않음(링크로 고른 파일은 경로를 남기지 않고 바이트로 사본). main.cjs는 한 줄(`desktop/app-stores.cjs`가 자동 저장·샘플 IPC를 엶). 시험: `desktop/sample-store.test.cjs` 8(옛 코드에서 5 실패) · `music-sample-asset.test.ts` 5(Undo 포함).
- **FX-06** 내보내기가 `restoreSamples`를 기다린 뒤 PCM을 모음 · 성공 처리 안에서 던진 것도 끝 `catch`로(녹음 인코딩 실패도 알림) · 취소 뒤 늦은 `postMessage` 안 함 · 화면을 닫으면 내보내기 스레드를 끝냄 · ZIP은 쓰기 전에 전체 크기·중앙 목록 오프셋·이름 길이를 잼(마지막 파일 뒤 4 GB). 시험: `src/app/music-export.test.ts` 2(화면 줄 길 · 옛 코드 2 실패) · `tools/zip-store.test.ts` +3(옛 코드는 CRC를 돌며 멈춤).
- **FX-10** `snapTicks('bar')` = `ticksPerBar` 정규화(소수·0·NaN 박자) · AI 읽기(첫 짓기 `read`·Code Mode `cm-read`·`music` 답) 요약에 `musicBeatsPerBar(작품)` · 시험: 3/4 4마디 되풀이에서 실시간 재생기(MusicPlayer)의 되풀이 프레임 = WAV 프레임(288000) — 재생기는 `music.bars`를 쓰지 않고 `music.loop`(틱)만 따름을 확인. `music-meter.test.ts` +2 · `music-meter-read.test.ts` 2(옛 호출 2 실패).
- **FX-12** 녹음 세션마다 id·조각·타이머·완료 약속이 따로(A 멈춤 직후 B 시작 — 옛 코드는 B 조각을 A 결과로 돌려줌, 재현 확인) · 끝 알림이 없으면 그 세션만 `ended: 'timeout'`(버린 수 -1로 덮지 않음 — 알림 '못 받은 프레임 수는 모름') · `rec`/`rec-end`는 세대(epoch)와 상관없이 세션 id로 · `rec-buf`·`rec-stop`에 세션 id(처리기가 다른 세션 것을 섞지 않음) · 처리기 `record`는 색인 복사(블록마다 할당 없음 — 조각이 찰 때·멈출 때 메시지 하나는 만든다고 주장을 고침) · 오프라인 경고: Blender 출력은 이 작품 음악 트랙을 겨눌 때만, **손(Pd 칸 보내기)·AI(__send)로 보낸 Pd 값**도(`musicTransport.handPdSent`), 내려받기 전에도 알림. 시험: `music-record.test.ts` 3 · `music-live-inputs.test.ts` 3.
- 진짜 Electron(Linux) `music-sample-real`: 가져오기 → picked.json에 고른 경로 → 사본 지움 → 고른 적 있는 원래 경로에서 다시 들임 → 바뀐 원본은 경고 — 통과(사본 폴더 검사는 .wav만 보게 고침).
- 진짜 Chromium e2e: `music-record`·`music-export`(3)·`seq-out-pd` 통과(seq-out-pd는 부하 load 14에서 한 번 시간 초과 → 혼자 다시 돌려 통과).
- 남은 미검증: Windows 경로 대소문자·NTFS 링크(junction)는 PC에서 · 실제 오디오 끊김(녹음 중 xrun)은 PC에서 · 손으로 보낸 Pd 값 표시는 세션 안 누적(지운 트랙·재생 정지 뒤에도 남음 — 보수적으로 경고).

### 9.6 검토 2차 11-26(docs/working/final/REVIEW_CODEX_W1_MUSIC_2.md) 뒤 — 새 P1 없음, P2·P3 고침
- **FX-10 실제 어긋남 찾음**: 되풀이 구간·편곡 없는 옛 3/4·Bars 4 작품에서 **새 MIDI 클립·새 CV 레인 길이와 Blender 박 SVG 애니메이션 한 번이 4/4(Bars × 4박)**로 남아 있었음 → 실시간 재생에서 클립이 16박마다 되풀이, WAV는 12박. 고침: `setSeqKind`·`addLane`·`beatAnimation`이 작품 박자를 받음(화면이 `api.beatsPerBar`·`musicBeatsPerBar(작품)`로). 재생기는 `music.bars`를 쓰지 않음(되풀이 구간·각 패턴 길이) — Bars 설명을 "내보내기 길이 · 새 MIDI 클립·CV 레인 길이"로 정직하게. 시험: e2e `music-meter.spec.ts` '@realtime … 되풀이 구간 없음'(실제 앱 길: 작품 파일 열기 → 트랙 → Seq=MIDI clip → 음 하나 → 재생 → 처리기가 보낸 켬이 0·12박·24박, 16박 없음 → WAV '4마디(3박 마디) 6.00초 · 음 1개' — 옛 코드에서 61440(16박)으로 실패) · 단위 +2(옛 코드 실패).
- **FX-06**: 스레드 오류·끝 뒤에 준비가 끝나도 다시 보내지 않음(`settled` — 가짜 Worker 시험, 옛 코드는 끝난 스레드에 보내려다 terminate 두 번) · 진행·성공 콜백은 화면이 살아 있을 때만 · 화면 줄 길은 샘플 복원·엔진 로딩 중 취소가 그 자리에서 끝남(옛 코드는 로딩이 끝날 때까지 안 끝남) · 파일 쓰기 앞에서 한 번 양보 · 스레드가 없으면 시작할 때 "마지막 파일 쓰기 동안 취소·진행이 멈춰요"를 먼저 알림. 비트 같음: 단위(화면 줄 결과 = 동기 renderMusic, 샘플 포함, 모든 표본 Object.is) · e2e '샘플이 든 작품: 일꾼 스레드 PCM = 동기 renderMusic'(진짜 Worker · 샘플 PCM이 스레드로 건너감 · 샘플 없는 판과 다름을 함께 확인).
- **FX-12**: 끝 알림 없이 끝난 녹음도 세션을 시작할 때의 샘플레이트(장치가 바뀌어도) · 손·AI Pd 값 표시는 그 트랙이 없어지거나 Pd가 아니게 되면 지움(재생·작품 바뀜 때). 재생을 멈출 때 지울지는 사용자 결정 없이 두고 보수적으로 남김.
- **FX-05**: 경로 기억(picked.json) 실패를 숨기지 않음 — `kept`에 `remembered: false`·까닭, 화면 알림 "사본은 남겼어요 — 원래 경로를 기억하지 못했어요 … 다시 연결" · 링크 검사와 읽기 사이 경쟁: lstat → (원래 경로는) 실제 경로 = 적힌 경로 → O_NOFOLLOW로 열기 → **열린 핸들의 dev·ino = 처음 lstat**(그리고 실제 경로 다시 같음) → 그 핸들로 읽음 · 관리 사본·picked.json도 같은 링크 검사(링크 사본은 사본으로 안 봄 → .broken으로 옆에 두고 새로 씀 · 링크 picked.json은 믿지 않음) · 관리 폴더 자체가 링크면 쓰지 않음 · 임시 파일은 'wx'(있는 링크를 따라 쓰지 않음). 남는 틈(정직하게): 열기 직전 바꿨다가 확인 전에 되돌리는 두 번 바꿔치기는 로컬 파일을 바꿀 수 있는 사람만 가능하고, 그때도 읽는 것은 처음 lstat한 그 파일. 시험 `desktop/sample-store.test.cjs` 13(새 5 중 4가 옛 코드에서 실패 · 진짜 '../' 글자 시험은 옛 코드도 맞았음).
- main.cjs: FX-05 전(29464b27~1)과 비교해 줄 수 순증 0(한 줄 바꿈), 크기 40032 → 40026바이트(상한 40100).
