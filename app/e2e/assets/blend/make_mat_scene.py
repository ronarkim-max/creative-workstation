"""MAT-NODES-01 시험 장면(진짜 Blender로 만듦 — 다른 .blend에 기대지 않음): 정육면체 'Cube' + 재질 'CW_Mat'.
노드: Out(Material Output) ← BSDF(Principled · Base Color 파랑) · Tint(RGB 빨강 — 아직 안 이어짐) · Blend(Mix 색) · Ramp(색 램프 — 빼지 않는 종류).
    python make_mat_scene.py -- <out.blend>
"""
import sys

import bpy
import bmesh  # noqa: I001 — bpy 모듈이 먼저 올라와야 있음

dst = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
me = bpy.data.meshes.new('CubeMesh')
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=2.0)
bm.to_mesh(me)
bm.free()
ob = bpy.data.objects.new('Cube', me)
sc.collection.objects.link(ob)
mat = bpy.data.materials.new('CW_Mat')
mat.use_nodes = True
t = mat.node_tree
for n in list(t.nodes):
    t.nodes.remove(n)
out = t.nodes.new('ShaderNodeOutputMaterial'); out.name = 'Out'; out.location = (400, 0)
bsdf = t.nodes.new('ShaderNodeBsdfPrincipled'); bsdf.name = 'BSDF'; bsdf.location = (100, 0)
rgb = t.nodes.new('ShaderNodeRGB'); rgb.name = 'Tint'; rgb.location = (-300, 100); rgb.outputs[0].default_value = (0.9, 0.1, 0.1, 1.0)
mix = t.nodes.new('ShaderNodeMix'); mix.name = 'Blend'; mix.location = (-300, -200); mix.data_type = 'RGBA'
ramp = t.nodes.new('ShaderNodeValToRGB'); ramp.name = 'Ramp'; ramp.location = (-600, -200)
bsdf.inputs['Base Color'].default_value = (0.1, 0.2, 0.8, 1.0)
bsdf.inputs['Roughness'].default_value = 0.5
t.links.new(bsdf.outputs[0], out.inputs[0])
me.materials.append(mat)
bpy.data.materials.new('CW_Unused').use_fake_user = True
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam)
cam.location = (0, -7, 2); cam.rotation_euler = (1.3, 0, 0); sc.camera = cam
light = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sc.collection.objects.link(light)
light.rotation_euler = (0.8, 0.2, 0.4); light.data.energy = 4
bpy.ops.wm.save_as_mainfile(filepath=dst)
