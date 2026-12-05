/**
 * ARRANGE-2 (사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — ARRANGE-01의 '안 한 것: AI가 클립을 놓는 단계 말'):
 * Claude가 MCP 도구 app_music으로 **시퀀서(편곡)** 를 직접 짓는 말. 사람의 편집과 같은 편집 함수(model/music-arrange · music-edit)를 부르고,
 * 한 부름 = music.set 한 번 = 실행 취소 한 칸. 하나라도 틀리면 아무것도 안 바뀜(이유를 돌려줌).
 * 시간 단위는 **박(사분음표)** — 1박 = 3,840틱 · 4박 = 한 마디. 120 BPM에서 한 마디 = 2초(다른 프로그램과 맞추는 공통 박자 한 바퀴).
 *
 * ops:
 *  { op:'bpm', bpm }                                        템포
 *  { op:'track', preset, name?, as? }                       트랙 더하기(kick hat snare bass chord perc lead slice empty) — as: 이 부름 안 별명 "$as"
 *  { op:'pattern', track, steps }                           트랙 기본 패턴(편곡 안 한 트랙은 이것이 끝없이 되풀이)
 *  { op:'clip', track, start, length, steps? | notes?, content?, loop?, name?, as? }   클립 놓기(겹친 자리는 새 클립이 이김)
 *  { op:'move', track, clip, start?, to? }                  클립 옮기기(to = 다른 트랙)
 *  { op:'resize', track, clip, length }  { op:'remove', track, clip }
 *  { op:'loop', from, to } | { op:'loop', off:true }        되풀이 구간
 *  ARRANGE-3 (사람 화면과 같은 함수 — model/music-arrange3.ts):
 *  { op:'rename', track, clip, name }                       클립 이름(빈 글 = 이름 뺌)
 *  { op:'shift', clips:[{track,clip}], by?, tracks? }       여러 클립을 같이 by 박 · tracks 줄(+아래 −위) — 묶음 모양 그대로
 *  { op:'dup', clips:[{track,clip}] }                       여러 클립을 묶음 길이만큼 뒤에 복제
 * steps: "x...X...x...x..." (x 켬 · X 강세 · 그 밖 끔) 또는 { hits:[0,4,…], accents?:[…], length?, div?, pitch?:{ "0":36, "4":[60,64] },
 *        prob?:{ "3":0.5 } (발음 확률 0..1) · offset?:{ "3":0.2 } (미세 타이밍, 스텝 길이 대비 -0.49..0.49) · vel?:{ "3":90 } (1..127) · gate?:{ "3":0.3 } (0.01..1) }
 *        — ART-TIDEWELL-01: 사람 편집기(스텝 칸)에는 있던 확률·미세 타이밍·세기·게이트를 AI 편곡 말에도(전에는 켬/강세·음정만 낼 수 있었음)
 * notes: [{ at, dur, pitch, vel? }] — at·dur는 클립 시작부터의 박. content = 내용 한 바퀴의 박(없으면 클립 길이).
 */
import { MUSIC_MAX_STEPS, MUSIC_PPQ, TRACK_DIVS, ticksPerBar, emptyMusic, newStep, type ArrClip, type ArrSteps, type MusicSection, type MusicTrack, type Step, type TrackDiv } from '../model/music.ts'
import { addTrack, TRACK_PRESETS, type TrackPreset } from '../model/music-edit.ts'
import { ARR_MAX_TICK, ARR_MIN_LEN, addClip, arrangementEnd, barBeat, clipEnd, moveClip, moveClipToTrack, removeClip, resizeClip, setLoopRegion } from '../model/music-arrange.ts'
import { duplicateClips, moveClipsAcross, renameClip } from '../model/music-arrange3.ts'
import { CLIP_MAX_LEN, CLIP_MAX_NOTES, CLIP_MIN_LEN, type MidiClip } from '../model/music-seqtypes.ts'

