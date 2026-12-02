/**
 * 보기 방식 막대(결과·구조·나란히) — App.tsx에서 옮김. FX-17(E-07): 움직이는 손잡이(motion layoutId)는 **다시 그려질 때마다** 화면 전체 배치를 잰다
 * (motion projection willUpdate → measureDocumentScroll · 1000노드 구조 끌기 프로파일에서 15%). 작품이 바뀌어 App이 다시 그려져도
 * 보기·음악이 그대로면 이 막대는 다시 그리지 않는다(memo) — 손잡이가 움직일 때만 잰다.
 */
import { memo } from 'react'
import { motion } from 'motion/react'
import { PanelIcon } from './panel-icon.tsx'
import type { View } from './view-preferences.ts'

const VIEWS = [['result', '결과', 'Alt+1'], ['structure', '구조', 'Alt+2'], ['split', '나란히', 'Alt+3']] as const

export const ViewBar = memo(function ViewBar({ view, music, setView, hint }: { view: View; music: boolean; setView: (v: View) => void; hint: string }) {
  return <div className="workspace-viewbar"><nav aria-label="보기 방식" className="segmented" title={hint}>{VIEWS.map(([value, label, key]) => <button key={value} aria-pressed={view === value && !music} onClick={() => setView(value)} title={`${label} 보기 · ${key}`}>{view === value && !music && <motion.span className="segmented-thumb" layoutId="view-thumb" transition={{ type: 'spring', stiffness: 600, damping: 42, mass: 0.6 }} aria-hidden="true" />}<span className="segmented-label">{label}</span></button>)}</nav><span className="music-slot" data-music-slot /><button className="icon-button" aria-label="패널 배치 초기화" title="패널 배치 초기화" onClick={() => window.dispatchEvent(new Event('cw-reset-panels'))}><PanelIcon kind="reset" /></button></div>
})
