#!/usr/bin/env python3
"""ART-TIDEWELL-01 Max 패치 짓기(정본 = 이 글 · 결과 = tidewell_fdn.maxpat, Max 9 JSON).

소리: FM 금속 배음 4목소리(비정수 변조비 √2·e·π·φ) → 8선 피드백 지연망(FDN, 하우스홀더 행렬 H = I − (2/8)·11ᵀ) 잔향.
받는 것(앱이 이미 보내는 길 — 데스크톱 SEQ_PORTS.max / MAX_SIGNAL_PORT = 7405, OSC):
  /cw/world/beat · /cw/world/playing      월드 타임라인(WORLD-TIME-01) → 장 I–IV(마디 1/13/33/49)
  /cw/seq/tw_drip  <음높이 세기0..127>     시퀀서 출력(SEQ-OUT-01 what=note, 물방울 틱 트랙 음 · 끔 = 세기 0) → FM 타격
  /cw/seq/tw_strike <음높이 세기>          시퀀서 출력(Pd 결정 공명 트랙 음) → 낮은 FM 타격
  /cw/sound  (0..20)                       앱 소리 엔진의 FM 지수 신호 → FM 지수·잔향 크기
  /cw/surface (0..4)                       3D 형태 표면 출렁임(형태 → 소리 고리 4) → 잔향 T60·감쇠
장마다: FM 지수(I 1.5 · II 3.5 · III 7 · IV 2), 잔향 T60(I 3.4 · II 3.8 · III 5.8 · IV 7.5 s), 잔향 섞기.
같은 FDN을 numpy로 돌린 시험: integrations/tests/test_tidewell_sound.py(RT60 측정).
이 VM에는 Max가 없다 → 구조(JSON·물체·선·입출구 번호) 시험만. 실제 Max에서 연 적 없음(미검증 PC).
"""
from __future__ import annotations

import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent

# FDN 설계 값(시험이 같은 값을 읽음)
FDN_LENGTHS_MS = [31.7, 37.9, 44.3, 53.9, 61.7, 71.3, 83.9, 97.3]
T60_BY_CHAPTER = [3.4, 3.8, 5.8, 7.5]
FM_INDEX_BY_CHAPTER = [1.5, 3.5, 7.0, 2.0]
WET_BY_CHAPTER = [0.35, 0.45, 0.6, 0.65]
FM_RATIOS = [1.41421, 2.71828, 3.14159, 1.61803]
DAMP_HZ = 5500

# 물체 이름 → (입구 수, 출구 종류) — Max 9 기본 물체. 인자에 따라 바뀌는 것은 함수에서 셈
FIXED = {
    'udpreceive': (1, ['']), 'unpack': None, 'mtof': (1, ['']), 'i': (2, ['int']), 'f': (2, ['float']), '+': (2, ['int']), '%': (2, ['int']),
    'cycle~': (2, ['signal']), '*~': (2, ['signal']), '+~': (2, ['signal']), '-~': (2, ['signal']), 'sig~': (1, ['signal']),
    'line~': (2, ['signal', 'bang']), 'tapin~': (1, ['tapconnect']), 'tapout~': (1, ['signal']), 'onepole~': (2, ['signal']),
    'tanh~': (1, ['signal']), '/': (2, ['float']), '>': (2, ['int']), 'gate': (2, ['']), 'dac~': (2, []), 'change': (1, ['', 'int', 'int']), 'loadbang': (1, ['bang']), 's': (1, []), 'r': (0, ['']),
}


