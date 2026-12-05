# Codex 한도로 대신한 Claude 독립 검토 — W2-AI 1차 (ui-r5 a85931d2 · 714c82b1)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트, 구현·수정 안 함 — 판정만) · Codex가 12-04까지 사용 한도라 대신함 · 범위: 원본 보호·Undo에 닿는 부분(총괄 지시)
- 대상:
  - a85931d2(원인 사슬): `app/src/loop/pd-chain.ts` withPdHops·pdReach · `td-back-run.ts` · `mesh-chain-run.ts`
  - 714c82b1(구조 탐색 Code Mode): `desktop/cm-struct.cjs` · `cm-candidates.cjs` pd.struct.stage · `cm-policy.cjs` · `cm-write.cjs` · `app/tools/pd-struct-cli.ts`
- 읽은 원문: AI_EXT_20261125.md W2-AI 절(878ba2ed) · 두 커밋 diff 전체 · `pd-struct-explore.ts` patchOf · `desktop/cm-struct.test.cjs` 전문
- 돌린 것(878ba2ed 임시 worktree):
  - `node --test desktop/cm-struct.test.cjs`: **2 통과**(진짜 pd-serve)
  - e2e `pd-chain.spec.ts` + `code-mode-candidates.spec.ts`: **3 통과**
  - 내 재현 둘(/tmp, 저장소에 넣지 않음): `/tmp/rv-scripts/dupdel.mts`(앱 pd-lite wasm) · `/tmp/rv-scripts/pdreach.mts`

## 판정: **FAIL**

재현되는 결함이 둘 있다.
- **D1**: 같은 이름의 `$0` 지연선이 겹쳐 채택된 구조가 탐색에서 잰 구조와 다르게 돈다.
- **D2**: 원인 사슬이 하위 패치가 든 Pd 글에서 닿지 않는 경로를 '구조로 닿음'으로 이어 붙인다(거짓 원인).

## 1. pd.struct.stage — 후보 거래·한 칸·원본 글
- **후보 거래를 탐 — 예.** `CAND_CAPS`의 `pd.struct.stage`(app 'pd' → `PD_IDS`)는 `pdCandidate`(pd.patch.apply와 같은 사전 검사·전후 비교·소리 검사) 길로만 간다. 바로 넣는 길(`set`)은 시험이 0번을 단언한다. 채택 전 작품 그대로, 채택 = 외부 기록 `group` 한 칸, Ctrl+Z 한 번에 원래(시험 통과).
- **원본 Pd 글 보존 — 글자는 예.** 채택한 글에 `delwrite~ \$0-fb0 1000`·`delread~ \$0-fb0 …`가 이스케이프 그대로 들어간다(시험 출력으로 확인). 사람 패치 줄도 그대로다.
- **D1 (P2 · 재현) 같은 이름 `$0-fbK` 지연선이 한 캔버스에 겹침**
  - 근거: `patchOf`(pd-struct-explore.ts)는 후보마다 `\$0-fb<단 번호>`를 쓴다. `pdTextOps`(cm-struct.cjs)는 그 글을 사람 트랙의 같은 캔버스에 dx만 옮겨 더한다. `$0`은 캔버스마다 하나라 이름이 겹친다.
  - 겹치는 경우: 후보 둘을 나란히 올리거나(시험 `cm-struct.test.cjs`도 그렇게 함 — pick과 FB가 둘 다 `$0-fb0`), 사람 패치가 이미 `$0-fb0`을 쓸 때.
  - 재현(`dupdel.mts`, 앱과 같은 pd-lite): 하나면 경고 없음. 둘이면 Pd 기록에 **`warning: 1003-fb0: multiply defined` ×5**가 나고, 두 되먹임이 한 지연선을 함께 쓴다.
  - 그래서 채택한 소리는 탐색·개입이 잰 구조와 다르다. 사람 패치에 같은 이름이 있으면 사람의 지연도 바뀐다(되돌리기 한 칸으로는 돌아옴). 소리 검사·시험이 이를 잡지 못했다(시험은 이 상태로 통과).

