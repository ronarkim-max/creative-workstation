# OPS-COST-01 — 실제로 도는 적은-호출 Orca 파이프라인 (Claude Opus 5.5 medium, 2026-11-11 · Codex 검토 대기 · PASS 아님)

계약: `outputs/orca-supervision-20261110/OPS-COST-01-CONTRACT.md`(전문 읽음, sha256 09b3e122…24f1). 같은 세션에서 이미 읽은 원문 중 이번에 다시 쓴 것: AGENTS.md(PHILOSOPHY-OPS-01 · ORCA-AUTONOMY-01 · FIX-OR-FEATURE-01), `ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL_20261110.md`(이번에 전문), MODEL-POLICY CURRENT. 이번 작업 때문에 새로 읽지 않은 것: PROJECT_VISION·Issue #40 전문(이 세션에서 읽지 않음 — 제품 판단이 없는 운영 작업이라 판단에 쓰지 않음, 읽었다고 하지 않음). 21PK/PD00-15+08A/101CW 추적은 `REQUIREMENTS-INDEX.md` 그대로(대체 안 함).

## OC01 감사 — 실제로 본 것만
| 구성 | 상태 | 낭비/문제(보인 것) |
|---|---|---|
| 루트 `COORDINATOR.md` | 쓰이는 중 | 맨 위 "PREPARATION ONLY"가 실제와 다름 → ACTIVE 절을 위에 더함(옛 글 보존) |
| 루트 `STATE.md` | 산문 | 시점이 다른 머리말이 겹쳐 서로 어긋남, 기계로 못 읽음 → `runtime/state.json` |
| 루트 `.agents/skills/codex-verify/verify.ps1`(12줄, 손대지 않음) | 워커 worktree에 없음 | 검사마다 `codex exec` 한 번 = 모델 호출 1회가 더 듦. `.claude\skills\…\verify-prompt.md`를 복사함(루트 .claude에 있음). 기계 판정 없이 첫 줄 "VERDICT:"만 봄 → 새 `verify`는 모델을 부르지 않는 기계 검사 |
| `tools/claude-runner` | check-only(README) | WSL·GitHub 라벨용. 켜지 않음 |
| 이전 작업 흐름(이 대화의 실제 기록) | — | 고침마다 계약·검토 전문·CLI 도움말·큰 로그를 다시 붙임, 문서만 바꾸는 깨움(checkpoint), 같은 해시·명령 보고를 손으로 다시 만듦, 같은 넓은 시험을 여러 번 |
| Orca 깨움 | 동작함 | 폴링은 안 보였음 → 그대로 둠(없앴다고 주장 안 함) |

## 흐름 전/후(예상)
- 전: 깨움 → Codex가 산문 상태·계약·로그를 읽고 → 명령을 직접 실행·해시·로그 모음 → 보고서 손으로 → 판정 → 새 지시 전문 작성.
- 후: 깨움 → `cli status`(한 줄 JSON) → `cli verify <id> --as codex`(검사·해시·드리프트·범위를 기계로, 로그 경로와 잘린 꼬리) → Codex는 **의미 검토만** → `cli decide …`(다음 후보까지 출력) → 새 작업이면 계약 + `add-task` + `prepare`(짧은 인계) + `dispatch --exec`.
- 줄어드는 것(추정, 잰 값 아님): Codex가 명령·로그·해시를 모으는 데 쓰는 턴과 토큰, 같은 보고 재작성. 줄지 않는 것: 계약 작성, 의미 판정, 설계·실패 분석, 작업당 Orca 깨움 1회.

