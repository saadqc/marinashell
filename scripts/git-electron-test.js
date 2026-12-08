const { app, BrowserWindow, dialog } = require('electron');
const fs = require('fs'); const os = require('os'); const path = require('path'); const assert = require('assert/strict');
const { execFileSync } = require('child_process');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'marina-git-ui-'));
const repository = path.join(root, 'repository'); fs.mkdirSync(repository);
const frontend = path.join(root, 'frontend'); fs.mkdirSync(frontend);
execFileSync('git', ['init', '-b', 'frontend-main'], { cwd: frontend, stdio: 'pipe' });
fs.writeFileSync(path.join(frontend, 'frontend-only.txt'), 'Frontend working change\n');
const noRepository = path.join(root, 'no-repository'); fs.mkdirSync(noRepository);
const git = (...args) => execFileSync('git', args, { cwd: repository, stdio: 'pipe' });
git('init', '-b', 'main'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
const file = path.join(repository, 'src/features/browse/ChangesetNavigationFixture.js'); fs.mkdirSync(path.dirname(file), { recursive: true });
const lines = Array.from({ length: 80 }, (_, i) => `const item${i} = ${i};`);
fs.writeFileSync(file, lines.join('\n') + '\n'); git('add', '.'); git('commit', '-m', 'initial');
for (const i of [5, 35, 65]) lines[i] += ' // changed'; fs.writeFileSync(file, lines.join('\n') + '\n');
for (let i = 0; i < 25; i++) fs.writeFileSync(path.join(path.dirname(file), `AdditionalChangesetFixture${i}.js`), `export const value = ${i};\n`);
os.homedir = () => root; process.env.HOME = root; app.setPath('userData', root);
fs.mkdirSync(path.join(root, '.marinashell'));
const gh = path.join(root, 'gh-fixture');
const isletFixture = path.join(root, 'islet-fixture');
fs.writeFileSync(isletFixture, '#!/bin/sh\nif test -e "$0.fail"; then echo "Unknown option: --scope" >&2; exit 1; fi\nprintf "%s\\n" "$@" > "$0.capture"\n', { mode: 0o755 });
const desktopApp = path.join(root, 'Custom GitHub Desktop.app');
const desktopFixture = path.join(desktopApp, 'Contents/Resources/app/static/github.sh');
let browseResult;
if (process.platform === 'darwin') {
  fs.mkdirSync(path.dirname(desktopFixture), { recursive: true });
  fs.writeFileSync(desktopFixture, '#!/bin/sh\nprintf "%s\\n" "$@" > "$0.capture"\n', { mode: 0o755 });
  const automaticApp = path.join(root, 'Applications/GitHub Desktop.app');
  fs.mkdirSync(path.dirname(automaticApp), { recursive: true });
  fs.cpSync(desktopApp, automaticApp, { recursive: true });
  const showOpenDialog = dialog.showOpenDialog;
  dialog.showOpenDialog = (parent, options) => {
    if (options.title !== 'Choose GitHub Desktop') return showOpenDialog(parent, options);
    assert.deepEqual(options.properties, ['openFile']);
    return Promise.resolve(browseResult);
  };
}

fs.writeFileSync(gh, `#!/bin/sh
case "$1:$2" in
  --version:) echo 'gh version fixture';;
  auth:status) echo '{"hosts":{"github.com":[{"login":"fixture","active":true}]}}';;
  pr:list)
    case "$4" in
      github.com/fixture/infrastructure) title="Infrastructure PR";;
      github.com/fixture/frontend) title="Frontend PR";;
      *) exit 1;;
    esac
    printf '[{"number":1,"title":"%s","state":"OPEN","headRefName":"feature","baseRefName":"main"}]\\n' "$title";;
  api:*)
    case "$*" in
      *compare*) echo '{"merge_base_commit":{"sha":"base"}}';;
      *files?per_page=100*) echo '[]';;
      *) echo '{"base":{"ref":"main","sha":"base"},"head":{"ref":"feature","sha":"head"},"user":{"login":"fixture"}}';;
    esac;;
  *) exit 1;;
esac
`, { mode: 0o755 });
fs.writeFileSync(path.join(root, '.marinashell', 'settings.json'), JSON.stringify({ editor: { externalEditors: { overrides: { value: { islet: isletFixture } } } }, plugins: { enabled: { list: { value: ['git', 'editor', 'run-configurations'] } } }, ui: { session: { restoreTabs: { value: true } } }, git: { github: { paths: { value: { __local__: gh } } } } }));
const tabs = [
  { id: 'fixture', currentPath: repository, groupId: 'infrastructure' },
  { id: 'frontend', currentPath: frontend, groupId: 'gene' },
  { id: 'outside', currentPath: noRepository, groupId: 'gene' },
  { id: 'scratchpad', currentPath: noRepository, groupId: '' }
].map(tab => ({ ...tab, host: '__local__', sessionType: 'local', connected: true }));
const tabGroups = [{ id: 'infrastructure', name: 'Infrastructure' }, { id: 'gene', name: 'GeneVariant' }];
fs.writeFileSync(path.join(root, 'state.json'), JSON.stringify({ tabs, tabGroups, activeTabId: 'fixture' }));
if (process.env.MARINASHELL_TEST_APP) { app.setAppPath(process.env.MARINASHELL_TEST_APP); require(path.join(process.env.MARINASHELL_TEST_APP, 'main/app')); } else require('../main/app');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms)); let window;
let sshFixture;
const run = code => window.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
async function wait(code, label) { for (let i = 0; i < 150; i++) { if (await run(`return Boolean(${code})`)) return; await delay(100); } throw new Error('Timed out: ' + label); }
async function verifyExternalApps() {
  const showFileMenu = `document.querySelector('.git-files [data-file]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 250, clientY: 170 }));`;
  const options = `[...document.querySelectorAll('.git-file-context-menu.open button')].map(button=>button.textContent)`;
  await run(showFileMenu);
  assert.deepEqual(await run(`return ${options}`), ['MarinaShell', 'Islet'], 'GitHub Desktop is opt-in');
  await run(`document.querySelector('.git-file-context-menu button').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));`);
  assert.equal(await run(`return Boolean(document.querySelector('.git-file-context-menu.open'))`), false);

  await run(`await api.openSettings();`);
  const settingsWindow = BrowserWindow.getAllWindows().find(other => other !== window);
  assert(settingsWindow, 'Settings window opens');
  for (let tries = 0; tries < 100 && (settingsWindow.webContents.isLoading() || !settingsWindow.webContents.getURL()); tries++) await delay(50);
  const settings = code => settingsWindow.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
  await settings(`document.querySelector('[href="#preferences-git"]').click();`);
  for (let tries = 0; tries < 100 && !(await settings(`return document.querySelector('#github-desktop-status').textContent.startsWith('Detected ')`)); tries++) await delay(50);
  assert.match(await settings(`return document.querySelector('#github-desktop-status').textContent`), /^Detected .*GitHub Desktop\.app$/);
  assert.equal(await settings(`return document.querySelector('#git-default-target').value`), 'marinashell');
  assert.equal(await settings(`return document.querySelector('#git-default-target [value="github-desktop"]').disabled`), true);

  browseResult = { canceled: false, filePaths: [desktopApp] };
  await settings(`document.querySelector('#github-desktop-browse').click();`);
  for (let tries = 0; tries < 100 && !(await settings(`return document.querySelector('#github-desktop-status').textContent.startsWith('Using custom location ')`)); tries++) await delay(50);
  assert.match(await settings(`return document.querySelector('#github-desktop-status').textContent`), /Using custom location .*Custom GitHub Desktop\.app/);
  browseResult = { canceled: true, filePaths: [] };
  await settings(`document.querySelector('#github-desktop-browse').click();`);
  assert.equal(await settings(`return document.querySelector('#github-desktop-path').value`), desktopApp);
  await settings(`document.querySelector('#github-desktop-reset').click();`);
  assert.equal(await settings(`return document.querySelector('#github-desktop-path').value`), '');
  await settings(`document.querySelector('#github-desktop-detect').click();`);
  for (let tries = 0; tries < 100 && !(await settings(`return document.querySelector('#github-desktop-status').textContent.startsWith('Detected ')`)); tries++) await delay(50);
  assert.match(await settings(`return document.querySelector('#github-desktop-status').textContent`), /^Detected /);

  browseResult = { canceled: false, filePaths: [desktopApp] };
  await settings(`
    document.querySelector('#github-desktop-browse').click();
    document.querySelector('#github-desktop-enabled').click();
    const target = document.querySelector('#git-default-target');
    target.value = 'github-desktop'; target.dispatchEvent(new Event('change'));
  `);
  await wait(`(await api.getSettings()).git.open.defaultTarget.value === 'github-desktop' &&
    (await api.getSettings()).git.desktop.enabled.value && (await api.getSettings()).git.desktop.path.value === ${JSON.stringify(desktopApp)}`, 'GitHub Desktop preferences saved');
  fs.writeFileSync(path.join(root, 'git-desktop-settings.png'), (await settingsWindow.webContents.capturePage()).toPNG());
  settingsWindow.close();
  window.focus();
  await wait(`document.hasFocus()`, 'Workspace focused after closing Settings');

  await run(showFileMenu);
  assert.deepEqual(await run(`return ${options}`), ['MarinaShell', 'Islet', 'GitHub Desktop']);
  assert.equal(await run(`
    const option = document.querySelector('.git-file-context-menu button:last-child');
    const rect = option.getBoundingClientRect(); return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === option;
  `), true, 'The compact menu can be selected with a pointer');
  fs.writeFileSync(path.join(root, 'git-open-with.png'), (await window.webContents.capturePage()).toPNG());
  await run(`[...document.querySelectorAll('.git-file-context-menu button')].find(option=>option.textContent==='Islet').click();`);
  await verifyLaunch(isletFixture, ['diff', '--scope', 'unstaged', '--file', path.relative(repository, file), '--', fs.realpathSync(repository)]);
  await run(showFileMenu);
  await run(`document.querySelector('.git-file-context-menu button:last-child').click();`);
  await verifyLaunch(desktopFixture, ['open', fs.realpathSync(repository)]);

  await run(`document.querySelector('[data-view="terminal"]').click();`);
  await wait(`document.querySelector('[data-tab-id="fixture"] .xterm')`, 'Terminal restored before opening its menu');
  await run(`document.querySelector('[data-tab-id="fixture"] .xterm').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:200,clientY:250}));`);
  await wait(`document.querySelector('.terminal-context-menu.open .context-submenu-trigger:not(:disabled)')`, 'Current terminal repository resolves');
  assert.equal(await run(`return [...document.querySelectorAll('.terminal-context-menu.open > button')].some(button=>button.textContent==='Git Diff')`), false);
  assert(await run(`return document.querySelector('.terminal-context-menu.open').getBoundingClientRect().width <= 210`), 'The terminal menu stays compact');
  await openTerminalChoice('MarinaShell', false);
  assert.deepEqual(
    await run(`return [...document.querySelectorAll('.terminal-context-menu.open .context-submenu.open button')].map(option=>option.textContent)`),
    ['MarinaShell', 'Islet', 'GitHub Desktop']
  );
  assert.equal(await run(`
    const option = document.querySelector('.terminal-context-menu .context-submenu button:last-child');
    const rect = option.getBoundingClientRect(); return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === option;
  `), true, 'The terminal submenu is clickable at its rendered position');
  fs.writeFileSync(path.join(root, 'terminal-open-with.png'), (await window.webContents.capturePage()).toPNG());
  await openTerminalChoice('MarinaShell', true);
  await wait(`document.querySelector('.git-workspace[aria-busy="false"] .cm-editor')`, 'Explicit MarinaShell opens the diff even with an external default');
  assert.equal(await run(`return (await api.getSettings()).git.open.defaultTarget.value`), 'github-desktop');

  await run(`document.querySelector('[data-project-id="gene"]').click();`);
  await wait(`!document.querySelector('[data-view="git"]').hidden`, 'Second project owns an available Git context');
  await run(`document.querySelector('[data-view="git"]').click();`);
  await verifyLaunch(desktopFixture, ['open', fs.realpathSync(frontend)]);
  await setDefault('islet');
  await run(`document.querySelector('[data-view="git"]').click();`);
  await verifyLaunch(isletFixture, ['diff', '--scope', 'all', '--', fs.realpathSync(frontend)]);

  fs.writeFileSync(isletFixture + '.fail', '');
  await run(`document.querySelector('[data-view="git"]').click();`);
  await wait(`document.querySelector('dialog[open]')?.textContent.includes('Update Islet or select a newer installation')`, 'An older Islet reports the update required for Git diffs');
  await run(`document.querySelector('dialog[open] button').click()`);
  fs.unlinkSync(isletFixture + '.fail');

  await run(`document.querySelector('[data-view="git"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:32,clientY:160}));`);
  assert.deepEqual(await run(`return [...document.querySelectorAll('.git-sidebar-context-menu.open button')].map(option=>option.textContent)`), ['MarinaShell', 'Islet', 'GitHub Desktop']);
  fs.writeFileSync(path.join(root, 'git-sidebar-open-with.png'), (await window.webContents.capturePage()).toPNG());
  await run(`document.querySelector('.git-sidebar-context-menu.open button').click()`);
  await wait(`document.querySelector('.git-files')?.textContent.includes('frontend-only.txt')`, 'Sidebar override opens the corresponding repository');
  await run(`
    document.querySelector('#session-tabs [data-tab-id="outside"]').click();
    document.querySelector('[data-view="terminal"]').click();
    const terminal = document.querySelector('[data-tab-id="outside"] .xterm');
    let menuOpened = false;
    api.onSshCwd(event => {
      if (!menuOpened && event.tabId === 'outside' && event.cwd.endsWith('/frontend')) {
        menuOpened = true;
        terminal.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:180,clientY:250}));
      }
    });
    api.write('outside', ${JSON.stringify('cd -- ' + JSON.stringify(frontend) + '\n')});
  `);
  await openTerminalChoice('GitHub Desktop');
  await verifyLaunch(desktopFixture, ['open', fs.realpathSync(frontend)]);
  await run(`api.write('outside', ${JSON.stringify('cd -- ' + JSON.stringify(noRepository) + '\n')});`);
  await wait(`!(await api.invoke('plugin:git:discover', { tabId: 'outside', host: '__local__', cwd: ${JSON.stringify(frontend)} })).repository`, 'Tracked shell cwd supersedes the supplied previous directory');

  await run(`document.querySelector('#session-tabs [data-tab-id="frontend"]').click();`);
  await setDefault('marinashell');
  await run(`document.querySelector('[data-project-id="infrastructure"]').click();`);
  await run(`document.querySelector('[data-view="git"]').click();`);
  await wait(`document.querySelector('.git-workspace[aria-busy="false"] .cm-editor')`, 'Saved built-in default restored');
  console.log('OPEN WITH SCREENSHOTS', root);
}

