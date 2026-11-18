"""BLEND-ALL-01(사용자 11-18 22:07 "우리 앱 안에 있는 블렌더로 전부 다") — 내장 Blender 사이드카의 구조 편집(노드·수정자·재질·물체·숨김·부모)을
**진짜 Blender**(bpy 모듈)로 확인. bpy가 없으면 건너뜀(통과 아님).

편집 종류마다: 장면 지문 h0 → invert(바꾸지 않음, h0 그대로) → edit → h1(≠h0) → 되돌리는 편집 → h0와 같음 → 다시 edit → h1과 같음(다시 열기 재생).
노드·수정자 편집은 실제 평가(면적)도 바뀌는지. 잘못된·되돌릴 수 없는 편집은 장면을 바꾸지 않고 거절.
"""
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import ASSET, HAS_BPY, PY, REF, run  # noqa: E402

PREP = '''
import bpy, sys
src, dst = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
m = bpy.data.materials.new('CW_Test_Red'); m.use_fake_user = True
bpy.data.objects['Branches'].data.materials.append(None)
bpy.ops.wm.save_as_mainfile(filepath=dst, copy=True)
'''
SPREAD_OUT = {'node': 'SpreadMul', 'socket': 'Value', 'dir': 'out', 'index': 0}
CASES = [
    ('node-add', {'op': 'node-add', 'ref': REF, 'type': 'ShaderNodeMath', 'name': 'CW_Add', 'location': [0, -300], 'settings': {'operation': 'ADD'},
                  'inputs': [{'index': 1, 'value': 0.25}], 'links': [{'from': SPREAD_OUT, 'to': {'node': 'CW_Add', 'socket': 'Value', 'dir': 'in', 'index': 0}}]}, False),
    ('node-remove', {'op': 'node-remove', 'ref': REF, 'node': 'SpreadMul'}, True),
    ('node-mute', {'op': 'node-mute', 'ref': REF, 'node': 'Lift', 'mute': True}, True),
    ('node-setting', {'op': 'node-setting', 'ref': REF, 'node': 'SpreadMul', 'prop': 'operation', 'value': 'ADD'}, True),
    ('mod-add', {'op': 'mod-add', 'object': 'Branches', 'type': 'SUBSURF', 'name': 'CW_Sub', 'props': {'levels': 2}}, True),
    ('mod-remove', {'op': 'mod-remove', 'object': 'Branches', 'modifier': 'GeometryNodes'}, True),
    ('mod-on', {'op': 'mod-on', 'object': 'Branches', 'modifier': 'GeometryNodes', 'viewport': False, 'render': False}, True),
    ('set-material', {'op': 'set-material', 'object': 'Branches', 'slot': 0, 'material': 'CW_Test_Red'}, False),
    ('obj-add', {'op': 'obj-add', 'kind': 'uv-sphere', 'name': 'CW_Ball', 'location': [1, 2, 3]}, False),
    ('set-hidden', {'op': 'set-hidden', 'object': 'Branches', 'viewport': True, 'render': False}, False),
    ('set-parent', {'op': 'set-parent', 'object': 'Camera', 'parent': 'Branches'}, False),
]
# 두 단계가 필요한 것: 수정자 차례(먼저 하나 더함) · 더한 물체 빼기
SETUP_MOVE = {'op': 'mod-add', 'object': 'Branches', 'type': 'BEVEL', 'name': 'CW_Bevel'}
MOVE = {'op': 'mod-move', 'object': 'Branches', 'modifier': 'CW_Bevel', 'index': 0}
SETUP_BOX = {'op': 'obj-add', 'kind': 'cube', 'name': 'CW_Box', 'location': [0, 0, 4]}
REMOVE_BOX = {'op': 'obj-remove', 'object': 'CW_Box'}
BAD = [
    {'op': 'node-add', 'ref': REF, 'type': 'GeometryNodeGroup', 'name': 'X'},              # 그룹 노드는 더하지 않음
    {'op': 'node-remove', 'ref': REF, 'node': 'Group Output'},                            # 그룹 입출력은 빼지 않음
    {'op': 'node-add', 'ref': REF, 'type': 'ShaderNodeMath', 'name': 'SpreadMul'},         # 같은 이름
    {'op': 'obj-remove', 'object': 'Branches'},                                           # 사람이 만든 메시는 빼지 않음
    {'op': 'set-parent', 'object': 'Branches', 'parent': 'Branches'},                     # 자기 자신
    {'op': 'mod-add', 'object': 'Branches', 'type': 'FLUID', 'name': 'F'},                # 목록 밖 수정자
    {'op': 'set-material', 'object': 'Branches', 'slot': 0, 'material': 'Nope'},           # 없는 재질
    {'op': 'node-setting', 'ref': REF, 'node': 'SpreadMul', 'prop': 'operation', 'value': 'NOT_AN_OP'},
]


