'use strict';
// SEQ-LINK-01(사용자 2026-12-04 12:37 "우리 음악 프로그램도 선택하게 해놓고 ai가 우리 음악시퀀서도 쓰게 … 서로 상호작용 되게"):
// 고르기에 시퀀서(music) · 고르면 AI 안내에 '반드시 app_music' + 서로 듣는 이름 · 빼면 app_music 도구 없음 · TD 다리가 /cw/seq/beat·note를 받게.
// 등급: 진짜 createAiMcp 정책 + 가짜 화면 다리(app-work-main.test.cjs와 같은 꼴) · TD 틀은 글만 검사(실제 TD는 PC 몫).
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeApps, checkApps, appsNote, seqNote, SEQ_LISTEN } = require('./ai-apps.cjs');
const { createAiMcp } = require('./ai-mcp.cjs');
const { TD_SEQ_ENSURE_PY } = require('./td-seq-link.cjs');

test('SEQ-LINK-01 고르기: music을 받고(앱 안 — 늘 붙음) · 바깥 프로그램 목록 글에는 안 섞음', async () => {
  assert.deepEqual(normalizeApps(['max', 'music']), ['music', 'max']);
  assert.deepEqual(await checkApps({}, ['music']), { music: { ok: true, why: '' } });
  assert.match(appsNote(['music']), /none outside Renat Table/);
  assert.doesNotMatch(appsNote(['td']), /sequencer/);
});

test('SEQ-LINK-01 안내: 고르면 반드시 app_music · 서로 듣는 정해진 이름(TD·Max·Pd) · 거꾸로 길(cw_td → Pd 트랙 · Blender 면적)', () => {
  assert.match(seqNote(true), /MUST build the music .* with app_music/);
  assert.match(seqNote(false), /when the request has rhythm/);
  for (const s of ["op('/cw_probe/seq_beat')['seq_beat']", '[route /cw/seq/beat /cw/seq/note]', '[r cw_seq_beat]', '/cw/td/<name> to 127.0.0.1 port 7414', '[r cw_td_<name>]']) assert.ok(SEQ_LISTEN.includes(s), s);
  assert.ok(require('./ai-parallel.cjs').partSystem('td').includes('seq_beat'), '동시 짓기(TD 부름)도 같은 이름');
  assert.ok(require('./ai-parallel.cjs').partSystem('max').includes('/cw/seq/beat'));
  assert.ok(require('./ai-parallel.cjs').partSystem('pd').includes('cw_seq_beat'));
});

async function prep(apps) {
  const work = { ask: async (q) => (q.op === 'ready' ? { ok: true, text: '짓는 중' } : { ok: true, text: '' }) };
  const m = createAiMcp({ work, node: () => ({ command: process.execPath }) });
  return m.prepare(apps === undefined ? {} : { apps });
}
test('SEQ-LINK-01 도구: 시퀀서를 고르거나 알아서면 app_music + 안내 · 빼기로 고르면 app_music 없음·안내 없음', async () => {
  for (const [apps, has, must] of [[['music', 'td'], true, true], [undefined, true, false], [['td'], false, false], [[], false, false]]) {
    const p = await prep(apps);
    try {
      assert.equal(p.tools.includes('app_music'), has, `${JSON.stringify(apps)} app_music`);
      assert.ok(p.tools.includes('app_apply_steps'), '앱 안 노드 도구는 그대로');
      assert.equal(/MUSIC SEQUENCER/.test(p.note), has);
      assert.equal(/MUST build the music/.test(p.note), must);
    } finally { await p.finish(); }
  }
});

test('SEQ-LINK-01 TD 다리 조각: /cw_probe 안에만 seq_beat·seq_note를 만들고 받기 LIMITS에 두 주소를 더함(있으면 그대로) · 두 TD 짓기 틀에 들어감', () => {
  assert.match(TD_SEQ_ENSURE_PY, /op\('\/cw_probe'\)/);
  assert.match(TD_SEQ_ENSURE_PY, /not in _cb\.text/); // 없는 주소만 더함
  assert.match(TD_SEQ_ENSURE_PY, /\('\/cw\/seq\/beat', 'seq_beat'\)/);
  assert.match(TD_SEQ_ENSURE_PY, /\('seq_beat', 'seq_note'/);
  assert.doesNotMatch(TD_SEQ_ENSURE_PY, /op\('\/'\)\.create|destroy/);
  const { tdBuildCode } = require('./ai-mcp-td.cjs');
  assert.ok(tdBuildCode({ nodes: [{ type: 'noiseTOP', name: 'n1' }] }).code.includes(TD_SEQ_ENSURE_PY));
  // Python 문법: 들여쓰기 그대로 이어지는지(파이썬이 있으면 컴파일)
  const py = require('node:child_process').spawnSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "x", "exec")'], { input: TD_SEQ_ENSURE_PY });
  if (!py.error) assert.equal(py.status, 0, String(py.stderr));
});

