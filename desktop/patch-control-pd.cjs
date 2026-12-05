'use strict';
/**
 * PD-MCP-PORT-01 Pd 어댑터 — 공통 조작 계층(patch-control.cjs)의 연산을 진짜 Pure Data에 한다.
 * 길(transport) 두 가지:
 *  - serve: engine/puredata-lite/pd_serve.c(pd-serve, 같은 Pd C)를 자식 프로세스로 — 제자리 지우기·옮기기·저장 글·되돌리기·probe·배열 읽기·그리기.
 *  - fudiOnly(caps 축소): FUDI 글만 보낼 수 있는 길(설치한 Pd MCP의 [netreceive]·앱 안 wasm 다리). 지우기·고치기는 그 캔버스를 지우고
 *    구조에서 다시 짓는다(graph → FUDI). 이 경우 다시 지은 상자의 실행 상태(위상·[f] 값)는 처음으로 돌아간다 — 정직하게 caps.rebuild로 알림.
 * FUDI dynamic patching: 맨 위 "obj x y …;"(평평한 글) · 하위 "__send pd-<캔버스> obj x y …;" · "connect a o b i" · "__dsp 1" (pd_engine.c pde_fudi와 같은 뜻 = jfboisvenue mcp_host.pd).
 * 오디오 스레드: pd-serve는 한 스레드에서 조작과 그리기를 차례로 한다(조작이 그리기 블록 도중에 끼지 않음). 이 파일은 파일을 쓰지 않는다.
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const DEFAULT_BIN = process.env.PD_SERVE || '/home/claude/pd-native/pd-serve';
const MAIN = 'pd-canvas';

/** pd-serve 자식 프로세스와 말하기: "<명령> <길이>\n<본문>" → "OK|ERR <길이>\n<본문>" (차례대로 하나씩) */
class PdServe {
  constructor(bin = DEFAULT_BIN, rate = 48000) {
    if (!fs.existsSync(bin)) throw new Error(`pd-serve 없음: ${bin} — engine/puredata-lite/build-serve.sh로 짓기(docs/working/PD_ENGINE_RUN_20261125.md)`);
    this.child = spawn(bin, [String(rate)], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.rate = rate; this.buf = Buffer.alloc(0); this.waiters = []; this.chain = Promise.resolve(); this.dead = null;
    this.child.stdout.on('data', (d) => { this.buf = Buffer.concat([this.buf, d]); this.pump(); });
    this.child.on('exit', (code) => { this.dead = `pd-serve 끝남(${code})`; for (const w of this.waiters.splice(0)) w.reject(new Error(this.dead)); });
    this.child.stderr.on('data', () => {});
    this.ready = new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }
  pump() {
    while (this.waiters.length) {
      const nl = this.buf.indexOf(10); if (nl < 0) return;
      const head = this.buf.subarray(0, nl).toString('latin1'); const m = /^(OK|ERR) (\d+)$/.exec(head);
      if (!m) { this.waiters.shift().reject(new Error(`pd-serve 답 모양: ${head.slice(0, 80)}`)); this.buf = this.buf.subarray(nl + 1); continue; }
      const n = Number(m[2]); if (this.buf.length < nl + 1 + n) return;
      const body = this.buf.subarray(nl + 1, nl + 1 + n); this.buf = this.buf.subarray(nl + 1 + n);
      const w = this.waiters.shift();
      if (m[1] === 'OK') w.resolve(Buffer.from(body)); else w.reject(new Error(`pd-serve: ${body.toString('utf8')}`));
    }
  }
  /** 명령 하나(본문 Buffer 답). 앞 명령이 끝난 뒤 보냄 */
  cmd(name, body = '') {
    const run = async () => {
      await this.ready; if (this.dead) throw new Error(this.dead);
      const b = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
      return new Promise((resolve, reject) => { this.waiters.push({ resolve, reject }); this.child.stdin.write(Buffer.concat([Buffer.from(`${name} ${b.length}\n`, 'latin1'), b])); });
    };
    const p = this.chain.then(run, run); this.chain = p.catch(() => {}); return p;
  }
  async text(name, body) { return (await this.cmd(name, body)).toString('utf8'); }
  async fudi(text) { return Number(await this.text('FUDI', text)); }
  async graph(canvas = MAIN) { return JSON.parse(await this.text('GRAPH', canvas)); }
  async save(canvas = MAIN) { return this.text('SAVE', canvas); }
  async load(canvas, text) { await this.cmd('LOAD', `${canvas}\n${text}`); }
  async del(canvas, i) { await this.cmd('DEL', `${canvas} ${i}`); }
  async move(canvas, i, x, y) { await this.cmd('MOVE', `${canvas} ${i} ${x} ${y}`); }
  async probe(text) { return JSON.parse(await this.text('PROBE', text)); }
  async log() { return this.text('LOG'); }
  async setFloat(name, v) { await this.cmd('FLOAT', `${name} ${v}`); }
  async listen(name) { await this.cmd('LISTEN', name); }
  async take() { const t = await this.text('TAKE'); const out = {}; for (const l of t.split('\n')) { const [k, v] = l.split(' '); if (k) out[k] = Number(v); } return out; }
  async array(name) { const t = await this.text('ARRAY', name); return t ? t.split(' ').map(Number) : []; }
  /** frames(64의 배수) 그리기 → { left, right } Float32Array (C 에이전트의 DSP 검증 입력) */
  async render(frames) {
    const b = await this.cmd('RENDER', String(frames));
    const f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const left = new Float32Array(frames), right = new Float32Array(frames);
    for (let k = 0; k < frames; k++) { left[k] = f[2 * k]; right[k] = f[2 * k + 1]; }
    return { left, right };
  }
  /** INTROSPECT: 지금 패치를 계측하며 seconds 그려 봄(오프라인) → { report(실제 DSP 순서·객체별 ns·RSS), channels[] }.
   *  나중에 DSP 상태·채널 2로 돌아감. 실시간 그리기(RENDER)와 같은 스레드에서 차례로 — 끼어들지 않음. */
  async introspect(seconds, nch = 2) {
    const b = await this.cmd('INTROSPECT', `${seconds} ${nch}`); const j = b.indexOf(10);
    const report = JSON.parse(b.subarray(0, j).toString('utf8')); const a = b.subarray(j + 1);
    const f = new Float32Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.length)); const n = report.frames, ch = report.nch;
    const channels = Array.from({ length: ch }, () => new Float32Array(n));
    for (let k = 0; k < n; k++) for (let c = 0; c < ch; c++) channels[c][k] = f[k * ch + c];
    return { report, channels };
  }
  async close() { try { await this.cmd('QUIT'); } catch { /* */ } try { this.child.kill(); } catch { /* */ } }
}

