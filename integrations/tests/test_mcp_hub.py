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

    def test_same_op_id_is_not_built_twice(self):
        s = FakeSession()
        hub = hub_with('blender', s)
        req = {'server': 'blender', 'tool': 'execute_blender_code', 'args': {'code': 'x'}, 'opId': 'do|build|tree-test#r1#0'}

        async def twice():
            return await hub.handle({'id': 5, **req}), await hub.handle({'id': 6, **req})
        a, b = asyncio.run(twice())
        self.assertTrue(a['ok'])
        self.assertTrue(b['replayed'])
        self.assertEqual(b['id'], 6)
        self.assertEqual(sum(1 for t, _ in s.calls if t == 'execute_blender_code'), 1)


if __name__ == '__main__':
    unittest.main()
