# Settings

A 900x640 modal dialog with a left nav and a scrolling body. It holds the settings of this repo's mods: Files & Explorer, the status bar, Ports, Tasks, the Inbox, Sessions, Spaces, Style, the Herdr Chat launcher and GitHub & Bitbucket accounts. Herdr's own settings open from its Native settings entry. Every change applies as you click and is written to disk.

![Settings](preview.png)

## What you see

- Overlay dialog, `place: none`, title "Settings", 900x640. Two columns.
- Left nav, 204px wide, 1px right border: title "Settings" (16px semibold), then one row per section (15px icon + 13.5px label, selected row on `t.raised`, accent icon). At the bottom: "Native settings" and "Send feedback" buttons. The Native settings row gets a 7px accent dot when an app or herdr-core update is ready.
- Sections in order: Files & Explorer, Status bar, Ports, Tasks, Inbox, Sessions, Spaces, Style, Herdr Chat, GitHub & Bitbucket.
- Body: scrolling column, 28px/22px padding, always-visible vertical scrollbar. Each setting is a row (14px title, 12.5px dim description, control on the right, bottom border). Headings are 12px uppercase dim. Choices are pills (accent border and `t.selected` fill when chosen), 36x20 toggles, or -/+ steppers. Pills, toggles and headings come from the look.js helpers.
- Files & Explorer: a "Diff" group with highlight opacity and the Diff layout Auto/Unified/Split pills (stored as `diffLayout`, default auto) and the "Folders" pills (Manual, Accordion; stored as `folderFold`, default manual). Also accordion, follow active, material icons, close previews, tab width 80-400px, ignored names list, plus a toggle to apply the ignore list to Search in Project and the Files panel (stored as `quickOpenIgnore` and `ignoreEverywhere`, default on).
- Status bar: item toggles, gauge style, thresholds, system monitor intervals. Tasks: time limit, catch-up window, toast level. Inbox: ask cards, per-profile agent/model/effort for detection, sources, toasts, retention.
- Ports: a toggle for showing the live ports (`enabled`, default on) and 2/4/10 s pills for the scan interval (`interval`, default 4).
- Sessions: a toggle for resuming sessions after a restart (`autoResume`, default on), and a toggle for hibernating idle Claude sessions with 10/20/30/60 min idle pills.
- Style: a first "Layout" group (`layoutGroup`, `compose.js` is a byte copy of `dg-nav/mods/dg-nav/compose.js`, guarded by `tests/compose-copy.test.mjs`): a "Start from" row (Workbench, Rail, Chat; none lit once a row changes), the icon placement, home list and header rows, the pickers row (`st-layout-selector`: top, foot, rail) and the buttons row (`st-layout-buttons`: foot, rail), and the left-side-bar row (an old layout's `switcher` reads as the two, `normalize`), and Left/Right/Centre/Off rows per panel. Each change runs `normalize`/`optionsOf`/`layoutText`, writes `layouts/dg-workbench-layout.json` and switches to it when it is not the active layout; an old `-rail`, `-chat` or `-panel` active layout is migrated to its preset on first open (`LEGACY`). The old "Rail and strip" switches are gone (Off in the Layout rows replaces them); `navHidden` and `NAV_ITEMS` stay in `style.js` for dg-nav and hand-edited settings.
- Spaces: a "Sidebar" group with the "Spaces list style" pills (Tree, Compact) and the "Machine switcher" pills (Auto, Chips, Dropdown; stored as `machineSwitch`, default auto).
- Herdr Chat: 3 toggles plus "Open Chat Launcher".
- GitHub & Bitbucket: a profile rail (164px) and an editor: profile name, auto-detect, a GitHub card (gh accounts, browser login with one-time code, org and repo filters, Test), a Bitbucket card (env-var, basic or bearer auth, workspace, repos, Test), poll interval and alert toggles, "Save & Sync".
- Status colors: connected/ok `t.ansi2`, connecting `t.working`, needs login or failed `t.blocked`, errors `t.ansi1`. No agent statuses are shown.

## How it behaves

- Opens on Files & Explorer, or on `props().section` (one of the section ids: files, usage, tasks, inbox, sessions, spaces, style, chat, git). `props().selectProfile` preselects a profile in the git tab. Esc closes the dialog, or first closes an open font list or rename box. Opening a page runs `openSection`, which loads its file.
- Machine dropdown (dg-spaces, shared `space-folders.machine`): only the GitHub & Bitbucket tab (profiles and accounts), the Tasks tab (the settings file the remote's `herdr-tasks` reads) and the Inbox tab's profile list follow it. They reach the machine through `machine-io.js` (`exec` with `on`; the forge helper is staged there and run with `python3`). The Inbox settings file stays local, as does every other section: it is this computer's own Herdr file.
- Sidebar style, machine switcher and folders: set shared `space-folders.settings` live (merged, other keys kept) and write `data/space-folders/settings.json`.
- Status bar, Files, Ports, Tasks, Inbox, Sessions: each change saves its own JSON file under `data/<mod>/settings.json` (Inbox and Sessions debounced 400ms, other keys kept). Files, Status bar and Ports also publish the shared keys so other mods update immediately.
- Style page: Corners, Density, Header, Frame and Surface write `data/style/settings.json` and publish shared `style.settings` (read by look.js in every panel). Accent writes `colors.accent` in Herdr's own `settings.json` (other keys kept; the write fails if the file changed meanwhile; invalid JSON is refused), or removes it for Theme. The Look row (`st-style-theme`) writes the five keys of `THEMES.workbench` or `THEMES.herdr` (`style.js`) in one `updateStyleSettings` call and stores no key of its own; `themeOf` lights the preset the five keys match. look.js `cardRow` follows `frame` and `tile` follows `header`, so the Look row restyles rows and tiles with no key of its own.
- Sessions tab: reads and writes `data/dg-session-restore/settings.json` (read by dg-session-restore).
- Ports tab: reads and writes data/dg-ports/settings.json (read by dg-ports) and sets the shared ports.settings.
- Inbox tab: offers only agents found on PATH (`claude`, `agy`). Model lists: Claude uses a fixed list (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5); others use `<agent> models` when `--help` lists a `models` command. Effort levels come from the `--effort (...)` line of `--help`. Per-level model ids like `x-low`/`x-high` are folded into one model plus a segmented effort bar. Profile choices fall back to "Use default".
- Herdr Chat tab: toggles write `data/herdr-chat/state.json` and set `global."ctrl-t"` in `keys.json` to `mod.open:new-chat` or `tab.new`. Existing `ctrl-t` bindings are read back to set the toggle. Turning chat off disables the other two toggles' effect.
- GitHub login: runs the helper, copies the one-time code to the clipboard, opens the URL in the browser, polls every 1.5s until completed, cancel supported. Save writes the profile list and forge config, then bumps shared `forge.configVersion` and `forge.refreshReq`.
- Native settings: runs `app.settings` (Herdr's own settings) and closes this dialog. Send feedback runs `app.feedback`. This mod writes only `colors.accent` of Herdr's `settings.json` (Style page) and runs no layout, theme, zoom or update commands.

## Built from

- Files: `mod.json` (`place: none`, overlay dialog 900x640, title "Settings"), `main.js` (the `SettingsCustom` view, default export), `profiles-dialog.js` (`ProfilesDialogController`, the git tab, embedded), `agent-models.js` (pure helpers: model grouping, effort parsing; tests in `agent-models.test.mjs`, run with `node --test`), `machine.js` (pure: `profilesOn`, `machineLabel`; `machine.test.mjs`), `segment-rows.js` (pure: segment rows for the status bar; `segment-rows.test.mjs`), `style.js` (pure: `cleanStyle`, `THEMES`, `themeOf`, `isHex`, `parseSettingsText`, `withAccent`; `style.test.mjs`), `machine-io.js` (the shared remote read/write/run helper, a byte-for-byte copy of the one in dg-prs; never edit it here), `look.js` (byte copy of `dg-changes/mods/dg-changes/look.js`, checked by `tests/look-copy.test.mjs`; never edit it here).
- Props: `section`, `selectProfile`, `overlay` (used by `closeOverlay`).
- Imports: `gpui-kit` (View, div, svg), `gpui-base` (v_flex, h_flex, Scrollbar, InputState, Input), `herdr`: run, theme, updates, shared, setShared, appHome, readTextFile, writeTextFile, props, closeOverlay, notify, checking, exec. Also node `fs/promises` and `localStorage`.
- Herdr commands via `run`: `app.settings`, `app.feedback`, `mod.open` (`new-chat`, from "Open Chat Launcher").
- Icons: `WC` (`mods/workspace-chrome/`, lucide icons such as `files.svg`, `panel-bottom.svg`, `terminal.svg`, `sidebar.svg`, `settings.svg`, `square-pen.svg`), `frame/welcome/messages.svg`, `mods/dg-tasks/tasks.svg`, `mods/dg-inbox/inbox.svg`, `mods/dg-prs/pull-request.svg`, `mods/dg-prs/github.svg`, `mods/dg-prs/bitbucket.svg`, `mods/pane/close.svg`. All come from Herdr or sibling mods; the mod ships no art of its own.
- Programs run: `sh -c 'command -v claude|agy'`; `claude|agy --help` and `agy models` (10-20s timeouts); `readlink -f`; `mkdir -p ~/.config` (write of `~/.config/herdr-space-folders.json` via tmp + mv); `python3 mods/dg-prs/forge-helper.py` with `get-config`, `save-config --from-file`, `delete-profile --id`, `detect`, `test --from-file`, `gh-accounts`, `gh-login-start --host`, `gh-login-status`, `gh-login-cancel`.
- shared() keys read: `layout`, `space-folders` (`[""].profiles`, `.list`, `.of`, `.spaceProfiles`), `space-folders.settings`, `space-folders.profile`, `space-folders.machine`, `status.segments`. Written: `usage.settings`, `files-tabs.settings`, `style.settings`, `space-folders.settings`, `dg-spaces` (profile list), `space-folders.profile` (cleared on profile delete), `forge.configVersion`, `forge.refreshReq`.
- Files read/written under the app home: `keys.json`, `data/herdr-chat/state.json`, `data/workspace-status-usage/settings.json`, `data/files-tabs/settings.json`, `data/tasks/settings.json`, `data/inbox/settings.json`, `data/dg-session-restore/settings.json`, `data/space-folders/settings.json`, `data/style/settings.json`, `settings.json` (only `colors.accent`), `data/prs-panel/.save-*.json` and `.test-*.json` (temporary payloads, may contain a typed Bitbucket token).
- Files outside the mod's folder and app data: `~/.config/herdr-space-folders.json` (read and rewritten atomically via tmp + mv).
- Network: none directly. The git tab's Test, login and detect run `forge-helper.py`, which talks to GitHub (via `gh`) and Bitbucket. Auto-detect scans local repos and `~/.env`.

## Watch out

- It runs programs (`python3`, `claude`/`agy --help`, `sh`) and writes files outside its own folder (`keys.json`, other mods' `data/` files, `~/.config/herdr-space-folders.json`). It reaches the network only through the helper script.
- Sibling mods it depends on: `dg-prs` (for `forge-helper.py`, which this mod does not contain: without it the GitHub & Bitbucket tab shows errors), `dg-spaces` (owns the profile list and reads `space-folders.settings`), `dg-status-bar` (reads `data/workspace-status-usage/settings.json`), `dg-files`/`dg-tabs`/`dg-file-view` (read shared `files-tabs.settings`), `dg-tasks` (reads `data/tasks/settings.json`), `dg-inbox` (settings file), `dg-session-restore` (reads `data/dg-session-restore/settings.json`), `dg-new-tab`/`new-chat` (target of the Ctrl+T binding; `mod.open:new-chat` does nothing if no mod named `new-chat` exists), `dg-workspace-chrome` (icons).
- Non-Herdr programs: `python3` and `gh` (GitHub tab), optionally `claude` and `agy` (Inbox tab; with neither on PATH the tab says none were found). `herdr-tasks` is only read by the Tasks mod, not this one.
- Personal customization baked in: the fixed Claude model list and the "Herdr Chat" wording for the launcher. Change these for another setup.
- `keys.json` and `data/` live in the person's app home, not in this folder. Saving the Chat tab rewrites `keys.json` `global."ctrl-t"`.
- Native-settings rows are gone from this dialog; the Native settings entry only opens Herdr's own settings. Its update dot depends on Herdr's `updates()` state.
- `InputState.new` must not be called in render: all inputs are created in `init` or on the click that opens a tab. The toolkit's Select does not open on a plain click, so dropdowns are hand-drawn.
- Validated by build/check only unless run live; the browser login, machine dropdown actions and Test buttons need real accounts and machines.

## Done when

- `herdr-app check mods/dg-settings` passes.
- `node --test` over `agent-models.test.mjs`, `machine.test.mjs`, `segment-rows.test.mjs` and `look-copy.test.mjs` passes.
- Opening the mod (`mod.open {name: "dg-settings"}`) shows a 900x640 dialog with the section nav and Files & Explorer selected; Esc closes it.
- Toggling a Files, Status bar, Tasks or Inbox option creates the matching `data/<mod>/settings.json`.
- Toggling the Herdr Chat launcher sets `global."ctrl-t"` in `keys.json` to `mod.open:new-chat` or `tab.new`.
- The GitHub & Bitbucket tab lists profiles and saves them with "Save & Sync" (requires `dg-prs`).
- "Native settings" opens Herdr's own settings.
