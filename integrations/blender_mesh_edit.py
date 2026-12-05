# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — blender_sidecar.py와 같은 경계(docs/working/BLENDER_EMBED_LICENSE_20261117.md).
'''D8-B·C (승인 명세 docs/working/spec/D1-D9_APPROVED_20261202.html D8 · 사용자 2026-12-03 "명세상 막힌 것은 적용해"):
the app's 3D viewport edits the REAL mesh of the open (work-owned) copy — vertices / edges / faces — through bmesh. Blender is not
re-implemented: the app only says which elements (by index, guarded by the topology fingerprint they were picked on) and what to do.

Requests / ops (reached only through blender_sidecar.py 'mesh' and 'edit'; no code from requests is evaluated):
  mesh          {object, try?: edit, geometry?} → the base (pre-modifier) mesh: local points, edges, faces, world matrix, topology fingerprint,
                                              attributes, vertex groups, and why it cannot be edited here (unsupported). With try: run that
                                              topology op on a throw-away copy and say whether it would keep every attribute (scene unchanged).
  mesh-verts    {object, topo, verts, co}   → set those points (local, absolute). Inverse = mesh-verts with the previous values (exact).
  mesh-op       {object, topo, kind, mode, verts, offset?, ckpt}
                kind extrude (mode vert = each point · edge = edges whose both ends are picked · face = region of faces whose points are all picked,
                then the new points moved by offset) · merge (picked points into one at their centre) · subdivide (picked edges, one cut, grid fill) ·
                D8-OPS (사용자 승인 12-03 21:52): every other kind comes from ONE op table, blender_mesh_ops.json (name · bmesh op · params with
                default / range · which pick each mode needs) — bevel · inset · merge-distance · merge-first · merge-last; params = {name: value}
                checked against the table (unknown / out-of-range = refused). A new op = one row there + one bmesh call in _TABLE_RUN.
                Before it runs, the mesh datablock is copied (the asset checkpoint, in memory only — never written: 0 users).
  mesh-restore  {object, ckpt}              → inverse of mesh-op: the checkpoint copy takes the mesh's place for every user, with the same name.

Index safety: vertex indices are not permanent IDs. Every op carries `topo` (the fingerprint the indices were picked on); if the mesh
now has another topology the op is refused (not-found), never applied to whatever those indices mean now.
Refused plainly (code unsupported, never approximated or stripped): not a mesh, linked / override data, shape keys, a Multiresolution
modifier, more than MAX_VERTS points, or a topology op that would lose an attribute (checked on a copy before, and again after).
Undo checkpoints (the mesh before an op) live in memory while this file is open (open/close clears them; past MAX_CKPT / MAX_CKPT_VERTS the
oldest goes to <meshDir>/<ckpt>.before.mesh.blend). The RESULT of a topology op is written once, mesh datablock only (material slots kept
empty so face material numbers stay), to <meshDir>/<ckpt>.mesh.blend (meshDir = the app-managed folder, set by the host — never by the
screen): bmesh gives new elements in a different order from run to run, so replay loads that exact result — only when the file was written
from the same whole mesh state (state_fp: topology + every attribute value + vertex-group weights) by the same op; otherwise the op runs again.
mesh-restore refuses (conflict, needs-person) when the mesh is no longer exactly that op's result. An attribute whose values were all default
(0 / False) counts as kept when bmesh drops its layer. If writing the result file fails, the mesh is put back and the op is an error.
'''
import hashlib
import json
import os
import re

import bpy
import bmesh

MAX_VERTS = 65536        # points the app's edit mode reads at once (beyond this: edit in the Blender window — D8-A)
MAX_PICK = 20000         # points one op may name
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blender_mesh_ops.json'), encoding='utf-8') as _f:
    OPS = {k: v for k, v in json.load(_f).items() if not k.startswith('_')}  # D8-OPS table (the app reads the same file's copy — a test compares)
KINDS = ('extrude', 'merge', 'subdivide') + tuple(OPS)
MODES = ('vert', 'edge', 'face')
MESH_OPS = ('mesh-verts', 'mesh-op', 'mesh-restore')
_NAME = re.compile(r'^[A-Za-z0-9._-]{1,80}$')


class _Ctx:
    Fail = None


def setup(fail):
    _Ctx.Fail = fail


