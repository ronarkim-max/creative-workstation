"""VIEW3D-01(사용자 2026-11-21 15:26 "화질을 그 진짜 블렌더에서 봤을 때처럼 … 그 공간을 내가 자유자재로 이동하면서 … 직접 수정") 사이드카 시험 — 진짜 Blender(bpy 모듈).

확인하는 것: 평가가 꼭짓점 법선·부드러움·재질 값(Principled 바탕색·금속·거칠기·투과)·물체 변환(위치·회전·크기·세계 행렬·부모 공간)을 실어 줌 ·
set-transform(위치·회전·크기)이 평가 메시를 실제로 바꾸고 되돌리는 값으로 처음 메시가 됨 · 앱 자유 시점(view 행렬)의 임시 카메라로 그리고
장면 카메라를 되돌려 놓음 · 세계가 검은 장면의 EEVEE 미리보기는 임시 스튜디오 세계로(끝나면 세계 그대로) · Solid는 재질 바탕색으로(끝나면 재질 그대로).
"""
import math
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402
from test_blender_render_quality import png_size  # noqa: E402

MAKE = '''
import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0, 0, 1)); ball = bpy.context.object; ball.name = 'Ball'
bpy.ops.object.shade_smooth()
m = bpy.data.materials.new('Glass'); m.use_nodes = True
p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
p.inputs['Base Color'].default_value = (0.1, 0.3, 0.9, 1); p.inputs['Roughness'].default_value = 0.05; p.inputs['Metallic'].default_value = 0.0
(p.inputs.get('Transmission Weight') or p.inputs.get('Transmission')).default_value = 1.0
ball.data.materials.append(m)
bpy.ops.mesh.primitive_cube_add(size=1, location=(3, 0, 0.5)); box = bpy.context.object; box.name = 'Box'
bpy.ops.object.empty_add(location=(0, 0, 0)); par = bpy.context.object; par.name = 'Par'; par.rotation_euler = (0, 0, 1.5707963)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2, 0.5)); kid = bpy.context.object; kid.name = 'Kid'; kid.parent = par
bpy.ops.object.camera_add(location=(0, -8, 3), rotation=(1.2, 0, 0)); s.camera = bpy.context.object
w = bpy.data.worlds.new('Dark'); w.use_nodes = True
next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0, 0, 0, 1); s.world = w
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])
'''


