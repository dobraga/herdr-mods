# Search in Project

A popup that drops from the top of the window (Ctrl+Shift+F) with a search box and a list of matching lines in the active space's folder, grouped by file. Enter opens the file in a `dg-file-view` tab at that line, with the text in the find bar.

## What you see

A popup anchored at the top, 40px below the edge, 760px wide, 80% of the window tall (`"overlay": {"kind":"popup","at":"top","offset":40,"width":760,"height":0.8}`). Background is the theme's `popover` color, same padding, gap and 13px text as Quick Open. Top to bottom:

1. **Header row:** "Search in Project", the engine in use (`rg` or `git grep`, dim), and an "Esc" chip (dim, hover shows the hover color).
2. **Search box:** bordered like Quick Open's, a search icon, the input (placeholder "Search in project files…") and three chips at the right: `Aa`, `.*`, `W`. A chip is bordered and dim; when on it takes the `selected` background.
3. **Result list:** a file header row (file name, dim folder, match count) followed by one row per match: the line number right-aligned and dim, then the line text with leading whitespace trimmed and cut to a window of at most 160 characters starting at most 40 before the first hit, `…` where cut, hits on the accent background. At most 500 matches. When there is nothing to list, a 44px dim message: "Type at least 2 characters", "Searching…", "No matches", "500+ matches, refine the query", "Some files could not be read", "Install ripgrep (rg) to search outside a git repo", "No folder in active space", or the engine's first error line (for example a regex parse error).

## How it behaves

- **Opening:** the input is focused at once and again after 80ms and 300ms. The folder is the focused pane's cwd, else the focused terminal's cwd, else any pane's cwd in the active space, else the space's folder; the git toplevel is used as the search root when there is one. If the focused terminal is on another machine, everything runs there.
- **Search loop:** minimum query length 2. A 150ms debounce, then a search; a sequence number drops stale results, and at most one search is in flight: a newer query waits for it and only the latest runs. exec timeout 10s ("Search timed out after 10 s, refine the query").
- **Close:** Esc or the chip closes the popup, bumps the sequence number and clears the pending search, so a search still running or waiting is not applied to a popup that is gone and no new one starts.
- **Engine:** rg first, `rg --no-config --null --line-number --column --no-heading --color never --hidden --glob '!.git' --max-count 100 --max-columns 300 --max-columns-preview [-i|-s] [-F] [-w] [--glob '!name' ...] -e query .`. When rg cannot start (program not found, or exit code 127 on a remote shell) it falls back to `git --no-optional-locks grep --no-color -z -n --column -I --untracked [-i] [-F|-E] [-w] -e query -- [exclude pathspecs]`. Outside a git repo with no rg it shows the install message. The engine found is cached for the life of the popup.
- **Exit codes:** rg or git grep exit 1 is "No matches"; rg exit 2 with no output shows the first stderr line; exit 2 with output shows the results and "Some files could not be read".
- **Toggles:** `Aa` match case (off gives `-i`, on gives `-s`; git grep `-i` or nothing), `.*` regex (off gives `-F`; git grep `-F` or `-E`), `W` whole word (`-w`). Alt+C, Alt+R, Alt+W. Not persisted.
- **Ignore list:** the entries of `files-tabs.settings.quickOpenIgnore` (default list when missing) are passed to the engine as excludes and also applied to the parsed paths with the same segment rules as Quick Open, so both engines agree. When `files-tabs.settings.ignoreEverywhere` is `false` no excludes are used and only `.gitignore` applies. Default list: `*.pyc, __pycache__, .venv, venv, node_modules, .git, .DS_Store, .mypy_cache, .pytest_cache, .ruff_cache`.
- **Highlights:** computed in JS from the query. Literal uses `indexOf` (case per toggle, whole word checks `\w` boundaries); regex uses `new RegExp(query, "g" + (case ? "" : "i"))`; if JS rejects the pattern, one range is painted at the engine's column (bytes converted to UTF-16).
- **Keys:** Down / Ctrl+N and Up / Ctrl+P move over match rows only (wrapping); Enter opens; Shift or Ctrl+Enter pins; Esc closes. Mouse: click opens; double click or Shift+click pins; the wheel scrolls; Enter or a click on a file header opens its first match.
- **Opening a match:** closes the popup, then reuses the tab already showing that file, else replaces the space's preview tab, else creates a new `dg-file-view` tab (same rules as Quick Open). The slot gets `jump: {path, line, query, seq}`; the reused slot is always written so the jump reaches the open tab. `dg-file-view` applies it once the file is loaded, then removes it from the slot: it puts the cursor on `line`, opens the find bar with `query` and shows the first match; a Markdown file switches to source view.

