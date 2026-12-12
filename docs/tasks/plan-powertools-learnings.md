# Plan: what to take from herdr-powertools

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

Tasks looks as polished as upstream Quick Actions; Ctrl+Shift+F opens Search inside the Explorer, replacing the popup; File/Diff switching stops jumping; sampling rests while Herdr is in the background.

## Approach

Take upstream's techniques, not its code, into our mods.

- Tasks gets the Quick Actions look, stays a panel. Alternative: install Quick Actions; it duplicates Tasks.
- Search becomes a fourth Explorer mode; the popup mod is removed, its code moved in. Alternatives: upstream's separate panel (needs a hidden block per layout); popup fallback (user rejected).
- The tab bar takes Ctrl+Shift+F; a hidden panel gets no keys.
- The file view measures the pane, so a diff is laid out once; the switch keeps its place; old content stays until the new is ready.
- The status bar samples only while Herdr is active; backs off after failures.

## Steps

- T1 Tasks restyled: cards, icon tiles, chips, Run button
- T2 Explorer gets a Search mode; search engine moved in
- T3 Ctrl+Shift+F opens Explorer Search; popup deleted
- T4 File view: pane width, fixed Diff/File switch
- T5 File view keeps old content while loading
- T6 Status bar: active-window gate and back-off

## Tests

- V1 Tasks passes its tests and Herdr's check.
- V2 Tasks uses tiles, Run icon, icon buttons, segmented filter.
- V3 Tasks still follows the machine.
- V4 Search engine and test live in Explorer, pass.
- V5 Explorer passes its tests and Herdr's check.
- V6 Explorer has the Search chip, view.
- V7 Tab bar passes its tests and Herdr's check.
- V8 Both key files send Ctrl+Shift+F to the tab bar.
- V15 Popup mod and its references are gone.
- V9 File view passes its tests and Herdr's check.
- V10 Width comes from the pane; switch has a fixed place.
- V11 Mode flips only when new content is ready.
- V12 Status bar passes its tests and Herdr's check.
- V13 Status bar gates on the active window and backs off.
- V14 Status bar still follows the machine.
- Manual: Tasks looks right at 368 px, light and dark.
- Manual: Ctrl+Shift+F focuses Explorer Search from terminal and file tab.
- Manual: File/Diff/File, local and remote: no flash, re-wrap or moving switch.
- Manual: status figures freeze while another window is focused.

## Risks

- The popup mod is removed with no fallback.
- Ctrl+Shift+F does nothing without tab bar or Explorer.
- Width at other zooms [UNVERIFIED: Manual step 3].

## Open questions

