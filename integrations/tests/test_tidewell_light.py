"""TIDE-LIGHT-01 실시간 화면이 장면 빛·톤을 따르는 칸 — **진짜 Blender**(bpy 5.x · 따로 된 프로세스)로 저장소 tidewell.blend.

확인: ① view_lut = 장면 보기 변환(AgX · Medium High Contrast)을 Blender OCIO 그대로 표로 — 몇 색을 save_render로 직접 변환한 값과 표를 3선형으로 읽은 값이
같음(≤ 0.01) · 근사식(three.js AgX + 대비)과는 어두운 곳에서 다름 · Look을 바꾸면 표도 바뀜(직접 편집) · 장면·그림 수 그대로(임시 장면 지움).
② world_visibility = 닫힌 동굴 카메라 자리 0 · 동굴을 숨기면 1.
③ bounce_lights = 모든 빛 함께 덩이 ≤ 12(자리·법선·반지름·재질·빛별 몫) · 점 빛(CoreGlow)은 몫 합 ≈ 1(닫힌 동굴 — 모든 빛이 겉면에 닿음) · 스폿은 원뿔 몫 이하 ·
재질 이름은 맞은 면의 재질 · 장면 확산 튐 횟수(4)를 실음 · 빛 와트를 바꿔도 몫은 그대로(실시간이 지금 와트를 곱함).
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
import bpy, sys, json, math, os, tempfile, base64, struct
sys.path.insert(0, sys.argv[-2])
import blender_rt as rt
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1], use_scripts=False)
sc = bpy.context.scene
n_sc, n_im = len(bpy.data.scenes), len(bpy.data.images)
out = {}
lut = rt.view_lut(sc)
out['lut'] = {k: lut[k] for k in ('n', 'lo', 'hi', 'key')}
raw = base64.b64decode(lut['rgb16']); n = lut['n']
vals = [v / 65535 for v in struct.unpack('<%dH' % (len(raw) // 2), raw)]
def samp(c):
    x = [min(1, max(0, (math.log2(max(c[k], 1e-10)) - lut['lo']) / (lut['hi'] - lut['lo']))) * (n - 1) for k in range(3)]
    i = [min(n - 2, int(math.floor(v))) for v in x]; f = [x[k] - i[k] for k in range(3)]; o = [0, 0, 0]
    for db in (0, 1):
        for dg in (0, 1):
            for dr in (0, 1):
                w = (f[0] if dr else 1 - f[0]) * (f[1] if dg else 1 - f[1]) * (f[2] if db else 1 - f[2]); j = ((i[2] + db) * n + i[1] + dg) * n + i[0] + dr
                for c in range(3): o[c] += w * vals[j * 3 + c]
    return o
cols = [(0.004, 0.004, 0.004), (0.0156, 0.0156, 0.0156), (0.06, 0.08, 0.1), (0.3, 0.2, 0.1), (1.5, 1.5, 1.5)]
im = bpy.data.images.new('_t', len(cols), 1, float_buffer=True)
px = []
for c in cols: px += [c[0], c[1], c[2], 1]
im.pixels.foreach_set(px)
p = os.path.join(tempfile.mkdtemp(), 'd.png'); st = sc.render.image_settings; st.file_format = 'PNG'; st.color_depth = '16'; st.color_mode = 'RGB'
sc.view_settings.exposure = 0
im.save_render(p, scene=sc); b = bpy.data.images.load(p); b.colorspace_settings.name = 'Non-Color'
direct = [list(b.pixels[i * 4:i * 4 + 3]) for i in range(len(cols))]
out['direct'] = direct; out['lutv'] = [samp(c) for c in cols]
bpy.data.images.remove(b); bpy.data.images.remove(im)
out['counts'] = [len(bpy.data.scenes) - n_sc, len(bpy.data.images) - n_im]
sc.view_settings.look = 'AgX - Base Contrast'
out['lut2key'] = rt.view_lut(sc)['key']; out['lut2'] = rt.view_lut(sc)['rgb16'] != lut['rgb16']
sc.frame_set(4600); dg = bpy.context.evaluated_depsgraph_get()
out['vis'] = rt.world_visibility(sc, dg)
b1 = rt.bounce_lights(sc, dg)
out['bounce'] = b1
bpy.data.objects['CoreGlow'].data.energy *= 3; dg = bpy.context.evaluated_depsgraph_get()
out['bounce3'] = rt.bounce_lights(sc, dg)
bpy.data.objects['Cavern'].hide_render = True; bpy.data.objects['Cavern'].hide_viewport = True
dg = bpy.context.evaluated_depsgraph_get(); dg.update()
out['vis_open'] = rt.world_visibility(sc, dg)
print('LIGHTJSON ' + json.dumps(out))
'''


@unittest.skipUnless(HAS_BPY, 'bpy 없음')
class TidewellLight(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([PY, '-c', SCRIPT, str(ROOT / 'integrations'), str(BLEND)], capture_output=True, text=True, timeout=600)
        line = next((ln for ln in r.stdout.splitlines() if ln.startswith('LIGHTJSON ')), None)
        assert line, r.stdout[-2000:] + r.stderr[-2000:]
        cls.d = json.loads(line[10:])

    def test_view_lut_is_blender_ocio(self):
        d = self.d
        self.assertEqual(d['lut']['key'], 'AgX|AgX - Medium High Contrast|1.0|sRGB')
        for a, b in zip(d['direct'], d['lutv']):
            for x, y in zip(a, b):
                self.assertLess(abs(x - y), 0.01, (a, b))
        # 어두운 회색 0.0156: Blender ≈ 0.105(노출 0) — 예전 근사(three.js AgX + 대비 1.1 · 중심 0.5)는 ≈ 0.115보다 밝은 쪽으로 어긋났던 자리
        self.assertLess(d['direct'][1][0], 0.13)
        self.assertEqual(d['counts'], [0, 0])  # 임시 장면·그림을 지움

    def test_view_lut_follows_look_edit(self):
        self.assertTrue(self.d['lut2'])
        self.assertIn('Base Contrast', self.d['lut2key'])

    def test_world_visibility(self):
        self.assertEqual(self.d['vis'], 0.0)       # 닫힌 동굴 안 카메라
        self.assertEqual(self.d['vis_open'], 1.0)  # 동굴을 숨기면 트임

    def test_bounce_lights(self):
        b = self.d['bounce']
        self.assertEqual(b['bounces'], 4)
        vs = [v for v in b['vpl'] if len(v) == 9]  # TIDE-CAUSTIC-01: 결정·물 안 산란 덩이(11칸 · test_tidewell_caustic)는 따로
        self.assertGreater(len(vs), 6); self.assertLessEqual(len(vs), 12)
        tot = {}
        for v in vs:
            self.assertEqual(len(v), 9); self.assertGreater(v[6], 0)
            self.assertAlmostEqual(math_len(v[3:6]), 1.0, places=3)
            self.assertIn(v[7], ('TW_CavernMat', 'TW_SaltCrustMat', 'TW_HaliteMat', 'TW_InclusionMat', 'TW_FractureMat'))
            for n, f in v[8].items():
                tot[n] = tot.get(n, 0.0) + f
        self.assertIn('PoolGlow', tot)
        self.assertGreater(tot['CoreGlow'], 0.9); self.assertLessEqual(tot['CoreGlow'], 1.0001)  # 점 빛 — 닫힌 동굴에서 거의 다 닿음
        self.assertLess(tot['ShaftLight'], 0.02)  # 좁은 스폿(24°) — 원뿔 몫 (1 − cos 12°)/2 ≈ 0.011 이하
        tot3 = {}
        for v in self.d['bounce3']['vpl']:
            if len(v) != 9:
                continue
            for n, f in v[8].items():
                tot3[n] = tot3.get(n, 0.0) + f
        self.assertAlmostEqual(tot['CoreGlow'], tot3['CoreGlow'], places=4)  # 와트당 몫 — 와트는 실시간이 지금 값으로 곱함

def math_len(v):
    return sum(x * x for x in v) ** 0.5


if __name__ == '__main__':
    unittest.main()
