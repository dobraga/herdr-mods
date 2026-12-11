# Plan: pick the rail layout or the right-panel layout in Settings

Status: done 2026-12-11; V1-V3 pass, user live-tested the right-panel layout, owns check skipped (later commits 92175e7..d5178d9 touched other files).

## Goal

Two layouts ship. Left rail (today's, the default): every tool on the left rail. Right panel (before the rail work): Spaces and agents on the left, the tools as icons at the right end of the tab bar, opening a panel on the right. A Settings row switches them without a restart.

## Approach

The shapes differ in structure, so each is its own layout file and the setting switches layouts. dg-nav learns the second shape, so everything that opens a view through it works in both.

```mermaid
flowchart LR
  S[Settings: Style > Layout row] -- layout.switch --> A[Left rail layout]
  S -- layout.switch --> B[Right panel layout]
  A --> N[dg-nav: rail shape, side bar on the left]
  B --> M[dg-nav: strip shape, panel on the right]
  N & M --> V[nav.view: same contract for Changes, PRs, Inbox, tabs, status bar]
```

- Two layout files, not one with a Herdr layout option: options only hide or resize blocks, so one file would run every tool twice (double polling).
- dg-nav draws the right-panel strip, not the old dg-tabs panel buttons: with those, Quick Open, the PR button, Inbox actions and Git chips would call a nav that drives nothing.
- The setting is the active layout itself: no new settings file; Herdr remembers it across restarts.
- Dashboard, Usage and Skills open as page tabs in both layouts.

## Steps

- T1 dg-nav drives either shape; strip drawn in the right-panel layout
- T2 Right-panel layout file, its keys, sync, install and docs
- T3 Layout row on the Settings Style page switches live

## Tests

- V1 dg-nav model tests for both shapes pass; mod check passes.
- V2 Layout tests for both files pass; copies, keys and scripts in sync.
- V3 Settings helper tests pass; mod check passes.
- Manual: switch both ways from Settings, no restart, terminals kept.
- Manual: every strip icon, pin, key and the panel in the right-panel layout.
- Manual: restart keeps the chosen layout; the rail layout unchanged.

## Risks

- Your live window runs your dotfiles `main-folders`, an old right-panel file needing the retired panel buttons. Install these layouts and merge the new keys section first.

## Open questions

- Gate: the right-panel layout is the one before commit 92fdd96 (what `main` ships), not the one just before 11c1c7c, which already had everything on the left rail. Its tools sit as icons at the right end of the tab bar and open a closable panel on the right. Is that the layout you mean?
- Layout row on the Settings Style page; Herdr's own layout picker also lists both. Default: yes.
- File names: right-panel = rail name + `-panel` (`dg-workbench-layout-panel`, personal `main-folders-panel`). Default: yes.
- Strip shows icons with tooltips, like the rail, not text labels. Default: yes.
- In the right-panel layout `Ctrl+Space 1` (Spaces) returns to Terminals and `Ctrl+Space 0` folds the right panel. Default: yes.
- Copy the new layout and keys into dotfiles too. Default: no, outside this repo.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `herdr-app` = its CLI (`check <mod dir>` prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; dg-nav = the navigation mod (rail or strip); dg-tabs = the tab bar; dg-settings = the Settings overlay; dg-spaces and dg-agents = the Spaces and agent lists; dg-changes, dg-prs, dg-tasks, dg-inbox = the Changes, PRs, Tasks and Inbox views; dg-status-bar = the bottom bar; dg-workspace-chrome = the sidebar toggle chrome; Quick Open = the `ctrl-p` file picker; layout = a JSON window tree in `~/.config/herdr-app/layouts/<name>.json`; layout A = the left-rail layout (`setup/main-folders.json`, gallery copy `dg-workbench-layout/layouts/dg-workbench-layout.json`); layout B = the right-panel layout this plan adds (`setup/main-folders-panel.json`, gallery copy `dg-workbench-layout/layouts/dg-workbench-layout-panel.json`); gallery copy = the file `tools/sync-layout.sh` writes into `dg-workbench-layout/` from `setup/`; shape = `"rail"` (a tree with node `rail`) or `"panel"` (a tree with nodes `panel-body` and `nav`); rail = the 44 px dg-nav block of layout A; strip = the horizontal dg-nav block `nav` of layout B, right of the tab bar; side bar = layout A's column `sidebar` with stack `sidebar-body`; panel = layout B's column `panel` with stack `panel-body`; side id = a value of `nav.view.side`; page = `dashboard`, `usage` or `skills` in the main-area stack `views`; page tab = a tab-bar entry for an open page (dg-tabs); `nav.view` = the shared key dg-nav writes (`{id, side, collapsed, pages, at}`); `rail.state` = dg-nav's `localStorage` key `{side, git}`; `.state` = Herdr's per-layout click state; Style page = the dg-settings page `id: "style"`; layout options = Herdr's per-layout `options` with `set` patches (`~/.config/herdr-app/AGENTS.md:378-450`); dotfiles = `~/src/dotfiles/herdr-app`, owner of the personal layout and keys (`tools/sync-setup.sh` copies dotfiles into `setup/`); `install.sh --setup` = links the gallery layout and keys into `~/.config/herdr-app/`; plan stems (plan-rail-git-tabs, plan-session-hibernate, plan-unify-files-changes, plan-orca-top5, plan-quick-open-files-tab, plan-powertools-learnings, plan-settings-rework, plan-machine-chips, plan-panel-style, plan-rail-style, plan-machine-follow, plan-browser-via-main-pc, plan-project-search, plan-session-restore) = files `docs/tasks/<stem>.md`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (PR #13 open; stay on it), HEAD `30d932a`. The work joins PR #13.

Changed ranges at `30d932a` (`reduce` is `settle(reduceBase(state, action))`; find each by text):
- T1: `dg-nav/mods/dg-nav/nav.js:1-184` (`ITEMS` `:18-27` unchanged, `CAPS`/`panelOf` `:37-44`, `initialState` `:46`, `reduce` `:62-101`, `layoutOps` `:103-112`, `stateFromLayout` `:130-151`; new exports), `dg-nav/mods/dg-nav/main.js:1-174` (`init` `:35-45`, the 500 ms watch `:65-80`, `current()` `:84-87`, `apply` `:107-115`, `icon` `:124-135`, render), `dg-nav/tests/nav.test.mjs` (new tests only), `dg-nav/README.md`, `dg-nav/RECIPE.md` (one section each on the strip). Behaviour change: yes (layout A behaviour: no).
- T2: `setup/keys.json:85-95` (a new section after `layout:main-folders`), its copy `dg-workbench-layout/keys.json`, `tools/sync-layout.sh:8-11`, `install.sh:59-77` and `:111-112`, `dg-nav/tests/layout.test.mjs:139-142` (the copy test) plus new layout B tests, `dg-workbench-layout/README.md`, `dg-workbench-layout/RECIPE.md` (a layout B section), `README.md` (one line in the tour), `docs/tasks/plan-rail-git-tabs.md:95` (the `sed` clause of its V1 only). Behaviour change: yes.
- T3: `dg-settings/mods/dg-settings/main.js:1-30` (imports), `:1020-1058` (`styleTab`: one new group first), `dg-settings/README.md`, `dg-settings/RECIPE.md` (one row each). Behaviour change: yes.
- New files: none in T1; `setup/main-folders-panel.json`, `dg-workbench-layout/layouts/dg-workbench-layout-panel.json` (T2); `dg-settings/mods/dg-settings/layout-pick.js`, `dg-settings/tests/layout-pick.test.mjs` (T3).
- Not touched: `setup/main-folders.json` and `dg-workbench-layout/layouts/dg-workbench-layout.json` (layout A, byte-unchanged; V2 asserts it), dg-tabs, dg-changes, dg-prs, dg-status-bar, dg-inbox, dg-agents, dg-workspace-chrome (all already guard a missing rail or read `nav.view`, which keeps its shape), dotfiles.

Prerequisites: HEAD `30d932a` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` (2026-12-11) shows no dirty owned path; dirty paths are `docs/tasks/plan-session-hibernate.spec.md` (M), `docs/tasks/archive/2026-12-remote-media-preview.md` (??), `docs/tasks/plan-workflow-canvas.md` (??), `docs/tasks/plan-git-panel-layout.md` (??) and this plan file (??). Tools: `bun`, `herdr-app`, `rg`, `python3`, `cmp`, `sed`, `bash`, `git`. Baselines (2026-12-11, at `30d932a`): `bun test dg-nav/tests` 59 pass / 0 fail (2 files); `bun test dg-settings/tests` 23 pass / 0 fail (6 files); `herdr-app check dg-nav/mods/dg-nav` passes. Live setup (`ls -l ~/.config/herdr-app`, 2026-12-11): `layouts/main-folders.json` and `keys.json` are links into dotfiles; that `main-folders.json` is an old right-panel tree (sidebar, `tabs`, `panel` → `panel-body` with `files`, `changes`, `prs`, `loadout`, `tasks`, `inbox`) and differs from `setup/main-folders.json` (`cmp`, line 25). Open plans that name owned paths: (1) `plan-rail-git-tabs` (implemented in `11c1c7c`, verify not run, manual M1-M7 open): its V1 pins `sed 's/"layout:main-folders"/"layout:dg-workbench-layout"/' setup/keys.json | cmp -s - dg-workbench-layout/keys.json`, which the new keys section breaks, so T2 replaces that `sed` with the two-expression `sed` of Decision 4; its other V1 pins on `nav.js`/`main.js` (`id: "git"`, `mods/dg-prs/pull-request.svg`, `export function spacesBadge`, `export function prsBadge`, `close-page:`, `"rail.state"`, `shared("prs.count")`, `shared("agents.attention")`, `tab.close`, `rounded(style().r(7))`) and its layout A assertions are kept (V1 and V2 here re-assert them). (2) `plan-session-hibernate` (checks pass, not tested live) owns `dg-settings/mods/dg-settings/main.js` (its check 6 pins `data/dg-session-restore` and `id: "sessions"`): other lines, merge conflicts only. (3) `plan-unify-files-changes` (uncommitted on another branch) names both layout A files and `install.sh`; `plan-orca-top5`, `plan-quick-open-files-tab`, `plan-powertools-learnings` name `setup/keys.json` key lines this plan keeps. (4) `plan-settings-rework`, `plan-machine-chips`, `plan-panel-style`, `plan-rail-style`, `plan-machine-follow` name dg-settings or dg-nav files; `plan-browser-via-main-pc`, `plan-project-search` share `README.md` and `plan-session-restore` shares `dg-workbench-layout/RECIPE.md` (other lines; wording and merge only).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 dg-nav: shape table, shape-aware reduce, layout ops and state; strip drawing; shape re-read live; dg-nav docs | medium | strong | Modify `dg-nav/mods/dg-nav/nav.js`; Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-nav/tests/nav.test.mjs`; Modify `dg-nav/README.md`; Modify `dg-nav/RECIPE.md` | - | 1 | V1 |
| T2 Layout B file and gallery copy; its keys section; sync and install scripts; layout tests; layout and root docs; plan-rail-git-tabs V1 `sed` | medium | mid | Create `setup/main-folders-panel.json`; Create `dg-workbench-layout/layouts/dg-workbench-layout-panel.json`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `tools/sync-layout.sh`; Modify `install.sh`; Modify `dg-nav/tests/layout.test.mjs`; Modify `dg-workbench-layout/README.md`; Modify `dg-workbench-layout/RECIPE.md`; Modify `README.md`; Modify `docs/tasks/plan-rail-git-tabs.md` | - | 1 | V2 |
| T3 dg-settings: `layout-pick.js` helpers and tests; Layout row on the Style page running `layout.switch`; dg-settings docs | low | mid | Create `dg-settings/mods/dg-settings/layout-pick.js`; Create `dg-settings/tests/layout-pick.test.mjs`; Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | - | 1 | V3 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-rail-layout-choice.md` | T1, T2, T3 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-rail-layout-choice.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Order: group 1 (T1, T2, T3 in parallel; owns are disjoint and the contracts between them, node ids, `STRIP_WIDTH` = 264 and layout names, are fixed in Decisions 2-5), then group 2 (T4). Group 1 lands as one commit.

Stop rules:
- If T2 finds that `tools/sync-layout.sh` output for layout A is no longer byte-equal to its gallery copy before its own edits, it stops and reports (someone changed setup/ outside this plan).
- After group 1, `bun test dg-nav/tests dg-settings/tests` passes with the baseline counts or more (new tests only add).

## Checks

```verify
V1: bun test dg-nav/tests/nav.test.mjs && herdr-app check dg-nav/mods/dg-nav 2>&1 | grep -q 'check passed' && N=dg-nav/mods/dg-nav/nav.js && rg -qF 'export function shapeOf' $N && rg -qF 'export const SHAPES' $N && rg -qF 'export function itemsOf' $N && rg -qF 'export const STRIP_WIDTH = 264' $N && rg -qF '"panel-body"' $N && rg -qF '"sidebar-body"' $N && rg -qF 'id: "git"' $N && rg -qF 'mods/dg-prs/pull-request.svg' $N && rg -qF 'export function spacesBadge' $N && rg -qF 'export function prsBadge' $N && rg -qF 'close-page:' $N && M=dg-nav/mods/dg-nav/main.js && rg -qF 'shapeOf(' $M && rg -qF '"rail.state"' $M && rg -qF 'shared("prs.count")' $M && rg -qF 'shared("agents.attention")' $M && rg -qF 'tab.close' $M && rg -qF 'rounded(style().r(7))' $M && rg -qF 'strip-' $M && rg -q -i 'right.panel' dg-nav/README.md
V2: bun test dg-nav/tests/layout.test.mjs && git diff --quiet 30d932a -- setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && cmp -s setup/main-folders-panel.json dg-workbench-layout/layouts/dg-workbench-layout-panel.json && sed -e 's/"layout:main-folders"/"layout:dg-workbench-layout"/' -e 's/"layout:main-folders-panel"/"layout:dg-workbench-layout-panel"/' setup/keys.json | cmp -s - dg-workbench-layout/keys.json && rg -qF '"layout:main-folders-panel"' setup/keys.json && rg -qF '"layout:dg-workbench-layout-panel"' dg-workbench-layout/keys.json && rg -qF '"ctrl-space 1": "dg-nav.view:spaces"' setup/keys.json && bash -n install.sh && bash -n tools/sync-layout.sh && rg -qF 'main-folders-panel.json' tools/sync-layout.sh && rg -qF 'dg-workbench-layout-panel.json' install.sh && rg -qF 'dg-workbench-layout-panel' dg-workbench-layout/README.md && rg -qF 'dg-workbench-layout-panel' dg-workbench-layout/RECIPE.md && rg -qF 'dg-workbench-layout-panel' README.md && rg -qF '"layout:main-folders-panel"/"layout:dg-workbench-layout-panel"' docs/tasks/plan-rail-git-tabs.md
V3: bun test dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && P=dg-settings/mods/dg-settings/layout-pick.js && rg -qF 'export function layoutShape' $P && rg -qF 'export function layoutTarget' $P && S=dg-settings/mods/dg-settings/main.js && rg -qF 'from "./layout-pick.js"' $S && rg -qF '"layout.switch"' $S && rg -qF 'st-style-layout' $S && rg -qF 'id: "style"' $S && rg -qF 'st-style-corners' $S && rg -q -i 'layout' dg-settings/README.md
```

## Decisions

1. **Layout B is the pre-`92fdd96` shape, rebuilt on today's mods** (Gate). Research: `11c1c7c`'s parent `973a8e5` already had the left rail from `ded2ae1` ("icon rail with side bar replaces the text nav"); `92fdd96` ("dg-nav left nav replaces the right panel") is the commit that removed the right panel. Before it (`92fdd96^:setup/main-folders.json:90-203`, same shape as `main`'s): `sidebar` (brand, spaces, agents, footer); `work` = `tabs` (dg-tabs), `work-body` row = `main` + `panel` (hidden, 368 px, stack `panel-body` active `changes`: `changes`, `prs`, `loadout`, `tasks`, `inbox`), `status`. dg-tabs drew the panel buttons at the end of the tab bar and ran `layout.select {stack: "panel-body"}` + `layout.show/hide {id: "panel"}` (`92fdd96^:dg-tabs/mods/dg-tabs/main.js:350-357`, `:405`). That code is gone at HEAD.
2. **Two layout files, the active layout is the setting.**
   - Layout A stays `setup/main-folders.json` → `dg-workbench-layout`, unchanged, and stays the default (install and docs point to it first).
   - Layout B = `setup/main-folders-panel.json` → `dg-workbench-layout/layouts/dg-workbench-layout-panel.json`. Name rule: B = A's name + `-panel`.
   - Herdr switches layouts live with `layout.switch {name}` and exposes the shown one as `shared("layout")` (`~/.config/herdr-app/AGENTS.md:184-185`, `:885`); each layout keeps its own `.state`. dg-nav's `init` already says a layout switch restarts it (`dg-nav/mods/dg-nav/main.js:38`). `run("layout.switch", {name})` from a mod is [UNVERIFIED]: no repo mod calls it yet (`rg 'layout\.switch' --glob '*.js'` empty, 2026-12-11); Manual M1 checks it.
3. **Layout B tree** (`setup/main-folders-panel.json`): a copy of `setup/main-folders.json` (root fields, `toast`, `floating`, `terminal_menu`, `cloned_from`, `options` if any, every node's look fields kept) with these changes only:
   - root children: `sidebar`, `work`. No `rail`.
   - `sidebar`: the same node fields as A's (`px 280`, min 220, max 480, `chrome`, resizable); children = the children of A's `sidebar-body` → `spaces` column (`brand`, `sidebar-lists` with `spaces` and `agents`), with no stack.
   - `work` children: `topbar` (row, `size {px: 42}`) holding `tabs` (A's `tabs` node with `size {weight: 1}`, `window_drag: true`, `dg-tabs`) and `nav` (block, `size {px: 264}`, `window_drag: true`, `content {mod: "dg-nav"}`); then `body` (row, `size {weight: 1}`) holding A's `views` stack unchanged (`terminals` → `work-body` → `main`; `dashboard`, `usage`, `skills`) and `panel` (column, `hidden: true`, `size {px: 368}`, min 280, max 900, resizable, border fields from `92fdd96^:setup/main-folders.json:141-150`) with one child `panel-body` (stack, `active: "changes"`): A's `changes`, `prs`, `tasks`, `inbox` blocks, unchanged; then A's `status`.
   - Every field of `topbar`, `body` and `panel` not listed is copied from A's `work`, `work-body` and the pre-`92fdd96` `panel`. Traffic lights: dg-tabs computes its inset from the `sidebar` size (`dg-tabs/mods/dg-tabs/main.js:307-310`); in B the sidebar is leftmost as before `92fdd96`, so no change; M2 checks the tab bar does not overlap them.
   - The panel sits outside `views`, so it stays beside a page, as A's side bar does.
4. **Keys.** The global `ctrl-space` map, `ctrl-w` and the rest serve both layouts unchanged (dg-nav handles both shapes). `setup/keys.json` gets a section `"layout:main-folders-panel"` right after `"layout:main-folders"`, with the same entries in the same order. `tools/sync-layout.sh` copies both layouts and writes keys with `sed -e 's/"layout:main-folders"/"layout:dg-workbench-layout"/' -e 's/"layout:main-folders-panel"/"layout:dg-workbench-layout-panel"/'`. `layout.test.mjs:141` gets the same second replace, and T2 puts the same two-expression `sed` into `plan-rail-git-tabs` V1 (`docs/tasks/plan-rail-git-tabs.md:95`, that clause only).
5. **dg-nav shapes** (`nav.js`, all pure and exported):
   - `shapeOf(tree)` = `"panel"` when `findNode(tree, "panel-body")` and `findNode(tree, "nav")`, else `"rail"` (today's behaviour for any other tree).
   - `SHAPES = { rail: { stack: "sidebar-body", fold: "sidebar", sides: SIDE_IDS }, panel: { stack: "panel-body", fold: "panel", sides: ["files", "changes", "prs", "tasks", "inbox"] } }`. `CAPS` stays exported and unchanged (existing tests and `main.js` import it); `SHAPES` is added next to it.
   - `panelOf` is unchanged: it maps side `files` to child `changes`, which is why `panel-body` has no `files` child.
   - `itemsOf(shape)` = `ITEMS` for `rail`, `ITEMS` without `spaces` for `panel` (7 items). `STRIP_WIDTH = 264` (7 × 36 px + 2 × 6 px padding).
   - `initialState(shape = "rail")`: `rail` as today; `panel` = `{side: "changes", git: "changes", page: null, pages: [], collapsed: true, focus: null}`.
   - `reduce(state, action, shape = "rail")`: a side id is one of `SHAPES[shape].sides`; in `panel`, `view:spaces` and `click spaces` act as `view:terminals`. The `shape` parameter is threaded into `reduceBase`; `reduce` stays `settle(reduceBase(state, action, shape))` and `settle`, `preview` and `pin-page` are unchanged (`collapsed` = the panel is hidden in `panel`).
   - `layoutOps(prev, next, caps = CAPS, shape = "rail")` (the third parameter keeps its meaning): `layout.select {stack: SHAPES[shape].stack, child: panelOf(side)}`, `layout.hide/show {id: SHAPES[shape].fold}`, `views` as today.
   - `stateFromLayout(tree, prev, shape = shapeOf(tree))`: reads `SHAPES[shape].stack`'s `active` and `SHAPES[shape].fold`'s `hidden`; a `prev.side` not in the shape's sides is ignored, then the `active` child, else the shape's initial side. `prev.preview` is kept only when it is in the rebuilt `pages`.
   - `nav.view` keeps its shape and meaning; `collapsed` means the panel is hidden in B. `rail.state` is shared by both shapes (an invalid side is ignored on read).
   - `main.js`: `init` and the 500 ms watch compute `shapeOf(layout())`; on a change (a switch that keeps the instance), state becomes `stateFromLayout(layout(), state, shape)` with `page: null, pages: [], focus: null`, `preview` cleared, as `init` does. Render: `rail` draws today's rail unchanged; `panel` draws the strip: an `h_flex` row, `px(6)`, items `w(36).h_full()` with ids `strip-<id>`, the same icon, tooltip, click (`apply({type: "click", id})`), badges (Git PR pin, Inbox, Usage dot; no Spaces item) and accent bar (2 px, at the bottom, shown when the item is current and the panel is open or the page is shown). The Spaces pin (`spacesBadge`) is drawn only in `rail`.
   - Callers need no change: dg-agents and dg-workspace-chrome toggle the plain sidebar when there is no `rail` node (`dg-agents/mods/dg-agents/main.js:25`, `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:21`); dg-inbox, dg-status-bar, dg-changes, dg-prs and dg-tabs read `nav.view` (explorer survey, 2026-12-11).
6. **The setting** (dg-settings, Style page).
   - `layout-pick.js` (pure): `layoutShape(tree)` = `"panel"` with nodes `panel-body` and `nav`, `"rail"` with node `rail`, else `null` (a copy of `shapeOf`'s rule plus `null`, since mods cannot import each other); `layoutTarget(name, shape)`: for `panel`, `name` when it ends in `-panel`, else `name + "-panel"`; for `rail`, `name` without a trailing `-panel`; an empty or missing `name` counts as `dg-workbench-layout`.
   - `styleTab` gets a first group `st-style-layout` titled "Window" with one row "Layout" ("Left rail: every tool on the left. Right panel: Spaces on the left, tools in a panel on the right."), `segmented(t, "st-style-layout", [{value: "rail", label: "Left rail"}, {value: "panel", label: "Right panel"}], layoutShape(layout()), pick)`. `pick(v)`: when `v` differs from the current shape, `run("layout.switch", { name: layoutTarget(shared("layout"), v) })`. Wrap the call so a failure shows a toast 'Switch failed: use Herdr's layout picker' and nothing else changes. When `layoutShape` is `null`, the row reads "Only in the dg-workbench layouts" instead of the chips. No file, no shared key.
7. **Install.** `install.sh` `install_setup` links `dg-workbench-layout-panel.json` like `dg-workbench-layout.json` (same backup rule); the uninstall branch (`:111-112`) unlinks it too. Docs (`dg-workbench-layout/README.md`, `RECIPE.md`, the root `README.md` tour) say both layouts exist, A is the default, and Settings > Style > Layout switches them.
8. **Branch** `feat/openbot-top5`, PR #13; no new branch.

## Alternatives considered

- One layout file with a `choice` layout option: `set` patches may not change structure or block content (`AGENTS.md:433-436`), so the file would hold the tools twice (A's side bar and B's panel), doubling git and PR polling (hidden mods keep their timers, `dg-workbench-layout/RECIPE.md:45`) and running two dg-nav copies whose command routing is untested.
- Restoring the old dg-tabs panel buttons for B: every `run("dg-nav.…")` caller (Quick Open, status bar PR and usage buttons, Inbox actions, Git chips, dg-spaces) would do nothing in B (explorer survey: `dg-changes/mods/dg-changes/main.js:110`, `:542`, `dg-status-bar/mods/dg-status-bar/main.js:240`, `dg-inbox/mods/dg-inbox/main.js:460`, `:586`).
- `layout.set` from a mod to rewrite the tree: on a personal layout it writes clicks into the file (`AGENTS.md:447-448`) and would fight Herdr's `.state`.
- A settings file for the choice: a second source of truth next to Herdr's active layout.
- Pages as panel children in B: a page would open in two different places depending on the layout.

## Non-goals

- Editing the dotfiles layout or keys (`tools/sync-setup.sh` direction is dotfiles → setup).
- A layout B variant without page tabs, or with text labels in the strip.
- Keeping open page tabs across a layout switch.
- Layouts whose name does not follow the `-panel` suffix rule (a `foo-panel` rail layout is mapped wrongly).

## Risks

- The live window uses the dotfiles `main-folders` (old right-panel tree needing retired dg-tabs panel buttons and `dg-files`); `run("layout.switch")` to `main-folders-panel` fails until that file exists. Manual M0 installs the gallery pair first.
- `tools/sync-setup.sh` copies dotfiles over `setup/` and would drop `setup/main-folders-panel.json`'s keys section: do not run it until you have merged that section into your dotfiles keys (Open question 6 defaults to not copying it for you).
- A switch re-inits mods: open page tabs close and Terminals shows (Decision 5).
- Herdr says a layout switch closes windows (`AGENTS.md:1445`): Settings may close after the switch; that is accepted.

## Rollback

Revert the group 1 commit. Delete the link `~/.config/herdr-app/layouts/dg-workbench-layout-panel.json` and switch back to `dg-workbench-layout`; `rail.state` needs no cleanup.

## Context

- Pre-rail right panel: `92fdd96^:setup/main-folders.json:90-203` (`panel` `:141-150`, `panel-body` `:151-190`); `92fdd96^:dg-tabs/mods/dg-tabs/main.js:350-357`, `:405`; `92fdd96^:dg-tabs/RECIPE.md:38`; `git show 92fdd96 -- dg-workbench-layout/RECIPE.md` (old layout description).
- Rail commits: `ded2ae1` (icon rail), `11c1c7c` (Git item, page tabs, pins), `docs/tasks/plan-rail-git-tabs.md` Decisions 2-3.
- dg-nav: `nav.js:18-46` (items, CAPS, panelOf, initialState), `:62-112` (reduce, layoutOps), `:137-151` (stateFromLayout); `main.js:35-45` (init), `:65-80` (watch), `:84-87` (settle), `:124-135` (rail icon).
- Layout A tree: `setup/main-folders.json` (`rail` `:25-34`, `sidebar` `:38-48`, `sidebar-body` `:49`); tests `dg-nav/tests/layout.test.mjs:10`, `:139-142`.
- Keys: `setup/keys.json:51-60` (ctrl-space), `:85-95` (`layout:main-folders`); `tools/sync-layout.sh:8-10`; `install.sh:59-77`, `:111-112`.
- dg-settings: `main.js:36` (pages), `:1020-1058` (`styleTab`, `segmented` rows `:1027`), `style.js:10`.
- Herdr: `~/.config/herdr-app/AGENTS.md:184-185` (`layout.switch`, `shared("layout")`), `:378-450` (layout options), `:885-886` (layout commands).
- Callers without dg-nav: `dg-agents/mods/dg-agents/main.js:25`, `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:21`.
- Planner: 6 explorers (cheap tier), no follow-ups; consultants: none (strong planner, `planner.md` May ask).

## Task detail

### T1 dg-nav shapes and strip
- `nav.js`: Decision 5 (`shapeOf`, `SHAPES`, `itemsOf`, `STRIP_WIDTH`, shape parameters with `"rail"` defaults so every existing call and test keeps its meaning). Keep every export the existing tests import.
- `main.js`: keep `this.shape`; pass it to `reduce`, `layoutOps`, `stateFromLayout`; recompute it in `init` and the 500 ms watch; draw the rail or the strip (Decision 5). Keep the rail drawing byte-for-byte where possible.
- Docs: a README section "Right-panel layout" (the strip, `Ctrl+Space 1` returns to Terminals, `Ctrl+Space 0` folds the panel, no Spaces pin) and a RECIPE note on `shapeOf` and `SHAPES`.

### T2 Layout B, keys, scripts, docs
- Build `setup/main-folders-panel.json` per Decision 3 with a short Python or Bun script run once (not committed), then hand-check it; run `tools/sync-layout.sh` after editing the script per Decision 4.
- `setup/keys.json`: the new section per Decision 4; `install.sh` per Decision 7.
- `layout.test.mjs`: the copy test reads both layouts and applies both replaces; new tests per Tests.
- Docs per Decision 7; `docs/tasks/plan-rail-git-tabs.md:95`: replace only the `sed '…'` of its V1 with the two-expression `sed`.

### T3 Settings row
- `layout-pick.js` and its tests (Decision 6); import `layout` and `run` from `"herdr"` in `main.js` if missing; add the group to `styleTab`.
- Docs: README and RECIPE list the Layout row and that it switches the active layout.

## Tests

- T1 `nav.test.mjs` (new cases; the 59 existing tests of the suite still pass):
  - happy: `shapeOf` of a tree with `panel-body` is `panel`, with `rail` is `rail`; `itemsOf("panel")` has 7 items without `spaces`; `STRIP_WIDTH` is 264; in `panel`, `view:files` from the initial state gives `collapsed: false` and `layoutOps` = select `panel-body` child `changes` and `layout.show {id: "panel"}`; a second Files click folds (`layout.hide {id: "panel"}`); `view:prs` selects `prs` in `panel-body`; `view:dashboard` selects in `views` and leaves the panel alone.
  - edge: in `panel`, `view:spaces` with a page shown gives Terminals and no `panel-body` op; with no page it is unchanged; `stateFromLayout` of a B tree with `prev.side` `spaces` gives the `panel-body` active side; `panel` hidden gives `collapsed: true`; a tree with neither node is `rail`; a tree with `panel-body` but no `nav` is `rail`; every `rail` default call returns what it did before (one check per changed function).
- T2 `layout.test.mjs`: B has root children `["sidebar", "work"]`, no `rail`; `sidebar` holds `brand` and `sidebar-lists` with `dg-spaces` and `dg-agents`; `work` children `["topbar", "body", "status"]`; `topbar` = `tabs` (dg-tabs, `window_drag`) and `nav` (dg-nav, `px 264`, `window_drag`); `body` = `views` (children `terminals`, `dashboard`, `usage`, `skills`) and `panel` (`hidden: true`, `px 368`, min 280, max 900) with `panel-body` (`active: "changes"`, children `changes`, `prs`, `tasks`, `inbox` on dg-changes, dg-prs, dg-tasks, dg-inbox); every block id is unique; every `content.mod` of B is a mod of A (edge: no new mod); B's `views` and `status` subtrees deep-equal A's. Keys: `layout:main-folders-panel` has the same entries in the same order as `layout:main-folders`; the copy test covers both layouts and both replaces. A's existing assertions are unchanged.
- T3 `layout-pick.test.mjs`: `layoutShape` on a rail tree, a panel tree, `{}` and `null` (`null` for the last two); a tree with `panel-body` but no `nav` (`null` when it also lacks `rail`); `layoutTarget("dg-workbench-layout", "panel")` = `dg-workbench-layout-panel`, `("dg-workbench-layout-panel", "rail")` = `dg-workbench-layout`, `("main-folders", "panel")` = `main-folders-panel`; edge: target of the same shape returns the name unchanged; `(null, "panel")` = `dg-workbench-layout-panel`.

## Manual steps

Validated by build/tests only, NOT tested live (the workers cannot run Herdr on Windows). M0: run `./install.sh --setup` (links both gallery layouts), add the `layout:dg-workbench-layout-panel` section of `dg-workbench-layout/keys.json` to your live keys (dotfiles `keys.json` link), restart Herdr and pick `dg-workbench-layout`.
- M1: Settings > Style > Layout shows Left rail selected. Pick Right panel: the window switches without a restart; spaces, tabs and terminals are the same; `layout.error` is empty. Settings may close after the switch (accepted); reopen it and pick Left rail: back to the rail. If the switch does nothing, report it (Decision 2 [UNVERIFIED]).
- M2 (layout B): Spaces and agents on the left; the tab bar with the strip at its right end (Files, Git, Tasks, Inbox, Dashboard, Usage, Skills icons, tooltips `<Label> (Ctrl+Space <n>)`); clicks on the strip are not swallowed by the window drag; the tab bar does not overlap the window buttons; Files opens the right panel on Files, a second click folds it; Git opens Changes with the Git chip row, the PRs chip opens PRs; the Git and Inbox pins and the Usage dot show; drag the panel between 280 and 900 px; `ctrl-space 1`..`9` and `0` (1 returns to Terminals, 0 folds the panel); `ctrl-shift-b` and the sidebar buttons fold the left sidebar.
- M3 (layout B): Dashboard opens as a page tab and fills the area left of the panel, the panel stays; `ctrl-w` closes it; `ctrl-p` Quick Open opens Files in the panel; the status bar PR button opens the panel on PRs; an Inbox card action opens its view.
- M4: restart Herdr while on layout B: B comes back with its panel open or folded as left; switch to A: the rail and its last side pick come back.
- M5: layout A unchanged: re-run `plan-rail-git-tabs` M1 and M4 quickly.

## Todo

- [x] T1 dg-nav shapes and strip (V1)
- [x] T2 layout B, keys, scripts, docs (V2)
- [x] T3 Settings Layout row (V3)
- [x] Manual M1-M5 (live)

## As built at close

- T1: in `panel`, `layoutOps` also emits `layout.select {stack: "panel-body", child}` whenever the panel goes from folded to open (otherwise Files from the initial state emits no select). `reset(prev)` in `main.js` sets a 1 s settle window when it moves `views` back to Terminals on a shape change. The nav suite had 44 tests at HEAD, not 59; it is now 52.
- T2: `resizable: true` on `panel`; literal layout file names in the `install.sh` echo so V2's grep matches.
- T3: the failure toast uses `title` only and catches a synchronous throw only; a rejected promise from `run` shows no toast (check in M1).
- Workers ran at planned tiers, no escalations. Totals: `bun test dg-nav/tests dg-settings/tests` 97 pass.

Planner: opus/high, ~164k tokens, explorers 6, follow-ups 0, consult 0, plan-review 1/7/7 (round 1 only)

## Baseline
```text
b25fc0d1abdb06e8dca89077785a06971fca0c35
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-git-panel-layout.md
?? docs/tasks/plan-rail-layout-choice.md
?? docs/tasks/plan-workflow-canvas.md
```

Closed by hand: verify_plan.py's owns check failed on files changed by later work (dg-tabs, dg-changes, other plans), not by this plan.
