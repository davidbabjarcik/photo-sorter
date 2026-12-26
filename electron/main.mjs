// Desktopová verzia: okno s Chromiom, ktoré zobrazuje tú istú appku z dist/. Bez servera a bez Node v stránke.
import { app, BrowserWindow, Menu, dialog, net, protocol, session, shell } from 'electron';
import { join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const ORIGIN = 'app://photo-sorter';
const isMac = process.platform === 'darwin';
let win = null;

// Vlastná schéma namiesto file://, aby fungovali moduly, workery, IndexedDB aj výber priečinka.
protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true },
}]);

function serve(request) {
  const url = new URL(request.url);
  const file = normalize(join(DIST, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
  if (url.origin !== ORIGIN && url.host !== 'photo-sorter') return new Response(null, { status: 404 });
  if (!file.startsWith(DIST.endsWith(sep) ? DIST : DIST + sep)) return new Response(null, { status: 403 });
  return net.fetch(pathToFileURL(file).toString()).catch(() => new Response(null, { status: 404 }));
}

const fromApp = (url) => typeof url === 'string' && url.startsWith(ORIGIN);

function setupSession() {
  const ses = session.defaultSession;
  ses.protocol.handle('app', serve);
  // Povolené sú len priečinky, ktoré používateľ sám vyberie, a zápis do schránky.
  const allowed = new Set(['fileSystem', 'clipboard-sanitized-write']);
  ses.setPermissionRequestHandler((wc, permission, done, details) => done(allowed.has(permission) && fromApp(details.requestingUrl || wc.getURL())));
  ses.setPermissionCheckHandler((_wc, permission, origin) => allowed.has(permission) && fromApp(origin));
  // Chromium chráni celé priečinky ako Dokumenty, Plocha či Stiahnuté. Necháme rozhodnúť používateľa.
  ses.on('file-system-access-restricted', async (_e, details, callback) => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      message: 'Naozaj použiť tento priečinok?',
      detail: `${details.path}\n\nJe to systémový alebo spoločný priečinok. Bezpečnejšie je vybrať priečinok v ňom.`,
      buttons: ['Vybrať iný', 'Použiť', 'Zrušiť'],
      defaultId: 0,
      cancelId: 2,
    });
    callback(['tryAgain', 'allow', 'deny'][response]);
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 760,
    minHeight: 560,
    title: 'Photo Sorter',
    backgroundColor: '#141414',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // triedenie beží naplno, aj keď je okno skryté
    },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e) => { if (!fromApp(e.url)) e.preventDefault(); });
  // Stránka blokuje zatvorenie, len keď práve triedi alebo zapisuje.
  wc.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      message: 'Photo Sorter ešte pracuje',
      detail: 'Ak ho zatvoríš, práca sa zastaví. Originály zostanú v poriadku a už spracované fotky sa nabudúce načítajú rýchlo.',
      buttons: ['Pokračovať v práci', 'Zatvoriť'],
      defaultId: 0,
      cancelId: 0,
    });
    if (choice === 1) e.preventDefault();
  });
  win.on('closed', () => { win = null; });
  win.loadURL(`${ORIGIN}/index.html`);
}

function setupMenu() {
  const edit = {
    label: 'Upraviť',
    submenu: [
      { role: 'undo', label: 'Späť' }, { role: 'redo', label: 'Znova' }, { type: 'separator' },
      { role: 'cut', label: 'Vystrihnúť' }, { role: 'copy', label: 'Kopírovať' }, { role: 'paste', label: 'Vložiť' },
      { role: 'selectAll', label: 'Vybrať všetko' },
    ],
  };
  const view = {
    label: 'Zobraziť',
    submenu: [
      { role: 'resetZoom', label: 'Skutočná veľkosť' }, { role: 'zoomIn', label: 'Zväčšiť' }, { role: 'zoomOut', label: 'Zmenšiť' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'Celá obrazovka' },
    ],
  };
  const windowMenu = {
    label: 'Okno',
    submenu: [{ role: 'minimize', label: 'Minimalizovať' }, { role: 'close', label: 'Zatvoriť okno' }],
  };
  const appMenu = {
    label: 'Photo Sorter',
    submenu: [
      { role: 'about', label: 'O aplikácii Photo Sorter' }, { type: 'separator' },
      { role: 'hide', label: 'Skryť Photo Sorter' }, { role: 'hideOthers', label: 'Skryť ostatné' }, { role: 'unhide', label: 'Zobraziť všetko' },
      { type: 'separator' }, { role: 'quit', label: 'Ukončiť Photo Sorter' },
    ],
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(isMac ? [appMenu] : []), edit, view, windowMenu]));
}

// Dve okná naraz by zapisovali do tej istej cache, preto beží len jedna inštancia.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    app.setAboutPanelOptions({
      applicationName: 'Photo Sorter',
      applicationVersion: app.getVersion(),
      copyright: `Made by DejvoLD © ${new Date().getFullYear()}`,
    });
    setupSession();
    setupMenu();
    createWindow();
    app.on('activate', () => { if (!win) createWindow(); });
  });
  app.on('window-all-closed', () => { if (!isMac) app.quit(); });
}
