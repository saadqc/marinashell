# Changelog

## v0.2.30 — 2026-12-08

- Choose the default Git app in **Settings → Git**. The Git icon opens Git in MarinaShell, Islet, or GitHub Desktop. Right-click to choose an app for the current repository without changing the default.
- Detect GitHub Desktop automatically on macOS and Windows, or browse to a custom installation. GitHub Desktop opens the local repository. Select a file there to view its diff.
- Open a Git comparison in Islet on macOS, including a selected changed file and its comparison scope. This requires a version of Islet with Git diff support.
- Terminal editor launches use the current folder and work with session restore disabled. Project editor launches retain the saved project folders, and an ambiguous Python interpreter match can be skipped so the workspace can open in Islet.

## v0.2.29 — 2026-11-12

- Git Diff and Pull Requests follow the selected terminal's repository when switching project groups or terminal tabs.
- Added **Reopen terminal…** to project options. Closed or killed terminals start a fresh shell in their configured directory on the same host.
- Right-click a filename in terminal output and choose **Open in Terminal** to edit the file in CodeMirror. **Open in External Editor** opens the terminal's current folder in the configured external editor.

## v0.2.28 — 2026-10-29

- Added **Open in Editor** to terminal and terminal-tab context menus. It opens only that terminal's current local or SSH folder using the global default editor, with an editor picker when no default is configured. Saved project folders and per-project editor overrides remain separate.
- Verified both local folder launch and single-folder SSH handoff to Islet in the real Electron workflow.

## v0.2.27 — 2026-10-24

- Fixed macOS update installation failing with “Invalid package …/app.asar” inside Electron. Extraction now uses the physical filesystem and macOS tar after archive validation, retaining checksum, signature and link checks.
- This macOS package is unpacked so the existing v0.2.25 updater can install it. Added real Electron extraction, legacy-package compatibility, packaged startup/native-terminal and packed-fixture rollback checks to release qualification.

## v0.2.26 — 2026-10-24

- Run controls now explain unknown process status and offer **Check status** directly in the sidebar. Runs from a confirmed previous host boot are marked ended, preserving output and allowing a new launch through the old single-instance lock. Unverified runs on the same boot remain protected.

## v0.2.25 — 2026-10-21

- Check for updates from the application menu or Settings, with an Update action, download progress, and a restart prompt when a verified update is ready.
- Automatic checks and downloads are enabled by default and can be disabled independently. Downloads never force a restart or install on ordinary quit.
- Update metadata is authenticated with a pinned Ed25519 public key; downloads are checked against the signed size and SHA-256 digest before use.
- Apple silicon macOS updates use a validated app bundle, a guarded restart, and rollback if the updated application cannot finish startup. Windows offers a verified installer with Open Installer; Linux offers Show Download for a verified AppImage and manual replacement.
- Release automation publishes the update feed only after every platform completes and uploaded assets match their validated hashes.

## v0.2.24 — 2026-10-20

- Open a local folder in a fresh terminal with `--open-directory`, including from Islet’s **Open in Terminal** action.
- Folder requests reach the existing MarinaShell window when it is already running and wait for the workspace to finish loading when it starts.
- Paths are validated as local directories and passed directly as the terminal’s working directory. Spaces, quotes, and Unicode names are supported.

## v0.2.23 — 2026-10-20

- External editor settings now use one selector. View and change only the selected editor’s path, installation status, and detected installations; saved paths for other editors are preserved. Islet remains available in the list even when it is not installed.
- Opening an Islet workspace automatically selects Python interpreters from matching run configurations or group defaults, scoped to each folder and connection. Named conda/mamba environments and pyenv versions can be resolved through runtime discovery.
- Interpreter choices made in Islet are preserved. MarinaShell-managed choices update when configurations change, and conflicting environments show a clear explanation.

## v0.2.22 — 2026-10-20

