# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — LICENSE-BLENDER-Q 사용자 승인 2026-11-05. 앱 본체는 TCP/UDP로만 이야기하는 별도 프로그램.
'''CW Blender bridge for CONNECT-001 (provisional thin adapter, not the core engine).

Listens on UDP 127.0.0.1:7402 for whitelisted JSON requests (inspect / set) and
drives one dedicated object, CW_Probe, that this script creates. It never
evaluates code, never reads or writes files and never deletes objects.

Interactive: open a dedicated factory scene (File > New > General), then run this
script from the Text Editor; it registers a main-thread timer.
Headless:   blender --background --factory-startup --python-exit-code 1 --python integrations/blender_bridge.py -- --headless-probe
            serves for up to 120 s, then exits.
Limitations: one bridge per Blender session (port 7402 is exclusive).
Opening another .blend (or File > New) no longer stops the bridge (PK-02, 2026-11-09): Blender removes
non-persistent timers and load handlers and clears bpy.app.driver_namespace when a file is loaded
(BPY_python_reset -> BPY_app_handlers_reset(false), BLI_timer_on_file_load), so the timer is registered with
persistent=True and a @persistent load_post handler re-attaches the bridge to the new file (see Bridge.on_file_loaded).
CW_Probe is added automatically only to a new, never-saved file; in a saved file the person opened it is added
only when the app sends a value ('set') — opening your own file never adds an object by itself.

Live two-way link (2026-11-03): every tick the bridge also checks CW_Probe.
If you changed it inside Blender -- scale X (S key / N panel; value = (scale-0.5)/2,
so scale 0.5..2.5) or the 'cw_amount' custom property -- and not by a 'set' the
bridge itself just applied, it pushes {"value": v} to 127.0.0.1:7412, where the
app listens while "Blender 잇기 시작" is on. Values the app sent are never echoed
back. A scale outside 0.5..2.5 is ignored (never clamped) and left as you set it.

Real picture (VISUAL-01, 2026-11-04, interactive Blender only): while the app is running, the bridge
draws the first 3D viewport into an offscreen buffer (about 960 px wide, viewport aspect, color
managed) up to 15 times a second and sends it uncompressed over TCP to 127.0.0.1:7422
('CWR1' + length + uint16 width + uint16 height + RGBA rows, bottom-up). No files are written. If the
app is not running it retries once a second; if the app is slow, frames are skipped, never queued.
The same connection also carries a read-only scene snapshot ('CWS1' + length + JSON, once a second when
changed): objects, parents, modifier stacks in order with their editable properties, and driver
expressions with the objects they read. Nothing in the scene is written.
Picking (PK-06, 2026-11-09): the app may ask which real object is at a point of a frame it shows ({"pick": …} on
the same connection). The bridge remembers the last 30 frames' view/projection matrices and object places and answers
from the evaluated scene, read-only (see the PK-06 block below). Nothing in the scene is written by a pick.
Source analysis (PK-16, 2026-11-09, EPL-01): {"analyze": {...}} on the same connection answers the open file's real generating
structure (objects, modifier stacks, Geometry Nodes and shader node trees with links, drivers, keyframed channels sampled with
FCurve.evaluate, evaluated mesh sizes, libraries and images and whether their files exist) — read-only: no frame change, no
operator, no file is read or written (only os.path.exists / os.stat on paths the file names). See the PK-16 block below.
ASSUMPTION (no Blender in the cloud sandbox): gpu.types.Buffer exposes the buffer protocol
(memoryview); otherwise a slow fallback converts it. draw_view3d follows Blender's own gpu example.
'''
import argparse
import atexit
import json
import math
import random
import re
import select
import socket
import struct
import sys
import time
from array import array

import bpy
from mathutils import Vector

import builtins as _builtins


def print(*args, **kwargs):  # noqa: A001 - shadows print for this module on purpose
    """Real-app 2026-11-09: a Blender started by the app has no usable console on Windows — print(..., flush=True) raised
    OSError(22, 'Invalid argument'). The bridge prints from its error paths (Breaker.ok/trip), so the printing itself failed
    on every tick, the failure count grew for hours, and the bridge timer finally died. A log line must never break the bridge."""
    try:
        _builtins.print(*args, **kwargs)
    except (OSError, ValueError):
        pass

HOST, PORT = '127.0.0.1', 7402
MAX_PACKET = 8192
MAX_PACKETS_PER_TICK = 16
TICK_SECONDS = 0.05
# Q-15 (2026-11-06): while app commands/values keep arriving (a TD -> Blender link streams ~60/s), check every 10 ms
# instead of 50 ms so a value waits at most ~10 ms here instead of ~50 ms. Back to 50 ms after 1 s of quiet.
# Viewport redraw requests stay at the 50 ms pace (no extra drawing). ASSUMPTION: 10 ms costs little CPU in a
# real Blender - not measured there yet (REAL_APP_CHECKLIST).
FAST_TICK_SECONDS = 0.01
FAST_FOR_SECONDS = 1.0
HEADLESS_SECONDS = 120
HEADLESS_SLEEP = 0.02
PROBE_NAME = 'CW_Probe'
MARKER_KEY, MARKER_VALUE = 'cw_bridge', 'CONNECT-001'
VALUE_KEY = 'cw_amount'
ACTIONS = {'inspect': {'requestId', 'action'}, 'set': {'requestId', 'action', 'value'}, 'handover': {'requestId', 'action'}}
APP_LINK_PORT = 7412  # app listens here for values changed inside Blender


class BridgeError(Exception):
    '''Expected, user-safe failure; its message is sent back (bounded).'''


def is_unit(value):
    # Comparisons reject NaN and infinities; bool is excluded explicitly.
    return isinstance(value, (int, float)) and not isinstance(value, bool) and 0 <= value <= 1


def apply_value(obj, value):
    obj[VALUE_KEY] = float(value)
    s = 0.5 + 2.0 * value
    obj.scale = (s, s, s)


