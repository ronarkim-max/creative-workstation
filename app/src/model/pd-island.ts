/**
 * RUE P2 — 실행 섬(island)과 섬 경계 계약의 **자리**(PD_UNIFIED_ENGINE_PLAN §2 · 명세 D2는 P3).
 * 편집 단위 = Pd 상자(작품 그래프 · 구조 보기) · 실행 단위 = 섬. 지금(P2)은 "Pd 트랙 = 섬 하나" — 기존 실행 경로 그대로(비교군·복구 경로로도 남김).
 * P3 분할기(AGP — 제안 우선)는 이 꼴을 채운다: 섬마다 상자 목록 · 경계 채널 · 계약 — 논리 그래프(작품)는 바꾸지 않고 실행 계획만.
 * 이 파일은 실행을 바꾸지 않는다(계획을 읽어 보이고·시험하는 자리).
 */
import type { MusicSection } from './music.ts'
import { parsePd } from './pd-record.ts'

/** 섬 경계 계약(§2) — 섬을 나눌 때 지켜야 하는 것. 지금 섬 하나 = 트랙이라 경계는 트랙 입출력(P1-io)뿐 */
export const ISLAND_CONTRACT = Object.freeze({
  /** 앞방향 오디오: 64프레임 블록 버퍼 · 같은 틱 안 위상 순서 → 추가 지연 0[추정 — P3 실측 대기] */
  audioBlock: 64,
  /** 섬을 넘는 고리(피드백)는 64표본 이상 */
  loopMin: 64,
  /** 섬을 넘는 메시지 = 시각 붙은 사건(D4 공통 사건) · 같은 논리 시각의 동기 왕복 없음 */
  messages: 'timestamped-events' as const,
  syncRoundTrip: false,
})

export interface PdIsland {
  id: string
  /** 지금은 트랙 하나(P3에서 트랙 안을 여러 섬으로 나눌 수 있음) */
  trackId: string
  /** 이 섬이 실행하는 상자(정본이 있으면 계층 nodeId 전부 · 없으면 맨 위 번호) */
  boxes: string[]
  /** 어떻게 정해졌나: 'track'(기본 — 트랙 = 섬 하나) · P3: 'proposed' | 'applied' */
  plan: 'track'
  /** 경계: 섬 밖과 주고받는 것(지금은 트랙 입출력 · 사건 이름) */
  boundary: { audioIn: number; audioOut: number; receives: string[]; sends: string[] }
}

const RX_R = /^(?:r|receive)\s+(\S+)/, RX_S = /^(?:s|send)\s+(\S+)/
/** 작품의 실행 섬(지금은 Pd 트랙마다 하나) — 실행 경로는 바꾸지 않음 */
export function pdIslands(music: MusicSection | undefined): PdIsland[] {
  const out: PdIsland[] = []
  for (const t of music?.tracks ?? []) {
    if (!t.pd) continue
    const src = t.pd.source
    const nodes = src !== undefined ? parsePd(src, t.pd.use ?? {}).nodes : null
    const texts = nodes ? nodes.map((n) => n.text) : t.pd.patch.split(';').map((x) => x.trim().replace(/^obj\s+-?\d+\s+-?\d+\s+/, '')).filter(Boolean)
    out.push({
      id: `island:${t.id}`, trackId: t.id, plan: 'track',
      boxes: nodes ? nodes.map((n) => n.nodeId) : texts.map((_, i) => String(i)),
      boundary: { audioIn: t.pd.ins?.length ?? 0, audioOut: t.pd.outs ?? 2, receives: [...new Set(texts.map((x) => RX_R.exec(x)?.[1]).filter((x): x is string => !!x))], sends: [...new Set(texts.map((x) => RX_S.exec(x)?.[1]).filter((x): x is string => !!x))] },
    })
  }
  return out
}