- Added **Islet** to project/group editor actions, global defaults, and per-project preferences.
- Detect Islet app bundles and installed launchers automatically, or choose a custom path in **Settings → Editor → External editors**. Missing installations show the Islet-specific setup dialog.
- Open named workspaces containing local and SSH folders together. Folder labels, order, and host identities are preserved without copying credentials or starting terminal sessions.
- Preserve Islet workspace preferences and report conflicts when its roots were edited independently. App bundles use their bundled runtime and CLI.

## v0.2.21 — 2026-10-20

- Open an existing project or group in **PyCharm, Antigravity IDE, VS Code, Sublime Text, WebStorm, or IntelliJ IDEA** from project options, grouped terminal menus, and saved-project libraries.
- Open all configured local folders together in one editor workspace, keeping folder names and order. Saved projects can open directly without starting terminal sessions.
- Configure automatic discovery, custom installation paths, installation selection, and a global default in **Settings → Editor → External editors**. Projects can override the default editor.
- Missing editors and folders now have clear dialogs with settings, editing, and retry actions. Workspace updates preserve editor settings and report conflicting folder changes.
- PyCharm and other JetBrains adapters use a managed aggregate project outside source repositories. PyCharm retains separate repository roots and existing interpreter references.


## v0.2.20 — 2026-10-17

- Added the optional **Git** plugin for local and SSH repositories: a changed-file list with addition/deletion counts, CodeMirror unified/split comparisons, previous/next change navigation, and branch comparisons from the merge base. Open Git from the tool rail or a terminal's Git Diff context action.
- Added staging, unstaging, commits, fetch, fast-forward-only pull, push, and branch creation/switching. Writes reject stale repository snapshots and retain normal Git hooks and authentication.
- Added compact **Pull Requests** review and creation through GitHub CLI, with a searchable PR picker, per-project account selection, configurable CLI paths, and links to open PRs or branches in the browser.
- PR files use exact local Git objects when available, then fall back to concurrent GitHub reads. A bounded memory cache reuses immutable contents across file switches and unchanged refreshes, with account/project/repository isolation. Viewing a PR does not fetch or modify the checkout. Use Refresh to check for new PR commits.
- Added the optional **JSDebug** plugin for Node, npm, source-mapped TypeScript, and Chrome/Edge launch or attach. Managed Node debugging supports local and SSH environments; externally attached targets remain running when disconnected.
- The editor's debugger panel can collapse. The preference persists globally; a new breakpoint or other debugger stop temporarily reveals the relevant panel, and Continue restores the saved preference. Existing Python debugging remains supported alongside JSDebug.
- Run configurations now support Never, 15-minute, 1-hour, 3-hour, and custom expiry, plus project and Created via MCP filters. Manual configurations default to Never; newly created MCP configurations default to one hour, configurable in Settings. Expiry blocks new launches and retires inactive definitions while preserving active runs and output history. Existing definitions retain their lifetime.

## v0.2.19 — 2026-10-05

- Fixed Reconnect returning to the disconnected panel even when the new shell was running. Late data and exit events from a replaced terminal no longer overwrite its replacement; reconnect waits for previous asynchronous connection cleanup. The same ownership checks apply to local and SSH terminals.
- Python configurations now offer an Environment → Python debugger section with debugpy status, the resolved interpreter, a copyable installation command, and an Install debugpy button. Installation uses the selected local or SSH environment and rechecks readiness; failures expose pip output and allow retry. Checks for configurations with setup scripts remain explicit so opening the editor does not run those scripts.
- Fixed Zsh prompt tracking initialization when no prompt-hook array is defined.

## v0.2.18 — 2026-10-05

