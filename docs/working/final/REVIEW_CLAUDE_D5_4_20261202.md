# D5 4차 독립 검토 — ui-r5 d86509ae (claude/d4d5-fix 51726555 병합)

- 검토자: Claude(독립 검토, 구현 안 함, 커밋 안 함) · 2026-12-02
- 읽은 원문(READ-STAGE-01): D1-D9_APPROVED의 D5 절(D5-T05 "결과 불명 쓰기 중복 실행 금지" 포함), 3차 검토 문서(REVIEW_CLAUDE_D5_3), desktop/cm-task-route.cjs 전문·cm-task-route.test.cjs '검토 3차' A1~A9 + R1~R6 시험
- 판정: **PASS** (막는 결함 없음, P3 메모 2건)

## 돌린 것
- `node --test desktop/*.test.cjs`: 173개 중 164 통과 · 0 실패(나머지 건너뜀 — 앱 실행 필요분)
- app `ai-route-line`·`code-mode-setting` vitest: 7 통과
- 내 재현 `/tmp/d4d5/zz-d5b.test.cjs` R1~R7 (worktree /home/claude/wt-merge, d86509ae, 깨끗)

| 재현 | 결과 |
|---|---|
| R1 결과 불명 뒤 같은 쓰기 재시도 | 거절(readback-first), 허브 추가 1회뿐 |
| R2 길 실패 → 직접 길로 복귀 | 정상 |
| R3 규칙 경로 | 정상 |
| R4 max 불명 → pending ["max"] → 읽기 뒤 풀림 · Code Mode 돌아옴 | 정상 |
| R5 inner(하위 호출) 재시도 | 거절 |
| R6 (3차 결함) Max만 읽은 뒤 blender 쓰기 | **닫힘** — pending ["blender"] 유지, blender 쓰기 막힘, 실행 0 |
| R7 진짜 fileStore(electron app.getPath 가짜로 바꿔 끼움) | 파일 `{"v":1,"entries":[["max",{"at":…,"run":"sess_x","n":1,"why":"unknown"}]]}` 기록, 다시 띄운 뒤 쓰기 막힘 |
| R7b 저장 실패(cm-pending.json.tmp를 폴더로) | 파일 안 바뀜, 그런데 view.persist = true |

## 공격 시험(A1~A9)이 부류를 덮는가
덮는다. 결과 불명 → 그 앱 표시 → 읽기 전 모든 쓰기 경로(직접·허브·Code Mode·inner·cm_execute·다시 띄움) 막힘, 이 축을 A1~A9가 각각 친다. 내가 3차에서 낸 "다른 앱만 읽고 풀기"(R6)도 이번엔 막힌다. 빠진 공격으로 내가 더 찾은 것은 아래 저장 실패 하나(P3).

## 구현자가 밝힌 빈 곳 — D5-T05 기준 판정
1. **어떤 읽기든 그 앱 확인으로 침(물체 단위 아님)** — P3 한계, 막지 않음. D5-T05의 요구는 "결과 불명 쓰기를 확인 없이 다시 실행하지 않음"이고, 앱 단위로 읽기를 강제해 맹목 재실행은 막힌다. 다만 엉뚱한 물체를 읽어도 풀리므로 "확인"의 의미는 절차적이다. 카드/기록에 "앱 단위 확인"이라고 적어 두면 충분.
2. **사람 직접 편집은 표시를 안 풂** — 보수적 쪽(더 막음)이라 안전 결함 아님. 사람이 읽기 한 번 하거나 다시 시도할 때 readback 안내가 나오면 됨.
3. **fileStore를 가짜 저장소로만 시험** — 내가 진짜 fileStore 코드 경로(electron 대체)로 기록·복원·다시 띄운 뒤 막힘을 확인(R7). 결함 아님. 복원 실패 시 모든 엔진을 pending으로 두는 것도 확인.
4. **저장 실패가 카드에 안 보임** — **P3**. 저장 실패해도 `view().persist`가 true(디스크 존재 여부만 반영). 이후 다른 앱 불명이 생기고 앱을 다시 띄우면 그 표시가 사라지는데 카드는 "저장됨"처럼 보임. 실행 중에는 메모리 pending이 막으므로 지금 세션의 중복 실행은 없음 → 막는 결함 아님. 고칠 것: `save()` 결과를 `persist`(또는 `persistOk`)에 반영하고 카드에 한 줄.

## cm-pending.json 개인정보·경로
담는 것: 앱 이름 · 시각(at) · 세션 run id · 횟수 n · 이유(why). 파일 경로·물체 이름·명령 인자·사용자 글 없음. run id는 세션 식별자라 개인정보 아님. 위치는 userData(앱 자체 폴더). 문제 없음.

## 결함 목록
| # | 심각도 | 내용 | 재현 |
|---|---|---|---|
| D5-4-1 | P3 | 저장 실패해도 view.persist=true, 카드에 안 보임 | `node --test /tmp/d4d5/zz-d5b.test.cjs` (R7b) |
| D5-4-2 | P3(한계 기록) | 아무 읽기나 그 앱 확인으로 침 — 기록에 "앱 단위 확인" 명시 권장 | 코드 afterRead |

Philosophy fit: 쓰기 안전(원본·되돌리기 보호)을 넓혔고, 사람 직접 편집 자유를 줄이지 않음(사람 편집은 막지 않음).
