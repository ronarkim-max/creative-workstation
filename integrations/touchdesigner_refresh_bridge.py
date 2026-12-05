"""이미 /cw_probe가 있는 TD에서 앱 다리(send_picture Execute DAT)의 코드만 새 판으로 바꾼다.

TD Textport에서 한 번:  f = r'<integrations 폴더>\\touchdesigner_refresh_bridge.py'; exec(open(f, encoding='utf-8').read(), dict(globals(), __file__=f))
- touchdesigner_setup.py 안의 `picture.text = '''...'''` 값을 그대로 읽어 /cw_probe/send_picture 의 글에만 넣는다
  (다른 연산자·사용자 네트워크·값은 그대로). 연결은 한 번 끊겼다가 저절로 다시 붙는다.
- PK-07(2026-11-09): 결과 고르기 코드(td_pick.py)를 /cw_probe/pick_code Text DAT에 넣는다(없으면 /cw_probe 안에 그 Text DAT
  하나만 새로 만든다 — 우리 COMP 안, 사람 네트워크는 그대로).
- 시작 파일(CW_Start_*.toe)은 바꾸지 않는다 — 다음에 TD를 새로 켜면 옛 다리로 시작할 수 있다. 시작 파일은 깨끗한 새 프로젝트에서
  touchdesigner_autostart.py를 다시 실행해 바꾼다.
"""
import ast
import os

_here = os.path.dirname(os.path.abspath(__file__))
_setup = os.path.join(_here, 'touchdesigner_setup.py')
with open(_setup, encoding='utf-8') as _h:
    _tree = ast.parse(_h.read())
_text = None
for _n in ast.walk(_tree):
    if (isinstance(_n, ast.Assign) and len(_n.targets) == 1 and isinstance(_n.targets[0], ast.Attribute)
            and isinstance(_n.targets[0].value, ast.Name) and _n.targets[0].value.id == 'picture'
            and _n.targets[0].attr == 'text' and isinstance(_n.value, ast.Constant)):
        _text = _n.value.value
if not isinstance(_text, str):
    raise RuntimeError('picture.text not found in ' + _setup)
_dat = op('/cw_probe/send_picture')
if _dat is None:
    raise RuntimeError('/cw_probe/send_picture is missing -- run touchdesigner_setup.py instead')
with open(os.path.join(_here, 'td_pick.py'), encoding='utf-8') as _h:
    _pick_text = _h.read()
compile(_pick_text, 'td_pick.py', 'exec')  # a broken file is refused before anything in TD changes
# CW-BRIDGE-HOME: setup.py 안의 bridge_refresh 글도 같은 방법으로 읽어, 없으면 /cw_probe 안에 만든다(옛 시작 파일 → 다음부터 TD를 열 때 저절로 새 다리)
_refresh_text = None
for _n in ast.walk(_tree):
    if (isinstance(_n, ast.Assign) and len(_n.targets) == 2 and isinstance(_n.targets[1], ast.Name)
            and _n.targets[1].id == 'BRIDGE_REFRESH_TEXT' and isinstance(_n.value, ast.Constant)):
        _refresh_text = _n.value.value
_code = op('/cw_probe/pick_code') or op('/cw_probe').create(textDAT, 'pick_code')
_code.text = _pick_text
_dat.text = _text
if isinstance(_refresh_text, str) and op('/cw_probe/bridge_refresh') is None:
    compile(_refresh_text, 'bridge_refresh', 'exec')
    _ref = op('/cw_probe').create(executeDAT, 'bridge_refresh')
    _ref.text = _refresh_text
    _ref.par.start = True
    _ref.par.active = True
# TD-PROBE-UPGRADE-01 (2026-11-22 PC): 옛 /cw_probe에는 뒤에 생긴 받는 값(WORLD-TIME-01 world_* 등)의 CHOP·받기 규칙이 없어
# 앱이 보내도 TD가 버렸음(조수정 TD가 "built without: /cw_probe/world_beat …"). setup.py의 receive_callbacks 글을 같은 방법으로 읽어
# 그 글로 바꾸고, 그 글의 LIMITS에 있는데 없는 Constant CHOP만 /cw_probe 안에 새로 만든다(있는 연산자·값·사람 네트워크는 그대로).
_cb_text = None
for _n in ast.walk(_tree):
    if (isinstance(_n, ast.Assign) and len(_n.targets) == 1 and isinstance(_n.targets[0], ast.Attribute)
            and isinstance(_n.targets[0].value, ast.Name) and _n.targets[0].value.id == 'callbacks'
            and _n.targets[0].attr == 'text' and isinstance(_n.value, ast.Constant)):
        _cb_text = _n.value.value
_added = []
_cb_dat = op('/cw_probe/receive_callbacks')
if isinstance(_cb_text, str) and _cb_dat is not None:
    compile(_cb_text, 'receive_callbacks', 'exec')
    _limits = {}
    for _n in ast.walk(ast.parse(_cb_text)):
        if isinstance(_n, ast.Assign) and len(_n.targets) == 1 and isinstance(_n.targets[0], ast.Name) and _n.targets[0].id == 'LIMITS':
            _limits = ast.literal_eval(_n.value)
    _starts = {'motion': 1.0, 'wind': 1.0, 'particles': 1.0, 'fm': 1.0, 'world_bpm': 120.0}
    for _addr, (_name, _top) in _limits.items():
        if op('/cw_probe/' + _name) is None:
            _c = op('/cw_probe').create(constantCHOP, _name)
            _c.par.name0 = _name
            _c.par.value0 = _starts.get(_name, 0.0)
            _added.append(_name)
    _cb_dat.text = _cb_text
print('Creative Workstation: receive rules refreshed' + (' · added ' + ', '.join(_added) if _added else ' · no CHOP missing'))
print('Creative Workstation: bridge code refreshed (' + str(len(_text)) + ' chars) and pick code (' + str(len(_pick_text)) + ' chars) from ' + _here)
