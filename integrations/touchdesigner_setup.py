"""Run this trusted file in a new TouchDesigner project's Textport.
Creates /cw_probe only; refuses to replace an existing component.

Receives on 127.0.0.1:7401 (OSC):
  /cw/amount  one float 0..1   -> CHOP 'amount' (red of TOP 'preview')         [CONNECT-001]
  /cw/motion  one float 0..16  -> CHOP 'motion' (speed factor of the plugged    [2026-11-03]
              motion: 1 = the shape's own speed, 0 = stopped). Use op('/cw_probe/motion')['motion']
              anywhere in your network. 'spin' (Speed CHOP) adds it up over time: +1 per second at the
              shape's own speed. Multiply by 288 for degrees if you want the Mock cube's 0.8 rev/s.
Anything else is ignored.

Sends to 127.0.0.1:7411 whenever you change 'from_td' (CHOP 'from_td', value0, 0..1):   [2026-11-03]
  the app's Mapper Amount follows it live (if "TouchDesigner와 실시간으로 잇기" is on in the app),
  which changes the particle speed on screen. This is a SEPARATE control from 'amount' above:
  changing 'amount' (received from the app) never sends anything back, so turning both on cannot loop.
  ASSUMPTION: the 'send_from_td' CHOP Execute DAT's value-change callback option/signature could not be
  run inside this sandbox — if it does not fire when you drag from_td's value0 in TouchDesigner's own
  Parameters pane, open send_from_td, check its "Value Change" toggle is on, and tell Claude what you see.
"""
if op('/cw_probe') is not None:
    raise RuntimeError('Existing /cw_probe protected; open a new project for this example.')
base = op('/').create(baseCOMP, 'cw_probe')
receiver = base.create(oscinDAT, 'receive_amount')
receiver.par.active = False
receiver.par.port = 7401
receiver.par.localaddress = '127.0.0.1'
value = base.create(constantCHOP, 'amount')
value.par.name0 = 'amount'
value.par.value0 = 0.0
motion = base.create(constantCHOP, 'motion')
motion.par.name0 = 'motion'
motion.par.value0 = 1.0
# 'spin' adds the speed factor up over time (a running rotation amount, unbounded).
speed = base.create(speedCHOP, 'spin')
speed.inputConnectors[0].connect(motion)
color = base.create(constantTOP, 'preview')
color.par.colorr.expr = "op('amount')[0].eval()"
color.par.colorg.expr = "min(1, op('motion')[0].eval() / 2)"
color.par.colorb = 0.5
callbacks = base.create(textDAT, 'receive_callbacks')
callbacks.text = '''import math
LIMITS = {'/cw/amount': ('amount', 1.0), '/cw/motion': ('motion', 16.0)}
def onReceiveOSC(dat, rowIndex, message, byteData, timeStamp, address, args, peer):
    target = LIMITS.get(address)
    if target is None or len(args) != 1:
        return
    value = args[0]
    name, top = target
    if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not 0 <= value <= top:
        return
    parent().op(name).par.value0 = value
    parent().store('last_' + name, value)
'''
receiver.par.callbacks = callbacks
receiver.par.active = True

# 우리 → TD는 위에서 끝. 아래는 TD → 우리: from_td를 직접 바꾸면 127.0.0.1:7411로 /cw/amount가 간다.
from_td = base.create(constantCHOP, 'from_td')
from_td.par.name0 = 'amount'
from_td.par.value0 = 0.5
sender = base.create(chopexecDAT, 'send_from_td')
sender.par.chop = from_td
sender.par.valuechange = True
send_callbacks = base.create(textDAT, 'send_callbacks')
send_callbacks.text = '''import socket, struct, math

_sock = None

def _osc_string(s):
    b = s.encode("ascii") + b"\\0"
    pad = (4 - len(b) % 4) % 4
    return b + b"\\0" * pad

def _osc_float(address, value):
    return _osc_string(address) + _osc_string(",f") + struct.pack(">f", value)

def onValueChange(channel, sampleIndex, val, prev):
    global _sock
    if not math.isfinite(val) or not 0 <= val <= 1:
        return
    if _sock is None:
        _sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    _sock.sendto(_osc_float("/cw/amount", float(val)), ("127.0.0.1", 7411))

def onOffToOn(channel, sampleIndex, val, prev):
    return

def onWhileOn(channel, sampleIndex, val, prev):
    return

def onOnToOff(channel, sampleIndex, val, prev):
    return

def onValueStart(channel, sampleIndex, val):
    return

def whileValueBelowZero(channel, sampleIndex, val, prev):
    return

def valueStartNegative(channel, sampleIndex, val):
    return
'''
sender.par.callbacks = send_callbacks

for index, child in enumerate([receiver, callbacks, value, motion, speed, color, from_td, sender, send_callbacks]):
    child.nodeX = index * 220
    child.nodeY = 0
ui.status = 'Creative Workstation: localhost OSC 7401 ready in /cw_probe (/cw/amount, /cw/motion); from_td sends to 7411'
