'use strict';
/**
 * SCRIPT-CONSOLE-01 (사용자 2026-11-09 18:21 제안 · 18:22 승인 · 18:24 넓힘) — 데스크톱 쪽 절반.
 *
 * 1단계 "다리 기록"(읽기 전용): 프로그램(Blender·TD·Max·Live)마다 최근 기록을 여기 한 곳에 모은다.
 *   - 다리가 한 말: 이미 있는 연결(그림/다리 TCP)로 {"v":1,"log":{"since":n}} → CWK1 data. 다리의 seq는 다리 쪽 번호라
 *     여기서 다시 번호를 매긴다(다리가 다시 켜져도 앱 쪽 기록은 이어짐).
 *   - 앱이 본 사실: 연결/끊김(세션 번호), 받지 않은 연결(이유), 기록 요청에 답이 없음/다시 답함, 응답 시간.
 *   - 외부 글은 믿지 않는 입력: 모양 검사·제어 문자 지움·길이 상한·줄 수 상한. 화면은 글(text)로만 그린다(HTML 아님).
 * 2단계 "스크립트 실행":
 *   - 사람이 친 것(by:'person')은 바로. AI가 쓴 것(by:'ai')은 "AI 콘솔 자유 사용" 스위치가 켜져 있을 때만 바로, 아니면
 *     그 글자 그대로를 보여 주는 허락 창(데스크톱 기본 창 — 화면 코드가 대신 누를 수 없음)에서 사람이 허락해야 한다.
 *     허락은 그 실행 한 번 · 그 글자 그대로(sha256). 스위치를 켜는 것도 같은 허락 창에서 사람만(AI가 켜는 길 없음). 끄기는 바로.
 *   - 다리로 보낼 때 HMAC-SHA256(link-token)으로 서명 — 다리는 서명이 맞는 요청만 실행(다른 프로세스가 이 길로 코드를 못 넣음).
 *   - 프로그램마다 한 줄로 차례(동시에 둘 안 감) · 멈추기 = 대기열 비움 + 도는 것은 멈추기 파일(다리가 0.2초마다 봄; Max는 못 멈춤).
 *   - 실행 기록: 누가(사람/AI·허락 방식)·무엇을(전체 글)·어디에·결과·출력 → 메모리 최근 100개 + 문서/Creative-Workstation/console-log.jsonl.
 *   - 되돌리기 없음: 앱은 스크립트가 무엇을 바꾸는지 다 알 수 없다(화면이 실행 전에 말함).
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { tokenPath } = require('./link-token.cjs');

const PROGRAMS = Object.freeze(['blender', 'td', 'max', 'live']);
const SCRIPT_PROGRAMS = Object.freeze(['blender', 'td', 'max']);
const NAMES = Object.freeze({ blender: 'Blender', td: 'TouchDesigner', max: 'Max', live: 'Ableton Live' });
const LIMITS = Object.freeze({
  ring: 500, bridgeLines: 300, text: 400, factKeys: 40, factText: 200, factList: 40,
  code: 100000, out: 32000, value: 4000, history: 100, logFileBytes: 2 * 1024 * 1024, preview: 3000,
});
const LOG_WAIT_MS = 3000;
const LEVELS = new Set(['info', 'warn', 'error']);
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const cleanText = (v, max) => String(v).replace(CONTROL, '').slice(0, max);

function exactKeys(obj, keys, name) {
  if (!isPlainObject(obj)) throw new TypeError(`${name} must be an object`);
  const got = Object.keys(obj).sort().join(), want = [...keys].sort().join();
  if (got !== want) throw new TypeError(`${name} must have exactly: ${keys.join(', ') || '(nothing)'}`);
}
const program = (v, list = PROGRAMS) => { if (typeof v !== 'string' || !list.includes(v)) throw new TypeError(`program must be one of ${list.join(', ')}`); return v; };

/** 다리의 facts(상태 사실): 평평한 값·짧은 목록·한 겹 안의 객체만, 그 밖은 버림. */
function cleanFacts(input, depth = 0) {
  if (!isPlainObject(input)) return {};
  const out = {};
  for (const k of Object.keys(input).slice(0, LIMITS.factKeys)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype' || !/^[\w.-]{1,64}$/.test(k)) continue;
    const v = input[k];
    if (v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[k] = v;
    else if (typeof v === 'string') out[k] = cleanText(v, LIMITS.factText);
    else if (Array.isArray(v)) out[k] = v.slice(0, LIMITS.factList).filter((x) => typeof x === 'string').map((x) => cleanText(x, LIMITS.factText));
    else if (isPlainObject(v) && depth === 0) out[k] = cleanFacts(v, 1);
  }
  return out;
}
/** 다리의 기록 답(data). 모양이 틀리면 null(그 답 전체를 버림 — 일부만 믿지 않음). */
function cleanBridgeLog(data) {
  if (!isPlainObject(data) || !Array.isArray(data.lines) || data.lines.length > LIMITS.bridgeLines
    || !Number.isInteger(data.next) || data.next < 0 || (data.dropped !== undefined && (!Number.isInteger(data.dropped) || data.dropped < 0))) return null;
  const lines = [];
  for (const l of data.lines) {
    if (!isPlainObject(l) || !Number.isInteger(l.seq) || typeof l.text !== 'string') return null;
    lines.push({ seq: l.seq, t: typeof l.t === 'number' && Number.isFinite(l.t) ? l.t : null, level: LEVELS.has(l.level) ? l.level : 'info', text: cleanText(l.text, LIMITS.text) });
  }
  return { lines, next: data.next, dropped: data.dropped ?? 0, facts: cleanFacts(data.facts) };
}
/** 다리가 돌려준 실행 결과(data). */
function cleanRunResult(data, id) {
  if (!isPlainObject(data) || data.id !== id || !['ok', 'error', 'timeout', 'stopped'].includes(data.result)) return null;
  const s = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max) : '');
  return {
    result: data.result, out: s(data.out, LIMITS.out), err: s(data.err, LIMITS.out),
    ...(typeof data.value === 'string' ? { value: s(data.value, LIMITS.value) } : {}),
    ms: Number.isInteger(data.ms) && data.ms >= 0 ? data.ms : null, cut: Number.isInteger(data.cut) && data.cut >= 0 ? data.cut : 0,
  };
}
const macOf = (token, id, by, limit, code) => crypto.createHmac('sha256', token).update(['cw-console-v1', id, by, String(limit), code].join('\n'), 'utf8').digest('hex');
const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');

