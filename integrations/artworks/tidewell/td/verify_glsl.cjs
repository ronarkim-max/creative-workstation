'use strict';
/**
 * ART-TIDEWELL-01 GLSL VM 검증(TD-PRO-01): build_tidewell_td.py의 세 GLSL 본문(TIDEWELL_GLSL 커스틱 · TIDEWELL_GLARE_GLSL 글레어 ·
 * TIDEWELL_GRADE_GLSL 마무리 — TD GLSL TOP에 들어가는 바로 그 글)을 브라우저 WebGL2(GLSL ES 3.00, 헤드리스 Chromium + SwiftShader)로
 * 컴파일하고, TD와 같은 차례(커스틱 ↔ 피드백 → 글레어(1/4 크기 · 밉맵) → 마무리)로 프레임마다 실제로 돌려 PNG로 남긴다.
 * 셰이더 값은 빌드 글의 장별 모습 표(CHAPTER_LOOKS)를 같은 섞기 글(LOOK_CODE — 파이썬으로 그 글만 실행)로 월드 박마다 계산한다.
 * 진짜 TouchDesigner가 아니다: TD 겉(sTD2DInputs·vUV·TDOutputSwizzle)은 같은 뜻의 WebGL 겉으로 바꿔 끼운다. PoST도 TD에만 있다 —
 * --luts <폴더>를 주면 그 장의 'lut' 파일(.cube)을 lut_mix만큼 얹어 'PoST LUT 단계'를 흉내 낸다(PoST 자체의 레벨·커브·AA는 없음).
 *
 *   node integrations/artworks/tidewell/td/verify_glsl.cjs <출력 폴더> [입력 그림.png | 장별 그림 폴더(tidewell_ch<N>_*.png)] [--luts <폴더>]
 *   환경: CW_PW_CHROMIUM(헤드리스 셸 경로) · CW_PLAYWRIGHT(playwright-core 위치, 없으면 app/node_modules)
 * 출력: <폴더>/tidewell_<이름>.png · sheet 순서(report.json runs) · report.json(장별 평균 밝기·소리/손잡이 비교·장 사이 차이·프레임 시간)
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const BUILD = path.join(__dirname, 'build_tidewell_td.py');

/** 빌드 글에서 문자열·표만 꺼내고(파이썬 ast — TD 글은 실행하지 않음) LOOK_CODE만 실행해 마디마다 섞인 값 계산 */
function fromBuild(bars) {
  const code = [
    'import ast, json, sys',
    't = ast.parse(open(sys.argv[1], encoding="utf-8").read())',
    'v = {}',
    'for n in t.body:',
    '    if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", None) in ("TIDEWELL_GLSL", "TIDEWELL_GLARE_GLSL", "TIDEWELL_GRADE_GLSL", "LOOK_CODE", "CHAPTER_COLUMNS", "CHAPTER_LOOKS"):',
    '        v[n.targets[0].id] = ast.literal_eval(n.value)',
    'g = {}',
    'exec(v["LOOK_CODE"], g)',
    'rows = [{k: (float(x) if isinstance(x, (int, float)) else x) for k, x in zip(v["CHAPTER_COLUMNS"], r)} for r in v["CHAPTER_LOOKS"]]',
    'bars = json.loads(sys.argv[2])',
    'print(json.dumps({"glsl": v["TIDEWELL_GLSL"], "glare": v["TIDEWELL_GLARE_GLSL"], "grade": v["TIDEWELL_GRADE_GLSL"], "looks": [g["look_at"](rows, b) for b in bars]}))',
  ].join('\n');
  return JSON.parse(execFileSync('python3', ['-I', '-c', code, BUILD, JSON.stringify(bars)], { encoding: 'utf8', maxBuffer: 1 << 24 }));
}

