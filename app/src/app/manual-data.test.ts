import { describe, expect, it } from 'vitest';
import { MANUAL, lookupManual } from './manual-data';

const id = (label: string, panel?: string): string => lookupManual(label, panel).id;

describe('MANUAL', () => {
  it('has exactly the expected ids, unique and in order', () => {
    const ids = MANUAL.map((e) => e.id);
    expect(ids).toEqual([
      'overview',
      'result',
      'structure',
      'split',
      'time',
      'undo',
      'save',
      'nodes',
      'ai',
      'experiment',
      'inspector',
      'layout',
      'code',
      'real',
      'maxfile',
      'library',
      'bench',
      'tools',
      'external',
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every entry has a non-empty title and a 2-4 sentence body', () => {
    for (const e of MANUAL) {
      expect(e.id.trim()).not.toBe('');
      expect(e.title.trim()).not.toBe('');
      const sentences = e.body.trim().split(/(?<=\.)\s+/).filter(Boolean);
      expect(sentences.length, e.id).toBeGreaterThanOrEqual(2);
      expect(sentences.length, e.id).toBeLessThanOrEqual(4);
    }
  });

  it('lookup returns entries from the single MANUAL source', () => {
    for (const e of MANUAL) expect(MANUAL).toContain(lookupManual(e.title === 'Inspector' ? 'Inspector' : '', e.id));
  });
});

describe('lookupManual exact labels', () => {
  it.each([
    ['결과', 'result'],
    ['TouchDesigner 실제 구조', 'real'],
    ['라이브러리로 뜯기', 'real'],
    ['라이브러리', 'library'],
    ['구조', 'structure'],
    ['나란히', 'split'],
    ['재생', 'time'],
    ['일시정지', 'time'],
    ['시간', 'time'],
    ['처음', 'time'],
    ['실행 취소', 'undo'],
    ['다시 실행', 'undo'],
    ['저장', 'save'],
    ['열기', 'save'],
    ['노드 추가', 'nodes'],
    ['복제', 'nodes'],
    ['삭제', 'nodes'],
    ['연결 편집', 'nodes'],
    ['AI', 'ai'],
    ['적용', 'ai'],
    ['거부', 'ai'],
    ['제안', 'ai'],
    ['실험', 'experiment'],
    ['채택', 'experiment'],
    ['원본', 'experiment'],
    ['값', 'inspector'],
    ['좌표', 'inspector'],
    ['속성', 'inspector'],
    ['Inspector', 'inspector'],
    ['패널', 'layout'],
    ['배치', 'layout'],
    ['크기', 'layout'],
    ['분리', 'layout'],
    ['복귀', 'layout'],
    ['최대화', 'layout'],
    ['접기', 'layout'],
    ['펼치기', 'layout'],
  ])('%s -> %s', (label, expected) => {
    expect(id(label)).toBe(expected);
  });
});

describe('lookupManual precedence', () => {
  it('specific labels win over general view labels', () => {
    expect(id('결과 · 구조 나란히')).toBe('split');
    expect(id('결과 패널 분리')).toBe('layout');
    expect(id('구조 패널 최대화')).toBe('layout');
    expect(id('결과 재생')).toBe('time');
    expect(id('AI 제안 실행 취소')).toBe('undo');
    expect(id('실험 원본 적용')).toBe('experiment');
    expect(id('AI 제안 적용')).toBe('ai');
    expect(id('속성 패널 접기')).toBe('layout');
  });

  it('label match wins over panel fallback', () => {
    expect(id('저장', 'inspector')).toBe('save');
  });

  it('panel fallback uses exact panel names', () => {
    expect(id('', 'particles')).toBe('result');
    expect(id('', 'audio')).toBe('result');
    expect(id('알 수 없음', 'outline')).toBe('nodes');
    expect(id('', 'structure')).toBe('structure');
    expect(id('', 'inspector')).toBe('inspector');
    expect(id('', 'ai')).toBe('ai');
    expect(id('', 'review')).toBe('ai');
    expect(id('', 'experiment')).toBe('experiment');
    expect(id('', 'external')).toBe('external');
    expect(id('', 'Audio')).toBe('overview');
    expect(id('', ' audio ')).toBe('overview');
  });
});

describe('lookupManual unknown and unsafe keys', () => {
  it('unknown label without panel returns overview', () => {
    expect(id('???')).toBe('overview');
    expect(id('')).toBe('overview');
    expect(id('   ')).toBe('overview');
  });

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'prototype'])(
    'unsafe key %s returns overview',
    (key) => {
      const asPanel = lookupManual('', key);
      const asLabel = lookupManual(key);
      expect(asPanel.id).toBe('overview');
      expect(asLabel.id).toBe('overview');
      expect(MANUAL).toContain(asPanel);
      expect(MANUAL).toContain(asLabel);
    },
  );
});
