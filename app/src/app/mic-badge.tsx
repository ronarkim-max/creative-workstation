import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { micDevice } from './mic-device.ts'

/**
 * MIC-INPUT-01 · 독립 검토(Codex 2026-11-12) #2: 마이크가 켜져 있으면 **어느 화면에서나** 보이는 표시와 끄기 단추.
 * 마이크는 작품을 움직이는 입력이라 화면을 옮겨도 켜져 있다 — 켜진 줄 모르는 채로 두지 않는다.
 * D3 검토 M4: 자리 = 아래 설명 줄 안 자기 칸(MUSIC-OPEN-INBAR와 같은 길 — 줄의 다른 단추와 겹치지 않음). 줄이 숨었을 때(결과 화면 도구 숨김 · 시작 화면)만 오른쪽 아래에 뜸.
 *   줄 안에 있는 동안은 줄을 덮던 화면(음악 편집·월드 타임라인·AI 창)이 줄 높이만큼 올라감(design.css — `--cw-bar-h`).
 * D3 Q2: Capture 녹음 중 마이크를 끄면(Live 닫힘·모드 내려감 포함) 그때까지 녹음을 묻는다 — 남기기 / 버리기(버리면 파일도 안 생김).
 */
export function MicBadge() {
  useSyncExternalStore(micDevice.subscribe, () => `${micDevice.on}|${micDevice.live}|${micDevice.monitor}|${micDevice.capturing}|${micDevice.captureAsk !== null}|${micDevice.lost}`)
  const slot = useMicSlot(micDevice.on || micDevice.captureAsk !== null || micDevice.lost !== null)
  const ask = micDevice.captureAsk
  if (!micDevice.on && !ask && !micDevice.lost) return null
  const node = <span className={`mic-badge${slot ? ' in-bar' : ''}`} role="status" data-testid="mic-badge" title="마이크가 켜져 있어요 — 원음은 전송하지 않아요. Feature는 숫자만, Live는 이 앱 Pd로만(저장 없음), Capture는 누른 녹음만 로컬 작품 자산">
    {micDevice.on && <>● 마이크 켜짐{micDevice.live ? ` · Live${micDevice.monitor ? '(스피커로)' : '(스피커로 안 나감)'}` : ''}{micDevice.capturing ? ' · 녹음 중' : ''} <button onClick={() => micDevice.stop()}>끄기</button></>}
    {!micDevice.on && micDevice.lost && <span>⚠ {micDevice.lost} <button onClick={() => micDevice.dismissLost()}>닫기</button></span>}
    {ask && <span role="group" aria-label="멈춘 마이크 녹음"> 녹음 {ask.seconds.toFixed(1)}초를 <button onClick={() => ask.keep()}>남기기</button> <button onClick={() => ask.drop()}>버리기</button></span>}
  </span>
  return slot ? createPortal(node, slot) : node
}

/** 아래 설명 줄의 마이크 칸 — 줄이 보일 때만(결과 화면에서 도구가 숨으면 null → 뜬 배지) · 줄 높이를 `--cw-bar-h`로 알림 */
function useMicSlot(want: boolean): HTMLElement | null {
  // 칸은 비면 숨으므로(display none) 줄(부모)이 보이는지로 판단
  const find = () => { const s = document.querySelector<HTMLElement>('[data-mic-slot]'), w = s?.closest('.workstation'); return s && w && w.getAttribute('data-chrome') !== 'off' && (s.parentElement as HTMLElement | null)?.offsetParent != null ? s : null }
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!want) return
    let live = true
    queueMicrotask(() => { if (live) setSlot(find()) })
    const w = document.querySelector('.workstation'); if (!w) return () => { live = false }
    const o = new MutationObserver(() => setSlot(find())); o.observe(w, { attributes: true, attributeFilter: ['data-chrome', 'data-started', 'data-view'], childList: true })
    return () => { live = false; o.disconnect() }
  }, [want])
  const here = want && slot?.isConnected ? slot : null
  useEffect(() => {
    const bar = here?.closest<HTMLElement>('.manual-panel'), root = document.documentElement
    if (bar) root.style.setProperty('--cw-bar-h', `${bar.offsetHeight}px`)
    return () => { root.style.removeProperty('--cw-bar-h') }
  }, [here])
  return here
}
