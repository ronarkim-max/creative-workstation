"""CW MCP 허브 (BACKGROUND-BUILD-01, 사용자 2026-11-08 19:16 "컴퓨터 유즈가 아니라 이 프로그램을 사용하고 MCP 사용해서 뒤에서 만든 다음
내 화면에다가는 결과물만").

앱(데스크톱 본체)이 이 파일을 한 번 띄운다:  uv run --directory <blender-lab-server> python mcp_hub.py
(그 폴더의 파이썬 환경에 공식 MCP SDK가 들어 있음 — 새로 설치하지 않음.)

앱 → 허브(표준 입력, 한 줄에 JSON 하나):
  {"id": 1, "server": "blender", "list": true}
  {"id": 2, "server": "blender", "tool": "execute_blender_code", "args": {"code": "..."}}
허브 → 앱(표준 출력, 한 줄에 JSON 하나):
  {"id": 1, "ok": true, "tools": ["..."]}
  {"id": 2, "ok": true, "text": "...", "isError": false}
  {"id": 2, "ok": false, "error": "..."}
서버(MCP)는 처음 쓸 때 연결하고 끊기면 다음 요청에서 다시 연결한다. 허브는 화면을 누르지 않는다.
지금 이어 주는 것:
  blender — Blender Lab MCP(Blender 안의 추가 기능이 127.0.0.1:9876에서 받음).
  td      — TDMCP(TD 안 /TDMCP가 127.0.0.1:13316에서 받음, 인증 켠 채). 처음 연결할 때 표준 OAuth: 브라우저가 열리고
            **사람이 TD 안의 동의 창("Allow full control")을 누른다** — 허브는 그 창을 대신 누르지 않는다. 토큰은 메모리에만
            두므로 허브(앱)를 다시 켜면 다시 묻는다.
"""
import asyncio
import json
import os
import shutil
import sys
import threading
from contextlib import AsyncExitStack

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

MAX_DIR = os.environ.get('CW_MAX_MCP_DIR') or os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'mcp', 'maxmsp-mcp')
# a step list (Max has no code tool) may use only these structure tools
MAX_STEP_TOOLS = {'get_avoid_rect_position', 'get_objects_in_patch', 'add_max_object', 'connect_max_objects', 'set_number',
                  'set_message_text', 'set_object_attribute', 'check_signal_safety', 'get_object_connections'}
TD_URL = os.environ.get('CW_TDMCP_URL') or 'http://127.0.0.1:13316/mcp'
TD_REDIRECT_PORT = 13399

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER_DIRS = {
    'blender': os.environ.get('CW_BLENDER_MCP_DIR') or os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'mcp', 'blender-lab-server'),
}


def out(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + '\n')
    sys.stdout.flush()


def describe(error):
    """Unwrap anyio/asyncio ExceptionGroups so the app shows the real reason (e.g. consent timed out)."""
    while isinstance(error, BaseExceptionGroup) and error.exceptions:
        error = error.exceptions[0]
    if isinstance(error, (asyncio.TimeoutError, TimeoutError)):
        return 'TimeoutError: 시간 안에 끝나지 않았어요(TD라면 동의 창 "Allow full control"을 10분 안에 눌러야 해요)'
    return '%s: %s' % (type(error).__name__, error)


