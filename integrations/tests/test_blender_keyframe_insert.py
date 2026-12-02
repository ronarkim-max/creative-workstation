"""VIEW3D-05 ④(FINAL 3절 '키프레임을 월드 레인으로' — 사용자 승인) — 앱의 I(키프레임) 순서를 **진짜 Blender**(bpy 모듈)로. bpy가 없으면 건너뜀(통과 아님).

앱(app/src/app/blend-keyframe.ts)이 하는 순서 그대로:
  월드 2초 → frame 요청(장면 프레임 49) → 평가의 xform(지금 값) → 9곡선 '묻기' invert(그 전 곡선 = null) → fcurve-set 9개 + 되돌리기를 edit 한 번
  → 월드 4초(97)에서 set-transform z=1 → 다시 invert(이제 점 하나) → 점 둘 곡선 edit
확인: ① 앱이 만든 점 모양(Bezier · AUTO · AUTO_CLAMPED 손잡이)을 Blender가 받음 · rotation_euler 경로 · 액션·슬롯이 생김(Blender 5 slotted action)
② 두 점 사이 3초(73)에서 평가 위치 z가 0과 1 사이(곡선이 실제로 시간을 따라 움직임) · 49·97에서 정확히 0·1
③ 되돌리기 짝을 거꾸로 보내면(실행 취소) 장면 지문이 처음과 같음.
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

MAKE = '''
import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene; s.render.fps = 24; s.frame_start = 1; s.frame_end = 250
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); bpy.context.object.name = 'Box'
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])
'''
PATHS = [('location', 'location'), ('rotation', 'rotation_euler'), ('scale', 'scale')]


def row(frame, v):  # blend-keyframe.ts withKey(null, …)과 같은 모양
    return [frame, v, 'BEZIER', 'AUTO', 'AUTO_CLAMPED', 'AUTO_CLAMPED', frame - 1, v, frame + 1, v]


def probes(xf, frame):
    return [{'op': 'fcurve-set', 'owner': {'object': 'Box'}, 'path': p, 'index': i, 'keys': [row(frame, round(xf[w][i], 6))]} for w, p in PATHS for i in range(3)]


def with_key(keys, frame, v):
    keys = [k for k in (keys or []) if abs(k[0] - frame) > 1e-6]
    return sorted(keys + [row(frame, v)], key=lambda k: k[0])


def box(reply):
    return next(m for m in reply['meshes'] if m.get('object') == 'Box' or m.get('name') == 'Box')


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class KeyframeInsertRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-keyins-')
        cls.copy = os.path.join(cls.tmp, 'scene.blend')
        subprocess.run([PY, '-c', MAKE, cls.copy], check=True, capture_output=True, timeout=180)
        g = {'work': 'k1', 'seq': 1}
        r = run([{'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': g, 'type': 'frame', 'seconds': 2},
                 {'id': 3, 'gen': g, 'type': 'evaluate'}, {'id': 4, 'gen': g, 'type': 'state'}])
        cls.framed, xf = r[2], box(r[3])['xform']
        cls.hash0 = r[4]['hash']
        p1 = probes(xf, r[2]['frame'])
        # 두 번째 과정은 앞 편집이 든 장면에서(사이드카는 요청마다 새로 켜지므로 앞 편집을 다시 보냄 — 앱의 '기록 = 진실' 다시 열기와 같음)
        r2 = run([{'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': g, 'type': 'frame', 'seconds': 2},
                  {'id': 3, 'gen': g, 'type': 'invert', 'edits': p1}])
        inv1 = r2[3]['inverses']
        e1 = [dict(p, keys=with_key(i['keys'], p['keys'][0][0], p['keys'][0][1])) for p, i in zip(p1, inv1)]
        mv = {'op': 'set-transform', 'object': 'Box', 'what': 'location', 'value': [0, 0, 1]}
        r3 = run([{'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': g, 'type': 'edit', 'edits': e1},
                  {'id': 3, 'gen': g, 'type': 'frame', 'seconds': 4}, {'id': 4, 'gen': g, 'type': 'edit', 'edits': [mv]},
                  {'id': 5, 'gen': g, 'type': 'evaluate'}])
        xf2 = box(r3[5])['xform']
        p2 = probes(xf2, r3[3]['frame'])
        r4 = run([{'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': g, 'type': 'edit', 'edits': e1},
                  {'id': 3, 'gen': g, 'type': 'frame', 'seconds': 4}, {'id': 4, 'gen': g, 'type': 'edit', 'edits': [mv]},
                  {'id': 5, 'gen': g, 'type': 'invert', 'edits': p2}])
        inv2 = r4[5]['inverses']
        e2 = [dict(p, keys=with_key(i['keys'], p['keys'][0][0], p['keys'][0][1])) for p, i in zip(p2, inv2)]
        cls.r = run([{'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': g, 'type': 'edit', 'edits': e1},
                     {'id': 3, 'gen': g, 'type': 'frame', 'seconds': 4}, {'id': 4, 'gen': g, 'type': 'edit', 'edits': [mv]},
                     {'id': 5, 'gen': g, 'type': 'edit', 'edits': e2}, {'id': 6, 'gen': g, 'type': 'state'},
                     {'id': 7, 'gen': g, 'type': 'frame', 'seconds': 3}, {'id': 8, 'gen': g, 'type': 'evaluate'},
                     {'id': 9, 'gen': g, 'type': 'frame', 'seconds': 2}, {'id': 10, 'gen': g, 'type': 'evaluate'},
                     {'id': 11, 'gen': g, 'type': 'frame', 'seconds': 4}, {'id': 12, 'gen': g, 'type': 'evaluate'},
                     # 실행 취소: 키프레임 둘째 → 옮기기 → 키프레임 첫째 (거꾸로)
                     {'id': 13, 'gen': g, 'type': 'edit', 'edits': list(reversed(inv2))},
                     {'id': 14, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-transform', 'object': 'Box', 'what': 'location', 'value': xf['location']}]},
                     {'id': 15, 'gen': g, 'type': 'edit', 'edits': list(reversed(inv1))},
                     {'id': 16, 'gen': g, 'type': 'frame', 'seconds': 2}, {'id': 17, 'gen': g, 'type': 'state'}])
        cls.inv1, cls.inv2, cls.e2 = inv1, inv2, e2

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_world_seconds_map_to_scene_frame(self):
        self.assertEqual((self.framed['frame'], self.framed['fps'], self.framed['start']), (49, 24.0, 1))

    def test_probe_inverse_reads_previous_curve(self):
        self.assertEqual([i['keys'] for i in self.inv1], [None] * 9)  # 곡선이 없었음
        z = next(i for i in self.inv2 if i['path'] == 'location' and i['index'] == 2)
        self.assertEqual([k[:2] for k in z['keys']], [[49.0, 0.0]])

    def test_blender_takes_app_keys_and_animates(self):
        for k in (2, 4, 5):
            self.assertTrue(self.r[k]['ok'], self.r[k])
        anim = self.r[6]['state']['animation']
        self.assertEqual(sorted((a['path'], a['index']) for a in anim if a['name'] == 'Box'), sorted((p, i) for _, p in PATHS for i in range(3)))
        z = next(a for a in anim if a['path'] == 'location' and a['index'] == 2)
        self.assertEqual([k[:3] for k in z['keys']], [[49.0, 0.0, 'BEZIER'], [97.0, 1.0, 'BEZIER']])
        at = lambda i: box(self.r[i])['xform']['location'][2]  # noqa: E731
        self.assertAlmostEqual(at(10), 0.0, places=5)
        self.assertAlmostEqual(at(12), 1.0, places=5)
        self.assertGreater(at(8), 0.05); self.assertLess(at(8), 0.95)  # 사이 프레임 = 곡선 위(Bezier)

    def test_undo_restores_scene_exactly(self):
        for k in (13, 14, 15):
            self.assertTrue(self.r[k]['ok'], self.r[k])
        self.assertEqual(self.r[17]['state']['animation'], [])
        self.assertEqual(self.r[17]['hash'], self.hash0)


if __name__ == '__main__':
    unittest.main()
