/**
 * D1 검토 E1 방어(소리 스레드): Pd wasm이 트랩(던짐)하면 처리기 전체가 멈추지 않게 그 트랙의 Pd 커널 부름만 잡는다.
 * 잡으면 그 트랙만 조용히 멈추고(이유 = 커널 NOTE_TRAP) 그 엔진 인스턴스는 다시 쓰지 않는다 — 다음에 다른 패치 글이 오면 새 엔진(fresh).
 * 평상시 길에는 할당이 없다(try/catch만 · 잡을 때만 글).
 */
type Trap = { trap?: boolean; req: string }
/** 검토 4차 D1-4-3: 메시지 되부름(예: 자기 캔버스에 `; pd-canvas loadbang`)이 처리기 호출 스택을 넘기면 진짜 Pd처럼 계속 돌지 못한다 —
 *  진짜 Pd는 1000단계에서 'stack overflow'를 찍고 그 메시지만 버리지만, 앱 안 Pd(wasm)는 그 전에 처리기(브라우저) 호출 스택이 차서 던짐 → 이 트랙만 멈추고 이유를 그렇게 말함 */
export const NOTE_STACK = 'Pd 메시지 되부름이 너무 깊음(처리기 호출 스택이 참 — 예: 패치가 자기 [loadbang]을 다시 부름) — 진짜 Pd는 1000단계에서 "stack overflow"를 찍고 계속 돌지만 앱 안 Pd는 그 전에 스택이 차서 이 트랙만 멈춤 · 되부름을 끊으면 새 엔진으로 다시 지음'
export const isStackOverflow = (e: unknown) => e instanceof RangeError || /call stack|stack overflow|too much recursion/i.test(String((e as { message?: unknown } | null)?.message ?? e))
type Out = Float32Array
export function guardPd<P extends Trap, G extends { patch: string }, T extends { x?: Out[] | null } | undefined>(k: {
  build: (g: G, prev: P | null) => P; process: (p: P, L: Out, R: Out, o: number, n: number, tr?: T) => void; message: (p: P, m: unknown) => boolean
  fresh: (g: G) => P; trapped: (p: P, e?: unknown) => void
}) {
  const zero = (L: Out, R: Out, o: number, n: number, x?: Out[] | null) => { for (let i = 0; i < n; i++) { L[o + i] = 0; R[o + i] = 0; if (x) for (let c = 0; c < x.length; c++) x[c]![o + i] = 0 } }
  return {
    build(g: G, prev: P | null): P {
      if (prev && prev.trap) return g.patch === prev.req ? prev : k.fresh(g)
      try { return k.build(g, prev) } catch (e) { if (prev) { k.trapped(prev, e); return prev } const p = k.fresh({ ...g, patch: '' }); k.trapped(p, e); return p }
    },
    process(p: P, L: Out, R: Out, o: number, n: number, tr?: T) { if (p.trap) { zero(L, R, o, n, tr && tr.x); return } try { k.process(p, L, R, o, n, tr) } catch (e) { k.trapped(p, e); zero(L, R, o, n, tr && tr.x) } },
    message(p: P, m: unknown): boolean { if (p.trap) return false; try { return k.message(p, m) } catch (e) { k.trapped(p, e); return false } },
  }
}
