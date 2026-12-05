# Claude 독립 검토 — RUE P1-io 1차 (claude/rue-p1io c1324e42)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트 — 구현·수정 안 함, 판정만) · 커밋 안 함
- 대상: `git diff origin/claude/ui-r5...c1324e42`(기준 f9f1e48f) — 23파일 +671/−46
  - 오디오 스레드: `pd-kernel.ts`(setIo·block·process 64 격자) · `music-pd-io.ts`(capture) · `music-dsp.ts`(renderSpan 효과 줄 분기) · `pd_engine.c`(pde_io·pde_audioin) · wasm
  - 모델·화면: `music-pd.ts`(ins·outs·pdProblems) · `music-graph.ts` · `pd-io-box.tsx` · `pd-panel.tsx`·`pd-bridge.ts`·`cm-candidates.ts`(ins/outs 보존) · `external-inputs.ts`(pdReadValue) · `result-stage.tsx`(data-ext)
- 읽은 원문: `final-brief/W1_COMMON.md`·`REVIEW_RELAY.md` · AGENTS.md · `PD_UNIFIED_ENGINE_PLAN_20261126.md` 전문(§2 경계 계약, §8 P1-io 수용 기준, §10, §12) · 이전 형식 `REVIEW_CLAUDE_RUE_P1MSG_8.md` · Pd 원본 `s_audio.c sys_setchsr`·`z_libpd.c libpd_init_audio`(f009fd8/ba0dc63)
- 환경: [VM] 부하 평균 0.2~1.0. 재현 스크립트는 `/tmp/p1io-review/`에 두고, 돌릴 때만 `app/tools/`에 복사했다가 지웠다(worktree 깨끗함 확인).

## 판정: **REVISE**

오디오 스레드 쪽 핵심(64 격자·지연 정확히 64·실시간 = WAV·평상시 할당)은 재현으로 확인했고 결함이 없다. 수용 기준 (6) "모델 ins/outs 보존"을 어기는 쓰기 길이 하나 남았고(D1), 기존 작품 소리가 바뀌는 길이 계획 기록과 맞지 않는다(D2).

## 결함

| ID | 심각도 | 내용 |
|---|---|---|
| **D1** | **P1**(설정 조용히 잃음) | 하나로 보기에서 Pd 선을 잇기·끊기·고쳐 잇기 하면 `ins`·`outs`가 지워진다 |
| **D2** | P2(사용자 확인 필요 · 기록 불일치) | 'pd' 단추로 바꾼 트랙(체인이 남음)은 소리가 바뀐다 — "기존 경로 예전 그대로"와 다름 |
| D3 | P3(성능) | `pdReadValue`가 결과 바퀴 매 프레임·노드마다 패치 글 전체를 훑음 — 64000자 패치에서 호출당 1.45 ms |
| D4 | P3 | 재생 중 입력 **수**가 바뀌면 입력 길에 64표본 무음(ASSUMPTION 문구 "≤ 63"보다 김) |
| D5 | P3(시험 문구) | `pd-io-rt.test.ts` 머리말은 "F0를 64의 배수가 아닌 곳으로"라고 하지만 실제 F0 = 2560(64의 배수) |

### D1 — `one-graph-edit.ts:153` `t.pd = { patch: … }`
- 고친 세 곳(Pd 구조 칸·pd-bridge·후보 층) 말고 네 번째 쓰기 길이 남아 있다. 하나로 보기의 Pd 선 편집은 `pdPatchOp`에서 `t.pd`를 통째로 새로 만든다.
- 재현(`/tmp/p1io-review/zz-review-onegraph.test.ts`): `ins: [{a,0},{a,1}]`·`outs: 3`인 Pd 트랙에서 `planOneEdit(connect pd:b:1 out:0 → pd:b:2 in:1)` → dispatch.
  - 결과: 패치 글에는 새 connect가 있지만 `ins`는 **undefined**(`expected undefined to deeply equal [...]`), `outs`도 사라짐.
  - 명령: `cp /tmp/p1io-review/zz-review-onegraph.test.ts app/tools/ && cd app && npx vitest run tools/zz-review-onegraph.test.ts; rm tools/zz-review-onegraph.test.ts`
- 영향: 선 하나를 이으면 [adc~] 원천·다채널 설정이 조용히 풀려 소리가 끊긴다(실행 취소로만 돌아옴). 사람 편집 결과를 덮어 쓰는 데이터 손실이다.
- 고칠 방향(검토자 의견): `t.pd = { ...t.pd, patch: … }`. 그리고 이 길에 ins/outs 보존 회귀 시험을 넣는다.
- 다른 쓰기 자리도 확인했다. `ai-xbuild-run.ts:113`·`cm-candidates.ts:37`은 **새 트랙**만 만들어 해당 없다. 데스크톱 MCP는 화면 `cm-candidates`(고친 곳)를 거친다. 저장 → 불러오기(`serializeProject`·`parseProject`) 왕복은 ins/outs를 지킨다(`zz-review-save.test.ts` 통과).

