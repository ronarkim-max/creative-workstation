# ROUTE-UNDO-VALUE-01 Completion / 2026-11-09 / claude/route-undo-value (기준 통합 브랜치 30587a0)

상태: **IMPLEMENTED (unit · fake e2e · loopback)** · real-app **UNVERIFIED** · 새 자동 쓰기 없음 · `MESH_AUTO_RESTORE = false`·`LIVE_WRITE_SAFE = false` 그대로 · 새 다리 명령 없음(기존 `blenderSet` confirm+expect 길).
작업: 첫 작업자(14:51 사용자 인터럽트로 중단) → 둘째 작업자(17:47 중단) → 셋째 작업자가 이어 마침. 앞 작업자의 미커밋 변경을 버리지 않고 검토해 이어감.

## 읽은 원문
이어받기 지시 `resume.md`·공통 규칙 `common.md` 전문 · `AGENTS.md`·`CLAUDE.md` 전문 · `PROJECT_VISION.md` 전문 · `DECISIONS_CURRENT.md` "2026-11-09 14:3x" 절 전체·"10:54" 절(MESH-RESTORE-01·AUTOMATION-WRITE-01) · `DECISION_REQUESTS.md` ROUTE-UNDO-VALUE-Q 절 전체·MESH-RESTORE-Q·AUTOMATION-WRITE-Q 절·맨 끝 "2026-11-09 14:3x 질문·답" 절 · `PARALLEL_PLAN_20261109.md` 4절 · BUILD_SPEC §27·§31 · `pk-reports/PK-18.md` 앞부분(계약·코드 경로) · 코드: `external-tx.ts` `run`/`execute`/`freshFor`·`connections.cjs` `blenderSet`·`route-runner.ts`·`route-ui.tsx` 행 부분·`desktop/integrations.test.cjs` 도움 함수·Blender 시험. (앞 작업자가 읽은 `external-history.ts`·`external-transaction.ts`·`blender_bridge.py` `_same`/`apply_blender_set`·`PK-18-transactions.md`는 이번 작업자가 다시 전문으로 읽지 않음 — 정직하게 남김.)

## User scenario performed (가짜 다리 — 실제 프로그램 아님)
TD `level.chan1` → Blender `Wave · Height` 잇기(켜기 전 0.5) → TD 값이 흘러 1.5 → **실행 취소** → 잇기가 없어지고 Blender에 0.5를 한 번(기대값 1.5) → "켜기 전 값 0.5로 되돌렸어요 · Blender가 적용했다고 답했어요 · 다시 실행하면 다시 이어요" → **다시 실행** → 잇기가 돌아와 다시 보냄(2) → **끄기** → 아무것도 안 보냄(값 2 그대로) → 사람이 Blender에서 1.9로 바꿈 → **지우기** → 보내지 않고 "잇기가 마지막에 넣은 2가 아니라 지금 1.9(그 뒤 사람이나 다른 쪽이 바꿈)라 덮지 않았어요 · 켜기 전 값은 0.5였어요". 스크린샷 `app/test-results/route-undo-value-{restored,kept}.png`(직접 확인 — 알림이 오른쪽 아래에 보이고 다른 도구를 가리지 않음).

