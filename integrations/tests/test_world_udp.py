"""WORLD-TIME-4: 월드 타임라인 값이 진짜 UDP로 나가 받는 쪽에서 읽히는지 — real-socket 등급.

길: 데스크톱의 진짜 보내기 코드(desktop/connections-seq.cjs streamSeq · node로 실행) → 진짜 UDP(127.0.0.1) →
    이 시험의 소켓(TouchDesigner 자리 7401 · Max 자리 7405) → 여기서 따로 쓴 OSC 1.0 읽기(보내는 쪽 코드와 무관) →
    TD 쪽은 진짜 touchdesigner_setup.py의 받기 콜백(가짜 TD 위)에 넣어 /cw_probe/world_* 값이 되는지까지.
확인하는 것: 꾸러미 모양(주소·4바이트 맞춤·',f'·big-endian float32) · 값 · 받는 포트 · TD 스크립트가 그 값을 world_* 채널에 넣음.
확인하지 못하는 것: 진짜 TouchDesigner의 OSC In DAT·진짜 Max의 [udpreceive 7405]가 받는 것(real-app 등급 — CURRENT_STATE "PC 확인 목록").
    python3 -m unittest integrations/tests/test_world_udp.py -v
"""
import json
import pathlib
import shutil
import socket
import struct
import subprocess
import unittest

from fake_td import FakeTD

ROOT = pathlib.Path(__file__).resolve().parents[2]
SETUP = ROOT / 'integrations' / 'touchdesigner_setup.py'
SEQ = ROOT / 'desktop' / 'connections-seq.cjs'
PORTS = {'touchdesigner': 7401, 'max': 7405}
# app/src/app/world-clock-run.ts messages()가 만드는 네 통(초·박·템포·재생 중)
WORLD = [('/cw/world/seconds', 12.5), ('/cw/world/beat', 25.0), ('/cw/world/bpm', 96.0), ('/cw/world/playing', 1.0)]


def read_osc(packet):
    """OSC 1.0 메시지 하나 읽기(규격대로 — 맞지 않으면 예외): 주소 문자열 · 형식 문자열 · 인수."""
    def string(at):
        end = packet.index(b'\0', at)
        text = packet[at:end].decode('ascii')
        nxt = (end + 4) & ~3  # 끝 0을 포함해 4바이트 경계까지
        if any(packet[end:nxt]) or nxt > len(packet):
            raise ValueError('string padding must be zero bytes up to a 4-byte boundary')
        return text, nxt
    if len(packet) % 4:
        raise ValueError('packet length must be a multiple of 4')
    address, at = string(0)
    if not address.startswith('/'):
        raise ValueError('address must start with /')
    tags, at = string(at)
    if not tags.startswith(','):
        raise ValueError('type tag string must start with ,')
    args = []
    for t in tags[1:]:
        if t != 'f':
            raise ValueError('only float32 arguments expected, got ' + t)
        args.append(struct.unpack('>f', packet[at:at + 4])[0])
        at += 4
    if at != len(packet):
        raise ValueError('trailing bytes after arguments')
    return address, args


@unittest.skipUnless(shutil.which('node'), 'node가 없어 데스크톱 보내기 코드를 돌릴 수 없음')
class WorldOverUdp(unittest.TestCase):
    def send_and_receive(self, target):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.addCleanup(sock.close)
        sock.bind(('127.0.0.1', PORTS[target]))  # 받는 프로그램 자리(포트가 이미 쓰이면 여기서 실패 — 진짜 TD/Max가 켜져 있으면 이 시험은 그 기계에서 못 돎)
        sock.settimeout(5)
        messages = [{'address': a, 'args': [v]} for a, v in WORLD]
        script = ("const s=require(process.argv[1]);s.streamSeq({target:process.argv[2],messages:JSON.parse(process.argv[3])})"
                  ".then((r)=>{console.log(JSON.stringify(r));s.closeSeqStream();}).catch((e)=>{console.error(String(e));process.exit(1);});")
        out = subprocess.run(['node', '-e', script, str(SEQ), target, json.dumps(messages)], capture_output=True, text=True, timeout=30)
        self.assertEqual(out.returncode, 0, out.stderr)
        answer = json.loads(out.stdout.strip().splitlines()[-1])
        self.assertEqual(answer, {'status': 'streamed-unconfirmed', 'target': target, 'count': 4})  # 보냄까지만 말함(받았다고 하지 않음)
        got = []
        for _ in WORLD:
            packet, sender = sock.recvfrom(4096)
            self.assertEqual(sender[0], '127.0.0.1')
            got.append(read_osc(packet))
        return got

    def test_touchdesigner_port_gets_wellformed_osc_and_setup_script_takes_it(self):
        got = self.send_and_receive('touchdesigner')
        self.assertEqual(sorted(got), sorted((a, [v]) for a, v in WORLD))
        td = FakeTD()
        td.run_text(SETUP.read_text(encoding='utf-8'), td.root, str(SETUP))
        self.assertEqual(td.find('/cw_probe/receive_amount').par.port.val, PORTS['touchdesigner'], 'TD 스크립트가 듣는 포트 = 앱이 보내는 포트')
        g = td.run_dat('/cw_probe/receive_callbacks')
        for address, args in got:  # 진짜 UDP에서 읽은 것을 진짜 받기 콜백에
            g['onReceiveOSC'](None, 0, '', b'', 0, address, args, '')
        for name, v in (('world_seconds', 12.5), ('world_beat', 25.0), ('world_bpm', 96.0), ('world_playing', 1.0)):
            self.assertEqual(td.find('/cw_probe/' + name).par.value0.val, v, name)

    def test_max_port_gets_wellformed_osc(self):
        got = self.send_and_receive('max')
        self.assertEqual(sorted(got), sorted((a, [v]) for a, v in WORLD))

    def test_reader_rejects_malformed_packets(self):
        # 이 시험의 읽기가 정말 엄격한지(느슨하면 위 두 시험이 뜻이 없음)
        good = b'/cw/world/beat\0\0,f\0\0' + struct.pack('>f', 2.0)
        self.assertEqual(read_osc(good), ('/cw/world/beat', [2.0]))
        for bad in (good[:-1], good + b'\0\0\0\0', b'cw/world/beat\0\0\0,f\0\0' + struct.pack('>f', 2.0), b'/cw/world/beat\0\0,i\0\0' + struct.pack('>i', 2), b'/cw/world/beat\0x,f\0\0' + struct.pack('>f', 2.0)):
            with self.assertRaises(Exception):
                read_osc(bad)


if __name__ == '__main__':
    unittest.main()
