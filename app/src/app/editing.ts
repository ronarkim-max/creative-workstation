import type { Op, Transaction } from '../model/commands.ts'
let sequence = 0
export const transaction = (ops: Op[], label: string): Transaction => ({ id: `ui-${++sequence}`, label, origin: 'user', ops })