def create_probe():
    existing = bpy.data.objects.get(PROBE_NAME)
    if existing is not None:
        # A saved file that this bridge made earlier already holds its probe (found with the autostart, 2026-11-06:
        # reopening such a file used to stop the bridge). Reuse it; an object named CW_Probe that we did NOT make stays untouched.
        if existing.get(MARKER_KEY) == MARKER_VALUE:
            return
        raise BridgeError('an object named CW_Probe already exists; refusing to touch it')
    h = 0.5
    verts = [(x, y, z) for x in (-h, h) for y in (-h, h) for z in (-h, h)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh = bpy.data.meshes.new(PROBE_NAME + '_Mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(PROBE_NAME, mesh)
    bpy.context.scene.collection.objects.link(obj)
    # Keep the probe separate from the factory cube so every scale is visible.
    obj.location = (3.0, 0.0, 0.0)
    obj[MARKER_KEY] = MARKER_VALUE
    apply_value(obj, 0.0)


def saved_file():
    '''True when the open .blend is a file on disk (the person's own work), False for a new unsaved / factory scene.'''
    return bool(getattr(bpy.data, 'filepath', ''))


def _file_label():
    '''Name of the open .blend for status ('' for a new unsaved file) — only the file name, not its folder.'''
    path = str(getattr(bpy.data, 'filepath', '') or '')
    return path.replace('\\', '/').rsplit('/', 1)[-1][:80]


def ensure_probe(allow_create):
    '''PK-02: 'reused' (ours is there), 'made' (allow_create and none there) or 'absent' (saved file: not added by itself).
    A CW_Probe that we did not make raises BridgeError (never touched).'''
    existing = bpy.data.objects.get(PROBE_NAME)
    if existing is not None:
        create_probe()  # reuses ours, refuses a foreign one
        return 'reused'
    if not allow_create:
        return 'absent'
    create_probe()
    return 'made'


def get_probe(create=False):
    obj = bpy.data.objects.get(PROBE_NAME)
    if obj is None and create:
        create_probe()
        print('CW bridge: added CW_Probe to this file because the app sent a value to it', flush=True)
        obj = bpy.data.objects.get(PROBE_NAME)
    if obj is None and saved_file():
        raise BridgeError('CW_Probe is not in this saved file (the bridge adds it only when the app sends a value)')
    if obj is None or obj.get(MARKER_KEY) != MARKER_VALUE:
        raise BridgeError('CW_Probe is missing or was not created by this bridge')
    return obj


def handle_packet(data, applied=None):
    '''Validate one request against the whitelist and return the reply dict.
    If a 'set' is applied, its value is stored in applied['value'] (so the
    bridge knows the change came from the app and does not push it back).'''
    request_id = None
    try:
        if len(data) > MAX_PACKET:
            raise BridgeError('packet exceeds 8192 bytes')
        try:
            msg = json.loads(data.decode('utf-8'))
        except ValueError:  # covers UnicodeDecodeError and JSONDecodeError
            raise BridgeError('packet is not UTF-8 JSON') from None
        if not isinstance(msg, dict):
            raise BridgeError('request must be a JSON object')
        rid = msg.get('requestId')
        if not isinstance(rid, str) or not 1 <= len(rid) <= 128:
            raise BridgeError('requestId must be a string of 1-128 characters')
        request_id = rid
        action = msg.get('action')
        if not isinstance(action, str) or action not in ACTIONS:
            raise BridgeError('action must be inspect or set')
        if set(msg) != ACTIONS[action]:
            raise BridgeError('unexpected or missing fields for this action')
        if action == 'handover':
            # A newer Blender that the person just opened wants the connection (real-app 2026-11-07: an older,
            # forgotten Blender kept port 7402, so the new one silently never connected). This one steps aside.
            if applied is not None:
                applied['handover'] = True
            return {'requestId': request_id, 'ok': True, 'handover': True}
        if action == 'set':
            if not is_unit(msg['value']):
                raise BridgeError('value must be a finite number in [0, 1]')
            obj = get_probe(create=True)  # PK-02: the app asked for this object; a saved file gets it only now
            apply_value(obj, msg['value'])
            if applied is not None:
                applied['value'] = float(obj[VALUE_KEY])
        else:
            obj = get_probe()
        actual = obj.get(VALUE_KEY)
        if not is_unit(actual):
            raise BridgeError('stored cw_amount is invalid')
        return {'requestId': request_id, 'ok': True, 'object': PROBE_NAME, 'value': float(actual)}
    except BridgeError as err:
        return {'requestId': request_id, 'ok': False, 'error': str(err)[:200]}
    except Exception:  # never leak tracebacks to the network
        return {'requestId': request_id, 'ok': False, 'error': 'internal bridge error'}


PICTURE_PORT = 7422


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
PICTURE_WIDTH = 960  # 2026-11-07: 480 → 960 (user: "화질이 너무 구려"); numpy makes the conversion cheap
PICTURE_FPS = 15


def rgba_bytes(buf, pixels):
    '''GPU buffer -> RGBA8 bytes. Fast path: buffer protocol; fallback: element list (slow but correct).'''
    try:
        raw = bytes(memoryview(buf).cast('B'))
    except TypeError:
        raw = None
    if raw is not None and len(raw) == pixels * 4:
        return raw  # already 8-bit
    if raw is not None and len(raw) == pixels * 16:
        # Float pixels (0..1). Blender ships numpy: about 100x faster than the per-value loop below, which alone took
        # ~0.3 s per 480x312 picture (real-app 2026-11-07: "초당 3장", user: "프레임도 너무 낮아").
        try:
            import numpy
            values = numpy.frombuffer(raw, dtype=numpy.float32)
            return (numpy.clip(values, 0.0, 1.0) * 255.0 + 0.5).astype(numpy.uint8).tobytes()
        except ImportError:
            values = array('f', raw)
    else:
        values = array('f', (float(v) for v in buf.to_list()))
    if len(values) != pixels * 4:
        raise BridgeError('unexpected viewport buffer size')
    return bytes(min(255, max(0, int(v * 255.0 + 0.5))) for v in values)


def is_black(rgba):
    '''True when every pixel's colour is 0 (alpha ignored).'''
    return not any(rgba[0::4]) and not any(rgba[1::4]) and not any(rgba[2::4])


SAFE_SEGMENT = re.compile(r'[^\w.-]')
RNA_SIMPLE = {'INT', 'FLOAT', 'BOOLEAN', 'ENUM', 'STRING'}


def _short32(v):
    '''F32-NOISE (real-app 2026-11-07: Camera Location X showed as 7.358891487): Blender keeps most RNA numbers as
    32-bit floats, and Python widens them to 64 bits. When v IS exactly a 32-bit float, give the shortest decimal that
    is the same 32-bit float (7.3588915) — the value Blender holds is unchanged. Any other number is returned as is
    (custom properties are 64-bit and stay exact).'''
    try:
        f = struct.unpack('<f', struct.pack('<f', v))[0]
    except (OverflowError, struct.error):
        return v
    if f != v:
        return v
    for p in range(1, 10):
        s = float('%.*g' % (p, v))
        if struct.unpack('<f', struct.pack('<f', s))[0] == f:
            return s
    return v


def _par_value(v):
    if isinstance(v, bool):
        return v
    if isinstance(v, int):
        return v
    if isinstance(v, float):
        return _short32(v) if math.isfinite(v) else str(v)
    if hasattr(v, '__len__') and not isinstance(v, str) and len(v) <= 4:
        try:
            return ', '.join('%.6g' % float(x) for x in v)[:256]  # 6 significant digits: enough to start again from a moment
        except (TypeError, ValueError):
            pass
    return str(getattr(v, 'name', v))[:256]


# I119-B: ids that let the app find the same thing after a rename. An object only has ID.session_uid (this Blender process;
# it keeps counting up across File > Open, a new process starts again) -> sent as a SESSION id 's:<this bridge load>:<uid>'.
# A modifier has persistent_uid, saved in the .blend (unique within its object; a duplicated object copies it) -> 'p:bmod:<uid>'.
_UID_SCOPE = 's:bl%x%08x:' % (int(time.time() * 1000), random.getrandbits(32))


def _session_id(obj, suffix=''):
    uid = getattr(obj, 'session_uid', None)
    return {'uid': '%s%d%s' % (_UID_SCOPE, uid, suffix)} if isinstance(uid, int) and not isinstance(uid, bool) else {}


def _modifier_id(mod):
    uid = getattr(mod, 'persistent_uid', None)
    return {'uid': 'p:bmod:%d' % uid} if isinstance(uid, int) and not isinstance(uid, bool) else {}


def blender_snapshot(scene, index=None):
    '''Read-only snapshot of the scene's real generating structure (VISUAL-01-Q prep): objects, parents,
    modifier stacks in order (their editable RNA properties) and driver expressions with the objects they
    read. Same JSON shape as the TD snapshot so the app shows both the same way. Nothing is written.
    index (optional dict) receives path -> ('obj', object name) / ('mod', object name, modifier name), so an
    edit from the app can find the real thing again. A property driven by a driver is shown as an expression.'''
    used, ops = set(), []

    def path_for(*names):
        base = '/' + '/'.join(SAFE_SEGMENT.sub('_', n)[:60] or '_' for n in names)
        path, i = base, 1
        while path in used:
            i += 1
            path = '%s_%d' % (base, i)
        used.add(path)
        return path

    obj_paths = {}
    objects = list(scene.objects)[:150]
    for obj in objects:
        obj_paths[obj.name] = path_for(obj.name)
    finals = []
    for row, obj in enumerate(objects):
        path = obj_paths[obj.name]
        if index is not None:
            index[path] = ('obj', obj.name)
        animation = getattr(obj, 'animation_data', None)
        driven = {fc.data_path: fc.driver.expression[:512] for fc in (list(animation.drivers)[:64] if animation is not None else [])}

        def entry(name, label, value, data_path, declared=None):
            if data_path in driven:
                return {'name': name, 'label': label, 'value': _par_value(value), 'mode': 'expression', 'expr': driven[data_path]}
            out = {'name': name, 'label': label, 'value': _par_value(value), 'mode': 'constant'}
            if declared is not None and isinstance(out['value'], (int, float)) and not isinstance(out['value'], bool):
                out['range'] = declared  # MAP-02: Blender가 선언한 조절 범위 → 앱 잇기의 기본 받는 범위
            return out
        # BLENDER-EDIT-TRANSFORM (user 2026-11-06: "큐브랑 라이트랑 카메라랑 내가 조정할 수 있는 게 전혀 없어"): one plain number
        # per axis, so the app can edit them like any value. A driver on the vector makes all three axes expressions.
        pars = []
        for prop, label in TRANSFORM:
            vector = getattr(obj, prop)
            for axis, letter in enumerate(AXES):
                pars.append(entry('%s_%s' % (prop, letter), '%s %s' % (label, letter.upper()), float(vector[axis]), prop))
        for key in list(obj.keys())[:16]:
            if not key.startswith('_') and re.fullmatch(r'\w{1,64}', key) and isinstance(obj[key], (int, float, str, bool)):
                # BLENDER-PROBE-VISIBLE (user 2026-11-06: "CW 어마운트를 바꿨는데 뭐가 바뀐지 모르겠거든"): say what it moves.
                label = ('cw_amount → CW_Probe size 0.5 + 2 × value' if key == VALUE_KEY and obj.get(MARKER_KEY) == MARKER_VALUE else key)
                pars.append(entry(key, label, obj[key], '["%s"]' % key, _idprop_range(obj, key)))
        refs = []
        for fcurve in (list(animation.drivers)[:16] if animation is not None else []):
            name = SAFE_SEGMENT.sub('_', fcurve.data_path)[:60] or 'driver'
            pars.append({'name': re.sub(r'\W', '_', name)[:64] or 'driver', 'label': ('driver ' + fcurve.data_path)[:128],
                         'value': '', 'mode': 'expression', 'expr': fcurve.driver.expression[:512]})
            for var in fcurve.driver.variables:
                for target in var.targets:
                    ref = obj_paths.get(getattr(target.id, 'name', None)) if target.id is not None else None
                    if ref and ref not in refs and ref != path and len(refs) < 32:
                        refs.append(ref)
        inputs = [obj_paths[obj.parent.name]] if obj.parent is not None and obj.parent.name in obj_paths else []
        # TEAR-SEPARATE-01: the keyframed motion is its own step next to the object (read-only), so it can be torn without the object
        motion = _motion_pars(animation, getattr(getattr(scene, 'render', None), 'fps', 24) or 24)
        if motion:
            motion_path = path_for(obj.name, MOTION_SEGMENT)
            ops.append({'path': motion_path, 'name': ('%s motion' % obj.name)[:128], 'type': 'ACTION', 'family': 'ANIM',
                        'x': -220.0, 'y': -260.0 * row, 'inputs': [], 'refs': [], 'pars': motion, **_session_id(obj, '-motion')})
            if len(refs) < 32:
                refs.append(motion_path)
        # TEAR-SEPARATE-01: the light itself (strength, colour) is its own step too, so it can be torn without where it stands
        light = _light_pars(obj)
        if light:
            light_path = path_for(obj.name, LIGHT_SEGMENT)
            ops.append({'path': light_path, 'name': ('%s light' % obj.name)[:128], 'type': re.sub(r'\W', '_', str(obj.data.type))[:64] or 'LIGHT', 'family': 'LIGHT',
                        'x': -220.0, 'y': -260.0 * row - 110.0, 'inputs': [], 'refs': [], 'pars': light, **_session_id(obj, '-light')})
            if len(refs) < 32:
                refs.append(light_path)
        ops.append({'path': path, 'name': obj.name[:128], 'type': re.sub(r'\W', '_', obj.type) or 'OBJECT', 'family': 'OBJ',
                    'x': 0.0, 'y': -260.0 * row, 'inputs': inputs, 'refs': refs, 'pars': pars[:80], **_session_id(obj)})
        previous = path
        for col, mod in enumerate(list(obj.modifiers)[:16]):
            mpath = path_for(obj.name, mod.name)
            if index is not None:
                index[mpath] = ('mod', obj.name, mod.name)
            mpars = []
            for prop in mod.bl_rna.properties:
                if prop.identifier in ('rna_type', 'name', 'type') or prop.type not in RNA_SIMPLE or getattr(prop, 'is_readonly', False):
                    continue
                mpars.append(entry(prop.identifier[:64], (prop.name or prop.identifier)[:128], getattr(mod, prop.identifier),
                                   'modifiers["%s"].%s' % (mod.name, prop.identifier), _rna_range(prop)))
                if len(mpars) >= 40:
                    break
            ops.append({'path': mpath, 'name': mod.name[:128], 'type': re.sub(r'\W', '_', mod.type) or 'MODIFIER', 'family': 'MOD',
                        'x': 220.0 * (col + 1), 'y': -260.0 * row, 'inputs': [previous], 'refs': [], 'pars': mpars, **_modifier_id(mod)})
            previous = mpath
        finals.append(previous)
    root = path_for(scene.name)
    longest = max((min(len(o.modifiers), 16) for o in objects), default=0)
    ops.append({'path': root, 'name': scene.name[:128], 'type': 'SCENE', 'family': 'COMP',
                'x': 220.0 * (longest + 1), 'y': -130.0 * max(0, len(objects) - 1),  # just right of the longest stack, centred
                'inputs': finals[:32], 'refs': [], 'pars': []})
    return {'v': 1, 'root': root, 'ops': ops}


RANGE_LIMIT = 1e6


def _clean_range(lo, hi):
    """A declared range the app can use as a default: two finite numbers, lo < hi, not the 'no limit' huge values."""
    try:
        lo, hi = float(lo), float(hi)
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(lo) and math.isfinite(hi)) or lo >= hi or abs(lo) > RANGE_LIMIT or abs(hi) > RANGE_LIMIT:
        return None
    return [lo, hi]


def _rna_range(prop):
    if getattr(prop, 'type', '') not in ('FLOAT', 'INT') or getattr(prop, 'array_length', 0):
        return None
    return _clean_range(getattr(prop, 'soft_min', None), getattr(prop, 'soft_max', None))


def _idprop_range(owner, key):
    try:
        data = owner.id_properties_ui(key).as_dict()
    except Exception:  # noqa: BLE001 - not a number, or an old Blender without UI data
        return None
    return _clean_range(data.get('soft_min', data.get('min')), data.get('soft_max', data.get('max')))


TRANSFORM = (('location', 'Location'), ('rotation_euler', 'Rotation (rad)'), ('scale', 'Scale'))
AXES = ('x', 'y', 'z')
TRANSFORM_PAR = re.compile(r'(location|rotation_euler|scale)_([xyz])')


class ChangedMeanwhile(Exception):
    """Q-01 precondition: the value is not the one the app last saw (someone changed it in Blender meanwhile)."""


def _same(now, want):
    if isinstance(want, bool):
        return bool(now) == want
    if isinstance(want, (int, float)) and isinstance(now, (int, float)) and math.isfinite(want):
        return abs(float(now) - float(want)) <= 1e-6 * max(1.0, abs(float(want)))
    return False


def apply_blender_set(change, index):
    """App -> Blender value edit (TD-WRITE approval applied to Blender, 2026-11-04): only a path from the latest
    snapshot, only an object's own number/true-false custom property or a modifier's number/true-false property,
    never one driven by a driver, never out of the property's hard range (no silent clamping). The app keeps the
    previous value and undoes by sending it back. Returns True when something changed."""
    path, name, value = change.get('path'), change.get('par'), change.get('value')
    if path not in index or not isinstance(name, str) or not re.fullmatch(r'\w{1,64}', name):
        return False
    expect = change.get('expect', None)
    has_expect = 'expect' in change
    if not (isinstance(value, bool) or (isinstance(value, (int, float)) and math.isfinite(value))):
        return False
    where = index[path]
    obj = bpy.data.objects.get(where[1])
    if obj is None:
        return False
    animation = getattr(obj, 'animation_data', None)
    driven = {fc.data_path for fc in (animation.drivers if animation is not None else [])}
    axis = TRANSFORM_PAR.fullmatch(name)
    if where[0] == 'obj' and axis is not None:
        prop, i = axis.group(1), AXES.index(axis.group(2))
        if prop in driven or isinstance(value, bool):
            return False
        vector = list(getattr(obj, prop))
        if has_expect and not _same(vector[i], expect):
            raise ChangedMeanwhile(vector[i])
        vector[i] = float(value)
        setattr(obj, prop, vector)
        return abs(float(getattr(obj, prop)[i]) - float(value)) <= 1e-6 * max(1.0, abs(float(value)))
    if where[0] == 'obj':
        if name.startswith('_') or name not in obj.keys() or '["%s"]' % name in driven:
            return False
        current = obj[name]
        if isinstance(current, bool) != isinstance(value, bool) or not isinstance(current, (int, float, bool)):
            return False
        if has_expect and not _same(current, expect):
            raise ChangedMeanwhile(current)
        if isinstance(current, int) and not isinstance(current, bool):
            if float(value) != int(value):
                return False
            value = int(value)
        obj[name] = value
        return obj[name] == value
    mod = obj.modifiers.get(where[2])
    prop = mod.bl_rna.properties.get(name) if mod is not None else None
    if prop is None or prop.type not in ('INT', 'FLOAT', 'BOOLEAN') or getattr(prop, 'is_readonly', False) or getattr(prop, 'is_array', False):
        return False
    if 'modifiers["%s"].%s' % (mod.name, name) in driven or (prop.type == 'BOOLEAN') != isinstance(value, bool):
        return False
    if has_expect and not _same(getattr(mod, name), expect):
        raise ChangedMeanwhile(getattr(mod, name))
    if prop.type == 'INT':
        if float(value) != int(value):
            return False
        value = int(value)
    if prop.type != 'BOOLEAN' and not (getattr(prop, 'hard_min', -math.inf) <= value <= getattr(prop, 'hard_max', math.inf)):
        return False
    setattr(mod, name, value)
    now = getattr(mod, name)
    return bool(now) == value if isinstance(value, bool) else abs(float(now) - float(value)) <= 1e-6 * max(1.0, abs(float(value)))


# BACKGROUND-BUILD-01 (사용자 2026-11-08 19:16 "컴퓨터 유즈가 아니라 이 프로그램을 사용하고 MCP 사용해서 뒤에서 만든 다음"):
# Blender Lab MCP 추가 기능(평소 설정, 자동 시작 끔)의 다리 서버를 앱이 연결해 달라고 할 때만 켜고, 앱이 떠나면 끈다.
MCP_MODULES = ('bl_ext.user_default.mcp', 'bl_ext.blender_org.mcp')


def mcp_server(action):
    """Returns (done, detail). Starts/stops the Blender Lab MCP bridge server (localhost) through its own operators."""
    addons = bpy.context.preferences.addons
    if not any(m in addons for m in MCP_MODULES):
        return (False, 'Blender MCP add-on is not enabled in this Blender')
    op = bpy.ops.blmcp.server_start if action == 'start' else bpy.ops.blmcp.server_stop
    manager = getattr(bpy.context, 'window_manager', None)
    window = manager.windows[0] if manager is not None and len(manager.windows) else None
    try:
        if window is not None:
            with bpy.context.temp_override(window=window):
                result = op()
        else:
            result = op()
    except RuntimeError as error:  # e.g. "already running" / online access off — reported, never fatal
        return (False, str(error)[:180])
    print('CW bridge: MCP server %s -> %s' % (action, sorted(result)), flush=True)
    return ('FINISHED' in result, '' if 'FINISHED' in result else 'MCP %s: %s' % (action, sorted(result)))


PLUG_COLLECTION = 'CW_Plugged'
PLUG_KEY = 'cw_plug_id'


def _modifier_types():
    try:
        return {item.identifier for item in bpy.types.Modifier.bl_rna.properties['type'].enum_items}
    except Exception:  # noqa: BLE001 - unknown build: allow none rather than guess
        return set()


def apply_blender_plug(item):
    """Plug a torn-out fragment into Blender (VISUAL-01-Q A4 for Blender, TD-WRITE approval applied with the same
    safeguards): a NEW object in our own collection 'CW_Plugged' that shares the target object's data (the mesh is
    not changed), with the fragment's modifier stack rebuilt in order on that new object only. The original objects
    are never changed. Returns a short report string, or raises ValueError with the reason."""
    pid, target_name, ops = item.get('id'), item.get('target'), item.get('ops')
    if not isinstance(pid, str) or not re.fullmatch(r'[\w-]{1,64}', pid) or not isinstance(ops, list):
        raise ValueError('bad plug')
    target = bpy.data.objects.get(target_name) if isinstance(target_name, str) else None
    if target is None:
        raise ValueError('target object is not in this file: %r' % target_name)
    mods = sorted((o for o in ops if isinstance(o, dict) and o.get('family') == 'MOD'), key=lambda o: o.get('x', 0))
    # TEAR-SEPARATE-01 (user 2026-11-12 option 2): a motion step can be plugged on its own — the motion without its object.
    motions = [o for o in ops if isinstance(o, dict) and o.get('family') == 'ANIM']
    channels = [(m, p) for m in motions for p in (m.get('pars') or []) if isinstance(p, dict) and isinstance(p.get('keys'), list)]
    lights = [o for o in ops if isinstance(o, dict) and o.get('family') == 'LIGHT' and o.get('type') in LIGHT_TYPES]
    if lights and mods:
        raise ValueError('a light step and modifier steps cannot be rebuilt on one new object')
    if mods and getattr(target, 'data', None) is None:
        raise ValueError('target object has no shape data to carry modifiers (e.g. an Empty): %r' % target.name)
    if any(o.get(PLUG_KEY) == pid for o in bpy.data.objects):
        return 'already plugged'
    if not mods and not channels and not lights:
        raise ValueError('a Blender fragment needs at least one modifier step, one keyframed motion or one light')
    known = _modifier_types()
    for o in mods:
        if o.get('type') not in known:
            raise ValueError('unknown modifier type: %r' % o.get('type'))
    collection = bpy.data.collections.get(PLUG_COLLECTION)
    if collection is None:
        collection = bpy.data.collections.new(PLUG_COLLECTION)
        bpy.context.scene.collection.children.link(collection)
    label = mods[-1].get('name', 'plug') if mods else lights[0].get('name', 'light') if lights else motions[0].get('name', 'motion')
    made_light, light_skipped = (None, 0)
    if lights:
        # "빛 따로": a NEW light of our own (same kind, power, colour) standing where the chosen object stands — nothing is shared
        made_light, light_skipped = _plug_light(lights[0], pid)
    obj = bpy.data.objects.new((target.name + ' + ' + str(label))[:60], made_light if lights else target.data)
    collection.objects.link(obj)
    obj.matrix_world = target.matrix_world.copy()
    obj[PLUG_KEY] = pid
    skipped = 0
    try:
        for o in mods:
            mod = obj.modifiers.new(str(o.get('name') or o['type'])[:60], o['type'])
            for p in o.get('pars') or []:
                if not isinstance(p, dict) or p.get('mode') != 'constant':
                    skipped += 1  # driver values are not rebuilt (they read other objects)
                    continue
                prop = mod.bl_rna.properties.get(str(p.get('name')))
                value = p.get('value')
                try:
                    if prop is None or getattr(prop, 'is_readonly', False) or getattr(prop, 'is_array', False):
                        skipped += 1
                    elif prop.type == 'BOOLEAN' and isinstance(value, bool):
                        setattr(mod, prop.identifier, value)
                    elif prop.type in ('INT', 'FLOAT') and isinstance(value, (int, float)) and not isinstance(value, bool) \
                            and math.isfinite(value) and getattr(prop, 'hard_min', -math.inf) <= value <= getattr(prop, 'hard_max', math.inf) \
                            and (prop.type == 'FLOAT' or float(value) == int(value)):
                        setattr(mod, prop.identifier, int(value) if prop.type == 'INT' else float(value))
                    elif prop.type == 'ENUM' and isinstance(value, str) and value in {e.identifier for e in prop.enum_items}:
                        setattr(mod, prop.identifier, value)
                    else:
                        skipped += 1
                except (TypeError, ValueError, AttributeError):
                    skipped += 1
        keyed = _plug_motion(obj, channels)
        if not mods and not lights and not keyed[0]:
            raise ValueError('none of the motion channels can be rebuilt (only location, rotation and scale curves are)')
    except Exception:
        bpy.data.objects.remove(obj, do_unlink=True)
        if made_light is not None:
            bpy.data.lights.remove(made_light)
        raise
    if lights:
        return 'plugged %s as a new light in %s (%d light value(s) not rebuilt; %d motion channel(s) keyed, %d not rebuilt)' % (
            obj.name, PLUG_COLLECTION, light_skipped, keyed[0], keyed[1])
    if channels:
        return 'plugged %s on a new object in %s (%d motion channel(s) keyed, %d not rebuilt; %d value(s) not rebuilt)' % (
            obj.name, PLUG_COLLECTION, keyed[0], keyed[1], skipped)
    return 'plugged %s on a new object in %s (%d value(s) not rebuilt)' % (obj.name, PLUG_COLLECTION, skipped)


def _plug_light(op, pid):
    '''A new light datablock of ours (tagged with the plug id so unplug removes it). Returns (light, values not rebuilt).'''
    light = bpy.data.lights.new(('CW ' + str(op.get('name') or 'light'))[:60], op['type'])
    light[PLUG_KEY] = pid
    skipped = 0
    color = {}
    numbers = dict(LIGHT_NUMBERS)
    for p in op.get('pars') or []:
        name, value = (p.get('name'), p.get('value')) if isinstance(p, dict) else (None, None)
        ok = isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and p.get('mode') == 'constant'
        if ok and name in ('color_r', 'color_g', 'color_b') and 0.0 <= value <= 1e6:
            color[name[-1]] = float(value)
        elif ok and name in numbers and hasattr(light, name) and value >= 0.0:
            try:
                setattr(light, name, float(value))
            except (TypeError, ValueError, AttributeError):
                skipped += 1
        else:
            skipped += 1
    if len(color) == 3:
        light.color = (color['r'], color['g'], color['b'])
    else:
        skipped += len(color)
    return light, skipped


def _plug_motion(obj, channels):
    '''Key the sampled motion onto OUR new object only: one keyframe per exported sample on location/rotation_euler/scale.
    Other channels (custom properties, modifier values, shape keys) are not rebuilt and are counted. Returns (keyed, skipped).'''
    keyed = skipped = 0
    seen = set()
    for _, par in channels[:MOTION_CHANNELS]:
        match = TRANSFORM_PAR.fullmatch(str(par.get('name')))
        keys = par.get('keys')
        good = match is not None and par.get('name') not in seen and 2 <= len(keys) <= 32 and all(
            isinstance(k, (list, tuple)) and len(k) == 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in k)
            for k in keys)
        if not good:
            skipped += 1
            continue
        seen.add(par.get('name'))
        path, axis = match.group(1), AXES.index(match.group(2))
        for frame, value in keys:
            getattr(obj, path)[axis] = float(value)
            obj.keyframe_insert(data_path=path, index=axis, frame=float(frame))
        keyed += 1
    return keyed, skipped


def apply_blender_unplug(pid):
    """Undo a plug: remove only our new object (the shared mesh and the target stay)."""
    if not isinstance(pid, str) or not re.fullmatch(r'[\w-]{1,64}', pid):
        return False
    for obj in list(bpy.data.objects):
        if obj.get(PLUG_KEY) == pid:
            data = getattr(obj, 'data', None)
            bpy.data.objects.remove(obj, do_unlink=True)
            lights = getattr(bpy.data, 'lights', None)
            # only a light WE made for this plug (tagged) — never data shared with the user's objects
            if lights is not None and hasattr(data, 'get') and getattr(data, 'type', None) in LIGHT_TYPES:
                try:
                    if data.get(PLUG_KEY) == pid:
                        lights.remove(data)
                except Exception:  # noqa: BLE001 - the object is gone; an orphan light is harmless and purged by Blender
                    pass
            return True
    return False


