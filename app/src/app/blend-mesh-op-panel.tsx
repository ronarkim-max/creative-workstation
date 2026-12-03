/**
 * D8-OPS(사용자 승인 12-03 21:52): 편집 모드의 연산 칸 — 연산 표(model/blend-mesh-ops.ts) 한 줄을 골라 매개변수(기본값·범위는 표에서)를 넣고,
 * 바꿀 때마다 미리 보기(버릴 사본 — 사이드카 mesh try + geometry, 장면은 그대로) → 확정 = 작품 명령 한 칸(실행 취소 한 칸) · 취소 = 미리 보기만 지움.
 * 연산마다 따로 만든 화면이 없음: 이 칸 하나가 표를 읽어 그림(새 연산 = 표 한 줄). Ctrl+B 깎기는 끌어서 정하는 손(blend-mesh-bevel.ts)이 따로 있고 이 칸으로도 됨.
 */
import { useEffect, useMemo, useState } from 'react'
import { MESH_TABLE_KINDS, tableDefaults, tableRow, type MeshParams, type MeshTableKind } from '../model/blend-mesh-ops.ts'
import type { MeshEditApi } from './blend-mesh-edit-view.tsx'

/** 표 기본값(고른 점 매개변수 = 고른 차례에서) — 사람이 바꾼 값이 이김 */
export function panelParams(kind: MeshTableKind, sel: readonly number[], typed: Record<string, number | boolean>): MeshParams {
  const out = sel.length ? tableDefaults(kind, sel) : {}
  for (const [k, v] of Object.entries(typed)) if (k in tableRow(kind).params && tableRow(kind).params[k]!.type !== 'pick') out[k] = v
  return out
}

export function MeshOpPanel(p: { me: MeshEditApi; kind: MeshTableKind; onKind: (k: MeshTableKind) => void; onClose: () => void }) {
  const s = p.me.st, row = tableRow(p.kind)
  const [typed, setTyped] = useState<Record<string, number | boolean>>({})
  useEffect(() => { setTyped({}) }, [p.kind])
  const sel = useMemo(() => [...(s?.sel ?? [])], [s?.sel])
  const params = panelParams(p.kind, sel, typed)
  const key = JSON.stringify([p.kind, s?.mode, sel, params, s?.cage?.topo])
  // 값을 바꾸면 잠깐 뒤 한 번 미리 보기(바꾸는 동안 여러 번 부르지 않음)
  useEffect(() => { if (!s?.cage) return; const t = setTimeout(() => { void p.me.previewTable(p.kind, params) }, 250); return () => clearTimeout(t) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null
  const pv = p.me.tpv && p.me.tpv.kind === p.kind ? p.me.tpv : null
  const done = () => { void p.me.commitTable(p.kind, params); p.onClose() }
  const cancel = () => { p.me.cancelTable(); p.onClose() }
  return <div className="blend-mesh-ops" role="group" aria-label="메시 연산" data-testid="blend-mesh-ops" data-op={p.kind}
    onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel() } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done() } }}>
    <select aria-label="연산" value={p.kind} onChange={(e) => p.onKind(e.target.value as MeshTableKind)}>
      {MESH_TABLE_KINDS.map((k) => <option key={k} value={k}>{tableRow(k).label} ({tableRow(k).key})</option>)}
    </select>
    {Object.entries(row.params).map(([name, d]) => <label key={name}>{d.label}
      {d.type === 'bool' ? <input type="checkbox" aria-label={d.label} checked={params[name] === true} onChange={(e) => setTyped({ ...typed, [name]: e.target.checked })} />
        : d.type === 'pick' ? <output aria-label={d.label}>{sel.length ? `점 ${params[name]}` : '—'}</output>
          : <input type="number" aria-label={d.label} min={d.min} max={d.max} step={d.type === 'int' ? 1 : 0.01} value={String(params[name] ?? d.default)}
            onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) setTyped({ ...typed, [name]: v }) }} />}
    </label>)}
    <span role="status" data-testid="blend-mesh-ops-status" data-busy={pv?.busy ? '1' : ''}>{pv?.why ? pv.why : pv?.busy ? '미리 보는 중…' : pv?.counts ? `미리 보기(버릴 사본) · 점 ${s.cage ? s.cage.co.length / 3 : 0}→${pv.counts[0]} · 면 ${s.cage?.sizes.length ?? 0}→${pv.counts[2]}` : ''}</span>
    <button onClick={done} disabled={!!pv?.why || !s.sel.size} title="Enter — 작품 명령 한 칸(실행 취소 한 번으로 되돌림)">확정</button>
    <button onClick={cancel} title="Esc — 미리 보기만 지움(메시는 그대로)">취소</button>
  </div>
}
