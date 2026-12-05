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
- 사건 순서(SEMPORT-01, 11-25): Max는 한 출구에서 여러 입구로 갈 때 **받는 입구의 자리**로 순서를 정한다(오른쪽 → 왼쪽, 같으면 아래 → 위 —
  Cycling '74 Max 8 Tutorial 5 "Message Order and Debugging" [doc]). Pd는 선을 만든 차례로 보낸다(0.56.5 m_obj.c obj_connect가 끝에 붙임 — 공식적으로는
  "정해지지 않음") → 제어 출구 갈래가 둘 이상이면 Max 차례로 펼친 `[t a a …]`를 모든 Max 상자 뒤에 넣는다(Pd trigger는 오른쪽 → 왼쪽이 문서로 보장 ·
  사람이 보고 고칠 수 있는 보통 상자). 신호 출구 갈래는 순서가 뜻이 없어 그대로. `--order none` = 옛 동작(선 차례 그대로 — 비교 기준선).
- 의미 계약(SEMPORT-01): 보고 `semantic`에 항목(상자·사건 순서·시간)마다 exact(의미 보존)/conditional(조건부 동등)/approximate(근사)/unsupported(미지원)
  + 이유 + 근거(source/doc/run/belief). 전체 = 가장 약한 것. 진짜 엔진 대조는 app/tools/semport.test.ts(사건 열).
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
    by = {'__port_rules__': d.get('port_rules', [])}  # SEMPORT-04: 이식 규칙 기록(조건·반례·근거·다시 잴 때) — 보고 semantic.rules로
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
    if not t:
        return False
    head = t.split()[0]
    if not o['pd']['vanilla'] and not (head in ('expr', 'expr~') and o['match'] == 'exact' and not o['max']['args']):
        return False
    if head in ('expr', 'expr~', 'fexpr~'):
        # 틀에 식 자리가 있어야(고정 식 예시는 옮기기 아님) — 단, 인자 없는 Max 물체의 exact 짝(예 tanh~ → expr~ tanh($v1))은 그 식이 곧 뜻(SEMPORT-02)
        return '{' in t or (o['match'] == 'exact' and not o['max']['args'])
    return not any(k in t for k in ('[', ' + ', ' x ', '(', ')'))


