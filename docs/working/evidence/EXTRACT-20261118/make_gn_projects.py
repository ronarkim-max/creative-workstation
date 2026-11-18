# SPDX-License-Identifier: GPL-3.0-or-later
'''EXTRACT-20261118 — 새로 만든 Blender Geometry Nodes 시험 프로젝트 8개(서로 다른 구조)와 **미리 적은 정답**(노드 역할 · 기대는 바깥 것).
진짜 bpy로 .blend를 짓고, 제품 사이드카(integrations/blender_sidecar.py)로 다시 열어 읽은 장면(JSON)을 정답과 함께 적는다.
  python3 make_gn_projects.py <작업 폴더(비어 있음)> <out.json>
사용자 파일을 읽지 않는다. 일부러 빠뜨리는 것(없는 이미지·지운 라이브러리)은 이 스크립트가 만든 파일뿐.'''
import json
import os
import struct
import subprocess
import sys
import zlib

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
SIDECAR = os.path.join(HERE, '..', '..', '..', '..', 'integrations', 'blender_sidecar.py')


def fresh(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)], [], [(0, 1, 2, 3)])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    tree = bpy.data.node_groups.new('G_' + name, 'GeometryNodeTree')
    tree.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    tree.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi = tree.nodes.new('NodeGroupInput'); gi.name = 'In'
    go = tree.nodes.new('NodeGroupOutput'); go.name = 'Out'
    mod = obj.modifiers.new('GeometryNodes', 'NODES')
    mod.node_group = tree
    return obj, tree, gi, go


def N(tree, kind, name):
    n = tree.nodes.new(kind)
    n.name = name
    return n


def L(tree, a, b):
    tree.links.new(a, b)


def png(path):
    raw = b'\x00\xff\x00\x00\xff'
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))


def p_wave(d):
    obj, t, gi, go = fresh('wave')
    t.interface.new_socket('Amount', in_out='INPUT', socket_type='NodeSocketFloat')
    pos = N(t, 'GeometryNodeInputPosition', 'Pos'); sep = N(t, 'ShaderNodeSeparateXYZ', 'Sep')
    s = N(t, 'ShaderNodeMath', 'Sin'); s.operation = 'SINE'
    m = N(t, 'ShaderNodeMath', 'Scale'); m.operation = 'MULTIPLY'
    c = N(t, 'ShaderNodeCombineXYZ', 'Lift'); sp = N(t, 'GeometryNodeSetPosition', 'Move')
    L(t, pos.outputs[0], sep.inputs[0]); L(t, sep.outputs[0], s.inputs[0]); L(t, s.outputs[0], m.inputs[0]); L(t, gi.outputs['Amount'], m.inputs[1])
    L(t, m.outputs[0], c.inputs[2]); L(t, gi.outputs[0], sp.inputs['Geometry']); L(t, c.outputs[0], sp.inputs['Offset']); L(t, sp.outputs[0], go.inputs[0])
    return {'roles': {'In': 'input', 'Out': 'output', 'Pos': 'process', 'Sep': 'process', 'Sin': 'process', 'Scale': 'process', 'Lift': 'process', 'Move': 'process'}, 'limit': [], 'verdict': 'standalone', 'missing': []}


def p_spin(d):
    obj, t, gi, go = fresh('spin')
    cube = N(t, 'GeometryNodeMeshCube', 'Cube'); time = N(t, 'GeometryNodeInputSceneTime', 'Clock')
    m = N(t, 'ShaderNodeMath', 'Speed'); m.operation = 'MULTIPLY'; m.inputs[1].default_value = 0.5
    c = N(t, 'ShaderNodeCombineXYZ', 'Axis'); tr = N(t, 'GeometryNodeTransform', 'Turn')
    L(t, time.outputs['Seconds'], m.inputs[0]); L(t, m.outputs[0], c.inputs[2]); L(t, cube.outputs[0], tr.inputs['Geometry']); L(t, tr.outputs[0], go.inputs[0])
    try:
        L(t, c.outputs[0], tr.inputs['Translation'])
    except Exception:
        pass
    return {'roles': {'In': 'input', 'Out': 'output', 'Cube': 'process', 'Clock': 'time', 'Speed': 'process', 'Axis': 'process', 'Turn': 'process'}, 'limit': [], 'verdict': 'standalone', 'missing': []}


