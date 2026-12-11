# Changes Tabs

A Git changes sidebar for the active space. It lists every changed file of the repo (or of every repo, when the space folder holds several), split into Staged and Changes. You stage, unstage, discard, commit, fetch, pull, push and switch branch from it. Clicking a file opens its diff as a tab in the main area, VS Code style: one click is a reusable preview tab, a double click pins it. The same panel also has a Search mode (a ripgrep search of the project, results grouped by file) and a History mode: the repo's commit graph, with a click on a commit's file opening that commit's diff. Its Files mode is a lazy file tree of the focused folder, ported from `dg-files`.

![Changes Tabs](preview.png)

## What you see

A rounded (10px) panel with a 1px `border` outline, `background` fill, 13px text, filling its slot, top to bottom:

- **Header, 42px:** a `Files | Changes | History | Search` chip row (the active one filled), a small bordered count chip (`N files`, or `N files · M repos` for several repos), in multi-repo mode an "Expand all"/"Collapse all" text button, then the folder's base name (12px, `dim`, truncated, right-aligned, in every mode), and the totals `+N` (`ansi2`, green) and `−N` (`ansi1`, red).
- **Files mode (replaces the lists, footer and commit box; the History pane is not shown):** a branch bar for the repo that holds the focused folder (none when the folder is not inside a repo, e.g. the parent of several repos), then the tree. Rows are 28px with 18px indent per level, a 12px chevron (`dim`) on folders, then a 16px Material icon, or a 14px plain `folder`/`file` svg in `muted` when the `materialIcons` setting is off, then the name. The git mark sits at the right edge, 11px: `A` `ansi2`, `D`/`U` `ansi1`, `M` `blocked`. The row of the active file tab is filled `selected`. Empty and error lines (12px `dim`): "Loading files…", "No files", "No folder", or the error text; "File list limited to 500 entries per folder and 5,000 total" when capped.
- **Branch bar, 34px** (single repo only, Changes mode; each repo block has its own in multi-repo; Files mode uses the repo holding the folder): `branch.svg` icon (12px, `dim`), the branch name with a `▾` (11.5px, `muted`), an optional PR chip, then three 22px buttons Fetch, Pull, Push. Pull reads `↓N Pull` and Push reads `↑N Push` when behind/ahead, and those get the `accent` border and `selected` fill. Push is highlighted too when the branch has no upstream.
- **List** (scrolls, 6px padding, custom vertical scrollbar): two sections, `STAGED  n` and `CHANGES  n` (11px semibold `muted`; a section is hidden when empty). The Changes header has a discard-all `↩` and stage-all `+`; the Staged header has unstage-all `−`. Each file row is 28px: a status letter (`A` green, `D` red, `U` red for conflicts, `M` in the `blocked` color), the directory part (`dim`, truncated) then the file name, `+N`/`−N` line counts (11px), a discard `↩` (Changes only, not for conflicts) and a stage `+` or unstage `−` 20px button. The row whose diff is open in the active tab has the `selected` fill.
- **Multi-repo list:** one bordered, rounded (8px) block per repo with a 30px `chrome` header: `▸`/`▾`, repo name (semibold 12px), branch (`dim`), `↓N` (`ansi3`), `↑N` (`ansi2`), `+N`/`−N`, a count chip. Below the header: branch bar, the two sections, commit box. A repo with no changes starts collapsed.
- **Commit box:** a 32px bordered text input ("Commit message", border turns `accent` while typing) and a 32px "Commit" button (`solid` fill, `solid_foreground` text when enabled, `raised`/`dim` when disabled). One per repo; in single-repo mode it is pinned at the bottom.
- **Footer notes:** "Showing the first 1,000 changed files per repo" when truncated; a red (`ansi1`) error line with a `✕` dismiss when a git command failed.
- **Empty states:** "Loading changes…", "Not a git repository", "No folder", "No uncommitted changes".
- **History mode** (replaces the branch bar, lists, footer and commit box): repo chips (multi-repo only, wrapping, the shown one selected), then a virtual list. A commit row has a lane graph (up to 6 lane columns, a colour per lane, HEAD a ring, merges hollow, others dots), up to two ref pills (the current branch filled, `+N` for the rest), the subject (truncated; merges `muted`), an author initials circle and `ago`. An `Uncommitted changes (N)` row sits on top with dashed lines to HEAD while there are changes. The open commit expands under its row into its message (up to 8 lines, then `…`, with `author · when · short sha`) and its files (status letter, dir dim, name, `+N/−N`; the active commit-diff tab is highlighted; 300 files then `…`). A `Load more` row ends the list when more commits exist. An empty repo has no Uncommitted row.
- **Popups:** a branch picker (280px wide, filter input "Filter branches…", rows 28px, current branch has `✓`, remote-only branches tagged `origin`) and a file context menu (190px wide).

