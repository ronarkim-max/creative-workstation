"""Max(.maxpat JSON) → Pure Data(.pd 글 또는 FUDI 문장) 변환기 — PD-MCP-PORT-01 결과물 5의 첫 조각(작업자 A, 2026-11-25).

설계 메모
- 목적: 사람이 만든 Max 패치의 **구조(상자·선·하위 패치)를 그대로** Pd로 옮기고, 뜻이 다른 곳은 숨기지 않고 보고한다.
  "비슷한 것으로 조용히 바꾸기"는 하지 않는다(어정쩡한 타협 금지). 못 옮긴 상자는 `max/<이름>` 상자로 남긴다 —
  Pd에서는 "couldn't create" 점선 상자가 되어 **선은 그대로 붙어 있고**(Pd는 못 만든 상자도 선을 받음: g_editor.c canvas_connect)
  사람이 무엇이 빠졌는지 그 자리에서 본다. 설명 주석은 모든 상자 뒤에 둬서 상자 번호(= Max 상자 순서)가 흔들리지 않게 한다.
- 지식: `objects.json`(객체 DB)만 쓴다. 규칙: `match`가 exact/near이고 `pd.vanilla` 틀이 기계적으로 채울 수 있는 꼴이면 vanilla로,
  아니면 `--libs`로 허락한 라이브러리(cyclone → ELSE 순)로, 아니면 못 옮김. partial·none은 옮기지 않는다(대체 구현은 보고에).
  DB의 `semantic_diff`는 그 상자의 경고로 보고에 그대로 실린다.
- 고치는 것(뜻을 지키려고): `#0`→`$0`, `#1..`→`$1..` · trigger/pack/unpack 인자 `i`→`f` · Max `; dsp start|stop` → `; pd dsp 1|0` ·
  신호 산술(`*~ 0.5` 등)의 오른쪽 입구에 신호 선이 오면 인자를 뺌(Pd는 인자가 있으면 오른쪽 입구가 수만 받음 — d_arithmetic.c) ·
  DB가 Pd 입출구 수를 알 때 그 밖으로 가는 선은 빼고 보고.
- 하지 않는 것(지금): 메시지 글의 뜻 바꾸기(예 Max `line~`용 "1 3, 0 260" → `vline~`용) · gate↔spigot 선 바꿔 꽂기 · tapin~/tapout~
  짝을 이름으로 바꾸기 · poly~/pfft~/gen~/js/bpatcher. 모두 "못 옮김 + 이유"로 보고.
- 근거 등급: 이 변환 결과는 RECONSTRUCTED(DB 규칙으로 짜 맞춤)다. **진짜 Pd 엔진에서 열어 보고 소리를 잰 것은 B·C 몫** —
  보고 JSON의 `engine_checked`는 늘 false로 나간다.
- 원본 보호: 입력은 읽기만. 출력 파일이 입력과 같거나 이미 있으면 `--force` 없이는 쓰지 않는다.
- 앱 안의 TypeScript `.maxpat` 해석기(`app/src/loop/maxpat-source.ts`)가 따로 있다 — 앱 화면에 넣을 때는 그 해석기 + 이 파일의 규칙을
  TS로 옮기는 것이 맞다(중복 해석기를 늘리지 않음). 이 파이썬 판은 B·C가 엔진 시험에 바로 쓰는 명령줄 도구.

쓰기: python3 maxpat2pd.py 입력.maxpat [-o 출력.pd] [--report 보고.json] [--libs vanilla,cyclone,else] [--fudi | --ops] [--force]\n  --ops: 공통 조작 계층(B) 연산 JSON — 한 거래로 보냄.
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(HERE, 'objects.json')
SIG_BINOPS = {'*~', '+~', '-~', '/~', 'min~', 'max~'}
UI_MAP = {'number': 'floatatom', 'flonum': 'floatatom', 'toggle': 'tgl', 'button': 'bng', 'slider': 'hsl', 'ezdac~': 'dac~'}
TYPE_FIX = {'trigger', 't', 'pack', 'unpack'}


def load_db(path=DB_PATH):
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    by = {}
    for o in d['objects']:
        by[o['id']] = o
        for a in o['max']['aliases']:
            by[a] = o
    return by


def dollar(s):
    """Max 지역 이름 #0 / 인자 #1.. → Pd $0 / $1.."""
    return re.sub(r'#(\d)', r'$\1', s)


