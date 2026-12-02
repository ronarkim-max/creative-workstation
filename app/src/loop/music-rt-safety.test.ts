/**
 * MUSIC-PRO 2 실시간 안전 감사(보고서 「음악 워크스테이션 품질 설계」 적용 계획 2번 — Bencina·Doumler: 오디오 콜백 안에서 할당 금지).
 * (a) 소스 감시: 오디오 스레드가 블록마다 지나는 함수 본문(소리 엔진 · 랙 실행기 · 랙 모듈 process)에 쓰레기를 만드는 글이 없는지.
 *     함수 글(toString)을 직접 읽는다 — 처리기(cw-music)가 싣는 글과 같은 글. 보고 묶음(report)·메시지 처리(graph·events·cancel)는 대상 밖(설계상 허용).
 * (b) 블록 크기(64·128·256·512)를 바꿔도 같은 소리(조절 신호가 블록 rate가 아닌 곳 — 블록 rate 조절 신호는 항목 4에서 서브블록 rate로).
 * (c) 큰 블록을 한 번 받은 뒤에는 내부 버퍼를 다시 만들지 않음(노출 카운터) · 처리기는 renderQuantumSize로 미리 준비.
 */
import { describe, expect, it } from 'vitest'
import { musicFx } from '../worklets/music-fx.ts'
import { masterDsp } from '../worklets/master-dsp.ts'
import { driveDsp } from '../worklets/drive-dsp.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
// 처리기 입구 원문(MUSIC-PRO 3부터 rolldown 묶음의 입구 — 묶음 안 process 본문은 이 글 그대로 옮겨짐)
import CW_MUSIC_SRC from '../worklets/cw-music.ts?raw'
import { MUSIC_EXAMPLES, musicExample } from '../model/music-examples.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'
import { addTrack, toggleStep } from '../model/music-edit.ts'
import { defaultRack } from '../model/music-rack.ts'
import { engineGraph } from './music-graph.ts'
import { renderMusic } from './music-render.ts'