def p_sim(d):
    obj, t, gi, go = fresh('grow')
    si = N(t, 'GeometryNodeSimulationInput', 'SimIn'); so = N(t, 'GeometryNodeSimulationOutput', 'SimOut')
    si.pair_with_output(so)
    c = N(t, 'ShaderNodeCombineXYZ', 'Step'); c.inputs[2].default_value = 0.01
    sp = N(t, 'GeometryNodeSetPosition', 'Push')
    L(t, gi.outputs[0], si.inputs[0]); L(t, si.outputs['Geometry'], sp.inputs['Geometry']); L(t, c.outputs[0], sp.inputs['Offset'])
    L(t, sp.outputs[0], so.inputs['Geometry']); L(t, so.outputs['Geometry'], go.inputs[0])
    return {'roles': {'In': 'input', 'Out': 'output', 'SimIn': 'state', 'SimOut': 'state', 'Step': 'process', 'Push': 'process'}, 'limit': [], 'verdict': 'standalone', 'missing': [], 'loop': True}


def p_scatter(d):
    obj, t, gi, go = fresh('scatter')
    other = bpy.data.objects.new('Seed', bpy.data.meshes.new('Seed')); bpy.context.scene.collection.objects.link(other)
    oi = N(t, 'GeometryNodeObjectInfo', 'Other'); oi.inputs[0].default_value = other
    grid = N(t, 'GeometryNodeMeshGrid', 'Field'); inst = N(t, 'GeometryNodeInstanceOnPoints', 'Place'); real = N(t, 'GeometryNodeRealizeInstances', 'Real')
    L(t, grid.outputs[0], inst.inputs['Points']); L(t, oi.outputs['Geometry'], inst.inputs['Instance']); L(t, inst.outputs[0], real.inputs[0]); L(t, real.outputs[0], go.inputs[0])
    return {'roles': {'In': 'input', 'Out': 'output', 'Other': 'input', 'Field': 'process', 'Place': 'process', 'Real': 'process'}, 'limit': [], 'verdict': 'standalone', 'missing': []}


def p_limit(d):
    obj, t, gi, go = fresh('limit')
    t.interface.new_socket('Push', in_out='INPUT', socket_type='NodeSocketFloat')
    cl = N(t, 'ShaderNodeClamp', 'Fence'); mx = N(t, 'ShaderNodeMath', 'Floor0'); mx.operation = 'MAXIMUM'; mx.inputs[1].default_value = 0.0
    ad = N(t, 'ShaderNodeMath', 'Add'); ad.operation = 'ADD'; ad.use_clamp = True
    c = N(t, 'ShaderNodeCombineXYZ', 'Up'); sp = N(t, 'GeometryNodeSetPosition', 'Move')
    L(t, gi.outputs['Push'], cl.inputs[0]); L(t, cl.outputs[0], mx.inputs[0]); L(t, mx.outputs[0], ad.inputs[0]); L(t, ad.outputs[0], c.inputs[2])
    L(t, gi.outputs[0], sp.inputs['Geometry']); L(t, c.outputs[0], sp.inputs['Offset']); L(t, sp.outputs[0], go.inputs[0])
    return {'roles': {'In': 'input', 'Out': 'output', 'Fence': 'process', 'Floor0': 'process', 'Add': 'process', 'Up': 'process', 'Move': 'process'}, 'limit': ['Fence', 'Floor0', 'Add'], 'verdict': 'standalone', 'missing': []}


def p_image(d):
    obj, t, gi, go = fresh('bark')
    png(os.path.join(d, 'moss.png'))
    have = bpy.data.images.load(os.path.join(d, 'moss.png'))
    gone = bpy.data.images.new('bark', 1, 1); gone.source = 'FILE'; gone.filepath = '//textures/missing_bark.png'
    a = N(t, 'GeometryNodeImageTexture', 'Bark'); a.inputs['Image'].default_value = gone
    b = N(t, 'GeometryNodeImageTexture', 'Moss'); b.inputs['Image'].default_value = have
    mix = N(t, 'ShaderNodeMath', 'Sum'); mix.operation = 'ADD'
    sep1 = N(t, 'FunctionNodeSeparateColor', 'A'); sep2 = N(t, 'FunctionNodeSeparateColor', 'B')
    c = N(t, 'ShaderNodeCombineXYZ', 'Up'); sp = N(t, 'GeometryNodeSetPosition', 'Move')
    L(t, a.outputs[0], sep1.inputs[0]); L(t, b.outputs[0], sep2.inputs[0]); L(t, sep1.outputs[0], mix.inputs[0]); L(t, sep2.outputs[0], mix.inputs[1])
    L(t, mix.outputs[0], c.inputs[2]); L(t, gi.outputs[0], sp.inputs['Geometry']); L(t, c.outputs[0], sp.inputs['Offset']); L(t, sp.outputs[0], go.inputs[0])
    return {'roles': {'In': 'input', 'Out': 'output', 'Bark': 'input', 'Moss': 'input', 'Sum': 'process', 'A': 'process', 'B': 'process', 'Up': 'process', 'Move': 'process'}, 'limit': [], 'verdict': 'not-standalone', 'missing': ['missing_bark.png'], 'provided': ['moss.png']}


