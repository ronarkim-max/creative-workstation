/**
 * MAT-NODES-01(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — 재질 노드 그래프): 재질 노드 안의 **색 칸**.
 * Blender 소켓의 색은 선형(linear) RGBA 숫자 넷 — 그 숫자를 그대로 고치는 칸 넷(R·G·B·A)이 정본이고, 색 고르기 단추는 그 위의 편의(sRGB로 보여 주고 고르면 선형으로 바꿔 넣음).
 * 숫자 칸으로 넣은 값은 반올림 없이 그대로 간다(정밀도는 숫자 칸 · 빠르게는 색 단추).
 */
const stop = (e: { stopPropagation(): void }) => e.stopPropagation()

/** 값이 출력 소켓에 들어 있는 노드(입력 없음) — 그 값도 노드 안에서 고친다 */
export const OUT_VALUE_NODES: readonly string[] = ['ShaderNodeRGB', 'ShaderNodeValue']

export const linearToSrgb = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055 }
export const srgbToLinear = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
/** 선형 RGB → '#rrggbb'(화면 표시 · 1을 넘는 밝기는 1로 보임) */
export const linearToHex = (rgb: readonly number[]) => '#' + [0, 1, 2].map((i) => Math.round(linearToSrgb(rgb[i] ?? 0) * 255).toString(16).padStart(2, '0')).join('')
/** '#rrggbb' → 선형 RGB(소수 6자리) */
export const hexToLinear = (hex: string): [number, number, number] | null => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); return m ? [1, 2, 3].map((i) => Number(srgbToLinear(parseInt(m[i]!, 16) / 255).toFixed(6))) as [number, number, number] : null }

export function ColorField({ label, value, disabled, onCommit }: { label: string; value: readonly number[]; disabled: boolean; onCommit: (v: number[]) => void }) {
  const hex = linearToHex(value)
  return <span className="gn-vec-fields gn-color" data-gn-color={value.map((x) => Number(x.toFixed(4))).join(',')}>
    <input className="nodrag nopan gn-swatch" type="color" aria-label={`${label} 색 고르기`} title="색 고르기(화면색 sRGB → Blender의 선형 값으로 바꿔 넣어요 · 정확한 숫자는 옆 칸)" value={hex} disabled={disabled} onKeyDown={stop}
      onChange={(e) => { const rgb = hexToLinear(e.target.value); if (rgb && e.target.value.toLowerCase() !== hex) onCommit([...rgb, value[3] ?? 1]) }} />
    {value.map((x, i) => <input key={`${i}/${x}`} className="nodrag nopan gn-num" type="number" step="any" defaultValue={x} disabled={disabled} aria-label={`${label} ${'RGBA'[i]}`}
      onKeyDown={(e) => { stop(e); if (e.key === 'Enter') e.currentTarget.blur() }}
      onBlur={(e) => { const v = Number(e.currentTarget.value); if (Number.isFinite(v) && v !== x) onCommit(value.map((q, k) => (k === i ? v : q))); else e.currentTarget.value = String(x) }} />)}
  </span>
}

/** 숫자 칸(노드 값 칸 — GN·재질 그래프와 램프·곡선 칸이 같이 씀): Enter·칸 떠나기 = 한 번 고치기 */
export function NumberField({ label, value, disabled, onCommit, int, min, max }: { label: string; value: number; disabled: boolean; onCommit: (v: number) => void; int?: boolean; min?: number; max?: number }) {
  return <input className="nodrag nopan gn-num" type="number" step={int ? 1 : 'any'} min={min} max={max} defaultValue={value} key={String(value)} disabled={disabled} aria-label={label}
    onKeyDown={(e) => { stop(e); if (e.key === 'Enter') e.currentTarget.blur() }}
    onBlur={(e) => { const v = Number(e.currentTarget.value); if (Number.isFinite(v) && v !== value) onCommit(v); else e.currentTarget.value = String(value) }} />
}

