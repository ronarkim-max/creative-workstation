'use strict';
/**
 * BLEND-EMBED-01(#112) 합침 — 내장 Blender 장면의 앱 관리 폴더(userData/blend-scenes).
 * 사용자 원문(2026-11-17 08:52): "우리 앱 안에서 3D 장면을 열고 편집 … 가져오기 → 내부 노드 편집 → … → 저장·재열기 → 최종 렌더".
 *
 * 화면(렌더러)은 **이름만** 안다 — 절대 경로를 정하지 못한다:
 *  - import(): 사람이 운영체제 열기 창에서 고른 원본 .blend를 **읽기만** 해서 <sha256>.blend 사본으로(이미 있으면 다시 쓰지 않음). 원본은 건드리지 않는다.
 *  - request(): 화면이 보낸 요청의 open/save 경로·render 그림 이름(관리 폴더 안 이름)을 절대 경로로 바꿔 사이드카 관리자에 넘기고,
 *    답의 그림 경로는 다시 이름으로. 절대 경로·`..`·다른 폴더는 거절(사이드카 관리자의 덮어쓰기 막음은 그대로 그 뒤에서 한 번 더).
 *  - import({ example }): 배포본에 든 예제 장면(integrations/blender-embed/examples) — 화면은 이름만, 같은 사본 길.
 *  - analyze(bytes): #111 첨부 .blend를 분석용 실행기(따로 켰다 끔)로 읽기만 — 편집 중인 장면과 섞이지 않음.
 *  - renderImage(): 관리 폴더 안 그림 하나를 data:image/png 로.
 */
const path = require('node:path');
const crypto = require('node:crypto');

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/;
const MAX_BLEND_BYTES = 2 * 1024 * 1024 * 1024, MAX_PNG_BYTES = 64 * 1024 * 1024, MAX_ANALYZE_BYTES = 256 * 1024 * 1024, VIEW_KEEP = 4, ANIM_KEEP = 2;
const fail = (req, code, error) => ({ id: req && Number.isInteger(req.id) ? req.id : 0, gen: (req && req.gen) ?? null, ok: false, code, error });

/**
 * @param {object} o
 * @param {string} o.dir 관리 폴더(절대 경로)
 * @param {typeof import('node:fs')} o.fs
 * @param {() => Promise<string | null>} o.pickFile 운영체제 열기 창(고른 절대 경로 또는 null)
 * @param {{ status: () => any, request: (req: any) => Promise<any> }} o.car 사이드카 관리자
 * @param {Record<string, string>} [o.examples] 예제 이름 → 배포본 안 .blend 절대 경로
 */
