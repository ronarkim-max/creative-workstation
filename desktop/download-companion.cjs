'use strict';
// MUSIC-EXPORT-ONE-DIALOG(2026-11-15, 실제 Windows에서 찾음 · 사용자 "코드로 해결"):
// 음악 WAV 내보내기는 <이름>.wav 와 <이름>.events.json 을 **동시에** 내려받는다 → Windows에서 저장 창이 두 번 떴다.
// 이제: WAV 저장 창이 떠 있는 동안(10초 안에) 같은 이름으로 오는 .events.json 하나는 묻지 않고 앱 임시 폴더에 받아 두었다가,
// 사람이 WAV 자리를 고르면 그 옆으로 옮긴다(WAV 이름을 바꿨으면 바꾼 이름.events.json).
//  - WAV 저장을 취소하면 임시 파일을 지운다 — 사람이 고르지 않은 곳에는 아무것도 쓰지 않는다.
//  - 그 옆에 같은 이름이 이미 있으면 저장 창으로 묻는다(조용히 덮어쓰지 않음). 거기서도 취소하면 지운다.
//  - 짝 맞추기는 한 번에 하나. 그 밖의 내려받기는 모두 지금처럼 저장 창으로 묻는다.
const path = require('node:path');

const WINDOW_MS = 10_000;

/**
 * @param {{ now(): number, tempDir: string, exists(p: string): boolean, move(from: string, to: string): void,
 *           remove(p: string): void, ask(defaultPath: string): Promise<string | null> }} io
 */
function createCompanion(io) {
  let wav = null;    // { base, at, state: 'asking'|'completed'|'cancelled', savePath }
  let log = null;    // { temp, done: boolean, ok: boolean }
  let seq = 0;

  const settle = async () => {
    if (!wav || !log || !log.done || wav.state === 'asking') return;
    const w = wav, l = log; wav = null; log = null;
    if (!l.ok) { io.remove(l.temp); return { kind: 'log-failed' }; }
    if (w.state !== 'completed' || !w.savePath) { io.remove(l.temp); return { kind: 'discarded' }; }
    let target = path.join(path.dirname(w.savePath), `${path.basename(w.savePath, path.extname(w.savePath))}.events.json`);
    if (io.exists(target)) {
      const chosen = await io.ask(target);
      if (!chosen) { io.remove(l.temp); return { kind: 'discarded' }; }
      target = chosen;
    }
    io.move(l.temp, target);
    return { kind: 'moved', target };
  };

  return {
    /** WAV 내려받기가 시작됨(저장 창을 띄우기 직전) */
    wavStarted(filename) {
      const base = /^(.*)\.wav$/i.exec(String(filename || ''));
      wav = base ? { base: base[1], at: io.now(), state: 'asking', savePath: null } : null;
      log = null;
    },
    /** 이 파일을 묻지 않고 받을 임시 경로, 없으면 null(= 저장 창으로 묻기) */
    tempFor(filename) {
      const m = /^(.*)\.events\.json$/i.exec(String(filename || ''));
      if (!m || !wav || log || m[1] !== wav.base || io.now() - wav.at > WINDOW_MS) return null;
      log = { temp: path.join(io.tempDir, `cw-events-${process.pid}-${++seq}.json`), done: false, ok: false };
      return log.temp;
    },
    /** WAV 내려받기가 끝남(completed면 사람이 고른 경로) */
    wavDone(state, savePath) {
      if (!wav) return Promise.resolve();
      wav.state = state === 'completed' ? 'completed' : 'cancelled'; wav.savePath = savePath || null;
      if (!log) { wav = null; return Promise.resolve(); }
      return settle();
    },
    /** 임시로 받던 로그가 끝남 */
    logDone(state) {
      if (!log) return Promise.resolve();
      log.done = true; log.ok = state === 'completed';
      return settle();
    },
  };
}

module.exports = { createCompanion, WINDOW_MS };
