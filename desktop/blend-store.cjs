'use strict';
/**
 * BLEND-EMBED-01(#112) 합침 — 내장 Blender 장면의 앱 관리 폴더(userData/blend-scenes).
 * 사용자 원문(2026-11-17 08:52): "우리 앱 안에서 3D 장면을 열고 편집 … 가져오기 → 내부 노드 편집 → … → 저장·재열기 → 최종 렌더".
 *
 * 화면(렌더러)은 **이름만** 안다 — 절대 경로를 정하지 못한다:
 *  - import(): 사람이 운영체제 열기 창에서 고른 원본 .blend를 **읽기만** 해서 <sha256>.blend 사본으로(이미 있으면 다시 쓰지 않음). 원본은 건드리지 않는다.
 *  - request(): 화면이 보낸 요청의 open/save 경로·render 그림 이름(관리 폴더 안 이름)을 절대 경로로 바꿔 사이드카 관리자에 넘기고,
 *    답의 그림 경로는 다시 이름으로. 절대 경로·`..`·다른 폴더는 거절(사이드카 관리자의 덮어쓰기 막음은 그대로 그 뒤에서 한 번 더).
 *  - renderImage(): 관리 폴더 안 그림 하나를 data:image/png 로.
 */
const path = require('node:path');
const crypto = require('node:crypto');

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/;
const MAX_BLEND_BYTES = 2 * 1024 * 1024 * 1024, MAX_PNG_BYTES = 64 * 1024 * 1024;
const fail = (req, code, error) => ({ id: req && Number.isInteger(req.id) ? req.id : 0, gen: (req && req.gen) ?? null, ok: false, code, error });

/**
 * @param {object} o
 * @param {string} o.dir 관리 폴더(절대 경로)
 * @param {typeof import('node:fs')} o.fs
 * @param {() => Promise<string | null>} o.pickFile 운영체제 열기 창(고른 절대 경로 또는 null)
 * @param {{ status: () => any, request: (req: any) => Promise<any> }} o.car 사이드카 관리자
 */
function createBlendStore({ dir, fs, pickFile, car }) {
  const renders = path.join(dir, 'renders');
  const inside = (base, name, ext) => (typeof name === 'string' && NAME.test(name) && !name.includes('..') && name.toLowerCase().endsWith(ext) ? path.join(base, name) : null);
  const sha256 = (file) => new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256'), s = fs.createReadStream(file);
    s.on('data', (d) => h.update(d)); s.on('error', reject); s.on('end', () => resolve(h.digest('hex')));
  });

  async function importScene() {
    try {
      if (car.status().kind === 'none') return { status: 'error', why: car.status().detail || '내장 Blender 없음' };
      const src = await pickFile();
      if (!src) return { status: 'cancel' };
      if (!path.isAbsolute(src) || !src.toLowerCase().endsWith('.blend')) return { status: 'error', why: '.blend 파일이 아니에요' };
      const st = fs.statSync(src);
      if (!st.isFile()) return { status: 'error', why: '파일이 아니에요' };
      if (st.size > MAX_BLEND_BYTES) return { status: 'error', why: '파일이 너무 커요(2GB 넘음)' };
      const sha = await sha256(src);
      fs.mkdirSync(dir, { recursive: true });
      const copy = `${sha}.blend`, dest = path.join(dir, copy);
      // 원본은 읽기만. 같은 지문의 사본이 이미 있으면 그대로 씀(편집은 작품 기록에 있고 사본에는 저장하지 않음)
      if (!fs.existsSync(dest)) { const tmp = `${dest}.${process.pid}.tmp`; fs.copyFileSync(src, tmp); fs.renameSync(tmp, dest); }
      if ((await sha256(dest)) !== sha) return { status: 'error', why: '사본이 원본과 달라요(복사 실패)' };
      // 내장 Blender 버전: 사이드카를 한 번 깨워(창 없음) 실제 값을 받는다 — 짐작해 적지 않음
      const ping = await car.request({ type: 'ping', gen: { work: 'blend-import', seq: 0 } });
      if (!ping || !ping.ok) return { status: 'error', why: `내장 Blender를 못 켰어요 · ${ping && ping.error || car.status().detail || ''}`.trim() };
      return { status: 'ok', copy, source: { name: path.basename(src), sha256: sha }, blenderVersion: String(car.status().blenderVersion || '') };
    } catch (e) { return { status: 'error', why: String(e && e.message || e) }; }
  }

  async function request(req) {
    if (!req || typeof req !== 'object') return fail(req, 'bad-request', '요청이 객체가 아님');
    let out = req, renderName = null;
    if (req.type === 'open' || req.type === 'save') {
      const abs = inside(dir, req.path, '.blend');
      if (!abs) return fail(req, 'bad-request', `${req.type}: 앱 관리 폴더 안 .blend 이름만 받아요`);
      out = { ...req, path: abs };
    } else if (req.type === 'render') {
      const abs = inside(renders, req.out, '.png');
      if (!abs) return fail(req, 'bad-request', 'render: 앱 관리 폴더 안 .png 이름만 받아요');
      try { fs.mkdirSync(renders, { recursive: true }); } catch (e) { return fail(req, 'bad-request', String(e && e.message || e)); }
      renderName = req.out; out = { ...req, out: abs };
    }
    const reply = await car.request(out);
    if (renderName && reply && reply.ok && reply.type === 'rendered') return { ...reply, out: renderName };
    return reply;
  }

  function renderImage(name) {
    const abs = inside(renders, name, '.png');
    if (!abs) return null;
    try {
      const st = fs.statSync(abs);
      if (!st.isFile() || st.size > MAX_PNG_BYTES) return null;
      const buf = fs.readFileSync(abs);
      if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return null; // PNG 머리가 아니면 내보내지 않음
      return `data:image/png;base64,${buf.toString('base64')}`;
    } catch { return null; }
  }

  return { importScene, request, renderImage, dir };
}

module.exports = { createBlendStore };
