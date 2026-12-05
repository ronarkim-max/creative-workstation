/**
 * 음악 처리기 글(MUSIC-V1 · MUSIC-PRO 3): 배포본과 같은 묶음 함수(tools/music-worklet-bundle.ts)로 만든 글을 가짜 AudioWorklet 전역에서 돌림.
 * 옮겨 옴: src/loop/music-modules.test.ts '처리기 글: 다른 세대…'(처리기가 이제 rolldown 묶음이라 Node 쪽 묶음 함수가 필요 — 시험 내용은 같고 메시지만 새 형식).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { addTrack, paintSteps } from '../src/model/music-edit.ts'
import { emptyMusic, type MusicSection } from '../src/model/music.ts'
import { buildMusicWorklet } from './music-worklet-bundle.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const bass = (): MusicSection => { const m = addTrack(emptyMusic(), 'bass', id).music; return paintSteps(m, m.tracks[0]!.id, [0, 1, 2, 3], 'on') }

type Port = { postMessage: (x: unknown) => void; onmessage: null | ((m: { data: unknown }) => void) }
type Proc = { port: Port; process(i: unknown, o: Float32Array[][]): boolean; stale: number; e: { activeVoices(): number; frame: number } }
let code = ''
beforeAll(async () => { code = await buildMusicWorklet() }, 60_000)

/** 가짜 전역으로 처리기를 만듦. clock.frame = currentFrame(블록마다 우리가 올림) */
function load(epoch: number) {
  const posted: Record<string, unknown>[] = []
  class AWP { port: Port = { postMessage: (x: unknown) => posted.push(x as Record<string, unknown>), onmessage: null } }
  let P: new (o: unknown) => Proc = null!
  const clock = { frame: 0 }
  // currentFrame는 처리기 글 안에서 전역 이름 — 함수 인자로 넣으면 글이 다시 만들어져야 해서, 게터가 있는 with 대신 블록마다 새로 부르는 방식은 못 씀 → 인자 + 처리기 생성 뒤에도 바뀌게 프록시 객체의 값으로
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', '__clock', `with (__clock) {\n${code}\n}`)(AWP, (_n: string, c: typeof P) => { P = c }, 48000, new Proxy(clock, { has: (_t, k) => k === 'currentFrame', get: (t, k) => (k === 'currentFrame' ? t.frame : undefined) }))
  const p = new P({ processorOptions: { epoch } })
  const out = [[new Float32Array(128), new Float32Array(128)]]
  const block = () => { p.process([], out); clock.frame += 128 }
  return { p, posted, clock, block, send: (d: Record<string, unknown>) => p.port.onmessage!({ data: d }) }
}

describe('음악 처리기 글(묶음)', () => {
  it('묶음에 바깥 가져오기가 없음(처리기 파일 하나로 뜸)', () => {
    expect(code.length).toBeGreaterThan(1000)
    expect(/^\s*(import|export)\s/m.test(code)).toBe(false)
    expect(code).toContain("registerProcessor(\"cw-music\"")
  })
  it('처리기 글: 다른 세대(epoch) 메시지는 버림 · 같은 세대만 적용', () => {
    const { p, block, send } = load(3)
    const m = bass()
    send({ kind: 'play', epoch: 2, music: m, fromTick: 0 })
    block()
    expect(p.stale).toBe(1); expect(p.e.activeVoices()).toBe(0)
    send({ kind: 'play', epoch: 3, music: m, fromTick: 0 })
    block()
    expect(p.e.activeVoices()).toBe(1)
  })
  it('시계가 처리기 안: 메시지 없이 블록만 돌려도 계획이 이어지고(2마디) 모든 켜기가 목표 프레임에 · 보고에 계획·적용이 실림', () => {
    const { block, send, posted } = load(1)
    send({ kind: 'play', epoch: 1, music: bass(), fromTick: 0 })
    for (let i = 0; i < (48000 * 4) / 128; i++) block() // 4초 = 2마디(120 BPM)
    const reports = posted.filter((x) => x.kind === 'report') as unknown as { applied: number[]; sent: { kind: string; tick: number; n: number }[]; missed: number }[]
    const applied = reports.flatMap((r) => { const a: [number, number][] = []; for (let i = 0; i < r.applied.length; i += 3) a.push([r.applied[i + 1]!, r.applied[i + 2]!]); return a })
    const ons = reports.flatMap((r) => r.sent).filter((e) => e.kind === 'on')
    expect(ons.map((e) => e.tick / 960).slice(0, 8)).toEqual([0, 1, 2, 3, 16, 17, 18, 19])
    expect(applied.length).toBeGreaterThanOrEqual(8)
    for (const [t, a] of applied) expect(a).toBe(t)
    expect(reports.at(-1)!.missed).toBe(0)
    expect(posted.some((x) => x.kind === 'seg')).toBe(true)
  })
})

describe('묶음에 실리는 커널(MUSIC-PRO 5·7 — 실시간 길 = WAV 길)', () => {
  it('처리기가 마스터·드라이브 커널을 엔진에 넘김', () => {
    expect(code).toMatch(/function driveDsp\(/)
    expect(code).toMatch(/function masterDsp\(/)
    // CARDINAL-WASM-01: 랙 커널은 카디널 커널과 함께(트랙마다 고름) · PD-LITE-01: 그 바깥에 Pd 커널 — 마스터·드라이브는 그대로 넘김
    expect(code).toMatch(/withPd\(withCardinal\(cardinalRackKernel\(r, cardinalModule\), cardinalKernel\(r, cardinalModule\)\), pdIslandKernel\(pdKernel\(r, pdModule, epoch\), \{\s*SR: r,\s*mod: pdModule,\s*playing: \(\) => !!this\.p && this\.p\.playing\s*\}\)\),\s*masterDsp, driveDsp\)/) // CARDINAL-RACK-01: 랙도 Rack 엔진 wasm · RUE P1-msg: Pd 커널은 처리기 epoch(사건 세대 기준) · RUE P3: Pd 커널을 섬 커널이 감쌈(섬 계획 아니면 그대로)
    expect(code).toMatch(/function cardinalKernel\(/)
    expect(code).toMatch(/function pdKernel\(/)
    expect(code).toMatch(/function pdIslandKernel\(/)
  })
})
