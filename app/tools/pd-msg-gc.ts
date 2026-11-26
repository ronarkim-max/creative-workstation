/**
 * RUE P1-msg 검토 1차 5: 소리 스레드 JS 쪽 새 할당을 직접 잰다. `node --trace-gc --max-semi-space-size=1 tools/pd-msg-gc.ts [블록 수]`
 * (시험 pd-msg-gc.test.ts가 이 꼴로 띄워 GC 줄을 셈). 데운 뒤 같은 블록 수를 세 번 돈다 — 줄 표지 사이의 Scavenge 수가 그 구간의 새 할당 증거.
 *  ① 바탕: 예전 길만(process — 수 사건 없음)  ② 새 길: 블록마다 시각 붙은 list·symbol 메시지 + 32블록마다 사건 묶음 받기·칸 돌려주기(메인 풀기는 빼고 — 메인 스레드 일)
 *  ③ 대조: 블록마다 작은 객체 하나 만들기(재는 법이 할당을 실제로 잡는지).
 * 메시지·묶음 돌려주기 객체는 미리 만들고 고쳐 씀(시험 쪽 할당이 섞이지 않게) — 앱의 처리기 메시지는 메인이 보낸 것을 받은 것이라 받는 쪽 새 할당이 아님.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pdKernel } from '../src/worklets/pd-kernel.ts'

const N = Number(process.argv[2] ?? 20000)
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))) as object
const k = pdKernel(48000, () => mod as never)
const p = k.build({ engine: 'pd', patch: 'obj 10 10 r in;\nobj 10 40 s cw_out_e;\nconnect 0 0 1 0;\nobj 100 10 osc~ 220;\nobj 100 40 dac~;\nconnect 2 0 3 0;\n' }, null)
const L = new Float32Array(128), R = new Float32Array(128), tr = { frame0: 0 }
const m1 = { send: 'in', atoms: ['note', 3, 'on'], at: 0 }, m2 = { send: 'in', atoms: ['symbol', 'tick'], at: 0 }, back: { evBack: unknown } = { evBack: null }
let f = 0, sink = 0
const holder: { o: unknown } = { o: null }
function run(mode: 0 | 1 | 2) {
  for (let i = 0; i < N; i++) {
    if (mode === 1) { m1.at = f + 130; m2.at = f + 200; k.message(p, m1); k.message(p, m2) }
    if (mode === 2) holder.o = { i } // 대조: 블록마다 객체 하나
    tr.frame0 = f; k.process(p, L, R, 0, 128, tr); f += 128
    if (mode === 1 && (i & 31) === 31) { const pk = k.events(p); if (pk) { sink += pk.n; back.evBack = pk.b; k.message(p, back) } }
  }
}
run(1); run(0); run(1); run(2) // 데우기(최적화까지)
for (const [name, mode] of [['base', 0], ['new', 1], ['control', 2]] as const) { console.log(`@@BEGIN ${name}`); run(mode); console.log(`@@END ${name}`) }
console.log(`@@SINK ${sink > 0 ? 'ok' : 'none'} ${JSON.stringify(k.health(p))}`)
