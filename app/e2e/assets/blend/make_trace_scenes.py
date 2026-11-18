# SPDX-License-Identifier: GPL-3.0-or-later
'''TRACE-01(PK-06) 시험 장면 만들기(bpy) — "임의 장면"에서 물체 고르기 → 구조 추적을 재는 서로 다른 장면 다섯 + 정답표.
  python3 make_trace_scenes.py <out-dir>
만드는 것(<out-dir>/trace-*.blend · truth.json):
- trace-occlusion: 벽(Wall)이 앞 카메라에서 공(Hidden)을 가림 · 옆·위(직교) 카메라에서는 보임 · 바닥(Floor)
- trace-collection: 장면에 안 놓인 컬렉션 'Kit'(KitCube·KitCone)를 빈 물체 둘(KitInstanceA·B)이 컬렉션 인스턴스로 찍음
- trace-gn-instance: 'Scatter'의 Geometry Nodes가 격자 점마다 물체 'Seed'의 모양을 인스턴스로(Realize 안 함) · 'ScatterInst'는 같은 그룹의 'As Instance' 판(평가가 원본을 알려 줌) · Seed 자신도 장면에 따로 있음
- trace-stack: GN 없는 물체 — 'Tower'(Array(오프셋 물체 ArrayOffset) → Bevel → Subdivision, 재질 둘, 부모 Rig → Root) · 모디파이어 없는 'Plain'
- trace-nested: 'Shell'의 GN 그룹 CW_Outer 안에 그룹 CW_Inner(두 겹) · Set Material 노드가 재질을 가리킴 · 'ShellTwin'이 같은 메시 데이터를 같이 씀
정답표: 카메라마다 '이 세계 좌표를 겨누면 무엇이 맞아야 하는가'(설계로 정함 — 가려지면 가린 물체가 정답). 화면 좌표는 Blender의
world_to_camera_view로 계산(왼쪽 위가 0,0). 자동 실행 글 블록 없음.
'''
import json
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


def mesh_obj(scene, name, kind, loc=(0, 0, 0), scale=(1, 1, 1), link=True, **kw):
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == 'cube':
        bmesh.ops.create_cube(bm, size=kw.get('size', 1.0))
    elif kind == 'sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=kw.get('radius', 0.5))
    elif kind == 'cone':
        bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=kw.get('radius', 0.5), radius2=0.0, depth=kw.get('depth', 1.0))
    elif kind == 'plane':
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=kw.get('size', 1.0))
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location, o.scale = loc, scale
    if link:
        scene.collection.objects.link(o)
    return o


def camera(scene, name, loc, look, ortho=None, active=False):
    cd = bpy.data.cameras.new(name)
    if ortho:
        cd.type, cd.ortho_scale = 'ORTHO', ortho
    o = bpy.data.objects.new(name, cd)
    o.location = loc
    d = Vector(look) - Vector(loc)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)
    if active:
        scene.camera = o
    return o


def light(scene):
    ld = bpy.data.lights.new('Sun', 'SUN')
    o = bpy.data.objects.new('Sun', ld)
    o.location = (4, -4, 8)
    scene.collection.objects.link(o)


def finish(scene, name, picks, cams, notes):
    bpy.context.view_layer.update()
    rows = []
    for cam_name, world, expect, source, why in picks:
        cam = bpy.data.objects[cam_name]
        v = world_to_camera_view(scene, cam, Vector(world))
        rows.append({'camera': cam_name, 'x': round(float(v.x), 6), 'y': round(1.0 - float(v.y), 6), 'world': list(world), 'expect': expect,
                     **({'source': source} if source else {}), 'why': why})
    path = os.path.join(out_dir, name + '.blend')
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    truth[name] = {'file': name + '.blend', 'cameras': cams, 'picks': rows, 'notes': notes}
    print('wrote', path)


