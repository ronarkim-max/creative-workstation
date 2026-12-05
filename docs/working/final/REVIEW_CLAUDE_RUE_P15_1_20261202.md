# Claude 독립 검토 — RUE P1.5 1차 (claude/rue-p15 304d91db)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 구현·수정 안 함, 판정만) · 커밋 안 함
- 대상: `git diff 53029c39...304d91db`(2커밋, 16파일 +273/−26)
  - 제품: shared-audio · audio-engine · music-transport · music-shared · App(한 줄) · cw-music · music-dsp · music-pd-io · music-graph · music-pd · pd-io-box
  - 시험: shared-audio.test · p15-app-input · p15-audio e2e · music-rt-safety
- 기준:
  - 계획 §8 P1.5: 기존 소리 비교군 비트 같음 또는 허용 오차 명시 · 두 시계 짝 관측 제거 · 회귀 0
  - 계획 §13
  - 명세 `spec/D1-D9_APPROVED_20261202.html` 00 구현 계약: 기존 실행 경로 비교·복구, 승인 없는 COOP/COEP·로드 방식 변경 금지, 실제/추정·VM/PC 구분
- 읽은 원문: 계획 §8 P1.5 줄 · §13 전문 · 명세 00 · 바뀐 diff 전체 · FmVoice `start`·`stop`·`lostContext` · MusicTransport `ensure`·`lost`·`restartDevice`·`dispose` · result-stage 계기
- 재현은 `/tmp`의 스크립트로 했다. 돌릴 때만 `app/tools/`·`app/e2e/`에 복사했다가 지웠고, worktree는 끝에 깨끗했다. 기준 커밋 비교는 `/tmp/d1merge`(공유 clone, 53029c39 checkout)에서만 했다.

## 판정: **PASS**(막지 않는 지적 셋)

§8 P1.5 수용 기준 세 가지를 재현으로 확인했다.
- **비트 같음**: 기준 커밋 처리기와 PCM 지문이 같다.
- **한 시계**: 두 엔진이 같은 장치이고, 장치마다 듣기는 엔진당 하나다.
- **회귀 0**: 단위 358, e2e 14가 통과했다.

명세 00 계약도 지킨다(COOP/COEP·로드 방식 변경 없음, 옛 길 = 시험·WAV의 별도 컨텍스트 유지).

## 지적(막지 않음)

| ID | 심각도 | 내용 |
|---|---|---|
| N1 | P3(경쟁 · 실제 Chromium 재현) | FmVoice `stop()`이 150 ms 기다리는 사이 공용 장치가 닫히면(장치 잃음 · 음악 `restartDevice` · `appAudio.close()`) `lostContext`가 `this.ctx = null`로 만든다. 그 뒤 `'suspend' in this.ctx`가 **`TypeError: Cannot use 'in' operator to search for 'suspend' in null`**(처리되지 않은 거부)를 낸다. 같은 줄은 전에도 있었지만, 공용이 되며 음악 쪽이 장치를 닫는 길이 생겨 닿는다. 결과로 그 뒤 `tapListener.device(...)` 갱신이 빠진다. 고칠 방향: 기다린 뒤 `const c = this.ctx; if (!c) return` |
| N2 | P3(기록이 동작과 다름) | §13-3은 "한쪽이 장치를 다시 켜면 다른 쪽도 다시 켜진다"라고 쓴다. 실제로는 음악 `restartDevice` 뒤 음악은 다시 재생되지만, 그래프 소리는 `lostContext`로 **꺼진 채** 남는다(사람이 '소리 켜기'를 다시 눌러야 함 — e2e 재현). `restartDevice`는 화면에서 부르지 않고 시험 손잡이뿐이라 영향은 작다. 문구를 "다른 쪽은 꺼진다(다시 켜야 함)"로 고치거나 다시 켬을 넣는다 |
| N3 | P2(정직한 표시 · 구현자가 §13-5에 밝힘) | `@app`을 쓰는 Pd 트랙은 WAV 내보내기에서 조용해진다. 그런데 알림은 입출력 상자 선택지 글("실시간만 — WAV는 조용")뿐이고, **내보내는 순간**에는 아무 표시가 없다(`music-export`에 `@app` 검사 없음 — grep). 실시간 녹음(rec)은 처리기 출력이라 `@app`을 거친 Pd 소리가 들어간다. 그래서 같은 작품의 녹음과 WAV가 조용히 달라진다. 내보내기 단계 한 줄 알림을 권한다(D3-T06과 같은 꼴) |