class MaxPatch:
    def __init__(self) -> None:
        self.boxes: list[dict] = []
        self.lines: list[dict] = []

    def _box(self, maxclass: str, text: str, nin: int, outs: list[str], x: float, y: float, w: float = 0) -> str:
        bid = f'obj-{len(self.boxes) + 1}'
        b = {'id': bid, 'maxclass': maxclass, 'numinlets': nin, 'numoutlets': len(outs), 'patching_rect': [x, y, w or max(40.0, 7.0 * len(text) + 12), 22.0]}
        if outs:
            b['outlettype'] = outs
        if text:
            b['text'] = text
        self.boxes.append({'box': b})
        return bid

    def obj(self, text: str, x: float, y: float) -> str:
        head, *args = text.split()
        if head == 'route':
            nin, outs = 2, [''] * (len(args) + 1)
        elif head in ('t', 'trigger'):
            nin, outs = 1, [{'b': 'bang', 'f': 'float', 'i': 'int', 'l': ''}.get(a, '') for a in args]
        elif head == 'unpack':
            nin, outs = 1, ['float' if '.' in a or a == 'f' else 'int' for a in args]
        elif head == 'pack':
            nin, outs = len(args), ['']
        elif head == 'expr':
            body = ' '.join(args)
            text = 'expr ' + body.replace('\\,', ',').replace(',', '\\,')  # Max 파일 글: expr 안 쉼표는 \,
            nin = max([int(c) for c in __import__('re').findall(r'\$[fi](\d+)', body)] or [1])
            outs = ['']
        elif head == 'clip~':
            nin, outs = 3, ['signal']
        else:
            nin, outs = FIXED[head]
        return self._box('newobj', text, nin, outs, x, y)

    def msg(self, text: str, x: float, y: float) -> str:
        return self._box('message', text, 2, [''], x, y)

    def comment(self, text: str, x: float, y: float, w: float = 520) -> str:
        return self._box('comment', text, 1, [], x, y, w)

    def num(self, x: float, y: float) -> str:
        return self._box('flonum', '', 1, ['', 'bang'], x, y, 60)

    def c(self, a: str, o: int, b: str, i: int = 0) -> None:
        self.lines.append({'patchline': {'source': [a, o], 'destination': [b, i]}})

    def json(self) -> dict:
        return {'patcher': {'fileversion': 1, 'appversion': {'major': 9, 'minor': 0, 'revision': 0, 'architecture': 'x64', 'modernui': 1},
                            'classnamespace': 'box', 'rect': [40.0, 60.0, 1500.0, 900.0], 'openinpresentation': 0, 'default_fontsize': 12.0,
                            'boxes': self.boxes, 'lines': self.lines}}


def chap_pick(vals: list[float], var: str = '$f1') -> str:
    """Max expr에는 if가 없음 → (s==k)*v 합"""
    return '+'.join(f'({var}=={k + 1})*{v}' for k, v in enumerate(vals))