VERSION_COLLECTION = 'CW_Versions'
VERSION_KEY = 'cw_version_id'


def _vector(text):
    try:
        parts = [float(x) for x in str(text).split(',')]
    except ValueError:
        return None
    return parts if len(parts) == 3 and all(math.isfinite(x) for x in parts) else None


def _set_constant(owner, prop, value):
    """Set one recorded constant value on a copy, only when the type matches; returns False when skipped."""
    if prop is None or getattr(prop, 'is_readonly', False) or getattr(prop, 'is_array', False):
        return False
    if prop.type == 'BOOLEAN' and isinstance(value, bool):
        setattr(owner, prop.identifier, value)
    elif prop.type in ('INT', 'FLOAT') and isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) \
            and getattr(prop, 'hard_min', -math.inf) <= value <= getattr(prop, 'hard_max', math.inf) and (prop.type == 'FLOAT' or float(value) == int(value)):
        setattr(owner, prop.identifier, int(value) if prop.type == 'INT' else float(value))
    elif prop.type == 'ENUM' and isinstance(value, str) and value in {e.identifier for e in prop.enum_items}:
        setattr(owner, prop.identifier, value)
    else:
        return False
    return True


def apply_blender_branch(item):
    """Start again from a recorded moment (A5 for Blender): COPY the objects of that moment (object.copy(): same
    shape data, its own modifiers) into our own CW_Versions/v_<id> collection, apply that moment's values to the
    copies only, and move the copies beside the originals so both show side by side in the same view. The
    originals are never changed. Returns a short report."""
    vid, ops = item.get('id'), item.get('ops')
    if not isinstance(vid, str) or not re.fullmatch(r'[\w-]{1,64}', vid) or not isinstance(ops, list):
        raise ValueError('bad branch')
    if any(o.get(VERSION_KEY) == vid for o in bpy.data.objects):
        return 'already made'
    objects = {o['path']: o for o in ops if isinstance(o, dict) and o.get('family') == 'OBJ' and isinstance(o.get('path'), str)}
    originals = {path: bpy.data.objects.get(o.get('name')) for path, o in objects.items()}
    originals = {path: obj for path, obj in originals.items() if obj is not None and obj.get(VERSION_KEY) is None and obj.get(PLUG_KEY) is None}
    if not originals:
        raise ValueError('none of that moment\'s objects exist now')
    host = bpy.data.collections.get(VERSION_COLLECTION)
    if host is None:
        host = bpy.data.collections.new(VERSION_COLLECTION)
        bpy.context.scene.collection.children.link(host)
    collection = bpy.data.collections.new('v_' + re.sub(r'\W', '_', vid))
    host.children.link(collection)
    copies, skipped = {}, 0
    try:
        for path, original in originals.items():
            copy = original.copy()
            copy[VERSION_KEY] = vid
            collection.objects.link(copy)
            copies[original.name] = copy
        for original in originals.values():
            if original.parent is not None and original.parent.name in copies:
                copies[original.name].parent = copies[original.parent.name]
        for path, o in objects.items():
            original = originals.get(path)
            if original is None:
                continue
            copy = copies[original.name]
            for p in o.get('pars') or []:
                if not isinstance(p, dict) or p.get('mode') != 'constant':
                    continue  # driven values stay driven (the copy keeps its drivers)
                name, value = p.get('name'), p.get('value')
                try:
                    axis = TRANSFORM_PAR.fullmatch(name) if isinstance(name, str) else None
                    if axis is not None:
                        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                            skipped += 1
                        else:
                            vector = list(getattr(copy, axis.group(1)))
                            vector[AXES.index(axis.group(2))] = float(value)
                            setattr(copy, axis.group(1), vector)
                    elif name in ('location', 'rotation_euler', 'scale'):  # moments recorded before 2026-11-07
                        vector = _vector(value)
                        if vector is None:
                            skipped += 1
                        else:
                            setattr(copy, name, vector)
                    elif isinstance(name, str) and name in copy.keys() and not name.startswith('_'):
                        current = copy[name]
                        if isinstance(current, bool) == isinstance(value, bool) and isinstance(value, (int, float, bool)):
                            copy[name] = value
                        else:
                            skipped += 1
                except (TypeError, ValueError, AttributeError):
                    skipped += 1
        for o in ops:
            if not isinstance(o, dict) or o.get('family') != 'MOD':
                continue
            owner_path = o.get('path', '').rsplit('/', 1)[0]
            original = originals.get(owner_path)
            mod = copies[original.name].modifiers.get(o.get('name')) if original is not None else None
            if mod is None:
                continue
            for p in o.get('pars') or []:
                if isinstance(p, dict) and p.get('mode') == 'constant':
                    try:
                        if not _set_constant(mod, mod.bl_rna.properties.get(str(p.get('name'))), p.get('value')):
                            skipped += 1
                    except (TypeError, ValueError, AttributeError):
                        skipped += 1
        # side by side: move the top copies right by the originals' width (+25%)
        xs = []
        for original in originals.values():
            for corner in original.bound_box:
                xs.append((original.matrix_world @ Vector(corner)).x)
        shift = (max(xs) - min(xs)) * 1.25 if xs else 2.0
        # (location, not matrix_world: the world matrix is only refreshed later, so it would undo the moment's location)
        for original in originals.values():
            if original.parent is None or original.parent.name not in copies:
                copy = copies[original.name]
                copy.location = (copy.location[0] + max(shift, 1.0), copy.location[1], copy.location[2])
    except Exception:
        for copy in copies.values():
            bpy.data.objects.remove(copy, do_unlink=True)
        bpy.data.collections.remove(collection)
        raise
    return 'version %s: %d object(s) beside the originals (%d value(s) not applied)' % (collection.name, len(copies), skipped)


def apply_blender_unbranch(vid):
    if not isinstance(vid, str) or not re.fullmatch(r'[\w-]{1,64}', vid):
        return False
    removed = False
    for obj in list(bpy.data.objects):
        if obj.get(VERSION_KEY) == vid:
            bpy.data.objects.remove(obj, do_unlink=True)
            removed = True
    collection = bpy.data.collections.get('v_' + re.sub(r'\W', '_', vid))
    if collection is not None:
        bpy.data.collections.remove(collection)
        removed = True
    return removed


# ---- PK-06: pick a real Blender object in the picture the app shows (read-only — nothing in Blender is changed) ----
# The app asks {"pick": {"frameId", "u", "v"}} on the picture connection: frameId = the frame of THIS connection that the
# person clicked (the app's desktop counts every CWR1 frame of the connection, as the bridge does), u/v = 0..1 inside that
# frame (u from the left, v from the top). The bridge remembers the last PICK_FRAMES frames it sent: the 3D view's real
# view and projection matrices it drew with, the scene's frame number and every object's world matrix (≤ PICK_OBJECTS).
# A pick casts the ray of THAT frame, per object in its local space (Object.ray_cast on evaluated geometry, WEB-02/03),
# using the matrix the object had in that frame — an object that only moved since is still found where it was seen.
# What changed since that frame is said, never hidden: a shape that may differ now (modifiers, drivers, shape keys, Geometry
# Nodes, edits) is a hypothesis, not an observation. Instances (Geometry Nodes, particles) are answered with their lineage
# (which object made them, from which object if any, persistent id); unsupported things (curves, …) are named, not guessed.
# Answer: ack data {v, frameId, readOnly: true, unknown? | hit, candidates, notes, frame, changed}. Codes, not sentences:
# the app writes the words (app/src/loop/blender-pick.ts).
PICK_FRAMES = 30          # ≈ 2 s at 15 pictures a second
PICK_OBJECTS = 150        # same cap as the structure snapshot
PICK_INSTANCES = 4096     # bounded pick time on heavy Geometry Nodes scatters (said when reached)
PICK_BEHIND = 3
PICK_SURFACES = {'MESH'}
PICK_SHAPES = {'CURVE', 'SURFACE', 'FONT', 'META', 'CURVES', 'POINTCLOUD', 'VOLUME', 'GPENCIL', 'GREASEPENCIL'}
PICK_WRITES = ('set', 'plug', 'unplug', 'branch', 'unbranch')


def _uid(obj):
    '''A key that survives a rename in this Blender session (ID.session_uid); the name when that is missing.'''
    uid = getattr(obj, 'session_uid', None)
    return uid if isinstance(uid, int) and not isinstance(uid, bool) else 'name:' + str(getattr(obj, 'name', ''))


def _scene_pointer(scene):
    pointer = getattr(scene, 'as_pointer', None)
    return pointer() if callable(pointer) else id(scene)


def _xyz(v):
    return [round(float(v[0]), 6), round(float(v[1]), 6), round(float(v[2]), 6)]


def _matrices_equal(a, b):
    return a.keys() == b.keys() and all(a[k] == b[k] for k in a)


class FrameMemory:
    '''The last PICK_FRAMES frames sent on this connection (bounded memory). forget() when the frames stop meaning what
    is in Blender now (another file, another scene); clear() on a new connection (frame numbers start again).'''

    def __init__(self, limit=PICK_FRAMES):
        from collections import OrderedDict
        self.limit, self.frames, self.forgot, self.error = limit, OrderedDict(), None, ''

    def remember(self, rec):
        previous = next(reversed(self.frames.values()), None)
        if previous is not None and _matrices_equal(previous['objects'], rec['objects']):
            rec['objects'] = previous['objects']  # nothing moved: share, do not copy (memory stays small while still)
        self.frames[rec['id']] = rec
        while len(self.frames) > self.limit:
            self.frames.popitem(last=False)

    def forget(self, reason, upto):
        if upto > 0:
            self.forgot = (upto, reason)
        self.frames.clear()

    def clear(self):
        self.frames.clear()
        self.forgot = None

    def find(self, frame_id):
        if self.forgot is not None and frame_id <= self.forgot[0]:
            return None, {'code': self.forgot[1]}
        if frame_id in self.frames:
            return self.frames[frame_id], None
        ids = list(self.frames)
        if not ids:
            return None, {'code': 'record-failed', 'error': self.error[:200]} if self.error else {'code': 'not-sent', 'latest': 0}
        if frame_id > ids[-1]:
            return None, {'code': 'not-sent', 'latest': ids[-1]}
        return None, {'code': 'too-old', 'oldest': ids[0], 'latest': ids[-1], 'kept': self.limit}


def frame_record(frame_id, context, view, width, height, now, file_loads, edits, shape_rev):
    '''What a pick on this frame needs later — read only, copied (the RNA objects change after this draw).'''
    scene = context.scene
    objects = {}
    for obj in list(scene.objects)[:PICK_OBJECTS]:
        objects[_uid(obj)] = obj.matrix_world.copy()
    space = getattr(context, 'space_data', None)
    shading = getattr(space, 'shading', None)
    perspective = str(getattr(view, 'view_perspective', '') or ('PERSP' if getattr(view, 'is_perspective', True) else 'ORTHO'))
    camera = getattr(scene, 'camera', None)
    return {'id': frame_id, 'at': now, 'file_loads': file_loads, 'scene': _scene_pointer(scene), 'scene_name': str(getattr(scene, 'name', '')),
            'frame': (getattr(scene, 'frame_current', 0), float(getattr(scene, 'frame_subframe', 0.0) or 0.0)),
            'view': view.view_matrix.copy(), 'win': view.window_matrix.copy(), 'perspective': perspective,
            'camera': getattr(camera, 'name', None) if perspective == 'CAMERA' else None,
            'shading': str(getattr(shading, 'type', '') or ''), 'xray': bool(getattr(shading, 'show_xray', False)),
            'size': (width, height), 'objects': objects, 'more_objects': len(scene.objects) > PICK_OBJECTS,
            'edits': edits, 'shape_rev': shape_rev}


def frame_ray(rec, u, v):
    '''World ray of the pixel (u, v) of that frame: through the same view and projection the picture was drawn with
    (also a camera view, an orthographic view or a zoomed camera frame). v from the top: the app shows Blender's
    bottom-up rows flipped. Raises ValueError for a matrix without inverse.'''
    from mathutils import Vector
    inv = (rec['win'] @ rec['view']).inverted()
    x, y = 2.0 * u - 1.0, 1.0 - 2.0 * v

    def unproject(z):
        p = inv @ Vector((x, y, z, 1.0))
        if abs(p[3]) < 1e-12:
            raise ValueError('point at infinity')
        return Vector((p[0] / p[3], p[1] / p[3], p[2] / p[3]))
    near, far = unproject(-1.0), unproject(1.0)
    direction = far - near
    if direction.length < 1e-12:
        raise ValueError('empty ray')
    return near, direction.normalized()


def _box_hit(corners, origin, direction):
    '''Ray (local space) against the object's local bounding box: cheap skip before ray_cast. True when it may hit.'''
    try:
        pts = [tuple(c) for c in corners]
    except TypeError:
        return True
    if not pts:
        return True
    t0, t1 = -math.inf, math.inf
    for i in range(3):
        lo, hi = min(p[i] for p in pts), max(p[i] for p in pts)
        o, d = origin[i], direction[i]
        if abs(d) < 1e-15:
            if o < lo - 1e-9 or o > hi + 1e-9:
                return False
            continue
        a, b = (lo - o) / d, (hi - o) / d
        t0, t1 = max(t0, min(a, b)), min(t1, max(a, b))
    return t1 >= max(t0, 0.0) - 1e-9


def _box_entry(corners, origin, direction):
    '''Distance (in local ray units) to where the ray enters the box, or None.'''
    pts = [tuple(c) for c in corners]
    t0, t1 = 0.0, math.inf
    for i in range(3):
        lo, hi = min(p[i] for p in pts), max(p[i] for p in pts)
        o, d = origin[i], direction[i]
        if abs(d) < 1e-15:
            if o < lo or o > hi:
                return None
            continue
        a, b = (lo - o) / d, (hi - o) / d
        t0, t1 = max(t0, min(a, b)), min(t1, max(a, b))
    return t0 if t1 >= t0 else None


def _plain(value):
    '''An RNA / ID property value as JSON (an ID becomes its name and kind).'''
    if isinstance(value, bool) or value is None:
        return value
    if isinstance(value, (int, float)):
        return _par_value(value)
    if isinstance(value, str):
        return value[:128]
    name = getattr(value, 'name', None)
    if isinstance(name, str) and hasattr(value, 'rna_type') or isinstance(name, str) and hasattr(value, 'session_uid'):
        return {'id': name[:128], 'kind': str(getattr(value, 'type', '') or type(value).__name__)[:32]}
    try:
        items = list(value)
    except TypeError:
        return str(value)[:128]
    return [_plain(v) for v in items[:16]]


def _gn_inputs(mod):
    '''Geometry Nodes modifier inputs: the node group's input sockets (Blender 4+: interface.items_tree; 3.x: inputs) and the
    value this modifier gives each (ID properties named by the socket identifier). An input read from an attribute says so.'''
    group = getattr(mod, 'node_group', None)
    if group is None:
        return None, []
    sockets = []
    interface = getattr(group, 'interface', None)
    try:
        if interface is not None and hasattr(interface, 'items_tree'):
            sockets = [it for it in interface.items_tree if getattr(it, 'item_type', '') == 'SOCKET' and getattr(it, 'in_out', '') == 'INPUT']
        elif hasattr(group, 'inputs'):
            sockets = list(group.inputs)
    except Exception:  # noqa: BLE001 - an unknown Blender: say the group, not its inputs
        sockets = []
    out = []
    for sock in sockets[:32]:
        ident = str(getattr(sock, 'identifier', '') or '')
        entry = {'input': str(getattr(sock, 'name', ident))[:64], 'socket': str(getattr(sock, 'socket_type', getattr(sock, 'bl_socket_idname', '')) or '')[:48]}
        try:
            props = getattr(mod, 'properties', None)
            ins = getattr(props, 'inputs', None) if props is not None else None
            if ins is not None and ident and hasattr(ins, ident):
                # Blender 5.x: ID properties on the modifier are gone — mod.properties.inputs.<identifier> {type, value, attribute_name}
                item = getattr(ins, ident)
                if getattr(item, 'type', None) == 'ATTRIBUTE':
                    entry['attribute'] = str(getattr(item, 'attribute_name', '') or '')[:64]
                elif hasattr(item, 'value'):
                    entry['value'] = _plain(item.value)
            else:
                getter = getattr(mod, 'get', None)
                if getter is not None and ident:
                    value = getter(ident)
                    if value is not None:
                        entry['value'] = _plain(value)
                    if getter(ident + '_use_attribute'):
                        entry['attribute'] = str(getter(ident + '_attribute_name') or '')[:64]
        except Exception:  # noqa: BLE001 - never fail a pick on one odd input
            pass
        out.append(entry)
    return str(getattr(group, 'name', ''))[:64], out


MOTION_SEGMENT, MOTION_CHANNELS, MOTION_SAMPLES = 'cw_motion', 12, 24
LIGHT_SEGMENT = 'cw_light'
LIGHT_TYPES = ('POINT', 'SUN', 'SPOT', 'AREA')
LIGHT_NUMBERS = (('energy', 'Power'), ('shadow_soft_size', 'Radius'), ('spot_size', 'Spot size (rad)'), ('spot_blend', 'Spot blend'), ('size', 'Area size'), ('angle', 'Sun angle (rad)'))


