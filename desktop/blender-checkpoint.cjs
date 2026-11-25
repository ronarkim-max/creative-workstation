'use strict';
/**
 * Blender 체크포인트(pin) 공통 부분 — Code Mode run(cm-run-tx.cjs)과 직접 MCP AI 부름(ai-mcp.cjs) 둘 다 씀(복제하지 않음).
 * 사용자 결정: 11-25 18:18 2번(32칸 한도 늘리기 금지 · 한 run = 한 거래 · 내부 변경 수와 사용자 Undo 수 분리) ·
 *             11-26 06:0x "직접 MCP AI 부름 Blender 32칸 = 코드로(권장) — 코드 모드 체크포인트 방식을 그대로 씀".
 * 사이드카 쪽 = integrations/blender_mcp_socket.py McpJournal(pin·restore·keep·unpin) · 설계 = docs/working/CODE_MODE_OPT_BLENDER_TX_20261125.md.
 *
 *  chainState  기록 사슬 검사(baseline 지문 → 기록마다 before = 앞 after → 마지막 after = 지금 지문) + 내 기록·남의 기록 가르기.
 *              끊기면 기록 밖 변경(사람의 화면 편집·실행기 재시작 등) — 되돌리면 그것까지 지워지므로 덮지 않음.
 *  restorePin  'mcp restore <pin>' → 다시 읽은 지문 = baseline일 때만 됨(아니면 unknown — 정직하게).
 *  callCheckpoint  직접 MCP AI 부름 하나 = 체크포인트 하나: begin(부름 시작 pin) · end(쓰기가 있으면 keep = 사용자 되돌리기 한 칸, 없으면 unpin) ·
 *              undo(사슬·남의 쓰기 검사 → restore · readback) · guard(체크포인트를 못 떴을 때 32번째 넘는 쓰기는 실행 전 거절 = 안전 중단).
 */
const LEGACY_MAX = 32; // 체크포인트 없는 직접 기록 칸(blender_mcp_socket.py MAX_ENTRIES) — 올리지 않음(사용자 결정)

/** 사이드카 'mcp log' → { hash, lastEntry, entries, pins } (못 읽으면 throw) */
async function readLog(car, gen) {
  const r = await car.internal({ type: 'mcp', action: 'log', gen });
  if (!r || !r.ok) throw new Error(`Blender 기록을 못 읽어요: ${(r && r.error) || '답 없음'}`);
  return { hash: String(r.hash), lastEntry: (r.entries || []).reduce((m, e) => Math.max(m, e.id), 0), entries: r.entries || [], pins: r.pins || [] };
}

/**
 * @param {{hash: string, entries: object[], pins?: object[]}} l  readLog 결과
 * @param {{hash: string, lastEntry: number, mine: (e: object) => boolean, pin?: number|null, strict?: boolean}} b
 *   strict = 기준 뒤 남의 기록은 모두 foreign(체크포인트 restore는 그 뒤 것을 다 지우므로) · 아니면 내 첫 기록 뒤 것만(Code Mode 예전 그대로)
 */
function chainState(l, { hash, lastEntry, mine, pin = null, strict = false }) {
  const after = l.entries.filter((e) => e.id > lastEntry).sort((x, y) => x.id - y.id);
  const entries = after.filter(mine);
  const first = entries.length ? entries[0].id : null;
  const foreign = after.filter((e) => !mine(e) && (strict || (first !== null && e.id > first)));
  let at = hash; const gaps = [];
  for (const e of after) { if (e.before !== at || (e.gaps && e.gaps.length)) gaps.push(e.id); at = e.after; } // 요약 기록(남긴 체크포인트 — 사이드카 _compact)은 안의 끊김을 gaps로
  const outside = gaps.length > 0 || (after.length > 0 && at !== l.hash) || (after.length === 0 && l.hash !== hash);
  return { entries, foreign, others: after.length - entries.length, hash: l.hash, outside, gaps, count: after.length, pinAlive: !pin || (l.pins || []).some((p) => p.id === pin) };
}

/** 체크포인트로 되돌리고 다시 읽어 확인 → { ok, back, error } */
async function restorePin(car, gen, pin, baseHash) {
  const r = await car.internal({ type: 'mcp', action: 'restore', pin, gen }).catch((e) => ({ ok: false, error: e.message }));
  let back = null; try { back = (await readLog(car, gen)).hash; } catch { /* 아래에서 unknown */ }
  return { ok: back === baseHash, back, error: r && r.ok ? (back === baseHash ? '' : '되돌렸지만 지문이 baseline과 다름') : (r && r.error) || '답 없음' };
}

