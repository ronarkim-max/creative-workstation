"""ART-TIDEWELL-01 「조수정 — Tidewell」 Blender 장면 시험 — **진짜 Blender**(PyPI 'bpy' 5.x) 위에서.
integrations/artworks/tidewell/blender/build_tidewell.py로 장면을 처음부터 지은 뒤(재현성 E8), 앱 안 Blender 사이드카
(integrations/blender_sidecar.py)로 열어 읽고·고치고·평가한다. bpy가 없으면 건너뜀(건너뛴 것으로 기록 — 통과 아님).

확인: 빌드 글이 돈다 · Crystal의 GN 'TW_Crystal' 입력 4개(Growth·Branching·Dissolve·Seed)가 사이드카에 실제로 읽힘 ·
Growth가 평가 면적을 크게 키움(0.1 → 0.9) · Dissolve가 면적·부피를 줄임 · 노드 값 고치기(1세대 결정 수)가 메시를 바꾸고 역명령으로 그대로 돌아옴 ·
키프레임 장 경계(1/961/2561/3841, 끝 5120)가 카메라·Dissolve·빛에 있음 · 월드 타임라인 프레임이 Dissolve를 몰아 면적이 바뀜 ·
키프레임이 쥔 입력(Dissolve)은 read가 animated로 알림(고친 값이 프레임 이동 때 덮이는 것을 앱이 알 수 있게).
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SIDECAR = ROOT / 'integrations' / 'blender_sidecar.py'
BUILD = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'blender' / 'build_tidewell.py'
PY = os.environ.get('CW_BPY_PYTHON', sys.executable)
REF = {'object': 'Crystal', 'modifier': 'GeometryNodes', 'group': 'TW_Crystal'}
CHAPTERS = [1, 961, 2561, 3841]
END = 5120


def _has_bpy():
    try:
        out = subprocess.run([PY, '-c', 'import bpy;print(bpy.app.version_string)'], capture_output=True, text=True, timeout=120)
        return out.returncode == 0 and out.stdout.strip()[:1].isdigit()
    except (OSError, subprocess.TimeoutExpired):
        return False


HAS_BPY = _has_bpy()


def run(requests, timeout=900):
    lines = '\n'.join(json.dumps(r) for r in requests) + '\n'
    out = subprocess.run([PY, str(SIDECAR), '--stdio'], input=lines, capture_output=True, text=True, timeout=timeout)
    replies = [json.loads(l[4:]) for l in out.stdout.splitlines() if l.startswith('CWJ ')]
    assert replies and replies[0]['note'].startswith('ready'), out.stdout[-2000:] + out.stderr[-2000:]
    return {r['id']: r for r in replies[1:]}


def measure(reply, name, obj='Crystal'):
    return [m['value'] for m in reply['measures'] if m['name'] == name and m['object'] == obj][0]


KEYS = r'''
import bpy, json, sys
from bpy_extras import anim_utils
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1], use_scripts=False)
def curves(idb):
    ad = idb.animation_data
    if ad is None or ad.action is None: return {}
    bag = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot)
    return {'%s[%d]' % (f.data_path, f.array_index): sorted(int(round(k.co[0])) for k in f.keyframe_points) for f in bag.fcurves}
s = bpy.context.scene
out = {'fps': s.render.fps / s.render.fps_base, 'start': s.frame_start, 'end': s.frame_end, 'camera': s.camera.name if s.camera else None,
       'cam': curves(bpy.data.objects['Cam']), 'crystal': curves(bpy.data.objects['Crystal']),
       'lights': {l.name: curves(l) for l in bpy.data.lights}, 'engine': s.render.engine,
       'mats': {m.name: sorted(n.bl_idname for n in m.node_tree.nodes) for m in bpy.data.materials},
       'objects': sorted(o.name for o in s.objects)}
dg = bpy.context.evaluated_depsgraph_get()
cv = bpy.data.objects['Cavern'].evaluated_get(dg).data
used = {}
for p in cv.polygons:
    m = cv.materials[p.material_index]
    used[m.name if m else None] = used.get(m.name if m else None, 0) + 1
out['cavernFaces'] = used
cr = bpy.data.objects['Crystal'].evaluated_get(dg).data
cu = {}
for p in cr.polygons:
    m = cr.materials[p.material_index]
    cu[m.name if m else None] = cu.get(m.name if m else None, 0) + 1
out['crystalFaces'] = cu
c = s.cycles
out['render'] = {'adaptive': bool(c.use_adaptive_sampling), 'denoise': bool(c.use_denoising), 'mblur': bool(s.render.use_motion_blur),
                 'view': s.view_settings.view_transform, 'eeveeRT': bool(getattr(s.eevee, 'use_raytracing', False)),
                 'dof': bool(bpy.data.objects['Cam'].data.dof.use_dof)}
out['lightsHidden'] = all(not o.visible_camera and (o.location.z >= 0 or not o.visible_transmission) for o in s.objects if o.type == 'LIGHT')
print('TWK ' + json.dumps(out))
'''


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class TidewellBlend(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-tidewell-')
        cls.blend = os.path.join(cls.tmp, 'tidewell.blend')
        cls.build = subprocess.run([PY, str(BUILD), cls.blend], capture_output=True, text=True, timeout=600)
        if cls.build.returncode != 0 or not os.path.isfile(cls.blend):
            raise AssertionError('빌드 실패: ' + cls.build.stdout[-1500:] + cls.build.stderr[-1500:])
        copy = os.path.join(cls.tmp, 'copy.blend')
        shutil.copyfile(cls.blend, copy)
        g = lambda s: {'work': 'tw', 'seq': s}  # noqa: E731
        M = ['area', 'volume', 'vertex-count']
        ev = lambda i, s: {'id': i, 'gen': g(s), 'type': 'evaluate', 'objects': ['Crystal'], 'measures': M}  # noqa: E731
        si = lambda i, s, name, v: {'id': i, 'gen': g(s), 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': name, 'value': v}]}  # noqa: E731
        cls.r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': copy},
            {'id': 2, 'gen': g(1), 'type': 'read'},
            {'id': 3, 'gen': g(1), 'type': 'frame', 'frame': CHAPTERS[1]},      # 장 II 시작 — Dissolve 키 0
            si(10, 2, 'Growth', 0.1), ev(11, 2),
            si(12, 3, 'Growth', 0.9), ev(13, 3),
            si(14, 4, 'Dissolve', 0.8), ev(15, 4),
            si(16, 5, 'Dissolve', 0.0), ev(17, 5),
            {'id': 18, 'gen': g(6), 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'TW_PrimaryCount', 'socket': 0, 'value': 24}]}, ev(19, 6),
            {'id': 20, 'gen': g(7), 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'TW_PrimaryCount', 'socket': 0, 'value': 72}]}, ev(21, 7),
            si(22, 8, 'Seed', 11), ev(23, 8),
            si(24, 9, 'Seed', 7),
            {'id': 30, 'gen': g(9), 'type': 'frame', 'frame': 3040}, ev(31, 9),  # 장 III 녹는 꼭대기 — 타임라인이 Dissolve를 몸
            {'id': 32, 'gen': g(9), 'type': 'read'},
        ])
        out = subprocess.run([PY, '-c', KEYS, cls.blend], capture_output=True, text=True, timeout=300)
        line = [l for l in out.stdout.splitlines() if l.startswith('TWK ')]
        if not line:
            raise AssertionError(out.stdout[-1500:] + out.stderr[-1500:])
        cls.k = json.loads(line[0][4:])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_build_and_inputs_read_by_sidecar(self):
        self.assertTrue(all(self.r[i]['ok'] for i in self.r), [r for r in self.r.values() if not r['ok']])
        s = self.r[2]['scene']
        self.assertEqual(s['missing'], [])
        self.assertEqual(s['unsupported'], [])
        crystal = next(o for o in s['objects'] if o['name'] == 'Crystal')
        self.assertEqual([(m['name'], m.get('group')) for m in crystal['modifiers']], [('GeometryNodes', 'TW_Crystal')])
        g = next(x for x in s['groups'] if x['name'] == 'TW_Crystal')
        ins = {f['name']: f for f in g['interface'] if f['dir'] == 'in'}
        self.assertEqual(set(ins), {'Growth', 'Branching', 'Dissolve', 'Seed'})
        for n in ('Growth', 'Branching', 'Dissolve'):
            self.assertEqual((ins[n]['min'], ins[n]['max']), (0.0, 1.0), n)
        self.assertEqual(ins['Seed']['type'], 'NodeSocketInt')
        self.assertGreater(len(g['nodes']), 120)  # 3세대 가지·침식까지 실제 노드로(블랙박스 아님)
        self.assertIn('TW_PrimaryCount', {n['name'] for n in g['nodes']})
        frames = {n.get('frame') for n in g['nodes']} - {None}
        self.assertTrue(any('침식' in f for f in frames) and any('가지' in f for f in frames), frames)
        names = {o['name'] for o in s['objects']}
        self.assertTrue({'Crystal', 'Brine', 'Cavern', 'Mist', 'Cam', 'CamAim', 'CausticSpot', 'RimLight', 'PoolGlow', 'CoreGlow'} <= names, names)

    def test_growth_grows_area(self):
        lo, hi = measure(self.r[11], 'area'), measure(self.r[13], 'area')
        self.assertGreater(hi, lo * 10, (lo, hi))  # 박 하나가 결정을 눈에 띄게 맺게 할 만큼
        self.assertGreater(measure(self.r[13], 'volume'), measure(self.r[11], 'volume') * 10)

    def test_dissolve_shrinks_and_comes_back(self):
        whole, melted, back = measure(self.r[13], 'area'), measure(self.r[15], 'area'), measure(self.r[17], 'area')
        self.assertLess(melted, whole * 0.6, (whole, melted))
        self.assertLess(measure(self.r[15], 'volume'), measure(self.r[13], 'volume') * 0.5)
        self.assertGreater(melted, 0.0)  # 다 사라지지는 않음(남은 모양)
        self.assertAlmostEqual(back, whole, places=4)

    def test_node_value_edit_and_inverse(self):
        self.assertLess(measure(self.r[19], 'vertex-count'), measure(self.r[17], 'vertex-count'))
        self.assertEqual(measure(self.r[21], 'vertex-count'), measure(self.r[17], 'vertex-count'))
        self.assertAlmostEqual(measure(self.r[21], 'area'), measure(self.r[17], 'area'), places=4)
        self.assertNotAlmostEqual(measure(self.r[23], 'area'), measure(self.r[17], 'area'), places=2)  # Seed가 배치를 바꿈

    def test_world_frame_drives_dissolve_and_marks_animated(self):
        at_ii, at_iii = measure(self.r[21], 'area'), measure(self.r[31], 'area')
        self.assertLess(at_iii, at_ii * 0.6, (at_ii, at_iii))  # 장 III 녹음(키 0.72)이 프레임만으로 들어옴
        g = next(x for x in self.r[32]['scene']['groups'] if x['name'] == 'TW_Crystal')
        ins = {f['name']: f for f in g['interface'] if f['dir'] == 'in'}
        self.assertTrue(ins['Dissolve'].get('animated'))
        self.assertAlmostEqual(ins['Dissolve']['value'], 0.72, places=2)  # 앞에서 0.0으로 고친 값은 프레임 이동으로 키 값이 됨
        self.assertFalse(ins['Growth'].get('animated', False))          # Growth는 앱(박)이 쥠 — 키 없음
        self.assertIn('키프레임 있음', self.r[16]['note'])

    def test_chapter_keyframes(self):
        k = self.k
        self.assertEqual((k['fps'], k['start'], k['end'], k['camera'], k['engine']), (24.0, 1, END, 'Cam', 'CYCLES'))
        for path in ('location[0]', 'location[1]', 'location[2]'):
            keys = k['cam'][path]
            self.assertTrue(set(CHAPTERS + [END]) <= set(keys), (path, keys))
        diss = next(v for p, v in k['crystal'].items() if 'properties.inputs' in p)
        self.assertTrue(set(CHAPTERS + [END]) <= set(diss), diss)
        for name in ('CausticSpot', 'CausticDown', 'RimLight', 'PoolGlow', 'CoreGlow'):
            self.assertTrue(set(CHAPTERS + [END]) <= set(k['lights'][name]['energy[0]']), name)

    def test_materials_not_default(self):
        mats = self.k['mats']
        self.assertTrue({'TW_CrystalMat', 'TW_BrineMat', 'TW_CavernMat', 'TW_MistMat'} <= set(mats), mats)
        for m in ('TW_CrystalMat', 'TW_BrineMat'):
            self.assertIn('ShaderNodeVolumeAbsorption', mats[m])  # 내부 볼륨 흡수
        self.assertIn('ShaderNodeAttribute', mats['TW_CrystalMat'])  # GN 속성(tw_age·tw_melt)이 재질로
        self.assertIn('ShaderNodeTexVoronoi', mats['TW_CavernMat'])  # 결정 반짝임 칸
        self.assertIn('ShaderNodeVolumePrincipled', mats['TW_MistMat'])
        # 동굴 벽과 소금 둔덕이 각자 재질(합친 뒤 한 재질로 덮이던 첫 판 실수의 회귀 시험)
        faces = self.k['cavernFaces']
        self.assertGreater(faces.get('TW_CavernMat', 0), 0, faces)
        self.assertGreater(faces.get('TW_SaltCrustMat', 0), 0, faces)
        self.assertNotIn(None, faces)
        self.assertEqual(self.k['lightsHidden'], True)  # 빛 판이 카메라에 비치지 않음
        # TIDE-REAL-01: 결정 속 금(얇은 막 면) · 물가·둔덕의 작은 암염 결정이 실제 면으로 있고 각자 재질 · 실사 렌더 설정
        cf = self.k['crystalFaces']
        self.assertGreater(cf.get('TW_CrystalMat', 0), 0, cf)
        self.assertGreater(cf.get('TW_FractureMat', 0), 0, cf)
        self.assertNotIn(None, cf)
        self.assertGreater(faces.get('TW_HaliteMat', 0), 1000, faces)
        self.assertIn('ShaderNodeDisplacement', mats['TW_CavernMat'])  # 실제 변위(범프만이 아님)
        self.assertEqual(self.k['render'], {'adaptive': True, 'denoise': True, 'mblur': True, 'view': 'AgX', 'eeveeRT': True, 'dof': True})


if __name__ == '__main__':
    unittest.main()
