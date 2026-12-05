import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { MaxBoxMaker } from './max-box-maker.tsx'
import { ExtObserved } from './ext-observed.tsx'
import { editTabs, type EditTab } from '../loop/edit-tabs.ts'
import { appRunStore, RUN_STATE_TEXT } from '../loop/app-run.ts'
import { structureStores, structureTabRequest, type StructureSource } from '../loop/td-structure.ts'
import type { ExternalItem } from '../loop/external-fragment.ts'
import type { KnowledgeRecord } from '../loop/blend-toe-knowledge.ts'
import type { Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { CombinedView, TdStructureView } from './td-structure-view.tsx'
import { BridgeLive, LiveClipMaker, LiveGrooveTaker, LiveInputTaker, MaxRuleTaker } from './structure-live-takers.tsx'
import { PrincipleTaker } from './principle-taker.tsx'
import { MaxpatFileTaker, maxFileTab } from './maxpat-file-taker.tsx'
import { BlendGraphs } from './blend-mat-editor.tsx'
import { BlendStructPanel } from './blend-struct-panel.tsx'
import { BlendLinksPanel } from './blend-links-panel.tsx'
import { BlendTracePanel } from './blend-trace-panel.tsx'
import { blendTab } from './blend-tab.ts'
import { isBlendNode } from '../model/blend.ts'
import { OneGraphView } from './one-graph-view.tsx'

/**
 * 구조 자리(td-structure-view.tsx에서 나눔 — 파일 크기 상한). APP-RUN-01(사용자 2026-11-16 07:41):
 * "평소에는 결과만 보여주고, 해당 요소에서 '세부 수정'을 눌렀을 때만 관련 편집 탭을 열어. 탭을 닫아도 실행과 연결은 유지해."
 */
const APP_NAMES: Record<EditTab, string> = { td: 'TouchDesigner', blender: 'Blender', ableton: 'Ableton', max: 'Max', combined: '결합' }
const TAB_LABELS: Record<EditTab, string> = { td: 'TouchDesigner 실제 구조', blender: 'Blender 실제 구조', ableton: 'Ableton 실제 구조', max: 'Max 실제 구조', combined: '결합 · TD ⇄ Blender' }

/** 구조 자리: 우리 구조와 외부 프로그램의 실제 구조를 같은 자리에서 바꿔 본다. 받은 구조가 없으면 탭도 없다.
 *  APP-RUN-01(2026-11-16): 외부 앱 편집 탭은 '세부 수정'(결과 요소의 단추·아래 띠)을 누른 것만 열림 · 닫아도 앱 실행·연결은 그대로(띠에 '연결 유지'). */
export function StructureArea({ ours, onTear, project, store, onPrinciple, selectedId, onSelect, onError }: { ours: ReactNode; onTear?: (item: ExternalItem) => string | null; onPrinciple?: (rec: KnowledgeRecord) => void; /** PD-08A: 지금 작품(Live 클립 만들기) */ project?: Project; /** PD-08A S1: Live 리듬 노드를 작품에 넣기 */ store?: DocumentStore
  /** ONE-GRAPH-UI: 하나로 보기의 선택 연동(우리 앱 노드) */ selectedId?: string | null; onSelect?: (id: string) => void; onError?: (m: string) => void }) {
  const td = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const blender = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const ableton = useSyncExternalStore(structureStores.ableton.subscribe, structureStores.ableton.get)
  const maxp = useSyncExternalStore(structureStores.max.subscribe, structureStores.max.get)
  const [tab, setTab] = useState<'ours' | 'one' | 'combined' | 'maxfile' | 'blend' | StructureSource>('ours')
  const opened = useSyncExternalStore(editTabs.subscribe, editTabs.get)
  useSyncExternalStore(appRunStore.subscribe, appRunStore.get)
  // 결과 화면의 "이 화면을 만드는 실제 구조 보기" 요청이 오면 그 탭으로
  const request = useSyncExternalStore(structureTabRequest.subscribe, structureTabRequest.get)
  const [seen, setSeen] = useState(0)
  if (request && request.n !== seen) { setSeen(request.n); setTab(request.source) }
  // R0-PICK-TRACE-01: 요청이 실은 경로는 그 출처의 구조 화면에만 넘긴다. 사람이 탭을 손으로 바꾸면 그 요청은 끝(되살아나지 않음).
  const want = request && request.path !== undefined && request.source === tab ? { n: request.n, path: request.path } : null
  const choose = (t: typeof tab) => { if (request) structureTabRequest.settle(request.n); setTab(t) }
  // MAXPAT-FILE-ENTRY-01: "Max 파일"은 연결 없이도 쓴다(파일에서 읽음). 외부 구조가 없을 때의 배치는 그대로(탭 줄 없음) — 사람이 "Max 파일에서 원리 읽기"를 고른 뒤에만 탭이 생김
  const maxFileAsked = useSyncExternalStore(maxFileTab.subscribe, maxFileTab.get)
  const [maxFileSeen, setMaxFileSeen] = useState(0)
  if (store && maxFileAsked !== maxFileSeen) { setMaxFileSeen(maxFileAsked); setTab('maxfile') }
  // BLEND-EMBED-01(#112): 결과의 물체 '세부 수정' → 내장 Blender GN 탭(작품에 내장 장면이 있을 때만 탭이 생김)
  const blendAsk = useSyncExternalStore(blendTab.subscribe, blendTab.get)
  const [blendSeen, setBlendSeen] = useState(0)
  if (blendAsk && blendAsk.n !== blendSeen) { setBlendSeen(blendAsk.n); setTab('blend') }
  const hasBlend = !!(store && project && project.composition.nodeOrder.some((id) => isBlendNode(project.composition.nodes[id])))
  if (!td && !blender && !ableton && !maxp && !(store && maxFileAsked > 0) && !hasBlend) return <>{ours}</>
  // APP-RUN-01: 이어진 앱은 늘 뒤에서 실행·연결 중(아래 띠에 표시) — 편집 탭은 '세부 수정'을 누른 것만. 닫으면 탭만 닫힘.
  const avail: Record<EditTab, boolean> = { td: !!td, blender: !!blender, ableton: !!ableton, max: !!maxp, combined: !!(td && blender) }
  const shown = (t: EditTab) => avail[t] && opened.has(t)
  const closeTab = (t: EditTab) => { editTabs.close(t); if (tab === t) choose('ours') }
  // 열린 앱은 탭(+닫기), 이어졌지만 안 연 앱은 같은 자리에 '세부 수정'(누르면 그 탭이 열리고 골라짐)
  const tabBtn = (t: EditTab) => !avail[t] ? null : shown(t) ? <span key={t} className="structure-tab-open">
    <button aria-pressed={tab === t} onClick={() => choose(t)}>{TAB_LABELS[t]}</button>
    <button className="structure-tab-close" aria-label={`닫기 · ${APP_NAMES[t]} 편집`} title="편집 탭만 닫아요 — 앱은 뒤에서 계속 실행되고 연결도 그대로예요" onClick={() => closeTab(t)}>×</button>
  </span> : <button key={t} className="structure-tab-closed" onClick={() => { editTabs.open(t); choose(t) }} title="이 앱의 편집 탭 열기 — 실행·연결은 이미 뒤에서 유지 중">{TAB_LABELS[t]} · 세부 수정</button>
  return <div className="structure-area">
    <nav className="structure-tabs" aria-label="구조 고르기">
      <button aria-pressed={tab === 'ours'} onClick={() => choose('ours')}>우리 구조</button>
      {store && project && <button aria-pressed={tab === 'one'} data-testid="structure-tab-one" onClick={() => choose('one')} title="우리 앱 · TouchDesigner · Max · Blender · Pd · Live 구조를 한 캔버스에 — 프로그램 사이 연결까지 보고 끌어서 바꿔요(따로 보기 탭은 그대로)">하나로</button>}
      {tabBtn('td')}{tabBtn('blender')}{tabBtn('ableton')}{tabBtn('max')}
      {store && <button aria-pressed={tab === 'maxfile'} onClick={() => choose('maxfile')} title="Max 패치 파일(.maxpat)에서 생성 관계를 읽어 작품에 넣기 — Max가 켜져 있지 않아도 돼요">Max 파일</button>}
      {tabBtn('combined')}
      {hasBlend && <button aria-pressed={tab === 'blend'} onClick={() => choose('blend')} title="내장 Blender 장면의 실제 Geometry Nodes 그룹 — 노드 값·소켓 연결을 직접 바꿔요(Blender 창 없이)">내장 Blender · Geometry Nodes</button>}
    </nav>
    <div className="edit-strip" role="group" aria-label="이어진 앱 — 뒤에서 실행·연결 유지">
      {(['td', 'blender', 'ableton', 'max'] as const).filter((t) => avail[t]).map((t) => {
        const run = t === 'td' ? appRunStore.of('touchdesigner') : t === 'blender' || t === 'max' ? appRunStore.of(t) : undefined
        return <span key={t} className="edit-strip-live" role="status" aria-label={`${APP_NAMES[t]} 연결 유지`} data-open={opened.has(t) ? 'true' : 'false'} title={run ? `${RUN_STATE_TEXT[run.state]}${run.detail ? ` · ${run.detail}` : ''}` : '구조를 받는 중(연결됨)'}>● {APP_NAMES[t]}</span>
      })}
    </div>
    <div className="structure-area-body" hidden={tab !== 'ours'}>{ours}</div>
    {tab === 'one' && store && project && <div className="structure-area-body"><OneGraphView project={project} store={store} selectedId={selectedId} onSelect={onSelect} onError={onError} /></div>}
    {tab === 'maxfile' && store && <div className="structure-area-body"><MaxpatFileTaker store={store} onPrinciple={onPrinciple} /></div>}
    {tab === 'blend' && hasBlend && store && project && <div className="structure-area-body"><BlendGraphs project={project} store={store} /><BlendStructPanel project={project} store={store} /><BlendLinksPanel project={project} store={store} /><BlendTracePanel project={project} store={store} /></div>}
    {tab === 'combined' && shown('combined') && <div className="structure-area-body"><CombinedView /></div>}
    {(tab === 'td' || tab === 'blender') && shown(tab) && <div className="structure-area-body">{store && <PrincipleTaker key={`principle-${tab}`} source={tab} store={store} onPrinciple={onPrinciple} />}<TdStructureView key={tab} source={tab} onTear={onTear} want={want} /><ExtObserved source={tab} /></div>}
    {(tab === 'ableton' || tab === 'max') && shown(tab) && <div className="structure-area-body"><BridgeLive k={tab} />{tab === 'ableton' && project && ableton && <LiveClipMaker project={project} ops={ableton.structure.ops} />}{tab === 'ableton' && project && ableton && store && <LiveGrooveTaker project={project} ops={ableton.structure.ops} store={store} />}{tab === 'ableton' && project && ableton && store && <LiveInputTaker project={project} ops={ableton.structure.ops} store={store} />}{tab === 'max' && maxp && store && project && <MaxRuleTaker ops={maxp.structure.ops} store={store} project={project} />}{tab === 'max' && maxp && <MaxBoxMaker />}<TdStructureView key={tab} source={tab} onTear={onTear} want={want} /><ExtObserved source={tab} /></div>}
  </div>
}

