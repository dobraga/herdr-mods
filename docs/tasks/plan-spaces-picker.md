# Plan: Spaces sidebar gets the Tasks look (wave 2)

Status: draft, waiting for the Gate (2026-12-11); validated by build/tests only, NOT tested live.

## Goal

The Spaces sidebar uses the shared look of the other panels: one header row with the machine picker and two quiet icon buttons, a segmented profile switch, and the list in cards. Every click, key, drag and shared value works as today, except the four behaviour changes (a)-(d) in Scope.

## Approach

```mermaid
flowchart TB
  H["Header: picker or Spaces, folder-plus, gear"]
  P["Profile switch"]
  L["List: cards"]
  H --> P --> L
```

- Two rows above the list, not three: picker left, folder-plus and gear right; profiles below. Alternative: one row; at the default 268 px it needs about 300 px [UNVERIFIED].
- Profiles stay a segmented switch with alert dot and right-click menu. Alternative: behind the gear (two clicks, no dot).
- The shared look file gains two option fields (alert dot, right-click). Alternative: drop both, or a local copy that drifts.
- One card per folder or loose space, not per row. Alternative: a card per row; the dense tree grows about 50 % [UNVERIFIED].
- The picker keeps its rule (second machine only; green dot connected, grey plus state otherwise); its popup gets tiles, state tags, a current-row highlight.
- Empty lists get the shared empty state with New space; the narrow rail drops its blank header.

## Steps

- T1 Shared look: dot and menu fields, copies
- T2 Spaces restyle: header, picker, profiles, cards, empty states, docs

## Tests

- V1 Copies of the shared look file are identical.
- V2 New option fields exist; the five other panels still pass Herdr's check.
- V3 Spaces tests and Herdr's check pass.
- V4 Spaces uses the shared helpers and ids, drops the old chips, and has the new rail, card, highlight and empty-state code.
- V5 Every handler (profiles, picker, folders, tabs, scroll, style) is still wired.
- V6 README, RECIPE and the style comment describe the new layout.
- Manual: both themes, one machine: header, switch, cards, both list styles.
- Manual: second machine, connected or not: picker, popup, empty states.
- Manual: profiles (dot, right-click, five, empty), rail, drag and drop, keys.

## Risks

- Card and highlight contrast is judged live only.
- Icon-only header buttons rely on hover labels.
- Spaces is a fork; the next upstream merge grows.

## Open questions

- Gate: Approve the layout the user picked on 2026-12-11 (two rows, segmented profiles, one card per folder or loose space)? Recommended: yes. Else name the variant: one row (one machine only), profiles behind the gear, a card per row, or flat rows.
- Show the machine tile in the narrow rail? Default: no.
- Restyle the folder menu, profile menu and edit dialogs too? Default: no, a later popups plan.
- Swap the blocked, done and PR badges for shared tags? Default: no.
- New preview image? Default: no.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`, symlinked into `~/.config/herdr-app/mods/`, which loads files only from its own folder; Spaces = the `dg-spaces` mod (sidebar list of spaces, folders, profiles), a fork of Herdr's `spaces` mod (`forks.json`); look.js = the shared helper file of the Tasks look, source copy `dg-changes/mods/dg-changes/look.js`, byte-identical copies in `dg-skills`, `dg-inbox`, `dg-prs`, `dg-settings` (and `dg-spaces` after T1); Tasks look = the panel look of commits `8799112`, `7209160`, `8c193b3`, `e27a0dc` (tinted tiles, segmented switches, quiet icon buttons with tooltips, card rows, empty states); helper names `WC`, `tint`, `tile`, `iconButton`, `segmented`, `cardRow`, `emptyState`, `button`, `tag` = exports of look.js (`dg-changes/mods/dg-changes/look.js:11-147`); `WC` = the prefix `mods/workspace-chrome/` (lucide icons of Herdr's built-in workspace-chrome mod); theme tokens `chrome`, `surface`, `raised`, `selected`, `hover`, `border`, `input`, `accent`, `dim`, `muted`, `foreground`, `popover`, `ansi2` (green), `blocked`, `done` = fields of `theme()`; `hc` = the Herdr command-line client (`hc machine add` registers a machine); `forks.json` = the repo file that records which Herdr mods this repo forked; Explorer = the dg-changes panel; machine = a computer added with `hc machine add`, "This computer" when local (`""` in shared keys, `null` in herdr APIs); picker = the machine dropdown of Spaces (`machineRow`, `main.js:1136-1151`), shown only when `showMachinePicker(choices)` (`machines.js:13`); popup = its overlay list (`machineMenuView`, `main.js:1014-1024`); profile = a named filter (Personal, Work) stored per machine in `~/.config/herdr-space-folders.json`; folder = a Spaces folder (colored tile, collapsible); loose space = a space in no folder; rail = the sidebar under 160 px wide (`narrow()`, `main.js:197`); tree / compact = the two values of the "Spaces list style" setting (Settings > Spaces, `dg-settings/mods/dg-settings/main.js:896-918`, shared `space-folders.settings.style`); `herdr-app check <dir>` = Herdr's mod validator; RECIPE = a mod's `RECIPE.md`; plan-visual-polish-explorer-skills-inbox (wave 1), plan-orca-top5, plan-settings-rework, plan-exec-limit, plan-session-hibernate = plans in `docs/tasks/`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/powertools-learnings` (exists; reuse it, no new branch). Looks only, except the behaviour changes named below.

