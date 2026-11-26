/**
 * W1 FX-08(샘플 정확 Pd 음 시작): music-dsp 큐에서 아직 적용하지 않은 사건 가운데 한 트랙의 [from, to) 프레임 음 켬·끔을 차례대로 보여 준다.
 * Pd 커널(pd-kernel.ts)이 64프레임 블록을 그리기 **전에** 그 블록 안 음을 오프셋과 함께 Pd 시계로 보내려고 쓴다(music-dsp 크기 상한 때문에 따로 둔 파일).
 * 켬(k 3)은 트랙이 들릴 때만(music-dsp noteOn과 같은 조건), 끔(k 0)은 늘. 미리 보낸 사건에는 표(d = 1)를 붙여 그 프레임에 커널을 다시 부르지 않게 한다
 * (사건 자체에 표 — id·종류로 짝 맞추는 칸이 없어 넘침이 없음 · 검토 ②). 할당 없음(소리 스레드).
 */
export interface AheadEv { f: number; k: number; tr: number; id: number; p: number; v: number; /** 미리 보냄(1) — music-dsp가 그 프레임에 커널을 다시 부르지 않음 */ d: number }
export function musicAhead(q: AheadEv[], tracks: () => { audible: boolean }[]) {
  /** next = 아직 적용 안 한 첫 사건 자리(chunk가 갱신) · slot = 지금 그리는 트랙 */
  const st = { next: 0, slot: -1 }
  const ahead = (from: number, to: number, visit: (k: number, f: number, id: number, pitch: number, vel: number) => boolean) => {
    const t = tracks()[st.slot]; if (!t) return
    for (let i = st.next; i < q.length; i++) {
      const e = q[i]!; if (e.f >= to) break
      if (e.tr === st.slot && e.f >= from && !e.d && (e.k === 3 ? t.audible : e.k === 0) && visit(e.k, e.f, e.id, e.p, e.v)) e.d = 1
    }
  }
  return { st, ahead }
}