def _fail(code, msg):
    raise _Ctx.Fail(code, msg)


_CKPT = {}   # ckpt id -> {keep: Mesh copy (0 users) | None, after: state fp of the result, dir, verts, file?, before?} — cleared on open / close
# Memory caps for undo checkpoints: beyond them the oldest is written to <meshDir>/<ckpt>.before.mesh.blend (mesh only) and dropped from
# memory; without a meshDir it is dropped (its undo then says not-found → the app reopens the copy and replays the journal).
MAX_CKPT = int(os.environ.get('CW_MESH_CKPT_MAX', '32'))
MAX_CKPT_VERTS = int(os.environ.get('CW_MESH_CKPT_VERTS', '2000000'))


def reset():
    for c in _CKPT.values():
        _free(c.get('keep'))
    _CKPT.clear()


def _free(m):
    try:
        if m is not None and m.users == 0:
            bpy.data.meshes.remove(m)
    except ReferenceError:
        pass


def _drop(ck):
    c = _CKPT.pop(ck, None)
    if c is not None:
        _free(c.get('keep'))


def _evict():
    while len(_CKPT) > 1 and (sum(1 for c in _CKPT.values() if c['keep'] is not None) > MAX_CKPT or sum(c['verts'] for c in _CKPT.values() if c['keep'] is not None) > MAX_CKPT_VERTS):
        ck, c = next((k, v) for k, v in _CKPT.items() if v['keep'] is not None)
        if c['dir']:
            path = os.path.join(c['dir'], ck + '.before.mesh.blend')
            try:
                c['before'] = state_fp(c['keep'])
                _write_mesh(c['keep'], path, {'cw_state': c['before']})
                c['file'] = path
                _free(c['keep'])
                c['keep'] = None
                continue
            except Exception:  # noqa: BLE001 - could not write: drop it (undo says not-found → reopen + replay)
                pass
        _drop(ck)


def _np():
    try:
        import numpy
        return numpy
    except ImportError:  # pragma: no cover - bpy ships numpy
        return None


def topo_of(me):
    '''Topology fingerprint: point count + every edge's ends + every face's corner points (positions not included).'''
    h = hashlib.sha1(b'cw-mesh-topo|')
    np = _np()
    nv, ne, nf, nl = len(me.vertices), len(me.edges), len(me.polygons), len(me.loops)
    h.update(b'%d|%d|%d|%d|' % (nv, ne, nf, nl))
    if np is not None:
        ev = np.empty(ne * 2, np.int32); me.edges.foreach_get('vertices', ev)
        lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
        ls = np.empty(nf, np.int32); me.polygons.foreach_get('loop_total', ls)
        h.update(ev.astype('<i4').tobytes()); h.update(lv.astype('<i4').tobytes()); h.update(ls.astype('<i4').tobytes())
    else:
        h.update(repr([tuple(e.vertices) for e in me.edges]).encode()); h.update(repr([tuple(p.vertices) for p in me.polygons]).encode())
    return h.hexdigest()


def attrs_of(me):
    '''What the mesh carries that an edit must keep (Blender-internal '.' attributes such as selection / UV-select flags excluded).'''
    return sorted([a.name, a.domain, a.data_type] for a in me.attributes if not a.name.startswith('.'))


_ATTR_KEY = {'FLOAT': ('value', 1, 'f8'), 'INT': ('value', 1, 'i8'), 'INT8': ('value', 1, 'i8'), 'BOOLEAN': ('value', 1, '?'),
             'FLOAT_VECTOR': ('vector', 3, 'f8'), 'FLOAT2': ('vector', 2, 'f8'), 'INT32_2D': ('value', 2, 'i8'), 'INT16_2D': ('value', 2, 'i8'),
             'FLOAT_COLOR': ('color', 4, 'f8'), 'BYTE_COLOR': ('color', 4, 'f8'), 'QUATERNION': ('value', 4, 'f8'), 'FLOAT4X4': ('value', 16, 'f8')}


def _attr_raw(a):
    '''One attribute's values as a numpy array (None = could not read them in bulk — then a slow plain list).'''
    np = _np()
    k = _ATTR_KEY.get(a.data_type)
    if np is None or k is None:
        return None
    arr = np.empty(len(a.data) * k[1], k[2])
    try:
        a.data.foreach_get(k[0], arr)
    except (TypeError, RuntimeError, AttributeError):
        return None
    return arr


