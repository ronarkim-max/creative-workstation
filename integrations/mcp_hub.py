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
지금 이어 주는 것: blender(Blender Lab MCP — Blender 안의 추가 기능이 127.0.0.1:9876에서 받음).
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

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER_DIRS = {
    'blender': os.environ.get('CW_BLENDER_MCP_DIR') or os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'mcp', 'blender-lab-server'),
}


def out(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + '\n')
    sys.stdout.flush()


class Hub:
    def __init__(self):
        self.stacks, self.sessions = {}, {}

    async def session(self, name):
        if name in self.sessions:
            return self.sessions[name]
        if name != 'blender':
            raise RuntimeError('unknown MCP server: %s' % name)
        uv = shutil.which('uv') or 'uv'
        params = StdioServerParameters(command=uv, args=['run', '--directory', SERVER_DIRS['blender'], 'blender-mcp'])
        stack = AsyncExitStack()
        try:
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

    async def handle(self, req):
        rid, name = req.get('id'), req.get('server')
        try:
            s = await self.session(name)
            if req.get('list'):
                tools = (await s.list_tools()).tools
                return {'id': rid, 'ok': True, 'tools': [t.name for t in tools]}
            tool, args = req.get('tool'), req.get('args') or {}
            if not isinstance(tool, str):
                raise RuntimeError('tool must be a name')
            r = await asyncio.wait_for(s.call_tool(tool, args), timeout=float(req.get('timeout', 120)))
            text = '\n'.join(c.text if getattr(c, 'type', '') == 'text' else '<%s>' % getattr(c, 'type', '?') for c in r.content)
            return {'id': rid, 'ok': True, 'text': text[:200000], 'isError': bool(r.isError)}
        except BaseException as error:  # noqa: BLE001 - every failure goes back to the app as an answer
            await self.forget(name)
            return {'id': rid, 'ok': False, 'error': ('%s: %s' % (type(error).__name__, error))[:2000]}


async def main():
    hub, loop = Hub(), asyncio.get_running_loop()
    queue = asyncio.Queue()

    def reader():  # Windows: stdin cannot be awaited directly, so a thread hands lines over
        for line in sys.stdin:
            loop.call_soon_threadsafe(queue.put_nowait, line)
        loop.call_soon_threadsafe(queue.put_nowait, None)

    threading.Thread(target=reader, daemon=True).start()
    out({'hello': 'cw-mcp-hub', 'servers': sorted(SERVER_DIRS)})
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