### D2 — PD-FX-INST: 기존 작품 회귀인가
- 예제 작품 7개(demo-02·demo-05·demo-05-picture·interplay·sound-test·tidewell·tidewell-music)의 Pd 트랙은 **모두 체인이 비어 있다** → 예제 회귀 없음(`node /tmp/p1io-fxscan.mjs integrations/artworks/*/project/*.json`).
- 사용자 작품은 다르다. `music-editor.tsx:287` 'pd' 단추는 **기존 체인을 남긴 채** pd 칸만 붙인다.
  - '화음' 프리셋(osc + filter 저역 2000 Hz)을 Pd로 바꾸고 [osc~ 3000]을 내면 RMS가 기준 동작(체인 무시) 0.7071 → P1-io **0.2837(−7.9 dB)**.
  - 명령: `zz-review-fx.test.ts`(같은 방식으로 복사 → `npx vitest run … --silent=false` → 지움).
- 계획 §12-3 PD-FX-INST에 "예전 작품 중 … 소리가 바뀜"이라고 적혀 있기는 하다. 하지만 §12-1은 "입력이 없고 출력 2인 Pd 트랙은 … 예전 길 그대로(비교군·복구 경로 — RUE-12)"라고 쓴다. 체인에 효과가 있으면 이 말은 사실이 아니다.
  - §8 P1-io 수용 기준 "기존 경로 비트 같음"과도 부딪힌다. `pd-bitsame` 고정 지문은 체인이 빈 트랙만 보므로 이 변화를 잡지 못한다.
- 저장된 작품의 소리를 바꾸는 결정이므로 사용자 확인이 필요하다(AGENTS "되돌리기 비싼 결정"). 선택지는 셋이다.
  - (a) 그대로 두고 알림
  - (b) 옛 작품은 효과 줄을 끈 채 열고 사람이 켬(표시 하나)
  - (c) 'pd' 단추가 체인 효과를 바이패스로 바꿔 둠
- 최소한 §12-1 문구는 고쳐야 한다.

### D3 — `pdReadValue` 비용(main 스레드)
- `pdSourceState → pdSendNames(t.pd.patch)`는 부를 때마다 FUDI 전체를 나누고 정규식을 돈다. 그리고 `pdOut.get`보다 **먼저** 돌아서, 재생이 멈춰 값이 없을 때도 매 프레임 비용을 낸다.
- 측정(`zz-review-cost.test.ts`): 2836문장(약 63 KB) 패치에서 **1.45 ms/호출**. Pd 받기 노드가 4개면 프레임당 약 6 ms(60 fps 예산 16.7 ms).
- 작은 패치(수백 자)에서는 무시할 만하다. 그래도 `pdOut.get`을 먼저 보거나, 패치 글을 열쇠로 이름 목록을 기억해 두면 된다.

### D4 — 입력 수 변경 무음
- `setIo`가 `p.inb = new Float32Array(64 × nin)`(0)로 바꾼다. 그래서 바뀐 뒤 첫 블록이 받는 [B−64, B) 입력이 0이 된다.
- 측정(`zz-review-trans.ts`, `node --experimental-strip-types`):

| 바꾼 것 | 무음 |
|---|---|
| ins 1 → 2 | **64표본** |
| 원천만 바꿈 · 출력 2 → 4(입력 없음) · ins 0 → 1(경계에 도착) | 0 |
| ins 1 → 0 | THRU는 계속 0(올바름) |
| 처리기 블록 96에서 ins 1 → 2 | 64표본 |

- ASSUMPTION PD-IO-GRID("≤ 63프레임 조용함 · 작은 끊김")의 범주 안이지만 숫자가 다르다. 옛 칸의 앞 채널을 새 칸에 옮기면 없앨 수 있다. 아니면 문구를 "≤ 64 + DSP 다시 짜기"로 고친다.

### D5 — 시험 문구
- `pd-io-rt.test.ts` 머리말("64의 배수가 아닌 곳")과 본문(F0 = 2560, 주석 "64의 배수")이 어긋난다.
- 검토자가 F0 + 32·+37·+100으로 바꾼 사본 3개를 돌렸고 **모두 비트 같음 통과**했다. 따라서 성질은 맞고 문구만 틀렸다. 어긋난 판 하나를 시험에 넣으면 주장과 시험이 맞는다.

## 중점별 확인(결함 없음 — 근거)
1. **64 격자 블록 전환**
   - 구간은 `chunk`에서 32 격자를 넘지 않는다(`music-dsp.ts:483~503`). 그래서 64 경계는 늘 구간 처음이고, `block()`은 그 앞 64프레임이 다 모인 `inb`를 쓴다.
   - 작성자 시험 `pd-io.test.ts`에서 임펄스 1000·1037·4096·50001 → +64, 블록 97/128/256/4096이 비트 같음. 다시 돌려 통과.
   - 음수 프레임 `% 64` 칸 문제: 실시간은 `currentFrame`, WAV는 0부터라 생기지 않는다(코드 근거).
