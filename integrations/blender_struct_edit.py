# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — blender_sidecar.py와 같은 경계(docs/working/BLENDER_EMBED_LICENSE_20261117.md).
'''BLEND-ALL-01 (사용자 2026-11-18 22:07 "앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자"):
structural edits of the embedded Blender scene, each with an exact inverse computed from the live scene BEFORE it is applied.

Ops (all reached only through blender_sidecar.py 'edit' / 'invert'; no code from requests is evaluated):
  node-add      {ref, type, name, location?, settings?, inputs?, links?}   → inverse node-remove
  node-remove   {ref, node}                                               → inverse node-add (type, settings, input values, links, location)
  node-mute     {ref, node, mute}                                         → inverse node-mute (previous)
  node-setting  {ref, node, prop: operation|data_type|domain, value}      → inverse node-setting (previous) — refused if links would drop
  mod-add       {object, type, name, index?, props?, group?, inputs?}     → inverse mod-remove
  mod-remove    {object, modifier}                                        → inverse mod-add (type, index, simple props, ID props by name, GN group + inputs)
  mod-on        {object, modifier, viewport, render}                      → inverse mod-on (previous)
  mod-move      {object, modifier, index}                                 → inverse mod-move (previous index)
  set-material  {object, slot, material|null}                             → inverse set-material (previous)
  obj-add       {kind, name, location?, rotation?, scale?}                → inverse obj-remove (only objects this module added)
  obj-remove    {object}                                                  → inverse obj-add (same kind/name/transform)
  set-hidden    {object, viewport, render}                                → inverse set-hidden (previous)
  set-parent    {object, parent|null, parentInverse?, basis?}             → inverse set-parent (previous parent, matrix_parent_inverse, basis)

Limits said plainly: zone nodes (simulation/repeat/for-each), group input/output and group nodes are not added or removed;
modifiers whose pointer props point at data other than objects/textures/collections/node groups are not removed; objects not added
here are not removed (their mesh data would be lost — no exact inverse).
'''
import math

import bpy

STRUCT_OPS = ('node-add', 'node-remove', 'node-mute', 'node-setting', 'mod-add', 'mod-remove', 'mod-on', 'mod-move',
              'set-material', 'obj-add', 'obj-remove', 'set-hidden', 'set-parent')
NODE_PREFIXES = ('GeometryNode', 'FunctionNode', 'ShaderNodeMath', 'ShaderNodeVectorMath', 'ShaderNodeMapRange', 'ShaderNodeClamp',
                 'ShaderNodeValue', 'ShaderNodeCombineXYZ', 'ShaderNodeSeparateXYZ', 'ShaderNodeMix', 'ShaderNodeFloatCurve', 'NodeReroute')
NODE_REFUSED = ('GeometryNodeGroup', 'GeometryNodeSimulationInput', 'GeometryNodeSimulationOutput', 'GeometryNodeRepeatInput',
                'GeometryNodeRepeatOutput', 'GeometryNodeForeachGeometryElementInput', 'GeometryNodeForeachGeometryElementOutput',
                'GeometryNodeBake', 'GeometryNodeMenuSwitch', 'GeometryNodeCaptureAttribute')
NODE_PROPS = ('operation', 'data_type', 'domain')
# MAT-NODES-01: shader (material) node trees — any ShaderNode* except the ones whose state is more than plain values
# (an image, a colour ramp, curves, a script, an inner group): those cannot be put back exactly, so they are neither added nor removed here.
SHADER_REFUSED = ('ShaderNodeGroup', 'ShaderNodeCustomGroup', 'ShaderNodeTexImage', 'ShaderNodeTexEnvironment', 'ShaderNodeValToRGB',
                  'ShaderNodeRGBCurve', 'ShaderNodeVectorCurve', 'ShaderNodeFloatCurve', 'ShaderNodeScript', 'ShaderNodeTexIES',
                  'ShaderNodeTexPointDensity', 'ShaderNodeOutputAOV', 'ShaderNodeAttribute')
MOD_TYPES = ('SUBSURF', 'BEVEL', 'ARRAY', 'SOLIDIFY', 'DISPLACE', 'SMOOTH', 'MIRROR', 'DECIMATE', 'WIREFRAME', 'TRIANGULATE',
             'SIMPLE_DEFORM', 'CAST', 'WAVE', 'REMESH', 'NODES')
