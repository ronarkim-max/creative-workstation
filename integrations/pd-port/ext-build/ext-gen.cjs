'use strict';
/**
 * PD-EXT-GEN (PD-MCP-PORT-01 가이드 6E "Custom External Generation") — AI가 새 Pd External을 짓는 길.
 * 흐름: 필요 발견 → search(기존 객체·라이브러리·이미 지은 cw_) → 없으면 generate(템플릿 + AI가 채운 칸만) → check(정적 검사)
 *       → build(격리: 네트워크 없는 namespace · 임시 폴더 · 시간·CPU·메모리·파일 크기 제한) → 기호 검사(nm: 허용 함수만)
 *       → verify(별도 pd-serve 프로세스에서 로드 + dsptest healthy + 의도 명세) → 사람 승인(ext-approve.cjs, TTY에서만) → 사용.
 * 안전 모델(정직하게 — 문서 PD_EXT_GEN_20261125.md 2절): 정적 검사는 1차 거름일 뿐, 실제 방어는 "앱 프로세스 밖 · 격리 프로세스 · 기호 허용 목록".
 * 이 파일은 저장소 안에 쓰지 않는다(작업 폴더 = STORE, 기본 /home/claude/pd-ext-store). 유료 API 없음.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const HERE = __dirname;
const REPO = path.resolve(HERE, '../../..');
const PD_SRC = process.env.PD_SRC || '/home/claude/ext/pure-data_pure-data/src';
const STORE = process.env.PD_EXT_STORE || '/home/claude/pd-ext-store';
const PD_SERVE_EXT = process.env.PD_SERVE_EXT || '/home/claude/pd-native-ext/pd-serve';
const OBJECTS = path.join(HERE, '..', 'objects.json');
const MAX_SRC = 64 * 1024, MAX_BODY = 8 * 1024, MAX_ARRAY_FLOATS = 1 << 20;

// ---------- 1. 이름 규칙·검색 ----------
const NAME_RE = /^cw_[a-z][a-z0-9_]{0,39}~?$/;
function checkName(spec) {
  const n = String(spec.name || ''), sig = spec.kind !== 'control';
  if (!NAME_RE.test(n)) return `이름 '${n}': cw_ + 소문자·숫자·_ (40자 이하)${sig ? ' + ~' : ''}`;
  if (sig !== n.endsWith('~')) return sig ? `신호 External은 ~로 끝나야 함: ${n}` : `제어 External은 ~ 없이: ${n}`;
  return null;
}
const cSym = (n) => n.replace(/~$/, '_tilde');

let dbCache = null;
const db = () => (dbCache ??= JSON.parse(fs.readFileSync(OBJECTS, 'utf8')).objects);
/** 기존 객체(바닐라·Cyclone·ELSE — objects.json) + 이미 지은 cw_ External 검색. 낱말이 많이 맞는 순 */
function search(query, { limit = 8 } = {}) {
  const words = String(query).toLowerCase().split(/[^a-z0-9~가-힣]+/).filter((w) => w.length > 1);
  const score = (hay) => words.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0);
  const objs = db().map((o) => {
    const hay = [o.id, o.category, o.max?.name, o.max?.function, o.max?.dsp, o.pd?.vanilla, o.pd?.cyclone, o.pd?.else, o.pd?.text, o.semantic_diff, o.alternative].filter(Boolean).join(' ').toLowerCase();
    return { score: score(hay), max: o.max?.name, pd: o.pd?.vanilla ?? null, cyclone: o.pd?.cyclone ?? null, else: o.pd?.else ?? null, match: o.match?.level ?? o.match, function: o.max?.function };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
  const built = listBuilt().map((b) => ({ ...b, score: score(`${b.name} ${b.description ?? ''}`.toLowerCase()) })).filter((b) => b.score > 0);
  return { query, objects: objs, externals: built, advice: objs.length ? '먼저 이 객체들로 지을 수 있는지 보라(External은 마지막 길)' : '맞는 기존 객체 없음 — External 후보' };
}

// ---------- 2. 템플릿·생성기 (AI는 칸만 채움) ----------
const KEYWORDS = new Set(['if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'float', 'double', 'int', 'unsigned', 'const', 't_float', 't_sample', 'switch', 'case', 'default']);
const TYPES = new Set(['float', 'double', 'int', 'unsigned', 'const', 't_float', 't_sample']);
const MATH = new Set(('sinf cosf tanf tanhf sinhf coshf asinf acosf atanf atan2f expf exp2f logf log2f log10f powf sqrtf cbrtf fabsf floorf ceilf roundf truncf fmodf fminf fmaxf copysignf hypotf ' +
  'sin cos tan tanh sinh cosh asin acos atan atan2 exp exp2 log log2 log10 pow sqrt cbrt fabs floor ceil round trunc fmod fmin fmax copysign hypot').split(' '));
const MACROS = new Set(['CLIP', 'AT', 'OUT', 'WRAP01', 'CW_PI', 'CW_TWOPI', 'CW_RAND']);
const RESERVED = new Set(['x', 'w', 'sp', 'n', 'cw_i', 'main', 'system']);

function tokens(src) {
  const re = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(\d+\.?\d*(?:[eE][+-]?\d+)?f?|\.\d+(?:[eE][+-]?\d+)?f?)|([A-Za-z_]\w*)|(&&|\|\||==|!=|<=|>=|\+=|-=|\*=|\/=|\+\+|--|<<|>>|[-+*/%<>=!?:;,(){}&|^~])|([\s\S])/g;
  const out = []; let m;
  while ((m = re.exec(src))) { if (m[1]) out.push({ t: 'num', v: m[1] }); else if (m[2]) out.push({ t: 'id', v: m[2] }); else if (m[3]) out.push({ t: 'op', v: m[3] }); else if (m[4]) out.push({ t: 'bad', v: m[4] }); }
  return out;
}
/** AI가 쓴 본문(한 샘플 처리 또는 수 하나 처리) 검사 — 낱말 허용 목록(블랙리스트가 아니라): 아는 이름만 */
function checkBody(body, known, where) {
  const errs = [];
  if (typeof body !== 'string' || !body.trim()) return [`${where}: 본문 없음`];
  if (body.length > MAX_BODY) errs.push(`${where}: ${body.length}자 > ${MAX_BODY}`);
  const tk = tokens(body), locals = new Set(); let decl = false, depth = 0;
  for (let i = 0; i < tk.length; i++) {
    const a = tk[i], prev = tk[i - 1];
    if (a.t === 'bad') { errs.push(`${where}: 허용 안 된 글자 '${a.v}'(문자열·배열 첨자·포인터·전처리는 본문에서 금지 — 배열은 AT(이름, 차례))`); continue; }
    if (a.t === 'op' && a.v === '&') { errs.push(`${where}: 주소 연산 & 금지`); continue; }
    if (a.t === 'op' && a.v === '(') depth++; if (a.t === 'op' && a.v === ')') depth--;
    if (a.t === 'op' && a.v === ';') decl = false;
    if (a.t !== 'id') continue;
    if (TYPES.has(a.v)) { decl = true; continue; }
    const declared = (decl && prev && (TYPES.has(prev.v) || (prev.v === ',' && depth === 0)));
    if (declared) {
      if (a.v.startsWith('__') || RESERVED.has(a.v) || MATH.has(a.v) || MACROS.has(a.v) || KEYWORDS.has(a.v)) errs.push(`${where}: 지역 이름 '${a.v}' 못 씀`);
      if (tk[i + 1]?.v === '(') errs.push(`${where}: 함수 정의 금지('${a.v}')`);
      locals.add(a.v); continue;
    }
    if (KEYWORDS.has(a.v) || MATH.has(a.v) || MACROS.has(a.v) || known.has(a.v) || locals.has(a.v)) continue;
    errs.push(`${where}: 모르는 이름 '${a.v}'(허용: 입출력·변수·상태·배열 이름, math.h 함수, CLIP/AT/OUT/WRAP01/CW_RAND)`);
  }
  if (tk.some((a) => a.v === 'goto')) errs.push(`${where}: goto 금지`);
  return errs;
}

function normSpec(spec) {
  const s = { kind: 'signal', signalIn: 1, signalOut: 1, outlets: 1, params: [], state: [], arrays: [], ...spec };
  s.params = (s.params || []).map((p) => ({ default: 0, ...p })); s.state = (s.state || []).map((p) => ({ init: 0, ...p })); s.arrays = s.arrays || [];
  return s;
}
const fnum = (v) => { const x = Number(v); if (!Number.isFinite(x)) throw new Error(`수가 아님: ${v}`); const t = String(x); return /[.e]/.test(t) ? `${t}f` : `${t}.0f`; };

/** 명세 검사(이름·칸 수·변수 이름·본문) — 거절 이유 목록 */
function checkSpec(spec0) {
  const errs = []; let s;
  try { s = normSpec(spec0); } catch (e) { return [String(e.message)]; }
  const ne = checkName(s); if (ne) errs.push(ne);
  if (!['signal', 'control'].includes(s.kind)) errs.push(`kind: signal|control`);
  const ID = /^[a-z][a-z0-9_]{0,23}$/, seen = new Set();
  for (const [grp, list] of [['params', s.params], ['state', s.state], ['arrays', s.arrays]]) for (const p of list) {
    if (!ID.test(p.name || '')) errs.push(`${grp}: 이름 '${p.name}'(소문자 시작, 24자 이하)`);
    else if (seen.has(p.name) || RESERVED.has(p.name) || MATH.has(p.name) || KEYWORDS.has(p.name) || /^(in|out)\d+$/.test(p.name) || p.name === 'sr' || p.name === 'f') errs.push(`${grp}: '${p.name}' 겹치거나 예약됨`);
    seen.add(p.name);
    try { if (grp === 'params') fnum(p.default); if (grp === 'state') fnum(p.init); } catch (e) { errs.push(`${grp}.${p.name}: ${e.message}`); }
  }
  let floats = 0;
  for (const a of s.arrays) { const z = Number(a.size); if (!Number.isInteger(z) || z < 2 || (z & (z - 1))) errs.push(`arrays.${a.name}: 크기는 2의 거듭제곱`); else floats += z; }
  if (floats > MAX_ARRAY_FLOATS) errs.push(`배열 합 ${floats} > ${MAX_ARRAY_FLOATS}칸`);
  if (s.params.length + s.state.length > 32) errs.push('변수·상태 합 32개 이하');
  const known = new Set(['sr', ...s.params.map((p) => p.name), ...s.state.map((p) => p.name), ...s.arrays.map((p) => p.name)]);
  if (s.kind === 'signal') {
    if (!(s.signalIn >= 1 && s.signalIn <= 8) || !(s.signalOut >= 1 && s.signalOut <= 8)) errs.push('신호 입구 1–8 · 출구 1–8');
    for (let i = 0; i < s.signalIn; i++) known.add(`in${i}`); for (let i = 0; i < s.signalOut; i++) known.add(`out${i}`);
    errs.push(...checkBody(s.perform, known, 'perform'));
  } else {
    if (!(s.outlets >= 1 && s.outlets <= 8)) errs.push('출구 1–8');
    known.add('f'); errs.push(...checkBody(s.onFloat, known, 'onFloat'));
  }
  return errs;
}

const specHash = (s) => crypto.createHash('sha256').update(JSON.stringify(normSpec(s))).digest('hex').slice(0, 12);

/** 명세 → C 글 하나(사람이 읽고 고칠 수 있는 꼴). 본문은 검사를 통과한 것만 들어옴 */
function generate(spec0) {
  const errs = checkSpec(spec0); if (errs.length) { const e = new Error(errs.join('\n')); e.errors = errs; throw e; }
  const s = normSpec(spec0), sym = cSym(s.name), sig = s.kind === 'signal';
  const L = [];
  L.push(`/* ${s.name} — Renat Table PD-EXT-GEN 생성(명세 ${specHash(s)}). ${String(s.description || '').replace(/\*\//g, '')}`,
    ` * 사람이 직접 고쳐도 된다 — 고친 글은 다시 check → build → verify → 승인을 거친다(ext-gen.cjs). Pd API: m_pd.h(BSD-3). */`,
    '#include <math.h>', '#include <string.h>', '#include "m_pd.h"',
    '#ifdef _WIN32', '#define CW_EXPORT __declspec(dllexport)', '#else', '#define CW_EXPORT __attribute__((visibility("default")))', '#endif',
    '#define CW_PI 3.14159265358979f', '#define CW_TWOPI 6.28318530717959f',
    '#define CLIP(v, lo, hi) ((v) < (lo) ? (lo) : ((v) > (hi) ? (hi) : (v)))',
    '#define WRAP01(v) ((v) - floorf(v))',
    '#define CW_RAND() (cw_rand(&x->x_seed))',
    ...s.arrays.map((a) => `#define CW_SIZE_${a.name} ${a.size}`),
    '#define AT(a, i) (x->a_##a[((int)(i)) & (CW_SIZE_##a - 1)])',
    ...(sig ? [] : [`#define OUT(k, v) do { int cw_k = (int)(k); if (cw_k >= 0 && cw_k < ${s.outlets}) outlet_float(x->x_out[cw_k], (t_float)(v)); } while (0)`]),
    '', `static t_class *${sym}_class;`, `typedef struct _${sym} {`, '  t_object x_obj;', '  t_float x_f;', '  t_float x_sr;', '  unsigned int x_seed;',
    ...s.params.map((p) => `  t_float p_${p.name};`), ...s.state.map((p) => `  t_float s_${p.name};`),
    ...(sig ? [] : [`  t_outlet *x_out[${s.outlets}];`, '  t_float x_last;']), ...s.arrays.map((a) => `  t_float a_${a.name}[${a.size}];`),
    `} t_${sym};`, '',
    'static inline t_float cw_rand(unsigned int *z) { *z = *z * 1664525u + 1013904223u; return (t_float)((*z >> 8) & 0xffffff) / 8388607.5f - 1.0f; }', '');
  const loadVars = () => [...s.params.map((p) => `  const t_float ${p.name} = x->p_${p.name};`), ...s.state.map((p) => `  t_float ${p.name} = x->s_${p.name};`)];
  const store = () => s.state.map((p) => `  x->s_${p.name} = ${p.name};`);
  const unused = () => `  (void)sr;${s.params.map((p) => ` (void)${p.name};`).join('')}`;
  if (sig) {
    const NI = s.signalIn, NO = s.signalOut;
    L.push(`static t_int *${sym}_perform(t_int *w) {`, `  t_${sym} *x = (t_${sym} *)(w[1]);`, '  int n = (int)(w[2]);',
      ...Array.from({ length: NI }, (_, i) => `  t_sample *cw_in${i} = (t_sample *)(w[${3 + i}]);`),
      ...Array.from({ length: NO }, (_, i) => `  t_sample *cw_out${i} = (t_sample *)(w[${3 + NI + i}]);`),
      '  const t_float sr = x->x_sr;', ...loadVars(), unused(),
      '  for (int cw_i = 0; cw_i < n; cw_i++) {',
      ...Array.from({ length: NI }, (_, i) => `    const t_float in${i} = cw_in${i}[cw_i];`), // 입력을 다 읽은 뒤에 쓴다(Pd는 입출력 버퍼를 같이 쓸 수 있음)
      `    t_float ${Array.from({ length: NO }, (_, i) => `out${i} = 0`).join(', ')};`,
      '    { /* ---- AI·사람이 쓴 한 샘플 본문 ---- */', ...String(s.perform).split('\n').map((l) => `      ${l}`), '    }',
      ...Array.from({ length: NO }, (_, i) => `    cw_out${i}[cw_i] = out${i};`),
      '  }', ...store(), `  return (w + ${3 + NI + NO});`, '}', '',
      `static void ${sym}_dsp(t_${sym} *x, t_signal **sp) {`, '  x->x_sr = sp[0]->s_sr;',
      `  dsp_add(${sym}_perform, ${2 + NI + NO}, x, (t_int)sp[0]->s_n${Array.from({ length: NI + NO }, (_, i) => `, sp[${i}]->s_vec`).join('')});`, '}', '');
  } else {
    L.push(`static void ${sym}_float(t_${sym} *x, t_floatarg cw_f) {`, '  const t_float f = cw_f; x->x_last = cw_f;', '  const t_float sr = x->x_sr;', ...loadVars(), unused(), '  (void)f;',
      '  { /* ---- AI·사람이 쓴 수 하나 본문 ---- */', ...String(s.onFloat).split('\n').map((l) => `    ${l}`), '  }', ...store(), '}',
      `static void ${sym}_bang(t_${sym} *x) { ${sym}_float(x, x->x_last); }`, '');
  }
  for (const p of s.params) L.push(`static void ${sym}_set_${p.name}(t_${sym} *x, t_floatarg v) { x->p_${p.name} = v; }`);
  L.push(`static void ${sym}_clear(t_${sym} *x) {${s.state.map((p) => ` x->s_${p.name} = ${fnum(p.init)};`).join('')}${s.arrays.map((a) => ` memset(x->a_${a.name}, 0, sizeof(x->a_${a.name}));`).join('')} }`, '',
    `static void *${sym}_new(t_symbol *cw_s, int argc, t_atom *argv) {`, `  t_${sym} *x = (t_${sym} *)pd_new(${sym}_class);`, '  (void)cw_s;', '  x->x_sr = sys_getsr(); x->x_seed = 12345u;',
    ...s.params.map((p, i) => `  x->p_${p.name} = (argc > ${i}) ? atom_getfloatarg(${i}, argc, argv) : ${fnum(p.default)};`),
    `  ${sym}_clear(x);`);
  if (sig) L.push(...Array.from({ length: s.signalIn - 1 }, () => '  inlet_new(&x->x_obj, &x->x_obj.ob_pd, &s_signal, &s_signal);'));
  L.push(...s.params.map((p) => `  floatinlet_new(&x->x_obj, &x->p_${p.name});`));
  if (sig) L.push(...Array.from({ length: s.signalOut }, () => '  outlet_new(&x->x_obj, &s_signal);'));
  else L.push(...Array.from({ length: s.outlets }, (_, i) => `  x->x_out[${i}] = outlet_new(&x->x_obj, &s_float);`), '  x->x_last = 0;');
  L.push('  return (x);', '}', '',
    `CW_EXPORT void ${sym}_setup(void) {`,
    `  ${sym}_class = class_new(gensym("${s.name}"), (t_newmethod)${sym}_new, 0, sizeof(t_${sym}), CLASS_DEFAULT, A_GIMME, 0);`,
    ...(sig ? [`  CLASS_MAINSIGNALIN(${sym}_class, t_${sym}, x_f);`, `  class_addmethod(${sym}_class, (t_method)${sym}_dsp, gensym("dsp"), A_CANT, 0);`]
      : [`  class_addfloat(${sym}_class, (t_method)${sym}_float);`, `  class_addbang(${sym}_class, (t_method)${sym}_bang);`]),
    ...s.params.map((p) => `  class_addmethod(${sym}_class, (t_method)${sym}_set_${p.name}, gensym("${p.name}"), A_FLOAT, 0);`),
    `  class_addmethod(${sym}_class, (t_method)${sym}_clear, gensym("clear"), 0);`, '}', '');
  return L.join('\n');
}

// ---------- 3. C 글 전체 정적 검사(생성 글이든 사람이 고친 글이든) ----------
const ALLOWED_INCLUDES = new Set(['m_pd.h', 'math.h', 'string.h', 'stdint.h', 'float.h', 'stddef.h', 'limits.h']);
const BANNED = ['system', 'popen', 'fork', 'vfork', 'clone', 'exec\\w*', 'posix_spawn\\w*', 'fopen', 'freopen', 'open', 'openat', 'creat', 'socket', 'connect', 'bind', 'listen', 'accept', 'send\\w*', 'recv\\w*',
  'dlopen', 'dlsym', 'LoadLibrary\\w*', 'GetProcAddress', 'CreateProcess\\w*', 'ShellExecute\\w*', 'WinExec', 'syscall', 'mmap', 'mprotect', 'VirtualAlloc\\w*', 'VirtualProtect',
  'asm', '__asm__', '__asm', 'getenv', 'putenv', 'setenv', 'unlink', 'remove', 'rename', 'chmod', 'kill', 'signal', 'sigaction', 'setjmp', 'longjmp', 'ptrace', 'malloc', 'calloc', 'realloc', 'free', 'alloca',
  'sys_\\w*(?<!sys_getsr)', 'binbuf_\\w*', 'glob_\\w*', 'canvas_\\w*', 'pd_typedmess', 'typedmess', 'sys_vgui', 'pdgui_\\w*', 'goto'];
const BANNED_RE = new RegExp(`\\b(?:${BANNED.join('|')})\\b`);
function checkSource(src) {
  const errs = [];
  if (typeof src !== 'string') return ['C 글 없음'];
  if (Buffer.byteLength(src) > MAX_SRC) errs.push(`크기 ${Buffer.byteLength(src)} > ${MAX_SRC}바이트`);
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
  const code = noComments.replace(/"(?:[^"\\\n]|\\.)*"/g, '""'); // 문자열 안 낱말은 이름이 아님(gensym 글)
  noComments.split('\n').forEach((line, i) => {
    const t = line.trim(); if (!t.startsWith('#')) return;
    const inc = /^#\s*include\s*([<"])([^>"]+)[>"]\s*$/.exec(t);
    if (inc) { if (!ALLOWED_INCLUDES.has(inc[2])) errs.push(`${i + 1}줄: 허용 안 된 헤더 ${inc[2]}(허용: ${[...ALLOWED_INCLUDES].join(' ')})`); return; }
    if (/^#\s*(define|ifdef|ifndef|if|else|elif|endif|undef)\b/.test(t)) return;
    errs.push(`${i + 1}줄: 전처리 '${t.slice(0, 40)}' 금지(#include·#define·#if만)`);
  });
  const raw = noComments.split('\n');
  code.split('\n').forEach((line, i) => {
    const m = BANNED_RE.exec(line); if (m) errs.push(`${i + 1}줄: 금지 이름 '${m[0]}'(프로세스·파일·네트워크·동적 로드·메모리 권한·Pd 내부)`);
    if (/\(\s*(?:void|char|int|long|unsigned|uintptr_t|intptr_t)\s*\*+\s*\)\s*(?:0x|\d)/.test(line)) errs.push(`${i + 1}줄: 수 → 포인터 변환 금지`);
    if (/\*\s*\(\s*\(?[\w\s]*\*+\s*\)?\s*[\w>-]+\s*[+-]/.test(line)) errs.push(`${i + 1}줄: 포인터 산술로 읽기·쓰기 의심(*(p + k))`);
    if (/\b\w+\s*\+=\s*\d+\s*;/.test(line) && /\*\s*\w+\s*\+=/.test(line)) errs.push(`${i + 1}줄: 포인터 이동 의심`);
    if (/\b__attribute__\b/.test(line) && !/^#\s*define CW_EXPORT __attribute__\(\(visibility\("default"\)\)\)\s*$/.test((raw[i] ?? '').trim())) errs.push(`${i + 1}줄: __attribute__ 금지(visibility 빼고)`);
    if (/__declspec/.test(line) && !/__declspec\(dllexport\)/.test(line)) errs.push(`${i + 1}줄: __declspec 금지(dllexport 빼고)`);
  });
  return errs;
}

// ---------- 4. 격리 빌드 ----------
/** 쓸 수 있는 격리 도구(VM에 이미 있는 것만): unshare(사용자+네트워크 namespace) · prlimit · timeout */
const which = (b) => spawnSync('sh', ['-c', `command -v ${b}`]).status === 0;
function sandboxPrefix({ seconds = 30, cpu = 20, memMB = 1024, fsizeMB = 32 } = {}) {
  const pre = ['env', '-i', 'PATH=/usr/bin:/bin', 'LANG=C', ...(seconds > 0 ? ['timeout', '-s', 'KILL', String(seconds)] : [])];
  const net = which('unshare') && spawnSync('unshare', ['-rn', 'true']).status === 0;
  if (net) pre.push('unshare', '-rn'); // 새 네트워크 namespace = lo만(밖으로 못 나감)
  pre.push('prlimit', ...(cpu > 0 ? [`--cpu=${cpu}`] : []), `--as=${memMB * 1024 * 1024}`, `--fsize=${fsizeMB * 1024 * 1024}`, '--core=0', '--nofile=64');
  return { pre, isolation: { network: net ? 'none(unshare -rn)' : '격리 못 함(unshare 없음)', timeoutS: seconds, cpuS: cpu, memMB, fsizeMB } };
}
/** 허용 기호(빌드된 .so가 밖에서 부르는 것) — Pd API 중 External에 필요한 것 + libm + memset/memcpy */
const ALLOWED_SYMBOLS = new Set(['class_new', 'class_addmethod', 'class_domainsignalin', 'class_addbang', 'class_addfloat', 'class_doaddfloat', 'gensym', 'pd_new', 'outlet_new', 'outlet_float', 'inlet_new', 'floatinlet_new',
  'dsp_add', 'atom_getfloatarg', 'sys_getsr', 'post', 'pd_error', 's_signal', 's_float', 's_bang', 'memset', 'memcpy', 'memmove', '__stack_chk_fail', '__memset_chk', '__memcpy_chk',
  ...[...MATH], ...[...MATH].map((m) => `__${m}_finite`)]);
function symbolsOf(so) {
  const r = spawnSync('nm', ['-D', '--undefined-only', so], { encoding: 'utf8' });
  if (r.status !== 0) return { error: r.stderr };
  const syms = r.stdout.split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => p.length >= 2 && p[0] !== 'w').map((p) => p[1].replace(/@.*$/, ''));
  return { syms, bad: syms.filter((s) => !ALLOWED_SYMBOLS.has(s)) };
}

function workDir(name, hash) { const d = path.join(STORE, name, hash); fs.mkdirSync(path.join(d, 'lib'), { recursive: true }); return d; }

/** 짓기: dryRun(기본)이면 생성·정적 검사·계획만. 아니면 격리 gcc → .pd_linux → 기호 검사 */
function build(input, { dryRun = true, timeoutS = 30 } = {}) {
  const t0 = Date.now();
  const spec = input.spec ? normSpec(input.spec) : null, name = spec?.name ?? input.name;
  if (!spec && !input.source) return { ok: false, phase: 'input', errors: ['spec 또는 source(+name) 필요'] };
  if (!spec) { const ne = checkName({ name, kind: input.kind ?? (String(name).endsWith('~') ? 'signal' : 'control') }); if (ne) return { ok: false, phase: 'name', errors: [ne] }; }
  let src;
  if (spec) { try { src = generate(spec); } catch (e) { return { ok: false, phase: 'spec', errors: e.errors ?? [String(e.message)] }; } } else src = String(input.source);
  const serrs = checkSource(src); if (serrs.length) return { ok: false, phase: 'static', errors: serrs };
  const hash = crypto.createHash('sha256').update(src).digest('hex').slice(0, 16);
  const collide = collision(name, hash); if (collide) return { ok: false, phase: 'name', errors: [collide] };
  const sb = sandboxPrefix({ seconds: timeoutS });
  const plan = { name, hash, bytes: Buffer.byteLength(src), compiler: 'gcc -std=c99 -O2 -fPIC -shared', isolation: sb.isolation, out: `${name}.pd_linux` };
  if (dryRun) return { ok: true, dryRun: true, phase: 'planned', plan, source: src, ms: Date.now() - t0 };
  const dir = workDir(name, hash), tmp = fs.mkdtempSync(path.join(STORE, '.b-'));
  try {
    fs.mkdirSync(path.join(tmp, 'inc')); fs.copyFileSync(path.join(PD_SRC, 'm_pd.h'), path.join(tmp, 'inc', 'm_pd.h')); // 헤더는 m_pd.h 하나만 보임(+ 시스템 libc 헤더)
    const cfile = path.join(tmp, `${cSym(name)}.c`); fs.writeFileSync(cfile, src);
    const out = path.join(tmp, `${name}.pd_linux`);
    const args = [...sb.pre, 'gcc', '-std=c99', '-O2', '-fPIC', '-shared', '-fno-common', '-Wall', '-Werror=implicit-function-declaration', '-Werror=int-conversion', '-Werror=incompatible-pointer-types',
      '-I', path.join(tmp, 'inc'), '-o', out, cfile, '-lm'];
    const r = spawnSync(args[0], args.slice(1), { cwd: tmp, encoding: 'utf8', timeout: (timeoutS + 5) * 1000 });
    const log = (r.stdout + r.stderr).replace(new RegExp(tmp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '.').slice(-4000);
    if (r.status !== 0 || !fs.existsSync(out)) return { ok: false, phase: 'compile', errors: [r.signal ? `빌드 강제 끝(${r.signal} — 시간 제한)` : `gcc 실패(${r.status})`], log, plan };
    const sy = symbolsOf(out);
    if (sy.error || sy.bad.length) return { ok: false, phase: 'symbols', errors: sy.error ? [sy.error] : [`허용 안 된 바깥 기호: ${sy.bad.join(', ')}`], plan };
    fs.writeFileSync(path.join(dir, `${cSym(name)}.c`), src); fs.copyFileSync(out, path.join(dir, 'lib', `${name}.pd_linux`));
    if (spec) fs.writeFileSync(path.join(dir, 'spec.json'), JSON.stringify(spec, null, 1));
    const meta = { name, hash, kind: spec?.kind ?? input.kind ?? null, description: spec?.description ?? input.description ?? '', builtAt: new Date().toISOString(), symbols: sy.syms, warnings: log.trim() ? log : '', status: 'built' };
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 1));
    return { ok: true, phase: 'built', name, hash, dir, symbols: sy.syms.length, warnings: log.trim() ? log.split('\n').length : 0, plan, ms: Date.now() - t0 };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** 이름 충돌: 바닐라·Cyclone·ELSE·Max 이름(objects.json) · 이미 승인된 다른 글의 같은 이름 */
function collision(name, hash) {
  for (const o of db()) for (const v of [o.pd?.vanilla, o.pd?.cyclone, o.pd?.else, o.max?.name]) if (v && (v === name || String(v).split('/').pop() === name)) return `이름 ${name}이 기존 객체 ${v}와 같음`;
  for (const b of listBuilt()) if (b.name === name && b.hash !== hash && b.status === 'approved') return `${name}은 이미 승인된 다른 글(${b.hash})이 있음 — 새 이름(예 ${name.replace(/~?$/, (t) => `_2${t}`)})을 쓰거나 사람이 그 승인을 거두어야 함`;
  return null;
}
function listBuilt() {
  if (!fs.existsSync(STORE)) return [];
  const out = [];
  for (const n of fs.readdirSync(STORE)) { if (n.startsWith('.')) continue; const nd = path.join(STORE, n); if (!fs.statSync(nd).isDirectory()) continue;
    for (const h of fs.readdirSync(nd)) { const m = path.join(nd, h, 'meta.json'); if (fs.existsSync(m)) { const meta = JSON.parse(fs.readFileSync(m, 'utf8')); out.push({ name: meta.name, hash: meta.hash, status: approvalOf(meta.name, meta.hash) ? 'approved' : meta.status, description: meta.description, verified: meta.verified?.pass ?? null }); } } }
  return out;
}

// ---------- 5. 로드·검증(별도 pd-serve 프로세스) ----------
/** 격리 pd-serve 실행 글(셸): 그 External 폴더(lib)만 보이는 cwd에서, 네트워크 없이, CPU·시간·메모리 제한, 파일 쓰기 0 */
function sandboxServe(dir, { seconds = 20, cpu = 10, memMB = 1024, libDir = path.join(dir, 'lib') } = {}) {
  if (!fs.existsSync(PD_SERVE_EXT)) throw new Error(`External을 받는 pd-serve 없음: ${PD_SERVE_EXT} — OUT=/home/claude/pd-native-ext PD_SERVE_DLOPEN=1 bash engine/puredata-lite/build-serve.sh`);
  const sb = sandboxPrefix({ seconds, cpu, memMB, fsizeMB: 0 });
  const sh = path.join(dir, 'run-pd-serve.sh');
  fs.writeFileSync(sh, `#!/bin/sh\n# PD-EXT-GEN: 이 External만 보이는 격리 pd-serve(앱 프로세스 아님)\ncd '${libDir}' || exit 9\nexec ${sb.pre.map((a) => `'${a}'`).join(' ')} '${PD_SERVE_EXT}' "$@"\n`, { mode: 0o755 });
  return { sh, isolation: sb.isolation };
}

/** 검증: 시험 패치(FUDI)를 그 External과 함께 격리 pd-serve에서 그려 dsptest 검사(healthy 늘 + 의도 명세) */
function verify(name, hash, test, { seconds = 20, cpu = 10 } = {}) {
  const t0 = Date.now(), dir = path.join(STORE, name, hash);
  if (!fs.existsSync(path.join(dir, 'lib', `${name}.pd_linux`))) return { ok: false, phase: 'verify', errors: [`지은 것 없음: ${name}@${hash}(pd_ext_build 먼저)`] };
  const { sh, isolation } = sandboxServe(dir, { seconds, cpu });
  const load = loadCheck(sh, name, seconds);
  if (!load.ok) { const out = { ok: false, pass: false, phase: 'load', errors: load.errors, isolation, ms: Date.now() - t0 }; saveVerified(dir, out, test); return out; }
  const spec = { ...test.spec, checks: [...(test.spec?.checks ?? []), ...((test.spec?.checks ?? []).some((c) => c.kind === 'healthy') ? [] : [{ kind: 'healthy' }])] };
  const r = spawnSync(process.execPath, [path.join(REPO, 'app', 'tools', 'pd-dsptest', 'cli.ts'), 'verify-stdin'], {
    input: JSON.stringify({ patch: test.patch, spec, native: true }), encoding: 'utf8', cwd: path.join(REPO, 'app'), timeout: (seconds + 15) * 1000,
    env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'PD_DSPTEST_HOST')), PD_SERVE: sh, NODE_NO_WARNINGS: '1' } });
  let res = null; try { res = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { /* 아래 */ }
  let failText = r.stderr ?? ''
  if (res && !Array.isArray(res.verdicts)) { failText += `\n${typeof res.error === 'string' ? res.error : JSON.stringify(res.error ?? '')}`; res = null } // PD-FIX-04: verify-stdin은 실패면 {pass:false,error}(판정 없음) — 끊김·실패 길로
  const st = Number((/status: (\d+)/.exec(failText) ?? [])[1]), sigName = (/signal: '(\w+)'/.exec(failText) ?? [])[1];
  const why = { 124: '시간 제한', 137: '시간 제한(KILL)', 152: 'CPU 제한(SIGXCPU)', 136: '충돌(SIGFPE)', 139: '충돌(SIGSEGV)', 134: '충돌(SIGABRT)', 135: '충돌(SIGBUS)' }[st] ?? (sigName === 'SIGKILL' ? 'CPU·시간 제한(SIGKILL)' : sigName === 'SIGXCPU' ? 'CPU 제한(SIGXCPU)' : sigName ? `충돌(${sigName})` : null);
  const killed = why ? [why] : r.signal ? [r.signal] : null;
  const out = res ? { ok: true, pass: !!res.pass && res.run?.engine === 'native', engine: res.run?.engine, verdicts: res.verdicts.map((v) => ({ kind: v.kind, pass: v.pass, reason: v.reason, measured: v.measured })), log: (res.run?.log ?? '').slice(-1500) }
    : { ok: false, pass: false, phase: 'run', errors: [killed ? `격리 pd-serve가 끊김(${killed[0]}) — 앱 프로세스는 영향 없음` : `실행 실패: ${(failText || '').slice(-600)}`] };
  if (res && res.run?.engine !== 'native') { out.pass = false; out.errors = ['External을 받는 네이티브 엔진에서 돌지 않음']; }
  out.load = load.object; out.isolation = isolation; out.ms = Date.now() - t0;
  saveVerified(dir, out, test);
  return out;
}
function saveVerified(dir, out, test) {
  const mp = path.join(dir, 'meta.json'), meta = JSON.parse(fs.readFileSync(mp, 'utf8'));
  meta.verified = { pass: out.pass, at: new Date().toISOString(), test, verdicts: out.verdicts ?? null, errors: out.errors ?? null }; meta.status = out.pass ? 'verified' : 'verify-failed';
  fs.writeFileSync(mp, JSON.stringify(meta, null, 1));
}
const req = (c, b) => { const x = Buffer.from(b); return Buffer.concat([Buffer.from(`${c} ${x.length}\n`), x]); };
/** 로드 시험(격리 pd-serve 따로): 상자 하나 만들어 Pd가 그 class를 받았는지(ok·입출구) + 로그 */
function loadCheck(sh, name, seconds) {
  const r = spawnSync(sh, [], { input: Buffer.concat([req('FUDI', `obj 10 10 ${name};`) /* 맨 위는 평평한 글(엔진이 __send pd-canvas를 막음) */, req('GRAPH', ''), req('LOG', ''), req('QUIT', '')]), timeout: (seconds + 5) * 1000 });
  const txt = (r.stdout ?? Buffer.alloc(0)).toString('utf8');
  const m = /\{"canvas".*?\]\}/s.exec(txt);
  if (r.status !== 0 || !m) return { ok: false, errors: [`로드 시험 프로세스 끝남(${r.signal ?? r.status}) — 앱 프로세스 영향 없음`] };
  const o = JSON.parse(m[0]).objects[0];
  if (!o || !o.ok || o.cls !== name) return { ok: false, errors: [`Pd가 ${name}을 못 만듦: ${txt.slice(m.index + m[0].length).replace(/OK \d+\n/g, ' ').trim().slice(0, 400)}`] };
  return { ok: true, object: { cls: o.cls, in: o.in, out: o.out, sigin: o.sigin, sigout: o.sigout } };
}

// ---------- 6. 승인(사람만) ----------
const APPROVALS = () => path.join(STORE, 'approvals.json');
function readApprovals() { try { return JSON.parse(fs.readFileSync(APPROVALS(), 'utf8')); } catch { return { approved: [] }; } }
function approvalOf(name, hash) { return readApprovals().approved.find((a) => a.name === name && a.hash === hash) ?? null; }
/** AI 쪽(MCP)에서 부르는 것: 상태만 보고 승인 요청 글을 만든다. 승인 자체는 하지 않는다 */
function approvalStatus(name, hash) {
  const dir = path.join(STORE, name, hash), mp = path.join(dir, 'meta.json');
  if (!fs.existsSync(mp)) return { ok: false, errors: ['지은 것 없음'] };
  const meta = JSON.parse(fs.readFileSync(mp, 'utf8')), ap = approvalOf(name, hash);
  if (ap) return { ok: true, status: 'approved', by: ap.by, at: ap.at, use: usageInfo(name, hash) };
  if (!meta.verified?.pass) return { ok: false, status: meta.status, errors: ['검증(pd_ext_verify) 통과 전에는 승인 요청도 안 됨'] };
  meta.status = 'awaiting-approval'; meta.requestedAt = new Date().toISOString(); fs.writeFileSync(mp, JSON.stringify(meta, null, 1));
  return { ok: true, status: 'awaiting-approval', human: `사람이 터미널에서: node integrations/pd-port/ext-build/ext-approve.cjs ${name} ${hash}  (C 글을 보여 주고 이름을 다시 쳐야 승인 — AI 도구로는 승인 안 됨)`,
    review: { source: path.join(dir, `${cSym(name)}.c`), verdicts: meta.verified.verdicts, symbols: meta.symbols } };
}
/** 사람 승인 기록 — ext-approve.cjs(TTY)만 부름 */
function recordApproval(name, hash, by) {
  const a = readApprovals(); a.approved = a.approved.filter((x) => x.name !== name); a.approved.push({ name, hash, by, at: new Date().toISOString() });
  fs.mkdirSync(STORE, { recursive: true }); fs.writeFileSync(APPROVALS(), JSON.stringify(a, null, 1));
  const ad = path.join(STORE, 'approved'); fs.mkdirSync(ad, { recursive: true });
  fs.copyFileSync(path.join(STORE, name, hash, 'lib', `${name}.pd_linux`), path.join(ad, `${name}.pd_linux`));
}
function revokeApproval(name) { const a = readApprovals(); a.approved = a.approved.filter((x) => x.name !== name); fs.writeFileSync(APPROVALS(), JSON.stringify(a, null, 1)); fs.rmSync(path.join(STORE, 'approved', `${name}.pd_linux`), { force: true }); }
/** 승인된 것만 모인 폴더 — 쓰는 pd-serve는 이 폴더를 cwd로(격리 실행 글 그대로) */
function usageInfo(name, hash) { return approvalOf(name, hash) ? { dir: path.join(STORE, 'approved'), object: name, note: '쓰는 pd-serve도 격리 실행 글(run-pd-serve.sh 꼴)로 — 앱 안 wasm에는 아직 못 넣음(문서 4절: 승인 후 엔진 재빌드)' } : null; }

/** 승인된 것만 있는 폴더(STORE/approved)에서 오래 켜 두는 격리 pd-serve(시간·CPU 제한 없음 — 조작 주인이므로, 네트워크 없음·파일 쓰기 0·메모리 제한은 그대로) */
function sandboxServeApproved() {
  const ad = path.join(STORE, 'approved'); fs.mkdirSync(ad, { recursive: true });
  return sandboxServe(STORE, { seconds: 0, cpu: 0, memMB: 2048, libDir: ad }).sh;
}

module.exports = { sandboxServeApproved, search, checkSpec, checkBody, checkSource, generate, build, verify, approvalStatus, approvalOf, recordApproval, revokeApproval, listBuilt, sandboxPrefix, sandboxServe, symbolsOf, specHash, cSym, STORE, PD_SERVE_EXT, ALLOWED_SYMBOLS, ALLOWED_INCLUDES };
