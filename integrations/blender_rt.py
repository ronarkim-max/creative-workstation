# SPDX-License-Identifier: GPL-3.0-or-later
'''RT-VIEW-01 (docs/working/RT_VIEW_CONTRACT_20261122.md): scene data for the app's real-time view — materials, lights, world (+fog),
per-face material, animation tracks and procedural-texture bakes. Imported by blender_sidecar.py (GPL like it: runs inside Blender).

Honesty rules (the contract):
- Every value comes from the scene as Blender evaluates it (depsgraph after frame_set, the node socket values at that time).
- Where a linked shader input cannot be one number (a texture, geometry position, attribute …) the value is an approximation and the
  feeding node's name goes into `approx` (the real-time view must say "근사"). Textures count as their mean (0.5), spatial inputs as the
  middle of the Map Range they go through.
- Tracks are sampled per frame from the real evaluation (no invented interpolation). Objects whose geometry changes with time are only
  marked (path 'geometry') — the app asks evaluate for that frame.
- Bake never touches the user's objects or materials: it bakes on a temporary object (a copy of the evaluated mesh, with copies of the
  materials) that is removed afterwards. Nothing is saved; the open .blend is byte-identical after.
'''
import base64
import copy
import hashlib
import json
import math
import os
import sys
import time

import bpy

R6 = 6


def _r(v):
    return round(float(v), R6)


def _rgb(c):
    return [_r(c[0]), _r(c[1]), _r(c[2])]


def _mat16(m):
    return [_r(m[i][j]) for i in range(4) for j in range(4)]


# ---------------------------------------------------------------- shader input values (tiny evaluator)
class _Eval:
    '''Evaluates a linked shader socket to one number / colour where that is honest-ish. approx collects node names that were
    reduced (texture → mean, spatial → middle of a range, unknown → default).'''

    TEX_MEAN = {'ShaderNodeTexNoise': 0.5, 'ShaderNodeTexVoronoi': 0.35, 'ShaderNodeTexWave': 0.5, 'ShaderNodeTexMusgrave': 0.5,
                'ShaderNodeTexGradient': 0.5, 'ShaderNodeTexMagic': 0.5, 'ShaderNodeTexChecker': 0.5, 'ShaderNodeTexBrick': 0.5,
                'ShaderNodeTexWhiteNoise': 0.5, 'ShaderNodeTexGabor': 0.5}
    SPATIAL = ('ShaderNodeNewGeometry', 'ShaderNodeTexCoord', 'ShaderNodeAttribute', 'ShaderNodeLayerWeight', 'ShaderNodeFresnel',
               'ShaderNodeObjectInfo', 'ShaderNodeUVMap', 'ShaderNodeVertexColor', 'ShaderNodeAmbientOcclusion', 'ShaderNodeLightPath',
               'ShaderNodeCameraData', 'ShaderNodeTangent', 'ShaderNodeWireframe', 'ShaderNodeBevel', 'ShaderNodeHairInfo', 'ShaderNodeParticleInfo',
               'ShaderNodeSeparateXYZ', 'ShaderNodeVectorMath', 'ShaderNodeMapping', 'ShaderNodeCombineXYZ', 'ShaderNodeTexImage', 'ShaderNodeTexEnvironment')

    def __init__(self, attrs=None):
        self.approx = []
        self._depth = 0
        self.tex = None  # RT-Q2: 텍스처 노드 → 표본 값(함수) · None = 평균
        self.attrs = attrs  # RT-Q2: {속성 이름: 값} — 점마다 계산할 때만(아니면 None = 공간 값으로 봄)
        self.sample = None  # TIDE-WATER-01: {노드 이름: {출력 이름: 표본 값}} — 분포 표본(blender_rt_pattern) · 없는 출력은 예전 평균
        self.force = None  # TIDE-SKILLS2-01: {노드 이름: 값} — 실시간 셰이더가 화소마다 따로 계산하는 층(surface_layers)은 평균에서 뺌(0 = 층 없음)

    def note(self, node):
        if node.name not in self.approx:
            self.approx.append(node.name)

    def socket(self, s):
        '''Value of an input socket: float, list (colour/vector) or None (unknown).'''
        if s is None:
            return None
        if s.is_linked and s.links:
            ln = s.links[0]
            if getattr(ln, 'is_muted', False):
                return self._default(s)
            self._depth += 1
            try:
                if self._depth > 40:
                    return None
                return self.output(ln.from_node, ln.from_socket)
            finally:
                self._depth -= 1
        return self._default(s)

    @staticmethod
    def _default(s):
        v = getattr(s, 'default_value', None)
        if v is None:
            return None
        if isinstance(v, (int, float, bool)):
            return float(v)
        try:
            return [float(x) for x in v]
        except TypeError:
            return None

    @staticmethod
    def _f(v):
        if v is None:
            return None
        if isinstance(v, list):
            return sum(v[:3]) / min(3, len(v)) if v else None
        return float(v)

    def _in(self, node, key):
        s = node.inputs.get(key) if isinstance(key, str) else (node.inputs[key] if key < len(node.inputs) else None)
        return self.socket(s)

    def output(self, node, out):
        t = node.bl_idname
        if node.mute:
            self.note(node)
            return None
        if self.force and node.name in self.force:
            v = float(self.force[node.name])
            return [v, v, v, 1.0] if out.type == 'RGBA' else v
        if t == 'ShaderNodeValue':
            return float(out.default_value)
        if t == 'ShaderNodeRGB':
            return [float(x) for x in out.default_value]
        if t == 'ShaderNodeAttribute' and self.attrs is not None and node.attribute_name in self.attrs:
            v = self.attrs[node.attribute_name]  # RT-Q2: 점마다 값(vertex_emission) — 그 점의 실제 속성 값
            if out.name == 'Fac':
                return self._f(v) if isinstance(v, list) else float(v)
            if out.name == 'Alpha':
                return 1.0
            return list(v) + [1.0] if isinstance(v, list) else [float(v)] * 3 + [1.0]
        if t in self.TEX_MEAN:
            self.note(node)
            sv = self.sample.get(node.name, {}).get(out.name) if self.sample else None
            if sv is not None:
                return [sv] * 3 + [1.0] if out.type == 'RGBA' else sv
            if self.tex is not None:  # RT-Q2: 표본마다 텍스처 값(평균색 = 표본 평균 — 색 띠처럼 굽은 식은 평균값의 색 ≠ 색의 평균)
                v = self.tex(node)
                return [v] * 3 + [1.0] if out.name in ('Color',) else v
            if out.name in ('Color',):
                return [self.TEX_MEAN[t]] * 3 + [1.0]
            return self.TEX_MEAN[t]
        if t == 'ShaderNodeMath':
            return self._math(node)
        if t == 'ShaderNodeMapRange':
            return self._map_range(node)
        if t == 'ShaderNodeClamp':
            v, lo, hi = self._f(self._in(node, 'Value')), self._f(self._in(node, 'Min')), self._f(self._in(node, 'Max'))
            return None if None in (v, lo, hi) else min(max(v, min(lo, hi)), max(lo, hi))
        if t == 'ShaderNodeValToRGB':
            f = self._f(self._in(node, 'Fac') if node.inputs.get('Fac') is not None else self._in(node, 0))
            if f is None:
                self.note(node)
                els = node.color_ramp.elements
                col = [sum(e.color[i] for e in els) / len(els) for i in range(4)]
            else:
                col = [float(x) for x in node.color_ramp.evaluate(max(0.0, min(1.0, f)))]
            return col if out.name == 'Color' else col[3]
        if t == 'ShaderNodeMix':
            return self._mix(node, out)
        if t == 'ShaderNodeMixRGB':
            f, a, b = self._f(self._in(node, 'Fac')), self._in(node, 'Color1'), self._in(node, 'Color2')
            if f is None:
                self.note(node); f = 0.5
            if isinstance(a, list) and isinstance(b, list):
                return [a[i] * (1 - f) + b[i] * f for i in range(3)] + [1.0]
            return None
        if t in ('ShaderNodeSeparateColor', 'ShaderNodeSeparateRGB'):
            c = self._in(node, 0)
            if isinstance(c, list):
                return c[min(out.identifier and list(node.outputs).index(out), 2)]
            return None
        if t in ('ShaderNodeCombineColor', 'ShaderNodeCombineRGB'):
            vs = [self._f(self._in(node, i)) for i in range(3)]
            return None if None in vs else vs + [1.0]
        if t == 'ShaderNodeInvert':
            f, c = self._f(self._in(node, 'Fac')), self._in(node, 'Color')
            if f is None or not isinstance(c, list):
                return None
            return [c[i] * (1 - f) + (1 - c[i]) * f for i in range(3)] + [1.0]
        if t == 'ShaderNodeGamma':
            c, g = self._in(node, 'Color'), self._f(self._in(node, 'Gamma'))
            return [max(0.0, x) ** g for x in c[:3]] + [1.0] if isinstance(c, list) and g is not None else None
        if t == 'ShaderNodeBlackbody':
            self.note(node)
            return None
        if t == 'NodeReroute':
            return self._in(node, 0)
        if t == 'ShaderNodeGroup':
            self.note(node)
            return None
        if t in self.SPATIAL:
            return None  # varies over the surface — the caller decides (Map Range → middle of its range)
        self.note(node)
        return None

    def _math(self, node):
        op = node.operation
        a = self._f(self._in(node, 0))
        b = self._f(self._in(node, 1)) if len(node.inputs) > 1 else None
        c = self._f(self._in(node, 2)) if len(node.inputs) > 2 else None
        if a is None or (b is None and op not in ('ABSOLUTE', 'SQRT', 'SINE', 'COSINE', 'FLOOR', 'CEIL', 'FRACT', 'ROUND', 'SIGN', 'EXPONENT', 'INVERSE_SQRT', 'RADIANS', 'DEGREES', 'TRUNC', 'TANGENT', 'ARCSINE', 'ARCCOSINE', 'ARCTANGENT', 'SINH', 'COSH', 'TANH')):
            # a spatial operand: keep the other operand's scale when the op is a product/sum with one known side (mean of an unknown 0..1 → 0.5)
            if op in ('MULTIPLY', 'ADD', 'SUBTRACT', 'MULTIPLY_ADD') and (a is not None or b is not None):
                self.note(node)
                a = 0.5 if a is None else a
                b = 0.5 if b is None else b
                c = 0.0 if c is None else c
            else:
                return None
        try:
            v = {
                'ADD': lambda: a + b, 'SUBTRACT': lambda: a - b, 'MULTIPLY': lambda: a * b, 'DIVIDE': lambda: a / b if b else 0.0,
                'MULTIPLY_ADD': lambda: a * b + (c or 0.0), 'POWER': lambda: a ** b if a >= 0 else 0.0, 'LOGARITHM': lambda: math.log(a, b) if a > 0 and b > 0 and b != 1 else 0.0,
                'SQRT': lambda: math.sqrt(a) if a > 0 else 0.0, 'INVERSE_SQRT': lambda: 1 / math.sqrt(a) if a > 0 else 0.0, 'ABSOLUTE': lambda: abs(a), 'EXPONENT': lambda: math.exp(min(a, 80)),
                'MINIMUM': lambda: min(a, b), 'MAXIMUM': lambda: max(a, b), 'LESS_THAN': lambda: 1.0 if a < b else 0.0, 'GREATER_THAN': lambda: 1.0 if a > b else 0.0,
                'SIGN': lambda: (a > 0) - (a < 0), 'ROUND': lambda: float(math.floor(a + 0.5)), 'FLOOR': lambda: float(math.floor(a)), 'CEIL': lambda: float(math.ceil(a)),
                'TRUNC': lambda: float(int(a)), 'FRACT': lambda: a - math.floor(a), 'MODULO': lambda: math.fmod(a, b) if b else 0.0, 'FLOORED_MODULO': lambda: a - b * math.floor(a / b) if b else 0.0,
                'SINE': lambda: math.sin(a), 'COSINE': lambda: math.cos(a), 'TANGENT': lambda: math.tan(a), 'SNAP': lambda: math.floor(a / b) * b if b else 0.0,
                'PINGPONG': lambda: abs(math.fmod(a, 2 * b) - b) if b else 0.0, 'WRAP': lambda: a, 'COMPARE': lambda: 1.0 if abs(a - b) <= max(c or 0.0, 1e-5) else 0.0,
                'SMOOTH_MIN': lambda: min(a, b), 'SMOOTH_MAX': lambda: max(a, b), 'RADIANS': lambda: math.radians(a), 'DEGREES': lambda: math.degrees(a),
                'ARCSINE': lambda: math.asin(max(-1, min(1, a))), 'ARCCOSINE': lambda: math.acos(max(-1, min(1, a))), 'ARCTANGENT': lambda: math.atan(a),
                'ARCTAN2': lambda: math.atan2(a, b), 'SINH': lambda: math.sinh(min(a, 80)), 'COSH': lambda: math.cosh(min(a, 80)), 'TANH': lambda: math.tanh(a),
            }[op]()
        except (KeyError, ValueError, OverflowError, ZeroDivisionError):
            self.note(node)
            return None
        if getattr(node, 'use_clamp', False):
            v = min(1.0, max(0.0, v))
        return float(v)

    def _map_range(self, node):
        if getattr(node, 'data_type', 'FLOAT') != 'FLOAT':
            self.note(node)
            return None
        v = self._f(self._in(node, 'Value'))
        fmin, fmax = self._f(self._in(node, 'From Min')), self._f(self._in(node, 'From Max'))
        tmin, tmax = self._f(self._in(node, 'To Min')), self._f(self._in(node, 'To Max'))
        if None in (tmin, tmax):
            return None
        if v is None or None in (fmin, fmax):
            self.note(node)
            return (tmin + tmax) / 2.0  # a spatial input over its range: the middle of the output range
        t = (v - fmin) / (fmax - fmin) if fmax != fmin else 0.0
        it = getattr(node, 'interpolation_type', 'LINEAR')
        if it == 'SMOOTHSTEP':
            t = max(0.0, min(1.0, t)); t = t * t * (3 - 2 * t)
        elif it == 'SMOOTHERSTEP':
            t = max(0.0, min(1.0, t)); t = t * t * t * (t * (t * 6 - 15) + 10)
        elif it == 'STEPPED':
            st = self._f(self._in(node, 'Steps')) or 1.0
            t = math.floor(t * st) / st if st > 0 else t
        out = tmin + t * (tmax - tmin)
        if getattr(node, 'clamp', False) and it in ('LINEAR', 'STEPPED'):
            out = min(max(out, min(tmin, tmax)), max(tmin, tmax))
        return out

    def _mix(self, node, out):
        dt = getattr(node, 'data_type', 'FLOAT')
        f = self._f(self._in(node, 'Factor'))
        if f is None:
            self.note(node); f = 0.5
        if getattr(node, 'clamp_factor', True):
            f = max(0.0, min(1.0, f))
        ins = [s for s in node.inputs if s.enabled]
        a = self.socket(ins[1]) if len(ins) > 2 else None
        b = self.socket(ins[2]) if len(ins) > 2 else None
        if dt == 'RGBA':
            if not (isinstance(a, list) and isinstance(b, list)):
                self.note(node)
                return None
            bt = getattr(node, 'blend_type', 'MIX')
            # RT-Q2: 섞기 방식(Blender 식) — 예전엔 모두 MIX로 계산해 곱하기(MULTIPLY · f=1)가 B만 남김(조수정 벽 바탕색이 젖음 값 0.71)
            ops = {'MIX': lambda x, y: y, 'MULTIPLY': lambda x, y: x * y, 'ADD': lambda x, y: x + y, 'SUBTRACT': lambda x, y: x - y,
                   'SCREEN': lambda x, y: 1 - (1 - x) * (1 - y), 'DARKEN': min, 'LIGHTEN': max, 'DIFFERENCE': lambda x, y: abs(x - y),
                   'OVERLAY': lambda x, y: 2 * x * y if x < 0.5 else 1 - 2 * (1 - x) * (1 - y), 'DIVIDE': lambda x, y: x / y if y else x}
            fn = ops.get(bt)
            if fn is None:
                self.note(node)
                fn = ops['MIX']
            return [a[i] * (1 - f) + fn(a[i], b[i]) * f for i in range(3)] + [1.0]
        a, b = self._f(a), self._f(b)
        return None if None in (a, b) else a * (1 - f) + b * f


