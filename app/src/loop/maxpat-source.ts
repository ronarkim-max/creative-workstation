/**
 * PK-15 (EPL-01 · BUILD_SPEC §15 1~2단계) — 사람이 만든 `.maxpat` 파일을 **실제 구조 그대로** 읽는다(읽기만).
 *
 * 무엇을 읽나: 패치(patcher)의 상자(box)·연결(patchline: 몇 번째 출구 → 몇 번째 입구)·상자 글(인자·@속성)·이름(varname)·
 * 하위 패치(상자 안의 patcher — `p`, bpatcher embed, gen~ 안의 dsp.gen 패치)·그 밖의 키 전부(코드·preset_data·
 * saved_attribute_attributes …는 해석하지 않은 채 `extra`에 그대로 — 버리는 것 없음).
 *
 * 정직(형식 근거): Cycling '74는 .maxpat JSON 명세를 공개하지 않는다(2026-11-09 확인 — 공식 문서 compat_doc는 "a single format
 * based on the JSON specification"이라고만 함, 포럼 "Specification for .maxpat JSON format?"·"…dependency_cache" 질문에 공식 답 없음).
 * 그래서 이 해석기는 ① Max가 실제로 저장한 파일 하나(Max 6.0.8 공개 예제: boxes/lines/patchline source·destination/
 * dependency_cache)와 ② 이 저장소 fixture(`fixtures/maxpat/`)로 확인한 모양만 "읽었다"고 주장한다. 하위 패치·bpatcher·gen~
 * codebox·preset_data의 키 모양은 **Max 9가 저장한 파일과 아직 대조하지 않았다**(FORMAT-UNVERIFIED → 실기기 단계 R1).
 * 모르는 키·모르는 모양은 지어내지 않고 `issues`에 남긴다.
 *
 * 원본 보호: 이 파일은 글을 받아 읽기만 한다(파일·Max에 아무것도 쓰지 않음). 지문은 받은 글의 UTF-8 바이트 SHA-256 —
 * 디스크 바이트 지문(BOM·줄바꿈까지)은 데스크톱이 따로 잰다(요청 PK-15-intake).
 */

export const MAXPAT_ADAPTER = 'maxpat-0.1'
/** 한 파일 상한(ASSUMPTION): cw_max_patch.js가 저장본을 읽는 상한과 같은 4 MB · 하위 패치 깊이 16 · 상자 20,000개 */
export const MAXPAT_MAX_CHARS = 4_000_000
export const MAXPAT_MAX_DEPTH = 16
export const MAXPAT_MAX_BOXES = 20_000

export interface MaxPoint { box: string; port: number }
export interface MaxLine { from: MaxPoint; to: MaxPoint; hidden: boolean; disabled: boolean }
export interface MaxBox {
  /** 파일 안 id(obj-12) — 그 패치 안에서만 유일 */
  id: string
  /** 파일 전체에서 유일한 자리: 하위 패치를 지나는 id 사슬(`/obj-40/obj-2`) */
  path: string
  maxclass: string
  /** 상자 글 그대로(newobj·message·comment). UI 상자(flonum 등)는 null */
  text: string | null
  /** 물체 종류: newobj면 글의 첫 낱말(줄임말은 풀어 씀 — p → patcher, t → trigger …), 아니면 maxclass */
  cls: string
  /** 글의 첫 낱말 그대로(줄임말 안 풂) */
  head: string
  /** 인자(@속성 앞까지) */
  args: string[]
  /** 글 안의 @속성 */
  attrs: Record<string, string[]>
  inlets: number
  outlets: number
  outlettype: string[]
  varname: string | null
  rect: [number, number, number, number] | null
  /** 위에 없는 키 전부(해석하지 않음 — code, preset_data, saved_attribute_attributes, name, embed …) */
  extra: Record<string, unknown>
  /** 상자 안의 패치(p · bpatcher embed · gen~ …) */
  sub: MaxPatcher | null
}
export interface MaxPatcher {
  /** 이 패치의 자리(`/` = 파일 맨 위, `/obj-40` = obj-40 안) */
  path: string
  classnamespace: string
  boxes: MaxBox[]
  lines: MaxLine[]
  extra: Record<string, unknown>
}
export interface MaxDependencyEntry { name: string; type: string | null; implicit: boolean; relpath: string | null }
export interface MaxpatSource {
  name: string
  /** 받은 글(UTF-8)의 SHA-256 */
  sha256: string
  chars: number
  appversion: { major: number; minor: number; revision: number } | null
  fileversion: number | null
  root: MaxPatcher
  /** 파일이 스스로 적어 둔 의존 목록(dependency_cache) — 파일의 주장일 뿐, 실제로 있는지는 analyze가 따로 봄 */
  dependencyCache: MaxDependencyEntry[]
  /** 읽으면서 본 이상한 곳(없는 상자를 가리키는 연결 등) — 고치지 않고 알림 */
  issues: string[]
  boxCount: number
}

