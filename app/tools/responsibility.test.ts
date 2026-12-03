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
  'cw.samples.dropped.v1': '이 컴퓨터 기록(작품 파일 아님) — 지운 샘플·마이크 녹음의 지문 표(D3 검토 M3 — 옛 판·자동 저장을 열어도 되살리지 않음 · 지문만, 소리 없음)',
  'cw.ai-apply.v1': '설정 — AI 적용 방식', 'cw.rustEngine.v1': '설정 — Rust 계산(입자·밀어내기 wasm) 켬/끔(RUST-ON-01 · 이 컴퓨터만 · 작품 파일 아님 · 기본 켬)', 'cw.codeMode.v1': '설정 — 코드 모드(하이브리드) 켬/끔(CM-08 사용자 11-26 13:3x · 이 컴퓨터만 · 작품 파일 아님 · 기본 끔 · 데스크톱 cm-setting.cjs는 메모리만)', 'cw.ai-apps': '설정 — AI가 쓸 바깥 프로그램 고르기(이 창 동안 sessionStorage · PICK-APPS-01)', 'cw.testScenes.v1': '설정 — 시험 전용 입구(EXTERNAL-BASE-01: 화면 시험 고정틀만 켬, 앱에 켜는 길 없음)', 'cw.localModel': '설정 — 쓸 로컬 모델', 'cw.externalBlender.v1': '설정 — 따로 설치한 Blender 다리 쓰기(기본 꺼짐 · BLEND-ALL-01 사용자 11-18 22:07)', 'cw.sampleSched.v1': '설정 — 샘플 정확 박 적용 스위치(31번 · 실험)', 'cw.latComp.v1': '설정 — 앱별 지연 보정(LAT-COMP-01 · 이 컴퓨터의 지연 · 기본 끔 · 작품 파일 아님)',
  'cw.capture-length.v1': '보기 선호', 'cw.dock.v1': '보기 선호', 'cw.fit.v1': '보기 선호', 'cw.keepTools.v1': '보기 선호', 'cw.meshGcAuto.v1': '사람 설정(D8-CKPT-LIFE 메시 기록 자동 정리 — 기본 끔)', 'cw.meshHold.v1': 'D8-CKPT-LIFE 장부·표식을 둘 다 못 쓴 저장의 체크포인트 이름(다시 켜도 참조 · 최근이면 정리 멈춤)', 'cw.knobStyle.v1': '보기 선호', 'cw.theme.v1': '보기 선호(UX-R5-01 밝은·어두운 판)',
  'cw.manualOpen.v1': '보기 선호', 'cw.panel.v1.': '보기 선호(패널마다)', 'cw.preview.v1': '보기 선호', 'cw.tdQuality.v1': '보기 선호',
  'cw.replayWorker': '실행 선택(PERF-WORKER-01 — 0이면 다시 돌리기를 메인에서)', 'cw.view-preferences.v1': '보기 선호', 'cw.viewports.v1': '보기 선호(CW-904)',
  // WIN-KIT-01: 시험 기록(CW_DEVICE_LOG)이 켜진 별도 프로필에서만 "저장소 부족 흉내"가 잠깐 쓰고 지움 — 작품 데이터 아님(cw.autosave.v1은 건드리지 않음을 시험)
  'cw.winkit.autosave-probe': '시험 전용 — 저장소 부족 때 자동 저장 경고 확인(쓰고 바로 지움)', 'cw.winkit.junk.': '시험 전용 — 저장소 채우기 조각(쓰고 바로 지움)',
}
/** 실행기: 결과 계산은 결과 바퀴 하나(sim-live — 함수라 여기 안 잡힘), 따로 도는 것은 이것뿐 */
const EXECUTORS: Record<string, string> = {
  "Worker:js-box": '자유 코드 격리 상자 하나(화면·내보내기·다시 계산이 같은 상자 파일)',
  'Worker:blend-gl': 'PERF-LINK-01: 내장 Blender 3D 화면 그리기만 일꾼 스레드로(같은 blend-gl 그리기 — 새 엔진 아님, 화면 스레드 멈춤 줄이기)',
  'AudioWorklet:cw-tap': '소리 듣기 탭(들린 소리 기록)', 'AudioWorklet:cw-expr-voice': '식 소리(WebAssembly) 한 목소리 처리기', 'AudioWorklet:cw-sched-fm': 'FM 소리 한 목소리 + 샘플 번호 예약(31번 사용자 결정 11-15 · 스위치 켤 때만 — 기존 FM 목소리를 대신하는 것이지 새 기능 엔진이 아님)',
  'AudioWorklet:cw-music': '작품 안 음악(MUSIC-V1 사용자 확정 11-15 · PR #103): 스텝 시퀀서 트랙들의 음원·효과·믹서를 목표 프레임에 — WAV 내보내기와 같은 엔진 함수(music-dsp.ts). 앱 FM 목소리와 섞지 않음',
}
const INDEXED_DB = ['라이브러리 파일 저장소(library-backend) — 라이브러리와 같은 내용의 저장 자리', 'FX-05 샘플 앱 관리 사본(music-sample-store — 데스크톱 다리가 없는 브라우저에서만 · 데스크톱 userData/samples와 같은 책임: 가져온 WAV 바이트를 지문 열쇠로, 사용자 11-26 "앱 관리 사본")']
/** 결과 계산 한 바퀴 = SimLive 하나(책임 지도 "결과 계산 한 바퀴"). 그것을 새로 만드는 곳 = 같은 엔진을 다른 목적으로 돌리는 곳 */
const SIMLIVE_USERS: Record<string, string> = {
  'app/App.tsx': '화면의 결과 바퀴', 'app/rust-engine-setting.ts': 'RUST-ON-01 화면 확인 손잡이 __cwRust.compare — 예제 작품을 Rust 켬·끔으로 같은 엔진에서 돌려 비교(결과 계산 새 엔진 아님)', 'app/result-stage.tsx': '버전 나란히 화면의 결과 바퀴', 'app/render-wav.ts': '소리 내보내기(WAV)',
  'loop/trajectory.ts': '기록으로 다시 돌리기(재현 검사·자유 코드 다시 계산)', 'loop/adopt-compare.ts': '버전 비교·부분 채택 재기', 'loop/port-run.ts': '이식 미리 돌리기',
  'loop/ai-observe.ts': 'AI·사람 변경 관찰', 'loop/live-clip.ts': 'Live 클립 만들기', 'loop/sim-live.ts': '원인 실험(빼 보고 다시 돌리기)',
}
/** 데스크톱 껍데기가 디스크에 쓰는 곳(책임 지도 3절) — 새로 생기면 지도에 적고 더한다 */
const DESKTOP_WRITES: Record<string, string> = {
  'autosave-disk.cjs': '자동 저장·직전 작업 기록의 사본(userData/autosave/<칸>-<시각>.json · 칸마다 최근 5개 돌려 씀 · 임시 파일 → 이름 바꾸기 · 깨진 파일은 .broken으로 옆에 둠 · 사람의 작품 파일은 안 건드림 — AUTOSAVE-DISK-01 요청표 97)',
  'ai-attach.cjs': '첫 짓기 첨부 사본(userData/ai-attach — 사람이 열기 창에서 고른 파일의 사본 · 뽑은 장면 PNG·측정 글 · 원본은 읽기만 — AI-ATTACH-01)',
  'blend-mesh-gc.cjs': '메시 체크포인트 수명주기(userData/blend-scenes/mesh — 저장 장부 kept-refs.json · 장부를 못 쓰면 보류 표식 blend-scenes/mesh-gc-hold.json · 안 쓰는 체크포인트를 같은 폴더 quarantine/로 이름 바꾸기 · 7일 뒤 사람이 확인해야 삭제 · 모르면 보존 — D8-CKPT-LIFE)',
  'app-autoopen.cjs': '앱 켤 때 TD·Max도 켜기 설정(userData/app-autoopen.json — 켬/끔 하나뿐(사람 설정) — AUTO-OPEN-01)',
  'max-agent.cjs': 'Max MCP 에이전트 js 두 개·socket.io를 사람이 깐 maxmsp-mcp에서 앱 설치 폴더 integrations\\live-max로 복사(없거나 다를 때만 — MAX-AGENT-01)',
  'max-fresh.cjs': 'Max 다리 패치의 새 이름 사본을 같은 integrations\\live-max 폴더에(열려 있던 같은 이름 패치는 Max가 다시 읽지 않음 — MAX-REOPEN-01) · 우리 옛 사본만 지움',
  'td-auth.cjs': 'TD 허가(TDMCP 출입증·등록 정보)의 암호화 사본 하나(userData/td-mcp-auth.bin — safeStorage/DPAPI · 암호화를 못 쓰면 쓰지 않음 — TD-TOKEN-01)',
  'ai-last-log.cjs': 'AI 계획 부름 디버그 기록(~/Documents/Creative-Workstation/logs/ai-last.json · 최근 5번 · 비밀 가림 · 그래프 전문 없음 — AI-XBUILD-MUST-01)',
  'bridge-home.cjs': 'TD 다리 스크립트의 고정 사본(~/Documents/Creative-Workstation/bridge · 지금 판 파일을 지문 확인해 채움 · 사람이 고친 파일은 덮지 않고 .new — CW-BRIDGE-HOME · 다리 코드뿐)',
  'blend-near.cjs': 'OPEN-BLEND-NEAR-01: 작품 파일을 열 때 빠진 앱 관리 사본을 작품 파일 옆(같은 폴더·한 단계 아래) 지문이 같은 .blend에서 복사(userData/blend-scenes/<sha256>.blend — 원본은 읽기만)',
  'sample-store.cjs': 'FX-05 가져온 WAV 샘플의 앱 관리 사본(userData/samples/<sha256>.wav — 사람이 고른 원본을 읽기만 해 복사(경로가 없으면 화면이 준 바이트를 지문 확인 뒤) · 다시 열 때 사본이 없으면 원래 경로에서 지문이 같을 때만 다시 들임 · 깨진 사본은 .broken으로 옆에 · 사람이 고른 원래 경로 목록 userData/samples/picked.json(지문 → 경로 8개까지 — 작품 파일에 적힌 경로는 여기 있을 때만 읽음, 검토 11-26) · 사용자 11-26 "앱 관리 사본")',
  'cm-task-route.cjs': 'AI 부름의 결과 불명 쓰기 기록(userData/cm-pending.json — 앱 설정·안전 기록 · 바뀔 때마다 · 데스크톱을 다시 켜도 그 앱을 읽어 확인하기 전 쓰기를 막음 · D5-T05)',
  'blend-store.cjs': '내장 Blender 장면의 앱 관리 사본(userData/blend-scenes/<sha256>.blend — 사람이 고른 원본을 읽기만 해 복사 · 편집은 작품 기록에 있고 사본에는 저장하지 않음 · BLEND-EMBED-01)',
  'ai-mcp.cjs': 'AI 부름 하나의 MCP 설정 파일(운영체제 임시 폴더 cw-ai-mcp-*/mcp.json · 다리 포트·일회용 비밀 · 부름이 끝나면 지움 — AI-MCP-01)',
  'ai-models.cjs': 'AI 역할별 모델 고르기(앱 설정 userData/ai-models.json · 작품과 따로 · AI-MODELS-02)', 'boot-log.cjs': '켤 때 기록(진단)', 'connections-live-max.cjs': 'Live로 보낼 소리 파일·Max 규칙 패치(있는 파일은 덮지 않음)', 'library-store.cjs': '라이브러리 파일 저장소(작품 데이터)',
  'device-log.cjs': '실기기 시험 기록(CW_DEVICE_LOG가 있을 때만 · 외부 앱 호출의 시간·성공·답 모양 — 글 내용·그림 픽셀은 안 남김 · DEVICE-KIT-01)', 'link-token.cjs': '연결 비밀 값(PORT-TOKEN)', 'live-soak.cjs': 'Live 장시간 시험 기록(시험용)', 'source-intake.cjs': '외부 파일 받아들인 기록',
  'pd-mcp-server.cjs': 'pd_port_maxpat(SEMPORT-03): 받은 .maxpat 글을 OS 임시 폴더(mkdtemp)에 사본으로 써 변환기(파이썬, 따로 프로세스)에 넘기고 끝나면 그 폴더를 지움 — 작품·라이브러리·원본에는 안 씀',
  'soak-log.cjs': '장시간 구동 시험 기록(CW_SOAK가 있을 때만 · ~/Documents/Creative-Workstation/logs/soak-*.jsonl·.json 새 파일 — 수·시각만 · SOAK-01)',
  'save-download.cjs': 'SAVE-WIN-01: 화면 내려받기(저장·내보내기)를 사람이 저장 창에서 고른 자리에 씀(main.cjs에서 옮겨 옴 — 상한 STRUCT-WIRING-01)',
  'main.cjs': '음악 WAV 내보내기의 이벤트 로그를 임시 폴더에서 사람이 고른 WAV 옆으로 옮김(같은 이름이 있으면 묻고, WAV를 취소하면 지움 — MUSIC-EXPORT-ONE-DIALOG)',
}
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
    expect(workers, 'Worker를 만드는 파일').toEqual(['app/blend-gl-remote.ts', 'app/js-box.ts', 'app/music-export.ts' /* FX-06: 같은 음악 WAV 계산(renderMusic — 비트 같음)을 화면 밖 줄에서 · 진행·취소 — 새 엔진 아님 */, 'app/pd-island-auto-run.ts' /* P3 자동 섬 나누기(사용자 승인 12-03 21:52 '검증은 메인 스레드를 막지 않는 비동기'): 같은 섬 검증(pd-island-verify — 같은 Pd wasm·같은 렌더)을 화면 밖 줄에서 — 새 엔진 아님 */, 'app/replay-offload.ts' /* PERF-WORKER-01: 같은 순수 계산(replayedSoundEffect)을 화면 밖 줄에서 — 새 엔진 아님 */])
    const worklets = found(/addModule\(workletUrl\(['"]([\w-]+)['"]\)\)/g).map((w) => `AudioWorklet:${w}`)
    expect(['Worker:js-box', 'Worker:blend-gl', ...worklets].sort()).toEqual(Object.keys(EXECUTORS).sort())
    expect(all.some(({ s }) => /new SharedWorker\(|navigator\.serviceWorker\.register/.test(s))).toBe(false)
  })
  it('IndexedDB는 라이브러리 저장소 한 곳에서만 연다', () => {
    const opens = all.filter(({ s }) => /indexedDB\.open\(/.test(s)).map(({ p }) => p)
    expect(opens).toEqual(['app/library-backend.ts', 'app/music-sample-store.ts']); expect(INDEXED_DB).toHaveLength(opens.length)
  })
  it('전역 패널(FreePanel)은 이 일곱 개뿐 — 새 기능은 기존 패널 안 자리로(새 전역 탭을 만들지 않음)', () => {
    expect(found(/FreePanel id="([\w-]+)"/g)).toEqual(Object.keys(PANELS).sort())
  })
  it('결과 계산은 엔진 하나(SimLive) — 그것을 만드는 곳은 이 목록뿐이고, 다른 곳에 project를 한 바퀴 계산하는 클래스가 없다', () => {
    expect(all.filter(({ s }) => /new SimLive\(/.test(s)).map(({ p }) => p).sort()).toEqual(Object.keys(SIMLIVE_USERS).sort())
    const stepper = all.filter(({ p, s }) => p !== 'loop/sim-live.ts' && /class \w+[^{]*\{[\s\S]*?\n\s+step\((?:p|project)\s*:\s*Project/.test(s)).map(({ p }) => p)
    expect(stepper, '작품 전체를 한 바퀴 계산하는 다른 클래스').toEqual([])
  })
  it('데스크톱이 디스크에 쓰는 파일은 이 목록뿐(작품 데이터는 라이브러리 저장소 하나)', () => {
    const DESK = new URL('../../desktop/', import.meta.url).pathname
    const writers = readdirSync(DESK).filter((f) => f.endsWith('.cjs') && !f.includes('.test.')).filter((f) => /\b(writeFileSync|appendFileSync|renameSync|createWriteStream|writeFile|copyFileSync|copyFile|cpSync)\(/.test(readFileSync(join(DESK, f), 'utf8'))).sort()
    expect(writers).toEqual(Object.keys(DESKTOP_WRITES).sort())
    expect(Object.values(DESKTOP_WRITES).filter((v) => v.includes('작품 데이터'))).toHaveLength(1)
  })
})
