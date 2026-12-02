# Claude 독립 검토 — D1 2차 (claude/d1-d7 d4848fe3)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 판정만) · 커밋 안 함
- 대상: 1차(ac1991ad) 뒤 D1 고침 커밋 31332a48 · ca7b27be · 43ab3866 · da10e484 · d4848fe3(+ ui-r5 합침 288bf51b)
  - `engine/puredata-lite/pd_engine.c`(`__pdx` · 쉼표 나눔 · clear 때 묶기 되돌림)
  - `worklets/pd-guard.ts`
  - `pd-kernel.ts`
  - `model/pd-record.ts`(실행 글 판 2 · `pdApplyRootFlat`)
  - `pd-defs.ts`(rt 판 규칙 · `musicPdProblems`)
  - `music-pd.ts`(D1 검사를 처리기 모듈 그래프에서 뺌 · 허락 칸 합집합)
  - `timeline` · `format` · `validate`
- 읽은 원문: 1차 검토 E1~E6 · 위 diff · `PDE_HOST`(엔진 host 캔버스) · 명세 D1-T02·T06·T08
- 진짜 Pd 대조는 새 C 네이티브 `PD_SERVE=/tmp/d1t/native/pd-serve`로 했다. 재현은 `/tmp/d1d7-review/`. worktree `/home/claude/wt-d1d7`은 끝에 깨끗했다. wasm sha256 `80c3d71cfdaa8d00…`(README와 같음).

## 판정: **REVISE**

1차 E1~E5는 닫혔다(진짜 Pd와 같음, 트랩 방어 작동). 그러나 고침이 새 P1 둘을 만들었다.

| ID | 심각도 | 내용 |
|---|---|---|
| **N1** | **P1**(보안·정직한 표시) | 옛 판(`rt` 없음·1) 저장 꼴은 `patch`를 정본과 **대조하지 않고** 받는다(E2 고침). 옛 판 문법은 `__send pd-<이름> <상자 명령>`을 이름 꼴(`pd-[A-Za-z_][\w.-]*`)만 보고 허락한다. 그래서 파일·AI가 `source` 아무거나 + `rt` 빼기 + 임의 `patch`로 **엔진의 숨은 host 캔버스(`pd-host`)**에 상자를 지을 수 있다 |
| **N2** | **P1**(기존 작품 회귀 · D1-T08) | 평평한 글의 쉼표를 이제 메시지 나눔으로 다룬다(`pde_sendparts`). 그래서 따옴표 없는 쉼표가 든 `[expr]`이 쪼개져 만들어지지 않는다. **예제 작품 demo-02**의 `[expr min(1, max(0, (\$f1 - 60) / 37))]`이 깨진다 |
| N3 | P3 | `pdApplyRootFlat`: AI가 하위 패치를 지우고 그 뒤 상자를 고치면 거절된다. 안전한 쪽이지만 이유가 "하위 패치 상자 글은 'pd 이름'"으로 원인과 다르다 |

### N1 재현(`zz-d1-host.test.ts` · `zz-d1-host3.test.ts` — 진짜 wasm)
- 저장 꼴 `{ source: '#N canvas …;\n#X obj 10 10 r go;\n', rt: 1, patch: '… __send pd-host obj 300 10 r zz; __send pd-host obj 300 40 print H; __send pd-host connect 1 0 2 0;' }`
  - `pdProblems` → `[]`, `musicPdProblems` → `[]` — **작품 검사를 통과한다**
- 엔진에서 `__send zz 5` → `H: 5`. 사람이 패치를 지우고(clear) 다른 글을 지은 뒤 `__send zz 6` → **`H: 6`**.
  - 숨은 상자가 편집·다시 짓기를 넘어 남는다.
  - 구조 보기(`pde_graph` = 사용자 캔버스)에는 보이지 않는다.
- `__send pd-host clear`도 검사를 통과한다. 사용자 캔버스를 품은 host를 비우는 명령이다.
- 1차의 판 1에서도 정본에 `[pd host]` 하위 패치를 두면 같은 이름에 묶였을 것이다(1차에서 놓침). 지금은 `rt`를 빼기만 하면 임의 글이 된다.
- 고칠 방향(검토자 의견):
  - 옛 판도 판 1 생성기로 `patch === pdRuntimeV1(source)`를 확인한다(생성기를 남겨 둠). 또는 옛 판은 열 때 판 2로 다시 짓고 사람에게 알린다.
  - 어떤 판이든 `__send pd-<이름>`은 정본의 하위 패치 이름만 허락하고 `pd-host`·`pd-canvas`는 막는다.

### N2 재현(`zz-d1-demo02.test.ts`)

| wasm | demo-02 `d2-t1` 상자 | 결과 |
|---|---|---|
| 1차 ac1991ad | `expr min(1 \, max(0 \, (\$f1 - 60) / 37))` | ok 1 |
| 2차 d4848fe3 | `expr min(1` | ok **0** · `expr syntax error: an open parenthesis not matched` · `couldn't create` |

