"""가짜 TouchDesigner — fake-sdk 등급 시험용. **진짜 TouchDesigner가 아니다.**

우리 스크립트(integrations/touchdesigner_setup.py와 그것이 만드는 DAT 글)를 *바꾸지 않고* 그대로 실행해,
우리 쪽 논리(무엇을 만들고, 무엇을 거절하고, 무엇을 보내는지)를 확인한다.
TD 자체의 동작(실제 파라미터 이름·모드·GPU·JPEG·쿡 순서)은 확인하지 **못한다** — 그것은 real-app 등급
(docs/working/REAL_APP_CHECKLIST.md, 사용자 Windows)에서만 확인된다.

엄격함: KNOWN에 있는 OP 종류는 거기 적힌 파라미터만 있다(없는 이름을 쓰면 AttributeError, TD와 같다).
목록은 Derivative 공식 OP 문서(2026-11-04 확인)와 사용자 실제 TD에서 이미 돈 것에서 왔다. 목록에 없는
종류(가져온 조각이 만드는 levelTOP 등)는 아무 파라미터나 받는다.
"""
import re
import types

COMMON_TOP = {'outputresolution', 'resolutionw', 'resolutionh'}
KNOWN = {
    'oscinDAT': {'active', 'port', 'localaddress', 'callbacks'},
    'constantCHOP': {'name0', 'value0'},
    'speedCHOP': set(),
    'constantTOP': {'colorr', 'colorg', 'colorb'} | COMMON_TOP,
    'chopexecuteDAT': {'active', 'executeloc', 'fromop', 'chops', 'channel', 'offtoon', 'whileon', 'ontooff', 'whileoff', 'valuechange', 'freq'},
    'executeDAT': {'active', 'executeloc', 'fromop', 'start', 'create', 'exit', 'framestart', 'frameend', 'playstatechange', 'devicechange'},
    'noiseTOP': {'period', 'mono', 'tx', 'ty', 'tz'} | COMMON_TOP,
    'transformTOP': {'rotate', 'extend'} | COMMON_TOP,
    'nullTOP': COMMON_TOP,
    'resolutionTOP': COMMON_TOP,
    'selectTOP': {'top'} | COMMON_TOP,
    'selectCHOP': {'chop'},
    'selectSOP': {'sop'},
    'audiooscillatorCHOP': {'frequency', 'amp'},
    'audiodeviceoutCHOP': {'active'},
    'textDAT': set(),
    'baseCOMP': set(),
    'scriptTOP': {'callbacks'} | COMMON_TOP,
    # prefit: ASSUMPTION(2026-11-08) Composite TOP 'Pre-Fit Overlay'의 이름 — 실제 TD에서 확인할 것
    'compositeTOP': {'operand', 'prefit'} | COMMON_TOP,
}
OP_PARS = {'top', 'chop', 'chops', 'sop'}  # OP를 가리키는 파라미터: eval()은 OP(없으면 '')를 돌려준다(TD와 같다)
FAMILY = re.compile(r'(TOP|CHOP|SOP|DAT|COMP|MAT)$')


class ParMode:
    def __init__(self, name):
        self.name = name

    def __str__(self):
        return 'ParMode.' + self.name


class Par:
    def __init__(self, owner, name):
        self.owner, self.name, self.label = owner, name, name.capitalize()
        self._val, self._expr, self.isDefault, self.mode = 0, None, True, ParMode('CONSTANT')
        self.isOP = name in OP_PARS or name in ('dat', 'callbacks')

    def reset(self):  # TD: 기본값으로(이 가짜의 기본값은 0)
        self._val, self._expr, self.isDefault, self.mode = 0, None, True, ParMode('CONSTANT')

    @property
    def val(self):
        return self._val

    @val.setter
    def val(self, v):
        self._val, self._expr, self.isDefault, self.mode = v, None, False, ParMode('CONSTANT')

    @property
    def expr(self):
        return self._expr

    @expr.setter
    def expr(self, e):
        self._expr, self.isDefault, self.mode = e, False, ParMode('EXPRESSION')

    def eval(self):
        if self._expr is not None:
            return 1.0  # 식은 계산하지 않는다(TD 식 언어를 흉내 내지 않음) — 시험은 식 값에 기대지 말 것
        if isinstance(self._val, Op):
            return self._val if self._val.alive else ''
        if self.name in OP_PARS and isinstance(self._val, str) and self._val:
            found = self.owner.parent().op(self._val)
            return found if found is not None else ''
        return self._val


