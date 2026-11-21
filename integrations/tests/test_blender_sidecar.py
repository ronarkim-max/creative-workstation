"""BLEND-EMBED-01(#112) 내장 Blender 사이드카 시험 — **진짜 Blender**(PyPI 'bpy' 모듈 = Blender를 Python 모듈로 만든 것) 위에서
integrations/blender_sidecar.py를 다른 프로세스로 띄워 줄 JSON으로 이야기한다. bpy가 없으면 건너뜀(건너뛴 것으로 기록 — 통과 아님).

장면: app/e2e/assets/blend/solar-a.blend(make_blend.py로 만듦) — Geometry Nodes 'CW_Branches'(모디파이어 GeometryNodes — C 갈래 SOLARPUNK_SCENE_SHAPE와 같은 이름): Grid 점을 Spread × x만큼 올림(SetPosition
← Lift ← SpreadMul ← Group Input.Spread) → 원뿔 인스턴스 → Realize. 글 블록 cw_autoexec_probe.py(use_module=True)는 자동 실행되면
'AUTOEXEC_RAN' 물체를 만듦.

확인하는 것: 실제 GN 그룹 노드·소켓·연결·인터페이스를 읽음 · 그룹 입력 값·노드 소켓 값·연결 끊기/잇기가 **평가 메시**를 실제로 바꿈 ·
역명령으로 원래 메시로 돌아옴 · 사본 저장 → 새 사이드카로 다시 열면 같은 그룹·노드·소켓을 가리키고 바뀐 값이 남음 · 원본 파일 지문 그대로 ·
파일 안 Python이 실행되지 않음 · 오래된 세대 편집은 stale로 거절 · 렌더 한 장(PNG) · 지원 안 하는 소켓은 unsupported.
"""
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SIDECAR = ROOT / 'integrations' / 'blender_sidecar.py'
ASSET = ROOT / 'app' / 'e2e' / 'assets' / 'blend' / 'solar-a.blend'
ASSET_B = ROOT / 'app' / 'e2e' / 'assets' / 'blend' / 'solar-b.blend'
PY = os.environ.get('CW_BPY_PYTHON', sys.executable)


def _has_bpy():
    try:
        out = subprocess.run([PY, '-c', 'import bpy;print(bpy.app.version_string)'], capture_output=True, text=True, timeout=120)
        return out.returncode == 0 and out.stdout.strip()[:1].isdigit()
    except (OSError, subprocess.TimeoutExpired):
        return False


HAS_BPY = _has_bpy()
REF = {'object': 'Branches', 'modifier': 'GeometryNodes', 'group': 'CW_Branches'}
LINK = {'from': {'node': 'Lift', 'socket': 'Vector', 'dir': 'out', 'index': 0}, 'to': {'node': 'SetPosition', 'socket': 'Offset', 'dir': 'in', 'index': 3}}


def sha(p):
    return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()


def run(requests, timeout=600):
    lines = '\n'.join(json.dumps(r) for r in requests) + '\n'
    out = subprocess.run([PY, str(SIDECAR), '--stdio'], input=lines, capture_output=True, text=True, timeout=timeout)
    replies = [json.loads(l[4:]) for l in out.stdout.splitlines() if l.startswith('CWJ ')]
    assert replies and replies[0]['note'].startswith('ready'), out.stdout[-2000:] + out.stderr[-2000:]
    return {r['id']: r for r in replies[1:]}