ID_POINTERS = {'Object': 'objects', 'Texture': 'textures', 'Collection': 'collections', 'NodeTree': 'node_groups'}
OBJ_KINDS = ('cube', 'uv-sphere', 'ico-sphere', 'plane', 'cylinder', 'cone', 'empty')
ADDED_TAG = 'cw_added_kind'
VALUE_TYPES = ('VALUE', 'INT', 'BOOLEAN', 'VECTOR', 'RGBA', 'ROTATION')


class _Ctx:
    '''Filled by blender_sidecar.py (Fail, _resolve, helpers) so this module shares one error type and one GN resolver.'''
    Fail = None
    resolve = None
    coerce = None
    plain = None
    base = None


def setup(fail, resolve, coerce, plain):
    _Ctx.Fail, _Ctx.resolve, _Ctx.coerce, _Ctx.plain = fail, resolve, coerce, plain


def _fail(code, msg):
    raise _Ctx.Fail(code, msg)


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _vec(v, n=3):
    return isinstance(v, list) and len(v) == n and all(_num(x) for x in v)


def _text(v, mx=128):
    return isinstance(v, str) and 0 < len(v) <= mx


def _obj(name):
    ob = bpy.data.objects.get(name) if isinstance(name, str) else None
    if ob is None:
        _fail('not-found', '물체 없음: %s' % name)
    return ob


def _modifier(ob, name):
    m = ob.modifiers.get(name) if isinstance(name, str) else None
    if m is None:
        _fail('not-found', '수정자 없음: %s.%s' % (ob.name, name))
    return m


def _tree(e):
    return _Ctx.resolve(e.get('ref'))[2]


def _gnode(tree, name):
    n = tree.nodes.get(name) if isinstance(name, str) else None
    if n is None:
        _fail('not-found', '노드 없음: %s' % name)
    return n


def is_shader(tree):
    return getattr(tree, 'bl_idname', '') == 'ShaderNodeTree'


def _addable(bl_idname, tree=None):
    if not isinstance(bl_idname, str):
        return False
    if tree is not None and is_shader(tree):
        return (bl_idname.startswith('ShaderNode') or bl_idname == 'NodeReroute') and bl_idname not in SHADER_REFUSED
    return bl_idname.startswith(NODE_PREFIXES) and bl_idname not in NODE_REFUSED


def _base_props():
    if _Ctx.base is None:
        _Ctx.base = set(p.identifier for p in bpy.types.Node.bl_rna.properties)
    return _Ctx.base


def _own_props(n, kinds):
    '''A node's own plain settings (not the ones every node has): writable, not arrays, not flags.'''
    base = _base_props()
    out = []
    for p in n.bl_rna.properties:
        if p.identifier in base or p.is_readonly or p.type not in kinds or getattr(p, 'is_hidden', False):
            continue
        if getattr(p, 'is_enum_flag', False) or getattr(p, 'array_length', 0) > 0:
            continue
        out.append(p)
    return out


def node_enum_props(n, tree):
    '''The choice settings node-setting may change: Geometry Nodes — operation · data_type · domain; shader nodes — every choice setting of the node.'''
    if is_shader(tree):
        return [p.identifier for p in _own_props(n, ('ENUM',))][:8]
    out = []
    for prop in NODE_PROPS:
        rp = n.bl_rna.properties.get(prop)
        if rp is not None and rp.type == 'ENUM' and not rp.is_readonly:
            out.append(prop)
    return out


def _shader_exact(n):
    '''Refuse (Fail) when a shader node holds state that plain values cannot put back: a pointer (image, object, inner tree, ramp, curves) or an array setting.'''
    base = _base_props()
    for p in n.bl_rna.properties:
        if p.identifier in base or p.identifier == 'rna_type':
            continue
        if p.type == 'POINTER' and getattr(n, p.identifier, None) is not None:
            _fail('unsupported', '이 노드는 값만으로 되살릴 수 없어 빼지 않음(%s.%s)' % (n.name, p.identifier))
        if p.type == 'COLLECTION' and len(getattr(n, p.identifier, []) or []):
            _fail('unsupported', '이 노드는 값만으로 되살릴 수 없어 빼지 않음(%s.%s)' % (n.name, p.identifier))
        if p.type in ('INT', 'FLOAT', 'BOOLEAN') and getattr(p, 'array_length', 0) > 0 and not p.is_readonly:
            _fail('unsupported', '이 노드는 값만으로 되살릴 수 없어 빼지 않음(%s.%s)' % (n.name, p.identifier))


