"""AI-MCP-01 — 앱 안(내장) Blender 사이드카가 Blender MCP와 같은 소켓 말(127.0.0.1, {"type","params"} → {"status",...})로 받는지
**진짜 Blender**(bpy 모듈)로 확인. bpy가 없으면 건너뜀(통과 아님). 코드 검사(check_code)는 bpy 없이도 돎.

확인: ① 'mcp start' 전에는 포트가 닫혀 있음 ② get_scene_info·get_object_info 왕복 ③ execute_code가 실제 장면을 바꾸고(물체 하나 더함)
기록(entry·지문 전/후)을 남김 ④ 막힌 코드(os·open·save_as_mainfile)는 장면을 안 바꾸고 이유와 함께 거절 ⑤ 'mcp revert'로 실행 전 지문과
같아짐 ⑥ 'mcp stop' 뒤에는 포트가 닫힘 ⑦ 같은 명령을 소켓 없이 'mcp command'로도(앱의 프록시 길) ⑧ 장면이 안 열렸으면 소켓 명령은 거절.
"""
import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
from test_blender_sidecar import ASSET, HAS_BPY, PY, SIDECAR  # noqa: E402

PORT = int(os.environ.get('CW_TEST_MCP_PORT', '19876'))


def ask(cmd, port=PORT):
    with socket.create_connection(('127.0.0.1', port), timeout=60) as s:
        s.sendall(json.dumps(cmd).encode())
        buf = b''
        while True:
            chunk = s.recv(65536)
            if not chunk:
                break
            buf += chunk
            try:
                return json.loads(buf.decode())
            except ValueError:
                continue
    raise AssertionError('답 없음')


def port_open(port=PORT):
    try:
        socket.create_connection(('127.0.0.1', port), timeout=1).close()
        return True
    except OSError:
        return False


