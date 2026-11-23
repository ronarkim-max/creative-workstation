# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — docs/working/BLENDER_EMBED_LICENSE_20261117.md. 앱 본체와는 파일(JSON)로만 이야기한다.
'''MAX-FEEDBACK-01 — build a NEW .blend whose Geometry Nodes group runs a feedback recurrence in a Simulation Zone, and (optionally) step it.

  python3 gn_feedback_from_spec.py build <spec.json> <out.blend>
  python3 gn_feedback_from_spec.py run   <file.blend> <frames> [x]     -> prints one JSON line {"frames":[1..N],"values":[...]}
  (or: blender --background --factory-startup --python gn_feedback_from_spec.py -- build|run ...)

spec = app/src/loop/max-feedback.ts GnFeedbackSpec:
  {version:1, kind:'feedback', steps:D(1..32), init, ops:[{k:'mul',c}|{k:'addc',c}|{k:'mix',form:'x+v'|'x-v'|'v-x'}|{k:'clip',lo,hi}], input:{mode:'socket'|'impulse'|'step'|'sine',...}}
Recurrence per frame n (scene frame 1 = first step):  v = y[n-D] (0 before the start; `init` for D=1) -> ops in order -> y[n].
The zone keeps D float state items (a shift register: s1 = y[n], s2 = y[n-1], ...). The group 'CW_Feedback' has one float input 'x'
(used when input.mode == 'socket'); the other modes derive x from the scene frame so a run needs no keyframes.
A 2x2 grid is lifted by y (Set Position offset Z): the evaluated mesh height IS the value Blender really computed.
Refuses to overwrite an existing file. Reads nothing but the spec. Nothing from the spec is evaluated as code.
'''
import json
import os
import sys

import bpy

OBJECT, MODIFIER, GROUP = 'Feedback', 'GeometryNodes', 'CW_Feedback'
MAX_STEPS = 32


def _num(v):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or abs(v) > 1e9:
        raise SystemExit('bad number')
    return float(v)


def build(spec, out_path):
    d = spec.get('steps')
    if spec.get('version') != 1 or spec.get('kind') != 'feedback' or not isinstance(d, int) or isinstance(d, bool) or not 1 <= d <= MAX_STEPS:
        raise SystemExit('bad spec')
    ops = spec.get('ops')
    if not isinstance(ops, list) or not 1 <= len(ops) <= 16:
        raise SystemExit('bad ops')
    init = _num(spec.get('init', 0))
    if init != 0 and d != 1:
        raise SystemExit('init needs steps == 1')
    inp = spec.get('input') or {'mode': 'socket'}
    if os.path.exists(out_path):
        raise SystemExit('refusing to overwrite: %s' % out_path)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, 250
    mesh = bpy.data.meshes.new(OBJECT)
    obj = bpy.data.objects.new(OBJECT, mesh)
    scene.collection.objects.link(obj)
    tree = bpy.data.node_groups.new(GROUP, 'GeometryNodeTree')
    tree.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    xin = tree.interface.new_socket('x', in_out='INPUT', socket_type='NodeSocketFloat')
    xin.default_value = 0.0
    xin.min_value, xin.max_value = -1e6, 1e6
    nodes, links = tree.nodes, tree.links
    n_in, n_out = nodes.new('NodeGroupInput'), nodes.new('NodeGroupOutput')

    def math(op, a, b=None, c=None, name=None):
        m = nodes.new('ShaderNodeMath')
        m.operation = op
        m.use_clamp = False
        if name:
            m.name = m.label = name
        for sock, arg in zip(m.inputs, (a, b, c)):
            if arg is None:
                continue
            if isinstance(arg, float):
                sock.default_value = arg
            else:
                links.new(arg, sock)
        return m.outputs[0]

    mode = inp.get('mode')
    if mode == 'socket':
        x = n_in.outputs[0]
    else:
        frame = nodes.new('GeometryNodeInputSceneTime').outputs['Frame']
        amp = _num(inp.get('amp', 1))
        if mode == 'impulse':
            x = math('MULTIPLY', math('COMPARE', frame, 1.0, 0.5, 'x: frame == 1'), amp, name='x')
        elif mode == 'step':
            x = math('MULTIPLY', math('COMPARE', frame, frame, 0.5), amp, name='x')
        elif mode == 'sine':
            x = math('MULTIPLY', math('SINE', math('MULTIPLY', frame, _num(inp.get('w', 1)))), amp, name='x')
        else:
            raise SystemExit('bad input mode')

    sim_in, sim_out = nodes.new('GeometryNodeSimulationInput'), nodes.new('GeometryNodeSimulationOutput')
    sim_in.pair_with_output(sim_out)
    for k in range(1, d + 1):
        sim_out.state_items.new('FLOAT', 's%d' % k)
    sim_in.inputs['s1'].default_value = init
    v = sim_in.outputs['s%d' % d]
    for i, o in enumerate(ops):
        k = o.get('k') if isinstance(o, dict) else None
        if k == 'mul':
            v = math('MULTIPLY', v, _num(o.get('c')), name='op%d mul' % i)
        elif k == 'addc':
            v = math('ADD', v, _num(o.get('c')), name='op%d add' % i)
        elif k == 'mix':
            form = o.get('form')
            if form == 'x+v':
                v = math('ADD', x, v, name='op%d x+v' % i)
            elif form == 'x-v':
                v = math('SUBTRACT', x, v, name='op%d x-v' % i)
            elif form == 'v-x':
                v = math('SUBTRACT', v, x, name='op%d v-x' % i)
            else:
                raise SystemExit('bad mix')
        elif k == 'clip':
            lo, hi = _num(o.get('lo')), _num(o.get('hi'))
            if lo > hi:
                raise SystemExit('bad clip')
            v = math('MINIMUM', math('MAXIMUM', v, lo), hi, name='op%d clip' % i)
        else:
            raise SystemExit('bad op')
    links.new(v, sim_out.inputs['s1'])
    for k in range(2, d + 1):
        links.new(sim_in.outputs['s%d' % (k - 1)], sim_out.inputs['s%d' % k])

    grid = nodes.new('GeometryNodeMeshGrid')
    grid.inputs['Vertices X'].default_value = 2
    grid.inputs['Vertices Y'].default_value = 2
    setpos = nodes.new('GeometryNodeSetPosition')
    lift = nodes.new('ShaderNodeCombineXYZ')
    lift.name = 'Lift'
    links.new(sim_out.outputs['s1'], lift.inputs['Z'])
    links.new(grid.outputs['Mesh'], setpos.inputs['Geometry'])
    links.new(lift.outputs['Vector'], setpos.inputs['Offset'])
    links.new(setpos.outputs['Geometry'], n_out.inputs[0])
    mod = obj.modifiers.new(MODIFIER, 'NODES')
    mod.node_group = tree
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out_path), check_existing=False, compress=False)


