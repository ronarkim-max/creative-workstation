'use strict';
/**
 * I119-B(#119 B절 "포트는 실제 앱 대상, 읽기/쓰기, 값·이벤트 종류 …를 드러낸다") — 앱이 쓰는 **모든 로컬 포트 한 표**와 충돌 판정.
 * 표의 각 줄은 그 포트를 정한 원본 파일의 상수에서 옮긴 것이고, port-table.test.cjs가 원본을 읽어 대조한다(원본이 바뀌면 시험이 실패 —
 * 표가 몰래 어긋나지 않음) · 원본 파일들에 표에 없는 포트 상수가 생겨도 실패.
 *
 * side: 'listen' = 우리(앱·우리 사이드카·우리 허브)가 듣는 자리 · 'target' = 바깥 프로그램이 듣고 우리가 보내는 자리.
 * 충돌(portConflicts): 같은 프로토콜·같은 번호를 우리 쪽 둘이 듣거나, 우리가 듣는 자리로 우리가 보냄(자기에게 되돌아옴).
 * 겹칠 수 있는 바깥(external): 같은 PC의 다른 프로그램이 같은 자리를 들을 수 있는 것 — 막지 않고 알림(사람 PC 설정 몫).
 * status 'branch' = 다른 가지에만 있는 원본(합칠 때 그 가지가 이 표에 들어옴) — 지금 이 가지에 파일이 없으면 대조를 건너뛴다(자리는 비워 둠).
 */
