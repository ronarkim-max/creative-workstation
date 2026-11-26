/**
 * RUE-13 P1-msg: 메인 → 소리 처리기의 Pd 트랙 [r 이름]에 symbol·list·bang·anything(원자 목록)을 보낸다 — 수 하나는 예전 musicTransport.pdSend 그대로 쓴다.
 * 처리기 메시지는 같은 'pd-send'(cw-music.ts — atoms가 있으면 새 꼴, 없으면 예전 수 꼴). at(엔진 프레임 = 처리기 currentFrame)을 주면 그 표본에(pd-msg.ts 큐).
 * music-transport.ts는 다른 갈래(w1-music)가 고치는 중이라 건드리지 않고, 그 파일의 공개 보내기(recPost — 처리기에 메시지 하나)를 쓴다.
 * 손·AI로 보낸 값은 작품에 안 남는 실시간 값이라 WAV에 없다 — 예전 pdSend('hand')와 같이 표시(handPdSent: 지금 Set · w1-music 뒤 Map 둘 다 받음).
 */
import { musicTransport } from './music-shared.ts'
import { okAtoms, okWord, type PdAtom } from '../worklets/pd-msg.ts'

type Hand = { add?: (k: string) => unknown; set?: (k: string, v: unknown) => unknown }
/** 보냈으면 true(처리기가 있고 이름·원자가 맞음). 처리기 쪽 받는 곳 없음은 여기서 모름(처리기가 버림) */
export function pdSendAtoms(track: string, name: string, atoms: PdAtom[], o: { at?: number; from?: 'link' | 'hand' } = {}): boolean {
  const T = musicTransport as unknown as { node?: unknown; work?: string } // pdSend와 같은 조건(처리기가 있음) — node는 그 파일 안 이름
  if (!okWord(name) || !okAtoms(atoms) || !T.node) return false
  musicTransport.recPost({ kind: 'pd-send', track, name, atoms, ...(typeof o.at === 'number' && Number.isFinite(o.at) ? { at: o.at } : {}) })
  if (o.from === 'hand') {
    const h = musicTransport.handPdSent as unknown as Hand
    if (h instanceof Set) h.add!(track)
    else if (h instanceof Map) h.set!(track, { patch: musicTransport.current?.tracks.find((x) => x.id === track)?.pd?.patch ?? '', work: T.work ?? '' })
  }
  return true
}
