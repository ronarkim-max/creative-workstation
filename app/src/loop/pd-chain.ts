/**
 * W2-AI(마스터 플랜 3절 B · 사용자 12-02 "원인 사슬을 Pd·TD 받은 값까지"): 다단 사건 장부(mesh-chain ChainTracker)의 단계(hop)를
 * **앱 안 Pd**와 **TD가 계산해 돌려보낸 값(/cw/td)** 까지 넓힌다. 새 장부·새 화면 없음 — 기존 Hop·observe·side 그대로.
 *
 *  - TD 보내기의 다음 입력에 TD 되돌림 값(/cw/td/<이름>)을 넣는다. 받기 노드가 있으면 이미 그 노드(hopVia 'unknown'),
 *    없고 앱 안 Pd가 [r cw_td_<이름>]으로 들으면 가상 받기 `tdback:<이름>`(td-back-run이 받은 값을 이 열쇠로 관찰).
 *    근거 = 'unknown'(TD 안 계산 길은 구조에서 안 보임 — 기존 /cw/td 받기와 같은 말).
 *  - 앱 안 Pd 단계: 보내기 = TD 값을 그 트랙 [r cw_td_<이름>]에 넘긴 곁길(write `pd-in:<트랙>:cw_td_<이름>`) →
 *    다음 입력 = 같은 트랙의 Pd 받기([s cw_out_…] 값) 중 **패치 구조로 닿는 것만**(선 · 같은 이름 [s]/[r] · [s~]/[r~] · [throw~]/[catch~]).
 *    닿지 않으면 짝짓지 않음(hopVia와 같은 규칙: 구조가 있는데 아래가 아니면 다음 입력이 아님) ·
 *    하위 패치·메시지 [; 이름] 보내기처럼 글에서 길을 다 못 보면 판정 전에 'unknown'(그렇게 적음 — 1차 검토 D2).
 *  - 짝짓기는 기존 장부 그대로 시각 순서(Pd가 사건 ID를 돌려주지 않음). 같은 [s]에 다른 원천도 닿으면 why에 적는다(그 변화일 수 있음).
 */
import type { NodeId, Project } from '../model/types.ts'
import type { Hop, HopRead } from './mesh-chain.ts'
import { isMeshRead } from './mesh.ts'
import { PD_PREFIX, TD_BACK_PATH, pdTdNames } from './td-back.ts'
import { pdSourcePath } from '../model/links.ts'
import { fudiStatements } from '../model/music-pd.ts'

export const tdBackReadId = (name: string): NodeId => `tdback:${name}`
export const pdInWrite = (trackId: string, recv: string): NodeId => `pd-in:${trackId}:${recv}`
const TD_WHY = 'TD가 /cw/td로 보내는 값 — TD 안 계산 길은 구조에서 안 보임'

interface Box { text: string; cls: string; arg: string }
const WIRELESS: Record<string, string> = { s: 'r', send: 'r', 's~': 'r~', 'throw~': 'catch~' }
const RECV = new Set(['r', 'receive', 'r~', 'catch~'])
const norm = (c: string) => (c === 'receive' ? 'r' : c)

