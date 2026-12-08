const fs = require('fs'); const path = require('path'); const os = require('os'); const assert = require('assert/strict');
const { execFileSync } = require('child_process');
const { createHostCommands } = require('../main/services/hostCommands');
const { createGitService, parseStats } = require('../plugins/git/service');
const { createGitExternalApps } = require('../plugins/git/externalApps');
const { createGitDesktopDiscovery } = require('../main/services/gitDesktop');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'marina-git-'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
async function testExternalApps(service, repository) {
  const macApp = path.join(root, 'GitHub Desktop.app');
  const launcher = path.join(macApp, 'Contents/Resources/app/static/github.sh');
  fs.mkdirSync(path.dirname(launcher), { recursive: true });
  fs.writeFileSync(launcher, '#!/bin/sh\n', { mode: 0o755 });
  const desktops = createGitDesktopDiscovery({ platform: 'darwin' });
  assert.deepEqual(await desktops.resolve(macApp), { path: macApp, launcher });
  assert.equal((await desktops.status(macApp)).configured, macApp);
  assert.equal(await desktops.resolve('relative/github'), null);

  const calls = [];
  const desk = { enabled: { value: false }, path: { value: macApp } };
  const isletApp = path.join(root, 'Custom Islet.app');
  const overrides = { islet: isletApp };
  const settings = { git: { desktop: desk }, editor: { externalEditors: { overrides: { value: overrides } } } };
  const apps = createGitExternalApps({
    git: service,
    getSettings: () => settings,
    platform: 'darwin',
    discovery: {
      list: async configured => { assert.deepEqual(configured, overrides); return [{ id: 'islet', path: isletApp }]; },
      resolve: async (editor, location) => { assert.equal(editor.id, 'islet'); return { isletAppPath: location, executable: 'fake-node', prefixArgs: ['islet.mjs'] }; }
    },
    launch: async (...args) => calls.push(args)
  });
  const desktop = { app: 'github-desktop', contextId: repository.id };
  await assert.rejects(apps.open(desktop), /Enable GitHub Desktop/);
  desk.enabled.value = true;
  await apps.open(desktop);
  assert.deepEqual(calls, [[launcher, ['open', repository.cwd], { platform: 'darwin' }]]);
  desk.path.value = path.join(root, 'missing.app');
  await assert.rejects(apps.open(desktop), /configured GitHub Desktop location is unavailable/);

  const workingFile = path.join(repository.cwd, 'tracked working.js');
  fs.writeFileSync(workingFile, 'current contents');
  const symlink = path.join(repository.cwd, 'linked.js');
  fs.symlinkSync(workingFile, symlink);
  fs.unlinkSync(path.join(repository.cwd, 'renamed.js'));
  const snapshot = await service.snapshot(repository.id);
  const openFile = (name, source = snapshot) => apps.open({
    app: 'islet', contextId: repository.id, snapshotId: source.id, fileId: source.files.find(file => file.path === name).id
  });
  const isletOptions = { isletAppPath: isletApp, waitForExitMs: 20000 };
  await apps.open({ app: 'islet', contextId: repository.id });
  assert.deepEqual(calls.at(-1), ['fake-node', ['islet.mjs', 'diff', '--scope', 'all', '--', repository.cwd], isletOptions]);
  await openFile('tracked working.js');
  assert.deepEqual(calls.at(-1), ['fake-node', ['islet.mjs', 'diff', '--scope', 'untracked', '--file', 'tracked working.js', '--', repository.cwd], isletOptions]);
  await openFile('linked.js');
  assert(calls.at(-1)[1].includes('linked.js'), 'Islet can show Git’s symlink diff without opening the link target');
  await openFile('renamed.js');
  assert(calls.at(-1)[1].includes('unstaged'), 'Deleted files still have working-tree diffs');
  const branchSnapshot = await service.snapshot(repository.id, 'main');
  await openFile('renamed.js', branchSnapshot);
  assert.deepEqual(calls.at(-1)[1].slice(2, 8), ['--scope', 'branch', '--base', branchSnapshot.baseSha, '--file', 'renamed.js']);
  await assert.rejects(apps.open({ app: 'islet', contextId: repository.id, snapshotId: snapshot.id, fileId: 'unknown-file' }), /Choose a file/);
  const remotePath = '/repos/project % #';
  const remoteApps = createGitExternalApps({
    git: { context: () => ({ host: 'git@production:2222', cwd: remotePath }), text: async () => remotePath + '\n' },
    getSettings: () => settings, platform: 'darwin',
    discovery: {
      list: async () => [{ id: 'islet', path: isletApp }],
      resolve: async () => ({ executable: 'fake-islet' })
    },
    launch: async (...args) => calls.push(args)
  });
  await assert.rejects(remoteApps.open(desktop), /local worktree/);
  await remoteApps.open({ app: 'islet', contextId: repository.id });
  assert.deepEqual(calls.at(-1)[1], ['diff', '--scope', 'all', '--', 'ssh://git@production:2222/repos/project%20%25%20%23']);

  const windowsBase = 'C:/Users/Fixture/AppData/Local';
  const versions = ['app-3.9.0', 'app-3.10.1', 'other'];
  const fileCalls = [];
  const windowsDesktop = createGitDesktopDiscovery({
    platform: 'win32', env: { LOCALAPPDATA: windowsBase },
    filesystem: {
      readdir: async folder => { assert.equal(folder, path.win32.join(windowsBase, 'GitHubDesktop')); return versions; },
      stat: async file => { fileCalls.push(file); return { isFile: () => true }; }
    }
  });
  const executable = path.win32.join(windowsBase, 'GitHubDesktop/app-3.10.1/GitHubDesktop.exe');
  assert.deepEqual(await windowsDesktop.status(), { detected: executable, configured: '' });
  assert.deepEqual(fileCalls, [executable]);
  assert.equal(await windowsDesktop.resolve('C:/bad.cmd'), null);
  const windowsRepo = 'C:/Users/Fixture/Git worktrees/example';
  const windowsApps = createGitExternalApps({
    git: { context: () => ({ host: '__local__', cwd: windowsRepo }), text: async () => windowsRepo + '\n' },
    platform: 'win32', desktopDiscovery: windowsDesktop,
    getSettings: () => ({ git: { desktop: { enabled: { value: true } } } }),
    launch: async (command, args) => calls.push([command, args])
  });
  await windowsApps.open(desktop);
  assert.deepEqual(calls.at(-1), [executable, [`--cli-open=${windowsRepo}`]]);
}

