const { app, BrowserWindow, ipcMain, dialog, shell, Menu, clipboard } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { ICON_PATH, LOCAL_HOST_VALUE } = require('./constants');
const { loadState, saveState } = require('./services/stateStore');
const { loadSettings, saveSettings, mergeSettings } = require('./services/settingsStore');
const { listConfigHosts, resolveHost } = require('./services/sshConfig');
const { createSessionManager } = require('./services/sessionManager');
const { createPasswordStore } = require('./services/passwordStore');
const { createPluginManager } = require('./services/pluginManager');

// A second launch forwards directory requests to the existing application.
if (!app.requestSingleInstanceLock({ directoryArgv: process.argv })) { app.quit(); return; }

app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch(
  'disable-features',
  'AutofillServerCommunication,AutofillAddressServerCommunication,AutofillCreditCardUpload'
);

let mainWindow = null;
let settingsWindow = null;
let state = null;
let settings = null;
let passwordStore = null;
let pluginManager = null;
let updateService = null;
const pendingPasswordRequests = new Map();
let passwordRequestCounter = 0;
const { resolveDirectory, createDirectoryHandoff } = require('./services/openDirectory');
function showMainWindow() {
  if (!app.isReady() || !state) return;
  if (!mainWindow) createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show(); mainWindow.focus();
}
const directoryHandoff = createDirectoryHandoff({
  show: showMainWindow,
  send: directory => mainWindow?.webContents.send('workspace:open-directory', directory),
  report: message => app.whenReady().then(() => dialog.showErrorBox('Cannot open folder', message))
});
directoryHandoff.enqueue(process.argv);
app.on('second-instance', (_event, argv, _workingDirectory, data) => {
  showMainWindow();
  // Electron may reorder command-line switches; additionalData retains argv order.
  directoryHandoff.enqueue(Array.isArray(data?.directoryArgv) ? data.directoryArgv : argv);
});
app.on('activate', () => showMainWindow());

function logDebug(...args) {
  if (process.env.MARINASHELL_DEBUG) {
    console.log('[marinashell]', ...args);
  }
}

function buildHostLabel(hostConfig) {
  if (!hostConfig) return '';
  const host = hostConfig.hostName || hostConfig.alias || '';
  const user = hostConfig.user || process.env.USER || '';
  const port = hostConfig.port ? Number(hostConfig.port) : 22;
  const base = user ? `${user}@${host}` : host;
  return port && port !== 22 ? `${base}:${port}` : base;
}

function flushPasswordRequests() {
  for (const resolve of pendingPasswordRequests.values()) {
    resolve({ action: 'cancel' });
  }
  pendingPasswordRequests.clear();
}

function requestPassword(payload) {
  if (!mainWindow) {
    return Promise.resolve(null);
  }
  const requestId = `pw-${Date.now()}-${passwordRequestCounter += 1}`;
  const hostConfig = payload && payload.hostConfig ? payload.hostConfig : null;
  const message = payload && payload.error ? String(payload.error) : '';
  const promptPayload = {
    requestId,
    tabId: payload && payload.tabId ? payload.tabId : null,
    hostAlias: hostConfig && hostConfig.alias ? hostConfig.alias : '',
    hostLabel: buildHostLabel(hostConfig),
    attempt: payload && payload.attempt ? payload.attempt : 1,
    maxAttempts: payload && payload.maxAttempts ? payload.maxAttempts : 1,
    reason: payload && payload.reason ? payload.reason : 'ssh',
    error: message,
    rememberAvailable: passwordStore ? passwordStore.isAvailable() : false
  };

  return new Promise((resolve) => {
    pendingPasswordRequests.set(requestId, resolve);
    mainWindow.webContents.send('ssh:password-request', promptPayload);
  });
}

const sessionManager = createSessionManager({
  sendToRenderer: (channel, payload) => {
    if (mainWindow) {
      mainWindow.webContents.send(channel, payload);
    }
  },
  logDebug,
  getSettings: () => settings,
  requestPassword,
  passwordStore: {
    isAvailable: () => (passwordStore ? passwordStore.isAvailable() : false),
    getPassword: (key) => (passwordStore ? passwordStore.getPassword(key) : null),
    setPassword: (key, password) => (passwordStore ? passwordStore.setPassword(key, password) : false),
    deletePassword: (key) => (passwordStore ? passwordStore.deletePassword(key) : false)
  }
});

