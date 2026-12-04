"""Run this trusted file in a new TouchDesigner project's Textport.
Creates /cw_probe only; refuses to replace an existing component.

Receives on 127.0.0.1:7401 (OSC):
  /cw/amount  one float 0..1   -> CHOP 'amount' (red of TOP 'preview')         [CONNECT-001]
  /cw/motion  one float 0..16  -> CHOP 'motion' (speed factor of the plugged    [2026-11-03]
              motion: 1 = the shape's own speed, 0 = stopped). Use op('/cw_probe/motion')['motion']
              anywhere in your network. 'spin' (Speed CHOP) adds it up over time: +1 per second at the
              shape's own speed. Multiply by 288 for degrees if you want the Mock cube's 0.8 rev/s.
  /cw/wind /cw/particles /cw/fm /cw/hesitate                                    [2026-11-04, 3단계]
              -> CHOPs 'wind' (0..2, MOCK wind sensor, 1 = normal wind), 'particles' (0..16, particle speed factor of a
              plugged motion), 'fm' (0..16, sound FM factor of a plugged motion), 'hesitate' (0 or 1: 1
              while the app's wind stays under 0.35 for more than 0.15 s). Sent only when chosen in the app.
  /cw/sound                                                                     [2026-11-05, UCR-SLICE-01]
              -> CHOP 'sound' (0..20): the FM modulation index our real Web Audio sound uses right now
              (first FM node wired to the app's Result; follows the app's structure, Mapper, wind, plugs).
Anything else is ignored.

Sends to 127.0.0.1:7411 whenever you change 'from_td' (CHOP 'from_td', value0, 0..1):   [2026-11-03]
  the app's Mapper Amount follows it live (if "TouchDesigner와 실시간으로 잇기" is on in the app),
  which changes the particle speed on screen. This is a SEPARATE control from 'amount' above:
  changing 'amount' (received from the app) never sends anything back, so turning both on cannot loop.
  ASSUMPTION: the 'send_from_td' CHOP Execute DAT's onValueChange(channel, sampleIndex, val, prev) signature
  (TD's standard template; its code is the DAT's own text) could not be run inside this sandbox — if it does not fire when you drag from_td's value0 in TouchDesigner's own
  Parameters pane, open send_from_td, check its "Value Change" toggle is on, and tell Claude what you see.

Shows TouchDesigner's REAL picture inside the app (VISUAL-01, 2026-11-04):
  Whatever is wired into the Null TOP 'out_picture' is what the app's result screen shows. This script
  wires a small TD-made visual into it ('look': Noise TOP whose speed follows 'amount', rotated by 'spin');
  rewire 'out_picture' to your own network to see your own work in the app. 'out_small' scales it to
  640x360, and the Execute DAT 'send_picture' sends it every frame (at most 30 per second) as JPEG over
  TCP to 127.0.0.1:7421 ('CWF1' + 4-byte length + JPEG). If the app is not running it retries once a
  second; if the app is slow it skips frames instead of piling them up.
  'tone' + 'speaker' make a real TD sound whose pitch follows 'amount'. 'speaker' starts OFF; turn its
  Active on to hear it.
  ASSUMPTION (not runnable in the cloud sandbox): exact parameter names of the Noise/Transform/Resolution
  TOPs and Audio CHOPs; any that do not exist are skipped and listed in the Textport instead of stopping
  the script. saveByteArray stalls TD briefly each frame (GPU download + JPEG encode); measured cost unknown.
  The same connection also carries a READ-ONLY snapshot ('CWS1' + length + JSON) of the operators upstream of
  out_picture -- wires and op('...') references inside expressions, with their non-default parameters -- once a
  second when it changed, so the app can show TD's real generating structure. Nothing is ever written to TD
  outside /cw_probe. It also sends a 160x90 picture of each TOP in that chain ('CWT1', up to 8 per second, via
  our own 'thumb_src' Select TOP + 'thumb'), so each real step can be seen in the app.
  The app may ask (same connection, 'CWC1' + JSON {"v":1,"view": path or null}) to show one TOP of that chain
  in its result screen: only our own 'view_src' Select TOP changes, and only to a path from the latest snapshot.
  It may change a plain (constant) value of an operator from that snapshot ({"v":1,"set":{"path","par","value"}},
  number or on/off only; expressions are never overwritten; the app keeps the old value for undo).
  It may also choose the picture quality ({"v":1,"quality":"low"|"mid"|"high"} = 320x180@15 / 640x360@30 /
  1280x720@30): only our sender and our 'out_small' change.
  PK-16 (EPL-01): {"v":1,"analyze":{"root"?: path},"ack":id} answers (CWK1 data) the real generating structure of the
  network open in this TD -- operators, wires, parameters with expressions, CHOP samples, DAT text, files and whether they
  exist -- READ-ONLY (pick_code.analyze): nothing is cooked, pulsed or written, private COMPs are not looked into.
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
# 3단계: the app's other signals, one Constant CHOP each (channel name = op name), read with op('/cw_probe/wind')['wind'] etc.
signal_ops = []
for _name, _start in (('wind', 1.0), ('particles', 1.0), ('fm', 1.0), ('hesitate', 0.0), ('sound', 0.0), ('swarm', 0.0), ('surface', 0.0)):
    _op = base.create(constantCHOP, _name)
    _op.par.name0 = _name
    _op.par.value0 = _start
    signal_ops.append(_op)
# WORLD-TIME-01 (2026-11-21): the app's world timeline, one Constant CHOP each — read with op('/cw_probe/world_seconds')['world_seconds'] etc.
# /cw/world/seconds (work time, s) · /cw/world/beat (beats from 0) · /cw/world/bpm · /cw/world/playing (0/1). Sent only while the app's timeline moves.
# SEQ-LINK-01 (2026-12-04): the app's music sequencer -> TD with two fixed names (beat = 1 on each rhythm hit, note = melody pitch 0..1) — op('/cw_probe/seq_beat')['seq_beat']
# BAND-LINK-01 (2026-12-04): loudness and band energy of the app's sound (0..1) — band_level, band_low (20-250 Hz), band_mid (250 Hz-2 kHz), band_high (2-10 kHz)
for _name, _start in (('world_seconds', 0.0), ('world_beat', 0.0), ('world_bpm', 120.0), ('world_playing', 0.0), ('seq_beat', 0.0), ('seq_note', 0.0), ('band_level', 0.0), ('band_low', 0.0), ('band_mid', 0.0), ('band_high', 0.0)):
    _op = base.create(constantCHOP, _name)
    _op.par.name0 = _name
    _op.par.value0 = _start
    signal_ops.append(_op)
# 'spin' adds the speed factor up over time (a running rotation amount, unbounded).
speed = base.create(speedCHOP, 'spin')
speed.inputConnectors[0].connect(motion)
color = base.create(constantTOP, 'preview')
color.par.colorr.expr = "op('amount')[0].eval()"
color.par.colorg.expr = "min(1, op('motion')[0].eval() / 2)"
color.par.colorb = 0.5
callbacks = base.create(textDAT, 'receive_callbacks')
callbacks.text = '''import math
LIMITS = {'/cw/seq/beat': ('seq_beat', 1.0), '/cw/seq/note': ('seq_note', 1.0), '/cw/band/level': ('band_level', 1.0), '/cw/band/low': ('band_low', 1.0), '/cw/band/mid': ('band_mid', 1.0), '/cw/band/high': ('band_high', 1.0), '/cw/amount': ('amount', 1.0), '/cw/motion': ('motion', 16.0), '/cw/wind': ('wind', 2.0), '/cw/particles': ('particles', 16.0), '/cw/fm': ('fm', 16.0), '/cw/hesitate': ('hesitate', 1.0), '/cw/sound': ('sound', 20.0), '/cw/swarm': ('swarm', 1.0), '/cw/surface': ('surface', 4.0), '/cw/world/seconds': ('world_seconds', 1000000.0), '/cw/world/beat': ('world_beat', 1000000.0), '/cw/world/bpm': ('world_bpm', 400.0), '/cw/world/playing': ('world_playing', 1.0)}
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
sender = base.create(chopexecuteDAT, 'send_from_td')
# A CHOP Execute DAT keeps its Python in its OWN text (it has no 'callbacks' parameter; checked in
# Derivative's CHOP Execute DAT docs 2026-11-04).
sender.text = '''import socket, struct, math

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

def whileOn(channel, sampleIndex, val, prev):
    return

def onOnToOff(channel, sampleIndex, val, prev):
    return

def whileOff(channel, sampleIndex, val, prev):
    return
'''
# The CHOP list parameter is 'chops' in a real TD (Derivative's CHOP Execute DAT docs); an older/other build
# name is tried only if that one is missing, and a missing name is reported instead of stopping the install.
_chops_par = getattr(sender.par, 'chops', None) or getattr(sender.par, 'chop', None)
if _chops_par is None:
    print("CW setup: CHOP Execute DAT has no 'chops' parameter in this TouchDesigner; TD -> app amount is off.")
else:
    _chops_par.val = from_td
if getattr(sender.par, 'valuechange', None) is not None:
    sender.par.valuechange = True

# ---- TD's real picture -> the app's result screen (VISUAL-01) ----
skipped = []
def setp(node, name, value=None, expr=None):
    """Set one parameter; a name this TD build does not have is skipped and reported, never fatal."""
    par = getattr(node.par, name, None)
    if par is None:
        skipped.append(node.name + '.' + name)
        return
    if expr is not None:
        par.expr = expr
    else:
        par.val = value

look = base.create(noiseTOP, 'look')
setp(look, 'outputresolution', 'custom')
setp(look, 'resolutionw', 1280)
setp(look, 'resolutionh', 720)
setp(look, 'mono', False)
setp(look, 'period', expr="0.6 + 2.4 * op('amount')[0] + 1.5 * op('swarm')[0]")
setp(look, 'tz', expr="absTime.seconds * (0.15 + op('amount')[0])")
turn = base.create(transformTOP, 'turn')
turn.inputConnectors[0].connect(look)
setp(turn, 'rotate', expr="op('spin')[0] * 36")
setp(turn, 'extend', 'mirror')
# COMBINE-01 (2026-11-04): Blender's live picture comes in through the app into our own Script TOP, and our
# Composite TOP joins it with the TD picture, so out_picture is ONE combined work made by both programs. With no
# Blender picture the Script TOP is black and 'screen' leaves the TD picture as it is.
from_blender_cb = base.create(textDAT, 'from_blender_callbacks')
from_blender_cb.text = """import numpy

