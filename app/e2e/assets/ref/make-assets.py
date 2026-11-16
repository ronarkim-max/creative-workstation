import json, math, struct, subprocess, sys, os
from PIL import Image, ImageDraw
root = sys.argv[1]
# 사진: 같은 이름, 색 계열만 다름(구도 같음)
def photo(path, bg, fg, accent):
    im = Image.new('RGB', (96, 64), bg); d = ImageDraw.Draw(im)
    d.ellipse((50, 12, 86, 48), fill=fg); d.rectangle((8, 40, 40, 58), fill=accent)
    im.save(path, optimize=True)
photo(f'{root}/a/photo.png', (196, 72, 40), (240, 170, 60), (120, 30, 20))
photo(f'{root}/b/photo.png', (30, 60, 140), (90, 160, 230), (15, 30, 80))
# Max 패치: 같은 이름, 변조 구조만 다름 (a = 세기 변조 AM, b = 주파수 변조 FM)
def box(i, text, cls='newobj', ins=1, outs=1, y=0): return {'box': {'id': i, 'maxclass': cls, 'text': text, 'numinlets': ins, 'numoutlets': outs, 'outlettype': ['signal'] * outs, 'patching_rect': [30, 30 + y * 40, 120, 22]}}
def line(a, ap, b, bp): return {'patchline': {'source': [a, ap], 'destination': [b, bp]}}
def patch(boxes, lines): return {'patcher': {'fileversion': 1, 'appversion': {'major': 8, 'minor': 6, 'revision': 0}, 'rect': [0, 0, 600, 400], 'boxes': boxes, 'lines': lines}}
am = patch([box('carrier', 'cycle~ 220', ins=2, y=0), box('lfo', 'cycle~ 2', ins=2, y=1), box('mul', '*~', ins=2, y=2), box('out', 'dac~', ins=2, outs=0, y=3)],
           [line('carrier', 0, 'mul', 0), line('lfo', 0, 'mul', 1), line('mul', 0, 'out', 0), line('mul', 0, 'out', 1)])
fm = patch([box('mod', 'cycle~ 3', ins=2, y=0), box('depth', '*~ 100', ins=2, y=1), box('base', '+~ 440', ins=2, y=2), box('car', 'cycle~', ins=2, y=3), box('out', 'dac~', ins=2, outs=0, y=4)],
           [line('mod', 0, 'depth', 0), line('depth', 0, 'base', 0), line('base', 0, 'car', 0), line('car', 0, 'out', 0), line('car', 0, 'out', 1)])
json.dump(am, open(f'{root}/a/patch.maxpat', 'w'), indent=1); json.dump(fm, open(f'{root}/b/patch.maxpat', 'w'), indent=1)
# 영상: 같은 이름 12초 · 0~4초·10~12초 멈춤 · 4~10초 밝은 네모가 가로로 떨림(a 0.5초 주기, b 1.0초 주기) · 소리: 딸깍(a 0.5초 간격 120BPM, b 0.75초 간격 80BPM)
W, H, FPS, DUR = 80, 60, 24, 12
for tag, per, click in (('a', 0.5, 0.5), ('b', 1.0, 0.75)):
    sr = 22050; n = int(sr * DUR); pcm = bytearray()
    for i in range(n):
        t = i / sr; ph = (t % click) / click * click
        v = math.sin(2 * math.pi * 1500 * t) * math.exp(-ph * 60) if ph < 0.05 else 0.0
        pcm += struct.pack('<h', int(max(-1, min(1, v * 0.7)) * 32767))
    wav = f'/tmp/clip-{tag}.wav'
    with open(wav, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + len(pcm)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, sr, sr * 2, 2, 16) + b'data' + struct.pack('<I', len(pcm)) + pcm)
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', wav,
                          '-c:v', 'libvpx', '-b:v', '120k', '-c:a', 'libopus', '-b:a', '24k', '-shortest', f'{root}/{tag}/clip.webm'], stdin=subprocess.PIPE)
    for k in range(FPS * DUR):
        t = k / FPS; im = Image.new('RGB', (W, H), (20, 20, 24)); d = ImageDraw.Draw(im)
        dx = 14 * math.sin(2 * math.pi * t / per) if 4 <= t < 10 else 0
        x = W / 2 + dx; d.rectangle((x - 8, H / 2 - 8, x + 8, H / 2 + 8), fill=(240, 240, 240))
        p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait()