## 중점별 확인

### (1) shared-audio 수명 · 경쟁 — 실제 Chromium(`zz-p15-life.spec.ts`)
- 음악 재생 → 그래프 소리 켜기·끄기 3회:
  - 세대 1 · 같은 장치 · 장치 running
  - 장치 0의 statechange 듣기 **2개**(엔진마다 하나 — 늘지 않음)
- `restartDevice`(그래프 소리 켬 + 음악 재생 중):
  - 세대 2 · 음악 다시 재생 · 같은 장치
  - 그래프 소리는 꺼짐(N2)
  - 다시 켜면 세대 2 장치에 듣기 2개 · 같은 장치
- 죽은 노드를 잡는 경우:
  - 음악 `ensure`는 `ctx.state !== 'closed'`를 보고, 아니면 `shared.context()`로 새 세대를 받는다.
  - FmVoice는 'closed'를 듣고 `lostContext` → 다음 `start`가 새 세대를 받는다.
  - 버스는 컨텍스트마다 새로 만든다(`bus.context !== c`).
  - 옛 세대 노드를 붙잡는 길은 찾지 못했다.
- `dispose()`는 공용 장치를 닫지 않고 node·ctx만 비운다. 그 뒤 같은 살아 있는 장치에서 다시 `ensure`하면 듣기가 하나 더 붙고, 옛 처리기는 버스 입력에 이어진 채 남는다.
  - 다만 `dispose`를 쓰는 곳이 앱에 없다(시험 전용 — grep). 실제 경로는 아니다. 시험 정리용으로 쓴다면 `this.shared.bus(ctx).disconnect(node)`도 하면 좋다.
- 쉬게 하기:
  - 음악은 한 번 켜면 `hold('music')`를 놓지 않아(P15-HOLD), 그래프 소리를 꺼도 장치가 쉬지 않는다. e2e ②와 구현자의 "막음을 빼면 실패" 재현이 이것을 본다.
  - 음악 `ensure` 중 `hold`를 걸기 전에 FmVoice가 쉬게 해도, `ensure` 끝의 `resume`이 되살린다.
- 150 ms 안에 다시 켜는 경우: 옛 `stop`이 나중에 `hold('graph', false)`를 불러 켜진 그래프 소리의 막음이 빠진다. 다만 쉬게 하는 쪽이 FmVoice뿐이라 지금은 영향이 없다(기록만).

### (2) addEventListener — 누수·중복 없음
- FmVoice는 새 컨텍스트일 때만(`fresh`) 붙인다.
- 음악은 `ensure`에서 새 노드를 만들 때 붙이고, `this.ctx !== ctx`면 무시한다.
- 위 e2e에서 장치마다 정확히 2개였다.

### (3) process(inputs) → appIn → Pd `@app`
- 입력 배열은 참조만 두고(복사·할당 없음) 블록마다 다시 정한다.
  - 이어지지 않으면 `inputs[0] = []` → null → 0이다.
  - 모노 입력이면 R = L이다.
  - 첨자는 출력과 같은 자리(o + i)이고 길이 검사가 있다.
- WAV 길(MusicPlayer)은 `appIn`을 부르지 않아 0이다.
- 지연: 구현자 ①(임펄스 5000 → 5064 · 9001 → 9065)을 다시 돌려 통과했다. 같은 렌더 묶음이고 순환이 없어 처리기 입력까지 0, Pd 블록 64다.
- 할당(`pd-io-alloc` 사본 + `@app` 입력 둘 + 블록마다 `appIn`, `--single-threaded` 2회): on − off = **11,736 B / 60000블록**. P1-io 기준(약 10 KB)과 같은 수준이라 `@app`이 더한 것은 사실상 0이다. Pd wasm 할당 0 · bufferGrows 0이고, 두 번 잰 값이 같다.

