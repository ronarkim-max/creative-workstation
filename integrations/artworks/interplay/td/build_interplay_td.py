"""INTERPLAY-01 「공명 나선 — Interplay」 TouchDesigner 네트워크 짓기(정본 = 이 글).

돌리는 법(TD Textport):  exec(open(r'<이 파일 경로>', encoding='utf-8').read())   — 있던 /interplay는 지우고 새로(이 작품 것만 · /cw_probe는 안 바꿈)
먼저 /cw_probe(integrations/touchdesigner_setup.py)가 있어야 앱 값(월드 박·시퀀서 출력 OSC 7401)을 받는다. 없으면 그 입력 없이 짓고 Textport에 적음.

짓는 것: /interplay (COMP 하나)
  from_app     Constant CHOP 'level'     ← 앱 그물(② Pd [s cw_out_level] → TD /interplay/from_app value0)   [② 소리 → TD]
  seq_pulse·seq_note  Constant CHOP  ← 앱 시퀀서 출력 /cw/seq/ip_pulse·ip_note(/cw_probe/receive_amount 줄을 매 프레임 읽음 · 박마다 1 → 감쇠)  [④ 노래 → TD]
  그림: noise(흐름 = 월드 박 · 진폭 = level) + 고리(맥박마다 번짐 · Pd 음높이 → 색) → 피드백 잔상(월드 박 따라 돎) → 색 → out(Null TOP)
  probe_small  32x18 → 밝기 → /cw/td/brightness (OSC 127.0.0.1:7414 · TD-BACK-01 → 앱 그물 → Blender Twist)  [③ TD → Blender]
  k_gain·k_trail·k_swirl  Constant CHOP — 사람이 바로 고치는 손잡이(다음 프레임부터 그대로)
  log          Table DAT: 마지막 받은/보낸 값(확인용)
"""
import math
import socket
import struct

PORT_BACK = 7414
root = op('/')
old = root.op('interplay')
kept_before = old.fetch('out_picture_before', None) if old is not None else None  # 다시 지어도 '처음 입력'을 그대로(되돌리기용)
if old is not None:
    old.destroy()
ip = root.create(baseCOMP, 'interplay')
skipped = []


def place(o, x, y):
    o.nodeX, o.nodeY = x, y
    return o


def setp(o, name, value):
    p = getattr(o.par, name, None)
    if p is None:
        skipped.append('%s.%s' % (o.name, name))
        return False
    p.val = value
    return True


def expr(o, name, text):
    p = getattr(o.par, name, None)
    if p is None:
        skipped.append('%s.%s(expr)' % (o.name, name))
        return False
    p.expr = text
    return True


probe = op('/cw_probe')
if probe is None:
    skipped.append('/cw_probe 없음 — touchdesigner_setup.py를 먼저(월드 박·시퀀서 출력 없이 지음)')

def const(name, chan, value, x, y):
    o = place(ip.create(constantCHOP, name), x, y)
    setp(o, 'name0', chan); setp(o, 'value0', value)
    return o


# 채널 하나에 Constant CHOP 하나(진짜 TD·가짜 TD 모두 name0/value0 — /cw_probe와 같은 방식)
from_app = const('from_app', 'level', 0.0, 0, 300)
seq_pulse = const('seq_pulse', 'pulse', 0.0, 0, 220)
seq_note = const('seq_note', 'note', 0.0, 0, 140)
k_gain = const('k_gain', 'gain', 1.0, 0, 60)
k_trail = const('k_trail', 'trail', 0.9, 0, -20)
k_swirl = const('k_swirl', 'swirl', 1.0, 0, -100)
log = place(ip.create(tableDAT, 'log'), 0, -180)
log.clear(); log.appendRow(['what', 'value'])

LV = "op('/interplay/from_app')['level']"
PU = "op('/interplay/seq_pulse')['pulse']"
NO = "op('/interplay/seq_note')['note']"
BEAT = "(op('/cw_probe/world_beat')['world_beat'] if op('/cw_probe/world_beat') else absTime.seconds * 1.6)"

