# USER-ACTION-QUEUE — 사용자 개입 요청 단일 대기열

**위치:** `claude/pk-00-20-build/docs/working/USER_ACTION_QUEUE.md`. 최신 기록은 이 브랜치의 동일 파일에 누적한다. 다른 브랜치는 해당 파일로 링크한다.
**운영 규칙:** [ORCA-AUTONOMY-01](ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL_20261110.md). **2026-11-10 현재:** 이 운영 방식 도입 시점에 확인된 **미해결 사용자 요청 항목은 아직 없음**. 과거 프로젝트의 미승인 결정을 자동으로 RESOLVED로 간주하지 않는다.

## 빠른 요약
- OPEN(사용자 처리 대기): 3건(UA-20261112-001 TD 다리 새로 고침 · UA-20261111-001·004 — 001·004는 사용자가 집에서 PC로 하기로 함, 11-11 13:2x) · CANCELLED 1건(003) — 2026-11-11 클라우드 세션(Claude)이 실제 근거로 추가
- BLOCKED(해당 작업 차단): 0건 — PT05는 11-12 07:1x 실제 Windows 실행본 + 새 공장 Blender에서 확인됨(`CURRENT_STATE.md` 반복 5). UA-20261111-001의 **남은 몫**: 실제 TouchDesigner 쪽 한 바퀴(전용 새 TD 프로젝트가 열려 있어야 함 — 11-12에는 사용자 프로젝트 `NewProject.1.toe`가 열려 있어 `/cw_probe` 설치를 하지 않음) · 2C절 소리 고르기(S-a·S-b)·B2·PK18-T4·T5 재확인
- RESOLVED: 1건(002)

> 건수는 **수동 작성한 초기 기준선**이다. 앞으로 에이전트가 항목을 추가하거나 해결할 때 실제 상태와 함께 갱신한다.

## 항목
| ID | 날짜(KST) | R/Task 및 막힌 작업 | 사용자가 할 일 | 출처·파일·승인 필요사항 | 의존성/대안 | 우선순위 | 상태 | 증거 |
|---|---|---|---|---|---|---|---|---|
| UA-20261111-001 | 11-11 13:1x | R0-PICK-TRACE-01 **PT05**(네이티브 확인) · R0 진입 기준 "실제 Blender/TD 그림에서 한 바퀴" · `REAL_APP_CHECKLIST.md` 2C의 "다음 실행본" 재확인 묶음(S-a·S-b 소리 고르기, B2-6 가려진 창, PK18-T4·T5, B2-1~4·7·8) | **PC에서 Claude 데스크톱 앱으로 이 채팅(또는 PC의 Claude Code 세션)을 열어 PC를 이어 주기** — 그러면 Claude가 agent-desktop으로 이어서 함 | 분류 REAL_APP_TEST. 클라우드 세션은 Windows·Blender·TD에 닿지 않음. 새 설치·내려받기 없음(기존 로컬 런타임으로 다시 묶음) | 막힌 것: PT05, 실기기 재확인. 안 막힌 것: 코드·unit·브라우저 시험. 대안 없음(가짜 데스크톱 시험은 대신하지 않음) | 높음 | OPEN | `pk-reports/R0-PICK-TRACE-01.md` "PT05 재개 순서" |
| UA-20261111-002 | 11-11 13:1x | R0-STATE-FEEDBACK-01(고침 3/3 소진 · 가끔 실패 알림이 안 보이는 원인 미확정) | **네 번째 시도를 할지 정하기:** (가) 원인 재현만 먼저(알림 칸 하나를 옛 알림의 닫힘이 지우는지 — 가설) (나) 지금 WIP 그대로 두기 (다) 되돌리기. 권장 (가) — 원인을 모르고 고치면 또 소진 | 분류 USER_DECISION. ORCA-AUTONOMY-01 §1(같은 작업 고침 최대 3회 — 새 이름으로 4번째 금지) · `orca-handoff-20261111/R0-STATE-FEEDBACK-01-FINAL-STOP.md` | 이 작업만 대기. 다른 R0 작업은 계속 | — | **RESOLVED**(사용자 11-11 13:25 "가로 하자") | 원인 재현함 → 알림 칸 결함으로 드러나 따로 고침: `pk-reports/R0-NOTICE-SWALLOW-01.md`. FEEDBACK 자체 판정은 그대로 UNVERIFIED(Codex 몫) |
| UA-20261111-003 | 11-11 13:1x | 요청 PK-17-skill (3): 외부 파일에서 읽은 **원리 기록**을 라이브러리 어디에 둘지(지금은 외부 조각 자리뿐, 조각에 원본 파일 칸 없음) | **"코드로"(기존 외부 조각 항목에 원리 기록을 붙이는 규칙을 Claude가 정함) / "새 기능으로"(원리만 담는 라이브러리 자리 — GPT와 상의)** 중 고르기. FIX-OR-FEATURE-01 | 분류 USER_DECISION. `parallel/requests/PK-17-skill.md` 반영 상태 (3) | 막힌 것: DEMO-03의 "원리 → 라이브러리 → 다른 작품" 중 보관 한 칸. 원리를 작품에 넣기·도구로 저장은 지금도 됨 | — | **CANCELLED**(잘못 올린 항목) | 사용자가 2026-11-09에 이미 "코드로"로 정했고 구현돼 있음(커밋 메시지 "PK-17 요청 (3) 사용자 '코드로'" — 원리 기록을 라이브러리 원리 칸에 남김, `addPrinciple`). 요청 파일의 "(3) 보류" 메모가 그 커밋보다 먼저 쓰여 낡았던 것을 그대로 믿은 실수. 2026-11-11 13:2x 사용자도 "권장대로"(= 코드로)라고 답함 — 새로 할 일 없음 |
| UA-20261111-004 | 11-11 13:1x | DEMO-03 실제 파일 한 바퀴(F 기능군이 fixture에만 머묾) | **직접 만든(또는 권리가 분명한) `.blend` / `.toe` / `.maxpat` 파일 하나를 `문서\Creative-Workstation` 아래에 두고 알려 주기**(사본으로만 읽음, 원본 안 바꿈) | 분류 USER_MATERIAL · LICENSE_RIGHTS. 계획 §4-5 "첫 파일은 권한 있는 실제 프로젝트, fixture는 보조". 공개 프로젝트 자동 수집은 미지원(계획상 R2) | 막힌 것: F의 real-app. UA-001(PC 연결)도 필요 | 중간 | OPEN | — |
| UA-20261112-001 | 11-12 10:0x | 실제 TouchDesigner 쪽 한 바퀴(R0-PICK-TRACE-02 · TD 단계 뜯기 · C/D 기능군의 TD 몫) | **TD Textport(Alt+T)에서 한 줄 실행:** `f = r'C:\\Users\\User\\orca\\workspaces\\cw-verify-r0\\Creative-Workstation-R1-deb48bb-Windows\\integrations\\touchdesigner_refresh_bridge.py'; exec(open(f, encoding='utf-8').read(), dict(globals(), __file__=f))` — `/cw_probe` 안의 앱 다리 글만 새 판으로 바꿈(다른 연산자·네트워크 그대로). 그 뒤 앱을 켜면 결과에 TD 그림이 떠야 함 | 분류 REAL_APP_TEST. 이 세션은 외부 프로그램 상태를 바꾸는 실행이 막혀 있음(안전 장치 — 우회 안 함) | 막힌 것: TD 그림·고르기·구조·뜯기 네이티브 확인. 안 막힌 것: 나머지 전부 | 중간 | RESOLVED(11-12 11:5x — 사용자 허용 뒤 새 TD 세션에서 실행, TD 그림·고르기·구조·뜯기 확인) | `CURRENT_STATE.md` R1 마무리 절 |

