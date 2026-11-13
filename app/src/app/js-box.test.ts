// @vitest-environment node
/**
 * JS-BOX-01 등급: unit(Node에서 진짜 QuickJS — 브라우저 Worker·CSP는 e2e가 봄).
 * 상자의 약속: 바깥 기능 없음 · 노드끼리 서로 못 봄 · 시간/기억/깊이 상한 · 숫자만 나옴 · 두 단계(검증 전에는 0만 나감) · 답 없는 상자는 갈아 끼움.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { newQuickJSWASMModuleFromVariant, type QuickJSWASMModule } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { createBox, handleBoxMessage } from './js-box-core.ts'
import { JsBoxClient, JsBoxOffline } from './js-box-client.ts'
import { SimLive } from '../loop/sim-live.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { jsBoxNode } from '../loop/js-box.ts'
import { exprNode } from '../loop/templates.ts'
import { JS_BOX, JS_BOX_START } from '../model/js-box.ts'

let Q: QuickJSWASMModule
beforeAll(async () => { Q = await newQuickJSWASMModuleFromVariant(variant) })

describe('상자 알맹이(QuickJS)', () => {
  it('글을 한 번 돌리고 step을 바퀴마다 부른다 · 상태는 글 안의 변수에 · const 화살표 함수도 찾음 · 처음 글(JS_BOX_START)이 돈다', () => {
    const b = createBox(Q)
    expect(b.load('a', 'let y = 0; function step(x, t, dt) { y += (x - y) * 0.5; return y }')).toEqual({ ok: true })
    expect(b.step('a', 1, 0, 0)).toEqual({ ok: true, value: 0.5, bad: false }); expect(b.step('a', 1, 0, 0)).toEqual({ ok: true, value: 0.75, bad: false })
    expect(b.load('b', 'const step = (x, t, dt) => x * 2 + t + dt')).toEqual({ ok: true }); expect(b.step('b', 1, 0.5, 0.25)).toEqual({ ok: true, value: 2.75, bad: false })
    expect(b.load('c', JS_BOX_START)).toEqual({ ok: true }); expect(b.step('c', 1, 0, 0)).toMatchObject({ ok: true, value: 0.1 })
    b.dispose(); expect(b.size()).toBe(0)
  })
  it('바깥 기능이 하나도 없다(fetch·require·process·타이머·WebAssembly·postMessage·importScripts·XMLHttpRequest·document·window)', () => {
    const b = createBox(Q)
    b.load('g', 'function step(){ return [typeof fetch, typeof require, typeof process, typeof setTimeout, typeof setInterval, typeof WebAssembly, typeof postMessage, typeof importScripts, typeof XMLHttpRequest, typeof document, typeof window, typeof self, typeof console].filter(v => v !== "undefined").length }')
    expect(b.step('g', 0, 0, 0)).toEqual({ ok: true, value: 0, bad: false })
    b.dispose()
  })
  it('노드마다 따로 된 엔진: 한 노드가 전역을 더럽혀도 다른 노드는 못 본다 · 같은 id에 다시 올리면 상태는 처음부터', () => {
    const b = createBox(Q)
    b.load('a', 'globalThis.leak = 42; Object.prototype.bad = 7; function step(){ return 1 }'); b.step('a', 0, 0, 0)
    b.load('b', 'function step(){ return (typeof leak === "undefined" ? 0 : 10) + (({}).bad === undefined ? 0 : 1) }')
    expect(b.step('b', 0, 0, 0)).toMatchObject({ value: 0 })
    b.load('c', 'let n = 0; function step(){ return ++n }'); b.step('c', 0, 0, 0); b.step('c', 0, 0, 0); b.load('c', 'let n = 0; function step(){ return ++n }')
    expect(b.step('c', 0, 0, 0)).toMatchObject({ value: 1 })
    b.dispose()
  })
  it('끝없는 반복은 걸음 상한에서 끊고 그 코드는 세운다(다시 부르면 바로 돌려줌) · 다른 노드는 계속 돈다 · 처음 돌릴 때의 끝없는 반복도 끊음', () => {
    const b = createBox(Q)
    b.load('ok', 'function step(x){ return x + 1 }'); b.load('spin', 'function step(){ for(;;){} }')
    const t0 = performance.now(), r = b.step('spin', 0, 0, 0), took = performance.now() - t0
    expect(r).toMatchObject({ ok: false, halted: true }); expect(took).toBeLessThan(JS_BOX.stepMs + 150)
    const t1 = performance.now(); expect(b.step('spin', 0, 0, 0)).toMatchObject({ ok: false, halted: true }); expect(performance.now() - t1).toBeLessThan(5)
    expect(b.step('ok', 1, 0, 0)).toMatchObject({ ok: true, value: 2 })
    const l = b.load('top', 'while (true) {}'); expect(l.ok).toBe(false); expect(b.has('top')).toBe(false)
    b.dispose()
  })
  it('기억 상한·깊이 상한에 걸리면 세우고 앱은 산다 · 던진 오류는 그 걸음만 실패(다음 걸음은 돎)', () => {
    const b = createBox(Q)
    b.load('mem', 'const a = []; function step(){ for (let i = 0; i < 1e6; i++) a.push("x".repeat(1024) + i); return 1 }')
    expect(b.step('mem', 0, 0, 0)).toMatchObject({ ok: false, halted: true })
    b.load('deep', 'function f(){ return f() + 1 } function step(){ return f() }')
    expect(b.step('deep', 0, 0, 0)).toMatchObject({ ok: false })
    b.load('thr', 'function step(x){ if (x > 1) throw new Error("커요"); return x }')
    expect(b.step('thr', 2, 0, 0)).toEqual({ ok: false, error: '커요', halted: false }); expect(b.step('thr', 0.5, 0, 0)).toMatchObject({ ok: true, value: 0.5 })
    b.load('fine', 'function step(){ return 3 }'); expect(b.step('fine', 0, 0, 0)).toMatchObject({ value: 3 })
    // 던진 것이 크거나 이상해도 짧은 글만 꺼낸다(통째로 옮기지 않음)
    b.load('big', 'function step(x){ if (x === 1) throw "가".repeat(100000); if (x === 2) throw { message: { toString(){ for(;;){} } } }; if (x === 3) throw new Proxy({}, { get(){ throw 1 } }); if (x === 4) throw 7; return 0 }')
    const e1 = b.step('big', 1, 0, 0); expect(e1.ok).toBe(false); expect(!e1.ok && e1.error.length).toBeLessThanOrEqual(200)
    expect(b.step('big', 2, 0, 0)).toMatchObject({ ok: false, error: '던진 값(글이 아님)' }); expect(b.step('big', 3, 0, 0).ok).toBe(false); expect(b.step('big', 4, 0, 0)).toMatchObject({ ok: false, error: '7' }); expect(b.step('big', 0, 0, 0)).toMatchObject({ ok: true, value: 0 })
    b.dispose()
  })
  it('나오는 것은 숫자뿐: 글자·객체·NaN·무한은 0(bad) · 큰 값은 ±1e6으로 · 들어가는 값이 숫자가 아니면 0으로 넣음', () => {
    const b = createBox(Q)
    for (const [src, v, bad] of [['"a"', 0, true], ['({})', 0, true], ['NaN', 0, true], ['1/0', 0, true], ['1e9', 1e6, false], ['-1e9', -1e6, false], ['x', 0, false]] as const) { b.load('n', `function step(x){ return ${src} }`); expect(b.step('n', NaN, 0, 0)).toEqual({ ok: true, value: v, bad }) }
    b.dispose()
  })
  it('거절: step이 없음 · 문법 오류 · 너무 긴 글 · 노드 9개째', () => {
    const b = createBox(Q)
    expect(b.load('x', 'var q = 1')).toMatchObject({ ok: false, error: expect.stringContaining('step(x, t, dt)') })
    expect(b.load('x', 'const step = 3').ok).toBe(false); expect(b.load('x', 'function step( {').ok).toBe(false)
    expect(b.load('x', `function step(){ return 1 } //${'a'.repeat(JS_BOX.maxSource)}`).ok).toBe(false)
    for (let i = 0; i < JS_BOX.maxNodes; i++) expect(b.load(`n${i}`, 'function step(){ return 1 }').ok).toBe(true)
    expect(b.load('one-more', 'function step(){ return 1 }')).toMatchObject({ ok: false }); expect(b.size()).toBe(JS_BOX.maxNodes)
    b.dispose()
  })
  it('말 모양이 틀리면 버린다(답 없음) · 맞는 말은 답', () => {
    const b = createBox(Q), got: unknown[] = [], post = (m: unknown) => got.push(m)
    for (const m of [null, 1, {}, { type: 'load', id: 1, gen: 1, source: 'x' }, { type: 'load', id: 'a', gen: 1, source: 5 }, { type: 'load', id: 'a', source: 'function step(){ return 1 }' }, { type: 'load', id: 'a', gen: -1, source: 'function step(){ return 1 }' }, { type: 'step', seq: 'x', items: [] }, { type: 'step', seq: 1, items: new Array(JS_BOX.maxNodes + 1).fill({ id: 'a', x: 0, t: 0, dt: 0 }) }, { type: 'eval', code: '1' }]) handleBoxMessage(b, m, post)
    expect(got).toEqual([])
    handleBoxMessage(b, { type: 'load', id: 'a', gen: 3, source: 'function step(x){ return x }' }, post); handleBoxMessage(b, { type: 'step', seq: 7, items: [{ id: 'a', gen: 3, x: 2, t: 0, dt: 0 }, { id: 'a', gen: 3, x: 'no', t: 0, dt: 0 }, { id: 'a', gen: 2, x: 5, t: 0, dt: 0 }] }, post)
    expect(got[0]).toEqual({ type: 'loaded', id: 'a', gen: 3, ok: true }); expect(got[1]).toMatchObject({ type: 'values', seq: 7, items: [{ id: 'a', gen: 3, value: 2, bad: false }] }); expect((got[1] as { items: unknown[] }).items).toHaveLength(1) // 앞 글(gen 2)에 보낸 걸음은 답하지 않음
    b.dispose()
  })
})

/** 가짜 스레드: 진짜 알맹이를 같은 말로 부르되 답은 다음 틱에(메인 쪽 손잡이의 "한 바퀴 늦게"를 그대로). hold = 답을 붙잡아 두었다가 시험이 원하는 때 풂 */
function fakeWorker(opts: { dead?: () => boolean; hold?: unknown[] } = {}) {
  const box = createBox(Q)
  const w = { onmessage: null as ((e: { data: unknown }) => void) | null, onerror: null as ((e: unknown) => void) | null, terminated: false, sent: [] as unknown[],
    postMessage(m: unknown) { w.sent.push(structuredClone(m)); if (w.terminated || opts.dead?.()) return; queueMicrotask(() => handleBoxMessage(box, structuredClone(m), (o) => { if (w.terminated) return; if (opts.hold) opts.hold.push(structuredClone(o)); else w.onmessage?.({ data: structuredClone(o) }) })) },
    terminate() { w.terminated = true; box.dispose() } }
  return w
}
const turn = () => new Promise<void>((r) => setTimeout(r, 0))
/** 한 바퀴: 처음에 읽고 끝에 보냄(sim-live가 하는 순서) */
const lap = async (c: JsBoxClient, id: string, src: string, x = 1) => { const v = c.read(id, src); c.send(id, src, x, 0, 0.016); await turn(); return v }