def _light_pars(obj):
    '''"빛 따로": what the light itself is (kind via the step type, power, colour, a few shape numbers) — read from obj.data, read-only.'''
    data = getattr(obj, 'data', None)
    if getattr(obj, 'type', None) != 'LIGHT' or getattr(data, 'type', None) not in LIGHT_TYPES:
        return []
    pars = []
    try:
        color = [float(c) for c in data.color][:3]
    except Exception:  # noqa: BLE001
        color = []
    for name, label in LIGHT_NUMBERS[:1]:
        value = getattr(data, name, None)
        if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
            pars.append({'name': name, 'label': label, 'value': _par_value(float(value)), 'mode': 'constant'})
    if len(color) == 3 and all(math.isfinite(c) for c in color):
        pars += [{'name': 'color_' + ch, 'label': 'Color ' + ch.upper(), 'value': _par_value(color[i]), 'mode': 'constant'} for i, ch in enumerate('rgb')]
    for name, label in LIGHT_NUMBERS[1:]:
        value = getattr(data, name, None)
        if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
            pars.append({'name': name, 'label': label, 'value': _par_value(float(value)), 'mode': 'constant'})
    return pars


def _fcurve_objects(animation):
    '''The keyframed F-curves themselves (old API or slotted actions); [] when unreadable, None when not keyframed.'''
    action = getattr(animation, 'action', None) if animation is not None else None
    if action is None:
        return None
    try:
        return list(action.fcurves)
    except AttributeError:
        pass
    try:
        from bpy_extras import anim_utils
        bag = anim_utils.action_get_channelbag_for_slot(action, animation.action_slot)
        return list(bag.fcurves) if bag is not None else []
    except Exception:  # noqa: BLE001
        return []


def _motion_pars(animation, fps):
    '''TEAR-SEPARATE-01 (user 2026-11-12 "2안으로 하자"): the keyframed motion of one object as its own step, read-only.
    One par per channel: value = the curve at its first key, keys = up to MOTION_SAMPLES [frame, value] samples of the evaluated
    curve from its first to its last key (exact at the sampled frames; between them the app interpolates linearly and says so).'''
    curves = _fcurve_objects(animation)
    if not curves:
        return []
    pars = [{'name': 'fps', 'label': 'frames per second', 'value': _par_value(float(fps)), 'mode': 'constant'}]
    seen = set()
    for fc in curves[:MOTION_CHANNELS * 2]:
        try:
            index = int(getattr(fc, 'array_index', 0))
            lo, hi = (float(v) for v in fc.range())
            base = re.sub(r'\W', '_', str(fc.data_path))[:56] or 'channel'
            name = '%s_%s' % (base, AXES[index] if 0 <= index < len(AXES) else index)
            if name in seen or not (hi > lo) or not all(map(lambda v: v == v and abs(v) != float('inf'), (lo, hi))):
                continue
            count = MOTION_SAMPLES
            keys = []
            for k in range(count):
                frame = lo + (hi - lo) * k / (count - 1)
                value = float(fc.evaluate(frame))
                if value != value or abs(value) == float('inf'):
                    keys = []
                    break
                keys.append([round(frame, 4), _par_value(value)])
            if len(keys) < 2:
                continue
            seen.add(name)
            pars.append({'name': name[:64], 'label': ('%s[%d] keyframes %g-%g' % (fc.data_path, index, lo, hi))[:128],
                         'value': keys[0][1], 'mode': 'constant', 'keys': keys})
        except Exception:  # noqa: BLE001 - one unreadable curve must not hide the others
            continue
        if len(pars) > MOTION_CHANNELS:
            break
    return pars if len(pars) > 1 else []


def _fcurves_of(animation):
    '''Keyframed channels of an object's action: old API (action.fcurves) or slotted actions (Blender 4.4+ / 5).'''
    action = getattr(animation, 'action', None) if animation is not None else None
    if action is None:
        return None
    try:
        return [fc.data_path for fc in action.fcurves]
    except AttributeError:
        pass
    try:
        from bpy_extras import anim_utils
        bag = anim_utils.action_get_channelbag_for_slot(action, animation.action_slot)
        return [fc.data_path for fc in bag.fcurves] if bag is not None else []
    except Exception:  # noqa: BLE001 - it IS animated; which channels we could not read
        return []


def shape_may_change(obj):
    '''Why this object's SHAPE (not only its place) can differ between two moments: reasons, empty when it cannot.'''
    reasons = []
    if any(getattr(m, 'show_viewport', True) for m in getattr(obj, 'modifiers', [])):
        reasons.append('modifiers')
    animation = getattr(obj, 'animation_data', None)
    if animation is not None and list(getattr(animation, 'drivers', []) or []):
        reasons.append('drivers')
    data = getattr(obj, 'data', None)
    keys = getattr(data, 'shape_keys', None)
    if keys is not None:
        reasons.append('shape-keys')
    parent = getattr(obj, 'parent', None)
    if parent is not None and getattr(parent, 'type', '') == 'ARMATURE':
        reasons.append('armature')
    return reasons


def _object_access(obj):
    if getattr(obj, 'library', None) is not None or getattr(getattr(obj, 'data', None), 'library', None) is not None:
        return 'OBSERVABLE_ONLY', False, 'linked'
    if getattr(obj, 'override_library', None) is not None:
        return 'ADAPTER_ADDRESSABLE', True, 'override'
    return 'ADAPTER_ADDRESSABLE', True, None


def _instancer(inst):
    '''The object that MADE this instance (collection-instance empty, Geometry Nodes / particle host), original data.
    Real Blender (checked with bpy 5.3.0, PK-06 2026-11-22): DepsgraphObjectInstance.parent is the instancer;
    .instance_object is the object being instanced (e.g. KitCube inside the collection) — NOT the maker. Reading
    instance_object made a collection instance answer "KitCube made by KitCube" and lose the empty that placed it.'''
    maker = getattr(inst, 'parent', None)
    return getattr(maker, 'original', maker) if maker is not None else None


def _stored_object(obj, paths):
    '''True when obj is a real object of the file (not a temporary evaluated one): in the structure the app has, or in bpy.data
    under the same session uid.'''
    if paths['obj'].get(obj.name):
        return True
    try:
        stored = bpy.data.objects.get(obj.name)
    except Exception:  # noqa: BLE001 - no data block list: only the structure counts
        return False
    return stored is not None and _uid(stored) == _uid(obj)


def _cast(depsgraph, rec, origin, direction):
    '''Every visible instance of the depsgraph, in its local space. Returns (hits nearest first, shapes we cannot pick that
    the ray passes, truncated). The instance data is copied inside the loop (Blender reuses it while iterating).'''
    hits, shapes, seen = [], [], 0
    for inst in depsgraph.object_instances:
        seen += 1
        if seen > PICK_INSTANCES:
            return hits, shapes, True
        ob = inst.object
        typ = str(getattr(ob, 'type', ''))
        if typ not in PICK_SURFACES and typ not in PICK_SHAPES:
            continue  # cameras, lights, empties: drawn as overlays, not surfaces
        is_instance = bool(getattr(inst, 'is_instance', False))
        original = getattr(ob, 'original', ob)
        if not is_instance:
            try:
                if not original.visible_get():
                    continue
            except Exception:  # noqa: BLE001 - unknown: keep it (the depsgraph listed it as visible)
                pass
        recorded = None if is_instance else rec['objects'].get(_uid(original))
        matrix = recorded if recorded is not None else inst.matrix_world.copy()
        try:
            inverse = matrix.inverted()
        except ValueError:
            continue  # zero scale: nothing to see
        local_origin = inverse @ origin
        local_direction = (inverse @ (origin + direction)) - local_origin
        corners = getattr(ob, 'bound_box', None)
        if corners is not None and not _box_hit(corners, local_origin, local_direction):
            continue
        host = _instancer(inst) if is_instance else None
        try:
            found, location, normal, face = ob.ray_cast(local_origin, local_direction)
        except (RuntimeError, TypeError, ValueError, AttributeError):
            if typ in PICK_SHAPES and corners is not None:
                t = _box_entry(corners, local_origin, local_direction)
                if t is not None:
                    shapes.append({'object': original, 'type': typ, 'distance': ((matrix @ (local_origin + local_direction * t)) - origin).dot(direction), 'host': host})
            continue
        if not found:
            continue
        world = matrix @ location
        distance = (world - origin).dot(direction)
        if distance <= 0:
            continue
        try:
            world_normal = (matrix.to_3x3().inverted().transposed() @ normal).normalized()
        except (ValueError, AttributeError):
            world_normal = normal
        material, nodes = None, None
        try:
            index = ob.data.polygons[face].material_index
            slot = ob.material_slots[index].material if index < len(ob.material_slots) else None
            if slot is not None:
                material = str(slot.name)
                tree = getattr(slot, 'node_tree', None) if getattr(slot, 'use_nodes', False) else None
                nodes = len(tree.nodes) if tree is not None else None
        except Exception:  # noqa: BLE001 - no material info: say nothing about it
            pass
        pid = getattr(inst, 'persistent_id', None)
        hits.append({'distance': distance, 'world': world, 'normal': world_normal, 'face': int(face), 'type': typ, 'object': original,
                     'instance': is_instance, 'host': host, 'pid': [int(x) for x in pid] if pid is not None else None,
                     'rid': int(getattr(inst, 'random_id', 0) or 0), 'matrix': 'recorded' if recorded is not None else 'now',
                     'material': material, 'material_nodes': nodes})
    hits.sort(key=lambda h: h['distance'])
    shapes.sort(key=lambda s: s['distance'])
    return hits, shapes, False


def changes_since(rec, scene, edits, shape_rev):
    now = {_uid(o): o for o in list(scene.objects)[:PICK_OBJECTS]}
    moved = [k for k, m in rec['objects'].items() if k in now and now[k].matrix_world != m]
    return {'time': rec['frame'] != (getattr(scene, 'frame_current', 0), float(getattr(scene, 'frame_subframe', 0.0) or 0.0)),
            'moved': len(moved), 'added': [k for k in now if k not in rec['objects']], 'removed': len([k for k in rec['objects'] if k not in now]),
            'edits': edits - rec['edits'], 'shapes': shape_rev - rec['shape_rev'], 'moved_keys': moved}


def pick_in_frame(rec, u, v, scene, depsgraph, paths, edits, shape_rev, now):
    '''The read-only pick itself (module level so it is testable without a connection). paths = {'obj': name -> structure
    path, 'mod': (object name, modifier name) -> path} from the snapshot the app has (or a fresh one).'''
    reply = {'v': 1, 'frameId': rec['id'], 'readOnly': True, 'notes': [], 'candidates': []}
    reply['frame'] = {'ageMs': int(round((now - rec['at']) * 1000)), 'sceneFrame': rec['frame'][0], 'nowFrame': getattr(scene, 'frame_current', 0),
                      'view': rec['perspective'], 'camera': rec['camera'], 'cameraNow': getattr(getattr(scene, 'camera', None), 'name', None),
                      'shading': rec['shading'], 'xray': rec['xray'], 'size': list(rec['size'])}
    try:
        origin, direction = frame_ray(rec, u, v)
    except ValueError:
        reply['unknown'] = {'code': 'view-matrix'}
        return reply
    hits, shapes, truncated = _cast(depsgraph, rec, origin, direction)
    changed = changes_since(rec, scene, edits, shape_rev)
    reply['changed'] = {k: (len(v) if isinstance(v, list) else v) for k, v in changed.items() if k != 'moved_keys'}
    if rec['scene_name'] != str(getattr(scene, 'name', '')):
        reply['notes'].append({'code': 'scene-renamed', 'then': rec['scene_name'][:64], 'now': str(getattr(scene, 'name', ''))[:64]})
    if truncated:
        reply['notes'].append({'code': 'instances-truncated', 'limit': PICK_INSTANCES})
    if rec['more_objects']:
        reply['notes'].append({'code': 'objects-truncated', 'limit': PICK_OBJECTS})
    if rec['xray'] or rec['shading'] == 'WIREFRAME':
        reply['notes'].append({'code': 'see-through', 'shading': rec['shading'], 'xray': rec['xray']})
    obj_path = lambda o: paths['obj'].get(getattr(o, 'name', None))
    if not hits:
        if shapes:
            s = shapes[0]
            reply['unknown'] = {'code': 'unsupported', 'type': s['type'], 'object': s['object'].name[:128], 'path': obj_path(s['object'])}
        else:
            reply['unknown'] = {'code': 'nothing-hit'}
        return reply
    hit = hits[0]
    obj = hit['object']
    blocker = shapes[0] if shapes and shapes[0]['distance'] < hit['distance'] else None
    # How sure: the same moment, the same shapes moved back to where they were, or the shape as it is now
    nothing_changed = not (changed['time'] or changed['moved'] or changed['added'] or changed['removed'] or changed['edits'] or changed['shapes'])
    if nothing_changed:
        basis, grade = 'same-frame', 'RUNTIME_OBSERVED'
    elif not hit['instance'] and _uid(obj) in changed['added']:
        basis, grade = 'new-since', 'HYPOTHESIS'
    elif hit['instance']:
        basis, grade = 'now-shape', 'HYPOTHESIS'  # instance places are not recorded per frame
    elif changed['edits'] or changed['shapes'] or (changed['time'] and shape_may_change(obj)):
        basis, grade = 'now-shape', 'HYPOTHESIS'
    else:
        basis, grade = 'rigid-replay', 'RECONSTRUCTED'  # only places changed: cast with the places of that frame
    if changed['removed'] and grade != 'HYPOTHESIS':
        basis, grade = 'removed-since', 'HYPOTHESIS'
    if blocker is not None:
        grade = 'HYPOTHESIS'
        reply['notes'].append({'code': 'unsupported-in-front', 'type': blocker['type'], 'object': blocker['object'].name[:128], 'path': obj_path(blocker['object'])})
    if basis != 'same-frame':
        reply['notes'].append({'code': basis, 'time': changed['time'], 'moved': changed['moved'], 'added': len(changed['added']),
                               'removed': changed['removed'], 'edits': changed['edits'], 'shapes': changed['shapes'],
                               'why': shape_may_change(obj) if not hit['instance'] else ['instance']})
    cands = reply['candidates']
    access, write, readonly = _object_access(obj)
    shaped_by = hit['host'] if hit['instance'] and hit['host'] is not None else obj
    has_mods = any(getattr(m, 'show_viewport', True) for m in getattr(shaped_by, 'modifiers', []))
    hit_info = {'object': obj.name[:128], 'path': obj_path(obj), 'uid': _uid(obj), 'type': hit['type'], 'face': hit['face'],
                'faceOf': 'evaluated' if (has_mods or hit['instance']) else 'original', 'location': _xyz(hit['world']), 'normal': _xyz(hit['normal']),
                'distance': round(hit['distance'], 6), 'matrix': hit['matrix'], 'basis': basis}
    if hit['instance']:
        host = hit['host']
        # A geometry instance (no object of its own) answers original = the object that made it (A-PK06-API — seen in real bpy 5.3.0:
        # Object Info without 'As Instance' gives the GN host itself). Such a shape has no source object: never invent one.
        # A source is a real stored object: one in the scene's structure, or one only in bpy.data (a collection that is not in the
        # scene and is shown only through collection instances — then its path is None, said, not made up).
        source = obj if host is None or (_uid(obj) != _uid(host) and obj.name != host.name and _stored_object(obj, paths)) else None
        hit_info['instance'] = {'host': getattr(host, 'name', None), 'hostPath': obj_path(host) if host is not None else None,
                                'source': getattr(source, 'name', None), 'sourcePath': obj_path(source) if source is not None else None,
                                'persistentId': hit['pid'], 'randomId': hit['rid']}
        lineage = '%s#instance:%s' % (obj_path(host) or getattr(host, 'name', '?'), '.'.join(str(x) for x in (hit['pid'] or [])))
        cands.append({'kind': 'instance', 'name': (source or host or obj).name[:128], 'path': lineage, 'evidence': grade,
                      'access': 'OBSERVABLE_ONLY', 'write': False, 'facts': hit_info['instance']})
        if host is not None:
            cands.append({'kind': 'instance-host', 'name': host.name[:128], 'path': obj_path(host), 'evidence': 'RUNTIME_OBSERVED',
                          'access': _object_access(host)[0], 'write': _object_access(host)[1], 'facts': {}})
        if source is not None:
            cands.append({'kind': 'instance-source', 'name': source.name[:128], 'path': obj_path(source), 'evidence': 'RUNTIME_OBSERVED',
                          'access': access, 'write': write, 'facts': {}})
    else:
        cands.append({'kind': 'object', 'name': obj.name[:128], 'path': obj_path(obj), 'evidence': grade, 'access': access, 'write': write,
                      'facts': {'face': hit['face'], 'faceOf': hit_info['faceOf'], 'type': hit['type'], 'readOnly': readonly, 'basis': basis}})
    if grade == 'RUNTIME_OBSERVED' and blocker is None:
        cands[0]['weight'] = 1.0
    reply['hit'] = hit_info
    # Causes: what made this surface look like this, read from the running Blender (structure, not a guess)
    mods = list(getattr(shaped_by, 'modifiers', []))[:16]
    for i, mod in enumerate(mods):
        enabled = bool(getattr(mod, 'show_viewport', True))
        cands.append({'kind': 'modifier', 'name': str(mod.name)[:64], 'path': paths['mod'].get((shaped_by.name, mod.name)), 'evidence': 'RUNTIME_OBSERVED',
                      'access': 'ADAPTER_ADDRESSABLE', 'write': True, 'facts': {'type': str(mod.type), 'index': i + 1, 'of': len(mods), 'enabled': enabled, 'object': shaped_by.name[:128]}})
        if mod.type == 'NODES':
            group, inputs = _gn_inputs(mod)
            mpath = paths['mod'].get((shaped_by.name, mod.name))
            for entry in inputs:
                ref = entry.get('value') if isinstance(entry.get('value'), dict) else None
                cands.append({'kind': 'gn-input', 'name': entry['input'], 'path': mpath, 'evidence': 'RUNTIME_OBSERVED', 'access': 'OBSERVABLE_ONLY', 'write': False,
                              'facts': dict(entry, modifier=str(mod.name)[:64], group=group)})
                if ref is not None and paths['obj'].get(ref['id']):
                    cands.append({'kind': 'gn-object', 'name': ref['id'], 'path': paths['obj'][ref['id']], 'evidence': 'RUNTIME_OBSERVED',
                                  'access': 'ADAPTER_ADDRESSABLE', 'write': True, 'facts': {'input': entry['input'], 'modifier': str(mod.name)[:64]}})
            if group is None:
                cands.append({'kind': 'gn-input', 'name': '', 'path': mpath, 'evidence': 'UNAVAILABLE', 'access': 'OBSERVABLE_ONLY', 'write': False, 'facts': {'modifier': str(mod.name)[:64], 'group': None}})
    animation = getattr(shaped_by, 'animation_data', None)
    for fc in (list(getattr(animation, 'drivers', []) or [])[:16] if animation is not None else []):
        reads = []
        for var in getattr(fc.driver, 'variables', []):
            for target in getattr(var, 'targets', []):
                tid = getattr(target, 'id', None)
                if tid is not None and getattr(tid, 'name', None) and tid.name not in reads:
                    reads.append(tid.name)
        cands.append({'kind': 'driver', 'name': str(fc.data_path)[:128], 'path': obj_path(shaped_by), 'evidence': 'RUNTIME_OBSERVED', 'access': 'OBSERVABLE_ONLY', 'write': False,
                      'facts': {'expression': str(fc.driver.expression)[:256], 'reads': reads[:8]}})
        for name in reads[:8]:
            if paths['obj'].get(name) and name != shaped_by.name:
                cands.append({'kind': 'driver-reads', 'name': name[:128], 'path': paths['obj'][name], 'evidence': 'RUNTIME_OBSERVED', 'access': 'ADAPTER_ADDRESSABLE', 'write': True,
                              'facts': {'driver': str(fc.data_path)[:128]}})
    channels = _fcurves_of(animation)
    if channels is not None:
        cands.append({'kind': 'animation', 'name': shaped_by.name[:128], 'path': obj_path(shaped_by), 'evidence': 'RUNTIME_OBSERVED', 'access': 'ADAPTER_ADDRESSABLE', 'write': True,
                      'facts': {'channels': sorted(set(channels))[:12]}})
    parent, depth = getattr(shaped_by, 'parent', None), 0
    while parent is not None and depth < 4:
        cands.append({'kind': 'parent', 'name': parent.name[:128], 'path': obj_path(parent), 'evidence': 'RUNTIME_OBSERVED', 'access': _object_access(parent)[0], 'write': _object_access(parent)[1],
                      'facts': {'depth': depth + 1, 'type': str(getattr(parent, 'type', ''))}})
        parent, depth = getattr(parent, 'parent', None), depth + 1
    for con in list(getattr(shaped_by, 'constraints', []) or [])[:8]:
        target = getattr(con, 'target', None)
        cands.append({'kind': 'constraint', 'name': str(con.name)[:64], 'path': obj_path(shaped_by), 'evidence': 'RUNTIME_OBSERVED', 'access': 'OBSERVABLE_ONLY', 'write': False,
                      'facts': {'type': str(getattr(con, 'type', '')), 'target': getattr(target, 'name', None), 'targetPath': obj_path(target) if target is not None else None}})
    keys = getattr(getattr(shaped_by, 'data', None), 'shape_keys', None)
    if keys is not None:
        blocks = getattr(keys, 'key_blocks', [])
        cands.append({'kind': 'shape-keys', 'name': shaped_by.name[:128], 'path': obj_path(shaped_by), 'evidence': 'RUNTIME_OBSERVED', 'access': 'OBSERVABLE_ONLY', 'write': False,
                      'facts': {'count': len(blocks)}})
    if hit['material'] is not None:
        cands.append({'kind': 'material', 'name': hit['material'][:64], 'path': (obj_path(obj) or obj.name) + '#material:' + hit['material'][:64], 'evidence': 'RUNTIME_OBSERVED',
                      'access': 'OBSERVABLE_ONLY', 'write': False, 'facts': {'nodes': hit['material_nodes'], 'face': hit['face']}})
    for behind in hits[1:1 + PICK_BEHIND]:
        b = behind['object']
        cands.append({'kind': 'behind', 'name': b.name[:128], 'path': obj_path(b), 'evidence': 'HYPOTHESIS', 'access': _object_access(b)[0], 'write': _object_access(b)[1],
                      'facts': {'distance': round(behind['distance'], 6), 'instance': behind['instance']}})
    return reply


