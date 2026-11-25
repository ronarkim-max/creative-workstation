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
    'transformTOP': {'rotate', 'extend', 'tx', 'ty', 'sx', 'sy', 'px', 'py'} | COMMON_TOP,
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
    'compositeTOP': {'operand', 'prefit', 'swaporder', 'size', 'justifyh', 'justifyv', 'extend', 'r', 'tx', 'ty', 'sx', 'sy', 'px', 'py'} | COMMON_TOP,
    # PK-07(2026-11-09) Derivative 문서에서 이름을 확인한 것만: Render Pick DAT · Feedback TOP · Bloom TOP · Crop TOP · Table DAT
    'renderpickDAT': {'strategy', 'clearprev', 'responsetime', 'pickradius', 'pickradstep', 'pickcirstep', 'rendertop', 'custompickcameras',
                      'allowmulticamera', 'usepickableflags', 'includenonpickable', 'mergeinputdat', 'activatecallbacks', 'callbacks',
                      'position', 'normal', 'referenceobj', 'color', 'uv', 'depth', 'instanceid'},
    'tableDAT': set(),
    'feedbackTOP': {'top', 'reset', 'resetpulse', 'npasses'} | COMMON_TOP,
    'bloomTOP': {'preblacklevel', 'pregamma', 'prebrightness', 'minbloomradius', 'maxbloomradius', 'bloomthreshold', 'bloomscurve',
                 'bloomfill', 'bloomintensity', 'inputimage0', 'output'} | COMMON_TOP,
    # TD-PRO-01(2026-11-22) Derivative GLSL TOP 문서: 값 칸은 Vectors 순서열(vec<i>name · vec<i>valuex..w, i < seq.vec.numBlocks — 아래 SEQ) — 옛 uniname<i>는 없음
    'glslTOP': {'pixeldat', 'vertexdat', 'computedat', 'format', 'inputfiltertype', 'inputextenduv', 'inputextendw', 'resmenu'} | COMMON_TOP,
    'cropTOP': {'cropleft', 'cropleftunit', 'cropright', 'croprightunit', 'cropbottom', 'cropbottomunit', 'croptop', 'croptopunit', 'extend'} | COMMON_TOP,
}
SEQ = {'glslTOP': {'vec': re.compile(r'^vec(\d+)(name|value|valuex|valuey|valuez|valuew)$')}}  # 순서열 파라미터: 블록 번호 < numBlocks일 때만 있음(진짜 TD와 같음)
PICK_COLUMNS = ['select', 'u', 'v', 'path', 'tx', 'ty', 'tz', 'nx', 'ny', 'nz', 'mapu', 'mapv', 'mapw', 'depth', 'instance', 'cr', 'cg', 'cb', 'ca']
OP_PARS = {'top', 'chop', 'chops', 'sop', 'rendertop'}  # OP를 가리키는 파라미터: eval()은 OP(없으면 '')를 돌려준다(TD와 같다)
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
        # 사용자 파라미터(불러온 .tox의 COMP — Op.add_custom): 페이지·형식·메뉴(진짜 TD Par의 page.name · style · menuNames · menuLabels)
        self.isCustom, self.page, self.style, self.menuNames, self.menuLabels = False, types.SimpleNamespace(name=''), 'Float', [], []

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
            seq = next(((k, m) for k, rx in SEQ.get(o.OPType, {}).items() for m in [rx.match(name)] if m), None)
            if seq is not None:
                if int(seq[1].group(1)) >= o.seq_blocks(seq[0]):
                    raise AttributeError("%s has no parameter '%s' (sequence %s has %d blocks)" % (o.OPType, name, seq[0], o.seq_blocks(seq[0])))
            elif o.OPType in KNOWN and name not in KNOWN[o.OPType]:
                raise AttributeError("%s has no parameter '%s'" % (o.OPType, name))
            o._pars[name] = Par(o, name)
        return o._pars[name]

    def __setattr__(self, name, value):
        getattr(self, name).val = value