noise = place(ip.create(noiseTOP, 'noise'), 300, 300)
setp(noise, 'resolutionw', 1280); setp(noise, 'resolutionh', 720); setp(noise, 'outputresolution', 'custom')
setp(noise, 'type', 'simplex3d')  # GPU 잡음 — 'sparse'는 CPU로 1280x720을 매 프레임 계산(진짜 TD 11-25: FPS 31 → 3 의심)
setp(noise, 'mono', False)
expr(noise, 'tz', '%s * 0.25' % BEAT)
expr(noise, 'amp', '0.15 + 1.2 * %s * op(\'/interplay/k_gain\')[\'gain\']' % LV)
setp(noise, 'period', 1.6)
expr(noise, 'offset', "(0.02 + 0.25 * %s) * op('/interplay/k_gain')['gain']" % LV)  # 어두운 바탕 — 소리 크기가 그림 밝기를 크게 움직이게(진짜 TD 11-25: 기본 0.5면 밝기 0.48 근처로 납작)
ring = place(ip.create(circleTOP, 'ring'), 300, 160)
setp(ring, 'resolutionw', 1280); setp(ring, 'resolutionh', 720); setp(ring, 'outputresolution', 'custom')
expr(ring, 'radiusx', '0.08 + 0.42 * (1 - %s)' % PU)
expr(ring, 'radiusy', '0.08 + 0.42 * (1 - %s)' % PU)
setp(ring, 'borderwidth', 0.012)
expr(ring, 'fillalpha', '0')
expr(ring, 'borderr', '0.5 + 0.5 * math.sin(%s * 6.28)' % NO)
expr(ring, 'borderg', '0.5 + 0.5 * math.sin(%s * 6.28 + 2.1)' % NO)
expr(ring, 'borderb', '0.5 + 0.5 * math.sin(%s * 6.28 + 4.2)' % NO)
expr(ring, 'borderalpha', '%s' % PU)
comp1 = place(ip.create(compositeTOP, 'mix'), 520, 230)
setp(comp1, 'operand', 'add')
comp1.inputConnectors[0].connect(noise); comp1.inputConnectors[1].connect(ring)
fb = place(ip.create(feedbackTOP, 'trail_fb'), 520, 60)
xf = place(ip.create(transformTOP, 'swirl'), 700, 60)
expr(xf, 'rotate', '%s * 2.0 * op(\'/interplay/k_swirl\')[\'swirl\']' % BEAT)
setp(xf, 'sx', 1.01); setp(xf, 'sy', 1.01)
xf.inputConnectors[0].connect(fb)
lvl = place(ip.create(levelTOP, 'fade'), 880, 60)
expr(lvl, 'opacity', "op('/interplay/k_trail')['trail']")
lvl.inputConnectors[0].connect(xf)
comp2 = place(ip.create(compositeTOP, 'with_trail'), 1060, 200)
setp(comp2, 'operand', 'maximum')  # 잔상 = max(새 그림, trail × 옛 그림) — 더하기는 1/(1−trail)배로 쌓여 하얗게 포화(진짜 TD 11-25: 밝기 1.0)
comp2.inputConnectors[0].connect(comp1); comp2.inputConnectors[1].connect(lvl)
setp(fb, 'top', 'with_trail')
fb.inputConnectors[0].connect(comp1)
hsv = place(ip.create(hsvadjustTOP, 'color'), 1240, 200)
expr(hsv, 'hueoffset', '%s * 0.15 + %s * 0.5' % (BEAT, NO))
setp(hsv, 'saturationmult', 1.2)
hsv.inputConnectors[0].connect(comp2)
out = place(ip.create(nullTOP, 'out'), 1420, 200)
out.inputConnectors[0].connect(hsv)
small = place(ip.create(resolutionTOP, 'probe_small'), 1420, 40)
small.inputConnectors[0].connect(out)
setp(small, 'outputresolution', 'custom'); setp(small, 'resolutionw', 32); setp(small, 'resolutionh', 18)

