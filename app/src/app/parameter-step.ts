// Keyboard precision stepping for a parameter's numeric draft. Pure: never touches the document.
// The caller (Inspector) only replaces the draft; commit still happens once on blur/Enter.
export function stepParameterDraft(draft: string, base: number, min: number, max: number, direction: 1 | -1, fine: boolean): string | null {
  if (![base, min, max].every(Number.isFinite) || min > max || base < min || base > max) return null
  if (direction !== 1 && direction !== -1) return null
  if (typeof draft !== 'string' || !draft.trim()) return null
  const value = Number(draft)
  if (!Number.isFinite(value) || value < min || value > max) return null
  const span = max - min
  if (!Number.isFinite(span)) return null
  if (span === 0) return String(min)
  const delta = span / (fine ? 2000 : 200)
  if (!Number.isFinite(delta) || delta <= 0) return null
  // Significant digits also preserve sub-1e-100 steps, unlike fixed decimal places.
  const next = Number((value + direction * delta).toPrecision(15))
  return String(Math.min(max, Math.max(min, next)))
}