def p_nested(d):
    obj, t, gi, go = fresh('nest')
    inner = bpy.data.node_groups.new('G_inner', 'GeometryNodeTree')
    inner.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); inner.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    ii = inner.nodes.new('NodeGroupInput'); io = inner.nodes.new('NodeGroupOutput'); sub = inner.nodes.new('GeometryNodeSubdivideMesh'); sub.name = 'Cut'
    inner.links.new(ii.outputs[0], sub.inputs[0]); inner.links.new(sub.outputs[0], io.inputs[0])
    g = N(t, 'GeometryNodeGroup', 'Inner'); g.node_tree = inner
    hole = N(t, 'GeometryNodeGroup', 'Hole')   # node_tree None — points at nothing
    L(t, gi.outputs[0], g.inputs[0]); L(t, g.outputs[0], go.inputs[0])
    return {'roles': {'In': 'input', 'Out': 'output', 'Inner': 'process', 'Hole': 'unknown'}, 'limit': [], 'verdict': 'not-standalone', 'missing': ['Hole의 안쪽 그룹'], 'inside': ['G_inner']}


def p_library(d):
    # a library file that we link from and then delete (so the link is broken on re-open)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lib_tree = bpy.data.node_groups.new('G_shared', 'GeometryNodeTree')
    lib_tree.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); lib_tree.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    a = lib_tree.nodes.new('NodeGroupInput'); b = lib_tree.nodes.new('NodeGroupOutput'); lib_tree.links.new(a.outputs[0], b.inputs[0]); lib_tree.use_fake_user = True
    lib = os.path.join(d, 'shared_lib.blend')
    bpy.ops.wm.save_as_mainfile(filepath=lib, check_existing=False)
    obj, t, gi, go = fresh('linked')
    with bpy.data.libraries.load(lib, link=True) as (src, dst):
        dst.node_groups = ['G_shared']
    g = N(t, 'GeometryNodeGroup', 'Shared'); g.node_tree = bpy.data.node_groups['G_shared']
    rep_i = N(t, 'GeometryNodeRepeatInput', 'RepIn'); rep_o = N(t, 'GeometryNodeRepeatOutput', 'RepOut'); rep_i.pair_with_output(rep_o)
    L(t, gi.outputs[0], g.inputs[0]); L(t, g.outputs[0], rep_i.inputs['Geometry']); L(t, rep_i.outputs['Geometry'], rep_o.inputs['Geometry']); L(t, rep_o.outputs['Geometry'], go.inputs[0])
    return {'roles': {'In': 'input', 'Out': 'output', 'RepIn': 'process', 'RepOut': 'process'}, 'limit': [], 'verdict': 'not-standalone', 'missing': ['shared_lib.blend'], 'after': lambda: os.remove(lib), 'skipRoles': ['Shared']}


PROJECTS = [('gn-wave', p_wave), ('gn-spin', p_spin), ('gn-sim', p_sim), ('gn-scatter', p_scatter), ('gn-limit', p_limit), ('gn-image', p_image), ('gn-nested', p_nested), ('gn-library', p_library)]


def read(path):
    reqs = [{'id': 1, 'gen': {'work': 'x', 'seq': 1}, 'type': 'open', 'path': path}, {'id': 2, 'gen': {'work': 'x', 'seq': 1}, 'type': 'read'}]
    out = subprocess.run([sys.executable, SIDECAR, '--stdio'], input='\n'.join(json.dumps(r) for r in reqs) + '\n', capture_output=True, text=True, timeout=600)
    replies = [json.loads(l[4:]) for l in out.stdout.splitlines() if l.startswith('CWJ ')]
    scene = next((r['scene'] for r in replies if r.get('type') == 'scene' and r.get('id') == 2), None)
    if scene is None:
        raise SystemExit('sidecar gave no scene: ' + out.stdout[-800:] + out.stderr[-800:])
    return scene


def main(work, out_path):
    if os.listdir(work):
        raise SystemExit('work folder must be empty')
    out = []
    for name, make in PROJECTS:
        d = os.path.join(work, name); os.makedirs(d)
        answers = make(d)
        path = os.path.join(d, name + '.blend')
        bpy.ops.wm.save_as_mainfile(filepath=path, check_existing=False)
        after = answers.pop('after', None)
        if after:
            after()
        scene = read(path)
        scene['file'] = {'name': scene['file']['name'], 'sha256': scene['file']['sha256'], 'blenderVersion': scene['file']['blenderVersion']}
        for g in scene['groups']:
            for n in g['nodes']:
                n['location'] = [0, 0]
        out.append({'name': name, 'answers': answers, 'scene': scene})
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump({'made': 'make_gn_projects.py', 'blender': bpy.app.version_string, 'projects': out}, f, ensure_ascii=False, separators=(',', ':'))
    print('GN_PROJECTS', len(out))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
