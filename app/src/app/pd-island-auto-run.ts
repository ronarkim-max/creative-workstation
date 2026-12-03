/**
 * RUE P3 자동 섬 나누기 — 화면 쪽 손잡이(loop/pd-island-auto.ts 를 작품 저장소·검증 스레드에 잇기).
 * 작품이 바뀌면 consider(가벼움) · 검증은 pd-island-worker.ts(스레드를 못 띄우면 메인에서 다음 차례에 — 그때는 메인이 잠깐 멈춤, 화면 상태에 그렇게 적음).
 * 통과한 결과는 시스템 작품 명령 한 칸(실행 취소 가능)으로. 결과 상태(이유)는 작품에 두지 않음.
 */
import workerFile from './pd-island-worker.ts?worker&url'
import { boxWorkerUrl } from './js-box.ts'
import { IslandAuto, type AutoPort, type AutoReply } from '../loop/pd-island-auto.ts'
import { verifyIslands } from '../loop/pd-island-verify.ts'
import { musicStoreNow, subscribeMusicStore } from './music-store.ts'
import { systemTransaction } from './editing.ts'
import { loadPd } from './pd-wasm-load.ts'
import type { DocumentStore } from '../model/history.ts'

const dev = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV
export let autoWhere: 'worker' | 'main' = 'worker'
function port(): AutoPort {
  let reply: (r: AutoReply) => void = () => {}
  try {
    if (typeof Worker === 'undefined') throw new Error('no worker')
    const w = new Worker(boxWorkerUrl(workerFile), { name: 'cw-pd-islands', type: dev ? 'module' : 'classic' })
    w.onmessage = (e: MessageEvent<AutoReply>) => reply(e.data)
    w.onerror = (e) => { e.preventDefault() }
    void loadPd().then((m) => { if (m) { w.postMessage({ kind: 'mod', mod: m }); queueMicrotask(() => islandAuto.ready()) } }) // 판정 불가(엔진 준비 전)로 미룬 것을 다시
    return { post: (m) => w.postMessage(m), onReply: (f) => { reply = f } }
  } catch {
    autoWhere = 'main'
    return { post: (m) => { if (m.kind !== 'verify') return; void loadPd().then((mod) => setTimeout(() => { const v = verifyIslands(m.pd, m.trackId, mod, m.islands); reply(v.ok ? { id: m.id, ok: true, plan: v.plan } : { id: m.id, ok: false, why: v.why }) }, 0)) }, onReply: (f) => { reply = f } }
  }
}
let store: DocumentStore | null = null, unsub: (() => void) | null = null
const music = () => store?.getSnapshot().document.music ?? null
export const islandAuto = new IslandAuto(port(), music, (trackId, plan, label) => {
  const m = music(); if (!store || !m) return false
  const next = { ...m, tracks: m.tracks.map((t) => (t.id === trackId && t.pd ? { ...t, pd: { ...t.pd, plan } } : t)) }
  return store.dispatch(systemTransaction([{ type: 'music.set', args: { music: next } }], label)).ok
})
const bind = () => {
  const s = musicStoreNow(); if (s === store) return
  unsub?.(); store = s
  unsub = s ? s.subscribe(() => islandAuto.consider(music())) : null
  islandAuto.consider(music())
}
subscribeMusicStore(bind); bind()
;(globalThis as { __cwIslandAuto?: unknown }).__cwIslandAuto = islandAuto
;(globalThis as { __cwIslandAutoWhere?: unknown }).__cwIslandAutoWhere = () => autoWhere