- `dg-changes/mods/dg-changes/look.js:1-4` (file comment; line 5 stays) and `:48-65` (`segmented`): two optional option fields, `dot` and `menu`. Behaviour change: yes, additive (no current caller passes them).
- `dg-skills`, `dg-inbox`, `dg-prs`, `dg-settings` `look.js`: replaced by the new source copy (`cp`). Behaviour change: no.
- Create `dg-spaces/mods/dg-spaces/look.js` (copy) and `dg-spaces/tests/look-copy.test.mjs`. Behaviour change: no.
- `dg-changes/RECIPE.md:56`, `dg-inbox/RECIPE.md:48` and the line-1 comment of `dg-changes/tests/look-copies.test.js`: the lists of look.js holders gain dg-settings and dg-spaces (comments and docs only). Behaviour change: no.
- `dg-spaces/mods/dg-spaces/main.js`: `:2` (comment), `:13-18` (imports), `:20` (stale "Settings → Look" comment), `:835-903` (`foldered`, `joinCompact`: cards; a new method `card` before `foldered`), `:905-969` (`folderHead`: local `tile` renamed, "+" becomes an icon button), `:1014-1024` (popup), `:1121-1151` (`emptyMachineRow`, `machineRow`), `:1183-1200` (`grouped`), `:1272-1350` (`tabRows` highlight), `:1355-1428` (`compactRows` highlight), `:1430-1505` (`row`: highlight rule, chevron icon button), `:1598-1686` (`render`: header, profiles, empty list). Behaviour change: yes: (a) the rail draws no header row (today a blank 31 px row); (b) pressing a folder's "+" no longer starts a folder drag (`iconButton` stops mouse-down); (c) an empty list shows an empty state with a New space button (`newSpaceIn`, an existing action); (d) the active space row loses its own background while its tab list is shown (its current tab row carries the highlight). Every handler, shared key, local-storage key, overlay prop and the kept element ids in D8 stay.
- `dg-spaces/RECIPE.md:7-22` (What you see), `:35`, `:39-40` (machine, drag and profile bullets), `:49-62` (Built from files: add look.js, the `~1700 lines` count, the asset list), `:99-113` (Done when); `dg-spaces/README.md:13` (Quick start step 3), `:46-52` (Usage). Behaviour change: no (docs).
- Not touched: `machines.js`, `groups.js`, `icon-for.js`, `icon-map.js`, existing tests, `preview.png`, the folder menu, profile menu and both edit dialogs (`main.js:971-1012`, `:1026-1078`), the rail cells (`compact`, `:1507-1519`), every `exec` call, every other mod's `main.js`, the code of `dg-changes/tests/look-copies.test.js` (only its line-1 comment changes), `docs/tasks/plan-session-hibernate.spec.md`.

