"""PK-16 .blend 원본 분석(EPL-01) 시험 — fake-sdk 등급(가짜 bpy 위에서 진짜 blender_bridge.py를 바꾸지 않고 불러옴).

장면(사람이 만든 작품의 사본이라고 가정): Geometry Nodes 'Growth'(Scene Time Frame × Speed → min(…, 1) → Curve Trim End =
자라는 덩굴), 드라이버(Leaf 크기 = sin(frame / 12) * 0.5 + 1), 같은 때 움직이는 키프레임 물체 Bird(성장과 연결 없음 —
"같이 움직인다 ≠ 원인" 시험), 링크된 라이브러리(파일 없음), 없는 그림 파일·묶인 그림, 애드온 노드(모르는 종류).

확인하는 것: 실제 구조(노드·소켓 값·연결·인터페이스·드라이버 변수·키프레임)를 그대로 읽음 · 읽기만(장면·파일 바이트·프레임 그대로) ·
없는 파일·링크·모르는 노드를 정직하게 표시 · 답 크기 상한 · 앱 해석(app/src/loop/blend-source.ts)과 같은 답 파일.
확인하지 못하는 것: 진짜 Blender RNA(노드 속성 목록·소켓 identifier·FCurve.evaluate·bpy.path.abspath·슬롯 액션) — real-app(PK-16.md).
"""
import hashlib
import json
import math
import os
import pathlib
import socket
import struct
import tempfile
import types
import unittest

import fake_bpy
from fake_bpy import Scene, load_bridge

BRIDGE = pathlib.Path(__file__).resolve().parents[1] / 'blender_bridge.py'
FIXTURE = pathlib.Path(__file__).resolve().parents[2] / 'app' / 'src' / 'loop' / 'blend-source.fixture.json'
NS = types.SimpleNamespace


def sock(name, ident, typ='VALUE', value=None, linked=False):
    s = NS(name=name, identifier=ident, type=typ, is_linked=linked)
    if value is not None:
        s.default_value = value
    return s


def node(name, idname, inputs=(), outputs=(), node_type=None, **props):
    props_rna = [NS(identifier=k, type='ENUM' if isinstance(v, str) else 'BOOLEAN' if isinstance(v, bool) else 'FLOAT', is_array=False) for k, v in props.items()]
    n = NS(name=name, bl_idname=idname, label='', mute=False, inputs=list(inputs), outputs=list(outputs), type=node_type or idname.upper(),
           bl_rna=NS(properties=[NS(identifier='name', type='STRING', is_array=False), NS(identifier='location', type='FLOAT', is_array=True)] + props_rna), **props)
    return n


def link(a, asock, b, bsock):
    return NS(from_node=a, from_socket=asock, to_node=b, to_socket=bsock, is_muted=False, is_valid=True)


class Animated(fake_bpy.Object):
    """fake Object + path_resolve(읽기만) — 드라이버가 정한 값은 '가짜 Blender'가 파이썬으로 계산(우리 번역과 따로)."""

    def path_resolve(self, data_path):
        if data_path == 'scale':
            return self.scale
        if data_path == 'location':
            return self.location
        if data_path.startswith('["'):
            return self[data_path[2:-2]]
        raise ValueError('cannot resolve ' + data_path)