def heights(reply):
    return {m['name']: m['value'] for m in reply['measures']}


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class SidecarRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-sidecar-')
        cls.copy = os.path.join(cls.tmp, 'copy.blend')
        cls.orig_sha = sha(ASSET)
        shutil.copyfile(ASSET, cls.copy)
        g = lambda seq: {'work': 'w1', 'seq': seq}  # noqa: E731
        M = ['area', 'vertex-count', 'bbox-height']
        cls.r = run([
            {'id': 1, 'gen': g(1), 'type': 'open', 'path': cls.copy},
            {'id': 2, 'gen': g(1), 'type': 'read'},
            {'id': 3, 'gen': g(1), 'type': 'evaluate', 'measures': M},
            {'id': 4, 'gen': g(2), 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 1.0}]},
            {'id': 5, 'gen': g(2), 'type': 'evaluate', 'measures': M},
            {'id': 6, 'gen': g(3), 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'Grid', 'socket': 2, 'value': 6}]},
            {'id': 7, 'gen': g(3), 'type': 'evaluate', 'measures': M},
            {'id': 8, 'gen': g(4), 'type': 'edit', 'edits': [{'op': 'unlink', 'ref': REF, **LINK}]},
            {'id': 9, 'gen': g(4), 'type': 'evaluate', 'measures': M},
            {'id': 10, 'gen': g(5), 'type': 'edit', 'edits': [{'op': 'link', 'ref': REF, **LINK}]},  # 역명령
            {'id': 11, 'gen': g(5), 'type': 'evaluate', 'measures': M},
            {'id': 12, 'gen': g(6), 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'Grid', 'socket': 2, 'value': 4}]},  # 역명령
            {'id': 13, 'gen': g(6), 'type': 'evaluate', 'measures': M},
            {'id': 14, 'gen': g(5), 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': 0.9}]},  # 늦게 온 옛 세대
            {'id': 15, 'gen': g(7), 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': REF, 'node': 'SetPosition', 'socket': 0, 'value': 1}]},  # 지오메트리 소켓
            {'id': 16, 'gen': g(7), 'type': 'render', 'out': os.path.join(cls.tmp, 'still.png'), 'width': 64, 'height': 48, 'samples': 2},
            {'id': 17, 'gen': g(7), 'type': 'save', 'path': cls.copy},
        ])
        cls.again = run([
            {'id': 1, 'gen': {'work': 'w1', 'seq': 8}, 'type': 'open', 'path': cls.copy},
            {'id': 2, 'gen': {'work': 'w1', 'seq': 8}, 'type': 'read'},
            {'id': 3, 'gen': {'work': 'w1', 'seq': 8}, 'type': 'evaluate', 'measures': M},
        ])

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_reads_real_gn_group(self):
        s = self.r[2]['scene']
        self.assertEqual(s['file']['blenderVersion'][:1].isdigit(), True)
        self.assertIn('Branches', [o['name'] for o in s['objects']])
        g = next(x for x in s['groups'] if x['name'] == 'CW_Branches')
        names = {n['name'] for n in g['nodes']}
        self.assertTrue({'Grid', 'SetPosition', 'Lift', 'SpreadMul', 'InstanceOnPoints', 'Realize'} <= names, names)
        self.assertIn({'from': LINK['from'], 'to': LINK['to']}, g['links'])
        spread = next(i for i in g['interface'] if i['name'] == 'Spread')
        self.assertEqual((spread['value'], spread['min'], spread['max']), (0.5, 0.0, 1.0))
        grid = next(n for n in g['nodes'] if n['name'] == 'Grid')
        self.assertEqual(grid['inputs'][2]['name'], 'Vertices X')
        self.assertEqual(grid['inputs'][2]['value'], 4.0)
        self.assertTrue(grid['inputs'][2]['editable'])
        self.assertEqual(s['missing'], [])

    def test_read_gives_node_graph_shape(self):
        '''GN-NODES-01: the app draws the group as a node graph — every node carries an absolute canvas position, its sockets, and every link names real sockets.'''
        g = next(x for x in self.r[2]['scene']['groups'] if x['name'] == 'CW_Branches')
        by = {n['name']: n for n in g['nodes']}
        for n in g['nodes']:
            self.assertEqual(len(n['at']), 2, n['name'])
            self.assertTrue(all(isinstance(v, float) for v in n['at']), n)
            self.assertEqual(len(n['location']), 2)
            self.assertTrue(all(sk['dir'] == 'in' and sk['index'] == i for i, sk in enumerate(n['inputs'])), n['name'])
            self.assertTrue(all(sk['dir'] == 'out' and sk['index'] == i for i, sk in enumerate(n['outputs'])), n['name'])
        self.assertGreater(len({tuple(n['at']) for n in g['nodes']}), 1)  # not all on one spot
        self.assertGreater(len(g['links']), 5)
        for l in g['links']:
            self.assertEqual(by[l['from']['node']]['outputs'][l['from']['index']]['name'], l['from']['socket'])
            self.assertEqual(by[l['to']['node']]['inputs'][l['to']['index']]['name'], l['to']['socket'])
            self.assertTrue(by[l['to']['node']]['inputs'][l['to']['index']]['linked'])

    def test_edits_change_evaluated_mesh_and_inverse_restores(self):
        base, spread, grid6, cut, relink, back = (heights(self.r[i]) for i in (3, 5, 7, 9, 11, 13))
        self.assertTrue(all(self.r[i]['ok'] for i in (4, 6, 8, 10, 12)), [self.r[i] for i in (4, 6, 8, 10, 12)])
        self.assertGreater(spread['bbox-height'], base['bbox-height'])        # 그룹 입력 값 → 가지가 더 벌어짐
        self.assertGreater(grid6['vertex-count'], spread['vertex-count'])     # 그룹 안 노드 소켓 값 → 점·인스턴스 수
        self.assertLess(cut['bbox-height'], grid6['bbox-height'])             # 연결 끊기 → 올림이 사라짐
        self.assertEqual(relink, grid6)                                        # 다시 잇기(역명령) → 그대로
        self.assertEqual(back, spread)                                         # 소켓 값 역명령 → 그대로
        m3 = self.r[3]['meshes'][0]
        self.assertEqual(len(m3['indices']) % 3, 0)
        self.assertGreater(len(m3['positions']), 0)

    def test_stale_generation_refused(self):
        self.assertFalse(self.r[14]['ok'])
        self.assertEqual(self.r[14]['code'], 'stale')

    def test_unsupported_socket(self):
        self.assertFalse(self.r[15]['ok'])
        self.assertEqual(self.r[15]['code'], 'unsupported')

    def test_render_one_still(self):
        self.assertTrue(self.r[16]['ok'], self.r[16])
        png = pathlib.Path(self.r[16]['out']).read_bytes()
        self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')

    def test_save_reopen_keeps_references_and_values_original_untouched(self):
        self.assertTrue(self.r[17]['ok'], self.r[17])
        g = next(x for x in self.again[2]['scene']['groups'] if x['name'] == 'CW_Branches')
        self.assertIn({'from': LINK['from'], 'to': LINK['to']}, g['links'])
        spread = next(i for i in g['interface'] if i['name'] == 'Spread')
        self.assertEqual(spread['value'], 1.0)                                 # 사본에 바뀐 값이 남음
        self.assertEqual(heights(self.again[3]), heights(self.r[13]))         # 다시 연 장면 = 저장 전 장면
        self.assertEqual(sha(ASSET), self.orig_sha)                           # 원본(첨부) 지문 그대로
        self.assertFalse(os.path.exists(self.copy + '1'))                      # .blend1 백업을 남기지 않음

    def test_embedded_python_never_runs(self):
        self.assertIn('"preference": false', self.r[1]['note'])
        objs = [o['name'] for o in self.r[2]['scene']['objects']] + [o['name'] for o in self.again[2]['scene']['objects']]
        self.assertNotIn('AUTOEXEC_RAN', objs)

    def test_other_blend_reads_differently(self):
        tmp = os.path.join(self.tmp, 'b.blend')
        shutil.copyfile(ASSET_B, tmp)
        r = run([{'id': 1, 'gen': {'work': 'w2', 'seq': 1}, 'type': 'open', 'path': tmp}, {'id': 2, 'gen': {'work': 'w2', 'seq': 1}, 'type': 'read'},
                 {'id': 3, 'gen': {'work': 'w2', 'seq': 1}, 'type': 'evaluate', 'measures': ['vertex-count']}])
        ga = next(x for x in self.r[2]['scene']['groups'] if x['name'] == 'CW_Branches')
        gb = next(x for x in r[2]['scene']['groups'] if x['name'] == 'CW_Branches')
        leaf = lambda g: next(n['type'] for n in g['nodes'] if n['name'] == 'Leaf')  # noqa: E731
        self.assertNotEqual(leaf(ga), leaf(gb))
        self.assertNotEqual(heights(r[3]), heights(self.r[3]))


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class BridgeGnInputsRealBlender(unittest.TestCase):
    """blender_bridge._gn_inputs(읽기 전용 분석 — #111 .blend 근거·PK-16이 씀)가 Blender 5.x에서 모디파이어 입력 값을 실제로 읽는지.
    5.x는 ID 속성(mod['Socket_n']) 대신 mod.properties.inputs.<identifier>.value — 고치기 전에는 value가 빠졌음."""

    def test_reads_modifier_input_value(self):
        code = (
            "import sys, json, bpy\n"
            f"sys.path.insert(0, {str(ROOT / 'integrations')!r})\n"
            "import blender_bridge as b\n"
            f"bpy.ops.wm.open_mainfile(filepath={str(ASSET)!r}, use_scripts=False)\n"
            "mod = bpy.data.objects['Branches'].modifiers['GeometryNodes']\n"
            "print('CWT ' + json.dumps(b._gn_inputs(mod)))\n"
        )
        out = subprocess.run([PY, '-c', code], capture_output=True, text=True, timeout=300)
        line = [l for l in out.stdout.splitlines() if l.startswith('CWT ')]
        self.assertTrue(line, out.stdout[-1500:] + out.stderr[-1500:])
        ins = json.loads(line[0][4:])[1]  # (그룹 이름, 입력 목록)
        spread = [i for i in ins if i['input'] == 'Spread']
        self.assertEqual(len(spread), 1, ins)
        self.assertIn('value', spread[0], '모디파이어 입력 값을 못 읽음(5.x properties.inputs)')
        self.assertIsInstance(spread[0]['value'], (int, float))


