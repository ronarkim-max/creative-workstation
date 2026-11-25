/**
 * PERF-WORKER-01 다시 돌려 보기 스레드(Worker): Inspector '빼면 소리가'의 처음부터 다시 돌리기(replayedSoundEffect — 상태 노드 수백 바퀴 × 두 번)를
 * 화면 줄 밖에서 돈다. 같은 함수·같은 입력 → 같은 답(메인과 비트 일치, src/app/replay-offload.test.ts). 이 스레드에는 작품 사본만 있고 파일·소리·다리는 없다.
 */
import { replayJob, type ReplayRequest } from './replay-offload-core.ts'
import { PARTICLES_RS } from '../loop/particles-rs.ts'
import { PUSH_RS } from '../loop/push-rs.ts'

const scope = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: { data: ReplayRequest }) => void) | null }
scope.onmessage = (e) => {
  const m = e.data
  if (typeof m.rust === 'boolean') { PARTICLES_RS.on = m.rust; PUSH_RS.on = m.rust } // RUST-ON-01 화면 설정을 따름(결과는 두 판이 같음)
  try { scope.postMessage({ seq: m.seq, ok: true, result: replayJob(m) }) }
  catch (err) { scope.postMessage({ seq: m.seq, ok: false, error: String(err instanceof Error ? err.message : err).slice(0, 200) }) }
}
