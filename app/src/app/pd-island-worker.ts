/**
 * RUE P3 자동 섬 나누기 검증 스레드(Worker — 메인 스레드를 막지 않음, 사용자 12-03 21:52). 같은 검증기(loop/pd-island-verify.ts)를 그대로 돌린다.
 * 트랙마다 최신 요청 하나만: 요청이 오면 바로 돌리지 않고 다음 차례(setTimeout 0)에 — 그 사이 온 새 요청·취소가 앞 것을 지움(안 시작한 것은 안 돌림).
 * 그린 결과는 검증기 안 캐시에 남아 다음 검증은 바뀐 섬만 다시 그림(증분). 스레드에는 Pd 모듈(화면이 컴파일해 넘김)과 요청의 Pd 칸만 있다.
 */
import { verifyIslands } from '../loop/pd-island-verify.ts'
import type { AutoCancel, AutoReply, AutoReq } from '../loop/pd-island-auto.ts'

const scope = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: { data: AutoReq | AutoCancel | { kind: 'mod'; mod: WebAssembly.Module } }) => void) | null }
let mod: WebAssembly.Module | null = null
const latest = new Map<string, AutoReq>()
let scheduled = false
function run() {
  scheduled = false
  const jobs = [...latest.values()]; latest.clear()
  for (const q of jobs) {
    let r: AutoReply
    try { const v = verifyIslands(q.pd, q.trackId, mod as never, q.islands); r = v.ok ? { id: q.id, ok: true, plan: v.plan, measured: v.measured } : { id: q.id, ok: false, why: v.why } }
    catch (e) { r = { id: q.id, ok: false, why: `검증 스레드 오류(판정 불가): ${String(e instanceof Error ? e.message : e).slice(0, 200)}` } }
    scope.postMessage(r)
  }
}
scope.onmessage = (e) => {
  const m = e.data
  if (m.kind === 'mod') { mod = m.mod; return }
  if (m.kind === 'cancel') { for (const [k, q] of latest) if (m.ids.includes(q.id)) latest.delete(k); return }
  latest.set(m.trackId, m)
  if (!scheduled) { scheduled = true; setTimeout(run, 0) }
}
