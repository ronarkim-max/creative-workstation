'use strict';
// SPEED-PAR-01(사용자 2026-11-21 14:50 "작품 만드는 시간이 너무 느리니까 … 빨리빨리 할 수 있는 방법 생각해봐 … 병렬 에이전트 적극적으로 사용해가지고"):
// 첫 짓기를 프로그램마다 따로 돌리는 Claude(구독 CLI) 여러 개로 **동시에** — 앱 안 노드는 본래 부름(connections askLocalAIPlan)이 짓고,
// Blender·TouchDesigner·Pure Data·Max는 각자 그 프로그램의 MCP 도구만 가진 부름 하나씩(이 파일). 한 부름 = 임시 폴더·MCP 다리·출입증 하나씩(ai-mcp prepare).
// 사람이 '멈추기'를 누르면 도는 것을 모두 끊는다(stopAll). 종량제 API 없음(cli-run의 subscriptionOnlyEnv 그대로). Task 도구 없음(ai-mcp-cli claudeArgs가 막음).
const APPS = Object.freeze(['blender', 'td', 'pd', 'max']);
const NAMES = Object.freeze({ blender: 'Blender', td: 'TouchDesigner', pd: 'Pure Data', max: 'Max' });
const PART_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    needed: { type: 'boolean' },
    summary: { type: 'string', maxLength: 600 },
    built: { type: 'array', maxItems: 12, items: { type: 'string', maxLength: 200 } },
  },
  required: ['needed', 'summary', 'built'],
});
/** 함께 짓는 규칙(같은 이름의 신호로 서로 이어짐) — ASSUMPTION SPEED-PAR-CONTRACT: 앱이 이미 주고받는 신호 이름만 씀 */
const CONTRACT = [
  'Shared signals (already wired by the app): the app sends sound (FM index 0..20), surface (3D form motion 0..4) and swarm (particle order 0..1) to TouchDesigner and Max;',
  'the app sends cw_pitch / cw_gate (track notes) and cw_area (Blender area) to Pure Data receivers [r cw_pitch] [r cw_gate] [r cw_area]; Pd sound goes out through [dac~] into the app mix;',
  'Blender objects you make in the open scene are measured by the app (area, motion) and drive the app sound.',
  // PAR-LINK-01(PC 11-21 18:10: 네 프로그램이 다 지었지만 TD 번쩍임이 안 움직였고 회전 속도와도 안 이어졌음) — 모두가 같은 속도·같은 시작을 쓰게
  'COMMON PULSE (so the parts move together without seeing each other): unless the request names a speed, everything that must share "the same speed" uses ONE cycle every 2 seconds (0.5 Hz, 120 BPM half notes), phase 0 at time 0.',
  'Blender: 24 fps, one cycle = 48 frames, looping (cyclic F-curve modifier). TouchDesigner: absTime.seconds * 0.5 (fraction = phase). Pure Data: [metro 2000] or [phasor~ 0.5]. Max: [phasor~ 0.5] or [metro 2000], or lock to the app clock /cw/world/beat (see the Max line) — but a song beat comes from the sequencer (SONG CLOCK). If the request gives a speed, every program uses that same number instead.',
  // SEQ-FOLLOW-01(PC 12-04: 시퀀서로 킥·베이스를 지었는데 Max가 매번 자기 [metro]로 박을 따로 만듦 — 위 COMMON PULSE 줄의 metro 예가 이기고, 시퀀서 따르기는 '음악이 있으면' 조건부라 Max 담당은 시퀀서가 있는 줄 몰랐음)
  'SONG CLOCK: when the request has a beat, rhythm, song, kick, bass or melody, another agent builds that music in the app sequencer, and the sequencer IS the clock — follow its beat and note (names below) for everything that hits, flashes or plays notes on the beat; do NOT make your own [metro], [phasor~], LFO or absTime clock for that beat. The common pulse above is only for slow shared motion or pieces without music.',
  `SEQUENCER LINK: ${require('./ai-apps.cjs').SEQ_LISTEN}`,
  'Anything the request says moves, flashes, pulses or sounds MUST really change over time when you finish — a static picture or a silent patch is a failure; check it by reading a value twice at different times when the tools allow.',
].join(' ');
const PER_APP = Object.freeze({
  blender: 'Blender: build in the open scene with blender_execute_code in small pieces (objects, materials, modifiers or Geometry Nodes); name new objects CW_*; keep it light enough to evaluate fast.',
  td: "TouchDesigner: build inside /cw_ai with td_build; read app signals with op('/cw_probe/<signal>')['<signal>'] — when the request has a beat or song, follow the sequencer with op('/cw_probe/seq_beat')['seq_beat'] / op('/cw_probe/seq_note')['seq_note'] instead of your own LFO or absTime beat; end the chain in a TOP (td_build shows the last TOP that feeds nothing — or the one you name with show — on the app result screen); drive the motion with an expression (absTime.seconds or a /cw_probe signal), not a fixed value.",
  pd: 'Pure Data: call pd_init first, then build a patch that listens to [r cw_area] / [r cw_pitch] / [r cw_gate] (and the sequencer link [r cw_seq_beat] / [r cw_seq_note]) and makes sound through [dac~].',
  max: 'Max: build with the max_* tools in our patch (varname starting cwai_), listening to the signal sound — when the request has a beat or song, take it from the sequencer: [udpreceive 7405] -> [route /cw/seq/beat /cw/seq/note] (beat 1 on each hit, note 0..1 → e.g. [scale 0. 1. 28 52] -> [mtof]); no own [metro] for that beat.',
});
function partSystem(app) {
  return [
    `You are ONE of several agents building ONE artwork for Renat Table at the same time. You build ONLY in ${NAMES[app]}, through the MCP tools you have. Other agents build the app's own nodes and the other programs right now — do not wait for them and do not build their parts.`,
    CONTRACT,
    PER_APP[app],
    `If the request does not need ${NAMES[app]}, build nothing and answer at once with needed:false. Otherwise build something specific to the request, check it once (read back, fix errors — never repeat the same failing call), then answer.`,
    'built: short lines of what really exists now in the program. summary: one or two sentences. Every line must be true. Write built and summary in Korean (the person reads Korean); keep object/operator names as they are.',
  ].join('\n');
}
function partNote(ms) {
  const m = Math.max(1, Math.round(ms / 60000));
  return `Time: you have ${m} minute${m > 1 ? 's' : ''}; answer the JSON within about ${Math.max(1, m - 1)} minute${m > 2 ? 's' : ''}. The app stops you at ${m} minutes; what you built stays.`;
}

