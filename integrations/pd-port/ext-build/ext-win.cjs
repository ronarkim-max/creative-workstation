'use strict';
/**
 * PD-EXT-GEN Windows(PC) 길 — 사용자 결정 11-25 14:55 "PC에서도 짓기"(ASSUMPTION PD-EXT-CC: 휴대용 zig cc).
 * ps1(win/*.ps1)이 부르는 node 도구. 같은 생성기·정적 검사(ext-gen.cjs)를 그대로 쓴다 — PC에서 다른 규칙으로 짓지 않음.
 *   node ext-win.cjs source <예제이름|spec.json> <out.c>        명세 → C 글(정적 검사 통과한 것만) · 이름 출력
 *   node ext-win.cjs def <out.def>                              pd.dll 가져오기 목록(허용 Pd API만) — zig dlltool로 pd.lib
 *   node ext-win.cjs imports <x.dll>                            PE 가져오기 표 → 금지 함수(프로세스·네트워크·동적 로드·파일) 검사
 *   node ext-win.cjs testpatch <이름> <인자> <out.pd> <wav>    Pd 0.57 pd.com -batch 시험 패치(osc~ 220 → External → tabwrite~ 1초 → soundfiler WAV)
 *   node ext-win.cjs wavcheck <wav> <예제이름>                 WAV 분석(NaN·클리핑·배음·양자화) → 판정 JSON, 통과 0 / 실패 1
 * 파일은 인자로 받은 곳에만 쓴다.
 */
const fs = require('node:fs');
const path = require('node:path');
const g = require('./ext-gen.cjs');
const { EXAMPLES } = require('./examples.cjs');

/** pd.dll에서 가져와도 되는 것(= ALLOWED_SYMBOLS의 Pd 부분). DATA = 변수 */
const PD_IMPORTS = ['class_new', 'class_addmethod', 'class_domainsignalin', 'class_addbang', 'class_addfloat', 'class_doaddfloat', 'gensym', 'pd_new', 'outlet_new', 'outlet_float', 'inlet_new',
  'floatinlet_new', 'dsp_add', 'atom_getfloatarg', 'sys_getsr', 'post', 'pd_error'];
const PD_DATA = ['s_signal', 's_float', 's_bang'];
/** Windows 가져오기 금지(정적 검사·Linux 기호 허용 목록과 같은 뜻). Windows는 mingw CRT 시작 코드가 KERNEL32를 여럿 가져와서 허용 목록 대신 금지 목록 + 사람에게 전부 보여 줌 */
const WIN_DENY = /^(system|_?popen|_?wsystem|_?exec\w*|_?spawn\w*|CreateProcess\w*|WinExec|ShellExecute\w*|LoadLibrary\w*|GetProcAddress|CreateFile\w*|DeleteFile\w*|MoveFile\w*|CopyFile\w*|WriteFile|fopen|_wfopen|_?open|socket|connect|WSA\w*|URLDownload\w*|Internet\w*|WinHttp\w*|CreateRemoteThread|WriteProcessMemory|OpenProcess|RegSetValue\w*|RegCreateKey\w*|getenv|_putenv)$/;
const WIN_DENY_DLL = /^(ws2_32|wininet|winhttp|urlmon|shell32|advapi32|ole32|crypt32|wsock32)\.dll$/i;

function exampleOrSpec(a) { const ex = EXAMPLES.find((e) => e.spec.name === a || e.spec.name === `${a}~` || e.spec.name.replace(/^cw_|~$/g, '') === a); return ex ? ex.spec : JSON.parse(fs.readFileSync(a, 'utf8')); }

