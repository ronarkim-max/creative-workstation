# SPDX-License-Identifier: GPL-3.0-or-later
# 이 스크립트(Blender 안에서 bpy를 씀)만 GPL-3.0-or-later — docs/working/BLENDER_EMBED_LICENSE_20261117.md.
'''PHYS-TO-MAX-01 measurement scenes — builds NEW .blend files (never overwrites) whose physics lives in a Geometry Nodes
Simulation Zone (spring, fall + floor, pendulum, driven oscillator, two coupled masses, leaky integrator, value/reroute
variant) plus scenes the app must REFUSE (Cloth modifier, rigid body, per-point zone, vector state, random node).
Each scene is written by hand here with different node choices so the reader (app/src/loop/phys-to-max.ts) is not
tested against one builder's habits. The physics is hand-picked by the developer agent, not taken from a user's file.

  python3 phys_scenes.py <out_dir>        -> writes <out_dir>/<name>.blend for every scene, prints CW_PHYS_SCENES [names]
'''
import os
import sys

import bpy


class G:
    def __init__(self, name, fps=24, x_socket=False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.scene.frame_start, self.scene.frame_end = 1, 250
        self.scene.render.fps, self.scene.render.fps_base = fps, 1.0
        me = bpy.data.meshes.new(name)
        self.obj = bpy.data.objects.new(name, me)
        self.scene.collection.objects.link(self.obj)
        self.t = bpy.data.node_groups.new(name, 'GeometryNodeTree')
        self.t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
        if x_socket:
            s = self.t.interface.new_socket('x', in_out='INPUT', socket_type='NodeSocketFloat')
            s.default_value, s.min_value, s.max_value = 0.0, -1e6, 1e6
        self.N, self.L = self.t.nodes, self.t.links
        self.gi, self.go = self.N.new('NodeGroupInput'), self.N.new('NodeGroupOutput')

    def math(self, op, a=None, b=None, c=None, clamp=False, name=None):
        m = self.N.new('ShaderNodeMath')
        m.operation, m.use_clamp = op, clamp
        if name:
            m.name = name
        for s, v in zip(m.inputs, (a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                s.default_value = float(v)
            else:
                self.L.new(v, s)
        return m.outputs[0]

    def value(self, v, name=None):
        n = self.N.new('ShaderNodeValue')
        n.outputs[0].default_value = float(v)
        if name:
            n.name = name
        return n.outputs[0]

    def reroute(self, s):
        r = self.N.new('NodeReroute')
        self.L.new(s, r.inputs[0])
        return r.outputs[0]

    def zone(self, states, kinds=None):
        si, so = self.N.new('GeometryNodeSimulationInput'), self.N.new('GeometryNodeSimulationOutput')
        si.pair_with_output(so)
        for k, (nm, init) in enumerate(states):
            so.state_items.new((kinds or {}).get(nm, 'FLOAT'), nm)
            if init is not None:
                si.inputs[nm].default_value = init
        self.si, self.so = si, so
        return si, so

    def finish(self, z, geometry_through_zone=False):
        grid = self.N.new('GeometryNodeMeshGrid')
        for k, v in (('Size X', 1.0), ('Size Y', 1.0), ('Vertices X', 2), ('Vertices Y', 2)):
            grid.inputs[k].default_value = v
        geo = grid.outputs['Mesh']
        if geometry_through_zone:
            self.L.new(geo, self.si.inputs['Geometry'])
            self.L.new(self.si.outputs['Geometry'], self.so.inputs['Geometry'])
            geo = self.so.outputs['Geometry']
        sp, c = self.N.new('GeometryNodeSetPosition'), self.N.new('ShaderNodeCombineXYZ')
        self.L.new(z, c.inputs['Z'])
        self.L.new(geo, sp.inputs['Geometry'])
        self.L.new(c.outputs['Vector'], sp.inputs['Offset'])
        self.L.new(sp.outputs['Geometry'], self.go.inputs[0])
        mod = self.obj.modifiers.new('GeometryNodes', 'NODES')
        mod.node_group = self.t
        return self


def spring():
    # mass on a spring with damping, semi-implicit Euler with the zone's Delta Time
    g = G('spring')
    si, so = g.zone([('p', 1.0), ('v', 0.0)])
    dt = si.outputs['Delta Time']
    acc = g.math('SUBTRACT', g.math('MULTIPLY', si.outputs['p'], -9.0), g.math('MULTIPLY', si.outputs['v'], 0.4))
    v2 = g.math('ADD', si.outputs['v'], g.math('MULTIPLY', acc, dt))
    p2 = g.math('ADD', si.outputs['p'], g.math('MULTIPLY', v2, dt))
    g.L.new(v2, so.inputs['v'])
    g.L.new(p2, so.inputs['p'])
    return g.finish(so.outputs['p'], geometry_through_zone=True)


def fall():
    # ball falling under gravity with drag, floor at 0 (MAXIMUM) and a bounce-free stop; MULTIPLY_ADD nodes
    g = G('fall', fps=30)
    si, so = g.zone([('h', 2.0), ('v', 0.0)])
    dt = si.outputs['Delta Time']
    a = g.math('MULTIPLY_ADD', si.outputs['v'], -0.3, -9.81)          # a = -0.3 v - 9.81
    v2 = g.math('MULTIPLY_ADD', a, dt, si.outputs['v'])              # v + a dt
    h2 = g.math('MAXIMUM', g.math('MULTIPLY_ADD', v2, dt, si.outputs['h']), 0.0)
    g.L.new(v2, so.inputs['v'])
    g.L.new(h2, so.inputs['h'])
    return g.finish(so.outputs['h'])


def pendulum():
    # nonlinear pendulum: w' = w - (g/L) sin(theta) dt ; theta' = theta + w' dt ; height of the bob = -L cos(theta)
    g = G('pendulum')
    si, so = g.zone([('theta', 1.2), ('w', 0.0)])
    dt = si.outputs['Delta Time']
    gl = g.value(9.81 / 1.5, name='g over L')
    w2 = g.math('SUBTRACT', si.outputs['w'], g.math('MULTIPLY', g.math('MULTIPLY', gl, g.math('SINE', si.outputs['theta'])), dt))
    th2 = g.math('ADD', si.outputs['theta'], g.math('MULTIPLY', w2, dt))
    g.L.new(w2, so.inputs['w'])
    g.L.new(th2, so.inputs['theta'])
    return g.finish(g.math('MULTIPLY', g.math('COSINE', so.outputs['theta']), -1.5))


def driven():
    # driven damped oscillator: force = 2 sin(0.3 frame) + x (group input, the person gives it); fixed step 1/24 typed in
    g = G('driven', x_socket=True)
    si, so = g.zone([('p', 0.0), ('v', 0.0)])
    frame = g.N.new('GeometryNodeInputSceneTime').outputs['Frame']
    force = g.math('ADD', g.math('MULTIPLY', g.math('SINE', g.math('MULTIPLY', frame, 0.3)), 2.0), g.gi.outputs['x'])
    acc = g.math('SUBTRACT', g.math('SUBTRACT', force, g.math('MULTIPLY', si.outputs['p'], 4.0)), g.math('MULTIPLY', si.outputs['v'], 0.8))
    v2 = g.math('ADD', si.outputs['v'], g.math('DIVIDE', acc, 24.0))
    p2 = g.math('ADD', si.outputs['p'], g.math('DIVIDE', v2, 24.0))
    g.L.new(v2, so.inputs['v'])
    g.L.new(p2, so.inputs['p'])
    return g.finish(so.outputs['p'])


def coupled():
    # two masses on springs, coupled by a third spring (4 states); output = difference of positions
    g = G('coupled')
    si, so = g.zone([('a', 1.0), ('va', 0.0), ('b', 0.0), ('vb', 0.0)])
    dt = si.outputs['Delta Time']
    a, b = si.outputs['a'], si.outputs['b']
    stretch = g.math('SUBTRACT', b, a, name='stretch')
    fa = g.math('ADD', g.math('MULTIPLY', a, -6.0), g.math('MULTIPLY', stretch, 2.5))
    fb = g.math('SUBTRACT', g.math('MULTIPLY', b, -6.0), g.math('MULTIPLY', stretch, 2.5))
    va2 = g.math('ADD', si.outputs['va'], g.math('MULTIPLY', fa, dt))
    vb2 = g.math('ADD', si.outputs['vb'], g.math('MULTIPLY', fb, dt))
    g.L.new(va2, so.inputs['va'])
    g.L.new(vb2, so.inputs['vb'])
    g.L.new(g.math('ADD', a, g.math('MULTIPLY', va2, dt)), so.inputs['a'])
    g.L.new(g.math('ADD', b, g.math('MULTIPLY', vb2, dt)), so.inputs['b'])
    return g.finish(g.math('SUBTRACT', so.outputs['a'], so.outputs['b']))


def leaky():
    # leaky integrator charged by a pulse train, Math node clamp (0..1) on the state: y' = clamp(0.92 y + 0.2 (frame mod 12 < 1))
    g = G('leaky')
    si, so = g.zone([('y', None)])
    frame = g.N.new('GeometryNodeInputSceneTime').outputs['Frame']
    pulse = g.math('LESS_THAN', g.math('FLOORED_MODULO', frame, 12.0), 1.0)
    y2 = g.math('MULTIPLY_ADD', si.outputs['y'], 0.92, g.math('MULTIPLY', pulse, 0.2), clamp=True)
    g.L.new(y2, so.inputs['y'])
    return g.finish(so.outputs['y'])


def routed():
    # same spring relation as spring() but with Value nodes and reroutes and the zone input left at its default for v
    g = G('routed')
    si, so = g.zone([('p', 0.5), ('v', None)])
    dt = g.reroute(si.outputs['Delta Time'])
    k, c = g.value(-16.0, 'stiffness'), g.value(1.2, 'damping')
    acc = g.math('SUBTRACT', g.math('MULTIPLY', g.reroute(si.outputs['p']), k), g.math('MULTIPLY', si.outputs['v'], c))
    v2 = g.reroute(g.math('ADD', si.outputs['v'], g.math('MULTIPLY', acc, dt)))
    g.L.new(v2, so.inputs['v'])
    g.L.new(g.math('ADD', si.outputs['p'], g.math('MULTIPLY', v2, dt)), so.inputs['p'])
    return g.finish(g.reroute(so.outputs['p']))


# ---- scenes the reader must refuse ----

def cloth():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_plane_add(size=1)
    bpy.context.active_object.name = 'cloth'
    bpy.context.active_object.modifiers.new('Cloth', 'CLOTH')


def rigid():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_cube_add(size=1)
    bpy.context.active_object.name = 'rigid'
    bpy.ops.rigidbody.object_add()


def per_point():
    # points move by their own position (a field) inside the zone — not one signal
    g = G('per_point')
    si, so = g.zone([('t', 0.0)])
    g.L.new(g.math('ADD', si.outputs['t'], si.outputs['Delta Time']), so.inputs['t'])
    sp = g.N.new('GeometryNodeSetPosition')
    pos = g.N.new('GeometryNodeInputPosition').outputs[0]
    sc = g.N.new('ShaderNodeVectorMath')
    sc.operation = 'SCALE'
    g.L.new(pos, sc.inputs[0])
    sc.inputs['Scale'].default_value = 0.01
    g.L.new(si.outputs['Geometry'], sp.inputs['Geometry'])
    g.L.new(sc.outputs[0], sp.inputs['Offset'])
    g.L.new(sp.outputs[0], so.inputs['Geometry'])
    grid = g.N.new('GeometryNodeMeshGrid')
    g.L.new(grid.outputs['Mesh'], si.inputs['Geometry'])
    g.L.new(so.outputs['Geometry'], g.go.inputs[0])
    g.obj.modifiers.new('GeometryNodes', 'NODES').node_group = g.t


def vector_state():
    g = G('vector_state')
    si, so = g.zone([('vel', None)], kinds={'vel': 'VECTOR'})
    add = g.N.new('ShaderNodeVectorMath')
    add.operation = 'ADD'
    g.L.new(si.outputs['vel'], add.inputs[0])
    add.inputs[1].default_value = (0.0, 0.0, -0.1)
    g.L.new(add.outputs[0], so.inputs['vel'])
    sep = g.N.new('ShaderNodeSeparateXYZ')
    g.L.new(so.outputs['vel'], sep.inputs[0])
    g.finish(sep.outputs['Z'])


def random_kick():
    g = G('random_kick')
    si, so = g.zone([('p', 0.0)])
    rnd = g.N.new('FunctionNodeRandomValue')
    rnd.data_type = 'FLOAT'
    g.L.new(g.math('ADD', si.outputs['p'], rnd.outputs[0]), so.inputs['p'])
    g.finish(so.outputs['p'])


SCENES = [('spring', spring), ('fall', fall), ('pendulum', pendulum), ('driven', driven), ('coupled', coupled), ('leaky', leaky), ('routed', routed),
          ('cloth', cloth), ('rigid', rigid), ('per_point', per_point), ('vector_state', vector_state), ('random_kick', random_kick)]

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(argv) != 1:
        raise SystemExit('usage: phys_scenes.py <out_dir>')
    out = os.path.abspath(argv[0])
    os.makedirs(out, exist_ok=True)
    for name, fn in SCENES:
        path = os.path.join(out, name + '.blend')
        if os.path.exists(path):
            raise SystemExit('refusing to overwrite: %s' % path)
        fn()
        bpy.ops.wm.save_as_mainfile(filepath=path, check_existing=False, compress=False)
    print('CW_PHYS_SCENES ' + ','.join(n for n, _ in SCENES))
