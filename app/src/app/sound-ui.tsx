import { useSyncExternalStore } from 'react'
import type { Project } from '../model/types.ts'
import { MAX_VOLUME, type FmVoice } from './audio-engine.ts'

/** 실제 소리 켜기/끄기 + 음량. 처음엔 꺼짐(사람이 켤 때만 소리). 켜면 작품의 소리 노드가 결과에 이어져 있을 때 FM 소리가 난다. */
export function SoundToggle({ voice, project, onTear }: { voice: FmVoice; project?: Project; onTear?: (nodeId: string) => void }) {
  const state = useSyncExternalStore(voice.subscribe, voice.getState)
  useSyncExternalStore(voice.subscribe, voice.getVersion)
  const ids = voice.getIds()
  if (state === 'unavailable') return null
  const on = state === 'on'
  return <span className="sound-toggle">
    <button aria-pressed={on} onClick={() => { void (on ? voice.stop() : voice.start()) }} title="작품의 소리 노드(FM)를 실제 소리로 내요 · Web Audio · 처음엔 꺼져 있어요">{on ? '소리 끄기' : '소리 켜기'}</button>
    {on && <input type="range" aria-label="소리 음량" min={0} max={MAX_VOLUME} step={0.01} defaultValue={voice.volume} onChange={(e) => voice.setVolume(Number(e.target.value))} />}
    {state === 'failed' && <small role="alert">소리를 켜지 못했어요: {voice.error}</small>}
    {on && ids.length > 0 && <span className="sound-voices" role="group" aria-label="지금 나는 소리">
      {ids.map((id) => { const name = project?.composition.nodes[id]?.label ?? id, heard = voice.audible(id)
        return <span key={id} className="sound-voice" data-heard={heard || undefined}>
          <span>{name}</span>
          {/* EXPR-CLOSURE-01: 식 소리의 계산 부하(소리 스레드가 잰 값) — 무거워지면 끊기기 전에 보이게. 가벼우면 풍선 글로만 */}
          {(() => { const l = voice.exprLoad(id); if (l === null) return null; const heavy = l >= 50
            return <small className={heavy ? 'sound-load heavy' : 'sound-load muted'} data-testid="expr-load" role={heavy ? 'status' : undefined} title={`이 식 소리가 소리 계산 시간의 약 ${Math.round(l)}%를 써요(소리 스레드가 잰 값 · 100%에 가까우면 끊겨요)`}>{heavy ? `계산 ${Math.round(l)}% · 끊길 수 있어요` : `계산 ${l < 1 ? '1% 미만' : `${Math.round(l)}%`}`}</small> })()}
          {ids.length > 1 && <><button aria-pressed={voice.solo === id} onClick={() => voice.setSolo(id)} title="이 소리만 들어요(다시 누르면 모두)">이것만</button>
          <button aria-pressed={voice.muted.has(id)} disabled={!!voice.solo} onClick={() => voice.toggleMute(id)} title="이 소리만 잠깐 꺼요">끄기</button></>}
          {onTear && <button onClick={() => onTear(id)} title="이 소리가 방금 10초 동안 밝아지고 어두워진 움직임(변조 지수)과 만드는 규칙을 라이브러리로">뜯기</button>}
        </span> })}
      {ids.length > 1 && <small className="muted">듣기 설정 · 작품은 안 바뀜</small>}
    </span>}
  </span>
}