def _shader_settings(n):
    '''Every plain setting of a shader node that differs from its default, as text (node-add parses it back by the setting's kind).'''
    out = {}
    for p in _own_props(n, ('ENUM', 'BOOLEAN', 'INT', 'FLOAT', 'STRING')):
        v = getattr(n, p.identifier)
        if p.type == 'STRING':
            if v == '':
                continue
            if len(v) > 64:
                _fail('unsupported', '이 노드는 값만으로 되살릴 수 없어 빼지 않음(%s.%s 글이 김)' % (n.name, p.identifier))
        out[p.identifier] = repr(float(v)) if p.type == 'FLOAT' else str(v)
    return out


def _set_setting(n, k, v):
    p = n.bl_rna.properties.get(k)
    if p is None or p.is_readonly:
        _fail('bad-request', '모르는 노드 설정: %s' % k)
    try:
        if p.type == 'BOOLEAN':
            setattr(n, k, v == 'True')
        elif p.type == 'INT':
            setattr(n, k, int(v))
        elif p.type == 'FLOAT':
            setattr(n, k, float(v))
        else:
            setattr(n, k, v)
    except (TypeError, ValueError) as err:
        _fail('bad-request', '%s.%s에 쓸 수 없는 값: %s (%s)' % (n.name, k, v, err))


def _sock_index(socks, s):
    for i, x in enumerate(socks):
        if x == s:
            return i
    return -1


def _link_ref(l):
    return {'from': {'node': l.from_node.name, 'socket': l.from_socket.name, 'dir': 'out', 'index': _sock_index(l.from_node.outputs, l.from_socket)},
            'to': {'node': l.to_node.name, 'socket': l.to_socket.name, 'dir': 'in', 'index': _sock_index(l.to_node.inputs, l.to_socket)}}


def _node_links(tree, node):
    return [_link_ref(l) for l in tree.links if l.from_node == node or l.to_node == node]


def _snapshot_node(tree, n):
    shader = is_shader(tree)
    if shader:
        _shader_exact(n)
    settings = _shader_settings(n) if shader else {p: str(getattr(n, p)) for p in NODE_PROPS if hasattr(n, p)}
    ins = []
    for i, s in enumerate(n.inputs):
        if hasattr(s, 'default_value') and str(getattr(s, 'type', '')) in VALUE_TYPES:
            pv = _Ctx.plain(s.default_value)
            if pv is not None:
                ins.append({'index': i, 'value': pv})
    out = {'type': n.bl_idname, 'name': n.name, 'location': [round(float(n.location[0]), 3), round(float(n.location[1]), 3)],
           'settings': settings, 'inputs': ins, 'links': _node_links(tree, n)}
    if shader:  # a Value / RGB node keeps its value on the output socket
        outs = []
        for i, sk in enumerate(n.outputs):
            if len(n.inputs) == 0 and hasattr(sk, 'default_value') and str(getattr(sk, 'type', '')) in VALUE_TYPES:
                pv = _Ctx.plain(sk.default_value)
                if pv is not None:
                    outs.append({'index': i, 'value': pv})
        if outs:
            out['outputs'] = outs
    if n.mute:
        out['mute'] = True
    return out


