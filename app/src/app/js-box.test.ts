// @vitest-environment node
/**
 * JS-BOX-01 등급: unit(Node에서 진짜 QuickJS — 브라우저 Worker·CSP는 e2e가 봄).
 * 상자의 약속: 바깥 기능 없음 · 노드끼리 서로 못 봄 · 시간/기억/깊이 상한 · 숫자만 나옴 · 두 단계(검증 전에는 0만 나감) · 답 없는 상자는 갈아 끼움.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { newQuickJSWASMModuleFromVariant, type QuickJSWASMModule } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { createBox, handleBoxMessage } from './js-box-core.ts'
import { JsBoxClient } from './js-box-client.ts'
import { JS_BOX, JS_BOX_START, jsSourceKey } from '../model/js-box.ts'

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
    for (const m of [null, 1, {}, { type: 'load', id: 1, source: 'x' }, { type: 'load', id: 'a', source: 5 }, { type: 'step', seq: 'x', items: [] }, { type: 'step', seq: 1, items: new Array(JS_BOX.maxNodes + 1).fill({ id: 'a', x: 0, t: 0, dt: 0 }) }, { type: 'eval', code: '1' }]) handleBoxMessage(b, m, post)
    expect(got).toEqual([])
    handleBoxMessage(b, { type: 'load', id: 'a', source: 'function step(x){ return x }' }, post); handleBoxMessage(b, { type: 'step', seq: 7, items: [{ id: 'a', x: 2, t: 0, dt: 0 }, { id: 'a', x: 'no', t: 0, dt: 0 }] }, post)
    expect(got[0]).toEqual({ type: 'loaded', id: 'a', ok: true }); expect(got[1]).toMatchObject({ type: 'values', seq: 7, items: [{ id: 'a', value: 2, bad: false }] })
    b.dispose()
  })
})

/** 가짜 스레드: 진짜 알맹이를 같은 말로 부르되 답은 다음 틱에(메인 쪽 손잡이의 "한 바퀴 늦게"를 그대로) */
function fakeWorker(opts: { dead?: () => boolean } = {}) {
  const box = createBox(Q)
  const w = { onmessage: null as ((e: { data: unknown }) => void) | null, onerror: null as ((e: unknown) => void) | null, terminated: false,
    postMessage(m: unknown) { if (w.terminated || opts.dead?.()) return; queueMicrotask(() => handleBoxMessage(box, structuredClone(m), (o) => { if (!w.terminated) w.onmessage?.({ data: structuredClone(o) }) })) },
    terminate() { w.terminated = true; box.dispose() } }
  return w
}
const turn = () => new Promise<void>((r) => setTimeout(r, 0))

describe('메인 쪽 손잡이(두 단계 · 한 바퀴 늦게 · 갈아 끼우기)', () => {
  it('검증 전(사람이 안 본 글): 상자 안에서는 돌아 raw가 보이지만 나가는 값은 0 → 사람이 누르면 나감 → 글이 바뀌면 다시 0', async () => {
    const c = new JsBoxClient(() => fakeWorker()), src = 'function step(x){ return x + 0.25 }'
    expect(c.value('n', src, 1, 0, 0.016)).toBe(0); await turn()
    expect(c.value('n', src, 1, 0.016, 0.016)).toBe(0); await turn()
    expect(c.state('n')).toMatchObject({ status: 'running', approved: false, raw: 1.25, value: 0 })
    c.approve(src); c.value('n', src, 2, 0.032, 0.016); await turn()
    expect(c.value('n', src, 2, 0.048, 0.016)).toBe(2.25); expect(c.state('n')).toMatchObject({ approved: true, value: 2.25 })
    const other = 'function step(x){ return 9 }'
    expect(c.value('n', other, 2, 0.064, 0.016)).toBe(0); await turn(); c.value('n', other, 2, 0.08, 0.016); await turn()
    expect(c.value('n', other, 2, 0.1, 0.016)).toBe(0); expect(c.state('n')).toMatchObject({ approved: false, raw: 9, value: 0 })
    c.revoke(src); expect(c.isApproved(src)).toBe(false)
    c.dispose()
  })
  it('새 노드의 처음 글은 앱 자신의 글이라 바로 나간다 · 지문은 글이 한 글자만 달라도 다르다', async () => {
    const c = new JsBoxClient(() => fakeWorker())
    c.value('n', JS_BOX_START, 1, 0, 0.016); await turn(); c.value('n', JS_BOX_START, 1, 0.016, 0.016); await turn()
    expect(c.value('n', JS_BOX_START, 1, 0.032, 0.016)).toBeGreaterThan(0)
    expect(jsSourceKey(JS_BOX_START)).not.toBe(jsSourceKey(`${JS_BOX_START} `)); expect(c.isApproved(`${JS_BOX_START} `)).toBe(false)
    c.dispose()
  })
  it('틀린 글은 오류 상태(값 0) · 끝없는 반복은 세움(halted) · 그래프에서 빠진 노드는 상자에서 내림', async () => {
    const c = new JsBoxClient(() => fakeWorker()), bad = 'function step( {', spin = 'function step(){ for(;;){} }'
    c.approve(bad); c.approve(spin)
    c.value('a', bad, 0, 0, 0.016); await turn(); expect(c.state('a')).toMatchObject({ status: 'error', value: 0 })
    c.value('b', spin, 0, 0, 0.016); await turn(); c.value('b', spin, 0, 0.016, 0.016); await turn(); await turn()
    expect(c.state('b')).toMatchObject({ status: 'halted', value: 0 }); expect(c.value('b', spin, 0, 0.03, 0.016)).toBe(0)
    await turn(); expect(c.state('a')).toBeUndefined() // 'a'는 지난 바퀴에 안 불림 → 내려감
    c.dispose()
  })
  it('상자가 답이 없으면(끊을 수 없는 긴 일) 스레드를 갈아 끼우고 그 코드는 세운다 — 다른 글은 새 상자에서 다시 돎', async () => {
    let dead = false, made = 0, clock = 0
    const c = new JsBoxClient(() => { made++; return fakeWorker({ dead: () => dead && made === 1 }) }, () => clock), src = 'function step(x){ return x }'
    c.approve(src); c.value('n', src, 1, 0, 0.016); await turn(); c.value('n', src, 1, 0, 0.016); await turn()
    dead = true; c.value('n', src, 1, 0, 0.016); await turn() // 보냈지만 답이 안 옴
    clock += 500; c.value('n', src, 1, 0, 0.016); await turn(); expect(made).toBe(1) // 아직 기다림
    clock += 2000; c.value('n', src, 1, 0, 0.016); await turn(); expect(made).toBe(2)
    expect(c.state('n')).toMatchObject({ status: 'halted', value: 0 })
    const fixed = 'function step(x){ return x * 3 }'; c.approve(fixed)
    c.value('n', fixed, 1, 0, 0.016); await turn(); c.value('n', fixed, 1, 0, 0.016); await turn()
    expect(c.value('n', fixed, 1, 0, 0.016)).toBe(3)
    c.dispose()
  })
  it('스레드를 못 띄우면 "쓸 수 없음"(값 0) — 앱은 계속 돈다', () => {
    const c = new JsBoxClient(() => { throw new Error('no worker') })
    expect(c.value('n', JS_BOX_START, 1, 0, 0.016)).toBe(0); expect(c.state('n')).toMatchObject({ status: 'unavailable', value: 0 })
  })
})