function createBlendStore({ dir, fs, pickFile, car, examples = {}, makeAnalysisCar = null, attachedBlend = null, meshGc = null }) {
  // D8-CKPT-LIFE: 사이드카로 가는 중인 메시 편집의 체크포인트(정리가 '진행 중 참조'로 봄) · 격리된 체크포인트를 편집이 다시 찾으면 먼저 되돌림(meshGc.reclaim)
  const meshInflight = new Map();
  const inflightAdd = (ids, d) => { for (const id of ids) meshInflight.set(id, (meshInflight.get(id) || 0) + d); for (const id of ids) if (!meshInflight.get(id)) meshInflight.delete(id); };
  const renders = path.join(dir, 'renders');
  // BLEND-QUALITY-01: 결과 화면이 저절로 받는 보기 그림(view-*.png)은 views/에 — 사람이 누른 렌더(renders/)와 섞지 않고, 앱이 만든 보기 그림만 최근 VIEW_KEEP장 남김
  const views = path.join(dir, 'views');
  // TIDE-ANIM-01: 애니메이션 렌더 프레임(anim-<열쇠>-<판>-f<프레임>.png)은 anim/에 — 열쇠·판(장면·설정이 바뀌면 새 판)마다 한 묶음, 가장 최근 ANIM_KEEP 묶음만 남김(원본·사람이 누른 렌더와 섞지 않음)
  const anim = path.join(dir, 'anim');
  // RT-VIEW-01: 절차 질감을 구운 그림(bake-<물체>-<열쇠>-<칸>.png)과 그 UV 메시(…-mesh.json)는 bake/에 — 같은 열쇠면 다시 굽지 않음(사이드카가 확인)
  const bakes = path.join(dir, 'bake');
  // D8-C: 위상 연산(밀어내기·합치기·나누기)의 결과 메시만 담은 작은 .blend(<ckpt>.mesh.blend) — 다시 열 때 같은 결과(번호 차례까지)를 다시 씀
  const meshes = path.join(dir, 'mesh');
  const baseOf = (name) => (typeof name === 'string' && name.startsWith('view-') ? views : typeof name === 'string' && name.startsWith('anim-') ? anim : typeof name === 'string' && name.startsWith('bake-') ? bakes : renders);
  const pruneAnim = (fresh) => {
    const set = (n) => /^(anim-.+)-f-?\d+\.png$/.exec(n)?.[1] ?? null;
    const mine = set(fresh); if (!mine) return;
    try {
      const last = new Map(); // 묶음 → 가장 최근 쓴 때
      if (!animSeen.includes(mine)) animSeen.push(mine);
      // 이번 실행에서 쓴 묶음은 쓴 차례로(같은 ms에 쓴 파일이 섞이지 않게), 전에 남은 묶음은 그보다 오래된 것으로 보고 파일 시각 차례
      for (const n of fs.readdirSync(anim)) { const k = set(n); if (k) last.set(k, animSeen.includes(k) ? 1e15 + animSeen.indexOf(k) : Math.max(last.get(k) ?? 0, fs.statSync(path.join(anim, n)).mtimeMs)); }
      const old = [...last.entries()].sort((a, b) => b[1] - a[1]).slice(ANIM_KEEP).map(([k]) => k);
      if (!old.length) return;
      for (const n of fs.readdirSync(anim)) if (old.includes(set(n))) fs.unlinkSync(path.join(anim, n));
    } catch { /* 지우기 실패는 다음 차례에 */ }
  };
  let animPruned = null; const animSeen = [];
  const pruneViews = (fresh) => { // 방금 그린 것(fresh)은 늘 남김
    try {
      const all = fs.readdirSync(views).filter((n) => n !== fresh && /^view-.+\.png$/.test(n)).map((n) => ({ n, t: fs.statSync(path.join(views, n)).mtimeMs })).sort((a, b) => b.t - a.t);
      for (const { n } of all.slice(VIEW_KEEP - 1)) fs.unlinkSync(path.join(views, n));
    } catch { /* 지우기 실패는 다음 차례에 */ }
  };
  const inside = (base, name, ext) => (typeof name === 'string' && NAME.test(name) && !name.includes('..') && name.toLowerCase().endsWith(ext) ? path.join(base, name) : null);
  const sha256 = (file) => new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256'), s = fs.createReadStream(file);
    s.on('data', (d) => h.update(d)); s.on('error', reject); s.on('end', () => resolve(h.digest('hex')));
  });

  async function importScene(arg) {
    try {
      if (car.status().kind === 'none') return { status: 'error', why: car.status().detail || '내장 Blender 없음' };
      // 예제: 화면은 **이름만** 보냄 — 경로는 데스크톱이 아는 배포본 안 파일(examples)에서만. 모르는 이름은 거절(열기 창으로 넘어가지 않음)
      const wantExample = arg && typeof arg === 'object' && arg.example !== undefined;
      if (wantExample && !(typeof arg.example === 'string' && Object.prototype.hasOwnProperty.call(examples, arg.example))) return { status: 'error', why: '모르는 예제 장면' };
      if (wantExample && !fs.existsSync(examples[arg.example])) return { status: 'error', why: '예제 장면 파일이 배포본에 없어요' };
      // AI-ATTACH-01: 첫 짓기에 붙인 .blend(첨부 사본의 이름) — 경로는 첨부 저장소가 앱 관리 폴더 안에서만 정함
      const wantAttach = arg && typeof arg === 'object' && arg.attachment !== undefined;
      const attached = wantAttach ? (typeof arg.attachment === 'string' && attachedBlend ? attachedBlend(arg.attachment) : null) : null;
      if (wantAttach && !attached) return { status: 'error', why: '모르는 첨부 장면' };
      const src = wantExample ? examples[arg.example] : wantAttach ? attached : await pickFile();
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
    if (req.type === 'save' && req.snapshot === true) return keepScene(req);
    if (req.type === 'open' || req.type === 'save') {
      const abs = inside(dir, req.path, '.blend');
      if (!abs) return fail(req, 'bad-request', `${req.type}: 앱 관리 폴더 안 .blend 이름만 받아요`);
      out = { ...req, path: abs };
    } else if (req.type === 'render') {
      const base = baseOf(req.out), abs = inside(base, req.out, '.png');
      if (!abs) return fail(req, 'bad-request', 'render: 앱 관리 폴더 안 .png 이름만 받아요');
      try { fs.mkdirSync(base, { recursive: true }); } catch (e) { return fail(req, 'bad-request', String(e && e.message || e)); }
      renderName = req.out; out = { ...req, out: abs };
    }
    else if (req.type === 'bake') { // 화면은 폴더를 정하지 못함 — 늘 관리 폴더의 bake/
      try { fs.mkdirSync(bakes, { recursive: true }); } catch (e) { return fail(req, 'bad-request', String(e && e.message || e)); }
      out = { ...req, dir: bakes };
    } else if (req.type === 'edit' && Array.isArray(req.edits) && req.edits.some((e) => e && (e.op === 'mesh-op' || e.op === 'mesh-restore'))) {
      // D8-C: 위상 연산의 결과 메시 체크포인트는 늘 관리 폴더의 mesh/에(화면이 보낸 meshDir는 버림 — 화면은 폴더를 정하지 못함)
      try { fs.mkdirSync(meshes, { recursive: true }); } catch (e) { return fail(req, 'bad-request', String(e && e.message || e)); }
      out = { ...req, edits: req.edits.map((e) => (e && e.op === 'mesh-op' ? { ...e, meshDir: meshes } : e)) };
      const ids = req.edits.filter((e) => e && (e.op === 'mesh-op' || e.op === 'mesh-restore') && typeof e.ckpt === 'string').map((e) => e.ckpt);
      if (meshGc && ids.length) {
        inflightAdd(ids, 1);
        try {
          if (req.edits.some((e) => e && e.op === 'mesh-op')) { const t = await meshGc.touch(); if (t && t.status !== 'ok') return fail(req, 'blender-error', `메시 기록 장부를 못 만들었어요: ${t.why || ''}`); }
          await meshGc.reclaim(ids); // 격리된 결과 파일이면 먼저 제자리로(다시 열기 · 기록 다시 적용이 같은 결과를 씀)
          return typedMeshes(await car.request(out));
        } finally { inflightAdd(ids, -1); }
      }
    } else if (req.type === 'evaluate' && req.enc === undefined) out = { ...req, enc: 'b64' }; // RT-VIEW-01: 메시를 base64 바이트로 받아 형식 배열로(JSON 숫자보다 작고 빠름)
    const reply = await car.request(out);
    if (req.type === 'bake' && reply && reply.ok && reply.type === 'baked') return bakedNames(reply, bakes, fs);
    if (renderName && reply && reply.ok && reply.type === 'rendered') {
      if (baseOf(renderName) === views) pruneViews(renderName);
      else if (baseOf(renderName) === anim) { const k = renderName.replace(/-f-?\d+\.png$/, ''); if (animPruned !== k) { animPruned = k; pruneAnim(renderName); } } // 새 묶음의 첫 장에서 한 번
      return { ...reply, out: renderName };
    }
    return typedMeshes(reply); // PERF-LINK-01: 평가 메시는 형식 배열로(화면 IPC가 바이트 덩어리로 옮김)
  }

  /**
   * AI-BLEND-KEEP-01(R4 남은 일 5번): AI가 Blender MCP로 고친 장면은 사이드카 메모리에만 있다 — 작품이 기억하는 사본 + 편집 기록에는 없어 다시 열면 사라짐.
   * 지금 장면을 **새** 앱 관리 사본(<sha256>.blend)에 떠 둔다: 사이드카가 임시 이름의 새 파일에 쓰고(copy — 열린 파일 그대로) 여기서 지문 이름으로 옮김.
   * 원본·이미 있는 사본은 덮어쓰지 않음(같은 지문의 사본이 이미 있으면 그것을 씀). 답: { ok, type: 'kept', copy, sha256 }
   */
  async function keepScene(req) {
    const tmpName = `keep-${process.pid}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.blend`, tmp = path.join(dir, tmpName);
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { return fail(req, 'bad-request', String(e && e.message || e)); }
    const reply = await car.request({ type: 'save', id: req.id, gen: req.gen, path: tmp, copy: true });
    if (!reply || !reply.ok) { try { fs.rmSync(tmp, { force: true }); } catch { /* 없음 */ } return reply || fail(req, 'blender-error', '답 없음'); }
    try {
      const sha = await sha256(tmp), copy = `${sha}.blend`, dest = path.join(dir, copy);
      if (fs.existsSync(dest)) fs.rmSync(tmp, { force: true }); else fs.renameSync(tmp, dest);
      return { id: reply.id, gen: reply.gen, ok: true, type: 'kept', copy, sha256: sha };
    } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch { /* 없음 */ } return fail(req, 'blender-error', `떠 둔 사본을 못 옮겼어요: ${String(e && e.message || e)}`); }
  }

  function renderImage(name) {
    const abs = inside(baseOf(name), name, '.png');
    if (!abs) return null;
    try {
      const st = fs.statSync(abs);
      if (!st.isFile() || st.size > MAX_PNG_BYTES) return null;
      const buf = fs.readFileSync(abs);
      if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return null; // PNG 머리가 아니면 내보내지 않음
      return `data:image/png;base64,${buf.toString('base64')}`;
    } catch { return null; }
  }

  /**
   * #111 첨부 .blend 읽기: 화면이 준 바이트(첨부 Blob — 원본 파일은 건드릴 일이 없음)를 관리 폴더의 임시 사본으로 두고,
   * **따로 켠 분석용 실행기**로 열어 읽은 뒤 끈다 — 사람이 편집 중인 장면(car)과 섞이지 않는다. 읽기만(편집·저장·렌더 요청을 보내지 않음).
   */
  let analyzing = Promise.resolve();
  function analyze(bytes) {
    const run = async () => {
      if (!makeAnalysisCar) return { ok: false, why: '내장 Blender 없음' };
      if (!(bytes instanceof Uint8Array) || bytes.length < 12) return { ok: false, why: '.blend 바이트가 아니에요' };
      if (bytes.length > MAX_ANALYZE_BYTES) return { ok: false, why: '파일이 너무 커요(256MB 넘음)' };
      const head = Buffer.from(bytes.buffer, bytes.byteOffset, 7).toString('latin1');
      // 압축 안 한 .blend는 'BLENDER', 압축본은 zstd(28 B5 2F FD)·gzip(1F 8B) 머리 — 그 밖은 Blender에 넘기지 않음
      const magic = bytes[0] === 0x28 && bytes[1] === 0xb5 && bytes[2] === 0x2f && bytes[3] === 0xfd || bytes[0] === 0x1f && bytes[1] === 0x8b;
      if (head !== 'BLENDER' && !magic) return { ok: false, why: '.blend 파일 머리가 아니에요' };
      const sha = crypto.createHash('sha256').update(bytes).digest('hex');
      const tmpDir = path.join(dir, 'analyze'), file = path.join(tmpDir, `${sha}.blend`);
      const mine = makeAnalysisCar();
      try {
        if (mine.status().kind === 'none') return { ok: false, why: mine.status().detail || '내장 Blender 없음' };
        fs.mkdirSync(tmpDir, { recursive: true });
        fs.writeFileSync(file, bytes);
        const gen = { work: `analyze-${sha.slice(0, 12)}`, seq: 0 };
        const opened = await mine.request({ type: 'open', gen, path: file });
        if (!opened || !opened.ok) return { ok: false, why: `못 열었어요 · ${opened && opened.error || ''}`.trim() };
        const read = await mine.request({ type: 'read', gen });
        if (!read || !read.ok || read.type !== 'scene') return { ok: false, why: `못 읽었어요 · ${read && read.error || ''}`.trim() };
        return { ok: true, scene: read.scene, sha256: sha };
      } catch (e) { return { ok: false, why: String(e && e.message || e) }; } finally {
        try { mine.dispose(); } catch { /* 이미 꺼짐 */ }
        try { fs.rmSync(file, { force: true }); } catch { /* 임시 사본 — 못 지워도 다음에 덮음 */ }
      }
    };
    const next = analyzing.then(run, run); analyzing = next.then(() => undefined, () => undefined); // 한 번에 하나(실행기 둘 넘게 켜지 않음)
    return next;
  }

  /**
   * D8-A(명세 D8 "A: Blender Edit Mode 변경 정확히 반영"): 사람이 Blender 창에서 고쳐 저장한 .blend를 **그대로** 새 앱 관리 사본(<sha256>.blend)으로.
   * 정점·면까지 그 파일 그대로(지어내거나 근사하지 않음). 그 파일과 원본은 읽기만 — 작품 명령 blend.keep이 이 사본을 가리키게(실행 취소 한 칸 = 예전 사본).
   */
  async function adoptFile(arg) {
    try {
      const src = arg && typeof arg === 'object' ? arg.path : null;
      if (typeof src !== 'string' || !path.isAbsolute(src) || !src.toLowerCase().endsWith('.blend')) return { status: 'error', why: '.blend 파일의 절대 경로가 아니에요' };
      const st = fs.lstatSync(src);
      if (st.isSymbolicLink() || !st.isFile()) return { status: 'error', why: '파일이 아니에요(바로 가기·링크는 안 받아요)' };
      if (st.size > MAX_BLEND_BYTES) return { status: 'error', why: '파일이 너무 커요(2GB 넘음)' };
      const head = Buffer.alloc(7), fd = fs.openSync(src, 'r'); try { fs.readSync(fd, head, 0, 7, 0); } finally { fs.closeSync(fd); }
      const zstd = head[0] === 0x28 && head[1] === 0xb5 && head[2] === 0x2f && head[3] === 0xfd, gz = head[0] === 0x1f && head[1] === 0x8b; // Blender 압축 저장(zstd·옛 gzip)
      if (head.toString('latin1') !== 'BLENDER' && !zstd && !gz) return { status: 'error', why: 'Blender 파일이 아니에요(머리글 BLENDER·압축 머리글 없음)' };
      const sha = await sha256(src);
      fs.mkdirSync(dir, { recursive: true });
      const copy = `${sha}.blend`, dest = path.join(dir, copy);
      if (!fs.existsSync(dest)) { const tmp = `${dest}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`; fs.copyFileSync(src, tmp); fs.renameSync(tmp, dest); }
      if ((await sha256(dest)) !== sha) return { status: 'error', why: '사본이 그 파일과 달라요(복사 실패)' };
      return { status: 'ok', copy, sha256: sha };
    } catch (e) { return { status: 'error', why: String(e && e.message || e) }; }
  }

  return { importScene, adoptFile, request, renderImage, analyze, dir, meshDir: () => meshes, meshInflight: () => meshInflight.keys() };
}

