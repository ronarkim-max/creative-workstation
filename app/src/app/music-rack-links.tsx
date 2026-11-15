/**
 * 음악 랙 — 다른 모듈을 가리키는 패널(MUSIC-RACK): qmap 슬롯 16개의 대상 값 · liasse 멤버 8개와 fire·walk·bypass.
 * 모두 실행 취소 한 칸(applyRack). 대상은 안정 ID로 저장(model/music-rack.ts setQmapTarget·setLiasseMember).
 * 학습(매뉴얼 qmap Learn: 단추를 눌러 무장 → 아무 조작이나 움직이면 연결)은 다음 조작 하나를 기다리는 대신, 같은 결과를 고르는 칸으로 먼저 — 대상 모듈·값을 바로 고름.
 */
import { useState } from 'react'
import { rackDef, type RackModuleDef } from '../model/music-rack-defs.ts'
import { clearQmap, liasseBypass, liasseFire, liasseWalk, setLiasseMember, setQmapTarget, type MusicRack, type RackModule } from '../model/music-rack.ts'

type Apply = (f: (r: MusicRack) => MusicRack, label: string) => boolean

export function RackLinks({ m, d, rack, applyRack }: { m: RackModule; d: RackModuleDef; rack: MusicRack; applyRack: Apply }) {
  const [seed, setSeed] = useState(1)
  const others = rack.modules.filter((x) => x.id !== m.id && rackDef(x.type))
  const label = (id: string) => { const x = rack.modules.find((y) => y.id === id); return x ? `${rackDef(x.type)!.label} (${x.id.slice(-4)})` : '없음' }
  if (d.type === 'qmap') {
    const slots = Array.from({ length: 16 }, (_, i) => i + 1)
    return <details className="rack-links"><summary>대상 {m.map?.length ?? 0}/16</summary>
      {slots.map((s) => {
        const cur = m.map?.find((e) => e.slot === s)
        const value = cur ? `${cur.m}|${cur.p}` : ''
        return <label key={s} className="rack-param">{s}
          <select aria-label={`${d.label} 슬롯 ${s} 대상`} value={value} onChange={(e) => { const v = e.target.value; const [tm, tp] = v.split('|'); applyRack((r) => setQmapTarget(r, m.id, s, v ? { m: tm!, p: tp! } : null), `${d.label} 슬롯 ${s} ${v ? '연결' : '지움'}`) }}>
            <option value="">—</option>
            {others.flatMap((x) => rackDef(x.type)!.params.filter((p) => !p.choices).map((p) => <option key={`${x.id}|${p.id}`} value={`${x.id}|${p.id}`}>{label(x.id)} · {p.label}</option>))}
          </select></label>
      })}
      <button onClick={() => applyRack((r) => clearQmap(r, m.id), `${d.label} 연결 모두 지움`)}>모두 지우기</button>
    </details>
  }
  if (d.type === 'liasse') {
    const slots = Array.from({ length: 8 }, (_, i) => i + 1)
    return <details className="rack-links" open><summary>멤버 {m.map?.length ?? 0}/8</summary>
      {slots.map((s) => {
        const cur = m.map?.find((e) => e.slot === s)
        return <label key={s} className="rack-param">{s}
          <select aria-label={`${d.label} 멤버 ${s}`} value={cur?.m ?? ''} onChange={(e) => { const v = e.target.value; applyRack((r) => setLiasseMember(r, m.id, s, v || null), `${d.label} 멤버 ${s} ${v ? '넣기' : '빼기'}`) }}>
            <option value="">—</option>
            {others.map((x) => <option key={x.id} value={x.id}>{label(x.id)}</option>)}
          </select></label>
      })}
      <div className="rack-panel-tools">
        <button aria-label={`${d.label} fire`} onClick={() => { applyRack((r) => liasseFire(r, m.id, seed), `${d.label} fire(무작위) · 시드 ${seed}`); setSeed((x) => x + 1) }}>fire</button>
        <button aria-label={`${d.label} walk`} onClick={() => { applyRack((r) => liasseWalk(r, m.id, seed), `${d.label} walk · 시드 ${seed}`); setSeed((x) => x + 1) }}>walk</button>
        <button aria-label={`${d.label} 묶음 바이패스`} onClick={() => { const first = rack.modules.find((x) => x.id === m.map?.[0]?.m); applyRack((r) => liasseBypass(r, m.id, !first?.bypass), `${d.label} 묶음 바이패스 ${first?.bypass ? '끔' : '켬'}`) }}>bypass</button>
      </div>
    </details>
  }
  return null
}