def fill(o, args):
    """틀의 {이름}을 Max 인자로. '이름...' 인자는 나머지 전부."""
    tmpl = o['pd']['text']
    names = [a['name'] for a in o['max']['args']]
    vals = {}
    def put(n, v):  # DB 이름 'types/initial' = 틀 자리 {types}·{initial} 둘 다(SEMPORT-02: 전에는 [pack 0. 3000]이 인자 없는 [pack]이 됐음)
        vals[n] = v
        for part in n.split('/'):
            vals.setdefault(part, v)
    for i, n in enumerate(names):
        if n.endswith('...'):
            put(n[:-3], ' '.join(args[i:]))
            break
        if i < len(args):
            put(n, args[i])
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
    def __init__(self, db, libs=('vanilla',), fudi=False, order='max'):
        if order not in ('max', 'none'):
            raise ValueError('order must be max or none')
        self.db, self.libs, self.fudi, self.order = db, set(libs), fudi, order
        self.report = {'evidence': 'RECONSTRUCTED (objects.json rules — not opened in a real Pd engine)', 'engine_checked': False,
                       'libs': sorted(self.libs), 'converted': [], 'unconverted': [], 'dropped_cords': [], 'warnings': [], 'needs_declare': [], 'port_moves': [],
                       'event_order': [], 'order_mode': order, 'output': 'fudi' if fudi else 'pd', 'delay_lines': [], 'ports': []}
        self._port_memo, self._port_busy = {}, set()  # 하위 패치 입출구 신호 판정(11-26 남은 것 ②)
        self._tap_seq, self._taken = 0, set()  # 지연선 이름: 변환 전체에서 하나씩 발급(11-26 항목 3) · 패치에 이미 쓰인 낱말은 피함

    def warn(self, where, msg):
        self.report['warnings'].append({'at': where, 'text': msg})

    def box_class(self, b):
        mc = b.get('maxclass', '')
        if mc == 'newobj':
            return split_text(b.get('text', ''))[0]
        return mc

    def convert_box(self, b, path, sig_right, ctx):
        """→ (Pd 줄 머리 'obj'/'msg'/..., 글, Pd 입출구 수(알면) , 하위 패치). ctx = **이 캔버스의** 이웃 규칙(semantic_rules) — 호출마다 따로
        (11-26 항목 2: 전에는 self.ctx 하나를 자식이 덮고 돌려놓지 않아, 하위 패치 뒤 부모 상자의 gate·line~·tap 규칙이 사라지거나 자식 것이 샜다)."""
        mc, where = b.get('maxclass', ''), f"{path}/{b.get('id')}"
        x, y = (int(round(v)) for v in (b.get('patching_rect') or [0, 0])[:2])
        if mc == 'comment':
            t = esc(dollar(b.get('text', ''))) or '-'
            if self.fudi and re.search(r'[^\x20-\x7e]', t):  # 앱 안 Pd 글(FUDI)은 ASCII만 받음 → 주석만(소리와 무관) U+XXXX로 바꾸고 알림. 상자·메시지 글은 뜻이 바뀌므로 그대로(앱이 이유를 말함)
                t = re.sub(r'[^\x20-\x7e]', lambda m: f'U+{ord(m.group(0)):04X}', t)
                self.warn(where, 'comment has non-ASCII letters — written as U+XXXX in the FUDI text (the app-embedded Pd takes ASCII only); the .pd output keeps them')
            return ('text', x, y, t, None, None)
        if mc == 'message' and b.get('id') in ctx.get('msg_rewrite', {}):
            t2 = ctx['msg_rewrite'][b['id']]
            self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': t2, 'how': 'rule:line~-message'})
            return ('msg', x, y, esc(t2), None, None)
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
            sig, basis, srcs = b.get('_signal', (None, 'no cords', []))
            name = mc + ('~' if sig else '')
            if sig is None:
                self.warn(where, f'{mc}: could not tell signal or control ({basis}) — used control {mc}; check by hand')
            self.report['ports'].append({'at': where, 'max': mc, 'pd': name, 'signal': sig, 'basis': basis, 'sources': srcs})
            self.report['converted'].append({'at': where, 'max': mc, 'pd': name, 'how': f'port (signal from cords: {basis})'})
            return ('obj', x, y, name, None, None)
        if mc != 'newobj':
            return self.unconverted(where, x, y, mc, [], f'Max UI/box class "{mc}" has no converter rule')
        name, args, attrs = split_text(dollar(b.get('text', '')))
        if name in ('p', 'patcher') and 'patcher' in b:
            if self.fudi:
                n_in = count_boxes(b['patcher'])
                return self.unconverted(where, x, y, name, args, f'subpatcher in --fudi mode ({n_in} boxes inside not converted — dynamic patching needs a second target canvas) — use .pd output (MCP pd_port_maxpat / Pd file)')
            sub = args[0] if args else 'sub'
            self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': f'pd {sub}', 'how': 'subpatch'})
            return ('sub', x, y, sub, None, b['patcher'])
        if name in POLY_PORTS:
            # Max poly~/abstraction [in N]·[out~ N]: N = 바깥 입출구 번호. Pd 0.56.5 inlet/outlet(~)은 번호 인자를 받지 않고
            # (bad arguments) 순서를 x 위치로 정한다 → 글에서 번호를 버리고, patcher()가 번호 순서대로 x를 맞춘다(결함 2, 11-25).
            pdname = POLY_PORTS[name]
            self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': pdname, 'how': 'port (Max number → Pd x order)'})
            return ('obj', x, y, pdname, None, None)
        rule = ctx.get('objects', {}).get(b.get('id'))
        if rule:
            if rule.get('unsupported'):
                return self.unconverted(where, x, y, name, args, rule['unsupported'])
            self.report['converted'].append({'at': where, 'max': b.get('text', ''), 'pd': rule['pd'], 'how': rule['how'], 'level': rule['level'], 'why': rule['why'], 'basis': rule['basis']})
            return ('obj', x, y, rule['pd'], rule.get('n_in'), rule.get('n_out'))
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
        v = variadic_io(text) if keep_io else None
        if v:  # DB 입출구 수는 기본 인자 기준 — 인자로 수가 바뀌는 물체는 Pd 글에서 다시 셈(SEMPORT-02: 옛 규칙이 맞는 선 22개를 버렸음)
            n_in, n_out = (v[0] if v[0] is not None else n_in), (v[1] if v[1] is not None else n_out)
        return ('obj', x, y, text, n_in, n_out)

    def unconverted(self, where, x, y, name, args, why):
        self.report['unconverted'].append({'at': where, 'max': ' '.join([name] + args), 'why': why})
        return ('obj', x, y, ' '.join(['max/' + (name or 'box')] + args), None, None, 'unconverted')

    # ── 하위 패치 입출구의 신호 여부(11-26 남은 것 ② · 사용자 '코드로') ──
    # 옛 규칙: inlet/outlet 상자가 닿은 이웃 이름 끝이 `~`면 신호. [p …]·[patcher …] 이웃은 이름에 ~가 없어, 하위 패치에서 신호를 받는 outlet이
    # 제어 outlet이 됐다(진짜 Pd: "signal outlet connect to nonsignal inlet" — 선이 안 생기고 무음). 이제 선의 **출처 출구**의 종류를 본다:
    # [p] 출구 = 안쪽 outlet(x 차례 — Max·Pd 모두 입출구 차례는 x)의 판정(다단 재귀) · 하위 패치 inlet = 바깥에서 그 입구로 오는 선의 출처 ·
    # 그 밖은 저장된 outlettype → objects.json max.outlets 종류 → 이름 끝 ~(옛 규칙, 추정) 차례. 끝내 모르면 추측하지 않고 None(보고 ports·경고).
    SIGNAL_TYPES = ('signal', 'multichannelsignal', 'signal?')

    @staticmethod
    def _canvas(p):
        boxes = [w['box'] for w in p.get('boxes', [])]
        lines = [w['patchline'] for w in p.get('lines', [])]
        def xorder(mc):
            ps = [(i, b) for i, b in enumerate(boxes) if b.get('maxclass') == mc]
            ps.sort(key=lambda t: ((t[1].get('patching_rect') or [0])[0], t[0]))
            return [b['id'] for _, b in ps]
        return {'boxes': boxes, 'lines': lines, 'byid': {b['id']: b for b in boxes}, 'ins': xorder('inlet'), 'outs': xorder('outlet')}

    def _src_kind(self, cv, inlet_sig, sid, so, depth):
        """출처 상자 sid의 출구 so → ('signal'|'control'|None, 근거)."""
        b = cv['byid'].get(sid)
        if not b:
            return None, 'source box not found'
        mc = b.get('maxclass', '')
        if mc == 'inlet':
            return self._port_sig(cv, inlet_sig, sid, depth)
        name = self.box_class(b)
        if mc == 'newobj' and name in ('p', 'patcher') and isinstance(b.get('patcher'), dict) and depth < 16:
            key = id(b)
            if key not in self._port_busy:  # 하위 패치를 거쳐 되돌아오는 고리 → 이 길로는 모름
                self._port_busy.add(key)
                try:
                    child = self._canvas(b['patcher'])
                    isig = tuple(self._into(cv, inlet_sig, sid, k, depth)[0] for k in range(len(child['ins'])))
                    outs = self._sub_outs(b['patcher'], child, isig, depth + 1)
                finally:
                    self._port_busy.discard(key)
                if so < len(outs) and outs[so][0] is not None:
                    return ('signal' if outs[so][0] else 'control'), f'subpatch [{b.get("text", "")}] outlet {so}: {outs[so][1]}'
        ot = b.get('outlettype') or []
        if so < len(ot) and ot[so]:
            return ('signal' if ot[so] in self.SIGNAL_TYPES else 'control'), f'saved outlettype {ot[so]} of [{b.get("text", mc)}]'
        o = self.db.get(name)
        if o and isinstance(o['max'].get('outlets'), list) and o['max']['outlets']:
            ts = [str(t.get('type') or '') for t in o['max']['outlets']]
            ks = {('signal' in t) for t in ts if t}
            if len(ks) == 1 and all(ts):
                return ('signal' if ks.pop() else 'control'), f'objects.json {name} outlets'
            if so < len(ts) and ts[so]:
                return ('signal' if 'signal' in ts[so] else 'control'), f'objects.json {name} outlet {so}'
        if name.endswith('~'):
            return 'signal', f'[{name}] name ends with ~ (guess, not in objects.json)'
        if mc not in ('newobj', 'inlet', 'outlet'):
            return 'control', f'Max {mc} box (control)'
        return None, f'[{b.get("text", name)}] outlet {so}: no outlettype, not in objects.json, no ~'

    def _into(self, cv, inlet_sig, did, di, depth):
        """상자 did의 입구 di로 들어오는 선들 → (True|False|None, 근거, 출처 목록)."""
        ks = [(l['source'], self._src_kind(cv, inlet_sig, l['source'][0], l['source'][1], depth)) for l in cv['lines']
              if l['destination'][0] == did and l['destination'][1] == di]
        srcs = [{'from': f'{s[0]}:{s[1]}', 'kind': k[0], 'basis': k[1]} for s, k in ks]
        if any(k[0] == 'signal' for _, k in ks):
            return True, next(k[1] for _, k in ks if k[0] == 'signal'), srcs
        if ks and all(k[0] == 'control' for _, k in ks):
            return False, 'all sources control', srcs
        if not ks:
            return None, 'no cords', srcs
        return None, '; '.join(k[1] for _, k in ks if k[0] is None), srcs

    def _port_sig(self, cv, inlet_sig, bid, depth):
        """이 캔버스의 inlet 상자(Pd inlet~ 여부) → ('signal'|'control'|None, 근거). 바깥에서 신호가 오면 신호 · 아니면 옛 규칙(안쪽 이웃 이름 ~)."""
        sig, basis, _ = self._inlet_decision(cv, inlet_sig, bid, depth)
        return (None if sig is None else ('signal' if sig else 'control')), basis

    def _inlet_decision(self, cv, inlet_sig, bid, depth):
        k = cv['ins'].index(bid) if bid in cv['ins'] else -1
        outer = inlet_sig[k] if inlet_sig is not None and 0 <= k < len(inlet_sig) else None
        if outer:
            return True, 'parent cord into this inlet is signal', []
        touch = [self.box_class(cv['byid'][l['destination'][0]]) for l in cv['lines'] if l['source'][0] == bid and l['destination'][0] in cv['byid']]
        if any(t.endswith('~') for t in touch):
            return True, 'feeds a ~ object inside', []
        if outer is False:
            return False, 'parent cords into this inlet are control', []
        if touch:
            return False, 'feeds only control objects inside' + (' (no parent cord)' if inlet_sig is not None else ''), []
        return None, 'no cords', []

    def _sub_outs(self, p, child, isig, depth):
        key = (id(p), isig)
        if key not in self._port_memo:
            self._port_memo[key] = [self._into(child, isig, oid, 0, depth) for oid in child['outs']]
        return self._port_memo[key]

    def patcher(self, p, path='', depth=0, inlet_sig=None):
        if depth > 16:
            raise ValueError('subpatch depth > 16')
        cv = self._canvas(p)
        boxes, lines = cv['boxes'], cv['lines']
        index = {b['id']: i for i, b in enumerate(boxes)}
        cls = {b['id']: self.box_class(b) for b in boxes}
        sig_right = {l['destination'][0] for l in lines if l['destination'][1] == 1 and cls.get(l['source'][0], '').endswith('~')}
        for b in boxes:  # inlet/outlet: 선의 출처 종류로(하위 패치 안까지) — 위 주석
            if b.get('maxclass') == 'outlet':
                b['_signal'] = self._into(cv, inlet_sig, b['id'], 0, depth)
            elif b.get('maxclass') == 'inlet':
                b['_signal'] = self._inlet_decision(cv, inlet_sig, b['id'], depth)
        xfix = self.port_x_order(boxes, path)
        ctx = self.semantic_rules(boxes, lines, cls, path)  # 이 캔버스 것 — 자식 재귀가 덮지 못하게 지역 변수
        out, notes, io = [], [], {}
        for b in boxes:
            r = self.convert_box(b, path, b['id'] in sig_right, ctx)
            kind, x, y, text = r[0], r[1], r[2], r[3]
            if b['id'] in xfix:
                x = xfix[b['id']]
            io[b['id']] = (None, None) if kind == 'sub' else (r[4], r[5])
            if kind == 'sub':
                out.append(f'#N canvas 0 50 640 480 {text} 0;')
                n_ins = len(self._canvas(r[5])['ins'])
                isig = tuple(self._into(cv, inlet_sig, b['id'], k, depth)[0] for k in range(n_ins))
                out.extend(self.patcher(r[5], f"{path}/{b['id']}", depth + 1, isig))
                out.append(f'#X restore {x} {y} pd {text};')
                continue
            out.append(f'{kind} {x} {y} {text};' if self.fudi else f'#X {kind} {x} {y} {text};')
            if len(r) > 6:
                notes.append((x, y + 24, f'max2pd: not converted - see report ({b["id"]})'))  # ASCII만(앱 안 Pd 글은 ASCII만 받음 — 11-26 e2e: '—' 하나로 '패치 고치기'가 거절됐음)
        kept = []
        for l in lines:
            (s, so), (d, di) = l['source'], l['destination']
            if s not in index or d not in index:
                self.report['dropped_cords'].append({'at': path, 'cord': [s, so, d, di], 'why': 'box not found'})
                continue
            n_out, n_in = io[s][1], io[d][0]
            if (s, d) in ctx.get('paired_cords', set()):
                self.report.setdefault('paired_cords', []).append({'at': path, 'cord': [s, so, d, di], 'how': 'tapin~ → tapout~ cord became a shared delay-line name (Pd pairs by name)'})
                continue
            if (n_out is not None and so >= n_out) or (n_in is not None and di >= n_in):
                self.report['dropped_cords'].append({'at': path, 'cord': [s, so, d, di], 'why': f'Pd box has {n_out} outlets / {n_in} inlets'})
                continue
            kept.append((s, so, d, di))
        byid = {b['id']: b for b in boxes}
        conns, n_extra = [], len(boxes)
        groups = {}
        for c in kept:
            groups.setdefault((c[0], c[1]), []).append(c)
        done_groups = set()
        for c in kept:
            key = (c[0], c[1])
            grp = groups[key]
            if len(grp) < 2:
                conns.append((index[c[0]], c[1], index[c[2]], c[3]))
                continue
            if key in done_groups:
                continue
            done_groups.add(key)
            rows = self.fan_out(path, byid, cls, key, grp, lambda sid, so: self._src_kind(cv, inlet_sig, sid, so, depth))
            if rows is None:  # 신호·모름·--order none → 선 차례 그대로
                conns.extend((index[g[0]], g[1], index[g[2]], g[3]) for g in grp)
                continue
            src = byid[key[0]]
            sx, sy, _, sh = (list(src.get('patching_rect') or [0, 0, 0, 22]) + [0, 22])[:4]
            n = len(rows)
            tx, ty = int(round(sx)), int(round(sy + (sh or 22) + 4))
            out.append(f'obj {tx} {ty} t' + ' a' * n + ';' if self.fudi else f'#X obj {tx} {ty} t' + ' a' * n + ';')
            ti = n_extra
            n_extra += 1
            conns.append((index[key[0]], key[1], ti, 0))
            for k, g in enumerate(rows):  # rows = Max 차례(처음 받는 곳이 먼저) → trigger 오른쪽 출구부터
                conns.append((ti, n - 1 - k, index[g[2]], g[3]))
        swap = ctx.get('inlet_swap', {})
        rid = {v: k for k, v in index.items()}
        for a, ao, b, bi in conns:
            bi = swap.get(rid.get(b), {}).get(bi, bi)  # Max 입구 번호 → Pd 입구 번호(예 gate ↔ spigot)
            c = f'connect {a} {ao} {b} {bi};'
            out.append(c if self.fudi else '#X ' + c)
        for x, y, t in notes:
            out.append(f'text {x} {y} {esc(t)};' if self.fudi else f'#X text {x} {y} {esc(t)};')
        return out

    def semantic_rules(self, boxes, lines, cls, path):
        """SEMPORT-02: 상자 하나가 아니라 **이웃과 함께** 뜻이 정해지는 Max 원리 — 바깥 선을 보고 Pd 구조를 정한다.
        - tapin~/tapout~(지연·되먹임): Max는 선으로 짝을 짓고 Pd delwrite~/delread~는 **이름**으로 짓는다 → 짝마다 다른 이름 `$0-tap<번호>`.
          옛 규칙(모두 `$0-dl`)은 여러 짝이 한 지연선에 겹쳐 쓰고(`multiply defined` 경고뿐) `delread4~ $0-dl 31.7`의 31.7은 Pd가 버려
          지연이 0이 됐다(진짜 Pd 확인 11-25). float 지연(인자·수) → `delread~ 이름 ms`(조건부: 표본 반올림), 신호 지연 → `delread4~`(근사: 4점 보간 ≠ Max 선형).
        - line~(envelope): Pd 짝은 vline~(표본 정확 시작). Max의 "목표 시간 목표 시간 …" 한 목록 = 여러 구간 → vline~에는
          "목표 시간 지연"을 쉼표로 이어 써야 함 → **글자로 정해진 메시지 상자**는 그 꼴로 다시 씀(그 상자가 line~에만 갈 때). [pack a b]처럼
          두 원소 목록만 오는 곳은 그대로. 그 밖(원소 수를 모르는 목록)은 조건부(셋 이상이면 첫 구간만). 끝 bang 출구(1)는 Pd에 없음 → 그 선은 미지원.
          cyclone을 허락하면 cyclone/line~(Max 판 그대로)를 먼저 쓴다(옛 규칙)."""
        ctx = {'objects': {}, 'msg_rewrite': {}, 'paired_cords': set()}
        byid = {b['id']: b for b in boxes}
        def argv(b):
            return split_text(dollar(b.get('text', '')))[1] if b.get('maxclass') == 'newobj' else []
        # ── tapin~/tapout~ ──
        if 'vanilla' in self.libs:
            for b in boxes:
                if cls.get(b['id']) != 'tapin~':
                    continue
                name = self.delay_name()
                a = argv(b)
                dl = {'name': name, 'tapin': f"{path}/{b['id']}", 'tapin_max': b.get('text', ''), 'tapout': []}
                self.report['delay_lines'].append(dl)
                ctx['objects'][b['id']] = {'pd': f"delwrite~ {name} {a[0] if a else 0}".strip(), 'how': 'rule:tapin~→delwrite~', 'n_in': 1, 'n_out': 0,
                                           'level': 'exact', 'basis': 'source+run', 'why': f'one delay line per tapin~ (name {name}, unique in the whole conversion — subpatches share $0); Pd pairs delwrite~/delread~ by name'}
                for l in lines:
                    if l['source'][0] != b['id']:
                        continue
                    d = byid.get(l['destination'][0])
                    if not d or cls.get(d['id']) != 'tapout~':
                        continue
                    ctx['paired_cords'].add((b['id'], d['id']))
                    dl['tapout'].append(f"{path}/{d['id']}")
                    taps = argv(d)
                    others = [m for m in lines if m['destination'][0] == d['id'] and m['source'][0] != b['id']]
                    sig = [m for m in others if self.outlet_kind(byid.get(m['source'][0]), m['source'][1], cls) in ('signal', 'signal?')]
                    if len(taps) > 1:
                        ctx['objects'][d['id']] = {'unsupported': f'tapout~ with {len(taps)} taps (Pd needs one delread~ per tap and separate outlets) — not converted yet'}
                    elif sig:
                        ctx['objects'][d['id']] = {'pd': f'delread4~ {name}', 'how': 'rule:tapout~(signal)→delread4~', 'n_in': 1, 'n_out': 1, 'level': 'approximate', 'basis': 'doc',
                                                   'why': 'signal delay time → delread4~ (4-point interpolation; Max tapout~ interpolates linearly) — argument dropped'}
                    else:
                        ms = taps[0] if taps else '0'
                        ctx['objects'][d['id']] = {'pd': f'delread~ {name} {ms}', 'how': 'rule:tapout~(float)→delread~', 'n_in': 1, 'n_out': 1, 'level': 'conditional', 'basis': 'source+run',
                                                   'why': f'fixed/float delay {ms} ms → delread~ (no interpolation; Pd rounds to whole samples; feedback through it needs >= one 64-sample block)'}
            for b in boxes:  # 짝 없는 tapout~
                if cls.get(b['id']) == 'tapout~' and b['id'] not in ctx['objects']:
                    ctx['objects'][b['id']] = {'unsupported': 'tapout~ without a tapin~ cord — no delay line to read'}
        # ── gate 1 → spigot(입구 맞바꿈) ──
        if 'vanilla' in self.libs:
            for b in boxes:
                if cls.get(b['id']) != 'gate':
                    continue
                a = argv(b)
                if a[:1] != ['1'] or len(a) > 2:
                    continue  # gate N>1(여러 출구)는 아직 못 옮김(옛 규칙대로 미지원)
                init = a[1] if len(a) == 2 else '0'
                ctx['objects'][b['id']] = {'pd': 'spigot' + ('' if init in ('0', '0.') else ' 1'), 'how': 'rule:gate 1→spigot', 'n_in': 2, 'n_out': 1, 'level': 'conditional', 'basis': 'doc',
                                           'why': 'Max gate 1: left = open/close, right = data → Pd [spigot]: left = data, right = open/close — cords swapped. Holds for control 0/nonzero; Max gate with numbers > 1 or bang in the left inlet: not checked on Max'}
                ctx.setdefault('inlet_swap', {})[b['id']] = {0: 1, 1: 0}
        # ── line~ ──
        if 'vanilla' in self.libs and 'cyclone' not in self.libs:
            for b in boxes:
                if cls.get(b['id']) != 'line~':
                    continue
                a = argv(b)
                notes = []
                level = 'conditional'
                if a and a[0] not in ('0', '0.', '0.0'):
                    notes.append(f'initial value {a[0]} not kept (vline~ starts at 0 until the first message)')
                    level = 'approximate'
                for l in lines:
                    if l['destination'][0] != b['id'] or l['destination'][1] != 0:
                        continue
                    sb = byid.get(l['source'][0])
                    if not sb:
                        continue
                    if sb.get('maxclass') == 'message':
                        dests = [m['destination'][0] for m in lines if m['source'][0] == sb['id']]
                        t = dollar(sb.get('text', ''))
                        new = line_msg(t)
                        if new is None:
                            notes.append(f'message "{t}" has words vline~ does not know — left as is')
                            level = 'approximate'
                        elif all(cls.get(x) == 'line~' for x in dests):
                            if new != t:
                                ctx['msg_rewrite'][sb['id']] = new
                        else:
                            notes.append(f'message "{t}" also feeds other boxes — not rewritten; multi-pair lists play only the first segment')
                            level = 'approximate'
                    elif cls.get(sb['id']) == 'pack' and len(argv(sb)) == 2:
                        pass  # 늘 "목표 시간" 두 원소
                    else:
                        notes.append(f'list length from {cls.get(sb["id"]) or sb.get("maxclass")} unknown — lists of 3+ numbers play only their first segment in vline~')
                ctx['objects'][b['id']] = {'pd': 'vline~', 'how': 'rule:line~→vline~', 'n_in': 3, 'n_out': 1, 'level': level, 'basis': 'doc+run+max',
                                           'why': 'Max line~ "target time ..." segments → vline~ "target time delay" chained; same formula; measured only for a 2-segment literal message (1 2 0 405) at 44.1 kHz: Max 9 one PC recording (AIX-2, re-judged 2026-11-26 with a line-fit judge tested on synthetic waveforms) peak and zero times within ±1 sample of the formula (Max decay ramp ~0.47 sample earlier than Pd vline~), largest shape gap 0.0022 at the segment corner (Max sets the target on the last sample of a segment); not checked: other sample rates, signal vector sizes, Max version/overdrive, longer segment lists, retriggering mid-ramp (the earlier "1.7 samples apart" came from a threshold bias in the old judge, not from the engines)' + ('; ' + '; '.join(notes) if notes else '')}
        return ctx

    def delay_name(self):
        """변환 전체에서 겹치지 않는 지연선 이름. 하위 패치(pd …)는 부모의 $0을 같이 쓰므로 캔버스 안 번호로는 형제·부모끼리 같은 이름이 났다
        (11-26 항목 3 — 진짜 Pd에서 multiply defined · 서로 다른 지연선이 한 버퍼를 씀). 발급 차례 = 변환 차례(같은 입력 → 같은 이름)."""
        while True:
            name = f'$0-tap{self._tap_seq}'
            self._tap_seq += 1
            if name not in self._taken:
                self._taken.add(name)
                return name

    def outlet_kind(self, b, so, cls):
        if not b:
            return None
        ot = b.get('outlettype') or []
        if so < len(ot) and ot[so]:
            return ot[so]
        return 'signal?' if cls.get(b['id'], '').endswith('~') else None

    @staticmethod
    def inlet_xy(b, inlet):
        """Max 입구 자리(받는 입구의 자리가 순서를 정함 — 선 모양 아님 [doc]). 입구 i = 상자 왼쪽 + i·(폭−7)/(입구 수−1)."""
        x, y, w = (list(b.get('patching_rect') or [0, 0, 0]) + [0, 0, 0])[:3]
        n = int(b.get('numinlets') or 1)
        return (x + (inlet * (w - 7) / (n - 1) if n > 1 else 0), y)

    def fan_out(self, path, byid, cls, key, grp, src_kind=None):
        """한 출구 → 여러 입구. Max 차례(오른쪽 → 왼쪽, 같으면 아래 → 위)로 줄 세운 연결들 또는 None(그대로 두기)."""
        s, so = key
        src = byid[s]
        where = f"{path}/{s}"
        ot = (src.get('outlettype') or [])
        kind = ot[so] if so < len(ot) else None
        if kind is None and src.get('maxclass') == 'newobj':
            kind = 'signal?' if cls.get(s, '').endswith('~') else None
        if src_kind and (src.get('maxclass') == 'inlet' or (cls.get(s) in ('p', 'patcher') and 'patcher' in src)):
            k, _ = src_kind(s, so)  # 하위 패치 출구·하위 패치 inlet: 이름에 ~가 없어도 안/바깥이 신호면 신호 갈래([t a …]를 끼우면 Pd 신호선이 끊김)
            if k == 'signal':
                kind = 'signal'
        if kind in ('signal', 'multichannelsignal'):
            return None  # 신호 갈래: 더하기·DSP 정렬이라 차례가 뜻이 없음
        pd_order = [f"{g[2]}:{g[3]}" for g in grp]
        rows = sorted(grp, key=lambda g: tuple(-v for v in self.inlet_xy(byid[g[2]], g[3])))
        max_order = [f"{g[2]}:{g[3]}" for g in rows]
        pos = [self.inlet_xy(byid[g[2]], g[3]) for g in rows]
        tie = len(set(pos)) < len(pos)
        ent = {'at': where, 'outlet': so, 'max_order': max_order, 'pd_cord_order': pd_order, 'same_as_cords': max_order == pd_order}
        if kind == 'signal?':
            ent.update(action='kept-cord-order', level='conditional', why='outlet type not saved and box is a ~ object — assumed signal (no trigger); if it is a control outlet, Pd order = cord creation order')
            self.report['event_order'].append(ent)
            return None
        if self.order == 'none':
            ent.update(action='kept-cord-order', level='conditional',
                       why='--order none: Pd sends in cord creation order (m_obj.c obj_connect appends; documented as undefined) — matches Max only by chance' + ('' if not ent['same_as_cords'] else ' (here the cord order happens to equal Max order)'))
            self.report['event_order'].append(ent)
            return None
        ent.update(action='trigger-inserted', trigger_outlets=len(rows),
                   level='conditional' if tie else 'exact',
                   why=('two receiving inlets at the same place — Max order between them is not documented' if tie else
                        'fan-out expanded into [t a …] in Max order (right-to-left, then bottom-to-top of receiving inlets [doc]); Pd trigger fires right-to-left [doc]'))
        self.report['event_order'].append(ent)
        return rows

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
            self._taken = used_words(maxpat['patcher'])
            body = self.patcher(maxpat['patcher'])
        except ConvertError:
            raise
        except (KeyError, TypeError, ValueError, AttributeError, IndexError) as e:
            raise ConvertError('bad-structure', f'unexpected .maxpat structure: {type(e).__name__}: {e}') from None
        self.report['semantic'] = semantic(self.report, self.db)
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


