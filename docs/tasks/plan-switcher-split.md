# Plan: split the switcher into the pickers' place and the Settings/Add machine place

Status: draft, waiting for approval (2026-12-13).

## Goal

Settings > Style > Layout has two rows instead of one: where the server and profile pickers sit (top of the side bar, its foot, or the bottom of the icon column) and where Settings and Add machine sit (foot of the side bar or bottom of the icon column). Both can share a spot. The presets and existing layouts look as today.

## Approach

The foot row, the head row and the icon column carry small marks saying whether they hold the pickers or the buttons. A mark is written only where it differs from how an old layout reads, so the preset layouts stay byte for byte the same and old files need no rewrite. Spaces hides its pills when a nav block holds the pickers.

- Marks on existing blocks, not a new block per spot: new blocks would change every preset layout.
- Outside the Spaces list the pickers are the compact letter buttons the Chat home has; the wide pills do not fit the icon column.
- In a Spaces home those buttons hand each pick to Spaces, which keeps its rules; a direct write would be undone by Spaces.
- "Top of the side bar" for Settings and Add machine goes away; old layouts with it read as the foot.
- Next to the server button, Add machine lives in its menu (no +), as in the Chat home today.

## Steps

- T1 Builder, nav reading and drawing, with tests
- T2 Spaces hides its pills and accepts picks from the nav
- T3 Two Settings rows, READMEs and RECIPEs

## Tests

- V1 Builder: presets, round trips, old layouts read.
- V2 Nav: each spot draws the right buttons.
- V3 Settings keeps an identical builder copy.
- V4 Shipped layout unchanged after regeneration; fixtures untouched.
- V5 Nav passes the mod check; old field gone.
- V6 Spaces tests pass, new one included.
- V7 Spaces passes the mod check.
- V8 Settings passes the mod check with both rows.
- V9 Docs describe the two rows.
- Manual: every spot in both homes draws as described.
- Manual: picks from the foot or column change the Spaces list.

## Risks

- Spaces may hide or show its pills a moment late after a layout change. A manual step checks it.

## Open questions

