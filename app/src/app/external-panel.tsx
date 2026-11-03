import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { systemTransaction } from './editing.ts'
import { TdLinkState } from '../loop/td-link.ts'
import './connections.ts'

const TD_PARAM = { nodeId: 'node-mapper', paramId: 'amount' } as const

/**
 * TouchDesigner와 실시간으로 잇기 (2026-11-03, 인터뷰 결과를 받은 두 번째 외부 연결 단계).
 *
 * 우리 쪽 Mapper Amount가 바뀌면 TD로 계속 보내고, TD의 값(다른 자리, 예: `from_td`)이 바뀌면
 * 받아서 Mapper Amount에 적용한다(결과 화면의 입자 속도가 바로 바뀐다). 받은 값을 적용할 때는
 * 되돌려 보내지 않아서(한 틱만 건너뜀) 끝없이 도는 고리가 생기지 않는다.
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
    } catch (error) { setMessage(`연결 실패 · ${error instanceof Error ? error.message : '응답을 받지 못했습니다.'}`) }
    finally { setBusy(false) }
  }

  // ---- TouchDesigner와 실시간으로 잇기 ----
  const [linked, setLinked] = useState(false)
  const [linkMessage, setLinkMessage] = useState('')
  const [linkState] = useState(() => new TdLinkState())
  const linkable = !!(bridge?.startTdLink && bridge.stopTdLink && bridge.onTdValue)

  // 들어오는 값: 켜져 있는 동안만 구독, 끄거나 언마운트되면 반드시 끊는다.
  useEffect(() => {
    if (!linked || !bridge?.onTdValue) return
    const unsubscribe = bridge.onTdValue((value) => {
      linkState.received() // 이번에 적용하는 값은 다시 내보내지 않는다(고리 방지).
      const r = store.dispatch(systemTransaction([{ type: 'param.set', args: { ...TD_PARAM, base: value } }], 'TouchDesigner에서 받음'), { coalesceKey: 'td-link-in' })
      if (!r.ok) setLinkMessage(`받은 값을 적용하지 못했어요 · ${r.error.message}`)
      else setLinkMessage(`TouchDesigner에서 받음 · ${value.toFixed(2)}`)
    })
    return unsubscribe
  }, [linked, bridge, store, linkState])

  // 나가는 값: Mapper Amount가 바뀔 때마다, 방금 TD에서 받은 메아리는 건너뛰고 초당 제한을 지켜서 보낸다.
  useEffect(() => {
    if (!linked || !bridge?.sendOsc || amount === undefined || !linkState.shouldSendOut()) return
    bridge.sendOsc({ target: 'touchdesigner', value: Math.min(1, Math.max(0, amount)) })
      .then(() => setLinkMessage(`TouchDesigner로 보냄 · ${amount.toFixed(2)} · 받았는지는 확인 못 해요`))
      .catch((error: unknown) => setLinkMessage(`보내지 못했어요 · ${error instanceof Error ? error.message : '알 수 없는 오류'}`))
  }, [linked, bridge, amount, linkState])

  const toggleLink = async () => {
    if (!bridge?.startTdLink || !bridge.stopTdLink) return
    if (linked) {
      try { await bridge.stopTdLink() } finally { setLinked(false); setLinkMessage(''); linkState.reset() }
      return
    }
    try {
      const r = await bridge.startTdLink()
      linkState.reset(); setLinked(true)
      setLinkMessage(r.status === 'already-listening' ? '이미 잇는 중이었어요' : 'TouchDesigner 값을 받을 준비가 됐어요 · 127.0.0.1:7411')
    } catch (error) { setLinkMessage(`받기를 못 열었어요 · ${error instanceof Error ? error.message : '알 수 없는 오류'}`) }
  }
  useEffect(() => () => { if (linked) void bridge?.stopTdLink?.() }, [bridge, linked])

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
      <button aria-pressed={linked} disabled={!linkable} title="Mapper Amount ↔ TouchDesigner의 다른 값을 계속 맞춘다 · OSC /cw/amount · 보내기 127.0.0.1:7401 · 받기 127.0.0.1:7411"
        onClick={() => { void toggleLink() }}>{linked ? '잇기 멈추기' : '잇기 시작'}</button>
    </div>
    {!linkable && bridge && <p className="muted">이 실행본에는 실시간으로 잇는 기능이 없어요. 새로 패키징하면 생겨요.</p>}
    {linked && <p aria-live="polite" className="muted">{linkMessage || '아직 값이 오가지 않았어요'}</p>}
  </details>
}
