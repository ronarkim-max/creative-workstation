// SAVE-WIN-01: 화면 내려받기 → 메인이 저장 창으로 묻고 씀 · 사람이 고르지 않은 곳엔 안 씀 · WAV 짝 · 작품 저장 중 창 닫기 미룸
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createSaveDownload, cleanName } = require('./save-download.cjs');
const { createCompanion } = require('./download-companion.cjs');

function rig(answers = []) {
  const files = new Map(), log = [];
  let t = 1000;
  const companion = createCompanion({
    now: () => t, tempDir: 'T', exists: (p) => files.has(p),
    move: (a, b) => { log.push(['move', a, b]); files.set(b, files.get(a)); files.delete(a); }, remove: (p) => { log.push(['remove', p]); files.delete(p); },
    ask: async (p) => { log.push(['ask-log', p]); return null; },
  });
  const io = {
    companion, downloadsDir: () => 'D',
    ask: async (p) => { log.push(['ask', p]); return answers.length ? answers.shift() : null; },
    write: (p, b) => { log.push(['write', p, b.length]); files.set(p, b); },
    projectStart: () => log.push(['start']), projectEnd: (ok) => log.push(['end', ok]),
  };
  return { save: createSaveDownload(io), files, log };
}

test('이름은 파일 이름만 · 경로 조각·빈 이름 거절', () => {
  assert.equal(cleanName('creative-workstation-a.json'), 'creative-workstation-a.json');
  for (const bad of ['', '../x.json', 'a/b.json', 'a\\b.json', 'C:x.json', '..', 'x'.repeat(201), null]) assert.equal(cleanName(bad), null, String(bad));
});

test('저장 창에서 고른 자리에 바로 그 바이트를 씀 · 취소면 아무것도 안 씀', async () => {
  const r = rig([path.join('X', 'w.json')]);
  const bytes = new Uint8Array([1, 2, 3]);
  assert.deepEqual(await r.save({ name: 'creative-workstation-a.json', bytes }), { ok: true, path: path.join('X', 'w.json') });
  assert.equal(r.files.get(path.join('X', 'w.json')), bytes);
  assert.deepEqual(r.log.map((x) => x[0]), ['start', 'ask', 'write', 'end']);
  assert.equal(r.log[1][1], path.join('D', 'creative-workstation-a.json'));
  assert.equal(r.log[3][1], true);
  const c = rig([]);
  assert.deepEqual(await c.save({ name: 'creative-workstation-b.json', bytes }), { ok: false, canceled: true });
  assert.equal(c.files.size, 0);
  assert.deepEqual(c.log.at(-1), ['end', false]);
});

test('WAV를 고르면 같은 이름 .events.json은 묻지 않고 그 옆으로(저장 창 한 번)', async () => {
  const r = rig([path.join('M', 'take.wav')]);
  const wav = r.save({ name: 'song.wav', bytes: new Uint8Array(10) });
  const ev = r.save({ name: 'song.events.json', bytes: new Uint8Array(4) }); // 화면이 WAV 다음에 보냄(차례 지킴)
  await Promise.all([wav, ev]);
  assert.equal(r.log.filter((x) => x[0] === 'ask').length, 1);
  assert.ok(r.files.has(path.join('M', 'take.events.json')));
});

test('나쁜 입력은 거절(쓰지 않음)', async () => {
  const r = rig(['Z']);
  await assert.rejects(r.save({ name: 'a.json', bytes: 'text' }), TypeError);
  await assert.rejects(r.save({ name: '../a.json', bytes: new Uint8Array(1) }), TypeError);
  assert.equal(r.files.size, 0);
});
