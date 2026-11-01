import { useCallback, useState } from 'react'
import { useDock, PANEL_TITLES } from './dock-workspace.tsx'
import { IDS, type PanelId } from './dock-model.ts'

const symbols: Record<string,string> = { outline:'M4 5h16M4 12h16M4 19h16',structure:'M3 3h6v6H3zM15 15h6v6h-6zM9 6h9v9',inspector:'M4 5h16M4 12h16M4 19h16M8 2v6M16 9v6M10 16v6',ai:'m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z',experiment:'M3 4h7v16H3zM14 4h7v16h-7z',review:'m4 12 5 5L20 6',external:'M9 3h12v12M21 3 10 14M15 10v11H3V9h11' }
export function ToolTarget({id}:{id:PanelId}) {
 const dock=useDock(), register=dock.registerOverlay
 const ref=useCallback((el:HTMLDivElement|null)=>register(id,el),[register,id])
 return <div className="result-tool-mount" ref={ref}/>
}
export function ResultTools() {
 const [active,setActive]=useState<PanelId|null>(null)
 return <div className="result-tools">
   {active && <aside className="result-tool-drawer" aria-label={`${PANEL_TITLES[active]} 도구 서랍`}><header><span>{PANEL_TITLES[active]}</span><button aria-label="도구 서랍 닫기" title="닫기" onClick={()=>setActive(null)}>×</button></header><ToolTarget key={active} id={active}/></aside>}
   <nav className="result-tool-rail" aria-label="결과 화면 도구">{IDS.map(id=><button key={id} aria-label={`${PANEL_TITLES[id]} 도구 전환`} title={PANEL_TITLES[id]} aria-pressed={active===id} onClick={()=>setActive(active===id?null:id)}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d={symbols[id]}/></svg></button>)}</nav>
 </div>
}
export function FloatingTools() { const dock=useDock();return <div className="floating-tools-layer" ref={useCallback((el:HTMLDivElement|null)=>dock.setFloatingHost(el),[dock.setFloatingHost])}/> }