# ---------------------------------------------------------------- materials
def _active_output(tree, kind='OUTPUT_MATERIAL'):
    outs = [n for n in tree.nodes if n.type == kind]
    return next((n for n in outs if getattr(n, 'is_active_output', False)), outs[0] if outs else None)


def _shader_nodes(sock, ev, seen=None, weight=1.0, acc=None):
    '''Shader nodes reaching a Surface/Volume socket (through Mix/Add shader), each with its mix weight.'''
    acc = [] if acc is None else acc
    seen = set() if seen is None else seen
    if sock is None or not sock.is_linked or not sock.links:
        return acc
    n = sock.links[0].from_node
    if n.name in seen or n.mute:
        return acc
    seen.add(n.name)
    if n.bl_idname == 'ShaderNodeMixShader':
        f = ev._f(ev.socket(n.inputs[0]))
        if f is None:
            ev.note(n); f = 0.5
        f = max(0.0, min(1.0, f))
        _shader_nodes(n.inputs[1], ev, seen, weight * (1 - f), acc)
        _shader_nodes(n.inputs[2], ev, seen, weight * f, acc)
    elif n.bl_idname == 'ShaderNodeAddShader':
        _shader_nodes(n.inputs[0], ev, seen, weight, acc)
        _shader_nodes(n.inputs[1], ev, seen, weight, acc)
    elif n.bl_idname == 'NodeReroute':
        _shader_nodes(n.inputs[0], ev, seen, weight, acc)
    else:
        acc.append((n, weight))
    return acc


def _sampled_mean_colour(sock, n=24, force=None):
    '''RT-Q2: 이어진 바탕색의 **평균색** — 텍스처 노드 값을 표본마다 0.1~0.9에서 고르게(노드마다 다른 순서) 넣어 색을 계산하고 평균.
    평균값 하나를 색 띠에 넣으면(옛 길) 조수정 벽 TW_CavernMat이 0.71(밝은 회색 — Cycles 벽은 어두운 회갈색)이 됨. 텍스처가 없거나 계산이 안 되면 None.'''
    if sock is None or not sock.is_linked:
        return None
    up = _upstream(sock)
    texs = sorted(nd.name for nd in up if nd.bl_idname in _Eval.TEX_MEAN)
    if not texs:
        return None
    acc, got = [0.0, 0.0, 0.0], 0
    for i in range(n):
        ev = _Eval()
        ev.force = force
        order = {nm: k for k, nm in enumerate(texs)}
        ev.tex = lambda node, i=i, order=order: 0.1 + 0.8 * (((i * 0.618034 + order.get(node.name, 0) * 0.414214) % 1.0))
        c = ev.socket(sock)
        if not isinstance(c, list):
            return None
        for k in range(3):
            acc[k] += max(0.0, float(c[k]))
        got += 1
    return [x / got for x in acc] if got else None


def material(mat):
    '''RtMaterial for one Blender material (values at the current frame).'''
    ev = _Eval()
    out = {'name': mat.name, 'baseColor': [_r(x) for x in mat.diffuse_color], 'metallic': _r(mat.metallic), 'roughness': _r(mat.roughness),
           'ior': 1.45, 'transmission': 0.0, 'emission': [0.0, 0.0, 0.0], 'emissionStrength': 0.0, 'alpha': _r(mat.diffuse_color[3])}
    tree = mat.node_tree
    if tree is None:
        return out
    mo = _active_output(tree)
    if mo is None:
        return out
    lay = surface_layers(tree)
    if lay:  # TIDE-SKILLS2-01: 층(젖음·소금꽃·성장 줄·얼룩)은 실시간이 화소마다 — 바탕 평균에서는 뺌(두 번 세지 않게)
        out['surfaceLayers'] = lay['layers']
        ev.force = lay['force']
    rr = rock_relief(tree)
    if rr:  # TIDE-ROCK-01: 잔 모양·색 띠·알갱이도 화소마다 — 평균에서 뺌(색 띠·알갱이 = 1)
        out['relief'] = rr['relief']
        ev.force = {**(ev.force or {}), **rr['force']}
    surf = _shader_nodes(mo.inputs.get('Surface'), ev)
    vol = _shader_nodes(mo.inputs.get('Volume'), ev)
    if not surf and vol:
        out['alpha'] = 0.0
        out['volumeOnly'] = True
    main = max(surf, key=lambda nw: nw[1]) if surf else None
    if len(surf) > 1:
        out['layers'] = [{'node': n.name, 'type': n.bl_idname, 'weight': _r(w)} for n, w in surf]
        for n, w in surf:
            if n is not main[0]:
                ev.note(n)

    def num(node, *names, d=None):
        for nm in names:
            s = node.inputs.get(nm)
            if s is not None:
                v = ev._f(ev.socket(s)) if not s.is_linked or True else None
                if v is None:
                    ev.note(s.links[0].from_node if s.is_linked else node)
                    v = ev._f(ev._default(s))
                return v if v is not None else d
        return d

    def col(node, *names):
        for nm in names:
            s = node.inputs.get(nm)
            if s is not None:
                v = ev.socket(s)
                if not isinstance(v, list):
                    if s.is_linked:
                        ev.note(s.links[0].from_node)
                    v = ev._default(s)
                return v if isinstance(v, list) else None
        return None

    if main is not None:
        n = main[0]
        t = n.bl_idname
        if t == 'ShaderNodeBsdfPrincipled':
            c = col(n, 'Base Color')
            mc = _sampled_mean_colour(n.inputs.get('Base Color'), force=ev.force)
            if mc is not None:
                c = mc
            if c:
                out['baseColor'] = [_r(c[0]), _r(c[1]), _r(c[2]), out['alpha']]
            out['metallic'] = _r(num(n, 'Metallic', d=0.0))
            out['roughness'] = _r(num(n, 'Roughness', d=0.5))
            out['ior'] = _r(num(n, 'IOR', d=1.45))
            out['transmission'] = _r(num(n, 'Transmission Weight', 'Transmission', d=0.0))
            out['alpha'] = _r(num(n, 'Alpha', d=1.0))
            out['baseColor'][3] = out['alpha']
            disp = num(n, 'Dispersion', d=None)
            if disp is None and n.inputs.get('Transmission Dispersion Abbe Number') is not None:
                # RT-Q2: Blender 5 Principled — 분산 = 배율 / 아베 수(n_F − n_C = (n − 1)/V · 계약 dispersion 정의와 같음)
                sc, ab = num(n, 'Transmission Dispersion Scale', d=0.0), num(n, 'Transmission Dispersion Abbe Number', d=0.0)
                disp = sc / ab if sc and ab and ab > 0 else None
            if disp:
                out['dispersion'] = _r(disp)
            if num(n, 'Thin Wall', d=0.0):
                out['thinWall'] = True  # RT-Q2: 얇은 벽(굴절 없이 지나감 — 균열 막 · 비눗방울)
            ss = num(n, 'Subsurface Weight', 'Subsurface', d=0.0)
            if ss:
                out['subsurface'] = _r(ss)
                sr = col(n, 'Subsurface Radius')
                if sr:
                    out['subsurfaceColor'] = _rgb(sr)
            ec = col(n, 'Emission Color', 'Emission')
            es = num(n, 'Emission Strength', d=1.0)
            if ec and es and max(ec[:3]) > 0:
                out['emission'] = _rgb(ec)
                out['emissionStrength'] = _r(es)
            coat = num(n, 'Coat Weight', d=0.0)
            if coat:
                out['coat'] = _r(coat)
                out['coatRoughness'] = _r(num(n, 'Coat Roughness', d=0.03))
            tf = num(n, 'Thin Film Thickness', d=0.0)
            if tf:
                out['thinFilm'] = {'thickness': _r(tf), 'ior': _r(num(n, 'Thin Film IOR', d=1.33))}
            for nm in ('Normal', 'Coat Normal'):
                s = n.inputs.get(nm)
                if s is not None and s.is_linked:
                    out.setdefault('bump', []).append(s.links[0].from_node.name)
        elif t in ('ShaderNodeBsdfGlass', 'ShaderNodeBsdfRefraction'):
            c = col(n, 'Color')
            if c:
                out['baseColor'] = [_r(c[0]), _r(c[1]), _r(c[2]), 1.0]
            out['roughness'] = _r(num(n, 'Roughness', d=0.0))
            out['ior'] = _r(num(n, 'IOR', d=1.45))
            out['transmission'] = 1.0
            disp = num(n, 'Dispersion', d=None) if n.inputs.get('Dispersion') is not None else None
            if disp:
                out['dispersion'] = _r(disp)
        elif t in ('ShaderNodeBsdfDiffuse',):
            c = col(n, 'Color')
            if c:
                out['baseColor'] = [_r(c[0]), _r(c[1]), _r(c[2]), 1.0]
            out['roughness'] = 1.0
        elif t == 'ShaderNodeEmission':
            c = col(n, 'Color')
            out['emission'] = _rgb(c) if c else [1.0, 1.0, 1.0]
            out['emissionStrength'] = _r(num(n, 'Strength', d=1.0))
            out['baseColor'] = [0.0, 0.0, 0.0, 1.0]
        elif t == 'ShaderNodeBsdfTransparent':
            out['alpha'] = 0.0
        else:
            ev.note(n)
    if vol:
        v = _volume(vol, ev, num, col)
        if v:
            out['volume'] = v
    photo = photo_maps(tree)
    if photo:
        out.update(photo)
    if ev.approx:
        out['approx'] = ev.approx
    return out


_VERTEX_OK = ('ShaderNodeAttribute', 'ShaderNodeMath', 'ShaderNodeMapRange', 'ShaderNodeClamp', 'ShaderNodeValToRGB', 'ShaderNodeMix', 'ShaderNodeMixRGB',
              'ShaderNodeSeparateColor', 'ShaderNodeSeparateRGB', 'ShaderNodeCombineColor', 'ShaderNodeCombineRGB', 'ShaderNodeInvert', 'ShaderNodeGamma',
              'ShaderNodeValue', 'ShaderNodeRGB', 'NodeReroute') + tuple(_Eval.TEX_MEAN)


def _upstream(sock, acc=None, depth=0):
    acc = set() if acc is None else acc
    if sock is None or not sock.is_linked or depth > 40:
        return acc
    nd = sock.links[0].from_node
    if nd in acc:
        return acc
    acc.add(nd)
    for i in nd.inputs:
        _upstream(i, acc, depth + 1)
    return acc


def vertex_emission(me, ob, np, max_unique=4096):
    '''RT-Q2: 재질 방출이 **점 속성**(Attribute 노드 · GEOMETRY)으로만 정해지면 점마다 방출 rgb × 세기를 계산 — 텍스처 노드는 평균(근사 그대로).
    조수정 결정: tw_age → Age Glow 색 띠(어린 결정만 청록으로 빛남) — 한 값(평균)으로 보내면 결정 전체가 같은 청록 판이 됨(PC 화면 · 11-23).
    값이 같은 점은 한 번만 계산(결정마다 나이 하나). 답 = (점마다 rgb float32 [nv*3], 재질 이름) · 해당 없으면 None.'''
    mats = list(me.materials) or ([s.material for s in ob.material_slots] if ob is not None else [])
    for mat in mats:
        if mat is None or mat.node_tree is None:
            continue
        mo = _active_output(mat.node_tree)
        if mo is None:
            continue
        surf = _shader_nodes(mo.inputs.get('Surface'), _Eval())
        main = max(surf, key=lambda nw: nw[1])[0] if surf else None
        if main is None or main.bl_idname != 'ShaderNodeBsdfPrincipled':
            continue
        ec, es = main.inputs.get('Emission Color'), main.inputs.get('Emission Strength')
        socks = [x for x in (ec, es) if x is not None and x.is_linked]
        if ec is None or not socks:
            continue
        up = set()
        for x in socks:
            _upstream(x, up)
        if any(nd.bl_idname not in _VERTEX_OK for nd in up):
            continue
        names = sorted({nd.attribute_name for nd in up if nd.bl_idname == 'ShaderNodeAttribute' and nd.attribute_type == 'GEOMETRY'})
        if not names:
            continue
        nv = len(me.vertices)
        cols = []
        for nm_ in names:
            a = me.attributes.get(nm_)
            if a is None or a.domain != 'POINT' or a.data_type not in ('FLOAT', 'FLOAT_VECTOR', 'FLOAT_COLOR'):
                cols = None
                break
            k = 1 if a.data_type == 'FLOAT' else (3 if a.data_type == 'FLOAT_VECTOR' else 4)
            buf = np.empty(nv * k, dtype=np.float32)
            a.data.foreach_get('value' if k == 1 else ('vector' if k == 3 else 'color'), buf)
            cols.append(buf.reshape(nv, k))
        if not cols:
            continue
        key = np.round(np.concatenate(cols, axis=1), 3)
        uniq, inv = np.unique(key, axis=0, return_inverse=True)
        if len(uniq) > max_unique:
            continue
        table = np.zeros((len(uniq), 3), dtype=np.float32)
        for i, row in enumerate(uniq):
            at, o = {}, 0
            for nm_, c in zip(names, cols):
                k = c.shape[1]
                at[nm_] = float(row[o]) if k == 1 else [float(x) for x in row[o:o + k]]
                o += k
            ev = _Eval(at)
            c = ev.socket(ec)
            st = ev._f(ev.socket(es)) if es is not None else 1.0
            if not isinstance(c, list):
                break
            table[i] = [max(0.0, float(x)) * float(st if st is not None else 1.0) for x in c[:3]]
        else:
            return table[inv.reshape(-1)].astype(np.float32).ravel(), mat.name
    return None


