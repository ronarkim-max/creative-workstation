"""가짜 Blender(bpy·gpu·mathutils) — fake-sdk 등급 시험용. **진짜 Blender가 아니다.**

integrations/blender_bridge.py를 바꾸지 않고 불러와 우리 쪽 논리(구조 읽기, 값 고치기 거절 규칙, 가져오기 조각,
답 메시지)를 확인한다. Blender 자체(RNA 실제 속성 목록·드라이버 계산·GPU 그리기·버퍼 형식)는 확인하지 **못한다**
— real-app 등급(docs/working/REAL_APP_CHECKLIST.md)에서만.

장면: 'Control Empty'(EMPTY) ← 부모 ← 'Cube.001'(MESH, 사용자 속성 cw_amount=0.3, 모디파이어 Subdivision·Wave 1,
Wave 1의 height는 드라이버가 정함), 'Point Light'(LIGHT).

파일 열기(open_file, PK-02): 진짜 Blender 소스(wm_files.cc·bpy_interface.cc·bpy_app_handlers.cc, 2026-11-09 확인)대로
① persistent가 아닌 타이머를 지우고(BLI_timer_on_file_load) ② driver_namespace를 비우고(BPY_driver_reset)
③ `_bpy_persistent` 표시가 없는 load_post 처리기를 지운 **뒤에** ④ 남은 load_post를 부른다. 3D 화면 그리기 처리기는 남는다
(파일이 아니라 화면 종류에 붙음 — ASSUMPTION, real-app에서 확인).
"""
import importlib.util
import sys
import types

MOD_PROPS = {  # 모디파이어 종류별로 이 가짜가 아는 속성과 처음 값(진짜 RNA 목록의 일부)
    'SUBSURF': {'levels': 1, 'show_viewport': True, 'subdivision_type': 'CATMULL_CLARK'},
    'WAVE': {'height': 0.5},
    'ARRAY': {'count': 2},
}
INT_RANGE = (0, 6)


def _prop(ident, name, typ='FLOAT', readonly=False):
    return types.SimpleNamespace(identifier=ident, name=name, type=typ, is_readonly=readonly, is_array=False,
                                 hard_min=INT_RANGE[0] if typ == 'INT' else -1e9, hard_max=INT_RANGE[1] if typ == 'INT' else 1e9,
                                 enum_items=[types.SimpleNamespace(identifier=x) for x in ('CATMULL_CLARK', 'SIMPLE')])


class Props(list):
    def get(self, name):
        return next((p for p in self if p.identifier == name), None)


class Modifier:
    def __init__(self, name, typ, **values):
        self.name, self.type = name, typ
        self._kinds = dict(MOD_PROPS[typ])
        self._kinds.update(values)
        for k, v in self._kinds.items():
            setattr(self, k, v)

    @property
    def bl_rna(self):
        kind = lambda v: 'BOOLEAN' if isinstance(v, bool) else 'INT' if isinstance(v, int) else 'ENUM' if isinstance(v, str) else 'FLOAT'
        return types.SimpleNamespace(properties=Props([_prop('rna_type', 'RNA', 'POINTER'), _prop('name', 'Name', 'STRING'), _prop('type', 'Type', 'ENUM', True)]
                                                      + [_prop(k, k.replace('_', ' ').capitalize(), kind(v)) for k, v in self._kinds.items()]))


class Modifiers(list):
    def get(self, name):
        return next((m for m in self if m.name == name), None)

    def new(self, name, typ):
        if typ not in MOD_PROPS:
            raise TypeError('unknown modifier type ' + typ)
        m = Modifier(name, typ)
        self.append(m)
        return m


class Matrix:
    def __init__(self, t=(0.0, 0.0, 0.0)):
        self.t = t

    def copy(self):
        return Matrix(self.t)


class Object(dict):
    """dict 부분 = 사용자 속성(obj['cw_amount'])."""

    def __init__(self, name, typ, data=None, parent=None, mods=(), drivers=()):
        super().__init__()
        self.name, self.type, self.data, self.parent = name, typ, data, parent
        self.modifiers = Modifiers(mods)
        self.location, self.rotation_euler, self.scale = (1.0, 2.0, 3.0), (0.0, 0.0, 0.5), (1.0, 1.0, 1.0)
        self.matrix_world = Matrix()
        self.animation_data = types.SimpleNamespace(drivers=list(drivers)) if drivers else None


