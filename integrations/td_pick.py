"""Creative Workstation -- TouchDesigner result pick (PK-07, 2026-11-09). READ-ONLY toward the person's network.

The app's result screen shows /cw_probe/out_picture (or one stage the app asked to see through /cw_probe/view_src).
When the person clicks a point of that picture, the app asks (CWC1 {"v":1,"pick":{...},"ack":id}) what made it.
touchdesigner_setup.py's send_picture DAT puts this file's text into the Text DAT /cw_probe/pick_code and calls
trace() / the render-pick helpers below. Nothing here changes an operator of the person's network:
  - trace() only READS: TOP.sample() and TOP.numpyArray() of the TOPs upstream of the shown picture, and parameters.
  - a Render TOP is picked with OUR OWN Render Pick DAT (/cw_probe/pick_render<k>, fed by our own Table DAT
    /cw_probe/pick_in<k>) that points at the person's Render TOP (only reads it; our table is emptied afterwards so it
    stops picking).
  - experiment() (bypass one step) runs only on a COPY made inside /cw_probe/lab_<id> and deletes it again. The app
    never sends it by itself (PK-18 before any automatic experiment); a person has to ask for it.

Two different answers, never mixed (BUILD_SPEC PK-07):
  * 'render pick' = Derivative's Render Pick DAT on a Render TOP: the 3D geometry at that pixel (path, instance,
    position, normal, uv, depth). docs.derivative.ca/Render_Pick_DAT (read 2026-11-09).
  * 'TOP pixel'   = the value of one TOP at the place that maps to the click, read with TOP.sample(u=, v=)
    (docs.derivative.ca/TOP_Class: expensive, stalls the GPU and downloads the whole texture -- used only for a
    click, at most MAX_STEPS TOPs). A pixel value says what that step held there, NOT that it alone caused the result.

Coordinates here are TD's: u 0..1 left->right, v 0..1 BOTTOM->top (Render Pick DAT docs: "bottom to top").
The app sends top-down v; the bridge converts once (v_td = 1 - v_app) before calling trace().

What this file cannot know and says so (fields 'map', 'check', 'hyp', 'note'):
  - a step that moves pixels (Transform/Crop/Flip/...) is followed exactly only for the cases computed below; any other
    move makes every value further upstream 'moved' (a value at the same u,v may be a different place).
  - a spreading step (Bloom/Blur/...) mixes neighbours: when the result is clearly brighter than its input at the same
    place, the brightest input point nearby is followed as the likely source ('spread', a hypothesis).
  - a time step (Feedback/Cache/...) holds earlier frames: not followed further (its target is named).
  - a private (protected) COMP is never looked into.
ASSUMPTION(Claude, 2026-11-09, PK-07 -- to check in a real TD, see docs/working/pk-reports/PK-07.md "real TD order"):
  A1 numpyArray() rows start at the bottom (row 0 = v 0), like TD textures.  A2 Transform TOP 'rotate' turns the image
  counter-clockwise in degrees around the centre, in pixel space.  A3 Crop TOP crop* in 'fraction' units are edge
  positions (left/bottom from 0, right/top from 1).  A4 the Render Pick DAT's geometry column is called 'path' (the docs
  do not name it; the first column holding a '/...' path is used otherwise).  A5 tolerance 0.05 per channel when
  checking a known formula against the observed value.  A6 Render Pick DAT parameter values 'always', 'thiscook',
  'worldspace' are the menu tokens of the doc's names.
"""
import math
import re

MAX_STEPS = 24
TOL = 0.05            # A5
SPREAD_GAIN = 0.08    # result brighter than its input at the same place by this much (luma) = light came from nearby
SPREAD_RADIUS = {'bloomTOP': 0.25, 'blurTOP': 0.08, 'lumablurTOP': 0.08, 'edgeTOP': 0.02, 'convolveTOP': 0.04}

# steps that keep a pixel where it is and only change its colour (or not even that)
POINTWISE = {'nullTOP', 'outTOP', 'inTOP', 'levelTOP', 'hsvadjustTOP', 'monochromeTOP', 'resolutionTOP', 'mathTOP',
             'thresholdTOP', 'reorderTOP', 'rgbkeyTOP', 'chromakeyTOP', 'rgbtohsvTOP', 'hsvtorgbTOP', 'lookupTOP',
             'channelmixTOP'}
# of those, the ones that must not change the colour either (used for the 'check': child value == input value)
SAME_COLOUR = {'nullTOP', 'outTOP', 'inTOP', 'resolutionTOP', 'selectTOP', 'switchTOP', 'transformTOP', 'flipTOP', 'cropTOP'}
MOVES = {'transformTOP', 'flipTOP', 'cropTOP', 'fitTOP', 'tileTOP', 'cornerpinTOP', 'displaceTOP', 'remapTOP',
         'layoutTOP', 'mirrorTOP', 'projectionTOP'}
SPREAD = set(SPREAD_RADIUS)
TIME = {'feedbackTOP', 'cacheTOP', 'cacheselectTOP', 'timemachineTOP'}
RENDER = {'renderTOP', 'renderpassTOP'}
BLEND_TYPES = {'overTOP': 'over', 'underTOP': 'under', 'addTOP': 'add', 'subtractTOP': 'subtract', 'multiplyTOP': 'multiply',
               'screenTOP': 'screen', 'insideTOP': 'inside', 'outsideTOP': 'outside', 'atopTOP': 'atop', 'differenceTOP': 'difference'}
