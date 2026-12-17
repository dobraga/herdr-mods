# Tabs (folders)

A top tab bar for Herdr's window. It lists the tabs of the active space, or of the active tab's whole sidebar group (a space, or a worktree) when the Spaces mod groups tabs across spaces. Each tab shows a program or file-type icon, a live title and a close button. The bar also holds a dg-new-tab "+" button, and window buttons. The views of the main area (Changes, PRs, Tasks, Inbox, Skills and more) are behind the icon rail, `dg-nav`, not in this bar. Dragging a tab onto another tab or onto the content joins them as a split.

![Tabs (folders)](preview.png)

## What you see

One bar, `size_full`, `bg t.chrome`, 1px bottom border `t.border`, 10px side padding (left padding grows on macOS so the traffic lights fit), 3px gap. Left to right:

- Tab strip (flex_1, horizontal scroll, 3px gap). Each tab is 29px high, 10px padding, 7px gap, radius 7, 12.8px text, 1px border.
  - Active tab: `bg t.raised`, `t.border` border, `t.foreground` text. Others: `bg t.chrome`, `t.muted` text, `t.hover` on hover.
  - Icon (14px): the program icon (tinted svg `t.muted` if `program.tint`). A dg-file-view tab shows a Material file-type icon from the file name, or `mods/files/file.svg` (`mods/changes/changes.svg` for a diff) when `files-tabs.settings.materialIcons === false`.
  - Status dot, 7px, on the icon's bottom-right corner: `t.ansi1` blocked, `t.done` done. Working shows a 10px spinning `mods/workspace-chrome/spinner.svg` in `t.working` instead.
  - Name, truncated at `files-tabs.settings.tabMaxWidth` (default 170px), plus " Z" when zoomed.
  - A 9.5px "preview" chip on an unpinned file preview tab; its text and icon are dimmed.
  - A 12px close x on every tab (so widths never change on selection).
  - Inactive tab border tint: blocked `t.ansi1` + "B3", done `t.done` + "73".
  - Page tabs, after the terminal and file tabs in the same strip: same height, border and active style as a file tab; a 13px `svg(icon)`, the label, a 12px close x. Read from `shared("nav.view").pages` (`[{id, label, icon}]`, from dg-nav). No drag, rename, context menu or middle-click.
- "+" button (26px square, `t.dim`).
- Window buttons (only when the window reports `buttons`): minimize, maximize, close. Text glyphs on macOS/Linux (close uses `mods/pane/close.svg`), 16px svgs from this folder on Windows.

## How it behaves

