# INTERPLAY-01 test tool (not the artwork): /interplay/inbox runs ip_inbox.py when it changes, writes ip_inbox.out
# (Textport drops keys at low FPS on the real TD, 11-25). Removed with /interplay.
ip = op('/interplay')
old = ip.op('inbox')
if old is not None:
    old.destroy()
ib = ip.create(executeDAT, 'inbox')
ib.nodeX, ib.nodeY = 1600, -260
ib.text = '''
import os, io, traceback, contextlib
D = r"C:\\Users\\User\\Documents\\Creative-Workstation"
_st = [0.0, 0.0]
def onFrameStart(frame):
    if absTime.seconds - _st[1] < 1.0:
        return
    _st[1] = absTime.seconds
    p = os.path.join(D, "ip_inbox.py")
    try:
        m = os.path.getmtime(p)
    except OSError:
        return
    if m == _st[0]:
        return
    _st[0] = m
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            exec(open(p, encoding="utf-8").read(), dict(globals()))
        res = "OK"
    except Exception:
        res = traceback.format_exc()
    with open(os.path.join(D, "ip_inbox.out"), "w", encoding="utf-8") as f:
        f.write("%s\\n%s\\n%s" % (m, res, buf.getvalue()))
'''
ib.par.framestart = True
ib.par.active = True
print('INBOX ready')
