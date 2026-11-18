# SPDX-License-Identifier: GPL-3.0-or-later
'''CHAIN-01 시험 장면 만들기(bpy) — 결과 하나에서 경계를 넘는 원인 사슬을 재는 장면 여섯 + 화면 점 정답.
  python3 make_chain_scenes.py <out-dir>
노드는 Math(곱·더하기)와 Transform Geometry만 쓴다 — 끄면(mute) 첫 입력이 그대로 지나가므로 결과를 미리 적을 수 있다.
- chain-single : Leaf(CW_Leaf: Grow×2 → +Bias → 크기) · Stone(CW_Stone: Lift → 옮김)
- chain-two    : Leaf(CW_Two: (Grow×2+0.5)×(Width+0.5) → 크기, Width → Idle(출력에 안 닿음)) · Stone
- chain-dead   : Leaf(CW_Dead: Grow×2+0.5 → 크기, Ghost → Idle(출력에 안 닿음))
- chain-muted  : chain-single과 같은 Leaf(작품 쪽에서 트랙을 뮤트)
- chain-pixel  : 세운 판 A·B(CW_Move: Lift×1 → 옮김) · 앞 카메라 — B 가운데 점의 화면 좌표
- chain-tower  : Tower 상자(CW_Tower: Height+Sway → +0.5 → 크기)
자동 실행 글 블록 없음.
'''
import json
import math
import os
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

out_dir = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[1]
os.makedirs(out_dir, exist_ok=True)
truth = {}


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = 640, 480
    return s


def mesh_obj(scene, name, kind, loc=(0, 0, 0), rot=(0, 0, 0), size=1.0):
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == 'cube':
        bmesh.ops.create_cube(bm, size=size)
    else:
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location, o.rotation_euler = loc, rot
    scene.collection.objects.link(o)
    return o


def group(name, inputs):
    g = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    for nm, dv in inputs:
        s = g.interface.new_socket(nm, in_out='INPUT', socket_type='NodeSocketFloat')
        s.default_value, s.min_value, s.max_value = dv, -10.0, 10.0
    gi, go = g.nodes.new('NodeGroupInput'), g.nodes.new('NodeGroupOutput')
    return g, gi, go


def math_node(g, name, op, a=None, b=None):
    n = g.nodes.new('ShaderNodeMath')
    n.name = n.label = name
    n.operation = op
    if a is not None:
        n.inputs[0].default_value = a
    if b is not None:
        n.inputs[1].default_value = b
    return n


def transform(g, name, gi, go, socket):
    t = g.nodes.new('GeometryNodeTransform')
    t.name = t.label = name
    g.links.new(gi.outputs['Geometry'], t.inputs['Geometry'])
    g.links.new(t.outputs['Geometry'], go.inputs['Geometry'])
    return t, t.inputs[socket]


def attach(obj, g):
    m = obj.modifiers.new('GeometryNodes', 'NODES')
    m.node_group = g
    return m


def leaf_single(s):
    g, gi, go = group('CW_Leaf', [('Grow', 0.5), ('Bias', 0.5)])
    gain = math_node(g, 'Gain', 'MULTIPLY', b=2.0)
    base = math_node(g, 'Base', 'ADD')
    t, scale = transform(g, 'Scale', gi, go, 'Scale')
    g.links.new(gi.outputs['Grow'], gain.inputs[0]); g.links.new(gain.outputs[0], base.inputs[0])
    g.links.new(gi.outputs['Bias'], base.inputs[1]); g.links.new(base.outputs[0], scale)
    attach(mesh_obj(s, 'Leaf', 'plane'), g)


def stone(s):
    g, gi, go = group('CW_Stone', [('Lift', 0.0)])
    t, tr = transform(g, 'Raise', gi, go, 'Translation')
    g.links.new(gi.outputs['Lift'], tr)
    attach(mesh_obj(s, 'Stone', 'cube', (4, 0, 0)), g)


def save(s, name, notes, extra=None):
    bpy.context.view_layer.update()
    path = os.path.join(out_dir, name + '.blend')
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    truth[name] = {'file': name + '.blend', 'notes': notes, **(extra or {})}
    print('wrote', path)


# 1) single
s = fresh(); leaf_single(s); stone(s)
save(s, 'chain-single', 'Leaf: Grow→Gain→Base→Scale · Bias는 잇기 없음 · Stone은 다른 잇기')