/** P3 1조각(D2 — 제안만): 섬 나눔 후보. 실행·작품은 바꾸지 않음 · 적용(plan 'applied')·스케줄러·L1 교체는 다음 조각 */
export interface IslandProposal {
  trackId: string
  /** 나눌 수 있으면 섬 둘 이상(맨 위 상자 nodeId 묶음, 하위 패치는 통째) · 못 나누면 [] */
  islands: string[][]
  /** 못 나누는 이유(하나라도 있으면 islands = []) — 화면·AI에 그대로 보임 */
  blocked: string[]
  /** 이름으로 묶인 것(자를 수 없는 의존): 이름 → 그 이름을 쓰는 맨 위 상자 */
  tiedBy: Record<string, string[]>
  /** 재빌드 시간·CPU는 PoC-0 실측 전이라 모름(지어내지 않음) */
  cost: 'unknown'
  /** 사람이 지정한 분할 경계(islandCut)마다: 지킬 수 있나 · 못 지키면 구체 원인과 대안(의미 보존이 먼저 — 사용자 12-03 21:52) */
  cuts?: { a: string; b: string; ok: boolean; why?: string; alt?: string }[]
}
export interface ProposeOpts {
  /** 자동 나누기 판단: 이 트랙의 자동 허용(작품 기본을 따른 값). 주면 자동 허용 안 된 상자(하위 패치 덮어쓰기 포함)는 서로 한 섬으로 묶음 — 사람 제안에는 안 줌 */
  auto?: boolean
}