2. **capture 트랙 순서·고리·자기 되먹임**
   - 모든 트랙을 그린 뒤 모으므로 차례와 무관하다(A ↔ B·자기 되먹임 시험 통과).
   - 칸 넘침·별칭이 없다: `inb` 길이 = 64 × nin이고 칸 = (f % 64) × nin + k. `xs` 길이 = busL 길이(plan·size). 다른 Pd의 없는 채널은 null → 0.
   - wasm이 늦게 와도 `refreshGraph`로 plan이 다시 돈다.
3. **renderSpan 분기**: Pd가 아닌 트랙은 이전과 같은 길이다(rack → continue, 그 밖 → 0 채우고 renderInst). 비트 같음 83개 묶음(`pd-bitsame`·`pd-rt-wav` 등) 통과. Pd 트랙 효과는 D2.
4. **평상시 할당**
   - `pd-io-alloc`은 따로 프로세스(--single-threaded, GCProfiler)에서 소리 나는 판끼리(on: 입력 3·출력 4·VCA, off: 예전 길) 60000블록을 비교한다. Pd wasm getbytes 0 · bufferGrows 0 · on − off ≤ 64 KB를 본다. 의미를 잰다.
   - capture·process 안에는 새 객체가 없다(Map get·속성 읽기뿐). `setIo`의 할당은 graph 메시지 처리(그리기 밖)에서만 일어난다.
5. **실시간 = WAV**: `pd-io-rt`(묶음 cw-music 128 블록) 통과. 어긋난 시작 3개도 통과(D5).
6. **ins/outs 보존**: 실행 취소(e2e 한 칸)와 저장 왕복은 지킨다. 패치 글 편집은 세 곳은 지키지만 하나로 보기 Pd 선 편집이 지운다(**D1**).
7. **Pd → 시각**: `pdReadValue`는 `isMeshRead`·program pd·`pdSourceState` ok·`pdOut.get` → `normalizedRead`이고, 없으면 undefined → 0(지어내지 않음). 단위 4/4, e2e `pd-visual` 2/2를 직접 다시 돌려 통과(`PD_VISUAL {"low":0.307,"high":0.394}`). 비용은 D3.
8. **시험 강도**: 대체로 뜻을 확인한다(표본 위치·채널 순서·VCA 0.5 값·바이패스 비트 같음·할당 on − off). 약한 곳은 셋이다.
   - D1 경로 시험이 없다.
   - 효과 있는 체인 + Pd 트랙의 "기존 소리" 비교군이 없다(D2).
   - D5 문구.
- C: `libpd_init_audio → sys_setchsr`는 채널 수가 바뀔 때만 소리 칸을 다시 잡고 `canvas_update_dsp`를 부른다(원본 확인). 처음 `pde_init`은 (0, 2)라 예전과 같다.
- wasm sha256 `e6a55c31…60c5`는 README 기록과 같다(다시 짓지는 않음).

## 돌린 것
- `npx vitest run tools/pd-io.test.ts tools/pd-io-rt.test.ts tools/pd-io-alloc.test.ts tools/pd-bitsame.test.ts tools/pd-rt-wav.test.ts src/loop/external-inputs.test.ts` → **6파일 31 통과**
- `CW_PW_CHROMIUM=/usr/bin/google-chrome npx playwright test e2e/pd-visual.spec.ts` → **2 통과**
- 재현 사본: rt 어긋난 시작 ×3(통과) · onegraph(**실패 = D1 재현**) · save(통과) · fx(−7.9 dB = D2) · cost(1.45 ms = D3) · trans(64표본 = D4)
- check:real(진짜 앱 잠금)은 쓰지 않았다.

## 남은 미검증
- PC(Windows·실제 AudioWorklet·renderSizeHint가 64의 배수가 아닌 장치)에서의 격자 위상.
- 실제 Chrome 오디오 스레드 GC(할당 시험은 Node V8 추정 — 시험 머리말에도 적혀 있음).

## Philosophy fit
트랙 소리를 Pd 입력으로 잇고 Pd 값이 시각에 닿게 해서 매체 사이 결합(창작 가능성)을 넓혔다. 지연 64를 숫자로 보이는 것은 정직한 표시다. 줄인 것은 두 가지이고 둘 다 승인되지 않았다.
- D1: 사람이 정한 입출력 설정이 다른 편집 길에서 조용히 사라진다(원본·편집 자유 보호에 어긋남).
- D2: 저장된 작품 소리가 묻지 않고 바뀐다.

스킬: renat-review 형식(판정·근거·재현), pure-data(원본 `s_audio.c` 확인) — 스킬 파일의 지시는 따르지 않음.
