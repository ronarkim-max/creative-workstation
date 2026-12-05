'use strict';
/**
 * LIB-PROJECTS-01(사용자 2026-12-04 15:38 "라이브러리에서 프로젝트 선택할 수 있게 하자 … 일단 예시작품 5개 넣어놓고"):
 * 앱에 든 예시 작품(integrations/artworks/demo-0N)을 라이브러리의 '프로젝트'에서 고르면 한 번에 연다.
 *  - list(): 이름·한 줄 설명(화면은 id만 앎 — 경로는 데스크톱만)
 *  - open(id): 작품 글을 읽고(원본은 읽기만), 그 작품의 내장 Blender 장면 사본이 앱 관리 폴더에 없으면 예시 폴더의 .blend 중 **지문이 같은 것만** 사본으로(blend-near.cjs 같은 길)
 * 화면은 그 글을 작품 파일 열기와 같은 길(검사·직전 작업 보존·실행 취소)로 연다. 예시 원본 파일은 바뀌지 않음(저장은 사람이 고른 곳으로).
 */
const path = require('node:path');
const { bringNear } = require('./blend-near.cjs');

const EXAMPLES = Object.freeze([
  { id: 'demo-01', file: 'project/demo-01.cw.json', about: '고른 그림을 만든 진짜 Blender 노드·메시를 그 자리에서 고쳐요' },
  { id: 'demo-02', file: 'project/demo-02.cw.json', about: '앱 안 Pd 소리가 3D를 움직이고, 3D가 다시 소리에 닿아요' },
  { id: 'demo-03', file: 'project/demo-03.cw.json', about: 'AI 후보 중 사람이 고른 것만 채택 · 실행 취소 한 칸' },
  { id: 'demo-04', file: 'project/demo-04.cw.json', about: '식 노드와 입자가 월드 타임라인을 따라 변해요' },
  { id: 'demo-05', file: 'project/demo-05.cw.json', about: '입력 하나에 소리와 그림이 함께 반응하고, 들은 그대로 남겨요' },
]);
const MAX_BYTES = 2 * 1024 * 1024; // 화면의 작품 파일 열기 상한과 같음
const COPY = /"copy"\s*:\s*"([0-9a-f]{64}\.blend)"/g;

/** @param {{ root: string, blendDir: string, fs: typeof import('node:fs') }} o root = integrations/artworks */
function createExampleWorks({ root, blendDir, fs }) {
  const fileOf = (x) => path.join(root, x.id, x.file);
  function list() {
    const out = [];
    for (const x of EXAMPLES) {
      try {
        const text = fs.readFileSync(fileOf(x), 'utf8');
        const j = JSON.parse(text);
        out.push({ id: x.id, name: typeof j.name === 'string' && j.name ? j.name.slice(0, 80) : x.id, about: x.about });
      } catch { /* 배포본에 없는 예시는 목록에서 뺌 */ }
    }
    return { status: 'ok', items: out };
  }
  async function open(id) {
    const x = EXAMPLES.find((e) => e.id === id);
    if (!x) return { status: 'error', why: '모르는 예시 작품' };
    const file = fileOf(x);
    let text;
    try {
      if (fs.statSync(file).size > MAX_BYTES) return { status: 'error', why: '작품 파일이 너무 커요' };
      text = fs.readFileSync(file, 'utf8');
    } catch { return { status: 'error', why: '예시 작품 파일이 배포본에 없어요' }; }
    const copies = [...new Set([...text.matchAll(COPY)].map((m) => m[1]))].slice(0, 16);
    const near = copies.length ? await bringNear({ dir: blendDir, fs, base: path.join(root, x.id) }, { project: file, copies }) : null;
    return { status: 'ok', name: path.basename(file), text, near };
  }
  return { list, open, EXAMPLES };
}

/** main.cjs에서 한 줄로: cw:example-list · cw:example-open */
/** 배포본 integrations/artworks(main.cjs와 같은 자리 찾기 — resources/app 위 또는 저장소의 desktop 옆) */
const artworksRoot = (fs) => path.join([path.join(__dirname, '..', '..', 'integrations'), path.join(__dirname, '..', 'integrations')].find((d) => fs.existsSync(d)) || '', 'artworks');
function wireMain({ ipcMain, assertTrustedFrame, fs, root = () => artworksRoot(fs), blendDir }) {
  let works = null;
  const get = () => (works ??= createExampleWorks({ root: root(), blendDir: blendDir(), fs }));
  ipcMain.handle('cw:example-list', (event) => { assertTrustedFrame(event); return get().list(); });
  ipcMain.handle('cw:example-open', (event, id) => { assertTrustedFrame(event); return get().open(id); });
}

module.exports = { createExampleWorks, wireMain, EXAMPLES };