- 예제 7개 중 따옴표 없는 쉼표가 든 Pd 문장은 demo-02의 이 하나뿐이다(스캔).
- AI·사람이 평평한 글로 `expr`을 쓰면 흔히 이 꼴이다.
- Pd의 FUDI(netreceive)도 쉼표를 나누므로 새 뜻이 "Pd와 같음"이기는 하다. 그러나 저장된 작품의 소리가 묻지 않고 바뀐다.
- 선택지(사용자 확인 거리):
  - (a) 평평한 글(`__pdx` 밖)은 예전처럼 쉼표를 상자 원자로 두고 `, f N`만 나눔
  - (b) 열 때 쉼표를 `\,`로 이전하고 알림
  - (c) 그대로 두고 알림
- 지금 시험 묶음은 demo-02를 엔진에 넣어 보지 않아 이것을 잡지 못했다.

## 1차 결함 다시 재현

| ID | 2차 |
|---|---|
| E1 별칭 충돌 → 엔진 정지 | **닫힘.** 판 2는 `__pdx`(Pd 파일 읽기 길)라 별칭이 없고, 진짜 Pd와 같은 `user·dupA·dupB`가 나온다. 옛 판 트랩 글(구현자 fixture `d1-e1-v1-trap.txt`, rt 1)을 음악 엔진에 넣어도 `process()`가 던지지 않는다. 다른 트랙 피크 0.859가 유지되고 그 뒤 편집도 된다(pd-guard — 그 트랙만 멈춤) |
| E2 판 바뀌면 작품을 못 엶 | **닫힘(좁은 뜻).** rt 없는 옛 파일(글이 다름)도 열린다. 지금 판(rt 2)에서 patch만 고친 파일은 "source의 실행 글과 달라요"로 거절된다. 다만 이 '옛 판은 대조 없음'이 N1의 원인이다 |
| E3 loadbang | **닫힘.** `lb: 8` = 진짜 Pd |
| E4 배열 이름 = 받는 이름 | **닫힘.** 둘 다 출력 없음 |
| E5 하위 패치 이름 꼴(`808`·`\$0-inner`) | **닫힘.** 검사 통과, `in808: 5`·`inner: 5` = 진짜 Pd |
| E6 AI 길 | `pdApplyRootFlat`로 정본 연산이 된다. 지우기만 하면 바르고, 지우고 다음 상자를 고치면 거절(N3) — 데이터 손실은 없다 |

## 그 밖의 확인
- `__pdx`:
  - 정본 레코드는 판 2 검사에서 `#N canvas`만, `#X` 머리말은 `obj msg floatatom symbolatom listbox text connect restore coords array f`만, `#A`는 수만 허락한다. 지금 판(rt 2)은 patch = 정본 실행 글이라 이 문법 밖이 들어오지 않는다.
  - `clear`가 끝 전에 오거나 restore 없이 멈추면 열린 캔버스를 버리고 묶기를 되돌린다(코드).
- 처리기 모듈 그래프: D1 검사를 `music-pd.ts`에서 `pd-defs.ts`(`musicPdProblems`)로 옮겼다. 평상시 할당 시험(`pd-io-alloc`)이 통과한다.
- `pdProblems` 허락 칸 = P1-io(ins·outs·fx) ∪ D1(source·defs·use·rt).
- **ui-r5 1e85bdb4와 합치기**:
  - 임시 worktree(`/tmp/d1m3` — 시험 뒤 지움)에서 해 봤다. 충돌은 계획 문서 하나뿐이다. `validate.ts`(D4 events 검사 + D1 `musicPdProblems`)·`music-pd.ts`(P1.5 `PD_APP_SOURCE` + D1)·`format.ts`·`pd-out.ts`는 자동으로 합쳐졌다.
  - 형 검사 통과. D1·D7·D4·P1-io·P1.5·arch·responsibility 24파일 **178 통과**.

## 돌린 것
- 가지에서(새 네이티브) vitest **29파일 262 통과**: pd-d1-engine · tools/pd-* · model pd-*/selective-revert/music*/history* · one-graph · app pd-*/cm-* · arch · responsibility
- e2e **7 통과**: pd-d1-tree · pd-track · pd-integ · pd-visual
- 재현:
  - 1차 대조 5경우(모두 같음)
  - 옛 판 트랩 + 엔진(정지 없음)
  - 저장 판 규칙
  - 짝짓기
  - N1 host · N2 demo-02
- 임시 worktree를 지우며 `git worktree prune`을 불렀다(폴더가 없어진 다른 등록도 함께 치워짐 — 기록). 다른 에이전트는 띄우지 않았다.

## Philosophy fit
`__pdx`로 .pd를 Pd 자신의 뜻 그대로 돌려, 정직한 실행과 원본 보존이 크게 나아졌다. 줄인 것은 둘이며 둘 다 승인되지 않았다.
- N1: 사람이 볼 수 없고 지울 수 없는 상자가 작품 파일로 들어올 수 있다(직접 편집 자유·정직한 표시).
- N2: 예제 작품의 소리가 묻지 않고 바뀐다(원본 보호).
