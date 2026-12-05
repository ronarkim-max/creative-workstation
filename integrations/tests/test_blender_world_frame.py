"""WORLD-TIME-01(사용자 2026-11-21 15:27 "모든 워크스테이션에서 다 호환이 되는 그 월드 타임라인") 사이드카 frame 요청 시험 — 진짜 Blender(bpy 모듈).

확인하는 것: 월드 타임라인의 초 → 장면 프레임(frame_start + 초 × fps) · 키프레임으로 움직이는 물체의 평가 메시가 그 시간의 자리로 옴 ·
틀린 요청은 거절 · 열린 장면이 없으면 거절.
"""
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

MAKE = '''import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.fps = 24; s.render.fps_base = 1.0; s.frame_start = 1; s.frame_end = 240
me = bpy.data.meshes.new("M"); me.from_pydata([(0,0,0),(1,0,0),(0,1,0)], [], [(0,1,2)])
ob = bpy.data.objects.new("Mover", me); s.collection.objects.link(ob)
ob.location = (0, 0, 0); ob.keyframe_insert("location", frame=1)
ob.location = (0, 0, 10); ob.keyframe_insert("location", frame=49)
for fc in ob.animation_data.action.fcurves if hasattr(ob.animation_data.action, "fcurves") else []:
    for k in fc.keyframe_points: k.interpolation = "LINEAR"
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])
'''


def top_z(reply):
    zs = [v for m in reply['meshes'] if m['object'] == 'Mover' for v in m['positions'][2::3]]
    return max(zs)


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class WorldFrame(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-frame-')
        cls.scene = os.path.join(cls.tmp, 'mover.blend')
        subprocess.run([PY, '-c', MAKE, cls.scene], check=True, capture_output=True, timeout=180)
        g = {'work': 'w1', 'seq': 1}
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'frame', 'seconds': 1},                    # 열기 전
            {'id': 2, 'gen': g, 'type': 'open', 'path': cls.scene},
            {'id': 3, 'gen': g, 'type': 'frame', 'seconds': 0},
            {'id': 4, 'gen': g, 'type': 'evaluate'},
            {'id': 5, 'gen': g, 'type': 'frame', 'seconds': 2},                    # 1 + 2×24 = 49 → z = 10
            {'id': 6, 'gen': g, 'type': 'evaluate'},
            {'id': 7, 'gen': g, 'type': 'frame', 'seconds': 100},                  # 끝 뒤: 마지막 키 값 그대로
            {'id': 8, 'gen': g, 'type': 'evaluate'},
            {'id': 9, 'gen': g, 'type': 'frame', 'seconds': -1},
            {'id': 10, 'gen': g, 'type': 'frame'},
            {'id': 11, 'gen': g, 'type': 'frame', 'frame': 25},
            {'id': 12, 'gen': g, 'type': 'state'},
        ])

    def by(self, i):
        return self.r[i]

    def test_needs_open_scene(self):
        self.assertFalse(self.by(1)['ok']); self.assertEqual(self.by(1)['code'], 'bad-request')

    def test_seconds_to_frame(self):
        a, b = self.by(3), self.by(5)
        self.assertEqual((a['type'], a['frame'], a['fps'], a['start'], a['end']), ('framed', 1, 24.0, 1, 240))
        self.assertEqual(b['frame'], 49)
        self.assertEqual(self.by(7)['frame'], 2401)

    def test_animation_follows_world_time(self):
        self.assertAlmostEqual(top_z(self.by(4)), 0.0, places=4)
        self.assertAlmostEqual(top_z(self.by(6)), 10.0, places=4)
        self.assertAlmostEqual(top_z(self.by(8)), 10.0, places=4)

    def test_bad_requests_refused(self):
        for i in (9, 10):
            self.assertFalse(self.by(i)['ok']); self.assertEqual(self.by(i)['code'], 'bad-request')

    def test_frame_number_and_state(self):
        self.assertEqual(self.by(11)['frame'], 25)
        self.assertEqual(self.by(12)['state']['frame'], 25)


if __name__ == '__main__':
    unittest.main()
