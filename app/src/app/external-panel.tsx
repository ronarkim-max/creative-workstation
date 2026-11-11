import { useEffect, useState, useSyncExternalStore } from 'react'
import { externalError } from './external-error.ts'
import { tdQualityStore, type TdQuality } from '../loop/td-structure.ts'
import { editLinks, useLinks } from './links-doc.ts'
import type { DocumentStore } from '../model/history.ts'
import { useExternalLink } from './use-external-link.ts'
import './connections.ts'
import { buildExternal } from './external-edits.ts'
import { buildPictureText } from './external-picture.tsx'

const TD_PARAM = { nodeId: 'node-mapper', paramId: 'amount' } as const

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
  const amount = snapshot.document.composition.nodes[TD_PARAM.nodeId]?.params.find((p) => p.id === TD_PARAM.paramId)?.base
  const valid = amount !== undefined && Number.isFinite(amount) && amount >= 0 && amount <= 1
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
  const td = useExternalLink({
    store, param: TD_PARAM, value: amount, name: 'TouchDesigner',
    start: bridge?.startTdLink, stop: bridge?.stopTdLink, subscribe: bridge?.onTdValue,
    sendOut: bridge?.sendOsc ? (value) => bridge.sendOsc({ target: 'touchdesigner', value }).then(() => ({ confirmed: false })) : undefined,
  })
  const max = useExternalLink({
    store, param: TD_PARAM, value: amount, name: 'Max',
    start: bridge?.startMaxLink, stop: bridge?.stopMaxLink, subscribe: bridge?.onMaxValue,
    sendOut: bridge?.sendOsc ? (value) => bridge.sendOsc({ target: 'max', value }).then(() => ({ confirmed: false })) : undefined,
  })
  const blender = useExternalLink({
    store, param: TD_PARAM, value: amount, name: 'Blender',
    start: bridge?.startBlenderLink, stop: bridge?.stopBlenderLink, subscribe: bridge?.onBlenderValue,
    sendOut: bridge?.blenderRequest ? (value) => bridge.blenderRequest({ action: 'set', value }).then(() => ({ confirmed: true })) : undefined,
  })

  return <details className="external-panel"><summary>외부 프로그램 연결 · Max / TouchDesigner / Blender</summary>
    <p>전용 수신 예제를 먼저 열고 현재 Mapper Amount를 전송하세요. 외부 변경은 문서 Undo로 복원되지 않습니다.</p>
    {!bridge && <p>독립 실행 프로그램에서 사용할 수 있습니다.</p>}
    <div className="control-row"><span>전송할 값: {valid ? amount : 'Mapper Amount 없음'}</span>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('max') }}>Max로 전송</button>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('touchdesigner') }}>TouchDesigner로 전송</button>
      <button disabled={!bridge || busy} onClick={() => { void send('blender', true) }}>Blender 상태 확인</button>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('blender') }}>Blender로 전송</button>
    </div><p aria-live="polite">{busy ? '응답을 기다리는 중…' : message}</p>

    <div className="control-row td-link">
      <span>TouchDesigner와 실시간으로 잇기</span>
      <button aria-pressed={td.linked} disabled={!td.linkable} title="Mapper Amount ↔ TouchDesigner의 다른 값을 계속 맞춘다 · OSC /cw/amount · 보내기 127.0.0.1:7401 · 받기 127.0.0.1:7411"
        onClick={() => { void td.toggle() }}>{td.linked ? 'TouchDesigner 잇기 멈추기' : 'TouchDesigner 잇기 시작'}</button>
    </div>
    {!td.linkable && bridge && <p className="muted">이 실행본에는 TouchDesigner와 실시간으로 잇는 기능이 없어요. 새로 패키징하면 생겨요.</p>}
    {bridge?.tdQuality && <div className="control-row"><label>TouchDesigner 화면 품질 <select aria-label="TouchDesigner 화면 품질" value={quality} onChange={(e) => tdQualityStore.set(e.target.value as TdQuality)}>
      <option value="low">낮음 · 320×180 · 초당 15장 (TD가 느려질 때)</option>
      <option value="mid">보통 · 640×360 · 초당 30장</option>
      <option value="high">높음 · 1280×720 · 초당 30장</option>
    </select></label></div>}
    {td.linked && <p aria-live="polite" className="muted">{td.message || '아직 값이 오가지 않았어요'}</p>}
    {bridge?.blenderToTd && <BlenderToTdRow />}
    {bridge?.mcpBuild && <McpBuildRow />}

    <div className="control-row td-link">
      <span>Max와 실시간으로 잇기</span>
      <button aria-pressed={max.linked} disabled={!max.linkable} title="Mapper Amount ↔ Max의 from_max 숫자를 계속 맞춘다 · OSC /cw/amount · 보내기 127.0.0.1:7400 · 받기 127.0.0.1:7413"
        onClick={() => { void max.toggle() }}>{max.linked ? 'Max 잇기 멈추기' : 'Max 잇기 시작'}</button>
    </div>
    {!max.linkable && bridge && <p className="muted">이 실행본에는 Max와 실시간으로 잇는 기능이 없어요. 새로 패키징하면 생겨요.</p>}
    {max.linked && <p aria-live="polite" className="muted">{max.message || '아직 값이 오가지 않았어요'}</p>}

    <div className="control-row td-link">
      <span>Blender와 실시간으로 잇기</span>
      <button aria-pressed={blender.linked} disabled={!blender.linkable} title="Mapper Amount ↔ Blender의 CW_Probe 값을 계속 맞춘다 · JSON 보내기 127.0.0.1:7402 · 받기 127.0.0.1:7412"
        onClick={() => { void blender.toggle() }}>{blender.linked ? 'Blender 잇기 멈추기' : 'Blender 잇기 시작'}</button>
    </div>
    {!blender.linkable && bridge && <p className="muted">이 실행본에는 Blender와 실시간으로 잇는 기능이 없어요. 새로 패키징하면 생겨요.</p>}
    {blender.linked && <p aria-live="polite" className="muted">{blender.message || '아직 값이 오가지 않았어요'}</p>}
  </details>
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
  return <div className="control-row combine-row">
    <label><input type="checkbox" checked={on} onChange={(e) => { editLinks([{ type: 'link.blenderToTd.set', args: { on: e.target.checked } }], e.target.checked ? 'Blender 화면을 TD로 보내기 켬' : 'Blender 화면을 TD로 보내기 끔') }} /> Blender 화면을 TD 안으로 보내기 · 결합</label>
    <small className="muted">TD의 우리 from_blender 단계에 실시간으로 들어가 TD 그림과 combine에서 하나로 섞여요(원래 OP는 그대로). {counts ? `TD로 보낸 장 ${counts.sent} · 밀려서 버린 장 ${counts.dropped}` : ''}</small>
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
