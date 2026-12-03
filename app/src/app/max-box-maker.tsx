/**
 * D9-1 Max 실제 구조 칸: 사람이 Renat에서 Max에 물체를 짓고 잇기(앱 범위 ai_<tag>_ 이름만 — ASSUMPTION D9-SCOPE, docs/working/D9_PLAN_20261203.md).
 * 한 줄 = 물체 하나("cycle~ 220"), 줄 차례대로 잇고 첫 물체가 앱 신호를 받는다. 받을 수 있는 물체 종류는 데스크톱이 다시 검사한다(앱을 믿지 않음 — 거절하면 그 이유를 그대로 보임).
 * 사람이 만든 Max 물체는 건드리지 않는다(원본은 읽기만). 실행 취소 한 번 = 이 짓기의 물체만 지우기.
 */
import { useState } from 'react'
import { SIGNAL_ORDER } from '../loop/stream.ts'
import type { MaxBuildSpec } from '../loop/external-history.ts'
import { buildMaxBoxes } from './external-edits.ts'

/** 줄 글 → 선언형 목록(이름 b1…) · 빈 줄은 건너뜀 · 숫자는 수로 */
export function maxSpecOf(listen: string, text: string): { ok: true; spec: MaxBuildSpec } | { ok: false; why: string } {
  const rows = text.split('\n').map((l) => l.trim()).filter(Boolean)
  if (!rows.length) return { ok: false, why: '물체를 한 줄에 하나씩 적어 주세요(예: cycle~ 220)' }
  if (rows.length > 40) return { ok: false, why: '물체는 40개까지' }
  const objects = rows.map((r, i) => { const [type, ...args] = r.split(/\s+/); return { name: `b${i + 1}`, type: type!, args: args.map((a) => (/^-?\d+(\.\d+)?$/.test(a) ? Number(a) : a)) } })
  const links = objects.slice(1).map((o, i) => ({ from: objects[i]!.name, to: o.name }))
  return { ok: true, spec: { listen, objects, links, input: objects[0]!.name } }
}
const newTag = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')

export function MaxBoxMaker() {
  const [listen, setListen] = useState<string>(SIGNAL_ORDER[0]!)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const go = async () => {
    const s = maxSpecOf(listen, text); if (!s.ok) { setNote(s.why); return }
    setBusy(true)
    const r = await buildMaxBoxes(newTag(), s.spec, `${s.spec.objects.map((o) => o.type).join(' → ')} (앱 신호 ${listen})`).finally(() => setBusy(false))
    setNote(r.status === 'applied' ? `Max에 물체 ${s.spec.objects.length + 2}개(받기 둘 포함)를 지었어요 — 실행 취소 한 번이면 이것만 지워요`
      : r.status === 'unknown' ? r.detail ?? '어디까지 지었는지 몰라요'
      : r.status === 'not-connected' ? 'Max가 이어져 있지 않거나 데스크톱 앱이 아니에요'
      : `못 지었어요 — ${r.detail ?? r.status}`)
  }
  return <details className="max-box-maker" data-testid="max-box-maker"><summary>Max에 물체 짓기(Renat 범위 · 사람 물체는 안 건드림)</summary>
    <label>받을 앱 신호 <select aria-label="받을 앱 신호" value={listen} onChange={(e) => setListen(e.target.value)}>{SIGNAL_ORDER.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
    <textarea aria-label="Max 물체(한 줄에 하나)" rows={3} placeholder={'scale 0. 1. 110. 440.\ncycle~\n*~ 0.2\ndac~'} value={text} onChange={(e) => setText(e.target.value)} />
    <button disabled={busy} onClick={() => { void go() }}>{busy ? '짓는 중…' : 'Max에 짓기(실행 취소 한 번)'}</button>
    {note && <p role="status">{note}</p>}
  </details>
}
