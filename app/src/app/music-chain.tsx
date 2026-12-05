/**
 * 트랙 체인·믹서·센드 리턴(MUSIC-V1 · 기본 명세 3절 "모듈 체인"). 음표 효과 → 음원 → 소리 효과 → 믹서(조절 신호는 끝에 — 신호가 아니라 값 보내기).
 * 모듈 넣기·위아래·빼기·바이패스·초기화, 값(막대 + 숫자 — 같은 값·같은 명령), 샘플 고르기/가져오기/다시 연결, 조절 대상, 팔로워 원본 트랙.
 */
import { PdFxNote } from './pd-fx-note.tsx'
import { AskAIButton } from './ai-collab-host.tsx'
import { musicModuleContext } from '../loop/ai-collab.ts'
import { useState, useSyncExternalStore } from 'react'
import { BUILTIN_LABEL, BUILTIN_SAMPLES, addFileAsset, pruneAssets, insertModule, moveModule, removeModule, resetModule, setBypass, setModuleFields, setMaster, setModuleParam, updateTrack, takeBuiltin, type BuiltinSample } from '../model/music-edit.ts'
import { MODULES, fromUnit, moduleDef, toUnit, type ModuleParamDef } from '../model/music-modules.ts'
import { masterSettings, type MusicModule, type MusicTrack } from '../model/music.ts'
import { readWav, sha256Hex } from '../loop/music-wav.ts'
import { keepSample, sampleStore, sampleWhy, sessionSamples } from './music-sample-store.ts'
import { MusicHealthLine } from './music-health.tsx'
import { AudioProbeButton } from './audio-probe-button.tsx'
import { newMusicId, type MusicApi } from './music-shared.ts'
import { KnobField } from './knob.tsx'
import { ROLE_SHORT, moduleShort, paramShort } from './music-terms.ts'

const ROLE_LABEL: Record<string, string> = { note: '음표', inst: '음원', fx: '효과', mod: '조절' }

