"""TREE-01 Max 쪽: 세계수의 움직임(TD가 계산, 앱이 넣음)으로 소리를 만드는 패치를 짓는다.

python3 make_tree_maxpat.py → creative_workstation_tree.maxpat
- 위쪽은 creative_workstation_bridge.maxpat와 같은 다리(앱이 이 패치의 실제 물체·연결·값을 보고, 숫자 상자 값을 넣음).
- 들어오는 값(숫자 상자): growth_in · sway_in · flutter_in · wind_in · glow_in — 나가는 값: level_out(소리 크기 → 앱이 TD 빛으로 되돌림).
- 소리(모두 Max 기본 물체, 패치에서 바로 고침):
  뿌리 울림(자람 → 음높이 C1→C2 · 필터가 열림) · 합창(높은 화음 — 빛) · 바람(sway·wind → 대역 잡음) · 잎 바스락(flutter) ·
  가지 종소리(자람이 한 칸씩 지날 때마다 5음 음계 · 시드는 동안은 거꾸로) + 메아리.
"""
import json
import os

boxes, lines = [], []


def box(bid, cls, rect, text=None, **kw):
    b = {'id': bid, 'maxclass': cls, 'patching_rect': rect}
    if text is not None:
        b['text'] = text
    b.update(kw)
    boxes.append({'box': b})
    return bid


def obj(bid, text, x, y, w=None):
    return box(bid, 'newobj', [x, y, w or max(40, 7 * len(text) + 16), 22], text)


def msg(bid, text, x, y):
    return box(bid, 'message', [x, y, max(40, 7 * len(text) + 16), 22], text)


def num(bid, x, y):
    return box(bid, 'flonum', [x, y, 70, 22], varname=bid)


def note(bid, text, x, y, w=420, h=36):
    return box(bid, 'comment', [x, y, w, h], text)


def wire(a, b, outlet=0, inlet=0):
    lines.append({'patchline': {'source': [a, outlet], 'destination': [b, inlet]}})


def smooth(src, bid, lo_hi, ms, x, y, scale_in='0. 1.'):
    """숫자 → scale → '$1 ms' → line~ (매끄러운 신호)"""
    obj(bid + '_sc', 'scale %s %s' % (scale_in, lo_hi), x, y)
    msg(bid + '_m', '$1 %d' % ms, x, y + 30)
    obj(bid, 'line~', x, y + 60)
    wire(src, bid + '_sc')
    wire(bid + '_sc', bid + '_m')
    wire(bid + '_m', bid)
    return bid


# ---- 들어오는 값(앞 6개가 앱이 빠르게 읽는 UI 상자) ----
X = 30
for i, name in enumerate(('growth_in', 'sway_in', 'flutter_in', 'wind_in', 'glow_in', 'level_out')):
    num(name, X + i * 110, 130)
note('in_note', '앱이 TD 움직임을 여기에 넣어요(growth·sway·flutter·wind·glow). level_out = 소리 크기 → 앱이 TD 빛으로 되돌림.', X, 95, 660, 30)

# ---- 다리(creative_workstation_bridge.maxpat와 같음) ----
note('title', 'Creative Workstation ⇄ Max · 세계수 소리 — 앱이 이 패치의 물체·연결·값을 보고 숫자 상자 값을 바꿔요(127.0.0.1만).', X, 15, 660, 40)
obj('lb', 'loadbang', 720, 15)
msg('start', 'script start', 720, 45)
obj('node', 'node.script cw_max_net.js @restart 0', 720, 75, 260)
obj('bridge', 'js cw_max_patch.js', 720, 105, 160)
wire('lb', 'start')
wire('start', 'node')
wire('node', 'bridge')
wire('bridge', 'node')
obj('dsp_dl', 'delay 800', 900, 15)
msg('dsp_on', '; dsp start', 900, 45)
wire('lb', 'dsp_dl')
wire('dsp_dl', 'dsp_on')

