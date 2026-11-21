'use strict';
/**
 * ART-TIDEWELL-01 GLSL VM 검증: build_tidewell_td.py의 TIDEWELL_GLSL(TD GLSL TOP에 들어가는 바로 그 본문)을
 * 브라우저 WebGL2(GLSL ES 3.00, 헤드리스 Chromium + SwiftShader)로 컴파일하고, 피드백 고리를 프레임마다 실제로 돌려 PNG로 남긴다.
 * 진짜 TouchDesigner가 아니다: TD 겉(sTD2DInputs·vUV·TDOutputSwizzle)은 같은 뜻의 WebGL 겉으로 바꿔 끼운다. 입력 0(Blender 그림)은
 * 이 틀이 그리는 대역 그림(동굴·결정 모양 — 진짜 Blender 렌더 아님), 소리 값은 장마다 정한 시험 값.
 *
 *   node integrations/artworks/tidewell/td/verify_glsl.cjs <출력 폴더> [입력 그림.png — 없으면 대역 그림]
 *   환경: CW_PW_CHROMIUM(헤드리스 셸 경로) · CW_PLAYWRIGHT(playwright-core 위치, 없으면 app/node_modules)
 * 출력: <폴더>/tidewell_ch{1..4}.png · report.json(장별 평균 밝기·소리 바꾸기·손잡이 바꾸기 비교 · 프레임 시간)
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const BUILD = path.join(__dirname, 'build_tidewell_td.py');

/** 빌드 글에서 TIDEWELL_GLSL 문자열만 꺼냄(파이썬 ast — 글을 실행하지 않음) */
function shaderCore() {
  const code = 'import ast,sys\nt=ast.parse(open(sys.argv[1],encoding="utf-8").read())\nfor n in t.body:\n  if isinstance(n,ast.Assign) and getattr(n.targets[0],"id",None)=="TIDEWELL_GLSL": sys.stdout.write(n.value.value)';
  return execFileSync('python3', ['-I', '-c', code, BUILD], { encoding: 'utf8' });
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
  // 결정 다발: 극좌표 쐐기 9개, 길이는 쐐기마다 다름
  vec2 c=p-vec2(0.0,-0.12); float ang=atan(c.y,c.x); float r=length(c);
  for(int k=0;k<9;k++){ float fk=float(k); float a0=0.35+fk*0.27; float len=0.18+0.22*hh(vec2(fk,3.0));
    float d=abs(ang-a0); float wdt=0.05*(1.0-r/len);
    if(d<wdt && r<len && c.y>-0.02){ float facet=step(0.0,ang-a0); col=mix(col, vec3(0.55,0.68,0.75)*(0.5+0.5*facet)*(1.2-r/len), 0.85); } }
  float brine=smoothstep(-0.20,-0.24,p.y); col=mix(col, vec3(0.03,0.08,0.09)+0.04*vn(p*vec2(20.0,4.0)), brine);
  return vec4(col,1.0);
}`;

function fragTidewell(core) {
  return `#version 300 es