Prerequisites: HEAD `e27a0dc` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` is empty for every owned path (2026-12-11); the only dirty files are `docs/tasks/plan-session-hibernate.spec.md` (modified) and `docs/tasks/archive/2026-12-remote-media-preview.md` (untracked), neither owned. Tools on PATH: `bun`, `herdr-app`, `rg`, `cmp`, `bash`. Baseline 2026-12-11 (run by the planner): `bun test dg-spaces/tests` 19 pass, 0 fail, 2 files; `herdr-app check` passes for `dg-spaces`, `dg-changes`, `dg-skills`, `dg-inbox`, `dg-prs`, `dg-settings`; `bun test dg-changes/tests/look-copies.test.js dg-settings/tests/look-copy.test.mjs` 5 pass; every V5 pattern matches today. Open plans: (1) `plan-orca-top5` (legacy, not implemented, branch `feat/orca-top5`): T2 creates `dg-spaces/mods/dg-spaces/checkpoint.js`, T8 edits `dg-spaces/mods/dg-spaces/main.js` (`row`, `rowHeight`), `README.md`, `RECIPE.md`; textual conflict only, the later one merges by hand (Risks). (2) `plan-settings-rework` (closed tasks): lists the `main.js:20` comment as an accepted gap; T2 fixes it. (3) `plan-visual-polish-explorer-skills-inbox` (wave 1, checks pass): its V1 (`dg-changes/tests/look-copies.test.js`) reads every `look.js` copy; T1 keeps them identical and edits only that file's line-1 comment. (4) `plan-exec-limit`: not in `docs/tasks/` on 2026-12-11 (being written in parallel); this plan changes no `exec` call in `dg-spaces` (`main.js:88`, `:107`, `:183`, `:540-556`, `:799`), so an overlap is textual only. (5) `plan-session-hibernate`: not touched. (6) `plan-machine-follow` (checks pass, branch `feat/machine-follow`): edits `dg-inbox/RECIPE.md` (machine docs); T1 here edits only `:48`; textual conflict at most, merged by hand. (7) `plan-powertools-learnings` (this branch, checks pass): edits `dg-changes/RECIPE.md:3,11,27`; T1 here edits only `:56`; no overlap.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Shared look: `segmented` gets `dot` and `menu` option fields; copy to every look.js holder and into dg-spaces with its copy test | low | cheap | Modify `dg-changes/mods/dg-changes/look.js`; Modify `dg-skills/mods/dg-skills/look.js`; Modify `dg-inbox/mods/dg-inbox/look.js`; Modify `dg-prs/mods/dg-prs/look.js`; Modify `dg-settings/mods/dg-settings/look.js`; Create `dg-spaces/mods/dg-spaces/look.js`; Create `dg-spaces/tests/look-copy.test.mjs`; Modify `dg-changes/RECIPE.md`; Modify `dg-inbox/RECIPE.md`; Modify `dg-changes/tests/look-copies.test.js` | - | 1 | V1, V2 |
| T2 Spaces restyle: header row with picker and icon buttons, segmented profiles, popup, cards, highlights, empty states, README and RECIPE | high | mid | Modify `dg-spaces/mods/dg-spaces/main.js`; Modify `dg-spaces/RECIPE.md`; Modify `dg-spaces/README.md` | T1 | 2 | V1, V3, V4, V5, V6 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-spaces-picker.md` | T1, T2 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-spaces-picker.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: test -f dg-spaces/tests/look-copy.test.mjs && cmp -s dg-spaces/mods/dg-spaces/look.js dg-changes/mods/dg-changes/look.js && bun test dg-spaces/tests/look-copy.test.mjs dg-changes/tests/look-copies.test.js dg-settings/tests/look-copy.test.mjs
V2: rg -q 'o\.menu\(cx\)' dg-changes/mods/dg-changes/look.js && rg -q 'bg\(o\.dot\)' dg-changes/mods/dg-changes/look.js && rg -q 'Spaces \(dg-spaces\)' dg-changes/mods/dg-changes/look.js && rg -q 'dg-prs, dg-settings and dg-spaces, checked' dg-changes/RECIPE.md && rg -q 'Inbox, PRs, Settings and Spaces panels' dg-inbox/RECIPE.md && rg -q 'dg-prs, dg-settings and dg-spaces; the dg-changes copy' dg-changes/tests/look-copies.test.js && for m in dg-changes dg-skills dg-inbox dg-prs dg-settings; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
V3: bun test dg-spaces/tests && herdr-app check dg-spaces/mods/dg-spaces 2>&1 | grep -q 'check passed'
V4: F=dg-spaces/mods/dg-spaces/main.js; rg -q 'from "\./look\.js"' $F && rg -q 'segmented\(t, "profile-chip"' $F && rg -q 'id: `profile-chip-\$\{' $F && rg -q '"profile-chip-all"' $F && rg -q 'id\("profile-switch"\)' $F && rg -q 'overflow_x_scroll\(\)' $F && rg -q 'iconButton\(t, "folder-new"' $F && rg -q 'iconButton\(t, "profile-manage"' $F && rg -q 'iconButton\(t, `folder-add-\$\{f\.id\}`' $F && rg -q 'iconButton\(t, `space-tabs-toggle-\$\{w\.id\}`' $F && rg -q 'this\.card\(`folder-card-\$\{f\.id\}`' $F && rg -q 'this\.card\(`space-card-' $F && rg -q 'cardRow\(t, id, \{ col: true, hover: !holds \}\)' $F && rg -q 'border_color\(current \? t\.selected : t\.surface\)' $F && rg -q 'const pid = p\.id' $F && rg -q '\.when\(!collapsed, \(el\) => el\.child\(h_flex\(\)\.id\("spaces-header"\)' $F && rg -q 'if \(!collapsed && rows\.length === 0 && !this\.machineLoading\(picker \? selMachine\(\) : null\)\)' $F && rg -q 'emptyState\(t, \{ icon: WC \+ "layers\.svg"' $F && rg -q 'on && !\(tabs\.length && this\.tabsShown\(w\)\)' $F && rg -q 'when\(current, \(el\) => el\.bg\(t\.selected\)\)' $F && rg -q 'current && !multi, \(el\) => el\.bg\(t\.selected\)' $F && rg -q 'emptyState\(t, \{' $F && rg -q '"spaces-empty-new"' $F && rg -q 'tile\(t, WC' $F && rg -q 'tag\(t, ' $F && rg -q '"machine-pick-btn"' $F && rg -q 'machine-pick-\$\{name \|\| "local"\}' $F && rg -q '"machine-menu"' $F && rg -q 'machine-new-\$\{sel \?\? "local"\}' $F && rg -q 'machine-off-\$\{sel\}' $F && ! rg -q 'id\(`profile-chip-\$\{keyId\}`\)' $F && ! rg -q 'current && !multi, \(el\) => el\.bg\(t\.raised\)' $F && ! rg -q 'child\("\+"\)' $F && ! rg -q 'h\(31\)\.pl\(16\)' $F && ! rg -q 'id\("machine-pick"\)' $F && ! rg -q 'when\(current, \(el\) => el\.bg\(t\.raised\)\)' $F && ! rg -q 'current \? t\.raised : t\.chrome' $F
V5: F=dg-spaces/mods/dg-spaces/main.js; rg -q 'this\.pickProfile\(' $F && rg -q 'this\.newFolder\(picker \? selMachine\(\) : null\)' $F && rg -q 'section: "git", selectProfile: prof \}' $F && rg -q 'setShared\("space-folders\.machinePick", name\)' $F && rg -q 'profileMenu: pid, machine: selMachine\(\)' $F && rg -q 'newSpaceIn\(machine, f\.id\)' $F && rg -q 'this\.toggleTabs\(w, cx\)' $F && rg -q 'scroll_to_item\(this\.activeAt\)' $F && rg -q 'this\.profileAlert\(pid, sp, ps\)' $F && rg -q 'showMachinePicker\(choices\)' $F && rg -q 'sidebarStyle\(\) === "compact"' $F && rg -q 'newSpaceIn\(sel, null\)' $F && rg -q 'this\.compact\(r, t\)' $F && rg -q 'if \(collapsed\) return head\.justify_center\(\)' $F
V6: ! rg -q 'Settings → Look' dg-spaces/mods/dg-spaces/main.js && rg -q 'look\.js' dg-spaces/RECIPE.md && rg -q 'segmented' dg-spaces/RECIPE.md && ! rg -q 'only the plus stays' dg-spaces/RECIPE.md && ! rg -q 'new-folder and new-space' dg-spaces/RECIPE.md dg-spaces/README.md && ! rg -q '"\+" adds one' dg-spaces/README.md && ! rg -q 'the "\+" chip' dg-spaces/RECIPE.md && rg -q 'Header \(34px' dg-spaces/RECIPE.md && rg -q 'Profile switch \(row 2' dg-spaces/RECIPE.md && rg -q 'empty state with a New space button' dg-spaces/RECIPE.md && rg -q 'tests/look-copy\.test\.mjs' dg-spaces/RECIPE.md && ! rg -q 'takes it out' dg-spaces/RECIPE.md dg-spaces/README.md && rg -q 'folder-plus button in the header row' dg-spaces/README.md && rg -q 'click an option of the switch' dg-spaces/README.md && ! rg -q 'dropdown above the profile chips' dg-spaces/README.md && ! rg -q 'folders and profile chips' dg-spaces/RECIPE.md && ! rg -q 'Profile chips are not drop targets' dg-spaces/RECIPE.md && ! rg -q '~1700 lines' dg-spaces/RECIPE.md && rg -q 'layers\.svg' dg-spaces/RECIPE.md && rg -q 'check\.svg' dg-spaces/RECIPE.md && rg -q 'glyphs only, and no header row\.' dg-spaces/RECIPE.md && rg -q 'Each folder and each loose space is one card' dg-spaces/README.md
```

The session runs each check with `bash -c` from the repo root. Baseline run by the planner on 2026-12-11: V1 fails (no dg-spaces copy yet; without its `test -f` and `cmp` prefix `bun test` would skip the missing file and pass), V2, V4, V6 fail, V3 and V5 pass. V5 passes on the baseline too: it guards that the restyle keeps every handler call. V4's five kept-id pins (`machine-pick-btn`, `machine-pick-${name || "local"}`, `machine-menu`, `machine-new-`, `machine-off-`) pass today as guards. V4's negative patterns and V6's negatives (`Settings → Look`, `only the plus stays`, `new-folder and new-space`, `"+" adds one`, `the "+" chip`, `takes it out`, `dropdown above the profile chips`, and the new `folders and profile chips`, `Profile chips are not drop targets`, `~1700 lines`) match today (they must stop matching); every other new V2, V4 and V6 pattern fails today.

## Decisions (full)

- **D1 Looks only, four named behaviour changes.** Handlers, shared keys (`space-folders*`, `space.colors`, `forge.*`), local-storage keys, overlay props and the kept ids of D8 stay; the only behaviour changes are (a)-(d) of Scope. Source: the user's request of 2026-12-11 ("so it looks like the rest of the UI") and wave 1 D1.
- **D2 Two rows above the list.** Row 1 (`.when(!collapsed, (el) => el.child(h_flex().id("spaces-header")...))`, so the rail has none; 34 px, `pl(12)`, `pr(8)`, `gap(4)`): left the picker (with a second machine) or the label "Spaces" (11.5 px, `font_medium`, `t.dim`, as the Agents header, `dg-agents/mods/dg-agents/main.js:485`); a `flex_1` spacer; right `iconButton(t, "folder-new", WC + "folder-plus.svg", "New folder", () => this.newFolder(picker ? selMachine() : null))` and `iconButton(t, "profile-manage", WC + "settings.svg", "Profiles and GitHub/Bitbucket", () => openOverlay({ mod: "dg-settings", kind: "dialog", width: 900, height: 640, props: { section: "git", selectProfile: prof } }))`. Row 2: the profile switch (D4). Not look.js `header()`: it is 46 px with a 26 px tile and a 14 px title, heavier than the 41 px "Agents" caption in the same sidebar (`dg-agents/.../main.js:478-485`), in a block whose minimum is 90 px (`setup/main-folders.json:50-57`). Source: user decision 2026-12-11 (`plan-visual-polish-explorer-skills-inbox.md:153`).
- **D3 Picker.** Shown exactly when today (`showMachinePicker(choices)`, 2+ choices: this computer plus any `hc machine ls` machine or machine a space is on, `machines.js:6-13`); one machine: no picker, the "Spaces" label. In the button, `sel = selMachine()`, `name = sel ?? "This computer"`, `state` as in today's `machineRow` (`null` when connected, else the machine's state or "asleep"), `stateText = state.replace(/_/g, " ")`; in the popup `name` and `state` are the row's. Button `h_flex().id("machine-pick-btn")`, 26 px, `min_w(0)`, `px(6)`, `gap(6)`, `rounded(6)`, no border, hover `t.hover`, `.tooltip(state ? `${name}: ${stateText}` : "Switch machine")`, same `on_click` and overlay props as `main.js:1145`. Content: `tile(t, WC + (sel ? "server.svg" : "monitor.svg"), state ? t.dim : t.accent, 20, 12)`; the name (12.5 px, `font_medium`, `t.foreground`, truncated); when not connected the state text (11 px, `t.dim`, `_` as spaces); a 6 px dot (`t.ansi2` connected or this computer, `t.dim` otherwise: the same meaning as today); `WC + "chevron-down.svg"` 11 px `t.dim`. Popup rows 30 px (`px(8)`, `gap(8)`, `rounded(6)`): `tile(t, server|monitor, connected ? t.accent : t.dim, 20, 12)`, name (truncated), `tag(t, stateText, t.dim)` when not connected, `WC + "check.svg"` on the current row, current row `bg(t.selected)`, others hover `t.hover`; popup height `Math.min(12 + 32 * choices.length, 320)` (a popup is as tall as its items, height is the most, `main.js:592`). No "Add machine" row: the sidebar footer has one (`dg-workspace-chrome/mods/dg-workspace-chrome/main.js:46`).
- **D4 Profiles as `segmented`, extended.** `h_flex().id("profile-switch").px(10).pb(8).overflow_x_scroll().child(segmented(t, "profile-chip", options, prof, (v) => this.pickProfile(v)))`; options come from `profilesList.map((p) => { const pid = p.id; ... })`, each `{ value: pid, label: p.name, id: `profile-chip-${pid}`, dot: alert ? t[alert] : null, menu: (cx) => openOverlay(<the profileMenu overlay of main.js:1626, with `profileMenu: pid`>) }`, `alert = pid !== prof ? this.profileAlert(pid, sp, ps) : null`; with zero profiles one option `{ value: null, label: "All", id: "profile-chip-all" }`. look.js `segmented` gains `dot` (a 5 px dot after the label) and `menu(cx)` (right-click, stops propagation); additive, so its five other users do not change. More profiles than fit scroll sideways (`overflow_x_scroll`, typed at `~/.config/herdr-app/gpui-kit.d.ts:1133`) instead of clipping (look.js: "the row never wraps"). Source: user decision 2026-12-11; the alert dot and right-click menu are today's behaviour (`main.js:1603-1631`).
- **D5 Cards per group.** A new method `card(id, els, t, collapsed)` (code in T2 step 5) wraps a group's elements in `cardRow(t, id, { col: true, hover: !holds }).mx(0).px(3).py(3).gap(0)` (`holds` = it holds `this.activeEl`; `hover: false` keeps the active card's accent border on hover) and returns `[card]`; in the rail or for an empty `els` it returns `els` unchanged, so a group that draws nothing gets no card. `foldered` calls it per group: each folder, id `folder-card-${f.id}`, holds its head plus `this.joinCompact(...)` of its rows; a folder the profile filter hides has no head and `draw` returns `[]` for its rows, so it draws no card (a folded folder keeps a card around its head). Loose rows are split into groups, a new one at each row with `!r.tree` (the tree rows after it join it), id `space-card-${first.w.id}`; `joinCompact` runs once per group. The card that holds `this.activeEl` gets `border_color(tint(t.accent, "4d"))` (active cards in PRs use the accent border, `dg-prs/mods/dg-prs/main.js:155`). Override precedent: `dg-settings/mods/dg-settings/main.js:665`. A card per row is rejected: rows are 24-30 px (`main.js:205`, `:1311`), a card adds 6 px padding, 2 px border and 6 px margin [UNVERIFIED: about 50 %, Manual step 1].
- **D6 Scroll to the active space.** `scroll_to_item(this.activeAt)` indexes the list's direct children (`main.js:1637-1642`), which become cards. `draw` and `joinCompact` set `this.activeEl` to a row as today; `card`, called after them, replaces it with the card when `els.includes(this.activeEl)`, so `rows.indexOf(this.activeEl)` finds the card and `render` stays as is. A group without the active element leaves `activeEl` alone.
- **D7 Highlights.** Explorer and Tasks mark a selected row with `bg(t.selected)` (`dg-changes/mods/dg-changes/main.js:1144`); `t.raised` may equal the card's `t.surface` (look.js `cardRow` falls back from one to the other, `look.js:139`). So: current tab row and current split-tab block `t.raised` → `t.selected`; a compact line no longer gets a background (its current icon keeps `t.selected`); the active space row keeps `t.selected` only while its tab list is not shown (`on && !(tabs.length && this.tabsShown(w))`, `on` = `w.active && !previewed()`), else its current tab carries it; the done-dot border (`main.js:1334`, `:1402`) takes the colour of the row it sits on, `current ? t.selected : t.surface` (was `current ? t.raised : t.chrome`); folder preview keeps `t.selected`; the rail keeps `t.raised` (no cards there). Hover stays `t.hover` everywhere.
- **D8 Ids kept (and the one that goes).** `folder-new`, `profile-manage`, `machine-pick-btn`, `machine-menu`, `machine-pick-<name|local>`, `profile-chip-<id>`, `profile-chip-all`, `folder-<id>`, `folder-add-<id>`, `folder-menu`, `profile-menu`, `profile-edit`, `folder-edit`, `space-<id>`, `space-tab-<id>`, `space-pane-<pane>`, `space-ctab-<id>`, `space-cline-<id>-<n>`, `space-tabs-toggle-<id>`, `sp-pr-<id>-<n>`, `machine-loading-<m|local>`, `machine-new-<m|local>`, `machine-off-<m>`. Gone: the row container id `machine-pick` (the row is gone) and the source template `id(`profile-chip-${keyId}`)`; `segmented` builds the same ids from `id: `profile-chip-${p.id}`` and `"profile-chip-all"`, so no id value changes. No file outside `dg-spaces/` references any of them (`rg -l 'profile-chip|machine-pick|folder-new|profile-manage|space-tabs-toggle|folder-add-' --glob '!dg-spaces/**' --glob '!docs/**' .` returns nothing, 2026-12-11); other mods read only shared keys (`space-folders`, `.machine`, `.profile`, `.preview`, `.tabGroups`, `.branches`, `.settings`) and pass `selectProfile` to `dg-settings` (`dg-prs/mods/dg-prs/main.js:62`, `dg-settings/mods/dg-settings/main.js:67`); all unchanged.
- **D9 Empty states.** Not in the rail (the rail keeps today's small rows). Remote not connected (`stateText = (machine?.state ?? "not connected").replace(/_/g, " ")`, as `emptyMachineRow` does today): `div().id(`machine-off-${sel}`).child(emptyState(t, { icon: WC + "server.svg", color: t.dim, title: `${sel} is ${stateText}`, hint: "Its spaces show here once it connects." }))`. Connected machine with no spaces: its folder cards, then `emptyState(t, { icon: WC + "server.svg", title: `No spaces on ${sel ?? "this computer"}`, action: button(t, `machine-new-${sel ?? "local"}`, "New space", () => newSpaceIn(sel, null), { icon: WC + "plus.svg" }) })`. A list left empty by the profile filter (or with nothing at all), when not loading, in `render` as `if (!collapsed && rows.length === 0 && !this.machineLoading(picker ? selMachine() : null))` pushing `emptyState(t, { icon: WC + "layers.svg", title: prof ? `Nothing in ${profName}` : "No spaces yet", hint: prof ? "Give a folder this profile from its right-click menu, or start a space here." : "", action: button(t, "spaces-empty-new", "New space", () => newSpaceIn(picker ? selMachine() : null, null), { icon: WC + "plus.svg" }) })`, where `profName = profilesList.find((p) => p.id === prof)?.name`; `newSpaceIn` with no folder already files the new space under the active profile (`main.js:130`, `:649-650`). Loading stays the one-line dim text (wave 1 D10).
- **D10 Folder head and row buttons.** The folder "+" becomes `iconButton(t, `folder-add-${f.id}`, WC + "plus.svg", "New space in this folder", () => newSpaceIn(machine, f.id), { size: 20 })`; the tab-list chevron becomes `iconButton(t, `space-tabs-toggle-${w.id}`, WC + `chevron-${open ? "down" : "right"}.svg`, open ? "Hide tabs" : "Show tabs", (cx) => this.toggleTabs(w, cx), { size: 18 })`. `folderHead`'s local `const tile` is renamed `mark` (it would shadow the imported `tile`). Folder tile colours (`MARK`, white icon) stay.
- **D11 Both list styles.** Tree and compact rows are drawn by the same `draw`, `joinCompact`, `compactRows`; D5 groups their output, so both work inside cards; `joinCompact` runs once per folder and once per loose group, so a compact run never crosses a group (in a loose group a run is the tree rows under its checkout row; in a folder, all its rows).
- **D12 Rail.** Under 160 px: no header row, no profile row, no cards, no empty-state blocks; folder tiles and number-plus-glyph cells as today.
- **D13 One copy test per mod.** `dg-spaces/tests/look-copy.test.mjs` like `dg-settings/tests/look-copy.test.mjs`, in `bun:test` like the other dg-spaces tests; the code of `dg-changes/tests/look-copies.test.js` stays untouched (T1 edits only its line-1 comment).

## Alternatives considered

- **Everything in one row:** rejected; picker (about 120 px), a two-option segmented (about 130 px) and two 24 px buttons exceed the 248 px inside the default 268 px sidebar (`setup/main-folders.json:28`, less 2 x 10 px) [UNVERIFIED: widths estimated from look.js sizes]. One row only when there is one machine is rejected too: the header would change shape when a machine is added.
- **Profiles behind the gear or in a dropdown:** rejected as default; two clicks per switch and no alert dot. Kept as a Gate variant.
- **A local segmented copy in dg-spaces:** rejected; look.js exists so copies cannot drift (wave 1 D2).
- **Drop the right-click menu (the gear's Settings page also renames and deletes):** rejected; behaviour loss nobody asked for.
- **look.js `header()`:** rejected (D2).
- **A card per row:** rejected (D5).
- **Adding dg-spaces to `dg-changes/tests/look-copies.test.js`:** rejected; the dg-settings precedent keeps the test with the copy (D13).

## Non-goals

Folder menu, profile menu, edit dialogs, rail cells, blocked/done/PR badges, folder tile colours, `preview.png`, dg-agents and dg-workspace-chrome, any new action besides the empty-state New space button, any `exec` or data code.

## Risks

- Contrast of `t.surface` cards on `t.chrome`, the accent card border and `t.selected` rows is not known per theme [UNVERIFIED: Manual steps 1-2].
- Header icon buttons rely on hover labels.
- `plan-orca-top5` T8 edits `row` and `rowHeight` in the same file; the later one merges by hand.
- Spaces is a fork (`forks.json`); the restyle grows the next upstream merge.
- Drag targets inside cards: a drop in a gap between rows clears the drag through the list-level `on_mouse_up` (`main.js:1681`); Manual step 6 checks it.

## Rollback

`git revert` the commit. look.js's new fields are additive; reverting T1 alone needs T2 reverted first.

## Context

- `dg-spaces/mods/dg-spaces/main.js:1644-1676` header row, picker row, profile chips and gear today; `:1601-1602` local `button`; `:1603-1631` `profChip` (alert dot, right-click menu, `profile-chip-<id>`); `:1136-1151` `machineRow`; `:1014-1024` popup; `:1117-1134` loading and empty-machine rows; `:1183-1200` `grouped`; `:835-903` `foldered`, `joinCompact`; `:905-969` `folderHead`; `:1272-1350` `tabRows`; `:1355-1428` `compactRows`; `:1430-1505` `row`; `:1507-1519` rail cell; `:1637-1643` scroll to active; `:196-197` `narrow` (< 160 px); `:20-22` style.
- `dg-spaces/mods/dg-spaces/machines.js:6-16` choices and picker rule; `dg-spaces/tests/machines.test.mjs` covers them (unchanged).
- `dg-changes/mods/dg-changes/look.js:24-27` `tile`, `:41-46` `iconButton`, `:53-65` `segmented`, `:88-91` `tag`, `:109-115` `emptyState`, `:121-134` `button`, `:137-141` `cardRow`; all five copies equal it (V1 baseline).
- `dg-settings/mods/dg-settings/main.js:34` Spaces page, `:36` git page, `:896-918` "Spaces list style" (Tree / Compact).
- `setup/main-folders.json:25-31` sidebar 268 px, min 44, max 480; `:50-57` spaces block min 90.
- `plan-visual-polish-explorer-skills-inbox.md:153`, `:174` the user's wave-2 decision.
- `dg-spaces/RECIPE.md:11` and `dg-spaces/README.md:46`, `:51` still describe the removed "+" buttons (bc933a2).
- Screenshot note: the user's request of 2026-12-11 mentions coloured letter tiles on space rows; the code draws a coloured folder tile per folder (`main.js:942-943`) and no avatar on space rows (RECIPE "Rows lose the colored avatar") [UNVERIFIED: Manual step 1 confirms what the tiles are]. This plan keeps folder tiles.
- No consultant (strong planner). Explorers: 3 (cross-mod ids and keys, open plans, settings and copy tests).

## Task detail

### T1 Shared look

1. In `dg-changes/mods/dg-changes/look.js` replace lines 1-4 with:

```js
// look.js: the panel look the Tasks list got in commit 8799112 (header tile, segmented control, quiet icon buttons,
// tinted chips, card rows, empty states), shared by Explorer (dg-changes), Skills (dg-skills), Inbox (dg-inbox),
// PRs (dg-prs), Settings (dg-settings) and Spaces (dg-spaces). A mod loads files only from its own folder, so this file is
// copied byte for byte into each of them; dg-changes/tests/look-copies.test.js and the look-copy tests of dg-settings and
// dg-spaces check the copies. Edit the dg-changes copy, then copy it over.
```

2. Replace the `segmented` doc comment (`:48-52`) with:

```js
/**
 * One framed row of options, the chosen one raised. options: [{ value, label, id?, count?, tip?, dot?, menu? }]; an
 * option's id defaults to `${id}-${value}`. `dot`: a colour, drawn as a 5 px dot after the label (an alert). `menu(cx)`:
 * called on a right-click of that option. Every option keeps a 1 px border and one weight, so switching moves nothing.
 * The row never wraps; it overflows only if the labels are too wide.
 */
