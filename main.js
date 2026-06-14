const { app, BrowserWindow, ipcMain, Notification, shell, webContents } = require('electron');
const fs = require('fs');
const path = require('path');

let mainWindow;
const recordings = new Map();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 950,
    backgroundColor: '#0b1220',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true
    }
  });

  mainWindow.loadFile('index.html');
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

ipcMain.handle('get-app-metrics', () => app.getAppMetrics().map(m => ({
  pid: m.pid,
  type: m.type,
  cpu: m.cpu,
  memory: m.memory
})));

ipcMain.handle('notify', (_event, { title, body }) => {
  if (Notification.isSupported()) new Notification({ title, body }).show();
  return true;
});

ipcMain.handle('open-floating', (_event, { title, url }) => {
  const floating = new BrowserWindow({
    width: 680,
    height: 480,
    alwaysOnTop: true,
    title: `Floating - ${title}`,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  floating.loadURL(url);
  return true;
});

ipcMain.handle('crash-webcontents', (_event, wcId) => {
  const wc = webContents.fromId(wcId);
  if (wc) wc.forcefullyCrashRenderer();
  return true;
});

ipcMain.handle('capture-webcontents', async (_event, { wcId, appName }) => {
  const wc = webContents.fromId(wcId);
  if (!wc) throw new Error('webContents not found');
  const img = await wc.capturePage();
  const dir = path.join(app.getPath('desktop'), 'electron-control-center-captures');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${safe(appName)}-${Date.now()}.png`);
  fs.writeFileSync(file, img.toPNG());
  shell.showItemInFolder(file);
  return file;
});

ipcMain.handle('start-recording', (_event, { wcId, appName }) => {
  if (recordings.has(wcId)) return { already: true };
  const dir = path.join(app.getPath('desktop'), 'electron-control-center-recordings', `${safe(appName)}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  let frame = 0;
  const timer = setInterval(async () => {
    try {
      const wc = webContents.fromId(wcId);
      if (!wc || wc.isDestroyed()) return;
      const img = await wc.capturePage();
      fs.writeFileSync(path.join(dir, `frame-${String(frame++).padStart(3, '0')}.png`), img.toPNG());
    } catch {}
  }, 1000);
  recordings.set(wcId, { timer, dir });
  return { dir };
});

ipcMain.handle('stop-recording', (_event, wcId) => {
  const rec = recordings.get(wcId);
  if (!rec) return null;
  clearInterval(rec.timer);
  recordings.delete(wcId);
  shell.openPath(rec.dir);
  return rec.dir;
});

function safe(s) { return String(s).replace(/[^a-z0-9-_]+/gi, '-').slice(0, 40); }
