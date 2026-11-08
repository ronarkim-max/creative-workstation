import { ExternalLink, LayoutGrid, Minus, MoveDiagonal2, PanelsTopLeft, PanelTop, RotateCcw, type LucideIcon } from 'lucide-react'

/** PD-11: 패널·도구 아이콘은 lucide(ISC) 1.5px 선 · 16px. 평소엔 흐리고 올렸을 때만 진하게(CSS `.workstation svg.lucide`). */
const ICONS: Record<'detach' | 'dock' | 'layout' | 'resize' | 'minimize' | 'restore' | 'reset', LucideIcon> = {
  detach: ExternalLink, dock: PanelsTopLeft, layout: LayoutGrid, resize: MoveDiagonal2, minimize: Minus, restore: PanelTop, reset: RotateCcw,
}

export function PanelIcon({ kind }: { kind: keyof typeof ICONS }) {
  const Icon = ICONS[kind]
  return <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
}
