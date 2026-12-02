/**
 * TD-BACK-01 화면 쪽: 데스크톱 받기(cw:td-back-listen)를 켜고 끄고, 받은 묶음을
 *   1) 그물 중계기가 TD 받기 노드를 읽는 자리(route-runner tdChannelValues, 열쇠 = '/cw/td' + 이름)에 넣고
 *   2) 앱 안 Pd 트랙 중 [r cw_td_<이름>]을 가진 트랙에 그 값을 바로 보낸다(musicTransport.pdSend — 월드 시계와 같은 꼴).
 * 받기를 켜는 때: 작품이 이 값을 쓸 때(받기 노드 · Pd [r cw_td_…]) 또는 사람이 '외부 연결 → TD가 보내는 값'에서 켰을 때. 그 밖에는 소켓을 열지 않음.
 */
import { useEffect } from 'react'
import { activeDocument } from './links-doc.ts'
import { tdChannelValues } from './route-runner.ts'
import { musicTransport } from './music-shared.ts'
import { PD_PREFIX, TD_BACK_PATH, TdBackValues, pdTdNames, tdBackKey, usesTdBack } from '../loop/td-back.ts'
import type { Project } from '../model/types.ts'
import { bumpChain, meshChain } from './mesh-chain-run.ts'
import { isMeshRead } from '../loop/mesh.ts'
import { pdInWrite, tdBackReadId } from '../loop/pd-chain.ts'
import './connections.ts'

export const tdBackValues = new TdBackValues()
type State = { listening: boolean; port: number | null; error: string | null; wanted: boolean }
let state: State = { listening: false, port: null, error: null, wanted: false }
let ver = 0
const subs = new Set<() => void>()
const set = (next: Partial<State>) => { state = { ...state, ...next }; ver++; subs.forEach((f) => f()) }
export const tdBackState = {
  get: () => state, version: () => ver,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 사람이 켬/끔('외부 연결' 판) — 작품이 쓰고 있으면 꺼도 받기는 계속(작품이 끊기지 않게) */
  want(on: boolean) { set({ wanted: on }) },
}

/** 묶음 하나를 그물·Pd로(시험이 바로 부름) */
export function applyTdBack(batch: unknown, doc: Project | undefined, at = Date.now()): string[] {
  const took = tdBackValues.offer(batch, at)
  if (!took.length) return took
  const b = batch as Record<string, number>
  for (const name of took) tdChannelValues.set(tdBackKey(name), { value: b[name]!, at })
  for (const t of doc?.music?.tracks ?? []) {
    if (!t.pd) continue
    const want = pdTdNames(t.pd.patch)
    for (const name of took) if (want.has(name)) {
      musicTransport.pdSend(t.id, PD_PREFIX + name, b[name]!)
      // #119-C 다단 사건의 곁길: TD가 계산해 보낸 값 → 앱 안 Pd [r cw_td_이름] — 그물 받기가 같은 값을 읽으면 그 사건을 이어받음. 증거 = 보냄까지
      // W2-AI: 받기 노드가 없으면 가상 받기(tdback:<이름>)로 관찰 — TD 보냄의 다음 입력(pd-chain withPdHops) · 곁길 단계 id = pdInWrite(그 트랙 Pd [s cw_out_…] 받기가 구조로 닿으면 관찰로 짝)
      const label = `${t.name || t.id} · Pd [r ${PD_PREFIX + name}]`, ms = performance.now(), write = pdInWrite(t.id, PD_PREFIX + name)
      if (meshChain.repeats(write, b[name]!)) continue
      const read = (doc ? doc.composition.nodeOrder.find((id) => { const n = doc.composition.nodes[id]; return isMeshRead(n) && n.external.program === 'td' && n.external.path === TD_BACK_PATH && 'chan' in n.external && n.external.chan === name }) : undefined) ?? tdBackReadId(name)
      meshChain.observe(read, b[name]!, ms, `TD ${name} (/cw/td)`)
      meshChain.side(read, 'pd', label, b[name]!, ms, '앱 안 Pd 처리기에 넘김(증거: 보냄 — 같은 트랙 Pd [s cw_out_…] 받기가 구조로 닿으면 그 값이 바뀌는 것으로 관찰)', write)
      bumpChain()
    }
  }
  return took
}

export function useTdBack() {
  useEffect(() => {
    const c = window.creativeConnections
    if (!c?.tdBackListen || !c.onTdBack) return
    const doc = () => activeDocument.get()?.getSnapshot().document
    const off = c.onTdBack((batch) => { applyTdBack(batch, doc()) })
    let busy = false, failedAt = -Infinity
    const check = () => {
      const want = state.wanted || usesTdBack(doc())
      if (busy || want === state.listening || (want && Date.now() - failedAt < 5000)) return
      busy = true
      c.tdBackListen!({ on: want }).then((r) => set({ listening: want && r.listening, port: r.port ?? null, error: null }),
        (e: unknown) => { failedAt = Date.now(); set({ listening: false, error: e instanceof Error ? e.message : String(e) }) }).finally(() => { busy = false })
    }
    check()
    const timer = window.setInterval(check, 500)
    const offState = tdBackState.subscribe(check)
    return () => { window.clearInterval(timer); offState(); off(); if (state.listening) void c.tdBackListen!({ on: false }).catch(() => undefined); set({ listening: false }) }
  }, [])
}