/**
 * PERF-LINK-01: 평가 답의 메시 숫자 배열 → 형식 배열(Float32Array 점·법선 · Uint32Array 삼각형). 화면으로 가는 IPC(구조적 복제)가 숫자 하나하나가 아니라
 * 바이트 덩어리로 옮겨 화면 스레드가 큰 배열을 풀며 멈추지 않게. 값은 그대로(뷰포트가 어차피 Float32로 GPU에 올림 · 재기는 사이드카가 이미 잼). 다른 답은 그대로.
 */
function typedMeshes(reply) {
  if (!reply || !reply.ok || reply.type !== 'evaluated' || !Array.isArray(reply.meshes)) return reply;
  return { ...reply, meshes: reply.meshes.map((m) => {
    if (!m) return m;
    const fm = { ...(typeof m.faceMaterial === 'string' ? { faceMaterial: fromB64(m.faceMaterial, Uint8Array) } : {}), // RT-VIEW-01: 삼각형마다 재질 칸
      ...(typeof m.vertexEmission === 'string' ? { vertexEmission: fromB64(m.vertexEmission, Float32Array) } : Array.isArray(m.vertexEmission) ? { vertexEmission: Float32Array.from(m.vertexEmission) } : {}),
      ...(typeof m.vertexScalar === 'string' ? { vertexScalar: fromB64(m.vertexScalar, Float32Array) } : Array.isArray(m.vertexScalar) ? { vertexScalar: Float32Array.from(m.vertexScalar) } : {}) }; // TIDE-SKILLS2-01: 겉면 층 점 속성 // RT-Q2: 점마다 방출(점 속성으로 정해지는 재질 방출)
    if (m.enc === 'b64' && typeof m.positions === 'string') { // RT-VIEW-01: 사이드카가 바이트(little-endian Float32·Uint32)로 보냄
      const { enc: _e, ...rest } = m;
      return { ...rest, ...fm, positions: fromB64(m.positions, Float32Array), ...(typeof m.indices === 'string' ? { indices: fromB64(m.indices, Uint32Array) } : {}), ...(typeof m.normals === 'string' ? { normals: fromB64(m.normals, Float32Array) } : {}) };
    }
    return Array.isArray(m.positions) ? { ...m, ...fm, positions: Float32Array.from(m.positions), ...(m.topoSame && !m.indices ? {} : { indices: Uint32Array.from(m.indices || []) }), ...(Array.isArray(m.normals) ? { normals: Float32Array.from(m.normals) } : {}) } : { ...m, ...fm };
  }) };
}