### (4) "@app 안 쓰는 작품 PCM 비트 같음"이 뜻을 재는가 · 허용 오차
- 구현자 ②는 **같은 새 처리기**를 입력 있음·빔·없음으로 비교한다. 입력을 무시하는지는 재지만, '기존 소리 비교군'(P1.5 전 처리기)과의 비교는 아니다.
- 그래서 검토자가 직접 비교했다(`p15-review-pcm.test.ts`). 같은 작품(소우·킥·Pd 사인·Pd 입력 2채널, 2마디)을 **기준 커밋 53029c39 처리기**와 **304d91db 처리기**(입력 없음 / 사인·코사인 입력)로 돌렸다.
  - PCM 지문은 셋 다 `e37b90c8e0bb6469`(피크 0.1002)로 **비트가 같다**.
- 마지막 destination 합:
  - 두 컨텍스트를 OS가 섞던 것이 한 컨텍스트 안 float 합으로 바뀌었다.
  - 옛 섞기는 관측할 수 없어 비트 비교가 성립하지 않는다.
  - 허용 오차를 숫자로 정하지 못함을 §13-3에 밝히고 [PC] 청취로 넘겼다.
  - 엔진마다의 사슬(리미터·음량)이 그대로임을 위 비교가 받친다. 정직하게 다뤘다.

### (5) 녹음·WAV에서 @app 조용함 — N3

### (6) 마이크 분석·version-tree가 따로
- "두 시계 짝 관측 제거"는 FmVoice·음악 사이에만 해당하고, §13-1이 범위 밖으로 밝혔다.
- 마이크 값(분석 컨텍스트 시계)과 A/B 듣기는 여전히 다른 장치 시계다. 이들과 음악·그래프 소리를 표본 단위로 맞추는 일은 아직 짝 관측이 필요하다(전과 같음 · 새 문제 아님).
- `@app` 원천은 FmVoice 섞기(FM·식 소리)뿐이다. 마이크·A/B 소리는 들어가지 않는다. 선택지 이름 "앱 그래프 소리"와 맞다.

### (7) music-rt-safety 찾기 수정
- 바뀐 것은 찾을 함수 이름(`process(_inputs` → `process(inputs`)뿐이고, 검사(L.length 사용 · 128 가정 없음 · prepare(rq))는 그대로다. 약해지지 않았다.
- 덧붙인 `proc.length > 100`은 약한 확인이다. 이름을 못 찾으면 `indexOf('{', -1)`이 파일 첫 중괄호를 잡는다. `indexOf(...) >= 0` 확인이 더 정확하다.
- 원래부터 있던 빈 곳: 할당 소스 감시(DSP_HOT)는 cw-music `process` 본문과 `music-pd-io.ts`(capture·app)를 훑지 않는다(P1-io부터). 이번 새 줄은 할당이 없고 런타임 할당 측정이 받친다.

## 돌린 것
- vitest **45파일 358 통과**(부하 평균 1.5~2.8):
  - shared-audio · p15-app-input · music-rt-safety
  - pd-io·rt·alloc·trans · pd-bitsame · pd-rt-wav
  - app audio*/music* · loop music-*/sched* · music-worklet* · arch · responsibility
- e2e **14 통과**: p15-audio · audio-real · music · music-record · pd-visual · mic
- 재현:
  - 기준 커밋 대 가지 PCM 지문(같음)
  - `@app` 할당(11.7 KB / 60000블록 · 2회 같음)
  - 실제 Chromium 수명(듣기 2개 · 세대 넘김 · N1 TypeError · N2)
- check:real은 쓰지 않았고, 다른 에이전트도 띄우지 않았다.

## 남은 미검증
- [PC] 실제 장치(Windows·블루투스·장치 바꾸기)
- 한 컨텍스트 합의 청취(허용 오차)
- Chrome 오디오 스레드 GC

## Philosophy fit
앱 그래프 소리가 Pd 입력이 되어 매체 사이 결합이 넓어진다. 두 엔진이 한 시계가 되어 짝 관측 없이 맞는다. 옛 소리는 비트 그대로이고 바뀐 마지막 합은 정직하게 밝혔다. 줄인 것은 없다. N3(내보내기 순간 알림 없음)은 정직한 표시를 더 채울 거리다.

스킬: renat-review 형식(판정·근거·재현), webapp-testing 꼴(실제 Chromium 재현) — 스킬 안 지시는 따르지 않음.