def photo_maps(tree):
    '''RT-VIEW-01 RT4 · TIDE-PHOTO-01: photo-scan maps a material blends in (image nodes named TW_Photo_<kind>, box projection on object
    coordinates — build_tidewell.py --textures) → {maps: {baseColor, roughness, normal, height}: file paths, mapProjection}. {} when none
    (the real-time view keeps its procedural approximation). Real pixels from the files — not an estimate.'''
    maps, blend = {}, 0.0
    for kind, key in (('BaseColor', 'baseColor'), ('Roughness', 'roughness'), ('Normal', 'normal'), ('Height', 'height')):
        t = tree.nodes.get('TW_Photo_' + kind)
        if t is not None and t.type == 'TEX_IMAGE' and t.image is not None and t.image.filepath:
            maps[key] = bpy.path.abspath(t.image.filepath)
            blend = float(getattr(t, 'projection_blend', 0.0))
    if not maps:
        return {}
    tiles, mixn = tree.nodes.get('TW_PhotoTiles'), tree.nodes.get('TW_PhotoMix')
    return {'maps': maps, 'mapProjection': {'type': 'box', 'space': 'object', 'tiles': _r(tiles.outputs[0].default_value) if tiles is not None else 1.0,
                                             'mix': _r(mixn.outputs[0].default_value) if mixn is not None else 1.0, 'blend': _r(blend)}}


def _volume(vol, ev, num, col):
    dens, color, aniso, absorb, emis = 0.0, None, 0.0, None, None
    for n, w in vol:
        t = n.bl_idname
        if t == 'ShaderNodeVolumePrincipled':
            d = num(n, 'Density', d=1.0) * w
            dens += d
            c = col(n, 'Color')
            color = _rgb(c) if c else color
            aniso = _r(num(n, 'Anisotropy', d=0.0))
            ac = col(n, 'Absorption Color')
            if ac:
                absorb = _rgb(ac)
            es = num(n, 'Emission Strength', d=0.0)
            if es:
                emis = [_r(es * x) for x in (col(n, 'Emission Color') or [1, 1, 1])[:3]]
        elif t == 'ShaderNodeVolumeScatter':
            d = num(n, 'Density', d=1.0) * w
            dens += d
            c = col(n, 'Color')
            color = _rgb(c) if c else color
            aniso = _r(num(n, 'Anisotropy', d=0.0))
        elif t == 'ShaderNodeVolumeAbsorption':
            d = num(n, 'Density', d=1.0) * w
            c = col(n, 'Color')
            a = _rgb(c) if c else [1.0, 1.0, 1.0]
            absorb = [_r(d * (1 - x)) for x in a]  # absorption coefficient per channel: density × (1 − colour), Blender's definition
        else:
            ev.note(n)
    out = {'density': _r(dens), 'color': color or [1.0, 1.0, 1.0], 'anisotropy': _r(aniso)}
    if absorb:
        out['absorption'] = absorb
    if emis:
        out['emission'] = emis
    return out


_MAT_CACHE = {}


def material_cached(m):
    '''TIDE-SKILLS-01: material()은 이어진 바탕색을 표본 24개로 셈(큰 재질 하나 40~90 ms) — 박마다 평가하는 잇기 바퀴가 늘 장면 재질을 다 다시 셈.
    노드 그물 지문(material_hash — 이름·종류·값·연결·색 띠·그림 · 지금 프레임의 키 값 포함) + 재질 칸 값이 같으면 앞 답을 그대로(같은 입력 → 같은 답).'''
    key = (material_hash(m), tuple(round(float(x), 7) for x in m.diffuse_color), round(float(m.metallic), 7), round(float(m.roughness), 7))
    hit = _MAT_CACHE.get(m.name)
    if hit is not None and hit[0] == key:
        return copy.deepcopy(hit[1])  # 부른 쪽이 고쳐도 저장본은 그대로
    rt = material(m)
    if len(_MAT_CACHE) > 512:
        _MAT_CACHE.clear()
    _MAT_CACHE[m.name] = (key, rt)
    return copy.deepcopy(rt)


# ---------------------------------------------------------------- TIDE-SKILLS2-01 화소마다 따라 하는 겉면 층(실시간 셰이더)
def _in_val(node, name, d=None):
    if node is None:
        return d
    s = (node.inputs[name] if name < len(node.inputs) else None) if isinstance(name, int) else node.inputs.get(name)
    if s is None:
        return d
    v = getattr(s, 'default_value', d)
    try:
        return [float(x) for x in v] if hasattr(v, '__len__') else float(v)
    except TypeError:
        return d


def _from(sock):
    return sock.links[0].from_node if sock is not None and sock.is_linked and sock.links else None


def _attr_chain(sock, depth=0):
    """(속성 이름, 성분, 배율) — 소켓이 Attribute(GEOMETRY) → [Separate XYZ] → [Math 곱하기 상수] → [Combine XYZ Z]로만 오면. 아니면 None."""
    nd = _from(sock)
    if nd is None or depth > 6:
        return None
    t = nd.bl_idname
    if t == 'ShaderNodeAttribute' and nd.attribute_type == 'GEOMETRY':
        return (nd.attribute_name, 0, 1.0)
    if t == 'ShaderNodeSeparateXYZ':
        a = _attr_chain(nd.inputs[0], depth + 1)
        k = [o.name for o in nd.outputs].index(sock.links[0].from_socket.name)
        return (a[0], k, a[2]) if a else None
    if t == 'ShaderNodeMath' and nd.operation == 'MULTIPLY':
        for i, j in ((0, 1), (1, 0)):
            if nd.inputs[i].is_linked and not nd.inputs[j].is_linked:
                a = _attr_chain(nd.inputs[i], depth + 1)
                return (a[0], a[1], a[2] * float(nd.inputs[j].default_value)) if a else None
    if t == 'ShaderNodeCombineXYZ':
        z = nd.inputs.get('Z')
        if z is not None and z.is_linked:
            return _attr_chain(z, depth + 1)
    return None


def surface_layers(tree):
    """TIDE-SKILLS2-01: 실시간 셰이더가 **화소마다** 따라 하는 겉면 층을 이름 붙은 노드에서 읽음(값은 노드 그대로 — 지어내지 않음).
    없으면 None. 있으면 {'layers': [...], 'force': {노드 이름: 값}} — force는 평균(바탕색·거칠기)에서 그 층을 빼는 값.
      crystal: 성장 줄(Wave 'Striations' ← 점 속성 축 높이) · 뿌리 흐림('Milky Base') · 얼룩·지문('Smudges' → 'Smudge Roughness')
      wetbloom: 젖은 선('Wet Line' ← 물체 속성 높이 · 'Wet Darkness'·'Wet Roughness'·'Wet Coat'·'Drip Mask') · 소금꽃('Ridge Mask' ← 점 속성 볼록 · 'Salt Bloom' 물체 속성 ·
                'Salt Bloom Mix' 색 · 'Bloom Roughness') · 틈 때('Crevice Darken')
    근사(정직): Wave·Noise 노드의 같은 식이 아니라 같은 값(주파수·폭·문턱)의 셰이더 잡음 — RT_VIEW_CONTRACT TIDE-SKILLS2-01 표."""
    if tree is None:
        return None
    nd = tree.nodes
    layers, force = [], {}
    st = nd.get('Striations')
    if st is not None and st.bl_idname == 'ShaderNodeTexWave':
        ch = _attr_chain(st.inputs.get('Vector'))
        if ch is not None:
            sr, mk, sm, smr = nd.get('Striation Roughness'), nd.get('Milky Base'), nd.get('Smudges'), nd.get('Smudge Roughness')
            sc = _in_val(st, 'Scale', 1.0)
            lay = {'kind': 'crystal', 'attr': ch[0], 'comp': ch[1],
                   # Blender Wave(띠 Z): n = z·배율·20 → 톱니 n/2π (Cycles svm_wave 원리) — 주기(속성 단위) = 2π/(20·배율)
                   'bandFreq': _r(20.0 * sc * ch[2] / (2 * math.pi)), 'bandRough': _r(_in_val(sr, 1, 0.0) if sr is not None and not sr.inputs[1].is_linked else 0.0)}
            force['Striations'] = 0.0
            if mk is not None and mk.bl_idname == 'ShaderNodeMapRange':
                lay['milky'] = [_r(_in_val(mk, 'From Min', 0.0)), _r(_in_val(mk, 'From Max', 0.0)), _r(_in_val(mk, 'To Min', 0.0)), _r(_in_val(mk, 'To Max', 0.0))]
                force['Milky Base'] = 0.0
            if sm is not None and smr is not None and smr.bl_idname == 'ShaderNodeMapRange':
                lay['smudge'] = [_r(_in_val(sm, 'Scale', 4.0)), _r(_in_val(smr, 'From Min', 0.5)), _r(_in_val(smr, 'From Max', 0.7)), _r(_in_val(smr, 'To Max', 0.0))]
                force['Smudge Roughness'] = 0.0
            layers.append(lay)
    wl, cv = nd.get('Wet Line'), nd.get('Convexity')
    if wl is not None and wl.bl_idname == 'ShaderNodeMapRange':
        hp = _from(wl.inputs.get('From Min'))
        lay = {'kind': 'wetbloom', 'wetTop': _r(_in_val(wl, 'From Min', 0.0)), 'wetBottom': _r(_in_val(wl, 'From Max', 0.0))}
        if hp is not None and hp.bl_idname == 'ShaderNodeAttribute' and hp.attribute_type == 'OBJECT':
            lay['wetProp'] = hp.attribute_name
        wd, wr, wc, dm, ds = nd.get('Wet Darkness'), nd.get('Wet Roughness'), nd.get('Wet Coat'), nd.get('Drip Mask'), nd.get('Drip Streaks')
        lay['wetDark'] = _r(_in_val(wd, 'To Max', 1.0)) if wd is not None else 1.0
        lay['wetRough'] = 0.12
        if wr is not None:  # Mix FLOAT의 B 소켓(이름이 같은 소켓이 셋 — 켜진 것)
            b = [x for x in wr.inputs if x.enabled and x.name == 'B']
            if b:
                lay['wetRough'] = _r(float(b[0].default_value))
        lay['wetCoat'] = _r(_in_val(wc, 1, 0.0)) if wc is not None else 0.0
        lay['drip'] = [_r(_in_val(dm, 'From Min', 0.82)), _r(_in_val(dm, 'To Max', 0.0))] if dm is not None else [1.0, 0.0]
        lay['dripScale'] = _r(_in_val(ds, 'Scale', 1.6)) if ds is not None else 1.6
        dsl = nd.get('Drip Slope')  # TIDE-SALT-01: 흘러내린 줄은 가파른 면에만 — |법선 z| from..to → 1..0
        if dsl is not None and dsl.bl_idname == 'ShaderNodeMapRange':
            lay['dripSlope'] = [_r(_in_val(dsl, k, 0.0)) for k in ('From Min', 'From Max', 'To Min', 'To Max')]
        force['Wetness'] = 0.0
        if cv is not None and cv.attribute_type == 'GEOMETRY':
            lay['attr'], lay['comp'] = cv.attribute_name, 0
            rm, bl, bm, br, cd = nd.get('Ridge Mask'), nd.get('Salt Bloom'), nd.get('Salt Bloom Mix'), nd.get('Bloom Roughness'), nd.get('Crevice Darken')
            if rm is not None:
                lay['ridge'] = [_r(_in_val(rm, 'From Min', 0.0)), _r(_in_val(rm, 'From Max', 1.0))]
            if bl is not None and bl.attribute_type == 'OBJECT':
                lay['bloomProp'] = bl.attribute_name
            bc = nd.get('Salt Bloom Colour')  # TIDE-SALT-01: 소금꽃 색(회백) — 'Salt Bloom Mix' B가 이 노드에 이어짐(젖은 쪽 어둡게 'Damp Salt')
            if bc is not None:
                a_ = [x for x in bc.inputs if x.enabled and x.name == 'A']
                if a_:
                    lay['bloomColor'] = [_r(float(x)) for x in a_[0].default_value][:3]
            elif bm is not None:
                b = [x for x in bm.inputs if x.enabled and x.name == 'B']
                if b:
                    lay['bloomColor'] = [_r(float(x)) for x in b[0].default_value][:3]
            # TIDE-SALT-01 소금 결정 피복: 피는 자리(능선 + 틈 가장자리) 안에서 여러 옥타브 잡음이 문턱을 넘는 곳만 작은 덩이 · 엷은 막 · 반투명 · 젖은 쪽 어둡게
            cr, cm, sp_, op_, fm, rw, ru, rd, dp = (nd.get(k) for k in ('Bloom Crust', 'Bloom Crust Mask', 'Bloom Spread', 'Bloom Opacity', 'Bloom Film', 'Rim Weight', 'Crevice Rim Up', 'Crevice Rim Down', 'Damp Salt'))
            if cr is not None and cr.bl_idname == 'ShaderNodeTexNoise' and cm is not None and cm.bl_idname == 'ShaderNodeMapRange' and sp_ is not None:
                lay['crust'] = {'scale': _r(_in_val(cr, 'Scale', 18.0)), 'detail': _r(_in_val(cr, 'Detail', 6.0)), 'rough': _r(_in_val(cr, 'Roughness', 0.62)),
                                'lacunarity': _r(_in_val(cr, 'Lacunarity', 2.0)),
                                'from': _r(_in_val(cm, 'From Min', 0.75)), 'to': _r(_in_val(cm, 'From Max', 0.77)), 'spread': _r(_in_val(sp_, 1, 0.25)),
                                'opacity': _r(_in_val(op_, 1, 1.0)) if op_ is not None else 1.0, 'film': _r(_in_val(fm, 1, 0.0)) if fm is not None else 0.0,
                                'damp': _r(_in_val(dp, 'To Max', 1.0)) if dp is not None else 1.0}
                if rw is not None and ru is not None and rd is not None:
                    lay['crust']['rim'] = [_r(_in_val(ru, 'From Min', 0.0)), _r(_in_val(ru, 'From Max', 0.0)), _r(_in_val(rd, 'From Max', 0.0)), _r(_in_val(rw, 1, 0.0))]
            if br is not None:
                b = [x for x in br.inputs if x.enabled and x.name == 'B']
                if b:
                    lay['bloomRough'] = _r(float(b[0].default_value))
            if cd is not None:
                lay['crevice'] = [_r(_in_val(cd, k, 0.0)) for k in ('From Min', 'From Max', 'To Min', 'To Max')]
                force['Crevice Darken'] = 1.0
            force['Bloom Amount'] = 0.0
        layers.append(lay)
    return {'layers': layers, 'force': force} if layers else None