- Agent status per tab (counted from `agents()` by tab, falling back to the tab's own status): blocked wins, then done, then working, else idle (no dot, no tint). Blocked and done tint the border and show the corner dot. Working shows the spinner. Idle is plain.
- Background-shell overlay: every 2 s `pollShells` checks non-working OpenCode and AGY terminals and publishes `shared("tabs.busyShells")` = `{terminalAddress: runningCount}` (sorted keys, only when changed). An agent reported `idle` or `done` with a count becomes `working` (`busyStatus` in `shells.js`); `blocked` stays blocked. A tab is working when its status is working or any pane terminal is in `busyShells`; its done fallback is suppressed while busy. OpenCode: `sqlite3 -json ~/.local/share/opencode/opencode.db` selects running `job` rows (`kind='shell'`, `status='running'`) joined to `session_v2`; `matchOpencode` matches each terminal by its OSC session id, then normalized title (`OC | ` prefix stripped) + `foreground.cwd`, then unique title or unique folder session. AGY: the foreground pid from `hc get` is mapped to its open conversation UUID with `lsof -p <pid> -Fn` (or `/proc/<pid>/fd`), then `tail -c 4000000` of `~/.gemini/antigravity-cli/brain/<uuid>/.system_generated/logs/transcript.jsonl`; `agyRunningTasks` runs the same background `run_command` tracking as AGY's own swarm status (paired planner call / RUNNING result with `background task with task id:`, ended by a system message naming it, `manage_task` kill, or the all-stopped notice), except daemon `IsDaemon: true` commands count too. Transcripts are cached per conversation by byte size (`agyCache`), read only while the agent is idle/done. Remote terminals are skipped.
- Tab name: the tab's own name if the person set it; otherwise the lead pane's program name (`Terminal` if none). For an agent pane, an unnamed tab, or one named after its program, follows the agent's live title once cleaned (status glyphs stripped; ignored if it is the terminal id, the program name, a path, contains "@", or equals the program key). In a multi-space group, a single-tab space whose tab is unnamed shows the space's name.
- Click: selects the tab (and its space first if different). Double-click: rename (`tab.rename`); on a preview file tab it pins it instead. Right-click: popup `menu` (props `{tab:"tab", target:{id,space}}`, width 200), or for a file tab with a path and root a `dg-files` popup (190x112) with `contextMenu` props `{path, fullPath, tabTarget}`. Close x: `tab.close` with `confirmed: true`.
- Page tabs (`pages.js`, pure, tested in `tests/pages.test.mjs`): `pageTabs(navView)` lists them (`active` = `navView.id === id`), `pageShown(navView)` is true when `navView.id` is a listed page. Click a page tab: `dg-nav.view:<id>` (nothing if it is the shown page). Its x: `dg-nav.close-page:<id>`. While a page is shown no terminal tab is drawn active (`tabDrawnActive`), and a click on any terminal or file tab also runs `dg-nav.view:terminals` (idempotent; dg-nav's focus watch may fire it too). Without `dg-nav`, `nav.view` is unset and no page tab shows.
- Preview tabs close automatically when another tab becomes active in the same space, unless `files-tabs.settings.closePreview === false`.
- Wheel or touchpad: pans the strip only, one tab per notch or per 40px of swipe; never selects. The strip scrolls to keep the active tab visible and tracks its own pixel offset (`scroll_to_item` leaves visible items alone).
- Mod commands `*.next` / `*.prev` (via `nextCommand()`, skipped when `checking()`): select the next/previous tab in the shown list, wrapping, skipping tabs with `settled` true, selecting its space first if needed.
- Mod command `*.search` (bound to Ctrl+Shift+F): sets `dg-changes.ask` to `{mode: "search"}` and runs `dg-nav.view:files`, which opens the Files side panel (Search mode). Without `dg-nav`, nothing is shown.
- Mod command `*.quickopen` (bound to Ctrl+P): sets `dg-changes.ask` to `{mode: "files", find: true}` and runs `dg-nav.view:files`, so the Files side panel opens its "Go to file" field. Without `dg-nav`, nothing is shown.
- Drag a tab:
  - Dropped on the edge quarters of another tab: reorder (`tab.move` with index = target index + 1 within a space; `space.move` across spaces).
  - Dropped on the middle half of another tab in the same space: joins it as a split to its right, or under it with Shift. The target is then selected.
  - Released below the bar: joins the active tab as a split. `dropPlace`: right, or down when the release is in the bottom 35% of the content area or Shift is held. Releasing inside the bar reorders or selects instead. While dragging below the bar, the pressed tab's border turns `t.accent` (or `t.foreground`).
  - Dropping a tab on itself below the bar notifies "Drop another tab here to split it with this one."
  - A failed merge notifies "Tab not moved" (level warning) and the moved terminals are re-labeled back.
- "+" sits right after the last tab and opens popup `dg-new-menu` (250x512), or runs `mod.open:dg-new-tab` (the Ctrl+T action) when the block props have `newMenu: "dg-herd"` (`newMenuSpec` in `pages.js`). Window buttons run `window.minimize`, `window.maximize`, `window.close`.

## Built from

Files (this folder, `mods/dg-tabs/`):
- `mod.json`: `{"place":"none","title":"Tabs","cloned_from":{"name":"tabs","version":"0.1.16"}}`. It has no props; the mod is placed by a layout node `{"mod":"dg-tabs"}` (a bar region).
- `main.js` (~470 lines): default class `TabsFolders extends View`, using `gpui-kit` (`View, div, svg, image`) and `gpui-base` (`h_flex, ScrollHandle`).
- `pages.js`: page tab helpers `pageTabs`, `pageShown`, `pageClickAction`, `closeAction`, `tabDrawnActive`.
- `shells.js` (pure, tested in `tests/shells.test.mjs`): `classifyAgent`, `kindOfTerminal`, `opencodeSessionOf`, `parseOpencodeSessions`, `matchOpencode`, `agyRunningTasks`, `agyConversationFromLsof`, `busyStatus`.
- `move.js`: pure functions `dropPlace(pos, barBottom, winHeight)`, `terminalsOf(tab)`, `findTab(doc, id)`, `mergeTab(doc, fromId, toId, place, newId)`. `mergeTab` edits the layout document: moves all root children of tab `from` into tab `to` (right: appended; down: a `column` of two halves, a new `row` wrapping when a side has several panes; hidden panes stay at the root) and returns null (no write) if tabs are missing, equal, in different spaces, or not `row`-rooted.
- `icon-for.js`: `iconFor(name, isDir, open)` and `iconPath(key)` returning a path under `mods/dg-tabs/icons/`. `icon-map.js` is a generated 84 KB table (extension/file-name to icon key, from material-icon-theme, MIT). The `icons/*.svg` set it points to is NOT in this folder; see Watch out.
- `win-min.svg`, `win-max.svg`, `win-restore.svg`, `win-close.svg`: Windows caption icons.

Shipped mods and assets used: `menu` (tab context popup), `pane` (`mods/pane/close.svg`), `files` (`mods/files/file.svg`), `changes` (`mods/changes/changes.svg`), `workspace-chrome` (`mods/workspace-chrome/spinner.svg`), and no other mod's icons.

Sibling mods in this repo it talks to (all optional; each degrades to nothing when absent): `dg-new-menu` (the "+" popup), `dg-files` (context popup, settings), `dg-file-view` (owns `file-view.slots`), `dg-spaces` (`tabGroups`, `profile`), and `dg-nav` (the `search` command shows its Changes view).

Herdr functions imported: `spaces, agents, panes, run, openOverlay, theme, window, shared, setShared, layout, settings, nextCommand, checking, exec, hc, notify, home`; plus Node `crypto.randomBytes`.
- `run` commands: `space.select`, `tab.select`, `tab.close`, `tab.rename`, `tab.move`, `space.move`, `dg-nav.view:files`, `dg-nav.view:terminals`, `dg-nav.view:<page>`, `dg-nav.close-page:<page>`, `window.minimize`, `window.maximize`, `window.close`.
- `hc label <terminal> herdr.tab=<tabId>` (via `hc()`), `hc get <terminal> --json` every 2 s (background-shell poller), and JSON-RPC `doc.get` / `doc.set` on document `herdr-app` (optimistic `version`, retried up to 2 times on `conflict`), sent by running `exec("/bin/sh", ["-c", "... | hc connect"])` after a `hello` request.
- `exec`: `sqlite3 -json` on OpenCode's DB, `sh -c` with `lsof`/`/proc` for AGY's pid -> conversation, `wc -c` and `tail -c 4000000` on the AGY transcript.

`shared()` keys read: `nav.view` (`pages`, `id`), `space-folders.tabGroups` (tabId to group id), `space-folders.profile`, `file-view.slots` (slotKey to `{tabId, kind, path, root, preview}`), `files-tabs.settings` (`closePreview`, `materialIcons`, `tabMaxWidth`), `tabs.busyShells` (write-through copy of this mod's own background-shell map), `dg-changes.ask` is written (`{mode: "search", at}`).
`shared()` keys written: `file-view.slots` (after a tab merge, repoints slots from the moved tab to the target and sets `preview:false`; on double-click it pins a preview) and `tabs.busyShells` (`{terminalAddress: runningShellCount}`, read by `dg-agents`).
Layout dependency: a node with id `sidebar` (size). Views are switched by `dg-nav`, so this mod names no layout id but `sidebar`.

Differences from upstream tabs:
- Tabs are listed across the Spaces group: reads `space-folders.tabGroups`, so the bar may show tabs of several spaces; selecting one selects its space first.
- Agent status counts come from `agents()` (blocked, done); the status is a corner dot on the icon with a spinner for working, instead of a trailing dot/spinner. Colored borders for blocked/done.
- Close x shown on every tab and closes with `confirmed: true` (upstream: only on the active tab).
- Wheel pans the strip (40px swipe threshold, `this.w`/`this.off` tracking, `reveal()`) instead of switching tabs (`tab.next`/`tab.prev`); next/prev tab moved to `nextCommand()` handling.
- File-view tabs: Material icons, "preview" chip, auto-close of previews, double-click to pin, file-specific right-click popup, `tabMaxWidth` setting.
- Drag and drop: join as split (middle half of a tab, below the bar, Shift for down), cross-space `space.move`; implemented in `move.js` plus `rpc`/`moveTabToSplit`.
- Panel buttons (PRs, Skills, Tasks, Inbox, per-space remembered panel) were added, then moved to the icon rail (`dg-nav`) and removed from the bar.
- "+" opens `dg-new-menu` popup (250x512); window buttons use `window.buttons`/`platform`, mac traffic-lights padding.

Derived from Herdr's tabs mod (Apache-2.0), see ../NOTICE.

## Watch out

- No network access. It runs programs: `exec("/bin/sh", ["-c", ...])` piping JSON to `hc connect` and `hc label ...` when a tab is dragged into a split (both need `hc` on PATH, installed with Herdr); `hc get` every 2 s; `sqlite3` on `~/.local/share/opencode/opencode.db`; `lsof`/`/proc`, `wc -c` and `tail` on AGY's conversation and transcript files.
- It reads files outside its own folder for the background-shell overlay: OpenCode's `opencode.db` (read-only query) and AGY's `conversations/<uuid>.db` path via `lsof` plus `brain/<uuid>/.system_generated/logs/transcript.jsonl` (newest 4 MB). Missing `sqlite3`, `lsof` or files simply degrade to no overlay. Only local terminals are checked (no `on` machine).
- The AGY parser sees the transcript tail: a background command that started more than 4 MB before the end is not seen. The AGY transcript parser mirrors AGY's own `backgroundCommands` but counts daemon (`IsDaemon: true`) `run_command` tasks too.
- It reads/writes the live layout document `herdr-app` (`doc.get`/`doc.set`) during a drag-merge; a bad merge rewrites the whole window layout. No `localStorage`.
- Splits only work within one space and for tabs whose root is a `row` with a `children` array; anything else notifies and changes nothing. Hidden panes (chat hosts) stay at the target root.
- Moved terminals must be labeled `herdr.tab=<target>` before `doc.set`, or a chat restarts its host; roll back the label on failure.
- `icons/*.svg` (Material icon files named by `icon-for.js` / `icon-map.js`, ~MIT material-icon-theme) are not shipped here, so `iconPath()` images will be missing unless generated into `mods/dg-tabs/icons/` (the sibling `files-tabs/scripts/gen-icons.mjs` generates them). Without them, set `files-tabs.settings.materialIcons` to false to get the plain file icon.
- Needs `dg-spaces`, `dg-file-view`, `dg-files`, `forge`/`dg-prs`, `dg-inbox` only for their shared data. The `sidebar` layout id must exist.
- Sizes: tab 29px, close 12px, status dot 7px, preview chip 9.5px text, tab max width 170px; menu popup 200px wide, new-menu popup 250x512, files context popup 190x112.
- Wheel swipes under 40px are ignored on touchpads; a drag that stays in the bar reorders instead of splitting.

## Done when

- `herdr-app check mods/dg-tabs` passes.
- The bar lists every tab of the active space (or group) with icon and live title; the active one is `t.raised`.
- A blocked agent in a tab shows a `t.ansi1` corner dot and tinted border; done shows `t.done`; working shows a spinning spinner.
- An OpenCode or AGY agent reported idle/done with a running background shell still shows the spinner, and `shared("tabs.busyShells")` lists its terminal address with the shell count.
- A page opened from the rail shows as a page tab; its x closes it; clicking a terminal tab while a page is shown returns to Terminals.
- Clicking selects, double-click renames, right-click opens the menu, the x closes without a prompt.
- The wheel pans the strip without changing the selected tab; `tab.next`/`tab.prev` commands move the selection.
- Dragging a tab onto the middle of another tab in the same space merges its panes as a right split (Shift: below), and a failure shows the "Tab not moved" toast.
- `Ctrl+Shift+F` shows the Changes view in Search mode (with `dg-nav`).
- Window buttons appear only when the window reports `buttons`.
