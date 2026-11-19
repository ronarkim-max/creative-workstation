/**
 * CARDINAL-RACK-01: 우리 랙(MusicRack)을 VCV Rack / Cardinal 패치 파일(patch.json, .vcv 안의 그 글)과 같은 모양으로 내보내고 다시 읽는다.
 * 모양(Rack 2 patch.json): { version, modules: [{ id, plugin, model, version, params: [{ id, value }], bypass, pos, data }], cables: [{ id, outputModuleId, outputId, inputModuleId, inputId, color }] }
 * - plugin = "CreativeWorkstation"(우리 모듈 — Rack 엔진 모듈로 다시 만든 것, engine/cardinal-lite/cw_*.cpp), model = 우리 종류 이름 그대로.
 * - 값·단자 번호 = 정의(music-rack-defs.ts)의 순서 = wasm 모듈의 configParam/configInput/configOutput 번호.
 * - Rack에 없는 우리 것(안정 ID·줄·샘플·버스 끊음·qmap/liasse 가리킴·연결 정책, 케이블 감쇠·오프셋·slew)은 data / cw 칸에 — Rack은 모르는 키를 무시한다.
 * ASSUMPTION(CARDINAL-RACK-VCV): Cardinal 앱이 이 파일을 열면 우리 플러그인이 없어 "모듈 없음"으로 뜬다(대응 플러그인 빌드는 범위 밖). 반대로
 * Fundamental 등 남의 모듈이 든 .vcv를 읽으면 그 모듈은 빠지고 몇 개 빠졌는지 돌려준다(지어내지 않음).
 */
import { rackDef } from './music-rack-defs.ts'
import type { MusicRack, RackCable, RackModule } from './music-rack.ts'

export const CW_PLUGIN = 'CreativeWorkstation'
export interface VcvPatch {
  version: string
  modules: { id: number; plugin: string; model: string; version: string; params: { id: number; value: number }[]; bypass?: boolean; pos: [number, number]; data?: Record<string, unknown> }[]
  cables: { id: number; outputModuleId: number; outputId: number; inputModuleId: number; inputId: number; color?: string; cw?: { id: string; atten?: number; offset?: number; slew?: number; shape?: number } }[]
  cw?: { policy: MusicRack['policy'] }
}

export function rackToVcv(r: MusicRack): VcvPatch {
  const num = new Map(r.modules.map((m, i) => [m.id, i + 1]))
  const modules = r.modules.map((m) => {
    const d = rackDef(m.type)
    const params = (d?.params ?? []).map((p, i) => ({ id: i, value: m.params[p.id] ?? p.def }))
    const data: Record<string, unknown> = { cwId: m.id, row: m.row }
    if (m.sample) data.sample = m.sample
    if (m.unbus?.length) data.unbus = m.unbus
    if (m.map?.length) data.map = m.map
    return { id: num.get(m.id)!, plugin: CW_PLUGIN, model: m.type, version: '2.0.0', params, bypass: m.bypass, pos: [m.x, m.row] as [number, number], data }
  })
  const cables = r.cables.flatMap((c, i) => {
    const fm = r.modules.find((m) => m.id === c.from.m), tm = r.modules.find((m) => m.id === c.to.m)
    const fd = fm && rackDef(fm.type), td = tm && rackDef(tm.type)
    const fo = fd ? fd.outs.findIndex((p) => p.id === c.from.p) : -1, ti = td ? td.ins.findIndex((p) => p.id === c.to.p) : -1
    if (fo < 0 || ti < 0) return []
    const cw: NonNullable<VcvPatch['cables'][number]['cw']> = { id: c.id }
    for (const k of ['atten', 'offset', 'slew', 'shape'] as const) if (c[k] !== undefined) cw[k] = c[k]
    return [{ id: i + 1, outputModuleId: num.get(c.from.m)!, outputId: fo, inputModuleId: num.get(c.to.m)!, inputId: ti, color: '#f3374b', cw }]
  })
  return { version: '2.6.0', modules, cables, cw: { policy: r.policy } }
}

/** .vcv(patch.json) → 우리 랙. 우리 플러그인이 아닌 모듈·모르는 종류는 빼고 수를 셈(그 모듈에 닿은 케이블도) */
export function rackFromVcv(v: unknown): { rack: MusicRack; skippedModules: number; skippedCables: number } | { error: string } {
  if (!v || typeof v !== 'object') return { error: 'patch.json이 아님' }
  const p = v as Partial<VcvPatch>
  if (!Array.isArray(p.modules) || !Array.isArray(p.cables)) return { error: 'modules·cables 칸이 없음' }
  const byNum = new Map<number, RackModule>(); let skippedModules = 0, skippedCables = 0
  const used = new Set<string>()
  for (const m of p.modules) {
    const d = m && m.plugin === CW_PLUGIN ? rackDef(m.model) : undefined
    if (!d) { skippedModules++; continue }
    const data = (m.data ?? {}) as Record<string, unknown>
    let id = typeof data.cwId === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(data.cwId) ? data.cwId : `rm-vcv${m.id}`
    while (used.has(id)) id += '_'
    used.add(id)
    const params: Record<string, number> = {}
    d.params.forEach((pd, i) => { const x = (m.params ?? []).find((q) => q && q.id === i); params[pd.id] = x && Number.isFinite(x.value) ? Math.min(pd.max, Math.max(pd.min, x.value)) : pd.def })
    const row = data.row === 0 || data.row === 1 || data.row === 2 ? data.row : d.row
    const mod: RackModule = { id, type: d.type, row, x: Array.isArray(m.pos) && Number.isFinite(m.pos[0]) ? m.pos[0] : 0, bypass: !!m.bypass, params }
    if (typeof data.sample === 'string') mod.sample = data.sample
    if (Array.isArray(data.unbus)) mod.unbus = data.unbus.filter((x): x is string => typeof x === 'string')
    if (Array.isArray(data.map)) mod.map = data.map.filter((x): x is NonNullable<RackModule['map']>[number] => !!x && typeof x === 'object' && typeof (x as { m?: unknown }).m === 'string')
    byNum.set(m.id, mod)
  }
  const cables: RackCable[] = []
  for (const c of p.cables) {
    const fm = c && byNum.get(c.outputModuleId), tm = c && byNum.get(c.inputModuleId)
    const fp = fm && rackDef(fm.type)!.outs[c.outputId], tp = tm && rackDef(tm.type)!.ins[c.inputId]
    if (!fm || !tm || !fp || !tp) { skippedCables++; continue }
    const cw = c.cw ?? { id: '' }
    const cab: RackCable = { id: typeof cw.id === 'string' && cw.id ? cw.id : `rc-vcv${c.id}`, from: { m: fm.id, p: fp.id }, to: { m: tm.id, p: tp.id } }
    for (const k of ['atten', 'offset', 'slew', 'shape'] as const) if (typeof cw[k] === 'number' && Number.isFinite(cw[k])) cab[k] = cw[k]
    cables.push(cab)
  }
  const ids = new Set([...byNum.values()].map((m) => m.id))
  for (const m of byNum.values()) if (m.map) m.map = m.map.filter((e) => ids.has(e.m))
  return { rack: { policy: p.cw?.policy === 'grid' ? 'grid' : 'chassis', modules: [...byNum.values()], cables }, skippedModules, skippedCables }
}
