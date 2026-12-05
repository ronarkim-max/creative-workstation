# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — LICENSE-BLENDER-Q(2026-11-05) · BLEND-EMBED-01(#112) 라이선스 문서
# docs/working/BLENDER_EMBED_LICENSE_20261117.md. 앱 본체는 이 프로그램과 줄 JSON(stdin/stdout)으로만 이야기하는 별도 프로그램.
'''Renat Table embedded Blender sidecar (BLEND-EMBED-01, GitHub #112).

Runs headless inside the Blender that ships with the Windows package (resources/blender) or, for tests, inside the
PyPI 'bpy' module. It reads one JSON request per line on stdin and writes one reply per line on stdout, prefixed
with 'CWJ ' (Blender itself prints other lines to stdout — the host reads only CWJ lines). Contract: app/src/loop/blend-sidecar.ts.

  blender --background --factory-startup --disable-autoexec --python integrations/blender_sidecar.py -- --stdio
  python3 integrations/blender_sidecar.py --stdio            (bpy module; same behaviour)

Requests: open (a managed copy) · read · edit (set-input / set-interface / link / unlink / set-transform + BLEND-ALL-01 structural ops in
blender_struct_edit.py; D8 mesh-verts / mesh-op / mesh-restore in blender_mesh_edit.py) · invert (exact inverses of structural edits, nothing changes) · mesh (D8: the base mesh of one object, or a dry run of a topology op) · state (MOMENT-01: whole
editable scene state + hash, of the open scene or of another .blend the host names — read only) · evaluate (depsgraph meshes + measures)
· render (one still) · save (the managed copy) · mcp (AI-MCP-01: Blender MCP socket on 127.0.0.1 + journal/revert, blender_mcp_socket.py) · ping · trace (TRACE-01: object structure / camera pick / ablate). Every reply carries
the request's id and gen back. 'trace ablate' turns one input/node/link off at a time, measures the evaluated mesh, and puts it back
inside the same request (the reply says restored: the scene hash after equals the hash before) — nothing is written to disk.

Safety:
- Python embedded in the .blend never runs: files are opened with use_scripts_auto_execute=False and the preference is off;
  the reply to 'open' says autoexec is off (checked, not assumed).
- Only the file given to 'open' is ever written, and only by 'save' to that same path or a path the host names ('save' path).
  The host gives the managed copy, never the original attachment. No other file is read or written except render output,
  and 'state' with a path, which only reads that file (scripts off) and keeps the open scene through a temporary copy.
- Edits change only node socket values, modifier inputs and links of node trees reached from a Geometry Nodes modifier,
  and (set-transform) an object's location / rotation / scale; BLEND-ALL-01 adds nodes (whitelisted kinds), modifiers (whitelisted
  kinds), material slots, primitive objects the app added, visibility and parenting — each with an exact inverse (blender_struct_edit.py).
  D8-B·C: points of a mesh (absolute values, inverse = previous values) and extrude / merge / subdivide on picked elements (inverse =
  an in-memory copy of that mesh only) — refused, never approximated, for shape keys, multires, linked data or lost attributes (blender_mesh_edit.py).
- No code from requests is evaluated — except AI-MCP-01 execute_code (blender_mcp_socket.py: checked source, restricted builtins,
  scene kept before each run so it can go back exactly); the socket listens only while the host asked.
'''
import json
import math
import os
import sys
import time
import re

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import blender_bridge as bb  # reuse PK-16 read-only analysis (analyze_blend, _tree_entry, _gn_inputs, _plain)
import blender_mcp_socket as ms  # AI-MCP-01: the installed Blender MCP drives this scene on 127.0.0.1 (only while the app asks)
import blender_rt as rt  # RT-VIEW-01: materials · lights · world · tracks · bake for the app's real-time view
import blender_struct_edit as se  # BLEND-ALL-01: structural edits (node·modifier·material·object·hidden·parent) with exact inverses
import blender_mesh_edit as mx  # D8-B·C: vertex / edge / face edits of the real mesh (bmesh) — positions exact, topology with a mesh checkpoint

VERSION = 'blend-embed-1'
MAX_TRIS = 400_000          # evaluated triangles per reply (whole scene) — beyond this the reply says truncated
MAX_LINE = 64 * 1024 * 1024
SOCKET_VALUE_TYPES = ('VALUE', 'INT', 'BOOLEAN', 'VECTOR', 'RGBA', 'ROTATION')
MAX_MAT_TREES = 60          # material node trees per read (beyond this the reply says how many were skipped)


BUS_NAME = re.compile(r'^[a-z][a-z0-9_]{0,31}$')  # CW-BUS-01: same name rule as the app bus


def _out(obj):
    sys.stdout.write('CWJ ' + json.dumps(obj, separators=(',', ':'), allow_nan=False) + '\n')
    sys.stdout.flush()


def _node_at(n):
    """Absolute canvas position of a node tree node: location_absolute when Blender has it, else location plus its parent Frames'."""
    la = getattr(n, 'location_absolute', None)
    if la is not None:
        return [float(la[0]), float(la[1])]
    x, y, p, guard = float(n.location[0]), float(n.location[1]), getattr(n, 'parent', None), 0
    while p is not None and guard < 64:
        x += float(p.location[0]); y += float(p.location[1]); p = getattr(p, 'parent', None); guard += 1
    return [x, y]


