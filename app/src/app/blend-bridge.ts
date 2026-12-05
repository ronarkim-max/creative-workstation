/**
 * BLEND-EMBED-01(#112) 데스크톱 다리(preload가 여는 이름)의 형식 · 상태 풀이 · 첨부 읽기 — 그리고 PERF-LINK-01 메시 합치기.
 * blend-client.ts에서 떼어 냄(큰 파일 상한 — 장면 상태를 쥐지 않는 것만). 예전 이름은 blend-client.ts가 그대로 다시 내보냄.
 */
import type { BlendScene, EvaluatedMesh, SameMesh, SidecarReply, SidecarRequest } from '../loop/blend-sidecar.ts'
import { isSameMesh } from '../loop/blend-sidecar.ts'

export type BlendStatusReply = { state: 'ready' | 'starting' | 'missing' | 'error'; version?: string; why?: string }
/** 데스크톱 관리자(desktop/blender-sidecar.cjs status())가 주는 모양 — connections.ts BlendSidecarStatus와 같음(여기서는 읽는 칸만) */
type RawBlendStatus = { state: string; kind?: string; detail?: string; blenderVersion?: string; version?: string; why?: string; reopened?: string; /** 지금 연 사본 이름(없으면 null) */ opened?: string | null }
/** 관리자 상태 → 화면이 쓰는 네 가지. 'off'(찾았고 아직 안 켬 — 첫 요청 때 켜짐)는 쓸 수 있으므로 'starting'. 죽음·포기는 'error'(이유 그대로) */
export function blendAvailability(raw: RawBlendStatus | null | undefined): BlendStatusReply {
  if (!raw) return { state: 'missing', why: '이 실행본에는 내장 Blender가 없어요(데스크톱 앱에서만)' }
  const version = raw.blenderVersion || raw.version || undefined, why = raw.detail || raw.why || undefined
  if (raw.state === 'ready') return { state: 'ready', ...(version ? { version } : {}) }
  if (raw.state === 'missing' || raw.kind === 'none') return { state: 'missing', why: why ?? '내장 Blender 없음' }
  if (raw.state === 'failed' || raw.state === 'crashed' || raw.state === 'error') return { state: 'error', why: why ?? '내장 Blender가 멈췄어요' }
  return { state: 'starting', ...(version ? { version } : {}) }
}
export type BlendImportReply = { status: 'ok'; copy: string; source: { name: string; sha256: string }; blenderVersion: string } | { status: 'cancel' } | { status: 'error'; why: string }
export type BlendNearReply = { status: 'ok'; results: { copy: string; state: 'have' | 'imported' | 'missing'; from?: string; mismatched?: string[]; why?: string }[] } | { status: 'error'; why: string }
export interface BlendBridge {
  blendStatus?: () => Promise<RawBlendStatus>
  /** 관리자가 미는 상태 — 'restarted': 멈췄다 다시 켜 사본만 다시 엶(저장 안 한 편집은 사라짐) → 편집 기록을 다시 보냄 */
  onBlendState?: (callback: (state: RawBlendStatus) => void) => () => void
  /** 인자 없음 = 사람이 운영체제 열기 창에서 고름 · { example } = 배포본에 든 예제 장면(이름만 — 경로는 데스크톱이 정함) */
  blendImport?: (arg?: { example: string } | { attachment: string }) => Promise<BlendImportReply>
  /** D8-A: Blender 창에서 고쳐 저장한 .blend(절대 경로)를 그대로 새 앱 관리 사본으로 — 그 파일은 읽기만 */
  blendAdoptFile?: (arg: { path: string }) => Promise<{ status: 'ok'; copy: string; sha256: string } | { status: 'error'; why: string }>
  blendRequest?: (req: SidecarRequest) => Promise<SidecarReply>
  blendRenderImage?: (out: string) => Promise<string>
  /** #111 첨부 .blend 읽기: 바이트 → 따로 켠 분석용 실행기가 읽은 장면(읽기만 · 편집 중인 장면과 섞이지 않음) */
  blendAnalyze?: (bytes: Uint8Array) => Promise<{ ok: true; scene: BlendScene; sha256: string } | { ok: false; why: string }>
  /** OPEN-BLEND-NEAR-01: 작품 파일을 열 때 — 없는 사본(<sha256>.blend)을 작품 파일 옆(같은 폴더·한 단계 아래) .blend 중 지문이 같은 것에서 가져옴(blend-near.ts) */
  blendNear?: (file: File, copies: string[]) => Promise<BlendNearReply>
}
export const blendBridge = (): BlendBridge | null => {
  const c = (globalThis as unknown as { creativeConnections?: BlendBridge }).creativeConnections
  return c?.blendRequest ? c : null
}

/**
 * PERF-LINK-01: 평가 답의 메시 + 가진 메시 → 화면이 쓸 메시. '같음'인 물체는 가진 그 객체를 그대로(뷰포트가 GPU 버퍼를 다시 올리지 않음) ·
 * 새로 온 메시는 숫자 배열을 형식 배열로 한 번만 바꿈. 같다는 물체가 없으면 null(호출하는 쪽이 전부 다시 받음).
 */
export function mergeMeshes(got: readonly (EvaluatedMesh | SameMesh)[], have: ReadonlyMap<string, EvaluatedMesh>): EvaluatedMesh[] | null {
  const out: EvaluatedMesh[] = []
  for (const m of got) {
    if (isSameMesh(m)) { const h = have.get(m.object); if (!h || h.fp !== m.fp) return null; out.push(h); continue }
    out.push({ ...m, positions: m.positions instanceof Float32Array ? m.positions : new Float32Array(m.positions), indices: m.indices instanceof Uint32Array ? m.indices : new Uint32Array(m.indices),
      ...(m.normals ? { normals: m.normals instanceof Float32Array ? m.normals : new Float32Array(m.normals) } : {}) })
  }
  return out
}

/**
 * #111 첨부 분석의 `deps.blend`(loop/ref-analyze-project.ts ProjectDeps): 첨부 .blend를 내장 Blender로 읽어 장면을 돌려줌.
 * 실행기가 없거나 못 읽으면 null → 분석 쪽이 파일별 이유('unsupported')로 남긴다(지어내지 않음).
 */
export async function blendReadAttachment(file: Blob, _a?: unknown, signal?: AbortSignal): Promise<BlendScene | null> {
  const b = blendBridge(); if (!b?.blendAnalyze) return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (signal?.aborted) return null
  const r = await b.blendAnalyze(bytes).catch(() => null)
  return r && r.ok ? r.scene : null
}