def g(seq):
    return {'work': 'se', 'seq': seq}


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class StructEditRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-struct-edit-')
        cls.copy = os.path.join(cls.tmp, 'copy.blend')
        prep = os.path.join(cls.tmp, 'prep.py')
        pathlib.Path(prep).write_text(PREP, encoding='utf-8')
        out = subprocess.run([PY, prep, '--', str(ASSET), cls.copy], capture_output=True, text=True, timeout=600)
        assert out.returncode == 0 and os.path.isfile(cls.copy), out.stdout[-2000:] + out.stderr[-2000:]
        # 1단계: 각 편집의 되돌리는 짝을 묻는다(장면은 그대로)
        reqs, rid = [{'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.copy}, {'id': 2, 'gen': g(1), 'type': 'state'}], 10
        cls.ask = {}
        for name, e, _ in CASES:
            reqs.append({'id': rid, 'gen': g(1), 'type': 'invert', 'edits': [e]})
            cls.ask[name] = rid
            rid += 1
        reqs.append({'id': 3, 'gen': g(1), 'type': 'state'})
        cls.first = run(reqs)
        # 2단계: 편집 → 지문 → 되돌리기 → 지문 → 다시 → 지문 (각 편집마다 처음 장면에서)
        cls.rounds = {}
        reqs, rid = [{'id': 1, 'gen': g(2), 'type': 'open', 'path': cls.copy}], 100
        M = ['area', 'vertex-count', 'bbox-height']
        for name, e, measure in CASES:
            inv = cls.first[cls.ask[name]]['inverses'][0]
            ids = list(range(rid, rid + 9))
            reqs += [{'id': ids[0], 'gen': g(2), 'type': 'state'},
                     {'id': ids[1], 'gen': g(2), 'type': 'evaluate', 'measures': M},
                     {'id': ids[2], 'gen': g(2), 'type': 'edit', 'edits': [e]},
                     {'id': ids[3], 'gen': g(2), 'type': 'state'},
                     {'id': ids[4], 'gen': g(2), 'type': 'evaluate', 'measures': M},
                     {'id': ids[5], 'gen': g(2), 'type': 'edit', 'edits': [inv]},
                     {'id': ids[6], 'gen': g(2), 'type': 'state'},
                     {'id': ids[7], 'gen': g(2), 'type': 'edit', 'edits': [e]},
                     {'id': ids[8], 'gen': g(2), 'type': 'state'},
                     ]
            # 다음 편집은 처음 장면에서 — 다시 한 것을 한 번 더 되돌림
            reqs.append({'id': rid + 9, 'gen': g(2), 'type': 'edit', 'edits': [inv]})
            cls.rounds[name] = (ids, measure)
            rid += 10
        # 두 단계짜리: 수정자 차례 · 더한 물체 빼기
        reqs += [{'id': 900, 'gen': g(2), 'type': 'edit', 'edits': [SETUP_MOVE]}, {'id': 901, 'gen': g(2), 'type': 'state'},
                 {'id': 902, 'gen': g(2), 'type': 'invert', 'edits': [MOVE]}, {'id': 903, 'gen': g(2), 'type': 'edit', 'edits': [MOVE]},
                 {'id': 904, 'gen': g(2), 'type': 'state'}, {'id': 905, 'gen': g(2), 'type': 'read'},
                 {'id': 910, 'gen': g(2), 'type': 'edit', 'edits': [SETUP_BOX]}, {'id': 911, 'gen': g(2), 'type': 'state'},
                 {'id': 912, 'gen': g(2), 'type': 'invert', 'edits': [REMOVE_BOX]}, {'id': 913, 'gen': g(2), 'type': 'edit', 'edits': [REMOVE_BOX]},
                 {'id': 914, 'gen': g(2), 'type': 'state'}]
        for i, b in enumerate(BAD):
            reqs += [{'id': 950 + 2 * i, 'gen': g(2), 'type': 'edit', 'edits': [b]}]
        reqs.append({'id': 999, 'gen': g(2), 'type': 'state'})
        cls.r = run(reqs)
        # 수정자 차례 되돌리기 · 빼낸 물체 되살리기(셋째 실행: 앞 답의 되돌리기를 보냄)
        mv_inv, box_inv = cls.r[902]['inverses'][0], cls.r[912]['inverses'][0]
        cls.r2 = run([{'id': 1, 'gen': g(3), 'type': 'open', 'path': cls.copy},
                      {'id': 2, 'gen': g(3), 'type': 'edit', 'edits': [SETUP_MOVE]}, {'id': 3, 'gen': g(3), 'type': 'state'},
                      {'id': 4, 'gen': g(3), 'type': 'edit', 'edits': [MOVE]}, {'id': 5, 'gen': g(3), 'type': 'edit', 'edits': [mv_inv]},
                      {'id': 6, 'gen': g(3), 'type': 'state'},
                      {'id': 7, 'gen': g(3), 'type': 'edit', 'edits': [SETUP_BOX]}, {'id': 8, 'gen': g(3), 'type': 'state'},
                      {'id': 9, 'gen': g(3), 'type': 'edit', 'edits': [REMOVE_BOX]}, {'id': 10, 'gen': g(3), 'type': 'edit', 'edits': [box_inv]},
                      {'id': 11, 'gen': g(3), 'type': 'state'}])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_invert_does_not_change_the_scene(self):
        self.assertTrue(all(self.first[i]['ok'] for i in self.ask.values()), {k: self.first[i] for k, i in self.ask.items() if not self.first[i]['ok']})
        self.assertEqual(self.first[2]['hash'], self.first[3]['hash'])

    def test_each_kind_changes_then_undoes_exactly_then_redoes_the_same(self):
        for name, (ids, measure) in self.rounds.items():
            with self.subTest(name):
                r = self.r
                for i in ids:
                    self.assertTrue(r[i]['ok'], (name, i, r[i]))
                h0, h1, h_back, h_redo = r[ids[0]]['hash'], r[ids[3]]['hash'], r[ids[6]]['hash'], r[ids[8]]['hash']
                self.assertNotEqual(h0, h1, '편집이 장면 상태를 바꿈')
                self.assertEqual(h0, h_back, '되돌리면 처음과 같은 지문')
                self.assertEqual(h1, h_redo, '다시 하면 같은 결과(다시 열기 재생)')
                if measure:
                    a0 = {m['name']: m['value'] for m in r[ids[1]]['measures'] if m['object'] == 'Branches'}
                    a1 = {m['name']: m['value'] for m in r[ids[4]]['measures'] if m['object'] == 'Branches'}
                    self.assertNotEqual(a0, a1, '실제 평가 메시가 바뀜')

    def test_modifier_order_and_added_object_round_trip(self):
        self.assertTrue(self.r[903]['ok'], self.r[903])
        order = next(o for o in self.r[905]['scene']['objects'] if o['name'] == 'Branches')['modifiers']
        self.assertEqual(order[0]['name'], 'CW_Bevel')
        self.assertEqual(self.r2[3]['hash'], self.r2[6]['hash'], '차례 되돌리기')
        self.assertTrue(self.r[913]['ok'], self.r[913])
        self.assertEqual(self.r2[8]['hash'], self.r2[11]['hash'], '앱이 더한 물체를 빼고 되살리면 같은 상태')

    def test_bad_or_irreversible_edits_are_refused_without_change(self):
        for i, b in enumerate(BAD):
            with self.subTest(b['op']):
                rep = self.r[950 + 2 * i]
                self.assertFalse(rep['ok'], (b, rep))
                self.assertIn(rep['code'], ('bad-request', 'unsupported', 'not-found'))
        # 거절만 했으니 앞 상태(물체 빼기 뒤)와 같음
        self.assertEqual(self.r[914]['hash'], self.r[999]['hash'])


if __name__ == '__main__':
    unittest.main()
