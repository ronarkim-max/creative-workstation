/**
 * RUE P1-msg 검토 2차 1: 소리 스레드 새 할당을 **실제 전송·반환 길**로 잰다. `node tools/pd-msg-gc.ts [블록 수]` → JSON 한 줄(구간마다 바이트·GC·받은 메시지 수).
 *  일꾼(pd-msg-gc-worker.ts) = 묶음 cw-music + 진짜 MessagePort. 부모 = 메인(pdOut.receive로 사건 묶음을 풀고 'pd-ev-back'으로 칸을 옮겨 돌려줌 — music-transport와 같은 길).
 *  구간: A 바탕(사건·메시지 없음 — 기존 보고 길만) · B 새 길(보고마다 시각 붙은 'pd-send' atoms 8개 → 사건 → 묶음 옮김·돌려받음)
 *        · C 대조(B와 같은 수·같은 꼴의 메시지를 처리기가 모르는 kind로 + 같은 크기 칸을 옮겨 보냄 — 받는 메시지 역직렬화(플랫폼 몫)만 같게)
 *        · S 감도(바탕 + 일꾼이 블록마다 1 KB를 일부러). 차례 A B C B C B C S — 첫 B는 데우기(처음 보는 기호·최적화)라 판정은 둘째·셋째 짝.
 *  B − C = 새 코드가 소리 스레드에 더한 할당. (기존 보고 길 — music-dsp.ts 머리말의 예외 — 은 A·B·C에 똑같이 듦)
 */
import { Worker, MessageChannel } from 'node:worker_threads'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildMusicWorklet } from './music-worklet-bundle.ts'
import { addTrack } from '../src/model/music-edit.ts'
import { emptyMusic } from '../src/model/music.ts'
import { pdOut } from '../src/loop/pd-out.ts'

const blocks = Number(process.argv[2] ?? 3000)
const code = await buildMusicWorklet()
const wasm = readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))
let k = 0
let music = addTrack(emptyMusic(), 'bass', (p: string) => `${p}g${++k}`).music
music = { ...music, tracks: music.tracks.map((t) => ({ ...t, chain: [], pd: { patch: 'obj 10 10 r in;\nobj 10 40 s cw_out_e;\nconnect 0 0 1 0;\nobj 100 10 osc~ 220;\nobj 100 40 *~ 0.1;\nobj 100 70 dac~;\nconnect 2 0 3 0;\nconnect 3 0 4 0;\n' } })) }
const track = music.tracks[0]!.id
const { port1, port2 } = new MessageChannel()
const w = new Worker(resolve(import.meta.dirname, 'pd-msg-gc-worker.ts'), { workerData: { code, port: port1, phases: ['A', 'B', 'C', 'B', 'C', 'B', 'C', 'S'], blocks }, transferList: [port1 as never], resourceLimits: { maxYoungGenerationSizeMb: 96 } })
let mode = 'A'
const res: Record<string, unknown> = {}
const post = (m: Record<string, unknown>, t: ArrayBuffer[] = []) => port2.postMessage({ ...m, epoch: 1 }, t)
port2.on('message', (d: Record<string, unknown>) => {
  if (d.kind !== 'report') return
  const frame = d.frame as number
  if (d.trackOut) for (const b of pdOut.receive(d.trackOut)) {
    if (mode.startsWith('C')) { const f = new Float64Array(b.buf.length); post({ kind: 'pd-noop2', track: b.track, buf: f }, [f.buffer]) } // 대조: 같은 크기 칸 옮김(처리기가 안 씀)
    else post({ kind: 'pd-ev-back', track: b.track, buf: b.buf }, [b.buf.buffer as ArrayBuffer])
  }
  const kind = mode.startsWith('B') ? 'pd-send' : mode.startsWith('C') ? 'pd-noop' : ''
  if (kind) for (let j = 0; j < 8; j++) post({ kind, track, name: 'in', atoms: ['note', j, 'on'], at: frame + 4096 + j * 200 })
  if (mode.startsWith('C')) { const f = new Float64Array(16384 + 79872); post({ kind: 'pd-noop2', track, buf: f }, [f.buffer]) } // B의 'pd-ev-back' 한 번과 짝(보고 하나에 사건 묶음 하나)
})
w.on('message', (m: Record<string, unknown>) => {
  if (m.ready) { post({ kind: 'pd-wasm', bytes: wasm }); post({ kind: 'play', music, fromTick: 0, startFrame: 0, run: 1 }); setTimeout(() => w.postMessage({ go: true }), 300) }
  if (typeof m.phase === 'string') mode = m.phase
  if (typeof m.result === 'string') res[m.result] = { bytes: m.bytes, gcs: m.gcs, msgs: m.msgs }
  if (m.done) { console.log(`@@RESULT ${JSON.stringify(res)}`); w.terminate().then(() => process.exit(0)) }
})
w.on('error', (e) => { console.error(e); process.exit(1) })
