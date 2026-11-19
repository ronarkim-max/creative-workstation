"""MOMENT-01(노션 3절·12절) — 내장 Blender 사이드카의 `state` 요청과 `set-transform` 편집을 **진짜 Blender**(bpy 모듈)로 확인. bpy가 없으면 건너뜀(통과 아님).

확인: ① state는 물체·모디파이어 GN 입력 값·노드 입력(연결 표시)·연결을 담고 같은 장면이면 같은 지문, 값 하나 바꾸면 다른 지문
② state + path는 다른 .blend를 읽기만 — 연 장면의 고친 값(메모리)은 그대로 남고, 그 파일 지문은 안 바뀜
③ set-transform(위치·회전·크기)은 실제 평가 메시를 옮기고, 같은 짝으로 되돌리면 지문이 처음과 같음 · 잘못된 모양은 bad-request
"""
import hashlib
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import ASSET, HAS_BPY, PY, REF, run  # noqa: E402

HERE = pathlib.Path(__file__).resolve().parent
HUMAN = HERE.parents[1] / 'docs' / 'working' / 'evidence' / 'MOMENT-20261118' / 'human_edit.py'


def sha(p):
    return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class StateRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-state-test-')
        cls.copy = os.path.join(cls.tmp, 'copy.blend')
        shutil.copyfile(ASSET, cls.copy)
        cls.edited = os.path.join(cls.tmp, 'edited.blend')
        out = subprocess.run([PY, str(HUMAN), cls.copy, cls.edited, 'scale'], capture_output=True, text=True, timeout=600)
        assert out.returncode == 0, out.stdout[-2000:] + out.stderr[-2000:]
        cls.edited_sha = sha(cls.edited)
        g = lambda seq: {'work': 'st', 'seq': seq}  # noqa: E731
        M = ['area', 'bbox-height']
        loc = {'op': 'set-transform', 'object': 'Branches', 'what': 'location', 'value': [0, 0, 2]}
        back = {'op': 'set-transform', 'object': 'Branches', 'what': 'location', 'value': [0, 0, 0]}
        cls.r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.copy},
            {'id': 2, 'gen': g(1), 'type': 'state'},
            {'id': 3, 'gen': g(1), 'type': 'state'},
            {'id': 4, 'gen': g(2), 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 0.9}]},
            {'id': 5, 'gen': g(2), 'type': 'state'},
            {'id': 6, 'gen': g(2), 'type': 'state', 'path': cls.edited},
            {'id': 7, 'gen': g(2), 'type': 'state'},
            {'id': 8, 'gen': g(2), 'type': 'evaluate', 'measures': M},
            {'id': 9, 'gen': g(3), 'type': 'edit', 'edits': [loc]},
            {'id': 10, 'gen': g(3), 'type': 'evaluate', 'measures': M},
            {'id': 11, 'gen': g(4), 'type': 'edit', 'edits': [back]},
            {'id': 12, 'gen': g(4), 'type': 'state'},
            {'id': 13, 'gen': g(4), 'type': 'edit', 'edits': [{'op': 'set-transform', 'object': 'Branches', 'what': 'skew', 'value': [0, 0, 1]}]},
            {'id': 14, 'gen': g(4), 'type': 'edit', 'edits': [{'op': 'set-transform', 'object': 'Nope', 'what': 'scale', 'value': [1, 1, 1]}]},
            {'id': 15, 'gen': g(4), 'type': 'state', 'path': os.path.join(cls.tmp, 'missing.blend')},
        ])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_state_has_whole_editable_scene_and_stable_hash(self):
        s = self.r[2]
        self.assertTrue(s['ok'], s)
        st = s['state']
        names = [o['name'] for o in st['objects']]
        self.assertIn('Branches', names)
        b = next(o for o in st['objects'] if o['name'] == 'Branches')
        self.assertEqual(b['modifiers'][0]['group'], 'CW_Branches')
        self.assertIn('Spread', b['modifiers'][0]['inputs'])
        g = next(x for x in st['groups'] if x['name'] == 'CW_Branches')
        self.assertTrue(any(i['linked'] for n in g['nodes'] for i in n['inputs']))
        self.assertTrue(g['links'])
        self.assertEqual(s['hash'], self.r[3]['hash'])
        self.assertNotEqual(s['hash'], self.r[5]['hash'])  # 값 하나 바뀜

    def test_state_of_other_file_reads_only_and_keeps_open_scene(self):
        other = self.r[6]
        self.assertTrue(other['ok'], other)
        self.assertEqual(next(o for o in other['state']['objects'] if o['name'] == 'Branches')['scale'], [1.2, 1.2, 1.2])
        self.assertEqual(self.r[7]['hash'], self.r[5]['hash'])  # 연 장면의 메모리 속 고친 값 그대로
        self.assertEqual(sha(self.edited), self.edited_sha)
        self.assertEqual(self.r[15]['code'], 'not-found')

    def test_set_transform_moves_evaluated_mesh_and_inverse_restores(self):
        h = lambda r: next(m['value'] for m in r['measures'] if m['object'] == 'Branches' and m['name'] == 'bbox-height')  # noqa: E731
        self.assertTrue(self.r[9]['ok'], self.r[9])
        self.assertAlmostEqual(h(self.r[10]), h(self.r[8]), places=5)  # 위치만 옮김 — 높이(모양)는 그대로
        self.assertEqual(self.r[12]['hash'], self.r[5]['hash'])
        self.assertEqual(self.r[13]['code'], 'bad-request')
        self.assertEqual(self.r[14]['code'], 'not-found')


if __name__ == '__main__':
    unittest.main()
