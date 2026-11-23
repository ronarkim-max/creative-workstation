'use strict';
// Max 9 built-in Node for Max: no npm packages or global installs.
const max = require('max-api');
const socket = require('node:dgram').createSocket('udp4');
const prefix = Buffer.from('2f63772f616d6f756e7400002c660000', 'hex');
let observed = null;
max.addHandler('observed', value => { if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1) observed = value; });
socket.on('message', (packet, peer) => {
  if (peer.address !== '127.0.0.1') return;
  if (packet.length === 20 && packet.subarray(0, 16).equals(prefix)) {
    const value = packet.readFloatBE(16);
    if (Number.isFinite(value) && value >= 0 && value <= 1) max.outlet(value);
    return;
  }
  // Read-back reports the value that passed through the actual Max flonum object.
  if (packet.length > 512) return;
  try {
    const q = JSON.parse(packet.toString('utf8'));
    if (q.action === 'inspect' && typeof q.requestId === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(q.requestId)) {
      socket.send(Buffer.from(JSON.stringify({ requestId: q.requestId, target: 'max', value: observed })), peer.port, '127.0.0.1');
    }
  } catch { /* not a supported message */ }
});
// Max -> app (2026-11-04): the separate 'from_max' number box. Same /cw/amount float, sent to the app's own
// port 7413 only while the app has "Max 잇기" on. Values received above go to a different box, so nothing loops.
const APP_PORT = 7413;
max.addHandler('from_max', value => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) { max.post('CW: from_max must be 0..1'); return; }
  const packet = Buffer.alloc(20);
  prefix.copy(packet, 0);
  packet.writeFloatBE(value, 16);
  socket.send(packet, APP_PORT, '127.0.0.1');
});
socket.on('error', error => { max.post(`CW receiver stopped: ${error.code}`); socket.close(); });
socket.bind(7400, '127.0.0.1', () => max.post('CW loopback receiver ready on 7400'));