- Added optional PyDebug for local and SSH Python configurations: Debug beside Run, CodeMirror breakpoints and conditions, a central breakpoint manager, automatic paused-source activation/highlighting, variables, call stacks, watches, console, stepping, and uncaught-exception stops.
- Debug sessions use OS-allocated execution-host loopback ports and internal SSH forwarding. Stop/Restart Debug manage owned processes; restarting saves edited Python buffers and follows remapped breakpoints. Different configurations can debug concurrently, with one active instance per configuration.
- Requires Python 3.9+ and debugpy 1.8.x (tested: 1.8.17), with Editor and Run Configurations enabled. Uvicorn Debug disables reload transiently and requires one worker; saved Run arguments remain intact. tmux, subprocess, and native Windows debug targets are outside this version.
- Drag terminal tabs onto pane centres/edges to group or split sessions. Resizable arrangements, member order, standalone tabs, and focus save automatically and restore with projects; failed saves offer Retry.
- Configuration output uses a separate Configurations workspace with temporary docking. Hiding an output keeps its run alive; project closure checks owned processes.
- Removed Create on right / Create below from terminal context menus; arrange newly created sessions with drag docking.
- Fixed SSH editor timestamps to preserve conflict checks when debugger source navigation switches SFTP connections.

## v0.2.17 — 2026-10-05

- Agent permissions show expandable projects with their configurations, a separate future-configuration checkbox, and Check All / Uncheck All controls. Removed the two global project/configuration entries and the Unassigned pseudo-project.
- Saved permission selections now determine actual MCP access. Run=Allow no longer requires an invisible approval snapshot; expected revisions, Ask approvals, host/project scope, and port-cleanup permissions remain enforced. Future access covers newly created configurations without granting existing unchecked configurations.
- Configurations with missing project links are grouped under the unique matching host and directory. Failed MCP activity entries now show their target and reason.
- Configuration output appears in the top tab strip. Different runs open separate output tabs without replacing existing shell or output tabs; reopening the same run focuses its own tab.

## v0.2.16 — 2026-10-04

- Settings now use dedicated tabs. Agent access has a simple name and optional password form, an agent table, copyable credentials, token rotation, and manual password replacement without selecting an AI tool.
- Added a three-pane terminal layout with two panes on the left and one full-height pane on the right. Tab dragging also changes terminal order using left-to-right row order.
- Terminal context menus can create a new terminal on the right or below the clicked pane, inheriting its connection and directory. Custom splits and tab order survive saving and reopening groups.
- Open in editor and Tail last 500 lines require a selected, existing file. Empty, stale, missing, or inaccessible selections do nothing.
- Local Bash and Zsh startup no longer types setup scripts into the terminal. Settings offer Errors only (quiet), Info, or Debug startup messages while preserving shell profile output and errors.
- Fixed a queued terminal resize running after the terminal was closed.

## v0.2.15 — 2026-10-02

- Fixed the pane-header Layout dropdown failing to open: re-parenting the menu during a pointer press canceled the summary's click activation. The menu now only moves when its container actually changes.
- Workspace tests drive real pointer events through the Layout dropdown and verify all four pane actions (split right, split down, close, reset).


## v0.2.14 — 2026-09-30

- Fixed project layout changes appearing to do nothing. Saving a project that is already open now applies the chosen layout to the live session immediately (directories and connections still apply on next open), and the editor hint says so.
- The sidebar Project settings button no longer silently opens the New project creator when the active session is not part of a project; it now explains there is no layout to change and offers to open or create a project.
- The command palette (⌘/Ctrl+K) gained a Close button next to the keyboard hints.
- Workspace tests now cover the launcher's project-suffixed configuration names introduced in v0.2.13.


## v0.2.13 — 2026-09-29

- Run configurations grouped by server type: uvicorn and uv configurations get their own sidebar groups (with drawn uvicorn and uv marks) alongside Flask, and a "uv run" template makes uv-based servers easy to add.
- Every configuration in the run editor shows the projects it belongs to beneath its name, and the launcher dropdown appends the project, so repeated names like "Backend" are distinguishable at a glance.
- Fixed the interpreter file picker in the run editor: the dialog now opens in the current interpreter's folder, a pick survives a form re-render while the dialog is open, and a late pick after switching configurations is discarded instead of leaking into the other configuration.
- Fixed newly opened or activated projects not appearing in the left project rail: the rail kept the newest entries clipped below its fold with the scrollbar hidden. The active project is now scrolled into view and overflow shows a thin scrollbar.
- The MCP HTTP server answers browser-style CORS preflights and normalizes the Accept header some desktop agents send, while keeping the DNS-rebinding guard on the Host header and bearer authentication.


