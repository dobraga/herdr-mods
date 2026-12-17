# Space folders

The sidebar's list of spaces, rebuilt around folders and profiles. Spaces live in collapsible, colored folders you create, drag spaces into, or let collect spaces by folder-name rules. Git worktrees sit under their checkout, every tab of a space is listed under it (as a tree or one compact icon line), and a row of profile chips (Personal, Work, ...) filters the whole list. It replaces Herdr's own `spaces` mod.

![Space folders](preview.png)

## What you see

Top to bottom, inside look.js `panel(t, { part: "middle" })` (the middle of the Spaces card), 13px text:

- **Header (34px, hidden in the rail):** on the left the machine switch (with a second machine: chips or the dropdown below) or the label "Spaces" (11.5px, medium, dim); on the right two 24px quiet icon buttons: folder-plus (new folder) and settings (profiles and GitHub/Bitbucket). New spaces come from a folder's "+" icon button, Ctrl+Shift+N (`space.new`), the New menu, or the New space button of an empty list. In a rail narrower than 160px there is no header row.
- **Machine dropdown** (left of the header row; hidden in the rail; used with Auto and three or more machines, or with Machine switcher set to Dropdown), only when a machine besides this computer is known (`hc machine ls` or a space on it): a 26px borderless button with a 20px tinted tile (monitor for "This computer", server for a machine), the name (12.5px), the state text when a remote is not connected, a 6px dot (`t.ansi2` connected, `t.dim` otherwise) and a chevron. With nothing added there is no dropdown and the header shows "Spaces".
- **Pickers elsewhere:** `pickerElsewhere(layout(), kind)` (machines.js, `kind` = `server` or `profile`) is true when a `dg-nav` block in the layout has `content.props[kind]: true`, or no `kind` prop and `content.props.selector: true`. With the server picker elsewhere the header shows "Spaces" in place of the chips or dropdown; with the profile picker elsewhere the `profile-switch` row is not drawn; the machine filter still applies. Picks arrive as `space-folders.machinePick` (a machine name, "" this computer) and `space-folders.profilePick` (a profile id); each is cleared, then goes through `pickMachine` or `pickProfile`.
- **Machine chips** (left of the header row, in place of the dropdown; with exactly two machines under Auto, or any count under Chips, when a machine besides this computer is known): an `h_flex` `machine-switch` (`min_w(0)`, `overflow_x_scroll`) holding one `segmented` (`machine-chip-<name|local>`, `""` first, then sorted names). Label `chipLabel(name)` ("Local" for this computer, else the name cut to 10 characters with "…"), a dot after the label (`t.ansi2` connected, `t.dim` otherwise), hover tip the full name ("This computer" for `""`) plus `: <state>` when not connected. Many chips scroll sideways; the shared control never wraps.
- **Profile switch (row 2, hidden in the rail):** a `segmented` control of look.js, one option per profile, the selected one raised. An option of a profile that is not selected shows a 5px dot when a space under it is blocked (`t.blocked`) or done (`t.done`); right-click opens its menu. Too many profiles scroll sideways. With zero profiles a single "All" option shows. New profiles are made in Settings > Git (the gear in the header).
- **Scrolling list**, 8px side padding, always-on scrollbar:
  - **Only the picked machine's spaces** (the one the switch shows) and its folders. A machine with no spaces shows an empty state with a New space button, or "<name> is <state>" when it is not connected.
  - **Order:** Pinned (only when a pinned space exists), then each section in its stored order with its folders, then the folders in no section (no header), then the loose spaces (`sidebarOrder` of pins.js). With no `pinnedSpaces` and no `sections` the list is exactly the folders then the loose spaces, as before.
  - **Pinned:** a 24px line "★ Pinned" (11px, medium, `t.accent`, 8px left), then one card (`pinned-card`) holding the pinned spaces in pin order, each drawn as a loose space (with the worktree rows that follow its checkout). A pinned space shows only there; its folder no longer lists or counts it. The active bar follows the card rule (2+ spaces in the card). The line is hidden when the profile filter hides every pinned space.
  - **Section header** (26px, 6px radius, 11.5px medium `t.muted`, 8px left): a down/right 11px chevron, the name (truncated), when folded the summed blocked/done badges of its folders' spaces, and the count of its folders (11px dim). It is not a card: its folders keep their own cards under it. Hidden when the profile filter hides all its folders (an empty section still shows). Folded, its folders are not drawn.
  - **Folder header** (30px, 8px radius): an 18px rounded tile in the folder's color with a white folder icon (grey `t.dim` when uncolored), the name (medium weight, truncated), then optional badges, a 20px "+" icon button, the count of spaces (11.5px dim) and a down/right chevron. Colors: ansi6 `#22a99a`, ansi3 `#e3814f`, ansi4 `#5b8def`, ansi5 `#8b7cf6`, ansi2 `#3fae6a`, ansi1 `#d9649a`.
  - **Spaces under a folder**, indented 18px more than loose ones (8px base). A checkout's own tabs sit directly under the folder with no row of their own; each worktree has a header row (28px) with a branch icon, tree lines "├─"/"└─", and its branch name, listed before the checkout's tabs. A tab whose folder is not its space's own place (git top, else folder; a subfolder of a non-git place is the same) gets a virtual row of its own, named after its branch, or after the folder when it is not in git. Only a worktree's tabs join a space already on it; a plain folder always gets its own row. Tabs whose git is not known yet stay put.
  - **Space row** (30px): name (only if the person named it; unnamed checkouts hide the row), a git tail on the right: "repo · branch" only where unusual (master/main and names equal to the space or folder name are omitted), a PR chip `#123` (10px) tinted by state, green `↑n` ahead and red `↓n` behind, a chevron icon button to open or close its tab list.
  - **Tab rows** (24px, 11.5px) under a space, joined by "├─"/"└─": a 12px program icon (or 6px dot), the tab label, a "!" badge when blocked. A split tab becomes one block (`t.selected` background when it is the current tab) with one line per terminal pane and a "┃" connector.
  - **Compact style:** no worktree headers; one 24px line per space or worktree with a 12px icon per tab (agent, chat, shell, dg-file-view tab) and the branch (branch icon, max 110px) on the right.
  - Loose spaces (in no folder) follow all folders. Each folder, and each loose space with its worktrees, is one card (`cardRow` of look.js: `t.surface`, 9px radius, 1px `t.border`); the card of the shown space has a stronger look (see below) and only its current tab row is highlighted. A list left empty shows an empty state with a New space button.
  - **Active highlight:** only when its card holds 2+ spaces (a folder with 2+ spaces, or 2+ loose spaces in one card; never with a single one), a 3px `t.accent` bar on the left edge of the shown space's row, of its current tab row (or split-tab block) and of its compact line, drawn absolutely so no row shifts; the card of the shown space gets a ~70% accent border (`tint(t.accent, "b3")`) and a light `t.selected` background (`tint(t.selected, "59")`); its name is `t.foreground`, the other names `t.dim`.
  - **The active folder is always open:** the folder holding the shown space is drawn open whatever its stored `folded` is (the stored state is not changed, it returns when another folder holds the shown space); its chevron is dim and a click on its header does not toggle it. The rail is unchanged.
