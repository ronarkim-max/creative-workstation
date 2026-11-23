"""TIDE-ROCK-01 바위 잔 모양·바탕색 무늬 — **진짜 Blender**(bpy 5.x)로 저장소 tidewell.blend.

확인: blender_rt.rock_relief가 이름 붙은 노드의 값을 그대로 읽음(변위 'Rock Displacement' 배율 → 'Bump' → 'Grain Bump' 순 · Voronoi 9/22 · 잡음 'Grime'·'Fine Grain' ·
무게 0.6/0.25) · 색 띠 'Salt Colours' 멈춤·입력 무게(Strata Wave 0.65 × 0.62) · 알갱이 'Grain Brightness' 범위 · 노드를 고치면 답이 따라 바뀜(직접 편집) ·
지원 안 하는 사슬(범프 끝에 법선 지도)이면 None(예전 근사 길) · 재질 답(사이드카 evaluate)에 relief가 실림.
"""
import json
import pathlib
import subprocess
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_artwork_tidewell_blend import HAS_BPY, PY  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
BLEND = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'blender' / 'tidewell.blend'

SCRIPT = r'''
import bpy, sys, json
sys.path.insert(0, sys.argv[-2])
import blender_rt as rt
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1], use_scripts=False)
t = bpy.data.materials['TW_CavernMat'].node_tree
out = {'cav': rt.rock_relief(t), 'crust': rt.rock_relief(bpy.data.materials['TW_SaltCrustMat'].node_tree), 'crystal': rt.rock_relief(bpy.data.materials['TW_CrystalMat'].node_tree),
       'mat': rt.material(bpy.data.materials['TW_CavernMat'])}
t.nodes['Bump'].inputs['Strength'].default_value = 0.8
t.nodes['Salt Grains'].inputs['Scale'].default_value = 30.0
t.nodes['Salt Colours'].color_ramp.elements[1].color = (0.5, 0.1, 0.1, 1.0)
out['edited'] = rt.rock_relief(t)
nm = t.nodes.new('ShaderNodeNormalMap'); t.links.new(nm.outputs[0], t.nodes['Bump'].inputs['Normal'])
out['unsupported'] = rt.rock_relief(t)
print('RELJSON ' + json.dumps(out))
'''


@unittest.skipUnless(HAS_BPY, 'bpy 없음')
class TidewellRelief(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([PY, '-c', SCRIPT, str(ROOT / 'integrations'), str(BLEND)], capture_output=True, text=True, timeout=600)
        line = next((ln for ln in r.stdout.splitlines() if ln.startswith('RELJSON ')), None)
        assert line, r.stdout[-2000:] + r.stderr[-2000:]
        cls.d = json.loads(line[8:])

    def test_bump_chain_from_nodes(self):
        rel = self.d['cav']['relief']
        tex = {t['node']: t for t in rel['textures']}
        self.assertEqual(tex['Voronoi Texture']['kind'], 'voronoi'); self.assertAlmostEqual(tex['Voronoi Texture']['scale'], 9.0)
        self.assertAlmostEqual(tex['Salt Grains']['scale'], 22.0)
        self.assertEqual(tex['Grime']['kind'], 'noise'); self.assertAlmostEqual(tex['Grime']['detail'], 10.0); self.assertAlmostEqual(tex['Grime']['rough'], 0.62)
        self.assertAlmostEqual(tex['Fine Grain']['scale'], 85.0)
        names = [b['node'] for b in rel['bumps']]
        self.assertEqual(names, ['Rock Displacement', 'Bump', 'Grain Bump'])  # 안쪽부터(변위 → Bump → Grain Bump)
        idx = {t['node']: str(i) for i, t in enumerate(rel['textures'])}
        d, b, g = rel['bumps']
        self.assertAlmostEqual(d['distance'], 0.035); self.assertAlmostEqual(d['w'][idx['Voronoi Texture']], 0.6); self.assertAlmostEqual(d['w'][idx['Grime']], 1.0)
        self.assertAlmostEqual(b['strength'], 0.5); self.assertAlmostEqual(b['distance'], 0.05); self.assertAlmostEqual(b['w'][idx['Salt Grains']], 0.25)
        self.assertAlmostEqual(g['strength'], 0.25); self.assertAlmostEqual(g['distance'], 0.004); self.assertEqual(list(g['w']), [idx['Fine Grain']])

    def test_albedo_ramp_grain_from_nodes(self):
        a = self.d['cav']['relief']['albedo']
        self.assertEqual(len(a['ramp']), 4); self.assertAlmostEqual(a['ramp'][1][0], 0.42); self.assertAlmostEqual(a['ramp'][1][1], 0.32)
        self.assertAlmostEqual(a['fac']['wave'], 0.65 * 0.62, places=4)
        self.assertAlmostEqual(a['wave']['distortion'], 16.0); self.assertEqual(a['wave']['dir'], 2)
        self.assertEqual(a['grain']['range'], [0.0, 1.0, 0.72, 1.18])
        self.assertEqual(self.d['cav']['force'], {'Salt Colours': 1.0, 'Grain Brightness': 1.0})
        self.assertAlmostEqual(self.d['crust']['relief']['albedo']['ramp'][3][1], 0.92)  # 둔덕은 흰 소금 껍질 색 띠
        self.assertIsNone(self.d['crystal'])  # 결정 재질은 범프 사슬 없음

    def test_material_answer_carries_relief(self):
        m = self.d['mat']
        self.assertIn('relief', m)
        self.assertAlmostEqual(m['baseColor'][0], 1.0, places=2)  # 색 띠·알갱이는 화소마다 — 평균에서 뺌(두 번 세지 않음)

    def test_follows_edits_and_refuses_unknown(self):
        e = self.d['edited']['relief']
        self.assertAlmostEqual(e['bumps'][1]['strength'], 0.8)
        self.assertAlmostEqual({t['node']: t for t in e['textures']}['Salt Grains']['scale'], 30.0)
        self.assertAlmostEqual(e['albedo']['ramp'][1][1], 0.5)
        self.assertIsNone(self.d['unsupported'])


if __name__ == '__main__':
    unittest.main()
