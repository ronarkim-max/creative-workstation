/**
 * ROUTE-UNDO-VALUE-01(사용자 2026-11-09 14:3x "켜기 전 값으로"): 잇기(TD → Blender)를 실행 취소·지우면 받는 자리를 켜기 전 값으로 한 번(CAS).
 * 등급: unit — 가짜 Blender(그 다리와 같은 expect 비교·같은 거절 문구) + 진짜 거래 층(ExternalTxStore, 앱 쪽 CAS 포함) + 진짜 구조 보관소.
 * 진짜 TCP·진짜 Blender 다리 스크립트는 desktop 시험(route-undo-value.test.cjs), 실제 Blender는 real-app 대기.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import type { LinkRoute } from '../model/types.ts'
import type { ExternalResult } from './connections.ts'
import { structureStores, type TdStructure } from '../loop/td-structure.ts'
import { ExternalTxStore } from './external-tx.ts'
import { RouteUndo, type BlenderEdit, type RestoreOutcome } from './route-undo.ts'

const PATH = '/CW_Probe', PAR = 'location_x'
const later = (ms: number) => new Promise((r) => setTimeout(r, ms))
const snap = (value: number | undefined, at: number, path = PATH): void => {
  const s: TdStructure = { v: 1, root: '/', ops: [{ path, name: 'CW_Probe', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: value === undefined ? [] : [{ name: PAR, label: 'Location X', value, mode: 'constant' }] }] }
  structureStores.blender.set(s, at)
}
const route = (id: string, on = true, to = { path: PATH, par: PAR, label: 'CW_Probe Location X' }): LinkRoute => ({ id, from: { path: '/project1/lfo1', chan: 'chan1' }, to, inMin: 0, inMax: 1, outMin: 0, outMax: 10, round: false, on })

/** 가짜 Blender: 값 하나 + 다리와 같은 expect 비교(1e-6)·같은 거절 문구 */
function fakeBlender(start = 3) {
  const st = { value: start, calls: [] as BlenderEdit[], answer: 'applied' as 'applied' | 'unknown' | 'not-connected' | 'refuse' }
  const send = async (e: BlenderEdit): Promise<ExternalResult> => {
    st.calls.push(e)
    if (st.answer === 'not-connected') return { status: 'not-connected' }
    if (st.answer === 'refuse') return { status: 'rejected', detail: 'Blender: out of range' }
    if (Math.abs(st.value - (e.expect as number)) > 1e-6 * Math.max(1, Math.abs(e.expect as number))) return { status: 'rejected', detail: `changed in Blender since the app saw it (now ${st.value}); not overwritten` }
    st.value = e.value as number
    return st.answer === 'unknown' ? { status: 'unknown', detail: 'no answer in 3 s' } : { status: 'applied' }
  }
  return { st, send }
}
function setup(start = 3) {
  const b = fakeBlender(start), notes: string[] = [], tx = new ExternalTxStore(() => null, 'run-test')
  const u = new RouteUndo({
    snapshot: () => { const s = structureStores.blender.get(); return s ? { at: s.at, ops: s.structure.ops } : null },
    subscribeSnapshot: (f) => structureStores.blender.subscribe(f),
    send: b.send, tx, notice: (t) => notes.push(t), touch: () => undefined, now: () => Date.now(),
    settleMs: 20, readyTimeoutMs: 80, followMs: 2000,
  })
  const owner = {}
  /** 잇기가 값 하나를 Blender에 보냄(빠른 길) — Blender가 받아 적용, 구조도 그 뒤에 옴 */
  const stream = async (r: LinkRoute, v: number, applied = true) => { u.driving(r); u.sent(r, v); if (applied) b.st.value = v; await later(25); snap(b.st.value, Date.now()) }
  return { b, notes, tx, u, owner, stream }
}
const one = async (p: Promise<RestoreOutcome>[]) => { expect(p).toHaveLength(1); return p[0]! }
beforeEach(() => { structureStores.blender.set(null) })

