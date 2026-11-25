/**
 * PERF-WORKER-01 화면 쪽 손잡이: 다시 돌려 보기 스레드 하나(처음 쓸 때 띄움). 스레드를 못 띄우는 환경·끈 경우(localStorage cw.replayWorker = '0')는
 * 메인에서 전처럼 그 자리에서 계산. 스레드 파일은 앱 자신의 파일(js-box와 같은 길 — file:// 배포본은 문서 기준 상대 경로).
 */
import { useMemo, useSyncExternalStore } from 'react'
import workerFile from './replay-worker.ts?worker&url'
import { boxWorkerUrl } from './js-box.ts'
import { rustEngine } from './rust-engine-setting.ts'
import { ReplayOffload, type ReplayPort, type ReplayReply, type ReplayRequest, type ReplayState } from './replay-offload-core.ts'
import type { NodeId, Project } from '../model/types.ts'

const dev = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV
function workerPort(): ReplayPort | null {
  try {
    if (typeof Worker === 'undefined' || globalThis.localStorage?.getItem('cw.replayWorker') === '0') return null
    const w = new Worker(boxWorkerUrl(workerFile), { name: 'cw-replay', type: dev ? 'module' : 'classic' })
    let reply: (r: ReplayReply) => void = () => {}, fail: (why: string) => void = () => {}
    w.onmessage = (e: MessageEvent<ReplayReply>) => reply(e.data)
    w.onerror = (e) => { e.preventDefault(); fail(e.message || '스레드 오류'); w.terminate() }
    return { post: (m: ReplayRequest) => w.postMessage({ ...m, rust: rustEngine.get() }), onReply: (f) => { reply = f }, onFail: (f) => { fail = f } }
  } catch { return null }
}
let shared: ReplayOffload | null = null
export const replayOffload = (): ReplayOffload => {
  if (!shared) { shared = new ReplayOffload(workerPort()); (globalThis as { __cwReplay?: ReplayOffload }).__cwReplay = shared }
  return shared
}
const ids = new WeakMap<Project, number>(); let nextId = 0
const projectKey = (p: Project) => { let k = ids.get(p); if (k === undefined) ids.set(p, k = ++nextId); return k }

/** Inspector '빼면 소리가'(상태를 거칠 때): 답이 오면 done, 계산 중이면 pending(앞 답을 같이 — 화면이 비지 않게, 낡은 답이라고 표시) */
export function useReplayedSoundEffect(project: Project, nodeId: NodeId, voices: NodeId[] | null): { state: ReplayState | null; stale: ReplayState | null } {
  const off = replayOffload()
  const key = voices ? `${projectKey(project)}|${nodeId}|${voices.join(',')}` : ''
  const tick = useSyncExternalStore(off.subscribe.bind(off), () => off.counts.worker + off.counts.main * 1e6 + (off.failed ? 0.5 : 0))
  const state = useMemo(() => (voices ? off.request({ project, nodeId, voices }, key) : null), [key, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const lastDone = useMemo(() => ({ v: null as ReplayState | null, node: '' }), [])
  if (state?.status === 'done') { lastDone.v = state; lastDone.node = nodeId }
  return { state, stale: state?.status === 'pending' && lastDone.node === nodeId ? lastDone.v : null }
}
