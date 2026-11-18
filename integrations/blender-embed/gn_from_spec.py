# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — docs/working/BLENDER_EMBED_LICENSE_20261117.md. 앱 본체와는 파일(JSON)로만 이야기한다.
'''PRINCIPLE-EXPORT-01 — build a NEW .blend whose Geometry Nodes group computes a Renat Table expression (x -> value) with Math nodes.

  python3 gn_from_spec.py <spec.json> <out.blend>        (bpy module)   or
  blender --background --factory-startup --python gn_from_spec.py -- <spec.json> <out.blend>

spec = app/src/loop/principle-export.ts GnMathSpec: {version:1, input:'x', nodes:[{id, op, args:[number|'x'|{ref}]}], out}.
The group 'CW_Export' has one float input 'x'. A 2x2 grid is lifted by the computed value (Set Position offset Z), so the evaluated
mesh height IS the value: any host (the embedded sidecar 'evaluate') can read what Blender really computed.
Refuses to overwrite an existing file. Reads nothing but the spec. No code from the spec is evaluated (ops are checked against a list).
'''
import json
import os
import sys

import bpy

OPS = {'ADD', 'SUBTRACT', 'MULTIPLY', 'DIVIDE', 'POWER', 'MULTIPLY_ADD', 'SINE', 'COSINE', 'TANGENT', 'ABSOLUTE', 'FLOOR', 'CEIL', 'ROUND', 'SQRT',
       'EXPONENT', 'LOGARITHM', 'TANH', 'SIGN', 'MINIMUM', 'MAXIMUM', 'ARCTAN2'}
OBJECT, MODIFIER, GROUP, LIFT = 'Export', 'GeometryNodes', 'CW_Export', 'Lift'


def build(spec, out_path):
    if spec.get('version') != 1 or not isinstance(spec.get('nodes'), list) or len(spec['nodes']) > 48:
        raise SystemExit('bad spec')
    if os.path.exists(out_path):
        raise SystemExit('refusing to overwrite: %s' % out_path)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    mesh = bpy.data.meshes.new(OBJECT)
    obj = bpy.data.objects.new(OBJECT, mesh)
    scene.collection.objects.link(obj)
    tree = bpy.data.node_groups.new(GROUP, 'GeometryNodeTree')
    tree.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    xin = tree.interface.new_socket(spec.get('input') or 'x', in_out='INPUT', socket_type='NodeSocketFloat')
    xin.default_value = 0.0
    xin.min_value, xin.max_value = -1e6, 1e6
    n_in = tree.nodes.new('NodeGroupInput')
    n_out = tree.nodes.new('NodeGroupOutput')
    grid = tree.nodes.new('GeometryNodeMeshGrid')
    grid.inputs['Vertices X'].default_value = 2
    grid.inputs['Vertices Y'].default_value = 2
    setpos = tree.nodes.new('GeometryNodeSetPosition')
    setpos.name = 'SetPosition'
    lift = tree.nodes.new('ShaderNodeCombineXYZ')
    lift.name = LIFT
    made = {}

    def plug(arg, sock):
        if isinstance(arg, (int, float)) and not isinstance(arg, bool):
            sock.default_value = float(arg)
        elif arg == 'x':
            tree.links.new(n_in.outputs[0], sock)
        elif isinstance(arg, dict) and arg.get('ref') in made:
            tree.links.new(made[arg['ref']].outputs[0], sock)
        else:
            raise SystemExit('bad arg')

    for i, n in enumerate(spec['nodes']):
        if n.get('op') not in OPS or not isinstance(n.get('id'), str) or n['id'] in made:
            raise SystemExit('bad node')
        m = tree.nodes.new('ShaderNodeMath')
        m.name = n['id']
        m.operation = n['op']
        m.use_clamp = False
        m.location = (200 * (i + 1), 0)
        for k, a in enumerate(n.get('args', [])[:3]):
            plug(a, m.inputs[k])
        made[n['id']] = m
    plug(spec['out'], lift.inputs['Z'])
    tree.links.new(grid.outputs['Mesh'], setpos.inputs['Geometry'])
    tree.links.new(lift.outputs['Vector'], setpos.inputs['Offset'])
    tree.links.new(setpos.outputs['Geometry'], n_out.inputs[0])
    mod = obj.modifiers.new(MODIFIER, 'NODES')
    mod.node_group = tree
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out_path), check_existing=False, compress=False)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(argv) != 2:
        raise SystemExit('usage: gn_from_spec.py <spec.json> <out.blend>')
    with open(argv[0], encoding='utf-8') as f:
        build(json.load(f), argv[1])
    print('CW_EXPORT ok')
