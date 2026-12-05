"""VIEW3D-04(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — 여러 물체 함께 돌리기·크기 · 손잡이) 사이드카 시험 — 진짜 Blender(bpy 모듈) + 앱의 실제 계산(app/src/app/blend-multi.ts).

길: ① 진짜 사이드카가 평가해 준 물체 변환(세계 행렬·부모 공간) → ② 앱 계산(node로 blend-multi.ts commitAbout — 화면이 확정 때 쓰는 바로 그 함수)이 set-transform 목록을 냄 →
③ 그 목록을 편집 요청 **하나**로 진짜 사이드카에 → ④ 다시 평가한 세계 원점이 '중심 둘레로 90° 돈 자리'인지(부모가 돌아가 있는 Kid 포함) → ⑤ 되돌리는 값 요청 하나로 처음 메시.
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402
from test_blender_view3d import MAKE  # noqa: E402

APP = pathlib.Path(__file__).resolve().parents[2] / 'app'
NODE = shutil.which('node')
JS = '''
import { commitAbout, pivotOf } from './src/app/blend-multi.ts'
const sel = JSON.parse(process.argv[1]), kind = process.argv[2]
const t = kind === 'rotate' ? { kind: 'rotate', axis: 'z', delta: [0, 0, 0], angle: Math.PI / 2, factor: 1, rotAxis: [0, 0, 1] } : { kind: 'scale', axis: null, delta: [0, 0, 0], angle: 0, factor: 2, rotAxis: [0, 0, 1] }
console.log(JSON.stringify({ pivot: pivotOf(sel), out: commitAbout(sel, t) }))
'''


def origin(mesh):
    m = mesh['xform']['matrix']
    return [m[3], m[7], m[11]]


@unittest.skipUnless(HAS_BPY and NODE, 'bpy(Blender 모듈)와 node가 있어야 돎')
class View3DMulti(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-view3d4-')
        cls.copy = os.path.join(cls.tmp, 'scene.blend')
        subprocess.run([PY, '-c', MAKE, cls.copy], check=True, capture_output=True, timeout=180)
        cls.g = {'work': 'w1', 'seq': 1}
        cls.first = run([{'id': 1, 'gen': cls.g, 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': cls.g, 'type': 'evaluate'}])[2]

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def app(self, names, kind):
        sel = [{'object': n, 'x': next(m for m in self.first['meshes'] if m['object'] == n)['xform']} for n in names]
        out = subprocess.run([NODE, '--input-type=module', '-e', JS, json.dumps(sel), kind], cwd=APP, capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr[-2000:])
        return json.loads(out.stdout.strip().splitlines()[-1])

    def apply(self, edits):
        fwd = [{'op': 'set-transform', 'object': e['object'], 'what': e['what'], 'value': e['value']} for e in edits]
        back = [{'op': 'set-transform', 'object': e['object'], 'what': e['what'], 'value': e['before']} for e in reversed(edits)]
        g = self.g
        r = run([{'id': 1, 'gen': g, 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': g, 'type': 'edit', 'edits': fwd}, {'id': 3, 'gen': g, 'type': 'evaluate'},
                 {'id': 4, 'gen': g, 'type': 'edit', 'edits': back}, {'id': 5, 'gen': g, 'type': 'evaluate'}])
        for i in (2, 3, 4, 5):
            self.assertTrue(r[i]['ok'], r[i])
        return {m['object']: m for m in r[3]['meshes']}, {m['object']: m for m in r[5]['meshes']}

    def test_rotate_three_objects_about_their_median_lands_in_real_blender(self):
        names = ['Ball', 'Box', 'Kid']  # Kid's parent is turned 90° — its location lives in the parent's space
        a = self.app(names, 'rotate')
        self.assertIn('edits', a['out'], a)
        edits, p = a['out']['edits'], a['pivot']
        self.assertEqual(sorted({e['object'] for e in edits}), sorted(names))
        self.assertEqual(sorted({e['what'] for e in edits}), ['location', 'rotation'])
        before = {m['object']: m for m in self.first['meshes']}
        after, undone = self.apply(edits)
        for n in names:
            o = origin(before[n])
            d = [o[0] - p[0], o[1] - p[1], o[2] - p[2]]
            want = [p[0] - d[1], p[1] + d[0], p[2] + d[2]]  # +90° about world Z around the pivot
            for got, w in zip(origin(after[n]), want):
                self.assertAlmostEqual(got, w, places=4, msg=n)
            # the object's own axes turned 90° about world Z too: its world X axis is the old one rotated
            mb, ma = before[n]['xform']['matrix'], after[n]['xform']['matrix']
            self.assertAlmostEqual(ma[0], -mb[4], places=4, msg=n)
            self.assertAlmostEqual(ma[4], mb[0], places=4, msg=n)
            # the real evaluated mesh moved with it … and the inverse request brings the first mesh back
            self.assertNotEqual([round(v, 4) for v in after[n]['positions'][:30]], [round(v, 4) for v in before[n]['positions'][:30]], n)
            for x, y in zip(undone[n]['positions'], before[n]['positions']):
                self.assertAlmostEqual(x, y, places=4, msg=n)

    def test_scale_two_objects_grows_each_and_spreads_them_from_the_pivot(self):
        names = ['Ball', 'Box']
        a = self.app(names, 'scale')
        edits, p = a['out']['edits'], a['pivot']
        before = {m['object']: m for m in self.first['meshes']}
        after, undone = self.apply(edits)
        for n in names:
            o = origin(before[n])
            for got, c, q in zip(origin(after[n]), o, p):
                self.assertAlmostEqual(got, q + 2 * (c - q), places=4, msg=n)
            self.assertEqual([round(v, 4) for v in after[n]['xform']['scale']], [2.0, 2.0, 2.0], n)
            zb = [v for i, v in enumerate(before[n]['positions']) if i % 3 == 2]
            za = [v for i, v in enumerate(after[n]['positions']) if i % 3 == 2]
            self.assertAlmostEqual(max(za) - min(za), 2 * (max(zb) - min(zb)), places=3, msg=n)  # the real mesh is twice as tall
            for x, y in zip(undone[n]['positions'], before[n]['positions']):
                self.assertAlmostEqual(x, y, places=4, msg=n)


FAMILY = MAKE.replace("bpy.ops.wm.save_as_mainfile", """bpy.ops.mesh.primitive_cube_add(size=1, location=(-4, 0, 0.5)); dad = bpy.context.object; dad.name = 'Dad'; dad.rotation_euler = (0, 0, 0.4)
bpy.ops.mesh.primitive_cube_add(size=0.5, location=(-4, 2, 0.5)); son = bpy.context.object; son.name = 'Son'; son.parent = dad; son.matrix_parent_inverse = dad.matrix_world.inverted()
bpy.ops.mesh.primitive_cube_add(size=0.25, location=(-4, 3, 0.5)); gr = bpy.context.object; gr.name = 'Grand'; gr.parent = son; gr.matrix_parent_inverse = son.matrix_world.inverted()
bpy.ops.wm.save_as_mainfile""", 1)


@unittest.skipUnless(HAS_BPY and NODE, 'bpy(Blender 모듈)와 node가 있어야 돎')
class View3DParentChild(View3DMulti):
    """부모·자식·손자를 함께 골라 돌리기 — Blender처럼 자식은 건너뛰고 부모를 따라 한 번만 돎(예전: 자식이 자기 값도 바뀌어 두 번)."""
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-view3d4-fam-')
        cls.copy = os.path.join(cls.tmp, 'scene.blend')
        subprocess.run([PY, '-c', FAMILY, cls.copy], check=True, capture_output=True, timeout=180)
        cls.g = {'work': 'w1', 'seq': 1}
        cls.first = run([{'id': 1, 'gen': cls.g, 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': cls.g, 'type': 'evaluate'}])[2]

    test_rotate_three_objects_about_their_median_lands_in_real_blender = None
    test_scale_two_objects_grows_each_and_spreads_them_from_the_pivot = None

    def test_sidecar_gives_the_ancestor_chain(self):
        by = {m['object']: m for m in self.first['meshes']}
        self.assertEqual(by['Son']['xform'].get('parents'), ['Dad'])
        self.assertEqual(by['Grand']['xform'].get('parents'), ['Son', 'Dad'])
        self.assertNotIn('parents', by['Dad']['xform'])

    def test_parent_child_and_grandchild_picked_together_move_once_like_blender(self):
        names = ['Son', 'Dad', 'Grand', 'Box']  # Box: unrelated — still turns about the pivot
        a = self.app(names, 'rotate')
        self.assertIn('edits', a['out'], a)
        edits, p = a['out']['edits'], a['pivot']
        self.assertEqual(sorted({e['object'] for e in edits}), ['Box', 'Dad'])  # the child and grandchild keep their own values
        before = {m['object']: m for m in self.first['meshes']}
        o_dad, o_box = origin(before['Dad']), origin(before['Box'])
        for got, w in zip(p, [(o_dad[i] + o_box[i]) / 2 for i in range(3)]):  # pivot = median of what really moves
            self.assertAlmostEqual(got, w, places=5)
        after, undone = self.apply(edits)
        for n in ['Dad', 'Son', 'Grand', 'Box']:
            o = origin(before[n])
            d = [o[0] - p[0], o[1] - p[1], o[2] - p[2]]
            want = [p[0] - d[1], p[1] + d[0], p[2] + d[2]]  # exactly +90° about world Z around the pivot — once (not 180° for the child)
            for got, w in zip(origin(after[n]), want):
                self.assertAlmostEqual(got, w, places=4, msg=n)
            mb, ma = before[n]['xform']['matrix'], after[n]['xform']['matrix']
            self.assertAlmostEqual(ma[0], -mb[4], places=4, msg=n)
            self.assertAlmostEqual(ma[4], mb[0], places=4, msg=n)
            for x, y in zip(undone[n]['positions'], before[n]['positions']):
                self.assertAlmostEqual(x, y, places=4, msg=n)


if __name__ == '__main__':
    unittest.main()
