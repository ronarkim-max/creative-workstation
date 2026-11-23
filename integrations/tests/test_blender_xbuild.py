"""AI-XBUILD-01(사용자 11-18 22:57 "맥스랑 블렌더랑 터디랑 다 연결이 된 작품") — AI 짓기의 앱 안 Blender 부분을 **진짜 Blender**(bpy)로:
시험 장면(app/e2e/assets/blend/test-gn-scene.blend — Geometry Nodes가 있는 장면)에서 여러 구조 편집(새 물체 + 그 물체에 수정자 — 앞 편집에 기대는 것)의
되돌리기를 **차례로** 만들고(장면은 그대로), 편집을 적용하면 스펙대로 지어지고 실제 평가가 달라지며, 되돌리기를 거꾸로 적용하면 처음 지문.
bpy가 없으면 건너뜀(통과 아님).
"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, run  # noqa: E402

EXAMPLE = pathlib.Path(__file__).resolve().parents[2] / 'app' / 'e2e' / 'assets' / 'blend' / 'test-gn-scene.blend'
EDITS = [
    {'op': 'obj-add', 'kind': 'uv-sphere', 'name': 'Breath', 'location': [0, 0, 1.5], 'scale': [0.6, 0.6, 0.6]},
    {'op': 'mod-add', 'object': 'Breath', 'type': 'WAVE', 'name': 'Wave', 'props': {'height': 0.4}},
    {'op': 'mod-add', 'object': 'Branches', 'type': 'SUBSURF', 'name': 'Smooth', 'props': {'levels': 1}},
]


def g(seq):
    return {'work': 'xb', 'seq': seq}


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class XBuildRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert EXAMPLE.is_file(), EXAMPLE
        cls.first = run([{'id': 1, 'gen': g(1), 'type': 'open', 'path': str(EXAMPLE)}, {'id': 2, 'gen': g(1), 'type': 'state'},
                         {'id': 3, 'gen': g(1), 'type': 'invert', 'edits': EDITS}, {'id': 4, 'gen': g(1), 'type': 'state'},
                         {'id': 5, 'gen': g(1), 'type': 'evaluate', 'measures': ['area', 'vertex-count']}])
        inv = cls.first[3]['inverses'] if cls.first[3]['ok'] else []
        cls.r = run([{'id': 1, 'gen': g(2), 'type': 'open', 'path': str(EXAMPLE)}, {'id': 2, 'gen': g(2), 'type': 'state'},
                     {'id': 3, 'gen': g(2), 'type': 'edit', 'edits': EDITS}, {'id': 4, 'gen': g(2), 'type': 'state'}, {'id': 5, 'gen': g(2), 'type': 'read'},
                     {'id': 6, 'gen': g(2), 'type': 'evaluate', 'measures': ['area', 'vertex-count']},
                     {'id': 7, 'gen': g(2), 'type': 'edit', 'edits': list(reversed(inv))}, {'id': 8, 'gen': g(2), 'type': 'state'}])

    def test_chained_inverses_without_changing_the_scene(self):
        self.assertTrue(self.first[3]['ok'], self.first[3])
        self.assertEqual(len(self.first[3]['inverses']), len(EDITS))
        self.assertEqual(self.first[2]['hash'], self.first[4]['hash'], '되돌리기 묻기는 장면을 바꾸지 않음(여러 편집도)')
        # 새 물체에 단 수정자의 되돌리기 = 그 수정자 빼기(앞 편집이 들어간 장면에서 만들어짐)
        self.assertEqual(self.first[3]['inverses'][1]['op'], 'mod-remove')
        self.assertEqual(self.first[3]['inverses'][0]['op'], 'obj-remove')

    def test_builds_as_spec_then_undoes_to_the_same_scene(self):
        r = self.r
        for i in range(1, 9):
            self.assertTrue(r[i]['ok'], (i, r[i]))
        objs = {o['name']: o for o in r[5]['scene']['objects']}
        self.assertIn('Breath', objs)
        self.assertIn('Wave', [m['name'] for m in objs['Breath']['modifiers']])
        self.assertIn('Smooth', [m['name'] for m in objs['Branches']['modifiers']])
        self.assertNotEqual(r[2]['hash'], r[4]['hash'])
        before = {m['object'] + m['name']: m['value'] for m in self.first[5]['measures']}
        after = {m['object'] + m['name']: m['value'] for m in r[6]['measures']}
        self.assertNotEqual(before.get('Branchesvertex-count'), after.get('Branchesvertex-count'), '수정자가 실제 평가를 바꿈')
        self.assertEqual(r[2]['hash'], r[8]['hash'], '되돌리기를 거꾸로 적용하면 처음 지문')


if __name__ == '__main__':
    unittest.main()
