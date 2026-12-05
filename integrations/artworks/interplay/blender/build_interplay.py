"""INTERPLAY-01 「공명 나선 — Interplay」 Blender 장면 짓기(정본 = 이 글 · 결과 = interplay.blend).

사용자 중간 목표(11-25 21:10): Blender·TouchDesigner·Pure Data·앱 시퀀서 네 개가 서로 상호작용하며 변하는 작품의 Blender 몫.
새 시험 작품(PROGRAM-FIRST-01 — 기존 작품 Tidewell은 건드리지 않음 · 11-25 13:42 '시험용 새 작품만 허용').

조형: 나선 관 'Helix'(Geometry Nodes 'IP_Helix') —
  Curve Spiral(Rotations = Twist · Height = 1.2 + 2.4·Phase · 반지름 0.35 → 0.9 + 0.6·Phase) → Resample →
  Curve to Mesh(원 단면 · Scale 필드 = 0.05 + 0.22·Bloom·(0.55 + 0.45·sin(π·6·factor + 2π·Phase)) — 길이를 따라 맥동하는 두께) → 매끈 → 재질.
노출 입력(앱 작품의 장면 노드 입력 = 잇기·그물이 몰 수 있는 자리):
  Twist (1..9)  ← TD가 계산한 밝기(TD-BACK-01) → 법칙 → 앱 안 Blender(MESH-EMBED-01)          [③ TD → Blender]
  Bloom (0..1)  ← 앱 시퀀서 '맥박' 트랙의 박 봉우리(blend.links step-envelope)                 [④ 노래 → Blender]
  Phase (0..1)  ← Blender 키(월드 타임라인이 프레임을 몲 · 96 BPM 32마디 = 80초 = 1920프레임) [조형의 움직임 · ① 3D → 소리의 원천]
물체 회전 z도 키(한 바퀴 반). 잰 면적(사이드카 measure 'area')이 Phase·Twist·Bloom을 따라 바뀜 → Pd [r cw_area]  [① 3D 움직임 → 소리]
빛·재질: 어두운 스튜디오(바닥 반사판·세 점 빛·고리 빛) + 얇은 막 간섭색 금속(무지개빛 — 각도 따라 색이 돎) — blender-pbr-materials·lighting-lookdev 스킬 값.

쓰는 법: python(bpy 5.3) build_interplay.py  또는  blender --background --python build_interplay.py  → 같은 폴더 interplay.blend
"""
import math
import os
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'interplay.blend')
FPS = 24
BPM = 96
BARS = 32
END_FRAME = int(BARS * 4 * 60 / BPM * FPS)  # 1920


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 1, END_FRAME
    sc.unit_settings.system = 'METRIC'
    return sc


def iface(t, name, kind, value, lo=None, hi=None, desc=''):
    s = t.interface.new_socket(name, in_out='INPUT', socket_type=kind)
    s.default_value = value
    if lo is not None:
        s.min_value, s.max_value = lo, hi
    s.description = desc
    return s


def math_node(t, op, a=None, b=None, loc=(0, 0)):
    n = t.nodes.new('ShaderNodeMath')
    n.operation = op
    n.location = loc
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            t.links.new(v, n.inputs[i])
    return n.outputs[0]


