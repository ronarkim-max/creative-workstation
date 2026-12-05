/**
 * PERF-MAP-01: .cpuprofile → 자기 시간(self)·포함 시간(total) 위 함수 표. 파일·줄은 저장소 안 경로로 줄여 보임.
 *   node tools/perf/prof-top.ts .check/perf-prof/graph.cpuprofile [--top 25]
 */
import { readFileSync } from 'node:fs'
interface Node { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; hitCount: number; children?: number[] }
const file = process.argv[2]!, top = Number(process.argv[process.argv.indexOf('--top') + 1] || 25)
const p = JSON.parse(readFileSync(file, 'utf8')) as { nodes: Node[]; startTime: number; endTime: number; samples: number[]; timeDeltas: number[] }
const byId = new Map(p.nodes.map((n) => [n.id, n]))
const parent = new Map<number, number>()
for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
const total = p.samples.length, us = (p.endTime - p.startTime) / Math.max(1, total)
const key = (n: Node) => `${n.callFrame.functionName || '(익명)'} ${n.callFrame.url.replace(/^.*\/wt-rust-perf\//, '').replace(/^file:\/\//, '')}:${n.callFrame.lineNumber + 1}`
const self = new Map<string, number>(), incl = new Map<string, number>()
const hits = new Map<number, number>()
for (const s of p.samples) hits.set(s, (hits.get(s) ?? 0) + 1)
for (const [id, h] of hits) {
  const n = byId.get(id)!; self.set(key(n), (self.get(key(n)) ?? 0) + h)
  const seen = new Set<string>(); let cur: number | undefined = id
  while (cur !== undefined) { const k = key(byId.get(cur)!); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) ?? 0) + h) } cur = parent.get(cur) }
}
const pct = (v: number) => ((v / total) * 100).toFixed(1).padStart(5)
console.log(`${file} · 표본 ${total} · 약 ${((total * us) / 1e6).toFixed(1)}s`)
console.log('— 자기 시간 위')
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(`${pct(v)}%  ${k}`)
console.log('— 포함 시간 위(제품 파일만)')
for (const [k, v] of [...incl].filter(([k]) => k.includes('app/src/') || k.includes('desktop/')).sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(`${pct(v)}%  ${k}`)