## Built from

Files: `mod.json`, `search.js` (pure module), `main.js` (one class extending `View`, the popup and the I/O).

`mod.json`: `{"place": "none", "title": "Search in Project", "overlay": {popup as above}}`. It occupies no layout slot; it is opened on demand. No `props` are read except `props().overlay`, which is passed to `closeOverlay` to dismiss itself.

`search.js` has no `herdr` or `gpui-kit` imports so `bun test` can run it: `rgArgs`, `gitGrepArgs` (argv after the program name), `parseOutput(stdout, engine, max)` (both NUL formats, 1-based line and byte column, cap 500), `groupByFile`, `highlightRanges`, `ignoreMatcher`, `ignoreArgs`. Tests are in `tests/search.test.mjs`, including a run against a temporary git repo.

`main.js` imports: `View, div, svg` from `gpui-kit`; `v_flex, h_flex, InputState, Input` from `gpui-base`; from `herdr`: `spaces, panes, focused, exec, run, theme, settings, props, closeOverlay, shared, setShared, checking`; and `search.js`.

Commands run with `run(...)`: `tab.new {name, space, mod:"dg-file-view", props:{slotId, ...slot, beforeTabs}}`, `tab.select {id}`, `tab.rename {id, name}`.

Programs run with `exec` (on the focused machine via `on`): `git rev-parse --show-toplevel`, then `rg` (with `.` as the path) or `git grep` in the root.

`shared()` keys: read `files-tabs.settings` (`quickOpenIgnore`, `ignoreEverywhere`) and `file-view.slots`; written `file-view.slots` (adds or updates a slot with `jump`).

Mods it needs: `dg-file-view` (reads `file-view.slots`, the `slotId` prop and the slot's `jump`), `dg-settings` (optional; writes the ignore list and the "Use the ignore list in Search and Files" toggle). Shipped mods used for art: `mods/workspace-chrome/search.svg`, `mods/files/file.svg`.

Keys (in the person's `keys.json`, shipped in `setup/keys.json` and the layout): `"global": {"ctrl-shift-f": "mod.open:dg-project-search"}`, `"terminal": {"ctrl-shift-f": "mod.open:dg-project-search", "ctrl-f": "terminal.search"}`.

Network: none. It writes nothing to disk apart from `shared()` state.

## Watch out

- The `terminal` keys section beats `global`, so Ctrl+Shift+F needs its own entry there. Moving the terminal find to Ctrl+F stops Ctrl+F reaching programs in a terminal.
- rg and git grep both skip tracked files that match `.gitignore` (git grep runs with `--untracked` plus excludes), so a force-added ignored file is not searched.
- Regex dialects differ: rg uses Rust regex, git grep uses ERE, highlights use JS `RegExp`. A pattern can match in one engine and not in another, or highlight imperfectly; the engine's column is the fallback and the header shows the engine.
- rg reads standard input when it is given no path, which would hang the search, so `main.js` always passes `.`.
- rg and git grep report byte columns; they are converted to UTF-16 before highlighting.
- exec buffers the whole output and cannot be cancelled, so a short query in a huge repo is bounded by the minimum length, `--max-count 100`, `--max-columns 300`, the 10s timeout, one search in flight and the 500 cap.
- `dg-file-view` without the jump support opens the file at the top, so the search still works but does not land on the line.
- Without `dg-settings` (or anything writing `files-tabs.settings`) the default ignore list is used and the toggle counts as on.
- A remote machine without rg falls back to `git grep`; outside a git repo it shows the install message.
- `checking()` returns early in init so `herdr-app check` does not run any `exec`.

## Done when

- `herdr-app check dg-project-search/mods/dg-project-search` and `bun test dg-project-search/tests` pass.
- `mod.json` has `place: "none"` and a top popup overlay 760 wide, 0.8 tall, offset 40.
- With the keys above bound, Ctrl+Shift+F opens the popup with the search box focused, in a terminal as well, and Ctrl+F in a terminal opens the terminal find.
- Typing 2 or more characters lists matches grouped by file, ignoring `node_modules`, `.git` and the other default names; fewer shows "Type at least 2 characters".
- Alt+C, Alt+R and Alt+W flip the toggles and rerun the search; an invalid regex shows the engine's error line.
- Enter on a match opens a `dg-file-view` tab at that line with the text in the find bar; Shift+Enter pins it; choosing a match in an already open file selects that tab and moves to the line.
- Turning off "Use the ignore list in Search and Files" makes ignored folders searchable.
- Esc while a search runs closes the popup and nothing is applied afterwards.
