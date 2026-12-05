#!/usr/bin/env node
'use strict';
/**
 * PD-EXT-GEN 사람 승인(가이드 6E "사용자 승인"). AI 도구(MCP pd_ext_approve)는 승인 '요청'과 상태만 — 승인은 여기서 사람만.
 * 쓰기: node integrations/pd-port/ext-build/ext-approve.cjs <이름> <hash>      (승인: C 글·검증 결과를 보여 주고 이름을 다시 쳐야 함)
 *       node integrations/pd-port/ext-build/ext-approve.cjs --revoke <이름>   (승인 거두기)
 * 터미널(TTY)이 아니면 거절한다 — 파이프로 'yes'를 흘려 넣는 자동 승인을 막기 위함(완전한 방어는 아님: 문서 2절).
 * ASSUMPTION PD-EXT-APPROVE-UI: 앱 화면의 승인 단추는 아직 없음 — 지금 사람 승인 자리는 이 터미널 명령.
 */
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const g = require('./ext-gen.cjs');

async function main() {
  const a = process.argv.slice(2);
  if (!process.stdin.isTTY || !process.stdout.isTTY) { console.error('거절: 사람이 터미널에서 직접 실행해야 함(TTY 아님)'); process.exit(2); }
  if (a[0] === '--revoke') { g.revokeApproval(a[1]); console.log(`승인 거둠: ${a[1]}`); return; }
  const [name, hash] = a; const dir = path.join(g.STORE, name || '', hash || ''), mp = path.join(dir, 'meta.json');
  if (!name || !hash || !fs.existsSync(mp)) { console.error('쓰기: ext-approve.cjs <이름> <hash>'); process.exit(2); }
  const meta = JSON.parse(fs.readFileSync(mp, 'utf8'));
  if (!meta.verified?.pass) { console.error(`거절: 검증 통과 전(${meta.status})`); process.exit(2); }
  console.log(fs.readFileSync(path.join(dir, `${g.cSym(name)}.c`), 'utf8'));
  console.log('\n--- 검증 ---'); for (const v of meta.verified.verdicts ?? []) console.log(`${v.pass ? '통과' : '실패'} ${v.kind}: ${v.reason}`);
  console.log(`--- 바깥 기호 ${meta.symbols.length}개: ${meta.symbols.join(' ')}`);
  console.log('\n이 External은 이 컴퓨터에서 네이티브 코드로 돈다. 승인하려면 이름을 그대로 치세요:');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ans = await new Promise((r) => rl.question('> ', r)); rl.close();
  if (ans.trim() !== name) { console.log('승인 안 함'); process.exit(1); }
  g.recordApproval(name, hash, `human-tty:${process.env.USER || 'user'}`); console.log(`승인: ${name}@${hash} → ${path.join(g.STORE, 'approved')}`);
}
main();
