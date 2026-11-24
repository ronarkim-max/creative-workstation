'use strict';
/**
 * MAX-REOPEN-01: Max 다리 패치의 새 이름 사본 만들기(app-runner.cjs openAgentPatch(fresh)가 씀).
 * 같은 폴더에 둔다 — 패치 안 [node.script cw_max_net.js]·[js cw_max_patch.js]는 패치 옆 파일을 찾기 때문.
 * 이름: <원래 이름>.reopen-<시각>.maxpat. 앞서 우리가 만든 사본(같은 앞이름 · .reopen-)만 지운다(사람 파일·원래 패치는 건드리지 않음 · 지우지 못하면 그냥 둠).
 */
const fs = require('node:fs');
const path = require('node:path');

const KEEP = 2;

function freshMaxCopy(file, { now = Date.now, fsx = fs } = {}) {
  const dir = path.dirname(file), ext = path.extname(file), stem = path.basename(file, ext);
  const prefix = `${stem}.reopen-`;
  let old = [];
  try { old = fsx.readdirSync(dir).filter((n) => n.startsWith(prefix) && n.endsWith(ext)).sort(); } catch { old = []; }
  // 가장 최근 KEEP-1개는 남김(지금 Max가 열고 있을 수 있음) — 나머지 우리 사본만 지움
  for (const n of old.slice(0, Math.max(0, old.length - (KEEP - 1)))) { try { fsx.unlinkSync(path.join(dir, n)); } catch { /* 열려 있으면 다음에 */ } }
  const stamp = new Date(now()).toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
  const out = path.join(dir, `${prefix}${stamp}${ext}`);
  fsx.copyFileSync(file, out);
  return out;
}

module.exports = { freshMaxCopy };