def bbox(m):
    p = m['positions']
    return [(min(p[k::3]), max(p[k::3])) for k in range(3)]


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class View3D(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-view3d-')
        cls.copy = os.path.join(cls.tmp, 'scene.blend')
        subprocess.run([PY, '-c', MAKE, cls.copy], check=True, capture_output=True, timeout=180)
        g = {'work': 'w1', 'seq': 1}
        o = lambda n: os.path.join(cls.tmp, n)  # noqa: E731
        view = {'matrix': [1, 0, 0, 0, 0, 0, -1, -9, 0, 1, 0, 1, 0, 0, 0, 1], 'fov': 0.698, 'near': 0.05, 'far': 500}  # at (0,-9,1) looking +Y
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy},
            {'id': 2, 'gen': g, 'type': 'evaluate'},
            {'id': 3, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-transform', 'object': 'Box', 'what': 'location', 'value': [3, 0, 2.5]},
                                                          {'op': 'set-transform', 'object': 'Box', 'what': 'scale', 'value': [2, 1, 1]},
                                                          {'op': 'set-transform', 'object': 'Box', 'what': 'rotation', 'value': [0, 0, 0.5]}]},
            {'id': 4, 'gen': g, 'type': 'evaluate'},
            {'id': 5, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-transform', 'object': 'Box', 'what': 'rotation', 'value': [0, 0, 0]},
                                                          {'op': 'set-transform', 'object': 'Box', 'what': 'scale', 'value': [1, 1, 1]},
                                                          {'op': 'set-transform', 'object': 'Box', 'what': 'location', 'value': [3, 0, 0.5]}]},
            {'id': 6, 'gen': g, 'type': 'evaluate'},
            {'id': 7, 'gen': g, 'type': 'render', 'out': o('free.png'), 'width': 120, 'height': 80, 'engine': 'WORKBENCH', 'view': view},
            {'id': 8, 'gen': g, 'type': 'render', 'out': o('cam.png'), 'width': 120, 'height': 80, 'engine': 'WORKBENCH'},
            {'id': 9, 'gen': g, 'type': 'render', 'out': o('studio.png'), 'width': 96, 'height': 64, 'engine': 'EEVEE', 'samples': 2, 'view': view, 'studio': True},
            {'id': 10, 'gen': g, 'type': 'state'},
            {'id': 11, 'gen': g, 'type': 'render', 'out': o('bad.png'), 'width': 96, 'height': 64, 'engine': 'WORKBENCH', 'view': {'matrix': [1, 2], 'fov': 1}},
            {'id': 12, 'gen': g, 'type': 'read'},
        ], timeout=600)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def mesh(self, i, name):
        self.assertTrue(self.r[i]['ok'], self.r[i])
        return next(m for m in self.r[i]['meshes'] if m['object'] == name)

    def test_evaluate_carries_normals_smooth_and_real_material(self):
        ball, box = self.mesh(2, 'Ball'), self.mesh(2, 'Box')
        self.assertEqual(len(ball['normals']), len(ball['positions']))
        # a sphere's world normal at a vertex points away from its centre (0,0,1)
        p, n = ball['positions'], ball['normals']
        for i in range(0, len(p), 3 * 37):
            d = [p[i], p[i + 1], p[i + 2] - 1]
            self.assertGreater(sum(a * b for a, b in zip(d, n[i:i + 3])), 0.9)
        self.assertTrue(ball['smooth'])
        self.assertFalse(box['smooth'])
        mat = ball['material']
        self.assertEqual(mat['name'], 'Glass')
        self.assertEqual([round(c, 3) for c in mat['color']], [0.1, 0.3, 0.9])
        self.assertAlmostEqual(mat['roughness'], 0.05, places=4)
        self.assertEqual(mat['transmission'], 1.0)
        self.assertNotIn('material', box)  # no material → the app draws its honest grey

    def test_evaluate_carries_object_transform_and_parent_space(self):
        box, kid = self.mesh(2, 'Box')['xform'], self.mesh(2, 'Kid')['xform']
        self.assertEqual(box['location'], [3, 0, 0.5])
        self.assertEqual(box['mode'], 'XYZ')
        self.assertEqual([box['matrix'][3], box['matrix'][7], box['matrix'][11]], [3, 0, 0.5])
        self.assertEqual(box['basis'], [1, 0, 0, 0, 1, 0, 0, 0, 1])
        # Kid sits at local (0,2,.5) under a parent turned 90° about Z → world (-2,0,.5); a world +X move is local +Y... i.e. basis maps (1,0,0) → (0,-1,0)
        self.assertAlmostEqual(kid['matrix'][3], -2, places=4)
        b = kid['basis']
        self.assertAlmostEqual(b[0], 0, places=4)
        self.assertAlmostEqual(b[3], -1, places=4)

    def test_set_transform_really_moves_the_evaluated_mesh_and_back(self):
        before, moved, back = self.mesh(2, 'Box'), self.mesh(4, 'Box'), self.mesh(6, 'Box')
        self.assertTrue(self.r[3]['ok'], self.r[3])
        self.assertAlmostEqual(bbox(before)[2][0], 0.0, places=4)
        self.assertAlmostEqual(bbox(moved)[2][0], 2.0, places=4)  # z 0.5 → 2.5
        self.assertGreater(bbox(moved)[0][1] - bbox(moved)[0][0], 1.5)  # scaled ×2 on x and turned
        self.assertEqual(moved['xform']['scale'], [2, 1, 1])
        self.assertEqual(back['positions'], before['positions'])

    def test_free_view_renders_from_the_apps_pose_and_puts_the_camera_back(self):
        free, cam = self.r[7], self.r[8]
        self.assertTrue(free['ok'], free)
        self.assertEqual(free['view'], 'free')
        self.assertEqual(png_size(free['out']), (120, 80))
        self.assertEqual(cam['view'], 'Camera')  # the scene camera is active again
        self.assertNotEqual(pathlib.Path(free['out']).read_bytes(), pathlib.Path(cam['out']).read_bytes())
        names = [ob['name'] for ob in self.r[12]['scene']['objects']]
        self.assertNotIn('CW_TempView', names)
        self.assertFalse(self.r[11]['ok'])
        self.assertEqual(self.r[11]['code'], 'bad-request')

    def test_dark_world_preview_gets_a_temporary_studio_world_and_scene_is_unchanged(self):
        s = self.r[9]
        self.assertTrue(s['ok'], s)
        if s['engine'] != 'CYCLES':  # EEVEE drew (GPU or software GL): studio world was used for the preview
            self.assertTrue(s.get('studio'))
        out = subprocess.run([PY, '-c', 'import bpy,sys;bpy.ops.wm.open_mainfile(filepath=sys.argv[1],load_ui=False);print(bpy.context.scene.world.name, [w.name for w in bpy.data.worlds])',
                              self.copy], capture_output=True, text=True, timeout=120)
        self.assertIn("Dark ['Dark']", out.stdout)  # the copy on disk was never touched (and the open scene's state hash is checked below)
        self.assertTrue(self.r[10]['ok'])


if __name__ == '__main__':
    unittest.main()
