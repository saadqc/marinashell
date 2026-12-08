const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('preloadReady', true);
contextBridge.exposeInMainWorld('api', {
  updateStartupReady: () => ipcRenderer.send('updates:startup-ready'),
  onUpdateState: handler => { const listener = (_event, value) => handler(value); ipcRenderer.on('updates:state', listener); return () => ipcRenderer.removeListener('updates:state', listener); },
  onUpdatePrepare: handler => ipcRenderer.on('updates:prepare', (_event, value) => handler(value)),
  respondUpdatePrepare: value => ipcRenderer.send('updates:prepared', value),
  onUpdateUnlock: handler => ipcRenderer.on('updates:unlock', handler),
  onUpdateShow: handler => ipcRenderer.on('updates:show', handler),
  onCleanupGroups: handler => ipcRenderer.on('workspace:cleanup-groups-request', (_event, payload) => handler(payload)),
  respondCleanupGroups: payload => ipcRenderer.send('workspace:cleanup-groups-response', payload),
  directoryReady: () => ipcRenderer.send('workspace:directory-ready'),
  onOpenDirectory: handler => ipcRenderer.on('workspace:open-directory', (_event, directory) => handler(directory)),
  onOpenMenu: handler => ipcRenderer.on('workspace:open', (_event, action) => handler(action)),
  onRunConfigurationsChanged: handler => ipcRenderer.on('run-configurations:changed', () => handler()),
  onConfigurationRetired: handler => ipcRenderer.on('run-configurations:retired', (_event, payload) => handler(payload)),
  onPyDebugChanged: handler => {
    const listener = () => handler(); ipcRenderer.on('pydebug:changed', listener);
    return () => ipcRenderer.removeListener('pydebug:changed', listener);
  },
  onJsDebugChanged: handler => {
    const listener = () => handler(); ipcRenderer.on('jsdebug:changed', listener);
    return () => ipcRenderer.removeListener('jsdebug:changed', listener);
  },
  onMcpRequest: handler => ipcRenderer.on('mcp:request', (_event, payload) => handler(payload)),
  onMcpCancel: handler => ipcRenderer.on('mcp:cancel', (_event, payload) => handler(payload)),
  respondMcpRequest: payload => ipcRenderer.send('mcp:response', payload),
  getPlugins: () => ipcRenderer.invoke('plugins:list'),
  invoke: (channel, payload) => ipcRenderer.invoke(channel, payload),
  installPlugin: (url) => ipcRenderer.invoke('plugins:install', { url }),
  getState: () => ipcRenderer.invoke('app:get-state'),
  updateState: (patch) => ipcRenderer.invoke('app:update-state', patch),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  onGitOpenPreferences: handler => ipcRenderer.on('git:open-preferences', (_event, settings) => handler(settings)),
  onExternalEditorSettings: handler => ipcRenderer.on('external-editors:show-settings', () => handler()),
  onExternalEditorsChanged: handler => ipcRenderer.on('external-editors:settings-changed', (_event, value) => handler(value)),
  onEditorPreferencesChanged: handler => {
    const listener = (_event, value) => handler(value);
    ipcRenderer.on('editor:preferences-changed', listener);
    return () => ipcRenderer.removeListener('editor:preferences-changed', listener);
  },
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  getHosts: () => ipcRenderer.invoke('ssh:hosts'),
  connect: (tabId, host, options = {}) => ipcRenderer.invoke('ssh:connect', { tabId, host, ...(options?.cwd !== undefined ? { cwd: options.cwd } : {}) }),
  disconnect: (tabId) => ipcRenderer.invoke('ssh:disconnect', { tabId }),
  kill: (tabId) => ipcRenderer.invoke('ssh:kill', { tabId }),
  write: (tabId, data) => ipcRenderer.send('ssh:write', { tabId, data }),
  resize: (tabId, cols, rows) => ipcRenderer.send('ssh:resize', { tabId, size: { cols, rows } }),
  respondPassword: (payload) => ipcRenderer.invoke('ssh:password-response', payload),
  list: (tabId, remotePath) => ipcRenderer.invoke('sftp:list', { tabId, path: remotePath }),
  listLocal: (tabId, localPath) => ipcRenderer.invoke('local:list', { tabId, path: localPath }),
  download: (tabId, payload) => ipcRenderer.invoke('sftp:download', { tabId, ...payload }),
  downloadFolder: (tabId, payload) => ipcRenderer.invoke('sftp:download-folder', { tabId, ...payload }),
  upload: (tabId, payload) => ipcRenderer.invoke('sftp:upload', { tabId, ...payload }),
  renamePath: (tabId, payload) => ipcRenderer.invoke('files:rename', { tabId, ...payload }),
  openExternal: (target) => ipcRenderer.invoke('shell:open-external', target),
  execLocal: (command) => ipcRenderer.invoke('shell:exec', { command }),
  copyToClipboard: (text) => ipcRenderer.invoke('clipboard:write', text),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  openSettings: () => ipcRenderer.invoke('settings:open'),
  createTunnel: (payload) => ipcRenderer.invoke('ssh:create-tunnel', payload),
  closeTunnel: (tabId, tunnelId) => ipcRenderer.invoke('ssh:close-tunnel', { tabId, tunnelId }),
  onTunnelStatus: (handler) => ipcRenderer.on('tunnel:status', (event, payload) => handler(payload)),
  onSshData: (handler) => ipcRenderer.on('ssh:data', (event, payload) => handler(payload)),
  onSshCwd: (handler) => ipcRenderer.on('ssh:cwd', (event, payload) => handler(payload)),
  onSshExit: (handler) => ipcRenderer.on('ssh:exit', (event, payload) => handler(payload)),
  onSshPrompt: (handler) => ipcRenderer.on('ssh:prompt', (event, payload) => handler(payload)),
  onSshMetrics: (handler) => ipcRenderer.on('ssh:metrics', (event, payload) => handler(payload)),
  onSshPasswordRequest: (handler) => ipcRenderer.on('ssh:password-request', (event, payload) => handler(payload)),
  onSftpProgress: (handler) => ipcRenderer.on('sftp:progress', (event, payload) => handler(payload)),
  onPluginsChanged: (handler) => ipcRenderer.on('plugins:changed', (event, payload) => handler(payload))
});
