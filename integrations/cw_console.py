"""SCRIPT-CONSOLE-01 (사용자 2026-11-09 18:21 제안 · 18:22 승인 · 18:24 넓힘): 앱 안 스크립트 콘솔의 프로그램 쪽 절반.

Blender 다리(blender_bridge.py)와 TouchDesigner 다리(touchdesigner_setup.py의 send_picture, 이 글은 /cw_probe/console_code
Text DAT 안에)가 같이 쓴다. 이 파일은 bpy·td를 모른다 — 다리가 이름 공간(namespace)과 기록 함수를 넘긴다.

하는 일: 앱이 이미 있는 연결(그림 TCP, 'CWC1' 명령 → 'CWK1' 답)로 보낸 {"console": {...}} 하나를 그 프로그램의 주 스레드에서
실행하고, 출력·오류·마지막 식의 값을 길이 상한으로 잘라 돌려준다.

신뢰 경계(앱이 보낸 요청만): 요청마다 mac = HMAC-SHA256(link-token, "cw-console-v1\\n" + id + "\\n" + by + "\\n" + limit + "\\n" + code).
link-token은 앱이 켤 때마다 새로 만드는 비밀 값(~/Documents/Creative-Workstation/link-token, desktop/link-token.cjs) — 그 파일을 모르는
프로그램(다른 계정·포트를 먼저 잡은 프로그램)은 이 길로 코드를 넣을 수 없다. 같은 id는 두 번 실행하지 않는다(다시 보내기 막음).
비밀 값 파일이 없으면 콘솔은 닫힌 채(옛 앱·시험).

시간 한도·멈추기: sys.settrace로 Python 줄마다 시계를 보고, 한도를 넘거나 앱이 멈추기를 눌렀으면(같은 폴더 console-stop 파일에
그 id가 한 줄로, 0.2초마다 확인) 실행을 끊는다. 한계(정직하게): C로 된 긴 호출 하나(예: 렌더 한 번, 큰 bpy.ops) 안에서는 끊지 못하고 그 호출이
끝난 뒤에 끊는다 · 스크립트가 맨 except:로 잡으면 계속 갈 수 있다 · 줄마다 확인하므로 Python 코드가 느려진다.
되돌리기: 앱은 스크립트가 무엇을 바꾸는지 다 알 수 없다 — 되돌리기 없음(앱 화면이 실행 전에 그렇게 말한다).
"""
import ast
import collections
import hashlib
import hmac
import io
import os
import re
import sys
import time
import traceback

MAC_PREFIX = 'cw-console-v1'
CODE_MAX = 100000          # 글자
OUT_MAX = 32000            # 출력·오류 각각 글자
VALUE_MAX = 4000           # 마지막 식 값(repr)
LIMIT_MAX = 600            # 초
STOP_EVERY = 0.2           # 멈추기 파일을 보는 간격(초)
ID = re.compile(r'c[0-9a-f]{8,32}')
MAC = re.compile(r'[0-9a-f]{64}')


def _home(home=None):
    return home if home is not None else os.path.expanduser('~')


def token_path(home=None):
    return os.path.join(_home(home), 'Documents', 'Creative-Workstation', 'link-token')


def stop_path(home=None):
    return os.path.join(_home(home), 'Documents', 'Creative-Workstation', 'console-stop')


def read_token(home=None):
    try:
        with open(token_path(home), encoding='ascii') as handle:
            token = handle.read().strip()
    except (OSError, ValueError):
        return None
    return token if re.fullmatch(r'[0-9a-f]{64}', token) else None


def read_stop(home=None):
    '''The ids the app asked to stop (one per line; the app writes them when the person presses stop).'''
    try:
        with open(stop_path(home), encoding='ascii') as handle:
            return handle.read(4096)
    except (OSError, ValueError):
        return ''


def mac_of(token, run_id, by, limit, code):
    message = '\n'.join([MAC_PREFIX, run_id, by, str(limit), code]).encode('utf-8')
    return hmac.new(token.encode('ascii'), message, hashlib.sha256).hexdigest()


class _Bounded(io.TextIOBase):
    '''stdout/stderr 대신: 상한까지만 모으고 넘친 글자 수를 센다(실행 중 콘솔이 깨진 프로그램에서도 print가 던지지 않음).'''

    def __init__(self, limit):
        super().__init__()
        self.parts, self.size, self.cut, self.limit = [], 0, 0, limit

    def writable(self):
        return True

    def write(self, text):
        text = str(text)
        room = self.limit - self.size
        if room > 0:
            self.parts.append(text[:room])
            self.size += min(len(text), room)
        self.cut += max(0, len(text) - max(room, 0))
        return len(text)

    def flush(self):
        pass

    def value(self):
        return ''.join(self.parts)


class Stopped(BaseException):
    '''BaseException: 스크립트의 `except Exception:`이 시간 한도·멈추기를 삼키지 않게(맨 except:는 못 막음 — 위 한계).'''


