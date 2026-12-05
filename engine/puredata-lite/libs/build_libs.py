#!/usr/bin/env python3
"""PD-LIBS-01 — cyclone·ELSE를 앱 안 Pd(pd-lite.wasm)와 네이티브(pd-host·pd-serve)에 정적으로 함께 짓는다.

사용자 11-25 14:55: "Cyclone·ELSE를 앱 안 Pd에 함께 빌드". 앱 안 Pd(wasm)에는 동적 로딩이 없어서 함께 지어야 한다.

무엇을 하나(build.sh가 부름, 직접 부를 때도 같음):
  python3 -I build_libs.py --mode native|wasm --out <OUT>/o --cc "<컴파일러>" --defs "<build.sh DEFS>" --ext <소스 폴더>
  1. 고른다(모드와 무관 — 네이티브와 wasm이 같은 물체 집합): 라이브러리 소스 목록(cyclone = Makefile의 class.sources, ELSE = CMake와 같은
     Source/Audio·Control·Extra/Aliases의 *.c) → 파일마다(그 파일 + 그 파일이 끌어오는 우리 쪽 머리 파일) 라이선스 글을 읽어
     GPL/LGPL/"GNU General Public" 표시가 있으면 뺀다 + ELSE 'About the Licenses.txt'가 GPL이라 적은 물체 + exclude.txt(이유 적힘).
  2. 짓는다: 남은 파일을 build.sh와 같은 깃발(-O2 -ffp-contract=off, fast-math 없음 — 위 라이브러리 원래 깃발 -ffast-math는 일부러 안 씀)로.
     같은 이름 전역 기호(두 라이브러리의 shared/mifi.c 등)는 nm으로 찾아 -D 이름 바꾸기로 다시 짓는다(소스는 고치지 않음).
  3. setup 부르기 파일을 만든다: lib_<이름>_all_setup() — 그 라이브러리의 setup 함수를 모두 부름. 이름 붙이기(<lib>/이름, vanilla와 겹침)는
     engine/puredata-lite/libs/pd_libs.c가 한다.
  4. <OUT>/libs-manifest.json: 넣은 파일·setup·라이선스 판정·뺀 것과 이유·오브젝트 크기.
라이선스 판정은 기계 표시 찾기일 뿐 법률 판단이 아니다(LIBS.md).
"""
import argparse, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
COMMITS = {'cyclone': '397dc797c4a9977d5badddae9bdbf22be5e700cf', 'else': 'd55f1ae5c6e286634ef3f60dc3c4fe39af938583'}
GPL_RE = re.compile(r'GNU General Public|GNU Lesser|Lesser General Public|\bL?GPL\b|GNU license', re.I)
# 화면 위젯(캔버스에 그려지는 물체)·마우스 폴링만 뺀다. sys_vgui 등으로 편집 창을 여는 물체(coll·table·seq의 'open')는 넣는다 —
# libpd에는 Tk가 없어 그 부름은 stderr로 버려지고(s_inter.c sys_vgui: i_havetkproc 없음), 물체의 나머지 동작은 그대로.
GUI_RE = re.compile(r'mouse_gui\.h|class_setwidget|t_widgetbehavior')
INC_RE = re.compile(r'^\s*#\s*include\s*"([^"]+)"', re.M)
SETUP_RE = re.compile(r'^[ \t]*((?:\w+[ \t]+)*)void[ \t]+(\w*setup\w*)[ \t]*\([ \t]*(?:void)?[ \t]*\)[ \t]*(?:\{|$)', re.M)
# 매크로로 찍어내는 setup(cyclone zl.c: #define ZL_ALIAS_SETUP(MODE) … void setup_zl0x2e##MODE(void) … + ZL_ALIAS_SETUP(rev) 줄들)
MACRO_RE = re.compile(r'^[ \t]*#[ \t]*define[ \t]+(\w+)\((\w+)\)((?:[^\n]*\\\n)*[^\n]*)', re.M)


