# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — docs/working/BLENDER_EMBED_LICENSE_20261117.md. 앱 본체와는 파일(JSON)로만 이야기한다.
'''PHYS-TO-MAX-01 — read the physics relation an object's Geometry Nodes Simulation Zone computes, and step it.

  python3 gn_sim_read.py read <file.blend> [object]           -> one line: CW_SIM_READ {json}
  python3 gn_sim_read.py run  <file.blend> <frames> [x] [object] -> one line: CW_SIM_RUN {"values":[...]}

read: opens the file WITHOUT running its scripts (use_scripts=False) and dumps, as plain data, the node graph of the
object's Geometry Nodes modifier (nodes, operations, unlinked default values, links by socket index), the paired
simulation zones and their state items, the scene fps/frame_start, and the physics settings Blender keeps outside
Geometry Nodes (Cloth/Soft Body/Fluid/... modifiers, rigid body) — the app (app/src/loop/phys-to-max.ts) decides what
it can rebuild. Nothing in the file is evaluated as code.
run: steps scene frames 1..N in order and reads the evaluated mesh height (all vertices must share one z offset).
Never writes the file.
'''
import json
import os
import sys

import bpy


def _val(s):
    v = getattr(s, 'default_value', None)
    if v is None:
        return None
    if isinstance(v, (int, float, bool)):
        return float(v)
    try:
        return [float(c) for c in v]
    except TypeError:
        return None


def _sock(s, i):
    return {'i': i, 'name': s.name, 'id': s.identifier, 'type': s.bl_idname, 'default': _val(s), 'linked': bool(s.is_linked)}


def _real(socks):
    return [(i, s) for i, s in enumerate(socks) if s.bl_idname != 'NodeSocketVirtual']


def read(blend_path, obj_name=None):
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend_path), use_scripts=False)
    scene = bpy.context.scene
    objs = [o for o in scene.objects if o.type == 'MESH'] if obj_name is None else [scene.objects[obj_name]]
    out = {'blender': bpy.app.version_string, 'fps': scene.render.fps / scene.render.fps_base, 'frame_start': scene.frame_start, 'objects': []}
    for obj in objs:
        o = {'name': obj.name, 'rigid_body': obj.rigid_body is not None, 'modifiers': []}
        for m in obj.modifiers:
            md = {'name': m.name, 'type': m.type}
            if m.type == 'NODES' and m.node_group is not None:
                t = m.node_group
                nodes = []
                for n in t.nodes:
                    nd = {'name': n.name, 'type': n.bl_idname, 'inputs': [_sock(s, i) for i, s in _real(n.inputs)], 'outputs': [_sock(s, i) for i, s in _real(n.outputs)]}
                    for k in ('operation', 'use_clamp', 'data_type'):
                        if hasattr(n, k):
                            nd[k] = getattr(n, k)
                    if n.bl_idname == 'ShaderNodeValue':
                        nd['value'] = float(n.outputs[0].default_value)
                    if n.bl_idname in ('GeometryNodeSimulationInput', 'GeometryNodeRepeatInput') and n.paired_output is not None:
                        nd['paired'] = n.paired_output.name
                    if n.bl_idname == 'GeometryNodeSimulationOutput':
                        nd['state_items'] = [{'name': s.name, 'type': s.socket_type} for s in n.state_items]
                    nodes.append(nd)
                idx = {}
                for n in t.nodes:
                    idx[n.name] = ({s.as_pointer(): i for i, s in enumerate(n.inputs)}, {s.as_pointer(): i for i, s in enumerate(n.outputs)})
                links = [{'from': l.from_node.name, 'out': idx[l.from_node.name][1][l.from_socket.as_pointer()], 'to': l.to_node.name, 'in': idx[l.to_node.name][0][l.to_socket.as_pointer()], 'muted': bool(l.is_muted), 'valid': bool(l.is_valid)}
                         for l in t.links]
                iface = [{'name': i.name, 'id': i.identifier, 'in_out': i.in_out, 'type': i.socket_type} for i in t.interface.items_tree if i.item_type == 'SOCKET']
                md['group'] = {'name': t.name, 'nodes': nodes, 'links': links, 'interface': iface}
            o['modifiers'].append(md)
        out['objects'].append(o)
    return out


def run(blend_path, frames, x=None, obj_name=None):
    if not 1 <= frames <= 2000:
        raise SystemExit('bad frames')
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend_path), use_scripts=False)
    scene = bpy.context.scene
    obj = scene.objects[obj_name] if obj_name else next(o for o in scene.objects if o.type == 'MESH')
    mod = next(m for m in obj.modifiers if m.type == 'NODES')
    if x is not None:
        ident = next(i.identifier for i in mod.node_group.interface.items_tree if i.item_type == 'SOCKET' and i.in_out == 'INPUT' and i.name == 'x')
        ins = getattr(getattr(mod, 'properties', None), 'inputs', None)
        if ins is not None and hasattr(ins, ident):  # Blender 5.x
            getattr(ins, ident).value = float(x)
        else:  # Blender 4.x
            mod[ident] = float(x)
        obj.update_tag()
    values = []
    for f in range(scene.frame_start, scene.frame_start + frames):
        scene.frame_set(f)
        ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = ev.to_mesh()
        zs = [v.co.z for v in me.vertices]
        ev.to_mesh_clear()
        if not zs or max(zs) - min(zs) > 1e-6:
            raise SystemExit('unexpected mesh at frame %d' % f)
        values.append(zs[0])
    return {'values': values, 'blender': bpy.app.version_string}


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(argv) in (2, 3) and argv[0] == 'read':
        print('CW_SIM_READ ' + json.dumps(read(argv[1], argv[2] if len(argv) == 3 else None)))
    elif len(argv) in (3, 4, 5) and argv[0] == 'run':
        x = float(argv[3]) if len(argv) >= 4 and argv[3] != '-' else None
        print('CW_SIM_RUN ' + json.dumps(run(argv[1], int(argv[2]), x, argv[4] if len(argv) == 5 else None)))
    else:
        raise SystemExit('usage: gn_sim_read.py read <file.blend> [object] | run <file.blend> <frames> [x|-] [object]')