const canvasName = (c) => (c === 'main' || c === undefined ? MAIN : c);
/**
 * 캔버스에 보내는 FUDI 한 문장. 맨 위(pd-canvas)는 이름 없이 평평한 글로(pde_fudi가 pd-canvas로 보냄) — 엔진은 D1 2차 검토 N1부터
 * `__send pd-canvas …`를 막는다(숨은 host·사용자 캔버스 자체를 건드리지 않게). 하위 패치(pd-<이름>)는 예전처럼 `__send`.
 * (12-03 FIX-PD-SERVE-SEND · 사용자 '코드로': 어댑터가 막힌 길로 보내 진짜 Pd에 상자가 0개로 남던 회귀)
 */
const toCanvas = (cv, rest) => (cv === MAIN ? `${rest};` : `__send ${cv} ${rest};`);
/** FUDI 한 문장(상자 만들기) — 캔버스 이름으로 바로 */
function createFudi(canvas, kind, text, x, y) {
  const body = kind === 'floatatom' ? 'floatatom' : kind;
  const rest = kind === 'floatatom' ? ' 5 0 0 0 - - - 0' : text ? ` ${text}` : '';
  return toCanvas(canvas, `${body} ${x} ${y}${rest}`);
}

/** 공통 조작 계층의 Pd 어댑터. pd = PdServe(또는 같은 함수를 가진 길). opts.fudiOnly = 지우기·옮기기·저장 없는 길처럼 흉내(시험·호환) */
function pdAdapter(pd, opts = {}) {
  const fudiOnly = !!opts.fudiOnly;
  let loose = null; let fault = 0;
  const all = new Set(['create', 'delete', 'move', 'edit', 'connect', 'disconnect', 'send', 'dsp']);
  const ad = {
    engine: 'Pd',
    caps: { ops: all, rebuild: fudiOnly, canonical: true, why: {} },
    async models() { return { main: await pd.graph(MAIN) }; },
    async canvasModel(name) { try { return await pd.graph(canvasName(name)); } catch { return null; } },
    /** 진짜 엔진에서 그 꼴(obj·msg·text·floatatom) 하나를 만들어 봄: 입출구·신호 여부·Pd가 바로잡은 글 */
    async specOf(text, kind = 'obj') {
      const g = JSON.parse(await pd.text('CANON', `${kind} ${text}`)); const o = g.objects[0];
      return o ? { ok: o.ok, cls: o.cls, in: o.in, out: o.out, sigin: o.sigin, sigout: o.sigout, sub: o.sub, text: o.text } : null;
    },
    /** 되돌리기 기준 = Pd 저장 글 + 배열 값(저장 글에 값이 안 남는 [array define]·[table]도 — 되돌림 뒤 값까지 같게) */
    async snapshot() {
      const text = await pd.save(MAIN); const arrays = {};
      for (const name of arrayNames(text)) { try { arrays[name] = await pd.array(name); } catch { /* 이름 같은 배열 여럿·$0 이름 — 건너뜀(한계) */ } }
      return JSON.stringify({ text, arrays });
    },
    async restore(snap) {
      const { text, arrays } = JSON.parse(snap); await pd.load(MAIN, text);
      const lines = [];
      for (const [name, v] of Object.entries(arrays)) for (let k = 0; k < v.length; k += 1000) lines.push(`__send ${name} ${k} ${v.slice(k, k + 1000).map((x) => (Number.isFinite(x) ? x : 0)).join(' ')};`);
      if (lines.length) await pd.fudi(lines.join('\n'));
      return true;
    },
    sameSnapshot(a, b) { return a === b; },
    expectLoose(plan, start) { loose = { plan, start }; },
    async verifyLoose() {
      if (!loose) return '';
      const g = await pd.graph(MAIN); const want = loose.plan.filter((p) => p.expectConnect && canvasName(p.canvas) === MAIN);
      const has = new Set(g.connections.map((c) => c.join(' ')));
      const miss = want.filter((p) => !has.has(p.c.join(' ')));
      const bad = g.objects.filter((o) => !o.ok);
      loose = null;
      if (miss.length) return `엔진이 연결 ${miss.length}개를 거절함(예: ${miss[0].c.join(' ')})`;
      if (bad.length) return `엔진이 상자 ${bad.length}개를 못 만듦(예: "${bad[0].text}")`;
      return '';
    },
    /** 풀린 연산(plan)을 엔진에: FUDI 문장은 모아서 한 번에, 지우기·옮기기 앞에서 비움 */
    async apply(plan, o = {}) {
      let batch = []; fault = o.faultAfter ?? -1; let done = 0;
      const flush = async () => { if (batch.length) { await pd.fudi(batch.join('\n')); batch = []; } };
      const step = async () => { done++; if (fault >= 0 && done > fault) { await flush(); throw new Error(`시험용 실패(faultAfter ${fault})`); } };
      for (const p of plan) {
        const cv = canvasName(p.canvas);
        if (p.op === 'create') batch.push(createFudi(cv, p.kind, p.text, p.x, p.y));
        else if (p.op === 'connect' || p.op === 'disconnect') batch.push(toCanvas(cv, `${p.op} ${p.c.join(' ')}`));
        else if (p.op === 'send') batch.push(`__send ${p.receiver}${p.atoms.length ? ' ' + p.atoms.join(' ') : ''};`);
        else if (p.op === 'dsp') batch.push(`__dsp ${p.on ? 1 : 0};`);
        else if (p.op === 'delete' || p.op === 'edit' || p.op === 'move') {
          await flush();
          if (fudiOnly && p.op !== 'move') await rebuildWithout(pd, cv, p.index);
          else if (p.op === 'move') { if (fudiOnly) throw new Error('이 길(FUDI만)은 옮기기를 못 함'); await pd.move(cv, p.index, p.x, p.y); }
          else await pd.del(cv, p.index);
          if (p.op === 'edit') {
            batch.push(createFudi(cv, p.kind, p.text, p.x, p.y));
            for (const c of p.reconnect) batch.push(toCanvas(cv, `connect ${c.join(' ')}`));
          }
        }
        await step();
      }
      await flush();
    },
    pd,
  };
  if (fudiOnly) { ad.caps.ops = new Set([...all].filter((k) => k !== 'move')); ad.caps.why.move = 'FUDI만 되는 길에는 옮기기 메시지가 없음(pd-serve 길에서는 됨)'; }
  return ad;
}