/** base64 → 형식 배열(자기 버퍼에 복사 — 정렬 맞춤) */
function fromB64(s, T) {
  const b = Buffer.from(s, 'base64');
  const out = new T(Math.floor(b.length / T.BYTES_PER_ELEMENT));
  new Uint8Array(out.buffer).set(b.subarray(0, out.length * T.BYTES_PER_ELEMENT));
  return out;
}

/** RT-VIEW-01: bake 답의 절대 경로 → 관리 폴더 안 이름(화면은 renderImage(이름)으로 그림을 받음) + UV 메시를 형식 배열로 붙임 */
function bakedNames(reply, base, fs) {
  const name = (p) => (typeof p === 'string' && path.dirname(p) === base ? path.basename(p) : null);
  return { ...reply, bakes: (reply.bakes || []).map((b) => {
    if (!b || !b.maps) return b;
    const maps = Object.fromEntries(Object.entries(b.maps).map(([k, v]) => [k, name(v)]).filter(([, v]) => v));
    let mesh = null;
    try {
      const j = JSON.parse(fs.readFileSync(b.mesh, 'utf8'));
      mesh = { positions: Float32Array.from(j.positions), normals: Float32Array.from(j.normals), uvs: Float32Array.from(j.uvs), indices: Uint32Array.from(j.indices), ...(j.faceMaterial ? { faceMaterial: fromB64(j.faceMaterial, Uint8Array) } : {}) };
    } catch { /* 메시 파일이 없으면 그림만 */ }
    return { ...b, maps, mesh: mesh, meshFile: name(b.mesh) };
  }) };
}

module.exports = { typedMeshes, bakedNames, fromB64, createBlendStore };
