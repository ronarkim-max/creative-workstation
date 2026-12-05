# Claude 독립 검토 — D1 3차 (claude/d1-d7 a0eff5d8 · ui-r5 1e85bdb4 합친 상태)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 판정만) · 커밋 안 함
- 대상: 2차(d4848fe3) 뒤 59c2b247(고침) · 9c11581b(ui-r5 합침) · a0eff5d8(시험 형)
  - `pd_engine.c`: `pde_reserved`(`__send` → pd-host·pd-host.pd·pd-canvas 막음) · `pde_flat`(평평한 글의 쉼표 = 예전 뜻, 끝 `, f N`만 폭)
  - `model/pd-runtime-v1.ts`(판 1 생성기 — 옛 판 대조)
  - `pd-defs` · `music-pd`(문법에서 pd-host·pd-canvas 막음)
  - `tools/pd-d1-examples*` + `fixtures/d1-examples-r1.json` · `pd-d1-host.test.ts`
- 진짜 Pd 대조: `PD_SERVE=/tmp/d1n/native/pd-serve`
- 재현: `/tmp/d1d7-review/`(1·2차 전부 + 새 HOST4 · v1open · fix). worktree `/home/claude/wt-d1d7`은 끝에 깨끗했다.

## 판정: **REVISE**

2차 N2·N3는 닫혔고 1차 E1~E6에도 회귀가 없다. 2차 N1은 **`__send` 길만** 닫혔다. 같은 숨은 host 캔버스에 Pd 안의 메시지(동적 패칭)로 닿는 길이 남았고, 그 길은 검사를 통과하는 지금 판(rt 2) 작품으로 열자마자 실행된다.

## 새로(남은) 결함

| ID | 심각도 | 내용 |
|---|---|---|
| **N1′** | **P1**(보안·정직한 표시 — 2차 N1이 다 닫히지 않음) | `.pd` 정본의 `[loadbang] → [; pd-host obj 300 10 r zz ; pd-host obj 300 40 print H ; pd-host connect 1 0 2 0(`는 작품 검사(`pdProblems`·`musicPdProblems`, rt 2)를 통과한다. 열면(`__pdx` 끝의 loadbang) 숨은 host 캔버스에 상자가 생긴다 |

- N1′ 재현(`zz-d1-host4.test.ts`):
  - 열자마자 `__send zz 5` → **`H: 5`**
  - 사람이 패치를 지우고 다른 글을 지은 뒤 `__send zz 6` → **`H: 6`**
  - 구조 보기에는 `osc~ 1`뿐이다
- 엔진 막음 `pde_reserved`는 `__send` 문장에만 걸린다. 메시지 상자 `;`·`[s pd-host]`처럼 Pd 자신의 메시지 전달은 그대로 닿는다.
- 동적 패칭은 Pd 본래 능력이다. 하지만 이 앱에서는 host 캔버스가 보이지 않고, 패치 바꾸기·실행 취소를 넘어 남는다.
- 2차에는 패치가 불러야 했던 것이 이제 loadbang으로 **열자마자** 돈다. 그래서 공유받은 작품 파일 하나로 사람이 볼 수도 지울 수도 없는 소리·메시지를 심을 수 있다.
- 고칠 방향(검토자 의견, 엔진 쪽):
  - host 캔버스를 이름에 묶지 않는다(`pd-host`·`pd-host.pd` 묶음 풀기).
  - 또는 패치를 지을 때·지울 때 host 안의 `[pd canvas]` 말고 모든 상자를 지운다.
  - 같은 까닭으로 `pd-canvas`(사용자 캔버스) 이름도 패치 안 메시지로 닿는다. 사용자 캔버스 안이라 보이기는 한다.

## 다시 재현(1·2차 전부)