## 2. 읽기 동사가 작품·오디오 스레드를 건드리지 않는가 — 예
- `pd.struct.explore`·`intervene`은 effect `read` · rollback `none`이다. `cm-write`에서 `STRUCT.exec`가 따로 Node 프로세스(`tools/pd-struct-cli.ts`)를 띄워 오프라인 그리기(pd-serve 또는 wasm 사본)만 한다. 앱 Pd 트랙·작품·처리기에 닿는 코드가 없다.
- 정책 `checkCall('pd_struct_*')` → kind `struct-read`.
- 시험이 탐색 두 번 뒤 작품 JSON이 그대로임을 단언한다(통과).
- 기록: 'pd-serve(native)' 그리기는 `tools/pd-dsptest/engine.ts`가 tmpdir에 임시 `.fudi`를 쓴다. 작품 파일은 아니지만, 머리말의 '파일 안 씀'은 조금 넓은 말이다.

## 3. 원인 사슬 withPdHops — 거짓 원인 있음(D2)
- **D2 (P2 · 재현) 하위 패치가 있으면 닿지 않는 경로를 'structure'로 이어 붙임**
  - 근거: `pd-chain.ts` pdReach는 `fudiStatements`의 모든 줄을 한 목록으로 번호를 매긴다. 하위 패치 안 상자(`canvas`…`restore` 사이)도 바깥 번호에 섞인다. 그러면 하위 패치 안의 `connect a o b i`(안쪽 번호)가 바깥 상자 둘을 잇는 선으로 읽힌다. 또 `if (hit) return 'yes'`가 `if (hidden) return 'unknown'`보다 앞이라, 하위 패치를 알아도 'yes'가 이긴다.
  - 재현(`pdreach.mts`): 바깥 `[r cw_td_a]`(아무 데도 안 이어짐) · `[s cw_out_x]`(바깥 `[r other]`가 먹임) · 하위 패치 `[pd sub]` 안에 `[f]→[f]` 선 하나.
    - 결과 `{"reach":"yes","why":"…[r cw_td_a]가 선·[s]/[r] 이름으로 [s cw_out_x]에 닿음"}`
    - 진짜 Pd에서는 닿지 않는다. 이 답이면 TD 값 → Pd → cw_out_x 단계가 근거 'structure'로 장부에 붙는다.
  - '모름' 처리: 하위 패치·`[; 이름]` 메시지는 'unknown'으로 두려는 설계다. 그러나 위 차례 때문에 하위 패치가 있으면 'unknown'이 아니라 'yes'나 'no'가 나올 수 있다. 하위 패치 안 번호가 섞여 바깥 번호도 어긋나므로 'no'도 믿을 수 없다. 하위 패치가 없는 글에서는 선·[s]/[r]·[s~]/[r~]·[throw~]/[catch~]를 따라가는 규칙이 맞다. 설명 상자(text)도 Pd처럼 번호에 들어간다(확인).
- 그 밖: TD 되돌림 가상 받기(`tdback:<이름>`)의 근거는 'unknown'이다(TD 안 계산 길을 모른다고 적음) — 맞다. 같은 [s]에 다른 원천이 닿으면 why에 적는 것도 맞다.

## 기록할 것
- D1의 겹침은 사람이 고른 후보를 그대로 옮긴다는 설계에서 나온다. 단 번호가 아니라 후보마다 다른 이름(예: 후보 id)을 쓰게 할지는 '코드로' 고칠 거리다.
- 머리말 '파일 안 씀'(위 2).

## Philosophy fit
구조 탐색 결과를 후보로만 들이고 채택 = 한 칸이라 원본·되돌리기는 지켜졌다. D1은 '정직한 추출'(잰 구조 ≠ 들어간 구조)을, D2는 원인 사슬의 정직성(실제/추정 구분)을 줄인다.