## v0.2.12 — 2026-09-25

- Agents can authenticate with a fixed password you choose: pair a new agent with your own password, or set one on an existing agent at any time. Fixed passwords are validated, stored encrypted in the system keychain, and replacing one invalidates the old credential immediately.
- Agent scope editor redesigned: configurations now nest under their project in a tree, replacing the standalone Configurations block. Checking a project selects its whole branch; individual configurations stay toggleable with the standard tri-state display.
- Project→configuration links now read from the live workspace instead of the saved-project snapshot, so configurations linked after a project was saved no longer appear as unassigned.
- Pairing gained an in-Settings explainer, and the fixed-password controls were clarified. Settings checkboxes render correctly alongside the page's base styles.


## v0.2.11 — 2026-09-25

- The run configuration launcher now lists only the selected workspace's configurations instead of every group's; an empty workspace shows a placeholder and ungrouped sessions keep the full library.
- The run indicator keeps a session history: active runs stay on top and ended runs (exited, failed, stopped) remain listed until dismissed with the row's ✕. Dismissing is session-only and never removes the configuration or the stored run record.
- Runs started by agent tools and runs still active from an earlier window join the indicator automatically; ended history from previous windows stays out of the list.
- Ended runs show a neutral dot (red for failures) and workspace tests cover the scoping, persistence, and dismissal behavior end to end.


## v0.2.10 — 2026-09-22

- Fixed the “Settings access only” error when opening Agent access from the Settings navigation. Pairing, token creation, and MCP server controls now remain available after switching sections.
- Moved pairing and token controls above the agent setup guide.
- Retained Settings-only access checks and added a regression test for section navigation.


## v0.2.9 — 2026-09-22

- Redesigned the workspace with compact tabs, project navigation, a unified terminal toolbar, and a clearer run-configuration editor.
- Saved projects restore directories across local and SSH sessions with their split layout. Removed stale group entries and added cleanup in Settings.
- Added independent tunnel profiles and fixed migration from older host-grouped profiles.
- Added a process viewer with name/port filters, usage sorting, normal stop, and confirmed force stop.
- File menus now open files in the editor or an always-on-top Logs viewer with optional continuous following.
- Added port cleanup before run/restart and an optional MCP server with configurable agent permissions and setup guides.
- Added configurable tab navigation, command search, and Editor/Terminal shortcuts. Cmd/Ctrl+E selects Editor, Cmd/Ctrl+T selects Terminal, and Cmd/Ctrl+Alt+T creates a terminal.
- Links require Cmd+click on macOS or Ctrl+click elsewhere. Disconnected sessions reconnect to their existing host and directory.


## v0.2.8 — 2026-09-18

- Launching a run configuration no longer opens a terminal tab; runs show in a status chip and output views open on demand.
- One output view per configuration, shown as compact run tabs in the terminal pane header and hidden from the session-tab strip.
- Terminal links detect absolute file paths (`path:line` supported) and open them in the CodeMirror editor; local files need no terminal session.
- Environment picker filtered by the selected environment manager.
- Stale environment manager paths fall back to `PATH` lookup at launch.
- The configuration dropdown groups configurations under every matching tab group.

## v0.2.7 — 2026-09-18

- Before-run setup scripts (`bash`/`zsh`) apply exported variables to a run; `.autoenv.zsh`-style files work directly.
- Group defaults: save a configuration's paths, interpreter, and env sources per tab group and apply them to new configurations with one click.
- Detect also scans the working directory for project hints and offers them as suggestions.

## v0.2.7 — 2026-09-18