def growth_world(tmp, frame=1):
    """시험 장면 하나를 깔고 (bpy, scene, objects) 돌려줌. frame마다 '가짜 Blender'가 드라이버·키프레임·평가 메시를 계산."""
    scene = Scene()
    bb = load_bridge(BRIDGE, scene)
    bpy = scene.bpy
    # ---- Geometry Nodes 'Growth' ----
    gi = node('Group Input', 'NodeGroupInput', outputs=[sock('Geometry', 'Socket_0', 'GEOMETRY'), sock('Speed', 'Socket_2')])
    st = node('Scene Time', 'GeometryNodeInputSceneTime', outputs=[sock('Seconds', 'Seconds'), sock('Frame', 'Frame')])
    mul_in = [sock('Value', 'Value', linked=True), sock('Value', 'Value_001', linked=True), sock('Value', 'Value_002', value=0.5)]
    mul = node('Math', 'ShaderNodeMath', inputs=mul_in, outputs=[sock('Value', 'Value')], operation='MULTIPLY', use_clamp=False)
    mn_in = [sock('Value', 'Value', linked=True), sock('Value', 'Value_001', value=1.0), sock('Value', 'Value_002', value=0.5)]
    mn = node('Math.001', 'ShaderNodeMath', inputs=mn_in, outputs=[sock('Value', 'Value')], operation='MINIMUM', use_clamp=False)
    line = node('Curve Line', 'GeometryNodeCurvePrimitiveLine', inputs=[sock('Start', 'Start', 'VECTOR', (0.0, 0.0, 0.0)), sock('End', 'End', 'VECTOR', (0.0, 0.0, 4.0))],
                outputs=[sock('Curve', 'Curve', 'GEOMETRY')], mode='POINTS')
    trim_in = [sock('Curve', 'Curve', 'GEOMETRY', linked=True), sock('Start', 'Start', value=0.0), sock('End', 'End', value=1.0, linked=True)]
    trim = node('Trim Curve', 'GeometryNodeTrimCurve', inputs=trim_in, outputs=[sock('Curve', 'Curve', 'GEOMETRY')], mode='FACTOR')
    addon = node('Sverchok Twist', 'SvTwistNode', inputs=[sock('Geometry', 'Geometry', 'GEOMETRY', linked=True)], outputs=[sock('Geometry', 'Geometry', 'GEOMETRY')], node_type='CUSTOM')
    go = node('Group Output', 'NodeGroupOutput', inputs=[sock('Geometry', 'Socket_1', 'GEOMETRY', linked=True)])
    nodes = [gi, st, mul, mn, line, trim, addon, go]
    links = [link(st, st.outputs[1], mul, mul_in[0]), link(gi, gi.outputs[1], mul, mul_in[1]), link(mul, mul.outputs[0], mn, mn_in[0]),
             link(line, line.outputs[0], trim, trim_in[0]), link(mn, mn.outputs[0], trim, trim_in[2]), link(trim, trim.outputs[0], addon, addon.inputs[0]),
             link(addon, addon.outputs[0], go, go.inputs[0])]
    tree = NS(name='Growth', bl_idname='GeometryNodeTree', nodes=nodes, links=links, library=None, animation_data=None,
              interface=NS(items_tree=[NS(item_type='SOCKET', in_out='INPUT', identifier='Socket_0', name='Geometry', socket_type='NodeSocketGeometry'),
                                       NS(item_type='SOCKET', in_out='INPUT', identifier='Socket_2', name='Speed', socket_type='NodeSocketFloat'),
                                       NS(item_type='SOCKET', in_out='OUTPUT', identifier='Socket_1', name='Geometry', socket_type='NodeSocketGeometry')]))
    gn = fake_bpy.Modifier('GeometryNodes', 'NODES')
    gn.node_group = tree
    gn['Socket_2'] = 0.02
    vine = Animated('Vine', 'MESH', mods=[gn])
    grown = min(frame * 0.02, 1.0)
    vine.data = NS(name='VineMesh', vertices=[0] * 2, polygons=[], library=None)
    vine.evaluated_get = lambda dg, g=grown: NS(data=NS(vertices=[0] * (2 + int(round(g * 64)) * 8), polygons=[0] * (int(round(g * 64)) * 8)))
    vine.users_collection = [NS(name='Plants')]
    bark = NS(name='Bark', use_nodes=True, library=None,
              node_tree=NS(name='Shader Nodetree', bl_idname='ShaderNodeTree', library=None, animation_data=None, interface=None,
                           nodes=[node('Principled BSDF', 'ShaderNodeBsdfPrincipled', inputs=[sock('Roughness', 'Roughness', value=0.7)], outputs=[sock('BSDF', 'BSDF', 'SHADER')])],
                           links=[]))
    vine.material_slots = [NS(material=bark)]
    # ---- 드라이버: Leaf 크기 X = sin(frame / 12) * 0.5 + 1 ----
    leaf = Animated('Leaf', 'MESH', parent=vine)
    leaf.data = NS(name='LeafMesh', vertices=[0] * 4, polygons=[0], library=None)
    leaf.evaluated_get = lambda dg: NS(data=leaf.data)
    expr = 'sin(frame / 12) * 0.5 + 1'
    leaf.scale = (math.sin(frame / 12) * 0.5 + 1, 1.0, 1.0)  # 가짜 Blender가 파이썬으로 드라이버를 계산한 값
    drv = NS(data_path='scale', array_index=0, modifiers=[], keyframe_points=[],
             driver=NS(type='SCRIPTED', expression=expr, is_valid=True, use_self=False, variables=[]))
    leaf.animation_data = NS(drivers=[drv], action=None)
    leaf.users_collection = [NS(name='Plants')]
    # ---- 같은 때 움직이는 키프레임 물체(성장과 연결 없음) ----
    bird = Animated('Bird', 'EMPTY')
    keys = [NS(co=(1.0, 0.0), interpolation='LINEAR'), NS(co=(50.0, 1.0), interpolation='LINEAR')]
    fc = NS(data_path='location', array_index=2, keyframe_points=keys, modifiers=[], range=lambda: (1.0, 50.0),
            evaluate=lambda f: max(0.0, min(1.0, (f - 1.0) / 49.0)))
    bird.animation_data = NS(drivers=[], action=NS(fcurves=[fc]))
    bird.location = (0.0, 0.0, fc.evaluate(frame))
    bird.users_collection = [NS(name='Animals')]
    # ---- 링크된 물체(라이브러리 파일 없음) ----
    lib = NS(name='rocks.blend', filepath='//lib/rocks.blend')
    rock = Animated('Rock', 'MESH')
    rock.library = lib
    rock.data = NS(name='RockMesh', vertices=[0] * 8, polygons=[0] * 6, library=lib)
    rock.evaluated_get = lambda dg: NS(data=rock.data)
    rock.users_collection = [NS(name='Rocks')]
    objects = [vine, leaf, bird, rock]
    world = fake_bpy.Objects()
    for o in objects:
        dict.__setitem__(world, o.name, o)
    scene.objects = bpy.data.objects = world
    sc = bpy.context.scene
    sc.objects, sc.frame_current, sc.frame_start, sc.frame_end = objects, frame, 1, 120
    sc.render = NS(fps=24, fps_base=1.0, engine='BLENDER_EEVEE_NEXT')
    blend = os.path.join(tmp, 'garden_copy.blend')
    if not os.path.exists(blend):
        with open(blend, 'wb') as f:
            f.write(b'BLENDER-v405' + b'\x00' * 256)  # 시험용 바이트(진짜 .blend 형식 아님 — 해시 불변만 본다)
    bpy.data.filepath, bpy.data.is_saved, bpy.data.is_dirty, bpy.data.version = blend, True, False, (4, 5, 0)
    os.makedirs(os.path.join(tmp, 'tex'), exist_ok=True)
    with open(os.path.join(tmp, 'tex', 'leaf.png'), 'wb') as f:
        f.write(b'png')
    bpy.data.libraries = [lib]
    bpy.data.images = [NS(name='bark.png', source='FILE', filepath='//tex/bark.png', packed_file=None, library=None),
                       NS(name='leaf.png', source='FILE', filepath='//tex/leaf.png', packed_file=None, library=None),
                       NS(name='moss.png', source='FILE', filepath='//tex/moss.png', packed_file=NS(size=10), library=None),
                       NS(name='Render Result', source='VIEWER', filepath='', packed_file=None, library=None)]
    bpy.data.collections = {'Plants': NS(name='Plants', children=[], objects=[vine, leaf], library=None),
                            'Rocks': NS(name='Rocks', children=[], objects=[rock], library=lib)}
    bpy.app.version_string = '4.5.0'
    tree.nodes  # noqa: B018 - keep a reference
    return bb, scene, objects


