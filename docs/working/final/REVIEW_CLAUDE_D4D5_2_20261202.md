# Claude 독립 검토 — D4·D5 2차 (ui-r5 1e85bdb4 · claude/d4d5-fix 1a842d31 병합)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 판정만) · 커밋 안 함
- 대상: `git diff f8ea36e4 1e85bdb4`(15파일) — cm-task-route · ai-mcp(session → `TR.inner`) · event-ops · event-ops-live · event-ops-field · validate · i119-chain · 시험
- 읽은 원문: 1차 검토 E1~E6 · 바뀐 diff 전체 · 명세 D4-T06 · D5-T05·T07(1차에 전문)
- 재현: `/tmp/d4d5/`의 1차 스크립트 그대로 + R4·R5 추가. 작업 폴더 `/home/claude/wt-merge`는 1e85bdb4로 checkout만 했고(커밋 없음), 끝에 깨끗했다.

## 판정: **REVISE**(1차 E1~E6은 모두 닫힘 · 새 결함 하나)

## 1차 결함 다시 재현

| ID | 1차 | 2차 |
|---|---|---|
| E1 같은 부름 재전송 | 허브 쓰기 2회 | **닫힘.** 바깥 길 R1: 다시 보낸 쓰기 `readback-first` 거절, 허브 1회. Code Mode 안쪽 R5(`ai.session().call` → `TR.inner`): 같은 거절, 허브 1회. 앱 모르는 unknown(R4 — `cm_execute` 답 `status: unknown`): 같은 부름의 다음 `cm_execute` 거절(실행 0회, `cmHalt`) · 다음 부름 Direct + 읽기 먼저 |
| E2 실패를 성공으로 셈 | Auto → 실패하는 Code Mode | **닫힘.** R2 같은 피드백(Direct 3 성공 · Code Mode 3 오류): 상태 `failed`, 성공률 0.00 → "최근 부름이 실패 → 규칙 길(direct)". 뒤집기 조건(양쪽 성공 표본 ≥ 3 · 다른 길 성공률 1 · 마지막 부름 성공 · 성공 부름 비용 0.8배 미만)이라 실패 한 번이면 규칙 길로 돌아온다 — 실패한 길에 고착되지 않는다 |
| E3 누락 수 | 999,999,997 | **닫힘.** 세대 1 → 2: Counter 3 → 5, `missed` 0. 같은 세대 안 seq 2 → 5: `missed` 2(정확) |
| E4 무효 연산 글 | 작품 전체가 안 열림 | **닫힘.** `events: 'gate 3'` 파일이 열리고 글은 그대로다(검사는 1000자·제어 문자만). 그 노드만 꺼지고(`parseEventOps` 오류 → undefined → 0), Inspector에 "꺼져 있어요(작품에 적힌 글은 그대로 둠)"를 보인다 |
| E5 낱말 판정 | 엔진 둘 + → = Code Mode | **닫힘.** R3: 의존 없다고 적은 요청·'send 3 … once' → Direct, 한국어 '재서 그 값으로' → Code Mode, 긴 단일·500개 → Direct |
| E6 i119 흔들림 | 1/6 | 단추를 한 순간만 세던 조건을 `expect.poll` 한 번으로 바꿨다. 같은 기준을 유지해 약화가 아니다. 묶음 3회 모두 통과 |

## 새 결함

| ID | 심각도 | 내용 |
|---|---|---|
| **N1** | **P2**(고착 — 그 실행 동안 Code Mode가 사라짐) | 앱을 모르는 결과 불명(`'*'`)은 `pending`에 남는다. 읽기 확인(`afterRead`)은 `pending.delete(app)`로 **그 앱 열쇠만** 지운다. `'*'`를 지우는 곳이 없다(`grep pending.delete` — 277행 하나) |

- N1 재현(R4): 후보 과제(규칙 = Code Mode)에서 `cm_execute`가 unknown으로 끝났다. 그 뒤 부름 3번 모두 다음과 같았다.
  - Direct · held `[max]` · Max 읽기 성공
  - 그런데 `pending after ["*"]`가 그대로다
- 결과로 이 데스크톱 실행이 끝날 때까지 모든 부름이 Direct + 읽기 먼저로 묶인다.
  - Auto는 Code Mode를 다시 고르지 못한다.
  - 사람이 고른 Code Mode는 `blocked`가 된다.
- 쓰기가 두 번 가지는 않으므로 안전한 쪽이다. 다만 1차 E2에서 막은 '고착'이 다른 자리에 생겼다.
- 고칠 방향: 그 부름의 held 앱을 모두 읽어 확인하면(또는 '*'로 held된 앱이 모두 `checked`면) `'*'`를 지운다.

## 그 밖의 확인
- **E2 고착 없음**: 실패한 길의 표본은 남지만, 뒤집기는 그 길 성공률 1과 마지막 성공을 요구한다. 그래서 규칙 길이 기본으로 돌아온다. 반대로 규칙 길이 실패하는데 다른 길이 낫다는 근거는, 사람이 다른 길을 3번 고르기 전까지 쌓이지 않는다(보수적 — 기록만).
- **E3 세대 바뀜**: 지난 세대에서 늦춰 둔 사건(delay)을 세대가 바뀌는 순간 적용한다(잃지 않음). 다만 `pulse`는 옛 세대 프레임을 `lastAt`에 두므로, 새 세대 시계와 비교하면 켜지지 않거나 길게 켜질 수 있다(재현 안 함 · 드문 경우 — 기록만).

## 돌린 것
- vitest **10파일 46 통과**: event-ops · event-ops-format · event-ops-live · mesh-chain-d4 · mesh-chain-panel · ai-route-line · code-mode-setting · external-inputs · arch · responsibility
- 데스크톱 `node --test` **163개 중 통과 154 · 실패 0**(나머지는 건너뜀)
- e2e: d4-events · d5-route-card · code-mode-setting · i119-chain(3) **6 통과** + 묶음 2회 더 **5·5 통과**
- 재현: R1~R5 · zz-d4-gen(+같은 세대 빈칸) · zz-d4-fmt
- 다른 에이전트는 띄우지 않았다.

## Philosophy fit
E1·E2·E3·E4가 닫혀 외부 작품 보호·정직한 수·옛/다음 판 작품 열기가 지켜진다. N1은 Code Mode 길(창작 실험 길 하나)을 조용히 닫아 두 작업 흐름의 한쪽을 줄인다(승인되지 않음).