def esc(text):
    """Pd 글 안의 , ; 는 \\, \\; (붙은 것도 떼어 냄)."""
    t = text.replace('\r', ' ').replace('\n', ' ')
    t = re.sub(r'\s*,\s*', ' \\, ', t)
    t = re.sub(r'\s*;\s*', ' \\; ', t)
    return re.sub(r'\s+', ' ', t).strip()


def split_text(text):
    """상자 글 → (이름, 인자들, @속성들)."""
    toks = text.split()
    if not toks:
        return '', [], []
    args, attrs, i = [], [], 1
    while i < len(toks):
        if toks[i].startswith('@'):
            attrs.append(toks[i])
            i += 1
            while i < len(toks) and not toks[i].startswith('@'):
                attrs.append(toks[i])
                i += 1
        else:
            args.append(toks[i])
            i += 1
    return toks[0], args, attrs


def mechanical(o):
    """DB의 vanilla 틀을 기계적으로 채울 수 있나."""
    t = o['pd']['text']
    if not o['pd']['vanilla'] or not t:
        return False
    head = t.split()[0]
    if head in ('expr', 'expr~', 'fexpr~'):
        return '{' in t  # 틀에 식 자리가 있어야(고정 식 예시는 옮기기 아님)
    return not any(k in t for k in ('[', ' + ', ' x ', '(', ')'))


def fill(o, args):
    """틀의 {이름}을 Max 인자로. '이름...' 인자는 나머지 전부."""
    tmpl = o['pd']['text']
    names = [a['name'] for a in o['max']['args']]
    vals = {}
    for i, n in enumerate(names):
        if n.endswith('...'):
            vals[n[:-3]] = ' '.join(args[i:])
            break
        if i < len(args):
            vals[n] = args[i]
    placeholders = re.findall(r'\{([^}]+)\}', tmpl)
    out = re.sub(r'\{([^}]+)\}', lambda m: vals.get(m.group(1), ''), tmpl)
    out = re.sub(r'\s+', ' ', out).strip()
    used = len([p for p in placeholders if vals.get(p)])
    extra = []
    if not placeholders and args and tmpl.strip() == o['pd']['vanilla']:
        out = (out + ' ' + ' '.join(args)).strip()
    elif len(args) > used and not any(n.endswith('...') for n in names[:len(args)]):
        extra = args[used:]
    return out, extra


POLY_PORTS = {'in': 'inlet', 'in~': 'inlet~', 'out': 'outlet', 'out~': 'outlet~'}


class ConvertError(Exception):
    """깨진·모르는 꼴 .maxpat — 보고 JSON의 error로 나감(traceback 대신)."""
    def __init__(self, code, message):
        super().__init__(message)
        self.code, self.message = code, message


