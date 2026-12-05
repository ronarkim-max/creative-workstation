#!/usr/bin/env python3
"""SOUND-TEST-01(사용자 11-24 07:19 "맥스 퓨어데이터 소리 나오게 만들어놔 … 간단한 걸로 새로 만들어 테스트용") Max 시험 패치 짓기.

정본 = 이 글 · 결과 = sound_test.maxpat(Max 9 JSON). 조수정(tidewell) 패치는 건드리지 않는다.

소리 길 두 개(어느 쪽이 들어오는지 따로 들리게 · 따로 보이게):
  ① /cw/seq/st_ping <음높이 세기>  — 앱 시퀀서 출력(SEQ-OUT-01, '핑' 트랙 음) → 사인 핑(한 옥타브 위) · 왼쪽
  ② /cw/world/beat <박>            — 월드 타임라인(WORLD-TIME-01) 박이 바뀔 때마다 → 높은 딸깍(1320 Hz) · 오른쪽
받는 곳: [udpreceive 7405](앱이 이미 보내는 Max 신호 포트 — desktop/connections-osc.cjs MAX_SIGNAL_PORT).
켜지면 스스로 오디오를 켬(loadbang → 0.3 s → ; dsp start) — 조수정 패치는 사람이 켜야 했음(그래서 소리가 안 났음).
확인용: [peakamp~ 200] → 숫자 상자(이름 st_level) · 받은 핑 수·박 수 숫자 상자(st_pings · st_beats).
이 VM에는 Max가 없다 → 구조 시험만(integrations/tests/test_sound_test.py). 실제 소리는 PC Max에서 확인.
"""
from __future__ import annotations

import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / 'sound_test.maxpat'
PORT = 7405
PING_ADDR = '/cw/seq/st_ping'
BEAT_ADDR = '/cw/world/beat'

# 물체 → (입구 수, 출구 종류)
SPEC: dict[str, tuple[int, list[str]]] = {
    'loadbang': (1, ['bang']), 'delay': (2, ['bang']), 'udpreceive': (1, ['']), 'route': (3, ['', '', '']),
    'unpack': (1, ['int', 'int']), '+': (2, ['int']), 'mtof': (1, ['']), 'cycle~': (2, ['signal']), '>': (2, ['int']),
    'sel': (2, ['bang', '']), 'line~': (2, ['signal', 'bang']), '*~': (2, ['signal']), '+~': (2, ['signal']), 'dac~': (2, []),
    'expr': (1, ['']), 'change': (1, ['', 'int', 'int']), 'peakamp~': (2, ['float']), 'counter': (5, ['int', '', '', 'int']), 't': (1, ['bang']),
}


class Patch:
    def __init__(self) -> None:
        self.boxes: list[dict] = []
        self.lines: list[dict] = []
        self.n = 0

    def _id(self) -> str:
        self.n += 1
        return f'obj-{self.n}'

    def obj(self, text: str, x: int, y: int, w: int = 0) -> str:
        head = text.split()[0]
        ins, outs = SPEC[head]
        i = self._id()
        self.boxes.append({'box': {'id': i, 'maxclass': 'newobj', 'text': text, 'numinlets': ins, 'numoutlets': len(outs),
                                   'outlettype': outs, 'patching_rect': [x, y, w or max(40, 8 * len(text) + 12), 22]}})
        return i

    def msg(self, text: str, x: int, y: int) -> str:
        i = self._id()
        self.boxes.append({'box': {'id': i, 'maxclass': 'message', 'text': text, 'numinlets': 2, 'numoutlets': 1,
                                   'outlettype': [''], 'patching_rect': [x, y, max(40, 8 * len(text) + 12), 22]}})
        return i

    def num(self, x: int, y: int, name: str) -> str:
        i = self._id()
        self.boxes.append({'box': {'id': i, 'maxclass': 'flonum', 'varname': name, 'numinlets': 1, 'numoutlets': 2,
                                   'outlettype': ['', 'bang'], 'parameter_enable': 0, 'patching_rect': [x, y, 70, 22]}})
        return i

    def comment(self, text: str, x: int, y: int, w: int = 560) -> None:
        self.boxes.append({'box': {'id': self._id(), 'maxclass': 'comment', 'text': text, 'numinlets': 1, 'numoutlets': 0,
                                   'patching_rect': [x, y, w, 20]}})

    def wire(self, a: str, ao: int, b: str, bi: int) -> None:
        self.lines.append({'patchline': {'source': [a, ao], 'destination': [b, bi]}})

    def json(self) -> dict:
        return {'patcher': {'fileversion': 1, 'appversion': {'major': 9, 'minor': 0, 'revision': 0, 'architecture': 'x64', 'modernui': 1},
                            'classnamespace': 'box', 'rect': [60, 80, 760, 560], 'boxes': self.boxes, 'lines': self.lines}}