/** Max 글의 줄임말(cw_max_patch.js ALIAS와 같은 뜻 — 신호 연산자는 쓴 그대로 둔다) */
export const MAX_ALIAS: Record<string, string> = { p: 'patcher', t: 'trigger', b: 'bangbang', s: 'send', r: 'receive', i: 'int', f: 'float', sel: 'select', v: 'value', del: 'delay', 's~': 'send~', 'r~': 'receive~' }

/** Max 상자 글을 낱말로: 공백으로 나누고 "…"는 한 낱말, `\,` `\;`는 글자 그대로 */
export function maxAtoms(text: string): string[] {
  const out: string[] = []
  let cur = '', quoted = false, has = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (c === '\\' && i + 1 < text.length) { cur += text[++i]; has = true; continue }
    if (c === '"') { quoted = !quoted; has = true; continue }
    if (!quoted && /\s/.test(c)) { if (has) out.push(cur); cur = ''; has = false; continue }
    cur += c; has = true
  }
  if (has) out.push(cur)
  return out
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const BOX_KEYS = new Set(['id', 'maxclass', 'text', 'numinlets', 'numoutlets', 'outlettype', 'varname', 'patching_rect', 'patcher'])
const PATCHER_KEYS = new Set(['boxes', 'lines', 'classnamespace'])

export type MaxpatParse = { ok: true; source: MaxpatSource } | { ok: false; error: string }

/** .maxpat 글 → 구조. 깨진 파일·패치가 아닌 JSON은 이유와 함께 거절(일부만 읽은 척하지 않음). */
export function parseMaxpat(text: string, name: string): MaxpatParse {
  if (typeof text !== 'string') return { ok: false, error: '글이 아니에요' }
  if (text.length > MAXPAT_MAX_CHARS) return { ok: false, error: `파일이 ${MAXPAT_MAX_CHARS / 1e6} MB보다 커요(읽지 않음)` }
  let doc: unknown
  try { doc = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) } catch (e) { return { ok: false, error: `JSON으로 읽을 수 없어요(깨졌거나 Max 5 이전 형식): ${e instanceof Error ? e.message.slice(0, 120) : ''}` } }
  if (!isObj(doc) || !isObj(doc.patcher)) return { ok: false, error: '맨 위에 "patcher"가 없어요 — .maxpat 패치가 아니에요' }
  const issues: string[] = []
  let count = 0
  const readPatcher = (p: Record<string, unknown>, path: string, depth: number): MaxPatcher => {
    if (depth > MAXPAT_MAX_DEPTH) throw new Error(`하위 패치가 ${MAXPAT_MAX_DEPTH}단보다 깊어요`)
    if (!Array.isArray(p.boxes)) throw new Error(`${path}: boxes가 목록이 아니에요`)
    const boxes: MaxBox[] = [], ids = new Set<string>()
    for (const raw of p.boxes) {
      const b = isObj(raw) && isObj(raw.box) ? raw.box : null
      if (!b || typeof b.id !== 'string' || typeof b.maxclass !== 'string') { issues.push(`${path}: 모양이 다른 상자 하나를 읽지 않음`); continue }
      if (!/^[\w.-]{1,64}$/.test(b.id)) { issues.push(`${path}: id ${JSON.stringify(b.id).slice(0, 40)}는 자리 이름으로 쓸 수 없는 글자가 있어 읽지 않음`); continue }
      if (ids.has(b.id)) { issues.push(`${path}: 같은 id ${b.id}가 둘 — 뒤의 것은 읽지 않음`); continue }
      if (++count > MAXPAT_MAX_BOXES) throw new Error(`상자가 ${MAXPAT_MAX_BOXES}개보다 많아요`)
      ids.add(b.id)
      const text = typeof b.text === 'string' ? b.text : null
      const atoms = text !== null && (b.maxclass === 'newobj') ? maxAtoms(text) : []
      const head = atoms[0] ?? b.maxclass
      const at = atoms.findIndex((a) => a.startsWith('@') && a.length > 1)
      const args = (at < 0 ? atoms.slice(1) : atoms.slice(1, at))
      const attrs: Record<string, string[]> = {}
      if (at >= 0) { let k = ''; for (const a of atoms.slice(at)) { if (a.startsWith('@') && a.length > 1) { k = a.slice(1); attrs[k] = [] } else if (k) attrs[k]!.push(a) } }
      const extra: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(b)) if (!BOX_KEYS.has(k)) extra[k] = v
      const r = Array.isArray(b.patching_rect) && b.patching_rect.length === 4 && b.patching_rect.every(finite) ? b.patching_rect as [number, number, number, number] : null
      const bpath = `${path === '/' ? '' : path}/${b.id}`
      boxes.push({
        id: b.id, path: bpath, maxclass: b.maxclass, text, cls: b.maxclass === 'newobj' ? (MAX_ALIAS[head] ?? head) : b.maxclass, head,
        args, attrs, inlets: finite(b.numinlets) ? b.numinlets : 0, outlets: finite(b.numoutlets) ? b.numoutlets : 0,
        outlettype: Array.isArray(b.outlettype) ? b.outlettype.map(String) : [], varname: typeof b.varname === 'string' ? b.varname : null, rect: r,
        extra, sub: isObj(b.patcher) ? readPatcher(b.patcher, bpath, depth + 1) : null,
      })
    }
    const lines: MaxLine[] = []
    for (const raw of Array.isArray(p.lines) ? p.lines : []) {
      const l = isObj(raw) && isObj(raw.patchline) ? raw.patchline : null
      const s = l && Array.isArray(l.source) ? l.source : null, d = l && Array.isArray(l.destination) ? l.destination : null
      if (!l || !s || !d || typeof s[0] !== 'string' || typeof d[0] !== 'string' || !finite(s[1]) || !finite(d[1])) { issues.push(`${path}: 모양이 다른 연결 하나를 읽지 않음`); continue }
      if (!ids.has(s[0]) || !ids.has(d[0])) { issues.push(`${path}: 연결 ${s[0]} → ${d[0]}이(가) 없는 상자를 가리킴 — 읽지 않음`); continue }
      lines.push({ from: { box: s[0], port: s[1] }, to: { box: d[0], port: d[1] }, hidden: l.hidden === 1 || l.hidden === true, disabled: l.disabled === 1 || l.disabled === true })
    }
    const extra: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(p)) if (!PATCHER_KEYS.has(k)) extra[k] = v
    return { path, classnamespace: typeof p.classnamespace === 'string' ? p.classnamespace : 'box', boxes, lines, extra }
  }
  let root: MaxPatcher
  try { root = readPatcher(doc.patcher, '/', 0) } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
  const av = doc.patcher.appversion
  const appversion = isObj(av) && finite(av.major) && finite(av.minor) && finite(av.revision) ? { major: av.major, minor: av.minor, revision: av.revision } : null
  const dependencyCache: MaxDependencyEntry[] = (Array.isArray(doc.patcher.dependency_cache) ? doc.patcher.dependency_cache : []).filter(isObj).filter((d) => typeof d.name === 'string')
    .map((d) => ({ name: String(d.name), type: typeof d.type === 'string' ? d.type : null, implicit: d.implicit === 1 || d.implicit === true, relpath: typeof d.patcherrelativepath === 'string' ? d.patcherrelativepath : null }))
  return { ok: true, source: { name, sha256: sha256Hex(text), chars: text.length, appversion, fileversion: finite(doc.patcher.fileversion) ? doc.patcher.fileversion : null, root, dependencyCache, issues, boxCount: count } }
}

