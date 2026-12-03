/**
 * PD-LITE-01(사용자 11-19 22:13 "맥스는 오픈소스가 아니잖아 ... 퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자"):
 * 트랙 하나를 'Pd' 트랙으로 — 그 트랙 소리는 앱 안 Pure Data(libpd wasm)의 [dac~]가 낸다. 작품에는 패치 글(FUDI)만 둔다.
 * FUDI = Pd의 말(Pd MCP가 [netreceive]로 보내는 것과 같은 꼴): `obj x y 상자…;` `msg x y …;` `floatatom x y …;` `text x y …;` `connect a o b i;` `clear;`
 * 음: 시퀀서가 음마다 [r cw_pitch](MIDI) · [r cw_vel](0..1) · [r cw_gate](1/0)에 보낸다(단음 — 마지막 음). 기존 트랙 종류는 그대로(새 종류 하나 — ASSUMPTION PD-TRACK).
 * 보이스(W1 FX-07): 같은 음마다 [r cw_note]에 목록 `보이스 음높이 세기`(보이스 1..32 앱 배정 · 놓으면 세기 0) — [poly] 꼴이라 [route 1 2 …]·[unpack]·[clone -s 1 …]으로 받음.
 * 시각(W1 FX-08): 음 켬/끔은 블록 안 오프셋과 함께 Pd 시계로 감 — 표본 정확은 [vline~]처럼 Pd 논리 시간을 쓰는 패치만. [sig~]·[line~]은 Pd 규칙대로 블록 단위(pd-kernel.ts).
 */
/**
 * D1(2026-12-02 승인): source = 손실 없는 .pd 정본(있으면 patch는 그 실행 글 — pd-record.ts pdRuntime) · defs/use = abstraction·clone 정의 판(pd-defs.ts) · rt = 실행 글 판.
 * 없으면 예전 그대로(patch 하나가 정본 — 평평한 FUDI).
 */
import { fixShapeProblems, planShapeProblems, type PdIslandPlan } from './pd-island-plan.ts'
export interface MusicPd { patch: string
  source?: string; defs?: PdDefRec[]; use?: Record<string, number>; rt?: number
  /** RUE P1-io: [adc~ 1]부터 차례로 받을 소리 — 작품의 다른 트랙(자기 트랙도 됨) 채널. ch 0 = L · 1 = R(그 트랙 효과 줄 뒤 · 음량·팬 앞) · 2.. = 그 Pd 트랙의 [dac~ 3..].
   *  지연: 입력 표본은 정확히 64표본(Pd 블록 하나) 뒤 Pd에 닿는다(트랙 차례·고리와 무관 — 실시간 = WAV). 없으면 입력 없음(예전 그대로) */
  ins?: PdInput[]
  /** RUE P1-io: [dac~] 채널 수 2..8(없으면 2). 1·2 = 트랙 L·R, 3..은 다른 Pd 트랙의 입력 원천으로만(믹서로 가지 않음) */
  outs?: number
  /** RUE P1-io 검토 D2(사용자 12-02 "옛 작품은 효과 끈 채 열기 (권장)"): true면 이 Pd 트랙 소리가 체인 효과(필터·VCA·드라이브·딜레이·리버브)를 지남.
   *  없으면(P1-io 전에 저장된 작품) 예전 소리 그대로 — 효과 빠짐(효과 줄에 '꺼짐 — 켜면 들림'). 새로 만들거나 새로 Pd로 바꾼 트랙은 true(ASSUMPTION PD-FX-MARK) */
  fx?: boolean
  /** RUE P3 · D2 적용: 사람이 명시적으로 채택한 섬 실행 계획(없으면 원래 'track' — 트랙 = 섬 하나). 논리 그래프(source·patch)는 그대로 · model/pd-island-plan.ts */
  plan?: PdIslandPlan
  /** RUE P3 · 사용자 12-03 21시 승인 '섬 경계 고정': 늘 같은 섬이어야 하는 맨 위 상자 번호 묶음(사람이 정함 · 제안기·실행 계획이 지킴 · .pd 정본 아님) */
  islandFix?: string[][]
  /** 사용자 12-03 21:52: 분할 경계로 지정한 자리 — 상자 둘(맨 위 번호)이 서로 다른 섬이어야 함. 의미 보존과 부딪치면 의미 우선(이유·대안 표시) */
  islandCut?: string[][]
  /** 자동 섬 나누기 허용(없으면 작품 기본 music.pdIslandAuto를 따름) · 하위 패치(맨 위 상자 번호)마다 덮어쓰기 — 그 안쪽은 안쪽 덮어쓰기가 이김 */
  islandAuto?: boolean
  islandAutoSub?: Record<string, boolean> }
