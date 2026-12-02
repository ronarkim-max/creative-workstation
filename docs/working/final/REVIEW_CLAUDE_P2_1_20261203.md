# RUE P2 1차 독립 검토 — claude/rue-p2 (e1063953, 바탕 ui-r5 284a645a)

- 검토자: Claude(독립 검토 · 구현자 아님) · 2026-12-03 · 코드·가지 수정 없음, 커밋 없음
- 판정: **REVISE**. 엔진 로더는 Pd 0.56 순서와 같다. 평상시 할당은 0이고, wasm은 재현된다. 다만 결함이 셋 있다. ① 정의 표가 다시 짓기 뒤에도 남는다(숨은 상태). ② 옛 작품 자동 이전이 `$1`·[loadbang]이 든 평평한 글의 뜻을 바꾼다. ③ 정의 128칸은 엔진 수명 동안 누적된다. 이 셋을 고친 뒤 다시 확인해야 한다.
- 읽은 원문: git diff 284a645a..e1063953 전체(코드·시험·문서) · `PD_UNIFIED_ENGINE_PLAN_20261126.md` §2·§8 P2 줄·§12~15 · `spec/D1-D9_APPROVED_20261202.html` 00 구현 계약·D1(T05·T07·T08 포함 전체)·D2 · 구현자 보고 요지 · 비교용 Pd 원본 f009fd8(0.56.5) `s_loader.c` do_create_abstraction·sys_do_load_abs·sys_load_lib, `m_binbuf.c` binbuf_evalfile, `m_class.c` new_anything, `m_pd.c` pd_setloadingabstraction, `g_canvas.c` canvas_popabstraction·canvas_initbang, `g_clone.c` clone_makeone.

