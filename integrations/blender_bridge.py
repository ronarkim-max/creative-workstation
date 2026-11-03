'''CW Blender bridge for CONNECT-001 (provisional thin adapter, not the core engine).

Listens on UDP 127.0.0.1:7402 for whitelisted JSON requests (inspect / set) and
drives one dedicated object, CW_Probe, that this script creates. It never
evaluates code, never reads or writes files and never deletes objects.

Interactive: open a dedicated factory scene (File > New > General), then run this
script from the Text Editor; it registers a main-thread timer.
Headless:   blender --background --factory-startup --python-exit-code 1 --python integrations/blender_bridge.py -- --headless-probe
            serves for up to 120 s, then exits.
Limitations: one bridge per Blender session (port 7402 is exclusive); loading
another .blend stops the timer, so restart Blender to serve again.
'''
import argparse
import atexit
import json
import socket
import sys
import time

import bpy

HOST, PORT = '127.0.0.1', 7402
MAX_PACKET = 8192
MAX_PACKETS_PER_TICK = 16
TICK_SECONDS = 0.05
HEADLESS_SECONDS = 120
HEADLESS_SLEEP = 0.02
PROBE_NAME = 'CW_Probe'
MARKER_KEY, MARKER_VALUE = 'cw_bridge', 'CONNECT-001'
VALUE_KEY = 'cw_amount'
ACTIONS = {'inspect': {'requestId', 'action'}, 'set': {'requestId', 'action', 'value'}}


class BridgeError(Exception):
    '''Expected, user-safe failure; its message is sent back (bounded).'''


def is_unit(value):
    # Comparisons reject NaN and infinities; bool is excluded explicitly.
    return isinstance(value, (int, float)) and not isinstance(value, bool) and 0 <= value <= 1


def apply_value(obj, value):
    obj[VALUE_KEY] = float(value)
    s = 0.5 + 2.0 * value
    obj.scale = (s, s, s)


def create_probe():
    if PROBE_NAME in bpy.data.objects:
        raise BridgeError('an object named CW_Probe already exists; refusing to touch it')
    h = 0.5
    verts = [(x, y, z) for x in (-h, h) for y in (-h, h) for z in (-h, h)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh = bpy.data.meshes.new(PROBE_NAME + '_Mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(PROBE_NAME, mesh)
    bpy.context.scene.collection.objects.link(obj)
    # Keep the probe separate from the factory cube so every scale is visible.
    obj.location = (3.0, 0.0, 0.0)
    obj[MARKER_KEY] = MARKER_VALUE
    apply_value(obj, 0.0)


def get_probe():
    obj = bpy.data.objects.get(PROBE_NAME)
    if obj is None or obj.get(MARKER_KEY) != MARKER_VALUE:
        raise BridgeError('CW_Probe is missing or was not created by this bridge')
    return obj


def handle_packet(data):
    '''Validate one request against the whitelist and return the reply dict.'''
    request_id = None
    try:
        if len(data) > MAX_PACKET:
            raise BridgeError('packet exceeds 8192 bytes')
        try:
            msg = json.loads(data.decode('utf-8'))
        except ValueError:  # covers UnicodeDecodeError and JSONDecodeError
            raise BridgeError('packet is not UTF-8 JSON') from None
        if not isinstance(msg, dict):
            raise BridgeError('request must be a JSON object')
        rid = msg.get('requestId')
        if not isinstance(rid, str) or not 1 <= len(rid) <= 128:
            raise BridgeError('requestId must be a string of 1-128 characters')
        request_id = rid
        action = msg.get('action')
        if not isinstance(action, str) or action not in ACTIONS:
            raise BridgeError('action must be inspect or set')
        if set(msg) != ACTIONS[action]:
            raise BridgeError('unexpected or missing fields for this action')
        obj = get_probe()
        if action == 'set':
            if not is_unit(msg['value']):
                raise BridgeError('value must be a finite number in [0, 1]')
            apply_value(obj, msg['value'])
        actual = obj.get(VALUE_KEY)
        if not is_unit(actual):
            raise BridgeError('stored cw_amount is invalid')
        return {'requestId': request_id, 'ok': True, 'object': PROBE_NAME, 'value': float(actual)}
    except BridgeError as err:
        return {'requestId': request_id, 'ok': False, 'error': str(err)[:200]}
    except Exception:  # never leak tracebacks to the network
        return {'requestId': request_id, 'ok': False, 'error': 'internal bridge error'}


class Bridge:
    def __init__(self):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            self.sock.bind((HOST, PORT))
            self.sock.setblocking(False)
            create_probe()
        except BaseException:
            self.sock.close()
            raise

    def tick(self):
        '''Serve up to 16 queued packets on the main thread; None stops the timer.'''
        if self.sock is None:
            return None
        for _ in range(MAX_PACKETS_PER_TICK):
            try:
                data, addr = self.sock.recvfrom(MAX_PACKET + 1)
            except BlockingIOError:
                break
            except OSError:
                continue  # e.g. Windows ICMP reset or oversize datagram: drop it
            if addr[0] != HOST:
                continue
            reply = json.dumps(handle_packet(data)).encode('utf-8')
            try:
                self.sock.sendto(reply, addr)
            except OSError:
                pass  # requester gone; UDP is best-effort
        return TICK_SECONDS

    def close(self):
        if self.sock is not None:
            self.sock.close()
            self.sock = None


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser(prog='blender_bridge.py')
    parser.add_argument('--headless-probe', action='store_true', help='serve for up to 120 s inside blender --background')
    return parser.parse_args(argv)


def fail(message):
    print('CW bridge ERROR: ' + message, file=sys.stderr, flush=True)
    if bpy.app.background:
        sys.exit(1)  # never sys.exit in the UI: it could close the user session


def main():
    args = parse_args()
    if args.headless_probe != bool(bpy.app.background):
        return fail('--headless-probe is required with, and only allowed in, blender --background')
    try:
        bridge = Bridge()
    except (BridgeError, OSError) as err:
        return fail(str(err))
    print('READY', flush=True)
    if args.headless_probe:
        # Timers do not run in background mode, so service our own bounded loop.
        deadline = time.monotonic() + HEADLESS_SECONDS
        try:
            while time.monotonic() < deadline:
                bridge.tick()
                time.sleep(HEADLESS_SLEEP)
        finally:
            bridge.close()
    else:
        atexit.register(bridge.close)
        bpy.app.timers.register(bridge.tick, first_interval=TICK_SECONDS)


if __name__ == '__main__':
    main()
