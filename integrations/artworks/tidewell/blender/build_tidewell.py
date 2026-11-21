# SPDX-License-Identifier: GPL-3.0-or-later
'''ART-TIDEWELL-01 「조수정(潮水晶) — Tidewell」 Blender 장면을 처음부터 짓는 글(bpy · Blender 5.3에서 확인).
콘셉트·평가 기준: docs/working/ARTWORK_TIDEWELL_20261122.md

  python3.13 build_tidewell.py [out.blend]        (bpy 모듈)
  blender -b --factory-startup --python build_tidewell.py -- [out.blend]

물체
- Crystal  : Geometry Nodes 'TW_Crystal'(수정자 이름 GeometryNodes). 핵에서 3세대로 가지 치는 육각 기둥 결정(끝이 뾰족함).
             노출 입력 Growth(0..1 · 앱이 박으로 몬다 — 키프레임 없음) · Branching(0..1) · Dissolve(0..1 · 월드 타임라인이 장마다 몬다 — 키프레임) · Seed(정수).
             결정마다 태어나는 때(tw_birth)·크기(tw_sz, 멱분포)·녹는 정도(tw_k)를 점 속성으로 갖고, Growth가 태어난 결정을 키우고
             Dissolve가 결정을 줄이며(부피) 가장자리를 둥글게 깎고 구멍을 낸다(침식). 셰이더가 읽는 속성: tw_age · tw_melt.
- Brine    : GN 'TW_Brine'(잔물결 — 결정 둘레 동심원 + 잔 노이즈, 장면 시간으로 움직임) + Solidify(두께) — 굴절·흡수 재질.
- Cavern   : GN 'TW_Cavern'(암염 동굴 벽 — 퇴적 줄무늬·결정면 변위 + 결정이 뿌리내린 소금 둔덕).
- Mist     : 체적 안개 상자. 조명 CausticSpot(수면 아래 → 위, 빛 노드로 커스틱 무늬) · PoolGlow · RimLight(차가운 림) · CoreGlow(결정 안 빛).
- Cam      : Track To(CamAim) · 4장 이동 키프레임.
시간: 72 BPM · 64마디 · 24 fps → 1마디 = 80프레임, 장 경계 마디 1/13/33/49 = 프레임 1/961/2561/3841, 끝 5120.
'''
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = os.path.abspath(argv[0]) if argv else os.path.join(HERE, 'tidewell.blend')

FPS, BPM, BARS = 24, 72, 64
FRAMES_PER_BAR = int(round(FPS * 60 / BPM * 4))  # 80
CHAPTER_BARS = (1, 13, 33, 49)
CHAPTER_FRAMES = tuple(1 + (b - 1) * FRAMES_PER_BAR for b in CHAPTER_BARS)  # 1 961 2561 3841
END_FRAME = BARS * FRAMES_PER_BAR  # 5120

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Tidewell'


