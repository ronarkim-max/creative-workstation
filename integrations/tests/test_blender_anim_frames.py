"""TIDE-ANIM-01(사용자 PC P33 2026-11-22 "움직이질 않아. 멈춰 있는 장면만 보여 계속") 사이드카 render frame 시험 — 진짜 Blender(bpy 모듈).

확인하는 것(+ 체적만 있는 재질 표시 volume): render에 frame을 주면 **그 프레임의 장면**(키프레임)으로 그린다 · 그린 뒤 지금 프레임(월드 타임라인이 쥔 자리)은 그대로 돌아옴 ·
지금 프레임에서 따로 그린 그림과 화소가 같음(진짜 그 프레임의 렌더) · 다른 프레임은 그림이 다름 · 정수가 아니면 거절.
"""
import os
import pathlib
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

# 카메라 앞에서 빛나는 판이 프레임 1 → 49 사이에 왼쪽에서 오른쪽으로 움직임(키프레임 · 선형)
MAKE = '''import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.fps = 24; s.frame_start = 1; s.frame_end = 49
cd = bpy.data.cameras.new("Cam"); cam = bpy.data.objects.new("Cam", cd); s.collection.objects.link(cam); s.camera = cam
cam.location = (0, -6, 0); cam.rotation_euler = (1.5708, 0, 0)
me = bpy.data.meshes.new("P"); me.from_pydata([(-0.5,0,-0.5),(0.5,0,-0.5),(0.5,0,0.5),(-0.5,0,0.5)], [], [(0,1,2,3)])
ob = bpy.data.objects.new("Glow", me); s.collection.objects.link(ob)
m = bpy.data.materials.new("E"); m.use_nodes = True; t = m.node_tree
for n in list(t.nodes): t.nodes.remove(n)
em = t.nodes.new("ShaderNodeEmission"); em.inputs["Strength"].default_value = 5; out = t.nodes.new("ShaderNodeOutputMaterial"); t.links.new(em.outputs[0], out.inputs[0])
me.materials.append(m)
ob.location = (-1.5, 0, 0); ob.keyframe_insert("location", frame=1)
ob.location = (1.5, 0, 0); ob.keyframe_insert("location", frame=49)
bpy.ops.mesh.primitive_cube_add(location=(0, -20, 0)); fog = bpy.context.active_object; fog.name = "Fog"
v = bpy.data.materials.new("FogMat"); v.use_nodes = True; vt = v.node_tree
for n in list(vt.nodes): vt.nodes.remove(n)
pv = vt.nodes.new("ShaderNodeVolumePrincipled"); vo = vt.nodes.new("ShaderNodeOutputMaterial"); vt.links.new(pv.outputs[0], vo.inputs["Volume"])
fog.data.materials.append(v)
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])
'''


def png_rgb(path):
    """8비트 RGB/RGBA PNG → (폭, 높이, 화소 바이트 목록) — 필터 0~4 풀기(시험용 작은 해독기)"""
    b = pathlib.Path(path).read_bytes()
    pos, idat, w, h, ch = 8, b'', 0, 0, 3
    while pos < len(b):
        n, kind = struct.unpack('>I4s', b[pos:pos + 8])
        data = b[pos + 8:pos + 8 + n]
        if kind == b'IHDR':
            w, h, depth, ctype = struct.unpack('>IIBB', data[:10])
            assert depth == 8 and ctype in (2, 6), (depth, ctype)
            ch = 3 if ctype == 2 else 4
        elif kind == b'IDAT':
            idat += data
        pos += 12 + n
    raw, stride, rows, prev = zlib.decompress(idat), w * ch, [], bytearray(w * ch)
    for y in range(h):
        f, line = raw[y * (stride + 1)], bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a = line[i - ch] if i >= ch else 0
            c = prev[i - ch] if i >= ch else 0
            p = a + prev[i] - c
            pr = a if abs(p - a) <= abs(p - prev[i]) and abs(p - a) <= abs(p - c) else prev[i] if abs(p - prev[i]) <= abs(p - c) else c
            line[i] = (line[i] + (0, a, prev[i], (a + prev[i]) // 2, pr)[f]) & 255
        rows.append(bytes(line[j] for j in range(stride) if j % ch < 3)); prev = line
    return w, h, b''.join(rows)


def diff(a, b):
    return sum(abs(x - y) for x, y in zip(a[2], b[2])) / len(a[2]) / 255


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class AnimFrames(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-anim-')
        cls.scene = os.path.join(cls.tmp, 'glow.blend')
        subprocess.run([PY, '-c', MAKE, cls.scene], check=True, capture_output=True, timeout=180)
        g = {'work': 'w1', 'seq': 1}
        o = lambda n: os.path.join(cls.tmp, n)  # noqa: E731
        r = lambda i, out, **k: {'id': i, 'gen': g, 'type': 'render', 'out': o(out), 'width': 48, 'height': 32, 'engine': 'CYCLES', 'samples': 2, **k}  # noqa: E731
        cls.o = staticmethod(o)
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.scene},
            {'id': 2, 'gen': g, 'type': 'frame', 'frame': 1},
            r(3, 'anim-f49.png', frame=49),        # 지금 프레임 1에서 프레임 49를 그림
            {'id': 4, 'gen': g, 'type': 'state'},  # 지금 프레임은 1 그대로
            r(5, 'anim-f1.png', frame=1),
            {'id': 6, 'gen': g, 'type': 'frame', 'frame': 49},
            r(7, 'now-f49.png'),                  # 지금 프레임 49에서 그냥 그림(기준)
            r(8, 'bad.png', frame=2.5),
            {'id': 9, 'gen': g, 'type': 'evaluate'},
        ])

    def test_renders_that_frame_and_puts_current_back(self):
        a = self.r[3]
        self.assertTrue(a['ok'], a); self.assertEqual((a['type'], a['frame'], a['view']), ('rendered', 49, 'Cam'))
        self.assertEqual(self.r[4]['state']['frame'], 1)

    def test_pixels_equal_a_render_made_at_that_frame(self):
        f49, f1, ref = png_rgb(self.o('anim-f49.png')), png_rgb(self.o('anim-f1.png')), png_rgb(self.o('now-f49.png'))
        self.assertLess(diff(f49, ref), 0.002)        # 같은 프레임 = 같은 그림
        self.assertGreater(diff(f49, f1), 0.02)        # 다른 프레임 = 판이 다른 자리

    def test_volume_only_material_is_marked(self):
        mats = {m['object']: m.get('material') or {} for m in self.r[9]['meshes']}
        self.assertTrue(mats['Fog'].get('volume'))  # 안개 상자: 겉면 없음 — 앱 실시간 화면이 불투명 상자로 그리지 않게
        self.assertNotIn('volume', mats['Glow'])

    def test_bad_frame_refused(self):
        self.assertFalse(self.r[8]['ok']); self.assertEqual(self.r[8]['code'], 'bad-request')


if __name__ == '__main__':
    unittest.main()
