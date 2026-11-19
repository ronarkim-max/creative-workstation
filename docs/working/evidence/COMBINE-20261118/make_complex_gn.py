# SPDX-License-Identifier: GPL-3.0-or-later
'''COMBINE-20261118 (ISOLATE-01) — 새로 만든 **복잡한** Blender Geometry Nodes 프로젝트(노드 100개 안팎)와 **지을 때 적은 정답**.

  python3 make_complex_gn.py <작업 폴더(비어 있음)> <answers.json>

한 그룹 안에 결과 여러 개(결과 k = 격자 k를 x = 10k 자리에 놓고 계산한 값만큼 Z로 들어 올림) · 결과끼리 노드를 나눠 씀 ·
결과 하나는 Scene Time을 씀 · 어떤 결과에도 닿지 않는 수학 사슬(방해) · 장식 물체(노이즈로 흔드는 구 — 값 소켓이 아닌 필드 노드).
결과 k에 **만 쓰이는 노드**는 Frame "원리 k · 이름"에 넣는다(사람이 원리를 이름으로 고를 때 쓰는 자리).
정답 = 결과마다 그 값에 실제로 닿는 수학 노드·입력·시간(지을 때 인자를 적어 두고 거슬러 셈 — 앱의 잘라내기 코드와 따로 짠 것).
사용자 파일을 읽지 않는다. 덮어쓰지 않는다.'''
import json
import os
import random
import sys

import bpy

NAMES = ['흔들림', '나선', '숨쉬기', '물결', '계단', '되튐', '당김', '엇박']
RULE_OPS1 = ['SINE', 'COSINE', 'ABSOLUTE']
RULE_OPS2 = ['ADD', 'SUBTRACT', 'MULTIPLY', 'MINIMUM', 'MAXIMUM']
MORE1 = ['TANH']


