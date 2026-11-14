// Creative Workstation — Max MCP agent, Node half (BACKGROUND-BUILD-01, 2026-11-08).
// Based on MaxMSP-MCP-Server's max_mcp_node.js (MIT, (c) 2025 Haokun Tian, Shuoyang Zheng; extended fork by ersatzben).
// Same messages as the original (command / request / response on namespace /mcp, port 5002), with two safety changes:
//   1. listens on 127.0.0.1 only (the original listened on every network interface), and
//   2. refuses any connection that carries a browser Origin header (the original allowed every origin: a web page in the
//      user's browser could have edited the patch). The MCP server (python-socketio + aiohttp) sends no Origin.
// No port change message (the original could move the server to any port). Started/stopped by the app through our bridge
// (cw_max_patch.js → this object's "script start" / "script stop"), never by loadbang.
const Max = require('max-api');
const http = require('node:http');
const { Server } = require('socket.io');

const HOST = '127.0.0.1';
const PORT = 5002;
const NAMESPACE = '/mcp';

const web = http.createServer((req, res) => { res.writeHead(404); res.end(); });
const io = new Server(web, {
  cors: { origin: false },
  allowRequest: (req, ok) => ok(null, !req.headers.origin && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)),
});
web.listen(PORT, HOST, () => Max.outlet('port', `listening on ${HOST}:${PORT}`));
web.on('error', (e) => Max.post(`cw_max_mcp_node: ${e.message}`));

function parse(str) {
  try { return JSON.parse(str); } catch (e) { Max.post(`cw_max_mcp_node: bad JSON from the patch (${e.message})`); return null; }
}

Max.addHandler('response', async (...msg) => {
  const data = parse(msg.join(''));
  if (data) io.of(NAMESPACE).emit('response', data);
});

io.of(NAMESPACE).on('connection', (socket) => {
  Max.post(`cw_max_mcp_node: MCP client connected (${socket.id})`);
  socket.on('command', (data) => Max.outlet('command', JSON.stringify(data)));
  socket.on('request', (data) => Max.outlet('command', JSON.stringify(data)));
  socket.on('disconnect', () => Max.post(`cw_max_mcp_node: MCP client left (${socket.id})`));
});
