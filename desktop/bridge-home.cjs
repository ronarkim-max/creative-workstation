'use strict';
// CW-BRIDGE-HOME(PC 실측 11-19 22:23 · 요청표 55): TD에 심은 시작 스크립트가 실행본 폴더(판마다 다름)를 가리켜, 새 판을 받을 때마다
// 다리를 다시 심어야 했다. 앱이 켜질 때 지금 판의 TD 다리 파일을 고정 자리 ~/Documents/Creative-Workstation/bridge 에 지문을 확인하며
// 채운다 → 시작 파일 안의 /cw_probe/bridge_refresh가 TD를 열 때 그 자리의 새 다리로 바꾼다(한 번만 심으면 다음 판부터 자동).
// 안전: 우리가 쓴 파일만 덮는다(기록 .cw-bridge.json의 지문과 지금 파일이 같을 때만) — 사람이 고친 파일은 그대로 두고 옆에 .new로 둔다.
// 링크(symlink)는 따라가지 않는다. 비밀 값은 여기에 넣지 않는다(다리는 지금처럼 link-token 파일에서 읽음).
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const TD_FILES = Object.freeze(['touchdesigner_autostart.py', 'touchdesigner_setup.py', 'touchdesigner_refresh_bridge.py', 'td_pick.py']);
const MANIFEST = '.cw-bridge.json';
/** TD Textport에 한 번 붙여 넣는 줄 — 사용자 이름·실행본 폴더와 상관없이 같은 글(app/src/app/td-paste-line.ts · BUILD-INFO와 같아야 함) */
const TD_PASTE_LINE = "import os; f = os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'bridge', 'touchdesigner_autostart.py'); exec(open(f, encoding='utf-8').read(), dict(globals(), __file__=f))";

const bridgeHome = (home = os.homedir()) => path.join(home, 'Documents', 'Creative-Workstation', 'bridge');
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function readManifest(dir) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dir, MANIFEST), 'utf8'));
    if (j && j.v === 1 && j.files && typeof j.files === 'object') return j;
  } catch { /* 처음이거나 깨짐 → 빈 기록(우리가 쓴 것으로 아는 파일이 없음) */ }
  return { v: 1, files: {} };
}
function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data, { flag: 'wx' });
  fs.renameSync(tmp, file);
}

/**
 * 지금 판의 다리 파일(srcDir)을 고정 자리(dest)에 채운다. 돌려줌: { dest, files: {name: 'wrote'|'same'|'kept-edited'|'missing-source'|'skipped-link'} }
 * @param {{ srcDir: string, dest?: string, files?: readonly string[] }} o
 */
function syncBridgeHome(o) {
  const dest = o.dest || bridgeHome();
  const files = o.files || TD_FILES;
  const out = { dest, files: {} };
  fs.mkdirSync(dest, { recursive: true });
  if (fs.lstatSync(dest).isSymbolicLink()) throw new Error('bridge folder is a link — refused');
  const man = readManifest(dest);
  for (const name of files) {
    const src = path.join(o.srcDir, name), dst = path.join(dest, name);
    let data;
    try { data = fs.readFileSync(src); } catch { out.files[name] = 'missing-source'; continue; }
    const want = sha(data);
    let cur = null;
    try {
      const st = fs.lstatSync(dst);
      if (st.isSymbolicLink() || !st.isFile()) { out.files[name] = 'skipped-link'; continue; }
      cur = sha(fs.readFileSync(dst));
    } catch { cur = null; }
    if (cur === want) { out.files[name] = 'same'; man.files[name] = want; continue; }
    if (cur !== null && man.files[name] !== cur) { // 우리가 쓴 것과 다름 = 누가 고침 → 덮지 않음
      writeAtomic(`${dst}.new`, data);
      out.files[name] = 'kept-edited';
      continue;
    }
    writeAtomic(dst, data);
    man.files[name] = want;
    out.files[name] = 'wrote';
  }
  writeAtomic(path.join(dest, MANIFEST), JSON.stringify(man, null, 1));
  return out;
}

// 부팅 때(main.cjs): 실행본·저장소 어느 쪽이든 integrations 폴더를 찾아 고정 자리에 맞춤 — 실패는 기록만(앱은 뜸)
function syncAtBoot(desktopDir, log) {
  try {
    const dir = [path.join(desktopDir, '..', '..', 'integrations'), path.join(desktopDir, '..', 'integrations')].find((d) => fs.existsSync(d));
    if (dir) log('bridge-home', syncBridgeHome({ srcDir: dir }).files);
  } catch (e) { log('bridge-home', { error: String(e && e.message) }); }
}

module.exports = { syncBridgeHome, syncAtBoot, bridgeHome, TD_FILES, TD_PASTE_LINE, MANIFEST };
