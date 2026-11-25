/**
 * PD-MCP-PORT-01 6A — 엔진 introspection 중 실제로 되는 것.
 *  - DSP 실행 순서: (실제) 네이티브 계측 주인이 기록한 dsp 메서드 호출 순서(RunResult.native.dspOrder)
 *                   (재구성) 여기 dspOrderReconstructed — d_ugen.c ugen_done_graph 를 따라 함: ugen 목록은 만든 순서의 역(ugen_add가 앞에 붙임),
 *                   연결 목록도 역(ugen_connect가 앞에 붙임), 신호 입력이 없는 ugen부터 깊이 우선(ugen_doit). 신호 객체 판정은 이름 휴리스틱('~'·pd 하위 패치) → '재구성'.
 *  - 연결 오류·비정상: 끊긴 신호 입력, 지연 없는 신호 피드백 고리(Pd는 "DSP loop detected"로 그 고리를 아예 안 돌림), 못 만든 상자,
 *                   출력 없음(dac~ 없음·연결 안 됨), 엔진 로그 오류.
 *  - 객체별 입출력 신호 측정: measureObjects — 각 신호 상자의 출구마다 프로브를 끼워 stats.
 */
import { stats, type Stats } from './analysis.ts'
import { runPatch, type RunOptions } from './engine.ts'
import { allBoxes, parsePatch, type PdBox, type PdCanvas } from './patch.ts'

/** 출구가 제어(수)인 ~ 객체(바닐라) */
const CONTROL_OUT = new Set(['env~', 'snapshot~', 'bonk~', 'fiddle~', 'sigmund~', 'threshold~', 'print~', 'tabwrite~', 'delwrite~', 's~', 'send~', 'throw~', 'dac~', 'writesf~'])
/** 첫 입구에 신호가 없어도 되는(스스로 내는) ~ 객체 */
const SOURCES = new Set(['osc~', 'phasor~', 'noise~', 'adc~', 'sig~', 'line~', 'vline~', 'tabplay~', 'readsf~', 'tabosc4~', 'r~', 'receive~', 'catch~', 'inlet~', 'delread~', 'delread4~', 'vd~', 'block~', 'switch~', 'tabreceive~', 'cos~', 'samplerate~', 'pink~'])
const isSig = (b: PdBox) => b.head === 'obj' && (b.cls.endsWith('~') || !!b.sub)
const sigOut = (b: PdBox) => isSig(b) && !CONTROL_OUT.has(b.cls)

export interface Issue { kind: 'unconnected-signal-input' | 'feedback-loop-no-delay' | 'failed-object' | 'no-output' | 'engine-error'; path: string; text: string; detail: string; basis: '그래프(재구성)' | '엔진(실제)' }

function sigEdges(cv: PdCanvas) { return cv.connections.filter(([a, , b]) => sigOut(cv.boxes[a]!) && isSig(cv.boxes[b]!)) }

/** 한 캔버스의 재구성 DSP 순서(하위 패치는 그 자리에서 펼침) */
export function dspOrderReconstructed(root: PdCanvas | string): string[] {
  const tree = typeof root === 'string' ? parsePatch(root) : root
  const out: string[] = []
  const go = (cv: PdCanvas, pre: string) => {
    const p = (i: number) => (pre ? `${pre}/${i}` : `${i}`)
    const ug = cv.boxes.filter(isSig).map((b) => b.index).reverse()
    const edges = sigEdges(cv)
    // linetraverser 순서(상자·출구·연결 순)로 앞에 붙이므로, 한 출구의 연결 목록 = 그 순서의 역
    const outs = new Map<string, [number, number][]>()
    for (const [a, o, b, i] of edges) { const k = `${a}:${o}`; outs.set(k, [[b, i], ...(outs.get(k) ?? [])]) }
    const need = new Map<number, Set<number>>() // 신호가 연결된 입구들
    for (const [, , b, i] of edges) { if (!need.has(b)) need.set(b, new Set()); need.get(b)!.add(i) }
    const got = new Map<number, Set<number>>(), done = new Set<number>()
    const doit = (u: number) => {
      done.add(u); out.push(p(u))
      const b = cv.boxes[u]!; if (b.sub) go(b.sub, p(u))
      const nout = Math.max(1, ...edges.filter((e) => e[0] === u).map((e) => e[1] + 1))
      for (let o = 0; o < nout; o++) for (const [v, i] of outs.get(`${u}:${o}`) ?? []) {
        if (!got.has(v)) got.set(v, new Set()); got.get(v)!.add(i)
        if (!done.has(v) && [...need.get(v)!].every((k) => got.get(v)!.has(k))) doit(v)
      }
    }
    for (const u of ug) if (!done.has(u) && !need.has(u)) doit(u)
  }
  go(tree, '')
  return out
}

