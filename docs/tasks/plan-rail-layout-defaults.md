# Plan: right panel by default, Skills in the panel, icons you can hide

Status: implemented 2026-12-11, V1-V3 pass (the owns check only lists the archived plan-rail-layout-choice, closed by hand); validated by build/tests only, NOT tested live, M0-M5 open.

## Goal

The right-panel layout is the default `dg-workbench-layout`; the left rail becomes `dg-workbench-layout-rail`. In the right panel, Skills opens inside the panel. Settings > Style shows or hides each rail and strip icon in both layouts.

## Approach

Swap the two layout names, move Skills into the panel, and keep hidden icons in the Style settings file dg-nav already loads.

```mermaid
flowchart LR
  S[Settings: Style > Rail and strip] -- navHidden --> F[(style settings file)]
  F --> N[dg-nav: draws only shown icons]
  N -- view:skills --> P[Right panel: Skills inside the panel]
  N -- view:skills --> R[Left rail: Skills page tab]
```

- Hidden icons live in the Style settings, not a new file: dg-nav loads it, Settings writes it.
- Hiding only removes the icon: keys, Quick Open and other buttons still open the view; disabling them would break Quick Open and Inbox actions.
- Settings is not an icon you can hide: its button and `Ctrl+,` always stay.
- Names swap with a `-rail` suffix; an old `-panel` name still maps right in the Layout row.
- No automatic move for people on the old rail layout: they pick Left rail once (Gate).

## Steps

- T1 dg-nav: Skills in the panel, hidden icons, Skills scans there
- T2 Layout renames, Skills block moved, keys, scripts, install, docs
- T3 Settings: icon switches; Layout row follows the new names

## Tests

- V1 Navigation model tests pass; both mods pass the mod check.
- V2 Layout tests pass; copies and keys in sync; install links both and drops the old link.
- V3 Settings helper tests pass; Settings passes the mod check.
- Manual: in the right panel, Skills opens in the panel; Dashboard and Usage stay tabs.
- Manual: hiding icons works in both layouts; keys and Quick Open still work.
- Manual: Layout row switches both ways under the new names.

## Risks

- People on `dg-workbench-layout` see the right panel after updating; one Left rail pick brings the rail back.
- Anyone on `dg-workbench-layout-panel` has a broken link after pulling until they pick `dg-workbench-layout`.
- The three other branches that edit the rail layout file (unify-files-changes, session-restore, project-search) will conflict: their edits belong in the `-rail` file now.

## Open questions

