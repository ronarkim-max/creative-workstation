#!/usr/bin/env python3
"""INTERPLAY-01 Pd 패치 확인(진짜 바닐라 Pd(실시간 — `-batch`는 writesf~ 쓰기 스레드보다 먼저 끝나 파일이 가끔 빠짐)): 면적 0.05 / 0.95에서 음 하나(57) → 1초 녹음 →
  ① [s cw_out_bright]가 면적을 따라감 ② [s cw_out_level]가 소리 크기를 따라 움직임 ③ 면적이 크면 위 대역(500–6000Hz)/기본(150–300Hz) 비가 커짐.
쓰는 법: python3 check_interplay_pd.py [pd 실행 파일(기본 /home/claude/pd-native-ext/vanilla/pd)] — 실패하면 끝 코드 1."""
import cmath, math, os, struct, subprocess, sys, tempfile, wave
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_interplay_pd as b

PD = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/pd-native-ext/vanilla/pd'


def run(tmp, tag, area):
    p = b.build()
    lim = next(i for i, l in enumerate(p.lines) if 'clip~ -0.9 0.9' in l)
    lb = p.obj(900, 40, 'loadbang'); d = p.obj(900, 65, 'delay 50'); tb = p.obj(900, 78, 't b b')  # 순서 고정: 오른쪽(DSP 켬·값) 먼저 → 왼쪽(녹음 열기)
    m = p.msg(900, 90, f'; pd dsp 1; cw_area {area}; cw_vel 110; cw_pitch 57; cw_gate 1; cw_beat 0.0')
    w = p.msg(1100, 90, f'open out_{tag}.wav, start'); rec = p.obj(1100, 130, 'writesf~ 1')
    stop = p.obj(1100, 160, 'delay 1100'); stopm = p.msg(1100, 190, 'stop'); q2 = p.obj(1250, 190, 'delay 1200'); quit_ = p.msg(1100, 220, '; pd quit')
    rl = p.obj(900, 260, 'r cw_out_level'); pl = p.obj(900, 285, 'print LEVEL'); rb = p.obj(1000, 260, 'r cw_out_bright'); pb = p.obj(1000, 285, 'print BRIGHT')
    for a, o, bb, i in ((lb, 0, d, 0), (d, 0, tb, 0), (tb, 1, m, 0), (tb, 0, w, 0), (w, 0, rec, 0), (lim, 0, rec, 0), (lb, 0, stop, 0), (stop, 0, stopm, 0), (stopm, 0, rec, 0), (lb, 0, q2, 0), (q2, 0, quit_, 0), (rl, 0, pl, 0), (rb, 0, pb, 0)):
        p.c(a, o, bb, i)
    open(os.path.join(tmp, f't_{tag}.pd'), 'w').write(p.pd())
    r = subprocess.run([PD, '-nogui', '-noprefs', '-nosound', '-nomidi', '-open', f't_{tag}.pd'], cwd=tmp, capture_output=True, text=True, timeout=60)
    log = r.stdout + r.stderr
    lv = [float(l.split()[1]) for l in log.splitlines() if l.startswith('LEVEL:')]
    br = [float(l.split()[1]) for l in log.splitlines() if l.startswith('BRIGHT:')]
    wv = wave.open(os.path.join(tmp, f'out_{tag}.wav')); n = wv.getnframes(); sr = wv.getframerate(); x = [v / 32768 for v in struct.unpack('<%dh' % n, wv.readframes(n))]; wv.close()
    seg = x[20000:20000 + 4096]; N = len(seg); seg = [s * (0.5 - 0.5 * math.cos(2 * math.pi * i / (N - 1))) for i, s in enumerate(seg)]
    band = lambda lo, hi: sum(abs(sum(seg[i] * cmath.exp(-2j * math.pi * k * i / N) for i in range(0, N, 2))) ** 2 for k in range(int(lo * N / sr), int(hi * N / sr) + 1))
    return {'area': area, 'bright_last': br[-1] if br else None, 'level_n': len(lv), 'level_max': max(lv) if lv else None, 'level_end': lv[-1] if lv else None, 'upper_db': round(10 * math.log10(band(500, 6000) / band(150, 300)), 2)}


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        lo, hi = run(tmp, 'lo', 0.05), run(tmp, 'hi', 0.95)
    ok = abs(lo['bright_last'] - 0.05) < 1e-3 and abs(hi['bright_last'] - 0.95) < 1e-3 and lo['level_n'] > 20 and hi['level_max'] > 0.5 and hi['level_end'] < hi['level_max'] and hi['upper_db'] > lo['upper_db'] + 1.5
    print('INTERPLAY_PD_CHECK', 'PASS' if ok else 'FAIL', lo, hi)
    sys.exit(0 if ok else 1)