def state_fp(me):
    '''Whole mesh-state fingerprint: topology + every kept attribute's values (positions, UVs, face material numbers …) + vertex-group
    weights. Material slots are not included (they are object / material data, not this mesh's geometry).'''
    h = hashlib.sha1(b'cw-mesh-state|')
    h.update(topo_of(me).encode())
    for a in sorted((a for a in me.attributes if not a.name.startswith('.')), key=lambda a: (a.name, a.domain)):
        h.update(('|%s|%s|%s|' % (a.name, a.domain, a.data_type)).encode('utf-8'))
        raw = _attr_raw(a)
        if raw is not None:
            h.update(raw.tobytes())
        else:
            h.update(repr([tuple(d.value) if hasattr(d.value, '__len__') and not isinstance(d.value, (str, bytes)) else d.value for d in a.data]).encode('utf-8'))
    for v in me.vertices:
        if len(v.groups):
            h.update(repr((v.index, [(g.group, round(g.weight, 9)) for g in v.groups])).encode('ascii'))
    return h.hexdigest()


def _defaults_only(me):
    '''Attributes whose every value is the default (0 / False / zero vector) — bmesh may drop such a layer; that loses nothing.'''
    out = set()
    for a in me.attributes:
        if a.name.startswith('.'):
            continue
        raw = _attr_raw(a)
        if raw is not None and not raw.any():
            out.add((a.name, a.domain, a.data_type))
    return out


def lost_attrs(before, empty, after_me):
    now = attrs_of(after_me)
    return [a for a in before if a not in now and tuple(a) not in empty]


def why_not(ob):
    '''Reasons this object's mesh cannot be edited from the app (empty = it can).'''
    if ob is None:
        return ['물체가 없어요']
    if ob.type != 'MESH' or ob.data is None:
        return ['메시 물체가 아니에요(%s)' % ob.type]
    me, out = ob.data, []
    if me.library is not None or ob.library is not None or getattr(me, 'override_library', None) is not None:
        out.append('다른 .blend에서 이어 온(링크·오버라이드) 메시라 여기서 못 고쳐요')
    if me.shape_keys is not None and len(me.shape_keys.key_blocks):
        out.append('셰이프 키 %d개가 있어요 — 기본 모양만 고치면 키와 어긋나서, 셰이프 키가 있는 메시는 Blender 창에서 고쳐요' % len(me.shape_keys.key_blocks))
    if any(m.type == 'MULTIRES' for m in ob.modifiers):
        out.append('다중 해상도(Multiresolution) 수정자가 있어요 — 낮은 단계 메시를 고치면 세부가 깨져서 Blender 창에서 고쳐요')
    if len(me.vertices) > MAX_VERTS:
        out.append('점이 %d개라 앱 편집 모드로 읽기에 너무 많아요(%d개까지) — Blender 창에서 고쳐요' % (len(me.vertices), MAX_VERTS))
    return out


def _obj(name):
    ob = bpy.data.objects.get(name) if isinstance(name, str) else None
    if ob is None:
        _fail('not-found', '물체 없음: %s' % name)
    return ob


def _editable(ob):
    bad = why_not(ob)
    if bad:
        _fail('unsupported', ' · '.join(bad))
    return ob.data


def _ints(v, n, what):
    if not isinstance(v, list) or not v or len(v) > MAX_PICK or not all(isinstance(i, int) and not isinstance(i, bool) and 0 <= i < n for i in v) or len(set(v)) != len(v):
        _fail('bad-request', '%s: 서로 다른 점 번호 1~%d개(0..%d)' % (what, MAX_PICK, n - 1))
    return v


def _vec(v):
    import math
    if not isinstance(v, list) or len(v) != 3 or not all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in v):
        _fail('bad-request', 'offset[3] 수')
    return [float(x) for x in v]