/** 모든 패치(맨 위 + 하위)를 깊이 순서로 */
export function allPatchers(root: MaxPatcher): MaxPatcher[] {
  const out: MaxPatcher[] = []
  const walk = (p: MaxPatcher) => { out.push(p); for (const b of p.boxes) if (b.sub) walk(b.sub) }
  walk(root)
  return out
}
export const allBoxes = (root: MaxPatcher): MaxBox[] => allPatchers(root).flatMap((p) => p.boxes)

// ---- SHA-256 (FIPS 180-4) — 앱·시험·데스크톱이 같은 지문을 쓰도록 동기 구현(브라우저 SubtleCrypto는 비동기라) ----
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2])
export function sha256Hex(text: string): string {
  const msg = new TextEncoder().encode(text), bits = msg.length * 8
  const len = ((msg.length + 9 + 63) >> 6) << 6, buf = new Uint8Array(len)
  buf.set(msg); buf[msg.length] = 0x80
  const dv = new DataView(buf.buffer)
  dv.setUint32(len - 8, Math.floor(bits / 0x100000000)); dv.setUint32(len - 4, bits >>> 0)
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64)
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4)
    for (let i = 16; i < 64; i++) { const a = w[i - 15]!, b = w[i - 2]!; w[i] = (w[i - 16]! + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7]! + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) >>> 0 }
    let [a, b, c, d, e, f, g, hh] = h as unknown as [number, number, number, number, number, number, number, number]
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) >>> 0
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    h[0] = (h[0]! + a) >>> 0; h[1] = (h[1]! + b) >>> 0; h[2] = (h[2]! + c) >>> 0; h[3] = (h[3]! + d) >>> 0
    h[4] = (h[4]! + e) >>> 0; h[5] = (h[5]! + f) >>> 0; h[6] = (h[6]! + g) >>> 0; h[7] = (h[7]! + hh) >>> 0
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('')
}
