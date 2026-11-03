"""Run this trusted file in a new TouchDesigner project's Textport.
Creates /cw_probe only; refuses to replace an existing component.

Receives on 127.0.0.1:7401 (OSC):
  /cw/amount  one float 0..1   -> CHOP 'amount' (red of TOP 'preview')         [CONNECT-001]
  /cw/motion  one float 0..16  -> CHOP 'motion' (speed factor of the plugged    [2026-11-03]
              motion: 1 = the shape's own speed, 0 = stopped). Use op('/cw_probe/motion')['motion']
              anywhere in your network. 'spin' (Speed CHOP) adds it up over time: +1 per second at the
              shape's own speed. Multiply by 288 for degrees if you want the Mock cube's 0.8 rev/s.
Anything else is ignored.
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
for index, child in enumerate([receiver, callbacks, value, motion, speed, color]):
    child.nodeX = index * 220
    child.nodeY = 0
ui.status = 'Creative Workstation: localhost OSC 7401 ready in /cw_probe (/cw/amount, /cw/motion)'
