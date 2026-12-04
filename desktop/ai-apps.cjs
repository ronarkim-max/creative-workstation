'use strict';
// PICK-APPS-01(사용자 11-21 12:07 "맨 처음에 시작할 때 블렌더 터디 퓨어데이터 맥스 중에서 뭘 사용할지 체크할 수 있게 하고"):
// 사람이 이번 부름에 쓸 바깥 프로그램을 고른다. 안 고르면(undefined) 예전처럼 Claude가 요청을 보고 고름(AUTO-OPEN-01 09:24).
// 고르면 고른 것의 MCP 도구만 붙이고, 안 고른 앱은 깨우지도(켜지도) 않는다. 긴 부름 전에 고른 앱이 정말 붙는지 빨리 본다(check).
// SEQ-LINK-01(사용자 12-04 12:37 "우리 음악 프로그램도 선택하게 … ai가 우리 음악시퀀서도 쓰게"): music = 앱 안 음악 시퀀서(app_music) — 바깥 앱이 아니라 늘 붙음
const APPS = Object.freeze(['music', 'blender', 'td', 'pd', 'max']);
const NAMES = Object.freeze({ music: "Renat Table's own music sequencer (app_music)", blender: 'Blender', td: 'TouchDesigner', pd: 'Pure Data', max: 'Max' });
const OFF_WHY = '이번에는 사람이 빼기로 골랐어요';

/** 화면이 보낸 고르기 검사 — undefined(알아서) 또는 겹치지 않는 APPS 부분 목록(빈 목록 = 바깥 앱 없이 앱 안 작품만) */
function normalizeApps(apps) {
  if (apps === undefined) return undefined;
  if (!Array.isArray(apps) || apps.length > APPS.length) throw new TypeError('apps must be an array of music, blender, td, pd, max');
  const seen = new Set();
  for (const a of apps) { if (!APPS.includes(a) || seen.has(a)) throw new TypeError('apps must be an array of music, blender, td, pd, max'); seen.add(a); }
  return APPS.filter((a) => seen.has(a));
}
const chosen = (apps, k) => apps === undefined || apps.includes(k);

/**
 * 긴 부름 전의 빠른 확인 — 고른 앱마다 { ok, why }. Blender: 앱 안 Blender에 장면이 열려 있나 · Pd: 앱 안 Pd가 있나 ·
 * TD·Max: 붙어 있나(안 붙어 있으면 그 앱만 깨우고 잠깐 기다림 — AUTO-OPEN-01). 고르지 않은 앱은 묻지도 깨우지도 않음.
 */
async function checkApps({ car = null, pd = null, ensure = null, wake = null } = {}, apps) {
  const list = normalizeApps(apps) ?? APPS, out = {};
  for (const k of list) {
    if (k === 'music') { out.music = { ok: true, why: '' }; continue; } // 앱 안 — 늘 붙음
    if (k === 'blender') {
      const st = car ? car.status() : null;
      out.blender = !st || st.kind === 'none' || st.state === 'missing' ? { ok: false, why: '앱 안 Blender가 없어요' } : !st.opened ? { ok: false, why: '앱 안 Blender에 열린 3D 장면이 없어요' } : { ok: true, why: '' };
    } else if (k === 'pd') out.pd = pd ? { ok: true, why: '' } : { ok: false, why: '앱 안 Pd가 없어요' };
    else {
      if (!ensure) { out[k] = { ok: false, why: 'MCP 허브가 없어요' }; continue; }
      let e = await ensure(k).catch((x) => ({ ok: false, detail: x.message }));
      if (!e.ok && wake) { const w = await wake(k).catch((x) => ({ ok: false, detail: x.message })); e = w.ok ? await ensure(k).catch((x) => ({ ok: false, detail: x.message })) : { ok: false, detail: w.detail || e.detail }; }
      out[k] = e.ok ? { ok: true, why: '' } : { ok: false, why: String(e.detail || '이어져 있지 않아요').slice(0, 200) };
    }
  }
  return out;
}

