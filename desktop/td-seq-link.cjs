'use strict';
// SEQ-LINK-01(사용자 2026-12-04 12:37 "서로 상호작용 되게"): 시퀀서 출력 beat·note(OSC /cw/seq/beat·/cw/seq/note → TD 7401)를 TD 다리가 받게 한다.
// 새로 만드는 다리(integrations/touchdesigner_setup.py)에는 처음부터 있고, 이미 만든 다리(/cw_probe)는 AI가 TD에 지을 때 이 조각이 한 번 채운다:
// 우리 COMP(/cw_probe) 안에 Constant CHOP seq_beat·seq_note가 없으면 만들고, 받기 콜백(receive_callbacks)의 LIMITS에 두 주소가 없으면 맨 앞에 더한다.
// 사람 네트워크는 건드리지 않음 · 있으면 그대로(두 번 돌려도 같음). 되돌리기 없음(다리의 받는 칸 — 지은 작품이 아님).
const TD_SEQ_ENSURE_PY = [
  "_cwp = op('/cw_probe')",
  'if _cwp is not None:',
  "    for _n in ('seq_beat', 'seq_note'):",
  '        if _cwp.op(_n) is None:',
  '            _c = _cwp.create(constantCHOP, _n)',
  '            _c.par.name0 = _n',
  '            _c.par.value0 = 0.0',
  "    _cb = _cwp.op('receive_callbacks')",
  "    if _cb is not None and '/cw/seq/beat' not in _cb.text and 'LIMITS = {' in _cb.text:",
  "        _cb.text = _cb.text.replace('LIMITS = {', \"LIMITS = {'/cw/seq/beat': ('seq_beat', 1.0), '/cw/seq/note': ('seq_note', 1.0), \", 1)",
].join('\n');
module.exports = { TD_SEQ_ENSURE_PY };