def run(blend_path, frames, x=None):
    '''Open the file (no scripts from the file run), step frames 1..N in order and read the evaluated mesh height each frame.'''
    if not 1 <= frames <= 2000:
        raise SystemExit('bad frames')
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend_path), use_scripts=False)
    scene = bpy.context.scene
    obj = bpy.data.objects[OBJECT]
    mod = obj.modifiers[MODIFIER]
    if x is not None:
        ident = next(i.identifier for i in mod.node_group.interface.items_tree if i.item_type == 'SOCKET' and i.in_out == 'INPUT' and i.name == 'x')
        ins = getattr(getattr(mod, 'properties', None), 'inputs', None)
        if ins is not None and hasattr(ins, ident):  # Blender 5.x
            getattr(ins, ident).value = float(x)
        else:  # Blender 4.x
            mod[ident] = float(x)
        obj.update_tag()
    values = []
    for f in range(1, frames + 1):
        scene.frame_set(f)
        ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = ev.to_mesh()
        zs = [v.co.z for v in me.vertices]
        ev.to_mesh_clear()
        if len(zs) != 4 or max(zs) - min(zs) > 1e-6:
            raise SystemExit('unexpected mesh at frame %d' % f)
        values.append(zs[0])
    states = [i.name for i in mod.node_group.nodes[next(n.name for n in mod.node_group.nodes if n.bl_idname == 'GeometryNodeSimulationOutput')].state_items]
    return {'frames': list(range(1, frames + 1)), 'values': values, 'blender': bpy.app.version_string, 'states': states,
            'nodes': sorted(n.bl_idname for n in mod.node_group.nodes)}


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(argv) == 3 and argv[0] == 'build':
        with open(argv[1], encoding='utf-8') as f:
            build(json.load(f), argv[2])
        print('CW_FEEDBACK ok')
    elif len(argv) in (3, 4) and argv[0] == 'run':
        print('CW_FEEDBACK_RUN ' + json.dumps(run(argv[1], int(argv[2]), float(argv[3]) if len(argv) == 4 else None)))
    else:
        raise SystemExit('usage: gn_feedback_from_spec.py build <spec.json> <out.blend> | run <file.blend> <frames> [x]')
