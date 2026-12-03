/** D8-CKPT-LIFE: 데스크톱 메시 기록 정리(desktop/blend-mesh-gc.cjs)의 답 모양 — 화면 형식(connections.ts)과 칸(blend-mesh-gc-view.tsx)이 함께 씀 */
type Files = { name: string; bytes: number; stamp: string }[]
export type MeshGcReply =
  | { status: 'ok'; candidates: { count: number; bytes: number; files: Files }; kept: { old: number; recent: number; odd: number; referenced: number }
      quarantine: { count: number; bytes: number; batches: { id: string; at: number; purgeAt: number; count: number; bytes: number }[] }; expired: { count: number; bytes: number }; graceMs: number }
  | { status: 'quarantined'; moved: number; bytes: number; skipped: number; batch: string | null }
  | { status: 'restored'; restored: number; conflicts: number }
  | { status: 'purged'; deleted: number; bytes: number; restored: number }
  | { status: 'unknown' | 'rejected'; why: string }
