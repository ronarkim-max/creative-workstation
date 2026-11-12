/**
 * 구조 지킴(STRUCT-WIRING-01, 2026-11-11) — 기능이 늘 때 배선이 엉키지 않게 기계로 지키는 세 가지.
 *   1. 층: model → (아무것도 안 봄) · loop → model · app → loop·model. 거꾸로 가는 import는 실패.
 *   2. 순환: 실행되는 import(값)의 순환은 0. 형식만(import type) 순환은 지금 크기보다 커지지 않게.
 *   3. 크기: 한 파일이 arch-budget.json의 softLimit(바이트 — 한 번에 읽고 한 가지 책임으로 설명할 수 있는 크기, 약 400~500줄)를 넘으면 실패.
 *      이미 넘는 파일은 같은 파일의 files 상한까지만(줄면 상한도 내린다). 수는 그 JSON 한 곳에만 둔다.
 * 왜: 큰 파일 하나에 모든 기능이 지나가면 (a) 고칠 때마다 AI·사람이 그 파일 전체를 읽고 (b) 작업자끼리 같은 줄에서 부딪힌다.
 * 상한을 넘겼을 때: 새 기능은 자기 파일(훅·모듈)로 빼는 것이 기본. 정말 그 파일에 있어야 하면 arch-budget.json을 고치고 이유를 커밋에 적는다
 * (test-inventory.json과 같은 방식 — 검사를 끄는 것이 아니라 일부러 바꾼 것을 남긴다).
 *   node tools/arch.ts            지도(층 사이 연결 수 · 순환 · 가장 많이 읽히는 파일 · 큰 파일)를 짧게 출력 — 코드 전체를 읽기 전에
 *   node tools/arch.ts --deps <파일>   그 파일이 읽는 것 / 그 파일을 읽는 것
 * 시험: tools/arch.test.ts (npm run check의 단위 시험에 포함)
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

export const APP = resolve(new URL('..', import.meta.url).pathname)
/** 층 순서: 앞의 것은 뒤의 것을 import하지 않는다 */
export const LAYERS = ['model', 'loop', 'app'] as const

export type Graph = { files: string[]; value: Map<string, string[]>; type: Map<string, string[]> }

const walk = (dir: string, out: string[], match: RegExp) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out, match); else if (match.test(e.name)) out.push(p)
  }
  return out
}
const isTest = (f: string) => /\.test\.tsx?$/.test(f)

