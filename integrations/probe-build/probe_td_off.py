"""시험 짓기 되돌리기(TD): out_picture를 probe_td.py 전의 입력으로 다시 잇고, probe_*를 지운다(/cw_probe 안 우리 것만)."""
base = op('/cw_probe')
prev = base.fetch('cw_probe_prev', '')
picture = base.op('out_picture')
if picture is not None and prev and op(prev) is not None:
    picture.inputConnectors[0].connect(op(prev))
base.unstore('cw_probe_prev')
for o in [c for c in base.children if c.name.startswith('probe_')]:
    o.destroy()
print('CW probe TD: removed; out_picture <- ' + (prev or '(unchanged)'))