# ---------------------------------------------------------------- TIDE-ROCK-01 바위 잔 모양·바탕색 무늬(실시간 셰이더가 노드 값 그대로 화소마다)
_RELIEF_MAX_TEX = 4


def _obj_coords(sock):
    """텍스처 Vector가 Texture Coordinate 'Object'(자기 물체)에서 바로 오면 True."""
    nd = _from(sock)
    return nd is not None and nd.bl_idname == 'ShaderNodeTexCoord' and sock.links[0].from_socket.name == 'Object' and getattr(nd, 'object', None) is None


def _tex_term(nd, out_name, texs):
    """지원하는 텍스처 출력 → texs 안 번호(같은 노드는 한 번만). 지원 안 하면 None.
    voronoi: F1 · 유클리드 · 3D · Distance(또는 grain용 Color) · noise: fBM · 3D · 정규화 · 왜곡 0 · Fac."""
    t = nd.bl_idname
    if not _obj_coords(nd.inputs.get('Vector')):
        return None
    if t == 'ShaderNodeTexVoronoi':
        if nd.feature != 'F1' or nd.distance != 'EUCLIDEAN' or nd.voronoi_dimensions != '3D' or out_name not in ('Distance', 'Color'):
            return None
        if any(nd.inputs[k].is_linked for k in ('Scale', 'Randomness')):
            return None
        key = {'node': nd.name, 'kind': 'voronoi', 'scale': _r(_in_val(nd, 'Scale', 5.0)), 'rand': _r(_in_val(nd, 'Randomness', 1.0))}
    elif t == 'ShaderNodeTexNoise':
        if out_name not in ('Fac', 'Factor') or getattr(nd, 'noise_dimensions', '3D') != '3D' or getattr(nd, 'noise_type', 'FBM') != 'FBM' or not getattr(nd, 'normalize', True):
            return None
        if any(nd.inputs[k].is_linked for k in ('Scale', 'Detail', 'Roughness', 'Lacunarity', 'Distortion')) or abs(_in_val(nd, 'Distortion', 0.0)) > 1e-6:
            return None
        key = {'node': nd.name, 'kind': 'noise', 'scale': _r(_in_val(nd, 'Scale', 5.0)), 'detail': _r(_in_val(nd, 'Detail', 2.0)),
               'rough': _r(_in_val(nd, 'Roughness', 0.5)), 'lacunarity': _r(_in_val(nd, 'Lacunarity', 2.0))}
    else:
        return None
    for i, x in enumerate(texs):
        if x['node'] == nd.name:
            return i
    if len(texs) >= _RELIEF_MAX_TEX:
        return None
    texs.append(key)
    return len(texs) - 1


def _lin(sock, texs, extra=None, depth=0):
    """소켓 값 = Σ 무게 × 텍스처 값 + 상수 꼴이면 ({번호: 무게}, 상수, {'wave': 무게}) — 아니면 None.
    지원: 이어지지 않은 소켓(상수) · 텍스처 · Math ADD·SUBTRACT·MULTIPLY(한쪽 상수)·MULTIPLY_ADD(가운데 상수) · Reroute · (extra가 있으면) Wave Fac."""
    if depth > 20 or sock is None:
        return None
    if not sock.is_linked:
        v = getattr(sock, 'default_value', 0.0)
        try:
            return ({}, float(v), {})
        except TypeError:
            return None
    nd, out = sock.links[0].from_node, sock.links[0].from_socket
    t = nd.bl_idname
    if t == 'NodeReroute':
        return _lin(nd.inputs[0], texs, extra, depth + 1)
    if t == 'ShaderNodeTexWave' and extra is not None and out.name in ('Fac', 'Factor'):
        if extra.get('node') not in (None, nd.name):
            return None
        extra['node'] = nd.name
        return ({}, 0.0, {'wave': 1.0})
    if t in ('ShaderNodeTexVoronoi', 'ShaderNodeTexNoise'):
        i = _tex_term(nd, out.name, texs)
        return None if i is None else ({i: 1.0}, 0.0, {})
    if t == 'ShaderNodeMath' and not nd.use_clamp:
        a = [_lin(x, texs, extra, depth + 1) for x in nd.inputs[:3]]
        def add(p, q, k=1.0):
            w = dict(p[0])
            for i, v in q[0].items():
                w[i] = w.get(i, 0.0) + k * v
            e = dict(p[2])
            for i, v in q[2].items():
                e[i] = e.get(i, 0.0) + k * v
            return (w, p[1] + k * q[1], e)
        def scale(p, k):
            return ({i: v * k for i, v in p[0].items()}, p[1] * k, {i: v * k for i, v in p[2].items()})
        const = lambda p: p is not None and not p[0] and not p[2]
        op = nd.operation
        if op in ('ADD', 'SUBTRACT') and a[0] and a[1]:
            return add(a[0], a[1], 1.0 if op == 'ADD' else -1.0)
        if op == 'MULTIPLY' and a[0] and a[1]:
            if const(a[1]):
                return scale(a[0], a[1][1])
            if const(a[0]):
                return scale(a[1], a[0][1])
        if op == 'MULTIPLY_ADD' and all(a) and const(a[1]):
            return add(scale(a[0], a[1][1]), a[2])
    return None


def _wave(nd):
    """Wave Fac(띠 · 3D 자리 · 왜곡 fBM) 값 — 지원 안 하면 None."""
    if nd.wave_type != 'BANDS' or not _obj_coords(nd.inputs.get('Vector')):
        return None
    if any(nd.inputs[k].is_linked for k in ('Scale', 'Distortion', 'Detail', 'Detail Scale', 'Detail Roughness', 'Phase Offset')):
        return None
    return {'scale': _r(_in_val(nd, 'Scale', 5.0)), 'distortion': _r(_in_val(nd, 'Distortion', 0.0)), 'detail': _r(_in_val(nd, 'Detail', 2.0)),
            'dscale': _r(_in_val(nd, 'Detail Scale', 1.0)), 'drough': _r(_in_val(nd, 'Detail Roughness', 0.5)), 'phase': _r(_in_val(nd, 'Phase Offset', 0.0)),
            'dir': 'XYZ'.find(nd.bands_direction) if nd.bands_direction in ('X', 'Y', 'Z') else 3, 'profile': ('SIN', 'SAW', 'TRI').index(nd.wave_profile)}


def rock_relief(tree):
    """TIDE-ROCK-01: 바위 겉면 잔 모양(범프·변위)과 바탕색 무늬(색 띠·결정 알갱이)를 **노드 값 그대로** 읽음 — 실시간 셰이더가 같은 식(Voronoi F1 거리의 기울기 ·
    잡음 옥타브 · Bump 세기·거리 · Displacement 배율)으로 화소마다 법선을 기울이고 색을 칠함(예전엔 이름 없는 값 잡음 세 크기 범프 + 덩어리 밝기 흔들기 = '구름').
    {'relief': {textures, bumps[{strength, distance, invert, w{번호: 무게}}], albedo?{ramp, fac, wave?, grain?}}, 'force': {...}} · 못 읽으면 None(예전 근사 길)."""
    if tree is None:
        return None
    mo = _active_output(tree)
    if mo is None:
        return None
    surf = _from(mo.inputs.get('Surface'))
    if surf is None or surf.bl_idname != 'ShaderNodeBsdfPrincipled':
        return None
    texs, bumps, force = [], [], {}
    dsock = mo.inputs.get('Displacement')
    dn = _from(dsock)
    if dn is not None and dn.bl_idname == 'ShaderNodeDisplacement' and getattr(tree, 'id_data', None) is not None:
        if dn.space != 'OBJECT' or dn.inputs['Scale'].is_linked:
            return None
        h = _lin(dn.inputs['Height'], texs)
        if h is None:
            return None
        bumps.append({'node': dn.name, 'strength': 1.0, 'distance': _r(_in_val(dn, 'Scale', 0.1)), 'invert': False, 'w': {str(k): _r(v) for k, v in h[0].items()}})
    chain, nd = [], _from(surf.inputs.get('Normal'))
    while nd is not None and nd.bl_idname == 'ShaderNodeBump':
        if nd.inputs['Strength'].is_linked or nd.inputs['Distance'].is_linked:
            return None
        h = _lin(nd.inputs['Height'], texs)
        if h is None:
            return None
        chain.append({'node': nd.name, 'strength': _r(_in_val(nd, 'Strength', 1.0)), 'distance': _r(_in_val(nd, 'Distance', 1.0)), 'invert': bool(nd.invert),
                      'w': {str(k): _r(v) for k, v in h[0].items()}})
        nd = _from(nd.inputs.get('Normal'))
    if nd is not None:  # 범프 사슬 끝에 다른 노드(법선 지도 등) — 이 길은 모름
        return None
    bumps += reversed(chain)  # 안쪽(먼저 걸리는 것)부터 — 변위 → Bump → Grain Bump
    if not bumps:
        return None
    rel = {'textures': texs, 'bumps': bumps}
    # 바탕색 무늬: 색 띠(ValToRGB · 입력 = 무게 합 + Wave) × 결정 알갱이(Voronoi Color R → Map Range) — 조수정 'Salt Colours' × 'Grain Brightness'
    ramp, gb = tree.nodes.get('Salt Colours'), tree.nodes.get('Grain Brightness')
    if ramp is not None and ramp.bl_idname == 'ShaderNodeValToRGB' and len(ramp.color_ramp.elements) <= 4 and ramp.color_ramp.interpolation in ('LINEAR', 'CONSTANT'):
        ex = {}
        fac = _lin(ramp.inputs['Fac'], texs, ex)
        wave = _wave(tree.nodes[ex['node']]) if fac is not None and ex.get('node') else None
        if fac is not None and (not ex.get('node') or wave is not None):
            alb = {'ramp': [[_r(e.position)] + [_r(c) for c in e.color[:3]] for e in ramp.color_ramp.elements], 'constant': ramp.color_ramp.interpolation == 'CONSTANT',
                   'fac': {'w': {str(k): _r(v) for k, v in fac[0].items()}, 'c': _r(fac[1]), 'wave': _r(fac[2].get('wave', 0.0))}}
            if wave is not None:
                alb['wave'] = wave
            force['Salt Colours'] = 1.0
            if gb is not None and gb.bl_idname == 'ShaderNodeMapRange' and gb.data_type == 'FLOAT' and gb.interpolation_type == 'LINEAR':
                sep = _from(gb.inputs['Value']) if gb is not None else None
                vor = _from(sep.inputs[0]) if sep is not None and sep.bl_idname == 'ShaderNodeSeparateColor' else None
                if vor is not None and vor.bl_idname == 'ShaderNodeTexVoronoi' and sep.inputs[0].links[0].from_socket.name == 'Color' and gb.inputs['Value'].links[0].from_socket.name == 'Red':
                    i = _tex_term(vor, 'Color', texs)
                    if i is not None:
                        alb['grain'] = {'tex': i, 'range': [_r(_in_val(gb, k, 0.0)) for k in ('From Min', 'From Max', 'To Min', 'To Max')]}
                        force['Grain Brightness'] = 1.0
            rel['albedo'] = alb
    return {'relief': rel, 'force': force}


def object_props(ob):
    """TIDE-SKILLS2-01: 물체 재질이 읽는 물체 속성(Attribute OBJECT)의 지금 값 {이름: 수} — 실시간 층(젖은 선 높이·소금꽃)이 씀. 없으면 {}."""
    out = {}
    if ob is None:
        return out
    for sl in getattr(ob, 'material_slots', []):
        m = sl.material
        if m is None or m.node_tree is None:
            continue
        for nd in m.node_tree.nodes:
            if nd.bl_idname == 'ShaderNodeAttribute' and nd.attribute_type == 'OBJECT' and nd.attribute_name not in out:
                v = ob.get(nd.attribute_name)
                if isinstance(v, (int, float)):
                    out[nd.attribute_name] = _r(float(v))
    return out


