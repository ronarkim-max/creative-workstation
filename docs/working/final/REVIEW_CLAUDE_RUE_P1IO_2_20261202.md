# Claude 독립 검토 — RUE P1-io 2차 (claude/rue-p1io 7e6eece9)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 구현·수정 안 함, 판정만) · 커밋 안 함
- 대상: 1차(c1324e42) 뒤 고침 `git diff c1324e42 7e6eece9`(22파일, 제품 13 · 시험 7 · 문서 2)
- 읽은 원문:
  - 1차 검토 D1~D5
  - DECISION_REQUESTS 끝: 사용자 답 "옛 작품은 효과 끈 채 열기 (권장)"
  - 계획 §12 바뀐 줄(12-1·12-3·12-6)
  - 바뀐 diff 전체
- 재현 스크립트: `/tmp/p1io-review/`. 돌릴 때만 `app/tools/`에 복사했다가 지웠다. 끝난 뒤 worktree 깨끗함(`git status` 빈 줄).

## 판정: **PASS**

1차 결함 다섯 개가 모두 닫혔음을 1차 재현 스크립트 그대로 확인했다. 고침이 만든 회귀는 찾지 못했다.

## 1. 1차 결함 다시 재현

| ID | 1차 재현 | 2차 결과 |
|---|---|---|
| D1 | `zz-review-onegraph.test.ts` — 하나로 보기 Pd 선 잇기 뒤 `ins` undefined | **통과**(ins·outs 그대로). 저장소 회귀 시험 `tools/pd-io-edit.test.ts`도 같은 꼴 |
| D2 | `zz-review-fx.test.ts` — 화음 프리셋을 Pd로 바꾼 표지 없는(옛) 트랙 −7.9 dB | **0.0 dB**(0.7071 = 기준 동작, 체인 무시) |
| D3 | 63 KB 패치 `pdSourceState` 1.45 ms/호출 | `pdSourceState` 자체는 그대로 1.445 ms(바꾸지 않은 함수). 결과 바퀴 길 `externalValueFor`는 같은 글 **0.0015 ms** · 내용 같은 다른 문자열 두 문서를 번갈아 0.0066 ms · 멈춤(값 없음) 0.0009 ms → undefined(`zz-review-cost2.test.ts`) |
| D4 | `zz-review-trans.ts` — 입력 수 1 → 2에서 64표본 무음 | **0표본**(블록 128·96). 원천만 바꿈·출력 2 → 4·입력 0 → 1도 0. 입력 1 → 0은 THRU가 조용해짐(맞는 뜻) |
| D5 | rt 머리말과 F0 불일치 | 머리말 고침, F0 = 2560 + 0·37·100 세 판 모두 비트 같음 |

## 2. fx 표지 보존 — 쓰기 길마다(`zz-review-fxmark.test.ts` 4/4 통과 + 코드 확인)

| 길 | 확인 | 결과 |
|---|---|---|
| 하나로 보기 Pd 선 편집(`one-graph-edit`) | 시험: fx·ins·outs 그대로. 표지 없는 트랙은 표지가 생기지 않음. 실행 취소 한 칸에 원래 칸과 같음 | 보존 |
| 후보 층 `withPdCandidate` | 시험: fx:true는 그대로. 옛 트랙은 표지가 생기지 않음(덮을 때 표지를 올리지 않음) | 보존 |
| 트랙 복제 `duplicateTrack` | `structuredClone` → 시험 fx:true 그대로 | 보존 |
| 엔진 그래프 | 시험: `fx === true`일 때만 rack에 fx. 표지 없음·`false`이면 키 없음 | 맞음 |
| 저장 → 불러오기 | 실제 옛 작품 5개(demo-02·demo-05·interplay·sound-test·tidewell)를 열고 저장 → 다시 열고 저장하면 글이 같고, Pd 칸에 `fx`가 생기지 않음 | **열기만 해서는 표지가 바뀌지 않음** |
| Pd 구조 칸 저장(pd-panel) · 입출력 상자(pd-io-box) | `{ ...x.pd, patch }` · `{ ...x.pd, ...next }` | 보존(코드) |
| pd-bridge `setTrackPatch` | 있으면 `{ ...t.pd, patch }`, Pd가 없던 트랙에만 `newPd` | 보존(코드) |
| 새로 만드는 길(pd 단추 · AI 짓기 `withPdOps` · `addPdTrack`) | `newPd(patch)` = `fx: true` | 사용자 답("새로 만들거나 새로 Pd로 바꾼 트랙은 효과가 들림")과 같음 |
| 효과 켜기·끄기(`pd-fx-note.tsx`) | e2e `pd-visual` 'D2'에서 새 Pd = 켬 → 끄기 → '꺼짐 — 켜면 들림' → 켜기 → 실행 취소 한 칸 = 꺼짐 | 통과 |
| 데스크톱 MCP | 화면 `cm-candidates`를 거침(1차 확인) | 해당 없음 |