/** noteFor에 덧붙일 줄 — 사람이 고른 것을 Claude에게 정직하게 */
function appsNote(apps) {
  if (apps === undefined) return null;
  // SEQ-LINK-01: 시퀀서(music)는 앱 안이라 바깥 프로그램 목록에 넣지 않음 — 고르면 seqNote가 말하고, 빼면 app_music 도구가 아예 없음(ai-mcp prepare)
  const ext = apps.filter((a) => a !== 'music'), on = ext.map((a) => NAMES[a]), off = APPS.filter((a) => a !== 'music' && !apps.includes(a)).map((a) => NAMES[a]);
  return `The person chose which programs to use this time: ${on.length ? on.join(', ') : 'none outside Renat Table (build only in the app itself)'}.${off.length ? ` The person chose NOT to use: ${off.join(', ')} — do not build there, do not add build steps for them, and do not mention them in the summary.` : ''}`;
}

/**
 * SEQ-LINK-01: 시퀀서와 다른 프로그램이 서로 듣는 정해진 이름(앱이 짓기 끝에 시퀀서 출력 beat·note를 고른 프로그램으로 이음 — app/src/model/seq-link.ts).
 * 따로 짓는 부름(TD·Max·Pd)도 같은 이름을 들으면 이어진다. 거꾸로 길은 이미 있는 것만: TD(·Max)의 OSC /cw/td/<이름> → 7414 → Pd 트랙 [r cw_td_<이름>] · Blender 면적 → 시퀀서 FM.
 */
const SEQ_LISTEN = "Sequencer -> other programs (the app wires these two fixed names when the build ends; the sequencer is the song clock — do not build a separate [metro]/LFO beat in another program): beat = 1 on each hit of the rhythm track, 0 between; note = the melody track's pitch scaled 0..1. TouchDesigner reads op('/cw_probe/seq_beat')['seq_beat'] and op('/cw_probe/seq_note')['seq_note']; Max receives OSC on UDP 7405 with [udpreceive 7405] -> [route /cw/seq/beat /cw/seq/note]; Pure Data uses [r cw_seq_beat] [r cw_seq_note]. Other programs -> sequencer: TouchDesigner or Max can send an OSC float /cw/td/<name> to 127.0.0.1 port 7414 and a Pure Data track in the sequencer hears it as [r cw_td_<name>]; the area the app measures on Blender objects drives the sequencer's FM sound. Sound -> everything (BAND-LINK-01: loudness and frequency bands of what the app plays, each 0..1, so a part can react when one band gets loud): level, low (20-250 Hz), mid (250 Hz-2 kHz), high (2-10 kHz) — TouchDesigner op('/cw_probe/band_low')['band_low'] etc.; Max [route /cw/band/level /cw/band/low /cw/band/mid /cw/band/high] on [udpreceive 7405]; Pure Data [r cw_band_low] etc.; the app's Blender links can use them as sources.";
function seqNote(picked) {
  return `- Renat Table's own MUSIC SEQUENCER (app_music): ${picked ? 'it is on for this build — you MUST build the music (rhythm and melody) with app_music, and even for a mostly visual request at least a simple beat that the other programs follow' : 'when the request has rhythm, beat or melody, build it with app_music'}; name the rhythm track like "kick" or "drum" and the melody track like "bass" or "lead". ${SEQ_LISTEN} Make the parts really answer each other: at least one thing in each other program must follow beat or note, and at least one value must come back into the sequencer when those programs are used.`;
}
/** 시퀀서를 쓰는 부름인가(알아서 또는 고름) · 사람이 빼기로 골랐으면 app_music 도구를 뺀 목록 */
const seqOn = (apps) => apps === undefined || apps.includes('music');
const seqTools = (tools, apps) => (seqOn(apps) ? tools : tools.filter((t) => t.name !== 'app_music'));
module.exports = { APPS, NAMES, OFF_WHY, normalizeApps, chosen, checkApps, appsNote, seqNote, seqOn, seqTools, SEQ_LISTEN };
