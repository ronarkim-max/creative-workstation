"""AI-FIRST-SCENE-01 — 내장 Blender 사이드카의 `close` 요청을 **진짜 Blender**(bpy 모듈)로 확인. bpy가 없으면 건너뜀(통과 아님).

확인: ① 사본을 열고 고친 뒤 close → 장면이 비어(물체 0) 다음 read는 '먼저 open'으로 거절
② close는 디스크의 사본을 바꾸지 않음(지문 그대로) · ③ 다시 open하면 처음 장면이 그대로 읽힘
"""
import os
import pathlib
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import ASSET, HAS_BPY, REF, run, sha  # noqa: E402


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class CloseRealBlender(unittest.TestCase):
    def test_close_empties_scene_and_keeps_copy(self):
        tmp = tempfile.mkdtemp(prefix='cw-close-test-')
        copy = os.path.join(tmp, 'copy.blend')
        shutil.copyfile(ASSET, copy)
        before = sha(copy)
        g = lambda seq: {'work': 'cl', 'seq': seq}  # noqa: E731
        r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': copy},
            {'id': 2, 'gen': g(2), 'type': 'read'},
            {'id': 20, 'gen': g(2), 'type': 'state'},
            {'id': 3, 'gen': g(3), 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 1.7}]},
            {'id': 30, 'gen': g(3), 'type': 'state'},
            {'id': 4, 'gen': g(4), 'type': 'close'},
            {'id': 5, 'gen': g(5), 'type': 'read'},
            {'id': 6, 'gen': g(6), 'type': 'open', 'path': copy},
            {'id': 7, 'gen': g(7), 'type': 'read'},
            {'id': 70, 'gen': g(7), 'type': 'state'},
        ])
        self.assertTrue(r[1]['ok'] and r[2]['ok'] and r[3]['ok'], r)
        self.assertTrue(r[4]['ok'], r[4]); self.assertIn('closed copy.blend', r[4]['note'])
        self.assertFalse(r[5]['ok']); self.assertIn('먼저 open', r[5]['error'])
        self.assertEqual(sha(copy), before)  # 디스크 사본은 그대로(고친 값은 저장하지 않음)
        self.assertTrue(r[7]['ok'])
        names = lambda rep: sorted(o['name'] for o in rep['scene']['objects'])  # noqa: E731
        self.assertEqual(names(r[7]), names(r[2]))
        self.assertNotEqual(r[30]['hash'], r[20]['hash'])  # 고친 값이 장면 상태에 들어갔음(비교가 일하는지)
        self.assertEqual(r[70]['hash'], r[20]['hash'])  # 다시 열면 처음 상태(1.7로 바꾼 것은 사라짐 — close가 저장하지 않음)


if __name__ == '__main__':
    unittest.main()
