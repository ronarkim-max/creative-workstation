'use strict';
/* 시험 도우미(제품 코드 아님) — desktop/cm-route.test.cjs CM-05 경쟁 시험이 쓴다. *.test.cjs가 아니라서 그 자체로는 돌지 않는다. */
// FX-15(W1 11-26): 경쟁 시험의 순서를 시간(sleep 30ms · 부름 시각 겹침)이 아니라 **사건 순서**로 잡는다 — 판정은 그대로.
// 부하가 크면 A의 run 시작(격리 실행기 띄우기)이 30ms를 넘겨 B가 먼저 lock을 잡거나, A가 B보다 먼저 다 끝나 '기다림·stale'이 안 생겼다(c 1/4 실패 재현, 부하 12~18).
// orderRace: A가 lock을 잡은 뒤에 B를 시작하고(bStart), A의 엔진 쓰기(pd_apply)는 B가 그 자원을 청할 때까지(또는 열쇠 `release`가 올 때까지) 멈춘다.
// see는 **A가 잡은 자원**을 청할 때만 문을 연다(다른 자원 요청은 무시). hold:
//   'asked'(기본) — B가 그 자원을 청하면 A의 쓰기를 풂(B는 A가 끝날 때까지 기다리는 경로: a·c)
//   'answered' — B의 그 청이 **답을 받을 때까지**(b: B의 기다림 한도가 끝나 locked로 거절될 때까지) A가 첫 쓰기 앞에서 lock을 쥔 채 멈춤 → A의 남은 쓰기가 한도보다 빨리 끝나 B가 잡는 일이 없음
//   releaseOn(Promise) — 그것이 풀릴 때(d: 다른 엔진에 C가 쓴 뒤)
// 7차: aHeld에도 gateMs 한도 · 잠금 API 거절을 aHeld 거절/bAnswered 답으로(시험: desktop/test-order-race.test.cjs)
function orderRace(locks, srvA, { hold = 'asked', releaseOn = null, gateMs = 30000 } = {}) {
  let aHolder = null, aRes = [], aHeld, aFail, bAsked, bAnswered;
  // 7차: A가 lock을 gateMs 안에 못 잡거나 잠금 API가 거절하면 held가 그 이유로 거절(전엔 한도 없이 시험 전체 시간 한도까지 매달림)
  const held = new Promise((r, no) => { aHeld = r; aFail = no; }), asked = new Promise((r) => { bAsked = r; }), answered = new Promise((r) => { bAnswered = r; });
  const oAll = locks.acquireAll, oOne = locks.acquire, oCall = srvA.callTool;
  const mine = (rs, holder) => aHolder && holder !== aHolder && rs.some((r) => aRes.includes(String(r)));
  // 7차: B의 청이 거절(reject)돼도 그 거절이 답(문이 열림 — 판정은 시험이 B의 결과로) · 처리 안 된 거절을 만들지 않음
  const see = (rs, holder, p) => { if (!mine(rs, holder)) return p; bAsked(); p.then((a) => bAnswered(a), (e) => bAnswered({ ok: false, error: String(e && e.message || e) })); return p; };
  locks.acquireAll = (list, holder, o) => {
    const p = oAll.call(locks, list, holder, o);
    if (!aHolder) p.then((a) => { if (a.ok && !aHolder) { aHolder = holder; aRes = (a.resources || []).map(String); aHeld(); } }, (e) => { if (!aHolder) aFail(new Error(`A의 lock 요청이 거절됨: ${e && e.message || e}`)); });
    return see(list || [], holder, p);
  };
  locks.acquire = (r, holder, o) => see([r], holder, oOne.call(locks, r, holder, o));
  const heldT = setTimeout(() => { if (!aHolder) aFail(new Error(`순서 문: ${gateMs}ms 안에 A가 lock을 잡지 못함(잠금이 안 끝나거나 ok가 아님)`)); }, gateMs); // unref 안 함: 기다리는 쪽이 이 한도로 끝나야 함(restore·잡힘에서 지움)
  held.then(() => clearTimeout(heldT), () => clearTimeout(heldT)); // 거절은 기다리는 쪽(시험)이 받음 — 여기서 처리 안 된 거절이 되지 않게
  const gate = releaseOn || (hold === 'answered' ? answered : asked);
  const timeout = () => new Promise((_, no) => { const t = setTimeout(() => no(new Error(`순서 문: ${gateMs}ms 안에 상대 run이 오지 않음(기다림·병렬이 아님)`)), gateMs); t.unref?.(); });
  srvA.callTool = async (tool, args) => { if (tool === 'pd_apply' && aHolder) await Promise.race([gate, timeout()]); return oCall.call(srvA, tool, args); };
  return { aHeld: held, bAnswered: answered, restore: () => { clearTimeout(heldT); locks.acquireAll = oAll; locks.acquire = oOne; srvA.callTool = oCall; } };
}

module.exports = { orderRace };
