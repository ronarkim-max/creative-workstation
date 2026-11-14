import type { Op, Transaction } from '../model/commands.ts'
let sequence = 0
export const transaction = (ops: Op[], label: string): Transaction => ({ id: `ui-${++sequence}`, label, origin: 'user', ops })
/** 외부 프로그램(TouchDesigner 등)에서 들어온 값으로 만드는 트랜잭션. Undo 목록에 '시스템' 변경으로 남는다. */
export const systemTransaction = (ops: Op[], label: string): Transaction => ({ id: `ext-${++sequence}`, label, origin: 'system', ops })