/** 직접 MCP AI 부름 하나의 체크포인트 */
function callCheckpoint({ car, gen }) {
  const mcp = (action, extra = {}) => car.internal({ type: 'mcp', action, gen, ...extra }).catch((e) => ({ ok: false, error: e.message }));
  return {
    /** 부름 시작: pin. 못 뜨면 { pin: null, why } — 부른 쪽은 예전 칸(32)으로 쓰되 guard가 33번째부터 막음 */
    async begin(label) {
      const p = await mcp('pin', { label: String(label || 'AI 부름').slice(0, 100) });
      if (p && p.ok && Number.isInteger(p.pin)) return { pin: p.pin, from: p.from, hash: String(p.hash) };
      return { pin: null, why: String((p && p.error) || '답 없음').slice(0, 200) };
    },
    /** 부름 끝(성공·실패·취소·응답 끊김 모두 — connections finally): 기준 뒤 기록이 있으면 keep(사용자 되돌리기 한 칸 — 답을 잃은 쓰기까지 덮음) · 없으면 unpin.
     *  → { undo: {pin, from, hash} | null, note } */
    async end(cp) {
      if (!cp || !cp.pin) return { undo: null, note: '' };
      let l = null; try { l = await readLog(car, gen); } catch { /* 아래 */ }
      if (l && !l.pins.some((p) => p.id === cp.pin)) return { undo: null, note: '부름 체크포인트가 없어졌어요(실행기 재시작 등) — 이 부름 Blender 쓰기는 되돌릴 수 없어요' };
      if (l && !l.entries.some((e) => e.id >= cp.from)) { await mcp('unpin', { pin: cp.pin }); return { undo: null, note: '' }; } // 이 부름의 Blender 쓰기 없음 → 정리
      const k = await mcp('keep', { pin: cp.pin });
      return k && k.ok ? { undo: { pin: cp.pin, from: cp.from, hash: cp.hash }, note: '' } : { undo: null, note: `부름 체크포인트를 남기지 못했어요(${String((k && k.error) || '답 없음').slice(0, 120)}) — 되돌릴 수 없어요` };
    },
    /** 사용자 되돌리기 한 번 = 이 부름 하나. mine(e) = 이 부름(들)의 기록인가. → { ok, text } */
    async undo(u, mine) {
      let l; try { l = await readLog(car, gen); } catch (e) { return { ok: false, text: `못 되돌림(${e.message})` }; }
      const st = chainState(l, { hash: u.hash, lastEntry: u.from - 1, mine, pin: u.pin, strict: true });
      if (st.hash === u.hash && !st.outside) { await mcp('unpin', { pin: u.pin }); return { ok: true, text: '이미 부름 전 장면' }; }
      if (st.foreign.length) return { ok: false, text: `못 되돌림(이 부름 뒤·사이에 다른 AI 쓰기 ${st.foreign.length}번 — 되돌리면 그것까지 지워져 덮지 않음)` };
      if (st.outside) return { ok: false, text: `못 되돌림(부름 뒤 기록 밖 Blender 변경${st.gaps.length ? `(기록 ${st.gaps.slice(0, 5).join(',')} 앞)` : ''} — 사람·앱의 편집을 덮지 않음)` };
      if (!st.pinAlive) return { ok: false, text: `못 되돌림(부름 체크포인트 ${u.pin}이 없어요 — 실행기 재시작 또는 오래돼 정리됨)` };
      const r = await restorePin(car, gen, u.pin, u.hash);
      if (!r.ok) return { ok: false, text: `되돌림 확인 못 함(${r.error})` };
      await mcp('unpin', { pin: u.pin });
      return { ok: true, text: `부름 전 장면으로(체크포인트 하나 · 이 부름 쓰기 ${st.entries.reduce((n, e) => n + (e.count || 1), 0)}번 · 지문 확인)` };
    },
    /**
     * 부름 runId의 기록 가르기(calls = Blender를 쓴 부름들 {id, started, ended?, done, shas}): 그 부름이 보낸 code_sha면 이 부름 것.
     * ASSUMPTION AIMCP-OWN: 사이드카 기록(execute_code)은 앱 본체의 AI 길만 씀(화면은 command를 못 보냄 — MCP_SCREEN) → sha를 모르는 기록
     * (같은 부름 안 Code Mode native 쓰기 등)은 그 사이 Blender를 쓴 **다른 부름이 없을 때만** 이 부름 것으로 셈. 겹친 부름이 있으면 남의 것(덮지 않음).
     */
    mineOf(calls, runId) {
      const own = calls.find((c) => c.id === runId);
      if (!own) return () => false;
      const rest = calls.filter((c) => c !== own), overlap = rest.some((c) => !c.done || (c.ended ?? Infinity) >= own.started);
      const other = (h) => rest.some((c) => c.shas && c.shas.has(h));
      return (e) => (e.shas_more ? !overlap : (e.shas || [e.code_sha]).every((h) => own.shas.has(h) || (!overlap && !other(h)))); // 요약 기록 = 안의 code_sha 목록
    },
    /** 체크포인트 없는 부름: 33번째 쓰기부터 실행 전 거절(첫 기록 사본이 밀려나 되돌릴 수 없게 되기 전에 멈춤) */
    guard(cp, writes) { // writes = 이번 것까지 센 쓰기 번호(1부터)
      return cp && cp.pin ? null : writes > LEGACY_MAX ? `이 부름은 Blender 체크포인트를 못 만들어(${(cp && cp.why) || '없음'}) 실행 전 장면 기록 ${LEGACY_MAX}칸으로만 되돌려요 — ${LEGACY_MAX}번을 넘으면 되돌릴 수 없어 더 쓰지 않고 멈춤(장면은 그대로 · 되돌리기 가능). 반복은 bpy 한 번에 묶어 주세요` : null;
    },
  };
}

module.exports = { readLog, chainState, restorePin, callCheckpoint, LEGACY_MAX };