/** 새로 만드는 Pd 칸(효과가 들림 — 표지 fx) */
export const newPd = (patch: string): MusicPd => ({ patch, fx: true })
export interface PdInput { track: string; ch: number }
/** RUE P1.5: PdInput.track = '@app' → 앱 그래프 소리(소리 노드 FM·식 소리의 섞기, 듣는 음량 앞 · ch 0 L · 1 R). 같은 AudioContext 하나가 된 뒤의 길 — **실시간에만**(WAV는 조용함, 재현 불가 입력). ASSUMPTION PD-IO-APP */
export const PD_APP_SOURCE = '@app'
/** [adc~]·[dac~] 채널 상한(엔진 PDE_MAXCH와 같음) */
export const PD_IO_MAX = 8


/** D1 정의 판(모양만 — 검사·다루기는 pd-defs.ts. 소리 처리기 모듈 그래프에 D1 모듈을 넣지 않으려고 여기는 꼴만: pd-io-alloc 시험이 찾은 JIT 할당 회귀) */
export interface PdDefRec { name: string; version: number; text: string; sha256: string; origin?: { path: string; sha256: string }; from?: number }

export const PD_PATCH_MAX = 64000
/** 정본(source)에서 나온 실행 글 상한 — 정본 상한(pd-defs PD_SOURCE_MAX)과 같은 크기 + `#X `·`__pdx` 머리 몫(커널은 256 KiB 미만만 받음) */
export const PD_DERIVED_MAX = 256000

/**
 * 기본 패치(W1 검토 ⑨ — 새 Pd 트랙부터 화음): [r cw_note] → [route 1 … PD_DEFAULT_VOICES] → 보이스마다 [unpack f f]
 *   음높이 → mtof → osc~ + (×2 → osc~ × 0.5) → +~ → *~ ← 세기 × 0.12 → [\$1 15( → vline~(표본 정확 시작) · 모두 dac~ 좌우에 더함.
 * 보이스 9번부터(커널은 32까지 배정)는 [route]의 마지막 출구로 가서 소리 없음 — Pd 구조 칸 상태 줄이 알림(고치려면 route·보이스를 늘림).
 * 여덟로 고른 이유: 두 손 화음·패드 겹침이 대개 8음 안 · 상자 수(91)와 다시 짓기 시간을 키우지 않음. 단음 계약(cw_pitch·cw_vel·cw_gate)은 커널이 그대로 보낸다.
 * 저장된 작품의 패치 글은 바꾸지 않는다(예전 기본 패치로 만든 트랙은 그 글 그대로 — 단음).
 */
export const PD_DEFAULT_VOICES = 8
export const PD_DEFAULT_PATCH = (() => {
  const L = ['obj 20 20 r cw_note;', `obj 20 50 route ${Array.from({ length: PD_DEFAULT_VOICES }, (_, i) => i + 1).join(' ')};`, 'obj 20 400 dac~;'], C = ['connect 0 0 1 0;']
  for (let v = 0; v < PD_DEFAULT_VOICES; v++) {
    const x = 20 + v * 160, b = L.length // unpack mtof osc~ *2 osc~ *~0.5 +~ *~ *0.2 msg vline~
    L.push(`obj ${x} 90 unpack f f;`, `obj ${x} 120 mtof;`, `obj ${x} 160 osc~;`, `obj ${x + 60} 140 * 2;`, `obj ${x + 60} 170 osc~;`, `obj ${x + 60} 200 *~ 0.5;`, `obj ${x} 240 +~;`, `obj ${x} 330 *~;`,
      `obj ${x + 90} 120 * 0.12;`, `msg ${x + 90} 150 \\$1 15;`, `obj ${x + 90} 180 vline~;`)
    C.push(`connect 1 ${v} ${b} 0;`, `connect ${b} 0 ${b + 1} 0;`, `connect ${b + 1} 0 ${b + 2} 0;`, `connect ${b + 1} 0 ${b + 3} 0;`, `connect ${b + 3} 0 ${b + 4} 0;`, `connect ${b + 4} 0 ${b + 5} 0;`,
      `connect ${b + 2} 0 ${b + 6} 0;`, `connect ${b + 5} 0 ${b + 6} 1;`, `connect ${b + 6} 0 ${b + 7} 0;`, `connect ${b} 1 ${b + 8} 0;`, `connect ${b + 8} 0 ${b + 9} 0;`, `connect ${b + 9} 0 ${b + 10} 0;`,
      `connect ${b + 10} 0 ${b + 7} 1;`, `connect ${b + 7} 0 2 0;`, `connect ${b + 7} 0 2 1;`)
  }
  return [...L, ...C].join('\n')
})()