test('SEQ-LINK-01 새 TD 다리(touchdesigner_setup.py)도 처음부터 seq_beat·seq_note를 받음', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'integrations', 'touchdesigner_setup.py'), 'utf8');
  assert.match(src, /'\/cw\/seq\/beat': \('seq_beat', 1\.0\), '\/cw\/seq\/note': \('seq_note', 1\.0\)/);
  assert.match(src, /\('seq_beat', 0\.0\), \('seq_note', 0\.0\)/);
});

test('BAND-LINK-01 보내기 길: /cw/band/level·low·mid·high(0..1)만 받음 · 그 밖의 band 이름 거절 · 안내 글에 받는 이름', () => {
  const seq = require('./connections-seq.cjs');
  for (const n of ['level', 'low', 'mid', 'high']) assert.ok(seq.encodeSeqOsc(`/cw/band/${n}`, [0.5]).length > 0);
  assert.throws(() => seq.encodeSeqOsc('/cw/band/sub', [0.5]), /address/);
  for (const s of ["op('/cw_probe/band_low')", '[route /cw/band/level /cw/band/low /cw/band/mid /cw/band/high]', '[r cw_band_low]']) assert.ok(SEQ_LISTEN.includes(s), s);
  assert.match(require('./ai-mcp-notes.cjs').pdNote(1), /\[r cw_band_low\]/);
  assert.match(require('./mcp-ai-build.cjs').MAX_MCP_NOTE, /\/cw\/band\/low/);
  assert.match(TD_SEQ_ENSURE_PY, /'band_level', 'band_low', 'band_mid', 'band_high'/);
});

test('CM-QJS-PKG-01 묶음: Windows 묶기가 QuickJS를 resources/app/node_modules에 넣고 · cm-sandbox가 그 자리(묶인 앱의 __dirname 옆)에서 찾음', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const sh = fs.readFileSync(path.join(__dirname, '..', 'tools', 'package-windows.sh'), 'utf8');
  for (const q of ['quickjs-emscripten-core', '@jitl/quickjs-singlefile-browser-release-sync', '@jitl/quickjs-ffi-types']) assert.ok(sh.includes(q), q);
  const { findQuickJs } = require('./cm-sandbox.cjs');
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-qjs-')), nm = path.join(app, 'node_modules');
  try {
    assert.equal(findQuickJs(nm), null, '없으면 null');
    for (const q of ['quickjs-emscripten-core', '@jitl/quickjs-singlefile-browser-release-sync', '@jitl/quickjs-ffi-types']) fs.cpSync(path.join(__dirname, '..', 'app', 'node_modules', q), path.join(nm, q), { recursive: true, dereference: true });
    assert.ok(findQuickJs(nm), '묶인 자리에서 찾음');
  } finally { fs.rmSync(app, { recursive: true, force: true }); }
});

// CM-JOURNAL-WHY-01 · CM-MUSIC-OPS-01 (PC 12-04: app.music.apply 실패가 이유 없이 'tool-error'로만 보였음 · Code Mode엔 시퀀서 연산 말 목록이 없었음)
test('CM-JOURNAL-WHY-01 카드 journal에 실패 이유 글이 함께 · CM-MUSIC-OPS-01 app.music.apply 설명에 app_music 연산 목록', () => {
  const { runView } = require('./cm-create.cjs');
  const journal = { get: () => ({ calls: [{ callId: 'c1', capability: 'app.music.apply', route: 'native', effect: 'write-owned', status: 'failed', error: { code: 'tool-error', detail: '후보에 안 넣었어요(작품 그대로): 시퀀서 후보: 모르는 연산 addTrack' } }] }) };
  const v = runView({ runId: 'r1', state: 'preview', tx: { state: 'preview' } }, journal);
  assert.match(v.journal[0].error, /^tool-error: .*모르는 연산 addTrack/);
  const cap = require('./cm-candidates.cjs').CAND_CAPS.find((c) => c.id === 'app.music.apply');
  for (const w of ['op:"bpm"', 'op:"track"', 'op:"pattern"', 'op:"clip"', 'notes = [{at,dur,pitch']) assert.ok(cap.description.includes(w), w);
  assert.match(cap.example, /op: "clip".*notes/);
});

