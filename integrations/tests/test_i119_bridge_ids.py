"""I119-B(GitHub #119 B절) 남은 몫 — 외부 앱 다리가 **대상의 안정 ID**를 구조에 실어 보낸다(이름이 바뀌어도 같은 대상).
- TD(fake-sdk: 진짜 touchdesigner_setup.py를 가짜 TD 위에서): OP.id는 그 TD 세션에서만 같음(Derivative OP Class — 파일을 다시 열면 바뀜)
  → 's:<이 다리 불러옴>:<OP.id>' 세션 ID. 이름을 바꿔도 같고, 다리를 다시 불러오면(TD를 다시 켬) 자리가 달라 앱이 ID로 비교하지 않음.
- 창 Blender 다리(blender_bridge.py · **진짜 bpy**): 물체 = session_uid(세션 ID — File > Open을 해도 이 프로세스에서는 계속 늘어남),
  모디파이어 = persistent_uid(.blend에 저장 — 물체·모디파이어 이름을 바꾸고 저장·다시 열어도 같음 · 물체를 복제하면 두 곳 → 앱이 모호로 봄).
판정(같은 대상인가)은 앱 쪽 loop/target-resolve.ts — 여기서는 다리가 보내는 것만 확인한다. bpy가 없으면 Blender 쪽은 건너뜀(통과 아님).
"""
import json
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

from fake_td import FakeTD
from test_blender_sidecar import ASSET, HAS_BPY, PY

ROOT = pathlib.Path(__file__).resolve().parents[2]
SETUP = ROOT / 'integrations' / 'touchdesigner_setup.py'


def td_snapshot(td):
    g = td.run_dat('/cw_probe/send_picture')
    return g, {o['path']: o for o in g['_snapshot'](td.find('/cw_probe/out_picture'))['ops']}


class TdIds(unittest.TestCase):
    def setUp(self):
        self.td = FakeTD()
        self.td.run_text(SETUP.read_text(encoding='utf-8'), self.td.root, str(SETUP))

    def test_session_id_follows_a_rename_and_changes_with_a_new_load(self):
        g, snap = td_snapshot(self.td)
        turn = snap['/cw_probe/turn']
        self.assertRegex(turn['uid'], r'^s:td[0-9a-f]+:\d+$')
        self.assertTrue(all(o['uid'].startswith(g['_UID_SCOPE']) for o in snap.values()), '모든 OP가 같은 자리')
        self.assertEqual(len({o['uid'] for o in snap.values()}), len(snap), 'OP마다 다른 ID')
        self.td.find('/cw_probe/turn').name = 'spin_top'  # 사람이 TD에서 이름을 바꿈 → 경로가 바뀜(선으로 이어진 OP)
        _, after = td_snapshot_same(g, self.td)
        self.assertNotIn('/cw_probe/turn', after)
        self.assertEqual(after['/cw_probe/spin_top']['uid'], turn['uid'], '이름이 바뀌어도 같은 ID')
        # TD를 다시 켬(새 가짜 TD · 다리를 새로 불러옴): 자리가 달라 옛 ID와 비교되지 않음
        again = FakeTD()
        again.run_text(SETUP.read_text(encoding='utf-8'), again.root, str(SETUP))
        g2, snap2 = td_snapshot(again)
        self.assertNotEqual(g2['_UID_SCOPE'], g['_UID_SCOPE'])
        self.assertFalse(snap2['/cw_probe/turn']['uid'].startswith(g['_UID_SCOPE']))


def td_snapshot_same(g, td):
    return g, {o['path']: o for o in g['_snapshot'](td.find('/cw_probe/out_picture'))['ops']}


BRIDGE_REAL = r'''
import json, sys
sys.path.insert(0, sys.argv[-3])
import bpy
import blender_bridge as bb
src, renamed = sys.argv[-2], sys.argv[-1]
def snap():
    return {o['path']: o for o in bb.blender_snapshot(bpy.context.scene)['ops']}
out = {'scope': bb._UID_SCOPE}
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
out['before'] = snap()
ob = bpy.data.objects['Branches']
ob.name = 'Tree'
ob.modifiers['GeometryNodes'].name = 'Growth'
out['renamed_live'] = snap()
bpy.ops.wm.save_as_mainfile(filepath=renamed)
bpy.ops.wm.open_mainfile(filepath=renamed, load_ui=False, use_scripts=False)
out['reopened'] = snap()
dup = bpy.data.objects['Tree'].copy()
dup.name = 'Tree copy'
bpy.context.scene.collection.objects.link(dup)
out['duplicated'] = snap()
print('CWI119 ' + json.dumps(out))
'''


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class BlenderBridgeIds(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-i119b-')
        copy, renamed = os.path.join(cls.tmp, 'copy.blend'), os.path.join(cls.tmp, 'renamed.blend')
        shutil.copyfile(ASSET, copy)
        r = subprocess.run([PY, '-c', BRIDGE_REAL, str(ROOT / 'integrations'), copy, renamed], capture_output=True, text=True, timeout=300)
        line = next((x for x in r.stdout.splitlines() if x.startswith('CWI119 ')), None)
        assert line, (r.returncode, r.stdout[-1500:], r.stderr[-1500:])
        cls.r = json.loads(line[7:])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_modifier_id_survives_rename_save_reopen(self):
        before, live, again = self.r['before'], self.r['renamed_live'], self.r['reopened']
        mod = before['/Branches/GeometryNodes']
        self.assertRegex(mod['uid'], r'^p:bmod:-?\d+$')
        self.assertNotIn('/Branches/GeometryNodes', again)
        self.assertEqual(live['/Tree/Growth']['uid'], mod['uid'], '이름을 바꾼 그 자리(같은 세션)')
        self.assertEqual(again['/Tree/Growth']['uid'], mod['uid'], '저장·다시 열기 뒤에도 같은 ID(.blend에 저장됨)')

    def test_object_session_id_follows_a_rename_but_not_a_reload(self):
        before, live, again = self.r['before'], self.r['renamed_live'], self.r['reopened']
        obj = before['/Branches']
        self.assertTrue(obj['uid'].startswith(self.r['scope']), obj)
        self.assertEqual(live['/Tree']['uid'], obj['uid'], '이 세션에서 이름을 바꿈 → 같은 ID')
        # 다시 열면 Blender가 새 session_uid를 줌(같은 자리 · 다른 값): 앱은 같은 자리의 다른 ID = 다른 물체로 보지 않도록 ID로 판정하지 않음
        self.assertNotEqual(again['/Tree']['uid'], obj['uid'])
        self.assertFalse(any(o.get('uid') == obj['uid'] for o in again.values()), '옛 session ID가 다른 물체에 다시 쓰이지 않음')

    def test_duplicate_object_copies_the_modifier_id(self):
        d = self.r['duplicated']
        self.assertEqual(d['/Tree/Growth']['uid'], d['/Tree_copy/Growth']['uid'], '복제하면 두 곳 → 앱이 원래 경로가 없으면 미해결로 봄')
        self.assertNotEqual(d['/Tree']['uid'], d['/Tree_copy']['uid'])


if __name__ == '__main__':
    unittest.main()