# ASSUMPTION (not checked in a real TD): TD textures start at the bottom row, like Blender's GPU read-back, so rows
# are copied as they come. If the Blender picture shows upside down in TD, set this to True.
FLIP_ROWS = False

def onSetupParameters(scriptOp):
    return

def onPulse(par):
    return

def onCook(scriptOp):
    frame = scriptOp.fetch('cw_frame', None, search=False)
    if frame is None:
        return
    width, height, rgba = frame
    pixels = numpy.frombuffer(rgba, dtype=numpy.uint8).reshape(height, width, 4)
    if FLIP_ROWS:
        pixels = pixels[::-1]
    scriptOp.copyNumpyArray(numpy.ascontiguousarray(pixels))
"""
from_blender = base.create(scriptTOP, 'from_blender')
setp(from_blender, 'callbacks', from_blender_cb)
combine = base.create(compositeTOP, 'combine')
combine.inputConnectors[0].connect(turn)
try:
    combine.inputConnectors[1].connect(from_blender)  # multi-input TOPs show the next free input once one is wired
except IndexError:
    from_blender.outputConnectors[0].connect(combine)  # an output connector adds a new input on the target
# FOUR-01 (2026-11-08, 사용자 "블렌더·TD·맥스·에이블턴을 다 활용해서 하나의 작품"): the app's own real 3D/particle picture
# also comes in (CWA1, same layout as CWB1) into our from_app Script TOP and is joined here, so out_picture is one
# picture made by TD + Blender + the app. With no app picture the Script TOP is black and 'screen' changes nothing.
from_app = base.create(scriptTOP, 'from_app')
setp(from_app, 'callbacks', from_blender_cb)
try:
    combine.inputConnectors[2].connect(from_app)
except IndexError:
    from_app.outputConnectors[0].connect(combine)
setp(combine, 'operand', 'screen')
setp(combine, 'prefit', 'fill')  # every input fills the whole frame (the app relies on this to map a click back)
out_picture = base.create(nullTOP, 'out_picture')
out_picture.inputConnectors[0].connect(combine)
# What the app shows: normally out_picture; the app may ask to look at one earlier stage of the chain
# (only this Select TOP inside /cw_probe changes, never the user's network).
view_src = base.create(selectTOP, 'view_src')
setp(view_src, 'top', out_picture.path)
out_small = base.create(resolutionTOP, 'out_small')
out_small.inputConnectors[0].connect(view_src)
setp(out_small, 'outputresolution', 'custom')
setp(out_small, 'resolutionw', 640)
setp(out_small, 'resolutionh', 360)

thumb_src = base.create(selectTOP, 'thumb_src')  # points at one TOP of the chain at a time (set by send_picture)
thumb = base.create(resolutionTOP, 'thumb')
thumb.inputConnectors[0].connect(thumb_src)
setp(thumb, 'outputresolution', 'custom')
setp(thumb, 'resolutionw', 160)
setp(thumb, 'resolutionh', 90)

picture = base.create(executeDAT, 'send_picture')
# An Execute DAT also keeps its Python in its own text (no 'callbacks' parameter; Execute DAT docs).
picture.text = '''import socket, struct, time, select, json, math, re, posixpath, ast, random

HOST, PORT, MAX_FPS, QUALITY = "127.0.0.1", 7421, 30, 0.75
_s = None
_connected = False
_pending = b""
_next_try = 0.0
_connect_at = 0.0
_last = 0.0
# Read-only snapshot of the real generating structure upstream of out_picture (VISUAL-01-Q prep).
_REF = re.compile(r"op\\(\\s*[\\x27\\x22]([^\\x27\\x22]+)[\\x27\\x22]\\s*\\)")
_FAMILIES = ("TOP", "CHOP", "SOP", "DAT", "COMP", "MAT", "POP", "OBJ")
_last_structure = None
_next_structure = 0.0
# I119-B: TD's OP.id stays with an operator through a rename but only in this TD session (Derivative OP Class: not kept when the
# file is opened again; TD has no id saved in the .toe). So it is sent as a SESSION id: 's:<this bridge load>:<OP.id>'. The app
# compares it only with ids from the same load; after TD restarts it checks path + type instead (target-resolve.ts).
_UID_SCOPE = "s:td%x%08x:" % (int(time.time() * 1000), random.getrandbits(32))
# Small picture of each TOP in that chain (read-only): our own Select TOP 'thumb_src' points at one
# TOP at a time and our 'thumb' (160x90) is read one frame later. Nothing outside /cw_probe changes.
_thumb_paths = []
_snapshot_paths = set()  # every operator of the latest snapshot: the only ones the app may edit
_thumb_index = 0
_thumb_waiting = None
_next_thumb = 0.0
# Optional features (structure, step pictures, stage view) rely on TD names that could not be checked in the
# cloud. If one fails in this TD, it is switched off and reported ONCE; the main picture keeps going.
_off = set()

def _optional(feature, fn, *args):
    if feature in _off:
        return None
    try:
        return fn(*args)
    except (BlockingIOError, InterruptedError, ConnectionError):
        raise  # network conditions are handled by onFrameEnd, not a broken feature
    except Exception as error:
        _off.add(feature)
        print("Creative Workstation: '" + feature + "' switched off in this TouchDesigner: " + repr(error)[:300])
        return None

# Commands from the app ('CWC1' + length + JSON). Only {"v":1,"view": path-or-null} exists: show one TOP of
# the latest snapshot in the app (via our own view_src), or null for out_picture again. Anything else is ignored.
_inbuf = bytearray()
_BLENDER_MAX = 4 + 1280 * 1280 * 4

# EXT-ACK-01 (2026-11-05): a command that carries "ack": "<id>" gets an answer once it has really been tried:
# 'CWK1' + length + {"v":1,"ack":id,"status":"applied"|"rejected","detail":text}. "applied" means TD changed it
# (a value edit is read back); anything else is "rejected" with the reason. The app never counts a command as done
# without this answer (no answer in time = "unknown" in the app).
_acks = []

def _run(feature, fn, arg):
    if feature in _off:
        return "'" + feature + "' is switched off in this TouchDesigner"
    try:
        return fn(arg)
    except (BlockingIOError, InterruptedError, ConnectionError):
        raise
    except Exception as error:
        _off.add(feature)
        print("Creative Workstation: '" + feature + "' switched off in this TouchDesigner: " + repr(error)[:300])
        return "error: " + repr(error)[:200]

def _ack(command, result):
    ack = command.get("ack")
    if not isinstance(ack, str) or not 1 <= len(ack) <= 64:
        return
    # applied may carry a note: (True, "detail"); a read answer also carries data: (True, "detail", {...}) (PK-07 pick)
    data = result[2] if isinstance(result, tuple) and len(result) == 3 and result[0] is True and isinstance(result[2], dict) else None
    note = result[1] if isinstance(result, tuple) and len(result) in (2, 3) and result[0] is True else None
    done = result is True or note is not None
    answer = {"v": 1, "ack": ack, "status": "applied" if done else "rejected", "detail": str(note)[:380] if note is not None else "" if done else str(result)[:200]}
    if data is not None:
        answer["data"] = data
    body = json.dumps(answer, separators=(",", ":")).encode("utf-8")
    _acks.append(b"CWK1" + struct.pack(">I", len(body)) + body)

def _read_commands():
    """Reads everything waiting (up to 16 MB per frame: a Blender picture is ~0.5 MB). Commands are applied in
    order; of several Blender pictures only the newest is used (no backlog)."""
    global _inbuf
    budget = 16 * 1024 * 1024
    while budget > 0:
        readable, _, _ = select.select([_s], [], [], 0)
        if not readable:
            break
        chunk = _s.recv(1048576)
        if not chunk:
            return False  # the app closed the connection
        _inbuf += chunk
        budget -= len(chunk)
    newest_picture = None
    newest_app = None
    while len(_inbuf) >= 8:
        magic = bytes(_inbuf[:4])
        size = struct.unpack(">I", bytes(_inbuf[4:8]))[0]
        if magic == b"CWB1" or magic == b"CWA1":
            limit = _BLENDER_MAX
        elif magic == b"CWC1":
            limit = 262144  # a plugged fragment can carry up to 120 steps
        else:
            return False
        if size > limit:
            return False
        if len(_inbuf) < 8 + size:
            break
        body = bytes(_inbuf[8:8 + size])
        del _inbuf[:8 + size]
        if magic == b"CWB1":
            newest_picture = body
            continue
        if magic == b"CWA1":
            newest_app = body
            continue
        try:
            command = json.loads(body.decode("utf-8"))
        except ValueError:
            continue
        if isinstance(command, dict) and command.get("v") == 1 and "view" in command:
            _optional("stage view", _apply_view, command["view"])
        if isinstance(command, dict) and command.get("v") == 1 and command.get("quality") in _QUALITY:
            _optional("quality", _apply_quality, command["quality"])
        if isinstance(command, dict) and command.get("v") == 1 and command.get("mcp") in ("start", "stop"):
            _ack(command, _run("mcp", _apply_mcp, command["mcp"]))
        if isinstance(command, dict) and command.get("v") == 1 and isinstance(command.get("set"), dict):
            _ack(command, _run("value edit", _apply_set, command["set"]))
        if isinstance(command, dict) and command.get("v") == 1 and isinstance(command.get("watch"), list):
            _optional("watch", _apply_watch, command["watch"])
        if isinstance(command, dict) and command.get("v") == 1 and isinstance(command.get("plug"), dict):
            _ack(command, _run("plug", _apply_plug, command["plug"]))
        if isinstance(command, dict) and command.get("v") == 1 and "unplug" in command:
            _ack(command, _run("plug", _apply_unplug, command["unplug"]))
        if isinstance(command, dict) and command.get("v") == 1 and isinstance(command.get("branch"), dict):
            _ack(command, _run("versions", _apply_branch, command["branch"]))
        if isinstance(command, dict) and command.get("v") == 1 and "unbranch" in command:
            _ack(command, _run("versions", _apply_unbranch, command["unbranch"]))
        if isinstance(command, dict) and command.get("v") == 1 and isinstance(command.get("pick"), dict):
            _guarded_pick(command)  # answered (with data) when every Render Pick is read, usually this same frame
        if isinstance(command, dict) and command.get("v") == 1 and isinstance(command.get("contrib"), dict):
            _ack(command, _run("contrib experiment", _contrib, command["contrib"]))
        if isinstance(command, dict) and command.get("v") == 1 and isinstance(command.get("analyze"), dict):
            _ack(command, _analyze(command["analyze"]))  # PK-16: read-only source analysis (answered with data)
    if newest_picture is not None:
        _optional("blender picture", _apply_blender_picture, newest_picture)
    if newest_app is not None:
        _optional("app picture", _apply_blender_picture, newest_app, "from_app")
    return True

def _missing_picture_top(name):
    """TD-FROMAPP-01 (PC P49 11-25: 'app picture' switched off — op('from_app') None). Bridge refresh only replaces
    our code, so a cw_probe made by an older setup lacks the from_app Script TOP. Add it inside OUR bridge component
    only (never the user's network), with the same callbacks as from_blender, and join it to our combine TOP."""
    here = parent()
    source = op("from_blender")
    if here is None or source is None or name != "from_app":
        return None
    made = here.create(scriptTOP, name)
    made.par.callbacks = source.par.callbacks.eval()
    combine = op("combine")
    if combine is not None:
        try:
            combine.inputConnectors[len(combine.inputs)].connect(made)
        except (IndexError, AttributeError):
            made.outputConnectors[0].connect(combine)
    made.nodeX, made.nodeY = source.nodeX, source.nodeY - 150
    print("Creative Workstation: added missing from_app picture input to the bridge")
    return made

def _apply_blender_picture(body, name="from_blender"):
    """COMBINE-01: hand the newest Blender picture (uint16 width, height + RGBA rows bottom-up) to our own
    from_blender Script TOP, which copies it into its texture when it cooks."""
    width, height = struct.unpack(">HH", body[:4])
    if not (16 <= width <= 1280 and 16 <= height <= 1280) or len(body) != 4 + width * height * 4:
        return
    target = op(name)
    if target is None:
        target = _missing_picture_top(name)  # TD-FROMAPP-01: a bridge made before FOUR-01 has no from_app TOP
        if target is None:
            return
    target.store("cw_frame", (width, height, body[4:]))
    target.cook(force=True)

def _same(now, want):
    if isinstance(want, bool):
        return bool(now) == want
    if isinstance(want, (int, float)) and isinstance(now, (int, float)) and math.isfinite(want):
        return abs(float(now) - float(want)) <= 1e-6 * max(1.0, abs(float(want)))
    return False

_mcp_ours = False

def _apply_mcp(action):
    """BACKGROUND-BUILD-01 (user 2026-11-08: MCP "평소 설정에 넣되 앱이 켤 때만"): the app turns TDMCP's own server on
    while it builds in the background and off when it is done or quits. The only thing written outside /cw_probe:
    /TDMCP's Active (and Yolomode kept OFF = TD asks before MCP deletes). TDMCP keeps its own login (OAuth, a person
    clicks "Allow full control" inside TD) -- this never presses that."""
    import os
    tdmcp = op("/TDMCP")
    if tdmcp is None:
        if action != "start":
            return True
        tox = os.path.join(os.path.expanduser("~"), "Documents", "Creative-Workstation", "mcp", "TDMCP.tox")
        if not os.path.isfile(tox):
            return "TDMCP.tox not found: " + tox
        tdmcp = op("/").loadTox(tox)
        tdmcp.name = "TDMCP"
    global _mcp_ours
    was_on = bool(getattr(getattr(tdmcp.par, "Active", None), "eval", lambda: False)())
    if action == "start":
        _mcp_ours = _mcp_ours or not was_on  # we turn it off again only if we turned it on
    elif not _mcp_ours:
        return (True, "TDMCP left as it was (not turned on by the app)")
    else:
        _mcp_ours = False
    for name, value in (("Yolomode", False), ("Active", action == "start")):
        par = getattr(tdmcp.par, name, None)
        if par is None:
            return "TDMCP has no parameter " + name
        par.val = value
    return (True, "TDMCP " + ("on" if action == "start" else "off") + " port " + str(getattr(tdmcp.par, "Port", "?")))

def _apply_set(change):
    """App -> TD value edit (TD-WRITE, approved 2026-11-04). Only an operator from the latest snapshot, only an
    existing parameter in plain-value (constant) mode, only a matching value type. Expressions are never
    overwritten. The app keeps the previous value and undoes by sending it back."""
    global _next_structure
    path, name, value = change.get("path"), change.get("par"), change.get("value")
    if path not in _snapshot_paths or not isinstance(name, str) or not re.fullmatch(r"\\w{1,64}", name):
        return "not an operator of the latest snapshot or a bad parameter name"
    target = op(path)
    par = getattr(target.par, name, None) if target is not None else None
    if par is None or "constant" not in str(getattr(par, "mode", "")).lower():
        return "no such parameter, or it is not a plain value (expressions are never overwritten)"
    # Q-01 precondition: "expect" = the value the app last saw. If someone changed it in TD meanwhile, do not overwrite.
    if "expect" in change and not _same(par.eval(), change["expect"]):
        return "changed in TouchDesigner since the app saw it (now " + repr(par.eval())[:40] + "); not overwritten"
    if isinstance(value, bool):
        par.val = value
    elif isinstance(value, (int, float)) and math.isfinite(value) and not isinstance(par.eval(), str):
        par.val = value
    else:
        return "value type does not match the parameter"
    now = par.eval()
    if (bool(now) != value) if isinstance(value, bool) else not (isinstance(now, (int, float)) and abs(float(now) - float(value)) <= 1e-6 * max(1.0, abs(float(value)))):
        return "TouchDesigner kept a different value (" + repr(now)[:40] + "), e.g. the parameter clamps its range"
    _next_structure = 0.0  # show the new value in the app right away
    return True

# Plug (VISUAL-01-Q A4, TD-WRITE approved 2026-11-04): rebuild a fragment from the app library ONLY inside our own
# /cw_plugged/p_<id>. Outside inputs come in through our own Select OPs (original operators are only read), and
# only our out_picture is switched to the fragment; its previous input is stored for unplug (app undo).
_SELECT = {"TOP": ("selectTOP", "top"), "CHOP": ("selectCHOP", "chop"), "SOP": ("selectSOP", "sop")}

def _plug_name(pid):
    return "p_" + re.sub(r"\\W", "_", pid)

def _rebase_expr(expr, op_path, made):
    """op('name') was relative to the step's original parent: inside the fragment keep the local name,
    outside point at the original operator by its absolute path (read only)."""
    folder = op_path.rsplit("/", 1)[0] or "/"
    def swap(match):
        name = match.group(1)
        target = posixpath.normpath(name if name.startswith("/") else folder + "/" + name)
        new = made[target].name if target in made else target
        return "op(" + json.dumps(new) + ")"
    return _REF.sub(swap, expr)

# Q-18 root fix (2026-11-06, user choice "set as a value and tell"): an expression that comes from the app (a plugged
# fragment, a recorded moment) is Python that would run here. Only shapes on an allow-list run: numbers, maths, reading
# operators/channels/parameters (op, parent, me, absTime, math, tdu) and a few pure functions. Anything else - a call to
# your own script module, an import, an attribute starting with "_", a method that changes something - is NOT run: the
# parameter gets the value it had when the fragment was taken, and the answer says how many. The original expression
# stays in the fragment in the app library.
_EXPR_NAMES = {"op", "me", "absTime", "parent", "math", "tdu", "iop", "ipar", "abs", "min", "max", "round", "int", "float", "bool", "str", "len", "True", "False", "None"}
# "pow" only as math.pow (floats overflow quickly); the builtin pow and ** with a big exponent could freeze TD on huge integers
_EXPR_CALLS = {"op", "parent", "abs", "min", "max", "round", "int", "float", "bool", "str", "len", "eval", "pow", "rand", "remap", "clamp", "chan",
               "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sqrt", "exp", "log", "log10", "floor", "ceil", "fabs", "fmod", "radians", "degrees", "hypot", "copysign", "trunc"}
_EXPR_NODES = (ast.Expression, ast.BinOp, ast.UnaryOp, ast.BoolOp, ast.Compare, ast.IfExp, ast.Constant, ast.Name, ast.Attribute, ast.Subscript,
               ast.Call, ast.Load, ast.Tuple, ast.Slice, ast.keyword, ast.operator, ast.unaryop, ast.boolop, ast.cmpop)

def _safe_expr(expr):
    if not isinstance(expr, str) or len(expr) > 512:
        return False
    try:
        tree = ast.parse(expr, mode="eval")
    except (SyntaxError, ValueError):
        return False
    for count, node in enumerate(ast.walk(tree)):
        if count > 300 or not isinstance(node, _EXPR_NODES):
            return False
        if isinstance(node, ast.Name) and node.id not in _EXPR_NAMES:
            return False
        if isinstance(node, ast.Attribute) and node.attr.startswith("_"):
            return False
        if isinstance(node, ast.Constant) and not (node.value is None or isinstance(node.value, (bool, int, float)) or (isinstance(node.value, str) and len(node.value) <= 256)):
            return False
        if isinstance(node, ast.keyword) and node.arg is None:
            return False
        if isinstance(node, ast.Call):
            f = node.func
            name = f.id if isinstance(f, ast.Name) else f.attr if isinstance(f, ast.Attribute) else None
            if name not in _EXPR_CALLS or (name == "pow" and not (isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name) and f.value.id == "math")):
                return False
        # tiny expressions that freeze TD on every cook: 9**9**9, 'x' * 10**8, (1,) * 10**8
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Pow) and not (isinstance(node.right, ast.Constant) and isinstance(node.right.value, (int, float)) and abs(node.right.value) <= 64):
            return False
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Mult) and any(isinstance(x, ast.Tuple) or (isinstance(x, ast.Constant) and isinstance(x.value, str)) for x in (node.left, node.right)):
            return False
    return True