class Converter:
    def __init__(self, db, libs=('vanilla',), fudi=False):
        self.db, self.libs, self.fudi = db, set(libs), fudi
        self.report = {'evidence': 'RECONSTRUCTED (objects.json rules — not opened in a real Pd engine)', 'engine_checked': False,
                       'libs': sorted(self.libs), 'converted': [], 'unconverted': [], 'dropped_cords': [], 'warnings': [], 'needs_declare': [], 'port_moves': []}

    def warn(self, where, msg):
        self.report['warnings'].append({'at': where, 'text': msg})

    def box_class(self, b):
        mc = b.get('maxclass', '')
        if mc == 'newobj':
            return split_text(b.get('text', ''))[0]
        return mc

    def convert_box(self, b, path, sig_right):
        """→ (Pd 줄 머리 'obj'/'msg'/..., 글, Pd 입출구 수(알면) , 하위 패치)"""
        mc, where = b.get('maxclass', ''), f"{path}/{b.get('id')}"
        x, y = (int(round(v)) for v in (b.get('patching_rect') or [0, 0])[:2])
        if mc == 'comment':
            return ('text', x, y, esc(dollar(b.get('text', ''))) or '-', None, None)
        if mc == 'message':
            t = dollar(b.get('text', ''))
            t2 = re.sub(r';\s*dsp\s+start', '; pd dsp 1', t)
            t2 = re.sub(r';\s*dsp\s+stop', '; pd dsp 0', t2)
            if t2 != t:
                self.warn(where, 'Max "; dsp start|stop" → Pd "; pd dsp 1|0"')
            if re.search(r';\s*max\s', t2):
                self.warn(where, 'message to Max\'s "max" receiver has no Pd meaning — left as is')
            self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': 'msg', 'how': 'message'})
            return ('msg', x, y, esc(t2), None, None)
        if mc in UI_MAP:
            pd = UI_MAP[mc]
            self.report['converted'].append({'at': where, 'max': mc, 'pd': pd, 'how': 'ui'})
            o = self.db.get(mc)
            if o and o['semantic_diff']:
                for dd in o['semantic_diff']:
                    self.warn(where, f"{mc}: {dd['text']} [{dd['basis']}]")
            if pd == 'floatatom':
                return ('floatatom', x, y, '5 0 0 0 - - - 0', 1, 1)
            return ('obj', x, y, pd + (' 1 2' if pd == 'dac~' else ''), None, None)
        if mc in ('inlet', 'outlet'):
            name = mc + ('~' if b.get('_signal') else '')
            if b.get('_signal') is None:
                self.warn(where, f'{mc}: could not tell signal or control — used control {mc}')
            self.report['converted'].append({'at': where, 'max': mc, 'pd': name, 'how': 'port (signal guessed from cords)'})
            return ('obj', x, y, name, None, None)
        if mc != 'newobj':
            return self.unconverted(where, x, y, mc, [], f'Max UI/box class "{mc}" has no converter rule')
        name, args, attrs = split_text(dollar(b.get('text', '')))
        if name in ('p', 'patcher') and 'patcher' in b:
            if self.fudi:
                return self.unconverted(where, x, y, name, args, 'subpatcher in --fudi mode (dynamic patching needs a second target canvas) — use .pd output')
            sub = args[0] if args else 'sub'
            self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': f'pd {sub}', 'how': 'subpatch'})
            return ('sub', x, y, sub, None, b['patcher'])
        if name in POLY_PORTS:
            # Max poly~/abstraction [in N]·[out~ N]: N = 바깥 입출구 번호. Pd 0.56.5 inlet/outlet(~)은 번호 인자를 받지 않고
            # (bad arguments) 순서를 x 위치로 정한다 → 글에서 번호를 버리고, patcher()가 번호 순서대로 x를 맞춘다(결함 2, 11-25).
            pdname = POLY_PORTS[name]
            self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': pdname, 'how': 'port (Max number → Pd x order)'})
            return ('obj', x, y, pdname, None, None)
        o = self.db.get(name)
        if attrs:
            self.warn(where, f'{name}: Max attributes {" ".join(attrs)} dropped (Pd has no @attributes) — check alternative messages')
        if not o:
            return self.unconverted(where, x, y, name, args, 'not in objects.json')
        if name in TYPE_FIX:
            fixed = ['f' if a in ('i', 'int') else a for a in args]
            if fixed != args:
                self.warn(where, f'{name}: Max type "i" → Pd "f" (Pd numbers are 32-bit floats)')
            args = fixed
        if name in SIG_BINOPS and args and sig_right:
            self.warn(where, f'{name} {args[0]}: right inlet gets a signal cord — argument removed so Pd accepts the signal (initial value {args[0]} only mattered before the cord)')
            args = []
        for dd in o['semantic_diff']:
            self.warn(where, f"{name}: {dd['text']} [{dd['basis']}]")
        if o['match'] in ('exact', 'near') and 'vanilla' in self.libs and mechanical(o):
            text, extra = fill(o, args)
            if extra:
                self.warn(where, f'{name}: extra Max arguments not used by the Pd template: {" ".join(extra)}')
            return self.done(where, b, text, 'vanilla', o, x, y)
        if o['pd']['cyclone'] and 'cyclone' in self.libs:
            self.need('cyclone')
            return self.done(where, b, ' '.join([o['pd']['cyclone']] + args), 'cyclone', o, x, y, keep_io=False)
        if o['pd']['else'] and 'else' in self.libs:
            self.need('else')
            self.warn(where, f"{name}: ELSE counterpart {o['pd']['else']} — arguments copied as is, ELSE argument meaning may differ")
            return self.done(where, b, ' '.join([o['pd']['else']] + args), 'else', o, x, y, keep_io=False)
        why = f"match={o['match']}; " + (o['alternative'] or 'no mechanical Pd form')
        if o['pd']['cyclone'] and 'cyclone' not in self.libs:
            why += f" (with --libs cyclone: {o['pd']['cyclone']})"
        return self.unconverted(where, x, y, name, args, why)

    def need(self, lib):
        if lib not in self.report['needs_declare']:
            self.report['needs_declare'].append(lib)

    def done(self, where, b, text, lib, o, x, y, keep_io=True):
        self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': text, 'how': lib, 'match': o['match']})
        n_in = len(o['pd']['inlets']) if keep_io and o['pd']['inlets'] is not None else None
        n_out = len(o['pd']['outlets']) if keep_io and o['pd']['outlets'] is not None else None
        return ('obj', x, y, text, n_in, n_out)

    def unconverted(self, where, x, y, name, args, why):
        self.report['unconverted'].append({'at': where, 'max': ' '.join([name] + args), 'why': why})
        return ('obj', x, y, ' '.join(['max/' + (name or 'box')] + args), None, None, 'unconverted')

    def patcher(self, p, path='', depth=0):
        if depth > 16:
            raise ValueError('subpatch depth > 16')
        boxes = [w['box'] for w in p.get('boxes', [])]
        lines = [w['patchline'] for w in p.get('lines', [])]
        index = {b['id']: i for i, b in enumerate(boxes)}
        cls = {b['id']: self.box_class(b) for b in boxes}
        sig_right = {l['destination'][0] for l in lines if l['destination'][1] == 1 and cls.get(l['source'][0], '').endswith('~')}
        for b in boxes:  # inlet/outlet: signal if it touches a ~ object
            if b.get('maxclass') in ('inlet', 'outlet'):
                touch = [cls.get(l['destination'][0] if l['source'][0] == b['id'] else l['source'][0], '') for l in lines if b['id'] in (l['source'][0], l['destination'][0])]
                b['_signal'] = any(t.endswith('~') for t in touch) if touch else None
        xfix = self.port_x_order(boxes, path)
        out, notes, io = [], [], {}
        for b in boxes:
            r = self.convert_box(b, path, b['id'] in sig_right)
            kind, x, y, text = r[0], r[1], r[2], r[3]
            if b['id'] in xfix:
                x = xfix[b['id']]
            io[b['id']] = (None, None) if kind == 'sub' else (r[4], r[5])
            if kind == 'sub':
                out.append(f'#N canvas 0 50 640 480 {text} 0;')
                out.extend(self.patcher(r[5], f"{path}/{b['id']}", depth + 1))
                out.append(f'#X restore {x} {y} pd {text};')
                continue
            out.append(f'{kind} {x} {y} {text};' if self.fudi else f'#X {kind} {x} {y} {text};')
            if len(r) > 6:
                notes.append((x, y + 24, f'max2pd: not converted — see report ({b["id"]})'))
        for l in lines:
            (s, so), (d, di) = l['source'], l['destination']
            if s not in index or d not in index:
                self.report['dropped_cords'].append({'at': path, 'cord': [s, so, d, di], 'why': 'box not found'})
                continue
            n_out, n_in = io[s][1], io[d][0]
            if (n_out is not None and so >= n_out) or (n_in is not None and di >= n_in):
                self.report['dropped_cords'].append({'at': path, 'cord': [s, so, d, di], 'why': f'Pd box has {n_out} outlets / {n_in} inlets'})
                continue
            c = f'connect {index[s]} {so} {index[d]} {di};'
            out.append(c if self.fudi else '#X ' + c)
        for x, y, t in notes:
            out.append(f'text {x} {y} {esc(t)};' if self.fudi else f'#X text {x} {y} {esc(t)};')
        return out

    def port_x_order(self, boxes, path):
        """[in N]/[in~ N](그리고 out)의 Max 번호 순서 = Pd x 순서가 되게 x를 정함. 원래 x들을 번호 순서대로 다시 나눠 주고
        (상자 자리 모음은 그대로), 같은 x는 1씩 띄움. 원래 x 순서가 이미 번호 순서면 아무것도 안 바꿈. 바꾼 것·번호 빠짐·겹침은 보고에."""
        fix = {}
        for side in ('in', 'out'):
            ports = []
            for b in boxes:
                if b.get('maxclass') != 'newobj':
                    continue
                name, args, _ = split_text(dollar(b.get('text', '')))
                if name not in (side, side + '~'):
                    continue
                where = f"{path}/{b.get('id')}"
                try:
                    num = int(float(args[0])) if args else None
                except ValueError:
                    num = None
                if num is None:
                    self.warn(where, f'{name}: no port number — ordered after numbered ports by x')
                x = int(round((b.get('patching_rect') or [0, 0])[0]))
                ports.append({'id': b['id'], 'name': name, 'num': num, 'x': x, 'at': where})
            if not ports:
                continue
            want = sorted(ports, key=lambda p: (p['num'] is None, p['num'] if p['num'] is not None else 0, p['x']))
            nums = [p['num'] for p in want if p['num'] is not None]
            dup = sorted({n for n in nums if nums.count(n) > 1})
            if dup:
                self.warn(path or '/', f'{side} ports share Max numbers {dup} (Max: one outer port; Pd: separate ports in x order) — outer port count differs')
            if nums and nums != list(range(1, len(nums) + 1)) and not dup:
                self.warn(path or '/', f'{side} port numbers {nums} have gaps — Pd numbers them 1..{len(nums)} by x, so outer cords to a higher Max number land on a lower Pd port')
            xs = sorted(p['x'] for p in ports)
            for k in range(1, len(xs)):
                if xs[k] <= xs[k - 1]:
                    xs[k] = xs[k - 1] + 1
            current = sorted(ports, key=lambda p: p['x'])
            same_x = len({p['x'] for p in ports}) == len(ports)
            if same_x and [p['id'] for p in current] == [p['id'] for p in want]:
                continue
            for p, nx in zip(want, xs):
                if nx != p['x']:
                    fix[p['id']] = nx
                    self.report['port_moves'].append({'at': p['at'], 'max': f"{p['name']} {p['num']}", 'x_from': p['x'], 'x_to': nx})
            self.warn(path or '/', f'{side} ports moved in x so Pd order = Max numbers (original x not kept: see port_moves)')
        return fix

    def convert(self, maxpat):
        if not isinstance(maxpat, dict) or not isinstance(maxpat.get('patcher'), dict):
            raise ConvertError('no-patcher', 'top level has no "patcher" object — not a .maxpat')
        try:
            body = self.patcher(maxpat['patcher'])
        except ConvertError:
            raise
        except (KeyError, TypeError, ValueError, AttributeError, IndexError) as e:
            raise ConvertError('bad-structure', f'unexpected .maxpat structure: {type(e).__name__}: {e}') from None
        if self.fudi:
            if self.report['needs_declare']:
                self.warn('', 'needs libraries: ' + ' '.join(self.report['needs_declare']) + ' (not in the app-embedded Pd yet)')
            return '\n'.join(body) + '\n'
        head = ['#N canvas 0 50 1000 800 12;']
        if self.report['needs_declare']:
            libs = ' '.join(f'-lib {lib}' for lib in self.report['needs_declare'])
            # "#X declare" 줄(불러올 때 실제로 라이브러리를 읽음)은 상자가 아니라 번호를 차지하지 않는다 → 맨 위.
            # 사람이 보도록 [declare] 상자도 넣되 모든 상자 뒤(맨 끝)에 — 앞 상자 번호가 흔들리지 않게.
            head.append(f'#X declare {libs};')
            body.append(f'#X obj 0 0 declare {libs};')
        return '\n'.join(head + body) + '\n'


