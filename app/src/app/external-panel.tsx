import { EXTERNAL_BLENDER_OFF_TEXT, externalBlender } from '../loop/external-blender.ts'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { maxFileTab } from './maxpat-file-taker.tsx'
import { BlendImportRow } from './blend-gn-editor.tsx'
import { externalError } from './external-error.ts'
import { tdQualityStore, type TdQuality } from '../loop/td-structure.ts'
import { editLinks, useLinks } from './links-doc.ts'
import type { DocumentStore } from '../model/history.ts'
import { useExternalLink } from './use-external-link.ts'
import './connections.ts'
import { buildExternal } from './external-edits.ts'
import { buildPictureText } from './external-picture.tsx'
import { AppRunPanel } from './app-run-panel.tsx'
import { CompSchedulePanel } from './comp-schedule-panel.tsx'
import { PictureProbeButton } from './device-probe-button.tsx'
import { WinProbePanel } from './win-probe-panel.tsx'
import { TdBackSection } from './td-back-section.tsx'
import { ExtStateSection } from './ext-state-section.tsx'
import { embeddedToTd, embeddedToTdText } from './blend-to-td.ts'

/** 처음 고르는 값: Mapper Amount가 있으면 그것(전부터의 동작), 없으면 이 작품에서 값이 있는 첫 노드의 첫 값 */
const DEFAULT_LINK = 'node-mapper/amount'
/** EXT-LINK-ANY(R3 — "특정 노드 가정 제거"): 외부 프로그램과 주고받을 값을 이 작품의 아무 숫자 값으로. 선에는 늘 0..1(그 값의 범위로 맞춤). */
export function linkChoices(project: { composition: { nodeOrder: string[]; nodes: Record<string, { label: string; params: { id: string; label: string; base: number; min: number; max: number }[] } | undefined> } }) {
  return project.composition.nodeOrder.flatMap((nodeId) => (project.composition.nodes[nodeId]?.params ?? [])
    .filter((p) => Number.isFinite(p.min) && Number.isFinite(p.max) && p.max > p.min && Number.isFinite(p.max - p.min) && Number.isFinite(p.base))
    .map((p) => ({ key: `${nodeId}/${p.id}`, nodeId, paramId: p.id, label: `${project.composition.nodes[nodeId]!.label} · ${p.label}`, base: p.base, min: p.min, max: p.max })))
}

/**
 * 외부 프로그램과 실시간으로 잇기 (2026-11-03~04, 외부 연결 2~4단계: TouchDesigner → Blender → Max).
 *
 * 우리 쪽 Mapper Amount가 바뀌면 상대 쪽으로 계속 보내고, 상대 쪽 값이 바뀌면(TD는 `from_td`,
 * Blender는 CW_Probe를 직접 조작, Max는 `from_max` 숫자) 받아서 Mapper Amount에 적용한다(결과 화면의 입자 속도가 바로
 * 바뀐다). 받은 값을 적용할 때는 되돌려 보내지 않아서(한 틱만 건너뜀) 끝없이 도는 고리가 생기지
 * 않는다. 공통 로직은 `useExternalLink`에 모아 두 대상이 같은 모양을 쓴다.
 */
