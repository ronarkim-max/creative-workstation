"""EXT-EDIT-IN-01(사용자 가이드 P0-01 "외부 프로그램에서 직접 수정한 내용의 반영") — 내장 Blender 사이드카의 넓힌 `state`와
새 구조 편집(node-move · mod-set · fcurve-set)·`invert` partial을 **진짜 Blender**(bpy 모듈)로 확인. bpy가 없으면 건너뜀(통과 아님).

확인: ① 사람이 Blender의 Add → Mesh로 더한 기본 도형 여섯은 앱이 만드는 도형과 점·면·UV가 같아 `primitive`로 알아봄 · 점 하나 바꾸면 아님
② state에 노드 자리·설정 전부·재질 노드 트리·모디파이어 설정·부모 역행렬·키프레임·드라이버가 들어옴
③ node-move · mod-set · fcurve-set은 되돌리기가 지금 장면에서 나오고, 적용 → 되돌리기면 장면 지문이 처음과 같음
④ invert partial: 되살릴 수 없는 편집은 그 줄만 이유(Blender가 말한 것), 나머지는 차례로(앞 편집이 들어간 장면 기준) · 장면은 그대로
⑤ 새로 더한 셰이더 무늬 노드(Noise — 안쪽 Texture Mapping 블록)를 다시 뺄 수 있음(되돌리기)
"""
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