frame = place(ip.create(executeDAT, 'frame'), 1600, 40)
frame.text = '''# INTERPLAY-01: 매 프레임 ④ 시퀀서 출력 줄 읽기 → seq · ③ 그림 밝기 → /cw/td/brightness(앱 7414)
import math, socket, struct
PORT = %d
_sock = None
_seen = [""]
_next = [0.0]

def osc_float(address, value):
    def pad(s):
        b = s.encode("ascii") + b"\\0"
        return b + b"\\0" * ((4 - len(b) %% 4) %% 4)
    return pad(address) + pad(",f") + struct.pack(">f", float(value))

def send(name, value):
    global _sock
    if _sock is None:
        _sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    if isinstance(value, (int, float)) and math.isfinite(value):
        _sock.sendto(osc_float("/cw/td/" + name, value), ("127.0.0.1", PORT))

def read_seq(here):
    # oscinDAT 줄은 위에서 잘려 나갈 수 있음 → 줄 수가 아니라 '마지막으로 본 줄'을 기준으로 새 줄을 찾음
    dat = op("/cw_probe/receive_amount")
    sp, sn = here.op("seq_pulse"), here.op("seq_note")
    pulse = float(sp.par.value0.eval()) * 0.90
    note = float(sn.par.value0.eval())
    if dat is not None and dat.numRows:
        # 진짜 TD 11-25: 받은 줄 전체를 매 프레임 읽으면 FPS 31 → 3(줄이 수천) → 끝에서부터 '마지막으로 본 줄'까지만(많아야 256줄)
        nc, n = dat.numCols, dat.numRows
        rows = []
        for r in range(n - 1, max(-1, n - 257), -1):
            line = " ".join(str(dat[r, c].val) for c in range(nc))
            if _seen[0] and line == _seen[0]:
                break
            rows.append(line)
        last = " ".join(str(dat[n - 1, c].val) for c in range(nc))
        rows.reverse()
        start = 0
        for line in rows[start:]:
            words = line.split()
            idx = next((i for i, w in enumerate(words) if w.startswith("/cw/seq/")), -1)
            if idx < 0:
                continue
            nums = []
            for w in words[idx + 1:]:
                try:
                    nums.append(float(w))
                except ValueError:
                    pass
            addr = words[idx]
            if addr == "/cw/seq/ip_pulse" and len(nums) >= 2 and nums[1] > 0:
                pulse = 1.0
                here.op("log").appendRow(["pulse", line[-60:]])
            elif addr == "/cw/seq/ip_note" and len(nums) >= 2 and nums[1] > 0:
                note = (nums[0] %% 12) / 12.0
                here.op("log").appendRow(["note", line[-60:]])
        _seen[0] = last
    sp.par.value0 = pulse
    sn.par.value0 = note

def onFrameStart(frame):
    here = op("/interplay")
    if here is None:
        return
    read_seq(here)
    if absTime.seconds < _next[0]:
        return
    _next[0] = absTime.seconds + 0.05
    try:
        a = here.op("probe_small").numpyArray(delayed=True)
        luma = a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
        b = float(luma.mean())
    except Exception:
        return
    b = max(0.0, min(1.0, b))
    send("brightness", b)
    here.store("brightness", b)
    log = here.op("log")
    if log.numRows > 200:
        log.clear(); log.appendRow(["what", "value"])
''' % PORT_BACK
setp(frame, 'framestart', True)
setp(frame, 'active', True)

# ---- 앱 결과 화면으로(조수정 짓기 글과 같은 방법): /cw_probe 안 Select TOP 'interplay_in'(top = /interplay/out) → out_picture 입력 ----
# 진짜 PC 11-25: 앱 그물의 TD 보내기(/interplay/from_app value0)는 앱이 받은 TD 구조에 그 대상이 있어야 보냄(I119-B 대조) —
# 앱이 받는 구조는 out_picture에서 거슬러 올라간 망이라, 이 작품 그림이 out_picture로 가야 from_app까지 보임(잡음 식의 op() 참조로).
out_picture = probe.op('out_picture') if probe is not None else None
if out_picture is not None:
    pick = probe.op('interplay_in') or probe.create(selectTOP, 'interplay_in')
    pick.par.top = out.path
    before = kept_before if kept_before is not None else [i.path for i in out_picture.inputs if i.path != pick.path]
    ip.store('out_picture_before', before)
    out_picture.inputConnectors[0].connect(pick)
else:
    skipped.append('/cw_probe/out_picture 없음 — 앱 결과 화면에 안 보이고 앱 → TD 값(from_app)도 대조가 안 돼 안 감')
unwire = place(ip.create(textDAT, 'unwire'), 1600, -400)
unwire.text = """# /cw_probe/out_picture를 이 작품 앞의 입력으로 되돌림: op('/interplay/unwire').run()
before = op('/interplay').fetch('out_picture_before', [])
dst = op('/cw_probe/out_picture')
if dst is not None and before and op(before[0]) is not None:
    dst.inputConnectors[0].connect(op(before[0]))
"""

ip.store('skipped', skipped)
_tox = globals().get('INTERPLAY_TOX')  # 있으면 이 COMP를 .tox로 저장(작품 폴더 · 사람 .toe는 건드리지 않음)
if _tox:
    ip.save(_tox)
print('INTERPLAY_TD built /interplay · skipped:', skipped if skipped else 'none')
