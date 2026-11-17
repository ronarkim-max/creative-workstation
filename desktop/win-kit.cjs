'use strict';
/**
 * WIN-KIT-01 (2026-11-17, R4-FINISH 2차 — 사용자 "나머지 r4 작업 병렬로 … 계속 반복해서 r4를 끝내는걸 목표로"):
 * Windows 실행본 실측(CW-107 · CW-203 · CW-204 · CW-207 · CW-405 · PK-05 · CW-906 · PK-19)용 main 쪽 고리.
 * **시험 기록(CW_DEVICE_LOG)이 켜졌을 때만** 무언가를 한다 — 꺼져 있으면 모든 함수가 원래 동작 그대로(사용자 PC에 흔적 없음).
 *
 *  - libraryDir(): CW_DEVICE_LOG와 CW_WIN_KIT_LIBRARY가 둘 다 있을 때만 시험 라이브러리 폴더(사용자 문서/Creative-Workstation/Library를 건드리지 않게).
 *  - timedLibrary(): 라이브러리 읽기·쓰기의 걸린 시간·크기·오류 유무를 기록(글 내용은 남기지 않음) — CW-204 성능 · CW-107 라이브러리 손상.
 *  - bulkProbe(): 화면이 만든 대량 라이브러리 글을 **따로 만든 시험 저장소**(시험 라이브러리 폴더/bulk-probe-…)에 쓰고 다시 읽어 시간을 잰다 — 앱이 쓰는 라이브러리는 그대로.
 *  - secondInstance(): 같은 프로필로 두 번째 실행이 들어옴(CW-203 창 중복) — 기록만.
 *  - pictureStart(): TD 화면 받기 포트를 못 열면(다른 프로그램이 먼저 잡음 — CW-207) 오류 글을 기록(포트 번호·오류 코드만).
 */
const fs = require('node:fs'), path = require('node:path');

function createWinKit({ deviceLog, env = process.env, now = () => Date.now(), createLibraryStore }) {
  const on = !!deviceLog;
  const testLibrary = on && typeof env.CW_WIN_KIT_LIBRARY === 'string' && env.CW_WIN_KIT_LIBRARY ? env.CW_WIN_KIT_LIBRARY : null;
  return {
    on,
    testLibrary,
    /** 시험이면 시험 폴더, 아니면 원래 폴더(fallback) */
    libraryDir(fallback) { return testLibrary ?? fallback; },
    /** 라이브러리 읽기/쓰기를 감싸 기록(동작·답은 그대로) */
    timedLibrary(kind, run, bytes) {
      if (!on) return run();
      const t0 = now();
      let r, error = null;
      try { r = run(); } catch (e) { error = String(e && e.message || e).slice(0, 200); throw e; } finally {
        const rr = r && typeof r === 'object' ? r : {};
        deviceLog.note({ kind, ms: now() - t0, bytes: typeof bytes === 'number' ? bytes : typeof rr.json === 'string' ? rr.json.length : null, ok: !error && !rr.error && rr.ok !== false, hasError: !!(error || rr.error), missing: Array.isArray(rr.missing) ? rr.missing.length : null, test: !!testLibrary });
      }
      return r;
    },
    /** CW-204: 대량 글 → 따로 만든 시험 저장소에 쓰기 → 다시 읽기. 시험 라이브러리 폴더가 없으면 하지 않음(사용자 문서 폴더에 쓰지 않음) */
    bulkProbe(json) {
      if (!on || !testLibrary) return { status: 'off', detail: '시험 라이브러리 폴더(CW_WIN_KIT_LIBRARY)가 없어 하지 않았어요' };
      if (typeof json !== 'string') throw new TypeError('bulk probe needs library JSON text');
      const dir = path.join(testLibrary, `bulk-probe-${new Date(now()).toISOString().replace(/[:.]/g, '-')}`);
      const store = createLibraryStore(dir);
      const t0 = now(); const w = store.write(json); const writeMs = now() - t0;
      const t1 = now(); const r = store.read(); const readMs = now() - t1;
      const info = store.info();
      const out = { status: w.ok ? 'measured' : 'write-failed', writeMs, readMs, bytes: json.length, files: info.files, diskBytes: info.bytes, newBlobs: w.newBlobs ?? 0, readBack: typeof r.json === 'string' ? r.json.length : 0, missing: Array.isArray(r.missing) ? r.missing.length : null, message: w.ok ? undefined : w.message };
      deviceLog.note({ kind: 'bulk-probe', ...out, json: undefined });
      return { ...out, json: r.json ?? null };
    },
    /** TD 화면 받기 상태 글(connected·waiting·refused:bad-token 등 — 짧은 상태 글만) · CW-207 가짜 연결 거절을 보려고 */
    pictureState(state) { if (on && typeof state === 'string') deviceLog.note({ kind: 'picture-state', state: state.slice(0, 60) }); },
    secondInstance() { if (on) deviceLog.note({ kind: 'second-instance' }); },
    /** TD 화면 받기 시작을 감싸 실패(포트 잡힘 등)를 기록 */
    pictureStart(port, run) {
      if (!on) return run();
      return Promise.resolve().then(run).then(
        (v) => { deviceLog.note({ kind: 'picture-port', port, ok: true, status: v && v.status ? String(v.status) : null }); return v; },
        (e) => { const m = String(e && e.message || e); deviceLog.note({ kind: 'picture-port', port, ok: false, inUse: /EADDRINUSE|in use|사용 중/i.test(m), error: m.slice(0, 200) }); throw e; },
      );
    },
  };
}

/** 시험 라이브러리 폴더가 있는지(키트가 만듦) — 없으면 만든다(시험 폴더 안에서만) */
function ensureDir(dir) { if (dir) fs.mkdirSync(dir, { recursive: true }); }

module.exports = { createWinKit, ensureDir };
