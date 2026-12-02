/**
 * RUE P1-io 검토 D2(사용자 12-02 "옛 작품은 효과 끈 채 열기 (권장)"): Pd 트랙 효과 줄의 켬·끔 표시.
 * 표지 MusicPd.fx가 없으면(P1-io 전에 저장된 작품) Pd 소리는 체인 효과를 지나지 않는다(예전 소리 그대로) → '꺼짐 — 켜면 들림' + 켜기(실행 취소 한 칸).
 * 켠 뒤에는 끄기(예전처럼)도 둔다 — 사람이 고름. 효과 모듈이 없으면 아무것도 안 보임.
 */
import type { MusicTrack } from '../model/music.ts'
import { moduleDef } from '../model/music-modules.ts'
import type { MusicApi } from './music-shared.ts'

export function PdFxNote({ api, track: t }: { api: MusicApi; track: MusicTrack }) {
  if (!t.pd || !t.chain.some((m) => moduleDef(m.type)?.role === 'fx')) return null
  const on = t.pd.fx === true
  const set = (fx: boolean) => api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => { if (x.id !== t.id || !x.pd) return x; const pd = { ...x.pd }; if (fx) pd.fx = true; else delete pd.fx; return { ...x, pd } }) }), `${fx ? 'Pd 효과 켬' : 'Pd 효과 끔'} · ${t.name}`)
  return <p role="status" aria-label={`${t.name} Pd 효과 줄`} className={on ? 'muted' : 'music-warn'} data-pd-fx={on ? 'on' : 'off'}>
    {on ? <>Pd 소리가 아래 효과를 지나요 <button onClick={() => set(false)}>효과 끄기(예전처럼)</button></>
      : <>효과 꺼짐 — 켜면 들림(지금은 Pd 소리가 아래 효과를 지나지 않아요 · Pd가 효과를 지나기 전에 저장된 작품은 예전 소리 그대로 이렇게 열려요) <button onClick={() => set(true)}>효과 켜기</button></>}
  </p>
}
