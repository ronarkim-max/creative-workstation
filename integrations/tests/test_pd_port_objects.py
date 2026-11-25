"""PD-MCP-PORT-01 결과물 3: Max↔Pd 객체 호환 DB(integrations/pd-port/objects.json)의 형식 시험.
등급: 형식(파일만 읽음) — 진짜 Pd 엔진에서 예제를 돌리는 것은 B·C 몫(examples[].verified가 그 기록)."""
import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
DB = ROOT / 'integrations' / 'pd-port' / 'objects.json'
SCHEMA = ROOT / 'integrations' / 'pd-port' / 'objects.schema.json'
FUDI_HEAD = re.compile(r'^(obj|msg|floatatom|symbolatom|text|connect|array|coords|restore) ')


def load():
    return json.loads(DB.read_text(encoding='utf-8'))


def fudi_lines(text):
    """예제 FUDI 문장들(줄마다 하나, ';'로 끝남 — '\\,'·'\\;'는 글 안 기호)."""
    return [ln for ln in text.split('\n') if ln.strip()]


class PdPortObjects(unittest.TestCase):
    def test_required_fields_and_at_least_80_objects(self):
        d = load()
        for k in ('version', 'honesty', 'name_check_commits', 'match_levels', 'objects'):
            self.assertIn(k, d)
        self.assertGreaterEqual(len(d['objects']), 80)
        for o in d['objects']:
            for k in ('id', 'category', 'max', 'pd', 'match', 'semantic_diff', 'alternative', 'examples', 'io_basis', 'sources', 'name_check'):
                self.assertIn(k, o, f"{o.get('id')}: {k}")
            for k in ('name', 'function', 'inlets', 'outlets', 'args', 'messages', 'attributes', 'dsp'):
                self.assertIn(k, o['max'], f"{o['id']}: max.{k}")
            for k in ('vanilla', 'text', 'cyclone', 'else'):
                self.assertIn(k, o['pd'], f"{o['id']}: pd.{k}")
            self.assertIn(o['match'], d['match_levels'])
            self.assertTrue(o['max']['inlets'] or o['max']['outlets'], o['id'])
            self.assertTrue(any(s.startswith('https://docs.cycling74.com/') for s in o['sources']), f"{o['id']}: Max 문서 출처")

    def test_schema(self):
        try:
            import jsonschema  # 있으면 스키마 전체로도 본다(없는 PC는 위 손 검사만 — 건너뛰지 않음)
        except ImportError:
            jsonschema = None
        schema = json.loads(SCHEMA.read_text(encoding='utf-8'))
        if jsonschema:
            jsonschema.validate(load(), schema)
        self.assertEqual(schema['$defs']['object']['required'], ['id', 'category', 'max', 'pd', 'match', 'semantic_diff', 'alternative', 'examples', 'io_basis', 'sources', 'name_check'])

    def test_no_duplicate_ids_or_alias_collisions(self):
        objs = load()['objects']
        ids = [o['id'] for o in objs]
        self.assertEqual(len(ids), len(set(ids)), [i for i in ids if ids.count(i) > 1])
        aliases = [a for o in objs for a in o['max']['aliases']]
        self.assertEqual(len(aliases), len(set(aliases)))
        self.assertFalse(set(aliases) & set(ids), set(aliases) & set(ids))

    def test_pd_side_is_honest(self):
        """정확 치환을 주장하면 Pd 쪽 물체가 있어야 하고, 'none'이면 대체 구현을 적어야 한다. 이름 검사(실제 소스 목록)에서 틀린 이름이 없어야 한다."""
        for o in load()['objects']:
            pd = o['pd']
            has = pd['vanilla'] or pd['cyclone'] or pd['else']
            if o['match'] in ('exact', 'near'):
                self.assertTrue(has, f"{o['id']}: {o['match']}인데 Pd 물체 없음")
            if o['match'] == 'none':
                self.assertTrue(o['alternative'], f"{o['id']}: 대체 구현 없음")
            if o['match'] != 'exact':
                self.assertTrue(o['semantic_diff'] or o['alternative'], f"{o['id']}: 차이·대체 없음")
            for k, v in o['name_check'].items():
                self.assertIsNot(v, False, f"{o['id']}: {k} 이름이 소스 목록에 없음")
            if pd['cyclone']:
                self.assertTrue(pd['cyclone'].startswith('cyclone/'), o['id'])
            if pd['else']:
                self.assertTrue(pd['else'].startswith('else/'), o['id'])

    def test_examples_are_fudi_and_unverified_unless_someone_ran_them(self):
        for o in load()['objects']:
            for e in o['examples']:
                self.assertIsInstance(e['verified'], bool)
                if e['verified']:
                    self.assertTrue(e.get('verified_by'), f"{o['id']}: verified인데 누가 돌렸는지 없음")
                lines = fudi_lines(e['pd_fudi'])
                self.assertTrue(lines, o['id'])
                boxes = 0
                for ln in lines:
                    self.assertTrue(ln.endswith(';'), f"{o['id']}: {ln!r}")
                    self.assertRegex(ln, FUDI_HEAD, f"{o['id']}: {ln!r}")
                    if ln.startswith('connect '):
                        a, oi, b, ii = (int(x) for x in ln[8:-1].split())
                        self.assertTrue(0 <= a < boxes and 0 <= b < boxes, f"{o['id']}: 없는 상자 번호 {ln!r}")
                        self.assertGreaterEqual(min(oi, ii), 0)
                    else:
                        boxes += 1


if __name__ == '__main__':
    unittest.main()
