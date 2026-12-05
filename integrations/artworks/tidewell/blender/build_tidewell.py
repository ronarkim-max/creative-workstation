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
# TIDE-PHOTO-01(RT-VIEW-01 RT4): --textures <폴더> = 사진 스캔 텍스처 판(선택 · fetch_textures.py가 받은 폴더). 없으면 절차 판 그대로(같은 바이트).
TEXTURES = os.path.abspath(argv[argv.index('--textures') + 1]) if '--textures' in argv else None
_pos = [a for i, a in enumerate(argv) if not a.startswith('--') and (i == 0 or argv[i - 1] != '--textures')]
OUT = os.path.abspath(_pos[0]) if _pos else os.path.join(HERE, 'tidewell.blend')

FPS, BPM, BARS = 24, 72, 64
FRAMES_PER_BAR = int(round(FPS * 60 / BPM * 4))  # 80
CHAPTER_BARS = (1, 13, 33, 49)
CHAPTER_FRAMES = tuple(1 + (b - 1) * FRAMES_PER_BAR for b in CHAPTER_BARS)  # 1 961 2561 3841
END_FRAME = BARS * FRAMES_PER_BAR  # 5120

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Tidewell'


# ---------------------------------------------------------------- TIDE-SKILLS-01 부가기능 확인(renat-tools 스킬의 '먼저 확인' 코드)
# 확장(cell_fracture 등)이 깔려 있으면 이 세션에서만 켜서 쓰고(환경설정 저장 안 함), 없으면 같은 결과를 기본 연산(bmesh·GN)으로 짓는다.
# 어느 길을 썼는지는 TOOL_LOG에 적고 장면 사용자 속성 tw_tools에 남김(PC 판과 VM 판의 sha가 다른 이유를 확인할 수 있게).
TOOL_LOG = []


def addon_tools():
    import addon_utils
    have = {}
    for m in addon_utils.modules():
        short = m.__name__.split('.')[-1]
        if short in ('cell_fracture', 'object_fracture_cell', 'extra_mesh_objects', 'add_mesh_extra_objects', 'looptools', 'mesh_looptools',
                     'bool_tool', 'node_arrange', 'mio3_uv'):
            if not addon_utils.check(m.__name__)[1]:
                try:  # factory 설정으로 시작해 꺼져 있음 → 이 세션에서만 켬(default_set=False: 사용자 환경설정에 안 남김)
                    addon_utils.enable(m.__name__, default_set=False, persistent=False)
                except Exception as e:  # noqa: BLE001
                    TOOL_LOG.append('%s 켜기 실패(%s)' % (m.__name__, e))
                    continue
            have[short] = m.__name__
    # hasattr(bpy.ops.x, 이름)은 없는 연산자에도 참이라 dir()로 봄(renat-tools 확인 코드와 같음)
    ops = {'fracture': 'add_fracture_cell_objects' in dir(bpy.ops.object), 'na_arrange': 'na_batch_arrange' in dir(bpy.ops.node),
           'round_cube': 'primitive_round_cube_add' in dir(bpy.ops.mesh)}
    print('TW tools: Blender', bpy.app.version_string, '· 확장', sorted(have.values()) or '없음', '· 연산자', ops)
    return have, ops