/** src 아래 제품 파일(시험 빼고)의 import 그래프. 키·값은 src 기준 상대 경로. */
export function readGraph(src = join(APP, 'src')): Graph {
  const all = walk(src, [], /\.tsx?$/).filter((f) => !isTest(f)), set = new Set(all)
  const value = new Map<string, string[]>(), type = new Map<string, string[]>()
  const rel = (f: string) => relative(src, f).split('\\').join('/')
  const find = (from: string, spec: string) => {
    if (!spec.startsWith('.')) return null
    const b = resolve(dirname(from), spec)
    for (const c of [b, `${b}.ts`, `${b}.tsx`, join(b, 'index.ts'), join(b, 'index.tsx')]) if (set.has(c)) return c
    return null
  }
  for (const f of all) {
    const text = readFileSync(f, 'utf8'), v = new Set<string>(), t = new Set<string>()
    // import … from '…' · export … from '…' (여러 줄 포함) — "import type"·"export type"만 형식
    for (const m of text.matchAll(/^[ \t]*(?:import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)) {
      const to = find(f, m[2]!); if (!to || to === f) continue
      if (m[1]) t.add(rel(to)); else v.add(rel(to))
    }
    for (const m of text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) { const to = find(f, m[1]!); if (to && to !== f) v.add(rel(to)) }
    for (const x of v) t.delete(x)
    value.set(rel(f), [...v].sort()); type.set(rel(f), [...t].sort())
  }
  return { files: all.map(rel).sort(), value, type }
}

/** 강하게 이어진 묶음(크기 2 이상) — 재귀 없이(파일이 늘어도 스택이 넘치지 않게) */
export function cycles(files: string[], next: (f: string) => string[]): string[][] {
  const index = new Map<string, number>(), low = new Map<string, number>(), on = new Set<string>(), stack: string[] = [], out: string[][] = []
  let n = 0
  for (const root of files) {
    if (index.has(root)) continue
    const work: { v: string; i: number }[] = [{ v: root, i: 0 }]
    index.set(root, n); low.set(root, n++); stack.push(root); on.add(root)
    while (work.length) {
      const top = work[work.length - 1]!, adj = next(top.v)
      if (top.i < adj.length) {
        const w = adj[top.i++]!
        if (!index.has(w)) { index.set(w, n); low.set(w, n++); stack.push(w); on.add(w); work.push({ v: w, i: 0 }) }
        else if (on.has(w)) low.set(top.v, Math.min(low.get(top.v)!, index.get(w)!))
      } else {
        work.pop()
        const parent = work[work.length - 1]
        if (parent) low.set(parent.v, Math.min(low.get(parent.v)!, low.get(top.v)!))
        if (low.get(top.v) === index.get(top.v)) {
          const group: string[] = []
          for (;;) { const w = stack.pop()!; on.delete(w); group.push(w); if (w === top.v) break }
          if (group.length > 1) out.push(group.sort())
        }
      }
    }
  }
  return out
}

const layerOf = (f: string) => LAYERS.indexOf(f.split('/')[0] as (typeof LAYERS)[number])
/** 층을 거꾸로 가는 import(형식 포함 — 아래층이 위층의 형식에 묶이는 것도 막는다) */
export function layerViolations(g: Graph): string[] {
  const bad: string[] = []
  for (const f of g.files) for (const to of [...g.value.get(f)!, ...g.type.get(f)!]) {
    const a = layerOf(f), b = layerOf(to)
    if (a >= 0 && b >= 0 && b > a) bad.push(`${f} → ${to}`)
  }
  return bad
}

export type Budget = { note: string; softLimit: number; typeCycleMax: number; files: Record<string, number> }
export const readBudget = (): Budget => JSON.parse(readFileSync(join(APP, 'tools/arch-budget.json'), 'utf8')) as Budget

/** 크기를 재는 파일: 앱 소스·화면 시험·데스크톱(시험 파일 포함 — 시험도 읽고 고치는 비용이 같다). 키는 저장소 기준 경로. */
export function sizedFiles(): Map<string, number> {
  const repo = resolve(APP, '..'), out = new Map<string, number>()
  const add = (dir: string, match: RegExp) => { if (existsSync(dir)) for (const f of walk(dir, [], match)) out.set(relative(repo, f).split('\\').join('/'), statSync(f).size) }
  add(join(APP, 'src'), /\.tsx?$/); add(join(APP, 'e2e'), /\.ts$/); add(join(repo, 'desktop'), /\.cjs$/)
  return out
}
/** 상한을 넘은 파일과 그 이유 */
export function sizeViolations(sizes: Map<string, number>, budget: Budget): string[] {
  const bad: string[] = []
  for (const [f, size] of sizes) {
    const cap = budget.files[f]
    if (cap === undefined) { if (size > budget.softLimit) bad.push(`${f}: ${size}바이트 > 기본 상한 ${budget.softLimit} — 책임별로 나누거나(권장) arch-budget.json에 이유와 함께 넣기`) }
    else if (size > cap) bad.push(`${f}: ${size}바이트 > 상한 ${cap} — 새 기능은 자기 파일로 빼기(권장), 꼭 여기 있어야 하면 arch-budget.json 상한을 올리고 이유를 커밋에`)
  }
  for (const f of Object.keys(budget.files)) if (!sizes.has(f)) bad.push(`${f}: arch-budget.json에 있는데 파일이 없음 — 줄을 지우기`)
  return bad
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const g = readGraph(), all = (f: string) => [...g.value.get(f)!, ...g.type.get(f)!]
  const at = process.argv.indexOf('--deps')
  if (at > 0) {
    const want = (process.argv[at + 1] ?? '').replace(/^.*src\//, '')
    if (!g.value.has(want)) { console.error(`src 아래에 없어요: ${want}`); process.exit(2) }
    console.log(`${want}\n  읽는 것(${all(want).length}): ${all(want).join(' ')}\n  이 파일을 읽는 것: ${g.files.filter((f) => all(f).includes(want)).join(' ') || '없음'}`)
    process.exit(0)
  }
  const edges: Record<string, number> = {}
  for (const f of g.files) for (const to of all(f)) { const k = `${f.split('/')[0]} → ${to.split('/')[0]}`; if (f.split('/')[0] !== to.split('/')[0]) edges[k] = (edges[k] ?? 0) + 1 }
  const fanIn = new Map<string, number>()
  for (const f of g.files) for (const to of all(f)) fanIn.set(to, (fanIn.get(to) ?? 0) + 1)
  const top = (m: [string, number][], k: number) => m.sort((a, b) => b[1] - a[1]).slice(0, k).map(([f, c]) => `${f}(${c})`).join(' ')
  const sizes = sizedFiles(), budget = readBudget()
  console.log(`제품 파일 ${g.files.length}개 · 층 사이 연결: ${Object.entries(edges).map(([k, c]) => `${k} ${c}`).join(' · ')}`)
  const valueCycles = cycles(g.files, (f) => g.value.get(f)!), typeCycles = cycles(g.files, all)
  console.log(`층 위반 ${layerViolations(g).length} · 값 순환 ${valueCycles.length} · 형식 포함 순환 묶음 크기 ${typeCycles.map((c) => c.length).join(',') || 0}`)
  console.log(`가장 많이 읽히는 파일: ${top([...fanIn], 10)}`)
  console.log(`가장 많이 읽는 파일: ${top(g.files.map((f) => [f, all(f).length]), 8)}`)
  console.log(`큰 파일(상한 ${budget.softLimit}바이트 넘음 — 괄호는 상한까지 남은 바이트):`)
  for (const [f, size] of [...sizes].filter(([, s]) => s > budget.softLimit).sort((a, b) => b[1] - a[1])) console.log(`  ${size} ${f} (${budget.files[f] === undefined ? '상한 없음!' : budget.files[f]! - size})`)
  // 순환도 끝 코드에 넣는다(머리말 2번 — 시험과 같은 기준): 값 순환은 0, 형식 포함 순환 묶음은 typeCycleMax까지
  const bad = [...layerViolations(g), ...valueCycles.map((c) => `값 순환: ${c.join(' ')}`), ...typeCycles.filter((c) => c.length > budget.typeCycleMax).map((c) => `형식 포함 순환 묶음 ${c.length}개 > 상한 ${budget.typeCycleMax}(arch-budget.json typeCycleMax): ${c.join(' ')}`), ...sizeViolations(sizes, budget)]
  for (const b of bad) console.log(`  ✗ ${b}`)
  process.exit(bad.length ? 1 : 0)
}
