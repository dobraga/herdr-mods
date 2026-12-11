# Plan: One-click machine switch in the Spaces sidebar

Status: checks pass (V1, V2, V3, V4, V5, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

With exactly 2 machines the Spaces header shows one chip per machine: one click shows that machine. A new Settings > Spaces choice picks Auto (chips for 2 machines, dropdown from 3), Chips or Dropdown.

## Approach

```mermaid
flowchart LR
  S["Settings > Spaces: Machine switcher"] -->|"shared settings, live"| R["Spaces header"]
  R -->|"Auto with 2, or Chips"| C["Chips: click shows the machine"]
  R -->|"Auto with 3+, or Dropdown"| D["Today's dropdown and popup"]
```

- Chips replace the dropdown button in the same header row, using the shared segmented control: a green or grey status dot, a short name ("Local" for this computer), the full name and state on hover. Alternative: a chip row of its own; it costs a row of height.
- A chip click switches at once, without the popup's hand-off through shared state. Alternative: reuse that hand-off; it waits one redraw for nothing.
- An offline machine's chip stays clickable and shows "<name> is <state>", as the popup does today.
- With Chips and many machines the chips scroll sideways, like the profile switch. Alternative: wrap; the shared control cannot.
- No chevron for a manage menu: the popup has no manage entry; "Add machine" stays in the sidebar footer. Alternative: chips plus a chevron; it adds nothing.
- The setting is stored beside the list style in the same shared value and file; unknown values count as Auto.
- Measured, not changed: no timer waits after a click; a remote still loading shows "Loading…"; dots refresh every 15 s.

## Steps

- T1 Spaces: chips in the header, setting read live, tests, docs
- T2 Settings: Machine switcher choice on the Spaces page, docs

## Tests

- V1 Machine-switch and chip-label rules pass their unit tests.
- V2 Spaces passes Herdr's check, draws the chips and keeps every pinned id and handler.
- V3 Spaces README and RECIPE describe chips and the setting.
- V4 Settings passes Herdr's check and its tests; the new choice exists and older pins hold.
- V5 Settings README and RECIPE describe the choice.
- Manual: two machines, both connected: one click each way, dark and light.
- Manual: server asleep or offline: grey dot, hover state, click shows its state block.
- Manual: three machines (if possible): Auto shows the dropdown; Chips shows three chips.
- Manual: Chips and Dropdown settings switch live; narrow rail shows no header.

## Risks

- Under Chips, three long-named chips may scroll sideways at the default width.

## Open questions

- Auto's upper bound: chips for 2 machines only, or up to 3? Default: 2, decided; change on request (three chips with a 10-character name do not fit the ~188 px; the person has 2 machines; `Chips` still forces chips for any count).
- Label for this computer's chip: "Local" or "This computer" (longer, may scroll)? Default: "Local".

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`; Spaces = the `dg-spaces` sidebar mod; Settings = the `dg-settings` dialog mod; look.js = the shared look helpers copied byte for byte into each mod (`segmented`, `tile`, …); shared value = Herdr's cross-mod key/value store (`shared`/`setShared`); `hc` = Herdr's CLI (`hc machine ls`); machine = this computer (`""`) or a remote added with `hc machine add`; chip = one option of a `segmented` control; rail = the sidebar under 160 px wide; `herdr-app check` = loads a mod and checks it, never clicks; `install.sh` = the repo-root script that symlinks each mod folder into `~/.config/herdr-app/mods/` (nothing to do when already linked; a mod reload or Herdr restart picks the change up); `space-folders` = the key prefix of the Spaces mod's shared values and of its data folder `data/space-folders/` (`settings.json` holds the list `style` and the new `machineSwitch`); `appHome()` = Herdr's app folder (`~/.config/herdr-app`, or `$HERDR_APP_HOME`), imported from `herdr` at `dg-settings/mods/dg-settings/main.js:12` (the import closes at `:20`), defined at `~/.config/herdr-app/herdr.d.ts:22`; plan-spaces-picker, plan-exec-limit, plan-settings-rework, plan-session-hibernate, plan-machine-follow, plan-project-search, plan-orca-top5 = other plans in `docs/tasks/`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/powertools-learnings` (exists; reuse it, no new branch).

- `dg-spaces/mods/dg-spaces/machines.js:11-12` and end of file: two new pure exports `machineSwitch`, `chipLabel`; `showMachinePicker` unchanged. Behaviour change: no (additive).
- `dg-spaces/tests/machines.test.mjs`: new tests appended; import line 2 extended. Behaviour change: no.
- `dg-spaces/mods/dg-spaces/main.js`: `:15` (import), `:25` (new `machineSwitchSetting` beside `sidebarStyle`), `:1169-1186` (new method `machineChips` after `machineRow`), `:1582-1584` (comment, replaced whole), after `:1586` (new `chips` const), `:1669` (header child). Behaviour change: yes: with exactly 2 machines (Auto) the header shows chips instead of the dropdown button; a chip click calls `pickMachine` directly.
- `dg-spaces/README.md:46`, `:50`, `:54`; `dg-spaces/RECIPE.md:11-12` (and a new bullet after `:12`), `:15`, `:35` (and a new bullet before it), `:51`, `:72`, `:78`, `:105`, `:113`, `:115` (a new line after it). Every `dropdown` line was read (`rg -n -i dropdown`: RECIPE `:11`, `:12`, `:15`, `:35`, `:50`, `:72`, `:78`, `:105`, `:113`): all edited except `:50` (popup props, popup unchanged); the dropdown stays for the setting Dropdown and for Auto with 3 or more machines. Literal texts: T1 steps 4-5. Behaviour change: no (docs).
- `dg-settings/mods/dg-settings/main.js:895-921` (the range holds `sidebarStylePicker`, replaced by `updateSpacesSettings` plus a rewritten `sidebarStylePicker`; new `machineSwitchPicker`, added; `spacesTab` (`:915-921`), edited in place with one new row). Behaviour change: yes: a new setting; the list-style write is the same, only its error toast title becomes "Failed to save Spaces settings".
- `dg-settings/README.md:40`; `dg-settings/RECIPE.md:16`, `:25`. Their "Machine dropdown (dg-spaces, shared `space-folders.machine`)" lines (README `:43`, RECIPE `:24`) name the shared key and stay. Behaviour change: no (docs).
- Not touched: `look.js` (any copy), `dg-workspace-chrome`, the popup (`machineMenuView`), `machineRow`, `emptyMachineRow`, `setMachine`, `pickMachine` (method), `exec-limit.js`, `docs/tasks/plan-session-hibernate.spec.md`, every other plan file. No pin of plan-spaces-picker is updated: every id and handler its checks 4, 5 and 6 pin stays (D7).

Prerequisites: HEAD `2adac79` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` is empty for every owned path (2026-12-11); the only dirty files are `docs/tasks/plan-session-hibernate.spec.md` (modified) and, untracked, `docs/tasks/archive/2026-12-remote-media-preview.md`, `docs/tasks/plan-machine-chips.md` (this plan, owned only by T3) and `docs/tasks/plan-perf-resources.md` (not owned). Tools on PATH: `bun`, `herdr-app`, `rg`, `bash`. Baseline run by the planner on 2026-12-11: `bun test dg-spaces/tests dg-settings/tests` 34 pass, 0 fail, 7 files; `herdr-app check` passes for `dg-spaces` and `dg-settings`; plan-spaces-picker check 4, check 5, check 6, plan-settings-rework check 3, check 7 and plan-exec-limit check 7 pass. Open plans naming an owned path: (1) plan-spaces-picker (implemented, committed at `2adac79`, open for manual steps; its Status line still says draft): check 4 pins in `dg-spaces/mods/dg-spaces/main.js` the ids `"machine-pick-btn"`, `machine-pick-${name || "local"}`, `"machine-menu"`, `machine-new-${sel ?? "local"}`, `machine-off-${sel}`, `id("spaces-header")` under `!collapsed`, `overflow_x_scroll()`; check 5 pins `setShared("space-folders.machinePick", name)` and `showMachinePicker(choices)`; check 6 pins phrases in `dg-spaces/README.md` and `RECIPE.md` (`Header \(34px`, `folder-plus button in the header row`, `click an option of the switch`, `Each folder and each loose space is one card`, …, and forbids `dropdown above the profile chips`). All kept; none updated. (2) plan-exec-limit (implemented, committed at `2adac79`, open for manual steps; Status line still draft): check 7 pins `exec as hostExec`, `const exec = limited(hostExec, { max: 4 })`, `this.offSleep` in `dg-spaces/mods/dg-spaces/main.js` and `exec-limit` in `dg-spaces/RECIPE.md`; kept. (3) plan-settings-rework (checks pass): check 3 forbids methods named `machines(`, `machineRow(`, `save(`, `change(` … in `dg-settings/mods/dg-settings/main.js`; check 7 pins `segmented\(t, "st-sidebar"`; check 8 pins `Spaces`, `look\.js` in `dg-settings/RECIPE.md`; kept (new names `updateSpacesSettings`, `machineSwitchPicker`). (4) plan-session-hibernate (checks pass; not touched): check 6 pins `data/dg-session-restore` and `id: "sessions"` in `dg-settings/mods/dg-settings/main.js`; kept. (5) plan-machine-follow (checks pass): check 12 pins `profilesOn\(` in `dg-settings/mods/dg-settings/main.js`; kept. (6) plan-project-search (other branch `feat/project-search`) and plan-orca-top5 (not implemented, branch `feat/orca-top5`) own `dg-settings/mods/dg-settings/main.js` and `dg-spaces/mods/dg-spaces/main.js`, `README.md`, `RECIPE.md`; textual conflict at most, merged by hand.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Spaces: `machineSwitch` and `chipLabel` helpers with tests, chips in the header, setting read live, README and RECIPE | medium | mid | Modify `dg-spaces/mods/dg-spaces/machines.js`; Modify `dg-spaces/tests/machines.test.mjs`; Modify `dg-spaces/mods/dg-spaces/main.js`; Modify `dg-spaces/README.md`; Modify `dg-spaces/RECIPE.md` | - | 1 | V1, V2, V3 |
| T2 Settings: `updateSpacesSettings`, `machineSwitchPicker`, the Machine switcher row, README and RECIPE | low | cheap | Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | - | 1 | V4, V5 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-machine-chips.md` | T1, T2 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-machine-chips.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-spaces/tests/machines.test.mjs && rg -q 'machineSwitch\(' dg-spaces/tests/machines.test.mjs && rg -q 'chipLabel\(' dg-spaces/tests/machines.test.mjs && rg -q '^export const machineSwitch = ' dg-spaces/mods/dg-spaces/machines.js && rg -q '^export const chipLabel = ' dg-spaces/mods/dg-spaces/machines.js && rg -q 'choices\.length === 2 \? "chips" : "dropdown"' dg-spaces/mods/dg-spaces/machines.js
V2: F=dg-spaces/mods/dg-spaces/main.js; bun test dg-spaces/tests && herdr-app check dg-spaces/mods/dg-spaces 2>&1 | grep -q 'check passed' && rg -q 'machineSwitch, chipLabel' $F && rg -q 'shared\("space-folders\.settings"\)\?\.machineSwitch \?\? "auto"' $F && rg -q 'segmented\(t, "machine-chip", options, cur, \(v\) => this\.pickMachine\(v\)\)' $F && rg -q 'id: `machine-chip-\$\{name \|\| "local"\}`' $F && rg -q 'id\("machine-switch"\)\.min_w\(0\)\.overflow_x_scroll\(\)' $F && rg -q 'machineSwitch\(machineSwitchSetting\(\), choices\) === "chips"' $F && rg -q 'chips \? this\.machineChips\(t, choices\) : this\.machineRow\(t, choices\)' $F && rg -q '\(v\) => this\.pickMachine\(v\)' $F && rg -q '"machine-pick-btn"' $F && rg -q 'machine-pick-\$\{name \|\| "local"\}' $F && rg -q '"machine-menu"' $F && rg -q 'machine-new-\$\{sel \?\? "local"\}' $F && rg -q 'machine-off-\$\{sel\}' $F && rg -q 'setShared\("space-folders\.machinePick", name\)' $F && rg -q 'showMachinePicker\(choices\)' $F && rg -q '\.when\(!collapsed, \(el\) => el\.child\(h_flex\(\)\.id\("spaces-header"\)' $F
V3: rg -q 'machine-chip-' dg-spaces/RECIPE.md && rg -q 'machineSwitch' dg-spaces/RECIPE.md && rg -q 'chipLabel' dg-spaces/RECIPE.md && rg -q 'Machine switcher' dg-spaces/README.md && rg -q 'machineSwitch' dg-spaces/README.md && rg -q 'Header \(34px' dg-spaces/RECIPE.md && rg -q 'folder-plus button in the header row' dg-spaces/README.md && rg -q 'click an option of the switch' dg-spaces/README.md && ! rg -q 'dropdown above the profile chips' dg-spaces/README.md && rg -q 'exec-limit' dg-spaces/RECIPE.md && rg -q 'the machine switch \(with a second machine: chips or a dropdown\)' dg-spaces/README.md && rg -q 'With exactly two machines \(Auto\) there is one chip per machine' dg-spaces/README.md && rg -q 'Add machine" in the sidebar footer' dg-spaces/README.md && rg -q 'the machine switch `machineSwitch` \(`auto` default, `chips`, `dropdown`\)' dg-spaces/README.md && rg -q 'the machine switch \(with a second machine: chips or the dropdown below\)' dg-spaces/RECIPE.md && rg -q '\*\*Machine chips\*\*' dg-spaces/RECIPE.md && rg -q 'hidden in the rail; used with Auto and three or more machines' dg-spaces/RECIPE.md && rg -q 'the one the switch shows' dg-spaces/RECIPE.md && rg -q 'Click a machine chip' dg-spaces/RECIPE.md && rg -q 'Click the machine dropdown \(Dropdown, or Auto with three or more machines\)' dg-spaces/RECIPE.md && rg -q 'switches the chips or the dropdown too' dg-spaces/RECIPE.md && rg -q '`showMachinePicker`, `pickMachine`, `profilesFor`, `machineSwitch`, `chipLabel`' dg-spaces/RECIPE.md && rg -q 'while the machine switch is hidden' dg-spaces/RECIPE.md && rg -q '\(`style`, `machineSwitch`; written by `dg-settings`\)' dg-spaces/RECIPE.md && rg -q 'behind a machine switch \(chips or dropdown, shown with 2\+ machines\)' dg-spaces/RECIPE.md && rg -q 'under a header \(the machine switch or "Spaces"' dg-spaces/RECIPE.md && rg -q 'there is no machine switch\. With one added' dg-spaces/RECIPE.md && rg -q 'Setting `machineSwitch` to `dropdown` brings back the dropdown' dg-spaces/RECIPE.md
V4: F=dg-settings/mods/dg-settings/main.js; bun test dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && rg -q 'segmented\(t, "st-machine-switch"' $F && rg -q '\{ value: "auto", label: "Auto" \}, \{ value: "chips", label: "Chips" \}, \{ value: "dropdown", label: "Dropdown" \}' $F && rg -q 'this\.updateSpacesSettings\(\{ machineSwitch: v \}, cx\)' $F && rg -q 'this\.updateSpacesSettings\(\{ style: v \}, cx\)' $F && rg -q '"Machine switcher"' $F && rg -q 'Auto: one chip per machine with 2 machines, a dropdown with 3 or more' $F && rg -q 'this\.machineSwitchPicker\(t\)' $F && rg -q 'segmented\(t, "st-sidebar"' $F && rg -q 'profilesOn\(' $F && rg -q 'id: "sessions"' $F && ! rg -q '^  (async )?(look|keyboard|machines|loadMachines|machineAction|olderCore|machineRow|alerts|updates|privacy|report|layoutPicker|appearancePicker|themePicker|fontButton|fontList|preview|loadPreviews|change|save)\(' $F
V5: rg -q 'machine switcher \(Auto, Chips, Dropdown\)' dg-settings/README.md && rg -q '"Machine switcher" pills \(Auto, Chips, Dropdown' dg-settings/RECIPE.md && rg -q 'machineSwitch' dg-settings/RECIPE.md && rg -q 'Spaces' dg-settings/RECIPE.md && rg -q 'look\.js' dg-settings/RECIPE.md
```

The session runs each check with `bash -c` from the repo root. Baseline 2026-12-11 (planner): V1, V2, V3, V4, V5 fail (new names absent); every kept pin inside them passes today. Dry run 2026-12-11 (planner, on a scratch copy of `dg-spaces` and `dg-settings` with the Task detail code applied and the T1 test cases added): V1, V2 and V4 pass (`bun test`, `herdr-app check` and every pattern); V3 and V5 (docs) were not dry-run. Round 1 (2026-12-11): every new or changed pattern was run on today's tree: positives fail, kept pins and the `!` pin pass.

## Decisions (full)

- **D1 One rule, pure and tested.** `machines.js` gains, after `showMachinePicker`:
  ```js
  // How the header switches machines: "none" (only this computer), "chips" or "dropdown". setting: "auto"
  // (chips with exactly 2 machines, a dropdown with 3 or more), "chips" or "dropdown"; anything else counts as "auto".
  export const machineSwitch = (setting, choices) =>
    !showMachinePicker(choices) ? "none"
      : setting === "chips" || setting === "dropdown" ? setting
      : choices.length === 2 ? "chips" : "dropdown";

  // A machine chip's text: "Local" for this computer, else the name cut to `max` characters (the hover label has it whole).
  export const chipLabel = (name, max = 10) => (!name ? "Local" : name.length > max ? `${name.slice(0, max - 1)}…` : name);
  ```
  `showMachinePicker` returns `false` for 1 choice and `true` for 2 or more (`machines.js:12`, `choices.length > 1`; `machineChoices` always puts `""` first, `machines.js:6-9`). So: 1 → `"none"` whatever the setting; 2 → `"chips"` under Auto; 3+ → `"dropdown"` under Auto (three chips with a 10-character name need about 230 px against about 188 px free, Risks).
- **D2 Setting contract.** Key `machineSwitch` in shared `space-folders.settings` (same object and file as `style`: `<appHome>/data/space-folders/settings.json`), values `"auto"` (default when absent), `"chips"`, `"dropdown"`. Spaces reads it live in `render` (as `sidebarStyle`, `main.js:25`); Spaces seeds the shared value from the file at init (`main.js:359-361`), Settings seeds it when its Spaces page opens (`dg-settings/mods/dg-settings/main.js:94-99`). Settings writes it with the same code that writes `style` today (`:898-911`), moved into `updateSpacesSettings(patch, cx)` so both pickers merge into one object. The seed race is accepted: the picker is only reachable on the Spaces page, which seeds the value when it opens (`:94-99`), so no extra file read before merging.
- **D3 Where the chips go.** In the header row (`main.js:1668-1672`), in place of `machineRow`, only when `picker` and the rule says `"chips"` (2 machines under Auto, any count under Chips); the folder-plus and gear buttons stay. Container `h_flex().id("machine-switch").min_w(0).overflow_x_scroll()` (the profile switch's pattern, `main.js:1673-1674`), the existing `div().flex_1()` spacer after it. The rail (`narrow()`, `main.js:200`, `< 160` px) draws no header (`main.js:1668`), so no chips and no dropdown there, as today.
- **D4 Chip content.** `segmented(t, "machine-chip", options, cur, pick)`, `cur = shared("space-folders.machine") ?? ""`, one option per choice in `machineChoices` order (`""` first, then sorted names): `value: name`, `label: chipLabel(name)`, `id: machine-chip-${name || "local"}`, `dot`: `t.ansi2` when connected, else `t.dim` (the dropdown's dot meaning, `main.js:1184`), `tip`: the full name (`"This computer"` for `""`), plus `: <state>` (`_` as spaces) when not connected. State as the dropdown computes it (`main.js:1176`): `""` is connected; a remote is `this.machines.find(...)?.state ?? "asleep"`. States in code: `"connected"` and anything else `hc machine ls` reports, shown raw with `_` as spaces (`main.js:1037-1044`, `:1151`). Labels are cut in `main.js` (D1) because `segmented` neither truncates nor wraps (`look.js:53-64`); `look.js` is a byte copy in six mods (`look.js:1-5`, `dg-spaces/tests/look-copy.test.mjs`), so it is not changed.
- **D5 Click.** `pick = (v) => this.pickMachine(v)`: the existing method (`main.js:735-740`): `setMachine` (sync: `machineWanted`, local storage, `setShared("space-folders.machine")`, the machine's last profile, `:726-732`), then `run("space.select")` on that machine's last shown space, else its first. No `machinePick` hop: today the popup writes `space-folders.machinePick` and closes (`:1041`), and the sidebar applies it in its next `render` (`:1587-1588`). `render` then publishes the same value (`:1589-1590`, `pickMachine(this.machineWanted, choices)`). Like `pickProfile` (`:751-760`) no `cx.notify()`: the shared write redraws the sidebar. A click on the chip already shown repeats `setMachine` with the same value and re-selects that machine's last shown space: a harmless no-op. An offline machine's chip is clickable: the list shows `machine-off-<name>` ("<name> is <state>", `:1150-1152`), as after a popup pick.
- **D6 Chips with 3 or more (setting Chips only; Auto never draws them).** They scroll sideways when they do not fit inside `machine-switch` (D3); `segmented` never wraps (`look.js:53`).
- **D7 Ids and pins.** New ids: `machine-switch`, `machine-chip-<name|local>`. Kept: every D8 id of plan-spaces-picker; the dropdown code (`machineRow`, popup, `machinePick` handling) stays for Auto with 3 or more and for Dropdown, so its checks 4 and 5 pins keep matching and none is updated. Settings option ids: `st-machine-switch-auto|chips|dropdown` (`segmented` default ids).
- **D8 Manage entry.** The popup has only `machine-pick-*` rows, no add or manage entry (`main.js:1033-1047`); "Add machine" is always in the sidebar footer (`dg-workspace-chrome/mods/dg-workspace-chrome/main.js:46`, opens `machine-add`). `machine-new-*` and `machine-off-*` are list empty states (`main.js:1146-1167`), not popup items. So no chevron and no right-click menu on chips.
- **D9 Delay after a click, measured from code (not changed).** (a) Today's popup: two clicks, an overlay open and close, then one redraw hop through `machinePick` (`:1180`, `:1041`, `:1587-1588`); no timer. Chips remove all of it. (b) `setMachine`/`pickMachine` are synchronous (`:726-740`). (c) `space.select` goes through `run`, not the exec limiter (`main.js:19-21` wrap only `exec`). (d) A remote whose layout is still loading, or whose spaces are new and wait for their git or 1.5 s, shows `machine-loading-*` "Loading…" (`:1134-1137`, `:1106`, `:1226`). (e) Machine states come from `hc machine ls` every 15 s (`:395-396`, `:511-515`), so a dot can be up to 15 s stale. (f) How fast Herdr itself selects a remote's space is not visible in this repo [UNVERIFIED: manual step 1].

## Alternatives considered

- Chips on a row of their own under the header: about 32 px more height for every user with 2+ machines (a `segmented` row is a 24 px option, 3 px padding and 1 px border each side, `look.js:53-64`) [UNVERIFIED: not measured on screen]; the header has room for two short chips (Risks).
- Pass the click through `space-folders.machinePick`: one redraw later for nothing; the sidebar owns `pickMachine`.
- Truncate in `look.js` (`max_w` + `truncate` on labels): needs the same edit in six byte copies and their tests, for one caller.
- Keep a chevron next to the chips for the popup: the popup offers nothing chips do not (D8).
- Threshold only, no setting: the user asked for a setting.
- "Chips" with 3 or more wrapping to two lines: `segmented` is one `h_flex` that never wraps.

## Non-goals

- Changing the popup, the dropdown button, the rail, machine states, polling intervals or `space.select`.
- Machine switching in the rail.
- A per-machine order or hiding machines.

## Risks

- Accepted gap: `dg-agents/README.md:51` and `dg-inbox/README.md:44` still say "machine dropdown" and go stale with 2 machines; other mods' docs, not owned here. Follow-up: reword them after this ships.
- Width at the default 268 px (`dg-workbench-layout/layouts/dg-workbench-layout.json:28`): header row 268 − 20 padding − 48 (two 24 px buttons) − 12 (gaps) ≈ 188 px for the switch (`main.js:1668-1672`). Two chips "Local" + "server" ≈ 140 px [UNVERIFIED: 11.5 px text at about 6 px per character; manual step 1]; three with a 10-character name ≈ 230 px and scroll sideways. That only happens under the Chips setting: Auto draws chips for 2 machines and a dropdown from 3. Accepted: it scrolls, never clips the buttons.
- The dot is drawn after the label (`look.js:66`), unlike the dropdown's dot; same colours.
- Settings and Spaces both write `space-folders.settings`; Settings merges (`{...current, ...patch}`) so `style` and `machineSwitch` never drop each other.

## Rollback

`git revert` the implementing commit; or set `"machineSwitch": "dropdown"` in `<appHome>/data/space-folders/settings.json` (or pick Dropdown in Settings) to get today's dropdown back with no code change.

## Context

- `dg-spaces/mods/dg-spaces/machines.js:6-15` choices, `showMachinePicker`, `pickMachine`.
- `dg-spaces/mods/dg-spaces/look.js:49-69` `segmented` (`dot`, `tip`, ids, no wrap, no truncate).
- `dg-spaces/mods/dg-spaces/main.js:25` `sidebarStyle`; `:200` `narrow`; `:359-361` settings seed; `:395-396`, `:511-516` machine polling; `:726-740` `setMachine`, `pickMachine`; `:751-760` `pickProfile`; `:1033-1047` popup; `:1134-1137` `machineLoading`; `:1146-1167` empty states; `:1170-1186` `machineRow`; `:1218-1235` `grouped`; `:1582-1590` choices and publish; `:1668-1674` header and profile switch.
- `dg-settings/mods/dg-settings/main.js:89`, `:94-99` seed; `:895-921` `sidebarStylePicker`, `spacesTab`; `:661-668` `group`, `row`.
- `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:46` "Add machine".
- `docs/tasks/plan-spaces-picker.md:100` (D3), `:105` (D8), `:89-91` (its checks 4-6).
- Consultants: none (strong planner). Explorers: 6 started; 2 replied in time (look.js API and copy test; machine states and "Add machine"), the other 4 facts were read directly by the planner.

## Task detail

### T1 Spaces

1. `machines.js`: add D1's two exports after `showMachinePicker` (comments as given).
2. `tests/machines.test.mjs`: import `machineSwitch, chipLabel`; append tests (cases below).
3. `main.js`:
   - `:15` import becomes `import { machineChoices, showMachinePicker, pickMachine, profilesFor, machineSwitch, chipLabel } from "./machines.js";` (keep the existing path string).
   - After `:25` add `const machineSwitchSetting = () => shared("space-folders.settings")?.machineSwitch ?? "auto";`.
   - After `machineRow` (`:1186`) add:
     ```js
     // The machine switch as chips (Settings > Spaces > Machine switcher): one click shows that machine.
     machineChips(t, choices) {
       const cur = shared("space-folders.machine") ?? "";
       const options = choices.map((name) => {
         const state = name ? (this.machines.find((k) => k.name === name)?.state ?? "asleep") : "connected";
         const full = name || "This computer";
         return {
           value: name, label: chipLabel(name), id: `machine-chip-${name || "local"}`,
           tip: state === "connected" ? full : `${full}: ${state.replace(/_/g, " ")}`,
           dot: state === "connected" ? t.ansi2 : t.dim,
         };
       });
       return h_flex().id("machine-switch").min_w(0).overflow_x_scroll()
         .child(segmented(t, "machine-chip", options, cur, (v) => this.pickMachine(v)));
     }
     ```
   - `:1582-1584` comment: "The machine switch: only with a machine besides this computer; chips or the dropdown by the setting (machines.js machineSwitch). A chip calls pickMachine; the popup's pick comes back through shared state. The shown machine is published (null: no filter) before follow-focus and the lists read it."
   - After `:1586` add `const chips = picker && machineSwitch(machineSwitchSetting(), choices) === "chips";`.
   - `:1669` becomes `.child(picker ? (chips ? this.machineChips(t, choices) : this.machineRow(t, choices)) : div().text_size(11.5).font_medium().text_color(t.dim).child("Spaces"))`.
4. `README.md` (literal text; each line was read first):
   - `:46`: "the machine dropdown (with a second machine)" becomes "the machine switch (with a second machine: chips or a dropdown)"; the rest of the line stays.
   - `:50` becomes: `- **Machines:** with two or more machines (this computer counts, so one added with `hc machine add` is enough) the header row switches the machine. With exactly two machines (Auto) there is one chip per machine ("Local" is this computer; a green dot is connected, grey is not; the full name and state show on hover; one click shows that machine); with three or more, a dropdown. Settings > Spaces > "Machine switcher" picks Auto (that rule), Chips (always chips; many scroll sideways) or Dropdown (always the dropdown). The list then shows that machine's spaces, folders and profiles only, and the other panels follow it. The choice is shared as `space-folders.machine`. With no machine added there is no switch. Add a machine from "Add machine" in the sidebar footer.`
   - `:54` becomes: `- **Style:** `tree` (default) or `compact`, and the machine switch `machineSwitch` (`auto` default, `chips`, `dropdown`), set from the dg-settings mod or in `~/.config/herdr-app/data/space-folders/settings.json`.`
5. `RECIPE.md` (literal text; every `dropdown` line was read, so each is listed as edited or kept):
   - `:11` edited: "the machine dropdown (with a second machine)" becomes "the machine switch (with a second machine: chips or the dropdown below)".
   - `:12` edited: "(left of the header row; hidden in the rail)" becomes "(left of the header row; hidden in the rail; used with Auto and three or more machines, or with Machine switcher set to Dropdown)"; the rest stays.
   - New bullet after `:12`: `- **Machine chips** (left of the header row, in place of the dropdown; with exactly two machines under Auto, or any count under Chips, when a machine besides this computer is known): an `h_flex` `machine-switch` (`min_w(0)`, `overflow_x_scroll`) holding one `segmented` (`machine-chip-<name|local>`, `""` first, then sorted names). Label `chipLabel(name)` ("Local" for this computer, else the name cut to 10 characters with "…"), a dot after the label (`t.ansi2` connected, `t.dim` otherwise), hover tip the full name ("This computer" for `""`) plus `: <state>` when not connected. Many chips scroll sideways; the shared control never wraps.`
   - `:15` edited: "(the one the dropdown shows)" becomes "(the one the switch shows)".
   - New bullet before `:35`: `- Click a machine chip: `pickMachine` at once (no popup, no `machinePick` hop): shows only that machine's spaces, folders and profiles and selects its last shown space (else its first); an offline machine's chip is clickable and shows "<name> is <state>".`
   - `:35` edited: "Click the machine dropdown:" becomes "Click the machine dropdown (Dropdown, or Auto with three or more machines):" and "switches the dropdown too" becomes "switches the chips or the dropdown too".
   - `:50` kept (popup props; the popup is unchanged). `:51` edited: the list ends "`profilesFor`, `machineSwitch`, `chipLabel` (tests in `tests/machines.test.mjs`)".
   - `:72` edited: "`null` while the dropdown is hidden: no filter" becomes "`null` while the machine switch is hidden: no filter", and "reads `space-folders.settings` (written by `dg-settings`)" becomes "reads `space-folders.settings` (`style`, `machineSwitch`; written by `dg-settings`)".
   - `:78` edited: "behind a machine dropdown (shown with 2+ machines)" becomes "behind a machine switch (chips or dropdown, shown with 2+ machines)".
   - `:105` edited: "(the machine dropdown or "Spaces"," becomes "(the machine switch or "Spaces",".
   - `:113` becomes: `- With no machine added there is no machine switch. With one added, the switch lists both (two machines under Auto: one chip each, a click shows that machine; three or more: a dropdown) and picking one shows only its spaces and profiles.`
   - New line after `:115`: `- Setting `machineSwitch` to `dropdown` brings back the dropdown; to `chips`, chips for any number of machines.`
   Keep every phrase plan-spaces-picker check 6 and plan-exec-limit check 7 pin (Prerequisites).

### T2 Settings

1. `dg-settings/mods/dg-settings/main.js:895-921`: replace `sidebarStylePicker` with:
   ```js
   // Spaces settings are read live by space-folders from this shared value; the file seeds it after a restart.
   updateSpacesSettings(patch, cx) {
     const next = { ...(shared("space-folders.settings") ?? {}), ...patch };
     setShared("space-folders.settings", next);
     cx.notify();
     cx.spawn(async () => {
       try {
         await fs.mkdir(`${appHome()}/data/space-folders`, { recursive: true });
         const file = `${appHome()}/data/space-folders/settings.json`;
         await writeTextFile(file, JSON.stringify(next, null, 2) + "\n", await readTextFile(file));
       } catch (e) {
         notify({ title: "Failed to save Spaces settings", body: String(e?.message ?? e), level: "error" });
       }
     });
   }

   sidebarStylePicker(t) {
     const cur = shared("space-folders.settings")?.style ?? "tree";
     return segmented(t, "st-sidebar", [{ value: "tree", label: "Tree" }, { value: "compact", label: "Compact" }], cur, (v, cx) => this.updateSpacesSettings({ style: v }, cx));
   }

   // How the Spaces header switches machines (dg-spaces machines.js machineSwitch).
   machineSwitchPicker(t) {
     const cur = shared("space-folders.settings")?.machineSwitch ?? "auto";
     return segmented(t, "st-machine-switch", [{ value: "auto", label: "Auto" }, { value: "chips", label: "Chips" }, { value: "dropdown", label: "Dropdown" }], cur, (v, cx) => this.updateSpacesSettings({ machineSwitch: v }, cx));
   }
   ```
2. `spacesTab` (same range): after the "Spaces list style" row add `this.row(t, "Machine switcher", "With a machine besides this computer. Auto: one chip per machine with 2 machines, a dropdown with 3 or more. Chips: always chips, one click each; many scroll sideways. Dropdown: a button and a list.", this.machineSwitchPicker(t)),`.
3. `README.md:40` → "- Spaces: the sidebar style (Tree or Compact) and the machine switcher (Auto, Chips, Dropdown)."
4. `RECIPE.md:16` → "Spaces: a "Sidebar" group with the "Spaces list style" pills (Tree, Compact) and the "Machine switcher" pills (Auto, Chips, Dropdown; stored as `machineSwitch`, default auto)." `:25` → "Sidebar style and machine switcher: set shared `space-folders.settings` live (merged, other keys kept) and write `data/space-folders/settings.json`."

## Tests

- T1: append to `dg-spaces/tests/machines.test.mjs`: "machineSwitch: one machine is none whatever the setting" (`[""]` with auto, chips, dropdown); "machineSwitch auto: chips with 2, dropdown with 3 and 4"; "machineSwitch chips and dropdown are kept" (chips with 5 choices, dropdown with 2); "machineSwitch: an unknown setting counts as auto" (`undefined` and `"x"`: 2 choices give `"chips"`, 3 give `"dropdown"`); "chipLabel: Local, short names whole, long ones cut" (`""` → `"Local"`, `"server"` → `"server"`, `"production-box"` → `"productio…"`, exactly 10 characters kept). Run `bun test dg-spaces/tests` (V1, V2).
- T2: no pure helper (one shared write and a `segmented` call); `bun test dg-settings/tests` and `herdr-app check` (V4) guard the file; the merge and live switch are manual steps 4.

## Manual steps

Validated by build/tests only, NOT tested live.

1. With the mods linked (`install.sh`, once) and the mod reloaded: two machines (this computer + `server`), both connected, default width, dark theme: the header shows chips "Local" and "server" with green dots; one click on "server" shows its spaces and selects its last shown space; one click on "Local" back. Note any delay before the list changes. Repeat in the light theme (dots and the raised chip readable).
2. `server` asleep or offline: its dot is grey, its hover label says "server: <state>"; clicking it shows "server is <state>"; "Add machine" is still in the sidebar footer.
3. If possible, add a third machine: Auto shows the dropdown; Chips shows three chips (may scroll sideways at 268 px).
4. Settings > Spaces > Machine switcher: Dropdown brings back today's button and popup at once; Chips shows chips (with 3 or more they may scroll sideways); Auto restores the rule; the Spaces list style still switches and both values survive a restart (`<appHome>/data/space-folders/settings.json` holds `style` and `machineSwitch`).
5. Drag the sidebar under 160 px: no header, no chips; widen it back: chips return.

## Todo

- [x] T1 Spaces chips, helpers, tests, docs (V1, V2, V3)
- [x] T2 Settings Machine switcher (V4, V5)
- [ ] Manual steps 1-5 (live)

## As built at close

Planner: opus/high, 150233 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/3/- (round 1) then 3 majors (round 2) fixed without re-review

Deviations (validated by checks only, NOT tested live):
- Auto shows chips only with exactly 2 machines (dropdown from 3), decided in review: three chips with a 10-character name do not fit the ~188 px at the default width.
- Person still to do: the manual steps (live): two machines connected in dark and light, server asleep or offline, `Chips` with 3 or 4 machines, switching the setting live and after a restart, the narrow rail; `git pull` of this branch in the Windows clone.

## Baseline
```text
2adac790dff1aeabc7bff607a31cbeef7d7ab22d
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-machine-chips.md
?? docs/tasks/plan-perf-resources.md
```