describe('메인 쪽 손잡이(두 단계 · 한 바퀴 늦게 · 값의 주인 · 갈아 끼우기)', () => {
  it('검증 전(사람이 안 본 글): 상자 안에서는 돌아 raw가 보이지만 나가는 값은 0 → 사람이 누르면 나감 → 글이 바뀌면 다시 0 · 다시 막으면 그 자리에서 0', async () => {
    const c = new JsBoxClient(() => fakeWorker()), src = 'function step(x){ return x + 0.25 }'
    expect(await lap(c, 'n', src)).toBe(0); expect(await lap(c, 'n', src)).toBe(0)
    expect(c.state('n')).toMatchObject({ status: 'running', approved: false, raw: 1.25, value: 0 })
    c.approve(src); expect(c.read('n', src)).toBe(1.25) // 누른 그 자리에서(같은 글의 답이므로)
    await lap(c, 'n', src, 2); expect(await lap(c, 'n', src, 2)).toBe(2.25); expect(c.state('n')).toMatchObject({ approved: true, value: 2.25 })
    c.revoke(src); expect(c.read('n', src)).toBe(0); expect(c.state('n')).toMatchObject({ approved: false, value: 0, raw: 2.25 }) // 다시 막기: 기억해 둔 값이 새지 않음
    c.approve(src); const other = 'function step(x){ return 9 }'
    expect(c.read('n', other)).toBe(0); await lap(c, 'n', other); await lap(c, 'n', other)
    expect(c.read('n', other)).toBe(0); expect(c.state('n')).toMatchObject({ approved: false, raw: 9, value: 0 })
    expect(c.read('n', src)).toBe(0) // 그 노드의 지금 글이 아니면 본 글이어도 0
    c.dispose()
  })
  it('새 노드의 처음 글은 앱 자신의 글이라 바로 나간다 · 한 글자만 달라도 본 글이 아니다(글 전체를 견줌 — 지문 아님)', async () => {
    const c = new JsBoxClient(() => fakeWorker())
    await lap(c, 'n', JS_BOX_START); await lap(c, 'n', JS_BOX_START)
    expect(c.read('n', JS_BOX_START)).toBeGreaterThan(0)
    expect(c.isApproved(JS_BOX_START)).toBe(true); expect(c.isApproved(`${JS_BOX_START} `)).toBe(false)
    c.dispose()
  })
  it('값의 주인(검토가 찾은 것): 안 본 글 A의 늦은 답이, 그 사이 바뀐 본 글 B의 값으로 나가지 않는다 · 꾸민 답(번호·순번이 틀림)도 버림', async () => {
    const hold: unknown[] = []; let w!: ReturnType<typeof fakeWorker>
    const c = new JsBoxClient(() => (w = fakeWorker({ hold }))), A = 'function step(){ return 666 }', B = 'function step(){ return 1 }'
    const release = () => { for (const m of hold.splice(0)) w.onmessage?.({ data: m }) }
    c.approve(B)
    c.send('n', A, 0, 0, 0.016); await turn(); release()                 // A 올라감
    c.send('n', A, 0, 0, 0.016); await turn()                             // A에 걸음을 보냄 — 답(666)은 붙잡혀 있음
    c.send('n', B, 0, 0, 0.016); await turn()                             // 글이 본 글 B로 바뀜 — B 올리기 답도 붙잡혀 있음
    expect(hold.length).toBeGreaterThanOrEqual(2)
    const lateA = hold.find((m) => (m as { type: string }).type === 'values')!
    w.onmessage?.({ data: lateA }); expect(c.read('n', B)).toBe(0); expect(c.state('n')).toMatchObject({ raw: 0 }) // A의 답만 먼저 옴 — B는 아직 안 올라감
    release(); expect(c.read('n', B)).toBe(0); expect(c.state('n')).toMatchObject({ status: 'running', raw: 0 }) // B 올라감 · A의 666은 어디에도 없음
    w.onmessage?.({ data: lateA }); w.onmessage?.({ data: { ...(lateA as object), seq: 999 } })
    w.onmessage?.({ data: { type: 'values', seq: 999, items: [{ id: 'n', gen: 999, value: 666 }] } }); w.onmessage?.({ data: { type: 'loaded', id: 'n', gen: 1, ok: true } })
    expect(c.read('n', B)).toBe(0)
    c.send('n', B, 0, 0, 0.016); await turn(); release(); expect(c.read('n', B)).toBe(1)
    // 기다리는 순번이라도 다른 글 번호의 값·묻지 않은 노드의 값은 버림
    c.send('n', B, 0, 0, 0.016); await turn(); const real = hold.splice(0).find((m) => (m as { type: string }).type === 'values') as { seq: number; items: { gen: number }[] }
    w.onmessage?.({ data: { type: 'values', seq: real.seq, items: [{ id: 'n', gen: real.items[0]!.gen - 1, value: 666 }, { id: 'zz', gen: 1, value: 666 }] } })
    expect(c.read('n', B)).toBe(1)
    c.dispose()
  })
  it('틀린 글은 오류 상태(값 0) · 끝없는 반복은 세움(halted) · 그래프에서 빠진 노드는 상자에서 내림 · 9번째 노드는 맡지 않음(0)', async () => {
    const c = new JsBoxClient(() => fakeWorker()), bad = 'function step( {', spin = 'function step(){ for(;;){} }'
    c.approve(bad); c.approve(spin)
    await lap(c, 'a', bad); expect(c.state('a')).toMatchObject({ status: 'error', value: 0 })
    await lap(c, 'b', spin); await lap(c, 'b', spin); await turn()
    expect(c.state('b')).toMatchObject({ status: 'halted', value: 0 }); expect(c.read('b', spin)).toBe(0)
    expect(c.state('a')).toBeUndefined() // 'a'는 지난 바퀴에 안 불림 → 내려감
    const many = new JsBoxClient(() => fakeWorker()), ok = 'function step(){ return 2 }'; many.approve(ok)
    for (let k = 0; k < 3; k++) { for (let i = 0; i < JS_BOX.maxNodes + 1; i++) many.send(`n${i}`, ok, 0, 0, 0.016); await turn() }
    expect(many.read('n0', ok)).toBe(2); expect(many.read(`n${JS_BOX.maxNodes}`, ok)).toBe(0); expect(many.state(`n${JS_BOX.maxNodes}`)).toBeUndefined()
    c.dispose(); many.dispose()
  })
  it('상자가 답이 없으면(끊을 수 없는 긴 일) 스레드를 갈아 끼우고 그 코드는 세운다 — 바퀴가 안 돌아도 시계가 따로 봄 · 옛 스레드의 늦은 말은 버림 · "다시 돌리기"', async () => {
    let made = 0, clock = 0; const timers: (() => void)[] = [], ws: ReturnType<typeof fakeWorker>[] = []
    const c = new JsBoxClient(() => { const w = fakeWorker({ dead: () => made === 1 && dead }); made++; ws.push(w); return w }, () => clock, (f) => { timers.push(f) }), src = 'function step(x){ return x }'
    let dead = false
    c.approve(src); await lap(c, 'n', src); await lap(c, 'n', src); expect(c.read('n', src)).toBe(1)
    dead = true; await lap(c, 'n', src) // 보냈지만 답이 안 옴 · 그 뒤로 바퀴가 멈춤(send를 더 부르지 않음)
    clock += 500; for (const f of timers.splice(0)) f(); expect(made).toBe(1) // 아직 기다림
    clock += 2000; for (const f of timers.splice(0)) f(); expect(made).toBe(2); expect(ws[0]!.terminated).toBe(true)
    expect(c.state('n')).toMatchObject({ status: 'halted', value: 0 }); expect(c.read('n', src)).toBe(0)
    ws[0]!.onmessage?.({ data: { type: 'values', seq: 3, items: [{ id: 'n', gen: 1, value: 5 }] } }); expect(c.read('n', src)).toBe(0) // 옛 스레드의 말
    c.retry('n'); await lap(c, 'n', src); await lap(c, 'n', src); expect(c.read('n', src)).toBe(1)
    c.dispose()
  })
  it('검토 2차: 멈춘 걸음 뒤에 고친 글은 세우지 않고 새 상자에 다시 올린다 · 글을 계속 바꿔도 답 없는 올리기의 시계는 처음부터 다시 세지 않는다 · 말을 못 보내면 "쓸 수 없음"', async () => {
    let made = 0, clock = 0, dead = false
    const c = new JsBoxClient(() => { made++; return fakeWorker({ dead: () => made === 1 && dead }) }, () => clock, () => {}), A = 'function step(){ return 1 }', B = 'function step(){ return 2 }'
    c.approve(A); c.approve(B); await lap(c, 'n', A); await lap(c, 'n', A); expect(c.read('n', A)).toBe(1)
    dead = true; await lap(c, 'n', A)        // A의 걸음이 멈춤
    await lap(c, 'n', B)                      // 그 사이 사람이 글을 B로 고침(올리기도 답 없음)
    clock += 2000; await lap(c, 'n', B); expect(made).toBe(2)
    expect(c.state('n')!.status).not.toBe('halted'); await lap(c, 'n', B); await lap(c, 'n', B); expect(c.read('n', B)).toBe(2)
    // 답 없는 올리기: 1초마다 글을 바꿔도 처음 올린 때부터 1.5초가 지나면 갈아 끼움
    let made2 = 0, clock2 = 0; const d = new JsBoxClient(() => { made2++; return fakeWorker({ dead: () => made2 === 1 }) }, () => clock2, () => {})
    for (let k = 0; k < 3; k++) { d.send('n', `function step(){ return ${k} }`, 0, 0, 0.016); await turn(); clock2 += 1000 }
    expect(made2).toBe(2)
    const bad = new JsBoxClient(() => ({ onmessage: null, onerror: null, terminate() {}, postMessage() { throw new Error('clone') } }))
    bad.send('n', A, 0, 0, 0.016); expect(bad.state('n')).toMatchObject({ status: 'unavailable' }); expect(bad.read('n', A)).toBe(0)
    c.dispose(); d.dispose()
  })
  it('올리기에서 답이 없어도(처음 돌릴 때 끊을 수 없는 긴 일) 갈아 끼우고 세운다', async () => {
    let made = 0, clock = 0
    const c = new JsBoxClient(() => { made++; return fakeWorker({ dead: () => made === 1 }) }, () => clock, () => {}), src = 'function step(x){ return x + 1 }'
    c.approve(src); await lap(c, 'n', src); expect(c.state('n')).toMatchObject({ status: 'loading' })
    clock += 2000; await lap(c, 'n', src); expect(made).toBe(2); expect(c.state('n')).toMatchObject({ status: 'halted', value: 0 })
    c.retry('n'); await lap(c, 'n', src); await lap(c, 'n', src); expect(c.read('n', src)).toBe(2)
    c.dispose()
  })
  it('스레드를 못 띄우면 "쓸 수 없음"(값 0) · 돌다가 스레드가 죽어도(onerror) 끝내고 장부를 비움 — 앱은 계속 돈다', async () => {
    const c = new JsBoxClient(() => { throw new Error('no worker') })
    c.send('n', JS_BOX_START, 1, 0, 0.016); expect(c.read('n', JS_BOX_START)).toBe(0); expect(c.state('n')).toMatchObject({ status: 'unavailable', value: 0 })
    let w!: ReturnType<typeof fakeWorker>; const d = new JsBoxClient(() => (w = fakeWorker()))
    await lap(d, 'n', JS_BOX_START); await lap(d, 'n', JS_BOX_START); expect(d.read('n', JS_BOX_START)).toBeGreaterThan(0)
    w.onerror?.(new Error('boom')); expect(w.terminated).toBe(true); expect(d.read('n', JS_BOX_START)).toBe(0); expect(d.state('n')).toMatchObject({ status: 'unavailable' })
    await lap(d, 'n', JS_BOX_START); expect(d.state('n')).toMatchObject({ status: 'unavailable' }) // 다시 띄우려 들지 않음(되풀이 없음)
  })
})

