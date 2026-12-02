# RUE P2 2차 독립 재검토: claude/rue-p2 cf2740be (1차 e1063953 → cf2740be)

- 검토자: Claude(독립 검토). 코드·가지 수정 없음, 커밋 없음. 임시 worktree는 `/tmp`에 만들었고 다 지웠다.
- **판정: PASS.** 1차 결함 P2-1~P2-6은 모두 닫혔다. 새 결함은 낮음 1건으로, 병합을 막지 않는다.
- 읽은 원문: git diff e1063953..cf2740be 전체(엔진 C·모델·시험·계획 §15 추가분·README). 1차 때 읽은 원문은 다시 읽지 않았다.

## 결함별 확인(1차 재현을 진짜 wasm으로 다시 돌림)
| 결함 | 재현 | 결과 |
|---|---|---|
| P2-1 정의 표 남음 | 정의 vv로 짓기 → clearSome으로 다 지움 → 정의 고정 없는 정본 / `clear;` 뒤 평평한 글 | 둘 다 `vv:0`(닫힘). 정의를 다시 넣어 지으면 `vv:1` · `stale: 7`(정상 길 그대로) |
| P2-2(a) `$` | 평평한 길과 옮긴 길을 같은 wasm으로 대조: [msg $1 5] · [msg symbol $1] · [f $0]·[r $0-x] · expr `$f1` · `\$1` | 모두 출력·상자 글·연결이 같다(닫힘) |
| P2-2(b) loadbang | [loadbang] · [loadmess 3] | 옮기지 않고 이유를 남김(사용자 결정 keep). 빈 [pd]는 옮김 — 같음 |
| P2-3 128칸 누적 | 같은 엔진에서 이름이 다른 정의 130개를 차례로 | 130번째 `d129:1`, `n129: 1`. 지운 뒤 옛 이름을 새 글로 다시 쓰면 `reused: 2`이고, 클래스 덮어쓰기 경고는 없다(zgetfn 길). 한 번에 129개를 넣으면 `__pdd: definition table full (128)`이 나온다 |
| P2-4 크기 | 166 KB 정의 하나를 고정 | `pdStoreProblems`가 "엔진 글 335407자 — 262144자 미만"이라고 이유를 말한다 |
| P2-5 닫히지 않은 #N canvas | importDef · editDef | 둘 다 거절하고 이유를 표시한다(저장 검사도 같은 줄을 더함) |
| P2-6 e2e | `pd-p2-migrate.spec.ts`: 되돌린 뒤 저장한 내려받기 = 열었던 작품 직렬화 | 1/1. 이제 실제로 검사한다 |

## 그 밖 확인
- **wasm 재현:** `/tmp`에서 `build.sh wasm`으로 다시 지었다. sha256 `d2d03bfb…92f1b3f`로 저장소 파일과 같다.
- **엔진 새 코드 점검:**
  - `pde_defs_clear`는 `pde_sweep` 안에서 돈다. 부르는 곳은 FUDI `clear`, `pde_clear_some`이 캔버스를 다 비웠을 때, `pde_clear` 셋이다.
  - 정의 머리글은 늘 지우기 뒤에 온다. 커널의 다시 짓기는 clearSome 다음 글이고, 처음 켤 때는 지우기가 없다.
  - 판 2 실행 글에는 `clear` 문장이 없다(확인). 그래서 머리글 바로 뒤에서 표가 지워지는 일은 없다.
  - `pde_globals_reset` 다음 줄이라 compat·perf 복원 차례도 그대로다.
  - 평상시 블록 길에는 새 할당이 없다. `free`·`malloc`은 짓기·지우기 때만 일어난다.
- **회귀:** P2·D1(hidden 포함)·examples·host·bitsame·engine·io·msg·libs·rt-wav·src/model·one-graph 등 42파일 554개 통과(skip 1). pd-io-alloc과 pd-msg-gc도 통과.
- **시험 약화 없음:** 지운 줄은 import 두 줄과 쉼표 시험 기대값 하나뿐이다.
  - 기대값 `$f1` → `\$f1`은 정당하다. `$` 다음이 수가 아니라 평평한 글과 .pd 글 모두 같은 글자 기호이고, Pd 저장도 `\$f1`으로 적는다.
  - 위 expr 대조(평평한 길 = 옮긴 길)로도 뜻이 같음을 확인했다.
  - 나머지 바뀐 줄은 시험을 더한 것이다(H-P2-1·1b·3·3b 등).

## 새 결함
- **N-2-1 (낮음):** `pd_error` 글 `"… (128) — %s …"`에 ASCII 밖 문자(—)가 들어 있다. 엔진 로그에 `â`처럼 깨져 보인다. 고칠 곳: `pd_engine.c` `pdd_stmt` — `-`로 바꾼다. 병합을 막지 않는다.

## 병합 예상(origin/claude/ui-r5 359cf823 위, 고친 가지는 만들지 않음)
- **충돌 1곳 — `app/src/loop/music-graph.ts` tracks 줄:** ui-r5 D3 줄을 그대로 두고 `patch: t.pd.patch`만 `patch: pdEngineText(t.pd)`로 바꾼다.
- **조용한 중복 — `app/tools/arch-budget.json`:** `desktop/cm-task-route.test.cjs` 열쇠가 둘 생긴다(12줄 42000 · 22줄 41000). P2의 42000 줄을 지운다.
- **푼 합본에서 확인:** tsc 0 · `npm run arch` 상한 넘침 없음 · P2·D1·D3 마이크·arch 관련 15파일 140개 통과(skip 1).

## 병합 조건
1. 위 두 곳을 풀고 병합한다.
2. `test-inventory.json`을 `node tools/test-inventory.ts --update`로 맞춘다. 바탕에서 물려받은 차이도 함께 맞춘다.
3. main 병합은 사용자 승인 게이트를 그대로 지킨다.
4. N-2-1은 병합 전이든 뒤든 상관없다.

## Philosophy fit
- 넓힌 것: 자동 이전이 이제 실제로 뜻이 같을 때만 옮긴다(`$` 이스케이프, [loadbang] 계열은 사용자 결정대로 그대로 둠). 같은 작품이 세션 이력과 무관하게 돈다(정의 표 청소). 크기·형식 한계를 미리 말한다.
- 줄인 것: 없다. [loadbang]이 든 옛 작품은 옛 꼴로 남는다. 이것은 사용자가 정한 keep 결정이다.