```

3. Replace the option's last line (`.when(o.count > 0, ...)` ending in `;`) with:

```js
        .when(o.count > 0, (el) => el.child(div().text_size(10.5).text_color(t.dim).child(String(o.count))))
        .when(Boolean(o.dot), (el) => el.child(div().size(5).flex_none().rounded(3).bg(o.dot)))
        .when(typeof o.menu === "function", (el) => el.on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); o.menu(cx); }));
```

4. `cp` the file over `dg-skills/mods/dg-skills/look.js`, `dg-inbox/mods/dg-inbox/look.js`, `dg-prs/mods/dg-prs/look.js`, `dg-settings/mods/dg-settings/look.js` and to the new `dg-spaces/mods/dg-spaces/look.js`.
5. Create `dg-spaces/tests/look-copy.test.mjs` (step 6 follows it):

```js
// look.js is a byte copy of dg-changes/mods/dg-changes/look.js (the source); never edit it here.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/look.js`, import.meta.url), "utf8");

test("dg-spaces keeps an identical copy of dg-changes look.js", () => {
  expect(read("dg-spaces")).toBe(read("dg-changes"));
});
```

6. Update the holder lists. In `dg-changes/RECIPE.md:56` replace "byte-identical copies in dg-skills, dg-inbox and dg-prs, checked by `tests/look-copies.test.js`" with "byte-identical copies in dg-skills, dg-inbox, dg-prs, dg-settings and dg-spaces, checked by `tests/look-copies.test.js` and, for dg-settings and dg-spaces, by their own `tests/look-copy.test.mjs`". In `dg-inbox/RECIPE.md:48` replace "used by the Explorer, Skills, Inbox and PRs panels" with "used by the Explorer, Skills, Inbox, PRs, Settings and Spaces panels". Replace line 1 of `dg-changes/tests/look-copies.test.js` with `// look.js is copied byte for byte into dg-skills, dg-inbox, dg-prs, dg-settings and dg-spaces; the dg-changes copy is the source.`