ADDONS, ADDON_OPS = addon_tools()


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
    root = B.vmath('ADD', root, B.combine(0.0, 0.0, B.math('MULTIPLY_ADD', r6, -0.1, 0.02)))  # 뿌리를 둔덕 속에 묻음(뜬 결정 없게)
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
    # TIDE-REAL-01: 12각 기둥을 '모서리가 깎인 육각'으로 옮김(TW_Chamfer 각도 δ) — 실제 수정·암염 결정의 갈린 모서리가 빛을 받는 띠가 됨
    cyl = B.node('GeometryNodeMeshCylinder', 'TW_Prism', label='육각 기둥(모서리 깎임)', fill_type='NGON')
    cyl.inputs['Vertices'].default_value = 12
    cyl.inputs['Side Segments'].default_value = 2  # TIDE-SKILLS-01: 3 → 2(끝면 모서리 띠 고리만큼 삼각형을 아낌 — 사이드카 답 삼각형 상한 MAX_TRIS 40만 안 · 이웃 면 휨은 가운데 고리로)
    cyl.inputs['Radius'].default_value = 1.0
    cyl.inputs['Depth'].default_value = 1.0
    notop = B.node('GeometryNodeDeleteGeometry', domain='FACE')
    B.put(notop.inputs['Geometry'], cyl.outputs['Mesh']); B.put(notop.inputs['Selection'], cyl.outputs['Top'])
    mv = B.node('GeometryNodeTransform')
    B.put(mv.inputs['Geometry'], notop.outputs[0]); mv.inputs['Translation'].default_value = (0, 0, 0.5)
    cone = B.node('GeometryNodeMeshCone', 'TW_Termination', label='끝면(피라미드)', fill_type='NONE')
    cone.inputs['Vertices'].default_value = 12
    cone.inputs['Side Segments'].default_value = 2
    cone.inputs['Radius Top'].default_value = 0.0
    cone.inputs['Radius Bottom'].default_value = 1.0
    cone.inputs['Depth'].default_value = 0.42
    # TIDE-SKILLS-01 끝면 모서리 띠(blender-geometry-nodes · lookdev '반사를 빚는다'): 기둥 면 ↔ 끝면 사이 날카로운 모서리를 한 줄 깎아
    # 빛을 받는 가는 띠를 만듦(실제 결정의 갈린 모서리) — 가운데 고리(콘 안 z≈0)를 반지름 1 − b · 높이 2·b·깊이(지붕선 위 = 볼록)로.
    # 실시간 화면은 결정을 면 법선으로 그리므로 이 띠가 그대로 다른 밝기의 면으로 보임(사이드카 메시 그대로).
    tipb = B.node('ShaderNodeValue', 'TW_TipBevel', label='끝면 모서리 띠 b(0..0.4)')
    tipb.outputs[0].default_value = 0.12
    cpz = B.sep(B.node('GeometryNodeInputPosition').outputs[0])
    mid = B.math('LESS_THAN', B.math('ABSOLUTE', cpz[2]), 0.01)
    cxy = B.vmath('NORMALIZE', B.combine(cpz[0], cpz[1], 0.0))
    ringp = B.vmath('ADD', B.vmath('SCALE', cxy, B.math('SUBTRACT', 1.0, tipb.outputs[0])), B.combine(0.0, 0.0, B.math('MULTIPLY_ADD', tipb.outputs[0], 0.84, -0.21)))
    bev = B.node('GeometryNodeSetPosition', 'TW_TipBevelPlace', label='끝면 모서리 띠')
    B.put(bev.inputs['Geometry'], cone.outputs['Mesh']); B.put(bev.inputs['Selection'], mid); B.put(bev.inputs['Position'], ringp)
    mv2 = B.node('GeometryNodeTransform')
    B.put(mv2.inputs['Geometry'], bev.outputs[0]); mv2.inputs['Translation'].default_value = (0, 0, 1.21)
    pj = B.node('GeometryNodeJoinGeometry')
    B.put(pj.inputs[0], mv2.outputs[0]); B.put(pj.inputs[0], mv.outputs[0])
    weld = B.node('GeometryNodeMergeByDistance')
    B.put(weld.inputs['Geometry'], pj.outputs[0]); weld.inputs['Distance'].default_value = 0.001
    # 깎인 모서리: 12각의 꼭짓점 k(30°·k)를 육각 모서리 m 둘레 60°·m ± δ로 옮기고 육각 변 위에 놓음(반지름 cos30°/cos(30°−δ))
    chamfer = B.node('ShaderNodeValue', 'TW_Chamfer', label='모서리 깎임 δ(라디안)')
    chamfer.outputs[0].default_value = 0.16
    dl_ = chamfer.outputs[0]
    ppos = B.node('GeometryNodeInputPosition').outputs[0]
    pxyz = B.sep(ppos)
    ang = B.math('ARCTAN2', pxyz[1], pxyz[0])
    kk = B.math('ROUND', B.math('DIVIDE', ang, math.pi / 6))
    par = B.math('FLOORED_MODULO', kk, 2.0)
    shift = B.math('ADD', dl_, B.math('MULTIPLY', par, B.math('SUBTRACT', math.pi / 6, B.math('MULTIPLY', dl_, 2.0))))
    na = B.math('ADD', B.math('MULTIPLY', kk, math.pi / 6), shift)
    rad0 = B.vmath('LENGTH', B.combine(pxyz[0], pxyz[1], 0.0), out=1)
    rr = B.math('DIVIDE', B.math('MULTIPLY', rad0, math.cos(math.pi / 6)), B.math('COSINE', B.math('SUBTRACT', math.pi / 6, dl_)))
    chp = B.node('GeometryNodeSetPosition', 'TW_ChamferPlace', label='깎인 육각으로')
    B.put(chp.inputs['Geometry'], weld.outputs[0])
    B.put(chp.inputs['Position'], B.combine(B.math('MULTIPLY', rr, B.math('COSINE', na)), B.math('MULTIPLY', rr, B.math('SINE', na)), pxyz[2]))
    # 결정 안 좌표(셰이더가 읽음: 기둥 면의 가로 줄무늬(성장 줄)·끝면 · 실현 뒤에도 결정마다 남음)
    prism = B.store(chp.outputs[0], 'tw_local', B.node('GeometryNodeInputPosition').outputs[0], 'FLOAT_VECTOR')

    L = B.math('MULTIPLY', B.math('MULTIPLY', s, B.attr('tw_lf')), 1.25)
    R = B.math('MULTIPLY', B.math('MULTIPLY', s, B.attr('tw_tf')), 0.11, name='TW_Thickness')
    al = B.node('FunctionNodeAlignRotationToVector', axis='Z')
    B.put(al.inputs['Vector'], B.attr('tw_dir', 'FLOAT_VECTOR'))
    tw = B.node('FunctionNodeEulerToRotation')
    B.put(tw.inputs[0], B.combine(0.0, 0.0, B.rand('FLOAT', 0.0, 6.2832, SEED, 9)))
    rot = B.node('FunctionNodeRotateRotation', rotation_space='LOCAL')
    B.put(rot.inputs['Rotation'], al.outputs[0]); B.put(rot.inputs['Rotate By'], tw.outputs[0])
    inst = B.node('GeometryNodeInstanceOnPoints', 'TW_Instance')
    B.put(inst.inputs['Points'], alive.outputs[0]); B.put(inst.inputs['Instance'], prism)
    B.put(inst.inputs['Rotation'], rot.outputs[0]); B.put(inst.inputs['Scale'], B.combine(R, R, L))
    g = B.store(inst.outputs[0], 'tw_R', R, 'FLOAT', 'INSTANCE')
    g = B.store(g, 'tw_age', mat, 'FLOAT', 'INSTANCE')
    g = B.store(g, 'tw_melt', melt, 'FLOAT', 'INSTANCE')
    real = B.node('GeometryNodeRealizeInstances', 'TW_Realize')
    B.put(real.inputs[0], g)

    # --- 침식(Dissolve): 둥글게 깎고(흐림) 구멍을 냄(노이즈) — 부피가 줄어듦
    B.section('침식(Brine Flood)', B.col[B.frame.name][0] + 1500, 600)
    sub = B.node('GeometryNodeSubdivideMesh', 'TW_ErodeDetail', label='침식 해상도')
    B.put(sub.inputs['Mesh'], real.outputs[0])
    # 녹지 않을 때(Dissolve 0)는 나누지 않음 — 앱이 박마다 평가하는 메시가 4배로 커지지 않게(사이드카 평가 400 ms → 재어 아래 기록)
    B.put(sub.inputs['Level'], B.math('GREATER_THAN', D, 0.01, name='TW_ErodeLevel'))  # 키 사이 곡선의 아주 작은 넘침(1e-4)은 0으로
    pos = B.node('GeometryNodeInputPosition').outputs[0]
    blur = B.node('GeometryNodeBlurAttribute', 'TW_ErodeBlur', label='가장자리 녹음', data_type='FLOAT_VECTOR')
    B.put(B.sock(blur, 'Value'), pos); blur.inputs['Iterations'].default_value = 3
    rounded = B.mix_vec(B.math('MULTIPLY', D, 0.9, clamp=True), pos, B.sock(blur, 'Value', 'out'))
    nz = B.node('ShaderNodeTexNoise', 'TW_PitNoise', label='녹은 구멍')
    nz.inputs['Scale'].default_value = 11.0; nz.inputs['Detail'].default_value = 3.0
    pit = B.math('MULTIPLY', B.math('MULTIPLY', B.math('SUBTRACT', nz.outputs['Factor'], 0.35, clamp=True), D),
                 B.math('MULTIPLY', B.attr('tw_R'), -1.4))
    nrm = B.node('GeometryNodeInputNormal').outputs[0]
    # TIDE-REAL-01 깨진 조각(chip): Voronoi 칸 일부(TW_ChipAmount)가 결정 표면을 오목하게 떠냄 — 녹음과 무관하게 늘 있는 거친 자연 결정의 흠
    vch = B.node('ShaderNodeTexVoronoi', 'TW_ChipCells', label='깨진 조각 칸')
    vch.inputs['Scale'].default_value = 7.5
    B.put(vch.inputs['Vector'], pos)
    chip_amt = B.node('ShaderNodeValue', 'TW_ChipAmount', label='깨진 조각 비율(0..1)')
    chip_amt.outputs[0].default_value = 0.24
    csep = B.node('FunctionNodeSeparateColor')
    B.put(csep.inputs[0], B.sock(vch, 'Color', 'out'))
    chosen = B.math('LESS_THAN', csep.outputs[0], chip_amt.outputs[0])
    scoop = B.math('MULTIPLY', B.math('SUBTRACT', 0.42, B.sock(vch, 'Distance', 'out'), clamp=True), B.math('MULTIPLY', B.attr('tw_R'), -0.9))
    chip = B.math('MULTIPLY', chosen, scoop, name='TW_ChipDepth')
    sp = B.node('GeometryNodeSetPosition', 'TW_Erode')
    B.put(sp.inputs['Geometry'], sub.outputs[0]); B.put(sp.inputs['Position'], rounded)
    # TIDE-SKILLS-01 이웃 면(vicinal faces): 실제 결정 면은 완전한 평면이 아니라 성장 계단 때문에 아주 조금 기울어짐 →
    # 낮은 주파수 잡음으로 면을 결정 굵기의 몇 %만 휘게(기둥 세로 마디 3칸이 서로 다른 각) — 반사 띠가 끊기고 면마다 밝기가 달라짐(두 렌더 모두).
    vic = B.node('ShaderNodeValue', 'TW_Vicinal', label='이웃 면 휨(결정 굵기 비)')
    vic.outputs[0].default_value = 0.15
    vnz = B.node('ShaderNodeTexNoise', 'TW_VicinalNoise', label='이웃 면 잡음')
    vnz.inputs['Scale'].default_value = 3.5; vnz.inputs['Detail'].default_value = 1.0
    B.put(vnz.inputs['Vector'], pos)
    vterm = B.math('MULTIPLY', B.math('SUBTRACT', vnz.outputs['Factor'], 0.5), B.math('MULTIPLY', B.attr('tw_R'), vic.outputs[0]), name='TW_VicinalDepth')
    B.put(sp.inputs['Offset'], B.vmath('SCALE', nrm, B.math('ADD', B.math('ADD', pit, chip), vterm)))
    sm = B.node('GeometryNodeSetMaterial', 'TW_CrystalMaterial')
    B.put(sm.inputs['Geometry'], sp.outputs[0])

    # --- TIDE-REAL-01 속 금(fracture)·포유물(inclusion): 결정 안에 실제 면으로 — 볼륨 안개로 흉내 내면 CPU 렌더가 7배 느렸음(재어 봄)
    B.section('속 금·포유물(Fractures · Inclusions)', B.col[B.frame.name][0] + 1500, 600)
    discs = B.node('GeometryNodeJoinGeometry', 'TW_FractureSet', label='금 판 세 장(결정 단위 공간)')
    for i, (tilt_x, tilt_y, rad_u, zc) in enumerate(((1.22, 0.0, 0.36, 0.42), (0.0, 0.14, 0.38, 0.64), (0.05, -0.06, 0.3, 0.24))):
        c = B.node('GeometryNodeMeshCircle', 'TW_FractureDisc%d' % (i + 1), fill_type='NGON')
        c.inputs['Vertices'].default_value = 14
        cpos = B.node('GeometryNodeInputPosition').outputs[0]
        cn = B.node('ShaderNodeTexNoise')
        cn.inputs['Scale'].default_value = 1.6; cn.inputs['Detail'].default_value = 2.0
        B.put(cn.inputs['Vector'], B.vmath('ADD', cpos, (3.1 * i, 1.7 * i, 0.0)))
        jit = B.vmath('SCALE', cpos, B.math('MULTIPLY_ADD', cn.outputs['Factor'], 0.9, 0.3))  # 금 테두리가 고르지 않게
        cs = B.node('GeometryNodeSetPosition')
        B.put(cs.inputs['Geometry'], c.outputs['Mesh']); B.put(cs.inputs['Position'], jit)
        tr = B.node('GeometryNodeTransform')
        B.put(tr.inputs['Geometry'], cs.outputs[0])
        tr.inputs['Rotation'].default_value = (tilt_x, tilt_y, 0.7 * i)
        tr.inputs['Scale'].default_value = (rad_u, rad_u, rad_u)
        tr.inputs['Translation'].default_value = (0.0, 0.0, zc)
        B.put(discs.inputs[0], tr.outputs[0])
    frac_amt = B.node('ShaderNodeValue', 'TW_FractureAmount', label='금 있는 결정 비율(0..1)')
    frac_amt.outputs[0].default_value = 0.65
    has_frac = B.math('LESS_THAN', B.rand('FLOAT', 0.0, 1.0, SEED, 21), frac_amt.outputs[0])
    fi = B.node('GeometryNodeInstanceOnPoints', 'TW_FractureInstance')
    B.put(fi.inputs['Points'], alive.outputs[0]); B.put(fi.inputs['Selection'], has_frac); B.put(fi.inputs['Instance'], discs.outputs[0])
    B.put(fi.inputs['Rotation'], rot.outputs[0]); B.put(fi.inputs['Scale'], B.combine(R, R, L))
    fr = B.node('GeometryNodeRealizeInstances')
    B.put(fr.inputs[0], fi.outputs[0])
    fsm = B.node('GeometryNodeSetMaterial', 'TW_FractureMaterial', label='금 재질(얇은 막 무지개)')
    B.put(fsm.inputs['Geometry'], fr.outputs[0])
    # 바늘 포유물(금홍석 같은 가는 바늘): 결정 일부에 몇 개씩 — 결정 축 안쪽에 무작위 자리·방향
    inc_amt = B.node('ShaderNodeValue', 'TW_InclusionAmount', label='바늘 있는 결정 비율(0..1)')
    inc_amt.outputs[0].default_value = 0.3
    keep_inc = B.node('GeometryNodeDeleteGeometry', domain='POINT')
    B.put(keep_inc.inputs['Geometry'], alive.outputs[0])
    B.put(keep_inc.inputs['Selection'], B.math('GREATER_THAN', B.rand('FLOAT', 0.0, 1.0, SEED, 22), inc_amt.outputs[0]))
    # 지운 뒤 다시 재므로 크기·방향은 남은 점의 속성으로 다시 계산
    s_i, _, _ = size_field('바늘')
    R_i = B.math('MULTIPLY', B.math('MULTIPLY', s_i, B.attr('tw_tf')), 0.11)
    L_i = B.math('MULTIPLY', B.math('MULTIPLY', s_i, B.attr('tw_lf')), 1.25)
    ndup = B.node('GeometryNodeDuplicateElements', 'TW_NeedleCount', label='결정마다 바늘 수', domain='POINT')
    B.put(ndup.inputs['Geometry'], keep_inc.outputs[0]); ndup.inputs['Amount'].default_value = 5
    al_i = B.node('FunctionNodeAlignRotationToVector', axis='Z')
    B.put(al_i.inputs['Vector'], B.attr('tw_dir', 'FLOAT_VECTOR'))
    u3 = B.rand('FLOAT_VECTOR', (-0.45, -0.45, 0.12), (0.45, 0.45, 0.85), SEED, 23)
    lo = B.vmath('MULTIPLY', u3, B.combine(R_i, R_i, L_i))
    rv_i = B.node('FunctionNodeRotateVector')
    B.put(rv_i.inputs['Vector'], lo); B.put(rv_i.inputs['Rotation'], al_i.outputs[0])
    npos = B.node('GeometryNodeSetPosition')
    B.put(npos.inputs['Geometry'], ndup.outputs['Geometry']); B.put(npos.inputs['Offset'], rv_i.outputs[0])
    needle = B.node('GeometryNodeMeshCylinder', 'TW_Needle', fill_type='NONE')
    needle.inputs['Vertices'].default_value = 5; needle.inputs['Radius'].default_value = 1.0; needle.inputs['Depth'].default_value = 1.0
    nrot = B.node('FunctionNodeEulerToRotation')
    B.put(nrot.inputs[0], B.rand('FLOAT_VECTOR', (0.0, 0.0, 0.0), (3.1416, 3.1416, 3.1416), SEED, 24))
    nth = B.math('MULTIPLY', R_i, 0.035)
    ni = B.node('GeometryNodeInstanceOnPoints', 'TW_NeedleInstance')
    B.put(ni.inputs['Points'], npos.outputs[0]); B.put(ni.inputs['Instance'], needle.outputs['Mesh'])
    B.put(ni.inputs['Rotation'], nrot.outputs[0]); B.put(ni.inputs['Scale'], B.combine(nth, nth, B.math('MULTIPLY', R_i, 1.1)))
    nr = B.node('GeometryNodeRealizeInstances')
    B.put(nr.inputs[0], ni.outputs[0])
    ism = B.node('GeometryNodeSetMaterial', 'TW_InclusionMaterial', label='바늘 재질')
    B.put(ism.inputs['Geometry'], nr.outputs[0])
    cj = B.node('GeometryNodeJoinGeometry', 'TW_CrystalJoin')
    for x in (sm.outputs[0], fsm.outputs[0], ism.outputs[0]):
        B.put(cj.inputs[0], x)
    t.links.new(cj.outputs[0], gout.inputs['Geometry'])
    return t, sm, fsm, ism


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
    pw = B.node('ShaderNodeTexNoise', 'TW_RingWarp', label='잔물결 흐트러짐')
    pw.inputs['Scale'].default_value = 0.8; pw.inputs['Detail'].default_value = 2.0
    B.put(pw.inputs['Vector'], pos)
    # 고른 동심원은 렌더에서 과녁처럼 보였음 → 위치 노이즈로 위상을 흐트러뜨림(물방울이 여러 곳에 떨어진 듯)
    phase = B.math('SUBTRACT', B.math('MULTIPLY_ADD', pw.outputs['Factor'], 9.0, B.math('MULTIPLY', dist, 15.0)), B.math('MULTIPLY', tm, 2.4))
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
    t.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')  # TIDE-SKILLS-01: 물체 메시 = 결정 파편 묶음(아래 shard_kit)
    iface(t, 'Roughness', 'NodeSocketFloat', 1.0, 0.0, 2.0, '벽 변위 크기')
    iface(t, 'Seed', 'NodeSocketFloat', 3.0, 0.0, 1000.0, '벽 모양 씨앗')
    B = Builder(t)
    gin = t.nodes.new('NodeGroupInput'); gin.location = (-1400, 0)
    gout = t.nodes.new('NodeGroupOutput'); gout.location = (2600, 0)
    RO, SD = gin.outputs['Roughness'], gin.outputs['Seed']

    def displaced(name, subdiv, scale, offset, amp, strata, ledge_amt, seen_from_inside=False):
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
        # TIDE-REAL-01: 능선(ridged — 깨진 판의 날)과 층 턱(퇴적층이 계단처럼 튀어나온 선반)
        rn = B.node('ShaderNodeTexNoise', label='능선(깨진 판)')
        rn.inputs['Scale'].default_value = 1.4; rn.inputs['Detail'].default_value = 5.0; rn.inputs['Roughness'].default_value = 0.55
        B.put(rn.inputs['Vector'], p4)
        ridge = B.math('SUBTRACT', 1.0, B.math('ABSOLUTE', B.math('MULTIPLY_ADD', rn.outputs['Factor'], 2.0, -1.0)))
        h = B.math('ADD', h, B.math('MULTIPLY', B.math('POWER', ridge, 3.0), 0.32))
        ledge = B.math('FRACT', B.math('MULTIPLY_ADD', z, 1.7, B.math('MULTIPLY', fbm.outputs['Factor'], 0.9)))
        h = B.math('ADD', h, B.math('MULTIPLY', B.math('POWER', ledge, 4.0), ledge_amt))
        fine = B.node('ShaderNodeTexNoise', label='잔 요철')
        fine.inputs['Scale'].default_value = 6.0; fine.inputs['Detail'].default_value = 3.0
        B.put(fine.inputs['Vector'], p4)
        h = B.math('ADD', h, B.math('MULTIPLY', B.math('SUBTRACT', fine.outputs['Factor'], 0.5), 0.12))
        h = B.math('MULTIPLY', B.math('MULTIPLY', h, RO), amp)
        nrm = B.node('GeometryNodeInputNormal').outputs[0]
        sp = B.node('GeometryNodeSetPosition')
        B.put(sp.inputs['Geometry'], tr.outputs[0]); B.put(sp.inputs['Offset'], B.vmath('SCALE', nrm, h))
        _ = z
        # TIDE-SKILLS-01 볼록·오목(blender-texturing·pbr '닳음은 곡률 가리개로'): 흐린 자리와의 차를 법선에 비춤 → tw_convex(+ 볼록 능선 · − 오목 틈).
        # 셰이더가 읽어 능선에 소금꽃(흰 가루 결정)·틈에 때를 둠. Cycles Pointiness와 달리 EEVEE·실시간·굽기에서도 같은 값(점 속성).
        bl = B.node('GeometryNodeBlurAttribute', label='곡률용 흐림', data_type='FLOAT_VECTOR')
        B.put(B.sock(bl, 'Value'), B.node('GeometryNodeInputPosition').outputs[0]); bl.inputs['Iterations'].default_value = 6
        n2 = B.node('GeometryNodeInputNormal').outputs[0]
        cv = B.vmath('DOT_PRODUCT', B.vmath('SUBTRACT', B.node('GeometryNodeInputPosition').outputs[0], B.sock(bl, 'Value', 'out')), n2, out=1)
        st = B.node('GeometryNodeStoreNamedAttribute', 'Store tw_convex', data_type='FLOAT', domain='POINT')
        B.put(st.inputs['Geometry'], sp.outputs[0]); st.inputs['Name'].default_value = 'tw_convex'
        B.put(B.sock(st, 'Value'), B.math('MULTIPLY', cv, -6.0 if seen_from_inside else 6.0))  # 대략 −1..1(0.15 m 차 ≈ 1 · 1~99 % −1.0..0.9) · 벽은 안에서 보므로 부호를 뒤집음(안쪽으로 튀어나온 것이 능선)
        return st.outputs[0]

    wall = displaced('Wall 동굴 벽(암염)', 7, (7.6, 6.6, 3.9), (0.0, 0.0, 0.75), 0.75, 0.35, 0.19, seen_from_inside=True)
    flip = B.node('GeometryNodeFlipFaces', label='안쪽을 보게')
    B.put(flip.inputs['Mesh'], wall)
    mound = displaced('Mound 소금 둔덕', 6, (1.3, 1.05, 1.7), (0.0, 0.0, -1.55), 0.32, 0.25, 0.02)  # 둔덕은 층 턱이 거의 없음 — 둥근 윗면에서 턱이 나이테 같은 동심원으로 보였음(렌더에서 봄)
    msm = B.node('GeometryNodeSetMaterial', 'TW_MoundMaterial', label='소금 껍질 재질')
    B.put(msm.inputs['Geometry'], mound)
    sm = B.node('GeometryNodeSetMaterial', 'TW_CavernMaterial', label='암염 벽 재질')
    B.put(sm.inputs['Geometry'], flip.outputs[0])  # 벽에만 — 합친 뒤에 걸면 둔덕 재질을 덮음(처음 판의 실수, 렌더에서 발견)
    # TIDE-REAL-01 소금 맺힘: 수면 띠(욕조 테처럼 물가에 맺힌 소금)와 물 위 둔덕에 작은 정육면체 암염 결정을 흩뿌림
    B.section('소금 맺힘(halite)', B.col[B.frame.name][0] + 1500, 400)
    hjoin = B.node('GeometryNodeJoinGeometry')
    B.put(hjoin.inputs[0], flip.outputs[0]); B.put(hjoin.inputs[0], mound)
    hz = B.sep(B.node('GeometryNodeInputPosition').outputs[0])[2]
    band = B.math('LESS_THAN', B.math('ABSOLUTE', B.math('SUBTRACT', hz, 0.1)), 0.34)  # 수면(z 0) 바로 위아래 띠 — 둔덕 윗면도 이 안
    hn = B.node('ShaderNodeTexNoise', label='맺힘 얼룩')
    hn.inputs['Scale'].default_value = 2.4; hn.inputs['Detail'].default_value = 3.0
    patch = B.math('SUBTRACT', hn.outputs['Factor'], 0.38, clamp=True)
    dens = B.node('ShaderNodeValue', 'TW_HaliteDensity', label='소금 결정 밀도(개/m²)')
    dens.outputs[0].default_value = 260.0
    dist = B.node('GeometryNodeDistributePointsOnFaces', 'TW_HaliteScatter', distribute_method='RANDOM')
    B.put(dist.inputs['Mesh'], hjoin.outputs[0])
    B.put(dist.inputs['Density'], B.math('MULTIPLY', B.math('MULTIPLY', band, patch), dens.outputs[0]))
    B.put(dist.inputs['Seed'], B.math('ADD', SD, 17.0))
    cube = B.node('GeometryNodeMeshCube', 'TW_HaliteCube', label='정육면체 결정')
    cube.inputs['Size'].default_value = (1.0, 1.0, 1.0)
    # TIDE-SKILLS-01 둥근 모서리 암염(염수에 조금 녹은 정육면체 — 모서리가 빛을 받는 가는 띠): 칸 3×3×3 상자를 '둥근 상자' 식으로
    # p' = clamp(p, −h, h) + normalize(p − clamp)·r · h = ½ − r. extra_mesh_objects의 Round Cube와 같은 모양을 GN으로(값 TW_HaliteRound로 고침)
    for ax in ('Vertices X', 'Vertices Y', 'Vertices Z'):
        cube.inputs[ax].default_value = 3
    hround = B.node('ShaderNodeValue', 'TW_HaliteRound', label='암염 모서리 둥글기 r(0..0.5)')
    hround.outputs[0].default_value = 0.1
    hh = B.math('SUBTRACT', 0.5, hround.outputs[0])
    cp = B.node('GeometryNodeInputPosition').outputs[0]
    cpx = B.sep(cp)
    inner = B.combine(*[B.math('MINIMUM', B.math('MAXIMUM', cpx[i], B.math('MULTIPLY', hh, -1.0)), hh) for i in range(3)])
    rounded_p = B.vmath('ADD', inner, B.vmath('SCALE', B.vmath('NORMALIZE', B.vmath('SUBTRACT', cp, inner)), hround.outputs[0]))
    rcube = B.node('GeometryNodeSetPosition', 'TW_HaliteRoundPlace', label='둥근 모서리')
    B.put(rcube.inputs['Geometry'], cube.outputs['Mesh']); B.put(rcube.inputs['Position'], rounded_p)
    hsz = B.math('MULTIPLY_ADD', B.math('POWER', B.rand('FLOAT', 0.0, 1.0, SD, 31), 3.0), 0.05, 0.008, name='TW_HaliteSize')
    al = B.node('FunctionNodeAlignRotationToVector', axis='Z')
    B.put(al.inputs['Rotation'], dist.outputs['Rotation']); B.put(al.inputs['Vector'], dist.outputs['Normal'])
    tw = B.node('FunctionNodeEulerToRotation')
    B.put(tw.inputs[0], B.rand('FLOAT_VECTOR', (-0.6, -0.6, 0.0), (0.6, 0.6, 6.2832), SD, 32))
    rot = B.node('FunctionNodeRotateRotation', rotation_space='LOCAL')
    B.put(rot.inputs['Rotation'], al.outputs[0]); B.put(rot.inputs['Rotate By'], tw.outputs[0])
    hi = B.node('GeometryNodeInstanceOnPoints', 'TW_HaliteInstance')
    # 둥근 모서리는 큰 결정만(> TW_HaliteRoundMin m — 작은 것은 화면에서 한 점이라 띠가 안 보임) — 사이드카 답 삼각형 상한(MAX_TRIS 40만) 안에 두려고
    hpair = B.node('GeometryNodeGeometryToInstance', label='[정육면체, 둥근 정육면체]')
    pcube = B.node('GeometryNodeMeshCube', 'TW_HaliteCubePlain', label='정육면체(작은 결정 — 칸 2)')
    pcube.inputs['Size'].default_value = (1.0, 1.0, 1.0)
    B.put(hpair.inputs[0], rcube.outputs[0]); B.put(hpair.inputs[0], pcube.outputs['Mesh'])  # 여러 입력 칸은 나중에 이은 것이 앞(0번) — 0 = 정육면체 · 1 = 둥근(아래 개수로 확인)
    hmin = B.node('ShaderNodeValue', 'TW_HaliteRoundMin', label='둥근 모서리를 줄 최소 크기(m)')
    hmin.outputs[0].default_value = 0.03
    B.put(hi.inputs['Points'], dist.outputs['Points']); B.put(hi.inputs['Instance'], hpair.outputs[0])
    hi.inputs['Pick Instance'].default_value = True
    B.put(hi.inputs['Instance Index'], B.math('GREATER_THAN', hsz, hmin.outputs[0]))
    B.put(hi.inputs['Rotation'], rot.outputs[0])
    B.put(hi.inputs['Scale'], B.combine(hsz, hsz, B.math('MULTIPLY', hsz, B.rand('FLOAT', 0.6, 1.2, SD, 33))))
    hr = B.node('GeometryNodeRealizeInstances')
    B.put(hr.inputs[0], hi.outputs[0])
    hsm = B.node('GeometryNodeSetMaterial', 'TW_HaliteMaterial', label='암염 결정 재질')
    B.put(hsm.inputs['Geometry'], hr.outputs[0])
    # TIDE-SKILLS-01 떨어진 결정 파편(cell_fracture 확장 또는 같은 보로노이 칸 자르기 — shard_kit): 물체 메시에 든 파편(섬마다 하나)을
    # 둔덕 윗면 결정 뿌리 둘레에 흩뿌림. 앞 세대 결정이 녹고 깨져 떨어진 조각(장 III 범람의 흔적) — 결정 재질 그대로(굴절·분산·볼륨).
    B.section('떨어진 결정 파편(shards)', B.col[B.frame.name][0] + 1500, 400)
    kit = gin.outputs['Geometry']
    kit = B.store(kit, 'tw_local', B.node('GeometryNodeInputPosition').outputs[0], 'FLOAT_VECTOR')
    kit = B.store(kit, 'tw_age', 1.0)   # 다 자란(빛나지 않는) 결정
    kit = B.store(kit, 'tw_melt', 0.55)  # 녹아 서린 면
    isl = B.node('GeometryNodeInputMeshIsland')
    split = B.node('GeometryNodeSplitToInstances', 'TW_ShardSplit', label='파편마다 하나씩', domain='FACE')
    B.put(split.inputs['Geometry'], kit); B.put(B.sock(split, 'Group ID'), B.sock(isl, 'Island Index', 'out'))
    spos = B.sep(B.node('GeometryNodeInputPosition').outputs[0])
    near = B.math('LESS_THAN', B.vmath('LENGTH', B.combine(spos[0], spos[1], 0.0), out=1), 1.15)
    above = B.math('GREATER_THAN', spos[2], -0.03)
    sdens = B.node('ShaderNodeValue', 'TW_ShardDensity', label='파편 밀도(개/m²)')
    sdens.outputs[0].default_value = 20.0
    sdist = B.node('GeometryNodeDistributePointsOnFaces', 'TW_ShardScatter', distribute_method='RANDOM')
    B.put(sdist.inputs['Mesh'], mound)
    B.put(sdist.inputs['Density'], B.math('MULTIPLY', B.math('MULTIPLY', near, above), sdens.outputs[0]))
    B.put(sdist.inputs['Seed'], B.math('ADD', SD, 41.0))
    ssz = B.math('MULTIPLY_ADD', B.math('POWER', B.rand('FLOAT', 0.0, 1.0, SD, 42), 2.0), 0.07, 0.018, name='TW_ShardSize')
    srot = B.node('FunctionNodeEulerToRotation')
    B.put(srot.inputs[0], B.rand('FLOAT_VECTOR', (0.0, 0.0, 0.0), (6.2832, 6.2832, 6.2832), SD, 43))
    sinst = B.node('GeometryNodeInstanceOnPoints', 'TW_ShardInstance')
    B.put(sinst.inputs['Points'], sdist.outputs['Points']); B.put(sinst.inputs['Instance'], split.outputs[0])
    sinst.inputs['Pick Instance'].default_value = True
    B.put(sinst.inputs['Instance Index'], B.rand('INT', 0, 999, SD, 44))
    B.put(sinst.inputs['Rotation'], srot.outputs[0]); B.put(sinst.inputs['Scale'], B.combine(ssz, ssz, ssz))
    sr = B.node('GeometryNodeRealizeInstances')
    B.put(sr.inputs[0], sinst.outputs[0])
    shm = B.node('GeometryNodeSetMaterial', 'TW_ShardMaterial', label='파편 재질(결정)')
    B.put(shm.inputs['Geometry'], sr.outputs[0])
    j = B.node('GeometryNodeJoinGeometry', 'TW_CavernJoin')
    B.put(j.inputs[0], msm.outputs[0]); B.put(j.inputs[0], sm.outputs[0]); B.put(j.inputs[0], hsm.outputs[0]); B.put(j.inputs[0], shm.outputs[0])
    t.links.new(j.outputs[0], gout.inputs['Geometry'])
    return t, sm, msm, hsm, shm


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


