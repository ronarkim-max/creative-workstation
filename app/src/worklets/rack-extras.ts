/**
 * 트랙 커널(랙·카디널·Pd)을 밖에서 읽고 건드리는 손잡이 — music-dsp.ts에서 뺌(크기 상한 · 같은 클로저 값을 받아 씀).
 *  probeOf·rackParam: 원래 music-dsp.ts에 있던 그대로(랙 탐침 읽기 · 랙 모듈 값).
 *  out(): 트랙마다 커널이 내놓은 값(Pd [s cw_out_…]) · message(): 트랙 커널에 메시지(예 Pd [r 이름]에 수) — 받지 않으면 false
 */
type T = { id: string; rack?: unknown }
type K = { outputs?: (r: never) => unknown; events?: (r: never) => unknown; health?: (r: never) => { late: number; overflow: number; note: string; building?: boolean; stale?: boolean; dspN?: number; held?: number; msgLate?: number; msgEarly?: number; msgNoRecv?: number; msgBad?: number; msgDrop?: number; evDrop?: number; msgSymCap?: number; msgNoEngine?: number; evSymOver?: number; evSymCut?: number; evCut?: number } | null; message?: (r: never, m: unknown) => boolean; readProbe: (r: never) => unknown; paramOf: (r: never, moduleId: string, name: string) => number } | null
/* eslint-disable @typescript-eslint/no-explicit-any -- probeOf는 원래처럼 랙이 주는 모양 그대로 */
export function rackExtras(tracks: () => readonly T[], RK: K) {
  // RUE P1-msg(검토 3차 2): 사건 묶음은 연속 값(trackOut — 예전 꼴·예전 할당 그대로)과 **따로** 보고의 trackEv에 — 트랙 → 묶음.
  // 겉 객체는 처음 한 번 만들어 고쳐 씀(지난 보고 자리는 비움). 연속 값 객체에 속성을 더하지 않아 기존 보고 길의 할당이 늘지 않음(시험: tools/pd-msg-gc.test.ts F)
  const evOut: Record<string, unknown> = {}
  return {
    out(): Record<string, unknown> | null {
      if (!RK?.outputs) return null
      let o: Record<string, unknown> | null = null
      for (const t of tracks()) if (t.rack) { const v = RK.outputs(t.rack as never); if (v) (o ??= {})[t.id] = v }
      return o
    },
    /** 트랙마다 Pd 사건 묶음(pd-ev.ts) — 하나도 없으면 null */
    ev(): Record<string, unknown> | null {
      if (!RK?.events) return null
      let any = false
      for (const k in evOut) evOut[k] = undefined
      let n = 0
      for (const t of tracks()) if (t.rack) { n++; const e = RK.events(t.rack as never); if (e) { evOut[t.id] = e; any = true } }
      // (4차 4) 사라진 트랙 자리가 쌓이지 않게: 키가 트랙 수 + 8을 넘으면 빈 자리를 지움(드물게 — 지우면 객체 꼴이 바뀌므로 매번은 안 함)
      let keys = 0; for (const _k in evOut) keys++
      if (keys > n + 8) for (const k in evOut) if (evOut[k] === undefined) delete evOut[k]
      return any ? evOut : null
    },
    /** 보고에 트랙 값(trackOut)과 Pd 건강(pdHealth — 늦게 보낸 음·시계 넘침·이유·다시 짓는 중·저장 글≠그래프·DSP 다시 짜기 ms·보이스, W1 검토 · RUE P1-msg 늦은/버린 메시지·버린 사건)을 붙임. trackEv[트랙] = Pd → 앱 사건 묶음(pd-ev.ts). 아무 일 없는 트랙은 뺌 */
    into(r: Record<string, unknown>) {
      const o = this.out(); if (o) r.trackOut = o
      const e = this.ev(); if (e) r.trackEv = e
      if (!RK?.health) return
      let h: Record<string, unknown> | null = null
      for (const t of tracks()) if (t.rack) { const v = RK.health(t.rack as never); if (v && (v.late || v.overflow || v.note || v.building || v.stale || v.dspN || v.held || v.msgLate || v.msgEarly || v.msgNoRecv || v.msgBad || v.msgDrop || v.evDrop || v.msgSymCap || v.msgNoEngine ||  v.evSymOver || v.evSymCut || v.evCut || (v as { isl?: number }).isl || (v as { islPrep?: number }).islPrep)) (h ??= {})[t.id] = v }
      if (h) r.pdHealth = h
    },
    probeOf(trackId: string): any { const t = tracks().find((x) => x.id === trackId); return t && t.rack ? RK!.readProbe(t.rack as never) : [] },
    rackParam(trackId: string, moduleId: string, name: string): number { const t = tracks().find((x) => x.id === trackId); return t && t.rack ? RK!.paramOf(t.rack as never, moduleId, name) : NaN },
    message(trackId: string, m: unknown): boolean { const t = tracks().find((x) => x.id === trackId); return !!(t?.rack && RK?.message?.(t.rack as never, m)) },
  }
}