Y = 200
# ---- 뿌리 울림 ----
note('n_root', '뿌리 울림: 자람 → 음높이(C1→C2)·필터가 열림·커짐', X, Y, 360, 20)
obj('root_pitch', 'scale 0. 1. 24. 36.', X, Y + 25)
obj('root_mtof', 'mtof', X, Y + 55)
msg('root_m', '$1 400', X, Y + 85)
obj('f0', 'line~', X, Y + 115)
wire('growth_in', 'root_pitch')
wire('root_pitch', 'root_mtof')
wire('root_mtof', 'root_m')
wire('root_m', 'f0')
obj('saw1', 'saw~', X, Y + 150)
obj('det', '*~ 1.004', X + 70, Y + 150)
obj('saw2', 'saw~', X + 70, Y + 180)
obj('subm', '*~ 0.5', X + 150, Y + 150)
obj('sub', 'cycle~', X + 150, Y + 180)
wire('f0', 'saw1')
wire('f0', 'det')
wire('det', 'saw2')
wire('f0', 'subm')
wire('subm', 'sub')
obj('rootf', 'lores~ 300 0.45', X, Y + 220, 110)
wire('saw1', 'rootf')
wire('saw2', 'rootf')
wire('sub', 'rootf')
smooth('growth_in', 'cut', '80. 2400.', 400, X + 240, Y + 25)
wire('cut', 'rootf', 0, 1)
smooth('growth_in', 'root_amp', '0.04 0.13', 400, X + 360, Y + 25)
obj('root_out', '*~', X, Y + 255)
wire('rootf', 'root_out')
wire('root_amp', 'root_out', 0, 1)

# ---- 합창(높은 화음: 빛이 날수록 · 바람에 떨림) ----
Y2 = Y + 300
note('n_choir', '합창: 뿌리 음의 4·6·10·12배(두 옥타브 위 화음) — glow가 키우고 sway가 떨게', X, Y2, 420, 20)
for i, k in enumerate((4, 6, 10, 12)):
    obj('ch_m%d' % k, '*~ %d.' % k, X + i * 80, Y2 + 25)
    obj('ch_o%d' % k, 'cycle~', X + i * 80, Y2 + 55)
    wire('f0', 'ch_m%d' % k)
    wire('ch_m%d' % k, 'ch_o%d' % k)
obj('choir_mix', '*~', X, Y2 + 95)
for k in (4, 6, 10, 12):
    wire('ch_o%d' % k, 'choir_mix')
smooth('glow_in', 'choir_amp', '0.003 0.035', 600, X + 340, Y2 + 25, '0. 1.5')
wire('choir_amp', 'choir_mix', 0, 1)
obj('trem', '*~', X, Y2 + 125)
wire('choir_mix', 'trem')
smooth('sway_in', 'trem_amt', '0.6 1.', 120, X + 460, Y2 + 25, '-1. 1.')
wire('trem_amt', 'trem', 0, 1)

# ---- 바람 · 잎 ----
Y3 = Y2 + 180
note('n_wind', '바람: 잡음 → 대역 필터(sway가 높낮이, wind가 세기) · 잎: 높은 잡음(flutter)', X, Y3, 440, 20)
obj('noise', 'noise~', X, Y3 + 25)
obj('wbp', 'svf~ 600 0.7', X, Y3 + 60, 90)
wire('noise', 'wbp')
obj('sway_abs', 'abs', X + 120, Y3 + 25)
wire('sway_in', 'sway_abs')
smooth('sway_abs', 'wfreq', '350. 1700.', 150, X + 120, Y3 + 55)
wire('wfreq', 'wbp', 0, 1)
smooth('wind_in', 'wamp', '0. 0.06', 250, X + 240, Y3 + 25)
obj('wind_out', '*~', X, Y3 + 145)
wire('wbp', 'wind_out', 2)
wire('wamp', 'wind_out', 0, 1)
obj('hp', 'svf~ 3800 0.5', X + 360, Y3 + 25, 100)  # 높은 통과(가운데 출구). 'hip~'는 Pd 물체라 Max에 없음 — Max MCP 짓기에서 드러남(2026-11-08)
wire('noise', 'hp')
obj('fl_abs', 'abs', X + 460, Y3 + 25)
wire('flutter_in', 'fl_abs')
smooth('fl_abs', 'ramp_fl', '0. 0.03', 60, X + 460, Y3 + 55)
obj('rustle', '*~', X + 360, Y3 + 145)
wire('hp', 'rustle', 1)
wire('ramp_fl', 'rustle', 0, 1)

