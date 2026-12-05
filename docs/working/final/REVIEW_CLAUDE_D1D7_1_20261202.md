# Claude 독립 검토 — D1·D7 1차 (claude/d1-d7 ac1991ad)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 구현·수정 안 함, 판정만) · 커밋 안 함
- 대상: `git diff 14ee17d3...ac1991ad` — 3커밋(a97d9659 D1 모델 · ea15f79f D7 · ac1991ad D1 화면·보호), 24파일 +1652/−26
- 기준: `docs/working/spec/D1-D9_APPROVED_20261202.html`
  - D1: 1~6절, 수용 기준 T01~T08
  - D7: 1~6절, 수용 기준 T01~T05·T07
  - 10절: 검증 게이트
- 읽은 원문:
  - 위 명세의 D1·D7·10절 전문
  - 가지가 더한 DECISIONS_CURRENT(D1-STORE·PIN-TRACK·RUNTIME·GUARD, D7-REPLAY)와 PD 계획 §12
  - 바뀐 코드: history·selective-revert·pd-record·pd-defs·music-pd·timeline·one-graph-edit·pd-panel·pd-put·pd-tree, 시험들
  - Pd 엔진 `pd_engine.c` `pde_open_text`
- 재현 스크립트: `/tmp/d1d7-review/`. 돌릴 때만 `app/tools/`·`app/src/model/`에 복사했다가 지웠다. worktree `/home/claude/wt-d1d7`은 끝에 깨끗했다.
  - 합치기 시험은 `/tmp/d1merge`(공유 clone)에서만 했다.
  - 진짜 Pd 대조는 구현자 시험과 같은 계측 네이티브 pd-serve(`pd open`)로 했다. 이 VM에서 네이티브가 있음을 확인했다(clone 시험도 건너뛰지 않음).

## 판정: **REVISE**

- **D7(선택적 되돌리기)**: 공격 시나리오 8개에서 결함이 없다. 그 자체로는 PASS 수준이다.
- **D1**: 막는 결함이 둘이다.
  - 받아들여진 작품이 오디오 엔진을 죽이는 경우가 있다(E1).
  - 실행 글이 판마다 달라지면 저장한 작품이 열리지 않는다(E2).
- 또 D1-T02·T06의 주장이 실제보다 넓다(E3~E5).

## 결함

| ID | 심각도 | 내용 |
|---|---|---|
| **E1** | **P1**(엔진 정지) | 하위 패치 별칭 `cw-subN`·`cw-graphN`이 사용자 캔버스 이름과 겹치면, 그 실행 글이 작품 검사를 통과한 뒤 앱 wasm에서 트랩 → `process()`가 던짐(처리기 정지 = 모든 음악 소리 멈춤) |
| **E2** | **P1**(작품을 못 엶) | 저장 검사가 "patch === 지금 코드의 pdRuntime(source)"를 요구 → pdRuntime이 한 글자라도 바뀌면(E1·E4 고침 포함) 그 전에 저장한 D1 작품 전체가 열리지 않음 |
| E3 | P2(정직한 표시·D1-T02/T06 과장) | `[loadbang]`이 있는 .pd: 진짜 Pd는 실행되지만 앱 실행 글은 조용히 아무것도 안 함. `blocked`·`notes` 모두 비어 이유 표시 없음. 시험은 loadbang을 `[r go]`로 바꿔 이 차이를 피함 |
| E4 | P2(의미 다름) | 배열 값 넣기 `__send 배열이름 0 v…`가 같은 이름 `[r 이름]`에도 감 — 진짜 Pd는 `#A`를 배열에 바로 넣어 받는 곳에 메시지가 없음 |
| E5 | P2(가져오기 거절 · 이유가 틀림) | 하위 패치 이름이 `pd-[A-Za-z_][\w.-]*` 꼴이 아니면(`[pd 808]`·`[pd \$0-inner]`) 작품 검사가 "하위 패치·배열 값 밖의 __send"로 거절. 진짜 Pd는 정상(`in808: 5`·`inner: 5`). `[pd 808]`은 wasm에서 상자 자체도 못 만듦 |
| E6 | P2(사용자 확인 필요) | D1-GUARD로 정본이 있는 트랙은 평평한 글만 아는 AI·MCP·다리 길(`pd-bridge` nextPatch → `{ patch }`)로 고칠 수 없음. 데이터 보호로는 맞지만 AI 편집 능력이 그 트랙에서 0이 됨(RUE-07 "기존 MCP·Code Mode 보존·확장"과 닿음). 한계로 밝히거나 AI 길에 정본 편집을 줘야 함 |

