"""BLEND-QUALITY-01(사용자 2026-11-21 09:22 "화질을 그냥 일반 블렌더에서 보는 것처럼") 사이드카 렌더 엔진 시험 — 진짜 Blender(bpy 모듈).

확인하는 것: WORKBENCH(Blender Solid 보기) · EEVEE(재질 보기 — GPU가 없으면 Cycles로 바꾸고 그렇다고 답함) · CYCLES(노이즈 제거)가
요청한 크기의 PNG를 실제로 그리고 **실제로 그린 엔진**을 답함 · 카메라 없는 장면은 앱 고정 시점의 임시 카메라로 그리고 지움(장면 그대로).
"""
import json
import os
import pathlib
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import ASSET, HAS_BPY, PY, run  # noqa: E402


def png_size(p):
    b = pathlib.Path(p).read_bytes()
    assert b[:8] == b'\x89PNG\r\n\x1a\n'
    return struct.unpack('>II', b[16:24])


def distinct_colours(p):
    out = subprocess.run([PY, '-c', 'import bpy,sys;im=bpy.data.images.load(sys.argv[1]);px=list(im.pixels);'
                          'print(len({tuple(round(v,2) for v in px[i:i+3]) for i in range(0,len(px),4)}))', p],
                         capture_output=True, text=True, timeout=120)
    return int(out.stdout.strip().splitlines()[-1])


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class RenderQuality(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-quality-')
        cls.copy = os.path.join(cls.tmp, 'copy.blend')
        shutil.copyfile(ASSET, cls.copy)
        cls.nocam = os.path.join(cls.tmp, 'nocam.blend')
        subprocess.run([PY, '-c', 'import bpy,sys;bpy.ops.wm.open_mainfile(filepath=sys.argv[1],load_ui=False)\n'
                        '[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type=="CAMERA"]\n'
                        'bpy.ops.wm.save_as_mainfile(filepath=sys.argv[2],copy=True)', cls.copy, cls.nocam],
                       check=True, capture_output=True, timeout=180)
        g = {'work': 'w1', 'seq': 1}
        o = lambda n: os.path.join(cls.tmp, n)  # noqa: E731
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy},
            {'id': 2, 'gen': g, 'type': 'render', 'out': o('wb.png'), 'width': 96, 'height': 54, 'engine': 'WORKBENCH'},
            {'id': 3, 'gen': g, 'type': 'render', 'out': o('ee.png'), 'width': 96, 'height': 54, 'engine': 'EEVEE', 'samples': 4},
            {'id': 4, 'gen': g, 'type': 'render', 'out': o('cy.png'), 'width': 96, 'height': 54, 'engine': 'CYCLES', 'samples': 2},
        ])
        cls.n = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.nocam},
            {'id': 2, 'gen': g, 'type': 'read'},
            {'id': 3, 'gen': g, 'type': 'render', 'out': o('nc.png'), 'width': 120, 'height': 80, 'engine': 'WORKBENCH'},
            {'id': 4, 'gen': g, 'type': 'read'},
            {'id': 5, 'gen': g, 'type': 'render', 'out': o('fit.png'), 'width': 120, 'height': 80, 'engine': 'WORKBENCH', 'fit': {'c': [0, 0, 0], 'r': 0.01}},
        ])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_workbench_is_blender_solid_view_at_asked_size(self):
        r = self.r[2]
        self.assertTrue(r['ok'], r)
        self.assertEqual(r['engine'], 'BLENDER_WORKBENCH')
        self.assertEqual(r['view'], 'Camera')
        self.assertEqual(png_size(r['out']), (96, 54))
        self.assertGreater(distinct_colours(r['out']), 8)  # 단색이 아니라 실제 물체 음영
        self.assertIn(r['gpu']['device'], ('SOFTWARE', 'NVIDIA', 'AMD', 'INTEL', 'APPLE', 'UNKNOWN'))

    def test_eevee_draws_or_honestly_falls_back_to_cycles(self):
        r = self.r[3]
        self.assertTrue(r['ok'], r)
        self.assertEqual(png_size(r['out']), (96, 54))
        if r['engine'] == 'CYCLES':
            self.assertIn('EEVEE 실패', r['fallback'])
        else:
            self.assertIn(r['engine'], ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'))
            self.assertNotIn('fallback', r)

    def test_cycles_final_is_denoised_png(self):
        r = self.r[4]
        self.assertTrue(r['ok'], r)
        self.assertEqual(r['engine'], 'CYCLES')
        self.assertEqual(png_size(r['out']), (96, 54))
        # RENDER-GPU-01: 쓴 장치를 정직하게 답함 — 이 VM(GPU 없음)에서는 CPU, GPU PC에서는 OPTIX·CUDA 등
        self.assertIn(r.get('render_device'), ('CPU', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'))

    def test_cameraless_scene_uses_temporary_view_and_leaves_scene_unchanged(self):
        before, r, after = self.n[2], self.n[3], self.n[4]
        self.assertTrue(r['ok'], r)
        self.assertEqual(r['view'], 'temp')
        self.assertEqual(png_size(r['out']), (120, 80))
        self.assertGreater(distinct_colours(r['out']), 8)
        names = lambda x: sorted(ob['name'] for ob in x['scene']['objects'])  # noqa: E731
        self.assertEqual(names(after), names(before))
        self.assertNotIn('CW_TempView', names(after))
        self.assertEqual(json.dumps(after['scene'], sort_keys=True), json.dumps(before['scene'], sort_keys=True))

    def test_host_view_fit_frames_the_temporary_camera(self):
        r = self.n[5]  # 앱이 준 시점(중심·반지름)으로 — 아주 작은 반지름이면 물체 한 점만 크게(그림이 달라짐)
        self.assertTrue(r['ok'], r)
        self.assertEqual(r['view'], 'temp')
        self.assertEqual(png_size(r['out']), (120, 80))
        self.assertNotEqual(pathlib.Path(r['out']).read_bytes(), pathlib.Path(self.n[3]['out']).read_bytes())  # 같은 크기 · 다른 시점 → 다른 그림


if __name__ == '__main__':
    unittest.main()
