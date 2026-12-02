# Plan: Files tab in dg-changes (unify dg-files into the Changes panel)

Status: implemented on branch feat/unify-files-changes (uncommitted at this moment; the orchestrator commits right after). T1-T7 verified: all Verification lines 1-8 and every task check pass (bun test 67 pass 0 fail; herdr-app check passes for dg-changes, dg-files, dg-tabs, dg-file-picker). NOT tested live: manual steps 0-10 and the preview.png regeneration are open for the person.

## Scope

- Repo `herdr-mods`. The work goes on a **new branch off `main`**: `git switch -c feat/unify-files-changes main`, done by the orchestrating session before T1. The current branch `feat/agents-native-subagents` belongs to another plan (untracked `docs/tasks/plan-agents-native-subagents.md`). Do not commit that file on the new branch. Untracked files carry over on `git switch`, so this plan file comes along.
- `main` and the current branch do not differ in any file this plan touches (`git diff --stat main -- dg-changes dg-files dg-tabs dg-file-picker dg-workbench-layout setup tools README.md NOTICE forks.json dg-spaces` is empty). The line numbers below are from `main`.
- Touched (exact paths in the Task Table):
  - `dg-changes/` (new modules, `main.js`, tests, README, RECIPE)
  - `dg-tabs/` (panel buttons + docs)
  - `dg-file-picker/` (reveal target + docs)
  - the layout copies `setup/main-folders.json` and `dg-workbench-layout/layouts/dg-workbench-layout.json`, plus that folder's README and RECIPE
  - `dg-files/README.md` and `dg-files/RECIPE.md` (docs only)
  - `tools/demo/shoot.sh` (it selects the removed `files` child)
  - root `README.md` and `NOTICE`
- Not touched:
  - `dg-files/mods/**` and `dg-files/tests/**`: the code stays as it is.
  - `dg-file-view`, `dg-spaces`, `dg-settings`, `dg-project-search`, `dg-skills`, `forks.json`, `tools/**` except `tools/demo/shoot.sh`, `install.sh`.
  - The person's live layout `~/src/dotfiles/herdr-app/layouts/main-folders.json`: copying the new layout there is a manual step, see Verification.

## Context (facts from the code)

**Terms.** A worker must read `~/.config/herdr-app/AGENTS.md` first.
- mod: a folder under `~/.config/herdr-app/mods/` (symlinked from this repo by `./install.sh`) with a `mod.json` and a `main.js`.
- panel: the side area of the window; here the `panel` layout block, whose `panel-body` stack holds one mod View per child.
- space: one project tab group in Herdr; pane: one terminal or view area inside a space.
- stack: a layout block that shows one `child` at a time (`active` is the default child).
- layout block, `props`: a node of a layout JSON file; `props` is a data object the block passes to the mod it mounts.
- `init`, `render`: the View class methods the mod API calls once at start and on every redraw.
- `workspace.panels`: shared setting (dg-tabs) listing which panel buttons the tab bar shows.
- popup, overlay: a small floating window a mod opens with `openOverlay` (separate from the panel, with its own View instance), which is why settings seeding never runs in it.
- `forks.json`, `check-forks.sh`: the map of forked mods to their upstream Herdr mod, and the script that flags upstream changes.
- `[ACK]`: a claim accepted from a named source and not re-verified; `[UNVERIFIED]`: a guess with a named check.
- dotfiles: the person's `~/src/dotfiles` repo, which holds the live layout.

**dg-files** (`dg-files/mods/dg-files/main.js`, 601 lines) is one View that does two things:
- The tree panel (l.162-600). It holds:
  - `location()`/`key()` (l.58-72) and `repoStatus()`, which shares scans through `globalThis[Symbol.for("herdr.repoStatus.v2")]` (l.15-56).
  - `openFileTab()` with `kind: "file"` (l.75-128) and `directory()` (`sh` / `powershell` listing, l.141-160).
  - `loadFolder`/`refresh`/`watch`/`refreshIfDue`, with a 10 s poll and window-focus gating (l.186-307).
  - `toggle` plus accordion `collapseOthers` (l.309-353), and the settings `setting()` plus the seed `loadSettingsSeed()` from `<appHome>/data/files-tabs/settings.json` (l.331-343).
  - `rows()`, which draws the icons, the git marks and the right-click menu (l.367-424), and `applyReveal`/`expandDir` for `files-tabs.reveal` (l.426-471).
  - followActive and `scroll_to_item` in `render` (l.543-562). The header is "Files" + the folder's base name (l.574-585).
- A right-click popup, `props.contextMenu` (l.475-539). It opens itself with `openOverlay({mod: "dg-files", ...})`.