def _simple_props(m):
    out = {}
    for p in m.bl_rna.properties:
        k = p.identifier
        if k in ('rna_type', 'name', 'type', 'show_viewport', 'show_render', 'show_in_editmode', 'show_on_cage', 'show_expanded',
                 'is_active', 'is_override_data', 'use_apply_on_spline', 'persistent_uid', 'node_group', 'execution_time') or p.is_readonly:
            continue
        try:
            v = getattr(m, k)
        except Exception:  # noqa: BLE001
            continue
        if p.type == 'POINTER':
            if v is None:
                continue
            if not isinstance(v, bpy.types.ID):
                continue
            kind = v.bl_rna.identifier
            base = next((b for b, coll in ID_POINTERS.items() if kind == b or kind.endswith(b) or isinstance(v, getattr(bpy.types, b))), None)
            if base is None:
                _fail('unsupported', '되돌릴 수 없는 수정자 연결(%s → %s)이 있어 빼지 않음' % (k, kind))
            out[k] = {'id': base, 'name': v.name}
        elif p.type in ('BOOLEAN', 'INT', 'FLOAT', 'ENUM', 'STRING'):
            if p.type == 'ENUM' and getattr(p, 'is_enum_flag', False):
                out[k] = {'flags': sorted(v)}
            elif p.type in ('INT', 'FLOAT') and getattr(p, 'array_length', 0) > 0:
                out[k] = [float(x) for x in v]
            else:
                out[k] = v if not isinstance(v, float) else round(v, 7)
    return out


def _apply_props(m, props):
    if not isinstance(props, dict):
        return
    for k, v in props.items():
        if not isinstance(k, str) or not hasattr(m, k):
            _fail('bad-request', '모르는 수정자 속성: %s' % k)
        if isinstance(v, dict) and 'id' in v:
            coll = getattr(bpy.data, ID_POINTERS.get(v['id'], ''), None)
            target = coll.get(v.get('name')) if coll is not None else None
            if target is None:
                _fail('not-found', '수정자 연결 대상 없음: %s' % v.get('name'))
            setattr(m, k, target)
        elif isinstance(v, dict) and 'flags' in v:
            setattr(m, k, set(v['flags']))
        else:
            setattr(m, k, v)


def _mod_inputs(m):
    if m.type != 'NODES' or m.node_group is None:
        return None
    out = {}
    for it in m.node_group.interface.items_tree:
        if getattr(it, 'item_type', '') == 'SOCKET' and it.in_out == 'INPUT':
            try:
                v = m[it.identifier]
            except (KeyError, TypeError):
                continue
            pv = _Ctx.plain(v)
            if pv is not None:
                out[it.name] = pv
    return out


def _set_mod_inputs(m, inputs):
    if not isinstance(inputs, dict) or m.node_group is None:
        return
    for it in m.node_group.interface.items_tree:
        if getattr(it, 'item_type', '') == 'SOCKET' and it.in_out == 'INPUT' and it.name in inputs:
            try:
                cur = m[it.identifier]
            except (KeyError, TypeError):
                continue
            m[it.identifier] = _Ctx.coerce(cur, inputs[it.name])


def _mesh_for(kind, name):
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == 'cube':
        bmesh.ops.create_cube(bm, size=2.0)
    elif kind == 'uv-sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=1.0)
    elif kind == 'ico-sphere':
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    elif kind == 'plane':
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    elif kind == 'cylinder':
        bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=1.0, radius2=1.0, depth=2.0)
    elif kind == 'cone':
        bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=1.0, radius2=0.0, depth=2.0)
    bm.to_mesh(me)
    bm.free()
    return me


def _matrix16(mx):
    return [round(float(mx[r][c]), 9) for r in range(4) for c in range(4)]


def _from16(v):
    from mathutils import Matrix
    return Matrix([v[0:4], v[4:8], v[8:12], v[12:16]])


def _basis(ob):
    return {'location': [float(x) for x in ob.location], 'rotation': [float(x) for x in ob.rotation_euler], 'scale': [float(x) for x in ob.scale]}