- **Rail (sidebar < 160px wide):** no header, no profile switch, no cards, no Pinned or section headers (the order stays and sections show unfolded); each space is a 26px line with its 1-based number and a glyph (`●` blocked or done, `·` otherwise, colored by status); each folder is just its tile.

## How it behaves

Status (per space, per folder, per tab):
- **blocked:** a 16px badge, `t.blocked` at 15% fill and text, "!" or "n!" (tooltip "Needs you" / "n agents need you"); on a tab, a 14px "!" badge. Counts come from `agents()` by space.
- **done:** same badge in `t.done`, "✓" or "n✓" (tooltip "Finished" / "n agents finished"); on a tab, a 7px `t.done` dot at the icon's corner.
- **working:** an 11px spinner (`t.working`, 900ms) on the space row, 10px on a tab icon; a folded folder shows it only when nothing in it is blocked or done.
- **idle:** nothing is drawn.
- Folded folders show the sum of blocked/done in their contents on the header.
- Background shells (OpenCode/AGY): reads `shared("tabs.busyShells")` from `dg-tabs` (`{terminalAddress: runningShellCount}`); `busy.js` `busyStatus(status, shells)` lifts idle/done (or no status) to working while a shell runs, leaving blocked alone. `effPaneStatus` / `effTabStatus` / `effSpaceStatus` apply it to agent status maps (`this.blocked`, `this.done`, `this.working`), tab rows, compact icon lines, split pane lines, space rows, folder/section counts, rail glyphs and profile dots; `effSpaceStatus` also derives a virtual worktree row's status from its effective tabs. Without `dg-tabs` the shared key is unset and the raw core statuses show.

