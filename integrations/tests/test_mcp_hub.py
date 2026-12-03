"""PK-18 MCP 짓기 거래(허브 mcp_hub.py): 보낸 뒤 답 없음 = unknown(거절 아님) · 단계 짓기 중간 죽음 → 이 짓기가 더한 것만 지워 보고 ·
보내기 전 실패는 unknown 아님 · 같은 opId = 다시 짓지 않음(멱등).
등급: fake-sdk(가짜 MCP 세션 — 진짜 MCP SDK·서버·Max/Blender/TD 아님). 공식 SDK가 없는 곳에서도 돌게 mcp 모듈을 가짜로 끼운다.
"""
import asyncio
import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

if 'mcp' not in sys.modules:  # the hub imports the official SDK at the top; tests never open a real server
    mcp = types.ModuleType('mcp')
    mcp.ClientSession = object
    mcp.StdioServerParameters = object
    client = types.ModuleType('mcp.client')
    stdio = types.ModuleType('mcp.client.stdio')
    stdio.stdio_client = None
    sys.modules.update({'mcp': mcp, 'mcp.client': client, 'mcp.client.stdio': stdio})

import mcp_hub  # noqa: E402


class Text:
    type = 'text'

    def __init__(self, text):
        self.text = text


class Result:
    def __init__(self, text, is_error=False):
        self.content, self.isError = [Text(text)], is_error


class Tool:
    def __init__(self, name):
        self.name, self.inputSchema = name, {}


class FakeSession:
    """MCP 세션 흉내: hang = 이 이름의 물체를 더할 때 답이 오지 않음 · fail = isError로 답 · die = 코드 도구가 보낸 뒤 끊김"""

    def __init__(self, hang=None, fail=None, die=False):
        self.calls, self.objects, self.hang, self.fail, self.die = [], [], hang, fail, die

    async def list_tools(self):
        return types.SimpleNamespace(tools=[Tool('execute_blender_code'), Tool('add_max_object'), Tool('remove_max_object')])

    async def call_tool(self, tool, args):
        self.calls.append((tool, dict(args)))
        if tool == 'add_max_object':
            self.objects.append(args['varname'])  # the program did it ...
            if args['varname'] == self.hang:
                await asyncio.sleep(10)  # ... but the answer never comes
            if args['varname'] == self.fail:
                return Result('{"success": false}', True)
            return Result('{"success": true}')
        if tool == 'remove_max_object':
            if args['varname'] in self.objects:
                self.objects.remove(args['varname'])
                return Result('{"success": true}')
            raise RuntimeError('no such object')
        if tool == 'execute_blender_code':
            if self.die:
                raise ConnectionResetError('server went away')
            return Result('built')
        return Result('')


def hub_with(name, session):
    hub = mcp_hub.Hub()
    hub.sessions[name] = session
    hub.stacks[name] = None
    return hub


STEPS = [{'tool': 'add_max_object', 'args': {'varname': v}} for v in ('cw_a', 'cw_b', 'cw_c')]


