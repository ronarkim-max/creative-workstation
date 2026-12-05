"""D1(CM-08 재벤치 12-02): 사용자가 설치한 Blender MCP는 Blender Lab MCP 1.0.3(blmcp, GPL)이다. 그 서버의 소켓 말
(tools_helpers/connection.py send_code — PC에서 읽어 옮김): 한 연결에 {"type": "execute", "code": ..., "strict_json": ...} + b"\\0",
답은 b"\\0"까지 읽은 JSON {"status": "ok"|"error", "result"|"message"}. 예전 소켓은 이 말을 끝까지 못 알아들어(\\0 때문에 JSON이 안 풀림)
답을 안 했고, 허브가 120초 상한에 닿은 뒤에야 앱이 같은 명령을 바로 보냈다(첫 execute_blender_code = 122 s).
bpy 없이 돈다(가짜 작업 줄 — 사이드카의 본 줄처럼 한 줄에서 run_command 대신 정해진 답).
"""
import json
import pathlib
import queue
import socket
import sys
import threading
import time
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import blender_mcp_socket as ms  # noqa: E402

PORT = 19877


def lab_send_code(code, port=PORT, timeout=5.0):
    """Blender Lab MCP 1.0.3 send_code와 같은 말(받는 쪽 시험이라 그대로 흉내)."""
    request = json.dumps({'type': 'execute', 'code': code, 'strict_json': False}) + '\0'
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(timeout)
        sock.connect(('127.0.0.1', port))
        sock.sendall(request.encode('utf-8'))
        buf = bytearray()
        while True:
            chunk = sock.recv(65536)
            if not chunk:
                break
            buf.extend(chunk)
            if b'\0' in buf:
                break
    line, _sep, _rest = buf.partition(b'\0')
    return json.loads(line.decode('utf-8'))


class LabWire(unittest.TestCase):
    def setUp(self):
        self.work, self.seen = queue.Queue(), []
        self.sock = ms.McpSocket(self.work)
        self.assertTrue(self.sock.start(PORT)['listening'])
        self.stop = threading.Event()

        def main():  # 사이드카 본 줄 흉내: ('mcp', cmd, reply)
            while not self.stop.is_set():
                try:
                    kind, cmd, reply = self.work.get(timeout=0.1)
                except queue.Empty:
                    continue
                self.seen.append(cmd)
                code = (cmd.get('params') or {}).get('code', '')
                if 'boom' in code:
                    reply.put({'status': 'error', 'message': 'NameError: boom', 'entry': 3})
                else:
                    reply.put({'status': 'success', 'result': {'executed': True, 'result': 'hi\n', 'entry': 2, 'changed': True}})
        self.t = threading.Thread(target=main, daemon=True)
        self.t.start()

    def tearDown(self):
        self.stop.set()
        self.sock.stop()

    def test_lab_execute_answers_quickly(self):
        t0 = time.time()
        a = lab_send_code("print('hi')")
        self.assertLess(time.time() - t0, 3.0)
        self.assertEqual(self.seen, [{'type': 'execute_code', 'params': {'code': "print('hi')"}}])  # 같은 검사·기록 길(execute_code)
        self.assertEqual(a['status'], 'ok')
        self.assertEqual(a['result']['entry'], 2)

    def test_lab_error_is_error(self):
        a = lab_send_code('boom')
        self.assertEqual(a['status'], 'error')
        self.assertIn('boom', a['message'])

    def test_old_wire_unchanged(self):
        with socket.create_connection(('127.0.0.1', PORT), timeout=5) as s:
            s.sendall(json.dumps({'type': 'get_scene_info', 'params': {}}).encode())
            a = json.loads(s.recv(65536).decode())
        self.assertEqual(a['status'], 'success')


if __name__ == '__main__':
    unittest.main()