describe('ROUTE-UNDO-VALUE-01 잇기 실행 취소·지우기 = 켜기 전 값으로(CAS)', () => {
  it('켜기 전 값 기억 → 잇기 실행 취소·지우기 때 한 번 되돌림 · Blender가 적용했다고 답해야 되돌린 것 · 거래 committed', async () => {
    const { b, notes, tx, u, owner, stream } = setup(3)
    snap(3, Date.now() - 500) // 잇기를 켜기 전 앱이 받은 Blender 구조: 3
    const r = route('r1')
    u.routesChanged(owner, [r])
    await stream(r, 5); await stream(r, 41543)
    expect(u.remembered(r)).toEqual({ before: 3 })
    const out = await one(u.routesChanged(owner, [])) // 실행 취소(또는 지우기) = 작품에서 잇기가 없어짐
    expect(out).toEqual({ kind: 'restored', value: 3 })
    expect(b.st.value).toBe(3)
    expect(b.st.calls).toEqual([{ path: PATH, par: PAR, value: 3, confirm: true, expect: 41543 }]) // 사람 한 번 쓰기와 같은 길(confirm + expect)
    expect(tx.all().at(-1)!.phase).toBe('committed')
    expect(notes.at(-1)).toContain('켜기 전 값 3(으)로 되돌렸어요'); expect(notes.at(-1)).toContain('적용했다고 답')
  })

  it('사람이 그 뒤 Blender에서 바꾼 값은 덮지 않음 — 앱이 받은 구조로 막음(보내지 않음) · 그 프로그램이 막음(expect) 둘 다, 이유를 보임', async () => {
    // ① 앱이 받은 구조가 사람이 바꾼 값을 보임 → 보내지 않음
    {
      const { b, notes, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r])
      await stream(r, 7)
      b.st.value = 100; snap(100, Date.now() + 5) // 사람이 Blender에서 100으로
      const out = await one(u.routesChanged(owner, []))
      expect(out.kind).toBe('kept'); expect(out).toMatchObject({ why: 'human-changed' })
      expect(b.st.calls).toEqual([]); expect(b.st.value).toBe(100)
      expect(notes.at(-1)).toContain('덮지 않았어요'); expect(notes.at(-1)).toContain('켜기 전 값은 3')
    }
    // ② 앱이 받은 구조는 아직 잇기 값(사람 변경이 구조보다 빠름) → Blender가 적용 순간 expect로 거절
    {
      const { b, notes, tx, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r2'); u.routesChanged(owner, [r])
      await stream(r, 7)
      b.st.value = 100 // 사람이 바꿨지만 구조는 아직 7
      const out = await one(u.routesChanged(owner, []))
      expect(out).toMatchObject({ kind: 'kept', why: 'human-changed', now: '100' })
      expect(b.st.calls).toHaveLength(1); expect(b.st.value).toBe(100)
      expect(tx.info(tx.all().at(-1)!.id)?.conflict).toBe(true)
      expect(notes.at(-1)).toContain('지금 100')
    }
  })

  it('답 없음: 되돌린 것으로 치지 않음("확인 안 됨") → 다음 구조 관찰로 정리되면 한 번 알림', async () => {
    const { b, notes, tx, u, owner, stream } = setup(3)
    snap(3, Date.now() - 500)
    const r = route('r1'); u.routesChanged(owner, [r])
    await stream(r, 9)
    b.st.answer = 'unknown'
    const out = await one(u.routesChanged(owner, []))
    expect(out.kind).toBe('unconfirmed')
    const id = (out as { txId?: string }).txId!
    expect(tx.get(id)!.phase).toBe('unconfirmed')
    expect(notes.at(-1)).toContain('답을 못 받았어요'); expect(notes.at(-1)).toContain('되돌린 것으로 치지 않고')
    // 다음 구조: 켜기 전 값이 보임 → committed, 알림
    tx.observe('blender', [{ path: PATH, pars: [{ name: PAR, value: 3 }] }])
    expect(tx.get(id)!.phase).toBe('committed')
    expect(notes.at(-1)).toContain('확인: Blender CW_Probe Location X이(가) 켜기 전 값 3(으)로 되돌려져 있어요')
  })

  it('다시 실행(redo)하면 다시 잇기 — 켜기 전 값은 그대로 기억 · 그 사이 사람이 바꾼 값은 새 "켜기 전 값"', async () => {
    const { b, u, owner, stream } = setup(3)
    snap(3, Date.now() - 500)
    const r = route('r1'); u.routesChanged(owner, [r])
    await stream(r, 8)
    expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'restored', value: 3 })
    snap(3, Date.now() + 30)
    // 다시 실행: 잇기가 돌아와 다시 보냄
    expect(u.routesChanged(owner, [r])).toEqual([])
    await later(30)
    await stream(r, 6)
    expect(u.remembered(r)).toEqual({ before: 3 })
    expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'restored', value: 3 })
    // 되돌린 뒤 사람이 Blender에서 12로 → 다시 실행 → 다시 실행 취소면 12로 돌아감(사람 값 보존)
    await later(30); b.st.value = 12; snap(12, Date.now())
    u.routesChanged(owner, [r]); await stream(r, 4)
    expect(u.remembered(r)).toEqual({ before: 12 })
    expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'restored', value: 12 })
    expect(b.st.value).toBe(12)
  })

  it('"끄기"만 하면 값은 그대로(아무것도 안 보냄) · 끈 뒤 지우면 되돌림', async () => {
    const { b, u, owner, stream } = setup(3)
    snap(3, Date.now() - 500)
    const r = route('r1'); u.routesChanged(owner, [r])
    await stream(r, 8)
    expect(u.routesChanged(owner, [{ ...r, on: false }])).toEqual([])
    expect(u.routesChanged(owner, [{ ...r, on: false, outMax: 20 }])).toEqual([]) // 범위만 바꿈도 그대로
    await later(30)
    expect(b.st.calls).toEqual([]); expect(b.st.value).toBe(8)
    expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'restored', value: 3 })
  })

  it('보내지 않는 경우: 작품을 바꿔 엶 · 같은 자리에 다른 켜진 잇기 · 보낸 적 없음 · 켜기 전 값 모름 · Blender 연결 없음(나중에 몰래 안 보냄)', async () => {
    // 작품을 바꿔 열기(파일 열기·버전 오가기) = 잇기를 없앤 행동이 아님
    {
      const { b, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r]); await stream(r, 8)
      expect(u.routesChanged({}, [])).toEqual([])
      await later(30); expect(b.st.calls).toEqual([])
    }
    // 같은 자리에 다른 켜진 잇기
    {
      const { b, notes, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r1 = route('r1'), r2 = route('r2'); u.routesChanged(owner, [r1, r2]); await stream(r1, 8); await stream(r2, 9)
      expect(await one(u.routesChanged(owner, [r2]))).toEqual({ kind: 'kept', why: 'still-driven' })
      expect(notes.at(-1)).toContain('다른 켜진 잇기')
      expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'restored', value: 3 }) // 마지막 잇기가 없어질 때
      expect(b.st.calls).toHaveLength(1)
    }
    // 보낸 적 없는 잇기는 이 자리와 무관(driving 전)
    {
      const { b, u, owner } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r])
      expect(u.routesChanged(owner, [])).toEqual([])
      expect(b.st.calls).toEqual([])
    }
    // 켜기 전 값 모름(잇기를 켤 때 구조에 그 값이 없었음)
    {
      const { b, notes, u, owner, stream } = setup(3)
      snap(undefined, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r]); await stream(r, 8)
      expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'no-before' })
      expect(b.st.calls).toEqual([]); expect(notes.at(-1)).toContain('켜기 전 값을 몰라')
    }
    // Blender 연결 없음
    {
      const { b, notes, tx, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r]); await stream(r, 8)
      b.st.answer = 'not-connected'
      expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'not-connected' })
      expect(tx.all().at(-1)!.phase).toBe('failed'); expect(notes.at(-1)).toContain('나중에 몰래 보내지 않아요')
      b.st.answer = 'applied'; snap(8, Date.now() + 50); await later(60)
      expect(b.st.calls).toHaveLength(1) // 다시 연결돼도 다시 안 보냄
    }
  })

  it('받는 자리를 바꾸면 옛 자리를 되돌림 · 거절은 거절로 · 마지막 값을 Blender가 거절했어도 잇기가 넣은 값이면 되돌림 · 구조가 늦으면 정직하게 멈춤', async () => {
    // 받는 자리 바꾸기(잇기 고치기)
    {
      const { b, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r]); await stream(r, 8)
      expect(await one(u.routesChanged(owner, [{ ...r, to: { path: '/Other', par: 'scale_x', label: 'Other' } }]))).toEqual({ kind: 'restored', value: 3 })
      expect(b.st.value).toBe(3)
    }
    // 거절(범위 밖 등)
    {
      const { b, notes, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r]); await stream(r, 8)
      b.st.answer = 'refuse'
      expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'failed', why: 'Blender: out of range' })
      expect(notes.at(-1)).toContain('거절했어요')
    }
    // 마지막 잇기 값(99)을 Blender가 거절해 값은 그 앞 잇기 값(8) — 그래도 "잇기가 넣은 값"이라 되돌림
    {
      const { b, u, owner, stream } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r]); await stream(r, 8); await stream(r, 99, false)
      expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'restored', value: 3 })
      expect(b.st.calls[0]).toMatchObject({ value: 3, expect: 8 })
    }
    // 구조가 늦게 와 잇기 마지막 값을 아직 안 보임 → 앱이 확인할 수 없어 되돌리지 않음(사람 변경이라 거짓말하지 않음)
    {
      const { b, notes, u, owner } = setup(3)
      snap(3, Date.now() - 500)
      const r = route('r1'); u.routesChanged(owner, [r])
      u.driving(r); u.sent(r, 8); b.st.value = 8 // 구조는 3 그대로(늦음)
      expect(await one(u.routesChanged(owner, []))).toEqual({ kind: 'kept', why: 'not-seen' })
      expect(b.st.calls).toEqual([]); expect(notes.at(-1)).toContain('구조가 늦게 옴')
    }
  })

  it('구조가 잇기 마지막 값을 보일 때까지 기다린 뒤 보냄(앱 쪽 비교가 흐르는 값 때문에 잘못 막지 않게)', async () => {
    const { b, u, owner } = setup(3)
    snap(3, Date.now() - 500)
    const r = route('r1'); u.routesChanged(owner, [r])
    u.driving(r); u.sent(r, 8); b.st.value = 8
    const p = one(u.routesChanged(owner, []))
    await later(10); snap(8, Date.now()) // 구조가 조금 뒤에 옴
    expect(await p).toEqual({ kind: 'restored', value: 3 })
  })
})