## 시험(OC07) — `node --test tools/orca-pipeline/test/pipeline.test.mjs` = 10/10 통과
검사 없음 → UNVERIFIED · 0이 아닌 종료 → FAIL + 잘린 줄 수 · 봉인 뒤 바뀜/새 파일 → UNVERIFIED · 원문 해시 같음/바뀜/안 읽음 구분 · 범위 밖 파일·경로 탈출·위험 명령(bash, git push/commit, npm install, npm exec 내려받기, node -e) 거부 · 고침 3회가 ID·모델이 바뀌어도 같이 셈, 4번째 FAIL에 exhausted, 같은 ID 재사용 거부 · 독립 작업은 계속, 의존 작업만 대기 · 쿼터 98%·사용자 멈춤·쿼터 모름 → 보내기 막음 · **(모의 전달)** 확인 안 된 보내기는 다시 못 보냄 → reconcile · 닫힌 작업에 완료 두 번 거부 · selftest는 판정에 안 씀, 제출한 작업자가 verify 부르면 거부, codex만 decide · 잠금: 살아 있는 주인 거부 / 죽은 주인 회복 / 임시 파일 안 남음.
실제 Orca CLI는 읽기 전용으로만 부름(`doctor` → `orca --version` = 1.4.256). 실제 `dispatch --exec`는 부르지 않음(새 작업자를 띄우지 않음 — 계약).

## 활성화(OC05)
`runtime/ACTIVE.json` → `runtime/pipeline.json`(state·logs·handoff 경로, worktree, Orca exe·coordinator id, 기본 Opus medium). `runtime/state.json`에 알려진 상태를 심음: SIMREACH-01 pass · STATE-REDO-01 pass(고침 2) · STATE-FEEDBACK-01 **exhausted 3/3**(이유·원인 후보 기록, 4번째 고침 아님) · OPS-COST-01 제출 · C2/C3 candidate(계약 필요). 루트 COORDINATOR.md 맨 위가 다음 깨움에서 이 명령을 쓰라고 가리킴.