def dump(scene):
    """읽기만인지 비교할 장면 상태(값·모디파이어 입력·프레임·변형)."""
    bpy = scene.bpy
    out = {'frame': bpy.context.scene.frame_current}
    for o in bpy.context.scene.objects:
        out[o.name] = (dict(o), tuple(o.location), tuple(o.scale), [(m.name, dict(m._idprops), getattr(m, 'show_viewport', True)) for m in o.modifiers])
    return repr(out)


class Analyze(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='pk16-blend-')
        self.bb, self.scene, self.objects = growth_world(self.tmp)

    def run_analysis(self, opts=None):
        bpy = self.scene.bpy
        paths, _ = self.bb.PictureSender().pick_paths(bpy.context.scene)
        return self.bb.analyze_blend(bpy.data, bpy.context.scene, bpy.context.evaluated_depsgraph_get(), paths, opts)

    def test_geometry_nodes_tree_is_read_as_it_is(self):
        a = self.run_analysis()
        tree = next(t for t in a['trees'] if t['name'] == 'Growth')
        self.assertEqual(tree['users'], ['Vine/GeometryNodes'])
        names = {n['name']: n for n in tree['nodes']}
        self.assertEqual(names['Math']['props']['operation'], 'MULTIPLY')
        self.assertEqual(names['Math.001']['inputs'][1]['value'], 1.0, '연결 안 된 소켓 값')
        self.assertTrue(names['Trim Curve']['inputs'][2]['linked'])
        self.assertIn({'from': 'Scene Time', 'fromSocket': 'Frame', 'to': 'Math', 'toSocket': 'Value'}, tree['links'], '소켓 identifier로 연결')
        self.assertIn({'name': 'Speed', 'id': 'Socket_2', 'inOut': 'INPUT', 'socket': 'NodeSocketFloat'}, tree['interface'])
        vine = next(o for o in a['objects'] if o['name'] == 'Vine')
        gn = vine['modifiers'][0]
        self.assertEqual((gn['type'], gn['group']), ('NODES', 'Growth'))
        self.assertEqual([(i['input'], i['id']) for i in gn['inputs']], [('Geometry', 'Socket_0'), ('Speed', 'Socket_2')])
        self.assertEqual(next(i for i in gn['inputs'] if i['input'] == 'Speed')['value'], 0.02)
        self.assertEqual(vine['mesh']['original'], {'verts': 2, 'faces': 0})
        self.assertEqual(vine['mesh']['evaluated']['verts'], 2 + 1 * 8, '평가된 메시(이 프레임만)')
        self.assertIn('material:Bark', [t['key'] for t in a['trees']], '재질 노드 나무도')

    def test_driver_with_its_expression_and_value_now(self):
        a = self.run_analysis()
        leaf = next(o for o in a['objects'] if o['name'] == 'Leaf')
        d = leaf['drivers'][0]
        self.assertEqual((d['prop'], d['index'], d['kind'], d['expr']), ('scale', 0, 'SCRIPTED', 'sin(frame / 12) * 0.5 + 1'))
        self.assertAlmostEqual(d['valueNow'], math.sin(1 / 12) * 0.5 + 1, places=5)

    def test_keyframes_are_sampled_without_changing_the_frame(self):
        before = dump(self.scene)
        a = self.run_analysis({'samples': 5})
        bird = next(o for o in a['objects'] if o['name'] == 'Bird')
        ch = bird['channels'][0]
        self.assertEqual((ch['prop'], ch['index'], ch['keys'], ch['interp'], ch['range']), ('location', 2, 2, ['LINEAR'], [1.0, 50.0]))
        self.assertEqual([s[0] for s in ch['samples']], [1.0, 13.25, 25.5, 37.75, 50.0])
        self.assertAlmostEqual(ch['samples'][2][1], 0.5, places=5)
        self.assertEqual(dump(self.scene), before, 'FCurve.evaluate만 — 프레임·값 그대로')

    def test_missing_library_missing_image_and_unknown_node_are_said(self):
        a = self.run_analysis()
        codes = {(u['code'], u.get('object') or u.get('library') or u.get('image') or u.get('type')) for u in a['unsupported']}
        self.assertIn(('library-missing', 'rocks.blend'), codes)
        self.assertIn(('linked-data', 'Rock'), codes)
        self.assertIn(('image-missing', 'bark.png'), codes)
        self.assertIn(('custom-node', 'SvTwistNode'), codes)
        self.assertNotIn(('image-missing', 'leaf.png'), codes, '있는 파일')
        self.assertNotIn(('image-missing', 'moss.png'), codes, '파일 안에 묶인 그림')
        images = {i['name']: i for i in a['images']}
        self.assertEqual((images['leaf.png']['found'], images['moss.png']['packed'], 'found' in images['Render Result']), (True, True, False))
        self.assertEqual(a['libraries'], [{'name': 'rocks.blend', 'path': '//lib/rocks.blend', 'found': False}])
        rock = next(o for o in a['objects'] if o['name'] == 'Rock')
        self.assertEqual(rock['library'], 'rocks.blend')

    def test_reading_changes_nothing_in_blender_or_on_disk(self):
        blend = self.scene.bpy.data.filepath
        sha = hashlib.sha256(pathlib.Path(blend).read_bytes()).hexdigest()
        mtime = os.stat(blend).st_mtime_ns
        listing = sorted(str(p) for p in pathlib.Path(self.tmp).rglob('*'))
        before = dump(self.scene)
        for _ in range(3):
            self.run_analysis()
        self.assertEqual(dump(self.scene), before)
        self.assertEqual(hashlib.sha256(pathlib.Path(blend).read_bytes()).hexdigest(), sha, '원본(사본) 파일 바이트 그대로')
        self.assertEqual(os.stat(blend).st_mtime_ns, mtime)
        self.assertEqual(sorted(str(p) for p in pathlib.Path(self.tmp).rglob('*')), listing, '새 파일 없음')

    def test_file_identity_without_reading_its_bytes(self):
        a = self.run_analysis()
        f = a['file']
        self.assertEqual((os.path.basename(f['path']), f['saved'], f['dirty'], f['version'], f['size']), ('garden_copy.blend', True, False, [4, 5, 0], 268))
        self.assertNotIn('sha256', f, '해시는 데스크톱이 블렌더 밖에서(요청 문서)')
        self.assertEqual((a['readOnly'], a['adapter'], a['app']['version'], a['scene']['fps']), (True, 'pk16-blend-1', '4.5.0', 24.0))

    def test_only_and_size_budget(self):
        a = self.run_analysis({'only': {'objects': ['Leaf'], 'trees': []}})
        self.assertEqual([o['name'] for o in a['objects']], ['Leaf'])
        self.assertEqual(a['trees'], [])
        self.bb.ANALYZE_MAX_BYTES = 1500
        b = self.run_analysis()
        self.assertTrue(b.get('unknown', {}).get('code') == 'too-big' or len(json.dumps(b)) <= 1500)
        self.bb.ANALYZE_MAX_BYTES = 6000
        c = self.run_analysis()
        self.assertIn('trimmed', c['limits'], '줄였으면 줄였다고')
        self.assertLessEqual(len(json.dumps(c, separators=(',', ':')).encode()), 6000)


