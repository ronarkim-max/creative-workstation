#!/usr/bin/env python3
"""PD-LIBS-01 — 앱 안 Pd(pd-lite.wasm)·pd-serve에 함께 묶인 C 라이브러리의 제3자 고지 만들기.

  python3 -I notices.py <libs-manifest.json> [--ext /home/claude/ext] > THIRD_PARTY_NOTICES.txt

BSD·MIT·WTFPL 묶음은 바이너리 배포 때 저작권 고지와 라이선스 글을 함께 넣어야 한다(BSD 2절). 글은 고정 커밋 소스 트리의 원래 라이선스 파일을
그대로 옮긴다(손으로 다시 쓰지 않음). 물체 파일 머리에 다른 저작자·라이선스 표시가 있으면 그 줄을 파일별로 적는다.
법률 자문이 아님 — 배포 전에 사람이 확인(integrations/pd-port/LIBS.md).
"""
import json, os, re, sys

LIC_WORDS = re.compile(r'\b(BSD|MIT License|Permission is hereby granted|WTFPL|DO WHAT THE|zlib|public domain|Apache|ISC License|Creative Commons)\b', re.I)


def read(p):
    with open(p, encoding='utf-8', errors='replace') as f:
        return f.read()


def head_notes(path):
    """파일 맨 앞 주석(약 60줄)에서 저작권·라이선스 줄."""
    lines = read(path).splitlines()[:60]
    out = []
    for l in lines:
        t = l.strip().strip('/*').strip()
        if re.search(r'copyright|\(c\)\s*\d|licen[cs]e|' + LIC_WORDS.pattern, t, re.I) and len(t) < 200:
            out.append(t)
    return out


def main():
    man = json.load(open(sys.argv[1]))
    ext = sys.argv[sys.argv.index('--ext') + 1] if '--ext' in sys.argv else '/home/claude/ext'
    roots = {'cyclone': os.path.join(ext, 'porres_pd-cyclone'), 'else': os.path.join(ext, 'porres_pd-else')}
    o = ['Renat Table(Creative Workstation) — 앱 안 Pure Data 엔진에 묶인 C 라이브러리 제3자 고지 (THIRD PARTY NOTICES)',
         'engine/puredata-lite/libs/notices.py가 고정 커밋 소스의 라이선스 파일에서 만든 글. 만든 판: libs-manifest.json mode=' + man['mode'], '']

    def block(title, text):
        o.extend(['=' * 72, title, '-' * 72, text.strip(), ''])

    block('Pure Data 0.56.5 (f009fd8d7b537e209e09898d487fdf1bf547da2b) — "Standard Improved BSD License" (BSD-3)', read(os.path.join(ext, 'pure-data_pure-data', 'LICENSE.txt')))
    block('libpd (ba0dc63262901d658af8bbda5e619a60fa975e78) — BSD-3', read(os.path.join(ext, 'libpd_libpd', 'LICENSE.txt')))
    c = man['libs']['cyclone']
    block(f"cyclone ({c['commit']}) — BSD-3 (LICENSE.txt) · 묶인 클래스 {sum(len(s['classes']) for s in c['included'])}개", read(os.path.join(roots['cyclone'], 'LICENSE.txt')))
    e = man['libs']['else']
    lic = os.path.join(roots['else'], 'LICENSE')
    block(f"ELSE ({e['commit']}) — 대부분 WTFPL v2 (License.txt · LICENSE/About the Licenses.txt) · 묶인 클래스 {sum(len(s['classes']) for s in e['included'])}개",
          read(os.path.join(roots['else'], 'License.txt')) + '\n\n--- LICENSE/About the Licenses.txt ---\n' + read(os.path.join(lic, 'About the Licenses.txt')))
    block('ELSE 안 libsamplerate (Erik de Castro Lopo) — BSD-2 (Source/Shared/libsamplerate 파일 머리)', '\n'.join(head_notes(os.path.join(roots['else'], 'Source/Shared/libsamplerate/samplerate.h'))) +
          '\n\n' + read(os.path.join(lic, 'LICENSE BSD')).split('\n', 3)[3].strip())
    block('ELSE 안 FFTease (Eric Lyon, Christopher Penrose) — MIT 꼴 (LICENSE/License FFTEASE)', read(os.path.join(lic, 'License FFTEASE')))
    block('ELSE 안 BSD-2 글 원문 (LICENSE/LICENSE BSD — bl.* 대역 제한 발진기 등에 적용된다고 About에 적힘)', read(os.path.join(lic, 'LICENSE BSD')))
    block('ELSE 안 MIT 글 원문 (LICENSE/License MIT)', read(os.path.join(lic, 'License MIT')))
    # 파일별 저작권·라이선스 줄(라이브러리 기본과 다른 저작자가 있는 곳)
    rows = []
    for lib in ('cyclone', 'else'):
        for s in man['libs'][lib]['included']:
            notes = head_notes(os.path.join(roots[lib], s['source']))
            if notes:
                rows.append(f"[{lib}] {s['source']} ({', '.join(s['classes'][:4])}{'…' if len(s['classes']) > 4 else ''}):\n    " + '\n    '.join(notes[:6]))
    block('물체 파일 머리의 저작권·라이선스 줄(위 라이선스 아래의 개별 저작자 — 기계로 모은 것)', '\n'.join(rows))
    dropped = [f"[{lib}] {d['name']}: {d['why']}" for lib in ('cyclone', 'else') for d in man['libs'][lib]['dropped']]
    block('묶지 않은 물체(라이선스·의존·GUI — 이 배포본에 없음)', '\n'.join(dropped))
    sys.stdout.write('\n'.join(o) + '\n')


if __name__ == '__main__':
    main()
