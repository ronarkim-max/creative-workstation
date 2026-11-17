# SPDX-License-Identifier: GPL-3.0-or-later
'''BLEND-EMBED-01 시험 장면 만들기(bpy). 〈Solarpunk〉식 최소 관계: 가지(Grid 점 위 원뿔 인스턴스)가 'Spread'로 벌어짐.
  python3 make_blend.py <out.blend> [--variant a|b|example]
- a: Grid 4×4 점 · 원뿔 인스턴스 · Spread가 점을 위로 퍼뜨림(Set Position offset z = Spread × 점 x) · Realize Instances
- b: 같은 이름, Grid 6×6 · 원기둥 인스턴스(#111·#112 "다른 실제 .blend" 비교용)
- example: 배포본에 드는 예제 '솔라펑크 가지'(integrations/blender-embed/examples/solarpunk-branches.blend). a와 같은 이름·관계에 더해
  Spread가 잎 크기도 키움('LeafGrow' = Spread × 0.1 + 0.05 → Instance on Points의 Scale) → **평가된 면적이 Spread를 따라 실제로 달라짐**
  (a·b는 면적이 Spread와 무관 — 높이만 달라짐). 시험용 자동 실행 글 블록은 넣지 않음.
- 'cw_autoexec_probe' 글 블록(a·b만)(use_module=True): 자동 실행되면 장면에 'AUTOEXEC_RAN' 물체를 만듦 — 꺼져 있으면 생기지 않아야 함
- 카메라·해(빛) 있음(렌더 한 장)
'''
import sys
import bpy

out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[1]
variant = sys.argv[sys.argv.index('--variant') + 1] if '--variant' in sys.argv else 'a'
if variant not in ('a', 'b', 'example'):
    sys.exit('variant: a | b | example')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

mesh = bpy.data.meshes.new('Branches')
obj = bpy.data.objects.new('Branches', mesh)
scene.collection.objects.link(obj)

tree = bpy.data.node_groups.new('CW_Branches', 'GeometryNodeTree')
tree.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
spread = tree.interface.new_socket('Spread', in_out='INPUT', socket_type='NodeSocketFloat')
spread.default_value, spread.min_value, spread.max_value = 0.5, 0.0, 1.0
n = tree.nodes
gin = n.new('NodeGroupInput'); gin.location = (-800, 0)
gout = n.new('NodeGroupOutput'); gout.location = (600, 0)
grid = n.new('GeometryNodeMeshGrid'); grid.name = 'Grid'; grid.location = (-600, 200)
size = 6 if variant == 'b' else 4
grid.inputs['Vertices X'].default_value = size
grid.inputs['Vertices Y'].default_value = size
pos = n.new('GeometryNodeInputPosition'); pos.location = (-600, -200)
sep = n.new('ShaderNodeSeparateXYZ'); sep.location = (-420, -200)
mul = n.new('ShaderNodeMath'); mul.name = 'SpreadMul'; mul.operation = 'MULTIPLY'; mul.location = (-240, -200)
comb = n.new('ShaderNodeCombineXYZ'); comb.name = 'Lift'; comb.location = (-60, -200)
setp = n.new('GeometryNodeSetPosition'); setp.name = 'SetPosition'; setp.location = (-200, 200)
inst = n.new('GeometryNodeInstanceOnPoints'); inst.name = 'InstanceOnPoints'; inst.location = (40, 200)
if variant != 'b':
    shape = n.new('GeometryNodeMeshCone'); shape.name = 'Leaf'
else:
    shape = n.new('GeometryNodeMeshCylinder'); shape.name = 'Leaf'
shape.location = (-200, 0)
real = n.new('GeometryNodeRealizeInstances'); real.name = 'Realize'; real.location = (300, 200)
L = tree.links
L.new(grid.outputs['Mesh'], setp.inputs['Geometry'])
L.new(pos.outputs['Position'], sep.inputs['Vector'])
L.new(sep.outputs['X'], mul.inputs[0])
L.new(gin.outputs['Spread'], mul.inputs[1])
L.new(mul.outputs['Value'], comb.inputs['Z'])
L.new(comb.outputs['Vector'], setp.inputs['Offset'])
L.new(setp.outputs['Geometry'], inst.inputs['Points'])
L.new(shape.outputs['Mesh'], inst.inputs['Instance'])
inst.inputs['Scale'].default_value = (0.2, 0.2, 0.2)
if variant == 'example':
    grow = n.new('ShaderNodeMath'); grow.name = 'LeafGrow'; grow.operation = 'MULTIPLY_ADD'; grow.location = (-200, -420)
    grow.inputs[1].default_value = 0.1; grow.inputs[2].default_value = 0.05
    L.new(gin.outputs['Spread'], grow.inputs[0])
    L.new(grow.outputs['Value'], inst.inputs['Scale'])
L.new(inst.outputs['Instances'], real.inputs[0])
L.new(real.outputs[0], gout.inputs['Geometry'])
mod = obj.modifiers.new('GeometryNodes', 'NODES')
mod.node_group = tree

cam_data = bpy.data.cameras.new('Camera'); cam = bpy.data.objects.new('Camera', cam_data)
scene.collection.objects.link(cam); cam.location = (6, -6, 5); cam.rotation_euler = (1.0, 0, 0.785)
scene.camera = cam
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); scene.collection.objects.link(sun); sun.location = (0, 0, 8)

if variant != 'example':
    txt = bpy.data.texts.new('cw_autoexec_probe.py')
    txt.write("import bpy\nif 'AUTOEXEC_RAN' not in bpy.data.objects:\n    bpy.context.scene.collection.objects.link(bpy.data.objects.new('AUTOEXEC_RAN', None))\n")
    txt.use_module = True

bpy.context.preferences.filepaths.save_version = 0  # .blend1 백업을 만들지 않음
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
print('wrote', out, variant)