def _check(e):
    op = e.get('op')
    if op in ('node-add', 'node-remove', 'node-mute', 'node-setting'):
        if not isinstance(e.get('ref'), dict):
            _fail('bad-request', '%s: ref 없음' % op)
    if op == 'node-add' and not ((_addable(e.get('type')) or _addable(e.get('type'), _tree(e))) and _text(e.get('name'))):
        _fail('unsupported' if _text(e.get('type')) else 'bad-request', 'node-add: 더할 수 있는 노드 종류·이름(%s)' % e.get('type'))
    if op in ('node-remove', 'node-mute', 'node-setting') and not _text(e.get('node')):
        _fail('bad-request', '%s: node' % op)
    if op == 'node-mute' and not isinstance(e.get('mute'), bool):
        _fail('bad-request', 'node-mute: mute(참/거짓)')
    if op == 'node-setting' and not (_text(e.get('prop'), 64) and _text(e.get('value'), 64)):
        _fail('bad-request', 'node-setting: prop(operation·data_type·domain)·value')
    if op == 'mod-add' and not (e.get('type') in MOD_TYPES and _text(e.get('name')) and _text(e.get('object'))):
        _fail('unsupported' if _text(e.get('type')) else 'bad-request', 'mod-add: 더할 수 있는 수정자 종류(%s)·이름·물체' % e.get('type'))
    if op in ('mod-remove', 'mod-on', 'mod-move') and not (_text(e.get('object')) and _text(e.get('modifier'))):
        _fail('bad-request', '%s: object·modifier' % op)
    if op == 'mod-on' and not (isinstance(e.get('viewport'), bool) and isinstance(e.get('render'), bool)):
        _fail('bad-request', 'mod-on: viewport·render(참/거짓)')
    if op == 'mod-move' and not (isinstance(e.get('index'), int) and not isinstance(e.get('index'), bool) and e['index'] >= 0):
        _fail('bad-request', 'mod-move: index')
    if op == 'set-material' and not (_text(e.get('object')) and isinstance(e.get('slot'), int) and not isinstance(e.get('slot'), bool) and e['slot'] >= 0 and (e.get('material') is None or _text(e.get('material')))):
        _fail('bad-request', 'set-material: object·slot·material(이름 또는 null)')
    if op == 'obj-add' and not (e.get('kind') in OBJ_KINDS and _text(e.get('name')) and all(e.get(k) is None or _vec(e.get(k)) for k in ('location', 'rotation', 'scale'))):
        _fail('bad-request', 'obj-add: kind(%s)·name·location/rotation/scale[3]' % '·'.join(OBJ_KINDS))
    if op in ('obj-remove', 'set-hidden', 'set-parent') and not _text(e.get('object')):
        _fail('bad-request', '%s: object' % op)
    if op == 'set-hidden' and not (isinstance(e.get('viewport'), bool) and isinstance(e.get('render'), bool)):
        _fail('bad-request', 'set-hidden: viewport·render(참/거짓)')
    if op == 'set-parent' and not ((e.get('parent') is None or _text(e.get('parent'))) and (e.get('parentInverse') is None or (isinstance(e['parentInverse'], list) and len(e['parentInverse']) == 16 and all(_num(x) for x in e['parentInverse'])))):
        _fail('bad-request', 'set-parent: parent(이름 또는 null)·parentInverse[16]')