Clicks, keys, hovers:
- Click a space row: `space.select`. Click a tab: `space.select` if needed, `tab.select`, and `pane.focus` for a pane of a split tab. Click a virtual worktree row: selects its first tab.
- Click a machine chip: `pickMachine` at once (no popup, no `machinePick` hop): shows only that machine's spaces, folders and profiles and selects its last shown space (else its first); an offline machine's chip is clickable and shows "<name> is <state>".
- Click the machine dropdown (Dropdown, or Auto with three or more machines): a popup (230px, one 30px row per machine with a tile, a state tag when not connected, and a check and `t.selected` background on the shown one). Picking one shows only its spaces, folders and profiles and selects its last shown space (else its first); focus landing on a space of another machine switches the chips or the dropdown too (unless shared `space-folders.follow` is `false`). The header's folder-plus button and the empty state's New space button act on the picked machine.
- Click a folder header toggles fold; "+" on it creates a space (`space.new`, in the folder's start path); right-click opens a popup (240px tall): color swatches (grey + six), profile chips, "New space here", "Move to section ▸", "Edit folder...", "Delete folder". "Move to section" turns the same popup into a list: each section (a check on the folder's), "New section…" (the name dialog; Save makes the section with this folder in it) and "None" (no section).
- Right-click a space row: this mod's popup (the shipped `menu` has no way to add an item): "Pin to top" or "Unpin", then the shipped menu's space items: "Rename" (`space.rename`), "New worktree" and "Open worktree" (the shipped `worktree` dialog, only when the space is in git), "Remove worktree" (only for a linked worktree), "Close" (`space.close`). Pinning keeps `of`: unpinned, the space is back in its folder.
- Click a section header folds or unfolds it (stored `folded`; the Manual/Accordion setting does not touch sections). Right-click: "Rename…" (name dialog), "Move up", "Move down", "Delete section" (its folders lose `section` and join the folders in no section).
- Name dialog (380px, sections and profiles share it): Name field, Enter or Save saves, Escape closes; an empty name changes nothing.
- "Edit folder" dialog (460px): Name, Profile chips, "Start new spaces in" (path, "Choose..." folder picker on this computer only), "Collect spaces from" (comma-separated rules). Rules mirror the start path until edited; the name follows the path's last part until typed over. Enter saves, Escape closes.
- Rules: `~` is any home (`/home/*`, `/Users/*`, `/root`), `*` is any one folder name, a rule starting with neither `/` nor `~` is a folder name at any depth; a rule matches the folder and everything under it. The folder whose rule reaches deepest wins; ties go to the first.
- Drag a space onto another space: moves it there (`space.move`); its folder, and so its profile, does not change. A space joins a folder only by the folder's "+" or its rules. Drag a folder over another to reorder. Dragging only works within one machine. Profile switch options are not drop targets; a folder's profile changes only from its right-click menu or its edit dialog.
- Profile switch click: filters the list to that profile and selects its last shown space (or the first). Right-click an option: "Configure GitHub / Bitbucket...", "Rename profile...", "Delete profile". Each machine has its own profiles, and its own selected one, kept per machine; one without a list of its own shows this computer's. On a remote that is not connected Rename/Delete are dimmed. The selected profile follows focus: when the focused pane or shown space lands in another profile, the switch moves (unless shared `space-folders.follow` is `false`).
- A space made from a folder's "+" goes into that folder; one made from the space in front (Herdr's own new-space keys) lands right under it, in its folder, within 3 seconds. Closing the front space selects the one above it in the list.
- PR chip click: sets shared `forge.focusPrKey`, then `run("dg-nav.view:prs")`: dg-nav shows the PRs view, which focuses that PR. The mod knows no layout ids besides `sidebar`.
- Keys: commands `dg-spaces.next` / `dg-spaces.prev` (bound by the person in `keys.json`, not shipped) step through spaces in the list's visual order (Pinned first), skipping folded ones (also those in a folded section), wrapping.
- Tab and tab-list open state persist per space (local storage `spaces.tabs.open`); selected profile in `space-folders.profile`, the picked machine in `space-folders.machine`, each machine's last profile in `space-folders.profileByMachine`.
- Git is refreshed on new places, when a command or agent turn ends, when a machine returns, when a repo's `.git` folder changes (`watchFolder`), and every 60s for visible repos while the window is active.

