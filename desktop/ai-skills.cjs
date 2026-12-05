'use strict';
// SKILL-AUTO-01 (사용자 2026-12-05 23:38 "네가 바꾸는 게 아니라 그냥 알아서 저렇게 하게 못 만들어?"):
// 앱 안 AI(프로그램별 담당)는 설치된 스킬을 볼 수 없었다 → 결과가 '가볍게'만 맞춘 밋밋한 꼴. 앱이 요청 글을 보고
// 그 프로그램 담당에게 관련 지식(integrations/ai-skills 의 SKILL.md, MIT 사본)만 골라 지시문에 붙인다.
// 새 지식 = 그 폴더에 스킬을 더하고 아래 표에 한 줄. 사람 손으로 담당 지시문을 고칠 일을 줄이는 것이 목적.
const fs = require('node:fs');
const path = require('node:path');

/** skill → 어느 프로그램 · always(늘 붙임) · words(요청에 이 말이 있으면 붙임) */
const SKILLS = Object.freeze([
  { name: 'blender-lighting-lookdev', app: 'blender', always: true },
  { name: 'blender-pbr-materials', app: 'blender', always: true },
  { name: 'blender-geometry-nodes', app: 'blender', words: /geometry|노드|instanc|scatter|흩|조각|파편|수백|수천|\d{3,}\s*개|particle|입자|무리|떼|배열|반복/i },
  { name: 'blender-time-of-day', app: 'blender', words: /하늘|sky|해 |햇빛|sun|노을|석양|밤|night|fog|안개|새벽|dawn|dusk|달빛/i },
  { name: 'blender-environment-kits', app: 'blender', words: /환경|풍경|landscape|forest|숲|도시|city|건물|지형|terrain|바다|ocean|사막/i },
  { name: 'blender-weather-fx', app: 'blender', words: /비가|빗|rain|눈이|snow|구름|cloud|weather|날씨|번개|폭풍|storm/i },
  { name: 'blender-animation', app: 'blender', words: /움직|이동|애니|animat|천천히|변하|바뀌|move|rotat|회전|떠다|흔들|흐르/i },
  { name: 'blender-simulation', app: 'blender', words: /시뮬|물리|physics|cloth|옷감|fluid|유체|부서|파괴|fracture|rigid|충돌|떨어/i },
  { name: 'blender-texturing', app: 'blender', words: /질감|texture|텍스처|무늬|pattern|표면|거친|녹슨|rust/i },
  { name: 'blender-rendering', app: 'blender', words: /렌더|render|eevee|cycles|사실적|리얼|photoreal|realistic/i },
  { name: 'td-fundamentals', app: 'td', always: true },
  { name: 'td-pops', app: 'td', words: /입자|particle|point|점들|파편|조각|instanc|무리|떼|흩/i },
  { name: 'td-glsl', app: 'td', words: /glsl|셰이더|shader|효과|effect|왜곡|distort|glitch|글리치|feedback|피드백|번짐|blur|빛번/i },
  { name: 'pure-data', app: 'pd', always: true },
  { name: 'max-msp-reference', app: 'max', always: true },
]);
const MAX_PICKED = 5;          // 한 담당에게 붙이는 스킬 수 상한(늘 붙임 포함)
const MAX_CHARS = 36000;       // 한 담당 지시문에 붙는 참고 글 상한(대략 9천 토큰)

function skillsDir() {
  for (const d of [path.join(__dirname, '..', '..', 'integrations', 'ai-skills'), path.join(__dirname, '..', 'integrations', 'ai-skills')]) {
    if (fs.existsSync(d)) return d;
  }
  return null;
}
/** SKILL.md 본문만(앞 frontmatter와 '르네트 사본' 안내 줄 빼고) */
function body(text) {
  let t = String(text).replace(/^﻿/, '');
  if (t.startsWith('---')) { const e = t.indexOf('\n---', 3); if (e > 0) t = t.slice(t.indexOf('\n', e + 1) + 1); }
  return t.split('\n').filter((l) => !/^>\s*\*\*르네트 사본/.test(l)).join('\n').trim();
}
/** 요청 글 → 그 프로그램 담당에게 붙일 스킬 이름들(늘 붙임 먼저, 그다음 표 순서로 요청에 걸린 것) */
function pick(app, request) {
  const req = String(request || '');
  const mine = SKILLS.filter((s) => s.app === app);
  const chosen = [...mine.filter((s) => s.always), ...mine.filter((s) => !s.always && s.words && s.words.test(req))];
  return chosen.slice(0, MAX_PICKED).map((s) => s.name);
}
/** 지시문에 붙일 글(없으면 '') — read는 시험용 */
function skillText(app, request, { dir = skillsDir(), read = (f) => fs.readFileSync(f, 'utf8'), maxChars = MAX_CHARS } = {}) {
  if (!dir) return '';
  const parts = [];
  let used = 0;
  for (const name of pick(app, request)) {
    let t;
    try { t = body(read(path.join(dir, name, 'SKILL.md'))); } catch { continue; }
    const room = maxChars - used;
    if (room < 2000) break;
    if (t.length > room) t = `${t.slice(0, room - 40)}\n…(잘림)`;
    parts.push(`### skill: ${name}\n${t}`);
    used += t.length;
  }
  if (!parts.length) return '';
  return [
    `REFERENCE KNOWLEDGE (expert notes the app picked for this request: ${parts.length} skill${parts.length > 1 ? 's' : ''}). Use it to make the result look and sound finished.`,
    'The `scripts/*.py` commands and file paths mentioned in these notes are NOT available here — do the same thing yourself with your MCP tools (e.g. Blender: blender_execute_code with bpy).',
    ...parts,
  ].join('\n\n');
}

module.exports = { SKILLS, pick, skillText, body, skillsDir, MAX_CHARS };