/** 저장 글에서 배열 이름: [array define (-k) 이름] · [table 이름] · #X array 이름 ($ 들어간 이름은 뺌) */
function arrayNames(text) {
  const out = new Set();
  for (const m of text.matchAll(/#X obj -?\d+ -?\d+ array define((?: -\w+)*) ([^\s;$\\]+)/g)) out.add(m[2]);
  for (const m of text.matchAll(/#X obj -?\d+ -?\d+ table ([^\s;$\\]+)/g)) out.add(m[1]);
  for (const m of text.matchAll(/#X array ([^\s;$\\]+) /g)) out.add(m[1]);
  return [...out];
}

/** FUDI만 되는 길의 지우기: 캔버스 구조를 읽어 그 상자 없이 다시 짓기(번호는 뒤가 하나씩 당겨짐 — Pd 제자리 지우기와 같은 결과) */
async function rebuildWithout(pd, canvas, index) {
  const g = await pd.graph(canvas);
  const lines = [toCanvas(canvas, 'clear')];
  g.objects.forEach((o, j) => { if (j === index) return; lines.push(createFudi(canvas, o.kind === 'atom' ? 'floatatom' : o.kind === 'other' ? 'text' : o.kind, o.text, o.x, o.y)); });
  const sh = (k) => (k > index ? k - 1 : k);
  for (const [a, o, b, i] of g.connections) if (a !== index && b !== index) lines.push(toCanvas(canvas, `connect ${sh(a)} ${o} ${sh(b)} ${i}`));
  await pd.fudi(lines.join('\n'));
}

module.exports = { PdServe, pdAdapter, createFudi, arrayNames, MAIN, DEFAULT_BIN, binDir: path.dirname(DEFAULT_BIN) };