def walk_boxes(p, depth=0):
    if depth > 16 or not isinstance(p, dict):
        return
    for w in p.get('boxes', []) or []:
        b = w.get('box') if isinstance(w, dict) else None
        if isinstance(b, dict):
            yield b
            if isinstance(b.get('patcher'), dict):
                yield from walk_boxes(b['patcher'], depth + 1)


def count_boxes(p):
    return sum(1 for _ in walk_boxes(p))


def used_words(p):
    """패치 전체(하위 패치 포함)의 상자 글 낱말(#0 → $0) — 새로 짓는 이름이 사람이 쓴 이름과 겹치지 않게."""
    return {t for b in walk_boxes(p) for t in dollar(str(b.get('text', ''))).replace(',', ' ').replace(';', ' ').split()}


def variadic_io(text):
    """인자로 입출구 수가 바뀌는 Pd vanilla 물체 → (입구 수, 출구 수) 또는 None. 근거: Pd 0.56.5 소스
    x_connective.c(trigger_new: 인자 없으면 2 · route_new: 인자 없으면 1개 → 출구 = 인자+1 · pack/unpack: 없으면 2 · select: 출구 = 인자+1,
    인자 하나면 오른쪽 입구) · x_vexp_if.c(expr: 입구 = 가장 큰 $f/$i/$s/$v 번호(없으면 1), 출구 = ';'로 나뉜 식 수). 진짜 엔진 대조는 convert-check(연결 엔진=파일)."""
    toks = text.split()
    if not toks:
        return None
    name, args = toks[0], toks[1:]
    n = len(args)
    if name in ('trigger', 't'):
        return (1, n or 2)
    if name == 'route':
        return (1 if n else 2, (n or 1) + 1)
    if name == 'pack':
        return (n or 2, 1)
    if name == 'unpack':
        return (1, n or 2)
    if name in ('select', 'sel'):
        return (2 if n <= 1 else 1, (n or 1) + 1)
    if name in ('expr', 'expr~', 'fexpr~'):
        body = ' '.join(args)
        idx = [int(m) for m in re.findall(r'\$[fisvx](\d+)', body)]
        parts = [q for q in re.split(r'(?<!\\);', body) if q.strip()]
        return (max(idx) if idx else 1, max(len(parts), 1))
    return None