# 1) occlusion
s = fresh(); light(s)
mesh_obj(s, 'Floor', 'plane', (0, 0, -1), size=8)
mesh_obj(s, 'Wall', 'cube', (0, -2, 0), (4, 0.2, 3))
mesh_obj(s, 'Hidden', 'sphere', (0, 1, 0), radius=0.7)
camera(s, 'Cam.Front', (0, -10, 0), (0, 0, 0), active=True)
camera(s, 'Cam.Side', (10, 1, 0), (0, 1, 0))
camera(s, 'Cam.Top', (0, 0, 12), (0, 0, 0), ortho=10)
finish(s, 'trace-occlusion', [
    ('Cam.Front', (0, 1, 0), 'Wall', None, '공 가운데를 겨눠도 앞에 벽이 있음(가려진 물체는 고를 수 없음)'),
    ('Cam.Side', (0.7, 1, 0), 'Hidden', None, '옆에서는 공이 보임'),
    ('Cam.Top', (0, 1, 0.7), 'Hidden', None, '위(직교)에서는 공이 보임'),
    ('Cam.Top', (0, -2, 1.5), 'Wall', None, '위에서 벽 윗면'),
    ('Cam.Top', (3, 3, -1), 'Floor', None, '바닥'),
    ('Cam.Front', (3, 0, 2), None, None, '아무것도 없는 곳(벽 오른쪽 위)'),
], ['Cam.Front', 'Cam.Side', 'Cam.Top'], '가림 · 카메라 셋(원근 둘·직교 하나)')

# 2) collection instance
s = fresh(); light(s)
kit = bpy.data.collections.new('Kit')  # not linked to the scene: only its instances show
kc = mesh_obj(s, 'KitCube', 'cube', (0, 0, 0), link=False); kit.objects.link(kc)
kn = mesh_obj(s, 'KitCone', 'cone', (0, 0, 1.0), link=False); kit.objects.link(kn)
for nm, x in (('KitInstanceA', -3), ('KitInstanceB', 3)):
    e = bpy.data.objects.new(nm, None)
    e.instance_type, e.instance_collection, e.location = 'COLLECTION', kit, (x, 0, 0)
    s.collection.objects.link(e)
mesh_obj(s, 'Floor', 'plane', (0, 0, -0.5), size=10)
camera(s, 'Cam.Main', (0, -12, 3), (0, 0, 0.5), active=True)
camera(s, 'Cam.Top', (0, 0, 12), (0, 0, 0), ortho=12)
finish(s, 'trace-collection', [
    ('Cam.Main', (-3, -0.5, 0), 'KitInstanceA', 'KitCube', '왼쪽 인스턴스의 상자(앞면)'),
    ('Cam.Main', (3, -0.2, 1.1), 'KitInstanceB', 'KitCone', '오른쪽 인스턴스의 원뿔'),
    ('Cam.Top', (-3, 0, 1.5), 'KitInstanceA', 'KitCone', '위에서 왼쪽 원뿔 꼭대기'),
    ('Cam.Top', (3.45, 0.45, 0.5), 'KitInstanceB', 'KitCube', '위에서 오른쪽 상자 윗면 모서리(원뿔 바닥 원 밖)'),
    ('Cam.Top', (0, 0, -0.5), 'Floor', None, '가운데 바닥'),
], ['Cam.Main', 'Cam.Top'], '컬렉션 인스턴스 둘 — 고른 것은 빈 물체(주인), 원본은 컬렉션 안 물체')