class AnalyzeThrough(unittest.TestCase):
    """진짜 명령 길: CWC1 {"analyze"} → 다리 run() → CWK1 data. 쓰기 수(edit_count)가 늘지 않음."""

    def test_command_answers_with_data_and_is_not_a_write(self):
        tmp = tempfile.mkdtemp(prefix='pk16-blend-')
        bb, scene, _ = growth_world(tmp)
        bb.time = types.SimpleNamespace(monotonic=lambda: 100.0, sleep=lambda s: None)
        sender = bb.PictureSender()
        app, theirs = socket.socketpair()
        self.addCleanup(app.close)
        self.addCleanup(theirs.close)
        theirs.setblocking(False)
        sender.sock, sender.connected, sender.session = theirs, True, 1
        body = json.dumps({'v': 1, 'analyze': {}, 'ack': 'a1'}).encode()
        app.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)
        before = (sender.edit_count, dump(scene))
        self.assertEqual(sender.read_commands(), 1)
        app.setblocking(False)
        raw = b''
        try:
            while True:
                raw += app.recv(1 << 20)
        except BlockingIOError:
            pass
        i = raw.index(b'CWK1')
        size = struct.unpack('>I', raw[i + 4:i + 8])[0]
        ans = json.loads(raw[i + 8:i + 8 + size])
        self.assertEqual((ans['ack'], ans['status']), ('a1', 'applied'))
        self.assertEqual(ans['data']['kind'], 'blend')
        self.assertIn('Growth', [t['name'] for t in ans['data']['trees']])
        self.assertEqual((sender.edit_count, dump(scene)), before)

    def test_a_broken_analysis_is_rejected_and_the_bridge_keeps_going(self):
        tmp = tempfile.mkdtemp(prefix='pk16-blend-')
        bb, scene, _ = growth_world(tmp)
        sender = bb.PictureSender()
        bb.analyze_blend = lambda *a, **k: (_ for _ in ()).throw(RuntimeError('odd Blender'))
        result = sender.run({'v': 1, 'analyze': {}})
        self.assertEqual(result[0], False)
        self.assertIn('analyze refused', result[1])


