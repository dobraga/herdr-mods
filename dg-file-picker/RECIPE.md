# Quick Open

A top-centered popup (`Ctrl+P`) to fuzzy-find files in the active space's folder (including gitignored files) or browse any path on disk (`~`, `/`, `file://`), and open them in `dg-file-view` tabs (preview or pinned).

![Quick Open](preview.png)

## What you see

- **Overlay:** top popup (`at: "top"`, `offset: 40`), 640px wide, up to 80% of window height, `t.popover` background, 18px padding, 10px gap.
- **Header:** "Quick Open" (15px semibold), hint `"Enter: open / enter dir · Shift+Enter: pin / reveal"` (11px dim), clickable `Esc` chip.
- **Breadcrumb** (only inside a folder scope): right-priority clipping row (`overflow_hidden().justify_end()`) so the current folder stays visible, with root and segment chips, followed by `⌫ up`.
- **Search box** (36px, 9px radius, `t.accent` border, `t.background` fill): search icon, `Input`, and a `×` clear button while the query is non-empty.
- **List** (32px rows, up to 360px high, `ScrollHandle` with `overflow_y_scrollbar()`):
  - Icon: Material icon from `mods/dg-files/icons/<id>.svg` (16px) when `files-tabs.settings.materialIcons !== false`, else `mods/dg-files/folder.svg` or `file.svg` (14px).
  - Name: `t.accent` when already open in `file-view.slots`, else `t.foreground` (folders end in `/`).
  - Dim directory path; folder item-count chip for indexed folders.
  - Row tint: `tint(t.accent, "26")` when the file is open as a preview tab; `t.selected` when selected; `t.hover` on hover.

## How it behaves

- **Context:** follows the active space and focused pane (`location()`), honoring `space-folders.preview` when a folder with no space is selected in the sidebar, and ignoring a stale `focused()` from another space.
- **Listing:** in a git repo, lists `git ls-files --cached --others` with `-x` excludes for `quickOpenIgnore` (so gitignored files are included while ignored names stay excluded), drops working-tree deleted files (`--deleted`), deduplicates conflicted entries, and lists up to 20 nested repos (`maxdepth 3`). Outside git, falls back to `rg --no-config --files --null --hidden --no-ignore --glob !.git` with excludes, then `powershell` (local Windows) or `find` (POSIX).
- **Direct path browsing:** queries starting with `~` or `/` (after stripping quotes and decoding `file://` URLs) probe the filesystem via `sh` (`PATH_PROBE_SCRIPT`), caching local directory entries while typing inside the same folder and dropping stale lookups.
- **Keys:** Down / `Ctrl+N` and Up / `Ctrl+P` move (wrapping and scrolling the selected row into view); Enter is handled ONLY by the search box's `submit` event (so Enter on a folder enters it once); Shift, Ctrl or Cmd+Enter pins a file or reveals a folder; Tab on a folder enters it; Backspace on an empty box goes up one folder; Esc closes.
- **Mouse:** click opens a file or enters a folder; double click on a file or Shift/Ctrl/Cmd+click pins a file (double click does not reveal a folder); `×` clears the query; `Esc` chip and breadcrumb chips click.
- **Opening a file:** closes the popup, reuses a matching non-diff tab (selecting it, and pinning if requested), else replaces the space's preview tab (clearing `stage`/`commit` so diff fields never leak), else opens a new `dg-file-view` tab; in all cases runs `dg-nav.view:terminals` so a file opens in view even when a page tab is shown.
- **Folders:** Enter or click enters the folder (scope, breadcrumb appears). Shift/Ctrl/Cmd+Enter on a folder closes the popup, writes `files-tabs.reveal`, and runs `dg-nav.view:files` so the Files tab of `dg-changes` expands and highlights that folder.
- **Ignore list:** `files-tabs.settings.quickOpenIgnore` (array of segment names or `*.ext` globs); default `*.pyc, __pycache__, .venv, venv, node_modules, .git, .DS_Store, .mypy_cache, .pytest_cache, .ruff_cache`.
- **Searching:** never in `render()` (QuickJS interrupts long renders). `createSearch` scores 1000 entries per call with `cx.sleep(1)` between, keeps only the best 80, and rescans just the previous matches when the query is extended. The old rows stay until it finishes; Enter pressed meanwhile opens the new first row.
- **Caching & races:** caches the empty query (keyed by open file paths); guards searches with `searchSeq` and listings with `listSeq`.
- **Limits:** 10000 files indexed, 80 rows shown.

## Built from