# 3) GN instances (not realized)
s = fresh(); light(s)
seed = mesh_obj(s, 'Seed', 'cube', (20, 0, 0), size=0.6)
host = mesh_obj(s, 'Scatter', 'plane', (0, 0, 0), size=0.1)
t = bpy.data.node_groups.new('CW_Scatter', 'GeometryNodeTree')
t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
cnt = t.interface.new_socket('Count', in_out='INPUT', socket_type='NodeSocketInt'); cnt.default_value, cnt.min_value, cnt.max_value = 3, 2, 8
n = t.nodes
gi = n.new('NodeGroupInput'); go = n.new('NodeGroupOutput')
grid = n.new('GeometryNodeMeshGrid'); grid.name = 'Grid'
grid.inputs['Size X'].default_value = 4; grid.inputs['Size Y'].default_value = 4
m2p = n.new('GeometryNodeMeshToPoints'); m2p.name = 'ToPoints'
oi = n.new('GeometryNodeObjectInfo'); oi.name = 'SeedInfo'; oi.inputs['Object'].default_value = seed
iop = n.new('GeometryNodeInstanceOnPoints'); iop.name = 'Instance'
t.links.new(gi.outputs['Count'], grid.inputs['Vertices X']); t.links.new(gi.outputs['Count'], grid.inputs['Vertices Y'])
t.links.new(grid.outputs['Mesh'], m2p.inputs['Mesh']); t.links.new(m2p.outputs['Points'], iop.inputs['Points'])
t.links.new(oi.outputs['Geometry'], iop.inputs['Instance']); t.links.new(iop.outputs['Instances'], go.inputs['Geometry'])
md = host.modifiers.new('GeometryNodes', 'NODES'); md.node_group = t
# 같은 그룹을 복사해 Object Info를 'As Instance'로: 평가가 원본 물체(Seed)를 알려 주는 경우
t2 = t.copy(); t2.name = 'CW_ScatterInst'
t2.nodes['SeedInfo'].inputs['As Instance'].default_value = True
host2 = mesh_obj(s, 'ScatterInst', 'plane', (0, 10, 0), size=0.1)
md2 = host2.modifiers.new('GeometryNodes', 'NODES'); md2.node_group = t2
camera(s, 'Cam.Inst', (0, 10, 12), (0, 10, 0), ortho=8)
camera(s, 'Cam.Top', (0, 0, 12), (0, 0, 0), ortho=8, active=True)
camera(s, 'Cam.Wide', (20, -8, 3), (20, 0, 0))
finish(s, 'trace-gn-instance', [
    ('Cam.Top', (2, 2, 0.3), 'Scatter', None, '격자 모서리 점에 찍힌 Seed 모양(Object Info 기본 = 모양만 가져옴 — 평가는 원본 물체를 알려 주지 않음, 구조 줄이 Seed를 가리킴)'),
    ('Cam.Top', (0, 0, 0.3), 'Scatter', None, '격자 가운데'),
    ('Cam.Inst', (2, 12, 0.3), 'ScatterInst', 'Seed', "Object Info 'As Instance' — 평가가 원본 Seed를 알려 줌"),
    ('Cam.Inst', (0, 10, 0.3), 'ScatterInst', 'Seed', '가운데 인스턴스'),
    ('Cam.Top', (1, 1, 0), None, None, '인스턴스 사이 빈 곳'),
    ('Cam.Wide', (20, -0.3, 0), 'Seed', None, 'Seed 자신(인스턴스 아님)'),
], ['Cam.Top', 'Cam.Inst', 'Cam.Wide'], 'GN 인스턴스(Realize 안 함) — 모양만 가져온 경우(Scatter)와 물체 인스턴스(ScatterInst · 원본 Seed)')

# 4) modifier stack without GN + plain object
s = fresh(); light(s)
root = bpy.data.objects.new('Root', None); s.collection.objects.link(root)
rig = bpy.data.objects.new('Rig', None); rig.parent = root; rig.location = (0, 0, 1); s.collection.objects.link(rig)
off = bpy.data.objects.new('ArrayOffset', None); off.location = (0, 0, 1.2); s.collection.objects.link(off)
tower = mesh_obj(s, 'Tower', 'cube', (0, 0, 0)); tower.parent = rig
arr = tower.modifiers.new('Array', 'ARRAY'); arr.count = 3; arr.use_relative_offset = False; arr.use_object_offset = True; arr.offset_object = off
bev = tower.modifiers.new('Bevel', 'BEVEL'); bev.width = 0.05
sub = tower.modifiers.new('Subdivision', 'SUBSURF'); sub.levels = 1
for nm in ('TowerPaint', 'TowerTrim'):
    tower.data.materials.append(bpy.data.materials.new(nm))
mesh_obj(s, 'Plain', 'sphere', (4, 0, 1), radius=0.8)
camera(s, 'Cam.Main', (2, -12, 2.5), (2, 0, 1.5), active=True)
camera(s, 'Cam.Back', (2, 12, 2.5), (2, 0, 1.5))
finish(s, 'trace-stack', [
    ('Cam.Main', (0, -0.45, 1), 'Tower', None, '탑 맨 아래 상자'),
    ('Cam.Main', (4, -0.8, 1), 'Plain', None, '모디파이어 없는 공'),
    ('Cam.Back', (4, 0.8, 1), 'Plain', None, '뒤 카메라에서 공'),
    ('Cam.Back', (0, 0.45, 1), 'Tower', None, '뒤 카메라에서 탑'),
], ['Cam.Main', 'Cam.Back'], 'GN 없음 · 모디파이어 셋(물체를 가리키는 Array 포함) · 재질 둘 · 부모 두 단계')