/** Pd 패치 글에서 [r recv]가 [s send]에 닿는가. 'unknown' = 글로 길을 다 못 봄 */
export function pdReach(patch: string, recv: string, send: string): { reach: 'yes' | 'no' | 'unknown'; why: string; others: string[] } {
  const st = fudiStatements(patch).map((s) => s.split(/\s+/))
  const boxes: Box[] = [], conns: [number, number][] = []
  let hidden = ''
  for (const w0 of st) {
    // D1 실행 글: 판 2 `#X …`(맨 위 레코드) · `#N canvas`(하위 패치) · 판 1 `__send pd-…`(하위 패치 안)
    if (w0[0] === '__pdx') continue
    if (w0[0] === '#N' || w0[0] === '#A' || w0[0] === '__send') { hidden ||= '하위 패치'; continue }
    const w = w0[0] === '#X' ? w0.slice(1) : w0
    const h = w[0]!
    if (h === 'connect' && w.length === 5) { conns.push([Number(w[1]), Number(w[3])]); continue }
    if (h === 'connect' || h === 'disconnect' || h === 'clear' || h === 'coords' || h === 'array') continue
    if (h === 'canvas' || h === 'restore') hidden ||= '하위 패치'
    const text = w.slice(3).join(' ')
    if (h === 'msg' && /\\;/.test(text)) hidden ||= '메시지 [; 이름] 보내기'
    boxes.push({ text, cls: h === 'obj' ? norm(w[3] ?? '') : `#${h}`, arg: w[4] ?? '' })
  }
  // W2-AI 1차 검토 D2: 하위 패치 안 상자·선은 따로 번호를 세므로 한 목록으로 읽으면 바깥 선으로 잘못 읽힘 — 판정 전에 '모름'(지어낸 길로 짝짓지 않음)
  if (hidden) return { reach: 'unknown', why: `${hidden}가 있어 Pd 글로 길을 다 못 봄 — 이어지는지 모름`, others: [] }
  const fwd = boxes.map(() => [] as number[])
  for (const [a, b] of conns) if (fwd[a] && boxes[b]) fwd[a]!.push(b)
  boxes.forEach((b, i) => { const to = WIRELESS[b.cls]; if (to) boxes.forEach((x, j) => { if (x.cls === to && x.arg === b.arg) fwd[i]!.push(j) }) })
  const start = boxes.flatMap((b, i) => (b.cls === 'r' && b.arg === recv ? [i] : []))
  const goal = new Set(boxes.flatMap((b, i) => ((b.cls === 's' || b.cls === 'send') && b.arg === send ? [i] : [])))
  const seen = new Set(start), q = [...start]
  while (q.length) for (const j of fwd[q.shift()!]!) if (!seen.has(j)) { seen.add(j); q.push(j) }
  const hit = [...goal].some((g) => seen.has(g))
  // 같은 [s]에 닿는 다른 원천(들어오는 선·이름 없는 상자) — 그 변화와 섞일 수 있음
  const back = boxes.map(() => [] as number[]); fwd.forEach((to, i) => to.forEach((j) => back[j]!.push(i)))
  const up = new Set<number>(goal), uq = [...goal]
  while (uq.length) for (const j of back[uq.shift()!]!) if (!up.has(j)) { up.add(j); uq.push(j) }
  const others = [...up].filter((i) => !back[i]!.length && !start.includes(i) && !RECV.has(boxes[i]!.cls)).map((i) => boxes[i]!.text).slice(0, 3)
  if (hit) return { reach: 'yes', why: `Pd 패치에서 [r ${recv}]가 선·[s]/[r] 이름으로 [s ${send}]에 닿음`, others }
  return { reach: 'no', why: '', others }
}

/**
 * meshHops 결과에 Pd·TD 되돌림 단계를 더한 새 목록(원래 목록은 안 바꿈).
 * TD 보내기마다 다음 입력에 가상 받기(tdback:<이름> — 받기 노드가 없고 Pd가 듣는 이름만) · Pd 곁길 단계(다음 입력 = 구조로 닿는 Pd 받기가 있을 때만).
 */
export function withPdHops(hops: readonly Hop[], p: Project): Hop[] {
  const c = p.composition
  const reads = c.nodeOrder.filter((id) => isMeshRead(c.nodes[id])).map((id) => ({ id, b: c.nodes[id]!.external! }))
  const tdRead = (name: string) => reads.find((r) => r.b.program === 'td' && r.b.path === TD_BACK_PATH && 'chan' in r.b && r.b.chan === name)?.id
  const virt: HopRead[] = [], pdHops: Hop[] = []
  for (const t of p.music?.tracks ?? []) {
    if (!t.pd) continue
    for (const name of pdTdNames(t.pd.patch)) {
      const feed = tdRead(name) ?? tdBackReadId(name), recv = PD_PREFIX + name
      if (feed.startsWith('tdback:') && !virt.some((v) => v.read === feed)) virt.push({ read: feed, via: 'unknown', why: TD_WHY })
      const next: HopRead[] = reads.flatMap((r) => {
        if (r.b.program !== 'pd' || r.b.path !== pdSourcePath(t.id) || !('chan' in r.b)) return []
        const x = pdReach(t.pd!.patch, recv, r.b.chan)
        if (x.reach === 'no') return []
        const mix = x.others.length ? ` · 같은 [s]에 다른 원천도 닿음(${x.others.join(', ')}) — 시각 순서로 짝지어 그 변화일 수 있음` : ''
        return [{ read: r.id, via: x.reach === 'yes' ? 'structure' : 'unknown', why: x.why + mix }]
      })
      if (next.length) pdHops.push({ write: pdInWrite(t.id, recv), program: 'pd', feeds: [feed], reads: next })
    }
  }
  const out = hops.map((h) => (h.program === 'td' && virt.length ? { ...h, reads: [...h.reads, ...virt.filter((v) => !h.reads.some((r) => r.read === v.read))] } : h))
  return [...out, ...pdHops]
}
