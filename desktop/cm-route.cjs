'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-05 — 작업별 경로 고르기(설계 4절 표) · **순수 함수**(부작용 없음 — 같은 입력이면 같은 답, 시험으로 표 전체 확인).
 *
 *  | 상황                                   | 경로                 |
 *  | 단일 조회/수정(앱 하나 · 부름 하나)      | direct(직접 MCP·검증된 native) |
 *  | 반복·조건·데이터 변환·여러 부름          | code-mode            |
 *  | 여러 앱 공동 작업                        | code-mode(앱 단위 lock) |
 *  | 대량 생성                                | code-mode            |
 *  | 실시간 DSP·프레임별 계산                 | engine(기존 엔진 — 모델/worker를 sample callback에 넣지 않음) |
 *  | 모름(무엇을 부를지 아직 모름)             | code-mode + 기능 조회 먼저(search) |
 * 직접 호출은 escape hatch로 남긴다: 사람·AI가 `prefer:'direct'`를 주면 direct(단, 여러 앱·반복이면 그렇다는 경고를 이유에 적음 — 막지 않음).
 * `prefer:'code-mode'`도 존중(단일이어도). 사람이 뺀 앱(excluded)은 경로와 상관없이 건드리지 않는다 — 여기서는 그 앱을 계획에서 지우고 이유에 적음.
 * 고른 것·이유는 journal에 남긴다(noteRoute).
 *
 * @typedef {{ capability?: string, app?: string, effect?: 'read'|'write-owned'|'external-side-effect' }} PlannedCall
 * @param {{ calls?: PlannedCall[], apps?: string[], loop?: boolean, branches?: boolean, transform?: boolean, bulk?: number,
 *           realtime?: boolean, unknown?: boolean, prefer?: 'direct'|'code-mode', excluded?: string[] }} task
 * @returns {{ route: 'direct'|'code-mode'|'engine', why: string[], apps: string[], escapeHatch: boolean, searchFirst: boolean }}
 */
function chooseRoute(task = {}) {
  const t = task && typeof task === 'object' ? task : {};
  const excluded = new Set(Array.isArray(t.excluded) ? t.excluded.map(String) : []);
  const calls = (Array.isArray(t.calls) ? t.calls : []).filter((c) => c && typeof c === 'object' && !excluded.has(String(c.app || '')));
  const apps = [...new Set([...(Array.isArray(t.apps) ? t.apps.map(String) : []), ...calls.map((c) => String(c.app || '')).filter(Boolean)])].filter((a) => !excluded.has(a)).sort();
  const why = [];
  if (excluded.size) why.push(`사람이 뺀 앱은 안 건드림: ${[...excluded].sort().join(', ')}`);
  if (t.realtime) { why.push('실시간 DSP·프레임 계산 → 기존 엔진(AI worker는 실시간 callback 밖)'); return out('engine', why, apps, false, false); }
  const writes = calls.filter((c) => c.effect && c.effect !== 'read').length;
  const bulk = Number.isFinite(t.bulk) ? t.bulk : 0;
  const complex = [];
  if (calls.length > 1) complex.push(`부름 ${calls.length}개`);
  if (apps.length > 1) complex.push(`앱 ${apps.length}개(${apps.join('·')}) — 앱 단위 lock`);
  if (t.loop) complex.push('반복');
  if (t.branches) complex.push('조건 분기');
  if (t.transform) complex.push('데이터 변환');
  if (bulk > 1) complex.push(`대량 ${bulk}개`);
  const unknown = !!t.unknown || (!calls.length && !bulk);
  if (t.prefer === 'direct') {
    why.push('직접 호출을 골랐어요(escape hatch)');
    if (complex.length) why.push(`경고: ${complex.join(' · ')} — Code Mode가 기본인 작업이지만 막지 않음`);
    return out('direct', why, apps, true, false);
  }
  if (t.prefer === 'code-mode') { why.push('Code Mode를 골랐어요'); return out('code-mode', why, apps, false, unknown); }
  if (unknown) { why.push('무엇을 부를지 아직 모름 → Code Mode에서 기능 조회(search·describe) 먼저'); return out('code-mode', why, apps, false, true); }
  if (complex.length) { why.push(`복합 작업(${complex.join(' · ')}) → Code Mode`); return out('code-mode', why, apps, false, false); }
  why.push(`단일 ${writes ? '수정' : '조회'}(앱 ${apps[0] || '?'} · 부름 1개) → 직접 MCP/native`);
  return out('direct', why, apps, false, false);
}
function out(route, why, apps, escapeHatch, searchFirst) { return Object.freeze({ route, why: Object.freeze(why.slice()), apps: Object.freeze(apps.slice()), escapeHatch, searchFirst }); }

/** 고른 경로를 journal(cm-journal)의 그 run 칸에 남김 — run이 없으면(직접 호출) 고른 기록만 돌려줌 */
function noteRoute(journal, runId, decision, task = {}, chosen = decision.route) {
  const entry = { kind: 'route', chosen, recommended: decision.route, agree: chosen === decision.route, route: decision.route, why: decision.why.slice(0, 8), apps: decision.apps.slice(), escapeHatch: decision.escapeHatch, planned: Array.isArray(task.calls) ? task.calls.length : 0 };
  if (journal && runId && typeof journal.note === 'function') journal.note(runId, entry);
  return entry;
}

/** 끝난 run의 실제 부름(journal)으로 "이 작업에 맞는 길"을 다시 봄 → 고른 길(code-mode)과 함께 기록(맞았는지 CM-07 집계용) */
function noteRunRoute(journal, runId, chosen = 'code-mode') {
  const j = journal && journal.get ? journal.get(runId) : null; if (!j) return null;
  const calls = j.calls.filter((c) => c.status !== 'rejected').map((c) => ({ capability: c.capability, app: c.app, effect: c.effect }));
  return noteRoute(journal, runId, chooseRoute({ calls }), { calls }, chosen);
}

module.exports = { chooseRoute, noteRoute, noteRunRoute };
