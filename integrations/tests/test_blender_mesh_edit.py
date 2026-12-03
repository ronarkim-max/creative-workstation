"""D8-B·C(승인 명세 D8 · 사용자 2026-12-03 "명세상 막힌 것은 적용해") — 앱 3D 뷰포트의 점·변·면 편집이 **진짜 Blender**(bpy 모듈) 메시를 bmesh로 고치는가.
bpy가 없으면 건너뜀(통과 아님). CW_BPY_PYTHON = bpy가 든 파이썬.

  T02 앱 편집 뒤 Blender 실제 자료 다시 읽기(mesh 요청 = 사이드카가 그 메시에서 읽은 값 · bpy로 따로 확인)
  T03 양쪽이 같은 정본: 앱 편집이 든 장면을 떠 둔 .blend(blend.keep 길)를 다른 Blender가 열어도 같은 점 · 그 파일을 Blender에서 고친 것을 사이드카가 그대로 읽음
  T04 되돌리기 한 칸 = 정확히 전 메시(점 값은 비트까지 · 위상 연산은 점·변·면·속성·메시 이름까지)
  T05 외부 원본 .blend SHA 불변 · 연 사본도 저장 안 함
  T06 위상이 바뀌면 그 전에 고른 번호의 편집은 거절(번호는 영구 ID 아님)
  T07 셰이프 키·다중 해상도 = 이유와 거절 · 속성을 잃는 연산은 미리 시험에서 거절
  다시 열기 = 사본 + 기록 다시 적용이 같은 위상(결정적)
  D8-BEVEL(사용자 2026-12-03 21시 승인): 변·점 모서리 깎기 = Blender bmesh.ops.bevel 그대로(같은 값으로 bpy에서 따로 돌린 결과와 같음) · 체크포인트·되돌리기·다시 열기 · 거절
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

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run, sha  # noqa: E402

MAKE = r'''
import bpy, bmesh, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
def cube(name, size=2.0):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=size); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob
box = cube('Box'); box.location = (1.0, 0.0, 0.5)
uv = box.data.uv_layers.new(name='UVMap')
for i, d in enumerate(uv.data): d.uv = (0.01 * i, 0.5 - 0.01 * i)
box.data.materials.append(bpy.data.materials.new('Clay')); box.data.materials.append(bpy.data.materials.new('Stone'))
box.data.polygons[1].material_index = 1
box.data.attributes.new('zeros', 'FLOAT', 'POINT')
a = box.data.attributes.new('heat', 'FLOAT', 'POINT')
for i, d in enumerate(a.data): d.value = i * 0.25
box.data.attributes.new('tag', 'INT', 'FACE')
g = box.vertex_groups.new(name='Top'); g.add([0, 1], 0.5, 'REPLACE'); g.add([2], 0.25, 'REPLACE')
tw = cube('Twin'); tw.location = (0, 4, 0)
k = cube('Keyed'); k.location = (4, 0, 0); k.shape_key_add(name='Basis'); k.shape_key_add(name='Up')
m = cube('Multi'); m.location = (-4, 0, 0); m.modifiers.new('Multires', 'MULTIRES')
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
'''

PEEK = r'''
import bpy, sys, json
bpy.ops.wm.open_mainfile(filepath=sys.argv[-2])
me = bpy.data.objects['Box'].data
print('PEEK ' + json.dumps({'co': [c for v in me.vertices for c in v.co], 'n': len(me.vertices), 'name': me.name}))
'''

HANDEDIT = r'''
import bpy, sys
bpy.ops.wm.open_mainfile(filepath=sys.argv[-2])
bpy.data.objects['Box'].data.vertices[3].co.z += 0.75
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1], copy=True)
'''


def bpy_run(code, *args):
    out = subprocess.run([PY, '-c', code, '--', *args], capture_output=True, text=True, timeout=300)
    assert out.returncode == 0, out.stderr[-2000:]
    return out.stdout


def peek(path):
    line = next(l for l in bpy_run(PEEK, str(path), 'x').splitlines() if l.startswith('PEEK '))
    return json.loads(line[5:])


def f32(x):
    import struct
    return struct.unpack('<f', struct.pack('<f', x))[0]


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class MeshEditRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-mesh-edit-')
        cls.source = os.path.join(cls.tmp, 'source.blend')
        bpy_run(MAKE, cls.source)
        cls.source_sha = sha(cls.source)
        cls.copy = os.path.join(cls.tmp, 'copy.blend')
        shutil.copyfile(cls.source, cls.copy)
        cls.copy_sha = sha(cls.copy)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, True)

    def g(self, s=1):
        return {'work': 'd8', 'seq': s}

    def test_read_and_refusals(self):
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Keyed'},
            {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Multi'},
            {'id': 5, 'gen': self.g(), 'type': 'mesh', 'object': 'Nope'},
        ])
        b = r[2]
        self.assertTrue(b['ok'], b)
        self.assertEqual(b['counts'], [8, 12, 6])
        self.assertEqual(b['unsupported'], [])
        self.assertEqual(len(b['co']), 24)
        self.assertEqual(len(b['edges']), 24)
        self.assertEqual(sum(b['sizes']), len(b['faces']))
        self.assertEqual(b['co'], peek(self.copy)['co'])  # 사이드카가 준 값 = 그 파일의 실제 점 값(정확히)
        self.assertIn(['heat', 'POINT', 'FLOAT'], b['attributes'])
        self.assertEqual(b['groups'], ['Top'])
        self.assertEqual(b['mesh'], 'Box')
        self.assertEqual(b['materials'], ['Clay', 'Stone'])
        self.assertTrue(any('셰이프 키' in w for w in r[3]['unsupported']), r[3])
        self.assertTrue(any('Multires' in w for w in r[4]['unsupported']), r[4])
        self.assertFalse(r[5]['ok'])
        # T07: 거절은 이유와 함께 — 아무것도 바꾸지 않음
        topo = r[3]['topo']
        r2 = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-verts', 'object': 'Keyed', 'topo': topo, 'verts': [0], 'co': [9, 9, 9]}]},
            {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-op', 'object': 'Multi', 'topo': r[4]['topo'], 'kind': 'subdivide', 'mode': 'edge', 'verts': [0, 1, 2, 3], 'ckpt': 'c1'}]},
            {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Keyed'},
        ])
        self.assertFalse(r2[2]['ok']); self.assertEqual(r2[2]['code'], 'unsupported'); self.assertIn('셰이프 키', r2[2]['error'])
        self.assertFalse(r2[3]['ok']); self.assertEqual(r2[3]['code'], 'unsupported')
        self.assertEqual(r2[4]['co'], r[3]['co'])
        self.assertEqual(sha(self.copy), self.copy_sha)

    def test_points_readback_undo_exact_and_files_untouched(self):
        r = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}])
        m0 = r[2]
        verts = [0, 3, 5]
        after = [0.123456789, -1.5, 2.25, 0.3, 0.7, -0.9, 1.1, 1.2, 1.3]
        before = [m0['co'][3 * i + k] for i in verts for k in range(3)]
        e = {'op': 'mesh-verts', 'object': 'Box', 'topo': m0['topo'], 'verts': verts, 'co': after}
        inv = {'op': 'mesh-verts', 'object': 'Box', 'topo': m0['topo'], 'verts': verts, 'co': before}
        kept = os.path.join(self.tmp, 'kept-verts.blend')
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [e]},
            {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 4, 'gen': self.g(), 'type': 'save', 'path': kept, 'copy': True},
            {'id': 5, 'gen': self.g(), 'type': 'edit', 'edits': [inv]},
            {'id': 6, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(all(r[i]['ok'] for i in r), r)
        m1 = r[3]
        for k, i in enumerate(verts):  # T02: 다시 읽은 값 = 보낸 값의 float32(Blender가 실제로 가진 값)
            self.assertEqual(m1['co'][3 * i:3 * i + 3], [f32(x) for x in after[3 * k:3 * k + 3]])
        self.assertEqual(m1['topo'], m0['topo'])
        self.assertEqual(r[6]['co'], m0['co'])  # T04: 비트까지 그대로
        self.assertEqual(r[6]['fp'], m0['fp'])  # 위치 밖 값(UV·면 재질 번호·정점 가중치)도 그대로
        # T03: 떠 둔 파일을 다른 Blender가 열어도 앱이 고친 점
        self.assertEqual(peek(kept)['co'], m1['co'])
        # T03(반대쪽): 그 파일을 Blender에서 고친 것 → 사이드카가 그대로 읽음(D8-A 받아들이기 길의 파일)
        hand = os.path.join(self.tmp, 'hand.blend')
        bpy_run(HANDEDIT, kept, hand)
        r = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': hand}, {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}])
        self.assertEqual(r[2]['co'][11], f32(m1['co'][11] + 0.75))
        # T05
        self.assertEqual(sha(self.source), self.source_sha)
        self.assertEqual(sha(self.copy), self.copy_sha)

    def test_topology_ops_checkpoint_undo_and_replay(self):
        r = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}])
        m0 = r[2]
        # 면 하나(점 4개가 다 골라진 면): 처음 면의 점
        face0 = m0['faces'][0:m0['sizes'][0]]
        mdir = os.path.join(self.tmp, 'mesh')
        ext = {'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': 'extrude', 'mode': 'face', 'verts': face0, 'offset': [0, 0, 0.5], 'ckpt': 'ck-ext', 'meshDir': mdir}
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box', 'try': ext},
            {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 4, 'gen': self.g(), 'type': 'edit', 'edits': [ext]},
            {'id': 5, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            # T06: 위상이 바뀐 뒤 옛 번호(옛 topo)의 편집 = 거절
            {'id': 6, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-verts', 'object': 'Box', 'topo': m0['topo'], 'verts': [0], 'co': [0, 0, 0]}]},
            {'id': 7, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-ext'}]},
            {'id': 8, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 9, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-ext'}]},
        ])
        self.assertTrue(r[2]['try']['ok'], r[2]); self.assertEqual(r[2]['try']['counts'], [12, 20, 10])
        self.assertEqual(r[3]['co'], m0['co'])  # 미리 시험은 장면을 안 바꿈
        self.assertTrue(r[4]['ok'], r[4])
        m1 = r[5]
        self.assertEqual(m1['counts'], [12, 20, 10])
        self.assertNotEqual(m1['topo'], m0['topo'])
        self.assertEqual(m1['attributes'], m0['attributes'])  # 속성 그대로(잃지 않음)
        self.assertEqual(m1['groups'], ['Top'])
        self.assertEqual(m1['mesh'], 'Box')
        new = m1['co'][24:]
        self.assertEqual(len(new), 12)
        want = sorted((m0['co'][3 * i], m0['co'][3 * i + 1], f32(m0['co'][3 * i + 2] + 0.5)) for i in face0)
        self.assertEqual(sorted(tuple(new[k:k + 3]) for k in range(0, 12, 3)), want)  # 새 점 = 고른 면의 점 + 밀어낸 거리
        self.assertFalse(r[6]['ok']); self.assertEqual(r[6]['code'], 'not-found'); self.assertIn('위상', r[6]['error'])
        self.assertTrue(r[7]['ok'], r[7])
        m2 = r[8]
        for k in ('co', 'edges', 'faces', 'sizes', 'topo', 'attributes', 'groups', 'mesh', 'counts', 'fp', 'materials'):
            self.assertEqual(m2[k], m0[k], k)  # T04: 체크포인트로 정확히 전 메시
        self.assertFalse(r[9]['ok'])  # 체크포인트는 한 번 씀(다시 = 이유와 거절 → 앱은 사본을 다시 열고 기록 다시 적용)
        # 합치기 · 나누기 · 다시 열기(사본 + 기록)가 같은 위상
        merge = {'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': 'merge', 'mode': 'vert', 'verts': face0[:2], 'ckpt': 'ck-m'}
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [merge]},
            {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 4, 'gen': self.g(2), 'type': 'open', 'path': self.copy},
            {'id': 5, 'gen': self.g(2), 'type': 'edit', 'edits': [ext]},
            {'id': 6, 'gen': self.g(2), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(all(r[i]['ok'] for i in r), r)
        self.assertEqual(r[3]['counts'][0], 7)
        self.assertEqual(r[6]['topo'], m1['topo'])  # 다시 열고 같은 기록 → 같은 결과(번호 차례까지 — 처음 결과를 쓴 메시 체크포인트에서)
        self.assertEqual(r[6]['co'], m1['co'])
        self.assertEqual(r[6]['attributes'], m1['attributes']); self.assertEqual(r[6]['mesh'], 'Box'); self.assertEqual(r[6]['materials'], ['Clay', 'Stone']); self.assertEqual(r[6]['fp'], m1['fp'])  # 면 재질 번호·UV 값·정점 가중치까지(전체 상태 지문)
        self.assertEqual(os.listdir(mdir), ['ck-ext.mesh.blend'])
        out = bpy_run("import bpy,sys\nbpy.ops.wm.open_mainfile(filepath=sys.argv[-1])\nprint('IDS', sorted(m.name for m in bpy.data.meshes), len(bpy.data.materials), len(bpy.data.objects))", os.path.join(mdir, 'ck-ext.mesh.blend'))
        self.assertRegex(out, r"IDS \['Box[.0-9]*'\] 0 0")  # 그 메시 하나만(물체·재질 없음 — 전체 .blend 복제 아님)
        # 다시 연 뒤에도 되돌리기 = 정확히 전 메시 · 다른 편집의 체크포인트 파일이면 쓰지 않고 연산을 다시 돌림(파일은 그대로)
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [ext]},
            {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-ext'}]},
            {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 5, 'gen': self.g(), 'type': 'edit', 'edits': [{**ext, 'offset': [0, 0, 2]}]},
            {'id': 6, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(r[2]['ok'] and 'replay' in r[2]['note'], r[2])
        self.assertEqual(r[4]['co'], m0['co']); self.assertEqual(r[4]['topo'], m0['topo']); self.assertEqual(r[4]['fp'], m0['fp'])
        self.assertTrue(r[5]['ok'], r[5]); self.assertNotIn('replay', r[5]['note'])
        self.assertEqual(r[6]['counts'], m1['counts']); self.assertNotEqual(r[6]['co'], m1['co'])  # 밀어낸 거리 2(옛 결과 0.5로 덮지 않음)
        self.assertEqual(os.listdir(mdir), ['ck-ext.mesh.blend'])
        sub = {'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': 'subdivide', 'mode': 'edge', 'verts': face0, 'ckpt': 'ck-s'}
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [sub]},
            {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 4, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-s'}]},
            {'id': 5, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(all(r[i]['ok'] for i in r), r)
        self.assertGreater(r[3]['counts'][0], 8)
        self.assertEqual(r[5]['co'], m0['co']); self.assertEqual(r[5]['topo'], m0['topo']); self.assertEqual(r[5]['fp'], m0['fp'])
        self.assertEqual(sha(self.source), self.source_sha)
        self.assertEqual(sha(self.copy), self.copy_sha)

    def test_saved_scene_keeps_no_checkpoint(self):
        '''체크포인트(메시 사본)는 메모리에만 — 떠 둔 .blend에 남지 않음(매 편집 전체 파일 복제 없음 · 정본에 찌꺼기 없음).'''
        r = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}])
        m0 = r[2]
        face0 = m0['faces'][0:m0['sizes'][0]]
        kept = os.path.join(self.tmp, 'kept-topo.blend')
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': 'extrude', 'mode': 'face', 'verts': face0, 'offset': [0, 0, 1], 'ckpt': 'k'}]},
            {'id': 3, 'gen': self.g(), 'type': 'save', 'path': kept, 'copy': True},
        ])
        self.assertTrue(all(r[i]['ok'] for i in r), r)
        out = bpy_run("import bpy,sys\nbpy.ops.wm.open_mainfile(filepath=sys.argv[-1])\nprint('MESHES', sorted(m.name for m in bpy.data.meshes))", kept)
        names = next(l for l in out.splitlines() if l.startswith('MESHES'))
        self.assertEqual(names, "MESHES ['Box', 'Keyed', 'Multi', 'Twin']")
        mats = bpy_run("import bpy,sys\nbpy.ops.wm.open_mainfile(filepath=sys.argv[-1])\nprint('MATS', sorted(m.name for m in bpy.data.materials))", kept)
        self.assertIn("MATS ['Clay', 'Stone']", mats)  # 재질이 겹쳐 생기지 않음


    def base(self):
        r = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}, {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Twin'}])
        return r[2], r[3]

    def ext_of(self, m, ck, mdir, off=0.5):
        face0 = m['faces'][0:m['sizes'][0]]
        return {'op': 'mesh-op', 'object': m['object'], 'topo': m['topo'], 'kind': 'extrude', 'mode': 'face', 'verts': face0, 'offset': [0, 0, off], 'ckpt': ck, **({'meshDir': mdir} if mdir else {})}

    def test_replay_file_only_for_the_same_whole_state(self):
        '''검토 1차 2: 같은 위상이라도 앞 상태(점 값)가 다르면 옛 결과 파일로 덮지 않고 연산을 다시 돌림.'''
        m0, _ = self.base()
        mdir = tempfile.mkdtemp(prefix='m-', dir=self.tmp)
        ext = self.ext_of(m0, 'ck-st', mdir)
        first = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [ext]}, {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}])
        self.assertTrue(first[2]['ok'] and 'replay' not in first[2]['note'], first[2])
        moved = [m0['co'][15] + 3, m0['co'][16], m0['co'][17]]
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-verts', 'object': 'Box', 'topo': m0['topo'], 'verts': [5], 'co': moved}]},
            {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [ext]},
            {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(r[3]['ok'], r[3]); self.assertNotIn('replay', r[3]['note'])
        self.assertEqual(r[4]['co'][15:18], [f32(x) for x in moved])  # 옮긴 점이 살아 있음(옛 결과로 덮이지 않음)
        self.assertNotEqual(r[4]['fp'], first[3]['fp'])

    def test_failed_result_write_puts_the_mesh_back(self):
        '''검토 1차 3: 결과 파일을 못 쓰면 메시를 되돌리고 오류 · 되돌리기 체크포인트도 남기지 않음.'''
        m0, _ = self.base()
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [self.ext_of(m0, 'ck-w', self.source)]},  # meshDir = 파일 → 폴더를 못 만듦
            {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 4, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-w'}]},
        ])
        self.assertFalse(r[2]['ok']); self.assertEqual(r[2]['code'], 'blender-error'); self.assertIn('되돌렸어요', r[2]['error'])
        self.assertEqual(r[3]['fp'], m0['fp'])
        self.assertFalse(r[4]['ok']); self.assertEqual(r[4]['code'], 'not-found')
        self.assertEqual(sha(self.source), self.source_sha)

    def test_restore_refuses_when_changed_elsewhere(self):
        '''검토 1차 5: 연산 뒤 다른 곳(사람 · Blender 창 · MCP)에서 그 메시를 고쳤으면 되돌리기가 그 고침을 버리지 않고 이유와 거절.'''
        m0, _ = self.base()
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [self.ext_of(m0, 'ck-p', None)]},
            {'id': 3, 'gen': self.g(), 'type': 'mcp', 'action': 'command', 'command': {'type': 'execute_code', 'params': {'code': "import bpy\nbpy.data.objects['Box'].data.vertices[0].co.x += 1.0\n"}}},
            {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 5, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-p'}]},
            {'id': 6, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(r[2]['ok'] and r[3]['ok'], r)
        self.assertFalse(r[5]['ok']); self.assertEqual(r[5]['code'], 'conflict'); self.assertIn('needs-person', r[5]['error'])
        self.assertEqual(r[6]['fp'], r[4]['fp'])  # 그 고침 그대로

    def test_memory_cap_spills_to_file_and_undo_stays_exact(self):
        '''검토 1차 4: 메모리 체크포인트 상한(시험은 1개) — 넘으면 가장 오래된 것을 관리 폴더 파일로 · 되돌리기는 그대로 정확 · 폴더가 없으면 not-found(앱은 다시 열고 재적용).'''
        m0, t0 = self.base()
        mdir = tempfile.mkdtemp(prefix='m-', dir=self.tmp)
        os.environ['CW_MESH_CKPT_MAX'] = '1'
        try:
            r = run([
                {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
                {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [self.ext_of(m0, 'ck-a', mdir)]},
                {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [self.ext_of(t0, 'ck-b', mdir)]},
                {'id': 4, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Twin', 'ckpt': 'ck-b'}]},
                {'id': 5, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-a'}]},
                {'id': 6, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
                {'id': 7, 'gen': self.g(), 'type': 'mesh', 'object': 'Twin'},
                {'id': 8, 'gen': self.g(2), 'type': 'open', 'path': self.copy},
                {'id': 9, 'gen': self.g(2), 'type': 'edit', 'edits': [self.ext_of(m0, 'ck-c', None)]},
                {'id': 10, 'gen': self.g(2), 'type': 'edit', 'edits': [self.ext_of(t0, 'ck-d', None)]},
                {'id': 11, 'gen': self.g(2), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-c'}]},
            ])
        finally:
            del os.environ['CW_MESH_CKPT_MAX']
        self.assertTrue(all(r[i]['ok'] for i in range(1, 11)), r)
        self.assertIn('ck-a.before.mesh.blend', os.listdir(mdir))
        self.assertEqual(r[6]['fp'], m0['fp']); self.assertEqual(r[6]['materials'], ['Clay', 'Stone'])
        self.assertEqual(r[7]['fp'], t0['fp'])
        self.assertFalse(r[11]['ok']); self.assertEqual(r[11]['code'], 'not-found')

    def test_lost_attribute_is_refused_default_only_layer_is_not_a_loss(self):
        '''검토 1차 6·5: 층을 잃는 Blender를 흉내(CW_MESH_FAULT — 시험 전용) → 미리 시험·적용 모두 이유와 거절, 메시 그대로. 값이 전부 기본값(0)인 층은 잃어도 손실 아님.'''
        m0, _ = self.base()
        ext = self.ext_of(m0, 'ck-f', None)
        os.environ['CW_MESH_FAULT'] = 'drop:heat'
        try:
            r = run([
                {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
                {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box', 'try': ext},
                {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [ext]},
                {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            ])
            os.environ['CW_MESH_FAULT'] = 'drop:zeros'
            z = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [ext]}])
        finally:
            del os.environ['CW_MESH_FAULT']
        self.assertFalse(r[2]['try']['ok']); self.assertIn('heat', r[2]['try']['why'])
        self.assertFalse(r[3]['ok']); self.assertEqual(r[3]['code'], 'unsupported'); self.assertIn('heat', r[3]['error'])
        self.assertEqual(r[4]['fp'], m0['fp'])
        self.assertTrue(z[2]['ok'], z[2])

    def test_bevel_is_blenders_bevel_with_checkpoint_undo_replay_and_refusals(self):
        '''D8-BEVEL: 고른 변(양 끝)·점의 모서리 깎기 — 폭(로컬)·분할 수 그대로 bmesh.ops.bevel. 결과 = 같은 값으로 bpy에서 따로 돌린 것 · 속성 그대로 ·
        되돌리기 정확 · 다시 열면 같은 결과 파일(폭이 다르면 다시 돌림) · 틀린 값·고른 변 없음 = 이유와 거절.'''
        m0, _ = self.base()
        mdir = tempfile.mkdtemp(prefix='m-', dir=self.tmp)
        e0 = m0['edges'][0:2]
        bev = {'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': 'bevel', 'mode': 'edge', 'verts': e0, 'params': {'width': 0.2, 'segments': 3}, 'ckpt': 'ck-bev', 'meshDir': mdir}
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box', 'try': bev},
            {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [bev]},
            {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 5, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-bev'}]},
            {'id': 6, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(all(r[i]['ok'] for i in r), r)
        self.assertTrue(r[2]['try']['ok'], r[2])
        m1 = r[4]
        self.assertEqual(r[2]['try']['counts'], m1['counts'])
        self.assertNotEqual(m1['topo'], m0['topo'])
        self.assertEqual(m1['attributes'], m0['attributes']); self.assertEqual(m1['groups'], ['Top']); self.assertEqual(m1['mesh'], 'Box'); self.assertEqual(m1['materials'], ['Clay', 'Stone'])
        for k in ('co', 'edges', 'faces', 'sizes', 'topo', 'fp', 'attributes'):
            self.assertEqual(r[6][k], m0[k], k)  # 되돌리기 한 칸 = 정확히 전 메시
        # 같은 값으로 bpy에서 bmesh.ops.bevel을 직접 — 점 수·변·면 수·점 자리(차례 무관)가 같음(앱이 근사하지 않음)
        ref = bpy_run(r'''
import bpy, bmesh, sys, json
bpy.ops.wm.open_mainfile(filepath=sys.argv[-2])
me = bpy.data.objects['Box'].data; a, b = json.loads(sys.argv[-1])
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
es = [e for e in bm.edges if {e.verts[0].index, e.verts[1].index} == {a, b}]
bmesh.ops.bevel(bm, geom=[*es, *es[0].verts], offset=0.2, offset_type='OFFSET', segments=3, profile=0.5, affect='EDGES', clamp_overlap=True)
bm.to_mesh(me); bm.free()
print('REF ' + json.dumps({'counts': [len(me.vertices), len(me.edges), len(me.polygons)], 'co': sorted([round(c, 6) for c in v.co] for v in me.vertices)}))
''', self.copy, json.dumps(e0))
        ref = json.loads(next(l for l in ref.splitlines() if l.startswith('REF '))[4:])
        self.assertEqual(m1['counts'], ref['counts'])
        self.assertEqual(sorted([round(m1['co'][k + j], 6) for j in range(3)] for k in range(0, len(m1['co']), 3)), ref['co'])
        # 다시 열기 + 같은 기록 = 처음 결과 파일(번호 차례까지) · 폭이 다르면 그 파일을 쓰지 않고 다시 돌림 · 점 깎기
        vb = {**bev, 'mode': 'vert', 'verts': [0], 'params': {'width': 0.2, 'segments': 1}, 'ckpt': 'ck-vb'}
        r = run([
            {'id': 1, 'gen': self.g(2), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(2), 'type': 'edit', 'edits': [bev]},
            {'id': 3, 'gen': self.g(2), 'type': 'mesh', 'object': 'Box'},
            {'id': 4, 'gen': self.g(2), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-bev'}]},
            {'id': 5, 'gen': self.g(2), 'type': 'edit', 'edits': [{**bev, 'params': {'width': 0.3, 'segments': 3}}]},
            {'id': 6, 'gen': self.g(2), 'type': 'mesh', 'object': 'Box'},
            {'id': 7, 'gen': self.g(3), 'type': 'open', 'path': self.copy},
            {'id': 8, 'gen': self.g(3), 'type': 'edit', 'edits': [vb]},
            {'id': 9, 'gen': self.g(3), 'type': 'mesh', 'object': 'Box'},
        ])
        self.assertTrue(all(r[i]['ok'] for i in r), r)
        self.assertIn('replay', r[2]['note'])
        self.assertEqual(r[3]['topo'], m1['topo']); self.assertEqual(r[3]['co'], m1['co']); self.assertEqual(r[3]['fp'], m1['fp'])
        self.assertNotIn('replay', r[5]['note']); self.assertEqual(r[6]['counts'], m1['counts']); self.assertNotEqual(r[6]['co'], m1['co'])
        self.assertEqual(r[9]['counts'][0], 10)  # 상자 모서리 점 하나 깎기(분할 1) = 점 하나가 셋으로
        self.assertEqual(sorted(os.listdir(mdir)), ['ck-bev.mesh.blend', 'ck-vb.mesh.blend'])
        # 거절: 폭 0·음수 · 분할 0·65 · 면 모드 · 고른 변 없음 — 메시 그대로
        P = lambda **k: {**bev, 'params': {'width': 0.2, 'segments': 3, **k}}  # noqa: E731
        bad = [P(width=0), P(width=-1), P(segments=0), P(segments=65), P(segments=2.5), P(profile=2), P(nope=1), {**bev, 'mode': 'face'}, {**bev, 'verts': [0, 6]}, {**bev, 'offset': [0, 0, 1]}, {**bev, 'kind': 'extrude', 'mode': 'face', 'verts': m0['faces'][0:4]}]
        reqs = [{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}]
        for i, b in enumerate(bad):
            reqs.append({'id': 10 + i, 'gen': self.g(), 'type': 'edit', 'edits': [{**b, 'ckpt': 'ck-x%d' % i, 'meshDir': mdir}]})
        reqs.append({'id': 50, 'gen': self.g(), 'type': 'mesh', 'object': 'Box', 'try': P(segments=0)})
        reqs.append({'id': 51, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'})
        r = run(reqs)
        for i in range(len(bad)):
            self.assertFalse(r[10 + i]['ok'], (bad[i], r[10 + i])); self.assertEqual(r[10 + i]['code'], 'bad-request', r[10 + i])
        self.assertFalse(r[50]['try']['ok']); self.assertIn('segments', r[50]['try']['why'])
        self.assertEqual(r[51]['fp'], m0['fp'])
        self.assertEqual(sorted(os.listdir(mdir)), ['ck-bev.mesh.blend', 'ck-vb.mesh.blend'])  # 거절된 것은 파일도 없음
        # T07: 층을 잃는 Blender를 흉내 → 깎기도 이유와 거절
        os.environ['CW_MESH_FAULT'] = 'drop:heat'
        try:
            z = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [{**bev, 'ckpt': 'ck-f', 'meshDir': None}]}, {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}])
        finally:
            del os.environ['CW_MESH_FAULT']
        self.assertFalse(z[2]['ok']); self.assertEqual(z[2]['code'], 'unsupported'); self.assertIn('heat', z[2]['error'])
        self.assertEqual(z[3]['fp'], m0['fp'])
        self.assertEqual(sha(self.source), self.source_sha); self.assertEqual(sha(self.copy), self.copy_sha)


    def test_op_table_each_op_equals_blenders_own_bmesh_result(self):
        """D8-OPS: 표의 연산마다(깎기 변·점 · 안쪽 면 · 면마다 안쪽 면 · 거리로 합치기 · 처음·마지막 점으로 합치기) 사이드카 결과 = 같은 값으로 bpy에서
        bmesh를 직접 부른 결과 — 점 자리·면 재질 번호·UV·면 법선·속성 이름·정점 그룹(Blender 연산 의미 그대로) · 되돌리기 한 칸 = 정확히 전 메시 ·
        연속 편집(깎기 뒤 안쪽 면) · 표에 없는 매개변수·모드 = 거절."""
        m0, _ = self.base()
        f0 = m0['faces'][0:m0['sizes'][0]]
        cases = [
            ('bevel', 'edge', m0['edges'][0:2], {'width': 0.15, 'segments': 2, 'profile': 0.7}),
            ('bevel', 'vert', [0], {'width': 0.3, 'segments': 2}),
            ('inset', 'face', f0, {'thickness': 0.2, 'depth': 0.1}),
            ('inset', 'face', sorted(set(m0['faces'][0:8])), {'thickness': 0.1, 'individual': True}),
            ('merge-distance', 'vert', f0, {'distance': 2.1}),
            ('merge-first', 'vert', [f0[2], f0[0], f0[1]], {'at': f0[2]}),
            ('merge-last', 'vert', f0[:3], {'at': f0[1]}),
        ]
        REF = r"""