class McpHubTransactionTest(unittest.TestCase):
    def test_mid_batch_lost_answer_is_unknown_and_removes_only_this_builds_objects(self):
        s = FakeSession(hang='cw_b')
        s.objects.append('user_box')  # 사람이 만든 물체 — 건드리면 안 됨
        hub = hub_with('max', s)
        r = asyncio.run(hub.handle({'id': 1, 'server': 'max', 'steps': STEPS, 'timeout': 0.05}))
        self.assertFalse(r['ok'])
        self.assertTrue(r['unknown'])
        self.assertEqual(r['done'], 1)
        self.assertEqual(r['maybe'], ['cw_a', 'cw_b'])
        self.assertIn(mcp_hub.UNKNOWN_TEXT, r['error'])
        self.assertIn('2개 중 2개를 지웠어요', r['error'])
        self.assertEqual(s.objects, ['user_box'])
        self.assertNotIn('max', hub.sessions)  # 답을 잃은 세션은 버림 → 다음엔 새로 연결

    def test_step_error_is_a_plain_refusal_with_rollback(self):
        s = FakeSession(fail='cw_c')
        hub = hub_with('max', s)
        r = asyncio.run(hub.handle({'id': 2, 'server': 'max', 'steps': STEPS}))
        self.assertFalse(r['ok'])
        self.assertNotIn('unknown', r)
        self.assertIn('rolled back 2 objects', r['error'])
        self.assertEqual(s.objects, ['cw_c'])  # 실패한 단계의 물체는 그 프로그램이 거절했다고 답함(남았으면 사람이 봄 — 기존 동작)

    def test_code_tool_lost_after_send_is_unknown_but_failure_before_send_is_not(self):
        hub = hub_with('blender', FakeSession(die=True))
        r = asyncio.run(hub.handle({'id': 3, 'server': 'blender', 'tool': 'execute_blender_code', 'args': {'code': ''}}))
        self.assertTrue(r['unknown'])
        self.assertIn(mcp_hub.UNKNOWN_TEXT, r['error'])
        hub2 = mcp_hub.Hub()

        async def no_server(name):
            raise RuntimeError('Blender MCP server is not running')
        hub2.session = no_server
        r2 = asyncio.run(hub2.handle({'id': 4, 'server': 'blender', 'tool': 'execute_blender_code', 'args': {'code': ''}}))
        self.assertFalse(r2['ok'])
        self.assertNotIn('unknown', r2)

    def test_remove_counts_only_objects_the_tool_really_removed(self):
        # FC-15: remove_max_object answering {"success": false} (or failing) is not "removed"; partial removal is not ok
        session = FakeSession()
        session.objects = ['ai_t_a', 'ai_t_c']  # ai_t_b is not there
        hub = hub_with('max', session)
        r = asyncio.run(hub.handle({'id': 1, 'server': 'max', 'remove': ['ai_t_a', 'ai_t_b', 'ai_t_c']}))
        self.assertFalse(r['ok'])
        self.assertIn('removed 2 of 3', r['error'])
        self.assertIn('ai_t_b', r['error'])
        session.objects = ['ai_t_a']
        ok = asyncio.run(hub.handle({'id': 2, 'server': 'max', 'remove': ['ai_t_a']}))
        self.assertTrue(ok['ok'])
        self.assertEqual(ok['text'], 'removed 1 of 1 objects')

        class SaysNo(FakeSession):
            async def call_tool(self, tool, args):
                self.calls.append((tool, dict(args)))
                return Result('{"success": false, "error": "no"}')
        no = asyncio.run(hub_with('max', SaysNo()).handle({'id': 3, 'server': 'max', 'remove': ['ai_t_x']}))
        self.assertFalse(no['ok'])
        self.assertIn('removed 0 of 1', no['error'])

    def test_same_op_id_is_not_built_twice(self):
        s = FakeSession()
        hub = hub_with('blender', s)
        req = {'server': 'blender', 'tool': 'execute_blender_code', 'args': {'code': 'x'}, 'opId': 'do|build|probe-test#r1#0'}

        async def twice():
            return await hub.handle({'id': 5, **req}), await hub.handle({'id': 6, **req})
        a, b = asyncio.run(twice())
        self.assertTrue(a['ok'])
        self.assertTrue(b['replayed'])
        self.assertEqual(b['id'], 6)
        self.assertEqual(sum(1 for t, _ in s.calls if t == 'execute_blender_code'), 1)


if 'mcp.shared.auth' not in sys.modules:  # fake-sdk: the hub only needs model_validate / model_dump from the SDK's auth models
    class _Model:
        REQUIRED = ()

        def __init__(self, d):
            self.__dict__.update(d)
            self._d = dict(d)

        @classmethod
        def model_validate(cls, d):
            if not isinstance(d, dict) or any(not isinstance(d.get(k), str) for k in cls.REQUIRED):
                raise ValueError('invalid')
            return cls(d)

        def model_dump(self, mode=None, exclude_none=False):
            return {k: v for k, v in self._d.items() if not (exclude_none and v is None)}

    class _Token(_Model):
        REQUIRED = ('access_token', 'token_type')

    class _Client(_Model):
        REQUIRED = ('client_id',)

    shared = types.ModuleType('mcp.shared')
    auth_mod = types.ModuleType('mcp.shared.auth')
    auth_mod.OAuthToken, auth_mod.OAuthClientInformationFull = _Token, _Client
    sys.modules.update({'mcp.shared': shared, 'mcp.shared.auth': auth_mod})

FAKE_TOKENS = {'access_token': 'fake-access', 'token_type': 'Bearer', 'refresh_token': 'fake-refresh', 'expires_in': 3600}
FAKE_CLIENT = {'client_id': 'fake-client', 'redirect_uris': ['http://127.0.0.1:13399/callback']}