### T2 Spaces restyle

Read D2-D12 first; they hold every size, colour and id. In order:

1. Comments: in `main.js:2` replace "a dropdown above the profile chips picks the" with "a dropdown in the header row picks the" (line 3 stays); in `:20` replace "Settings → Look" with "Settings > Spaces".
2. Import `{ WC, tint, tile, iconButton, segmented, cardRow, emptyState, button, tag } from "./look.js"`. The local `button` and `field` in `editProfileView`/`editView` shadow the imports legally; leave them.
3. `render`: delete the local `button` and `profChip`; build row 1 (D2, with the picker of D3 when `picker`), row 2 (D4), both only when `!collapsed`; in the rail draw neither (D12). After `rows` are built, when `!collapsed`, `rows.length === 0` and `!this.machineLoading(picker ? selMachine() : null)`, use the empty state of D9.
4. `machineRow` → the picker button of D3 (it returns the button, not a row); `machineMenuView` → D3 popup; `emptyMachineRow` → D9 when not collapsed, today's rows when collapsed.
5. Add `card` before `foldered`, use it, and change `folderHead` as D10 says:

```js
  // One card around a group's elements; none in the rail or for an empty group. The card holding the shown space's
  // element becomes this.activeEl (scroll_to_item indexes the list's direct children) and gets the accent border.
  card(id, els, t, collapsed) {
    if (collapsed || !els.length) return els;
    const holds = els.includes(this.activeEl);
    const el = cardRow(t, id, { col: true, hover: !holds }).mx(0).px(3).py(3).gap(0)
      .when(holds, (e) => e.border_color(tint(t.accent, "4d"))).children(els);
    if (holds) this.activeEl = el;
    return [el];
  }
```

   In `foldered`, each folder's `return [...]` becomes `return this.card(`folder-card-${f.id}`, [...the same array...], t, collapsed);`. The loose part (the last spread) becomes: `const loose = []; for (const r of placed.filter((r) => !r.folder)) { if (!r.tree || !loose.length) loose.push([r]); else loose.at(-1).push(r); }` before the `return`, and `...loose.flatMap((g) => this.card(`space-card-${g[0].w.id}`, this.joinCompact(g.flatMap((r) => draw(r, Boolean(prof) && r.spaceProfile !== prof)), t), t, collapsed))`.
