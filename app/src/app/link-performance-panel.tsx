import { useState } from 'react'
import { cueAt, putCue, validScore, type LinkCue, type LinkScore } from '../model/link-performance.ts'
import { MUSIC_PPQ, type MusicSection } from '../model/music.ts'
import { performanceValue, type ControlSource } from '../loop/blend-link.ts'
import { musicTransport } from './music-shared.ts'

type Source = Extract<ControlSource, { kind: 'step-envelope' }>
const modes = { manual: '직접 연주', rule: '박 규칙', auto: '자율 변화' }
export function LinkPerformancePanel({ source, id, music, save }: { source: Source; id: string; music: MusicSection; save(s: LinkScore): void }) {
  const score = source.score ?? { cues: [] }
  const [armed, arm] = useState(false), [beat, setBeat] = useState(0), [donor, setDonor] = useState(-1)
  const [message, say] = useState('')
  const tickNow = () => Math.max(0, Math.round(armed && musicTransport.state === 'playing' ? musicTransport.heardTick() : beat * MUSIC_PPQ))
  const at = tickNow(), cue = cueAt(score.cues, at)
  const commit = (next: LinkScore) => {
    if (!validScore(next)) { say('기록은 최대 512곳이에요. 최솟값·최댓값과 허용한 박도 확인하세요.'); return }
    save(next); say('')
  }
  const edit = (part: Partial<LinkCue>) => {
    const tick = tickNow()
    commit(putCue(score, { ...cueAt(score.cues,tick), ...part, tick }))
  }
  const echo = score.echo
  const other = score.cues.find(c => c.tick === donor)
  const mixed = other ? { ...cue, low: other.low, high: other.high, beats: other.beats, tick: at } : null
  const first = performanceValue(music,id,source,at)
  const after = mixed ? performanceValue(music,id,{ ...source,score: putCue(score,mixed) },at) : first
  return <details><summary>연결 연주와 기록</summary>
    <label><input type="checkbox" checked={armed} onChange={e => arm(e.target.checked)} />재생 위치에 조작 기록</label>
    <label>편집 위치 (박) <input type="number" min="0" step="0.25" value={beat} onChange={e => { const v=e.target.valueAsNumber; if (Number.isFinite(v) && v>=0 && v<1000000) setBeat(v) }} /></label>
    <div>{(Object.keys(modes) as LinkCue['mode'][]).map(mode => <button key={mode} aria-pressed={cue.mode === mode} onClick={() => edit({mode})}>{modes[mode]}</button>)}</div>
    <label>직접 연주 값 <input type="range" min="0" max="1" step="0.01" value={cue.value} onChange={e => edit({ mode:'manual',value:e.target.valueAsNumber })} /></label>
    {(['low','high'] as const).map(k=><label key={k}>{k==='low'?'자율 최솟값':'자율 최댓값'} <input type="number" min="0" max="1" step="0.05" value={cue[k]} onChange={e=>edit({[k]:e.target.valueAsNumber})}/></label>)}
    <div>자율 값이 바뀌어도 되는 박 {[0,1,2,3].map(i=><label key={i}><input type="checkbox" checked={!!(cue.beats & (1<<i))} onChange={()=>edit({beats:cue.beats^(1<<i)})}/>{i+1}</label>)}</div>
    <button disabled={cue.mode!=='auto'} onClick={()=>{
      const tick=tickNow(), end=(Math.floor(tick/MUSIC_PPQ)+1)*MUSIC_PPQ
      const original=cueAt(score.cues,tick)
      const value=performanceValue(music,id,{...source,score:{cues:score.cues}},tick)
      let next=putCue(score,{...original,tick,mode:'manual',value})
      if (!score.cues.some(c=>c.tick===end)) next=putCue(next,{...cueAt(score.cues,end),tick:end})
      commit(next)
    }}>지금 자율 값만 다음 박까지 채택</button>
    <label>직전 3D 면적을 입력에 되먹이는 비율 <input type="number" min="0" max="1" step="0.05" value={score.areaMix ?? 0}
      onChange={e=>commit({...score,areaMix:e.target.valueAsNumber})} /></label>
    {!!score.areaMix && <small>첫 평가는 원래 값으로 시작해요. 이후 면적을 면적/(1+면적)으로 바꾸고 입력 범위에 맞춰 섞어요. 순간 비교는 이 측정값을 섞기 전의 값이에요.</small>}
    <label><input type="checkbox" checked={!!echo} onChange={e=>{
      const next={...score}
      if(e.target.checked) next.echo={delay:1,repeats:2,feedback:0.5}; else delete next.echo
      commit(next)
    }}/>지연·반복 켜기</label>
    {echo && <>{(['delay','repeats','feedback'] as const).map(k=><label key={k}>{{delay:'지연 (박)',repeats:'반복 횟수',feedback:'되먹임 비율'}[k]}
      <input type="number" min={k==='delay'?1/16:k==='repeats'?1:0} max={k==='delay'?16:k==='repeats'?8:1} step={k==='repeats'?1:'any'} value={echo[k]}
        onChange={e=>{const next={...score,echo:{...echo,[k]:e.target.valueAsNumber}};if(validScore(next))commit(next);else say('지연은 1/16~16박, 반복은 최대 8번, 되먹임은 0~1까지예요.')}} /></label>)}
      <small>갱신 한 번에 입력을 {echo.repeats+1}회 계산합니다.</small></>}
    {score.cues.length>0 && <><label>기록한 순간 <select value={donor} onChange={e=>setDonor(Number(e.target.value))}>
      <option value={-1}>선택</option>{score.cues.map(c=><option value={c.tick} key={c.tick}>{(c.tick/MUSIC_PPQ).toFixed(3)}박 · {modes[c.mode]}</option>)}</select></label>
      {other && <><button onClick={()=>{arm(false);setBeat(other.tick/MUSIC_PPQ)}}>이 순간 열기</button>
        <button onClick={()=>commit({ ...score,cues:score.cues.filter(c=>c.tick!==other.tick) })}>선택한 기록 지우기</button>
        {mixed && <button onClick={()=>edit({low:other.low,high:other.high,beats:other.beats})}>범위·허용 박만 현재 순간에 가져오기</button>}
        <output>현재 {first.toFixed(3)} · 결합 후 {after.toFixed(3)}</output></>}
    </>}
    <span role="status">{message}</span>
  </details>
}