## Changed files and why
| 파일 | 왜 | 소유 |
|---|---|---|
| `app/src/app/route-undo.ts`(새) | 받는 자리마다 켜기 전 값·잇기가 마지막에 넣은 값 기억, 같은 작품 안에서 잇기가 없어지면(실행 취소·지우기·받는 자리 바꿈) 한 번 되돌림 — PK-18 거래(`externalTx.run(…,'undo',…)`) + Blender `confirm`+`expect`. 결과별 사람 말 알림 | 이 과제 새 파일 |
| `app/src/app/route-runner.ts` | 보내기 직전 `routeUndo.driving/sent`, 잇기 목록이 바뀔 때 `routeUndo.routesChanged(작품, 잇기)` | 4절에 소유자 없음 — 이 과제로 배정 |
| `app/src/app/route-ui.tsx` | 끄기·지우기 단추 설명(title): 끄기 = 값 그대로, 지우기 = 켜기 전 값으로 한 번(CAS) · 실행 취소하면 다시 이음 | 같음 |
| `app/src/app/route-undo.test.ts`(새) | unit 8 | 새 |
| `app/e2e/route-undo-value.spec.ts`(새) | fake e2e 1 | 새 |
| `desktop/route-undo-value.test.cjs`(새) | loopback 1(진짜 TCP·진짜 Blender 다리 스크립트·가짜 bpy) | 새 |
| `docs/working/parallel/requests/ROUTE-UNDO-VALUE.md`(새) | C2 `external-tx.ts`에 빠른 쓰기 시각 알리기(선택 — 막지 않음) | 작업자 요청 |
총괄 소유 파일(`connections.cjs`·`connections.ts`·`App.tsx`·`model/**`·`external-transaction.ts`·`test-inventory.json` 등)과 C2 소유(`external-tx.ts`·`external-edits.ts`)는 **고치지 않음**(읽고 부르기만).

## Code path
TD 값 → `route-runner` 범위 바꿈 → (보내기 직전) `routeUndo.driving(r)`: 그 자리 첫 잇기면 앱이 받은 Blender 구조의 지금 값 = **켜기 전 값** · `routeUndo.sent(r, v)` → 빠른 길 `blenderSet`(거래 밖, 그대로).
사람이 실행 취소·다시 실행·지우기 → 작품 잇기 목록 바뀜 → `sendWatch` → `routeUndo.routesChanged(activeDocument, routes)`: 작품이 바뀐 것(파일 열기·버전 오가기)이면 아무것도 안 보냄 · 같은 작품에서 없어진 잇기 → `end()`: 다른 켜진 잇기가 같은 자리에 있으면 안 보냄 / 보낸 적 없음 / 켜기 전 값 모름 → 알림만 → `ready()`(구조가 잇기 마지막 값을 보일 때까지 최대 2.5초) → `externalTx.run({kind:'set', before:켜기 전, after:잇기 마지막 값}, 'undo', send)` → 앱 쪽 CAS(새 구조면) → Blender 다리 `expect` CAS(적용 순간) → 답: `applied` = 되돌림(committed) · CAS 거절 = 사람 값 그대로 + 이유 · `unknown` = "확인 안 됨"(되돌린 것으로 안 셈) → 다음 구조 `externalTx.observe`로 정리되면 한 번 알림 · `not-connected` = 안 보냄(나중에 몰래 안 보냄). 다시 실행 → 잇기가 돌아와 다음 TD 값에서 다시 보냄(켜기 전 값은 그대로 기억, 그 사이 사람이 바꾼 값이 보이면 그것이 새 켜기 전 값).

## Tests (이 클라우드 Linux · Node 22 · Chromium headless shell 1243)
- vitest `src/app/route-undo.test.ts` 8 — **unit**(가짜 Blender = 다리와 같은 expect 비교·같은 거절 문구 + 진짜 `ExternalTxStore` + 진짜 구조 보관소) — PASS
  - `켜기 전 값 기억 → 잇기 실행 취소·지우기 때 한 번 되돌림 · Blender가 적용했다고 답해야 되돌린 것 · 거래 committed`
  - `사람이 그 뒤 Blender에서 바꾼 값은 덮지 않음 — 앱이 받은 구조로 막음(보내지 않음) · 그 프로그램이 막음(expect) 둘 다, 이유를 보임`
  - `답 없음: 되돌린 것으로 치지 않음("확인 안 됨") → 다음 구조 관찰로 정리되면 한 번 알림`
  - `다시 실행(redo)하면 다시 잇기 — 켜기 전 값은 그대로 기억 · 그 사이 사람이 바꾼 값은 새 "켜기 전 값"`
  - `"끄기"만 하면 값은 그대로(아무것도 안 보냄) · 끈 뒤 지우면 되돌림`
  - `보내지 않는 경우: 작품을 바꿔 엶 · 같은 자리에 다른 켜진 잇기 · 보낸 적 없음 · 켜기 전 값 모름 · Blender 연결 없음(나중에 몰래 안 보냄)`
  - `받는 자리를 바꾸면 옛 자리를 되돌림 · 거절은 거절로 · 마지막 값을 Blender가 거절했어도 잇기가 넣은 값이면 되돌림 · 구조가 늦으면 정직하게 멈춤`
  - `구조가 잇기 마지막 값을 보일 때까지 기다린 뒤 보냄(앱 쪽 비교가 흐르는 값 때문에 잘못 막지 않게)`
  - 변이 확인(앞 작업자): 다시 실행 때 "새 켜기 전 값"·거절된 마지막 값 처리 줄을 끄면 2개가 실패함 → 시험이 그 의미를 실제로 잡음. 원본 복원 확인(diff 없음).
