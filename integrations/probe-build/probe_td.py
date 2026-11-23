"""시험 짓기(TouchDesigner): 앱의 '뒤에서 짓기'(MCP) 길과 실행 취소를 확인하는 작은 그림.

우리 /cw_probe(앱 다리가 있는 곳) 안에 probe_* 연산자만 새로 만든다(다시 실행하면 probe_*만 새로 지음). 사용자 네트워크는 안 건드림.
- probe_ctrl(Constant CHOP): speed · amount — 사람·앱이 고치는 값.
- probe_noise(Noise TOP)가 시간에 따라 흐르고 probe_level(Level TOP)이 밝기를 맞춘다 → out_picture.
- 되돌리기: probe_td_off.py(out_picture를 원래 입력으로 다시 잇고 probe_*를 지움).
"""
base = op('/cw_probe')
assert base is not None, '/cw_probe가 없어요 — touchdesigner_setup.py를 먼저'
skipped = []


def setp(node, name, value=None, expr=None):
    par = getattr(node.par, name, None)
    if par is None:
        skipped.append(node.name + '.' + name)
        return
    try:
        if expr is not None:
            par.expr = expr
        else:
            par.val = value
    except Exception as e:  # 이 TD에 없는 메뉴 값 등 — 나머지는 계속
        skipped.append('%s.%s (%s)' % (node.name, name, str(e)[:60]))


def make(kind, name, x, y):
    old = base.op(name)
    if old is not None:
        old.destroy()
    o = base.create(kind, name)
    o.nodeX, o.nodeY = x, y
    return o


ctrl = make(constantCHOP, 'probe_ctrl', 0, -1400)
setp(ctrl, 'const0name', 'speed')
setp(ctrl, 'const0value', 0.5)
setp(ctrl, 'const1name', 'amount')
setp(ctrl, 'const1value', 1.0)

noise = make(noiseTOP, 'probe_noise', 200, -1400)
setp(noise, 'mono', False)
setp(noise, 'tz', expr="absTime.seconds * op('probe_ctrl')['speed']")
level = make(levelTOP, 'probe_level', 400, -1400)
level.inputConnectors[0].connect(noise)
setp(level, 'brightness1', expr="op('probe_ctrl')['amount']")

# out_picture ← probe_level (원래 입력은 기억해 두고 probe_td_off.py로 되돌림)
picture = base.op('out_picture')
if picture is not None:
    prev = picture.inputs[0].path if picture.inputs else ''
    if prev and not prev.split('/')[-1].startswith('probe_') and not base.fetch('cw_probe_prev', ''):  # 처음 한 번만
        base.store('cw_probe_prev', prev)
    picture.inputConnectors[0].connect(level)
print('CW probe TD: built %d operators; skipped %s' % (len([o for o in base.children if o.name.startswith('probe_')]), ', '.join(skipped) or '-'))