NUM = re.compile(r'^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$|^\$\d+$')


def line_msg(text):
    """Max line~ 메시지 → vline~ 메시지. 쉼표 조각마다: 수 하나 = 바로 감 · "목표 시간 목표 시간 …" = 구간마다 "목표 시간 앞 시간들의 합".
    모르는 낱말(stop 말고)이 있으면 None. ';'로 시작하는 보내기 조각은 그대로."""
    parts, out = [p.strip() for p in text.split(',')], []
    for p in parts:
        toks = p.split()
        if not toks or p.startswith(';'):
            out.append(p)
            continue
        if toks == ['stop']:
            out.append('stop')
            continue
        if not all(NUM.match(t) for t in toks):
            return None
        if len(toks) <= 2:
            out.append(' '.join(toks))
            continue
        if any(t.startswith('$') for t in toks):
            return None
        pairs = [toks[i:i + 2] for i in range(0, len(toks), 2)]
        acc = 0.0
        for tg in pairs:
            if len(tg) == 1:
                tg = tg + ['0']
            out.append(f"{tg[0]} {tg[1]} {fmt(acc)}" if acc else f"{tg[0]} {tg[1]}")
            acc += float(tg[1])
    return ', '.join(out)


def fmt(v):
    return str(int(v)) if float(v).is_integer() else repr(round(v, 6))


