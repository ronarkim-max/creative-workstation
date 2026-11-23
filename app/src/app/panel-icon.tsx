import { ArrowDownToLine, ChevronDown, ChevronUp, LayoutGrid, Maximize2, Minimize2, MoveDiagonal2, PictureInPicture2, RotateCcw } from 'lucide-react'

/** PD-11: 패널 머리줄 아이콘 = lucide(ISC) 1.5px 선 · 14px. 이름(kind)은 예전 그대로라 부르는 곳이 바뀌지 않음. */
export type PanelIconKind = 'detach' | 'dock' | 'layout' | 'resize' | 'minimize' | 'restore' | 'reset' | 'expand' | 'maximize' | 'unmaximize'
const ICONS = {
  detach: PictureInPicture2, dock: ArrowDownToLine, layout: LayoutGrid, resize: MoveDiagonal2,
  minimize: ChevronUp, restore: ChevronDown, expand: ChevronDown, maximize: Maximize2, unmaximize: Minimize2, reset: RotateCcw,
} as const
export function PanelIcon({ kind, size = 14 }: { kind: PanelIconKind; size?: number }) {
  const Icon = ICONS[kind]
  return <Icon aria-hidden="true" size={size} strokeWidth={1.5} absoluteStrokeWidth />
}