HERE = pathlib.Path(__file__).resolve().parent
EVID = HERE.parents[1] / 'docs' / 'working' / 'evidence' / 'EXT-EDIT-20261125'
HUMAN = EVID / 'human_edit.py'
PRIMS = '''
import sys, json, bpy
sys.path.insert(0, %r)
import blender_sidecar as sc
out = {}
for kind, op, kw in [('cube', bpy.ops.mesh.primitive_cube_add, {}), ('uv-sphere', bpy.ops.mesh.primitive_uv_sphere_add, {}),
                     ('ico-sphere', bpy.ops.mesh.primitive_ico_sphere_add, {'subdivisions': 2}), ('plane', bpy.ops.mesh.primitive_plane_add, {}),
                     ('cylinder', bpy.ops.mesh.primitive_cylinder_add, {}), ('cone', bpy.ops.mesh.primitive_cone_add, {})]:
    op(**kw)
    me = bpy.context.active_object.data
    out[kind] = sc._primitive_of(sc._mesh_print(me))
    me.vertices[0].co.x += 0.01
    out[kind + '-edited'] = sc._primitive_of(sc._mesh_print(me))
print('PRIMS', json.dumps(out))
''' % str(HERE.parent)


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class EditInRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-editin-test-')
        cls.base = os.path.join(cls.tmp, 'base.blend')
        raw = os.path.join(cls.tmp, 'scene.blend')
        import gzip
        with gzip.open(EVID.parent / 'LINK-PERFORMANCE-20261118' / 'scene.blend.gz') as f, open(raw, 'wb') as o:
            shutil.copyfileobj(f, o)
        out = subprocess.run([PY, str(HUMAN), raw, cls.base, 'prepare'], capture_output=True, text=True, timeout=600)
        assert out.returncode == 0, out.stdout[-2000:] + out.stderr[-2000:]
        cls.keyed = os.path.join(cls.tmp, 'keyed.blend')
        out = subprocess.run([PY, str(HUMAN), cls.base, cls.keyed, 'keys-location'], capture_output=True, text=True, timeout=600)
        assert out.returncode == 0, out.stdout[-2000:] + out.stderr[-2000:]
        g = lambda seq: {'work': 'ei', 'seq': seq}  # noqa: E731
        bark = {'object': 'Branches', 'modifier': '', 'group': 'Bark', 'material': 'Bark'}
        ref = {'object': 'Branches', 'modifier': 'GeometryNodes', 'group': 'CW_Branches'}
        keys = [[1.0, 0.0, 'BEZIER', 'AUTO', 'AUTO_CLAMPED', 'AUTO_CLAMPED', -5.0, 0.0, 7.0, 0.0], [20.0, 2.0, 'LINEAR', 'AUTO', 'VECTOR', 'VECTOR', 14.0, 2.0, 26.0, 2.0]]
        cls.edits = {
            'move': {'op': 'node-move', 'ref': ref, 'node': 'Grid', 'location': [-500.0, 120.0]},
            'modset': {'op': 'mod-set', 'object': 'Fast', 'modifier': 'Subdiv', 'props': {'levels': 3, 'render_levels': 4}},
            'fcurve': {'op': 'fcurve-set', 'owner': {'object': 'Fast'}, 'path': 'location', 'index': 1, 'keys': keys, 'extrap': 'LINEAR'},
            'noise': {'op': 'node-add', 'ref': bark, 'type': 'ShaderNodeTexNoise', 'name': 'Noise', 'location': [-400.0, 200.0], 'settings': {'noise_dimensions': '4D'}},
        }
        E = cls.edits
        cls.r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.base},
            {'id': 2, 'gen': g(1), 'type': 'state'},
            {'id': 3, 'gen': g(1), 'type': 'state', 'path': cls.keyed},
            {'id': 4, 'gen': g(1), 'type': 'invert', 'edits': [E['move'], E['modset'], E['fcurve'], E['noise']]},
            # partial: 앱이 더하지 않은 물체 빼기(거절) 사이에 끼워도 나머지는 차례로 · 새 물체에 수정자 더하기는 앞 편집이 들어간 장면 기준
            {'id': 5, 'gen': g(1), 'type': 'invert', 'partial': True, 'edits': [
                {'op': 'obj-add', 'kind': 'cube', 'name': 'Box'}, {'op': 'obj-remove', 'object': 'Fast'},
                {'op': 'mod-add', 'object': 'Box', 'type': 'BEVEL', 'name': 'Bevel', 'props': {'width': 0.3}}, E['move']]},
            {'id': 6, 'gen': g(1), 'type': 'state'},
            {'id': 7, 'gen': g(2), 'type': 'edit', 'edits': [E['move'], E['modset'], E['fcurve'], E['noise']]},
            {'id': 8, 'gen': g(2), 'type': 'state'},
            {'id': 99, 'gen': g(2), 'type': 'invert', 'edits': [{'op': 'node-remove', 'ref': bark, 'node': 'Noise'}]},
        ])
        inv = cls.r[4].get('inverses') or []
        cls.r2 = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.base},
            {'id': 2, 'gen': g(1), 'type': 'edit', 'edits': [E['move'], E['modset'], E['fcurve'], E['noise']]},
            {'id': 3, 'gen': g(1), 'type': 'edit', 'edits': list(reversed(inv))},
            {'id': 4, 'gen': g(1), 'type': 'state'},
        ]) if len(inv) == 4 else {}
        out = subprocess.run([PY, '-c', PRIMS], capture_output=True, text=True, timeout=600)
        line = next((x for x in out.stdout.splitlines() if x.startswith('PRIMS ')), None)
        assert line, out.stdout[-2000:] + out.stderr[-2000:]
        import json
        cls.prims = json.loads(line[6:])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_gui_primitives_are_recognised_exactly(self):
        for k in ('cube', 'uv-sphere', 'ico-sphere', 'plane', 'cylinder', 'cone'):
            self.assertEqual(self.prims[k], k)
            self.assertIsNone(self.prims[k + '-edited'])

    def test_state_has_the_wider_scene(self):
        st = self.r[2]['state']
        fast = next(o for o in st['objects'] if o['name'] == 'Fast')
        self.assertEqual(len(fast['parentInverse']), 16)
        sub = next(m for m in fast['modifiers'] if m['name'] == 'Subdiv')
        self.assertEqual(sub['props']['levels'], 1)
        self.assertIn('render', sub)
        self.assertEqual(next(o for o in st['objects'] if o['name'] == 'AppMarker')['added'], 'empty')
        grid = next(n for g in st['groups'] for n in g['nodes'] if n['name'] == 'Grid')
        self.assertEqual(len(grid['location']), 2)
        bark = next(s for s in st['shaders'] if s['name'] == 'Bark')
        bsdf = next(n for n in bark['nodes'] if n['type'] == 'ShaderNodeBsdfPrincipled')
        self.assertIn('distribution', bsdf['settings'])
        self.assertEqual(bsdf['settingKinds']['distribution'], 'ENUM')
        self.assertTrue(any(s['name'] == 'Moss' for s in st['shaders']))
        self.assertEqual(st['animation'], [])
        keyed = self.r[3]['state']['animation']
        self.assertEqual([(a['owner'], a['name'], a['path'], a['index'], len(a['keys'])) for a in keyed], [('object', 'Branches', 'location', 2, 2)])

    def test_new_edits_have_exact_inverses_and_undo_restores(self):
        self.assertTrue(self.r[4]['ok'], self.r[4])
        inv = self.r[4]['inverses']
        self.assertEqual(inv[0]['op'], 'node-move')
        self.assertEqual(inv[1], {'op': 'mod-set', 'object': 'Fast', 'modifier': 'Subdiv', 'props': {'levels': 1, 'render_levels': 2}})
        self.assertEqual(inv[2], {'op': 'fcurve-set', 'owner': {'object': 'Fast'}, 'path': 'location', 'index': 1, 'keys': None})
        self.assertEqual(inv[3]['op'], 'node-remove')
        self.assertEqual(self.r[6]['hash'], self.r[2]['hash'])  # invert는 장면을 안 바꿈
        self.assertTrue(self.r[7]['ok'], self.r[7])
        after = self.r[8]['state']
        fast = next(o for o in after['objects'] if o['name'] == 'Fast')
        self.assertEqual(next(m for m in fast['modifiers'] if m['name'] == 'Subdiv')['props']['levels'], 3)
        curve = next(a for a in after['animation'] if a['name'] == 'Fast')
        self.assertEqual([k[:2] for k in curve['keys']], [[1.0, 0.0], [20.0, 2.0]])
        self.assertEqual(curve['extrap'], 'LINEAR')
        self.assertEqual(curve['keys'][1][2], 'LINEAR')
        self.assertTrue(self.r[99]['ok'], self.r[99])  # 새로 더한 Noise(기본 Texture Mapping)를 다시 뺄 수 있음
        self.assertEqual(self.r2[3]['ok'], True, self.r2.get(3))
        self.assertEqual(self.r2[4]['hash'], self.r[2]['hash'])

    def test_partial_invert_answers_each_edit(self):
        r = self.r[5]
        self.assertTrue(r['ok'], r)
        self.assertEqual([x is None for x in r['inverses']], [False, True, False, False])
        self.assertEqual(r['inverses'][0], {'op': 'obj-remove', 'object': 'Box'})
        self.assertEqual(r['inverses'][2], {'op': 'mod-remove', 'object': 'Box', 'modifier': 'Bevel'})
        self.assertIn('앱에서 더한 물체만', r['errors'][1])
        self.assertEqual([e is None for e in r['errors']], [True, False, True, True])


if __name__ == '__main__':
    unittest.main()