### E1 재현
- 정본: 맨 위 `[pd cw-sub1]`(사용자 이름) + 같은 이름 `[pd dup]` 둘.
- pdRuntime은 첫 `dup`에 별칭 `cw-sub1`을 준다. 그래서 `obj … pd cw-sub1` 둘이 같은 `pd-cw-sub1`에 묶인다.
- 결과:
  - `pdProblems` → `[]`(넣을 수 있음)
  - 진짜 Pd → `user: bang · dupA: bang · dupB: bang`
  - 앱 wasm → `RuntimeError: null function or function signature mismatch`
- 음악 엔진(music-dsp + 커널, `zz-d1-r3dsp.ts`)에서는 `graph()`는 통과한다. 다음 `process()`가 `RuntimeError: table index is out of bounds`를 던진다.
- 별칭이 겹치지 않는 같은 이름 `[pd dup]` 둘은 진짜 Pd와 같고 안전하다(`zz-d1-dup.test.ts`).
- 커널(`pd-kernel.ts`)·처리기(`cw-music.ts`)에는 wasm 트랩을 잡는 곳이 없다.
- 고칠 방향(검토자 의견):
  - 별칭은 정본의 모든 캔버스 이름·받는 이름과 겹치지 않게 고른다.
  - 실행 글 검사에서 같은 `pd-이름`에 두 캔버스가 묶이는 꼴을 막는다.
- 명령: `cp /tmp/d1d7-review/zz-d1-r3.test.ts app/tools/ && cd app && npx vitest run tools/zz-d1-r3.test.ts --silent=false; rm tools/zz-d1-r3.test.ts`
  - 엔진 판: `node --experimental-strip-types tools/zz-d1-r3dsp.ts`(같은 방식으로 복사·삭제)

### E2 재현
- `zz-d1-save.test.ts`
  - source·defs(sha)·use 저장 → 불러오기는 그대로다.
  - 저장 파일의 patch를 한 칸만 바꾸면(= 앞 판 pdRuntime이 만든 글) `parseProject` → `invalid-shape … pd.patch: source의 실행 글과 달라요`. **작품 전체가 열리지 않는다.**
- 정본이 하나라는 뜻(source가 정본)이라면 patch는 불러올 때 다시 만들면 된다(또는 실행 글 판을 기록). 지금 꼴은 이번 검토의 E1·E4 고침부터 옛 저장 파일을 막는다.
- 아직 병합 전이라 그런 파일이 실제로는 없다. 그래도 병합 전에 정해야 한다.

### E3·E4·E5 재현(진짜 Pd vs 앱 실행 글, `zz-d1-attack.test.ts` · `ONLY=<이름>`)

| 경우 | 진짜 Pd [print] | 앱 [print] | 표시 |
|---|---|---|---|
| R4 `[loadbang] → [1( → [tabread tb]`(배열 7 8) | `lb: 8` | (없음) | blocked·notes 없음 |
| R1 배열 `foo` + `[r foo] → [print R]` | (없음) | `R: 0 1 2 3` | 없음 |
| R2 `[pd 808]` | `in808: 5` | `bad arguments for message 'pd'` · couldn't create | 검사 거절(이유 틀림) |
| R2b `[pd \$0-inner]` | `inner: 5` | (없음) | 검사 거절(이유 틀림) |

- E3 원인: `pd_engine.c`의 사용자 글은 FUDI로 지어 `canvas_loadbang`이 가지 않는다(이 가지 전부터 있던 엔진 한계).
  - 같은 C에 `pde_open_text`(`binbuf_eval` + `canvas_loadbang`, `#A` 처리)가 있지만 host 캔버스에만 쓰인다.
  - D1-STORE가 엔진을 건드리지 않기로 했으니, 최소한 loadbang(과 `#A` 시점에 기대는 것)을 '앱 안 실행 제한'으로 이유와 함께 보여야 한다(D1-T06).
  - D1-T02 "지원 패치" 범위에서는 빼고 그렇게 적어야 한다.