const W = 640, H = 360;
// 진짜 Blender 렌더 대신: 소금 동굴 벽(어두운 결) + 가운데 결정 다발(면마다 밝기 다른 쐐기) + 바닥 염수 띠
const STANDIN = `
float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
vec4 standin(vec2 uv){
  vec2 p=(uv-0.5)*vec2(${W / H},1.0);
  float wall=0.0; float a=0.5; vec2 q=p*3.0; for(int i=0;i<5;i++){ wall+=a*vn(q); q*=2.1; a*=0.5; }
  vec3 col=vec3(0.035,0.045,0.05)+wall*vec3(0.05,0.055,0.06);
  vec2 c=p-vec2(0.0,-0.12); float ang=atan(c.y,c.x); float r=length(c);
  for(int k=0;k<9;k++){ float fk=float(k); float a0=0.35+fk*0.27; float len=0.18+0.22*hh(vec2(fk,3.0));
    float d=abs(ang-a0); float wdt=0.05*(1.0-r/len);
    if(d<wdt && r<len && c.y>-0.02){ float facet=step(0.0,ang-a0); col=mix(col, vec3(0.55,0.68,0.75)*(0.5+0.5*facet)*(1.2-r/len), 0.85); } }
  float brine=smoothstep(-0.20,-0.24,p.y); col=mix(col, vec3(0.03,0.08,0.09)+0.04*vn(p*vec2(20.0,4.0)), brine);
  return vec4(col,1.0);
}`;

const head = (inputs) => `#version 300 es
precision highp float;
${Array.from({ length: inputs }, (_, i) => `uniform sampler2D uIn${i};\n#define TW_IN${i}(uv) texture(uIn${i}, (uv))`).join('\n')}
in vec2 vUV; out vec4 fragColor;
`;
const frag = (core, entry, inputs) => `${head(inputs)}${core}\nvoid main(){ fragColor = ${entry}(vUV); }`;
const FRAG_STANDIN = `${head(0)}${STANDIN}\nvoid main(){ fragColor = standin(vUV); }`;
const FRAG_LUT = `${head(1)}uniform highp sampler3D uLut; uniform float uMix; uniform float uN;
void main(){ vec3 c = TW_IN0(vUV).rgb; vec3 q = (c * (uN - 1.0) + 0.5) / uN; fragColor = vec4(mix(c, texture(uLut, q).rgb, uMix), 1.0); }`;
const VERT = `#version 300 es
in vec2 aPos; out vec2 vUV; void main(){ vUV = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;

/** .cube(Adobe/Resolve 3D LUT) → { n, data: Uint8Array RGBA(빨강이 가장 빨리 바뀜) } — 숫자만 읽음 */
function readCube(file) {
  let n = 0; const vals = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const m = /^LUT_3D_SIZE\s+(\d+)/i.exec(s);
    if (m) { n = Number(m[1]); continue; }
    if (/^[A-Za-z_]/.test(s)) continue;
    const p = s.split(/\s+/).map(Number);
    if (p.length >= 3 && p.every(Number.isFinite)) vals.push(p[0], p[1], p[2]);
  }
  if (!n || vals.length !== n * n * n * 3) throw new Error(`bad .cube ${file}: size ${n}, ${vals.length / 3} entries`);
  const data = new Uint8Array(n * n * n * 4);
  for (let i = 0; i < n * n * n; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.max(0, Math.min(255, Math.round(vals[i * 3 + k] * 255))); data[i * 4 + 3] = 255; }
  return { n, data: Array.from(data) };
}