export function ExternalPanel({ store }: { store: DocumentStore }) {
  const bridge = window.creativeConnections
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('아직 연결을 확인하지 않았습니다.')
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const choices = linkChoices(snapshot.document)
  const [picked, setPicked] = useState(DEFAULT_LINK)
  // 고른 값이 이 작품에 없으면(다른 작품으로 바뀜·노드 지움) Mapper Amount → 첫 값 순서로 — 없는 값을 붙잡고 있지 않는다
  const chosen = choices.find((c) => c.key === picked) ?? choices.find((c) => c.key === DEFAULT_LINK) ?? choices[0]
  const chosenKey = chosen?.key ?? '', span = chosen ? chosen.max - chosen.min : 1, lo = chosen?.min ?? 0
  // 독립 검토 #3: 열쇠 글자를 '/'로 쪼개지 않는다(노드 id에 '/'가 있어도 틀리지 않게) — 고른 항목의 id를 그대로 쓴다
  const chosenNode = chosen?.nodeId ?? '', chosenParam = chosen?.paramId ?? ''
  const TD_PARAM = useMemo(() => ({ nodeId: chosenNode, paramId: chosenParam }), [chosenNode, chosenParam])
  /** 선에 싣는 값(0..1) — 그 값의 범위 안에서의 자리. 0..1 값(Mapper Amount)은 그대로 */
  const amount = !chosen ? undefined : chosen.min === 0 && chosen.max === 1 ? chosen.base : Math.round(Math.min(1, Math.max(0, (chosen.base - lo) / span)) * 1e6) / 1e6
  const valid = amount !== undefined && Number.isFinite(amount) && amount >= 0 && amount <= 1
  const fromWire = useCallback((w: number) => lo + Math.min(1, Math.max(0, w)) * span, [lo, span])
  const scaled = !!chosen && (chosen.min !== 0 || chosen.max !== 1)
  /** 잇기를 시작했을 때의 값 열쇠(잇는 동안만). 그 값이 없어져 고른 값이 바뀌면 그 순간부터 아무것도 내보내지 않는다(아래 효과가 잇기를 멈춤) */
  const linkedKey = useRef<string | null>(null)
  const stopping = useRef(false)
  const lost = linkedKey.current !== null && linkedKey.current !== chosenKey
  const out = lost ? undefined : amount
  const send = async (target: 'max' | 'touchdesigner' | 'blender', inspect = false) => {
    if (!bridge || (!inspect && !valid)) return
    setBusy(true)
    try {
      if (target === 'blender') {
        const result = await bridge.blenderRequest(inspect ? { action: 'inspect' } : { action: 'set', value: amount! })
        setMessage(`Blender 응답 확인 · ${result.object} 실제 값 ${result.value}`)
      } else {
        await bridge.sendOsc({ target, value: amount! })
        setMessage(`${target === 'max' ? 'Max' : 'TouchDesigner'}에 ${amount} 전송 · 상대 수신은 미확인`)
      }
    } catch (error) { setMessage(externalError(error, target === 'blender' ? 'Blender' : target === 'max' ? 'Max' : 'TouchDesigner')) }
    finally { setBusy(false) }
  }

  const quality = useSyncExternalStore(tdQualityStore.subscribe, tdQualityStore.get)
  const outsideOn = useSyncExternalStore(externalBlender.subscribe, externalBlender.get) // BLEND-ALL-01: 따로 설치한 Blender 다리는 기본 꺼짐
  const td = useExternalLink({
    store, param: TD_PARAM, value: out, fromWire, paused: lost, name: 'TouchDesigner',
    start: bridge?.startTdLink, stop: bridge?.stopTdLink, subscribe: bridge?.onTdValue,
    sendOut: bridge?.sendOsc ? (value) => bridge.sendOsc({ target: 'touchdesigner', value }).then(() => ({ confirmed: false })) : undefined,
  })
  const max = useExternalLink({
    store, param: TD_PARAM, value: out, fromWire, paused: lost, name: 'Max',
    start: bridge?.startMaxLink, stop: bridge?.stopMaxLink, subscribe: bridge?.onMaxValue,
    sendOut: bridge?.sendOsc ? (value) => bridge.sendOsc({ target: 'max', value }).then(() => ({ confirmed: false })) : undefined,
  })
  const blender = useExternalLink({
    store, param: TD_PARAM, value: out, fromWire, paused: lost, name: 'Blender',
    start: bridge?.startBlenderLink, stop: bridge?.stopBlenderLink, subscribe: bridge?.onBlenderValue,
    sendOut: bridge?.blenderRequest ? (value) => bridge.blenderRequest({ action: 'set', value }).then(() => ({ confirmed: true })) : undefined,
  })

  // 독립 검토 #3: 잇는 중에 그 값(노드)이 없어지면 다른 값으로 **말없이 옮겨 잇지 않는다** — 잇기를 멈추고 알린다
  const anyLinked = td.linked || max.linked || blender.linked
  useEffect(() => {
    if (!anyLinked) { linkedKey.current = null; stopping.current = false; return }
    if (linkedKey.current === null) { linkedKey.current = chosenKey; return }
    if (linkedKey.current === chosenKey || stopping.current) return
    stopping.current = true // 열쇠는 잇기가 실제로 꺼질 때까지 그대로 둔다 — 그 사이 다시 그려져도 새 값이 나가지 않게
    if (td.linked) void td.toggle()
    if (max.linked) void max.toggle()
    if (blender.linked) void blender.toggle()
    setMessage('잇던 값이 작품에서 없어져 잇기를 멈췄어요 — 다른 값으로 옮겨 잇지 않았어요(다시 고른 뒤 잇기 시작)')
  }, [anyLinked, chosenKey, td, max, blender])

  return <details className="external-panel"><summary title="외부 프로그램 연결 · Max / TouchDesigner / Blender">외부 프로그램 연결 · Max / TouchDesigner / Blender</summary><OutsideBlenderRow /><AppRunPanel /><CompSchedulePanel store={store} />
    <p>전용 수신 예제를 먼저 열고 고른 값을 전송하세요. 외부 변경은 문서 Undo로 복원되지 않습니다.</p>
    <div className="control-row"><label>주고받을 값 <select aria-label="외부 프로그램과 주고받을 값" value={chosenKey} disabled={!choices.length || td.linked || max.linked || blender.linked} title={td.linked || max.linked || blender.linked ? '잇는 중에는 바꿀 수 없어요 — 잇기를 멈춘 뒤 고르세요' : '이 작품의 숫자 값 아무거나 — 선에는 0..1로 맞춰 실어요'} onChange={(e) => setPicked(e.target.value)}>
      {choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
    </select></label></div>
    {/* 실제 Windows 11-12: 줄 오른쪽 끝에 붙으면 고르는 칸과 멀어 안 읽힌다 — 바로 아래 줄로 */}
    {scaled && chosen && <p className="muted" data-testid="ext-link-scale">범위 {chosen.min}~{chosen.max}을 0..1로 맞춰 보내고, 받은 0..1을 그 범위로 되돌려요</p>}
    {!bridge && <p>독립 실행 프로그램에서 사용할 수 있습니다.</p>}
    <div className="control-row"><span>전송할 값: {valid ? amount : '이 작품에 보낼 숫자 값이 없어요'}</span>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('max') }}>Max로 전송</button>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('touchdesigner') }}>TouchDesigner로 전송</button>
      {outsideOn && <button disabled={!bridge || busy} onClick={() => { void send('blender', true) }}>Blender 상태 확인</button>}
      {outsideOn && <button disabled={!bridge || busy || !valid} onClick={() => { void send('blender') }}>Blender로 전송</button>}
    </div><p aria-live="polite">{busy ? '응답을 기다리는 중…' : message}</p>

    <div className="control-row td-link">
      <span>TouchDesigner와 실시간으로 잇기</span>
      <button aria-pressed={td.linked} disabled={!td.linkable} title="고른 값 ↔ TouchDesigner의 다른 값을 계속 맞춘다 · OSC /cw/amount · 보내기 127.0.0.1:7401 · 받기 127.0.0.1:7411"
        onClick={() => { void td.toggle() }}>{td.linked ? 'TouchDesigner 잇기 멈추기' : 'TouchDesigner 잇기 시작'}</button>
    </div>
    {!td.linkable && bridge && <p className="muted">이 실행본에는 TouchDesigner와 실시간으로 잇는 기능이 없어요. 새로 패키징하면 생겨요.</p>}
    {bridge?.tdQuality && <div className="control-row"><label>TouchDesigner 화면 품질 <select aria-label="TouchDesigner 화면 품질" value={quality} onChange={(e) => tdQualityStore.set(e.target.value as TdQuality)}>
      <option value="low">낮음 · 320×180 · 초당 15장 (TD가 느려질 때)</option>
      <option value="mid">보통 · 640×360 · 초당 30장</option>
      <option value="high">높음 · 1280×720 · 초당 30장</option>
    </select></label></div>}
    {td.linked && <p aria-live="polite" className="muted">{td.message || '아직 값이 오가지 않았어요'}</p>}
    {bridge?.blenderToTd && outsideOn && <BlenderToTdRow />}
    {bridge?.mcpBuild && <McpBuildRow />}
    <PictureProbeButton />
    <TdBackSection store={store} />
    <ExtStateSection store={store} />
    <WinProbePanel store={store} />

    <BlendImportRow store={store} />
    <div className="control-row td-link">
      <span>Max 패치 파일(.maxpat)</span>
      <button title="구조 화면에 'Max 파일' 탭을 열어요 — 파일에서 생성 관계를 읽어 작품에 넣기(Max가 켜져 있지 않아도 됨 · 원본은 읽기만)" onClick={() => maxFileTab.open()}>Max 파일에서 원리 읽기</button>
    </div>
    <div className="control-row td-link">
      <span>Max와 실시간으로 잇기</span>
      <button aria-pressed={max.linked} disabled={!max.linkable} title="고른 값 ↔ Max의 from_max 숫자를 계속 맞춘다 · OSC /cw/amount · 보내기 127.0.0.1:7400 · 받기 127.0.0.1:7413"
        onClick={() => { void max.toggle() }}>{max.linked ? 'Max 잇기 멈추기' : 'Max 잇기 시작'}</button>
    </div>
    {!max.linkable && bridge && <p className="muted">이 실행본에는 Max와 실시간으로 잇는 기능이 없어요. 새로 패키징하면 생겨요.</p>}
    {max.linked && <p aria-live="polite" className="muted">{max.message || '아직 값이 오가지 않았어요'}</p>}

    {outsideOn && <><div className="control-row td-link">
      <span>Blender와 실시간으로 잇기</span>
      <button aria-pressed={blender.linked} disabled={!blender.linkable} title="고른 값 ↔ Blender의 CW_Probe 값을 계속 맞춘다 · JSON 보내기 127.0.0.1:7402 · 받기 127.0.0.1:7412"
        onClick={() => { void blender.toggle() }}>{blender.linked ? 'Blender 잇기 멈추기' : 'Blender 잇기 시작'}</button>
    </div>
    {!blender.linkable && bridge && <p className="muted">이 실행본에는 Blender와 실시간으로 잇는 기능이 없어요. 새로 패키징하면 생겨요.</p>}
    {blender.linked && <p aria-live="polite" className="muted">{blender.message || '아직 값이 오가지 않았어요'}</p>}</>}
  </details>
}

