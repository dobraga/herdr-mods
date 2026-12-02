# Plan: dg-project-search (Ctrl+Shift+F search across project files)

Status: implemented on branch feat/project-search (uncommitted, base e874270); verified by T8: all task checks and Verification 1-8 pass (bun test */tests/ = 320 pass, 0 fail; herdr-app check passes for dg-project-search, dg-file-view, dg-files, dg-settings, dg-file-picker); T7 skipped (optional, not asked); validated by build/tests only, NOT tested live; live checks 1-9 pending for the person; dotfiles herdr-app/keys.json edited but not committed.

## Request

The person asked for:
1. "create a ctrl+shift+f to project search like ctrl+f but in all files in the project"
2. "use rg first in all"
3. "ctrl+shift+f in terminal open traditional search, it should open with ctrl+f, because ctrl+shift+f open search in all files in the project"
4. "in settings>files>quick opens ignore we should ignore all this folders in both search and on files preview, I want to add a toogle for this last setup"

## Prerequisites and glossary

Prerequisites: `rg` 15+, `git`, `bun`, `jq`, `herdr-app` on PATH, Herdr restarted before live checks. The worker for group A creates branch `feat/project-search` off `main` first (part of T1's job).

`herdr-app` is the Herdr CLI on PATH. `herdr-app check <mod dir>` validates one mod folder (its `mod.json` and that `main.js` type-checks and imports against `gpui-kit`/`herdr`); exit 0 = valid. It only works on a folder that has a `mod.json`.

Glossary:
- mod and `mod.json`: a Herdr extension folder and its manifest.
- space: a Herdr workspace tied to a folder.
- pane, tab: parts of a space's layout.
- slot: an entry of `shared("file-view.slots")` that tells one dg-file-view tab which file to show.
- preview tab vs pinned tab: a preview tab is reused for the next file opened; a pinned tab stays.
- popup: the overlay window a mod opens (`mod.json` `place: "none"`).
- Quick Open: dg-file-picker, Ctrl+P.
- Files panel: the dg-files tree.
- `on`: the remote machine a command runs on, or local.
- `shared`/`setShared`/`run`/`exec`/`props`: functions from the `herdr` module, documented in `~/.config/herdr-app/AGENTS.md` (`exec` l.1237-1240).
- `cx.timer.after`, `scroll_to_item`, `set_selected_range`, `InputState.set_value`: gpui-kit, see `~/.config/herdr-app/gpui-kit.d.ts`.
- "finding N": numbered item under Research findings.
- `[UNVERIFIED]`: claim with no evidence yet, with the check that settles it.
- `[ACK]`: accepted risk with a scheduled empirical test.
- Art paths are under `~/.config/herdr-app/`.

## Research findings

Evidence gathered on 2026-12-02 on this machine (ripgrep 15.1.0, git 2.43.0, bun, `herdr-app`). "AGENTS.md" below always means `~/.config/herdr-app/AGENTS.md`; `gpui-kit.d.ts` and `herdr.d.ts` are in `~/.config/herdr-app/`.

1. **Model mod: dg-file-picker** (`dg-file-picker/mods/dg-file-picker/main.js`, 933 lines). Reused as is (copied, not imported):
   - `location()` l.31-41: folder = focused pane cwd, else focused terminal cwd, else a pane cwd of the active space, else the space folder; `on` = remote machine of the focused terminal or the space.
   - `openFileTab()` l.43-96: prunes dead slots in `shared("file-view.slots")`, reuses a live slot with the same `root/path/kind/on` (select tab, l.65-78), else retargets the space's preview slot (l.80-89), else `run("tab.new", {mod: "dg-file-view", props: {slotId, ...entry, beforeTabs}})` (l.91-95). For a reused slot it only calls `setShared` when something changed (l.75).
   - Re-root to the space cwd so the Files tab recognises the file (l.688-697); folder resolution `git rev-parse --show-toplevel` (l.225).
   - `ignoreFilter()` l.10-24 reads `shared("files-tabs.settings")?.quickOpenIgnore`, default list l.8; names match any path segment, `*.ext` globs match a segment.
   - `checking()` early return before any `exec` (l.434). Overlay `mod.json`: `place: "none"`, top popup 640 wide, 0.8 tall, offset 40.
   - Docs format: `dg-file-picker/README.md` (Quick start, Install, Usage, Requirements) and `RECIPE.md` (What you see, How it behaves, Built from, Watch out, Done when).
2. **dg-file-view cannot scroll its Editor from code**, but its find bar can:
   - `EditorState` (`gpui-kit.d.ts` l.21573-21596) has `value`, `set_value`, `selected_range`, `set_selected_range`, `replace`, `focus`, `blur`, `set_soft_wrap`, `release`; no scroll method.
   - `dg-file-view/mods/dg-file-view/main.js` l.2051-2053 (comment): "The Editor cannot be scrolled from code, restarts at the top when it comes back and only scrolls the minimum to show its cursor."
   - While the in-file find is open with a query, the view draws the lines itself in a virtual list (`renderCodeSearchView`, l.2094-2145, chosen at l.3287) and scrolls it with `this.codeScroll.scroll_to_item(line, "center")` (`showFileMatch`, l.2032).
   - `recomputeFileMatches(cx, {jump: true})` starts at "the first match from the cursor on" (l.2013-2019, uses `this.code.selected_range()`). So placing the Editor cursor at the start of line N, then setting the find query, selects the first match on or after line N and scrolls the list to it. This is the programmatic "scroll to line + prefill find" path.
   - The find is a case-insensitive literal substring search (l.1982, `toLowerCase` + `indexOf`), so the `query` handed to it must be the literal matched text, not a regex.
   - Props are read once in `init` (l.451-468 builds `initialSlot` from `props()`); afterwards the view follows `shared("file-view.slots")[slotId]` (`slot()`, l.704-712) and reloads when `slotKey` changes (l.2733-2748). `slotKey` = `kind:root:path:on:stage[:commit]` (`diff-args.js` l.23-26), so extra slot fields do not break tab reuse.
   - A tab that is already open never sees new props: a jump to an open file must travel through the slot. A preview slot retargeted by another mod (`Object.assign`, picker l.82) keeps any extra fields it had, so a stored jump must carry the `path` it belongs to and be consumed once applied.
3. **Engines** (commands run in `~/src/herdr-mods` and a scratch repo):
   - `rg -I` is `--no-filename` in ripgrep (output `6:7:const MAX_FILES…`, no path). It must NOT be passed. rg skips binary files by default in recursive search; git grep needs `-I`.
   - `rg … --null`: `path\0line:col:text`. `git grep … -z`: `path\0line\0col\0text` (both seen with `od -c`).
   - Exit codes: rg 0 = matches, 1 = none, 2 = error (look-around regex: `rg: regex parse error … look-around … is not supported`, rc=2). git grep 0 / 1 / 128 (not a repo).
   - Excludes work: `rg --glob '!node_modules'` and `git grep … -- ':(exclude,glob)**/node_modules/**'` both drop `node_modules/p/i.js` (rc=1, was rc=0 without).
   - In a scratch repo with a force-added ignored file `keep.log`: neither `rg -F x` nor `git grep --untracked -F x` returns it, so both engines skip tracked-but-ignored files the same way.
   - Measured by the user (4k-file repos): rg 8-10 ms flat; git grep 16-25 ms literal, 108-116 ms plain regex, 179-188 ms with `-E`.
   - `exec(cmd, args, {cwd, on, timeout})`, timeout default 30 s (AGENTS.md l.1237-1240); it rejects if the program cannot start; dg-files matches the text `cannot start sh: program not found` (`dg-files/mods/dg-files/main.js` l.152). exec returns the whole stdout at exit; a running search cannot be cancelled.
4. **Keys** (AGENTS.md l.533-583): sections `global`, `layout:<name>`, `terminal`, `mod:<name>`; "The more specific section wins: `layout:terminals` over `global`, `terminal` over both" (l.547-549). The person's `~/.config/herdr-app/keys.json` (a symlink to `~/src/dotfiles/herdr-app/keys.json`) has `"terminal": {"ctrl-shift-f": "terminal.search"}`, so a `global` Ctrl+Shift+F is shadowed whenever a terminal has focus. `herdr-app commands` lists both `mod.open` and `terminal.search`. Plain ctrl+letters go to the program unless bound (l.565-570). Key files flow `dotfiles:herdr-app/keys.json` → `tools/sync-setup.sh` → `setup/keys.json` → `tools/sync-layout.sh` → `dg-workbench-layout/keys.json` (all three identical today: `diff` empty).
5. **Ignore setting**: dg-settings writes `files-tabs.settings` (`dg-settings/mods/dg-settings/main.js` l.475-512: `loadFilesSettings`, `updateFilesSettings`, saved to `<appHome>/data/files-tabs/settings.json`); the field `quickOpenIgnore` is edited in the row "Quick Open ignores" (l.895-902), default list l.50. Toggles use `this.toggle(t, id, value, onClick)` rows (l.826-866). dg-files (the Files panel tree) lists a folder with `sh` (l.140-160, skips only `.git`), stores entries in `loadFolder` (l.222-229) and builds rows in `rows()` (l.366-374); its `setting(key)` treats a missing value as on (l.331-334, "Behaviour toggles from Settings → Files (default on)"). The picker reads only `quickOpenIgnore`; nothing else reads it today.
6. **rg --files vs git ls-files** (for the optional task), scratch repo with `.gitignore` = `build/`, `*.log`, a force-added `keep.log`, a deleted tracked `a.txt`, a symlink `link`, a hidden `.env`, an ignored nested repo `build/sub`:
   - `git ls-files --cached --others --exclude-standard`: `a.txt` (deleted, stale), `.env`, `.gitignore`, `keep.log`, `link`.
   - `rg --files --hidden --glob '!.git'`: `.env`, `.gitignore` only (drops the force-added file and the symlink).
   - Neither lists `build/sub`; the picker adds nested repos with its own `find` step (l.231-237).
   - On this repo (1430 files) both list identical sets and both run in under 10 ms.
7. **Conventions**: tests live in `<mod>/tests/*.test.mjs` using `node:test` + `node:assert/strict`, importing pure modules from `../mods/<mod>/x.js` (`dg-session-restore/tests/restore.test.mjs`, `dg-file-view/tests/diff-args.test.mjs` which builds a temp git repo with `execFileSync`). `bun test */tests/` today: 288 pass, 0 fail. `install.sh` finds mods by `*/mods/*/mod.json` (l.39-43), so it needs no change. `herdr-app check dg-file-picker/mods/dg-file-picker` passes. Mods do not import each other's files; shared helpers are copied (dg-tabs and dg-spaces copy `icon-for.js`).

## Scope

- Repo `herdr-mods` (`~/src/herdr-mods`), branch `feat/project-search` created off `main` before group A.
  - Create: `dg-project-search/` (mod, pure module, tests, README, RECIPE).
  - Modify: `dg-file-view` (jump to line + find prefill), `dg-files` (shared ignore list in the tree), `dg-settings` (new toggle, label), `dg-file-picker` docs/comment (label name; optional task may change its listing), `setup/keys.json` and `dg-workbench-layout/keys.json` (only through the sync scripts), `README.md` (mod table and tour line).
- Repo `dotfiles` (`~/src/dotfiles`, branch `master`, written `dotfiles:<path>`): Modify `dotfiles:herdr-app/keys.json` only. Its other uncommitted changes (`.claude/settings.json`, `herdr-app/data/files-tabs/settings.json`, untracked files) are not touched and not committed.
- Outside repos at run time: `./install.sh dg-project-search` adds the symlink `~/.config/herdr-app/mods/dg-project-search`; dg-settings writes `ignoreEverywhere` into `~/.config/herdr-app/data/files-tabs/settings.json` when toggled.
- Not touched: `install.sh`, `forks.json`, any other mod, layouts.

### Design

1. **Mod split.** `search.js` is pure (no `herdr`/`gpui-kit` imports): argument building, output parsing, grouping, highlight ranges, ignore matching. `main.js` is the popup and the I/O. Mods it depends on: `dg-file-view` (opens the result; needs T2 for the jump, older versions just open the file at the top), `dg-settings` (optional, writes the ignore list and toggle). Art from shipped mods: `mods/workspace-chrome/search.svg`, `mods/files/file.svg`.
   search.js interface (T1 implements, T5 consumes):
   - `rgArgs({query, matchCase, regex, word, ignore}) -> string[]`
   - `gitGrepArgs({query, matchCase, regex, word, ignore}) -> string[]` (`ignore` = string[] of names, or undefined for the default list; both build the argv after the program name)
   - `parseOutput(stdout, engine /* "rg"|"git" */, max = 500) -> {matches: {path, line, col, text}[], capped: boolean}` (line and col 1-based, col in bytes)
   - `groupByFile(matches) -> {path, matches[]}[]` in first-seen order
   - `highlightRanges({text, query, matchCase, regex, word, col}) -> [start, end][]` (UTF-16 offsets into `text`)
   - `ignoreMatcher(list) -> (path: string) => boolean` (true = hidden; `undefined` = default list)
   - `ignoreArgs(engine, list) -> string[]`
   Tests T1 must assert the complete flag list of Design 2 including `--max-count 100 --max-columns 300 --max-columns-preview`.
2. **Engine.** rg first, on the machine `on`, in the folder root (git toplevel if any, else cwd):
   `rg --no-config --null --line-number --column --no-heading --color never --hidden --glob '!.git' --max-count 100 --max-columns 300 --max-columns-preview [-i|-s] [-F] [-w] [--glob '!<name>' per ignore entry] -e <query>`
   (`--no-config` so `RIPGREP_CONFIG_PATH` cannot change the output format; `-e` so a query starting with `-` is not read as a flag; no `-I`, see finding 3).
   Fallback when rg cannot start (exec rejects with "program not found", or exit code 127 on a remote shell):
   `git --no-optional-locks grep --no-color -z -n --column -I --untracked [-i] [-F|-E] [-w] -e <query> -- [':(exclude,glob)**/<name>' ':(exclude,glob)**/<name>/**' per ignore entry]`.
   Outside a git repo with no rg: message "Install ripgrep (rg) to search outside a git repo". The engine found is cached per `on` for the popup's life; the header shows `rg` or `git grep`.
3. **Search loop.** Minimum query length 2. Debounce 150 ms (`cx.timer.after`), a sequence number drops stale results (like the picker's `extSeq`, l.538-544), at most one search in flight: a newer query waits for it, then only the latest runs. exec timeout 10 s. rg exit 1 / git grep exit 1 = "No matches"; rg exit 2 with no stdout = first stderr line as the error (e.g. regex parse error); exit 2 with stdout = show results plus "Some files could not be read". Results capped at 500 matches in JS; "500+ matches, refine the query" when capped.
4. **Toggles.** Three chips in the search box: `Aa` match case (off → `-i`, on → `-s`; git grep: `-i` or nothing), `.*` regex (off → `-F`; git grep `-F` / `-E`), `W` whole word (`-w`). Keys Alt+C, Alt+R, Alt+W. Default all off. Not persisted (Non-goals).
5. **Ignore list in search.** When `files-tabs.settings?.ignoreEverywhere !== false` (default on, see design 8), every `quickOpenIgnore` entry (missing → the picker's default list) is passed as excludes (design 2) and also applied to the parsed paths in JS with the picker's segment rules, so both engines agree. When off, only .gitignore rules apply (both engines' defaults).
   Ignore rule (same in picker, search.js and ignore.js): an entry is trimmed and a trailing `/` removed; an entry without `*` matches a path segment exactly; `*.ext` matches a segment ending in `.ext`; a path is hidden if any segment matches, so a hidden folder hides everything below it. Each copy carries the comment `// keep in sync with dg-file-picker/mods/dg-file-picker/main.js ignoreFilter`.
   Default list: `*.pyc, __pycache__, .venv, venv, node_modules, .git, .DS_Store, .mypy_cache, .pytest_cache, .ruff_cache`.
6. **Results.** Grouped by file in engine order: a file header row (file name, dim folder, match count) then one row per match: right-aligned line number (dim) and the line text, leading whitespace trimmed, cut to a window around the first hit, hits painted with the accent background. Highlight ranges are computed in JS: literal → `indexOf` (case per toggle, whole word checks `\w` boundaries); regex → `new RegExp(query, "g" + (case ? "" : "i"))`; an invalid JS regex (dialect gap) falls back to one range at the engine's column (bytes converted to UTF-16 with `TextEncoder`). Up/Down (and Ctrl+N/P) move over match rows only and wrap; Enter opens; Shift/Ctrl+Enter pins; click opens, double click or Shift+click pins; Enter on a header (mouse click) opens its first match; Esc closes.
   Chips copy the picker's bordered 'badge' style (picker main.js, the `open`/`preview` badges) with the `selected` background when on. Alt+C/R/W and the other keys are bound with the same key handler the picker uses for Up/Down/Enter. Error and 'Some files could not be read' lines reuse the picker's dim empty-state row (44px, dim text). Row text window: at most 160 chars, starting at most 40 chars before the first hit. The engine found is cached in a field, re-probed on next open. Opening writes slot then `setShared` once, in this order: new slot with `jump` (new tab) or existing slot with `jump` added (reused tab).
7. **Open at line.** Copy of the picker's `openFileTab` plus a jump: the slot (and so the new tab's props) gets `jump: {path, line, query, seq: Date.now()}`, where `line` is 1-based and `query` is the literal text of the row's first hit (so the case-insensitive literal find of dg-file-view finds it). Unlike the picker, a reused slot is always written (`setShared`) so the jump reaches the open tab. dg-file-view also accepts top-level `line` and `query` props (the asked interface) and turns them into the same `jump` in `init`.
   dg-file-view applies a pending jump (`jump.seq` not yet applied and `jump.path === slot.path`) once the file is loaded (`this.code` set, not loading, mode `file`): a Markdown file switches to source view (`mdPreview = false`); the Editor cursor is put at the start of the line (`set_selected_range`, line clamped to the file); with a query the find bar opens with it (`fileSearchInput.set_value`, `fileSearchQuery`, `recomputeFileMatches(cx, {jump: true})`), then `showFileMatch` runs again after 80 ms in case the list was not laid out yet; then the `jump` field is removed from that slot in `file-view.slots` (consume once, so a restart or a later retarget does not re-apply it). Without a query only the cursor is placed.
   `appliedJumpSeq` is an instance field of the view (not stored in the slot), set when a jump is first applied; the 80 ms retry only re-runs `showFileMatch` and does not call `pendingJump`. The writer builds `seq = Math.max(Date.now(), prevSeq + 1)` so two opens of the same match in one tick still differ and the second open re-applies.
8. **Shared ignore toggle.** New field `ignoreEverywhere` in `files-tabs.settings`, next to `quickOpenIgnore`. Default **on**, read as `?.ignoreEverywhere !== false`. Reasons: the request is that the list applies to search and the Files panel, the toggle is the escape hatch; dg-files already treats every missing Files toggle as on (finding 5), so a missing value behaves the same in every reader; the new search has no earlier behaviour to keep. Cost: the Files panel starts hiding `node_modules`, `.venv`, `__pycache__` and the other default names for people who never touched the setting (Risks). Quick Open ignores the toggle and always applies the list, as today. dg-settings row: "Use the ignore list in Search and Files" with the description "Also hide these names in Search in Project (Ctrl+Shift+F) and the Files panel. Quick Open always uses them." The input row's label "Quick Open ignores" is renamed to "Ignored names" with the description updated to name the three users; the stored key stays `quickOpenIgnore` (renaming it would break every reader).
9. **Files panel.** dg-files hides an entry when the toggle is on and its name matches the list (same rules as the picker: exact name or `*` glob on the name; a hidden folder hides its subtree). Filtered in `rows()` at render time, not in `loadFolder`, so a settings change applies at once without a reload; the 500/5,000 caps keep counting loaded entries. The matcher lives in a new pure `dg-files/mods/dg-files/ignore.js`.
   `ignore.js` exports `hiddenBy(settings) -> (name: string) => boolean` that tests one entry name. In `rows()` an entry whose name is hidden is skipped; since a skipped folder row is never rendered, its expanded children are not either.
10. **Keys.** In `dotfiles:herdr-app/keys.json` (then synced): `"global": {"ctrl-shift-f": "mod.open:dg-project-search"}`; in `"terminal"`: replace `"ctrl-shift-f": "terminal.search"` with `"ctrl-shift-f": "mod.open:dg-project-search"` and add `"ctrl-f": "terminal.search"`. The `terminal` entry is needed because `terminal` beats `global` (finding 4). Ctrl+F in a terminal then no longer reaches the program (Risks, Open questions).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Pure search module: `rgArgs`, `gitGrepArgs`, `parseOutput` (both NUL formats), `groupByFile`, `highlightRanges`, `ignoreMatcher`, `ignoreArgs`, cap 500 (Design 2, 3, 5, 6); first creates branch `feat/project-search` off `main` | med | mid | Create `dg-project-search/mods/dg-project-search/search.js`; Create `dg-project-search/tests/search.test.mjs` | none | A | `bun test dg-project-search/tests` exits 0 with 0 fail |
| T2 dg-file-view jump: top-level `line`/`query` props and slot `jump` {path, line, query, seq}; apply after load, consume once (Design 7); docs of the new props | high | strong | Create `dg-file-view/mods/dg-file-view/jump.js`; Create `dg-file-view/tests/jump.test.mjs`; Modify `dg-file-view/mods/dg-file-view/main.js`; Modify `dg-file-view/README.md`; Modify `dg-file-view/RECIPE.md` | none | A | `bun test dg-file-view/tests && herdr-app check dg-file-view/mods/dg-file-view` exits 0 |
| T3a dg-settings: `ignoreEverywhere` toggle (default on) loaded/saved with the Files settings, label "Ignored names" + descriptions (Design 8); update the label name where the picker docs and comment cite it (the label becomes `Ignored names` everywhere, including the picker RECIPE and the comment on main.js l.7) | low | mid | Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md`; Modify `dg-file-picker/RECIPE.md`; Modify `dg-file-picker/mods/dg-file-picker/main.js` (comment on l.7 only) | none | A | `herdr-app check dg-settings/mods/dg-settings && herdr-app check dg-file-picker/mods/dg-file-picker && rg -q 'ignoreEverywhere' dg-settings/mods/dg-settings/main.js && [ -z "$(rg -l 'Quick Open ignores' dg-settings dg-file-picker)" ]` exits 0 |
| T3b dg-files: hide ignored names in the tree when `ignoreEverywhere` is on (Design 9) | med | mid | Create `dg-files/mods/dg-files/ignore.js`; Create `dg-files/tests/ignore.test.mjs`; Modify `dg-files/mods/dg-files/main.js`; Modify `dg-files/README.md`; Modify `dg-files/RECIPE.md` | none | A | `bun test dg-files/tests && herdr-app check dg-files/mods/dg-files` exits 0 |
| T4 Keys: global + terminal Ctrl+Shift+F to `mod.open:dg-project-search`, terminal Ctrl+F to `terminal.search` (Design 10), in dotfiles, then `tools/sync-setup.sh` and `tools/sync-layout.sh` | low | cheap | Modify `dotfiles:herdr-app/keys.json`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `setup/main-folders.json` and `dg-workbench-layout/layouts/dg-workbench-layout.json` only if the sync scripts change them (they are identical to dotfiles today, so normally no diff) | T5 | C | `jq -e '.global["ctrl-shift-f"]=="mod.open:dg-project-search" and .terminal["ctrl-shift-f"]=="mod.open:dg-project-search" and .terminal["ctrl-f"]=="terminal.search"' ~/src/dotfiles/herdr-app/keys.json setup/keys.json dg-workbench-layout/keys.json` prints `true` three times and exits 0 |
| T5 dg-project-search popup: `mod.json` (top popup, width 760, height 0.8, offset 40, title "Search in Project"), `main.js` (location, engine pick, search loop, toggles, grouped list, open with jump; Design 1-7) | high | mid | Create `dg-project-search/mods/dg-project-search/mod.json`; Create `dg-project-search/mods/dg-project-search/main.js` | T1 | B | `herdr-app check dg-project-search/mods/dg-project-search && bun test dg-project-search/tests` exits 0 |
| T6 Docs: new README (Quick start, Install with the keys.json block incl. the `terminal` section and the Ctrl+F note, Usage, Requirements) and RECIPE (What you see, How it behaves, Built from, Watch out, Done when); repo README table row + Files tour sentence | low | mid | Create `dg-project-search/README.md`; Create `dg-project-search/RECIPE.md`; Modify `README.md` | T2, T3a, T3b, T4, T5 | D | `test -f dg-project-search/README.md && test -f dg-project-search/RECIPE.md && rg -q 'dg-project-search/README.md' README.md && rg -q '"ctrl-shift-f": "mod.open:dg-project-search"' dg-project-search/README.md && rg -q '"ctrl-f": "terminal.search"' dg-project-search/README.md && rg -q 'dg-file-view' dg-project-search/RECIPE.md` exits 0 |
| T7 OPTIONAL (optional, only if asked): evaluate rg-first listing in dg-file-picker (rg `--files` first, git ls-files fallback). Run the comparison (Tests) on 3 repos plus the scratch edge repo. Switch only if the sets match, nested repos, the ignore list and the 10000 cap behave the same; otherwise keep git first and record the result under "Watch out" in the picker RECIPE (expected outcome per finding 6: keep); the RECIPE must contain the literal text `rg --files` for either outcome | med | mid | Modify `dg-file-picker/mods/dg-file-picker/main.js`; Modify `dg-file-picker/RECIPE.md`; Modify `dg-file-picker/README.md` | T3a | C | `herdr-app check dg-file-picker/mods/dg-file-picker && rg -q 'rg --files' dg-file-picker/RECIPE.md` exits 0 |
| T8 Verify (read-only): run every check above and every command in Verification; report pass/fail with output per line; send failures to the owning task | low | cheap | none (read-only) | T1, T2, T3a, T3b, T4, T5, T6, T7 (if run) | E | every check and Verification command passes as stated |

Groups: A = T1, T2, T3a, T3b. B = T5. C = T4, T7 (disjoint owns; T4 runs last-but-docs so the shipped key never names a missing mod; T7 skipped unless asked). D = T6. E = T8. `herdr-app check` runs only on mods that have a `mod.json`; `dg-project-search` is checked from group B on. After each group `bun test */tests/` and `herdr-app check` of every touched mod pass: group A adds a folder without `mod.json` (ignored by `install.sh` l.39-43) and backward-compatible changes; group B makes the new mod complete.

## Tests

- **T1** `dg-project-search/tests/search.test.mjs`:
  - Happy: `rgArgs({query: "foo"})` has `--no-config --null --line-number --column --no-heading --hidden --glob !.git -i -F -e foo`; case on gives `-s`, regex on drops `-F`, word adds `-w`. `gitGrepArgs` mirrors it with `-z -I --untracked -i -F -e foo` and `-E` in regex mode.
  - Edge: no `-I` in rg args; query `-foo` stays after `-e`; ignore list `["node_modules", "*.pyc", "build/"]` gives `--glob !node_modules --glob !*.pyc --glob !build` and the two `:(exclude,glob)` pathspecs per name after `--`; empty ignore list adds nothing.
  - Parse: rg `a/b.js\x006:7:text\n` and git `a/b.js\x006\x007\x00text\n` give the same `{path, line: 6, col: 7, text}`; a path with `:` parses; a text with `:` keeps it; CRLF text loses the `\r`; a last line without `\n` parses; a leading `./` is stripped; 600 matches are capped to 500 with `capped: true`.
  - Group: matches of 3 files keep engine order and per-file counts.
  - Highlight: literal case-insensitive finds every hit; case on skips `Foo` for `foo`; whole word skips `foobar`; regex `fo+` finds `fooo`; invalid JS regex `(?<!` falls back to the engine column; a line with `é` before the hit converts the byte column to the right UTF-16 index.
  - Ignore: `ignoreMatcher(undefined)` uses the default list (hides `x/node_modules/y.js`, `a.pyc`), `[]` hides nothing, names match any segment, `*.ext` matches only the segment.
  - Integration: temp git repo (as `dg-file-view/tests/diff-args.test.mjs`) with `src/a.js` and `node_modules/p/i.js`: running `git` with `gitGrepArgs` + ignore list returns only `src/a.js`; the same with `rg` when `rg` is on PATH (test skipped otherwise); a no-match query exits 1 and parses to `[]`.
- **T2** `dg-file-view/tests/jump.test.mjs` (pure helpers in `jump.js`):
  - Happy: `jumpFromProps({path: "a.js", line: 12, query: "x"})` gives `{path: "a.js", line: 12, query: "x", seq}`; `pendingJump(slot, appliedSeq)` returns the jump for a new seq; `lineStart(lines, 3)` is the UTF-16 offset of line 3.
  - Edge: same seq → null; `jump.path` different from `slot.path` → null (retargeted preview); `line` 0, negative or missing → offset 0; `line` past the end → start of the last line; CRLF lines count the `\r`; `consumeJump(slots, id)` removes `jump` from that slot only and returns the same object when there is none.
  - Run existing `bun test dg-file-view/tests` (diff tests) unchanged.
- **T3a** n/a: the change is UI in `dg-settings/mods/dg-settings/main.js`, which imports `herdr` and has no unit seam; covered by `herdr-app check` and live steps 8-9. Existing `bun test dg-settings/tests` must still pass.
- **T3b** `dg-files/tests/ignore.test.mjs`:
  - Happy: `hiddenBy({ignoreEverywhere: true, quickOpenIgnore: ["node_modules", "*.pyc"]})` hides `node_modules` and `a.pyc`, keeps `src`.
  - Edge: `ignoreEverywhere: false` hides nothing; settings `undefined` → toggle on with the default list; `quickOpenIgnore` not an array → default list; `[]` → nothing hidden; `"build/"` matches `build`; `".git"` still hidden.
- **T4** n/a: config only; the check validates the three files, Verification diffs them, live step 1-3 presses the keys.
- **T5** n/a: UI in `main.js` (imports `herdr`, `gpui-kit`); its logic sits in T1's module. Covered by `herdr-app check`, T1's tests and live steps 1-7.
- **T6** n/a: documentation.
- **T7** Comparison, recorded in the RECIPE:
  - Happy: `diff <(git ls-files --cached --others --exclude-standard | sort) <(rg --files --hidden --glob '!.git' | sort)` in `~/src/herdr-mods` and two other repos under `~/src` (one with ~4k files).
  - Edge: the scratch repo of finding 6 (force-added ignored file, symlink, deleted tracked file, ignored nested repo); also a repo above 10000 files to see which files the cap keeps (rg order is not sorted unless `--sort path`).

## Verification

Run from `~/src/herdr-mods` on branch `feat/project-search`.

1. `bun test */tests/` → 0 fail (baseline 288 pass; new tests add to it).
2. `for m in dg-project-search dg-file-view dg-files dg-settings dg-file-picker; do herdr-app check $m/mods/$m || exit 1; done` → exit 0.
3. `ls */mods/*/mod.json | grep -c '^dg-project-search/'` → `1` (install.sh will pick the mod up unchanged).
4. `jq empty ~/src/dotfiles/herdr-app/keys.json setup/keys.json dg-workbench-layout/keys.json` → exit 0.
5. `diff ~/src/dotfiles/herdr-app/keys.json setup/keys.json && diff <(sed 's/"layout:main-folders"/"layout:dg-workbench-layout"/' setup/keys.json) dg-workbench-layout/keys.json` → no output, exit 0. (`tools/sync-layout.sh` renames the layout section `layout:main-folders` to `layout:dg-workbench-layout` when it copies keys, so the sed mirrors that rename.)
6. `{ git diff --name-only main; git ls-files --others --exclude-standard; } | rg -v '^(dg-project-search/|dg-file-view/|dg-files/|dg-settings/|dg-file-picker/|README.md|setup/keys.json|setup/main-folders.json|dg-workbench-layout/|docs/tasks/)'` → no output.
7. `git -C ~/src/dotfiles diff --name-only` → only `.claude/settings.json`, `herdr-app/data/files-tabs/settings.json`, `herdr-app/keys.json` (the first two were already modified before this plan).
8. `bun test dg-project-search/tests dg-file-view/tests dg-files/tests` → 0 fail (includes T1's assertion that `rgArgs` never contains `-I`).

### Live checks (the person; validated by build/tests only until these are done, NOT tested live)

1. `./install.sh dg-project-search`, merge the keys (done by T4 through dotfiles), restart Herdr. Focus a terminal pane, press Ctrl+Shift+F → the popup opens (not the terminal find). [UNVERIFIED] `mod.open` works from the `terminal` section and `terminal.search` has no built-in binding outside keys.json.
2. In the same terminal press Ctrl+F → the terminal's find bar opens.
3. Focus a dg-file-view editor and the Files panel, press Ctrl+Shift+F → the popup opens each time. [UNVERIFIED] the Editor does not eat Ctrl+Shift+F.
4. Type `MAX_FILES` in `~/src/herdr-mods` → results grouped by file, hits highlighted, header says `rg`. Toggle `Aa`, `.*`, `W` and see the list change. Type `(?<=a)b` with regex on → an error line, no crash.
5. Enter on a match deep in a long file (e.g. `dg-file-view/mods/dg-file-view/main.js` line ~2000) → the file opens with the find bar filled and the match centred. [UNVERIFIED] `scroll_to_item` before first layout and `set_selected_range` before first paint; the 80 ms retry is the mitigation.
6. With that file already open, pick another match in it → the same tab jumps to the new line (no new tab). Pick a match in a `.md` file → source view at the line.
7. Temporarily hide rg (`PATH` without `~/.cargo/bin` when starting Herdr) → header says `git grep`, results still come. On a remote space (`on`) the search runs there.
8. Settings > Files: the row "Ignored names" and the toggle "Use the ignore list in Search and Files" (on). Create `node_modules/x.js` with a match in a scratch repo where it is not gitignored → hidden in search and in the Files panel; toggle off → it shows in both at once; Quick Open still hides it.
9. Restart Herdr with the file tab from step 5 still open → it does not jump again (jump consumed).

## Alternatives considered

- **`rg --json` for exact submatch ranges.** Rejected: git grep has no JSON output, so there would be two parsers and two highlight paths; JS highlighting over the plain line works for both, with the engine column as fallback.
- **A search mode inside dg-file-picker** (prefix like `%` in Ctrl+P). Rejected: the picker indexes once and filters in memory (933 lines), search runs a process per keystroke with toggles and grouped rows; mixing both grows the busiest mod and couples their keys and docs.
- **Reading files from JS (`readTextFile`) and matching in the mod.** Rejected: slower than rg by orders of magnitude, ignores .gitignore unless reimplemented, and cannot run on a remote `on` machine.
- **Scrolling the dg-file-view Editor directly.** Not possible: `EditorState` has no scroll method (gpui-kit.d.ts l.21573-21596) and the code says it cannot be scrolled from code (main.js l.2051). The find bar's own list is the scrollable surface.
- **`line`/`query` as top-level props only.** Rejected: an already-open tab never re-reads props (finding 2), so a second result in the same file would not move; the slot `jump` covers both, and top-level props are still accepted.
- **git grep first.** Rejected by the user's "rg first in all" decision and by the benchmarks (rg 8-10 ms vs git grep -E 179-188 ms).
- **Binding Ctrl+Shift+F only in `global`.** Rejected: the `terminal` section wins while a terminal has focus (AGENTS.md l.547-549) and it binds Ctrl+Shift+F to `terminal.search` today.
- **Shipping the keys only in the README (not in dotfiles/setup).** Rejected after the terminal conflict: the person's own keys.json must change, and it is the source of `setup/keys.json` and the layout keys; keeping the three in step is what the sync scripts are for.
- **Separate toggles for search and the Files panel.** Rejected: the request is one shared switch; two toggles double the settings for no asked need.
- **Filtering the Files panel in `loadFolder`.** Rejected: a toggle change would need a reload of every open folder; filtering in `rows()` applies live.
- **One shared ignore module imported by all three mods.** Rejected: each mod is linked and installed on its own (`install.sh` l.45-57); the repo copies shared helpers (icon-for.js). The rules are copied with tests in each place.
- **Default `ignoreEverywhere` off.** Rejected: it would make the new search and the Files panel ignore the list until someone finds the toggle, against the request; it is kept as the documented escape hatch.

## Non-goals

- Replace in files, multi-line matches, include/exclude glob fields in the popup, file-type filters.
- Persisting toggles or the last query between openings.
- `preview.png` for the new mod (needs the demo workspace and `tools/demo/shoot.sh`; follow-up, as for dg-session-restore).
- Searching nested repos with the git grep fallback (git grep stays in one repo; rg descends into non-ignored nested repos on its own).
- Local Windows without rg and without a git repo (message only); `powershell` search.
- Renaming the stored key `quickOpenIgnore`.
- Applying the ignore list to dg-changes, the diff view or tabs.
- Changing dg-file-picker's listing (T7 only evaluates unless the person asks).

## Risks

- **T4 edits the person's live keys through the symlink**: after T4 Ctrl+Shift+F no longer opens terminal find and Ctrl+F no longer reaches programs, so run T4 only after T5 is on disk and installed.
- **Ctrl+F in terminals is taken from programs.** Readline forward-char, `less`/`vim` page forward, `fzf` and some TUIs use it; AGENTS.md l.565-570 warns to tell the person what a ctrl+letter takes from typing. Fallback: bind the terminal find to another key (e.g. `ctrl-alt-f`) and keep Ctrl+F for programs (Open question 1).
- **[UNVERIFIED] terminal-section `mod.open`** and no hidden built-in terminal find binding: verified by live check 1. Fallback if `mod.open` is refused in `terminal`: keep the terminal find on Ctrl+Shift+F and use another project-search key in terminals (`ctrl-alt-f`), documented in the README.
- **The shipped layout keys name `mod.open:dg-project-search`.** Someone who links the layout keys without the mod gets an error toast on Ctrl+Shift+F. Mitigation: `./install.sh` installs every mod by default; the README says so.
- **`tools/sync-setup.sh` overwrites `setup/keys.json` from dotfiles.** T4 edits dotfiles first, then syncs; editing `setup/keys.json` by hand would be lost on the next sync.
- **Large outputs.** exec buffers the whole stdout and cannot be cancelled; a 2-letter query in a big repo can produce MBs. Mitigations: min length 2, `--max-count 100`, `--max-columns 300`, 10 s timeout, one search in flight, cap 500. [ACK] acceptable; empirical test: live check on the largest repo under `~/src` (time to results and no freeze) before archiving the plan.
- **Regex dialects differ** (rg Rust regex, git grep ERE, JS RegExp for highlights): a pattern can match in one engine and not the other, or highlight imperfectly. Mitigation: column fallback; the header shows the engine.
- **Byte vs UTF-16 columns**: rg and git grep report byte columns; covered by T1's `é` test.
- **[UNVERIFIED] remote machine without rg** reports a rejection or code 127: T5 treats both as "no rg"; verified by live check 7 on a remote space if one is configured, else stays [UNVERIFIED].
- **[UNVERIFIED] dg-file-view timing**: `scroll_to_item` before the list is laid out, `set_selected_range` before first paint, and whether `InputState.set_value` fires `change` (the design gives the same result either way, since the cursor already sits on the target line). Verified by live checks 5-6.
- **Default on hides folders in the Files panel** that people browse today (`node_modules`, `.venv`, `__pycache__` when not gitignored). Mitigation: the toggle, the new label and README notes. A file open in a tab inside a hidden folder cannot be revealed by follow-active (row absent); no crash expected, checked in live check 8.
- **Slot writes race**: consuming the jump rewrites `file-view.slots` like `claimTab` does (main.js l.737-741); a write by another mod in the same tick can be lost. Same exposure as today's pattern.
- **rg and git grep skip tracked files that match .gitignore** (`--untracked` + excludes; finding 3), so force-added ignored files are not searched by either engine. Documented under Watch out.

## Open questions

1. Ctrl+F in terminals goes to the terminal find (asked). Confirm, knowing it no longer reaches shells and TUIs; or pick `ctrl-alt-f` for the terminal find.
2. "File preview" is read as the Files panel tree in dg-files (it opens files as preview tabs). Other readings: the dg-file-view preview tab itself (an ignore list does not apply to showing one file) or the Quick Open list (already uses it). Confirm. T3b waits for the answers to 2 and 3: if 'file preview' means something else or the default should be off, T3b changes before it runs.
3. `ignoreEverywhere` default on (Design 8). Confirm, or choose off to keep today's Files panel unchanged.
4. Label rename "Quick Open ignores" → "Ignored names" (key unchanged). Confirm the wording.
5. M11: T7 follows from 'use rg first in all'. Run the evaluation, or drop T7 and keep the picker git-first? (Finding 6 already shows rg `--files` drops force-added ignored files and symlinks that git ls-files lists, so the expected outcome is "keep git first and document".)
6. Minimum query length 2 (Design 3). Confirm.
7. M13: Ship the `.*` regex toggle in v1, or literal with case and whole-word only (regex later)?
8. N2: Keep the top-level `line`/`query` props on dg-file-view (asked interface, unused by the popup) or drop them?
9. M12: see the T3b note under questions 2 and 3 (T3b waits for those answers).

## Todo

- [x] Group A: T1 search module + tests
- [x] Group A: T2 dg-file-view jump + tests + docs
- [x] Group A: T3a dg-settings toggle and label (+ picker doc/comment)
- [x] Group A: T3b dg-files ignore filter + tests + docs
- [x] Group B: T5 dg-project-search popup
- [x] Group C: T4 keys (dotfiles, then sync-setup and sync-layout)
- [ ] Group C: T7 OPTIONAL rg-first evaluation for dg-file-picker (only if asked)
- [x] Group D: T6 docs (mod README, RECIPE, repo README)
- [x] Group E: T8 verify (every check + Verification 1-8)
- [ ] Live checks 1-9 (the person)
- [ ] Commit dotfiles `herdr-app/keys.json` alone (not the other dirty files)
- [ ] Open questions 1-6 answered
- [ ] Archive this plan to `docs/tasks/archive/2026-12-project-search.md` in the PR once live checks pass

## Rollback

- herdr-mods: the work is on `feat/project-search`; drop the branch or `git revert` its commits after merge. `./install.sh --uninstall dg-project-search` removes the symlink.
- dotfiles: before commit `git -C ~/src/dotfiles checkout -- herdr-app/keys.json`; after commit `git -C ~/src/dotfiles revert <sha>`; then `tools/sync-setup.sh && tools/sync-layout.sh` here so `setup/` and the layout keys follow.
- Settings: a stored `ignoreEverywhere` in `~/.config/herdr-app/data/files-tabs/settings.json` is harmless to older code (unknown fields are ignored); delete the field or set it to `false` to restore today's Files panel.
- dg-file-view: an older version ignores `jump`, `line` and `query` and opens the file at the top, so reverting T2 alone keeps the search usable.

## As built (deviations)

- `parseOutput` takes an `{max, ignore}` options object (not the positional `max`) and caps after ignore filtering; `applyIgnore` is exported.
- rg gets an explicit `.` path (rg reads stdin otherwise).
- T2 also switches SVG to source view, does not focus the find input, and uses top-level `line`/`query` props only when no live slot exists.
- `consumeJump` takes an optional `seq`.
- T5: `close()` cancels pending searches.
- Open questions 1-9 were not answered; the plan's defaults were used (ignoreEverywhere default on, Ctrl+F rebind, regex toggle kept, top-level props kept).
- Round-2 plan-review findings were not re-applied.
- Plan-review reports: `/run/user/1000/plan-review/project-search/round-1.md` and `/run/user/1000/plan-review/project-search/round-2.md`.
