/**
 * D1 검토 E1 방어(소리 스레드): Pd wasm이 트랩(던짐)하면 처리기 전체가 멈추지 않게 그 트랙의 Pd 커널 부름만 잡는다.
 * 잡으면 그 트랙만 조용히 멈추고(이유 = 커널 NOTE_TRAP) 그 엔진 인스턴스는 다시 쓰지 않는다 — 다음에 다른 패치 글이 오면 새 엔진(fresh).
 * 평상시 길에는 할당이 없다(try/catch만 · 잡을 때만 글).
 */
type Trap = { trap?: boolean; req: string }
type Out = Float32Array
export function guardPd<P extends Trap, G extends { patch: string }, T extends { x?: Out[] | null } | undefined>(k: {
  build: (g: G, prev: P | null) => P; process: (p: P, L: Out, R: Out, o: number, n: number, tr?: T) => void; message: (p: P, m: unknown) => boolean
  fresh: (g: G) => P; trapped: (p: P) => void
}) {
  const zero = (L: Out, R: Out, o: number, n: number, x?: Out[] | null) => { for (let i = 0; i < n; i++) { L[o + i] = 0; R[o + i] = 0; if (x) for (let c = 0; c < x.length; c++) x[c]![o + i] = 0 } }
  return {
    build(g: G, prev: P | null): P {
      if (prev && prev.trap) return g.patch === prev.req ? prev : k.fresh(g)
      try { return k.build(g, prev) } catch { if (prev) { k.trapped(prev); return prev } const p = k.fresh({ ...g, patch: '' }); k.trapped(p); return p }
    },
    process(p: P, L: Out, R: Out, o: number, n: number, tr?: T) { if (p.trap) { zero(L, R, o, n, tr && tr.x); return } try { k.process(p, L, R, o, n, tr) } catch { k.trapped(p); zero(L, R, o, n, tr && tr.x) } },
    message(p: P, m: unknown): boolean { if (p.trap) return false; try { return k.message(p, m) } catch { k.trapped(p); return false } },
  }
}