- playwright `e2e/route-undo-value.spec.ts` 1 — **fake**(가짜 데스크톱 다리, 진짜 앱 화면·진짜 실행 취소/다시 실행 단추) — PASS(8.9s)
  - `ROUTE-UNDO-VALUE-01: 잇기를 실행 취소하면 받는 Blender 값을 켜기 전 값으로 한 번(CAS, 답 확인) · 다시 실행하면 다시 잇기 · 끄기는 그대로 · 사람이 바꾼 뒤 지우면 덮지 않음`
- node `desktop/route-undo-value.test.cjs` 1 — **loopback**(진짜 데스크톱 서버·진짜 TCP 7422·진짜 Blender 다리 스크립트, 가짜 bpy) — PASS
  - `loopback ROUTE-UNDO-VALUE: 잇기 빠른 길 → 없앰 → 켜기 전 값 한 번(CAS, Blender 답) · 다른 쪽이 바꾼 값은 안 덮음 · 다시 잇기 · 끊기면 not-connected`
- 범위 전체: `npx tsc -b` PASS · `npm run lint` PASS(경고만, 바뀐 파일 경고 없음) · `npx vitest run` 129 파일 1136 PASS · 데스크톱 전체 `node --test --test-concurrency=1 --test-timeout=30000 desktop/*.test.cjs`(flock) 163개 중 pass 160 · fail 0 · skipped 3 · `python3 integrations/tests/run.py` 139 OK · 기존 잇기 e2e 회귀(`loop.spec.ts` -g "COMBINE-01|MAP-0|잇기" 9개 + 새 1개) 10 PASS.
- real-app: **UNVERIFIED**(아래 실기기 순서).

## Permissions, external changes, compensating steps
- 새 쓰기 종류 없음: 되돌리기는 사람 행동(실행 취소·지우기·받는 자리 바꾸기)에 붙는 **한 번의 보상 쓰기**이고 PK-18 거래를 거친다. 파일 열기·버전 오가기·앱 닫기·끄기·Blender 다시 연결로는 아무것도 보내지 않는다(시험함). 원본 파일 쓰기 없음.

## ASSUMPTION (Claude 2026-11-09, 사용자 승인 아님 — 되돌리기 쉬움)
1. 켜기 전 값 = 그 잇기가 그 자리에 **처음 보내기 직전** 앱이 받은 Blender 구조 값(구조는 1초에 한 번·바뀔 때 → 그보다 짧은 사이의 사람 변경은 못 봄).
2. 받는 자리를 다른 값으로 바꾸면 옛 자리는 "잇기가 없어진 것" → 한 번 되돌림(CAS 그대로).
3. 같은 자리에 다른 켜진 잇기가 남아 있으면 되돌리지 않음(곧 다시 덮으므로) — 알림.
4. Blender가 연결돼 있지 않으면 보내지 않고 켜기 전 값을 알려 줌 — 다시 연결될 때 나중에 보내지 않음(그건 자동 쓰기).
5. 되돌리기 전에 받은 구조가 잇기의 마지막 값을 보일 때까지 최대 2.5초 기다림(앱 쪽 비교가 흐르는 빠른 값 때문에 잘못 막지 않게). 안 보이면 보내지 않고 이유를 알림. 개선 요청: `requests/ROUTE-UNDO-VALUE.md`.
6. **꺼 둔 잇기를 지우면** 되돌림(지우기 = 켜기 전 값으로, 끄기 = 그대로라는 두 문장을 함께 적용). 끈 뒤 사람이 값을 바꿨으면 CAS로 덮지 않음.
7. 켜기 전 값은 이 앱 실행 동안만 기억(작품 파일에 넣지 않음) — 앱을 다시 켠 뒤(그 실행에서 그 잇기가 한 번도 보내지 않았으면) 실행 취소해도 아무것도 보내지 않고 **알림도 없음**(남은 위험 — 알림을 더할지 총괄 판단). 작품 파일에 넣을지는 총괄 판단(저장 형식 = `model/**` 총괄 소유).