**dg-changes** (`dg-changes/mods/dg-changes/main.js`, 1160 lines):
- It already has identical copies of `repoStatus` (l.26-65) and `location()` (l.67-80; the only difference is that it also returns `folder`).
- Its `openFileTab` (l.87-138) is a superset. `slots.js` `sameTarget`/`retarget` match a `kind: "file"` target with `stage`/`commit` null, which is the same rule dg-files uses.
- Modes: `readMode()` (l.13, which returns `"changes"` for any value other than `"history"`) and `setMode` (l.413-419). The header chips are at l.1081-1086. The branch bar `branchBar(r)` (l.760-824) shows only in Changes mode, single repo (l.1111).
- Its context-menu popup (l.666-712) has no `isDir`.
- Popups use `mod: "dg-changes"`, so the folder name must stay `dg-changes` (README l.58).

Other mods that depend on **dg-files**:
- `dg-tabs` opens a `dg-files` popup with `tabTarget` for a file tab (`dg-tabs/mods/dg-tabs/main.js` l.365).
- `dg-tabs` and `dg-spaces` load icons from `mods/dg-files/icons/` (their `icon-for.js` l.21 is byte-identical to dg-files'; `icon-map.js` is identical too).
- `dg-file-picker` loads `mods/dg-files/folder.svg` (l.764). On Shift+Enter it writes `files-tabs.reveal` and runs `layout.select {stack: "panel-body", child: "files"}` (l.561-572).
- `files-tabs.settings` is written by dg-settings and read by dg-tabs, dg-spaces, dg-file-view, dg-file-picker and dg-project-search. Its name has nothing to do with the dg-files folder.

**Layout and panel buttons:**
- The `panel-body` stack has a `files` child (`dg-files`) and a `changes` child (`dg-changes`), with `active: "files"` (`setup/main-folders.json` ≈ l.150-166).
- The layout files are copied in a chain: `~/src/dotfiles/herdr-app/layouts/main-folders.json` (the live file, symlinked into `~/.config/herdr-app/layouts/`) → `tools/sync-setup.sh` → `setup/main-folders.json` → `tools/sync-layout.sh` → `dg-workbench-layout/layouts/dg-workbench-layout.json`. All three are identical today.
- dg-tabs draws a panel button for each entry of `workspace.panels` (default `["files","changes"]`, l.386-389). `panelButton("files", "Files", …)` is at l.463. `syncPanel` (l.237-261) restores the panel last open in each space from `localStorage`.

**Herdr runtime facts** (`~/.config/herdr-app/AGENTS.md`):
- Mods cannot import each other (also dg-changes RECIPE l.93: `repos.js` is kept as an identical copy for this reason).
- A layout block can carry `props`.
- A copy starts the first time it shows, and while hidden it stays alive with its timers running `[ACK]` (`~/.config/herdr-app/AGENTS.md`; manual step 3 observes it).

**Baseline on main:** `bun test dg-changes/tests dg-files/tests` gives 54 pass, 0 fail. `herdr-app check` passes for dg-changes, dg-files, dg-tabs and dg-file-picker.

## Design

1. **dg-changes gets a third mode.**
   - Header chips: `Files | Changes | History`, ids `changes-mode-files` / `-changes` / `-history`.
   - `MODES` and `parseMode(v)` live in the new pure `files-model.js`. `readMode` uses `parseMode`. The default when nothing is stored stays `changes`.
   - The mode is kept in the same `localStorage` key `dg-changes.mode`. Old code reads `"files"` as `"changes"` (`dg-changes/mods/dg-changes/main.js` l.13 on `main`), so rolling back is safe.
2. **Tree code is copied, not imported.**
   - New `dg-changes/mods/dg-changes/files-tree.js` exports `class FileTree`. It holds the tree state and logic ported from dg-files l.141-160 and l.169-471, plus a `body(t, cx)` that draws the scrolling tree and the empty, error and limit lines.
   - `t` is the colour set returned by `theme()` (dg-files `render` does `const t = theme();`); `cx` is the render context passed to `render(cx)`, used for `cx.notify()`. Scrolling uses the tree's own scroll handle (`this.treeScroll.scroll_to_item(idx)`, dg-files l.559).
   - Interface: `new FileTree({location, key, repoStatus, openFileTab, openMenu})`. Methods: `body(t, cx)`, `refreshIfDue(cx)`, `applyReveal(rev)`, `seedSettings(seed)`. The injected functions are the ones dg-files already calls at the same places: `location()` returns `{cwd, ...}`, `key()` returns the string that changes when the tree must re-root, `repoStatus` is the shared scan helper (l.15-56), `openFileTab` opens a `kind: "file"` tab, `openMenu(entry)` opens dg-changes' context-menu popup (design 7) with `{path, fullPath, name, isDir, on, ...}`. `FileTree` owns re-rooting on a key change, followActive and `scroll_to_item`; `render` in `main.js` only chooses the mode.
   - It gets `{location, key, repoStatus, openFileTab, openMenu}` injected from `main.js`, so there are no duplicate helpers and no circular import.
   - Pure parts go into `files-model.js` with tests. Like `history.js`, this module has no herdr imports.
   - The file header credits dg-files / Herdr `files` (Apache-2.0).
3. **The tree only works in Files mode.**
   - The 500 ms timer calls `tree.refreshIfDue(cx)` only when `mode === "files"`.
   - In Files mode, `render` re-roots on a key change (as dg-files l.540-541), applies the reveal and followActive, and scrolls to the row.
   - `loadSettingsSeed()` runs once in the panel's `init` in every mode (never in popups), so `files-tabs.settings` is still seeded the first time the panel shows. dg-files did the same when it was in the stack.
4. **Assets stay in dg-files.**
   - `icon-for.js` and `icon-map.js` are byte-identical copies, the same convention dg-tabs and dg-spaces follow. `iconPath` keeps pointing at `mods/dg-files/icons/`.
   - Chevrons and plain icons use `mods/dg-files/chevron-*.svg` and `folder.svg`/`file.svg`. `ignore.js` is a byte-identical copy.
   - A test enforces that all three copies match dg-files'.
5. **Branch bar in Files mode.**
   - The panel shows `branchBar(r)` for `r = repoFor(repos, cwd)`: `repos` is dg-changes' list of repo objects (`{root, branch, repoSlug, error, ...}`); it returns the repo object whose `root` is the longest path prefix of `cwd` (path-boundary aware), or `null`.
   - If there is no such repo (not a git folder, or a folder that holds several repos), Files mode shows no bar.
   - Changes and History keep their current bars.
   - `repos` come from the discovery dg-changes already runs; Files mode keeps it running.
   - The bar shows only when `repoFor` returns a repo without `error` (as `single && !single.error`, `main.js` l.1111). While repos are loading or none matches, there is no bar and the tree fills the body. The tree gets the height left after the header and the bar.
6. **Folder name on every tab.**
   - In all three modes the header shows `folderName(location().cwd)` (12px, `dim`, truncated, right-aligned, `flex_1` in place of the spacer before the `+N/−N` totals).
   - `folderName` strips trailing `/` or `\` and returns `""` for a missing path.
   - The `N files` count chip stays.
7. **Right-click menu.**
   - Tree rows open dg-changes' own context-menu popup with an added `isDir` field. "Open with…" shows only when `!isDir && !on`.
   - The popup height is 108 px (the overlay unit is the px you write) when "Open with…" shows, else 76 px (the same rule as dg-files).
   - The dg-files popup is not used from dg-changes.
8. **Reveal switches to Files.**
   - Record shape, copied from the writer (`dg-file-picker/mods/dg-file-picker/main.js` `revealDir`, l.562-571): `setShared("files-tabs.reveal", {spaceId: string, root: string, dir: string, seq: number})`, with `seq: Date.now()` (a millisecond timestamp, not a counter). `revealSince` and the `revealTarget` test use the same unit (ms).
   - `main.js` owns `revealApplied` (the last seq handled) and `revealSince`; it passes the record to `tree.applyReveal(rev)` only when `seq > revealApplied`, then updates `revealApplied`. The tree keeps no seq of its own.
   - If the reveal fires while the panel is hidden or another child is selected, nothing is lost: the panel copy is kept alive, so the mode flips and the panel shows Files when next selected.
   - The panel records `revealSince = Date.now()` in `init`.
   - In `render`, a `files-tabs.reveal` for this space whose `seq` is above both `revealSince` and the last seq applied sets `this.mode = "files"` and saves it. It does not call `notify` from `render`. The tree then applies the reveal in the same render.
   - The `revealSince` guard stops a stale reveal kept in `shared.json` from flipping the mode at startup.
   - Fallback if manual step 5 shows the same render does not draw Files: set the mode and call `cx.notify()` so Files draws one frame later. Manual step 5 is a gate that must pass before the PR.
   - dg-file-picker selects the `changes` stack child instead of `files`.
9. **Layout: one panel.**
   - The `files` child is removed from `panel-body` and `active` becomes `"changes"`.
   - The edit is made in `setup/main-folders.json`, then `tools/sync-layout.sh` makes the `dg-workbench-layout` copy.
   - The live dotfiles layout is updated by hand (manual step 0), because editing it would switch the person's running Herdr mid-plan.
10. **dg-tabs: one panel button.**
    - `files` in `workspace.panels` (and in a space's stored panel) maps to `changes`, with duplicates removed, and the `Files` panel button is dropped.
    - The `Changes` button opens the unified panel in its remembered mode.
    - See Open questions for keeping two buttons.
11. **dg-files stays a standalone mod, code frozen.**
    - It still hosts the icons, the tab context-menu popup used by dg-tabs and `folder.svg`, and anyone can still mount it in their own layout.
    - Its README and RECIPE say the workbench layout now shows the tree through dg-changes' Files tab, and that a tree fix should go to both `dg-files/mods/dg-files/main.js` and `dg-changes/mods/dg-changes/files-tree.js`.
12. **Attribution.**
    - `NOTICE` adds a paragraph: dg-changes' Files tab (`files-tree.js`, `files-model.js`, and the copies `ignore.js`, `icon-for.js`, `icon-map.js`) carries code from dg-files, itself a modified copy of Herdr's `files` mod (Apache-2.0); the icons stay in dg-files (MIT, material-extensions).
    - dg-changes README and RECIPE ("Differences from upstream") say the same. The `dg-changes <- changes` and `dg-files <- files` lines stay. `forks.json` is unchanged (`[ACK]`: when upstream `files` changes, `check-forks.sh` flags only dg-files; the dg-files RECIPE note in design 11 says to merge into both).

## Alternatives considered

- **Import dg-files' tree from dg-changes.** Rejected: mods cannot import each other. Each one is a separate symlink under `~/.config/herdr-app/mods`, and the repo's precedent is identical copies (`repos.js`, `icon-for.js`).
- **Move all of dg-files (code and 1128 icons) into dg-changes and delete dg-files.** Rejected for size and breakage:
  - dg-tabs opens `dg-files` popups (l.365); dg-tabs and dg-spaces load `mods/dg-files/icons/`; dg-file-picker loads `mods/dg-files/folder.svg`.
  - That means four more mods, `forks.json`/`check-forks.sh` (one upstream per fork) and the demo tools all change, and existing installs end up with a dangling `dg-files` link.
- **Mount dg-changes twice (the `files` child with `props: {mode: "files"}`).** Rejected:
  - Both copies would run the full Changes refresh. That is discovery, 3× `rev-parse`, `rev-list`, 2× `numstat` per repo every 10 s, plus auto-fetch, so the git load doubles.
  - The commit inputs and modes would split between the two copies, and the person would still have two panels, not one.
- **Keep dg-files mounted and add cross-panel chips that switch stack children.** Rejected: the branch bar needs dg-changes' repo data and actions (branch, ahead/behind, PR chip, Fetch/Pull/Push, branch picker). dg-files would need its own copy of all of that, and the two headers would have to stay in sync.
- **Keep both dg-tabs buttons, using a shared mode-request key.** Deferred (Open question 1): it adds a new cross-mod contract for a cosmetic gain.

## Non-goals

- No change to dg-files code or tests, no retiring of dg-files, no change to its icons.
- No tree inside multi-repo blocks, no new settings, no keyboard keys.
- No changes to dg-file-view, dg-spaces, dg-settings, dg-project-search, dg-skills, `tools/` (crop, slides, and demo apart from `shoot.sh`), `forks.json` or `install.sh`.
- No regenerated `preview.png` by an agent (manual step).
- No edit to the dotfiles repo by an agent.

## Risks

- **Duplicate tree code drifts** (`dg-files/main.js` vs `files-tree.js`). Mitigations: the identical-copy test for `ignore.js`/`icon-for.js`/`icon-map.js`, and a sync note in both RECIPEs (design 11).
- **Mode switch during render.**
  - Setting `this.mode` in `render` without `cx.notify()` relies on the same render then drawing Files `[UNVERIFIED]`: T2b implements it so the reveal check runs before the mode branch; checked by manual step 5.
  - A stale reveal is filtered out by `revealSince` (unit-tested in T1 through `revealTarget`).
- **Header crowding.**
  - At 280 px the folder name may shrink to a few characters or vanish next to the three chips, the count chip and the totals `[ACK]`, checked by manual step 2.
  - If it does not fit, the fallback is to hide the count chip in Files mode. That is a follow-up, not part of this plan.
- **Saved layout state.**
  - `layouts/.state/` may remember `panel-body` child `files`, which no longer exists. The guess is that Herdr falls back to `active` `[UNVERIFIED]`, checked by manual step 1 (`herdr-app status` shows no layout error and the panel opens).
  - dg-tabs' per-space stored panel `"files"` is mapped to `"changes"` (design 10).
- **Hidden dependency.** The Files tab draws icons from `mods/dg-files/`. Without dg-files installed the images are missing, as they already are today in dg-tabs and dg-spaces. The dg-changes README Requirements section says so.
- **Before manual step 0.** The live layout still mounts dg-files and dg-changes side by side. Both work, and the tree simply shows twice.
- **Extra work.** The tree timer is gated to Files mode, so Changes and History do not run the tree refresh; in Files mode the Changes refresh and the tree listing both run. That this costs no more than today (both panels' copies poll even when hidden) is not measured.

## Task Table

Tiers: Claude Code (cheap = Haiku, mid = Sonnet, strong = Opus). All paths are repo-relative. Every check runs from the repo root.

| # | task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|---|
| T1 | Pure model + copies. `files-model.js`: `MODES`, `parseMode`, `marksFrom(stdout, top, limit)` (dg-files l.293-296) parses the output of `git --no-optional-locks -c core.fsmonitor=false status --porcelain=v1 -z --no-renames --untracked-files=all` into `{"<top>/<relPath>": "A"|"M"|"D"|"U"}` and stops at `limit` entries; `sortEntries(entries)` (l.227 sort) takes `[{name, dir}]` and returns a new array, folders first then `localeCompare` by name; `accordionClose(folders, path)` (l.346-353) takes a `Set` of open folder paths and returns an array of paths to close; `revealTarget(rev, {spaceId, root, lastSeq, since})` → `{dir, seq}` or null (l.426-440 plus the `since` guard), where `dir` is relative with `/` separators; `repoFor(repos, cwd)` takes dg-changes' repo objects and returns the repo object with the longest path-prefix `root` of `cwd`, or null; `folderName(path)`. Byte-identical copies of dg-files' `ignore.js`, `icon-for.js`, `icon-map.js`. Tests. | med | mid | Create `dg-changes/mods/dg-changes/files-model.js`; Create `dg-changes/mods/dg-changes/ignore.js`; Create `dg-changes/mods/dg-changes/icon-for.js`; Create `dg-changes/mods/dg-changes/icon-map.js`; Create `dg-changes/tests/files-model.test.mjs`; Create `dg-changes/tests/files-copies.test.js` | – | 1 | `bun test dg-changes/tests` exits 0 with 0 fail, and `cmp dg-changes/mods/dg-changes/icon-map.js dg-files/mods/dg-files/icon-map.js` exits 0 |
| T2a | Files tree. `files-tree.js` `FileTree` (ported tree, injected helpers, `body(t, cx)`, settings seed), per the interface in design 2. Header comment credits dg-files / Herdr `files`. | high | strong | Create `dg-changes/mods/dg-changes/files-tree.js` | T1 | 2 | `herdr-app check dg-changes/mods/dg-changes 2>&1 \| grep -q "check passed" && bun test dg-changes/tests` exits 0 |
| T2b | Wire Files mode in `main.js` (design 1-8): 3 chips and `parseMode`, timer gating, the `tree` created in the panel `init` only, the reveal → mode switch before the mode branch, Files body = `branchBar(repoFor(...))` + `tree.body`, the folder name in the header in all modes, `isDir` in the context menu. Needs `appHome` and `readTextFile` imported for `loadSettingsSeed`. | high | strong | Modify `dg-changes/mods/dg-changes/main.js` | T2a | 2 (after T2a) | `herdr-app check dg-changes/mods/dg-changes 2>&1 \| grep -q "check passed" && bun test dg-changes/tests dg-files/tests && grep -q 'changes-mode-files' dg-changes/mods/dg-changes/main.js` exits 0 |
| T3 | dg-tabs: in `dg-tabs/mods/dg-tabs/main.js` map `files` → `changes` in `basePanels` (l.387-389, dedupe) and in `syncPanel` (l.237-261) before comparing the stored value with `body.active`; leave `enabled` unchanged; delete `panelButton("files", "Files", "mods/files/file.svg")` (l.463) and any now-unused reference to that icon; update the docs: README/RECIPE panel list becomes "Changes (with its Files / Changes / History modes)", the `panel-body` children list loses `files`, and the "Settings read from" wording no longer names a Files panel. | low | cheap | Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `dg-tabs/README.md`; Modify `dg-tabs/RECIPE.md` | T2b | 3 | `herdr-app check dg-tabs/mods/dg-tabs 2>&1 \| grep -q "check passed" && ! grep -qF 'panelButton("files"' dg-tabs/mods/dg-tabs/main.js` exits 0 |
| T4 | dg-file-picker: Shift+Enter reveal selects `child: "changes"`; docs say the folder is revealed in dg-changes' Files tab. | low | cheap | Modify `dg-file-picker/mods/dg-file-picker/main.js`; Modify `dg-file-picker/README.md`; Modify `dg-file-picker/RECIPE.md` | T2b | 3 | `herdr-app check dg-file-picker/mods/dg-file-picker 2>&1 \| grep -q "check passed" && ! grep -rqE 'child: ?"files"' dg-file-picker` exits 0 |
| T5 | Layout: in `setup/main-folders.json` remove the `files` child of `panel-body` and set `active: "changes"`; run `tools/sync-layout.sh`; update the dg-workbench-layout README (step 3 button list, Panels) and RECIPE (panel stack list, the mods list keeps `dg-files` "for icons and the tab menu", Done when). | low | cheap | Modify `setup/main-folders.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Modify `dg-workbench-layout/keys.json` (regenerated by `tools/sync-layout.sh`, expected no diff); Modify `dg-workbench-layout/README.md`; Modify `dg-workbench-layout/RECIPE.md`; Modify `tools/demo/shoot.sh` (l.44 `panel files` → `panel changes`; the `dg-files` shot goes to `panel changes` too) | T2b | 3 | the layout script in Verification 5, run exactly as written there (a heredoc to `python3 -I -`), prints `ok`, and `cmp setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json` exits 0 |
| T6 | Docs and attribution. dg-changes README (intro, Usage: a "Files tab" item, folder name, reveal, Requirements: `dg-files` for icons) and RECIPE (What you see, How it behaves, Built from: the new files, the `files-tabs.*` keys, the settings seed file, `sh`/`powershell` listing; Differences from upstream; Watch out: sync with dg-files; Done when). dg-files README and RECIPE (workbench note, still hosts icons and popup, sync note). Root README (table rows for dg-files and dg-changes, the "Files and the file viewer" and "Git" paragraphs). NOTICE paragraph (design 12). | med | cheap | Modify `dg-changes/README.md`; Modify `dg-changes/RECIPE.md`; Modify `dg-files/README.md`; Modify `dg-files/RECIPE.md`; Modify `README.md`; Modify `NOTICE` | T2b | 3 | `grep -qF 'files-tree.js' NOTICE && grep -qF 'Files tab' dg-changes/README.md && grep -qF 'dg-changes' dg-files/README.md && grep -qF 'files-tree.js' dg-files/RECIPE.md` exits 0 |
| T7 | Verify (read-only): run every task's check and every Verification command, report pass/fail with evidence per line, and report each failure with the id of the task whose `owns` contains the failing file; the orchestrating session re-runs that task's worker. | low | cheap | – (read-only) | T1-T6 | 4 | every line of Verification passes |

Effort notes:
- T2a and T2b are `high`/`strong` (T2 was split: tree module, then wiring). They have the most moving parts: render-time mode switch, timer gating, two watch loops in one copy, copied async refresh logic. It cannot be exercised live by an agent, so only review and `herdr-app check` catch mistakes.
- T1 is `med`: it is pure and fully testable.
- T3-T5 are a few lines each.

## Tests

- **T1** `dg-changes/tests/files-model.test.mjs` (`bun test`):
  - `parseMode`: `"files"`/`"changes"`/`"history"` round-trip; `null`, `"x"` → `"changes"`.
  - `marksFrom`:
    - `?? a`, `A  b`, `UU c`, ` D d`, ` M e` → `A`/`A`/`U`/`D`/`M` under `<top>/…`.
    - Edge: empty stdout → `{}`; the limit caps the number of entries.
  - `sortEntries`: folders before files, then name. Edge: same name file and folder.
  - `accordionClose`:
    - Opening `a/b` closes `c` and `c/d` but keeps `a` and `a/b/x`.
    - Edge: empty set → `[]`.
  - `revealTarget`:
    - Same space, same root → `{dir, seq}`; a root above this root → a relative dir.
    - Edge: another space → null; a root outside → null; `seq <= lastSeq` → null; `seq <= since` → null.
  - `repoFor`:
    - Returns the repo object for root `/w/a` when cwd is `/w/a/src`; the longest match wins between roots `/w` and `/w/a`.
    - Edge: cwd `/w/ab` is not matched by root `/w/a`; no match → null.
  - `folderName`: `/x/proj` → `proj`; `/x/proj/` → `proj`; `C:\x\proj` → `proj`. Edge: `undefined` → `""`.
- **T1** `dg-changes/tests/files-copies.test.js`:
  - `ignore.js`, `icon-for.js` and `icon-map.js` in dg-changes equal dg-files' byte for byte (the same pattern as `test_herdr_repos.test.js`): from `dg-changes/tests/`, read `../../dg-files/mods/dg-files/<file>` and compare with `../mods/dg-changes/<file>`.
  - Plus one `hiddenBy(undefined)("node_modules") === true` smoke test on the dg-changes copy.
- **T2a, T2b**: n/a: runtime UI wiring, covered by `herdr-app check` and the manual live checks.
  - T2b runs `bun test dg-changes/tests dg-files/tests` (all existing 54 plus T1's) and `herdr-app check`.
  - The runtime wiring (`FileTree`, `main.js`) is UI code with herdr imports, so it has no unit tests. Its pure decisions are in `files-model.js` and are covered above.
- **T3**: n/a. The change is a two-line mapping inside a View with herdr imports; dg-tabs has no test harness. It is covered by `herdr-app check` and manual steps 2 and 10.
- **T4**: n/a. It changes one string literal; covered by the check and manual step 5.
- **T5**: n/a for unit tests. Verification 5 is the structural JSON assertion.
- **T6**: n/a (docs). The check greps for the required statements.

## Verification

Prerequisites: `command -v bun herdr-app python3 cmp` all succeed; `herdr-app` is the Herdr CLI on PATH (see `~/.config/herdr-app/AGENTS.md`); manual checks need the mods symlinked into `~/.config/herdr-app/mods` by `./install.sh`.

All commands run from the repo root.

| # | command | expected | owner on failure |
|---|---|---|---|
| 1 | `bun test dg-changes/tests dg-files/tests` | 0 fail, more than 54 pass | T1 (model/copies), T2a, T2b |
| 2 | `for m in dg-changes dg-files dg-tabs dg-file-picker; do herdr-app check $m/mods/$m 2>&1 \| grep -q "check passed" \|\| { echo "FAIL $m"; exit 1; }; done` | exit 0 | T2a / T2b / T3 / T4 by mod |
| 3 | `git diff --quiet main -- dg-files/mods dg-files/tests` | exit 0 (dg-files code untouched) | whoever touched it |
| 4 | `cmp setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json` | exit 0 | T5 |
| 5 | layout script below | prints `ok` | T5 |
| 6 | `! grep -rnE --exclude-dir=.git --exclude-dir=docs 'child: ?"files"\|--child "?files\|panel files' .` | exit 0 (nothing selects the removed child) | T4 |
| 7 | `{ git diff --name-only main; git ls-files --others --exclude-standard; } \| grep -vE '^(dg-changes/\|dg-tabs/\|dg-file-picker/\|dg-files/README.md\|dg-files/RECIPE.md\|dg-workbench-layout/\|setup/main-folders.json\|tools/demo/shoot.sh\|README.md\|NOTICE\|docs/tasks/)'` | no output | the task whose owns were exceeded |
| 8 | `! grep -rqF 'mod: "dg-files"' dg-changes/mods/dg-changes` | exit 0 (the tree menu opens dg-changes' own popup, design 7) | T2b |

In the tables, `\|` is the Markdown escape for `|`: type a plain `|` when running the command.

Layout script (Verification 5):

```sh
python3 -I - <<'PY'

import json
def find(n):
    if isinstance(n, dict):
        if n.get("id") == "panel-body": return n
        n = list(n.values())
    if isinstance(n, list):
        for v in n:
            r = find(v)
            if r: return r
for f in ("setup/main-folders.json", "dg-workbench-layout/layouts/dg-workbench-layout.json"):
    d = json.load(open(f)); b = find(d)
    assert b is not None, "FAIL: no panel-body in " + f
    ids = [c["id"] for c in b["children"]]
    assert b["active"] == "changes" and "files" not in ids and "changes" in ids, f
    assert "\"dg-files\"" not in json.dumps(d), f
print("ok")
PY
```

**UI changes are validated by build/tests only, NOT tested live.** Manual live checks for the person, after the branch is checked out (the mods are symlinked to this working tree) and Herdr reloads:

0. Copy the layout live: `cp setup/main-folders.json ~/src/dotfiles/herdr-app/layouts/main-folders.json` (the two are identical today apart from this change). Commit it in dotfiles when happy.
1. `herdr-app status` shows no layout error. The panel opens on Changes even if `layouts/.state` remembered `files`.
2. The tab bar has no `Files` button; `Changes` toggles the panel. The header shows `Files | Changes | History` and the folder's base name in all three modes, at 368 px and after dragging the panel to 280 px (the name may truncate but the chips must not overlap).
3. Files tab:
   - The branch bar shows the branch, the PR chip if any, and Fetch/Pull/Push, which work.
   - The tree loads, folders first.
   - Click a file → preview tab; click another → the same tab is retargeted; double click → pinned.
   - Right click on a file → Open with… / Copy relative path / Copy full path. On a folder → no Open with….
   - `A`/`M`/`D`/`U` marks show.
   - Accordion closes sibling folders.
   - Switching to a file tab expands and highlights its row (followActive).
   - In Settings → Files, turn off Material icons → plain icons; turn off the ignore toggle → `node_modules` appears.
4. Pick History, reload Herdr: the panel comes back on History. Pick Files, reload: it comes back on Files.
5. Press Ctrl+P, type a folder, press Shift+Enter while the panel shows Changes or History: the panel switches to Files, and the folder is expanded and highlighted. Restart Herdr: the panel does not jump to Files by itself.
6. In a folder that holds several repos:
   - With the focused terminal inside one repo, Files shows that repo's branch bar.
   - With the focused terminal in the parent folder, Files shows no branch bar. Changes still shows the repo blocks.
7. Switch space or pane: the tree re-roots, and the folder name changes in every mode.
8. The Changes and History tabs behave as before: stage, unstage, discard, commit, the branch picker, history clicks.
9. Right click on a file tab in the tab bar: the dg-files popup with "Tab options…" still opens.
10. A space whose Files panel was open before the change: switching to it shows the panel on Changes, or hides the panel, with no error toast.

Manual (agent cannot do): regenerate `dg-changes/preview.png` to show the three chips (for example `tools/demo/shoot.sh dg-changes`; the `dg-files` shot now opens the Changes panel, so its Files-tab shot needs the Files chip clicked by hand), and `dg-workbench-layout/preview.png` if the tab-bar buttons are visible in it. `dg-files/preview.png` stays.

## Todo

- [x] Branch `feat/unify-files-changes` created off `main` (done by the orchestrating session before T1)
- [x] T1 files-model.js, copies, tests
- [x] T2a files-tree.js
- [x] T2b main.js wiring
- [x] T2c default Files
- [x] T3 dg-tabs single panel button
- [x] T3b Explorer button
- [x] T4 dg-file-picker reveal target
- [x] T5 layout (setup + dg-workbench-layout) and its docs
- [x] T6 READMEs, RECIPEs, NOTICE
- [x] T7 verify (all Verification lines pass)
- [ ] Manual step 0: live layout copied to dotfiles
- [ ] Manual live checks 1-10 done by the person
- [ ] Manual: preview.png regenerated (dg-changes, maybe dg-workbench-layout)

## Rollback

- Code: revert the branch's commits (or do not merge). dg-files is unchanged, so restoring the layout brings the old Files panel back as it was.
- Live layout: `git -C ~/src/dotfiles checkout herdr-app/layouts/main-folders.json` (or copy `main`'s `setup/main-folders.json` back).
- State left behind is harmless:
  - `localStorage` `dg-changes.mode = "files"` is read as `"changes"` by the old code (`dg-changes/mods/dg-changes/main.js` l.13 on `main`).
  - dg-tabs' stored per-space panel `"changes"` is valid in the old code.
  - `files-tabs.settings` is unchanged.

## Open questions

1. **Decided:** the user chose one dg-tabs button, renamed "Explorer" with a folder icon (panel id stays `changes`, mod folder stays dg-changes). The two-button option was not taken.
2. **Decided:** the panel opens on Files by default (a remembered mode wins).
3. dg-files stays standalone with its code frozen (this plan). Should its own panel be retired later, leaving only the icons and the tab popup? **Still open.**
4. **Decided** together with questions 1-2: open on Files by default, one Explorer button. The tasks text (Design 1, T1 test, T3) was written for the old default `changes` and is superseded by the As built section.

## As built (deviations)

a. **T2 split into T2a and T2b.** T2b is ordered after T2a (group 3 in practice). A review fix after T2a: `applyReveal(rev, root = rev?.root)` stores {dir, seq, root, key} and drops a reveal stored for another key/root. `joinPath` is exported from files-model.js.

b. **Header order** (decided by the user): chips, then the folder name right after them (12px, dim, truncates first), a flex_1 spacer, then the `N files` chip next to the +N/-N totals. The Collapse/Expand-all button sits before the spacer. This replaces Design 6's right-aligned name and the manual step 2 text.

c. **Button renamed Explorer** with `mods/dg-files/folder.svg` (T3b), and the default mode is Files (T2c). `parseMode` maps null and other values to "files"; the readMode catch returns "files". Design 1, the T1 test text and the Open questions were written for the old default `changes`.

d. **tools/demo/shoot.sh:** the `dg-files` shot now opens `panel changes`. `tools/demo/setup.sh:114` still seeds workspace.panels ["files","changes"]. It works through the dg-tabs mapping, so it was left untouched.

e. **Round-2 plan-review findings** were left to the gate and handled at execution: T2b ordered after T2a (group 3 in practice); the `dg-tabs` mod mapping comes before `enabled.includes`; `mods/files/file.svg` is kept because dg-tabs still uses it at l.318 and dg-settings does too.

f. **Still [UNVERIFIED]:** the render-time mode switch without notify (manual step 5) and the Herdr fallback for a saved `files` child (manual step 1).

g. **dg-changes README install-by-hand** also installs dg-files (for the icons).
