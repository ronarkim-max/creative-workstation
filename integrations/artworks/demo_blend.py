"""데모 작품(DEMO-01·02) 작은 Blender 장면 짓기 — 정본 = 이 글 · 결과 = demo-0N/blender/demo-0N.blend.

사용자 12-02 09:40: 데모 5종은 "간단하고 작게" — 장점 하나가 보이면 된다(품질 반복 없음, PROGRAM-FIRST-01).
  demo-01 'Tower'(GN 'D1_Tower'): 원기둥 — Sides(3..32) · Height(0.5..4). 결과에서 눌러 고른 뒤 이 노드 값을 직접 고친다.
          + 'Plinth'(12-04): GN 없는 보통 메시 받침 — 앱 편집 모드(Tab)로 바탕 메시를 Inset·Bevel 하고 한 칸 되돌린다(D8).
  demo-05 'Orb'(GN 'D5_Orb'): demo-02와 같은 공 — 실시간 입력(OSC)이 Swell을 몲(그림 몫).
  demo-02 'Orb'(GN 'D2_Orb'): 공 — Swell(0..1)이 크기를 키움 → 잰 면적이 Pd [r cw_area]로(3D → 소리) · Pd 소리 크기가 Swell을 몲(소리 → 3D).
쓰는 법: python(bpy 5.3) demo_blend.py demo-01|demo-02|demo-05
"""
import os
import sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0  # .blend1 안 남김
    sc = bpy.context.scene
    sc.render.fps = 24
    sc.frame_start, sc.frame_end = 1, 480
    return sc


def group(name, inputs):
    t = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    for n, kind, v, lo, hi in inputs:
        s = t.interface.new_socket(n, in_out='INPUT', socket_type=kind)
        s.default_value = v; s.min_value, s.max_value = lo, hi
    gi = t.nodes.new('NodeGroupInput'); gi.location = (-500, 0)
    go = t.nodes.new('NodeGroupOutput'); go.location = (400, 0)
    return t, gi, go


def material(name, rgb):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*rgb, 1); p.inputs['Roughness'].default_value = 0.4
    return m


def tower_group(mat):
    t, gi, go = group('D1_Tower', [('Sides', 'NodeSocketInt', 6, 3, 32), ('Height', 'NodeSocketFloat', 2.0, 0.5, 4.0)])
    cy = t.nodes.new('GeometryNodeMeshCylinder'); cy.location = (-200, 0)
    cy.inputs['Radius'].default_value = 0.8
    t.links.new(gi.outputs['Sides'], cy.inputs['Vertices'])
    t.links.new(gi.outputs['Height'], cy.inputs['Depth'])
    sm = t.nodes.new('GeometryNodeSetMaterial'); sm.location = (150, 0); sm.inputs['Material'].default_value = mat
    t.links.new(cy.outputs['Mesh'], sm.inputs['Geometry'])
    t.links.new(sm.outputs['Geometry'], go.inputs['Geometry'])
    return t


def orb_group(mat, name='D2_Orb'):
    t, gi, go = group(name, [('Swell', 'NodeSocketFloat', 0.2, 0.0, 1.0)])
    sp = t.nodes.new('GeometryNodeMeshUVSphere'); sp.location = (-250, 100)
    sp.inputs['Segments'].default_value = 32; sp.inputs['Rings'].default_value = 16; sp.inputs['Radius'].default_value = 1.0
    ma = t.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.location = (-250, -150)
    t.links.new(gi.outputs['Swell'], ma.inputs[0]); ma.inputs[1].default_value = 1.4; ma.inputs[2].default_value = 0.4
    tr = t.nodes.new('GeometryNodeTransform'); tr.location = (0, 0)
    t.links.new(sp.outputs['Mesh'], tr.inputs['Geometry'])
    cv = t.nodes.new('ShaderNodeCombineXYZ'); cv.location = (-80, -150)
    for i in range(3):
        t.links.new(ma.outputs[0], cv.inputs[i])
    t.links.new(cv.outputs[0], tr.inputs['Scale'])
    sm = t.nodes.new('GeometryNodeSetMaterial'); sm.location = (200, 0); sm.inputs['Material'].default_value = mat
    t.links.new(tr.outputs['Geometry'], sm.inputs['Geometry'])
    t.links.new(sm.outputs['Geometry'], go.inputs['Geometry'])
    return t


def plinth(sc):
    """demo-01 12-04: 'Plinth' — 수정자 없는 보통 메시(납작한 상자 8점·6면). 앱 3D 뷰포트 편집 모드(D8)로 바탕 메시 자체를 고치는 몫."""
    import bmesh
    me = bpy.data.meshes.new('Plinth'); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= 2.4; v.co.y *= 2.4; v.co.z *= 0.3
    bm.to_mesh(me); bm.free()
    me.materials.append(material('D1_Stone', (0.55, 0.55, 0.6)))
    ob = bpy.data.objects.new('Plinth', me); sc.collection.objects.link(ob)
    ob.location = (0, 0, -0.15)
    return ob


def build(which):
    sc = reset()
    if which == 'demo-01':
        name, grp = 'Tower', tower_group(material('D1_Clay', (0.85, 0.45, 0.25)))
    elif which == 'demo-05':
        name, grp = 'Orb', orb_group(material('D5_Glow', (0.95, 0.55, 0.3)), 'D5_Orb')
    else:
        name, grp = 'Orb', orb_group(material('D2_Glow', (0.3, 0.6, 0.95)))
    ob = bpy.data.objects.new(name, bpy.data.meshes.new(name)); sc.collection.objects.link(ob)
    ob.location = (0, 0, 1.0)
    mod = ob.modifiers.new('GeometryNodes', 'NODES'); mod.node_group = grp
    if which == 'demo-01':
        plinth(sc)
    ld = bpy.data.lights.new('Key', 'SUN'); ld.energy = 3
    lo = bpy.data.objects.new('Key', ld); lo.rotation_euler = (0.8, 0.2, 0.6); sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new('Camera'); cd.lens = 35
    cam = bpy.data.objects.new('Camera', cd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (5.5, -5.5, 3.2)
    tgt = bpy.data.objects.new('CamTarget', None); tgt.location = (0, 0, 1.0); sc.collection.objects.link(tgt)
    c = cam.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    out = os.path.join(HERE, which, 'blender', f'{which}.blend')
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=False)
    dg = bpy.context.evaluated_depsgraph_get(); m = ob.evaluated_get(dg).to_mesh()
    print('DEMO-BLEND', which, out, 'faces', len(m.polygons), 'area', round(sum(p.area for p in m.polygons), 3))


if __name__ == '__main__':
    build(sys.argv[-1])