// 이름으로 상태·메시지를 나누는 객체 — 같은 이름이면 같은 섬(Pd 메시지는 같은 논리 시각 동기 — 계약상 섬을 못 넘음)
const NAMED = new Set(['s', 'send', 'r', 'receive', 's~', 'send~', 'r~', 'receive~', 'throw~', 'catch~', 'v', 'value', 'table', 'tabread', 'tabread~', 'tabread4', 'tabread4~', 'tabwrite', 'tabwrite~', 'tabplay~', 'tabreceive~', 'tabsend~', 'tabosc4~', 'soundfiler', 'array', 'delwrite~', 'delread~', 'delread4~', 'vd~', 'text', 'qlist', 'textfile', 'bng', 'tgl', 'nbx', 'hsl', 'vsl', 'hradio', 'vradio', 'vu', 'cnv', 'knob'])
// 분석하지 않는 것 — 보이면 트랙 전체를 섬 하나로(보수적)
const LOCK: Record<string, string> = { 'block~': '[block~] — 캔버스 블록 크기·겹침', 'switch~': '[switch~] — 캔버스 DSP 켜고 끔', namecanvas: '[namecanvas] — 캔버스 이름 받기', pdcontrol: '[pdcontrol] — 캔버스 조회', expr: '[expr] 안 배열·값 이름 미분석', 'expr~': '[expr~] 안 이름 미분석', 'fexpr~': '[fexpr~] 안 이름 미분석', declare: '[declare] — 경로·라이브러리' }
// 아는 바닐라 객체(Pd 0.56) — 밖은 외부·모르는 객체라 못 나눔(보수적 · 빠진 바닐라는 제안이 덜 나올 뿐)
const KNOWN = new Set(['bang', 'b', 'float', 'f', 'symbol', 'int', 'i', 'list', 'trigger', 't', 'route', 'select', 'sel', 'pack', 'unpack', 'spigot', 'moses', 'until', 'print', 'change', 'swap', 'value', 'v', 'send', 's', 'receive', 'r', 'loadbang', 'metro', 'delay', 'del', 'timer', 'cputime', 'realtime', 'pipe', 'line', 'line~', 'vline~', 'random', 'makenote', 'stripnote', 'poly', 'notein', 'noteout', 'ctlin', 'ctlout', 'bendin', 'bendout', 'pgmin', 'pgmout', 'touchin', 'touchout', 'midiin', 'midiout', '+', '-', '*', '/', 'pow', 'max', 'min', '==', '!=', '>', '<', '>=', '<=', '&', '&&', '|', '||', '%', '<<', '>>', 'mod', 'div', 'sin', 'cos', 'tan', 'atan', 'atan2', 'sqrt', 'log', 'exp', 'abs', 'wrap', 'clip', 'mtof', 'ftom', 'dbtorms', 'rmstodb', 'dbtopow', 'powtodb', 'osc~', 'phasor~', 'cos~', 'tabosc4~', 'noise~', 'sig~', 'snapshot~', 'env~', 'threshold~', '+~', '-~', '*~', '/~', 'max~', 'min~', 'clip~', 'wrap~', 'abs~', 'sqrt~', 'rsqrt~', 'q8_sqrt~', 'q8_rsqrt~', 'exp~', 'log~', 'pow~', 'mtof~', 'ftom~', 'dbtorms~', 'rmstodb~', 'dbtopow~', 'powtodb~', 'samphold~', 'lop~', 'hip~', 'bp~', 'vcf~', 'bob~', 'rpole~', 'rzero~', 'rzero_rev~', 'cpole~', 'czero~', 'czero_rev~', 'biquad~', 'slop~', 'delwrite~', 'delread~', 'delread4~', 'vd~', 's~', 'send~', 'r~', 'receive~', 'throw~', 'catch~', 'tabread', 'tabwrite', 'tabread~', 'tabwrite~', 'tabread4', 'tabread4~', 'tabplay~', 'tabsend~', 'tabreceive~', 'table', 'array', 'dac~', 'adc~', 'inlet', 'outlet', 'inlet~', 'outlet~', 'fft~', 'ifft~', 'rfft~', 'rifft~', 'framp~', 'sigmund~', 'bonk~', 'fiddle~', 'readsf~', 'writesf~', 'soundfiler', 'samplerate~', 'print~', 'expr', 'expr~', 'fexpr~', 'bng', 'tgl', 'nbx', 'hsl', 'vsl', 'hradio', 'vradio', 'vu', 'cnv', 'knob', 'list_append', 'list_prepend', 'text', 'qlist', 'textfile', 'makefilename', 'symbol', 'key', 'keyup', 'keyname', 'netsend', 'netreceive', 'oscparse', 'oscformat', 'fudiparse', 'fudiformat', 'drawnumber', 'clone', 'block~', 'switch~', 'namecanvas', 'pdcontrol', 'declare'])
// 엔진 하나 안 전역 씨앗을 나눠 쓰는 객체(Pd 소스: x_misc.c makeseed · d_osc.c noise~ init · x_array.c array random) — 같은 섬(검토 P3-3a)
const SEEDED = new Set(['random', 'noise~'])
// 출구가 수·bang만 내는 것(이름을 바꾸는 'set …' 같은 메시지를 낼 수 없음) — 그 밖에서 이름 객체로 들어오는 선은 '실행 중 이름 바꿈 가능'(검토 P3-3b)
const SAFE_OUT = new Set(['f', 'float', 'int', 'i', '+', '-', '*', '/', 'pow', 'max', 'min', '==', '!=', '>', '<', '>=', '<=', '&', '&&', '|', '||', '%', '<<', '>>', 'mod', 'div', 'sin', 'cos', 'tan', 'atan', 'atan2', 'sqrt', 'log', 'exp', 'abs', 'wrap', 'clip', 'mtof', 'ftom', 'dbtorms', 'rmstodb', 'dbtopow', 'powtodb', 'random', 'line', 'metro', 'delay', 'del', 'timer', 'loadbang', 'bang', 'b', 'until', 'change', 'moses', 'snapshot~', 'env~', 'threshold~', 'samplerate~', 'nbx', 'hsl', 'vsl', 'knob', 'tgl', 'bng', 'hradio', 'vradio'])
// ~ 객체라도 출구로 목록·메시지를 낼 수 있는 것
const MSG_TILDE = new Set(['bonk~', 'sigmund~', 'fiddle~', 'inlet~', 'print~'])
const isWord = (a: string) => a !== '' && a !== '-' && a !== 'empty' && !/^-?\d/.test(a)

