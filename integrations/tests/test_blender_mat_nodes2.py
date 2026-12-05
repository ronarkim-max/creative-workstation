"""MAT-NODES-02(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" · 11-22 13:48 "병렬로 빨리" — MAT-NODES-01이 '하지 않은 것'으로 적은 색 램프·곡선·숫자/참거짓 설정) —
내장 Blender 사이드카가 **색 램프(점 자리·색·보간)·곡선 점(RGB Curves·Float Curve)·숫자/참거짓 노드 설정**을 실제로 읽고 고치는지 **진짜 Blender**(bpy 모듈)로 확인.
bpy가 없으면 건너뜀(통과 아님).

장면: app/e2e/assets/blend/make_mat_scene.py(MAT-NODES-01과 같은 것) 위에 이 시험이 Curve(RGB Curves)·FCurve(Float Curve)를 더하고 Ramp.Color → Curve.Color → BSDF.Base Color로 잇는다.
확인: read가 램프·곡선·설정을 줌 · 편집 → 다시 읽은 값이 그대로 · 되돌리기(invert)가 편집 전 상태 전부 · 되돌리는 편집으로 처음 상태 ·
EEVEE 그림이 램프·곡선 편집마다 달라짐(못 그리는 기계면 그 부분만 건너뜀) · 되살릴 수 없는 편집(같은 자리 점·범위 밖 점·곡선 수 다름·종류 틀린 값·GN 트리의 설정)은 거절.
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
MORE = '''
import sys, bpy
p = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.open_mainfile(filepath=p)
t = bpy.data.materials['CW_Mat'].node_tree
c = t.nodes.new('ShaderNodeRGBCurve'); c.name = 'Curve'; c.location = (-200, 200)
f = t.nodes.new('ShaderNodeFloatCurve'); f.name = 'FCurve'; f.location = (-200, -400)
r = t.nodes['Ramp']; r.inputs[0].default_value = 0.5
t.links.new(r.outputs[0], c.inputs[1]); t.links.new(c.outputs[0], t.nodes['BSDF'].inputs[0])
bpy.ops.wm.save_mainfile(filepath=p)
'''
RAMP = {'interp': 'CONSTANT', 'mode': 'RGB', 'hue': 'NEAR', 'points': [
    {'pos': 0.0, 'color': [0.0, 0.0, 0.0, 1.0]}, {'pos': 0.25, 'color': [0.9, 0.05, 0.05, 1.0]}, {'pos': 0.75, 'color': [1.0, 1.0, 1.0, 1.0]}]}
DIAG = [{'x': 0.0, 'y': 0.0, 'h': 'AUTO'}, {'x': 1.0, 'y': 1.0, 'h': 'AUTO'}]
BENT = [{'x': 0.0, 'y': 0.0, 'h': 'AUTO'}, {'x': 0.4, 'y': 0.9, 'h': 'VECTOR'}, {'x': 1.0, 'y': 1.0, 'h': 'AUTO_CLAMPED'}]
CURVES = [list(DIAG), list(DIAG), list(DIAG), BENT]                      # R · G · B · 합친 것(C) — 합친 것만 휨


def _node(reply, name):
    t = next(g for g in reply['scene']['matTrees'] if g['name'] == 'CW_Mat')
    return next(n for n in t['nodes'] if n['name'] == name)


def _png(path):
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest() if os.path.exists(path) else None


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class RampCurveSettings(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-matnodes2-')
        cls.blend = os.path.join(cls.tmp, 'mat.blend')
        subprocess.run([PY, str(MAKE), '--', cls.blend], check=True, capture_output=True, timeout=300)
        subprocess.run([PY, '-c', MORE, '--', cls.blend], check=True, capture_output=True, timeout=300)
        g = lambda s: {'work': 'w', 'seq': s}  # noqa: E731
        rd = lambda k: {'type': 'render', 'engine': 'EEVEE', 'samples': 4, 'width': 96, 'height': 64, 'out': os.path.join(cls.tmp, 'r%d.png' % k)}  # noqa: E731
        ramp = {'op': 'ramp-set', 'ref': REF, 'node': 'Ramp', 'ramp': RAMP}
        curve = {'op': 'curve-set', 'ref': REF, 'node': 'Curve', 'curves': CURVES}
        fcurve = {'op': 'curve-set', 'ref': REF, 'node': 'FCurve', 'curves': [[{'x': 0.0, 'y': 1.0, 'h': 'AUTO'}, {'x': 1.0, 'y': 0.0, 'h': 'AUTO'}]]}
        clamp = {'op': 'node-prop', 'ref': REF, 'node': 'Blend', 'prop': 'clamp_factor', 'value': False}
        reqs = [
            {'type': 'open', 'path': cls.blend}, {'type': 'read'}, rd(0),                                  # 0 1 2
            {'type': 'invert', 'edits': [ramp]}, {'type': 'edit', 'edits': [ramp]}, {'type': 'read'}, rd(1),  # 3 4 5 6
            {'type': 'invert', 'edits': [curve]}, {'type': 'edit', 'edits': [curve]}, {'type': 'read'}, rd(2),  # 7 8 9 10
            {'type': 'invert', 'edits': [fcurve]}, {'type': 'edit', 'edits': [fcurve]}, {'type': 'read'},  # 11 12 13
            {'type': 'invert', 'edits': [clamp]}, {'type': 'edit', 'edits': [clamp]}, {'type': 'read'},    # 14 15 16
            # 17~24 거절: 같은 자리 점 · 범위 밖 곡선 점 · 곡선 수 다름 · 참거짓 자리에 숫자 · 없는 설정 · 램프 아닌 노드 · 점 33개 · 보간 이름 틀림
            {'type': 'invert', 'edits': [dict(ramp, ramp=dict(RAMP, points=[{'pos': 0.5, 'color': [0, 0, 0, 1]}, {'pos': 0.5, 'color': [1, 1, 1, 1]}]))]},
            {'type': 'invert', 'edits': [dict(curve, curves=[list(DIAG), list(DIAG), list(DIAG), [{'x': 0.0, 'y': 0.0, 'h': 'AUTO'}, {'x': 1.0, 'y': 1.4, 'h': 'AUTO'}]])]},
            {'type': 'invert', 'edits': [dict(curve, curves=[BENT])]},
            {'type': 'invert', 'edits': [dict(clamp, value=1)]},
            {'type': 'invert', 'edits': [dict(clamp, prop='nope')]},
            {'type': 'invert', 'edits': [dict(ramp, node='BSDF')]},
            {'type': 'invert', 'edits': [dict(ramp, ramp=dict(RAMP, points=[{'pos': i / 40.0, 'color': [0, 0, 0, 1]} for i in range(33)]))]},
            {'type': 'invert', 'edits': [dict(ramp, ramp=dict(RAMP, interp='SMOOTH'))]},
        ]
        seq = 1
        for i, r in enumerate(reqs):
            if r['type'] == 'edit':
                seq += 1
            r['id'], r['gen'] = i, g(seq)
        cls.r = run(reqs)

    def test_read_gives_ramp_curves_and_settings(self):
        r = _node(self.r[1], 'Ramp')['ramp']
        self.assertEqual((r['interp'], r['mode'], r['hue']), ('LINEAR', 'RGB', 'NEAR'))
        self.assertEqual([p['pos'] for p in r['points']], [0.0, 1.0])
        self.assertEqual(r['points'][1]['color'], [1.0, 1.0, 1.0, 1.0])
        c = _node(self.r[1], 'Curve')['curves']
        self.assertEqual(len(c['curves']), 4); self.assertEqual(c['clip'], [0.0, 0.0, 1.0, 1.0])
        self.assertEqual(c['curves'][3], DIAG)
        self.assertEqual(len(_node(self.r[1], 'FCurve')['curves']['curves']), 1)
        p = _node(self.r[1], 'Blend')['props']
        self.assertEqual(p['clamp_factor'], {'kind': 'BOOLEAN', 'value': True}); self.assertIn('clamp_result', p)
        self.assertIn('is_active_output', _node(self.r[1], 'Out')['props'])
        self.assertNotIn('ramp', _node(self.r[1], 'BSDF')); self.assertNotIn('props', _node(self.r[1], 'BSDF'))

    def test_ramp_edit_is_exact_and_undoable(self):
        self.assertTrue(self.r[4]['ok'], self.r[4])
        back = self.r[3]['inverses'][0]
        self.assertEqual(back, {'op': 'ramp-set', 'ref': REF, 'node': 'Ramp', 'ramp': _node(self.r[1], 'Ramp')['ramp']})   # 되돌리기 = 편집 전 램프 전부
        got = _node(self.r[5], 'Ramp')['ramp']
        self.assertEqual(got['interp'], 'CONSTANT'); self.assertEqual(len(got['points']), 3)
        for a, b in zip(got['points'], RAMP['points']):
            self.assertAlmostEqual(a['pos'], b['pos'], places=6)
            for x, y in zip(a['color'], b['color']):
                self.assertAlmostEqual(x, y, places=6)

    def test_curve_edit_is_exact_and_undoable(self):
        self.assertTrue(self.r[8]['ok'], self.r[8])
        self.assertEqual(self.r[7]['inverses'][0]['curves'], _node(self.r[1], 'Curve')['curves']['curves'])
        got = _node(self.r[9], 'Curve')['curves']['curves'][3]
        self.assertEqual([p['h'] for p in got], ['AUTO', 'VECTOR', 'AUTO_CLAMPED'])
        for a, b in zip(got, BENT):
            self.assertAlmostEqual(a['x'], b['x'], places=6); self.assertAlmostEqual(a['y'], b['y'], places=6)
        self.assertTrue(self.r[12]['ok'], self.r[12])
        f = _node(self.r[13], 'FCurve')['curves']['curves'][0]
        self.assertAlmostEqual(f[0]['y'], 1.0, places=6); self.assertAlmostEqual(f[1]['y'], 0.0, places=6)

    def test_number_bool_setting(self):
        self.assertEqual(self.r[14]['inverses'][0], {'op': 'node-prop', 'ref': REF, 'node': 'Blend', 'prop': 'clamp_factor', 'value': True})
        self.assertTrue(self.r[15]['ok'], self.r[15])
        self.assertIs(_node(self.r[16], 'Blend')['props']['clamp_factor']['value'], False)

    def test_unrestorable_edits_are_refused(self):
        for i in range(17, 25):
            self.assertFalse(self.r[i]['ok'], (i, self.r[i]))
        self.assertEqual(self.r[22]['code'], 'unsupported')                     # BSDF는 램프가 아님

    def test_eevee_picture_follows_ramp_and_curve(self):
        a, b, c = (_png(os.path.join(self.tmp, 'r%d.png' % k)) for k in (0, 1, 2))
        if not (self.r[2]['ok'] and self.r[6]['ok'] and self.r[10]['ok'] and a and b and c):
            self.skipTest('이 기계에서는 EEVEE 렌더가 안 됨: %s' % (self.r[2].get('error') or self.r[6].get('error')))
        self.assertNotEqual(a, b)                                               # 램프 → Curve → Base Color: 진짜 Blender 그림이 달라짐
        self.assertNotEqual(b, c)                                               # 곡선 점

    def test_inverse_edits_restore_the_first_state(self):
        g = lambda s: {'work': 'w', 'seq': s}  # noqa: E731
        ramp = {'op': 'ramp-set', 'ref': REF, 'node': 'Ramp', 'ramp': RAMP}
        curve = {'op': 'curve-set', 'ref': REF, 'node': 'Curve', 'curves': CURVES}
        clamp = {'op': 'node-prop', 'ref': REF, 'node': 'Blend', 'prop': 'clamp_factor', 'value': False}
        r = run([{'id': 0, 'gen': g(1), 'type': 'open', 'path': self.blend}, {'id': 1, 'gen': g(1), 'type': 'read'},
                 {'id': 2, 'gen': g(1), 'type': 'invert', 'edits': [ramp, curve, clamp]},
                 {'id': 3, 'gen': g(2), 'type': 'edit', 'edits': [ramp, curve, clamp]}, {'id': 4, 'gen': g(2), 'type': 'read'}])
        backs = r[2]['inverses']
        r2 = run([{'id': 0, 'gen': g(1), 'type': 'open', 'path': self.blend}, {'id': 3, 'gen': g(2), 'type': 'edit', 'edits': [ramp, curve, clamp]},
                  {'id': 5, 'gen': g(3), 'type': 'edit', 'edits': list(reversed(backs))}, {'id': 6, 'gen': g(3), 'type': 'read'}])
        self.assertTrue(r2[5]['ok'], r2[5])
        key = lambda rep: [(_node(rep, n).get('ramp'), _node(rep, n).get('curves'), _node(rep, n).get('props')) for n in ('Ramp', 'Curve', 'Blend')]  # noqa: E731
        self.assertNotEqual(key(r[1]), key(r[4]))
        self.assertEqual(key(r[1]), key(r2[6]))


if __name__ == '__main__':
    unittest.main()
