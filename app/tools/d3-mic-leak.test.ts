/**
 * D3 검토 M1(P1) — 모니터링 허락 전 마이크 원음이 **전환 순간**에 스피커(= 마스터 출력 = "들은 그대로" 녹음)로 새지 않는가. 등급: logic(진짜 music-dsp + Pd wasm · 마이크 입력 0.5 일정).
 * 공격: 재생 중 원천 더함 · 모드 올림(Feature→Live) · 뮤트 풀기 · 솔로 · 보내기 0→1 · 모니터링 거둠(리턴 잔향 꼬리까지) · 막힌 채 원천 뺌(Pd 지연선 속 원음).
 * 판정: 전환 뒤 마스터 L·R 표본이 **정확히 0**(근사 아님). 대조: 모니터링을 허락하면 같은 길에서 소리가 남(시험이 무엇을 재는지 확인).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { musicDsp } from '../src/worklets/music-dsp.ts'
import { masterDsp } from '../src/worklets/master-dsp.ts'
import { driveDsp } from '../src/worklets/drive-dsp.ts'
import { pdKernel, withPd } from '../src/worklets/pd-kernel.ts'
import { engineGraph } from '../src/loop/music-graph.ts'
import type { MusicSection } from '../src/model/music.ts'
import { song, THRU, IMP } from './pd-io-fixture.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm')))
const MIC = [{ track: '@mic', ch: 0 }, { track: '@mic', ch: 1 }]
/** 원음을 Pd 지연선에 담아 0.3초 뒤 내보냄 — 원천을 빼도 속에 남은 원음 */
const DELAY = 'obj 10 10 adc~ 1 2;\nobj 10 40 delwrite~ dl 1000;\nobj 10 70 delread~ dl 300;\nobj 10 100 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 2 0 3 0;\nconnect 2 0 3 1;\n'

function engine() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const e = musicDsp(48000, 0, (r: number) => withPd({}, pdKernel(r, () => mod)), masterDsp, driveDsp) as any
  const L = new Float32Array(128), R = new Float32Array(128), mL = new Float32Array(128).fill(0.5), mR = new Float32Array(128).fill(0.5)
  let f = 0
  const set = (m: MusicSection, monitor = false) => e.graph(engineGraph(m, undefined, undefined, { micMonitor: monitor }))
  /** n블록 돌려 마스터 0 아닌 표본 수·피크 */
  const go = (n: number) => { let pk = 0, nz = 0; for (let i = 0; i < n; i++) { e.micIn(mL, mR); e.process(L, R, 128, f); f += 128; for (let j = 0; j < 128; j++) { const a = Math.max(Math.abs(L[j]!), Math.abs(R[j]!)); if (a > 0) nz++; if (a > pk) pk = a } } return { nz, pk } }
  return { e, set, go, prepare: () => e.prepare(128) }
}
const live = (m: MusicSection): MusicSection => ({ ...m, mic: { mode: 'live', channels: 2 } })
const withTrack = (m: MusicSection, id: string, f: (t: MusicSection['tracks'][number]) => MusicSection['tracks'][number]) => ({ ...m, tracks: m.tracks.map((t) => (t.id === id ? f(t) : t)) })
const retDelay = (m: MusicSection): MusicSection => ({ ...m, ret: { chain: [{ id: 'rd', type: 'delay', bypass: false, params: {} } as never], level: 1 } })