/** 브라우저 안에서 도는 부분: 컴파일 · 커스틱↔피드백 · 글레어 · 마무리 · (LUT) · 읽기 */
async function pageMain({ VERT, FRAG_STANDIN, FRAG_TW, FRAG_GLARE, FRAG_GRADE, FRAG_LUT, W, H, runs, inputs, luts }) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl) return { error: 'no webgl2' };
  if (!gl.getExtension('EXT_color_buffer_float')) return { error: 'no float buffers' };
  const compile = (type, src, label) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${label}: ${gl.getShaderInfoLog(s)}`); return s; };
  const program = (frag, label) => { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT, label)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag, label)); gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${label}: ${gl.getProgramInfoLog(p)}`); return p; };
  let P;
  try { P = { stand: program(FRAG_STANDIN, 'standin'), tw: program(FRAG_TW, 'tidewell'), glare: program(FRAG_GLARE, 'glare'), grade: program(FRAG_GRADE, 'grade'), lut: program(FRAG_LUT, 'lut') }; } catch (e) { return { error: String(e.message || e) }; }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const target = (w, h, mip, fmt = gl.RGBA16F, type = gl.HALF_FLOAT) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, type, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
  const loadImage = async (url) => {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(img, 0, 0, W, H);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f };
  };
  gl.viewport(0, 0, W, H);
  const standin = target(W, H, false);
  gl.bindFramebuffer(gl.FRAMEBUFFER, standin.f); gl.useProgram(P.stand); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const scenes = {};
  for (const [key, url] of Object.entries(inputs)) scenes[key] = await loadImage(url);
  const lutTex = {};
  for (const [name, cube] of Object.entries(luts)) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, cube.n, cube.n, cube.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(cube.data));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    lutTex[name] = { t, n: cube.n };
  }
  const ping = [target(W, H, true), target(W, H, true)];
  const glareT = target(W / 4, H / 4, false);
  const gradeT = target(W, H, false, gl.RGBA8, gl.UNSIGNED_BYTE);
  const finalT = target(W, H, false, gl.RGBA8, gl.UNSIGNED_BYTE);
  const U = (p, n) => gl.getUniformLocation(p, n);
  const bind = (p, unit, name, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U(p, name), unit); };
  const v4 = (p, n, a) => gl.uniform4f(U(p, n), a[0], a[1], a[2], a[3]);
  const readF = (fb, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); const px = new Float32Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px); return px; };
  const readB = (fb) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const mean = (px) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; return s / (px.length / 4); };
  const out = [];
  for (const run of runs) {
    const scene = scenes[run.input] || standin;
    for (const p of ping) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, p.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    let cur = 0; const t0 = performance.now();
    const L = run.look;
    let lastLook = L;
    for (let f = 0; f < run.frames; f++) {
      const sec = run.seconds + f / 24, beat = sec * run.bpm / 60;
      const look = run.looks ? run.looks[f] : L; lastLook = look;
      const s = run.sound(f), k = run.knobs;
      // 1) 커스틱 ↔ 피드백 (TD: tidewell_glsl ← picture_in, trail_fb) — 값 칸은 build_tidewell_td.py UNIFORMS와 같은 차례
      const dst = ping[1 - cur];
      gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.useProgram(P.tw);
      bind(P.tw, 0, 'uIn0', scene.t); bind(P.tw, 1, 'uIn1', ping[cur].t);
      v4(P.tw, 'uClock', [run.water + f / 24, beat, run.bpm, 1]); v4(P.tw, 'uSound', s); v4(P.tw, 'uLook', k); gl.uniform2f(U(P.tw, 'uRes'), W, H);
      v4(P.tw, 'uWater', [look.amp, look.flow, look.drop, look.focus]); v4(P.tw, 'uOptic', [look.disperse, look.depth, look.absorb, look.fog]);
      v4(P.tw, 'uTint', [look.tint_r, look.tint_g, look.tint_b, look.light]); v4(P.tw, 'uFeed', [look.trail, look.refract, look.swirl, look.zoom]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindTexture(gl.TEXTURE_2D, dst.t); gl.generateMipmap(gl.TEXTURE_2D);  // TD glare.inputfiltertype = mipmap
      cur = 1 - cur;
    }
    // 2) 글레어(1/4 크기) 3) 마무리 — 마지막 장만(중간 장은 피드백에 안 들어가므로 같음)
    const look = lastLook;
    const sec = run.seconds + (run.frames - 1) / 24;
    gl.viewport(0, 0, W / 4, H / 4); gl.bindFramebuffer(gl.FRAMEBUFFER, glareT.f); gl.useProgram(P.glare);
    bind(P.glare, 0, 'uIn0', ping[cur].t); v4(P.glare, 'uGlare', [0.9, look.streak * 8 + 2, look.streak, 0]); gl.uniform2f(U(P.glare, 'uRes'), W / 4, H / 4);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, gradeT.f); gl.useProgram(P.grade);
    bind(P.grade, 0, 'uIn0', ping[cur].t); bind(P.grade, 1, 'uIn1', glareT.t);
    v4(P.grade, 'uTone', [look.exposure, look.temp, look.sat, look.contrast]); v4(P.grade, 'uLift', [look.lift_r, look.lift_g, look.lift_b, look.bloom]);
    v4(P.grade, 'uGain', [look.gain_r, look.gain_g, look.gain_b, look.streak]); v4(P.grade, 'uFx', [look.shafts, look.dirt, look.aberration, look.grain]);
    v4(P.grade, 'uMisc', [run.water + sec - run.seconds, look.vignette, run.frames, 0]); v4(P.grade, 'uShaft', [look.tint_r, look.tint_g, look.tint_b, 1]); gl.uniform2f(U(P.grade, 'uRes'), W, H);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    let finalFb = gradeT.f; let lutUsed = null;
    const lt = lutTex[look.lut];
    if (lt && run.lut !== false) {  // PoST LUT 단계 흉내
      gl.bindFramebuffer(gl.FRAMEBUFFER, finalT.f); gl.useProgram(P.lut); bind(P.lut, 0, 'uIn0', gradeT.t);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, lt.t); gl.uniform1i(U(P.lut, 'uLut'), 1); gl.uniform1f(U(P.lut, 'uMix'), look.lut_mix); gl.uniform1f(U(P.lut, 'uN'), lt.n);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); finalFb = finalT.f; lutUsed = look.lut;
    }
    gl.finish();
    const ms = (performance.now() - t0) / run.frames;
    const px = readB(finalFb);
    const hdr = readF(ping[cur].f, W, H);
    let hdrMax = 0, bright = 0; for (let i = 0; i < hdr.length; i += 4) { const l = 0.2126 * hdr[i] + 0.7152 * hdr[i + 1] + 0.0722 * hdr[i + 2]; if (l > hdrMax) hdrMax = l; if (l > 1) bright++; }
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const ctx = c2.getContext('2d'); const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const si = ((H - 1 - y) * W + x) * 4, di = (y * W + x) * 4; for (let q = 0; q < 3; q++) img.data[di + q] = px[si + q]; img.data[di + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    out.push({ name: run.name, png: c2.toDataURL('image/png'), mean: mean(px), ms, hdrMax, hdrOverOne: bright / (W * H), lut: lutUsed, px: Array.from(px.filter((_, i) => i % 4 !== 3 && i % 37 === 0)) });
  }
  const byName = Object.fromEntries(out.map((o) => [o.name, o]));
  const diff = (a, b) => { const x = byName[a].px, y = byName[b].px; let s = 0; for (let i = 0; i < x.length; i++) s += Math.abs(x[i] - y[i]); return s / x.length / 255; };
  const chapters = out.filter((o) => /^ch\d$/.test(o.name)).map((o) => o.name);
  const between = [];
  for (let i = 1; i < chapters.length; i++) between.push([chapters[i - 1], chapters[i], diff(chapters[i - 1], chapters[i])]);
  if (!byName.ch2_quiet) return { out: out.map(({ px, ...r }) => r), compare: { chapterDiffs: between } };
  return { out: out.map(({ px, ...r }) => r), compare: { soundDiff: diff('ch2_quiet', 'ch2_loud'), soundMean: [byName.ch2_quiet.mean, byName.ch2_loud.mean], lookDiff: diff('ch2_quiet', 'ch2_look'), lookMean: byName.ch2_look.mean, chapterDiffs: between } };
}

