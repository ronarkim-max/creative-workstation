import { useCallback, useState } from 'react'
import { useDock, PANEL_TITLES } from './dock-workspace.tsx'
import { IDS, type PanelId } from './dock-model.ts'
import { Check, Columns2, ExternalLink, List, SlidersHorizontal, Sparkles, Workflow, type LucideIcon } from 'lucide-react'

// PD-11: 도구 레일 아이콘은 lucide(ISC) 1.5px 선 · 16px(올렸을 때만 진하게는 CSS)
const ICONS: Record<PanelId, LucideIcon> = { outline: List, structure: Workflow, inspector: SlidersHorizontal, ai: Sparkles, experiment: Columns2, review: Check, external: ExternalLink }
export function ToolTarget({id}:{id:PanelId}) {
 const dock=useDock(), register=dock.registerOverlay
 const ref=useCallback((el:HTMLDivElement|null)=>register(id,el),[register,id])
 return <div className="result-tool-mount" ref={ref}/>
}
export function ResultTools() {
 const [active,setActive]=useState<PanelId|null>(null)
 return <div className="result-tools">
   {active && <aside className="result-tool-drawer" aria-label={`${PANEL_TITLES[active]} 도구 서랍`}><header><span>{PANEL_TITLES[active]}</span><button aria-label="도구 서랍 닫기" title="닫기" onClick={()=>setActive(null)}>×</button></header><ToolTarget key={active} id={active}/></aside>}
   <nav className="result-tool-rail" aria-label="결과 화면 도구">{IDS.map(id=><button key={id} aria-label={`${PANEL_TITLES[id]} 도구 전환`} title={PANEL_TITLES[id]} aria-pressed={active===id} onClick={()=>setActive(active===id?null:id)}>{(()=>{const Icon=ICONS[id];return <Icon size={18} strokeWidth={1.5} aria-hidden="true" />})()}</button>)}</nav>
 </div>
}
export function FloatingTools() { const dock=useDock();return <div className="floating-tools-layer" ref={useCallback((el:HTMLDivElement|null)=>dock.setFloatingHost(el),[dock.setFloatingHost])}/> }
