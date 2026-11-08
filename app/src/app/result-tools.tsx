import { useCallback, useEffect, useState } from 'react'
import { ArrowLeftRight, Columns2, ListTree, Network, SlidersHorizontal, Sparkles, SquareCheck, X, type LucideIcon } from 'lucide-react'
import { useDock, PANEL_TITLES } from './dock-workspace.tsx'
import { IDS, type PanelId } from './dock-model.ts'

// PD-11: 레일 아이콘 = lucide(ISC). 뜻은 예전 손그림과 같음(목록·구조·속성·AI·비교·검토·외부)
const ICONS: Record<PanelId, LucideIcon> = { outline: ListTree, structure: Network, inspector: SlidersHorizontal, ai: Sparkles, experiment: Columns2, review: SquareCheck, external: ArrowLeftRight }
/** 명령 검색(⌘K)에서 결과 화면 도구 서랍을 열 때 쓰는 이벤트(가짜 명령 없이 이 레일과 같은 동작) */
export const OPEN_TOOL_EVENT = 'cw-open-tool'
export function ToolTarget({id}:{id:PanelId}) {
 const dock=useDock(), register=dock.registerOverlay
 const ref=useCallback((el:HTMLDivElement|null)=>register(id,el),[register,id])
 return <div className="result-tool-mount" ref={ref}/>
}
export function ResultTools() {
 const [active,setActive]=useState<PanelId|null>(null)
 useEffect(()=>{ const on=(e:Event)=>{ const id=(e as CustomEvent<PanelId>).detail; if(IDS.includes(id)) setActive(id) }; window.addEventListener(OPEN_TOOL_EVENT,on); return ()=>window.removeEventListener(OPEN_TOOL_EVENT,on) },[])
 return <div className="result-tools">
   {active && <aside className="result-tool-drawer" aria-label={`${PANEL_TITLES[active]} 도구 서랍`}><header><span>{PANEL_TITLES[active]}</span><button aria-label="도구 서랍 닫기" title="닫기 · Esc" onClick={()=>setActive(null)}><X aria-hidden="true" size={14} strokeWidth={1.5}/></button></header><ToolTarget key={active} id={active}/></aside>}
   <nav className="result-tool-rail" aria-label="결과 화면 도구">{IDS.map(id=><button key={id} aria-label={`${PANEL_TITLES[id]} 도구 전환`} title={PANEL_TITLES[id]} aria-pressed={active===id} onClick={()=>setActive(active===id?null:id)}>{(()=>{ const Icon=ICONS[id]; return <Icon aria-hidden="true" size={17} strokeWidth={1.5} absoluteStrokeWidth/> })()}</button>)}</nav>
 </div>
}
export function FloatingTools() { const dock=useDock();return <div className="floating-tools-layer" ref={useCallback((el:HTMLDivElement|null)=>dock.setFloatingHost(el),[dock.setFloatingHost])}/> }