class Connector:
    def __init__(self, owner, index):
        self.owner, self.index = owner, index

    def connect(self, target):
        # 진짜 TD(PC 11-23 확인 · TD-COMP-OUT-01): 입력 단자에 COMP 연산자 자체를 넘기면 td.tdError("Invalid number or type of arguments")
        # — COMP(PoST 등)는 그 출력 단자(outputConnectors[0])로 잇는다. 출력 단자를 받으면 그 주인으로 잇는다.
        if isinstance(target, OutConnector):
            target = target.owner
        elif target is not None and getattr(target, 'family', None) == 'COMP':
            raise TypeError('Invalid number or type of arguments. See help for details. Value:type:%s path:%s' % (target.OPType, target.path))
        # 진짜 TD(PC 11-22 확인 · TD-REAL-WIRE-01)는 다른 망(부모가 다른 연산자) 사이 선을 잇지 않는다 — 오류 없이 그냥 안 이어짐
        # (out_picture가 "Not enough sources"). 가짜도 같게(FAKE-TD-NET-01): 다른 망의 그림은 같은 망 안 Select TOP(top = 그 경로)으로 읽는다.
        if target is not None and target.parent() is not self.owner.parent():
            self.owner.td.refused_wires.append((target.path, self.owner.path, self.index))
            return
        while len(self.owner._in) <= self.index:
            self.owner._in.append(None)
        self.owner._in[self.index] = target

    def disconnect(self):
        if self.index < len(self.owner._in):
            self.owner._in[self.index] = None

    @property
    def connections(self):  # TD: 이 입력 단자에 이어진 출력 단자 목록(EXT-EDIT-IN-01 — 빈 단자가 사이에 있어도 몇 번 단자인지)
        src = self.owner._in[self.index] if self.index < len(self.owner._in) else None
        return [OutConnector(src)] if src is not None and src.alive else []


class OutConnector:
    def __init__(self, owner):
        self.owner = owner
        self.index = 0  # 가짜 OP는 출력 단자 하나

    def connect(self, target):
        # 진짜 TD(PC 11-22 확인): 출력 쪽에서 이으면 '다음 빈 입력'이 아니라 대상의 입력 0을 바꿔 끼운다(GLSL TOP 입력 1이 비어 컴파일 실패)
        Connector(target, 0).connect(self.owner)


class Channel:
    def __init__(self, op_, name):
        self.op, self.name = op_, name

    def eval(self):
        par = self.op._pars.get('value0')
        return float(par.eval()) if par is not None and isinstance(par.eval(), (int, float)) else 0.0


