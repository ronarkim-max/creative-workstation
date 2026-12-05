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

PK-18 거래(작업자 C2, 2026-11-09): 짓기 하나 = 거래 하나.
  - 보낸 뒤(도구를 부른 뒤) 답이 끊기거나 시간이 넘으면 {"ok": false, "unknown": true, ...} — 그 프로그램이 어디까지 했는지 모른다.
    거절(ok false, unknown 없음)과 다르다: 거절은 "안 됨"이 확실할 때만(도구를 부르기 전 실패·그 프로그램이 오류로 답함).
  - 단계 짓기(Max)가 중간에 끊기면 이 짓기가 더한 물체를 지워 보고, 몇 개를 지웠는지·남았을 수 있는 이름을 정직하게 답한다.
  - 같은 opId 요청이 또 오면 다시 짓지 않고 앞의 답을 돌려준다(멱등 — 다시 보내기·두 번 누르기). 최근 32개.
지금 이어 주는 것:
  blender — Blender Lab MCP(Blender 안의 추가 기능이 127.0.0.1:9876에서 받음).
  td      — TDMCP(TD 안 /TDMCP가 127.0.0.1:13316에서 받음, 인증 켠 채). 처음 연결할 때 표준 OAuth: 브라우저가 열리고
            **사람이 TD 안의 동의 창("Allow full control")을 누른다** — 허브는 그 창을 대신 누르지 않는다.
            TD-TOKEN-01(사용자 2026-11-21 09:51 "권장하는 대로 하자"): 받은 출입증·등록 정보는 앱(데스크톱 본체)이 이 Windows 사용자만
            풀 수 있게 암호화해 기억한다 — 허브는 파일을 쓰지 않고, 첫 줄 {"auth": ..., "persist": bool}로 받고 바뀌면
            {"store": "td-auth", "data": ...}로 돌려준다. 앱이 암호화를 못 쓰면(persist false) 예전처럼 메모리에만.
            기억한 것이 TD에서 거절되면(등록이 사라짐 등) 한 번 지우고 다시 묻는다. 값은 어디에도 적지 않는다.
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
# 앱(external-tx.ts BUILD_UNKNOWN)·데스크톱(mcp-hub.cjs UNKNOWN_TEXT)이 같은 문구로 "됐는지 모름"을 알아본다
UNKNOWN_TEXT = '보낸 뒤라 그 프로그램에서 어디까지 됐는지 몰라요'
REPLAY_KEEP = 32
SERVER_DIRS = {
    'blender': os.environ.get('CW_BLENDER_MCP_DIR') or os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'mcp', 'blender-lab-server'),
    # PD-LITE-01: 설치한 Pd MCP(jfboisvenue/pd-mcp-server, MIT — tools/fetch-pd-mcp.ps1이 고정 판을 받음). FUDI를 앱의 pd-bridge(127.0.0.1:3000)로 보낸다.
    'pd': os.environ.get('CW_PD_MCP_DIR') or os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'mcp', 'pd-mcp-server'),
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


def auth_rejected(error):
    """True when the failure says TD refused our credentials (not: TD is off, or the person did not answer in time)."""
    seen, stack = 0, [error]
    while stack and seen < 32:
        e = stack.pop()
        seen += 1
        if isinstance(e, (asyncio.TimeoutError, TimeoutError, ConnectionError, OSError)):
            continue
        name, text = type(e).__name__, str(e).lower()
        if 'oauth' in name.lower() or any(k in text for k in ('invalid_client', 'invalid_grant', 'unauthorized', '401', 'invalid_token')):
            return True
        if isinstance(e, BaseExceptionGroup):
            stack.extend(e.exceptions)
        for nxt in (e.__cause__, e.__context__):
            if nxt is not None:
                stack.append(nxt)
    return False


