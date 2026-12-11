# Plan: Ctrl+P Quick Open inside the Files tab

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal
Ctrl+P opens the Explorer on its Files tab with a "Go to file" field focused, as Ctrl+Shift+F opens Search. Enter on a folder enters it once (the list shows its contents), in the panel and in the old popup.

## Approach
A new tab bar command, twin of the Search one and sharing its opening code, asks the Explorer for Files with the field focused. While the field is in use, the popup's ranked list replaces the tree. The popup's logic moves to one shared file, copied into both mods.

```mermaid
flowchart LR
  K[Ctrl+P] --> C[dg-tabs quickopen]
  C -->|Explorer in layout| A["open panel, ask Files + find"]
  A --> F["Files tab: field focused, list replaces tree"]
  C -->|no Explorer| P[old popup]
```

- Folder bug: one Enter runs two handlers; the second acts on the first row of the old list. Fix: one Enter path per field. Not a double-call guard: it hides the cause.
- The popup stays as fallback for layouts without the Explorer.
- Shift+Enter on a folder expands it in the tree; Enter on a file opens it and the tree returns; Esc clears, then gives the keyboard back.
- `~/` and `/` path browsing comes along.

## Steps
- T1 Shared Quick Open logic, tests; popup uses it, Enter fixed
- T2 Ctrl+P bound to the new command, popup fallback, docs
- T3 Field and list in the Files tab; Search Enter fixed

## Tests
- V1 ranking, scope, Enter actions, listing work as before
- V2 both shared copies identical
- V3 popup passes the mod check
- V4 popup takes Enter in one place
- V5 popup docs updated
- V6 tab bar passes the mod check
- V7 new command shares the opening code, falls back to the popup
- V8 Ctrl+P bound; layout keys in sync
- V9 tab bar and root docs updated
- V10 Explorer passes the mod check
- V11 all Explorer and dg-files tests pass
- V12 field wired; Search and Quick Open take Enter once
- V13 Explorer docs updated
- Manual: ten live steps (spec, Manual steps).

## Risks
- The double Enter is read from code, not seen live; manual steps 2, 8, 9 prove the fix.
- plan-openbot-top5 rewrites the same lines; whichever merges second resolves conflicts.

## Open questions
- Gate: plan-openbot-top5 is in progress in this folder and replaces the panel this plan opens. Run this plan now on its own branch off `main` in a separate worktree (recommended), or wait for openbot to merge and re-plan T2 on its new navigation?
- Z1: Check the double Enter live first (bind a key to `mod.open:dg-file-picker`, Enter on a folder)? One folder entered means another cause. Default: yes.
- Empty field after Ctrl+P: popup's start list or the tree? Default: the start list (open files, top folders, files).
- Retire the popup mod? Keeping it means two UIs (only helpers shared) and serves only layouts without the Explorer; retiring needs the edits under Alternatives considered. Default: no, fallback.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `<name>/mods/<name>`; Explorer = the `dg-changes` mod (chips Files, Changes, History, Search); popup = the `dg-file-picker` mod (Ctrl+P "Quick Open" overlay today); dg-tabs = the tab bar mod that owns the `dg-tabs.*` commands; `dg-changes.ask` = shared record `{mode, at}` dg-tabs writes so the Explorer switches mode (`takeAsk`, files-model.js:12-16); askPane = the pane that had the keyboard when an ask arrived, Esc gives it back (main.js:214); `files-tabs.reveal` = shared record `{spaceId, root, dir, seq}` the popup writes so the Files tree expands a folder; scope = the folder Quick Open is inside (breadcrumb; `scopeDir` in the popup); submit = the `InputState` "submit" event (Enter in a field); `herdr-app check` = Herdr's mod validator (exit 0 and `check passed`); bun = the test runner (`bun test <paths>`); sync-layout.sh = `tools/sync-layout.sh`, builds `dg-workbench-layout/` from `setup/`; plan-openbot-top5 = the open plan `docs/tasks/plan-openbot-top5.md`; dg-nav = the new untracked mod folder `dg-nav/` that plan-openbot-top5 adds (left-sidebar navigation); layout = a Herdr layout folder (here `dg-workbench-layout/`, picked in Herdr Settings, Look) that lists the mods shown and holds `keys.json`, so "a layout without the Explorer" is one that does not list `dg-changes`, and only then does the popup fallback run; `panel-body` = the layout node that holds the tab bar's panel children (one child is `changes`, the Explorer) that dg-tabs selects and shows; live `keys.json` = the `keys.json` in the person's Herdr config folder (`./install.sh --setup` links `dg-workbench-layout/keys.json` there only when none exists, else it is merged by hand); `./install.sh` = the repo-root script that links the mods into Herdr.