class ParNS:
    def __init__(self, owner):
        object.__setattr__(self, '_o', owner)

    def __getattr__(self, name):
        o = self._o
        if name.startswith('__'):
            raise AttributeError(name)
        if name not in o._pars:
            if o.OPType in KNOWN and name not in KNOWN[o.OPType]:
                raise AttributeError("%s has no parameter '%s'" % (o.OPType, name))
            o._pars[name] = Par(o, name)
        return o._pars[name]

    def __setattr__(self, name, value):
        getattr(self, name).val = value


class Connector:
    def __init__(self, owner, index):
        self.owner, self.index = owner, index

    def connect(self, target):
        while len(self.owner._in) <= self.index:
            self.owner._in.append(None)
        self.owner._in[self.index] = target

    def disconnect(self):
        if self.index < len(self.owner._in):
            self.owner._in[self.index] = None


class OutConnector:
    def __init__(self, owner):
        self.owner = owner

    def connect(self, target):  # TD: 출력 연결은 대상의 다음 빈 입력이 된다
        target._in.append(self.owner)


class Channel:
    def __init__(self, op_, name):
        self.op, self.name = op_, name

    def eval(self):
        par = self.op._pars.get('value0')
        return float(par.eval()) if par is not None and isinstance(par.eval(), (int, float)) else 0.0


