# SPDX-License-Identifier: GPL-3.0-or-later
'''RT-VIEW-01 RT4 · TIDE-PHOTO-01: 조수정 사진 스캔 텍스처(Poly Haven · CC0)를 **앱 관리 폴더**로 받는다(git 밖 — 저장소를 키우지 않음).
  python3 fetch_textures.py [--dir <폴더>] [--res 1k|2k]
폴더 기본: $CW_TW_TEXTURES 또는 ~/.cache/renat-table/textures/tidewell. 받는 것은 textures.json의 역할(재질 이름)마다 지도 4개(jpg).
Poly Haven 공식 API(api.polyhaven.com/files/<자산>)가 준 주소·md5로 받고 md5를 확인 · sha256을 <폴더>/textures.lock.json에 적음.
textures.json에 sha256이 이미 적혀 있으면 그것과 다르면 거절(처음 받은 사람이 lock의 값을 textures.json에 옮겨 고정 — 다음부터 같은 그림만).
이미 있고 sha256이 맞으면 다시 받지 않음. 네트워크가 막혀 있으면(VM 프록시 등) 이유를 말하고 1로 끝남 — 절차 재질은 그대로 쓸 수 있음.
'''
import hashlib
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[1:]


def opt(name, d):
    return argv[argv.index(name) + 1] if name in argv else d


def default_dir():
    return os.environ.get('CW_TW_TEXTURES') or os.path.join(os.path.expanduser('~'), '.cache', 'renat-table', 'textures', 'tidewell')


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'renat-table-texture-fetch/1'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def main():
    man = json.load(open(os.path.join(HERE, 'textures.json'), encoding='utf-8'))
    out = os.path.abspath(opt('--dir', default_dir()))
    res = opt('--res', man.get('resolution', '1k'))
    os.makedirs(out, exist_ok=True)
    lock = {'source': man['source'], 'resolution': res, 'files': {}}
    for role, r in man['roles'].items():
        asset = r['asset']
        try:
            files = json.loads(get('https://api.polyhaven.com/files/%s' % asset))
        except Exception as e:  # noqa: BLE001
            print('받기 실패(%s): %s — 네트워크가 막혔으면 절차 재질을 그대로 씀' % (asset, e), file=sys.stderr)
            return 1
        for kind, key in r['maps'].items():
            ent = files.get(key, {}).get(res, {}).get('jpg') or files.get(key, {}).get(res, {}).get('png')
            if not ent:
                print('없음: %s %s %s' % (asset, key, res), file=sys.stderr)
                return 1
            name = '%s_%s_%s.%s' % (asset, kind, res, 'jpg' if ent['url'].endswith('.jpg') else 'png')
            path = os.path.join(out, name)
            want = r.get('sha256', {}).get(kind)
            if not (os.path.exists(path) and (want is None or sha256(path) == want)):
                data = get(ent['url'])
                if ent.get('md5') and hashlib.md5(data).hexdigest() != ent['md5']:
                    print('md5 다름: %s' % ent['url'], file=sys.stderr)
                    return 1
                if want and hashlib.sha256(data).hexdigest() != want:
                    print('sha256 다름(textures.json 고정값): %s' % name, file=sys.stderr)
                    return 1
                with open(path + '.part', 'wb') as f:
                    f.write(data)
                os.replace(path + '.part', path)
            lock['files'][name] = {'role': role, 'map': kind, 'asset': asset, 'licence': r.get('licence', 'CC0-1.0'), 'page': r.get('page'), 'url': ent['url'], 'sha256': sha256(path), 'bytes': os.path.getsize(path)}
            print('%s %s → %s' % (role, kind, path))
    with open(os.path.join(out, 'textures.lock.json'), 'w', encoding='utf-8') as f:
        json.dump(lock, f, ensure_ascii=False, indent=2)
    total = sum(v['bytes'] for v in lock['files'].values())
    print('합계 %.1f MB · %s' % (total / 1e6, os.path.join(out, 'textures.lock.json')))
    return 0


if __name__ == '__main__':
    sys.exit(main())