function buildMenu() {
  const template = [
    {
      label: app.name,
      submenu: [
        {
          label: 'Settings',
          click: () => createSettingsWindow()
        },
        { type: 'separator' },
        { label: 'Check for Updates…', click: () => { createSettingsWindow('preferences-updates'); updateService?.check(); } },
        { role: 'about' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Open',
      submenu: [
        { label: 'Connect to…', accelerator: 'CmdOrCtrl+Shift+O', click: () => mainWindow?.webContents.send('workspace:open', 'connect') },
        { label: 'Open project…', click: () => mainWindow?.webContents.send('workspace:open', 'project') },
        { label: 'New project…', click: () => mainWindow?.webContents.send('workspace:open', 'new-project') }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'delete' },
        { type: 'separator' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close' }
      ]
    }
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0e14',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  directoryHandoff.setReady(false);
  mainWindow.webContents.on('did-start-loading', () => directoryHandoff.setReady(false));
  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
  mainWindow.on('closed', () => {
    directoryHandoff.setReady(false);
    mainWindow = null;
    flushPasswordRequests();
  });

  if (app.dock && fs.existsSync(ICON_PATH)) {
    try {
      app.dock.setIcon(ICON_PATH);
    } catch (err) {
    }
  }
}

function createSettingsWindow(section = '') {
  if (settingsWindow) {
    settingsWindow.focus();
    if (section === 'preferences-updates') settingsWindow.webContents.send('updates:show');
    else if (section) settingsWindow.webContents.send('external-editors:show-settings');
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 960,
    height: 760,
    minWidth: 560,
    minHeight: 480,
    backgroundColor: '#0b0e14',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  settingsWindow.loadFile(path.join(__dirname, '..', 'settings.html'), section ? { hash: section } : {});
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

app.whenReady().then(() => {
  state = loadState();
  settings = loadSettings();
  passwordStore = createPasswordStore({ app, logDebug });
  pluginManager = createPluginManager({ app, sessionManager, getMainWindow: () => mainWindow, getSettings: () => settings,
    projectIdentity: id => state.tabGroups?.find(group => group.id === id)?.savedGroupId || id,
    retireConfiguration(id) {
      const unlink = groups => require('./services/configurationLinks').removeConfigurationLinks(groups, new Set([id]));
      const library = require('./services/libraryStore').createLibraryStore('saved-groups');
      const saved = library.read();
      if (saved.some(group => group.configurationIds?.includes(id) || group.tabs?.some(tab => tab.configurationId === id))) library.write(unlink(saved));
      state = saveState(state, { tabGroups: unlink(state.tabGroups), tabs: (state.tabs || []).map(tab => tab.configurationId === id ? { ...tab, configurationId: '' } : tab), selectedRunConfigurationId: state.selectedRunConfigurationId === id ? '' : state.selectedRunConfigurationId });
      mainWindow?.webContents.send('run-configurations:retired', { id });
    }
  });
  pluginManager.init();
  updateService = require('./services/updater').registerUpdater({ app, ipcMain, dialog, shell, getWindows: () => [mainWindow, settingsWindow], getMainWindow: () => mainWindow });
  buildMenu();

  const groupsLibrary = require('./services/libraryStore').createLibraryStore('saved-groups');
  require('./services/externalEditors').registerExternalEditors({
    ipcMain, dialog, getWindows: () => [mainWindow, settingsWindow],
    getSettings: () => settings, getState: () => state, library: groupsLibrary,
    interpreterHandoff: require('./services/externalEditors/interpreters').createInterpreterHandoff({
      getConfigurations: () => {
        const retired = new Set(require('./services/libraryStore').createLibraryStore('retired-configurations').read().map(item => item.id));
        return require('./services/libraryStore').createLibraryStore('run-configurations').read().filter(item => !retired.has(item.id));
      },
      getDefaults: () => require('./services/libraryStore').createLibraryStore('run-group-defaults').read(),
      command: (host, command, options) => {
        const runs = pluginManager.getService('runs');
        if (!runs) throw new Error('Enable Run Configurations to resolve this Python environment.');
        return runs.manager.command(host, command, options);
      }
    }),
    openSettings: () => createSettingsWindow('preferences-editor'),
    configure: patch => {
      settings = saveSettings({ ...settings, editor: { ...settings.editor, externalEditors: patch } });
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send('external-editors:settings-changed', settings.editor.externalEditors);
    }
  });
  ipcMain.handle('groups:list', () => groupsLibrary.read());
  ipcMain.handle('groups:save', (_event, group) => {
    if (!group || !String(group.name || '').trim() || !Array.isArray(group.tabs)) throw new Error('Invalid saved group');
    const retired = new Set(require('./services/libraryStore').createLibraryStore('retired-configurations').read().map(item => item.id));
    group = require('./services/configurationLinks').removeConfigurationLinks([group], retired)[0];
    return groupsLibrary.upsert(group.kind === 'project' ? require('./services/projects').normalizeProject(group) : group);
  });
  ipcMain.handle('groups:delete', (_event, id) => groupsLibrary.remove(id));

  ipcMain.on('workspace:directory-ready', event => {
    if (!require('./services/externalEditors').trustedSender(event, [mainWindow])) return;
    directoryHandoff.setReady(true);
  });

  ipcMain.handle('app:get-state', () => state);
  ipcMain.handle('app:update-state', (event, patch) => {
    if (!patch || typeof patch !== 'object') {
      return state;
    }
    const retired = new Set(require('./services/libraryStore').createLibraryStore('retired-configurations').read().map(item => item.id));
    if (Array.isArray(patch.tabGroups)) patch.tabGroups = require('./services/configurationLinks').removeConfigurationLinks(patch.tabGroups, retired);
    if (Array.isArray(patch.tabs)) patch.tabs = patch.tabs.map(tab => retired.has(tab.configurationId) ? { ...tab, configurationId: '' } : tab);
    if (retired.has(patch.selectedRunConfigurationId)) patch.selectedRunConfigurationId = '';
    state = saveState(state, patch);
    return state;
  });

  require('./services/groupCleanup').registerGroupCleanup(ipcMain, () => mainWindow);
  require('./services/logViewer').registerLogViewer({ipcMain, BrowserWindow, sessionManager});

  const githubDesktop = require('./services/gitDesktop').createGitDesktopDiscovery();
  const trustedSettings = event => require('./services/externalEditors').trustedSender(event, [settingsWindow]);
  ipcMain.handle('git-desktop:detect', (event, override) => {
    if (!trustedSettings(event)) throw new Error('Open MarinaShell Settings to check GitHub Desktop.');
    return githubDesktop.status(override);
  });
  ipcMain.handle('git-desktop:browse', async event => {
    if (!trustedSettings(event)) throw new Error('Open MarinaShell Settings to choose GitHub Desktop.');
    const selection = await dialog.showOpenDialog(settingsWindow, {
      title: 'Choose GitHub Desktop',
      properties: ['openFile'],
      ...(process.platform === 'win32' ? { filters: [{ name: 'Applications', extensions: ['exe'] }] } : {})
    });
    return selection.canceled ? '' : selection.filePaths[0];
  });

  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('settings:editor-preferences', (_event, patch = {}) => {
    const values = {};
    if (Object.hasOwn(patch, 'debuggerCollapsed')) {
      if (typeof patch.debuggerCollapsed !== 'boolean') throw new Error('Invalid debugger visibility');
      values.debuggerCollapsed = { type: 'boolean', value: patch.debuggerCollapsed };
    }
    if (Object.hasOwn(patch, 'diffMode')) {
      if (!['unified', 'split'].includes(patch.diffMode)) throw new Error('Invalid diff mode');
      values.diffMode = { type: 'string', value: patch.diffMode };
    }
    settings = saveSettings(mergeSettings(settings, { editor: { preferences: values } }));
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('editor:preferences-changed', settings.editor.preferences);
    return settings.editor.preferences;
  });
  ipcMain.handle('settings:update', (event, patch) => {
    if (!patch || typeof patch !== 'object') {
      return settings;
    }
    const beforePreferences = JSON.stringify(settings.editor?.preferences);
    const beforeGit = settings.git;
    const readDisabled = (value) => {
      const node = value && value.plugins && value.plugins.disabled ? value.plugins.disabled.list : null;
      const arr = node && typeof node === 'object' && Array.isArray(node.value) ? node.value : [];
      return arr.map((v) => String(v));
    };
    const readEnabled = value => JSON.stringify(value?.plugins?.enabled?.list?.value || []);
    const beforeEnabled = readEnabled(settings);
    const beforeDisabled = readDisabled(settings);
    settings = saveSettings(patch);
    if (beforePreferences !== JSON.stringify(settings.editor?.preferences)) for (const w of BrowserWindow.getAllWindows()) w.webContents.send('editor:preferences-changed', settings.editor.preferences);
    if (beforeGit?.open?.defaultTarget?.value !== settings.git?.open?.defaultTarget?.value
      || beforeGit?.desktop?.enabled?.value !== settings.git?.desktop?.enabled?.value) {
      mainWindow?.webContents.send('git:open-preferences', settings.git);
    }
    const afterDisabled = readDisabled(settings);
    if (beforeDisabled.join('|') !== afterDisabled.join('|') || beforeEnabled !== readEnabled(settings)) {
      try {
        if (pluginManager && typeof pluginManager.syncEnabled === 'function') {
          pluginManager.syncEnabled();
        }
      } catch (err) {
      }
      try {
        const windows = BrowserWindow.getAllWindows();
        for (const w of windows) {
          try {
            const oldEnabled = JSON.parse(beforeEnabled);
            const newEnabled = JSON.parse(readEnabled(settings));
            const changedIds = [...new Set([...oldEnabled, ...newEnabled, ...beforeDisabled, ...afterDisabled])].filter(id => oldEnabled.includes(id) !== newEnabled.includes(id) || beforeDisabled.includes(id) !== afterDisabled.includes(id));
            w.webContents.send('plugins:changed', { disabled: afterDisabled, changedIds });
          } catch (err) { }
        }
      } catch (err) {
      }
    }
    return settings;
  });

  ipcMain.handle('ssh:hosts', () => listConfigHosts(logDebug));

  ipcMain.handle('ssh:connect', async (event, payload) => {
    const host = payload && payload.host ? payload.host : null;
    const tabId = payload && payload.tabId ? payload.tabId : null;
    if (!tabId) {
      return { ok: false, error: 'Missing tab id' };
    }
    if (!host) {
      return { ok: false, error: 'No host selected' };
    }
    if (host === LOCAL_HOST_VALUE) {
      try {
        const cwd = payload.cwd === undefined ? undefined : await resolveDirectory(payload.cwd);
        await sessionManager.connectLocal(tabId, { cwd });
        state = saveState(state, { lastHost: host });
        return { ok: true };
      } catch (err) {
        await sessionManager.disconnect(tabId);
        return { ok: false, error: err.message };
      }
    }
    const hostConfig = resolveHost(host, logDebug);
    if (!hostConfig) {
      return { ok: false, error: `Host not found in SSH config: ${host}` };
    }

    try {
      await sessionManager.connect(tabId, hostConfig);

      if (!state.knownHosts.includes(host)) {
        state.knownHosts.push(host);
      }
      state = saveState(state, { lastHost: host, knownHosts: state.knownHosts });

      return { ok: true };
    } catch (err) {
      await sessionManager.disconnect(tabId);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('ssh:password-response', (event, payload) => {
    const requestId = payload && payload.requestId ? payload.requestId : null;
    if (!requestId || !pendingPasswordRequests.has(requestId)) {
      return { ok: false, error: 'Unknown password request' };
    }
    const resolve = pendingPasswordRequests.get(requestId);
    pendingPasswordRequests.delete(requestId);
    resolve({
      action: payload && payload.action === 'submit' ? 'submit' : 'cancel',
      password: payload && payload.password ? String(payload.password) : '',
      remember: Boolean(payload && payload.remember)
    });
    return { ok: true };
  });

  ipcMain.handle('ssh:disconnect', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    if (tabId) {
      await sessionManager.disconnect(tabId);
    }
    return { ok: true };
  });

  ipcMain.handle('ssh:kill', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    if (tabId) {
      await sessionManager.kill(tabId);
    }
    return { ok: true };
  });

  ipcMain.handle('ssh:create-tunnel', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const type = payload && payload.type ? payload.type : 'local';
    const config = payload && payload.config ? payload.config : {};

    if (!tabId) return { ok: false, error: 'Missing tabId' };

    try {
      const result = await sessionManager.createTunnel(tabId, type, config);
      return { ok: true, ...result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('ssh:close-tunnel', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const tunnelId = payload && payload.tunnelId ? payload.tunnelId : null;

    if (tabId && tunnelId) {
      sessionManager.closeTunnel(tabId, tunnelId);
    }
    return { ok: true };
  });

  ipcMain.on('ssh:write', (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const data = payload && payload.data ? payload.data : '';
    sessionManager.write(tabId, data);
  });

  ipcMain.on('ssh:resize', (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const size = payload && payload.size ? payload.size : payload;
    sessionManager.resize(tabId, size && size.cols, size && size.rows);
  });

  ipcMain.handle('shell:open-external', async (event, target) => {
    if (!target) {
      return { ok: false, error: 'Missing target' };
    }
    await shell.openExternal(String(target));
    return { ok: true };
  });

  ipcMain.handle('clipboard:write', (event, text) => {
    clipboard.writeText(String(text || ''));
    return { ok: true };
  });

  ipcMain.handle('clipboard:read', () => clipboard.readText());

  ipcMain.handle('shell:exec', async (event, payload) => {
    const command = payload && payload.command ? String(payload.command) : '';
    if (!command) {
      return { ok: false, error: 'Missing command' };
    }
    const { spawn } = require('child_process');
    spawn(command, {
      shell: true,
      detached: true,
      stdio: 'ignore'
    }).unref();
    return { ok: true };
  });

  ipcMain.handle('sftp:list', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const remotePath = payload && payload.path ? payload.path : '/';
    try {
      const list = await sessionManager.list(tabId, remotePath);
      return list;
    } catch (err) {
      return [];
    }
  });

  ipcMain.handle('local:list', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const localPath = payload && payload.path ? payload.path : '';
    try {
      const list = await sessionManager.listLocal(tabId, localPath);
      return list;
    } catch (err) {
      return [];
    }
  });

  ipcMain.handle('sftp:download', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const remotePath = payload && payload.remotePath ? payload.remotePath : null;
    if (!remotePath) {
      return { ok: false, error: 'Missing remote path' };
    }

    let localPath = payload.localPath || '';
    const shouldOpen = Boolean(payload.open);

    if (!localPath && !shouldOpen) {
      const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: path.basename(remotePath)
      });
      if (result.canceled) {
        return { ok: false, error: 'Download canceled' };
      }
      localPath = result.filePath;
    }

    if (!localPath && shouldOpen) {
      const baseName = path.basename(remotePath);
      const timestamp = Date.now();
      localPath = path.join(os.tmpdir(), `${timestamp}-${baseName}`);
    }

    const transferId = payload.id || `download-${Date.now()}`;
    await sessionManager.download(tabId, remotePath, localPath, transferId);

    if (shouldOpen) {
      shell.openPath(localPath);
    }

    return { ok: true, localPath, id: transferId };
  });

  function shellSingleQuote(value) {
    return `'${String(value).replace(/'/g, `'\"'\"'`)}'`;
  }

  ipcMain.handle('sftp:download-folder', async (_event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const remotePathRaw = payload && payload.remotePath ? String(payload.remotePath) : '';
    if (!remotePathRaw) {
      return { ok: false, error: 'Missing remote path' };
    }
    // Normalize trailing slash
    const remotePath = remotePathRaw.replace(/\/+$/, '') || '/';
    if (remotePath === '/') {
      return { ok: false, error: 'Refusing to download "/" as an archive' };
    }

    let localPath = payload.localPath || '';
    if (!localPath) {
      const base = path.posix.basename(remotePath) || 'folder';
      const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: `${base}.tar.gz`
      });
      if (result.canceled) {
        return { ok: false, error: 'Download canceled' };
      }
      localPath = result.filePath;
    }

    const baseName = path.posix.basename(remotePath);
    const parentDir = path.posix.dirname(remotePath);
    const safeBase = String(baseName || 'folder').replace(/[^\w.-]+/g, '_').slice(0, 64) || 'folder';
    const tmpRemote = `/tmp/marinashell-${Date.now()}-${safeBase}.tar.gz`;
    const transferId = payload.id || `download-${Date.now()}`;

    function sendTransferText(text) {
      try {
        const windows = BrowserWindow.getAllWindows();
        for (const w of windows) {
          try { w.webContents.send('sftp:progress', { tabId, id: transferId, text: String(text || '') }); } catch (err) { }
        }
      } catch (err) { }
    }

    try {
      sendTransferText('Archiving…');
      const tarCmd = `tar -C ${shellSingleQuote(parentDir)} -czf ${shellSingleQuote(tmpRemote)} ${shellSingleQuote(baseName)}`;
      const res = await sessionManager.exec(tabId, tarCmd, { timeoutMs: 0 });
      if (res && res.exitCode && Number(res.exitCode) !== 0) {
        const combined = `${res.stderr || ''}\n${res.stdout || ''}`.trim();
        throw new Error(combined || 'Failed to create archive');
      }
      sendTransferText('Downloading…');
      await sessionManager.download(tabId, tmpRemote, localPath, transferId);
      return { ok: true, localPath, id: transferId, archive: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Download failed' };
    } finally {
      try {
        await sessionManager.exec(tabId, `rm -f ${shellSingleQuote(tmpRemote)}`, { timeoutMs: 8000 });
      } catch (err) { }
    }
  });

  ipcMain.handle('files:is-file', (_event, payload) => sessionManager.isFile(payload?.tabId, payload?.path));

  ipcMain.handle('files:rename', async (_event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const oldPath = payload && payload.oldPath ? payload.oldPath : null;
    const newPath = payload && payload.newPath ? payload.newPath : null;
    if (!oldPath || !newPath) {
      return { ok: false, error: 'Missing path' };
    }
    try {
      await sessionManager.renamePath(tabId, oldPath, newPath);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Rename failed' };
    }
  });

  ipcMain.handle('sftp:upload', async (event, payload) => {
    const tabId = payload && payload.tabId ? payload.tabId : null;
    const localPath = payload && payload.localPath ? payload.localPath : null;
    const remotePath = payload && payload.remotePath ? payload.remotePath : null;
    if (!localPath || !remotePath) {
      return { ok: false, error: 'Missing transfer path' };
    }
    const transferId = payload.id || `upload-${Date.now()}`;
    await sessionManager.upload(tabId, localPath, remotePath, transferId);
    return { ok: true, id: transferId };
  });

  ipcMain.handle('settings:open', () => {
    createSettingsWindow();
    return { ok: true };
  });

  createWindow();

  ipcMain.handle('plugins:list', () => pluginManager ? pluginManager.getPluginsList() : []);
  ipcMain.handle('plugins:install', async (event, payload) => {
    if (!pluginManager) return { ok: false, error: 'Plugin manager not initialized' };
    try {
      const result = await pluginManager.installPlugin(payload.url);
      return { ok: true, result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

let shutdownComplete = false;
let shuttingDown = false;
app.on('before-quit', event => {
  if (shutdownComplete) return;
  event.preventDefault();
  if (shuttingDown) return;
  shuttingDown = true;
  (async () => {
    try { if (pluginManager) await pluginManager.shutdown(); }
    finally { await sessionManager.disconnectAll(); shutdownComplete = true; app.quit(); }
  })().catch(error => { console.error('Shutdown failed', error); shutdownComplete = true; app.quit(); });
});
