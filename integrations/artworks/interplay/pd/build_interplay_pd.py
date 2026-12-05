#!/usr/bin/env python3
"""INTERPLAY-01 「공명 나선 — Interplay」 Pure Data 패치 짓기(정본 = 이 글).

만드는 것(같은 폴더): interplay.fudi(Renat Table 'Pd' 트랙에 넣는 FUDI 글 — 앱 안 Pd libpd wasm) · interplay.pd(바닐라 Pd에서 여는 같은 패치)
소리 구조 — 사람이 상자 값을 바로 고칠 수 있게 짧고 보이는 상자만:
  ① 3D → 소리: [r cw_area](앱 잇기 — Blender 'Helix' 잰 면적 0..1) → FM 변조비 1 + 2.5·a · 지수 1.5 + 6·a · 저역 통과 300 + 5200·a Hz
  ④ 노래 → Pd: [r cw_pitch]·[r cw_gate]·[r cw_vel](앱 시퀀서 Pd 트랙 음 — 노래의 음표가 이 트랙을 침) → 반송파 mtof · 엔벌로프(vline~)
     [r cw_beat](월드 박) → 박마다 짧은 금속 틱(사인 3배음)
  ② 소리 → 바깥: [env~ 1024] dB → 0..1 → [s cw_out_level](PD-OUT-01: 앱이 이 값을 TD·Blender로 잇기/그물)
     · 면적에 따른 밝기 값 [s cw_out_bright](0..1)도 내보냄
  출력: [dac~] 두 채널(앱 트랙 소리) · 부드러운 한계 [clip~ -0.9 0.9]
"""
from __future__ import annotations

import pathlib

HERE = pathlib.Path(__file__).resolve().parent


def esc(s: str) -> str:
    return s.replace('$', '\\$').replace(',', ' \\, ').replace(';', ' \\; ')


class Patch:
    def __init__(self) -> None:
        self.lines: list[str] = []
        self.conns: list[tuple[int, int, int, int]] = []

    def _add(self, kind: str, x: int, y: int, text: str) -> int:
        self.lines.append(f'{kind} {x} {y} {text}'.rstrip())
        return len(self.lines) - 1

    def obj(self, x, y, t): return self._add('obj', x, y, esc(t))
    def msg(self, x, y, t): return self._add('msg', x, y, esc(t))
    def text(self, x, y, t): return self._add('text', x, y, esc(t))

    def c(self, a, o, b, i): self.conns.append((a, o, b, i))

    def fudi(self) -> str:
        return ''.join(f'{l};\n' for l in self.lines) + ''.join(f'connect {a} {o} {b} {i};\n' for a, o, b, i in self.conns)

    def pd(self) -> str:
        out = ['#N canvas 0 50 1400 800 10;']
        out += [f'#X {l};' for l in self.lines]
        out += [f'#X connect {a} {o} {b} {i};' for a, o, b, i in self.conns]
        return '\n'.join(out) + '\n'