def vertex_scalar(me, ob, np):
    """TIDE-SKILLS2-01: 겉면 층이 읽는 점 속성 하나(성장 줄 축 높이 · 볼록)를 점마다 float32로 — (배열, 이름). 해당 없으면 None.
    한 물체에 하나만(첫 층의 속성) — 조수정 결정 tw_local.z · 동굴 tw_convex."""
    mats = list(me.materials) or ([s.material for s in ob.material_slots] if ob is not None else [])
    for mat in mats:
        if mat is None:
            continue
        lay = surface_layers(mat.node_tree)
        for L_ in (lay['layers'] if lay else []):
            nm_ = L_.get('attr')
            a = me.attributes.get(nm_) if nm_ else None
            if a is None or a.domain != 'POINT' or a.data_type not in ('FLOAT', 'FLOAT_VECTOR'):
                continue
            nv = len(me.vertices)
            k = 1 if a.data_type == 'FLOAT' else 3
            buf = np.empty(nv * k, dtype=np.float32)
            a.data.foreach_get('value' if k == 1 else 'vector', buf)
            return buf.reshape(nv, k)[:, min(int(L_.get('comp', 0)), k - 1)].astype(np.float32).copy(), '%s.%d' % (nm_, int(L_.get('comp', 0)))
    return None


def scene_materials(scene):
    seen, out = set(), []
    for ob in scene.objects:
        for sl in getattr(ob, 'material_slots', []):
            m = sl.material
            if m is not None and m.name not in seen:
                seen.add(m.name)
                out.append(material_cached(m))
    return out


# ---------------------------------------------------------------- lights · world · fog
def light(ob, dg):
    L = ob.evaluated_get(dg).data
    out = {'name': ob.name, 'type': L.type, 'color': _rgb(L.color), 'energy': _r(L.energy), 'radius': _r(getattr(L, 'shadow_soft_size', 0.0)),
           'matrix': _mat16(ob.evaluated_get(dg).matrix_world), 'shadow': bool(getattr(L, 'use_shadow', True))}
    if L.type == 'SPOT':
        out['spotSize'] = _r(L.spot_size)
        out['spotBlend'] = _r(L.spot_blend)
    if L.type == 'AREA':
        out['shape'] = L.shape
        out['size'] = [_r(L.size), _r(L.size_y if L.shape in ('RECTANGLE', 'ELLIPSE') else L.size)]
    if L.type == 'SUN':
        out['angle'] = _r(getattr(L, 'angle', 0.0))
    vis = {k: bool(getattr(ob, 'visible_' + k, True)) for k in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter')}
    if not all(vis.values()):
        out['visible'] = vis  # RT-Q2: 빛 광선 보임(Cycles Ray Visibility) — 다 켜져 있으면 뺌(옛 답과 같음)
    tree = getattr(L, 'node_tree', None)
    if tree is not None and getattr(L, 'use_nodes', False):
        lo = _active_output(tree, 'OUTPUT_LIGHT')
        if lo is not None and lo.inputs and lo.inputs[0].is_linked:
            em = lo.inputs[0].links[0].from_node
            ev = _Eval()
            if em.bl_idname == 'ShaderNodeEmission':
                c = ev.socket(em.inputs.get('Color'))
                s = ev._f(ev.socket(em.inputs.get('Strength')))
                sm = _light_strength_mean(tree, em.inputs.get('Strength'))  # TIDE-WATER-01: 굽은 식 뒤 평균(표본) — f(평균) 아님
                if sm is not None:
                    s = sm
                if isinstance(c, list):
                    out['color'] = [_r(out['color'][i] * c[i]) for i in range(3)]
                if s is not None:
                    out['energy'] = _r(out['energy'] * s)
                if ev.approx:
                    out['approx'] = ev.approx  # e.g. a Voronoi caustic pattern on the light — real-time uses its mean
            else:
                out['approx'] = [em.name]
    return out


_LIGHT_MEAN = {}


def _light_strength_mean(tree, sock):
    '''TIDE-WATER-01: 빛 노드 세기 입력의 평균 = 위쪽 텍스처 노드(Voronoi)를 분포 표본마다 넣어 식을 계산한 평균(blender_rt_pattern).
    예: 조수정 CausticDown = Voronoi 가장자리까지 거리 → Map Range 문턱 0.07 두 갈래의 합 — 평균값 하나를 넣으면 0.08, 표본 평균은 그보다 큼(잰 값 · 시험).
    표본 분포는 Scale·W와 무관(키 값 W가 프레임마다 바뀌어도 같은 답) → 지문에서 W·Scale·Vector를 빼고 저장. 모르는 노드면 None(예전 길).'''
    if sock is None or not sock.is_linked:
        return None
    up = _upstream(sock)
    texs = [nd for nd in up if nd.bl_idname == 'ShaderNodeTexVoronoi']
    if not texs:
        return None
    h = hashlib.sha1(b'rt-lightmean-1|')
    for nd in sorted(up, key=lambda x: x.name):
        h.update(('%s|%s|' % (nd.name, nd.bl_idname)).encode('utf-8'))
        for a in ('operation', 'interpolation_type', 'clamp', 'use_clamp', 'feature', 'voronoi_dimensions', 'distance', 'normalize', 'data_type'):
            if hasattr(nd, a):
                h.update(('%s=%s|' % (a, getattr(nd, a))).encode('utf-8'))
        for i in nd.inputs:
            if nd.bl_idname == 'ShaderNodeTexVoronoi' and i.name in ('W', 'Scale', 'Vector'):
                continue
            if i.is_linked:
                h.update(('%s<%s.%s|' % (i.identifier, i.links[0].from_node.name, i.links[0].from_socket.identifier)).encode('utf-8'))
            elif hasattr(i, 'default_value'):
                v = i.default_value
                h.update(('%s=%s|' % (i.identifier, [round(float(x), 6) for x in v] if hasattr(v, '__len__') else round(float(v), 6))).encode('utf-8'))
    key = (sock.node.name, sock.identifier, h.hexdigest())
    if key in _LIGHT_MEAN:
        return _LIGHT_MEAN[key]
    try:
        import blender_rt_pattern as pat
    except ImportError:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import blender_rt_pattern as pat
    m = pat.sampled_mean(sock, _Eval, texs, n=2048)
    if len(_LIGHT_MEAN) > 256:
        _LIGHT_MEAN.clear()
    _LIGHT_MEAN[key] = m
    return m


def world(scene, dg):
    w = scene.world
    out = {'color': [0.0, 0.0, 0.0], 'strength': 0.0}
    if w is None:
        return out
    out['color'] = _rgb(w.color)
    out['strength'] = 1.0
    tree = w.node_tree
    if tree is not None:
        wo = _active_output(tree, 'OUTPUT_WORLD')
        ev = _Eval()
        if wo is not None:
            s = wo.inputs.get('Surface')
            if s is not None and s.is_linked:
                bg = s.links[0].from_node
                if bg.bl_idname == 'ShaderNodeBackground':
                    c = ev.socket(bg.inputs.get('Color'))
                    st = ev._f(ev.socket(bg.inputs.get('Strength')))
                    if isinstance(c, list):
                        out['color'] = _rgb(c)
                    if st is not None:
                        out['strength'] = _r(st)
                else:
                    ev.note(bg)
            v = wo.inputs.get('Volume')
            if v is not None and v.is_linked:
                vol = _shader_nodes(v, ev)

                def num(node, *names, d=None):
                    for nm in names:
                        sk = node.inputs.get(nm)
                        if sk is not None:
                            x = ev._f(ev.socket(sk))
                            return x if x is not None else d
                    return d

                def col(node, *names):
                    for nm in names:
                        sk = node.inputs.get(nm)
                        if sk is not None:
                            x = ev.socket(sk)
                            return x if isinstance(x, list) else None
                    return None
                fv = _volume(vol, ev, num, col)
                if fv:
                    out['fog'] = {'density': fv['density'], 'color': fv['color'], 'anisotropy': fv['anisotropy'], 'source': 'world'}
        if ev.approx:
            out['approx'] = ev.approx
    fog_objs = []
    for ob in scene.objects:  # a volume-only box (e.g. Tidewell 'Mist') is the scene's fog: its bounds + its volume values
        if ob.type != 'MESH' or ob.hide_render or not ob.material_slots:
            continue
        m = next((sl.material for sl in ob.material_slots if sl.material is not None), None)
        if m is None or m.node_tree is None:
            continue
        rt = material(m)
        if not rt.get('volumeOnly') or 'volume' not in rt:
            continue
        ev_ob = ob.evaluated_get(dg)
        import mathutils
        pts = [ev_ob.matrix_world @ mathutils.Vector(c) for c in ev_ob.bound_box]
        lo = [_r(min(p[i] for p in pts)) for i in range(3)]
        hi = [_r(max(p[i] for p in pts)) for i in range(3)]
        fog_objs.append({'object': ob.name, 'material': m.name, 'box': [lo, hi], **rt['volume'], **({'approx': rt['approx']} if rt.get('approx') else {})})
    if fog_objs:
        f = max(fog_objs, key=lambda x: (x['box'][1][0] - x['box'][0][0]) * (x['box'][1][1] - x['box'][0][1]))
        if 'fog' not in out:
            out['fog'] = {'density': f['density'], 'color': f['color'], 'anisotropy': f['anisotropy'], 'height': f['box'][1][2], 'source': 'object:' + f['object']}
        out['fogVolumes'] = fog_objs
    return out


def view_settings(scene, known_lut=None):
    '''RT-VIEW-01 계약 요청 ①(RT2 → RT1): 장면 색 관리 — 실시간 화면이 같은 노출·Look으로 톤을 맞춤(근사 AgX). 읽기만.'''
    vs = scene.view_settings
    out = {'transform': str(vs.view_transform), 'look': str(vs.look), 'exposure': _r(vs.exposure), 'gamma': _r(vs.gamma)}
    try:
        out['display'] = str(scene.display_settings.display_device)
    except Exception:
        pass
    try:
        lut = view_lut(scene)
    except Exception:  # 가짜 bpy·OCIO 없음 → 칸 없음(앱은 근사 AgX)
        lut = None
    if lut:
        out['lutKey'] = lut['key']
        if known_lut != lut['key']:  # 앱이 이미 가진 표(요청 knownLut)면 다시 보내지 않음(PERF-LINK — 같은 장면 답은 작게)
            out['lut'] = lut
    return out


# TIDE-LIGHT-01: 세계 빛이 장면 안에서 보이는 몫 — 실시간 화면의 고른 세계 빛(가림 없음)이 닫힌 동굴 벽까지 비추던 것(잰 값: 장 I 벽 실시간 0.0018 · Cycles 0 — 세계 빛은 동굴 안에 못 들어옴).
# 카메라 자리에서 고른 방향 WORLD_RAYS개를 쏴(Blender BVH scene.ray_cast) 아무것도 안 맞고 나가는 몫 e → visibility = min(1, 2e)
# (한 겉면은 반구만 봄 — 탁 트인 땅 위 카메라는 e ≈ 0.5 → 1 · 닫힌 동굴 0). 안개 상자(부피만)·투과(물·유리) 재질·그림자 끈 물체는 지나감(ASSUMPTION TIDE-LIGHT-SKYVIS).
WORLD_RAYS = 96


def _mat_passes(m):
    """빛이 지나가는 재질(부피만 · 유리/굴절/투명 · Principled 투과 > 0.5) — 그림자 광선이 아니라 빛 몫 계산용."""
    tree = getattr(m, 'node_tree', None) if m is not None else None
    out = _active_output(tree, 'OUTPUT_MATERIAL') if tree is not None else None
    if out is None:
        return False
    surf = out.inputs.get('Surface')
    if surf is None or not surf.is_linked:
        return True  # 겉면 없음(부피만)
    bs = surf.links[0].from_node
    if bs.bl_idname in ('ShaderNodeBsdfGlass', 'ShaderNodeBsdfRefraction', 'ShaderNodeBsdfTransparent'):
        return True
    t = bs.inputs.get('Transmission Weight') if bs.bl_idname == 'ShaderNodeBsdfPrincipled' else None
    return t is not None and not t.is_linked and float(t.default_value) > 0.5


def _hit_info(hob, ix, dg, cache):
    """맞은 면 → (지나감?, 재질 이름). 그림자 끈 물체는 지나감."""
    if hob is None:
        return True, ''
    eo = hob.evaluated_get(dg) if hasattr(hob, 'evaluated_get') else hob
    mat = None
    try:
        me = eo.data
        if 0 <= ix < len(me.polygons):
            mi = me.polygons[ix].material_index
            slots = eo.material_slots
            if mi < len(slots):
                mat = slots[mi].material
    except Exception:
        mat = None
    if mat is None and len(getattr(eo, 'material_slots', [])) == 1:
        mat = eo.material_slots[0].material
    key = (hob.name, mat.name if mat is not None else '')
    if key not in cache:
        cache[key] = (not getattr(hob.original if hasattr(hob, 'original') else hob, 'visible_shadow', True)) or (mat is not None and _mat_passes(mat))
    return cache[key], key[1]


def world_visibility(scene, dg, n=WORLD_RAYS):
    cam = scene.camera
    if cam is None:
        return None
    o0 = cam.evaluated_get(dg).matrix_world.translation.copy()
    skip, esc = {}, 0
    ga = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n):
        z = 1.0 - 2.0 * (i + 0.5) / n
        r = math.sqrt(max(0.0, 1.0 - z * z))
        d = (math.cos(ga * i) * r, math.sin(ga * i) * r, z)
        o, out = o0.copy(), True
        for _step in range(12):
            hit, loc, _nor, _ix, ob, _m = scene.ray_cast(dg, o, d)
            if not hit:
                break
            passes, _mat = _hit_info(ob, _ix, dg, skip)
            if not passes:
                out = False
                break
            o = loc + type(loc)(d) * 1e-3
        esc += 1 if out else 0
    return _r(min(1.0, 2.0 * esc / n))