def pd_to_ops(text):
    """변환한 .pd 글 → 공통 조작 계층 연산 목록(B의 desktop/patch-control.cjs 꼴, origin/claude/pd-engine 0dda1198 기준 — B가 바꾸면 따라 고침).
    create {id, kind, text, x, y, canvas?} · connect {from, outlet, to, inlet}. id = 'c<캔버스 차례>_<상자 번호>'.
    하위 패치: 부모의 create {text:'pd 이름'} 뒤에 안쪽 연산이 canvas=<그 id>로 온다(B: 이 거래에서 만든 [pd]의 id를 canvas로 씀).
    한 거래(runTx 한 번)로 보내면 물체 100개+선 100개도 한 번 부름이다(가이드 7절)."""
    stack, seq, top = [], [0], False
    cur = {'ops': [], 'n': 0, 'cid': 0}
    for ln in text.split('\n'):
        if not ln or ln.startswith('#X declare'):
            continue
        if ln.startswith('#N canvas'):
            if top:
                stack.append(cur)
                seq[0] += 1
                cur = {'ops': [], 'n': 0, 'cid': seq[0]}
            top = True
            continue
        body = ln[3:-1] if ln.startswith('#X ') else ln[:-1]
        kind, _, rest = body.partition(' ')
        if kind == 'restore':
            x, y, txt = rest.split(' ', 2)
            child, cur = cur, stack.pop()
            bid = f"c{cur['cid']}_{cur['n']}"
            cur['ops'].append({'op': 'create', 'id': bid, 'kind': 'obj', 'text': txt, 'x': int(x), 'y': int(y)})
            for o in child['ops']:
                if 'canvas' not in o:
                    o['canvas'] = bid
                cur['ops'].append(o)
            cur['n'] += 1
            continue
        if kind == 'connect':
            a, oi, b, ii = (int(v) for v in rest.split())
            cur['ops'].append({'op': 'connect', 'from': f"c{cur['cid']}_{a}", 'outlet': oi, 'to': f"c{cur['cid']}_{b}", 'inlet': ii})
            continue
        x, y, txt = (rest.split(' ', 2) + [''])[:3]
        cur['ops'].append({'op': 'create', 'id': f"c{cur['cid']}_{cur['n']}", 'kind': kind, 'text': txt, 'x': int(x), 'y': int(y)})
        cur['n'] += 1
    return cur['ops']