def table_params(kind, mode, params, pick):
    '''Check one table op's mode and params against blender_mesh_ops.json → (needs, {name: value}). Missing params take the table default
    (pick params: 'first' / 'last' of the picked order); anything unknown, out of range or of the wrong type is refused — never clamped.'''
    import math
    row = OPS[kind]
    if mode not in row['modes']:
        _fail('bad-request', '%s: mode(%s)' % (kind, '·'.join(row['modes'])))
    if params is None:
        params = {}
    if not isinstance(params, dict) or any(k not in row['params'] for k in params):
        _fail('bad-request', '%s: params(%s)' % (kind, '·'.join(row['params'])))
    out = {}
    for name, d in row['params'].items():
        v = params.get(name, d['default'])
        t = d['type']
        if t == 'pick':
            v = pick[0] if v == 'first' else pick[-1] if v == 'last' else v
            if not (isinstance(v, int) and not isinstance(v, bool) and v in pick):
                _fail('bad-request', '%s: %s(고른 점 중 하나)' % (kind, name))
        elif t == 'bool':
            if not isinstance(v, bool):
                _fail('bad-request', '%s: %s(참·거짓)' % (kind, name))
        else:
            ok = isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and (t == 'float' or isinstance(v, int))
            if not ok or not (d['min'] <= v <= d['max']):
                _fail('bad-request', '%s: %s(%s %g~%g)' % (kind, name, '정수' if t == 'int' else '수', d['min'], d['max']))
            v = float(v) if t == 'float' else v
        out[name] = v
    return row['modes'][mode], out


def _run_table(bm, kind, needs, p, vs, es, fs):
    '''One bmesh call per op (the table's 'bmesh' name) — Blender's own operator, Blender's defaults for everything the table does not name.'''
    if needs == 'edge' and not es:
        _fail('bad-request', '%s: 양 끝이 골라진 변이 없어요' % OPS[kind]['label'])
    if needs == 'face' and not fs:
        _fail('bad-request', '%s: 고른 면이 없어요(모든 점이 골라진 면)' % OPS[kind]['label'])
    if needs == 'verts2' and len(vs) < 2:
        _fail('bad-request', '%s: 점을 둘 이상 골라요' % OPS[kind]['label'])
    if needs == 'vert' and not vs:
        _fail('bad-request', '%s: 점을 골라요' % OPS[kind]['label'])
    op = OPS[kind]['bmesh']
    if op == 'bevel':
        geom = vs if needs == 'vert' else list(dict.fromkeys([*es, *(v for ed in es for v in ed.verts)]))
        bmesh.ops.bevel(bm, geom=geom, offset=p['width'], offset_type='OFFSET', segments=p['segments'], profile=p['profile'],
                        affect='VERTICES' if needs == 'vert' else 'EDGES', clamp_overlap=True)
    elif op == 'inset_region':
        if p['individual']:
            bmesh.ops.inset_individual(bm, faces=fs, thickness=p['thickness'], depth=p['depth'], use_even_offset=True)
        else:
            bmesh.ops.inset_region(bm, faces=fs, thickness=p['thickness'], depth=p['depth'], use_even_offset=True)
    elif op == 'remove_doubles':
        bmesh.ops.remove_doubles(bm, verts=vs, dist=p['distance'])
    elif op == 'pointmerge':
        at = next(v for v in vs if v.index == p['at'])
        bmesh.ops.pointmerge(bm, verts=vs, merge_co=at.co.copy())
    else:  # pragma: no cover - a table row without its bmesh call
        _fail('unsupported', '%s: 사이드카에 이 연산의 bmesh 연결이 없어요' % kind)
    return '%s %s %s' % (kind, needs, json.dumps(p, sort_keys=True))


def read(req):
    ob = _obj(req.get('object'))
    if req.get('try') is not None:
        return {'type': 'mesh', 'object': ob.name, 'try': _try(ob, req.get('try'), req.get('geometry') is True)}
    bad = why_not(ob)
    out = {'type': 'mesh', 'object': ob.name, 'unsupported': bad}
    if ob.type != 'MESH' or ob.data is None:
        return out
    me = ob.data
    out.update({'mesh': me.name, 'users': me.users, 'topo': topo_of(me), 'fp': state_fp(me), 'counts': [len(me.vertices), len(me.edges), len(me.polygons)],
                'attributes': attrs_of(me), 'groups': [g.name for g in ob.vertex_groups], 'materials': [m.name if m else None for m in me.materials],
                'matrix': [float(v) for row in ob.matrix_world for v in row]})
    if len(me.vertices) > MAX_VERTS:
        return out
    np = _np()
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
    ev = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ev)
    lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
    ls = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', ls)
    # float32 → Python float is exact, and JSON keeps the shortest repr that reads back to the same double → the app gets Blender's exact values
    out.update({'co': [float(x) for x in co], 'edges': ev.tolist(), 'faces': lv.tolist(), 'sizes': ls.tolist()})
    return out