class AnalyzeFixture(unittest.TestCase):
    """다리 답 = 앱 시험(vitest blend-source.test.ts)이 읽는 파일. 프레임 1·30·60 세 번(사람이 재생하는 동안 읽은 것처럼).
    다리를 바꿔 답이 달라지면 실패 → CW_WRITE_PK16_FIXTURE=1로 다시 쓰고 앱 시험도 확인."""

    def answers(self):
        out = {}
        tmp = tempfile.mkdtemp(prefix='pk16-blend-')
        for frame in (1, 30, 60):
            bb, scene, _ = growth_world(tmp, frame)
            bpy = scene.bpy
            paths, _ = bb.PictureSender().pick_paths(bpy.context.scene)
            a = bb.analyze_blend(bpy.data, bpy.context.scene, bpy.context.evaluated_depsgraph_get(), paths, {'samples': 8})
            a['file']['path'] = 'C:/cw-analysis/garden_copy.blend'  # 시험 폴더 이름은 매번 달라서 고정
            a['file'].pop('mtime', None)
            out['frame%d' % frame] = a
        return out

    def test_fixture_is_what_the_bridge_answers(self):
        got = self.answers()
        if os.environ.get('CW_WRITE_PK16_FIXTURE') == '1':
            FIXTURE.write_text(json.dumps(got, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        self.assertEqual(json.loads(FIXTURE.read_text(encoding='utf-8')), json.loads(json.dumps(got)))


if __name__ == '__main__':
    unittest.main()