- Run configurations gained **Before run — setup scripts**: pick shell scripts (bash or zsh per row) that run before launch. Only the variables a script exports are applied — captured by snapshotting the environment before and after in the script's own shell, so `source`-based activation files like `.autoenv.zsh` work unchanged. Later scripts override earlier ones; variables edited under Environment variables still win. The launch header reports applied counts or the script's exit status and stderr tail, never values, and a failing script does not block the launch.
- **Group defaults** for run configurations: save a configuration's working directory, interpreter/manager, `.env` files, setup scripts, and environment choice as defaults for a tab group (stored in `~/.marinashell/run-group-defaults.json`, never in the project). New configurations created from a tab of that group are prefilled, and the editor can re-apply saved defaults.
- **Detect** now also offers project suggestions — entry-point directories for the working directory, `.autoenv*`/`.envrc`/`.env` files, and a project-local `.venv` interpreter — as click-to-apply chips.
- A stored conda-family manager name that disagrees with its executable (e.g. micromamba pointing at a mamba binary) now resolves to the binary so the correct wrapper flags are used.

## v0.2.6 — 2026-09-12

- The session tab bar now spans the full window width, above the sidebar and workspace.
- Tabs use smaller text, tighter padding and spacing, and smaller close icons.
- Choose **Scroll horizontally** or **Wrap onto multiple rows** in **Settings → UI → Tab overflow**. Horizontal scrolling is the default and supports the mouse wheel.
- Grouped tabs wrap too, and switching tabs keeps the active tab visible.
- Terminal panes refit when tabs wrap, the sidebar changes size, or a new terminal first renders.
- Updated the README screenshot with fictional demo data and kept personal email addresses out of package metadata.

## v0.2.5 — 2026-09-11

- Restored the original dark blue palette across the workspace, terminal, run configurations, dialogs, settings, and editor.
- Kept the compact layout, JetBrains fonts, configuration icons, detailed launch logging, and saved-group fixes introduced in v0.2.4.

## v0.2.4 — 2026-09-11

- Applied neutral charcoal surfaces throughout the workspace, sidebar, buttons, dialogs, settings, and editor, with PyCharm-style selection accents, compact configuration fields, and bundled JetBrains fonts and configuration icons.
- Run output now starts with the command, working directory, environment/source file paths, environment manager, and resolved interpreter path. Environment variable values are omitted from the launch header.
- Repeated group saves update the existing snapshot. Older snapshots are selectable under one group name, and restoring an already-open snapshot focuses its group.
- Removed empty leftover groups from configuration membership choices and reduced group row spacing.

## v0.2.3 — 2026-09-09

- Fixed Run Configuration output being clipped underneath the status bar, including after resizing the window.

## v0.2.2 — 2026-09-07

- Fixed terminal paste being sent twice when using Cmd/Ctrl+V.

## v0.2.1 — 2026-09-06

Save a project workspace for later, and launch Python, JavaScript, or shell workloads with reusable run configurations across local and SSH hosts.

### Saved group library

- Save and update independent snapshots of a group from its context menu.
- Restore saved groups from the **Saved groups** button beside **New group**, even after closing the original group.
- Preserve group and tab names, tab order and colors, hosts, working directories, grid layout, and configuration links.
- Delete saved snapshots without affecting open groups. Restoring configuration tabs does not automatically start their processes.

### New bundled Run Configurations plugin

- Ships **disabled by default**. Enable **run-configurations** in **Settings → Plugins** to show the configuration toolbar.
- Create configurations from Python script/module, Celery, Uvicorn, Flask, Node.js script/module, npm script, and shell script/command templates.
- Select local or SSH execution, an interpreter, arguments, and a working directory.
- Detect common interpreters, conda/mamba/micromamba environments, pyenv versions, and nvm installations, or enter custom paths.
- Load `.env` files from the execution host, create new `.env` files, or edit variables in a dedicated modal. Explicit variables override values from files.
- Source a custom shell startup file before running shell scripts or commands.
- Duplicate configurations and optionally link them to workspace groups. Libraries are stored under `~/.marinashell/`.

### Run, restart, stop, and reconnect

