#!/usr/bin/env python3
"""ART-TIDEWELL-01 「조수정 — Tidewell」 Pure Data 패치 짓기(정본 = 이 글).

만드는 것(같은 폴더):
  tidewell.fudi — Renat Table 'Pd' 트랙에 그대로 넣는 FUDI 글(obj·msg·connect …;) — 앱 안 Pd(libpd wasm)
  tidewell.pd   — 데스크톱 Pure Data(바닐라 0.56)에서 여는 같은 패치(#N canvas / #X …)

소리 구조(콘셉트 문서 docs/working/ARTWORK_TIDEWELL_20261122.md 2·3절):
  1) 시계: [r cw_beat](월드 타임라인 박) → 마디 위치(1/4박 해상도) → 장 I(1–12)·II(13–32)·III(33–48)·IV(49–64)
  2) 결정 상태: [r cw_area](0..1, Blender 평가 면적을 잇기 map으로 0..1) · [r cw_growth](0..1).
     받은 적이 없으면 월드 시간에서 읽은 기본 곡선(TA·TG)을 쓴다 — 한 번이라도 받으면 받은 값이 이김.
  3) 모달 공명 뱅크 14모드(vcf~): 비정수 배음비(자유 막대 + 판 모드 섞음) · 기본 주파수 = 음표(cw_pitch) × (1+3·면적)^-½
     · 성장값이 배음비를 늘임(R^(1+0.08g)) · 감쇠 T60 = (0.8+3.2·면적)·장 계수·R^-0.55 · 켜진 모드 수가 장·면적을 따라감
  4) 타격(cw_gate·cw_vel): 펄스+노이즈 버스트 → 공명 뱅크
  5) 염수 그래뉼러 6목소리: 물방울(Minnaert식 위로 미끄러지는 사인) + 거품 지글거림(대역 노이즈) — 장마다 밀도·음역·길이
     · 알갱이 일부가 공명 뱅크를 다시 울림(공감 공명)
  6) 동굴 저음 숨(장 III에서 커짐) · 4선 FDN 방(하다마드, 장마다 T60) · 부드러운 한계(tanh 0.72)
  7) 앱으로: [s cw_out_resonance](공명 에너지 dB) · [s cw_out_section](장 번호)
"""
from __future__ import annotations

import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent


def esc(s: str) -> str:
    """상자 글 → Pd 탈출 글($ , ;)"""
    return s.replace('$', '\\$').replace(',', ' \\, ').replace(';', ' \\; ')


class Patch:
    def __init__(self) -> None:
        self.lines: list[str] = []
        self.n = 0
        self.conns: list[tuple[int, int, int, int]] = []

    def _add(self, kind: str, x: int, y: int, text: str) -> int:
        self.lines.append(f'{kind} {x} {y} {text}'.rstrip())
        self.n += 1
        return self.n - 1

    def obj(self, x: int, y: int, text: str) -> int:
        return self._add('obj', x, y, esc(text))

    def msg(self, x: int, y: int, text: str) -> int:
        return self._add('msg', x, y, esc(text))

    def text(self, x: int, y: int, text: str) -> int:
        assert all(c not in text for c in ',;$'), text
        return self._add('text', x, y, text)

    def c(self, a: int, o: int, b: int, i: int = 0) -> None:
        self.conns.append((a, o, b, i))

    def fudi(self) -> str:
        return '\n'.join([f'{l};' for l in self.lines] + [f'connect {a} {o} {b} {i};' for a, o, b, i in self.conns]) + '\n'

    def pd(self) -> str:
        head = '#N canvas 0 50 1800 1000 10;'
        return '\n'.join([head] + [f'#X {l};' for l in self.lines] + [f'#X connect {a} {o} {b} {i};' for a, o, b, i in self.conns]) + '\n'


# ------------------------------------------------------------------ 식(장·곡선)
SEC = 'if($f1<12,1,if($f1<32,2,if($f1<48,3,4)))'            # $f1 = 마디 위치(0부터)
TA = ('if($f1<12,0.03+0.03*$f1/12,if($f1<32,0.06+0.69*pow(($f1-12)/20,1.3),'
      'if($f1<48,0.75-0.4*sin(3.14159*($f1-32)/16),0.75-0.15*($f1-48)/16)))')