def inverse(e):
    '''The edit that undoes e, from the scene as it is now (before e). Raises Fail when e cannot be applied or undone exactly.'''
    _check(e)
    op = e['op']
    if op == 'node-add':
        t = _tree(e)
        if not _addable(e['type'], t):
            _fail('unsupported', 'node-add: 이 노드 트리에 더할 수 없는 종류(%s)' % e['type'])
        if t.nodes.get(e['name']) is not None:
            _fail('bad-request', '같은 이름 노드가 이미 있음: %s' % e['name'])
        return {'op': 'node-remove', 'ref': e['ref'], 'node': e['name']}
    if op == 'node-remove':
        t = _tree(e)
        n = _gnode(t, e['node'])
        if not _addable(n.bl_idname, t):
            _fail('unsupported', '이 노드는 빼지 않음(그룹 입출력·그룹·영역 노드 · 재질에서는 이미지·램프·곡선 노드): %s(%s)' % (n.name, n.bl_idname))
        snap = _snapshot_node(t, n)
        back = {'op': 'node-add', 'ref': e['ref'], 'type': snap['type'], 'name': snap['name'], 'location': snap['location'],
                'settings': snap['settings'], 'inputs': snap['inputs'], 'links': snap['links']}
        if snap.get('outputs'):
            back['outputs'] = snap['outputs']
        if snap.get('mute'):
            back['mute'] = True
        return back
    if op == 'node-mute':
        n = _gnode(_tree(e), e['node'])
        return {'op': 'node-mute', 'ref': e['ref'], 'node': n.name, 'mute': bool(n.mute)}
    if op == 'node-setting':
        t = _tree(e)
        n = _gnode(t, e['node'])
        if e['prop'] not in node_enum_props(n, t):
            _fail('unsupported' if e['prop'] in NODE_PROPS else 'bad-request', '%s에는 고를 수 있는 설정 %s가 없음' % (n.name, e['prop']))
        return {'op': 'node-setting', 'ref': e['ref'], 'node': n.name, 'prop': e['prop'], 'value': str(getattr(n, e['prop']))}
    if op == 'mod-add':
        ob = _obj(e['object'])
        if ob.modifiers.get(e['name']) is not None:
            _fail('bad-request', '같은 이름 수정자가 이미 있음: %s' % e['name'])
        if ob.type != 'MESH':
            _fail('unsupported', '메시 물체에만 수정자를 더함: %s(%s)' % (ob.name, ob.type))
        if e['type'] == 'NODES' and (not _text(e.get('group')) or bpy.data.node_groups.get(e['group']) is None):
            _fail('not-found', 'GN 수정자에는 있는 그룹 이름이 필요: %s' % e.get('group'))
        return {'op': 'mod-remove', 'object': ob.name, 'modifier': e['name']}
    if op == 'mod-remove':
        ob = _obj(e['object'])
        m = _modifier(ob, e['modifier'])
        if m.type not in MOD_TYPES:
            _fail('unsupported', '이 종류 수정자는 빼지 않음(정확히 되살릴 수 없음): %s(%s)' % (m.name, m.type))
        back = {'op': 'mod-add', 'object': ob.name, 'type': m.type, 'name': m.name, 'index': list(ob.modifiers).index(m),
                'props': _simple_props(m), 'viewport': bool(m.show_viewport), 'render': bool(m.show_render)}
        if m.type == 'NODES':
            if m.node_group is None:
                _fail('unsupported', '그룹 없는 GN 수정자')
            back['group'] = m.node_group.name
            back['inputs'] = _mod_inputs(m) or {}
        return back
    if op == 'mod-on':
        m = _modifier(_obj(e['object']), e['modifier'])
        return {'op': 'mod-on', 'object': e['object'], 'modifier': m.name, 'viewport': bool(m.show_viewport), 'render': bool(m.show_render)}
    if op == 'mod-move':
        ob = _obj(e['object'])
        m = _modifier(ob, e['modifier'])
        if e['index'] >= len(ob.modifiers):
            _fail('bad-request', 'mod-move: index가 수정자 수(%d)를 넘음' % len(ob.modifiers))
        return {'op': 'mod-move', 'object': ob.name, 'modifier': m.name, 'index': list(ob.modifiers).index(m)}
    if op == 'set-material':
        ob = _obj(e['object'])
        slots = getattr(ob, 'material_slots', None)
        if slots is None or e['slot'] >= len(slots):
            _fail('not-found', '재질 칸 없음: %s[%s]' % (ob.name, e['slot']))
        if e['material'] is not None and bpy.data.materials.get(e['material']) is None:
            _fail('not-found', '재질 없음: %s' % e['material'])
        cur = slots[e['slot']].material
        return {'op': 'set-material', 'object': ob.name, 'slot': e['slot'], 'material': cur.name if cur else None}
    if op == 'obj-add':
        if bpy.data.objects.get(e['name']) is not None or bpy.data.meshes.get(e['name']) is not None:
            _fail('bad-request', '같은 이름 물체(또는 메시)가 이미 있음: %s' % e['name'])
        return {'op': 'obj-remove', 'object': e['name']}
    if op == 'obj-remove':
        ob = _obj(e['object'])
        kind = ob.get(ADDED_TAG)
        if kind not in OBJ_KINDS:
            _fail('unsupported', '앱에서 더한 물체만 뺌(사람이 만든 메시는 정확히 되살릴 수 없음): %s' % ob.name)
        if ob.children or ob.modifiers or (getattr(ob, 'material_slots', None) and any(s.material for s in ob.material_slots)):
            _fail('unsupported', '먼저 그 물체의 자식·수정자·재질을 되돌리세요: %s' % ob.name)
        b = _basis(ob)
        return {'op': 'obj-add', 'kind': kind, 'name': ob.name, 'location': b['location'], 'rotation': b['rotation'], 'scale': b['scale']}
    if op == 'set-hidden':
        ob = _obj(e['object'])
        return {'op': 'set-hidden', 'object': ob.name, 'viewport': bool(ob.hide_viewport), 'render': bool(ob.hide_render)}
    if op == 'set-parent':
        ob = _obj(e['object'])
        if e['parent'] is not None:
            p = _obj(e['parent'])
            q = p
            while q is not None:
                if q == ob:
                    _fail('bad-request', '자기 자신이나 자식을 부모로 둘 수 없음: %s → %s' % (ob.name, p.name))
                q = q.parent
        return {'op': 'set-parent', 'object': ob.name, 'parent': ob.parent.name if ob.parent else None,
                'parentInverse': _matrix16(ob.matrix_parent_inverse), 'basis': _basis(ob)}
    _fail('bad-request', '모르는 구조 편집: %s' % op)


