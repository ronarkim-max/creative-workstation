/**
 * RT-Q2 · RT-TDR-01: 실시간 렌더러 GPU 시간 재기(blend-rt-renderer.ts에서 옮김 + **차례별**).
 * EXT_disjoint_timer_query_webgl2가 있으면 차례(그림자·불투명·투과·안개·합치기·블룸·톤·FXAA)마다 TIME_ELAPSED 물음을 하나씩 — 겹칠 수 없어
 * 앞 차례를 닫고 다음을 엶 · 한 장 = 차례 합. 없으면 울타리(fence — 화면 합성 대기까지 들어가 실제보다 길게 잼 · 차례별 없음).
 * 차례 이름 = 그 차례를 끝낸 mark(stage) 이름(투과·안개가 없는 장은 그 몫이 다음 차례에 합쳐짐).
 */
export interface PassClock { begin(): void; pass(stage: string): void; end(): void; watch(t0: number): void; dispose(): void }
interface Q { q: WebGLQuery; stage: string }
export function passTimer(g: WebGL2RenderingContext, push: (ms: number) => void, stats: { fps: number; timer?: 'gpu' | 'fence'; passMs?: Record<string, number> }): PassClock {
  const tq = g.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  const pending: Q[][] = []
  let cur: Q[] | null = null, open: Q | null = null, lastEnd = 0
  const now = () => performance.now()
  const start = () => { const q = g.createQuery(); if (!q) { open = null; return } g.beginQuery(tq!.TIME_ELAPSED_EXT, q); open = { q, stage: '' } }
  const close = (stage: string) => { if (!open || !cur) return; g.endQuery(tq!.TIME_ELAPSED_EXT); open.stage = stage; cur.push(open); open = null }
  const poll = () => {
    if (!tq) return false
    while (pending.length) {
      const f = pending[0]!, lastQ = f[f.length - 1]
      if (lastQ && !g.getQueryParameter(lastQ.q, g.QUERY_RESULT_AVAILABLE)) break
      pending.shift()
      const disjoint = g.getParameter(tq.GPU_DISJOINT_EXT) as boolean, per: Record<string, number> = {}
      let sum = 0
      for (const x of f) { const ms = (g.getQueryParameter(x.q, g.QUERY_RESULT) as number) / 1e6; g.deleteQuery(x.q); per[x.stage] = Math.round(((per[x.stage] ?? 0) + ms) * 100) / 100; sum += ms }
      if (!disjoint && f.length) { stats.passMs = per; push(sum) }
    }
    return true
  }
  return {
    begin() { if (!tq || pending.length > 3) { cur = null; return } cur = []; start() },
    pass(stage) { if (!tq || !cur) return; close(stage); start() },
    end() { if (!tq || !cur) return; close('FXAA'); pending.push(cur); cur = null },
    watch(t0) {
      if (poll()) { if (lastEnd) stats.fps = 1000 / Math.max(1, now() - lastEnd); lastEnd = now(); stats.timer = 'gpu'; return }
      const sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush()
      if (!sync) return
      const wait = () => {
        const s = g.clientWaitSync(sync, 0, 0)
        if (s === g.TIMEOUT_EXPIRED) { setTimeout(wait, 1); return }
        g.deleteSync(sync); const ms = now() - t0
        if (lastEnd) stats.fps = 1000 / Math.max(1, now() - lastEnd)
        lastEnd = now(); stats.timer = 'fence'; push(ms)
      }
      wait()
    },
    dispose() { if (open && tq) { try { g.endQuery(tq.TIME_ELAPSED_EXT) } catch { /* 문맥 잃음 */ } g.deleteQuery(open.q) } for (const f of pending) for (const x of f) g.deleteQuery(x.q); pending.length = 0 },
  }
}