def _frozen_note(frozen):
    if not frozen:
        return True
    return (True, str(len(frozen)) + " expression(s) not on the safe list were set as their recorded value: " + ", ".join(frozen)[:300])

def _apply_plug(item):
    global _next_structure
    pid, root_path, ops = item.get("id"), item.get("root"), item.get("ops")
    if not isinstance(pid, str) or not re.fullmatch(r"[\\w-]{1,64}", pid) or not isinstance(ops, list) or not 1 <= len(ops) <= 120:
        return "bad plug request"
    out = op("/cw_probe/out_picture")
    host = op("/cw_plugged")  # made only once a request has passed every check below (a refused plug leaves nothing)
    name = _plug_name(pid)
    if out is None or (host is not None and host.op(name) is not None) or op("/cw_probe/plug_" + name) is not None:
        return "out_picture missing or this plug already exists"
    if not all(isinstance(o, dict) and isinstance(o.get("path"), str) for o in ops):
        return "bad fragment steps"
    if not any(o["path"] == root_path and o.get("family") == "TOP" for o in ops):
        return "the fragment does not end in a TOP"
    # BIND-EDIT-01: the person may choose what fills each outside input ("<step path>|<input index>" ->
    # "result" = the current result / "none" = leave it empty / an operator path). Our own output chain is not
    # allowed as a source (it would make the picture read itself).
    bind = item.get("bind") or {}
    if not isinstance(bind, dict) or len(bind) > 240:
        return "bad bind"
    for key, source in bind.items():
        if not isinstance(key, str) or not re.fullmatch(r"/[\\w./-]{1,255}\\|\\d{1,2}", key) or not isinstance(source, str):
            return "bad bind"
        if source not in ("result", "none") and (not re.fullmatch(r"/[\\w./-]{1,255}", source) or source == out.path or source.startswith("/cw_probe/plug_") or source.startswith("/cw_plugged")):
            return "bind source not allowed: " + source[:80]
    host = host or op("/").create(baseCOMP, "cw_plugged")
    comp, plug, skipped, frozen = host.create(baseCOMP, name), None, 0, []
    try:
        made = {}
        for o in ops:
            family, kind, step = o.get("family"), o.get("type"), o.get("name")
            if family not in _SELECT or not isinstance(kind, str) or not kind.endswith(family) or not re.fullmatch(r"[A-Za-z]\\w{0,63}", kind):
                raise ValueError("step type not allowed: " + repr(kind))
            if not isinstance(step, str) or not re.fullmatch(r"\\w{1,64}", step):
                raise ValueError("step name not allowed: " + repr(step))
            n = comp.create(kind, step)
            if n.name != step:
                raise ValueError("step name repeats: " + step)
            n.nodeX, n.nodeY = float(o.get("x", 0)), float(o.get("y", 0))
            made[o["path"]] = n
        prev = out.inputs[0] if out.inputs else None
        main_used, k = False, 0
        for o in ops:
            n = made[o["path"]]
            for i, src in enumerate((o.get("inputs") or [])[:len(n.inputConnectors)]):
                if src in made:
                    n.inputConnectors[i].connect(made[src])
                    continue
                # outside the fragment: the person's choice (bind) if any; otherwise the first picture input takes the
                # current result and the rest read their original source
                chosen = bind.get(o["path"] + "|" + str(i))
                if chosen == "none":
                    continue
                if chosen == "result":
                    if prev is None:
                        continue
                    source = prev.path
                elif chosen is not None:
                    source = chosen
                elif not main_used and n.family == "TOP" and prev is not None:
                    source, main_used = prev.path, True
                else:
                    source = str(src)
                found = op(source)
                family = found.family if found is not None and found.family in _SELECT else n.family
                select_type, select_par = _SELECT[family]
                reader = comp.create(select_type, "in_" + str(k))
                k += 1
                reader.nodeX, reader.nodeY = n.nodeX - 200, n.nodeY - 120 * i
                setattr(reader.par, select_par, source)
                n.inputConnectors[i].connect(reader)
            for p in o.get("pars") or []:
                par = getattr(n.par, str(p.get("name")), None) if isinstance(p, dict) else None
                try:
                    if par is None:
                        skipped += 1
                    elif p.get("mode") == "expression" and isinstance(p.get("expr"), str) and _safe_expr(p["expr"]):
                        par.expr = _rebase_expr(p["expr"], o["path"], made)
                    elif p.get("mode") == "expression":
                        par.val = p.get("value")  # not on the safe list: the value it had, never run (Q-18)
                        frozen.append(str(o.get("name"))[:40] + "." + str(p.get("name"))[:40])
                    elif p.get("mode") == "constant":
                        par.val = p.get("value")
                    else:
                        skipped += 1  # export / bind: tied to something outside, not rebuilt
                except Exception:
                    skipped += 1
        comp.store("prev", prev.path if prev is not None else "")
        plug = op("/cw_probe").create(selectTOP, "plug_" + name)
        plug.par.top = made[root_path].path
        plug.nodeX, plug.nodeY = out.nodeX - 160, out.nodeY - 160
        out.inputConnectors[0].connect(plug)
    except Exception:
        if plug is not None:
            plug.destroy()
        comp.destroy()
        raise
    if skipped:
        print("Creative Workstation: plugged " + name + ", " + str(skipped) + " value(s) could not be rebuilt")
    _next_structure = 0.0
    return _frozen_note(frozen)

