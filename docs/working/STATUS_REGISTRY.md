# 상태 등록부 (STATUS REGISTRY) — 결정 → 승인 → 구현 → 시험 등급 → 커밋

품질 감사 Q-28·Q-19 대응(2026-11-05, Claude 작성). **같은 질문을 다시 하지 않고, 시험 등급을 부풀리지 않기 위한 한 장짜리 색인.**
- 문서별 역할은 `README.md`(문서 지도). 정본은 여전히 `DECISIONS_CURRENT.md`(결정 내용)·`DECISION_REQUESTS.md`(질문 원문)·`CURRENT_STATE.md`(무엇을 했나). 이 표는 그것들을 **잇는 색인**이며, 다를 때는 정본과 최신 사용자 말이 이긴다. 과거 기록은 지우지 않는다.
- 새 결정·구현마다 이 표에 한 줄을 더하거나 고친다(마지막 확인일 갱신).
- **2026-11-05부터**: 커밋 칸에 번호를 손으로 옮겨 적지 않는다 — 항목 ID를 커밋 메시지에 넣고 `node app/tools/where.ts <ID>`로 찾는다(git이 단일 원본, `DEV_CHECKS.md` 4절). 이미 적힌 번호는 그대로 둔다.

## 시험 등급 (한 칸에는 가장 높은 등급만, 등급을 섞지 않음)
| 등급 | 뜻 | 이것으로 주장할 수 있는 것 |
|---|---|---|
| `unit` | 순수 함수·모델 단위 시험 | 계산·검사 규칙이 맞음 |
| `e2e-fake` | 앱 화면(Playwright) + 가짜 데스크톱 연결 | 사람이 조작하는 흐름과 표시 |
| `fake-sdk` | 진짜 우리 TD/Blender/Max 스크립트를 가짜 SDK(가짜 td·bpy·max-api) 위에서 | 스크립트 논리 |
| `loopback` | 위 + 진짜 데스크톱 서버·실제 TCP/UDP(같은 컴퓨터) | 통로·형식·답(ACK) |
| `real-app` | 사용자 컴퓨터의 **진짜** TD/Blender/Max(버전·OS 기록) | 실제 프로그램에서 동작 |

`real-app`이 아닌 것을 "TD에서 된다"고 말하지 않는다(감사 Q-09/Q-19).

## 사용자 결정
| ID | 사용자 상태 | 구현 상태 | 최고 시험 등급 | 브랜치 / 커밋 | 마지막 확인 |
|---|---|---|---|---|---|
| CHANGE-20261031-001 (추출 경계 D안·UI 착수·개발 절차) | APPROVED 10-31 | 문서 반영 | — | main | 11-05 |
| MODEL-20261031-001 (모델 의미 5개) | APPROVED 11-01 | 구현(T03-1) | unit | main | 11-05 |
| Issue #40 확정 결정 묶음 (CUT-01·CAP-01·BRANCH-01·MAP-01/02·pull 병합 등) | APPROVED 11-03 | 일부 구현(아래 행) · 나머지 NOT STARTED | — | — | 11-05 |
| VISUAL-01 (결과 = 외부 프로그램 실제 결과) | APPROVED 11-03 | 진행 중 — TD·Blender 화면 받기 구현, MOCK 제거(A6) 대기 | real-app(TD 움직임 받기만, 11-03 사용자 확인) · 나머지 loopback | `claude/loop-b` a051e9a·28335da | 11-05 |
| VISUAL-01-Q = A안 (+LIB-EXT) | APPROVED 11-04 | A2~A5 구현 · A6 대기(Windows TD 확인 뒤) | loopback | `claude/loop-b` 4b1b4de..3dd6760 | 11-05 |
| TD-WRITE (안전장치 포함) | APPROVED 11-04 | 구현(우리 공간만·식 잠금·실행 취소) + 11-05 적용 확인·전제 조건 | loopback | `loop-b` 7e6e07d·c155056 · `loop-c` 98a0773·18ee86c | 11-05 |
| AUTO-PIC 유지 | APPROVED 11-04 | 구현 | loopback | `loop-b` | 11-05 |
| MERGE (loop-b → main) | APPROVED 조건부: Windows 실제 확인 후 | NOT STARTED(확인 대기) | — | PR #43 | 11-05 |
| COMBINE-01 (실제로 이어진 하나의 작업물) | USER_STATED 11-04 · ①② 진행 승인 | ①② 구현 | loopback | `loop-b` c5e441c·4ee770e | 11-05 |
| E4-RESULT-Q = 2안 몰입 | APPROVED 11-04 | 구현 | e2e-fake | `loop-b` f88c3dc | 11-05 |
| E4-LAYOUT-Q = 2안 구조 넓게 | APPROVED 11-04 | 구현 | e2e-fake | `loop-b` 777a23a | 11-05 |
| REAL-AUDIO-01 (실제 소리 유지) | APPROVED 11-05 | 구현(Web Audio FM) | e2e-fake(소리 그래프 연결까지; 실제 귀로 듣기는 사용자) | `loop-c` e730207·eebff67 | 11-05 |
| AUDIO-MIX-Q (여러 소리 audio-sum) | APPROVED 11-05 | 구현 | unit + e2e-fake | `loop-c` ba8b557 | 11-05 |
| CI-AUTO-Q (자동 검사 실행) | APPROVED 11-05: PR·main만 | 구현(PR·main push에 자동, 같은 PR 새 push면 앞 실행 취소) | — | `loop-c` 8af833f · `where.ts CI-AUTO-Q` | 11-05 |
| UCR-FORMAT-Q (저장 형식 v3, 외부 잇기를 그래프로) | APPROVED 11-05: 진행 | 구현 5dc693b | — | `loop-c` | 11-05 |
| LICENSE-BLENDER-Q (bpy 스크립트 라이선스) | APPROVED 11-05: 스크립트만 GPL | SPDX 표시(배포 때 전문 동봉) | — | `loop-c` | 11-05 |
| EXT-ADOPT-Q (복사본 값 → 원래 OP) | APPROVED 11-05: 값만 | 구현 4eda39f | — | `loop-c` | 11-05 |
| PHILOSOPHY-OPS-01 (철학을 모든 작업의 판단 기준으로, 모든 에이전트) | USER_STATED 11-05 | 운영 규칙 반영(`AGENTS.md`) | — | `loop-c` · `where.ts PHILOSOPHY-OPS-01` | 11-05 |
| WIN-BUILD-Q (Windows 묶기·켜 보기 작업) **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | **대기**(권장: 손으로 시작하는 작업만) | NOT STARTED — 검토만 `DEV_CHECKS.md` §8 | — | — | 11-05 |
| Laya 채택·설치 | **채택**(LAYA-01, 11-08) · 설치는 사용자 PC(요청표 40) | PARTIAL — 규칙 라우터(Laya 아님)·Laya 다리(127.0.0.1) 들어감, 실제 모델 미탑재 | `AI_MODELS_IMPLEMENTATION_20261116.md` | unit | 11-16 |
| MESH-RESTORE-01 (그물 멈춤 → 자동 되돌리지 않음) | APPROVED 11-09 10:54 (권장안) | 구현: `MESH_AUTO_RESTORE=false` + 앱 전체 알림 "그대로 두기 / 원래대로(CAS)" · 결과 문장(되돌림 N · 사람이 바꾼 M은 둠) | unit 5 | `claude/pk-00-20-build` ee42a67 | 11-09 |
| AUTOMATION-WRITE-01 (Live 자동화 파라미터 그물 쓰기 차단) | APPROVED 11-09 10:54 (권장안) | 구현: 다리 거절(PK-03) + 앱이 2초마다 refusedBy를 읽어 그 잇기 줄에 이유(사람 말) · 제어권 넘기기 `AUTOMATION_HANDOVER=false`(켜는 코드 없음) | unit 1 · 다리 fake-scheduler | ee42a67 | 11-09 · real-app UNVERIFIED |
| FUSE-01 (개발 퓨즈 그대로, PK-20에서 시험/배포 묶음 나눔) | APPROVED 11-09 10:54 (권장안) | 지금 퓨즈 그대로 · PK-20 작업자 A3 배정 | — | — | 11-09 |
| REAL-APP-INSTALL-01 (실제 PC 설치·검증, 백업·새 폴더·사본/빈 Set) | APPROVED 11-09 10:54 (제한적) · 11:3x 사용자 선택: 옛 CW만 닫고 TD·Blender는 새 창 | 진행 중(총괄) | — | 통합 SHA | 11-09 |
| STATE-DEFAULT-01 (붙일 때 담은 상태에서 시작) | APPROVED 11-09 13:59 "권장하는대로 하자" | 반영 중(PORT_STATE_DEFAULT='captured') | — | 통합 브랜치 | 11-09 |
| LIVE-RECOVER-01 · MCP-TEST-ADDON-01 · PK16-Q1/Q2/Q3 | APPROVED 11-09 13:59(권장안) | 실기기·PK-16 (b)에 반영 | — | — | 11-09 |