## 항목 추가 시 필수 검사
1. 사용자 개입이 정말 필요한가? 에이전트가 승인된 방식으로 직접 해결 가능한가?
2. 필요한 정확한 링크·파일 포맷·라이선스·대상 계정·실기기 단계가 기록됐는가?
3. 이 작업에 **종속된 Task만** 보류했는가? 다른 R/DEMO 스트림은 진행 가능한가?
4. 사용자 해결 전에는 결과를 PASS/완료로 표시하지 않았는가?
5. 사용자가 돌아왔을 때 안내할 **최소 행동**이 명확한가?

**상태:** OPEN / BLOCKED / IN_PROGRESS_BY_USER / RESOLVED / CANCELLED.
**차단 분류:** USER_MATERIAL / USER_DECISION / ACCOUNT_AUTH / PERMISSION_COST / REAL_APP_TEST / LICENSE_RIGHTS / OTHER.
**주의:** 외부 계정 자격증명은 큐 파일에 기록하지 않는다. 비공개 다운로드 URL·토큰·사용자 로컬 절대 경로도 불필요하게 게시하지 않는다. 요청 내용만 기록한다.

## 2026-11-12 R3 추가(사용자만 할 수 있는 것)
- **UA-20261112-R3-1 ADR-02 결정(R3-Q2):** 권장안 ①(식을 닫힘 함수로 — 권한 변화 없음)을 시작해도 되는가. 보고: `pk-reports/ADR-02-comparison-R3.md`.
- **UA-20261112-R3-2 마이크 실장치:** 실행본에서 구조 화면 → 조절 입력 우클릭 → "마이크 켜기" → 말하거나 소리 내 보기. 켜지는지 · 세기/음높이 숫자가 움직이는지 · 끄기가 되는지. (사용자 없이 마이크를 켜지 않았음.)
- **UA-20261112-R3-3 GitHub 릴리즈:** `cw-verify-r0\Creative-Workstation-R3-5460a3a-Windows.zip`을 Releases에 올리기(이 세션은 권한 없음). 설명 글은 같은 폴더의 `RELEASE-NOTES-r3-5460a3a.md`.