def _n(nt, kind, name=None, loc=(0, 0), **inputs):
    n = nt.nodes.new(kind)
    if name:
        n.name = name
        n.label = name
    n.location = loc
    for k, v in inputs.items():
        s = Builder.sock(n, k.replace('_', ' '))
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, s)
        else:
            s.default_value = v
    return n


def _ramp(nt, name, loc, stops, fac):
    r = nt.nodes.new('ShaderNodeValToRGB'); r.name = name; r.label = name; r.location = loc
    els = r.color_ramp.elements
    els[0].position, els[0].color = stops[0][0], stops[0][1]
    els[1].position, els[1].color = stops[-1][0], stops[-1][1]
    for p_, c in stops[1:-1]:
        els.new(p_).color = c
    nt.links.new(fac, r.inputs['Fac'])
    return r


def crystal_material():
    '''TIDE-REAL-01: 투명 결정(수정·암염류) — 굴절·분산 + 기둥 면의 가로 성장 줄(tw_local z → 범프·거칠기) + 깨진 면의 서리
    + 안쪽 볼륨: 엷은 흡수 색·산란(고른 볼륨). 속 금·바늘 포유물은 GN 'TW_Crystal'이 실제 면으로 넣음.'''
    m, nt, out = shader('TW_CrystalMat')
    n = nt.nodes
    L = nt.links
    bs = n.new('ShaderNodeBsdfPrincipled'); bs.name = 'Crystal BSDF'; bs.location = (300, 200)
    age = n.new('ShaderNodeAttribute'); age.attribute_name = 'tw_age'; age.attribute_type = 'GEOMETRY'; age.location = (-900, 300)
    melt = n.new('ShaderNodeAttribute'); melt.attribute_name = 'tw_melt'; melt.attribute_type = 'GEOMETRY'; melt.location = (-900, 0)
    loc = n.new('ShaderNodeAttribute'); loc.attribute_name = 'tw_local'; loc.attribute_type = 'GEOMETRY'; loc.location = (-1400, -500); loc.name = 'Crystal Local'
    rad = n.new('ShaderNodeAttribute'); rad.attribute_name = 'tw_R'; rad.attribute_type = 'GEOMETRY'; rad.location = (-1400, -800)
    tc = n.new('ShaderNodeTexCoord'); tc.location = (-1400, -1100)
    # 가로 성장 줄(striation): 결정 축 높이 z로 띠 — 결정마다 자기 축을 따름
    sepl = _n(nt, 'ShaderNodeSeparateXYZ', loc=(-1150, -500), Vector=loc.outputs['Vector'])
    stri = _n(nt, 'ShaderNodeTexWave', 'Striations', (-900, -500), Scale=1.0, Distortion=1.2, Detail=3.0, Detail_Scale=3.0)
    stri.wave_profile = 'SAW'; stri.bands_direction = 'Z'
    zs = _n(nt, 'ShaderNodeMath', loc=(-1000, -650)); zs.operation = 'MULTIPLY'; L.new(sepl.outputs[2], zs.inputs[0]); zs.inputs[1].default_value = 34.0
    vz = _n(nt, 'ShaderNodeCombineXYZ', loc=(-950, -760), Z=zs.outputs[0]); L.new(sepl.outputs[0], vz.inputs[0])
    L.new(vz.outputs[0], stri.inputs['Vector'])
    frost = _n(nt, 'ShaderNodeTexNoise', 'Frost', (-900, -200), Vector=tc.outputs['Object'], Scale=38.0, Detail=6.0, Roughness=0.65)
    rough = n.new('ShaderNodeMapRange'); rough.name = 'Frost Roughness'; rough.location = (-650, -200)
    L.new(frost.outputs['Factor'], rough.inputs['Value'])
    rough.inputs['From Min'].default_value = 0.35; rough.inputs['From Max'].default_value = 0.75
    rough.inputs['To Min'].default_value = 0.0; rough.inputs['To Max'].default_value = 0.07
    sr = _n(nt, 'ShaderNodeMath', 'Striation Roughness', (-450, -300)); sr.operation = 'MULTIPLY_ADD'
    L.new(stri.outputs['Factor'], sr.inputs[0]); sr.inputs[1].default_value = 0.035; L.new(rough.outputs[0], sr.inputs[2])
    milky = _n(nt, 'ShaderNodeMapRange', 'Milky Base', (-650, -400), From_Min=0.32, From_Max=0.0, To_Min=0.0, To_Max=0.22)
    L.new(sepl.outputs[2], milky.inputs['Value'])  # 뿌리 쪽은 뿌옇게(자연 결정은 붙은 쪽이 흐림)
    sr2 = _n(nt, 'ShaderNodeMath', loc=(-300, -350)); sr2.operation = 'ADD'; L.new(sr.outputs[0], sr2.inputs[0]); L.new(milky.outputs[0], sr2.inputs[1])
    # TIDE-SKILLS2-01(blender-pbr-materials '거칠기가 사실감을 쥔다 — 한 값은 가짜, ±0.1~0.2로 흔들기'): 얼룩·지문 자국(물방울 마른 자리·손때)이
    # 면마다 다른 광택 조각을 만듦 — 매끈한 결정 면이 고른 광택(CG 느낌 · PC P40)이던 것. 낮은 주파수 Noise의 높은 쪽만 → 거칠기 + 0~0.12
    smg = _n(nt, 'ShaderNodeTexNoise', 'Smudges', (-900, -1050), Vector=tc.outputs['Object'], Scale=4.5, Detail=3.0, Roughness=0.6)
    smr = _n(nt, 'ShaderNodeMapRange', 'Smudge Roughness', (-650, -1050), From_Min=0.5, From_Max=0.72, To_Min=0.0, To_Max=0.12)
    L.new(smg.outputs['Factor'], smr.inputs['Value'])
    sr3 = _n(nt, 'ShaderNodeMath', loc=(-250, -500)); sr3.operation = 'ADD'; L.new(sr2.outputs[0], sr3.inputs[0]); L.new(smr.outputs[0], sr3.inputs[1])
    rmix = n.new('ShaderNodeMath'); rmix.operation = 'MULTIPLY_ADD'; rmix.location = (-150, -100); rmix.name = 'Melt Frost'
    L.new(melt.outputs['Fac'], rmix.inputs[0]); rmix.inputs[1].default_value = 0.34; L.new(sr3.outputs[0], rmix.inputs[2])
    # 범프: 성장 줄(아주 얕게) + 잔 물결 자국(녹은 면 hillock)
    hk = _n(nt, 'ShaderNodeTexVoronoi', 'Etch Hillocks', (-900, -900), Vector=tc.outputs['Object'], Scale=90.0)
    hk.feature = 'SMOOTH_F1'
    hsum = _n(nt, 'ShaderNodeMath', loc=(-600, -800)); hsum.operation = 'MULTIPLY_ADD'
    L.new(Builder.sock(hk, 'Distance', 'out'), hsum.inputs[0]); L.new(melt.outputs['Fac'], hsum.inputs[1]); L.new(stri.outputs['Factor'], hsum.inputs[2])
    bump = _n(nt, 'ShaderNodeBump', 'Crystal Bump', (-300, -700), Strength=0.08, Distance=0.002, Height=hsum.outputs[0])
    # 새로 맺힌 결정은 차갑게 빛남(약한 방출): 어린 결정(age 낮음) → 청록, 다 자란 결정 → 꺼짐
    ramp = n.new('ShaderNodeValToRGB'); ramp.name = 'Age Glow'; ramp.location = (-400, 300)
    ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (0.35, 0.85, 1.0, 1.0)
    ramp.color_ramp.elements[1].position = 0.85; ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    L.new(age.outputs['Fac'], ramp.inputs['Fac'])
    lw = n.new('ShaderNodeLayerWeight'); lw.location = (-400, 550); lw.inputs['Blend'].default_value = 0.35
    tint = n.new('ShaderNodeMix'); tint.data_type = 'RGBA'; tint.location = (-100, 500); tint.name = 'Facet Tint'
    L.new(lw.outputs['Facing'], Builder.sock(tint, 'Factor'))
    Builder.sock(tint, 'A').default_value = (0.97, 0.99, 1.0, 1.0)
    Builder.sock(tint, 'B').default_value = (0.84, 0.93, 0.98, 1.0)
    P(nt, bs, Base_Color=Builder.sock(tint, 'Result', 'out'), Roughness=rmix.outputs[0], IOR=1.544, Transmission_Weight=1.0,
      Transmission_Dispersion_Scale=1.0, Transmission_Dispersion_Abbe_Number=18.0,  # 실제 Abbe ≈ 42(수정 69·암염 42) — 눈에 보이게 과장(ASSUMPTION 미학)
      Specular_IOR_Level=0.5, Emission_Color=ramp.outputs['Color'], Emission_Strength=0.3, Coat_Weight=0.0, Normal=bump.outputs['Normal'])
    L.new(bs.outputs[0], out.inputs['Surface'])
    # 안쪽 볼륨: 고른(homogeneous) 흡수 색 + 엷은 산란 — 금·포유물은 GN이 실제 면으로 넣음(TW_FractureMat · TW_InclusionMat).
    # (처음엔 Voronoi 경계 볼륨 판으로 금을 만들었으나 CPU 렌더가 약 3배 느려 면으로 바꿈 — 240×135 8표본 346 s → 125 s)
    va = n.new('ShaderNodeVolumeAbsorption'); va.location = (300, -250); va.name = 'Inner Absorption'
    # TIDE-SKILLS2-01: 두께에 따른 색(Beer–Lambert): 흡수 계수 σ = 밀도 × (1 − 색) = (0.83, 0.25, 0.14)/m — 얇은 끝은 거의 무색, 두꺼운 뿌리·겹친 곳은
    # 청록으로 깊어짐(예전 (0.22, 0.09, 0.03)은 0.6 m에서도 12 %라 색 변화가 거의 안 보였음 — PC P40 '깊은 색 변화 약함') · 산란 0.2 → 0.55(결정 속 엷은 안개·뿌연 빛)
    va.inputs['Color'].default_value = (0.54, 0.86, 0.92, 1.0); va.inputs['Density'].default_value = 1.8
    vs = n.new('ShaderNodeVolumeScatter'); vs.location = (300, -450); vs.name = 'Inner Scatter'
    vs.inputs['Color'].default_value = (0.92, 0.97, 1.0, 1.0); vs.inputs['Density'].default_value = 0.55
    Builder.sock(vs, 'Anisotropy').default_value = 0.55
    add = n.new('ShaderNodeAddShader'); add.location = (700, -300)
    L.new(va.outputs[0], add.inputs[0]); L.new(vs.outputs[0], add.inputs[1])
    L.new(add.outputs[0], out.inputs['Volume'])
    _ = rad
    m.use_raytrace_refraction = True  # EEVEE: 굴절(미리보기)
    return m


