'use strict';
// PORT-TOKEN-Q(사용자 승인 2026-11-07): 켤 때마다 새 비밀 값을 만들어 ~/Documents/Creative-Workstation/link-token 에 둔다.
// TD·Blender 스크립트(그 프로그램 안에서 도는 Python)가 같은 경로(os.path.expanduser('~'))에서 읽어 연결 인사에 담는다.
// 이 컴퓨터의 같은 사용자 계정 프로그램은 이 파일을 읽을 수 있다 — 막는 것은 "포트에 아무나 붙어 연결을 가로채기"(다른 계정·파일을 모르는 프로그램).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const tokenPath = (home = os.homedir()) => path.join(home, 'Documents', 'Creative-Workstation', 'link-token');
function writeLinkToken(home) {
  const file = tokenPath(home), token = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, token, { mode: 0o600 });
  fs.renameSync(tmp, file);
  return { token, file };
}
// TD-TOKEN-OWNER-01(2026-11-18 PC 실측: 두 번째 실행본(다른 폴더·다른 userData)이 켜지며 이 파일을 새 값으로 덮어 — 먼저 켜져 포트를 가진 앱은
// 옛 값을 들고 있어서 TD가 새 값으로 인사하면 "비밀 값이 틀림"으로 거절됨). 주인 기록(link-token.owner = {pid})을 두고,
// 살아 있는 다른 실행본이 주인이면 덮지 않고 그 값을 같이 쓴다(같은 파일·같은 계정이라 신뢰 범위는 그대로). 주인이 죽었으면 새 값.
const ownerPath = (home = os.homedir()) => path.join(home, 'Documents', 'Creative-Workstation', 'link-token.owner');
const defaultAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e && e.code === 'EPERM'; } };
function ensureLinkToken(home, { pid = process.pid, alive = defaultAlive } = {}) {
  const file = tokenPath(home), owner = ownerPath(home);
  try {
    const o = JSON.parse(fs.readFileSync(owner, 'utf8'));
    if (o && Number.isInteger(o.pid) && o.pid !== pid && alive(o.pid)) {
      const token = fs.readFileSync(file, 'ascii').trim();
      if (/^[0-9a-f]{64}$/.test(token)) return { token, file, adopted: true };
    }
  } catch { /* 주인 기록 없음·깨짐 → 새로 */ }
  const made = writeLinkToken(home);
  const tmp = `${owner}.${pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ pid }), { mode: 0o600 }); fs.renameSync(tmp, owner);
  return { ...made, adopted: false };
}
/** 끌 때: 주인 기록이 이 실행의 것일 때만 지운다(비밀 값 파일은 남김 — 다음 실행이 새로 씀) */
function releaseLinkToken(home, pid = process.pid) {
  try { const o = JSON.parse(fs.readFileSync(ownerPath(home), 'utf8')); if (o && o.pid === pid) fs.unlinkSync(ownerPath(home)); } catch { /* 없음 */ }
}
module.exports = { writeLinkToken, ensureLinkToken, releaseLinkToken, tokenPath, ownerPath };