def build() -> Patch:
    p = Patch()
    p.text(10, 0, 'INTERPLAY - resonant helix - Renat Table Pd track - built by build_interplay_pd.py')
    p.text(10, 20, '1 3D to sound: r cw_area = Blender Helix area 0..1 - edit the numbers in these boxes directly')
    area = p.obj(10, 40, 'r cw_area'); aclip = p.obj(10, 65, 'clip 0 1'); asmooth = p.obj(10, 90, 'pack f 120'); aline = p.obj(10, 115, 'line 0 20')
    p.c(area, 0, aclip, 0); p.c(aclip, 0, asmooth, 0); p.c(asmooth, 0, aline, 0)
    ratio = p.obj(10, 145, 'expr 1 + 2.5*$f1'); index = p.obj(140, 145, 'expr 1.5 + 6*$f1'); cut = p.obj(270, 145, 'expr 300 + 5200*$f1')
    p.c(aline, 0, ratio, 0); p.c(aline, 0, index, 0); p.c(aline, 0, cut, 0)
    bright_out = p.obj(400, 145, 's cw_out_bright'); p.c(aline, 0, bright_out, 0)
    p.text(10, 180, '4 song to Pd: notes of this Pd track from the app sequencer')
    pitch = p.obj(10, 200, 'r cw_pitch'); mtof = p.obj(10, 225, 'mtof'); fcar = p.obj(10, 250, 't f f')
    p.c(pitch, 0, mtof, 0); p.c(mtof, 0, fcar, 0)
    fmod = p.obj(120, 280, '* 1'); p.c(fcar, 0, fmod, 0); p.c(ratio, 0, fmod, 1)
    car_sig = p.obj(10, 280, 'sig~'); p.c(fcar, 1, car_sig, 0)
    mod_osc = p.obj(120, 310, 'osc~'); p.c(fmod, 0, mod_osc, 0)
    depth = p.obj(220, 280, '*'); p.c(fmod, 0, depth, 0); p.c(index, 0, depth, 1)
    depth_sig = p.obj(220, 310, 'sig~'); p.c(depth, 0, depth_sig, 0)
    modamt = p.obj(120, 340, '*~'); p.c(mod_osc, 0, modamt, 0); p.c(depth_sig, 0, modamt, 1)
    freq = p.obj(10, 370, '+~'); p.c(car_sig, 0, freq, 0); p.c(modamt, 0, freq, 1)
    carrier = p.obj(10, 400, 'osc~'); p.c(freq, 0, carrier, 0)
    gate = p.obj(360, 200, 'r cw_gate'); vel = p.obj(460, 200, 'r cw_vel')
    velscale = p.obj(460, 225, '/ 127'); p.c(vel, 0, velscale, 0)
    vstore = p.obj(460, 250, 'f 0.8'); p.c(velscale, 0, vstore, 1)
    gsel = p.obj(360, 225, 'sel 0'); p.c(gate, 0, gsel, 0)
    p.c(gsel, 1, vstore, 0)
    attack = p.msg(460, 280, '$1 6, 0.35 220 6')
    p.c(vstore, 0, attack, 0)
    release = p.msg(360, 280, '0 900')
    p.c(gsel, 0, release, 0)
    env = p.obj(360, 310, 'vline~'); p.c(attack, 0, env, 0); p.c(release, 0, env, 0)
    amp = p.obj(10, 430, '*~'); p.c(carrier, 0, amp, 0); p.c(env, 0, amp, 1)
    lop = p.obj(10, 460, 'lop~ 1200'); p.c(amp, 0, lop, 0); p.c(cut, 0, lop, 1)
    p.text(600, 180, 'world beat: a short metallic tick each beat')
    beat = p.obj(600, 200, 'r cw_beat'); bint = p.obj(600, 225, 'i'); bchg = p.obj(600, 250, 'change -1')
    p.c(beat, 0, bint, 0); p.c(bint, 0, bchg, 0)
    tick_m = p.msg(600, 280, '0.25, 0 120'); p.c(bchg, 0, tick_m, 0)
    tick_env = p.obj(600, 310, 'vline~'); p.c(tick_m, 0, tick_env, 0)
    tick_osc = p.obj(720, 310, 'osc~ 2637'); tick_amp = p.obj(600, 340, '*~')
    p.c(tick_osc, 0, tick_amp, 0); p.c(tick_env, 0, tick_amp, 1)
    mix = p.obj(10, 500, '+~'); p.c(lop, 0, mix, 0); p.c(tick_amp, 0, mix, 1)
    gain = p.obj(10, 515, '*~ 0.5'); p.c(mix, 0, gain, 0)
    lim = p.obj(10, 530, 'clip~ -0.9 0.9'); p.c(gain, 0, lim, 0)
    dac = p.obj(10, 560, 'dac~'); p.c(lim, 0, dac, 0); p.c(lim, 0, dac, 1)
    p.text(300, 500, '2 sound to outside: level 0..1 -> s cw_out_level (app links it to TD and Blender)')
    envf = p.obj(300, 530, 'env~ 1024'); p.c(lim, 0, envf, 0)
    lvl = p.obj(300, 555, 'expr max(0, min(1, ($f1 - 45) / 50))'); p.c(envf, 0, lvl, 0)
    lvlf = p.obj(300, 580, 'f'); p.c(lvl, 0, lvlf, 0)
    lvl_out = p.obj(300, 605, 's cw_out_level'); p.c(lvlf, 0, lvl_out, 0)
    return p


if __name__ == '__main__':
    p = build()
    (HERE / 'interplay.fudi').write_text(p.fudi(), encoding='ascii')
    (HERE / 'interplay.pd').write_text(p.pd(), encoding='ascii')
    print('INTERPLAY_PD', len(p.lines), 'boxes', len(p.conns), 'connections')
