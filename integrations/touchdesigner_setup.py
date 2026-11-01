"""Run this trusted file in a new TouchDesigner project's Textport.
Creates /cw_probe only; refuses to replace an existing component.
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
color = base.create(constantTOP, 'preview')
color.par.colorr.expr = "op('amount')[0].eval()"
color.par.colorg = 0.25
color.par.colorb = 0.5
callbacks = base.create(textDAT, 'receive_callbacks')
callbacks.text = '''import math
def onReceiveOSC(dat, rowIndex, message, byteData, timeStamp, address, args, peer):
    if address != '/cw/amount' or len(args) != 1:
        return
    value = args[0]
    if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not 0 <= value <= 1:
        return
    parent().op('amount').par.value0 = value
    parent().store('last_received', value)
'''
receiver.par.callbacks = callbacks
receiver.par.active = True
for index, child in enumerate([receiver, callbacks, value, color]):
    child.nodeX = index * 220
    child.nodeY = 0
ui.status = 'Creative Workstation: localhost OSC 7401 ready in /cw_probe'
