"""Blender 자동 연결 시험 (fake-sdk 등급: 가짜 bpy 위에서 진짜 시작 파일·설치 파일·다리를 그대로 실행).
확인하는 것: 설치가 사용자 폴더 두 곳에만 쓰는지, Blender가 켜질 때 저절로 다리가 시작되는지(손으로 Run Script 없이),
다른 파일을 열었을 때(진짜 Blender처럼 persistent 아닌 타이머·처리기가 지워짐) 같은 다리가 그대로 이어지는지,
이미 CW_Probe가 있는 저장 파일에서도 시작되는지.
확인하지 못하는 것: 진짜 Blender가 startup 폴더의 파일을 켤 때 실제로 실행하는지(real-app, 체크리스트 2.11)."""
import importlib.util
import pathlib
import tempfile
import unittest

from fake_bpy import Scene

HERE = pathlib.Path(__file__).resolve().parents[1]


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, str(path))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Autostart(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.scene = Scene()
        self.scene.scripts_root = self.tmp.name
        self.scene.install()
        self.bpy = self.scene.bpy

    def install(self):
        installer = load(HERE / 'install_blender_autostart.py', 'cw_installer_under_test')
        return installer.install(str(HERE))

    def test_install_writes_only_the_two_files(self):
        # + SCRIPT-CONSOLE-01: the console runner next to the bridge (same cw/ folder, nothing else)
        startup, cw = self.install()
        self.assertEqual(sorted(p.name for p in pathlib.Path(startup).iterdir()), ['cw_autostart.py'])
        self.assertEqual(sorted(p.name for p in pathlib.Path(cw).iterdir()), ['blender_bridge.py', 'cw_console.py'])
        self.assertEqual((pathlib.Path(cw) / 'cw_console.py').read_text(encoding='utf-8'), (HERE / 'cw_console.py').read_text(encoding='utf-8'))
        self.assertEqual((pathlib.Path(cw) / 'blender_bridge.py').read_text(encoding='utf-8'), (HERE / 'blender_bridge.py').read_text(encoding='utf-8'))

    def test_install_refuses_when_files_are_missing(self):
        installer = load(HERE / 'install_blender_autostart.py', 'cw_installer_under_test')
        with self.assertRaises(RuntimeError):
            installer.install(self.tmp.name)  # an empty folder

    def test_blender_start_runs_the_bridge_without_anyone_touching_it(self):
        startup, _ = self.install()
        load(pathlib.Path(startup) / 'cw_autostart.py', 'cw_autostart_under_test')  # what Blender does at launch
        self.assertEqual([t[1] for t in self.scene.timers], [2.0], '켜지고 2초 뒤 시작을 예약')
        start, _delay = self.scene.timers[0][:2]
        self.assertEqual(self.bpy.app.handlers.load_post, [], 'PK-02: 시작 파일은 파일 열기 처리기를 두지 않음(다리가 스스로)')
        start()  # the timer fires
        bridge = self.bpy.app.driver_namespace.get('cw_bridge')
        self.assertIsNotNone(bridge, '다리가 시작되어야 한다')
        self.assertIsNotNone(bridge.picture, '그림 보내기도 시작')
        self.addCleanup(bridge.close)
        self.assertEqual(len(self.bpy.app.handlers.load_post), 1, '다리 자신의 파일 열기 처리기')
        self.assertTrue(self.bpy.app.handlers.load_post[0]._bpy_persistent, '@persistent — 없으면 Blender가 load_post 전에 지움')
        self.assertTrue(any(t[2] for t in self.scene.timers if getattr(t[0], '__self__', None) is bridge), '다리 타이머는 persistent')

    def test_opening_another_file_keeps_the_same_bridge_serving(self):
        """PK-02: 예전 시험은 가짜가 load_post를 안 지워서 통과했다 — 진짜 Blender는 @persistent 없는 처리기를 load_post 전에 지우고
        persistent 아닌 타이머도 지운다(옛 한계 "opening another .blend stops the timer"). 이제 같은 다리가 같은 포트로 이어진다."""
        import json, socket
        startup, _ = self.install()
        load(pathlib.Path(startup) / 'cw_autostart.py', 'cw_autostart_under_test')
        self.scene.timers[0][0]()
        first = self.bpy.app.driver_namespace['cw_bridge']
        self.addCleanup(first.close)
        self.scene.open_file('', objects=[])  # File > New
        self.assertIs(self.bpy.app.driver_namespace.get('cw_bridge'), first, '비워진 driver_namespace에 다시 등록')
        self.assertIsNotNone(first.sock, '닫히지 않음(같은 UDP 포트)')
        self.assertTrue(any(getattr(t[0], '__self__', None) is first for t in self.scene.timers), '타이머가 남음')
        self.assertIsNotNone(first.tick(), '계속 돎')
        self.assertEqual(first.probe, 'made', '새 빈 파일에는 시험 물체를 다시 만든다')
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.addCleanup(probe.close)
        probe.settimeout(1)
        probe.sendto(json.dumps({'requestId': 'r1', 'action': 'inspect'}).encode(), ('127.0.0.1', 7402))
        first.tick()
        self.assertEqual(json.loads(probe.recvfrom(9000)[0])['ok'], True, '새 파일에서도 같은 포트로 답함')

    def test_a_saved_file_that_already_has_the_probe_still_starts(self):
        self.scene.install()
        bridge_module = load(HERE / 'blender_bridge.py', 'cw_bridge_probe_reuse')
        bridge_module.create_probe()  # first time: made
        before = len(self.scene.bpy.data.objects)
        bridge_module.create_probe()  # reopened file: reused, not refused
        self.assertEqual(len(self.scene.bpy.data.objects), before)

    def test_a_foreign_object_named_cw_probe_is_still_refused(self):
        bridge_module = load(HERE / 'blender_bridge.py', 'cw_bridge_probe_foreign')
        self.scene.bpy.data.objects['CW_Probe'] = self.scene.cube  # not made by us (no marker)
        with self.assertRaises(bridge_module.BridgeError):
            bridge_module.create_probe()

    def test_register_is_there_for_blender_5_and_runs_once(self):
        startup, _ = self.install()
        module = load(pathlib.Path(startup) / 'cw_autostart.py', 'cw_autostart_register')
        module.register()  # Blender 5 calls it after importing; must not schedule twice
        self.assertEqual([t[1] for t in self.scene.timers], [2.0])
        module.unregister()
        self.assertEqual(self.scene.timers, [])
        self.assertEqual(self.bpy.app.handlers.load_post, [])


class TakeOver(unittest.TestCase):
    """real-app 2026-11-07: an older, forgotten Blender kept port 7402, so the Blender the person opened last never
    connected (no CW_Probe, no answer to edits). The newest Blender must take over by itself."""

    def setUp(self):
        self.scene = Scene()
        self.scene.install()
        self.bpy = self.scene.bpy

    def test_a_newer_blender_takes_over_from_an_older_one(self):
        old_module = load(HERE / 'blender_bridge.py', 'cw_bridge_old_blender')
        old_module.start_interactive()
        old = self.bpy.app.driver_namespace.pop('cw_bridge')
        self.addCleanup(old.close)
        new_module = load(HERE / 'blender_bridge.py', 'cw_bridge_new_blender')
        retry = new_module.TakeOver(new_module.start_interactive)
        self.assertIsNotNone(retry(), 'port busy: keeps trying')
        self.assertIsNone(old.tick(), 'the older bridge steps aside when asked and stops its timer')
        self.assertIsNone(old.sock)
        self.assertIsNone(retry(), 'then the newer one starts')
        new = self.bpy.app.driver_namespace['cw_bridge']
        self.addCleanup(new.close)
        self.assertIsNot(new, old)

    def test_an_older_bridge_without_handover_is_named_once_and_retried(self):
        import io, json, socket, contextlib
        squatter = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        squatter.bind(('127.0.0.1', 7402))
        self.addCleanup(squatter.close)
        module = load(HERE / 'blender_bridge.py', 'cw_bridge_vs_old')
        import threading
        def answer_like_an_old_bridge():
            for _ in range(2):
                data, addr = squatter.recvfrom(9000)
                squatter.sendto(json.dumps({'requestId': 'handover', 'ok': False, 'error': 'action must be inspect or set'}).encode(), addr)
        t = threading.Thread(target=answer_like_an_old_bridge, daemon=True); t.start()
        retry = module.TakeOver(module.start_interactive)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(retry(), 2.0)
            self.assertEqual(retry(), 2.0)
        self.assertEqual(out.getvalue().count('older bridge holds the connection'), 1, out.getvalue())
        t.join(2)
        squatter.close()
        self.assertIsNone(retry(), 'when the old Blender is closed this one connects by itself')
        self.addCleanup(self.bpy.app.driver_namespace['cw_bridge'].close)


if __name__ == '__main__':
    unittest.main()
