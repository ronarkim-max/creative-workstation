/**
 * JS-BOX-01(ADR-02 ③ · 사용자 승인 2026-11-13 "새 패키지(자유 JS 상자)"): 자유 자바스크립트를 QuickJS(WebAssembly 안의 따로 된 JS 엔진) 안에서만 돌린다.
 * 이 파일은 상자의 알맹이 — Worker 안에서 쓰고, 시험은 Node에서 같은 알맹이를 그대로 돌린다.
 * 약속: 상자 안에는 바깥 기능이 하나도 없다(fetch·파일·DOM·타이머 없음 — 넣어 준 적이 없음) · 노드마다 따로 된 엔진(서로 못 봄) · 기억 상한 · 걸음마다 시간 상한 ·
 * 나오는 것은 숫자 하나뿐(숫자가 아니면 0). 소리 샘플마다가 아니라 조절값(한 바퀴에 한 번)용이다.
 * 코드 모양: 글 전체를 한 번 돌린 뒤, 그 글이 만든 `step(x, t, dt)`를 바퀴마다 부른다. 상태는 글 안의 변수에.
 */
import type { QuickJSContext, QuickJSHandle, QuickJSRuntime, QuickJSWASMModule } from 'quickjs-emscripten-core'

import { JS_BOX } from '../model/js-box.ts'
export type BoxLoad = { ok: true } | { ok: false; error: string }
export type BoxStep = { ok: true; value: number; bad: boolean } | { ok: false; error: string; halted: boolean }
interface Slot { rt: QuickJSRuntime; vm: QuickJSContext; fn: QuickJSHandle; halted: string | null }

const short = (s: unknown) => String(s).replace(/\s+/g, ' ').slice(0, 200)
export function createBox(Q: QuickJSWASMModule, now: () => number = () => performance.now()) {
  const slots = new Map<string, Slot>()
  let deadline = 0
  const free = (id: string) => { const s = slots.get(id); if (!s) return; slots.delete(id); try { s.fn.dispose(); s.vm.dispose(); s.rt.dispose() } catch { /* 엔진이 이미 망가졌으면 버려 둠(Worker째 갈아 끼움) */ } }
  const failure = (vm: QuickJSContext, h: QuickJSHandle): string => { let m: unknown; try { m = vm.dump(h) } catch { m = '알 수 없는 오류' } h.dispose(); return short(m && typeof m === 'object' && 'message' in m ? (m as { message: unknown }).message : m) }
  return {
    load(id: string, source: string): BoxLoad {
      free(id)
      if (typeof source !== 'string' || source.length > JS_BOX.maxSource) return { ok: false, error: `코드가 너무 길어요(${JS_BOX.maxSource}자까지)` }
      if (slots.size >= JS_BOX.maxNodes) return { ok: false, error: `자유 코드 노드는 한 번에 ${JS_BOX.maxNodes}개까지 돌아요` }
      const rt = Q.newRuntime(); rt.setMemoryLimit(JS_BOX.memory); rt.setMaxStackSize(JS_BOX.stack); rt.setInterruptHandler(() => now() > deadline)
      const vm = rt.newContext()
      const bail = (error: string): BoxLoad => { try { vm.dispose(); rt.dispose() } catch { /* 위와 같음 */ } return { ok: false, error } }
      deadline = now() + JS_BOX.loadMs
      const r = vm.evalCode(source, 'box.js', { type: 'global', strict: true })
      if (r.error) { const e = failure(vm, r.error); return bail(now() > deadline || /interrupted/i.test(e) ? `처음 돌리는 데 너무 오래 걸려요(${JS_BOX.loadMs}ms까지)` : e) }
      r.value.dispose()
      // `const step = (x) => …`처럼 쓴 것도 찾도록 이름으로 읽는다(전역 속성만 보면 const·let은 안 보임)
      const got = vm.evalCode('typeof step === "function" ? step : undefined', 'box-step.js', { type: 'global' })
      if (got.error) return bail(failure(vm, got.error))
      const fn = got.value
      if (vm.typeof(fn) !== 'function') { fn.dispose(); return bail('step(x, t, dt) 함수가 없어요 — 예) function step(x, t, dt) { return x }') }
      slots.set(id, { rt, vm, fn, halted: null })
      return { ok: true }
    },
    step(id: string, x: number, t: number, dt: number): BoxStep {
      const s = slots.get(id)
      if (!s) return { ok: false, error: '올려진 코드가 없어요', halted: true }
      if (s.halted) return { ok: false, error: s.halted, halted: true }
      const { vm } = s, args = [x, t, dt].map((v) => vm.newNumber(Number.isFinite(v) ? v : 0))
      deadline = now() + JS_BOX.stepMs
      const r = vm.callFunction(s.fn, vm.undefined, ...args)
      for (const a of args) a.dispose()
      if (r.error) {
        const error = failure(vm, r.error)
        // 시간 상한에 걸리거나 기억이 넘치면 그 코드는 세운다(바퀴마다 20ms씩 멈추지 않게) — 글을 고치면 다시 돎
        if (now() > deadline || /interrupted|out of memory|stack overflow/i.test(error)) { s.halted = now() > deadline || /interrupted/i.test(error) ? `너무 오래 걸려서 세웠어요(한 걸음 ${JS_BOX.stepMs}ms까지)` : `세웠어요 — ${error}`; return { ok: false, error: s.halted, halted: true } }
        return { ok: false, error, halted: false }
      }
      const raw = vm.typeof(r.value) === 'number' ? vm.getNumber(r.value) : NaN
      r.value.dispose()
      if (!Number.isFinite(raw)) return { ok: true, value: 0, bad: true }
      return { ok: true, value: Math.max(-JS_BOX.limit, Math.min(JS_BOX.limit, raw)), bad: false }
    },
    drop: free,
    has: (id: string) => slots.has(id),
    size: () => slots.size,
    dispose() { for (const id of [...slots.keys()]) free(id) },
  }
}
export type JsBox = ReturnType<typeof createBox>

const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
/** 상자 스레드가 받는 말 하나를 처리(모양이 틀리면 조용히 버림). Worker와 시험이 같은 함수를 쓴다 */
export function handleBoxMessage(box: JsBox, m: unknown, post: (m: unknown) => void, now: () => number = () => performance.now()): void {
  if (!m || typeof m !== 'object') return
  const d = m as { type?: unknown; id?: unknown; source?: unknown; seq?: unknown; items?: unknown }
  if (d.type === 'load' && text(d.id, 200) && text(d.source, JS_BOX.maxSource)) { const r = box.load(d.id, d.source); post({ type: 'loaded', id: d.id, ok: r.ok, ...(r.ok ? {} : { error: r.error }) }); return }
  if (d.type === 'drop' && text(d.id, 200)) { box.drop(d.id); return }
  if (d.type === 'step' && typeof d.seq === 'number' && Array.isArray(d.items) && d.items.length <= JS_BOX.maxNodes) {
    const out: unknown[] = []
    for (const it of d.items as { id?: unknown; x?: unknown; t?: unknown; dt?: unknown }[]) {
      if (!it || !text(it.id, 200) || typeof it.x !== 'number' || typeof it.t !== 'number' || typeof it.dt !== 'number') continue
      const t0 = now(), r = box.step(it.id, it.x, it.t, it.dt)
      out.push({ id: it.id, ms: now() - t0, ...(r.ok ? { value: r.value, bad: r.bad } : { error: r.error, halted: r.halted }) })
    }
    post({ type: 'values', seq: d.seq, items: out })
  }
}
