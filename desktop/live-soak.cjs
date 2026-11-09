'use strict';
/**
 * PK-03 3A-PK03(LIVE-HANG) 실기기 시험용 — **시험할 때만** 켜지는 Live 쓰기 부하 장치(총괄 2026-11-09).
 * 왜: 포장된 실행본은 원격 디버깅을 거절하고(FUSE-01) 그물의 Live 쓰기는 LIVE_WRITE_SAFE=false로 꺼져 있다. 그래서 H1~H4·H6의
 * "같은 Live 다리로 N번/초 값을 계속 넣는" 조건을 앱 화면으로는 만들 수 없다. 제품의 그물·상한(2번/초)은 **바꾸지 않고**,
 * 환경 변수 CW_LIVE_SOAK(JSON)이 있을 때만 main이 이 장치를 돌린다(없으면 아무 일도 안 함 — 사용자 PC에 흔적 없음).
 *
 * 하는 일: 정해진 Live 값 하나(path·par)에 hz번/초 값을 보냄(그물과 같은 길: connections.abletonSet, 답을 기다리지 않는 쓰기 + trace id) ·
 * 5초마다 Live 다리에 stats를 **답을 기다리는 요청**으로 물어 그 답 시간(=Live가 살아 있는지)을 잼 · 끝나면 restore를 고른 경우에만 restore.
 * 기록: 한 줄 JSON(문서/Creative-Workstation/live-soak/ 새 파일 — 덮지 않음). 앱 그물 경로(LIVE_MIN_MS·1% 거르기)는 시험하지 않음 → 기록에 그 구분을 적음.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');

const LIVE_PATH = /^\/live\/t\d{1,3}\/d\d{1,3}$/;
const KEYS = ['path', 'par', 'hz', 'minutes', 'lo', 'hi', 'wave', 'restore', 'label'];

/** 믿지 않는 입력(환경 변수) — 모양이 틀리면 돌리지 않고 이유만 */
function parseSoak(text) {
  let c;
  try { c = JSON.parse(text); } catch { return { error: 'CW_LIVE_SOAK is not JSON' }; }
  if (!c || typeof c !== 'object' || Array.isArray(c)) return { error: 'CW_LIVE_SOAK must be an object' };
  for (const k of Object.keys(c)) if (!KEYS.includes(k)) return { error: `unknown key ${k}` };
  if (typeof c.path !== 'string' || !LIVE_PATH.test(c.path)) return { error: 'path must be /live/t<track>/d<device>' };
  if (typeof c.par !== 'string' || !/^p\d{1,3}$/.test(c.par)) return { error: 'par must be p<index> (Live device parameter)' };
  const hz = c.hz ?? 2, minutes = c.minutes ?? 10, lo = c.lo ?? 0, hi = c.hi ?? 1, wave = c.wave ?? 'random';
  if (!Number.isFinite(hz) || hz < 0.1 || hz > 20) return { error: 'hz must be 0.1..20' };
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 60) return { error: 'minutes must be (0, 60]' };
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo === hi) return { error: 'lo/hi must be different finite numbers' };
  if (!['random', 'sine', 'ramp'].includes(wave)) return { error: 'wave must be random | sine | ramp' };
  if (c.restore !== undefined && typeof c.restore !== 'boolean') return { error: 'restore must be true/false' };
  if (c.label !== undefined && (typeof c.label !== 'string' || c.label.length > 40 || !/^[\w.-]+$/.test(c.label))) return { error: 'label must be a short name' };
  return { config: { path: c.path, par: c.par, hz, minutes, lo, hi, wave, restore: c.restore === true, label: c.label ?? 'soak' } };
}

function valueAt(cfg, i, t, rand) {
  const u = cfg.wave === 'random' ? rand() : cfg.wave === 'sine' ? 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.1 * t) : (i % 50) / 49;
  return cfg.lo + (cfg.hi - cfg.lo) * u;
}

/**
 * deps: { set(input) → {status}, writes({action}) → Promise<{status,data?}>, now(), every(fn, ms) → cancel, after(fn, ms), line(obj), rand() }
 * 돌려줌: { stop(why) } — 앱이 꺼질 때 main이 부름(H6: 꺼진 뒤 늦은 값 없음 — 보내기 타이머를 먼저 멈춤)
 */
