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
module.exports = { writeLinkToken, tokenPath };