## Claude 임시 선택 (ASSUMPTION — 승인 아님, 바꿀 수 있음)
| ID | 내용 | 바꿀 때 | 위치 |
|---|---|---|---|
| ~~LINKS-DOC~~ | v3에서 대체(잇기 = 그래프 노드) | — | `UCR_DESIGN_01.md` 7절 |
| pictures 칸 | Blender 화면 → TD 켜기/끄기·겹쳐 보기는 그래프 밖 | 여러 그림 통로가 생길 때 | `model/types.ts` PictureSettings |
| 똑같이↔새롭게 뜻 | 최근 값을 새 순서로 다시 엮기 | 사용자 피드백 | `loop-b` 0dc571e |
| Q-18 거부 목록 → 안전 목록(EXPR-SAFE-01) | TD 쪽 ast 안전 목록, 목록 밖은 그때 값(사용자 승인 TD-EXPR-Q) — 꽂기·여기서부터 다시 모두 | real-app 확인 | `where.ts EXPR-SAFE-01` |
| 조절 노드 뜻(control-graph) | Mapper = 입력 × clamp(Amount+Offset) × (1−0.5×Smoothing), Delay 1틱 = 1/30초 | 실제 DSP 노드 설계 때 | `app/src/loop/control-graph.ts` |
| TEST-GRADES-01 가짜 TD/Blender | 저장소·CI의 TD·Blender 시험은 fake-sdk·loopback까지(가짜 TD는 OP 종류별 아는 파라미터만) — real-app 아님 | 진짜 TD와 다른 점이 나오면 가짜를 고침 | `integrations/tests/` · `DEV_CHECKS.md` §5 |
| WAIT-COND-01 앱 시간 기다림 | 화면 시험의 "N초 돌려 두기" = 결과 기록이 앱 시간으로 N초(`data-recorded`) — 같은 숫자 유지 | 시험 뜻이 바뀔 때 | `app/e2e/wait.ts` · `DEV_CHECKS.md` §6 |
| VCLOCK-01 화면 시험 제어 시계 | 시험마다 page.clock(시간은 평소처럼), "앱 시간 쌓기"·"숨지 않음"만 빨리 감기. 소리·빈도·fps·성능·외부 연결은 현실 시간 | 현실 시간과 다른 결과가 나오면(`CW_REAL_TIME=1`로 비교) | `app/e2e/fixtures.ts`·`wait.ts` · `DEV_CHECKS.md` §10 |
| QUICK-TIER-01 빠른 단계 | check:changed = 타입·린트·관련 단위(모델이면 전부) + 화면 핵심 @core 13개 — 완료 근거 아님 | 핵심 밖에서만 잡히는 결함이 자주 나오면 묶음을 늘림 | `app/tools/check-changed.ts` · §11 |
| CHECK-ONCE-01 · AI-CONTEXT-01 | 같은 내용이면 전체 검사 다시 안 돌림(CI는 늘 전체) · since.ts로 바뀐 것만 | — | `app/tools/passed.ts`·`since.ts` · §13 |
| E2E-SELECT-REVIEW | 바뀐 곳만 화면 시험 고르기는 **쓰지 않음**(측정: 골라도 82%, 파일 단위는 안전하지 않음) — 측정 도구만 둠 | 앱이 화면별로 나뉘거나 화면 시험 15분 넘을 때 | `DEV_CHECKS.md` §7 |
| 자동 저장 범위 | 한 컴퓨터·한 창, 버전은 최근 32개(버전 안 실행 취소 기록 없음), 파일에는 버전 안 들어감 | 사용자 피드백 | `app/src/app/recovery.ts` |

