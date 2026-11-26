/**
 * 트랙 커널(랙·카디널·Pd)을 밖에서 읽고 건드리는 손잡이 — music-dsp.ts에서 뺌(크기 상한 · 같은 클로저 값을 받아 씀).
 *  probeOf·rackParam: 원래 music-dsp.ts에 있던 그대로(랙 탐침 읽기 · 랙 모듈 값).
 *  out(): 트랙마다 커널이 내놓은 값(Pd [s cw_out_…]) · message(): 트랙 커널에 메시지(예 Pd [r 이름]에 수) — 받지 않으면 false
 */
type T = { id: string; rack?: unknown }
type K = { outputs?: (r: never) => unknown; events?: (r: never) => unknown; evWrap?: (r: never) => Record<string, unknown> | null; health?: (r: never) => { late: number; overflow: number; note: string; building?: boolean; stale?: boolean; dspN?: number; held?: number; msgLate?: number; msgEarly?: number; msgNoRecv?: number; msgBad?: number; msgDrop?: number; evDrop?: number; msgSymCap?: number; msgNoEngine?: number; evWait?: boolean; evSymOver?: number } | null; message?: (r: never, m: unknown) => boolean; readProbe: (r: never) => unknown; paramOf: (r: never, moduleId: string, name: string) => number } | null
/* eslint-disable @typescript-eslint/no-explicit-any -- probeOf는 원래처럼 랙이 주는 모양 그대로 */
export function rackExtras(tracks: () => readonly T[], RK: K) {
  // RUE P1-msg: 연속 값이 하나도 없고 사건만 있는 보고의 trackOut 겉 — 처음 한 번 만들고 고쳐 씀(새 코드가 보고마다 객체를 더하지 않게).
  // 연속 값이 있으면 예전 그대로 보고마다 새 객체(기존 보고 길 할당 — music-dsp.ts 머리말의 예외 범위, 이번에 바꾸지 않음)
  const evOut: Record<string, unknown> = {}
  return {
    out(): Record<string, unknown> | null {
      if (!RK?.outputs) return null
      let o: Record<string, unknown> | null = null
      for (const k in evOut) evOut[k] = undefined // 지난 보고의 자리 비움(키는 남김 — 지우면 객체 꼴이 바뀜)
      for (const t of tracks()) if (t.rack) {
        const v = RK.outputs(t.rack as never) as Record<string, unknown> | null, e = RK.events ? RK.events(t.rack as never) : null // RUE P1-msg: 사건 묶음은 연속 값 옆 '@ev'(pd-out.ts가 가림 — 연속 값 꼴 그대로)
        if (e) { const w = v ?? RK.evWrap?.(t.rack as never) ?? null; if (!w) continue; w['@ev'] = e; (o ??= evOut)[t.id] = w } else if (v) (o ??= {})[t.id] = v
      }
      return o
    },
    /** 보고에 트랙 값(trackOut)과 Pd 건강(pdHealth — 늦게 보낸 음·시계 넘침·이유·다시 짓는 중·저장 글≠그래프·DSP 다시 짜기 ms·보이스, W1 검토 · RUE P1-msg 늦은/버린 메시지·버린 사건)을 붙임. trackOut[트랙]['@ev'] = Pd → 앱 사건(pd-msg.ts). 아무 일 없는 트랙은 뺌 */
    into(r: Record<string, unknown>) {
      const o = this.out(); if (o) r.trackOut = o
      if (!RK?.health) return
      let h: Record<string, unknown> | null = null
      for (const t of tracks()) if (t.rack) { const v = RK.health(t.rack as never); if (v && (v.late || v.overflow || v.note || v.building || v.stale || v.dspN || v.held || v.msgLate || v.msgEarly || v.msgNoRecv || v.msgBad || v.msgDrop || v.evDrop || v.msgSymCap || v.msgNoEngine || v.evWait || v.evSymOver)) (h ??= {})[t.id] = v }
      if (h) r.pdHealth = h
    },
    probeOf(trackId: string): any { const t = tracks().find((x) => x.id === trackId); return t && t.rack ? RK!.readProbe(t.rack as never) : [] },
    rackParam(trackId: string, moduleId: string, name: string): number { const t = tracks().find((x) => x.id === trackId); return t && t.rack ? RK!.paramOf(t.rack as never, moduleId, name) : NaN },
    message(trackId: string, m: unknown): boolean { const t = tracks().find((x) => x.id === trackId); return !!(t?.rack && RK?.message?.(t.rack as never, m)) },
  }
}