def build() -> MaxPatch:
    p = MaxPatch()
    p.comment('TIDEWELL / Max - FM metallic partials + 8-line FDN (Householder). Built by build_tidewell_maxpat.py. Listens on UDP 7405 (Renat Table world clock, sequencer outs, signals). Turn audio on in Max.', 20, 10, 900)
    udp = p.obj('udpreceive 7405', 20, 50)
    rt = p.obj('route /cw/world/beat /cw/world/playing /cw/seq/tw_drip /cw/seq/tw_strike /cw/sound /cw/surface', 20, 90)
    p.c(udp, 0, rt)
    # 다른 패치가 이미 7405를 쓰면(앱의 Max MCP 다리) 거기서 [s tidewell_in]으로 넘겨도 같은 길
    rin = p.obj('r tidewell_in', 700, 50); p.c(rin, 0, rt)

    # ------------------------------------------------ 장
    p.comment('chapter from world beat: bars 1/13/33/49', 20, 130)
    bar = p.obj('expr int($f1/4)', 20, 160); p.c(rt, 0, bar)
    chap = p.obj('expr ($f1>=12)+($f1>=32)+($f1>=48)+1', 20, 190); p.c(bar, 0, chap)
    chc = p.obj('change', 20, 220); p.c(chap, 0, chc)
    chs = p.obj('s tw_chapter', 20, 250); p.c(chc, 0, chs)
    chn = p.num(120, 250); p.c(chc, 0, chn)

    # ------------------------------------------------ 연속 값(소리·표면) — 0..1로
    snd = p.obj('expr $f1/20.', 300, 160); p.c(rt, 4, snd); p.c(snd, 0, p.obj('s tw_sound', 300, 190))
    srf = p.obj('expr $f1/4.', 450, 160); p.c(rt, 5, srf); p.c(srf, 0, p.obj('s tw_surface', 450, 190))

    # ------------------------------------------------ FM 지수(장 × 소리)
    rch = p.obj('r tw_chapter', 600, 160); rsn = p.obj('r tw_sound', 720, 160)
    idx = p.obj(f'expr ({chap_pick(FM_INDEX_BY_CHAPTER)})*(0.5+$f2)', 600, 200)
    p.c(rch, 0, idx); p.c(rsn, 0, idx, 1)
    p.c(idx, 0, p.obj('s tw_index', 600, 230))

    # ------------------------------------------------ FM 목소리 4개(타격: 음높이·세기)
    p.comment('FM voices: drip notes high and bright / strike notes low and long - inharmonic modulator ratios sqrt2 e pi phi', 20, 300, 900)
    vsum = p.obj('+~', 20, 760)
    for src, (outlet, octave, decay) in enumerate([(2, 0, 900), (3, -12, 2600)]):
        x0 = 20 + src * 700
        # 시퀀서 출력 'note' = [음높이 세기 0..127] · 끔은 세기 0 → 켬만 통과(gate) — 세기는 0..1로
        up = p.obj('unpack f f', x0, 330); p.c(rt, outlet, up)
        vn = p.obj('/ 127.', x0 + 120, 330); vt = p.obj('t f f', x0 + 120, 345); vpos = p.obj('> 0.', x0 + 200, 345)
        gt = p.obj('gate 1', x0, 345)
        p.c(up, 1, vn); p.c(vn, 0, vt); p.c(vt, 0, vpos); p.c(vpos, 0, gt, 0); p.c(up, 0, gt, 1)
        cnt = p.obj('i', x0 + 120, 360); inc = p.obj('+ 1', x0 + 120, 390); md = p.obj('% 2', x0 + 170, 390)
        tr = p.obj('t b f', x0, 360)
        pk = p.obj('pack 0 0. 0.', x0, 420)
        p.c(vt, 1, pk, 2); p.c(gt, 0, tr); p.c(tr, 1, pk, 1); p.c(tr, 0, cnt)
        p.c(cnt, 0, inc); p.c(inc, 0, md); p.c(md, 0, cnt, 1); p.c(cnt, 0, pk, 0)
        ro = p.obj('route 0 1', x0, 450); p.c(pk, 0, ro)
        for v in range(2):
            x = x0 + v * 340
            ratio = FM_RATIOS[src * 2 + v]
            u = p.obj('unpack f f', x, 480); p.c(ro, v, u)
            tp = p.obj('t f f', x + 120, 510); p.c(u, 1, tp)  # 세기(0..1)
            mt = p.obj(f'expr 440.*pow(2.,($f1{octave:+d}-69.)/12.)', x, 510); p.c(u, 0, mt)
            ft = p.obj('t f f f', x, 540); p.c(mt, 0, ft)
            fs = p.obj('sig~', x, 570); p.c(ft, 2, fs)
            mf = p.obj(f'*~ {ratio}', x + 60, 600); p.c(fs, 0, mf)
            mo = p.obj('cycle~', x + 60, 630); p.c(mf, 0, mo)
            # 지수 엔벨로프 × (지수 × f) — 금속 배음이 빠르게 사라지고 몸통이 남음
            ie = p.msg(f'1 2 0 {int(decay * 0.45)}', x + 160, 570); il = p.obj('line~', x + 160, 600)
            p.c(ft, 0, ie); p.c(ie, 0, il)
            ix = p.obj('r tw_index', x + 240, 570); ixf = p.obj('expr $f1*$f2', x + 240, 600)
            p.c(ix, 0, ixf, 1); p.c(ft, 1, ixf, 0)  # 주파수(뜨거운 입구) × 지금 지수
            ia = p.obj('*~', x + 160, 630); p.c(il, 0, ia); p.c(ixf, 0, ia, 1)
            dm = p.obj('*~', x + 60, 660); p.c(mo, 0, dm); p.c(ia, 0, dm, 1)
            cf = p.obj('+~', x, 690); p.c(fs, 0, cf); p.c(dm, 0, cf, 1)
            ca = p.obj('cycle~', x, 720); p.c(cf, 0, ca)
            ae = p.msg(f'1 3 0 {decay}', x + 120, 660); al = p.obj('line~', x + 120, 690)
            p.c(tp, 0, ae); p.c(ae, 0, al)
            vg = p.obj('*~', x + 120, 720); p.c(tp, 1, vg, 1); p.c(al, 0, vg)
            vo = p.obj('*~', x, 750); p.c(ca, 0, vo); p.c(vg, 0, vo, 1)
            p.c(vo, 0, vsum)

    # ------------------------------------------------ FDN 8선 · 하우스홀더
    p.comment('FDN: 8 delay lines (ms ' + ' '.join(str(x) for x in FDN_LENGTHS_MS) + ') - Householder feedback y = x - 0.25*sum(x) - gain per line from T60 = chapter x (0.6 + 0.8 surface) - onepole damping', 20, 800, 1200)
    inmono = p.obj('*~ 0.35', 20, 830); p.c(vsum, 0, inmono)
    rch2 = p.obj('r tw_chapter', 900, 830); rsf = p.obj('r tw_surface', 1020, 830)
    t60 = p.obj(f'expr ({chap_pick(T60_BY_CHAPTER)})*(0.6+0.8*$f2)', 900, 860)
    p.c(rch2, 0, t60); p.c(rsf, 0, t60, 1)
    t60t = p.obj('t f ' + ' '.join(['f'] * 7), 900, 890); p.c(t60, 0, t60t)
    ys = []
    taps = []
    for k, L in enumerate(FDN_LENGTHS_MS):
        x = 20 + k * 150
        ti = p.obj('tapin~ 400', x, 950); to = p.obj(f'tapout~ {L}', x, 980); p.c(ti, 0, to)
        dp = p.obj(f'onepole~ {DAMP_HZ}', x, 1010); p.c(to, 0, dp)
        ge = p.obj(f'expr pow(10.,-3.*{L}/1000./$f1)', x + 60, 890 + 0); p.c(t60t, k, ge)
        gp = p.obj('pack 0. 3000', x + 60, 920); p.c(ge, 0, gp)
        gl = p.obj('line~', x + 60, 1040); p.c(gp, 0, gl)
        y = p.obj('*~', x, 1070); p.c(dp, 0, y); p.c(gl, 0, y, 1)
        ys.append(y); taps.append(ti)
    # 합 → × 2/8
    sm = ys[0]
    for k in range(1, 8):
        a = p.obj('+~', 20 + k * 150, 1100); p.c(sm, 0, a); p.c(ys[k], 0, a, 1); sm = a
    sc = p.obj('*~ 0.25', 20, 1130); p.c(sm, 0, sc)
    for k in range(8):
        fb = p.obj('-~', 20 + k * 150, 1160); p.c(ys[k], 0, fb); p.c(sc, 0, fb, 1)
        sign = 1 if k % 2 == 0 else -1  # 입력은 선마다 부호를 바꿔 넣음(밀도)
        inj = p.obj(f'*~ {sign}', 80 + k * 150, 1160); p.c(inmono, 0, inj)
        add = p.obj('+~', 20 + k * 150, 1190); p.c(fb, 0, add); p.c(inj, 0, add, 1)
        p.c(add, 0, taps[k])
    wl = p.obj('+~', 20, 1230); wr = p.obj('+~', 200, 1230)
    for k in range(8):
        p.c(ys[k], 0, wl if k % 2 == 0 else wr)
    # ------------------------------------------------ 섞기 · 출력
    rch3 = p.obj('r tw_chapter', 400, 1230)
    wet = p.obj(f'expr {chap_pick(WET_BY_CHAPTER)}', 400, 1260); p.c(rch3, 0, wet)
    wp = p.obj('pack 0. 2500', 400, 1290); p.c(wet, 0, wp); wln = p.obj('line~', 400, 1320); p.c(wp, 0, wln)
    wlg = p.obj('*~', 20, 1290); wrg = p.obj('*~', 200, 1290)
    p.c(wl, 0, wlg); p.c(wr, 0, wrg); p.c(wln, 0, wlg, 1); p.c(wln, 0, wrg, 1)
    ol = p.obj('+~', 20, 1350); orr = p.obj('+~', 200, 1350)
    p.c(vsum, 0, ol); p.c(wlg, 0, ol, 1); p.c(vsum, 0, orr); p.c(wrg, 0, orr, 1)
    pl = p.obj('r tw_play', 600, 1320)
    p.c(rt, 1, p.obj('s tw_play', 300, 250))
    pgp = p.obj('pack 0. 1500', 600, 1350); p.c(pl, 0, pgp); pgl = p.obj('line~', 600, 1380); p.c(pgp, 0, pgl)
    ml = p.obj('*~', 20, 1380); mr = p.obj('*~', 200, 1380); p.c(ol, 0, ml); p.c(orr, 0, mr); p.c(pgl, 0, ml, 1); p.c(pgl, 0, mr, 1)
    tl = p.obj('tanh~', 20, 1410); tr2 = p.obj('tanh~', 200, 1410); p.c(ml, 0, tl); p.c(mr, 0, tr2)
    gl2 = p.obj('*~ 0.7', 20, 1440); gr2 = p.obj('*~ 0.7', 200, 1440); p.c(tl, 0, gl2); p.c(tr2, 0, gr2)
    dac = p.obj('dac~', 20, 1480); p.c(gl2, 0, dac); p.c(gr2, 0, dac, 1)
    return p


def main() -> None:
    p = build()
    (HERE / 'tidewell_fdn.maxpat').write_text(json.dumps(p.json(), ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'boxes {len(p.boxes)} · lines {len(p.lines)}')


if __name__ == '__main__':
    main()
