# SPDX-License-Identifier: GPL-3.0-or-later
# 내장 Blender 사이드카(blender_sidecar.py) 안에서만 쓰는 Blender MCP 소켓 — 사이드카와 같은 GPL 경계(Blender 안에서 bpy를 씀).
'''AI-MCP-01 (사용자 2026-11-18 23:05 "똑같은 블렌더를 똑같은 클로드가 조작하는데 안 된다고?" · 23:06 "항상 MCP를 사용하게 해").

The Blender MCP the user installed (~/Documents/Creative-Workstation/mcp/blender-lab-server, started by the app's MCP hub as
`uv run --directory <dir> blender-mcp`) talks to an add-on inside a *windowed* Blender on 127.0.0.1:9876. The embedded Blender
runs headless (no window, no bpy timers), so that add-on cannot serve there. This module makes the embedded Blender answer on the
same port with the same wire format, so the same MCP server — and so the same Claude — drives the app's own Blender scene.

Wire format (ASSUMPTION AI-MCP-WIRE — taken from the blender-mcp server family the hub runs: one JSON object per command, read
until it parses; reply one JSON object): request {"type": <command>, "params": {...}} → {"status": "success", "result": ...} or
{"status": "error", "message": "..."}. Commands served: get_scene_info, get_object_info {name}, execute_code {code}. Others (screen
shots, asset downloads) answer an error that says why (headless Blender · no network from the app's Blender).

Threading: the socket thread never touches bpy. It hands each command to the sidecar's single work queue and waits for the main
thread's answer — bpy stays on one thread, in the same order as the app's own requests.

Safety (the app does not trust the AI or other local programs):
- 127.0.0.1 only; listens only while the app asked ('mcp' start, the app does that around an AI request) and stops on 'mcp' stop.
- execute_code runs with a restricted set of builtins (no open/eval/exec/compile/__import__ of anything but bpy, mathutils, bmesh,
  math, random) after a source check that refuses file / process / network / add-on / preference / main-file calls. This narrows what
  code can do; it is not an operating-system sandbox (stated in CURRENT_STATE).
- Every execute_code first keeps the scene as it was (an in-memory-path copy under a private temp folder) and records an entry
  (id, scene hash before/after). 'mcp' revert <id> puts the scene back exactly as before that entry (later entries are dropped).
'''
import ast
import hashlib
import io
import json
import os
import queue
import shutil
import socket
import tempfile
import threading
import time
from contextlib import redirect_stdout

ALLOWED_MODULES = frozenset({'bpy', 'mathutils', 'bmesh', 'math', 'random'})
# names that, if they appear as an attribute or name anywhere in the code, refuse it (file / process / network / add-on / prefs)
DENY_NAMES = frozenset({
    'open_mainfile', 'save_mainfile', 'save_as_mainfile', 'recover_last_session', 'read_homefile', 'read_factory_settings',
    'save_userpref', 'quit_blender', 'addon_enable', 'addon_disable', 'addon_install', 'addon_remove', 'extension_install',
    'script_python_file_run', 'text_run_script', 'run_script', 'link_append', 'wm', 'preferences', 'handlers',
    'app_template', 'os', 'sys', 'subprocess', 'socket', 'shutil', 'pathlib', 'importlib', 'builtins', 'ctypes', '__import__',
    'eval', 'exec', 'compile', 'open', 'globals', 'locals', 'vars', 'getattr', 'setattr', 'delattr', '__builtins__', '__class__',
    '__subclasses__', '__globals__', '__dict__', '__code__', '__mro__', 'filepath', 'filepath_raw', 'save', 'save_render', 'pack',
    'unpack', 'export_scene', 'export_mesh', 'export_anim', 'import_scene', 'import_mesh', 'import_image', 'reload', 'texts',
})
MAX_CODE = 64 * 1024
MAX_ENTRIES = 32


def check_code(code):
    '''None when the code may run, else the reason (Korean, for the AI and the person).'''
    if not isinstance(code, str) or not code.strip():
        return 'code가 비어 있어요'
    if len(code) > MAX_CODE:
        return 'code가 너무 길어요(64KB까지)'
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        return '문법 오류: %s' % e
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            mods = [a.name.split('.')[0] for a in node.names] if isinstance(node, ast.Import) else [(node.module or '').split('.')[0]]
            bad = [m for m in mods if m not in ALLOWED_MODULES]
            if bad:
                return '이 모듈은 쓸 수 없어요: %s (쓸 수 있는 것: %s)' % (', '.join(bad), ', '.join(sorted(ALLOWED_MODULES)))
        if isinstance(node, ast.Attribute) and node.attr in DENY_NAMES:
            return '앱 안 Blender에서는 막힌 이름이에요: .%s (파일·프로그램·추가 기능·설정은 건드리지 않아요)' % node.attr
        if isinstance(node, ast.Name) and node.id in DENY_NAMES:
            return '앱 안 Blender에서는 막힌 이름이에요: %s' % node.id
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and node.value.startswith('__'):
            return '막힌 글자: %s' % node.value[:20]
    return None