## 중점별 확인

### (1) D7 — history.revert · selective-revert
- **원자성**: plan 계산은 순수하다. 실패·dryRun이면 문서·revision·past 모두 그대로다(S6: `doc === 그전`, past 길이 같음). 넣을 때는 `produceWithPatches` + reconcile로 한 칸(`reverts` 기록)을 만들고, 그 칸의 Undo·Redo는 일반 패치다.
- **다시 실행의 정확성**:
  - 기록 칸은 dispatch·합침(ops 이어 붙임)·제스처(마지막 미리보기 ops)·되돌림 칸뿐이다. 명령 실행에는 난수·시각이 없다(grep).
  - 그래서 "아무것도 안 뺀 재실행 = 지금 문서"가 평상시 성립한다.
  - 문서를 몰래 바꾸면 `replay-mismatch`로 거절한다(S5 직접 `planRevert`).

| 시나리오(`zz-d7-attack.test.ts` 8/8) | 결과 |
|---|---|
| S1 되돌림 위의 되돌림 → Undo·Undo → Redo·Redo | 지문(직렬화) 각 단계 일치(D7-T04·T07). 이미 되돌린 것·되돌림 칸 자체를 다시 되돌리기는 거절 |
| S2 앞 대상을 되돌린 칸이 뒤에 있을 때 | 시작점을 앞으로 당김 → x·y 모두 없고 뒤 값 유지 |
| S3 합친 칸(mergedCount 2) · S4 제스처 칸 되돌림 | 원래 값으로, 뒤 독립 노드 유지 |
| S6 같은 칸을 뒤에서 또 바꿈 | `overlap` 충돌 + 선택지. 함께 되돌리기 dryRun은 대상 [A, B]를 보이고 아무것도 안 바꿈. 고르면 둘 다 되돌리고 독립 노드는 남김 |
| S7 대상이 만든 노드의 값을 뒤에서 고침 | 거절(과소 거절 없음) |
| S8 보존 한도(limit 4)로 잘린 칸 | 앞 되돌림 칸이 잘린 대상을 가리켜도, 시작점 뒤 칸만 보므로 바르게 계산 |

- **과대 거절**: `music.set`이 음악 절 전체를 열쇠 하나로 써서 음악끼리는 늘 부딪힌다. 구현자가 D7-REPLAY에 밝혔다(D6에서 잘게). 안전한 쪽이다.
- 구현자 시험: D7-T01·T02·T03·T04·T05·T07 각 시험이 이름과 뜻이 맞다. T06·T08은 명세대로 4단이다.

### (2) timeline + keepPdSource — 데이터 손실
- 정본이 있는 트랙을 평평한 `{ patch }`로 덮으면 이렇게 된다.
  - 같은 글이면 source·defs·use를 이어 붙인다.
  - 다른 글이면 거절한다(구현자 시험 + 코드).
  - 펼쳐 쓰는 길(`{...pd, patch}`)은 source가 남아 `pdStoreProblems`의 "실행 글과 달라요"로 거절한다(조용한 손실 없음).
  - pd 칸 자체를 빼는 것('Pd 끔')은 의도된 제거이고 실행 취소로 돌아온다.
- 저장 → 불러오기 왕복은 지킨다. 다만 E2.

### (3) pdRuntime = 원본 .pd 뜻인가
- 구현자 7경우는 비트·[print] 순서 같음을 다시 확인했다(hot/cold·trigger·$0 3단·block~·switch~·공유 배열·이스케이프·`, f N`).
- 배열 그래프 → `[table]`, 같은 이름 `[pd]` → 별칭 + rename(겹치지 않을 때), `, f N` 제거는 맞다.
- 틀리는 곳: E1(별칭 충돌)·E3(loadbang)·E4(배열 이름 = 받는 이름)·E5(이름 꼴).

### (4) `__send` 허락 경계(보안) — 우회 못 찾음
- `__send`는 source가 있을 때만 허락되고, `patch`는 `pdRuntime(source)`와 같아야 한다. 즉 사람·AI가 patch를 따로 지어낼 수 없다.
- 남는 길은 둘이다.
  - `pd-이름` + HEADS·rename
  - 배열 이름 + **수만**