# ---- 가지 종소리 + 메아리 ----
Y4 = Y3 + 200
note('n_bell', '가지 종소리: 자람 × 48이 한 칸 바뀔 때마다(자랄 땐 올라가고 시들 땐 내려감) 5음 음계 → 메아리(glow가 깊게)', X, Y4, 560, 20)
obj('b_mul', '* 48.', X, Y4 + 25)
obj('b_int', 'i', X, Y4 + 55)
obj('b_chg', 'change', X, Y4 + 85)
obj('b_mod', '% 10', X, Y4 + 115)
obj('b_scale', 'expr 72 + 12*($i1/5) + 2*(($i1%5)==1) + 4*(($i1%5)==2) + 7*(($i1%5)==3) + 9*(($i1%5)==4)', X, Y4 + 145, 520)
obj('b_mtof', 'mtof', X, Y4 + 175)
obj('b_t', 't b f', X, Y4 + 205)
wire('growth_in', 'b_mul')
wire('b_mul', 'b_int')
wire('b_int', 'b_chg')
wire('b_chg', 'b_mod')
wire('b_mod', 'b_scale')
wire('b_scale', 'b_mtof')
wire('b_mtof', 'b_t')
obj('bell1', 'cycle~', X + 120, Y4 + 240)
obj('b_p', '* 2.76', X + 200, Y4 + 210)
obj('bell2', 'cycle~', X + 200, Y4 + 240)
wire('b_t', 'bell1', 1)
wire('b_t', 'b_p', 1)
wire('b_p', 'bell2')
msg('b_env_m', '0.2 4, 0. 2200', X, Y4 + 240)
obj('b_env', 'line~', X, Y4 + 270)
wire('b_t', 'b_env_m', 0)
wire('b_env_m', 'b_env')
obj('bell', '*~', X + 120, Y4 + 300)
wire('bell1', 'bell')
wire('bell2', 'bell')
wire('b_env', 'bell', 0, 1)
obj('tin', 'tapin~ 3000', X + 300, Y4 + 300, 90)
obj('tout', 'tapout~ 410 690', X + 300, Y4 + 330, 110)
obj('fb_l', '*~ 0.45', X + 300, Y4 + 360)
obj('fb_r', '*~ 0.45', X + 400, Y4 + 360)
wire('bell', 'tin')
wire('tin', 'tout')
wire('tout', 'fb_l', 0)
wire('tout', 'fb_r', 1)
wire('fb_l', 'tin')
wire('fb_r', 'tin')
smooth('glow_in', 'wet', '0.25 0.9', 400, X + 520, Y4 + 240, '0. 1.5')
obj('wet_l', '*~', X + 300, Y4 + 395)
obj('wet_r', '*~', X + 400, Y4 + 395)
wire('fb_l', 'wet_l')
wire('fb_r', 'wet_r')
wire('wet', 'wet_l', 0, 1)
wire('wet', 'wet_r', 0, 1)

# ---- 모으기 → 소리 ----
Y5 = Y4 + 440
note('n_out', '모두 더함 → 크기 0.35 → 자르기 → 스피커(dac~) · 소리 크기 → level_out', X, Y5, 420, 20)
obj('master', '*~ 0.35', X, Y5 + 25)
for s in ('root_out', 'trem', 'wind_out', 'rustle', 'bell', 'wet_l', 'wet_r'):
    wire(s, 'master')
