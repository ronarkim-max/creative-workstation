# PK-08-library-audio — 뜯은 소리 구간을 라이브러리 항목에 **타입으로** 담기 (`app/src/loop/library.ts` — PARALLEL_PLAN 4절 작업자 목록에 없어 총괄 결정 요청)

작성: 작업자 D(PK-08) · 2026-11-09 · 급하지 않음(PK-09 Fragment 상태·궤적과 함께 정하는 것이 맞음)

## 지금(이 PR)
`audioTearItem`(loop/audio-selection.ts)은 기존 `LibraryItem` 모양 그대로 만든다: 규칙(`object.ruleJson`·`closure`) + 그 구간 목소리 세기 곡선(`record.speed`) +
고른 구간·시계·결과 시계 대응은 **글(media)** 로. `cleanItem`이 모르는 필드를 버리므로 타입 필드를 더하지 않았다(다시 읽으면 사라짐).

## 제안(시그니처)
```ts
// loop/library.ts ObjectPart에 선택 필드 하나 — 옛 항목은 없음(하위 호환)
audio?: {
  window: AudioWindow                 // selection-contract.ts (clockId·sampleRate·startSample·endSample·fMin?·fMax?·channel?)
  voiceId: string                     // 그 소리 노드
  evidence: 'RUNTIME_OBSERVED' | 'HYPOTHESIS'
  share: number                       // 사영 몫(합 1, 0..1 밖 가능)
  envelopeHop: number                 // record.speed 한 칸 = 몇 샘플
  resultTime?: { from: number; to: number; uncertainty: number }
  baked?: { sampleRate: number; pcm16: string /* base64, 최대 N초 */ }  // 구운 소리 조각(선택) — 크기 상한 필요(localStorage)
}
```
`cleanObject`가 이 필드를 검사해 살린다(숫자 유한·start<end·pcm 길이 상한).

## 왜
스펙 §12 "Selection Boundary(무엇을 골랐나)"를 Fragment와 따로 보존 · UAT-03 "time window + audio source/voice + observed features 기록" ·
"실제 이벤트/계산법/상태를 포함하는 조각과 baked audio만 남는 조각 구별". 지금은 글로만 남아 PK-09·PK-11(분기·충실도)이 숫자로 쓸 수 없다.

## 바꾸지 않으면
뜯기·꽂기·잇기는 된다(이 PR 시험). 고른 구간을 다시 열어 같은 샘플을 다시 고르거나, 원래 소리와 뜯어 돌린 소리를 샘플 단위로 비교(TRAJ-01 충실도)하는 일이 막힌다.
