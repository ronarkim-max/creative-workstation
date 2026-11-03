import { useEffect, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { systemTransaction } from './editing.ts'
import { TdLinkState } from '../loop/td-link.ts'

export interface ExternalLinkParam { nodeId: string; paramId: string }

/**
 * 외부 프로그램과 실시간으로 잇기(2026-11-03)의 공통 모양. TouchDesigner(OSC, 수신 확인 불가)와
 * Blender(JSON 요청/응답, 수신 확인됨) 둘 다 "우리 쪽 값이 바뀌면 보내고, 상대 쪽 값이 바뀌면 받아서
 * 적용하되 받은 걸 그대로 되돌려 보내지 않는다"는 같은 모양이라 고리 방지(`TdLinkState`)와 토글
 * 생애주기를 여기 한 곳에 모은다. 대상별로 다른 부분(시작/멈춤/구독/내보내기 방식과 이름)만 받는다.
 */
export function useExternalLink(opts: {
  store: DocumentStore
  param: ExternalLinkParam
  value: number | undefined
  name: string // 'TouchDesigner' | 'Blender' — 메시지에 쓰는 이름
  start: (() => Promise<{ status: 'listening' | 'already-listening'; port: number }>) | undefined
  stop: (() => Promise<{ status: 'stopped' | 'not-listening' }>) | undefined
  subscribe: ((callback: (value: number) => void) => () => void) | undefined
  /** 보내고 확인(confirmed)됐는지까지 알려준다(TD는 OSC라 늘 false, Blender는 응답으로 true). */
  sendOut: ((value: number) => Promise<{ confirmed: boolean }>) | undefined
}) {
  const { store, param, value, name, start, stop, subscribe, sendOut } = opts
  const [linked, setLinked] = useState(false)
  const [message, setMessage] = useState('')
  const [linkState] = useState(() => new TdLinkState())
  const linkable = !!(start && stop && subscribe && sendOut)

  // 들어오는 값: 켜져 있는 동안만 구독, 끄거나 언마운트되면 반드시 끊는다.
  useEffect(() => {
    if (!linked || !subscribe) return
    const unsubscribe = subscribe((incoming) => {
      linkState.received() // 이번에 적용하는 값은 다시 내보내지 않는다(고리 방지).
      const r = store.dispatch(systemTransaction([{ type: 'param.set', args: { ...param, base: incoming } }], `${name}에서 받음`), { coalesceKey: `ext-link-in-${name}` })
      if (!r.ok) setMessage(`받은 값을 적용하지 못했어요 · ${r.error.message}`)
      else setMessage(`${name}에서 받음 · ${incoming.toFixed(2)}`)
    })
    return unsubscribe
  }, [linked, subscribe, store, param, name, linkState])

  // 나가는 값: 값이 바뀔 때마다, 방금 받은 메아리는 건너뛰고 초당 제한을 지켜서 보낸다.
  useEffect(() => {
    if (!linked || !sendOut || value === undefined || !linkState.shouldSendOut()) return
    sendOut(Math.min(1, Math.max(0, value)))
      .then(({ confirmed }) => setMessage(`${name}로 보냄 · ${value.toFixed(2)} · ${confirmed ? '받은 걸 확인했어요' : '받았는지는 확인 못 해요'}`))
      .catch((error: unknown) => setMessage(`보내지 못했어요 · ${error instanceof Error ? error.message : '알 수 없는 오류'}`))
  }, [linked, sendOut, value, name, linkState])

  const toggle = async () => {
    if (!start || !stop) return
    if (linked) {
      try { await stop() } finally { setLinked(false); setMessage(''); linkState.reset() }
      return
    }
    try {
      const r = await start()
      linkState.reset(); setLinked(true)
      setMessage(r.status === 'already-listening' ? '이미 잇는 중이었어요' : `${name} 값을 받을 준비가 됐어요`)
    } catch (error) { setMessage(`받기를 못 열었어요 · ${error instanceof Error ? error.message : '알 수 없는 오류'}`) }
  }
  useEffect(() => () => { if (linked) void stop?.() }, [stop, linked])

  return { linked, message, toggle, linkable }
}