class Hub:
    def __init__(self):
        self.stacks, self.sessions = {}, {}
        self.td_tokens, self.td_client = None, None  # memory only (never written to disk)

    async def _td_streams(self, stack):
        from urllib.parse import urlparse, parse_qs
        from mcp.client.streamable_http import streamablehttp_client
        from mcp.client.auth import OAuthClientProvider, TokenStorage
        from mcp.shared.auth import OAuthClientMetadata
        hub = self

        class Mem(TokenStorage):
            async def get_tokens(self): return hub.td_tokens
            async def set_tokens(self, t): hub.td_tokens = t
            async def get_client_info(self): return hub.td_client
            async def set_client_info(self, c): hub.td_client = c

        state = {}

        async def redirect(url):
            loop = asyncio.get_running_loop()
            state['fut'] = loop.create_future()

            async def handle(reader, writer):
                line = (await reader.readline()).decode('latin-1')
                parts = line.split(' ')
                q = parse_qs(urlparse(parts[1] if len(parts) > 1 else '/').query)
                writer.write(b'HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nCreative Workstation: TouchDesigner connected. You can close this tab.')
                await writer.drain()
                writer.close()
                f = state.get('fut')
                if f is not None and not f.done():
                    f.set_result((q.get('code', [''])[0], q.get('state', [None])[0]))

            state['server'] = await asyncio.start_server(handle, '127.0.0.1', TD_REDIRECT_PORT)
            out({'notice': 'td-consent', 'text': 'TouchDesigner 안의 동의 창(Allow full control)을 눌러 주세요'})
            if hasattr(os, 'startfile'):
                os.startfile(url)  # the user's browser shows TD's own consent page
            else:
                raise RuntimeError('TDMCP consent needs a browser on this computer')

        async def callback():
            try:
                return await asyncio.wait_for(state['fut'], timeout=600)
            finally:
                srv = state.pop('server', None)
                if srv is not None:
                    srv.close()

        meta = OAuthClientMetadata(client_name='Creative Workstation', redirect_uris=['http://127.0.0.1:%d/callback' % TD_REDIRECT_PORT],
                                   grant_types=['authorization_code', 'refresh_token'], response_types=['code'])
        auth = OAuthClientProvider(TD_URL, meta, Mem(), redirect, callback)
        r, w, _ = await stack.enter_async_context(streamablehttp_client(TD_URL, auth=auth))
        return r, w

    async def session(self, name):
        if name in self.sessions:
            return self.sessions[name]
        if name not in ('blender', 'td', 'max'):
            raise RuntimeError('unknown MCP server: %s' % name)
        stack = AsyncExitStack()
        try:
            if name == 'td':
                r, w = await self._td_streams(stack)
            elif name == 'max':
                py = os.path.join(MAX_DIR, '.venv', 'Scripts' if os.name == 'nt' else 'bin', 'python.exe' if os.name == 'nt' else 'python')
                params = StdioServerParameters(command=py, args=[os.path.join(MAX_DIR, 'server.py')], cwd=MAX_DIR)
                r, w = await stack.enter_async_context(stdio_client(params))
            else:
                uv = shutil.which('uv') or 'uv'
                params = StdioServerParameters(command=uv, args=['run', '--directory', SERVER_DIRS['blender'], 'blender-mcp'])
                r, w = await stack.enter_async_context(stdio_client(params))
            s = await stack.enter_async_context(ClientSession(r, w))
            await s.initialize()
        except BaseException:
            await stack.aclose()
            raise
        self.stacks[name], self.sessions[name] = stack, s
        return s

    async def forget(self, name):
        stack = self.stacks.pop(name, None)
        self.sessions.pop(name, None)
        if stack is not None:
            try:
                await stack.aclose()
            except BaseException:  # noqa: BLE001 - a dead server is being dropped anyway
                pass

    async def run_steps(self, s, name, steps, timeout):
        """A reviewed build file as a list of structure-tool calls; stops at the first failure and says which step."""
        done, log, added = 0, [], []
        for i, step in enumerate(steps):
            tool, args = step.get('tool'), step.get('args') or {}
            if name == 'max' and tool not in MAX_STEP_TOOLS:
                return {'ok': False, 'error': 'step %d: tool %s is not allowed in a build' % (i, tool), 'done': done}
            r = await asyncio.wait_for(s.call_tool(tool, args), timeout=timeout)
            text = '\n'.join(c.text if getattr(c, 'type', '') == 'text' else '<%s>' % getattr(c, 'type', '?') for c in r.content)
            failed = bool(r.isError) or '"success": false' in text.replace("'success': False", '"success": false')
            if failed:
                undone = await self.roll_back(s, name, added)
                return {'ok': False, 'error': 'step %d (%s %s) failed: %s · rolled back %d objects this build added' % (
                    i, tool, args.get('varname') or args.get('src_varname') or '', text[:800], undone), 'done': done}
            done += 1
            if tool == 'add_max_object':
                added.append(args.get('varname'))
            if tool in ('check_signal_safety', 'get_avoid_rect_position'):
                log.append('%s: %s' % (tool, text[:600]))
        return {'ok': True, 'text': '\n'.join(log), 'done': done, 'isError': False}

    async def roll_back(self, s, name, added):
        """A build that fails half way removes only the objects THIS build added (newest first) — no half-built patch."""
        if name != 'max':
            return 0
        n = 0
        for v in reversed(added):
            try:
                await asyncio.wait_for(s.call_tool('remove_max_object', {'varname': v}), timeout=10)
                n += 1
            except BaseException:  # noqa: BLE001 - keep removing the rest
                pass
        return n

    async def handle(self, req):
        rid, name = req.get('id'), req.get('server')
        try:
            s = await self.session(name)
            if req.get('list'):
                tools = (await s.list_tools()).tools
                if req.get('schema'):
                    return {'id': rid, 'ok': True, 'tools': [t.name for t in tools], 'schemas': {t.name: t.inputSchema for t in tools}}
                return {'id': rid, 'ok': True, 'tools': [t.name for t in tools]}
            if isinstance(req.get('remove'), list):  # MCP-UNDO-01: a build's own objects (names from the reviewed build file)
                names = [v for v in req['remove'] if isinstance(v, str) and 1 <= len(v) <= 64][:400]
                n = await self.roll_back(s, name, names)
                return {'id': rid, 'ok': True, 'text': 'removed %d of %d objects' % (n, len(names)), 'isError': False}
            if isinstance(req.get('steps'), list):
                return {'id': rid, **(await self.run_steps(s, name, req['steps'], float(req.get('timeout', 30))))}
            tool, args = req.get('tool'), req.get('args') or {}
            if not isinstance(tool, str):
                raise RuntimeError('tool must be a name')
            tools = {t.name: t.inputSchema for t in (await s.list_tools()).tools}
            if tool not in tools:  # say what this server really offers, so the app's table can be corrected
                hint = {k: v for k, v in tools.items() if 'exec' in k or 'code' in k or 'script' in k}
                return {'id': rid, 'ok': False, 'error': 'no tool %s on %s; tools: %s; code tools: %s' % (tool, name, sorted(tools), json.dumps(hint)[:1200])}
            r = await asyncio.wait_for(s.call_tool(tool, args), timeout=float(req.get('timeout', 120)))
            text = '\n'.join(c.text if getattr(c, 'type', '') == 'text' else '<%s>' % getattr(c, 'type', '?') for c in r.content)
            return {'id': rid, 'ok': True, 'text': text[:200000], 'isError': bool(r.isError)}
        except BaseException as error:  # noqa: BLE001 - every failure goes back to the app as an answer
            await self.forget(name)
            return {'id': rid, 'ok': False, 'error': describe(error)[:2000]}


async def main():
    hub, loop = Hub(), asyncio.get_running_loop()
    queue = asyncio.Queue()

    def reader():  # Windows: stdin cannot be awaited directly, so a thread hands lines over
        for line in sys.stdin:
            loop.call_soon_threadsafe(queue.put_nowait, line)
        loop.call_soon_threadsafe(queue.put_nowait, None)

    threading.Thread(target=reader, daemon=True).start()
    out({'hello': 'cw-mcp-hub', 'servers': ['blender', 'td', 'max']})
    while True:
        line = await queue.get()
        if line is None:
            break
        try:
            req = json.loads(line)
        except ValueError:
            continue
        if isinstance(req, dict):
            out(await hub.handle(req))  # one at a time: builds must not interleave in one program
    for name in list(hub.sessions):
        await hub.forget(name)


if __name__ == '__main__':
    asyncio.run(main())
