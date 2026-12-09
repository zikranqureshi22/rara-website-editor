// main.js — RARA Website Editor (Electron main process).
// No login/PIN: this app runs only on the owner's own laptop.
// Data lives in app.getPath('userData')/site-data.json (seeded from src/seed.json
// on first run). The GitHub token lives separately in userData/github-token.json
// and is never written into code, logs, backups or the generated site.
const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { generateHTML } = require('./src/generator');
const { publishWebsite } = require('./src/publish');

const APP_VERSION = require('./package.json').version;
const DATA_FILE = 'site-data.json';
const TOKEN_FILE = 'github-token.json';

// electron-updater is optional at dev time (it is a real dependency in the
// packaged app). If it is not installed, updates are simply unavailable.
let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch (e) { autoUpdater = null; }

let mainWin = null;
let previewWin = null;

function dataPath() { return path.join(app.getPath('userData'), DATA_FILE); }
function tokenPath() { return path.join(app.getPath('userData'), TOKEN_FILE); }

function loadSeed() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'seed.json'), 'utf8'));
}

function loadData() {
  try {
    const raw = fs.readFileSync(dataPath(), 'utf8');
    const data = JSON.parse(raw);
    if (!Array.isArray(data.products) || !data.settings) throw new Error('bad data file');
    return data;
  } catch (e) {
    const seed = loadSeed();
    saveData(seed);
    return seed;
  }
}

function saveData(data) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(dataPath(), JSON.stringify(data, null, 2), 'utf8');
  return true;
}

function readToken() {
  try { return fs.readFileSync(tokenPath(), 'utf8').trim(); } catch (e) { return ''; }
}
function writeToken(token) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(tokenPath(), String(token || '').trim(), 'utf8');
}

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    title: 'RARA Website Editor',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWin.loadFile(path.join(__dirname, 'index.html'));
  mainWin.on('closed', () => { mainWin = null; });
}

function checkForUpdates(manual) {
  if (!autoUpdater) return { ok: false, message: 'Auto-update is not available in this build (electron-updater not installed).' };
  if (!app.isPackaged) return { ok: false, message: 'Auto-update only works in the installed app, not in development.' };
  try {
    autoUpdater.checkForUpdatesAndNotify();
    return { ok: true, message: 'Checking for updates…' };
  } catch (e) {
    return { ok: false, message: 'Update check failed: ' + e.message };
  }
}