/**
 * servers: { blender, td, max, live } — connections.cjs makePictureServer 결과(request·health·rejected).
 * token(): 지금 link-token(없으면 null — 콘솔 닫힘). dir: 멈추기 파일·실행 기록 파일 폴더.
 * confirm({kind:'ai-run'|'ai-free', ...}): 사람만 누를 수 있는 허락 창(main.cjs가 dialog로) → true/false. 없으면 허락 없음.
 * askAI({system, user}): 로컬 AI 한 번(글을 돌려줌) — consoleAskAI만 씀, 실행하지 않음.
 */
function createBridgeConsole({ servers, token = () => null, dir = path.dirname(tokenPath()), confirm = null, askAI = null, now = Date.now } = {}) {
  const rings = Object.fromEntries(PROGRAMS.map((p) => [p, { lines: [], seq: 0, cursor: 0, session: null, state: null, rejected: 0, answering: null, facts: {}, replyMs: null, polling: false }]));
  let aiFree = false, confirmFn = confirm, askFn = askAI;
  const history = [];
  const queues = Object.fromEntries(SCRIPT_PROGRAMS.map((p) => [p, { tail: Promise.resolve(), waiting: new Set(), running: null }]));

  const add = (p, level, text, src = 'app', t = now()) => {
    const r = rings[p];
    r.seq += 1;
    r.lines.push({ seq: r.seq, t, src, level, text: cleanText(text, LIMITS.text) });
    if (r.lines.length > LIMITS.ring) r.lines.splice(0, r.lines.length - LIMITS.ring);
  };
  const since = (p, s) => {
    const r = rings[p], first = r.lines.length ? r.lines[0].seq : r.seq + 1;
    return { lines: r.lines.filter((l) => l.seq > s), next: r.seq, dropped: s + 1 < first ? first - s - 1 : 0 };
  };
  /** 연결 상태가 바뀌었으면 한 줄(앱이 본 사실). */
  const watchLink = (p) => {
    const srv = servers?.[p], r = rings[p];
    if (!srv) return { state: 'absent' };
    const h = srv.health(), connected = h.state !== 'disconnected';
    if (r.state === null || connected !== (r.state !== 'disconnected') || (connected && h.session !== r.session)) {
      if (connected) add(p, 'info', `${NAMES[p]} 다리가 앱에 연결됨(연결 ${h.session}번째)`);
      else if (r.state !== null) add(p, 'warn', `${NAMES[p]} 다리 연결이 끊김 — 그 프로그램이 꺼졌거나 다리 스크립트가 멈춤(다시 켜면 스스로 이어짐)`);
      if (connected && h.session !== r.session) { r.cursor = 0; r.answering = null; }
      r.session = h.session;
    }
    r.state = h.state;
    const rej = typeof srv.rejected === 'function' ? srv.rejected() : null;
    if (rej && rej.count > r.rejected) { add(p, 'warn', `${NAMES[p]} 포트로 온 연결을 받지 않음(${rej.count - r.rejected}번, 마지막 이유: ${rej.last ?? '알 수 없음'})`); r.rejected = rej.count; }
    return h;
  };

  async function bridgeLog(input) {
    exactKeys(input, ['program', 'since'], 'bridge log request');
    const p = program(input.program);
    if (!Number.isInteger(input.since) || input.since < 0 || input.since > Number.MAX_SAFE_INTEGER) throw new RangeError('since must be a whole number >= 0');
    const r = rings[p], link = watchLink(p);
    let status = link.state === 'disconnected' || link.state === 'absent' ? 'not-connected' : 'ok';
    if (status === 'ok' && !r.polling) {
      r.polling = true;
      const t0 = now();
      try {
        const answer = await servers[p].request({ v: 1, log: { since: r.cursor } }, LOG_WAIT_MS);
        r.replyMs = now() - t0;
        const data = answer.status === 'applied' ? cleanBridgeLog(answer.data) : null;
        if (data) {
          if (r.answering === false) add(p, 'info', `${NAMES[p]} 다리가 다시 기록 요청에 답함(${r.replyMs} ms)`);
          r.answering = true;
          if (data.next < r.cursor) r.cursor = 0; // 다리가 다시 켜짐(번호가 처음부터): 다음 요청에서 처음부터
          if (data.dropped > 0) add(p, 'warn', `다리 쪽 기록이 넘쳐 ${data.dropped}줄은 앱에 오기 전에 사라짐`);
          for (const l of data.lines) if (l.seq > r.cursor) add(p, l.level, l.text, 'bridge', l.t === null ? now() : Math.round(l.t * 1000));
          r.cursor = Math.max(r.cursor, data.next);
          r.facts = data.facts;
        } else {
          if (r.answering !== false) add(p, 'warn', answer.status === 'unknown'
            ? `${NAMES[p]} 다리가 기록 요청에 ${LOG_WAIT_MS / 1000}초 안에 답하지 않음 — 다리 스크립트가 옛것이거나(기록 기능 전) 다리 타이머가 멈춤`
            : answer.status === 'applied' ? `${NAMES[p]} 다리의 기록 답 모양이 틀려 버림` : `${NAMES[p]} 다리가 기록 요청을 거절: ${cleanText(answer.detail ?? answer.status, 200)}`);
          r.answering = false;
          status = 'no-answer';
        }
      } catch (e) {
        add(p, 'error', `기록 요청을 보내지 못함: ${cleanText(e?.message ?? e, 200)}`);
        status = 'no-answer';
      } finally { r.polling = false; }
    }
    return { program: p, status, ...since(p, input.since), link: { state: link.state, session: link.session ?? null, frames: link.frames ?? null, lastFrameAgeMs: link.lastFrameAgeMs ?? null, connectedMs: link.connectedMs ?? null }, facts: r.facts, replyMs: r.replyMs, answering: r.answering };
  }

  // ---- 2단계 ----
  const record = (entry) => {
    history.push(entry); if (history.length > LIMITS.history) history.shift();
    try {
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, 'console-log.jsonl');
      try { if (fs.statSync(file).size > LIMITS.logFileBytes) fs.renameSync(file, `${file}.1`); } catch { /* no file yet */ }
      fs.appendFileSync(file, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    } catch { /* the in-memory record still has it */ }
  };
  const stopFile = () => path.join(dir, 'console-stop');
  const writeStops = () => {
    const ids = SCRIPT_PROGRAMS.map((p) => queues[p].running?.stopping ? queues[p].running.id : null).filter(Boolean);
    try { if (ids.length) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(stopFile(), `${ids.join('\n')}\n`, { mode: 0o600 }); } else fs.rmSync(stopFile(), { force: true }); } catch { /* best effort */ }
  };
  const preview = (code) => (code.length > LIMITS.preview ? `${code.slice(0, LIMITS.preview)}\n… (전체 ${code.length}자 — 앱 화면에서 전부 보임)` : code);

  async function consoleRun(input) {
    exactKeys(input, ['program', 'code', 'by', 'limit'], 'console run');
    const p = program(input.program, SCRIPT_PROGRAMS), { code, by, limit } = input;
    if (typeof code !== 'string' || code.length < 1 || code.length > LIMITS.code) throw new RangeError(`code must be 1..${LIMITS.code} characters`);
    if (by !== 'person' && by !== 'ai') throw new TypeError('by must be person or ai');
    if (!Number.isInteger(limit) || limit < 1 || limit > 600) throw new RangeError('limit must be 1..600 seconds');
    const id = `c${crypto.randomBytes(8).toString('hex')}`, at = now(), hash = sha(code);
    const base = { id, program: p, by, at, sha256: hash, code, limit };
    const done = (status, extra = {}) => {
      const entry = { ...base, how: base.how ?? (by === 'person' ? 'person' : 'refused'), status, ...extra, endedAt: now() };
      record(entry);
      add(p, status === 'ran' && extra.result === 'ok' ? 'info' : status === 'ran' ? 'error' : 'warn',
        `콘솔 ${id} (${by === 'person' ? '사람' : base.how === 'ai-free' ? 'AI · 자유 사용' : 'AI · 사람 허락'}) → ${status === 'ran' ? extra.result : status}${extra.detail ? `: ${extra.detail}` : ''} · ${code.split('\n')[0].slice(0, 80)}`);
      const { code: _c, ...rest } = entry; // the renderer already has the code
      return rest;
    };
    if (by === 'ai') {
      if (aiFree) base.how = 'ai-free';
      else {
        let ok = false;
        try { ok = confirmFn ? (await confirmFn({ kind: 'ai-run', program: NAMES[p], code: preview(code), length: code.length, sha256: hash })) === true : false; } catch { ok = false; }
        if (!ok) return done('refused', { detail: confirmFn ? '사람이 허락하지 않음' : '허락 창을 띄울 수 없어 AI 실행을 막음' });
        base.how = 'ai-approved';
      }
    }
    const t = token();
    if (typeof t !== 'string' || !/^[0-9a-f]{64}$/.test(t)) return done('refused', { detail: '이번 실행의 비밀 값(link-token)이 없어 콘솔이 닫혀 있음' });
    const q = queues[p], job = { id, stopping: false, cancelled: false };
    q.waiting.add(job);
    const run = async () => {
      q.waiting.delete(job);
      if (job.cancelled) return done('stopped', { detail: '멈추기로 대기열에서 뺌(보내지 않음)' });
      const srv = servers?.[p];
      if (!srv || srv.health().state === 'disconnected') return done('not-connected', { detail: `${NAMES[p]} 다리가 연결되어 있지 않음` });
      q.running = job;
      try {
        const answer = await srv.request({ v: 1, console: { id, code, by, limit, mac: macOf(t, id, by, limit, code) } }, (limit + 5) * 1000);
        if (answer.status === 'applied') {
          const res = cleanRunResult(answer.data, id);
          return res ? done('ran', res) : done('unknown', { detail: '다리의 실행 결과 모양이 틀림' });
        }
        return done(answer.status === 'rejected' ? 'rejected' : answer.status === 'not-connected' ? 'not-connected' : 'unknown', { detail: cleanText(answer.detail ?? '', 300) });
      } finally { q.running = null; if (job.stopping) writeStops(); }
    };
    const result = q.tail.then(run, run);
    q.tail = result.catch(() => {});
    return result;
  }

  async function consoleAiFree(input) {
    exactKeys(input, ['on'], 'AI console switch');
    if (typeof input.on !== 'boolean') throw new TypeError('on must be true or false');
    if (!input.on) { if (aiFree) record({ id: null, kind: 'ai-free', on: false, at: now(), how: 'person' }); aiFree = false; return { aiFree }; }
    if (aiFree) return { aiFree };
    let ok = false;
    try { ok = confirmFn ? (await confirmFn({ kind: 'ai-free' })) === true : false; } catch { ok = false; }
    if (ok) { aiFree = true; record({ id: null, kind: 'ai-free', on: true, at: now(), how: 'person' }); }
    return { aiFree, ...(ok ? {} : { status: 'refused', detail: confirmFn ? '사람이 허락하지 않음' : '허락 창을 띄울 수 없어 켜지 않음' }) };
  }

  /** 멈추기: 기다리는 실행은 보내지 않고 빼고, 도는 실행은 멈추기 파일로(다리가 0.2초 안에 봄 — Max·C 호출 안은 못 멈춤). */
  function consoleStop(input) {
    exactKeys(input, [], 'console stop');
    let dropped = 0, stopping = 0;
    for (const p of SCRIPT_PROGRAMS) {
      const q = queues[p];
      for (const job of q.waiting) { if (!job.cancelled) { job.cancelled = true; dropped += 1; } }
      if (q.running && !q.running.stopping) { q.running.stopping = true; stopping += 1; }
    }
    writeStops();
    return { status: 'stopped', dropped, stopping, aiFree };
  }

  function consoleState(input) {
    if (input !== undefined) exactKeys(input, [], 'console state');
    const open = typeof token() === 'string';
    return {
      status: open ? 'open' : 'off', aiFree, open,
      running: SCRIPT_PROGRAMS.filter((p) => queues[p].running).map((p) => ({ program: p, id: queues[p].running.id })),
      waiting: SCRIPT_PROGRAMS.reduce((n, p) => n + queues[p].waiting.size, 0),
      history: history.slice(-30).map(({ code, ...rest }) => ({ ...rest, ...(code !== undefined ? { preview: code.slice(0, 200) } : {}) })),
    };
  }

  const AI_SYSTEM = {
    blender: 'You write one Python script for Blender\'s own Python (bpy). Names available: bpy, C (bpy.context), D (bpy.data), Vector. It runs on Blender\'s main thread. Print what the person should see.',
    td: 'You write one Python script for TouchDesigner. Names available: op, ops, project, td, run, tdu, absTime. Use absolute operator paths. It runs on TouchDesigner\'s main thread. Print what the person should see.',
    max: 'You write the BODY of one JavaScript function for Max\'s classic [js] object (ES5). Names: patcher (this patch), post(...) for output, scope (an object kept between runs), box. Use return for a value. No endless loops: it cannot be stopped.',
  };
  /** AI가 스크립트를 쓴다 — 실행하지 않음(실행은 사람이 누르거나, 사람이 켠 자유 사용 중에 consoleRun by:'ai'). */
  async function consoleAskAI(input) {
    exactKeys(input, ['program', 'instruction'], 'console AI request');
    const p = program(input.program, SCRIPT_PROGRAMS);
    if (typeof input.instruction !== 'string' || input.instruction.trim().length < 1 || input.instruction.length > 4000) throw new RangeError('instruction must be 1..4000 characters');
    if (!askFn) return { status: 'off', detail: '이 실행본에서는 로컬 AI를 부를 수 없음' };
    const reply = await askFn({ system: `${AI_SYSTEM[p]} Reply with only the code in one fenced block. A human sees it before it runs (or has allowed you to run console scripts freely); changes cannot be undone by the app.`, user: input.instruction });
    const text = typeof reply?.content === 'string' ? reply.content : '';
    const fence = /```[\w-]*\n([\s\S]*?)```/.exec(text);
    const code = (fence ? fence[1] : text).trim().slice(0, LIMITS.code);
    if (!code) return { status: 'empty', detail: 'AI가 코드를 돌려주지 않음', model: String(reply?.model ?? '') };
    return { status: 'written', code, model: cleanText(reply?.model ?? '', 80) };
  }

  return {
    bridgeLog, consoleRun, consoleAiFree, consoleStop, consoleState, consoleAskAI,
    setConfirm(fn) { confirmFn = typeof fn === 'function' ? fn : null; },
    setAskAI(fn) { askFn = typeof fn === 'function' ? fn : null; },
    note: (p, level, text) => { if (PROGRAMS.includes(p) && LEVELS.has(level)) add(p, level, text); },
  };
}

module.exports = { createBridgeConsole, cleanBridgeLog, cleanFacts, cleanRunResult, macOf, PROGRAMS, SCRIPT_PROGRAMS, LIMITS };