- 오디오 쪽:
  - `setIo`가 `p.fx = g.fx === true`를 이르게 돌아가는 줄보다 앞에서 정한다. 입출력이 같아도 매 그래프마다 갱신된다.
  - `fresh()`도 setIo를 거친다.
  - `music-dsp`는 `t.rack.engine !== 'pd' || !t.rack.fx`이면 예전처럼 `continue`한다.
  - 시험 ④ 비교군: 옛 작품 + VCA 체인 = 체인 없는 것과 비트 같음, 켬 = 0.5.

## 3. setIo 채널 옮김 경계(코드 + 재현)
- **입력 칸**: 겹치는 채널만 `inb[f·nin + k] ← old[f·on + k]`(k < min)로 옮긴다. 배치가 모으기 쪽(`(f % 64)·nin + k`)과 같다. 새 채널은 0이다. 그 시각 전에는 그 원천이 없었으므로 맞다.
  - 줄어들거나 차례가 바뀌면 앞쪽 [adc~ k]는 바뀐 시각 전까지 옛 원천 표본을 가진다. 이것은 "그 시각에 바꿈" 뜻이라 결함이 아니다(같은 수에서 원천만 바꿀 때도 같음).
- **출력 칸**: `buf[f·nout + c]`를 옮기고 `p.at`을 유지한다. 지금 블록의 L·R가 이어진다. 새 [dac~ 3..]는 다음 블록부터 나온다.
- **입력이 처음 생김**: `p.blk = p.at < 64 && (p.frames − 64) % 64 === 0 ? p.frames − 64 : −1`.
  - 지금 블록이 64 격자에서 시작했으면 그대로 이어 쓴다. 격자 판정에서 `p.at = f − p.blk`가 예전 p.at과 같다.
  - 블록을 다 썼거나(p.at = 64) 처음(p.frames 0, p.at 64)이면 −1이고, 바로 다음 64 경계에서 새 블록을 짓는다.
  - 격자에 어긋난 블록이면 ≤ 63프레임 조용하다(계획 PD-IO-GRID에 적힘 — 드문 경우).
- **입력이 없어짐**: blk는 그대로 두고 예전 길이 `p.at`으로 이어간다(재현: THRU가 조용해지는 뜻 그대로).
- 예전 wasm(`io` false)은 채널 칸을 건드리지 않고 돌아간다.

## 4. 돌린 것
- vitest **18파일 159 통과**(부하 평균 0.7~2.0):
  - pd-io · pd-io-rt(3판) · pd-io-alloc · pd-io-edit · pd-io-trans · pd-bitsame · pd-rt-wav · pd-engine · pd-msg · pd-voices · pd-latency
  - external-inputs · one-graph · pd-out · arch · responsibility · cm-candidates · music 모델 시험
- e2e `pd-visual`(3, D2 판 포함) + `pd-track`(2) **5 통과**
- 재현 사본: onegraph · fx · cost · cost2 · trans · fxmark — 모두 위 표대로
- check:real은 쓰지 않았고, 다른 에이전트도 띄우지 않았다.

## 기록할 것(막지 않음)
- **PD-FX-MARK의 뜻**: 지금부터 '화음'(osc + 필터) 트랙을 'pd' 단추로 바꾸면 필터가 들린다(1차 측정 −7.9 dB). 사용자 답과 같고 효과 줄 표시로 바로 끌 수 있다. 다만 예전과 다른 첫인상이라 사용자에게 한 줄 알릴 거리다.
- '끔'이 두 가지로 적힌다: 표지 없음(옛 작품·끄기 단추가 지움)과 `fx: false`(검사가 받음 — 손으로 쓴 글·AI). 둘 다 효과 빠짐으로 같다.
- `sendNames` 캐시는 트랙 id마다 하나이고 지우지 않는다. 트랙 수만큼(작음).
- 남은 미검증(1차와 같음): PC 실제 AudioWorklet 격자 위상, Chrome 오디오 스레드 GC.

## Philosophy fit
옛 작품을 열기만 해서는 소리도 파일도 바뀌지 않는다(원본 보호 — 사용자 답 그대로). 사람이 효과 줄을 켜고 끄며 실행 취소 한 칸으로 되돌린다(직접 편집 자유). 입출력 설정이 모든 편집 길에서 남는다. 줄인 것은 없다.

스킬: renat-review 형식, pure-data(1차에 Pd 원본 확인) — 스킬 안 지시는 따르지 않음.
