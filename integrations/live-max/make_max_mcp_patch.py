"""Max 기본 패치(BACKGROUND-BUILD-01): 앱 다리 + Max MCP 에이전트만 들어 있는 빈 작업판.

python3 make_max_mcp_patch.py → creative_workstation_max_mcp.maxpat
- 다리: node.script cw_max_net.js + js cw_max_patch.js (creative_workstation_bridge.maxpat와 같음 — 앱이 이 패치의 물체·연결·값을 봄).
- MCP 에이전트(MaxMSP-MCP-Server, MIT — 원본 js 두 개를 그대로 씀): node.script cw_max_mcp_node.js(우리 판: 127.0.0.1만·브라우저 거절)
  → route command / route request → js max_mcp.js(이 패치를 고침) → v8 max_mcp_v8_add_on.js. **loadbang으로 켜지지 않는다**:
  앱이 다리를 통해 {"mcp":"start"}를 보낼 때만 켜지고, 앱이 떠나면 꺼진다(사용자 2026-11-08 "평소 설정에 넣되 앱이 켤 때만").
- 같은 폴더에 있어야 하는 것: cw_max_net.js · cw_max_patch.js · cw_max_mcp_node.js · max_mcp.js · max_mcp_v8_add_on.js ·
  node_modules(socket.io) — 뒤 셋은 저장소에 넣지 않고 PC에서 maxmsp-mcp 폴더에서 복사(setup_max_mcp.cmd).
- 소리 물체는 없다: 앱이 MCP로 뒤에서 짓는다(예: ../probe-build/probe_max_build.json).
"""
import json
import os

boxes, lines = [], []


def box(bid, cls, rect, text=None, **kw):
    b = {'id': bid, 'maxclass': cls, 'patching_rect': rect, 'varname': bid}
    if text is not None:
        b['text'] = text
    b.update(kw)
    boxes.append({'box': b})


def obj(bid, text, x, y, w=None, outs=1, ins=1):
    box(bid, 'newobj', [x, y, w or max(40, 7 * len(text) + 16), 22], text, numinlets=ins, numoutlets=outs)


def msg(bid, text, x, y):
    box(bid, 'message', [x, y, max(40, 7 * len(text) + 16), 22], text, numinlets=2, numoutlets=1)


def wire(a, b, outlet=0, inlet=0):
    lines.append({'patchline': {'source': [a, outlet], 'destination': [b, inlet]}})


# 다리 (오른쪽 위 — 짓는 물체는 왼쪽에 놓임)
X = 1180
box('title', 'comment', [X, 15, 420, 40], 'Creative Workstation ⇄ Max · 앱이 이 패치를 보고(다리) MCP로 뒤에서 지어요(에이전트). 127.0.0.1만.')
obj('lb', 'loadbang', X, 60)
msg('start', 'script start', X, 90)
obj('node', 'node.script cw_max_net.js @restart 0', X, 120, 260, outs=2)
obj('bridge', 'js cw_max_patch.js', X, 150, 160)
wire('lb', 'start')
wire('start', 'node')
wire('node', 'bridge')
wire('bridge', 'node')
obj('dsp_dl', 'delay 800', X + 280, 60)
msg('dsp_on', '; dsp start', X + 280, 90)
wire('lb', 'dsp_dl')
wire('dsp_dl', 'dsp_on')

# MCP 에이전트 (앱이 켤 때만)
Y = 200
box('mcp_note', 'comment', [X, Y, 420, 36], 'Max MCP 에이전트 — 앱이 켤 때만 돌아요(직접 켜려면 cw_mcp_node에 script start). 이 물체들은 지우지 마세요.')
obj('cw_mcp_node', 'node.script cw_max_mcp_node.js @autostart 0 @restart 0', X, Y + 45, 330, outs=2)
obj('cw_mcp_cmd', 'route command', X, Y + 80, outs=2)
obj('cw_mcp_req', 'route request', X + 110, Y + 80, outs=2)
obj('cw_mcp_js', 'js max_mcp.js', X, Y + 115, 110, outs=3)
obj('cw_mcp_v8', 'v8 max_mcp_v8_add_on.js', X + 130, Y + 150, 170, outs=2)
wire('cw_mcp_node', 'cw_mcp_cmd')
wire('cw_mcp_node', 'cw_mcp_req')
wire('cw_mcp_cmd', 'cw_mcp_js')
wire('cw_mcp_req', 'cw_mcp_js')
wire('cw_mcp_js', 'cw_mcp_node', 1)
wire('cw_mcp_js', 'cw_mcp_v8', 2)
wire('cw_mcp_v8', 'cw_mcp_node', 1)

patch = {'patcher': {'fileversion': 1, 'appversion': {'major': 9, 'minor': 0, 'revision': 0, 'architecture': 'x64'},
                     'rect': [60, 60, 1700, 1150], 'boxes': boxes, 'lines': lines}}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'creative_workstation_max_mcp.maxpat')
with open(out, 'w', encoding='utf-8') as f:
    json.dump(patch, f, ensure_ascii=False, indent=1)
print('wrote', out, len(boxes), 'boxes', len(lines), 'lines')