describe('내보내기용 상자(JS-BOX-WAV-01) = 화면의 상자와 같은 값', () => {
  // 상태가 있고 입력·시간·dt를 다 쓰는 글(난수·Date 없음): 한 극 저역 필터 + 넘으면 접기 + 걸음 수
  const CODE = 'let y = 0, n = 0\nfunction step(x, t, dt) { n++; y += (x * 3 + Math.sin(t * 5) - y) * Math.min(1, dt * 12); if (y > 0.6) y -= 0.9; return y + (n % 7 === 0 ? 0.01 : 0) }'
  const JS = 'node-js-w', PROBE = 'node-probe-w'
  const project = (src = CODE) => { const r = executeTransaction({ document: firstArtworkProject(), revision: 0 }, { id: 'x', label: 't', origin: 'user', ops: [
    { type: 'node.add', args: { node: jsBoxNode(JS, src), position: { x: 0, y: 700 } } }, { type: 'node.add', args: { node: exprNode(PROBE, 'p = p * 0.5 + x; p'), position: { x: 200, y: 700 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-in', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: JS, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-out', source: { nodeId: JS, portId: 'out' }, target: { nodeId: PROBE, portId: 'in' } } } }] as Op[] }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
  it('같은 작품·같은 바퀴 간격이면, 화면용 손잡이(답이 제때 올 때)와 내보내기용 상자가 바퀴마다 같은 값을 낸다 — 자유 코드 값도 그 아래 상태 식도(120바퀴, 비트까지)', async () => {
    const p = project(), dt = 1 / 30
    const live = new JsBoxClient(() => fakeWorker()), bookA = new SimLive(); live.approve(CODE); bookA.jsBox = live
    const off = new JsBoxOffline(() => fakeWorker(), (s) => s === CODE), bookB = new SimLive(); bookB.jsBox = off
    const a: number[][] = [], b: number[][] = []
    for (let k = 0; k < 120; k++) {
      const t = (k + 1) * dt
      const la = bookA.step(p, t, dt); a.push([la.get(JS)!, la.get(PROBE)!]); await turn(); await turn() // 화면: 답이 다음 바퀴 전에 옴
      const lb = bookB.step(p, t, dt); b.push([lb.get(JS)!, lb.get(PROBE)!]); await off.settle()
    }
    expect(b).toEqual(a)
    expect(new Set(b.map((v) => v[0])).size).toBeGreaterThan(60); expect(Math.max(...b.map((v) => Math.abs(v[0]!)))).toBeGreaterThan(0.2) // 진짜로 움직이는 값(0이 아님)
    expect(off.report()).toEqual({ used: [JS], blocked: [], failed: [] })
    live.dispose(); off.dispose()
  })
  it('검토가 찾은 것: 내보내는 도중에 다시 막으면 그 바퀴부터 0(걸음도 더 안 보냄) · 답을 기다리는 사이 막혀도 그 답은 안 씀 · 닫으면 기다리던 것이 풀림 · 겹쳐 불러도 차례로 · 답에 없는 노드·던진 걸음은 0이고 적힘', async () => {
    const p = project(); let ok = true, w!: ReturnType<typeof fakeWorker>
    const off = new JsBoxOffline(() => (w = fakeWorker()), () => ok, 300), book = new SimLive(); book.jsBox = off
    const lapOff = async (k: number) => { const v = book.step(p, (k + 1) / 30, 1 / 30).get(JS)!; await off.settle(); return v }
    let moved = 0; for (let k = 0; k < 8; k++) moved = Math.max(moved, Math.abs(await lapOff(k))); expect(moved).toBeGreaterThan(0)
    const steps = () => w.sent.filter((m) => (m as { type: string }).type === 'step').length, before = steps()
    ok = false; expect(off.read(JS, CODE)).toBe(0) // 막은 그 자리에서
    for (let k = 8; k < 12; k++) expect(await lapOff(k)).toBe(0)
    expect(steps()).toBe(before); expect(off.report()).toMatchObject({ used: [], blocked: [JS] })
    off.dispose()
    // 올리는 답을 기다리는 사이 막힘 → 그 글은 안 씀
    const hold: unknown[] = []; let ok2 = true, w2!: ReturnType<typeof fakeWorker>
    const off2 = new JsBoxOffline(() => (w2 = fakeWorker({ hold })), () => ok2, 2000)
    off2.send('n', CODE, 1, 0, 1 / 30); const s1 = off2.settle(); await turn(); ok2 = false; for (const m of hold.splice(0)) w2.onmessage?.({ data: m }); await s1
    expect(off2.read('n', CODE)).toBe(0); expect(off2.report()).toMatchObject({ used: [], blocked: ['n'] }); off2.dispose()
    // 닫으면 기다리던 settle이 끝난다(영영 멈추지 않음)
    const off3 = new JsBoxOffline(() => fakeWorker({ dead: () => true }), () => true, 60_000)
    off3.send('n', CODE, 1, 0, 1 / 30); const s3 = off3.settle(); await turn(); off3.dispose(); await s3; expect(off3.read('n', CODE)).toBe(0)
    // 겹쳐 불러도 차례로(답이 뒤섞이지 않음)
    const off4 = new JsBoxOffline(() => fakeWorker(), () => true, 2000), src4 = 'let n = 0\nfunction step(){ return ++n }'
    off4.send('n', src4, 0, 0, 1 / 30); const a4 = off4.settle(); off4.send('n', src4, 0, 0, 1 / 30); const b4 = off4.settle(); off4.send('n', src4, 0, 0, 1 / 30); await Promise.all([a4, b4, off4.settle()])
    expect(off4.read('n', src4)).toBe(0) // 겹친 셋은 차례로 돌되 입력은 가장 최근 것 하나로 모임 → 첫 차례가 올리기만 함(걸음 없음)
    for (let k = 0; k < 2; k++) { off4.send('n', src4, 0, 0, 1 / 30); await off4.settle() }
    expect(off4.read('n', src4)).toBe(2); off4.dispose()
    // 던진 걸음은 0이고 적힘(다음 걸음은 다시 돎) · 답에 그 노드가 없으면 앞 값을 남기지 않음
    const thr = 'let n = 0\nfunction step(){ n++; if (n === 2) throw new Error("둘째"); return n }', off5 = new JsBoxOffline(() => fakeWorker(), () => true, 2000), seen: number[] = []
    for (let k = 0; k < 5; k++) { seen.push(off5.read('n', thr)); off5.send('n', thr, 0, 0, 1 / 30); await off5.settle() }
    expect(seen).toEqual([0, 0, 1, 0, 3]); expect(off5.report()).toMatchObject({ used: [], failed: [{ id: 'n', why: expect.stringContaining('둘째') }] }); off5.dispose()
    const hold6: unknown[] = []; let w6!: ReturnType<typeof fakeWorker>
    const off6 = new JsBoxOffline(() => (w6 = fakeWorker({ hold: hold6 })), () => true, 2000), flush6 = (edit?: (m: { type: string; items?: unknown[] }) => void) => { for (const m of hold6.splice(0)) { edit?.(m as never); w6.onmessage?.({ data: m }) } }
    const lap6 = async (edit?: (m: { type: string; items?: unknown[] }) => void) => { off6.send('n', 'function step(){ return 5 }', 0, 0, 1 / 30); const s = off6.settle(); await turn(); await turn(); flush6(edit); await s }
    await lap6(); await lap6(); expect(off6.read('n', 'function step(){ return 5 }')).toBe(5)
    await lap6((m) => { if (m.type === 'values') m.items = [] }); expect(off6.read('n', 'function step(){ return 5 }')).toBe(0); expect(off6.report().failed).toHaveLength(1); off6.dispose()
  })
  it('안 본 글은 내보내기에서도 0이고 그렇게 적힌다(확인 절차 그대로) · 끝없는 반복은 세워 0 · 틀린 글 0 · 스레드를 못 띄워도 내보내기는 끝남', async () => {
    const run = async (src: string, ok: boolean, make: () => ReturnType<typeof fakeWorker> = () => fakeWorker(), stall = 300) => {
      const p = project(src), off = new JsBoxOffline(make, () => ok, stall), book = new SimLive(), out: number[] = []; book.jsBox = off
      for (let k = 0; k < 6; k++) { out.push(book.step(p, (k + 1) / 30, 1 / 30).get(JS)!); await off.settle() }
      const rep = off.report(); off.dispose(); return { out, rep }
    }
    const blocked = await run(CODE, false); expect(blocked.out.every((v) => v === 0)).toBe(true); expect(blocked.rep).toEqual({ used: [], blocked: [JS], failed: [] })
    const spin = await run('function step(){ for(;;){} }', true); expect(spin.out.every((v) => v === 0)).toBe(true); expect(spin.rep.failed.map((f) => f.id)).toEqual([JS]); expect(spin.rep.used).toEqual([])
    const bad = await run('function step( {', true); expect(bad.out.every((v) => v === 0)).toBe(true); expect(bad.rep.failed).toHaveLength(1)
    const none = await run(CODE, true, () => { throw new Error('no worker') }); expect(none.out.every((v) => v === 0)).toBe(true)
    const mute = await run(CODE, true, () => fakeWorker({ dead: () => true }), 60); expect(mute.out.every((v) => v === 0)).toBe(true); expect(mute.rep.failed.map((f) => f.id)).toEqual([JS]) // 답 없는 상자: 기다리다 세우고 0
  })
})
