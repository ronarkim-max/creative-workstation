import { useEffect, useState } from 'react'

/** 사람이 도구를 쓰는 중이라고 볼 곳: 이 위에 마우스가 있거나 글자를 입력 중이면 숨기지 않는다. */
const BUSY = '.workspace-toolbar:hover, .workspace-viewbar:hover, .stage-actions:hover, .td-filmstrip:hover, .manual-panel:hover, .picture-switch:hover, .floating-tools-layer :hover'
const typing = () => {
  const el = document.activeElement
  return !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable)
}

/**
 * E4-RESULT-Q 2안 "몰입"(사용자 선택 2026-11-04): 결과 화면에서 입력이 없으면 delay 뒤 도구를 숨기고,
 * 마우스·클릭·휠·키·초점 이동이 있으면 바로 보인다. hold면 계속 보인다(열린 창·선택·입력 등).
 */
export function useAutoHide(enabled: boolean, hold: boolean, delay = 2000): boolean {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    if (!enabled) return
    let timer = 0
    const hide = () => { if (document.querySelector(BUSY) || typing()) { timer = window.setTimeout(hide, delay); return } setShown(false) }
    const show = () => { setShown(true); window.clearTimeout(timer); timer = window.setTimeout(hide, delay) }
    const first = window.setTimeout(show, 0)
    const events = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focusin'] as const
    for (const e of events) window.addEventListener(e, show, { passive: true })
    return () => { window.clearTimeout(first); window.clearTimeout(timer); for (const e of events) window.removeEventListener(e, show) }
  }, [enabled, delay])
  return !enabled || hold || shown
}

/** "도구 계속 보이기"(이 컴퓨터에 기억): 켜면 결과 화면에서도 도구를 숨기지 않는다. */
export const KEEP_CHROME_KEY = 'cw.keepTools.v1'
export function useKeepChrome(): [boolean, (v: boolean) => void] {
  const [keep, setKeepState] = useState(() => { try { return localStorage.getItem(KEEP_CHROME_KEY) === '1' } catch { return false } })
  const setKeep = (v: boolean) => { setKeepState(v); try { localStorage.setItem(KEEP_CHROME_KEY, v ? '1' : '0') } catch { /* 이번 실행 동안만 */ } }
  return [keep, setKeep]
}