# TIDE-LIGHT-01: 간접광 점(VPL — Keller 1997 'instant radiosity'를 빌림). Cycles는 동굴 벽이 받는 PoolGlow 빛의 ~96 %·CausticDown ~99 %가
# 튄 빛(diffuse bounces 4)이었음(잰 값 — 빛 튐 0 렌더와 견줌). 빛마다 그 빛의 방출 분포대로 BOUNCE_RAYS개 광선을 BVH로 쏴(물·유리·안개 상자는 지나감)
# 처음 맞은 불투명 겉면 점을 모든 빛 함께 BOUNCE_K개 덩이로 묶어(무게 = 몫 × 와트) 덩이마다 [자리, 법선, 반지름, 재질, {빛: 와트당 몫}]을 보냄(덩이 수 = 셰이더 비용).
# 실시간은 몫 × 지금 와트(트랙) × 빛 색 × 맞은 재질 평균 바탕색 × 장면 튐 횟수 합으로 그 점을 람베르트 방출 면처럼 씀(그림자 없음 — 근사 표).
BOUNCE_RAYS, BOUNCE_K = 48, 12


def _emit_dirs(L, n):
    """빛의 방출 분포(지역 좌표 — 빛은 −Z를 비춤)대로 n개 방향과 각 방향의 와트당 빛 몫."""
    ga = math.pi * (3.0 - math.sqrt(5.0))
    out = []
    if L.type == 'SPOT':
        ch = math.cos(L.spot_size / 2.0)
        smooth = max(1e-4, (1.0 - ch) * L.spot_blend)
        omega = 2.0 * math.pi * (1.0 - ch)
        for i in range(n):
            c = 1.0 - (1.0 - ch) * (i + 0.5) / n
            r = math.sqrt(max(0.0, 1.0 - c * c))
            x = min(1.0, max(0.0, (c - ch) / smooth))
            out.append(((math.cos(ga * i) * r, math.sin(ga * i) * r, -c), omega / n / (4.0 * math.pi) * x * x * (3.0 - 2.0 * x)))
    elif L.type == 'POINT':
        for i in range(n):
            z = 1.0 - 2.0 * (i + 0.5) / n
            r = math.sqrt(max(0.0, 1.0 - z * z))
            out.append(((math.cos(ga * i) * r, math.sin(ga * i) * r, z), 1.0 / n))
    elif L.type == 'AREA':  # 람베르트(한쪽) — 코사인 가중 반구
        for i in range(n):
            u = (i + 0.5) / n
            r = math.sqrt(u)
            out.append(((math.cos(ga * i) * r, math.sin(ga * i) * r, -math.sqrt(max(0.0, 1.0 - u))), 1.0 / n))
    return out


# TIDE-CAUSTIC-01: 투과 광선에 보이는 빛(빛 Ray Visibility transmission — 조수정 RimLight·ShaftLight)이 결정(부피 산란 있는 투과 재질)에 들어가 흩어져
# 옆으로 나오는 빛(Cycles 장 II 결정 밑 둔덕 ShaftLight 0.0117 | 실시간 0 — 스폿 원뿔 밖인데 Cycles는 밝음: 둔덕 → 굴절 → 결정 안 산란 → 빛). 광선이 지나는 투과 물체의
# 현(들어온 면 → 같은 물체 나가는 면)에서 흩어진 몫 = 들어온 몫(투과 × (1 − 프레넬)) × (1 − e^(−σs·현)) · 나가는 몫 = 빠져나감 (1 − R̄)·Tr/(1 − R̄·Tr) → 고른(iso) 덩이 ≤ SCATTER_K.
# 곧게 지나는 몫은 × 투과² (1 − F)² e^(−(σs+σa)·현)으로 줄여 뒤 겉면 덩이에 둠(두 번 세지 않음). 투과에 안 보이는 빛·장면 caustics_refractive 끔이면 예전 그대로(지나감).
SCATTER_K = 4


def _scatter_of(mname, cache):
    '''재질 이름 → (투과, ior, 바탕색, σs rgb, σa rgb) 또는 None(투과·부피 산란 없음)'''
    if mname in cache:
        return cache[mname]
    m = bpy.data.materials.get(mname) if mname else None
    out = None
    if m is not None:
        try:
            rm = material_cached(m)
        except Exception:
            rm = None
        v = (rm or {}).get('volume') or {}
        tw = float((rm or {}).get('transmission', 0.0))
        if tw > 0.01 and float(v.get('density', 0.0)) > 0:
            d = float(v['density'])
            out = (tw, float(rm.get('ior', 1.45)), [float(x) for x in rm.get('baseColor', [1, 1, 1])[:3]], [d * float(c) for c in v.get('color', [1, 1, 1])[:3]], [float(x) for x in (v.get('absorption') or [0, 0, 0])[:3]])
    cache[mname] = out
    return out