## Built from

Files (all in `mods/dg-spaces/`):
- `mod.json`: `{ "place": "none", "title": "Space folders", "cloned_from": { "name": "spaces", "version": "0.1.10" } }`. No `props` roles; the mod is placed by a layout (sidebar slot) and opens itself as overlays via its own props: `folderMenu`, `edit`, `profileMenu`, `editProfile` (with `freshProfile`, `fresh`), `spaceMenu` (with `git`: `"main"`, `"linked"` or `""`), `sectionMenu`, `editSection` (with `fresh`, `forFolder`), `machineNames` / `machineStates` / `machine` for the dropdown's popup, and `machine` (plus `connected`, the connected machines as one string) on `profileMenu` and `editProfile`.
- `pins.js`: pure helpers for pinned spaces and sections: `readExtras`, `isPinned`, `pin`, `unpin`, `addSection`, `renameSection`, `toggleSection`, `moveSection`, `deleteSection`, `setFolderSection`, `sidebarOrder` (tests in `tests/pins.test.mjs`). Each takes a machine's folder data and returns a new one; none touches `of` or a folder's `folded`.
- `machines.js`: pure helpers `machineChoices`, `showMachinePicker`, `pickMachine`, `profilesFor`, `machineSwitch`, `chipLabel`, `foldedView` (tests in `tests/machines.test.mjs`).
- `look.js`: byte copy of dg-changes' shared look (`tile`, `iconButton`, `segmented`, `cardRow`, `emptyState`, `button`, `tag`), checked by `tests/look-copy.test.mjs`; never edit it here.
- `busy.js`: pure `busyStatus(status, shells)` (tested in `tests/busy.test.mjs`): shells > 0 and status not blocked -> working.
- `main.js` (~1800 lines): the `Spaces` view, folder and profile state, git cache, drag and drop, dialogs. Exports `rule`, `glyph`, `tone`.
- `groups.js`: pure helpers `groupTabs`, `worktreesFirst`, `tabKey`, `leadCwd`; places a tab under the place of its own cwd (a git top, else the folder).
- `icon-for.js`: picks a Material Icon Theme icon for a file name; `iconPath` returns `mods/dg-files/icons/<icon>.svg`.
- `icon-map.js`: generated lookup tables (extension, file name, folder name -> icon), MIT, from material-extensions/vscode-material-icon-theme. Do not hand-write it.
- `preview.png` is the screenshot.

Imports: `gpui-kit` (View, div, svg, image), `gpui-base` (v_flex, h_flex, InputState, Input, ScrollHandle), `herdr` (spaces, agents, machines, panes, run, openOverlay, closeOverlay, props, exec, hc, theme, shared, setShared, watchFolder, window, layout, pickFolder, home, appHome, checking, nextCommand, readTextFile).

Herdr commands via `run`: `space.new {machine?, folder?}`, `space.select`, `space.move {id, index}`, `space.rename {id}`, `space.close {id}`, `tab.select`, `pane.focus`, and the mod command `dg-nav.view:prs`. Overlays: `openOverlay` of this mod (popup/dialog), of shipped `worktree` (`{space, action: "new" | "open" | "remove"}`, from a space's right-click), and of `dg-settings` (`{section: "git", selectProfile}`).

Shipped mods whose assets it draws: `workspace-chrome` (`folder.svg`, `folder-plus.svg`, `plus.svg`, `layers.svg`, `check.svg`, `spinner.svg`, `chevron-down/right.svg`, `server.svg`, `monitor.svg`, `branch.svg`, `settings.svg`, `terminal.svg`), `files` (`file.svg`), `changes` (`changes.svg`), `dg-files` (`icons/*.svg`, via sibling mod `dg-files`).

Programs run: `git` (`rev-parse --show-toplevel`, `rev-parse --git-common-dir`, `symbolic-ref -q HEAD`, `rev-list --left-right --count HEAD...@{upstream}`, `config --get remote.origin.url`; at most 6 places at once; `exec` with `on: <machine>` for other machines), `sh` (read/write the folders file, `printf $HOME`), `hc machine ls --json` every 15s, and `python3 <appHome>/mods/dg-prs/forge-helper.py delete-profile --id <id>` when a profile is deleted (skipped during `herdr-app check`).

Files read or written outside the mod folder:
- `~/.config/herdr-space-folders.json` on every connected machine (read every 15s, written on each change): `{ list: [{id, name, folded, color, path, match, profile, section?}], of: {spaceId: folderId}, profiles, spaceProfiles, pinnedSpaces?: [spaceId], sections?: [{id, name, folded}], at }`. `pinnedSpaces` and `sections` are written only when not empty, so a file without them stays as it was; a `section` naming no section counts as none, a pin of a space that is gone is skipped. `profiles` is that machine's own list (absent: it shows this computer's). The newest `at` wins.
- `<appHome>/data/space-folders/settings.json` (read once, `{ "style": "tree" | "compact" }`).
- Browser-style local storage keys `space-folders.profile`, `space-folders.machine`, `space-folders.profileByMachine`, `spaces.tabs.open`.

