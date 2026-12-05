"""CW-BUS-01 사이드카 'bus' — **진짜 Blender**(bpy)에서: 앱 버스 값 → scene["cw_bus_<이름>"] → 드라이버가 물체를 움직임 · 드라이버가 쓴
cw_out_<이름>(물체·장면 사용자 속성)을 읽어 버스로 돌려줌. bpy가 없으면 건너뜀(통과 아님)."""
import os
import subprocess
import tempfile
import unittest
import shutil
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

MAKE = r'''
import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc["cw_bus_grow"] = 0.0
bpy.ops.mesh.primitive_cube_add()
ob = bpy.context.active_object; ob.name = "Bud"
ob["cw_out_size"] = 0.0
for path, idx, expr in (("location", 2, "g*4"), ('["cw_out_size"]', -1, "g*3")):
    fc = ob.driver_add(path, idx) if idx >= 0 else ob.driver_add(path)
    d = fc.driver; d.type = "SCRIPTED"; d.expression = expr
    v = d.variables.new(); v.name = "g"; v.type = "SINGLE_PROP"
    v.targets[0].id_type = "SCENE"; v.targets[0].id = sc; v.targets[0].data_path = '["cw_bus_grow"]'
sc["cw_out_pulse"] = 0.25
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
'''


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음')
class SidecarBus(unittest.TestCase):
    def test_bus_sets_scene_prop_drivers_follow_and_outs_return(self):
        tmp = tempfile.mkdtemp(prefix='cw-bus-')
        try:
            f = os.path.join(tmp, 'bus.blend')
            subprocess.run([PY, '-c', MAKE, f], check=True, capture_output=True, timeout=300)
            g = {'work': 'w', 'seq': 1}
            r = run([
                {'id': 1, 'gen': g, 'type': 'open', 'path': f},
                {'id': 2, 'gen': {'work': 'cw-bus', 'seq': 0}, 'type': 'bus', 'set': {'grow': 0.5}},
                {'id': 3, 'gen': g, 'type': 'evaluate', 'measures': ['bbox-height']},
                {'id': 4, 'gen': {'work': 'cw-bus', 'seq': 0}, 'type': 'bus', 'set': {}},
                {'id': 5, 'gen': {'work': 'cw-bus', 'seq': 0}, 'type': 'bus', 'set': {'Bad': 1, 'big': 1e9}},
            ])
            self.assertTrue(r[2]['ok'], r[2])
            self.assertEqual(r[2]['set'], 1)
            self.assertAlmostEqual(r[2]['out']['size'], 1.5, places=4)   # 드라이버가 버스 값을 따라 cw_out_size를 씀
            self.assertAlmostEqual(r[2]['out']['pulse'], 0.25, places=4)  # 장면 속성도
            self.assertAlmostEqual(r[4]['out']['size'], 1.5, places=4)   # 그대로 남음
            self.assertEqual(r[5]['set'], 0)                              # 이름 규칙·크기 밖은 버림
            self.assertTrue(r[3]['ok'], r[3])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_bus_needs_open_scene(self):
        r = run([{'id': 1, 'gen': {'work': 'cw-bus', 'seq': 0}, 'type': 'bus', 'set': {'x': 1}}])
        self.assertFalse(r[1]['ok']); self.assertIn('open', r[1]['error'])


if __name__ == '__main__':
    unittest.main()
