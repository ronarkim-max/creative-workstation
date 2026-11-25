'use strict';
/**
 * SOAK-01 장시간 구동 시험(가이드 P0-04) — 데스크톱 쪽. **시험할 때만**: 앱을 켤 때 환경 변수 CW_SOAK(JSON)가 있을 때만 켜짐(없으면 아무 일도 안 함 · 파일도 안 만듦).
 *   CW_SOAK='{"minutes":60,"intervalS":10,"play":true,"delayS":60,"label":"sound-test"}'
 * 하는 일: ① 'cw:soak-config' — 화면(app/src/app/soak-run.ts)에 설정을 넘김(모양 검사 뒤) ② 'cw:soak-write' — 화면이 보낸 시작·표본·끝 줄을
 *   문서\Creative-Workstation\logs\soak-<label>-<시각>.jsonl에 덧붙이고(표본 줄에 앱 프로세스 전체 작업 메모리를 더함), 끝이면 같은 이름 .json에 결과를 씀(새 파일 — 덮지 않음).
 * ③ CW_SOAK일 때만 렌더러에 --expose-gc·정밀 힙 값을 켬(GC 뒤 힙으로 누수 기울기를 보려고 — 평소 앱에는 안 켬).
 * 글 내용·그림은 남기지 않음(수·시각만). 기록 실패가 앱을 막지 않음.
 */
const fs = require('node:fs'), path = require('node:path');

const KEYS = ['minutes', 'intervalS', 'play', 'delayS', 'label', 'limits'];
const LIMIT_KEYS = ['heapMbPerMin', 'appMbPerMin', 'domPerMin', 'minSlopeMinutes', 'warmupS', 'audioDrops', 'audioRateMin', 'longMaxMs', 'longShare', 'frameP95Ms'];

/** 믿지 않는 입력(환경 변수) — 모양이 틀리면 { error } */
function parseSoakEnv(text) {
  if (!text) return null;
  let c;
  try { c = JSON.parse(text); } catch { return { error: 'CW_SOAK is not JSON' }; }
  if (!c || typeof c !== 'object' || Array.isArray(c)) return { error: 'CW_SOAK must be an object' };
  for (const k of Object.keys(c)) if (!KEYS.includes(k)) return { error: `unknown key ${k}` };
  const minutes = c.minutes ?? 30, intervalS = c.intervalS ?? 10, delayS = c.delayS ?? 60;
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 240) return { error: 'minutes must be (0, 240]' };
  if (!Number.isFinite(intervalS) || intervalS < 1 || intervalS > 60) return { error: 'intervalS must be 1..60' };
  if (!Number.isFinite(delayS) || delayS < 0 || delayS > 600) return { error: 'delayS must be 0..600' };
  if (c.play !== undefined && typeof c.play !== 'boolean') return { error: 'play must be true/false' };
  if (c.label !== undefined && (typeof c.label !== 'string' || c.label.length > 40 || !/^[\w.-]+$/.test(c.label))) return { error: 'label must be a short name' };
  const limits = {};
  if (c.limits !== undefined) {
    if (!c.limits || typeof c.limits !== 'object' || Array.isArray(c.limits)) return { error: 'limits must be an object' };
    for (const [k, v] of Object.entries(c.limits)) { if (!LIMIT_KEYS.includes(k) || !Number.isFinite(v)) return { error: `bad limit ${k}` }; limits[k] = v; }
  }
  return { config: { minutes, intervalS, delayS, play: c.play === true, label: c.label ?? 'soak', limits } };
}

/**
 * deps: { env, dir() → 기록 폴더, appMem() → 바이트|null, now() }
 * 돌려줌: { config|null, error|null, file|null, handleConfig(), handleWrite(payload) }
 */
function createSoakLog(deps) {
  const parsed = parseSoakEnv(deps.env.CW_SOAK);
  const config = parsed && parsed.config ? parsed.config : null;
  let file = null, lines = 0;
  const base = () => {
    if (file) return file;
    const d = deps.dir(); fs.mkdirSync(d, { recursive: true });
    const stamp = new Date(deps.now()).toISOString().replace(/[:.]/g, '-');
    file = path.join(d, `soak-${config ? config.label : 'invalid'}-${stamp}-${process.pid}`);
    return file;
  };
  const line = (o) => { try { fs.appendFileSync(base() + '.jsonl', JSON.stringify(o) + '\n', { flag: 'a' }); lines++; } catch { /* 기록 실패가 앱을 막으면 안 됨 */ } };
  if (parsed && parsed.error) line({ kind: 'invalid', error: parsed.error });
  return {
    config, error: parsed && parsed.error ? parsed.error : null, file: () => file, lines: () => lines,
    handleConfig: () => config,
    handleWrite: (payload) => {
      if (!config) return { logged: false };
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !['start', 'sample', 'end'].includes(payload.kind)) throw new TypeError('soak write must be { kind: start|sample|end }');
      const text = JSON.stringify(payload);
      if (text.length > (payload.kind === 'end' ? 400000 : 8000)) throw new TypeError('soak write too big');
      const o = { at: new Date(deps.now()).toISOString(), ...payload };
      if (payload.kind === 'sample' && payload.sample && typeof payload.sample === 'object') { let m = null; try { m = deps.appMem(); } catch { m = null; } o.sample = { ...payload.sample, appMem: m }; }
      line(o);
      const reply = { logged: true, file: path.basename(base()) };
      if (o.sample) reply.appMem = o.sample.appMem; // 화면 판정에도 앱 프로세스 전체 메모리 기울기를 넣게
      if (payload.kind === 'end') { try { fs.writeFileSync(base() + '.json', JSON.stringify(payload.result, null, 1), { flag: 'wx' }); } catch { /* 이미 있으면 안 덮음 */ } }
      return reply;
    },
  };
}

/** main에서: 처리기 둘(믿는 화면만) */
function wire(ipcMain, assertTrustedFrame, log) {
  ipcMain.handle('cw:soak-config', (event) => { assertTrustedFrame(event); return log.handleConfig(); });
  ipcMain.handle('cw:soak-write', (event, payload) => { assertTrustedFrame(event); return log.handleWrite(payload); });
}

/** main에서 한 줄: 기록 폴더 = 문서\Creative-Workstation\logs · 앱 프로세스 전체 작업 메모리 · CW_SOAK일 때만 렌더러 gc()·정밀 힙 값 */
function fromApp(app, env = (typeof process !== 'undefined' && process.env) || {}) {
  const log = createSoakLog({ env, dir: () => path.join(app.getPath('documents'), 'Creative-Workstation', 'logs'), appMem: () => app.getAppMetrics().reduce((s, m) => s + m.memory.workingSetSize, 0) * 1024, now: () => Date.now() });
  if (log.config) { app.commandLine.appendSwitch('js-flags', '--expose-gc'); app.commandLine.appendSwitch('enable-precise-memory-info'); }
  return log;
}

/** main 한 줄(앱 준비 전 — 스위치가 렌더러에 들어가게) */
function wireApp(ipcMain, assertTrustedFrame, app) { const log = fromApp(app); wire(ipcMain, assertTrustedFrame, log); return log; }

module.exports = { parseSoakEnv, createSoakLog, wire, fromApp, wireApp };
