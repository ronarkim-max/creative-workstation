'use strict';
/* 시험 도우미(제품 코드 아님) — desktop/cm-route.test.cjs CM-05 경쟁 시험이 쓴다. *.test.cjs가 아니라서 그 자체로는 돌지 않는다. */
// FX-15(W1 11-26): 경쟁 시험의 순서를 시간(sleep 30ms · 부름 시각 겹침)이 아니라 **사건 순서**로 잡는다 — 판정은 그대로.
// 부하가 크면 A의 run 시작(격리 실행기 띄우기)이 30ms를 넘겨 B가 먼저 lock을 잡거나, A가 B보다 먼저 다 끝나 '기다림·stale'이 안 생겼다(c 1/4 실패 재현, 부하 12~18).
// orderRace: A가 lock을 잡은 뒤에 B를 시작하고(bStart), A의 엔진 쓰기(pd_apply)는 B가 그 자원을 청할 때까지(또는 열쇠 `release`가 올 때까지) 멈춘다.
function orderRace(locks, srvA, { releaseOn = null, gateMs = 30000 } = {}) {
  let aHolder = null, aHeld, bAsked;
  const held = new Promise((r) => { aHeld = r; }), asked = new Promise((r) => { bAsked = r; });
  const oAll = locks.acquireAll, oOne = locks.acquire, oCall = srvA.callTool;
  const see = (holder) => { if (aHolder && holder !== aHolder) bAsked(); };
  locks.acquireAll = (list, holder, o) => { see(holder); const p = oAll.call(locks, list, holder, o); p.then((a) => { if (a.ok && !aHolder) { aHolder = holder; aHeld(); } }); return p; };
  locks.acquire = (r, holder, o) => { see(holder); return oOne.call(locks, r, holder, o); };
  const gate = releaseOn || asked;
  const timeout = () => new Promise((_, no) => { const t = setTimeout(() => no(new Error(`순서 문: ${gateMs}ms 안에 상대 run이 오지 않음(기다림·병렬이 아님)`)), gateMs); t.unref?.(); });
  srvA.callTool = async (tool, args) => { if (tool === 'pd_apply' && aHolder) await Promise.race([gate, timeout()]); return oCall.call(srvA, tool, args); };
  return { aHeld: held, restore: () => { locks.acquireAll = oAll; locks.acquire = oOne; srvA.callTool = oCall; } };
}

module.exports = { orderRace };