def bounce_lights(scene, dg, rays=BOUNCE_RAYS, k=BOUNCE_K):
    skip, pts, scat, scache = {}, [], [], {}
    c = getattr(scene, 'cycles', None)
    refr_on = bool(getattr(c, 'caustics_refractive', True)) if c is not None else True
    for ob in scene.objects:
        if ob.type != 'LIGHT' or ob.hide_render:
            continue
        L = ob.evaluated_get(dg).data
        if L.type == 'SUN' or L.energy <= 0:
            continue
        mw = ob.evaluated_get(dg).matrix_world
        o0 = mw.translation.copy()
        rot = mw.to_3x3().normalized()
        omega = 4.0 * math.pi / rays if L.type == 'POINT' else (2.0 * math.pi * (1.0 - math.cos(L.spot_size / 2.0)) / rays if L.type == 'SPOT' else 2.0 * math.pi / rays)
        vis_t = refr_on and bool(getattr(ob, 'visible_transmission', True))
        for d0, w in _emit_dirs(L, rays):
            if w <= 0:
                continue
            d = (rot @ type(o0)(d0)).normalized()
            o = o0.copy()
            for _step in range(10):
                hit, loc, nor, ix, hob, _m = scene.ray_cast(dg, o, d)
                if not hit:
                    break
                passes, mat = _hit_info(hob, ix, dg, skip)
                sc_ = _scatter_of(mat, scache) if vis_t else None  # 결정 재질(Mix 겉면)은 _mat_passes가 막음으로 봄 — 투과에 보이는 빛만 여기서 지나감
                if sc_ is not None:
                    h2, l2, _n2, _i2, ob2, _m2 = scene.ray_cast(dg, loc + d * 1e-3, d)
                    if h2 and ob2 is not None and ob2.name == hob.name:
                        tw, ior, base, ss, sa = sc_
                        ch = min(2.0, (l2 - loc).length)
                        ci = abs(nor.dot(d)); f0 = ((ior - 1) / (ior + 1)) ** 2; F = f0 + (1 - f0) * (1 - ci) ** 5
                        tin = tw * (1 - F)
                        ssl = sum(ss) / 3.0
                        fs = 1.0 - math.exp(-ssl * ch)
                        rin = 1 - (1 - (f0 + (1 - f0) / 21)) / (ior * ior)
                        alb = []
                        for q in range(3):
                            tr = tw * base[q] * math.exp(-sa[q] * ch * 0.5)
                            alb.append((ss[q] / max(1e-9, ssl)) * (1 - rin) * tr / max(1e-6, 1 - rin * tr))
                        ws = w * tin * fs
                        if ws > 0:
                            scat.append((loc + d * (ch * 0.5), ob.name, ws, ws * L.energy, alb, mat))
                        w = w * tin * tw * (1 - F) * math.exp(-(ssl + sum(sa) / 3.0) * ch)  # 곧게 지나는 몫(나가는 면 프레넬은 들어온 면과 같게)
                        o = l2 + d * 1e-3
                        continue
                if passes:
                    o = loc + d * 1e-3
                    continue
                # (자리, 법선, 빛 이름, 와트당 몫, 덩이 무게 = 몫 × 와트, 맞은 넓이, 재질)
                pts.append((loc.copy(), nor if nor.dot(d) < 0 else -nor, ob.name, w, w * L.energy, (loc - o0).length_squared * omega, mat))
                break
    nb = int(min(getattr(c, 'diffuse_bounces', 4), getattr(c, 'max_bounces', 12))) if c is not None else 4
    # TIDE-CAUSTIC-01: 장면 Cycles 커스틱 설정(빛이 결정·물을 지나 확산 겉면에 닿는 길을 켜는가 · 투과 튐 상한) — 실시간 투과 그림자·방출 안쪽 몫이 따름
    cau = {'refractive': bool(getattr(c, 'caustics_refractive', True)), 'reflective': bool(getattr(c, 'caustics_reflective', True)),
           'transmission': int(min(getattr(c, 'transmission_bounces', 12), getattr(c, 'max_bounces', 12)))} if c is not None else None
    sv = _scatter_vpls(scat, SCATTER_K)
    if not pts:
        return {'vpl': sv, 'bounces': nb, 'rays': rays, **({'caustics': cau} if cau else {})}
    # 모든 빛의 맞은 점을 덩이 k개로(무게 = 몫 × 와트 — 센 빛 자리를 더 잘게) · 덩이마다 빛별 몫을 따로 둠(실시간이 지금 와트로 곱함 — 시간 키 따름)
    Z = type(pts[0][0])
    order = sorted(pts, key=lambda p: -p[4])
    cs = [p[0].copy() for p in order[::max(1, len(order) // k)][:k]]
    groups = []
    for _it in range(8):
        groups = [[] for _ in cs]
        for p in pts:
            groups[min(range(len(cs)), key=lambda q: (p[0] - cs[q]).length_squared)].append(p)
        cs = [(sum((p[0] * p[4] for p in g), Z((0, 0, 0))) / (sum(p[4] for p in g) or 1e-9)) if g else cs[j] for j, g in enumerate(groups)]
    vpl = []
    for j, g in enumerate(groups):
        sw = sum(p[4] for p in g)
        if not g or sw <= 0:
            continue
        nn = sum((p[1] * p[4] for p in g), Z((0, 0, 0)))
        nn = nn.normalized() if nn.length > 1e-6 else g[0][1]
        spread = math.sqrt(sum((p[0] - cs[j]).length_squared * p[4] for p in g) / sw)
        foot = math.sqrt(sum(p[5] for p in g) / len(g) / math.pi)  # 한 광선이 덮는 넓이 → 원판 반지름
        fr, mats = {}, {}
        for p in g:
            fr[p[2]] = fr.get(p[2], 0.0) + p[3]
            mats[p[6]] = mats.get(p[6], 0.0) + p[4]
        vpl.append([_r(cs[j].x), _r(cs[j].y), _r(cs[j].z), _r(nn.x), _r(nn.y), _r(nn.z), _r(max(spread, foot, 0.05)), max(mats, key=mats.get), {n: _r(f) for n, f in fr.items()}])
    return {'vpl': vpl + sv, 'bounces': nb, 'rays': rays, **({'caustics': cau} if cau else {})}


def _scatter_vpls(scat, k):
    '''결정 안 산란 점 → 고른 덩이 ≤ k: [자리, 0 0 1, 반지름, 재질, {빛: 와트당 몫}, 1(iso), [나가는 몫 rgb]] (10·11째 칸 — 실시간은 이 색을 바탕색 대신 · 튐 합 없이)'''
    if not scat:
        return []
    Z = type(scat[0][0])
    order = sorted(scat, key=lambda p: -p[3])
    cs = [p[0].copy() for p in order[::max(1, len(order) // k)][:k]]
    groups = []
    for _it in range(6):
        groups = [[] for _ in cs]
        for p in scat:
            groups[min(range(len(cs)), key=lambda q: (p[0] - cs[q]).length_squared)].append(p)
        cs = [(sum((p[0] * p[3] for p in g), Z((0, 0, 0))) / (sum(p[3] for p in g) or 1e-9)) if g else cs[j] for j, g in enumerate(groups)]
    out = []
    for j, g in enumerate(groups):
        sw = sum(p[3] for p in g)
        if not g or sw <= 0:
            continue
        spread = math.sqrt(sum((p[0] - cs[j]).length_squared * p[3] for p in g) / sw)
        fr, alb, mats = {}, [0.0, 0.0, 0.0], {}
        for p in g:
            fr[p[1]] = fr.get(p[1], 0.0) + p[2]
            mats[p[5]] = mats.get(p[5], 0.0) + p[3]
            for q in range(3):
                alb[q] += p[4][q] * p[3] / sw
        out.append([_r(cs[j].x), _r(cs[j].y), _r(cs[j].z), 0.0, 0.0, 1.0, _r(max(spread, 0.05)), max(mats, key=mats.get), {n: _r(f) for n, f in fr.items()}, 1, [_r(a) for a in alb]])
    return out


# TIDE-LIGHT-01: 장면 보기 변환(View Transform · Look · Gamma · Display)을 Blender OCIO 그대로 3D 표(LUT)로 — 실시간 화면이 근사 AgX 식 대신
# 같은 톤 곡선을 씀(three.js AgX + Look 대비 근사는 어두운 곳에서 ×1.3~1.5 밝았음 — 잰 값). 노출은 빼고 셈(실시간이 2^노출을 먼저 곱함 — Blender도 노출이 장면 선형에서 먼저).
# 입력 축 = log2(장면 선형) [LUT_LO, LUT_HI]를 LUT_N 칸으로 · 출력 = 화면 값(sRGB 등 표시 장치 부호 그대로) Uint16 · 색 i = r + g·n + b·n².
# 장면은 바꾸지 않음: 임시 장면에 보기 설정을 옮겨 그 장면으로 save_render → 다시 읽고 지움. 곡선(use_curve_mapping)은 옮기지 않음 → approx.
LUT_N, LUT_LO, LUT_HI = 33, -13.0, 7.0
_LUT_CACHE = {}


def _view_key(scene):
    vs, ds = scene.view_settings, scene.display_settings
    return (str(vs.view_transform), str(vs.look), round(float(vs.gamma), 5), str(ds.display_device), LUT_N, LUT_LO, LUT_HI)


def view_lut(scene):
    key = _view_key(scene)
    if key in _LUT_CACHE:
        return _LUT_CACHE[key]
    import tempfile
    n, lo, hi = LUT_N, LUT_LO, LUT_HI
    vals = [2.0 ** (lo + (hi - lo) * i / (n - 1)) for i in range(n)]
    W, H = n * n, n
    px = [0.0] * (W * H * 4)
    for b in range(n):
        for g in range(n):
            for r in range(n):
                k = ((b * n + g) * n + r) * 4
                px[k], px[k + 1], px[k + 2], px[k + 3] = vals[r], vals[g], vals[b], 1.0
    tmp_sc = bpy.data.scenes.new('_cw_view_lut')
    im = bpy.data.images.new('_cw_view_lut', W, H, float_buffer=True, alpha=False)
    path = os.path.join(tempfile.mkdtemp(prefix='cw-lut-'), 'lut.png')
    out = None
    try:
        vs, ds = scene.view_settings, scene.display_settings
        tmp_sc.display_settings.display_device = ds.display_device
        tmp_sc.view_settings.view_transform = vs.view_transform
        tmp_sc.view_settings.look = vs.look
        tmp_sc.view_settings.exposure = 0.0
        tmp_sc.view_settings.gamma = vs.gamma
        st = tmp_sc.render.image_settings
        st.file_format = 'PNG'; st.color_depth = '16'; st.color_mode = 'RGB'
        im.pixels.foreach_set(px)
        im.save_render(path, scene=tmp_sc)
        back = bpy.data.images.load(path)
        try:
            back.colorspace_settings.name = 'Non-Color'
            got = [0.0] * (W * H * 4)
            back.pixels.foreach_get(got)
        finally:
            bpy.data.images.remove(back)
        raw = bytearray()
        for i in range(W * H):
            for c in range(3):
                v = int(round(max(0.0, min(1.0, got[i * 4 + c])) * 65535))
                raw += bytes((v & 255, v >> 8))
        out = {'n': n, 'lo': lo, 'hi': hi, 'rgb16': base64.b64encode(bytes(raw)).decode('ascii'), 'key': '|'.join(str(x) for x in key[:4])}
        if vs.use_curve_mapping:
            out['approx'] = ['curve_mapping']
    except Exception as e:  # 표를 못 만들면 칸 없음(앱은 근사 AgX 그대로)
        out = None
        print('view_lut failed', e, file=sys.stderr, flush=True)
    finally:
        bpy.data.images.remove(im)
        bpy.data.scenes.remove(tmp_sc)
        try:
            os.remove(path); os.rmdir(os.path.dirname(path))
        except OSError:
            pass
    _LUT_CACHE[key] = out
    return out


def lights(scene, dg):
    return [light(ob, dg) for ob in scene.objects if ob.type == 'LIGHT' and not ob.hide_render][:64]


# ---------------------------------------------------------------- per-face material (compact)
def face_materials(me, ob):
    '''(names, per-triangle slot index as base64 Uint8 or None when one material) for one evaluated mesh part.'''
    names = [m.name if m is not None else None for m in getattr(me, 'materials', [])]
    if not names:
        names = [sl.material.name if sl.material is not None else None for sl in getattr(ob, 'material_slots', [])]
    nt = len(me.loop_triangles)
    if len(names) <= 1 or nt == 0:
        return names, None
    from array import array
    pi = array('i', bytes(4 * nt))
    me.loop_triangles.foreach_get('polygon_index', pi)
    mi = array('i', bytes(4 * len(me.polygons)))
    me.polygons.foreach_get('material_index', mi)
    try:
        import numpy as np
        idx = np.clip(np.frombuffer(mi, dtype=np.int32)[np.frombuffer(pi, dtype=np.int32)], 0, min(255, len(names) - 1)).astype(np.uint8)
        return names, idx
    except ImportError:
        top = min(255, len(names) - 1)
        return names, bytes(min(max(mi[p], 0), top) for p in pi)


def b64(arr):
    return base64.b64encode(bytes(arr)).decode('ascii')


# ---------------------------------------------------------------- tracks
def _anim_paths(idblock):
    ad = getattr(idblock, 'animation_data', None)
    if ad is None:
        return []
    paths = [d.data_path for d in ad.drivers]
    act = ad.action
    if act is not None:
        try:
            paths += [f.data_path for f in act.fcurves]
        except Exception:  # noqa: BLE001 - layered actions (Blender 4.4+ / 5.x)
            for layer in getattr(act, 'layers', []):
                for st in layer.strips:
                    for cb in getattr(st, 'channelbags', []):
                        paths += [f.data_path for f in cb.fcurves]
    return paths


def geometry_time_reasons(ob):
    '''Why this object's evaluated geometry can change with time (structure — read, not guessed).'''
    why = []
    for p in _anim_paths(ob):
        if p.startswith('modifiers['):
            why.append('키프레임/드라이버: ' + p)
    data = getattr(ob, 'data', None) if ob.type in ('MESH', 'CURVE', 'CURVES', 'SURFACE', 'META', 'FONT', 'POINTCLOUD', 'VOLUME', 'GREASEPENCIL') else None
    if data is not None:
        if any(True for _ in _anim_paths(data)):
            why.append('메시 자료 애니메이션')
        sk = getattr(data, 'shape_keys', None)
        if sk is not None and _anim_paths(sk):
            why.append('셰이프 키 애니메이션')
    for m in getattr(ob, 'modifiers', []):
        if m.type in ('WAVE', 'OCEAN', 'BUILD', 'EXPLODE', 'CLOTH', 'SOFT_BODY', 'FLUID', 'DYNAMIC_PAINT', 'MESH_CACHE', 'MESH_SEQUENCE_CACHE', 'PARTICLE_SYSTEM'):
            why.append('시간 모디파이어: ' + m.name)
        if m.type == 'NODES' and m.node_group is not None and _tree_uses_time(m.node_group, set()):
            why.append('GN 장면 시간: ' + m.name)
    return why


def _tree_uses_time(tree, seen):
    if tree.name in seen:
        return False
    seen.add(tree.name)
    for n in tree.nodes:
        if n.bl_idname in ('GeometryNodeInputSceneTime', 'GeometryNodeSimulationInput', 'GeometryNodeSimulationOutput'):
            return True
        if n.bl_idname == 'GeometryNodeGroup' and n.node_tree is not None and _tree_uses_time(n.node_tree, seen):
            return True
    if _anim_paths(tree):
        return True
    return False


def tracks(scene, frames, step=1, max_samples=20000):
    '''Sample real evaluated values per frame. Returns (fps, [RtTrack]). Only values that change inside the range become tracks
    (a value that stays the same is already in evaluate). Geometry modifiers are switched off in the viewport while sampling
    (transforms, lights, materials and world do not depend on them — checked: no constraint/driver targets an object with modifiers)
    and switched back on; the scene is unchanged after (frame restored too).'''
    a, b = frames
    n = (b - a) // step + 1
    if n > max_samples:
        raise ValueError('frames: 표본이 너무 많음(%d > %d) — 구간을 나누거나 step을 키움' % (n, max_samples))
    fps = float(scene.render.fps) / float(scene.render.fps_base or 1.0)
    keep_frame = int(scene.frame_current)
    objs = [o for o in scene.objects]
    xf_objs = [o for o in objs if o.type in ('MESH', 'LIGHT', 'CAMERA', 'EMPTY', 'CURVE', 'CURVES', 'FONT', 'VOLUME', 'POINTCLOUD')]
    mats = []
    for o in objs:
        for sl in getattr(o, 'material_slots', []):
            m = sl.material
            if m is not None and m not in mats:
                mats.append(m)
    anim_mats = [m for m in mats if _anim_paths(m) or (m.node_tree is not None and _anim_paths(m.node_tree))]
    w = scene.world
    anim_world = w is not None and (bool(_anim_paths(w)) or (w.node_tree is not None and bool(_anim_paths(w.node_tree))))
    # geometry objects: switch their modifiers off while sampling unless something depends on them
    targets = set()
    for o in objs:
        for c in getattr(o, 'constraints', []):
            t = getattr(c, 'target', None)
            if t is not None:
                targets.add(t.name)
        ad = o.animation_data
        for d in (ad.drivers if ad is not None else []):
            for v in d.driver.variables:
                for t in v.targets:
                    if t.id is not None:
                        targets.add(t.id.name)
    switched = []
    for o in objs:
        if o.name in targets or o.parent is not None and any(c.parent is o for c in objs):
            continue
        if any(ch.parent is o for ch in objs):
            continue  # a parent's geometry never moves its child, but keep it simple: leave parents alone
        for m in getattr(o, 'modifiers', []):
            if m.show_viewport:
                switched.append(m)
    # raw animated node values (material / light / world node trees): the exact Blender value per frame, so a real-time shader that
    # re-implements a procedural node can follow it (e.g. Tidewell 'Brine Flow' → Noise W, light 'Caustic 1' Voronoi W)
    raw = []
    for idb, kind, name in [(m.node_tree, 'material', m.name) for m in mats if m.node_tree is not None] + \
            [(o.data.node_tree, 'light', o.name) for o in objs if o.type == 'LIGHT' and getattr(o.data, 'node_tree', None) is not None] + \
            ([(w.node_tree, 'world', 'world')] if w is not None and w.node_tree is not None else []):
        for pth in sorted(set(_anim_paths(idb))):
            try:
                v = idb.path_resolve(pth)
            except Exception:  # noqa: BLE001
                continue
            if isinstance(v, (int, float)) or hasattr(v, '__len__'):
                raw.append((idb, kind, name, pth))
    # TIDE-SKILLS2-01: 물체 사용자 속성 키(조수정 Cavern['tw_salt_bloom'] 등 — 재질이 Attribute OBJECT로 읽음) → 'prop:<이름>' 트랙(값만 읽어 빠름)
    props = []
    for o in objs:
        for pth in sorted(set(_anim_paths(o))):
            if pth.startswith('["') and pth.endswith('"]'):
                props.append((o, pth[2:-2]))
    samples = {}

    def put(key, vals):
        samples.setdefault(key, []).append(vals)
    t0 = time.perf_counter()
    try:
        for m in switched:
            m.show_viewport = False
        for f in range(a, b + 1, step):
            scene.frame_set(f)
            dg = bpy.context.evaluated_depsgraph_get()
            for o in xf_objs:
                put((o.name, 'matrix'), _mat16(o.evaluated_get(dg).matrix_world))
                if o.type == 'LIGHT':
                    L = o.evaluated_get(dg).data
                    lt = light(o, dg)
                    put((o.name, 'energy'), [lt['energy']])
                    put((o.name, 'color'), lt['color'])
                    if L.type == 'SPOT':
                        put((o.name, 'spot'), [lt['spotSize'], lt['spotBlend']])
                if o.type == 'CAMERA':
                    cd = o.evaluated_get(dg).data
                    put((o.name, 'frame'), [_r(c) for v in cd.view_frame(scene=scene) for c in v])
                    put((o.name, 'lens'), [_r(cd.lens)])
            for o, nm_ in props:
                v = o.get(nm_)
                if isinstance(v, (int, float)):
                    put((o.name, 'prop:' + nm_), [_r(float(v))])
            for m in anim_mats:
                rt = material_cached(m)  # 키 값이 같은 프레임은 앞 답(TIDE-SKILLS-01)
                for field, val in _flat_material(rt):
                    put(('material:%s' % m.name, field), val)
            for idb, kind, name, pth in raw:
                v = idb.path_resolve(pth)
                put(('%s:%s' % (kind, name), 'node:' + pth), [_r(x) for x in v] if hasattr(v, '__len__') else [_r(v)])
            if anim_world:
                wv = world(scene, dg)
                for field, val in _flat_world(wv):
                    put(('world', field), val)
    finally:
        for m in switched:
            m.show_viewport = True
        if int(scene.frame_current) != keep_frame:
            scene.frame_set(keep_frame)
        bpy.context.evaluated_depsgraph_get().update()
    out = []
    for (target, field), rows in samples.items():
        if all(r == rows[0] for r in rows):
            continue  # constant over the range — the evaluate reply already carries it
        if target.startswith('light:'):
            tgt, path = target[len('light:'):], field
        elif target == 'world:world':
            tgt, path = 'world', 'world:%s' % field
        elif target.startswith('material:'):
            tgt, path = target[len('material:'):], 'material:%s:%s' % (target[len('material:'):], field)
        elif target == 'world':
            tgt, path = 'world', 'world:%s' % field
        else:
            tgt, path = target, field
        flat = [x for r in rows for x in r]
        out.append({'target': tgt, 'path': path, 'frames': [a, b], 'step': step, 'size': len(rows[0]), 'values': flat})
    for o in objs:
        why = geometry_time_reasons(o)
        if why:
            out.append({'target': o.name, 'path': 'geometry', 'frames': [a, b], 'values': [], 'why': why})
    return fps, out, round((time.perf_counter() - t0) * 1000, 1)


_MAT_FIELDS = ('baseColor', 'metallic', 'roughness', 'ior', 'transmission', 'dispersion', 'emission', 'emissionStrength', 'alpha', 'subsurface')


def _flat_material(rt):
    for k in _MAT_FIELDS:
        if k in rt:
            v = rt[k]
            yield k, (list(v) if isinstance(v, list) else [v])
    vol = rt.get('volume')
    if vol:
        yield 'volume.density', [vol['density']]
        yield 'volume.color', list(vol['color'])
        yield 'volume.anisotropy', [vol['anisotropy']]
        if 'absorption' in vol:
            yield 'volume.absorption', list(vol['absorption'])


def _flat_world(wv):
    yield 'color', list(wv['color'])
    yield 'strength', [wv['strength']]
    fog = wv.get('fog')
    if fog:
        yield 'fog.density', [fog['density']]
        yield 'fog.color', list(fog['color'])
        yield 'fog.anisotropy', [fog['anisotropy']]
    for fv in wv.get('fogVolumes', []):
        yield 'fogVolume:%s.density' % fv['object'], [fv['density']]


# ---------------------------------------------------------------- bake (procedural textures → images)
BAKE_CHANNELS = ('baseColor', 'roughness', 'normal')


def _tree_hash(tree, h, seen):
    if tree is None or tree.name in seen:
        return
    seen.add(tree.name)
    for n in sorted(tree.nodes, key=lambda x: x.name):
        h.update(('N|%s|%s|%d' % (n.name, n.bl_idname, int(n.mute))).encode('utf-8'))
        for p in n.bl_rna.properties:
            if p.is_readonly or p.identifier in ('name', 'label', 'location', 'width', 'height', 'select', 'show_options', 'show_preview', 'hide', 'show_texture', 'color', 'use_custom_color', 'location_absolute', 'warning_propagation'):
                continue
            if p.type in ('BOOLEAN', 'INT', 'FLOAT', 'ENUM', 'STRING'):
                try:
                    v = getattr(n, p.identifier)
                    v = list(v) if hasattr(v, '__len__') and not isinstance(v, str) else v
                    h.update(('%s=%r|' % (p.identifier, v)).encode('utf-8'))
                except Exception:  # noqa: BLE001
                    pass
        for s in list(n.inputs):
            v = getattr(s, 'default_value', None)
            try:
                v = [round(float(x), 7) for x in v] if hasattr(v, '__len__') and not isinstance(v, str) else (round(float(v), 7) if isinstance(v, (int, float)) else repr(v))
            except Exception:  # noqa: BLE001
                v = repr(v)
            h.update(('I|%s|%r|%d|' % (s.identifier, v, int(s.is_linked))).encode('utf-8'))
        for s in list(n.outputs):
            v = getattr(s, 'default_value', None)
            if isinstance(v, (int, float)):
                h.update(('O|%s|%r|' % (s.identifier, round(float(v), 7))).encode('utf-8'))
        ramp = getattr(n, 'color_ramp', None)
        if ramp is not None:
            h.update(repr([(round(e.position, 6), [round(c, 6) for c in e.color]) for e in ramp.elements] + [ramp.interpolation]).encode('utf-8'))
        img = getattr(n, 'image', None)
        if img is not None:
            h.update(('IMG|%s|%s|' % (img.name, img.filepath)).encode('utf-8'))
        sub = getattr(n, 'node_tree', None)
        if sub is not None:
            _tree_hash(sub, h, seen)
    for ln in tree.links:
        h.update(('L|%s.%s>%s.%s|%d' % (ln.from_node.name, ln.from_socket.identifier, ln.to_node.name, ln.to_socket.identifier, int(getattr(ln, 'is_muted', False)))).encode('utf-8'))


def material_hash(mat):
    h = hashlib.sha1(b'rt-mat-1|')
    h.update(mat.name.encode('utf-8'))
    _tree_hash(mat.node_tree, h, set())
    return h.hexdigest()


def bake_key(obj_name, mesh_fp, mats, settings):
    h = hashlib.sha1(b'rt-bake-2|')  # 굽는 방법이 바뀌면 숫자를 올림(옛 그림을 다시 쓰지 않게)
    h.update(json.dumps({'object': obj_name, 'mesh': mesh_fp, 'materials': [material_hash(m) if m is not None else None for m in mats], 'settings': settings,
                         'blender': bpy.app.version_string}, sort_keys=True).encode('utf-8'))
    return h.hexdigest()[:20]


def _safe(name):
    return ''.join(ch if ch.isalnum() or ch in '-_' else '_' for ch in name)[:40] or 'obj'


def build_temp_mesh(host, dg):
    '''A temporary mesh object that is a copy of the host's evaluated geometry (all its instances realised, in the host's object
    space, attributes kept) with copies of its materials. Returns (temp object, list of original materials by slot).'''
    import bmesh
    import mathutils
    host_ob = bpy.data.objects[host]
    inv = host_ob.evaluated_get(dg).matrix_world.inverted_safe()
    bm = bmesh.new()
    mats, matpos = [], {}
    for inst in dg.object_instances:
        ob = inst.object
        name = inst.parent.original.name if inst.is_instance and inst.parent is not None else ob.original.name
        if name != host or ob.type != 'MESH' and not (inst.is_instance and ob.type in ('MESH', 'CURVE', 'CURVES')):
            continue
        try:
            me = ob.to_mesh(preserve_all_data_layers=True, depsgraph=dg)
        except TypeError:
            me = ob.to_mesh()
        if me is None:
            continue
        try:
            part = me.copy()
        finally:
            ob.to_mesh_clear()
        try:
            part.transform(inv @ inst.matrix_world)
            names = [m for m in part.materials]
            remap = []
            for m in names:
                key = m.name if m is not None else None
                if key not in matpos:
                    matpos[key] = len(mats); mats.append(m)
                remap.append(matpos[key])
            if remap and any(i != r for i, r in enumerate(remap)):
                for p in part.polygons:
                    p.material_index = remap[min(p.material_index, len(remap) - 1)]
            elif not remap:
                if None not in matpos:
                    matpos[None] = len(mats); mats.append(None)
                for p in part.polygons:
                    p.material_index = matpos[None]
            bm.from_mesh(part)
        finally:
            bpy.data.meshes.remove(part)
    me = bpy.data.meshes.new('CW_RtBake')
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m.copy() if m is not None else None)
    ob = bpy.data.objects.new('CW_RtBake', me)
    ob.matrix_world = host_ob.evaluated_get(dg).matrix_world.copy()
    bpy.context.scene.collection.objects.link(ob)
    return ob, mats


_BSDF_COLOR = {'ShaderNodeBsdfPrincipled': 'Base Color', 'ShaderNodeBsdfGlass': 'Color', 'ShaderNodeBsdfRefraction': 'Color', 'ShaderNodeBsdfDiffuse': 'Color',
               'ShaderNodeBsdfGlossy': 'Color', 'ShaderNodeBsdfAnisotropic': 'Color', 'ShaderNodeBsdfTranslucent': 'Color', 'ShaderNodeSubsurfaceScattering': 'Color',
               'ShaderNodeBsdfSheen': 'Color', 'ShaderNodeBsdfToon': 'Color', 'ShaderNodeBsdfHair': 'Color', 'ShaderNodeBsdfMetallic': 'Base Color'}


def _base_as_emission(mat):
    '''On a material COPY: every BSDF becomes an Emission of its own base colour (Mix/Add shader structure kept, so mix masks stay),
    other surface emitters become black — an EMIT bake then gives the albedo even for glass/transmission (a diffuse-colour bake gives 0 there).'''
    nt = mat.node_tree
    for n in list(nt.nodes):
        key = _BSDF_COLOR.get(n.bl_idname)
        if key is None and n.bl_idname not in ('ShaderNodeEmission', 'ShaderNodeBsdfTransparent', 'ShaderNodeHoldout'):
            continue
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Strength'].default_value = 1.0
        src = n.inputs.get(key) if key else None
        if src is not None and src.is_linked:
            nt.links.new(src.links[0].from_socket, em.inputs['Color'])
        elif src is not None and hasattr(src, 'default_value'):
            v = src.default_value
            em.inputs['Color'].default_value = (v[0], v[1], v[2], 1.0)
        else:
            em.inputs['Color'].default_value = (0.0, 0.0, 0.0, 1.0)
        out = n.outputs[0] if n.outputs else None
        if out is None:
            continue
        for ln in list(out.links):
            nt.links.new(em.outputs[0], ln.to_socket)


def smart_uv(ob):
    '''Smart UV projection on the temporary object (its own mesh — the user's mesh is never touched).'''
    vl = bpy.context.view_layer
    keep_active = vl.objects.active
    keep_sel = [o for o in vl.objects if o.select_get()]
    for o in keep_sel:
        o.select_set(False)
    vl.objects.active = ob
    ob.select_set(True)
    try:
        if not ob.data.uv_layers:
            ob.data.uv_layers.new(name='CW_RtUV')
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
    finally:
        ob.select_set(False)
        for o in keep_sel:
            try:
                o.select_set(True)
            except Exception:  # noqa: BLE001
                pass
        vl.objects.active = keep_active


def baked_mesh(ob):
    '''Mesh with UVs for the app: corners welded by (vertex, uv) — positions/normals in world space like evaluate, uv per vertex.'''
    me = ob.data
    me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    mw = ob.matrix_world
    nm = mw.to_3x3().inverted_safe().transposed()
    key, pos, nor, uvs, idx = {}, [], [], [], []
    try:
        me.calc_normals_split()
    except Exception:  # noqa: BLE001 - 4.1+: corner normals are always there
        pass
    cn = getattr(me, 'corner_normals', None)
    smooth = [p.use_smooth for p in me.polygons]
    for t in me.loop_triangles:
        for k in range(3):
            li, vi = t.loops[k], t.vertices[k]
            u = uv[li].uv
            n = (cn[li].vector if cn is not None else me.loops[li].normal) if smooth[t.polygon_index] else t.normal
            kk = (vi, round(u.x, 6), round(u.y, 6), round(n.x, 3), round(n.y, 3), round(n.z, 3))
            j = key.get(kk)
            if j is None:
                j = key[kk] = len(pos) // 3
                w = mw @ me.vertices[vi].co
                pos.extend((round(w.x, 5), round(w.y, 5), round(w.z, 5)))
                wn = nm @ n
                wn.normalize()
                nor.extend((round(wn.x, 4), round(wn.y, 4), round(wn.z, 4)))
                uvs.extend((round(u.x, 6), round(u.y, 6)))
            idx.append(j)
    fm = None
    if len(me.materials) > 1:
        fm = bytes(min(255, me.polygons[t.polygon_index].material_index) for t in me.loop_triangles)
    return {'positions': pos, 'normals': nor, 'uvs': uvs, 'indices': idx, **({'faceMaterial': b64(fm)} if fm is not None else {})}


def bake(scene, host, out_dir, size=1024, samples=4, channels=BAKE_CHANNELS, mesh_fp='', gpu=None, want_mesh=True):
    '''Bake the host object's materials (all slots into one atlas per channel) with Cycles onto a temporary copy. Returns a dict for the reply.
    Files: <out_dir>/bake-<key>-<channel>.png and bake-<key>-mesh.json (the UV mesh, so a reuse needs no Blender work).'''
    dg = bpy.context.evaluated_depsgraph_get()
    host_ob = bpy.data.objects.get(host)
    if host_ob is None:
        raise KeyError(host)
    mats = [sl.material for sl in host_ob.material_slots]
    settings = {'size': size, 'samples': samples, 'channels': list(channels), 'uv': 'smart-66'}
    key = bake_key(host, mesh_fp, mats, settings)
    base = os.path.join(out_dir, 'bake-%s-%s' % (_safe(host), key))
    files = {c: base + '-%s.png' % c for c in channels}
    mesh_file = base + '-mesh.json'
    if all(os.path.isfile(p) for p in files.values()) and os.path.isfile(mesh_file):
        return {'object': host, 'key': key, 'reused': True, 'maps': files, 'mesh': mesh_file, 'ms': 0.0}
    os.makedirs(out_dir, exist_ok=True)
    t0 = time.perf_counter()
    r = scene.render
    keep = {'engine': r.engine, 'device': scene.cycles.device, 'samples': scene.cycles.samples, 'denoise': scene.cycles.use_denoising,
            'use_adaptive': getattr(scene.cycles, 'use_adaptive_sampling', None)}
    bk = scene.render.bake
    keep_bake = {k: getattr(bk, k) for k in ('margin', 'use_clear', 'normal_space', 'use_selected_to_active', 'target', 'use_pass_direct', 'use_pass_indirect', 'use_pass_color')}
    ob, orig_mats = build_temp_mesh(host, dg)
    imgs, made_nodes = {}, []
    vl = bpy.context.view_layer
    keep_active, keep_sel = vl.objects.active, [o for o in vl.objects if o.select_get()]
    try:
        smart_uv(ob)
        r.engine = 'CYCLES'
        scene.cycles.device = 'GPU' if gpu else 'CPU'
        scene.cycles.samples = samples
        scene.cycles.use_denoising = False
        bk.margin = max(2, size // 128)
        bk.use_clear = True
        bk.use_selected_to_active = False
        bk.target = 'IMAGE_TEXTURES'
        for o in keep_sel:
            o.select_set(False)
        vl.objects.active = ob
        ob.select_set(True)
        for ch in sorted(channels, key=lambda c: c == 'baseColor'):  # baseColor last: it rewires the material copies
            img = bpy.data.images.new('CW_RtBake_%s' % ch, size, size, alpha=False, float_buffer=False, is_data=(ch != 'baseColor'))
            if ch != 'baseColor':
                img.colorspace_settings.name = 'Non-Color'
            imgs[ch] = img
            for m in ob.data.materials:
                if m is None or m.node_tree is None:
                    continue
                nd = m.node_tree.nodes.new('ShaderNodeTexImage')
                nd.image = img
                m.node_tree.nodes.active = nd
                made_nodes.append((m, nd))
            if ch == 'baseColor':
                for m in ob.data.materials:  # the copies only
                    if m is not None and m.node_tree is not None:
                        _base_as_emission(m)
                bpy.ops.object.bake(type='EMIT', margin=bk.margin, use_clear=True)
            elif ch == 'roughness':
                bpy.ops.object.bake(type='ROUGHNESS', margin=bk.margin, use_clear=True)
            elif ch == 'normal':
                bk.normal_space = 'OBJECT'
                bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', margin=bk.margin, use_clear=True)
            img.filepath_raw = files[ch]
            img.file_format = 'PNG'
            img.save()
            for m, nd in made_nodes:
                m.node_tree.nodes.remove(nd)
            made_nodes = []
        mesh = baked_mesh(ob) if want_mesh else None
        if mesh is not None:
            tmp = mesh_file + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as fh:
                json.dump(mesh, fh, separators=(',', ':'))
            os.replace(tmp, mesh_file)
    finally:
        for m, nd in made_nodes:
            try:
                m.node_tree.nodes.remove(nd)
            except Exception:  # noqa: BLE001
                pass
        for img in imgs.values():
            bpy.data.images.remove(img)
        me = ob.data
        copies = [m for m in me.materials if m is not None]
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(me)
        for m in copies:
            bpy.data.materials.remove(m)
        try:
            r.engine = keep['engine']
            scene.cycles.device = keep['device']
            scene.cycles.samples = keep['samples']
            scene.cycles.use_denoising = keep['denoise']
        except Exception:  # noqa: BLE001
            pass
        for k, v in keep_bake.items():
            try:
                setattr(bk, k, v)
            except Exception:  # noqa: BLE001
                pass
        for o in vl.objects:
            if o.select_get():
                o.select_set(False)
        for o in keep_sel:
            try:
                o.select_set(True)
            except Exception:  # noqa: BLE001
                pass
        vl.objects.active = keep_active
    return {'object': host, 'key': key, 'reused': False, 'maps': files, 'mesh': mesh_file, 'ms': round((time.perf_counter() - t0) * 1000, 1),
            'materials': [m.name if m is not None else None for m in orig_mats], 'device': 'GPU' if gpu else 'CPU'}