## 재현으로 확인한 것(통과)
| 항목 | 방법 | 결과 |
|---|---|---|
| wasm 재현 | `/tmp` worktree에서 `OUT=/tmp/rv-wasm bash engine/puredata-lite/build.sh wasm` | sha256 `df352a17…65445` 같음(저장소 파일도 같음) |
| 구현자 시험 | pd-p2-defs·pd-p2-migrate·one-graph-pd·one-graph·pd-record·pd-d1-engine | 6파일 63/63 통과(native 비교도 돎 — skip 없음) |
| 넓은 회귀 | pd-bitsame·d1-examples·d1-hidden·d1-host·pd-engine·pd-io*·pd-msg·pd-libs·pd-rt-wav·pd-struct-explore·pd-voices·src/model·music-graph·worklets | 42파일 532 통과 · skip 1 |
| 할당 상한 | pd-io-alloc·pd-msg-gc | 3/3 · 따로 [clone osc 8] 평상시 500블록 동안 pde_allocs 증가 0 |
| e2e | `playwright test e2e/pd-p2-migrate.spec.ts` | 1/1 |
| 로더 순서 | 위 Pd 원본과 줄별 대조 | pd_setloadingabstraction → was 저장 → canvas_setargs → (evalfile: suspend_dsp·setfilename·#A=0·#N=canvasmaker·eval·initbang·되돌림·setfilename ''·resume) → popabstraction 또는 was 되돌림 → setargs(0,0). suspend_dsp와 setargs의 차례만 바뀌었고 뜻은 같다. sys_load_lib가 loader를 경로마다 부르는데, path를 무시하고 1을 돌려주므로 첫 경로에서 끝나고 onloadlist에 오른다. 내장 이름이 이기는 것도 Pd와 같다(아래 N3). |
| 자기·상호 재귀 | 자체 시험(aa↔bb) | "aa: can't load abstraction within itself" · 엔진은 계속 돎(ok: 1) |
| hex 토막 경계 | 정의 UTF-8 정확히 490바이트 → `__pdd t` 1줄 · 491 → 2줄 · 텍스트 길이를 바꿔 489~981 · 한글 300자(토막 가운데에서 UTF-8이 잘림) | 모두 지어지고 [print]가 맞음 |
| 빈 정의·뒤섞인 차례·틀린 hex | `b ee; e;` · `t` 먼저 · `t hzz` 중간 | 반쯤 지은 정의가 남지 않음(두 상자 모두 못 지음) |
| Ctrl+Z 바이트 | 예제 9개 작품 모두: 열기 → 이전 → 다시 읽기 → undo → `serializeProject` 비교 | 6개 작품 이전 · 모두 바이트 같음 · 더 되돌릴 것 없음 · 작품 파일 그대로 |
| 예제 시작 카드 | 코드 추적 | `beginExample` → `replaceWork(exampleProject())` — pdMigrateOnOpen을 부르지 않음(파일 열기·복구 둘만) |

## 결함
### P2-1 (높음) 정의 표가 다시 짓기 뒤에도 남음 — 숨은 엔진 상태(D1 4차와 같은 부류)
- 원인: `__pdd x`(표 비우기)는 정의 머리글에만 있다. 그런데 `pdEngineText`는 정본이 없거나(평평한 글) `use`가 비면 머리글을 붙이지 않는다. `pde_sweep`·`pde_clear_some`·`clear`도 정의 표를 비우지 않는다. 커널은 트랙마다 엔진 하나를 계속 쓴다(clearSome 뒤 다시 짓기).
- 재현(진짜 wasm): 정의 vv로 짓기 → `clearSome`으로 다 지움 → `use` 없는 정본(또는 평평한 글 `obj 10 40 vv;`)을 지음 → `vv:1`, `stale: 5`가 찍힘. 새 엔진에서 같은 글을 지으면 `vv:0`.
- 뜻: 작품에서 정의를 빼도(고정을 풀어도) 그 세션에서는 옛 정의로 소리가 난다. 다시 열면 조용하다. 모델은 "작품에 없음"이라고 말해서, 같은 작품이 세션 이력에 따라 다르게 돈다.
- 고칠 곳(권장): `engine/puredata-lite/pd_engine.c`의 `pde_sweep()`, 또는 사용자 캔버스를 다 지우는 자리(`clear`·`pde_clear_some`이 0을 돌려줄 때·`pde_clear`)에서 정의 텍스트를 비운다(`__pdd x`와 같은 일). 머리글은 늘 지우기 뒤에 오므로 정상 길은 그대로다. `tools/pd-d1-hidden.test.ts`에 H-줄 하나(위 재현)를 더한다.

### P2-2 (높음) 자동 이전이 평평한 글의 뜻을 바꿈 — "구조가 같을 때만"을 판정이 못 잡음
- (a) 이스케이프하지 않은 `$` — `flatToSource`가 `$`를 `\$`로 바꾸지 않는다. 평평한 길에서 `msg 10 40 $1 5`는 살아 있는 달러(메시지 인자)다. 그런데 .pd 레코드 `#X msg 10 40 $1 5;`는 읽을 때 캔버스 인자로 풀린다.
  - 재현: [r go]→[msg $1 5]→[print m]에 `__send go 3`을 보내면, 옛 꼴은 `m: 3 5`, 옮긴 꼴은 `error: $1: argument number out of range` 뒤 `m: 0 5`가 나온다. `msg symbol $1`도 같다. `obj f $0`·`r $0-x`는 소리는 같지만 상자 글이 `\$0`에서 `1003`으로 굳는다.
  - 예제 6트랙은 모두 `\$`로 적혀 있어서 시험이 이것을 못 봤다. 문법(`pdProblems`)은 평평한 글의 맨 `$`를 받는다(AI·손으로 쓴 글·가져온 글).
  - 고칠 곳: `app/src/model/pd-migrate.ts` `flatToSource`에서 `(?<!\\)\$` → `\$`(Pd 저장과 같은 이스케이프). 시험에 맨 `$1` msg와 `$0` obj 경우를 더한다(엔진 대조).
- (b) [loadbang] — 평평한 길(pde_flat)은 [loadbang]을 부르지 않는다. 옮긴 길(`__pdx 0` → canvas_loadbang)은 부른다.
  - 재현: [loadbang]→[print lb]에서 옛 꼴은 아무것도 찍지 않고, 옮긴 꼴은 `lb: bang`을 찍는다. 사용자가 여는 순간 초기화·[metro] 시작·값 보내기가 새로 일어난다. 알림은 "소리·구조 같음"이라고 말한다.
  - 고칠 곳: `migratePdStore`가 loadbang류([loadbang]·ELSE·cyclone의 load 계열)가 있으면 옮기지 않고 이유를 남기거나, 알림에 "이제 [loadbang]이 돎"을 적는다. 어느 쪽인지는 뜻을 바꾸는 결정이라 FIX-OR-FEATURE-01에 따라 사용자에게 묻는다. 권장은 옮기지 않고 이유를 남기기(지금 판정 원칙 "다르면 그대로 둠"과 맞음).
- 판정 `shape()`는 parsePd 글만 비교한다. 엔진 뜻(달러 해석·적재 시점 사건)은 보지 않는다. 판정을 바꾸지 않더라도 위 두 부류는 따로 막아야 한다.
- 같은 대조에서 같았던 것: 쉼표 msg · `\;` msg · `\$1` · `\,` · table · 빈 [pd] · declare · `, f N` 폭 · expr 쉼표 · floatatom · 주석 쉼표. 중간 `clear`가 든 글은 옮기지 않았다(정직).

### P2-3 (중간) 정의 128칸이 엔진 수명 동안 누적 — 조용히 못 지음
- 원인: `__pdd x`가 글만 비우고 `pde_defn`은 줄이지 않는다. 새 이름마다 칸을 하나씩 쓴다.
- 재현: 같은 엔진에서 이름이 다른 정의 130개를 차례로 지으면(매번 clear + 머리글) 129번째부터 `couldn't create`만 나온다. 엔진에 이유가 없다(`pdd_stmt`가 칸이 차면 말없이 버림).
- 뜻: 한 작품은 32개 상한이라 처음 열 때는 괜찮다. 하지만 한 세션에서 정의 이름을 자꾸 바꾸거나 AI가 여러 번 지으면 결국 막힌다. 다시 열면 풀린다.
- 고칠 곳: `pdd_stmt` `x` 때 `pde_defn = 0`으로 비운다. 클래스 이름은 Pd에 남으므로, 로더에서 `class_new` 전에 이미 등록됐는지 `zgetfn(&pd_objectmaker, name)`으로 본다(또는 등록 이름만 따로 기억). 그리고 칸이 차면 `pd_error`로 이유를 남긴다.

### P2-4 (중간) 정의 크기 합과 엔진 글 상한이 맞지 않음
- 정의 하나가 256000자까지 허락된다(`pdStoreProblems`). 머리글은 hex라 2배가 되어 커널 `accept`(256 KiB 미만)를 넘는다. 재현: 166 KB 정의 4개는 머리글 1.34 MB로 만드는 데 170 ms가 들고, 커널이 거절한다("ASCII 글만 · 256 KB까지"). 정의 하나라도 약 128 KB를 넘으면 거절된다. 모델은 "supported", 문법 검사는 통과라서 사람은 이유를 모른다.
- §15 ASSUMPTION (1) "작품당 32개 상한이라 작음"은 크기로는 틀리다.
- 고칠 곳: `pdStoreProblems`(또는 `pdProblems`)에서 `pdEngineText(store).length < 256*1024`를 보고 실제 이유를 말한다. 거절 알림에 "정의 머리글 포함 크기"를 적는다. 길게는 머리글을 hex가 아닌 꼴로 줄이거나 따로 보낸다(P3).

### P2-5 (중간) 닫히지 않은 #N canvas가 든 정의를 받아들임 → gstack이 깨지고 본 패치 상자가 사라짐
- `importDef`·`editDef`·`pdStoreProblems`는 정의 글의 parsePd 문제를 보지 않는다. parsePd는 "닫히지 않은 #N canvas 1개"라고 알지만 막지 않는다.
- 재현: 정의가 `#N canvas…; #N canvas…; #X obj print in2;`이면 `error: consistency check failed: gstack_pop`이 나고, 본 패치에서 그 뒤 상자([r go]·[print])가 사용자 캔버스에 없다(graph = [bad]뿐). 이때 `hidden().swept` = 0이다. 네이티브 Pd도 같은 gstack_pop을 낸다(Pd와 같은 동작). 하지만 앱의 숨은 상태 규칙(지어낸 것이 화면에 안 보이게 남지 않음)에는 어긋난다.
- 고칠 곳: 정의 들이기·새 판·문서 검사에서 parsePd `problems`가 있으면 거절(이유 표시). 엔진 쪽 보강(선택): `pde_abs_create` 뒤에 `s__X`가 `was`가 아니면, 남은 캔버스를 `pdx_end`처럼 거두어 버린다.

### P2-6 (낮음) 시험·기록
- `test-inventory.json`에 P2 새 시험(e2e 1, 단위 3파일)이 없다. 구현자 주장 "check:changed가 끝까지 못 돎"은 **바탕에서 온 것이 맞다**. 284a645a에서 `node tools/inventory-early.ts e2e`를 돌리면 목록에서 없어짐 1(CM-08)·새 시험 10으로 같은 실패가 난다. 다만 P2가 자기 새 e2e 1개를 더했다(11). 병합 때 `node tools/test-inventory.ts --update`로 함께 맞춘다.
- e2e의 "작품 파일 그대로" 확인(`readFileSync(TIDEWELL) === text`)은 늘 참이다. 브라우저는 버퍼 업로드라 그 파일을 쓸 길이 없다. 실제 보호(저장 전 디스크 안 씀)는 다른 시험 몫이라고 적거나 빼는 편이 정직하다.
- 시험 약화: 없음. 바뀐 기대 세 곳(pd-record clone `runtime-blocked`→`supported` · pd-d1-engine blocked `/clone.*P2/`→`[]` · one-graph 맨 위 4상자 필터 `within===undefined`)은 기능 변화에 맞고, 반대 경우(정의 없음 = 막힘, 안쪽 계층)를 새로 단언한다. one-graph는 맨 위 밖 노드 수를 더 이상 세지 않는다. 다만 새 단언으로 계층을 따로 본다.
- `arch-budget.json` `cm-task-route.test.cjs` 42000: 그 파일은 P2가 바꾸지 않았고, 바탕에서 이미 40876 B로 softLimit을 넘었다(물려받음 — 약화 아님). ui-r5는 41000으로 이미 올렸다(아래 병합).

## 막지 않는 지적(N)
- N1 구조 보기 비용: 옮긴 tidewell `buildOneGraph`가 58.8 → 96.0 ms/부르기(정본 parsePd + 계층)로 늘었다([VM] Node). 자주 부르면 메모가 필요하다.
- N2 `engineGraph`마다 머리글을 hex로 다시 만든다(정의가 없으면 0.08 ms · 큰 정의는 수십~백 ms). 정의 판 지문으로 캐시하는 것을 권장한다.
- N3 정의 이름이 내장·라이브러리 클래스(예 `mtof`·`inlet`)와 같으면 엔진은 내장을 쓴다(Pd와 같음 — 재현 `o: 440`). 하지만 parsePd·구조 보기는 그 상자를 abstraction 인스턴스(ref 선)로 보인다. `importDef`에서 알려진 클래스 이름을 거절하거나 "내장이 이김"을 표시하는 것을 권장한다.
- N4 다시 짓기는 처리기 process 안에서 문장 단위로 쪼개 돈다. [clone 큰수 정의] 한 문장은 한 블록 안에서 인스턴스를 전부 짓는다(시간 상한 없음). `resize` 메시지도 실행 중 인스턴스를 짓는다(Pd 뜻 그대로 · 할당 있음). 평상시 할당 0은 확인했다. 짓기 순간 블록 기한은 재지 않았다(모름).
- N5 `pdIslands` 경계: [r]/[s]만 읽는다(`r~`·`throw~`·`catch~`·`value`·`table` 빠짐). 하위 패치·정의 안의 `$0-` 이름도 경계로 센다. 자리라는 문서와는 맞다. P3에서 채울 것.
- N6 자동 이전 한 칸 때문에 방금 연 작품이 '저장 안 된 변경' 상태가 되고 자동 저장에도 새 꼴로 들어간다(e2e가 그 대화 상자를 조건부로 처리함). 사람이 알아차릴 수 있는지는 화면으로 확인하지 않았다(모름).
- 모름: 반복 짓기 때 메모리 누수(wasm 메모리를 보는 손잡이가 없어 재지 못함). 코드로 보면 binbuf·setargs는 풀고, `pdd_acc`는 최대 정의 크기까지만 남는다. PC 실기기 확인은 없음([VM]만).

## P3 메모
- 섬 분할기가 정의·[clone] 인스턴스를 섬 경계로 자를 때 `$0`(인스턴스마다 새로)·[clone] 내부 [r $0-…]는 섬 안에 묶여야 한다. pdIslands 상자 목록에 정의 안 상자를 넣는다.
- 짓기 비용(N4)은 PoC-0 M1과 같은 꼴로 [clone N]을 잰다. 블록 기한(D2-T08)이 나오기 전에는 큰 clone 짓기를 블록 사이로 나눌지 정해야 한다.
- 정의 머리글을 매번 다시 보내는 대신 판 지문이 같으면 보내지 않게(엔진 표 유지) 하는 것은 P2-1 고침과 함께 설계한다(지우기 = 표 비움 규칙과 부딪히지 않게).
- 섬 경계 계약을 화면 선·AI 응답에 보이는 것(§2 마지막 줄)은 아직 없다.

## 병합 예상(ui-r5 58c2c055 위 · 임시 worktree에서 시험 · 고친 가지는 만들지 않음)
- 충돌 1곳: `app/src/loop/music-graph.ts` engineGraph `tracks` 줄. **해결**: ui-r5(HEAD) 줄(D3 micMute·micFed·micGate·srcIndex·rec)을 그대로 두고, `patch: t.pd.patch`만 `patch: pdEngineText(t.pd)`로 바꾼다. import 두 줄(pdEngineText·PD_MIC_*)은 모두 둔다.
- **조용한 충돌**: `app/tools/arch-budget.json`가 자동으로 합쳐지면서 `"desktop/cm-task-route.test.cjs"` 열쇠가 **두 번** 생긴다(P2의 42000, ui-r5의 41000). JSON.parse는 뒤의 41000을 쓴다. 해결: P2 줄(42000)을 지운다(파일은 40876 B라 41000 안에 듦).
- pd-kernel.ts: P2가 바꾸지 않음(39846 B) → ui-r5의 39976 그대로, 충돌·상한 문제 없음. wasm: D3가 바꾸지 않아 충돌 없음(P2 것 그대로). DECISIONS_CURRENT.md: P2가 바꾸지 않아 충돌 없음(ui-r5 D3 줄 그대로). P2 ASSUMPTION은 계획 §15에만 있다. 사용자 결정이 필요한 P2-2(b)가 정해지면 그때 DECISIONS_CURRENT에 적는다.
- 위처럼 푼 합본에서 확인: tsc 0 · `npm run arch` 상한 넘침 없음 · P2·D1·D3 관련 시험 14파일 122개 통과(skip 1) · e2e 목록 미리 확인은 바탕과 같은 꼴의 차이(새 시험 14 · 없어짐 1)이니 `--update`로 맞춤.

## 병합 조건
1. P2-1·P2-2(a)·P2-3 고침과 회귀 시험(고치기 전 실패를 확인할 것). wasm을 다시 지으면 sha를 다시 재현할 것.
2. P2-2(b)는 사용자 답(옮기지 않음 / 알리고 옮김)대로 처리. 답이 오기 전에는 loadbang류가 있으면 옮기지 않는다(보수 쪽).
3. P2-4·P2-5는 최소한 검사·이유 표시. 엔진 보강은 선택.
4. 병합 때 music-graph 충돌 해결 + arch-budget 중복 열쇠 제거 + test-inventory 갱신.
5. 독립 재검토(2차) 뒤 main 병합 게이트는 그대로(사용자 승인).

## Philosophy fit
넓힌 것: 작품 안 정의(abstraction·[clone])를 파일 없이 돌린다(새 창작 행위: 정의 재사용·복제). 구조 보기에서 계층·정의를 직접 볼 수 있다. 옛 작품이 Ctrl+Z 한 칸으로 되돌아온다. 줄인 것·위험: 자동 이전이 "소리·구조 같음"이라고 말하면서 `$1`·[loadbang] 작품의 뜻을 바꿀 수 있다(정직한 표현·원본 보호에 어긋남 — 승인 없음, 고칠 것). 세션 이력에 따라 같은 작품이 다르게 돈다(P2-1 — 정직한 실행에 어긋남).
