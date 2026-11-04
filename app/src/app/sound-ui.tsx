import { useSyncExternalStore } from 'react'
import { MAX_VOLUME, type FmVoice } from './audio-engine.ts'

/** 실제 소리 켜기/끄기 + 음량. 처음엔 꺼짐(사람이 켤 때만 소리). 켜면 작품의 소리 노드가 결과에 이어져 있을 때 FM 소리가 난다. */
export function SoundToggle({ voice }: { voice: FmVoice }) {
  const state = useSyncExternalStore(voice.subscribe, voice.getState)
  if (state === 'unavailable') return null
  const on = state === 'on'
  return <span className="sound-toggle">
    <button aria-pressed={on} onClick={() => { void (on ? voice.stop() : voice.start()) }} title="작품의 소리 노드(FM)를 실제 소리로 내요 · Web Audio · 처음엔 꺼져 있어요">{on ? '소리 끄기' : '소리 켜기'}</button>
    {on && <input type="range" aria-label="소리 음량" min={0} max={MAX_VOLUME} step={0.01} defaultValue={voice.volume} onChange={(e) => voice.setVolume(Number(e.target.value))} />}
    {state === 'failed' && <small role="alert">소리를 켜지 못했어요: {voice.error}</small>}
  </span>
}
