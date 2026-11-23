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
    'DISPLACE': {'strength': 0.0, 'show_viewport': True},  # PK-06: 가짜 평가 — 모든 꼭짓점을 로컬 +Z로 strength만큼
    'NODES': {'show_viewport': True},                      # PK-06: Geometry Nodes(입력은 사용자 속성, 인스턴스는 .instances)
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
        self._idprops = {}       # Geometry Nodes 입력(진짜: mod['Socket_2'])
        self.node_group = None
        self.instances = []      # NODES: [(로컬 행렬, Object 또는 Mesh)] — Object면 그 물체의 복제, Mesh면 이름 없는 모양
        self.keep_mesh = True    # NODES: False면 원래 메시를 내보내지 않음(인스턴스만)

    def __getitem__(self, key):
        return self._idprops[key]

    def __setitem__(self, key, value):
        self._idprops[key] = value

    def get(self, key, default=None):
        return self._idprops.get(key, default)

    def keys(self):
        return list(self._idprops)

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


class Vector(tuple):
    """mathutils.Vector의 일부(3·4차원). 진짜와 같은 이름의 연산만 — 덧셈·뺄셈·스칼라 곱·나눗셈·내적·외적·길이."""

    def __new__(cls, values=(0.0, 0.0, 0.0)):
        return super().__new__(cls, tuple(float(v) for v in values))

    x = property(lambda self: self[0])
    y = property(lambda self: self[1])
    z = property(lambda self: self[2])
    w = property(lambda self: self[3])

    def __add__(self, other):
        return Vector(a + b for a, b in zip(self, other))

    def __sub__(self, other):
        return Vector(a - b for a, b in zip(self, other))

    def __mul__(self, k):
        return Vector(a * k for a in self)

    __rmul__ = __mul__

    def __truediv__(self, k):
        return Vector(a / k for a in self)

    def __neg__(self):
        return Vector(-a for a in self)

    def dot(self, other):
        return sum(a * b for a, b in zip(self, other))

    def cross(self, o):
        return Vector((self[1] * o[2] - self[2] * o[1], self[2] * o[0] - self[0] * o[2], self[0] * o[1] - self[1] * o[0]))

    @property
    def length(self):
        return self.dot(self) ** 0.5

    def normalized(self):
        n = self.length
        return Vector(self) if n == 0 else self / n

    def copy(self):
        return Vector(self)


class Matrix:
    """mathutils.Matrix의 일부(4x4·3x3). Matrix() = 단위 행렬, Matrix((x, y, z)) = 옮기기(예전 가짜와 같은 부름),
    Matrix(4줄) = 그 행렬. @ Vector: 3차원 벡터는 w=1로 늘려 곱하고 3차원으로(진짜 mathutils와 같음), 4차원은 그대로."""

    def __init__(self, rows=None):
        if rows is None:
            rows = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]
        else:
            rows = [list(r) if hasattr(r, '__len__') else r for r in rows]
            if len(rows) == 3 and not hasattr(rows[0], '__len__'):  # 옮기기(예전 가짜: Matrix(t))
                t = rows
                rows = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]
                for i in range(3):
                    rows[i][3] = float(t[i])
        self.rows = [[float(v) for v in r] for r in rows]

    @property
    def t(self):
        return tuple(self.rows[i][3] for i in range(3))

    translation = property(lambda self: Vector(self.t))

    def copy(self):
        return Matrix(self.rows)

    def __iter__(self):
        return iter([Vector(r) for r in self.rows])

    def __eq__(self, other):
        return isinstance(other, Matrix) and self.rows == other.rows

    def __hash__(self):
        return hash(tuple(map(tuple, self.rows)))

    def __matmul__(self, other):
        n = len(self.rows)
        if isinstance(other, Matrix):
            return Matrix([[sum(self.rows[i][k] * other.rows[k][j] for k in range(n)) for j in range(n)] for i in range(n)])
        v = list(other)
        if n == 4 and len(v) == 3:
            v4 = v + [1.0]
            return Vector(sum(self.rows[i][k] * v4[k] for k in range(4)) for i in range(3))
        return Vector(sum(self.rows[i][k] * v[k] for k in range(n)) for i in range(n))

    def inverted(self):
        n = len(self.rows)
        a = [r[:] + [1.0 if i == j else 0.0 for j in range(n)] for i, r in enumerate(self.rows)]
        for c in range(n):
            p = max(range(c, n), key=lambda r: abs(a[r][c]))
            if abs(a[p][c]) < 1e-12:
                raise ValueError('Matrix.inverted(): matrix does not have an inverse')
            a[c], a[p] = a[p], a[c]
            f = a[c][c]
            a[c] = [v / f for v in a[c]]
            for r in range(n):
                if r != c and a[r][c]:
                    g = a[r][c]
                    a[r] = [x - g * y for x, y in zip(a[r], a[c])]
        return Matrix([r[n:] for r in a])

    def transposed(self):
        return Matrix([list(c) for c in zip(*self.rows)])

    def to_3x3(self):
        return Matrix([r[:3] for r in self.rows[:3]])

    @staticmethod
    def Translation(v):
        return Matrix(tuple(v))

    @staticmethod
    def Scale(k, size=4, axis=None):
        m = Matrix()
        for i in range(3):
            m.rows[i][i] = float(k if axis is None else (k if axis[i] else 1.0))
        return m


