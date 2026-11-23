"""ART-TIDEWELL-01 통합 — 작품 파일이 기대는 장면 읽기(E8) · **진짜 Blender**(PyPI 'bpy' 5.x) 위에서. bpy가 없으면 건너뜀(통과 아님).

build_project.ts는 사이드카 read 답(물체·수정자·그룹 인터페이스)으로 작품의 '내장 Blender 장면' 노드를 짓고, 그 답을 tidewell-scene-read.json에 남긴다.
이 시험: 저장소의 tidewell.blend를 진짜 사이드카로 지금 다시 읽으면 남긴 것과 같다(사본 이름 = sha256 · 노출 입력 · 범위·키 표시까지)
→ 깨끗한 폴더에서 빌드 글만으로 같은 작품 파일이 다시 나옴(app/tools/artwork-tidewell-project.test.ts가 그 뒤 단계를 바이트로 확인).
또 작품의 고리 1 범위가 실제 장면과 맞는지: Growth 0.05 / 0.95 → Crystal 면적이 잇기 범위(0.3..55) 양 끝 근처.
"""
import hashlib
import json
import os
import pathlib
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SIDECAR = ROOT / 'integrations' / 'blender_sidecar.py'
ART = ROOT / 'integrations' / 'artworks' / 'tidewell'
BLEND = ART / 'blender' / 'tidewell.blend'
READ = ART / 'project' / 'tidewell-scene-read.json'
PY = os.environ.get('CW_BPY_PYTHON', sys.executable)


def _has_bpy():
    try:
        out = subprocess.run([PY, '-c', 'import bpy;print(bpy.app.version_string)'], capture_output=True, text=True, timeout=120)
        return out.returncode == 0 and out.stdout.strip()[:1].isdigit()
    except (OSError, subprocess.TimeoutExpired):
        return False


HAS_BPY = _has_bpy()


def run(requests, timeout=600):
    lines = '\n'.join(json.dumps(r) for r in requests) + '\n'
    out = subprocess.run([PY, str(SIDECAR), '--stdio'], input=lines, capture_output=True, text=True, timeout=timeout)
    return [json.loads(line[4:]) for line in out.stdout.splitlines() if line.startswith('CWJ ')]


def req(i, kind, **kw):
    return {'id': i, 'gen': {'work': 'tw-proj', 'seq': i}, 'type': kind, **kw}


@unittest.skipUnless(HAS_BPY, 'bpy(진짜 Blender) 없음 — 건너뜀')
class TidewellProjectScene(unittest.TestCase):
    def test_scene_read_matches_stored(self):
        r = run([req(1, 'open', path=str(BLEND)), req(2, 'read')])
        scene = next(x for x in r if x['id'] == 2)['scene']
        stored = json.loads(READ.read_text(encoding='utf-8'))
        self.assertEqual(stored['file']['sha256'], hashlib.sha256(BLEND.read_bytes()).hexdigest())
        self.assertEqual(scene['file'], stored['file'])
        now = [{'name': o['name'], 'type': o['type'], 'modifiers': [{k: v for k, v in (('name', m['name']), ('type', m['type']), ('group', m.get('group'))) if v is not None} for m in o['modifiers']]} for o in scene['objects']]
        self.assertEqual(now, stored['objects'])
        self.assertEqual([{'name': g['name'], 'interface': g['interface']} for g in scene['groups']], stored['groups'])

    def test_growth_range_matches_link_range(self):
        ref = {'object': 'Crystal', 'modifier': 'GeometryNodes', 'group': 'TW_Crystal'}
        areas = []
        for i, g in enumerate((0.05, 0.95)):
            r = run([req(1, 'open', path=str(BLEND)), req(2, 'frame', seconds=60 * 60 / 72), req(3, 'edit', edits=[{'op': 'set-interface', 'ref': ref, 'input': 'Growth', 'value': g}]),
                     req(4, 'evaluate', objects=['Crystal'], measures=['area'])])
            areas.append(next(m['value'] for m in next(x for x in r if x['id'] == 4)['measures'] if m['name'] == 'area'))
        # 장 II(박 60) — Dissolve 0: 잇기 범위 0.3..55의 양 끝 근처(문서 6절 art-blend 실측과 같은 크기)
        self.assertLess(areas[0], 1.0)
        self.assertGreater(areas[1], 35.0)
        self.assertLess(areas[1], 60.0)


if __name__ == '__main__':
    unittest.main()