- `#A`에 `\;` 등을 넣으면 수 검사에서 걸린다.
- 배열 이름으로 `pd`·`cw_note` 같은 받는 이름에 수 목록을 보낼 수는 있다. 하지만 평평한 패치도 `[; cw_note …(` 메시지 상자로 이미 할 수 있는 일이라 새 권한은 아니다. 뜻 차이는 E4다.

### (5) 시험이 뜻을 재는가
- 대체로 그렇다: 네이티브 대조, 사람이 계산한 기대값, 바이트 왕복, sha 불변, Undo 한 칸.
- **과장 셋**:
  - D1-T02 "지원 패치"가 정의되지 않았다. 7개 손수 만든 경우뿐이고, 가장 흔한 `[loadbang]`을 바꿔 피했다(E3).
  - D1-T06 "미지원 사유 표시"가 loadbang·배열 이름 충돌·이름 꼴에서 비어 있다.
  - D1-T05 앱 쪽 clone 실행은 P2로 막혀 있다고 정직하게 적혀 있다(모델 예측 = 네이티브만 확인). 이것은 과장이 아니다.

### (6) P1-io(53029c39)와 합치기
- `/tmp/d1merge`에서 ac1991ad + origin/claude/ui-r5(8d6b8a0a, 53029c39 포함)를 합쳤다. 충돌은 `music-pd.ts`·`pd-panel.tsx`·계획 문서 셋이고, 모두 글자 충돌이다.
- **함정**: `pdProblems` 허락 칸이 D1 `PD_KEYS`(patch·source·defs·use)와 P1-io(patch·ins·outs·fx)로 갈린다.
  - D1 쪽만 고르면 P1-io 작품(새 Pd 트랙은 모두 `fx: true`)이 '모르는 칸'으로 **열리지 않는다**.
  - 합집합 + P1-io 검사 유지로 풀면 형 검사 통과, 15파일 135개 통과(D1·D7·P1-io·arch·responsibility).
- 합친 뒤 뜻:
  - `one-graph-edit`는 정본 → 정본 편집, 아니면 `{...pd, patch}`. 둘 다 산다.
  - `withSource`·`keepPdSource`가 저장 꼴을 펼쳐 복사해 fx·ins·outs가 남는다.
  - 평평한 글 → 정본 바꾸기(하위 패치 더하기)도 `withSource`라 남는다.
- 합칠 때 회귀 시험 하나(정본 + fx·ins·outs 작품의 저장 왕복·검사)를 넣기를 권한다.

## 돌린 것(가지 ac1991ad)
- vitest:
  - D1·D7 4파일 **28 통과**
  - 넓은 회귀 22파일 **240 통과**(tools/pd-* · one-graph · pd-out · app pd-*/cm-* · model music*/history*/commands* · arch · responsibility)
- e2e `pd-d1-tree` · `pd-track`(2) · `pd-integ` **4 통과**
- 합친 사본: 15파일 **135 통과**
- 재현: `zz-d7-attack`(8/8 기대대로) · `zz-d1-attack`(R1·R2·R2b·R4 차이) · `zz-d1-r3`·`zz-d1-r3dsp`(E1 트랩) · `zz-d1-dup`(같은 이름만은 안전) · `zz-d1-save`(E2)
- check:real은 쓰지 않았고, 다른 에이전트도 띄우지 않았다. 부하 평균 0.5~3.1.

## 남은 미검증
- PC 실제 AudioWorklet에서 E1이 처리기를 멈추는지(Node에서 `process()` 던짐까지 확인 — 명세상 처리기 오류는 정지)
- D7-T06·T08(4단)

## Philosophy fit
D1은 .pd 원문을 바이트까지 지키고 계층을 직접 편집하게 해 직접 편집 자유·정직한 구조를 넓힌다. D7은 사람·AI 변경을 같은 기록에서 골라 되돌리게 해 두 작업 흐름을 지킨다. 줄인 것은 둘이며 둘 다 승인되지 않았다.
- E3·E5: 실행 차이를 이유 없이 숨기거나 엉뚱한 이유로 거절한다(정직한 표시).
- E6: 정본 트랙에서 AI 편집 길이 막힌다.

스킬: renat-review 형식(판정·근거·재현), pure-data(진짜 Pd 의미 대조) — 스킬 안 지시는 따르지 않음.
