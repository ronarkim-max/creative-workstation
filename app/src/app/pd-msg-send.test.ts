import { afterEach, describe, expect, it } from 'vitest'
import { musicTransport } from './music-shared.ts'
import { pdSendAtoms } from './pd-msg-send.ts'

// RUE P1-msg: 메인 → 처리기 'pd-send'(atoms 꼴) · 손으로 보낸 것은 pdSend('hand')와 같은 handPdSent 값(WAV에 없음 경고)
const T = musicTransport as unknown as { node: unknown }
afterEach(() => { T.node = null; musicTransport.handPdSent.clear() })
describe('pdSendAtoms', () => {
  it('처리기가 없으면 false · 있으면 atoms·at을 실은 pd-send 하나 · hand면 handPdSent에 표시 · 잘못된 원자는 안 보냄', () => {
    expect(pdSendAtoms('t1', 'in', ['symbol', 'x'])).toBe(false)
    const sent: Record<string, unknown>[] = []
    T.node = { port: { postMessage: (m: Record<string, unknown>) => sent.push(m) } }
    expect(pdSendAtoms('t1', 'in', ['symbol', 'x'], { at: 4800, from: 'hand' })).toBe(true)
    expect(pdSendAtoms('t1', 'in', [1, 'two'])).toBe(true)
    expect(pdSendAtoms('t1', 'in', ['a b'])).toBe(false)
    expect(pdSendAtoms('t1', 'bad name', [])).toBe(false)
    expect(sent.map(({ epoch: _e, ...m }) => m)).toEqual([{ kind: 'pd-send', track: 't1', name: 'in', atoms: ['symbol', 'x'], at: 4800 }, { kind: 'pd-send', track: 't1', name: 'in', atoms: [1, 'two'] }])
    expect([...musicTransport.handPdSent.keys()]).toEqual(['t1'])
    expect(musicTransport.handPdSent.get('t1')).toEqual({ patch: '', work: '' })
  })
})