- In a Spaces home, the moved server button shows only with a machine besides this computer, as Spaces' chips do. Default: yes.
- An old layout with the switcher on top reads as pickers on top, buttons at the foot. Default: yes.
- Which order for this plan and plan-settings-restructure (a draft, not approved, whose V1 pins both compose.js files unchanged)? Default: this plan runs first; when the restructure runs, its V1 drops the two compose.js files from its unchanged check.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `herdr-app check <mod dir>` = its mod check (prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; dg-nav = the navigation mod (rail, strip, head and foot rows); dg-spaces = the Spaces list mod; dg-settings = the Settings overlay; dg-herd = the Chat list mod; compose.js = the pure layout builder `dg-nav/mods/dg-nav/compose.js`, byte-copied to `dg-settings/mods/dg-settings/compose.js`; placements = the options object compose.js builds from (`normalize`, `compose`, `optionsOf`, `PRESETS`); preset = a named placements object (`workbench`, `rail`, `chat`); home = the home list, `spaces` (dg-spaces + dg-agents) or `chat` (dg-herd); rail = the 44 px icon column, block id `rail`, at the left (`nav: "rail"`) or right edge (`nav: "railR"`); icon column = the rail; strip = dg-nav's icon row in the tab bar (`nav: "top"`); head row / foot row = the 36 px dg-nav blocks `sidebar-head` (`props.part: "head"`) and `sidebar-foot` (`props.part: "foot"`) in the home side bar; host = a dg-nav block that can draw the bottom group: the head row, the foot row or the rail; pickers / selector = the server (machine) picker and the profile picker; buttons = Settings (gear) and Add machine (+); pills = dg-spaces' machine chips or dropdown and its profile segmented row at the top of the Spaces list; switcher = the old single placement option (`"rail" | "head" | "foot"`, alias `"sidebar"` = foot); features = `featuresOf(tree)` in `dg-nav/mods/dg-nav/nav.js`, what dg-nav reads from the layout every 500 ms; fixtures = `dg-nav/tests/fixtures/{workbench,rail,chat}.json`, the preset trees; shipped layout = `dg-workbench-layout/layouts/dg-workbench-layout.json`, written by `tools/sync-layout.sh` from `PRESETS.workbench`; LEGACY = compose.js's map of old layout names to presets; `space-folders.machine` / `space-folders.profile` = the shared keys of the shown machine and profile; `space-folders.machinePick` = the existing shared key a popup sets to ask dg-spaces to pick a machine; `space-folders.profilePick` = the new shared key asking dg-spaces to pick a profile; `herd.blocked` = dg-herd's shared map of blocked agents per machine; plan stems (`plan-<x>`) = files `docs/tasks/plan-<x>.md`.

## Scope

Repo `C:\Users\dougl\src\herdr-mods`, branch `feat/rail-layout` (stay on it, no new branch), HEAD `0e3b2d3`.

Changed ranges at `0e3b2d3` (line numbers are approximate; workers locate each by text):
- T1: `dg-nav/mods/dg-nav/compose.js:6-9` (header comment), `:33-51` (`PRESETS`, value lists), `:59-82` (`normalize`), `:110-113` and `:133-141` (fragments `RAIL`, `SIDEBAR_FOOT`, `SIDEBAR_HEAD`), `:220-228` (`sideBar` rows), `:284-288` (`compose` rail push), `:325-354` (`optionsOf`), new export `hostsOf` before `optionsOf`; `dg-settings/mods/dg-settings/compose.js` (whole file, byte copy); `dg-nav/mods/dg-nav/nav.js:1-10` (header comment), `:104-136` (`featuresOf`, its comment), new exports `hostParts` and `rowActs` after `featuresKey`; `dg-nav/mods/dg-nav/main.js:26-34` (header comment), `:40` (import), `:63-78` (comment, acting rule), `:106-117` (timer early return), `:214-225` (`pickServer`), `:309-390` (`serverButton` popup subtitle, `profileButton`), `:417-426` (row render), `:446-464` (rail bottom); `dg-nav/tests/compose.test.mjs:14-28`, `:60-67`, `:114-117`, `:132-136`, `:146`, `:151-174` plus new tests; `dg-nav/tests/nav.test.mjs:638`, `:691-692` plus new tests. Behaviour change: yes (new options; presets and old layouts: no).
- T2: `dg-spaces/mods/dg-spaces/machines.js` (new export after `:34`); `dg-spaces/tests/machines.test.mjs` (new tests only), plus `selectorElsewhere` added to the import on line 2; `dg-spaces/mods/dg-spaces/main.js:16` (import), `:1768-1771` (pick channels), `:1848-1855` (header and `profile-switch` row). Behaviour change: yes, only when a dg-nav block has `props.selector === true`.
- T3: `dg-settings/mods/dg-settings/main.js:1179` (one row becomes two); docs `dg-nav/README.md:101`, `:118`, `dg-nav/RECIPE.md:13`, `:55`, `:68`, `:100`, `dg-settings/README.md:51`, `dg-settings/RECIPE.md:17`, `dg-spaces/README.md:61`, `dg-spaces/RECIPE.md:12` (one new bullet after it). Behaviour change: yes (Settings rows).
- Generated, expected byte-unchanged (V4): `dg-workbench-layout/layouts/dg-workbench-layout.json`, `dg-workbench-layout/keys.json`, `dg-nav/tests/fixtures/*.json`. Nobody edits them; T1 runs `tools/sync-layout.sh` and V4 proves no diff; `tools/sync-layout.sh` covers only `dg-workbench-layout/`, and fixtures are guarded by V1's "presets rebuild" test.
- Not touched: `dg-nav/mods/dg-nav/servers.js` and its tests (reused as is), `dg-nav/mods/dg-nav/look.js`, `dg-settings/mods/dg-settings/look.js`, dg-herd, dg-agents, dg-tabs, `README.md` (its line 146 still holds: the Chat preset keeps the server switcher at the bottom of the icon bar), `dg-workbench-layout/README.md` and `RECIPE.md` (they describe the presets, which do not change), `dg-prs/*`, `dg-changes/*`, `tools/sync-layout.sh`, `~/.config/herdr-app`.

Prerequisites: HEAD `0e3b2d3` (`git rev-parse --short HEAD`, 2026-12-13); `git status --short` (2026-12-13) is empty, so every owned path is clean. Tools: node v26.14.0, bun 1.4.5, herdr-app 0.1.21, ripgrep 16.0.0, git 2.56.1, Git Bash (`bash` on PATH for `verify_plan.py`). Baselines (2026-12-13, at `0e3b2d3`): `cd dg-nav && node --test tests/` 95 pass, 0 fail (58 s); `cd dg-settings && node --test tests/` 34 pass; `cd dg-spaces && bun test tests/` 38 pass (dg-spaces tests import `bun:test`, so `node --test` fails there by design); `herdr-app check` passes for dg-nav, dg-settings and dg-spaces; `bash tools/sync-layout.sh` leaves `git status` clean. Open plans in `docs/tasks/` whose owns or checks name an owned path (from the `verify_plan.py` L7 rule run on 2026-12-13; none is executing, each cites older line numbers, and none pins the new options): written alongside this one: plan-settings-restructure (draft 2026-12-13, untracked; owns dg-settings main.js, README and RECIPE, and its V1 pins `git diff --quiet 0e3b2d3 -- dg-settings/mods/dg-settings/compose.js dg-nav/mods/dg-nav/compose.js`, which this plan's T1 breaks: see Open questions; T3 locates its row and doc edits by text, so that plan's moves in Settings do not block it); drafts: plan-rail-layout (status still draft, but its work landed on this branch at `7e21ca1`; owns nav.js, main.js, nav.test.mjs, dg-nav and dg-settings docs, dg-settings main.js: the server and profile buttons reused here), plan-rail-git-tabs (nav.js, main.js, nav.test.mjs, dg-nav docs), plan-exec-limit (dg-spaces main.js and RECIPE), plan-spaces-picker (dg-spaces main.js, README, RECIPE: the header row this plan edits), plan-visual-choice (dg-settings main.js, README, RECIPE); checks pass or implemented: plan-layout-placement (created compose.js, its copy, compose.test.mjs and the fixtures, edited nav.js, main.js, nav.test.mjs, dg-settings main.js and the dg-nav and dg-settings docs: this plan replaces its `switcher` option), plan-machine-chips (dg-spaces machines.js, machines.test.mjs, main.js, README, RECIPE, dg-settings main.js and docs: the chips hidden here), plan-rail-layout-defaults, plan-panel-style, plan-rail-style (nav main.js, dg-nav RECIPE, dg-settings main.js and docs), plan-gallery-marketing (the dg-nav, dg-settings and dg-spaces READMEs and RECIPEs), plan-live-ports, plan-machine-follow, plan-project-search, plan-session-hibernate, plan-settings-rework, plan-theme-choice (dg-settings main.js and docs).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Builder options `selector` and `buttons`, host props, `hostsOf`, legacy read, copy; `featuresOf`, `hostParts`; dg-nav draws per host; tests; sync run | high | mid | Modify `dg-nav/mods/dg-nav/compose.js`; Modify `dg-settings/mods/dg-settings/compose.js`; Modify `dg-nav/mods/dg-nav/nav.js`; Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-nav/tests/compose.test.mjs`; Modify `dg-nav/tests/nav.test.mjs` | - | 1 | V1, V2, V3, V4, V5 |
| T2 Spaces: `selectorElsewhere`, pills hidden when a nav block holds the pickers, `space-folders.profilePick` channel, test | medium | cheap | Modify `dg-spaces/mods/dg-spaces/machines.js`; Modify `dg-spaces/tests/machines.test.mjs`; Modify `dg-spaces/mods/dg-spaces/main.js` | - | 1 | V6, V7 |
| T3 Settings rows `st-layout-selector` and `st-layout-buttons`; READMEs and RECIPEs (verbatim Target text) | low | cheap | Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-nav/README.md`; Modify `dg-nav/RECIPE.md`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md`; Modify `dg-spaces/README.md`; Modify `dg-spaces/RECIPE.md` | T1, T2 | 2 | V8, V9 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-switcher-split.md` | T1, T2, T3 | 3 | `python3 -I C:/Users/dougl/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-switcher-split.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: cd dg-nav && node --test tests/compose.test.mjs
V2: cd dg-nav && node --test tests/nav.test.mjs tests/servers.test.mjs tests/layout.test.mjs
V3: cd dg-settings && node --test tests/
V4: bash tools/sync-layout.sh && git diff --exit-code -- dg-workbench-layout dg-nav/tests/fixtures
V5: herdr-app check dg-nav/mods/dg-nav && ! rg -n '\.switcher\b|switcher:' dg-nav/mods/dg-nav/nav.js dg-nav/mods/dg-nav/main.js
V6: cd dg-spaces && bun test tests/
V7: herdr-app check dg-spaces/mods/dg-spaces
V8: herdr-app check dg-settings/mods/dg-settings && rg -q 'st-layout-selector' dg-settings/mods/dg-settings/main.js && rg -q 'st-layout-buttons' dg-settings/mods/dg-settings/main.js && ! rg -q 'st-layout-switcher|patch\("switcher"\)' dg-settings/mods/dg-settings/main.js
V9: ! rg -n -e 'switcher set to Head' -e 'the profile switcher, the left side bar' -e 'header, switcher and left-side-bar' -g '*.md' dg-nav dg-settings dg-spaces && rg -qi 'bottom of the icon column' dg-settings/README.md && rg -q 'profilePick' dg-spaces/RECIPE.md && rg -q 'hostsOf' dg-nav/RECIPE.md
```

## Decisions

1. **Two placements replace `switcher`.** `selector: "top" | "foot" | "rail"` (the pickers) and `buttons: "foot" | "rail"` (Settings and Add machine). Normalized placements are `{ nav, list, header, selector, buttons, leftStart, place }`; `switcher` is never in the output. Value lists `SELECTORS = ["top", "foot", "rail"]`, `BUTTONS = ["foot", "rail"]` replace `SWITCHERS`.
2. **Presets keep their look:** `workbench` `selector: "top", buttons: "foot"` (was switcher foot: pills in Spaces, buttons in the foot row); `rail` `selector: "top", buttons: "rail"` (was rail: pills in Spaces, buttons at the column's bottom); `chat` `selector: "rail", buttons: "rail"` (was rail: Settings, profile and server at the column's bottom). Key order in each preset object: `nav, list, header, selector, buttons, leftStart, place` (presetOf compares keys, not order, but keep it readable).
3. **Repair rules (`normalize`):** let `legacy` = `"foot"` when `r.switcher === "sidebar"`, else `r.switcher` when it is `"rail"`, `"head"` or `"foot"`, else none. `buttons` = `r.buttons` when valid, else (legacy ? (legacy === "rail" ? "rail" : "foot") : `PRESETS.workbench.buttons`). `selector` = `r.selector` when valid, else (legacy and `list === "chat"` ? (legacy === "head" ? "top" : legacy) : `PRESETS.workbench.selector`). So an old Spaces placement always reads `selector: "top"` (its pills were always in the list) and an old Chat placement keeps the pickers where the old row or rail drew them. Then, without an icon column (`nav` not `rail`/`railR`): `selector` `"rail"` becomes `"foot"`, `buttons` `"rail"` becomes `"foot"`. A valid new key wins over `switcher`.
4. **Tree encoding: marks on the hosts, written only when they differ from the old reading.** Old reading (what a host with no marks does, which is exactly today's behaviour): a head or foot row holds the buttons; a row holds the pickers in a Chat home only; the rail holds the buttons when no row does, and the pickers in a Chat home when no row does. Props: `buttons: false` on a row without the buttons; `selector: true` on a row or on the rail holding the pickers in a Spaces home; `selector: false` on a Chat foot row without them. compose.js writes:
   - head row (Chat home and `selector === "top"` only): `{ mod: "dg-nav", props: { part: "head", buttons: false } }`. A Spaces home never gets a head row: its `top` is dg-spaces' own pills.
   - foot row when `buttons === "foot" || selector === "foot"`: `props` = `{ part: "foot" }`, plus `buttons: false` when `buttons !== "foot"`, plus `selector: true` when `selector === "foot"` in a Spaces home, plus `selector: false` when `selector !== "foot"` in a Chat home. Prop key order: `part`, `buttons`, `selector`.
   - rail: `content.props = { selector: true }` only when `selector === "rail"` in a Spaces home; otherwise the `RAIL` fragment as today (no props).
   - The head and foot rows sit where `sideBar` puts them today (`compose.js:220-228`); only their presence condition and props change.
   With these rules the three presets build the same trees as today (no marks needed), so the fixtures and the shipped layout stay byte-identical (V4, V1 "presets rebuild").
5. **One reader, `hostsOf(tree)`, in compose.js** (exported; pure): returns `{ selector, buttons }` with `selector` in `"head" | "foot" | "rail" | "list"` and `buttons` in `"head" | "foot" | "rail"`. Let `chat` = a node `chat` exists, `p(id)` = `find(tree, id)?.node?.content?.props ?? {}`, `head`/`foot` = the nodes `sidebar-head`/`sidebar-foot`, `rail` = the node `rail`. `buttons` = `"head"` if head and `p.buttons !== false`, else `"foot"` if foot and `p.buttons !== false`, else `"rail"`. `selector` = `"head"` if head and `(p.selector ?? chat)`, else `"foot"` if foot and `(p.selector ?? chat)`, else `"rail"` if rail and `(p(rail).selector ?? chat)`, else `"list"`. `optionsOf` maps it: `selector` `head`/`list` → `"top"`, else as is; `buttons` `head` → `"foot"` (the head is no longer a buttons place), else as is; then `normalize` as today. `featuresOf` (nav.js, which already imports compose.js) returns `selector` and `buttons` from `hostsOf` in place of `switcher`, so dg-nav draws an old tree exactly as today (an old head row in a Spaces home still draws Settings and Add machine at the head until Settings rewrites the file).
6. **What one host draws: `hostParts(f, at, many)` in nav.js** (exported; pure): `at` = `"head" | "foot" | "rail"`, `many` = 2+ server choices. Returns `{ settings, profile, server, plus }`: `settings = f.buttons === at`; `profile = f.selector === at`; `server = profile && (f.home === "chat" || many)`; `plus = settings && !server`. So the Chat home stays as today (server button always, Add machine in its popup), and a Spaces home shows a server button only with a machine besides this computer (as its chips do) and keeps + unless the server button sits beside it.
7. **dg-nav drawing (main.js):** the row (`this.switchRow`) uses `at = this.head ? "head" : "foot"`; the rail uses `at = "rail"`; `many = serverChoices(machines(), spaces()).length > 1`. Order in a row: Settings, profile (28), server (28, anchor `top_left` for the head, else `bottom_left`), + . Order at the rail's bottom: Settings, profile (wrapped as today with `pb(6)`), server, +. Sizes, ids, tooltips and the update dot exactly as the code at `main.js:417-426` (row) and `:446-464` (rail) draws them today; copy those values, change only which buttons appear. A host with nothing to draw draws only its frame (a row with its border; the rail without the bottom group).
7b. **One acting row.** A Chat home with no icons can now have a head row and a foot row at once, and today both would act as the main instance (`main.js:78`, `:108`: keys, layout commands and `chatTick` twice). New pure export `rowActs(f, at)` in nav.js: `f.nav === "off" && f.buttons === at`. With `nav: "off"` `normalize` always puts the buttons at the foot, so the foot row acts; an old tree has a single row, which holds the buttons, so it acts as today. With `nav: "top"` the strip is the main instance, as today (`main.js:78`); a row acts only when `nav` is `off`. main.js: `this.acting = !this.switchRow || rowActs(this.features, at)` at `:78`, and the timer's early return at `:108` becomes `if (this.switchRow && !rowActs(f, at))` (comment: another instance is the main one; this row only draws its buttons).
8. **Spaces home picks go through dg-spaces.** In a Spaces home (`this.features.home !== "chat"`) dg-nav never writes `space-folders.machine` or `space-folders.profile`: `pickServer(name)` sets `space-folders.machinePick` to `name` (any choice, online or not, as dg-spaces' own dropdown allows) and closes the popup; `profileButton` shows `profileLetters(profiles, cur)` with `cur = shared("space-folders.profile") ?? null` (no forced write; `--` when none) and its click sets `space-folders.profilePick` to `cur == null ? (profiles[0]?.id ?? null) : nextProfile(profiles, cur)` (a click from `--` picks the first profile). The popup row subtitle in a Spaces home is `<m> projects` or `offline` (no waiting count: `herd.blocked` belongs to the Chat home); for the same reason the server button's trigger draws no pending pill in a Spaces home (set `others` to 0 when `this.features.home !== "chat"`). The Chat home code paths are unchanged (`chatTick` still runs only there).
9. **dg-spaces hides its pills when a nav block holds them.** `selectorElsewhere(tree)` in machines.js (pure): true when any node in the tree has `content.mod === "dg-nav"` and `content.props?.selector === true`. In a Spaces home that is exactly "pickers at the foot or in the column" (Decision 4); dg-spaces never runs in a Chat home. In `render`: `const elsewhere = selectorElsewhere(layout())`; the header's left child is the chips or dropdown only when `picker && !elsewhere`, else the "Spaces" label; the `profile-switch` row is drawn only when `!collapsed && !elsewhere`. `picker` itself (machine filter, publishing, `grouped`, new space and folder targets) is unchanged.
10. **New pick channel `space-folders.profilePick`**, right after the existing `machinePick` block and the machine publish (`main.js:1768-1771`): `const ppick = shared("space-folders.profilePick"); if (ppick != null) { setShared("space-folders.profilePick", null); this.pickProfile(ppick); }`. `pickProfile` already filters by the machine's profiles and moves to that profile's last shown space.
11. **Settings rows (verbatim, Target text T3).** The `st-layout-switcher` row becomes two rows in its place, pickers first. Values are the option values of Decision 1.
12. **Tier choices.** T1 is the one with judgment (encoding, drawing, a large test rewrite) but every rule is fixed here and V1/V2 check it exhaustively: `mid`/`high`. T2 is three small edits with exact code: `cheap`/`medium`. T3 is verbatim text plus one row edit: `cheap`/`low`.

## Alternatives considered

- **Always-explicit marks** (`selector` and `buttons` on every host): self-describing trees, but every preset tree changes, so the fixtures, the shipped layout and every installed layout differ for no visible change, and old trees still need the old-reading rule anyway. Rejected.
- **Separate blocks per spot** (for example a `sidebar-pickers` block next to `sidebar-foot`): no prop rules, but new layout ids in dg-nav's contract (`dg-nav/RECIPE.md:100`), a second 36 px row when both share the foot, and the same tree churn. Rejected.
- **Moving dg-spaces' wide pills** to the foot (a second dg-spaces copy with a `part` prop): does not fit the 44 px icon column, so the column would need dg-nav's buttons anyway: two implementations of one picker. Rejected.
- **dg-nav writing `space-folders.machine` / `space-folders.profile` directly in a Spaces home:** dg-spaces republishes the machine on every render (`dg-spaces/mods/dg-spaces/main.js:1770-1771`), so the write is undone, and the direct profile write skips `pickProfile`'s move to the profile's last space. Rejected for the existing `machinePick` channel (`main.js:1187`, `:1768-1769`) plus a twin `profilePick`.
- **Keeping "Top of the side bar" for the buttons:** the request lists only foot and column for them. Old head layouts read as foot (Decision 3, 5).
- **Rewriting old layout files at start** (like `migrate()` for old names): not needed, since dg-nav draws an old tree as before and Settings rewrites the file on its next change. Rejected.

## Non-goals

- No change to the wide pills themselves, the Machine switcher setting (Auto, Chips, Dropdown), dg-herd, the strip, page icons, keys or `nav.view`.
- No new place for the pickers inside the Chat list, and no head row in a Spaces home.
- No change to `LEGACY` names or `migrate()`.

## Risks

- `layout()` in dg-spaces is read at render time; after Settings rewrites the layout, the pills hide or come back on dg-spaces' next render (Herdr re-renders every mod on any `setShared`, `gpui-kit.d.ts:22893`), not necessarily at once. [UNVERIFIED] Manual M2 checks it.
- The round-trip test grows from 82,944 to 165,888 placements (the product in `compose.test.mjs:66`, times 2); the whole dg-nav suite took 58 s at baseline (2026-12-13), so expect about 1 to 2 minutes, under the 600 s check timeout of `verify_plan.py`. [UNVERIFIED] V1 run time shows it.
- In a Spaces home dg-nav's profile button cycles profiles but cannot offer "All" (`servers.js` `nextProfile` has no null): same as the pills, which offer "All" only when no profile exists.

## Rollback

`git revert` the plan's commits, or `git checkout 0e3b2d3 -- dg-nav dg-settings dg-spaces`. Installed layout files written by the new Settings carry marks an old dg-nav ignores: an old dg-nav reads a marked foot row as the old foot (buttons, plus pickers in a Chat home), so the window still works; pick a preset once to rewrite the file.

## Context

- `dg-nav/mods/dg-nav/compose.js:33-46` presets with `switcher`; `:59-82` `normalize` (`:66-67` alias and column rule); `:133-141` row fragments; `:220-228` `sideBar` adds head/foot rows from `o.switcher`; `:284-288` rail push; `:328-354` `optionsOf` (`:342` reads switcher from node ids; `:332` workbench-tree test needs `rail`, `nav`, `sidebar-head` or `sidebar-foot`).
- `dg-nav/mods/dg-nav/nav.js:28` imports compose.js; `:104-136` `featuresOf` (`:120` switcher from ids) and `featuresKey`.
- `dg-nav/mods/dg-nav/main.js:63-78` row parts and acting rule; `:106-117` a row re-reads `featuresOf(layout())` every 500 ms; `:193-225` `chatTick`, `pickServer`; `:313-367` `serverButton` (popup subtitle `:348-349`); `:371-390` `profileButton` (forced write `:375`); `:417-426` row render; `:446-464` rail bottom (`f.switcher === "rail"`).
- `dg-nav/mods/dg-nav/servers.js:36` `pendingOf`; `:62-83` `profileList`, `currentProfile`, `nextProfile`, `profileLetters`. `:9` `serverChoices(machines(), spaces())` (the name set `many` counts; `machines`, `spaces` come from the `herdr` import at `main.js:38`).
- `dg-spaces/mods/dg-spaces/main.js:83-88` `selMachine`, `activeProfile`; `:730-754` `setProfile`, `setMachine`, `pickMachine`; `:765-774` `pickProfile`; `:1187` popup sets `machinePick`; `:1762-1771` machine publish and `machinePick` channel; `:1848-1855` header and `profile-switch` row; `:200` `narrow()` already reads `layout()`.
- `dg-spaces/mods/dg-spaces/machines.js:12` `showMachinePicker`; `:16-19` `machineSwitch`.
- `dg-settings/mods/dg-settings/main.js:1129-1143` `applyLayout` (normalize, layoutText, write); `:1156-1187` `layoutGroup`; `:1179` the switcher row.
- `dg-settings/tests/compose-copy.test.mjs:8` byte-copy guard.
- `dg-nav/tests/compose.test.mjs:14-28` combinations; `:39-45` presets vs fixtures and `optionsOf(fixture)`; `:60-67` round trip with count; `:110-150` repair rules; `:152-174` head read test. `dg-nav/tests/nav.test.mjs:630-670` features per placement (`:638` uses `switcher: "head"`); `:675-698` (`:691-692` assert `.switcher`). `dg-nav/tests/layout.test.mjs:15-16` shipped layout = `layoutText(PRESETS.workbench)`.
- `dg-nav/mods/dg-nav/gpui-kit.d.ts:22882-22888` `props()` has no "Live" note (so hosts read marks from `layout()`, not `props()`); `:22893` `setShared` re-renders every mod.
- `tools/sync-layout.sh:9` writes the shipped layout from `PRESETS.workbench`.
- Planner: strong tier; explorers 6, follow-ups 0, consultants none (a strong planner consults nobody).

## Task detail

### T1 Builder, nav reading and drawing

compose.js (edit here only, then `cp dg-nav/mods/dg-nav/compose.js dg-settings/mods/dg-settings/compose.js`):
1. Header comment `:6-9`: placements list `selector: "top" | "foot" | "rail", buttons: "foot" | "rail"`, and one sentence that an old `switcher` still reads (Decision 3).
2. `PRESETS` per Decision 2; `SELECTORS`, `BUTTONS` replace `SWITCHERS`.
3. `normalize` per Decision 3; return `{ nav, list, header, selector, buttons, leftStart, place }`.
4. `sideBar` per Decision 4: build the head and foot fragments with a small helper (`row(part, props)` cloning `SIDEBAR_HEAD`/`SIDEBAR_FOOT` and setting `content.props`); keep the placement code of `:223-227`.
5. `compose`: push the rail with `content.props = { selector: true }` only per Decision 4.
6. Add `hostsOf(tree)` (exported, with a comment stating the old reading) per Decision 5, using the file's `find`; `optionsOf` uses it in place of `:342`.

nav.js:
7. `featuresOf`: drop `switcher`; add `selector` and `buttons` from `hostsOf(tree)`; update the field comment `:104-114` and the header comment line naming "where the switcher sits".
8. Add `hostParts(f, at, many)` per Decision 6 and `rowActs(f, at)` per Decision 7b, exported, each with a one-line comment.

main.js:
9. Import `hostParts` and `rowActs`; update the header comment `:26-34` and `:63-64` to say the head/foot rows and the rail draw what `hostParts` says.
10. Acting rule `:73-78` and `:106-117` per Decision 7b (compute `at` once in `init`: `this.head ? "head" : "foot"` for a row). Row render `:417-426` and rail bottom `:458-464` per Decision 7 (replace `f.switcher === "rail"` and the `chat` branches with `hostParts`).
11. `pickServer`, `profileButton`, popup subtitle per Decision 8 (branch on `this.features.home === "chat"`; the chat branch is the current code unchanged).

Tests (node:test, same style as the files):
12. `compose.test.mjs`: combinations loop over `selector` (3) × `buttons` (2) in place of `switcher`; the round-trip count becomes `4 * 2 * 2 * 3 * 2 * 2 * 2 * 27 * 4 * 4`. Repair rules (d) become: `normalize({ nav: "top", selector: "rail", buttons: "rail" })` → foot/foot; same for `nav: "off"`; rail/railR keep rail. The `"sidebar"` alias line becomes `normalize({ switcher: "sidebar" })` → `selector: "top", buttons: "foot"`. The idempotence sample uses `{ nav: "top", selector: "rail", place: { git: "main" } }`. Rewrite the head test (`:167-173`) as: `compose({ ...PRESETS.chat, selector: "top" })` has `sidebar-head` with `content.props` deep-equal `{ part: "head", buttons: false }` and `optionsOf` gives `selector: "top"`, `buttons: "rail"`; and `offRead` asserts `selector: "top"`, `buttons: "foot"`.
13. New test "old switcher placements read as the two options": `normalize` of `{switcher:"rail"}` → top/rail; `{switcher:"foot"}` → top/foot; `{switcher:"head"}` → top/foot; `{list:"chat", switcher:"rail"}` → rail/rail; `{list:"chat", switcher:"foot"}` → foot/foot; `{list:"chat", switcher:"head"}` → top/foot; `{list:"chat", nav:"off", switcher:"rail"}` → foot/foot; `{switcher:"head", selector:"rail", buttons:"rail", nav:"rail"}` → rail/rail (new keys win).
14. New test "old layout trees read": build an old Spaces head tree from `compose(PRESETS.workbench)` by removing the `sidebar-foot` node and inserting `{ id: "sidebar-head", type: "block", size: { px: 36 }, content: { mod: "dg-nav", props: { part: "head" } } }` first in the `spaces` column; `optionsOf` gives top/foot; `hostsOf` gives `{ selector: "list", buttons: "head" }`. Same for a Chat home (`compose({ ...PRESETS.chat, nav: "off" })` has an unmarked foot row: `hostsOf` gives foot/foot; with the foot row swapped for an unmarked head row: `{ selector: "head", buttons: "head" }`, `optionsOf` top/foot).
15. New test "marks only where they differ": the preset trees contain no `buttons` or `selector` prop anywhere; `compose({ ...PRESETS.workbench, selector: "foot" })` foot row props deep-equal `{ part: "foot", selector: true }`; `compose({ ...PRESETS.rail, selector: "rail" })` rail `content.props` deep-equal `{ selector: true }`; `compose({ ...PRESETS.chat, buttons: "foot" })` foot row props deep-equal `{ part: "foot", selector: false }`; `compose({ ...PRESETS.chat, selector: "foot" })` foot row props deep-equal `{ part: "foot", buttons: false }`.
16. `nav.test.mjs`: `:638` becomes `placed("chat", { header: true, selector: "top", buttons: "foot" })`; `:691-692` assert `featuresOf(...)` `selector === "head"` and `buttons === "foot"` for that case, and `selector === "list"`, `buttons === "foot"` for `PRESETS.workbench`. New test "hostParts: what each host draws": Chat preset at rail → all of settings, profile, server true, plus false; Workbench at foot → settings and plus true, profile and server false; Spaces home from `{ ...PRESETS.rail, selector: "rail" }` at rail with `many` false → profile true, server false, plus true; with `many` true → server true, plus false; `PRESETS.workbench` at `"rail"` → all false. New test "rowActs: one main row without icons": `compose({ ...PRESETS.chat, nav: "off", selector: "top" })` has both rows, `rowActs(f, "foot")` true and `rowActs(f, "head")` false; with `nav: "rail"` both false; the old Spaces head tree of item 14 with `nav` off (remove the `rail` node) gives `rowActs(f, "head")` true.
17. Run `bash tools/sync-layout.sh`; it must leave the generated files unchanged (V4). If V4 shows a diff, the encoding is wrong: fix compose.js, never the fixtures.

### T2 Spaces: pills hidden, profile pick channel

1. machines.js: add, after `foldedView`:
   ```js
   // Whether the layout puts the server and profile pickers in a dg-nav block (the foot row or the icon column;
   // compose.js marks it with content.props.selector === true): then the Spaces header does not draw them.
   export const selectorElsewhere = (node) =>
     Boolean(node && typeof node === "object" && (
       (node.content?.mod === "dg-nav" && node.content?.props?.selector === true)
       || (Array.isArray(node.children) && node.children.some(selectorElsewhere))));
   ```
2. machines.test.mjs: new test "selectorElsewhere: a dg-nav block with selector true" with cases: null → false; a tree with a foot row `{ part: "foot" }` → false; foot row `{ part: "foot", selector: true }` nested two levels deep → true; a rail `{ mod: "dg-nav", props: { selector: true } }` at the root's children → true; a non-dg-nav block with `props.selector: true` → false; `selector: false` → false.
3. main.js: import `selectorElsewhere` with the other machines.js names (`:16`). After `:1771` add the `profilePick` block of Decision 10. In `render`, compute `const elsewhere = selectorElsewhere(layout());` next to `collapsed`, and apply Decision 9 to `:1850` and `:1854`.

### T3 Settings rows and docs (Target text)

1. `dg-settings/mods/dg-settings/main.js:1179`: replace the whole `this.row(t, "Where the profile/server switcher sits", ...)` line with these two lines (same indentation):
   ```js
   this.row(t, "Where the server and profile pickers sit", "The machine picker (Local or a server) and the profile picker (Personal, Work). Top keeps them at the top of the Spaces list, or above the Chat list. Without an icon column, Bottom of the icon column means the foot of the side bar.", segmented(t, "st-layout-selector", [{ value: "top", label: "Top of the side bar" }, { value: "foot", label: "Foot of the side bar" }, { value: "rail", label: "Bottom of the icon column" }], cur.selector, patch("selector"))),
   this.row(t, "Where Settings and Add machine sit", "The gear and the + button. Next to the server picker, Add machine is in its menu. Without an icon column they sit at the foot of the side bar.", segmented(t, "st-layout-buttons", [{ value: "foot", label: "Foot of the side bar" }, { value: "rail", label: "Bottom of the icon column" }], cur.buttons, patch("buttons"))),
   ```
2. `dg-nav/README.md:101`: replace the paragraph with:
   "The home side bar can end with a 36 px footer block `sidebar-foot` (`dg-nav` with `content.props.part: "foot"`). Two rows of Settings > Style > Layout fill it: **Where the server and profile pickers sit** (Top of the side bar, Foot of the side bar, Bottom of the icon column) and **Where Settings and Add machine sit** (Foot of the side bar, Bottom of the icon column). Both can share a spot. Bottom of the icon column needs the rail (left or right edge); without it the choice falls back to the foot. In a Spaces home, Top keeps the machine chips and profile pills at the top of the Spaces list; at the foot or in the column dg-nav draws two compact buttons instead (the profile's letters, then the server's letters, the server button only with a machine besides this computer), Spaces hides its pills, and each pick is handed to Spaces (`space-folders.machinePick`, `space-folders.profilePick`). In a Chat home, Top is a `sidebar-head` block above the list. Where the server button sits next to Settings, Add machine is in its popup instead of a + button."
3. `dg-nav/README.md:118`: replace `(in place of Add machine, under Settings)` with `(where the pickers sit, after the profile button; next to Settings it replaces Add machine)`. Also append to the Server popup bullet at `dg-nav/README.md:119` (the one starting "In a Spaces home"), not `:118`: `In a Spaces home the rows read `<m> projects` or `offline`, an offline machine can be picked, and the pick goes through `space-folders.machinePick`.`
4. `dg-nav/RECIPE.md:13`: replace the line with:
   "- **Filler**, then the bottom group `hostParts(f, "rail", many)` draws: **Settings** (`mods/workspace-chrome/settings.svg`, tooltip `Settings (Ctrl+,)`, a 7px `accent` dot at its top right when `updates().app.ready`) when the buttons sit in the column, the profile and server buttons when the pickers do, and **Add machine** (`mods/workspace-chrome/plus.svg`, tooltip `Add machine`) with the buttons unless the server button is drawn there."
5. `dg-nav/RECIPE.md:55`: replace ``` `switcher` (`head` for `sidebar-head`, `foot` for `sidebar-foot`, else `rail`) ``` with ``` `selector` and `buttons` (from `hostsOf` in compose.js: which host draws the server and profile pickers, `head`, `foot`, `rail` or `list` for the Spaces list's own pills, and which draws Settings and Add machine, `head` for old layouts only, `foot` or `rail`) ```, and add after that paragraph a new paragraph:
   "Hosts and marks: the head row, the foot row and the rail are the hosts. An unmarked host reads as before the split: a row holds the buttons, a row holds the pickers in a Chat home, and the rail holds whatever no row holds (the pickers only in a Chat home). compose.js writes a mark only where the choice differs: `buttons: false` on a row without the buttons, `selector: true` on a row or the rail holding the pickers in a Spaces home, `selector: false` on a Chat foot row without them; so the presets' trees did not change. `hostParts(f, at, many)` (`nav.js`) says what one host draws (`at` = `head`, `foot` or `rail`; `many` = 2+ server choices): `{settings, profile, server, plus}`, `server` only in a Chat home or with `many`, `plus` the buttons without a server button beside them. In a Spaces home the server popup sets `space-folders.machinePick`, the profile button sets `space-folders.profilePick` to the next profile, its rows read `<m> projects` or `offline`, and dg-nav never writes `space-folders.machine` or `space-folders.profile`."
6. `dg-nav/RECIPE.md:68`: replace `(`serverButton`, id `rail-server`, after Settings in place of Add machine)` with `(`serverButton`, id `rail-server`, after the profile button wherever the pickers sit; next to Settings, Add machine is only in its popup)`.
7. `dg-nav/RECIPE.md:100`: after `` `sidebar-head`, `sidebar-foot` `` add ``, the `selector` and `buttons` props of the dg-nav blocks``.
8. `dg-settings/README.md:51`: replace `the profile switcher,` with `where the server and profile pickers sit (top or foot of the side bar, bottom of the icon column), where Settings and Add machine sit (foot of the side bar, bottom of the icon column),`.
9. `dg-settings/RECIPE.md:17`: replace `the icon placement, home list, header, switcher and left-side-bar rows` with `the icon placement, home list and header rows, the pickers row (`st-layout-selector`: top, foot, rail) and the buttons row (`st-layout-buttons`: foot, rail), and the left-side-bar row (an old layout's `switcher` reads as the two, `normalize`)`.
10. `dg-spaces/README.md:61`: replace the last sentence `Add a machine from "Add machine" in the sidebar footer.` with `Add a machine with the + (Add machine) at the foot of the side bar or the bottom of the icon column (Settings > Style > Layout). With the server and profile pickers set to the foot or the icon column, the header shows "Spaces", the profile pills are hidden, and dg-nav's compact buttons pick instead; Spaces still applies each pick.`
11. `dg-spaces/RECIPE.md`: after line 12 (the Machine dropdown bullet) add:
   "- **Pickers elsewhere:** when a `dg-nav` block in the layout has `content.props.selector: true` (`selectorElsewhere(layout())`, machines.js), the header shows "Spaces" in place of the chips or dropdown and the `profile-switch` row is not drawn; the machine filter still applies. Picks arrive as `space-folders.machinePick` (a machine name, "" this computer) and `space-folders.profilePick` (a profile id); each is cleared, then goes through `pickMachine` or `pickProfile`."

## Tests

- T1: compose tests (presets equal fixtures and read back with the new keys; every placement round-trips; every placement is a valid tree; repair rules incl. the column fallback; old switcher placements; old head and foot trees; marks only where they differ) and nav tests (features per placement incl. Chat `selector: "top"`; `hostParts` happy paths and the empty host edge case). Edge cases: Chat home with no icon column, a Spaces home with `selector: "rail"` and one machine.
- T2: `selectorElsewhere` cases in item T2.2 (edge: a non-dg-nav block with `selector: true`, deep nesting, null).
- T3: n/a: a row edit and text; V8 and V9 check the ids and wording.

## Manual steps

Validated by build/tests only, NOT tested live, until these are done (the mods under `~/.config/herdr-app/mods` link to this repo; restart Herdr; for M1 run `./install.sh --setup` only if the layout file is missing; for M6 write the old Head layout first (pick Head in Settings while on commit `0e3b2d3`, before switching branches) or write the old Head tree by hand):
- M1 Presets: pick Workbench, Rail, Chat in Settings > Style > Layout; each looks as before (Workbench: pills at the top of Spaces, gear and + in the foot row; Rail: pills in Spaces, gear and + at the column's bottom; Chat: gear, profile, server at the column's bottom).
- M2 Spaces home (Workbench): set the pickers to Foot: the foot row shows gear, profile letters, and the server letters (with a second machine; then no +); the Spaces header shows "Spaces" and no profile pills, within a moment. Set them to Bottom of the icon column: the buttons appear at the right column's bottom (the Workbench preset's icon column is on the right). Back to Top: the pills return.
- M3 Picks: from the foot or column buttons, pick a server and cycle a profile: the Spaces list and the other panels follow, and the shown space moves to that machine's or profile's last space.
- M4 Chat home: set the pickers to Top: a row above the Chat list shows profile and server; Settings and + stay where the buttons row says. Pickers Foot with buttons Column: foot row has profile and server, column has gear and +.
- M5 No icons (`Where the panel icons sit` = none, or the tab-bar strip): the column choices are not lit and everything sits at the foot.
- M6 An old layout file (from `0e3b2d3`, switcher Head) still draws as before; opening Settings shows pickers Top and buttons Foot.

## Todo

- [ ] T1 builder, reading, drawing and tests (V1, V2, V3, V4, V5)
- [ ] T2 Spaces pills hidden and profile pick channel (V6, V7)
- [ ] T3 Settings rows and docs (V8, V9)
- [ ] M1-M6 live checks done by the person

## As built at close

(empty until close)

## Baseline
```text
0e3b2d3ed32cecf611a449e905b8a061340bdd44
?? docs/tasks/plan-settings-restructure.md
?? docs/tasks/plan-switcher-split.md
```

- T3's first run overwrote `dg-settings/mods/dg-settings/main.js` (CRLF split on an LF file); the worker restored it from a Claude file-history snapshot, and the session re-ran dg-settings, dg-nav and dg-spaces tests and the mod check afterwards: all pass.
- A second working session edited dg-settings (main.js, README, RECIPE), dg-ports and the restructure plan in the same tree; T3 located its targets by text.
- Planner: strong/high, 202677 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/8/10 (two rounds)
