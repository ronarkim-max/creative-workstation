/**
 * ISOLATE-01 시험 재료 — 새로 짓는 **복잡한 Max 패치**(상자 60~120개)와 **지을 때 적은 정답**(출력마다 그 값에 실제로 닿는 상자).
 * 정답은 짓는 쪽이 상자를 놓을 때마다 "이 상자에 닿는 것" 집합을 이어 적어 둔 것 — 앱의 잘라내기(principle-isolate.ts)와 따로 짠 셈.
 * 넣은 것: 출력끼리 나눠 쓰는 중간 상자(갈래) · 하위 패치 `p 이름` · 이름 길(s/r) · 어떤 출력에도 닿지 않는 사슬 · 시계·셈(metro·counter) · 설명·판.
 * 개발 에이전트가 만든 시험 패치다(사용자 작품 아님). 실제 Max에서 연 것이 아니다.
 */
export interface MaxComplexOutput { k: number; output: string; feeder: string; boxes: string[]; subpatch: string | null; /** 원리 이름(하위 패치)으로 골랐을 때의 정답 = 그 하위 패치 출구에 닿는 상자 */ subBoxes: string[] | null; viaBus: boolean; shared: boolean }
export interface MaxComplexCase { name: string; text: string; boxCount: number; outputs: MaxComplexOutput[]; dead: string[] }

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const OPS = (r: () => number): string => {
  const c = (lo: number, hi: number) => { const v = Math.round((lo + r() * (hi - lo)) * 100) / 100; const s = String(v === 0 ? 0.5 : v); return s.includes('.') ? s : `${s}.` }
  const pick = Math.floor(r() * 10)
  return [`+ ${c(-2, 2)}`, `- ${c(-2, 2)}`, `* ${c(0.2, 1.4)}`, `* ${c(-1.3, -0.3)}`, `/ ${c(1.5, 3)}`, 'scale -4. 4. 0. 1.', 'clip -3. 3.', 'abs', 'expr sin($f1) * 2.', 'expr $f1 * 0.5 + cos($f1)'][pick]!
}

interface Builder { boxes: { box: Record<string, unknown> }[]; lines: { patchline: { source: [string, number]; destination: [string, number] } }[]; path: string }
const NAMES = ['굽이', '떨림', '접힘', '기울기', '튐', '숨결', '되울림', '갈림']

