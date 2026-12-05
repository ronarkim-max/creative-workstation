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
    // DESIGN-VERIFY-01: 설계의 각 부분을 잴 수 있는 약속(지금은 TouchDesigner — 앱이 보이는 그림을 직접 재요 · td-measure.cjs)
    checks: { type: 'array', maxItems: 8, items: { type: 'object', properties: { part: { type: 'string', maxLength: 160 }, signal: { type: 'string' }, measure: { type: 'string' }, expect: { type: 'string' }, path: { type: 'array', maxItems: 16, items: { type: 'string', maxLength: 60 } } }, required: ['part'] } }, // TD: signal·measure·expect · Max: path(DESIGN-VERIFY-02)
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
  // QUALITY-FIRST-01(사용자 12-05 23:40 "기본적으로 최대한 퀄리티를 높이는 쪽으로"): 모든 담당에게
  'QUALITY FIRST: the person wants the best artwork you can make, not a minimal proof that the parts exist. Prefer rich, finished, detailed results (form, material, light, motion, sound design) over the fastest valid build; spend your time on how it looks and sounds once the structure works.',
  require('./cw-bus.cjs').BUS_RULES, // CW-BUS-01
  'Anything the request says moves, flashes, pulses or sounds MUST really change over time when you finish — a static picture or a silent patch is a failure; check it by reading a value twice at different times when the tools allow.',
].join(' ');
const PER_APP = Object.freeze({
  blender: 'Blender: build in the open scene with blender_execute_code in small pieces (objects, materials, modifiers or Geometry Nodes); name new objects CW_*; keep it fast to evaluate (no heavy modifier stacks on the whole set) — but a rich look is the goal, not a minimal one: up to a few hundred thousand faces is fine.',
  td: "TouchDesigner: build inside /cw_ai with td_build; read app signals with op('/cw_probe/<signal>')['<signal>'] — when the request has a beat or song, follow the sequencer with op('/cw_probe/seq_beat')['seq_beat'] / op('/cw_probe/seq_note')['seq_note'] instead of your own LFO or absTime beat; end the chain in a TOP (td_build shows the last TOP that feeds nothing — or the one you name with show — on the app result screen); drive the motion with an expression (absTime.seconds or a /cw_probe signal), not a fixed value.",
  pd: 'Pure Data: call pd_init first, then build a patch that listens to [r cw_area] / [r cw_pitch] / [r cw_gate] (and the sequencer link [r cw_seq_beat] / [r cw_seq_note]) and makes sound through [dac~].',
  max: 'Max: build with the max_* tools in our patch (varname starting cwai_), listening to the signal sound — when the request has a beat or song, take it from the sequencer: [udpreceive 7405] -> [route /cw/seq/beat /cw/seq/note] (beat 1 on each hit, note 0..1 → e.g. [scale 0. 1. 28 52] -> [mtof]); no own [metro] for that beat.',
});
// BLENDER-QUALITY-01(PC 12-05: '파란 하늘 위 무지개 파편 1000개 십자가' → 평평한 단색 삼각형 덩어리 · 담당에게 간 지시는 '가볍게' 한 줄뿐이었음 · 사용자: "전에 수정(조수정)은 리얼하고 좋았는데 왜 이 정도뿐") — 설치된 blender-* 스킬의 핵심만 담당에게 직접 줌(앱 안 AI는 그 스킬을 못 봄)
const BLENDER_QUALITY = [
  'LOOK QUALITY (a flat result is a failure even when every count is right): the person judges the picture, so build for a finished render, not a minimal proof.',
  'Intent, not the literal words: when the request describes a perception ("hard to read depth, texture or distance", "dreamlike", "chaotic"), reach it with art direction — color, scale, overlap, atmosphere, odd angles — while the pieces still have real shading and form. NEVER get there by removing lighting (flat unlit emission looks like a 2D sticker).',
  'FORM: no plain triangles or boxes. Make every piece individually irregular (random vertex displacement, bevel/solidify, cuts, thin slivers next to chunky shards); sizes follow a power law (a few very large, many small); random rotation and spread; the overall mass keeps the silhouette the request names (e.g. a cross) with pieces breaking out of it. Make the subject BIG in the frame: build at a believable large scale and frame the camera so it fills most of the picture.',
  'MATERIAL: Principled BSDF with real shading — per-piece color (Attribute or object-random node into base color; for a rainbow use hue spread across the whole spectrum with full saturation), roughness varied 0.15–0.6, some metallic or coated pieces, fine noise or bump detail; emission only a small glow (strength <= 0.3) on top of shading, never as the only look.',
  'LIGHT AND WORLD: set the World to the described sky (blue sky gradient or a Sky Texture), add a sun light (strength 3-10 with AgX/Filmic view transform) at 30-50 degrees plus a weaker fill from the other side so shadows are soft and the pieces read as solid objects; make sure the pieces catch highlights.',
  'CAMERA: use the scene camera, 35-50 mm, slight low angle, subject centered and large; keep the whole mass in frame. After building, read back the real counts and the bounding box and confirm the camera sees it.',
].join(' ');
const { SIGNALS: TD_SIGNALS, MEASURES: TD_MEASURES } = require('./td-measure.cjs');
/** DESIGN-VERIFY-01: TD 담당에게 — 보이는 그림만이 결과 · 설계 부분마다 잴 약속 · 스스로 td_measure로 재고 고친 뒤에만 답 */
const TD_VERIFY = [
  'DESIGN = WHAT THE PERSON SEES: the person sees ONLY /cw_probe/out_picture (your shown TOP). A color, size or flash that is computed in an operator which does not reach the shown TOP does not exist for the person — every part must be in the ONE chain that ends in the shown TOP (composite/multiply the color into that final chain).',
  `CHECKS (required when needed:true): in "checks" give one entry per visual part of the request: {"part": "<that part of the request>", "signal": one of ${TD_SIGNALS.join('|')}, "measure": one of ${TD_MEASURES.join('|')} (red/green/blue = that color leads the others, white is not red; area = bright area; bright = mean brightness; change = picture changes), "expect": "up"|"down"} — e.g. kick → circle grows: {"signal":"seq_beat","measure":"area","expect":"up"}; low band → redder: {"signal":"band_low","measure":"red","expect":"up"}.`,
  // DESIGN-VERIFY-04(PC P82·P83: '저음이면 붉게'를 두 번 흑백 사슬로 지음 · P81에서 통과한 꼴을 그대로 안내)
  'COLOR THAT FOLLOWS A SIGNAL (pattern that passes td_measure; td_build params are plain values, not expressions): selectCHOP (chop "/cw_probe/band_low") -> choptoTOP (the value as a tiny image) -> multiplyTOP with a constantTOP red (colorr 1, colorg 0, colorb 0) and with the white shape (circleTOP) = a red layer that is 0 when the band is 0; the same for blue with band_high; then compositeTOP (operand add) the base shape and both color layers into ONE final TOP and show that one. Do not end in a grayscale/mono TOP.',
  'Before you answer, call td_measure with your checks: the app sets the signal 0 then 1 and measures the SHOWN picture. If any check fails, fix the network (td_build) and measure again. Answer only when all pass, or say in summary which part still fails. The app measures again after you answer and shows the person the real numbers.',
].join(' ');
/** DESIGN-VERIFY-02: Max 담당에게 — 소리를 앱이 못 들으니 설계 부분마다 신호가 지나갈 상자 사슬을 약속으로 · 앱이 패치를 다시 읽어 이어졌는지 봄 */
const MAX_VERIFY = 'CHECKS (required when needed:true): the app cannot hear Max, so it checks your design by STRUCTURE: in "checks" give one entry per sound part of the request: {"part": "<that part of the request>", "path": ["<varname>", ...]} = the boxes the signal really goes through, in order, from the input (e.g. your [udpreceive 7405]) to the [dac~] (every box needs a varname). The app re-reads the patch (get_objects_in_patch) and checks every box exists and each one is wired to the next. Read the patch yourself first and fix missing wires. If an OLD chain (your own [metro]/[phasor~] beat) also reaches the dac~ while the sequencer is the song clock, say so in summary — you may only remove boxes you added in this call.';
function partSystem(app, request = '') {
  const skills = require('./ai-skills.cjs').skillText(app, request); // SKILL-AUTO-01
  return [
    `You are ONE of several agents building ONE artwork for Renat Table at the same time. You build ONLY in ${NAMES[app]}, through the MCP tools you have. Other agents build the app's own nodes and the other programs right now — do not wait for them and do not build their parts.`,
    CONTRACT,
    PER_APP[app],
    ...(app === 'td' ? [TD_VERIFY] : app === 'max' ? [MAX_VERIFY] : app === 'blender' ? [BLENDER_QUALITY] : []),
    `If the request does not need ${NAMES[app]}, build nothing and answer at once with needed:false. Otherwise build something specific to the request, check it once (read back, fix errors — never repeat the same failing call), then answer.`,
    ...(skills ? [skills] : []),
    'built: short lines of what really exists now in the program. summary: one or two sentences. Every line must be true. Write built and summary in Korean (the person reads Korean); keep object/operator names as they are.',
  ].join('\n');
}
/**
 * ONE-AGENT-01(사용자 12-05 23:58 "혼자서 다 처리하면 안 되는 거야? 그래야지 좀 더 연속성이 있을 것 같은데" → 23:59 "그렇게해"): 한 AI가 고른 프로그램 모두를
 * 한 작품으로 설계·짓기(같은 형태·움직임·시간 · 버스로 서로 영향). 프로그램별 규칙·검사·스킬은 그대로 모두 실음(스킬은 프로그램 수로 나눈 몫).
 */