- Gate: people on `dg-workbench-layout` today land on the right panel after updating; no script moves them back. Accept no automatic migration (default), or should `install.sh --setup` rewrite the chosen layout name in Herdr's state (only safe with Herdr closed)? T2's install.sh work follows the answer.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `herdr-app` = its CLI (`check <mod dir>` prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; dg-nav = the navigation mod (rail or strip); dg-settings = the Settings overlay; dg-skills = the Skills view; dg-tabs = the tab bar (draws one page tab per `nav.view.pages` entry); layout = a JSON window tree in `~/.config/herdr-app/layouts/<name>.json`; panel layout = the right-panel tree (today `setup/main-folders-panel.json`, gallery `dg-workbench-layout-panel`; after T2 `setup/main-folders.json`, gallery `dg-workbench-layout`); rail layout = the left-rail tree (today `setup/main-folders.json`, gallery `dg-workbench-layout`; after T2 `setup/main-folders-rail.json`, gallery `dg-workbench-layout-rail`); gallery copy = the file `tools/sync-layout.sh` writes into `dg-workbench-layout/` from `setup/`; shape = `"rail"` or `"panel"` (`shapeOf` in `dg-nav/mods/dg-nav/nav.js:57`); side = a value of `state.side`, shown in the shape's stack (`sidebar-body` or `panel-body`); page = a `views` stack child opened as a page tab; item = an entry of dg-nav `ITEMS` (`nav.js:23-32`: spaces, files, git, tasks, inbox, dashboard, usage, skills); strip = dg-nav's icon row in the panel layout's tab bar (block `nav`, 264 px); `nav.view` = the shared key dg-nav writes (`{id, side, collapsed, pages, at}`); `rail.state` = dg-nav's `localStorage` key `{side, git}`; `style.settings` = the shared key holding `${appHome()}/data/style/settings.json`, written by the Style page (`dg-settings/mods/dg-settings/main.js:971-989`) and seeded raw by dg-nav at start (`dg-nav/mods/dg-nav/main.js:52-60`); `navHidden` = the new `style.settings` field (array of item ids); Style page = dg-settings page `id: "style"` (`styleTab`, `main.js:1022`); `.state` = Herdr's per-layout click state in `layouts/.state/` (`~/.config/herdr-app/AGENTS.md:254-256`); `shared.json` = Herdr's shared state, whose `layout` key is the shown layout's name (`tools/demo/setup.sh:114`); dotfiles = `~/src/dotfiles/herdr-app`, owner of the personal layout and keys (`tools/sync-setup.sh` copies its `main-folders.json` into `setup/`); tools/demo = the throwaway Herdr used for README screenshots (`tools/demo/setup.sh`); Quick Open = the Ctrl+P file picker (dg-changes); Inbox, Dashboard, Usage = the dg-inbox, dg-dashboard and dg-usage views; plan stems (plan-rail-layout-choice, plan-rail-git-tabs, plan-powertools-learnings, plan-quick-open-files-tab, plan-rail-style, plan-panel-style, plan-settings-rework, plan-session-restore, plan-unify-files-changes, plan-project-search, plan-perf-resources, plan-machine-follow, plan-visual-polish-explorer-skills-inbox) = files `docs/tasks/<stem>.md`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (PR #13 open; stay on it, no new branch), HEAD `d5178d9`. The work joins PR #13.

Changed ranges at `d5178d9` (line numbers are approximate; workers locate each by text):
- T1: `dg-nav/mods/dg-nav/nav.js:48-66` (`SHAPES`, `itemsOf`), `:103-150` (`reduceBase`: `PAGE_IDS` uses), `:191-207` (`stateFromLayout`: `PAGE_IDS` uses), new exports after `:66`; `dg-nav/mods/dg-nav/main.js:23` (import), `:71-77` (500 ms watch), `:216-243` (render: rail items, divider, strip); `dg-nav/tests/nav.test.mjs:420-427` (SHAPES test), `:483` (panel `views: "skills"` read) plus new tests; `dg-skills/mods/dg-skills/main.js:140-141` (`shown()`); docs `dg-nav/README.md:5`, `:53`, `:74`, `:85-100`, `dg-nav/RECIPE.md:55`, `:66`, `:82`, `dg-skills/README.md:5`, `:15`, `:35-41`. Behaviour change: yes (rail layout with nothing hidden: no).
- T2: renames (below); `setup/main-folders.json` (new content: the panel tree with the `skills` block moved); `setup/keys.json:96` (section header only); `dg-workbench-layout/keys.json` (regenerated); `tools/sync-layout.sh:8-11`; `tools/demo/setup.sh:17`, `:114`; `install.sh:7`, `:61-81` (`install_setup`), `:114-118` (uninstall loop); `dg-nav/tests/layout.test.mjs:10-12`, `:141-146`, `:152-208`; docs `README.md:5`, `:7`, `:27`, `:46`, `:114`, `dg-workbench-layout/README.md:5`, `:12-13`, `:34`, `:46`, `:48`, `dg-workbench-layout/RECIPE.md:3`, `:19`, `:34-38`, `:52`; the `sed` clause only of `docs/tasks/plan-rail-git-tabs.md:95`. Behaviour change: yes.
- T3: `dg-settings/mods/dg-settings/layout-pick.js:13-26` (`layoutTarget`), `dg-settings/tests/layout-pick.test.mjs:16-23`, `dg-settings/mods/dg-settings/style.js:1-19` (new exports, `cleanStyle` keeps `navHidden`), `dg-settings/tests/style.test.mjs` (new tests only), `dg-settings/mods/dg-settings/main.js:28` (import), `:1022-1047` (`styleTab`: a new group after `st-style-layout`), `dg-settings/README.md:41`, `dg-settings/RECIPE.md:16`. Behaviour change: yes.
- Renames and deletions (T2): `setup/main-folders.json` → `setup/main-folders-rail.json` (byte-unchanged); `setup/main-folders-panel.json` → `setup/main-folders.json` (then edited); `dg-workbench-layout/layouts/dg-workbench-layout-panel.json` deleted; `dg-workbench-layout/layouts/dg-workbench-layout-rail.json` created and `dg-workbench-layout/layouts/dg-workbench-layout.json` rewritten, both by `tools/sync-layout.sh`.
- Not touched: `dg-nav/mods/dg-nav/look.js`, `dg-settings/mods/dg-settings/look.js` (byte copies of `dg-changes/.../look.js`, `dg-settings/tests/look-copy.test.mjs`), `tools/sync-setup.sh`, dg-tabs, dg-changes, dg-inbox, dg-status-bar, dg-dashboard, dg-usage (they read `nav.view.id`/`side`, whose meaning holds; `modeForSide` and `chipsForSide` keep the mode for an unknown side, `dg-changes/mods/dg-changes/files-model.js:85-98`), dotfiles, `~/.config/herdr-app`.

Prerequisites: HEAD `d5178d9` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` (2026-12-11) shows no dirty owned path (dirty: `docs/tasks/plan-session-hibernate.spec.md` M; `docs/tasks/archive/2026-12-remote-media-preview.md`, `docs/tasks/plan-fork-upstream-sync.md`, `docs/tasks/plan-git-panel-layout.md`, `docs/tasks/plan-workflow-canvas.md` and this plan ??). Tools: `bun` 1.3.11, `herdr-app` 0.1.21, `rg`, `bash`, `cmp`, `sed`, `git`, `mktemp`, `readlink`. Baselines (2026-12-11, at `d5178d9`, `bun test <dir>`): `dg-nav/tests` 72 pass / 0 fail; `dg-settings/tests` 25 pass / 0 fail; `dg-skills/tests` 50 pass / 0 fail; `herdr-app check dg-skills/mods/dg-skills` passes. Open plans naming owned paths: (1) plan-rail-layout-choice (checks pass, manual M1-M5 open): its check 2 pins `git diff --quiet 30d932a -- setup/main-folders.json …`, `cmp -s setup/main-folders-panel.json …` and the `-panel` keys `sed`, all of which T2 breaks by design; its checks 1 (`STRIP_WIDTH = 264`, `"panel-body"`, `"sidebar-body"`, `strip-`) and 3 (`export function layoutShape`, `export function layoutTarget`, `from "./layout-pick.js"`, `"layout.switch"`, `st-style-layout`) stay true; the session closes it before T1 (Decision 6). (2) plan-rail-git-tabs check 1: `cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json` (still true), the two-expression `sed` with `-panel` (T2 swaps its second expression to `-rail`), the `ctrl-space` key lines and the `nav.js`/`main.js` pins (`id: "git"`, `close-page:`, `"rail.state"`, `rounded(style().r(7))`) are kept. (3) plan-rail-style checks 2-3 and plan-panel-style check 2 pin `setShared("style.settings"`, `/data/style/settings.json`, `id: "style"`, `segmented(t, "st-style-corners"` and friends in files T1/T3 edit, and name `dg-nav/RECIPE.md`: kept. plan-settings-rework check 3 forbids top-level methods such as `layoutPicker` in dg-settings `main.js` (T3 adds none). plan-machine-chips shares `dg-settings/README.md` (other lines). plan-perf-resources check 6, plan-machine-follow check 21 and plan-visual-polish-explorer-skills-inbox checks 8-10 pin other `dg-skills/mods/dg-skills/main.js` lines (kept). (4) plan-session-restore, plan-unify-files-changes and plan-project-search (other branches) modify `setup/main-folders.json` as the rail tree, `README.md` and `dg-workbench-layout/*`: merge conflicts; their tree edits move to `setup/main-folders-rail.json` (Risks). (5) plan-browser-via-main-pc, plan-machine-follow, plan-powertools-learnings, plan-quick-open-files-tab, plan-settings-rework and plan-project-search share `README.md`, plan-session-restore shares `dg-workbench-layout/RECIPE.md`: other lines; wording and merge only.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 dg-nav: Skills a panel side in the panel shape, pages per shape, hidden items from `style.settings`, rail and strip draw shown items; dg-skills scans when shown in the panel; dg-nav and dg-skills docs | medium | strong | Modify `dg-nav/mods/dg-nav/nav.js`; Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-nav/tests/nav.test.mjs`; Modify `dg-nav/README.md`; Modify `dg-nav/RECIPE.md`; Modify `dg-skills/mods/dg-skills/main.js`; Modify `dg-skills/README.md` | - | 1 | V1 |
| T2 Layout renames (`-rail` suffix), Skills block into `panel-body`, keys section, sync and demo scripts, install (both links, old `-panel` link removed), layout tests, layout and root docs, plan-rail-git-tabs' keys `sed` | medium | mid | Modify `setup/main-folders.json`; Create `setup/main-folders-rail.json`; Delete `setup/main-folders-panel.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Create `dg-workbench-layout/layouts/dg-workbench-layout-rail.json`; Delete `dg-workbench-layout/layouts/dg-workbench-layout-panel.json`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `tools/sync-layout.sh`; Modify `tools/demo/setup.sh`; Modify `install.sh`; Modify `dg-nav/tests/layout.test.mjs`; Modify `dg-workbench-layout/README.md`; Modify `dg-workbench-layout/RECIPE.md`; Modify `README.md`; Modify `docs/tasks/plan-rail-git-tabs.md` | - | 1 | V2 |
| T3 dg-settings: `layoutTarget` with the `-rail` rule; `NAV_ITEMS`, `cleanNavHidden`, `toggleNavHidden`, `cleanStyle` keeps `navHidden`; a "Rail and strip" group of switches on the Style page; tests; dg-settings docs | medium | mid | Modify `dg-settings/mods/dg-settings/layout-pick.js`; Modify `dg-settings/tests/layout-pick.test.mjs`; Modify `dg-settings/mods/dg-settings/style.js`; Modify `dg-settings/tests/style.test.mjs`; Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | - | 1 | V3 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-rail-layout-defaults.md` | T1, T2, T3 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-rail-layout-defaults.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Order: before group 1 the session closes `plan-rail-layout-choice` (Decision 6), then group 1 (T1, T2, T3 in parallel; owns are disjoint; the contracts between them, node ids, `navHidden`, item ids and layout names, are fixed in Decisions 1-5), then group 2 (T4). Group 1 lands as one commit.

Stop rules:
- T2 stops and reports if, before its edits, `bun test dg-nav/tests/layout.test.mjs` fails or `cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json` exits non-zero (setup/ changed outside this plan).
- After group 1, `bun test dg-nav/tests dg-settings/tests dg-skills/tests` passes with the baseline counts or more (new tests only add; T1 and T2 edit the cases Task detail names).

## Checks

```verify
V1: bun test dg-nav/tests/nav.test.mjs && bun test dg-skills/tests && herdr-app check dg-nav/mods/dg-nav 2>&1 | grep -q 'check passed' && herdr-app check dg-skills/mods/dg-skills 2>&1 | grep -q 'check passed' && N=dg-nav/mods/dg-nav/nav.js && rg -qF 'export function pagesOf' $N && rg -qF 'export function hiddenOf' $N && rg -qF 'export function visibleItems' $N && rg -qF 'sides: ["files", "changes", "prs", "tasks", "inbox", "skills"], pages: ["dashboard", "usage"]' $N && rg -qF 'export const STRIP_WIDTH = 264' $N && rg -qF 'export function shapeOf' $N && M=dg-nav/mods/dg-nav/main.js && rg -qF 'hiddenOf(shared("style.settings"))' $M && rg -qF 'visibleItems(' $M && rg -qF 'strip-' $M && rg -qF '"rail.state"' $M && test "$(rg -cF 'run("mod.open", { name: "dg-settings" })' $M)" = 2 && rg -qF 'v?.side === "skills" && !v?.collapsed' dg-skills/mods/dg-skills/main.js && rg -qF 'dg-workbench-layout-rail' dg-nav/README.md && ! rg -qF 'dg-workbench-layout-panel' dg-nav/README.md dg-nav/RECIPE.md && rg -qF 'navHidden' dg-nav/RECIPE.md
V2: bun test dg-nav/tests/layout.test.mjs && git show d5178d9:setup/main-folders.json | cmp -s - setup/main-folders-rail.json && test ! -e setup/main-folders-panel.json && bash -n tools/sync-layout.sh && bash tools/sync-layout.sh >/dev/null && test ! -e dg-workbench-layout/layouts/dg-workbench-layout-panel.json && cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && cmp -s setup/main-folders-rail.json dg-workbench-layout/layouts/dg-workbench-layout-rail.json && sed -e 's/"layout:main-folders"/"layout:dg-workbench-layout"/' -e 's/"layout:main-folders-rail"/"layout:dg-workbench-layout-rail"/' setup/keys.json | cmp -s - dg-workbench-layout/keys.json && rg -qF '"layout:main-folders-rail"' setup/keys.json && ! rg -qF 'main-folders-panel' setup/keys.json tools/sync-layout.sh && bash -n install.sh && H=$(mktemp -d) && mkdir -p "$H/layouts" && ln -s "$PWD/dg-workbench-layout/layouts/dg-workbench-layout-panel.json" "$H/layouts/dg-workbench-layout-panel.json" && HERDR_APP_HOME="$H" bash install.sh --no-tasks --setup dg-nav >/dev/null && test "$(readlink "$H/layouts/dg-workbench-layout.json")" = "$PWD/dg-workbench-layout/layouts/dg-workbench-layout.json" && test "$(readlink "$H/layouts/dg-workbench-layout-rail.json")" = "$PWD/dg-workbench-layout/layouts/dg-workbench-layout-rail.json" && test ! -L "$H/layouts/dg-workbench-layout-panel.json" && HERDR_APP_HOME="$H" bash install.sh --uninstall dg-nav >/dev/null && test -z "$(ls -A "$H/layouts")" && H2=$(mktemp -d) && mkdir -p "$H2/layouts" && echo '{}' > "$H2/layouts/dg-workbench-layout-panel.json" && HERDR_APP_HOME="$H2" bash install.sh --no-tasks --setup dg-nav >/dev/null && test -f "$H2/layouts/dg-workbench-layout-panel.json" && rg -qF 'main-folders-rail.json' tools/demo/setup.sh && rg -qF '"layout":"main-folders-rail"' tools/demo/setup.sh && rg -qF 'dg-workbench-layout-rail' README.md && rg -qF 'dg-workbench-layout-rail' dg-workbench-layout/README.md && rg -qF 'dg-workbench-layout-rail' dg-workbench-layout/RECIPE.md && ! rg -qF 'dg-workbench-layout-panel' README.md dg-workbench-layout/RECIPE.md && for p in rail-git-tabs; do rg -qF 's/"layout:main-folders-rail"/"layout:dg-workbench-layout-rail"/' docs/tasks/plan-$p.md || exit 1; done
V3: bun test dg-settings/tests/layout-pick.test.mjs dg-settings/tests/style.test.mjs && bun test dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && P=dg-settings/mods/dg-settings/style.js && rg -qF 'export const NAV_ITEMS' $P && rg -qF 'export function cleanNavHidden' $P && rg -qF 'export function toggleNavHidden' $P && L=dg-settings/mods/dg-settings/layout-pick.js && rg -qF 'export function layoutShape' $L && rg -qF 'export function layoutTarget' $L && S=dg-settings/mods/dg-settings/main.js && rg -qF 'from "./layout-pick.js"' $S && rg -qF 'toggleNavHidden(' $S && rg -qF 'st-style-nav' $S && rg -qF 'st-style-layout' $S && rg -qF '"layout.switch"' $S && rg -qF 'id: "style"' $S && rg -qF 'st-style-corners' $S && rg -qF 'navHidden' dg-settings/RECIPE.md && rg -q -i 'rail and strip' dg-settings/README.md
```

## Decisions

1. **Names: the panel layout takes the plain name, the rail gets `-rail`** (the person's choice).
   - `setup/main-folders.json` = panel layout → gallery `dg-workbench-layout.json`; `setup/main-folders-rail.json` = rail layout, byte-unchanged from today's `setup/main-folders.json` → gallery `dg-workbench-layout-rail.json`. Rule: rail = panel name + `-rail`.
   - Keys: `setup/keys.json` keeps `"layout:main-folders"` (now the panel layout's) and renames the header `"layout:main-folders-panel"` to `"layout:main-folders-rail"` in place; both sections already hold the same entries (`layout.test.mjs:203-208`). `tools/sync-layout.sh` writes keys with `sed -e 's/"layout:main-folders"/"layout:dg-workbench-layout"/' -e 's/"layout:main-folders-rail"/"layout:dg-workbench-layout-rail"/'`; the same two expressions go into the copy test and the `sed` clause of plan-rail-git-tabs in Prerequisites 2.
   - `layoutTarget(name, shape)` (`layout-pick.js`): `base = String(name || "dg-workbench-layout").replace(/-(rail|panel)$/, "")`; `rail` → `base + "-rail"`, `panel` → `base`. A legacy `-panel` name counts as its base, so the Layout row works from a stale `dg-workbench-layout-panel`. `layoutShape` is unchanged.
   - dg-nav knows no layout name (shape comes from the tree), so it needs no rename.
2. **Migration: none automatic** (Gate). What a person on today's names gets after pulling:
   - On `dg-workbench-layout` (rail): the same name now holds the panel tree. Herdr's `.state` clicks keyed by node ids that exist in both trees carry over (`sidebar` hidden and width, `views` pick; `AGENTS.md:254-256`); `sidebar` is the Spaces column in the panel layout, so a folded side bar becomes a folded Spaces column (`ctrl-shift-b` shows it; dg-agents and dg-workspace-chrome toggle the plain sidebar when there is no `rail` node, `dg-agents/mods/dg-agents/main.js:25`, `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:21`). `rail.state` side `spaces` is ignored in the panel shape (`nav.js:194`). One pick of Left rail (Settings > Style > Layout) switches to `dg-workbench-layout-rail`, which has no `.state` yet: it starts on Spaces with defaults. Whether Herdr re-reads a symlinked layout file live or only on restart is [UNVERIFIED]; M1 checks it.
   - On `dg-workbench-layout-panel`: the gallery file is deleted, so the link dangles; what Herdr shows with a missing active layout (its name is the `layout` key of `shared.json`) is [UNVERIFIED]; M0 picks `dg-workbench-layout` by hand.
   - `install.sh --setup` links `dg-workbench-layout` and `dg-workbench-layout-rail`, and removes `layouts/dg-workbench-layout-panel.json` only when it is a symlink whose target starts with `$root/dg-workbench-layout/` (ours), printing that the right panel is now `dg-workbench-layout`; a real file of that name is left alone. `--uninstall` unlinks all three names when they are links. No edit of `shared.json` (Herdr writes it while running).
3. **Skills inside the panel in the panel layout; a page in the rail layout.**
   - Panel layout tree: the `skills` block (unchanged fields) moves from the end of `views` to the end of `panel-body`: `views` = `terminals`, `dashboard`, `usage`; `panel-body` = `changes`, `prs`, `tasks`, `inbox`, `skills` (one dg-skills block; a mod in both places would run twice).
   - `nav.js`: `SHAPES.rail = { stack: "sidebar-body", fold: "sidebar", sides: SIDE_IDS, pages: PAGE_IDS }`; `SHAPES.panel = { stack: "panel-body", fold: "panel", sides: ["files", "changes", "prs", "tasks", "inbox", "skills"], pages: ["dashboard", "usage"] }`. New `pagesOf(shape)` = `SHAPES[shapeKey(shape)].pages`; every `PAGE_IDS` use in `reduceBase` (`:117`, `:128`) and `stateFromLayout` (`:200-201`) becomes `pagesOf(shape)`. `PAGE_IDS`, `SIDE_IDS`, `ITEMS`, `CAPS`, `panelOf`, `navView`, `tooltipOf` stay as they are (`panelOf("skills")` = `"skills"`).
   - `itemsOf("panel")` = `ITEMS` without `spaces`, with the `skills` entry as a new object `{ ...item, kind: "side" }` (so `icon`/`stripIcon` treat it as a side); `itemsOf("rail")` stays `ITEMS` itself. 7 items, `STRIP_WIDTH` stays 264; `ctrl-space 8` stays `dg-nav.view:skills` in both layouts.
   - Effects: in the panel shape `view:skills` opens the panel on Skills (`layout.select {stack: "panel-body", child: "skills"}` + `layout.show {id: "panel"}`), a second Skills click folds it, Skills never enters `pages` (no page tab), and a `views` pick of `skills` (an old `.state`) reads as Terminals. dg-inbox's `run("dg-nav.view:skills")` (`dg-inbox/mods/dg-inbox/main.js:465`) works in both.
   - dg-skills scans only when shown (`dg-skills/mods/dg-skills/main.js:140-146`): `shown()` becomes `{ const v = shared("nav.view"); return v?.id === "skills" || (v?.side === "skills" && !v?.collapsed); }`.
4. **Hidden icons: `style.settings.navHidden`.**
   - Value: an array of item ids (`spaces`, `files`, `git`, `tasks`, `inbox`, `dashboard`, `usage`, `skills`); absent or empty = all shown. Saved in `${appHome()}/data/style/settings.json` by the Style page's existing `updateStyleSettings` (`main.js:971-989`); dg-nav already seeds `style.settings` from that file at start (`dg-nav/mods/dg-nav/main.js:52-60`), so no new file, key or loader.
   - dg-nav `hiddenOf(raw)` = the ids of `ITEMS`, in `ITEMS` order, that `raw?.navHidden` (when an array) contains; else `[]`. `visibleItems(shape, hidden)` = `itemsOf(shape).filter((i) => !hidden.includes(i.id))`.
   - Render (`main.js`): `const hidden = hiddenOf(shared("style.settings"))`; the rail draws `visibleItems("rail", hidden)` split by `kind` (side group, divider, page group; the divider only when both groups are non-empty); the strip draws `visibleItems("panel", hidden)` in an `h_flex` with `.justify_end()`. The Settings and Add machine buttons (rail bottom, `foot` part) are not items and are always drawn.
   - The 500 ms watch starts with: `const hk = JSON.stringify(hiddenOf(shared("style.settings")))`; when it differs from `this.hiddenKey`, store it and `cx.notify()`, so a Settings change redraws within 0.5 s without relying on shared-key redraws.
   - Hidden = not drawn only. `ctrl-space <n>`, `dg-nav.view:<id>` from other mods (Quick Open → `view:files`, `dg-tabs/mods/dg-tabs/main.js:60-61`; status bar and Inbox → `view:prs`, `view:tasks`, `view:skills`, `view:usage`), the model and `nav.view` are unchanged. A hidden side that is open stays open.
   - Settings stays reachable: it is no item, so `navHidden` cannot name it (`hiddenOf`/`cleanNavHidden` drop unknown ids); its rail button, its panel-layout foot button and the global `ctrl-,` (`setup/keys.json:62`) stay.
5. **The Style page switches** (dg-settings).
   - `style.js` (stays import-free): `NAV_ITEMS` = `[{id, label, key}]` for the 8 items in `ITEMS` order (copy of dg-nav's ids, labels and keys; mods cannot import each other); `cleanNavHidden(raw)` = unique ids of `NAV_ITEMS` that the array `raw` contains, in `NAV_ITEMS` order, else `[]`; `toggleNavHidden(list, id)` = `cleanNavHidden` of `list` with `id` added when absent or removed when present (an unknown `id` returns `cleanNavHidden(list)`); `cleanStyle` keeps `navHidden: cleanNavHidden(raw.navHidden)` when that is non-empty.
   - `styleTab`: right after the `st-style-layout` group, `this.group(t, "st-style-nav", "Rail and strip", rows)` with one row per `NAV_ITEMS` entry: title = label; about = `Ctrl+Space <key> opens it even when hidden.`, prefixed for `spaces` by `Left rail only.` and for `skills` by `A page on the left rail, inside the panel in the right-panel layout.`; control = `this.toggle(t, \`st-nav-${id}\`, !hidden.includes(id), (_e, cx) => this.updateStyleSettings({ navHidden: toggleNavHidden(hidden, id) }, cx))` with `hidden = cleanNavHidden(shared("style.settings")?.navHidden)`. Shown in both layouts and when `layoutShape` is null.
   - The Layout row keeps its labels and values; its about text says Right panel is the default. A drift test in `style.test.mjs` imports `ITEMS` from `../../dg-nav/mods/dg-nav/nav.js` and asserts `NAV_ITEMS` equals its `{id, label, key}`.
6. **Demo stays on the rail.** plan-rail-layout-choice is closed by the session before group 1 (the user ticks its manual box), since its layout check breaks after the renames. The demo stays on the left rail, so previews and crops keep working. `tools/demo/setup.sh:17` copies `setup/main-folders.json` and `setup/main-folders-rail.json`; `:114` writes `"layout":"main-folders-rail"`, so README shots and `tools/crop.py` regions keep the rail tree.
7. **Branch** `feat/openbot-top5`, PR #13; no new branch.

## Alternatives considered

- A separate settings file (`data/dg-nav/settings.json`, key `nav.settings`): a second loader in dg-nav and a second save path in dg-settings for one array, while `style.settings` already has both.
- Hidden also disables the key and commands: Quick Open (`view:files`), the status-bar PR button, Inbox actions and Git chips would silently do nothing; a hidden icon is decluttering, not a lock.
- Skills as a page in both layouts with only its icon in the panel strip: the person asked for Skills inside the panel.
- A dg-skills block in both `views` and `panel-body`: two running copies (double scans), as in plan-rail-layout-choice's rejected one-file layout.
- Keeping `dg-workbench-layout-panel` as a second link to the new panel file: two names for one tree, two `.state` files, and the Layout row's name mapping gets ambiguous.
- `install.sh` rewriting `shared.json`'s `layout`: Herdr writes that file while running, so an edit races it; left as the Gate's alternative.
- Shrinking the strip block when icons are hidden: the block width is a layout-file `px`; a mod-side resize would fight Herdr's `.state`.

## Non-goals

- Editing dotfiles, `tools/sync-setup.sh` or the live `~/.config/herdr-app`.
- Regenerating `preview.png` images.
- Reordering icons or a Skills icon position different from `ITEMS` order.
- Hiding the Settings or Add machine buttons.
- Fixing the keys-copy check of plan-powertools-learnings and plan-quick-open-files-tab (broken since 75842cb); a separate chore.

## Risks

- People on `dg-workbench-layout` get the right panel after updating (Decision 2); accepted at the Gate.
- People on `dg-workbench-layout-panel` have a dangling active layout until they pick `dg-workbench-layout` (M0).
- `tools/sync-setup.sh` copies the dotfiles `main-folders.json` (an old right-panel tree) over `setup/main-folders.json`, now the panel layout: do not run it until the dotfiles layout is updated.
- Branches of plan-session-restore, plan-unify-files-changes and plan-project-search edit `setup/main-folders.json` as the rail tree; on merge those edits must move to `setup/main-folders-rail.json` (and be reapplied to the panel tree where they apply).
- dg-skills was built for a full-width page; in a 368 px panel rows may truncate (M2 checks; drag the panel up to its 900 px maximum if rows truncate).

## Rollback

Revert the group 1 commit and run `./install.sh --setup` (relinks `dg-workbench-layout-panel`); delete the link `~/.config/herdr-app/layouts/dg-workbench-layout-rail.json`; pick `dg-workbench-layout` (rail again) or `dg-workbench-layout-panel`. `navHidden` left in `data/style/settings.json` is ignored by the old code and dropped by the old `cleanStyle` on the next Style save.

## Context

- dg-nav model: `dg-nav/mods/dg-nav/nav.js:23-36` (ITEMS, SIDE_IDS, PAGE_IDS), `:50-66` (SHAPES, shapeOf, itemsOf, STRIP_WIDTH), `:101-150` (reduce), `:156-165` (layoutOps), `:191-207` (stateFromLayout), `:211-217` (navView).
- dg-nav view: `dg-nav/mods/dg-nav/main.js:40-60` (init, `foot`/`window` parts, `style.settings` seed), `:71-91` (watch), `:150-175` (icon, stripIcon), `:197-244` (render; Settings buttons `:212`, `:241`).
- Panel layout tree today: `setup/main-folders-panel.json` (`views` with `skills`, `panel-body` with `changes`, `prs`, `tasks`, `inbox`; printed with a Python walk, 2026-12-11); tests `dg-nav/tests/layout.test.mjs:152-208`; nav tests `dg-nav/tests/nav.test.mjs:420-427`, `:476-484`.
- Keys: `setup/keys.json:51-62` (ctrl-space, ctrl-,), `:85-106` (both layout sections).
- Scripts: `tools/sync-layout.sh:8-11`; `install.sh:14` (`HERDR_APP_HOME`), `:61-81`, `:114-118`; `tools/demo/setup.sh:17`, `:114`.
- dg-settings: `layout-pick.js:13-26`; `style.js:10-19`; `main.js:958-989` (load, update), `:1022-1047` (styleTab), `:723` (toggle); `look.js:26-37` (styleOf ignores unknown fields).
- Consumers of `nav.view`: `dg-skills/mods/dg-skills/main.js:141`, `dg-inbox/mods/dg-inbox/main.js:401-403`, `dg-status-bar/mods/dg-status-bar/main.js:892-893`, `dg-dashboard/mods/dg-dashboard/main.js:64-66`, `dg-changes/mods/dg-changes/main.js:1072`, `dg-tabs/mods/dg-tabs/main.js:198`.
- Herdr: `~/.config/herdr-app/AGENTS.md:184-186` (`layout.switch`, `shared("layout")`), `:254-256` (`.state` clicks).
- Planner: opus/high; 6 explorers started (cheap tier; explorer-5 never replied, its facts were read directly), no follow-ups; consultants: none (strong planner, `planner.md` May ask).

## Task detail

### T1 dg-nav and dg-skills
- At HEAD `d5178d9`, `settle` is the identity: a preview page is not closed on leaving it. The new tests expect that existing behaviour. The sha is not a stop condition.
- `nav.js`: Decisions 3-4 (`SHAPES` with `pages`, `pagesOf`, `itemsOf` panel `skills` as side, `hiddenOf`, `visibleItems`). Keep every existing export and every `"rail"` default.
- `main.js`: import `hiddenOf`, `visibleItems`; render and the watch per Decision 4. The rail drawing is unchanged when nothing is hidden.
- `dg-skills/mods/dg-skills/main.js:141`: the `shown()` of Decision 3, comment updated.
- Docs: `dg-nav/README.md` (right-panel layout is the default `dg-workbench-layout`, the rail is `dg-workbench-layout-rail`; Skills opens in the panel there; icons can be hidden in Settings > Style > Rail and strip, keys still work); `dg-nav/RECIPE.md` (`SHAPES.pages`, `pagesOf`, `hiddenOf`, `visibleItems`, `navHidden`; layout ids contract: `panel-body` holds `skills`); `dg-skills/README.md` (a page tab on the rail layout, inside the right panel on the default layout).

### T2 Layouts, keys, scripts, docs
- `git mv setup/main-folders.json setup/main-folders-rail.json`, then `git mv setup/main-folders-panel.json setup/main-folders.json`; in the new `setup/main-folders.json` move the `skills` node per Decision 3 (only that). `git rm dg-workbench-layout/layouts/dg-workbench-layout-panel.json`.
- `setup/keys.json:96` header per Decision 1; edit `tools/sync-layout.sh` per Decision 1, then run it (regenerates both gallery layouts and `dg-workbench-layout/keys.json`).
- `install.sh` per Decision 2: help line 7 names both layouts; `install_setup` loops over `dg-workbench-layout dg-workbench-layout-rail`, then removes our old `-panel` link; its echo says right panel (default) and left rail; the uninstall loop adds `dg-workbench-layout-rail dg-workbench-layout-panel`.
- `tools/demo/setup.sh` per Decision 6.
- `layout.test.mjs`: A = `setup/main-folders-rail.json`, B = `setup/main-folders.json`; the copy test maps `-rail` and plain names; the cases in Tests.
- Docs: the default is the right panel (`dg-workbench-layout`); the left rail is `dg-workbench-layout-rail`; Settings > Style > Layout switches; one migration line in `dg-workbench-layout/README.md` for people on the old names (the only place the old `-panel` name stays).
- In `plan-rail-git-tabs`, replace only the `sed` clause named in Prerequisites 2 with the two-expression `sed` of Decision 1 (keep its form, change only the `sed` arguments).

### T3 Settings
- `layout-pick.js` per Decision 1 (comment: rail = name + `-rail`, a legacy `-panel` counts as the base); `style.js`, `styleTab` and the import per Decision 5.
- Docs: `dg-settings/README.md:41` adds the "Rail and strip" switches and says Right panel is the default; `dg-settings/RECIPE.md:16` names `layoutTarget`'s `-rail` rule and `navHidden` in `style.settings`.

## Tests

- T1 `nav.test.mjs` (the 72 existing dg-nav tests stay green; edit only the SHAPES assertion `:421-422` and the `views: "skills"` read `:483`, which now expects `page: null`):
  - happy: `SHAPES.panel.sides` ends with `skills`, `pagesOf("panel")` = `["dashboard", "usage"]`, `pagesOf()` = `PAGE_IDS`; `itemsOf("panel")` ids unchanged and its `skills` has `kind: "side"` while `ITEMS`' stays `page`; in `panel`, `view:skills` from the initial state gives `side: "skills"`, `collapsed: false`, `pages: []` and `layoutOps` = select `panel-body` child `skills` + `layout.show {id: "panel"}`; a second Skills click folds; `view:dashboard` still opens a page; `hiddenOf({navHidden: ["usage", "spaces"]})` = `["spaces", "usage"]`; `visibleItems("panel", ["skills"])` has 6 items.
  - edge: in `rail`, `view:skills` still opens a page tab (unchanged); `stateFromLayout` of a panel tree with `panel-body` active `skills` gives side `skills`; a rail tree with prev side `skills` falls back; `hiddenOf` of `null`, `{}`, `{navHidden: "x"}`, `{navHidden: ["settings", "nope"]}` is `[]`; `visibleItems("rail", [])` is `ITEMS`.
- T1 dg-skills: `n/a: shown() reads a shared key inside a View; V1 pins the line and dg-skills/tests and herdr-app check must still pass`.
- T2 `layout.test.mjs`: every existing rail-layout assertion now reads `main-folders-rail.json` and passes unchanged; B: `views` children `["terminals", "dashboard", "usage"]`; `panel-body` children `["changes", "prs", "tasks", "inbox", "skills"]` on `dg-changes`, `dg-prs`, `dg-tasks`, `dg-inbox`, `dg-skills`; B's `skills` block deep-equals A's; B's `views` deep-equals A's `views` without its `skills` child; `status` equal; exactly one `dg-skills` block in each layout (edge); keys `layout:main-folders-rail` has the same entries in the same order as `layout:main-folders`; the copy test covers both gallery files and both `sed` expressions. Install behaviour is in V2 (sandboxed `HERDR_APP_HOME`: both links, our old `-panel` link removed, a real `-panel` file kept, uninstall leaves `layouts/` empty).
- T3 `layout-pick.test.mjs`: `layoutTarget("dg-workbench-layout", "rail")` = `dg-workbench-layout-rail`; `("dg-workbench-layout-rail", "panel")` = `dg-workbench-layout`; `("main-folders", "rail")` = `main-folders-rail`; same shape returns the name (`("dg-workbench-layout", "panel")`, `("dg-workbench-layout-rail", "rail")`); edge: legacy `("dg-workbench-layout-panel", "rail")` = `dg-workbench-layout-rail` and `(…-panel, "panel")` = `dg-workbench-layout`; `(null, "rail")` = `dg-workbench-layout-rail`, `(null, "panel")` = `dg-workbench-layout`; `layoutShape` tests unchanged. `style.test.mjs`: `NAV_ITEMS` matches dg-nav `ITEMS` `{id, label, key}`; `cleanNavHidden(["usage", "files", "usage", "settings"])` = `["files", "usage"]`; `cleanNavHidden("x")` = `[]`; `toggleNavHidden([], "skills")` = `["skills"]`, `toggleNavHidden(["skills"], "skills")` = `[]`, unknown id returns the cleaned list; `cleanStyle({navHidden: ["git"], corners: "round"})` = `{corners: "round", navHidden: ["git"]}`; `cleanStyle({navHidden: []})` = `{}`; the existing `cleanStyle` tests unchanged.

## Manual steps

Validated by build/tests only, NOT tested live (workers cannot run Herdr). M0: pull, run `./install.sh --setup` (expect the "removed old link dg-workbench-layout-panel.json" line if you had it), merge the `layout:dg-workbench-layout-rail` keys section of `dg-workbench-layout/keys.json` into your live keys, restart Herdr; if it was on `dg-workbench-layout-panel`, pick `dg-workbench-layout` in Herdr's layout picker (`ctrl-shift-l`).
- M1: on `dg-workbench-layout` the right panel shows (Spaces left, strip in the tab bar). Settings > Style > Layout shows Right panel; pick Left rail: `dg-workbench-layout-rail` shows the rail, starting on Spaces; pick Right panel: back. Report whether the old rail `.state` folded the Spaces column (Decision 2).
- M2 (right panel): the Skills icon opens Skills inside the right panel (no page tab), a second click folds it; `ctrl-space 8` and an Inbox "open skills maintenance" action do the same; the Skills list scans while shown; rows are readable at 368 px and wider. Dashboard and Usage still open as page tabs beside the panel.
- M3 (left rail): Skills still opens as a page tab; nothing else changed with no icon hidden.
- M4 (both layouts): Settings > Style > Rail and strip: switch off Files, Usage and Skills: their icons go within a second, the strip's icons sit at its right end, the rail's divider hides when a group is empty; `ctrl-p` Quick Open still opens Files; `ctrl-space 7` still opens Usage; Settings button and `ctrl-,` still open Settings; switch all icons off: Settings still opens; restart Herdr: the choice is kept; switch them back on.
- M5: re-run plan-rail-git-tabs M1 on the rail layout quickly.

## Todo

- [x] T1 dg-nav Skills side, hidden icons, dg-skills shown (V1)
- [x] T2 renames, Skills block, keys, scripts, install, docs (V2)
- [x] T3 Settings switches and `-rail` Layout rule (V3)
- [ ] Manual M0-M5 (live)

## As built at close

- T1: `pagesOf`/`visibleItems` written as `function` declarations for V1; `dg-nav/RECIPE.md` layout-test line also renamed to `main-folders-rail.json`.
- T2: V2's `test -z "$(ls -A ...)"` passed vacuously (`ls` is aliased to `exa` here); install/uninstall in the sandbox were re-run by hand with `command ls -A` and behaved as planned. Some rail-era feature prose in `dg-workbench-layout/README.md` and `RECIPE.md` was not reworded.
- T3: none. Migration Gate: no automatic migration (user approved the default).
- Workers ran at planned tiers, no escalations.

Planner: opus/high, ~188k tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/3/5 (round 1 only)

## Baseline
```text
d5178d9a5707028843552c4b4b99914816da071f
 M docs/tasks/plan-rail-layout-choice.md
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-fork-upstream-sync.md
?? docs/tasks/plan-git-panel-layout.md
?? docs/tasks/plan-rail-layout-defaults.md
?? docs/tasks/plan-workflow-canvas.md
```
