/**
 * RUE P3 · D2 적용 — 채택한 섬마다 실행 글을 **정본에서 이끌어 냄**(메인 스레드 · 처리기 모듈 그래프 밖).
 * 맨 위 캔버스 상자를 섬별로 가르고(하위 패치는 #N canvas … #X restore 통째 · 배열 #A · `#X f` 폭은 앞 상자에 붙음 · 주석은 첫 섬),
 * 맨 위 connect는 섬 안 번호로 다시 매김 → 그 섬만의 .pd 글 → 트랙과 **같은 생성기**(pdRuntime)로 실행 글. 원래 정본·patch는 바꾸지 않음.
 * 못 가르면(섬을 넘는 선 · 덮지 않은 상자 · 원문 보존 레코드 · 옛 실행 글 판 · 평평한 글의 clear/disconnect) 이유와 함께 거절(원래 track 유지).
 */
import type { MusicPd } from './music-pd.ts'
import { parsePd, pdRuntime, PD_RUNTIME_V } from './pd-record.ts'
import { proposeIslands, type IslandProposal, type ProposeOpts } from './pd-island.ts'

export type SplitResult = { ok: true; texts: string[]; sources: string[] } | { ok: false; why: string }

export function splitIslands(pd: Pick<MusicPd, 'patch' | 'source' | 'use' | 'rt'>, islands: readonly (readonly string[])[]): SplitResult {
  if (islands.length < 2) return { ok: false, why: '섬이 둘 이상이어야 나눠요' }
  if (pd.source !== undefined && (pd.rt ?? 1) !== PD_RUNTIME_V) return { ok: false, why: `옛 실행 글 판(rt ${pd.rt ?? 1}) — 먼저 새 판으로 다시 만들기` }
  const text = pd.source ?? pd.patch, d = parsePd(text, pd.use ?? {})
  if (d.problems.length) return { ok: false, why: `정본을 읽지 못함: ${d.problems[0]}` }
  const top = d.nodes.filter((n) => n.canvasId === '')
  const owner = new Map<string, number>()
  islands.forEach((g, k) => g.forEach((id) => owner.set(id, k)))
  for (const n of top) {
    if (owner.has(n.nodeId)) continue
    if (n.kind === 'text') owner.set(n.nodeId, 0) // 주석 — 번호만 지킴
    else return { ok: false, why: `상자 #${n.nodeId}가 어느 섬에도 없음(편집으로 덩어리가 달라짐)` }
  }
  if (owner.size !== top.length) return { ok: false, why: '섬 목록에 없는 상자 번호가 있음' }
  // 섬 안 새 번호(원래 차례 유지)
  const newIdx = new Map<string, number>(), count = islands.map(() => 0)
  for (const n of top) { const k = owner.get(n.nodeId)!; newIdx.set(n.nodeId, count[k]!++) }
  const parts: string[][] = islands.map(() => [])
  const nodeAt = new Map(top.map((n) => [n.sourceSpan[0], n]))
  let cur = -1, skipTo = -1
  for (let r = 0; r < d.records.length; r++) {
    const rec = d.records[r]!
    if (rec.start < skipTo) continue // 하위 패치 안(통째로 넣음)
    if (d.file && r === 0) { for (const p of parts) p.push(rec.raw); continue }
    const n = nodeAt.get(rec.start)
    if (n) { cur = owner.get(n.nodeId)!; parts[cur]!.push(text.slice(n.sourceSpan[0], n.sourceSpan[1])); skipTo = n.sourceSpan[1]; continue }
    if (rec.canvas !== '') return { ok: false, why: `맨 위 밖 레코드를 가르지 못함(${rec.start})` }
    if (rec.kind === 'connect') {
      const [a, o, b, i] = rec.atoms.slice(1, 5)
      const ka = owner.get(a!), kb = owner.get(b!)
      if (ka === undefined || kb === undefined || ka !== kb) return { ok: false, why: `선 #${a} → #${b}가 섬을 넘음` }
      parts[ka]!.push(`${rec.lead}${rec.chunk ? rec.chunk + ' ' : ''}connect ${newIdx.get(a!)} ${o} ${newIdx.get(b!)} ${i};`)
      continue
    }
    if (rec.kind === 'arraydata' || (rec.kind === 'other' && rec.atoms[0] === 'f')) { if (cur < 0) return { ok: false, why: '앞 상자 없는 #A·#X f' }; parts[cur]!.push(rec.raw); continue }
    if (rec.kind === 'coords') { for (const p of parts) p.push(rec.raw); continue }
    return { ok: false, why: `맨 위 캔버스의 원문 보존 레코드(${rec.atoms.slice(0, 2).join(' ')}) — 가르지 않음` }
  }
  const sources = parts.map((p) => p.join('') + d.tail)
  const texts = sources.map((s) => (pd.source !== undefined ? pdRuntime(s, pd.use ?? {}).text : s))
  return { ok: true, texts, sources }
}

/** 섬 실행 1판의 제약(제안기 규칙 위에 더함 — 못 하면 원래 track): Pd → 앱 사건([s cw_out_…])은 섬 하나에만(사건 보고 세대가 엔진 하나 몫) */
export function execLimits(pd: Pick<MusicPd, 'patch' | 'source' | 'use' | 'rt'>, islands: readonly (readonly string[])[]): string[] {
  const s = splitIslands(pd, islands)
  if (!s.ok) return [s.why]
  const out = s.texts.filter((t) => /(^|[\s;])(s|send)\s+cw_out_/.test(t)).length
  return out > 1 ? ['앱으로 내보내는 [s cw_out_…]가 여러 섬에 있음 — 섬 실행 1판은 사건 보고를 섬 하나만(나누지 않음)'] : []
}

/** 제안 + 실행 제약 = 지금 적용할 수 있는 섬(없으면 이유) */
export function applicableIslands(track: { id: string; pd?: MusicPd }, opts: ProposeOpts = {}): { islands: string[][]; blocked: string[]; proposal: IslandProposal } {
  const proposal = proposeIslands(track, opts)
  if (!track.pd || proposal.blocked.length || proposal.islands.length < 2) return { islands: [], blocked: proposal.blocked.length ? proposal.blocked : ['나눌 덩어리가 하나뿐'], proposal }
  const lim = execLimits(track.pd, proposal.islands)
  return lim.length ? { islands: [], blocked: lim, proposal } : { islands: proposal.islands, blocked: [], proposal }
}
