# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — blender_sidecar.py와 같은 경계(docs/working/BLENDER_EMBED_LICENSE_20261117.md).
'''D8-B·C (승인 명세 docs/working/spec/D1-D9_APPROVED_20261202.html D8 · 사용자 2026-12-03 "명세상 막힌 것은 적용해"):
the app's 3D viewport edits the REAL mesh of the open (work-owned) copy — vertices / edges / faces — through bmesh. Blender is not
re-implemented: the app only says which elements (by index, guarded by the topology fingerprint they were picked on) and what to do.

Requests / ops (reached only through blender_sidecar.py 'mesh' and 'edit'; no code from requests is evaluated):
  mesh          {object, try?: edit}        → the base (pre-modifier) mesh: local points, edges, faces, world matrix, topology fingerprint,
                                              attributes, vertex groups, and why it cannot be edited here (unsupported). With try: run that
                                              topology op on a throw-away copy and say whether it would keep every attribute (scene unchanged).
  mesh-verts    {object, topo, verts, co}   → set those points (local, absolute). Inverse = mesh-verts with the previous values (exact).
  mesh-op       {object, topo, kind, mode, verts, offset?, ckpt}
                kind extrude (mode vert = each point · edge = edges whose both ends are picked · face = region of faces whose points are all picked,
                then the new points moved by offset) · merge (picked points into one at their centre) · subdivide (picked edges, one cut, grid fill).
                Before it runs, the mesh datablock is copied (the asset checkpoint, in memory only — never written: 0 users).
  mesh-restore  {object, ckpt}              → inverse of mesh-op: the checkpoint copy takes the mesh's place for every user, with the same name.

Index safety: vertex indices are not permanent IDs. Every op carries `topo` (the fingerprint the indices were picked on); if the mesh
now has another topology the op is refused (not-found), never applied to whatever those indices mean now.
Refused plainly (code unsupported, never approximated or stripped): not a mesh, linked / override data, shape keys, a Multiresolution
modifier, more than MAX_VERTS points, or a topology op that would lose an attribute (checked on a copy before, and again after).
Undo checkpoints (the mesh before an op) live only in memory while this file is open (open/close clears them). The RESULT of a topology op
is written once, mesh datablock only, to <meshDir>/<ckpt>.mesh.blend (meshDir = the app-managed folder, set by the host — never by the
screen): bmesh gives new elements in a different order from run to run, so replay loads that exact result instead of running the op again.
Without meshDir (tests) the op simply runs again.
'''
import hashlib
import json
import os
import re

import bpy
import bmesh

MAX_VERTS = 65536        # points the app's edit mode reads at once (beyond this: edit in the Blender window — D8-A)
MAX_PICK = 20000         # points one op may name
KINDS = ('extrude', 'merge', 'subdivide')
MODES = ('vert', 'edge', 'face')
MESH_OPS = ('mesh-verts', 'mesh-op', 'mesh-restore')
_NAME = re.compile(r'^[A-Za-z0-9._-]{1,80}$')


class _Ctx:
    Fail = None


def setup(fail):
    _Ctx.Fail = fail


def _fail(code, msg):
    raise _Ctx.Fail(code, msg)


_CKPT = {}   # ckpt id -> Mesh datablock copy (0 users) — cleared on open / close


def reset():
    _CKPT.clear()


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


