'use strict';
// AUTOSAVE-DISK-01(2026-11-25 · 사용자 결정 요청표 97 "자동 저장을 디스크 파일로도" · CRASH-REC-01 이어서):
// 자동 저장(저장하지 않은 작업)과 직전 작업을 이 컴퓨터 저장소(localStorage · 출처당 약 10 MB 한도) **말고도** 앱 데이터 폴더의 파일로 남긴다.
// - 자리: userData/autosave/<칸>-<시각>-<순번>.json (사람의 작품 파일·작품 폴더는 건드리지 않음 — 앱이 만든 사본만)
// - 원자적 쓰기: 같은 폴더 임시 파일(.tmp)에 다 쓴 뒤 이름 바꾸기 — 쓰다 꺼져도 앞의 파일은 그대로
// - 칸마다 최근 KEEP개만 돌려 씀(가장 오래된 우리 .json부터 지움) · 한 기록 MAX_BYTES 넘으면 쓰지 않고 그렇다고 답함
// - 읽기: 가장 새 것부터 모양을 보고, 깨진 파일은 지우지 않고 이름 끝에 .broken을 붙여 옆에 두고 그 수를 알림
// 작품 내용의 엄격한 검사(parseProject)는 화면(recovery.ts)이 한다 — 여기는 기록 겉모양({v:1, at, dirty, project})만.
const path = require('node:path');
const fsp = require('node:fs/promises');

// FX-02(11-26): 버전(실험 갈래) 기록도 같은 길로 — 칸 'versions'·'previous-versions'(기록 겉모양 {v:1, at, workId, versions:[…]})
const SLOTS = new Set(['autosave', 'previous', 'versions', 'previous-versions']);
const KEEP = 5;
const MAX_BYTES = 64 * 1024 * 1024;
const NAME = /^(autosave|previous|versions|previous-versions)-(\d{15})-(\d{4})\.json$/;
const VERSION_SLOTS = new Set(['versions', 'previous-versions']);

function shapeOk(text, slot = 'autosave') {
  try {
    const r = JSON.parse(text);
    if (!r || r.v !== 1 || !Number.isFinite(r.at)) return false;
    return VERSION_SLOTS.has(slot) ? typeof r.workId === 'string' && Array.isArray(r.versions) : typeof r.dirty === 'boolean' && typeof r.project === 'string';
  } catch { return false; }
}

function createAutosaveDisk({ dir, fs = fsp, keep = KEEP, maxBytes = MAX_BYTES } = {}) {
  let seq = 0;
  const chains = new Map(); // 칸마다 쓰기를 한 줄로(겹쳐 쓰다 순서가 뒤집히지 않게)
  const mine = async (slot) => { try { return (await fs.readdir(dir())).filter((f) => { const m = NAME.exec(f); return !!m && m[1] === slot; }).sort(); } catch { return []; } };

  async function writeNow(slot, at, text) {
    const d = dir();
    await fs.mkdir(d, { recursive: true });
    seq = (seq + 1) % 10000;
    const name = `${slot}-${String(Math.max(0, Math.floor(at))).padStart(15, '0')}-${String(seq).padStart(4, '0')}.json`;
    const tmp = path.join(d, `${name}.tmp`);
    await fs.writeFile(tmp, text, 'utf8');
    await fs.rename(tmp, path.join(d, name));
    const old = (await mine(slot)).slice(0, -keep);
    for (const f of old) { try { await fs.unlink(path.join(d, f)); } catch { /* 이미 없음 */ } }
    return { status: 'written', file: name };
  }

  /** 기록 하나 쓰기. text = 화면이 만든 자동 저장 기록 그대로 */
  function write({ slot, at, text } = {}) {
    if (!SLOTS.has(slot)) return Promise.resolve({ status: 'rejected', detail: '모르는 칸' });
    if (typeof text !== 'string' || !Number.isFinite(at)) return Promise.resolve({ status: 'rejected', detail: '기록 모양이 달라요' });
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > maxBytes) return Promise.resolve({ status: 'too-big', bytes, max: maxBytes });
    if (!shapeOk(text, slot)) return Promise.resolve({ status: 'rejected', detail: '기록 모양이 달라요' });
    const run = (chains.get(slot) || Promise.resolve()).then(() => writeNow(slot, at, text)).catch((e) => ({ status: 'error', detail: String((e && e.code) || (e && e.message) || e) }));
    chains.set(slot, run);
    return run;
  }

  /** 가장 새 멀쩡한 기록. 깨진 것은 .broken으로 옆에 두고 센다(지우지 않음) */
  async function read({ slot } = {}) {
    if (!SLOTS.has(slot)) return { status: 'rejected', detail: '모르는 칸' };
    await (chains.get(slot) || Promise.resolve());
    const d = dir();
    let broken = 0;
    for (const f of (await mine(slot)).reverse()) {
      let text;
      try { text = await fs.readFile(path.join(d, f), 'utf8'); } catch { continue; }
      if (shapeOk(text, slot)) return { status: 'ok', text, file: f, broken };
      broken++;
      try { await fs.rename(path.join(d, f), path.join(d, `${f}.broken`)); } catch { /* 옮기지 못하면 그대로 둠 */ }
    }
    return { status: 'none', broken };
  }

  return { write, read };
}

/** main에서 한 줄: 채널 cw:autosave-disk({action:'write'|'read', …}) */
function wireApp(ipcMain, assertTrustedFrame, app) {
  const disk = createAutosaveDisk({ dir: () => path.join(app.getPath('userData'), 'autosave') });
  ipcMain.handle('cw:autosave-disk', (event, a) => {
    assertTrustedFrame(event);
    const action = a && a.action;
    return action === 'write' ? disk.write(a) : action === 'read' ? disk.read(a) : { status: 'rejected', detail: '모르는 일' };
  });
  return disk;
}

module.exports = { createAutosaveDisk, wireApp, KEEP, MAX_BYTES };
