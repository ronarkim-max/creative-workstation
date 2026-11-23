// MUSIC-EXPORT-ONE-DIALOG: WAV 내보내기 이벤트 로그는 사람이 고른 WAV 옆으로, 저장 창은 한 번 · 사람이 고르지 않은 곳에는 안 씀
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createCompanion, WINDOW_MS } = require('./download-companion.cjs');

function io(over = {}) {
  let t = 1000;
  const files = new Set(over.files || []), log = [];
  const o = {
    now: () => t, tempDir: path.join('T'), exists: (p) => files.has(p),
    move: (a, b) => { log.push(['move', a, b]); files.add(b); }, remove: (p) => log.push(['remove', p]),
    ask: async (p) => { log.push(['ask', p]); return over.answer === undefined ? null : over.answer; },
  };
  return { o, log, files, tick: (ms) => { t += ms; } };
}

test('WAV를 고른 자리 옆에 같은 이름(바꾼 이름)의 로그 · 로그가 먼저 끝나든 나중에 끝나든', async () => {
  for (const order of ['log-first', 'wav-first']) {
    const { o, log } = io(), c = createCompanion(o);
    c.wavStarted('음악.wav')
    const temp = c.tempFor('음악.events.json')
    assert.ok(temp && temp.startsWith('T'), '로그는 묻지 않고 임시 폴더로')
    const chosen = path.join('D', 'my beat.wav')
    if (order === 'log-first') { await c.logDone('completed'); assert.deepEqual(log, []); await c.wavDone('completed', chosen) }
    else { await c.wavDone('completed', chosen); assert.deepEqual(log, []); await c.logDone('completed') }
    assert.deepEqual(log, [['move', temp, path.join('D', 'my beat.events.json')]])
  }
})

test('WAV 저장을 취소하면 임시 로그를 지움(아무 데도 안 씀)', async () => {
  const { o, log } = io(), c = createCompanion(o)
  c.wavStarted('a.wav'); const temp = c.tempFor('a.events.json')
  await c.logDone('completed'); await c.wavDone('cancelled', '')
  assert.deepEqual(log, [['remove', temp]])
})

test('옆에 같은 이름이 있으면 저장 창으로 묻고, 거기서 취소하면 지움 · 고르면 그 자리로', async () => {
  const target = path.join('D', 'a.events.json')
  { const { o, log } = io({ files: [target] }), c = createCompanion(o)
    c.wavStarted('a.wav'); const temp = c.tempFor('a.events.json'); await c.logDone('completed'); await c.wavDone('completed', path.join('D', 'a.wav'))
    assert.deepEqual(log, [['ask', target], ['remove', temp]]) }
  { const other = path.join('E', 'b.events.json'), { o, log } = io({ files: [target], answer: other }), c = createCompanion(o)
    c.wavStarted('a.wav'); const temp = c.tempFor('a.events.json'); await c.logDone('completed'); await c.wavDone('completed', path.join('D', 'a.wav'))
    assert.deepEqual(log, [['ask', target], ['move', temp, other]]) }
})

test('짝이 아니면 묻는다: 다른 이름 · 10초 넘음 · WAV 없이 · 두 번째 로그 · 로그 받기 실패는 지움', async () => {
  { const { o } = io(), c = createCompanion(o); c.wavStarted('a.wav'); assert.equal(c.tempFor('b.events.json'), null) }
  { const x = io(), c = createCompanion(x.o); c.wavStarted('a.wav'); x.tick(WINDOW_MS + 1); assert.equal(c.tempFor('a.events.json'), null) }
  { const { o } = io(), c = createCompanion(o); assert.equal(c.tempFor('a.events.json'), null); assert.equal(c.tempFor('notes.json'), null) }
  { const { o } = io(), c = createCompanion(o); c.wavStarted('a.wav'); assert.ok(c.tempFor('a.events.json')); assert.equal(c.tempFor('a.events.json'), null) }
  { const { o, log } = io(), c = createCompanion(o); c.wavStarted('a.wav'); const temp = c.tempFor('a.events.json'); await c.logDone('interrupted'); await c.wavDone('completed', path.join('D', 'a.wav')); assert.deepEqual(log, [['remove', temp]]) }
})