# ---- PK-16: EPL-01 source analysis of the open .blend (read-only — nothing in Blender or on disk is changed) ----
# The app asks {"analyze": {"only"?: {"objects": [...], "trees": [...]}, "samples"?: n}} on the picture connection and gets,
# as ack data, the real generating structure of the file that is open in THIS Blender (meant to be an analysis copy the person
# opened — REAL-APP-INSTALL-01): objects, collections, modifier stacks, Geometry Nodes / shader node trees (nodes, socket values,
# links, interface, simulation/repeat zones), drivers (expression, variables, targets, values now), keyframed channels (keys,
# interpolation, values sampled with FCurve.evaluate — Blender's own evaluator, no frame change), evaluated vs original mesh size
# (depsgraph, this frame only), linked libraries and images with whether their files are found, and what we could not read.
# Never: a frame change, a depsgraph update request, an operator, a file read or write (only os.path.exists / os.stat on paths the
# file names), an evaluation of a driver's Python. Hashing the .blend is the desktop's job (it reads the file outside Blender's main
# thread). Codes, not sentences: the app writes the words (app/src/loop/blend-source.ts). Evidence: structure = SOURCE_VERIFIED
# (read from the open file's data), evaluated sizes / FCurve samples / values now = RUNTIME_OBSERVED. Nothing here claims a cause.
ANALYZE_VERSION = 'pk16-blend-1'
ANALYZE_MAX_BYTES = 200 * 1024   # the desktop takes answers up to 256 KiB (connections.cjs ackMaxBytes)
ANALYZE_OBJECTS = 150
ANALYZE_TREES = 48
ANALYZE_NODES = 160
ANALYZE_LINKS = 320
ANALYZE_SAMPLES = 48
ANALYZE_CHANNELS = 24
ANALYZE_DRIVERS = 32
ANALYZE_IDS = 200
NODE_BASE = {'rna_type', 'type', 'location', 'location_absolute', 'width', 'width_hidden', 'height', 'dimensions', 'name', 'label',
             'inputs', 'outputs', 'internal_links', 'parent', 'use_custom_color', 'color', 'color_tag', 'select', 'show_options',
             'show_preview', 'hide', 'mute', 'show_texture', 'bl_idname', 'bl_label', 'bl_description', 'bl_icon', 'bl_static_type',
             'bl_width_default', 'bl_width_min', 'bl_width_max', 'bl_height_default', 'bl_height_min', 'bl_height_max',
             'warning_propagation', 'node_tree', 'is_active_output', 'target'}
NODE_KNOWN = ('GeometryNode', 'ShaderNode', 'FunctionNode', 'NodeGroup', 'NodeReroute', 'NodeFrame', 'NodeEnable', 'NodeClosure',
              'NodeCombineBundle', 'NodeSeparateBundle', 'NodeEvaluateClosure', 'NodeGizmo', 'NodeWarning', 'NodeIndexSwitch',
              'NodeMenuSwitch', 'TextureNode', 'CompositorNode')
STATE_NODES = {'GeometryNodeSimulationInput': 'simulation', 'GeometryNodeSimulationOutput': 'simulation', 'GeometryNodeRepeatInput': 'repeat',
               'GeometryNodeRepeatOutput': 'repeat', 'GeometryNodeBake': 'bake'}
PHYSICS = {'CLOTH', 'SOFT_BODY', 'FLUID', 'DYNAMIC_PAINT', 'PARTICLE_SYSTEM', 'COLLISION', 'OCEAN', 'SMOKE'}


def _abspath(path):
    '''A path the file names, made absolute the way Blender does ('//' = next to the .blend). Read-only.'''
    import os
    if not isinstance(path, str) or not path:
        return ''
    tool = getattr(getattr(bpy, 'path', None), 'abspath', None)
    if tool is not None:
        try:
            return str(tool(path))
        except Exception:  # noqa: BLE001 - fall back to the rule below
            pass
    if path.startswith('//'):
        base = os.path.dirname(str(getattr(bpy.data, 'filepath', '') or ''))
        return os.path.normpath(os.path.join(base, path[2:]))
    return path


def _found(path):
    import os
    full = _abspath(path)
    try:
        return bool(full) and os.path.exists(full)
    except (OSError, ValueError):
        return False


def _short(v, n=128):
    return str(v)[:n] if v is not None else None


def _rna_props(owner, skip, limit=24):
    '''Plain RNA properties of a node / modifier (enum, number, flag, short text) — what the person set in its panel.'''
    out = {}
    try:
        props = list(owner.bl_rna.properties)
    except Exception:  # noqa: BLE001 - not an RNA struct: no panel values
        return out
    for prop in props:
        ident = getattr(prop, 'identifier', '')
        if ident in skip or getattr(prop, 'type', '') not in ('BOOLEAN', 'INT', 'FLOAT', 'STRING', 'ENUM') or getattr(prop, 'is_array', False):
            continue
        try:
            out[ident[:64]] = _plain(getattr(owner, ident))
        except Exception:  # noqa: BLE001 - one odd property must not lose the node
            continue
        if len(out) >= limit:
            break
    return out


def _socket(sock, with_value=True):
    entry = {'name': _short(getattr(sock, 'name', ''), 64), 'id': _short(getattr(sock, 'identifier', ''), 64),
             'type': _short(getattr(sock, 'type', '') or getattr(sock, 'bl_idname', ''), 32)}
    if with_value and hasattr(sock, 'default_value'):
        try:
            entry['value'] = _plain(sock.default_value)
        except Exception:  # noqa: BLE001 - geometry sockets have no value
            pass
    if getattr(sock, 'is_linked', False):
        entry['linked'] = True
    if getattr(sock, 'hide_value', False):
        entry['hidden'] = True
    return entry


def _interface(tree):
    items = []
    interface = getattr(tree, 'interface', None)
    try:
        if interface is not None and hasattr(interface, 'items_tree'):
            items = [{'name': _short(getattr(it, 'name', ''), 64), 'id': _short(getattr(it, 'identifier', ''), 64), 'inOut': str(getattr(it, 'in_out', '')),
                      'socket': _short(getattr(it, 'socket_type', ''), 48)} for it in interface.items_tree if getattr(it, 'item_type', '') == 'SOCKET']
        else:
            for side, key in (('INPUT', 'inputs'), ('OUTPUT', 'outputs')):
                items += [{'name': _short(getattr(s, 'name', ''), 64), 'id': _short(getattr(s, 'identifier', ''), 64), 'inOut': side,
                           'socket': _short(getattr(s, 'bl_socket_idname', getattr(s, 'type', '')), 48)} for s in list(getattr(tree, key, []) or [])]
    except Exception:  # noqa: BLE001 - an unknown Blender: say the tree, not its interface
        return []
    return items[:64]


def _tree_entry(tree, users):
    '''One node tree: nodes (type, panel values, input socket values, Value-node outputs), links (by socket identifier — names may repeat).'''
    nodes, unsupported, zones = [], [], {}
    all_nodes = list(getattr(tree, 'nodes', []) or [])
    for node in all_nodes[:ANALYZE_NODES]:
        idname = str(getattr(node, 'bl_idname', '') or '')
        entry = {'name': _short(node.name, 64), 'type': idname[:64], 'label': _short(getattr(node, 'label', '') or '', 64)}
        if getattr(node, 'mute', False):
            entry['mute'] = True
        group = getattr(node, 'node_tree', None)
        if group is not None:
            entry['group'] = _short(group.name, 64)
        props = _rna_props(node, NODE_BASE)
        if props:
            entry['props'] = props
        entry['inputs'] = [_socket(s) for s in list(getattr(node, 'inputs', []) or [])[:24]]
        entry['outputs'] = [_socket(s, with_value=idname in ('ShaderNodeValue', 'FunctionNodeInputInt', 'FunctionNodeInputBool'))
                            for s in list(getattr(node, 'outputs', []) or [])[:16]]
        if idname in STATE_NODES:
            zones[STATE_NODES[idname]] = zones.get(STATE_NODES[idname], 0) + 1
        if str(getattr(node, 'type', '')) == 'CUSTOM' or not idname.startswith(NODE_KNOWN):
            unsupported.append({'code': 'custom-node', 'tree': _short(tree.name, 64), 'node': _short(node.name, 64), 'type': idname[:64]})
        nodes.append(entry)
    links = []
    all_links = list(getattr(tree, 'links', []) or [])
    for link in all_links[:ANALYZE_LINKS]:
        try:
            links.append({'from': _short(link.from_node.name, 64), 'fromSocket': _short(link.from_socket.identifier, 64),
                          'to': _short(link.to_node.name, 64), 'toSocket': _short(link.to_socket.identifier, 64),
                          **({'muted': True} if getattr(link, 'is_muted', False) else {}),
                          **({'invalid': True} if getattr(link, 'is_valid', True) is False else {})})
        except AttributeError:
            continue
    out = {'name': _short(tree.name, 64), 'type': _short(getattr(tree, 'bl_idname', '') or getattr(tree, 'type', ''), 48), 'users': users[:16],
           'interface': _interface(tree), 'nodes': nodes, 'links': links}
    if zones:
        out['zones'] = zones
    if getattr(tree, 'library', None) is not None:
        out['library'] = _short(tree.library.name, 64)
    if len(all_nodes) > ANALYZE_NODES or len(all_links) > ANALYZE_LINKS:
        out['truncated'] = {'nodes': len(all_nodes), 'links': len(all_links)}
    return out, unsupported


def _fcurve_list(animation, attr='action'):
    '''FCurve objects of an animation's action: old API or slotted actions (Blender 4.4+ / 5). None when not animated.'''
    action = getattr(animation, attr, None) if animation is not None else None
    if action is None:
        return None
    try:
        return list(action.fcurves)
    except AttributeError:
        pass
    try:
        from bpy_extras import anim_utils
        bag = anim_utils.action_get_channelbag_for_slot(action, animation.action_slot)
        return list(bag.fcurves) if bag is not None else []
    except Exception:  # noqa: BLE001 - animated, channels unreadable
        return []


def _resolve(owner, data_path, index=None):
    '''The current value at owner.data_path (read-only path_resolve), or None.'''
    try:
        value = owner.path_resolve(data_path)
    except Exception:  # noqa: BLE001 - not resolvable (e.g. removed modifier): unknown
        return None
    if index is not None and not isinstance(value, (int, float, str, bool)):
        try:
            value = value[index]
        except Exception:  # noqa: BLE001
            return None
    value = _plain(value)
    return value if isinstance(value, (int, float, bool, str)) else None


def _drivers(owner):
    out = []
    animation = getattr(owner, 'animation_data', None)
    for fc in (list(getattr(animation, 'drivers', []) or [])[:ANALYZE_DRIVERS] if animation is not None else []):
        drv = getattr(fc, 'driver', None)
        index = int(getattr(fc, 'array_index', 0) or 0)
        entry = {'prop': _short(fc.data_path, 160), 'index': index, 'kind': str(getattr(drv, 'type', 'SCRIPTED') or 'SCRIPTED'),
                 'expr': _short(getattr(drv, 'expression', '') or '', 256), 'vars': []}
        if getattr(drv, 'is_valid', True) is False:
            entry['invalid'] = True
        if getattr(drv, 'use_self', False):
            entry['useSelf'] = True
        if list(getattr(fc, 'modifiers', []) or []) or list(getattr(fc, 'keyframe_points', []) or []):
            entry['curve'] = True  # the driver's value goes through an F-curve as well (not translated)
        now = _resolve(owner, fc.data_path, index)
        if now is not None:
            entry['valueNow'] = now
        for var in list(getattr(drv, 'variables', []) or [])[:8]:
            v = {'name': _short(getattr(var, 'name', 'var'), 64), 'type': str(getattr(var, 'type', 'SINGLE_PROP') or 'SINGLE_PROP'), 'targets': []}
            for target in list(getattr(var, 'targets', []) or [])[:2]:
                tid = getattr(target, 'id', None)
                t = {'id': _short(getattr(tid, 'name', None), 128), 'idType': str(getattr(target, 'id_type', '') or ''),
                     'dataPath': _short(getattr(target, 'data_path', '') or '', 160)}
                if v['type'] == 'TRANSFORMS':
                    t['transform'] = str(getattr(target, 'transform_type', '') or '')
                    t['space'] = str(getattr(target, 'transform_space', '') or '')
                if v['type'] == 'SINGLE_PROP' and tid is not None and t['dataPath']:
                    value = _resolve(tid, target.data_path)
                    if value is not None:
                        t['valueNow'] = value
                v['targets'].append(t)
            entry['vars'].append(v)
        out.append(entry)
    return out


def _channels(animation, samples):
    curves = _fcurve_list(animation)
    if curves is None:
        return None
    out = []
    for fc in curves[:ANALYZE_CHANNELS]:
        keys = list(getattr(fc, 'keyframe_points', []) or [])
        entry = {'prop': _short(fc.data_path, 160), 'index': int(getattr(fc, 'array_index', 0) or 0), 'keys': len(keys),
                 'interp': sorted({str(getattr(k, 'interpolation', '')) for k in keys})[:6]}
        if list(getattr(fc, 'modifiers', []) or []):
            entry['curveModifiers'] = [str(getattr(m, 'type', '')) for m in fc.modifiers][:6]
        try:
            start, end = fc.range()
            start, end = float(start), float(end)
        except Exception:  # noqa: BLE001 - no keys
            start = end = None
        if start is not None:
            entry['range'] = [_par_value(start), _par_value(end)]
            n = 1 if end <= start else max(2, samples)
            frames = [start + (end - start) * i / (n - 1) for i in range(n)] if n > 1 else [start]
            try:
                entry['samples'] = [[_par_value(round(f, 4)), _par_value(float(fc.evaluate(f)))] for f in frames]  # FCurve.evaluate: read-only
            except Exception:  # noqa: BLE001 - say we could not sample, keep the keys
                entry['samples'] = None
        out.append(entry)
    return out