/** 값 한 칸: 노브 + 숫자(같은 값·같은 명령). 고르는 값은 작은 선택 상자 — 격자에 놓임(UI-REDESIGN-01) */
function ParamRow({ p, value, onChange, label }: { p: ModuleParamDef; value: number; onChange: (v: number) => void; label: string }) {
  if (p.choices) return <label className="knob-field knob-choice" title={p.label}><span className="knob-name">{paramShort(p.label)}</span><select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>{p.choices.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>
  return <KnobField name={paramShort(p.label)} label={label} hint={p.label} value={value} toU={(v) => toUnit(p, v)} fromU={(u) => fromUnit(p, u)} min={p.min} max={p.max} suffix={p.unit} def={p.def} bipolar={p.min !== undefined && p.min < 0 && (p.max ?? 0) > 0} onChange={onChange} />
}

function ModuleCard({ api, owner, m, chain, tracks }: { api: MusicApi; owner: MusicTrack | 'ret'; m: MusicModule; chain: MusicModule[]; tracks: MusicTrack[] }) {
  const def = moduleDef(m.type)!
  const tid = owner === 'ret' ? 'ret' : owner.id, tname = owner === 'ret' ? '리턴' : owner.name
  const [tgt, setTgt] = useState('')
  const { music, apply } = api
  const asset = m.sample ? music.assets.find((a) => a.id === m.sample) : undefined
  useSyncExternalStore(sampleStore.subscribe, sampleStore.version) // FX-05: 사본에서 다시 연결되면 '없음' 표시를 바로 지움
  const missing = asset?.kind === 'file' && !sessionSamples.has(asset.file!.sha256)
  const importWav = async (file: File | undefined, reconnect: boolean) => {
    if (!file) return
    try {
      const bytes = new Uint8Array(await file.arrayBuffer()), pcm = readWav(bytes), sha = await sha256Hex(bytes)
      if (reconnect && asset?.file && asset.file.sha256 !== sha) api.notify(`다른 파일이에요(지문이 다름) — 이 파일로 바꿔 연결했어요: ${file.name}`)
      // FX-05: 원본은 읽기만 하고 앱 관리 사본(지문 이름)으로 — 다음에 열면 저절로 다시 연결. 사본을 못 만들어도 이 세션에서는 소리 남(까닭을 알림)
      const kept = await keepSample(file, bytes, sha, pcm)
      if (kept.where === 'none') api.notify(`샘플 사본을 못 만들었어요(이 세션에서만 소리 남 — 다시 열면 다시 연결해야 해요): ${kept.why ?? ''}`)
      else if (kept.unremembered) api.notify(`샘플 사본은 남겼어요 — ${kept.unremembered}(사본이 없어지면 원래 자리에서 저절로 못 들여요, 다시 연결)`)
      const seconds = (pcm.ch[0]?.length ?? 0) / pcm.rate
      apply((mm) => { const r = addFileAsset(mm, { name: file.name, bytes: bytes.byteLength, sha256: sha, ...(kept.path ? { path: kept.path } : {}), seconds }, newMusicId); return pruneAssets(setModuleFields(r.music, tid, m.id, { sample: r.assetId })) }, `샘플 가져오기 · ${file.name}`)
    } catch (e) { api.notify(`WAV를 못 읽었어요: ${e instanceof Error ? e.message : String(e)} — 작품은 그대로예요`) }
  }
  const targetables = chain.flatMap((x) => { const d = moduleDef(x.type); return d && x.id !== m.id && d.role !== 'note' ? d.params.filter((p) => !p.choices).map((p) => ({ x, p, d })) : [] })
  return <div className="music-module" data-role={def.role} data-bypass={m.bypass || undefined} aria-label={`${tname} 모듈 ${def.label}`} role="group">
    <div className="music-module-head">
      <span className="music-role" title={ROLE_LABEL[def.role]}>{ROLE_SHORT[def.role]}</span><strong title={`${def.label}\n${def.does}\n참고: ${def.ref}`}>{moduleShort(def.label)}</strong>
      <label className="music-bypass" title="바이패스"><input type="checkbox" aria-label={`${def.label} 바이패스`} checked={m.bypass} onChange={(e) => apply((mm) => setBypass(mm, tid, m.id, e.target.checked), `바이패스 · ${def.label}`)} />Bypass</label>
      {def.params.length > 0 && <AskAIButton where={`음악 ${tname} ${def.label}`} make={(doc) => musicModuleContext(doc, tid, m.id)} />}
      <button className="music-mini" aria-label={`${def.label} 위로`} onClick={() => apply((mm) => moveModule(mm, tid, m.id, -1), `모듈 순서 · ${def.label}`)}>↑</button>
      <button className="music-mini" aria-label={`${def.label} 아래로`} onClick={() => apply((mm) => moveModule(mm, tid, m.id, 1), `모듈 순서 · ${def.label}`)}>↓</button>
      <button className="music-mini" aria-label={`${def.label} 초기화`} title="값 초기화" onClick={() => apply((mm) => resetModule(mm, tid, m.id), `값 초기화 · ${def.label}`)}>Init</button>
      <button className="music-mini" aria-label={`${def.label} 빼기`} onClick={() => apply((mm) => removeModule(mm, tid, m.id), `모듈 빼기 · ${def.label}`)}>×</button>
    </div>
    <details className="music-does"><summary aria-label={`${def.label} 설명`}>ⓘ</summary><p>{def.does}</p></details>
    {def.sample && <div className="music-sample">
      <label>샘플<select aria-label={`${def.label} 샘플`} value={asset?.kind === 'builtin' ? `b:${asset.builtin}` : asset ? `a:${asset.id}` : ''} onChange={(e) => { const v = e.target.value; if (v.startsWith('b:')) apply((mm) => { const r = takeBuiltin(mm, v.slice(2) as BuiltinSample, newMusicId); return pruneAssets(setModuleFields(r.music, tid, m.id, { sample: r.assetId })) }, '생성음 고르기'); else if (v.startsWith('a:')) apply((mm) => setModuleFields(mm, tid, m.id, { sample: v.slice(2) }), '샘플 고르기') }}>
        {!asset && <option value="">없음</option>}
        {BUILTIN_SAMPLES.map((b) => <option key={b} value={`b:${b}`}>{BUILTIN_LABEL[b]}</option>)}
        {music.assets.filter((a) => a.kind === 'file').map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}{sessionSamples.has(a.file!.sha256) ? '' : ' (없음)'}</option>)}
      </select></label>
      <label className="music-file">WAV 가져오기<input type="file" accept=".wav,audio/wav,audio/x-wav" aria-label={`${def.label} WAV 가져오기`} onChange={(e) => { void importWav(e.target.files?.[0], false); e.target.value = '' }} /></label>
      {missing && <span className="music-warn" role="note">파일이 이 세션에 없어요: {asset!.file!.name}{sampleWhy.has(asset!.file!.sha256) ? ` (${sampleWhy.get(asset!.file!.sha256)})` : ''} <label className="music-file">다시 연결<input type="file" accept=".wav,audio/wav" aria-label={`${asset!.file!.name} 다시 연결`} onChange={(e) => { void importWav(e.target.files?.[0], true); e.target.value = '' }} /></label></span>}
    </div>}
    {def.source && <label>읽을 트랙<select aria-label={`${def.label} 원본 트랙`} value={m.source ?? ''} onChange={(e) => apply((mm) => setModuleFields(mm, tid, m.id, { source: e.target.value || undefined }), '팔로워 원본')}><option value="">없음</option>{tracks.filter((t) => owner === 'ret' || t.id !== owner.id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
    <div className="music-params knob-grid">{def.params.map((p) => <ParamRow key={p.id} p={p} label={`${tname} ${def.label} ${p.label}`} value={m.params[p.id] ?? p.def} onChange={(v) => apply((mm) => setModuleParam(mm, tid, m.id, p.id, v), `${def.label} ${p.label}`)} />)}</div>
    {def.targets && <div className="music-targets"><span>보낼 곳</span>
      {(m.targets ?? []).map((x, k) => { const d = moduleDef(chain.find((c) => c.id === x.module)?.type ?? ''), p = d?.params.find((q) => q.id === x.param)
        return <div key={k} className="music-target">{d ? `${d.label} · ${p?.label ?? x.param}` : '대상 없음'}
          <input type="number" aria-label={`보낼 양 ${p?.label ?? x.param}`} min={-1} max={1} step={0.05} key={x.amount} defaultValue={x.amount} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} onBlur={(e) => { const a = Number(e.target.value); if (a >= -1 && a <= 1) apply((mm) => setModuleFields(mm, tid, m.id, { targets: (m.targets ?? []).map((y, j) => (j === k ? { ...y, amount: a } : y)) }), '조절 양') }} />
          <button className="music-mini" aria-label={`보낼 곳 빼기 ${p?.label ?? x.param}`} onClick={() => apply((mm) => setModuleFields(mm, tid, m.id, { targets: (m.targets ?? []).filter((_, j) => j !== k) }), '보낼 곳 빼기')}>×</button></div> })}
      <select aria-label={`${def.label} 보낼 값`} value={tgt} onChange={(e) => setTgt(e.target.value)}><option value="">값 고르기…</option>{targetables.map(({ x, p, d }) => <option key={`${x.id}.${p.id}`} value={`${x.id}|${p.id}`}>{d.label} · {p.label}</option>)}</select>
      <button disabled={!tgt || (m.targets?.length ?? 0) >= 8} onClick={() => { const [mid, pid] = tgt.split('|'); apply((mm) => setModuleFields(mm, tid, m.id, { targets: [...(m.targets ?? []), { module: mid!, param: pid!, amount: 0.5 }] }), '보낼 곳 더하기') }}>잇기(양 0.5)</button>
    </div>}
  </div>
}

export function ChainPanel({ api, track: t }: { api: MusicApi; track: MusicTrack }) {
  const { music, apply } = api
  const [add, setAdd] = useState('fm')
  const [addRet, setAddRet] = useState('delay')
  return <section className="music-chain" aria-label={`${t.name} 체인`}>
    <h3>{t.name}<span className="music-h-sub"> · 체인</span></h3>
    <PdFxNote api={api} track={t} />
    <div className="music-add"><select aria-label="넣을 모듈" value={add} onChange={(e) => setAdd(e.target.value)}>{(['note', 'inst', 'fx', 'mod'] as const).map((r) => <optgroup key={r} label={ROLE_LABEL[r]}>{MODULES.filter((d) => d.role === r).map((d) => <option key={d.type} value={d.type}>{d.label} ({d.tier})</option>)}</optgroup>)}</select>
      <button onClick={() => apply((m) => insertModule(m, t.id, add, newMusicId).music, `모듈 넣기 · ${moduleDef(add)?.label}`)}>모듈 넣기</button></div>
    {t.chain.map((m) => <ModuleCard key={m.id} api={api} owner={t} m={m} chain={t.chain} tracks={music.tracks} />)}
    <div className="music-mixer" role="group" aria-label={`${t.name} 믹서`}><strong>Mixer</strong>
      <div className="knob-grid">
        <KnobField name="Gain" label={`${t.name} 음량`} hint="음량 dB" value={t.mix.gain} toU={(v) => (v + 60) / 72} fromU={(u) => Math.round((u * 72 - 60) * 2) / 2} min={-60} max={12} step={0.5} suffix="dB" def={0} onChange={(v) => apply((m) => updateTrack(m, t.id, { mix: { ...t.mix, gain: v } }), `음량 · ${t.name}`)} />
        <KnobField name="Pan" label={`${t.name} 팬`} value={t.mix.pan} toU={(v) => (v + 1) / 2} fromU={(u) => Math.round((u * 2 - 1) * 20) / 20} min={-1} max={1} step={0.05} def={0} bipolar live onChange={(v) => apply((m) => updateTrack(m, t.id, { mix: { ...t.mix, pan: v } }), `팬 · ${t.name}`)} />
        <KnobField name="Send" label={`${t.name} 센드`} value={t.mix.send} toU={(v) => v} fromU={(u) => Math.round(u * 20) / 20} min={0} max={1} step={0.05} def={0} live onChange={(v) => apply((m) => updateTrack(m, t.id, { mix: { ...t.mix, send: v } }), `센드 · ${t.name}`)} />
      </div>
      <div className="music-note-defaults" role="group" aria-label={`${t.name} 기본 음`}>
        <label title="기본 음정(MIDI)">Pitch<input type="number" aria-label={`${t.name} 기본 음정`} min={0} max={127} key={t.pitch} defaultValue={t.pitch} onBlur={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 0 && v <= 127) apply((m) => updateTrack(m, t.id, { pitch: v }), `기본 음정 · ${t.name}`) }} /></label>
        <label title="기본 세기">Vel<input type="number" aria-label={`${t.name} 기본 세기`} min={1} max={127} key={`v${t.velocity}`} defaultValue={t.velocity} onBlur={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 127) apply((m) => updateTrack(m, t.id, { velocity: v }), `기본 세기 · ${t.name}`) }} /></label>
        <label title="기본 게이트 %">Gate %<input type="number" aria-label={`${t.name} 기본 게이트`} min={1} max={100} key={`g${t.gate}`} defaultValue={Math.round(t.gate * 100)} onBlur={(e) => { const v = Number(e.target.value) / 100; if (v >= 0.01 && v <= 1) apply((m) => updateTrack(m, t.id, { gate: v }), `기본 게이트 · ${t.name}`) }} /></label>
        <label title="트랙 미세 타이밍 %">Offset %<input type="number" aria-label={`${t.name} 트랙 오프셋`} min={-49} max={49} key={`o${t.offset}`} defaultValue={Math.round(t.offset * 100)} onBlur={(e) => { const v = Number(e.target.value) / 100; if (v >= -0.49 && v <= 0.49) apply((m) => updateTrack(m, t.id, { offset: v }), `트랙 오프셋 · ${t.name}`) }} /></label>
        <label title="발음 방식">Mode<select aria-label={`${t.name} 발음 방식`} value={t.mode} onChange={(e) => apply((m) => updateTrack(m, t.id, { mode: e.target.value as 'pulse' | 'gate' }), `방식 · ${t.name}`)}><option value="pulse" title="셀마다 따로">Pulse</option><option value="gate" title="같은 음 이어감">Gate</option></select></label>
      </div>
    </div>
    <section className="music-return" aria-label="센드 리턴과 마스터"><h3>Return · Master</h3>
      <div className="music-add"><select aria-label="리턴에 넣을 효과" value={addRet} onChange={(e) => setAddRet(e.target.value)}>{MODULES.filter((d) => d.role === 'fx').map((d) => <option key={d.type} value={d.type}>{d.label}</option>)}</select>
        <button onClick={() => apply((m) => { const r = insertModule(m, 'ret', addRet, newMusicId); return setModuleParam(r.music, 'ret', r.moduleId, 'mix', 1) }, `리턴에 넣기 · ${addRet}`)} title="Mix 100%로 넣어요">리턴에 넣기</button></div>
      {music.ret.chain.map((m) => <ModuleCard key={m.id} api={api} owner="ret" m={m} chain={music.ret.chain} tracks={music.tracks} />)}
      <div className="knob-grid">
        <KnobField name="Return" label="리턴 레벨" value={music.ret.level} toU={(v) => v / 2} fromU={(u) => Math.round(u * 40) / 20} min={0} max={2} step={0.05} def={1} live onChange={(v) => apply((m) => ({ ...m, ret: { ...m.ret, level: v } }), '리턴 레벨')} />
        <KnobField name="Master" label="마스터 음량" hint="마스터 dB" value={music.master.gain} toU={(v) => (v + 60) / 72} fromU={(u) => Math.round((u * 72 - 60) * 2) / 2} min={-60} max={12} step={0.5} suffix="dB" def={0} onChange={(v) => apply((m) => setMaster(m, { gain: v }), '마스터 음량')} />
      </div>
      <MasterStages api={api} />
    </section>
  </section>
}