def fracture_material():
    '''결정 속 금: 얇은 벽(Thin Wall) 투과 + 얇은 막 간섭(공기 틈 — 무지개빛) · 거칠기 조금.'''
    m, nt, out = shader('TW_FractureMat')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); bs.name = 'Fracture BSDF'; bs.location = (300, 0)
    P(nt, bs, Base_Color=(1.0, 1.0, 1.0, 1.0), Roughness=0.04, IOR=1.3, Transmission_Weight=1.0, Thin_Wall=True,
      Thin_Film_Thickness=420.0, Thin_Film_IOR=1.33)
    nt.links.new(bs.outputs[0], out.inputs['Surface'])
    return m


def inclusion_material():
    '''바늘 포유물: 금빛 어두운 금속성(금홍석 같은) — 미학 ASSUMPTION.'''
    m, nt, out = shader('TW_InclusionMat')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); bs.name = 'Needle BSDF'; bs.location = (300, 0)
    P(nt, bs, Base_Color=(0.55, 0.32, 0.12, 1.0), Metallic=0.7, Roughness=0.25)
    nt.links.new(bs.outputs[0], out.inputs['Surface'])
    return m


def brine_material():
    '''TIDE-REAL-01: 염수 — 물(투과 · IOR 1.38 · 흡수 청록) + 세 층 잔물결 범프(바람 잔결 · 모세 물결 · 큰 너울은 GN 변위)
    + 둔덕 둘레 소금 뗏목(halite raft: 염수 위에 떠서 맺히는 얇은 소금판)과 거품 — 둔덕에서 멀어질수록 드묾.'''
    m, nt, out = shader('TW_BrineMat')
    n = nt.nodes
    L = nt.links
    bs = n.new('ShaderNodeBsdfPrincipled'); bs.name = 'Brine BSDF'; bs.location = (300, 200)
    tc = n.new('ShaderNodeTexCoord'); tc.location = (-1300, 0)
    tm = n.new('ShaderNodeValue'); tm.name = 'Brine Flow'; tm.label = 'Brine Flow'; tm.location = (-1300, -300)
    tm.outputs[0].default_value = 0.0
    tm.outputs[0].keyframe_insert('default_value', frame=1)
    tm.outputs[0].default_value = END_FRAME / 24.0 * 0.05
    tm.outputs[0].keyframe_insert('default_value', frame=END_FRAME)
    for fc in (nt.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if nt.animation_data else []):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    nz = _n(nt, 'ShaderNodeTexNoise', 'Wind Chop', (-900, 150), Vector=tc.outputs['Object'], Scale=26.0, Detail=6.0, Roughness=0.55)
    nz.noise_dimensions = '4D'; L.new(tm.outputs[0], nz.inputs['W'])
    cap = _n(nt, 'ShaderNodeTexVoronoi', 'Capillary', (-900, -150), Vector=tc.outputs['Object'], Scale=70.0)
    cap.voronoi_dimensions = '4D'; cap.feature = 'SMOOTH_F1'
    w4 = _n(nt, 'ShaderNodeMath', loc=(-1100, -300)); w4.operation = 'MULTIPLY'; L.new(tm.outputs[0], w4.inputs[0]); w4.inputs[1].default_value = 3.0
    L.new(w4.outputs[0], cap.inputs['W'])
    hh = _n(nt, 'ShaderNodeMath', loc=(-650, 0)); hh.operation = 'MULTIPLY_ADD'
    L.new(Builder.sock(cap, 'Distance', 'out'), hh.inputs[0]); hh.inputs[1].default_value = 0.35; L.new(nz.outputs['Factor'], hh.inputs[2])
    bump = n.new('ShaderNodeBump'); bump.location = (-350, 0); bump.name = 'Brine Bump'
    bump.inputs['Strength'].default_value = 0.16; bump.inputs['Distance'].default_value = 0.006
    L.new(hh.outputs[0], bump.inputs['Height'])
    P(nt, bs, Base_Color=(0.9, 0.98, 0.96, 1.0), Roughness=0.006, IOR=1.38, Transmission_Weight=1.0, Normal=bump.outputs['Normal'])
    # 소금 뗏목·거품 가면: 둔덕 둘레 띠(반지름 0.45..1.6 m) × Voronoi 칸(뗏목 모양) × 노이즈 — 윗면만
    sx = _n(nt, 'ShaderNodeSeparateXYZ', loc=(-1100, 600), Vector=tc.outputs['Object'])
    rr = _n(nt, 'ShaderNodeCombineXYZ', loc=(-950, 600)); L.new(sx.outputs[0], rr.inputs[0]); L.new(sx.outputs[1], rr.inputs[1])
    ln = _n(nt, 'ShaderNodeVectorMath', loc=(-800, 600)); ln.operation = 'LENGTH'; L.new(rr.outputs[0], ln.inputs[0])
    band = _n(nt, 'ShaderNodeMapRange', 'Raft Reach', (-600, 600), From_Min=1.7, From_Max=0.5, To_Min=0.0, To_Max=1.0)
    L.new(ln.outputs['Value'], band.inputs['Value'])
    raft = _n(nt, 'ShaderNodeTexVoronoi', 'Raft Cells', (-800, 900), Vector=tc.outputs['Object'], Scale=9.0, Randomness=0.9)
    raft.feature = 'DISTANCE_TO_EDGE'
    rn = _n(nt, 'ShaderNodeTexNoise', 'Raft Noise', (-800, 1150), Vector=tc.outputs['Object'], Scale=4.0, Detail=4.0)
    ra = _n(nt, 'ShaderNodeMath', loc=(-550, 900)); ra.operation = 'MULTIPLY_ADD'
    L.new(rn.outputs['Factor'], ra.inputs[0]); ra.inputs[1].default_value = 0.9; L.new(band.outputs[0], ra.inputs[2])
    rb = _n(nt, 'ShaderNodeMath', loc=(-400, 900)); rb.operation = 'SUBTRACT'; L.new(ra.outputs[0], rb.inputs[0]); rb.inputs[1].default_value = 0.95
    edge = _n(nt, 'ShaderNodeMapRange', loc=(-400, 1100), From_Min=0.0, From_Max=0.06, To_Min=0.0, To_Max=1.0)
    L.new(Builder.sock(raft, 'Distance', 'out'), edge.inputs['Value'])
    rc = _n(nt, 'ShaderNodeMath', loc=(-250, 950)); rc.operation = 'MULTIPLY'; L.new(rb.outputs[0], rc.inputs[0]); L.new(edge.outputs[0], rc.inputs[1])
    rmask = _n(nt, 'ShaderNodeMapRange', 'Raft Mask', (-100, 950), From_Min=0.0, From_Max=0.08, To_Min=0.0, To_Max=1.0)
    L.new(rc.outputs[0], rmask.inputs['Value'])
    geo = n.new('ShaderNodeNewGeometry'); geo.location = (-400, 1300)
    gz = _n(nt, 'ShaderNodeSeparateXYZ', loc=(-250, 1300), Vector=geo.outputs['True Normal'])
    top = _n(nt, 'ShaderNodeMath', loc=(-100, 1300)); top.operation = 'GREATER_THAN'; L.new(gz.outputs[2], top.inputs[0]); top.inputs[1].default_value = 0.4
    fm = _n(nt, 'ShaderNodeMath', 'Foam Factor', (100, 1100)); fm.operation = 'MULTIPLY'; L.new(rmask.outputs[0], fm.inputs[0]); L.new(top.outputs[0], fm.inputs[1])
    foam = n.new('ShaderNodeBsdfPrincipled'); foam.name = 'Salt Raft BSDF'; foam.location = (300, 700)
    fz = _n(nt, 'ShaderNodeTexNoise', loc=(0, 800), Vector=tc.outputs['Object'], Scale=120.0, Detail=3.0)
    P(nt, foam, Base_Color=(0.88, 0.89, 0.88, 1.0), Roughness=fz.outputs['Factor'], Subsurface_Weight=0.5, Subsurface_Radius=(0.02, 0.02, 0.025), Subsurface_Scale=0.02,
      Normal=bump.outputs['Normal'])
    mx = n.new('ShaderNodeMixShader'); mx.location = (650, 300); mx.name = 'Raft Mix'
    L.new(fm.outputs[0], mx.inputs[0]); L.new(bs.outputs[0], mx.inputs[1]); L.new(foam.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], out.inputs['Surface'])
    va = n.new('ShaderNodeVolumeAbsorption'); va.location = (300, -250); va.name = 'Brine Absorption'
    va.inputs['Color'].default_value = (0.3, 0.6, 0.56, 1.0); va.inputs['Density'].default_value = 0.3
    vs = n.new('ShaderNodeVolumeScatter'); vs.location = (300, -450); vs.name = 'Brine Silt'
    vs.inputs['Color'].default_value = (0.55, 0.85, 0.82, 1.0); vs.inputs['Density'].default_value = 0.03
    Builder.sock(vs, 'Anisotropy').default_value = 0.7
    add = n.new('ShaderNodeAddShader'); add.location = (600, -300)
    L.new(va.outputs[0], add.inputs[0]); L.new(vs.outputs[0], add.inputs[1])
    L.new(add.outputs[0], out.inputs['Volume'])
    m.use_raytrace_refraction = True
    return m