class TdTokenRememberTest(unittest.TestCase):
    """TD-TOKEN-01: 허브는 파일을 쓰지 않고, 기억할 것을 앱에 돌려준다(앱이 암호화). 앱이 암호화를 못 쓰면 돌려주지도 않는다.
    등급: fake-sdk(진짜 TD·OAuth 서버 아님 — 가짜 값). 진짜 TD 동의·재시작 확인은 PC에서(USER_ACTION_QUEUE)."""

    def setUp(self):
        self.lines = []
        self._out = mcp_hub.out
        mcp_hub.out = self.lines.append

    def tearDown(self):
        mcp_hub.out = self._out

    def test_remembered_consent_loads_and_new_consent_goes_back_only_when_desktop_can_encrypt(self):
        hub = mcp_hub.Hub()
        hub.set_auth({'tokens': FAKE_TOKENS, 'client': FAKE_CLIENT}, True)
        self.assertTrue(hub.td_from_store)
        self.assertEqual(hub.td_tokens.access_token, 'fake-access')
        self.assertEqual(hub.td_client.client_id, 'fake-client')
        hub.remember()
        self.assertEqual(self.lines[-1]['store'], 'td-auth')
        self.assertEqual(self.lines[-1]['data']['tokens']['refresh_token'], 'fake-refresh')
        self.assertEqual(self.lines[-1]['data']['client']['client_id'], 'fake-client')
        plain = mcp_hub.Hub()
        plain.set_auth(None, False)  # 앱이 암호화를 못 씀 → 메모리만, 돌려주지 않음
        plain.td_tokens = hub.td_tokens
        plain.remember()
        self.assertEqual(len(self.lines), 1)

    def test_bad_record_is_ignored(self):
        hub = mcp_hub.Hub()
        for bad in ('x', ['a'], {'tokens': {'nope': 1}}, {'client': 5}):
            hub.set_auth(bad, True)
            self.assertIsNone(hub.td_tokens)
            self.assertFalse(hub.td_from_store)

    def test_rejected_remembered_consent_is_dropped_once_and_asked_again(self):
        hub = mcp_hub.Hub()
        hub.td_persist, hub.td_from_store, hub.td_tokens = True, True, object()
        calls = []

        async def open_(name):
            calls.append(name)
            if len(calls) == 1:
                raise RuntimeError('OAuth token request failed: invalid_client')
            return 'session'
        hub._open = open_
        self.assertEqual(asyncio.run(hub.session('td')), 'session')
        self.assertEqual(calls, ['td', 'td'])
        self.assertIsNone(hub.td_tokens)
        self.assertEqual(self.lines, [{'store': 'td-auth', 'data': None}])

    def test_td_off_or_no_answer_keeps_the_remembered_consent(self):
        for error in (asyncio.TimeoutError(), ConnectionRefusedError('refused'), RuntimeError('All connection attempts failed')):
            hub = mcp_hub.Hub()
            keep = object()
            hub.td_persist, hub.td_from_store, hub.td_tokens = True, True, keep

            async def open_(name, e=error):
                raise e
            hub._open = open_
            with self.assertRaises(BaseException):
                asyncio.run(hub.session('td'))
            self.assertIs(hub.td_tokens, keep)
            self.assertEqual(self.lines, [])

    def test_record_shape_round_trips_through_the_real_sdk_models(self):
        """진짜 SDK(있을 때)로: 앱이 기억한 모양 → 모델 → 다시 같은 값(허브가 쓰는 두 메서드만) — 따로 띄운 python에서(가짜 mcp와 안 섞임)"""
        import json as _json
        import subprocess
        code = ("import json,sys\nfrom mcp.shared.auth import OAuthToken as T, OAuthClientInformationFull as C\n"
                "d=json.loads(sys.argv[1]);t=T.model_validate(d['tokens']);c=C.model_validate(d['client'])\n"
                "print(json.dumps({'tokens':t.model_dump(mode='json',exclude_none=True),'client':c.model_dump(mode='json',exclude_none=True)}))")
        r = subprocess.run([sys.executable, '-c', code, _json.dumps({'tokens': FAKE_TOKENS, 'client': FAKE_CLIENT})], capture_output=True, text=True, timeout=60)
        if r.returncode != 0 and 'No module named' in r.stderr:
            self.skipTest('real MCP SDK not installed here')
        self.assertEqual(r.returncode, 0, r.stderr[-400:])
        back = _json.loads(r.stdout)
        self.assertEqual(back['tokens']['refresh_token'], 'fake-refresh')
        self.assertEqual(back['client']['client_id'], 'fake-client')
        self.assertEqual(back['client']['redirect_uris'], ['http://127.0.0.1:13399/callback'])

    def test_auth_rejected_reads_exception_groups_and_causes(self):
        inner = RuntimeError('401 Unauthorized')
        outer = RuntimeError('connect failed')
        outer.__cause__ = inner
        self.assertTrue(mcp_hub.auth_rejected(BaseExceptionGroup('g', [outer])))
        self.assertFalse(mcp_hub.auth_rejected(BaseExceptionGroup('g', [asyncio.TimeoutError()])))


if __name__ == '__main__':
    unittest.main()