`shared()` keys: writes `space-folders` (per machine, `""` is local), `space-folders.profile`, `space-folders.machine` (the picked machine, `""` for this computer, `null` while the machine switch is hidden: no filter), `space-folders.machinePick` (the popup's pick, cleared by the sidebar), `space-folders.branches` (`{spaceId: {machine, keys: ["<provider>:<owner>/<repo>::<branch>"]}}`, for dg-prs), `space-folders.new`, `space-folders.tabGroups` ({tabId: sidebarGroupId}, for the tab bar), `space.colors`, `forge.focusPrKey`, `forge.refreshReq`; reads `space-folders.settings` (`style`, `machineSwitch`; written by `dg-settings`), `space-folders.settings.folderFold` (same value, written by `dg-settings`), `space-folders.follow`, `forge.state` (`byBranch["<provider>:<owner>/<repo>::<branch>"]` with `number, title, ciState, reviewState, conflicts, key`), `tabs.busyShells` (from dg-tabs, optional), `file-view.slots` and `files-tabs.settings` (`materialIcons`).

Network access: none directly. The PR chips read `forge.state`, which another mod (`dg-prs`) fills from GitHub/Bitbucket; `git` may talk to nothing (reads refs only).

Differences from upstream spaces:
- Folders: create, color, fold, rename, delete, reorder; start path with folder picker; collect-by-rule; persisted in `~/.config/herdr-space-folders.json`.
- Profiles (Personal/Work, editable) with chips, filtering, follow-focus, drag-to-assign, per-folder and per-space assignment, per machine behind a machine switch (chips or dropdown, shown with 2+ machines).
- Tab lists under each space (tree or compact), split-tab pane lines, per-tab status, tabs placed under the worktree of their own cwd (`groups.js`).
- Rows lose the colored avatar; blocked/done counts replace the avatar status mark; the machine "connect/repair" row and login helper of upstream are dropped; rail cells are replaced by number + glyph.
- PR chips and ahead/behind on git tails, repo slug from `remote.origin.url` (GitHub or Bitbucket only).
- New spaces made from the space in front are placed under it; closing the front space selects its upper neighbor; `dg-spaces.next/prev` commands.
- Extra imports (`closeOverlay`, `props`, `pickFolder`, `home`, `appHome`, `checking`, `nextCommand`, `readTextFile`, `InputState`, `Input`, `image`).

Derived from Herdr's spaces mod (Apache-2.0), see ../NOTICE.

## Watch out

- It runs programs: `git`, `sh`, `hc`, and (profile delete only) `python3` with the `dg-prs` helper. It reads and writes `~/.config/herdr-space-folders.json` on every connected machine, reads `<appHome>/data/space-folders/settings.json`, and runs git in every folder a space works in, including on remote machines. No direct network access.
- Assumes companion mods under the same names: `dg-settings` (profile editor and Look style setting, which also writes `space-folders` shared state and `data/space-folders/settings.json`), `dg-prs` (fills `forge.state`, owns `forge-helper.py`, shown as the `prs` view of `dg-nav`), `dg-nav` (runs `dg-nav.view:prs` for the PR chip), `dg-tabs` (reads `space-folders.tabGroups`), `dg-tasks` (reads `dg-spaces` and `space-folders.profile` to filter by profile), `dg-files` (icons), `dg-file-view`, `dg-changes`, and shipped `worktree`, `workspace-chrome`, `files`, `changes`. Without them: no PR chips, a settings button that opens nothing, and missing icons. The core list still works.
- It expects a layout block with id `sidebar` (the rail goes by its width: under 160px). The PR chip jump needs dg-nav and its `prs` view; without them the chip only sets `forge.focusPrKey`.
- A writer of the folders file that keeps only the keys it knows drops `pinnedSpaces` and `sections`: today the profile dialog of `dg-settings` (`writeSpaceFoldersProfiles`) rebuilds the file from `list`, `of`, `spaceProfiles` and `profiles`, so saving a profile there loses the pins and sections (folders keep a `section` that then counts as none).
- The space right-click copies the shipped `menu`'s space items; a Herdr release that changes them needs the copy updated.
- Profiles other than the defaults live in the `profiles` key of each machine's folders file (a machine without one shows this computer's list), and each file also holds the profile assignments for that machine's spaces. Deleting a profile on this computer also cleans the remotes that inherit its list; GitHub/Bitbucket accounts stay keyed by profile id on this computer.
- Space ids are per machine; remote entries are stored in the remote's own file with its local ids.
- Herdr returns no id from `space.new`, so a new space is matched to its folder as the first space to appear within 60s: two quick creations may swap folders.
- The `~` rule form only knows `/home/*`, `/Users/*` and `/root`.
- `icon-map.js` is generated; its generator script is not in this folder.
- A folder deleted while its edit dialog is open is not recreated, a new one is created only on Save.
- Needs the `herdr` API names above; on a Herdr release where `nextCommand`, `readTextFile` or `watchFolder` differ, the build must be adapted.

