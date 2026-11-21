'use strict';
// PICK-APPS-01(사용자 11-21 12:07 "맨 처음에 시작할 때 블렌더 터디 퓨어데이터 맥스 중에서 뭘 사용할지 체크할 수 있게 하고"):
// 사람이 이번 부름에 쓸 바깥 프로그램을 고른다. 안 고르면(undefined) 예전처럼 Claude가 요청을 보고 고름(AUTO-OPEN-01 09:24).
// 고르면 고른 것의 MCP 도구만 붙이고, 안 고른 앱은 깨우지도(켜지도) 않는다. 긴 부름 전에 고른 앱이 정말 붙는지 빨리 본다(check).
const APPS = Object.freeze(['blender', 'td', 'pd', 'max']);
const NAMES = Object.freeze({ blender: 'Blender', td: 'TouchDesigner', pd: 'Pure Data', max: 'Max' });
const OFF_WHY = '이번에는 사람이 빼기로 골랐어요';

/** 화면이 보낸 고르기 검사 — undefined(알아서) 또는 겹치지 않는 APPS 부분 목록(빈 목록 = 바깥 앱 없이 앱 안 작품만) */
function normalizeApps(apps) {
  if (apps === undefined) return undefined;
  if (!Array.isArray(apps) || apps.length > APPS.length) throw new TypeError('apps must be an array of blender, td, pd, max');
  const seen = new Set();
  for (const a of apps) { if (!APPS.includes(a) || seen.has(a)) throw new TypeError('apps must be an array of blender, td, pd, max'); seen.add(a); }
  return APPS.filter((a) => seen.has(a));
}
const chosen = (apps, k) => apps === undefined || apps.includes(k);

/**
 * 긴 부름 전의 빠른 확인 — 고른 앱마다 { ok, why }. Blender: 앱 안 Blender에 장면이 열려 있나 · Pd: 앱 안 Pd가 있나 ·
 * TD·Max: 붙어 있나(안 붙어 있으면 그 앱만 깨우고 잠깐 기다림 — AUTO-OPEN-01). 고르지 않은 앱은 묻지도 깨우지도 않음.
 */
async function checkApps({ car = null, pd = null, ensure = null, wake = null } = {}, apps) {
  const list = normalizeApps(apps) ?? APPS, out = {};
  for (const k of list) {
    if (k === 'blender') {
      const st = car ? car.status() : null;
      out.blender = !st || st.kind === 'none' || st.state === 'missing' ? { ok: false, why: '앱 안 Blender가 없어요' } : !st.opened ? { ok: false, why: '앱 안 Blender에 열린 3D 장면이 없어요' } : { ok: true, why: '' };
    } else if (k === 'pd') out.pd = pd ? { ok: true, why: '' } : { ok: false, why: '앱 안 Pd가 없어요' };
    else {
      if (!ensure) { out[k] = { ok: false, why: 'MCP 허브가 없어요' }; continue; }
      let e = await ensure(k).catch((x) => ({ ok: false, detail: x.message }));
      if (!e.ok && wake) { const w = await wake(k).catch((x) => ({ ok: false, detail: x.message })); e = w.ok ? await ensure(k).catch((x) => ({ ok: false, detail: x.message })) : { ok: false, detail: w.detail || e.detail }; }
      out[k] = e.ok ? { ok: true, why: '' } : { ok: false, why: String(e.detail || '이어져 있지 않아요').slice(0, 200) };
    }
  }
  return out;
}

/** noteFor에 덧붙일 줄 — 사람이 고른 것을 Claude에게 정직하게 */
function appsNote(apps) {
  if (apps === undefined) return null;
  const on = apps.map((a) => NAMES[a]), off = APPS.filter((a) => !apps.includes(a)).map((a) => NAMES[a]);
  return `The person chose which programs to use this time: ${on.length ? on.join(', ') : 'none outside Renat Table (build only in the app itself)'}.${off.length ? ` The person chose NOT to use: ${off.join(', ')} — do not build there, do not add build steps for them, and do not mention them in the summary.` : ''}`;
}

module.exports = { APPS, NAMES, OFF_WHY, normalizeApps, chosen, checkApps, appsNote };