class Car:
    def __init__(self):
        self.p = subprocess.Popen([PY, str(SIDECAR), '--stdio'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self.ready = self.read()

    def read(self):
        while True:
            line = self.p.stdout.readline()
            if not line:
                raise AssertionError('사이드카가 끝남')
            if line.startswith('CWJ '):
                return json.loads(line[4:])

    def req(self, r):
        self.p.stdin.write(json.dumps(r) + '\n')
        self.p.stdin.flush()
        return self.read()

    def close(self):
        try:
            self.p.stdin.write('{"type":"quit"}\n')
            self.p.stdin.flush()
            self.p.wait(timeout=60)
        except Exception:  # noqa: BLE001
            self.p.kill()


class CheckCode(unittest.TestCase):
    def test_guard(self):
        import blender_mcp_socket as ms
        self.assertIsNone(ms.check_code("import bpy\nbpy.ops.mesh.primitive_cube_add(size=1)\nprint(len(bpy.data.objects))"))
        self.assertIsNone(ms.check_code("import bpy, math\ncol = bpy.context.scene.collection\nprint(math.pi)"))
        for bad in ("import os\nos.remove('x')", "open('x','w').write('y')", "import bpy\nbpy.ops.wm.save_as_mainfile(filepath='x.blend')",
                    "import subprocess", "__import__('os')", "import bpy\nbpy.context.preferences.view.ui_scale = 2",
                    "import bpy\nbpy.data.images[0].save()", "().__class__.__mro__", "eval('1')", "import bpy\nbpy.app.handlers.frame_change_pre.append(print)"):
            self.assertIsNotNone(ms.check_code(bad), bad)


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class McpSocketRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-mcp-sock-')
        cls.copy = os.path.join(cls.tmp, 'copy.blend')
        shutil.copyfile(ASSET, cls.copy)
        cls.car = Car()

    @classmethod
    def tearDownClass(cls):
        cls.car.close()
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_flow(self):
        g = {'work': 'mcp', 'seq': 1}
        car = self.car
        self.assertFalse(port_open(), '시작 전에는 닫혀 있어야 함')
        # 장면이 안 열린 채 소켓을 켜면: 명령은 이유와 함께 거절
        r = car.req({'id': 1, 'gen': g, 'type': 'mcp', 'action': 'start', 'port': PORT})
        self.assertTrue(r['ok'] and r['listening'], r)
        a = ask({'type': 'get_scene_info', 'params': {}})
        self.assertEqual(a['status'], 'error')
        self.assertIn('열린 장면', a['message'])
        self.assertTrue(car.req({'id': 2, 'gen': g, 'type': 'open', 'path': self.copy})['ok'])
        # ② 읽기
        info = ask({'type': 'get_scene_info', 'params': {}})
        self.assertEqual(info['status'], 'success', info)
        names = [o['name'] for o in info['result']['objects']]
        self.assertIn('Branches', names)
        obj = ask({'type': 'get_object_info', 'params': {'name': 'Branches'}})
        self.assertEqual(obj['status'], 'success', obj)
        self.assertTrue(any(m['type'] == 'NODES' for m in obj['result']['modifiers']))
        before = car.req({'id': 3, 'gen': g, 'type': 'mcp', 'action': 'log'})['hash']
        # ③ 쓰기(진짜 장면이 바뀜)
        code = "import bpy\nbpy.ops.mesh.primitive_cube_add(size=0.5, location=(2, 0, 0))\nbpy.context.active_object.name = 'AI_Cube'\nprint('made', bpy.context.active_object.name)"
        w = ask({'type': 'execute_code', 'params': {'code': code}})
        self.assertEqual(w['status'], 'success', w)
        self.assertTrue(w['result']['changed'])
        self.assertIn('made AI_Cube', w['result']['result'])
        eid = w['result']['entry']
        info2 = ask({'type': 'get_scene_info', 'params': {}})
        self.assertIn('AI_Cube', [o['name'] for o in info2['result']['objects']])
        log = car.req({'id': 4, 'gen': g, 'type': 'mcp', 'action': 'log'})
        self.assertNotEqual(log['hash'], before)
        self.assertEqual(log['entries'][-1]['before'], before)
        # ④ 막힌 코드는 장면을 안 바꿈
        for bad in ("import os\nprint(os.getcwd())", "open('/tmp/cw-x', 'w')", "import bpy\nbpy.ops.wm.save_as_mainfile(filepath='/tmp/x.blend')"):
            b = ask({'type': 'execute_code', 'params': {'code': bad}})
            self.assertEqual(b['status'], 'error', bad)
        self.assertEqual(car.req({'id': 5, 'gen': g, 'type': 'mcp', 'action': 'log'})['hash'], log['hash'])
        self.assertFalse(os.path.exists('/tmp/x.blend'))
        # 모르는 명령은 이유와 함께
        self.assertIn('하지 않아요', ask({'type': 'get_viewport_screenshot', 'params': {}})['message'])
        # ⑦ 소켓 없이 같은 명령(앱 프록시 길)
        c = car.req({'id': 6, 'gen': g, 'type': 'mcp', 'action': 'command', 'command': {'type': 'get_object_info', 'params': {'name': 'AI_Cube'}}})
        self.assertTrue(c['ok'] and c['answer']['status'] == 'success', c)
        # ⑤ 되돌리기 = 실행 전 장면
        rv = car.req({'id': 7, 'gen': g, 'type': 'mcp', 'action': 'revert', 'entry': eid})
        self.assertTrue(rv['ok'], rv)
        self.assertEqual(rv['hash'], before)
        self.assertEqual(rv['hash'], rv['expected'])
        self.assertNotIn('AI_Cube', [o['name'] for o in ask({'type': 'get_scene_info', 'params': {}})['result']['objects']])
        # D1(12-02): 설치한 Blender Lab MCP 1.0.3의 말({"type": "execute"} + \0)로도 같은 진짜 장면에 바로 답함(예전: 답 없음 → 허브 120초)
        from test_blender_mcp_socket_lab import lab_send_code
        t0 = time.time()
        lab = lab_send_code("import bpy\nprint('lab', len(bpy.data.objects))", port=PORT, timeout=30)
        self.assertLess(time.time() - t0, 10)
        self.assertEqual(lab['status'], 'ok', lab)
        self.assertIn('lab ', lab['result']['result'])
        self.assertEqual(lab_send_code("import os", port=PORT)['status'], 'error')
        # 저장 대상은 여전히 앱의 사본(되돌린 장면을 사본에 저장할 수 있음)
        self.assertTrue(car.req({'id': 8, 'gen': g, 'type': 'save', 'path': self.copy})['ok'])
        # ⑥ 끄면 닫힘
        st = car.req({'id': 9, 'gen': g, 'type': 'mcp', 'action': 'stop'})
        self.assertTrue(st['ok'] and not st['listening'], st)
        time.sleep(0.3)
        self.assertFalse(port_open())
        # 포트를 이미 다른 것이 쓰면: 듣지 않고 이유
        blocker = socket.socket()
        blocker.bind(('127.0.0.1', PORT + 1))
        blocker.listen(1)
        try:
            busy = car.req({'id': 10, 'gen': g, 'type': 'mcp', 'action': 'start', 'port': PORT + 1})
            self.assertTrue(busy['ok'] and not busy['listening'] and busy.get('busy'), busy)
        finally:
            blocker.close()


if __name__ == '__main__':
    unittest.main()