def _mesh_size(data):
    try:
        return {'verts': len(data.vertices), 'faces': len(data.polygons)}
    except Exception:  # noqa: BLE001 - not a mesh
        return None


def _modifier_entry(obj, mod, paths, trees):
    mpath = paths['mod'].get((obj.name, mod.name))
    entry = {'name': _short(mod.name, 64), 'type': str(mod.type), 'path': mpath,
             'viewport': bool(getattr(mod, 'show_viewport', True)), 'render': bool(getattr(mod, 'show_render', True))}
    props = _rna_props(mod, {'rna_type', 'name', 'type', 'show_viewport', 'show_render', 'show_in_editmode', 'show_on_cage', 'show_expanded',
                             'is_active', 'is_override_data', 'use_apply_on_spline', 'persistent_uid', 'execution_time', 'use_pin_to_last'})
    if props:
        entry['props'] = props
    if mod.type == 'NODES':
        group, inputs = _gn_inputs(mod)
        entry['group'] = group
        # identifier -> which socket of the group's Group Input node it is (the node tree's links use identifiers)
        sockets = {}
        for item in _interface(mod.node_group) if getattr(mod, 'node_group', None) is not None else []:
            if item['inOut'] == 'INPUT':
                sockets[item['name']] = item['id']
        entry['inputs'] = [dict(e, id=sockets.get(e['input'])) for e in inputs]
        if getattr(mod, 'node_group', None) is not None:
            trees.setdefault(mod.node_group.name, (mod.node_group, []))[1].append('%s/%s' % (obj.name[:60], mod.name[:60]))
    if mod.type in PHYSICS:
        cache = getattr(mod, 'point_cache', None)
        entry['state'] = {'kind': str(mod.type)}
        if cache is not None:
            entry['state'].update(baked=bool(getattr(cache, 'is_baked', False)), disk=bool(getattr(cache, 'use_disk_cache', False)))
    return entry


def analyze_blend(data, scene, depsgraph, paths, opts=None):
    '''The read-only source analysis (module level so it is testable without a connection). data = bpy.data, paths as pick_paths.'''
    import os
    opts = opts if isinstance(opts, dict) else {}
    only = opts.get('only') if isinstance(opts.get('only'), dict) else {}
    want_objects = set(x for x in only.get('objects', []) if isinstance(x, str)) if isinstance(only.get('objects'), list) else None
    want_trees = set(x for x in only.get('trees', []) if isinstance(x, str)) if isinstance(only.get('trees'), list) else None
    samples = opts.get('samples')
    samples = samples if isinstance(samples, int) and not isinstance(samples, bool) and 1 <= samples <= 256 else ANALYZE_SAMPLES
    unsupported = []
    filepath = str(getattr(data, 'filepath', '') or '')
    file_info = {'path': filepath[:512], 'saved': bool(getattr(data, 'is_saved', bool(filepath))), 'dirty': bool(getattr(data, 'is_dirty', False))}
    version = getattr(data, 'version', None)
    if version is not None:
        try:
            file_info['version'] = [int(x) for x in version][:3]
        except (TypeError, ValueError):
            pass
    if filepath:
        try:
            st = os.stat(filepath)
            file_info['size'], file_info['mtime'] = int(st.st_size), round(float(st.st_mtime), 3)
        except OSError:
            file_info['missing'] = True
    render = getattr(scene, 'render', None)
    fps = getattr(render, 'fps', None)
    base = getattr(render, 'fps_base', 1.0) or 1.0
    reply = {'v': 1, 'kind': 'blend', 'adapter': ANALYZE_VERSION, 'readOnly': True,
             'app': {'name': 'blender', 'version': _short(getattr(getattr(bpy, 'app', None), 'version_string', None), 32)},
             'file': file_info,
             'scene': {'name': _short(scene.name, 64), 'frame': getattr(scene, 'frame_current', 0), 'start': getattr(scene, 'frame_start', None),
                       'end': getattr(scene, 'frame_end', None), 'fps': _par_value(float(fps) / float(base)) if isinstance(fps, (int, float)) else None,
                       'engine': _short(getattr(render, 'engine', None), 32)},
             'objects': [], 'trees': [], 'materials': [], 'collections': [], 'libraries': [], 'images': [], 'unsupported': unsupported, 'limits': {}}
    # instances per maker (Geometry Nodes, particles, collection instances), counted once from the evaluated scene
    instances, seen = {}, 0
    try:
        for inst in depsgraph.object_instances:
            seen += 1
            if seen > PICK_INSTANCES:
                reply['limits']['instances'] = PICK_INSTANCES
                break
            if getattr(inst, 'is_instance', False):
                host = _instancer(inst)
                key = getattr(host, 'name', None)
                if key:
                    instances[key] = instances.get(key, 0) + 1
    except Exception:  # noqa: BLE001 - no evaluated scene: say so, the structure is still read
        unsupported.append({'code': 'no-depsgraph'})
    trees, materials = {}, {}
    objects = list(scene.objects)
    if len(objects) > ANALYZE_OBJECTS:
        reply['limits']['objects'] = len(objects)
    for obj in objects[:ANALYZE_OBJECTS]:
        if want_objects is not None and obj.name not in want_objects:
            continue
        entry = {'name': _short(obj.name, 128), 'path': paths['obj'].get(obj.name), 'type': str(obj.type),
                 'data': _short(getattr(getattr(obj, 'data', None), 'name', None), 64),
                 'parent': _short(getattr(getattr(obj, 'parent', None), 'name', None), 128)}
        lib = getattr(obj, 'library', None) or getattr(getattr(obj, 'data', None), 'library', None)
        if lib is not None:
            entry['library'] = _short(getattr(lib, 'name', ''), 64)
            unsupported.append({'code': 'linked-data', 'object': entry['name'], 'library': entry['library']})
        if getattr(obj, 'override_library', None) is not None:
            entry['override'] = True
        cols = [c.name for c in list(getattr(obj, 'users_collection', []) or [])][:8]
        if cols:
            entry['collections'] = [_short(c, 64) for c in cols]
        ic = getattr(obj, 'instance_collection', None)
        if ic is not None:
            entry['instanceCollection'] = _short(ic.name, 64)
        entry['modifiers'] = [_modifier_entry(obj, m, paths, trees) for m in list(getattr(obj, 'modifiers', []) or [])[:16]]
        entry['drivers'] = _drivers(obj)
        channels = _channels(getattr(obj, 'animation_data', None), samples)
        if channels is not None:
            entry['channels'] = channels
        entry['constraints'] = [{'name': _short(c.name, 64), 'type': str(getattr(c, 'type', '')), 'target': _short(getattr(getattr(c, 'target', None), 'name', None), 128)}
                                for c in list(getattr(obj, 'constraints', []) or [])[:8]]
        slots = []
        for slot in list(getattr(obj, 'material_slots', []) or [])[:8]:
            mat = getattr(slot, 'material', None)
            if mat is not None:
                slots.append(_short(mat.name, 64))
                materials.setdefault(mat.name, (mat, []))[1].append(obj.name[:60])
        if slots:
            entry['materials'] = slots
        if str(obj.type) == 'MESH':
            original = _mesh_size(getattr(obj, 'data', None))
            try:
                evaluated = _mesh_size(obj.evaluated_get(depsgraph).data)
            except Exception:  # noqa: BLE001 - not evaluated (hidden, no depsgraph)
                evaluated = None
            if original or evaluated:
                entry['mesh'] = {'original': original, 'evaluated': evaluated, 'frame': getattr(scene, 'frame_current', 0)}
        if obj.name in instances:
            entry['instances'] = instances[obj.name]
        reply['objects'].append(entry)
    # nested groups: a tree used inside a used tree is read as well (bounded)
    queue = list(trees.items())
    while queue and len(trees) < ANALYZE_TREES:
        name, (tree, _users) = queue.pop(0)
        for node in list(getattr(tree, 'nodes', []) or [])[:ANALYZE_NODES]:
            inner = getattr(node, 'node_tree', None)
            if inner is not None and inner.name not in trees and len(trees) < ANALYZE_TREES:
                trees[inner.name] = (inner, ['group:' + name[:60]])
                queue.append((inner.name, trees[inner.name]))
    for name, (mat, users) in list(materials.items())[:ANALYZE_IDS]:
        tree = getattr(mat, 'node_tree', None) if getattr(mat, 'use_nodes', True) else None
        reply['materials'].append({'name': _short(name, 64), 'users': users[:16], 'tree': _short(getattr(tree, 'name', None), 64) if tree is not None else None,
                                   **({'library': _short(mat.library.name, 64)} if getattr(mat, 'library', None) is not None else {})})
        if tree is not None and len(trees) < ANALYZE_TREES:
            trees.setdefault('material:' + name, (tree, ['material:' + name[:60]]))
    for name, (tree, users) in list(trees.items())[:ANALYZE_TREES]:
        if want_trees is not None and getattr(tree, 'name', name) not in want_trees and name not in want_trees:
            continue
        entry, bad = _tree_entry(tree, users)
        entry['key'] = _short(name, 72)
        entry['drivers'] = _drivers(tree)
        reply['trees'].append(entry)
        unsupported.extend(bad[:16])
    for col in list(getattr(data, 'collections', {}).values() if hasattr(getattr(data, 'collections', None), 'values') else getattr(data, 'collections', []) or [])[:ANALYZE_IDS]:
        reply['collections'].append({'name': _short(col.name, 64), 'children': [_short(c.name, 64) for c in list(getattr(col, 'children', []) or [])][:32],
                                     'objects': [_short(o.name, 64) for o in list(getattr(col, 'objects', []) or [])][:64],
                                     **({'library': _short(col.library.name, 64)} if getattr(col, 'library', None) is not None else {})})
    for lib in list(getattr(data, 'libraries', []) or [])[:ANALYZE_IDS]:
        found = _found(getattr(lib, 'filepath', ''))
        reply['libraries'].append({'name': _short(lib.name, 64), 'path': _short(getattr(lib, 'filepath', ''), 512), 'found': found})
        if not found:
            unsupported.append({'code': 'library-missing', 'library': _short(lib.name, 64)})
    for img in list(getattr(data, 'images', []) or [])[:ANALYZE_IDS]:
        source = str(getattr(img, 'source', 'FILE') or 'FILE')
        packed = getattr(img, 'packed_file', None) is not None
        entry = {'name': _short(img.name, 64), 'source': source, 'path': _short(getattr(img, 'filepath', '') or '', 512), 'packed': packed}
        if source in ('FILE', 'SEQUENCE', 'MOVIE', 'TILED') and not packed:
            entry['found'] = _found(getattr(img, 'filepath', ''))
            if not entry['found']:
                unsupported.append({'code': 'image-missing', 'image': entry['name']})
        if getattr(img, 'library', None) is not None:
            entry['library'] = _short(img.library.name, 64)
        reply['images'].append(entry)
    return _fit_analysis(reply)


def _fit_analysis(reply):
    '''Keep the answer under ANALYZE_MAX_BYTES: drop the least structural parts first and SAY what was dropped (never silently).'''
    def size():
        return len(json.dumps(reply, separators=(',', ':')).encode('utf-8'))
    trimmed = []
    steps = [
        ('samples', lambda: [c.__setitem__('samples', None) for o in reply['objects'] for c in o.get('channels') or []]),
        ('node-props', lambda: [n.pop('props', None) for t in reply['trees'] for n in t['nodes']]),
        ('unlinked-values', lambda: [s.pop('value', None) for t in reply['trees'] for n in t['nodes'] for s in n['inputs'] if not s.get('linked')]),
        ('collections', lambda: reply.__setitem__('collections', [])),
        ('trees', lambda: reply.__setitem__('trees', reply['trees'][:8])),
        ('objects', lambda: reply.__setitem__('objects', reply['objects'][:30])),
    ]
    for name, step in steps:
        if size() <= ANALYZE_MAX_BYTES:
            break
        step()
        trimmed.append(name)
    if trimmed:
        reply['limits']['trimmed'] = trimmed  # the app can ask again with "only" for the parts it needs in full
    if size() > ANALYZE_MAX_BYTES:
        return {'v': 1, 'kind': 'blend', 'adapter': ANALYZE_VERSION, 'readOnly': True, 'unknown': {'code': 'too-big', 'bytes': size()}}
    return reply


def _free_quietly(offscreen):
    '''Free a GPU offscreen that may already be invalid (scene removed, context lost): never raises.'''
    try:
        offscreen.free()
    except Exception:  # noqa: BLE001 - already invalid; the next picture makes a new one
        pass


class Breaker:
    """PK-02 / DEF-02: a path (drawing, drawing from the timer, structure) that failed pauses and then tries again.
    Before, one failure switched it off for good — during an MCP build (scene removed and made again, render engine and
    shading switched) one bad draw left the app without a picture until Blender was restarted. Now: wait 0.5 s, 1 s, 2 s,
    4 s, then every 5 s; the first failure of a streak is printed once, and the exact reason stays readable (status())."""
    BASE, CAP = 0.5, 5.0

    def __init__(self, label):
        self.label, self.fails, self.total, self.retry_at, self.error, self.recovered = label, 0, 0, 0.0, '', 0

    def paused(self, now):
        return self.fails > 0 and now < self.retry_at

    def trip(self, error, now, wait=None):
        """Returns True for the first failure of a streak (print it then, not on every retry)."""
        self.fails += 1
        self.total += 1
        self.error = error if isinstance(error, str) else repr(error)[:300]
        # min() on the exponent, not only on the result: after ~1025 failures in a row 2 ** (fails - 1) no longer fits a float
        # and this line itself raised OverflowError — inside the timer's last guard, so Blender dropped the bridge timer
        # (real-app 2026-11-09: picture work failed every tick for hours, fails reached 2626, requests went unanswered).
        self.retry_at = now + (wait if wait is not None else min(self.CAP, self.BASE * 2 ** min(self.fails - 1, 16)))
        return self.fails == 1

    def ok(self):
        if self.fails:
            self.recovered += 1
            fails, self.fails, self.retry_at = self.fails, 0, 0.0  # reset first: nothing below may keep the streak alive
            print('CW bridge: %s works again after %d failure(s) (%s)' % (self.label, fails, self.error[:120]), flush=True)
        self.fails, self.retry_at = 0, 0.0

    def reset(self):
        self.fails, self.retry_at = 0, 0.0

    def report(self, now):
        return {'fails': self.fails, 'total': self.total, 'recovered': self.recovered, 'error': self.error[:200],
                'paused': self.paused(now), 'retry_in': round(max(0.0, self.retry_at - now), 2) if self.fails else 0.0}