async function test() {
  git('init', '-b', 'main'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
  fs.writeFileSync(path.join(root, 'file.js'), 'const answer = 1;\n'); git('add', '.'); git('commit', '-m', 'initial');
  const service = createGitService(createHostCommands(null));
  require('../plugins/git/operations').installGitOperations(service);
  const { repository } = await service.discover({ cwd: root, host: '__local__' }); assert(repository);
  assert.equal((await service.snapshot(repository.id)).files.length, 0);
  fs.writeFileSync(path.join(root, 'file.js'), 'const answer = 2;\n'); git('add', 'file.js');
  fs.appendFileSync(path.join(root, 'file.js'), 'console.log(answer);\n');
  const unusual = '- odd\n雪 $(false).js'; fs.writeFileSync(path.join(root, unusual), 'hello\n');
  let s = await service.snapshot(repository.id);
  assert.equal(s.files.length, 3); assert(s.files.some(f => f.scope === 'staged')); assert(s.files.some(f => f.scope === 'unstaged'));
  const untracked = s.files.find(f => f.path === unusual); assert.equal(untracked.added, 1);
  assert.equal((await service.content(s.id, untracked.id)).newText, 'hello\n');
  const staged = s.files.find(f => f.scope === 'staged'); const content = await service.content(s.id, staged.id);
  assert.match(content.oldText, /answer = 1/); assert.match(content.newText, /answer = 2/); assert(!content.newText.includes('console.log'));
  fs.writeFileSync(path.join(root, unusual), 'other\n'); await assert.rejects(service.content(s.id, untracked.id), /changed/);
  await assert.rejects(service.operation(s.id, 'stage', { all: true }), /changed/);
  s = await service.snapshot(repository.id); await service.operation(s.id, 'stage', { all: true });
  s = await service.snapshot(repository.id); assert(s.files.every(f => f.scope === 'staged'));
  await service.operation(s.id, 'unstage', { fileIds: [s.files.find(f => f.path === unusual).id] });
  assert.equal(git('ls-files', '--', unusual), '');
  git('add', '.'); git('commit', '-m', 'changes'); git('switch', '-c', 'feature');
  git('mv', 'file.js', 'renamed.js'); git('commit', '-m', 'rename');
  s = await service.snapshot(repository.id, 'main'); assert.equal(s.files.length, 1); assert.equal(s.files[0].status, 'R100');
  const renamed = await service.content(s.id, s.files[0].id); assert.equal(renamed.oldText, renamed.newText);
  assert.equal(git('branch', '--show-current').trim(), 'feature', 'Comparing does not switch branches');
  fs.writeFileSync(path.join(root, 'binary.dat'), Buffer.from([0, 1, 2])); s = await service.snapshot(repository.id);
  assert.match((await service.content(s.id, s.files.find(f => f.path === 'binary.dat').id)).unavailable, /Binary/);
  fs.symlinkSync('missing-target', path.join(root, 'broken-link')); s = await service.snapshot(repository.id);
  assert.equal((await service.content(s.id, s.files.find(f => f.path === 'broken-link').id)).newText, 'missing-target');
  fs.writeFileSync(path.join(root, 'large.txt'), Buffer.alloc(9 * 1024 * 1024, 97)); git('add', '--', 'large.txt');
  s = await service.snapshot(repository.id);
  assert.match((await service.content(s.id, s.files.find(f => f.path === 'large.txt').id)).unavailable, /2 MB/);
  assert.deepEqual([...parseStats('1\t2\t\0old\0new\0').values()], [{ added: 1, deleted: 2 }]);
  assert.equal((await service.discover({ cwd: os.tmpdir() })).repository, null);
  s = await service.snapshot(repository.id); await service.operation(s.id, 'createBranch', { branch: 'new-branch' });
  assert.equal(git('branch', '--show-current').trim(), 'new-branch');
  s = await service.snapshot(repository.id); await service.operation(s.id, 'switchBranch', { branch: 'feature' });
  const bare = path.join(root, 'remote.git'); git('init', '--bare', bare); git('remote', 'add', 'origin', bare);
  s = await service.snapshot(repository.id); await service.operation(s.id, 'push', { remote: 'origin', branch: 'feature' });
  s = await service.snapshot(repository.id); await service.operation(s.id, 'fetch', { remote: 'origin' });
  await testExternalApps(service, repository);
  console.log('PASS: Git app handoffs, launcher discovery, Windows executable arguments and selected-file scope and SSH roots');
  console.log('PASS: real Git staged/unstaged/untracked, counts, hostile filenames, stale snapshots, rename/branch comparison, binary files and non-repository discovery');
}
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(root, { recursive: true, force: true }));
