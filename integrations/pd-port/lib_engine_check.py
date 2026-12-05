#!/usr/bin/env python3
"""PD-LIBS-01 — objects.json의 cyclone·ELSE 칸을 진짜 엔진(cyclone·ELSE를 함께 지은 pd-serve)에서 만들어 보고 pd.lib_engine에 적는다.

  python3 -I integrations/pd-port/lib_engine_check.py --serve /home/claude/pd-native-libs/pd-serve [--write]

- 칸마다 PROBE(숨은 캔버스에 상자를 진짜로 만들고 입출구·신호 여부를 읽은 뒤 지움) — 인자 없이(기본 꼴).
- 적는 것: pd.lib_engine.{cyclone|else} = {created, in, out, sigin, sigout, verified_by} — 이름만 있는 name_check보다 한 걸음 더(엔진이 만든다).
  동작이 Max와 같다는 뜻은 아님(semantic_diff·examples가 그 몫). 측정까지 한 물체는 app/tools/pd-libs.test.ts를 가리킨다.
- 다른 칸(vanilla·examples)은 건드리지 않는다(다른 갈래가 고치는 중 — 합칠 때 충돌을 줄임).
"""
import argparse, json, pathlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parents[2]
DB = ROOT / 'integrations' / 'pd-port' / 'objects.json'
LIBS = ROOT / 'engine' / 'puredata-lite' / 'libs' / 'libs-objects.json'
# app/tools/pd-libs.test.ts에서 소리·값까지 잰 것(wasm = 앱 파일, 네이티브 같은 값)
MEASURED = {
    'cyclone/cycle~': 'cycle~ 440 → 440.04Hz(16384점 FFT 칸) · 봉우리 1.0',
    'cyclone/line~': '"0" 다음 "1 100" → 50ms 0.5000 · 150ms 1',
    'cyclone/scale': 'scale 0 127 0 1: 63.5 → 0.5',
    'cyclone/zl': 'zl len: 1 2 3 4 → 4 · zl.rev 1 2 3 → 첫 값 3',
    'cyclone/coll': '파일 없이 store 7 0.25 → 7 → 0.25',
    'cyclone/counter': 'counter 0 10: bang 3번 → 2',
    'cyclone/selector~': 'selector~ 2 2 → 둘째 입력 700Hz',
    'else/saw~': 'saw~ 220 → 220.02Hz · 2배음/기본 0.49',
    'else/lowpass~': 'lowpass~ 1000(잡음) → −3dB 996Hz',
}


def call(serve, cmds):
    inp = b''.join(f'{c} {len(b.encode())}\n'.encode() + b.encode() for c, b in cmds) + b'QUIT 0\n'
    out = subprocess.run([serve], input=inp, capture_output=True, timeout=60).stdout
    at, rep = 0, []
    while at < len(out):
        nl = out.index(b'\n', at)
        tag, n = out[at:nl].decode().split(' ')
        rep.append((tag, out[nl + 1:nl + 1 + int(n)]))
        at = nl + 1 + int(n)
    return rep[1:]  # 첫 줄 = ready


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--serve', required=True)
    ap.add_argument('--write', action='store_true')
    a = ap.parse_args()
    db = json.loads(DB.read_text(encoding='utf-8'))
    libs = json.loads(LIBS.read_text(encoding='utf-8'))
    commit = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
    cells = sorted({o['pd'][k] for o in db['objects'] for k in ('cyclone', 'else') if o['pd'][k]})
    rep = call(a.serve, [('PROBE', c) for c in cells])
    res = {}
    for c, (tag, body) in zip(cells, rep):
        objs = json.loads(body).get('objects', []) if tag == 'OK' else []
        j = objs[0] if objs else {'ok': 0}  # PROBE 답 = 숨은 캔버스 GRAPH(상자 하나)
        res[c] = j
    bad, n = [], 0
    for o in db['objects']:
        le = {}
        for k in ('cyclone', 'else'):
            c = o['pd'][k]
            if not c:
                le[k] = None
                continue
            j = res[c]
            ok = bool(j.get('ok'))
            base = c.split('/', 1)[1].split(' ')[0]
            in_list = base in libs['libs'][k]['classes'] or base.split('.')[0] in libs['libs'][k]['classes']
            if not ok:
                bad.append(c)
            how = f"pd-serve PROBE(cyclone {libs['commits']['cyclone'][:7]} · ELSE {libs['commits']['else'][:7]} 함께 지음, 앱 wasm과 같은 C) · 저장소 {commit} · integrations/pd-port/lib_engine_check.py"
            if c in MEASURED or c.split(' ')[0] in MEASURED:
                how += ' · 측정: ' + MEASURED.get(c, MEASURED.get(c.split(' ')[0], '')) + ' (app/tools/pd-libs.test.ts)'
            le[k] = {'created': ok, 'in_app_build': in_list, 'in': j.get('in'), 'out': j.get('out'), 'sigin': j.get('sigin'), 'sigout': j.get('sigout'), 'verified_by': how if ok else None}
            n += 1
        o['pd']['lib_engine'] = le
    print(json.dumps({'cells': n, 'unique': len(cells), 'not_created': bad}, ensure_ascii=False))
    if a.write:
        DB.write_text(json.dumps(db, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
