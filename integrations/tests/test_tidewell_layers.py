"""TIDE-SKILLS2-01 조수정 겉면 층·물체 속성 시간 값·빛 — **진짜 Blender**(bpy 5.x)로 저장소 tidewell.blend를 사이드카로 열어.

확인: 재질 답 surfaceLayers(이름 붙은 노드 값 그대로 — 결정 성장 줄·뿌리 흐림·얼룩 / 동굴 젖은 선·흘러내린 줄·소금꽃·틈 때) ·
층 몫은 평균에서 뺌(force — 두 번 세지 않음) · 메시 vertexScalar(점마다 속성 — 결정 tw_local.2 · 동굴 tw_convex.0) · 메시 props(물체 속성 지금 값) ·
tracks 'prop:' 트랙(범람 동안 젖은 선이 오르고 IV에 소금꽃이 핌 — 키 값과 같음) · 결정 흡수가 두께로 색을 바꿀 만큼(σ_R 0.5/m 넘음) · ShaftLight(안개 빛살)·노출.
"""
import json
import os
import pathlib
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_artwork_tidewell_blend import HAS_BPY, run  # noqa: E402

BLEND = pathlib.Path(__file__).resolve().parents[1] / 'artworks' / 'tidewell' / 'blender' / 'tidewell.blend'


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class TidewellLayers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-tw-layers-')
        copy = os.path.join(cls.tmp, 'tw.blend')
        shutil.copyfile(BLEND, copy)  # 원본은 읽기만
        g = {'work': 'tw', 'seq': 1}
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': copy},
            {'id': 2, 'gen': g, 'type': 'evaluate', 'frame': 1760, 'measures': []},
            {'id': 3, 'gen': g, 'type': 'evaluate', 'frame': 4600, 'objects': ['Cavern'], 'measures': []},
            {'id': 4, 'gen': g, 'type': 'tracks', 'frames': [2960, 3023]},
            {'id': 5, 'gen': g, 'type': 'tracks', 'frames': [4500, 4563]},
        ])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def mat(self, name):
        return next(m for m in self.r[2]['materials'] if m['name'] == name)

    def mesh(self, rid, obj):
        return next(m for m in self.r[rid]['meshes'] if m['object'] == obj)

    def test_crystal_layers_from_nodes(self):
        c = self.mat('TW_CrystalMat')
        lay = c['surfaceLayers'][0]
        self.assertEqual((lay['kind'], lay['attr'], lay['comp']), ('crystal', 'tw_local', 2))
        self.assertAlmostEqual(lay['bandFreq'], 20 * 34 / (2 * 3.141592653589793), places=3)  # Wave 배율 1 × 곱하기 34 (Blender 띠 n = z·20)
        self.assertEqual(lay['bandRough'], 0.035)
        self.assertEqual(lay['milky'], [0.32, 0.0, 0.0, 0.22])
        self.assertEqual(lay['smudge'], [4.5, 0.5, 0.72, 0.12])
        self.assertLess(c['roughness'], 0.25)  # 층 몫(줄·흐림·얼룩)을 평균에서 뺐음 — 예전 평균 0.32
        ab = c['volume']['absorption']
        self.assertGreater(ab[0], 0.5)  # 두께 0.3 m에서 빨강 15 % 넘게 먹힘 → 청록으로 깊어짐(Beer–Lambert)
        self.assertGreater(ab[0], 2 * ab[1])

    def test_cavern_layers_from_nodes(self):
        for name, prop, top in (('TW_CavernMat', 'tw_wet_line_wall', 0.75), ('TW_SaltCrustMat', 'tw_wet_line_crust', 0.12)):
            lay = self.mat(name)['surfaceLayers'][0]
            self.assertEqual((lay['kind'], lay['wetProp'], lay['wetTop'], lay['wetBottom']), ('wetbloom', prop, top, 0.02))
            self.assertEqual((lay['wetDark'], lay['wetRough'], lay['wetCoat']), (0.42, 0.12, 0.8))
            self.assertEqual(lay['drip'], [0.82, 0.75])
            self.assertEqual((lay['attr'], lay['bloomProp'], lay['bloomRough']), ('tw_convex', 'tw_salt_bloom', 0.78))
            self.assertEqual(lay['ridge'], [0.12, 0.7])
            self.assertEqual(lay['crevice'], [-0.8, -0.08, 0.55, 1.0])

    def test_vertex_scalar_and_props(self):
        for rid, obj, name in ((2, 'Crystal', 'tw_local.2'), (2, 'Cavern', 'tw_convex.0'), (3, 'Cavern', 'tw_convex.0')):
            m = self.mesh(rid, obj)
            self.assertEqual(m['vertexScalarName'], name)
            self.assertEqual(len(m['vertexScalar']), len(m['positions']) // 3)
            self.assertGreater(max(m['vertexScalar']) - min(m['vertexScalar']), 0.05)
        p2, p4 = self.mesh(2, 'Cavern')['props'], self.mesh(3, 'Cavern')['props']
        self.assertEqual(set(p2), {'tw_salt_bloom', 'tw_wet_line_wall', 'tw_wet_line_crust'})
        self.assertGreater(p4['tw_salt_bloom'], p2['tw_salt_bloom'] + 0.4)  # IV에 소금꽃이 핌(키 값)

    def test_prop_tracks_follow_keys(self):
        t3 = {t['path']: t for t in self.r[4]['tracks'] if t['target'] == 'Cavern'}
        t4 = {t['path']: t for t in self.r[5]['tracks'] if t['target'] == 'Cavern'}
        w = t3['prop:tw_wet_line_wall']['values']
        self.assertGreater(w[0], 1.6)  # 범람 꼭대기(3040 키 1.7) 둘레 — 젖은 선이 높음
        b = t4['prop:tw_salt_bloom']['values']
        self.assertGreater(b[-1], b[0])  # IV: 피어나는 중
        self.assertLess(self.r[5]['ms'] if 'ms' in self.r[5] else 0, 5000)  # 물체 속성 트랙은 빠름(재질 키처럼 무겁지 않음)

    def test_shaft_light_and_exposure(self):
        names = [l['name'] for l in self.r[2]['lights']]
        self.assertIn('ShaftLight', names)
        sh = next(l for l in self.r[2]['lights'] if l['name'] == 'ShaftLight')
        self.assertEqual(sh['type'], 'SPOT')
        self.assertAlmostEqual(self.r[2]['view']['exposure'], 0.45, places=3)


if __name__ == '__main__':
    unittest.main()