## 품질 감사(PR #50) 항목 진행
| 감사 ID | 상태 | 시험 등급 | 커밋 (`claude/loop-c`) |
|---|---|---|---|
| Q-01 EXT-ACK-01 + 전제 조건 | 구현 | loopback | 98a0773 · 18ee86c |
| Q-02 EXT-UNDO-01 | 구현 | loopback + e2e-fake | 98a0773 |
| Q-03 PROJECT-RECOVERY-01 | 구현 | unit + e2e-fake | 5558fd6 |
| Q-04 포착 정확도 표시 | 구현 | unit + e2e-fake | 702532e |
| Q-05 깨진 라이브러리 보관 | 구현(근본: DB·자산 저장소는 남음) | unit + e2e-fake | 18ee86c |
| Q-06 결과에 반영 안 됨 표시 | 최소 수정(근본은 Q-07과 함께) | unit + e2e-fake | 2f13336 |
| Q-17 CI | 구현 — PR·main 자동(CI-AUTO-Q), 데스크톱·loopback·TD/Blender 스크립트 시험 포함(TEST-GRADES-01) | — | 8af833f · `where.ts TEST-GRADES-01` |
| Q-18 · EXPR-SAFE-01 외부 식 안전 목록: 앱에서 TD로 가는 식은 TD 안에서 Python ast로 검사해 숫자·계산·op/parent/me/absTime/math/tdu 읽기·순수 함수만 실행(`_`로 시작하는 속성·import·모듈 부르기·바꾸는 메서드·`9**9**9`·`'x'*큰수` 같은 멈춤 식은 안 됨), 목록 밖은 그때 값 + 답에 이름(사용자 승인 TD-EXPR-Q) · **여기서부터 다시에 검사가 없던 구멍 막음**(원래 OP의 지금 식과 같으면 그 사람의 식이라 그대로) · 데스크톱은 위험한 모양을 TD로 보내지도 않음 · 앱 알림에 어느 식인지 | 구현 — **남은 것**: 진짜 TD의 ast·식 문법 확인(real-app 1.13), Blender 드라이버는 앱에서 다시 만들지 않으므로 해당 없음, 앱 쪽 미리 보기에 "실행 안 될 식" 표시 | fake-sdk + loopback + unit | `where.ts EXPR-SAFE-01` |
| Q-22 잇기 상태·재연결 | 구현 | e2e-fake | bdf0fe3 |
| Q-28/Q-19 이 등록부 | 구현 | — | 18ee86c |
| Q-29 상한 문서 | `LIMITS.md` + 태그 줄이면 알림·이름 칸 길이 | e2e-fake | 18ee86c · 341e019 |
| UCR-DESIGN-01 1단계(읽기 통합 `plan`·CLI) · 2단계(저장 형식 v3 = Q-07) | 구현(2단계는 UCR-FORMAT-Q 승인 뒤) | unit | 341e019 · 5dc693b |
| UCR-SLICE-01 (실제 소리 + TD 신호가 같은 구조) | 구현 | e2e-fake + fake-sdk | c7048b6 |
| Q-23 버린 장·앱 안 지연·결과 바퀴 시간 표시 | 구현(장시간·GPU 측정은 남음) | unit + e2e-fake | bc93ad8 |
| Q-16 소리 엔진 NaN 방어 + 첫 시험 | 구현(실제 장치 측정은 남음) | unit | 4973163 |
| Q-16 · AUDIO-REAL-01 진짜 Web Audio로 우리 엔진을 그려 잼: Chromium OfflineAudioContext + `audio-engine.ts` 그대로 → FM 옆띠 크기가 Chowning 공식(\|J_k(I)\|)대로(오차 2% 미만), 클리핑·NaN 없음, 지수 0 = 순수한 음, 이것만 듣기·잠깐 끄기 = 그 소리 실제로 없음, 두 목소리 같은 세기, NaN 목소리만 조용 · 엔진은 그릴 곳(context)을 받을 수 있게(앱 동작 같음) | 구현 — **남은 것**: 실제 스피커·장치·버퍼·xrun(real-app), 1/√n의 절대 세기(리미터 때문에 단위 시험에서만) | e2e(진짜 Web Audio, 장치 없음) | `where.ts AUDIO-REAL-01` |
| Q-09 실제 프로그램 확인 목록 | 문서(사용자 실행 대기) | — | 47e3c56 |
| Q-05/Q-29 라이브러리 내보내기·가져오기 | 구현(DB·자산 저장소는 남음) | unit + e2e-fake | a631693 |
| Q-03 확장: 버전 자동 저장·복구 | 구현(버전 안 실행 취소 기록·파일 포함은 안 함) | unit + e2e-fake | 19907ef |
| Q-13/Q-14 capability discovery(OP_HELP·CLI capabilities) | 구현 | unit | ab1cedb |
| Q-11 합치기에 이름·외부 잇기·합성 포함 | 구현(외부 복사본 → 원래 프로그램은 안전장치와 부딪혀 보류) | unit + e2e-fake | 294d939 |
| Q-20 Inspector 읽는 곳·결과까지 | 구현(픽셀 → 원인은 남음) | unit + e2e-fake | 7275e62 |
| Q-25 같은 책임 정리 + 개념 지도 | 구현 | unit | b93182e |
| Q-21 빠르게 바뀌는 표시를 화면 읽기 프로그램이 계속 읽지 않게 | 구현 | e2e-fake | 8f0fcea |
| Q-12 구조 모양이 다른 랜덤(4가지) | 구현 | unit | 0c91a7b |
| Q-12 GROWN-01 자라난 그물: 정해 둔 모양 밖으로 — 바람 1~3개 더·Mapper/Delay 2~6개·1~2입력 더하기·가끔 Delay 되먹임을 매번 다르게 자라게, 만든 노드는 전부 실제 소리 조절(FM mod)까지 닿음(장식 없음), 취향으로 거르지 않음 | 구현 — **남은 것**: MOCK 그림은 이 그물을 따르지 않음(소리만), 새 노드 종류·실행 불가 후보 보존·원리 자체 발명은 아직 | unit(300 seed: 연결 모양 모두 다름·검사 통과·88%는 빼면 소리가 바뀜) | `where.ts GROWN-01` |
| Q-26 차용·라이선스 기록 + 제3자 고지 생성 | 구현 — Windows 묶음에 `THIRD_PARTY_NOTICES.txt` 들어감(`tools/package-windows.sh`) | unit | 7ddc33a |
| Q-06 실제 소리 조절을 연결대로(control-graph) | 구현 | unit | 097d972 |
| Q-10 조각 담긴 것·안 담긴 것 표시 | 구현 | unit + e2e-fake | e7cea2b |
| Q-10 · CUT-01 외부 조각 Closure 보기(EXT-CLOSURE-01): Interface(바깥 입력·식 참조·상태 쌓는 단계[짐작]·장치[짐작]·식·DAT·파일) · Bindings(지금 구조에서 무엇으로 채우나) · Lineage(뜯을 때 뿌리·원래 경로·내용 지문, 원본이 바뀌었나) · 편집/실행/재현 3단계(재현은 측정 전엔 "확인 안 됨") | 구현 — **남은 것**: 실제 상태 슬롯·effect 선언은 다리가 알려 주지 않아 종류 이름 짐작, Capture/Trace/Evidence 참조, 앱 안 조각(움직임 재료)의 Closure, Blender 부모 채우기 | unit + e2e-fake | `where.ts EXT-CLOSURE-01` |
| BIND-EDIT-01 채우기 고르기(BIND-01 "펼쳐 수정") | TD 조각의 바깥 입력마다 처음 정한 대로·지금 결과·원래 자리·비워 두기·지금 구조의 같은 종류 단계 중 고름 → 꽂기 요청 `bind`로 TD에 보냄, 꽂기 기록에 저장(되돌리기·다시 실행 같은 채우기). 우리 출력 줄은 데스크톱·TD 둘 다 거절 | unit + fake-sdk + e2e-fake(real-app 아님) | `where.ts BIND-EDIT-01` |
| Q-14 CLI(`tools/cw.ts` check·plan·apply, 원본 안 덮음) | 구현 | unit | 341e019 |
| Q-14·Q-27 5항 동등성(사람 조작=CLI=AI 제안: 12명령 결과 문서·오류 코드·되돌리기, `tools/equivalence.test.ts`) | 구현 | unit/CLI(실제 앱 아님) | — |
| Q-08 · MEDIA-CONTRACT-01 매체 다리 계약(Blender → 데스크톱 → TD 그림): 틀·점 형식·크기·줄 방향·색·alpha·시간·밀림·버퍼 수명·끄기·실패·지연을 `LIMITS.md` 한곳에, 끝에서 끝까지 시험(줄 순서 보존·크기 변경 따름·끄기/켜기·다시 연결·틀린 그림 버림·가장 새 것만) | 계약·시험 구현 — **남은 것**: 그림 시각·번호(틀 바꿈, Windows 시험 뒤) · 진짜 방향·색(real-app 2.8·2.9) · GPU 공유 · 소리·센서·이벤트·임의 방향 다리 | fake-sdk + loopback(real-app 아님) | `where.ts MEDIA-CONTRACT-01` |
| Q-15 · LAT-STAGE-01 지연 예산(TD 값 → Blender 잇기) 구간별로 근거 등급(코드로 셈·loopback 측정·미확인)과 함께 `LIMITS.md`에 + Blender가 값이 흐르는 동안 10ms마다 확인(전 50ms, 다시 그리기 요청은 50ms 그대로) | 구현 — loopback 측정 p50 6~7ms·p95 11~27ms(전 p50 25~28ms·p95 48~49ms). **남은 것**: 값에 시각(timestamped 빠른 길)·잇기 중계를 앱 밖으로·앱에서 지연 보여 주기·진짜 Blender CPU(확인 목록 2.10)·물리 출력 측정 | fake-sdk + loopback(real-app 아님) | `where.ts LAT-STAGE-01` |
| Q-12 · LOOP-FIX-01 Delay 없는 고리(0-지연 순환): 소리 계산도 구조 판정처럼 그 연결을 읽지 않음(전엔 판정은 "막힘"인데 소리는 64단계 몰래 펼쳐 값을 지어냄 + 더하기 고리면 계산이 지수로 커져 멈춤 — 60초 넘게 멈추는 것을 시험으로 확인) · 같은 (노드, 시각) 한 번 계산 · 구조 화면에 막힌 이유를 사람 말로 + "Delay 넣어 풀기" 한 번(사람이 고를 때만, 실행 취소 한 번) — LOOP-01·CUT-02·MODEL (2) | 구현 | unit + e2e-fake | `where.ts LOOP-FIX-01` |
| Q-12 · RANDOM-BROKEN-Q(사용자 승인 2026-11-06 "가끔 남기기") 랜덤이 Delay 없는 고리 후보도 남김: 자라난 그물 약 1/6에 진짜 고리 하나(Mapper끼리 Delay 없이 돌아오는 것만), 작품 이름 "· 안 도는 고리 N" + 시작 설명에 밝힘, 소리는 막힌 연결을 뺀 것과 같음, 고리 연결 Delay 하나로 전부 풀림 · `?seed=N`(첫 랜덤을 그 seed로 — 같은 구조 다시 보기) | 구현 — **남은 것**: 다른 종류의 실행 불가 후보(종류가 다른 연결 등), 새 노드 종류 | unit + e2e-fake | `where.ts RANDOM-BROKEN-01` |
| Q-20 · CAUSE-PROBE-01 하나씩 꺼 보기(인터뷰 3라운드 "원인 후보를 하나씩 꺼 보며 확인"): Inspector에 "빼면 소리가 … 달라짐"(실제 소리 엔진과 같은 계산으로 0.5~8초 비교 — 추정 아님) + "잠깐 꺼 보기"(실제 소리에서 그 노드만 0, 작품·실행 취소 기록은 안 바뀜, 결과 화면 소리 표시에 "잠깐 꺼 본 것 N개", 새 작품이면 비움) | 구현 — **남은 것**: MOCK 그림은 따르지 않음(소리만) · TD·Blender 화면 픽셀 → 원인 OP는 여전히 없음(정확히 알 수 없어 VISUAL-01 A 설계도 하지 않음 — TD 쪽은 단계 그림·구조로) | unit + e2e-fake | `where.ts CAUSE-PROBE-01` |
| 남은 것: Q-08 나머지(범용 다리) · Q-13(전체) · Q-15 나머지 · Q-24 · Q-27 · Q-30, 근본(Q-05 DB · Q-10 Closure 나머지 · Q-12 탐색 · Q-18 격리 · Q-20 픽셀 → 원인) | NOT STARTED 또는 설계·실제 앱 필요 — 할 일은 `TASKS.md` | — | — |