def read(req):
    ob = _obj(req.get('object'))
    if req.get('try') is not None:
        return {'type': 'mesh', 'object': ob.name, 'try': _try(ob, req.get('try'))}
    bad = why_not(ob)
    out = {'type': 'mesh', 'object': ob.name, 'unsupported': bad}
    if ob.type != 'MESH' or ob.data is None:
        return out
    me = ob.data
    out.update({'mesh': me.name, 'users': me.users, 'topo': topo_of(me), 'counts': [len(me.vertices), len(me.edges), len(me.polygons)],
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
    pick = set(_ints(e.get('verts'), len(me.vertices), 'verts'))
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
    me.update()
    return note


def _try(ob, e):
    '''Dry run of a topology op on a throw-away copy: would it run, and would every attribute stay? The scene does not change.'''
    if not isinstance(e, dict) or e.get('op') != 'mesh-op':
        _fail('bad-request', 'try: mesh-op 하나')
    me = _check(ob, e)
    tmp = me.copy()
    try:
        before = attrs_of(me)
        try:
            note = _bm_op(tmp, e)
        except _Ctx.Fail as f:
            return {'ok': False, 'why': str(f)}
        lost = [a for a in before if a not in attrs_of(tmp)]
        if lost:
            return {'ok': False, 'why': '이 연산은 속성 %s을(를) 잃어요 — 근사하거나 지우지 않고 거절해요(Blender 창에서 고쳐요)' % ', '.join('%s(%s·%s)' % tuple(a) for a in lost)}
        return {'ok': True, 'note': note, 'counts': [len(tmp.vertices), len(tmp.edges), len(tmp.polygons)]}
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
        before, from_topo = attrs_of(me), topo_of(me)
        keep = me.copy()  # undo checkpoint: this mesh only (not the whole .blend), in memory, 0 users → never saved in the scene
        saved = _ckpt_path(e, ck)
        try:
            if saved and os.path.isfile(saved):
                note = _load_after(ob, me, saved, from_topo, _op_key(e))  # replay = the exact result written the first time
            else:
                note = _bm_op(me, e)
        except BaseException:
            _swap(ob.data, keep)
            raise
        lost = [a for a in before if a not in attrs_of(ob.data)]
        if lost:
            _swap(ob.data, keep)
            _fail('unsupported', '이 연산은 속성 %s을(를) 잃어 되돌렸어요 — 근사하거나 지우지 않음' % ', '.join(a[0] for a in lost))
        if saved and not os.path.isfile(saved):
            _write_after(ob.data, saved, from_topo, _op_key(e))
        old = _CKPT.pop(ck, None)
        if old is not None and old != keep:
            try:
                if old.users == 0:
                    bpy.data.meshes.remove(old)
            except ReferenceError:
                pass
        _CKPT[ck] = keep
        ob.update_tag()
        return '%s %s' % (note, ob.name)
    if op == 'mesh-restore':
        ck = e.get('ckpt')
        keep = _CKPT.get(ck) if isinstance(ck, str) else None
        try:
            alive = keep is not None and keep.name is not None
        except ReferenceError:
            alive = False
        if not alive:
            _fail('not-found', '되돌릴 메시 체크포인트가 없어요(%s) — 사본을 다시 열고 기록을 다시 적용해요' % ck)
        if ob.type != 'MESH' or ob.data is None:
            _fail('unsupported', '메시 물체가 아니에요')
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
    return json.dumps({k: e.get(k) for k in ('object', 'topo', 'kind', 'mode', 'verts', 'offset')}, sort_keys=True)


def _ckpt_path(e, ck):
    d = e.get('meshDir')
    if not isinstance(d, str) or not d or not os.path.isabs(d):
        return None
    return os.path.join(d, ck + '.mesh.blend')


def _write_after(me, path, from_topo, key):
    c = me.copy()
    try:
        c.materials.clear()
        c['cw_from_topo'] = from_topo
        c['cw_op'] = key
        c['cw_topo'] = topo_of(me)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + '.%d.tmp' % os.getpid()
        bpy.data.libraries.write(tmp, {c}, fake_user=True, compress=True)
        os.replace(tmp, path)
    finally:
        bpy.data.meshes.remove(c)


def _load_after(ob, me, path, from_topo, key):
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        if not src.meshes:
            _fail('not-found', '메시 체크포인트 파일이 비었어요: %s' % os.path.basename(path))
        dst.meshes = [src.meshes[0]]
    got = dst.meshes[0]
    ok = got.get('cw_from_topo') == from_topo and got.get('cw_op') == key and got.get('cw_topo') == topo_of(got)
    if not ok:
        bpy.data.meshes.remove(got)
        _fail('conflict', '메시 체크포인트(%s)가 이 편집의 것이 아니에요 — 다시 적용하지 않음' % os.path.basename(path))
    for k in ('cw_from_topo', 'cw_op', 'cw_topo'):
        del got[k]
    got.use_fake_user = False
    for m in me.materials:
        got.materials.append(m)
    _swap(me, got)
    return 'replay %s' % os.path.basename(path)