/** PE(PE32+) 가져오기 표 읽기 — DLL 이름별 함수 이름 */
function peImports(buf) {
  if (buf.readUInt16LE(0) !== 0x5a4d) throw new Error('MZ 아님');
  const pe = buf.readUInt32LE(0x3c); if (buf.readUInt32LE(pe) !== 0x4550) throw new Error('PE 아님');
  const machine = buf.readUInt16LE(pe + 4), nsec = buf.readUInt16LE(pe + 6), optSize = buf.readUInt16LE(pe + 20), opt = pe + 24, magic = buf.readUInt16LE(opt);
  if (magic !== 0x20b) throw new Error('PE32+ 아님(64비트 Pd용이 아님)');
  const dd = opt + 112, impRva = buf.readUInt32LE(dd + 8), exRva = buf.readUInt32LE(dd);
  const secs = Array.from({ length: nsec }, (_, i) => { const o = opt + optSize + i * 40; return { va: buf.readUInt32LE(o + 12), size: Math.max(buf.readUInt32LE(o + 8), buf.readUInt32LE(o + 16)), raw: buf.readUInt32LE(o + 20) }; });
  const off = (rva) => { const s = secs.find((x) => rva >= x.va && rva < x.va + x.size); if (!s) throw new Error(`RVA ${rva.toString(16)} 밖`); return rva - s.va + s.raw; };
  const cstr = (o) => { let e = o; while (buf[e]) e++; return buf.toString('latin1', o, e); };
  const out = {};
  if (impRva) for (let d = off(impRva); ; d += 20) {
    const oft = buf.readUInt32LE(d), nameRva = buf.readUInt32LE(d + 12), ft = buf.readUInt32LE(d + 16); if (!nameRva) break;
    const dll = cstr(off(nameRva)), list = (out[dll] = []);
    for (let t = off(oft || ft); ; t += 8) { const v = buf.readBigUInt64LE(t); if (!v) break; if (v & (1n << 63n)) list.push(`#${Number(v & 0xffffn)}`); else list.push(cstr(off(Number(v & 0x7fffffffn)) + 2)); }
  }
  const exports = [];
  if (exRva) { const e = off(exRva), n = buf.readUInt32LE(e + 24), names = off(buf.readUInt32LE(e + 32)); for (let i = 0; i < n; i++) exports.push(cstr(off(buf.readUInt32LE(names + i * 4)))); }
  return { machine: machine === 0x8664 ? 'x86_64' : machine.toString(16), imports: out, exports };
}
function checkImports(file, name) {
  const r = peImports(fs.readFileSync(file)), bad = [];
  for (const [dll, fns] of Object.entries(r.imports)) {
    if (WIN_DENY_DLL.test(dll)) bad.push(`${dll}(금지 DLL)`);
    for (const f of fns) { if (WIN_DENY.test(f)) bad.push(`${dll}!${f}`); if (/^pd\.dll$/i.test(dll) && !PD_IMPORTS.includes(f) && !PD_DATA.includes(f)) bad.push(`pd.dll!${f}(허용 Pd API 밖)`); }
  }
  const setup = name ? `${g.cSym(name)}_setup` : null;
  if (setup && !r.exports.includes(setup)) bad.push(`내보낸 ${setup} 없음(Pd가 못 부름)`);
  return { ok: bad.length === 0 && r.machine === 'x86_64', machine: r.machine, imports: r.imports, exports: r.exports, bad };
}

/** pd.com -batch 시험 패치: loadbang → dsp 1 · tabwrite~ 시작 → 1.1초 뒤 soundfiler로 WAV 쓰기 · 끝냄.
 * writesf~는 쓰기 스레드가 따로라 -batch(논리 시간이 순식간에 감)에서 끝내기 전에 못 씀 → 동기인 soundfiler write를 씀(VM 진짜 Pd 0.56.5 -batch로 확인). */
function testPatch(name, args, wav) {
  const w = wav.replace(/\\/g, '/');
  return ['#N canvas 0 50 560 360 12;',
    '#X obj 20 20 loadbang;',
    '#X msg 20 50 \\; pd dsp 1 \\; cwrec bang;',
    '#X obj 20 80 delay 1100;',
    `#X msg 20 110 \\; cwsf write -bytes 4 ${w} cwout \\; pd quit;`,
    '#X obj 250 20 osc~ 220;',
    `#X obj 250 60 ${name}${args ? ` ${args}` : ''};`,
    '#X obj 250 100 tabwrite~ cwout;',
    '#X obj 250 140 r cwrec;',
    '#X obj 20 150 r cwsf;',
    '#X obj 20 180 soundfiler;',
    '#X obj 400 20 array define cwout 48000;',
    '#X connect 0 0 1 0;', '#X connect 0 0 2 0;', '#X connect 2 0 3 0;', '#X connect 4 0 5 0;', '#X connect 5 0 6 0;', '#X connect 7 0 6 0;', '#X connect 8 0 9 0;', ''].join('\n');
}