class Op:
    def __init__(self, td, typ, name, parent):
        self.td, self.OPType, self.name, self._parent = td, typ, name, parent
        self.family = FAMILY.search(typ).group(1) if FAMILY.search(typ) else 'COMP'
        self.path = '/' if parent is None else parent.path.rstrip('/') + '/' + name
        self._in, self._pars, self._kids, self._store = [], {}, {}, {}
        self.nodeX = self.nodeY = 0
        self.text = ''
        self.alive = True
        self.cooks = 0
        td.ops[self.path] = self
        if parent is not None:
            parent._kids[name] = self

    @property
    def valid(self):  # TD: 지워진 OP는 valid=False
        return self.alive

    @property
    def time(self):  # TD: 이 OP가 따르는 시간 COMP(가짜는 하나뿐: td.time.play)
        return self.td.time

    # ---- 그물 ----
    @property
    def inputs(self):
        return [i for i in self._in if i is not None and i.alive]

    @property
    def inputConnectors(self):
        if self.family == 'COMP':
            return []
        if self.OPType == 'compositeTOP':  # 여러 입력 TOP: 이어진 것 + 빈 것 하나
            return [Connector(self, i) for i in range(len(self.inputs) + 1)]
        return [Connector(self, 0)]

    @property
    def outputConnectors(self):
        return [OutConnector(self)]

    # ---- 파라미터 ----
    @property
    def children(self):  # TD: COMP.children = 안의 OP 목록
        return [c for c in self._kids.values() if c.alive]

    @property
    def par(self):
        return ParNS(self)

    def pars(self):
        return list(self._pars.values())

    # ---- 찾기·만들기 ----
    def parent(self):
        return self._parent

    def op(self, name):
        return self.td.find(name, self)

    def create(self, typ, name):
        typ = typ if isinstance(typ, str) else typ.__name__
        n, k = name, 1
        while n in self._kids and self._kids[n].alive:
            k += 1
            n = name + str(k)
        made = Op(self.td, typ, n, self)
        self.td.created.append(made)
        return made

    def copyOPs(self, originals):
        """TD copyOPs: 이 COMP 안에 같은 이름으로 복사. 복사본끼리의 연결은 유지, 복사하지 않은 것과의 연결은 끊김."""
        made = {}
        for o in originals:
            c = Op(self.td, o.OPType, o.name, self)
            c.nodeX, c.nodeY, c.text = o.nodeX, o.nodeY, o.text
            for k, par in o._pars.items():
                q = Par(c, k)
                q._val, q._expr, q.isDefault, q.mode = par._val, par._expr, par.isDefault, par.mode
                c._pars[k] = q
            made[o.path] = c
            self.td.created.append(c)
        for o in originals:
            made[o.path]._in = [made.get(i.path) if i is not None else None for i in o._in]
        return [made[o.path] for o in originals]

    def destroy(self):
        self.alive = False
        self.td.ops.pop(self.path, None)
        for c in list(self._kids.values()):
            c.destroy()

    # ---- 저장·CHOP·TOP ----
    def store(self, key, value):
        self._store[key] = value

    def fetch(self, key, default=None, search=True):
        return self._store.get(key, default)

    def chans(self):
        return [Channel(self, str(self._pars['name0'].val))] if self.family == 'CHOP' and 'name0' in self._pars else []

    def chan(self, name):
        return next((c for c in self.chans() if c.name == name), None)

    def __getitem__(self, i):
        return self.chans()[i]

    def cook(self, force=False):
        self.cooks += 1

    def saveByteArray(self, ext, *positional, quality=None):  # 실제 TD(real-app 1.2): 품질을 이름 없이 넘기면 빈 데이터(0바이트)가 나온다 — 이름 붙여 넘겨야 한다. TOP 그림: 진짜 JPEG가 아니라 JPEG 머리·꼬리만 맞춘 바이트
        if positional:
            return bytearray()  # 진짜 TD가 한 일(real-app 1.2): 이름 없는 품질 → 0바이트
        return bytearray(b'\xff\xd8\xff\xe0' + bytes(200) + b'\xff\xd9')


class FakeTD:
    def __init__(self):
        self.ops, self.created, self.printed = {}, [], []
        self.root = Op(self, 'baseCOMP', '', None)
        self.ui = types.SimpleNamespace(status='')
        self.time = types.SimpleNamespace(play=True)
        self.runs = []  # run(...) 예약(가짜는 실행하지 않고 쌓기만, 시험이 꺼내 부른다)

    def find(self, name, base=None):
        name = str(name)
        if name.startswith('/'):
            path = name.rstrip('/') or '/'
        else:
            path = (base or self.root).path.rstrip('/') + '/' + name
        found = self.ops.get(path)
        return found if found is not None and found.alive else None

    def globals_for(self, here):
        """here = 스크립트가 도는 COMP(DAT의 부모). op('x')는 here 기준, OP 종류 이름(baseCOMP 등)은 클래스."""
        td = self

        class G(dict):
            def __missing__(self, key):
                if FAMILY.search(key):
                    return type(key, (), {})
                raise KeyError(key)
        g = G(op=lambda name: td.find(name, here), ui=self.ui, parent=lambda: here,
              absTime=types.SimpleNamespace(seconds=0.0, frame=0), __name__='td_text')
        g['print'] = lambda *a, **k: self.printed.append(' '.join(str(x) for x in a))
        if self.with_run:
            g['op'].TDResources = self.root
            g['run'] = lambda script, *args, **kw: self.runs.append((script, args, kw))
        return g

    with_run = False  # 진짜 TD의 run()·op.TDResources를 흉내 낼지(TD-PAUSED-SYNC 시험만)

    def run_text(self, source, here, filename):
        g = self.globals_for(here)
        exec(compile(source, filename, 'exec'), g)
        return g

    def run_dat(self, path):
        dat = self.find(path)
        return self.run_text(dat.text, dat.parent(), dat.path)