- `mod.json`: `{"place": "none", "title": "Quick Open", "overlay": {"kind": "popup", "at": "top", "offset": 40, "width": 640, "height": 0.8}}`.
- `main.js`: default export `class FilePicker extends View`. Imports `View, div, svg, image` from `gpui-kit`; `v_flex, h_flex, InputState, Input, ScrollHandle` from `gpui-base`; `spaces, panes, focused, exec, run, theme, props, closeOverlay, shared, setShared, window, home, checking` from `herdr`; `icon-for.js` and `quick-open.js`.
- `quick-open.js`: pure helpers (no `herdr` or `gpui` imports), tested by `tests/quick-open.test.mjs`.
- `icon-for.js`, `icon-map.js`: byte-identical copies of `dg-files/mods/dg-files/{icon-for.js,icon-map.js}` (checked by `tests/quick-open.test.mjs`).

Commands run with `run(...)`: `tab.new {name, space, mod:"dg-file-view", props:{slotId, ...slot, beforeTabs}}`, `tab.select {id}`, `tab.rename {id, name}`, `dg-nav.view:terminals`, `dg-nav.view:files`.

Programs run with `exec` (on the focused machine via `on`):
- `git rev-parse --show-toplevel`, `git ls-files --cached --others -x ... -z`, `git ls-files --deleted -z` (with `--no-optional-locks -c core.fsmonitor=false`).
- `sh -c 'find . -maxdepth 3 -name .git ...'` for up to 20 nested repos.
- Fallbacks outside git: `rg --no-config --files --null --hidden --no-ignore ...`, `powershell Get-ChildItem` (local Windows), or `sh -c 'find . -maxdepth 6 ...'`.
- Path probe for `~`/`/` queries: `sh -c PATH_PROBE_SCRIPT` (disabled on local Windows).

`shared()` keys:
- Read: `space-folders.preview`, `files-tabs.settings` (`quickOpenIgnore`, `materialIcons`), `file-view.slots`.
- Written: `file-view.slots` (adds/updates/retargets slots and prunes dead ones with a 5s grace period for slots without `tabId`) and `files-tabs.reveal` (`{spaceId, root, dir, seq: Date.now()}`).

Mods it needs: `dg-file-view`, `dg-files` (icons), `dg-changes` (consumes `files-tabs.reveal`), `dg-nav` (`view:terminals`, `view:files`), `dg-settings` (optional, writes `files-tabs.settings`). Shipped icons: `mods/workspace-chrome/search.svg`, `mods/workspace-chrome/x.svg`.

Keys: `"ctrl-p": "mod.open:dg-file-picker"` (or `"dg-tabs.quickopen"`, which runs `mod.open` for `dg-file-picker`).

Network: none. Reads outside its own folder only through the programs above; writes nothing to disk.

## Watch out

- Runs `git`, `sh`, `find`, `ls`, `rg` (or `powershell` on Windows) and can browse folders outside the space when typing `~` or `/`.
- `icon-for.js` and `icon-map.js` must stay byte-identical to `dg-files`' copies (`tests/quick-open.test.mjs` enforces this).
- Open files are matched by `root + "/" + path` and re-rooted to `cwd` when inside it, so opening a file matches the Files tab and reuses its tab.
- `checking()` returns early in `init` so `herdr-app check` runs no `exec`.
- Enter is handled only in `input.on("submit", ...)`; do not add an Enter branch to `on_key_down`.
- When reusing a preview slot, `stage: null, commit: null` must be written so a previous diff tab's state does not leak.

## Done when

- `herdr-app check dg-file-picker/mods/dg-file-picker` prints `check passed`.
- `bun test dg-file-picker/tests` passes.
- `Ctrl+P` opens the top-centered popup with the search box focused and lists files of the active space's folder (including gitignored files, excluding `quickOpenIgnore`).
- Fuzzy tokens (`!neg`, `'exact`, `^pre`, `suf$`, `^name$`), Up/Down/`Ctrl+N`/`Ctrl+P` wrap, scroll, `×` clear button, and Esc close work.
- Enter on a file opens a preview tab and switches to Terminals; Shift/Ctrl/Cmd+Enter pins it; reusing a diff preview tab opens a plain file.
- Enter or Tab on a folder enters it once (breadcrumb clips from the left, `⌫ up`); Backspace on an empty query goes up.
- Shift+Enter on a folder closes the popup, opens Files, and expands/highlights that folder.
- Typing `~/`, `/`, or a `file://` URL browses disk paths and opens files outside the repo.