def _apply_unplug(pid):
    """Undo a plug: out_picture gets its previous input back, then only our select and our COMP are deleted.
    Only the newest plug can go (later plugs read through it)."""
    global _next_structure
    if not isinstance(pid, str) or not re.fullmatch(r"[\\w-]{1,64}", pid):
        return "bad plug id"
    name = _plug_name(pid)
    comp, plug, out = op("/cw_plugged/" + name), op("/cw_probe/plug_" + name), op("/cw_probe/out_picture")
    if comp is None or out is None:
        return "this plug no longer exists"
    current = out.inputs[0] if out.inputs else None
    if plug is not None and current is not None and current.path != plug.path:
        print("Creative Workstation: " + name + " is not the newest plug; remove the newer one first")
        return "this is not the newest plug; remove the newer one first"
    prev_path = comp.fetch("prev", "", search=False)
    prev = op(prev_path) if prev_path else None
    if prev is not None:
        out.inputConnectors[0].connect(prev)
    else:
        out.inputConnectors[0].disconnect()
    if plug is not None:
        plug.destroy()
    comp.destroy()
    _next_structure = 0.0
    return True

# "Start again from here" (VISUAL-01-Q A5, TD-WRITE approved 2026-11-04): TD has no going back in time, so the app
# keeps the values over time and sends one moment. We COPY the operators of the latest snapshot into our own
# /cw_versions/v_<id> (copyOPs keeps their wiring), apply that moment's values to the copies only, and the app can
# show the copy's result. The originals are only read. Device / network operators are never copied (a copy could
# take the same port or play twice): the copies read the original through our own Select OPs instead.
_LIVE = re.compile(r"^(oscin|oscout|udpin|udpout|tcpip|websocket|serial|midiin|midiout|audiodevicein|audiodeviceout|audiostream|videodevicein|videodeviceout|videostream|ndiin|ndiout|dmxin|dmxout|artnet|sacn|keyboardin|mousein|joystick|webserver|webclient|mqtt|timecode|syphonspout|leapmotion|kinect)", re.I)
_READER = {"TOP": ("selectTOP", "top"), "CHOP": ("selectCHOP", "chop"), "SOP": ("selectSOP", "sop"), "DAT": ("selectDAT", "dat")}

