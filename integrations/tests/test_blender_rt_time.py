"""RT-VIEW-01 · RT3 사이드카 evaluate frame 시험 — 진짜 Blender(bpy 모듈).

확인하는 것: evaluate에 frame을 주면 **그 프레임의 평가**(키프레임으로 움직이는 물체 · 시간에 따라 모양이 바뀌는 GN)를 돌려주고 답에 frame ·
장면의 지금 프레임(앱의 맞춤 바퀴·렌더·재기가 쓰는 것)은 그대로 · frame 없는 evaluate는 예전 그대로(지금 프레임) · objects로 그 물체만.
"""
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

# Mover: 프레임 1 → 49에 x −2 → 2(키프레임) · Wave: GN Set Position의 Offset Z = Scene Time(초) — 모양이 시간에 따라 바뀜
MAKE = '''import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.fps = 24; s.frame_start = 1; s.frame_end = 49
bpy.ops.mesh.primitive_cube_add(size=1, location=(-2, 0, 0)); mv = bpy.context.active_object; mv.name = "Mover"
mv.keyframe_insert("location", frame=1); mv.location = (2, 0, 0); mv.keyframe_insert("location", frame=49)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 3, 0)); wv = bpy.context.active_object; wv.name = "Wave"
g = bpy.data.node_groups.new("Rise", "GeometryNodeTree")
g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry"); g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
gi = g.nodes.new("NodeGroupInput"); go = g.nodes.new("NodeGroupOutput"); sp = g.nodes.new("GeometryNodeSetPosition"); st = g.nodes.new("GeometryNodeInputSceneTime")
cx = g.nodes.new("ShaderNodeCombineXYZ")
g.links.new(gi.outputs[0], sp.inputs["Geometry"]); g.links.new(st.outputs["Seconds"], cx.inputs["Z"]); g.links.new(cx.outputs[0], sp.inputs["Offset"]); g.links.new(sp.outputs[0], go.inputs[0])
m = wv.modifiers.new("GN", "NODES"); m.node_group = g
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])
'''


def xs(reply, name):
    m = next(x for x in reply['meshes'] if x['object'] == name)
    p = m['positions']
    return [p[i] for i in range(0, len(p), 3)], [p[i] for i in range(2, len(p), 3)]


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class EvaluateAtFrame(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-rt-time-')
        cls.scene = os.path.join(cls.tmp, 'rt.blend')
        subprocess.run([PY, '-c', MAKE, cls.scene], check=True, capture_output=True, timeout=180)
        g = {'work': 'w', 'seq': 1}
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.scene},
            {'id': 2, 'gen': g, 'type': 'frame', 'frame': 1},
            {'id': 3, 'gen': g, 'type': 'evaluate', 'frame': 49, 'objects': ['Mover', 'Wave']},
            {'id': 4, 'gen': g, 'type': 'evaluate'},
            {'id': 5, 'gen': g, 'type': 'evaluate', 'frame': 25, 'objects': ['Wave']},
            {'id': 6, 'gen': g, 'type': 'frame', 'frame': 49},
            {'id': 7, 'gen': g, 'type': 'evaluate'},
            {'id': 8, 'gen': g, 'type': 'state'},
        ])

    def test_that_frame_is_evaluated_and_named(self):
        r = self.r[3]
        self.assertTrue(r['ok'], r); self.assertEqual(r['frame'], 49)
        x, _ = xs(r, 'Mover'); self.assertAlmostEqual(sum(x) / len(x), 2, 4)  # 키프레임 끝 자리
        _, z = xs(r, 'Wave'); self.assertAlmostEqual(min(z), 49 / 24, 4)  # Scene Time = 프레임 / fps
        # 따로 그 프레임으로 옮긴 뒤의 평가와 같음(진짜 그 프레임)
        self.assertEqual(xs(r, 'Mover'), xs(self.r[7], 'Mover')); self.assertEqual(xs(r, 'Wave'), xs(self.r[7], 'Wave'))

    def test_current_frame_is_put_back(self):
        r = self.r[4]
        self.assertEqual(r['frame'], 1)  # frame 없는 evaluate = 지금 프레임(RT1: 답에 늘 평가한 프레임)
        x, _ = xs(r, 'Mover'); self.assertAlmostEqual(sum(x) / len(x), -2, 4)  # 지금 프레임 1 그대로
        _, z = xs(r, 'Wave'); self.assertAlmostEqual(min(z), 1 / 24, 4)

    def test_objects_limits_and_mid_frame(self):
        r = self.r[5]
        self.assertEqual([m['object'] for m in r['meshes']], ['Wave'])
        _, z = xs(r, 'Wave'); self.assertAlmostEqual(min(z), 25 / 24, 4)
        self.assertEqual(self.r[8]['state']['frame'], 49)


if __name__ == '__main__':
    unittest.main()