async function main() {
  const args = process.argv.slice(2);
  const li = args.indexOf('--luts');
  const lutDir = li >= 0 ? path.resolve(args[li + 1]) : null;
  if (li >= 0) args.splice(li, 2);
  const dir = path.resolve(args[0] || path.join(ROOT, '..', 'tidewell-td-out'));
  fs.mkdirSync(dir, { recursive: true });
  const BPM = 72, sec = (bar) => bar * 4 * 60 / BPM;
  // 장마다 대표 순간 + 경계(12마디 — 섞이는 중) + 끝(63마디 — 빛이 꺼짐) · 각 2초(48장) 돌려 잔상이 쌓이게
  const plan = [
    { name: 'ch1', bar: 7, ch: 1, sound: [0.08, 0.15, 0.08, 0.05] },
    { name: 'b12', bar: 11.6, ch: 1, sound: [0.3, 0.3, 0.3, 0.3], ramp: true },
    { name: 'ch2', bar: 22, ch: 2, sound: [0.45, 0.35, 0.5, 0.45] },
    { name: 'ch3', bar: 40, ch: 3, sound: [0.9, 0.8, 0.7, 0.85] },
    { name: 'ch4', bar: 54, ch: 4, sound: [0.2, 0.3, 0.15, 0.1] },
    { name: 'end', bar: 62.5, ch: 4, sound: [0.05, 0.1, 0.05, 0.0] },
    { name: 'ch2_quiet', bar: 22, ch: 2, sound: [0, 0, 0, 0] },
    { name: 'ch2_loud', bar: 22, ch: 2, sound: [1, 1, 1, 1] },
    { name: 'ch2_look', bar: 22, ch: 2, sound: [0, 0, 0, 0], knobs: [1.8, 0.6, 2.0, 0.0] },
    { name: 'ch3_nolut', bar: 40, ch: 3, sound: [0.9, 0.8, 0.7, 0.85], lut: false },
  ];
  const QUICK = process.env.CW_TW_QUICK === '1';  // 고치는 중: 장 넷만 · 24장(보고용 비교는 없음)
  if (QUICK) plan.splice(0, plan.length, ...plan.filter((p) => /^ch\d$/.test(p.name)));
  const FRAMES = QUICK ? 24 : 48;
  // 마디별 값: 대표 순간은 마지막 장의 값 하나, ramp(경계)는 48장 각각의 값(섞이는 동안 실제로 바뀜)
  const bars = [];
  for (const p of plan) { p.at = bars.length; if (p.ramp) for (let f = 0; f < FRAMES; f++) bars.push(p.bar + (f / 24) * BPM / 60 / 4); else bars.push(p.bar + 2 * BPM / 60 / 4); }
  const built = fromBuild(bars);
  const runs = plan.map((p) => ({ name: p.name, input: `ch${p.ch}`, frames: FRAMES, bpm: BPM, seconds: sec(p.bar), water: sec(p.bar), sound: p.sound, knobs: p.knobs || [1, 1, 1, 1], lut: p.lut,
    look: built.looks[p.ramp ? p.at + FRAMES - 1 : p.at], looks: p.ramp ? built.looks.slice(p.at, p.at + FRAMES) : null }));
  const inArg = args[1] ? path.resolve(args[1]) : null;
  const inputs = {};
  const dataUrl = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  if (inArg && fs.statSync(inArg).isDirectory()) {
    for (const ch of [1, 2, 3, 4]) { const f = fs.readdirSync(inArg).filter((x) => x.startsWith(`tidewell_ch${ch}_`) && x.endsWith('.png')).sort()[0]; if (f) inputs[`ch${ch}`] = dataUrl(path.join(inArg, f)); }
  } else if (inArg) for (const ch of [1, 2, 3, 4]) inputs[`ch${ch}`] = dataUrl(inArg);
  const luts = {};
  if (lutDir) {
    const files = fs.readdirSync(lutDir);
    for (const name of new Set(built.looks.map((l) => l.lut).filter(Boolean))) {
      const f = files.find((x) => path.parse(x).name.toLowerCase() === name.toLowerCase());
      if (f) luts[name] = readCube(path.join(lutDir, f));
    }
  }
  const pwDir = process.env.CW_PLAYWRIGHT || path.join(ROOT, 'app', 'node_modules', 'playwright-core');
  const { chromium } = require(pwDir);
  const browser = await chromium.launch({ executablePath: process.env.CW_PW_CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(({ src, args }) => {
      const fn = new Function(`return (${src})`)();
      args.runs = args.runs.map((r) => ({ ...r, sound: (f) => r.sound.map((v, i) => Math.max(0, Math.min(1, v * (0.85 + 0.15 * Math.sin(f * (0.7 + i * 0.37)))))) }));
      return fn(args);
    }, { src: pageMain.toString(), args: { VERT, FRAG_STANDIN, FRAG_TW: frag(built.glsl, 'tidewell', 2), FRAG_GLARE: frag(built.glare, 'tidewell_glare', 1), FRAG_GRADE: frag(built.grade, 'tidewell_grade', 2), FRAG_LUT, W, H, runs, inputs, luts } });
    if (result.error) { console.error('GLSL 실패:', result.error); process.exitCode = 1; return; }
    const report = { at: new Date().toISOString(), size: [W, H], frames: FRAMES, input: inArg ?? 'stand-in (verify_glsl.cjs STANDIN — not a Blender render)', luts: lutDir ? Object.keys(luts) : 'none (PoST LUT stage not emulated)', compare: result.compare, runs: [] };
    for (const o of result.out) {
      const file = path.join(dir, `tidewell_${o.name}.png`);
      fs.writeFileSync(file, Buffer.from(o.png.split(',')[1], 'base64'));
      report.runs.push({ name: o.name, file, meanLuma: Number(o.mean.toFixed(4)), hdrMax: Number(o.hdrMax.toFixed(2)), hdrOverOne: Number(o.hdrOverOne.toFixed(4)), lut: o.lut, msPerFrameSwiftShader: Number(o.ms.toFixed(1)), sha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex') });
    }
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
}

if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { fromBuild, frag, readCube };
