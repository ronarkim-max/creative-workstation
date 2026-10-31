#!/usr/bin/env node
// 테스트용 가짜 gh. 상태는 $FAKE_STATE(JSON)에 저장.
import { readFileSync, writeFileSync } from 'node:fs';
const f = process.env.FAKE_STATE;
const s = JSON.parse(readFileSync(f, 'utf8'));
const a = process.argv.slice(2);
const save = () => writeFileSync(f, JSON.stringify(s, null, 1));
const log = (x) => { s.calls.push(x); save(); };
if (a[0] === 'pr' && a[1] === 'create') {
  const i = (k) => a[a.indexOf(k) + 1];
  s.prs.push({ head: i('--head'), base: i('--base'), title: i('--title'), body: i('--body') });
  save(); console.log('https://example.test/pr/1'); process.exit(0);
}
if (a[0] === 'api') {
  const path = a.find((x) => x.startsWith('repos/'));
  const method = a.includes('-X') ? a[a.indexOf('-X') + 1] : (a.includes('-f') ? 'POST' : 'GET');
  log(`${method} ${path}`);
  const m = path.split('?')[0].match(/issues\/(\d+)(\/(labels|comments|events))?(\/(.+))?$/);
  if (path.includes('/issues?')) { console.log(JSON.stringify(s.issues.filter((i) => i.labels.some((l) => l.name === 'ready-for-claude')))); process.exit(0); }
  const issue = s.issues.find((i) => i.number === Number(m?.[1]));
  if (m?.[3] === 'events') { console.log(JSON.stringify(s.events[m[1]] ?? [])); process.exit(0); }
  if (m?.[3] === 'labels' && method === 'POST') { issue.labels.push({ name: a[a.indexOf('-f') + 1].split('=')[1] }); save(); console.log('[]'); process.exit(0); }
  if (m?.[3] === 'labels' && method === 'DELETE') { issue.labels = issue.labels.filter((l) => l.name !== decodeURIComponent(m[5])); save(); console.log('{}'); process.exit(0); }
  if (m?.[3] === 'comments') { s.comments.push({ n: Number(m[1]), body: a[a.indexOf('-f') + 1] }); save(); console.log('{}'); process.exit(0); }
}
console.error('fake gh: 미지원', a.join(' ')); process.exit(1);
