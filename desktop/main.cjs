'use strict';
// Creative Workstation desktop prototype shell. Loads the prebuilt Vite UI (built with base './')
// from resources/app/ui via file:, with no UI server or renderer Node/network access.
// Validated IPC delegates only fixed localhost connections to the main process.
const { app, BrowserWindow, dialog, session, ipcMain } = require('electron');
const connections = require('./connections.cjs');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');

const UI_DIR = path.join(__dirname, 'ui');
const INDEX = path.join(UI_DIR, 'index.html');

// CSP assumption: Chromium file: responses carry no HTTP headers, and Electron's
// webRequest.onHeadersReceived is not reliably invoked for file:, so a header-based CSP
// is not set here. Network is instead restricted below by onBeforeRequest (file: inside
// ui/, blob:, data: only), which also blocks remote scripts. desktop-package.ps1
// injects a meta CSP (including connect-src 'none') into the bundled entry page.

function isInsideUi(fileUrl) {
  try {
    // path.relative is case-insensitive on win32; query/hash are ignored by fileURLToPath.
    const rel = path.relative(UI_DIR, path.resolve(fileURLToPath(fileUrl)));
    return rel === '' || (rel.split(path.sep)[0] !== '..' && !path.isAbsolute(rel));
  } catch {
    return false;
  }
}

function isAllowedUrl(url) {
  let protocol;
  try {
    protocol = new URL(url).protocol;
  } catch {
    return false;
  }
  if (protocol === 'blob:' || protocol === 'data:') return true;
  return protocol === 'file:' && isInsideUi(url);
}

function hardenSession(ses) {
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isAllowedUrl(details.url) });
  });
  // Existing renderer Blob JSON download: always ask where to save (no savePath is set, so
  // nothing is written silently). The Windows native Save dialog asks before overwriting.
  ses.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({
      title: 'Save file',
      defaultPath: path.join(app.getPath('downloads'), item.getFilename()),
    });
  });
}

// Applies to every webContents, including any created unexpectedly.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const blockExternal = (event, url) => {
    if (!url.startsWith('file:') || !isInsideUi(url)) event.preventDefault();
  };
  contents.on('will-navigate', blockExternal);
  contents.on('will-redirect', blockExternal);
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

let mainWindow = null;

// file: origins are opaque, so require this exact window, its top frame, and entry file.
function assertTrustedFrame(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents || !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(INDEX).href) {
    throw new Error('허용되지 않은 연결 요청입니다.');
  }
}

for (const [channel, method] of [['cw:local-ai', 'askLocalAI'], ['cw:osc', 'sendOsc'], ['cw:motion', 'streamMotion'], ['cw:blender', 'blenderRequest']]) {
  ipcMain.handle(channel, (event, payload) => {
    assertTrustedFrame(event);
    return connections[method](payload);
  });
}

// TD -> us live link: start/stop are request/response IPC; each value then arrives as a push
// (cw:td-value) rather than a reply, since values keep coming after start() has already resolved.
ipcMain.handle('cw:td-link-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  return connections.startTdLink((value) => { if (!sender.isDestroyed()) sender.send('cw:td-value', value); });
});
ipcMain.handle('cw:td-link-stop', (event) => {
  assertTrustedFrame(event);
  return connections.stopTdLink();
});

// Max -> us live link: same shape (cw:max-value push channel).
ipcMain.handle('cw:max-link-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  return connections.startMaxLink((value) => { if (!sender.isDestroyed()) sender.send('cw:max-value', value); });
});
ipcMain.handle('cw:max-link-stop', (event) => {
  assertTrustedFrame(event);
  return connections.stopMaxLink();
});

// Blender -> us live link: same shape as the TD link above (cw:blender-value push channel).
ipcMain.handle('cw:blender-link-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  return connections.startBlenderLink((value) => { if (!sender.isDestroyed()) sender.send('cw:blender-value', value); });
});
ipcMain.handle('cw:blender-link-stop', (event) => {
  assertTrustedFrame(event);
  return connections.stopBlenderLink();
});

// TD picture (VISUAL-01): forward only the newest frame, at most ~30 per second, so a fast TD can never
// flood the renderer; older undelivered frames are simply replaced.
const PICTURE_MIN_INTERVAL_MS = 1000 / 30;
let pictureTimer = null;
function stopPictureForwarding() { if (pictureTimer) { clearTimeout(pictureTimer); pictureTimer = null; } }
ipcMain.handle('cw:td-picture-start', (event) => {
  assertTrustedFrame(event);
  const sender = event.sender;
  let latest = null, lastSent = 0;
  const flush = () => {
    pictureTimer = null;
    if (!latest || sender.isDestroyed()) return;
    sender.send('cw:td-frame', latest);
    latest = null; lastSent = Date.now();
  };
  return connections.startTdPicture(
    (jpeg) => {
      latest = new Uint8Array(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength);
      if (!pictureTimer) pictureTimer = setTimeout(flush, Math.max(0, PICTURE_MIN_INTERVAL_MS - (Date.now() - lastSent)));
    },
    (state) => { if (!sender.isDestroyed()) sender.send('cw:td-picture-state', state); },
    (structure) => { if (!sender.isDestroyed()) sender.send('cw:td-structure', structure); }, // already validated; TD sends only on change
    (thumb) => { if (!sender.isDestroyed()) sender.send('cw:td-thumb', { path: thumb.path, jpeg: new Uint8Array(thumb.jpeg.buffer, thumb.jpeg.byteOffset, thumb.jpeg.byteLength) }); }, // TD caps these at 8/s
  );
});
ipcMain.handle('cw:td-picture-stop', (event) => {
  assertTrustedFrame(event);
  stopPictureForwarding();
  return connections.stopTdPicture();
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Creative Workstation prototype',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  const win = mainWindow;
  win.on('page-title-updated', (event) => event.preventDefault());
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = ERR_ABORTED (superseded navigation)
    // Local-only message; the window may still be hidden, so quit rather than leave it invisible.
    dialog.showErrorBox(
      'Creative Workstation could not load',
      'The interface failed to load (' + description + ', code ' + code + ').\n' + url +
        '\n\nCheck that resources/app/ui/index.html exists and was built with a relative base.'
    );
    app.quit();
  });
  // Failures are reported by did-fail-load above; avoid an unhandled rejection.
  win.loadFile(INDEX).catch(() => {});
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on('will-quit', () => { connections.closeMotionStream(); connections.stopTdLink(); connections.stopMaxLink(); connections.stopBlenderLink(); stopPictureForwarding(); connections.stopTdPicture(); });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.whenReady().then(() => {
    hardenSession(session.defaultSession);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}