// SEQ-FOLLOW-01(PC 12-04: Max가 시퀀서 대신 자기 [metro]로 박을 만듦 — 동시 짓기 안내가 metro 예를 주고 시퀀서 따르기는 조건부였음)
test('SEQ-FOLLOW-01 동시 짓기·단일 짓기 안내: 곡이 있으면 시퀀서가 시계 · 다른 프로그램은 자기 metro/LFO 박을 만들지 않음', () => {
  const { partSystem } = require('./ai-parallel.cjs');
  const { SEQ_LISTEN } = require('./ai-apps.cjs');
  for (const app of ['max', 'td', 'pd']) assert.match(partSystem(app), /SONG CLOCK: .*sequencer IS the clock.*do NOT make your own \[metro\]/);
  assert.match(partSystem('max'), /\[route \/cw\/seq\/beat \/cw\/seq\/note\].*no own \[metro\]/);
  assert.match(partSystem('td'), /instead of your own LFO or absTime beat/);
  assert.match(SEQ_LISTEN, /song clock — do not build a separate \[metro\]\/LFO beat/);
});

// TD-SHOW-01(PC 12-04: Claude가 /cw_ai에 TD 그림을 지었는데 결과 화면 /cw_probe/out_picture에 안 이어져 화면이 비었음)
test('TD-SHOW-01 td_build: 마지막 TOP(또는 show)을 /cw_probe ai_in_live → out_picture에 잇고 원래 입력 저장 · 되돌리기는 그 TOP이 지워지면 원래 입력으로', () => {
  const { tdBuildCode, tdUndoCode } = require('./ai-mcp-td.cjs');
  const b = tdBuildCode({ nodes: [{ type: 'circleTOP', name: 'c1' }, { type: 'levelTOP', name: 'lv' }, { type: 'nullTOP', name: 'x_out' }, { type: 'lfoCHOP', name: 'l1' }], connect: [{ from: 'c1', to: 'lv' }, { from: 'lv', to: 'x_out' }] });
  assert.equal(b.error, undefined);
  const spec = JSON.parse(JSON.parse(b.code.match(/json\.loads\(("(?:[^"\\]|\\.)*")\)/)[1]));
  assert.equal(spec.show, 'x_out'); // 다른 노드로 안 나가는 마지막 TOP(CHOP은 아님)
  assert.match(b.code, /probe\.create\(selectTOP, 'ai_in_live'\)/);
  assert.match(b.code, /if cur != sel\.path:\n\s+out\.store\('cw_ai_prev', cur\)/); // 검토 B: 사람이 다시 이었으면 지금 것이 돌아갈 곳
  assert.match(b.code, /cw_ai_shows/); // 검토 C: 보인 것 쌓기
  assert.match(b.code, /except Exception as e:\n\s+shown = 'error: '/); // 보이기 실패해도 지은 것은 기록
  assert.match(b.code, /out\.inputConnectors\[0\]\.connect\(sel\)/);
  const named = tdBuildCode({ nodes: [{ type: 'circleTOP', name: 'c1' }, { type: 'nullTOP', name: 'o2' }], show: 'c1' });
  assert.equal(JSON.parse(JSON.parse(named.code.match(/json\.loads\(("(?:[^"\\]|\\.)*")\)/)[1])).show, 'c1');
  assert.match(tdBuildCode({ nodes: [{ type: 'lfoCHOP', name: 'l1' }], show: 'l1' }).error, /show는 이 목록 안 TOP/);
  assert.equal(JSON.parse(JSON.parse(tdBuildCode({ nodes: [{ type: 'lfoCHOP', name: 'l1' }] }).code.match(/json\.loads\(("(?:[^"\\]|\\.)*")\)/)[1])).show, null); // TOP이 없으면 화면을 안 바꿈
  const u = tdUndoCode(['/cw_ai/x_out']);
  assert.match(u, /out\.fetch\('cw_ai_prev', '', search=False\)/);
  assert.match(u, /sel\.par\.top\.eval\(\) is None/);
  assert.match(u, /if out\.inputs and out\.inputs\[0\]\.path == sel\.path:/); // 검토 A: 사람이 바꾼 배선은 덮지 않음
  assert.match(u, /sel\.par\.top = stack\[-1\]/); // 검토 C: 남은 가장 최근 것으로
  assert.match(u, /c\.fetch\('prev', '', search=False\) == sel\.path/); // 검토 D
  assert.match(require('./mcp-ai-build.cjs').tdUndoCode('abcd'), /out\.fetch\('cw_ai_prev', '', search=False\) == reader\.path/);
  assert.match(u, /sel\.destroy\(\)/);
});
