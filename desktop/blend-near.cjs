'use strict';
/**
 * OPEN-BLEND-NEAR-01(2026-11-22 · ART-TIDEWELL-01 빈칸 2 · FIX-OR-FEATURE-01 "코드로" — 사용자 사전 구두 승인 11-22 00:55).
 * 작품 파일(.cw.json)은 내장 Blender 장면의 **사본 이름**(<sha256>.blend)만 기억한다 — 다른 컴퓨터에서 열면 앱 관리 폴더에 그 사본이 없어 장면이 안 열렸다.
 * 작품 파일을 열 때(화면이 고른 File의 경로 — preload webUtils.getPathForFile, 사람이 열기 창·끌어 놓기로 고른 파일만 경로가 있음):
 *  - 없는 사본마다 **작품 파일과 같은 폴더 + 그 아래 한 단계 폴더**의 .blend를 읽어 sha256을 재고, 사본 이름의 지문과 **정확히 같은 것만** 가져온다.
 *  - 이름이 같아도 지문이 다르면 가져오지 않는다(무엇이 달랐는지 이름을 돌려줌 — 화면이 정직하게 알림).
 *  - 원본은 읽기만. 임시 이름으로 복사 → 지문 다시 확인 → 이름 바꾸기. 이미 있는 사본은 건드리지 않음.
 * 답: { status: 'ok', results: [{ copy, state: 'have' | 'imported' | 'missing', from?, mismatched?: string[] }] } | { status: 'error', why }
 */
const path = require('node:path');
const crypto = require('node:crypto');

const COPY = /^[0-9a-f]{64}\.blend$/;
const MAX_COPIES = 16, MAX_CANDIDATES = 64, MAX_BLEND_BYTES = 2 * 1024 * 1024 * 1024;

/** 작품 파일 폴더와 그 아래 한 단계의 .blend(파일만 · 링크 폴더는 따라가지 않음) — 상대 이름과 절대 경로 */
function candidates(fs, base) {
  const out = [];
  const scan = (d, rel) => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return []; }
    const subs = [];
    for (const e of list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (out.length >= MAX_CANDIDATES) break;
      if (e.isFile() && e.name.toLowerCase().endsWith('.blend')) out.push({ name: rel ? `${rel}/${e.name}` : e.name, abs: path.join(d, e.name) });
      else if (e.isDirectory() && !rel) subs.push(e.name);
    }
    return subs;
  };
  for (const s of scan(base, '')) scan(path.join(base, s), s);
  return out;
}

/**
 * @param {{ dir: string, fs: typeof import('node:fs') }} o dir = 앱 관리 폴더(blend-store.cjs와 같은 곳)
 * @param {{ project?: unknown, copies?: unknown }} payload
 */
async function bringNear({ dir, fs, base = null }, payload) { // base: 찾을 폴더(없으면 작품 파일 폴더) — 앱에 든 예시 작품은 작품 폴더 맨 위(example-works.cjs)
  try {
    const project = payload && payload.project, copies = payload && payload.copies;
    if (typeof project !== 'string' || !project || !path.isAbsolute(project) || !project.toLowerCase().endsWith('.json')) return { status: 'error', why: '작품 파일 경로를 몰라요' };
    if (!Array.isArray(copies) || copies.length > MAX_COPIES || !copies.every((c) => typeof c === 'string')) return { status: 'error', why: '사본 이름 목록이 아니에요' };
    try { if (!fs.statSync(project).isFile()) return { status: 'error', why: '작품 파일이 아니에요' }; } catch { return { status: 'error', why: '작품 파일이 없어요' }; }
    const sha256 = (file) => new Promise((resolve, reject) => {
      const h = crypto.createHash('sha256'), s = fs.createReadStream(file);
      s.on('data', (d) => h.update(d)); s.on('error', reject); s.on('end', () => resolve(h.digest('hex')));
    });
    let near = null; const seen = new Map(); // 후보 지문은 한 번만 잼
    const fp = async (c) => {
      if (!seen.has(c.abs)) {
        let v = null;
        try { const st = fs.statSync(c.abs); if (st.isFile() && st.size <= MAX_BLEND_BYTES) v = await sha256(c.abs); } catch { v = null; }
        seen.set(c.abs, v);
      }
      return seen.get(c.abs);
    };
    const results = [];
    for (const copy of [...new Set(copies)]) {
      if (!COPY.test(copy)) { results.push({ copy, state: 'missing', mismatched: [] }); continue; }
      const dest = path.join(dir, copy);
      if (fs.existsSync(dest)) { results.push({ copy, state: 'have' }); continue; }
      near ??= candidates(fs, base || path.dirname(project));
      const want = copy.slice(0, 64), mismatched = [];
      let hit = null;
      for (const c of near) { if ((await fp(c)) === want) { hit = c; break; } mismatched.push(c.name); }
      if (!hit) { results.push({ copy, state: 'missing', mismatched }); continue; }
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${dest}.near-${process.pid}-${crypto.randomBytes(4).toString('hex')}.tmp`;
      try {
        fs.copyFileSync(hit.abs, tmp);
        if ((await sha256(tmp)) !== want) throw new Error('복사한 사본의 지문이 달라요');
        if (fs.existsSync(dest)) fs.rmSync(tmp, { force: true }); else fs.renameSync(tmp, dest);
      } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch { /* 없음 */ } results.push({ copy, state: 'missing', mismatched, why: String(e && e.message || e) }); continue; }
      results.push({ copy, state: 'imported', from: hit.name });
    }
    return { status: 'ok', results };
  } catch (e) { return { status: 'error', why: String(e && e.message || e) }; }
}

module.exports = { bringNear, candidates };
