/**
 * PD-12 GAP-025: MIDI 들어오는 길 두 가지 — 둘 다 loop/midi-input.ts의 같은 장부(midiInputs.receive)로.
 *  - 진짜 장치: Web MIDI(`navigator.requestMIDIAccess`, sysex 없음). **사람이 "MIDI 장치 켜기"를 누를 때만** 요청한다(자동으로 장치를 열지 않음).
 *    장치가 빠지면(statechange disconnected) 그 장치의 지금 값을 지운다(기록은 남김).
 *  - 가짜(시험): 주소에 `?fakeMidi=1`이 있을 때만 `window.cwFakeMidi.cc(채널, 번호, 값)`이 생긴다. 받은 것은 'fake'로 표시되어
 *    노드 이름·상태 글에 "가짜 MIDI(시험)"가 붙는다(진짜처럼 보이지 않게). 장치가 없는 컴퓨터·자동 시험은 이것으로.
 */
import { midiInputs, parseCc } from '../loop/midi-input.ts'

export const FAKE_PORT = '가짜 MIDI 장치'
type MidiInputLike = { name?: string | null; onmidimessage: ((e: { data: Uint8Array }) => void) | null }
type MidiAccessLike = { inputs: Map<string, MidiInputLike>; onstatechange: ((e: { port: { type: string; state: string; name?: string | null } }) => void) | null }

let access: MidiAccessLike | null = null
let fakeOn = false

export const midiDevice = {
  /** 이 화면에서 MIDI를 쓸 수 있나(브라우저·데스크톱이 Web MIDI를 주나) */
  get supported() { return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator },
  get connected() { return access !== null },
  get fake() { return fakeOn },
  /** 진짜 장치 켜기(사람이 누를 때). 장치 이름 목록을 돌려준다 */
  async connect(): Promise<{ ok: true; ports: string[] } | { ok: false; reason: string }> {
    if (!this.supported) return { ok: false, reason: '이 화면은 Web MIDI를 지원하지 않아요' }
    try {
      const a = await (navigator as unknown as { requestMIDIAccess(o: { sysex: boolean }): Promise<MidiAccessLike> }).requestMIDIAccess({ sysex: false })
      access = a
      const wire = () => { for (const input of a.inputs.values()) { const name = input.name || 'MIDI 장치'; input.onmidimessage = (e) => { const cc = parseCc(e.data); if (cc) midiInputs.receive({ port: name, ...cc, source: 'device' }) } } }
      wire()
      a.onstatechange = (e) => { if (e.port.type === 'input') { if (e.port.state === 'disconnected') midiInputs.unplug(e.port.name || 'MIDI 장치'); wire() } }
      return { ok: true, ports: [...a.inputs.values()].map((x) => x.name || 'MIDI 장치') }
    } catch (err) {
      return { ok: false, reason: `MIDI를 열지 못했어요(권한이 없거나 장치 문제): ${err instanceof Error ? err.message : String(err)}` }
    }
  },
}

/** `?fakeMidi=1`에서만 시험용 가짜 장치를 연다 */
export function installFakeMidi(search = typeof location === 'undefined' ? '' : location.search) {
  if (!new URLSearchParams(search).has('fakeMidi')) return
  fakeOn = true
  ;(window as unknown as { cwFakeMidi: unknown }).cwFakeMidi = {
    cc(channel: number, cc: number, value: number) { midiInputs.receive({ port: FAKE_PORT, channel, cc, value, source: 'fake' }) },
    unplug() { midiInputs.unplug(FAKE_PORT) },
  }
}