/** FUDI 문장 하나의 앞 낱말로 허락하는 것(pd-canvas 하위 패치에 가는 메시지만 — __dsp·__send 같은 실시간 명령은 작품에 두지 않음) */
const HEADS = new Set(['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text', 'connect', 'disconnect', 'clear', 'coords', 'array'])

/** 문장 나누기: 탈출하지 않은 ';'에서 끊음(메시지 상자 안 `\;`는 그대로) */
export function fudiStatements(patch: string): string[] {
  const out: string[] = []; let cur = ''
  for (let i = 0; i < patch.length; i++) {
    const c = patch[i]!
    if (c === '\\' && i + 1 < patch.length) { cur += c + patch[i + 1]; i++; continue }
    if (c === ';') { if (cur.trim()) out.push(cur.trim()); cur = ''; continue }
    cur += c
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** 작품에 넣기 전 검사(모양만 — Pd 자신이 상자를 만들고, 못 만든 상자는 깨진 상자로 남아 구조 보기에 보인다) */
export function pdProblems(c: unknown, at: string): string[] {
  const out: string[] = []
  if (!c || typeof c !== 'object' || Array.isArray(c)) return [`${at}: 객체가 아님`]
  for (const k of Object.keys(c)) if (!PD_KEYS.has(k)) out.push(`${at}.${k}: 모르는 칸`)
  const io = c as { ins?: unknown; outs?: unknown; fx?: unknown }
  if (io.fx !== undefined && typeof io.fx !== 'boolean') out.push(`${at}.fx: 참/거짓`)
  if (io.outs !== undefined && !(Number.isInteger(io.outs) && (io.outs as number) >= 2 && (io.outs as number) <= PD_IO_MAX)) out.push(`${at}.outs: 2..${PD_IO_MAX} 정수`)
  if (io.ins !== undefined) {
    if (!Array.isArray(io.ins) || io.ins.length > PD_IO_MAX) out.push(`${at}.ins: ${PD_IO_MAX}개까지의 목록`)
    else io.ins.forEach((x, i) => { const v = x as { track?: unknown; ch?: unknown } | null
      if (!v || typeof v !== 'object' || Object.keys(v).some((k) => k !== 'track' && k !== 'ch') || typeof v.track !== 'string' || !v.track || v.track.length > 128 || !Number.isInteger(v.ch) || (v.ch as number) < 0 || (v.ch as number) >= PD_IO_MAX) out.push(`${at}.ins[${i}]: { track: 트랙 id, ch: 0..${PD_IO_MAX - 1} }`) })
  }
  if ((c as { plan?: unknown }).plan !== undefined) out.push(...planShapeProblems((c as { plan?: unknown }).plan, `${at}.plan`))
  if ((c as { islandFix?: unknown }).islandFix !== undefined) out.push(...fixShapeProblems((c as { islandFix?: unknown }).islandFix, `${at}.islandFix`))
  { const q = c as { islandCut?: unknown; islandAuto?: unknown; islandAutoSub?: unknown }
    if (q.islandCut !== undefined && (!Array.isArray(q.islandCut) || q.islandCut.length > 64 || !q.islandCut.every((g) => Array.isArray(g) && g.length === 2 && g[0] !== g[1] && g.every((x) => typeof x === 'string' && /^\d{1,5}$/.test(x))))) out.push(`${at}.islandCut: 상자 둘씩 64개까지`)
    if (q.islandAuto !== undefined && typeof q.islandAuto !== 'boolean') out.push(`${at}.islandAuto: 참/거짓`)
    if (q.islandAutoSub !== undefined && (!q.islandAutoSub || typeof q.islandAutoSub !== 'object' || Array.isArray(q.islandAutoSub) || Object.keys(q.islandAutoSub).length > 256 || !Object.entries(q.islandAutoSub).every(([k, v]) => /^\d{1,5}(\/\d{1,5}){0,15}$/.test(k) && typeof v === 'boolean'))) out.push(`${at}.islandAutoSub: 하위 패치 상자 번호 → 참/거짓`) }
  const patch = (c as { patch?: unknown }).patch
  if (typeof patch !== 'string') return [...out, `${at}.patch: 글이 아님`]
  const derived = (c as { source?: unknown }).source !== undefined
  const tables = new Set(derived ? [...patch.matchAll(/(?:^|[;\n]\s*)(?:__send \S+ )?obj -?\d+ -?\d+ table (\S+)/g)].map((m) => m[1]!) : [])
  const max = derived ? PD_DERIVED_MAX : PD_PATCH_MAX // RUE P2: 정본에서 나온 실행 글은 정본 상한을 따름(그 판 생성기 글과 같아야 해 따로 지어낼 수 없음 — pd-defs pdStoreProblems)
  if (patch.length > max) out.push(`${at}.patch: ${max}자까지`)
  // oxlint-disable-next-line no-control-regex -- 탭·줄바꿈만 허락하는 ASCII 검사
  if (/[^\x09\x0a\x0d\x20-\x7e]/.test(patch)) out.push(`${at}.patch: ASCII 글만(Pd FUDI)`)
  fudiStatements(patch).forEach((st, i) => {
    let w = st.split(/\s+/)
    // D1 실행 글(source에서 나온 것)만: `__send pd-이름 <머리말>…`(하위 패치 안) · `__send 표이름 수…`(배열 값) — 다른 받는 이름·실시간 명령은 여전히 막음
    // D1 실행 글 판 2(source에서 나온 것만): `__pdx 1|0` 사이의 .pd 레코드 — 엔진이 Pd 파일 읽기 길로 지음(머리말·#X 머리말을 좁힘)
    if (derived && (w[0] === '__pdx' || w[0]!.startsWith('#'))) {
      if (w[0] === '__pdx') { if (w.length !== 2 || (w[1] !== '0' && w[1] !== '1')) out.push(`${at}.patch ${i + 1}번째 문장: __pdx 0|1`) }
      else if (w[0] === '#N') { if (w[1] !== 'canvas') out.push(`${at}.patch ${i + 1}번째 문장: #N은 canvas만`) }
      else if (w[0] === '#A') { if (!w.slice(1).every((x) => /^-?[\d.e+-]+$/.test(x))) out.push(`${at}.patch ${i + 1}번째 문장: #A는 수만`) }
      else if (w[0] !== '#X' || !PDX_HEADS.has(w[1]!)) out.push(`${at}.patch ${i + 1}번째 문장: 실행 글에 둘 수 없는 레코드 "${st.slice(0, 40)}"`)
      return
    }
    // D1 실행 글 판 1(옛 — rt 없음): `__send pd-이름 …` · `__send 표이름 수…`
    if (w[0] === '__send' && derived) {
      if (/^pd-(?:host|host\.pd|canvas)$/.test(w[1] ?? '')) { out.push(`${at}.patch ${i + 1}번째 문장: ${w[1]}은 앱 안 Pd의 숨은 캔버스 — __send로 보낼 수 없어요`); return } // 2차 검토 N1(엔진도 막음)
      if (/^pd-[A-Za-z_][\w.-]*$/.test(w[1] ?? '') && (HEADS.has(w[2]!) || w[2] === 'rename')) { if (w[2] === 'rename') return; w = w.slice(2) }
      else if (tables.has(w[1] ?? '') && w[1] !== 'pd' && w.slice(2).every((x) => /^-?[\d.e+-]+$/.test(x))) return // 'pd'(엔진을 부리는 쪽 길)는 배열 이름이어도 아님
      else { out.push(`${at}.patch ${i + 1}번째 문장: 하위 패치(pd-이름)·배열 값 밖의 __send`); return }
    }
    if (w[0] === '__pdx' || /^#[A-Z]$/.test(w[0]!)) { out.push(`${at}.patch ${i + 1}번째 문장: .pd 레코드 실행 글(__pdx·#X …)은 .pd 정본(source)과 함께만 — Pd 구조 칸의 정본 글로 고치세요`); return }
    if (w[0] === '__send') { out.push(`${at}.patch ${i + 1}번째 문장: 하위 패치 실행 글(__send …)은 .pd 정본(source)과 함께만 — Pd 구조 칸의 정본 글로 고치세요`); return }
    if (!HEADS.has(w[0]!)) out.push(`${at}.patch ${i + 1}번째 문장: 모르는 명령 "${st.slice(0, 40)}"`)
    else if (w[0] === 'connect' || w[0] === 'disconnect') { if (w.length !== 5 || !w.slice(1).every((x) => /^\d{1,5}$/.test(x))) out.push(`${at}.patch ${i + 1}번째 문장: connect a 출구 b 입구`) }
    else if (w[0] !== 'clear' && w[0] !== 'coords' && w[0] !== 'array' && !(w.length >= 3 && /^-?\d{1,5}$/.test(w[1]!) && /^-?\d{1,5}$/.test(w[2]!))) out.push(`${at}.patch ${i + 1}번째 문장: ${w[0]} x y …`)
  })
  return out
}
/** 판 2 실행 글의 #X 머리말(pd-record.ts PDX_HEADS와 같음 — 시험이 맞춤) */
export const PDX_HEADS = new Set(['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text', 'connect', 'restore', 'coords', 'array', 'f'])
const PD_KEYS = new Set(['patch', 'ins', 'outs', 'fx', 'source', 'defs', 'use', 'rt', 'plan', 'islandFix', 'islandCut', 'islandAuto', 'islandAutoSub']) // P1-io 칸 + D1 칸(합집합 — 합친 작품이 열리게)

/** 앱 안 Pd가 돌려준 구조(pde_graph JSON) */
export interface PdGraph { dsp: number; objects: { i: number; kind: 'obj' | 'msg' | 'atom' | 'text' | 'other'; x: number; y: number; in: number; out: number; ok: number; text: string
  /** PD-INTEG: 공통 조작 계층 GRAPH(pd-serve — desktop/patch-control-pd.cjs)가 더 주는 칸(앱 wasm pde_graph에는 없음 — 같은 꼴을 넓힘) */
  cls?: string; sigin?: number[]; sigout?: number[]; sub?: string }[]; connections: [number, number, number, number][] }

/**
 * 구조 → 같은 캔버스를 다시 짓는 FUDI 글(작품에 두는 '정본' 꼴 — MCP가 한 줄씩 보낸 글을 이걸로 바꿔 저장).
 * 숫자 상자의 폭·범위 같은 설정은 구조에 없어 기본 floatatom으로 다시 짓는다(ASSUMPTION PD-ATOM).
 */
export function graphToFudi(g: PdGraph): string {
  const lines: string[] = []
  for (const o of g.objects) {
    if (o.kind === 'obj') lines.push(`obj ${o.x} ${o.y}${o.text ? ' ' + o.text : ''};`)
    else if (o.kind === 'msg') lines.push(`msg ${o.x} ${o.y}${o.text ? ' ' + o.text : ''};`)
    else if (o.kind === 'atom') lines.push(`floatatom ${o.x} ${o.y} 5 0 0 0 - - - 0;`)
    else if (o.kind === 'text') lines.push(`text ${o.x} ${o.y}${o.text ? ' ' + o.text : ''};`)
    else lines.push(`text ${o.x} ${o.y} (다시 못 짓는 상자);`) // 차례(번호)를 지키려 자리만 남김
  }
  for (const [a, o, b, i] of g.connections) lines.push(`connect ${a} ${o} ${b} ${i};`)
  return lines.join('\n')
}

/** Blender 잇기 출력(면적 등)의 과녁이 Pd일 때의 moduleId — target.param = 그 트랙 Pd의 [r 이름] */
export const PD_LINK_MODULE = 'pd'
export const PD_RECEIVE_NAME = /^[A-Za-z_][A-Za-z0-9_-]{0,31}$/
