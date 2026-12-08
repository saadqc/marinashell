const fs = require('fs/promises');
const os = require('os');
const path = require('path');

function desktopLaunchArgs(platform, cwd) {
  // The Windows GitHub Desktop CLI forwards this argument to the application.
  return platform === 'win32' ? [`--cli-open=${cwd}`] : ['open', cwd];
}

async function windowsLaunchers(base, filesystem) {
  if (!base) return [];
  const folder = path.win32.join(base, 'GitHubDesktop');
  const installed = await filesystem.readdir(folder).catch(() => []);
  const releases = installed.filter(name => /^app-\d+(?:\.\d+)+$/.test(name))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  return [...releases.map(name => path.win32.join(folder, name, 'GitHubDesktop.exe')), path.win32.join(folder, 'GitHubDesktop.exe')];
}

function createGitDesktopDiscovery({ platform = process.platform, home = os.homedir(), env = process.env, filesystem = fs } = {}) {
  const supported = ['darwin', 'win32'].includes(platform);
  const pathApi = platform === 'win32' ? path.win32 : path.posix;

  async function resolve(location) {
    if (!supported || typeof location !== 'string' || !pathApi.isAbsolute(location) || /[\0\r\n]/.test(location)) return null;
    if (platform === 'win32' && (pathApi.parse(location).root.length < 2 || !/\.exe$/i.test(location))) return null;
    const launcher = platform === 'darwin' && /\.app$/i.test(location)
      ? path.join(location, 'Contents/Resources/app/static/github.sh') : location;
    const validFile = await filesystem.stat(launcher).then(stat => stat.isFile(), () => false);
    if (!validFile || (platform === 'darwin' && !await filesystem.access(launcher, 1).then(() => true, () => false))) return null;
    return { path: location, launcher };
  }

  async function detect() {
    if (!supported) return null;
    const candidates = platform === 'win32' ? await windowsLaunchers(env.LOCALAPPDATA, filesystem) : [
      '/Applications/GitHub Desktop.app',
      path.join(home, 'Applications/GitHub Desktop.app'),
      '/usr/local/bin/github',
      '/opt/homebrew/bin/github'
    ];
    for (const candidate of candidates) {
      const installation = await resolve(candidate);
      if (installation) return installation;
    }
    return null;
  }

  async function status(pathOverride = '') {
    const [detected, configured] = await Promise.all([detect(), pathOverride ? resolve(pathOverride) : null]);
    return { detected: detected?.path || '', configured: configured?.path || '' };
  }

  return { detect, resolve, status };
}

module.exports = { createGitDesktopDiscovery, desktopLaunchArgs };