export function makeMaxComplex(name: string, seed: number, chains: number, inputs: number, dead: number): MaxComplexCase {
  const r = rng(seed)
  let n = 0, col = 0
  const root: Builder = { boxes: [], lines: [], path: '/' }
  const anc = new Map<string, Set<string>>() // 상자 자리 → 그 상자에 닿는 것(자기 포함)
  const at = (b: Builder, id: string) => `${b.path === '/' ? '' : b.path}/${id}`
  const add = (b: Builder, box: Record<string, unknown>, x: number, y: number) => { const id = `obj-${++n}`; b.boxes.push({ box: { id, numinlets: 1, numoutlets: 1, outlettype: [''], patching_rect: [x, y, 120, 22], ...box } }); return id }
  const line = (b: Builder, from: string, to: string, fromPort = 0, toPort = 0) => b.lines.push({ patchline: { source: [from, fromPort], destination: [to, toPort] } })
  const union = (...s: (Set<string> | undefined)[]) => { const o = new Set<string>(); for (const x of s) if (x) for (const v of x) o.add(v); return o }
  const flo = (b: Builder, varname: string, x: number, y: number) => add(b, { maxclass: 'flonum', numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0, varname }, x, y)
  const obj = (b: Builder, text: string, x: number, y: number) => add(b, { maxclass: 'newobj', text }, x, y)

  const ins: string[] = []
  for (let j = 0; j < inputs; j++) { const id = flo(root, `in-${j}`, 20 + j * 140, 20); ins.push(id); anc.set(at(root, id), new Set([at(root, id)])) }
  const mids: string[] = [] // 나눠 쓸 수 있는 root 상자 id
  const outputs: MaxComplexOutput[] = []
  for (let k = 0; k < chains; k++) {
    col++
    const x = 20 + col * 150
    let y = 80, shared = false
    let cur = ins[Math.floor(r() * ins.length)]!
    if (mids.length && r() < 0.45) { cur = mids[Math.floor(r() * mids.length)]!; shared = true }
    const steps = 4 + Math.floor(r() * 6), subAt = r() < 0.55 ? 1 + Math.floor(r() * (steps - 1)) : -1, busAt = r() < 0.4 ? 1 + Math.floor(r() * (steps - 1)) : -1
    let subName: string | null = null, subBoxes: string[] | null = null, viaBus = false
    for (let s = 0; s < steps; s++) {
      if (s === subAt) {
        // 하위 패치: inlet → 계산 2~3개 → outlet
        subName = `${NAMES[k % NAMES.length]}-${k}`
        const pid = `obj-${++n}`, sub: Builder = { boxes: [], lines: [], path: at(root, pid) }
        const inl = add(sub, { maxclass: 'inlet', numinlets: 0, numoutlets: 1 }, 20, 20)
        let ic = inl
        anc.set(at(sub, inl), union(anc.get(at(root, cur)), new Set([at(root, pid), at(sub, inl)])))
        const inner = 2 + Math.floor(r() * 2)
        for (let q = 0; q < inner; q++) { const id = obj(sub, OPS(r), 20, 60 + q * 40); line(sub, ic, id); anc.set(at(sub, id), union(anc.get(at(sub, ic)), new Set([at(sub, id)]))); ic = id }
        const outl = add(sub, { maxclass: 'outlet', numinlets: 1, numoutlets: 0 }, 20, 60 + inner * 40)
        line(sub, ic, outl); anc.set(at(sub, outl), union(anc.get(at(sub, ic)), new Set([at(sub, outl)])))
        root.boxes.push({ box: { id: pid, maxclass: 'newobj', text: `p ${subName}`, numinlets: 1, numoutlets: 1, outlettype: [''], patching_rect: [x, y, 120, 22], patcher: { fileversion: 1, rect: [0, 0, 400, 400], boxes: sub.boxes, lines: sub.lines } } })
        line(root, cur, pid); anc.set(at(root, pid), union(anc.get(at(sub, outl)))); subBoxes = [...anc.get(at(root, pid))!].sort(); cur = pid; y += 40; continue
      }
      if (s === busAt) {
        const wire = `wire-${name}-${k}`
        const sid = obj(root, `s ${wire}`, x + 60, y), rid = obj(root, `r ${wire}`, x, y + 40)
        line(root, cur, sid)
        anc.set(at(root, sid), union(anc.get(at(root, cur)), new Set([at(root, sid)])))
        anc.set(at(root, rid), union(anc.get(at(root, sid)), new Set([at(root, rid)])))
        cur = rid; viaBus = true; y += 80; continue
      }
      const id = obj(root, OPS(r), x, y); line(root, cur, id)
      anc.set(at(root, id), union(anc.get(at(root, cur)), new Set([at(root, id)])))
      cur = id; y += 40
      mids.push(id)
    }
    const out = flo(root, `out-${k}`, x, y + 20); line(root, cur, out)
    const set = union(anc.get(at(root, cur)), new Set([at(root, out)]))
    outputs.push({ k, output: at(root, out), feeder: at(root, cur), boxes: [...set].sort(), subpatch: subName, subBoxes, viaBus, shared })
  }
  // 방해: 출력에 닿지 않는 사슬(앞 상자를 읽기만 함) · 시계와 셈 · 쓰지 않는 하위 패치 · 설명·판
  const deadBoxes: string[] = []
  for (let d = 0; d < dead; d++) {
    col++
    let cur = r() < 0.5 && mids.length ? mids[Math.floor(r() * mids.length)]! : ins[Math.floor(r() * ins.length)]!
    for (let s = 0, len = 3 + Math.floor(r() * 5); s < len; s++) { const id = obj(root, OPS(r), 20 + col * 150, 80 + s * 40); line(root, cur, id); deadBoxes.push(at(root, id)); cur = id }
  }
  col++
  const lb = add(root, { maxclass: 'newobj', text: 'loadbang', numinlets: 1, numoutlets: 1, outlettype: ['bang'] }, 20 + col * 150, 80)
  const me = obj(root, 'metro 100', 20 + col * 150, 120), co = obj(root, 'counter 0 15', 20 + col * 150, 160), cn = add(root, { maxclass: 'number', numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0 }, 20 + col * 150, 200)
  line(root, lb, me); line(root, me, co); line(root, co, cn)
  deadBoxes.push(...[lb, me, co, cn].map((id) => at(root, id)))
  add(root, { maxclass: 'comment', text: `${name} — 시험용으로 새로 만든 패치`, numoutlets: 0 }, 20, 4)
  add(root, { maxclass: 'panel', numoutlets: 0 }, 0, 0)
  const all = (bs: { box: Record<string, unknown> }[]): number => bs.reduce((s, w) => s + (['comment', 'panel'].includes(String(w.box.maxclass)) ? 0 : 1) + (w.box.patcher ? all((w.box.patcher as { boxes: { box: Record<string, unknown> }[] }).boxes) : 0), 0)
  const text = JSON.stringify({ patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0, architecture: 'x64', modernui: 1 }, classnamespace: 'box', rect: [40, 40, 1600, 900], boxes: root.boxes, lines: root.lines } }, null, '\t') + '\n'
  return { name, text, boxCount: all(root.boxes), outputs, dead: deadBoxes }
}

export const MAX_COMPLEX = (): MaxComplexCase[] => [makeMaxComplex('MaxWeave', 5, 7, 3, 4), makeMaxComplex('MaxBraid', 19, 9, 4, 5), makeMaxComplex('MaxDelta', 41, 11, 3, 6)]