/** 신호 고리(지연 없이) 찾기: 신호 간선의 강연결요소(크기>1 또는 자기 고리) */
function cycles(cv: PdCanvas): number[][] {
  const adj = new Map<number, number[]>(); for (const [a, , b] of sigEdges(cv)) adj.set(a, [...(adj.get(a) ?? []), b])
  let idx = 0; const ix = new Map<number, number>(), low = new Map<number, number>(), st: number[] = [], on = new Set<number>(), res: number[][] = []
  const sc = (v: number) => {
    ix.set(v, idx); low.set(v, idx); idx++; st.push(v); on.add(v)
    for (const w of adj.get(v) ?? []) { if (!ix.has(w)) { sc(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)) } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, ix.get(w)!)) }
    if (low.get(v) === ix.get(v)) { const comp: number[] = []; let w: number; do { w = st.pop()!; on.delete(w); comp.push(w) } while (w !== v); if (comp.length > 1 || (adj.get(v) ?? []).includes(v)) res.push(comp.sort((a, b) => a - b)) }
  }
  for (const b of cv.boxes) if (isSig(b) && !ix.has(b.index)) sc(b.index)
  return res
}

/** 패치 점검(그래프) + 엔진 로그·구조(실제)를 합침 */
export function lint(patch: string, engineLog = '', graph?: { objects: { i: number; ok: number; text: string }[] }): Issue[] {
  const tree = parsePatch(patch), issues: Issue[] = []
  const failed = new Set((graph?.objects ?? []).filter((o) => o.ok === 0).map((o) => String(o.i)))
  const go = (cv: PdCanvas, pre: string) => {
    const p = (i: number) => (pre ? `${pre}/${i}` : `${i}`)
    const into = new Set(cv.connections.map(([, , b, i]) => `${b}:${i}`))
    for (const b of cv.boxes) {
      if (isSig(b) && !b.sub && !SOURCES.has(b.cls) && !into.has(`${b.index}:0`) && b.cls !== 'dac~' && !failed.has(p(b.index)))
        issues.push({ kind: 'unconnected-signal-input', path: p(b.index), text: b.text, detail: `${b.cls} 왼쪽 신호 입구에 아무것도 안 들어옴 → 이 상자 뒤는 0`, basis: '그래프(재구성)' })
      if (b.sub) go(b.sub, p(b.index))
    }
    for (const c of cycles(cv)) issues.push({ kind: 'feedback-loop-no-delay', path: p(c[0]!), text: c.map((i) => cv.boxes[i]!.text).join(' → '), detail: `신호 고리(지연 없음) [${c.map(p).join(', ')}]: Pd는 이 상자들을 실행하지 않음 — delwrite~/delread~ 로 끊어야`, basis: '그래프(재구성)' })
  }
  go(tree, '')
  const dacs = allBoxes(tree).filter((x) => x.box.cls === 'dac~')
  const fed = dacs.some((d) => d.canvas.connections.some(([, , b]) => b === d.box.index))
  if (!fed) issues.push({ kind: 'no-output', path: '', text: '', detail: dacs.length ? 'dac~에 연결된 신호 없음 → 출력 무음' : 'dac~ 없음 → 출력 무음', basis: '그래프(재구성)' })
  for (const o of graph?.objects ?? []) if (o.ok === 0) issues.push({ kind: 'failed-object', path: String(o.i), text: o.text, detail: '엔진이 만들지 못한 상자(빨간 점선) — 이름·라이브러리 확인', basis: '엔진(실제)' })
  for (const line of engineLog.split('\n')) if (/DSP loop|couldn't create|error|bad arguments|no method/i.test(line) && !/^\s*$/.test(line))
    issues.push({ kind: 'engine-error', path: '', text: line.trim(), detail: 'Pd 로그', basis: '엔진(실제)' })
  return issues
}

export interface ObjectCpu { path: string; text: string; calls: number; nsPerBlock: number; share: number }
/** 객체별 CPU(실제 계측, 네이티브): 칸마다 잰 시간에서 시간 재기 자체 몫(≈ now_ns 한 번 = timerOverheadNs/2)을 뺀 추정 · 블록당 ns · 전체 중 몫 */
export function cpuPerObject(rep: NonNullable<import('./engine.ts').RunResult['native']>): ObjectCpu[] {
  const per = rep.timerOverheadNs / 2, blocks = rep.frames / rep.block
  const rows = rep.objects.filter((o) => o.calls > 0).map((o) => ({ path: o.path, text: o.text, calls: o.calls, nsPerBlock: Math.max(0, (o.ns - o.calls * per) / blocks), share: 0 }))
  const sum = rows.reduce((s, r) => s + r.nsPerBlock, 0) || 1
  for (const r of rows) r.share = r.nsPerBlock / sum
  return rows.sort((a, b) => b.nsPerBlock - a.nsPerBlock)
}

export interface ObjectSignal { path: string; text: string; outlet: number; stats: Stats }
/** 객체별 출력 신호 측정: 신호 출구마다 가상 프로브 → stats (입력 = 앞 상자의 출력) */
export function measureObjects(patch: string, o: Omit<RunOptions, 'probes'>): ObjectSignal[] {
  const tree = parsePatch(patch)
  const taps = allBoxes(tree).filter((x) => sigOut(x.box) && !x.box.sub).flatMap((x) => {
    const n = Math.max(1, ...x.canvas.connections.filter((k) => k[0] === x.box.index).map((k) => k[1] + 1))
    return Array.from({ length: n }, (_, outlet) => ({ id: `${x.path}:${outlet}`, path: x.path, outlet, text: x.box.text }))
  })
  const r = runPatch(tree, { ...o, probes: taps.map(({ id, path, outlet }) => ({ id, path, outlet })) })
  return taps.map((t) => ({ path: t.path, text: t.text, outlet: t.outlet, stats: stats(r.probes[t.id]!) }))
}