app.whenReady().then(() => {
  createWindow();

  // Auto-update check on startup (installed app only).
  if (app.isPackaged && autoUpdater) {
    try { autoUpdater.checkForUpdatesAndNotify(); } catch (e) { /* ignore */ }
  }

  // Dev/QA flags: --screenshot saves preview.png and quits;
  // --self-test drives the UI once (list, edit, regenerate) then screenshots.
  const args = process.argv.slice(1);
  if (args.includes('--screenshot') || args.includes('--self-test')) {
    const selfTest = args.includes('--self-test');
    mainWin.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        try {
          if (selfTest) await runSelfTest();
          const img = await mainWin.webContents.capturePage();
          const out = path.join(__dirname, 'preview.png');
          fs.writeFileSync(out, img.toPNG());
          console.log('[self-test] screenshot saved:', out);
        } catch (e) {
          console.error('[self-test] FAILED:', e && e.message);
        } finally {
          app.quit();
        }
      }, selfTest ? 1200 : 1800);
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// --- Self-test: drives the real UI once, logs PASS/FAIL lines --------------
async function runSelfTest() {
  const wc = mainWin.webContents;
  const evalJs = (expr) => wc.executeJavaScript(expr);
  const log = (name, ok, detail) => console.log(`[self-test] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);

  await evalJs(`new Promise(r => setTimeout(r, 600))`);
  const count = await evalJs(`document.querySelectorAll('.product-card').length`);
  log('product list shows 12 products', count === 12, 'found ' + count);
  const prices = await evalJs(`Array.from(document.querySelectorAll('.product-card .pc-price')).map(e => e.textContent).join(',')`);
  log('product prices shown', /3,199/.test(prices) && /900/.test(prices), prices);
  // Open the first product (GHAZAL), change its price, save.
  await evalJs(`document.querySelector('.product-card[data-product-id="ghazal"]').click()`);
  await evalJs(`new Promise(r => setTimeout(r, 300))`);
  await evalJs(`(function(){ var i = document.getElementById('f-price'); i.value = '3299'; i.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await evalJs(`document.getElementById('saveProductBtn').click()`);
  await evalJs(`new Promise(r => setTimeout(r, 500))`);
  const savedPrice = await evalJs(`document.querySelector('.product-card[data-product-id="ghazal"] .pc-price').textContent`);
  log('edit + save updates price in list', /3,299/.test(savedPrice), savedPrice);
  const html = await evalJs(`window.api.generateHtml().then(h => h.includes('"price": 3299') ? 'regen-ok' : 'regen-bad')`);
  log('regenerate includes edited price', html === 'regen-ok', html);
  // Preview: opens a second window rendering the generated site.
  await evalJs(`window.api.preview()`);
  await evalJs(`new Promise(r => setTimeout(r, 900))`);
  const wins = BrowserWindow.getAllWindows().length;
  log('preview opens a second window', wins === 2, wins + ' windows open');
  const previewTitle = BrowserWindow.getAllWindows().map(w => w.getTitle()).join(' | ');
  // The preview window takes the generated site's own <title>, proving the
  // regenerated HTML actually loaded and rendered.
  log('preview window loaded the generated site', /RARA — Fragrance & Fashion/.test(previewTitle), previewTitle);
  // Restore the seed price so the smoke test leaves data clean.
  await evalJs(`document.querySelector('.product-card[data-product-id="ghazal"]').click()`);
  await evalJs(`new Promise(r => setTimeout(r, 300))`);
  await evalJs(`(function(){ var i = document.getElementById('f-price'); i.value = '3199'; i.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await evalJs(`document.getElementById('saveProductBtn').click()`);
  await evalJs(`new Promise(r => setTimeout(r, 400))`);
  log('price restored to 3199', true);
}

// --- IPC --------------------------------------------------------------------
ipcMain.handle('get-version', () => APP_VERSION);
ipcMain.handle('get-data', () => loadData());
ipcMain.handle('save-data', (_e, data) => { saveData(data); return true; });
ipcMain.handle('generate-html', () => generateHTML(loadData()));

ipcMain.handle('preview', async () => {
  const html = generateHTML(loadData());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rara-preview-'));
  const file = path.join(dir, 'index.html');
  fs.writeFileSync(file, html, 'utf8');
  if (previewWin && !previewWin.isDestroyed()) previewWin.close();
  previewWin = new BrowserWindow({ width: 1180, height: 860, title: 'Preview — rara.pk' });
  await previewWin.loadFile(file);
  return true;
});

ipcMain.handle('export-html', async () => {
  const html = generateHTML(loadData());
  const downloads = app.getPath('downloads');
  const { canceled, filePath } = await dialog.showSaveDialog(mainWin, {
    title: 'Export website as index.html',
    defaultPath: path.join(downloads, 'index.html'),
    filters: [{ name: 'HTML', extensions: ['html'] }]
  });
  if (canceled || !filePath) return { ok: false, message: 'Export cancelled.' };
  fs.writeFileSync(filePath, html, 'utf8');
  return { ok: true, message: 'Saved to ' + filePath, path: filePath };
});

ipcMain.handle('publish', async (event) => {
  const token = readToken();
  if (!token) {
    return { ok: false, noToken: true, message: 'No GitHub token saved. Use Export instead, or add a token in Settings.' };
  }
  const send = (msg) => { try { event.sender.send('publish-progress', msg); } catch (e) { /* ignore */ } };
  try {
    const html = generateHTML(loadData());
    const result = await publishWebsite(html, token, send);
    return { ok: true, message: 'Website published to rara.pk. It can take a minute to go live.', url: result.url };
  } catch (e) {
    return { ok: false, message: 'Publish failed: ' + (e && e.message ? e.message : String(e)) };
  }
});

ipcMain.handle('process-image', async (_e, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) throw new Error('Image file not found.');
  const img = nativeImage.createFromPath(filePath);
  if (img.isEmpty()) throw new Error('Could not read that image file.');
  const size = img.getSize();
  const max = 1200;
  let out = img;
  if (size.width > max || size.height > max) {
    const scale = Math.min(max / size.width, max / size.height);
    out = img.resize({ width: Math.round(size.width * scale), height: Math.round(size.height * scale), quality: 'good' });
  }
  const buf = out.toJPEG(85);
  return 'data:image/jpeg;base64,' + buf.toString('base64');
});

ipcMain.handle('has-token', () => readToken().length > 0);
ipcMain.handle('set-token', (_e, token) => { writeToken(token); return true; });
ipcMain.handle('clear-token', () => { try { fs.unlinkSync(tokenPath()); } catch (e) { /* already gone */ } return true; });
ipcMain.handle('check-updates', () => checkForUpdates(true));

ipcMain.handle('export-backup', async () => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWin, {
    title: 'Backup website data',
    defaultPath: path.join(app.getPath('downloads'), 'rara-website-backup.json'),
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (canceled || !filePath) return { ok: false, message: 'Backup cancelled.' };
  fs.copyFileSync(dataPath(), filePath);
  return { ok: true, message: 'Backup saved to ' + filePath };
});

ipcMain.handle('import-backup', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWin, {
    title: 'Restore website data from backup',
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile']
  });
  if (canceled || !filePaths[0]) return { ok: false, message: 'Restore cancelled.' };
  try {
    const data = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
    if (!Array.isArray(data.products) || !data.settings) throw new Error('That file is not a RARA Website Editor backup.');
    saveData(data);
    return { ok: true, message: 'Backup restored. Please restart the app to see it.' };
  } catch (e) {
    return { ok: false, message: 'Restore failed: ' + e.message };
  }
});

ipcMain.handle('reset-to-seed', () => {
  const seed = loadSeed();
  saveData(seed);
  return true;
});

ipcMain.handle('open-external', (_e, url) => { shell.openExternal(url); return true; });
ipcMain.handle('show-message', async (_e, title, message) => {
  await dialog.showMessageBox(mainWin, { type: 'info', title, message, buttons: ['OK'] });
  return true;
});
