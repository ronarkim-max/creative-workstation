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

const ALLOWED = new Map([['.blend', 'blender'], ['.toe', 'touchdesigner']]);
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
async function makeAnalysisCopy(originalPath, now = Date.now()) {
  if (typeof originalPath !== 'string' || !path.isAbsolute(originalPath)) return { status: 'rejected', detail: '절대 경로가 아니에요' };
  const app = kindOf(originalPath);
  if (!app) return { status: 'rejected', detail: '.blend 또는 .toe 파일만 사본을 만들어요' };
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
 * IPC 쪽 묶음. pickFile = () => Promise<string|null>(사람이 고른 원본 경로 — 운영체제 열기 창, main.cjs가 줌).
 * pick(): 사람이 고름 → 사본 · list(): 기록 · check({id, openPath}): 열린 파일이 기록의 사본/원본일 때만 다시 잼.
 */
function createSourceIntake({ storeFile, pickFile, now = () => Date.now(), platform = process.platform }) {
  const store = createIntakeStore(storeFile);
  const safe = (fn) => async (input) => { try { return await fn(input); } catch (e) { return { status: 'error', detail: String((e && e.message) || e).slice(0, 300) }; } };
  return {
    pick: safe(async (input) => {
      if (input !== undefined && input !== null && (typeof input !== 'object' || Object.keys(input).length)) return { status: 'rejected', detail: '받는 값이 없어요(원본은 사람이 열기 창에서 고름)' };
      const chosen = await pickFile();
      if (!chosen) return { status: 'cancelled' };
      const r = await makeAnalysisCopy(chosen, now());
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
  };
}

module.exports = { makeAnalysisCopy, createIntakeStore, createSourceIntake, sha256File, copyName, samePath, kindOf };