def macro_setups(text):
    out = []
    for name, arg, body in MACRO_RE.findall(text):
        for pre, post in re.findall(r'void[ \t]+(\w*)##' + arg + r'(\w*?)(?:##)?[ \t]*\(', body):
            if 'setup' not in pre + post:
                continue
            for val in re.findall(r'^[ \t]*' + name + r'\((\w+)\)', text, re.M):
                out.append(pre + val + post)
    return out


COPY_RE = re.compile(r'Copyright[^\n]{0,100}|\(c\)[^\n]{0,80}', re.I)
# ELSE LICENSE/About the Licenses.txt(d55f1ae): "[beat~], [sfont~], [giga.rev~], [conv~], [lua] - licensed under the GNU GPL", "[circuit~] is licensed under the GPL v3.0"
ELSE_ABOUT_GPL = {'beat~', 'sfont~', 'giga.rev~', 'conv~', 'lua', 'circuit~'}


# 짓기 때 고치는 곳(원본 받은 폴더는 그대로 — 고친 사본을 <OUT>/patched/에 쓰고 그것을 짓는다). 줄마다 이유. 고칠 글이 없으면 멈춤(판이 바뀐 것).
PATCHES = {
    ('cyclone', 'cyclone_objects/binaries/control/coll.c'): [
        # [coll]은 만들 때 파일 읽기용 스레드를 기본으로 켠다(COLLTHREAD 1). 앱 안 Pd(wasm)에는 스레드가 없고, 상자 만들기가 오디오 처리기 안에서
        # 일어나므로 스레드를 기다리는 sched_yield 고리는 멈춤이 된다 → 기본을 0(Max [coll]처럼 바로 읽기)으로, wasm은 @threaded 1도 끔.
        ('#define COLLTHREAD 1', '#ifndef COLLTHREAD\n#define COLLTHREAD 1\n#endif\n#ifndef COLLTHREAD_MAX\n#define COLLTHREAD_MAX 1\n#endif'),
        ('threaded = curf != 0 ? 1 : 0;', 'threaded = curf != 0 ? COLLTHREAD_MAX : 0;'),
    ],
}
MODE_DEFS = {  # 모드별 -D(소스는 그대로)
    'wasm': {'cyclone': ['-DSHARED_HIOFFSET=1', '-DSHARED_LOWOFFSET=0', '-DCOLLTHREAD_MAX=0', '-Dpthread_exit(x)=((void)(x))'], 'else': []},  # coll 스레드 함수(wasm에서 안 불림)의 pthread_exit — wasi에 선언 없음. wasm32는 little-endian(shared.h가 모르는 대상)
    'native': {'cyclone': [], 'else': []},
}
COMMON_DEFS = {'cyclone': ['-DHAVE_STRUCT_TIMESPEC', '-DCOLLTHREAD=0'], 'else': []}


def patched_source(lib, root, rel, outdir):
    src = os.path.join(root, rel)
    if (lib, rel) not in PATCHES:
        return src
    t = read(src)
    for old, new in PATCHES[(lib, rel)]:
        if t.count(old) != 1:
            raise SystemExit(f'고칠 글이 없거나 여럿: {lib} {rel}: {old!r}')
        t = t.replace(old, new.replace('\\n', '\n'))
    dst = os.path.join(outdir, 'patched', lib, rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, 'w') as f:
        f.write(t)
    return dst


def read(p):
    with open(p, encoding='utf-8', errors='replace') as f:
        return f.read()


def load_excludes():
    out = {}
    for line in read(os.path.join(HERE, 'exclude.txt')).splitlines():
        line = line.split('#', 1)
        key = line[0].strip()
        if key:
            out[key] = line[1].strip() if len(line) > 1 else '(이유 없음)'
    return out


