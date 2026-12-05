"""RT-Q2(2026-11-23 · PC 실시간 화면 '낮은 품질' — 결정이 평평한 청록 판) 사이드카 재질·빛 자료 — **진짜 Blender**(bpy 5.x)로 저장소 조수정 장면을 읽기만.

확인하는 뜻:
- 바탕색 평균: 이어진 색(색 띠 × 곱하기 섞기)이 표본 평균으로 — 예전엔 곱하기(MULTIPLY)를 MIX로 계산해 벽 TW_CavernMat이 밝은 회색 0.71(Cycles 벽은 어두운 회갈색)
- 분산 = 배율 / 아베 수(Blender 5 Principled 소켓 — 결정 1/18) · 균열 막 Thin Wall · 얇은 막 420 nm
- 점마다 방출: 결정 방출(Age Glow 색 띠 ← tw_age 점 속성)이 점마다 = 색 띠(tw_age) × 세기 0.3(같은 점을 bpy로 직접 계산해 견줌) · 나이 0인 점은 청록, 0.85 넘으면 검정
- RT-CAUSTIC-01 render_settings: Cycles 굴절·반사 커스틱 켬
- 보기 설정(view_settings): AgX · Medium High Contrast · 노출 0.2 · 빛 광선 보임(PoolGlow 카메라에 안 보임)
bpy가 없으면 건너뜀(통과 아님).
"""
import json
import pathlib
import subprocess
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
BLEND = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'blender' / 'tidewell.blend'

SCRIPT = r'''
import bpy, sys, json
import numpy as np
sys.path.insert(0, sys.argv[-2])
import blender_rt as rt
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1], use_scripts=False)
sc = bpy.context.scene
sc.frame_set(1760)
out = {'mats': {n: rt.material(bpy.data.materials[n]) for n in ('TW_CavernMat', 'TW_SaltCrustMat', 'TW_CrystalMat', 'TW_FractureMat')}, 'view': rt.view_settings(sc), 'render': rt.render_settings(sc)}
out['mean'] = {n: rt._sampled_mean_colour(bpy.data.materials[n].node_tree.nodes['Rock Salt BSDF'].inputs['Base Color'], force=None) for n in ('TW_CavernMat', 'TW_SaltCrustMat')}
dg = bpy.context.evaluated_depsgraph_get()
out['lights'] = {o.name: rt.light(o, dg) for o in sc.objects if o.type == 'LIGHT'}
ob = bpy.data.objects['Crystal']; e = ob.evaluated_get(dg); me = e.to_mesh()
ve = rt.vertex_emission(me, ob, np)
age = np.empty(len(me.vertices), dtype=np.float32); me.attributes['tw_age'].data.foreach_get('value', age)
ramp = bpy.data.materials['TW_CrystalMat'].node_tree.nodes['Age Glow'].color_ramp
pick = [int(i) for i in np.linspace(0, len(age) - 1, 9)] + [int(np.argmin(age)), int(np.argmax(age))]
out['ve'] = None if ve is None else {'mat': ve[1], 'n': len(ve[0]), 'nv': len(me.vertices),
  'pts': [[float(age[i]), [float(x) for x in ve[0][i * 3:i * 3 + 3]], [float(c) * 0.3 for c in ramp.evaluate(float(age[i]))[:3]]] for i in pick]}
e.to_mesh_clear()
print('Q2JSON ' + json.dumps(out))
'''


@unittest.skipUnless(HAS_BPY, 'bpy 없음')
class RtQ2Data(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([PY, '-c', SCRIPT, str(ROOT / 'integrations'), str(BLEND)], capture_output=True, text=True, timeout=600)
        line = next((ln for ln in r.stdout.splitlines() if ln.startswith('Q2JSON ')), None)
        assert line, r.stdout[-2000:] + r.stderr[-2000:]
        cls.d = json.loads(line[7:])

    def test_mean_base_colour_follows_multiply_mix(self):
        # TIDE-ROCK-01: 색 띠·알갱이는 실시간이 화소마다(relief.albedo) — 재질 답 바탕색은 나머지(= 1). 이어진 색 전체의 평균은 여전히 회갈색(아래 — 같은 식)
        for n in ('TW_CavernMat', 'TW_SaltCrustMat'):
            self.assertIn('albedo', self.d['mats'][n]['relief'])
            self.assertAlmostEqual(self.d['mats'][n]['baseColor'][0], 1.0, places=2)
        cav, crust = self.d['mean']['TW_CavernMat'], self.d['mean']['TW_SaltCrustMat']
        self.assertLess(max(cav[:3]), 0.35)  # 색 띠(0.06~0.62) × 알갱이 × 젖음 — 어두운 회갈색
        self.assertGreater(min(cav[:3]), 0.08)
        self.assertGreater(cav[0], cav[2])  # 회갈색(빨강 쪽) — 색 띠 가운데 (0.32, 0.22, 0.2)
        self.assertNotAlmostEqual(cav[0], crust[0], places=2)  # 두 재질이 같은 0.71이 아님

    def test_dispersion_thin_wall_film(self):
        self.assertAlmostEqual(self.d['mats']['TW_CrystalMat']['dispersion'], 1 / 18, places=4)
        fr = self.d['mats']['TW_FractureMat']
        self.assertTrue(fr.get('thinWall')); self.assertAlmostEqual(fr['thinFilm']['thickness'], 420, places=3)
        self.assertNotIn('dispersion', fr)  # 배율 0

    def test_vertex_emission_is_ramp_of_age(self):
        ve = self.d['ve']
        self.assertIsNotNone(ve); self.assertEqual(ve['mat'], 'TW_CrystalMat'); self.assertEqual(ve['n'], ve['nv'] * 3)
        for age, got, want in ve['pts']:
            for g, w in zip(got, want):
                self.assertAlmostEqual(g, w, delta=0.004, msg='tw_age %.3f' % age)  # 같은 점 값 반올림(1e-3) 차이만
        young = min(ve['pts'], key=lambda p: p[0]); old = max(ve['pts'], key=lambda p: p[0])
        self.assertGreater(young[1][2], 0.2); self.assertLess(max(old[1]), 0.01)  # 어린 결정은 청록으로 빛나고 늙은 결정은 검정

    def test_view_and_light_visibility(self):
        v = self.d['view']
        self.assertEqual(v['transform'], 'AgX'); self.assertIn('Medium High Contrast', v['look']); self.assertAlmostEqual(v['exposure'], 0.45, places=4)  # TIDE-SKILLS2-01 노출 0.2 → 0.45
        pg = self.d['lights']['PoolGlow']
        self.assertEqual(pg['visible']['camera'], False); self.assertEqual(pg['visible']['volume_scatter'], True)

    def test_render_caustics(self):
        # RT-CAUSTIC-01: 장면 Cycles 커스틱 켬을 읽음(실시간 투과 그림자가 따름)
        self.assertEqual(self.d['render'], {'causticsRefractive': True, 'causticsReflective': True})


if __name__ == '__main__':
    unittest.main()