import bpy, bmesh, sys, json
bpy.ops.wm.open_mainfile(filepath=sys.argv[-2])
c = json.loads(sys.argv[-1]); me = bpy.data.objects['Box'].data
if c:
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); pick = set(c['verts']); p = c['params']
    vs = [v for v in bm.verts if v.index in pick]; es = [e for e in bm.edges if all(v.index in pick for v in e.verts)]; fs = [f for f in bm.faces if all(v.index in pick for v in f.verts)]
    k = c['kind']
    if k == 'bevel':
        g = vs if c['mode'] == 'vert' else es + list({v for e in es for v in e.verts})
        bmesh.ops.bevel(bm, geom=g, offset=p['width'], offset_type='OFFSET', segments=p['segments'], profile=p.get('profile', 0.5), affect='VERTICES' if c['mode'] == 'vert' else 'EDGES', clamp_overlap=True)
    elif k == 'inset':
        (bmesh.ops.inset_individual if p.get('individual') else bmesh.ops.inset_region)(bm, faces=fs, thickness=p['thickness'], depth=p.get('depth', 0.0), use_even_offset=True)
    elif k == 'merge-distance':
        bmesh.ops.remove_doubles(bm, verts=vs, dist=p['distance'])
    else:
        at = bm.verts[p['at']]; bmesh.ops.pointmerge(bm, verts=vs, merge_co=at.co.copy())
    bm.to_mesh(me); bm.free()