def build(path, seed, results, inputs, distract):
    rng = random.Random(seed)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    name = os.path.splitext(os.path.basename(path))[0]
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    tree = bpy.data.node_groups.new('G_' + name, 'GeometryNodeTree')
    tree.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    tree.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    for q in inputs:
        s = tree.interface.new_socket(q, in_out='INPUT', socket_type='NodeSocketFloat')
        s.default_value, s.min_value, s.max_value = 0.0, -1e6, 1e6
    gi = tree.nodes.new('NodeGroupInput'); gi.name = 'In'
    go = tree.nodes.new('NodeGroupOutput'); go.name = 'Out'
    join = tree.nodes.new('GeometryNodeJoinGeometry'); join.name = 'Join'
    tree.links.new(join.outputs[0], go.inputs[0])
    st = tree.nodes.new('GeometryNodeInputSceneTime'); st.name = 'Time'
    made = {}   # node name -> {'args': [...], 'op': op}
    pool = []   # math nodes made so far (sharable)

    def in_sock(q):
        return gi.outputs[1 + inputs.index(q)]  # 0 = Geometry

    def plug(arg, sock):
        kind, v = arg
        if kind == 'num':
            sock.default_value = v
        elif kind == 'in':
            tree.links.new(in_sock(v), sock)
        elif kind == 'time':
            tree.links.new(st.outputs['Seconds'], sock)
        else:
            tree.links.new(tree.nodes[v].outputs[0], sock)

    def math(nm, op, args, clamp=False, frame=None):
        m = tree.nodes.new('ShaderNodeMath')
        m.name, m.operation, m.use_clamp = nm, op, clamp
        # the unused 3rd socket keeps a value; record what every socket holds
        full = list(args) + [('num', 0.5)] * (3 - len(args))
        for i, a in enumerate(full):
            plug(a, m.inputs[i])
        if frame is not None:
            m.parent = frame
        made[nm] = {'op': op, 'args': full[:3], 'clamp': clamp}
        return nm

    def const(lo=-1.5, hi=1.5):
        return ('num', round(rng.uniform(lo, hi), 3))

    def chain(prefix, steps, rule_only, may_share, use_time, frame):
        own = []
        first = rng.choice(inputs) if not rule_only else 'x'
        cur = ('in', first)
        if may_share and pool and rng.random() < 0.5:
            cur = ('ref', rng.choice(pool))
        t_at = rng.randrange(1, steps) if use_time else -1
        for i in range(steps):
            r = rng.random()
            other = const()
            if not rule_only and may_share and rng.random() < 0.3:
                other = ('ref', rng.choice(pool)) if pool and rng.random() < 0.6 else ('in', rng.choice(inputs))
            if i == t_at:
                other = ('time', 'seconds')
            if r < 0.3 and i != t_at:
                op = rng.choice(RULE_OPS1 + ([] if rule_only else MORE1)); args = [cur]
            elif r < 0.45 and not rule_only:
                op = 'MULTIPLY_ADD'; args = [cur, const(-1, 1), other]
            else:
                op = rng.choice(RULE_OPS2); args = [cur, other] if rng.random() < 0.7 else [other, cur]
            nm = math('%s_%d' % (prefix, i), op, args, clamp=(not rule_only and rng.random() < 0.12), frame=frame)
            own.append(nm)
            cur = ('ref', nm)
        return cur[1], own

    answers = []
    for k in range(results):
        fr = tree.nodes.new('NodeFrame'); fr.name = 'Frame_%d' % k; fr.label = '원리 %d · %s' % (k, NAMES[k % len(NAMES)])
        rule_only = k == 0
        end, own = chain('M%d' % k, rng.randint(5, 10), rule_only, may_share=not rule_only, use_time=(k == 2), frame=fr)
        lift = tree.nodes.new('ShaderNodeCombineXYZ'); lift.name = 'Lift_%d' % k
        tree.links.new(tree.nodes[end].outputs[0], lift.inputs['Z'])
        grid = tree.nodes.new('GeometryNodeMeshGrid'); grid.name = 'Grid_%d' % k
        grid.inputs['Vertices X'].default_value = 2
        grid.inputs['Vertices Y'].default_value = 2
        tr = tree.nodes.new('GeometryNodeTransform'); tr.name = 'Place_%d' % k
        tr.inputs['Translation'].default_value = (10.0 * k, 0.0, 0.0)
        sp = tree.nodes.new('GeometryNodeSetPosition'); sp.name = 'Raise_%d' % k
        tree.links.new(grid.outputs['Mesh'], tr.inputs['Geometry'])
        tree.links.new(tr.outputs['Geometry'], sp.inputs['Geometry'])
        tree.links.new(lift.outputs['Vector'], sp.inputs['Offset'])
        tree.links.new(sp.outputs['Geometry'], join.inputs[0])
        pool.extend(own)
        answers.append({'k': k, 'lift': lift.name, 'end': end, 'frame': fr.label, 'own': own})
    # 방해: 어느 결과에도 닿지 않는 사슬 — 앞의 노드를 읽기만 함(위로는 이어짐, 결과로는 안 감)
    dead = []
    for d in range(distract):
        end, own = chain('D%d' % d, rng.randint(4, 8), False, True, False, None)
        dead.extend(own)
    # 장식: 노이즈로 흔든 구(필드 노드) — 마지막 방해 사슬 값이 세기를 정함. 값 결과가 아님
    ico = tree.nodes.new('GeometryNodeMeshIcoSphere'); ico.name = 'Decor'
    ico.inputs['Subdivisions'].default_value = 2
    trd = tree.nodes.new('GeometryNodeTransform'); trd.name = 'DecorPlace'; trd.inputs['Translation'].default_value = (-20.0, 0.0, 0.0)
    pos = tree.nodes.new('GeometryNodeInputPosition'); pos.name = 'DecorPos'
    noise = tree.nodes.new('ShaderNodeTexNoise'); noise.name = 'DecorNoise'
    vm = tree.nodes.new('ShaderNodeVectorMath'); vm.name = 'DecorScale'; vm.operation = 'SCALE'
    spd = tree.nodes.new('GeometryNodeSetPosition'); spd.name = 'DecorShake'
    tree.links.new(pos.outputs[0], noise.inputs['Vector'])
    tree.links.new(noise.outputs['Color'], vm.inputs[0])
    if dead:
        tree.links.new(tree.nodes[dead[-1]].outputs[0], vm.inputs['Scale'])
    tree.links.new(ico.outputs['Mesh'], trd.inputs['Geometry'])
    tree.links.new(trd.outputs['Geometry'], spd.inputs['Geometry'])
    tree.links.new(vm.outputs['Vector'], spd.inputs['Offset'])
    tree.links.new(spd.outputs['Geometry'], join.inputs[0])
    obj.modifiers.new('GeometryNodes', 'NODES').node_group = tree

    # 정답: 끝 노드에서 기록한 인자를 거슬러(앱 코드와 따로)
    for a in answers:
        seen, ins, tm, q = set(), set(), False, [a['end']]
        while q:
            nm = q.pop()
            if nm in seen:
                continue
            seen.add(nm)
            for kind, v in made[nm]['args']:
                if kind == 'ref':
                    q.append(v)
                elif kind == 'in':
                    ins.add(v)
                elif kind == 'time':
                    tm = True
        a['nodes'] = sorted(seen)
        a['inputs'] = sorted(ins)
        a['time'] = tm
        a['shared'] = sorted(seen - set(a['own']))
        a['ruleOnly'] = a['k'] == 0
    if os.path.exists(path):
        raise SystemExit('refusing to overwrite: %s' % path)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(path), check_existing=False, compress=False)
    return {'file': os.path.basename(path), 'group': tree.name, 'object': obj.name, 'inputs': inputs, 'nodeCount': len(tree.nodes),
            'mathNodes': len(made), 'deadNodes': dead, 'results': answers}


PROJECTS = [
    ('GnTangle', 11, 6, ['x', 'speed', 'depth'], 4),
    ('GnLattice', 23, 7, ['x', 'phase', 'gain', 'tilt'], 5),
    ('GnOrchard', 37, 8, ['x', 'wind', 'growth'], 6),
]

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(argv) != 2:
        raise SystemExit('usage: make_complex_gn.py <dir> <answers.json>')
    out = []
    for nm, seed, res, ins, dis in PROJECTS:
        out.append(build(os.path.join(argv[0], nm + '.blend'), seed, res, ins, dis))
    with open(argv[1], 'w', encoding='utf-8') as f:
        json.dump({'blender': bpy.app.version_string, 'note': '정답은 지을 때 적은 인자를 거슬러 센 것(앱의 잘라내기 코드와 따로) — 개발 에이전트가 만든 시험 프로젝트', 'projects': out}, f, ensure_ascii=False, indent=1)
    print('CW_COMPLEX ok', sum(p['nodeCount'] for p in out))