def _version_roots():
    host = op("/cw_versions")
    roots = set()
    for comp in (host.children if host is not None else []):
        root = comp.fetch("root", "", search=False) if hasattr(comp, "fetch") else ""
        if root:
            roots.add(root)
    return roots

def _rebase_ref(text, original_folder, made):
    target = posixpath.normpath(text if text.startswith("/") else original_folder + "/" + text)
    return made[target].name if target in made else target

def _apply_branch(item):
    global _next_structure
    vid, moment = item.get("id"), item.get("ops")
    if not isinstance(vid, str) or not re.fullmatch(r"[\\w-]{1,64}", vid) or not isinstance(moment, list) or not 1 <= len(moment) <= 400:
        return "bad version request"
    host = op("/cw_versions") or op("/").create(baseCOMP, "cw_versions")
    name = "v_" + re.sub(r"\\W", "_", vid)
    root = op("out_picture")
    if host.op(name) is not None or root is None or root.path not in _snapshot_paths:
        return "this version already exists or out_picture is not in the latest snapshot"
    originals = [o for o in (op(p) for p in sorted(_snapshot_paths)) if o is not None]
    copyable = [o for o in originals if o.family != "COMP" and not _LIVE.match(o.OPType)]
    if root not in copyable:
        return "out_picture cannot be copied"
    comp = host.create(baseCOMP, name)
    try:
        copies = comp.copyOPs(copyable)
        made = {}
        for original, copy in zip(copyable, copies):
            made[original.path] = copy
        # inputs from operators we did not copy: read the original through our own Select
        k = 0
        for original in copyable:
            copy = made[original.path]
            for i, src in enumerate(getattr(original, "inputs", None) or []):
                if src is None or src.path in made or i >= len(copy.inputConnectors) or src.family not in _READER:
                    continue
                kind, par = _READER[src.family]
                reader = comp.create(kind, "read_" + str(k))
                k += 1
                setattr(reader.par, par, src.path)
                copy.inputConnectors[i].connect(reader)
        # that moment's values, only on the copies
        missing, skipped, recorded, frozen = 0, 0, {}, []
        for o in moment:
            copy = made.get(o.get("path")) if isinstance(o, dict) else None
            if copy is None:
                if not any(x.path == o.get("path") for x in originals):
                    missing += 1  # (device / COMP operators are read, not copied: not missing)
                continue
            folder = o["path"].rsplit("/", 1)[0] or "/"
            named = {p.get("name"): p for p in (o.get("pars") or []) if isinstance(p, dict)}
            recorded[o["path"]] = named
            for par in copy.pars():
                p = named.get(par.name)
                try:
                    if p is None:
                        if _par_mode(par) == "constant" and not getattr(par, "isDefault", True):
                            par.reset()  # was default at that moment
                    elif p.get("mode") == "expression" and isinstance(p.get("expr"), str):
                        own = next((x for x in originals if x.path == o["path"]), None)
                        own_par = getattr(own.par, par.name, None) if own is not None else None
                        # Q-18: run it only when it is on the safe list or is exactly the expression the original operator
                        # has right now (the person's own, already running here); otherwise the copy keeps its own
                        if _safe_expr(p["expr"]) or (own_par is not None and own_par.expr == p["expr"]):
                            par.expr = _rebase_expr(p["expr"], o["path"], made)
                        else:
                            frozen.append(str(o.get("name"))[:40] + "." + str(par.name)[:40])
                    elif p.get("mode") == "constant":
                        value = p.get("value")
                        if getattr(par, "isOP", False) and isinstance(value, str) and value:
                            value = _rebase_ref(value, folder, made)
                        par.val = value
                except Exception:
                    skipped += 1
        # expressions that were not in the moment record still point at the right operators
        for original in copyable:
            copy = made[original.path]
            folder = original.path.rsplit("/", 1)[0] or "/"
            for par in copy.pars():
                try:
                    if _par_mode(par) == "expression" and par.expr and par.name not in recorded.get(original.path, {}):
                        par.expr = _rebase_expr(par.expr, original.path, made)
                except Exception:
                    skipped += 1
        comp.store("root", made[root.path].path)
    except Exception:
        comp.destroy()
        raise
    if missing or skipped:
        print("Creative Workstation: version " + name + ": " + str(missing) + " step(s) no longer exist, " + str(skipped) + " value(s) not applied")
    _next_structure = 0.0
    if frozen:
        return (True, str(len(frozen)) + " recorded expression(s) not on the safe list were not applied (the copy keeps the current one): " + ", ".join(frozen)[:300])
    return True

def _apply_unbranch(vid):
    if not isinstance(vid, str) or not re.fullmatch(r"[\\w-]{1,64}", vid):
        return "bad version id"
    comp = op("/cw_versions/v_" + re.sub(r"\\W", "_", vid))
    if comp is None:
        return "this version no longer exists"
    view = op("view_src")
    if view is not None and str(_par_value(view.par.top)).startswith(comp.path + "/"):
        view.par.top = op("out_picture").path
    comp.destroy()
    return True

# COMBINE-01 (TD values -> Blender, through the app): the app asks to watch up to 8 CHOP channels from the latest
# snapshot; their current values go out every frame ('CWV1' + length + {"v":1,"values":[...]}), null when missing.
# Read only: nothing in TD changes.
_watch = []

def _apply_watch(items):
    global _watch
    chosen = []
    for item in items[:8]:
        if not isinstance(item, dict):
            continue
        path, name = item.get("path"), item.get("chan")
        if path in _snapshot_paths and isinstance(name, str) and 1 <= len(name) <= 64:
            chosen.append((path, name))
    _watch = chosen