export const MUSIC_OPS_MAX = 64
type NewId = (prefix: string) => string
type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, at: string, lo: number, hi: number): number => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(`${at}: ${lo}..${hi} 사이 수가 필요해요`); return v }
const ticks = (beats: unknown, at: string, lo = 0): number => Math.round(num(beats, at, lo, ARR_MAX_TICK / MUSIC_PPQ) * MUSIC_PPQ)
const pitchList = (v: unknown, at: string): number[] => { const a = Array.isArray(v) ? v : [v]; if (!a.length || a.length > 8) throw new Error(`${at}: 음정 1~8개`); return a.map((p, i) => Math.round(num(p, `${at}[${i}]`, 0, 127))) }

function stepsOf(v: unknown, at: string, base: { length: number; div: TrackDiv }, newId: NewId): ArrSteps {
  let length = base.length, div = base.div
  const state: ('off' | 'on' | 'accent')[] = []
  let pitch: Rec = {}
  const per: Partial<Record<'prob' | 'offset' | 'vel' | 'gate', Rec>> = {}
  if (typeof v === 'string') {
    const s = v.replace(/[\s|]/g, '')
    if (!s.length || s.length > MUSIC_MAX_STEPS) throw new Error(`${at}: 글자 1~${MUSIC_MAX_STEPS}개("x...X...")`)
    length = s.length
    for (const ch of s) state.push(ch === 'X' ? 'accent' : ch === 'x' ? 'on' : 'off')
  } else if (isRec(v)) {
    if (v.div !== undefined) { if (!(TRACK_DIVS as readonly unknown[]).includes(v.div)) throw new Error(`${at}.div: ${TRACK_DIVS.join(' ')}`); div = v.div as TrackDiv }
    if (v.length !== undefined) length = Math.round(num(v.length, `${at}.length`, 1, MUSIC_MAX_STEPS))
    for (let i = 0; i < length; i++) state.push('off')
    const idx = (list: unknown, name: string): number[] => { if (list === undefined) return []; if (!Array.isArray(list)) throw new Error(`${at}.${name}: 스텝 번호 목록(0부터)`); return list.map((x, i) => Math.round(num(x, `${at}.${name}[${i}]`, 0, length - 1))) }
    for (const i of idx(v.hits, 'hits')) state[i] = 'on'
    for (const i of idx(v.accents, 'accents')) state[i] = 'accent'
    if (v.pitch !== undefined) { if (!isRec(v.pitch)) throw new Error(`${at}.pitch: { "스텝 번호": 음정 | [음정…] }`); pitch = v.pitch }
    for (const k of ['prob', 'offset', 'vel', 'gate'] as const) if (v[k] !== undefined) { if (!isRec(v[k])) throw new Error(`${at}.${k}: { "스텝 번호": 수 }`); per[k] = v[k] as Rec }
  } else throw new Error(`${at}: "x...x..." 글 또는 { hits:[…] }`)
  const steps: Step[] = state.map((st, i) => {
    let s: Step = { ...newStep(newId('s')), state: st }
    const p = pitch[String(i)]
    if (p !== undefined) s = { ...s, pitches: pitchList(p, `${at}.pitch.${i}`) }
    const f = (k: 'prob' | 'offset' | 'vel' | 'gate', lo: number, hi: number) => { const x = per[k]?.[String(i)]; return x === undefined ? undefined : num(x, `${at}.${k}.${i}`, lo, hi) }
    const pr = f('prob', 0, 1), of = f('offset', -0.49, 0.49), ve = f('vel', 1, 127), ga = f('gate', 0.01, 1)
    return { ...s, ...(pr !== undefined ? { prob: pr } : {}), ...(of !== undefined ? { offset: of } : {}), ...(ve !== undefined ? { velocity: Math.round(ve) } : {}), ...(ga !== undefined ? { gate: ga } : {}) }
  })
  for (const [name, o] of [['pitch', pitch], ...Object.entries(per)] as [string, Rec][]) for (const k of Object.keys(o)) if (!(Number.isInteger(Number(k)) && Number(k) >= 0 && Number(k) < length)) throw new Error(`${at}.${name}: 없는 스텝 ${k}`)
  return { length, div, steps }
}
function midiOf(v: unknown, at: string, contentTicks: number, newId: NewId): MidiClip {
  if (!Array.isArray(v) || v.length > CLIP_MAX_NOTES) throw new Error(`${at}: 음표 목록(${CLIP_MAX_NOTES}개까지)`)
  const length = Math.max(CLIP_MIN_LEN, Math.min(CLIP_MAX_LEN, contentTicks))
  return { length, notes: v.map((n, i) => {
    const nat = `${at}[${i}]`
    if (!isRec(n)) throw new Error(`${nat}: { at, dur, pitch, vel? }`)
    const tick = ticks(n.at, `${nat}.at`)
    if (tick >= length) throw new Error(`${nat}.at: 내용 길이(${length / MUSIC_PPQ}박) 안이어야 해요`)
    return { id: newId('n'), tick, dur: Math.max(1, ticks(n.dur, `${nat}.dur`)), pitch: Math.round(num(n.pitch, `${nat}.pitch`, 0, 127)), vel: n.vel === undefined ? 100 : Math.round(num(n.vel, `${nat}.vel`, 1, 127)) }
  }).sort((a, b) => a.tick - b.tick) }
}