WALL_PALETTE = ((0.0, (0.06, 0.065, 0.075)), (0.42, (0.32, 0.22, 0.2)), (0.66, (0.3, 0.33, 0.37)), (1.0, (0.62, 0.63, 0.66)))
CRUST_PALETTE = ((0.0, (0.3, 0.31, 0.33)), (0.4, (0.66, 0.64, 0.62)), (0.7, (0.82, 0.83, 0.85)), (1.0, (0.92, 0.93, 0.95)))


def cavern_material(name='TW_CavernMat', palette=WALL_PALETTE, sparkle=0.955, sss=0.12, sss_radius=(0.06, 0.05, 0.05), veins=True, wet_top=0.75, strata_w=0.65, wet_prop='tw_wet_line_wall'):
    '''TIDE-REAL-01 암염 벽 — 여러 층 절차 재질:
    색 = 퇴적 줄무늬(Wave) × 결정 알갱이(Voronoi 칸마다 밝기 다름) × 때(노이즈) × 철분 띠(붉은 갈색) → 젖음으로 어두워짐
    젖음 = 수면(z 0) 가까이 · 물속은 다 젖음 + 위에서 흘러내린 젖은 줄(세로 Wave) → 거칠기 낮추고 코트(물막)
    요철 = 큰 결정면(Voronoi) + 중간 노이즈 + 잔 알갱이(세 층 범프) · 결정 반짝임 = 작은 칸 일부만 거울 코트
    빛나는 광맥(veins) = 퇴적 줄무늬 한 띠의 가장자리 일부가 엷은 청록 방출(세기 'Vein Glow'를 장마다 키프레임 — 미학 ASSUMPTION: 형광 광물).
    둔덕은 같은 짜임에 하얀 소금 껍질 색·더 많은 반짝임·더 강한 표면 아래 산란.'''
    m, nt, out = shader(name)
    n = nt.nodes
    L = nt.links
    bs = n.new('ShaderNodeBsdfPrincipled'); bs.name = 'Rock Salt BSDF'; bs.location = (700, 200)
    tc = n.new('ShaderNodeTexCoord'); tc.location = (-1800, 0)
    geo = n.new('ShaderNodeNewGeometry'); geo.location = (-1800, -400)
    wave = n.new('ShaderNodeTexWave'); wave.name = 'Strata'; wave.location = (-1300, 500); wave.bands_direction = 'Z'
    wave.inputs['Scale'].default_value = 0.42; wave.inputs['Distortion'].default_value = 16.0; wave.inputs['Detail'].default_value = 8.0; wave.inputs['Detail Scale'].default_value = 2.5
    wave.inputs['Detail Roughness'].default_value = 0.62
    L.new(tc.outputs['Object'], wave.inputs['Vector'])
    nz = n.new('ShaderNodeTexNoise'); nz.name = 'Grime'; nz.location = (-1300, 200); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 10.0
    nz.inputs['Roughness'].default_value = 0.62
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = n.new('ShaderNodeValToRGB'); ramp.name = 'Salt Colours'; ramp.location = (-800, 500)
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = palette[0][0], (*palette[0][1], 1.0)      # 젖은 어두운 띠
    els[1].position, els[1].color = palette[-1][0], (*palette[-1][1], 1.0)    # 흰 암염
    for pos_, col in palette[1:-1]:                                            # 철분 띠 · 회청 소금
        els.new(pos_).color = (*col, 1.0)
    mixf = n.new('ShaderNodeMath'); mixf.operation = 'MULTIPLY_ADD'; mixf.location = (-1100, 350)
    L.new(wave.outputs['Factor'], mixf.inputs[0]); mixf.inputs[1].default_value = strata_w; L.new(nz.outputs['Factor'], mixf.inputs[2])
    mixf2 = n.new('ShaderNodeMath'); mixf2.operation = 'MULTIPLY'; mixf2.location = (-1000, 400); mixf2.inputs[1].default_value = 0.62
    L.new(mixf.outputs[0], mixf2.inputs[0]); L.new(mixf2.outputs[0], ramp.inputs['Fac'])
    # 결정 알갱이: 칸마다 밝기·색이 조금씩(덩어리 암염의 결정 입자)
    grain = _n(nt, 'ShaderNodeTexVoronoi', 'Salt Grains', (-1300, -100), Vector=tc.outputs['Object'], Scale=22.0, Randomness=1.0)
    gsep = _n(nt, 'ShaderNodeSeparateColor', loc=(-1100, -100)); L.new(Builder.sock(grain, 'Color', 'out'), gsep.inputs[0])
    gval = _n(nt, 'ShaderNodeMapRange', 'Grain Brightness', (-900, -100), From_Min=0.0, From_Max=1.0, To_Min=0.72, To_Max=1.18)
    L.new(gsep.outputs[0], gval.inputs['Value'])
    alb = _n(nt, 'ShaderNodeMix', 'Grain Albedo', (-550, 450)); alb.data_type = 'RGBA'; alb.blend_type = 'MULTIPLY'
    Builder.sock(alb, 'Factor').default_value = 1.0
    L.new(ramp.outputs['Color'], Builder.sock(alb, 'A'))
    gc = _n(nt, 'ShaderNodeCombineColor', loc=(-700, -100)); L.new(gval.outputs[0], gc.inputs[0]); L.new(gval.outputs[0], gc.inputs[1]); L.new(gval.outputs[0], gc.inputs[2])
    L.new(gc.outputs[0], Builder.sock(alb, 'B'))
    # 젖음: 높이(세계 z)가 수면 0에 가까울수록 + 흘러내린 세로 줄
    gpos = _n(nt, 'ShaderNodeSeparateXYZ', loc=(-1600, -400), Vector=geo.outputs['Position'])
    wetz = _n(nt, 'ShaderNodeMapRange', 'Wet Line', (-1350, -400), From_Min=wet_top, From_Max=0.02, To_Min=0.0, To_Max=1.0)
    # TIDE-SKILLS-01: 젖은 선 높이는 물체 속성(Cavern[wet_prop] — 시간 키)에서 읽음(Attribute OBJECT). 재질 자체에 키를 두면 사이드카 tracks가
    # 프레임마다 이 큰 재질을 다시 읽어 64프레임 조각이 0.4 → 12.5 s로 느려졌음(재어 봄) — 물체 속성 키는 그 값만 따라감. 속성이 없으면 wet_top.
    wla = n.new('ShaderNodeAttribute'); wla.name = wla.label = 'Wet Line Height'; wla.attribute_type = 'OBJECT'; wla.attribute_name = wet_prop; wla.location = (-1600, -250)
    L.new(wla.outputs['Fac'], wetz.inputs['From Min'])
    L.new(gpos.outputs[2], wetz.inputs['Value'])
    drip = _n(nt, 'ShaderNodeTexWave', 'Drip Streaks', (-1350, -650), Vector=tc.outputs['Object'], Scale=1.6, Distortion=3.0, Detail=4.0)
    drip.bands_direction = 'X'; drip.wave_profile = 'SIN'
    dsc = _n(nt, 'ShaderNodeMapping', loc=(-1550, -700)); L.new(tc.outputs['Object'], dsc.inputs['Vector']); dsc.inputs['Scale'].default_value = (6.0, 6.0, 0.4)
    L.new(dsc.outputs[0], drip.inputs['Vector'])
    dm = _n(nt, 'ShaderNodeMapRange', 'Drip Mask', (-1100, -650), From_Min=0.82, From_Max=1.0, To_Min=0.0, To_Max=0.75)
    L.new(drip.outputs['Factor'], dm.inputs['Value'])
    # TIDE-SALT-01 흘러내린 줄은 가파른 면에만(물은 선 벽을 타고 흘러내림 — 둥근 둔덕 윗면·바닥·천장 같은 누운 면에는 세로 줄이 생기지 않음).
    # PC P42 둔덕 아래쪽 '약한 세로 결' = 누운 둔덕 껍질에 X 방향 줄(3.3 cm)이 화면 ~6 화소 주기로 남은 것(VM 재현 — 줄 끄면 사라짐 · 되접힘 아님).
    # 'Drip Slope': |법선 z|(0 = 선 벽 · 1 = 누운 면) → 1..0 · 실시간 층이 같은 값을 읽음(blender_rt.surface_layers dripSlope).
    nsep = _n(nt, 'ShaderNodeSeparateXYZ', loc=(-1350, -850), Vector=geo.outputs['Normal'])
    nab = _n(nt, 'ShaderNodeMath', loc=(-1200, -850)); nab.operation = 'ABSOLUTE'; L.new(nsep.outputs[2], nab.inputs[0])
    dsl = _n(nt, 'ShaderNodeMapRange', 'Drip Slope', (-1100, -850), From_Min=0.3, From_Max=0.6, To_Min=1.0, To_Max=0.0)
    L.new(nab.outputs[0], dsl.inputs['Value'])
    dms = _n(nt, 'ShaderNodeMath', 'Drip On Slope', (-950, -700)); dms.operation = 'MULTIPLY'; L.new(dm.outputs[0], dms.inputs[0]); L.new(dsl.outputs[0], dms.inputs[1])
    wet = _n(nt, 'ShaderNodeMath', 'Wetness', (-900, -500)); wet.operation = 'MAXIMUM'; wet.use_clamp = True
    L.new(wetz.outputs[0], wet.inputs[0]); L.new(dms.outputs[0], wet.inputs[1])
    dark = _n(nt, 'ShaderNodeMapRange', 'Wet Darkness', (-700, -500), From_Min=0.0, From_Max=1.0, To_Min=1.0, To_Max=0.42)  # 이름: 실시간 층(TIDE-SKILLS2-01)이 읽음
    L.new(wet.outputs[0], dark.inputs['Value'])
    wcol = _n(nt, 'ShaderNodeMix', 'Wet Darken', (-300, 450)); wcol.data_type = 'RGBA'; wcol.blend_type = 'MULTIPLY'
    Builder.sock(wcol, 'Factor').default_value = 1.0
    L.new(Builder.sock(alb, 'Result', 'out'), Builder.sock(wcol, 'A'))
    dc = _n(nt, 'ShaderNodeCombineColor', loc=(-500, -500)); L.new(dark.outputs[0], dc.inputs[0]); L.new(dark.outputs[0], dc.inputs[1]); L.new(dark.outputs[0], dc.inputs[2])
    L.new(dc.outputs[0], Builder.sock(wcol, 'B'))
    # 결정 반짝임: 아주 작은 Voronoi 칸 중 일부만 거울처럼(면이 빛을 받으면 반짝)
    vor = n.new('ShaderNodeTexVoronoi'); vor.name = 'Sparkle Cells'; vor.location = (-1300, -950); vor.inputs['Scale'].default_value = 140.0
    L.new(tc.outputs['Object'], vor.inputs['Vector'])
    sepc = n.new('ShaderNodeSeparateColor'); sepc.location = (-1100, -950)
    L.new(Builder.sock(vor, 'Color', 'out'), sepc.inputs[0])
    spark = n.new('ShaderNodeMath'); spark.name = 'Sparkle Mask'; spark.operation = 'GREATER_THAN'; spark.location = (-900, -950)
    L.new(sepc.outputs[0], spark.inputs[0]); spark.inputs[1].default_value = sparkle
    rr = n.new('ShaderNodeMapRange'); rr.location = (-900, -750); rr.inputs['To Min'].default_value = 0.42; rr.inputs['To Max'].default_value = 0.85
    L.new(nz.outputs['Factor'], rr.inputs['Value'])
    wr = _n(nt, 'ShaderNodeMix', 'Wet Roughness', (-500, -750)); wr.data_type = 'FLOAT'
    L.new(wet.outputs[0], Builder.sock(wr, 'Factor')); L.new(rr.outputs[0], Builder.sock(wr, 'A')); Builder.sock(wr, 'B').default_value = 0.12
    rmix = n.new('ShaderNodeMix'); rmix.name = 'Sparkle Roughness'; rmix.location = (-300, -850)
    L.new(spark.outputs[0], Builder.sock(rmix, 'Factor')); L.new(Builder.sock(wr, 'Result', 'out'), Builder.sock(rmix, 'A')); Builder.sock(rmix, 'B').default_value = 0.03
    coat = _n(nt, 'ShaderNodeMath', 'Water Film', (-300, -1050)); coat.operation = 'MAXIMUM'; L.new(spark.outputs[0], coat.inputs[0])
    wc = _n(nt, 'ShaderNodeMath', 'Wet Coat', (-500, -1050)); wc.operation = 'MULTIPLY'; L.new(wet.outputs[0], wc.inputs[0]); wc.inputs[1].default_value = 0.8
    L.new(wc.outputs[0], coat.inputs[1])
    # 요철(범프) 세 층: 큰 결정면 Voronoi + 중간 노이즈 + 잔 알갱이
    fac = n.new('ShaderNodeTexVoronoi'); fac.location = (-1300, -1300); fac.inputs['Scale'].default_value = 9.0
    L.new(tc.outputs['Object'], fac.inputs['Vector'])
    fine = _n(nt, 'ShaderNodeTexNoise', 'Fine Grain', (-1300, -1550), Vector=tc.outputs['Object'], Scale=85.0, Detail=4.0, Roughness=0.7)
    hb = n.new('ShaderNodeMath'); hb.operation = 'MULTIPLY_ADD'; hb.location = (-1000, -1300)
    L.new(Builder.sock(fac, 'Distance', 'out'), hb.inputs[0]); hb.inputs[1].default_value = 0.6; L.new(nz.outputs['Factor'], hb.inputs[2])
    hg = _n(nt, 'ShaderNodeMath', loc=(-850, -1300)); hg.operation = 'MULTIPLY_ADD'
    L.new(Builder.sock(grain, 'Distance', 'out'), hg.inputs[0]); hg.inputs[1].default_value = 0.25; L.new(hb.outputs[0], hg.inputs[2])
    bump = n.new('ShaderNodeBump'); bump.location = (-550, -1300); bump.inputs['Strength'].default_value = 0.5; bump.inputs['Distance'].default_value = 0.05
    L.new(hg.outputs[0], bump.inputs['Height'])
    bump2 = _n(nt, 'ShaderNodeBump', 'Grain Bump', (-300, -1450), Strength=0.25, Distance=0.004, Height=fine.outputs['Factor'], Normal=bump.outputs['Normal'])
    # 실제 변위(Cycles·EEVEE): 큰 결정면 + 줄무늬 높이 → 메시 꼭짓점을 움직임(+ 나머지는 범프)
    disp = _n(nt, 'ShaderNodeDisplacement', 'Rock Displacement', (700, -400), Height=hb.outputs[0], Midlevel=0.5, Scale=0.035)
    L.new(disp.outputs[0], out.inputs['Displacement'])
    m.displacement_method = 'BOTH'
    emis_col = (0.0, 0.0, 0.0, 1.0)
    vein_strength = None
    if veins:
        # 광맥은 퇴적층을 따라(줄무늬 Wave의 한 띠 가장자리) — 첫 판(Voronoi 경계)은 벌레·번개처럼 보였음(렌더에서 봄)
        vl = _n(nt, 'ShaderNodeMapRange', 'Vein Line', (-1050, 900), From_Min=0.955, From_Max=0.99, To_Min=0.0, To_Max=1.0)
        L.new(wave.outputs['Factor'], vl.inputs['Value'])
        vext = _n(nt, 'ShaderNodeTexNoise', 'Vein Extent', (-1300, 1150), Vector=tc.outputs['Object'], Scale=0.9, Detail=3.0)
        ve = _n(nt, 'ShaderNodeMapRange', loc=(-1050, 1150), From_Min=0.52, From_Max=0.66, To_Min=0.0, To_Max=1.0)
        L.new(vext.outputs['Factor'], ve.inputs['Value'])
        vm = _n(nt, 'ShaderNodeMath', loc=(-850, 1000)); vm.operation = 'MULTIPLY'; L.new(vl.outputs[0], vm.inputs[0]); L.new(ve.outputs[0], vm.inputs[1])
        vs_ = n.new('ShaderNodeValue'); vs_.name = 'Vein Glow'; vs_.label = 'Vein Glow'; vs_.location = (-850, 1200); vs_.outputs[0].default_value = 0.0
        vst = _n(nt, 'ShaderNodeMath', loc=(-650, 1000)); vst.operation = 'MULTIPLY'; L.new(vm.outputs[0], vst.inputs[0]); L.new(vs_.outputs[0], vst.inputs[1])
        vein_strength = vst.outputs[0]
        emis_col = (0.25, 0.95, 1.0, 1.0)
    # TIDE-SKILLS-01 소금꽃(efflorescence)·틈 때(blender-texturing '닳음·때는 곡률 가리개로' · pbr '거칠기가 사실감을 쥔다'):
    # GN 점 속성 tw_convex(+ 능선 · − 틈) → 마른 능선에 흰 가루 소금(거칠기 큼) · 오목 틈은 어둡게. 젖은 곳에는 소금꽃이 없음(녹음).
    # 'Salt Bloom'(물체 속성 Cavern['tw_salt_bloom'] — Attribute OBJECT)은 시간 키(ART-TIME-01): 범람(장 III) 뒤 물이 빠지며 마른 벽에 소금꽃이 피어남(장 IV).
    cva = n.new('ShaderNodeAttribute'); cva.name = 'Convexity'; cva.attribute_name = 'tw_convex'; cva.attribute_type = 'GEOMETRY'; cva.location = (-1100, 1300)
    ridge = _n(nt, 'ShaderNodeMapRange', 'Ridge Mask', (-850, 1300), From_Min=0.12, From_Max=0.7, To_Min=0.0, To_Max=1.0)
    L.new(cva.outputs['Fac'], ridge.inputs['Value'])
    crev = _n(nt, 'ShaderNodeMapRange', 'Crevice Darken', (-850, 1050), From_Min=-0.8, From_Max=-0.08, To_Min=0.55, To_Max=1.0)
    L.new(cva.outputs['Fac'], crev.inputs['Value'])
    bloom_v = n.new('ShaderNodeAttribute'); bloom_v.name = bloom_v.label = 'Salt Bloom'; bloom_v.attribute_type = 'OBJECT'; bloom_v.attribute_name = 'tw_salt_bloom'; bloom_v.location = (-850, 1500)
    dry = _n(nt, 'ShaderNodeMath', loc=(-650, 1150)); dry.operation = 'SUBTRACT'; dry.use_clamp = True; dry.inputs[0].default_value = 1.0; L.new(wet.outputs[0], dry.inputs[1])
    # TIDE-SALT-01(PC P42 '흰 구름 덩어리처럼 크고 대비가 셈'): 소금꽃 = 실제 염류 피복(efflorescence)처럼 — 능선·틈 가장자리(볼록 점 속성)가 '피는 자리(Bloom Cover)'를
    # 정하고, 그 안에서 여러 옥타브 잔 잡음('Bloom Crust' — 바탕 크기 ~3 cm · 6옥타브 ~0.5 mm까지)이 문턱('Bloom Crust Mask')을 넘는 곳만 작은 결정 덩이로 맺힘.
    # 덮임이 클수록 문턱이 내려가 덩이가 늘고 이어짐(Bloom Spread) — 시간 키 tw_salt_bloom이 오르면 능선에서 바깥으로 번짐(ART-TIME-01) · 덮임 1에서도 덩이 몫 ~½.
    # 덩이 사이는 엷은 회백 막('Bloom Film') · 덩이는 반투명('Bloom Opacity' — 밑 암염이 비침) · 젖은 쪽 소금은 물을 먹어 어둡게('Damp Salt').
    # 이름 붙은 노드 값은 실시간 층(blender_rt.surface_layers crust)이 그대로 읽음.
    rup = _n(nt, 'ShaderNodeMapRange', 'Crevice Rim Up', (-1100, 1700), From_Min=-0.5, From_Max=-0.22, To_Min=0.0, To_Max=1.0)
    rdn = _n(nt, 'ShaderNodeMapRange', 'Crevice Rim Down', (-1100, 1550), From_Min=-0.22, From_Max=0.0, To_Min=1.0, To_Max=0.0)
    L.new(cva.outputs['Fac'], rup.inputs['Value']); L.new(cva.outputs['Fac'], rdn.inputs['Value'])
    rim = _n(nt, 'ShaderNodeMath', loc=(-900, 1650)); rim.operation = 'MULTIPLY'; L.new(rup.outputs[0], rim.inputs[0]); L.new(rdn.outputs[0], rim.inputs[1])
    rimw = _n(nt, 'ShaderNodeMath', 'Rim Weight', (-750, 1650)); rimw.operation = 'MULTIPLY'; L.new(rim.outputs[0], rimw.inputs[0]); rimw.inputs[1].default_value = 0.6
    site = _n(nt, 'ShaderNodeMath', loc=(-650, 1450)); site.operation = 'MAXIMUM'; L.new(ridge.outputs[0], site.inputs[0]); L.new(rimw.outputs[0], site.inputs[1])
    bf = _n(nt, 'ShaderNodeMath', loc=(-650, 1350)); bf.operation = 'MULTIPLY'; L.new(site.outputs[0], bf.inputs[0]); L.new(bloom_v.outputs['Fac'], bf.inputs[1])
    cover = _n(nt, 'ShaderNodeMath', 'Bloom Cover', (-450, 1450)); cover.operation = 'MULTIPLY'; cover.use_clamp = True; L.new(bf.outputs[0], cover.inputs[0]); L.new(dry.outputs[0], cover.inputs[1])
    crust_nz = _n(nt, 'ShaderNodeTexNoise', 'Bloom Crust', (-650, 1850), Vector=tc.outputs['Object'], Scale=18.0, Detail=6.0, Roughness=0.62)
    spread = _n(nt, 'ShaderNodeMath', 'Bloom Spread', (-450, 1700)); spread.operation = 'MULTIPLY_ADD'
    L.new(cover.outputs[0], spread.inputs[0]); spread.inputs[1].default_value = 0.42; L.new(crust_nz.outputs['Factor'], spread.inputs[2])
    cmask = _n(nt, 'ShaderNodeMapRange', 'Bloom Crust Mask', (-300, 1700), From_Min=0.75, From_Max=0.77, To_Min=0.0, To_Max=1.0)
    cmask.interpolation_type = 'SMOOTHSTEP'; L.new(spread.outputs[0], cmask.inputs['Value'])
    bop = _n(nt, 'ShaderNodeMath', 'Bloom Opacity', (-150, 1700)); bop.operation = 'MULTIPLY'; L.new(cmask.outputs[0], bop.inputs[0]); bop.inputs[1].default_value = 0.78
    bfilm = _n(nt, 'ShaderNodeMath', 'Bloom Film', (-300, 1500)); bfilm.operation = 'MULTIPLY'; L.new(cover.outputs[0], bfilm.inputs[0]); bfilm.inputs[1].default_value = 0.15
    bf2 = _n(nt, 'ShaderNodeMath', 'Bloom Amount', (-150, 1500)); bf2.operation = 'ADD'; bf2.use_clamp = True; L.new(bop.outputs[0], bf2.inputs[0]); L.new(bfilm.outputs[0], bf2.inputs[1])
    damp = _n(nt, 'ShaderNodeMapRange', 'Damp Salt', (-100, 900), From_Min=0.0, From_Max=1.0, To_Min=1.0, To_Max=0.5)
    L.new(wet.outputs[0], damp.inputs['Value'])
    cdk = _n(nt, 'ShaderNodeMix', 'Crevice Grime', (-100, 650)); cdk.data_type = 'RGBA'; cdk.blend_type = 'MULTIPLY'
    Builder.sock(cdk, 'Factor').default_value = 1.0
    L.new(Builder.sock(wcol, 'Result', 'out'), Builder.sock(cdk, 'A'))
    cdc = _n(nt, 'ShaderNodeCombineColor', loc=(-300, 1050)); [L.new(crev.outputs[0], cdc.inputs[k]) for k in range(3)]
    L.new(cdc.outputs[0], Builder.sock(cdk, 'B'))
    bmix = _n(nt, 'ShaderNodeMix', 'Salt Bloom Mix', (150, 650)); bmix.data_type = 'RGBA'
    L.new(bf2.outputs[0], Builder.sock(bmix, 'Factor')); L.new(Builder.sock(cdk, 'Result', 'out'), Builder.sock(bmix, 'A'))
    # TIDE-SALT-01: 회백(선형 0.58 ≈ sRGB 0.79 — 예전 0.84 ≈ sRGB 0.93은 눈처럼 흼 · pbr 값 표: 마른 소금 피복은 눈보다 어둡고 밑 바위 색이 섞임) × 'Damp Salt'(젖은 쪽 어둡게)
    bcol = _n(nt, 'ShaderNodeMix', 'Salt Bloom Colour', (0, 750)); bcol.data_type = 'RGBA'; bcol.blend_type = 'MULTIPLY'
    Builder.sock(bcol, 'Factor').default_value = 1.0
    Builder.sock(bcol, 'A').default_value = (0.58, 0.59, 0.58, 1.0)
    dcc = _n(nt, 'ShaderNodeCombineColor', loc=(-100, 750)); [L.new(damp.outputs[0], dcc.inputs[k]) for k in range(3)]
    L.new(dcc.outputs[0], Builder.sock(bcol, 'B'))
    L.new(Builder.sock(bcol, 'Result', 'out'), Builder.sock(bmix, 'B'))
    brr = _n(nt, 'ShaderNodeMix', 'Bloom Roughness', (150, -850)); brr.data_type = 'FLOAT'
    L.new(bf2.outputs[0], Builder.sock(brr, 'Factor')); L.new(Builder.sock(rmix, 'Result', 'out'), Builder.sock(brr, 'A')); Builder.sock(brr, 'B').default_value = 0.78
    P(nt, bs, Base_Color=Builder.sock(bmix, 'Result', 'out'), Roughness=Builder.sock(brr, 'Result', 'out'), Subsurface_Weight=sss,
      Subsurface_Radius=sss_radius, Subsurface_Scale=0.08, Specular_IOR_Level=0.55, Coat_Weight=coat.outputs[0], Coat_Roughness=0.03,
      Normal=bump2.outputs['Normal'], Emission_Color=emis_col, Emission_Strength=vein_strength if vein_strength is not None else 0.0)
    L.new(bs.outputs[0], out.inputs['Surface'])
    return m