class Fail(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _value(v):
    '''A socket / modifier value as JSON: number, bool, list of numbers, short text; None for no value.'''
    if isinstance(v, bool) or v is None:
        return v
    if isinstance(v, (int, float)):
        return float(v) if math.isfinite(float(v)) else None
    if isinstance(v, str):
        return v[:128]
    try:
        items = list(v)
    except TypeError:
        return None
    out = []
    for x in items[:16]:
        if not _num(x):
            return None
        out.append(float(x))
    return out


class Sidecar:
    def __init__(self):
        self.opened = None          # path of the managed copy that is open
        self.last_seq = {}          # work -> highest edit/open seq applied (older edits are refused as stale)
        self.work = None            # AI-MCP-01: main-thread queue (set by main) — the MCP socket hands commands through it
        self.mcp_sock = None
        self.journal = None
        self.mcp_dirty = False      # AI-BLEND-KEEP-01: 작품 기록에 없는 MCP 고침이 메모리 장면에 있음(open·close·떠 두기 save에서 지움)
        self._mcache = {}           # PERF-LINK-01: 물체 -> (메시 지문, {재기 이름: 그 지문의 진짜 평가에서 잰 값}) — evaluate known이 씀
        self._autoexec_off()

    # ---------- safety
    @staticmethod
    def _autoexec_off():
        try:
            bpy.context.preferences.filepaths.use_scripts_auto_execute = False
            bpy.context.preferences.filepaths.save_version = 0  # 사본 옆에 .blend1 백업을 남기지 않음(작품 폴더를 어지르지 않게)
        except Exception:  # noqa: BLE001 - no preferences in some builds: open_mainfile flag below still applies
            pass

    @staticmethod
    def autoexec_state():
        try:
            pref = bool(bpy.context.preferences.filepaths.use_scripts_auto_execute)
        except Exception:  # noqa: BLE001
            pref = None
        return {'preference': pref, 'blocked': bool(getattr(bpy.app, 'autoexec_fail', False))}

    def _check_gen(self, req, kind):
        gen = req.get('gen') or {}
        work, seq = gen.get('work'), gen.get('seq')
        if not isinstance(work, str) or not isinstance(seq, int) or isinstance(seq, bool):
            raise Fail('bad-request', 'gen {work, seq} 없음')
        if kind in ('edit', 'open'):
            if seq < self.last_seq.get(work, -1):
                raise Fail('stale', 'seq %d < %d (이미 더 새 판을 받음)' % (seq, self.last_seq[work]))
            self.last_seq[work] = seq

    # ---------- open / save
    def open(self, req):
        path = req.get('path')
        if not isinstance(path, str) or not path.lower().endswith('.blend'):
            raise Fail('bad-request', 'path(.blend) 없음')
        if not os.path.isfile(path):
            raise Fail('not-found', '파일 없음: ' + os.path.basename(path))
        self._autoexec_off()
        try:
            bpy.ops.wm.open_mainfile(filepath=path, load_ui=False, use_scripts=False)  # use_scripts = "Trusted Source" off: 파일 안 Python을 실행하지 않음
        except Exception as e:  # noqa: BLE001
            raise Fail('blender-error', '열 수 없음: %s' % e)
        self.opened = os.path.abspath(path)
        self.mcp_dirty = False
        self._mcache = {}
        mx.reset()  # D8: mesh checkpoints belong to the file that was open
        return {'type': 'done', 'note': 'opened %s · autoexec %s' % (os.path.basename(path), json.dumps(self.autoexec_state()))}

    def close(self, req):
        '''AI-FIRST-SCENE-01: 앱이 연 사본을 닫는다(작품에서 장면 노드가 빠졌을 때 — 실행 취소 등). 빈 장면으로 돌리고 디스크 파일은 그대로.
        MCP 소켓이 열려 있으면 닫는다(장면 없는 Blender에 AI 명령을 받지 않음).'''
        was = self.opened
        if self.mcp_sock is not None:
            try:
                self.mcp_sock.stop()
            except Exception:  # noqa: BLE001
                pass
            self.mcp_sock = None
        try:
            bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True, load_ui=False)
        except Exception as e:  # noqa: BLE001
            raise Fail('blender-error', '닫을 수 없음: %s' % e)
        self._autoexec_off()
        self.opened = None
        self.mcp_dirty = False
        mx.reset()
        return {'type': 'done', 'note': 'closed %s' % (os.path.basename(was) if was else '-')}

    def save(self, req):
        path = req.get('path')
        if not isinstance(path, str) or not path.lower().endswith('.blend'):
            raise Fail('bad-request', 'path(.blend) 없음')
        if self.opened is None:
            raise Fail('bad-request', '열린 파일 없음')
        # AI-BLEND-KEEP-01: copy=True = 지금 장면(작품 기록 + AI가 MCP로 고친 것)을 **새 파일**에 떠 둠 — 열린 파일(앱 사본)은 그대로, 원본은 늘 그대로.
        # 앱은 그 새 사본을 작품에 기록한다(다시 열면 거기서). 덮어쓰기 막음은 관리자(desktop/blender-sidecar.cjs)가 앞에서 함.
        snap = req.get('copy') is True
        if snap and os.path.exists(path):
            raise Fail('bad-request', '떠 두기는 새 파일에만(이미 있는 파일은 덮어쓰지 않아요)')
        try:
            bpy.ops.wm.save_as_mainfile(filepath=path, check_existing=False, compress=False, relative_remap=True, copy=snap)
        except Exception as e:  # noqa: BLE001
            raise Fail('blender-error', '저장 실패: %s' % e)
        if snap:
            self.mcp_dirty = False
            return {'type': 'done', 'note': 'kept %s' % os.path.basename(path)}
        self.opened = os.path.abspath(path)
        return {'type': 'done', 'note': 'saved %s' % os.path.basename(path)}

    # ---------- read
    def scene_obj(self):
        scene = bpy.context.scene
        if scene is None:
            raise Fail('blender-error', '장면 없음')
        return scene

    def read(self, req):
        scene = self.scene_obj()
        dg = bpy.context.evaluated_depsgraph_get()
        index = {}
        bb.blender_snapshot(scene, index)
        paths = {'obj': {}, 'mod': {}}
        for p, where in index.items():
            if where[0] == 'obj':
                paths['obj'].setdefault(where[1], p)
            else:
                paths['mod'].setdefault((where[1], where[2]), p)
        an = bb.analyze_blend(bpy.data, scene, dg, paths, {})  # PK-16 read-only analysis (reused) — source of missing/unsupported
        objects, groups, seen = [], [], set()
        for obj in scene.objects:
            mods = []
            for m in obj.modifiers:
                g = getattr(m, 'node_group', None) if m.type == 'NODES' else None
                mods.append({'name': m.name, 'type': m.type, **({'group': g.name} if g is not None else {}), 'on': bool(m.show_viewport), 'render': bool(m.show_render),
                             # I119-B: Blender's persistent modifier id (saved in the .blend, kept across rename) — absent on old Blender
                             **({'uid': int(m.persistent_uid)} if isinstance(getattr(m, 'persistent_uid', None), int) else {})})
                if g is not None and g.name not in seen:
                    seen.add(g.name)
                    groups.append(self._group(g, obj, m))
            objects.append({'name': obj.name, 'type': obj.type, 'modifiers': mods, 'location': [float(x) for x in obj.matrix_world.translation],
                            # BLEND-ALL-01 (더하기만): 부모·숨김·재질 칸·앱이 더한 물체인가
                            'parent': obj.parent.name if obj.parent else None, 'hidden': bool(obj.hide_viewport), 'hiddenRender': bool(obj.hide_render),
                            'materials': [sl.material.name if sl.material else None for sl in getattr(obj, 'material_slots', [])],
                            **({'added': str(obj.get(se.ADDED_TAG))} if obj.get(se.ADDED_TAG) else {})})
        # nested groups (a group node inside a used group): read too, so the host can open them
        queue = list(groups)
        while queue:
            g = queue.pop(0)
            for n in g['nodes']:
                inner = n.get('group')
                if inner and inner not in seen and inner in bpy.data.node_groups:
                    seen.add(inner)
                    ng = self._group(bpy.data.node_groups[inner], None, None)
                    groups.append(ng)
                    queue.append(ng)
        # MAT-NODES-01: the shader node tree of every material a scene object uses (real nodes · sockets · links), and the node groups inside them
        mat_trees, mat_groups, mat_skipped, used = [], [], 0, {}
        for obj in scene.objects:
            for sl in getattr(obj, 'material_slots', []):
                if sl.material is not None and obj.name not in used.setdefault(sl.material.name, []):
                    used[sl.material.name].append(obj.name)
        for name in sorted(used):
            mat = bpy.data.materials.get(name)
            if mat is None or mat.node_tree is None:
                continue
            if len(mat_trees) >= MAX_MAT_TREES:
                mat_skipped += 1
                continue
            g = self._group(mat.node_tree, None, None)
            g['name'], g['material'], g['users'] = mat.name, mat.name, used[name][:50]
            mat_trees.append(g)
        queue, mseen = list(mat_trees), set()
        while queue:
            g = queue.pop(0)
            for n in g['nodes']:
                inner = n.get('group')
                if inner and inner not in mseen and inner in bpy.data.node_groups and len(mat_groups) < MAX_MAT_TREES:
                    mseen.add(inner)
                    ng = self._group(bpy.data.node_groups[inner], None, None)
                    mat_groups.append(ng)
                    queue.append(ng)
        missing = []
        for img in an.get('images', []):
            if img.get('missing') or img.get('found') is False:
                missing.append('이미지 %s' % img.get('name'))
        for lib in an.get('libraries', []):
            if lib.get('missing') or lib.get('found') is False:
                missing.append('외부 라이브러리 %s' % lib.get('name'))
        # PRINCIPLE-MAP-01: every outside file the .blend points at (base name only — never a path), packed or found beside it
        externals = []
        for coll, kind in ((bpy.data.images, 'image'), (bpy.data.libraries, 'library'), (bpy.data.fonts, 'font'), (bpy.data.sounds, 'sample'),
                           (bpy.data.movieclips, 'file'), (bpy.data.cache_files, 'file'), (bpy.data.volumes, 'file')):
            for d in coll:
                fp = str(getattr(d, 'filepath', '') or '')
                if not fp or fp == '<builtin>':
                    continue
                try:
                    found = os.path.exists(bpy.path.abspath(fp, library=getattr(d, 'library', None)))
                except Exception:
                    found = False
                externals.append({'kind': kind, 'name': os.path.basename(fp.replace('\\', '/'))[:120], 'found': bool(found),
                                  'packed': bool(getattr(d, 'packed_file', None))})
        unsupported = ['%s%s' % (u.get('code'), (' ' + str(u.get('node') or u.get('object') or u.get('library') or '')).rstrip()) for u in an.get('unsupported', [])]
        filepath = bpy.data.filepath or (self.opened or '')
        scene_out = {'file': {'name': os.path.basename(filepath), 'sha256': _sha256(filepath) if filepath else '', 'blenderVersion': bpy.app.version_string},
                     'objects': objects, 'groups': groups, 'missing': missing, 'unsupported': unsupported, 'externals': externals[:200],
                     'materials': sorted(m.name for m in bpy.data.materials)[:200], 'nodeGroups': sorted(g.name for g in bpy.data.node_groups if g.bl_idname == 'GeometryNodeTree')[:200],
                     'matTrees': mat_trees, 'matGroups': mat_groups, **({'matSkipped': mat_skipped} if mat_skipped else {})}
        # PERF-LINK-01(더하기만): 읽은 장면의 지문 — 앱이 known으로 같은 지문을 주면 장면을 다시 보내지 않음(same). known이 없는 옛 요청은 장면 그대로(+ hash)
        import hashlib
        digest = hashlib.sha1(json.dumps(scene_out, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')).hexdigest()
        if req.get('known') == digest:
            return {'type': 'scene', 'same': True, 'hash': digest}
        return {'type': 'scene', 'scene': scene_out, 'hash': digest}

    @staticmethod
    def _socket(s, i, d):
        has = hasattr(s, 'default_value')
        v = None
        if has:
            try:
                v = _value(s.default_value)
            except Exception:  # noqa: BLE001
                v = None
        editable = has and v is not None and str(getattr(s, 'type', '')) in SOCKET_VALUE_TYPES and not getattr(s, 'is_linked', False)
        return {'name': s.name, 'index': i, 'dir': d, 'type': str(getattr(s, 'type', '') or getattr(s, 'bl_idname', '')),
                **({'value': v} if has else {}), 'linked': bool(getattr(s, 'is_linked', False)), 'editable': bool(editable),
                # MAT-NODES-01 (더하기만): a socket Blender itself does not show for this node's settings (e.g. the unused inputs of Mix)
                **({} if getattr(s, 'enabled', True) else {'off': True})}

    def _group(self, tree, obj, mod):
        nodes = []
        for n in tree.nodes:
            entry = {'name': n.name, 'type': n.bl_idname, 'label': n.label or '', 'location': [float(n.location[0]), float(n.location[1])],
                     'inputs': [self._socket(s, i, 'in') for i, s in enumerate(n.inputs)],
                     'outputs': [self._socket(s, i, 'out') for i, s in enumerate(n.outputs)]}
            if n.bl_idname == 'ShaderNodeMath' and not n.mute and not tree.animation_data:
                if all(l.is_valid and not getattr(l, 'is_muted', False) for sock in n.inputs for l in sock.links):
                    entry['operation'] = str(n.operation)
                    entry['clamped'] = bool(n.use_clamp)
            inner = getattr(n, 'node_tree', None)
            if inner is not None:
                entry['group'] = inner.name
            po = getattr(n, 'paired_output', None)  # VIEW3D-05: a zone input node and its paired output (the app draws the zone around them)
            if po is not None and n.bl_idname in ZONE_KIND:
                entry['zone'] = {'kind': ZONE_KIND[n.bl_idname], 'output': po.name}
            sets = {}
            for prop in se.node_enum_props(n, tree):  # BLEND-ALL-01: the node's settings and their choices (for node-setting) · MAT-NODES-01: shader nodes — every choice setting
                rp = n.bl_rna.properties.get(prop)
                try:
                    sets[prop] = {'value': str(getattr(n, prop)), 'choices': [it.identifier for it in rp.enum_items][:80]}
                except Exception:  # noqa: BLE001
                    pass
            if sets:
                entry['settings'] = sets
            # MAT-NODES-02: number / on-off settings (shader nodes) · colour ramp stops · curve points — what node-prop / ramp-set / curve-set change
            props = se.node_plain_props(n, tree)
            if props:
                entry['props'] = props
            ramp = se.read_ramp(n)
            if ramp is not None:
                entry['ramp'] = ramp
            curves = se.read_curves(n)
            if curves is not None:
                entry['curves'] = curves
            if n.mute:
                entry['mute'] = True
            # GN-NODES-01: where the node sits on the canvas in absolute terms (location is relative to its Frame in older Blender) — the app's node graph lays out from this
            entry['at'] = _node_at(n)
            fr = getattr(n, 'parent', None)
            if fr is not None:  # ISOLATE-01: the Frame a person put this node in (its label is how they named the principle)
                entry['frame'] = (fr.label or fr.name)[:120]
            nodes.append(entry)
        links = []
        for l in tree.links:
            links.append({'from': {'node': l.from_node.name, 'socket': l.from_socket.name, 'dir': 'out', 'index': _index(l.from_node.outputs, l.from_socket)},
                          'to': {'node': l.to_node.name, 'socket': l.to_socket.name, 'dir': 'in', 'index': _index(l.to_node.inputs, l.to_socket)}})
        iface = []
        idx = {'INPUT': 0, 'OUTPUT': 0}
        keyed = _keyed_inputs(obj, mod)  # ART-TIDEWELL-01: 키프레임이 쥔 수정자 입력 — 앱이 값을 고쳐도 프레임이 바뀌면 키 값으로 돌아감
        for it in tree.interface.items_tree:
            if getattr(it, 'item_type', '') != 'SOCKET':
                continue
            side = str(it.in_out)
            entry = {'name': it.name, 'index': idx[side], 'type': str(getattr(it, 'socket_type', '')), 'dir': 'in' if side == 'INPUT' else 'out',
                     'id': str(it.identifier)}  # I119-B: Blender's own socket identifier (kept in the .blend across rename / save / reopen) — the stable id links prefer
            idx[side] += 1
            if side == 'INPUT':
                val = None
                if mod is not None:
                    val = _value(_mod_get(mod, it.identifier))
                if val is None and hasattr(it, 'default_value'):
                    val = _value(it.default_value)
                if val is not None:
                    entry['value'] = val
                if it.identifier in keyed:
                    entry['animated'] = True
                for k, key in (('min_value', 'min'), ('max_value', 'max')):
                    x = getattr(it, k, None)
                    if _num(x) and abs(x) < 1e30:
                        entry[key] = float(x)
            iface.append(entry)
        return {'name': tree.name, 'nodes': nodes, 'links': links, 'interface': iface}

    # ---------- edit
    @staticmethod
    def _resolve(ref):
        if not isinstance(ref, dict):
            raise Fail('bad-request', 'ref 없음')
        mname = ref.get('material')
        if isinstance(mname, str) and mname:  # MAT-NODES-01: a material's shader node tree (no object / modifier involved)
            mat = bpy.data.materials.get(mname)
            if mat is None or mat.node_tree is None:
                raise Fail('not-found', '재질 노드 트리 없음: %s' % mname)
            want = ref.get('group')
            tree = mat.node_tree
            if want and want != mat.name:
                tree = _reachable(mat.node_tree).get(want)
                if tree is None:
                    raise Fail('not-found', '이 재질에서 닿는 그룹이 아님: %s' % want)
            return None, None, tree
        obj = bpy.data.objects.get(ref.get('object') or '')
        if obj is None:
            raise Fail('not-found', '물체 없음: %s' % ref.get('object'))
        mod = obj.modifiers.get(ref.get('modifier') or '')
        if mod is None or mod.type != 'NODES' or mod.node_group is None:
            raise Fail('not-found', 'Geometry Nodes 모디파이어 없음: %s' % ref.get('modifier'))
        want = ref.get('group') or mod.node_group.name
        reach = _reachable(mod.node_group)
        tree = reach.get(want)
        if tree is None:
            raise Fail('not-found', '이 모디파이어에서 닿는 그룹이 아님: %s' % want)
        return obj, mod, tree

    @staticmethod
    def _node(tree, name):
        node = tree.nodes.get(name or '')
        if node is None:
            raise Fail('not-found', '노드 없음: %s' % name)
        return node

    @staticmethod
    def _sock(node, ref, side):
        socks = node.outputs if side == 'out' else node.inputs
        i = ref.get('index') if isinstance(ref, dict) else ref
        if not isinstance(i, int) or isinstance(i, bool) or not 0 <= i < len(socks):
            raise Fail('not-found', '소켓 없음: %s %s[%s]' % (node.name, side, i))
        s = socks[i]
        if isinstance(ref, dict) and ref.get('socket') and ref['socket'] != s.name:
            raise Fail('not-found', '소켓 이름이 다름: %s ≠ %s' % (ref['socket'], s.name))
        return s

    def edit(self, req):
        edits = req.get('edits')
        if not isinstance(edits, list) or not edits:
            raise Fail('bad-request', 'edits 없음')
        done, readback = [], []
        for e in edits:  # validate all first, then apply (all or nothing for bad requests)
            if not isinstance(e, dict) or e.get('op') not in ('set-input', 'set-interface', 'link', 'unlink', 'set-transform') + se.STRUCT_OPS + mx.MESH_OPS:
                raise Fail('bad-request', '모르는 편집: %s' % (e.get('op') if isinstance(e, dict) else e))
        for e in edits:
            if e['op'] in se.STRUCT_OPS:  # BLEND-ALL-01
                done.append(se.apply(e))
                continue
            if e['op'] in mx.MESH_OPS:  # D8-B·C
                done.append(mx.apply(e))
                continue
            if e['op'] == 'set-transform':  # MOMENT-01: object location / rotation (euler) / scale — no GN reference needed
                ob = bpy.data.objects.get(e.get('object')) if isinstance(e.get('object'), str) else None
                if ob is None:
                    raise Fail('not-found', '물체 없음: %s' % e.get('object'))
                what, v = e.get('what'), e.get('value')
                if what not in ('location', 'rotation', 'scale') or not isinstance(v, list) or len(v) != 3 or not all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in v):
                    raise Fail('bad-request', 'set-transform: what(location·rotation·scale)·value[3]')
                setattr(ob, 'rotation_euler' if what == 'rotation' else what, [float(x) for x in v])
                ob.update_tag()
                done.append('%s %s' % (ob.name, what))
                continue
            obj, mod, tree = self._resolve(e.get('ref'))
            op = e['op']
            if op == 'set-input':
                node = self._node(tree, e.get('node'))
                out_side = e.get('out') is True  # MAT-NODES-01: the value a Value / RGB node gives lives on its output socket
                s = self._sock(node, e.get('socket'), 'out' if out_side else 'in')
                if 'expect' in e and hasattr(s, 'default_value'):
                    _cas(_plain_value(s.default_value), e['expect'], '%s.%s' % (node.name, s.name))
                self._set_socket(s, e.get('value'), out_side)
                done.append('%s.%s' % (node.name, s.name))
            elif op == 'set-interface':
                if mod is None:
                    raise Fail('unsupported', '재질 노드 트리에는 수정자 입력이 없음')
                name = e.get('input')
                item = next((it for it in mod.node_group.interface.items_tree if getattr(it, 'item_type', '') == 'SOCKET' and it.in_out == 'INPUT' and it.name == name), None)
                if item is None:
                    raise Fail('not-found', '그룹 입력 없음: %s' % name)
                cur = _mod_get(mod, item.identifier)
                if cur is None:
                    raise Fail('unsupported', '이 입력은 모디파이어 값이 없음(속성 연결 등): %s' % name)
                if 'expect' in e:
                    _cas(_plain_value(cur), e['expect'], 'input %s' % name)
                _mod_set(mod, item.identifier, _coerce(cur, e.get('value')))
                # ART-TIDEWELL-01: 키프레임이 있는 입력은 다음 프레임 이동 때 키 값으로 덮인다 — 조용히 사라지지 않게 답에 적음
                done.append('input %s%s' % (name, ' (키프레임 있음 — 프레임이 바뀌면 키 값으로 돌아감)' if item.identifier in _keyed_inputs(obj, mod) else ''))
                if req.get('stamp') is True:  # I119-A: what the modifier now really holds (applied evidence = read back, not "we sent it")
                    readback.append({'input': name, 'id': item.identifier, 'value': _value(_mod_get(mod, item.identifier))})
            else:
                fn = self._node(tree, (e.get('from') or {}).get('node'))
                tn = self._node(tree, (e.get('to') or {}).get('node'))
                fs = self._sock(fn, e.get('from'), 'out')
                ts = self._sock(tn, e.get('to'), 'in')
                if op == 'link':
                    link = tree.links.new(fs, ts)
                    if link is None or not getattr(link, 'is_valid', True):
                        if link is not None:
                            tree.links.remove(link)
                        raise Fail('unsupported', '이을 수 없는 소켓: %s → %s' % (fs.name, ts.name))
                    done.append('link %s.%s→%s.%s' % (fn.name, fs.name, tn.name, ts.name))
                else:
                    link = next((l for l in tree.links if l.from_socket == fs and l.to_socket == ts), None)
                    if link is None:
                        raise Fail('not-found', '그 연결 없음: %s.%s→%s.%s' % (fn.name, fs.name, tn.name, ts.name))
                    tree.links.remove(link)
                    done.append('unlink %s.%s→%s.%s' % (fn.name, fs.name, tn.name, ts.name))
            if obj is not None:
                obj.update_tag()
            else:
                tree.update_tag()
        bpy.context.view_layer.update()
        if readback:
            return {'type': 'done', 'note': ' · '.join(done), 'readback': readback, 'appliedAt': round(time.perf_counter() * 1000, 3)}
        return {'type': 'done', 'note': ' · '.join(done)}

    @staticmethod
    def _set_socket(s, v, out_side=False):
        if not hasattr(s, 'default_value') or str(getattr(s, 'type', '')) not in SOCKET_VALUE_TYPES:
            raise Fail('unsupported', '값을 바꿀 수 없는 소켓: %s(%s)' % (s.name, getattr(s, 'type', '')))
        if not out_side and getattr(s, 'is_linked', False):
            raise Fail('unsupported', '연결이 들어온 소켓은 값이 쓰이지 않음: %s' % s.name)
        s.default_value = _coerce(s.default_value, v)

    def invert(self, req):
        '''BLEND-ALL-01: the exact inverse of each structural edit, from the scene as it is now (nothing changes). The app records
        edit + inverse as one undo step before sending the edit — so undo / reopen replay stay exact.'''
        edits = req.get('edits')
        partial = req.get('partial') is True
        cap = 256 if partial else 16
        if not isinstance(edits, list) or not edits or len(edits) > cap:
            raise Fail('bad-request', 'edits(1~%d) 없음' % cap)
        out = []
        for e in edits:
            if not isinstance(e, dict) or e.get('op') not in se.STRUCT_OPS:
                raise Fail('bad-request', '되돌리기를 물을 수 있는 것은 구조 편집뿐: %s' % (e.get('op') if isinstance(e, dict) else e))
        if partial:
            # EXT-EDIT-IN-01: 사람이 Blender에서 고친 것 받아들이기 — 편집마다 따로 답한다(되돌릴 수 없는 것은 그 이유, 나머지는 차례로 잠깐 적용해
            # 다음 편집의 되돌리기를 만든다). 끝나면(실패해도) 거꾸로 되돌려 장면은 그대로 둔다. 하나가 거절돼도 나머지는 이어감.
            done, errors = [], []
            try:
                for e in edits:
                    try:
                        inv = se.inverse(e)
                        se.apply(e)
                    except Fail as f:
                        out.append(None)
                        errors.append(str(f))
                        continue
                    done.append(inv)
                    out.append(inv)
                    errors.append(None)
            finally:
                for inv in reversed(done):
                    se.apply(inv)
            return {'type': 'inverted', 'inverses': out, 'errors': errors}
        if len(edits) == 1:
            return {'type': 'inverted', 'inverses': [se.inverse(edits[0])]}
        # AI-XBUILD-01: 여러 편집은 차례로 — 앞 편집이 들어간 장면에서 다음 되돌리기를 만든다(새 물체에 수정자 더하기 등).
        # 잠깐 적용했다가 끝나면(실패해도) 거꾸로 되돌려 장면은 그대로 둔다.
        done = []
        try:
            for e in edits:
                inv = se.inverse(e)
                se.apply(e)
                done.append(inv)
                out.append(inv)
        finally:
            for inv in reversed(done):
                se.apply(inv)
        return {'type': 'inverted', 'inverses': out}

    # ---------- evaluate
    def evaluate(self, req):
        t0 = time.perf_counter()
        scene = self.scene_obj()
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        want = req.get('objects')
        want = set(x for x in want if isinstance(x, str)) if isinstance(want, list) else None
        names = req.get('measures')
        names = [n for n in names if isinstance(n, str)] if isinstance(names, list) else []
        # PERF-LINK-01(더하기만 — known이 없는 옛 요청은 예전 그대로): known = {물체: 앱이 가진 메시의 지문}. 지문은 평가된 메시 자료 그 자체
        # (점·법선·삼각형·면 부드러움·세계 행렬·인스턴스 출처·뷰포트 재질·물체 변환)의 sha1 — 같으면 그 물체의 메시를 다시 보내지 않고 {object, fp, same}만.
        # 재기(measures)는 그 지문의 진짜 평가에서 잰 값(같은 지문 = 같은 메시 → 같은 값 · 사이드카가 지문별로 기억) — 추정이 아님.
        known = req.get('known')
        known = {k: v for k, v in known.items() if isinstance(k, str) and isinstance(v, str)} if isinstance(known, dict) else None
        fps, order, skip = {}, [], set()
        if known is not None:
            fps, order, tris_all = self._fingerprints(dg, want)
            if tris_all <= MAX_TRIS:  # 잘리는 장면은 예전 그대로 다 보냄(어디서 잘렸는지가 답마다 달라질 수 있어 '같음'을 믿을 수 없음)
                for host, fp in fps.items():
                    cached = self._mcache.get(host)
                    if known.get(host) == fp and cached is not None and cached[0] == fp and all(n in cached[1] for n in names):
                        skip.add(host)
        meshes, tris_total, truncated = {}, 0, False
        b64 = req.get('enc') == 'b64'  # RT-VIEW-01(더하기만): 점·법선 Float32 · 삼각형 Uint32 를 base64로(JSON 숫자보다 작고 빠름 — 데스크톱이 형식 배열로 풂)
        np = _numpy()
        if b64 and np is None:
            b64 = False
        for inst in dg.object_instances:
            ob = inst.object
            host = (inst.parent.original.name if inst.is_instance and inst.parent is not None else ob.original.name)
            if want is not None and host not in want:
                continue
            if ob.type != 'MESH' and not (inst.is_instance and ob.type in ('MESH', 'CURVE', 'CURVES')):
                continue
            if host in skip:
                continue
            try:
                me = ob.to_mesh()
            except Exception:  # noqa: BLE001
                continue
            if me is None:
                continue
            try:
                me.calc_loop_triangles()
                mw = inst.matrix_world.copy()
                m = meshes.setdefault(host, {'object': host, 'positions': [], 'indices': [], 'normals': []})
                base = len(m['positions']) // 3 if not b64 else m.get('_nv', 0)
                tri0 = len(m['indices']) // 3 if not b64 else m.get('_nt', 0)
                nm = mw.to_3x3().inverted_safe().transposed()  # VIEW3D-01: world-space vertex normals for the app's real-time viewport
                if np is not None:  # RT-VIEW-01: same numbers, C speed (foreach_get + numpy) — the per-vertex Python loop was most of evaluate's time
                    _part_np(np, me, mw, nm, m, base, b64)
                    try:  # RT-Q2: 점 속성으로 정해지는 방출(조수정 tw_age → Age Glow) — 점마다
                        ve = rt.vertex_emission(me, ob.original if hasattr(ob, 'original') else ob, np)
                    except Exception:  # noqa: BLE001
                        ve = None
                    m.setdefault('_ve', []).append(ve[0] if ve else np.zeros(len(me.vertices) * 3, dtype=np.float32))
                    if ve:
                        m['vertexEmissionMaterial'] = ve[1]
                    try:  # TIDE-SKILLS2-01: 겉면 층이 읽는 점 속성 하나(결정 성장 줄 축 높이 · 동굴 볼록) — 점마다
                        vs = rt.vertex_scalar(me, ob.original if hasattr(ob, 'original') else ob, np)
                    except Exception:  # noqa: BLE001
                        vs = None
                    m.setdefault('_vs', []).append(vs[0] if vs else np.zeros(len(me.vertices), dtype=np.float32))
                    if vs:
                        m['vertexScalarName'] = vs[1]
                    if 'props' not in m:
                        try:  # TIDE-SKILLS2-01: 재질이 읽는 물체 속성의 지금 값(젖은 선 높이 · 소금꽃)
                            pr = rt.object_props(ob.original if hasattr(ob, 'original') else ob)
                        except Exception:  # noqa: BLE001
                            pr = {}
                        if pr:
                            m['props'] = pr
                else:
                    for v in me.vertices:
                        w = mw @ v.co
                        m['positions'].extend((round(w.x, 5), round(w.y, 5), round(w.z, 5)))
                        n = nm @ v.normal
                        n.normalize()
                        m['normals'].extend((round(n.x, 4), round(n.y, 4), round(n.z, 4)))
                if 'material' not in m:  # first drawn part decides (ASSUMPTION VIEW3D-MAT-ONE: one material per object in the app viewport)
                    mat = _viewport_material(me, ob)
                    if mat is not None:
                        m['material'] = mat
                    m['smooth'] = bool(len(me.polygons) and sum(1 for pl in me.polygons if pl.use_smooth) * 2 >= len(me.polygons))
                room = MAX_TRIS - tris_total
                nt = len(me.loop_triangles)
                take = min(nt, max(0, room))
                if take < nt:
                    truncated = True
                if np is not None:
                    tv = np.empty(nt * 3, dtype=np.int32); me.loop_triangles.foreach_get('vertices', tv)
                    tv = tv[:take * 3].astype(np.uint32) + np.uint32(base)
                    if b64:
                        m.setdefault('_idx', []).append(tv)
                    else:
                        m['indices'].extend(tv.tolist())
                else:
                    for t in me.loop_triangles[:take]:
                        a, b, c = t.vertices
                        m['indices'].extend((base + a, base + b, base + c))
                tris_total += take
                if b64:
                    m['_nv'] = base + len(me.vertices); m['_nt'] = tri0 + take
                # RT-VIEW-01: per-triangle material slot (names per object, index per triangle) — the real-time view shades each part
                mnames, fm = rt.face_materials(me, ob)
                slots = m.setdefault('materials', [])
                remap = []
                for nme in (mnames or [None]):
                    if nme not in slots:
                        slots.append(nme)
                    remap.append(slots.index(nme))
                m.setdefault('_fm', []).append((remap, fm, take))
                if inst.is_instance and ob.original.name != host:  # TRACE-01: which original object each instanced part came from (measured — the depsgraph says so)
                    m.setdefault('sources', []).append({'source': ob.original.name, 'from': tri0, 'to': tri0 + take})
            finally:
                ob.to_mesh_clear()
        for host, m in meshes.items():
            _finish_mesh(np, m, b64)
        for host, m in meshes.items():  # VIEW3D-01: the object's own transform (for moving / rotating / scaling it in the app's 3D view)
            xf = _xform(bpy.data.objects.get(host), dg)
            if xf is not None:
                m['xform'] = xf
        measures = []
        if known is None:
            for host, m in meshes.items():
                for n in names:
                    v = _measure(n, m, bpy.data.objects.get(host))
                    if v is not None:
                        measures.append({'name': n, 'object': host, 'value': v})
            out = list(meshes.values())
        else:  # PERF-LINK-01: 지문 차례(장면 물체 차례)대로 — 바뀐 물체는 메시 전부 · 같은 물체는 표시만 · 재기는 둘 다 진짜 평가값
            out = []
            for host in order:
                fp = fps[host]
                if host in skip:
                    out.append({'object': host, 'fp': fp, 'same': True})
                    vals = self._mcache[host][1]
                elif host in meshes:
                    m = meshes[host]; m['fp'] = fp; out.append(m)
                    vals = {n: _measure(n, m, bpy.data.objects.get(host)) for n in names}
                    if not truncated:
                        self._mcache[host] = (fp, vals)
                else:
                    continue
                for n in names:
                    if vals.get(n) is not None:
                        measures.append({'name': n, 'object': host, 'value': vals[n]})
            for host in list(self._mcache):
                if host not in fps:
                    del self._mcache[host]
        # RT-VIEW-01(더하기만): knownTopo = { 물체: 앱이 가진 삼각형 지문 } — 같으면 indices를 빼고 topoSame(점만 바뀌는 물결 같은 물체)
        kt = req.get('knownTopo')
        kt = kt if isinstance(kt, dict) else None
        for m in out:
            if m.get('same'):
                continue
            if kt is not None:  # 빈 {}도 '삼각형 지문 주세요'
                m['topo'] = _topo_fp(m)
                if kt.get(m['object']) == m['topo']:
                    m['topoSame'] = True
            _encode_mesh(m)
            if m.get('topoSame'):
                m.pop('indices', None)
        reply = {'type': 'evaluated', 'meshes': out, 'measures': measures, 'ms': round((time.perf_counter() - t0) * 1000, 2)}
        if known is not None:
            reply['sent'] = len(out) - len(skip)
        cams = _cameras(scene)
        if cams:
            reply['cameras'] = cams
        if truncated:
            reply['truncated'] = MAX_TRIS
        if req.get('rt', True) is not False:  # RT-VIEW-01: 재질·빛·세계(안개) — 실시간 실사 화면이 장면 빛으로 그림(옛 앱은 모르는 칸이라 그대로)
            t1 = time.perf_counter()
            reply['materials'] = rt.scene_materials(scene)
            reply['lights'] = rt.lights(scene, dg)
            reply['world'] = rt.world(scene, dg)
            try:
                vis = rt.world_visibility(scene, dg)  # TIDE-LIGHT-01: 세계 빛이 카메라 자리에서 보이는 몫(닫힌 동굴 0)
                if vis is not None:
                    reply['world']['visibility'] = vis
            except Exception:
                pass
            reply['frame'] = int(scene.frame_current)
            reply['view'] = rt.view_settings(scene, req.get('knownLut'))  # TIDE-LIGHT-01: 보기 변환 표 — 앱이 가진 표(knownLut)면 키만
            reply['render'] = rt.render_settings(scene)  # RT-CAUSTIC-01: 커스틱 켬(투과 그림자)
            try:
                reply['bounce'] = rt.bounce_lights(scene, dg)  # TIDE-LIGHT-01: 간접광 점(빛마다 처음 맞는 겉면 덩이)
            except Exception:
                pass
            reply['rtMs'] = round((time.perf_counter() - t1) * 1000, 2)
        return reply

    @staticmethod
    def _fingerprints(dg, want):
        '''PERF-LINK-01: 물체마다 평가된 메시 자료의 지문(sha1) · 물체 차례 · 삼각형 수 — 자료는 foreach_get(C 속도)로 읽어 지문만(목록을 만들지 않음).
        evaluate가 보내는 것을 정하는 모든 것을 넣는다: 점 자리·점 법선·삼각형·면 부드러움(세계 행렬과 함께) · 인스턴스 출처 · 뷰포트 재질 · 물체 변환.'''
        import hashlib
        from array import array
        hs, order, tris = {}, [], 0
        for inst in dg.object_instances:
            ob = inst.object
            host = (inst.parent.original.name if inst.is_instance and inst.parent is not None else ob.original.name)
            if want is not None and host not in want:
                continue
            if ob.type != 'MESH' and not (inst.is_instance and ob.type in ('MESH', 'CURVE', 'CURVES')):
                continue
            try:
                me = ob.to_mesh()
            except Exception:  # noqa: BLE001
                continue
            if me is None:
                continue
            try:
                me.calc_loop_triangles()
                h = hs.get(host)
                if h is None:
                    h = hs[host] = hashlib.sha1(host.encode('utf-8')); order.append(host)
                nv, nt, npl = len(me.vertices), len(me.loop_triangles), len(me.polygons)
                co = array('f', bytes(4 * 3 * nv)); me.vertices.foreach_get('co', co)
                no = array('f', bytes(4 * 3 * nv))
                try:
                    me.vertices.foreach_get('normal', no)
                except Exception:  # noqa: BLE001 - builds without vertex normal access: positions + triangles still decide the normals
                    pass
                tv = array('i', bytes(4 * 3 * nt)); me.loop_triangles.foreach_get('vertices', tv)
                sm = array('b', bytes(npl))
                try:
                    me.polygons.foreach_get('use_smooth', sm)
                except Exception:  # noqa: BLE001
                    pass
                mw = inst.matrix_world
                h.update(b'P%d %d %d|' % (nv, nt, npl)); h.update(co.tobytes()); h.update(no.tobytes()); h.update(tv.tobytes()); h.update(sm.tobytes())
                h.update(repr([round(float(mw[i][j]), 7) for i in range(4) for j in range(4)]).encode('ascii'))
                h.update(repr((bool(inst.is_instance), ob.original.name, _viewport_material(me, ob))).encode('utf-8'))
                mi = array('i', bytes(4 * npl))  # RT-VIEW-01: per-face material slots + their names decide faceMaterial
                try:
                    me.polygons.foreach_get('material_index', mi)
                except Exception:  # noqa: BLE001
                    pass
                h.update(mi.tobytes()); h.update(repr([x.name if x is not None else None for x in getattr(me, 'materials', [])]).encode('utf-8'))
                tris += nt
            finally:
                ob.to_mesh_clear()
        out = {}
        for host in order:
            h = hs[host]
            h.update(repr(_xform(bpy.data.objects.get(host), dg)).encode('utf-8'))
            out[host] = h.hexdigest()
        return out, order, tris

    # ---------- RT-VIEW-01: tracks · bake (docs/working/RT_VIEW_CONTRACT_20261122.md · integrations/blender_rt.py)
    def tracks(self, req):
        '''Sample real evaluated animation per frame over [a, b] (step ≥ 1): object/light/camera matrices, light energy/colour,
        camera view frame/lens, animated material and world inputs; geometry that changes with time is only marked (path 'geometry').'''
        scene = self.scene_obj()
        fr = req.get('frames')
        if fr is None:
            fr = [int(scene.frame_start), int(scene.frame_end)]
        ok = isinstance(fr, list) and len(fr) == 2 and all(isinstance(x, int) and not isinstance(x, bool) and -1048574 <= x <= 1048574 for x in fr) and fr[0] <= fr[1]
        step = req.get('step', 1)
        if not ok or not (isinstance(step, int) and not isinstance(step, bool) and 1 <= step <= 10000):
            raise Fail('bad-request', 'tracks: frames [a, b](정수 a ≤ b) · step(1..10000)')
        try:
            fps, out, ms = rt.tracks(scene, fr, step)
        except ValueError as e:
            raise Fail('bad-request', str(e))
        return {'type': 'tracks', 'fps': fps, 'frames': fr, 'step': step, 'tracks': out, 'ms': ms}

    def bake(self, req):
        '''Bake procedural material channels (baseColor·roughness·normal) of objects to PNGs in the folder the host names (dir —
        the app-managed bake folder) with Cycles (GPU when there is one). Keyed by object + its evaluated mesh fingerprint + material
        node trees + settings: the same key reuses the files. On a temporary copy — the user's objects and materials are untouched.'''
        scene = self.scene_obj()
        out_dir = req.get('dir')
        if not isinstance(out_dir, str) or not os.path.isabs(out_dir) or '\0' in out_dir:
            raise Fail('bad-request', 'bake: dir(절대 경로 폴더) 필요')
        size = req.get('size', 1024)
        samples = req.get('samples', 4)
        if not (isinstance(size, int) and 16 <= size <= 8192 and isinstance(samples, int) and 1 <= samples <= 1024):
            raise Fail('bad-request', 'bake: size(16..8192) · samples(1..1024)')
        chans = req.get('channels') or list(rt.BAKE_CHANNELS)
        if not isinstance(chans, list) or not chans or any(c not in rt.BAKE_CHANNELS for c in chans):
            raise Fail('bad-request', 'bake: channels는 baseColor·roughness·normal 중')
        objs = req.get('objects')
        dg = bpy.context.evaluated_depsgraph_get()
        if objs is None:
            objs = [o.name for o in scene.objects if o.type == 'MESH' and not o.hide_render and any(sl.material is not None for sl in o.material_slots)
                    and not rt.material(next(sl.material for sl in o.material_slots if sl.material is not None)).get('volumeOnly')]
        if not isinstance(objs, list) or any(not isinstance(o, str) or bpy.data.objects.get(o) is None for o in objs):
            raise Fail('not-found', 'bake: 없는 물체')
        fps, _order, _tris = self._fingerprints(dg, set(objs))
        gpu = None if req.get('cpu') else self._cycles_gpu()
        results, t0 = [], time.perf_counter()
        for name in objs:
            if name not in fps:
                results.append({'object': name, 'skipped': '평가된 메시 없음'})
                continue
            try:
                results.append({**rt.bake(scene, name, out_dir, size=size, samples=samples, channels=chans, mesh_fp=fps[name], gpu=gpu), 'fp': fps[name],
                                **({'geometryChanges': rt.geometry_time_reasons(bpy.data.objects[name])} if rt.geometry_time_reasons(bpy.data.objects[name]) else {})})
            except Exception as e:  # noqa: BLE001 - one object failing does not stop the others
                results.append({'object': name, 'error': '%s: %s' % (type(e).__name__, str(e)[:300])})
        return {'type': 'baked', 'bakes': results, 'ms': round((time.perf_counter() - t0) * 1000, 1), 'device': gpu or 'CPU'}

    # ---------- trace (TRACE-01: result → cause structure · read-only; 'ablate' changes the scene only inside one request and puts it back)
    def trace(self, req):
        what = req.get('what')
        if what == 'object':
            return {'type': 'traced', 'what': 'object', 'trace': self._trace_object(req.get('object'))}
        if what == 'pick':
            return {'type': 'traced', 'what': 'pick', 'pick': self._trace_pick(req)}
        if what == 'ablate':
            return {'type': 'traced', 'what': 'ablate', 'ablation': self._trace_ablate(req)}
        raise Fail('bad-request', 'trace.what은 object·pick·ablate')

    def _trace_object(self, name):
        obj = bpy.data.objects.get(name or '') if isinstance(name, str) else None
        if obj is None:
            raise Fail('not-found', '물체 없음: %s' % name)
        scene = self.scene_obj()
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        out = {'object': obj.name, 'type': obj.type, 'visible': bool(obj.visible_get()), 'rows': []}
        rows = out['rows']

        def row(kind, name_, grade, why, **more):
            if len(rows) < 400:
                rows.append(dict(kind=kind, name=name_, grade=grade, why=why, **more))

        if obj.data is not None:
            users = [o.name for o in bpy.data.objects if o.data == obj.data and o != obj]
            row('data', obj.data.name, 'structure', '이 물체의 %s 데이터' % obj.type.lower(), **({'sharedWith': users[:16]} if users else {}))
        p, depth = obj.parent, 0
        while p is not None and depth < 32:
            row('parent', p.name, 'structure', '부모(%d단계 위) — 위치·회전·크기를 물려받음' % (depth + 1))
            p, depth = p.parent, depth + 1
        if obj.instance_type == 'COLLECTION' and obj.instance_collection is not None:
            col = obj.instance_collection
            row('instance-collection', col.name, 'structure', '이 물체는 컬렉션 인스턴스 — 보이는 모양은 이 컬렉션의 물체들', objects=[o.name for o in col.all_objects][:32])
        for i, m in enumerate(obj.modifiers):
            entry = {'index': i, 'modType': m.type, 'on': bool(m.show_viewport)}
            if m.type == 'NODES' and m.node_group is not None:
                reach = _reachable(m.node_group)
                entry['group'] = m.node_group.name
                entry['groups'] = list(reach.keys())
                entry['nodes'] = sum(len(t.nodes) for t in reach.values())
            row('modifier', m.name, 'structure', '모디파이어 %d번째(위에서부터 차례로 적용)%s' % (i + 1, '' if m.show_viewport else ' — 꺼져 있음'), **entry)
            for ref in _id_refs(m):
                row('modifier-ref', ref['name'], 'structure', '모디파이어 %s가 가리킴(%s)' % (m.name, ref['via']), idType=ref['idType'], modifier=m.name)
        for i, slot in enumerate(obj.material_slots):
            mat = slot.material
            if mat is None:
                continue
            kinds = []
            if mat.node_tree is not None:
                kinds = sorted({n.bl_idname for n in mat.node_tree.nodes})[:24]
            row('material', mat.name, 'structure', '재질 칸 %d' % (i + 1), nodeTypes=kinds, users=int(mat.users))
        ad = obj.animation_data
        if ad is not None:
            if ad.action is not None:
                row('animation', ad.action.name, 'structure', '키프레임 애니메이션')
            for d in list(ad.drivers)[:16]:
                row('driver', d.data_path, 'structure', '드라이버(식으로 움직이는 값)')
        counts, hosts = {}, {}
        for inst in dg.object_instances:
            if not inst.is_instance or inst.parent is None:
                continue
            host, src = inst.parent.original, inst.object.original
            if host == obj:
                counts[src.name] = counts.get(src.name, 0) + 1
            if src == obj and host != obj:
                hosts[host.name] = hosts.get(host.name, 0) + 1
        own = counts.pop(obj.name, 0)
        if own:  # geometry instances made by the object's own nodes: the depsgraph does not say which object the shape came from
            row('instance-geometry', obj.name, 'measured', '평가해 보니 이 물체의 노드가 모양을 %d번 찍어 냄 — 어느 물체의 모양인지는 평가로 구분되지 않음(가리키는 물체는 구조 줄 참고)' % own, count=own)
        for src, n in sorted(counts.items()):
            row('instance-source', src, 'measured', '평가해 보니 이 물체가 %s을(를) %d번 찍어 냄(인스턴스)' % (src, n), count=n)
        for host, n in sorted(hosts.items()):
            row('instanced-by', host, 'measured', '평가해 보니 %s이(가) 이 물체를 %d번 찍어 냄' % (host, n), count=n)
        out['cameras'] = _cameras(scene)
        return out

    def _trace_pick(self, req):
        scene = self.scene_obj()
        x, y = req.get('x'), req.get('y')
        if not (_num(x) and _num(y) and 0 <= x <= 1 and 0 <= y <= 1):
            raise Fail('bad-request', 'pick: x·y는 0..1(카메라 그림 틀 안, 왼쪽 위가 0,0)')
        cam = bpy.data.objects.get(req.get('camera')) if isinstance(req.get('camera'), str) else scene.camera
        if cam is None or cam.type != 'CAMERA':
            raise Fail('not-found', '카메라 없음: %s' % req.get('camera'))
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        frame = cam.data.view_frame(scene=scene)  # camera space: top-right, bottom-right, bottom-left, top-left
        tr, br, bl, tl = frame
        p = tl + (tr - tl) * x + (bl - tl) * y
        mw = cam.matrix_world
        if cam.data.type == 'ORTHO':
            origin = mw @ p
            direction = (mw.to_3x3() @ p.__class__((0.0, 0.0, -1.0))).normalized()
        else:
            origin = mw.translation.copy()
            direction = ((mw @ p) - origin).normalized()
        hit, loc, _normal, _index, ob, matrix = scene.ray_cast(dg, origin, direction)
        if not hit or ob is None:
            return {'hit': False, 'camera': cam.name}
        src = ob.original if getattr(ob, 'original', None) is not None else ob
        host = src
        best = None
        for inst in dg.object_instances:  # an instanced hit: find which object placed it (same source, same matrix)
            if not inst.is_instance or inst.parent is None or inst.object.original != src:
                continue
            d = sum(abs(inst.matrix_world[i][j] - matrix[i][j]) for i in range(4) for j in range(4))
            if best is None or d < best[0]:
                best = (d, inst.parent.original)
        direct = any((not inst.is_instance) and inst.object.original == src for inst in dg.object_instances)
        if best is not None and (best[0] < 1e-4 or not direct):
            host = best[1]
        out = {'hit': True, 'camera': cam.name, 'object': host.name, 'location': [round(float(v), 5) for v in loc],
               'distance': round(float((loc - origin).length), 5)}
        if host != src:
            out['source'] = src.name
        return out

    def _trace_ablate(self, req):
        obj, mod, tree = self._resolve(req.get('ref'))
        names = req.get('measures')
        names = [n for n in names if isinstance(n, str)] if isinstance(names, list) else ['area', 'bbox-height', 'vertex-count']
        limit = req.get('limit') if isinstance(req.get('limit'), int) and 1 <= req.get('limit') <= 256 else 64
        budget = time.perf_counter() + (req.get('budgetMs') / 1000.0 if _num(req.get('budgetMs')) and 100 <= req.get('budgetMs') <= 120000 else 20.0)
        only = req.get('only') if isinstance(req.get('only'), list) else None

        def snap():
            r = self.evaluate({'measures': names})
            per = {}
            for m in r['meshes']:
                pos = m['positions']
                per[m['object']] = {'positions': pos, 'verts': len(pos) // 3, 'tris': len(m['indices']) // 3}
            return per, r['measures'], _hash_meshes(r['meshes']), r['meshes']

        with_meshes = req.get('withMeshes') is True and only is not None and len(only) <= 4  # cross-media compare of one cause: the app draws the ablated picture too
        base, base_measures, base_hash, _bm = snap()
        diag = {}
        for name_, b in base.items():
            p = b['positions']
            if p:
                ext = [max(p[k::3]) - min(p[k::3]) for k in range(3)]
                diag[name_] = math.sqrt(sum(e * e for e in ext)) or 1.0
        cands = []
        for it in mod.node_group.interface.items_tree:
            if getattr(it, 'item_type', '') != 'SOCKET' or it.in_out != 'INPUT' or not hasattr(it, 'default_value'):
                continue
            cur = _mod_get(mod, it.identifier)
            if cur is None:
                continue
            cands.append({'id': 'input:%s' % it.name, 'kind': 'input-default', 'label': it.name, 'item': it, 'cur': _value(cur)})
        on_path = _upstream_of_output(tree)
        for n in tree.nodes:
            if n.bl_idname in ('NodeGroupInput', 'NodeGroupOutput', 'NodeFrame', 'NodeReroute'):
                continue
            cands.append({'id': 'node:%s' % n.name, 'kind': 'node-mute', 'label': n.label or n.name, 'node': n, 'nodeType': n.bl_idname, 'onPath': n.name in on_path, 'wasMuted': bool(n.mute)})
        for l in tree.links:
            cands.append({'id': 'link:%s[%d]>%s[%d]' % (l.from_node.name, _index(l.from_node.outputs, l.from_socket), l.to_node.name, _index(l.to_node.inputs, l.to_socket)),
                          'kind': 'link-mute', 'label': '%s.%s → %s.%s' % (l.from_node.name, l.from_socket.name, l.to_node.name, l.to_socket.name), 'link': l,
                          'onPath': l.to_node.name in on_path or l.to_node.bl_idname == 'NodeGroupOutput', 'wasMuted': bool(l.is_muted)})
        if only is not None:
            cands = [c for c in cands if c['id'] in only]
        results, truncated = [], False
        for c in cands:
            if len(results) >= limit or time.perf_counter() > budget:
                truncated = True
                break
            entry = {'id': c['id'], 'kind': c['kind'], 'label': c['label']}
            for k in ('nodeType', 'onPath'):
                if k in c:
                    entry[k] = c[k]
            try:
                if c['kind'] == 'input-default':
                    it = c['item']
                    cur = _mod_get(mod, it.identifier)
                    dflt = it.default_value
                    try:
                        dflt = [float(v) for v in dflt]
                        keep = [float(v) for v in cur]
                    except TypeError:
                        keep = cur
                    entry['from'], entry['to'] = c['cur'], _value(it.default_value)
                    if entry['from'] == entry['to']:
                        entry['skipped'] = '이미 기본값'
                        results.append(entry)
                        continue
                    _mod_set(mod, it.identifier, dflt)
                    undo = lambda it=it, keep=keep: _mod_set(mod, it.identifier, keep)
                elif c['kind'] == 'node-mute':
                    if c['wasMuted']:
                        entry['skipped'] = '이미 꺼진 노드'
                        results.append(entry)
                        continue
                    c['node'].mute = True
                    undo = lambda n=c['node']: setattr(n, 'mute', False)
                else:
                    if c['wasMuted']:
                        entry['skipped'] = '이미 꺼진 연결'
                        results.append(entry)
                        continue
                    c['link'].is_muted = True
                    undo = lambda l=c['link']: setattr(l, 'is_muted', False)
            except Exception as e:  # noqa: BLE001
                entry['skipped'] = '끌 수 없음: %s' % e
                results.append(entry)
                continue
            try:
                obj.update_tag()
                bpy.context.view_layer.update()
                now, measures, h, now_meshes = snap()
                if with_meshes:
                    entry['meshes'] = now_meshes
                effects, changed = [], h != base_hash
                for name_, b in base.items():
                    a = now.get(name_)
                    if a is None:
                        effects.append({'object': name_, 'gone': True})
                        continue
                    e = {'object': name_, 'vertsFrom': b['verts'], 'vertsTo': a['verts']}
                    if a['verts'] == b['verts'] and b['verts'] > 0:
                        pa, pb = a['positions'], b['positions']
                        sq = mx = 0.0
                        for k in range(0, len(pb), 3):
                            d2 = (pa[k] - pb[k]) ** 2 + (pa[k + 1] - pb[k + 1]) ** 2 + (pa[k + 2] - pb[k + 2]) ** 2
                            sq += d2
                            if d2 > mx:
                                mx = d2
                        e['rms'] = round(math.sqrt(sq / b['verts']), 6)
                        e['max'] = round(math.sqrt(mx), 6)
                        e['rmsRel'] = round(e['rms'] / diag.get(name_, 1.0), 6)
                    effects.append(e)
                for name_ in now:
                    if name_ not in base:
                        effects.append({'object': name_, 'appeared': True})
                entry['changed'] = changed
                entry['effects'] = effects
                entry['measures'] = measures
            finally:
                undo()
                obj.update_tag()
                bpy.context.view_layer.update()
            results.append(entry)
        _per, _m, after_hash, _am = snap()
        return {'ref': {'object': obj.name, 'modifier': mod.name, 'group': tree.name}, 'base': {'measures': base_measures, 'hash': base_hash},
                'results': results, 'restored': after_hash == base_hash, **({'truncated': True} if truncated else {})}

    # ---------- render
    # BLEND-QUALITY-01 (user 2026-11-21 09:22 "화질을 그냥 일반 블렌더에서 보는 것처럼"): engines the host may ask for —
    # WORKBENCH (Blender's Solid viewport look, fast everywhere) · EEVEE (Material preview look; GPU) · CYCLES (final, denoised).
    # EEVEE that fails (no GPU context) falls back to Cycles + denoise, and the reply says which engine really drew it.
    # A scene without a camera is drawn from a temporary orthographic camera that matches the app's fixed view
    # (yaw 35°, pitch 25°, framed on the evaluated bounds) — created, rendered, removed: the scene is unchanged.
    ENGINE_ALIAS = {'EEVEE': 'EEVEE', 'BLENDER_EEVEE': 'EEVEE', 'BLENDER_EEVEE_NEXT': 'EEVEE', 'WORKBENCH': 'BLENDER_WORKBENCH',
                    'BLENDER_WORKBENCH': 'BLENDER_WORKBENCH', 'CYCLES': 'CYCLES'}

    _gpu_kind = False  # False = 아직 안 물어봄 · None = GPU 없음 · 'OPTIX' 등 = 찾은 종류(한 번만 물어봄)

    def _cycles_gpu(self):
        """RENDER-GPU-01: Cycles가 쓸 수 있는 GPU 종류(OPTIX > CUDA > HIP > ONEAPI > METAL) — 없으면 None. 그 종류의 장치를 모두 켬."""
        if self._gpu_kind is not False:
            return self._gpu_kind
        self._gpu_kind = None
        try:
            prefs = bpy.context.preferences.addons['cycles'].preferences
        except Exception:  # noqa: BLE001
            return None
        for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
            try:
                prefs.compute_device_type = kind
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type == kind]
            except Exception:  # noqa: BLE001
                continue
            if devs:
                for d in prefs.devices:
                    d.use = d.type == kind
                self._gpu_kind = kind
                return kind
        try:
            prefs.compute_device_type = 'NONE'
        except Exception:  # noqa: BLE001
            pass
        return None

    @staticmethod
    def _eevee_id():
        ids = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
        return next((i for i in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE') if i in ids), None)

    @staticmethod
    def _gpu_info():
        try:
            import gpu  # initialised once any GPU engine has drawn
            return {'backend': gpu.platform.backend_type_get(), 'device': gpu.platform.device_type_get(), 'renderer': gpu.platform.renderer_get()[:80]}
        except Exception:  # noqa: BLE001
            return None

    def _temp_camera(self, scene, fit=None):
        import mathutils
        if isinstance(fit, dict) and isinstance(fit.get('c'), list) and len(fit['c']) == 3 and all(isinstance(v, (int, float)) and math.isfinite(v) for v in fit['c']) \
                and isinstance(fit.get('r'), (int, float)) and math.isfinite(fit['r']) and fit['r'] > 0:
            c, r = mathutils.Vector(fit['c']), float(fit['r'])  # the host's own view fit (same centre·radius as its fixed view)
            return self._ortho_view(scene, c, r)
        pts = []
        dg = bpy.context.evaluated_depsgraph_get()
        for ob in scene.objects:
            if ob.type in ('MESH', 'CURVE', 'FONT', 'SURFACE', 'META') and not ob.hide_render:
                ev = ob.evaluated_get(dg)
                pts += [ev.matrix_world @ mathutils.Vector(c) for c in ev.bound_box]
        if not pts:
            raise Fail('unsupported', '카메라도 그릴 물체도 없는 장면')
        lo = [min(p[i] for p in pts) for i in range(3)]
        hi = [max(p[i] for p in pts) for i in range(3)]
        c = mathutils.Vector([(lo[i] + hi[i]) / 2 for i in range(3)])
        r = max(1e-4, max(hi[i] - lo[i] for i in range(3)) / 2)
        return self._ortho_view(scene, c, r)

    @staticmethod
    def _free_camera(scene, v):
        """VIEW3D-01: a temporary perspective camera at the app's free-view pose. v = {matrix: 16 row-major world, fov: vertical radians, near?, far?}."""
        import mathutils
        ok = isinstance(v, dict) and isinstance(v.get('matrix'), list) and len(v['matrix']) == 16 and all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in v['matrix']) \
            and isinstance(v.get('fov'), (int, float)) and 0.01 <= v['fov'] <= 3.0
        if not ok:
            raise Fail('bad-request', 'view: matrix[16]·fov(0.01..3 rad) 필요')
        mm = v['matrix']
        data = bpy.data.cameras.new('CW_TempView')
        data.type = 'PERSP'
        data.sensor_fit = 'VERTICAL'
        data.angle = float(v['fov'])
        near, far = v.get('near'), v.get('far')
        if isinstance(near, (int, float)) and isinstance(far, (int, float)) and 0 < near < far and math.isfinite(far):
            data.clip_start, data.clip_end = float(near), float(far)
        obj = bpy.data.objects.new('CW_TempView', data)
        obj.matrix_world = mathutils.Matrix([mm[0:4], mm[4:8], mm[8:12], mm[12:16]])
        scene.collection.objects.link(obj)
        return obj

    @staticmethod
    def _world_dark(world):
        if world is None:
            return True
        tree = world.node_tree if getattr(world, 'use_nodes', False) else None
        if tree is None:
            return max(world.color[:3]) < 0.02
        out = next((n for n in tree.nodes if n.type == 'OUTPUT_WORLD' and n.is_active_output), None)
        link = out.inputs['Surface'].links[0] if out is not None and out.inputs['Surface'].links else None
        if link is None:
            return True
        bg = link.from_node
        if bg.type != 'BACKGROUND':
            return False  # something else lights the world — leave it
        if bg.inputs['Color'].is_linked or bg.inputs['Strength'].is_linked:
            return False
        return max(bg.inputs['Color'].default_value[:3]) * bg.inputs['Strength'].default_value < 0.02

    def _preview_look(self, scene, engine, studio):
        undo, made = [], {'studio': False}
        if engine == 'BLENDER_WORKBENCH':
            sh = scene.display.shading
            keep = (sh.light, sh.color_type)
            undo.append(lambda: (setattr(sh, 'light', keep[0]), setattr(sh, 'color_type', keep[1])))
            sh.light, sh.color_type = 'STUDIO', 'MATERIAL'
            for mat in bpy.data.materials:
                tree = mat.node_tree if getattr(mat, 'use_nodes', False) else None
                node = next((n for n in tree.nodes if n.type in ('BSDF_PRINCIPLED', 'BSDF_GLASS')), None) if tree is not None else None
                s = node.inputs.get('Base Color') or node.inputs.get('Color') if node is not None else None
                if s is None or not hasattr(s, 'default_value'):
                    continue
                old = tuple(mat.diffuse_color)
                undo.append(lambda m=mat, o=old: setattr(m, 'diffuse_color', o))
                mat.diffuse_color = (s.default_value[0], s.default_value[1], s.default_value[2], old[3])
        if studio and engine == 'EEVEE' and self._world_dark(scene.world):
            keep_world = scene.world
            w = bpy.data.worlds.new('CW_TempStudio')
            try:
                w.use_nodes = True
                nt = w.node_tree
                bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
                bg.inputs['Strength'].default_value = 1.0
                bg.inputs['Color'].default_value = (0.62, 0.66, 0.72, 1.0)
                try:  # soft sky-over-ground gradient (HDRI-like): generated Z → colour ramp
                    tc, sep, ramp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
                    mp = nt.nodes.new('ShaderNodeMapRange')
                    mp.inputs['From Min'].default_value, mp.inputs['From Max'].default_value = -1.0, 1.0
                    ramp.color_ramp.elements[0].color = (0.10, 0.10, 0.11, 1.0)
                    ramp.color_ramp.elements[1].color = (1.0, 1.02, 1.08, 1.0)
                    mid = ramp.color_ramp.elements.new(0.5)
                    mid.color = (0.45, 0.47, 0.5, 1.0)
                    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
                    nt.links.new(sep.outputs['Z'], mp.inputs['Value'])
                    nt.links.new(mp.outputs[0], ramp.inputs[0])
                    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
                except Exception:  # noqa: BLE001 — the flat colour above stays
                    pass
            except Exception:  # noqa: BLE001
                w.color = (0.62, 0.66, 0.72)
            scene.world = w
            made['studio'] = True
            undo.append(lambda: (setattr(scene, 'world', keep_world), bpy.data.worlds.remove(w)))

        def restore():
            for f in reversed(undo):
                try:
                    f()
                except Exception:  # noqa: BLE001
                    pass
        return {'restore': restore, 'studio': made['studio']}

    @staticmethod
    def _ortho_view(scene, c, r):
        import mathutils
        yaw, pitch = math.radians(35), math.radians(25)
        R = mathutils.Vector((math.cos(yaw), -math.sin(yaw), 0.0))
        U = mathutils.Vector((math.sin(yaw) * math.sin(pitch), math.cos(yaw) * math.sin(pitch), math.cos(pitch)))
        D = mathutils.Vector((math.sin(yaw) * math.cos(pitch), math.cos(yaw) * math.cos(pitch), -math.sin(pitch)))  # looking 25° down (app blend-view.ts)
        rot = mathutils.Matrix((R, U, -D)).transposed()
        data = bpy.data.cameras.new('CW_TempView')
        data.type = 'ORTHO'
        w, h = scene.render.resolution_x, scene.render.resolution_y
        data.ortho_scale = max(w, h) / (min(w, h) * 0.36) * r
        data.clip_start, data.clip_end = 0.001, r * 40
        obj = bpy.data.objects.new('CW_TempView', data)
        obj.matrix_world = mathutils.Matrix.Translation(c - D * (r * 20)) @ rot.to_4x4()
        scene.collection.objects.link(obj)
        return obj

    def render(self, req):
        out = req.get('out')
        w, h = req.get('width'), req.get('height')
        if not isinstance(out, str) or not out.lower().endswith('.png') or not all(isinstance(x, int) and 16 <= x <= 4096 for x in (w, h)):
            raise Fail('bad-request', 'out(.png)·width·height(16..4096) 필요')
        scene = self.scene_obj()
        t0 = time.perf_counter()
        r = scene.render
        asked = self.ENGINE_ALIAS.get(req.get('engine'), 'CYCLES')
        s = req.get('samples')
        samples = s if isinstance(s, int) and 1 <= s <= 4096 else 16
        r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
        r.image_settings.file_format = 'PNG'
        r.filepath = out
        # TIDE-ANIM-01: an animation frame — render the scene AT that frame (frame_set: keyframes·drivers·GN scene time), then put the
        # current frame back (the world timeline owns it). Animation frames keep the scene's own look (film·world) like the final render.
        fr = req.get('frame')
        anim = fr is not None
        if anim and not (isinstance(fr, int) and not isinstance(fr, bool) and -1048574 <= fr <= 1048574):
            raise Fail('bad-request', 'render frame: 정수 필요')
        keep_frame = int(scene.frame_current)
        timing = {}
        if anim and keep_frame != fr:
            tf = time.perf_counter()
            scene.frame_set(fr)
            timing['frameSet'] = round((time.perf_counter() - tf) * 1000, 1)
        temp, view, keep_cam = None, scene.camera.name if scene.camera is not None else None, scene.camera
        if req.get('view') is not None:  # VIEW3D-01: the app's own free view — a temporary camera at that pose (the scene's camera is put back)
            temp = self._free_camera(scene, req.get('view'))
            scene.camera, view = temp, 'free'
        elif scene.camera is None:
            temp = self._temp_camera(scene, req.get('fit'))
            scene.camera, view = temp, 'temp'

        def use(engine):
            if engine == 'EEVEE':
                ee = self._eevee_id()
                if ee is None:
                    raise Fail('unsupported', 'EEVEE 없음')
                r.engine = ee
                if hasattr(scene.eevee, 'taa_render_samples'):
                    scene.eevee.taa_render_samples = samples
                return ee
            r.engine = engine
            if engine == 'CYCLES':
                # RENDER-GPU-01(PC 11-22: 4K 최종 렌더가 CPU 고정이라 6분 넘게 걸림): 이 PC에 Cycles GPU(OptiX·CUDA·HIP·oneAPI·Metal)가
                # 있으면 그것으로, 없으면 CPU. 쓴 장치는 답에 적음(render_device). GPU 렌더가 실패하면 아래에서 CPU로 한 번 더.
                gpu_kind = self._cycles_gpu() if not req.get('cpu') else None
                scene.cycles.device = 'GPU' if gpu_kind else 'CPU'
                self._render_device = gpu_kind or 'CPU'
                scene.cycles.samples = samples
                scene.cycles.use_denoising = True
                try:
                    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
                except Exception:  # noqa: BLE001
                    pass
            return engine

        fell = None
        # previews (WORKBENCH·EEVEE) draw on a transparent film so the app's dark stage shows behind, like Blender's viewport;
        # the final Cycles render keeps the scene's own film setting. Restored after (the scene is unchanged).
        film = r.film_transparent
        mb_keep = r.use_motion_blur
        if req.get('motionBlur') is False:  # RT-VIEW-01(더하기만): 움직임 흐림만 이 한 장에서 끔(EEVEE는 흐림 단계마다 장면을 다시 그려 한 장 값이 약 2배 — 측정) · 뒤에 되돌림 · 답 look에 적힘
            r.use_motion_blur = False
        if asked != 'CYCLES' and not anim:
            r.film_transparent = True
        # VIEW3D-01: preview look only — Solid shows the materials' real base colours, and a scene whose world is black gets a
        # temporary studio world for the EEVEE preview (asked with studio: true). Both are put back; the reply says 'studio'.
        undo_look = self._preview_look(scene, asked, bool(req.get('studio'))) if asked != 'CYCLES' and not anim else {'restore': (lambda: None), 'studio': False}
        try:
            engine = use(asked)
            tr = time.perf_counter()
            try:
                bpy.ops.render.render(write_still=True)
                timing['render'] = round((time.perf_counter() - tr) * 1000, 1)  # RT-VIEW-01 측정: 엔진 그리기 + PNG 쓰기(한 호출)
            except Exception as e:  # noqa: BLE001
                if asked == 'CYCLES' and scene.cycles.device == 'GPU':
                    fell = 'GPU 렌더 실패 → CPU: %s' % str(e)[:160]
                    scene.cycles.device = 'CPU'
                    self._render_device = 'CPU'
                    bpy.ops.render.render(write_still=True)
                elif asked != 'EEVEE':
                    raise Fail('blender-error', '렌더 실패: %s' % e)
                fell = 'EEVEE 실패 → Cycles: %s' % str(e)[:160]
                engine = use('CYCLES')
                scene.cycles.samples = min(samples, 16)
                bpy.ops.render.render(write_still=True)
        except Fail:
            raise
        except Exception as e:  # noqa: BLE001
            raise Fail('blender-error', '렌더 실패: %s' % e)
        finally:
            r.film_transparent = film
            mb_used = bool(r.use_motion_blur)
            r.use_motion_blur = mb_keep
            undo_look['restore']()
            if temp is not None:
                scene.camera = keep_cam
                data = temp.data
                bpy.data.objects.remove(temp, do_unlink=True)
                bpy.data.cameras.remove(data)
            if anim and int(scene.frame_current) != keep_frame:
                tf = time.perf_counter()
                scene.frame_set(keep_frame)
                timing['restore'] = round((time.perf_counter() - tf) * 1000, 1)
        if not os.path.isfile(out):
            raise Fail('blender-error', '렌더 파일이 안 생김')
        gi = self._gpu_info() if engine != 'CYCLES' else None
        return {'type': 'rendered', 'out': out, 'ms': round((time.perf_counter() - t0) * 1000, 1), 'engine': engine, 'view': view,
                'width': w, 'height': h, **({'gpu': gi} if gi else {}), **({'fallback': fell} if fell else {}), **({'studio': True} if undo_look['studio'] else {}),
                **({'render_device': getattr(self, '_render_device', 'CPU')} if engine == 'CYCLES' else {}), **({'frame': fr} if anim else {}), 'timing': timing,
                # RT-VIEW-01 측정: 그 장면 설정이 한 장 값을 얼마나 키우는지(PC에서 숫자를 그대로 받으려고)
                'look': {'motionBlur': mb_used, 'mbSteps': int(getattr(scene.eevee, 'motion_blur_steps', 1)),
                         'volumeSamples': int(getattr(scene.eevee, 'volumetric_samples', 0)), 'volumeTile': str(getattr(scene.eevee, 'volumetric_tile_size', '')),
                         'volumeShadows': bool(getattr(scene.eevee, 'use_volumetric_shadows', False)), 'raytracing': bool(getattr(scene.eevee, 'use_raytracing', False)),
                         'shadowLights': sum(1 for o in scene.objects if o.type == 'LIGHT' and not o.hide_render and getattr(o.data, 'use_shadow', False))}}

    # ---------- frame (WORLD-TIME-01): the app's world timeline sets the scene frame (view state, not an edit)
    def frame(self, req):
        '''World timeline -> scene frame. seconds (>= 0): frame = frame_start + round(seconds * fps). Or frame (int) directly.
        Keyframed animation then shows at that time in evaluate/render. Nothing in the file's data is changed besides the current frame.'''
        scene = self.scene_obj()
        fps = float(scene.render.fps) / float(scene.render.fps_base or 1.0)
        sec, fr = req.get('seconds'), req.get('frame')
        if isinstance(sec, (int, float)) and not isinstance(sec, bool) and math.isfinite(sec) and 0 <= sec <= 1e7:
            target = int(scene.frame_start) + int(round(float(sec) * fps))
        elif isinstance(fr, int) and not isinstance(fr, bool) and -1048574 <= fr <= 1048574:
            target = fr
        else:
            raise Fail('bad-request', 'frame: seconds(0..1e7) 또는 frame(정수) 필요')
        target = max(-1048574, min(1048574, target))
        if int(scene.frame_current) != target:
            scene.frame_set(target)
        return {'type': 'framed', 'frame': int(scene.frame_current), 'fps': fps, 'start': int(scene.frame_start), 'end': int(scene.frame_end)}

    # ---------- state (MOMENT-01): the whole editable scene state, as plain data + a hash
    def state(self, req):
        '''Without path: the open scene as it is now (copy + edits applied in memory). With path: another .blend the host names
        (e.g. a hand-off copy a person edited in a Blender window) — read without losing the open scene: the open scene is saved to a
        temporary copy first (copy=True, the open path does not change), the other file is opened with scripts off, described, and the
        temporary copy is opened again. The other file is never written.'''
        path = req.get('path')
        if path is None:
            st = _describe(self.scene_obj())
            return {'type': 'state', 'state': st, 'hash': _state_hash(st)}
        if not isinstance(path, str) or not path.lower().endswith('.blend') or not os.path.isfile(path):
            raise Fail('not-found' if isinstance(path, str) else 'bad-request', 'path(.blend) 없음')
        import tempfile
        tmpdir = tempfile.mkdtemp(prefix='cw-state-')
        keep = os.path.join(tmpdir, 'open.blend')
        opened = self.opened
        try:
            bpy.ops.wm.save_as_mainfile(filepath=keep, check_existing=False, copy=True, compress=False, relative_remap=True)  # relative paths remapped so images still resolve from the temp copy
            self._autoexec_off()
            bpy.ops.wm.open_mainfile(filepath=path, load_ui=False, use_scripts=False)
            st = _describe(self.scene_obj())
        except Exception as e:  # noqa: BLE001
            raise Fail('blender-error', '읽을 수 없음: %s' % e)
        finally:
            try:
                bpy.ops.wm.open_mainfile(filepath=keep, load_ui=False, use_scripts=False)
            finally:
                self.opened = opened
                try:
                    os.remove(keep)
                    os.rmdir(tmpdir)
                except OSError:
                    pass
        return {'type': 'state', 'state': st, 'hash': _state_hash(st)}

    # ---------- AI-MCP-01: Blender MCP on 127.0.0.1 (the app turns it on around an AI request)
    def mcp(self, req):
        action = req.get('action')
        if self.journal is None:
            self.journal = ms.McpJournal(bpy, _describe, _state_hash)
        if action == 'start':
            if self.work is None:
                raise Fail('bad-request', 'MCP 소켓은 --stdio 실행에서만')
            port = req.get('port', 9876)
            if not isinstance(port, int) or isinstance(port, bool) or not 1024 <= port <= 65535:
                raise Fail('bad-request', 'port는 1024~65535')
            if self.mcp_sock is None:
                self.mcp_sock = ms.McpSocket(self.work)
            return {'type': 'mcp', **self.mcp_sock.start(port)}
        if action == 'stop':
            return {'type': 'mcp', **(self.mcp_sock.stop() if self.mcp_sock else {'listening': False})}
        if action == 'status':
            return {'type': 'mcp', **(self.mcp_sock.status() if self.mcp_sock else {'listening': False}), 'entries': self.journal.public()}
        if action == 'log':
            return {'type': 'mcp', 'entries': self.journal.public(), 'pins': self.journal.public_pins(), 'hash': self.journal.scene_hash(), 'dirty': self.mcp_dirty}
        # CMO-BTX(사용자 11-25 18:18 결정 2): Code Mode run 하나 = 체크포인트 하나(blender_mcp_socket.py MAX_* 주석)
        if action in ('pin', 'restore', 'keep', 'unpin'):
            pid = req.get('pin')
            if action != 'pin' and (not isinstance(pid, int) or isinstance(pid, bool)):
                raise Fail('bad-request', 'pin(번호)이 필요해요')
            if action == 'pin':
                try:
                    r = self.journal.pin(self.opened, req.get('label') or '')
                except Exception as e:  # noqa: BLE001 - 디스크·한도: run을 시작하지 않게 이유를 돌려줌
                    raise Fail('blender-error', '체크포인트를 못 만들어 run을 시작하지 않아요: %s' % e)
                return {'type': 'mcp', **r}
            if action == 'restore':
                r = self.journal.restore(pid, self.opened, only_kept=req.get('only_kept') is True)
                if r is None:
                    raise Fail('not-found', '그 run 체크포인트가 없어요(이미 정리됐거나 오래돼 지워짐 — 실행기가 다시 켜졌을 수도): %s' % pid)
                if r.get('error') == 'not-kept':
                    raise Fail('bad-request', '채택한 run의 체크포인트만 화면에서 되돌려요: %s' % pid)
                if r.get('error') == 'other-scene':
                    raise Fail('stale', '다른 장면에서 만든 체크포인트예요 — 지금 장면에 덮지 않음: %s' % pid)
                self.mcp_dirty = True  # 되돌린 장면도 작품 기록·떠 둔 사본과 다를 수 있음
                return {'type': 'mcp', **r}
            r = self.journal.keep_pin(pid) if action == 'keep' else self.journal.unpin(pid)
            if r is None:
                raise Fail('not-found', '그 run 체크포인트가 없어요: %s' % pid)
            return {'type': 'mcp', **r}
        if action == 'revert':
            eid = req.get('entry')
            if not isinstance(eid, int) or isinstance(eid, bool):
                raise Fail('bad-request', 'entry(번호)가 필요해요')
            r = self.journal.revert(eid)
            if r is None:
                raise Fail('not-found', '그 기록이 없어요(이미 되돌렸거나 오래돼 지워짐): %s' % eid)
            if r.get('error') == 'covered':
                raise Fail('bad-request', '체크포인트가 덮는 기록(Code Mode run·AI 부름 안)이라 하나씩 못 되돌려요 — 체크포인트(pin %s)로 통째로 되돌려요' % r.get('pin'))
            self.mcp_dirty = True  # 되돌린 장면도 작품 기록·떠 둔 사본과 다를 수 있음
            return {'type': 'mcp', **r}
        if action == 'command':  # the same commands the socket serves, straight from the host (the app's own MCP proxy, no port)
            cmd = req.get('command')
            if not isinstance(cmd, dict):
                raise Fail('bad-request', 'command {type, params}가 필요해요')
            return {'type': 'mcp', 'answer': self._mcp_run(cmd)}
        raise Fail('bad-request', 'mcp action은 start·stop·status·log·revert·command·pin·restore·keep·unpin')

    def mcp_from_socket(self, cmd):
        if self.opened is None:
            return {'status': 'error', 'message': '앱 안 Blender에 아직 열린 장면이 없어요(앱에서 3D 장면을 먼저 여세요)'}
        if self.journal is None:
            self.journal = ms.McpJournal(bpy, _describe, _state_hash)
        return self._mcp_run(cmd)

    def _mcp_run(self, cmd):
        answer = ms.run_command(bpy, self.journal, cmd)
        # 고친 코드가 중간에 실패해도 장면이 바뀌었을 수 있음 → 기록의 지문 전/후로 판단
        last = self.journal.entries[-1] if self.journal.entries else None
        if cmd.get('type') == 'execute_code' and last is not None and isinstance(answer, dict) and answer.get('entry', (answer.get('result') or {}).get('entry')) == last['id'] and last['before'] != last['after']:
            self.mcp_dirty = True
        return answer

    def _evaluate_at(self, req, fr):
        '''RT-VIEW-01 · RT3(더하기만 — frame 없는 evaluate는 예전 그대로): 그 프레임으로 평가하고 장면의 지금 프레임은 되돌림
        (앱의 맞춤 바퀴·렌더·재기가 쓰는 지금 프레임을 건드리지 않음 — 실시간 화면의 지오메트리 프레임 미리 받기). 답에 frame = 평가한 프레임.'''
        scene = self.scene_obj()
        prev = int(scene.frame_current)
        if prev != fr:
            scene.frame_set(fr)
        try:
            body = self.evaluate(req)
        finally:
            if prev != fr:
                scene.frame_set(prev)
        body['frame'] = fr
        return body

    # ---------- loop
    # ---------- CW-BUS-01: the shared value bus (every program influences every other)
    def bus(self, req):
        """Set scene custom properties cw_bus_<name> from the app's bus, then read every cw_out_<name> custom property
        (on the scene or on any object, after evaluation — so a driver or keyframe that writes cw_out_* is read live).
        Build your Blender part to READ scene['cw_bus_<name>'] in drivers and to WRITE cw_out_<name> for the others."""
        scene = self.scene_obj()
        got = req.get('set') if isinstance(req.get('set'), dict) else {}
        n = 0
        for k, v in list(got.items())[:64]:
            if isinstance(k, str) and BUS_NAME.match(k) and isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and abs(v) <= 1e6:
                scene['cw_bus_' + k] = float(v)
                n += 1
        if n:
            scene.update_tag()
            for ob in scene.objects:
                if ob.animation_data and ob.animation_data.drivers:
                    ob.update_tag()
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        out = {}

        def take(idb):
            for key in idb.keys():
                if isinstance(key, str) and key.startswith('cw_out_') and BUS_NAME.match(key[7:]) and len(out) < 64:
                    try:
                        v = float(idb[key])
                    except (TypeError, ValueError):
                        continue
                    if math.isfinite(v):
                        out[key[7:]] = v
        take(scene.evaluated_get(dg))
        for ob in scene.objects:
            if ob.keys():
                take(ob.evaluated_get(dg))
        return {'type': 'bus', 'set': n, 'out': out}

    def handle(self, req):
        rid, gen = req.get('id'), req.get('gen')
        kind = req.get('type')
        try:
            if not isinstance(rid, int) or isinstance(rid, bool):
                raise Fail('bad-request', 'id 없음')
            self._check_gen(req, kind)
            fn = {'open': self.open, 'close': self.close, 'read': self.read, 'edit': self.edit, 'evaluate': self.evaluate, 'render': self.render, 'trace': self.trace, 'frame': self.frame,
                  'save': self.save, 'state': self.state, 'invert': self.invert, 'mesh': lambda r: mx.read(r), 'mcp': self.mcp, 'bus': self.bus, 'tracks': self.tracks, 'bake': self.bake, 'ping': lambda _r: {'type': 'done', 'note': 'pong %s %s' % (VERSION, bpy.app.version_string)}}.get(kind)
            if fn is None:
                raise Fail('bad-request', '모르는 요청: %s' % kind)
            if (kind in ('read', 'edit', 'evaluate', 'render', 'save', 'trace', 'state', 'invert', 'frame', 'tracks', 'bake', 'mesh', 'bus') or (kind == 'mcp' and req.get('action') in ('command', 'revert', 'log', 'pin', 'restore'))) and self.opened is None:
                raise Fail('bad-request', '먼저 open')
            fr = req.get('frame') if kind == 'evaluate' else None
            if isinstance(fr, int) and not isinstance(fr, bool) and -1048574 <= fr <= 1048574:
                body = self._evaluate_at(req, fr)
            else:
                body = fn(req)
            return dict(id=rid, gen=gen, ok=True, **body)
        except Fail as f:
            return {'id': rid if isinstance(rid, int) else -1, 'gen': gen, 'ok': False, 'error': str(f), 'code': f.code}
        except Exception as e:  # noqa: BLE001 - never die on one request
            return {'id': rid if isinstance(rid, int) else -1, 'gen': gen, 'ok': False, 'error': '%s: %s' % (type(e).__name__, e), 'code': 'blender-error'}


def _plain_value(v):
    '''Socket / modifier value as plain JSON (vectors and colours become lists).'''
    if isinstance(v, (bool, int, float, str)) or v is None:
        return v
    try:
        return [float(x) for x in v]
    except TypeError:
        return v


def _cas(cur, expect, what):
    '''TXN-GROUP-01: write only if the value is still what the app saw (same words as the other bridges' Q-01 CAS).
    All edits in one request are checked before any is applied (the loop above validates first only for kinds), so a
    CAS failure here can come after earlier edits in the same request — the host sends one value per request for CAS.'''
    if isinstance(cur, bool) or isinstance(expect, bool):
        ok = cur == expect
    elif _num(cur) and _num(expect):
        ok = abs(cur - expect) <= 1e-4 * max(1.0, abs(expect))
    elif isinstance(cur, list) and isinstance(expect, list) and len(cur) == len(expect):
        ok = all(_num(b) and abs(a - b) <= 1e-4 * max(1.0, abs(b)) for a, b in zip(cur, expect))
    else:
        ok = cur == expect
    if not ok:
        raise Fail('conflict', '%s changed since the app saw it (now %s, expected %s)' % (what, json.dumps(cur), json.dumps(expect)))


def _keyed_inputs(obj, mod):
    '''ART-TIDEWELL-01: identifiers of this GN modifier's group inputs that an F-curve on the object drives
    (Blender 5.x path modifiers["M"].properties.inputs.Socket_N.value · 4.x modifiers["M"]["Socket_N"]).'''
    if obj is None or mod is None or obj.animation_data is None:
        return set()
    out = set()
    head5 = 'modifiers["%s"].properties.inputs.' % mod.name
    head4 = 'modifiers["%s"]["' % mod.name
    try:
        paths = bb._fcurves_of(obj.animation_data) or []
    except Exception:  # noqa: BLE001 - unreadable action: say nothing rather than guess
        return set()
    for p in paths:
        if p.startswith(head5) and p.endswith('.value'):
            out.add(p[len(head5):-len('.value')])
        elif p.startswith(head4) and p.endswith('"]'):
            out.add(p[len(head4):-2])
    return out


def _mod_get(mod, ident):
    '''Value a Geometry Nodes modifier gives one group input. Blender 5.x: mod.properties.inputs.<identifier>.value
    (ID properties are gone); Blender 4.x: mod[identifier]. None when there is no value (geometry, attribute input).'''
    props = getattr(mod, 'properties', None)
    ins = getattr(props, 'inputs', None) if props is not None else None
    if ins is not None and hasattr(ins, ident):
        item = getattr(ins, ident)
        if getattr(item, 'type', None) == 'ATTRIBUTE' or not hasattr(item, 'value'):
            return None
        return item.value
    try:
        return mod[ident]
    except (KeyError, TypeError):
        return None


def _mod_set(mod, ident, value):
    props = getattr(mod, 'properties', None)
    ins = getattr(props, 'inputs', None) if props is not None else None
    if ins is not None and hasattr(ins, ident):
        getattr(ins, ident).value = value
        return
    mod[ident] = value


def _index(socks, s):
    for i, x in enumerate(socks):
        if x == s:
            return i
    return -1


def _reachable(root):
    out, queue = {root.name: root}, [root]
    while queue:
        t = queue.pop(0)
        for n in t.nodes:
            inner = getattr(n, 'node_tree', None)
            if inner is not None and inner.name not in out:
                out[inner.name] = inner
                queue.append(inner)
    return out


def _coerce(cur, v):
    if isinstance(cur, bool):
        if not isinstance(v, bool):
            raise Fail('bad-request', '참/거짓 값이어야 함')
        return v
    if isinstance(cur, int):
        if not _num(v):
            raise Fail('bad-request', '숫자여야 함')
        return int(round(v))
    if isinstance(cur, float):
        if not _num(v):
            raise Fail('bad-request', '숫자여야 함')
        return float(v)
    try:
        n = len(cur)
    except TypeError:
        raise Fail('unsupported', '바꿀 수 없는 값 종류')
    if not isinstance(v, list) or len(v) != n or not all(_num(x) for x in v):
        raise Fail('bad-request', '숫자 %d개 목록이어야 함' % n)
    return [float(x) for x in v]


def _linked_colour(sock, depth=0):
    '''RT-VIEW-01 RT4: a representative (mean) linear colour for a node-driven colour input — follows Mix (A side, B when unlinked as a
    constant factor) / Gamma-free chains to a Color Ramp (mean of 33 samples) or an Image (pixel mean). None = can't tell (caller keeps its value).
    An estimate only (approx) — the real per-pixel colour needs a bake (contract maps.baseColor, RT1).'''
    if depth > 8 or not sock.is_linked:
        return None
    nd = sock.links[0].from_node
    if nd.type == 'VALTORGB':
        cs = [nd.color_ramp.evaluate(i / 32.0) for i in range(33)]
        return [sum(c[k] for c in cs) / 33.0 for k in range(3)]
    if nd.type == 'TEX_IMAGE' and nd.image is not None and nd.image.size[0] * nd.image.size[1] <= 4096 * 4096:
        px = list(nd.image.pixels)
        n = len(px) // 4
        return [sum(px[k::4]) / n for k in range(3)] if n else None
    if nd.type == 'MIX' and getattr(nd, 'data_type', '') == 'RGBA':
        a, b, f = nd.inputs[6], nd.inputs[7], nd.inputs[0]
        ca = _linked_colour(a, depth + 1) if a.is_linked else list(a.default_value[:3])
        if ca is None:
            return None
        if b.is_linked or f.is_linked:
            return ca
        fac = float(f.default_value)
        cb = list(b.default_value[:3])
        if nd.blend_type == 'MULTIPLY':
            return [x * (1 - fac + fac * y) for x, y in zip(ca, cb)]
        if nd.blend_type == 'MIX':
            return [x * (1 - fac) + y * fac for x, y in zip(ca, cb)]
        return ca
    return None


def _viewport_material(me, ob):
    """VIEW3D-01: the values the app's real-time viewport shades with — read from the object's first material
    (Principled / Glass BSDF defaults; a linked input still reports its default → 'approx'). None = no material (the app draws grey)."""
    mats = list(getattr(me, 'materials', []))
    mat = None
    if len(mats) > 1 and len(me.polygons):  # RT-VIEW-01 RT4: one colour per object → the material covering the most faces (not the first slot:
        # Tidewell 'Crystal' showed its gold needle inclusions, 'Cavern' its halite cubes). Per-face materials = contract faceMaterial (RT1).
        idx = [0] * len(me.polygons)
        me.polygons.foreach_get('material_index', idx)
        count = {}
        for i in idx:
            count[i] = count.get(i, 0) + 1
        for i, _n in sorted(count.items(), key=lambda kv: (-kv[1], kv[0])):
            if 0 <= i < len(mats) and mats[i] is not None:
                mat = mats[i]
                break
    if mat is None:
        mat = next((x for x in mats if x is not None), None)
    if mat is None:
        mat = next((sl.material for sl in getattr(ob, 'material_slots', []) if sl.material is not None), None)
    if mat is None:
        return None
    out = {'name': mat.name, 'color': [_r(c) for c in mat.diffuse_color[:3]], 'metallic': _r(mat.metallic), 'roughness': _r(mat.roughness), 'alpha': _r(mat.diffuse_color[3])}
    tree = mat.node_tree if getattr(mat, 'use_nodes', False) else None
    if tree is None:
        return out
    # TIDE-ANIM-01: volume-only material (Material Output: Volume linked, Surface not) — a mist/fog box has no surface to shade.
    # The app's real-time view drew it as an opaque grey box around the camera (Tidewell 'Mist' → the live view looked empty).
    mo = next((n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None) or next((n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL'), None)
    if mo is not None and mo.inputs.get('Volume') is not None and mo.inputs['Volume'].is_linked and not mo.inputs['Surface'].is_linked:
        out['volume'] = True
    node = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) or next((n for n in tree.nodes if n.type == 'BSDF_GLASS'), None)
    if node is None:
        return out
    approx = False

    def val(*names):
        nonlocal approx
        for nme in names:
            s = node.inputs.get(nme)
            if s is not None and hasattr(s, 'default_value'):
                approx = approx or s.is_linked
                return s.default_value
        return None
    col = val('Base Color', 'Color')
    if col is not None:
        out['color'] = [_r(c) for c in col[:3]]
        bc = node.inputs.get('Base Color') or node.inputs.get('Color')
        dc = tuple(mat.diffuse_color[:3])
        est = _linked_colour(bc) if bc is not None and bc.is_linked else None
        if est is not None:
            out['color'] = [_r(c) for c in est]  # RT-VIEW-01 RT4: estimated from the ramp/image feeding it (approx — not a bake)
        if bc is not None and bc.is_linked and any(abs(c - 0.8) > 1e-3 for c in dc):
            # RT-VIEW-01 RT4: a node-driven colour reports its socket default (often 0.8 grey — Tidewell walls showed white). The material's own
            # 'Viewport Display' colour, when the author set it, is the representative colour (Blender's Solid view uses it too) — still approx.
            out['color'] = [_r(c) for c in dc]
    maps = {}
    for kind, key in (('BaseColor', 'baseColor'), ('Roughness', 'roughness'), ('Normal', 'normal'), ('Height', 'height')):
        t = tree.nodes.get('TW_Photo_' + kind)  # TIDE-PHOTO-01: photo-scan maps (box projection, object coords) — contract RtMaterial.maps
        if t is not None and t.type == 'TEX_IMAGE' and t.image is not None and t.image.filepath:
            maps[key] = bpy.path.abspath(t.image.filepath)
    if maps:
        tiles = tree.nodes.get('TW_PhotoTiles')
        mixn = tree.nodes.get('TW_PhotoMix')
        out['maps'] = maps
        out['mapProjection'] = {'type': 'box', 'space': 'object', 'tiles': _r(tiles.outputs[0].default_value) if tiles is not None else 1.0,
                                'mix': _r(mixn.outputs[0].default_value) if mixn is not None else 1.0, 'blend': _r(tree.nodes['TW_Photo_' + next(iter(k for k in ('BaseColor', 'Roughness', 'Normal', 'Height') if tree.nodes.get('TW_Photo_' + k) is not None))].projection_blend)}
    for key, names in (('metallic', ('Metallic',)), ('roughness', ('Roughness',)), ('alpha', ('Alpha',)), ('transmission', ('Transmission Weight', 'Transmission'))):
        v = val(*names)
        if isinstance(v, (int, float)):
            out[key] = _r(v)
    if node.type == 'BSDF_GLASS':
        out['transmission'] = 1.0
    em, es = val('Emission Color', 'Emission'), val('Emission Strength')
    es_ = node.inputs.get('Emission Color') or node.inputs.get('Emission')
    if em is not None and es_ is not None and es_.is_linked:  # RT-VIEW-01 RT4: linked glow colour → its mean (Tidewell crystals glowed flat grey 0.3)
        em = _linked_colour(es_) or em
    if em is not None and isinstance(es, (int, float)) and es > 0 and max(em[:3]) > 0:
        out['emission'] = [_r(min(4.0, c * es)) for c in em[:3]]
    if approx:
        out['approx'] = True
    return out


_NP = False


def _numpy():
    global _NP
    if _NP is False:
        try:
            import numpy
            _NP = numpy
        except ImportError:
            _NP = None
    return _NP


def _part_np(np, me, mw, nm, m, base, b64):
    nv = len(me.vertices)
    co = np.empty(nv * 3, dtype=np.float32); me.vertices.foreach_get('co', co)
    no = np.empty(nv * 3, dtype=np.float32)
    try:
        me.vertices.foreach_get('normal', no)
    except Exception:  # noqa: BLE001
        no[:] = 0
    co = co.reshape(-1, 3).astype(np.float64); no = no.reshape(-1, 3).astype(np.float64)
    M = np.array([[mw[i][j] for j in range(4)] for i in range(4)], dtype=np.float64)
    N = np.array([[nm[i][j] for j in range(3)] for i in range(3)], dtype=np.float64)
    w = co @ M[:3, :3].T + M[:3, 3]
    n = no @ N.T
    ln = np.linalg.norm(n, axis=1, keepdims=True); ln[ln == 0] = 1.0
    n = n / ln
    if b64:
        m.setdefault('_pos', []).append(w.astype(np.float32).ravel())
        m.setdefault('_nor', []).append(n.astype(np.float32).ravel())
    else:
        m['positions'].extend(np.round(w, 5).ravel().tolist())
        m['normals'].extend(np.round(n, 4).ravel().tolist())


def _finish_mesh(np, m, b64):
    """RT-VIEW-01: join per-part arrays (b64) · face materials compact (one name → no per-triangle array)."""
    import base64
    parts = m.pop('_fm', [])
    names = m.get('materials') or []
    if len(names) > 1:
        chunks = []
        for remap, fm, take in parts:
            if fm is None:
                chunks.append(bytes([remap[0] if remap else 0]) * take)
            else:
                raw = bytes(fm)[:take]
                chunks.append(bytes(remap[min(b, len(remap) - 1)] for b in raw) if remap != list(range(len(remap))) else raw)
        m['faceMaterial'] = base64.b64encode(b''.join(chunks)).decode('ascii')
    vs = m.pop('_vs', None)
    if vs and m.get('vertexScalarName'):  # TIDE-SKILLS2-01: 점마다 층 속성(Float32)
        arr = np.concatenate(vs).astype('<f4')
        m['vertexScalar'] = base64.b64encode(arr.tobytes()).decode('ascii') if b64 else np.round(arr, 4).tolist()
    ve = m.pop('_ve', None)
    if ve and m.get('vertexEmissionMaterial'):  # RT-Q2: 점마다 방출(재질 칸 vertexEmissionMaterial에만 씀)
        arr = np.concatenate(ve).astype('<f4')
        m['vertexEmission'] = base64.b64encode(arr.tobytes()).decode('ascii') if b64 else np.round(arr, 4).tolist()
    if b64:
        pos = np.concatenate(m.pop('_pos')) if m.get('_pos') else np.empty(0, np.float32)
        nor = np.concatenate(m.pop('_nor')) if m.get('_nor') else np.empty(0, np.float32)
        idx = np.concatenate(m.pop('_idx')) if m.get('_idx') else np.empty(0, np.uint32)
        m.pop('_nv', None); m.pop('_nt', None)
        m['_arr'] = (pos, nor, idx)  # encoded by _encode_mesh after the measures


def _topo_fp(m):
    import hashlib
    h = hashlib.sha1(b'topo|')
    if '_arr' in m:
        h.update(b'%d|' % (len(m['_arr'][0]) // 3)); h.update(m['_arr'][2].astype('<u4').tobytes())
    else:
        from array import array
        h.update(b'%d|' % (len(m['positions']) // 3)); h.update(array('I', m['indices']).tobytes())
    return h.hexdigest()


def _encode_mesh(m):
    import base64
    arr = m.pop('_arr', None)
    if arr is None:
        return
    pos, nor, idx = arr
    m['enc'] = 'b64'
    m['positions'] = base64.b64encode(pos.astype('<f4').tobytes()).decode('ascii')
    m['normals'] = base64.b64encode(nor.astype('<f4').tobytes()).decode('ascii')
    m['indices'] = base64.b64encode(idx.astype('<u4').tobytes()).decode('ascii')


def _xform(ob, dg):
    """VIEW3D-01: location / rotation (euler) / scale in the parent's space, the world matrix (16, row-major) and the 3×3 that
    turns a world-space change into the parent's space (identity without a parent) — so the app can move the object in world space."""
    if ob is None:
        return None
    import mathutils
    try:
        world = ob.evaluated_get(dg).matrix_world
    except Exception:  # noqa: BLE001
        world = ob.matrix_world
    basis = (ob.parent.matrix_world @ ob.matrix_parent_inverse).to_3x3().inverted_safe() if ob.parent is not None else mathutils.Matrix.Identity(3)
    return {'location': [_r(v) for v in ob.location], 'rotation': [_r(v) for v in ob.rotation_euler], 'scale': [_r(v) for v in ob.scale],
            'mode': ob.rotation_mode, 'matrix': [_r(v) for row in world for v in row], 'basis': [_r(v) for row in basis for v in row],
            **({'animated': True} if ob.animation_data is not None and ob.animation_data.action is not None else {}),
            # VIEW3D-04: ancestors (nearest first) — with a parent and its child both picked, the app moves only the parent (Blender skips the child)
            **({'parents': _ancestors(ob)} if ob.parent is not None else {})}


def _ancestors(ob):
    out, p, guard = [], ob.parent, 0
    while p is not None and guard < 64:
        out.append(p.name); p = p.parent; guard += 1
    return out


def _measure(name, m, obj):
    np = _numpy()
    if np is not None and name in ('vertex-count', 'area', 'volume', 'bbox-height'):  # RT-VIEW-01: same formulas, numpy (big meshes took seconds)
        if '_arr' in m:
            P, I = m['_arr'][0].astype(np.float64).reshape(-1, 3), m['_arr'][2].astype(np.int64)
        else:
            P, I = np.asarray(m['positions'], dtype=np.float64).reshape(-1, 3), np.asarray(m['indices'], dtype=np.int64)
        if name == 'vertex-count':
            return float(len(P))
        if name == 'bbox-height':
            return round(float(P[:, 2].max() - P[:, 2].min()), 6) if len(P) else 0.0
        if not len(I):
            return 0.0
        A, B, C = P[I[0::3]], P[I[1::3]], P[I[2::3]]
        if name == 'area':
            return round(float(0.5 * np.linalg.norm(np.cross(B - A, C - A), axis=1).sum()), 6)
        return round(abs(float((A * np.cross(B, C)).sum() / 6.0)), 6)
    p, idx = m['positions'], m['indices']
    if name == 'vertex-count':
        return float(len(p) // 3)
    if name in ('area', 'volume'):
        area = vol = 0.0
        for k in range(0, len(idx), 3):
            a, b, c = idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3
            ax, ay, az = p[a], p[a + 1], p[a + 2]
            ux, uy, uz = p[b] - ax, p[b + 1] - ay, p[b + 2] - az
            vx, vy, vz = p[c] - ax, p[c + 1] - ay, p[c + 2] - az
            cx, cy, cz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
            area += 0.5 * math.sqrt(cx * cx + cy * cy + cz * cz)
            vol += (ax * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - ay * (p[b] * p[c + 2] - p[b + 2] * p[c]) + az * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6.0
        return round(area if name == 'area' else abs(vol), 6)
    if name == 'bbox-height':
        if not p:
            return 0.0
        zs = p[2::3]
        return round(max(zs) - min(zs), 6)
    if name.startswith('location-') and obj is not None:
        i = 'xyz'.index(name[-1])
        return round(float(obj.matrix_world.translation[i]), 6)
    return None


def _cameras(scene):
    out = []
    for o in scene.objects:
        if o.type != 'CAMERA' or o.data is None:
            continue
        d = o.data
        frame = d.view_frame(scene=scene)
        out.append({'name': o.name, 'active': scene.camera == o, 'type': str(d.type), 'matrix': [round(float(o.matrix_world[i][j]), 6) for i in range(4) for j in range(4)],
                    'frame': [[round(float(c), 6) for c in v] for v in frame],
                    # RT-VIEW-01(더하기만): 렌즈(mm)·센서·자르는 거리 — 실시간 화면이 장면 카메라 그대로 그림
                    'lens': round(float(d.lens), 6), 'sensor': [round(float(d.sensor_width), 6), round(float(d.sensor_height), 6)], 'sensorFit': str(d.sensor_fit),
                    'clip': [round(float(d.clip_start), 6), round(float(d.clip_end), 6)]})
        if len(out) >= 16:
            break
    return out


def _r(v):
    return round(float(v), 6) + 0.0  # + 0.0: no -0 (JSON keeps no sign of zero; the app refuses -0)


def _plainval(v):
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return _r(v) if isinstance(v, float) else int(v)
    try:
        xs = list(v)
    except TypeError:
        return None
    if 1 <= len(xs) <= 4 and all(isinstance(x, (int, float)) for x in xs):
        return [_r(x) for x in xs]
    return None


def _describe(scene):
    '''MOMENT-01: every editable thing a person can change in the scene, as plain data (sorted, rounded to 1e-6) — objects with transform,
    parent, visibility, materials and the modifier stack (GN modifier input values), and every node tree reached from a GN modifier
    (nodes with mute, operation and input values — linked ones flagged; links; group interface).
    EXT-EDIT-IN-01 (사용자 가이드 P0-01 "외부 프로그램에서 직접 수정한 내용의 반영"): also each node's place and every own setting (text),
    colour ramp / curve points, a Value / RGB node's output value; each modifier's plain settings and render switch; each object's
    parent-inverse matrix, the app's own "added" tag, a fingerprint of its mesh points (and which built-in shape it is, when it is exactly
    one the app can add); every material's shader node tree; the keyframes of objects, GN groups and material trees; drivers (expression).
    Not included (said so): mesh data itself (only its fingerprint), shape keys, F-curve modifiers' settings, world / render settings.'''
    objs, trees = [], {}
    for ob in sorted(scene.objects, key=lambda o: o.name):
        mods = []
        for m in ob.modifiers:
            e = {'name': m.name, 'type': m.type, 'on': bool(m.show_viewport), 'render': bool(m.show_render)}
            try:
                e['props'] = se._simple_props(m)
            except Exception as err:  # noqa: BLE001 - a pointer we cannot name: say so instead of guessing
                e['props'] = None
                e['propsWhy'] = str(err)[:200]
            g = getattr(m, 'node_group', None) if m.type == 'NODES' else None
            if g is not None:
                e['group'] = g.name
                ins = {}
                for it in g.interface.items_tree:
                    if getattr(it, 'item_type', '') == 'SOCKET' and it.in_out == 'INPUT':
                        pv = _plainval(_mod_get(m, it.identifier)) if _mod_get(m, it.identifier) is not None else None
                        if pv is not None:
                            ins[it.name] = pv
                e['inputs'] = ins
                for tn, t in _reachable(g).items():
                    trees.setdefault(tn, t)
            mods.append(e)
        o = {'name': ob.name, 'type': ob.type, 'parent': ob.parent.name if ob.parent else None,
             'location': [_r(x) for x in ob.location], 'rotation': [_r(x) for x in ob.rotation_euler], 'scale': [_r(x) for x in ob.scale],
             'hidden': bool(ob.hide_viewport), 'hiddenRender': bool(ob.hide_render),
             'materials': [s.material.name if s.material else None for s in getattr(ob, 'material_slots', [])], 'modifiers': mods,
             'parentInverse': [_r(ob.matrix_parent_inverse[r][c]) for r in range(4) for c in range(4)]}
        if ob.get(se.ADDED_TAG):
            o['added'] = str(ob.get(se.ADDED_TAG))
        if ob.type == 'MESH' and ob.data is not None:
            o['mesh'] = _mesh_print(ob.data)
            prim = _primitive_of(o['mesh'])
            if prim:
                o['primitive'] = prim
            if getattr(ob.data, 'shape_keys', None) is not None:
                o['shapeKeys'] = len(ob.data.shape_keys.key_blocks)
        objs.append(o)
    groups = [dict(_describe_tree(trees[name]), name=name) for name in sorted(trees)]
    shaders = []
    for mat in sorted(bpy.data.materials, key=lambda m: m.name):
        if mat.node_tree is None:
            shaders.append({'name': mat.name, 'material': mat.name, 'nodes': [], 'links': [], 'interface': [], 'noNodes': True})
            continue
        for tn, t in sorted(_reachable(mat.node_tree).items(), key=lambda x: (x[1] != mat.node_tree, x[0])):
            shaders.append(dict(_describe_tree(t), name=mat.name if t == mat.node_tree else tn, material=mat.name))
    anim, drivers = [], []
    owners = [('object', ob.name, ob) for ob in sorted(scene.objects, key=lambda o: o.name)]
    owners += [('group', name, trees[name]) for name in sorted(trees)]
    owners += [('material', m.name, m.node_tree) for m in sorted(bpy.data.materials, key=lambda m: m.name) if m.node_tree is not None]
    for kind, name, idb in owners:
        try:
            fcs = se.fcurves_of(idb)
        except Exception:  # noqa: BLE001
            fcs = None
        for fc in sorted(fcs or [], key=lambda f: (f.data_path, f.array_index)):
            row = {'owner': kind, 'name': name, 'path': fc.data_path, 'index': int(fc.array_index), 'keys': se.read_keys(fc), 'extrap': str(fc.extrapolation)}
            if len(fc.modifiers):
                row['modifiers'] = [str(x.type) for x in fc.modifiers]
            anim.append(row)
        ad = getattr(idb, 'animation_data', None)
        for d in sorted(getattr(ad, 'drivers', None) or [], key=lambda f: (f.data_path, f.array_index)):
            drivers.append({'owner': kind, 'name': name, 'path': d.data_path, 'index': int(d.array_index), 'type': str(d.driver.type),
                            'expr': d.driver.expression[:300], 'vars': len(d.driver.variables)})
    return {'frame': int(scene.frame_current), 'objects': objs, 'groups': groups, 'shaders': shaders, 'animation': anim, 'drivers': drivers,
            'notIncluded': ['mesh-data', 'shape-keys', 'fcurve-modifier-settings', 'world', 'render-settings']}


ZONE_KIND = {'GeometryNodeSimulationInput': 'simulation', 'GeometryNodeRepeatInput': 'repeat', 'GeometryNodeForeachGeometryElementInput': 'foreach'}


def _describe_tree(t):
    nodes = []
    shader = se.is_shader(t)
    for n in sorted(t.nodes, key=lambda n: n.name):
        ins = []
        for i, s in enumerate(n.inputs):
            if not hasattr(s, 'default_value') or str(getattr(s, 'type', '')) not in SOCKET_VALUE_TYPES:
                continue
            pv = _plainval(s.default_value)
            if pv is not None:
                ins.append({'index': i, 'name': s.name, 'value': pv, 'linked': bool(getattr(s, 'is_linked', False))})
        e = {'name': n.name, 'type': n.bl_idname, 'mute': bool(n.mute), 'inputs': ins,
             'location': [round(float(n.location[0]), 3), round(float(n.location[1]), 3)]}
        for prop in ('operation', 'data_type', 'domain'):
            if hasattr(n, prop):
                e[prop] = str(getattr(n, prop))
        if getattr(n, 'node_tree', None) is not None:
            e['group'] = n.node_tree.name
        sets = {}
        for p in se._own_props(n, ('ENUM', 'BOOLEAN', 'INT', 'FLOAT', 'STRING')):
            v = getattr(n, p.identifier)
            sets[p.identifier] = repr(float(v)) if p.type == 'FLOAT' else str(v)
        if sets:
            e['settings'] = sets
            e['settingKinds'] = {p.identifier: p.type for p in se._own_props(n, ('ENUM', 'BOOLEAN', 'INT', 'FLOAT', 'STRING'))}
        ramp, curves = se.read_ramp(n), se.read_curves(n)
        if ramp is not None:
            e['ramp'] = {**ramp, 'points': [{'pos': _r(p['pos']), 'color': [_r(c) for c in p['color']]} for p in ramp['points']]}
        if curves is not None:
            e['curves'] = [[{'x': _r(p['x']), 'y': _r(p['y']), 'h': p['h']} for p in c] for c in curves['curves']]
        if shader and len(n.inputs) == 0:
            outs = [{'index': i, 'value': _plainval(sk.default_value)} for i, sk in enumerate(n.outputs)
                    if hasattr(sk, 'default_value') and str(getattr(sk, 'type', '')) in SOCKET_VALUE_TYPES and _plainval(sk.default_value) is not None]
            if outs:
                e['outputs'] = outs
        nodes.append(e)
    links = sorted(({'from': {'node': l.from_node.name, 'socket': l.from_socket.name, 'dir': 'out', 'index': _index(l.from_node.outputs, l.from_socket)},
                     'to': {'node': l.to_node.name, 'socket': l.to_socket.name, 'dir': 'in', 'index': _index(l.to_node.inputs, l.to_socket)},
                     'muted': bool(getattr(l, 'is_muted', False))} for l in t.links), key=lambda x: json.dumps(x, sort_keys=True))
    iface = [{'name': it.name, 'dir': 'in' if it.in_out == 'INPUT' else 'out', 'type': str(getattr(it, 'socket_type', ''))}
             for it in t.interface.items_tree if getattr(it, 'item_type', '') == 'SOCKET']
    return {'nodes': nodes, 'links': links, 'interface': iface}


_PRIMS = {}


def _mesh_print(me):
    '''EXT-EDIT-IN-01: points (rounded 1e-5, in order) + faces of a mesh, as a fingerprint — catches a person's Edit Mode change
    (which no edit here can carry over) and tells an exact built-in shape.'''
    import hashlib
    h = hashlib.sha1()
    h.update(repr([round(c, 5) + 0.0 for v in me.vertices for c in v.co]).encode('ascii'))
    h.update(repr([tuple(p.vertices) for p in me.polygons]).encode('ascii'))
    # 모양 지문(점·면(돌림 맞춤)·UV 층 이름) — 기본 도형 알아보기용. Blender 5.3의 UV 구는 GUI(primitive_uv_sphere_add)·bmesh(create_uvsphere) 모두
    # 앞선 상태에 따라 UV V 좌표가 한 칸(1/16)씩 밀려 만들어짐(11-25 진짜 bpy로 확인 — 점·면은 같음) → UV 값까지 넣으면 같은 도형을 못 알아봄
    # 같은 도형도 면 순서·각 면 꼭짓점 목록의 시작 자리가 만들 때마다 다를 수 있어(같은 면 집합 — UV가 한 칸 밀리는 까닭) 돌림 맞춤 + 정렬로 셈
    def _rot(t):
        i = t.index(min(t))
        return t[i:] + t[:i]
    s = hashlib.sha1()
    s.update(repr([round(c, 5) + 0.0 for v in me.vertices for c in v.co]).encode('ascii'))
    s.update(repr(sorted(_rot(tuple(p.vertices)) for p in me.polygons)).encode('ascii'))  # 면 순서도 만들 때마다 바뀜(같은 면 집합) → 정렬
    for uv in me.uv_layers:
        s.update(uv.name.encode('utf-8'))
    for uv in me.uv_layers:  # UV 자료도 — 무늬가 같은 자리에 붙는지(사람이 고친 것 잡기 — 그대로)
        h.update(uv.name.encode('utf-8'))
        h.update(repr([round(c, 4) + 0.0 for d in uv.data for c in d.uv]).encode('ascii'))
    return {'verts': len(me.vertices), 'faces': len(me.polygons), 'hash': h.hexdigest(), 'shape': s.hexdigest()}


def _primitive_of(mp):
    if not _PRIMS:
        for kind in se.OBJ_KINDS:
            if kind == 'empty':
                continue
            me = se._mesh_for(kind, '__cw_prim_probe')
            _PRIMS[_mesh_print(me)['shape']] = kind
            bpy.data.meshes.remove(me)
    return _PRIMS.get(mp.get('shape'))


def _state_hash(st):
    import hashlib
    # 'added' is the app's own bookkeeping tag (which objects the app may remove again), not scene content
    plain = dict(st, objects=[{k: v for k, v in o.items() if k != 'added'} for o in st['objects']])
    return hashlib.sha256(json.dumps(plain, sort_keys=True, ensure_ascii=False).encode('utf-8')).hexdigest()


def _hash_meshes(meshes):
    import hashlib
    h = hashlib.sha1()
    for m in sorted(meshes, key=lambda x: x['object']):
        h.update(m['object'].encode('utf-8'))
        h.update(repr([round(v, 4) for v in m['positions']]).encode('ascii'))
        h.update(repr(len(m['indices'])).encode('ascii'))
    return h.hexdigest()


def _upstream_of_output(tree):
    seen, queue = set(), [n for n in tree.nodes if n.bl_idname == 'NodeGroupOutput']
    while queue:
        n = queue.pop()
        for s in n.inputs:
            for l in s.links:
                if l.from_node.name not in seen:
                    seen.add(l.from_node.name)
                    queue.append(l.from_node)
    return seen


def _id_refs(mod):
    out = []
    if mod.type == 'NODES' and mod.node_group is not None:
        for it in mod.node_group.interface.items_tree:
            if getattr(it, 'item_type', '') != 'SOCKET' or it.in_out != 'INPUT':
                continue
            v = None
            props = getattr(mod, 'properties', None)
            ins = getattr(props, 'inputs', None) if props is not None else None
            if ins is not None and hasattr(ins, it.identifier):
                v = getattr(getattr(ins, it.identifier), 'value', None)
            else:
                try:
                    v = mod[it.identifier]
                except (KeyError, TypeError):
                    v = None
            if isinstance(v, bpy.types.ID):
                out.append({'name': v.name, 'idType': v.bl_rna.identifier, 'via': '그룹 입력 %s' % it.name})
        for tname, t in _reachable(mod.node_group).items():
            for n in t.nodes:
                for s in n.inputs:
                    v = getattr(s, 'default_value', None)
                    if isinstance(v, bpy.types.ID) and not s.is_linked:
                        out.append({'name': v.name, 'idType': v.bl_rna.identifier, 'via': '%s 안 노드 %s의 %s' % (tname, n.name, s.name)})
    else:
        for prop in mod.bl_rna.properties:
            if prop.type != 'POINTER' or prop.identifier in ('rna_type',):
                continue
            try:
                v = getattr(mod, prop.identifier)
            except Exception:  # noqa: BLE001
                continue
            if isinstance(v, bpy.types.ID):
                out.append({'name': v.name, 'idType': v.bl_rna.identifier, 'via': prop.name or prop.identifier})
    return out[:64]


def _sha256(path):
    import hashlib
    try:
        h = hashlib.sha256()
        with open(path, 'rb') as f:
            for chunk in iter(lambda: f.read(1 << 20), b''):
                h.update(chunk)
        return h.hexdigest()
    except OSError:
        return ''


def _setup_struct():
    se.setup(Fail, Sidecar._resolve, _coerce, _plainval)
    mx.setup(Fail)


_setup_struct()


def main():
    import queue
    import threading
    car = Sidecar()
    work = queue.Queue()
    car.work = work  # AI-MCP-01: stdin lines and MCP socket commands share one queue — bpy stays on this thread, in order

    def stdin_reader():
        for raw in sys.stdin:
            work.put(('line', (raw, time.perf_counter()), None))  # I119-A: when the line arrived (sidecar clock) — for stamp requests
        work.put(('eof', None, None))
    threading.Thread(target=stdin_reader, daemon=True).start()
    _out({'id': 0, 'gen': {'work': '', 'seq': 0}, 'ok': True, 'type': 'done', 'note': 'ready %s %s' % (VERSION, bpy.app.version_string)})
    while True:
        kind, payload, reply = work.get()
        if kind == 'eof':
            break
        if kind == 'mcp':
            try:
                reply.put_nowait(car.mcp_from_socket(payload))
            except Exception as e:  # noqa: BLE001 - one command never kills the sidecar
                reply.put_nowait({'status': 'error', 'message': '%s: %s' % (type(e).__name__, e)})
            continue
        raw, got = payload
        line = raw.strip()
        if not line:
            continue
        if len(line) > MAX_LINE:
            _out({'id': -1, 'gen': None, 'ok': False, 'error': '요청이 너무 김', 'code': 'bad-request'})
            continue
        try:
            req = json.loads(line)
        except ValueError:
            _out({'id': -1, 'gen': None, 'ok': False, 'error': 'JSON 아님', 'code': 'bad-request'})
            continue
        if not isinstance(req, dict):
            _out({'id': -1, 'gen': None, 'ok': False, 'error': '객체 아님', 'code': 'bad-request'})
            continue
        if req.get('type') == 'quit':
            break
        if req.get('stamp') is True:  # I119-A: stage stamps on this process's own clock (perf_counter ms) — the app pairs them with its own send/receive
            t1 = time.perf_counter()
            rep = car.handle(req)
            rep['clk'] = {'clock': 'ext:blender-sidecar', 'recv': round(got * 1000, 3), 'start': round(t1 * 1000, 3), 'end': round(time.perf_counter() * 1000, 3)}
            _out(rep)
            continue
        _out(car.handle(req))
    if car.mcp_sock is not None:
        car.mcp_sock.stop()
    if car.journal is not None:
        car.journal.dispose()


if __name__ == '__main__' or (getattr(bpy.app, 'background', False) and '--stdio' in sys.argv):
    if '--stdio' in sys.argv:
        main()
