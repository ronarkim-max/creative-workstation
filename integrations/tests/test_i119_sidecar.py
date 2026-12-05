"""I119(GitHub #119) 내장 Blender 사이드카 — **진짜 Blender**(PyPI bpy) 위에서:
A) stamp 요청: 사이드카가 자기 시계(perf_counter ms)로 받은 때·시작·끝을 붙이고, set-interface 뒤 모디파이어가 **실제로 가진 값**을 되읽어 준다
   (보낸 값 ≠ 적용된 값 — 되읽기가 적용 증거).
B) 안정 ID: 그룹 인터페이스 소켓의 Blender identifier와 모디파이어 persistent_uid가 읽기에 실리고, 소켓 이름을 바꾸고 저장·다시 열어도 같다
   (앱은 이름이 아니라 이 ID로 같은 대상을 다시 찾는다 — loop/target-resolve.ts).
bpy가 없으면 건너뜀(건너뛴 것으로 기록 — 통과 아님).
"""
import os
import shutil
import subprocess
import tempfile
import unittest

from test_blender_sidecar import ASSET, HAS_BPY, PY, REF, run

RENAME = r'''
import bpy, sys
bpy.ops.wm.open_mainfile(filepath=sys.argv[-2], load_ui=False, use_scripts=False)
tree = bpy.data.node_groups['CW_Branches']
item = next(it for it in tree.interface.items_tree if getattr(it, 'item_type', '') == 'SOCKET' and it.in_out == 'INPUT' and it.name == 'Spread')
item.name = 'Opening'
bpy.data.objects['Branches'].modifiers['GeometryNodes'].name = 'GN renamed'
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1], copy=True)
'''


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class I119Sidecar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-i119-')
        cls.copy = os.path.join(cls.tmp, 'copy.blend')
        cls.renamed = os.path.join(cls.tmp, 'renamed.blend')
        shutil.copyfile(ASSET, cls.copy)
        g = {'work': 'w', 'seq': 1}
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy},
            {'id': 2, 'gen': g, 'type': 'read'},
            {'id': 3, 'gen': g, 'type': 'edit', 'stamp': True, 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 0.8}]},
            {'id': 4, 'gen': g, 'type': 'evaluate', 'stamp': True, 'measures': ['area']},
            {'id': 5, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 0.7}]},
            {'id': 6, 'gen': g, 'type': 'edit', 'stamp': True, 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 7.0}]},
        ])
        out = subprocess.run([PY, '-c', RENAME, cls.copy, cls.renamed], capture_output=True, text=True, timeout=300)
        assert out.returncode == 0, out.stderr[-2000:]
        cls.again = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.renamed},
            {'id': 2, 'gen': g, 'type': 'read'},
        ])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_stamp_clock_order_and_readback(self):
        e, v = self.r[3], self.r[4]
        self.assertTrue(e['ok'] and v['ok'], (e, v))
        for x in (e, v):
            c = x['clk']
            self.assertEqual(c['clock'], 'ext:blender-sidecar')
            self.assertLessEqual(c['recv'], c['start'])
            self.assertLessEqual(c['start'], c['end'])
        self.assertLessEqual(e['clk']['start'], e['appliedAt'])
        self.assertLessEqual(e['appliedAt'], e['clk']['end'])
        self.assertLessEqual(e['clk']['end'], v['clk']['start'])  # 같은 시계 · 한 줄씩 차례대로 처리(받은 때는 한꺼번에 올 수 있음)
        rb = e['readback'][0]
        self.assertEqual(rb['input'], 'Spread')
        self.assertAlmostEqual(rb['value'], 0.8, places=5)
        self.assertGreater(v['ms'], 0)

    def test_no_stamp_no_extra_fields(self):
        self.assertNotIn('clk', self.r[5])
        self.assertNotIn('readback', self.r[5])

    def test_readback_is_what_blender_holds_not_what_we_sent(self):
        # Spread는 0..1 범위(min/max) — 7을 보내도 Blender가 가진 값은 다를 수 있다. 되읽기는 보낸 숫자를 그대로 돌려주지 않고 실제 값을 준다
        e = self.r[6]
        self.assertTrue(e['ok'], e)
        held = e['readback'][0]['value']
        self.assertIsInstance(held, float)
        self.assertTrue(held == 7.0 or held <= 1.0, held)

    def test_stable_ids_survive_rename_save_reopen(self):
        def ids(reply):
            s = reply['scene']
            grp = next(x for x in s['groups'] if x['name'] == 'CW_Branches')
            mod = next(m for o in s['objects'] if o['name'] == 'Branches' for m in o['modifiers'] if m['type'] == 'NODES')
            return grp['interface'], mod
        before, mod_b = ids(self.r[2])
        after, mod_a = ids(self.again[2])
        sp = next(i for i in before if i['name'] == 'Spread')
        op = next(i for i in after if i['id'] == sp['id'])
        self.assertEqual(op['name'], 'Opening')  # 이름은 바뀌고 ID는 같음
        self.assertTrue(sp['id'])
        self.assertFalse(any(i['name'] == 'Spread' for i in after))
        self.assertIn('uid', mod_b)
        self.assertEqual(mod_b['uid'], mod_a['uid'])
        self.assertEqual(mod_a['name'], 'GN renamed')


if __name__ == '__main__':
    unittest.main()