/** WAV(PCM 16/24/32 · float32) → 첫 채널 Float32Array */
function readWav(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw new Error('WAV 아님');
  let o = 12, fmt = null, data = null;
  while (o + 8 <= buf.length) { const id = buf.toString('latin1', o, o + 4), n = buf.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(o + 8), ch: buf.readUInt16LE(o + 10), sr: buf.readUInt32LE(o + 12), bits: buf.readUInt16LE(o + 22) }; if (id === 'data') data = buf.subarray(o + 8, o + 8 + n); o += 8 + n + (n & 1); }
  if (!fmt || !data) throw new Error('fmt/data 없음');
  const tag = fmt.tag === 0xfffe ? (fmt.bits === 32 ? 3 : 1) : fmt.tag, step = (fmt.bits / 8) * fmt.ch, n = Math.floor(data.length / step), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * step; x[i] = tag === 3 ? data.readFloatLE(p) : fmt.bits === 16 ? data.readInt16LE(p) / 32768 : fmt.bits === 24 ? data.readIntLE(p, 3) / 8388608 : data.readInt32LE(p) / 2147483648; }
  return { sr: fmt.sr, x, fmt };
}
/** 한 주파수 크기(Hann 창 Goertzel 대신 직접 상관) */
function amp(x, sr, hz) { let re = 0, im = 0, wsum = 0; const n = x.length; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)), p = (2 * Math.PI * hz * i) / sr; re += x[i] * w * Math.cos(p); im -= x[i] * w * Math.sin(p); wsum += w; } return (2 * Math.hypot(re, im)) / wsum; }
const db = (v) => 20 * Math.log10(Math.max(v, 1e-12));
function wavCheck(file, exName) {
  const { sr, x: all } = readWav(fs.readFileSync(file)); const x = all.subarray(Math.min(all.length, Math.round(sr * 0.1))); // 앞 0.1초 버림
  let nan = 0, clip = 0, peak = 0, s2 = 0; for (const v of x) { if (!Number.isFinite(v)) { nan++; continue; } peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) >= 1) clip++; s2 += v * v; }
  const rms = Math.sqrt(s2 / (x.length || 1)), verdicts = [];
  verdicts.push({ kind: 'healthy', pass: !nan && !clip && rms > 1e-4, measured: { rms, peak, nan, clip } });
  const ex = EXAMPLES.find((e) => e.spec.name.replace(/^cw_|~$/g, '') === exName || e.spec.name === exName);
  for (const c of ex?.test.spec.checks ?? []) {
    if (c.kind === 'harmonics') { const base = amp(x, sr, c.f0), h = [1, 2, 3, 4, 5].map((k) => db(amp(x, sr, c.f0 * k) / base)); verdicts.push({ kind: 'harmonics', pass: c.present.every((k) => h[k - 1] > c.minDb) && (c.absent ?? []).every((k) => h[k - 1] < c.maxDb), measured: { harmonicsDb: h.map((v) => Math.round(v * 10) / 10) } }); }
    if (c.kind === 'quantized') { const lv = new Set(); let runs = 1; for (let i = 0; i < x.length; i++) { lv.add(x[i]); if (i && x[i] !== x[i - 1]) runs++; } verdicts.push({ kind: 'quantized', pass: lv.size <= c.maxLevels && x.length / runs >= c.minHold && lv.size > 1, measured: { levels: lv.size, meanHold: x.length / runs } }); }
  }
  return { pass: verdicts.every((v) => v.pass), sr, frames: all.length, verdicts };
}

function writeWavF32(file, x, sr) { const b = Buffer.alloc(44 + x.length * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(x.length * 4, 40); for (let i = 0; i < x.length; i++) b.writeFloatLE(x[i], 44 + i * 4); fs.writeFileSync(file, b); }

if (require.main === module) {
  const [cmd, a, b, c, d] = process.argv.slice(2);
  try {
    if (cmd === 'source') { const spec = exampleOrSpec(a); const src = g.generate(spec); const e = g.checkSource(src); if (e.length) throw new Error(e.join('\n')); fs.writeFileSync(b, src); console.log(spec.name); }
    else if (cmd === 'def') { fs.writeFileSync(a, ['LIBRARY pd.dll', 'EXPORTS', ...PD_IMPORTS, ...PD_DATA.map((s) => `${s} DATA`), ''].join('\r\n')); console.log(a); }
    else if (cmd === 'imports') { const r = checkImports(a, b); console.log(JSON.stringify(r)); process.exit(r.ok ? 0 : 1); }
    else if (cmd === 'testpatch') { fs.writeFileSync(c, testPatch(a, b, d)); console.log(c); }
    else if (cmd === 'wavcheck') { const r = wavCheck(a, b); console.log(JSON.stringify(r)); process.exit(r.pass ? 0 : 1); }
    else { console.error('명령: source|def|imports|testpatch|wavcheck'); process.exit(2); }
  } catch (e) { console.error(String(e.message || e)); process.exit(2); }
}
module.exports = { peImports, checkImports, testPatch, readWav, wavCheck, writeWavF32, PD_IMPORTS, PD_DATA };