def _watch_message():
    values = []
    for path, name in _watch:
        source = op(path)
        channel = source.chan(name) if source is not None and getattr(source, "family", "") == "CHOP" else None
        value = float(channel.eval()) if channel is not None else None
        values.append(value if value is None or math.isfinite(value) else None)
    body = json.dumps({"v": 1, "values": values}, separators=(",", ":")).encode("utf-8")
    return b"CWV1" + struct.pack(">I", len(body)) + body

# Picture quality chosen in the app: only our sender and our out_small change.
_QUALITY = {"low": (320, 180, 15, 0.6), "mid": (640, 360, 30, 0.75), "high": (1280, 720, 30, 0.85)}

def _apply_quality(level):
    global MAX_FPS, QUALITY
    width, height, MAX_FPS, QUALITY = _QUALITY[level]
    small = op("out_small")
    small.par.resolutionw = width
    small.par.resolutionh = height

def _apply_view(path):
    if path is None:
        op("view_src").par.top = op("out_picture").path
    elif isinstance(path, str) and (path in _thumb_paths or path in _version_roots()):
        op("view_src").par.top = path

# PK-07 (2026-11-09): "what made this point of the picture?" ({"v":1,"pick":{"frameId","u","v","ageMs","view"},"ack"}).
# u,v = the place in the shown picture, 0..1, v from the TOP (the app's way); TD's own v runs from the bottom.
# The work is in our Text DAT pick_code (integrations/td_pick.py): it only READS the person's TOPs (TOP.sample) and
# picks a Render TOP with our own Render Pick DAT inside /cw_probe. The answer is an ack with data (steps, render picks)
# or an "unknown" reason (old picture, the network changed after that picture, the app shows another stage).
_picks = []
_shape = None        # the network's shape (paths, types, wires, references, expressions -- not values) last seen
_shape_at = None     # monotonic time it last changed
_sent_pictures = 0   # pictures sent on this connection
_last_picture_at = None
PICK_TRIES = 6       # frames to wait for a Render Pick DAT answer

def _pick_module():
    code = op("pick_code")
    try:
        module = code.module if code is not None else None
        return module if hasattr(module, "trace") else None
    except Exception as error:
        print("Creative Workstation: pick_code does not load: " + repr(error)[:200])
        return None

def _shape_of(snapshot):
    return json.dumps([[o["path"], o["type"], o["inputs"], o["refs"], [[p["name"], p["mode"], p.get("expr")] for p in o["pars"] if p["mode"] != "constant"]]
                       for o in snapshot["ops"]], separators=(",", ":"))

def _note_shape(snapshot, now):
    global _shape, _shape_at
    if snapshot is None:
        return
    shape = _shape_of(snapshot)
    if shape != _shape:
        _shape_at = None if _shape is None else now  # the first shape seen is not a change
        _shape = shape

def _start_pick(command):
    item = command["pick"]
    u, v, frame_id, age, view = item.get("u"), item.get("v"), item.get("frameId"), item.get("ageMs", 0), item.get("view")
    numbers = (u, v, age)
    if not all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in numbers) or not (0 <= u < 1 and 0 <= v < 1 and 0 <= age <= 600000):
        _ack(command, "bad pick request")
        return
    if not isinstance(frame_id, int) or isinstance(frame_id, bool) or frame_id < 0 or not (view is None or isinstance(view, str)):
        _ack(command, "bad pick request")
        return
    mod = _pick_module()
    if mod is None:
        _ack(command, "pick code is not installed in this TouchDesigner: run touchdesigner_refresh_bridge.py once")
        return
    for old in _picks[:]:  # a newer click wins; the older one is answered as superseded
        _finish_pick(old, "a newer pick replaced this one")
    now = time.monotonic()
    _note_shape(_optional("structure", _snapshot, op("out_picture")), now)
    shown = op("view_src").par.top.eval() if op("view_src") is not None else None
    shown_path = getattr(shown, "path", None)
    data = {"v": 1, "frameId": frame_id, "uv": [u, v], "shown": shown_path, "tdFrame": float(getattr(absTime, "frame", 0)),
            "sentPictures": _sent_pictures, "pictureAgoMs": None if _last_picture_at is None else round((now - _last_picture_at) * 1000),
            "shapeAgoMs": None if _shape_at is None else round((now - _shape_at) * 1000)}
    unknown = None
    if age > 1500:
        unknown = "the picture that was clicked is %.1f s old: what is there now is not known" % (age / 1000.0)
    elif _shape_at is not None and (now - _shape_at) * 1000 <= age + 250:
        unknown = "the TouchDesigner network changed %d ms ago, after (or while) the clicked picture was made" % round((now - _shape_at) * 1000)
    elif shown_path is None:
        unknown = "nothing is shown (view_src selects no TOP)"
    elif view is not None and view != shown_path:
        unknown = "the app shows " + view[:120] + " but TouchDesigner now shows " + shown_path[:120]
    elif mod.protected_by(shown) is not None:
        unknown = "the shown picture is inside a private (protected) component"
    if unknown is not None:
        data["unknown"] = unknown
        _ack(command, (True, "", data))
        return
    result = mod.trace(shown, u, 1.0 - v, find=op)
    data["steps"], data["truncated"] = result["steps"], result["truncated"]
    renders = []
    for k, index in enumerate(result["renders"][:4]):
        step = data["steps"][index]
        try:
            skipped = mod.start_render_pick(parent(), k, step["path"], step["uv"][0], step["uv"][1])
            if skipped:
                step["note"] = "Render Pick DAT has no " + ", ".join(skipped) + " here"
            renders.append((k, index))
        except Exception as error:
            step["pick"] = {"none": "render pick failed: " + repr(error)[:160]}
    for index in result["renders"][4:]:
        data["steps"][index]["pick"] = {"none": "more than 4 Render TOPs: not picked"}
    _picks.append({"command": command, "data": data, "renders": renders, "tries": 0})
    _pick_tick()

def _guarded_pick(command):
    """A pick that breaks answers 'rejected' with the error (never stops the picture); it is not switched off for good,
    because the next click may be on a different network."""
    try:
        if command is None:
            _pick_tick()
        else:
            _start_pick(command)
    except (BlockingIOError, InterruptedError, ConnectionError):
        raise
    except Exception as error:
        print("Creative Workstation: pick failed: " + repr(error)[:300])
        answered = False
        for pending in _picks[:]:
            _picks.remove(pending)
            answered = answered or pending["command"] is command
            _ack(pending["command"], "pick failed: " + repr(error)[:160])
        if command is not None and not answered:
            _ack(command, "pick failed: " + repr(error)[:160])

def _finish_pick(pending, reason=None):
    mod = _pick_module()
    for k, index in pending["renders"]:
        pending["data"]["steps"][index]["pick"] = {"none": reason or "the Render Pick DAT gave no answer in %d frames" % PICK_TRIES}
        if mod is not None:
            mod.clear_render_pick(parent(), k)
    pending["renders"] = []
    if reason is not None and "unknown" not in pending["data"]:
        pending["data"]["unknown"] = reason
    if pending in _picks:
        _picks.remove(pending)
    _ack(pending["command"], (True, "", pending["data"]))

def _pick_tick():
    mod = _pick_module()
    for pending in _picks[:]:
        pending["tries"] += 1
        left = []
        for k, index in pending["renders"]:
            got = mod.read_render_pick(parent(), k) if mod is not None else None
            if got is None:
                left.append((k, index))
                continue
            pending["data"]["steps"][index]["pick"] = got
            mod.clear_render_pick(parent(), k)
        pending["renders"] = left
        if not left or pending["tries"] >= PICK_TRIES:
            _finish_pick(pending)

_lab_seq = 0

def _contrib(item):
    """PK-07 bypass experiment, ONLY when a person asks (the app never sends it by itself before PK-18): copy the chain
    into our own /cw_probe/lab_<n>, bypass one step in the copy, compare the copy's picture at (u, v), delete the copy.
    The person's operators are only read."""
    global _lab_seq
    mod = _pick_module()
    if mod is None:
        return "pick code is not installed in this TouchDesigner"
    u, v, target = item.get("u"), item.get("v"), item.get("target")
    if not all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) and 0 <= x < 1 for x in (u, v)) or target not in _snapshot_paths:
        return "bad experiment request (target must be a step of the latest snapshot)"
    root = op("view_src").par.top.eval()
    if getattr(root, "path", None) is None:
        return "nothing is shown"
    traced = mod.trace(root, u, 1.0 - v, find=op)
    chain = [s["path"] for s in traced["steps"] if s["role"] not in ("protected", "other")]
    if target not in chain:
        return "that step does not reach this point of the picture"
    _lab_seq += 1
    result = mod.experiment(parent(), op, root.path, chain, target, u, 1.0 - v, "lab_" + str(_lab_seq))
    if isinstance(result, str):
        return result
    return (True, "", result)