6. `tabRows`, `compactRows`, `row` → D7 highlights; `row`'s chevron → D10.
7. Docs (the drop behaviour is kept: a drop on the empty list only ends the drag, `main.js:1681`; a drop on a folder header only reorders folders, `:926`; so the stale drop lines are rewritten to match). `dg-spaces/RECIPE.md`:
   - `:11` becomes: `- **Header (34px, hidden in the rail):** on the left the machine dropdown (with a second machine) or the label "Spaces" (11.5px, medium, dim); on the right two 24px quiet icon buttons: folder-plus (new folder) and settings (profiles and GitHub/Bitbucket). New spaces come from a folder's "+" icon button, Ctrl+Shift+N (`space.new`), the New menu, or the New space button of an empty list. In a rail narrower than 160px there is no header row.`
   - `:12` becomes: `- **Machine dropdown** (left of the header row; hidden in the rail), only when a machine besides this computer is known (`hc machine ls` or a space on it): a 26px borderless button with a 20px tinted tile (monitor for "This computer", server for a machine), the name (12.5px), the state text when a remote is not connected, a 6px dot (`t.ansi2` connected, `t.dim` otherwise) and a chevron. With nothing added there is no dropdown and the header shows "Spaces".`
   - `:13` becomes: `- **Profile switch (row 2, hidden in the rail):** a `segmented` control of look.js, one option per profile, the selected one raised. An option of a profile that is not selected shows a 5px dot when a space under it is blocked (`t.blocked`) or done (`t.done`); right-click opens its menu. Too many profiles scroll sideways. With zero profiles a single "All" option shows. New profiles are made in Settings > Git (the gear in the header).`
   - `:15` becomes: `  - **Only the picked machine's spaces** (the one the dropdown shows) and its folders. A machine with no spaces shows an empty state with a New space button, or "<name> is <state>" when it is not connected.`
   - `:16`: replace `a "+" button` with `a 20px "+" icon button`. `:18`: replace `a chevron to open or close its tab list` with `a chevron icon button to open or close its tab list`. `:19`: replace `(raised background)` with `(`t.selected` background when it is the current tab)`. `:21` becomes: `  - Loose spaces (in no folder) follow all folders. Each folder, and each loose space with its worktrees, is one card (`cardRow` of look.js: `t.surface`, 9px radius, 1px `t.border`); the card of the shown space has an accent border and only its current tab row is highlighted. A list left empty shows an empty state with a New space button.`
   - `:22`: after `(sidebar < 160px wide)` add `: no header, no profile switch, no cards;`.
   - `:35`: replace `folders and profile chips and` with `folders and profiles and`, `a popup (230px, one 28px row per machine, a check on the shown one)` with `a popup (230px, one 30px row per machine with a tile, a state tag when not connected, and a check and `t.selected` background on the shown one)`, and `The header's new-folder and new-space buttons act on the picked machine.` with `The header's folder-plus button and the empty state's New space button act on the picked machine.`
   - `:39`: replace `Profile chips are not drop targets` with `Profile switch options are not drop targets`.
   - `:40`: replace `Profile chip click` with `Profile switch click`, `Right-click a chip` with `Right-click an option`, `On a remote that is not connected the "+" chip and Rename/Delete are dimmed.` with `On a remote that is not connected Rename/Delete are dimmed.`, `the chip switches` with `the switch moves`.
   - `:52`: replace `~1700 lines` with `~1800 lines`. `:62`: add `layers.svg` and `check.svg` to the `workspace-chrome` asset list.
   - `:49-60`: after the `machines.js` bullet add `- `look.js`: byte copy of dg-changes' shared look (`tile`, `iconButton`, `segmented`, `cardRow`, `emptyState`, `button`, `tag`), checked by `tests/look-copy.test.mjs`; never edit it here.`
   - `:102` becomes: `- The sidebar lists spaces under a header (the machine dropdown or "Spaces", a new-folder and a settings button), a segmented profile switch, and one card per folder or loose space.`; `:104` becomes: `- Dragging a space onto another space moves it there; dropping it anywhere else only ends the drag, and a space joins a folder only by the folder's "+" or its rules.`; `:110`: replace `shows only its spaces and chips` with `shows only its spaces and profiles`; `:111` becomes: `- Clicking a profile option hides spaces of other profiles; moving focus into another profile's space switches the option.`; `:113`: replace the final period with `, and no header row.`; add after `:113`: `- A list left empty shows an empty state with a New space button.`
   `dg-spaces/README.md`:
   - `:13` becomes: `3. Click the folder-plus button in the header row (top right), name a folder, save, and set its start path or rules to collect spaces.`
   - `:46` becomes: `- **Header:** one row: the machine dropdown (with a second machine) or "Spaces" on the left; a folder-plus (new folder) and a gear (profiles, GitHub/Bitbucket) icon button on the right. Under 160px wide the sidebar shrinks to a rail with no header (number and status glyph per space).`
   - `:49` becomes: `- **Drag and drop:** a space onto another space moves it; a folder onto another folder reorders it. A space joins a folder only through the folder's "+" or its rules.`
   - `:50`: replace `a dropdown above the profile chips picks the machine` with `a dropdown in the header row picks the machine`.
   - `:51` becomes: `- **Profiles:** click an option of the switch under the header to filter the list, right-click it to rename or delete; the gear opens Settings > Git to add one. The switch follows focus unless the shared `space-folders.follow` is `false`.`
   - `:52`: append ` Each folder and each loose space is one card.`

