"""TREE-01 Blender 쪽: 씨앗 → 새싹 → 웅장한 세계수 (사용자 2026-11-08 17:44 "블렌더로 씨앗에서부터 새싹이 되고 자라서 나무가 되는
과정을 3D로 디자인 …" · 17:54 "진짜 존나 웅장한 세계수처럼").

Blender 안에서 실행(Python 콘솔: exec(open(r'...tree_blender.py', encoding='utf-8').read())).
- 새 장면 'CW_Tree'만 만들고 그 장면으로 바꾼다. 다른 장면·물체·파일은 건드리지 않고 저장하지 않는다(다시 실행하면 이 장면만 새로 지음).
- 구조(사람이 고칠 수 있는 곳):
  * CW_Tree_Skeleton: 뿌리·줄기·가지·잔가지의 뼈대 곡선(점마다 birth = 그 점이 생기는 자람 값, rbase = 다 자랐을 때 굵기, depth).
  * Geometry Nodes 'CW_Tree_Grow': growth보다 늦게 생기는 점을 지우고 · 굵기를 나이만큼 · 곡선 → 껍질 몸통 · 잎/싹/빛 열매를 붙임.
  * 재질(껍질 무늬·빛나는 결·이끼 · 잎 · 열매)과 카메라 받침대.
- 움직임은 Blender가 만들지 않는다: 조종 물체 CW_Tree의 값 growth·sway·flutter·orbit·glow(TD가 계산해 앱이 넣음)만 따른다.
  10번/초로 와도 매끄럽게 보이도록 작은 타이머가 _gs·_ss·… 를 받은 값 쪽으로 조금씩 옮긴다.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

SCENE = 'CW_Tree'
CTRL = 'CW_Tree'
MARK = '_cw_tree'
KEYS = ('growth', 'sway', 'flutter', 'orbit', 'glow')
SMOOTH = {'growth': '_gs', 'sway': '_ss', 'flutter': '_fs', 'orbit': '_os', 'glow': '_ls'}
SEED = 11
SPEED = 46.0          # 자람 값 1당 자라는 길이(가지 끝으로 갈수록 늦게 생김)
TRUNK_H = 21.0


# ---------------------------------------------------------------- 정리 · 공통
def _clear():
    window = bpy.context.window
    old = bpy.data.scenes.get(SCENE)
    for obj in [o for o in bpy.data.objects if o.get(MARK)]:
        bpy.data.objects.remove(obj, do_unlink=True)
    if old is not None:
        if window is not None and window.scene == old:
            other = next((s for s in bpy.data.scenes if s != old), None)
            if other is not None:
                window.scene = other
        bpy.data.scenes.remove(old)
    for coll in (bpy.data.meshes, bpy.data.hair_curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights,
                 bpy.data.node_groups, bpy.data.worlds, bpy.data.collections):
        for item in [x for x in coll if x.get(MARK) and x.users == 0]:
            coll.remove(item)


def _mark(idb):
    idb[MARK] = 1
    return idb


def _var(driver, name, ctrl, key):
    v = driver.variables.new()
    v.name = name
    v.type = 'SINGLE_PROP'
    v.targets[0].id_type = 'OBJECT'
    v.targets[0].id = ctrl
    v.targets[0].data_path = '["%s"]' % key


VARS = {'g': '_gs', 's': '_ss', 'f': '_fs', 'o': '_os', 'l': '_ls'}


def _drive(owner, path, expr, ctrl, index=-1, names=('g',)):
    curves = owner.driver_add(path, index) if index >= 0 else owner.driver_add(path)
    for fc in (curves if isinstance(curves, list) else [curves]):
        fc.driver.type = 'SCRIPTED'
        for n in names:
            _var(fc.driver, n, ctrl, VARS[n])
        fc.driver.expression = expr


def _ramp(t0, dur):
    u = 'min(max((g-%.4f)/%.4f,0),1)' % (t0, dur)
    return '%s*(2-%s)' % (u, u)


# ---------------------------------------------------------------- 뼈대(뿌리·줄기·가지)
class Skeleton:
    def __init__(self, rnd):
        self.rnd = rnd
        self.splines = []  # [(points[(Vector, rbase, birth)], depth, kind)]

    def jitter(self, s):
        r = self.rnd
        return Vector((r.gauss(0, s), r.gauss(0, s), r.gauss(0, s)))

    def limb(self, start, direction, length, r0, r1, birth0, depth, kind='branch', parent_up=0.0):
        step = 0.32 if depth >= 3 else 0.42 if depth == 2 else 0.5
        n = max(4, int(length / step))
        pos, d = start.copy(), direction.normalized()
        pts = []
        gnarl = {0: 0.07, 1: 0.16, 2: 0.2, 3: 0.24}.get(depth, 0.24)
        for i in range(n + 1):
            t = i / n
            r = r0 + (r1 - r0) * (t ** 0.75)
            if kind == 'trunk':
                r *= 1.0 + 1.7 * math.exp(-pos.z / 1.6)  # 밑동이 넓게 퍼짐
            pts.append((pos.copy(), r, birth0 + (i * length / n) / (SPEED * (0.45 if kind == 'root' else 1.0))))
            if i == n:
                break
            if kind == 'root':
                d = (d + self.jitter(gnarl) + Vector((0, 0, -0.06 if pos.z > 0.15 else 0.04))).normalized()
            elif kind == 'trunk':
                d = (d + self.jitter(0.035) + Vector((-pos.x, -pos.y, 0)) * 0.02 + Vector((0, 0, 0.25))).normalized()
            else:
                d = (d + self.jitter(gnarl) + Vector((0, 0, parent_up))).normalized()
            pos = pos + d * (length / n)
            if kind == 'root' and pos.z < -0.25:
                pos.z = -0.25
        self.splines.append((pts, depth, kind))
        return pts

    def children(self, pts, kind, count, frac, angle, length, radius_k, golden=False):
        rnd = self.rnd
        n = len(pts) - 1
        for c in range(count):
            f = frac[0] + (frac[1] - frac[0]) * (c + rnd.uniform(0.1, 0.9)) / count
            i = max(1, min(n - 1, int(f * n)))
            p, r, b = pts[i]
            along = (pts[i + 1][0] - pts[i - 1][0]).normalized()
            side = along.orthogonal().normalized()
            side.rotate(Matrix.Rotation(c * 2.39996 + rnd.uniform(-0.25, 0.25) if golden else rnd.uniform(0, 6.283), 3, along))
            a = math.radians(rnd.uniform(*angle))
            d = (along * math.cos(a) + side * math.sin(a)).normalized()
            if kind == 'root':
                d.z = min(d.z, 0.05)
            L = length * rnd.uniform(0.75, 1.15) * (1.0 - 0.45 * f)
            yield p, d, L, r * radius_k, b + 0.004

    def build(self):
        rnd = self.rnd
        trunk = self.limb(Vector((0, 0, -0.2)), Vector((0, 0, 1)), TRUNK_H, 2.7, 0.5, 0.055, 0, kind='trunk')
        # 큰 가지: 줄기 위 42%~ — 바깥으로 길게(세계수의 넓은 갓)
        for p, d, L, r, b in self.children(trunk, 'trunk', 14, (0.4, 0.97), (70, 96), 34.0, 0.62, golden=True):
            d = (d + Vector((0, 0, 0.12))).normalized()
            limb1 = self.limb(p, d, L, r, r * 0.2, b, 1, parent_up=0.012)
            for p2, d2, L2, r2, b2 in self.children(limb1, 'branch', 7, (0.2, 0.96), (30, 65), L * 0.5, 0.6):
                limb2 = self.limb(p2, d2, L2, r2, r2 * 0.25, b2, 2, parent_up=0.05)
                for p3, d3, L3, r3, b3 in self.children(limb2, 'branch', 5, (0.25, 0.98), (28, 60), L2 * 0.45, 0.55):
                    limb3 = self.limb(p3, d3, L3, max(r3, 0.035), 0.02, b3, 3, parent_up=0.08)
                    for p4, d4, L4, r4, b4 in self.children(limb3, 'branch', 3, (0.3, 0.95), (30, 60), L3 * 0.5, 0.6):
                        self.limb(p4, d4, L4, max(r4, 0.025), 0.012, b4, 4, parent_up=0.1)
        # 뿌리: 밑동에서 땅 위로 굽이쳐 퍼짐
        for k in range(11):
            a = k * 6.283 / 11 + rnd.uniform(-0.2, 0.2)
            start = Vector((math.cos(a) * 1.4, math.sin(a) * 1.4, 2.4 + rnd.uniform(-0.4, 0.8)))
            d = Vector((math.cos(a), math.sin(a), -0.55)).normalized()
            root = self.limb(start, d, rnd.uniform(11, 19), 2.0, 0.06, 0.1 + rnd.uniform(0, 0.03), 1, kind='root')
            for p2, d2, L2, r2, b2 in self.children(root, 'root', 3, (0.25, 0.85), (30, 55), 5.0, 0.55):
                self.limb(p2, d2, L2, r2, 0.03, b2, 2, kind='root')
        return self

    def curve(self, name):
        """새 Curves 자료(점마다 속성을 담을 수 있음 · Catmull-Rom으로 매끄럽게)"""
        cv = _mark(bpy.data.hair_curves.new(name))
        sizes = [len(pts) for pts, _, _ in self.splines]
        cv.add_curves(sizes)
        flat, births, rbases, depths = [], [], [], []
        for pts, depth, kind in self.splines:
            for p, r, b in pts:
                flat.extend((p.x, p.y, p.z))
                births.append(b)
                rbases.append(r)
                depths.append(depth if kind != 'root' else 0)
        cv.position_data.foreach_set('vector', flat)
        res = cv.attributes.get('resolution') or cv.attributes.new('resolution', 'INT', 'CURVE')
        res.data.foreach_set('value', [2] * len(sizes))
        return cv, births, rbases, depths


def _set_point_attrs(obj, births, rbases, depths):
    data = obj.data
    for name, kind, values in (('birth', 'FLOAT', births), ('rbase', 'FLOAT', rbases), ('depth', 'INT', depths)):
        at = data.attributes.get(name) or data.attributes.new(name, kind, 'POINT')
        at.data.foreach_set('value', values)


# ---------------------------------------------------------------- 잎 · 열매 원본
def _leaf_cluster(rnd):
    mesh = _mark(bpy.data.meshes.new('CW_Tree_LeafCluster'))
    bm = bmesh.new()
    L, W = 0.34, 0.13
    stations = 4
    for k in range(16):  # 작은 잎 16장이 다발 둘레에 성기게(뭉친 덩어리로 안 보이게)
        rot = (Matrix.Rotation(rnd.uniform(0, 6.283), 4, 'Z') @ Matrix.Rotation(math.radians(rnd.uniform(-80, -15)), 4, 'X')
               @ Matrix.Rotation(math.radians(rnd.uniform(-35, 35)), 4, 'Y'))
        sc = rnd.uniform(0.6, 1.3)
        off = Vector((rnd.uniform(-0.32, 0.32), rnd.uniform(-0.32, 0.32), rnd.uniform(-0.2, 0.25)))

        def v(x, t, lift=0.0):
            return bm.verts.new(rot @ Vector((x, L * t, 0.12 * L * t * t + lift)) * sc + off)
        mid = [v(0, s / stations, 0.01) for s in range(stations + 1)]
        widths = [W * (math.sin(math.pi * s / stations) ** 0.85) * (1 - 0.25 * s / stations) for s in range(stations + 1)]
        left = [v(-widths[s], s / stations) for s in range(stations + 1)]
        right = [v(widths[s], s / stations) for s in range(stations + 1)]
        for s in range(stations):
            if s == 0:
                bm.faces.new((mid[0], left[1], mid[1]))
                bm.faces.new((mid[0], mid[1], right[1]))
            elif s == stations - 1:
                bm.faces.new((mid[s], left[s], mid[s + 1]))
                bm.faces.new((mid[s], mid[s + 1], right[s]))
            else:
                bm.faces.new((mid[s], left[s], left[s + 1], mid[s + 1]))
                bm.faces.new((mid[s], mid[s + 1], right[s + 1], right[s]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    return mesh


def _sphere(name, r, subdiv=2):
    mesh = _mark(bpy.data.meshes.new(name))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    return mesh


# ---------------------------------------------------------------- 재질
def _nodes(mat):
    mat.use_nodes = True
    return mat.node_tree.nodes, mat.node_tree.links


def _bark(ctrl):
    mat = _mark(bpy.data.materials.new('CW_Tree_Bark'))
    nodes, links = _nodes(mat)
    bsdf = nodes['Principled BSDF']
    tc = nodes.new('ShaderNodeTexCoord')
    mp = nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.6, 1.6, 0.35)
    links.new(tc.outputs['Object'], mp.inputs['Vector'])
    wave = nodes.new('ShaderNodeTexWave')
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'X'
    wave.inputs['Scale'].default_value = 3.0
    wave.inputs['Distortion'].default_value = 9.0
    wave.inputs['Detail'].default_value = 6.0
    links.new(mp.outputs['Vector'], wave.inputs['Vector'])
    vor = nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs['Scale'].default_value = 2.2
    links.new(mp.outputs['Vector'], vor.inputs['Vector'])
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 0.7
    noise.inputs['Detail'].default_value = 8.0
    links.new(tc.outputs['Object'], noise.inputs['Vector'])
    c1 = nodes.new('ShaderNodeMix'); c1.data_type = 'RGBA'
    c1.inputs['A'].default_value = (0.025, 0.017, 0.012, 1)
    c1.inputs['B'].default_value = (0.11, 0.08, 0.055, 1)
    links.new(wave.outputs['Fac'], c1.inputs['Factor'])
    geo = nodes.new('ShaderNodeNewGeometry')
    sep = nodes.new('ShaderNodeSeparateXYZ')
    links.new(geo.outputs['Normal'], sep.inputs['Vector'])
    moss_m = nodes.new('ShaderNodeMapRange')
    moss_m.inputs['From Min'].default_value = 0.35
    moss_m.inputs['From Max'].default_value = 0.85
    links.new(sep.outputs['Z'], moss_m.inputs['Value'])
    moss_k = nodes.new('ShaderNodeMath'); moss_k.operation = 'MULTIPLY'; moss_k.use_clamp = True
    links.new(moss_m.outputs['Result'], moss_k.inputs[0])
    links.new(noise.outputs['Fac'], moss_k.inputs[1])
    c2 = nodes.new('ShaderNodeMix'); c2.data_type = 'RGBA'
    c2.inputs['B'].default_value = (0.08, 0.16, 0.035, 1)
    links.new(moss_k.outputs['Value'], c2.inputs['Factor'])
    links.new(c1.outputs['Result'], c2.inputs['A'])
    links.new(c2.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.9
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.9
    bump.inputs['Distance'].default_value = 0.4
    hgt = nodes.new('ShaderNodeMath'); hgt.operation = 'ADD'
    links.new(wave.outputs['Fac'], hgt.inputs[0])
    links.new(vor.outputs['Distance'], hgt.inputs[1])
    links.new(hgt.outputs['Value'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    # 빛나는 결: 갈라진 틈이 glow만큼 푸르게
    crack = nodes.new('ShaderNodeMapRange')
    crack.inputs['From Min'].default_value = 0.014
    crack.inputs['From Max'].default_value = 0.0
    links.new(vor.outputs['Distance'], crack.inputs['Value'])
    glow = nodes.new('ShaderNodeValue'); glow.label = 'glow'
    _drive(glow.outputs[0], 'default_value', 'l', ctrl, names=('l',))
    em2 = nodes.new('ShaderNodeMath'); em2.operation = 'MULTIPLY'
    em2.inputs[1].default_value = 0.8
    links.new(glow.outputs[0], em2.inputs[0])
    em = nodes.new('ShaderNodeMath'); em.operation = 'MULTIPLY'
    links.new(crack.outputs['Result'], em.inputs[0])
    links.new(em2.outputs['Value'], em.inputs[1])
    bsdf.inputs['Emission Color'].default_value = (0.25, 0.85, 1.0, 1)
    links.new(em.outputs['Value'], bsdf.inputs['Emission Strength'])
    return mat


def _leafmat(ctrl):
    mat = _mark(bpy.data.materials.new('CW_Tree_Leaf'))
    nodes, links = _nodes(mat)
    bsdf = nodes['Principled BSDF']
    at = nodes.new('ShaderNodeAttribute')
    at.attribute_type = 'INSTANCER'
    at.attribute_name = 'lvar'
    ramp = nodes.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    els[0].color = (0.012, 0.06, 0.018, 1)
    els[1].color = (0.25, 0.3, 0.05, 1)
    els.new(0.45).color = (0.05, 0.2, 0.04, 1)
    els.new(0.85).color = (0.1, 0.3, 0.06, 1)
    links.new(at.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.55
    for name, v in (('Subsurface Weight', 0.25), ('Transmission Weight', 0.15)):
        if name in bsdf.inputs:
            bsdf.inputs[name].default_value = v
    bsdf.inputs['Emission Color'].default_value = (0.45, 1.0, 0.55, 1)
    _drive(bsdf.inputs['Emission Strength'], 'default_value', '0.06*l', ctrl, names=('l',))
    mat.use_backface_culling = False
    return mat


def _emitmat(name, color, ctrl, expr):
    mat = _mark(bpy.data.materials.new(name))
    nodes, links = _nodes(mat)
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Emission Color'].default_value = (*color, 1)
    _drive(bsdf.inputs['Emission Strength'], 'default_value', expr, ctrl, names=('g', 'l'))
    return mat


def _ground():
    mat = _mark(bpy.data.materials.new('CW_Tree_Ground'))
    nodes, links = _nodes(mat)
    bsdf = nodes['Principled BSDF']
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 0.25
    noise.inputs['Detail'].default_value = 10
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.02, 0.025, 0.015, 1)
    ramp.color_ramp.elements[1].color = (0.06, 0.08, 0.03, 1)
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 1.0
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.5
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


# ---------------------------------------------------------------- Geometry Nodes: 자람
def _grow_group(bark, leafmat, fruitmat, budmat, leaf_obj, fruit_obj):
    ng = _mark(bpy.data.node_groups.new('CW_Tree_Grow', 'GeometryNodeTree'))
    io = ng.interface
    io.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    s_growth = io.new_socket('Growth', in_out='INPUT', socket_type='NodeSocketFloat')
    s_growth.default_value = 0.5
    io.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, L = ng.nodes, ng.links
    gi = N.new('NodeGroupInput')
    go = N.new('NodeGroupOutput')

    def attr(name, kind='FLOAT'):
        n = N.new('GeometryNodeInputNamedAttribute')
        n.data_type = kind
        n.inputs['Name'].default_value = name
        return n.outputs['Attribute']

    def math_(op, a, b=None, clamp=False):
        n = N.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    growth = gi.outputs['Growth']
    age = math_('SUBTRACT', growth, attr('birth'))               # 이 점이 생긴 뒤 지난 자람
    cmp = N.new('FunctionNodeCompare'); cmp.data_type = 'FLOAT'; cmp.operation = 'LESS_THAN'
    L.new(age, cmp.inputs['A']); cmp.inputs['B'].default_value = 0.0
    dele = N.new('GeometryNodeDeleteGeometry'); dele.domain = 'POINT'
    L.new(gi.outputs[0], dele.inputs['Geometry'])
    L.new(cmp.outputs['Result'], dele.inputs['Selection'])
    thick = math_('POWER', math_('DIVIDE', age, 0.6, clamp=True), 1.15)
    rad = math_('MAXIMUM', math_('MULTIPLY', attr('rbase'), thick), 0.015)
    setr = N.new('GeometryNodeSetCurveRadius')
    L.new(dele.outputs['Geometry'], setr.inputs['Curve'])
    L.new(rad, setr.inputs['Radius'])
    circle = N.new('GeometryNodeCurvePrimitiveCircle')
    circle.inputs['Resolution'].default_value = 10
    tomesh = N.new('GeometryNodeCurveToMesh')
    L.new(setr.outputs['Curve'], tomesh.inputs['Curve'])
    L.new(circle.outputs['Curve'], tomesh.inputs['Profile Curve'])
    if 'Scale' in tomesh.inputs:
        L.new(N.new('GeometryNodeInputRadius').outputs[0], tomesh.inputs['Scale'])
    if 'Fill Caps' in tomesh.inputs:
        tomesh.inputs['Fill Caps'].default_value = True
    # 껍질 굴곡: 위치(세로로 늘인 좌표)의 잡음 × 다 자란 굵기 → 법선 방향으로(굵은 줄기·뿌리는 깊게 파이고 잔가지는 매끈)
    pos = N.new('GeometryNodeInputPosition')
    stretch = N.new('ShaderNodeVectorMath'); stretch.operation = 'MULTIPLY'
    stretch.inputs[1].default_value = (1.4, 1.4, 0.3)
    L.new(pos.outputs[0], stretch.inputs[0])
    bnoise = N.new('ShaderNodeTexNoise')
    bnoise.inputs['Scale'].default_value = 2.2
    bnoise.inputs['Detail'].default_value = 6.0
    L.new(stretch.outputs[0], bnoise.inputs['Vector'])
    depth = math_('MULTIPLY', math_('SUBTRACT', bnoise.outputs['Fac'], 0.5), math_('MULTIPLY', attr('rbase'), 0.55))
    normal = N.new('GeometryNodeInputNormal')
    push = N.new('ShaderNodeVectorMath'); push.operation = 'SCALE'
    L.new(normal.outputs[0], push.inputs[0])
    L.new(depth, push.inputs['Scale'])
    setp = N.new('GeometryNodeSetPosition')
    L.new(tomesh.outputs['Mesh'], setp.inputs['Geometry'])
    L.new(push.outputs[0], setp.inputs['Offset'])
    smooth = N.new('GeometryNodeSetShadeSmooth')
    L.new(setp.outputs['Geometry'], smooth.inputs['Geometry'])
    setm = N.new('GeometryNodeSetMaterial')
    setm.inputs['Material'].default_value = bark
    L.new(smooth.outputs['Geometry'], setm.inputs['Geometry'])

    def scatter(src_obj, mat, depth_min, delay, dur, prob, size_lo, size_hi, seed, endpoints=False):
        info = N.new('GeometryNodeObjectInfo')
        info.inputs['Object'].default_value = src_obj
        grown = math_('DIVIDE', math_('SUBTRACT', age, delay), dur, clamp=True)
        dsel = N.new('FunctionNodeCompare'); dsel.data_type = 'INT'; dsel.operation = 'GREATER_EQUAL'
        L.new(attr('depth', 'INT'), dsel.inputs['A']); dsel.inputs['B'].default_value = depth_min
        visible = N.new('FunctionNodeCompare'); visible.data_type = 'FLOAT'; visible.operation = 'GREATER_THAN'
        L.new(grown, visible.inputs['A']); visible.inputs['B'].default_value = 0.001
        rnd = N.new('FunctionNodeRandomValue'); rnd.data_type = 'BOOLEAN'
        rnd.inputs['Probability'].default_value = prob
        rnd.inputs['Seed'].default_value = seed
        both = N.new('FunctionNodeBooleanMath'); both.operation = 'AND'
        L.new(dsel.outputs['Result'], both.inputs[0]); L.new(visible.outputs['Result'], both.inputs[1])
        sel = N.new('FunctionNodeBooleanMath'); sel.operation = 'AND'
        L.new(both.outputs[0], sel.inputs[0]); L.new(rnd.outputs['Value'], sel.inputs[1])
        if endpoints:
            ep = N.new('GeometryNodeCurveEndpointSelection')
            ep.inputs['Start Size'].default_value = 0
            ep.inputs['End Size'].default_value = 1
            s2 = N.new('FunctionNodeBooleanMath'); s2.operation = 'AND'
            L.new(sel.outputs[0], s2.inputs[0]); L.new(ep.outputs[0], s2.inputs[1])
            sel = s2
        inst = N.new('GeometryNodeInstanceOnPoints')
        L.new(setr.outputs['Curve'], inst.inputs['Points'])
        L.new(sel.outputs[0], inst.inputs['Selection'])
        L.new(info.outputs['Geometry'], inst.inputs['Instance'])
        rr = N.new('FunctionNodeRandomValue'); rr.data_type = 'FLOAT_VECTOR'
        rr.inputs['Max'].default_value = (6.283, 6.283, 6.283)
        rr.inputs['Seed'].default_value = seed + 1
        L.new(rr.outputs['Value'], inst.inputs['Rotation'])
        rs = N.new('FunctionNodeRandomValue'); rs.data_type = 'FLOAT'
        rs.inputs['Min'].default_value = size_lo; rs.inputs['Max'].default_value = size_hi
        rs.inputs['Seed'].default_value = seed + 2
        L.new(math_('MULTIPLY', rs.outputs['Value'], math_('POWER', grown, 0.7)), inst.inputs['Scale'])
        store = N.new('GeometryNodeStoreNamedAttribute')
        store.data_type = 'FLOAT'; store.domain = 'INSTANCE'
        store.inputs['Name'].default_value = 'lvar'
        rv = N.new('FunctionNodeRandomValue'); rv.data_type = 'FLOAT'
        rv.inputs['Seed'].default_value = seed + 3
        L.new(inst.outputs['Instances'], store.inputs['Geometry'])
        L.new(rv.outputs['Value'], store.inputs['Value'])
        sm = N.new('GeometryNodeSetMaterial')
        sm.inputs['Material'].default_value = mat
        L.new(store.outputs['Geometry'], sm.inputs['Geometry'])
        return sm.outputs['Geometry']

    leaves = scatter(leaf_obj, leafmat, 3, 0.03, 0.12, 1.0, 1.0, 2.0, 3)
    buds = scatter(leaf_obj, budmat, 1, 0.0, 0.02, 1.0, 0.35, 0.55, 17, endpoints=True)
    fruits = scatter(fruit_obj, fruitmat, 3, 0.12, 0.08, 0.035, 0.7, 1.3, 29)
    join = N.new('GeometryNodeJoinGeometry')
    for g in (setm.outputs['Geometry'], leaves, buds, fruits):
        L.new(g, join.inputs['Geometry'])
    L.new(join.outputs['Geometry'], go.inputs[0])
    # 보기 좋게 늘어놓기(사람이 노드 편집기에서 읽을 수 있게)
    for i, n in enumerate(N):
        n.location = ((i % 12) * 220 - 1300, -(i // 12) * 260)
    gi.location, go.location = (-1700, 0), (1500, 0)
    return ng, s_growth.identifier


# ---------------------------------------------------------------- 짓기
def build():
    _clear()
    rnd = random.Random(SEED)
    scene = _mark(bpy.data.scenes.new(SCENE))
    if bpy.context.window is not None:
        bpy.context.window.scene = scene
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
    world = _mark(bpy.data.worlds.new(SCENE + '_World'))
    world.use_nodes = True
    wn, wl = world.node_tree.nodes, world.node_tree.links
    bg = wn['Background']
    tc = wn.new('ShaderNodeTexCoord')
    sep = wn.new('ShaderNodeSeparateXYZ')
    wl.new(tc.outputs['Generated'], sep.inputs['Vector'])
    wr = wn.new('ShaderNodeValToRGB')
    e = wr.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.30, 0.16, 0.10, 1)   # 지평선 노을
    e[1].position, e[1].color = 0.55, (0.006, 0.01, 0.03, 1)  # 높은 하늘
    e.new(0.16).color = (0.07, 0.06, 0.12, 1)
    wl.new(sep.outputs['Z'], wr.inputs['Fac']); wl.new(wr.outputs['Color'], bg.inputs['Color'])
    scene.world = world
    link = scene.collection.objects.link

    ctrl = _mark(bpy.data.objects.new(CTRL, None))
    ctrl.empty_display_size = 0.5
    ctrl.location = (6, -6, 0)
    for k in KEYS:
        ctrl[k] = 0.0
        ctrl[SMOOTH[k]] = 0.0
    ctrl['growth'] = 0.02
    ctrl['_gs'] = 0.02
    link(ctrl)

    src = _mark(bpy.data.collections.new('CW_Tree_Sources'))
    scene.collection.children.link(src)
    leaf_obj = _mark(bpy.data.objects.new('CW_Tree_LeafSource', _leaf_cluster(rnd)))
    fruit_obj = _mark(bpy.data.objects.new('CW_Tree_FruitSource', _sphere('CW_Tree_Fruit', 0.13)))
    src.objects.link(leaf_obj)
    src.objects.link(fruit_obj)
    for lc in scene.view_layers[0].layer_collection.children:
        if lc.collection == src:
            lc.exclude = True

    bark = _bark(ctrl)
    leafmat = _leafmat(ctrl)
    fruitmat = _emitmat('CW_Tree_Fruit', (1.0, 0.72, 0.3), ctrl, '0.5+14*l')
    budmat = _emitmat('CW_Tree_Bud', (0.55, 1.0, 0.45), ctrl, '0.12+0.5*l')

    sk = Skeleton(rnd).build()
    cu, births, rbases, depths = sk.curve('CW_Tree_Skeleton')
    tree = _mark(bpy.data.objects.new('CW_Tree_Skeleton', cu))
    link(tree)
    _set_point_attrs(tree, births, rbases, depths)
    ng, growth_id = _grow_group(bark, leafmat, fruitmat, budmat, leaf_obj, fruit_obj)
    mod = tree.modifiers.new('CW_Tree_Grow', 'NODES')
    mod.node_group = ng
    props = getattr(mod, 'properties', None)  # Blender 5.x: modifier.properties.inputs.<Socket>.value · 옛 판: mod["Socket"]
    if props is not None and hasattr(props, 'inputs'):
        _drive(getattr(props.inputs, growth_id), 'value', 'g', ctrl)
    else:
        _drive(mod, '["%s"]' % growth_id, 'g', ctrl)
    # 바람 흔들림은 부모 빈 물체에(나무 자체의 드라이버는 growth 하나 — 흔들림 때문에 Geometry Nodes가 다시 계산되지 않게)
    sway = _mark(bpy.data.objects.new('CW_Tree_Sway', None))
    link(sway)
    tree.parent = sway
    _drive(sway, 'rotation_euler', '0.012*s+0.003*f', ctrl, index=0, names=('s', 'f'))
    _drive(sway, 'rotation_euler', '0.008*s-0.002*f', ctrl, index=1, names=('s', 'f'))

    gm = _mark(bpy.data.meshes.new('CW_Tree_Ground'))
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=90, y_segments=90, size=240)
    for v in bm.verts:
        d = v.co.length
        v.co.z = 0.9 * math.exp(-(d / 7.0) ** 2) - 0.2 + 0.25 * math.sin(v.co.x * 0.21) * math.cos(v.co.y * 0.17) * min(1, d / 15)
    bm.to_mesh(gm)
    bm.free()
    for p in gm.polygons:
        p.use_smooth = True
    ground = _mark(bpy.data.objects.new('CW_Tree_Ground', gm))
    ground.data.materials.append(_ground())
    link(ground)

    for layer, (radius, lo_h, hi_h, color) in enumerate(((320, 18, 55, (0.05, 0.06, 0.1)), (210, 4, 16, (0.008, 0.01, 0.018)))):
        mm = _mark(bpy.data.meshes.new('CW_Tree_Mountains_%d' % layer))
        bm = bmesh.new()
        ring, segs = [], 220
        phases = [rnd.uniform(0, 6.283) for _ in range(4)]
        for k in range(segs):
            a = k * 6.283 / segs
            n = (0.45 * math.sin(a * 2 + phases[0]) + 0.3 * math.sin(a * 5 + phases[1]) + 0.17 * math.sin(a * 11 + phases[2]) + 0.08 * math.sin(a * 23 + phases[3]))
            h = lo_h + (hi_h - lo_h) * max(0.0, 0.5 + n)
            ring.append((bm.verts.new((math.cos(a) * (radius + 12), math.sin(a) * (radius + 12), -2)), bm.verts.new((math.cos(a) * radius, math.sin(a) * radius, h))))
        for k in range(segs):
            (a0, b0), (a1, b1) = ring[k], ring[(k + 1) % segs]
            bm.faces.new((a0, a1, b1, b0))
        bm.to_mesh(mm)
        bm.free()
        mountains = _mark(bpy.data.objects.new('CW_Tree_Mountains_%d' % layer, mm))
        mmat = _mark(bpy.data.materials.new('CW_Tree_MountainMat_%d' % layer))
        mn, _ = _nodes(mmat)
        mn['Principled BSDF'].inputs['Base Color'].default_value = (*color, 1)
        mn['Principled BSDF'].inputs['Roughness'].default_value = 1.0
        mn['Principled BSDF'].inputs['Emission Color'].default_value = (*color, 1)
        mn['Principled BSDF'].inputs['Emission Strength'].default_value = 0.22 if layer == 0 else 0.0
        mountains.data.materials.append(mmat)
        link(mountains)

    seed = _mark(bpy.data.objects.new('CW_Tree_Seed', _sphere('CW_Tree_Seed', 0.15, 3)))
    seed.location = (0, 0, 0.78)
    seed.data.materials.append(_emitmat('CW_Tree_SeedMat', (1.0, 0.75, 0.35), ctrl, '0.9*max(0,1-g*7)'))
    link(seed)
    _drive(seed, 'scale', 'max(0,1.15-1.2*min(max((g-0.05)/0.12,0),1))', ctrl)

    sun = _mark(bpy.data.objects.new('CW_Tree_Sun', _mark(bpy.data.lights.new('CW_Tree_Sun', 'SUN'))))
    sun.data.energy = 2.4
    sun.data.color = (1.0, 0.72, 0.45)
    sun.data.angle = math.radians(3)
    sun.rotation_euler = (math.radians(72), 0, math.radians(35))
    link(sun)
    moon = _mark(bpy.data.objects.new('CW_Tree_Moon', _mark(bpy.data.lights.new('CW_Tree_Moon', 'SUN'))))
    moon.data.energy = 1.2
    moon.data.color = (0.45, 0.6, 1.0)
    moon.rotation_euler = (math.radians(60), 0, math.radians(200))
    link(moon)
    heart = _mark(bpy.data.objects.new('CW_Tree_Heart', _mark(bpy.data.lights.new('CW_Tree_Heart', 'POINT'))))
    heart.location = (0, 0, 15)
    heart.data.color = (0.4, 0.9, 1.0)
    heart.data.shadow_soft_size = 4
    link(heart)
    _drive(heart.data, 'energy', '30000*l*min(1,max(0,(g-0.45)/0.3))', ctrl, names=('g', 'l'))

    rig = _mark(bpy.data.objects.new('CW_Tree_CamRig', None))
    rig.location = (0, 0, 0.9)  # 둔덕 꼭대기 높이 — 씨앗 때 카메라가 땅속에 들어가지 않게
    link(rig)
    _drive(rig, 'scale', '0.045+0.955*(%s)' % _ramp(0.02, 0.62), ctrl)
    _drive(rig, 'rotation_euler', 'o', ctrl, index=2, names=('o',))
    cam = _mark(bpy.data.objects.new('CW_Tree_Camera', _mark(bpy.data.cameras.new('CW_Tree_Camera'))))
    cam.data.lens = 18
    cam.data.clip_start = 0.02
    cam.data.clip_end = 600
    cam.parent = rig
    cam.location = (0, -42.0, 2.0)
    cam.rotation_euler = (math.radians(104), 0, 0)
    link(cam)
    scene.camera = cam

    _view()
    _start_smoothing()
    print('CW tree: %d curves, %d points, %d objects in scene %s' % (len(cu.curves), len(births), len(scene.objects), SCENE))


def _view():
    wm = bpy.context.window_manager
    for window in (wm.windows if wm is not None else []):
        for area in window.screen.areas:
            if area.type != 'VIEW_3D':
                continue
            space = area.spaces.active
            space.shading.type = 'MATERIAL'
            space.overlay.show_overlays = False
            space.region_3d.view_perspective = 'CAMERA'
            space.clip_end = 1000
            for name in ('use_scene_world', 'use_scene_lights'):
                if hasattr(space.shading, name):
                    setattr(space.shading, name, True)
            # 카메라 테두리가 3D 화면을 꽉 채우게(앱·TD로 가는 그림 = 이 화면) — 이 화면이 보일 때만 됨
            region = next((r for r in area.regions if r.type == 'WINDOW'), None)
            if region is not None:
                try:
                    with bpy.context.temp_override(window=window, area=area, region=region):
                        bpy.ops.view3d.view_center_camera()
                except Exception as error:  # noqa: BLE001 - 보기만 맞추는 것, 실패해도 작품은 그대로
                    print('CW tree: camera fit skipped: %s' % error)


def _start_smoothing():
    ns = bpy.app.driver_namespace
    old = ns.get('cw_tree_timer')
    if old is not None and bpy.app.timers.is_registered(old):
        bpy.app.timers.unregister(old)

    def tick():
        ctrl = bpy.data.objects.get(CTRL)
        if ctrl is None or not ctrl.get(MARK):
            return None
        moved = False
        for k in KEYS:
            want, cur = float(ctrl.get(k, 0.0)), float(ctrl.get(SMOOTH[k], 0.0))
            # growth는 나무 전체(Geometry Nodes)를 다시 계산하므로 0.0015 넘게 바뀔 때만(real-app 2026-11-08: 30번/초로 바꾸면 Blender가 버벅임)
            # 걸음 제한 없음(real-app 2026-11-08: Blender가 느릴 때 걸음 제한이 TD보다 20~40초 늦게 만듦) — 매끄럽게만
            if abs(want - cur) > (0.0015 if k == 'growth' else 1e-4):
                ctrl[SMOOTH[k]] = cur + (want - cur) * (0.5 if k in ('sway', 'flutter') else 0.35)
                moved = True
        if moved:
            ctrl.update_tag()
            for window in bpy.context.window_manager.windows:
                for area in window.screen.areas:
                    if area.type == 'VIEW_3D':
                        area.tag_redraw()
        return 1 / 30

    ns['cw_tree_timer'] = tick
    bpy.app.timers.register(tick, first_interval=0.1, persistent=False)


build()
