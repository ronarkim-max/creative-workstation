import type { GnGroup, GnNode } from './blend-sidecar.ts'
import { exprParsed } from '../model/expr.ts'

const ops = new Map<string, [number, (...a: string[]) => string]>([
  ['ADD', [2, (a,b) => `(${a} + ${b})`]], ['SUBTRACT', [2, (a,b) => `(${a} - ${b})`]],
  ['MULTIPLY', [2, (a,b) => `(${a} * ${b})`]], ['MULTIPLY_ADD', [3, (a,b,c) => `((${a} * ${b}) + ${c})`]],
  ['SINE', [1, a => `sin(${a})`]], ['COSINE', [1, a => `cos(${a})`]],
  ['ABSOLUTE', [1, a => `abs(${a})`]], ['MINIMUM', [2, (a,b) => `min(${a}, ${b})`]], ['MAXIMUM', [2, (a,b) => `max(${a}, ${b})`]],
])

/** A single scalar input may fan out. Reject implicit type conversions and unsupported ancestors. */
export function gnRule(group: GnGroup, end: GnNode): { source: string; input: string; steps: string[] } | null {
  let input = '', inputPort: number | undefined, visits = 0
  const steps = new Set<string>()
  function visit(node: GnNode, port: number): string | null {
    const output = node.outputs.find(s => s.index === port)
    if (!output || output.type !== 'VALUE' || ++visits > 48) return null
    if (node.type === 'NodeGroupInput') {
      if (inputPort !== undefined && inputPort !== output.index) return null
      inputPort = output.index
      input = output.name
      return 'x'
    }
    const op = node.type === 'ShaderNodeMath' && ops.get(node.operation ?? '')
    if (!op || port !== 0) return null
    const args: string[] = []
    for (let i = 0; i < op[0]; i++) {
      const socket = node.inputs.find(s => s.index === i)
      if (!socket || socket.type !== 'VALUE') return null
      const incoming = group.links.filter(l => l.to.node === node.name && l.to.index === i)
      if (!incoming.length && !socket.linked && typeof socket.value === 'number' && Number.isFinite(socket.value)) args.push(String(socket.value))
      else {
        const edge = incoming[0], from = group.nodes.find(n => n.name === edge?.from.node)
        if (incoming.length !== 1 || !from) return null
        const s = visit(from, edge!.from.index)
        if (s === null) return null
        args.push(s)
      }
    }
    steps.add(node.name)
    const value = op[1](...args)
    return node.clamped ? `min(1, max(0, ${value}))` : value
  }
  const source = visit(end, 0)
  return source && input && exprParsed(source).ok ? { source, input, steps: [...steps] } : null
}