## Scope

Repo `/home/dobraga/src/herdr-mods`. Branch and folder: per the Gate. If "run now": the session runs `git worktree add /home/dobraga/src/herdr-mods-quick-open -b feat/quick-open-files-tab main`, copies this plan file to `docs/tasks/` there, and runs every task, check and `verify_plan.py` call from that folder (the person's folder stays on `feat/openbot-top5`, untouched). If "wait": re-plan T2 after openbot-top5 merges; T1 and T3 line numbers then need re-reading.

Touched (behaviour change in brackets):
- Create `dg-changes/mods/dg-changes/quick-open.js`, `dg-file-picker/mods/dg-file-picker/quick-open.js` (byte-identical copy), `dg-changes/tests/quick-open.test.mjs`, `dg-changes/mods/dg-changes/quick-open-panel.js`.
- `dg-file-picker/mods/dg-file-picker/main.js:6-29` (constants, ignore), `:98-396` (helpers moved out), `:419-436` (field handlers), `:479-552` (external path calls), `:574-708` (`rows`, `choose`), `:827-829` (key handler Enter branch removed) [yes: Enter runs once; rest unchanged].
- `dg-changes/mods/dg-changes/main.js:3-15` (imports), `:201-217` (state), `:509-516` (`setMode`), `:663` and `:700-712` (Search focus and blur calls), `:1043-1055` (ask), `:1334-1345` (key handler), `:1379-1381` (Files render) [yes].
- `dg-changes/tests/files-model.test.mjs:11-20` (two more `takeAsk` cases) [no].
- `dg-tabs/mods/dg-tabs/main.js:58-60` (command loop) [yes: new command; `search` unchanged].
- `setup/keys.json:94`, `dg-workbench-layout/keys.json:94` (regenerated by sync-layout.sh) [yes: Ctrl+P target]; `:94` is the line on `main`, in a dirty folder find it with `rg -n '"ctrl-p"' setup/keys.json`.
- Docs [no]: `dg-file-picker/README.md` (Quick start, Install), `dg-file-picker/RECIPE.md:3`, `:25`, `:47-49`, `:55-59`, `:68-75`; `dg-changes/README.md:45-47`; `dg-changes/RECIPE.md:22-46` (How it behaves), `:31`, `:47-84` (Built from), `:118-125` (Done when); `dg-tabs/RECIPE.md:31`; `README.md:22`, `:57`; `dg-workbench-layout/README.md:37` (keys snippet: `ctrl-p` becomes `dg-tabs.quickopen`).
- Not touched: `dg-files/**`, `dg-settings/**` (the ignore list stays `files-tabs.settings.quickOpenIgnore`), layouts, `dg-workbench-layout/RECIPE.md` (its "`ctrl-p` Quick Open" stays true), `tools/**`.

Prerequisites: HEAD `798c392` on `feat/openbot-top5`; `main` = `fdc5e7c` and `git diff --stat main HEAD -- dg-changes dg-file-picker dg-tabs setup dg-workbench-layout README.md` is empty (2026-12-11). `git status --short` of owned paths in this folder: ` M setup/keys.json` and ` M dg-workbench-layout/keys.json` (openbot-top5's uncommitted `ctrl-space` keys); every other owned path clean or absent; in a worktree off `main` all are clean. Tools: bun 1.3.11, ripgrep 15.1.0, `herdr-app` (`~/.local/bin`), `cmp`, `sed`. Baseline on this folder: `bun test dg-changes/tests dg-files/tests` = 102 pass, 0 fail; `herdr-app check` passes for dg-changes, dg-file-picker, dg-tabs (all run 2026-12-11). Open plans naming an owned path: `plan-openbot-top5` (draft, in progress: T4 owns both keys files, T5 owns `dg-tabs/mods/dg-tabs/main.js:60`, the popup's reveal `main.js:570-571`, dg-changes/dg-tabs/dg-file-picker RECIPEs and `README.md`; its V5 forbids `panel-body` in those mods); `plan-exec-limit` (draft: `dg-changes/mods/dg-changes/main.js` imports, `:174-223`, `:417-441`, `dg-changes/RECIPE.md:98-115`); `plan-spaces-picker` (draft: `dg-changes/RECIPE.md:56`, `main.js:68,104`); `plan-powertools-learnings`, `plan-perf-resources`, `plan-visual-polish-explorer-skills-inbox` (checks pass, not archived: name `dg-changes/mods/dg-changes/main.js`, `search-view.js`, `dg-tabs/mods/dg-tabs/main.js`, both keys files, `README.md`, `dg-changes/RECIPE.md`); `plan-unify-files-changes` and `plan-project-search` (implemented: name `dg-file-picker/`, `dg-changes/README.md`, keys); `plan-orca-top5` (names `dg-tabs`, `setup/keys.json`); `plan-browser-via-main-pc`, `plan-machine-follow`, `plan-settings-rework` (checks pass or implemented: name other ranges of `README.md`); `plan-session-restore` (implemented: names `dg-workbench-layout/keys.json` through sync-layout.sh). None pins the new text; only openbot-top5 is likely to conflict.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Shared `quick-open.js` (pure; source in dg-changes, copy in dg-file-picker) and its tests; popup imports it; popup Enter only through submit; popup docs | medium | mid | Create `dg-changes/mods/dg-changes/quick-open.js`; Create `dg-file-picker/mods/dg-file-picker/quick-open.js`; Create `dg-changes/tests/quick-open.test.mjs`; Modify `dg-file-picker/mods/dg-file-picker/main.js`; Modify `dg-file-picker/README.md`; Modify `dg-file-picker/RECIPE.md` | - | 1 | V1, V2, V3, V4, V5 |
| T2 `dg-tabs.quickopen` (shares `search`'s opening code via `askChanges`, popup fallback); Ctrl+P rebound; layout keys regenerated; dg-tabs RECIPE and root README | low | cheap | Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `dg-tabs/RECIPE.md`; Modify `README.md`; Modify `dg-workbench-layout/README.md` | - | 1 | V6, V7, V8, V9 |
| T3 Files tab Quick Open: `quick-open-panel.js` (state, listing, scope, path browsing, field, list); main.js wiring (ask, keys, render, Esc); Search Enter guard; two `takeAsk` test cases; Explorer docs | high | mid | Create `dg-changes/mods/dg-changes/quick-open-panel.js`; Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/tests/files-model.test.mjs`; Modify `dg-changes/README.md`; Modify `dg-changes/RECIPE.md` | T1 | 2 | V10, V11, V12, V13 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-quick-open-files-tab.md` | T1, T2, T3 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-quick-open-files-tab.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-changes/tests/quick-open.test.mjs
V2: cmp dg-changes/mods/dg-changes/quick-open.js dg-file-picker/mods/dg-file-picker/quick-open.js
V3: herdr-app check dg-file-picker/mods/dg-file-picker 2>&1 | grep -q 'check passed'
V4: F=dg-file-picker/mods/dg-file-picker/main.js; rg -q 'from "\./quick-open\.js"' $F && rg -q 'input\.on\("submit"' $F && ! rg -q 'k === "enter"' $F && rg -q 'rowAction\(' $F && ! rg -q '^(async )?function (parseTokens|fuzzyScore|buildEntries|listFiles|parseProbeOutput|probePath)\b' $F
V5: rg -q 'quick-open\.js' dg-file-picker/RECIPE.md && rg -qi 'fallback' dg-file-picker/README.md && rg -q 'dg-tabs\.quickopen' dg-file-picker/README.md
V6: herdr-app check dg-tabs/mods/dg-tabs 2>&1 | grep -q 'check passed'
V7: F=dg-tabs/mods/dg-tabs/main.js; rg -q 'cmd === "quickopen"' $F && rg -q 'askChanges\(\{ mode: "search"' $F && rg -q 'mode: "files", find: true' $F && rg -q 'run\("mod\.open", \{ name: "dg-file-picker" \}\)' $F && [ "$(rg -c 'setShared\("dg-changes\.ask"' $F)" = 1 ]
V8: rg -q '"ctrl-p": "dg-tabs\.quickopen"' setup/keys.json && ! rg -q 'mod\.open:dg-file-picker' setup/keys.json && sed 's/"layout:main-folders"/"layout:dg-workbench-layout"/' setup/keys.json | cmp -s - dg-workbench-layout/keys.json
V9: rg -q 'Mod command `\*\.quickopen`' dg-tabs/RECIPE.md && rg -q 'Go to file' README.md && rg -q '"ctrl-p": "dg-tabs\.quickopen"' dg-workbench-layout/README.md
V10: herdr-app check dg-changes/mods/dg-changes 2>&1 | grep -q 'check passed'
V11: bun test dg-changes/tests dg-files/tests
V12: D=dg-changes/mods/dg-changes; rg -q 'from "\./quick-open-panel\.js"' $D/main.js && rg -q 'ask\.find' $D/main.js && rg -q 'k === "enter" && !this\.searchFocused' $D/main.js && rg -q 'from "\./quick-open\.js"' $D/quick-open-panel.js && rg -q 'k === "enter" && !this\.focused' $D/quick-open-panel.js && rg -q 'Go to file' $D/quick-open-panel.js
V13: rg -q 'Go to file' dg-changes/README.md && rg -q 'quick-open-panel\.js' dg-changes/RECIPE.md && ! rg -q 'then `Shift\+Enter` on a folder in `dg-file-picker`' dg-changes/README.md dg-changes/RECIPE.md
```

## Diagram

The Files tab while Quick Open is in use (T3):

```mermaid
stateDiagram-v2
  Tree --> List: Ctrl+P ask, or click in the field
  List --> List: type / Enter or Tab on folder (scope in) / Backspace on empty (up)
  List --> Tree: Enter on file (opens it)
  List --> Tree: Shift+Enter on folder (tree expands it)
  List --> List: Esc with a query (clears it)
  List --> Tree: Esc on empty query (keyboard back to askPane)
  List --> Tree: another chip, then Files again
```

## Decisions

1. **Root cause of "Enter on a folder is strange".** The popup handles one Enter twice: the field's submit (`dg-file-picker/.../main.js:428-432`, calls `choose(this.rows()[this.at])`) and the popup's key handler (`:827-829`, calls `choose(rows[this.at])`, where `rows` is the list captured at the last render, `:712`). The first call enters the folder and sets `at = 0` (`:467-477`); the second acts on row 0 of the stale list or the new one, so it enters another folder or opens a file and closes the popup. Key events bubble to parent handlers unless stopped (`gpui-kit.d.ts:751-759`), so both run. [UNVERIFIED: read from code; Manual steps 2 and 9 verify.] Search has the same pair (`dg-changes/.../main.js:209-212` and `:1342`); it opens the same match twice, which is mostly invisible.
2. **One Enter path per field.** Enter typed in a field is handled only by that field's submit. In the popup the field always holds the keyboard (focused at `:433-436` and in `enterDir`), so the key handler's Enter branch (`:827-829`) is deleted. In the Explorer, focus can sit on the panel instead (after a click), so Search and Quick Open keep an Enter branch in the key handler guarded by a flag: `this.searchFocused` (main.js) and `this.focused` (QuickOpen). Each flag is set by the field's `focus`/`blur` events and also next to every `.focus()`/`.blur()` call the code makes (events may not fire for calls made by code). Evidence submit fires on Enter: `dg-settings/.../main.js:58` and `dg-spaces/.../main.js:329,352` rely on it alone.
3. **Ctrl+P uses the same route as Ctrl+Shift+F.** In `dg-tabs/.../main.js:60`, the body of the `search` branch becomes `askChanges(ask, fallback)`: if `panel-body` has a `changes` child, select it, show `panel`, `setShared("dg-changes.ask", {...ask, at: Date.now()})` and return; else call `fallback?.()`. `search` calls `askChanges({ mode: "search" })` (no fallback, as today); `quickopen` calls `askChanges({ mode: "files", find: true }, () => run("mod.open", { name: "dg-file-picker" }))` (form from `dg-settings/.../main.js:761`). One helper means plan-openbot-top5's rewrite of the opening code covers both commands.
4. **Ask handling in the Explorer.** `takeAsk` already accepts mode `files` (files-model.js:4,12-16). At main.js:1045-1055, a `files` ask sets the mode in memory only, like Search (the comment at `:1043-1044`: the stored mode stays the last of files/changes/history), and, when `ask.find`, calls `this.quick.start(location(), cx)` and focuses the field at 150 and 450 ms like Search (`:1052-1053`). `askPane` is recorded for both modes (`:1048`, unchanged).
5. **Shared logic, one file in two mods.** `quick-open.js` holds the popup's helpers with no `herdr`/`gpui` import (so bun can load it), taking `exec`, the home folder and the Windows flag as arguments. Source: `dg-changes/mods/dg-changes/quick-open.js`; byte-identical copy in `dg-file-picker/mods/dg-file-picker/`; a test in `quick-open.test.mjs` and V2 keep them equal (repo pattern: `dg-changes/tests/files-copies.test.js:5-8`). API:
   - `MAX_FILES = 10000`, `MAX_SHOWN = 80`, `DEFAULT_IGNORE` (popup `:6-8,29`).
   - `ignoreFilter(list)`: `list` undefined or not an array = `DEFAULT_IGNORE`; `[]` keeps all (popup `:10-24`, list now an argument).
   - `parseTokens(q)`, `fuzzyScore(tokens, lp, ln)`, `buildEntries(paths)` (verbatim, `:98-222`).
   - `listFiles(exec, cwd, on, { ignore, windows = false } = {})` → `{root, files}` (`:224-256`; `capFiles` uses `ignoreFilter(ignore)`; `window()?.platform === "windows"` becomes `windows`).
   - `cleanPathInput`, `isDirectPath`, `joinFullPath`, `splitParent`, `PATH_PROBE_SCRIPT` (verbatim); `shortDir(dir, on, homeDir)`, `expandLocalPath(q, on, homeDir)`, `parseProbeOutput(stdout, on, homeDir)`, `probePath(exec, rawPath, on, { windows = false, homeDir } = {})` (`home()` becomes `homeDir`).
   - `quickRows({ files, filter, scope, openPaths, root, ext })` → rows: the body of `rows()` (`:574-661`) without its cache; `openPaths` is a Set of open paths; `ext` is `{ query, result }` for a `~`/`/` query.
   - `rowAction(row, secondary)` → `"enter-external"` (folder with `externalPath`), `"reveal"` (folder, secondary), `"enter"` (folder), `"open"` (file) (`:663-674`).
   - `openTarget(row, { root, cwd })` → `{ root, path }` or null: the re-rooting at `:675-697`.
6. **Quick Open in the Files tab.** `quick-open-panel.js` exports `class QuickOpen`, the port of the popup's view logic (`:398-708`), built like `FileTree` (main.js:217): `new QuickOpen({ exec, openFileTab, reveal, giveBack })`, with `exec` = main.js's limited exec (`:17`), `openFileTab` = main.js's (`:105`), `reveal(dir, root)` and `giveBack()` from main.js (Decision 7). It imports `home`, `window`, `shared`, `spaces` from `herdr` itself. Members: `open`, `focused`, `focusField()` and `blurField()` (the only code that calls `input.focus()` or `input.blur()`; they set `focused`, as the field's focus and blur events also do; main.js's 150 and 450 ms retries call `this.quick.focusField()`), `input` (placeholder `Go to file (Ctrl+P)`), `start(loc, cx)` (open, empty query and scope, list files again: the popup listed on each open), `key(e, cx)` → true when handled, `field(t)`, `body(t, cx)`, `close()`.
   - Listing: `start` and a `focus` event with a location key (`space|cwd|on`) different from the last listing call `listFiles(exec, loc.cwd, loc.on, { ignore: shared("files-tabs.settings")?.quickOpenIgnore, windows })`; the old list stays shown while a new one loads.
   - Rows: `quickRows` plus the popup's cache; `openPaths` from `shared("file-view.slots")` as the popup does (`:598-602`). Path browsing: `syncExternal`, `enterExternalDir` ported verbatim on `probePath`.
   - Enter, click: `rowAction` → `enter` = `enterDir(path)` (scope in, query cleared, selection 0, field keeps focus); `enter-external` = `enterExternalDir`; `reveal` = `close()` then `reveal(path, this.root)`; `open` = `openTarget`, then `openFileTab({ spaceId, kind: "file", path, root, on, name, pin })`, then `close()`. Pin = Shift, Ctrl or Cmd held, or double click / Shift+click (popup `:430`, `:762`).
   - `key(e, cx)`, only while `open`: Esc (query → clear it; else `close()` and `giveBack()`; `giveBack` does nothing when `askPane` is null, so after a click the list only closes); Down / Ctrl+N and Up / Ctrl+P (wrap); Tab on a folder (enter); Backspace with empty query and a scope (up one folder); Enter only when `!this.focused`.
   - Look: `field(t)` like Search's query field (`search-view.js:147-148`), shown at the top of the Files tab always; `body(t, cx)` = breadcrumb row when scoped (root chip, one chip per segment, "Backspace: up"), then the rows in a scrolling column (`flex_1`, `min_h(0)`, scroll handle, selected row kept in view like the tree's `scroll_to_item`), each row: the tree's icon for the entry (`iconFor`/`iconPath`, files-tree.js), name (folders end in `/`), dim folder path, item count chip for folders, `open`/`preview` chip for open files (popup `:739-795`). Empty states: "Indexing files…", "Looking up path…", "No matching files", or the listing error.
7. **main.js wiring.** State: `this.quick = new QuickOpen({ exec, openFileTab, reveal: (dir, root) => { const loc = location(); const r = revealTarget({ spaceId: loc.space ?? spaces().find((s) => s.active)?.id, root, dir, seq: Date.now() }, { spaceId: loc.space ?? spaces().find((s) => s.active)?.id, root: loc.cwd }); if (r) this.tree.applyReveal(r, loc.cwd); }, giveBack: () => { if (this.askPane) run("pane.focus", { pane: this.askPane }); } })`. Render (`:1381`): in Files mode, `this.quick.field(t)` under the branch bar, then `this.quick.open ? this.quick.body(t, cx) : this.tree.body(t, cx)`. Keys (`:1334-1345`): before `if (!searchMode) return;`, `if (filesMode && this.quick.open) { if (this.quick.key(e, cx)) { cx.stop_propagation(); cx.notify(); } return; }`. `setMode` (`:509-516`): leaving Files calls `this.quick.close()`. A focus event on the field sets `open` (click in the field opens the list).
8. **Docs.** Explorer README and RECIPE describe the field (keys as in Decision 6, Ctrl+P route), replace the popup Shift+Enter text (README `:45`, RECIPE `:123`) with the in-panel Shift+Enter, add `quick-open.js` and `quick-open-panel.js` to Built from, and a Done when line for Enter on a folder. Popup README/RECIPE: Ctrl+P now opens the Explorer's field; the popup is the fallback (opened by `dg-tabs.quickopen` when the layout has no Explorer, or by binding `mod.open:dg-file-picker`); its helpers live in `quick-open.js`, a copy of the Explorer's. dg-tabs RECIPE `:31`: one new bullet "Mod command `*.quickopen` (bound to Ctrl+P): …". Root README `:22`: the popup row says "Quick Open popup, the fallback of Ctrl+P"; `:57`: "Go to file (Ctrl+P) in the Files tab finds a file".

## Alternatives considered

- Fix only the popup and keep Ctrl+P a popup: does not do what was asked (Ctrl+P in the Files tab).
- Delete `dg-file-picker` (as `dg-project-search` was, plan-powertools-learnings): needs edits to `tools/crop.py`, `tools/slides/slides.json`, `tools/demo/shoot.sh`, comments in `ignore.js` (two copies) and `search.js`, other READMEs/RECIPEs that name it, and leaves layouts without the Explorer with no Ctrl+P. Kept as fallback; an Open question asks.
- Copy the helpers into dg-changes without touching the popup: two drifting copies of the helper block (`:98-396`, about 300 lines); the shared byte-identical file plus a test is the repo's pattern.
- Show the popup's list under the tree instead of replacing it: the panel is narrow; two lists compete for height and arrow keys.
- Make the popup a child of `panel-body` (a separate tab): it would not be "in the Files tab", and the overlay manifest (`mod.json` `overlay`) would need a second mod.
- Deduplicate Enter with a timestamp guard: hides the double dispatch instead of removing it.

## Non-goals

- No change to the ignore list or its Settings UI; no new setting.
- No virtual list (at most 80 rows, `MAX_SHOWN`).
- No `dg-nav` integration (plan-openbot-top5 owns that).
- No change to Search beyond its Enter guard.

## Risks

- [UNVERIFIED] The double Enter is inferred. If Enter does nothing in a field after T1/T3, submit does not fire there: put the key handler branch back without the guard and drop submit instead (one path either way). Manual steps 2, 8, 9.
- [UNVERIFIED] Ctrl+P inside the field: the panel's key handler takes it (selection up, as Search does with Ctrl+P at `:1341`) only if key handlers run before Herdr's key binding. If the binding wins, Ctrl+P re-asks and lists again; harmless. Manual step 1.
- Merge conflicts with plan-openbot-top5 in `dg-tabs/mods/dg-tabs/main.js:60`, both keys files, `dg-file-picker/mods/dg-file-picker/main.js:561-572` and the RECIPEs.
- The Explorer's exec limiter (4 at once, FIFO, `exec-limit.js:1-7`) queues the listing behind tree and git calls; on a large repo the list may show "Indexing files…" a little longer than the popup did.

## Rollback

Delete the branch (or `git revert` its commits after merge). Live keys: set Ctrl+P back to `"mod.open:dg-file-picker"` in the person's keys.json.

## Context

- `dg-tabs/mods/dg-tabs/main.js:55-63` command loop; `:60` the `search` command.
- `dg-changes/mods/dg-changes/files-model.js:4` MODES; `:12-16` takeAsk; `:51-62` revealTarget.
- `dg-changes/mods/dg-changes/main.js:17` limited exec; `:83-95` location(); `:105` openFileTab; `:201-214` Search state, submit handler, askAt, askPane; `:217` FileTree; `:509-516` setMode; `:663` searchInput.focus; `:700-712` escapeSearch; `:1027-1042` reveal; `:1043-1055` ask; `:1289` mode flags; `:1334-1345` key handler (`:1342` Enter); `:1379-1381` Files render.
- `dg-changes/mods/dg-changes/files-tree.js:9-17` imports and limits; `:313-315` applyReveal; `:350-358` body applies a reveal.
- `dg-changes/mods/dg-changes/search-view.js:147-148` query field.
- `dg-changes/mods/dg-changes/exec-limit.js:1-7` limiter rules.
- `dg-file-picker/mods/dg-file-picker/main.js:6-29` constants and ignore; `:98-396` helpers; `:419-436` field handlers (submit `:428-432`); `:467-491` enterDir, enterExternalDir; `:493-552` syncExternal; `:554-572` upDir, revealDir; `:574-661` rows; `:663-708` choose; `:712` rows captured; `:809-833` key handler (Enter `:827-829`).
- `dg-settings/mods/dg-settings/main.js:58`, `dg-spaces/mods/dg-spaces/main.js:329,352` inputs that use submit alone; `dg-settings/mods/dg-settings/main.js:761` `run("mod.open", { name })`.
- `dg-changes/mods/dg-changes/gpui-kit.d.ts:751-759` key events bubble; `:21470` InputState events (`change`, `submit`, `focus`, `blur`).
- `setup/keys.json:85-95` layout block with `ctrl-p`; `:50,79` `ctrl-shift-f`; `tools/sync-layout.sh:10`.
- `dg-changes/tests/search.test.mjs:1-7` test style; `dg-changes/tests/files-copies.test.js:5-8` copy test; `dg-changes/tests/files-model.test.mjs:11-20` takeAsk test.

## Task detail

### T1
Create `dg-changes/mods/dg-changes/quick-open.js` per Decision 5: header comment (pure, no herdr/gpui imports; source of truth; copy in dg-file-picker kept identical by `quick-open.test.mjs`), then the helpers moved verbatim except the argument changes listed. Copy it byte for byte to `dg-file-picker/mods/dg-file-picker/quick-open.js`. In the popup's `main.js`: import the helpers; delete their old definitions; `listFiles(exec, loc.cwd, loc.on, { ignore: shared("files-tabs.settings")?.quickOpenIgnore, windows: window()?.platform === "windows" })`; `probePath(exec, q, this.on, { windows, homeDir: home() })`; `shortDir(absDir, this.on, home())`; `rows()` keeps its cache and calls `quickRows`; `choose` switches on `rowAction` and uses `openTarget`; delete the key handler's Enter branch (`:827-829`) so Enter only runs through the field's submit (Decision 2). No other behaviour change. Docs per Decision 8 (popup part; the README Quick start binds `"ctrl-p": "dg-tabs.quickopen"` when the Explorer is installed, `mod.open:dg-file-picker` otherwise).

### T2
In `dg-tabs/mods/dg-tabs/main.js`, add `askChanges` and the `quickopen` branch per Decision 3; `search` keeps its behaviour. In `setup/keys.json:94` set `"ctrl-p": "dg-tabs.quickopen"` (same block), then run `tools/sync-layout.sh` (it also rewrites the layout copy, which is already identical). Docs per Decision 8 (dg-tabs RECIPE, root README) and `dg-workbench-layout/README.md:37` (`ctrl-p` becomes `dg-tabs.quickopen`). Run V6-V9 last.

### T3
Create `quick-open-panel.js` and wire it per Decisions 2, 4, 6 and 7. Search: add `this.searchFocused` (events plus the code calls at `:663`, `:710`, `:1052-1053`) and guard `:1342` with it. Add to `files-model.test.mjs` a case: `takeAsk({ mode: "files", find: true, at: 20 }, { lastAt: 10, now: 25 })` returns the record with `find` true, and a second case `takeAsk({ mode: "files", at: 20 }, { lastAt: 10, now: 25 })` returns it with `find` undefined. Docs per Decision 8 (Explorer part). Run V10-V13 last.

## Tests

- T1: `quick-open.test.mjs` (node:test + node:assert/strict): `quickRows` with no query at root (open files first, then top folders, then files) and in scope `src` (direct folders, direct files, nested files; nothing outside `src`); a query inside a scope matches paths relative to it; `fuzzyScore` (exact name above prefix above substring; `!x` excludes; `^x`, `x$`); `buildEntries` (parent folders made, counts); `rowAction` (all four results; a file with `secondary` is still `open`); `openTarget` (re-root to cwd; external root kept); `ignoreFilter` (undefined = default list, `[]` keeps all, `*.pyc` glob, `node_modules` segment); `listFiles` with a fake exec (git branch: root, files minus ignored, a nested repo prefixed; not a repo: falls back to `rg --files`); `parseProbeOutput` (`F`, `D`, `P` headers, `~` display with a homeDir); the dg-changes and dg-file-picker copies are equal. Edge cases: empty query in an empty scope; a folder row at index 0 with `secondary` = `reveal`.
- T2: n/a: a key-binding and command-loop change with no pure logic; V7, V8 and Manual steps 1 and 9 cover it.
- T3: the `takeAsk` case above, plus `takeAsk({ mode: "files", at: 20 }, { lastAt: 10, now: 25 })` returns the record with `find` undefined (a plain Files ask does not start Quick Open); V11 runs every Explorer test (no UI test exists for views in this repo; the view is covered by Manual steps).

## Manual steps

Validated by build/tests only, NOT tested live until these pass. After the branch is merged (or its mods are linked by running that branch's `./install.sh` from its folder), set Ctrl+P to `dg-tabs.quickopen` in the live `keys.json` (the Herdr config folder's file; see Terms), restart Herdr, then:
1. In a terminal press Ctrl+P: the Explorer opens on Files, the "Go to file" field has the keyboard, the list shows open files, top folders, then files. Ctrl+P again inside the field moves the selection up or re-lists; nothing breaks.
2. Type part of a folder name, select the folder, press Enter: the breadcrumb shows that folder, the list shows its contents, the query is empty, and nothing else happens (no second folder entered, no file opened).
3. Backspace on the empty field goes up one folder; Tab on a folder enters it.
4. Enter on a file opens a preview tab and the tree comes back, following the file; Shift+Enter opens a pinned tab.
5. Shift+Enter on a folder: the list closes and the tree expands and highlights that folder.
6. Esc with a query clears it; Esc again closes the list and the keyboard returns to the terminal.
7. Type `~/`: home folders list; Enter on one enters it; Enter on a file there opens it.
8. Ctrl+Shift+F, type a query, Enter: the match opens once (one tab); Up/Down then Enter after clicking the panel background also opens it.
9. The popup (add `"ctrl-alt-p": "mod.open:dg-file-picker"` to the live `keys.json`, or use a layout without the Explorer and press Ctrl+P): Enter on a folder enters it once; Enter on a file opens it.
10. Click in the field with the mouse: the list opens; switching to the Changes chip and back shows the tree.

## Todo

- [x] T1 shared helpers, tests, popup uses them, popup Enter once (V1, V2, V3, V4, V5)
- [x] T2 `quickopen` command, fallback, keys, docs (V6, V7, V8, V9)
- [x] T3 Files tab Quick Open, Search Enter guard, docs (V10, V11, V12, V13)
- [ ] Manual steps 1-10 pass live (the person)

## As built at close

- Gate: worktree off `main`; Z1 live check not done before implementing (left to manual steps 2 and 9); other questions default.
- T3: `QuickOpen` takes an extra `location` option; `giveBack()` returns true when it gave the keyboard back and QuickOpen then calls `blurField()`; on a location change the old file list is cleared; `start()` clears the field text from a 0 ms timer. Baseline tests 102, now 118.
- Not tested live: manual steps 1-10 are for the person.

Planner: opus/high, 193696 tokens, explorers 6, follow-ups 0, consult 0, plan-review 1/8/7 (round 1), round 2 0/1/3

## Baseline
```text
fdc5e7cf79311f9c20888187b8e11e9280eabac2
?? docs/tasks/plan-quick-open-files-tab.md
```

## Change request 2026-12-11 (after live test: works well)
- C1 Retire the popup: delete `dg-file-picker/`; `dg-tabs.quickopen` has no fallback (does nothing when the layout has no Explorer); `quick-open.js` keeps one copy in dg-changes (copy and copy-equality test removed); every mention of `dg-file-picker` outside `docs/` is removed or reworded (READMEs, RECIPEs, `tools/crop.py`, `tools/slides/slides.json`, `tools/demo/shoot.sh`, comments in `ignore.js` and `search.js`). Answers the Open question "Retire the popup mod?" with yes.
- C2 Keep the search after opening a file: choosing a file (Enter, click, Shift+Enter pin) opens it and leaves the Go to file list open with its query, scope and selection; Ctrl+P while the list is open keeps the query and focuses the field (it no longer clears it). Shift+Enter on a folder (reveal) still closes the list.
- C3 The live `keys.json` (dotfiles repo) must bind `ctrl-p` to `dg-tabs.quickopen`.
- Checks: `test ! -e dg-file-picker && ! rg -q 'dg-file-picker' --glob '!docs/**' .`; `bun test dg-changes/tests dg-files/tests`; `herdr-app check` for dg-changes and dg-tabs.