/** 트랙 하나의 나눔 후보 — 연결과 이름으로 이어진 맨 위 상자 덩어리. 보수적: 모르면 못 나눔 */
export function proposeIslands(track: Pick<MusicSection['tracks'][number], 'id' | 'pd'>, opts: ProposeOpts = {}): IslandProposal {
  const out: IslandProposal = { trackId: track.id, islands: [], blocked: [], tiedBy: {}, cost: 'unknown' }
  if (!track.pd) return out
  const doc = parsePd(track.pd.source ?? track.pd.patch, track.pd.use ?? {})
  const top = (id: string) => id.split('/')[0]!
  const units = doc.nodes.filter((n) => n.canvasId === '' && n.kind !== 'text').map((n) => n.nodeId)
  const up = new Map(units.map((u) => [u, u]))
  const find = (u: string): string => { let x = u; while (up.get(x) !== x) x = up.get(x)!; return x }
  const join = (a: string, b: string) => { if (up.has(a) && up.has(b)) up.set(find(a), find(b)) }
  const wires: { a: string; b: string; why: string; sink: string }[] = [] // 원인 설명용(분할 경계 지정이 못 지켜질 때)
  for (const e of doc.edges) { const a = top(e.from), b = top(e.to); join(a, b); if (a !== b) { const tn = doc.nodes.find((n) => n.nodeId === b), fn = doc.nodes.find((n) => n.nodeId === a); wires.push({ a, b, why: `선 #${a}[${fn?.text ?? ''}] → #${b}[${tn?.text ?? ''}]`, sink: /^(dac~|outlet~?|throw~)$/.test(tn?.cls ?? '') ? b : '' }) } }
  const names = new Map<string, Set<string>>()
  const tie = (name: string, unit: string) => { if (!up.has(unit)) return; const s = names.get(name) ?? new Set(); s.add(unit); names.set(name, s) }
  const defs = track.pd.defs ?? [], use = track.pd.use ?? {}
  // 한 캔버스 글(맨 위 또는 정의 안)의 상자를 같은 규칙으로 — 정의 안은 모두 인스턴스 상자 u 하나에 속함
  const nameUnits = new Set<string>()
  let dynamic = ''
  const scan = (d: ReturnType<typeof parsePd>, unitOf: (nodeId: string) => string, args: readonly string[] | null, depth: number) => {
    // 실행 중 이름 바꾸기: 이름 객체(tab*·delread~·throw~·[v]·GUI …)의 입구로 수·bang 밖 메시지가 올 수 있으면 새 이름을 모름 → 이름 쓰는 덩어리 전부 한 섬
    const byId = new Map(d.nodes.map((n) => [n.nodeId, n]))
    for (const e of d.edges) {
      const to = byId.get(e.to), from = byId.get(e.from)
      if (!to || !(NAMED.has(to.cls) || to.kind === 'floatatom' || to.kind === 'symbolatom' || to.kind === 'listbox')) continue
      if ((to.cls === 's' || to.cls === 'send') && e.inlet === 0) continue // [s 이름] 왼쪽 = 보낼 내용(이름 아님)
      const tw = from ? from.text.split(/\s+/) : []
      const safe = !!from && from.kind === 'obj' && (SAFE_OUT.has(from.cls) || ((from.cls === 't' || from.cls === 'trigger') && tw.slice(1).every((a) => /^(b|f|bang|float)$/.test(a))) || (from.cls.endsWith('~') && !MSG_TILDE.has(from.cls)))
      if (!safe) dynamic ||= `[${from ? from.text : '?'}] → [${to.text}] 이름을 실행 중 바꿀 수 있는 길`
    }
    // $0 = 맨 위는 패치 하나의 같은 이름(묶음) · 정의 안은 인스턴스마다 다른 이름(그 인스턴스 안에서만 — 이미 한 덩어리라 묶지 않음) · $1… = 인스턴스 인자로 바꿈, 못 바꾸면 못 나눔
    const sub = (a: string): string | null => { const x = a.replace(/\\\$/g, '$'); if (/^\$0/.test(x)) return args ? null : x; return /\$\d/.test(x) ? (args ? x.replace(/\$(\d)/g, (_, k: string) => args[Number(k) - 1] ?? '\u0000') : '\u0000') : x }
    const tieAtom = (a: string, u: string) => { const x = sub(a); if (x === null) return; if (x.includes('\u0000')) out.blocked.push(`이름 ${a} — 인자로 정해지는데 값을 모름`); else if (isWord(x)) { tie(x, u); nameUnits.add(u) } }
    for (const n of d.nodes) {
      if (n.kind === 'text') continue
      const u = unitOf(n.nodeId), atoms = n.text.split(/\s+/)
      const lock = LOCK[n.cls]
      if (lock) out.blocked.push(lock)
      else if (n.kind === 'abstraction' || n.kind === 'clone') {
        const ref = n.definitionRef ?? '', [nm, v] = ref.split('@') as [string, string | undefined]
        const def = defs.find((q) => q.name === nm && String(q.version) === v)
        if (!def) out.blocked.push(`[${n.cls}] — 정의가 작품에 없음`)
        else if (depth >= 8) out.blocked.push(`[${n.cls}] — 정의가 8겹 넘게 겹침`)
        else {
          const dd = parsePd(def.text, use)
          const raw = n.instanceArgs ?? [], lists: string[][] = n.kind === 'clone' ? (raw as string[][]) : [raw as string[]]
          for (const l of lists) scan(dd, () => u, l.map((x) => sub(x) ?? x), depth + 1)
        }
      }
      else if (n.supportStatus.level !== 'supported') out.blocked.push(`[${n.cls}] — ${n.supportStatus.why ?? '지원 범위 밖'}`)
      else if (n.kind === 'obj' && !KNOWN.has(n.cls) && !/^(list|pd)$/.test(n.cls)) out.blocked.push(`[${n.cls}] — 모르는 객체(외부·정의 없음)`)
      else if (n.kind === 'msg' && atoms.some((a) => a === ';' || a === '\\;')) out.blocked.push('메시지 상자의 ; — 받는 곳을 글이 정함')
      else if (n.kind === 'msg' && /^(send|set)$/.test(atoms[0] ?? '')) out.blocked.push(`메시지 [${atoms[0]} …] — 이름을 실행 중 바꿀 수 있음`)
      else if ((n.cls === 's' || n.cls === 'send' || n.cls === 's~' || n.cls === 'send~' || n.cls === 'throw~') && atoms.length < 2) out.blocked.push(`[${n.cls}] 이름 없음 — 실행 중 정해짐`)
      if (SEEDED.has(n.cls) || (n.cls === 'array' && atoms[1] === 'random')) tie('(엔진 전역 씨앗 [random]·[noise~]·[array random])', u)
      if (NAMED.has(n.cls)) nameUnits.add(u)
      if (n.kind === 'array') tieAtom(atoms[0]!, u)
      else if (n.kind === 'floatatom' || n.kind === 'symbolatom' || n.kind === 'listbox' || NAMED.has(n.cls)) for (const a of atoms.slice(n.kind === 'obj' ? 1 : 0)) tieAtom(a, u)
      if (n.kind === 'subpatch' || n.kind === 'graph') { const nm = d.canvases.find((c) => c.boxNodeId === n.nodeId)?.name; if (nm) tieAtom(`pd-${nm}`, u) }
    }
  }
  scan(doc, top, null, 0)
  // 사람이 고정한 섬 경계(사용자 12-03 21시 승인): 묶음마다 한 섬 — 없는 번호(지워 번호가 당겨짐)면 못 나눔(이유 — 다시 정하기)
  ;(track.pd.islandFix ?? []).forEach((g, k) => { const miss = g.filter((id) => !up.has(id)); if (miss.length) out.blocked.push(`고정 묶음 ${k + 1}의 상자 ${miss.map((x) => `#${x}`).join(' ')}가 없음(상자를 지우면 번호가 당겨짐) — 고정을 다시 정하세요`); else for (const id of g) tie(`(고정 ${k + 1}: 늘 같은 섬)`, id) })
  if (dynamic) for (const u of nameUnits) tie(`(${dynamic})`, u)
  // 자동 나누기(사용자 12-03 21:52): 자동 허용 안 된 맨 위 상자(하위 패치는 자기·안쪽 덮어쓰기)끼리 한 섬 — 그 영역은 자동으로 안 나눔
  if (opts.auto !== undefined) {
    const sub = track.pd.islandAutoSub ?? {}
    const allowed = (u: string) => { const own = sub[u] ?? opts.auto!; if (!own) return false; return !Object.entries(sub).some(([k, v]) => k.startsWith(`${u}/`) && v === false) }
    for (const u of units) if (!allowed(u)) tie('(자동 허용 안 함 영역)', u)
  }
  for (const [name, set] of names) { const us = [...set]; for (const u of us.slice(1)) join(us[0]!, u); if (us.length > 1) out.tiedBy[name] = us }
  out.blocked = [...new Set(out.blocked)]
  const cuts = track.pd.islandCut ?? []
  if (cuts.length) out.cuts = cuts.map(([a, b]) => explainCut(a!, b!))
  if (out.blocked.length) return out
  const groups = new Map<string, string[]>()
  for (const u of units) { const r = find(u); groups.set(r, [...(groups.get(r) ?? []), u]) }
  if (groups.size > 1) out.islands = [...groups.values()]
  return out

  /** 분할 경계 a | b: 다른 덩어리면 지킴, 같은 덩어리면 묶는 길(선·이름·씨앗·고정·자동 영역)을 찾아 원인 + 대안 */
  function explainCut(a: string, b: string): NonNullable<IslandProposal['cuts']>[number] {
    if (!up.has(a) || !up.has(b)) return { a, b, ok: false, why: `상자 #${!up.has(a) ? a : b}가 없음(주석이거나 지워져 번호가 당겨짐)`, alt: '경계를 다시 지정하세요' }
    if (out.blocked.length) return { a, b, ok: false, why: `이 트랙은 나눌 수 없음: ${out.blocked[0]}`, alt: '그 상자를 바꾸거나 빼면 다시 판단해요' }
    if (find(a) !== find(b)) return { a, b, ok: true }
    // 너비 우선: 상자 → 이웃(선 · 같은 이름 묶음)
    const nb = new Map<string, { to: string; why: string; alt: string }[]>()
    const add = (x: string, y: string, why: string, alt: string) => { for (const [p, q] of [[x, y], [y, x]] as const) { const l = nb.get(p) ?? []; l.push({ to: q, why, alt }); nb.set(p, l) } }
    const fanIn = (u: string) => new Set(wires.filter((w) => w.b === u).map((w) => w.a)).size
    for (const w of wires) add(w.a, w.b, w.why, w.sink && fanIn(w.sink) > 1 ? `공유하는 [${doc.nodes.find((n) => n.nodeId === w.sink)?.text}](#${w.sink})를 덩어리마다 하나씩 두면 나눌 수 있어요(소리 합은 같음)` : `${w.why}을 끊으면 나뉘지만 소리 뜻이 바뀌어요`)
    for (const [name, us] of Object.entries(out.tiedBy)) {
      const alt = name.startsWith('(고정') ? `${name.slice(1, -1)} 묶음을 풀면 돼요` : name === '(자동 허용 안 함 영역)' ? '그 영역의 자동 허용을 켜면 돼요' : name.startsWith('(엔진 전역 씨앗') ? '[random]·[noise~]를 한쪽 덩어리에만 두면 돼요' : name.startsWith('(') ? '그 메시지 길을 고정 이름([tabread 이름] 등)으로 바꾸면 돼요' : `이름 '${name}'을 쓰는 상자(${us.map((x) => `#${x}`).join(' ')})를 같은 쪽으로 함께 옮기거나 한쪽 이름을 바꾸면 돼요`
      for (const u of us.slice(1)) add(us[0]!, u, name.startsWith('(') ? name : `이름 '${name}'`, alt)
    }
    const prev = new Map<string, { from: string; why: string; alt: string }>([[a, { from: '', why: '', alt: '' }]]), q = [a]
    while (q.length && !prev.has(b)) { const x = q.shift()!; for (const e of nb.get(x) ?? []) if (!prev.has(e.to)) { prev.set(e.to, { from: x, why: e.why, alt: e.alt }); q.push(e.to) } }
    const steps: { why: string; alt: string }[] = []
    for (let x = b; x !== a && prev.get(x)?.from !== undefined && prev.get(x)!.from !== ''; x = prev.get(x)!.from) steps.unshift(prev.get(x)!)
    return { a, b, ok: false, why: `의미 보존이 먼저 — #${a}와 #${b}는 ${steps.map((s) => s.why).join(' · ') || '같은 덩어리'}로 이어져 같은 섬이어야 해요`, alt: [...new Set(steps.map((s) => s.alt))].join(' / ') }
  }
}