## Known limitations
- Blender만(지금 잇기는 TD → Blender만 있음). 다른 받는 자리가 생기면 같은 모듈에 받는 쪽 `send`만 더하면 됨(새 시스템 아님).
- "답 없음"이 다음 구조 관찰로 정리되는 것은 unit에서만 확인(loopback에서 답을 잃게 하는 장치 없음).
- 잇기를 실행 취소한 순간과 TD 값이 같은 틱에 오는 경우: 잇기 목록이 먼저 바뀌어 더는 보내지 않음(코드상) — 실기기에서 확인 필요.

## Philosophy fit
- 넓힘: 잇기를 실험으로 켰다가 실행 취소하면 받는 쪽 원본 값이 돌아옴(원본·되돌리기) → 겁 없이 이어 보고 버릴 수 있음(무목적 실험). 끄기는 값을 그대로 둬 "멈춘 자리를 남기기"(부분 채택·의도 중심)도 그대로. 사람이 그 뒤 직접 바꾼 값은 절대 덮지 않고 이유와 켜기 전 값을 보여 직접 편집 자유 보호. 답 없으면 "되돌렸다"고 말하지 않음(정직).
- 줄인 것: 없음. 새 자동 쓰기·새 패널·새 Undo 체계 없음(기존 실행 취소·PK-18 거래 재사용 — OPEN_CREATIVE_SIMPLE).

## Real-app 순서 (총괄이 순차로, PK18-REAL-01 범위: 공장 Blender 장면·새 TD 프로젝트 시험 사본에서만, 손으로)
1. Blender 공장 장면 + 다리, TD 새 프로젝트 + `touchdesigner_setup.py`, 앱(통합 실행본) 연결.
2. TD CHOP 채널 → Blender `CW_Probe` Location X(또는 큐브 수정자 값) 잇기, 켜기 전 값 적어 둠. TD 값을 움직여 Blender 값이 바뀌는지.
3. 앱 실행 취소 → Blender 값이 켜기 전 값으로(1~2초 안), 알림 "적용했다고 답했어요". 통과: Blender 패널 값 = 켜기 전 값.
4. 다시 실행 → TD 값을 움직이면 다시 따라감.
5. 끄기 → Blender 값 그대로, 알림 없음.
6. 켜기 → 움직인 뒤 Blender 창에서 사람이 값을 직접 바꿈 → 앱 지우기 → 값 그대로(사람 값), 알림 "덮지 않았어요 · 켜기 전 값은 …".
7. Blender 다리를 끊고 실행 취소 → "연결돼 있지 않아 되돌리지 못했어요", 다시 연결해도 값 안 바뀜.
8. 앱이 보낸 뒤 답 전에 Blender를 강제 종료(PK18-REAL T1 꼴) → "확인 안 됨", 되돌렸다고 안 함.

## 구현 완료 vs 검증 완료
- 구현 완료: 위 전부. 검증 완료: unit·fake e2e·loopback 등급까지. 실제 Blender·TD 안의 동작(사람이 창에서 바꾸는 CAS, 구조 늦음 시간, 답 잃음)은 **미검증**.

## Acceptance gate / next
- 총괄: `app/test-inventory.json`에 새 시험 3개 이름 추가, 요청 `ROUTE-UNDO-VALUE.md` 판단(선택), real-app 위 순서.