## How it behaves

- **Context:** follows the focused pane's cwd (falling back to the focused terminal, any pane of the space, then the space folder) and the space's machine. When it changes, the list reloads. Works on remote machines (`on`), except the folder watch.
- **Repo discovery:** the focused repo first, then the space folder if it is a repo, then every `<folder>/*/.git` one level down (directory or worktree file), alphabetical, no duplicates. More than one repo switches to multi-repo layout. A repo whose folder was deleted is dropped.
- **Refresh:** a folder watch on each repo marks it dirty, and a 500ms timer refreshes when dirty, when 10s have passed since the last scan, or when the window regains focus. Nothing runs while the window is inactive. Slow `git status` calls back off (up to 60s). Scans are shared between copies of the mod. Reads use `--no-optional-locks`, so the refresh never writes under `.git`.
- **Modes:** `Files` (default), `Changes`, `History` or `Search`, switched in the header. The choice is stored in `localStorage` key `dg-changes.mode` (`files` | `changes` | `history`; `parseMode` maps anything else to `files`; try/catch); Search is never stored, so a restart never opens in it. History shows the focused repo unless a repo chip picks another; that choice resets with the context and is not stored.
- **Search mode** (replaces the branch bar, lists and commit box): a 28px query field (`accent` border, `rounded(6)`), three 24px toggles `Aa` (case), `ab` (word), `.*` (regex), an 11px `dim` summary line ("N results in M files", the error, or "Type at least 2 characters"), then a virtual list of file rows (24px: chevron, name, dim directory, count badge; a click folds) and match rows (22px: right-aligned `dim` line number, 12px mono text with each hit filled `accent`; the selected row `selected`). The engine is `search.js` (pure: `rgArgs`, `gitGrepArgs`, `parseOutput`, `groupByFile`, `highlightRanges`), run with `exec` from the repo toplevel of the focused folder (rg, else git grep; 10 s timeout, 500 matches at most, the ignore list of `files-tabs.settings`). The view is `search-view.js` (render only, handlers passed in). Up/Down move, Enter opens the match with `slot.jump = {path, line, query, seq}` so `dg-file-view` scrolls to it, Esc clears the query and then focuses the pane that was focused when Search was asked for. `Ctrl+Shift+F` reaches the panel through `shared("dg-changes.ask") = {mode: "search", at}`: `takeAsk` (files-model.js) accepts it once, only when newer than the last applied one and under 5 s old, and the panel shows Search in memory only and focuses the field at 150 ms and 450 ms.
- **Files tree:** one `FileTree` per panel copy (never in popups). It re-roots when the context key changes (pane, space, machine) and keeps each root's expanded folders for the session. Folder click toggles; with `accordion` on, opening a folder closes the open folders off its path. Listing and `git status` marks refresh on a folder watch (local only), on window refocus and on a 10 s poll, with the shared scan and back-off of the Changes refresh. The tree is refreshed by the 500 ms timer only while Files mode is shown. Names matching the ignore rule are hidden at render time. Limits: 500 entries per folder, 5,000 in total, depth 40.
- **Files settings and seed:** `accordion`, `materialIcons`, `followActive` and `ignoreEverywhere` are read from `shared("files-tabs.settings")`, each on unless `false`. On panel `init` (every mode, once per panel copy, never in popups) it reads `<appHome>/data/files-tabs/settings.json`, which is optional, and writes it to `files-tabs.settings` only when that key is unset; a missing or bad file is ignored silently.
- **Files reveal:** `files-tabs.reveal` (`{seq, spaceId, root, dir}`, written by `dg-file-picker`'s Shift+Enter). A record for this space and root whose `seq` is above the last applied one and above the panel's start time (so a stale record kept in `shared.json` does not flip the mode at startup) sets the mode to `files`, saves it, and expands `dir` and highlights it. The mode flip happens inside `render` without a `notify`; the tree applies the reveal in the same render.
- **Follow active:** with `followActive` on, switching to a file tab (`file-view.slots` entry for this root) expands its folders and scrolls its row into view, once per tab switch.
- **Files opens and menu:** a click on a file calls `openFileTab` with `kind: "file"` (preview by single click, pinned by double click); it shares the slot rules with diff tabs. Right click on a row opens this mod's own context-menu popup with `isDir`; "Open with…" shows only when `!isDir && !on`. Popup height is 108 px when "Open with…" shows, else 76 px.
- **History sync:** History has no timer or watch. After each Changes refresh, and only in History with the window active, it runs one `for-each-ref`; it re-runs `git log` (500 commits per page, 5000 at most through `Load more`) only when refs, HEAD, branch or the page limit moved. A change in the uncommitted paths rebuilds the layout with no git call. Switching mode or repo syncs at once. Remote spaces (`on`) pass `on` to every read and rely on the 10 s poll.
- **History clicks:** a commit toggles its expansion (message and files load once; the detail cache keeps 60). `Uncommitted changes` switches to Changes mode. A file opens a `dg-file-view` tab with `kind: "diff"`, `stage: "commit"`, `commit: {sha, from, title}` and the name `<file> @ <short sha>`; a second click on the same file within 400 ms pins it. Items from an older list version are ignored.
- **Auto-fetch:** every 30s, repos with an upstream that have not been fetched for 5 minutes get a silent `git fetch --prune` (no toast, errors ignored).
- **File click:** opens (or reuses) a `dg-file-view` tab with `kind: "diff"`. Single click makes/replaces the one preview tab of the space; double click pins. A diff already open for the same file is just selected. Right click opens the context menu: "Open with…" (local machines only), "Copy relative path", "Copy full path" (to the clipboard).
- **Stage / unstage:** `git add -- <path>` or `git add -A`; `git restore --staged -- <path>` (or `git rm --cached -r -q --` before the first commit).
- **Discard** is two-step: the first click turns `↩` into `✓` with the tooltip "Click again to discard"; the second click on the same target runs `git restore -- <path>` (untracked files: `git clean -fdq -- <path>`; discard-all: `git restore -- .` then `git clean -fdq`). The armed state is per repo and is cleared by any other action or context change.
- **Commit:** Enter in the input or the Commit button runs `git commit -m <message>`; needs a non-empty message and at least one staged file. The input is cleared on success. Per-repo messages survive context changes.
- **Fetch / Pull / Push:** buttons show "Fetching…", "Pulling…", "Pushing…" and disable everything else while running (120s timeout). Pull and Push show a success toast ("Git pull complete"/"Git push complete", 3s). Push on a branch with no upstream runs `git push -u origin <branch>`. A collapsed repo header shows one hover button, Pull if behind, Push if ahead or no upstream, otherwise Fetch.
- **Branch picker:** local branches then remote-only ones, newest commit first; type to filter. Picking runs `git switch <name>` (remote: `git switch --track origin/<name>`) and shows a success or an error toast. Clicking the current branch just closes it.
- **PR chip:** when the branch has an open PR in `shared("forge.state")`, a chip `PR #N` (plus `✕` for failing CI, `✓` for passing) is shown, colored `ansi1` (CI failure, conflicts, changes requested), `ansi2` (CI success and approved), `working` (CI pending), else `muted`. Clicking it selects the `prs` child of the `panel-body` stack, shows the `panel` layout block, and asks the PRs panel to focus that PR.
- **Status:** a git error in one repo is shown inside that repo's block and does not hide the others. Conflicts show as `U` in Changes. At most 1,000 status entries per repo are read.
- Escape while typing in the commit input leaves the input.

## Built from

Files (flat folder `mods/dg-changes/`):
- `mod.json`: `{ "place": "none", "cloned_from": { "name": "changes", "version": "0.1.16" } }`. No slot of its own; the layout places it.
- `main.js`: default export `class ChangesTabs extends View`. It renders one of three UIs by `props()`: `props.contextMenu` (file menu popup), `props.branchMenu` (branch picker popup), otherwise the panel, which shows Files, Changes, History or Search by `this.mode`. Popups are opened with `openOverlay({ mod: "dg-changes", kind: "popup", width, height, props })` and receive `props.overlay` to close themselves. It also wires the Files tree: `location()`, `key()`, `repoStatus` and `openFileTab` are injected into `FileTree`, and `revealApplied`/`revealSince` are kept here.
- `files-model.js`: pure helpers with no herdr imports: `MODES`, `parseMode`, `marksFrom(stdout, top, limit)` (porcelain `-z` status to `{path: A|M|D|U}`), `sortEntries` (folders first, then `localeCompare`), `accordionClose`, `joinPath`, `revealTarget` (space, root and seq/since checks), `repoFor(repos, cwd)` (longest path-prefix repo), `folderName` and `takeAsk(ask, {lastAt, now})` (the `dg-changes.ask` rule). Tests: `tests/files-model.test.mjs`.
- `files-tree.js`: `class FileTree`, the Files tab's tree, ported from `dg-files/mods/dg-files/main.js`. It holds the listing (`directory()`: `sh` glob script, or `powershell` on Windows or when `sh` is missing remotely), the watch/poll/refresh with the shared git scan, the expanded-folder state, accordion, follow-active, reveal, settings, and the rows and empty/error body. Its imports are `gpui-kit` (`div`, `svg`, `image`), `gpui-base` (`v_flex`, `h_flex`, `ScrollHandle`) and `herdr` (`spaces`, `exec`, `watchFolder`, `window`, `shared`).
- `ignore.js`, `icon-for.js`, `icon-map.js`: byte-identical copies of dg-files' modules (`hiddenBy(settings)`, `iconFor`, `iconPath`, the icon tables). Icons are not copied: `iconPath` points at `mods/dg-files/icons/<id>.svg`, and the chevrons and plain icons are `mods/dg-files/chevron-right.svg`, `chevron-down.svg`, `folder.svg`, `file.svg`. Byte-identity is checked by `tests/files-copies.test.js`.
- `repos.js`: `normalizeRemoteSlug(url)` (github/bitbucket remote to `provider:owner/repo`, lowercase), `repoName`, `mergeRepoRoots`, `discoverRepoRoots`. Kept identical to `prs-panel/repos.js`.
- `git-log.js`: pure parsers for `git log`, `for-each-ref`, `--name-status` and `--numstat` (`READ`, `logArgs`, `parseLog`, `refArgs`, `parseRefs`, `parseNumstat`, `parseNameStatus`), plus `ago`, `initials`, `when`, `hash` and `pills(refs, {branch, head})`.
- `lanes.js`: `layout(commits)` gives each commit a lane column, colour and line segments (`TOP`/`MID`/`BOTTOM`); `passing(row)` lists the lanes running past a row.
- `slots.js`: `sameTarget(slot, target)` and `retarget(target)`, the match and reuse rules `openFileTab` uses for `file-view.slots`, now including `commit`.
- `history.js`: History state and reads with no herdr imports (`exec` injected): `newHistory`, `sync` (log re-read only when the stamp moved), `loadMore`, `detail` (message and files; a root commit diffs against git's empty tree), `items` (list entries and keys).
- `history-view.js`: gpui drawing of the History list (rows, lane cells, pills, detail rows, Load more).
- `search.js`: the search engine, pure (see Search mode). Tests: `tests/search.test.mjs`.
- `search-view.js`: gpui drawing of the Search body (query field, toggles, summary, results list).
- `changes.svg`: 24px stroke icon (two nodes joined by a bent arrow). The mod itself does not reference it.

Modules and herdr API: `gpui-kit` (`View`, `div`, `svg`), `gpui-base` (`v_flex`, `h_flex`, `InputState`, `Input`, `Scrollbar`), `herdr` (`spaces`, `panes`, `focused`, `exec`, `watchFolder`, `theme`, `run`, `shared`, `setShared`, `props`, `openOverlay`, `closeOverlay`, `notify`, `window`). Theme tokens: `background`, `border`, `foreground`, `muted`, `dim`, `accent`, `selected`, `hover`, `raised`, `chrome`, `popover`, `solid`, `solid_foreground`, `blocked`, `working`, `ansi1`/`ansi2`/`ansi3`.

Commands via `run`: `tab.new` (`{ name, space, mod: "dg-file-view", props }`), `tab.rename`, `tab.select`, `layout.select` (`{ stack: "panel-body", child: "prs" }`), `layout.show` (`{ id: "panel" }`).

Programs run through `exec` (all with `cwd` = repo root, `on` = machine): `git` (`status --porcelain=v1 -z --untracked-files=all`, `rev-parse`, `config --get remote.origin.url`, `rev-list --left-right --count @{u}...HEAD`, `diff --numstat [--cached]`, `for-each-ref`, `add`, `restore`, `rm --cached`, `clean`, `commit`, `fetch --prune`, `pull`, `push`, `switch`, and in History `log`, `for-each-ref`, `show`, `diff --name-status`/`--numstat`, `hash-object`) and `find <folder> -mindepth 2 -maxdepth 2 -name .git`. No `hc`.

Shipped/sibling mods used:
- `dg-file-view` (sibling in this repo) renders the diffs. Needs its `kind` values `diff` and `open-with`.
- `workspace-chrome` icon `mods/workspace-chrome/branch.svg` (Herdr's shipped mod).
- `dg-prs` (optional): target of the PR chip.

`shared()` keys:
- Read and written: `file-view.slots`, a map `slotId -> { spaceId, tabId, kind, path, root, on, name, preview, updatedAt, stage, commit }`. A commit tab has `stage: "commit"` and `commit: {sha, from, title}`; `sameTarget`/`retarget` (`slots.js`) decide reuse and include `commit`. This mod creates entries (id `fv-<time>-<rand>`), re-uses or re-pins them, and prunes dead ones (tab gone, or no `tabId` after 5s). `dg-file-view` fills in `tabId` and keeps them up to date.
- Read: `forge.state` (`byBranch["<provider:owner/repo>::<branch>"]` with `key`, `number`, `title`, `ciState`, `reviewState`, `conflicts`). Written by `dg-status-bar`, read by `dg-prs`.
- Written: `forge.focusPrKey` `{ key, seq }`, consumed by `dg-prs`.
- Storage: `localStorage` key `dg-changes.mode` (`files` | `changes` | `history`; never `search`), read and written in try/catch.

Network and files: no direct network from JS, but `git fetch`, `pull` and `push` (buttons, plus the 5-minute auto-fetch) talk to the repo's remotes with the person's own git credentials. It reads no files itself (no `readTextFile`) and writes none; git works inside the repos it lists, which can be outside the mod folder.

### Differences from upstream `changes`

Derived from Herdr's changes mod (Apache-2.0), see ../NOTICE.

- Upstream renders the diff itself inside the panel (virtual list, syntax and font settings, `readTextFile`, `settings()`); this fork has no inline diff and opens diffs as `dg-file-view` tabs (`file-view.slots`, preview/pinned, `tab.new`/`tab.select`/`tab.rename`).
- Upstream is a single-repo panel; this fork adds multi-repo discovery (`repos.js`, `find`) and collapsible per-repo blocks with an Expand/Collapse all toggle.
- Added git actions: stage, unstage, discard (two-step), commit with per-repo input, fetch, pull, push, branch switcher popup, background auto-fetch with ahead/behind counts.
- Added the file context menu (copy paths, Open with…) and the PR chip linked to the PRs panel.
- Added the Files mode, ported from `dg-files` (itself a modified copy of Herdr's `files` mod, Apache-2.0, see ../NOTICE). The tree code is copied, not imported, because mods cannot import each other. Its icons and chevrons stay in `dg-files`. Tree rows open this mod's own popup, not `dg-files`' one, and the branch bar also shows in Files mode.
- `mod.json` gets `cloned_from`. Upstream keeps `{ "place": "none" }`.
- Kept from upstream: the shared `repoStatus` scan cache (`Symbol.for("herdr.repoStatus.v2")`), the watch/poll/back-off refresh logic and the `git status` flags.
- History (from git-panel): the git-log parsers, the lane layout and the history rows are taken; the upstream refresh timer and watch are not (History rides on Changes' refresh), and History has no git write action. Added here: the `Changes | History` chip and remembered mode, repo chips, the commit diff tab, `pills()` and `passing()`, the Uncommitted row and the 400 ms double-click pin.

## Watch out

- **Runs programs and talks to remotes:** it runs `git` and `find` through `exec`, and fetch/pull/push/switch/commit/discard change the repo. Discard is destructive (`git clean -fdq` deletes untracked files); it is guarded only by the two-click arm. Say this before installing.
- **Reads outside its folder:** it scans the focused pane's repos and the space folder's children (repos anywhere on disk or on a remote machine). It also reads `shared("file-view.slots")` and `shared("forge.state")` written by other mods.
- **Keep in sync with dg-files:** a tree fix (listing, git marks, watch/poll, rows, accordion, reveal, follow) goes to both `dg-files/mods/dg-files/main.js` and `dg-changes/mods/dg-changes/files-tree.js`. `ignore.js`, `icon-for.js` and `icon-map.js` must stay byte-identical to dg-files' copies. `forks.json` maps only dg-files to Herdr's `files`, so when upstream `files` changes, merge into both.
- **Files icons need dg-files:** the icon, chevron and folder/file paths are `mods/dg-files/...`. Without the dg-files mod installed those images are missing.
- **Depends on siblings:** without `dg-file-view` a click creates a slot and a tab that never renders; without `dg-status-bar` publishing `forge.state` the PR chip never appears; without `dg-prs` and a layout with the `panel` block and `panel-body` stack containing a `prs` child, the chip click does nothing. The icon path `mods/workspace-chrome/branch.svg` must exist (Herdr ships it).
- **Placement:** `place` is `none`; the layout has to mount `dg-changes` in a panel itself. The mod name is hard-coded in `openOverlay` (`mod: "dg-changes"`), so renaming the folder breaks the popups.
- Popup heights are fixed in code: branch picker `min(branches, 9) * 28 + 58`, context menu 108 (local) or 76 (remote, no "Open with…").
- Folder watch is skipped on remote machines, so they refresh by the 10s poll only. Only `github` and `bitbucket` remotes produce a slug for the PR chip.
- Render must not create `InputState`; the inputs are created in `refresh()` (`inputFor`). A fresh build that creates them in `render` fails.
- Keep `repos.js` identical to `prs-panel/repos.js` (mods cannot import each other).
- Needs `git` on the PATH of the machine in `on`; no other non-Herdr program is required (no `gh`, `hc`, `bb.py`).
- History is read-only: it never stages, commits, checks out or resets; every git call is a read (`--no-optional-locks`, log, for-each-ref, show, diff, hash-object).
- Commit tabs need `dg-file-view` updated together: an older `dg-file-view` would ignore `stage: "commit"` and show `git diff HEAD` for that slot.
- History pages 500 commits at a time and stops at 5000 (`Load more`); older commits are not listed.
- History is refreshed by Changes' refresh only: it is not driven by the folder watch on its own, and it is stale in an inactive window until it is active again.

## Done when

- `herdr-app check mods/dg-changes` passes.
- The panel opens on the Files chip by default (a remembered choice wins), with four chips `Files | Changes | History | Search`, and the header shows the folder's base name in each.
- Files mode lists the focused folder, folders first, with `A`/`M`/`D`/`U` marks in a repo; a folder click expands it, a file click opens a preview tab, and right click shows the copy items (plus "Open with…" for a local file only).
- `Ctrl+P` then `Shift+Enter` on a folder in `dg-file-picker` switches a panel showing Changes or History to Files, with that folder expanded and highlighted; restarting Herdr does not switch by itself.
- With `materialIcons` off, the tree shows plain folder and file icons; with `ignoreEverywhere` off, `node_modules` is listed.
- In a space inside a repo with edits, the panel lists them under Staged/Changes with correct letters and `+/−` counts, and the header totals match.
- Clicking a file opens a diff preview tab; clicking another replaces it; double click pins a new one; clicking the same file again just selects its tab.
- `+` stages and `−` unstages a file; `↩` needs two clicks, the first only turns it into `✓`.
- Commit is disabled without a message or staged files, and after success the input is empty and the file is gone from Staged.
- Fetch, Pull and Push show their running label, and Pull/Push show a success toast; the branch picker lists local then remote branches, filters on typing and switches the branch.
- In a folder holding two or more repos, each appears as a collapsible block, empty ones start collapsed, and "Collapse all"/"Expand all" works.
- A branch with an open PR in `forge.state` shows the PR chip, and clicking it opens the PRs panel.
- Right click on a row shows "Copy relative path" and "Copy full path" (plus "Open with…" locally).
- History: in a repo with merges and tags, `History` shows lanes with colours, a HEAD ring, hollow merges, branch and tag pills (current branch filled), initials and `ago`; the mode survives a reload.
- A commit expands into its message and files and the lanes keep going; a click on a file opens a `file @ sha` preview tab showing that commit's diff with no Stage buttons and no Diff/File chips; another file retargets it; a double click pins it.
- With uncommitted changes an `Uncommitted changes (N)` row is on top; clicking it switches to Changes.
- In Changes, an earlier commit preview tab is reused by a staged or unstaged file without keeping its commit.
- A commit made in a terminal appears within a few seconds; an idle window runs no repeated `git log`.
- At about 240 px wide subjects truncate and lanes stay at most 6 columns.
- In a multi-repo folder the repo chips switch the History repo; `Load more` adds 500 commits, up to 5000.
- Search: Ctrl+Shift+F shows Search with the field focused; two characters or more list matches grouped by file, Up/Down/Enter open one at its line in a file tab, Esc clears the query and then returns to the terminal; a restart does not reopen in Search.
- `bun test dg-changes/tests` passes and `herdr-app check dg-changes/mods/dg-changes` prints `check passed`.
