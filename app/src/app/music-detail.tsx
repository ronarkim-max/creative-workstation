/**
 * 스텝 상세(MUSIC-V1 · 기본 명세 3절 · 벤치마크 2-A·B·C). 고른 셀(같은 트랙의 한 칸 또는 범위)에서:
 * 음정/화음 · 세기 · 게이트 · 이음 · 미세 타이밍 · 확률 · 연타(개수·곡선·위치) · 조건 · 락 · 락만. 여러 셀이면 "여러 값"을 보이고 절대값(=)/상대(+)를 고름.
 * 고른 속성만 복사·붙여넣기. 예정 보기: 이 셀이 고른 회차에 무엇을 낼지(오프셋·연타 위치·음 끄기·락), 생략 사유, 실제로 적용/놓침.
 */
import { useState, useSyncExternalStore } from 'react'
import { DIV_TICKS, type MusicTrack, type Step, type StepCond } from '../model/music.ts'
import { STEP_ATTRS, STEP_ATTR_LABEL, editRange, rangeValue, ratchetPositions, setCond, setLock, setStepFields, type NumAttr, type StepAttr, type StepClip } from '../model/music-edit.ts'
import { moduleDef } from '../model/music-modules.ts'
import { cellPreview, tickToFrame } from '../loop/music-plan.ts'
import { musicTransport, type MusicApi } from './music-shared.ts'

const NUMS: { attr: NumAttr; label: string; step: number; scale: number; unit: string }[] = [
  { attr: 'velocity', label: '세기', step: 1, scale: 1, unit: '' },
  { attr: 'gate', label: '게이트', step: 1, scale: 100, unit: '%' },
  { attr: 'offset', label: '미세 타이밍', step: 1, scale: 100, unit: '% 스텝' },
  { attr: 'prob', label: '확률', step: 1, scale: 100, unit: '%' },
]
const SKIP: Record<string, string> = { off: '꺼진 셀', cond: '조건이 이 회차가 아님', prob: '확률로 쉼(시드 고정)', fill: 'Fill 조건', muted: '뮤트' }

