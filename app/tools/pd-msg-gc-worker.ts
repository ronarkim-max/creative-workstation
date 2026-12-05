/**
 * pd-msg-gc.ts가 띄우는 일꾼(소리 스레드 흉내): 배포본과 같은 묶음 글(cw-music)을 가짜 AudioWorklet 전역에서 돌리되, port는 **진짜 MessagePort**
 * (부모와 MessageChannel — 보고는 진짜 postMessage·transfer, 메인의 'pd-send'도 진짜로 받음).
 * 구간마다 새 할당 바이트 = 사용량 차이 + 그 사이 GC가 비운 양(v8 GCProfiler).
 */
import { parentPort, workerData, type MessagePort } from 'node:worker_threads'
import { GCProfiler, getHeapStatistics, setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

const { code, port, phases, blocks } = workerData as { code: string; port: MessagePort; phases: string[]; blocks: number }
setFlagsFromString('--expose_gc')
const gc = runInNewContext('gc') as () => void // 일꾼에는 --expose-gc를 줄 수 없어 이렇게
const used = () => getHeapStatistics().used_heap_size
const clock = { frame: 0 }
let P: new (o: unknown) => { process(i: unknown, o: Float32Array[][]): boolean } = null!
class AWP { port = port }
new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', '__clock', `with (__clock) {\n${code}\n}`)(AWP, (_n: string, c: typeof P) => { P = c }, 48000,
  { get currentFrame() { return clock.frame } }) // 게터 하나만 든 with 대상(Proxy 덫은 식별자마다 불려 바탕 할당을 키움)
const proc = new P({ processorOptions: { epoch: 1 } })
let got = 0, acks = 0, reports = 0, phaseAck = 0, wake: (() => void) | null = null
;(port as unknown as { addEventListener: (t: string, f: (e: { data: { kind?: string } }) => void) => void }).addEventListener('message', (e) => { got++; if (e.data.kind === 'gc-ack') { acks++; if (wake && acks >= reports) { const f = wake; wake = null; f() } } })
// 7차 D5: 차례 고정(lock-step) — 처리기가 보낸 보고 수를 세고, 블록마다 부모가 그 보고에 다 답(메시지 + 'gc-ack')할 때까지 기다림 → 메시지가 닿는 블록이 부하와 무관
{ const P0 = port as unknown as { postMessage: (m: { kind?: string }, t?: unknown) => void }, orig = P0.postMessage.bind(P0); P0.postMessage = (m, t) => { if (m.kind === 'report') reports++; orig(m, t as never) } }
const out = [[new Float32Array(128), new Float32Array(128)]]
const tick = () => new Promise<void>((r) => setImmediate(r))
let extra = false, sink: unknown = null
/** 감도 대조(S): 블록마다 1 KB쯤 일부러 할당 — 재는 법이 이 크기를 잡는지 */
async function run(n: number) { for (let i = 0; i < n; i++) { proc.process([], out); if (extra) sink = new Array(120).fill(i); clock.frame += 128; if (acks < reports) await new Promise<void>((r) => { wake = r }); else if ((i & 7) === 7) await tick() } } // 기다림은 보고 하나에 약속 하나(돌며 묻지 않음 — 구간마다 같은 수)
parentPort!.on('message', async (m: { go?: boolean; phaseAck?: boolean }) => {
  if (m.phaseAck) { phaseAck++; return }
  if (!m.go) return
  while (got < 2) await tick() // 'pd-wasm'·'play'를 먼저 받은 뒤 시작(go는 다른 길로 와 먼저 닿을 수 있음 — 엔진 없이 데우면 바탕이 달라짐)
  await run(20000) // 데우기(엔진 짓기·최적화)
  for (const [ix, ph] of phases.entries()) {
    const pa = phaseAck; parentPort!.postMessage({ phase: ph }); while (phaseAck === pa) await tick() // 부모가 모드를 바꾼 뒤에 감(7차 D5)
    extra = ph === 'S'; await run(200) // 부모가 모드를 바꿀 틈(재지 않음)
    gc(); await tick()
    // 새 할당 = (끝 사용량 − 처음 사용량) + 그 사이 GC마다 (GC 전 − GC 뒤) — GC가 있어도 셈이 맞게(v8 GCProfiler)
    const prof = new GCProfiler(); prof.start()
    const u0 = used(), m0 = got, f0 = clock.frame
    await run(blocks)
    const u1 = used(), st = prof.stop()!, f1 = clock.frame
    let freed = 0; for (const g of st.statistics) freed += g.beforeGC.heapStatistics.usedHeapSize - g.afterGC.heapStatistics.usedHeapSize
    await run(64); await tick(); await tick() // 이 구간 끝 무렵 보낸 메시지의 사건이 보고로 나가게(재지 않음)
    parentPort!.postMessage({ result: `${ix}${ph}`, bytes: u1 - u0 + freed, gcs: st.statistics.length, msgs: got - m0, sink: !!sink, f0, f1 })
  }
  await run(128) // 마지막 구간 메시지의 사건이 보고로 다 나가게
  parentPort!.postMessage({ done: true })
})
parentPort!.postMessage({ ready: true })
