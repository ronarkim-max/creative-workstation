'use strict';
// LIB-STORE-Q (사용자 승인 2026-11-07 "전부 허용할게", 권장안 C): 라이브러리를 사용자 폴더의 **파일**로.
//  - 위치: 문서/Creative-Workstation/Library (사람이 직접 백업·옮기기 가능). 앱은 이 폴더 밖에 쓰지 않는다.
//  - library.json = 목록(라이브러리 상태 JSON). 잡은 것마다 들어 있던 작품 JSON은 blobs/<sha256>.json에 **한 번만**(같은 내용 중복 제거).
//  - 쓰기는 원자적: 임시 파일에 다 쓴 뒤 이름 바꾸기 — 쓰는 중 꺼져도 원래 library.json은 그대로(임시 파일만 남음).
//  - 지우지 않음: 목록에서 빠진 blob 파일도 지우지 않는다(되돌릴 길을 남김 — 사람이 폴더에서 지울 수 있음).
//  - 크기 상한: 한 번 쓰기 64MB. 렌더러는 글(JSON)만 넘기고 경로를 정하지 못한다(CW-207 신뢰 경계).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_WRITE = 64 * 1024 * 1024;
const BLOB = /^@blob:([0-9a-f]{64})$/;

function atomicWrite(file, text) {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

function createLibraryStore(dir) {
  const blobs = path.join(dir, 'blobs'), index = path.join(dir, 'library.json');
  const ensure = () => fs.mkdirSync(blobs, { recursive: true });
  return {
    dir,
    /** 목록 글(작품 JSON을 다시 채움). 없으면 null. 망가졌으면 { error } (지우지 않음) */
    read() {
      if (!fs.existsSync(index)) return { json: null };
      let state;
      try { state = JSON.parse(fs.readFileSync(index, 'utf8')); } catch (e) { return { error: `library.json을 읽을 수 없어요: ${e.message}` }; }
      const missing = [];
      for (const item of Array.isArray(state && state.items) ? state.items : []) {
        const rec = item && item.record, m = rec && typeof rec.projectJson === 'string' && BLOB.exec(rec.projectJson);
        if (!m) continue;
        const f = path.join(blobs, `${m[1]}.json`);
        try { rec.projectJson = fs.readFileSync(f, 'utf8'); } catch { missing.push(m[1]); rec.projectJson = ''; }
      }
      return { json: JSON.stringify(state), missing };
    },
    /** 목록 글을 받아 작품 JSON은 blob으로 빼고 원자적으로 씀 */
    write(json) {
      if (typeof json !== 'string' || json.length > MAX_WRITE) return { ok: false, message: '라이브러리가 너무 커서(64MB 넘음) 쓰지 않았어요' };
      let state;
      try { state = JSON.parse(json); } catch { return { ok: false, message: '라이브러리 글이 JSON이 아니에요' }; }
      if (!state || state.version !== 1) return { ok: false, message: '라이브러리 형식이 달라요' };
      ensure();
      let newBlobs = 0;
      for (const item of Array.isArray(state.items) ? state.items : []) {
        const rec = item && item.record;
        if (!rec || typeof rec.projectJson !== 'string' || !rec.projectJson || BLOB.test(rec.projectJson)) continue;
        const h = crypto.createHash('sha256').update(rec.projectJson).digest('hex'), f = path.join(blobs, `${h}.json`);
        if (!fs.existsSync(f)) { atomicWrite(f, rec.projectJson); newBlobs++; }
        rec.projectJson = `@blob:${h}`;
      }
      atomicWrite(index, JSON.stringify(state));
      return { ok: true, newBlobs };
    },
    info() {
      let bytes = 0, files = 0;
      const walk = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { files++; bytes += fs.statSync(p).size; } } };
      walk(dir);
      return { dir, bytes, files };
    },
  };
}

module.exports = { createLibraryStore, MAX_WRITE };