def look_at(eye, target, up=(0.0, 0.0, 1.0)):
    """Blender RegionView3D.view_matrix 모양(월드 → 보기, 보기는 -Z를 봄)."""
    eye, target, up = Vector(eye), Vector(target), Vector(up)
    f = (target - eye).normalized()
    s = f.cross(up).normalized()
    u = s.cross(f)
    return Matrix([[s.x, s.y, s.z, -s.dot(eye)], [u.x, u.y, u.z, -u.dot(eye)], [-f.x, -f.y, -f.z, f.dot(eye)], [0, 0, 0, 1]])


def perspective(fov_y, aspect, near=0.1, far=100.0):
    """Blender RegionView3D.window_matrix 모양(OpenGL 투영: 보기 → 잘림 공간, z -1..1)."""
    import math
    f = 1.0 / math.tan(fov_y / 2.0)
    return Matrix([[f / aspect, 0, 0, 0], [0, f, 0, 0], [0, 0, (far + near) / (near - far), 2 * far * near / (near - far)], [0, 0, -1, 0]])


def orthographic(half_w, half_h, near=0.1, far=100.0):
    return Matrix([[1 / half_w, 0, 0, 0], [0, 1 / half_h, 0, 0], [0, 0, -2 / (far - near), -(far + near) / (far - near)], [0, 0, 0, 1]])


