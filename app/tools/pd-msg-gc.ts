/**
 * RUE P1-msg 검토 2차 1 · 3차 1·2: 소리 스레드 새 할당을 **실제 전송·반환 길**로 잰다.
 *   node tools/pd-msg-gc.ts [블록 수] [--app <app 폴더>] [--patch echo|lfo] [--phases A,B,C,…]  → '@@RESULT {…}' 한 줄
 *  일꾼(pd-msg-gc-worker.ts) = 묶음 cw-music + 진짜 MessagePort. 부모 = 메인(pdOut.receive로 사건 묶음을 풀고 'pd-ev-back'으로 칸을 옮겨 돌려줌 — music-transport와 같은 길).
 *  진짜 사건 칸은 **어느 구간이든 늘 돌려줌**(3차 1 — 칸이 새어 새 길이 멈춘 채 통과하지 않게).
 *  구간: A 바탕 · B 새 길(보고마다 시각 붙은 'pd-send' atoms 8개 → 사건 → 묶음 옮김·돌려받음) · C 대조(같은 수·꼴의 메시지를 처리기가 모르는 kind로 +
 *        보고마다 같은 크기 칸 하나를 옮겨 보냄 — B의 'pd-ev-back' 하나와 짝) · S 감도(바탕 + 일꾼이 블록마다 약 1 KB) · F 연속 값 길(lfo 패치 — 옛/새 판 비교용).
 *  B 구간마다: 그 구간 프레임 안에 보낸 메시지 수 = 받은 사건 수(정확히) · 돌려준 칸 수 · 끝 보고 health(evDrop·msgDrop 0 · evWait 아님)를 결과에.
 */
import { Worker, MessageChannel } from 'node:worker_threads'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { rolldown } from 'rolldown'
import { addTrack } from '../src/model/music-edit.ts'
import { emptyMusic } from '../src/model/music.ts'
import { pdOut } from '../src/loop/pd-out.ts'

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1]! : d }
const blocks = Number(process.argv[2] ?? 3000)
const app = resolve(arg('--app', resolve(import.meta.dirname, '..')))
const phases = arg('--phases', 'A,B,C,B,C,B,C,B,C,S').split(',')
const PATCHES: Record<string, string> = {
  echo: 'obj 10 10 r in;\nobj 10 40 s cw_out_e;\nconnect 0 0 1 0;\nobj 100 10 osc~ 220;\nobj 100 40 *~ 0.1;\nobj 100 70 dac~;\nconnect 2 0 3 0;\nconnect 3 0 4 0;\n',
  // 연속 값: [env~](블록 8개마다) → [snapshot~] → [s cw_out_lfo] 바로 + [f] 거쳐 — 예전부터 있던 trackOut 길
  lfo: 'obj 10 10 osc~ 1;\nobj 10 40 snapshot~;\nobj 10 100 s cw_out_lfo;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 3 0;\nconnect 3 0 4 0;\nconnect 4 0 1 0;\nconnect 1 0 2 0;\nobj 200 10 osc~ 110;\nobj 200 40 dac~;\nconnect 5 0 6 0;\n',
}
const b = await rolldown({ input: resolve(app, 'src/worklets/cw-music.ts'), platform: 'neutral', logLevel: 'silent' })
const code = (await b.generate({ format: 'iife' })).output.find((o) => o.type === 'chunk')!.code as string
await b.close()
const wasm = readFileSync(resolve(app, 'src/worklets/pd/pd-lite.wasm'))
let k = 0
let music = addTrack(emptyMusic(), 'bass', (p: string) => `${p}g${++k}`).music
music = { ...music, tracks: music.tracks.map((t) => ({ ...t, chain: [], pd: { patch: PATCHES[arg('--patch', 'echo')]! } })) }
const track = music.tracks[0]!.id, path = `/pd/${track}`
const { port1, port2 } = new MessageChannel()
const w = new Worker(resolve(import.meta.dirname, 'pd-msg-gc-worker.ts'), { workerData: { code, port: port1, phases, blocks }, transferList: [port1 as never], resourceLimits: { maxYoungGenerationSizeMb: 96 } })
let mode = 'A', backs = 0, health: Record<string, unknown> = {}
const sentAt: number[] = [], evFrames: number[] = []
let cur: { gen: number; seq: number } | null = null
const res: Record<string, Record<string, unknown>> = {}
const post = (m: Record<string, unknown>, t: ArrayBuffer[] = []) => port2.postMessage({ ...m, epoch: 1 }, t)
port2.on('message', (d: Record<string, unknown>) => {
  if (d.kind !== 'report') return
  const frame = d.frame as number
  let real = 0
  if (d.trackOut) pdOut.receive(d.trackOut)
  if (d.trackEv) for (const x of pdOut.receiveEv(d.trackEv)) { post({ kind: 'pd-ev-back', track: x.track, buf: x.buf }, [x.buf.buffer as ArrayBuffer]); real++; backs++ } // 진짜 칸은 늘 돌려줌
  const got = pdOut.events(path, cur); for (const e of got) if (e.name === 'cw_out_e') evFrames.push(e.frame); cur = got.at(-1) ?? cur
  const h = (d.pdHealth as Record<string, Record<string, unknown>> | undefined)?.[track]; if (h) health = h
  if (mode.startsWith('C') && !real) { const f = new Float64Array(16384 + 79872); post({ kind: 'pd-noop2', track, buf: f }, [f.buffer]) } // 대조: B의 'pd-ev-back' 하나와 짝
  const kind = mode.startsWith('B') ? 'pd-send' : mode.startsWith('C') ? 'pd-noop' : ''
  if (kind) for (let j = 0; j < 8; j++) { const at = frame + 4096 + j * 200; if (kind === 'pd-send') sentAt.push(at); post({ kind, track, name: 'in', atoms: ['note', j, 'on'], at }) }
})
w.on('message', (m: Record<string, unknown>) => {
  if (m.ready) { post({ kind: 'pd-wasm', bytes: wasm }); post({ kind: 'play', music, fromTick: 0, startFrame: 0, run: 1 }); setTimeout(() => w.postMessage({ go: true }), 300) }
  if (typeof m.phase === 'string') { mode = m.phase; backs = 0 }
  if (typeof m.result === 'string') res[m.result] = { bytes: m.bytes, msgs: m.msgs, f0: m.f0, f1: m.f1, backs, health: { evDrop: health.evDrop ?? 0, msgDrop: health.msgDrop ?? 0, evWait: !!health.evWait } }
  if (m.done) setTimeout(() => { // 마지막 보고까지 받은 뒤 구간마다 셈(보고와 결과가 다른 길로 와 먼저 셀 수 있음)
    for (const v of Object.values(res)) { const inside = (x: number) => x >= (v.f0 as number) && x < (v.f1 as number); v.sent = sentAt.filter(inside).length; v.events = evFrames.filter(inside).length }
    res.total = { sent: sentAt.length, events: evFrames.length } // 일꾼이 사람 시간보다 빨리 돌아 늦게 닿은 메시지는 다음 블록 처음으로 가므로(늦음) 구간 경계가 흔들림 → 전체 수로 정확히 비교
    console.log(`@@RESULT ${JSON.stringify(res)}`); w.terminate().then(() => process.exit(0))
  }, 500)
})
w.on('error', (e) => { console.error(e); process.exit(1) })