EXAMPLE = ROOT / 'integrations' / 'blender-embed' / 'examples' / 'solarpunk-branches.blend'


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class ExampleScene(unittest.TestCase):
    """배포본에 드는 예제 '솔라펑크 가지': 앱 예제(app/src/loop/solarpunk-example.ts)가 기대하는 이름·관계가 진짜 파일에 있고,
    Spread를 움직이면 **평가된 면적이 실제로 달라져** 예제의 범위(면적 0.5..3.5 → FM 변조 지수)가 죽은 연결이 아님."""

    def test_names_and_area_follows_spread(self):
        before = sha(EXAMPLE)
        with tempfile.TemporaryDirectory() as d:
            copy = pathlib.Path(d) / 'example-copy.blend'
            shutil.copyfile(EXAMPLE, copy)
            g = {'work': 'ex', 'seq': 1}
            reqs = [{'id': 1, 'gen': g, 'type': 'open', 'path': str(copy)}, {'id': 2, 'gen': g, 'type': 'read'}]
            spreads = [0.05, 0.5, 0.95]
            for i, v in enumerate(spreads):
                reqs.append({'id': 10 + 2 * i, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': v}]})
                reqs.append({'id': 11 + 2 * i, 'gen': g, 'type': 'evaluate', 'measures': ['area']})
            r = run(reqs)
        scene = r[2]['scene']
        self.assertIn(('Branches', 'CW_Branches'), [(o['name'], m.get('group')) for o in scene['objects'] for m in o['modifiers'] if m['name'] == 'GeometryNodes'])
        group = [x for x in scene['groups'] if x['name'] == 'CW_Branches'][0]
        spread = [f for f in group['interface'] if f['name'] == 'Spread' and f['dir'] == 'in'][0]
        self.assertIsInstance(spread['value'], float)
        self.assertEqual((spread['min'], spread['max']), (0.0, 1.0))
        self.assertTrue({'Grid', 'SpreadMul', 'Lift', 'SetPosition', 'Leaf', 'LeafGrow'} <= {n['name'] for n in group['nodes']})
        self.assertEqual(scene['missing'], [])
        self.assertEqual(scene['unsupported'], [])
        areas = [[m['value'] for m in r[11 + 2 * i]['measures'] if m['name'] == 'area' and m['object'] == 'Branches'][0] for i in range(len(spreads))]
        self.assertLess(areas[0], areas[1])
        self.assertLess(areas[1], areas[2])
        # 예제 범위(면적 0.5..3.5) 안에서 넓게 움직임 — 박이 칠 때마다 FM 지수가 실제로 달라질 만큼
        self.assertTrue(0.4 < areas[0] < 0.7 and 3.0 < areas[2] < 3.6, areas)
        self.assertEqual(sha(EXAMPLE), before)

    def test_no_script_text_in_shipped_example(self):
        code = "import bpy,sys,json;bpy.ops.wm.open_mainfile(filepath=sys.argv[1],use_scripts=False);print('CWT '+json.dumps([t.name for t in bpy.data.texts]))"
        out = subprocess.run([PY, '-c', code, str(EXAMPLE)], capture_output=True, text=True, timeout=300)
        line = [l for l in out.stdout.splitlines() if l.startswith('CWT ')]
        self.assertTrue(line, out.stdout[-1500:] + out.stderr[-1500:])
        self.assertEqual(json.loads(line[0][4:]), [])


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class EditExpectCas(unittest.TestCase):
    """TXN-GROUP-01: edit의 expect — 그 값이 앱이 본 값일 때만 쓰고, 아니면 code 'conflict' + 지금 값(덮지 않음). 그룹 입력·노드 소켓 둘 다."""

    def test_expect_guards_interface_and_socket(self):
        tmp = tempfile.mkdtemp(prefix='cw-cas-')
        copy = os.path.join(tmp, 'copy.blend')
        shutil.copyfile(ASSET, copy)
        g = {'work': 'cas', 'seq': 1}
        iface = lambda v, e: {'op': 'set-interface', 'ref': REF, 'input': 'Spread', 'value': v, 'expect': e}  # noqa: E731
        sock = lambda v, e: {'op': 'set-input', 'ref': REF, 'node': 'Grid', 'socket': 2, 'value': v, 'expect': e}  # noqa: E731
        r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': copy},
            {'id': 2, 'gen': g, 'type': 'edit', 'edits': [iface(0.9, 0.5)]},     # 0.5 그대로 → 씀
            {'id': 3, 'gen': g, 'type': 'edit', 'edits': [iface(0.1, 0.5)]},     # 이미 0.9 → 거절
            {'id': 4, 'gen': g, 'type': 'edit', 'edits': [iface(0.5, 0.9)]},     # 되돌리기(우리 값 그대로) → 씀
            {'id': 5, 'gen': g, 'type': 'edit', 'edits': [sock(6, 4)]},          # Grid Vertices X 4 → 6
            {'id': 6, 'gen': g, 'type': 'edit', 'edits': [sock(9, 4)]},          # 이미 6 → 거절
            {'id': 7, 'gen': g, 'type': 'read'},
        ])
        self.assertTrue(r[2]['ok'], r[2])
        self.assertFalse(r[3]['ok']); self.assertEqual(r[3]['code'], 'conflict'); self.assertRegex(r[3]['error'], r'since the app saw it \(now 0\.(9|89999)')
        self.assertTrue(r[4]['ok'], r[4]); self.assertTrue(r[5]['ok'], r[5])
        self.assertFalse(r[6]['ok']); self.assertEqual(r[6]['code'], 'conflict'); self.assertIn('(now 6', r[6]['error'])
        grp = next(x for x in r[7]['scene']['groups'] if x['name'] == 'CW_Branches')
        self.assertAlmostEqual(next(i for i in grp['interface'] if i['name'] == 'Spread' and i['dir'] == 'in')['value'], 0.5, places=5)
        grid = next(n for n in grp['nodes'] if n['name'] == 'Grid')
        self.assertEqual(grid['inputs'][2]['value'], 6)


if __name__ == '__main__':
    unittest.main()