- Every `exec` goes through `exec-limit.js` (copy of dg-changes'): at most 4 at once per machine, and Herdr's "execs are running already" refusal is retried 4 times (200 ms doubling). A view lends its timer in `init` and takes it back in `close()`.

## Done when

- `herdr-app check mods/dg-spaces` passes.
- The sidebar lists spaces under a header (the machine switch or "Spaces", a new-folder and a settings button), a segmented profile switch, and one card per folder or loose space.
- Creating a folder through the header button and Save adds a header row with a colored tile, name and count, and the file `~/.config/herdr-space-folders.json` contains it.
- Dragging a space onto another space moves it there; dropping it anywhere else only ends the drag, and a space joins a folder only by the folder's "+" or its rules.
- A folder with rule `~/code/*` collects a space whose terminal is in `~/code/x`.
- A folder's "+" opens a space in its start path.
- A space in a linked git worktree appears under its checkout with a branch row; a tab whose cwd is in a worktree, or in any other folder than its space's, is listed under a row for that place (below its checkout when listed, else below its space).
- A blocked agent shows a `t.blocked` "!" badge, a finished one a "✓" badge, a working one a spinner; a folded folder sums them.
- Clicking a tab row selects its space, tab and (for a split) pane.
- With no machine added there is no machine switch. With one added, the switch lists both (two machines under Auto: one chip each, a click shows that machine; three or more: a dropdown) and picking one shows only its spaces and profiles.
- Clicking a profile option hides spaces of other profiles; moving focus into another profile's space switches the option.
- Setting `space-folders.settings` to `{ "style": "compact" }` switches to icon lines.
- Setting `folderFold` to `accordion`: in Accordion only the active space's folder is open (stored states untouched), and clicking another folder selects its first space; `manual` restores each stored state.
- Setting `machineSwitch` to `dropdown` brings back the dropdown; to `chips`, chips for any number of machines.
- Narrowing the sidebar under 160px shows numbers and glyphs only, and no header row.
- A list left empty shows an empty state with a New space button.
- "Pin to top" on a space moves it under a "★ Pinned" line at the top; "Unpin" puts it back in its folder, and `of` in the file is unchanged.
- A folder's "Move to section" > "New section…" makes a section header above that folder; folding the header hides its folders; "Delete section" leaves the folders in no section.
- A file without `pinnedSpaces` and `sections` shows the list as before, and the Manual/Accordion setting behaves as before.
- Clicking a PR chip shows the PRs view (`dg-nav.view:prs`).