def includes_closure(path, roots):
    """그 파일 + 그 파일이 "…"로 끌어오는 라이브러리 안 머리 파일(재귀). Pd 머리(m_pd.h 등)는 라이브러리 밖이라 빠진다."""
    seen, todo = [], [path]
    while todo:
        p = todo.pop()
        if p in seen or not os.path.exists(p):
            continue
        seen.append(p)
        for inc in INC_RE.findall(read(p)):
            for base in [os.path.dirname(p)] + roots:
                q = os.path.normpath(os.path.join(base, inc))
                if os.path.exists(q):
                    todo.append(q)
                    break
    return seen


def cyclone_sources(root):
    mk = read(os.path.join(root, 'Makefile'))
    mk = re.sub(r'\\\n', ' ', mk)
    var = {}
    for m in re.finditer(r'^\s*([A-Za-z_][\w]*)\s*:?=\s*(.*)$', mk, re.M):
        var[m.group(1)] = m.group(2)
    classes = []
    for m in re.finditer(r'^\s*(\S+)\.class\.sources\s*:=\s*(.*)$', mk, re.M):
        files = re.sub(r'\$\((\w+)\)', lambda v: var.get(v.group(1), ''), m.group(2)).split()
        classes.append((m.group(1), files))
    return classes


def else_sources(root):
    out = []
    for d in ['Source/Control', 'Source/Audio', 'Source/Extra/Aliases']:
        for f in sorted(os.listdir(os.path.join(root, d))):
            if f.endswith('.c'):
                out.append((f[:-2], [f'{d}/{f}']))
    return out


def select(lib, root, excludes):
    roots = [os.path.join(root, 'shared'), os.path.join(root, 'shared', 'common')] if lib == 'cyclone' else [os.path.join(root, 'Source', 'Shared')]
    classes = cyclone_sources(root) if lib == 'cyclone' else else_sources(root)
    mains, shared, dropped, names = {}, set(), [], {}
    for name, files in classes:
        main, extra = files[0], files[1:]
        key = f'{lib}:{name}'
        why = None
        if key in excludes:
            why = 'exclude.txt: ' + excludes[key]
        elif lib == 'else' and name in ELSE_ABOUT_GPL:
            why = 'GPL(ELSE LICENSE/About the Licenses.txt)'
        else:
            for p in [os.path.join(root, f) for f in files]:
                for q in includes_closure(p, roots):
                    t = read(q)
                    if GPL_RE.search(t):
                        why = f'GPL/LGPL 표시({os.path.relpath(q, root)})'
                        break
                    if GUI_RE.search(t):
                        why = f'화면 위젯(GUI) 물체 — 앱 안 Pd에는 Tk 캔버스가 없음({os.path.relpath(q, root)})'
                        break
                if why:
                    break
        if why:
            dropped.append({'name': name, 'source': main, 'why': why})
            continue
        mains.setdefault(main, []).append(name)
        shared.update(extra)
    # ELSE: CMake는 Source/Shared/*.c·libsamplerate·fftease를 모든 물체에 묶는다 — 우리는 실제로 끌어오는 것만(아래 link가 정함).
    if lib == 'else':
        sh = os.path.join(root, 'Source', 'Shared')
        for f in sorted(os.listdir(sh)):
            if f.endswith('.c') and f not in ('mouse_gui.c',):
                shared.add(f'Source/Shared/{f}')
        for sub in ('libsamplerate', 'fftease'):
            for f in sorted(os.listdir(os.path.join(sh, sub))):
                if f.endswith('.c'):
                    shared.add(f'Source/Shared/{sub}/{f}')
    for s in sorted(shared):
        t = read(os.path.join(root, s))
        if GPL_RE.search(t):
            raise SystemExit(f'공유 파일에 GPL 표시: {lib} {s}')
    return mains, sorted(shared), dropped


def objname(lib, rel):
    return f'lib_{lib}__' + re.sub(r'[^A-Za-z0-9]', '_', rel) + '.o'


