"""PERF-LINK-01(ART-TIDEWELL-01 결함 2) 사이드카 known 지문 시험 — **진짜 Blender**(bpy 모듈).

장면: gn-a.blend(GN 'CW_Branches' — Spread가 모양을 바꿈) + 바뀌지 않는 큰 물체 Rock(격자 200×200) + 키프레임으로 움직이는 Mover.
확인하는 것:
- known이 없는 옛 요청은 예전 답 그대로(fp·sent 없음) — 옛 앱이 그대로 돎
- known = {}: 같은 메시 + 물체마다 지문(fp) · 재기 같음
- known = 지금 지문: 메시를 하나도 다시 안 보냄(same) · 재기는 전부 같음(진짜 평가값 — 지문별로 기억한 값)
- GN 노출 입력(Spread)을 바꾸면 그 물체만 다시 옴 · 재기 = 새로 연 사이드카가 같은 상태를 전부 평가한 값
- 월드 프레임을 바꾸면 키프레임 물체(Mover)도 다시 옴 · Rock은 계속 같음
- read known: 같으면 same(장면 없음) · 편집 뒤에는 장면 전체
- 다시 열면(open) 기억을 비움 — 같은 지문이라도 메시를 다시 보냄
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import ASSET, HAS_BPY, PY, REF, run  # noqa: E402

MAKE = '''import bpy, sys
bpy.ops.wm.open_mainfile(filepath=sys.argv[1], use_scripts=False)
s = bpy.context.scene
bpy.ops.mesh.primitive_grid_add(x_subdivisions=200, y_subdivisions=200, size=4, location=(6, 0, 0)); bpy.context.active_object.name = "Rock"
me = bpy.data.meshes.new("M"); me.from_pydata([(0,0,0),(1,0,0),(0,1,0)], [], [(0,1,2)])
ob = bpy.data.objects.new("Mover", me); s.collection.objects.link(ob)
s.render.fps = 24; s.render.fps_base = 1.0; s.frame_start = 1
ob.location = (0, 0, 0); ob.keyframe_insert("location", frame=1)
ob.location = (0, 0, 10); ob.keyframe_insert("location", frame=49)
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[2])
'''
M = ['area', 'vertex-count', 'bbox-height', 'location-z']


def size(reply):
    return len(json.dumps(reply, separators=(',', ':')))


def fps(reply):
    return {m['object']: m['fp'] for m in reply['meshes']}


def full(reply):
    return sorted(m['object'] for m in reply['meshes'] if not m.get('same'))


def vals(reply):
    return {(m['object'], m['name']): m['value'] for m in reply['measures']}


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class PerfLink(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-perf-')
        src = os.path.join(cls.tmp, 'a.blend'); shutil.copyfile(ASSET, src)
        cls.scene = os.path.join(cls.tmp, 'scene.blend')
        subprocess.run([PY, '-c', MAKE, src, cls.scene], check=True, capture_output=True, timeout=300)
        g = lambda seq: {'work': 'w', 'seq': seq}  # noqa: E731
        first = run([{'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.scene}, {'id': 2, 'gen': g(1), 'type': 'evaluate', 'measures': M, 'known': {}}, {'id': 3, 'gen': g(1), 'type': 'read'}])
        k0, h0 = fps(first[2]), first[3]['hash']
        lk = {'knownLut': first[2]['view']['lutKey']} if first[2].get('view', {}).get('lutKey') else {}  # TIDE-LIGHT-01: 가진 보기 변환 표(앱처럼)
        cls.r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.scene},
            {'id': 2, 'gen': g(1), 'type': 'evaluate', 'measures': M},                         # 옛 요청
            {'id': 3, 'gen': g(1), 'type': 'evaluate', 'measures': M, 'known': {}},           # 지문 주세요
            {**lk, 'id': 4, 'gen': g(1), 'type': 'evaluate', 'measures': M, 'known': k0},           # 다 같음
            {'id': 5, 'gen': g(1), 'type': 'read', 'known': h0},                              # 같음
            {'id': 6, 'gen': g(2), 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 1.3}]},
            {**lk, 'id': 7, 'gen': g(2), 'type': 'evaluate', 'measures': M, 'known': k0},           # Branches만
            {'id': 8, 'gen': g(2), 'type': 'read', 'known': h0},                              # 바뀜(노출 입력 값)
            {'id': 9, 'gen': g(2), 'type': 'frame', 'seconds': 2},
            {**lk, 'id': 10, 'gen': g(2), 'type': 'evaluate', 'measures': M, 'known': k0},          # + Mover
            {'id': 11, 'gen': g(3), 'type': 'open', 'path': cls.scene},
            {**lk, 'id': 12, 'gen': g(3), 'type': 'evaluate', 'measures': M, 'known': k0},          # 다시 엶: 기억 없음 → 다 보냄
        ])
        cls.k0 = k0
        # 같은 상태(Spread 1.3 · 2초)를 새 사이드카가 지문 없이 전부 평가한 값 — 재기 비교 기준
        cls.fresh = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.scene},
            {'id': 2, 'gen': g(2), 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 1.3}]},
            {'id': 3, 'gen': g(2), 'type': 'evaluate', 'measures': M},
            {'id': 4, 'gen': g(2), 'type': 'frame', 'seconds': 2},
            {'id': 5, 'gen': g(2), 'type': 'evaluate', 'measures': M},
        ])

    def test_old_request_unchanged(self):
        old, new = self.r[2], self.r[3]
        self.assertTrue(old['ok'])
        self.assertNotIn('sent', old); self.assertTrue(all('fp' not in m for m in old['meshes']))
        self.assertEqual([{k: v for k, v in m.items() if k != 'fp'} for m in new['meshes']], old['meshes'])
        self.assertEqual(new['measures'], old['measures'])
        self.assertEqual(sorted(fps(new)), ['Branches', 'Mover', 'Rock'])
        self.assertEqual(fps(new), self.k0)  # 같은 장면 = 같은 지문(다른 프로세스에서도)

    def test_all_same_sends_no_mesh_but_real_measures(self):
        r = self.r[4]
        self.assertEqual(r['sent'], 0); self.assertEqual(full(r), [])
        self.assertEqual(vals(r), vals(self.r[2]))
        self.assertLess(size(r), size(self.r[2]) / 50)

    def test_driven_input_resends_only_that_object(self):
        r = self.r[7]
        self.assertEqual(full(r), ['Branches']); self.assertEqual(r['sent'], 1)
        self.assertNotEqual(fps(r)['Branches'], self.k0['Branches']); self.assertEqual(fps(r)['Rock'], self.k0['Rock'])
        self.assertEqual(vals(r), vals(self.fresh[3]))  # 진짜 평가값(새 사이드카가 같은 상태를 전부 평가한 값과 같음)
        self.assertLess(size(r), size(self.fresh[3]) / 3)

    def test_frame_resends_keyframed_object(self):
        r = self.r[10]
        self.assertEqual(full(r), ['Branches', 'Mover'])
        self.assertEqual(vals(r), vals(self.fresh[5]))
        self.assertAlmostEqual(vals(r)[('Mover', 'location-z')], 10.0, places=4)

    def test_read_known(self):
        self.assertEqual(self.r[5], {**self.r[5], 'ok': True, 'type': 'scene', 'same': True}); self.assertNotIn('scene', self.r[5])
        self.assertIn('scene', self.r[8]); self.assertNotEqual(self.r[8]['hash'], self.r[5]['hash'])

    def test_reopen_forgets(self):
        self.assertEqual(sorted(full(self.r[12])), ['Branches', 'Mover', 'Rock'])


if __name__ == '__main__':
    unittest.main()