- Gate: run which first: A Tasks look (T1), B Explorer Search (T2 and T3), C file view (T4, T5), D status bar (T6), or all?
- Add replace to Search? Default: no.
- Search field and arrow keys in Tasks? Default: no.
- Same font metrics for diff and code? Default: no.
- One command per status sample? Default: no.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`, symlinked into `~/.config/herdr-app/mods/`; upstream = `stefanoginella/herdr-powertools` at commit `5053881` (Apache-2.0), read from a shallow clone in the session scratchpad, paths below relative to its root; Quick Actions, Project Search, File Editor, Git Diff, Machine Stats = upstream packages under `packages/`; Explorer = the `dg-changes` panel (Files, Changes and History modes since plan-unify-files-changes); panel-body = the layout stack that shows one side panel (`changes`, `prs`, `loadout`, `tasks`, `inbox`); tab bar = `dg-tabs`; popup mod = `dg-project-search`, the Ctrl+Shift+F popup that T3 deletes (its `search.js` and test move to `dg-changes` in T2); Tasks = `dg-tasks`; file view = `dg-file-view`; status bar = `dg-status-bar`; slot = one file-view tab's state in `shared("file-view.slots")`; `jump` = slot field `{path, line, query, seq}` that makes the file view scroll to a match; `nextCommand()` = Herdr call that yields `<mod>.<command>` key commands, delivered only to shown copies of the mod (`~/.config/herdr-app/AGENTS.md:1151-1156`); `shared`/`setShared` = Herdr app-wide state; `on_size_change` = gpui-kit root-element callback with the element's size (`~/.config/herdr-app/AGENTS.md:1281-1284`); `herdr-app check <dir>` = Herdr's mod validator; `tint(color, alpha)` = a theme hex color plus a 2-digit alpha suffix; dotfiles = `~/src/dotfiles/herdr-app/`, the person's live keys and layouts (copied into `setup/` by `tools/sync-setup.sh`); `tools/sync-layout.sh` = regenerates `dg-workbench-layout/keys.json` and its layout from `setup/`; plan-* = other plans in `docs/tasks/`; `machine-io.js` = the shared helper copied into several mods to run commands on the followed machine (see plan-machine-follow); gpui-kit = Herdr's UI toolkit imported by every mod's `main.js`; `run`, `layout()`, `find`, `shared`, `focused` = Herdr host helpers used by dg-tabs and dg-changes (see `dg-tabs/mods/dg-tabs/main.js`).

## Scope

Repo `/home/dobraga/src/herdr-mods`. The session creates branch `feat/powertools-learnings` from `main` before the first task it runs. Only the tasks the Gate picks run. T3 needs T2; T5 needs T4; Gate C needs T4 and T5.

- T1: `dg-tasks/mods/dg-tasks/main.js:69-70` (constants), `:609-623` (`button`, `pills`), `:700-830` (`statusColor`, `clock`, `kindIcon`, `renderList`, `scriptRow`, `taskRow`), the header method it calls at `:603`, new `play.svg`; `dg-tasks/RECIPE.md:17-19,26,61` (docs). Behaviour change: no (looks only).
- T2: `dg-changes/mods/dg-changes/files-model.js:4-8` (MODES, parseMode); `dg-changes/mods/dg-changes/main.js:89-138` (`openFileTab` gets `line`, `query`), `:458-464` (`setMode`), `:775-795` (render: request read beside the reveal), `:1160-1185` (header chips), the mode switch of the body, `init`; `search.js` and `dg-changes/tests/search.test.mjs` moved in with `git mv` from the popup mod (import path fixed), new `search-view.js`; `dg-changes/tests/files-model.test.mjs`; `dg-changes/README.md`, `dg-changes/RECIPE.md:3,11,27` (docs). Behaviour change: yes.
- T3: `dg-tabs/mods/dg-tabs/main.js:118-124` (command loop); `setup/keys.json:50,79`; `dg-workbench-layout/keys.json:50,79` (regenerated); `dg-tabs/RECIPE.md:30` (docs); delete the whole `dg-project-search/` directory (its README and RECIPE go with it); `README.md:23,58` and `dg-file-view/README.md:36` (references). Behaviour change: yes.
- T4: `dg-file-view/mods/dg-file-view/main.js:512` (field), `:2771-2786` (`diffLayoutFor`), `:2853-2860` (root), `:3068-3123` and `:3175` (header order); `dg-file-view/RECIPE.md:11,86`. Behaviour change: yes (layout only).
- T5: `dg-file-view/mods/dg-file-view/main.js:1091-1408` (`load`), `:1460-1471` (`switchMode`), `:3080-3092` (chip state), `dg-file-view/RECIPE.md:35`. Behaviour change: yes.
- T6: `dg-status-bar/mods/dg-status-bar/main.js:533-566` (`pollSys`), `dg-status-bar/mods/dg-status-bar/sysstats.js` (two new exports after `:125`), new `dg-status-bar/tests/sys-poll.test.js`, `dg-status-bar/RECIPE.md:36`. Behaviour change: yes.
- Not touched: `dg-files/**`, `docs/tasks/plan-project-search.md` (history), `setup/main-folders.json` and every layout file, `docs/tasks/plan-session-hibernate.spec.md` (uncommitted, another plan), the dotfiles (Manual step 2 copies the two key lines there).

Prerequisites: HEAD `aa917ce`. `git status --short` is empty for every owned path (2026-12-11); the only dirty files are `docs/tasks/plan-session-hibernate.spec.md` (modified) and `docs/tasks/archive/2026-12-remote-media-preview.md` (untracked), neither owned. Tools on PATH: `bun`, `herdr-app`, `rg`, `cmp`. Baseline 2026-12-11: `bun test` passes for dg-file-view (69), dg-changes (60), dg-tasks (10), dg-status-bar (60), dg-project-search (11, these move to dg-changes in T2), dg-tabs (5); `herdr-app check` passes for all six mods. Open plans naming an owned path: (1) `plan-machine-follow` (checks pass, not closed): its check 15 pins `dg-tasks/mods/dg-tasks/main.js` (`tasksOn(`, `writeOn(`, no `!this.on`), copied here as V3; its check 6 pins `dg-status-bar/mods/dg-status-bar/main.js` (`machine-io.js` import, `forgeFailure(`), copied as V14. It also owns `dg-status-bar/RECIPE.md` and `dg-tasks/RECIPE.md` (machine-io lines, kept) and names `dg-changes` and `dg-tabs` main.js ranges, all implemented. (2) `plan-unify-files-changes` (implemented): owns `dg-changes` main.js, `files-model.js`, RECIPE, and `dg-tabs` main.js and RECIPE; pins `parseMode` falling back to `files`, which T2 keeps. (3) `plan-git-diff` (branch merged into `main`, plan not closed): owns `dg-file-view` main.js and RECIPE; pins the diff layout cache key `(cols, rows, layout)` and the Auto rule `pickLayout`, which T4 keeps. (4) `plan-project-search` (implemented): pins Ctrl+Shift+F to `mod.open:dg-project-search` in `setup/keys.json` and its docs, and cites `dg-file-view/RECIPE.md` (find bar, untouched here); its mod is deleted by T3 and the key changed on purpose, so its pins end here. (5) `plan-orca-top5` (not started, no branch): its T6 owns `dg-file-view` main.js, T10 `dg-tabs` main.js, T12 `setup/keys.json` and `dg-workbench-layout/keys.json`. Merge conflicts only. (6) `plan-session-restore` (implemented): lists `setup/keys.json` and `dg-workbench-layout/keys.json` as regenerated with no diff. No pin. (7) `plan-browser-via-main-pc` (checks pass, not closed): owns `README.md`, edits `:130-131,141` only (docs); T3 edits `:23,58`, no overlap, merge only. (8) `plan-session-hibernate`: cites `dg-tabs/mods/dg-tabs/main.js:161-183` as evidence only. No pin.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Tasks list restyle: header tile and subtitle, segmented filter, card rows with icon tiles, meta chips, tinted Run pill, quiet icon buttons, empty states, RECIPE | medium | mid | Modify `dg-tasks/mods/dg-tasks/main.js`; Create `dg-tasks/mods/dg-tasks/play.svg`; Modify `dg-tasks/RECIPE.md` | - | 1 | V1, V2, V3 |
| T2 Explorer Search mode: `search` in MODES, `takeAsk`, moved `search.js` and its test, `search-view.js`, search state and keys in main.js, `openFileTab` jump, Search chip, request read, tests, docs | high | mid | Modify `dg-changes/mods/dg-changes/files-model.js`; Create `dg-changes/mods/dg-changes/search.js`; Delete `dg-project-search/mods/dg-project-search/search.js`; Create `dg-changes/tests/search.test.mjs`; Delete `dg-project-search/tests/search.test.mjs`; Create `dg-changes/mods/dg-changes/search-view.js`; Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/tests/files-model.test.mjs`; Modify `dg-changes/README.md`; Modify `dg-changes/RECIPE.md` | - | 1 | V4, V5, V6 |
| T3 Tab bar `search` command, Ctrl+Shift+F rebound in both key files, popup mod deleted, references and docs updated | low | cheap | Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `dg-tabs/RECIPE.md`; Modify `README.md`; Modify `dg-file-view/README.md`; Delete `dg-project-search/**` | T2 | 2 | V7, V8, V15 |
| T4 File view: pane width from root `on_size_change`, no 50 ms re-measure, Diff/File chips right of the mode tools, RECIPE | medium | mid | Modify `dg-file-view/mods/dg-file-view/main.js`; Modify `dg-file-view/RECIPE.md` | - | 1 | V9, V10 |
| T5 File view: `modeWanted` and `commitMode`, old body stays until the new one is ready, RECIPE | high | strong | Modify `dg-file-view/mods/dg-file-view/main.js`; Modify `dg-file-view/RECIPE.md` | T4 | 2 | V9, V10, V11 |
| T6 Status bar: `pollDelay`, `sampleFailed`, active-window gate and back-off in `pollSys`, tests, RECIPE | low | cheap | Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/mods/dg-status-bar/sysstats.js`; Create `dg-status-bar/tests/sys-poll.test.js`; Modify `dg-status-bar/RECIPE.md` | - | 1 | V12, V13, V14 |
| T7 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-powertools-learnings.md` | T1, T2, T3, T4, T5, T6 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-powertools-learnings.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && bun test dg-tasks/tests
V2: test -f dg-tasks/mods/dg-tasks/play.svg && rg -q 'mods/dg-tasks/play\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'iconButton\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'segmented\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'KIND_ICON' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'child\(KIND_GLYPH\[r\.kind\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'child\(KIND_GLYPH\.script\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'Glyphs: `▸` script' dg-tasks/RECIPE.md
V3: ! rg -q 'on this computer only|this\.on \? \[\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q '!this\.on\b' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'tasksOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'writeOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'machine-io' dg-tasks/RECIPE.md
V4: bun test dg-changes/tests/search.test.mjs && test -f dg-changes/mods/dg-changes/search.js
V5: bun test dg-changes/tests && herdr-app check dg-changes/mods/dg-changes 2>&1 | grep -q 'check passed'
V6: rg -q '"search"' dg-changes/mods/dg-changes/files-model.js && rg -q 'export function takeAsk' dg-changes/mods/dg-changes/files-model.js && rg -q 'changes-mode-search' dg-changes/mods/dg-changes/main.js && rg -q 'dg-changes\.ask' dg-changes/mods/dg-changes/main.js && rg -q 'from "\./search-view\.js"' dg-changes/mods/dg-changes/main.js && rg -q 'jump = \{' dg-changes/mods/dg-changes/main.js && ! rg -q 'closeOverlay' dg-changes/mods/dg-changes/search-view.js && rg -q 'Files \| Changes \| History \| Search' dg-changes/RECIPE.md
V7: herdr-app check dg-tabs/mods/dg-tabs 2>&1 | grep -q 'check passed' && bun test dg-tabs/tests
V8: test "$(rg -c '"ctrl-shift-f": "dg-tabs\.search"' setup/keys.json)" = 2 && cmp <(sed 's/"layout:main-folders"/"layout:dg-workbench-layout"/' setup/keys.json) dg-workbench-layout/keys.json && ! rg -q 'mod\.open:dg-project-search' setup/keys.json && rg -q 'cmd === "search"' dg-tabs/mods/dg-tabs/main.js && rg -q 'dg-changes\.ask' dg-tabs/mods/dg-tabs/main.js && rg -q 'dg-changes\.ask' dg-tabs/RECIPE.md && git diff --quiet -- dg-workbench-layout/layouts
V9: herdr-app check dg-file-view/mods/dg-file-view 2>&1 | grep -q 'check passed' && bun test dg-file-view/tests
V10: rg -q 'on_size_change' dg-file-view/mods/dg-file-view/main.js && ! rg -q 'diffMeasure' dg-file-view/mods/dg-file-view/main.js && ! rg -q 'diffScroll\?\.viewport_size' dg-file-view/mods/dg-file-view/main.js && rg -U -q 'fv-find-open[\s\S]*fv-diff-whole[\s\S]*fv-mode-diff[\s\S]*fv-open-with-btn' dg-file-view/mods/dg-file-view/main.js
V11: rg -q 'commitMode\(' dg-file-view/mods/dg-file-view/main.js && rg -q 'modeWanted' dg-file-view/mods/dg-file-view/main.js && rg -q 'until the new content' dg-file-view/RECIPE.md && ! rg -q 'this\.mode = nextMode' dg-file-view/mods/dg-file-view/main.js
V12: bun test dg-status-bar/tests && herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed'
V13: test -f dg-status-bar/tests/sys-poll.test.js && rg -q 'window\(\)\?\.active === false' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'pollDelay\(' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'sampleFailed\(' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'export function pollDelay' dg-status-bar/mods/dg-status-bar/sysstats.js && rg -q 'active window' dg-status-bar/RECIPE.md
V14: rg -q 'from "./machine-io.js"' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'forgeFailure\(' dg-status-bar/mods/dg-status-bar/main.js && ! rg -q 'exec\("python3", \[helper, "sync"\]' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'machine-io' dg-status-bar/RECIPE.md
V15: test ! -e dg-project-search && ! rg -q 'dg-project-search' README.md dg-file-view/README.md dg-tabs dg-changes setup dg-workbench-layout/keys.json
```

V8 uses bash process substitution; the session runs checks with `bash -c`.

## Diagram

```mermaid
flowchart LR
  K["Ctrl+Shift+F<br/>keys.json: dg-tabs.search"] --> T["dg-tabs nextCommand 'search'"]
  T -->|panel-body has 'changes'| S["layout.select changes + layout.show panel<br/>setShared dg-changes.ask {mode:'search', at}"]
  T -->|no 'changes' child| P["nothing happens (no popup)"]
  S --> C["dg-changes render: takeAsk -> mode 'search'<br/>timers 150 and 450 ms -> search field focus"]
  C --> R["rg / git grep (search.js, moved from the popup mod)"] --> O["Enter: openFileTab kind file + jump {line, query}"]
```

## Decisions

1. **Tasks takes the look, not the code.** Upstream Quick Actions is an 820 px dialog (`packages/quick-actions/RECIPE.md:9`); Tasks is a 368 px side panel (`setup/main-folders.json`, `panel` size `px: 368`). T1 keeps every Tasks behaviour and changes only how rows, the header and the filter are drawn. Sizes are scaled down for the panel width (tile 28 px instead of 36). No upstream text is copied, so `NOTICE` does not change.
2. **Search is a mode of dg-changes, not a separate stack child.** plan-unify-files-changes already made Files a mode, and the tab bar's Explorer button is on only while `body.active === "changes"` (`dg-tabs/mods/dg-tabs/main.js:413-422,468`). As a mode, Search keeps that button lit and needs no layout edit.
3. **The popup mod is removed, not kept as fallback (user decision).** Explorer Search replaces it. Its code is reused by moving: T2 runs `git mv` of `search.js` (pure, exports `:14-111`) and its test into `dg-changes`; T3 deletes the rest of `dg-project-search/`. No copy exists, so nothing to keep in sync. T2 still ports the search flow from the popup's `main.js`, so the mod must exist while T2 runs (T3 needs T2). The view is new code in `search-view.js`, built like `history-view.js` (render only, handlers passed in).
4. **The key goes through dg-tabs.** `<mod>.<command>` reaches shown copies only (`~/.config/herdr-app/AGENTS.md:1151-1156`), and the panel is often hidden. dg-tabs is always shown and already runs a `nextCommand()` loop (`dg-tabs/mods/dg-tabs/main.js:118-124`). Upstream instead keeps a zero-height copy of the search mod in every layout (`packages/project-search/RECIPE.md:23`, `mods/project-search/main.js:113-128`); rejected, it needs a new block in the dotfiles layout and both generated copies.
5. **The request is shared state with a timestamp**, `shared("dg-changes.ask") = {mode: "search", at: Date.now()}`, read in render like `files-tabs.reveal` (`dg-changes/mods/dg-changes/main.js:780-795`). `takeAsk(ask, {lastAt, now})` (pure, in `files-model.js`) returns the ask only when `ask.mode` is in MODES, `ask.at > lastAt` and `now - ask.at < 5000`, so a stale value kept in `shared.json` never flips the mode at startup and a copy that first starts within 5 s of the request still gets it.
6. **The file view gets its width from its root.** Today `diffLayoutFor` reads the diff list's own scroll viewport (`dg-file-view/mods/dg-file-view/main.js:2772`). That width is 0 on the first frame, so rows are wrapped at the default 100 or 50 columns (`diff-layout.js:51-52`) and wrapped again after a 50 ms timer (`main.js:2781-2784`). Each recompute bumps `diffVersion`, which changes the list id (`main.js:2779,3391`). Upstream Git Diff sizes from the root (`packages/git-diff/mods/git-diff/main.js:1347`, width divided by zoom at `:815`). The root `v_flex` (`main.js:2853`) exists in every mode, so the width is known before the diff arrives. Width = `size.width / (Number(settings()?.zoom) || 1)`, as `media-ui.js:155` does.
7. **The Diff/File chips move to a fixed spot.** The header is right-anchored after the path (`main.js:3032-3036`, `flex_1`). Today the Diff/File group (`:3080-3092`) sits left of the diff-only groups (`:3093-3123`) and right of Find (`:3068-3079`), so it shifts on every switch. Placed right after all mode-specific groups and just before "Open with" (`:3175`), only items that do not change with the mode lie to its right (Open with, Pin, Terminal, Reload).
8. **Old content stays until the new content is ready (T5).** `switchMode` (`main.js:1460-1471`) sets `this.mode` at once, and `load` frees the editor before the first git call (`:1127-1133`). It then runs up to six sequential execs (`:1134-1211`), with "Loading diff…" alone on screen (`:3428`). The file branch clears the diff first (`:1224`). T5 adds `this.modeWanted` (the chips show it at once) and a `commitMode(mode)` helper. `commitMode` frees the other mode's data and sets `this.mode` only at each point where the new mode's content or error is stored, after the `seq` check.
9. **Status bar: gate and back-off only.** Upstream reads only while `window()?.active` (`packages/machine-stats/mods/machine-stats/main.js:81-84,123`). After a failure it waits `interval × 2^fails`, at most 5 min (`:33,144-147`). Ours polls every 1.5 s with no such gate (`dg-status-bar/mods/dg-status-bar/main.js:265,533-566`) and swallows errors (`:564`).

## Alternatives considered

- Upstream's model for the diff (File Editor has no diff mode; it marks changed lines in a ruler at the right, `packages/file-editor/RECIPE.md:9`, `mods/file-editor/diff.js:1-5`; diffs open in a separate Git Diff pane): rejected for now. It removes the switch but changes the workflow plan-git-diff just built. A change ruler in the code view can come later.
- Keep the 50 ms re-measure and only delay the first draw: rejected, the width would still come from a list that has not been drawn yet.
- Draw both modes and hide one: rejected, it keeps a CodeEditor and a virtual list alive per tab and doubles the load work.
- Keep the popup mod as the fallback when there is no Explorer: rejected by the user. It would keep a second search UI and a copy of the code to maintain.
- Search as its own panel-body child with chips copied from the Explorer (upstream): rejected, see Decision 4. It also needs dg-tabs to treat `search` as part of Explorer (`dg-tabs/mods/dg-tabs/main.js:245-249,414`).
- One shell script per machine for the status bar (`packages/machine-stats/mods/machine-stats/parse.js:19-54`): would cut the 4+ exec and read calls per sample (`dg-status-bar/mods/dg-status-bar/sysstats.js:109-125`), but it rewrites the segment registry. Open question, default no.

## Non-goals

- Replace, undo, include and exclude filters in Search (upstream `packages/project-search/RECIPE.md:9,15`).
- Keeping the scroll position across File/Diff (upstream Git Diff does not do it either).
- Changing the diff font metrics (Open question).
- Any popup search or fallback for a layout with no Explorer.
- Arrow-key selection and a search field in Tasks (Open question).
- Gating `pollMedia` and `syncForge` on the active window.

## Risks

- Ctrl+Shift+F depends on dg-tabs and an Explorer (`changes` child of `panel-body`) in the layout. With either missing, nothing happens, by decision (no fallback) [ACK: every layout in `setup/` has both; Manual step 2].
- The popup mod is deleted at T3. The symlink `~/.config/herdr-app/mods/dg-project-search` lives outside the repo and dangles until Manual step 2 removes it. Nothing else imports the moved `search.js` (`rg -n 'dg-project-search' --glob '!docs/**' --glob '!dg-project-search/**' --glob '!.git/**'` lists only README.md, dg-file-view/README.md and the two key files, 2026-12-11).
- The focus request may arrive before the panel is drawn. The view retries the focus at 150 ms and 450 ms, as upstream does (`packages/project-search/mods/project-search/main.js:54-55`) [UNVERIFIED: Manual step 2].
- `on_size_change` width at a zoom other than 1 [UNVERIFIED: Manual step 3 at 125 %].
- T5 touches every exit of `load()`. A missed exit leaves `modeWanted` set and the old body shown. Mitigation: `commitMode` also runs in the `catch`/`finally` path of the spawn when `seq` still matches [UNVERIFIED: Manual step 3].
- dg-changes `main.js` grows by the search state and keys. The rendering goes to `search-view.js` to limit that.
- T1 uses `workspace-chrome` svgs (`mods/workspace-chrome/*.svg`); if that mod renames them the icons go blank and `herdr-app check` does not notice [ACK: they exist today, Manual step 1].

## Rollback

`git revert` the task's commit. Every task stands alone except T3, which needs T2 (T5 needs T4). Reverting T3 restores the popup mod directory and the old key, but the T2 move must be reverted too to get `search.js` and its test back. By hand: recreate the symlink `ln -s ~/src/herdr-mods/dg-project-search/mods/dg-project-search ~/.config/herdr-app/mods/dg-project-search` and undo the dotfiles `keys.json` change (Manual step 2).

## Context

Upstream (clone of `5053881`, read-only, not run):
- Quick Actions rows: card `px(12) py(10) gap(12) rounded(10)`, border `accent` when selected else `border`, bg `hover`/`surface` (`packages/quick-actions/mods/quick-actions/list.js:91-101`). Icon tile 36 px `rounded(10)` with `tint(accent, "1f")` and a 17 px svg (`list.js:59-60`). Meta chips: h 20, px 7, `rounded(5)`, bg `background`, border, 11 px icon and text (`list.js:24-29`). Job chip tinted by state (`list.js:41-52`). Run pill: `tint(accent, "1a")`, icon + "Run", hover `"33"` (`list.js:73-81`). Quiet 26 px icon buttons with hover bg (`ui.js:44-49`). `tint()` (`ui.js:11`). Segmented control (`ui.js:77-89`). Empty state: tile, title, hint, two buttons (`list.js:104-116`). Header: 32 px tile, title, dim subtitle "Run on <machine> · <folder>" (`list.js:118-141`). Search field and footer key hints (`list.js:143-159`). Picture: `packages/quick-actions/preview.png`.
- Project Search: a panel child `search` of the Files/Changes stack plus a zero-height keys-only copy (`packages/project-search/RECIPE.md:3,13,23`; `mods/project-search/main.js:17-21,113-128,191-210`); results grouped by file with counts, foldable, case/word/regex toggles, replace row (`RECIPE.md:9`, `preview.png`). Keys: `packages/project-search/keys.json:2-5`.
- Git Diff: root `on_size_change` (`packages/git-diff/mods/git-diff/main.js:1347`), width ÷ zoom (`:815`), Auto = wide pane and widest line fits half (`:806-811`), metrics from the terminal font size (`:71-81`).
- File Editor: no diff mode; change ruler (`packages/file-editor/RECIPE.md:9`, `mods/file-editor/main.js:1702`).
- Machine Stats: see Decision 9; also stale figures dropped after 3 min and last numbers kept dimmed with the error (`packages/machine-stats/mods/machine-stats/main.js:20-22,148-149`), load colors at 70 % and 85 % (`stats-row.js:44-45`).

Ours:
- Quick Actions equivalent is `dg-tasks` (saved commands, prompts, sets and detected scripts with a run button: `dg-tasks/README.md:7`, `main.js:781-811`). `dg-new-menu` only starts agents or spaces (`dg-new-menu/README.md:5`), and `dg-workspace-chrome` is the sidebar header and footer (`dg-workspace-chrome/README.md:5`).
- Tasks today: every action is a bordered button with a text glyph (`dg-tasks/mods/dg-tasks/main.js:609-614`, `★ ▶`), the kind icon is a text glyph (`:715-719`, `KIND_GLYPH :70`), the filter chips wrap to two lines (`:721-722,745-746`), and rows are flat (`:783`, `:801`). Picture: `dg-tasks/preview.png`.
- Search popup (deleted by T3; code read before T2 moves it): `dg-project-search/mods/dg-project-search/mod.json:2-10` (760 px popup), `main.js:27-80` (`openFileTab` with `jump`), `:202-345` (search flow), `:474-490` (`on_key_down`), `:199` (`closeOverlay`); bound in `setup/keys.json:50,79`.
- Explorer: `files-model.js:4-8`, `main.js:458-464,1167-1169`; dg-tabs command loop `dg-tabs/mods/dg-tabs/main.js:118-124`; Explorer root `on_key_down` `dg-changes/mods/dg-changes/main.js:1151`.
- File view metrics differ by mode: code 13 px with 20.94 px rows (`dg-file-view/mods/dg-file-view/main.js:257-258`), diff 12.5 px with 20 px lines (`main.js:3384`, `diff-layout.js:3-4`).
- Already taken from upstream Git Diff (no new work here): word marks, split, gaps, stage hunk (plan-git-diff, merged).

Findings that need no code (for reference when touching these mods later):
- A Herdr dialog sized by its content needs no `height` in `mod.json`; a height there is fixed, so cap the root instead (`packages/quick-actions/RECIPE.md:31`). Our search popup set `height: 0.8` (`dg-project-search/mods/dg-project-search/mod.json:9`, before T3 deletes it); the Explorer panel has no such setting.
- A draw is stopped at 50 ms; upstream draws search results in pages of 100 rows for that reason (`packages/project-search/mods/project-search/main.js:45-49`). Our search caps at 500 matches (`dg-project-search/mods/dg-project-search/search.js:14` before T2, then `dg-changes/mods/dg-changes/search.js:14`); T2 keeps that cap.
- Copies of a mod with the same props share `localStorage` (`packages/project-search/mods/project-search/main.js:84`, `~/.config/herdr-app/AGENTS.md:1276`): the Explorer's stored mode is shared by every Explorer copy.
- Upstream Machine Stats drops figures older than 3 min so a sample saved before a restart never shows as current (`packages/machine-stats/mods/machine-stats/main.js:20-22`). Our `sys.stats` is also kept in shared state; the same stale-guard could follow T6.
- Upstream Quick Actions is itself adapted from another MIT project (`packages/quick-actions/RECIPE.md:27`); nothing is copied here, so `NOTICE` is unchanged.
- Research: 6 explorers started. Explorers 1, 2, 3, 4 and 6 answered. Explorer 3 said upstream project-search has no `main.js`; wrong, the planner read it (931 lines). Explorer 5 sent no reply; the planner read the file-view code directly. No consultant: the planner runs on the strong tier.

## Task detail

### T1

1. Add near the top of `main.js`: `const tint = (c, a) => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? c + a : c);` and `const KIND_ICON = { script: "mods/workspace-chrome/file-text.svg", command: "mods/workspace-chrome/terminal.svg", set: "mods/workspace-chrome/layers.svg" }` (these svgs ship with Herdr: `~/.config/herdr-app/mods/workspace-chrome/`). Keep `KIND_GLYPH`: text labels in dropdowns still use it (`:880,922,964-965`).
2. Create `play.svg`: 24×24 viewBox, `fill="currentColor"`, one triangle path `M8 5v14l11-7z`.
3. New methods: `iconButton(id, iconPath, tip, onClick, color)` = 24 px square, `rounded(6)`, no border, hover `bg(t.hover)`, svg 13 px in `color ?? t.muted`, `on_mouse_down` stop propagation as `button` does. `runPill(id, running, onClick)` = h 24, px 8, gap 5, `rounded(7)`, bg `tint(t.accent, "1a")`, text `t.accent` 12 px medium, hover bg `tint(t.accent, "33")`, child `play.svg` 11 px (or "◌" while running), then "Run". `segmented(id, options, value, pick)` = upstream shape (`ui.js:77-89`): frame `p(3) gap(2) rounded(8) bg(background) border`, item h 24, px 9, on = `bg(raised)` + semibold + border `input`. `meta(iconPath, text)` = h 18, px 6, `rounded(5)`, bg `background`, border `border`, svg 10 px `t.dim` (optional), text 10.5 px `t.muted`.
4. `kindIcon` returns a 28 px tile: `rounded(8)`, bg `tint(color, "1f")`, centered svg 14 px in `color` (the status color, `:703-707`). Prompts keep the agent logo `image()` inside the tile. `inboxRow`/`nextRow` keep their 13-14 px sizes: pass a `small` flag that returns the bare icon as today.
5. `taskRow` and `scriptRow`: card `mx(8) px(10) py(8) gap(10) rounded(9) border_1 border_color(t.border) bg(t.surface ?? t.raised)`, hover border `t.input`, with `my(3)` between cards. Left the tile; middle `v_flex flex_1 min_w(0) gap(4)`: name (13 px semibold, truncate, `t.working` while running) and a wrapping chip line. Task chips: schedule text (`sub` today) with `clock.svg`, then the detail truncated to 40 chars. Script chips: source (npm, make, …), then the command preview. Right: `runPill`, then `iconButton` pin (`mods/workspace-chrome/pin.svg`, `t.accent` when pinned) and schedule (`clock.svg`, `t.ansi2` when scheduled) for tasks and scripts alike; current handlers unchanged. The chip source (npm, make, …) is the field the row already prints as its source label.
6. Filter chips (`:745-746`) become one `segmented` row; the label "Scheduled" may be shortened to "Sched." only if the row overflows at 368 px; otherwise keep the labels. The options and the `pick` handler are the existing filter chips' own (`:745-746`), unchanged.
7. Header (the method called at `:603`): a 26 px tile with `mods/dg-tasks/tasks.svg` in `tint(t.accent,"1f")`, title "Tasks" 14 px semibold, a dim 11 px subtitle `<machine or "This computer"> · <folder basename>` (from `this.on` and `this.folder`), then the existing `+` button. Empty "No tasks for this folder yet." becomes a centred block: tile, the same sentence, and a solid "New task" button calling the existing `+` handler.
8. RECIPE: update `:17-19` (filter is a segmented control; rows are cards with an icon tile, chips and a Run pill), `:26` (tile tint), `:61` (art: `play.svg`, workspace-chrome svgs; glyphs only in dropdown labels).

### T2

1. `files-model.js`: `MODES = ["files", "changes", "history", "search"]`; add `export function takeAsk(ask, { lastAt = 0, now = Date.now() } = {})` per Decision 5 (returns `ask` or `null`; non-object, missing `at`, unknown mode → `null`).
2. Move the engine and its test, no copy: `git mv dg-project-search/mods/dg-project-search/search.js dg-changes/mods/dg-changes/search.js` and `git mv dg-project-search/tests/search.test.mjs dg-changes/tests/search.test.mjs`. In the moved test change the import on line 7 from `../mods/dg-project-search/search.js` to `../mods/dg-changes/search.js`. `search.js` itself is not edited (V4). Do not touch the rest of `dg-project-search/`: the popup's `main.js` is read for the port below, and T3 deletes the directory.
3. `search-view.js`: header comment like `history-view.js:1-25`; single export `searchBody({ s, t, input, onPick, onToggle, onFold })`. It draws the query field (`Input.new(input)`), three toggles `Aa`, `ab`, `.*` (case, word, regex), a summary line "N results in M files" (or the error, or "Type at least 2 characters"), and the results grouped by file. A file row: chevron, name, dim dir, count badge, click folds. A match row: line number right-aligned in `t.dim`, text with the hit highlighted via `highlightRanges` (from `./search.js`). The row under `s.cursor` is filled `t.selected`. Handlers are passed in, as `history-view.js` does. Sizes: query field h 28, px 8, `rounded(6)`; toggles 24 px squares; file row h 24; match row h 22, 12 px text, mono font as the code view; summary line 11 px `t.dim`.
4. `main.js`:
   - In `init`, panel copies only: `this.search = { query: "", matchCase: false, word: false, regex: false, results: null, error: null, cursor: 0, folded: new Set(), seq: 0 }`, `this.searchInput = InputState.new({ placeholder: "Search in project" })` with `change` → debounce 150 ms, and `this.askAt = 0`.
   - Port `scheduleSearch`, `runSearch`, `apply`, `currentRow`, `move`, `toggle` from `dg-project-search/mods/dg-project-search/main.js:202-345` (logic) and its `on_key_down` at `:474-490` (read both before porting; the old mod still exists while T2 runs). Same rg/git-grep args, ignore rules from `files-tabs.settings`, `MIN_QUERY` 2, 10 s timeout. The cwd and `on` come from dg-changes's own `location()` (`main.js:69`). `search.js` exports used: those the popup's main.js imports (its import line).
   - Keys: extend dg-changes's existing root `on_key_down` (`dg-changes/mods/dg-changes/main.js:1151`, today it only handles Esc for `this.typing`) with a branch active only while `this.mode === "search"`: Up/Down move, Enter opens. Esc clears a non-empty query; with an empty query it focuses `this.askPane` with `run("pane.focus", { pane })` when set, and does nothing when unset (a manual Search chip click). The 150 ms `change` debounce runs `scheduleSearch` only while `this.mode === "search"`.
   - `askPane` is reset to `null` whenever the mode is changed by the chip (`setMode`), so a later Esc never returns to a stale pane.
   - `openFileTab` (`:89`) takes optional `line, query`. When `line` is set it writes `jump = { path, line, query, seq: Math.max(Date.now(), (slot.jump?.seq ?? 0) + 1) }` on the existing, reused or new slot, as `dg-project-search/main.js:46-77` does. A reused slot is always re-written so the jump lands.
   - Render: next to the reveal block (`:780-795`), `const ask = takeAsk(shared("dg-changes.ask"), { lastAt: this.askAt })`. If set: `this.askAt = ask.at`, `this.askPane = focused()?.pane ?? null`, mode `search` set in memory only (not through `setMode`), then `cx.timer.after(150, …)` and `cx.timer.after(450, …)` each call `this.searchInput.focus()`.
   - Header: 4th chip `chip("changes-mode-search", "Search", searchMode, (cx) => this.setMode("search", cx))`. Search mode body = `searchBody(...)`, replacing the branch bar, lists and commit box as History does. `setMode` (`dg-changes/mods/dg-changes/main.js:461`) skips `localStorage.setItem(MODE_KEY, …)` when the mode is `"search"`, and the ask never writes it; the stored mode stays the last of files/changes/history, so a restart never opens in Search.
5. Tests in `files-model.test.mjs`: `parseMode("search") === "search"`; `parseMode("x") === "files"`; `takeAsk` returns the ask for `{mode:"search", at: 20}` with `lastAt 10, now 25`; returns null when `at <= lastAt`, when `now - at >= 5000` (`at 20, now 6000`), for `{mode:"bogus"}`, for `null`, and for a missing `at`. The moved `search.test.mjs` runs unchanged apart from its import (V4).
6. Docs: README Usage gets Search (Ctrl+Shift+F, Enter opens at the line, Esc back to the terminal). RECIPE `:3`, `:11` (`Files | Changes | History | Search`), `:27` (mode values), and a new "Search mode" bullet naming `search.js`, `search-view.js` and `dg-changes.ask`. Do not name the removed popup mod there (V15).

### T3

1. `dg-tabs/mods/dg-tabs/main.js` command loop (`:121-123`): `if (cmd === "search") { const body = find(layout(), "panel-body"); if (body?.children?.some((c) => c.id === "changes")) { run("layout.select", { stack: "panel-body", child: "changes" }); run("layout.show", { id: "panel" }); setShared("dg-changes.ask", { mode: "search", at: Date.now() }); } }`. No `else`: with no `changes` child nothing happens (no popup). `find` is defined at `dg-tabs/mods/dg-tabs/main.js:48`; use it, no inline fallback.
2. `setup/keys.json:50` and `:79`: `"ctrl-shift-f": "dg-tabs.search"`. Then run `tools/sync-layout.sh` (regenerates `dg-workbench-layout/keys.json`; the layout it also writes is unchanged, so git shows no diff there).
3. Docs: `dg-tabs/RECIPE.md:30` adds the `search` command, which sets `dg-changes.ask`, and says nothing happens without an Explorer. Do not name the removed popup mod.
4. Remove the popup mod: `git rm -r dg-project-search` (the directory, including its README and RECIPE, so none of their lines are edited; T2 already moved `search.js` and its test out). Then update the remaining references (list with `rg -n 'dg-project-search' --glob '!docs/**' --glob '!dg-project-search/**'`): delete the table row `README.md:23`; reword `README.md:58` so Ctrl+Shift+F is Explorer Search in `dg-changes`; reword the last sentence of `dg-file-view/README.md:36` to "Used by Explorer Search (`dg-changes`)". Re-run the `rg` and `test ! -e dg-project-search` (V15). Ctrl+Shift+F stays `dg-tabs.search` (step 2). The symlink in `~/.config/herdr-app/mods/` is outside the repo: Manual step 2.

### T4

1. Root `v_flex` (`main.js:2853`): `.on_size_change((size, cx) => { const w = size.width / (Number(settings()?.zoom) || 1); if (Math.abs(w - this.diffWidth) >= 1) { this.diffWidth = w; cx.notify(); } })`. Comment at `:512`: "pane width in logical px, from the root (0 until the first layout)".
2. `diffLayoutFor` (`:2771-2786`): `const width = this.diffWidth;` and delete the `viewport_size` read, the `width > 0` store and the `diffMeasure` timer block. `resolveDiffLayout` is unchanged (it already reads `this.diffWidth`).
3. Header: move the Diff/File `.when(...)` block (`:3080-3092`) to just before the `.when(!slot.on, …)` "Open with" block (`:3175`), after the PDF Page/Text block. No other change to the chips.
4. RECIPE `:11`: new right-side order (Save, Find, Unified/Split/Auto, Whole file, Code/Preview, Page/Text, Diff/File, Open with, Pin, Terminal, Reload) and "the Diff / File switch keeps its place in both modes". `:86`: the width comes from the pane (root `on_size_change`, ÷ zoom), so Auto decides once.

### T5

1. `switchMode(next, cx)`: keep the resets of `mdPreview`, `svgPreview`, `openWithManual`, `dirty` and `saveError`. Set `this.modeWanted = next` (not `this.mode`), then call `this.load(slot, cx, { force: true, mode: next })`. Initialise `modeWanted = null` in `init` and reset it where `targetKey` changes (`:2814-2829`).
2. `load(slot, cx, { force, mode: want })`: `const mode = want ?? this.effectiveMode(slot)`.
3. `commitMode(mode)`: when `mode` is `diff`, free `this.code`, `markdownText`, `mediaMode`, `mediaData`, `unsupported` and set `openWithManual = false` (the lines now at `:1127-1133`). Otherwise call `this.clearDiff()` (now at `:1224`). In both cases, then `this.mode = mode` and `this.modeWanted = null`.
4. Scope is `load()` only (about `:1091-1408`). Remove the unguarded early frees and move them into `commitMode`: `this.error = null` at `:1098`, the open-with frees at `:1109-1115`, the diff frees at `:1127-1133` and `this.clearDiff()` at `:1224`. Then call `commitMode(mode)` after each `seq` check, just before the branch stores its result: the diff branch before `this.clearDiff(); this.error = "Not a git repository"`, before the unchanged-text early return (`:1194`) and before `setDiff`/`clearDiff` (`:1212-1214`); the file branch before every assignment in `load()` to `this.code`, `this.markdownText`, `this.mediaMode`, `this.mediaData`, `this.unsupported`, `this.openWithManual` or `this.error` that follows a `seq` check (list them with `rg -n 'this\.(code|markdownText|mediaMode|mediaData|unsupported|openWithManual|error) =' dg-file-view/mods/dg-file-view/main.js` and cover each); each nested guarded `this.error =` line gets its own `commitMode(mode)` right before it; the `catch` of the spawn too when `seq === this.loadSeq`. The `open-with` branch commits at once (it is local and instant).
5. Chips: Diff/File active state uses `(this.modeWanted ?? mode)`. Every other `mode`-based render choice keeps using `effectiveMode` (the shown mode).
6. RECIPE `:35`: "Diff / File switch in place; the current content stays on screen until the new content is ready."

### T6

1. `sysstats.js`: `export function pollDelay(fails, intervalMs, maxMs = 300000) { return fails > 0 ? Math.min(maxMs, intervalMs * 2 ** fails) : intervalMs; }` and `export function sampleFailed(s) { return !s || (s.cpu == null && s.mem == null && s.disk == null); }`.
2. `pollSys` (`main.js:533`): after the `showSystem`/busy/checking guard, `if (window()?.active === false) return;` (placed first, before `scanDisk`). Keep `sysFails` (0) and `sysNextAt` (0) on the instance and reset both when `on` changes (`:539-542`). Skip while `Date.now() < this.sysNextAt` (back-off also applies while the popup is open). After `readStats`, if `sampleFailed(s)`: `this.sysFails++`, keep the previous `sys.stats` (no `setShared`), and set `this.sysNextAt = Date.now() + pollDelay(this.sysFails, cfg.sysInterval * 1000)`. Else reset `sysFails` and publish as today. Import `pollDelay, sampleFailed` from `./sysstats.js`. The `unames` early return (`:546-552`) is not a failure and does not count. A thrown error also counts as a failed sample: put the accounting (`sysFails++`, same `sysNextAt`) inside the existing `catch` (`:564`), not in a new one. A failed sample does not touch `this.sysPrev` or `this.sysHist`, so the next good sample keeps its baseline. A first sample with `cpu: null` and a non-null mem or disk is not a failure.
3. RECIPE `:36`: "only while Herdr is the active window; after a failed sample (no CPU, memory or disk) it waits 2^n × the interval, at most 5 min, and keeps the last figures".

## Tests

- T1: n/a for new unit tests (render code; `main.js` imports gpui-kit, which bun cannot load). V1 re-runs the existing tests, V2 asserts the structure, V3 the machine-follow pin.
- T2: `files-model.test.mjs` cases in Task detail T2 step 5 (happy path and the stale, unknown and malformed edge cases). V4 proves the move (moved test passes, file in place); V15 proves the removal.
- T3: n/a (a dg-tabs command, key files and a directory delete; no pure logic). V7 re-runs the dg-tabs test, V8 checks the keys and the regenerated copy, V15 the removal.
- T4: n/a for new tests (render wiring). V9 re-runs `diff-layout.test.mjs`, which pins `colsFor`/`pickLayout`, unchanged. V10 asserts the wiring and the order.
- T5: n/a (async UI flow in `main.js`); V9, V11 and Manual step 3.
- T6 (run by V12, file asserted by V13): `dg-status-bar/tests/sys-poll.test.js` (`bun:test`): `pollDelay(0, 3000) === 3000`, `pollDelay(1, 3000) === 6000`, `pollDelay(10, 3000) === 300000`. `sampleFailed(null)` and `sampleFailed({cpu: null, mem: null, disk: null})` are true; `sampleFailed({cpu: 0, mem: null, disk: null})` is false (0 % is a value).

## Manual steps

Validated by checks only until these run (UI changes, NOT tested live by the workers).

1. Tasks (after T1): open the Tasks panel at its default 368 px. Cards, tiles, chips and the Run pill fit with no overflow. The filter is one row. Run, pin and schedule still work. Switch to a light theme and check contrast.
2. Search (after T2, T3): remove the symlink `rm ~/.config/herdr-app/mods/dg-project-search` (it points to the repo directory and lives outside the repo) and restart Herdr. Copy `"ctrl-shift-f": "dg-tabs.search"` into both sections of `~/src/dotfiles/herdr-app/keys.json` (lines 50 and 79). Then, with the panel hidden, press Ctrl+Shift+F in a terminal: the Explorer opens on Search with the field focused. Type, arrow down, Enter: the file opens at the line. Esc in the field returns to the terminal. The tab bar's Explorer button stays lit. Repeat in a file tab and in a remote space. Restart Herdr: Search does not open by itself, and no popup mod is listed.
3. File view (after T4, then T5): on a modified file, switch File → Diff → File several times, locally and in a remote space. Expected: the Diff/File switch does not move; the diff is never drawn in one layout and redrawn in another; with T5, no empty "Loading…" body in between. Repeat at Herdr zoom 125 %: lines wrap at the pane edge.
4. Status bar (after T6): watch the CPU figure, then focus another app for 10 s; it stops changing and resumes on return. Disconnect a remote that the space follows: the figures stay and are retried less and less often.

## Todo

- [x] T1 Tasks restyle (V1, V2, V3)
- [x] T2 Explorer Search mode, search engine moved in (V4, V5, V6)
- [x] T3 Ctrl+Shift+F through dg-tabs, popup mod deleted (V7, V8, V15)
- [x] T4 File view width and chip order (V9, V10)
- [x] T5 File view keeps old content (V9, V10, V11)
- [x] T6 Status bar gate and back-off (V12, V13, V14)
- [x] T7 Verify and close (V1-V15)
- [ ] Manual steps 1-4 (live)

## As built

Planner: opus/high, 266767 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/9/3 (round 2: 0/5/-, open at the gate)

Deviations (all validated by checks only, NOT tested live):
- User decision after review: `dg-project-search` removed (no popup fallback); T2 moved `search.js` and its test instead of copying; T3 deleted the mod.
- T5: `load()` falls back to `want ?? this.modeWanted ?? effectiveMode`; `switchMode` guard compares against `modeWanted`; the Markdown/SVG preview reset moved into `commitMode` (no flash to code during a Diff load); local media and binary files commit when their own loading starts; `finally` has a `modeWanted` safety net.
- T6: the active-window gate sits after the `sysBusy`/`checking()` guard, before `scanDisk`.
- T1: `iconButton` has an unused `tip` argument (no tooltip API); `clock()` is now unused.
- T2: extra search state fields (`busy`, `rev`, `version`, `reveal`, `scroll`); Alt+c/w/r toggles; folding skips matches on Up/Down.
- Person still to do: Manual steps 1-4, `rm ~/.config/herdr-app/mods/dg-project-search`, copy the key line into the dotfiles keys.json.


## Baseline
```text
aa917ce7990949506fdfa7207c4c0d00a36ac0a6
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-powertools-learnings.md
```