Run V1, V3-V6 before reporting.

## Tests

- T1: V1 (identical copies, incl. the new dg-spaces test), V2 (fields present; the five other mods still pass `herdr-app check`). Edge: a caller without `dot`/`menu` (all current ones) draws as before (V2's checks of the five mods).
- T2: V3 (19 existing tests plus the copy test; `herdr-app check` loads the view), V4 (helpers used, ids kept, old chip and `t.raised` tab highlight gone; the code of (a) rail without header, (c) empty state with New space and (d) active row without background while its tabs show, and the D7 `t.selected` rules, exists), V5 (every handler still wired), V6 (docs). Live only: how any of it looks (contrast of cards, accent border and highlights, D7), the rail (D12), (b) a folder's "+" starting no drag (pinned only as the `iconButton`), zero profiles, five profiles, an asleep remote, drag in card gaps (Manual steps).

## Manual steps

1. Dark theme, this computer only: header "Spaces" with folder-plus and gear (hover labels); Personal | Work switch; one card per folder and per loose space; the shown space's card has the accent border and only its current tab row is highlighted; switch Settings > Spaces > Spaces list style to Compact and back. Confirm what the coloured tiles in the list are (folder tiles).
2. Light theme: the same; cards, highlights, the switch, alert dots and the picker dot are readable.
3. With a second machine (`hc machine add`, or a space on one): the picker replaces "Spaces"; the popup shows tiles, a state tag for a machine not connected, a check and highlight on the current one; picking one switches the list and the profiles; stop the remote: grey dot and state text; its empty state; a connected remote with no spaces shows New space.
4. Profiles: click switches and selects that profile's last space; a blocked or done agent in another profile shows its dot; right-click opens Configure/Rename/Delete; add three more profiles in Settings: the switch scrolls sideways at 268 px; an empty profile shows its empty state and New space files the new space under it.
5. Rail: collapse the sidebar under 160 px: no header, numbers and glyphs, folder tiles only.
6. Drag a space onto another and a folder onto another; press a folder's "+" (no drag starts); switch to a space far down the list (it scrolls into view); a drop in the gap between two cards ends the drag; the `dg-spaces.next`/`prev` keys (bound in `setup/keys.json:86-87`, `alt-down`/`alt-up`).

## Todo

- [ ] T1 Shared look: dot and menu fields, copies, dg-spaces copy test (V1, V2)
- [ ] T2 Spaces restyle and docs (V1, V3, V4, V5, V6)
- [ ] T3 Verify and close (verify_plan.py)
- [ ] Manual steps 1-6 (live)

## As built at close

Planner: opus/high, 207534 tokens, explorers 3, follow-ups 0, consult 0, plan-review 0/7/- (round 1) then 1 major (round 2) fixed without re-review

Deviations (validated by checks only, NOT tested live):
- `emptyMachineRow`: the connected-and-empty case returns `emptyState(...)` whose New space button carries id `machine-new-<m|local>` (no wrapper div, to avoid a duplicate id); the not-connected case is a div with id `machine-off-<sel>`.
- The render empty state tests `profName` instead of `prof`, so a stored profile that no longer exists does not show "Nothing in undefined".
- RECIPE.md rail bullet reads `**Rail (sidebar < 160px wide):** ...` instead of inserting the plan text after the parenthesis (it would break the bold markup).
- `row` uses a `lit` flag for highlight and hover; an `open` const shared with the chevron sits next to `tabs`.
- `dg-changes/tests/look-copies.test.js` keeps its loop over dg-skills, dg-inbox and dg-prs (only line 1 was replaced); dg-settings and dg-spaces have their own copy tests.
- Person still to do: Manual steps 1-6 (live, dark and light, one and several machines), `git pull` of this branch in the Windows clone.

## Baseline
```text
e27a0dc2e267d483a8e6b57b160a673fe52eb2b0
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-exec-limit.md
?? docs/tasks/plan-spaces-picker.md
```