r = lambda x: round(x, 5)
uv = me.uv_layers.get('UVMap')
print('SIG ' + json.dumps({'counts': [len(me.vertices), len(me.edges), len(me.polygons)],
  'co': sorted([r(x) for x in v.co] for v in me.vertices),
  'mat': sorted(p.material_index for p in me.polygons),
  'uv': sorted([r(d.uv[0]), r(d.uv[1])] for d in uv.data) if uv else None,
  'normals': sorted([r(x) for x in p.normal] for p in me.polygons),
  'attrs': sorted(a.name for a in me.attributes if not a.name.startswith('.')),
  'groups': sorted(r(g.weight) for v in me.vertices for g in v.groups)}))
"""
        sig = lambda path, c: json.loads(next(l for l in bpy_run(REF, path, json.dumps(c)).splitlines() if l.startswith('SIG '))[4:])  # noqa: E731
        base = sig(self.copy, None)
        for i, (kind, mode, verts, params) in enumerate(cases):
            with self.subTest(kind=kind, mode=mode):
                e = {'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': kind, 'mode': mode, 'verts': verts, 'params': params, 'ckpt': 'ck-t%d' % i}
                out = os.path.join(self.tmp, 'op-%d.blend' % i)
                r = run([
                    {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
                    {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box', 'try': e},
                    {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [e]},
                    {'id': 4, 'gen': self.g(), 'type': 'save', 'path': out, 'copy': True},
                    {'id': 5, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': e['ckpt']}]},
                    {'id': 6, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
                ])
                self.assertTrue(all(r[j]['ok'] for j in r), r)
                self.assertTrue(r[2]['try']['ok'], r[2])
                got, want = sig(out, None), sig(self.copy, {'kind': kind, 'mode': mode, 'verts': verts, 'params': params})
                self.assertNotEqual(got, base)  # 정말 바뀜
                self.assertEqual(got, want)  # 점·재질 번호·UV·법선·속성·정점 가중치 = Blender 자신의 결과
                self.assertEqual(r[2]['try']['counts'], got['counts'])
                self.assertEqual(r[6]['fp'], m0['fp'])  # 되돌리기 한 칸 = 정확히 전 메시
        # 연속 편집: 깎기 → (새 위상으로 다시 읽고) 안쪽 면 → 되돌리기 둘 = 처음 메시
        b = {'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': 'bevel', 'mode': 'edge', 'verts': m0['edges'][0:2], 'params': {'width': 0.1}, 'ckpt': 'ck-c1'}
        r = run([{'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy}, {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [b]}, {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'}])
        m1 = r[3]
        f1 = m1['faces'][0:m1['sizes'][0]]
        ins = {'op': 'mesh-op', 'object': 'Box', 'topo': m1['topo'], 'kind': 'inset', 'mode': 'face', 'verts': f1, 'params': {'thickness': 0.05}, 'ckpt': 'ck-c2'}
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'edit', 'edits': [b]},
            {'id': 3, 'gen': self.g(), 'type': 'edit', 'edits': [ins]},
            {'id': 4, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 5, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-c2'}]},
            {'id': 6, 'gen': self.g(), 'type': 'edit', 'edits': [{'op': 'mesh-restore', 'object': 'Box', 'ckpt': 'ck-c1'}]},
            {'id': 7, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 8, 'gen': self.g(), 'type': 'edit', 'edits': [{**ins, 'params': {'thickness': 0.05, 'bogus': 1}}]},
            {'id': 9, 'gen': self.g(), 'type': 'edit', 'edits': [{**ins, 'topo': m1['topo'], 'mode': 'vert'}]},
            {'id': 10, 'gen': self.g(), 'type': 'edit', 'edits': [{**b, 'kind': 'merge-first', 'params': {'at': 99}}]},
        ])
        self.assertTrue(all(r[j]['ok'] for j in range(1, 8)), r)
        self.assertGreater(r[4]['counts'][2], m1['counts'][2])
        self.assertEqual(r[7]['fp'], m0['fp'])
        for j in (8, 9, 10):
            self.assertFalse(r[j]['ok']); self.assertIn(r[j]['code'], ('bad-request', 'not-found'), r[j])
        self.assertEqual(sha(self.source), self.source_sha); self.assertEqual(sha(self.copy), self.copy_sha)


    def test_table_preview_uses_a_throwaway_copy_and_person_edit_in_between_is_kept(self):
        """D8-OPS 미리 보기 = 버릴 사본의 결과(점·변)만 — 장면 그대로 · 미리 보기 뒤 사람이 Blender에서 위상을 바꾸면 옛 번호의 확정은 거절(사람 편집이 남음)."""
        m0, _ = self.base()
        f0 = m0['faces'][0:m0['sizes'][0]]
        ins = {'op': 'mesh-op', 'object': 'Box', 'topo': m0['topo'], 'kind': 'inset', 'mode': 'face', 'verts': f0, 'params': {'thickness': 0.2}, 'ckpt': 'ck-pv'}
        r = run([
            {'id': 1, 'gen': self.g(), 'type': 'open', 'path': self.copy},
            {'id': 2, 'gen': self.g(), 'type': 'mesh', 'object': 'Box', 'try': ins, 'geometry': True},
            {'id': 3, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 4, 'gen': self.g(), 'type': 'mcp', 'action': 'command', 'command': {'type': 'execute_code', 'params': {'code': "import bpy, bmesh\nme = bpy.data.objects['Box'].data\nbm = bmesh.new(); bm.from_mesh(me); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:1], cuts=1); bm.to_mesh(me); bm.free()\n"}}},
            {'id': 5, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
            {'id': 6, 'gen': self.g(), 'type': 'edit', 'edits': [ins]},
            {'id': 7, 'gen': self.g(), 'type': 'mesh', 'object': 'Box'},
        ])
        t = r[2]['try']
        self.assertTrue(t['ok'], t)
        self.assertEqual(len(t['co']), 3 * t['counts'][0]); self.assertEqual(len(t['edges']), 2 * t['counts'][1])
        self.assertEqual(t['counts'], [12, 20, 10])
        self.assertEqual(r[3]['fp'], m0['fp'])  # 미리 보기는 장면을 안 바꿈
        self.assertTrue(r[4]['ok'], r[4])
        self.assertFalse(r[6]['ok']); self.assertEqual(r[6]['code'], 'not-found')  # 옛 번호(옛 위상) = 거절
        self.assertEqual(r[7]['fp'], r[5]['fp'])  # 사람 편집 그대로


if __name__ == '__main__':
    unittest.main()
