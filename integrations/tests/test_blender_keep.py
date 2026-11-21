"""AI-BLEND-KEEP-01(R4 남은 일 5번) — AI가 Blender MCP(execute_code)로 고친 앱 안 Blender 장면이 작품에 남는가를 **진짜 Blender**(bpy 모듈)로.
bpy가 없으면 건너뜀(통과 아님).

재현(고치기 전 원인): MCP 고침은 사이드카 **메모리 장면**만 바꾼다. 작품은 사본 이름 + 편집 기록만 가지므로, 다시 열 때(앱을 다시 켬·작품 열기·
사이드카가 다시 켜짐) 사본을 열고 기록을 다시 적용하면 AI가 지은 물체가 사라진다.
고침: ① 'mcp log'가 `dirty`(기록에 없는 MCP 고침이 메모리에 있음)를 알림 ② 'save' + copy=True = 지금 장면을 **새 파일**에 떠 둠
(연 사본·원본은 그대로 · 열린 파일도 그대로) → 앱이 그 새 사본을 작품에 기록. 다시 열면 그 사본에서 AI가 지은 것이 그대로.
"""
import os
import pathlib
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import ASSET, HAS_BPY, run, sha  # noqa: E402

CODE = "import bpy\nme = bpy.data.meshes.new('AI_Tower')\nob = bpy.data.objects.new('AI_Tower', me)\nbpy.context.scene.collection.objects.link(ob)\nob.location = (0.0, 0.0, 2.5)\n"


def names(reply):
    return [o['name'] for o in reply['scene']['objects']]


def mcp_code(i, g, code=CODE):
    return {'id': i, 'gen': g, 'type': 'mcp', 'action': 'command', 'command': {'type': 'execute_code', 'params': {'code': code}}}


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class KeepRealBlender(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='cw-keep-test-')
        self.copy = os.path.join(self.tmp, 'copy.blend')
        shutil.copyfile(ASSET, self.copy)
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def test_mcp_change_is_lost_when_the_copy_is_reopened(self):
        '''원인: MCP 고침은 메모리에만 — 같은 사본을 다시 열면(앱이 작품을 열 때 하는 일) 사라지고, 사본 파일은 그대로.'''
        before = sha(self.copy)
        g = lambda s: {'work': 'k', 'seq': s}  # noqa: E731
        r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': self.copy},
            mcp_code(2, g(1)),
            {'id': 3, 'gen': g(1), 'type': 'read'},
            {'id': 4, 'gen': g(2), 'type': 'open', 'path': self.copy},
            {'id': 5, 'gen': g(2), 'type': 'read'},
        ])
        self.assertTrue(r[2]['ok'] and r[2]['answer']['status'] == 'success', r[2])
        self.assertIn('AI_Tower', names(r[3]))
        self.assertNotIn('AI_Tower', names(r[5]))
        self.assertEqual(sha(self.copy), before)

    def test_keep_snapshots_mcp_scene_to_a_new_file(self):
        before = sha(self.copy)
        kept = os.path.join(self.tmp, 'kept.blend')
        g = lambda s: {'work': 'k', 'seq': s}  # noqa: E731
        r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': g(1), 'type': 'mcp', 'action': 'log'},
            mcp_code(3, g(1)),
            {'id': 4, 'gen': g(1), 'type': 'mcp', 'action': 'log'},
            {'id': 5, 'gen': g(1), 'type': 'save', 'path': kept, 'copy': True},
            {'id': 6, 'gen': g(1), 'type': 'read'},
            {'id': 7, 'gen': g(1), 'type': 'mcp', 'action': 'log'},
            # 떠 둔 뒤 MCP가 또 고치면 다시 dirty
            mcp_code(8, g(1), "import bpy\nbpy.data.objects['AI_Tower'].location.z = 4.0\n"),
            {'id': 9, 'gen': g(1), 'type': 'mcp', 'action': 'log'},
            # 다시 열기: 처음 사본 = AI 것 없음(기록이 진실) · 떠 둔 사본 = AI 것 그대로
            {'id': 10, 'gen': g(2), 'type': 'open', 'path': self.copy},
            {'id': 11, 'gen': g(2), 'type': 'read'},
            {'id': 12, 'gen': g(2), 'type': 'mcp', 'action': 'log'},
            {'id': 13, 'gen': g(3), 'type': 'open', 'path': kept},
            {'id': 14, 'gen': g(3), 'type': 'read'},
        ])
        self.assertTrue(all(r[i]['ok'] for i in r), r)
        self.assertFalse(r[2]['dirty'])
        self.assertTrue(r[4]['dirty'])
        self.assertIn('kept.blend', r[5]['note'])
        self.assertEqual(r[6]['scene']['file']['name'], 'copy.blend')  # 떠 두기는 열린 파일을 바꾸지 않음
        self.assertFalse(r[7]['dirty'])
        self.assertTrue(r[9]['dirty'])
        self.assertNotIn('AI_Tower', names(r[11]))
        self.assertFalse(r[12]['dirty'])  # 다시 열면 메모리 = 사본(+기록)
        self.assertIn('AI_Tower', names(r[14]))
        tower = next(o for o in r[14]['scene']['objects'] if o['name'] == 'AI_Tower')
        self.assertAlmostEqual(tower['location'][2], 2.5, places=4)  # 떠 둔 때의 값(그 뒤 고침은 안 들어감)
        self.assertEqual(sha(self.copy), before)  # 연 사본은 그대로
        self.assertNotEqual(sha(kept), before)

    def test_keep_refuses_without_open_scene(self):
        g = {'work': 'k', 'seq': 1}
        r = run([{'id': 1, 'gen': g, 'type': 'save', 'path': os.path.join(self.tmp, 'x.blend'), 'copy': True}])
        self.assertFalse(r[1]['ok'])
        self.assertFalse(os.path.exists(os.path.join(self.tmp, 'x.blend')))


if __name__ == '__main__':
    unittest.main()