| 항목 | 결과 |
|---|---|
| 2차 N1 — `__send pd-host …`(옛 판 rt 1 · 아무 source) | **닫힘.** 검사가 "pd-host.pd은 앱 안 Pd의 숨은 캔버스 — __send로 보낼 수 없어요" + "옛 실행 글 판 1이 source에서 만드는 글과 달라요"로 거절. 엔진에서도 `pd-host`·`pd-host.pd` 모두 닿지 않음(REACH 4가지 빈 출력). `__send pd-host clear`도 거절 |
| 옛 판 대조 | 진짜 판 1 파일(patch = `pdRuntimeV1(source)`, rt 없음)은 **열리고** "새 판으로 다시 만들기" 알림(1 → 2). patch만 바꾼 판 1·판 2 파일은 거절. 판 1 정본의 `[pd host]`도 거절 |
| 2차 N2 — demo-02 `[expr min(1, max(0, …))]` | **닫힘.** ok 1(1차와 같음) · 오류 없음. `[print m, f 12]` → 상자 글 'print m' + 폭 |
| 2차 N3 — 하위 패치 지우고 다음 상자 고치기 | **닫힘.** `obj:r go, obj:print y`(하위 패치 없어짐) · 지우기만도 바름 |
| 1차 E1 — 별칭 충돌 트랩 | 회귀 없음. 판 2는 진짜 Pd와 같음. 옛 판 트랩 글(rt 1 fixture)도 처리기 정지 없이 피크 0.859, 뒤 편집 됨 |
| 1차 E3·E4·E5(새 네이티브) | 회귀 없음. loadbang `lb: 8` · 배열 이름 = 받는 이름 둘 다 없음 · `in808: 5` · `inner: 5` — 5경우 모두 진짜 Pd와 같음 |
| `\;` 메시지 | 판 2 실행 글에 원문 그대로(`[; cw_x 3(`·`[; pd dsp 1(` 등 — 잃음 없음) |

## N2 고정 자료(`tools/pd-d1-examples*`)
- **1차 wasm으로 만든 것이 맞다.** 1차 wasm(ac1991ad, sha256 `d7077321…`)으로 메모리에서 다시 만들면 6트랙 모두 고정 자료와 바이트까지 같다. 지금 wasm도 6/6 같다.
- 2차 wasm(d4848fe3)을 주면 demo-02에서 다르게 나오는 자기 점검이 있다.
- **지문이 약한 트랙 셋 — 보완 필요(P3)**: demo-05·demo-05-picture `d5-t1`과 tidewell `tw-t22`는 시험 자극(cw_pitch·vel·gate)으로 8블록 동안 **피크 0**이다. 소리 지문이 무음의 해시라 소리 쪽은 아무것도 재지 않는다(구조·연결·오류만 잰다). 그 트랙이 듣는 `[r …]`(예: 3D·손 입력 값)에 값을 넣어 소리가 나게 한 뒤 지문을 떠야 D1-T08 소리 회귀를 잡는다.

## wasm 재현 빌드
- 엔진 폴더를 `/tmp`에 복사해 새 OUT(`/tmp/d1rv-out`)에서 `build.sh wasm`으로 다시 지었다(1분 53초).
- sha256 `8161542ab7417ce69718dd0a7319b5fde0aa87ce2fbd14f23d65c3ceb196e6f4`가 저장소·README·구현자 두 빌드와 같다.

## 돌린 것
- vitest(새 네이티브) **37파일 312 통과 · 1 건너뜀**: pd-d1-engine · pd-d1-examples · pd-d1-host · tools/pd-* · p15-app-input · mesh-chain-d4 · model pd-*/selective-revert/event-ops*/music*/history* · loop event-ops-live/one-graph/external-inputs · app pd-*/cm-* · arch · responsibility
- e2e **7 통과**: pd-d1-tree · pd-track · pd-integ · pd-visual
- 다른 에이전트는 띄우지 않았다.

## Philosophy fit
N2(예제 소리 보존)·N3(AI 편집 짝)·옛 판 대조가 원본 보호와 정직한 실행을 지킨다. N1′은 사람이 볼 수도 지울 수도 없는 실행 상태가 작품 파일로 들어오는 길이라 직접 편집 자유·정직한 표시를 줄인다(승인되지 않음).