class Op:
    def __init__(self, td, typ, name, parent):
        self.td, self.OPType, self._name, self._parent = td, typ, name, parent
        td.next_id = getattr(td, 'next_id', 0) + 1
        self.id = td.next_id  # 진짜 TD OP.id: 그 세션 안에서 하나뿐 · 이름을 바꿔도 같음 · 파일을 다시 열면 바뀜(Derivative OP Class)
        self.family = FAMILY.search(typ).group(1) if FAMILY.search(typ) else 'COMP'
        self.path = '/' if parent is None else parent.path.rstrip('/') + '/' + name
        self._in, self._pars, self._kids, self._store = [], {}, {}, {}
        self._seq = {}
        self._ios = 0  # COMP 안 In TOP 수(불러온 .tox — 진짜 TD는 In OP가 있는 COMP에만 입력 칸이 있음)
        self.nodeX = self.nodeY = 0
        self.text = ''
        self.alive = True
        self.cooks = 0
        self.bypass = False
        self.isPrivate = self.isPrivacyActive = False  # COMP 개인 정보 보호(PK-07 시험이 켬)
        self._rows = []  # tableDAT
        td.ops[self.path] = self
        if parent is not None:
            parent._kids[name] = self

    @property
    def name(self):
        return self._name

    @name.setter
    def name(self, new):  # TD: 이름을 바꾸면 경로도 바뀜(안의 OP 경로까지)
        if new == self._name or self._parent is None:
            return
        if new in self._parent._kids and self._parent._kids[new].alive:
            raise ValueError('name in use: ' + new)
        del self._parent._kids[self._name]
        self._parent._kids[new] = self
        self._name = new
        self._repath(self._parent.path.rstrip('/') + '/' + new)

    def _repath(self, path):
        self.td.ops.pop(self.path, None)
        self.path = path
        self.td.ops[path] = self
        for k in self._kids.values():
            k._repath(path.rstrip('/') + '/' + k._name)

    def seq_blocks(self, name):
        return self._seq.get(name, 1)

    @property
    def seq(self):  # TD: op.seq.<이름>.numBlocks
        o = self

        class S:
            def __init__(self, n):
                object.__setattr__(self, '_n', n)

            @property
            def numBlocks(self):
                return o.seq_blocks(self._n)

            @numBlocks.setter
            def numBlocks(self, v):
                o._seq[self._n] = int(v)

        class NS:
            def __getattr__(self, n):
                if n not in SEQ.get(o.OPType, {}):
                    raise AttributeError('no sequence ' + n)
                return S(n)
        return NS()

    def add_custom(self, name, page, style='Float', value=0, menu=None, label=None):
        """가짜 .tox COMP의 사용자 파라미터 하나(시험이 PoST 같은 팔레트 COMP를 흉내 낼 때)."""
        p = Par(self, name)
        p.isCustom, p.page, p.style = True, types.SimpleNamespace(name=page), style
        p.menuNames = list(menu or [])
        p.menuLabels = list(menu or [])
        p.label = label or name
        p._val = value
        self._pars[name] = p
        return p

    @property
    def customPars(self):
        return [p for p in self._pars.values() if p.isCustom]

    def loadTox(self, path, unwired=False, pattern=None, password=None):
        """TD COMP.loadTox: 그 .tox의 COMP를 이 COMP 안에 만들어 돌려줌. 가짜: td.toxes[경로](comp)가 안을 채움 — 없으면 진짜 TD처럼 실패."""
        maker = self.td.toxes.get(str(path))
        if maker is None:
            raise RuntimeError('Invalid file: ' + str(path))
        import os as _os
        c = self.create('baseCOMP', _os.path.splitext(_os.path.basename(str(path)))[0])
        c._ios = 1
        maker(c)
        self.td.loaded.append((str(path), c.path))
        return c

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
            return [Connector(self, i) for i in range(self._ios)]
        if self.OPType in ('compositeTOP', 'glslTOP'):  # 여러 입력 TOP: 이어진 것 + 빈 것 하나(GLSL TOP도 — 진짜 TD 11-22)
            return [Connector(self, i) for i in range(max(len(self._in), len(self.inputs)) + 1)]
        if self.OPType in ('crossTOP', 'overTOP', 'displaceTOP', 'switchTOP', 'multiplyTOP', 'addTOP'):  # 입력 둘이 정해진 TOP(EXT-EDIT-IN-01): 0이 비고 1만 이어질 수 있음
            return [Connector(self, i) for i in range(max(2, len(self._in)))]
        return [Connector(self, 0)]

    @property
    def isCOMP(self):
        return self.family == 'COMP'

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

    def findChildren(self, type=None, name=None, maxDepth=None, depth=None, **_kw):  # noqa: A002 - TD 이름 그대로
        """TD COMP.findChildren: 안(아래 단계까지)의 OP 중 조건에 맞는 것 목록. 가짜: name(정확히 같은 이름 · TD는 패턴도 받음)·type·maxDepth만."""
        hits, todo = [], [(c, 1) for c in self.children]
        while todo:
            c, d = todo.pop(0)
            if (maxDepth is None or d <= maxDepth) and (depth is None or d == depth):
                if (name is None or c.name == name) and (type is None or c.OPType == (type if isinstance(type, str) else type.__name__)):
                    hits.append(c)
            if maxDepth is None or d < maxDepth:
                todo += [(k, d + 1) for k in c.children]
        return hits

    def copy(self, original, name=None, includeDocked=True):
        """TD COMP.copy(OP, name=None): 이 COMP 안에 사본 하나(사용자 파라미터·안의 OP까지) — 연결은 사본 안에서만."""
        c = self.create(original.OPType, name or original.name)
        c._ios = getattr(original, '_ios', c._ios)
        for k, par in original._pars.items():
            q = Par(c, k)
            q._val, q._expr, q.isDefault, q.mode = par._val, par._expr, par.isDefault, par.mode
            for a in ('isCustom', 'page', 'style', 'menuNames', 'menuLabels', 'label'):
                if hasattr(par, a):
                    setattr(q, a, getattr(par, a))
            c._pars[k] = q
        for kid in original.children:
            c.copy(kid)
        return c

    def copyOPs(self, originals):
        """TD copyOPs: 이 COMP 안에 같은 이름으로 복사. 복사본끼리의 연결은 유지, 복사하지 않은 것과의 연결은 끊김."""
        made = {}
        for o in originals:
            c = Op(self.td, o.OPType, o.name, self)
            c.nodeX, c.nodeY, c.text = o.nodeX, o.nodeY, o.text
            c._origin = getattr(o, '_origin', o.path)  # 가짜 그림: 복사본은 원본과 같은 그림을 그린다(같은 파라미터의 생성 TOP)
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
        if isinstance(i, tuple):  # DAT 칸: dat[row, col].val
            return types.SimpleNamespace(val=self._table()[i[0]][i[1]])
        return self.chans()[i]

    # ---- PK-07: 그림 값(가짜 계산 — 진짜 TD의 GPU가 아님), 표, Render Pick ----
    @property
    def width(self):
        return self.td.sizes.get(self.path, (64, 36))[0]

    @property
    def height(self):
        return self.td.sizes.get(self.path, (64, 36))[1]

    def sample(self, x=None, y=None, z=None, u=None, v=None, w=None):
        self.td.samples.append(self.path)
        return tuple(self.td.pixel(self, u, v))

    def numpyArray(self, delayed=False, writable=False):
        import numpy
        self.td.downloads.append(self.path)
        w, h = self.width, self.height
        return numpy.array([[self.td.pixel(self, (x + 0.5) / w, (y + 0.5) / h) for x in range(w)] for y in range(h)], dtype=numpy.float32)

    def clear(self):
        self._rows = []

    def appendRow(self, row):
        self._rows.append([str(c) for c in row])

    def _table(self):
        if self.OPType != 'renderpickDAT':
            return self._rows
        source = self.inputs[0]._rows if self.inputs else []
        render = self._pars.get('rendertop')
        path = render.val if render is not None else ''
        if not self.td.pick_ready or len(source) < 2:
            return [list(self.td.pick_columns)] if self.td.pick_ready else []
        rows = [list(self.td.pick_columns)]
        for r in source[1:]:
            u, v = float(r[1]), float(r[2])
            hit = self.td.scene.get(path, lambda u, v: None)(u, v) or {}
            cells = {'select': r[0], 'u': r[1], 'v': r[2], 'path': hit.get('path', '')}
            for k in ('tx', 'ty', 'tz', 'nx', 'ny', 'nz', 'mapu', 'mapv', 'mapw', 'depth', 'instance', 'cr', 'cg', 'cb', 'ca'):
                cells[k] = str(hit.get(k, 0))
            rows.append([cells.get(c if c != self.td.path_column else 'path', '') for c in self.td.pick_columns])
        return rows

    @property
    def numRows(self):
        return len(self._table())

    @property
    def numCols(self):
        t = self._table()
        return len(t[0]) if t else 0

    @property
    def module(self):  # TD: DAT.module = 그 글을 모듈로
        m = types.ModuleType(self.name)
        exec(compile(self.text, self.path, 'exec'), m.__dict__)
        return m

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
        # PK-07 가짜 그림: images[path](u, v) -> rgba(소스·Render TOP·Script TOP) · sizes[path] = (w, h) · scene[render path](u, v)
        # -> Render Pick 한 줄(dict) 또는 None · feedback[path] = 앞 장 그림(u, v) -> rgba
        self.images, self.sizes, self.scene, self.feedback = {}, {}, {}, {}
        self.refused_wires = []  # 다른 망 사이라 안 이어진 선(target, 받는 OP, 입력 번호) — 진짜 TD는 알리지 않음, 시험이 보려고
        self.toxes, self.loaded = {}, []  # loadTox: 경로 → 안을 채우는 함수(가짜 팔레트) · 불러온 기록
        self.samples, self.downloads = [], []
        self.pick_ready = True
        self.pick_columns = list(PICK_COLUMNS)
        self.path_column = 'path'

    def pixel(self, o, u, v):
        """가짜 TD 그림 계산(시험용 — 진짜 TD가 아님): 우리 쪽 따라가기 논리가 맞는지 보려고 몇 가지 TOP만 흉내 낸다.
        Composite/Over 등은 Derivative 문서의 식(over = in1 + in2*(1-in1.a)), Transform 회전·Crop은 td_pick의 ASSUMPTION과 같은 식."""
        import math as _m
        if o is None or not o.alive or u is None or v is None:
            return (0.0, 0.0, 0.0, 0.0)
        ins = o.inputs
        if o.bypass:
            return self.pixel(ins[0], u, v) if ins else (0.0, 0.0, 0.0, 0.0)
        source = o.path if o.path in self.images else getattr(o, '_origin', None)
        if source in self.images:
            return tuple(self.images[source](u, v))
        t = o.OPType
        val = lambda name, d=0: (o._pars[name].eval() if name in o._pars else d)
        if t in ('nullTOP', 'outTOP', 'resolutionTOP', 'levelTOP'):
            return self.pixel(ins[0], u, v) if ins else (0.0, 0.0, 0.0, 0.0)
        if t == 'selectTOP':
            target = val('top', '')
            return self.pixel(target, u, v) if isinstance(target, Op) else (0.0, 0.0, 0.0, 0.0)
        if t == 'feedbackTOP':
            return tuple(self.feedback.get(o.path, lambda u, v: (0.0, 0.0, 0.0, 0.0))(u, v))
        if t == 'cropTOP':
            l, r, b, top = val('cropleft', 0.0), val('cropright', 1.0), val('cropbottom', 0.0), val('croptop', 1.0)
            return self.pixel(ins[0], l + u * (r - l), b + v * (top - b)) if ins else (0.0, 0.0, 0.0, 0.0)
        if t == 'transformTOP':
            if not ins:
                return (0.0, 0.0, 0.0, 0.0)
            a = _m.radians(float(val('rotate', 0.0) or 0.0))
            w, h = o.width, o.height
            x, y = (u - 0.5) * w, (v - 0.5) * h
            c, s = _m.cos(-a), _m.sin(-a)
            ui, vi = (c * x - s * y) / w + 0.5, (s * x + c * y) / h + 0.5
            if not (0 <= ui < 1 and 0 <= vi < 1):
                return (0.0, 0.0, 0.0, 0.0)
            return self.pixel(ins[0], ui, vi)
        if t == 'bloomTOP':
            if not ins:
                return (0.0, 0.0, 0.0, 0.0)
            here = self.pixel(ins[0], u, v)
            best = here
            for k in range(-8, 9):  # 가짜 번짐: 가로 ±0.2 안의 가장 밝은 점의 0.8배까지 퍼짐
                q = self.pixel(ins[0], u + k * 0.025, v) if 0 <= u + k * 0.025 < 1 else (0, 0, 0, 0)
                if sum(q[:3]) * 0.8 > sum(best[:3]):
                    best = tuple(c * 0.8 for c in q)
            return tuple(max(a, b) for a, b in zip(here, best))
        if t == 'compositeTOP':
            name = str(val('operand', 'over'))
            xs = [self.pixel(i, u, v) for i in ins]
            if not xs:
                return (0.0, 0.0, 0.0, 0.0)
            acc = list(xs[0])
            for x in xs[1:]:
                a, b = (x, acc) if val('swaporder', False) else (acc, x)
                if name == 'over':
                    acc = [a[i] + b[i] * (1 - a[3]) for i in range(4)]
                elif name == 'add':
                    acc = [a[i] + b[i] for i in range(4)]
                elif name == 'screen':
                    acc = [1 - (1 - a[i]) * (1 - b[i]) for i in range(4)]
                elif name == 'multiply':
                    acc = [a[i] * b[i] for i in range(4)]
                else:
                    acc = [max(a[i], b[i]) for i in range(4)]
            return tuple(min(1.0, max(0.0, c)) for c in acc)
        return (0.0, 0.0, 0.0, 0.0)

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
        if filename.endswith('.py'):
            g['__file__'] = filename  # Textport 실행처럼(exec(open(f).read(), dict(globals(), __file__=f)))
        exec(compile(source, filename, 'exec'), g)
        return g

    def run_dat(self, path):
        dat = self.find(path)
        return self.run_text(dat.text, dat.parent(), dat.path)