/** 마스터 끝 단계(MUSIC-PRO 5): 클립 질감(파형을 바꿈 — 리미터 아님) → 룩어헤드 트루피크 리미터. 칸이 없는 옛 작품은 예전 소리(클립 0.8 켬 · 리미터 끔)로 보임 */
function MasterStages({ api }: { api: MusicApi }) {
  const { music, apply } = api, s = masterSettings(music.master)
  return <div className="music-master" role="group" aria-label="마스터 끝 단계">
    <label title="클립 질감(파형을 바꿈 — 리미터 아님)"><input type="checkbox" aria-label="클립 질감" checked={s.clipOn} onChange={(e) => apply((m) => setMaster(m, { clip: { on: e.target.checked } }), '클립 질감')} />Clip</label>
    <label title="클립 문턱">Threshold<input type="number" aria-label="클립 문턱" min={0.5} max={0.99} step={0.01} key={`c${s.clipAt}`} defaultValue={s.clipAt} onBlur={(e) => { const v = Number(e.target.value); if (v >= 0.5 && v <= 0.99) apply((m) => setMaster(m, { clip: { at: v } }), '클립 문턱') }} /></label>
    <label><input type="checkbox" aria-label="리미터" checked={s.limOn} onChange={(e) => apply((m) => setMaster(m, { limiter: { on: e.target.checked } }), '리미터')} />Limiter</label>
    <label title="리미터 천장(트루피크 dBTP · 1.5 ms 미리 봄)">Ceiling<input type="number" aria-label="리미터 천장" min={-12} max={0} step={0.1} key={`l${s.ceiling}`} defaultValue={s.ceiling} onBlur={(e) => { const v = Number(e.target.value); if (v >= -12 && v <= 0) apply((m) => setMaster(m, { limiter: { ceiling: v } }), '리미터 천장') }} /></label>
    <label title="리미터 놓기(초)">Release<input type="number" aria-label="리미터 놓기" min={0.01} max={1} step={0.01} key={`r${s.release}`} defaultValue={s.release} onBlur={(e) => { const v = Number(e.target.value); if (v >= 0.01 && v <= 1) apply((m) => setMaster(m, { limiter: { release: v } }), '리미터 놓기') }} /></label>
    <MusicHealthLine />
    <AudioProbeButton />
  </div>
}