def _check(ob, e):
    me = _editable(ob)
    if e.get('topo') != topo_of(me):
        _fail('not-found', '점 번호를 고른 뒤 %s 메시의 위상(점·변·면)이 바뀌었어요 — 다시 골라요(번호는 영구 ID가 아님)' % ob.name)
    return me


def _bm_op(me, e):
    '''Run one topology op on mesh `me` in place (bmesh). Returns a short note.'''
    kind, mode = e.get('kind'), e.get('mode')
    if kind not in KINDS or mode not in MODES:
        _fail('bad-request', 'mesh-op: kind(%s)·mode(%s)' % ('·'.join(KINDS), '·'.join(MODES)))
    if kind not in OPS and e.get('params') is not None:
        _fail('bad-request', 'mesh-op: params는 연산 표의 연산만(%s)' % '·'.join(OPS))
    if kind in OPS and e.get('offset') is not None:
        _fail('bad-request', 'mesh-op %s: offset 없음' % kind)
    pick = set(_ints(e.get('verts'), len(me.vertices), 'verts'))  # verts keep the picked order (merge-first / -last read it)
    bm = bmesh.new()
    try:
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        vs = [bm.verts[i] for i in sorted(pick)]
        es = [ed for ed in bm.edges if ed.verts[0].index in pick and ed.verts[1].index in pick]
        fs = [f for f in bm.faces if all(v.index in pick for v in f.verts)]
        note = ''
        if kind == 'extrude':
            off = _vec(e.get('offset') if e.get('offset') is not None else [0, 0, 0])
            if mode == 'face':
                if not fs:
                    _fail('bad-request', '면 밀어내기: 고른 면이 없어요')
                r = bmesh.ops.extrude_face_region(bm, geom=fs)
                bmesh.ops.delete(bm, geom=fs, context='FACES')
            elif mode == 'edge':
                if not es:
                    _fail('bad-request', '변 밀어내기: 고른 변이 없어요')
                r = bmesh.ops.extrude_edge_only(bm, edges=es)
            else:
                r = bmesh.ops.extrude_vert_indiv(bm, verts=vs)
            new = [g for g in (r.get('geom') or []) + (r.get('verts') or []) if isinstance(g, bmesh.types.BMVert)]
            bmesh.ops.translate(bm, verts=list(dict.fromkeys(new)), vec=off)
            note = 'extrude %s %d' % (mode, len(new))
        elif kind in OPS:
            needs, p = table_params(kind, mode, e.get('params'), e.get('verts'))
            note = _run_table(bm, kind, needs, p, vs, es, fs)
        elif kind == 'merge':
            if len(vs) < 2:
                _fail('bad-request', '합치기: 점을 둘 이상 골라요')
            c = sum((v.co for v in vs), vs[0].co * 0) / len(vs)
            bmesh.ops.pointmerge(bm, verts=vs, merge_co=c)
            note = 'merge %d' % len(vs)
        else:
            if not es:
                _fail('bad-request', '나누기: 고른 변이 없어요(양 끝 점이 모두 골라진 변)')
            bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
            note = 'subdivide %d' % len(es)
        bm.to_mesh(me)
    finally:
        bm.free()
    fault = os.environ.get('CW_MESH_FAULT', '')  # TEST ONLY: simulate a Blender that drops a layer ('drop:<name>') — proves the refusal path
    if fault.startswith('drop:') and me.attributes.get(fault[5:]) is not None:
        me.attributes.remove(me.attributes[fault[5:]])
    me.update()
    return note