/**
 * @param {{ runner: (stops: {set: Function, clear: Function}) => Function, prepare: (o: {app: string}) => Promise<any> }} o
 *   runner: cli-run.cjs createCliRun을 이 묶음의 멈춤 모음으로 만든 것 · prepare: 그 앱의 MCP 도구만 붙인 다리(ai-mcp-cli prepareParts)
 */
function createParts({ runner, prepare }) {
  const live = new Set();
  const run = runner({ set: (f) => live.add(f), clear: (f) => live.delete(f) });
  async function ask(input) {
    const o = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
    const extra = Object.keys(o).filter((k) => !['app', 'request', 'deepMs'].includes(k));
    if (extra.length) throw new TypeError(`AI part request: 모르는 칸 ${extra.join(',')}`);
    if (!APPS.includes(o.app)) throw new RangeError('app must be blender, td, pd or max');
    if (typeof o.request !== 'string' || !o.request.trim() || o.request.length > 8000) throw new RangeError('request: 1..8000자');
    if (!Number.isInteger(o.deepMs) || o.deepMs < 60000 || o.deepMs > 2700000) throw new RangeError('deepMs: 60000..2700000');
    const mcp = await prepare({ app: o.app }).catch((e) => ({ used: false, why: e.message }));
    if (!mcp || !mcp.used) return { status: 'off', app: o.app, why: String((mcp && mcp.why) || 'MCP를 못 붙였어요').slice(0, 300) };
    let report = null;
    try {
      const body = { format: PART_SCHEMA, messages: [{ role: 'system', content: partSystem(o.app) }, { role: 'user', content: JSON.stringify({ request: o.request }) }] };
      const reply = await run('cli:claude', body, mcp, { deep: true, deepMs: o.deepMs, part: partNote(o.deepMs) });
      report = await mcp.finish().catch(() => null);
      return { status: 'done', app: o.app, content: reply.message.content, writes: (report && report.writes) || {}, ...(report && report.lost ? { lost: report.lost } : {}) };
    } catch (e) {
      report = await mcp.finish().catch(() => null);
      return { status: 'error', app: o.app, why: String(e.message).slice(0, 300), writes: (report && report.writes) || {}, ...(report && report.lost ? { lost: report.lost } : {}) };
    }
  }
  /** 도는 부름을 모두 끊음 — 끊은 수 */
  function stopAll() { const fs = [...live]; for (const f of fs) f(); return fs.length; }
  return { ask, stopAll, running: () => live.size };
}

module.exports = { createParts, partSystem, partNote, PART_SCHEMA, APPS };