export interface MusicOpsResult { music: MusicSection; summary: string; alias: Record<string, string> }

/** ops를 차례로 적용(순수 — 던지면 아무것도 안 바뀜) */
export function applyMusicOps(now: MusicSection | undefined, ops: readonly unknown[], newId: NewId): MusicOpsResult {
  if (!Array.isArray(ops) || !ops.length || ops.length > MUSIC_OPS_MAX) throw new Error(`ops: 1~${MUSIC_OPS_MAX}개 배열이 필요해요`)
  let m = now ?? emptyMusic()
  const alias: Record<string, string> = {}, done: string[] = []
  const ref = (v: unknown, at: string): string => { if (typeof v !== 'string' || !v) throw new Error(`${at}: id가 필요해요`); if (v.startsWith('$')) { const id = alias[v]; if (!id) throw new Error(`${at}: 모르는 별명 ${v}(이 부름 안에서 as로 만든 것만)`); return id } return v }
  const track = (id: string, at: string): MusicTrack => { const t = m.tracks.find((x) => x.id === id); if (!t) throw new Error(`${at}: 없는 트랙 ${id} — 있는 트랙: ${m.tracks.map((x) => `${x.id}(${x.name})`).join(', ') || '없음'}`); return t }
  const setAs = (o: Rec, id: string, at: string) => { if (o.as === undefined) return; if (typeof o.as !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(o.as)) throw new Error(`${at}.as: 영문·숫자 1~32자`); alias[`$${o.as}`] = id }
  ops.forEach((raw, i) => {
    const at = `ops[${i}]`
    if (!isRec(raw)) throw new Error(`${at}: 객체가 아님`)
    const o = raw
    switch (o.op) {
      case 'bpm': { const bpm = num(o.bpm, `${at}.bpm`, 20, 400); m = { ...m, bpm }; done.push(`템포 ${bpm}`); break }
      case 'track': {
        if (!TRACK_PRESETS.some((p) => p.id === o.preset)) throw new Error(`${at}.preset: ${TRACK_PRESETS.map((p) => p.id).join(' | ')}`)
        if (o.name !== undefined && (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 40)) throw new Error(`${at}.name: 1~40자`)
        const r = addTrack(m, o.preset as TrackPreset, newId, typeof o.name === 'string' ? o.name : undefined)
        m = r.music; setAs(o, r.trackId, at); alias[`#${i}`] = r.trackId; done.push(`트랙 ${track(r.trackId, at).name}`); break
      }
      case 'pattern': {
        const t = track(ref(o.track, `${at}.track`), `${at}.track`), s = stepsOf(o.steps, `${at}.steps`, t, newId)
        const keep = t.steps.slice(s.length) // 64칸 보관 규칙: 길이 뒤 스텝은 남김
        m = { ...m, tracks: m.tracks.map((x) => (x.id === t.id ? { ...x, length: s.length, div: s.div, steps: [...s.steps, ...keep] } : x)) }
        done.push(`${t.name} 기본 패턴 ${s.length}칸`); break
      }
      case 'clip': {
        const t = track(ref(o.track, `${at}.track`), `${at}.track`)
        const start = ticks(o.start ?? 0, `${at}.start`), length = ticks(o.length, `${at}.length`, ARR_MIN_LEN / MUSIC_PPQ)
        if (o.steps !== undefined && o.notes !== undefined) throw new Error(`${at}: steps와 notes는 하나만`)
        if (o.name !== undefined && (typeof o.name !== 'string' || o.name.length > 80)) throw new Error(`${at}.name: 80자까지`)
        const content: Pick<ArrClip, 'steps' | 'midi'> = o.steps !== undefined ? { steps: stepsOf(o.steps, `${at}.steps`, t, newId) }
          : o.notes !== undefined ? { midi: midiOf(o.notes, `${at}.notes`, o.content === undefined ? length : ticks(o.content, `${at}.content`, CLIP_MIN_LEN / MUSIC_PPQ), newId) } : {}
        const r = addClip(m, t.id, start, length, newId, true) // 빈 연결 클립으로 놓고 아래에서 내용을 끼움
        m = { ...r.music, tracks: r.music.tracks.map((x) => (x.id !== t.id ? x : { ...x, arr: x.arr!.map((c) => (c.id !== r.clipId ? c : { ...c, ...content, loop: o.loop === undefined ? true : o.loop === true, ...(typeof o.name === 'string' && o.name ? { name: o.name } : {}) })) })) }
        setAs(o, r.clipId, at); alias[`#${i}`] = r.clipId
        done.push(`${t.name} 클립 ${barBeat(start)}–${barBeat(start + length)}${content.midi ? ` · 음표 ${content.midi.notes.length}` : content.steps ? ` · 스텝 ${content.steps.steps.filter((s) => s.state !== 'off').length}` : ' · 연결'}`); break
      }
      case 'move': {
        const t = track(ref(o.track, `${at}.track`), `${at}.track`), clip = ref(o.clip, `${at}.clip`)
        const c = t.arr?.find((x) => x.id === clip); if (!c) throw new Error(`${at}.clip: 없는 클립 ${clip}`)
        const start = o.start === undefined ? c.start : ticks(o.start, `${at}.start`)
        if (o.to !== undefined) { const to = track(ref(o.to, `${at}.to`), `${at}.to`); m = moveClipToTrack(m, t.id, clip, to.id, start, newId); done.push(`클립 ${t.name} → ${to.name} ${barBeat(start)}`) }
        else { m = moveClip(m, t.id, clip, start, newId); done.push(`클립 옮김 ${t.name} ${barBeat(start)}`) }
        break
      }
      case 'resize': { const t = track(ref(o.track, `${at}.track`), `${at}.track`); m = resizeClip(m, t.id, ref(o.clip, `${at}.clip`), ticks(o.length, `${at}.length`, ARR_MIN_LEN / MUSIC_PPQ), newId); done.push(`클립 길이 ${t.name}`); break }
      case 'remove': { const t = track(ref(o.track, `${at}.track`), `${at}.track`); m = removeClip(m, t.id, ref(o.clip, `${at}.clip`), newId); done.push(`클립 지움 ${t.name}`); break }
      case 'loop': {
        if (o.off === true) { m = setLoopRegion(m, null); done.push('되풀이 구간 끔'); break }
        const from = ticks(o.from, `${at}.from`), to = ticks(o.to, `${at}.to`)
        if (to - from < ARR_MIN_LEN) throw new Error(`${at}: to가 from보다 뒤여야 해요`)
        m = setLoopRegion(m, { from, to }); done.push(`되풀이 ${barBeat(from)}–${barBeat(to)}`); break
      }
      case 'rename': {
        const t = track(ref(o.track, `${at}.track`), `${at}.track`)
        if (typeof o.name !== 'string' || o.name.length > 80) throw new Error(`${at}.name: 80자까지 글`)
        m = renameClip(m, t.id, ref(o.clip, `${at}.clip`), o.name); done.push(`클립 이름 ${t.name} "${o.name.trim()}"`); break
      }
      case 'shift': case 'dup': {
        if (!Array.isArray(o.clips) || !o.clips.length || o.clips.length > 256) throw new Error(`${at}.clips: [{track,clip}] 1~256개`)
        const list = o.clips.map((x: unknown, j: number) => {
          if (!isRec(x)) throw new Error(`${at}.clips[${j}]: {track,clip}`)
          const t = track(ref(x.track, `${at}.clips[${j}].track`), `${at}.clips[${j}].track`), clip = ref(x.clip, `${at}.clips[${j}].clip`)
          if (!t.arr?.some((c) => c.id === clip)) throw new Error(`${at}.clips[${j}]: 없는 클립 ${clip}`)
          return { track: t.id, clip }
        })
        if (o.op === 'dup') { const r = duplicateClips(m, list, newId); m = r.music; done.push(`클립 ${list.length}개 복제`); break }
        const by = o.by === undefined ? 0 : Math.round(num(o.by, `${at}.by`, -ARR_MAX_TICK / MUSIC_PPQ, ARR_MAX_TICK / MUSIC_PPQ) * MUSIC_PPQ)
        const rows = o.tracks === undefined ? 0 : Math.round(num(o.tracks, `${at}.tracks`, -64, 64))
        const r = moveClipsAcross(m, list, by, rows, newId); m = r.music
        done.push(`클립 ${list.length}개 옮김(${r.delta / MUSIC_PPQ}박 · 트랙 ${r.shift}줄)${r.locksDropped ? ` · 락 ${r.locksDropped}개 뺌` : ''}`); break
      }
      default: throw new Error(`${at}.op: bpm | track | pattern | clip | move | resize | remove | loop | rename | shift | dup`)
    }
  })
  const shown: Record<string, string> = {}
  for (const [k, v] of Object.entries(alias)) if (k.startsWith('$')) shown[k] = v
  return { music: m, summary: done.slice(0, 6).join(' · ') + (done.length > 6 ? ` 외 ${done.length - 6}` : ''), alias: shown }
}