def helix_group(mat):
    t = bpy.data.node_groups.new('IP_Helix', 'GeometryNodeTree')
    t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    iface(t, 'Twist', 'NodeSocketFloat', 3.0, 1.0, 9.0, '나선 감긴 수 — TD 밝기가 몲(③)')
    iface(t, 'Bloom', 'NodeSocketFloat', 0.25, 0.0, 1.0, '관 두께 맥박 — 앱 시퀀서 박이 몲(④)')
    iface(t, 'Phase', 'NodeSocketFloat', 0.0, 0.0, 1.0, '조형의 시간 — Blender 키(월드 타임라인)')
    gi = t.nodes.new('NodeGroupInput'); gi.location = (-900, 0)
    go = t.nodes.new('NodeGroupOutput'); go.location = (700, 0)
    twist, bloom, phase = gi.outputs['Twist'], gi.outputs['Bloom'], gi.outputs['Phase']
    sp = t.nodes.new('GeometryNodeCurveSpiral'); sp.location = (-300, 200)
    sp.inputs['Resolution'].default_value = 48
    sp.inputs['Start Radius'].default_value = 0.35
    t.links.new(twist, sp.inputs['Rotations'])
    t.links.new(math_node(t, 'MULTIPLY_ADD', phase, 2.4, (-600, 60)), sp.inputs['Height'])
    sp_h = sp.inputs['Height'].links[0].from_node; sp_h.inputs[2].default_value = 1.2
    er = math_node(t, 'MULTIPLY_ADD', phase, 0.6, (-600, -80)); er.node.inputs[2].default_value = 0.9
    t.links.new(er, sp.inputs['End Radius'])
    rs = t.nodes.new('GeometryNodeResampleCurve'); rs.location = (-60, 200)
    rs.inputs['Count'].default_value = 400
    t.links.new(sp.outputs['Curve'], rs.inputs['Curve'])
    prof = t.nodes.new('GeometryNodeCurvePrimitiveCircle'); prof.location = (-60, -60)
    prof.inputs['Resolution'].default_value = 24
    prof.inputs['Radius'].default_value = 1.0
    # 두께 = 0.05 + 0.22·Bloom·(0.55 + 0.45·sin(6π·factor + 2π·Phase))
    fac = t.nodes.new('GeometryNodeSplineParameter'); fac.location = (-900, -300)
    a = math_node(t, 'MULTIPLY', fac.outputs['Factor'], 6 * math.pi, (-700, -300))
    b = math_node(t, 'MULTIPLY', phase, 2 * math.pi, (-700, -420))
    s = math_node(t, 'SINE', math_node(t, 'ADD', a, b, (-520, -340)), None, (-360, -340))
    pulse = math_node(t, 'MULTIPLY_ADD', s, 0.45, (-200, -340)); pulse.node.inputs[2].default_value = 0.55
    sc = math_node(t, 'MULTIPLY_ADD', math_node(t, 'MULTIPLY', bloom, 0.22, (-200, -480)), pulse, (0, -400)); sc.node.inputs[2].default_value = 0.05
    cm = t.nodes.new('GeometryNodeCurveToMesh'); cm.location = (200, 120)
    t.links.new(rs.outputs['Curve'], cm.inputs['Curve'])
    t.links.new(prof.outputs['Curve'], cm.inputs['Profile Curve'])
    t.links.new(sc, cm.inputs['Scale'])
    cm.inputs['Fill Caps'].default_value = True
    sm = t.nodes.new('GeometryNodeSetShadeSmooth'); sm.location = (400, 120)
    t.links.new(cm.outputs['Mesh'], sm.inputs['Mesh'])
    sm2 = t.nodes.new('GeometryNodeSetMaterial'); sm2.location = (560, 120)
    sm2.inputs['Material'].default_value = mat
    t.links.new(sm.outputs['Mesh'], sm2.inputs['Geometry'])
    t.links.new(sm2.outputs['Geometry'], go.inputs['Geometry'])
    return t


def thin_film_metal():
    """얇은 막 간섭색 금속(무지개빛) — Principled BSDF 5.x의 Thin Film 입력(있으면) + 각도 따라 도는 색"""
    m = bpy.data.materials.new('IP_Iridescent')
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (0.82, 0.78, 0.74, 1)
    p.inputs['Metallic'].default_value = 1.0
    p.inputs['Roughness'].default_value = 0.18
    for name, v in (('Thin Film Thickness', 420.0), ('Thin Film IOR', 1.45)):
        if name in p.inputs:
            p.inputs[name].default_value = v
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    cr = ramp.color_ramp
    cr.elements[0].color = (0.95, 0.55, 0.30, 1); cr.elements[1].color = (0.25, 0.55, 0.95, 1)
    e = cr.elements.new(0.5); e.color = (0.55, 0.95, 0.70, 1)
    nt.links.new(lw.outputs['Facing'], ramp.inputs['Fac'])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 0.65
    mix.inputs['A'].default_value = (0.82, 0.78, 0.74, 1)
    nt.links.new(ramp.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], p.inputs['Base Color'])
    return m


