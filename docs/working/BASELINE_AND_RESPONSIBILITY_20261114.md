# 기준선 표(CW-000) · 책임 지도(CW-006) — 2026-11-14 기준

읽은 원문: `R4_PRECHECK_AUDIT_20261112.md` CW-000·CW-006 줄 · `npm run arch` 출력 · GitHub 열린 PR 목록(REST, 2026-11-14).
이 문서는 사실 색인이다(요약이 원문을 대신하지 않음 — 결정은 `DECISIONS_CURRENT.md`, 상태는 `STATUS_REGISTRY.md`).

## 1. 기준선 표 (CW-000: "단일 표에 코드 기준선, 계획 브랜치, 미병합 PR, 충돌 가능 파일, 검증일 · 어떤 브랜치를 대상으로 하는지 한 문장으로")

**한 문장:** 지금 작업 대상은 `claude/r4-approved-streams`(Draft PR #100)이고, 검사는 그것을 최신 `main`(`c9d75bc`)과 합친 `claude/r4-main-integration`에서 돌린다 — main에는 병합하지 않는다(사용자 지시).

| 구분 | 브랜치 / PR | 무엇 | 상태 | 검증일 |
|---|---|---|---|---|
| 코드 기준선 | `main` `c9d75bc` | 철학 문서·기초(11-06 병합) + codex-verify 스킬 | 병합됨 | — |
| **지금 작업** | `claude/r4-approved-streams` · PR #100 (Draft) | R4 전체(구조 개선 통합 · 식 언어·자유 코드·식 그림 · Max 파일 · Shadow 고침 · R4 반복 항목) | 진행 중 | 2026-11-14 |
| 통합 검사 | `claude/r4-main-integration` | 위 + 최신 main — 전체 검사·묶인 앱 검사를 여기서 | 검사용(병합 대상 아님) | 2026-11-14 |
| R4에 이미 들어간 것 | PR #98(ADR-02 ①) · #99(식 delay) | #100에 포함됨 | Draft 그대로(중복) | 11-12 |
| R0~R3 누적 | PR #92~#96 | R4 줄기의 조상 — #100이 모두 포함 | Draft 그대로 | 11-11~12 |
| 감사 문서 | PR #97 | R4 착수 전 전수조사(문서만) — #100에 포함 | Draft | 11-12 |
| 따로 남은 것 | PR #88(다리 기록 창) · #89(PK-19 접근성) · #90(PK-13 설계) · #91(통합 매뉴얼 문서) | #100에 **안 들어감** — 필요하면 따로 합쳐야 함 | Draft | 11-09~10 |
| 설계·기록 문서 | PR #48·#50·#53~#59·#61 | 설계·감사·계획 원문(코드 없음 또는 옛 코드) | Draft | 11-04~10 |
| 옛 줄기 | PR #4·#8·#12·#15~#26·#43·#52·#62·#63·#65 | 초기 runner·T03·loop-b/c·P0~P7 — 뒤 줄기에 흡수 | Draft(정리 대상 — 닫을지는 사용자 결정) | 10-31~11-08 |

**충돌 가능 파일(다른 줄기를 합칠 때 겹칠 곳):** `app/src/app/App.tsx`(크기 상한 92,000바이트에 344 남음) · `app/src/loop/trajectory.ts`(64,000에 622 남음) · `app/src/app/td-structure-view.tsx` · `app/test-inventory.json`(시험을 더할 때마다 바뀜) · `docs/working/CURRENT_STATE.md`·`STATUS_REGISTRY.md`·`USER_ACTION_QUEUE.md`. PR #88·#89는 `App.tsx`·`td-structure-view.tsx`·CSS를 건드려 #100과 겹친다(합칠 때 손으로).

## 2. 책임 지도 (CW-006: "기술적으로 진짜 독립 책임만 남고, 기능 이름마다 새 엔진·전역 탭·영속 DB를 만들자는 제안이 명확히 배제된다")

**층(자동 검사 `tools/arch.test.ts` — 위반 0 · 값 순환 0):** `model`(문서·명령·실행 판정·식 언어) ← `loop`(결과 바퀴·시뮬레이션·뜯기·궤적·도구·외부 파일 읽기 — 화면 없음) ← `app`(화면·저장소·장치). `desktop/`은 실행본 껍데기(파일·포트·외부 프로그램 다리), `integrations/`는 TD·Blender·Max·Live 쪽 스크립트.

| 책임(하나뿐인 주인) | 어디 | 이것으로 대신한 "새로 만들 뻔한 것" |
|---|---|---|
| 작품 문서·실행 취소 | `model/commands.ts`·`history.ts` 한 저장소 | 기능마다 따로 기록(버전·AI·도구·박자 적용 모두 같은 `dispatch`) |
| 결과 계산 한 바퀴 | `loop/sim-live.ts` `step` | 미리 보기·다시 돌리기·원인 실험·버전 비교·내보내기용 별도 엔진(전부 같은 함수) |
| 글로 쓴 계산 | `model/expr.ts` 한 언어 → 해석기 · 닫힘 함수 · WebAssembly(소리) · GLSL(그림) | 조절·소리·그림마다 다른 언어 |
| 자유 코드 실행 | `app/js-box-*.ts` 격리 상자 하나(화면용·내보내기/다시 계산용 두 손잡이) | 작업대·내보내기마다 다른 실행기 |
| 3D 화면 그리기(11-22 PERF-LINK-01) | `app/blend-gl-remote.ts` → `blend-gl-worker.ts` 일꾼 하나(같은 blend-gl 그리기를 화면 스레드 밖에서) | 장면·기능마다 다른 그리기 엔진 |
| 조각·궤적·다시 돌리기 | `loop/cut.ts`·`closure.ts`·`trajectory.ts` | Max 조각·TD 조각·앱 조각마다 다른 재현기 |
| 원리 기록 | `loop/blend-toe-knowledge.ts` `KnowledgeRecord` 하나(Blender·TD·Max 공용) | 프로그램마다 원리 DB |
| 라이브러리 저장 | `loop/library.ts` 한 파일(조각·외부 조각·도구·원리·조작기) | 종류마다 저장소 |
| 도구(재사용 절차) | `loop/skill.ts`·`skill-apply.ts` | 원리 도구·값 도구·이식 도구 따로 |
| 외부 프로그램 구조 보기 | `app/td-structure-view.tsx` 한 화면(TD·Blender·Ableton·Max 탭) | 프로그램마다 패널 |
| 시간·적용 시점 | `loop/time.ts`·`shadow.ts`·`scene.ts` | 기능마다 타이머 |

**이번 R4에서 더한 것이 새 엔진·전역 탭·영속 DB가 아님을 확인:** 식 그림 = 기존 식 언어 + 결과 화면의 한 층(새 탭 없음) · Max 파일 = 기존 구조 화면의 탭 하나 + 기존 원리 기록·도구 길(새 저장소 없음 — 조각 라이브러리 칸은 저장 형식 변경이라 **넣지 않고** 남김) · 자유 코드 다시 계산 = 기존 상자·기존 다시 돌리기 · 보기별 화면 기억 = 작은 localStorage 한 열쇠(작품 파일·라이브러리와 무관). 크기 상한(`tools/arch-budget.json`)이 큰 파일에 새 기능을 얹는 것을 시험으로 막는다 — 이번에도 세 번(`result-stage` → `expr-picture-render`, `trajectory` → `trajectory-remap`, 작업대 → `bench-js`) 나눴다.

**코드 대조(자동 — `app/tools/responsibility.test.ts`, Codex 11-14 "문서 주장뿐" 지적 뒤):** 영속 저장 열쇠 22개(작품 데이터 7 · 설정 4 · 보기 선호 11 — 11-15 `cw.sampleSched.v1` 샘플 정확 스위치 · 11-16 `cw.testScenes.v1` 시험 전용 입구(EXTERNAL-BASE-01 — 화면 시험 고정틀만 켬, 사용자 앱에 켜는 길 없음)) · 따로 도는 실행기 5(자유 코드 상자 Worker 1 · AudioWorklet 4 — 11-15 `cw-sched-fm`: 31번 사용자 결정의 샘플 정확 FM 목소리, 스위치를 켤 때 기존 FM 목소리를 대신함 · 새 기능 엔진 아님 · 11-15 `cw-music`: 사용자 확정 "내부 음악 제작 v1"(PR #103)의 음악 엔진 — 트랙 음원·효과·믹서를 목표 프레임에, WAV 내보내기와 **같은 엔진 함수**(`worklets/music-dsp.ts`). 실시간 오디오라는 독립 책임이라 결과 계산 바퀴(SimLive)와 따로) · IndexedDB 1(라이브러리) · 전역 패널 7 · **결과 계산 엔진 하나**(SimLive를 만드는 9곳 = 화면·나란히·WAV 내보내기·기록 다시 돌리기·버전 비교·이식 미리 돌리기·AI 관찰·Live 클립·원인 실험 — 작품 전체를 한 바퀴 계산하는 다른 클래스 없음) · **데스크톱이 디스크에 쓰는 곳 9**(11-16 실기기 시험 기록 `device-log.cjs`(CW_DEVICE_LOG가 있을 때만 — 사용자 PC에 흔적 없음 · DEVICE-KIT-01) · 11-16 AI 역할별 모델 고르기 설정 `userData/ai-models.json`(AI-MODELS-02 — 작품 데이터 아님) · 켤 때 기록 · Live 소리 파일·Max 규칙 · 라이브러리 저장소(작품 데이터는 여기 하나) · 연결 비밀 값 · Live 장시간 시험 기록 · 받아들인 외부 파일 기록 · 11-15 음악 WAV 내보내기의 이벤트 로그를 사람이 고른 WAV 옆으로 옮김(MUSIC-EXPORT-ONE-DIALOG)). 새로 생기면 시험이 실패 — 이 지도에 어느 책임인지 적고 목록에 더해야 통과(사람이 보게 하는 장치). 못 보는 것: `cw.`로 시작하지 않는 저장 열쇠·동적으로 조합한 열쇠, 패널 안 탭. · 11-18 #112: 데스크톱이 쓰는 곳에 `blend-store.cjs`(내장 Blender 장면의 앱 관리 사본 `userData/blend-scenes` — 작품 데이터 아님, 편집은 작품 기록에). · 11-22 OPEN-BLEND-NEAR-01: `blend-near.cjs`(작품 파일을 열 때 빠진 앱 관리 사본을 작품 파일 옆 지문이 같은 .blend에서 `userData/blend-scenes`로 복사 — 원본은 읽기만). · 11-25 LAT-COMP-01: 설정 열쇠 `cw.latComp.v1`(앱별 지연 보정 — 이 컴퓨터의 지연이라 작품 파일 아님 · 기본 끔). · 11-26 FX-05(사용자 "앱 관리 사본"): 데스크톱이 쓰는 곳에 `sample-store.cjs`(가져온 WAV의 앱 관리 사본 `userData/samples/<sha256>.wav` — 원본은 읽기만 · 내장 Blender 장면 사본과 같은 책임) · IndexedDB 2번째 `cw-samples`(같은 사본을 **데스크톱 다리가 없는 브라우저에서만** — 새 작품 DB가 아니라 같은 책임의 브라우저 자리). · FX-06: 일꾼 스레드 `app/music-export.ts`(음악 WAV 내보내기 — 같은 `renderMusic` 계산을 화면 밖 줄에서, 비트 같음 · 새 엔진 아님).
- 2026-12-02 D3 검토 M3: 영속 저장 열쇠 `cw.samples.dropped.v1`(이 컴퓨터 기록 — 작품 파일 아님 · 지운 샘플·마이크 녹음의 **지문만**, 소리 없음 · 브라우저 길. 데스크톱은 `userData/samples/dropped.json`) — 옛 판·자동 저장·분기를 열어도 지운 소리를 되살리지 않게.

**한계(정직):** 이 지도는 코드 구조의 사실이지 "앞으로도 지켜진다"는 보증이 아니다 — 지키는 장치는 층·순환·크기 시험뿐이다. 독립 검토(만든 쪽이 아닌 검토자)는 받지 않았다.