class Console:
    '''한 다리(프로그램) 하나에 하나. namespace는 첫 실행 때 한 번 만들고 이어 쓴다(파이썬 콘솔처럼 변수가 남음).'''

    def __init__(self, make_namespace, log=None, token=read_token, stop=read_stop, clock=time.monotonic):
        self.make_namespace, self.log = make_namespace, log or (lambda level, text: None)
        self.token, self.stop, self.clock = token, stop, clock
        self.namespace = None
        self.seen = collections.deque(maxlen=256)
        self.runs = 0

    def handle(self, request):
        '''{"id","code","by","limit","mac"} → (실행했나, 거절 이유, 결과 data). 거절이면 아무것도 실행하지 않았다.'''
        if not isinstance(request, dict) or sorted(request) != ['by', 'code', 'id', 'limit', 'mac']:
            return (False, 'console request has the wrong shape', None)
        run_id, code, by, limit, mac = request['id'], request['code'], request['by'], request['limit'], request['mac']
        if not (isinstance(run_id, str) and ID.fullmatch(run_id)):
            return (False, 'console id has the wrong shape', None)
        if not (isinstance(code, str) and 0 < len(code) <= CODE_MAX):
            return (False, 'console code must be 1..%d characters' % CODE_MAX, None)
        if by not in ('person', 'ai'):
            return (False, 'console "by" must be person or ai', None)
        if not (isinstance(limit, int) and not isinstance(limit, bool) and 1 <= limit <= LIMIT_MAX):
            return (False, 'console limit must be 1..%d seconds' % LIMIT_MAX, None)
        if not (isinstance(mac, str) and MAC.fullmatch(mac)):
            return (False, 'console mac has the wrong shape', None)
        token = self.token()
        if token is None:
            return (False, 'no link token in this program - the console stays closed (start the app first)', None)
        if not hmac.compare_digest(mac_of(token, run_id, by, limit, code), mac):
            self.log('warn', 'console: refused a request that was not signed with this app\'s link token (%s)' % run_id)
            return (False, 'console request is not signed by this app - not run', None)
        if run_id in self.seen:
            return (False, 'this console request was already run - not run again', None)
        self.seen.append(run_id)
        data = self.run(run_id, code, by, limit)
        self.log('error' if data['result'] != 'ok' else 'info', 'console %s by %s: %s in %d ms%s' % (
            run_id, by, data['result'], data['ms'], (' - ' + data['err'].strip().splitlines()[-1][:160]) if data['err'].strip() else ''))
        return (True, '', data)

    def run(self, run_id, code, by, limit):
        if self.namespace is None:
            self.namespace = dict(self.make_namespace())
            self.namespace.setdefault('__name__', 'cw_console')
        out, err = _Bounded(OUT_MAX), _Bounded(OUT_MAX)
        clock, started = self.clock, self.clock()
        deadline, state = started + limit, {'next': started + STOP_EVERY, 'why': None}

        def tracer(frame, event, arg):
            now = clock()
            if now > deadline:
                state['why'] = 'timeout'
                raise Stopped('time limit %d s' % limit)
            if now >= state['next']:
                state['next'] = now + STOP_EVERY
                if run_id in str(self.stop()).split():
                    state['why'] = 'stopped'
                    raise Stopped('stopped from the app')
            return tracer

        value, result = None, 'ok'
        old_out, old_err, old_trace = sys.stdout, sys.stderr, sys.gettrace()
        sys.stdout, sys.stderr = out, err
        sys.settrace(tracer)
        try:
            # Like Python's own console: when the last statement is an expression, its value is shown (the rest runs first).
            tree = ast.parse(code, '<cw console>', 'exec')
            tail = ast.Expression(tree.body.pop().value) if tree.body and isinstance(tree.body[-1], ast.Expr) else None
            exec(compile(tree, '<cw console>', 'exec'), self.namespace)  # noqa: S102 - the person's (or a permitted AI's) own script, signed by the app
            if tail is not None:
                answer = eval(compile(tail, '<cw console>', 'eval'), self.namespace)  # noqa: S307 - same
                if answer is not None:
                    value = repr(answer)
        except Stopped as stop:
            result = state['why'] or 'stopped'
            err.write('%s: %s\n' % (result, stop))
        except BaseException:  # noqa: BLE001 - SystemExit/KeyboardInterrupt from a script must not stop the program either
            result = 'error'
            err.write(traceback.format_exc(limit=8))
        finally:
            sys.settrace(old_trace)
            sys.stdout, sys.stderr = old_out, old_err
        self.runs += 1
        data = {'id': run_id, 'by': by, 'result': result, 'out': out.value(), 'err': err.value(),
                'ms': int(round((clock() - started) * 1000)), 'cut': out.cut + err.cut}
        if value is not None:
            data['value'] = value[:VALUE_MAX]
            data['cut'] += max(0, len(value) - VALUE_MAX)
        return data