def _safe_builtins():
    import builtins as b
    keep = ('abs', 'all', 'any', 'bool', 'dict', 'enumerate', 'filter', 'float', 'int', 'isinstance', 'len', 'list', 'map', 'max',
            'min', 'pow', 'print', 'range', 'reversed', 'round', 'set', 'sorted', 'str', 'sum', 'tuple', 'zip', 'Exception',
            'ValueError', 'KeyError', 'IndexError', 'TypeError', 'RuntimeError', 'ZeroDivisionError', 'True', 'False', 'None',
            'hasattr', 'divmod', 'frozenset', 'repr', 'format', 'iter', 'next', 'slice', 'complex', 'chr', 'ord', 'hash', 'id')
    out = {k: getattr(b, k) for k in keep if hasattr(b, k)}

    def guarded_import(name, globals=None, locals=None, fromlist=(), level=0):  # noqa: A002 - signature of __import__
        if level or name.split('.')[0] not in ALLOWED_MODULES:
            raise ImportError('이 모듈은 쓸 수 없어요: %s' % name)
        return __import__(name, globals, locals, fromlist, level)
    out['__import__'] = guarded_import
    return out


class McpSocket:
    '''Listens on 127.0.0.1:<port>; each command goes through `work` (the sidecar's main-thread queue).'''

    def __init__(self, work):
        self.work = work            # queue.Queue of (kind, payload, reply_queue)
        self.sock = None
        self.thread = None
        self.port = None
        self.stopping = threading.Event()
        self.served = 0

    def start(self, port):
        if self.sock is not None:
            return {'listening': True, 'port': self.port, 'note': '이미 듣는 중'}
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            if os.name != 'nt':
                s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s.bind(('127.0.0.1', port))
        except OSError as e:
            s.close()
            return {'listening': False, 'port': port, 'busy': True,
                    'note': '127.0.0.1:%d를 다른 프로그램이 쓰고 있어요(따로 켠 Blender의 MCP일 수 있어요 — 그 Blender의 MCP를 끄면 앱 안 Blender가 받아요): %s' % (port, e)}
        s.listen(4)
        s.settimeout(0.5)
        self.sock, self.port = s, port
        self.stopping.clear()
        self.thread = threading.Thread(target=self._accept, daemon=True)
        self.thread.start()
        return {'listening': True, 'port': port}

    def stop(self):
        if self.sock is None:
            return {'listening': False}
        self.stopping.set()
        try:
            self.sock.close()
        except OSError:
            pass
        self.sock = None
        if self.thread is not None:
            self.thread.join(timeout=2)
        return {'listening': False, 'served': self.served}

    def status(self):
        return {'listening': self.sock is not None, 'port': self.port, 'served': self.served}

    def _accept(self):
        while not self.stopping.is_set():
            try:
                conn, addr = self.sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            if addr[0] != '127.0.0.1':
                conn.close()
                continue
            threading.Thread(target=self._serve, args=(conn,), daemon=True).start()

    def _serve(self, conn):
        conn.settimeout(300)
        buf = b''
        try:
            while not self.stopping.is_set():
                chunk = conn.recv(65536)
                if not chunk:
                    break
                buf += chunk
                if len(buf) > 4 * MAX_CODE:
                    conn.sendall(json.dumps({'status': 'error', 'message': '명령이 너무 커요'}).encode())
                    break
                try:
                    cmd = json.loads(buf.decode('utf-8'))
                except ValueError:
                    continue  # not a whole JSON yet
                buf = b''
                answer = self._ask(cmd)
                conn.sendall(json.dumps(answer, ensure_ascii=False, default=str).encode('utf-8'))
        except OSError:
            pass
        finally:
            try:
                conn.close()
            except OSError:
                pass

    def _ask(self, cmd):
        if not isinstance(cmd, dict) or not isinstance(cmd.get('type'), str):
            return {'status': 'error', 'message': '명령 모양이 아니에요({"type", "params"})'}
        reply = queue.Queue(maxsize=1)
        self.work.put(('mcp', cmd, reply))
        try:
            answer = reply.get(timeout=290)
        except queue.Empty:
            return {'status': 'error', 'message': '앱 안 Blender가 시간 안에 답하지 않았어요'}
        self.served += 1
        return answer


