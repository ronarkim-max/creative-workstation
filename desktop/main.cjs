'use strict';
// Creative Workstation desktop prototype shell. Loads the prebuilt Vite UI (built with base './')
// from resources/app/ui via file:, with no local HTTP server, no Node access and no network.
const { app, BrowserWindow, dialog, session } = require('electron');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

const UI_DIR = path.join(__dirname, 'ui');
const INDEX = path.join(UI_DIR, 'index.html');

// CSP assumption: Chromium file: responses carry no HTTP headers, and Electron's
// webRequest.onHeadersReceived is not reliably invoked for file:, so a header-based CSP
// is not set here. Network is instead restricted below by onBeforeRequest (file: inside
// ui/, blob:, data: only), which also blocks remote scripts. A defense-in-depth meta CSP
// can be added to the UI's index.html in a later approved change:
//   default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
//   img-src 'self' blob: data:; media-src 'self' blob: data:; connect-src 'self' blob: data:;
//   object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'
// Note: 'self' matching for file: origins is Chromium-specific and must be verified.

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

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Creative Workstation prototype',
    show: false,
    webPreferences: {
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