class Hub:
    def __init__(self):
        self.stacks, self.sessions = {}, {}
        self.td_tokens, self.td_client = None, None  # TD-TOKEN-01: the desktop keeps an encrypted copy (this process never writes a file)
        self.td_persist, self.td_from_store = False, False
        self.answers = {}  # PK-18 opId -> answer (idempotent replay, newest REPLAY_KEEP)

    def set_auth(self, data, persist):
        """TD-TOKEN-01: the desktop's remembered TD consent ({'tokens': {...}, 'client': {...}} or None). Bad shapes are ignored."""
        self.td_persist = bool(persist)
        self.td_tokens, self.td_client, self.td_from_store = None, None, False
        if not isinstance(data, dict):
            return
        try:
            from mcp.shared.auth import OAuthToken, OAuthClientInformationFull
        except ImportError:
            return
        try:
            if isinstance(data.get('tokens'), dict):
                self.td_tokens = OAuthToken.model_validate(data['tokens'])
            if isinstance(data.get('client'), dict):
                self.td_client = OAuthClientInformationFull.model_validate(data['client'])
        except Exception:  # noqa: BLE001 - an unreadable record = nothing remembered (ask once)
            self.td_tokens, self.td_client = None, None
        self.td_from_store = self.td_tokens is not None or self.td_client is not None

    def auth_dump(self):
        d = {}
        if self.td_tokens is not None:
            d['tokens'] = self.td_tokens.model_dump(mode='json', exclude_none=True)
        if self.td_client is not None:
            d['client'] = self.td_client.model_dump(mode='json', exclude_none=True)
        return d or None

    def remember(self):
        """Hand the new consent to the desktop to encrypt (only when it can — never plaintext)."""
        if self.td_persist:
            out({'store': 'td-auth', 'data': self.auth_dump()})

    def drop_remembered(self):
        self.td_tokens, self.td_client, self.td_from_store = None, None, False
        if self.td_persist:
            out({'store': 'td-auth', 'data': None})

    async def _td_streams(self, stack):
        from urllib.parse import urlparse, parse_qs
        from mcp.client.streamable_http import streamablehttp_client
        from mcp.client.auth import OAuthClientProvider, TokenStorage
        from mcp.shared.auth import OAuthClientMetadata
        hub = self

        class Mem(TokenStorage):
            async def get_tokens(self): return hub.td_tokens

            async def set_tokens(self, t):
                hub.td_tokens = t
                hub.remember()

            async def get_client_info(self): return hub.td_client

            async def set_client_info(self, c):
                hub.td_client = c
                hub.remember()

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
        try:
            return await self._open(name)
        except BaseException as error:
            # TD-TOKEN-01: remembered consent that TD no longer accepts (registration gone, refresh refused) -> forget it and ask once
            if name == 'td' and self.td_from_store and auth_rejected(error):
                self.drop_remembered()
                return await self._open(name)
            raise

    async def _open(self, name):
        if name not in ('blender', 'td', 'max', 'pd'):
            raise RuntimeError('unknown MCP server: %s' % name)
        stack = AsyncExitStack()
        try:
            if name == 'td':
                r, w = await self._td_streams(stack)
                s = await stack.enter_async_context(ClientSession(r, w))
                await s.initialize()
                self.td_from_store = False  # it worked: what is remembered now is current
                self.stacks[name], self.sessions[name] = stack, s
                return s
            elif name == 'max':
                py = os.path.join(MAX_DIR, '.venv', 'Scripts' if os.name == 'nt' else 'bin', 'python.exe' if os.name == 'nt' else 'python')
                params = StdioServerParameters(command=py, args=[os.path.join(MAX_DIR, 'server.py')], cwd=MAX_DIR)
                r, w = await stack.enter_async_context(stdio_client(params))
            elif name == 'pd':
                env = dict(os.environ, PD_HOST='127.0.0.1', PD_PORT=os.environ.get('CW_PD_BRIDGE_PORT', '3000'))
                # PD-MCP-DEPS: uv run은 다시 풀어 mcp 2.x를 데려올 수 있어(FastMCP 없음 → 바로 꺼짐) 받기 도구가 맞춰 둔 .venv의 python으로 띄운다
                py = os.path.join(SERVER_DIRS['pd'], '.venv', 'Scripts' if os.name == 'nt' else 'bin', 'python.exe' if os.name == 'nt' else 'python')
                params = StdioServerParameters(command=py, args=['-m', 'puredata_mcp.server'], env=env, cwd=SERVER_DIRS['pd'])
                r, w = await stack.enter_async_context(stdio_client(params))
            else:
                # V1-SETUP-02: 설치 프로그램이 오프라인으로 만든 .venv의 blender-mcp를 먼저(uv run은 네트워크로 다시 풀 수 있음)
                exe = os.path.join(SERVER_DIRS['blender'], '.venv', 'Scripts' if os.name == 'nt' else 'bin', 'blender-mcp.exe' if os.name == 'nt' else 'blender-mcp')
                if os.path.exists(exe):
                    params = StdioServerParameters(command=exe, args=[], cwd=SERVER_DIRS['blender'])
                else:
                    uv = os.environ.get('CW_UV') or shutil.which('uv') or 'uv'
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
            try:
                r = await asyncio.wait_for(s.call_tool(tool, args), timeout=timeout)
            except BaseException as error:  # noqa: BLE001 - sent, no answer: this step may or may not have happened
                maybe = added + ([args.get('varname')] if tool == 'add_max_object' and args.get('varname') else [])
                undone = await self.roll_back(s, name, maybe, stop_on_error=True)
                return {'ok': False, 'unknown': True, 'done': done, 'maybe': maybe,
                        'error': 'step %d (%s %s) 답 없음: %s — %s · 이 짓기가 더했을 수 있는 물체 %d개 중 %d개를 지웠어요' % (
                            i, tool, args.get('varname') or '', describe(error)[:300], UNKNOWN_TEXT, len(maybe), undone)}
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

    async def roll_back(self, s, name, added, stop_on_error=False):
        """A build that fails half way removes only the objects THIS build added (newest first) — no half-built patch.
        stop_on_error: after a lost answer the session is probably dead — stop at the first failure instead of waiting 10 s per name."""
        if name != 'max':
            return 0
        n, self.last_left = 0, []
        for v in reversed(added):
            try:
                r = await asyncio.wait_for(s.call_tool('remove_max_object', {'varname': v}), timeout=10)
            except BaseException:  # noqa: BLE001 - keep removing the rest
                self.last_left.append(v)
                if stop_on_error:
                    break
                continue
            text = '\n'.join(getattr(c, 'text', '') for c in (getattr(r, 'content', None) or []))
            if bool(getattr(r, 'isError', False)) or '"success": false' in text.replace("'success': False", '"success": false'):
                self.last_left.append(v)  # FC-15: the tool answered "not removed" — not counted as removed
                continue
            n += 1
        return n

    async def handle(self, req):
        op = req.get('opId')
        if isinstance(op, str) and op in self.answers:  # PK-18: same operation again -> same answer, nothing re-run
            return {**self.answers[op], 'id': req.get('id'), 'replayed': True}
        answer = await self._handle(req)
        if isinstance(op, str) and 1 <= len(op) <= 120 and not req.get('list'):
            self.answers[op] = answer
            while len(self.answers) > REPLAY_KEEP:
                self.answers.pop(next(iter(self.answers)))
        return answer

    async def _handle(self, req):
        rid, name = req.get('id'), req.get('server')
        sent = False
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
                text = 'removed %d of %d objects' % (n, len(names))
                if n < len(names):  # FC-15: some are still there — never a plain success
                    return {'id': rid, 'ok': False, 'error': '%s — not removed: %s' % (text, ', '.join(self.last_left[:40])), 'text': text, 'isError': True}
                return {'id': rid, 'ok': True, 'text': text, 'isError': False}
            if isinstance(req.get('steps'), list):
                sent = True
                res = await self.run_steps(s, name, req['steps'], float(req.get('timeout', 30)))
                if res.get('unknown'):
                    await self.forget(name)  # the session lost an answer: connect afresh next time
                return {'id': rid, **res}
            tool, args = req.get('tool'), req.get('args') or {}
            if not isinstance(tool, str):
                raise RuntimeError('tool must be a name')
            tools = {t.name: t.inputSchema for t in (await s.list_tools()).tools}
            if tool not in tools:  # say what this server really offers, so the app's table can be corrected
                hint = {k: v for k, v in tools.items() if 'exec' in k or 'code' in k or 'script' in k}
                return {'id': rid, 'ok': False, 'error': 'no tool %s on %s; tools: %s; code tools: %s' % (tool, name, sorted(tools), json.dumps(hint)[:1200])}
            sent = True
            r = await asyncio.wait_for(s.call_tool(tool, args), timeout=float(req.get('timeout', 120)))
            text = '\n'.join(c.text if getattr(c, 'type', '') == 'text' else '<%s>' % getattr(c, 'type', '?') for c in r.content)
            return {'id': rid, 'ok': True, 'text': text[:200000], 'isError': bool(r.isError)}
        except BaseException as error:  # noqa: BLE001 - every failure goes back to the app as an answer
            await self.forget(name)
            if sent:  # the code was handed to the program: it may have run part or all of it
                return {'id': rid, 'ok': False, 'unknown': True, 'error': '%s — %s' % (describe(error)[:1800], UNKNOWN_TEXT)}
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
        if isinstance(req, dict) and 'auth' in req and 'server' not in req:  # TD-TOKEN-01: from the desktop, no answer
            hub.set_auth(req.get('auth'), req.get('persist'))
            if req.get('drop') == 'td':
                await hub.forget('td')
            continue
        if isinstance(req, dict):
            out(await hub.handle(req))  # one at a time: builds must not interleave in one program
    for name in list(hub.sessions):
        await hub.forget(name)


if __name__ == '__main__':
    asyncio.run(main())