class McpJournal:
    '''Before each execute_code: a copy of the scene in a private temp folder + an entry. revert(id) = the scene before that entry.'''

    def __init__(self, bpy, describe, state_hash):
        self.bpy, self.describe, self.state_hash = bpy, describe, state_hash
        self.dir = tempfile.mkdtemp(prefix='cw-mcp-journal-')
        self.entries = []   # {id, at, before, after, ok, code_sha, note}
        self.next = 1

    def scene_hash(self):
        return self.state_hash(self.describe(self.bpy.context.scene))

    def keep(self):
        eid = self.next
        self.next += 1
        path = os.path.join(self.dir, 'before-%d.blend' % eid)
        self.bpy.ops.wm.save_as_mainfile(filepath=path, check_existing=False, copy=True, compress=False, relative_remap=True)
        return eid, path

    def record(self, eid, path, before, after, ok, code, note):
        self.entries.append({'id': eid, 'at': time.time(), 'before': before, 'after': after, 'ok': ok,
                             'code_sha': hashlib.sha256(code.encode('utf-8')).hexdigest()[:16], 'note': note[:300], '_path': path})
        while len(self.entries) > MAX_ENTRIES:
            old = self.entries.pop(0)
            try:
                os.remove(old['_path'])
            except OSError:
                pass

    def public(self):
        return [{k: v for k, v in e.items() if not k.startswith('_')} for e in self.entries]

    def revert(self, eid):
        '''Scene back to just before entry eid; later entries are dropped. `opened` = the managed copy's path (kept as is).'''
        idx = next((i for i, e in enumerate(self.entries) if e['id'] == eid), None)
        if idx is None:
            return None
        entry = self.entries[idx]
        # the scene in memory becomes the snapshot; the sidecar keeps `opened` (the managed copy) as the save target — save names the path
        self.bpy.ops.wm.open_mainfile(filepath=entry['_path'], load_ui=False, use_scripts=False)
        dropped = self.entries[idx:]
        self.entries = self.entries[:idx]
        for e in dropped:
            try:
                os.remove(e['_path'])
            except OSError:
                pass
        return {'reverted': eid, 'dropped': [e['id'] for e in dropped], 'hash': self.scene_hash(), 'expected': entry['before']}

    def dispose(self):
        shutil.rmtree(self.dir, ignore_errors=True)


def scene_info(bpy):
    scene = bpy.context.scene
    objs = []
    for o in list(scene.objects)[:200]:
        objs.append({'name': o.name, 'type': o.type, 'location': [round(float(v), 4) for v in o.location],
                     'modifiers': [m.name + ':' + m.type for m in o.modifiers][:12], 'parent': o.parent.name if o.parent else None})
    return {'name': scene.name, 'frame': scene.frame_current, 'object_count': len(scene.objects), 'objects': objs,
            'materials_count': len(bpy.data.materials), 'node_groups': [g.name for g in bpy.data.node_groups][:60],
            'note': "Renat Table 앱 안 Blender(창 없음) — 이 장면은 앱이 관리하는 사본이에요"}


def object_info(bpy, name):
    o = bpy.context.scene.objects.get(name) if isinstance(name, str) else None
    if o is None:
        raise KeyError('물체가 없어요: %s' % name)
    info = {'name': o.name, 'type': o.type, 'location': list(o.location), 'rotation': list(o.rotation_euler), 'scale': list(o.scale),
            'visible': not o.hide_viewport, 'parent': o.parent.name if o.parent else None,
            'materials': [s.material.name if s.material else None for s in o.material_slots],
            'modifiers': [{'name': m.name, 'type': m.type, 'on': m.show_viewport,
                           'group': m.node_group.name if getattr(m, 'node_group', None) else None} for m in o.modifiers]}
    if o.type == 'MESH' and o.data is not None:
        info['mesh'] = {'vertices': len(o.data.vertices), 'polygons': len(o.data.polygons)}
    return info


def run_command(bpy, journal, cmd):
    '''Main thread: one MCP command → reply (blender-mcp wire format).'''
    kind, params = cmd.get('type'), cmd.get('params') or {}
    try:
        if kind == 'get_scene_info':
            return {'status': 'success', 'result': scene_info(bpy)}
        if kind == 'get_object_info':
            return {'status': 'success', 'result': object_info(bpy, params.get('name'))}
        if kind == 'execute_code':
            code = params.get('code')
            why = check_code(code)
            if why:
                return {'status': 'error', 'message': why}
            before = journal.scene_hash()
            eid, path = journal.keep()
            out = io.StringIO()
            env = {'__builtins__': _safe_builtins(), 'bpy': bpy, '__name__': '__cw_mcp__'}
            try:
                with redirect_stdout(out):
                    exec(compile(code, '<mcp>', 'exec'), env)  # noqa: S102 - checked source, restricted builtins (module docstring)
                ok, note = True, out.getvalue()
            except Exception as e:  # noqa: BLE001 - the AI's code failed: say why, keep the entry so the scene can go back
                ok, note = False, '%s: %s' % (type(e).__name__, e)
            after = journal.scene_hash()
            journal.record(eid, path, before, after, ok, code, note)
            if not ok:
                return {'status': 'error', 'message': note, 'entry': eid}
            return {'status': 'success', 'result': {'executed': True, 'result': note[:20000], 'entry': eid, 'changed': before != after}}
        return {'status': 'error', 'message': '앱 안 Blender(창 없음)에서는 이 명령을 하지 않아요: %s (된다: get_scene_info, get_object_info, execute_code)' % kind}
    except Exception as e:  # noqa: BLE001
        return {'status': 'error', 'message': '%s: %s' % (type(e).__name__, e)}
