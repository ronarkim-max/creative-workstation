"""CW Bridge.amxd(Max for Live MIDI 이펙트) 만들기 — 패치 JSON을 Live 장치 파일 틀(ampf/meta/ptch)에 담는다.
    python3 integrations/live-max/make_amxd.py
장치 안: [live.thisdevice] → [js cw_live.js](Live API) ⇄ [node.script cw_max_net.js 7423](앱과 TCP) · js 둘째 출구 → 노트 → MIDI out ·
트랙의 MIDI는 그대로 통과([midiin] → [midiout]). js·node 파일은 이 .amxd와 같은 폴더에 둔다(Max가 장치 폴더에서 찾음 — 실앱 확인 필요).
ASSUMPTION: 파일 틀은 얼린(frozen) 적 없는 장치의 흔한 모양 — 진짜 Live 12에서 열리는지 확인 전(REAL_APP_CHECKLIST)."""
import json
import pathlib
import struct

B, L = [], []


def box(id, cls, rect, text=None, **kw):
    b = {'id': id, 'maxclass': cls, 'patching_rect': rect}
    if text is not None:
        b['text'] = text
    b.update(kw)
    B.append({'box': b})


def line(a, ao, b, bi):
    L.append({'patchline': {'source': [a, ao], 'destination': [b, bi]}})


box('title', 'comment', [10, 5, 420, 20], 'Creative Workstation Bridge — 127.0.0.1:7423 · 앱을 켜면 저절로 붙어요')
box('dev', 'newobj', [10, 35, 100, 22], 'live.thisdevice')
box('tbb', 'newobj', [10, 65, 40, 22], 't b b')
box('start', 'message', [120, 65, 80, 22], 'script start')
# LIVE-REATTACH-01: @restart 1(Max가 처리기 안 오류로 멈춘 다리를 다시 켬) · 이름 'node' = cw_live.js 지킴이가 이 상자를 찾음
box('node', 'newobj', [120, 100, 260, 22], 'node.script cw_max_net.js 7423 @restart 1', varname='node')
box('live', 'newobj', [10, 140, 120, 22], 'js cw_live.js')
box('unpack', 'newobj', [10, 180, 80, 22], 'unpack 0 0 0')
box('make', 'newobj', [10, 210, 100, 22], 'makenote 100 250')
box('pack', 'newobj', [10, 240, 60, 22], 'pack 0 0')
box('fmt', 'newobj', [10, 270, 80, 22], 'midiformat')
box('in', 'newobj', [200, 210, 50, 22], 'midiin')
box('out', 'newobj', [200, 300, 60, 22], 'midiout')
line('dev', 0, 'tbb', 0); line('tbb', 1, 'start', 0); line('tbb', 0, 'live', 0); line('start', 0, 'node', 0)
line('node', 0, 'live', 0); line('live', 0, 'node', 0)
line('live', 1, 'unpack', 0); line('unpack', 0, 'make', 0); line('unpack', 1, 'make', 1); line('unpack', 2, 'make', 2)
line('make', 0, 'pack', 0); line('make', 1, 'pack', 1); line('pack', 0, 'fmt', 0); line('fmt', 0, 'out', 0); line('in', 0, 'out', 0)
patcher = {'patcher': {'fileversion': 1, 'appversion': {'major': 9, 'minor': 0, 'revision': 0, 'architecture': 'x64', 'modernui': 1},
                       'classnamespace': 'box', 'rect': [100, 100, 480, 340], 'openinpresentation': 0, 'boxes': B, 'lines': L,
                       'dependency_cache': [{'name': 'cw_live.js', 'type': 'TEXT', 'implicit': 1}, {'name': 'cw_max_net.js', 'type': 'TEXT', 'implicit': 1}],
                       'latency': 0, 'project': {'version': 1, 'creationdate': 3590052493, 'modificationdate': 3590052493, 'viewrect': [0, 0, 300, 500], 'autoorganize': 1, 'hideprojectwindow': 1, 'showdependencies': 1, 'autolocalize': 0, 'contents': {'patchers': {}, 'code': {}}, 'layout': {}, 'searchpath': {}, 'detailsvisible': 0, 'amxdtype': 1835887981, 'readonly': 0, 'devpathtype': 0, 'devpath': '.', 'sortmode': 0, 'viewmode': 0}}}
body = json.dumps(patcher, ensure_ascii=False, indent='\t').encode('utf-8') + b'\n\x00'
data = b'ampf' + struct.pack('<I', 4) + b'mmmm' + b'meta' + struct.pack('<I', 4) + struct.pack('<I', 0) + b'ptch' + struct.pack('<I', len(body)) + body
out = pathlib.Path(__file__).resolve().parent / 'CW Bridge.amxd'
out.write_bytes(data)
print(out, len(data))
