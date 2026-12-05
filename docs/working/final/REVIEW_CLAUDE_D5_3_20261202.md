# Claude 독립 검토 — D5 3차 (ui-r5 fd7f1739 · claude/d4d5-fix 7d8d645f 병합)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 판정만) · 커밋 안 함
- 대상: `git diff 1e85bdb4 fd7f1739 -- desktop/cm-task-route.cjs`
  - `markUnknown('*')`: 그 부름의 `capabilities.need` 앱을 모두 held(`any`)에 넣음
  - `afterRead`: `any`로 잡힌 앱을 모두 읽으면 `pending`에서 `'*'`를 지움
- 읽은 원문: 2차 검토 N1 · 위 diff · 명세 D5-T05
- 재현: `/tmp/d4d5/zz-d5b.test.cjs`(R1~R5 그대로 + R6 새로). 작업 폴더 `/home/claude/wt-merge`는 fd7f1739로 checkout만 했고(커밋 없음), 끝에 깨끗했다.

## 판정: **REVISE**

2차 N1(고착)은 닫혔다. 그러나 이번 고침이 `'*'`를 **너무 일찍** 지워, 결과 불명 쓰기를 확인 없이 다시 쓰는 길이 열렸다(D5-T05).

## 다시 재현

| 재현 | 결과 |
|---|---|
| R4(2차 N1) | **닫힘.** 앱 모름 unknown 뒤 부름 2에서 Max 읽기 → `pending after []` → 부름 3·4는 규칙대로 Code Mode |
| R1 같은 부름 재전송(바깥 길) | 회귀 없음(거절 · 허브 1회) |
| R5 같은 부름 재전송(Code Mode 안쪽) | 회귀 없음(거절 · 허브 1회) |
| R2 실패를 성공으로 셈 | 회귀 없음(failed · 성공률 0 → 규칙 길) |
| R3 낱말 판정 | 회귀 없음(의존 없음·한 번 보내기 → Direct, '재서 그 값으로' → Code Mode) |

## 새 결함

| ID | 심각도 | 내용 |
|---|---|---|
| **N1** | **P1**(D5-T05 — 결과 불명 쓰기를 확인 없이 다시 쓸 수 있음) | `'*'`를 지우는 조건이 "**지금 부름**에서 `'*'`로 잡은 앱을 모두 읽음"이다. 그런데 지금 부름이 잡는 앱은 지금 부름이 다루는 앱(`need`)뿐이다. 앞 부름에서 앱 모를 unknown을 낸 앱이 무엇이었는지와 상관없이, 다른 앱 하나만 읽어도 `'*'`가 사라진다 |

### N1 재현(R6)
1. 부름 1(Code Mode, need `[blender, max]` — "Blender 높이를 재서 Max 주파수로"): `cm_execute` 답이 `status: unknown` → `pending ["*"]`
2. 부름 2("In Max …" — need `[max]`): held `[max]`, Max 읽기 성공 → `pending after []`. **Blender는 확인하지 않았는데 지워짐**
3. 부름 3("In Blender set the cube scale to 2"): held `[]`, `blender_execute_code`가 **확인 없이 실행됨**(`exec ran 1`)

- 부름 1의 Blender 쓰기가 적용됐는지 모르는 채로 같은 쓰기가 다시 갈 수 있다.
- 고칠 방향: `'*'` 기록에 그때 부름의 앱 목록(`need`)을 함께 남긴다. 그 앱을 **모두** 읽어 확인했을 때만 지운다. 다음 부름의 held도 그 목록(∪ 지금 부름 앱)으로 만든다.

## 돌린 것
- 데스크톱 `node --test`(cm-task-route · cm-setting · ai-mcp* · cm-*) **164개 중 통과 155 · 실패 0**(나머지는 건너뜀)
- app ai-route-line · code-mode-setting **7 통과**
- 재현 R1~R6

## Philosophy fit
고착(N1 2차)이 풀려 Code Mode 길이 다시 열린 것은 맞다. 하지만 사람의 외부 작품(Blender 장면)에 확인되지 않은 쓰기가 두 번 갈 수 있는 길이 생겼다(원본 보호 — 승인되지 않음).