precision highp float;
uniform vec4 uClock; uniform vec4 uSound; uniform vec4 uLook; uniform vec2 uRes;
uniform sampler2D uIn0; uniform sampler2D uIn1;
#define TW_IN0(uv) texture(uIn0, (uv))
#define TW_IN1(uv) texture(uIn1, (uv))
in vec2 vUV; out vec4 fragColor;
${core}
void main(){ fragColor = tidewell(vUV); }`;
}
const FRAG_STANDIN = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 fragColor;
${STANDIN}
void main(){ fragColor = standin(vUV); }`;
const VERT = `#version 300 es
in vec2 aPos; out vec2 vUV; void main(){ vUV = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;

/** 브라우저 안에서 도는 부분: 컴파일·피드백 돌리기·장면 읽기 */
async function pageMain({ VERT, FRAG_STANDIN, FRAG, W, H, runs, inputUrl }) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl) return { error: 'no webgl2' };
  if (!gl.getExtension('EXT_color_buffer_float')) return { error: 'no float buffers' };
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = (frag) => { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag)); gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  let pStand, pTw;
  try { pStand = program(FRAG_STANDIN); pTw = program(FRAG); } catch (e) { return { error: String(e.message || e) }; }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const target = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; };
  const scene = target(), ping = [target(), target()];
  gl.viewport(0, 0, W, H);
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f); gl.useProgram(pStand); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (inputUrl) { // 대역 그림 대신 주어진 그림(예: Blender 렌더)을 입력 0으로 — 그림 크기는 W×H로 늘림
    const img = new Image(); img.src = inputUrl; await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(img, 0, 0, W, H);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    scene.t = t; scene.f = f;
  }
  const U = (n) => gl.getUniformLocation(pTw, n);
  const read = (fb) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); const px = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, px); return px; };
  const mean = (px) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; return s / (px.length / 4); };
  const meanAbs = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };
  const out = [];
  for (const run of runs) {
    // 피드백 비우기(그림 그대로 = TD Feedback TOP 첫 장과 같음)
    for (const p of ping) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, p.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    let cur = 0; const t0 = performance.now();
    for (let f = 0; f < run.frames; f++) {
      const sec = run.seconds + f / 24, beat = sec * run.bpm / 60;
      const dst = ping[1 - cur];
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.useProgram(pTw);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scene.t); gl.uniform1i(U('uIn0'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ping[cur].t); gl.uniform1i(U('uIn1'), 1);
      const s = run.sound(f);
      gl.uniform4f(U('uClock'), sec, beat, run.bpm, 1); gl.uniform4f(U('uSound'), ...s); gl.uniform4f(U('uLook'), ...run.look); gl.uniform2f(U('uRes'), W, H);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      cur = 1 - cur;
    }
    gl.finish();
    const ms = (performance.now() - t0) / run.frames;
    const px = read(ping[cur].f);
    // 8비트 PNG로(화면에 보이는 그대로 — 셰이더가 이미 톤 사상함)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const ctx = c2.getContext('2d'); const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const si = ((H - 1 - y) * W + x) * 4, di = (y * W + x) * 4; for (let k = 0; k < 3; k++) img.data[di + k] = Math.max(0, Math.min(255, Math.round(px[si + k] * 255))); img.data[di + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    out.push({ name: run.name, png: c2.toDataURL('image/png'), mean: mean(px), ms, px: run.keep ? Array.from(px.filter((_, i) => i % 4 !== 3 && i % 37 === 0)) : null });
  }
  // 비교: 같은 장면에서 소리만 / 손잡이만 바꾼 것(고리 3 · 직접 편집)
  const byName = Object.fromEntries(out.map((o) => [o.name, o]));
  const diff = (a, b) => { const x = byName[a].px, y = byName[b].px; let s = 0; for (let i = 0; i < x.length; i++) s += Math.abs(x[i] - y[i]); return s / x.length; };
  return { out: out.map(({ px, ...r }) => r), compare: { soundDiff: diff('ch2_quiet', 'ch2_loud'), soundMean: [byName.ch2_quiet.mean, byName.ch2_loud.mean], lookDiff: diff('ch2_quiet', 'ch2_look'), lookMean: byName.ch2_look.mean } };
}

async function main() {
  const dir = path.resolve(process.argv[2] || path.join(ROOT, '..', 'tidewell-td-out'));
  fs.mkdirSync(dir, { recursive: true });
  const pwDir = process.env.CW_PLAYWRIGHT || path.join(ROOT, 'app', 'node_modules', 'playwright-core');
  const { chromium } = require(pwDir);
  const browser = await chromium.launch({ executablePath: process.env.CW_PW_CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    const BPM = 72, sec = (bar) => bar * 4 * 60 / BPM;
    // 장마다 대표 순간(장 가운데쯤) · 2초(48장) 돌려 잔상이 쌓이게
    const runs = [
      { name: 'ch1', seconds: sec(7), sound: [0.08, 0.15, 0.08, 0.05] },
      { name: 'ch2', seconds: sec(22), sound: [0.45, 0.35, 0.5, 0.45] },
      { name: 'ch3', seconds: sec(40), sound: [0.9, 0.8, 0.7, 0.85] },
      { name: 'ch4', seconds: sec(56), sound: [0.2, 0.3, 0.15, 0.1] },
      { name: 'ch2_quiet', seconds: sec(22), sound: [0.0, 0.0, 0.0, 0.0], keep: true },
      { name: 'ch2_loud', seconds: sec(22), sound: [1.0, 1.0, 1.0, 1.0], keep: true },
      { name: 'ch2_look', seconds: sec(22), sound: [0.0, 0.0, 0.0, 0.0], look: [1.8, 0.6, 2.0, 0.0], keep: true },
    ].map((r) => ({ frames: 48, bpm: BPM, look: [1, 1, 1, 1], ...r }));
    const FRAG = fragTidewell(shaderCore());
    const input = process.argv[3] ? path.resolve(process.argv[3]) : null;
    const inputUrl = input ? `data:image/png;base64,${fs.readFileSync(input).toString('base64')}` : null;
    // sound는 함수로 넘길 수 없어 배열로 → 페이지 안에서 프레임마다 살짝 흔듦(소리처럼)
    const result = await page.evaluate(({ src, args }) => {
      const fn = new Function(`return (${src})`)();
      args.runs = args.runs.map((r) => ({ ...r, sound: (f) => r.sound.map((v, i) => Math.max(0, Math.min(1, v * (0.85 + 0.15 * Math.sin(f * (0.7 + i * 0.37)))))) }));
      return fn(args);
    }, { src: pageMain.toString(), args: { VERT, FRAG_STANDIN, FRAG, W, H, runs, inputUrl } });
    if (result.error) { console.error('GLSL 실패:', result.error); process.exitCode = 1; return; }
    const report = { at: new Date().toISOString(), size: [W, H], frames: 48, input: input ?? 'stand-in (verify_glsl.cjs STANDIN — not a Blender render)', compare: result.compare, runs: [] };
    for (const o of result.out) {
      const file = path.join(dir, `tidewell_${o.name}.png`);
      fs.writeFileSync(file, Buffer.from(o.png.split(',')[1], 'base64'));
      report.runs.push({ name: o.name, file, meanLuma: Number(o.mean.toFixed(4)), msPerFrameSwiftShader: Number(o.ms.toFixed(1)), sha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex') });
    }
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
}

if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { shaderCore, fragTidewell };