const PORTS = Object.freeze([
  // ---- 우리가 듣는 자리
  { port: 3000, proto: 'tcp', side: 'listen', file: 'desktop/pd-bridge.cjs', name: 'PORT', what: 'Pd MCP의 FUDI → 앱 안 Pd(AI 부름 동안만)', kind: 'event', external: '진짜 Pure Data [netreceive 3000]·개발 서버(3000)와 겹칠 수 있음' },
  { port: 7411, proto: 'udp', side: 'listen', file: 'desktop/connections-osc.cjs', name: 'TD_LINK_PORT', what: 'TD → 앱 /cw/amount', kind: 'value' },
  { port: 7412, proto: 'udp', side: 'listen', file: 'desktop/connections-osc.cjs', name: 'BLENDER_LINK_PORT', what: 'Blender 다리 → 앱 amount', kind: 'value' },
  { port: 7413, proto: 'udp', side: 'listen', file: 'desktop/connections-osc.cjs', name: 'MAX_LINK_PORT', what: 'Max → 앱 /cw/amount', kind: 'value' },
  { port: 7414, proto: 'udp', side: 'listen', file: 'desktop/td-back.cjs', name: 'TD_BACK_PORT', what: 'TD-BACK-01: TD가 계산한 값 /cw/td/<이름> → 앱', kind: 'value', status: 'branch', branch: 'claude/artwork-tidewell' },
  { port: 7430, proto: 'udp', side: 'listen', file: 'desktop/cw-bus.cjs', name: 'BUS_TD_IN', what: 'CW-BUS-01: TD → 버스 /cw/bus/<이름>', kind: 'value' },
  { port: 7432, proto: 'udp', side: 'listen', file: 'desktop/cw-bus.cjs', name: 'BUS_MAX_IN', what: 'CW-BUS-01: Max → 버스 /cw/bus/<이름>', kind: 'value' },
  { port: 7421, proto: 'tcp', side: 'listen', file: 'desktop/connections-picture.cjs', name: 'port', what: 'TD 그림·구조·값·답(CWF1·CWS1·CWV1·CWK1)', kind: 'value+event' },
  { port: 7422, proto: 'tcp', side: 'listen', file: 'desktop/connections-blender.cjs', name: 'BLENDER_PICTURE_PORT', what: 'Blender 다리 그림·구조', kind: 'value' },
  { port: 7423, proto: 'tcp', side: 'listen', file: 'desktop/connections-live-max.cjs', name: 'ABLETON_PORT', what: 'Live 다리 구조·값·답', kind: 'value+event' },
  { port: 7424, proto: 'tcp', side: 'listen', file: 'desktop/connections-live-max.cjs', name: 'MAX_BRIDGE_PORT', what: 'Max 다리 구조·값·답', kind: 'value+event' },
  { port: 9876, proto: 'tcp', side: 'listen', file: 'integrations/blender_sidecar.py', name: 'port', what: '내장 Blender(사이드카)가 Blender MCP 말을 받는 자리(AI 부름 동안만)', kind: 'event', external: '창 있는 Blender의 Blender MCP 애드온(같은 9876)과 겹칠 수 있음' },
  { port: 13399, proto: 'tcp', side: 'listen', file: 'integrations/mcp_hub.py', name: 'TD_REDIRECT_PORT', what: 'MCP 허브의 TD MCP 돌림 자리', kind: 'event' },
  // ---- 바깥 프로그램이 듣는 자리(우리가 보냄)
  { port: 5002, proto: 'tcp', side: 'target', file: 'desktop/max-agent.cjs', name: 'AGENT_PORT', what: 'Max MCP 에이전트(Max 안 node.script)', kind: 'event' },
  { port: 7400, proto: 'udp', side: 'target', file: 'desktop/connections-osc.cjs', name: 'max', what: 'Max [udpreceive 7400] /cw/amount', kind: 'value' },
  { port: 7401, proto: 'udp', side: 'target', file: 'desktop/connections-osc.cjs', name: 'touchdesigner', what: 'TD OSC In(신호·시퀀서 /cw/seq·/cw/world)', kind: 'value+event', alsoIn: ['desktop/connections-seq.cjs'] },
  { port: 7402, proto: 'udp', side: 'target', file: 'desktop/connections-osc.cjs', name: 'port', what: 'Blender 다리 JSON(cw:blender)', kind: 'value' },
  { port: 7405, proto: 'udp', side: 'target', file: 'desktop/connections-osc.cjs', name: 'MAX_SIGNAL_PORT', what: 'Max [udpreceive 7405] 신호·시퀀서', kind: 'value+event', alsoIn: ['desktop/mcp-ai-build.cjs', 'desktop/connections-seq.cjs', 'desktop/cw-bus.cjs'] },
  { port: 7431, proto: 'udp', side: 'target', file: 'desktop/cw-bus.cjs', name: 'BUS_TD_OUT', what: 'CW-BUS-01: 버스 → TD oscinCHOP 7431', kind: 'value' },
  { port: 8765, proto: 'tcp', side: 'target', file: 'desktop/connections-laya.cjs', name: 'port', what: 'Laya 분류기(CW_LAYA_PORT로 바꿀 수 있음)', kind: 'event' },
  { port: 11434, proto: 'tcp', side: 'target', file: 'desktop/connections.cjs', name: 'port', what: 'Ollama(로컬 AI)', kind: 'event' },
  { port: 13316, proto: 'tcp', side: 'target', file: 'integrations/mcp_hub.py', name: '13316', what: 'TD MCP(CW_TDMCP_URL로 바꿀 수 있음)', kind: 'event' },
]);

/** 충돌: 같은 proto·port를 우리 쪽 둘이 들음 · 우리가 듣는 자리가 보내는 자리이기도 함. 돌려줌: [{ port, proto, why, rows }] */
function portConflicts(rows = PORTS) {
  const out = [];
  const by = new Map();
  for (const r of rows) { const k = `${r.proto}:${r.port}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  for (const [k, rs] of by) {
    const [proto, port] = [k.split(':')[0], Number(k.split(':')[1])];
    const listen = rs.filter((r) => r.side === 'listen'), target = rs.filter((r) => r.side === 'target');
    if (listen.length > 1) out.push({ port, proto, why: `우리 쪽 ${listen.length}곳이 같은 자리를 들음`, rows: listen });
    if (listen.length && target.length) out.push({ port, proto, why: '우리가 듣는 자리로 우리가 보냄(자기에게 되돌아옴)', rows: rs });
  }
  return out;
}

module.exports = { PORTS, portConflicts };
