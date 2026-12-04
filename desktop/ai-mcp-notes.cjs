'use strict';
// ai-mcp.cjs에서 나눔(파일 크기 상한 — 책임별: Claude에게 주는 프로그램 안내 글). 글은 그대로.
/** 앱 안 Pure Data 안내(지금 Pd 트랙 캔버스의 상자 수) */
const pdNote = (objects) => `- Pure Data (inside the app, a Pd track's canvas with ${objects} object(s) now — new objects get ids from ${objects}): call pd_init first, pd_read_canvas to see it, pd_create_object/pd_connect/pd_send_message … to build. Sound goes out through [dac~]; the sequencer sends [r cw_pitch] [r cw_vel] [r cw_gate]; values come in from Blender links as [r <name>] and from TouchDesigner as [r cw_td_<name>]; [s cw_out_<name>] is heard by the app but not yet forwarded to TD/Blender. Prefer pd_apply (many ops as ONE checked transaction — one undo step; dryRun to preview; spec to check the real sound, e.g. {checks:[{kind:"sine",hz:440}]}) or pd_run_code for big builds; read the verify result in its answer and fix if it failed`;
module.exports = { pdNote };
