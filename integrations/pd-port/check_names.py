"""objects.json의 name_check(그 이름이 진짜 소스 트리에 있나)를 다시 잰다 — 소스를 새로 받았을 때.
python3 -I check_names.py <ext-src 폴더(pure-data·pd-cyclone·pd-else가 git clone으로 들어 있음)> [--write]
이름만 본다(도움말 파일 *-help.pd · C의 gensym("…") 글). 동작이 같다는 확인이 아니다. --write 없으면 바뀔 것만 보여 줌.
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(HERE, 'objects.json')


def names(root, with_c=False):
    out = set()
    for d, _, files in os.walk(root):
        for f in files:
            if f.endswith('-help.pd'):
                out.add(f[:-8])
            elif with_c and f.endswith('.c'):
                with open(os.path.join(d, f), encoding='utf-8', errors='replace') as h:
                    out.update(re.findall(r'gensym\("([^" ]+)"\)', h.read()))
    return out


def main():
    ext, write = sys.argv[1], '--write' in sys.argv
    trees = {'pure-data': names(os.path.join(ext, 'pure-data'), True), 'pd-cyclone': names(os.path.join(ext, 'pd-cyclone')), 'pd-else': names(os.path.join(ext, 'pd-else'))}
    with open(DB, encoding='utf-8') as f:
        db = json.load(f)
    strip = lambda n: n.replace('cyclone/', '').replace('else/', '').split(' ')[0]
    changed = 0
    for o in db['objects']:
        p = o['pd']
        new = {'vanilla': None if not p['vanilla'] else (p['vanilla'] in trees['pure-data'] or strip(p['vanilla']) in trees['pure-data']),
               'cyclone': None if not p['cyclone'] else strip(p['cyclone']) in trees['pd-cyclone'],
               'else': None if not p['else'] else strip(p['else']) in trees['pd-else']}
        if new != o['name_check']:
            changed += 1
            print(o['id'], o['name_check'], '->', new)
            o['name_check'] = new
    if write:
        for k in trees:
            db['name_check_commits'][k] = subprocess.check_output(['git', '-C', os.path.join(ext, k), 'rev-parse', 'HEAD'], text=True).strip()
        with open(DB, 'w', encoding='utf-8') as f:
            json.dump(db, f, ensure_ascii=False, indent=1)
            f.write('\n')
    print(changed, 'changed', '(written)' if write else '(dry run)')


if __name__ == '__main__':
    main()
