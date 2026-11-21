"""TD-BACK-01 시험 도우미: Tidewell 빌드 글이 TD 안에 넣는 진짜 'frame' DAT 글(send_back)을 가짜 TD 위에서 꺼내 진짜 UDP로 보낸다.
desktop/td-back.test.cjs가 이것을 python3로 부르고, 데스크톱의 진짜 받기 코드(desktop/td-back.cjs)가 받는지 본다.
    python3 integrations/tests/td_back_sender.py <포트> 이름=값 [이름=값 …]
표준 출력: 보낸 이름 목록(JSON). 규칙에 안 맞는 이름·값은 TD 쪽 글이 보내지 않는다(그것도 시험 대상).
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fake_td import FakeTD  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
BUILD = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'td' / 'build_tidewell_td.py'


def frame_globals():
    td = FakeTD()
    td.run_text(BUILD.read_text(encoding='utf-8'), td.root, str(BUILD))
    return td, td.run_dat('/tidewell/frame')


def main(argv):
    port = int(argv[0])
    values = {}
    for pair in argv[1:]:
        name, _, raw = pair.partition('=')
        values[name] = float(raw) if raw not in ('true', 'false') else raw == 'true'
    _, g = frame_globals()
    g['PORT'] = port
    print(json.dumps(g['send_back'](values)))


if __name__ == '__main__':
    main(sys.argv[1:])
