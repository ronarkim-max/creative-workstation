/**
 * 작품 문서가 JSON 그대로 왕복하는지(jsonIssue — commands.ts에서 옮김) + PERF-GRAPH-01 '이미 검사한 문서' 기억.
 *
 * 전에는 거래마다(손잡이·노드를 끄는 한 걸음마다) 시작 문서 전체를 jsonIssue로 훑고 validateProject를 다시 돌렸다 — 바로 앞 거래가 이미
 * 같은 문서를 검사했는데도(1000노드 작품에서 거래 한 번 약 30~40 ms 중 절반 남짓). 이제:
 *  - checkState가 전체 검사를 통과시킨 문서가 **끝까지 얼어 있으면**(제자리 고침 불가) 기억한다.
 *  - 거래가 만든 새 문서(after)는 commit이 validateProject를 이미 돌린다. JSON 검사는 **바뀐 자리만**(immer patch 경로의 지금 값 + 그 위 그릇) 한다.
 *    시작 문서가 기억된 문서이고 바뀐 자리가 모두 통과하고 새 문서가 끝까지 얼어 있으면, 전체를 훑은 것과 같은 답이므로 기억한다.
 * 어느 조건이든 어긋나면 기억하지 않는다 → 다음 거래가 전처럼 전체를 검사(느려질 뿐 틀리지 않음).
 */
import type { Patch } from 'immer'

/** Keys that would hit prototype machinery (and that Immer refuses to patch). */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])


/**
 * Returns a description of the first value that would not survive a JSON round trip
 * unchanged (functions, class instances, Map/Set/Date, cycles, undefined, NaN/Infinity, -0,
 * holes, accessors, symbol or reserved keys), or undefined if `value` is plain JSON.
 */
export function jsonIssue(value: unknown, path: string, ancestors: Set<object> = new Set()): string | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return undefined
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return `${path} is a non-finite number`
    return Object.is(value, -0) ? `${path} is -0, which JSON cannot preserve` : undefined
  }
  if (typeof value !== 'object') return `${path} is a ${typeof value}, which is not JSON`
  if (ancestors.has(value)) return `${path} is part of a cycle`
  const isArray = Array.isArray(value)
  const proto: unknown = Object.getPrototypeOf(value)
  if (isArray ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) {
    return `${path} is not a plain object or array`
  }
  if (Object.getOwnPropertySymbols(value).length > 0) return `${path} has symbol keys`
  const names = Object.getOwnPropertyNames(value).filter((name) => !(isArray && name === 'length'))
  if (isArray && (names.length !== (value as unknown[]).length || names.some((name, i) => name !== String(i)))) {
    return `${path} is a sparse array or has extra properties`
  }
  ancestors.add(value)
  try {
    for (const name of names) {
      const at = isArray ? `${path}[${name}]` : `${path}.${name}`
      if (RESERVED_KEYS.has(name)) return `${at} uses a reserved key`
      const descriptor = Object.getOwnPropertyDescriptor(value, name)
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) return `${at} is not a plain data property`
      const issue = jsonIssue(descriptor.value, at, ancestors)
      if (issue) return issue
    }
    return undefined
  } finally {
    ancestors.delete(value)
  }
}

const checked = new WeakSet<object>()
export const trusted = (doc: unknown): boolean => typeof doc === 'object' && doc !== null && checked.has(doc)

function deepFrozen(v: unknown): boolean {
  if (v === null || typeof v !== 'object') return true
  if (!Object.isFrozen(v)) return false
  for (const k of Object.keys(v)) if (!deepFrozen((v as Record<string, unknown>)[k])) return false
  return true
}
const shellOk = (v: unknown): boolean => {
  if (v === null || typeof v !== 'object' || !Object.isFrozen(v) || Object.getOwnPropertySymbols(v).length > 0) return false
  const proto: unknown = Object.getPrototypeOf(v)
  if (!Array.isArray(v)) return proto === Object.prototype || proto === null
  return proto === Array.prototype && Object.getOwnPropertyNames(v).length === v.length + 1 && Object.keys(v).length === v.length
}

/**
 * doc만 주면: 방금 전체 검사를 통과한 문서 — 끝까지 얼었으면 기억.
 * before·patches를 주면: before에서 patches로 만든 after — before가 기억된 것이고 바뀐 자리만 검사해 통과하면 기억.
 */
export function markTrusted(doc: object, before?: object, patches?: readonly Patch[]): void {
  if (!before) { if (deepFrozen(doc)) checked.add(doc); return }
  if (!checked.has(before) || !patches) return
  for (const p of patches) {
    let cur: unknown = doc
    for (let i = 0; i < p.path.length; i++) {
      if (!shellOk(cur)) return // 바뀐 그릇(뿌리부터 그 자리까지): 얼었고 평범한 객체·배열(구멍·덧붙은 속성 없음)
      const key = String(p.path[i]), last = i === p.path.length - 1
      if (RESERVED_KEYS.has(key)) return
      if (last && p.op === 'remove') break
      const d = Object.getOwnPropertyDescriptor(cur as object, key)
      if (!d || !('value' in d) || (!d.enumerable && !(Array.isArray(cur) && key === 'length'))) return
      cur = d.value
      if (last && (jsonIssue(cur, 'doc') || !deepFrozen(cur))) return
    }
    if (!p.path.length && (jsonIssue(doc, 'doc') || !deepFrozen(doc))) return
  }
  checked.add(doc)
}