/** app_read_work에 붙는 시퀀서 요약(Claude가 진짜 id·지금 편곡을 읽게) — 박 단위 */
export function describeMusic(m: MusicSection | undefined, beatsPerBar = 4) {
  if (!m) return null
  const TPB = ticksPerBar(beatsPerBar) // FX-10: 작품 박자(부르는 쪽이 musicBeatsPerBar(작품)를 주면 그 마디 — 안 주면 예전 4/4)
  const b = (t: number) => Math.round((t / MUSIC_PPQ) * 1000) / 1000
  const end = arrangementEnd(m)
  return {
    bpm: m.bpm, beatsPerBar: TPB / MUSIC_PPQ, barSeconds: Math.round(((60 * TPB) / MUSIC_PPQ / m.bpm) * 1000) / 1000,
    end: end === null ? null : b(end), endBars: end === null ? null : Math.ceil(end / TPB),
    loop: m.loop ? { from: b(m.loop.from), to: b(m.loop.to) } : null,
    tracks: m.tracks.map((t) => ({
      id: t.id, name: t.name, sound: t.pd ? 'pd' : t.cardinal ? 'cardinal' : t.rack ? 'rack' : t.chain.map((x) => x.type).join('>') || 'none',
      pattern: t.seq === 'clip' ? `midi ${t.clip?.notes.length ?? 0} notes` : t.steps.slice(0, t.length).map((s) => (s.state === 'accent' ? 'X' : s.state === 'on' ? 'x' : '.')).join(''), div: t.div,
      clips: t.arr === undefined ? 'none — base pattern loops forever' : t.arr.map((c) => ({ id: c.id, start: b(c.start), length: b(c.length), end: b(clipEnd(c)), loop: c.loop, ...(c.name ? { name: c.name } : {}), content: c.midi ? `midi ${c.midi.notes.length} notes` : c.steps ? c.steps.steps.slice(0, c.steps.length).map((s) => (s.state === 'accent' ? 'X' : s.state === 'on' ? 'x' : '.')).join('') : 'linked(base pattern)' })),
    })),
  }
}
