"""loopback 등급의 상대편: 진짜 스크립트를 가짜 TD/Blender 위에서 돌리며 **진짜 TCP**로 데스크톱 서버(7421/7422)에 붙는다.
desktop/integrations.test.cjs가 띄운다. 혼자 쓰지 않는다.
    python3 integrations/tests/loopback_peer.py td|blender <최대 초>
"""
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
HERE = pathlib.Path(__file__).resolve().parents[1]


def td_loop(seconds):
    from fake_td import FakeTD
    td = FakeTD()
    td.run_text((HERE / 'touchdesigner_setup.py').read_text(encoding='utf-8'), td.root, 'touchdesigner_setup.py')
    g = td.run_dat('/cw_probe/send_picture')
    print('peer ready td', flush=True)
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        g['onFrameEnd'](0)
        for line in td.printed:
            print('td:', line, flush=True)
        td.printed.clear()
        time.sleep(1 / 60)


def blender_loop(seconds):
    from fake_bpy import Scene, load_bridge
    scene = Scene()
    bb = load_bridge(HERE / 'blender_bridge.py', scene)
    sender = bb.PictureSender()
    sender.install()
    print('peer ready blender', flush=True)
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        scene.handlers[0]()  # Blender가 3D 화면을 그릴 때 부르는 것
        sender.read_commands()
        sender.send_structure(time.monotonic())
        time.sleep(1 / 60)
    sender.close()


if __name__ == '__main__':
    {'td': td_loop, 'blender': blender_loop}[sys.argv[1]](float(sys.argv[2]))