# 2) two inputs + dead node
s = fresh()
g, gi, go = group('CW_Two', [('Grow', 0.5), ('Width', 0.5)])
gain = math_node(g, 'Gain', 'MULTIPLY', b=2.0); base = math_node(g, 'Base', 'ADD', b=0.5)
wb = math_node(g, 'WBase', 'ADD', b=0.5); mix = math_node(g, 'Mix', 'MULTIPLY'); idle = math_node(g, 'Idle', 'ADD', b=1.0)
t, scale = transform(g, 'Scale', gi, go, 'Scale')
g.links.new(gi.outputs['Grow'], gain.inputs[0]); g.links.new(gain.outputs[0], base.inputs[0])
g.links.new(gi.outputs['Width'], wb.inputs[0]); g.links.new(base.outputs[0], mix.inputs[0]); g.links.new(wb.outputs[0], mix.inputs[1])
g.links.new(mix.outputs[0], scale); g.links.new(gi.outputs['Width'], idle.inputs[0])
attach(mesh_obj(s, 'Leaf', 'plane'), g); stone(s)
save(s, 'chain-two', '두 입력이 Mix에서 만남 · Idle은 출력에 안 닿음')

# 3) dead input
s = fresh()
g, gi, go = group('CW_Dead', [('Grow', 0.5), ('Ghost', 0.5)])
gain = math_node(g, 'Gain', 'MULTIPLY', b=2.0); base = math_node(g, 'Base', 'ADD', b=0.5); idle = math_node(g, 'Idle', 'ADD', b=1.0)
t, scale = transform(g, 'Scale', gi, go, 'Scale')
g.links.new(gi.outputs['Grow'], gain.inputs[0]); g.links.new(gain.outputs[0], base.inputs[0]); g.links.new(base.outputs[0], scale)
g.links.new(gi.outputs['Ghost'], idle.inputs[0])
attach(mesh_obj(s, 'Leaf', 'plane'), g)
save(s, 'chain-dead', 'Ghost는 Idle로만 감(출력까지 길 없음)')

# 4) muted (scene = single)
s = fresh(); leaf_single(s); stone(s)
save(s, 'chain-muted', 'chain-single과 같은 장면')

# 5) pixel
s = fresh()
g, gi, go = group('CW_Move', [('Lift', 0.0)])
gain = math_node(g, 'Gain', 'MULTIPLY', b=1.0)
t, tr = transform(g, 'Move', gi, go, 'Translation')
g.links.new(gi.outputs['Lift'], gain.inputs[0]); g.links.new(gain.outputs[0], tr)
for nm, x in (('PanelA', -2.5), ('PanelB', 2.5)):
    attach(mesh_obj(s, nm, 'plane', (x, 0, 0), (math.pi / 2, 0, 0), size=2.0), g)
cd = bpy.data.cameras.new('Cam.Front'); cam = bpy.data.objects.new('Cam.Front', cd); cam.location = (0, -10, 0)
cam.rotation_euler = (Vector((0, 0, 0)) - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(cam); s.camera = cam
bpy.context.view_layer.update()
v = world_to_camera_view(s, cam, Vector((2.5, 0, 0)))
save(s, 'chain-pixel', '세운 판 둘 · 같은 그룹 CW_Move · Gain은 ×1', {'pixel': {'camera': 'Cam.Front', 'x': round(float(v.x), 6), 'y': round(1.0 - float(v.y), 6), 'expect': 'PanelB'}})

# 6) tower
s = fresh()
g, gi, go = group('CW_Tower', [('Height', 0.5), ('Sway', 0.0)])
sm = math_node(g, 'Sum', 'ADD'); base = math_node(g, 'Base', 'ADD', b=0.5)
t, scale = transform(g, 'Scale', gi, go, 'Scale')
g.links.new(gi.outputs['Height'], sm.inputs[0]); g.links.new(gi.outputs['Sway'], sm.inputs[1]); g.links.new(sm.outputs[0], base.inputs[0]); g.links.new(base.outputs[0], scale)
attach(mesh_obj(s, 'Tower', 'cube'), g)
save(s, 'chain-tower', 'Height(트랙)와 Sway(바깥 값)가 Sum에서 만남')

with open(os.path.join(out_dir, 'truth.json'), 'w', encoding='utf-8') as f:
    json.dump(truth, f, ensure_ascii=False, indent=1)
print('truth', len(truth))
