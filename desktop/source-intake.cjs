'use strict';
// PK-16 (b) 분석 사본 — 사용자 결정 2026-11-09 13:59 PK16-Q1·Q2("권장하는대로 하자"):
//  Q1 앱은 Blender·TD에서 파일을 직접 열지 않는다(사람이 작업 중인 장면이 닫히지 않게) — 사람이 고른 원본 옆에 사본만 만들고, 여는 것은 사람.
//  Q2 사본은 원본과 같은 폴더(상대 경로 링크·그림이 원본처럼 찾아짐). 원본은 읽기만 — 덮지도, 옮기지도, 지우지도 않는다.
// 하는 일: 원본 sha256(읽기만) → 같은 폴더에 **새 이름** 사본(COPYFILE_EXCL: 그 이름이 있으면 실패 → 다음 이름, 절대 덮지 않음) → 사본 sha256 →
// 원본을 다시 재서 그대로인지. 기록은 앱 데이터 폴더의 작은 JSON(원자적 쓰기). 나중에 분석 답이 가리키는 열린 파일이 **기록한 사본(또는 원본)일 때만**
// 그 파일을 다시 재서 지문을 맞춘다 — 기록에 없는 경로는 읽지 않는다(아무 파일이나 해시하는 통로가 되지 않게).
// 모든 공개 함수는 거절하지 않고 { status, … }로 답한다(IPC 처리기가 예외로 죽지 않게).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// PK-15 요청 1절(작업자 C3·C4, 총괄 지시 2026-11-09): .maxpat·.maxhelp도 같은 길(원본 옆 사본 · 앱은 Max에서 열지 않음 — 분석은 파일에서).
const ALLOWED = new Map([['.blend', 'blender'], ['.toe', 'touchdesigner'], ['.maxpat', 'max'], ['.maxhelp', 'max']]);
const APPS = new Set(['blender', 'touchdesigner', 'max']);
const MAXPAT_MAX = 4_000_000, NEIGHBOR_MAX = 1_000_000, NEIGHBORS_MAX = 64;
// 이웃 파일 이름: 경로가 아니라 이름만(구분자·드라이브·제어 문자·'..' 없음). 한국어 이름도 됨(Max 추상화 이름이 한국어일 수 있음).
const NEIGHBOR_NAME = /^[^\\/:*?"<>|\u0000-\u001f]{1,120}\.(maxpat|gendsp|js|json|txt)$/iu;
const MAX_RECORDS = 50;
const MAX_TRIES = 50;

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (b) => h.update(b)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

const pad = (n) => String(n).padStart(2, '0');
/** 사본 이름: <원래 이름>.cw-analysis-YYYYMMDD-HHMMSS[-n]<확장자> — 원래 이름이 그대로 보이고, 우리 사본임이 이름으로 드러남 */
function copyName(originalPath, now, n) {
  const ext = path.extname(originalPath), base = path.basename(originalPath, ext), d = new Date(now);
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${base}.cw-analysis-${stamp}${n > 1 ? `-${n}` : ''}${ext}`;
}

/** 경로 비교(Windows는 대소문자·구분자 무시). TD는 '/'로 경로를 줌. */
function samePath(a, b, platform = process.platform) {
  const norm = (p) => { const x = path.normalize(String(p).replace(/\\/g, '/')).replace(/\\/g, '/'); return platform === 'win32' ? x.toLowerCase() : x; };
  return norm(a) === norm(b);
}

function kindOf(file) { return ALLOWED.get(path.extname(String(file)).toLowerCase()) || null; }

/** 원본 옆에 사본 하나. 원본은 읽기만. 실패하면 이유(만든 사본은 지우지 않음 — 우리가 만든 것이라도 사람 폴더에서 몰래 지우지 않음, 경로를 알려 줌). */
async function makeAnalysisCopy(originalPath, now = Date.now(), wantApp = null) {
  if (typeof originalPath !== 'string' || !path.isAbsolute(originalPath)) return { status: 'rejected', detail: '절대 경로가 아니에요' };
  const app = kindOf(originalPath);
  if (!app) return { status: 'rejected', detail: '.blend · .toe · .maxpat 파일만 사본을 만들어요' };
  if (wantApp && app !== wantApp) return { status: 'rejected', detail: `이 자리는 ${wantApp} 파일만 받아요(고른 것은 ${app} 파일)` };
  let st0;
  try { st0 = await fs.promises.stat(originalPath); } catch (e) { return { status: 'missing', detail: `원본을 못 찾아요: ${e.code || e.message}` }; }
  if (!st0.isFile()) return { status: 'rejected', detail: '파일이 아니에요' };
  if (path.basename(originalPath).includes('.cw-analysis-')) return { status: 'rejected', detail: '이미 분석 사본이에요 — 원본을 골라 주세요(사본의 사본은 만들지 않음)' };
  const originalSha256 = await sha256File(originalPath);
  const dir = path.dirname(originalPath);
  let copyPath = null;
  for (let n = 1; n <= MAX_TRIES && !copyPath; n++) {
    const candidate = path.join(dir, copyName(originalPath, now, n));
    try { await fs.promises.copyFile(originalPath, candidate, fs.constants.COPYFILE_EXCL); copyPath = candidate; } catch (e) {
      if (e.code !== 'EEXIST') {
        // 복사 도중 실패(디스크 가득 등)면 덜 만든 파일이 남을 수 있다 — 몰래 지우지 않고 그 경로를 알려 줌(사람이 지움)
        const partial = fs.existsSync(candidate) ? ` 덜 만든 사본이 남았을 수 있어요: ${candidate} (우리가 만든 것 — 지워도 돼요).` : '';
        return { status: 'failed', detail: `사본을 못 만들었어요(${e.code || e.message}) — 원본 폴더에 쓸 수 없을 수 있어요. 원본은 그대로예요.${partial}` };
      }
    }
  }
  if (!copyPath) return { status: 'failed', detail: `같은 이름의 사본이 ${MAX_TRIES}개 넘게 있어요 — 원본은 그대로예요` };
  const copySha256 = await sha256File(copyPath);
  const originalShaAfter = await sha256File(originalPath);
  const st1 = await fs.promises.stat(originalPath);
  const record = {
    id: crypto.randomUUID(), app, originalPath, originalSha256, copyPath, copySha256, copiedAt: now, size: st0.size,
    originalUnchanged: originalShaAfter === originalSha256 && st1.size === st0.size && st1.mtimeMs === st0.mtimeMs,
  };
  if (copySha256 !== originalSha256) return { status: 'copy-mismatch', record, detail: `사본 지문이 원본과 달라요 — 사본(${copyPath})을 쓰지 마세요` };
  if (!record.originalUnchanged) return { status: 'original-changed', record, detail: '복사하는 사이 원본이 바뀌었어요(다른 프로그램이 저장 중?) — 다시 만들어 주세요' };
  return { status: 'ok', record };
}

/** 앱 데이터 폴더의 기록(최근 MAX_RECORDS개). 깨진 파일이면 빈 목록으로(작업을 막지 않음) — 원본·사본 파일은 기록과 무관하게 그대로. */
function createIntakeStore(file) {
  const read = () => {
    try {
      const v = JSON.parse(fs.readFileSync(file, 'utf8'));
      return Array.isArray(v) ? v.filter((r) => r && typeof r.id === 'string' && typeof r.copyPath === 'string' && typeof r.originalPath === 'string' && /^[0-9a-f]{64}$/.test(r.originalSha256) && /^[0-9a-f]{64}$/.test(r.copySha256)) : [];
    } catch { return []; }
  };
  const write = (list) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list.slice(-MAX_RECORDS), null, 1));
    fs.renameSync(tmp, file);
  };
  return { list: read, add(r) { write([...read().filter((x) => x.id !== r.id), r]); }, get(id) { return read().find((r) => r.id === id) || null; } };
}

/**
 * IPC 쪽 묶음. pickFile = (app|null) => Promise<string|null>(사람이 고른 원본 경로 — 운영체제 열기 창, main.cjs가 줌. app = 열기 창 필터).
 * pick(): 사람이 고름 → 사본 · list(): 기록 · check({id, openPath}): 열린 파일이 기록의 사본/원본일 때만 다시 잼.
 */
function createSourceIntake({ storeFile, pickFile, now = () => Date.now(), platform = process.platform }) {
  const store = createIntakeStore(storeFile);
  const safe = (fn) => async (input) => { try { return await fn(input); } catch (e) { return { status: 'error', detail: String((e && e.message) || e).slice(0, 300) }; } };
  return {
    // 렌더러는 **어느 프로그램 파일을 고를지**(열기 창 필터)만 말할 수 있고, 경로는 정하지 못함 — 사람이 열기 창에서 고름
    pick: safe(async (input) => {
      if (input !== undefined && input !== null && (typeof input !== 'object' || Object.keys(input).some((k) => k !== 'app') || (input.app !== undefined && !APPS.has(input.app)))) return { status: 'rejected', detail: '받는 값은 {app}뿐이에요(원본은 사람이 열기 창에서 고름)' };
      const wantApp = (input && input.app) || null;
      const chosen = await pickFile(wantApp);
      if (!chosen) return { status: 'cancelled' };
      const r = await makeAnalysisCopy(chosen, now(), wantApp);
      if (r.record) store.add(r.record);
      return r;
    }),
    list: safe(async () => ({ status: 'ok', intakes: store.list() })),
    check: safe(async (input) => {
      if (!input || typeof input !== 'object' || Object.keys(input).some((k) => k !== 'id' && k !== 'openPath')) return { status: 'rejected', detail: '{id, openPath}만' };
      const { id, openPath } = input;
      if (typeof id !== 'string' || id.length > 64 || typeof openPath !== 'string' || openPath.length < 1 || openPath.length > 1024) return { status: 'rejected', detail: 'id·openPath 모양이 아니에요' };
      const r = store.get(id);
      if (!r) return { status: 'unknown-id' };
      const matches = samePath(openPath, r.copyPath, platform) ? 'copy' : samePath(openPath, r.originalPath, platform) ? 'original' : null;
      if (!matches) return { status: 'other-file', detail: '열린 파일이 이 기록의 사본도 원본도 아니에요 — 읽지 않았어요' };
      let openSha256, originalShaNow = null;
      try { openSha256 = await sha256File(matches === 'copy' ? r.copyPath : r.originalPath); } catch (e) { return { status: 'missing', detail: `열린 파일을 디스크에서 못 찾아요(${e.code || e.message}) — 저장 안 한 새 파일?` }; }
      try { originalShaNow = await sha256File(r.originalPath); } catch { originalShaNow = null; }
      return { status: 'ok', matches, openSha256, originalShaNow, record: r };
    }),
    // PK-15 요청 1절: 기록한 Max 사본만 읽음(원본은 다시 열지 않음) + 그 폴더의 이름 맞는 이웃 파일(추상화·gen·js — Q2: 사본 폴더 = 원본 폴더라 이름이 그대로 찾아짐).
    readMaxpat: safe(async (input) => {
      if (!input || typeof input !== 'object' || Object.keys(input).some((k) => k !== 'id' && k !== 'want')) return { status: 'rejected', detail: '{id, want}만' };
      if (typeof input.id !== 'string' || input.id.length > 64 || (input.want !== undefined && !Array.isArray(input.want))) return { status: 'rejected', detail: 'id·want 모양이 아니에요' };
      const r = store.get(input.id);
      if (!r || r.app !== 'max') return { status: 'unknown-id' };
      let st;
      try { st = await fs.promises.stat(r.copyPath); } catch (e) { return { status: 'missing', detail: `사본을 못 찾아요(${e.code || e.message}) — 지워졌나요?` }; }
      if (!st.isFile() || st.size > MAXPAT_MAX) return { status: 'rejected', detail: '파일이 아니거나 4 MB보다 커요' };
      const bytes = await fs.promises.readFile(r.copyPath);
      const sha = crypto.createHash('sha256').update(bytes).digest('hex');
      if (sha !== r.copySha256) return { status: 'copy-changed', detail: '사본이 기록 뒤 바뀜(누가 Max에서 저장?) — 새 사본을 만들어 주세요' };
      const dir = path.dirname(r.copyPath), bundle = {}, skipped = [];
      for (const want of (input.want || []).slice(0, NEIGHBORS_MAX)) {
        if (typeof want !== 'string' || !NEIGHBOR_NAME.test(want) || want.includes('..') || want.startsWith('.') || want.includes('.cw-analysis-')) { skipped.push(String(want).slice(0, 120)); continue; }
        const p = path.join(dir, want);
        if (path.dirname(p) !== dir) { skipped.push(want); continue; }
        try {
          const s = await fs.promises.lstat(p); // 심볼릭 링크는 따라가지 않음(그 폴더 밖을 읽는 통로가 되지 않게)
          if (s.isFile() && s.size <= NEIGHBOR_MAX) bundle[want] = await fs.promises.readFile(p, 'utf8'); else skipped.push(want);
        } catch { /* 없는 이웃 — bundle에 없음 = 앱이 "없음"으로 말함 */ }
      }
      return { status: 'read', name: path.basename(r.originalPath), text: bytes.toString('utf8'), sha256Bytes: sha, record: r, bundle, skipped };
    }),
  };
}

module.exports = { makeAnalysisCopy, createIntakeStore, createSourceIntake, sha256File, copyName, samePath, kindOf };