def main(argv=None):
    ap = argparse.ArgumentParser(description='Max .maxpat → Pure Data .pd (structure-preserving, honest report)')
    ap.add_argument('maxpat')
    ap.add_argument('-o', '--out')
    ap.add_argument('--report')
    ap.add_argument('--libs', default='vanilla')
    ap.add_argument('--fudi', action='store_true', help='dynamic-patching sentences (obj/msg/connect) for the app-embedded Pd canvas')
    ap.add_argument('--ops', action='store_true', help='JSON op list for the common patch control layer (B: desktop/patch-control.cjs runTx)')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args(argv)
    src = os.path.abspath(a.maxpat)
    for dst in (a.out, a.report):
        if dst and os.path.abspath(dst) == src:
            sys.exit('refusing to write over the input file')
        if dst and os.path.exists(dst) and not a.force:
            sys.exit(f'{dst} exists (use --force)')
    conv = Converter(load_db(), libs=[s.strip() for s in a.libs.split(',') if s.strip()], fudi=a.fudi)
    if a.ops and a.fudi:
        sys.exit('--ops and --fudi are exclusive')
    try:
        with open(src, encoding='utf-8') as f:
            raw = f.read()
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as e:
            raise ConvertError('bad-json', f'not valid JSON at line {e.lineno} column {e.colno}: {e.msg}') from None
        text = conv.convert(data)
    except (ConvertError, OSError, UnicodeDecodeError) as e:
        code = e.code if isinstance(e, ConvertError) else ('read-failed' if isinstance(e, OSError) else 'not-utf8')
        msg = e.message if isinstance(e, ConvertError) else str(e)
        err = {'ok': False, 'error': {'code': code, 'message': msg, 'file': os.path.basename(src)}, **conv.report}
        rep = json.dumps(err, ensure_ascii=False, indent=1)
        if a.report:
            with open(a.report, 'w', encoding='utf-8') as f:
                f.write(rep + '\n')
        sys.stdout.write(rep + '\n')  # 변환 글 대신 오류 보고(아무 .pd도 쓰지 않음)
        print(f'maxpat2pd: {code}: {msg}', file=sys.stderr)
        sys.exit(2)
    if a.ops:
        text = json.dumps({'ops': pd_to_ops(text), 'report': 'see --report'}, ensure_ascii=False, indent=1) + '\n'
    if a.out:
        with open(a.out, 'w', encoding='utf-8') as f:
            f.write(text)
    else:
        sys.stdout.write(text)
    rep = json.dumps({'ok': True, **conv.report}, ensure_ascii=False, indent=1)
    if a.report:
        with open(a.report, 'w', encoding='utf-8') as f:
            f.write(rep + '\n')
    r = conv.report
    print(f"converted {len(r['converted'])} · unconverted {len(r['unconverted'])} · dropped cords {len(r['dropped_cords'])} · warnings {len(r['warnings'])}", file=sys.stderr)


if __name__ == '__main__':
    main()