def _analyze(item):
    """PK-16 (EPL-01) read-only analysis of the network open in this TD (pick_code.analyze). A failure answers 'rejected' with the
    error and is NOT switched off for good (the next request may be on another root)."""
    mod = _pick_module()
    if mod is None or not hasattr(mod, "analyze"):
        return "analysis code is not installed in this TouchDesigner: run touchdesigner_refresh_bridge.py once"
    try:
        folder = project.folder
    except Exception:
        folder = ""  # ASSUMPTION A-PK16-TD: project.folder is a global in TD scripts; without it relative files are not checked
    try:
        name = project.name  # PK-16 (b): the open .toe file name, so the app can check it is the analysis copy
    except Exception:
        name = ""
    try:
        return (True, "", mod.analyze(item, op, folder, name))
    except (BlockingIOError, InterruptedError, ConnectionError):
        raise
    except Exception as error:
        print("Creative Workstation: analyze failed: " + repr(error)[:300])
        return "analyze failed: " + repr(error)[:160]

def _par_mode(par):
    mode = str(getattr(par, "mode", "")).lower()
    for name in ("expression", "export", "bind"):
        if name in mode:
            return name
    return "constant"

def _par_value(par):
    try:
        v = par.eval()
    except Exception:
        v = getattr(par, "val", "")
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return v if math.isfinite(v) else str(v)
    return str(getattr(v, "path", v))[:256]

def _input_slots(o):
    """EXT-EDIT-IN-01: [(source op, its output connector, this op's input connector)] from the real connectors (None if TD gives none)."""
    conns = getattr(o, "inputConnectors", None)
    if not conns:
        return None
    out = []
    for k, c in enumerate(list(conns)[:64]):
        for x in list(getattr(c, "connections", None) or [])[:4]:
            src = getattr(x, "owner", None)
            if src is not None:
                out.append((src, int(getattr(x, "index", 0) or 0), int(getattr(c, "index", k))))
    return out


def _snapshot(root):
    seen, ops, queue = set(), [], [root]
    # MESH-TD-PROBE-01 (PC 2026-11-25): the bridge's own contract CHOPs (motion -> spin) go in even when
    # out_picture is rewired to a person's own network (the walk below only follows the picture's inputs).
    queue.extend(x for x in (op("motion"), op("spin")) if x is not None)
    while queue and len(ops) < 400:
        o = queue.pop(0)
        if o is None or o.path in seen or o.family not in _FAMILIES:
            continue
        seen.add(o.path)
        inputs = [i for i in (getattr(o, "inputs", None) or []) if i is not None][:32]
        # EXT-EDIT-IN-01: which connector each wire really goes into (a person may leave input 0 empty and wire input 1 —
        # a plain list would shift it to 0). Only sent when it differs from "wire k into connector k" (older snapshots unchanged).
        slots = _optional("input connectors", _input_slots, o)
        at = None
        if slots:
            pairs = [(src, (out_i, in_i)) for src, out_i, in_i in slots[:32]]
            if [p[1] for p in pairs] != [(0, k) for k in range(len(pairs))] or [p[0] for p in pairs] != inputs:
                inputs, at = [p[0] for p in pairs], [list(p[1]) for p in pairs]
        refs, pars = [], []
        for par in o.pars():
            mode = _par_mode(par)
            if mode == "constant" and getattr(par, "isDefault", False):
                continue
            entry = {"name": par.name, "label": (par.label or par.name)[:128], "value": _par_value(par), "mode": mode}
            if mode == "expression":
                entry["expr"] = (par.expr or "")[:512]
                for name in _REF.findall(entry["expr"]):
                    ref = o.parent().op(name)
                    if ref is not None and ref not in refs and len(refs) < 32:
                        refs.append(ref)
            pars.append(entry)
            if len(pars) >= 80:
                break
        # a Select OP reads another operator by path: follow it like an op() reference (plugged fragments, A4)
        reads = _SELECT.get(o.family)
        if reads and o.OPType == reads[0]:
            source = getattr(o.par, reads[1], None)
            target = o.parent().op(str(_par_value(source))) if source is not None else None
            if target is not None and target not in refs and len(refs) < 32:
                refs.append(target)
        entry = {"path": o.path, "name": o.name[:128], "type": o.OPType, "family": o.family,
                 "x": float(o.nodeX), "y": float(o.nodeY),
                 "inputs": [i.path for i in inputs], "refs": [r.path for r in refs], "pars": pars}
        if at is not None:
            entry["at"] = at
        uid = getattr(o, "id", None)
        if isinstance(uid, int) and not isinstance(uid, bool):
            entry["uid"] = _UID_SCOPE + str(uid)
        if o.family == "CHOP":
            names = _optional("channel names", lambda: [c.name[:64] for c in o.chans()[:32]])
            if names is not None:
                entry["chans"] = names  # COMBINE-01: which values the app can route to Blender
        ops.append(entry)
        queue.extend(inputs)
        queue.extend(refs)
    return {"v": 1, "root": root.path, "ops": ops}

def _thumb_step(now):
    """Returns a CWT1 message for the TOP chosen last time (if any), then points thumb_src at the next one."""
    global _thumb_index, _thumb_waiting, _next_thumb
    if now < _next_thumb or not _thumb_paths:
        return None
    _next_thumb = now + 1.0 / 8
    message = None
    if _thumb_waiting is not None:
        data = bytes(op("thumb").saveByteArray(".jpg", quality=0.6))
        path = _thumb_waiting.encode("utf-8")
        body = struct.pack(">H", len(path)) + path + data
        message = b"CWT1" + struct.pack(">I", len(body)) + body
    _thumb_index = (_thumb_index + 1) % len(_thumb_paths)
    _thumb_waiting = _thumb_paths[_thumb_index]
    op("thumb_src").par.top = _thumb_waiting
    return message

def _drop():
    global _s, _connected, _pending, _last_structure, _thumb_waiting, _inbuf, _sent_pictures
    try:
        _s.close()
    except Exception:
        pass
    _s, _connected, _pending = None, False, b""
    _last_structure = None  # a new connection gets the structure again
    _thumb_waiting = None
    _inbuf = bytearray()
    _watch.clear()  # a new connection asks again
    _sent_pictures = 0
    for pending in _picks[:]:  # nobody to answer: let our Render Pick DATs rest
        try:
            _finish_pick(pending, "the connection closed")
        except Exception:
            _picks.remove(pending)
    del _acks[:]
    if _mcp_ours:  # the app went away: its MCP server goes off again (BACKGROUND-BUILD-01 "앱이 켤 때만")
        try:
            _apply_mcp("stop")
        except Exception:
            pass

def _cw_hello():
    """PORT-TOKEN-Q: 앱이 켤 때 만든 비밀 값(~/Documents/Creative-Workstation/link-token)을 연결 인사로. 파일이 없으면 인사 없음(옛 앱)."""
    import json as _json, os as _os, struct as _struct
    try:
        with open(_os.path.join(_os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'link-token'), encoding='ascii') as handle:
            token = handle.read().strip()
    except OSError:
        return b''
    if len(token) != 64:
        return b''
    body = _json.dumps({'v': 1, 'token': token}).encode('utf-8')
    return b'CWH1' + _struct.pack('>I', len(body)) + body


def _connect():
    global _s, _next_try, _connect_at
    now = time.monotonic()
    if now < _next_try:
        return
    _next_try = now + 1.0
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.setblocking(False)
    s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    s.connect_ex((HOST, PORT))  # finishes in the background; checked with select below
    _s = s
    _connect_at = now