# 5) nested GN groups + material node + shared mesh data
s = fresh(); light(s)
shell = mesh_obj(s, 'Shell', 'plane', (0, 0, 0), size=0.1)
twin = bpy.data.objects.new('ShellTwin', shell.data); twin.location = (5, 0, 0); s.collection.objects.link(twin)
mat = bpy.data.materials.new('ShellSkin')
inner = bpy.data.node_groups.new('CW_Inner', 'GeometryNodeTree')
inner.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
inner.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
h = inner.interface.new_socket('Height', in_out='INPUT', socket_type='NodeSocketFloat'); h.default_value = 1.0
n = inner.nodes
igi = n.new('NodeGroupInput'); igo = n.new('NodeGroupOutput')
comb = n.new('ShaderNodeCombineXYZ'); comb.name = 'Up'
sp = n.new('GeometryNodeSetPosition'); sp.name = 'Raise'
inner.links.new(igi.outputs['Geometry'], sp.inputs['Geometry']); inner.links.new(igi.outputs['Height'], comb.inputs['Z'])
inner.links.new(comb.outputs['Vector'], sp.inputs['Offset']); inner.links.new(sp.outputs['Geometry'], igo.inputs['Geometry'])
outer = bpy.data.node_groups.new('CW_Outer', 'GeometryNodeTree')
outer.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
r = outer.interface.new_socket('Radius', in_out='INPUT', socket_type='NodeSocketFloat'); r.default_value, r.min_value, r.max_value = 1.0, 0.1, 4.0
hh = outer.interface.new_socket('Height', in_out='INPUT', socket_type='NodeSocketFloat'); hh.default_value, hh.min_value, hh.max_value = 0.5, 0.0, 4.0
un = outer.interface.new_socket('Unused', in_out='INPUT', socket_type='NodeSocketFloat'); un.default_value = 0.25
n = outer.nodes
ogi = n.new('NodeGroupInput'); ogo = n.new('NodeGroupOutput')
ico = n.new('GeometryNodeMeshIcoSphere'); ico.name = 'Ball'
grp = n.new('GeometryNodeGroup'); grp.name = 'InnerRaise'; grp.node_tree = inner
sm = n.new('GeometryNodeSetMaterial'); sm.name = 'Skin'; sm.inputs['Material'].default_value = mat
idle = n.new('ShaderNodeMath'); idle.name = 'Idle'; idle.operation = 'ADD'  # not connected to the output: no structural path
outer.links.new(ogi.outputs['Radius'], ico.inputs['Radius']); outer.links.new(ico.outputs['Mesh'], grp.inputs['Geometry'])
outer.links.new(ogi.outputs['Height'], grp.inputs['Height']); outer.links.new(grp.outputs['Geometry'], sm.inputs['Geometry'])
outer.links.new(sm.outputs['Geometry'], ogo.inputs['Geometry']); outer.links.new(ogi.outputs['Unused'], idle.inputs[0])
md = shell.modifiers.new('GeometryNodes', 'NODES'); md.node_group = outer
camera(s, 'Cam.Main', (2.5, -12, 1), (2.5, 0, 0.5), active=True)
camera(s, 'Cam.Top', (2.5, 0, 12), (2.5, 0, 0), ortho=12)
finish(s, 'trace-nested', [
    ('Cam.Main', (0, -1, 0.5), 'Shell', None, 'GN으로 만든 공(두 겹 그룹)'),
    ('Cam.Top', (0, 0, 1.5), 'Shell', None, '위에서 공'),
    ('Cam.Top', (5, 0, 0), 'ShellTwin', None, '같은 메시 데이터를 쓰는 다른 물체(모디파이어 없음)'),
], ['Cam.Main', 'Cam.Top'], '두 겹 GN 그룹 · 재질 노드 · 길 없는 노드(Idle)·입력(Unused) · 메시 데이터 공유')

with open(os.path.join(out_dir, 'truth.json'), 'w', encoding='utf-8') as f:
    json.dump(truth, f, ensure_ascii=False, indent=1)
print('truth', len(truth))