def build() -> dict:
    p = Patch()
    p.comment('Renat Table 소리 시험(Max) — UDP 7405를 받아 소리를 냄. 열면 오디오가 스스로 켜짐(dsp start).', 10, 10, 700)
    p.comment('왼쪽 = 앱 시퀀서 "핑" 트랙 음(/cw/seq/st_ping) · 오른쪽 = 월드 타임라인 박(/cw/world/beat)', 10, 30, 700)
    # 오디오 켜기
    lb = p.obj('loadbang', 560, 60)
    dl = p.obj('delay 300', 560, 90)
    dsp = p.msg(';\rdsp start', 560, 120)
    p.wire(lb, 0, dl, 0); p.wire(dl, 0, dsp, 0)
    # 받기
    rx = p.obj(f'udpreceive {PORT}', 10, 60)
    rt = p.obj(f'route {PING_ADDR} {BEAT_ADDR}', 10, 90)
    p.wire(rx, 0, rt, 0)
    # ① 핑: 음높이 → +12 → mtof → cycle~ · 세기 > 0 → 엔벨로프
    up = p.obj('unpack 0 0', 10, 130)
    pl = p.obj('+ 12', 10, 160)
    mt = p.obj('mtof', 10, 190)
    osc1 = p.obj('cycle~', 10, 220)
    gt = p.obj('> 0', 120, 160)
    sl = p.obj('sel 1', 120, 190)
    env1 = p.msg('1 3, 0 260', 120, 220)
    ln1 = p.obj('line~', 120, 250)
    vca1 = p.obj('*~', 10, 290)
    cnt1 = p.obj('counter', 220, 220)
    pings = p.num(220, 250, 'st_pings')
    p.wire(rt, 0, up, 0); p.wire(up, 0, pl, 0); p.wire(pl, 0, mt, 0); p.wire(mt, 0, osc1, 0)
    p.wire(up, 1, gt, 0); p.wire(gt, 0, sl, 0); p.wire(sl, 0, env1, 0); p.wire(env1, 0, ln1, 0)
    p.wire(osc1, 0, vca1, 0); p.wire(ln1, 0, vca1, 1)
    p.wire(sl, 0, cnt1, 0); p.wire(cnt1, 0, pings, 0)
    # ② 박: 박이 정수로 바뀔 때마다 딸깍
    bi = p.obj('expr int($f1)', 340, 130)
    ch = p.obj('change', 340, 160)
    tb = p.obj('t b', 340, 190)
    env2 = p.msg('0.7 2, 0 70', 340, 220)
    ln2 = p.obj('line~', 340, 250)
    osc2 = p.obj('cycle~ 1320', 450, 250)
    vca2 = p.obj('*~', 340, 290)
    cnt2 = p.obj('counter', 450, 190)
    beats = p.num(450, 220, 'st_beats')
    p.wire(rt, 1, bi, 0); p.wire(bi, 0, ch, 0); p.wire(ch, 0, tb, 0); p.wire(tb, 0, env2, 0); p.wire(env2, 0, ln2, 0)
    p.wire(osc2, 0, vca2, 0); p.wire(ln2, 0, vca2, 1)
    p.wire(tb, 0, cnt2, 0); p.wire(cnt2, 0, beats, 0)
    # 출력: 조금 줄여 dac~ 좌·우 · 확인용 세기
    g1 = p.obj('*~ 0.25', 10, 330)
    g2 = p.obj('*~ 0.25', 340, 330)
    dac = p.obj('dac~', 10, 380)
    sm = p.obj('+~', 200, 360)
    pk = p.obj('peakamp~ 200', 200, 390)
    lvl = p.num(200, 420, 'st_level')
    p.wire(vca1, 0, g1, 0); p.wire(vca2, 0, g2, 0)
    p.wire(g1, 0, dac, 0); p.wire(g2, 0, dac, 1)
    p.wire(g1, 0, sm, 0); p.wire(g2, 0, sm, 1); p.wire(sm, 0, pk, 0); p.wire(pk, 0, lvl, 0)
    p.comment('st_level = 최근 0.2초 가장 큰 소리 · st_pings = 받은 핑 수 · st_beats = 받은 박 수', 10, 460, 700)
    return p.json()


if __name__ == '__main__':
    OUT.write_text(json.dumps(build(), ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(OUT)
