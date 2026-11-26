/**
 * FX-11(D-C7 · C-41): 시퀀서 출력 '앱 = Pure Data'를 **앱 안 Pd**로. 예전에는 데스크톱 다리로 보내 'no-adapter'(결합 대기 · 보낸 수 0).
 * 길: 기존 Pd 다리(musicTransport.pdSend → 처리기 'pd-send' → 그 Pd 트랙의 [r 이름] — 3D 면적 → Pd 잇기와 같은 길)로, 작품의 **모든 앱 안 Pd 트랙**에.
 * 받는 이름: [r cw_seq_<출력 이름>] (Pd 트랙의 다른 앱 입력 cw_pitch·cw_gate·cw_td_…와 같은 꼴).
 *  - gate·pitch·vel·lane: 수 하나 → [r cw_seq_<이름>]
 *  - note(음 켬/끔 — 음·세기 두 값): 세기를 먼저 [r cw_seq_<이름>_vel], 그다음 음을 [r cw_seq_<이름>] (Pd 관례: 방아쇠가 되는 값을 마지막에 — 받는 쪽에서 음이 올 때 세기가 이미 있음). 끔 = 세기 0.
 * 시각: 다른 앱 출력과 같은 화면 타이머(10ms)·들리는 틱 기준 — 소리 스레드의 음과 샘플 단위로 맞지는 않는다(정직하게: SEQ-OUT-01과 같은 한계).
 * 바깥(따로 켠) Pd 프로그램으로 FUDI를 보내는 길은 여기 아님(데스크톱 seq 다리는 그대로 — 바깥 Pd 결합이 붙을 때).
 */
import type { SeqMsg } from '../loop/seq-out.ts'
import { musicTransport } from './music-shared.ts'

export const pdSeqReceive = (name: string): string => `cw_seq_${name}`

export async function pdSeqAdapter(msgs: SeqMsg[]): Promise<{ status: string; note?: string; sent?: number }> {
  const tracks = (musicTransport.current?.tracks ?? []).filter((t) => !!t.pd?.patch)
  if (!tracks.length) return { status: 'no-pd-track', note: '앱 안 Pd 트랙이 없어요 — Pd 트랙의 [r cw_seq_이름]으로 보내요', sent: 0 }
  let sent = 0 // 검토 11-26: 처리기에 실제로 넘긴 메시지만 셈(트랙이 있어도 처리기가 없으면 0)
  for (const m of msgs) {
    const name = m.address.startsWith('/cw/seq/') ? m.address.slice('/cw/seq/'.length) : ''
    if (!name || !m.args.length) continue
    const r = pdSeqReceive(name)
    let any = false
    for (const t of tracks) {
      if (m.args.length >= 2) musicTransport.pdSend(t.id, `${r}_vel`, m.args[1]!)
      if (musicTransport.pdSend(t.id, r, m.args[0]!)) any = true
    }
    if (any) sent++
  }
  if (!sent) return { status: 'no-processor', note: '앱 안 Pd 처리기가 아직 없어요(재생 중일 때 보내요) — 보낸 수 0', sent: 0 }
  return { status: 'ok', note: `앱 안 Pd ${tracks.length}트랙 [r cw_seq_…]`, sent }
}