def _try(ob, e, geometry=False):
    '''Dry run of a topology op on a throw-away copy: would it run, and would every attribute stay? The scene does not change.'''
    if not isinstance(e, dict) or e.get('op') != 'mesh-op':
        _fail('bad-request', 'try: mesh-op 하나')
    me = _check(ob, e)
    tmp = me.copy()
    try:
        before, empty = attrs_of(me), _defaults_only(me)
        try:
            note = _bm_op(tmp, e)
        except _Ctx.Fail as f:
            return {'ok': False, 'why': str(f)}
        lost = lost_attrs(before, empty, tmp)
        if lost:
            return {'ok': False, 'why': '이 연산은 속성 %s을(를) 잃어요 — 근사하거나 지우지 않고 거절해요(Blender 창에서 고쳐요)' % ', '.join('%s(%s·%s)' % tuple(a) for a in lost)}
        out = {'ok': True, 'note': note, 'counts': [len(tmp.vertices), len(tmp.edges), len(tmp.polygons)]}
        if geometry and len(tmp.vertices) <= MAX_VERTS:  # D8-OPS preview: the throw-away copy's result (local points + edges) — the scene is not changed
            np = _np()
            co = np.empty(len(tmp.vertices) * 3, np.float32); tmp.vertices.foreach_get('co', co)
            ev = np.empty(len(tmp.edges) * 2, np.int32); tmp.edges.foreach_get('vertices', ev)
            out.update({'co': [float(x) for x in co], 'edges': ev.tolist()})
        return out
    finally:
        bpy.data.meshes.remove(tmp)


def apply(e):
    op = e.get('op')
    ob = _obj(e.get('object'))
    if op == 'mesh-verts':
        me = _check(ob, e)
        vs = _ints(e.get('verts'), len(me.vertices), 'verts')
        co = e.get('co')
        import math
        if not isinstance(co, list) or len(co) != 3 * len(vs) or not all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in co):
            _fail('bad-request', 'mesh-verts: co(점마다 x·y·z)')
        for k, i in enumerate(vs):
            me.vertices[i].co = (co[3 * k], co[3 * k + 1], co[3 * k + 2])
        me.update()
        ob.update_tag()
        return 'mesh-verts %s %d' % (ob.name, len(vs))
    if op == 'mesh-op':
        me = _check(ob, e)
        ck = e.get('ckpt')
        if not isinstance(ck, str) or not _NAME.match(ck):
            _fail('bad-request', 'mesh-op: ckpt(글자·숫자·._- 80자까지)')
        before, empty, from_topo, from_state = attrs_of(me), _defaults_only(me), topo_of(me), state_fp(me)
        keep = me.copy()  # undo checkpoint: this mesh only (not the whole .blend), in memory, 0 users → never saved in the scene
        saved = _ckpt_path(e, ck)
        try:
            note = None
            if saved and os.path.isfile(saved):
                note = _load_after(ob, me, saved, from_state, _op_key(e))  # replay = the exact result written the first time (None = not for this state)
            if note is None:
                note = _bm_op(ob.data, e)
            lost = lost_attrs(before, empty, ob.data)
            if lost:
                _fail('unsupported', '이 연산은 속성 %s을(를) 잃어 되돌렸어요 — 근사하거나 지우지 않음' % ', '.join(a[0] for a in lost))
            if saved and not os.path.isfile(saved):
                _write_after(ob.data, saved, from_state, _op_key(e))
        except BaseException as x:
            _swap(ob.data, keep)  # nothing half-done: the mesh is back as it was, no checkpoint registered
            if isinstance(x, _Ctx.Fail):
                raise
            _fail('blender-error', '메시 연산을 끝내지 못해 되돌렸어요: %s: %s' % (type(x).__name__, x))
        _drop(ck)
        _CKPT[ck] = {'keep': keep, 'after': state_fp(ob.data), 'dir': e.get('meshDir') if saved else None, 'verts': len(keep.vertices)}
        _evict()
        ob.update_tag()
        return '%s %s' % (note, ob.name)
    if op == 'mesh-restore':
        ck = e.get('ckpt')
        if not isinstance(ck, str) or not _NAME.match(ck):
            _fail('bad-request', 'mesh-restore: ckpt')
        if ob.type != 'MESH' or ob.data is None:
            _fail('unsupported', '메시 물체가 아니에요')
        c = _CKPT.get(ck)
        if c is None:
            _fail('not-found', '되돌릴 메시 체크포인트가 없어요(%s) — 사본을 다시 열고 기록을 다시 적용해요' % ck)
        if state_fp(ob.data) != c['after']:  # someone changed this mesh after the op (e.g. a person in a Blender window) — do not throw that away
            _fail('conflict', 'needs-person: %s 메시가 그 연산 결과와 달라요(그 뒤 다른 곳에서 고침) — 되돌리면 그 고침이 사라져서 멈췄어요' % ob.name)
        keep = c['keep']
        if keep is None:
            keep = _load_before(ob.data, c['file'], c['before'])
        _swap(ob.data, keep)
        del _CKPT[ck]
        ob.update_tag()
        return 'mesh-restore %s' % ob.name
    _fail('bad-request', '모르는 메시 편집: %s' % op)


