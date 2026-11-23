import { useEffect, useRef, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { systemTransaction } from './editing.ts'
import { TD_LINK_HZ, TdLinkState } from '../loop/td-link.ts'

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
  /** EXT-LINK-ANY(R3): 선에서 오가는 0..1 값을 그 매개변수의 실제 범위 값으로(없으면 그대로 — 0..1 매개변수) */
  fromWire?: (wire: number) => number
  /** 독립 검토 2차 #3: 잇던 대상이 없어져 멈추는 중 — 그 사이에 들어온 값도 넣지 않는다 */
  paused?: boolean
}) {
  const { store, param, value, name, start, stop, subscribe, sendOut } = opts
  const wire = useRef(opts.fromWire), paused = useRef(!!opts.paused)
  useEffect(() => { wire.current = opts.fromWire; paused.current = !!opts.paused })
  const [linked, setLinked] = useState(false)
  const [message, setMessage] = useState('')
  const [linkState] = useState(() => new TdLinkState())
  const linkable = !!(start && stop && subscribe && sendOut)
  const out = useRef({ sendOut, name })
  useEffect(() => { out.current = { sendOut, name } })
  /** 상대와 마지막으로 맞춰진 값(우리가 보냈거나 상대에게서 받은 값). */
  const lastValue = useRef<number | undefined>(undefined)

  // 들어오는 값: 켜져 있는 동안만 구독, 끄거나 언마운트되면 반드시 끊는다.
  useEffect(() => {
    if (!linked || !subscribe) return
    const unsubscribe = subscribe((incoming) => {
      if (paused.current) return
      // 독립 검토(Codex 2026-11-12) #3: 숫자가 아닌 것이 오면 작품에 넣지 않는다(다리 쪽 검사에 기대지 않음)
      if (typeof incoming !== 'number' || !Number.isFinite(incoming)) { setMessage(`${name}에서 숫자가 아닌 값이 와서 버렸어요`); return }
      // 받은 값은 "이미 상대와 맞춰진 값"으로 기억한다 → 아래 나가는 쪽이 같은 값을 다시 보내지 않는다(고리 방지).
      // (예전의 "한 번 건너뛰기"는 지금 값과 같은 값을 받으면 건너뛰기가 남아 다음 진짜 변경을 삼켰다.)
      lastValue.current = incoming
      const r = store.dispatch(systemTransaction([{ type: 'param.set', args: { ...param, base: wire.current ? wire.current(incoming) : incoming } }], `${name}에서 받음`), { coalesceKey: `ext-link-in-${name}` })
      if (!r.ok) setMessage(`받은 값을 적용하지 못했어요 · ${r.error.message}`)
      else setMessage(`${name}에서 받음 · ${incoming.toFixed(2)}`)
    })
    return unsubscribe
  }, [linked, subscribe, store, param, name, linkState])

  // 나가는 값: 값이 "실제로 바뀌었을 때만" 보낸다. 초당 제한에 걸리면 버리지 않고 잠시 뒤 그때의 최신 값을
  // 보낸다(마지막 값이 사라져 상대가 옛 값에 머무는 일 방지). sendOut·name은 렌더마다 새로 만들어지므로 ref로
  // 읽는다 — 의존성에 넣으면 상관없는 다시 그리기(예: 노드 클릭)마다 같은 값을 또 보내고, 받은 값을 되돌려
  // 보내는 고리가 생긴다(2026-11-04 발견·수정).
  useEffect(() => {
    if (!linked) { lastValue.current = undefined; return }
    // 범위를 맞춘 값(EXT-LINK-ANY)은 받은 값을 되돌려 계산할 때 끝자리가 달라질 수 있다 — 그 차이로 되돌려 보내지 않는다
    if (value === undefined || value === lastValue.current || (lastValue.current !== undefined && Math.abs(value - lastValue.current) < 1e-6)) return
    lastValue.current = value
    let timer: number | undefined
    const attempt = () => {
      timer = undefined
      const { sendOut: send, name: who } = out.current
      if (!send) return
      if (!linkState.shouldSendOut()) { timer = window.setTimeout(attempt, 1000 / TD_LINK_HZ); return }
      send(Math.min(1, Math.max(0, value)))
        .then(({ confirmed }) => setMessage(`${who}로 보냄 · ${value.toFixed(2)} · ${confirmed ? '받은 걸 확인했어요' : '받았는지는 확인 못 해요'}`))
        .catch((error: unknown) => setMessage(`보내지 못했어요 · ${error instanceof Error ? error.message : '알 수 없는 오류'}`))
    }
    attempt()
    return () => { if (timer !== undefined) window.clearTimeout(timer) } // 더 새 값이 오면 옛 값 재시도는 취소
  }, [linked, value, linkState])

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