/** BLEND-ALL-01(사용자 11-18 22:07 "우리 앱 안에 있는 블렌더로 전부 다"): 따로 설치한 Blender 다리 켜기 — 기본 꺼짐 · 이 컴퓨터 설정 한 줄 */
function OutsideBlenderRow() {
  const on = useSyncExternalStore(externalBlender.subscribe, externalBlender.get)
  return <div className="control-row" data-testid="outside-blender">
    <label><input type="checkbox" checked={on} onChange={(e) => externalBlender.set(e.target.checked)} /> 따로 설치한 Blender도 쓰기</label>
    <small className="muted">{on ? '켜짐 — 따로 설치한 Blender에 붙고(그림·값·뒤에서 켜기), 3D는 앱에 든 Blender로도 해요' : EXTERNAL_BLENDER_OFF_TEXT}</small>
  </div>
}

/** COMBINE-01: Blender 화면을 TD 안으로(TD 우리 from_blender 단계 → combine으로 TD 그림과 하나로). 보낸/버린 장 수를 보여 준다. */
function BlenderToTdRow() {
  const on = useLinks().blenderToTd
  const [counts, setCounts] = useState<{ sent: number; dropped: number } | null>(null)
  useEffect(() => {
    const bridge = window.creativeConnections
    if (!bridge?.blenderToTd) return
    let alive = true
    const poll = () => { void bridge.blenderToTd!({ on }).then((r) => { if (alive) setCounts({ sent: r.sent, dropped: r.dropped }) }).catch(() => undefined) }
    poll(); const timer = window.setInterval(poll, 2000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [on])
  const embedded = useSyncExternalStore(embeddedToTd.subscribe, embeddedToTd.get) // EMBED-TO-TD-01: 내장 장면 렌더도 같은 길·같은 장 수
  const embeddedText = embeddedToTdText(embedded, embeddedToTd.last)
  return <div className="control-row combine-row">
    <label><input type="checkbox" checked={on} onChange={(e) => { editLinks([{ type: 'link.blenderToTd.set', args: { on: e.target.checked } }], e.target.checked ? 'Blender 화면을 TD로 보내기 켬' : 'Blender 화면을 TD로 보내기 끔') }} /> Blender 화면을 TD 안으로 보내기 · 결합</label>
    <small className="muted">TD의 우리 from_blender 단계에 실시간으로 들어가 TD 그림과 combine에서 하나로 섞여요(원래 OP는 그대로). {counts ? `TD로 보낸 장 ${counts.sent} · 밀려서 버린 장 ${counts.dropped}` : ''}{embeddedText && <span data-testid="embedded-to-td" data-status={embedded}> · {embeddedText}</span>}</small>
  </div>
}

/**
 * BACKGROUND-BUILD-01(사용자 2026-11-08 19:16 "컴퓨터 유즈가 아니라 이 프로그램을 사용하고 MCP 사용해서 뒤에서 만든 다음 내 화면에는 결과물만"):
 * 앱에 들어 있는 짓기 파일을 그 프로그램의 MCP로 뒤에서 실행한다(화면을 누르지 않음). 결과는 결과 화면에 그대로 나온다.
 */
function McpBuildRow() {
  const bridge = window.creativeConnections
  const [builds, setBuilds] = useState<{ id: string; target: string; label: string }[]>([])
  const [state, setState] = useState<{ busy: string | null; text: string }>({ busy: null, text: '' })
  useEffect(() => { void bridge?.mcpStatus?.().then((s) => setBuilds(s.builds)).catch(() => undefined) }, [bridge])
  const run = async (id: string) => {
    setState({ busy: id, text: '뒤에서 짓는 중…' })
    try {
      const b = builds.find((x) => x.id === id)
      const r = await buildExternal(id, (b?.target ?? 'blender') as 'td' | 'blender' | 'max', b?.label ?? id)
      const pic = buildPictureText(r.picture)
      setState({ busy: null, text: r.status === 'applied' ? `지었어요 · ${((r.ms ?? 0) / 1000).toFixed(1)}초${pic} · 실행 취소 한 번으로 통째로 지워요 · ${(r.detail ?? '').slice(0, 160)}` : `못 지었어요 · ${(r.detail ?? r.status).slice(0, 300)}${pic}` })
    } catch (error) { setState({ busy: null, text: `못 지었어요 · ${error instanceof Error ? error.message : String(error)}` }) }
  }
  return <div className="control-row mcp-build" aria-label="뒤에서 짓기">
    <span>뒤에서 짓기(MCP)</span>
    {builds.map((b) => <button key={b.id} disabled={!!state.busy} onClick={() => { void run(b.id) }} title={`${b.target} MCP로 실행 · 화면을 누르지 않음`}>{b.label}</button>)}
    <span aria-live="polite" className="muted">{state.text}</span>
  </div>
}