def halite_material():
    '''수면 띠·둔덕에 맺힌 작은 정육면체 암염 결정(GN이 흩뿌림) — 반투명 · 표면 아래 산란 · 젖으면 맑아짐.'''
    m, nt, out = shader('TW_HaliteMat')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); bs.name = 'Halite BSDF'; bs.location = (300, 0)
    tc = nt.nodes.new('ShaderNodeTexCoord'); tc.location = (-600, 0)
    nz = _n(nt, 'ShaderNodeTexNoise', loc=(-300, 0), Vector=tc.outputs['Object'], Scale=60.0, Detail=3.0)
    rr = _n(nt, 'ShaderNodeMapRange', loc=(-100, 0), From_Min=0.3, From_Max=0.7, To_Min=0.05, To_Max=0.35)
    nt.links.new(nz.outputs['Factor'], rr.inputs['Value'])
    P(nt, bs, Base_Color=(0.93, 0.93, 0.92, 1.0), Roughness=rr.outputs[0], IOR=1.544, Transmission_Weight=0.55, Subsurface_Weight=0.4,
      Subsurface_Radius=(0.01, 0.012, 0.014), Subsurface_Scale=0.01)
    nt.links.new(bs.outputs[0], out.inputs['Surface'])
    return m


def mist_material():
    '''TIDE-REAL-01: 동굴 안개 — 수면 위에 낮게 깔리고(높이로 옅어짐) 노이즈로 뭉친 이방성 체적. 전체 세기 'Mist Density'는 장마다 키(장 III 범람이 가장 짙음).
    처음 판은 고른 0.011이라 장면 전체가 우윳빛으로 덮였음(렌더에서 봄) → 바탕을 낮추고 물 위 층에 모음.'''
    m, nt, out = shader('TW_MistMat')
    n = nt.nodes
    L = nt.links
    pv = n.new('ShaderNodeVolumePrincipled'); pv.name = 'Cave Mist'; pv.location = (500, 0)
    geo = n.new('ShaderNodeNewGeometry'); geo.location = (-900, 0)
    sz = _n(nt, 'ShaderNodeSeparateXYZ', loc=(-700, 0), Vector=geo.outputs['Position'])
    lay = _n(nt, 'ShaderNodeMapRange', 'Mist Layer', (-500, 0), From_Min=1.6, From_Max=0.05, To_Min=0.12, To_Max=1.0)
    L.new(sz.outputs[2], lay.inputs['Value'])
    nz = _n(nt, 'ShaderNodeTexNoise', 'Mist Billows', (-700, -250), Vector=geo.outputs['Position'], Scale=0.7, Detail=4.0, Roughness=0.55)
    nb = _n(nt, 'ShaderNodeMapRange', loc=(-500, -250), From_Min=0.38, From_Max=0.7, To_Min=0.15, To_Max=1.4)
    L.new(nz.outputs['Factor'], nb.inputs['Value'])
    md = n.new('ShaderNodeValue'); md.name = 'Mist Density'; md.label = 'Mist Density'; md.location = (-500, 250); md.outputs[0].default_value = 0.006
    d1 = _n(nt, 'ShaderNodeMath', loc=(-250, 0)); d1.operation = 'MULTIPLY'; L.new(lay.outputs[0], d1.inputs[0]); L.new(nb.outputs[0], d1.inputs[1])
    d2 = _n(nt, 'ShaderNodeMath', loc=(0, 0)); d2.operation = 'MULTIPLY'; L.new(d1.outputs[0], d2.inputs[0]); L.new(md.outputs[0], d2.inputs[1])
    P(nt, pv, Color=(0.74, 0.86, 0.92, 1.0), Density=d2.outputs[0], Anisotropy=0.7)
    m.cycles.volume_step_rate = 3.0  # 안개는 부드러워 큰 걸음으로 충분(렌더 시간)
    L.new(pv.outputs[0], out.inputs['Volume'])
    return m