OUR_SOURCES = {'/cw_probe/from_blender': 'blender', '/cw_probe/from_app': 'app'}
# copies of these would open the same device / port twice or re-render: an experiment reads the original instead
_NO_COPY = re.compile(r'^(render|renderpass|depth|script|feedback|cache|cacheselect|timemachine|videodevicein|ndiin|syphonspoutin|'
                      r'moviefilein|webrender|touchin|videostreamin|screengrab|kinect|leapmotion|zed|realsense|glsl)', re.I)


# ---------------------------------------------------------------- small readers (never raise)
def _par(o, name):
    try:
        return getattr(o.par, name, None)
    except Exception:
        return None


def _val(o, name, default=None):
    p = _par(o, name)
    if p is None:
        return default
    try:
        return p.eval()
    except Exception:
        return default


def _changed(o, name):
    """True when the parameter exists and is not at its default (unknown = treat as changed, never as identity)."""
    p = _par(o, name)
    if p is None:
        return False
    try:
        return not bool(p.isDefault)
    except Exception:
        return True


def protected_by(o):
    """Path of a private COMP (privacy active) that holds o, or None. docs.derivative.ca/COMP_Class isPrivate/isPrivacyActive."""
    p = o
    for _ in range(64):
        try:
            p = p.parent()
        except Exception:
            return None
        if p is None:
            return None
        if getattr(p, 'isPrivate', False) and getattr(p, 'isPrivacyActive', True):
            return p.path
    return None