def apply(e):
    '''Apply one structural edit. Validates through inverse() first so a bad edit changes nothing.'''
    inverse(e)
    op = e['op']
    if op == 'node-add':
        t = _tree(e)
        try:
            n = t.nodes.new(e['type'])
        except RuntimeError as err:
            _fail('unsupported', '이 노드를 만들 수 없음: %s (%s)' % (e['type'], err))
        n.name = e['name']
        if n.name != e['name']:
            t.nodes.remove(n)
            _fail('bad-request', '이름을 그대로 쓸 수 없음: %s' % e['name'])
        loc = e.get('location')
        if _vec(loc, 2):
            n.location = (float(loc[0]), float(loc[1]))
        shader = is_shader(t)
        for k, v in (e.get('settings') or {}).items():
            if shader:
                if k not in [p.identifier for p in _own_props(n, ('ENUM', 'BOOLEAN', 'INT', 'FLOAT', 'STRING'))]:
                    t.nodes.remove(n)
                    _fail('bad-request', '모르는 노드 설정: %s' % k)
                _set_setting(n, k, v)
            elif k in NODE_PROPS and hasattr(n, k):
                setattr(n, k, v)
        for it in e.get('inputs') or []:
            i = it.get('index') if isinstance(it, dict) else None
            if isinstance(i, int) and 0 <= i < len(n.inputs) and hasattr(n.inputs[i], 'default_value'):
                n.inputs[i].default_value = _Ctx.coerce(n.inputs[i].default_value, it.get('value'))
        for it in (e.get('outputs') or []) if shader else []:
            i = it.get('index') if isinstance(it, dict) else None
            if isinstance(i, int) and 0 <= i < len(n.outputs) and hasattr(n.outputs[i], 'default_value'):
                n.outputs[i].default_value = _Ctx.coerce(n.outputs[i].default_value, it.get('value'))
        for l in e.get('links') or []:
            fn, tn = t.nodes.get(l['from']['node']), t.nodes.get(l['to']['node'])
            if fn is None or tn is None:
                _fail('not-found', '되살릴 연결의 노드 없음: %s → %s' % (l['from']['node'], l['to']['node']))
            fi, ti = l['from']['index'], l['to']['index']
            if not (0 <= fi < len(fn.outputs) and 0 <= ti < len(tn.inputs)):
                _fail('not-found', '되살릴 연결의 소켓 없음')
            t.links.new(fn.outputs[fi], tn.inputs[ti])
        if e.get('mute') is True:
            n.mute = True
        return 'node+ %s' % n.name
    if op == 'node-remove':
        t = _tree(e)
        n = _gnode(t, e['node'])
        t.nodes.remove(n)
        return 'node- %s' % e['node']
    if op == 'node-mute':
        n = _gnode(_tree(e), e['node'])
        n.mute = e['mute']
        return '%s mute=%s' % (n.name, e['mute'])
    if op == 'node-setting':
        t = _tree(e)
        n = _gnode(t, e['node'])
        before, prev = _node_links(t, n), str(getattr(n, e['prop']))
        try:
            setattr(n, e['prop'], e['value'])
        except (TypeError, ValueError) as err:
            _fail('bad-request', '%s.%s에 쓸 수 없는 값: %s (%s)' % (n.name, e['prop'], e['value'], err))
        if _node_links(t, n) != before:
            setattr(n, e['prop'], prev)
            _fail('unsupported', '%s.%s를 바꾸면 연결이 끊겨 되돌릴 수 없음 — 먼저 연결을 끊고 바꾸세요' % (n.name, e['prop']))
        return '%s.%s=%s' % (n.name, e['prop'], e['value'])
    if op == 'mod-add':
        ob = _obj(e['object'])
        m = ob.modifiers.new(e['name'], e['type'])
        if m.name != e['name']:
            ob.modifiers.remove(m)
            _fail('bad-request', '이름을 그대로 쓸 수 없음: %s' % e['name'])
        if e['type'] == 'NODES':
            m.node_group = bpy.data.node_groups[e['group']]
            _set_mod_inputs(m, e.get('inputs'))
        _apply_props(m, e.get('props'))
        if isinstance(e.get('viewport'), bool):
            m.show_viewport = e['viewport']
        if isinstance(e.get('render'), bool):
            m.show_render = e['render']
        idx = e.get('index')
        if isinstance(idx, int) and not isinstance(idx, bool) and 0 <= idx < len(ob.modifiers):
            ob.modifiers.move(len(ob.modifiers) - 1, idx)
        ob.update_tag()
        return 'mod+ %s.%s' % (ob.name, m.name)
    if op == 'mod-remove':
        ob = _obj(e['object'])
        ob.modifiers.remove(_modifier(ob, e['modifier']))
        ob.update_tag()
        return 'mod- %s.%s' % (ob.name, e['modifier'])
    if op == 'mod-on':
        ob = _obj(e['object'])
        m = _modifier(ob, e['modifier'])
        m.show_viewport, m.show_render = e['viewport'], e['render']
        ob.update_tag()
        return '%s.%s on=%s/%s' % (ob.name, m.name, e['viewport'], e['render'])
    if op == 'mod-move':
        ob = _obj(e['object'])
        m = _modifier(ob, e['modifier'])
        ob.modifiers.move(list(ob.modifiers).index(m), e['index'])
        ob.update_tag()
        return '%s.%s → %d' % (ob.name, m.name, e['index'])
    if op == 'set-material':
        ob = _obj(e['object'])
        ob.material_slots[e['slot']].material = bpy.data.materials[e['material']] if e['material'] is not None else None
        ob.update_tag()
        return '%s[%d] = %s' % (ob.name, e['slot'], e['material'])
    if op == 'obj-add':
        data = None if e['kind'] == 'empty' else _mesh_for(e['kind'], e['name'])
        ob = bpy.data.objects.new(e['name'], data)
        if ob.name != e['name']:
            bpy.data.objects.remove(ob)
            _fail('bad-request', '이름을 그대로 쓸 수 없음: %s' % e['name'])
        ob[ADDED_TAG] = e['kind']
        for k, attr in (('location', 'location'), ('rotation', 'rotation_euler'), ('scale', 'scale')):
            if _vec(e.get(k)):
                setattr(ob, attr, [float(x) for x in e[k]])
        bpy.context.scene.collection.objects.link(ob)
        return 'obj+ %s(%s)' % (ob.name, e['kind'])
    if op == 'obj-remove':
        ob = _obj(e['object'])
        data = ob.data
        bpy.data.objects.remove(ob)
        if data is not None and getattr(data, 'users', 1) == 0:
            bpy.data.meshes.remove(data)
        return 'obj- %s' % e['object']
    if op == 'set-hidden':
        ob = _obj(e['object'])
        ob.hide_viewport, ob.hide_render = e['viewport'], e['render']
        return '%s hidden=%s/%s' % (ob.name, e['viewport'], e['render'])
    if op == 'set-parent':
        ob = _obj(e['object'])
        bpy.context.view_layer.update()
        world = ob.matrix_world.copy()
        p = bpy.data.objects[e['parent']] if e['parent'] is not None else None
        ob.parent = p
        if e.get('parentInverse') is not None:
            ob.matrix_parent_inverse = _from16(e['parentInverse'])
        elif p is not None:
            ob.matrix_parent_inverse = p.matrix_world.inverted()
        else:
            ob.matrix_parent_inverse.identity()
        b = e.get('basis')
        if isinstance(b, dict):
            ob.location, ob.rotation_euler, ob.scale = b['location'], b['rotation'], b['scale']
        elif p is None:
            ob.matrix_world = world  # 부모를 떼면 보이는 자리 그대로
        return '%s parent=%s' % (ob.name, e['parent'])
    _fail('bad-request', '모르는 구조 편집: %s' % op)
