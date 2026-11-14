/**
 * CW-006 "기술적으로 진짜 독립 책임만 남고, 기능 이름마다 새 엔진·전역 탭·영속 DB를 만들자는 제안이 명확히 배제된다" — 지키는 장치(2026-11-14).
 * 독립 검토(Codex 11-14)가 "책임 지도가 문서 주장일 뿐 — 실행 진입점·저장소·전역 UI 목록과 대조할 증거가 없다(판정 불가)"고 함 → 코드에서 자동으로 뽑아 이 목록과 맞춘다.
 * 새 영속 저장 열쇠·새 실행기(Worker·AudioWorklet)·새 IndexedDB·새 전역 패널이 생기면 이 시험이 실패한다: 책임 지도(BASELINE_AND_RESPONSIBILITY_20261114.md 2절)의
 * 어느 책임인지 적고 여기 더해야 통과한다(사람이 보게 만드는 장치 — 더하지 말라는 뜻이 아님). 이름이 그대로인 옛 것을 빼면 그것도 알린다.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = new URL('../src/', import.meta.url).pathname
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [] })
}
const all = files(SRC).map((p) => ({ p: p.slice(SRC.length), s: readFileSync(p, 'utf8') }))
const found = (re: RegExp) => [...new Set(all.flatMap(({ s }) => [...s.matchAll(re)].map((m) => m[1]!)))].sort()

/** 책임 지도와 같은 분류. 작품 데이터 = 사람이 만든 것(원본·되돌리기 규칙이 걸림) · 보기 선호 = 이 컴퓨터의 화면 습관(작품 파일과 무관) */
const STORAGE: Record<string, string> = {
  'cw.autosave.v1': '작품 데이터 — 복구(자동 저장)', 'cw.autosave.previous.v1': '작품 데이터 — 복구(한 칸 전)',
  'cw.autosave.versions.v1': '작품 데이터 — 복구(버전)', 'cw.autosave.previous.versions.v1': '작품 데이터 — 복구(버전 한 칸 전)',
  'cw.library.v1': '작품 데이터 — 라이브러리(파일 저장소가 없을 때)', 'cw.library.v1.unreadable': '작품 데이터 — 읽지 못한 라이브러리 보관(지우지 않음)',
  'cw.externalTx.v1': '작품 데이터 — 외부 프로그램 쓰기 거래 기록(되돌리기)',
  'cw.ai-apply.v1': '설정 — AI 적용 방식', 'cw.localModel': '설정 — 쓸 로컬 모델',
  'cw.capture-length.v1': '보기 선호', 'cw.dock.v1': '보기 선호', 'cw.fit.v1': '보기 선호', 'cw.keepTools.v1': '보기 선호', 'cw.knobStyle.v1': '보기 선호',
  'cw.manualOpen.v1': '보기 선호', 'cw.panel.v1.': '보기 선호(패널마다)', 'cw.preview.v1': '보기 선호', 'cw.tdQuality.v1': '보기 선호',
  'cw.view-preferences.v1': '보기 선호', 'cw.viewports.v1': '보기 선호(CW-904)',
}
/** 실행기: 결과 계산은 결과 바퀴 하나(sim-live — 함수라 여기 안 잡힘), 따로 도는 것은 이것뿐 */
const EXECUTORS: Record<string, string> = {
  "Worker:js-box": '자유 코드 격리 상자 하나(화면·내보내기·다시 계산이 같은 상자 파일)',
  'AudioWorklet:cw-tap': '소리 듣기 탭(들린 소리 기록)', 'AudioWorklet:cw-expr-voice': '식 소리(WebAssembly) 한 목소리 처리기',
}
const INDEXED_DB = ['라이브러리 파일 저장소(library-backend) — 라이브러리와 같은 내용의 저장 자리']
const PANELS: Record<string, string> = { outline: '작품 목록', structure: '구조 편집', inspector: '속성', ai: 'AI 요청', experiment: '실험 비교', review: '변경 검토', external: '외부 연결' }

describe('CW-006 책임 지도 ↔ 코드', () => {
  it('영속 저장 열쇠(localStorage)는 이 목록에 있는 것뿐 — 새 열쇠는 책임 지도에 적고 더한다', () => {
    const keys = found(/['"`](cw\.[a-zA-Z0-9._-]+)['"`]/g)
    expect(keys, '새로 생겼거나 없어진 열쇠').toEqual(Object.keys(STORAGE).sort())
    // 작품 데이터는 정해진 자리(복구·라이브러리·외부 거래)뿐 — 기능마다 따로 작품 DB를 만들지 않음
    expect(Object.values(STORAGE).filter((v) => v.startsWith('작품 데이터')).length).toBe(7)
  })
  it('따로 도는 실행기(Worker·AudioWorklet)는 이 목록뿐 — 기능마다 새 엔진을 만들지 않음', () => {
    const workers = all.filter(({ s }) => /new Worker\(/.test(s)).map(({ p }) => p)
    expect(workers, 'Worker를 만드는 파일').toEqual(['app/js-box.ts'])
    const worklets = found(/addModule\(workletUrl\(['"]([\w-]+)['"]\)\)/g).map((w) => `AudioWorklet:${w}`)
    expect(['Worker:js-box', ...worklets].sort()).toEqual(Object.keys(EXECUTORS).sort())
    expect(all.some(({ s }) => /new SharedWorker\(|navigator\.serviceWorker\.register/.test(s))).toBe(false)
  })
  it('IndexedDB는 라이브러리 저장소 한 곳에서만 연다', () => {
    const opens = all.filter(({ s }) => /indexedDB\.open\(/.test(s)).map(({ p }) => p)
    expect(opens).toEqual(['app/library-backend.ts']); expect(INDEXED_DB).toHaveLength(opens.length)
  })
  it('전역 패널(FreePanel)은 이 일곱 개뿐 — 새 기능은 기존 패널 안 자리로(새 전역 탭을 만들지 않음)', () => {
    expect(found(/FreePanel id="([\w-]+)"/g)).toEqual(Object.keys(PANELS).sort())
  })
})