- Read-only output tabs provide live output, selection, copy, search, and exit status.
- Single-instance configurations focus their existing run; **Allow multiple instances** creates a separate output tab for each launch.
- Restart replaces the selected instance. Stop requests shutdown; pressing Stop again force-kills its managed job.
- Closing a running tab or group asks for confirmation and keeps the output view open until termination is confirmed.
- Persist run identity, process-group information, status, and bounded output logs for recovery. Disconnected or unverifiable runs show **status unknown** instead of being assumed stopped.
- Optional SSH **Run in tmux** is off by default and requires the installed/enabled tmux plugin and tmux on the SSH host. Named sessions are reused with a dedicated window per run, so reconnecting can recover the existing run and output without launching a duplicate.

### Workspace cleanup and reliability

- Removed the old **Commands** and **Transfers** sections from Actions. Port forwarding stays in Actions; file transfers remain available through the file tree and status area.
- Added explicit plugin opt-in support and fixed SSH password prompts appearing behind configuration dialogs.
- Added process, Electron workspace, plugin activation, and isolated SSH/tmux reconnect regression tests.

### Platform and operation notes

- Run configurations currently target **macOS/Linux execution hosts with Bash**. Windows clients can use POSIX SSH hosts; native Windows execution is not supported by this runner.
- Workloads should run in the foreground. Deliberately daemonized processes are outside the managed job.
- tmux persistence covers SSH disconnections, not remote reboots. Ordinary runs are stopped on app quit; tmux runs remain remote until explicitly stopped or their output tab is closed.
- macOS builds use ad-hoc signing and are not notarized, consistent with previous releases.

## v0.2.0 — 2026-09-04

MarinaShell 0.2 turns terminal tabs into project workspaces and adds a first-class editor that works across local and SSH sessions.

### Project workspaces

- Group related terminal tabs under a named project group.
- Switch a group between 1×1, 1×2, 2×1, and 2×2 live terminal grids.
- Drag tabs to reorder them or move them between groups.
- Rename tabs from their context menu and assign per-tab colors.
- Configure automatic tab titles with values such as `<ssh_machine>` and `<current_folder_name[:15]>`.
- Collapse the file and actions sidebar to give terminal grids more room.
- Restore group names, layouts, membership, ordering, colors, custom titles, paths, and the active tab when tab restoration is enabled.

### Inline CodeMirror editor

- New bundled `editor` plugin that can be enabled and selected as the default from Settings.
- Open local and SSH files directly from the Files panel without installing an editor on the remote host.
- Read and save remote files over MarinaShell's existing SFTP connection.
- Detect external file changes before saving and offer explicit reload or overwrite actions.
- Keep unsaved drafts while switching editor files or dock views, with a close warning for dirty documents.
- Work with multiple files using editor tabs and Cmd/Ctrl+S saving.
- Cut, copy, paste, delete, and select all from a clipboard-aware context menu.
- Syntax highlighting and automatic indentation for JavaScript, TypeScript, JSON, YAML, HTML, CSS, Markdown, and Python.
- JavaScript/TypeScript and Python language completions, plus in-document key suggestions for JSON and YAML.
- Inline JSON syntax diagnostics and a visible Suggest action for Ctrl+Space completion.
- Detect and preserve LF, CRLF, and CR line endings. The status bar exposes language, indentation, encoding, file size, and cursor position.
- Safe UTF-8 editing up to 5 MB, with binary-file rejection and atomic replacement where supported.

### Smarter terminal interaction

- Detect and underline web links, `www` addresses, and email addresses in terminal output.
- Open or copy detected links from the terminal context menu.
- Copy selections, select all, and paste through a clipboard-aware terminal menu.
- Standard Edit menu roles provide consistent undo, redo, cut, copy, paste, delete, and select-all shortcuts.

### Reliability and packaging

- Fixed the CodeMirror status bar being obscured in short editor panes.
- Added an Electron browser-level editor regression test covering YAML mode, completion, clipboard actions, indentation, and line-ending behavior.
- Normalized plugin renderer URLs for packaged Windows builds.
- Release builds continue to produce macOS, Windows, and Linux artifacts through the tag-triggered GitHub Actions workflow.

### Upgrade note

Existing installations keep their current file-open preference. To use CodeMirror, open **Settings → Plugins**, enable `editor`, and choose **Use as default**. The existing `*.log` association continues to open logs with `less` unless changed.