def _swap(cur, keep):
    '''`keep` takes `cur`'s place for every user (objects sharing the mesh too) and its name; `cur` is removed.'''
    if cur == keep:
        return
    name = cur.name
    cur.user_remap(keep)
    bpy.data.meshes.remove(cur)
    keep.name = name


# ---------- result checkpoints on disk (bmesh element order is not the same from run to run — 5.3 measured: extrude_face_region's new
# edges / faces come out in another order in another process). The first run writes ONLY the resulting mesh datablock (materials
# stripped, so nothing else is copied) to <meshDir>/<ckpt>.mesh.blend in the app-managed folder the host names; reopening the copy and
# replaying the journal loads that exact result, so indices picked after it still mean the same points.
def _op_key(e):
    key = {k: e.get(k) for k in ('object', 'topo', 'kind', 'mode', 'verts', 'offset')}
    if 'params' in e:  # table ops only — absent for extrude / merge / subdivide, so their keys (and files already written) stay the same
        key['params'] = e['params']
    return json.dumps(key, sort_keys=True)


def _ckpt_path(e, ck):
    d = e.get('meshDir')
    if not isinstance(d, str) or not d or not os.path.isabs(d):
        return None
    return os.path.join(d, ck + '.mesh.blend')


def _write_mesh(me, path, props):
    '''Write ONE mesh datablock to its own small .blend. Material slots are kept as empty slots (so each face's material number stays)
    — no material is copied; loading puts the live object's materials back by slot.'''
    c = me.copy()
    try:
        for i in range(len(c.materials)):
            c.materials[i] = None
        for k, v in props.items():
            c[k] = v
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + '.%d.tmp' % os.getpid()
        try:
            bpy.data.libraries.write(tmp, {c}, fake_user=True, compress=True)
            os.replace(tmp, path)
        finally:
            if os.path.exists(tmp):
                os.remove(tmp)
    finally:
        bpy.data.meshes.remove(c)


def _write_after(me, path, from_state, key):
    _write_mesh(me, path, {'cw_from_state': from_state, 'cw_op': key, 'cw_state': state_fp(me)})


def _read_mesh(path, live, props):
    '''Load the one mesh of a checkpoint file and check it carries exactly `props` (and its own state); live = the mesh whose material
    slots it takes. Returns the mesh, or None when the file is not for this (the mesh is not kept).'''
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        if not src.meshes:
            _fail('not-found', '메시 체크포인트 파일이 비었어요: %s' % os.path.basename(path))
        dst.meshes = [src.meshes[0]]
    got = dst.meshes[0]
    ok = all(got.get(k) == v for k, v in props.items()) and got.get('cw_state') is not None and len(got.materials) == len(live.materials)
    if ok:
        want = got['cw_state']
        for k in list(props) + ['cw_state']:
            if k in got:
                del got[k]
        ok = state_fp(got) == want
    if not ok:
        bpy.data.meshes.remove(got)
        return None
    got.use_fake_user = False
    for i, m in enumerate(live.materials):
        got.materials[i] = m
    return got


def _load_after(ob, me, path, from_state, key):
    '''Replay a topology op from its result file — only if the file was written from exactly this mesh state (topology AND values)
    by exactly this op; otherwise None (the op runs again on what is there now, the file is left as it is).'''
    got = _read_mesh(path, me, {'cw_from_state': from_state, 'cw_op': key})
    if got is None:
        return None
    _swap(me, got)
    return 'replay %s' % os.path.basename(path)


def _load_before(live, path, state):
    got = _read_mesh(path, live, {}) if path and os.path.isfile(path) else None
    if got is None or state_fp(got) != state:
        if got is not None:
            bpy.data.meshes.remove(got)
        _fail('not-found', '되돌릴 메시 체크포인트 파일이 없거나 달라요 — 사본을 다시 열고 기록을 다시 적용해요')
    return got