class PictureSender:
    '''Sends the first 3D viewport to the app. Lives inside a draw handler; never blocks Blender.'''

    def __init__(self):
        self.sock = None
        self.connected = False
        self.pending = b''
        self.next_try = 0.0
        self.last = 0.0
        self.offscreen = None
        self.size = (0, 0)
        self.handle = None
        self.draw_breaker = Breaker('picture')
        self.structure_breaker = Breaker('structure')
        self.timer_breaker = Breaker('drawing from the timer')
        # PK-02: what the app needs to tell "Blender runs / connected / frames made / frames shown" apart (never one badge)
        self.session = 0          # +1 on every new connection (hello renegotiated)
        self.frames_sent = 0      # in this session
        self.frames_drawn = 0     # in this session, also the ones not sent (black timer pictures)
        self.last_sent_at = 0.0
        self.scene_key = None
        self.scene_changes = 0
        self.next_structure = 0.0
        self.last_structure = None
        self.index = {}  # latest snapshot: path -> what it is (for edits from the app)
        self.inbuf = b''
        self.acks = []  # EXT-ACK-01 answers waiting to go out
        self.refused_at = {}
        self.last_nudge = 0.0
        self.next_timer_try = 0.0
        self.timer_offscreen = None
        self.timer_size = (0, 0)
        self.timer_black = 0
        self.last_handler = 0.0
        # PK-02 file open: how many .blend files were opened while this bridge ran; until the new file's structure has
        # been built, commands that name things of the old file (values, plugs, versions) are refused, never applied to
        # a same-named thing of the new file.
        self.file_loads = 0
        self.old_file_paths = False
        # PK-02 §16.1-7: why the timer path could not draw the last time it tried (e.g. a minimized window has a 0 px
        # 3D view), so the app can say "minimized: the picture pauses" instead of "cause unknown". '' = nothing to say.
        self.timer_idle = ''
        # PK-06: the frames the app may click on (bounded), writes applied since (a pick says when shapes may differ), and a
        # counter of changes to the structure other than places (modifier values, custom properties, drivers).
        self.frame_memory = FrameMemory()
        self.edit_count = 0
        self.shape_rev = 0
        self.last_shape = None

    # Old names, kept for readers and tests: True while that path is paused after a failure (it tries again by itself).
    @property
    def failed(self):
        return self.draw_breaker.paused(time.monotonic())

    @failed.setter
    def failed(self, value):
        self.draw_breaker.trip('paused by the caller', time.monotonic()) if value else self.draw_breaker.reset()

    @property
    def timer_failed(self):
        return self.timer_breaker.paused(time.monotonic())

    @timer_failed.setter
    def timer_failed(self, value):
        self.timer_breaker.trip('paused by the caller', time.monotonic()) if value else self.timer_breaker.reset()

    @property
    def failed_structure(self):
        return self.structure_breaker.paused(time.monotonic())

    def install(self):
        self.handle = bpy.types.SpaceView3D.draw_handler_add(self.draw, (), 'WINDOW', 'POST_PIXEL')

    def free_offscreens(self):
        '''GPU offscreens can be stale after a failure or a scene change: free both; the next picture makes new ones.
        Never raises (an already invalid offscreen must not stop the timer or keep a Breaker from pausing).'''
        if self.offscreen is not None:
            _free_quietly(self.offscreen)
            self.offscreen, self.size = None, (0, 0)
        self.free_timer_offscreen()

    def reset_picture(self, now):
        '''PK-02: the app asks for this when no new frame came after a build. Idempotent: same result however often.'''
        for b in (self.draw_breaker, self.timer_breaker, self.structure_breaker):
            b.reset()
        self.free_offscreens()
        self.timer_black, self.last, self.next_timer_try, self.next_structure, self.last_structure = 0, 0.0, 0.0, 0.0, None
        self.scene_key = None
        self.last_nudge = 0.0
        self.keep_drawing()

    def status(self, now):
        scene = getattr(bpy.context, 'scene', None)
        return {'session': self.session, 'connected': bool(self.connected), 'framesSent': self.frames_sent, 'framesDrawn': self.frames_drawn,
                'lastFrameAge': round(now - self.last_sent_at, 2) if self.last_sent_at else None,
                'sinceBlenderDrew': round(now - self.last_handler, 2) if self.last_handler else None,
                'scene': str(getattr(scene, 'name', ''))[:64], 'sceneChanges': self.scene_changes,
                'picture': self.draw_breaker.report(now), 'timer': self.timer_breaker.report(now), 'structure': self.structure_breaker.report(now),
                'timerIdle': self.timer_idle, 'fileLoads': self.file_loads, 'file': _file_label(),
                'mcp': bool(getattr(self, 'mcp_started', False))}

    def file_changed(self):
        '''PK-02: another .blend was opened (or File > New). Everything that pointed into the old file is dropped —
        offscreens, the scene key, the path index used for edits, the last structure — and the picture paths try again
        at once. The connection, its session and its frame counters go on: the app sees the same session continue with
        the new file's pictures and gets the new file's structure right away.'''
        self.file_loads += 1
        self.free_offscreens()
        for b in (self.draw_breaker, self.timer_breaker, self.structure_breaker):
            b.reset()
        self.index, self.old_file_paths = {}, True
        self.frame_memory.forget('file', self.frames_sent)  # PK-06: a frame of the old file is not a picture of this one
        self.scene_key, self.next_structure, self.last_structure = None, 0.0, None
        self.timer_black, self.last, self.next_timer_try, self.last_nudge, self.timer_idle = 0, 0.0, 0.0, 0.0, ''
        self.keep_drawing()

    def check_scene(self):
        '''A scene removed and made again (MCP build), or switched by hand: old offscreens and the structure belong to the
        old one — start fresh for the new one (handles are looked up again on every draw).'''
        scene = getattr(bpy.context, 'scene', None)
        if scene is None:
            return
        pointer = getattr(scene, 'as_pointer', None)
        key = (pointer() if callable(pointer) else id(scene), getattr(scene, 'name', ''))
        if self.scene_key is not None and key != self.scene_key:
            if key[0] != self.scene_key[0]:  # PK-06: another scene (a rename keeps the frames — the pick says it was renamed)
                self.frame_memory.forget('scene', self.frames_sent)
            self.scene_changes += 1
            self.free_offscreens()
            self.next_structure, self.last_structure = 0.0, None
        self.scene_key = key

    def drop(self):
        try:
            if self.sock is not None:
                self.sock.close()
        except OSError:
            pass
        self.sock, self.connected, self.pending, self.inbuf = None, False, b'', b''
        self.frames_sent, self.frames_drawn, self.last_sent_at = 0, 0, 0.0
        self.frame_memory.clear()  # PK-06: frame numbers start again on the next connection
        self.last_structure = None  # a new connection gets the structure again
        if getattr(self, 'mcp_started', False):  # BACKGROUND-BUILD-01: MCP는 앱이 켤 때만 — 앱이 떠나면 끔
            mcp_server('stop')
            self.mcp_started = False

    def close(self):
        self.drop()
        if self.handle is not None:
            bpy.types.SpaceView3D.draw_handler_remove(self.handle, 'WINDOW')
            self.handle = None
        self.free_offscreens()

    def ready(self, now):
        '''True when connected and nothing is still waiting to go out.'''
        if self.sock is None:
            if now < self.next_try:
                return False
            self.next_try = now + 1.0
            self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            self.sock.setblocking(False)
            self.sock.connect_ex((HOST, PICTURE_PORT))
            return False
        if not self.connected:
            # Windows reports a refused connection in the exception set, never as writable: look there too and
            # drop a connection that is still not up after 3 s (same bug found in a real TouchDesigner).
            _, writable, failed = select.select([], [self.sock], [self.sock], 0)
            if failed or (not writable and now - self.next_try > 2.0):
                self.drop()
                return False
            if not writable:
                return False
            if self.sock.getsockopt(socket.SOL_SOCKET, socket.SO_ERROR) != 0:
                self.drop()
                return False
            self.connected = True
            self.session += 1
            self.pending = _cw_hello() + self.pending  # 연결 인사가 맨 먼저(앱이 맞는 비밀 값일 때만 받음)
        try:
            if self.pending:
                sent = self.sock.send(self.pending)
                self.pending = self.pending[sent:]
        except (BlockingIOError, InterruptedError):
            return False
        except OSError:
            self.drop()
            return False
        return not self.pending

    def send_frame(self, width, height, rgba):
        self.frames_sent += 1
        self.last_sent_at = time.monotonic()
        body = struct.pack('>HH', width, height) + rgba
        message = b'CWR1' + struct.pack('>I', len(body)) + body
        try:
            sent = self.sock.send(message)
            self.pending = message[sent:]
        except (BlockingIOError, InterruptedError):
            self.pending = message
        except OSError:
            self.drop()

    def draw(self):
        '''Draw handler: a failure switches the picture off and is reported once (never every redraw).'''
        now = time.monotonic()
        self.last_handler = now  # Blender itself is drawing: the timer path stays quiet
        if self.draw_breaker.paused(now):
            return
        try:
            if self.capture():
                self.draw_breaker.ok()
        except Exception as error:  # noqa: BLE001 - must never break Blender's own drawing
            # PK-02: pause and try again — and keep the connection (before: drop() also closed the link and stopped MCP mid-build).
            # Pause FIRST, then free: the pause holds even if freeing a broken offscreen misbehaves.
            first = self.draw_breaker.trip(error, now)
            self.free_offscreens()
            if first:
                print('CW bridge: picture paused in this Blender, trying again by itself: ' + repr(error)[:300], flush=True)

    def draw_view(self, context, region, view, offscreen=None):
        '''Blender changed draw_view3d's signature between versions (found in a real Blender, 2026-11-06:
        "takes exactly 6 positional arguments (7 given)"). Older builds take do_color_management as the 7th
        argument; newer ones take only the first six. Try each form once, then keep the one that works.'''
        target = offscreen if offscreen is not None else self.offscreen
        args = (context.scene, context.view_layer, context.space_data, region, view.view_matrix, view.window_matrix)
        forms = [lambda: target.draw_view3d(*args, True),
                 lambda: target.draw_view3d(*args, do_color_management=True),
                 lambda: target.draw_view3d(*args)]
        start = getattr(self, 'draw_form', None)
        for index in ([start] if start is not None else range(len(forms))):
            try:
                forms[index]()
                self.draw_form = index
                return
            except TypeError:
                if start is not None or index == len(forms) - 1:
                    raise

    def capture_from_timer(self, now):
        '''The draw handler only runs while Blender actually draws the 3D view. A covered or minimized Blender window
        stops drawing, so the picture stopped too (real-app 2026-11-06: "TD in front -> Blender cut off, bring it back ->
        it appears"). When no frame was drawn for a moment, draw the first 3D view from this timer instead.
        ASSUMPTION (no Blender in the cloud sandbox): gpu offscreen drawing works from a timer under temp_override.
        Any failure here only switches this timer path off (the normal draw handler stays); it is reported once.'''
        # Only while Blender's own drawing has stopped (covered/minimized) for a moment; then at the full picture rate
        # (real-app 2026-11-07: waiting 0.3 s after every frame, also our own, gave only 3 pictures a second).
        if self.draw_breaker.paused(now) or self.timer_breaker.paused(now) or now - self.last_handler < 0.3 or now < self.next_timer_try:
            return
        self.next_timer_try = now + 1.0 / PICTURE_FPS
        manager = getattr(bpy.context, 'window_manager', None)
        try:
            for window in (manager.windows if manager is not None else []):
                for area in window.screen.areas:
                    if area.type != 'VIEW_3D':
                        continue
                    space = area.spaces.active
                    region = next((r for r in area.regions if r.type == 'WINDOW'), None)
                    if region is None or getattr(space, 'region_3d', None) is None:
                        continue
                    with bpy.context.temp_override(window=window, area=area, region=region, space_data=space):
                        if self.capture(timer=True):
                            self.timer_breaker.ok()
                    return
            if self.connected:
                self.timer_idle = 'no 3D view is open in any Blender window'
        except Exception as error:  # noqa: BLE001 - must never break Blender's timer
            first = self.timer_breaker.trip(error, now)  # pause first (see draw)
            self.free_timer_offscreen()
            if first:
                print('CW bridge: drawing from the timer paused in this Blender, trying again by itself: ' + repr(error)[:300], flush=True)

    def capture(self, timer=False):
        '''timer=True: drawn from the timer (covered window). It gets its OWN offscreen: in a real Blender 5.2
        (2026-11-07) an offscreen first used from the timer gave black pictures for good, also to the normal draw
        handler, until it was freed. A timer picture that is black is never sent; three in a row switch the timer
        path off (reported once) and the normal path keeps working.'''
        now = time.monotonic()
        # FPS-QUANT (as in TD, real-app 2026-11-07): Blender draws at its own frame times, so a strict 1/15 s gap was
        # often missed by a fraction of a millisecond and the picture waited a whole extra frame. 15% early is allowed.
        if now - self.last < 0.85 / PICTURE_FPS:
            return False  # also keeps only the first 3D view per frame
        if not self.ready(now):
            return False
        self.check_scene()
        context = bpy.context
        region, view = context.region, context.region_data
        if region is None or view is None or region.width < 16 or region.height < 16:
            if timer:  # §16.1-7: say why instead of staying silent (a minimized Blender window has a 0 px 3D view)
                self.timer_idle = 'the 3D view is %sx%s px - Blender window minimized?' % (getattr(region, 'width', '?'), getattr(region, 'height', '?'))
            return False
        import gpu
        width = PICTURE_WIDTH
        height = max(16, min(1280, round(width * region.height / region.width)))
        key = 'timer_offscreen' if timer else 'offscreen'
        size_key = 'timer_size' if timer else 'size'
        if getattr(self, size_key) != (width, height) or getattr(self, key) is None:
            if getattr(self, key) is not None:
                _free_quietly(getattr(self, key))
            setattr(self, key, None)  # if making the new one fails, no freed offscreen is left behind to use
            setattr(self, key, gpu.types.GPUOffScreen(width, height))
            setattr(self, size_key, (width, height))
        offscreen = getattr(self, key)
        self.last = now
        self.draw_view(context, region, view, offscreen)
        rgba = rgba_bytes(offscreen.texture_color.read(), width * height)
        self.frames_drawn += 1
        if timer and is_black(rgba):
            self.timer_black += 1
            if self.timer_black >= 3:
                self.timer_black = 0
                self.free_timer_offscreen()
                # long wait (it tried 3 times): a minimized Blender may stay black; try again every 5 s, not for good
                if self.timer_breaker.trip('the timer gives an empty (black) picture — Blender window covered or minimized?', now, wait=Breaker.CAP):
                    print('CW bridge: drawing from the timer gives an empty picture in this Blender; while the Blender '
                          'window is covered the picture pauses (it comes back when the window is shown).', flush=True)
            return False
        if timer:
            self.timer_black = 0
        self.timer_idle = ''
        self.send_frame(width, height, rgba)
        self.remember_frame(context, view, width, height, now)
        return True

    def remember_frame(self, context, view, width, height, now):
        '''PK-06: keep what a later pick on this frame needs. Never stops the picture (a failure is said once, then by pick).'''
        if not self.connected:
            return  # the send failed and dropped the connection: there is no frame for the app to click
        try:
            self.frame_memory.remember(frame_record(self.frames_sent, context, view, width, height, now, self.file_loads, self.edit_count, self.shape_rev))
            self.frame_memory.error = ''
        except Exception as error:  # noqa: BLE001 - picking is optional; the picture goes on
            if not self.frame_memory.error:
                print('CW bridge: could not remember the frame for picking: ' + repr(error)[:300], flush=True)
            self.frame_memory.error = repr(error)[:300]

    def pick_paths(self, scene):
        '''Structure paths for names, made now from the scene (read-only, the same function as the snapshot, so they are the
        paths of the structure the app gets). When they differ from the last structure sent (objects added or renamed since,
        or right after another file was opened — PK-02's gap, when the app still has none), the structure goes out at once
        and the answer says so — never paths of the old file.'''
        index = {}
        blender_snapshot(scene, index)
        fresh = self.old_file_paths or index != self.index
        if fresh:
            self.next_structure = 0.0
        paths = {'obj': {}, 'mod': {}}
        for path, where in index.items():
            if where[0] == 'obj':
                paths['obj'].setdefault(where[1], path)
            else:
                paths['mod'].setdefault((where[1], where[2]), path)
        return paths, fresh

    def pick(self, request, now):
        '''PK-06 read-only pick on a frame the app shows. Returns the ack data (see the PK-06 block above).'''
        frame_id, u, v = request.get('frameId'), request.get('u'), request.get('v')
        number = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)
        if not (isinstance(frame_id, int) and not isinstance(frame_id, bool) and frame_id >= 1 and number(u) and number(v) and 0 <= u < 1 and 0 <= v < 1):
            return {'v': 1, 'readOnly': True, 'unknown': {'code': 'bad-request'}}
        rec, why = self.frame_memory.find(frame_id)
        if rec is None:
            return {'v': 1, 'frameId': frame_id, 'readOnly': True, 'unknown': why}
        scene = getattr(bpy.context, 'scene', None)
        if scene is None or _scene_pointer(scene) != rec['scene']:
            return {'v': 1, 'frameId': frame_id, 'readOnly': True, 'unknown': {'code': 'scene', 'then': rec['scene_name'][:64], 'now': str(getattr(scene, 'name', ''))[:64]}}
        if rec['file_loads'] != self.file_loads:
            return {'v': 1, 'frameId': frame_id, 'readOnly': True, 'unknown': {'code': 'file'}}
        getter = getattr(bpy.context, 'evaluated_depsgraph_get', None)
        if getter is None:
            return {'v': 1, 'frameId': frame_id, 'readOnly': True, 'unknown': {'code': 'no-depsgraph'}}
        paths, fresh = self.pick_paths(scene)
        reply = pick_in_frame(rec, float(u), float(v), scene, getter(), paths, self.edit_count, self.shape_rev, now)
        if fresh:
            reply['notes'].append({'code': 'paths-fresh'})
        return reply

    def analyze(self, request):
        '''PK-16 read-only source analysis of the file open in this Blender. Returns the ack data.'''
        scene = getattr(bpy.context, 'scene', None)
        if scene is None:
            return {'v': 1, 'kind': 'blend', 'readOnly': True, 'unknown': {'code': 'scene'}}
        getter = getattr(bpy.context, 'evaluated_depsgraph_get', None)
        if getter is None:
            return {'v': 1, 'kind': 'blend', 'readOnly': True, 'unknown': {'code': 'no-depsgraph'}}
        paths, fresh = self.pick_paths(scene)
        reply = analyze_blend(bpy.data, scene, getter(), paths, request)
        reply['fileLoads'] = self.file_loads
        if fresh:
            reply.setdefault('notes', []).append({'code': 'paths-fresh'})
        return reply

    def free_timer_offscreen(self):
        if self.timer_offscreen is not None:
            _free_quietly(self.timer_offscreen)  # review 2026-11-09: this had no try, unlike free_offscreens
            self.timer_offscreen = None
            self.timer_size = (0, 0)

    def send_structure(self, now):
        '''Once a second, when changed: the scene snapshot on the same connection ('CWS1' + length + JSON).'''
        if self.structure_breaker.paused(now) or now < self.next_structure:
            return
        # Do not wait for an empty socket: while the picture streams, the socket is almost never empty when the timer
        # looks, so the structure (and with it the app's view of every value) stopped updating (real-app 2026-11-07:
        # an undo was applied in Blender but the app kept showing the old value). Queue it after what is waiting.
        self.ready(now)
        if not self.connected:
            return
        self.next_structure = now + 1.0
        try:
            scene = getattr(bpy.context, 'scene', None) or bpy.data.scenes[0]
            index = {}
            body = json.dumps(blender_snapshot(scene, index), separators=(',', ':')).encode('utf-8')
            self.index, self.old_file_paths = index, False
        except Exception as error:  # noqa: BLE001 - optional feature: pause, keep the picture, try again
            if self.structure_breaker.trip(error, now):
                print('CW bridge: structure paused in this Blender, trying again by itself: ' + repr(error)[:300], flush=True)
            return
        self.structure_breaker.ok()
        self.count_shape_changes(body)
        if body == self.last_structure or len(body) > 2 * 1024 * 1024:
            return
        self.last_structure = body
        self.pending += b'CWS1' + struct.pack('>I', len(body)) + body  # after any partly sent picture: framing kept
        try:
            sent = self.sock.send(self.pending)
            self.pending = self.pending[sent:]
        except (BlockingIOError, InterruptedError):
            pass
        except OSError:
            self.drop()

    def count_shape_changes(self, body):
        '''PK-06: +1 when something other than places changed in the structure (modifier values, custom properties,
        drivers, objects): a pick on an older frame then says the shape may differ. Places are recorded per frame instead.'''
        try:
            ops = json.loads(body.decode('utf-8'))['ops']
            key = json.dumps([[o['path'], [p for p in o['pars'] if not TRANSFORM_PAR.fullmatch(str(p.get('name')))]] for o in ops], separators=(',', ':'))
        except (ValueError, KeyError, TypeError):
            return
        if self.last_shape is not None and key != self.last_shape:
            self.shape_rev += 1
        self.last_shape = key

    def read_commands(self):
        '''App -> Blender on the same connection ('CWC1' + uint32 length + JSON). Returns how many commands ran.'''
        ran = 0
        if not self.connected or self.sock is None:
            return ran
        try:
            readable, _, _ = select.select([self.sock], [], [], 0)
            if not readable:
                return ran
            chunk = self.sock.recv(65536)
        except (BlockingIOError, InterruptedError):
            return ran
        except OSError:
            self.drop()
            return ran
        if not chunk:
            self.drop()  # the app closed the connection
            return ran
        self.inbuf += chunk
        while len(self.inbuf) >= 8:
            if self.inbuf[:4] != b'CWC1' or struct.unpack('>I', self.inbuf[4:8])[0] > 262144:
                self.drop()
                return ran
            size = struct.unpack('>I', self.inbuf[4:8])[0]
            if len(self.inbuf) < 8 + size:
                break
            body, self.inbuf = self.inbuf[8:8 + size], self.inbuf[8 + size:]
            try:
                command = json.loads(body.decode('utf-8'))
            except ValueError:
                continue
            if not (isinstance(command, dict) and command.get('v') == 1):
                continue
            ran += 1
            result = self.run(command)
            if result is not None and result[0] and any(k in command for k in PICK_WRITES):
                self.edit_count += 1  # PK-06: a pick on a frame from before this write says the shape may differ
            if result is not None:
                self.answer(command, *result)
        if self.acks and self.sock is not None:
            # EXT-ACK-01: answers go after whatever is still waiting (keeps the message framing), then try to send
            self.pending += b''.join(self.acks)
            self.acks = []
            try:
                sent = self.sock.send(self.pending)
                self.pending = self.pending[sent:]
            except (BlockingIOError, InterruptedError):
                pass
            except OSError:
                self.drop()
        return ran

    def run(self, command):
        '''Apply one command. Returns (applied, detail) for commands that change Blender, None otherwise.'''
        def attempt(label, fn):
            try:
                return fn()
            except Exception as error:  # noqa: BLE001 - an odd request must not stop the bridge
                print('CW bridge: ' + label + ' refused: ' + repr(error)[:300], flush=True)
                return (False, label + ' refused: ' + str(error)[:180])
        if self.old_file_paths and any(k in command for k in ('plug', 'unplug', 'branch', 'unbranch', 'set')):
            # PK-02: the app's paths and names come from the file that was open before; never apply them to the new one
            return (False, 'Blender opened another file; the app has not received its structure yet - nothing was changed, try again')
        if isinstance(command.get('plug'), dict):
            def plug():
                report = apply_blender_plug(command['plug'])
                if report == 'already plugged':
                    return (False, 'this plug already exists')
                print('CW bridge: ' + report, flush=True)
                self.next_structure = 0.0
                return (True, '')
            return attempt('plug', plug)
        if 'unplug' in command:
            def unplug():
                if apply_blender_unplug(command['unplug']):
                    self.next_structure = 0.0
                    return (True, '')
                return (False, 'this plug no longer exists')
            return attempt('unplug', unplug)
        if isinstance(command.get('branch'), dict):
            def branch():
                report = apply_blender_branch(command['branch'])
                if report == 'already made':
                    return (False, 'this version already exists')
                print('CW bridge: ' + report, flush=True)
                self.next_structure = 0.0
                return (True, '')
            return attempt('start-again', branch)
        if 'unbranch' in command:
            def unbranch():
                if apply_blender_unbranch(command['unbranch']):
                    self.next_structure = 0.0
                    return (True, '')
                return (False, 'this version no longer exists')
            return attempt('start-again removal', unbranch)
        if command.get('picture') in ('status', 'reset'):
            # PK-02: the app asks after a build when no new frame came: 'reset' = idempotent restart of the picture paths,
            # 'status' = the four facts (runs / connected / frames made / frames sent) and each path's last error.
            # Wrapped like every other command: this runs inside Bridge.tick, and an exception there would make Blender
            # drop the timer (values, pictures, commands and structure would all stop).
            def picture():
                now = time.monotonic()
                if command['picture'] == 'reset':
                    self.reset_picture(now)
                return (True, '', self.status(now))
            return attempt('picture ' + command['picture'], picture)
        if isinstance(command.get('pick'), dict):
            # PK-06: read-only — answers which real object (and what made it) is at that point of that frame
            return attempt('pick', lambda: (True, '', self.pick(command['pick'], time.monotonic())))
        if isinstance(command.get('analyze'), dict):
            # PK-16: read-only — the open file's real generating structure (see the PK-16 block above)
            return attempt('analyze', lambda: (True, '', self.analyze(command['analyze'])))
        if command.get('mcp') in ('start', 'stop'):
            def mcp():
                done, detail = mcp_server(command['mcp'])
                if done:
                    self.mcp_started = command['mcp'] == 'start'
                return (done, detail)
            return attempt('mcp', mcp)
        if isinstance(command.get('set'), dict):
            def edit():
                try:
                    done = apply_blender_set(command['set'], self.index)
                except ChangedMeanwhile as changed:
                    return (False, 'changed in Blender since the app saw it (now %r); not overwritten' % (changed.args[0],))
                if done:
                    self.next_structure = 0.0  # show the new value in the app right away
                    return (True, '')
                self.report_refused(command['set'])
                return (False, 'not a plain value of the latest snapshot, driven by a driver, wrong type or outside its hard range')
            return attempt('value edit', edit)
        return None

    def report_refused(self, change):
        '''A refused live value (no ack waits for it) used to vanish without a trace: the app kept saying "sending".
        Say it once per value every 5 s in Blender's console, with the real number and the property's range.'''
        now = time.monotonic()
        key = (change.get('path'), change.get('par'))
        if now - self.refused_at.get(key, -99.0) < 5.0:
            return
        self.refused_at[key] = now
        print('CW bridge: value %r for %s.%s refused (not in the latest snapshot, driven, wrong type, or outside its range)'
              % (change.get('value'), change.get('path'), change.get('par')), flush=True)

    def answer(self, command, applied, detail, data=None):
        '''EXT-ACK-01: a command carrying "ack" gets 'CWK1' + {"v":1,"ack":id,"status":"applied"|"rejected","detail":text[,"data":{…}]}.'''
        ack = command.get('ack')
        if not isinstance(ack, str) or not re.fullmatch(r'[\w-]{1,64}', ack):
            return
        answer = {'v': 1, 'ack': ack, 'status': 'applied' if applied else 'rejected', 'detail': '' if applied else detail[:200]}
        if isinstance(data, dict):
            answer['data'] = data
        body = json.dumps(answer, separators=(',', ':')).encode('utf-8')
        self.acks.append(b'CWK1' + struct.pack('>I', len(body)) + body)

    def keep_drawing(self):
        '''Blender redraws only on change; while the app is connected, ask the 3D views to redraw.'''
        if not self.connected:
            # Connecting happens inside the draw handler, which only runs when the 3D view redraws. An idle Blender
            # never redraws, so after the app was restarted it would never reconnect until the mouse moved over the
            # view (found in a real Blender, 2026-11-06). While waiting, ask for a redraw once a second.
            now = time.monotonic()
            if self.draw_breaker.paused(now) or now - self.last_nudge < 1.0:
                return
            self.last_nudge = now
        # Timers have no window context (bpy.context.screen can be None), so walk every window's screen.
        manager = getattr(bpy.context, 'window_manager', None)
        for window in (manager.windows if manager is not None else []):
            for area in window.screen.areas:
                if area.type == 'VIEW_3D':
                    area.tag_redraw()


