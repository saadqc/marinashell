const path = require('path');
const { launchProcess } = require('../../main/services/externalEditors');
const { createDiscovery, resolveConfiguredEditor } = require('../../main/services/externalEditors/discovery');
const { readPreferences } = require('../../main/services/externalEditors/registry');

const { createGitDesktopDiscovery, desktopLaunchArgs } = require('../../main/services/gitDesktop');

function createGitExternalApps({
  git, getSettings, launch = launchProcess, platform = process.platform,
  discovery = createDiscovery({ platform }), desktopDiscovery = createGitDesktopDiscovery({ platform })
}) {
  const pathApi = platform === 'win32' ? path.win32 : path.posix;

  async function desktopLauncher() {
    const settings = getSettings()?.git?.desktop;
    if (settings?.enabled?.value !== true) throw new Error('Enable GitHub Desktop in Settings → Git.');
    const override = settings.path?.value;
    const installation = override ? await desktopDiscovery.resolve(override) : await desktopDiscovery.detect();
    if (installation) return installation.launcher;
    throw new Error(override ? 'The configured GitHub Desktop location is unavailable. Check Settings → Git.'
      : 'GitHub Desktop was not detected. Select its location in Settings → Git.');
  }

  function isletRoot(context) {
    if (context.host === '__local__') return context.cwd;
    const host = context.host;
    if (host.startsWith('-') || !/^([\w.-]+@)?[\w.:[\]-]+$/.test(host)) throw new Error('This SSH alias cannot be sent to Islet.');
    const location = new URL(`ssh://${host}`);
    if (!location.hostname || location.password) throw new Error('This SSH alias cannot be sent to Islet.');
    location.pathname = context.cwd.split('/').map(encodeURIComponent).join('/');
    return location.href;
  }

  async function open({ app, contextId, snapshotId, fileId }) {
    if (!['github-desktop', 'islet'].includes(app)) throw new Error('Choose a supported Git app.');
    const context = git.context(contextId);
    if (app === 'github-desktop') {
      if (context.host !== '__local__') throw new Error('GitHub Desktop requires a local worktree.');
      if (!['darwin', 'win32'].includes(platform)) throw new Error('GitHub Desktop is supported on macOS and Windows.');
    }
    if (app === 'islet' && platform !== 'darwin') throw new Error('The Islet Git app is supported on macOS.');
    const cwd = (await git.text(context, ['rev-parse', '--show-toplevel'])).replace(/\r?\n$/, '');
    if (cwd !== context.cwd || !(context.host === '__local__' ? pathApi : path.posix).isAbsolute(cwd)) {
      throw new Error('The Git worktree changed. Refresh before opening it.');
    }
    if (app === 'github-desktop') {
      await launch(await desktopLauncher(), desktopLaunchArgs(platform, cwd), { platform });
      return;
    }

    const args = ['diff'];
    if (snapshotId || fileId) {
      const snapshot = git.getSnapshot(snapshotId);
      const file = snapshot.contextId === contextId && snapshot.files.find(row => row.id === fileId);
      if (!file || !['staged', 'unstaged', 'untracked', 'branch'].includes(file.scope)
        || typeof file.path !== 'string' || file.path.includes('\0') || file.path.split('/').some(part => !part || part === '.' || part === '..')) {
        throw new Error('Choose a file from this Git comparison.');
      }
      args.push('--scope', file.scope);
      if (file.scope === 'branch') args.push('--base', snapshot.baseSha);
      args.push('--file', file.path);
    } else args.push('--scope', 'all');
    args.push('--', isletRoot(context));

    const { overrides } = readPreferences(getSettings());
    const { installation } = await resolveConfiguredEditor(discovery, overrides, 'islet');
    if (!installation) throw new Error('Configure Islet in Settings → Editor → External editors.');
    try {
      await launch(installation.executable, [...(installation.prefixArgs || []), ...args], {
        isletAppPath: installation.isletAppPath,
        waitForExitMs: 20000
      });
    } catch (error) {
      if (/unknown option:\s*--scope/i.test(error.message)) {
        throw new Error('This Islet version cannot open Git diffs. Update Islet or select a newer installation in Settings → Editor → External editors.');
      }
      throw error;
    }
  }

  return { open };
}

module.exports = { createGitExternalApps };
