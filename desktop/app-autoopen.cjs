'use strict';
/**
 * AUTO-OPEN-01 — 앱을 켜면 TouchDesigner·Max도 뒤에서 켜 두기 + Claude 부르기 전에 안 붙은 TD·Max를 깨우기.
 * 사용자 원문(2026-11-21 09:24): "내가 어떤 워크스테이션을 사용하라고 명령하지 않아도 내가 어떤 명령을 하면은 그거에 맞게 알아서
 * 블렌더, 터치 디자이너, 맥스, 퓨어 데이터 등등을 알아서 사용해서 만들게 해줘." · (09:26) "다음 업데이트에서는 우리 앱을 키면은
 * 터치 디자이너랑 맥스가 자동으로 열리게 하는 것도 되나? 안 되면은 말고. 근데 되면 그렇게 업데이트를 해봐."
 *
 * 하는 일(실행·연결 검사·시계·파일은 밖에서 넣음 — 시험은 가짜):
 *  - atStartup(): 설정이 켜져 있으면(기본 켬) 설치된 TD·Max만 app-runner로 켬. app-runner가 지키는 규칙 그대로 —
 *    이미 붙어 있으면 이어 씀, 이미 켜져 있으면 두 번째 창을 켜지 않음, 앱의 다리 파일만(사람 작품 파일은 열지 않음), 끄지 않음.
 *  - wake(t): Claude 부르기 직전 TD('td')·Max('max')의 MCP가 안 붙어 있으면 켜고 붙을 때까지 잠깐(기본 45초) 기다림.
 *    설치 안 됨·설정 꺼짐이면 바로 이유를 돌려줌(Claude에게 정직하게 알릴 글).
 *  - get()/set(on): 사람 설정(userData/app-autoopen.json — 작품 데이터 아님).
 */
const APP_OF = Object.freeze({ td: 'touchdesigner', max: 'max' });
const AUTO_APPS = Object.freeze(['touchdesigner', 'max']);
const WAKE_WAIT_MS = 45_000, WAKE_POLL_MS = 2000;

/**
 * @param {object} io
 *  - runner: createAppRunner 결과(start·run·exePath)
 *  - ensure(t) → Promise<{ok, detail?}> (그 앱 MCP가 지금 붙었나 — connections.mcpEnsure)
 *  - read() → string|null · write(text) (설정 파일)
 *  - sleep(ms) · now()
 */
function createAutoOpen(io) {
  const now = io.now || Date.now;
  const sleep = io.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  function get() {
    try { const v = JSON.parse(io.read() || 'null'); return { on: !(v && v.on === false) }; } catch { return { on: true }; }
  }
  function set(input) {
    if (!input || typeof input.on !== 'boolean') return { status: 'rejected', detail: 'on(참/거짓)이 필요해요' };
    io.write(JSON.stringify({ on: input.on }));
    return { status: 'saved', on: input.on };
  }
  async function atStartup() {
    if (!get().on) return { status: 'off', started: [] };
    const started = [];
    for (const app of AUTO_APPS) {
      if (!io.runner.exePath(app)) continue; // 설치 안 됨 — 조용히 넘김(실패로 표시하지 않음)
      io.runner.run();
      const r = await io.runner.start({ app }).catch((e) => ({ status: `failed: ${e.message}` }));
      started.push({ app, status: r.status });
    }
    return { status: 'done', started };
  }
  /** 't' = 'td' | 'max' → { ok, detail } */
  async function wake(t, waitMs = WAKE_WAIT_MS) {
    const app = APP_OF[t]; if (!app) return { ok: false, detail: '모르는 앱' };
    if (!io.runner.exePath(app)) return { ok: false, detail: '이 컴퓨터에 설치되어 있지 않아요' };
    if (!get().on) return { ok: false, detail: "'앱 켤 때 TD·Max도 켜기'가 꺼져 있어요" };
    io.runner.run();
    await io.runner.start({ app }).catch(() => null);
    const until = now() + waitMs;
    let last = { ok: false, detail: '켜는 중' }, opened = false;
    while (true) {
      last = await io.ensure(t).catch((e) => ({ ok: false, detail: e.message }));
      if (last.ok || now() >= until) break;
      // MAX-AGENT-01: Max 다리는 붙었는데 MCP 에이전트가 없음(다리만 있는 패치가 열려 있음) → 다리 + 에이전트 패치를 한 번 열어 줌
      if (t === 'max' && last.agent === false && !opened && io.runner.openAgentPatch) { opened = true; const o = io.runner.openAgentPatch(); if (!o.ok) { last = { ok: false, detail: o.detail }; break } }
      await sleep(WAKE_POLL_MS);
    }
    return last.ok ? { ok: true, woke: true } : { ok: false, detail: `켜 봤지만 ${Math.round(waitMs / 1000)}초 안에 붙지 않았어요(${String(last.detail || '').slice(0, 120)})` };
  }
  return { get, set, atStartup, wake };
}

/** 그 프로그램이 이미 켜져 있나(Windows tasklist — 실행 파일 이름으로만 · 다른 운영체제는 모름 = false) */
function processRunning(_app, exe, { platform = process.platform, spawnSync = require('node:child_process').spawnSync } = {}) {
  if (platform !== 'win32') return false;
  const name = require('node:path').win32.basename(exe);
  const r = spawnSync('tasklist', ['/FI', `IMAGENAME eq ${name}`, '/NH', '/FO', 'CSV'], { timeout: 5000, windowsHide: true, encoding: 'utf8' });
  return r.status === 0 && (r.stdout || '').toLowerCase().includes(`"${name.toLowerCase()}"`);
}

/** 데스크톱 본체 이음새: 설정 파일(userData/app-autoopen.json) + IPC(cw:app-auto-get·set) */
function wireAutoOpen({ ipcMain, assertTrustedFrame, runner, ensure, file, fs = require('node:fs'), path = require('node:path') }) {
  const o = createAutoOpen({
    runner, ensure,
    read: () => { try { return fs.readFileSync(file(), 'utf8'); } catch { return null; } },
    write: (t) => { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), t); },
  });
  ipcMain.handle('cw:app-auto-get', (event) => { assertTrustedFrame(event); return o.get(); });
  ipcMain.handle('cw:app-auto-set', (event, payload) => { assertTrustedFrame(event); return o.set(payload); });
  return o;
}

module.exports = { createAutoOpen, processRunning, wireAutoOpen, AUTO_APPS, WAKE_WAIT_MS, WAKE_POLL_MS };
