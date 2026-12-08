import { mountDiff } from '../../renderer/services/diffIntegration.js';
import { registerTerminalMenuAction } from '../../renderer/services/terminalMenu.js';
import { appendContextChoice, positionContextMenu } from '../../renderer/services/contextMenu.js';
import { button, showError } from '../../renderer/components/dialog.js';
import { installOperations } from './operations-ui.js';
import { mountPullRequests } from './github-ui.js';

let activated = false;
export default function activate({ api, state, sessionTabs, registerView, openView, dockLayout, registerCommand }) {
  if (activated) return; activated = true;
  const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = new URL('./style.css', import.meta.url).href; document.head.append(style);
  const repositories = new Map(); const pending = new Map(); const mounted = new Set();
  const key = tab => JSON.stringify([tab?.id, tab?.groupId || '', tab?.host || '__local__', tab?.currentPath]);
  const targetKey = tab => tab?.connected ? key(tab) : '';
  const activeTab = () => state.tabs.get(state.activeTabId);
  async function call(name, payload) { const r = await api.invoke(`plugin:git:${name}`, payload); if (!r?.ok) throw new Error(r?.error || 'Git request failed'); return r; }
  const visible = tab => Boolean(tab?.connected && repositories.get(key(tab))?.repository);
  const platform = navigator.platform.toLowerCase();
  const mac = platform.includes('mac');
  const desktopSupported = mac || platform.startsWith('win');
  let gitPreferences = state.appSettings?.git;
  api.onGitOpenPreferences?.(preferences => { gitPreferences = preferences; });
  const showDesktop = context => desktopSupported && gitPreferences?.desktop?.enabled?.value === true && context?.host === '__local__';
  const launchGitApp = (app, context, file = {}) => call('open-with', { app, contextId: context.id, ...file });
  const desktopItem = run => ({
    title: 'GitHub Desktop',
    description: 'Open the repository in GitHub Desktop.',
    run
  });
  async function discover(tab, force = false) {
    if (!tab?.connected) return null;
    const id = key(tab); if (!force && repositories.has(id) && Date.now() - repositories.get(id).checkedAt < 5000) return repositories.get(id)?.repository;
    if (pending.has(id)) return pending.get(id);
    const operation = call('discover', { host: tab.host || '__local__', cwd: tab.currentPath, tabId: tab.id, projectId: tab.groupId || '' })
      .then(result => { repositories.set(id, { ...result, checkedAt: Date.now() }); dockLayout.refreshAvailability(); return result.repository; })
      .catch(error => { repositories.delete(id); dockLayout.refreshAvailability(); throw error; })
      .finally(() => pending.delete(id)); pending.set(id, operation); return operation;
  }
  const el = (tag, text = '', cls = '') => { const node = document.createElement(tag); node.textContent = text; node.className = cls; return node; };
  function mount(container, options = {}) {
    let target; let repository; let snapshot; let selected = ''; let disposeDiff; let disposePr; let epoch = 0; let loadVersion = 0; let disposed = false;
    let activeMode;
    const root = el('section', '', 'git-workspace'); const toolbar = el('div', '', 'git-toolbar git-main-toolbar');
    const clearOperations = installOperations(root);
    const identity = el('strong', 'Git'); const compare = el('select'); compare.setAttribute('aria-label', 'Compare against branch');
    const comparison = el('details', '', 'git-comparison git-dropdown'); const comparisonLabel = el('summary', 'Working changes');
    const comparisonOptions = el('div', '', 'git-dropdown-panel'); comparison.append(comparisonLabel, comparisonOptions);
    const search = el('input'); search.placeholder = 'Filter branches'; search.setAttribute('aria-label', 'Filter branches');
    let branchChoices = [];
    const fillBranches = () => {
      const value = compare.value; compare.replaceChildren(new Option('Working changes', ''));
      for (const branch of branchChoices.filter(b => b.toLowerCase().includes(search.value.toLowerCase()) || b === value)) compare.append(new Option(`Since merge base: ${branch}`, branch));
      compare.value = value;
    };
    const tabs = el('div', '', 'git-tabs');
    const setTab = active => { activeMode = active; root.classList.toggle('git-showing-prs', active === prTab); for (const control of tabs.children) control.setAttribute('aria-pressed', String(control === active)); };
    const diffTab = button('Diff', () => { setTab(diffTab); load(); });
    const prTab = button('Pull Requests', () => {
      if (!snapshot || activeMode === prTab) return;
      setTab(prTab); status.textContent = ''; epoch++; clearOperations(); disposeDiff?.(); disposeDiff = null; showPullRequests();
    }); tabs.append(diffTab, prTab); setTab(options.initialMode === 'prs' ? prTab : diffTab);
    comparisonOptions.append(search, compare); toolbar.append(identity, tabs, comparison);
    const status = el('p', '', 'git-status'); status.setAttribute('role', 'status');
    const body = el('div', '', 'git-body'); const files = el('nav', '', 'git-files'); files.setAttribute('aria-label', 'Changed files'); const content = el('div', '', 'git-content');
    body.append(files, content); root.append(toolbar, status, body); container.append(root);
    function showPullRequests() {
      fileMenu.close();
      disposePr = mountPullRequests(body, { repository, call, api, branch: snapshot.branch, selectedBranch: compare.value || snapshot.branch, branches: snapshot.branches });
    }
    const closeMenus = event => {
      for (const menu of root.querySelectorAll('.git-dropdown[open]')) if (event.key === 'Escape' || !menu.contains(event.target)) {
        menu.open = false; if (event.key === 'Escape') menu.querySelector('summary').focus();
      }
    };
    document.addEventListener('pointerdown', closeMenus); root.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenus(event); });
    const safe = fn => async (...args) => { try { await fn(...args); } catch (error) { status.textContent = error.message; } };
    async function select(row) {
      const token = ++epoch; selected = row.id; disposeDiff?.(); disposeDiff = null; content.replaceChildren(el('p', 'Loading diff…'));
      for (const item of files.querySelectorAll('[data-file]')) item.classList.toggle('active', item.dataset.file === row.id);
      try {
        const result = await call('content', { snapshotId: snapshot.id, fileId: row.id });
        if (disposed || token !== epoch) return;
        const title = `${row.path} · ${row.scope}`;
        content.replaceChildren();
        if (result.unavailable) { content.append(el('header', title, 'git-file-heading'), el('p', result.unavailable)); return; }
        const settings = await api.getSettings(); if (disposed || token !== epoch) return;
        const host = el('div', '', 'git-diff-host'); content.append(host);
        disposeDiff = mountDiff(host, { ...result, title, mode: settings.editor?.preferences?.diffMode?.value || 'unified', onModeChange: mode => api.invoke('settings:editor-preferences', { diffMode: mode }) });
      } catch (error) { if (!disposed && token === epoch) { content.replaceChildren(el('p', error.message)); } }
    }
    const fileMenu = createOpenWithMenu('git-file-context-menu', error => { status.textContent = error.message; });
    function showFileMenu(event, row, source) {
      const context = repository;
      const current = snapshot;
      if (!context || !current) return;
      const stillCurrent = run => () => snapshot === current && !disposed && run();
      const items = [{ title: 'MarinaShell', run: stillCurrent(() => select(row)) }];
      if (mac) {
        items.push({
          title: 'Islet',
          description: 'Open this file’s Git diff in Islet.',
          run: stillCurrent(() => launchGitApp('islet', context, { snapshotId: current.id, fileId: row.id }))
        });
      }
      if (showDesktop(context)) items.push(desktopItem(stillCurrent(() => launchGitApp('github-desktop', context))));
      fileMenu.show(event, source, items);
    }
    function renderFiles() {
      const heading = el('header', `${snapshot.files.length} changed ${snapshot.files.length === 1 ? 'file' : 'files'}`, 'git-files-heading'); heading.title = repository.cwd;
      const list = el('div', '', 'git-files-list'); files.replaceChildren(heading, list); let scope = '';
      for (const row of snapshot.files) {
        if (scope !== row.scope) { scope = row.scope; list.append(el('h4', scope)); }
        const control = button('', safe(() => select(row))); control.dataset.file = row.id;
        control.append(el('span', `${row.status} ${row.oldPath !== row.path ? row.oldPath + ' → ' : ''}${row.path}`), el('small', row.added == null ? 'binary / metadata' : `+${row.added}`, 'git-added'), el('small', row.deleted == null ? '' : `−${row.deleted}`, 'git-deleted'));
        control.title = row.path; list.append(control);
        control.addEventListener('contextmenu', event => showFileMenu(event, row, control));
        control.addEventListener('keydown', event => {
          if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) showFileMenu(event, row, control);
        });
      }
    }
    async function load(force = false, output = '') {
      fileMenu.close();
      const tab = activeTab();
      const nextTarget = targetKey(tab);
      if (nextTarget !== target) {
        target = nextTarget;
        selected = ''; branchChoices = []; search.value = ''; compare.value = ''; fillBranches();
      }
      repository = null; snapshot = null;
      identity.textContent = 'Git'; identity.removeAttribute('title');
      comparisonLabel.textContent = 'Working changes'; comparisonLabel.removeAttribute('title');
      comparison.open = false;
      clearOperations();
      disposePr?.(); disposePr = null;
      disposeDiff?.(); disposeDiff = null;
      files.replaceChildren(); content.replaceChildren(); body.replaceChildren();
      const token = ++epoch; const version = ++loadVersion;
      root.setAttribute('aria-busy', 'true'); compare.disabled = true; status.textContent = 'Loading repository…';
      for (const control of tabs.querySelectorAll('button')) control.disabled = true;
      try {
        const context = await discover(tab, force); if (disposed || token !== epoch) return;
        if (!context) { status.textContent = tab?.connected ? 'This terminal is outside a Git worktree.' : 'Connect this terminal to view Git changes.'; return; }
        const r = await call('snapshot', { contextId: context.id, base: compare.value }); if (disposed || token !== epoch) return;
        repository = context; snapshot = r; branchChoices = r.branches; fillBranches(); identity.textContent = r.branch;
        identity.title = `${context.host} · ${context.cwd}`;
        comparisonLabel.textContent = r.base ? `Since ${r.base}` : 'Working changes';
        comparisonLabel.title = r.base ? `${r.base} merge base → ${r.branch} · committed changes` : 'Compare working changes or a branch';
        status.textContent = output;
        if (activeMode === prTab) { showPullRequests(); return; }
        body.replaceChildren(files, content);
        renderFiles();
        root.dispatchEvent(new CustomEvent('git:snapshot', { bubbles: true, detail: { repository: context, snapshot, call, getSelected: () => selected, reload: output => load(false, output), toolbar, status } }));
        const row = r.files.find(f => f.id === selected) || r.files[0]; if (row) await select(row); else content.append(el('p', 'No changes in this comparison.'));
      } catch (error) { if (!disposed && token === epoch) status.textContent = error.message; }
      finally { if (!disposed && version === loadVersion) { root.setAttribute('aria-busy', 'false'); compare.disabled = false; for (const control of tabs.querySelectorAll('button')) control.disabled = false; } }
    }
    compare.addEventListener('change', () => { comparison.open = false; load(); }); search.addEventListener('input', fillBranches);
    options.setRefresh?.(() => { if (disposePr) disposePr.refresh(); else if (root.getAttribute('aria-busy') !== 'true') load(true); });
    const updateTarget = () => { if (targetKey(activeTab()) !== target) load(); };
    mounted.add(updateTarget); updateTarget();
    return () => { disposed = true; epoch++; clearOperations(); disposeDiff?.(); disposePr?.(); document.removeEventListener('pointerdown', closeMenus); fileMenu.destroy(); mounted.delete(updateTarget); root.remove(); };
  }
  function createOpenWithMenu(className, reportError) {
    const menu = el('div', '', `context-menu git-open-with-menu ${className}`);
    document.body.append(menu);
    let anchor;
    const close = () => { menu.classList.remove('open'); menu.replaceChildren(); anchor = null; };
    const dismiss = event => {
      if (event.type === 'blur' || !menu.contains(event.target)) close();
    };
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('blur', dismiss);
    menu.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const previous = anchor;
      close();
      previous?.focus();
    });
    function show(event, source, items) {
      close();
      event.preventDefault();
      anchor = source;
      menu.append(el('div', 'Open with', 'context-menu-label'));
      for (const item of items) appendContextChoice(menu, item, () => {
        close();
        source.focus({ preventScroll: true });
        Promise.resolve().then(item.run).catch(reportError);
      });
      const rect = source.getBoundingClientRect();
      const keyboard = event.type === 'keydown' || (!event.clientX && !event.clientY);
      positionContextMenu(menu, keyboard ? rect.left : event.clientX, keyboard ? rect.bottom : event.clientY);
      menu.querySelector('button').focus({ preventScroll: true });
    }
    function destroy() {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('blur', dismiss);
      menu.remove();
    }
    return { show, close, destroy };
  }

  const openDiff = () => openView('git', { initialMode: 'diff' });
  const openTerminalDiff = tab => {
    if (activeTab()?.id !== tab.id) sessionTabs.setActiveSessionTab(tab.id);
    openDiff();
  };

  async function openExternal(app, tab, followActiveTab = false) {
    const target = targetKey(tab);
    const context = await discover(tab, true);
    if (state.tabs.get(tab.id) !== tab || target !== targetKey(tab) || (followActiveTab && activeTab() !== tab)) {
      throw new Error('The terminal location changed. Open Git again from the current terminal.');
    }
    if (!context) throw new Error('This terminal is outside a Git worktree.');
    await launchGitApp(app, context);
  }

  function repositoryMenuItems(tab, context) {
    const items = [{ title: 'MarinaShell', run: () => openTerminalDiff(tab) }];
    if (mac) items.push({ title: 'Islet', run: () => openExternal('islet', tab) });
    if (showDesktop(context)) items.push(desktopItem(() => openExternal('github-desktop', tab)));
    return items;
  }

  const sidebarMenu = createOpenWithMenu('git-sidebar-context-menu', showError);
  registerView('git', {
    title: 'Git', iconClass: 'icon-git', supports: ['local', 'ssh'], visible, mount,
    onToolbarClick(openDock) {
      sidebarMenu.close();
      const tab = activeTab();
      const context = repositories.get(key(tab))?.repository;
      const preference = gitPreferences?.open?.defaultTarget?.value;
      if (!context) return;
      if ((preference === 'islet' && mac) || (preference === 'github-desktop' && showDesktop(context))) {
        openExternal(preference, tab, true).catch(showError);
      } else openDock();
    },
    onToolbarContextMenu(event) {
      const tab = activeTab();
      const context = repositories.get(key(tab))?.repository;
      if (context) sidebarMenu.show(event, event.currentTarget, repositoryMenuItems(tab, context));
    }
  });
  registerTerminalMenuAction('git-open-with', {
    title: 'Open with',
    visible: tab => Boolean(tab?.connected && !tab.readOnly && !tab.runOutput && tab.currentPath),
    async items(tab) {
      const context = await discover(tab, true);
      return context ? repositoryMenuItems(tab, context) : [];
    }
  });
  registerCommand?.('Git Diff', async () => {
    const tab = activeTab(); const target = targetKey(tab);
    if (await discover(tab) && target === targetKey(activeTab())) openDiff();
  });
  const update = () => {
    for (const tab of state.tabs.values()) discover(tab).catch(() => {});
    for (const updateTarget of mounted) updateTarget();
    dockLayout.refreshAvailability();
  };
  for (const event of ['marinashell:active-tab-changed', 'marinashell:session-state-changed', 'marinashell:tabs-rendered', 'marinashell:tab-path-changed']) window.addEventListener(event, update);
  update();
}