class Mesh:
    """고르기 시험용 메시(로컬 공간 꼭짓점·면). ray는 Blender Object.ray_cast처럼 로컬 공간 광선 → (맞음, 위치, 법선, 면 번호)."""

    def __init__(self, name, verts, faces, materials=None):
        self.name = name
        self.verts = [Vector(v) for v in verts]
        self.faces = [tuple(f) for f in faces]
        mats = materials or [0] * len(faces)
        self.polygons = [types.SimpleNamespace(material_index=m, index=i) for i, m in enumerate(mats)]
        self.shape_keys = None
        self.library = None

    def moved(self, dz=0.0, scale=1.0):
        out = Mesh(self.name, [Vector((v.x * scale, v.y * scale, v.z * scale + dz)) for v in self.verts], self.faces, [p.material_index for p in self.polygons])
        out.shape_keys = self.shape_keys
        return out

    def box(self):
        xs, ys, zs = ([v[i] for v in self.verts] for i in range(3))
        lo, hi = (min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs))
        return [Vector((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]

    def ray(self, origin, direction):
        d = Vector(direction).normalized()
        best = None
        for fi, face in enumerate(self.faces):
            for k in range(1, len(face) - 1):  # 부채꼴 삼각형
                a, b, c = self.verts[face[0]], self.verts[face[k]], self.verts[face[k + 1]]
                e1, e2 = b - a, c - a
                p = d.cross(e2)
                det = e1.dot(p)
                if abs(det) < 1e-12:
                    continue
                t0 = Vector(origin) - a
                uu = t0.dot(p) / det
                q = t0.cross(e1)
                vv = d.dot(q) / det
                t = e2.dot(q) / det
                if uu < 0 or vv < 0 or uu + vv > 1 or t <= 1e-9:
                    continue
                if best is None or t < best[0]:
                    best = (t, fi, e1.cross(e2).normalized())
        if best is None:
            return (False, Vector((0, 0, 0)), Vector((0, 0, 0)), -1)
        t, fi, n = best
        return (True, Vector(origin) + d * t, n, fi)


def cube_mesh(name='Cube', h=1.0, materials=None):
    verts = [(x, y, z) for x in (-h, h) for y in (-h, h) for z in (-h, h)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return Mesh(name, verts, faces, materials)


def plane_mesh(name='Plane', h=1.0):
    return Mesh(name, [(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0)], [(0, 1, 2, 3)])


_UIDS = [0]


class Object(dict):
    """dict 부분 = 사용자 속성(obj['cw_amount']). PK-06: session_uid·library·제약·재질 칸·보이기, ray_cast/bound_box(평가된 모양),
    evaluated_get. 곡선 같은 메시 아닌 물체는 ray_cast에서 RuntimeError(진짜 Blender: "has no mesh data to be used for ray casting" —
    real-app에서 Blender 판마다 확인)."""

    def __init__(self, name, typ, data=None, parent=None, mods=(), drivers=()):
        super().__init__()
        self.name, self.type, self.data, self.parent = name, typ, data, parent
        self.modifiers = Modifiers(mods)
        self.location, self.rotation_euler, self.scale = (1.0, 2.0, 3.0), (0.0, 0.0, 0.5), (1.0, 1.0, 1.0)
        self.matrix_world = Matrix()
        self.animation_data = types.SimpleNamespace(drivers=list(drivers)) if drivers else None
        _UIDS[0] += 1
        self.session_uid = _UIDS[0]
        self.library = None
        self.override_library = None
        self.constraints = []
        self.material_slots = []
        self.hidden = False
        self.curve_box = None  # 메시 아닌 모양(곡선 등)의 로컬 상자 8 꼭짓점
        self.original = self

    def keyframe_insert(self, data_path, index=-1, frame=None):
        """진짜 Blender: 지금 값으로 그 프레임에 키를 넣는다. 가짜는 (칸, 축, 프레임, 값)을 적어 둔다."""
        self.__dict__.setdefault('keyed', []).append((data_path, index, frame, getattr(self, data_path)[index]))
        return True

    def visible_get(self, *args):
        return not self.hidden

    def evaluated_mesh(self):
        mesh = self.data if isinstance(self.data, Mesh) else None
        for mod in self.modifiers:
            if not getattr(mod, 'show_viewport', True) or mesh is None:
                continue
            if mod.type == 'DISPLACE':
                mesh = mesh.moved(dz=mod.strength)
            elif mod.type == 'NODES' and not mod.keep_mesh:
                mesh = None
        return mesh

    @property
    def bound_box(self):
        if self.type == 'MESH':
            mesh = self.evaluated_mesh()
            return mesh.box() if mesh is not None and mesh.verts else [Vector((0, 0, 0))] * 8
        return self.curve_box or [Vector((0, 0, 0))] * 8

    def ray_cast(self, origin, direction, distance=1.70141e+38, depsgraph=None):
        if self.type != 'MESH':
            raise RuntimeError("Object.ray_cast: object '%s' has no mesh data to be used for ray casting" % self.name)
        mesh = self.evaluated_mesh()
        if mesh is None:
            return (False, Vector((0, 0, 0)), Vector((0, 0, 0)), -1)
        return mesh.ray(origin, direction)

    def evaluated_get(self, depsgraph):
        return Evaluated(self)


class Evaluated:
    """평가된 물체(depsgraph가 돌려주는 복사본). original = 원래 물체. 인스턴스로 만든 이름 없는 모양이면 original = 그것을 만든 물체
    (ASSUMPTION: 진짜 Blender의 Geometry Nodes 임시 물체도 그렇다고 봄 — real-app 확인)."""

    def __init__(self, original, mesh=None):
        self.original = original
        self._mesh = mesh
        self.name = original.name
        self.type = 'MESH' if mesh is not None else original.type
        self.material_slots = original.material_slots
        self.matrix_world = original.matrix_world

    @property
    def data(self):
        return self._mesh if self._mesh is not None else self.original.evaluated_mesh()

    @property
    def bound_box(self):
        return self._mesh.box() if self._mesh is not None else self.original.bound_box

    def ray_cast(self, origin, direction, distance=1.70141e+38, depsgraph=None):
        if self._mesh is not None:
            return self._mesh.ray(origin, direction)
        return self.original.ray_cast(origin, direction, distance)


class Depsgraph:
    """bpy.types.Depsgraph의 일부: object_instances(보이는 물체 + Geometry Nodes 인스턴스). 진짜처럼 하나씩 돌려줌.
    진짜 bpy 5.3.0과 같게(PK-06 2026-11-22 확인): parent = 인스턴스를 만든 물체, instance_object = 찍히는 물체 자신."""

    def __init__(self, scene):
        self.scene = scene

    @property
    def object_instances(self):
        pid = 0
        for obj in list(self.scene.objects):
            if obj.hidden:
                continue
            pid += 1
            yield types.SimpleNamespace(object=Evaluated(obj), instance_object=None, parent=None, is_instance=False, matrix_world=obj.matrix_world.copy(),
                                        persistent_id=(pid, 0, 0, 0, 0, 0, 0, 0), random_id=pid)
            for mod in obj.modifiers:
                if mod.type != 'NODES' or not getattr(mod, 'show_viewport', True):
                    continue
                for i, (local, src) in enumerate(mod.instances):
                    ob = Evaluated(src) if isinstance(src, Object) else Evaluated(obj, mesh=src)
                    yield types.SimpleNamespace(object=ob, instance_object=ob, parent=Evaluated(obj), is_instance=True, matrix_world=obj.matrix_world @ local,
                                                persistent_id=(pid, i, 0, 0, 0, 0, 0, 0), random_id=1000 + i)


class Objects(dict):
    def __iter__(self):
        return iter(list(self.values()))

    def new(self, name, data):
        o = Object(name, 'LIGHT' if isinstance(data, LightData) else 'MESH' if data is not None else 'EMPTY', data)
        o.location, o.rotation_euler, o.scale = [0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [1.0, 1.0, 1.0]  # 진짜 Blender처럼 칸마다 쓸 수 있게
        dict.__setitem__(self, name, o)
        return o

    def remove(self, obj, do_unlink=True):
        dict.pop(self, obj.name)


class LightData(dict):
    """빛 자료(bpy.types.Light): 종류·세기·색. dict 부분 = 사용자 속성(우리 꽂기 표시)."""

    def __init__(self, name, typ, energy=10.0, color=(1.0, 1.0, 1.0)):
        super().__init__()
        self.name, self.type, self.energy, self.color, self.shadow_soft_size = name, typ, energy, color, 0.25


class Lights(list):
    def new(self, name, type):  # noqa: A002 - 진짜 bpy 인자 이름
        if type not in ('POINT', 'SUN', 'SPOT', 'AREA'):
            raise TypeError('unknown light type ' + type)
        light = LightData(name, type)
        self.append(light)
        return light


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
        self.empty, self.light = empty, Object('Point Light', 'LIGHT', data=LightData('Point Light', 'POINT', energy=1000.0, color=(1.0, 0.5, 0.25)))
        self.linked_collections = []
        self.handlers = []
        self.objects = Objects()
        for o in (empty, self.cube, self.light):
            dict.__setitem__(self.objects, o.name, o)
        scene = types.SimpleNamespace(name='Scene', objects=[empty, self.cube, self.light], frame_current=1, frame_subframe=0.0, camera=None,
                                      collection=types.SimpleNamespace(children=types.SimpleNamespace(link=self.linked_collections.append),
                                                                       objects=types.SimpleNamespace(link=lambda o: None)))
        self.collections = Collections()
        bpy = types.ModuleType('bpy')
        self.lights = Lights()
        bpy.data = types.SimpleNamespace(objects=self.objects, collections=self.collections, scenes=[scene], lights=self.lights,
                                         meshes=types.SimpleNamespace(new=lambda n: types.SimpleNamespace(name=n, from_pydata=lambda *a: None, update=lambda: None)))
        bpy.context = types.SimpleNamespace(scene=scene, region=types.SimpleNamespace(width=960, height=540),
                                            region_data=types.SimpleNamespace(view_matrix=look_at((0, -10, 0), (0, 0, 0)), window_matrix=perspective(0.8, 960 / 540),
                                                                              view_perspective='PERSP', is_perspective=True),
                                            evaluated_depsgraph_get=lambda: Depsgraph(self.bpy.context.scene),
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
        scene = types.SimpleNamespace(name='Scene', objects=list(objects), frame_current=1, frame_subframe=0.0, camera=None,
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
        mathutils.Vector, mathutils.Matrix = Vector, Matrix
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
                view = owner.bpy.context.region_data  # 그 3D 화면의 실제 보기·투영 행렬로 그린다
                assert args[4] is view.view_matrix and args[5] is view.window_matrix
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
