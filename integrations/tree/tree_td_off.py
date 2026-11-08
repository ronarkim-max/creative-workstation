"""TREE-01 되돌리기: out_picture를 tree_td.py 전의 입력으로 다시 잇고, tree_*를 지운다(/cw_probe 안 우리 것만)."""
base = op('/cw_probe')
prev = base.fetch('cw_tree_prev', '')
picture = base.op('out_picture')
if prev and op(prev) is not None:
    picture.inputConnectors[0].connect(op(prev))
for o in [c for c in base.children if c.name.startswith('tree_')]:
    o.destroy()
print('CW tree TD: removed; out_picture <- ' + (prev or '(unchanged)'))
