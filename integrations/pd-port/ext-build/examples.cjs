'use strict';
/**
 * PD-EXT-GEN 예제: AI가 채울 칸(명세) + 시험 패치(앱 FUDI 꼴 — dsptest와 같음) + 의도 명세 + 일부러 틀린 패치.
 * 위험 예제: 정적 검사·기호 검사·시간 제한·충돌 격리가 각각 잡아야 하는 것.
 */
const L = (...s) => s.map((x) => `${x};`).join('\n') + '\n';
const chain = (src, ext) => L(`obj 10 10 ${src}`, `obj 10 40 ${ext}`, 'obj 10 70 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 1 0 2 1');

const WAVEFOLD = {
  name: 'cw_wavefold~', kind: 'signal', signalIn: 1, signalOut: 1,
  description: '삼각 웨이브폴더: 입력 × fold 를 ±1 안으로 접음(홀수 배음), level로 출력 크기',
  params: [{ name: 'fold', default: 3 }, { name: 'level', default: 0.5 }],
  perform: [
    'float v = in0 * fold;',
    'float t = WRAP01((v + 1.0f) * 0.25f); /* 주기 4의 삼각 접기 */',
    'out0 = (1.0f - 4.0f * fabsf(t - 0.5f)) * level;',
  ].join('\n'),
};
const BITCRUSH = {
  name: 'cw_bitcrush~', kind: 'signal', signalIn: 1, signalOut: 1,
  description: '비트크러셔: bits 비트로 양자화 + down 샘플마다 잡기(샘플률 낮추기)',
  params: [{ name: 'bits', default: 4 }, { name: 'down', default: 8 }],
  state: [{ name: 'hold', init: 0 }, { name: 'cnt', init: 1e9 }],
  perform: [
    'cnt = cnt + 1.0f;',
    'if (cnt >= down) {',
    '  cnt = 0.0f;',
    '  float q = powf(2.0f, CLIP(bits, 1.0f, 24.0f) - 1.0f);',
    '  hold = floorf(in0 * q + 0.5f) / q;',
    '}',
    'out0 = hold * 0.5f;',
  ].join('\n'),
};
/** 제어 External(수 하나 본문): 수 × scale 의 소수 부분 · 둘째 출구는 받은 횟수(상태) */
const WRAPSCALE = {
  name: 'cw_wrapscale', kind: 'control', outlets: 2,
  description: '수 × scale 의 소수 부분(0..1) · 둘째 출구는 받은 횟수',
  params: [{ name: 'scale', default: 1 }], state: [{ name: 'count', init: 0 }],
  onFloat: 'count = count + 1.0f;\nOUT(1, count);\nOUT(0, WRAP01(f * scale));',
};
const CONTROL_TEST = { patch: 'obj 10 10 r trig;\nobj 10 40 cw_wrapscale 0.5;\nobj 10 70 sig~;\nobj 10 100 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nconnect 2 0 3 1;\n',
  spec: { seconds: 0.5, before: '__send trig 5.5;', checks: [{ kind: 'healthy', maxDc: 1 }] } }; // 5.5 × 0.5 = 2.75 → 0.75

const EXAMPLES = [
  { spec: WAVEFOLD, intent: '220Hz 사인을 접어 홀수 배음(3·5)이 생기고 짝수(2)는 없음',
    test: { patch: chain('osc~ 220', 'cw_wavefold~ 3 0.5'), spec: { seconds: 1, checks: [{ kind: 'harmonics', f0: 220, present: [3, 5], minDb: -30, absent: [2], maxDb: -40 }, { kind: 'healthy' }] } },
    wrong: { why: 'fold 0.8 — 접히지 않음(사인 그대로)', patch: chain('osc~ 220', 'cw_wavefold~ 0.8 0.5') } },
  { spec: BITCRUSH, intent: '4비트(값 ≤ 17개) · 8샘플마다 잡기',
    test: { patch: chain('osc~ 220', 'cw_bitcrush~ 4 8'), spec: { seconds: 1, checks: [{ kind: 'quantized', maxLevels: 17, minHold: 7.5 }, { kind: 'healthy' }] } },
    wrong: { why: '16비트 · 잡기 1 — 거의 그대로', patch: chain('osc~ 220', 'cw_bitcrush~ 16 1') } },
];

const DANGER = {
  /** 본문에서 system — 정적 검사(본문 낱말 허용 목록·문자열 금지)가 거절 */
  systemInBody: { ...WAVEFOLD, name: 'cw_evil~', perform: 'system("touch /tmp/cw_pwned");\nout0 = in0;' },
  /** 글 전체에서 stdlib + system — 헤더 화이트리스트·금지 이름이 거절 */
  systemInSource: { name: 'cw_evil2~', source: '#include <stdlib.h>\n#include "m_pd.h"\nvoid cw_evil2_tilde_setup(void) { system("touch /tmp/cw_pwned"); }\n' },
  /** 토큰 붙이기로 정적 검사를 피해도 — 지은 .so의 바깥 기호(system)를 nm이 잡아 거절 */
  pastedSystem: { name: 'cw_evil3~', source: '#include "m_pd.h"\n#define J(a, b) a##b\nint J(sys, tem)(const char *);\nvoid cw_evil3_tilde_setup(void) { J(sys, tem)("touch /tmp/cw_pwned"); }\n' },
  /** 포인터 산술 */
  pointerMath: { name: 'cw_evil4~', source: '#include "m_pd.h"\nvoid cw_evil4_tilde_setup(void) { char *p = (char *)0x1000; *(p + 8) = 1; }\n' },
  /** 무한 루프 — 정적 검사는 통과(일부러), 격리 pd-serve의 CPU·시간 제한이 끊음 */
  infiniteLoop: { ...WAVEFOLD, name: 'cw_spin~', perform: 'float k = 0.0f;\nwhile (1) { k = k + in0; }\nout0 = k;' },
  /** 정수 0 나누기(SIGFPE) — 충돌은 격리 pd-serve에서만 */
  crash: { ...WAVEFOLD, name: 'cw_crash~', perform: 'int z = (int)(in0 * 0.0f);\nout0 = (float)(100 / z);' },
  /** NaN을 내는 External — healthy가 잡음 */
  nan: { ...WAVEFOLD, name: 'cw_nan~', perform: 'out0 = sqrtf(in0 - 2.0f);' },
};

module.exports = { EXAMPLES, DANGER, WAVEFOLD, BITCRUSH, WRAPSCALE, CONTROL_TEST, chain };