def persistent(fn):
    '''Mark a load handler so Blender keeps it when another .blend is opened (bpy.app.handlers.persistent; without it
    Blender removes the handler BEFORE load_post runs — that is why the autostart's old restart-on-load never ran).'''
    mark = getattr(bpy.app.handlers, 'persistent', None)
    return mark(fn) if mark is not None else fn


class Bridge:
    def __init__(self):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            self.sock.bind((HOST, PORT))
            self.sock.setblocking(False)
            self.probe = self.attach_probe()
        except BaseException:
            self.sock.close()
            raise
        self.picture = None  # PictureSender, interactive Blender only
        self.fast_until = 0.0  # Q-15: check often while values keep arriving
        self.next_redraw = 0.0  # redraw requests stay at TICK_SECONDS pace
        self.load_handler = None
        self.file_loads = 0
        self.serve_breaker = Breaker('serving requests in the timer')
        self.tick_breaker = Breaker('picture work in the timer')  # only to report once; the timer never stops for it

    def attach_probe(self):
        '''CW_Probe for the open file (PK-02): made only in a new unsaved file, reused when ours is there, absent in a saved
        file until the app sends a value. A foreign object named CW_Probe is reported and left alone; the picture and the
        structure still work (before, it stopped the whole bridge). Also sets the last known value (no spurious push).'''
        try:
            state = ensure_probe(allow_create=not saved_file())
        except BridgeError as err:
            print('CW bridge: ' + str(err) + ' (pictures and structure still work; values to CW_Probe are refused)', flush=True)
            state = 'foreign'
        obj = bpy.data.objects.get(PROBE_NAME) if state in ('made', 'reused') else None
        actual = obj.get(VALUE_KEY) if obj is not None else None
        self.last_known = float(actual) if is_unit(actual) else 0.0
        return state

    def watch_files(self):
        '''PK-02: keep serving when another .blend is opened (or File > New) — see the module docstring.'''
        if self.load_handler is not None:
            return

        def on_load(*_args):
            self.on_file_loaded()
        self.load_handler = persistent(on_load)
        bpy.app.handlers.load_post.append(self.load_handler)

    def on_file_loaded(self):
        '''Runs after Blender opened another file: re-register ourselves (Blender cleared driver_namespace), find or (only
        in a new unsaved file) make CW_Probe, and drop the picture's pointers into the old file. Same UDP port, same TCP
        connection: nothing is restarted, so nothing can collide with ourselves.'''
        if self.sock is None:
            return
        self.file_loads += 1
        bpy.app.driver_namespace['cw_bridge'] = self
        self.probe = self.attach_probe()
        if self.picture is not None:
            self.picture.file_changed()
        print('CW bridge: another file was opened (%s); still serving (CW_Probe: %s)' % (_file_label() or 'new file', self.probe), flush=True)

    def push_if_changed(self):
        '''Send cw_amount to the app if it changed inside Blender (not by our own set).
        Also keeps the cube scale in step when cw_amount was edited by hand.'''
        try:
            obj = get_probe()
        except BridgeError:
            return
        actual = obj.get(VALUE_KEY)
        if is_unit(actual) and float(actual) != self.last_known:
            value = float(actual)  # custom property edited directly
        else:
            from_scale = (obj.scale[0] - 0.5) / 2.0
            if abs(obj.scale[0] - (0.5 + 2.0 * self.last_known)) < 1e-6 or not is_unit(from_scale):
                return  # unchanged, or out of range: never clamp
            value = float(from_scale)  # scale dragged in the viewport
        self.last_known = value
        apply_value(obj, value)
        payload = json.dumps({'value': value}).encode('utf-8')
        try:
            self.sock.sendto(payload, (HOST, APP_LINK_PORT))
        except OSError:
            pass  # app not listening; UDP is best-effort

    def tick(self):
        '''Blender drops a timer for good when its function raises. Real-app 2026-11-09: this bridge's timer had died hours
        earlier (no traceback reached the app) — requests then sat unanswered in the socket ("result unknown" in the app,
        structure frozen) while the picture kept flowing from its draw handler. So nothing may escape: the whole tick is
        guarded, the reason stays readable (status() / tick_breaker), and the timer keeps running.'''
        try:
            return self._tick()
        except Exception as error:  # noqa: BLE001 - last guard for the whole timer
            now = time.monotonic()
            if self.serve_breaker.trip(error, now):
                print('CW bridge: the timer hit an error, the bridge keeps running: ' + repr(error)[:300], flush=True)
            return TICK_SECONDS

    def _tick(self):
        '''Serve up to 16 queued packets on the main thread; None stops the timer. Returns the next interval.'''
        if self.sock is None:
            return None
        now = time.monotonic()
        busy = False
        for _ in range(MAX_PACKETS_PER_TICK):
            try:
                data, addr = self.sock.recvfrom(MAX_PACKET + 1)
            except BlockingIOError:
                break
            except OSError:
                continue  # e.g. Windows ICMP reset or oversize datagram: drop it
            if addr[0] != HOST:
                continue
            busy = True
            applied = {}
            reply = json.dumps(handle_packet(data, applied)).encode('utf-8')
            if 'value' in applied:
                self.last_known = applied['value']
            try:
                self.sock.sendto(reply, addr)
            except OSError:
                pass  # requester gone; UDP is best-effort
            if applied.get('handover'):
                print('CW bridge: a newer Blender took over the connection; this one stopped (its scene is untouched).', flush=True)
                if bpy.app.driver_namespace.get('cw_bridge') is self:
                    bpy.app.driver_namespace.pop('cw_bridge', None)
                self.close()
                return None  # stops this timer
        self.push_if_changed()
        if self.picture is not None:
            try:
                busy = self.picture.read_commands() > 0 or busy
                self.picture.send_structure(now)
                self.picture.capture_from_timer(now)
                if now >= self.next_redraw:
                    self.next_redraw = now + TICK_SECONDS
                    self.picture.keep_drawing()
                self.tick_breaker.ok()
            except Exception as error:  # noqa: BLE001 - last guard: an exception here would make Blender drop this timer
                if self.tick_breaker.trip(error, now):
                    print('CW bridge: picture work in the timer failed, the bridge keeps running: ' + repr(error)[:300], flush=True)
        if busy:
            self.fast_until = now + FAST_FOR_SECONDS
        return FAST_TICK_SECONDS if now < self.fast_until else TICK_SECONDS

    def close(self):
        if self.picture is not None:
            self.picture.close()
            self.picture = None
        if self.sock is not None:
            self.sock.close()
            self.sock = None
        if self.load_handler is not None:  # a persistent handler would otherwise outlive this bridge (and pile up)
            if self.load_handler in bpy.app.handlers.load_post:
                bpy.app.handlers.load_post.remove(self.load_handler)
            self.load_handler = None
        atexit.unregister(self.close)  # each restart left one behind before (it kept the closed bridge alive)


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser(prog='blender_bridge.py')
    parser.add_argument('--headless-probe', action='store_true', help='serve for up to 120 s inside blender --background')
    return parser.parse_args(argv)


def fail(message):
    print('CW bridge ERROR: ' + message, file=sys.stderr, flush=True)
    if bpy.app.background:
        sys.exit(1)  # never sys.exit in the UI: it could close the user session


def ask_handover():
    '''Ask whatever bridge holds port 7402 to step aside. Returns 'yes' (it agreed), 'old' (an older bridge that
    does not know handover answered) or 'none' (no answer).'''
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.settimeout(0.25)
        probe.sendto(json.dumps({'requestId': 'handover', 'action': 'handover'}).encode('utf-8'), (HOST, PORT))
        reply = json.loads(probe.recvfrom(MAX_PACKET + 1)[0].decode('utf-8'))
        return 'yes' if isinstance(reply, dict) and reply.get('handover') is True else 'old'
    except (OSError, ValueError):
        return 'none'
    finally:
        probe.close()


class TakeOver:
    '''Interactive Blender only: port 7402 is busy (another Blender is open). The Blender the person opened last is
    the one they work in, so ask the other bridge to step aside and keep trying until the port is free (zero touch:
    closing the other Blender later is enough). Told once in the console, never a dialog.'''

    def __init__(self, start):
        self.start, self.tries, self.told = start, 0, None

    def __call__(self):
        try:
            self.start()
            return None
        except OSError:
            pass
        except BridgeError as err:
            return fail(str(err))
        self.tries += 1
        answer = ask_handover()
        if answer == 'old' and self.told != 'old':
            self.told = 'old'
            print('CW bridge: another Blender with an older bridge holds the connection. Close that Blender (or re-run '
                  'install_blender_autostart.py there); this one connects by itself as soon as it is closed.', flush=True)
        elif answer == 'none' and self.told is None and self.tries >= 3:
            self.told = 'none'
            print('CW bridge: port %d is busy (another program?). Still trying every 2 s.' % PORT, flush=True)
        return 0.3 if answer == 'yes' and self.tries < 10 else 2.0


def start_interactive():
    bridge = Bridge()
    print('READY', flush=True)
    bridge.picture = PictureSender()
    bridge.picture.install()
    atexit.register(bridge.close)
    bpy.app.driver_namespace['cw_bridge'] = bridge  # so the autostart can close it before starting a new one
    bridge.watch_files()
    # persistent: Blender would remove the timer when another .blend is opened (PK-02); it stops by itself on close
    bpy.app.timers.register(bridge.tick, first_interval=TICK_SECONDS, persistent=True)


def main():
    args = parse_args()
    if args.headless_probe != bool(bpy.app.background):
        return fail('--headless-probe is required with, and only allowed in, blender --background')
    if not args.headless_probe:
        try:
            start_interactive()
        except OSError:
            retry = TakeOver(start_interactive)
            if retry() is not None:
                bpy.app.timers.register(retry, first_interval=0.3, persistent=True)  # keeps waiting across file opens
        except BridgeError as err:
            return fail(str(err))
        return
    try:
        bridge = Bridge()
    except (BridgeError, OSError) as err:
        return fail(str(err))
    print('READY', flush=True)
    if args.headless_probe:
        # Timers do not run in background mode, so service our own bounded loop.
        deadline = time.monotonic() + HEADLESS_SECONDS
        try:
            while time.monotonic() < deadline:
                bridge.tick()
                time.sleep(HEADLESS_SLEEP)
        finally:
            bridge.close()


if __name__ == '__main__':
    main()