obj('clip', 'clip~ -0.9 0.9', X, Y5 + 55, 100)
obj('dac', 'dac~ 1 2', X, Y5 + 85)
wire('master', 'clip')
wire('clip', 'dac', 0, 0)
wire('clip', 'dac', 0, 1)
obj('peak', 'peakamp~ 100', X + 140, Y5 + 85, 100)
wire('clip', 'peak')
wire('peak', 'level_out')
wire('peak', 'bridge')

# 겹치지 않게 펼치기(가로 1.6배·세로 1.15배 — 글이 긴 상자가 옆 상자를 덮지 않게)
for item in boxes:
    r = item['box']['patching_rect']
    r[0], r[1] = round(r[0] * 1.6), round(r[1] * 1.15)

patch = {'patcher': {'fileversion': 1, 'appversion': {'major': 9, 'minor': 0, 'revision': 0, 'architecture': 'x64'},
                     'rect': [60, 60, 1700, 1150], 'boxes': boxes, 'lines': lines}}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'creative_workstation_tree.maxpat')
with open(out, 'w', encoding='utf-8') as f:
    json.dump(patch, f, ensure_ascii=False, indent=1)
print('wrote', out, len(boxes), 'boxes', len(lines), 'lines')

# ---- BACKGROUND-BUILD-01: 같은 소리를 Max MCP로 뒤에서 짓는 순서(앱이 읽음 — ../live-max/creative_workstation_max_mcp.maxpat 안에서) ----
# 다리 물체(BASE)는 기본 패치에 이미 있다. 나머지 물체를 add_max_object로, 선을 connect_max_objects로. 값은 위 패치와 똑같다.
BASE = {'title', 'lb', 'start', 'node', 'bridge', 'dsp_dl', 'dsp_on'}
MATH = {'+', '-', '*', '/', '%', 'pow', 'scale', '!-', '!/'}
steps = [{'tool': 'get_avoid_rect_position', 'args': {}}]
for item in boxes:
    b = item['box']
    if b['id'] in BASE:
        continue
    x, y = b['patching_rect'][0], b['patching_rect'][1]
    if b['maxclass'] == 'newobj':
        words = b['text'].split()
        kind, args = words[0], words[1:]
    elif b['maxclass'] == 'message':
        kind, args = 'message', b['text'].split()
    elif b['maxclass'] == 'comment':
        kind, args = 'comment', [b['text']]
    else:
        kind, args = b['maxclass'], []
    a = {'position': [x, y], 'obj_type': kind, 'varname': b['id'], 'args': args}
    if kind in ('t', 'trigger'):
        a['trigger_rtl'] = True  # 우리가 쓴 [t b f]: 오른쪽(f)이 먼저 — 종 음높이 먼저, 그다음 울림
    if kind in MATH and not any('.' in w for w in args):
        a['int_mode'] = True  # [% 10]은 정수가 뜻(5음 음계 칸)
    steps.append({'tool': 'add_max_object', 'args': a})
for item in lines:
    (src, so), (dst, di) = item['patchline']['source'], item['patchline']['destination']
    if src in BASE and dst in BASE:
        continue
    steps.append({'tool': 'connect_max_objects', 'args': {'src_varname': src, 'outlet_idx': so, 'dst_varname': dst, 'inlet_idx': di}})
steps.append({'tool': 'check_signal_safety', 'args': {}})
build = {'v': 1, 'name': 'tree-test-max', 'base_patch': 'creative_workstation_max_mcp.maxpat', 'varnames': [b['box']['id'] for b in boxes if b['box']['id'] not in BASE], 'steps': steps}
bout = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tree_max_build.json')
with open(bout, 'w', encoding='utf-8') as f:
    json.dump(build, f, ensure_ascii=False, indent=1)
print('wrote', bout, len(steps), 'steps')
