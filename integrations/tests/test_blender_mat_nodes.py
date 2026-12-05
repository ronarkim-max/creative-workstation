"""MAT-NODES-01(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — GN-NODES-01에서 '하지 않은 것'으로 적은 재질 노드 그래프) —
내장 Blender 사이드카가 **재질(셰이더) 노드 트리**를 실제로 읽고 고치는지 **진짜 Blender**(bpy 모듈)로 확인. bpy가 없으면 건너뜀(통과 아님).

장면은 이 시험이 직접 만든다(app/e2e/assets/blend/make_mat_scene.py — 다른 .blend에 기대지 않음): 정육면체 + 재질 CW_Mat(Principled BSDF ← RGB 노드 · Mix 노드 하나 · Output) + 안 쓰는 재질.
확인: read가 쓰는 재질의 노드·소켓·연결을 줌(안 쓰는 재질은 안 줌) · 값(색·숫자)·잇기·끊기·노드 더하기/빼기/끄기/설정이 Blender 안 값을 바꿈(다시 읽어 확인) ·
3D 화면이 쓰는 재질 색이 따라감 · 렌더 그림이 달라짐 · 되돌리는 편집으로 처음 지문 · 값만으로 되살릴 수 없는 노드(색 램프)는 빼지 않음.
"""
import hashlib
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

MAKE = pathlib.Path(__file__).resolve().parents[2] / 'app' / 'e2e' / 'assets' / 'blend' / 'make_mat_scene.py'
REF = {'object': 'Cube', 'modifier': '', 'group': 'CW_Mat', 'material': 'CW_Mat'}
BASE = {'node': 'BSDF', 'socket': 'Base Color', 'dir': 'in', 'index': 0}
TINT = {'node': 'Tint', 'socket': 'Color', 'dir': 'out', 'index': 0}


def _tree(reply):
    return next(g for g in reply['scene']['matTrees'] if g['name'] == 'CW_Mat')


def _node(reply, name):
    return next(n for n in _tree(reply)['nodes'] if n['name'] == name)