TG = ('if($f1<12,0.05,if($f1<32,0.1+0.8*($f1-12)/20,'
      'if($f1<48,0.9-0.6*sin(3.14159*($f1-32)/16),0.9-0.5*($f1-48)/16)))')
# 비정수 배음비 — 자유 막대(1, 2.756, 5.404, 8.933, 13.345)와 원판 모드(1.594, 2.136, 3.501 …)를 섞은 광물성 스펙트럼
MODE_GAIN = 6
RATIOS = [1.0, 1.594, 2.136, 2.756, 3.501, 4.192, 5.404, 6.271, 7.415, 8.933, 10.62, 13.345, 15.81, 18.64]


def sec_pick(v1: float, v2: float, v3: float, v4: float, var: str = '$f1') -> str:
    return f'if({var}==1,{v1},if({var}==2,{v2},if({var}==3,{v3},{v4})))'


LAYERS = {'Gm': (1.6, 1.0, 0.7, 0.9), 'Gg': (0.55, 0.7, 1.0, 0.45), 'Gr': (0.015, 0.0, 0.12, 0.03), 'Wet': (0.35, 0.4, 0.55, 0.62)}


def build(layers: dict | None = None) -> Patch:
    layers = {**LAYERS, **(layers or {})}
    p = Patch()
    RAMPS: dict[int, list[int]] = {900: [], 2500: [], 3000: []}  # 부드러운 값 이동 — 재생 시작 직후 30 ms는 바로 점프(중간 마디부터 재생해도 첫 음이 살아 있게)
    p.text(10, 0, 'TIDEWELL - salt cave resonance - Renat Table Pd track - built by build_tidewell_pd.py')

    # ---------------------------------------------------------- 1) 시계 → 마디 위치 · 장
    p.text(10, 20, 'CLOCK: world beat to bar position and chapter I-IV')
    beat = p.obj(10, 40, 'r cw_beat')
    bq = p.obj(10, 65, 'expr int($f1*4)/16')
    bqc = p.obj(10, 90, 'change -1')  # -1: 0박(마디 1 시작)에서도 첫 값이 나감
    sec_e = p.obj(160, 90, f'expr {SEC}')
    sec_c = p.obj(160, 115, 'change -1')
    sec_s = p.obj(160, 140, 's tw_sec')
    p.c(beat, 0, bq); p.c(bq, 0, bqc); p.c(bqc, 0, sec_e); p.c(sec_e, 0, sec_c); p.c(sec_c, 0, sec_s)
    out_sec = p.obj(260, 140, 's cw_out_section')
    p.c(sec_c, 0, out_sec)

    # ---------------------------------------------------------- 2) 결정 상태(면적·성장) · 음 → 두 결정 목소리(번갈아)
    p.text(400, 20, 'CRYSTAL STATE: cw_area and cw_growth 0..1 - fallback curves from world time until received - notes alternate between 2 crystal voices')
    area = p.obj(400, 40, 'r cw_area'); aclip = p.obj(400, 65, 'clip 0 1'); at = p.obj(400, 90, 't b f b')
    aflag = p.msg(470, 115, '1')
    grow = p.obj(560, 40, 'r cw_growth'); gclip = p.obj(560, 65, 'clip 0 1'); gt = p.obj(560, 90, 't b f b')
    gflag = p.msg(630, 115, '1')
    p.c(area, 0, aclip); p.c(aclip, 0, at); p.c(grow, 0, gclip); p.c(gclip, 0, gt)
    # 목소리 고르기: 음높이가 올 때마다 0↔1 — 그 목소리의 spigot만 열림(음높이·세기 둘 다)
    pitch = p.obj(720, 40, 'r cw_pitch'); ptb = p.obj(720, 65, 't f b')
    vc_f = p.obj(800, 90, 'f'); vc_i = p.obj(800, 115, '+ 1'); vc_m = p.obj(800, 140, 'mod 2'); vc_t = p.obj(800, 165, 't f f')
    vsel = p.obj(800, 190, 'sel 0 1')
    p.c(pitch, 0, ptb); p.c(ptb, 1, vc_f); p.c(vc_f, 0, vc_i); p.c(vc_i, 0, vc_m); p.c(vc_m, 0, vc_t); p.c(vc_t, 1, vc_f, 1); p.c(vc_t, 0, vsel)
    on_msgs = [[p.msg(880, 215, '1'), p.msg(910, 215, '0')], [p.msg(940, 215, '0'), p.msg(970, 215, '1')]]  # [선택][목소리]
    p.c(vsel, 0, on_msgs[0][0]); p.c(vsel, 0, on_msgs[0][1]); p.c(vsel, 1, on_msgs[1][0]); p.c(vsel, 1, on_msgs[1][1])
    vel = p.obj(10, 360, 'r cw_vel'); gate = p.obj(100, 360, 'r cw_gate'); gsel = p.obj(100, 385, 'sel 1')
    vf = p.obj(100, 410, 'f'); vsh = p.obj(100, 435, 'expr pow(max($f1,0.05),1.5)')
    p.c(vel, 0, vf, 1); p.c(gate, 0, gsel); p.c(gsel, 0, vf); p.c(vf, 0, vsh)
    p.text(10, 340, 'STRIKE: note gate + velocity to pulse and noise burst into that voice resonator bus')
    VOICES = 2
    mL = p.obj(1000, 1700 - 830, '*~'); mR = p.obj(1100, 1700 - 830, '*~')  # × Gm(장)
    sym_r = p.obj(1300, 40, 'catch~ tw_ex'); sym_h = p.obj(1300, 65, 'hip~ 25')  # 알갱이·저음 숨이 두 목소리를 같이 울림(공감)
    p.c(sym_r, 0, sym_h)
    # 비정규 수(denormal) 예방: -180 dB 노이즈를 되먹임·공명 입력에 — wasm에는 FTZ가 없다(조용한 꼬리에서 느려질 수 있음 · 예방책. 실제로 걸렸던 멈춤은 [delay 0] 고리였음 — 아래 jt)
    dn = p.obj(1400, 40, 'noise~'); dnm = p.obj(1400, 65, '*~ 1e-09')
    p.c(dn, 0, dnm); p.c(dnm, 0, sym_h)
    sd = sec_pick(1.6, 1.0, 0.55, 2.2, 'S')
    for v in range(VOICES):
        ox = v * 860
        sp_p = p.obj(720 + v * 90, 245, 'spigot'); sp_v = p.obj(100 + v * 90, 460, 'spigot')
        for s_ in range(2):
            p.c(on_msgs[s_][v], 0, sp_p, 1); p.c(on_msgs[s_][v], 0, sp_v, 1)
        p.c(ptb, 0, sp_p); p.c(vsh, 0, sp_v)
        pt = p.obj(720 + v * 90, 270, 't b b b f')  # 새 음: 주파수 줄을 바로 옮김(타격 순간에 미끄러지면 울림이 약해짐) → 그다음 다시 15 ms
        fz = p.msg(720 + v * 90, 290, '0'); f15 = p.msg(760 + v * 90, 290, '15')
        p.c(sp_p, 0, pt); p.c(pt, 2, fz); p.c(pt, 0, f15)
        raw = p.obj(400 + v * 300, 300, 'pack f f f f f f')  # 마디위치 면적in 면적받음 성장in 성장받음 음높이
        if v == 0:
            p.c(at, 2, aflag); p.c(gt, 2, gflag)
        p.c(aflag, 0, raw, 2); p.c(at, 1, raw, 1); p.c(at, 0, raw, 0)
        p.c(gflag, 0, raw, 4); p.c(gt, 1, raw, 3); p.c(gt, 0, raw, 0)
        p.c(pt, 3, raw, 5); p.c(pt, 1, raw, 0); p.c(bqc, 0, raw, 0)
        rt = p.obj(400 + v * 300, 325, 't l l l')
        ea = p.obj(400 + v * 300, 350, f'expr if($f3>0,$f2,{TA})+0*$f6')
        eg = p.obj(400 + v * 300, 375, f'expr if($f5>0,$f4,{TG})+0*$f6')
        un = p.obj(400 + v * 300, 400, 'unpack f f f f f f')
        m = p.obj(400 + v * 300, 425, 'pack f f f f')  # 마디위치 면적 성장 음높이
        p.c(raw, 0, rt); p.c(rt, 2, eg); p.c(eg, 0, m, 2); p.c(rt, 1, ea); p.c(ea, 0, m, 1)
        p.c(rt, 0, un); p.c(un, 5, m, 3); p.c(un, 0, m, 0)
        # 목소리 공통 값 [f0 늘임 T0 켜진모드수] — 모드마다 같은 식을 되풀이하지 않게(패치 글 64,000자 한도)
        mt = p.obj(400 + v * 300, 450, 't l l l l')  # 3번 출구는 e_n·e_tl 둘 다(차가운 입구라 순서 상관없음)
        e_f0 = p.obj(400 + v * 300, 475, 'expr mtof(max($f4,24))*pow(1+3*$f2,-0.5)+0*$f3')
        e_st = p.obj(430 + v * 300, 500, 'expr 1+0.08*$f3')
        e_t0 = p.obj(460 + v * 300, 525, 'expr ' + f'(1.6+5.0*$f2)*{sd}'.replace('S', SEC))
        e_n = p.obj(490 + v * 300, 550, 'expr ' + sec_pick(2, '3+11*$f2', 14, 'max(1,14-0.85*($f1-48))', 'S').replace('S', SEC))
        e_tl = p.obj(520 + v * 300, 565, 'expr ' + sec_pick(0.6, 0.5, 0.4, 0.12, 'S').replace('S', SEC))  # 감쇠 기울기: IV는 굳은 결정 — 높은 모드도 오래(유리 같은 울림)
        e_top = p.obj(560 + v * 300, 545, 'expr $f1>=48')  # IV 침전: 모드가 '아래부터' 하나씩 빠짐 — 마지막에는 가장 높은 결정 반짝임만 남음
        vp = p.obj(400 + v * 300, 580, 'pack f f f f f f')
        p.c(mt, 3, e_tl); p.c(e_tl, 0, vp, 4); p.c(mt, 3, e_top); p.c(e_top, 0, vp, 5)
        p.c(m, 0, mt); p.c(mt, 3, e_n); p.c(e_n, 0, vp, 3); p.c(mt, 2, e_t0); p.c(e_t0, 0, vp, 2); p.c(mt, 1, e_st); p.c(e_st, 0, vp, 1); p.c(mt, 0, e_f0); p.c(e_f0, 0, vp)
        # 타격(이 목소리)
        vt = p.obj(100 + v * 90, 485, 't f f')
        venv = p.msg(100 + v * 90, 510, '$1 0.3, 0 4 0.3'); vl = p.obj(100 + v * 90, 535, 'vline~')
        bright = p.obj(100 + v * 90, 560, 'expr 1800+9000*$f1')
        nz = p.obj(100 + v * 90, 585, 'noise~'); nzm = p.obj(100 + v * 90, 610, '*~'); nzl = p.obj(100 + v * 90, 635, 'lop~ 5000')
        click = p.obj(150 + v * 90, 610, '*~ 0.6')
        exs = p.obj(100 + v * 90, 660, '+~'); p.c(dnm, 0, exs); exh = p.obj(100 + v * 90, 685, 'hip~ 25')
        p.c(sp_v, 0, vt); p.c(vt, 1, bright); p.c(bright, 0, nzl, 1); p.c(vt, 0, venv); p.c(venv, 0, vl)
        p.c(nz, 0, nzm); p.c(vl, 0, nzm, 1); p.c(nzm, 0, nzl); p.c(nzl, 0, exs); p.c(vl, 0, click); p.c(click, 0, exs)
        p.c(exs, 0, exh)
        # 모달 공명 뱅크(이 목소리) 14모드
        p.text(1000 + ox, 20, f'MODAL BANK voice {v}: 14 inharmonic crystal modes - freq from pitch and area - stretch from growth - decay from area and chapter')
        for i, R in enumerate(RATIOS):
            x = 1000 + ox + (i % 7) * 120
            y = 60 + (i // 7) * 300
            F = f'min($f1*pow({R},$f2),17000)'
            T = f'$f3*pow({R},-$f5)'
            fe = p.obj(x, y, f'expr {F}+0*$f6')
            qe = p.obj(x, y + 25, f'expr min(3.14159*{F}*{T}/6.91,3000)+0*$f6')
            ge = p.obj(x, y + 50, f'expr ((1-$f6)*max(0,min(1,$f4-{i}))+$f6*max(0,min(1,$f4-{13 - i})))*{MODE_GAIN}*pow({R},-0.7*$f5)*($f1*pow({R},$f2)<16000)*{T}')
            fp = p.obj(x, y + 80, 'pack f 15'); p.c(fz, 0, fp, 1); p.c(f15, 0, fp, 1); fl = p.obj(x, y + 105, 'line~')
            gp = p.obj(x, y + 130, 'pack f 0'); RAMPS[900].append(gp); gl = p.obj(x, y + 155, 'line~')
            vc = p.obj(x, y + 180, 'vcf~')
            ga = p.obj(x, y + 205, '*~')
            pan = (0.2 + 0.6 * i / 13) * (1 if (i + v) % 2 else -1)
            th = (pan + 1) * math.pi / 4
            pl = p.obj(x, y + 230, f'*~ {math.cos(th):.4f}'); pr = p.obj(x + 55, y + 230, f'*~ {math.sin(th):.4f}')
            p.c(vp, 0, fe); p.c(vp, 0, qe); p.c(vp, 0, ge)
            p.c(fe, 0, fp); p.c(fp, 0, fl); p.c(fl, 0, vc, 1); p.c(qe, 0, vc, 2)
            p.c(exh, 0, vc); p.c(sym_h, 0, vc)
            p.c(ge, 0, gp); p.c(gp, 0, gl); p.c(vc, 0, ga); p.c(gl, 0, ga, 1)
            p.c(ga, 0, pl); p.c(ga, 0, pr); p.c(pl, 0, mL); p.c(pr, 0, mR)
    renv_sum = p.obj(1200, 1700 - 830, '+~'); renv = p.obj(1200, 1725 - 830, 'env~ 4096'); rch = p.obj(1200, 1750 - 830, 'change')
    rsend = p.obj(1200, 1775 - 830, 's cw_out_resonance')
    p.c(mL, 0, renv_sum); p.c(mR, 0, renv_sum, 1); p.c(renv_sum, 0, renv); p.c(renv, 0, rch); p.c(rch, 0, rsend)

    # ---------------------------------------------------------- 장별 층 이득
    p.text(10, 640, 'CHAPTER LAYERS: modal / grains / rumble / room wet and room T60 per chapter')
    rs = p.obj(10, 660, 'r tw_sec')
    gains = {}
    for j, (name, vals) in enumerate(layers.items()):
        x = 10 + j * 120
        e = p.obj(x, 690, f'expr {sec_pick(*vals)}'); pk = p.obj(x, 715, 'pack f 0'); RAMPS[2500].append(pk); ln = p.obj(x, 740, 'line~')
        p.c(rs, 0, e); p.c(e, 0, pk); p.c(pk, 0, ln)
        gains[name] = ln
    p.c(gains['Gm'], 0, mL, 1); p.c(gains['Gm'], 0, mR, 1)

    # ---------------------------------------------------------- 5) 염수 그래뉼러
    p.text(10, 900, 'BRINE GRANULAR: 6 voices - rising bubble sines plus band noise fizz - density and register per chapter')
    rs2 = p.obj(10, 920, 'r tw_sec'); st = p.obj(10, 945, 't b f')
    gint = p.obj(90, 970, f'expr {sec_pick(900, 230, 26, 640)}')
    play = p.obj(250, 920, 'r cw_play'); pch = p.obj(250, 945, 'change'); psel = p.obj(250, 970, 'sel 0 1'); pstop = p.msg(250, 995, 'stop')
    dly = p.obj(10, 1020, 'delay 10'); dt = p.obj(10, 1045, 't b b')
    rj = p.obj(10, 1070, 'random 1000'); jt = p.obj(10, 1095, 'expr max(8,$f2*(0.25+1.5*$f1/1000))')  # 하한 8 ms: 간격 0이면 [delay 0]이 같은 논리 시각에 끝없이 돔(실제로 걸렸던 멈춤)
    p.c(rs2, 0, st); p.c(st, 1, gint); p.c(gint, 0, jt, 1); p.c(st, 0, dly)
    p.c(play, 0, pch); p.c(pch, 0, psel); p.c(psel, 0, pstop); p.c(pstop, 0, dly); p.c(psel, 1, dly)
    p.c(dly, 0, dt); p.c(dt, 0, rj); p.c(rj, 0, jt); p.c(jt, 0, dly)
    gen = p.obj(150, 1070, 't b b b b b b')
    p.c(dt, 1, gen)
    gpk = p.obj(150, 1150, 'pack f f f f f f f')
    for k in range(5):
        r = p.obj(230 + k * 80, 1100, 'random 1000')
        p.c(gen, 5 - k, r); p.c(r, 0, gpk, k + 1)
    cnt = p.obj(150, 1100, 'f'); inc = p.obj(150, 1125, '+ 1'); md = p.obj(190, 1125, 'mod 6')
    p.c(gen, 0, cnt); p.c(cnt, 0, inc); p.c(inc, 0, md); p.c(md, 0, cnt, 1); p.c(cnt, 0, gpk)
    rs3 = p.obj(650, 1100, 'r tw_sec'); p.c(rs3, 0, gpk, 6)
    gs = p.obj(150, 1175, 's tw_g'); p.c(gpk, 0, gs)

    gL = p.obj(10, 1800, '*~'); gR = p.obj(110, 1800, '*~')  # × Gg
    p.c(gains['Gg'], 0, gL, 1); p.c(gains['Gg'], 0, gR, 1)
    sym = p.obj(210, 1800, '*~ 0.18'); symt = p.obj(210, 1825, 'throw~ tw_ex')
    p.c(sym, 0, symt)
    # 알갱이 값(u1..u5 0..999, 장): 주파수·끝 주파수·길이·세기·지글거림·좌우
    lo, hi = sec_pick(420, 700, 900, 650, '$f6'), sec_pick(1500, 2600, 5200, 3400, '$f6')  # IV: 염수가 마르며 굳는 결정의 가는 바스락거림(높고 드묾)
    durx = sec_pick(40, 30, 18, 22, '$f6')
    fizz = sec_pick(0.05, 0.2, 0.5, 0.45, '$f6')
    for v in range(6):
        x = 10 + v * 170; y = 1220
        rg = p.obj(x, y, 'r tw_g'); ro = p.obj(x, y + 25, f'route {v}')
        tt = p.obj(x, y + 50, 't l l l l l l l')
        ef = p.obj(x, y + 80, f'expr ({lo})+(({hi})-({lo}))*pow($f1/1000,2)+0*$f6')
        efe = p.obj(x + 20, y + 105, f'expr (({lo})+(({hi})-({lo}))*pow($f1/1000,2))*(1.15+0.9*$f5/1000)')
        ed = p.obj(x + 40, y + 130, f'expr 4+({durx})*pow($f2/1000,2)+0*$f6')
        ea2 = p.obj(x + 60, y + 155, 'expr sqrt(0.25+0.75*$f3/1000)*0.5+0*$f6')
        ez = p.obj(x + 80, y + 180, f'expr ({fizz})*$f5/1000*0.6')
        epl = p.obj(x + 100, y + 205, 'expr cos($f4/1000*1.5708)+0*$f6')
        epr = p.obj(x + 120, y + 230, 'expr sin($f4/1000*1.5708)+0*$f6')
        p.c(rg, 0, ro); p.c(ro, 0, tt)
        fpk = p.obj(x, y + 260, 'pack f f f'); fmsg = p.msg(x, y + 285, '$1, $2 $3'); fvl = p.obj(x, y + 310, 'vline~')
        apk = p.obj(x + 80, y + 260, 'pack f f'); amsg = p.msg(x + 80, y + 285, '$1 1.5, 0 $2 1.5'); avl = p.obj(x + 80, y + 310, 'vline~')
        p.c(tt, 6, epl); p.c(tt, 5, epr); p.c(tt, 4, ez); p.c(tt, 3, ed); p.c(tt, 2, efe); p.c(tt, 1, ea2); p.c(tt, 0, ef)
        p.c(ed, 0, fpk, 2); p.c(ed, 0, apk, 1); p.c(efe, 0, fpk, 1); p.c(ea2, 0, apk); p.c(ef, 0, fpk)
        p.c(fpk, 0, fmsg); p.c(fmsg, 0, fvl); p.c(apk, 0, amsg); p.c(amsg, 0, avl)
        osc = p.obj(x, y + 340, 'osc~'); sq = p.obj(x + 80, y + 340, '*~'); bub = p.obj(x, y + 365, '*~')
        p.c(fvl, 0, osc); p.c(avl, 0, sq); p.c(avl, 0, sq, 1); p.c(osc, 0, bub); p.c(sq, 0, bub, 1)
        nzv = p.obj(x + 120, y + 340, 'noise~'); f3 = p.obj(x + 120, y + 365, '*~ 2.7'); f3c = p.obj(x + 120, y + 380, 'clip~ 60 15000'); fv = p.obj(x + 80, y + 390, 'vcf~ 9')
        fe2 = p.obj(x + 80, y + 415, '*~'); fza = p.obj(x + 80, y + 440, '*~')
        p.c(fvl, 0, f3); p.c(nzv, 0, fv); p.c(f3, 0, f3c); p.c(f3c, 0, fv, 1); p.c(fv, 0, fe2); p.c(sq, 0, fe2, 1); p.c(fe2, 0, fza); p.c(ez, 0, fza, 1)
        vsum = p.obj(x, y + 470, '+~'); vl_ = p.obj(x, y + 495, '*~'); vr_ = p.obj(x + 50, y + 495, '*~')
        p.c(bub, 0, vsum); p.c(fza, 0, vsum, 1); p.c(vsum, 0, vl_); p.c(vsum, 0, vr_); p.c(epl, 0, vl_, 1); p.c(epr, 0, vr_, 1)
        p.c(vl_, 0, gL); p.c(vr_, 0, gR); p.c(vsum, 0, sym)

    # ---------------------------------------------------------- 6) 동굴 저음 숨
    p.text(1000, 900, 'CAVE BREATH: double lowpassed noise - grows in chapter III - also excites the low modes')
    rn = p.obj(1000, 920, 'noise~'); rl1 = p.obj(1000, 945, 'lop~ 70'); rl2 = p.obj(1000, 970, 'lop~ 70'); rg_ = p.obj(1000, 995, '*~')
    rb = p.obj(1000, 1020, '*~ 6'); rex = p.obj(1100, 1020, '*~ 0.15'); rext = p.obj(1100, 1045, 'throw~ tw_ex')
    p.c(rn, 0, rl1); p.c(rl1, 0, rl2); p.c(rl2, 0, rg_); p.c(gains['Gr'], 0, rg_, 1); p.c(rg_, 0, rb); p.c(rg_, 0, rex); p.c(rex, 0, rext)

    # ---------------------------------------------------------- 6) 4선 FDN 방
    p.text(1000, 1100, 'ROOM: 8-line FDN - Hadamard 8x8 butterfly - T60 per chapter - damping in loop')
    dryL = p.obj(1000, 1130, '+~'); dryR = p.obj(1100, 1130, '+~')
    p.c(mL, 0, dryL); p.c(gL, 0, dryL); p.c(rb, 0, dryL)
    p.c(mR, 0, dryR); p.c(gR, 0, dryR); p.c(rb, 0, dryR)
    lens = [29.7, 37.1, 43.9, 53.3, 61.1, 71.9, 83.3, 97.1]
    rs4 = p.obj(1300, 1130, 'r tw_sec')
    reads, fbs = [], []
    for k, L in enumerate(lens):
        x = 1000 + k * 110
        e = p.obj(x, 1160, f'expr pow(10,-3*{L}/1000/({sec_pick(3.4, 3.8, 5.8, 7.5)}))*0.35355')
        pk = p.obj(x, 1185, 'pack f 0'); RAMPS[3000].append(pk); ln = p.obj(x, 1210, 'line~')
        sg = p.obj(x, 1235, f'sig~ {L}'); rd = p.obj(x, 1260, f'delread4~ tw_d{k}'); dp = p.obj(x, 1285, 'lop~ 5200'); fb = p.obj(x, 1310, '*~')
        p.c(rs4, 0, e); p.c(e, 0, pk); p.c(pk, 0, ln); p.c(sg, 0, rd); p.c(rd, 0, dp); p.c(dp, 0, fb); p.c(ln, 0, fb, 1)
        reads.append(rd); fbs.append(fb)
    # 하다마드 8×8 = H2⊗H2⊗H2 나비 3단(정규화 1/√8은 선 이득식에) — 직교 행렬이라 에너지 보존(감쇠는 선 이득만)
    cur = list(fbs)
    for st, span in enumerate([1, 2, 4]):
        nxt = [0] * 8
        for i in range(8):
            if i & span:
                continue
            j = i | span
            sp = p.obj(1000 + i * 110, 1340 + st * 30, '+~'); sm = p.obj(1000 + j * 110, 1340 + st * 30, '-~')
            p.c(cur[i], 0, sp); p.c(cur[j], 0, sp, 1); p.c(cur[i], 0, sm); p.c(cur[j], 0, sm, 1)
            nxt[i], nxt[j] = sp, sm
        cur = nxt
    for k in range(8):
        w = p.obj(1000 + k * 110, 1440, f'delwrite~ tw_d{k} 200')
        p.c(dnm, 0, w)
        p.c(cur[k], 0, w); p.c(dryL if k % 2 == 0 else dryR, 0, w)
    wL = p.obj(1000, 1470, '*~ 0.5'); wR = p.obj(1100, 1470, '*~ 0.5')
    for k in range(8):
        p.c(reads[k], 0, wL if k % 2 == 0 else wR)
    wLg = p.obj(1000, 1495, '*~'); wRg = p.obj(1100, 1495, '*~')
    p.c(wL, 0, wLg); p.c(wR, 0, wRg); p.c(gains['Wet'], 0, wLg, 1); p.c(gains['Wet'], 0, wRg, 1)

    # ---------------------------------------------------------- 출력
    p.text(1000, 1530, 'OUT: dry + room - play gate - soft limit tanh - dac~')
    oL = p.obj(1000, 1550, '+~'); oR = p.obj(1100, 1550, '+~')
    p.c(dryL, 0, oL); p.c(wLg, 0, oL); p.c(dryR, 0, oR); p.c(wRg, 0, oR)
    pg = p.obj(1300, 1550, 'r cw_play'); pgc = p.obj(1300, 1575, 'change'); pgs = p.obj(1300, 1590, 'sel 0 1'); pg0 = p.msg(1300, 1610, '0 1500'); pg1 = p.msg(1370, 1610, '1 10'); pgl = p.obj(1300, 1635, 'line~')
    p.c(pg, 0, pgc); p.c(pgc, 0, pgs); p.c(pgs, 0, pg0); p.c(pgs, 1, pg1); p.c(pg0, 0, pgl); p.c(pg1, 0, pgl)
    gLm = p.obj(1000, 1650, '*~'); gRm = p.obj(1100, 1650, '*~'); tL = p.obj(1000, 1665, '*~ 2.5'); tR = p.obj(1100, 1665, '*~ 2.5')
    p.c(oL, 0, gLm); p.c(oR, 0, gRm); p.c(pgl, 0, gLm, 1); p.c(pgl, 0, gRm, 1)
    hL = p.obj(1000, 1672, 'hip~ 32'); hR = p.obj(1100, 1672, 'hip~ 32')
    sL = p.obj(1000, 1690, 'expr~ 0.72*tanh($v1/0.72)'); sR = p.obj(1100, 1710, 'expr~ 0.72*tanh($v1/0.72)')
    dac = p.obj(1000, 1740, 'dac~')
    p.text(1300, 1680, 'RESET: on play start all smoothing ramps jump for 30 ms then glide')
    rp = p.obj(1300, 1700, 'r cw_play'); rpc = p.obj(1300, 1725, 'change'); rps = p.obj(1300, 1750, 'sel 1'); rpt = p.obj(1300, 1775, 't b b')
    z = p.msg(1400, 1800, '0'); dl = p.obj(1300, 1800, 'delay 30')
    p.c(rp, 0, rpc); p.c(rpc, 0, rps); p.c(rps, 0, rpt); p.c(rpt, 1, z); p.c(rpt, 0, dl)
    for k, (ms_, packs) in enumerate(RAMPS.items()):
        mm = p.msg(1300 + k * 60, 1825, str(ms_))
        p.c(dl, 0, mm)
        for pk in packs:
            p.c(z, 0, pk, 1); p.c(mm, 0, pk, 1)
    p.c(gLm, 0, tL); p.c(gRm, 0, tR); p.c(tL, 0, hL); p.c(tR, 0, hR); p.c(hL, 0, sL); p.c(hR, 0, sR); p.c(sL, 0, dac); p.c(sR, 0, dac, 1)
    return p


def main() -> None:
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--set', action='append', default=[], help='층 이득 바꿔 짓기(시험·청취용): Gm=0,0,0,0')
    ap.add_argument('--out', default='', help='--set을 쓸 때 FUDI만 이 경로에(정본 파일은 안 건드림)')
    a = ap.parse_args()
    over = {k: tuple(float(v) for v in vs.split(',')) for k, vs in (x.split('=') for x in a.set)}
    p = build(over)
    if a.out:
        pathlib.Path(a.out).write_text(p.fudi(), encoding='ascii')
    else:
        (HERE / 'tidewell.fudi').write_text(p.fudi(), encoding='ascii')
        (HERE / 'tidewell.pd').write_text(p.pd(), encoding='ascii')
    print(f'objects {p.n} · connections {len(p.conns)} · fudi {len(p.fudi())} chars')


if __name__ == '__main__':
    main()