type Case = { name: string; a: MusicSection; b: MusicSection; aMonitor?: boolean; warm?: number }
const base = live(song([{ id: 'p', pd: { patch: THRU } }]))
const fed = withTrack(base, 'p', (t) => ({ ...t, pd: { ...t.pd!, ins: MIC } }))
const cases: Case[] = [
  { name: '재생 중 들리던 트랙에 원천 @mic 더함', a: base, b: fed },
  { name: '모드 올림 Feature → Live(원천은 이미 @mic)', a: { ...fed, mic: { mode: 'feature', channels: 2 } }, b: fed },
  { name: '모드 꺼짐 → Capture', a: (() => { const { mic: _m, ...r } = fed; return r as MusicSection })(), b: { ...fed, mic: { mode: 'capture', channels: 2 } } },
  { name: '뮤트 풀기', a: withTrack(fed, 'p', (t) => ({ ...t, mute: true })), b: fed },
  { name: '솔로(다른 트랙 솔로 → 마이크 트랙 솔로)', a: withTrack(live(song([{ id: 'p', pd: { patch: THRU, ins: MIC } }, { id: 'q', pd: { patch: IMP } }])), 'q', (t) => ({ ...t, solo: true })), b: withTrack(live(song([{ id: 'p', pd: { patch: THRU, ins: MIC } }, { id: 'q', pd: { patch: IMP } }])), 'p', (t) => ({ ...t, solo: true })) },
  { name: '보내기 0 → 1(리턴 딜레이)', a: retDelay(fed), b: retDelay(withTrack(fed, 'p', (t) => ({ ...t, mix: { ...t.mix, send: 1 } }))) },
  { name: '모니터링 거둠(보내기 1 · 리턴 딜레이 꼬리까지)', a: retDelay(withTrack(fed, 'p', (t) => ({ ...t, mix: { ...t.mix, send: 1 } }))), aMonitor: true, b: retDelay(withTrack(fed, 'p', (t) => ({ ...t, mix: { ...t.mix, send: 1 } }))) },
  { name: '간접(다른 Pd가 마이크 트랙 소리를 받음)에 원천 더함', a: live(song([{ id: 'p', pd: { patch: THRU } }, { id: 'i', pd: { patch: THRU, ins: [{ track: 'p', ch: 0 }, { track: 'p', ch: 1 }] } }])), b: live(song([{ id: 'p', pd: { patch: THRU, ins: MIC } }, { id: 'i', pd: { patch: THRU, ins: [{ track: 'p', ch: 0 }, { track: 'p', ch: 1 }] } }])) },
  { name: '막힌 채 원천 뺌(Pd 지연선 속 원음 0.3초)', a: live(song([{ id: 'p', pd: { patch: DELAY, ins: MIC } }])), b: live(song([{ id: 'p', pd: { patch: DELAY } }])), warm: 200 },
  { name: '막힌 채 모드 내림 Live → Feature(Pd 지연선 속 원음)', a: live(song([{ id: 'p', pd: { patch: DELAY, ins: MIC } }])), b: { ...live(song([{ id: 'p', pd: { patch: DELAY, ins: MIC } }])), mic: { mode: 'feature', channels: 2 } }, warm: 200 },
]

for (const c of cases) {
  it(`M1 전환: ${c.name} → 마스터 정확히 0`, () => {
    const x = engine()
    x.set(c.a, c.aMonitor === true); x.prepare()
    x.go(c.warm ?? 40)
    x.set(c.b, false)
    expect(x.go(200)).toEqual({ nz: 0, pk: 0 }) // 약 0.53초 — 램프·Pd 블록(+64)·지연선(0.3초)·리턴 꼬리를 모두 지남
  }, 120_000)
}

it('대조: 모니터링을 허락하면 같은 길에서 소리가 남 · 지연선 원음도 허락하면 나옴(위 0이 "아무것도 안 돎"이 아님)', () => {
  const x = engine(); x.set(base); x.prepare(); x.go(20); x.set(fed, true)
  expect(x.go(40).pk).toBeGreaterThan(0.4)
  const y = engine(); y.set(live(song([{ id: 'p', pd: { patch: DELAY, ins: MIC } }])), true); y.prepare()
  expect(y.go(200).pk).toBeGreaterThan(0.4) // delwrite~·delread~가 실제로 원음을 담음
  const z = engine(); z.set(retDelay(withTrack(fed, 'p', (t) => ({ ...t, mix: { ...t.mix, send: 1 } }))), true); z.prepare(); z.go(100)
  z.set(retDelay(withTrack(fed, 'p', (t) => ({ ...t, mix: { ...t.mix, send: 0 } }))), true) // 허락된 채 보내기만 끔 → 리턴 꼬리는 남아야(그래서 거둠의 0이 꼬리 비움 덕임을 확인)
  expect(z.go(40).nz).toBeGreaterThan(0)
}, 120_000)