def _png(path):
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest() if os.path.exists(path) else None


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class MaterialNodes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-matnodes-')
        cls.blend = os.path.join(cls.tmp, 'mat.blend')
        subprocess.run([PY, str(MAKE), '--', cls.blend], check=True, capture_output=True, timeout=300)
        g = lambda s: {'work': 'w', 'seq': s}  # noqa: E731
        ev = {'type': 'evaluate', 'measures': ['area']}
        st = {'type': 'state'}
        rd = lambda k: {'type': 'render', 'engine': 'EEVEE', 'samples': 4, 'width': 96, 'height': 64, 'out': os.path.join(cls.tmp, 'r%d.png' % k)}  # noqa: E731
        add = {'op': 'node-add', 'ref': REF, 'type': 'ShaderNodeInvert', 'name': 'CW_Invert', 'location': [-100, 300], 'inputs': [{'index': 0, 'value': 0.25}]}
        reqs = [
            {'type': 'open', 'path': cls.blend}, {'type': 'read'}, dict(ev), dict(st), rd(0),
            # 5 색 값 · 6 읽기 · 7 평가 · 8 렌더
            {'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'BSDF', 'socket': 0, 'value': [0.05, 0.9, 0.1, 1.0]}]}, {'type': 'read'}, dict(ev), rd(1),
            # 9 숫자 값(거칠기) · 10 읽기
            {'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'BSDF', 'socket': _ROUGH, 'value': 0.125}]}, {'type': 'read'},
            # 11 잇기(Tint → Base Color) · 12 읽기 · 13 평가
            {'type': 'edit', 'edits': [{'op': 'link', 'ref': REF, 'from': TINT, 'to': BASE}]}, {'type': 'read'}, dict(ev),
            # 14 RGB 노드의 출력 값 · 15 읽기
            {'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'Tint', 'socket': 0, 'out': True, 'value': [0.2, 0.3, 0.4, 1.0]}]}, {'type': 'read'},
            # 16 끊기 · 17 읽기
            {'type': 'edit', 'edits': [{'op': 'unlink', 'ref': REF, 'from': TINT, 'to': BASE}]}, {'type': 'read'},
            # 18 되돌리기 묻기(노드 더하기) · 19 더하기 · 20 읽기
            {'type': 'invert', 'edits': [add]}, {'type': 'edit', 'edits': [add]}, {'type': 'read'},
            # 21 설정(Mix blend_type) 되돌리기 묻기 · 22 설정 · 23 읽기
            {'type': 'invert', 'edits': [{'op': 'node-setting', 'ref': REF, 'node': 'Blend', 'prop': 'blend_type', 'value': 'MULTIPLY'}]},
            {'type': 'edit', 'edits': [{'op': 'node-setting', 'ref': REF, 'node': 'Blend', 'prop': 'blend_type', 'value': 'MULTIPLY'}]}, {'type': 'read'},
            # 24 Tint 빼기 되돌리기(출력 값 포함) · 25 빼기 · 26 읽기
            {'type': 'invert', 'edits': [{'op': 'node-remove', 'ref': REF, 'node': 'Tint'}]}, {'type': 'edit', 'edits': [{'op': 'node-remove', 'ref': REF, 'node': 'Tint'}]}, {'type': 'read'},
            # 27 색 램프는 빼지 않음 · 28 GN 전용 노드는 재질에 못 더함 · 29 끄기 · 30 읽기
            {'type': 'invert', 'edits': [{'op': 'node-remove', 'ref': REF, 'node': 'Ramp'}]},
            {'type': 'invert', 'edits': [{'op': 'node-add', 'ref': REF, 'type': 'GeometryNodeMeshCube', 'name': 'X'}]},
            {'type': 'edit', 'edits': [{'op': 'node-mute', 'ref': REF, 'node': 'Blend', 'mute': True}]}, {'type': 'read'},
            # 31 없는 재질
            {'type': 'edit', 'edits': [{'op': 'set-input', 'ref': dict(REF, material='Nope', group='Nope'), 'node': 'BSDF', 'socket': 0, 'value': [0, 0, 0, 1]}]},
        ]
        seq = 1
        for i, r in enumerate(reqs):
            if r['type'] in ('edit',):
                seq += 1
            r['id'], r['gen'] = i, g(seq)
        cls.r = run(reqs)

    def test_read_gives_the_real_shader_tree(self):
        sc = self.r[1]['scene']
        self.assertEqual([g['name'] for g in sc['matTrees']], ['CW_Mat'])          # 쓰는 재질만(CW_Unused는 어느 물체도 안 씀)
        t = _tree(self.r[1])
        self.assertEqual(t['material'], 'CW_Mat'); self.assertEqual(t['users'], ['Cube'])
        self.assertEqual(sorted(n['name'] for n in t['nodes']), ['BSDF', 'Blend', 'Out', 'Ramp', 'Tint'])
        self.assertEqual(len(t['links']), 1)
        self.assertEqual(t['links'][0]['from']['node'], 'BSDF'); self.assertEqual(t['links'][0]['to']['node'], 'Out')
        bsdf = _node(self.r[1], 'BSDF')
        self.assertEqual(bsdf['type'], 'ShaderNodeBsdfPrincipled')
        base = bsdf['inputs'][0]
        self.assertEqual((base['name'], base['type'], base['editable']), ('Base Color', 'RGBA', True))
        for a, b in zip(base['value'], [0.1, 0.2, 0.8, 1.0]):
            self.assertAlmostEqual(a, b, places=5)
        self.assertEqual(len(bsdf['at']), 2)
        blend = _node(self.r[1], 'Blend')
        self.assertEqual(blend['settings']['blend_type']['value'], 'MIX'); self.assertIn('MULTIPLY', blend['settings']['blend_type']['choices'])
        self.assertEqual(blend['settings']['data_type']['value'], 'RGBA')
        self.assertTrue(any(s.get('off') for s in blend['inputs']))                 # Mix(색)에서 Blender가 안 보이는 숫자·벡터 소켓
        self.assertTrue(any(not s.get('off') for s in blend['inputs']))
        self.assertAlmostEqual(_node(self.r[1], 'Tint')['outputs'][0]['value'][0], 0.9, places=5)

    def test_colour_value_changes_blender_viewport_and_render(self):
        self.assertTrue(self.r[5]['ok'], self.r[5])
        for a, b in zip(_node(self.r[6], 'BSDF')['inputs'][0]['value'], [0.05, 0.9, 0.1, 1.0]):
            self.assertAlmostEqual(a, b, places=5)                                   # Blender에서 다시 읽은 값
        m0 = next(m for m in self.r[2]['meshes'] if m['object'] == 'Cube')['material']
        m1 = next(m for m in self.r[7]['meshes'] if m['object'] == 'Cube')['material']
        self.assertAlmostEqual(m0['color'][2], 0.8, places=3); self.assertAlmostEqual(m1['color'][1], 0.9, places=3)   # 3D 화면이 쓰는 색이 따라감
        a, b = _png(os.path.join(self.tmp, 'r0.png')), _png(os.path.join(self.tmp, 'r1.png'))
        if not (self.r[4]['ok'] and self.r[8]['ok'] and a and b):
            self.skipTest('이 기계에서는 EEVEE 렌더가 안 됨: %s' % (self.r[4].get('error') or self.r[8].get('error')))
        self.assertNotEqual(a, b)                                                    # 진짜 Blender가 그린 그림이 달라짐

    def test_number_link_output_value_unlink(self):
        self.assertTrue(all(self.r[i]['ok'] for i in (9, 11, 14, 16)), [self.r[i] for i in (9, 11, 14, 16)])
        self.assertAlmostEqual(_node(self.r[10], 'BSDF')['inputs'][_ROUGH]['value'], 0.125, places=6)
        t = _tree(self.r[12])
        self.assertEqual(len(t['links']), 2); self.assertTrue(_node(self.r[12], 'BSDF')['inputs'][0]['linked'])
        self.assertTrue(next(m for m in self.r[13]['meshes'] if m['object'] == 'Cube')['material'].get('approx'))   # 이어진 색은 '어림'이라고 말함
        self.assertAlmostEqual(_node(self.r[15], 'Tint')['outputs'][0]['value'][2], 0.4, places=5)
        self.assertEqual(len(_tree(self.r[17])['links']), 1)

    def test_add_setting_remove_with_exact_inverses(self):
        self.assertEqual(self.r[18]['inverses'], [{'op': 'node-remove', 'ref': REF, 'node': 'CW_Invert'}])
        self.assertTrue(self.r[19]['ok'], self.r[19])
        inv = _node(self.r[20], 'CW_Invert')
        self.assertEqual(inv['type'], 'ShaderNodeInvert'); self.assertAlmostEqual(inv['inputs'][0]['value'], 0.25, places=6)
        self.assertEqual(self.r[21]['inverses'][0]['value'], 'MIX')
        self.assertEqual(_node(self.r[23], 'Blend')['settings']['blend_type']['value'], 'MULTIPLY')
        back = self.r[24]['inverses'][0]
        self.assertEqual((back['op'], back['type'], back['name']), ('node-add', 'ShaderNodeRGB', 'Tint'))
        self.assertAlmostEqual(back['outputs'][0]['value'][2], 0.4, places=5)        # 출력에 든 색까지 되살림
        self.assertNotIn('Tint', [n['name'] for n in _tree(self.r[26])['nodes']])
        self.assertFalse(self.r[27]['ok']); self.assertEqual(self.r[27]['code'], 'unsupported')   # 색 램프
        self.assertFalse(self.r[28]['ok'])                                           # GN 노드는 재질 트리에 못 더함
        self.assertTrue(_node(self.r[30], 'Blend').get('mute'))
        self.assertFalse(self.r[31]['ok']); self.assertEqual(self.r[31]['code'], 'not-found')

    def test_inverse_roundtrip_restores_state(self):
        '''편집 → 되돌리는 편집 → 장면 지문이 처음과 같음(재질 노드 트리가 지문에 드는지도 같이 확인: 편집 뒤에는 다름).'''
        g = lambda s: {'work': 'w', 'seq': s}  # noqa: E731
        rm = {'op': 'node-remove', 'ref': REF, 'node': 'Tint'}
        r = run([{'id': 0, 'gen': g(1), 'type': 'open', 'path': self.blend}, {'id': 1, 'gen': g(1), 'type': 'read'},
                 {'id': 2, 'gen': g(1), 'type': 'invert', 'edits': [rm]}, {'id': 3, 'gen': g(2), 'type': 'edit', 'edits': [rm]}, {'id': 4, 'gen': g(2), 'type': 'read'}])
        back = r[2]['inverses'][0]
        r2 = run([{'id': 0, 'gen': g(1), 'type': 'open', 'path': self.blend}, {'id': 3, 'gen': g(2), 'type': 'edit', 'edits': [rm]},
                  {'id': 5, 'gen': g(3), 'type': 'edit', 'edits': [back]}, {'id': 6, 'gen': g(3), 'type': 'read'}])
        strip = lambda t: {'nodes': sorted([(n['name'], n['type'], str(n['inputs']), str(n['outputs']), str(n.get('settings'))) for n in t['nodes']]), 'links': sorted(str(l) for l in t['links'])}  # noqa: E731
        self.assertNotEqual(strip(_tree(r[1])), strip(_tree(r[4])))
        self.assertEqual(strip(_tree(r[1])), strip(_tree(r2[6])))

    def test_linked_colour_reaches_blenders_own_render(self):
        """RGB 노드를 Base Color에 잇고 그 값을 바꾸면 진짜 Blender(EEVEE)가 그린 그림이 달라짐 — 앱의 3D 화면·Solid 그림은 이어진 색을 어림하지만 Blender 그림은 그대로 계산."""
        g = lambda s: {'work': 'w', 'seq': s}  # noqa: E731
        rd = lambda k: {'type': 'render', 'engine': 'EEVEE', 'samples': 4, 'width': 96, 'height': 64, 'out': os.path.join(self.tmp, 'l%d.png' % k)}  # noqa: E731
        r = run([{'id': 0, 'gen': g(1), 'type': 'open', 'path': self.blend},
                 {'id': 1, 'gen': g(2), 'type': 'edit', 'edits': [{'op': 'link', 'ref': REF, 'from': TINT, 'to': BASE}]}, dict(rd(0), id=2, gen=g(2)),
                 {'id': 3, 'gen': g(3), 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'Tint', 'socket': 0, 'out': True, 'value': [0.02, 0.02, 0.95, 1.0]}]}, dict(rd(1), id=4, gen=g(3))])
        a, b = _png(os.path.join(self.tmp, 'l0.png')), _png(os.path.join(self.tmp, 'l1.png'))
        if not (r[2]['ok'] and r[4]['ok'] and a and b):
            self.skipTest('이 기계에서는 EEVEE 렌더가 안 됨: %s' % (r[2].get('error') or r[4].get('error')))
        self.assertNotEqual(a, b)
        self.assertNotIn(a, (_png(os.path.join(self.tmp, 'r0.png')), _png(os.path.join(self.tmp, 'r1.png'))))


_ROUGH = 2  # Principled BSDF: Base Color 0 · Metallic 1 · Roughness 2 (Blender 4.x / 5.x)

if __name__ == '__main__':
    unittest.main()