def onFrameEnd(frame=None):
    global _connected, _pending, _last, _last_structure, _next_structure, _sent_pictures, _last_picture_at
    if _pump_token is None:
        _start_pump()
    if _s is None:
        _connect()
        return
    if not _connected:
        # Windows reports a refused connection in the *exception* set (never as writable), so look there too;
        # a connection that is still not up after 3 s is dropped and retried (found in a real TD, real-app 1.2).
        _, writable, failed = select.select([], [_s], [_s], 0)
        if failed or (not writable and time.monotonic() - _connect_at > 3.0):
            _drop()  # app not listening yet: try again in a second
            return
        if not writable:
            return
        if _s.getsockopt(socket.SOL_SOCKET, socket.SO_ERROR) != 0:
            _drop()
            return
        _connected = True
        _pending = _cw_hello() + bytes(_pending)  # 연결 인사가 맨 먼저(앱이 맞는 비밀 값일 때만 받음)
    try:
        if not _read_commands():
            _drop()
            return
        if _picks:
            _guarded_pick(None)  # PK-07: a Render Pick DAT answers a cook later
        if _pending:
            sent = _s.send(_pending)
            _pending = _pending[sent:]
            if _pending:
                return  # app is slow: skip this frame rather than pile up
        if _acks:
            message = b"".join(_acks)
            del _acks[:]
            sent = _s.send(message)
            _pending = message[sent:]
            if _pending:
                return
        if _watch:
            message = _optional("watch", _watch_message)
            if message is not None:
                sent = _s.send(message)
                _pending = message[sent:]
                if _pending:
                    return
        now = time.monotonic()
        if now >= _next_structure:
            _next_structure = now + 1.0
            snapshot = _optional("structure", _snapshot, op("out_picture"))
            if snapshot is not None:
                _note_shape(snapshot, now)
                _thumb_paths[:] = [o["path"] for o in snapshot["ops"] if o["family"] == "TOP"]
                _snapshot_paths.clear()
                _snapshot_paths.update(o["path"] for o in snapshot["ops"])
            body = json.dumps(snapshot, separators=(",", ":")).encode("utf-8") if snapshot is not None else _last_structure
            if body != _last_structure and len(body) <= 2 * 1024 * 1024:
                _last_structure = body
                message = b"CWS1" + struct.pack(">I", len(body)) + body
                sent = _s.send(message)
                _pending = message[sent:]
                return  # the picture goes out next frame
        thumb = _optional("step pictures", _thumb_step, now)
        if thumb is not None:
            sent = _s.send(thumb)
            _pending = thumb[sent:]
            return  # one message per frame; the picture goes out next frame
        # FPS-QUANT (real-app 2026-11-07: the app showed 15 pictures/s at "30/s"): TD calls this once per TD frame
        # (60 fps = every 16.7 ms), so "at least 33.3 ms since the last picture" was usually just missed at the 2nd
        # frame (33.2 ms) and the picture waited for the 3rd — 20/s, less with step pictures in between.
        # Allow a 15% early start so a 60 fps TD sends every 2nd frame (30/s).
        if now - _last < 0.85 / MAX_FPS:
            return
        data = bytes(op("out_small").saveByteArray(".jpg", quality=QUALITY))
        message = b"CWF1" + struct.pack(">I", len(data)) + data
        _last = now
        _sent_pictures += 1
        _last_picture_at = now
        sent = _s.send(message)
        _pending = message[sent:]
    except (BlockingIOError, InterruptedError):
        return
    except OSError:
        _drop()

# TD-PAUSED-SYNC (user 2026-11-06 20:25; real TD 2025.33230 2026-11-07): with the timeline paused onFrameEnd is
# not called, so the app stopped getting values/structure/pictures until TD played again. A run() whose delayRef
# is op.TDResources keeps going while paused (checked in that real TD: printed while op('/').time.play was False).
# While this DAT's own time plays, onFrameEnd does the work and the pump only waits (never two ticks per frame).
# The pump belongs to one copy of this text: reinstalling (new token) or deleting this DAT stops the old one.
PUMP_MS = 33
_pump_token = None

def _start_pump():
    global _pump_token
    if _pump_token is not None:
        return
    try:
        owner, schedule, ref = op("send_picture"), run, op.TDResources
    except (NameError, AttributeError):
        return  # not inside TD (fake TD in tests without run): frame callbacks only
    if owner is None:
        return
    _pump_token = "%r-%r" % (time.monotonic(), id(owner))
    owner.store("cw_pump", _pump_token)
    schedule("args[0](args[1])", _pump, _pump_token, delayMilliSeconds=PUMP_MS, delayRef=ref)

def _pump(token):
    owner = op("send_picture")
    if owner is None or not getattr(owner, "valid", True) or owner.fetch("cw_pump", None) != token:
        _drop()  # this copy was replaced or deleted: let go of the connection and stop
        return
    try:
        if not owner.time.play:
            onFrameEnd()
    finally:
        run("args[0](args[1])", _pump, token, delayMilliSeconds=PUMP_MS, delayRef=op.TDResources)

def onStart():
    _start_pump()
    return

def create():
    return

def onExit():
    _drop()

def onFrameStart(frame=None):
    return

def onPlayStateChange(state=None):
    return

def onDeviceChange():
    return

def onProjectPreSave():
    return

def onProjectPostSave():
    return
'''
setp(picture, 'frameend', True)
setp(picture, 'active', True)
# PK-07: "what made this point?" -- the read-only pick code (integrations/td_pick.py, next to this script) lives in our
# Text DAT pick_code; send_picture uses its module. Without the file the rest works and a pick answers why it cannot.
pick_code = base.create(textDAT, 'pick_code')
try:
    import os as _os
    with open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'td_pick.py'), encoding='utf-8') as _handle:
        pick_code.text = _handle.read()
except (NameError, OSError) as _error:
    print('Creative Workstation: td_pick.py was not found next to this script (' + type(_error).__name__ + '); picking a point of '
          'the TD picture stays off until touchdesigner_refresh_bridge.py is run from the integrations folder.')
# CW-BRIDGE-HOME(11-19): TD가 이 프로젝트(시작 파일)를 열 때마다 고정 자리 ~/Documents/Creative-Workstation/bridge 의 새 다리로
# send_picture·pick_code를 바꾼다 — 앱이 켜질 때 그 자리를 지금 판으로 채우므로, 새 판을 받아도 TD에 다시 심지 않아도 된다.
# 그 자리에 파일이 없으면 아무것도 안 한다(지금 다리 그대로). 비밀 값은 다리가 지금처럼 link-token 파일에서 읽는다.
bridge_refresh = base.create(executeDAT, 'bridge_refresh')
bridge_refresh.text = BRIDGE_REFRESH_TEXT = """import os
def onStart():
    f = os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'bridge', 'touchdesigner_refresh_bridge.py')
    if not os.path.isfile(f):
        return
    try:
        exec(compile(open(f, encoding='utf-8').read(), f, 'exec'), dict(globals(), __file__=f))
    except Exception as error:
        print('Creative Workstation: bridge refresh from ' + f + ' skipped (' + repr(error)[:160] + ')')
    return
"""
setp(bridge_refresh, 'start', True)
setp(bridge_refresh, 'active', True)
try:  # TD-PAUSED-SYNC: start the pump now, so a TD that is paused while installing still talks to the app.
    picture.module._start_pump()  # real TD 2026-11-07: .module is the same module the frame callbacks use (same pump token)
except Exception as error:  # a fake TD in tests, or no run() here: frame callbacks start it instead
    print('Creative Workstation: paused-timeline sending starts with the first frame (' + type(error).__name__ + ')')

tone = base.create(audiooscillatorCHOP, 'tone')
setp(tone, 'frequency', expr="110 + 330 * op('amount')[0]")
setp(tone, 'amp', 0.15)
speaker = base.create(audiodeviceoutCHOP, 'speaker')
speaker.inputConnectors[0].connect(tone)
setp(speaker, 'active', False)  # starts silent on purpose; turn Active on to hear TD's real sound

for index, child in enumerate([receiver, callbacks, value, motion, speed, color, from_td, sender]):
    child.nodeX = index * 220
    child.nodeY = 0
for index, child in enumerate(signal_ops):
    child.nodeX = (index + 1) * 220
    child.nodeY = 260
for index, child in enumerate([look, turn, from_blender, from_app, combine, out_picture, view_src, out_small, thumb_src, thumb, picture, pick_code, bridge_refresh, tone, speaker]):
    child.nodeX = index * 220
    child.nodeY = -260
if skipped:
    print('Creative Workstation: these parameters do not exist in this TouchDesigner and were skipped: ' + ', '.join(skipped))
# 다음부터는 설치 줄을 다시 붙여 넣지 않도록: /cw_probe를 파일(.tox)로 한 번 저장해 둔다(사용자 요구 ZERO-TOUCH-CONNECT, 2026-11-06).
# 어느 프로젝트든 이 파일을 TD 네트워크 위로 끌어다 놓으면 /cw_probe가 생기고 앱에 저절로 붙는다. 실패해도 설치는 그대로 성공이다.
try:
    import os
    _folder = os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation')
    os.makedirs(_folder, exist_ok=True)
    _tox = os.path.join(_folder, 'cw_probe.tox')
    base.save(_tox)
    print('Creative Workstation: saved ' + _tox + ' -- drag this file into any TouchDesigner project to add /cw_probe again.')
except Exception as _error:  # noqa: BLE001 - saving the .tox is a convenience, never a reason to fail the install
    print('Creative Workstation: could not save cw_probe.tox (' + repr(_error)[:120] + '); the install itself is fine.')
ui.status = 'Creative Workstation: /cw_probe ready · OSC in 7401 · from_td -> 7411 · out_picture -> app 7421'