class Objects(dict):
    def __iter__(self):
        return iter(list(self.values()))

    def new(self, name, data):
        o = Object(name, 'MESH' if data is not None else 'EMPTY', data)
        dict.__setitem__(self, name, o)
        return o

    def remove(self, obj, do_unlink=True):
        dict.pop(self, obj.name)


class Collections(dict):
    def new(self, name):
        c = types.SimpleNamespace(name=name, linked=[])
        c.objects = types.SimpleNamespace(link=c.linked.append)
        self[name] = c
        return c


class Scene:
    """한 시험의 장면. install()이 bpy·gpu·mathutils를 sys.modules에 넣는다."""

    draw_form = 'new'  # 가장 최근에 실제로 본 Blender 모양. 시험이 'old'·'kw'도 바꿔 본다.
    draws = 0

    def __init__(self):
        empty = Object('Control Empty', 'EMPTY')
        self.sub = Modifier('Subdivision', 'SUBSURF', levels=2)
        self.wave = Modifier('Wave 1', 'WAVE')
        driver = types.SimpleNamespace(data_path='modifiers["Wave 1"].height',
                                       driver=types.SimpleNamespace(expression='var * 0.5', variables=[types.SimpleNamespace(targets=[types.SimpleNamespace(id=empty)])]))
        self.cube = Object('Cube.001', 'MESH', data='MESHDATA:Cube', parent=empty, mods=[self.sub, self.wave], drivers=[driver])
        self.cube['cw_amount'] = 0.3
        self.cube['_hidden'] = 1
        self.empty, self.light = empty, Object('Point Light', 'LIGHT', data='LIGHTDATA')
        self.linked_collections = []
        self.handlers = []
        self.objects = Objects()
        for o in (empty, self.cube, self.light):
            dict.__setitem__(self.objects, o.name, o)
        scene = types.SimpleNamespace(name='Scene', objects=[empty, self.cube, self.light],
                                      collection=types.SimpleNamespace(children=types.SimpleNamespace(link=self.linked_collections.append),
                                                                       objects=types.SimpleNamespace(link=lambda o: None)))
        self.collections = Collections()
        bpy = types.ModuleType('bpy')
        bpy.data = types.SimpleNamespace(objects=self.objects, collections=self.collections, scenes=[scene],
                                         meshes=types.SimpleNamespace(new=lambda n: types.SimpleNamespace(name=n, from_pydata=lambda *a: None, update=lambda: None)))
        bpy.context = types.SimpleNamespace(scene=scene, region=types.SimpleNamespace(width=960, height=540),
                                            region_data=types.SimpleNamespace(view_matrix='V', window_matrix='W'),
                                            view_layer='L', space_data='D', screen=None, window_manager=None,
                                            temp_override=lambda **k: __import__('contextlib').nullcontext())
        bpy.types = types.SimpleNamespace(
            Modifier=types.SimpleNamespace(bl_rna=types.SimpleNamespace(properties={'type': types.SimpleNamespace(enum_items=[types.SimpleNamespace(identifier=x) for x in MOD_PROPS])})),
            SpaceView3D=types.SimpleNamespace(draw_handler_add=lambda f, a, r, t: self.handlers.append(f) or f, draw_handler_remove=self._remove_handler))
        self.timers = []
        self.scripts_root = None
        self.offscreens_alive = 0
        bpy.app = types.SimpleNamespace(
            background=False, driver_namespace={}, handlers=types.SimpleNamespace(load_post=[], persistent=_persistent),
            timers=types.SimpleNamespace(register=lambda fn, first_interval=0.0, persistent=False: self.timers.append((fn, first_interval, persistent)),
                                        is_registered=lambda fn: any(t[0] is fn for t in self.timers),
                                        unregister=lambda fn: self.timers.__setitem__(slice(None), [t for t in self.timers if t[0] is not fn])))
        bpy.utils = types.SimpleNamespace(user_resource=self._user_resource)
        self.bpy = bpy

    def _remove_handler(self, handle, region):
        if handle in self.handlers:
            self.handlers.remove(handle)

    def open_file(self, filepath='C:/work/other.blend', objects=()):
        """File > Open(또는 filepath='' = File > New) — 위 머리말의 ①~④ 순서. objects = 새 파일에 있는 물체들."""
        bpy = self.bpy
        self.timers[:] = [t for t in self.timers if t[2]]
        bpy.app.driver_namespace = {}
        keep = lambda f: getattr(getattr(f, '__func__', f), '_bpy_persistent', False)
        bpy.app.handlers.load_post[:] = [f for f in bpy.app.handlers.load_post if keep(f)]
        self.objects = Objects()
        for o in objects:
            dict.__setitem__(self.objects, o.name, o)
        scene = types.SimpleNamespace(name='Scene', objects=list(objects),
                                      collection=types.SimpleNamespace(children=types.SimpleNamespace(link=self.linked_collections.append),
                                                                       objects=types.SimpleNamespace(link=lambda o: None)))
        bpy.data.objects, bpy.data.scenes, bpy.data.filepath = self.objects, [scene], filepath
        bpy.context.scene = scene
        for f in list(bpy.app.handlers.load_post):
            f(filepath)

    def _user_resource(self, kind, path='', create=False):
        import os
        full = os.path.join(self.scripts_root, path)
        if create:
            os.makedirs(full, exist_ok=True)
        return full

    def install(self):
        mathutils = types.ModuleType('mathutils')
        mathutils.Vector = tuple
        gpu = types.ModuleType('gpu')

        class Texture:
            def __init__(self, w, h):
                self.w, self.h = w, h

            def read(self):  # 빠른 길: 버퍼 규약이 있는 바이트(진짜 gpu.types.Buffer인지는 real-app에서)
                if getattr(owner, 'black', False):  # real-app 2026-11-07: 타이머에서 그린 offscreen이 까맣게 나옴
                    return bytearray(b'\x00\x00\x00\xff' * (self.w * self.h))
                # Q-08: 줄마다 다른 값(줄 번호 r → R=r%256, G=r//256, B=0x80, A=0xff) — 받는 쪽까지 줄 순서가 지켜지는지 본다.
                # Blender GPU 읽기는 아래 줄부터(진짜 Blender에서의 방향은 real-app에서)
                return bytearray(b''.join(bytes((r % 256, r // 256, 0x80, 0xff)) * self.w for r in range(self.h)))

        owner = self

        class OffScreen:
            def __init__(self, w, h):
                self.texture_color = Texture(w, h)
                self.freed = False
                owner.offscreens_alive += 1

            def draw_view3d(self, *args, **kwargs):
                # 진짜 Blender처럼 인자 수에 엄격하다. 버전마다 다름: 'old' = 위치 인자 7개(마지막 do_color_management),
                # 'new' = 위치 인자 딱 6개(2026-11-06 실제 Blender: "takes exactly 6 positional arguments (7 given)").
                # 'kw' = 6개 + do_color_management 이름 인자.
                form = owner.draw_form
                if form == 'old':
                    if len(args) != 7 or kwargs: raise TypeError('draw_view3d() takes exactly 7 positional arguments')
                elif form == 'kw':
                    if len(args) != 6 or set(kwargs) - {'do_color_management'}: raise TypeError('draw_view3d() bad arguments')
                elif form != 'new':
                    raise TypeError('draw_view3d() unknown form in fake')
                else:
                    if len(args) != 6 or kwargs: raise TypeError('draw_view3d() takes exactly 6 positional arguments (%d given)' % (len(args) + len(kwargs)))
                assert args[4:6] == ('V', 'W')
                owner.draws += 1

            def free(self):
                if getattr(owner, 'free_raises', False):  # 이미 무효가 된 offscreen(장면 지움·문맥 잃음)처럼
                    raise ReferenceError('GPUOffScreen: already freed / invalid context')
                if not self.freed:
                    self.freed = True
                    owner.offscreens_alive -= 1
        gpu.types = types.SimpleNamespace(GPUOffScreen=OffScreen)
        sys.modules.update(bpy=self.bpy, gpu=gpu, mathutils=mathutils)
        return self


def _persistent(fn):
    """bpy.app.handlers.persistent: 함수 __dict__에 _bpy_persistent를 남긴다(진짜도 같은 표시로 고름)."""
    fn._bpy_persistent = True
    return fn


def load_bridge(path, scene):
    """장면을 깔고 blender_bridge.py를 새 모듈로 불러온다(시험마다 깨끗하게)."""
    scene.install()
    spec = importlib.util.spec_from_file_location('blender_bridge_under_test', str(path))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