LEVELS = ('exact', 'conditional', 'approximate', 'unsupported')
LEVEL_KO = {'exact': '의미 보존', 'conditional': '조건부 동등', 'approximate': '근사', 'unsupported': '미지원'}


def semantic(rep, db):
    """의미 계약 요약(SEMPORT-01) — 상자·사건 순서·시간 항목마다 네 분류 + 이유 + 근거. 전체 = 가장 약한 것(미지원이 있으면 의미 보존이라 하지 않음).
    근거: doc(공식 문서) · source(소스를 읽음) · belief(DB의 모형 지식 — 확인 전) · rule(이 변환기 규칙). 진짜 엔진 대조(run)는 시험이 따로 붙인다."""
    items = []
    for c in rep['converted']:
        how, at = c['how'], c['at']
        if how == 'vanilla':
            o = db.get(split_text(c['max'])[0]) if c['max'] else None
            diffs = [f"{d['text']} [{d['basis']}]" for d in (o['semantic_diff'] if o else [])]
            lv = 'exact' if c.get('match') == 'exact' else 'conditional'
            items.append({'at': at, 'aspect': 'object', 'max': c['max'], 'pd': c['pd'], 'level': lv,
                          'why': ('objects.json match=exact' if lv == 'exact' else 'objects.json match=near — holds under: ' + ' | '.join(diffs[:3])),
                          'basis': 'db:' + ','.join(sorted({d['basis'] for d in (o['semantic_diff'] if o else [])}) or ['none'])})
        elif how.startswith('rule:') and 'level' in c:
            items.append({'at': at, 'aspect': 'object', 'max': c['max'], 'pd': c['pd'], 'level': c['level'], 'why': c['why'], 'basis': c['basis'], 'rule': how})
        elif how == 'rule:line~-message':
            items.append({'at': at, 'aspect': 'object', 'max': c['max'], 'pd': c['pd'], 'level': 'exact', 'why': 'Max line~ segment list rewritten as chained vline~ segments (same targets and times)', 'basis': 'doc+run', 'rule': how})
        elif how == 'cyclone':
            items.append({'at': at, 'aspect': 'object', 'max': c['max'], 'pd': c['pd'], 'level': 'conditional', 'why': 'cyclone is a Max-compatibility clone — not run against Max here', 'basis': 'doc'})
        elif how == 'else':
            items.append({'at': at, 'aspect': 'object', 'max': c['max'], 'pd': c['pd'], 'level': 'approximate', 'why': 'ELSE counterpart; argument meaning may differ', 'basis': 'belief'})
        elif how == 'ui':
            items.append({'at': at, 'aspect': 'object', 'max': c['max'], 'pd': c['pd'], 'level': 'conditional', 'why': 'UI box → Pd GUI (number types, ranges, display differ)', 'basis': 'belief'})
        else:  # message · subpatch · port
            items.append({'at': at, 'aspect': 'object', 'max': c['max'], 'pd': c['pd'], 'level': 'exact', 'why': how, 'basis': 'rule'})
    for w in rep['warnings']:
        if 'message to Max' in w['text']:
            items.append({'at': w['at'], 'aspect': 'object', 'level': 'unsupported', 'why': w['text'], 'basis': 'rule'})
    for u in rep['unconverted']:
        items.append({'at': u['at'], 'aspect': 'object', 'max': u['max'], 'level': 'unsupported', 'why': u['why'], 'basis': 'db'})
    for d in rep['dropped_cords']:
        items.append({'at': d['at'], 'aspect': 'cord', 'level': 'unsupported', 'why': f"cord {d['cord']} dropped: {d['why']}", 'basis': 'rule'})
    for e in rep['event_order']:
        items.append({'at': e['at'], 'aspect': 'event-order', 'level': e['level'], 'why': e['why'], 'basis': 'doc',
                      'max_order': e['max_order'], 'pd': e['action'], **({'rule': 'fan-out-order'} if e['action'] == 'trigger-inserted' else {})})
    if any(c['pd'].split(' ')[0].endswith('~') for c in rep['converted'] if c.get('pd')):
        items.append({'at': '/', 'aspect': 'time', 'level': 'conditional', 'basis': 'doc',
                      'why': 'sample rate and Max signal vector size are not stored in .maxpat — compare at the same rate; Pd block = 64 (block-quantized events like line~/sig~ land on 64-sample boundaries)'})
    worst = max((LEVELS.index(i['level']) for i in items), default=0)
    count = {lv: sum(1 for i in items if i['level'] == lv) for lv in LEVELS}
    known = {r['id']: r for r in (db.get('__port_rules__') or [])}
    used = sorted({i['rule'] for i in items if i.get('rule')})
    rules = [known.get(u, {'id': u, 'missing': 'rule used by the converter but not recorded in objects.json port_rules'}) for u in used]
    return {'overall': LEVELS[worst], 'overall_ko': LEVEL_KO[LEVELS[worst]], 'count': count, 'items': items, 'rules': rules,
            'engine_checked': False, 'note': 'levels are claims from rules/docs; engine trace comparison is separate (app/tools/semport.test.ts)'}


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
    ap.add_argument('--order', default='max', choices=('max', 'none'), help='max: expand control fan-outs into [t a ..] in Max order (default) · none: keep cord order (baseline)')
    a = ap.parse_args(argv)
    src = os.path.abspath(a.maxpat)
    for dst in (a.out, a.report):
        if dst and os.path.abspath(dst) == src:
            sys.exit('refusing to write over the input file')
        if dst and os.path.exists(dst) and not a.force:
            sys.exit(f'{dst} exists (use --force)')
    conv = Converter(load_db(), libs=[s.strip() for s in a.libs.split(',') if s.strip()], fudi=a.fudi, order=a.order)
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
        conv.report['output'] = 'ops'  # 연산 = 같은 변환의 .pd 글을 옮긴 것 — 글도 함께 실어 보고·글·연산이 한 변환에서 나옴(11-26 항목 1)
        text = json.dumps({'ops': pd_to_ops(text), 'pd': text, 'report': 'see --report'}, ensure_ascii=False, indent=1) + '\n'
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
    print(f"converted {len(r['converted'])} · unconverted {len(r['unconverted'])} · dropped cords {len(r['dropped_cords'])} · warnings {len(r['warnings'])} · fan-outs ordered {sum(1 for e in r['event_order'] if e['action'] == 'trigger-inserted')} · semantic {r['semantic']['overall']}", file=sys.stderr)


if __name__ == '__main__':
    main()