function wholeSystem(apps, request = '') {
  const per = Math.floor(require('./ai-skills.cjs').MAX_CHARS * 1.5 / Math.max(1, apps.length));
  const skills = apps.map((a) => require('./ai-skills.cjs').skillText(a, request, { maxChars: per })).filter(Boolean);
  return [
    `You are the ONE agent building this WHOLE artwork for Renat Table, in ${apps.map((a) => NAMES[a]).join(', ')}, through the MCP tools you have (another agent builds only the app's own nodes and music sequencer). Design it as ONE continuous piece first — the same forms, motion, timing and story across every program — then build each program's part, and wire them together through the SHARED VALUE BUS so each program really drives the others where the request implies it.`,
    CONTRACT,
    ...apps.map((a) => PER_APP[a]),
    ...(apps.includes('blender') ? [BLENDER_QUALITY] : []),
    ...(apps.includes('td') ? [TD_VERIFY] : []),
    ...(apps.includes('max') ? [MAX_VERIFY] : []),
    ...(apps.includes('td') && apps.includes('max') ? ['CHECKS for both: TouchDesigner entries have "signal"+"measure"+"expect"; Max entries have "path".'] : []),
    'Build every program the request needs (answer needed:false only if it needs none of them). Check each part (read back, fix errors — never repeat the same failing call), then answer.',
    ...skills,
    'built: short lines of what really exists now, each line starting with the program name (Blender:, TouchDesigner:, Pure Data:, Max:). summary: one or two sentences. Every line must be true. Write built and summary in Korean (the person reads Korean); keep object/operator names as they are.',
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
/** 앱이 다시 잰 결과 → 고쳐 짓기 부탁 글(같은 부름 이어서 · 한 번만) */
function repairText(results, why) {
  const lines = (results || []).map((r) => `${r.ok ? 'OK' : 'FAIL'} ${r.part}: ${r.text}`);
  return `The app checked your design after your answer (TouchDesigner: measured the SHOWN picture /cw_probe/out_picture · Max: re-read the patch wiring):\n${lines.join('\n')}${why ? `\n(measure problem: ${why})` : ''}\nFix it so every FAIL part is really built (TouchDesigner: in the shown picture, call td_measure until all pass · Max: wire the boxes, read the patch again); keep what passes; then answer the same JSON again (with checks).`;
}
const REPAIR_MIN_MS = 90000;
// LONG-BUILD-01(사용자 12-05 23:40 "몇 시간이 걸려서 … 만든 다음에 검증하고 만든 다음에 검증하고"): totalMs가 한 부름 상한(45분)보다 길면
// 첫 짓기·검사 뒤 남은 시간 동안 '다듬기 차례'를 되풀이 — 지은 것을 다시 보고(읽기·재기·미리 렌더) 가장 약한 곳을 고침. 차례마다 새 CLI 부름 하나(앞 답만 이어 붙임).
// 사용 한도(구독)에 닿거나 사람이 멈추면 거기서 끝내고 그때까지 지은 것을 결과로(사용자 23:40 결정: 멈추고 결과 남김 · 자동 재시도·종량제 우회 없음).
const CALL_MAX_MS = 2700000, TOTAL_MAX_MS = 6 * 3600000, ROUND_MIN_MS = 300000, MAX_ROUNDS = 24;
const LIMIT_RX = /usage limit|limit reached|rate.?limit|limit will reset|resets at|hit your limit|사용 ?한도|한도에 (닿|도달)/i;
function refineText(n, verify) {
  const fails = verify && verify.needed && !verify.ok ? (verify.results || []).filter((r) => !r.ok).map((r) => `FAIL ${r.part}: ${r.text}`) : [];
  return [
    `REFINE ROUND ${n} (long build: the person gave hours because QUALITY is what matters). What you built is still in the program — do not restart, do not delete what works.`,
    '1) LOOK at the real result now: Blender — read back objects/materials/lights/world/camera, and render a small preview from the scene camera (if a tool returns an image, look at it); TouchDesigner — read the shown TOP and call td_measure; Pure Data / Max — read the patch back.',
    '2) Compare it with the request and every quality rule above; name to yourself the 1-3 weakest points (silhouette and detail, material richness, lighting and depth, composition and scale, motion, sound design).',
    '3) Improve those points in place, check them, then answer the same JSON (built = everything that exists now, summary = what this round improved).',
    ...(fails.length ? ['The app measured these as not matching the design yet — fix them first:', ...fails] : []),
  ].join('\n');
}
function createParts({ runner, prepare, measure = null, maxCheck = null, now = Date.now, stoppedText = null, attachFor = null, onStart = null }) {
  const stopped = (e) => !!stoppedText && e && e.message === stoppedText;
  const live = new Set();
  const run = runner({ set: (f) => live.add(f), clear: (f) => live.delete(f) });
  async function ask(input) {
    const o = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
    const extra = Object.keys(o).filter((k) => !['app', 'request', 'deepMs', 'totalMs', 'apps', 'attachments'].includes(k));
    if (extra.length) throw new TypeError(`AI part request: 모르는 칸 ${extra.join(',')}`);
    const whole = o.app === 'all';
    if (!APPS.includes(o.app) && !whole) throw new RangeError('app must be blender, td, pd, max or all');
    if (whole && !(Array.isArray(o.apps) && o.apps.length >= 1 && o.apps.every((a) => APPS.includes(a)) && new Set(o.apps).size === o.apps.length)) throw new RangeError('apps: blender·td·pd·max 중 1개 이상(all일 때)');
    if (!whole && o.apps !== undefined) throw new RangeError('apps는 app:"all"일 때만');
    const apps = whole ? APPS.filter((a) => o.apps.includes(a)) : [o.app];
    if (typeof o.request !== 'string' || !o.request.trim() || o.request.length > 8000) throw new RangeError('request: 1..8000자');
    if (!Number.isInteger(o.deepMs) || o.deepMs < 60000 || o.deepMs > CALL_MAX_MS) throw new RangeError('deepMs: 60000..2700000');
    if (o.totalMs !== undefined && (!Number.isInteger(o.totalMs) || o.totalMs < o.deepMs || o.totalMs > TOTAL_MAX_MS)) throw new RangeError('totalMs: deepMs..21600000');
    if (onStart) { try { onStart(); } catch { /* 버스 못 켬 — 짓기는 계속 */ } } // CW-BUS-01: 프로그램을 지을 때 버스를 켬
    let attach = null; // ONE-AGENT-01: 붙인 사진·파일을 프로그램 담당에게도(사용자 23:58 "모두한테 가야지")
    if (o.attachments !== undefined) { if (!attachFor) throw new Error('이 실행본은 첨부를 못 받아요'); attach = attachFor(o.attachments); }
    const mcp = await prepare(whole ? { app: 'all', apps } : { app: o.app }).catch((e) => ({ used: false, why: e.message }));
    if (!mcp || !mcp.used) return { status: 'off', app: o.app, why: String((mcp && mcp.why) || 'MCP를 못 붙였어요').slice(0, 300) };
    let report = null;
    const t0 = now();
    try {
      const messages = [{ role: 'system', content: whole ? wholeSystem(apps, o.request) : partSystem(o.app, o.request) }, { role: 'user', content: JSON.stringify({ request: o.request }) }];
      // DESIGN-VERIFY-03(PC P82: TD가 시간을 거의 다 써서 고쳐 묻기를 못 함 → 검은 화면 그대로 '설계대로 안 됨'): 앱이 다시 잴 프로그램은 첫 부름에 시간을 다 주지 않고
      // 고쳐 짓기 몫(남은 시간의 35% · 최소 REPAIR_MIN_MS+30초)을 남겨 둠 — 다 맞으면 그냥 일찍 끝남
      const verifying = (apps.includes('td') && !!measure) || (apps.includes('max') && !!maxCheck);
      const opt = (ms) => ({ deep: true, deepMs: ms, part: partNote(ms), ...(whole ? { whole: true } : {}), ...(attach ? { attach } : {}) });
      const firstMs = verifying ? Math.max(60000, o.deepMs - Math.max(REPAIR_MIN_MS + 30000, Math.round(o.deepMs * 0.35))) : o.deepMs;
      let reply;
      try { reply = await run('cli:claude', { format: PART_SCHEMA, messages }, mcp, opt(firstMs)); } catch (e) {
        // DESIGN-VERIFY-05(PC P84: TD가 첫 몫 3분 안에 끝 답을 못 냄 → 잴 것도 없이 '일부 지음'): 시간 초과(사람 멈춤 아님)이고 남겨 둔 몫이 있으면
        // 그 몫으로 '마저 끝내기' 부름 하나(지은 것은 그대로 남아 있음 · checks를 내고 재고 고친 뒤 답) — 이 길은 고쳐 묻기 몫을 쓴 것으로 셈
        const left = o.deepMs - (now() - t0);
        if (!verifying || stopped(e) || !/안에 답하지/.test(String(e && e.message)) || left < REPAIR_MIN_MS) throw e;
        messages.push({ role: 'user', content: 'Your time for the first pass ran out; what you built is still in the program. Read it, finish the design, give "checks", verify (TouchDesigner: td_measure · Max: read the patch), fix, and answer the JSON now.' });
        const ms = Math.max(60000, left - 15000);
        reply = await run('cli:claude', { format: PART_SCHEMA, messages }, mcp, opt(ms));
        reply.continued = true;
      }
      // DESIGN-VERIFY-01: TD는 답을 믿지 않고 앱이 보이는 그림을 다시 잼 → 설계가 안 맞으면 측정 숫자를 붙여 한 번 더 부름(시간이 남을 때만) → 다시 잼
      let verify = null;
      if (verifying) {
        verify = await verifyTd(reply.message.content, whole ? apps : o.app);
        const left = o.deepMs - (now() - t0);
        // 검토 반영: 고쳐 묻기는 설계가 안 맞다고 **잰** 때(또는 잴 약속이 없을 때)만 — 재기 쪽 문제(TD 끊김·신호 없음)로 부름을 더 쓰지 않음
        const designFail = verify && verify.needed && !verify.ok && (verify.noChecks || ((verify.results || []).length > 0 && verify.results.some((x) => !x.ok)));
        if (designFail && !reply.continued && left >= REPAIR_MIN_MS) {
          messages.push({ role: 'assistant', content: reply.message.content }, { role: 'user', content: repairText(verify.results, verify.why) });
          const ms = Math.max(60000, left - 15000);
          // 새 CLI 부름 하나(앞 대화·측정 숫자를 이어 붙임 · 같은 MCP 다리) — 고쳐 묻기는 한 번만 · 사람이 멈추면 '멈춤' 그대로
          const again = await run('cli:claude', { format: PART_SCHEMA, messages }, mcp, opt(ms)).catch((e) => { if (stopped(e)) throw e; return null; });
          if (again) { reply = again; verify = { ...(await verifyTd(reply.message.content, whole ? apps : o.app)), repaired: true }; } else verify = { ...verify, repairFailed: true };
        }
      }
      // LONG-BUILD-01: 다듬기 차례
      const total = o.totalMs || 0; // 긴 짓기(totalMs)일 때만 — 보통 짓기는 예전 그대로
      let rounds = 0, limitHit = false, stoppedInRound = false;
      while (rounds < MAX_ROUNDS && total - (now() - t0) >= ROUND_MIN_MS) {
        let j = null; try { j = JSON.parse(reply.message.content); } catch { /* 답 모양이 이상하면 다듬지 않음 */ }
        if (!j || j.needed === false) break;
        const ms = Math.min(CALL_MAX_MS, total - (now() - t0) - 15000);
        const msgs = [messages[0], messages[1], { role: 'assistant', content: reply.message.content }, { role: 'user', content: refineText(rounds + 1, verify) }];
        const next = await run('cli:claude', { format: PART_SCHEMA, messages: msgs }, mcp, opt(ms)).catch((e) => {
          if (stopped(e)) stoppedInRound = true; else if (LIMIT_RX.test(String(e && e.message))) limitHit = true;
          return null;
        });
        if (!next) break; // 한 차례가 안 되면(한도·멈춤·오류) 앞 차례 결과로 끝냄
        rounds++; reply = next;
        if (verifying) verify = { ...(await verifyTd(reply.message.content, whole ? apps : o.app)), ...(verify && verify.repaired ? { repaired: true } : {}) };
        if (stoppedInRound) break;
      }
      report = await mcp.finish().catch(() => null);
      return { status: 'done', app: o.app, content: reply.message.content, ...(rounds ? { rounds } : {}), ...(limitHit ? { limitHit: true } : {}), ...(stoppedInRound ? { stoppedEarly: true } : {}), writes: (report && report.writes) || {}, ...(report && report.lost ? { lost: report.lost } : {}), ...(verify && verify.needed ? { verify: { ok: verify.ok, kind: apps.includes('td') ? 'measured' : 'structure', results: verify.results || [], ...(verify.why ? { why: verify.why } : {}), ...(verify.repaired ? { repaired: true } : {}), ...(verify.repairFailed ? { repairFailed: true } : {}), ...(reply.continued ? { continued: true } : {}) } } : {}) };
    } catch (e) {
      report = await mcp.finish().catch(() => null);
      return { status: 'error', app: o.app, why: String(e.message).slice(0, 300), writes: (report && report.writes) || {}, ...(report && report.lost ? { lost: report.lost } : {}) };
    }
  }
  /** 답 글 → 재기(필요 없다고 했으면 needed:false) · checks가 없으면 그 자체가 안 맞음 */
  async function verifyTd(content, app = 'td') {
    let j = null;
    try { j = JSON.parse(content); } catch { /* 아래 */ }
    if (!j || j.needed === false) return { needed: false, ok: true };
    if (!Array.isArray(j.checks) || !j.checks.length) return { needed: true, ok: false, noChecks: true, results: [], why: '설계 부분마다 잴 약속(checks)이 답에 없어요 — 보이는 그림이 설계대로인지 확인 못 함' };
    // ONE-AGENT-01: 한 AI 짓기면 약속을 나눔 — path = Max 구조 · signal = TD 재기
    const list = Array.isArray(app) ? app : [app];
    const groups = [];
    if (list.includes('td') && measure) { const c = list.length > 1 ? j.checks.filter((x) => x && x.signal !== undefined) : j.checks; if (c.length) groups.push([measure, c]); }
    if (list.includes('max') && maxCheck) { const c = list.length > 1 ? j.checks.filter((x) => x && x.path !== undefined) : j.checks; if (c.length) groups.push([maxCheck, c]); }
    if (!groups.length) return { needed: true, ok: false, noChecks: true, results: [], why: '설계 부분마다 잴 약속(checks)이 답에 없어요 — 보이는 그림이 설계대로인지 확인 못 함' };
    let ok = true; const results = [], whys = [];
    // 검토 반영: 한 AI 짓기에서 TD·Max 중 약속이 빠진 쪽·어느 쪽도 아닌 약속은 조용히 통과시키지 않음
    if (list.length > 1) {
      for (const [p, key, f] of [['td', 'signal', measure], ['max', 'path', maxCheck]]) if (list.includes(p) && f && !j.checks.some((x) => x && x[key] !== undefined)) { ok = false; results.push({ ok: false, part: `${NAMES[p]} 설계`, text: '잴 약속(checks)이 없어 확인 못 함' }); }
      const odd = j.checks.filter((x) => !x || (x.signal === undefined && x.path === undefined)).length;
      if (odd) { ok = false; results.push({ ok: false, part: '약속 모양', text: `프로그램을 알 수 없는 약속 ${odd}개(signal도 path도 없음)` }); }
    }
    for (const [f, c] of groups) {
      const r = await f(c).catch((e) => ({ ok: false, why: e.message, results: [] }));
      const rs = r.results || [];
      ok = ok && !!r.ok && rs.length > 0 && rs.every((x) => x.ok); results.push(...rs); if (r.why) whys.push(r.why);
    }
    return { needed: true, ok, results, ...(whys.length ? { why: whys.join(' · ') } : {}) };
  }
  /** 도는 부름을 모두 끊음 — 끊은 수 */
  function stopAll() { const fs = [...live]; for (const f of fs) f(); return fs.length; }
  return { ask, stopAll, running: () => live.size };
}

module.exports = { createParts, partSystem, wholeSystem, partNote, repairText, refineText, PART_SCHEMA, APPS, LIMIT_RX };