async function setDefault(app) {
  await run(`const settings = await api.getSettings(); settings.git.open.defaultTarget.value = ${JSON.stringify(app)}; await api.updateSettings(settings);`);
}

async function verifyLaunch(executable, args) {
  const capture = executable + '.capture';
  for (let tries = 0; tries < 100 && !fs.existsSync(capture); tries++) await delay(50);
  assert.deepEqual(fs.readFileSync(capture, 'utf8').trimEnd().split('\n'), args);
  fs.unlinkSync(capture);
}

async function openTerminalChoice(title, choose = true) {
  await wait(`document.querySelector('.terminal-context-menu.open .context-submenu-trigger:not(:disabled)')`, 'Terminal Git apps resolve');
  await run(`document.querySelector('.terminal-context-menu.open .context-submenu-trigger').click();`);
  if (choose) await run(`[...document.querySelectorAll('.terminal-context-menu.open .context-submenu.open button')].find(option=>option.textContent === ${JSON.stringify(title)}).click();`);

}

app.whenReady().then(async () => {
  for (let i = 0; i < 100; i++) { window = BrowserWindow.getAllWindows()[0]; if (window && !window.webContents.isLoading()) break; await delay(50); }
  window.setSize(1300, 900);
  await wait(`document.querySelector('[data-view="git"]') && !document.querySelector('[data-view="git"]').hidden`, 'Repository-aware Git icon');
  await run(`document.querySelector('[data-view="git"]').click()`);
  await wait(`document.querySelector('.mse-diff .cm-editor')`, 'CodeMirror Git diff');
  const geometry = await run(`
    const rect = selector => { const r=document.querySelector(selector).getBoundingClientRect(); return {top:r.top,bottom:r.bottom,height:r.height,width:r.width}; };
    return {root:rect('.git-workspace'),toolbar:rect('.git-main-toolbar'),body:rect('.git-body'),diff:rect('.mse-diff-content'),files:rect('.git-files'),fileHeading:rect('.git-files-heading'),diffToolbar:rect('.mse-diff-toolbar')};
  `);
  assert(geometry.toolbar.height <= 42, 'Git controls use one compact row');
  assert(geometry.body.top - geometry.root.top <= 42, 'No redundant header or status rows above the changeset');
  assert(Math.abs(geometry.fileHeading.bottom - geometry.diffToolbar.bottom) <= 1, 'File list and diff headers align');
  assert(geometry.diff.height > geometry.root.height - 85, 'Diff fills the remaining workspace');
  assert(geometry.files.width >= 280, 'Wider changeset list at desktop size');
  console.log('LAYOUT', JSON.stringify(geometry));
  if (process.platform === 'darwin') await verifyExternalApps();
  await run(`document.querySelector('.git-operations summary').click()`);
  assert.equal(await run(`return document.querySelector('.git-operations').open`), true);
  assert.equal(await run(`return document.querySelectorAll('.git-operations button').length`), 10);
  assert.equal(await run(`return document.querySelector('.git-body').getBoundingClientRect().top`), geometry.body.top, 'Opening operations does not shrink the editor');
  await run(`document.querySelector('.git-operations summary').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  assert.equal(await run(`return document.querySelector('.git-operations').open`), false);
  await run(`document.querySelector('.git-comparison summary').click();const s=document.querySelector('[aria-label="Filter branches"]');s.value='main';s.dispatchEvent(new Event('input'))`);
  assert.equal(await run(`return document.querySelector('[aria-label="Compare against branch"]').options.length`), 2);
  await run(`const s=document.querySelector('[aria-label="Compare against branch"]');s.value='main';s.dispatchEvent(new Event('change'))`);
  await wait(`document.querySelector('.git-comparison summary').textContent==='Since main' && document.querySelector('.git-workspace').getAttribute('aria-busy')==='false'`, 'Branch comparison from compact picker');
  assert.equal(await run(`return document.querySelector('.git-operations [data-action="stage"]').disabled`), true);
  await run(`const s=document.querySelector('[aria-label="Compare against branch"]');s.value='';s.dispatchEvent(new Event('change'))`);
  await wait(`document.querySelector('.mse-diff .cm-editor') && document.querySelector('.git-workspace').getAttribute('aria-busy')==='false'`, 'Return to working changes');
  assert.match(await run(`return document.querySelector('.mse-diff-toolbar').textContent`), /1 of 3/);
  await run(`document.querySelector('[aria-label="Next change"]').click()`);
  assert.match(await run(`return document.querySelector('.mse-diff-toolbar').textContent`), /2 of 3/);
  await run(`const s=document.querySelector('[aria-label="Diff view mode"]');s.value='split';s.dispatchEvent(new Event('change'))`);
  await wait(`document.querySelector('.cm-mergeView')`, 'Split diff');
  assert.equal(await run(`return document.querySelectorAll('.cm-mergeView .cm-editor').length`), 2);
  assert.match(await run(`return document.querySelector('.mse-diff-toolbar').textContent`), /2 of 3/);
  assert.equal(await run(`return (await api.getSettings()).editor.preferences.diffMode.value`), 'split');
  assert.equal(await run(`return document.querySelector('.cm-content').getAttribute('contenteditable')`), 'false');
  await run(`[...document.querySelectorAll('.git-tabs button')].find(button=>button.textContent==='Pull Requests').click()`);
  await wait(`document.querySelector('.git-prs')?.textContent.includes('No supported GitHub remote')`, 'PR setup state without a GitHub remote');
  await run(`document.querySelector('.git-workspace').closest('.dock-leaf').querySelector('[data-action="refresh"]').click()`);
  await wait(`document.querySelector('.git-prs')?.textContent.includes('No supported GitHub remote')`, 'Dock refresh retains PR view');
  assert.equal(await run(`return document.querySelector('.git-tabs [aria-pressed="true"]').textContent`), 'Pull Requests');
  // Exercise the real PR renderer and CodeMirror with deterministic GitHub responses.
  // This fixture never contacts GitHub or creates a PR in a user's repository.
  await run(`
    const {mountPullRequests}=await import(new URL('./plugins/git/github-ui.js',location.href));
    window.prCalls=[];window.prUrls=[];window.prAccount='';
    const prs=Array.from({length:8},(_,i)=>({number:i+1,title:'Connect gene and variant pages to the backend APIs '+(i+1),state:i%2?'OPEN':'MERGED',headRefName:i===2?'main':'feature/'+(i+1),baseRefName:'development'}));
    const oldText=Array.from({length:80},(_,i)=>'const value'+i+' = '+i+';').join('\\n');
    const newText=oldText.replace('value5 = 5','value5 = 105').replace('value35 = 35','value35 = 135').replace('value65 = 65','value65 = 165');
    const call=async(name,payload)=>{
      prCalls.push({name,payload});
      if(name==='github-status')return {available:true,remote:payload.remote||'origin',remotes:[{name:'origin',hostname:'github.com',repo:'fixture/repository'},{name:'upstream',hostname:'github.com',repo:'fixture/upstream'}],accounts:[{login:'alice',active:true},{login:'bob',active:false}],account:prAccount};
      if(name==='github-list'){if(payload.query==='error')throw Error('GitHub fixture unavailable');return {prs:payload.query==='none'?[]:payload.query==='second'?[prs[1]]:prs};}
      if(name==='github-review'){const pr=prs.find(p=>p.number===payload.number);return {...pr,author:'alice',head:pr.headRefName,base:pr.baseRefName,url:'https://github.com/fixture/repository/pull/'+pr.number,reviewId:'pr-'+pr.number,files:Array.from({length:26},(_,i)=>({id:String(i),path:'src/features/browse/VeryLongPullRequestChangesetFixture'+i+'.js',added:3,deleted:3}))};}
      if(name==='github-content')return {oldText,newText,name:'fixture.js'};
      if(name==='github-account'){prAccount=payload.account;return {};}
      if(name==='github-branch-url')return {url:'https://github.com/fixture/repository/tree/'+encodeURIComponent(payload.branch)};
      throw Error('Unexpected fixture request: '+name);
    };
    window.prFixtureCleanup=mountPullRequests(document.querySelector('.git-workspace > .git-body'),{repository:{id:'fixture'},call,api:{getSettings:()=>api.getSettings(),invoke:(...args)=>api.invoke(...args),openExternal:async url=>prUrls.push(url)},branch:'main',branches:['main','feature/one']});
  `);
  await wait(`document.querySelector('.git-prs .cm-editor')`, 'PR fixture diff');
  assert.match(await run(`return document.querySelector('.git-pr-picker summary').textContent`), /^#3 /, 'Current branch PR is selected');
  assert.equal(await run(`return document.querySelector('.git-prs > .git-status').textContent`), '');
  assert.equal(await run(`return document.querySelectorAll('.git-pr-list button').length`), 8);
  const prGeometry=await run(`const root=document.querySelector('.git-prs').getBoundingClientRect();const toolbar=document.querySelector('.git-pr-toolbar').getBoundingClientRect();const body=document.querySelector('.git-pr-review .git-body').getBoundingClientRect();return {toolbarHeight:toolbar.height,bodyOffset:body.top-root.top,rootHeight:root.height,diffHeight:document.querySelector('.git-prs .mse-diff-content').getBoundingClientRect().height};`);
  assert(prGeometry.toolbarHeight<=42 && prGeometry.bodyOffset<=42, 'PR chrome uses one compact row');
  assert(prGeometry.diffHeight>prGeometry.rootHeight-85, 'PR diff fills the remaining space');
  console.log('PR LAYOUT',JSON.stringify(prGeometry));
  await run(`document.querySelector('.git-pr-picker summary').click()`);
  assert.equal(await run(`return document.querySelector('.git-pr-review .git-body').getBoundingClientRect().top-document.querySelector('.git-prs').getBoundingClientRect().top`), prGeometry.bodyOffset, 'PR picker overlays rather than shrinking the diff');
  await run(`document.querySelector('.git-pr-list [data-pr="2"]').click()`);
  await wait(`document.querySelector('.git-prs .cm-editor') && document.querySelector('.git-pr-picker summary').textContent.startsWith('#2 ')`, 'Switch PR');
  assert.equal(await run(`return document.querySelector('.git-pr-picker').open`), false);
  await run(`document.querySelector('.git-pr-picker summary').click();document.querySelector('.git-pr-list [data-pr="3"]').click()`);
  await wait(`document.querySelector('.git-prs .cm-editor') && document.querySelector('.git-pr-picker summary').textContent.startsWith('#3 ')`, 'Reopen cached PR metadata');
  assert.equal(await run(`return prCalls.filter(c=>c.name==='github-review' && c.payload.number===3).length`), 1, 'PR switching reuses metadata until explicit refresh');
  await run(`document.querySelector('.git-pr-picker summary').click();document.querySelector('.git-pr-list [data-pr="2"]').click()`);
  await wait(`document.querySelector('.git-prs .cm-editor') && document.querySelector('.git-pr-picker summary').textContent.startsWith('#2 ')`, 'Return to second PR');
  await run(`document.querySelector('[aria-label="Open PR in browser"]').click()`);
  assert.equal(await run(`return prUrls.at(-1)`), 'https://github.com/fixture/repository/pull/2');
  await run(`document.querySelector('.git-pr-branch summary').click();const b=document.querySelector('[aria-label="Branch in browser"]');b.value='feature/one';document.querySelector('.git-pr-branch button').click()`);
  await wait(`prUrls.length===2`, 'Open branch in browser');
  assert.match(await run(`return prUrls.at(-1)`), /feature%2Fone$/);
  await run(`document.querySelector('.git-pr-connection summary').click();const a=document.querySelector('[aria-label="Project GitHub account"]');a.value='bob';a.dispatchEvent(new Event('change'))`);
  await wait(`document.querySelector('.git-prs .cm-editor') && prAccount==='bob' && document.querySelector('.git-pr-connection summary').title.includes('bob')`, 'Switch project account');
  await run(`const r=document.querySelector('[aria-label="GitHub remote"]');r.value='upstream';r.dispatchEvent(new Event('change'))`);
  await wait(`document.querySelector('.git-prs .cm-editor') && document.querySelector('.git-pr-connection summary').textContent==='upstream'`, 'Switch GitHub remote');
  await run(`document.querySelector('.git-pr-picker summary').click();const q=document.querySelector('[aria-label="Search pull requests"]');q.value='none';q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))`);
  await wait(`document.querySelector('.git-prs > .git-status').textContent==='No matching pull requests'`, 'Empty PR search');
  assert.equal(await run(`return document.querySelector('.git-pr-review .cm-editor')`), null, 'Empty searches clear stale diffs');
  assert.equal(await run(`return document.querySelector('[aria-label="Open PR in browser"]').disabled`), true);
  await run(`const q=document.querySelector('[aria-label="Search pull requests"]');q.value='error';q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))`);
  await wait(`document.querySelector('.git-prs > .git-status').textContent==='GitHub fixture unavailable'`, 'Visible PR search error');
  await run(`const q=document.querySelector('[aria-label="Search pull requests"]');q.value='second';q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))`);
  await wait(`document.querySelector('.git-prs .cm-editor') && document.querySelector('.git-pr-picker summary').textContent.startsWith('#2 ')`, 'PR search recovery');
  await run(`document.querySelector('.git-prs [aria-label="Next change"]').click()`);
  assert.match(await run(`return document.querySelector('.git-prs .mse-diff-toolbar').textContent`), /2 of 3/);
  await run(`const s=document.querySelector('.git-prs [aria-label="Diff view mode"]');s.value='unified';s.dispatchEvent(new Event('change'))`);
  assert.equal(await run(`return document.querySelectorAll('.git-prs .cm-editor').length`), 1);
  await run(`const s=document.querySelector('.git-prs [aria-label="Diff view mode"]');s.value='split';s.dispatchEvent(new Event('change'))`);
  await run(`await prFixtureCleanup.refresh()`);
  await wait(`document.querySelector('.git-prs .cm-mergeView') && document.querySelector('.git-pr-picker summary').textContent.startsWith('#2 ')`, 'PR refresh preserves selection and diff mode');
  await run(`[...document.querySelectorAll('.git-pr-toolbar > button')].find(b=>b.textContent==='New PR').click()`);
  await wait(`document.querySelector('dialog[open]')`, 'New PR form remains accessible');
  await run(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent==='Cancel').click()`);
  await delay(250);
  fs.writeFileSync(path.join(root, 'git-prs.png'), (await window.webContents.capturePage()).toPNG());console.log('PR SCREENSHOT',path.join(root,'git-prs.png'));
  window.setSize(760,700);await delay(250);
  assert.equal(await run(`const t=document.querySelector('.git-pr-toolbar');return t.scrollWidth<=t.clientWidth`), true, 'PR toolbar fits narrow windows');
  fs.writeFileSync(path.join(root, 'git-prs-narrow.png'), (await window.webContents.capturePage()).toPNG());
  window.setSize(1300,900);await delay(250);
  await run(`prFixtureCleanup()`);
  console.log('PASS: compact PR picker, search/empty/error recovery, account/remote switching, browser links and shared diff navigation');
  await run(`[...document.querySelectorAll('.git-tabs button')].find(button=>button.textContent==='Diff').click()`);
  await wait(`document.querySelector('.cm-mergeView')`, 'Return from PRs reuses saved split diff');
  window.setSize(760, 700); await delay(250);
  const narrow = await run(`const r=document.querySelector('.git-workspace').getBoundingClientRect();return {overflow:document.querySelector('.git-main-toolbar').scrollWidth>r.width,diffWidth:document.querySelector('.mse-diff-content').getBoundingClientRect().width,toolbarWidth:document.querySelector('.mse-diff-toolbar').clientWidth,toolbarScroll:document.querySelector('.mse-diff-toolbar').scrollWidth};`);
  assert.equal(narrow.overflow, false, 'Toolbar fits narrow windows');
  assert(narrow.diffWidth > 300, 'Diff remains usable in a narrow window');
  assert(narrow.toolbarScroll <= narrow.toolbarWidth, 'File title truncates before controls overflow');
  fs.writeFileSync(path.join(root, 'git-diff-narrow.png'), (await window.webContents.capturePage()).toPNG());
  window.setSize(1300, 900); await delay(250);
  fs.writeFileSync(path.join(root, 'git-diff.png'), (await window.webContents.capturePage()).toPNG()); console.log('SCREENSHOT', path.join(root, 'git-diff.png'));
  fs.writeFileSync(path.join(repository, 'refresh-fixture.txt'), 'refresh test\n');
  await run(`document.querySelector('.git-workspace').closest('.dock-leaf').querySelector('[data-action="refresh"]').click()`);
  await wait(`document.querySelector('.git-workspace').getAttribute('aria-busy')==='false' && document.querySelector('.git-files').textContent.includes('refresh-fixture.txt')`, 'Dock refresh updates Git files');
  assert.equal(await run(`return document.querySelector('.git-status').textContent`), '', 'Successful refresh has no redundant status row');
  git('remote', 'add', 'origin', 'https://github.com/fixture/infrastructure.git');
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/fixture/frontend.git'], { cwd: frontend });
  await run(`document.querySelector('[data-view="terminal"]').click();
    document.querySelector('[data-tab-id="fixture"] .xterm').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));`);
  await openTerminalChoice('MarinaShell');
  await wait(`document.querySelector('.git-workspace[aria-busy="false"]') && document.querySelector('.git-files')?.textContent.includes('refresh-fixture.txt')`, 'Git Diff from terminal context menu');
  await run(`const s=document.querySelector('[aria-label="Compare against branch"]');s.value='main';s.dispatchEvent(new Event('change'))`);
  await wait(`document.querySelector('.git-workspace[aria-busy="false"] .git-comparison summary')?.textContent==='Since main'`, 'Infrastructure comparison selected');
  await run(`[...document.querySelectorAll('.git-tabs button')].find(button=>button.textContent==='Pull Requests').click()`);
  await wait(`document.querySelector('.git-pr-picker summary')?.textContent==='#1 Infrastructure PR'`, 'Infrastructure pull requests');
  await run(`document.querySelector('[data-project-id="gene"]').click()`);
  await wait(`!document.querySelector('[data-view="git"]').hidden`, 'Git available in GeneVariant');
  await run(`document.querySelector('[data-view="git"]').click();
    if (document.querySelector('.git-prs')?.textContent.includes('Infrastructure PR')) throw Error('Previous project PR stayed visible');`);
  await wait(`document.querySelector('.git-pr-picker summary')?.textContent==='#1 Frontend PR'`, 'Pull Requests follows the GeneVariant Frontend terminal');
  assert.equal(await run(`return document.querySelector('.git-pr-connection summary').title.split(' · ')[1]`), 'github.com/fixture/frontend');
  const projectScreenshot = path.join(root, 'git-active-project.png');
  fs.writeFileSync(projectScreenshot, (await window.webContents.capturePage()).toPNG());
  console.log('PROJECT SCREENSHOT', projectScreenshot);
  await run(`[...document.querySelectorAll('.git-tabs button')].find(button=>button.textContent==='Diff').click()`);
  await wait(`document.querySelector('.git-files')?.textContent.includes('frontend-only.txt')`, 'Diff follows the Frontend terminal');
  await run(`document.querySelector('#session-tabs [data-tab-id="outside"]').click()`);
  await wait(`document.querySelector('.git-status')?.textContent==='This terminal is outside a Git worktree.'`, 'Non-repository terminal clears Git view');
  assert.equal(await run(`return Boolean(document.querySelector('.git-files, .git-prs, .git-operations'))`), false);
  await run(`document.querySelector('[data-project-id="infrastructure"]').click()`);
  await wait(`!document.querySelector('[data-view="git"]').hidden`, 'Git available in Infrastructure');
  await run(`document.querySelector('[data-view="git"]').click()`);
  await wait(`document.querySelector('.git-files')?.textContent.includes('refresh-fixture.txt')`, 'Diff returns to the Infrastructure repository');
  console.log('PASS: Git Diff and Pull Requests follow project and terminal selection after opening Git from the terminal menu');
  await run(`document.querySelector('[data-project-id=""]').click()`);
  const configuration = await run(`return api.invoke('plugin:run-configurations:save',{configuration:{name:'Manual',type:'shell',mode:'commands',target:'true',cwd:${JSON.stringify(repository)},expiryDurationMs:900000}})`);
  assert(configuration.ok, configuration.error); assert.equal(configuration.configuration.createdVia, 'ui');
  await run(`document.querySelector('#run-toolbar [aria-label="Edit configurations"]').click()`);
  await wait(`document.querySelector('.run-editor[open]')`, 'Configuration management');
  assert.equal(await run(`return document.querySelector('[aria-label="Configuration project filter"]').selectedOptions[0].textContent`), 'All projects');
  assert.equal(await run(`return document.querySelector('[aria-label="Configuration expiry"]').value`), '900000');
  await run(`const s=document.querySelector('[aria-label="Created via MCP filter"]');s.value='mcp';s.dispatchEvent(new Event('change'))`);
  assert.equal(await run(`return document.querySelectorAll('.run-tree-item').length`), 0, 'MCP filter excludes a manual definition');
  sshFixture = await require('./pydebug-ssh-fixture').createSshFixture(root);
  fs.mkdirSync(path.join(root, '.ssh'), { recursive: true }); fs.writeFileSync(path.join(root, '.ssh', 'config'), `Host git-ssh\n  HostName 127.0.0.1\n  Port ${sshFixture.port}\n  User fixture\n`);
  fs.writeFileSync(path.join(repository, 'remote-雪.txt'), 'remote content\n');
  const discovery = await run(`return api.invoke('plugin:git:discover',{host:'git-ssh',cwd:${JSON.stringify(repository)}})`); assert(discovery.ok, discovery.error);
  const remote = await run(`return api.invoke('plugin:git:snapshot',{contextId:${JSON.stringify(discovery.repository.id)}})`); assert(remote.ok, remote.error);
  const changed = remote.files.find(f => f.path === 'remote-雪.txt'); assert(changed); assert.equal(changed.added, 1);
  const remoteContent = await run(`return api.invoke('plugin:git:content',{snapshotId:${JSON.stringify(remote.id)},fileId:${JSON.stringify(changed.id)}})`); assert(remoteContent.ok, remoteContent.error); assert.equal(remoteContent.newText, 'remote content\n');
  console.log('PASS: actual Session Manager SSH Git discovery, Unicode filenames, counts and remote file contents');
  console.log('PASS: real Git plugin discovery, CodeMirror unified/split diff, hunk navigation, mode persistence, read-only content and trusted UI configuration creation');
}).catch(async error => {
  console.error(error); process.exitCode = 1;
  if (window && !window.isDestroyed()) {
    fs.writeFileSync(path.join(root, 'failure.png'), (await window.webContents.capturePage()).toPNG());
    console.log('FAILURE', root); console.log(await run(`return document.body.innerText.slice(-1800)`));
  }
}).finally(() => { sshFixture?.close(); if (window && !window.isDestroyed()) window.destroy(); if (process.exitCode) app.exit(1); else app.quit(); });