## 한계
- 검사 실행은 OS 격리가 아니다(같은 사용자 권한으로 argv 실행). 신뢰 경계 = 계약에 적힌 argv + 허용 목록.
- worktree 밖(루트 runtime/**)의 증거 파일은 범위 검사 대상이 아니다.
- `dispatch --exec`의 worker-start JSON 모양은 실제로 확인하지 않았다(파싱 실패 = ambiguous로 안전하게 처리).
- 주간 사용량 절감 %는 재지 않았다(Orca 계정 %는 작업별 비용이 아님).
- 첫 `submit`이 EBUSY로 죽었다: 아직 켜져 있는 실앱 패키지(`outputs/r0-state-feedback/native/…`, baseline에 이미 있던 추적 안 되는 파일)를 읽다가. 고친 뒤에는 그런 파일을 `unreadable:<code>`로 적고 제출 기록 `unreadable` 목록에 남긴다(건너뛰지 않음). 범위 밖이거나 baseline에 없던 파일이 읽히지 않으면 기계 판정을 막는다. 이 분기는 **자동 시험이 없다**(Node에서 파일 잠금을 흉내 내지 못함) — 실제 제출에서 3개 파일로 확인함.

## 독립 검사 한 줄(Codex가 봉인된 제출물에 한 번)
`node C:/Users/User/orca/workspaces/creative-workstation/r0-first-fable52/tools/orca-pipeline/cli.mjs --config C:/Users/User/orca/creative-workstation/outputs/orca-supervision-20261110/runtime/pipeline.json verify OPS-COST-01 --as codex`
(실행하는 것: 봉인 해시 재확인 · 범위 · 계약 해시 · `node --test tools/orca-pipeline/test/pipeline.test.mjs` · `git diff --check`. 쓰는 곳: 루트 runtime/state.json·logs만.)

## 고침 1/3 (Codex 검토 1 = FAIL, `OPS-COST-01-REVIEW-1.md` 전문 읽음)
| 지적 | 고친 것 | 회귀 시험 |
|---|---|---|
| 1 override로 기계 FAIL → PASS | override 없앰. PASS = 최신 봉인 제출물의 독립 기계 PASS + 판정 순간 무결성/신뢰 관문 깨끗. FAIL(의미 거부권)은 언제나 가능. `--by codex`는 선언이지 인증이 아님(코드·문서에 적음) | override 인자를 줘도 FAIL은 PASS 불가 · 기계 PASS여도 FAIL 가능 |
| 2 잠금 빼앗기 | 소유자 파일을 다 쓴 임시 폴더를 rename으로 잠금(소유자 없는 잠금이 생기지 않음). 같은 호스트에서 **죽었음이 확인된**(ESRCH) 소유자만 회복, 회복도 rename 한 번(하나만 이김). 나이로는 절대 안 뺏음, 소유자 못 읽으면 닫힘. 검사는 잠금 밖에서 돌고, 커밋 때 제출물·정의가 그대로인지 확인 | 오래됐지만 살아 있는 소유자 거부 · 소유자 파일 없음 거부 · 다른 호스트 거부 · 죽은 소유자 회복 · 검사 중 재봉인 → 결과 버림 |
| 3 관문 실패에도 실행 / 경로만 보는 baseline / rename 원본 / 계약 / 검사 고정 | `trustGate`를 실행 **전에**: 범위·baseline(경로+**고정 해시**)·이름 바꾼 원본과 대상·삭제·symlink·계약 없음/바뀜·정의(소유·검사·baseline·제외·의존) 해시가 바뀜. 하나라도 있으면 REFUSED, 명령 0개 실행. 작업 정의는 add-task 때 고정(작업자가 늘릴 명령 없음). 제외(`exclude`)는 고정 정의의 일부이고 개수가 보고됨 — OPS는 켜져 있는 실앱 프로필 `outputs/r0-/**`만 | 6가지 깨기 + 정의 바꿈마다 **sentinel 파일이 생기지 않음** · 제외 경로는 세지고 숨지 않음 |
| 4 dispatch 경로 | `orca.worktree`는 정확한 선택자(`path:…`)만, `current/active` 거부. `--run run_65215225e913` 고정. 영수증은 오류 봉투 아님 + `ctx_`/`task_` id + 같은 Run + 받아들인 상태일 때만 확인, 나머지(모름·오류·다른 Run·파싱 실패)는 ambiguous. 생성하는 submit 명령에 `--config`. 관문+무결성+재전송 막기+예약을 잠금 한 번 안에서 | 모의 영수증: 성공 1 · 실패 6가지 · 예약 두 번째 거부 · reconcile에 진짜 ctx id 필요 |
| 5 예산/쿼터 | `global.budget`(창 끝·최대 계약 수·시작한 수 — 줄일 수 없음, 기록 보존) + 쿼터는 `at`이 30분 안 · session/weekly 숫자 0~100 · Fable 모델이면 fable 값도 필요, 아니면 닫힘. 고침 재전송은 새 계약으로 안 셈 | 멈춤·98%·오래됨·NaN·빠짐·창 끝·개수 소진·예산 없음·Fable 쿼터 없음 |
| 씨앗 | REDO 고침 2 → **1**(이벤트로 기록, 옛 상태는 `state.before-r1.json`) | — |

- 시험: 11/11(`node --test tools/orca-pipeline/test/pipeline.test.mjs`). 모의 전달은 모의라고 적음. 실제 `dispatch --exec`는 부르지 않음 — **검토 전까지 제품 작업에 파이프라인 dispatch를 쓰지 않음**(pipeline.json 메모).
- `worker-start --help`를 한 번 읽어 `--run`·`--worktree path:` 인자를 확인. 실제 영수증 JSON 모양은 확인하지 못함(띄우지 않았으니) → 낯선 모양은 ambiguous로 닫힘.
- 남은 한계: OS 격리 없음 · 잠긴 파일(unreadable) 분기 자동 시험 없음 · 절감 % 미측정.

## 고침 2/3 (Codex 검토 2 = FAIL, `OPS-COST-01-REVIEW-2.md`·계약·검토 1 전문 읽음 · 구현 Claude Fable 5.2)
| 지적 | 고친 것 | 회귀 시험 |
|---|---|---|
| 1 늦은 검사 결과가 닫힌 PASS를 다시 열거나 FAIL/BLOCKED를 덮음 | 작업마다 **epoch**(그 작업의 상태가 바뀔 때마다 +1: 보내기·영수증·봉인·독립 검사 커밋·판정). 검사는 시작할 때 epoch를 적고, 커밋은 epoch·제출 번호·정의·기록 개수가 그대로일 때만. pass/exhausted는 무조건 거부(상태를 직접 고쳐도), 독립 검사는 submitted/verified에서만. 같은 FAIL 두 번 → 고침 횟수 한 번만. 전역 잠금 없이 작업별이라 다른 작업의 긴 검사는 영향 없음 | 같은 봉인에서 동시에 시작한 검사 3개 vs PASS·FAIL·BLOCKED 각각 · 같은 결과 두 번 · 검토 2 재현(메모리 안, pass·exhausted) · 봉인 없는 독립 검사 · FAIL 두 번 · 다른 작업은 통과 |
| 2 dispatch가 무결성만 보고 범위·baseline·원문을 안 봄 | `dispatchGate`를 예약과 **같은 잠금 안에서**: 정의·계약 무결성 + 범위 + baseline 해시 + 마지막 봉인 뒤 소유 파일 바뀜 + 원문 없음 + 인계 파일 없음/낡음/손댐(지금 상태로 다시 만든 것과 글자 단위 비교). 어긋나면 예약 0·실행 0·예산 0. 예약 뒤 실행 직전에 나무 지문(정의·계약·인계·HEAD·소유 해시·범위 밖·baseline)을 다시 계산해 다르면 예약을 되돌리고 실행 안 함. `prepare`가 인계 해시를 상태에 적고, `dispatch` 미리 보기가 같은 관문 결과를 짧게(문제 3개·파일 5개까지) 보여 줌 | **모의 전달 sentinel(launch 횟수)**: baseline 바뀜/되돌림 · 범위 밖 새 파일/삭제 · 계약 · 원문 없음/바뀜 · 인계 손댐/없음 → 0회 · 관문과 실행 사이 바뀜 → 0회 + 예약 되돌림 · 봉인 안 된 소유 변경 → 0회 · 깨끗하면 정확히 1회, 두 번째 거부 |
| 3 잠금 회복 ABA | 회복을 두 번째 배타 폴더(`.lock.recover`, mkdir 한 번)로 직렬화. 그 안에서 소유자를 **다시 읽고**, 살아 있으면 손대지 않고 거부. 옮긴 뒤 소유자 토큰(획득마다 새 UUID)이 본 것과 다르면 되돌리고 닫힘. 해제는 자기 토큰일 때만. `.recover`가 남아 있으면 자동 회복하지 않음(안전을 증명 못 하므로 닫힘 — 사람이 확인) | 죽은 소유자를 본 뒤 살아 있는 소유자로 바뀜 → 거부·그 잠금 그대로 · 회복 중 두 번째 회복자 거부 · 남은 `.recover` 거부 · **진짜 프로세스 6개**가 죽은 잠금에서 동시에 시작 → 성공 보고 수 = 저장된 수 |

- 시험: 17/17(`node --test tools/orca-pipeline/test/pipeline.test.mjs`) + `git diff --check`. 모의 전달은 모의라고 적음.
- 실제 Orca: 내 Dispatch의 `worker-show --dispatch … --json`을 **읽기 전용으로 한 번** 읽어 봉투 모양을 확인(`{ok, result:{dispatchId, taskId, runId, state, stage, workspace, …}}`). 영수증에 `workspace`가 있으면 고정한 worktree 경로로 끝나는지도 확인하고 다르면 ambiguous. **`worker-start` 영수증 자체는 여전히 실제로 받아 보지 않았다**(검토 전 실제 dispatch 금지) — workspace가 없으면 확인은 되지만 `workspaceVerified:false`로 적힌다.
- 남은 한계: 지문 재확인과 프로세스 시작 사이의 아주 짧은 틈은 파일 시스템으로는 닫을 수 없다 · 회복자가 `.recover` 안에서 죽으면 사람이 치워야 한다(일부러 닫힘) · 죽은 PID가 다른 프로세스에 재사용되면 회복하지 않고 LOCKED(안전한 쪽) · `--by codex`/`--as codex`는 선언이지 인증이 아님 · 위 고침 1/3의 한계 그대로.