function runSoak(cfg, deps) {
  const t0 = deps.now(); let i = 0, sent = 0, notConnected = 0, errors = 0, done = false, firstSent = null;
  const probes = { asked: 0, answered: 0, timeouts: 0, maxMs: 0 };
  deps.line({ ev: 'start', cfg, note: 'test harness — app mesh path (LIVE_MIN_MS, 1% filter) is NOT exercised here', at: new Date(t0).toISOString() });
  const send = () => {
    if (done) return;
    const t = (deps.now() - t0) / 1000, value = valueAt(cfg, i, t, deps.rand);
    i++;
    try {
      const r = deps.set({ path: cfg.path, par: cfg.par, value, id: `m${(i % 1e9).toString(36)}` });
      if (r && r.status === 'sent') { sent++; if (firstSent === null) firstSent = deps.now(); } else notConnected++;
    } catch (e) { errors++; if (errors <= 3) deps.line({ ev: 'set-error', message: String(e && e.message || e) }); }
  };
  const probe = () => {
    if (done) return;
    const asked = deps.now(); probes.asked++;
    let settled = false;
    deps.after(() => { if (!settled) { settled = true; probes.timeouts++; deps.line({ ev: 'probe', ok: false, why: 'no reply in 4000 ms', sent, notConnected }); } }, 4000);
    Promise.resolve().then(() => deps.writes({ action: 'stats' })).then((r) => {
      if (settled) { deps.line({ ev: 'probe-late', ms: deps.now() - asked }); return; }
      settled = true; const ms = deps.now() - asked; probes.answered++; probes.maxMs = Math.max(probes.maxMs, ms);
      deps.line({ ev: 'probe', ok: r && r.status === 'applied', ms, status: r && r.status, sent, notConnected, stats: r && r.data });
    }, (e) => { if (!settled) { settled = true; deps.line({ ev: 'probe', ok: false, why: String(e && e.message || e), sent, notConnected }); } });
  };
  const cancelSend = deps.every(send, Math.round(1000 / cfg.hz));
  const cancelProbe = deps.every(probe, 5000);
  const finish = (why) => {
    if (done) return; done = true; cancelSend(); cancelProbe();
    const summary = { ev: 'end', why, sent, notConnected, errors, probes, secondsSending: firstSent === null ? 0 : Math.round((deps.now() - firstSent) / 1000) };
    if (cfg.restore && why === 'time') {
      Promise.resolve().then(() => deps.writes({ action: 'restore' })).then((r) => deps.line({ ...summary, restore: r }), (e) => deps.line({ ...summary, restore: { error: String(e && e.message || e) } }));
    } else deps.line(summary);
  };
  deps.after(() => finish('time'), Math.round(cfg.minutes * 60000));
  return { stop: finish, counts: () => ({ sent, notConnected, errors, probes: { ...probes } }) };
}

/** main에서: CW_LIVE_SOAK가 있을 때만. 기록 파일은 새로(덮지 않음) */
function startFromEnv(connections, env = process.env) {
  if (!env.CW_LIVE_SOAK) return null;
  const dir = env.CW_LIVE_SOAK_DIR || path.join(os.homedir(), 'Documents', 'Creative-Workstation', 'live-soak');
  const parsed = parseSoak(env.CW_LIVE_SOAK);
  let file;
  try { fs.mkdirSync(dir, { recursive: true }); file = path.join(dir, `${parsed.config ? parsed.config.label : 'invalid'}-${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}.jsonl`); } catch { return null; }
  const line = (o) => { try { fs.appendFileSync(file, JSON.stringify({ up: Math.round(process.uptime() * 1000), ...o }) + '\n', { flag: 'a' }); } catch { /* 기록 실패가 앱을 막으면 안 됨 */ } };
  if (parsed.error) { line({ ev: 'invalid', error: parsed.error }); return null; }
  const timers = new Set();
  return runSoak(parsed.config, {
    set: (x) => connections.abletonSet(x),
    writes: (x) => connections.abletonLiveWrites(x),
    now: () => Date.now(),
    every: (fn, ms) => { const h = setInterval(fn, ms); timers.add(h); return () => { clearInterval(h); timers.delete(h); }; },
    after: (fn, ms) => { const h = setTimeout(fn, ms); h.unref?.(); },
    line,
    rand: Math.random,
  });
}

module.exports = { parseSoak, runSoak, startFromEnv, valueAt };
