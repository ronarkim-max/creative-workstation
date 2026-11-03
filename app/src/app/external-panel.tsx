import { useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import './connections.ts'

export function ExternalPanel({ store }: { store: DocumentStore }) {
  const bridge = window.creativeConnections
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('아직 연결을 확인하지 않았습니다.')
  const amount = store.getCommittedState().document.composition.nodes['node-mapper']?.params.find(p => p.id === 'amount')?.base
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
  return <details className="external-panel"><summary>외부 프로그램 연결 · Max / TouchDesigner / Blender</summary>
    <p>전용 수신 예제를 먼저 열고 현재 Mapper Amount를 전송하세요. 외부 변경은 문서 Undo로 복원되지 않습니다.</p>
    {!bridge && <p>독립 실행 프로그램에서 사용할 수 있습니다.</p>}
    <div className="control-row"><span>전송할 값: {valid ? amount : 'Mapper Amount 없음'}</span>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('max') }}>Max로 전송</button>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('touchdesigner') }}>TouchDesigner로 전송</button>
      <button disabled={!bridge || busy} onClick={() => { void send('blender', true) }}>Blender 상태 확인</button>
      <button disabled={!bridge || busy || !valid} onClick={() => { void send('blender') }}>Blender로 전송</button>
    </div><p aria-live="polite">{busy ? '응답을 기다리는 중…' : message}</p>
  </details>
}