def floor_material():
    m = bpy.data.materials.new('IP_Floor')
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (0.015, 0.016, 0.02, 1)
    p.inputs['Roughness'].default_value = 0.32
    return m


def key_gn(obj, mod, name, frame, value):
    it = next(i for i in mod.node_group.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.in_out == 'INPUT' and i.name == name)
    getattr(mod.properties.inputs, it.identifier).value = value
    obj.keyframe_insert(data_path='modifiers["%s"].properties.inputs.%s.value' % (mod.name, it.identifier), frame=frame)


def build():
    sc = reset()
    mat = thin_film_metal()
    me = bpy.data.meshes.new('Helix')
    helix = bpy.data.objects.new('Helix', me)
    sc.collection.objects.link(helix)
    mod = helix.modifiers.new('GeometryNodes', 'NODES')
    mod.node_group = helix_group(mat)
    # 조형의 시간: Phase — 4장(8마디씩): 감김이 풀림 → 솟음 → 흔들림 → 가라앉음 (월드 프레임 = 앱 타임라인)
    bar = END_FRAME // BARS  # 60프레임
    for b, v in ((0, 0.0), (8, 0.35), (12, 0.2), (16, 0.85), (20, 0.6), (24, 1.0), (28, 0.45), (32, 0.1)):
        key_gn(helix, mod, 'Phase', 1 + b * bar, v)
    helix.rotation_euler = (0, 0, 0); helix.keyframe_insert('rotation_euler', index=2, frame=1)
    helix.rotation_euler = (0, 0, math.radians(540)); helix.keyframe_insert('rotation_euler', index=2, frame=END_FRAME)
    # 바닥(반사판)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -0.05))
    floor = bpy.context.active_object; floor.name = 'Floor'; floor.data.materials.append(floor_material())
    # 빛: 세 점 + 위 고리(lighting-lookdev 스튜디오 값 — 키 1 : 채움 0.25 : 뒤 0.8)
    def light(name, kind, loc, energy, color, size=1.0, rot=(0, 0, 0)):
        d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
        if kind == 'AREA':
            d.size = size
        o = bpy.data.objects.new(name, d); o.location = loc; o.rotation_euler = rot
        sc.collection.objects.link(o)
        return o
    light('Key', 'AREA', (3.2, -3.0, 3.6), 650, (1.0, 0.93, 0.86), 2.2, (math.radians(52), 0, math.radians(46)))
    light('Fill', 'AREA', (-3.6, -2.2, 1.6), 160, (0.80, 0.88, 1.0), 3.0, (math.radians(72), 0, math.radians(-58)))
    light('Rim', 'AREA', (0.2, 3.8, 2.8), 520, (0.70, 0.85, 1.0), 1.6, (math.radians(-60), 0, math.radians(180)))
    # 세계: 어두운 그라데이션
    w = bpy.data.worlds.new('IP_World'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background'); bg.inputs['Color'].default_value = (0.008, 0.009, 0.013, 1); bg.inputs['Strength'].default_value = 1.0
    # 카메라: 낮게 올려다봄 · 42mm(가장 큰 Phase·Twist에서도 전체가 들어옴)
    cd = bpy.data.cameras.new('Camera'); cd.lens = 42
    cam = bpy.data.objects.new('Camera', cd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (7.4, -8.2, 2.6)
    tgt = bpy.data.objects.new('CamTarget', None); tgt.location = (0, 0, 1.75); sc.collection.objects.link(tgt)
    c = cam.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
    sc.view_settings.view_transform = 'AgX'
    bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=False)
    return helix, mod


def measure(helix):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = helix.evaluated_get(dg)
    m = ev.to_mesh()
    area = sum(p.area for p in m.polygons)
    n = len(m.vertices)
    ev.to_mesh_clear()
    return area, n


if __name__ == '__main__':
    h, mod = build()
    sc = bpy.context.scene
    out = []
    for f in (1, 241, 481, 961, 1441, 1920):
        sc.frame_set(f)
        a, n = measure(h)
        out.append((f, round(a, 3), n))
    print('INTERPLAY_SCENE', OUT, 'frames(area)', out)
