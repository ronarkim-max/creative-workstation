'use strict';
/**
 * 실기기 시험 기록(DEVICE-KIT-01, 2026-11-16) — **시험할 때만** 켜짐: 환경 변수 CW_DEVICE_LOG에 폴더가 있을 때만(없으면 아무 일도 안 함 — 사용자 PC에 흔적 없음).
 * 왜: R4의 외부 앱 실측(PK-02·PK-03·PK-06·PK-18·CW-103·CW-105·CW-106)은 "실제 프로그램이 그 호출을 받아 주었나·얼마나 걸렸나·끊겼다가 돌아왔나"가
 * 판정 근거인데, 포장된 실행본은 원격 디버깅을 거절해(FUSE-01) 바깥에서 볼 수 없다. 그래서 main이 외부 앱 호출(IPC)마다 한 줄 JSON을 남긴다.
 *
 * 남기는 것: 시각(ms) · 채널 · 걸린 시간 · 성공/실패 · 답의 status · 답의 **모양**(최상위 숫자·글 상태·배열 길이만 — 값·이름·경로 글은 남기지 않음,
 * 단 외부 대상 경로(`/CW_Probe` 같은 우리 시험 대상)는 판정에 필요해 남김) · 그림 흐름의 첫 장 모양(폭·높이·방향·알파 있음)과 30초마다 장 수.
 * 남기지 않는 것: AI 요청 글·로컬 모델 답·파일 내용·그림 픽셀(개인 정보일 수 있음).
 * 판정은 app/tools/device-verdict.ts가 이 기록 + integrations/device-kit/out/*.json으로 한다(원문 수용 조건과 대조).
 */
const fs = require('node:fs'), path = require('node:path');

/** 답의 모양만: 최상위 키 중 숫자·불·짧은 상태 글(status·kind·phase·result)과 배열 길이 · 한 단계 아래 객체는 키 수만 */
function shapeOf(x) {
  if (x === null || x === undefined) return null;
  if (typeof x !== 'object') return typeof x === 'number' || typeof x === 'boolean' ? x : typeof x;
  if (Array.isArray(x)) return { length: x.length };
  const out = {};
  for (const [k, v] of Object.entries(x).slice(0, 40)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && /^(status|kind|phase|result|state|reason|code)$/.test(k)) out[k] = v.slice(0, 80);
    else if (Array.isArray(v)) out[k] = { length: v.length };
    else if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) out[k] = { keys: Object.keys(v).length };
  }
  return out;
}
/** 요청에서 남길 것: 외부 대상 경로(우리 시험 대상)·값 이름·숫자 값만 — 글 내용(AI 요청 등)은 남기지 않음 */
function targetOf(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const t = {};
  for (const k of ['path', 'par', 'chan', 'program', 'op', 'scene', 'camera', 'build', 'action', 'opId', 'target']) if (typeof payload[k] === 'string' && payload[k].length < 200 && !/[\r\n]/.test(payload[k])) t[k] = payload[k];
  if (typeof payload.value === 'number' && Number.isFinite(payload.value)) t.value = payload.value;
  return Object.keys(t).length ? t : null;
}
/** 남기지 않을 채널(글 내용이 개인 정보일 수 있음) — 걸린 시간·성공만 */
const PRIVATE = new Set(['cw:local-ai', 'cw:local-ai-routes', 'cw:local-ai-plan', 'cw:laya-classify', 'cw:save-render']);

function createDeviceLog(dir, now = () => Date.now()) {
  if (!dir) return null;
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `device-log-${new Date(now()).toISOString().replace(/[:.]/g, '-')}.jsonl`);
  const write = (obj) => { try { fs.appendFileSync(file, JSON.stringify(obj) + '\n'); } catch { /* 시험 기록이 막혀도 앱은 계속 */ } };
  write({ t: now(), kind: 'start', pid: process.pid, platform: process.platform });
  const frameStats = new Map(); // stream → { first: shape|null, count, since }
  return {
    file,
    /** IPC 처리 하나를 재며 감쌈 — 답·오류는 그대로 돌려줌(동작을 바꾸지 않음) */
    wrap(channel, payload, run) {
      const t0 = now(), base = { t: t0, kind: 'call', channel, target: PRIVATE.has(channel) ? null : targetOf(payload) };
      let r;
      try { r = run(); } catch (e) { write({ ...base, ms: now() - t0, ok: false, error: String(e && e.message || e).slice(0, 200) }); throw e; }
      return Promise.resolve(r).then(
        (v) => { const st = v && typeof v === 'object' && typeof v.status === 'string' ? v.status : null; write({ ...base, ms: now() - t0, ok: !(st && /^(error|failed|refused|rejected|unknown|offline|timeout)/.test(st)), status: st, reply: PRIVATE.has(channel) ? null : shapeOf(v) }); return v; },
        (e) => { write({ ...base, ms: now() - t0, ok: false, error: String(e && e.message || e).slice(0, 200) }); throw e; },
      );
    },
    /** 그림 흐름: 첫 장 모양 + 30초마다 장 수 */
    frame(stream, meta) {
      let s = frameStats.get(stream);
      if (!s) { s = { count: 0, since: now() }; frameStats.set(stream, s); write({ t: now(), kind: 'frame-first', stream, meta: shapeOf(meta) }); }
      s.count++;
      if (now() - s.since >= 30000) { write({ t: now(), kind: 'frame-rate', stream, frames: s.count, seconds: (now() - s.since) / 1000 }); s.count = 0; s.since = now(); }
    },
    /** 연결 상태 바뀜(끊김·다시 이어짐) */
    state(stream, state) { write({ t: now(), kind: 'state', stream, state: shapeOf(state) }); },
    /** 화면 쪽 판정(그림 방향 시험 등) — 작은 객체만(main이 크기 검사), 글은 200자로 자름 */
    note(obj) { write({ t: now(), kind: 'note', note: JSON.parse(JSON.stringify(obj, (_k, v) => (typeof v === 'string' ? v.slice(0, 200) : v))) }); },
  };
}

/** main이 쓰는 입구: CW_DEVICE_LOG가 없으면 null(아무 일도 안 함) */
function fromEnv(env = process.env) { return env.CW_DEVICE_LOG ? createDeviceLog(env.CW_DEVICE_LOG) : null; }

module.exports = { createDeviceLog, fromEnv, shapeOf, targetOf, PRIVATE };