## 마스터 플랜 CW (Claude, 2026-11-07, 로컬 브랜치 `cw/p0-p2-from-loopd-9ed4b23` — push 안 함, 패치로 전달)
| CW | 상태 | 시험 등급 | 찾기 |
|---|---|---|---|
| CW-007 기준 작품 A·B | 시험 기준(fixture) — 바람·입자 MOCK, FM 계산 실제 | unit | `where.ts CW-007` · `BENCHMARK_WORKS_CW007.md` |
| CW-008 문서 진실성(app README·매뉴얼 노드 편집) | 구현 | unit | `where.ts CW-008` |
| CW-009 증거 패킷 검사 | 구현 | unit + 실제 git | `EVIDENCE_PACKET.md` |
| CW-200 명령 = 저장 가능(크기·파일 모양·바이트) | 결함 3개 고침 | unit(속성 시험 300회) | `where.ts CW-200` |
| CW-201 화면 조작 방식 = CLI | 시험 | unit/CLI | `tools/equivalence-ui.test.ts` |
| CW-202 v2 → v3 겹침 이유 | 고침(전에도 몰래 잃지는 않음) | unit + fuzz 400 | `where.ts CW-202` |
| CW-203 복구 경계 | 시험(형식 변경 없음) | unit | `recovery-bounds.test.ts` |
| CW-204 라이브러리 저장소 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | **설계만** — LIB-STORE-Q 승인 대기 | 측정 | `LIBRARY_STORE_CW204.md` |
| CW-205 가져오기: 같은 ID 다른 내용 | 고침 | unit + e2e-fake | `where.ts CW-205` |
| CW-206 답 없는 외부 실행 취소 정리 | 결함 고침 | unit(가짜 다리) — real-app 아님 | `where.ts CW-206` |
| CW-207 신뢰 경계 | 시험 + 표 · 포트 가로채기 열린 위험 — PORT-TOKEN-Q 대기 | node(desktop) | `TRUST_BOUNDARY_CW207.md` |
| CW-208 노드 머리 한 줄 = plan | 고침 | unit + e2e-fake + 화면 확인 | `where.ts CW-208` |
| CW-209 회귀 묶음 | 시험 | unit | `regression-cw209.test.ts` |
| CW-300 타입·상태·effect 계약 | 구현(ASSUMPTION: effect 7항목) | unit | `P3_UCR_SLICE_CW300.md` |
| CW-301·303·307·308 계획·제어·단위·출력 일치 | **11-14 집계: 원문 충족**(`R4_TALLY_20261114.md`) · 옛 판정: 시험(301·303·308 DONE, 307 PARTIAL) | unit | `ucr-slice.test.ts` |
| CW-302 실행기 계약 | PARTIAL(공통 인터페이스 없음) | unit | `P3_UCR_SLICE_CW300.md` |
| CW-304 오디오 그래프 확장 | CONDITIONAL(G3, 코드 노드 뒤) | — | `P3_UCR_SLICE_CW300.md` |
| CW-305·306 실제 입자 시뮬레이션 · 바람→입자→소리 | 구현 · 거짓 표시 2개 고침 | unit + e2e(진짜 Web Audio, 장치 없음) + 화면 확인 | `where.ts CW-306` |
| CW-309 자원 수명 | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(50회 계수기 없음) | e2e-fake | `P3_UCR_SLICE_CW300.md` |
| CW-400 시계 이름·바꾸기 계약 | 구현 | unit + e2e | `P4_TIME_LATENCY_CW400.md` |
| CW-401 Fast Path | 시험(앱 안) | unit | `fast-path.test.ts` |
| CW-402 Shadow 준비·arm·commit **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | PARTIAL(모델만, UI·스레드·xrun 없음) | unit | `shadow.test.ts` |
| CW-403·404 지연·오디오 실측 | CONDITIONAL(사용자 PC) | — | `P4_TIME_LATENCY_CW400.md` |
| CW-405 바퀴 비용 모델 | 첫 조각(CPU만) | unit | `perf-model.test.ts` |
| CW-406·407 바깥 입력·원본 기록 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | PARTIAL(장치·UI·포착 연결 없음) | unit | `sensor-input.test.ts` |
| CW-408 입자 최적화 | 실측 병목 1개 고침(7.7→1.2ms, 비트 동일) | unit | `perf-model.test.ts` |
| CW-500 결과의 실제 입자 → 만든 노드 | 구현 | unit + e2e + 화면 확인 | `P5_CAPTURE_CLOSURE_CW500.md` |
| CW-501 한 번의 힘(상태) ≠ 규칙 바꾸기 | PARTIAL(입자만) · REQUIREMENT-GAP 닫음 | unit + e2e | `sim-live.ts` |
| CW-502 기록 ↔ 실제 입자 | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(궤적 미기록) | unit | `P5_CAPTURE_CLOSURE_CW500.md` |
| CW-503 상태 경로 원인 다시 돌려 비교 | 구현(근사 표시) · 결함 1개 고침 | unit | `p5-capture.test.ts` |
| CW-504·505 Closure 계산·저장 | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: 504 PARTIAL · 505 구현 | unit | `closure.ts` |
| CW-506 뜯기 한 줄 | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(G2) | e2e + 화면 확인 | `object-ui.tsx` |
| CW-507 보증 정직 표시(상태 있으면 근사) | 고침 | unit | `fidelity.ts` |
| CW-508 역발명 후보(실제로 돌림, 구별 불가 표시) | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(화면 없음) | unit | `inverse.ts` |
| CW-600 분기 나무·저장 왕복 | 기존 + 시험 | unit | `P6_BRANCH_SKILL_CW600.md` |
| CW-601 병합 상태 경계 알림 | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL | unit | `merge.ts` |
| CW-602 나란히 보기 상태 설명 | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(G2/G3) | 화면 글 | `result-stage.tsx` |
| CW-603 실제 입자에서 이것만 가져오기 | 구현(입자) | unit | `p6.test.ts` |
| CW-604 이을 곳 후보 | **11-14 집계: 완료(자동 검증 범위)**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(화면 없음) | unit | `bindings.ts` |
| CW-605·606 매크로 vs 도구 · 스킬 생명주기·판 고정 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | **11-14 집계: 원문 충족**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(G5, 저장소·화면 없음) | unit | `skill.ts` |
| CW-607 시험 B 전체 | CONDITIONAL(G3/G5) | — | `P6_BRANCH_SKILL_CW600.md` |
| CW-700 능력 목록(한 출처) · AI 파티클 묶음 고정 이름 고침 | 구현 | unit(CLI) | `P7_AI_MAKING_CW700.md` |
| CW-701 AI 작업 계약 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | PARTIAL(화면 연결·Shadow·작은 건 바로 없음) | unit | `P7_AI_MAKING_CW700.md` |
| CW-702 AI 구조 제안 계약 | PARTIAL(가짜 답, 화면 없음) | unit | `ai-plan.ts` |
| CW-703 식 노드(자바스크립트 아님) **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | 첫 조각 + PD-07 이름 붙인 상태·dt · 식 소리(샘플마다, AudioWorklet) · 임의 코드는 CODE-NODE-Q 대기 | unit + e2e(진짜 AudioWorklet) + 화면 확인 | `model/expr.ts` · `loop/expr-voice.ts` · `PD07_SOUND_LAW.md` |
| CW-704 제한된 고치기 반복 | PARTIAL(가짜 답) | unit | `ai-plan.ts` |
| CW-705 차용 기법 기록 | 문서 | — | `P7_AI_MAKING_CW700.md` |
| CW-706·707 AI 과제 비교·다중 모델 | CONDITIONAL(실제 모델·앱·비용) | — | `P7_AI_MAKING_CW700.md` |
| CW-800 상태 식(prev·px) · 미지원 법칙 | 구현 | unit | `P8_OPEN_RULES_CW800.md` |
| CW-801 입자 관계 규칙(Attract·Lag·Radius) | 구현 | unit | `particles.ts` |
| CW-802 법칙이 다른 후보 → 버전 | 구현 | unit + e2e | `law-variants.ts` |
| CW-803 결과에서 원리 재발명 | 구현(CW-508 위) | unit + e2e | `invent.ts` |
| CW-804 관계 이식: 결합 발진기(Kuramoto) | 구현 | unit | `oscillators.ts` |
| CW-805 끌기 조작기 | 구현(기본 노출은 유예) | unit + e2e | `gesture-control.ts` |
| CW-806 여섯 능력 한 작품 | CONDITIONAL(G5 사용자 작품) | — | `P8_OPEN_RULES_CW800.md` |
| LIB-STORE-Q · PORT-TOKEN-Q | 구현 | unit + node + loopback + Windows 실행본 | `P8_OPEN_RULES_CW800.md` |
| AI 적용 규칙(인터뷰 7라운드) · AI 구조 제안 화면 | 구현(가짜 AI) | unit + dom + e2e | `ai-apply-policy.ts` |
| WIN-BUILD Windows 묶기·켜 보기 | 구현 | GitHub windows-latest | `.github/workflows/windows.yml` |