# ---------------------------------------------------------------- TIDE-SKILLS-01 결정 파편 묶음(cell_fracture 확장 → 없으면 같은 보로노이 칸 자르기)
SHARD_SEEDS = 14


def _prism_bmesh(bm):
    import bmesh
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.42, radius2=0.42, depth=1.6)
    top = [v for v in bm.verts if v.co.z > 0.7]
    apex = bm.verts.new((0.0, 0.0, 1.2))
    bm.verts.ensure_lookup_table()
    cap = [f for f in bm.faces if all(v in top for v in f.verts)]
    for f in cap:  # 위 뚜껑을 피라미드 끝면으로
        ring = list(f.verts)
        bm.faces.remove(f)
        for a, b in zip(ring, ring[1:] + ring[:1]):
            bm.faces.new((a, b, apex))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def _seed_points(rng):
    from mathutils import Vector
    pts = []
    while len(pts) < SHARD_SEEDS:
        p = Vector((rng.uniform(-0.42, 0.42), rng.uniform(-0.42, 0.42), rng.uniform(-0.8, 1.1)))
        if p.xy.length < 0.4:
            pts.append(p)
    return pts


def _cells_bmesh(pts):
    """보로노이 칸 = 씨앗 i 쪽 반공간들의 교집합으로 기둥을 자름(cell_fracture와 같은 원리 · bisect_plane + 구멍 메움)."""
    import bmesh
    from mathutils import Vector
    cells = []
    for i, si in enumerate(pts):
        bm = bmesh.new()
        _prism_bmesh(bm)
        for j, sj in enumerate(pts):
            if i == j:
                continue
            nrm = (sj - si).normalized()
            mid = (si + sj) * 0.5
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=mid, plane_no=nrm, clear_outer=True)
            cut = [e for e in res['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if cut:
                bmesh.ops.holes_fill(bm, edges=cut, sides=0)
            if not bm.faces:
                break
        if len(bm.faces) >= 4:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            cells.append(bm)
        else:
            bm.free()
    return cells


def _cells_fracture_addon(pts):
    """확장 cell_fracture(object.add_fracture_cell_objects)로 같은 기둥을 같은 씨앗(점)으로 깸 — 성공하면 조각 bmesh 목록."""
    import bmesh
    src_me = bpy.data.meshes.new('TW_ShardSource')
    bm = bmesh.new(); _prism_bmesh(bm)
    for p in pts:
        bm.verts.new(p)  # 떨어진 점 = 씨앗(source VERT_OWN은 메시 점을 씨앗으로 씀 — 기둥 꼭짓점 12개도 씨앗이 됨)
    bm.to_mesh(src_me); bm.free()
    src = bpy.data.objects.new('TW_ShardSource', src_me); scene.collection.objects.link(src)
    before = set(bpy.data.objects)
    try:
        with bpy.context.temp_override(object=src, active_object=src, selected_objects=[src], selected_editable_objects=[src]):
            r = bpy.ops.object.add_fracture_cell_objects(source={'VERT_OWN'}, source_limit=SHARD_SEEDS + 13, source_noise=0.0, use_smooth_faces=False,
                                                       use_sharp_edges=True, margin=0.002, use_recenter=True, use_remove_original=False, recursion=0)
    finally:
        made = [o for o in bpy.data.objects if o not in before]
    cells = []
    if 'FINISHED' in r:
        for o in made:
            if o.type == 'MESH' and len(o.data.polygons) >= 4:
                b = bmesh.new(); b.from_mesh(o.data); b.transform(o.matrix_world)
                cells.append(b)
    for o in made + [src]:
        me = o.data if o.type == 'MESH' else None
        bpy.data.objects.remove(o)
        if me is not None and me.users == 0:
            bpy.data.meshes.remove(me)
    return cells, r


def shard_kit(me):
    """파편 묶음을 me에 씀: 조각마다 가운데를 원점에 두고 크기 1로(GN이 크기·자리·방향을 정함). 쓴 길을 TOOL_LOG에 적음."""
    import bmesh
    import random
    rng = random.Random(1709)
    pts = _seed_points(rng)
    cells, how = [], 'bmesh 보로노이 칸 자르기(확장 cell_fracture 없음)'
    if ADDON_OPS.get('fracture'):
        try:
            cells, r = _cells_fracture_addon(pts)
            how = 'cell_fracture 확장(%s · 조각 %d)' % (sorted(r), len(cells))
        except Exception as e:  # noqa: BLE001 - 확장 판·맥락이 달라 실패하면 같은 원리의 기본 연산으로
            cells, how = [], 'cell_fracture 실패(%s) → bmesh 보로노이 칸 자르기' % e
        if not cells:
            how += ' · 조각 없음 → bmesh'
    if not cells:
        cells = _cells_bmesh(pts)
    out = bmesh.new()
    for c in cells:
        vs = list(c.verts)
        cen = sum((v.co for v in vs[1:]), vs[0].co.copy()) / len(vs)
        ext = max((v.co - cen).length for v in vs) or 1.0
        tmp = bpy.data.meshes.new('tmp')
        for v in c.verts:
            v.co = (v.co - cen) / ext
        c.to_mesh(tmp); c.free()
        out.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
    out.to_mesh(me); out.free()
    TOOL_LOG.append('결정 파편: %s → %d조각 · 꼭짓점 %d' % (how, len(cells), len(me.vertices)))
    print('TW tools:', TOOL_LOG[-1])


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


cg, c_sm, c_fsm, c_ism = build_crystal_group()
bg, b_sm = build_brine_group()
vg, v_sm, v_msm, v_hsm, v_shm = build_cavern_group()
crystal, cmod = gn_object('Crystal', cg, crystal_material(), c_sm)
fracture_mat, inclusion_mat = fracture_material(), inclusion_material()
crystal.data.materials.append(fracture_mat); crystal.data.materials.append(inclusion_mat)
c_fsm.inputs['Material'].default_value = fracture_mat
c_ism.inputs['Material'].default_value = inclusion_mat
brine, bmod = gn_object('Brine', bg, brine_material(), b_sm)
sol = brine.modifiers.new('Solidify', 'SOLIDIFY'); sol.thickness = 2.6; sol.offset = -1.0; sol.use_even_offset = True
brine.visible_shadow = False  # 수면 아래 커스틱 빛이 수면을 지나 벽·결정에 닿게(굴절 커스틱을 빛 노드 무늬로 대신 — ASSUMPTION)
cavern, vmod = gn_object('Cavern', vg, cavern_material(veins=False), v_sm)  # 광맥 빛은 뺌: 줄무늬 띠 가장자리 선이 번개·벌레처럼 보여 실사를 깸(장 III 640×360 렌더에서 두 판 모두 봄) — veins=True로 다시 켤 수 있음
crust = cavern_material('TW_SaltCrustMat', CRUST_PALETTE, 0.9, 0.3, (0.04, 0.055, 0.07), veins=False, wet_top=0.12, strata_w=0.12, wet_prop='tw_wet_line_crust')  # 둔덕 윗면은 마른 흰 껍질
cavern.data.materials.append(crust)
v_msm.inputs['Material'].default_value = crust
halite = halite_material()
cavern.data.materials.append(halite)
v_hsm.inputs['Material'].default_value = halite
cavern.data.materials.append(bpy.data.materials['TW_CrystalMat'])  # TIDE-SKILLS-01 떨어진 파편 = 결정 재질
v_shm.inputs['Material'].default_value = bpy.data.materials['TW_CrystalMat']
shard_kit(cavern.data)
mist_me = bpy.data.meshes.new('Mist')
import bmesh  # noqa: E402
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(mist_me); bm.free()
mist = bpy.data.objects.new('Mist', mist_me); scene.collection.objects.link(mist)
mist.scale = (14.0, 12.0, 3.4); mist.location = (0.0, 0.0, 1.72)  # TIDE-REAL-01: 수면(0) 위만 — 물속 볼륨과 겹치지 않게(겹침은 렌더가 느림)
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
# TIDE-SKILLS-01(blender-lighting-lookdev '반사하는 물체는 빛이 아니라 반사를 빚는다 — 길쭉한 띠 빛'): 림을 1.2 m 정사각 → 0.3 × 2.6 m 띠로(같은 W).
# 결정 기둥 면에 세로로 긴 반사 띠가 서고 모서리마다 끊겨 면 구분이 살아남(정사각 빛은 둥근 점 반사).
rim, rim_d = light('RimLight', 'AREA', (-2.2, 3.4, 3.1), (math.radians(-58), 0.0, math.radians(-148)), (0.55, 0.72, 1.0), 260.0, shape='RECTANGLE', size=0.3, size_y=2.6)
core, core_d = light('CoreGlow', 'POINT', (0.0, 0.0, 0.5), (0, 0, 0), (1.0, 0.82, 0.62), 12.0, shadow_soft_size=0.7)
core.visible_transmission = False
# TIDE-SKILLS2-01(blender-lighting-lookdev — 안개 낀 실내는 위에서 내리는 좁은 빛이 안개 속 빛줄기(god ray)를 만들고, 바닥·둔덕에 밝은 웅덩이 → 동굴이
# '어둡고 평평'(PC P40)하던 것에 깊이와 방향이 생김): 천장 틈에서 둔덕 쪽으로 내리는 좁은 스폿. 실제 와트 · 노출로 전체를 조절(스킬 '빛은 물리적으로, 그림은 노출로').
# 빛줄기 세기는 Mist 'Mist Density' 키를 따라 장 III(범람 — 안개가 가장 짙음)에서 가장 굵음. 실시간 화면은 이 빛의 그림자 지도로 같은 빛살을 그림(안개 광선 걸음).
import mathutils  # noqa: E402
_sh_loc, _sh_aim = mathutils.Vector((0.4, 0.5, 4.3)), mathutils.Vector((-0.7, 2.3, 0.3))  # 둔덕 뒤 벽 쪽으로 — 결정 뒤에 밝은 벽·안개 빛살(앞 둔덕을 덮어 밝히면 평평한 회색 판이 됨: 첫 판 160×90 대조)
shaft, shaft_d = light('ShaftLight', 'SPOT', tuple(_sh_loc), tuple((_sh_aim - _sh_loc).to_track_quat('-Z', 'Y').to_euler()), (0.8, 0.9, 1.0), 900.0,
                       spot_size=math.radians(24), spot_blend=0.45, shadow_soft_size=0.12)  # 결정을 굴절해 지나는 눈길에 빛 공이 하얀 점으로 비침(장 II 렌더에서 봄) — 결정 속 조명은 그대로
LIGHT_KEYS = {
    'CausticDown': ((CHAPTER_FRAMES[0], 0.0), (CHAPTER_FRAMES[1] - 80, 0.0), (CHAPTER_FRAMES[1], 300.0), (CHAPTER_FRAMES[2], 900.0), (3300, 1600.0), (CHAPTER_FRAMES[3], 700.0), (END_FRAME, 0.0)),
    'CausticSpot': ((CHAPTER_FRAMES[0], 110.0), (CHAPTER_FRAMES[1] - 80, 140.0), (CHAPTER_FRAMES[1], 2000.0), (CHAPTER_FRAMES[2], 3200.0), (3300, 4200.0), (CHAPTER_FRAMES[3], 2200.0), (END_FRAME, 0.0)),
    'PoolGlow': ((CHAPTER_FRAMES[0], 8.0), (CHAPTER_FRAMES[1] - 80, 10.0), (CHAPTER_FRAMES[1], 220.0), (CHAPTER_FRAMES[2], 420.0), (CHAPTER_FRAMES[3], 120.0), (4400, 40.0), (END_FRAME, 0.0)),
    'RimLight': ((CHAPTER_FRAMES[0], 12.0), (CHAPTER_FRAMES[1] - 80, 16.0), (CHAPTER_FRAMES[1], 220.0), (CHAPTER_FRAMES[2], 380.0), (CHAPTER_FRAMES[3], 160.0), (END_FRAME, 4.0)),
    'ShaftLight': ((CHAPTER_FRAMES[0], 260.0), (CHAPTER_FRAMES[1] - 80, 320.0), (CHAPTER_FRAMES[1], 600.0), (CHAPTER_FRAMES[2], 900.0), (3040, 1300.0), (CHAPTER_FRAMES[3], 800.0), (4400, 600.0), (END_FRAME, 200.0)),
    'CoreGlow': ((CHAPTER_FRAMES[0], 1.5), (CHAPTER_FRAMES[1] - 80, 3.0), (CHAPTER_FRAMES[1], 12.0), (CHAPTER_FRAMES[2], 22.0), (3040, 8.0), (CHAPTER_FRAMES[3], 14.0), (END_FRAME, 0.0)),
}
for nm, keys in LIGHT_KEYS.items():
    ld = bpy.data.lights[nm]
    for f, v in keys:
        ld.energy = v
        ld.keyframe_insert('energy', frame=f)

# 재질 값 키(시간에 따라): 안개(장 III가 가장 짙음) · (광맥 빛 키 VEIN_KEYS는 veins=True로 켤 때만 — 지금은 꺼 둠)
def key_value(mat_name, node_name, keys):
    nd = bpy.data.materials[mat_name].node_tree.nodes[node_name]
    for f, v in keys:
        nd.outputs[0].default_value = v
        nd.outputs[0].keyframe_insert('default_value', frame=f)


VEIN_KEYS = ((CHAPTER_FRAMES[0], 0.0), (CHAPTER_FRAMES[1] - 80, 0.0), (CHAPTER_FRAMES[1], 0.15), (CHAPTER_FRAMES[2], 0.5), (3040, 0.9), (CHAPTER_FRAMES[3], 0.3), (END_FRAME, 0.0))
MIST_KEYS = ((CHAPTER_FRAMES[0], 0.004), (CHAPTER_FRAMES[1], 0.006), (CHAPTER_FRAMES[2], 0.009), (3040, 0.014), (CHAPTER_FRAMES[3], 0.007), (END_FRAME, 0.0035))
key_value('TW_MistMat', 'Mist Density', MIST_KEYS)

# TIDE-SKILLS-01 시간에 따라(ART-TIME-01) — 범람의 흔적이 장면에 남음:
#  · 젖은 선(Wet Line 'From Min' = 젖음이 시작하는 높이)이 장 III 범람 때 벽을 타고 올라갔다가(물이 스며 오름) 장 IV에 천천히 내려감
#  · 소금꽃(Salt Bloom)은 물이 빠진 뒤 마른 능선에 피어남(장 IV — 증발해 맺힌 흰 가루)
#  · 결정 속 금(TW_FractureAmount — 금 있는 결정 비율)은 범람의 녹음·다시 맺힘 동안 늘고(삼투·열 충격 금) 다시 줄지 않음(같은 결정에 금이 남음)
SALT_BLOOM_KEYS = ((CHAPTER_FRAMES[0], 0.3), (CHAPTER_FRAMES[2], 0.3), (3040, 0.05), (CHAPTER_FRAMES[3], 0.55), (4400, 0.95), (END_FRAME, 1.0))
WET_LINE_KEYS = {'TW_CavernMat': ((CHAPTER_FRAMES[0], 0.75), (CHAPTER_FRAMES[2], 0.75), (3040, 1.7), (3480, 1.5), (CHAPTER_FRAMES[3], 1.1), (4400, 0.8), (END_FRAME, 0.75)),
                 'TW_SaltCrustMat': ((CHAPTER_FRAMES[0], 0.12), (CHAPTER_FRAMES[2], 0.12), (3040, 0.4), (3480, 0.34), (CHAPTER_FRAMES[3], 0.2), (4400, 0.13), (END_FRAME, 0.12))}
FRACTURE_KEYS = ((CHAPTER_FRAMES[0], 0.4), (CHAPTER_FRAMES[1], 0.45), (CHAPTER_FRAMES[2], 0.5), (3040, 0.85), (CHAPTER_FRAMES[3], 0.88), (END_FRAME, 0.9))
# 키는 Cavern 물체의 사용자 속성에(재질은 Attribute OBJECT로 읽음 — 위 cavern_material 주석: 재질 키는 사이드카 tracks를 30배 느리게 함)
_cv = bpy.data.objects['Cavern']
for _prop, _keys in (('tw_salt_bloom', SALT_BLOOM_KEYS), ('tw_wet_line_wall', WET_LINE_KEYS['TW_CavernMat']), ('tw_wet_line_crust', WET_LINE_KEYS['TW_SaltCrustMat'])):
    for f, v in _keys:
        _cv[_prop] = float(v)
        _cv.keyframe_insert('["%s"]' % _prop, frame=f)
_fa = bpy.data.node_groups['TW_Crystal'].nodes['TW_FractureAmount'].outputs[0]
for f, v in FRACTURE_KEYS:
    _fa.default_value = v
    _fa.keyframe_insert('default_value', frame=f)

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
bgn.inputs['Color'].default_value = (0.004, 0.006, 0.01, 1.0)  # TIDE-SKILLS2-01: 0.008로 올려 보니 실시간은 고른 바탕 빛으로 벽 전체를 들어 올리고(막힌 동굴이라 Cycles는 거의 안 받음) 평평해짐 — 그대로 두고 빛살·노출로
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
# TIDE-REAL-01: 적응 표본 + OIDN · 빛 나무(빛 많은 동굴) · 간접 빛 상한(굴절 결정의 반딧불 점) · 움직임 흐림(애니메이션)
cy.samples = 256
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.02
cy.adaptive_min_samples = 16
cy.use_denoising = True
try:
    cy.denoiser = 'OPENIMAGEDENOISE'
    cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
except Exception:  # noqa: BLE001
    pass
cy.use_light_tree = True
cy.max_bounces = 16
cy.diffuse_bounces = 4  # TIDE-SKILLS-01(blender-rendering: 실내는 확산 되비침 ≥ 4) — 동굴 벽끼리 되비침
cy.transmission_bounces = 16
cy.transparent_max_bounces = 16
cy.glossy_bounces = 6
cy.volume_bounces = 2
cy.caustics_refractive = True
cy.caustics_reflective = True
cy.blur_glossy = 0.8
cy.sample_clamp_direct = 0.0
cy.sample_clamp_indirect = 6.0
cy.volume_step_rate = 1.0
cy.volume_max_steps = 512
scene.render.use_motion_blur = True
scene.render.motion_blur_shutter = 0.5
# EEVEE(앱 미리보기·빠른 렌더): 화면 공간 광선 추적(반사·굴절) · 그림자 · 체적 그림자 · 안개 범위
ee = scene.eevee
for k, v in (('use_raytracing', True), ('ray_tracing_method', 'SCREEN'), ('use_shadows', True), ('shadow_ray_count', 2), ('shadow_step_count', 8),
             ('use_volumetric_shadows', True), ('volumetric_tile_size', '4'), ('volumetric_samples', 96), ('volumetric_start', 0.1), ('volumetric_end', 40.0),
             ('volumetric_light_clamp', 10.0), ('taa_render_samples', 128), ('taa_samples', 16), ('use_fast_gi', True), ('fast_gi_method', 'GLOBAL_ILLUMINATION'),
             ('bokeh_max_size', 60.0), ('motion_blur_steps', 2), ('gi_diffuse_bounces', 3)):
    try:
        setattr(ee, k, v)
    except Exception as e:  # noqa: BLE001 - 판마다 이름이 다를 수 있음(없는 이름은 건너뜀)
        print('TW eevee skip', k, e)
try:
    ee.ray_tracing_options.resolution_scale = '1'
except Exception:  # noqa: BLE001
    pass
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.resolution_percentage = 50
try:
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception:  # noqa: BLE001
    pass
scene.view_settings.exposure = 0.45  # TIDE-SKILLS2-01: 0.2 → 0.45(lookdev — 빛을 물리 값으로 두고 그림은 노출로 · AgX가 밝은 끝을 눌러 줌)
scene.render.film_transparent = False
scene['tw_chapter_frames'] = list(CHAPTER_FRAMES)
scene['tw_bpm'] = BPM
scene['tw_bars'] = BARS
TOOL_LOG.append('node_arrange: %s' % ('있음 — 쓰지 않음(노드 편집기 화면 맥락이 필요하고, 정렬하면 짓기 글의 노드 자리와 달라져 재현이 깨짐 · 앱 안에서 사람이 고를 일)' if ADDON_OPS.get('na_arrange') else '없음 — Builder 칸 배치'))
scene['tw_tools'] = ' | '.join(TOOL_LOG + ['확장: %s' % (', '.join(sorted(ADDONS.values())) or '없음')])  # TIDE-SKILLS-01: 이 장면을 지은 길(확장/기본 연산)



def photo_layer(mat, role, files, tiles, mix):
    '''TIDE-PHOTO-01: 절차 벽 재질 위에 사진 스캔 지도를 **섞음**(대신하지 않음 — 줄무늬·젖음·반짝임 절차 층은 그대로 남고 값 노드로 섞는 양을 고침).
    노드 이름(앱·사이드카가 찾음): TW_Photo_BaseColor·TW_Photo_Roughness·TW_Photo_Normal·TW_Photo_Height(이미지 · 상자 투영 = 3면 투영 · 물체 좌표)
    · TW_PhotoMix(섞는 양 0..1) · TW_PhotoTiles(1 m에 몇 번 되풀이). 젖음 어둡게는 사진 색에도 곱함(수면 가까이 젖은 바위).'''
    nt = mat.node_tree
    n, L = nt.nodes, nt.links
    bs = n['Rock Salt BSDF']
    tc = next(x for x in n if x.type == 'TEX_COORD')
    mixv = n.new('ShaderNodeValue'); mixv.name = mixv.label = 'TW_PhotoMix'; mixv.outputs[0].default_value = mix; mixv.location = (100, 900)
    tv = n.new('ShaderNodeValue'); tv.name = tv.label = 'TW_PhotoTiles'; tv.outputs[0].default_value = tiles; tv.location = (-2100, 900)
    mp = n.new('ShaderNodeMapping'); mp.location = (-1900, 900); L.new(tc.outputs['Object'], mp.inputs['Vector']); L.new(tv.outputs[0], mp.inputs['Scale'])

    def img(kind, path, colour):
        t = n.new('ShaderNodeTexImage'); t.name = t.label = 'TW_Photo_' + kind; t.location = (-1600, 900 - 300 * len([x for x in n if x.name.startswith('TW_Photo_')]))
        t.image = bpy.data.images.load(path, check_existing=True); t.image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
        t.projection, t.projection_blend = 'BOX', 0.3
        L.new(mp.outputs[0], t.inputs['Vector'])
        return t
    if files.get('baseColor'):
        t = img('BaseColor', files['baseColor'], True)
        wcol = n['Wet Darken']
        wet_b = wcol.inputs[7].links[0].from_socket if wcol.inputs[7].is_linked else None  # Mix RGBA 'B' (젖음 어둡게 색)
        pw = n.new('ShaderNodeMix'); pw.data_type = 'RGBA'; pw.blend_type = 'MULTIPLY'; pw.location = (100, 700); pw.inputs[0].default_value = 1.0
        L.new(t.outputs['Color'], pw.inputs[6])
        if wet_b is not None:
            L.new(wet_b, pw.inputs[7])
        pm = n.new('ShaderNodeMix'); pm.data_type = 'RGBA'; pm.name = 'TW_Photo_Albedo_Mix'; pm.location = (350, 600)
        L.new(mixv.outputs[0], pm.inputs[0]); L.new(wcol.outputs[2], pm.inputs[6]); L.new(pw.outputs[2], pm.inputs[7])
        cg_ = n.get('Crevice Grime')  # TIDE-SKILLS-01: 사진 색도 틈 때·소금꽃 층 아래로(그 위에 소금꽃이 핌)
        L.new(pm.outputs[2], cg_.inputs[6] if cg_ is not None else bs.inputs['Base Color'])
        px = list(t.image.pixels)  # 평균색 → 재질 '뷰포트 표시' 색(Solid 보기·실시간 화면의 근사 색 — 사이드카가 읽음)
        if px:
            cnt = len(px) // 4
            avg = [sum(px[k::4]) / cnt for k in range(3)]
            mat.diffuse_color = (*(c * 0.75 for c in avg), 1.0)  # 0.75 ≈ 절차 층 평균 젖음 어둡게(ASSUMPTION — 실시간 대조로 고침)
    if files.get('roughness'):
        t = img('Roughness', files['roughness'], False)
        rsrc = bs.inputs['Roughness'].links[0].from_socket
        rm = n.new('ShaderNodeMix'); rm.data_type = 'FLOAT'; rm.name = 'TW_Photo_Rough_Mix'; rm.location = (350, 300)
        L.new(mixv.outputs[0], rm.inputs[0]); L.new(rsrc, rm.inputs[2]); L.new(t.outputs['Color'], rm.inputs[3])
        L.new(rm.outputs[0], bs.inputs['Roughness'])
    if files.get('normal'):
        t = img('Normal', files['normal'], False)
        nm = n.new('ShaderNodeNormalMap'); nm.name = 'TW_Photo_NormalMap'; nm.location = (-1300, -1100)
        L.new(t.outputs['Color'], nm.inputs['Color']); L.new(mixv.outputs[0], nm.inputs['Strength'])
        first_bump = next(x for x in n if x.type == 'BUMP' and x.name != 'Grain Bump')
        L.new(nm.outputs['Normal'], first_bump.inputs['Normal'])
    if files.get('height'):
        img('Height', files['height'], False)  # 실시간 시차·변위용(사이드카 maps.height) — Cycles는 절차 변위 그대로(ASSUMPTION: 변위 두 겹이 되지 않게)
    mat['tw_photo'] = {'role': role, **{k: os.path.basename(v) for k, v in files.items()}}


if TEXTURES:
    import json as _json
    _man = _json.load(open(os.path.join(HERE, '..', 'textures', 'textures.json'), encoding='utf-8'))
    _lock_p = os.path.join(TEXTURES, 'textures.lock.json')
    _lock = _json.load(open(_lock_p, encoding='utf-8')) if os.path.exists(_lock_p) else {'files': {}}
    for _role, _r in _man['roles'].items():
        _files = {v['map']: os.path.join(TEXTURES, k) for k, v in _lock['files'].items() if v.get('role') == _role and os.path.exists(os.path.join(TEXTURES, k))}
        if _files and bpy.data.materials.get(_role) is not None:
            photo_layer(bpy.data.materials[_role], _role, _files, 1.0 / _r.get('scale', 0.35), _r.get('mix', 0.65))
            print('TW photo', _role, sorted(_files))
        else:
            print('TW photo 없음(절차 그대로):', _role)

bpy.context.preferences.filepaths.save_version = 0
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
print('TW wrote', OUT, 'chapters', CHAPTER_FRAMES, 'end', END_FRAME)
