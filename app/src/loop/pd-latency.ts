/**
 * I119-A 내장 Pd(앱 안 Pure Data — libpd wasm) 구간 실측: 앱이 트랙 Pd의 [r 이름]에 값을 보낸 때부터 그 값이 **Pd 출력 표본**에 나타날 때까지.
 * 진짜 Pd 엔진과 진짜 커널(pd-kernel.ts — 실시간 처리기·WAV가 같이 쓰는 것)을 그대로 돌린다: 패치 [r cw_i119] → [sig~] → [dac~].
 * 시계 = 소리 표본 번호(같은 시계 → 실측). 재는 것은 "메시지 → 커널이 다음 64표본 블록에서 적용 → 그 블록이 출력 칸에 나옴"까지.
 * 재지 않는 것(이름에 쓰지 않음): 메인 → 소리 스레드 메시지 건너감(브라우저 안 · PC 확인 몫) · 브라우저·장치 출력 버퍼 · 스피커에서 나오는 시각.
 * 이슈 원문: "수신부터 적용까지 잰 값을 소리가 스피커에서 나오는 시각과 같다고 부르지 않는다."
 */
import { pdKernel } from '../worklets/pd-kernel.ts'
import type { WasmModule } from '../worklets/cardinal-kernel.ts'
import { stats, type Stats } from './latency-events.ts'

export const PD_PROBE_PATCH = 'obj 20 20 r cw_i119;\nobj 20 50 sig~;\nobj 20 80 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n'

export interface PdLatency { sampleRate: number; quantum: number; trials: number; frames: Stats; ms: Stats; notSeen: number; clock: 'audio-frames'; what: string }

/** quantum = 처리기 한 번 부름의 표본 수(Web Audio 128). 값을 보내는 때를 블록 안 여러 자리로 옮겨 가며 잰다(offsets). */
export function measurePdLatency(mod: WasmModule, opt: { sampleRate?: number; quantum?: number; trials?: number } = {}): PdLatency {
  const SR = opt.sampleRate ?? 48000, Q = opt.quantum ?? 128, N = opt.trials ?? 64
  const k = pdKernel(SR, () => mod)
  const p = k.build({ engine: 'pd', patch: PD_PROBE_PATCH }, null)
  if (k.status(p) !== 'ok') throw new Error(`Pd 엔진이 안 떴어요: ${k.status(p)}`)
  const L = new Float32Array(Q), R = new Float32Array(Q)
  let frame = 0
  const run = (n: number) => { // n 표본을 quantum 묶음으로 — 처리기와 같은 꼴
    const out: number[] = []
    for (let done = 0; done < n;) { const m = Math.min(Q, n - done); k.process(p, L, R, 0, m); for (let i = 0; i < m; i++) out.push(L[i]!); done += m; frame += m }
    return out
  }
  run(Q * 4) // 데우기
  const frames: number[] = []
  let notSeen = 0
  for (let t = 0; t < N; t++) {
    const pre = (t * 37) % Q // 메시지가 오는 자리를 처리기 묶음 안에서 옮김(실시간에서는 묶음 사이에만 옴 → 묶음 끝에서 보냄)
    if (pre) run(pre)
    const v = (t % 2 ? -1 : 1) * (0.25 + (t % 7) / 20)
    k.message(p, { send: 'cw_i119', v })
    const out = run(Q * 4)
    const i = out.findIndex((x) => Math.abs(x - v) < 1e-6)
    if (i < 0) notSeen++
    else frames.push(i)
  }
  void frame
  return { sampleRate: SR, quantum: Q, trials: N, frames: stats(frames), ms: stats(frames.map((f) => (f / SR) * 1000)), notSeen, clock: 'audio-frames',
    what: '앱 메시지 → Pd [r] → [sig~] → 커널 출력 칸(같은 표본 시계 실측). 메인→처리기 건너감·출력 버퍼·스피커는 포함 안 함' }
}