## BUILD_SPEC_20261109 개발 패킷 (PK-00~20) — 스펙은 계획 브랜치 `docs/master-execution-plan-20261106`
상태는 이 표에만. 보고서는 `pk-reports/PK-NN.md`(스펙 §31 형식). **독립 검토 전에는 DONE으로 쓰지 않는다**(스펙 §27).
| 패킷 | 상태 | 최고 시험 등급 | 독립 검토 | 비고 |
|---|---|---|---|---|
| PK-00 SOURCE GATE | IMPLEMENTED (`node app/tools/source-gate.ts`) | unit 23 + 실제 저장소 21패킷·링크 291개 실행 | **검토함**(독립 검토 2026-11-09: 스펙의 승인 등급·사람 증거 위치 검증·수동/자동 충돌 표·닫힌 issue≠완료 확인은 없음, 기본 `check`는 UNREAD여도 0 — `--require-read` 필요) | 원문 20개 UNREAD 남음 · `pk-reports/PK-00.md` · `reviews/INDEPENDENT_REVIEW_PK00-05_20261109.md` |

| PK-01 Windows CI 복구 | IMPLEMENTED(PR #67 통합) — 같은 SHA windows 3연속 통과(a8c8c1c), 실패 주입 7종, 퓨즈 실측 · 이전: 원인 2개 고침(포장 누락 mcp-hub.cjs / CSS 절대 경로·data: 글꼴). **원인은 정황 확정**: 고친 뒤 부팅·smoke 통과, 고치기 전 판을 부팅 확인으로 돌린 기록은 없음(독립 검토) | de20838 windows 전체 통과 1/3 · check 통과 | **UNVERIFIED** | 같은 SHA 3연속 통과·사용자 PC ZIP 열림 남음 · `pk-reports/PK-01.md` |
| PK-02 Blender MCP 뒤 그림 복귀 | IMPLEMENTED — 영구 꺼짐 → 쉬었다 다시(Breaker) · 장 번호(짓기 끝난 뒤 기준) · reset/status · 파일 열기에도 이어짐 · 재연결 30번 누수 없음 · 네 상태 따로 · 최소화 이유(PR #69 통합) | fake-sdk python 77 · loopback node · unit | 독립 검토 반영(1차) | **real-app 안 함**(새 다리를 사용자 Blender에 설치해야 함 — 승인 대기) · `pk-reports/PK-02.md` |
| PK-03 Live 쓰기 멈춤 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | PARTIAL(PR #68 통합: Max 같은 꼴 고침·재연결 소란·trace·쓰기 가능 판정·사람 우선·검토 반영 · 그물 멈춤 자동 되돌리기는 끔 MESH-RESTORE-Q) — 1차: 쓰기마다 전체 구조 다시 읽던 것 제거 · 쓰기 대기열(틱에서, 최신만) · 끊기면 쓰기 버림 · 멈출 때 CAS 되돌리기 · 기록(stats) | fake-scheduler node 7(+기존 bridges) · 옛/새 LOM 호출 비교 10번/초 48,840→5,021/s | **UNVERIFIED** | **real-app 안 함**(빈 시험 세트에서 10분 — 3A-PK03) · `LIVE_WRITE_SAFE`는 꺼 둔 채 · `pk-reports/PK-03.md` |
| PK-04 공통 실행 계약 | IMPLEMENTED — `loop/executor-contract.ts`(읽어 내는 계약, 저장 형식 불변) | unit 8 | **UNVERIFIED** | W1 FM 노드 mock 플래그 불일치 발견 → 고침(작품 1에서만, fixture 한 줄) · `pk-reports/PK-04.md` |
| PK-05 선택 계약 v0 | 계약 `loop/selection-contract.ts` + 결과 화면 연결(앱 그림·TD 합성 위 장 근거·오래된 장) · `pk-reports/PK-05.md` `loop/result-selection.ts`(고른 것 → 누가 만들었나·근거, 고른 물체 패널) | unit 5 · e2e 1줄(artwork PD-03, CI) | **UNVERIFIED** | TD 장 번호·받은 시각(오래된 장 판정)은 B 다음 일 · TD/Blender 물체 고르기는 PK-06·07 |
| PK-18 외부 쓰기 거래 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | 계약 v0만 — `loop/external-transaction.ts`(상태 기계·기록) · 데스크톱·다리 연결 NOT STARTED(C 배정) | unit 5 | **UNVERIFIED** | 이 전까지 새 자동 쓰기 켜지 않음(사용자 규칙 5) |
| PK-12 AI 관찰 루프 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | PARTIAL — 1단계 `loop/evidence-observer.ts`(고치기 반복에 실행 계약 근거, 새로 생긴 문제만) · AI 패널 연결 | unit 3 | **UNVERIFIED** | 실제 AI 두 경로 비교·PCM/선택 증거 묶음 남음 · `pk-reports/PK-12.md` |
| PK-08 소리 구간 선택 | IMPLEMENTED(PR #70 통합 + 결과 화면 '소리 고르기') — 목소리별 탭·STFT 대역 몫·이유·규칙 열기·뜯기·다른 소리에 잇기 | unit 26 · jsdom · e2e 3(로컬 CI) | UNVERIFIED | 귀로 듣기·외부 소리(Max·Live) 범위 밖 · `pk-reports/PK-08.md` |
| PK-06 Blender 물체 선택 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | IMPLEMENTED(다리·해석·패널 + 앱 연결 통합) · R0-PICK-TRACE-01: "구조에서 보기"가 고른 물체를 구조에서 골라 줌(코드·unit·브라우저, **네이티브 UNVERIFIED**) | real-app(295eff8 B-b·B-c, 11-11 EXTERNAL-PATH Cube 면 4) · 구조 추적 고침은 unit + e2e-fake | **UNVERIFIED** | `pk-reports/PK-06.md` · `pk-reports/R0-PICK-TRACE-01.md` |
| PK-07 TD 합성 선택 | IMPLEMENTED(TD 다리·앱 어댑터·결과 화면 연결) | real-app(295eff8 T-a~T-c) | **UNVERIFIED** | 몫은 "재구성" 등급 · `pk-reports/PK-07.md` |
| PK-09 조각 상태·궤적 | IMPLEMENTED(구간별 EXACT/BOUNDED/DIVERGED/UNVERIFIED) | unit · e2e(브라우저) | **UNVERIFIED** | `pk-reports/PK-09.md` |
| PK-10 다른 작품에 이식 | IMPLEMENTED(mount·plan-form-reach 반영) | unit · e2e(브라우저) — 한 세션 한 바퀴 `e2e/r0-one-lap.spec.ts` | **UNVERIFIED** | `pk-reports/PK-10.md` |
| PK-11 분기·부분 채택·충실도 | IMPLEMENTED(STATE-SWITCH-01·TIMELINE-EDIT-01 포함) | unit · e2e(브라우저) | **UNVERIFIED** | `pk-reports/PK-11.md` |
| PK-13 새 계산법 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | **GATED**(ADR-02 결정 전) — 설계 비교만, 제품 코드 없음 | — | — | PR #90(미병합, 비교 보고 미완성) |
| PK-14 기여·인과 검증 | IMPLEMENTED(앱 안 개입 실험) · 외부 개입은 설계만(꺼 둠) | unit · e2e(기록 궤적 위) | **UNVERIFIED** | `pk-reports/PK-14.md` |
| PK-15 .maxpat 분석 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | IMPLEMENTED(읽기만) · `MAXPAT_WRITE_ENABLED=false` | unit · fixture | **UNVERIFIED** | real-app 없음 · `pk-reports/PK-15.md` |
| PK-16 .blend/.toe 분석 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | IMPLEMENTED(읽기만 · 분석 사본 (b) 반영) · `EPL_SOURCE_EXPERIMENTS=false` | fake-sdk · unit · e2e-fake | **UNVERIFIED** | 권한 있는 실제 파일로 real-app 없음 · `pk-reports/PK-16.md` |
| PK-17 도구(Skill) 재사용 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | IMPLEMENTED · 요청 (2)(3) 보류 | unit · e2e(브라우저) | **UNVERIFIED** | `pk-reports/PK-17.md` |
| PK-19 UI/DX | PARTIAL(키보드·고대비 고침) — **미병합 PR #89** | PR 안 시험만(통합 브랜치에서 안 돎) | **UNVERIFIED** | 사용자 지시로 중단된 부분 작업 |
| PK-20 검증·배포 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | IMPLEMENTED 1단계(시험용·배포용 묶음 분리) | Linux에서 실제 Electron 바이너리(E3) | **UNVERIFIED** | Windows 실행·사용자 PC real-app UNVERIFIED · `pk-reports/PK-20.md` |

> 위 12줄은 2026-11-11 R0 인벤토리에서 보고서 머리말·요청 반영 기록·`REAL_APP_CHECKLIST.md` 2C를 옮긴 것(등급을 올리지 않음, 보고서 본문 전체를 다시 검토한 것은 아님). 앞의 PK-12·PK-18·PK-08 줄은 통합 전 상태로 적혀 있어 낡았을 수 있다 — 고치지 않고 둠(보고서가 정본).

## R0 순환 작업 (CW-ITERATIVE-WHOLE-01 · ORCA-AUTONOMY-01) — 계약·검토 기록은 `orca-handoff-20261111/`
| 작업 | 상태 | 최고 시험 등급 | 독립 검토 | 비고 |
|---|---|---|---|---|
| R0-SIMREACH-01 | IMPLEMENTED | unit · 브라우저 | Codex PASS(좁은 계약만) | `pk-reports/R0-SIMREACH-01.md` |
| R0-STATE-REDO-01 | IMPLEMENTED | unit · 브라우저 | Codex PASS(고침 1/3, 좁은 계약만) | `pk-reports/R0-STATE-REDO-01.md` |
| R0-STATE-FEEDBACK-01 | WIP 보존 — **고침 3/3 소진 · UNVERIFIED**(가끔 알림이 안 보이는 원인 미확정) | unit · 브라우저 · 네이티브 일부 | 미통과 | 네 번째 고침은 사용자 재승인 뒤에만 · `orca-handoff-20261111/R0-STATE-FEEDBACK-01-FINAL-STOP.md` |
| R0-EXTERNAL-PATH-01 | 진단(제품 변경 없음) — Blender 실기기 관찰 확보 · 원문 게이트 미완(BLOCKED) | real-app(Blender, 11-11) | 대기 | `pk-reports/R0-EXTERNAL-PATH-01.md` |
| R0-PICK-TRACE-01 **[낡음 → 맨 아래 "2026-11-12 R4-0 갱신" 표가 이김]** | 코드·시험 제출 · **PT05 네이티브 UNVERIFIED**(완료 아님) | unit · e2e-fake | 대기 | `pk-reports/R0-PICK-TRACE-01.md` |
| R0-BENCH-CLIP | 고침(라이브러리 서랍 안 조각 작업대 글·닫기 단추가 오른쪽으로 잘림) | 브라우저 화면 재기·사진 | 없음 | `R0_DEMO00_INVENTORY_20261111.md` F-2 |
| R0 한 바퀴(한 세션) | 시험 추가 `e2e/r0-one-lap.spec.ts` | e2e(브라우저) | 없음 | 외부 프로그램·실제 AI·Windows 없음 |
| OPS-COST-01 | IMPLEMENTED(`tools/orca-pipeline/`) | 파이프라인 시험 17 | Codex PASS(고침 2/3) | 제품 기능 아님 · `pk-reports/OPS-COST-01.md` |
| R0-NOTICE-SWALLOW-01 | 고침(앞 알림이 닫히는 순간에 온 새 알림이 삼켜짐 — FEEDBACK "가끔 안 보임"의 재현된 원인) | e2e(브라우저, 고치기 전 빨강) | 없음 | 고친 뒤 전체 검사 안 돌림 · `pk-reports/R0-NOTICE-SWALLOW-01.md` |

## 2026-11-12 R4-0 갱신 — 낡은 줄 바로잡기 + R1~R3 (근거: `R4_PRECHECK_AUDIT_20261112.md` · `CURRENT_STATE.md` R1~R3 · `REAL_APP_CHECKLIST.md`)
- **2026-11-26 FINAL-COMPLETION 전수조사 갱신(이 절보다 이김):** R4 139개의 지금 판정은 [final/SURVEY_E_R4.md](final/SURVEY_E_R4.md) 2절 표(스크립트로 셈)다. 완료·검증 53 · 구현 완료·검증 필요 34 · 부분 13 · 결함 4(PK-04·PK-19·CW-903·CW-906 — 고친 뒤 재판정 없음) · 미구현 1(CW-905) · 사용자·실기기 27 · 차세대 7. 11-22 R4_REMAINING 뒤 바뀐 것까지 반영했다. 전체 완성도·결함은 [FINAL_COMPLETION_MASTER_PLAN.md](FINAL_COMPLETION_MASTER_PLAN.md). 조사 에이전트 판정이며 독립 판정 아님.
- 위 표들과 다르면 **이 표가 이긴다**(옛 줄은 지우지 않고 표시만 함). 등급은 올리지 않았다 — 실기기 칸은 `REAL_APP_CHECKLIST.md`에 줄이 있는 것만.
- **한계:** 이 갱신은 구현자(Claude) 자체 감사에 기댄다(독립 검토 아님). 감사는 조건 139개를 읽고 증거를 이었지만, 원문 "시험" 줄의 **개별 수용 시험을 하나씩 대조하지는 않았다** — 그러므로 아래 "감사 판정"의 **완료도 "전수 검증 완료"가 아니다**. 개별 대조가 끝난 항목만 따로 "대조함"이라고 적는다(지금 0개).

| ID | 예전 등록부 | 지금 상태(11-12) | 최고 시험 등급 | 감사 판정 | 남은 것 |
|---|---|---|---|---|---|
| PK-03 Live 쓰기 멈춤 | PARTIAL | PARTIAL 그대로 — H1~H6 끝난 기록 없음 | fake-sdk · real-app 일부(L1~L6) | 부분 완료 | hang 0을 10분·2중 고리로 · Live 세트 필요 |
| PK-06 Blender 물체 선택 | 네이티브 UNVERIFIED | 구현 · "구조에서 보기" 실기기 확인(R1 PT05) | real-app(Windows Blender 5.2) | 부분 완료 | GN 인스턴스·가려진 물체·여러 카메라 |
| PK-12 AI 관찰 루프 | PARTIAL 1단계 | PARTIAL — 실제 Claude 값 제안은 실기기에서 됨(R1·R3) | unit · real-app(값 제안만) | 부분 완료 | PCM/영상 증거 묶음을 실제 모델에 · 두 경로 비교 |
| PK-13 새 계산법 | GATED(비교 미완성, PR #90) | **GATED 그대로 · 제품 코드 0** — 비교·측정 보고는 끝남(`pk-reports/ADR-02-comparison-R3.md`, PR #96) | 측정 스크립트만 | 미구현 | **ADR-02 결정(R3-Q2)** |
| PK-15 .maxpat 분석 | 읽기만 · real-app 없음 | 읽기만(쓰기 꺼 둠) · 공개 패치 1건 · 제어 고리 추정 표시(R3) | unit · real-app(M1·M2, 11-08) | 부분 완료 | 사용자가 준 새 패치 · `.amxd` |
| PK-16 .blend/.toe 분석 | real-app 없음 | 읽기만 · 실제 .blend → 분석 사본 → 원리 → 도구(R1) · TD 장면 원리(R2, 시험 네트워크) | real-app(Windows, 내가 만든 파일) | 부분 완료 | 창작자 원본 2개(UA-004) |
| PK-17 도구 재사용 | 요청 (2)(3) 보류 | 구현 · 재사용(R2)·조합(R3) | unit · e2e · 묶인 앱 · real-app(도구 저장) | 완료(개별 시험 대조 전) | 보류분 · Windows에서 B/C 작품에 손으로 |
| PK-18 외부 쓰기 거래 | 계약만 · 다리 NOT STARTED | **구현** — 데스크톱·다리 연결 · 실기기 T1·T2·T3·T6 ✅ · **T4 ✅(11-13, Blender 복사본 → 실행 취소)** | real-app(TD · Blender) | 부분 완료 | T5(짓기 중 끊김) · 다시 열기 · 실행 취소 뒤 안내 글 남음 |
| PK-19 UI/DX | PARTIAL · PR #89 미병합 | 그대로 + R1~R3 사용성 고침 | PR 안 시험 | 부분 완료 | 디자인 승인 |
| PK-20 검증·배포 | 1단계 · Windows UNVERIFIED | 묶음 분리 · **묶인 앱 검사 `check:packaged`** · Windows ZIP 실행 확인 | 묶인 앱(Linux Electron) · real-app(Windows 실행) | 부분 완료 | golden 증거 패킷 · 다른 기기 · 30회 재연결 |
| WIN-BUILD-Q | 대기 | 구현(`.github/workflows/windows.yml` · `tools/package-windows.sh`) — 릴리즈 올리기는 사용자 | Windows CI(a8c8c1c 3연속) | — | 지금 브랜치의 Windows CI는 안 돌림 |
| CW-204 라이브러리 저장소 | 설계만 | 파일 저장소 구현(`desktop/library-store.cjs`) · Windows에서 파일로 남음 | unit · node · real-app | 부분 완료 | 대량 캡처·손상·부분 쓰기 측정 |
| CW-402 Shadow | 모델만 | 모델 + e2e shadow-apply·scene | unit · e2e | 부분 완료 | UI 전체·스레드·xrun · GAP-008 결정 |
| CW-406·407 바깥 입력 | 장치·UI 없음 | MIDI·마이크 입력 노드(가짜 장치 e2e) · Live 노브 실기기(L5) | unit · e2e · real-app(L5만) | 부분 완료 | **실제 MIDI·마이크 장치** |
| CW-605 도구 고치기·새 판 | **11-14 집계: 원문 충족**(`R4_TALLY_20261114.md`) · 옛 판정: PARTIAL(화면 없음) | 구현(저장·고치기·새 판·휴지통) | unit · e2e · real-app(저장) | 완료(개별 시험 대조 전) | — |
| CW-606 스킬 생명주기 | PARTIAL | 시험 통과/등록 분리 · 판 고정 | unit · e2e | 부분 완료 | 권한 · AI 초안 |
| CW-701 AI 작업 계약 | 화면 연결 없음 | 화면 연결 · 범위 = 고른 노드 아무거나(R3) · 바로/검토 | unit · e2e · real-app(Claude) | 부분 완료 | 비용·권한 경계 표시 |
| CW-703 식 노드 | 첫 조각 | 식 노드·식 소리(진짜 AudioWorklet) · 묶인 앱 통과 | unit · e2e · 묶인 앱 | 완료(개별 시험 대조 전) | 임의 코드는 ADR-02 |
| R0-PICK-TRACE-01 | PT05 UNVERIFIED | PT05 실기기 확인(11-12 07:1x, 새 공장 Blender) | real-app | — | TD 쪽(PICK-TRACE-02)은 전용 TD 프로젝트 필요 |

### R1~R3에서 생긴 것
| 작업 | 상태 | 최고 시험 등급 | 독립 검토 | 비고 |
|---|---|---|---|---|
| PACKAGED-E2E(R1) 묶인 앱 화면 시험 | 구현 — 11-12 R3-034cf7d: 58 중 56 통과 → 제외 목록·시간 한도 고친 뒤 다시(결과는 `CURRENT_STATE.md`) | 묶인 앱 | 없음 | `where.ts PACKAGED-E2E` |
| TEAR-SEPARATE-01(R2) 움직임·빛 따로 뜯기 | 구현 | real-app(Blender 5.2) | 없음 | PR #95 |
| AI-GROUP-ANY · EXT-LINK-ANY(R3) | 구현 | e2e · real-app(R3-c1067e6) | Codex 2차: 차단 결함 없음 | 양방향 잇기 실기기 안 함 |
| MIC-INPUT-01(R3) 마이크 입력 | 구현 — **실장치 미검증** | unit · e2e(가짜) · 묶인 앱 권한 | Codex 2차: 차단 결함 없음 | 사용자 없이 안 켬 |
| EXT-TEAR-ANY(R3) Max·Live 단계 뜯기(보관만) | 구현 — Max 실기기 ✅(11-12) · **Live 미검증** | real-app(Max 9) | 없음 | 꽂기는 없음(그렇게 말함) |
| ADR-02 비교·측정(R3) | 보고만(제품 코드 0) | 측정 스크립트 | Codex: PASS-WITH-NOTES | R3-Q2 대기 |
| MIC-LINE-OVERLAP(11-12 실기기에서 찾음) | 고침 | e2e | 없음 | Windows 재확인 안 함 |
| 흔들리던 시험 3개(PD07-POLL-BUDGET · STATE-REDO-FLOW-WAIT · PACKAGED-TIMEOUT) | 원인 확정 · 기다림만 조건 기반으로(기준 그대로) | 고친 뒤 18/18 반복 | 없음 | `where.ts <ID>` |
| R0-STATE-FEEDBACK-01 | 그대로 — 고침 3/3 소진 · UNVERIFIED | — | 미통과 | 네 번째는 사용자 재승인 뒤 |
| EXPR-CLOSURE-01 (ADR-02 ① · PK-13의 첫 단, 11-12 위임) | 구현 — **사용자 PC 미검증** · PK-13 전체는 미완(②·③ 승인 전) | unit · e2e(실제 Chromium 소리 스레드) · 묶인 앱 | PR 본문 | `pk-reports/EXPR-CLOSURE-01.md` |
| EXPR-MEMORY-01 `delay(값, 초)` (ADR-02 ②의 언어 조각, 11-13 · **USER_APPROVED 11-13 12:34 유지** — 전: 사용자 확인 대기**) | 구현 — 귀·사용자 PC 미검증 | unit · e2e(실제 Chromium 소리 스레드) · 묶인 앱 | PR 본문 | `pk-reports/EXPR-MEMORY-01.md` |
| 구조 개선 브랜치 통합(STRUCT-WIRING-01~03 · NOTICE-QUEUE · IPC-PARITY · 구조 지킴) — **USER_APPROVED 11-13** | 작업 브랜치에 합침(main 아님) · Windows 묶음에서는 안 켜 봄 | unit · e2e · 데스크톱 | 그 브랜치의 검토 기록 + PR 본문 | 통합 뒤 흔들리는 시험 1(`fragment-state-feedback` 좁은 창) 열림 |
| R4 이어 하기(11-13 12:34 결정): NOTICE-INLINE · PK-19(PR #89) 통합 · SEG-THUMB-CLICK · JS-BOX-WAV-01 · SPIN-UNDER-PARTICLE | 구현 — 귀·사용자 PC 미검증 | unit · e2e · 묶인 앱(PD-03 24/24 · WAV 3/3) | PR #100 본문 | `CURRENT_STATE.md` "R4 이어 하기" |
| JS-BOX-01 자유 JS 상자(ADR-02 ③ 첫 조각 · QuickJS 격리 · 조절값용 · 두 단계 — 새 패키지 **USER_APPROVED 11-13**) | 구현 — 실제 AI 코드·사용자 PC 미검증 · 임시 선택(ASSUMPTION) 있음 | unit(진짜 QuickJS) · e2e(실제 Chromium Worker · 배포본 CSP) · 묶인 앱 · Codex 1차 FAIL → 고침 → 2차 PASS-WITH-NOTES | PR #100 본문 | `pk-reports/JS-BOX-01.md` |
| EXPR-WASM-01 식을 우리가 짠 WebAssembly로(ADR-02 ② 소리 쪽 · CSP 한 낱말 — **USER_APPROVED 11-13**) | 구현 — 귀·사용자 PC 미검증 · 그림(GLSL) 쪽 안 함 | unit(해석기와 비트까지) · e2e(실제 Chromium 소리 스레드) · 묶인 앱 · Codex PASS-WITH-NOTES | PR #100 본문 | `pk-reports/EXPR-WASM-01.md` |
| EXPR-PICTURE-01 식 그림(ADR-02 ② 그림 쪽 · 사용자 21번 (가) 확정 11-13 20:13 — `u`·`v` 그림 식에서만) | 구현 — 사용자 PC GPU·눈으로 보기 미검증 · 한 화면 한 장(결과 그림 입력이 하나만 받음) | unit(좌표·거절·저장) · e2e(진짜 Chromium · 소프트웨어 GL 픽셀 색 · CPU 대체 · 이유 줄) · 큰 비교 도구 따로 | `CURRENT_STATE.md` EXPR-PICTURE-01 |
| MAXPAT-FILE-ENTRY-01 Max 파일의 원리(PK-15 요청 4절 화면 입구 · 11-14) | 구현 — 파일 읽기(실행본은 원본 옆 사본) → 원리 후보 → 작품에 넣기 → 도구 → 다른 작품. 조각 라이브러리·새 패치 내보내기·실행 중 비교는 아직 | unit 6 · e2e 3(fixture 패치 · 가짜 데스크톱) | 실제 Max 패치·Windows 실행본 미검증(요청 표 23번) | 부분 완료 | 사용자 패치 · 실제 Max 값 비교 |
| PACKAGED-NEW-01 묶인 앱 검사에 식 그림·자유 JS 재현(11-14) | `e2e/save.ts` · 묶인 앱 목록에 두 시험 | 묶인 앱(Linux Electron) 4/4 | 운영체제 저장 창·디스크 쓰기는 안 봄 | 완료(그 범위) | Windows 실행본에서 저장 창 |
| JS-BOX-REPLAY-02 조각 작업대에서 고친 자유 코드로 다시 계산(11-14) | 구현 — 같은 입력·시각·출발 상태로 상자에서 다시 계산 · 승인 규칙 그대로 · 기록 재현과 따로 보임 | unit 3(진짜 QuickJS) · e2e(확장) · 묶인 앱 | 속 상태·난수는 처음부터(화면이 말함) · Windows 실행본 미확인 | 완료(그 범위) | — |
| SHADOW-TICK-01 다음 마디에 적용 — 준비 끝 ≠ 처리한 바퀴(요청 표 22번 "코드로" · 11-14) | 구현 — 제때 준비면 처음 닿은 바퀴에서 한 번 적용·지연량 기록 · 늦은 준비·긴 정지는 TIME-01 정책 그대로 | unit +5 · shadow-apply 브라우저 3/3 · 묶인 앱 8/8 | 실제 느린 PC에서는 미확인 | 완료 | — |
| R4 반복 1차(11-14): CW-904 · CW-309 · CW-1002 · CW-604 · CW-008 · CW-603(다른 매체) | 구현·검증(혼자 할 수 있는 범위) — 항목별 증거·남은 것은 `R4_LOOP_PROGRESS_20261114.md` | unit +20 · e2e +3 | 실기기·사용자 확인은 요청 표 | 부분 완료(사용자 몫 남음) | 요청 표 10~15·20·23 |
| R4 반복 2차(11-14): CW-307 · CW-601 · CW-504 · CW-906(글 쓰기) · CW-001 · CW-002 | 구현·검증(혼자 할 수 있는 범위) — `R4_LOOP_PROGRESS_20261114.md` 10~10k | unit +9 · e2e +1 | 기능 결정·독립 검토는 요청 표 24~27 | 부분 완료(사용자 몫 남음) | 요청 표 10~15·20·23~27 |
| R4 반복 3차(11-14 밤): CW-506 · CW-307 화면 · Codex 독립 검토 1·2차 반영(PK-04·CW-006·CW-309·CW-601·CW-1002·JS-BOX-REPLAY-02) · 139개 집계 | 구현·검증 — `R4_TALLY_20261114.md` · `R4_REVIEW_CODEX_20261114.md` | unit +17 · e2e +3 | 요청 표 27~29 | 부분 완료(사용자 몫 남음) | 요청 표 10~15·20·23~29 |
| R4 반복 4차(11-14 밤, 사용자 19:53): Codex 3·4차 재검토 · CW-003 대조·어긋남 시험 · CW-903 숫자 칸 뜻(템포·작업대 결함 고침) · CW-407 소리 포착 끊김·잘림 · PK-04 실제 계산 목록 · PK-05 화면 흉내 · CW-607 생성 구조 판정 도구 | 구현·검증 — `R4_TALLY_20261114.md`(70/139) · `R4_REVIEW_CODEX_20261114.md` 3·4차 · `Q01_Q30_CROSSWALK_20261114.md` · `CW607_THIRD_PARTY_CHECK_20261114.md` | unit +16 · e2e +4 | 요청 표 27~30 | 부분 완료(자동 범위 +3: CW-003·CW-006·CW-606) |
| JS-BOX-REPLAY-01 화면 검증(자유 JS 다시 돌려 견주기) | (A) 기록 재현 구현·화면 검증 · **(B) 고친 코드로 다시 계산 없음(남은 범위)** | e2e(조각 작업대 단추 · 난수 글 EXACT · 승인 전 0 · 새로 연 앱) | `CURRENT_STATE.md` JS-BOX-REPLAY-01 |