# ---------------------------------------------------------------- 노드 짓기 도우미
class Builder:
    '''노드 트리 하나에 노드를 더하고 잇는 작은 도우미. 값(숫자·튜플)은 소켓 기본값으로, 소켓은 연결로.'''

    def __init__(self, tree):
        self.t = tree
        self.frame = None
        self.col = {}

    def section(self, label, x, y=0):
        fr = self.t.nodes.new('NodeFrame')
        fr.label = label
        fr.name = 'Frame ' + label
        fr.label_size = 28
        self.frame = fr
        self.col[fr.name] = [x, y, 0]
        return fr

    def node(self, kind, name=None, label=None, **props):
        n = self.t.nodes.new(kind)
        if name:
            n.name = name
        if label:
            n.label = label
        for k, v in props.items():
            setattr(n, k, v)
        if self.frame is not None:
            x, y, k = self.col[self.frame.name]
            n.location = (x + (k // 7) * 210, y - (k % 7) * 170)
            self.col[self.frame.name][2] += 1
            n.parent = self.frame
        return n

    @staticmethod
    def sock(n, name, side='in', nth=0):
        socks = n.inputs if side == 'in' else n.outputs
        if isinstance(name, int):
            return socks[name]
        hits = [s for s in socks if s.name == name and s.enabled]
        if not hits:
            hits = [s for s in socks if s.name == name]
        if len(hits) <= nth:
            raise KeyError('%s: %s 소켓 없음 (%s)' % (n.bl_idname, name, [s.name for s in socks]))
        return hits[nth]

    def put(self, sock, v):
        if v is None:
            return
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=None, c=None, name=None, clamp=False):
        n = self.node('ShaderNodeMath', name, operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def vmath(self, op, a, b=None, c=None, name=None, out=0):
        n = self.node('ShaderNodeVectorMath', name, operation=op)
        if op == 'SCALE':
            self.put(n.inputs[0], a)
            self.put(self.sock(n, 'Scale'), b)
        else:
            for i, v in enumerate((a, b, c)):
                self.put(n.inputs[i], v)
        return n.outputs[out]

    def rand(self, kind, lo, hi, seed, offset, name=None, ident=None):
        n = self.node('FunctionNodeRandomValue', name, data_type=kind)
        if kind == 'BOOLEAN':
            self.put(self.sock(n, 'Probability'), lo)
        else:
            self.put(self.sock(n, 'Min'), lo)
            self.put(self.sock(n, 'Max'), hi)
        sd = self.math('ADD', seed, float(offset)) if isinstance(seed, bpy.types.NodeSocket) else seed + offset
        self.put(self.sock(n, 'Seed'), sd)
        if ident is not None:
            self.put(self.sock(n, 'ID'), ident)
        return self.sock(n, 'Value', 'out')

    def attr(self, name, kind='FLOAT'):
        n = self.node('GeometryNodeInputNamedAttribute', 'Read ' + name, data_type=kind)
        n.inputs['Name'].default_value = name
        return self.sock(n, 'Attribute', 'out')

    def store(self, geo, name, value, kind='FLOAT', domain='POINT'):
        n = self.node('GeometryNodeStoreNamedAttribute', 'Store ' + name, data_type=kind, domain=domain)
        self.put(n.inputs['Geometry'], geo)
        n.inputs['Name'].default_value = name
        self.put(self.sock(n, 'Value'), value)
        return n.outputs['Geometry']

    def mix_vec(self, f, a, b):
        n = self.node('ShaderNodeMix', data_type='VECTOR')
        self.put(self.sock(n, 'Factor'), f)
        self.put(self.sock(n, 'A'), a)
        self.put(self.sock(n, 'B'), b)
        return self.sock(n, 'Result', 'out')

    def combine(self, x, y, z):
        n = self.node('ShaderNodeCombineXYZ')
        for s, v in zip(n.inputs, (x, y, z)):
            self.put(s, v)
        return n.outputs[0]

    def sep(self, v):
        n = self.node('ShaderNodeSeparateXYZ')
        self.put(n.inputs[0], v)
        return n.outputs


def gn_group(name):
    t = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    return t


def iface(t, name, kind, value, lo=None, hi=None, desc=''):
    s = t.interface.new_socket(name, in_out='INPUT', socket_type=kind)
    s.default_value = value
    if lo is not None:
        s.min_value, s.max_value = lo, hi
    s.description = desc
    return s


# ---------------------------------------------------------------- 결정 TW_Crystal
def build_crystal_group():
    t = gn_group('TW_Crystal')
    iface(t, 'Growth', 'NodeSocketFloat', 0.6, 0.0, 1.0, '결정이 맺힌 정도 — 앱이 박 엔벌로프로 몬다')
    iface(t, 'Branching', 'NodeSocketFloat', 0.55, 0.0, 1.0, '가지 수·가지 각도의 벌어짐')
    iface(t, 'Dissolve', 'NodeSocketFloat', 0.0, 0.0, 1.0, '녹음 — 결정이 줄고 가장자리가 깎임(월드 타임라인 키프레임)')
    iface(t, 'Seed', 'NodeSocketInt', 7, 0, 100000, '결정 배치 씨앗')
    B = Builder(t)
    gin = t.nodes.new('NodeGroupInput'); gin.location = (-2400, 0)
    gout = t.nodes.new('NodeGroupOutput'); gout.location = (3400, 0)
    G, BR, D, SEED = gin.outputs['Growth'], gin.outputs['Branching'], gin.outputs['Dissolve'], gin.outputs['Seed']

    # --- 1세대: 핵 둘레의 첫 결정들
    B.section('1세대 핵 결정(Nucleation)', -2100, 600)
    pts = B.node('GeometryNodePoints', 'TW_PrimaryCount', label='1세대 결정 수')
    pts.inputs['Count'].default_value = 72
    idx = B.node('GeometryNodeInputIndex').outputs[0]
    rv = B.rand('FLOAT_VECTOR', (-1.0, -1.0, -0.25), (1.0, 1.0, 1.0), SEED, 0, 'TW_RandDir')
    spread = B.math('MULTIPLY_ADD', BR, 0.45, 0.3, name='TW_Spread')  # Branching이 1세대 각도도 벌림
    up = (0.0, 0.0, 1.0)
    d0 = B.vmath('NORMALIZE', B.mix_vec(spread, up, B.vmath('NORMALIZE', rv)))
    r1 = B.rand('FLOAT', 0.0, 1.0, SEED, 1)
    first = B.math('GREATER_THAN', idx, 0.5)  # 0번은 씨앗: 언제나 맨 먼저 태어남
    birth = B.math('MULTIPLY', first, B.math('MULTIPLY_ADD', B.math('POWER', r1, 0.85), 0.9, 0.03), name='TW_BirthOrder')
    r2 = B.rand('FLOAT', 0.0, 1.0, SEED, 2)
    sz = B.math('MULTIPLY', B.math('MULTIPLY_ADD', B.math('POWER', r2, 2.6), 1.15, 0.28, name='TW_SizeDist'),
                B.math('MULTIPLY_ADD', birth, -0.55, 1.3))  # 멱분포 크기 · 일찍 난 결정이 큼
    sz = B.math('MAXIMUM', sz, B.math('MULTIPLY', B.math('SUBTRACT', 1.0, first), 0.75))  # 씨앗은 큼
    k = B.rand('FLOAT', 0.45, 1.45, SEED, 3, 'TW_MeltSpread')
    lf = B.rand('FLOAT', 0.75, 1.7, SEED, 4)
    tf = B.rand('FLOAT', 0.6, 1.35, SEED, 5)
    r6 = B.rand('FLOAT', 0.0, 1.0, SEED, 6)
    root = B.vmath('MULTIPLY', B.vmath('MULTIPLY', rv, (1.0, 1.0, 0.0)), B.combine(B.math('MULTIPLY', r6, 0.42), B.math('MULTIPLY', r6, 0.34), 0.0))
    root = B.vmath('ADD', root, (0.0, 0.0, 0.06))
    geo = B.node('GeometryNodeSetPosition', 'TW_RootPlace')
    B.put(geo.inputs['Geometry'], pts.outputs[0]); B.put(geo.inputs['Position'], root)
    g = geo.outputs[0]
    for nm, v, kind in (('tw_dir', d0, 'FLOAT_VECTOR'), ('tw_birth', birth, 'FLOAT'), ('tw_sz', sz, 'FLOAT'), ('tw_k', k, 'FLOAT'),
                        ('tw_lf', lf, 'FLOAT'), ('tw_tf', tf, 'FLOAT')):
        g = B.store(g, nm, v, kind)
    gen1 = g

    # --- Growth · Dissolve → 결정 하나의 크기(장소마다 다시 계산되는 필드 — 세대 모두에 같은 법칙)
    def size_field(prefix):
        B.section('%s 크기 = 성장 × (1 − 녹음)' % prefix, B.col[B.frame.name][0] + 1500, 600)
        bt = B.attr('tw_birth')
        mat = B.math('DIVIDE', B.math('SUBTRACT', G, bt), 0.2, clamp=True, name='%s Maturity' % prefix)
        grown = B.math('MULTIPLY', B.attr('tw_sz'), B.math('POWER', mat, 0.7))
        melt = B.math('MULTIPLY', B.math('MULTIPLY', D, B.attr('tw_k')), 1.05, clamp=True, name='%s Melt' % prefix)
        return B.math('MULTIPLY', grown, B.math('MULTIPLY_ADD', melt, -0.88, 1.0)), mat, melt

    # --- 가지: 앞 세대의 결정 위 어딘가에서 다른 각도로 돋음
    def branch(src, gen, amount, size_lo, size_hi, angle_lo, angle_gain, birth_gap):
        s_parent, _, _ = size_field('%d세대 어버이' % gen)
        B.section('%d세대 가지(Accretion)' % gen, B.col[B.frame.name][0] + 1500, 600)
        dup = B.node('GeometryNodeDuplicateElements', 'TW_BranchAmount%d' % gen, label='%d세대 가지 수(어버이마다)' % gen, domain='POINT')
        B.put(dup.inputs['Geometry'], src)
        dup.inputs['Amount'].default_value = amount
        seed = B.math('ADD', SEED, 100.0 * gen)
        u = B.rand('FLOAT', 0.22, 0.85, seed, 0)
        rvb = B.vmath('NORMALIZE', B.rand('FLOAT_VECTOR', (-1.0, -1.0, -0.6), (1.0, 1.0, 1.0), seed, 1))
        pdir = B.attr('tw_dir', 'FLOAT_VECTOR')
        plen = B.math('MULTIPLY', B.math('MULTIPLY', s_parent, B.attr('tw_lf')), 1.25)
        pos = B.node('GeometryNodeInputPosition').outputs[0]
        npos = B.vmath('ADD', pos, B.vmath('SCALE', pdir, B.math('MULTIPLY', plen, u)))
        ang = B.math('MULTIPLY_ADD', BR, angle_gain, angle_lo, name='TW_BranchAngle%d' % gen)
        ndir = B.vmath('NORMALIZE', B.vmath('ADD', pdir, B.vmath('SCALE', rvb, ang)))
        nbirth = B.math('ADD', B.attr('tw_birth'), B.math('MULTIPLY_ADD', B.rand('FLOAT', 0.0, 1.0, seed, 2), 0.22, birth_gap))
        nsz = B.math('MULTIPLY', B.attr('tw_sz'), B.rand('FLOAT', size_lo, size_hi, seed, 3))
        keep = B.math('LESS_THAN', B.rand('FLOAT', 0.0, 1.0, seed, 4), BR)
        sp = B.node('GeometryNodeSetPosition')
        B.put(sp.inputs['Geometry'], dup.outputs['Geometry']); B.put(sp.inputs['Position'], npos)
        g = sp.outputs[0]
        for nm, v, kind in (('tw_dir', ndir, 'FLOAT_VECTOR'), ('tw_birth', nbirth, 'FLOAT'), ('tw_sz', nsz, 'FLOAT'),
                            ('tw_lf', B.rand('FLOAT', 0.6, 1.3, seed, 5), 'FLOAT')):
            g = B.store(g, nm, v, kind)
        dl = B.node('GeometryNodeDeleteGeometry', 'TW_BranchKeep%d' % gen, domain='POINT')
        B.put(dl.inputs['Geometry'], g); B.put(dl.inputs['Selection'], B.math('LESS_THAN', keep, 0.5))
        return dl.outputs[0]

    gen2 = branch(gen1, 2, 3, 0.3, 0.6, 0.55, 1.1, 0.1)
    gen3 = branch(gen2, 3, 2, 0.35, 0.6, 0.7, 1.2, 0.08)
    join = B.node('GeometryNodeJoinGeometry', 'TW_AllGenerations')
    for x in (gen3, gen2, gen1):
        B.put(join.inputs[0], x)

    s, mat, melt = size_field('모든 세대')
    B.section('결정 기둥(육각 · 끝 뾰족)', B.col[B.frame.name][0] + 1500, 600)
    alive = B.node('GeometryNodeDeleteGeometry', 'TW_Unborn', label='아직 안 맺힌 결정 빼기', domain='POINT')
    B.put(alive.inputs['Geometry'], join.outputs[0]); B.put(alive.inputs['Selection'], B.math('LESS_THAN', s, 0.012))
    cyl = B.node('GeometryNodeMeshCylinder', 'TW_Prism', label='육각 기둥', fill_type='NGON')
    cyl.inputs['Vertices'].default_value = 6
    cyl.inputs['Side Segments'].default_value = 3
    cyl.inputs['Radius'].default_value = 1.0
    cyl.inputs['Depth'].default_value = 1.0
    notop = B.node('GeometryNodeDeleteGeometry', domain='FACE')
    B.put(notop.inputs['Geometry'], cyl.outputs['Mesh']); B.put(notop.inputs['Selection'], cyl.outputs['Top'])
    mv = B.node('GeometryNodeTransform')
    B.put(mv.inputs['Geometry'], notop.outputs[0]); mv.inputs['Translation'].default_value = (0, 0, 0.5)
    cone = B.node('GeometryNodeMeshCone', 'TW_Termination', label='끝면(피라미드)', fill_type='NONE')
    cone.inputs['Vertices'].default_value = 6
    cone.inputs['Radius Top'].default_value = 0.0
    cone.inputs['Radius Bottom'].default_value = 1.0
    cone.inputs['Depth'].default_value = 0.42
    mv2 = B.node('GeometryNodeTransform')
    B.put(mv2.inputs['Geometry'], cone.outputs['Mesh']); mv2.inputs['Translation'].default_value = (0, 0, 1.21)
    pj = B.node('GeometryNodeJoinGeometry')
    B.put(pj.inputs[0], mv2.outputs[0]); B.put(pj.inputs[0], mv.outputs[0])
    weld = B.node('GeometryNodeMergeByDistance')
    B.put(weld.inputs['Geometry'], pj.outputs[0]); weld.inputs['Distance'].default_value = 0.001

    L = B.math('MULTIPLY', B.math('MULTIPLY', s, B.attr('tw_lf')), 1.25)
    R = B.math('MULTIPLY', B.math('MULTIPLY', s, B.attr('tw_tf')), 0.11, name='TW_Thickness')
    al = B.node('FunctionNodeAlignRotationToVector', axis='Z')
    B.put(al.inputs['Vector'], B.attr('tw_dir', 'FLOAT_VECTOR'))
    tw = B.node('FunctionNodeEulerToRotation')
    B.put(tw.inputs[0], B.combine(0.0, 0.0, B.rand('FLOAT', 0.0, 6.2832, SEED, 9)))
    rot = B.node('FunctionNodeRotateRotation', rotation_space='LOCAL')
    B.put(rot.inputs['Rotation'], al.outputs[0]); B.put(rot.inputs['Rotate By'], tw.outputs[0])
    inst = B.node('GeometryNodeInstanceOnPoints', 'TW_Instance')
    B.put(inst.inputs['Points'], alive.outputs[0]); B.put(inst.inputs['Instance'], weld.outputs[0])
    B.put(inst.inputs['Rotation'], rot.outputs[0]); B.put(inst.inputs['Scale'], B.combine(R, R, L))
    g = B.store(inst.outputs[0], 'tw_R', R, 'FLOAT', 'INSTANCE')
    g = B.store(g, 'tw_age', mat, 'FLOAT', 'INSTANCE')
    g = B.store(g, 'tw_melt', melt, 'FLOAT', 'INSTANCE')
    real = B.node('GeometryNodeRealizeInstances', 'TW_Realize')
    B.put(real.inputs[0], g)

    # --- 침식(Dissolve): 둥글게 깎고(흐림) 구멍을 냄(노이즈) — 부피가 줄어듦
    B.section('침식(Brine Flood)', B.col[B.frame.name][0] + 1500, 600)
    sub = B.node('GeometryNodeSubdivideMesh', 'TW_ErodeDetail', label='침식 해상도')
    B.put(sub.inputs['Mesh'], real.outputs[0]); sub.inputs['Level'].default_value = 1
    pos = B.node('GeometryNodeInputPosition').outputs[0]
    blur = B.node('GeometryNodeBlurAttribute', 'TW_ErodeBlur', label='가장자리 녹음', data_type='FLOAT_VECTOR')
    B.put(B.sock(blur, 'Value'), pos); blur.inputs['Iterations'].default_value = 3
    rounded = B.mix_vec(B.math('MULTIPLY', D, 0.9, clamp=True), pos, B.sock(blur, 'Value', 'out'))
    nz = B.node('ShaderNodeTexNoise', 'TW_PitNoise', label='녹은 구멍')
    nz.inputs['Scale'].default_value = 11.0; nz.inputs['Detail'].default_value = 3.0
    pit = B.math('MULTIPLY', B.math('MULTIPLY', B.math('SUBTRACT', nz.outputs['Factor'], 0.35, clamp=True), D),
                 B.math('MULTIPLY', B.attr('tw_R'), -1.4))
    nrm = B.node('GeometryNodeInputNormal').outputs[0]
    sp = B.node('GeometryNodeSetPosition', 'TW_Erode')
    B.put(sp.inputs['Geometry'], sub.outputs[0]); B.put(sp.inputs['Position'], rounded)
    B.put(sp.inputs['Offset'], B.vmath('SCALE', nrm, pit))
    sm = B.node('GeometryNodeSetMaterial', 'TW_CrystalMaterial')
    B.put(sm.inputs['Geometry'], sp.outputs[0])
    t.links.new(sm.outputs[0], gout.inputs['Geometry'])
    return t, sm


# ---------------------------------------------------------------- 염수 TW_Brine
def build_brine_group():
    t = gn_group('TW_Brine')
    iface(t, 'Ripple', 'NodeSocketFloat', 0.5, 0.0, 1.0, '잔물결 세기')
    B = Builder(t)
    gin = t.nodes.new('NodeGroupInput'); gin.location = (-1200, 0)
    gout = t.nodes.new('NodeGroupOutput'); gout.location = (1400, 0)
    B.section('염수 수면', -900, 400)
    grid = B.node('GeometryNodeMeshGrid', 'TW_BrineGrid')
    grid.inputs['Size X'].default_value = 15.0; grid.inputs['Size Y'].default_value = 13.0
    grid.inputs['Vertices X'].default_value = 190; grid.inputs['Vertices Y'].default_value = 165
    pos = B.node('GeometryNodeInputPosition').outputs[0]
    tm = B.node('GeometryNodeInputSceneTime').outputs['Seconds']
    xyz = B.sep(pos)
    dist = B.vmath('LENGTH', B.combine(xyz[0], xyz[1], 0.0), out=1)
    phase = B.math('SUBTRACT', B.math('MULTIPLY', dist, 15.0), B.math('MULTIPLY', tm, 2.4))
    ring = B.math('MULTIPLY', B.math('SINE', phase), B.math('EXPONENT', B.math('MULTIPLY', dist, -0.55)))
    ring = B.math('MULTIPLY', ring, B.math('MULTIPLY', gin.outputs['Ripple'], 0.022), name='TW_RingAmp')
    nz = B.node('ShaderNodeTexNoise', 'TW_BrineSwell', noise_dimensions='4D')
    nz.inputs['Scale'].default_value = 0.9; nz.inputs['Detail'].default_value = 5.0
    B.put(nz.inputs['Vector'], pos); B.put(nz.inputs['W'], B.math('MULTIPLY', tm, 0.07))
    swell = B.math('MULTIPLY', B.math('SUBTRACT', nz.outputs['Factor'], 0.5), B.math('MULTIPLY_ADD', gin.outputs['Ripple'], 0.05, 0.015))
    sp = B.node('GeometryNodeSetPosition', 'TW_Ripple')
    B.put(sp.inputs['Geometry'], grid.outputs['Mesh']); B.put(sp.inputs['Offset'], B.combine(0.0, 0.0, B.math('ADD', ring, swell)))
    sm = B.node('GeometryNodeSetMaterial', 'TW_BrineMaterial')
    B.put(sm.inputs['Geometry'], sp.outputs[0])
    ss = B.node('GeometryNodeSetShadeSmooth')
    B.put(ss.inputs['Geometry'], sm.outputs[0])
    t.links.new(ss.outputs[0], gout.inputs['Geometry'])
    return t, sm


# ---------------------------------------------------------------- 동굴 TW_Cavern
def build_cavern_group():
    t = gn_group('TW_Cavern')
    iface(t, 'Roughness', 'NodeSocketFloat', 1.0, 0.0, 2.0, '벽 변위 크기')
    iface(t, 'Seed', 'NodeSocketFloat', 3.0, 0.0, 1000.0, '벽 모양 씨앗')
    B = Builder(t)
    gin = t.nodes.new('NodeGroupInput'); gin.location = (-1400, 0)
    gout = t.nodes.new('NodeGroupOutput'); gout.location = (2600, 0)
    RO, SD = gin.outputs['Roughness'], gin.outputs['Seed']

    def displaced(name, subdiv, scale, offset, amp, strata):
        B.section(name, B.col[B.frame.name][0] + 1500 if B.frame else -1100, 400)
        ico = B.node('GeometryNodeMeshIcoSphere', 'TW_%sShell' % name.split()[0])
        ico.inputs['Radius'].default_value = 1.0; ico.inputs['Subdivisions'].default_value = subdiv
        tr = B.node('GeometryNodeTransform')
        B.put(tr.inputs['Geometry'], ico.outputs['Mesh']); tr.inputs['Scale'].default_value = scale
        tr.inputs['Translation'].default_value = offset
        pos = B.node('GeometryNodeInputPosition').outputs[0]
        p4 = B.vmath('ADD', pos, B.combine(SD, B.math('MULTIPLY', SD, 0.37), 0.0))
        fbm = B.node('ShaderNodeTexNoise', label='큰 굴곡')
        fbm.inputs['Scale'].default_value = 0.45; fbm.inputs['Detail'].default_value = 6.0; fbm.inputs['Roughness'].default_value = 0.6
        B.put(fbm.inputs['Vector'], p4)
        vor = B.node('ShaderNodeTexVoronoi', label='결정면(깎인 면)')
        vor.inputs['Scale'].default_value = 2.2
        B.put(vor.inputs['Vector'], p4)
        z = B.sep(pos)[2]
        wave = B.node('ShaderNodeTexWave', label='퇴적 줄무늬', bands_direction='Z')
        wave.inputs['Scale'].default_value = 0.35; wave.inputs['Distortion'].default_value = 14.0; wave.inputs['Detail'].default_value = 4.0
        B.put(wave.inputs['Vector'], p4)
        h = B.math('MULTIPLY_ADD', B.math('SUBTRACT', fbm.outputs['Factor'], 0.5), 1.8, 0.0)
        h = B.math('ADD', h, B.math('MULTIPLY', B.sock(vor, 'Distance', 'out'), 0.55))
        h = B.math('ADD', h, B.math('MULTIPLY', B.sock(wave, 'Color', 'out'), strata))
        h = B.math('MULTIPLY', B.math('MULTIPLY', h, RO), amp)
        nrm = B.node('GeometryNodeInputNormal').outputs[0]
        sp = B.node('GeometryNodeSetPosition')
        B.put(sp.inputs['Geometry'], tr.outputs[0]); B.put(sp.inputs['Offset'], B.vmath('SCALE', nrm, h))
        _ = z
        return sp.outputs[0]

    wall = displaced('Wall 동굴 벽(암염)', 7, (7.6, 6.6, 3.9), (0.0, 0.0, 0.75), 0.75, 0.35)
    flip = B.node('GeometryNodeFlipFaces', label='안쪽을 보게')
    B.put(flip.inputs['Mesh'], wall)
    mound = displaced('Mound 소금 둔덕', 6, (1.3, 1.05, 1.7), (0.0, 0.0, -1.55), 0.32, 0.25)
    msm = B.node('GeometryNodeSetMaterial', 'TW_MoundMaterial', label='소금 껍질 재질')
    B.put(msm.inputs['Geometry'], mound)
    sm = B.node('GeometryNodeSetMaterial', 'TW_CavernMaterial', label='암염 벽 재질')
    B.put(sm.inputs['Geometry'], flip.outputs[0])  # 벽에만 — 합친 뒤에 걸면 둔덕 재질을 덮음(처음 판의 실수, 렌더에서 발견)
    j = B.node('GeometryNodeJoinGeometry', 'TW_CavernJoin')
    B.put(j.inputs[0], msm.outputs[0]); B.put(j.inputs[0], sm.outputs[0])
    t.links.new(j.outputs[0], gout.inputs['Geometry'])
    return t, sm, msm


# ---------------------------------------------------------------- 재질
def shader(name):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:  # noqa: BLE001 - Blender 6: 늘 노드
        pass
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (900, 0)
    return m, nt, out


def P(nt, n, **vals):
    for k, v in vals.items():
        key = k.replace('_', ' ')
        s = Builder.sock(n, key)
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, s)
        else:
            s.default_value = v


def crystal_material():
    m, nt, out = shader('TW_CrystalMat')
    n = nt.nodes
    bs = n.new('ShaderNodeBsdfPrincipled'); bs.name = 'Crystal BSDF'; bs.location = (300, 200)
    age = n.new('ShaderNodeAttribute'); age.attribute_name = 'tw_age'; age.attribute_type = 'GEOMETRY'; age.location = (-700, 300)
    melt = n.new('ShaderNodeAttribute'); melt.attribute_name = 'tw_melt'; melt.attribute_type = 'GEOMETRY'; melt.location = (-700, 0)
    frost = n.new('ShaderNodeTexNoise'); frost.location = (-700, -300); frost.inputs['Scale'].default_value = 38.0; frost.inputs['Detail'].default_value = 4.0
    rough = n.new('ShaderNodeMapRange'); rough.name = 'Frost Roughness'; rough.location = (-400, -200)
    nt.links.new(frost.outputs['Factor'], rough.inputs['Value'])
    rough.inputs['To Min'].default_value = 0.01; rough.inputs['To Max'].default_value = 0.09
    rmix = n.new('ShaderNodeMath'); rmix.operation = 'MULTIPLY_ADD'; rmix.location = (-150, -100); rmix.name = 'Melt Frost'
    nt.links.new(melt.outputs['Fac'], rmix.inputs[0]); rmix.inputs[1].default_value = 0.32; nt.links.new(rough.outputs[0], rmix.inputs[2])
    # 새로 맺힌 결정은 차갑게 빛남(약한 방출): 어린 결정(age 낮음) → 청록, 다 자란 결정 → 꺼짐
    ramp = n.new('ShaderNodeValToRGB'); ramp.name = 'Age Glow'; ramp.location = (-400, 300)
    ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (0.35, 0.85, 1.0, 1.0)
    ramp.color_ramp.elements[1].position = 0.85; ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(age.outputs['Fac'], ramp.inputs['Fac'])
    lw = n.new('ShaderNodeLayerWeight'); lw.location = (-400, 550); lw.inputs['Blend'].default_value = 0.35
    tint = n.new('ShaderNodeMix'); tint.data_type = 'RGBA'; tint.location = (-100, 500); tint.name = 'Facet Tint'
    nt.links.new(lw.outputs['Facing'], Builder.sock(tint, 'Factor'))
    Builder.sock(tint, 'A').default_value = (0.93, 0.97, 1.0, 1.0)
    Builder.sock(tint, 'B').default_value = (0.72, 0.86, 0.95, 1.0)
    P(nt, bs, Base_Color=Builder.sock(tint, 'Result', 'out'), Roughness=rmix.outputs[0], IOR=1.544, Transmission_Weight=1.0,
      Transmission_Dispersion_Scale=1.0, Transmission_Dispersion_Abbe_Number=18.0,  # 암염 Abbe ≈ 42 — 눈에 보이게 과장(ASSUMPTION 미학)
      Specular_IOR_Level=0.6, Emission_Color=ramp.outputs['Color'], Emission_Strength=0.35, Coat_Weight=0.0)
    nt.links.new(bs.outputs[0], out.inputs['Surface'])
    va = n.new('ShaderNodeVolumeAbsorption'); va.location = (300, -250); va.name = 'Inner Absorption'
    va.inputs['Color'].default_value = (0.78, 0.9, 0.97, 1.0); va.inputs['Density'].default_value = 1.6
    vs = n.new('ShaderNodeVolumeScatter'); vs.location = (300, -450); vs.name = 'Inner Scatter'
    vs.inputs['Color'].default_value = (0.85, 0.95, 1.0, 1.0); vs.inputs['Density'].default_value = 0.35
    Builder.sock(vs, 'Anisotropy').default_value = 0.4
    add = n.new('ShaderNodeAddShader'); add.location = (600, -300)
    nt.links.new(va.outputs[0], add.inputs[0]); nt.links.new(vs.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Volume'])
    return m


def brine_material():
    m, nt, out = shader('TW_BrineMat')
    n = nt.nodes
    bs = n.new('ShaderNodeBsdfPrincipled'); bs.name = 'Brine BSDF'; bs.location = (300, 200)
    tc = n.new('ShaderNodeTexCoord'); tc.location = (-900, 0)
    nz = n.new('ShaderNodeTexNoise'); nz.location = (-650, 0); nz.inputs['Scale'].default_value = 26.0; nz.inputs['Detail'].default_value = 6.0
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    bump = n.new('ShaderNodeBump'); bump.location = (-350, 0); bump.inputs['Strength'].default_value = 0.12; bump.inputs['Distance'].default_value = 0.01
    nt.links.new(nz.outputs['Factor'], bump.inputs['Height'])
    P(nt, bs, Base_Color=(0.86, 0.97, 0.95, 1.0), Roughness=0.012, IOR=1.38, Transmission_Weight=1.0, Normal=bump.outputs['Normal'])
    nt.links.new(bs.outputs[0], out.inputs['Surface'])
    va = n.new('ShaderNodeVolumeAbsorption'); va.location = (300, -250); va.name = 'Brine Absorption'
    va.inputs['Color'].default_value = (0.32, 0.62, 0.6, 1.0); va.inputs['Density'].default_value = 0.28
    vs = n.new('ShaderNodeVolumeScatter'); vs.location = (300, -450); vs.name = 'Brine Silt'
    vs.inputs['Color'].default_value = (0.55, 0.85, 0.82, 1.0); vs.inputs['Density'].default_value = 0.035
    Builder.sock(vs, 'Anisotropy').default_value = 0.6
    add = n.new('ShaderNodeAddShader'); add.location = (600, -300)
    nt.links.new(va.outputs[0], add.inputs[0]); nt.links.new(vs.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Volume'])
    return m


WALL_PALETTE = ((0.0, (0.06, 0.065, 0.075)), (0.42, (0.32, 0.22, 0.2)), (0.66, (0.3, 0.33, 0.37)), (1.0, (0.62, 0.63, 0.66)))
CRUST_PALETTE = ((0.0, (0.3, 0.31, 0.33)), (0.4, (0.66, 0.64, 0.62)), (0.7, (0.82, 0.83, 0.85)), (1.0, (0.92, 0.93, 0.95)))


def cavern_material(name='TW_CavernMat', palette=WALL_PALETTE, sparkle=0.955, sss=0.12, sss_radius=(0.06, 0.05, 0.05)):
    '''암염 벽(퇴적 줄무늬·철분 띠·결정 반짝임) — 둔덕은 같은 짜임에 하얀 소금 껍질 색·더 많은 반짝임.'''
    m, nt, out = shader(name)
    n = nt.nodes
    L = nt.links
    bs = n.new('ShaderNodeBsdfPrincipled'); bs.name = 'Rock Salt BSDF'; bs.location = (500, 200)
    tc = n.new('ShaderNodeTexCoord'); tc.location = (-1400, 0)
    wave = n.new('ShaderNodeTexWave'); wave.name = 'Strata'; wave.location = (-1100, 400); wave.bands_direction = 'Z'
    wave.inputs['Scale'].default_value = 0.42; wave.inputs['Distortion'].default_value = 16.0; wave.inputs['Detail'].default_value = 6.0; wave.inputs['Detail Scale'].default_value = 2.5
    L.new(tc.outputs['Object'], wave.inputs['Vector'])
    nz = n.new('ShaderNodeTexNoise'); nz.name = 'Grime'; nz.location = (-1100, 100); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 8.0
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = n.new('ShaderNodeValToRGB'); ramp.name = 'Salt Colours'; ramp.location = (-800, 400)
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = palette[0][0], (*palette[0][1], 1.0)      # 젖은 어두운 띠
    els[1].position, els[1].color = palette[-1][0], (*palette[-1][1], 1.0)    # 흰 암염
    for pos_, col in palette[1:-1]:                                            # 철분 띠 · 회청 소금
        els.new(pos_).color = (*col, 1.0)
    mixf = n.new('ShaderNodeMath'); mixf.operation = 'MULTIPLY_ADD'; mixf.location = (-1000, 250)
    L.new(wave.outputs['Factor'], mixf.inputs[0]); mixf.inputs[1].default_value = 0.65; L.new(nz.outputs['Factor'], mixf.inputs[2])
    mixf2 = n.new('ShaderNodeMath'); mixf2.operation = 'MULTIPLY'; mixf2.location = (-950, 300); mixf2.inputs[1].default_value = 0.62
    L.new(mixf.outputs[0], mixf2.inputs[0]); L.new(mixf2.outputs[0], ramp.inputs['Fac'])
    # 결정 반짝임: 아주 작은 Voronoi 칸 중 일부만 거울처럼(면이 빛을 받으면 반짝)
    vor = n.new('ShaderNodeTexVoronoi'); vor.name = 'Sparkle Cells'; vor.location = (-1100, -300); vor.inputs['Scale'].default_value = 140.0
    L.new(tc.outputs['Object'], vor.inputs['Vector'])
    sepc = n.new('ShaderNodeSeparateColor'); sepc.location = (-850, -300)
    L.new(Builder.sock(vor, 'Color', 'out'), sepc.inputs[0])
    spark = n.new('ShaderNodeMath'); spark.name = 'Sparkle Mask'; spark.operation = 'GREATER_THAN'; spark.location = (-650, -300)
    L.new(sepc.outputs[0], spark.inputs[0]); spark.inputs[1].default_value = sparkle
    rr = n.new('ShaderNodeMapRange'); rr.location = (-650, -50); rr.inputs['To Min'].default_value = 0.38; rr.inputs['To Max'].default_value = 0.8
    L.new(nz.outputs['Factor'], rr.inputs['Value'])
    rmix = n.new('ShaderNodeMix'); rmix.name = 'Sparkle Roughness'; rmix.location = (-350, -150)
    L.new(spark.outputs[0], Builder.sock(rmix, 'Factor')); L.new(rr.outputs[0], Builder.sock(rmix, 'A')); Builder.sock(rmix, 'B').default_value = 0.03
    # 결정면 요철(범프): 큰 Voronoi 면 + 잔 노이즈
    fac = n.new('ShaderNodeTexVoronoi'); fac.location = (-1100, -650); fac.inputs['Scale'].default_value = 9.0
    L.new(tc.outputs['Object'], fac.inputs['Vector'])
    hb = n.new('ShaderNodeMath'); hb.operation = 'MULTIPLY_ADD'; hb.location = (-800, -650)
    L.new(Builder.sock(fac, 'Distance', 'out'), hb.inputs[0]); hb.inputs[1].default_value = 0.6; L.new(nz.outputs['Factor'], hb.inputs[2])
    bump = n.new('ShaderNodeBump'); bump.location = (-400, -600); bump.inputs['Strength'].default_value = 0.45; bump.inputs['Distance'].default_value = 0.05
    L.new(hb.outputs[0], bump.inputs['Height'])
    P(nt, bs, Base_Color=ramp.outputs['Color'], Roughness=Builder.sock(rmix, 'Result', 'out'), Subsurface_Weight=sss,
      Subsurface_Radius=sss_radius, Subsurface_Scale=0.08, Specular_IOR_Level=0.55, Coat_Weight=spark.outputs[0], Coat_Roughness=0.02,
      Normal=bump.outputs['Normal'])
    L.new(bs.outputs[0], out.inputs['Surface'])
    return m


def mist_material():
    m, nt, out = shader('TW_MistMat')
    pv = nt.nodes.new('ShaderNodeVolumePrincipled'); pv.name = 'Cave Mist'; pv.location = (500, 0)
    P(nt, pv, Color=(0.7, 0.82, 0.9, 1.0), Density=0.011, Anisotropy=0.6)
    nt.links.new(pv.outputs[0], out.inputs['Volume'])
    return m


# ---------------------------------------------------------------- 물체
def gn_object(name, group, mat, setmat_node):
    me = bpy.data.meshes.new(name)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(mat)
    mod = ob.modifiers.new('GeometryNodes', 'NODES')
    mod.node_group = group
    setmat_node.inputs['Material'].default_value = mat
    return ob, mod


cg, c_sm = build_crystal_group()
bg, b_sm = build_brine_group()
vg, v_sm, v_msm = build_cavern_group()
crystal, cmod = gn_object('Crystal', cg, crystal_material(), c_sm)
brine, bmod = gn_object('Brine', bg, brine_material(), b_sm)
sol = brine.modifiers.new('Solidify', 'SOLIDIFY'); sol.thickness = 2.6; sol.offset = -1.0; sol.use_even_offset = True
brine.visible_shadow = False  # 수면 아래 커스틱 빛이 수면을 지나 벽·결정에 닿게(굴절 커스틱을 빛 노드 무늬로 대신 — ASSUMPTION)
cavern, vmod = gn_object('Cavern', vg, cavern_material(), v_sm)
crust = cavern_material('TW_SaltCrustMat', CRUST_PALETTE, 0.9, 0.3, (0.04, 0.055, 0.07))
cavern.data.materials.append(crust)
v_msm.inputs['Material'].default_value = crust
mist_me = bpy.data.meshes.new('Mist')
import bmesh  # noqa: E402
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(mist_me); bm.free()
mist = bpy.data.objects.new('Mist', mist_me); scene.collection.objects.link(mist)
mist.scale = (14.0, 12.0, 6.6); mist.location = (0.0, 0.0, 0.85)
mist_me.materials.append(mist_material())
mist.visible_shadow = False


def mod_path(mod, name):
    it = next(i for i in mod.node_group.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.in_out == 'INPUT' and i.name == name)
    return getattr(mod.properties.inputs, it.identifier), 'modifiers["%s"].properties.inputs.%s.value' % (mod.name, it.identifier)


def key(owner, path, frame, value, index=-1):
    # owner: an ID (object/light) — set then keyframe
    obj, attr = owner
    if isinstance(attr, str) and attr.startswith('modifiers['):
        it, p = attr, attr
        item = eval_path(obj, p)
        item.value = value
        obj.keyframe_insert(data_path=p, frame=frame)
        return
    setattr(obj, attr, value)
    obj.keyframe_insert(data_path=attr, frame=frame, index=index)


def eval_path(obj, p):
    head = p.rsplit('.', 1)[0]
    return obj.path_resolve(head)


# 결정 입력 기본값(Growth는 앱이 박으로 몬다 — 키프레임 없음)
for nm, v in (('Growth', 0.6), ('Branching', 0.55), ('Dissolve', 0.0), ('Seed', 7)):
    item, _ = mod_path(cmod, nm)
    item.value = v
# Dissolve: 장 I·II 0 → 장 III 녹고(0.7) 다시 맺힘(0.3) → 장 IV 남은 모양으로 굳음(0.22)
_, dpath = mod_path(cmod, 'Dissolve')
DISSOLVE_KEYS = ((CHAPTER_FRAMES[0], 0.0), (CHAPTER_FRAMES[1], 0.0), (CHAPTER_FRAMES[2], 0.04), (3040, 0.72), (3480, 0.3),
                 (CHAPTER_FRAMES[3], 0.42), (4400, 0.22), (END_FRAME, 0.22))
for f, v in DISSOLVE_KEYS:
    key((crystal, dpath), None, f, v)
_, rpath = mod_path(bmod, 'Ripple')
for f, v in ((CHAPTER_FRAMES[0], 0.15), (CHAPTER_FRAMES[1], 0.4), (CHAPTER_FRAMES[2], 0.95), (CHAPTER_FRAMES[3], 0.5), (END_FRAME, 0.08)):
    key((brine, rpath), None, f, v)

# ---------------------------------------------------------------- 빛
def light(name, kind, loc, rot, color, energy, **props):
    ld = bpy.data.lights.new(name, kind)
    ld.color = color
    ld.energy = energy
    for k, v in props.items():
        setattr(ld, k, v)
    ob = bpy.data.objects.new(name, ld)
    ob.location, ob.rotation_euler = loc, rot
    ob.visible_camera = False  # 빛 판 자체가 화면에 비치지 않게
    if loc[2] < 0.0:  # 물속 빛: 수면을 굴절해 지나는 눈길에 빛 원판이 비침(장 IV 렌더에서 발견) — 투과 눈길에는 안 보이게(물속 표면 조명은 그대로)
        ob.visible_transmission = False
    scene.collection.objects.link(ob)
    return ob, ld


def caustic_light(name, loc, rot, energy, size_deg):
    """스폿 빛 + 빛 노드: 방향 벡터(Normal) → 4D Voronoi 가장자리(= 커스틱 실선) 두 겹 → 세기. W를 시간에 선형 키프레임해 무늬가 흐름."""
    ob, ld = light(name, 'SPOT', loc, rot, (0.62, 0.95, 0.9), energy, spot_size=math.radians(size_deg), spot_blend=0.6, shadow_soft_size=0.05)
    try:
        ld.use_nodes = True
    except Exception:  # noqa: BLE001 - Blender 6: 늘 노드
        pass
    lt = ld.node_tree
    emi = next(n for n in lt.nodes if n.bl_idname == 'ShaderNodeEmission')
    tcl = lt.nodes.new('ShaderNodeTexCoord'); tcl.location = (-1000, 0)
    acc = None
    for i, (sc, wgt, speed) in enumerate(((7.0, 1.0, 1.0), (15.0, 0.55, 1.6))):
        v = lt.nodes.new('ShaderNodeTexVoronoi'); v.name = 'Caustic %d' % (i + 1); v.location = (-700, 200 - 300 * i)
        v.voronoi_dimensions = '4D'; v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = sc
        lt.links.new(tcl.outputs['Normal'], v.inputs['Vector'])
        mr = lt.nodes.new('ShaderNodeMapRange'); mr.location = (-450, 200 - 300 * i)
        mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 0.07
        mr.inputs['To Min'].default_value = wgt; mr.inputs['To Max'].default_value = 0.04
        lt.links.new(Builder.sock(v, 'Distance', 'out'), mr.inputs['Value'])
        if acc is None:
            acc = mr.outputs[0]
        else:
            ad = lt.nodes.new('ShaderNodeMath'); ad.operation = 'ADD'; ad.location = (-200, 0)
            lt.links.new(acc, ad.inputs[0]); lt.links.new(mr.outputs[0], ad.inputs[1])
            acc = ad.outputs[0]
        w = v.inputs['W']
        w.default_value = 0.0
        w.keyframe_insert('default_value', frame=1)
        w.default_value = 0.004 * END_FRAME * speed
        w.keyframe_insert('default_value', frame=END_FRAME)
        for fc in (ld.node_tree.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if ld.node_tree.animation_data else []):
            for kp in fc.keyframe_points:
                kp.interpolation = 'LINEAR'
    lt.links.new(acc, emi.inputs['Strength'])
    return ob, ld


caus, caus_d = caustic_light('CausticSpot', (0.0, 0.0, -1.1), (0.0, math.pi, 0.0), 2600.0, 115)   # 수면 아래 → 위(천장·결정)
causd, causd_d = caustic_light('CausticDown', (-2.3, -1.7, -0.15), (math.radians(-35), 0.0, math.radians(127)), 900.0, 140)  # 수면 바로 아래, 둔덕 기둥을 비스듬히 → 기둥 옆면·바닥(물속 장면)


pool, pool_d = light('PoolGlow', 'AREA', (2.6, 1.7, -1.5), (math.radians(-60), math.radians(40), 0.0), (0.3, 0.78, 0.72), 300.0, shape='DISK', size=2.5)  # 물속 옆에서 둔덕 기둥·결정 뿌리를
rim, rim_d = light('RimLight', 'AREA', (-2.2, 3.4, 3.1), (math.radians(-58), 0.0, math.radians(-148)), (0.55, 0.72, 1.0), 260.0, size=1.2)
core, core_d = light('CoreGlow', 'POINT', (0.0, 0.0, 0.5), (0, 0, 0), (1.0, 0.82, 0.62), 12.0, shadow_soft_size=0.7)
LIGHT_KEYS = {
    'CausticDown': ((CHAPTER_FRAMES[0], 0.0), (CHAPTER_FRAMES[1] - 80, 0.0), (CHAPTER_FRAMES[1], 300.0), (CHAPTER_FRAMES[2], 900.0), (3300, 1600.0), (CHAPTER_FRAMES[3], 700.0), (END_FRAME, 0.0)),
    'CausticSpot': ((CHAPTER_FRAMES[0], 110.0), (CHAPTER_FRAMES[1] - 80, 140.0), (CHAPTER_FRAMES[1], 2000.0), (CHAPTER_FRAMES[2], 3200.0), (3300, 4200.0), (CHAPTER_FRAMES[3], 2200.0), (END_FRAME, 0.0)),
    'PoolGlow': ((CHAPTER_FRAMES[0], 8.0), (CHAPTER_FRAMES[1] - 80, 10.0), (CHAPTER_FRAMES[1], 220.0), (CHAPTER_FRAMES[2], 420.0), (CHAPTER_FRAMES[3], 200.0), (END_FRAME, 0.0)),
    'RimLight': ((CHAPTER_FRAMES[0], 12.0), (CHAPTER_FRAMES[1] - 80, 16.0), (CHAPTER_FRAMES[1], 220.0), (CHAPTER_FRAMES[2], 380.0), (CHAPTER_FRAMES[3], 160.0), (END_FRAME, 4.0)),
    'CoreGlow': ((CHAPTER_FRAMES[0], 1.5), (CHAPTER_FRAMES[1] - 80, 3.0), (CHAPTER_FRAMES[1], 12.0), (CHAPTER_FRAMES[2], 22.0), (3040, 8.0), (CHAPTER_FRAMES[3], 14.0), (END_FRAME, 0.0)),
}
for nm, keys in LIGHT_KEYS.items():
    ld = bpy.data.lights[nm]
    for f, v in keys:
        ld.energy = v
        ld.keyframe_insert('energy', frame=f)

# ---------------------------------------------------------------- 월드(거의 검정 — 빛은 수면 아래와 결정 안에서만)
world = bpy.data.worlds.new('TW_World')
scene.world = world
try:
    world.use_nodes = True
except Exception:  # noqa: BLE001
    pass
bgn = next((n for n in world.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground'), None)
if bgn is None:
    bgn = world.node_tree.nodes.new('ShaderNodeBackground')
    wo = next(n for n in world.node_tree.nodes if n.bl_idname == 'ShaderNodeOutputWorld')
    world.node_tree.links.new(bgn.outputs[0], wo.inputs['Surface'])
bgn.inputs['Color'].default_value = (0.004, 0.006, 0.01, 1.0)
bgn.inputs['Strength'].default_value = 1.0

# ---------------------------------------------------------------- 카메라: 4장 이동
aim = bpy.data.objects.new('CamAim', None); scene.collection.objects.link(aim)
cam_d = bpy.data.cameras.new('Cam'); cam = bpy.data.objects.new('Cam', cam_d); scene.collection.objects.link(cam)
scene.camera = cam
cam_d.lens = 35.0
cam_d.dof.use_dof = True
cam_d.dof.focus_object = aim
cam_d.dof.aperture_fstop = 2.8
tt = cam.constraints.new('TRACK_TO'); tt.target = aim; tt.track_axis = 'TRACK_NEGATIVE_Z'; tt.up_axis = 'UP_Y'
# (프레임, 카메라 위치, 겨눔 위치, 렌즈) — 장 경계 프레임에 반드시 키
CAM_KEYS = (
    (CHAPTER_FRAMES[0], (1.5, -1.8, 0.3), (0.0, 0.0, 0.3), 55.0),    # I 핵: 씨앗 가까이 낮게
    (760, (1.3, -2.0, 0.45), (0.0, 0.0, 0.35), 55.0),
    (CHAPTER_FRAMES[1], (2.4, -3.0, 0.9), (0.0, 0.0, 0.5), 40.0),        # II 부착: 물러나며 가지 전체
    (2100, (3.6, -1.2, 1.6), (0.0, 0.0, 0.7), 35.0),
    (CHAPTER_FRAMES[2], (-2.0, -2.3, 0.95), (0.0, 0.0, 0.55), 35.0),     # III 범람: 반대편으로 돌아 수면으로 내려감
    (3200, (-4.1, -3.1, -0.32), (0.0, 0.0, 0.5), 22.0),                 #   수면 아래에서 위를 올려다봄
    (CHAPTER_FRAMES[3], (-1.6, -3.4, -0.2), (0.0, 0.0, 0.45), 24.0),     # IV 침전: 물 밖으로 천천히 떠오름
    (END_FRAME, (0.4, -5.6, 2.6), (0.0, 0.0, 0.4), 32.0),
)
for f, cl, al_, lens in CAM_KEYS:
    cam.location = cl; cam.keyframe_insert('location', frame=f)
    aim.location = al_; aim.keyframe_insert('location', frame=f)
    cam_d.lens = lens; cam_d.keyframe_insert('lens', frame=f)

# ---------------------------------------------------------------- 렌더·시간
scene.render.fps = FPS
scene.render.fps_base = 1.0
scene.frame_start, scene.frame_end = 1, END_FRAME
scene.frame_current = 1
scene.render.engine = 'CYCLES'
cy = scene.cycles
cy.device = 'CPU'
cy.samples = 96
cy.use_denoising = True
cy.max_bounces = 12
cy.transmission_bounces = 12
cy.transparent_max_bounces = 16
cy.glossy_bounces = 6
cy.volume_bounces = 1
cy.caustics_refractive = True
cy.caustics_reflective = True
cy.blur_glossy = 0.6
cy.volume_step_rate = 2.0
cy.volume_max_steps = 256
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.resolution_percentage = 50
try:
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception:  # noqa: BLE001
    pass
scene.view_settings.exposure = 0.2
scene['tw_chapter_frames'] = list(CHAPTER_FRAMES)
scene['tw_bpm'] = BPM
scene['tw_bars'] = BARS

bpy.context.preferences.filepaths.save_version = 0
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
print('TW wrote', OUT, 'chapters', CHAPTER_FRAMES, 'end', END_FRAME)