def compile_one(cc, flags, src, obj):
    cmd = cc.split() + flags + ['-c', src, '-o', obj]
    stamp = obj + '.cmd'
    if os.path.exists(obj) and os.path.getmtime(obj) > os.path.getmtime(src) and os.path.exists(stamp) and read(stamp) == ' '.join(cmd):
        return 0, ''  # 같은 명령·소스가 그대로 — 다시 짓지 않음
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode == 0:
        with open(stamp, 'w') as f:
            f.write(' '.join(cmd))
    return r.returncode, r.stderr[-2000:]


def defined_globals(nm, obj):
    r = subprocess.run([nm, '--defined-only', '-g', obj], capture_output=True, text=True)
    out = set()
    for line in r.stdout.splitlines():
        parts = line.split()
        if len(parts) >= 3 and parts[1] in 'TDBRCVW':
            out.add(parts[2])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mode', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--cc', required=True)
    ap.add_argument('--defs', required=True)
    ap.add_argument('--ext', required=True)
    ap.add_argument('--nm', default='nm')
    ap.add_argument('--core-objs', default='', help='Pd·libpd 오브젝트 파일 목록 파일(기호 겹침 검사용)')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    excludes = load_excludes()
    libs = {'cyclone': os.path.join(a.ext, 'porres_pd-cyclone'), 'else': os.path.join(a.ext, 'porres_pd-else')}
    for lib, root in libs.items():
        head = subprocess.run(['git', '-C', root, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
        if head != COMMITS[lib]:
            raise SystemExit(f'{lib} 소스 판이 다름: {head} != {COMMITS[lib]} (sources.sh)')
    core = set()
    if a.core_objs:
        for o in read(a.core_objs).split():
            core |= defined_globals(a.nm, o)
    manifest = {'mode': a.mode, 'commits': COMMITS, 'libs': {}}
    base = a.defs.split()
    all_objs = []
    renames = {}  # lib -> {sym: newsym}  (그 라이브러리 전체에 -D)
    for attempt in range(3):
        per = {}
        jobs = []
        for lib, root in libs.items():
            mains, shared, dropped = select(lib, root, excludes)
            incs = ['-I' + os.path.join(root, 'shared')] if lib == 'cyclone' else ['-I' + os.path.join(root, 'Source', 'Shared'), '-I' + os.path.join(root, 'Source', 'Shared', 'libsamplerate')]
            flags = base + incs + COMMON_DEFS[lib] + MODE_DEFS[a.mode][lib] + [f'-D{k}={v}' for k, v in sorted(renames.get(lib, {}).items())]
            per[lib] = {'mains': mains, 'shared': shared, 'dropped': dropped, 'flags': flags}
            for rel in list(mains) + shared:
                src = patched_source(lib, root, rel, os.path.dirname(a.out.rstrip('/')))
                fl = flags + (['-I' + os.path.dirname(os.path.join(root, rel))] if src != os.path.join(root, rel) else [])
                jobs.append((lib, rel, src, os.path.join(a.out, objname(lib, rel)), fl))
        with ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as ex:
            res = list(ex.map(lambda j: (j, compile_one(a.cc, j[4], j[2], j[3])), jobs))
        bad = [(j[0], j[1], e) for j, (rc, e) in res if rc != 0]
        if bad:
            for lib, rel, e in bad:
                sys.stderr.write(f'--- 짓기 실패 {lib} {rel}\n{e}\n')
            raise SystemExit(f'짓기 실패 {len(bad)}개 — exclude.txt에 이유와 함께 적거나 고칠 것')
        # 기호 겹침: 라이브러리 사이 · Pd 핵심과
        owner = {}
        clash = {}
        for j, _ in res:
            for s in defined_globals(a.nm, j[3]):
                if s in core:
                    clash.setdefault(j[0], set()).add(s)
                if s in owner and owner[s] != j[0]:
                    clash.setdefault(j[0], set()).add(s)
                owner.setdefault(s, j[0])
        new = False
        for lib, syms in clash.items():
            for s in syms:
                if s not in renames.setdefault(lib, {}):
                    renames[lib][s] = f'cw{lib}_{s}'
                    new = True
        if not new:
            break
    else:
        raise SystemExit('기호 겹침이 풀리지 않음')
    # setup 부르기 파일
    for lib, root in libs.items():
        p = per[lib]
        setups = []
        for rel, names in sorted(p['mains'].items()):
            text = read(os.path.join(root, rel))
            fns = sorted({fn for pre, fn in SETUP_RE.findall(text) if 'static' not in pre.split()} | set(macro_setups(text)))
            if not fns:
                raise SystemExit(f'setup 함수를 못 찾음: {lib} {rel}')
            setups.append({'source': rel, 'classes': names, 'setup': fns})
        calls = [f for s in setups for f in s['setup']]
        c = [f'/* build_libs.py가 만든 파일(고치지 말 것) — {lib} {COMMITS[lib][:7]}: setup {len(calls)}개 */']
        c += [f'void {f}(void);' for f in calls]
        c += [f'void cw_lib_{lib}_all_setup(void) {{'] + [f'  {f}();' for f in calls] + ['}']
        sp = os.path.join(a.out, f'lib_{lib}__all_setup.c')
        with open(sp, 'w') as f:
            f.write('\n'.join(c) + '\n')
        so = os.path.join(a.out, f'lib_{lib}__all_setup.o')
        rc, e = compile_one(a.cc, p['flags'], sp, so)
        if rc:
            raise SystemExit(e)
        objs = [os.path.join(a.out, objname(lib, r)) for r in list(p['mains']) + p['shared']] + [so]
        all_objs += objs
        manifest['libs'][lib] = {
            'commit': COMMITS[lib], 'included': setups, 'shared': p['shared'], 'dropped': p['dropped'],
            'renamed_symbols': renames.get(lib, {}), 'patches': [{'file': r, 'edits': len(e)} for (l2, r), e in PATCHES.items() if l2 == lib],
            'defines': COMMON_DEFS[lib] + MODE_DEFS[a.mode][lib], 'object_bytes': sum(os.path.getsize(o) for o in objs),
            'copyright_lines': sorted({m.strip() for s in setups for m in COPY_RE.findall(read(os.path.join(root, s['source'])))[:3]}),
        }
    keep = set(os.path.basename(o) for o in all_objs)
    for f in os.listdir(a.out):  # 예전 판에서 남은 라이브러리 오브젝트(빠진 물체)가 pd-serve(o/*.o 전부 링크)에 끼지 않게
        if f.startswith('lib_') and (f.endswith('.o') and f not in keep or f.endswith('.o.cmd') and f[:-4] not in keep):
            os.remove(os.path.join(a.out, f))
    with open(os.path.join(os.path.dirname(a.out.rstrip('/')), 'libs-manifest.json'), 'w') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    # 모드와 무관한 목록(클래스·뺀 것) — 저장소에 둠(앱 시험 app/tools/pd-libs.test.ts·LIBS.md·objects.json 표시가 읽음). 다를 때만 씀.
    short = {'note': 'build_libs.py가 만든 목록(고치지 말 것) — 앱 안 Pd·pd-serve에 함께 지은 cyclone·ELSE 클래스', 'commits': COMMITS,
             'libs': {lib: {'classes': sorted(c for s in v['included'] for c in s['classes']), 'dropped': v['dropped']} for lib, v in manifest['libs'].items()}}
    txt = json.dumps(short, ensure_ascii=False, indent=1) + '\n'
    dst = os.path.join(HERE, 'libs-objects.json')
    if not os.path.exists(dst) or read(dst) != txt:
        with open(dst, 'w') as f:
            f.write(txt)
    print(' '.join(all_objs))


if __name__ == '__main__':
    main()