def luma(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def _rgba(t):
    return [round(float(x), 4) if math.isfinite(float(x)) else 0.0 for x in tuple(t)[:4]] + [0.0] * max(0, 4 - len(tuple(t)))


def sample(top, u, v):
    return _rgba(top.sample(u=min(max(u, 0.0), 0.99999), v=min(max(v, 0.0), 0.99999)))


def brightest_near(top, u, v, radius):
    """The brightest point of top within radius (fraction of width) of (u, v): (u2, v2, luma) or None. A1: row 0 = bottom."""
    import numpy
    arr = top.numpyArray()
    if arr is None:
        return None
    h, w = arr.shape[0], arr.shape[1]
    cx, cy, r = int(u * w), int(v * h), max(1, int(radius * w))
    x0, x1, y0, y1 = max(0, cx - r), min(w, cx + r + 1), max(0, cy - r), min(h, cy + r + 1)
    win = arr[y0:y1, x0:x1, :3]
    if win.size == 0:
        return None
    lum = win[..., 0] * 0.2126 + win[..., 1] * 0.7152 + win[..., 2] * 0.0722
    ys, xs = numpy.mgrid[y0:y1, x0:x1]
    inside = (xs - cx) ** 2 + (ys - cy) ** 2 <= r * r
    lum = numpy.where(inside, lum, -1.0)
    best = float(lum.max())
    if best <= 0:
        return None
    # of equally bright points the nearest one
    cand = numpy.argwhere(lum >= best - 1e-6) + numpy.array([y0, x0])  # window -> whole picture
    dist = (cand[:, 0] - cy) ** 2 + (cand[:, 1] - cx) ** 2
    y, x = cand[int(dist.argmin())]
    return ((x + 0.5) / w, (y + 0.5) / h, round(best, 4))


# ---------------------------------------------------------------- where a click on a step's output lands on its input
def _fold01(x, extend):
    if 0.0 <= x < 1.0:
        return x
    if extend == 'mirror':
        x = abs(x) % 2.0
        return 2.0 - x if x >= 1.0 else x
    if extend == 'repeat':
        return x % 1.0
    return None  # hold/zero/unknown: outside the input picture


def map_back(o, u, v):
    """(u_in, v_in, kind, note) for input 0 of a pixel-moving step. kind: 'computed' | 'moved'."""
    t = o.OPType
    if t == 'flipTOP':
        fx, fy, flop = bool(_val(o, 'flipx', False)), bool(_val(o, 'flipy', False)), bool(_val(o, 'flop', False))
        if flop:
            return u, v, 'moved', 'Flip TOP flop (diagonal) is not followed'
        return (1 - u if fx else u), (1 - v if fy else v), 'computed', 'flip'
    if t == 'cropTOP':
        units = [str(_val(o, n + 'unit', '')).lower() for n in ('cropleft', 'cropright', 'cropbottom', 'croptop')]
        if all('fraction' in x for x in units):  # A3
            left, right = float(_val(o, 'cropleft', 0.0)), float(_val(o, 'cropright', 1.0))
            bottom, top = float(_val(o, 'cropbottom', 0.0)), float(_val(o, 'croptop', 1.0))
            return left + u * (right - left), bottom + v * (top - bottom), 'computed', 'crop (fraction)'
        return u, v, 'moved', 'Crop TOP units are not fraction: place not followed'
    if t == 'transformTOP':
        moved = [n for n in ('tx', 'ty', 'sx', 'sy', 'px', 'py') if _changed(o, n)]
        if moved:
            return u, v, 'moved', 'Transform TOP ' + ','.join(moved) + ' is not followed'
        if not _changed(o, 'rotate'):
            return u, v, 'computed', 'no transform'
        ang = math.radians(float(_val(o, 'rotate', 0.0) or 0.0))  # A2: counter-clockwise, centre, pixel space
        w, h = float(getattr(o, 'width', 1) or 1), float(getattr(o, 'height', 1) or 1)
        x, y = (u - 0.5) * w, (v - 0.5) * h
        c, s = math.cos(-ang), math.sin(-ang)
        ui, vi = (c * x - s * y) / w + 0.5, (s * x + c * y) / h + 0.5
        extend = str(_val(o, 'extend', '')).lower()
        ui, vi = _fold01(ui, extend), _fold01(vi, extend)
        if ui is None or vi is None:
            return u, v, 'outside', 'outside the input after the rotation (extend ' + (extend or '?') + ')'
        return ui, vi, 'computed', 'rotate %.1f deg (A2)' % math.degrees(ang)
    return u, v, 'moved', t + ' moves pixels; place not followed'


# ---------------------------------------------------------------- known blend formulas (per channel)
def _op2(name, a, b):
    if name == 'over':
        return [a[i] + b[i] * (1 - a[3]) for i in range(4)]
    if name == 'under':
        return [b[i] + a[i] * (1 - b[3]) for i in range(4)]
    if name == 'add':
        return [a[i] + b[i] for i in range(4)]
    if name == 'subtract':
        return [a[i] - b[i] for i in range(4)]
    if name == 'multiply':
        return [a[i] * b[i] for i in range(4)]
    if name == 'screen':
        return [1 - (1 - a[i]) * (1 - b[i]) for i in range(4)]
    if name == 'maximum' or name == 'brightest':
        return [max(a[i], b[i]) for i in range(4)]
    if name == 'minimum' or name == 'dimmest':
        return [min(a[i], b[i]) for i in range(4)]
    if name == 'difference':
        return [abs(a[i] - b[i]) for i in range(4)]
    return None


def blend_check(name, swap, inputs, observed):
    """'fits' | 'misfit' | None: does the known formula, folded over the inputs in order, give the observed value (rgb)?"""
    if not inputs or _op2(name, inputs[0], inputs[0]) is None:
        return None
    acc = inputs[0]
    for x in inputs[1:]:
        acc = _op2(name, x, acc) if swap else _op2(name, acc, x)
    clamp = [min(1.0, max(0.0, c)) for c in acc]
    ok = lambda pred: all(abs(pred[i] - observed[i]) <= TOL for i in range(3))
    return 'fits' if ok(acc) or ok(clamp) else 'misfit'


def blend_shares(name, swap, inputs):
    """How much each input brought to this pixel (0..1, sums to 1) for formulas where that is defined, else None."""
    lum = [max(0.0, luma(x)) for x in inputs]
    n = len(inputs)
    if not n:
        return None
    if name in ('add', 'average'):
        total = sum(lum)
        return [x / total for x in lum] if total > 1e-6 else None
    if name == 'screen':
        logs = [-math.log(max(1e-6, 1 - min(x, 0.999))) for x in lum]
        total = sum(logs)
        return [x / total for x in logs] if total > 1e-6 else None
    if name in ('over', 'under'):
        top_first = (name == 'over') != bool(swap)
        order = list(range(n)) if top_first else list(range(n))[::-1]
        cover, raw = 1.0, [0.0] * n
        for i in order:
            raw[i] = lum[i] * cover
            cover *= (1 - max(0.0, min(1.0, inputs[i][3])))
        total = sum(raw)
        return [x / total for x in raw] if total > 1e-6 else None
    if name in ('maximum', 'brightest', 'minimum', 'dimmest'):
        pick = max(lum) if name in ('maximum', 'brightest') else min(lum)
        winners = [i for i, x in enumerate(lum) if abs(x - pick) <= 1e-6]
        return [1.0 / len(winners) if i in winners else 0.0 for i in range(n)]
    return None  # multiply / subtract / difference / others: every input is needed, no share


# ---------------------------------------------------------------- the trace
def classify(o):
    path, t = o.path, o.OPType
    if path in OUR_SOURCES:
        return 'from-' + OUR_SOURCES[path]
    if t in RENDER:
        return 'render'
    if t in TIME:
        return 'time'
    if t in SPREAD:
        return 'spread'
    if t == 'compositeTOP' or t in BLEND_TYPES:
        return 'blend'
    if t == 'switchTOP':
        return 'switch'
    if t == 'selectTOP':
        return 'select'
    if t in MOVES:
        return 'move'
    if t in POINTWISE:
        return 'pass'
    return 'source' if not _inputs(o) else 'unknown'


def _inputs(o):
    try:
        return [i for i in (o.inputs or []) if i is not None]
    except Exception:
        return []


def trace(shown, u, v, find=None, max_steps=MAX_STEPS):
    """Walk up from the shown TOP at (u, v) (TD coords). Returns {"steps": [...], "renders": [step index], "truncated"}.
    Each step: path, type, role, rgba (or None), uv, map, from (index of the step it feeds), input (connector index),
    share (of what it fed, when a formula defines one), weight (share of the shown pixel along the whole path), check,
    hyp (True when anything between the shown picture and here is not exactly known), note."""
    steps, renders, seen = [], [], set()
    queue = [(shown, u, v, -1, -1, 1.0, False, 'same', None, None)]
    truncated = False
    while queue:
        o, uu, vv, parent, inp, weight, hyp, kind, pre, share = queue.pop(0)
        key = (o.path, round(uu, 3), round(vv, 3))
        if key in seen:
            continue
        if len(steps) >= max_steps:
            truncated = True
            break
        seen.add(key)
        entry = {'path': o.path, 'type': o.OPType, 'family': getattr(o, 'family', ''), 'role': '', 'rgba': None,
                 'uv': [round(uu, 4), round(vv, 4)], 'map': kind, 'from': parent, 'input': inp, 'share': round(share, 4) + 0.0 if share is not None else None,
                 'weight': round(weight, 4) + 0.0 if weight is not None else None, 'check': None, 'hyp': bool(hyp), 'note': ''}
        idx = len(steps)
        steps.append(entry)
        guard = protected_by(o)
        if guard is not None:
            entry.update(role='protected', note='inside the private COMP ' + guard + ': not looked into')
            continue
        if getattr(o, 'family', 'TOP') != 'TOP':
            entry.update(role='other', note='not a TOP: no pixel')
            continue
        try:
            entry['rgba'] = pre if pre is not None else sample(o, uu, vv)
        except Exception as error:
            entry['note'] = 'sample failed: ' + repr(error)[:120]
        role = classify(o)
        entry['role'] = role
        if parent >= 0 and steps[parent]['type'] in SAME_COLOUR and steps[parent]['rgba'] and entry['rgba'] and steps[parent]['check'] is None:
            # a step that must not change colour: its value should equal this input's value at the mapped place
            same = all(abs(steps[parent]['rgba'][i] - entry['rgba'][i]) <= TOL for i in range(3))
            steps[parent]['check'] = 'fits' if same else 'misfit'
            if not same:
                entry['hyp'] = True
        ins = _inputs(o)
        if role in ('source', 'from-blender', 'from-app'):
            if role == 'from-blender':
                entry['flipRows'] = _flip_rows(find)
            continue
        if role == 'render':
            renders.append(idx)
            continue
        if role == 'time':
            target = _val(o, 'top', '')
            entry['note'] = 'holds earlier frames' + (' of ' + str(getattr(target, 'path', target)) if target else '') + ': not followed back in time'
            continue
        if role == 'select':
            target = _val(o, 'top', '')
            if hasattr(target, 'path'):
                queue.append((target, uu, vv, idx, 0, weight, hyp, 'same', None, None))
            else:
                entry['note'] = 'selects nothing'
            continue
        if role == 'switch':
            index = int(_val(o, 'index', 0) or 0)
            if 0 <= index < len(ins):
                entry['note'] = 'shows input ' + str(index) + ' only; the other inputs do not reach this pixel'
                queue.append((ins[index], uu, vv, idx, index, weight, hyp, 'same', None, None))
            continue
        if role == 'move':
            ui, vi, k, note = map_back(o, uu, vv)
            entry['note'] = note
            if ins and k != 'outside':
                queue.append((ins[0], ui, vi, idx, 0, weight, hyp or k == 'moved', k if k == 'moved' else 'computed', None, None))
            continue
        if role == 'spread':
            if not ins:
                continue
            here = None
            try:
                here = sample(ins[0], uu, vv)
            except Exception:
                pass
            gain = (luma(entry['rgba']) - luma(here)) if entry['rgba'] and here else 0.0
            if here is not None and gain > SPREAD_GAIN:
                near = None
                try:
                    near = brightest_near(ins[0], uu, vv, SPREAD_RADIUS.get(o.OPType, 0.08))
                except Exception as error:
                    entry['note'] = 'could not look around: ' + repr(error)[:80]
                if near is not None and (abs(near[0] - uu) > 1e-3 or abs(near[1] - vv) > 1e-3):
                    entry['note'] = ('brighter than its input here by %.2f: light spread from the brightest input point nearby '
                                     '(u %.3f v %.3f) -- a guess, the spread mixes many points') % (gain, near[0], near[1])
                    entry['spreadFrom'] = [round(near[0], 4), round(near[1], 4)]
                    queue.append((ins[0], near[0], near[1], idx, 0, None, True, 'spread', None, None))
                    queue.append((ins[0], uu, vv, idx, 0, None, True, 'same', here, None))
                    continue
            entry['note'] = 'spreads neighbours; the input at the same place is followed'
            queue.append((ins[0], uu, vv, idx, 0, weight, hyp, 'same', here, None))
            continue
        if role == 'blend':
            name = BLEND_TYPES.get(o.OPType) or str(_val(o, 'operand', '')).lower()
            swap = bool(_val(o, 'swaporder', False))
            moved = o.OPType == 'compositeTOP' and (str(_val(o, 'prefit', 'fill')).lower() != 'fill' or any(_changed(o, n) for n in ('tx', 'ty', 'sx', 'sy', 'r')))
            values = []
            for i, x in enumerate(ins):
                try:
                    values.append(sample(x, uu, vv))
                except Exception:
                    values.append(None)
            ok = [x for x in values if x is not None]
            entry['operand'] = name
            entry['check'] = None if moved or len(ok) != len(values) else blend_check(name, swap, values, entry['rgba'] or [0, 0, 0, 0])
            shares = None if moved or len(ok) != len(values) else blend_shares(name, swap, values)
            if moved:
                entry['note'] = 'overlay inputs are fitted or moved (prefit/transform): their place is not followed'
            elif shares is None and len(ins) > 1:
                entry['note'] = ("'" + name + "': every input is needed for this value (no share)") if name in ('multiply', 'subtract', 'difference') else ("'" + name + "': no share known for this operation")
            sure = entry['check'] == 'fits'
            for i, x in enumerate(ins):
                share = shares[i] if shares else None
                w = weight * share if (weight is not None and share is not None and sure) else None
                k = 'moved' if (moved and i > 0) else 'same'
                queue.append((x, uu, vv, idx, i, w, hyp or k == 'moved' or not sure, k, values[i] if k == 'same' else None, share))
            continue
        # pass / unknown: same place on input 0 (unknown = maybe not)
        if role == 'unknown':
            entry['note'] = o.OPType + ': not known how it makes a pixel; inputs followed at the same place (a guess)'
        for i, x in enumerate(ins):
            queue.append((x, uu, vv, idx, i, weight if (role == 'pass' and i == 0) else None, hyp or role == 'unknown' or i > 0, 'same', None, None))
    return {'steps': steps, 'renders': renders, 'truncated': truncated}


def _flip_rows(find):
    try:
        cb = find('/cw_probe/from_blender_callbacks') if find else None
        return bool(getattr(cb.module, 'FLIP_ROWS', False)) if cb is not None else False
    except Exception:
        return False


# ---------------------------------------------------------------- Render Pick DAT (ours) on the person's Render TOP
_PICK_PARS = (('strategy', 'always'), ('responsetime', 'thiscook'), ('position', 'worldspace'), ('normal', 'worldspace'),
              ('uv', True), ('depth', True), ('instanceid', True), ('color', True))  # A6


def start_render_pick(base, k, render_path, u, v):
    """Make/reuse our pick_in<k> Table DAT + pick_render<k> Render Pick DAT inside base (/cw_probe), point it at the
    Render TOP and ask for one point. Returns the parameter names this TD did not have (skipped, reported)."""
    table = base.op('pick_in' + str(k)) or base.create('tableDAT', 'pick_in' + str(k))
    pick = base.op('pick_render' + str(k)) or base.create('renderpickDAT', 'pick_render' + str(k))
    skipped = []
    par = _par(pick, 'rendertop')
    if par is None:
        raise RuntimeError('Render Pick DAT has no rendertop parameter in this TouchDesigner')
    par.val = render_path
    for name, value in _PICK_PARS:
        p = _par(pick, name)
        if p is None:
            skipped.append(name)
            continue
        try:
            p.val = value
        except Exception:
            skipped.append(name)
    if not pick.inputs or pick.inputs[0] is not table:
        pick.inputConnectors[0].connect(table)
    table.clear()
    table.appendRow(['select', 'u', 'v'])
    table.appendRow([1, round(u, 6), round(v, 6)])
    try:
        pick.cook(force=True)
    except Exception:
        pass
    return skipped


_NUM = {'tx': 0, 'ty': 1, 'tz': 2}


def read_render_pick(base, k):
    """None while no answer row yet; else {"path": str|None, "instance", "position", "normal", "uv", "depth", "color", "cols"}."""
    pick = base.op('pick_render' + str(k))
    if pick is None or getattr(pick, 'numRows', 0) < 2:
        return None
    cols = [str(pick[0, c].val) for c in range(pick.numCols)]
    row = [str(pick[1, c].val) for c in range(pick.numCols)]
    cell = dict(zip(cols, row))

    def num(name):
        try:
            x = float(cell[name])
            return round(x, 5) if math.isfinite(x) else None
        except (KeyError, ValueError):
            return None

    def vec(names):
        xs = [num(n) for n in names]
        return xs if all(x is not None for x in xs) else None
    path = None
    for name in ('path', 'geo', 'geometry', 'object', 'sop'):  # A4
        if cell.get(name, '').startswith('/'):
            path = cell[name]
            break
    if path is None:
        path = next((x for c, x in zip(cols, row) if c not in ('select', 'u', 'v') and x.startswith('/')), None)
    instance = num('instance')
    return {'path': path, 'instance': int(instance) if instance is not None else None,
            'position': vec(('tx', 'ty', 'tz')), 'normal': vec(('nx', 'ny', 'nz')), 'uv': vec(('mapu', 'mapv')),
            'depth': num('depth'), 'color': vec(('cr', 'cg', 'cb', 'ca')),
            'cols': {c: x[:120] for c, x in list(zip(cols, row))[:24]}}


def clear_render_pick(base, k):
    """Leave only the header row: our Render Pick DAT then has nothing to pick (no ongoing cost)."""
    table = base.op('pick_in' + str(k))
    if table is not None:
        table.clear()
        table.appendRow(['select', 'u', 'v'])


# ---------------------------------------------------------------- bypass experiment on a copy (a person asks)
_REF = re.compile(r"op\(\s*['\"]([^'\"]+)['\"]\s*\)")


def experiment(base, find, root, chain, target, u, v, name):
    """Copy the TOPs of chain (paths, root included) into base/<name>, read whatever is not copied through our own
    Select TOPs, and compare the copy's root at (u, v) with `target` bypassed (or, for a step that is only read, cut).
    The person's operators are only read. The copy is deleted before returning."""
    originals = [o for o in (find(p) for p in chain) if o is not None and getattr(o, 'family', '') == 'TOP' and protected_by(o) is None]
    copyable = [o for o in originals if not _NO_COPY.match(o.OPType) and o.path not in OUR_SOURCES]
    by_path = {o.path: o for o in copyable}
    if root not in by_path:
        return 'the shown picture cannot be copied for an experiment'
    if target == root:
        return 'the shown picture itself cannot be bypassed'
    if find(target) is None:
        return 'no such step: ' + str(target)[:80]
    comp = base.create('baseCOMP', name)
    try:
        made = dict(zip([o.path for o in copyable], comp.copyOPs(copyable)))
        readers, k = {}, 0
        for o in copyable:
            copy = made[o.path]
            for i, src in enumerate(_inputs(o)):
                if src.path in made or i >= len(copy.inputConnectors):
                    continue
                reader = readers.get(src.path)
                if reader is None:
                    reader = comp.create('selectTOP', 'read_' + str(k))
                    k += 1
                    reader.par.top = src.path
                    readers[src.path] = reader
                copy.inputConnectors[i].connect(reader)
            for p in (copy.pars() if hasattr(copy, 'pars') else []):  # op('x') relative to the original folder -> absolute
                try:
                    if p.expr:
                        folder = o.path.rsplit('/', 1)[0] or '/'
                        p.expr = _REF.sub(lambda m: 'op(' + repr(made[_abs(folder, m.group(1))].name if _abs(folder, m.group(1)) in made else _abs(folder, m.group(1))) + ')', p.expr)
                except Exception:
                    pass
            # FAKE-TD-NET-01: a Select OP reads by path (TD does not wire across networks, so the person's picture reaches
            # /cw_probe only through one). A copied Select must read the COPY of a copied step, or bypassing that step in
            # the copy would change nothing and the share would wrongly read 0. Steps not copied are still read as originals.
            for ref_name in _OP_REF_PARS:
                ref_par = _par(o, ref_name)
                if ref_par is None or _mode_of(ref_par) != 'constant':
                    continue
                read = _val(o, ref_name, None)
                if getattr(read, 'path', None) in made:
                    try:
                        getattr(copy.par, ref_name).val = made[read.path].path
                    except Exception:
                        pass
        out = made[root]
        original = sample(find(root), u, v)
        before = sample(out, u, v)
        if target in made:
            made[target].bypass = True
            kind = 'bypass'
        elif target in readers:
            readers[target].par.top = ''
            kind = 'without'
        else:
            return 'that step does not feed the shown picture in the copy'
        try:
            out.cook(force=True)
        except Exception:
            pass
        after = sample(out, u, v)
        fits = all(abs(before[i] - original[i]) <= TOL for i in range(3))
        return {'target': target, 'kind': kind, 'original': original, 'before': before, 'after': after,
                'delta': round(luma(before) - luma(after), 4), 'copyMatches': fits, 'copied': len(made), 'read': len(readers)}
    finally:
        comp.destroy()


_OP_REF_PARS = ('top', 'chop', 'sop', 'dat')  # Select TOP/CHOP/SOP/DAT: the operator read by path


def _mode_of(par):
    mode = str(getattr(par, 'mode', '')).lower()
    return next((n for n in ('expression', 'export', 'bind') if n in mode), 'constant')


def _abs(folder, name):
    import posixpath
    return posixpath.normpath(name if name.startswith('/') else folder + '/' + name)


# ---------------------------------------------------------------- PK-16: EPL-01 source analysis of the open .toe (read-only)
# The app asks (CWC1 {"v":1,"analyze":{"root"?: "/project1", "only"?: [paths]},"ack":id}) for the real generating structure of the
# network open in THIS TouchDesigner (meant to be an analysis copy of the person's .toe, opened in TD — REAL-APP-INSTALL-01; the .toe
# file itself is never parsed: BUILD_SPEC §15 "실제 TD에서 열고 API로 조사"). Read with the documented OP / Par / CHOP / DAT members only:
# every operator under root (COMPs walked through .children), its type, wires in connector order, flags (bypass, lock), parameters
# (mode, value, expression, bind expression; default values only for the parameters that define an algorithm), operators read by
# reference (op('…') in expressions, OP-valued parameters such as the Feedback TOP's Target TOP), cook counters, errors/warnings,
# CHOP channels with their current samples (Channel.vals), DAT text, and files the network names with whether they exist.
# Never: a cook, a pulse, a parameter write, an expression evaluated by us (par.eval() is TD's own value), a look inside a private
# COMP (only that it is there), our own /cw_* components. Codes, not sentences: the app writes the words (app/src/loop/toe-source.ts).
# ASSUMPTION A-PK16-TD (real-app): Par.bindExpr and Channel.vals exist under these names; OPType == opType; TD's own system COMPs
# (/sys /ui /local /perform) are not the person's work and are skipped unless asked for as root.
ANALYZE_VERSION = 'pk16-toe-1'
ANALYZE_OPS = 400
ANALYZE_PARS = 120
ANALYZE_TEXT = 4000
ANALYZE_SAMPLES = 256
ANALYZE_CHANS = 16
ANALYZE_MAX_BYTES = 200 * 1024
OWN_COMPS = ('/cw_probe', '/cw_plugged', '/cw_versions')
SYSTEM_COMPS = ('/sys', '/ui', '/local', '/perform')
# parameters that define what an operator computes: sent even when they are at their default (the app needs the real width of a
# Filter CHOP, the operand of a Composite TOP … — a default value is still the value)
KEY_PARS = {'type', 'width', 'widthunit', 'effect', 'passes', 'timeslice', 'top', 'reset', 'operand', 'swaporder', 'opacity',
            'brightness1', 'blacklevel', 'gamma1', 'contrast', 'lag1', 'lag2', 'method', 'overshoot1', 'overshoot2', 'cutoff',
            'speedcoeff', 'slopecutoff', 'filterpersample', 'npasses', 'chop', 'sop', 'dat', 'callbacks', 'externaltox', 'file'}
FILE_PAR = re.compile(r'^(file|filepath|externaltox|folder|moviefile|audiofile|imagefile)', re.I)
_REF_RE = re.compile(r"op\(\s*['\"]([^'\"]+)['\"]\s*\)")


def _json_value(v):
    if isinstance(v, bool) or v is None:
        return v
    if isinstance(v, (int, float)):
        return v if math.isfinite(v) else str(v)
    path = getattr(v, 'path', None)
    if isinstance(path, str):
        return {'op': path[:256]}
    return str(v)[:256]


def _mode(par):
    mode = str(getattr(par, 'mode', '')).lower()
    for name in ('expression', 'export', 'bind'):
        if name in mode:
            return name
    return 'constant'


def _call_text(o, name):
    fn = getattr(o, name, None)
    try:
        text = fn() if callable(fn) else ''
    except Exception:
        return ''
    return str(text or '')[:300]


def _op_type(o):
    return str(getattr(o, 'OPType', None) or getattr(o, 'opType', '') or '')


def _par_entries(o, refs):
    out, n = [], 0
    try:
        pars = list(o.pars())
    except Exception:
        return out, False
    for par in pars:
        mode = _mode(par)
        try:
            default = bool(par.isDefault)
        except Exception:
            default = False
        name = str(getattr(par, 'name', ''))
        if mode == 'constant' and default and name not in KEY_PARS:
            continue
        try:
            value = _json_value(par.eval())
        except Exception:
            value = None
        entry = {'name': name[:64], 'label': str(getattr(par, 'label', '') or name)[:128], 'mode': mode, 'value': value}
        if default:
            entry['default'] = True
        if mode == 'expression':
            entry['expr'] = str(getattr(par, 'expr', '') or '')[:512]
            for target in _REF_RE.findall(entry['expr']):
                try:
                    ref = o.parent().op(target)
                except Exception:
                    ref = None
                if ref is not None and ref.path not in refs and len(refs) < 32:
                    refs.append(ref.path)
        elif mode == 'bind':
            entry['bind'] = str(getattr(par, 'bindExpr', '') or '')[:512]
        if isinstance(value, dict) and value.get('op') and value['op'] not in refs and len(refs) < 32:
            refs.append(value['op'])
        out.append(entry)
        n += 1
        if n >= ANALYZE_PARS:
            return out, True
    return out, False


def _file_entries(pars, folder):
    import os
    out = []
    for p in pars:
        v = p.get('value')
        if not FILE_PAR.match(p['name']) or not isinstance(v, str) or not v:
            continue
        full = v if os.path.isabs(v) or not folder else os.path.join(folder, v)
        try:
            found = os.path.exists(full)
        except (OSError, ValueError):
            found = False
        out.append({'par': p['name'], 'value': v[:256], 'found': bool(found)})
    return out


def _chans(o):
    out = []
    try:
        chans = list(o.chans())[:ANALYZE_CHANS]
    except Exception:
        return None
    for c in chans:
        entry = {'name': str(getattr(c, 'name', ''))[:64]}
        try:
            vals = list(getattr(c, 'vals'))
            entry['n'] = len(vals)
            entry['vals'] = [round(float(x), 6) if math.isfinite(float(x)) else None for x in vals[:ANALYZE_SAMPLES]]
        except Exception:
            try:
                entry['vals'], entry['n'] = [round(float(c.eval()), 6)], 1
            except Exception:
                pass
        out.append(entry)
    return out


def analyze(item, find, folder='', name=''):
    """PK-16 read-only analysis. find = TD's op(); folder = project.folder (for relative file paths); name = project.name (the .toe file
    name — the app joins folder + name to check that the open project is the analysis copy, PK-16 (b)). ASSUMPTION A-PK16-TD-NAME:
    project.name is the saved file name with its extension (e.g. 'garden.cw-analysis-20261109-142005.toe')."""
    item = item if isinstance(item, dict) else {}
    root_path = item.get('root')
    if root_path is not None and not (isinstance(root_path, str) and root_path.startswith('/') and len(root_path) <= 256):
        return {'v': 1, 'kind': 'toe', 'readOnly': True, 'unknown': {'code': 'bad-request'}}
    root = find(root_path) if root_path else (find('/project1') or find('/'))
    if root is None:
        return {'v': 1, 'kind': 'toe', 'readOnly': True, 'unknown': {'code': 'no-root', 'root': root_path}}
    only = set(p for p in item.get('only', []) if isinstance(p, str)) if isinstance(item.get('only'), list) else None
    reply = {'v': 1, 'kind': 'toe', 'adapter': ANALYZE_VERSION, 'readOnly': True, 'root': root.path, 'folder': str(folder or '')[:512], 'file': str(name or '')[:256],
             'ops': [], 'protected': [], 'skipped': [], 'unsupported': [], 'limits': {}}
    hidden = root.path if getattr(root, 'isPrivate', False) and getattr(root, 'isPrivacyActive', True) else protected_by(root)
    if hidden is not None:
        reply['unknown'] = {'code': 'protected', 'path': hidden}
        reply['protected'].append(hidden)
        return reply
    queue, seen = [root], set()
    while queue:
        o = queue.pop(0)
        path = getattr(o, 'path', None)
        if path is None or path in seen:
            continue
        seen.add(path)
        if o is not root and (path.startswith(OWN_COMPS) or (path.startswith(SYSTEM_COMPS) and not root.path.startswith(SYSTEM_COMPS))):
            if path in OWN_COMPS or path in SYSTEM_COMPS:
                reply['skipped'].append(path)
            continue
        if len(reply['ops']) >= ANALYZE_OPS:
            reply['limits']['ops'] = ANALYZE_OPS
            break
        private = bool(getattr(o, 'isPrivate', False) and getattr(o, 'isPrivacyActive', True))
        family = str(getattr(o, 'family', ''))
        if only is not None and path not in only and family != 'COMP':
            continue
        entry = {'path': path[:256], 'name': str(o.name)[:128], 'type': _op_type(o)[:64], 'family': family[:8]}
        try:
            entry['x'], entry['y'] = float(getattr(o, 'nodeX', 0)), float(getattr(o, 'nodeY', 0))
        except (TypeError, ValueError):
            entry['x'] = entry['y'] = 0.0
        if private:
            entry['private'] = True  # never looked into: only that it is there
            reply['protected'].append(path)
            reply['ops'].append(entry)
            continue
        try:
            entry['inputs'] = [i.path for i in (getattr(o, 'inputs', None) or []) if i is not None][:32]
        except Exception:
            entry['inputs'] = []
        refs = []
        entry['pars'], cut = _par_entries(o, refs)
        if cut:
            entry['parsCut'] = ANALYZE_PARS
        entry['refs'] = refs
        flags = {k: bool(getattr(o, k)) for k in ('bypass', 'lock') if isinstance(getattr(o, k, None), bool) and getattr(o, k)}
        if flags:
            entry['flags'] = flags
        cook = {}
        for key, name in (('total', 'totalCooks'), ('cpuMs', 'cpuCookTime'), ('frame', 'cookFrame')):
            v = getattr(o, name, None)
            if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v):
                cook[key] = round(float(v), 4)
        if cook:
            entry['cook'] = cook
        for key in ('errors', 'warnings'):
            text = _call_text(o, key)
            if text:
                entry[key] = text
        if family == 'CHOP':
            chans = _chans(o)
            if chans is not None:
                entry['chans'] = chans
            for key, name in (('rate', 'rate'), ('samples', 'numSamples'), ('start', 'start')):
                v = getattr(o, name, None)
                if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v):
                    entry[key] = v
        if family == 'DAT':
            text = getattr(o, 'text', None)
            if isinstance(text, str) and text:
                entry['text'] = text[:ANALYZE_TEXT]
                if len(text) > ANALYZE_TEXT:
                    entry['textCut'] = len(text)
            for key, name in (('rows', 'numRows'), ('cols', 'numCols')):
                v = getattr(o, name, None)
                if isinstance(v, int) and not isinstance(v, bool):
                    entry[key] = v
        files = _file_entries(entry['pars'], folder)
        if files:
            entry['files'] = files
            for f in files:
                if not f['found']:
                    reply['unsupported'].append({'code': 'file-missing', 'path': path[:256], 'par': f['par'], 'value': f['value']})
        reply['ops'].append(entry)
        if family == 'COMP':
            try:
                queue.extend(sorted(o.children, key=lambda c: c.path))
            except Exception:
                reply['unsupported'].append({'code': 'children-unreadable', 'path': path[:256]})
    limit = item.get('maxBytes')
    limit = limit if isinstance(limit, int) and not isinstance(limit, bool) and 1024 <= limit <= ANALYZE_MAX_BYTES else ANALYZE_MAX_BYTES
    return _fit(reply, limit)


def _fit(reply, limit):
    """Keep the answer under limit (≤ ANALYZE_MAX_BYTES; the app may ask for less): drop the least structural parts first, say what."""
    import json

    def size():
        return len(json.dumps(reply, separators=(',', ':')).encode('utf-8'))
    trimmed = []
    steps = [('samples', lambda: [c.__setitem__('vals', c.get('vals', [])[:16]) for o in reply['ops'] for c in o.get('chans') or []]),
             ('text', lambda: [o.__setitem__('text', o['text'][:400]) for o in reply['ops'] if 'text' in o]),
             ('defaults', lambda: [o.__setitem__('pars', [p for p in o.get('pars', []) if not p.get('default')]) for o in reply['ops']]),
             ('ops', lambda: reply.__setitem__('ops', reply['ops'][:120]))]
    for name, step in steps:
        if size() <= limit:
            break
        step()
        trimmed.append(name)
    if trimmed:
        reply['limits']['trimmed'] = trimmed
    if size() > limit:
        return {'v': 1, 'kind': 'toe', 'adapter': ANALYZE_VERSION, 'readOnly': True, 'unknown': {'code': 'too-big', 'bytes': size()}}
    return reply