/** 할당·쓰레기를 만드는 글. 이름 → 정규식 */
const BANNED: [string, RegExp][] = [
  ['new 생성자', /\bnew\s+[A-Za-z_$]/],
  ['클로저(=>)', /=>/],
  ['function 식', /\bfunction\b/],
  ['배열 메서드(새 배열·크기 바뀜)', /\.(map|filter|slice|concat|splice|shift|unshift|push|flatMap|reduce|find|findIndex|join|split|fill\(\)\.map)\(/],
  ['Array/Object/JSON 도구', /\b(Array\.from|Array\.of|Object\.(keys|values|entries|fromEntries|assign)|JSON\.)/],
  ['펼침(...)', /\.\.\./],
  ['배열 글', /(^|[=(,:?]|return|\byield)\s*\[/m],
  ['객체 글', /(^|[=(,?]|return)\s*\{/m],
  ['글 만들기(템플릿)', /`/],
  ['글 이어 붙이기', /(["'])[^"'\n]*\1\s*\+|\+\s*["']/],
]
function violations(src: string): string[] {
  const out: string[] = []
  for (const [name, re] of BANNED) { const m = re.exec(src); if (m) out.push(`${name}: …${src.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}…`) }
  return out
}
/** src 안 i번째 '{'부터 짝 '}'까지(문자열·주석은 단순 무시 — 엔진 글에 중괄호 든 문자열 없음) */
function braceBody(src: string, open: number): string {
  let d = 0
  for (let i = open; i < src.length; i++) { const c = src[i]; if (c === '{') d++; else if (c === '}') { d--; if (d === 0) return src.slice(open + 1, i) } }
  throw new Error('짝 없는 중괄호')
}
function fnBody(src: string, name: string): string {
  const m = new RegExp(`function\\s+${name}\\s*\\(`).exec(src)
  if (!m) throw new Error(`함수 ${name} 없음`)
  return braceBody(src, src.indexOf('{', src.indexOf(')', m.index)))
}
/** 만드는 범위(create)에 정의된 도우미 중 process가 부르는 것 — 그 본문도 블록마다 돈다 */
function calledHelpers(src: string, body: string): [string, string][] {
  const out: [string, string][] = []
  const re = /const\s+([A-Za-z_$][\w$]*)\s*=\s*\(([^()]*)\)\s*=>\s*/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const name = m[1]!, at = m.index + m[0].length
    if (!new RegExp(`(^|[^\\w$.])${name.replace('$', '\\$')}\\(`).test(body)) continue
    if (src[at] === '{') out.push([name, braceBody(src, at)])
    else { const end = src.indexOf('\n', at); out.push([name, src.slice(at, end < 0 ? undefined : end)]) }
  }
  return out
}
/** 랙 모듈 구현 글에서 마지막 (io2, n) => { … } — 블록마다 부르는 process */
function rackProcessBody(src: string): string | null {
  const re = /\(\s*_?io2\s*,\s*_?n\s*\)\s*=>\s*\{/g
  let last = -1, m: RegExpExecArray | null
  while ((m = re.exec(src))) last = m.index + m[0].length - 1
  return last < 0 ? null : braceBody(src, last)
}

// 오디오 스레드가 블록마다 지나는 소리 엔진 함수(메시지·보고 처리는 뺌)
const DSP_HOT = ['process', 'modBlock', 'renderSpan', 'renderInst', 'renderFx', 'tailOnly', 'apply', 'noteOn', 'noteOff', 'applyLock', 'computeEff', 'chunk', 'smooth', 'snap', 'target', 'lim', 'ramp', 'glide']
const RACK_HOT = ['process', 'gather', 'fillBus', 'applyMaps', 'noteOn', 'noteOff']

describe('MUSIC-PRO 2 (a) 소스 감시 — 블록마다 도는 글에 할당 없음', () => {
  it('소리 엔진(music-dsp · 나눈 체인 효과 music-fx) 블록 경로', () => {
    const src = musicDsp.toString() + '\n' + musicFx.toString()
    const bad: string[] = []
    for (const f of DSP_HOT) for (const v of violations(fnBody(src, f))) bad.push(`${f} — ${v}`)
    expect(bad).toEqual([])
  })
  it('마스터(master-dsp)·드라이브(drive-dsp) 샘플 경로(MUSIC-PRO 5·7)', () => {
    const bad: string[] = []
    const ms = masterDsp.toString(), dr = driveDsp.toString()
    for (const f of ['step', 'meter', 'interpMax', 'biq', 'process']) for (const v of violations(fnBody(ms, f))) bad.push(`master.${f} — ${v}`)
    for (const f of ['process', 'processR', 'up', 'down', 'shape', 'wet', 'dry']) for (const v of violations(fnBody(dr, f))) bad.push(`drive.${f} — ${v}`)
    expect(bad).toEqual([])
  })
  it('랙 실행기(rack-dsp) 블록 경로', () => {
    const src = rackKernel.toString()
    const bad: string[] = []
    for (const f of RACK_HOT) for (const v of violations(fnBody(src, f))) bad.push(`${f} — ${v}`)
    expect(bad).toEqual([])
  })
  it('랙 모듈 구현 전부(각 process 본문)', () => {
    const bad: string[] = []
    let seen = 0
    for (const [k, f] of Object.entries(RACK_IMPLS)) {
      const body = rackProcessBody(f.toString())
      if (body === null) { bad.push(`${k} — process 글을 못 찾음`); continue }
      seen++
      for (const v of violations(body)) bad.push(`${k} — ${v}`)
      for (const [h, hb] of calledHelpers(f.toString(), body)) for (const v of violations(hb)) bad.push(`${k}.${h} — ${v}`)
    }
    expect(bad).toEqual([])
    expect(seen).toBe(Object.keys(RACK_IMPLS).length)
  })
  it('감시기 자체: 금지 글을 실제로 잡음(감시가 비어 있지 않음)', () => {
    for (const s of ['const a = []', 'x.map((y) => y)', 'const o = { a: 1 }', 'q.shift()', 'f(...xs)', 'new Float32Array(4)', 'a.push(1)', 'return [a, b]', "p[ix['an' + (l + 1)]]"]) expect(violations(s).length, s).toBeGreaterThan(0)
    for (const s of ['a[i] = b[c[i]]', 'for (let i = 0; i < n; i++) { L[i] = 0 }', 'if (x) { y = 1 }', 'const v = c ? a[i] : b[i]']) expect(violations(s), s).toEqual([])
  })
  it('처리기(cw-music)는 블록 크기를 출력 버퍼 길이로 · renderQuantumSize로 미리 준비(128 가정 없음)', () => {
    const proc = braceBody(CW_MUSIC_SRC, CW_MUSIC_SRC.indexOf('{', CW_MUSIC_SRC.indexOf('process(inputs'))) // RUE P1.5: 입력을 읽게 되어 이름이 바뀜(검사 내용 그대로)
    expect(CW_MUSIC_SRC.indexOf('process(inputs')).toBeGreaterThanOrEqual(0) // P1.5 검토: 이름을 못 찾으면 indexOf −1이 파일 첫 중괄호를 잡음 — 찾았는지 바로 확인
    expect(proc).toMatch(/L\.length/)
    expect(proc).not.toMatch(/\b128\b/)
    expect(CW_MUSIC_SRC).toMatch(/this\.e\.prepare\(rq\)/)
    expect(CW_MUSIC_SRC).toMatch(/renderQuantumSize/)
  })
})

let nid = 0
const id = (p: string) => `${p}-${++nid}`
function rackSong(): MusicSection {
  let m = emptyMusic(2)
  m = addTrack(m, 'bass', id).music
  const t = m.tracks[0]!
  for (const s of [0, 3, 6, 8, 11, 14]) m = toggleStep(m, t.id, s)
  return { ...m, tracks: m.tracks.map((x) => ({ ...x, rack: defaultRack(id) })) }
}
const maxDiff = (a: Float32Array, b: Float32Array) => { let d = 0; for (let i = 0; i < a.length; i++) { const x = Math.abs(a[i]! - b[i]!); if (x > d) d = x } return d }
/** 블록 rate 조절 신호(LFO·엔벨로프·S&H·팔로워)가 있는 트랙은 블록 크기에 따라 달라지는 것이 지금 설계(항목 4가 서브블록으로 바꿈) — 그 예시는 따로 표시 */
const BLOCK_RATE_MODS = new Set(['lfo', 'env', 'sh', 'follower'])
const hasBlockRate = (m: MusicSection) => m.tracks.some((t) => t.chain.some((x) => BLOCK_RATE_MODS.has(x.type)))

describe('MUSIC-PRO 2 (b) 블록 크기를 바꿔도 같은 소리', () => {
  const sizes = [64, 128, 256, 512]
  it('랙 기본 패치: 64·128·256·512 블록 → 비트 같음', () => {
    const m = rackSong()
    const ref = renderMusic(m, { block: 128, tail: 0.5 })
    for (const b of sizes) { const r = renderMusic(m, { block: b, tail: 0.5 }); expect(maxDiff(r.L, ref.L), `block ${b}`).toBe(0); expect(maxDiff(r.R, ref.R), `block ${b}`).toBe(0); expect(r.applied).toEqual(ref.applied) }
  })
  it('블록 rate 조절 신호가 없는 예시: 비트 같음 · 있는 예시: 음 켜기 프레임은 같음(소리 차이는 항목 4 범위 — 기록)', { timeout: 60_000 }, () => {
    let fixedChecked = 0
    for (const ex of MUSIC_EXAMPLES) {
      const m = musicExample(ex.id, id)
      const ref = renderMusic(m, { block: 128, tail: 0.5 })
      for (const b of sizes) {
        const r = renderMusic(m, { block: b, tail: 0.5 })
        expect(r.applied, `${ex.id} block ${b}`).toEqual(ref.applied)
        if (!hasBlockRate(m)) expect(maxDiff(r.L, ref.L), `${ex.id} block ${b}`).toBe(0)
      }
      if (!hasBlockRate(m)) fixedChecked++
    }
    expect(fixedChecked).toBeGreaterThan(0)
  })
})

describe('MUSIC-PRO 2 (c) 버퍼는 한 번만 커짐', () => {
  it('prepare(512) 뒤 64~512 블록을 섞어 돌려도 다시 만들지 않음 · 처음 큰 블록에서 한 번만', () => {
    const sr = 48000, m = musicExample(MUSIC_EXAMPLES[0]!.id, id)
    const a = musicDsp(sr, 0, (r: number) => rackKernel(r, RACK_IMPLS))
    a.prepare(512)
    a.graph(engineGraph(m, { tick: 0, frame: 0 }))
    const g0 = a.bufferGrows
    const L = new Float32Array(512), R = new Float32Array(512)
    let f = 0
    for (const n of [128, 512, 64, 256, 512, 96, 333, 128]) { a.process(L.subarray(0, n), R.subarray(0, n), n, f); f += n }
    expect(a.bufferGrows).toBe(g0)
    const b = musicDsp(sr, 0)
    b.graph(engineGraph(m, { tick: 0, frame: 0 }))
    const h0 = b.bufferGrows
    f = 0
    for (const n of [128, 512, 64, 512, 256]) { b.process(L.subarray(0, n), R.subarray(0, n), n, f); f += n }
    expect(b.bufferGrows).toBe(h0 + 1)
  })
})
