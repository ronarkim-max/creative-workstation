/**
 * CARDINAL-RACK-01: 랙 도구 막대의 "patch.json 내보내기 · 읽기" — VCV Rack / Cardinal 패치 모양(model/music-rack-vcv.ts).
 * 읽기는 명령 하나(실행 취소 한 칸)로 이 트랙 랙을 바꾸고, 우리 플러그인이 아닌 모듈·케이블을 몇 개 뺐는지 알린다(지어내지 않음).
 */
import { useRef } from 'react'
import type { MusicRack } from '../model/music-rack.ts'
import { rackFromVcv, rackToVcv } from '../model/music-rack-vcv.ts'

export function RackVcvIO({ rack, name, applyRack, notify }: { rack: MusicRack; name: string; applyRack: (f: (r: MusicRack) => MusicRack, label: string) => void; notify: (s: string) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(rackToVcv(rack), null, 1)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = `${name.replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'rack'}.patch.json`; document.body.appendChild(a); a.click(); a.remove() // 페이지에 붙여야 파일 이름이 지켜짐(Chromium)
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    notify(`랙을 patch.json으로 내보냈어요(모듈 ${rack.modules.length} · 케이블 ${rack.cables.length})`)
  }
  const load = async (f: File) => {
    let v: unknown
    try { v = JSON.parse(await f.text()) } catch { notify('patch.json을 못 읽음: JSON이 아님'); return }
    const res = rackFromVcv(v)
    if ('error' in res) { notify(`patch.json을 못 읽음: ${res.error}`); return }
    applyRack(() => res.rack, 'patch.json 읽기')
    notify(`patch.json 읽음 — 모듈 ${res.rack.modules.length} · 케이블 ${res.rack.cables.length}${res.skippedModules || res.skippedCables ? ` · 우리 것이 아니라 뺌: 모듈 ${res.skippedModules} · 케이블 ${res.skippedCables}` : ''}`)
  }
  return <>
    <button aria-label="랙 patch.json 내보내기" title="VCV Rack·Cardinal 패치 모양(patch.json)으로 저장" onClick={save}>patch.json ↓</button>
    <button aria-label="랙 patch.json 읽기" title="patch.json을 읽어 이 랙을 바꿈(실행 취소로 되돌림)" onClick={() => file.current?.click()}>patch.json ↑</button>
    <input ref={file} type="file" accept=".json,application/json" hidden aria-label="patch.json 파일" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f) }} />
  </>
}