export function StepDetail({ api, track: t, idx, attrs, setAttrs, clip, onCopy, onPaste }: { api: MusicApi; track: MusicTrack; idx: number[]; attrs: StepAttr[]; setAttrs: (a: StepAttr[]) => void; clip: StepClip | null; onCopy: () => void; onPaste: () => void }) {
  const { music, apply } = api
  const [how, setHow] = useState<'set' | 'add'>('set')
  const [cycle, setCycle] = useState(0)
  const [curve, setCurve] = useState<'even' | 'accel' | 'decel'>('even')
  useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.report)
  const first = t.steps[idx[0]!]!
  const one = idx.length === 1
  const label = one ? `${t.name} ${idx[0]! + 1}번 스텝` : `${t.name} ${idx[0]! + 1}~${idx[idx.length - 1]! + 1}번 (${idx.length}칸)`
  const set = (patch: Partial<Record<keyof Step, unknown>>, what: string) => apply((m) => setStepFields(m, t.id, idx, patch as never), `${what} · ${label}`)
  const lockable = t.chain.flatMap((m) => { const d = moduleDef(m.type); return d && d.role !== 'mod' ? d.params.filter((p) => !p.choices || m.type === 'sampler').map((p) => ({ m, p, d })) : [] })
  const [lockKey, setLockKey] = useState('')
  const dur = DIV_TICKS[t.div]
  const pv = one ? cellPreview(music, t.id, idx[0]!, cycle, { fill: () => musicTransport.fill }) : null
  const sr = musicTransport.sampleRate
  const status = (note?: string) => {
    if (!note) return ''
    const sent = musicTransport.sent.filter((e) => e.note === note && e.kind === 'on')
    if (!sent.length) return '예정'
    const ok = musicTransport.applied.find((a) => a.note === note)
    if (ok) return ok.actual === ok.target ? '실제로 적용(목표 프레임 그대로)' : `적용 · ${ok.actual - ok.target}프레임 차이`
    if (musicTransport.missed.find((a) => a.note === note)) return '늦어서 놓침'
    return '보냄(아직 안 울림)'
  }
  return (
    <section className="music-detail" aria-label="스텝 상세">
      <h3>{label}</h3>
      <div className="music-fields">
        <label>상태<select aria-label="스텝 상태" value={one ? first.state : ''} onChange={(e) => set({ state: e.target.value }, '상태')}>{!one && <option value="">여러 값</option>}<option value="off">끔</option><option value="on">켬</option><option value="accent">강세(+24)</option></select></label>
        <label title="쉼표로 나눈 MIDI 음정(화음). 비우면 트랙 기본음">음정<input aria-label="음정(쉼표로 화음)" onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} defaultValue={one ? (first.pitches ?? []).join(',') : ''} placeholder={one ? `기본 ${t.pitch}` : '여러 값'} key={`p-${t.id}-${idx.join('.')}-${(first.pitches ?? []).join(',')}`}
          onBlur={(e) => { const txt = e.target.value.trim(); if (!txt) { set({ pitches: undefined }, '음정 기본값'); return } const ps = txt.split(/[,\s]+/).map(Number); if (ps.every((p) => Number.isInteger(p) && p >= 0 && p <= 127) && ps.length <= 8) set({ pitches: ps }, '음정'); else api.notify('음정은 0~127 정수, 8개까지') }} /></label>
        <div className="music-how" role="radiogroup" aria-label="범위 편집 방식"><label><input type="radio" checked={how === 'set'} onChange={() => setHow('set')} />= 값</label><label><input type="radio" checked={how === 'add'} onChange={() => setHow('add')} />+ 더하기</label></div>
        {NUMS.map(({ attr, label: l, scale, unit }) => {
          const v = rangeValue(music, t.id, idx, attr)
          return <label key={attr}>{l}<input type="number" aria-label={l} key={`${attr}-${String(v)}-${how}`} defaultValue={how === 'add' ? 0 : v === 'mixed' || v === null ? '' : Math.round(v * scale * 100) / 100} placeholder={v === 'mixed' ? '여러 값' : ''}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            onBlur={(e) => { if (e.target.value === '') return; const x = Number(e.target.value) / scale; if (!Number.isFinite(x) || (how === 'add' && x === 0)) return; apply((m) => editRange(m, t.id, idx, attr, how, x), `${l} ${how === 'add' ? '더하기' : ''} · ${label}`) }} />{unit}
            {one && first[attr] !== undefined && <button className="music-mini" aria-label={`${l} 덮어쓰기 지우기`} onClick={() => set({ [attr]: undefined }, `${l} 기본값`)}>×</button>}</label>
        })}
        <label><input type="checkbox" aria-label="이음" checked={one ? !!first.tie : false} onChange={(e) => set({ tie: e.target.checked || undefined }, '이음')} />이음(다음 셀 같은 음 이어감)</label>
        <label><input type="checkbox" aria-label="락만" checked={one ? !!first.lockOnly : false} onChange={(e) => set({ lockOnly: e.target.checked || undefined }, '락만')} />락만(음 없이 값만)</label>
      </div>
      <fieldset className="music-ratchet"><legend>연타</legend>
        <label>개수<select aria-label="연타 개수" value={one && first.ratchet ? first.ratchet.n : 1} onChange={(e) => { const n = Number(e.target.value); if (n < 2) { set({ ratchet: undefined }, '연타 없음'); return } const at = ratchetPositions(n, curve, dur); if (!at) { api.notify(`이 분할(${t.div})에서 ${n}타 ${curve}는 틱이 겹쳐요 — 개수를 줄이거나 곡선을 바꾸세요`); return } set({ ratchet: { n, at } }, `연타 ${n}`) }}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n === 1 ? '없음' : `${n}타`}</option>)}</select></label>
        <label>곡선<select aria-label="연타 곡선" value={curve} onChange={(e) => { const c = e.target.value as typeof curve; setCurve(c); if (one && first.ratchet) { const at = ratchetPositions(first.ratchet.n, c, dur); if (at) set({ ratchet: { ...first.ratchet, at } }, `연타 곡선 ${c}`); else api.notify('틱이 겹쳐요') } }}><option value="even">균등</option><option value="accel">가속(점점 촘촘)</option><option value="decel">감속(점점 벌어짐)</option></select></label>
        {one && first.ratchet && <label title="셀 폭 대비 위치(0 이상 1 미만, 첫 값 0, 커지는 순서)">위치<input aria-label="연타 위치" onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} key={first.ratchet.at.join(',')} defaultValue={first.ratchet.at.map((x) => Math.round(x * 1000) / 1000).join(',')}
          onBlur={(e) => { const at = e.target.value.split(/[,\s]+/).map(Number); const ok = at.length === first.ratchet!.n && at[0] === 0 && at.every((x, k) => x >= 0 && x < 1 && (k === 0 || x > at[k - 1]!)); if (ok) set({ ratchet: { ...first.ratchet!, at } }, '연타 위치'); else api.notify(`위치 ${first.ratchet!.n}개, 첫 값 0, 커지는 순서, 1 미만`) }} /></label>}
      </fieldset>
      <label>조건<select aria-label="조건" value={one ? condKey(first.cond) : ''} onChange={(e) => apply((m) => setCond(m, t.id, idx, parseCond(e.target.value)), `조건 · ${label}`)}>{!one && <option value="">여러 값</option>}
        <option value="always">항상</option><option value="first">첫 회차만</option><option value="fill">Fill일 때</option><option value="notfill">Fill 아닐 때</option>
        {[2, 4, 8].flatMap((of) => Array.from({ length: of }, (_, k) => <option key={`${k + 1}/${of}`} value={`nth:${k + 1}:${of}`}>{`${of}회차마다 ${k + 1}번째`}</option>))}</select></label>
      <fieldset className="music-locks"><legend>파라미터 락</legend>
        {one && (first.locks ?? []).map((l) => { const m = t.chain.find((x) => x.id === l.module), p = m ? moduleDef(m.type)?.params.find((x) => x.id === l.param) : undefined
          return <div key={`${l.module}.${l.param}`} className="music-lock">{m ? `${moduleDef(m.type)?.label} · ${p?.label ?? l.param}` : `대상 없음(${l.param}) — 쉼`}
            <input type="number" aria-label={`락 값 ${p?.label ?? l.param}`} defaultValue={l.value} key={`${l.value}`} step="any" min={p?.min} max={p?.max} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} onBlur={(e) => { const v = Number(e.target.value); if (p && v >= p.min && v <= p.max) apply((mm) => setLock(mm, t.id, idx, l.module, l.param, v), `락 값 · ${label}`) }} />{p?.unit}
            <button className="music-mini" aria-label={`락 빼기 ${p?.label ?? l.param}`} onClick={() => apply((mm) => setLock(mm, t.id, idx, l.module, l.param, null), `락 빼기 · ${label}`)}>×</button></div> })}
        <select aria-label="락 걸 값" value={lockKey} onChange={(e) => setLockKey(e.target.value)}><option value="">값 고르기…</option>{lockable.map(({ m, p, d }) => <option key={`${m.id}.${p.id}`} value={`${m.id}|${p.id}`}>{d.label} · {p.label}</option>)}</select>
        <button disabled={!lockKey} onClick={() => { const [mid, pid] = lockKey.split('|'); const m = t.chain.find((x) => x.id === mid)!; apply((mm) => setLock(mm, t.id, idx, mid!, pid!, m.params[pid!]!), `락 더하기 · ${label}`) }}>락 더하기(지금 값)</button>
      </fieldset>
      <fieldset className="music-copy"><legend>고른 속성만 복사</legend>
        {STEP_ATTRS.map((a) => <label key={a}><input type="checkbox" aria-label={`복사 속성 ${STEP_ATTR_LABEL[a]}`} checked={attrs.includes(a)} onChange={(e) => setAttrs(e.target.checked ? [...attrs, a] : attrs.filter((x) => x !== a))} />{STEP_ATTR_LABEL[a]}</label>)}
        <div><button onClick={onCopy} disabled={!attrs.length}>복사(Ctrl+C)</button><button onClick={onPaste} disabled={!clip}>여기에 붙여넣기(Ctrl+V)</button>{clip && <span className="muted"> {clip.cells.length}칸 · {clip.attrs.map((a) => STEP_ATTR_LABEL[a]).join('·')}</span>}</div>
      </fieldset>
      {pv && <div className="music-preview" aria-label="예정 이벤트">
        <label>회차<input type="number" aria-label="미리 볼 회차" min={0} value={cycle} onChange={(e) => setCycle(Math.max(0, Math.round(Number(e.target.value))))} /></label>
        {pv.skip ? <p>이 회차에는 울리지 않아요 — {SKIP[pv.skip] ?? pv.skip}</p> : <ul>{pv.events.map((e, k) => <li key={k}>{e.kind === 'on' ? '켜기' : e.kind === 'off' ? '끄기' : e.kind === 'lock' ? '락' : '락 풀기'} · 틱 {e.tick} ({tickToFrame(e.tick, music.bpm, sr)}프레임@{sr / 1000}k){e.pitch !== undefined && e.kind === 'on' ? ` · 음 ${e.pitch} · 세기 ${Math.round((e.vel ?? 0) * 127)}` : ''}{e.kind === 'lock' ? ` · ${e.param}=${e.value}` : ''}{e.kind === 'on' ? ` · ${status(sentNote(e.note, cycle))}` : ''}</li>)}</ul>}
      </div>}
    </section>
  )
}
const sentNote = (note: string | undefined, _cycle: number) => note
const condKey = (c?: StepCond) => (!c ? 'always' : c.kind === 'nth' ? `nth:${c.at}:${c.of}` : c.kind)
function parseCond(v: string): StepCond | undefined {
  if (v === 'always' || v === '') return undefined
  if (v.startsWith('nth:')) { const [, at, of] = v.split(':'); return { kind: 'nth', at: Number(at), of: Number(of) } }
  return { kind: v as 'first' | 'fill' | 'notfill' }
}
