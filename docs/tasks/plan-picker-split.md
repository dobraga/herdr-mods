# Plan: a place of its own for the server picker and for the profile picker

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, owns) on 2026-12-13; validated by checks only, NOT tested live.

## Goal

Settings > Style > Layout has one row for where the server picker sits and one for where the profile picker sits, each with Top of the side bar, Foot of the side bar and Bottom of the icon column (the compact two-letter buttons). The presets and every existing layout look as today.

## Approach

The layout's marks on the head row, foot row and icon column can now name one picker. When both share a spot the mark is today's, so presets, fixtures, the shipped layout and installed layouts stay the same. Spaces hides only the picker that sits elsewhere.

- Per-picker marks, not new blocks per spot: new blocks would change every preset tree.
- An old layout naming both pickers reads as both in one spot; a per-picker choice wins.
- Fixtures and shipped layout are regenerated; no difference is expected.
- The chats bug is not fixed here: no cause found in this repository's code (Open questions).

## Steps

- T1 Builder, nav reading and drawing per picker, tests, regenerated files
- T2 Spaces hides each picker on its own
- T3 Two Settings rows, READMEs and RECIPEs

## Tests

- V1 Builder: presets, round trips, old layouts and old options read.
- V2 Nav: each spot draws the right button.
- V3 Settings keeps an identical builder copy.
- V4 Regenerated shipped layout and fixtures are unchanged.
- V5 Nav passes the mod check; nav no longer reads the shared option.
- V6 Spaces tests pass, the per-picker one included.
- V7 Spaces passes the mod check; old helper gone.
- V8 Settings passes the mod check with the two rows.
- V9 Docs describe the two rows.
- Manual: each picker moves alone, in both homes.
- Manual: picks from the foot or column change the Spaces list.

## Risks

- With only the server picker moved, a Spaces home with one machine shows no server button anywhere (as its chips do today).

## Open questions

- Chats closing on the Chat/Spaces switch: which switch (Settings > Style > Layout > Home list, or a key), and what do you see: the tab gone from the tab bar, a shell prompt where the agent was, a chat dialog closing, or the chat missing only from the Chat list? No code here closes a tab on that switch (spec: Chat close investigation). Default: this plan ships the picker split only; the bug gets its own plan after your answer.
- Row names "Where the server picker sits" ("Local or a server.") and "Where the profile picker sits" ("Personal or Work."), in that order, in place of the shared row. Default: yes.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `herdr-app check <mod dir>` = its mod check (prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; dg-nav = the navigation mod (icon column, strip, head and foot rows); dg-spaces = the Spaces list mod; dg-settings = the Settings overlay; dg-herd = the Chat list mod; dg-tabs = the tab bar mod; dg-session-restore = the mod that resumes and hibernates Claude sessions; herdr-chat = the external `chat`/`new-chat` mods (github dobraga/herdr-chat, installed in `~/.config/herdr-app/mods`, not in this repo); compose.js = the pure layout builder `dg-nav/mods/dg-nav/compose.js`, byte-copied to `dg-settings/mods/dg-settings/compose.js`; placements = the options object compose.js builds from (`normalize`, `compose`, `optionsOf`, `PRESETS`); preset = a named placements object (`workbench`, `rail`, `chat`); home = the home list, `spaces` (dg-spaces + dg-agents) or `chat` (dg-herd); rail / icon column = the 44 px dg-nav block `rail`; head row / foot row = the 36 px dg-nav blocks `sidebar-head` / `sidebar-foot`; host = the head row, the foot row or the rail; server picker = the machine picker (Local or a server); profile picker = Personal / Work; compact buttons = dg-nav's `profileButton` and `serverButton` (two letters, e.g. `PE`, `SE`); buttons = Settings (gear) and Add machine (+); pills = dg-spaces' machine chips or dropdown (header) and its `profile-switch` row; marks = the `buttons`, `selector`, `server`, `profile` props on a host; `selector` = today's single option and mark for both pickers; fixtures = `dg-nav/tests/fixtures/{workbench,rail,chat}.json`; shipped layout = `dg-workbench-layout/layouts/dg-workbench-layout.json`, written by `tools/sync-layout.sh`; `space-folders.machinePick` / `space-folders.profilePick` = shared keys dg-nav sets to hand a pick to dg-spaces; plan stems (`plan-<x>`) = files `docs/tasks/plan-<x>.md`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (work on it, no new branch), HEAD `39d86f7`.

Changed ranges at `39d86f7` (workers locate each by text):
- T1: `dg-nav/mods/dg-nav/compose.js:8-11` (header comment), `:37-47` (`PRESETS`), `:53` (`SELECTORS` kept, comment), `:63-93` (`normalize`), `:240-253` (`sideBar` marks), `:317` (rail marks), `:357-377` (`hostsOf` and its comment), `:397` (`optionsOf`); `dg-settings/mods/dg-settings/compose.js` (whole file, byte copy); `dg-nav/mods/dg-nav/nav.js:109-111` (comment), `:123`, `:135` (`featuresOf`), `:138-145` (`hostParts`); `dg-nav/mods/dg-nav/main.js:27-33` (header comment only); `dg-nav/tests/compose.test.mjs:14-28`, `:67`, `:123`, `:139`, `:160-166`, `:179`, `:186-290`, plus new tests; `dg-nav/tests/nav.test.mjs:652`, `:705-708`, `:822-840` plus new cases. Behaviour change: yes (new options; presets and existing layouts: no).
- T2: `dg-spaces/mods/dg-spaces/machines.js:36-41`; `dg-spaces/mods/dg-spaces/main.js:16` (import), `:1758-1759`, `:1855`, `:1859`; `dg-spaces/tests/machines.test.mjs:72-83`. Behaviour change: yes, only when a mark names one picker.
- T3: `dg-settings/mods/dg-settings/main.js:1260` (one row becomes two); docs `dg-nav/README.md:101`, `:118`, `dg-nav/RECIPE.md:13`, `:55`, `:57`, `:70`, `:102`, `dg-settings/README.md:51`, `dg-settings/RECIPE.md:17`, `dg-spaces/README.md:61`, `dg-spaces/RECIPE.md:13`. Behaviour change: yes (Settings rows).
- Generated, regenerated by T1 and expected byte-unchanged (V4): `dg-workbench-layout/layouts/dg-workbench-layout.json`, `dg-workbench-layout/keys.json`, `dg-nav/tests/fixtures/*.json`. Behaviour change: no.
- Not touched: `dg-nav/mods/dg-nav/servers.js` (letters reused), dg-herd, dg-tabs, dg-session-restore, dg-notes, herdr-chat, `tools/sync-layout.sh`, `~/.config/herdr-app`.

Prerequisites: HEAD `39d86f7` (`git rev-parse --short HEAD`, 2026-12-13); `git status --short` (2026-12-13) is empty, so every owned path is clean. Tools: node v24.14.1, bun 1.3.11, herdr-app 0.1.21, ripgrep 15.1.0, git 2.43.0, bash. Baselines (2026-12-13, at `39d86f7`): `cd dg-nav && node --test tests/*.test.mjs` 102 pass, 0 fail, 8.8 s (`node --test tests/` fails on node 24: "Cannot find module .../tests", so checks pass files); `dg-nav/tests/compose.test.mjs` alone 13 pass in 8.9 s; `cd dg-settings && node --test tests/*.test.mjs` 40 pass; `cd dg-spaces && bun test tests/` 39 pass; `herdr-app check` passes for dg-nav, dg-spaces, dg-settings; `layoutText(PRESETS[x])` equals each fixture and the shipped layout byte for byte (node one-liner, 2026-12-13). Open plans in `docs/tasks/` naming owned paths: plan-switcher-split (status draft, but its work landed in `a35bf99`; it created the `selector` option, marks, `hostsOf`, `hostParts`, `selectorElsewhere` and the rows this plan splits; it pins nothing about `server`/`profile`), plan-settings-restructure (landed in `50f62c2`; shortened the row text this plan replaces); the other open plans sharing an owned path (from `verify_plan.py --lint` L7, 2026-12-13) are all doc or older-code owners whose checks pin no picker behaviour and cite older line numbers: plan-exec-limit (dg-spaces RECIPE), plan-gallery-marketing, plan-layout-placement, plan-rail-git-tabs, plan-rail-layout-defaults, plan-rail-layout (dg-nav README), plan-panel-style, plan-rail-style (dg-nav RECIPE), plan-live-ports, plan-machine-chips, plan-machine-follow, plan-project-search, plan-settings-rework, plan-theme-choice, plan-visual-choice (dg-settings README), plan-session-hibernate (dg-settings RECIPE), plan-session-restore (the shipped layout), plan-spaces-picker (dg-spaces README). T3 locates its doc edits by text, so their wording elsewhere in those files does not block it.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 compose.js `server`/`profile` options, per-picker marks, `hostsOf`, legacy `selector` read, copy; `featuresOf`, `hostParts`; tests; regenerate shipped layout and fixtures | medium | mid | Modify `dg-nav/mods/dg-nav/compose.js`; Modify `dg-settings/mods/dg-settings/compose.js`; Modify `dg-nav/mods/dg-nav/nav.js`; Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-nav/tests/compose.test.mjs`; Modify `dg-nav/tests/nav.test.mjs`; Modify `dg-nav/tests/fixtures/*.json` (generated, expected unchanged); Modify `dg-workbench-layout/layouts/dg-workbench-layout.json` (generated, expected unchanged) | - | 1 | V1, V2, V3, V4, V5 |
| T2 Spaces: `pickerElsewhere(tree, kind)` replaces `selectorElsewhere`; header and profile row hide per picker; test | low | cheap | Modify `dg-spaces/mods/dg-spaces/machines.js`; Modify `dg-spaces/mods/dg-spaces/main.js`; Modify `dg-spaces/tests/machines.test.mjs` | - | 1 | V6, V7 |
| T3 Settings rows `st-layout-server` and `st-layout-profile`; READMEs and RECIPEs (verbatim Target text) | low | cheap | Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-nav/README.md`; Modify `dg-nav/RECIPE.md`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md`; Modify `dg-spaces/README.md`; Modify `dg-spaces/RECIPE.md` | T1, T2 | 2 | V8, V9 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-picker-split.md` | T1, T2, T3 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-picker-split.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: cd dg-nav && node --test tests/compose.test.mjs
V2: cd dg-nav && node --test tests/nav.test.mjs tests/servers.test.mjs tests/layout.test.mjs
V3: cd dg-settings && node --test tests/*.test.mjs
V4: bash tools/sync-layout.sh && git diff --exit-code -- dg-workbench-layout dg-nav/tests/fixtures
V5: herdr-app check dg-nav/mods/dg-nav && ! rg -n '\.selector\b' dg-nav/mods/dg-nav/nav.js dg-nav/mods/dg-nav/main.js
V6: cd dg-spaces && bun test tests/
V7: herdr-app check dg-spaces/mods/dg-spaces && ! rg -n 'selectorElsewhere' dg-spaces/mods dg-spaces/tests
V8: herdr-app check dg-settings/mods/dg-settings && rg -q 'st-layout-server' dg-settings/mods/dg-settings/main.js && rg -q 'st-layout-profile' dg-settings/mods/dg-settings/main.js && ! rg -q 'st-layout-selector|patch\("selector"\)' dg-settings/mods/dg-settings/main.js
V9: ! rg -n -e 'st-layout-selector' -e 'selectorElsewhere' -e 'Where the server and profile pickers sit' -e 'server buttons when the pickers do' -g '*.md' dg-nav dg-settings dg-spaces && rg -q 'Where the profile picker sits' dg-nav/README.md && rg -q 'st-layout-profile' dg-settings/RECIPE.md && rg -q 'pickerElsewhere' dg-spaces/RECIPE.md
```

## Decisions

1. **Two options replace `selector`.** `server: "top" | "foot" | "rail"` and `profile: "top" | "foot" | "rail"` (value list `SELECTORS` reused for both). Normalized placements are `{ nav, list, header, server, profile, buttons, leftStart, place }`; `selector` is never in the output.
2. **Presets keep their look:** each `selector: X` becomes `server: X, profile: X` (workbench top/top, rail top/top, chat rail/rail), keys in that order after `header`.
3. **Repair rules (`normalize`):** `both` = `pick(r.selector, SELECTORS, legacy && list === "chat" ? (legacy === "head" ? "top" : legacy) : d.server)` (the existing switcher `legacy`, unchanged); `server = pick(r.server, SELECTORS, both)`, `profile = pick(r.profile, SELECTORS, both)`. So an old `selector` (option or old Settings state) moves both, and a valid `server`/`profile` wins over it. Without an icon column (`nav` not `rail`/`railR`), each of `server`, `profile`, `buttons` that is `"rail"` becomes `"foot"`.
4. **Marks, per picker, only where they differ from the old reading** (the old reading is unchanged: an unmarked row holds the pickers in a Chat home only; the rail holds them in a Chat home when no row does). For a host and a picker `k`, `want` = that picker sits on this host (`top` = the head row in a Chat home, the Spaces list in a Spaces home; `foot` = the foot row; `rail` = the rail). A row needs a mark for `k` when `want !== chat`; the rail only when `want` is true in a Spaces home (as today, `compose.js:317`). On one host every needed mark has the value `!chat`, so: both pickers need it → `selector: !chat` (today's mark, byte-identical); one → `server: !chat` or `profile: !chat`. Prop order `part`, `buttons`, then `selector` or `server`/`profile`.
   - Head row exists when `chat && (server === "top" || profile === "top")`; props `{ part: "head", buttons: false }` plus the mark of the picker not on top.
   - Foot row exists when any of `buttons`, `server`, `profile` is `"foot"`; `buttons: false` when `buttons !== "foot"`; then the marks above.
   - Rail: `content.props` = `{ selector: true }`, `{ server: true }` or `{ profile: true }` in a Spaces home for the pickers on the rail; nothing otherwise.
   The presets carry no marks (V1 "marks only where they differ"), so fixtures and the shipped layout do not change (V4).
5. **`hostsOf(tree)`** returns `{ server, profile, buttons }`. For picker `k`: `v(n) = p(n)[k] ?? p(n).selector ?? chat`; host = `"head"` if head and `v(head)`, else `"foot"` if foot and `v(foot)`, else `"rail"` if rail and `v(rail)`, else `"list"`. `buttons` unchanged. `optionsOf` maps each of `server`/`profile`: `head`/`list` → `"top"`, else as is.
6. **dg-nav:** `featuresOf` returns `server`, `profile`, `buttons` (no `selector`; `featuresKey` picks them up, `nav.js:152`). `hostParts(f, at, many)`: `profile = f.profile === at`; `server = f.server === at && (f.home === "chat" || many)`; `settings`, `plus` unchanged. main.js drawing code needs no change (it already draws what `hostParts` says, `main.js:438-445`, `:472-483`); only its header comment.
7. **dg-spaces:** `pickerElsewhere(node, kind)` (pure, machines.js) replaces `selectorElsewhere`: true when a node has `content.mod === "dg-nav"` and `(content.props?.[kind] ?? content.props?.selector) === true`, searched through `children`. In `render`: `const tree = layout(); const serverAway = pickerElsewhere(tree, "server"); const profileAway = pickerElsewhere(tree, "profile");` header child: chips or dropdown when `picker && !serverAway`, else the "Spaces" label; `profile-switch` row when `!collapsed && !profileAway`. Pick channels unchanged.
8. **Settings rows (verbatim, T3).** Server first, then profile, in place of `st-layout-selector`.
9. **Regeneration.** T1 runs `bash tools/sync-layout.sh` and writes each fixture from `layoutText(PRESETS[x])` (they are equal today, 2026-12-13); a diff means the encoding is wrong: fix compose.js, never the generated files.
10. **Tiers.** T1 has judgment only in the mark rule, fixed here and checked exhaustively by V1 (round trip over every placement): `mid`/`medium`. T2 is three small edits with exact code: `cheap`/`low`. T3 is verbatim text plus one row edit: `cheap`/`low`.
11. **Chat close bug: no fix task.** The root cause was not found in this repository's code (Chat close investigation below); a fix without it would be a guess. It becomes its own plan after the person's answer (Open questions).

## Alternatives considered

- **Always writing `server` and `profile` marks (never `selector`):** simpler writer, but every installed layout with a mark today is rewritten differently for no visible change, and `selector` must still be read for old files. Rejected.
- **New blocks per picker spot:** new layout ids in dg-nav's contract (`dg-nav/RECIPE.md:102`), a second 36 px row when both share the foot, and preset churn. Rejected.
- **Keeping `selector` as an option next to the two:** three options for two pickers, with a precedence rule users never see. Rejected; it stays only as a legacy input.
- **Shipping a guarded dg-tabs or dg-session-restore change for the chats bug:** neither is shown to cause it (Context), so it would be a band-aid. Rejected.

## Non-goals

- No change to the compact buttons' look, the pills, the Machine switcher setting, the Settings/Add machine row, dg-herd, the pick channels or `LEGACY`.
- No fix for the chats bug in this plan.

## Risks

- The round trip grows from 165,888 to 497,664 placements (`compose.test.mjs:67` product × 3); the compose suite took 8.9 s at baseline (2026-12-13), so about 30 s [UNVERIFIED] V1's run time shows it, under the 600 s check timeout.
- dg-spaces reads `layout()` at render time; a Settings change hides or shows a pill on its next render. Manual M2 checks it.

## Rollback

`git revert` the plan's commits, or `git checkout 39d86f7 -- dg-nav dg-settings dg-spaces`. A layout written by the new Settings with a per-picker mark reads in an old dg-nav as "no mark" for that picker (old reading), so the window still works; pick a preset once to rewrite it.

## Context

- `dg-nav/mods/dg-nav/compose.js:37-47` presets; `:53-54` value lists; `:63-93` `normalize` (`:71` legacy switcher, `:73-77` selector and column rule); `:127-131` `row`; `:240-253` head and foot marks; `:317` rail mark; `:357-377` `hostsOf`; `:385-399` `optionsOf`.
- `dg-nav/mods/dg-nav/nav.js:104-135` `featuresOf`; `:138-145` `hostParts`; `:149` `rowActs` (unchanged); `:152` `featuresKey`.
- `dg-nav/mods/dg-nav/main.js:382-408` `profileButton`; `:323` `serverButton`; `:436-445` row; `:472-483` rail bottom. `dg-nav/mods/dg-nav/servers.js:27` `lettersOf`, `:80-84` `profileLetters` (the `PE`/`SE` letters).
- `dg-spaces/mods/dg-spaces/machines.js:36-41` `selectorElsewhere`; `dg-spaces/mods/dg-spaces/main.js:1758-1759`, `:1855`, `:1859`; `dg-spaces/tests/machines.test.mjs:72-83`.
- `dg-settings/mods/dg-settings/main.js:1251` `patch`, `:1260-1261` the rows; `dg-settings/tests/compose-copy.test.mjs` byte-copy guard.
- `tools/sync-layout.sh:9` shipped layout from `PRESETS.workbench`; fixtures have no writer (`compose.test.mjs:1-2`); commit `e3d6435` regenerated both by hand.
- `dg-nav/tests/compose.test.mjs:14-28` combinations, `:60-68` round trip, `:186-290` reads and marks; `dg-nav/tests/nav.test.mjs:644-712`, `:822-845`.
- Planner: strong tier; explorers 6, follow-ups 0, consultants none (a strong planner consults nobody).

### Chat close investigation

- The Chat/Spaces switch is Settings > Style > Layout > Home list (`dg-settings/mods/dg-settings/main.js:1258`): `applyLayout` rewrites the layout file and Herdr reloads it (`:1214-1225`). The two trees differ only in the side list mods: `dg-spaces` and `dg-agents` vs `dg-herd:list` (node one-liner over `compose`, 2026-12-13).
- Every automatic tab closer in the mods (`rg 'run\("(tab|pane|space)\.(close|...)'`, 2026-12-13): `dg-tabs/mods/dg-tabs/main.js:189-190` (closes a tab that a `file-view.slots` preview entry names when another tab becomes active), `dg-file-view/mods/dg-file-view/main.js:1687` (its own tab), `dg-tasks/mods/dg-tasks/editor.js:109` (its own tab). The rest are clicks or ctrl-w (`dg-nav/mods/dg-nav/main.js:276`). None runs on a layout switch.
- Hypotheses, each with what would confirm it:
  - H1 Herdr or herdr-chat on layout reload: chats opened by dg-herd are `chat` mod tabs (`dg-herd/mods/dg-herd/launch.js:47`); whether a reload re-creates or drops mod panes is outside this repo [UNVERIFIED]. Confirm: the tab vanishes from the tab bar right after the Home list change, for `chat` tabs only.
  - H2 dg-tabs preview close trusts `file-view.slots` without checking the tab still hosts a `dg-file-view` pane (`dg-tabs/main.js:190`); tab ids are random (`tb` + 32 hex, `~/.config/herdr-app/shared.json`, 2026-12-13), so it only hits a chat living in a former preview tab. Confirm: the closed chat shared a tab with a file preview.
  - H3 dg-session-restore hibernation is on (`~/.config/herdr-app/data/dg-session-restore/settings.json`, `hibernate.enabled: true`, 2026-12-13): it sends SIGTERM to idle Claude terminals unfocused for 30 min (`dg-session-restore/mods/dg-session-restore/main.js:189-262`); the pane keeps a shell. Confirm: a shell prompt where the agent was, and an entry in `hibernated.json`.
  - H4 hidden, not closed: in a Chat home dg-nav forces a profile (`dg-nav/mods/dg-nav/main.js:387-389`, no "all") and dg-herd lists only that profile's and machine's spaces (`dg-herd/mods/dg-herd/list.js:158-165`). Confirm: the tab is still in the tab bar.

## Task detail

### T1 Builder, nav reading, tests, regeneration

compose.js (edit here only, then `cp dg-nav/mods/dg-nav/compose.js dg-settings/mods/dg-settings/compose.js`):
1. Header comment `:8-11`: placements list `server: "top" | "foot" | "rail", profile: "top" | "foot" | "rail"`; one sentence that an old `selector` (both pickers) and an old `switcher` still read.
2. `PRESETS` per Decision 2.
3. `normalize` per Decision 3; return Decision 1's object.
4. `sideBar` (`:240-253`) per Decision 4: a helper `marks(want, chat)` taking `{ server, profile }` booleans returns `{}`, `{ selector: !chat }`, `{ server: !chat }` or `{ profile: !chat }`; head and foot rows merge it after `buttons`. Update the comment above.
5. `compose` rail (`:317`) per Decision 4, using the same helper with `chat = false` and only true wants.
6. `hostsOf` and its comment per Decision 5; `optionsOf` per Decision 5.

nav.js and main.js:
7. `featuresOf` per Decision 6 and its field comment (`:109-111`): `server` and `profile`, each `head`, `foot`, `rail` or `list`.
8. `hostParts` per Decision 6.
9. main.js header comment `:27-33`: say each picker is drawn by the host that holds it.

Tests (node:test, same style):
10. `compose.test.mjs`: combinations loop over `server` (3) × `profile` (3) in place of `selector`; round-trip count `4 * 2 * 2 * 3 * 3 * 2 * 2 * 2 * 27 * 4 * 4`. Replace every `selector: X` input with `server: X, profile: X` and every `.selector` assert with `.server` and `.profile` (same value); `hostsOf` deep-equals become `{ server, profile, buttons }`. Rename the switcher test "old switcher placements read" and make `at` return `${r.server}/${r.profile}/${r.buttons}` with the same cases (`top/top/rail` for `{ switcher: "rail" }` and so on); its last case becomes `{ switcher: "head", server: "rail", profile: "rail", buttons: "rail", nav: "rail" }` → `rail/rail/rail`.
11. New test "an old selector reads as both pickers": `normalize({ selector: "foot" })` → server and profile `foot`; `normalize({ selector: "foot", profile: "rail", nav: "rail" })` → `foot`/`rail`; `normalize({ list: "chat", selector: "rail", nav: "off" })` → `foot`/`foot`; an old marked tree: `compose({ ...PRESETS.workbench, server: "foot", profile: "foot", buttons: "foot" })` foot props deep-equal `{ part: "foot", selector: true }` and `hostsOf` gives `{ server: "foot", profile: "foot", buttons: "foot" }`.
12. Extend "marks only where they differ": the preset trees carry none of `buttons`, `selector`, `server`, `profile`; `{ ...PRESETS.workbench, server: "foot" }` foot props `{ part: "foot", buttons: false, server: true }`; `{ ...PRESETS.rail, profile: "rail" }` rail props `{ profile: true }`; `{ ...PRESETS.chat, server: "top" }` head props `{ part: "head", buttons: false, profile: false }`, no foot row, `optionsOf` server `top`, profile `rail`; `{ ...PRESETS.chat, profile: "foot" }` foot props `{ part: "foot", buttons: false, server: false }`, `hostsOf` server `rail`, profile `foot`.
13. `nav.test.mjs`: `:652` and `:705` inputs become `server: "top", profile: "top"`; `:706-708` assert `.server` and `.profile` (`head`, then `list`). In "hostParts": `spacesRail` = `{ ...PRESETS.rail, server: "rail", profile: "rail" }`; add: `{ ...PRESETS.rail, profile: "rail" }` at `"rail"` with `many` true → `{ settings: true, profile: true, server: false, plus: true }`; `{ ...PRESETS.chat, server: "foot", buttons: "rail" }` at `"foot"` → `{ settings: false, profile: false, server: true, plus: false }` and at `"rail"` → `{ settings: true, profile: true, server: false, plus: true }`. In "rowActs" the `selector: "top"` inputs become `server: "top", profile: "top"`.
14. Regenerate: `bash tools/sync-layout.sh`, then `node --input-type=module -e 'import { writeFileSync } from "node:fs"; const m = await import("./dg-nav/mods/dg-nav/compose.js"); for (const x of ["workbench", "rail", "chat"]) writeFileSync(`dg-nav/tests/fixtures/${x}.json`, m.layoutText(m.PRESETS[x]));'` from the repo root; `git diff -- dg-workbench-layout dg-nav/tests/fixtures` must be empty (Decision 9).

### T2 Spaces: per-picker hiding

1. machines.js: replace `selectorElsewhere` and its comment with:
   ```js
   // Whether the layout puts one picker (kind "server" or "profile") in a dg-nav block (the foot row or the
   // icon column): compose.js marks it with content.props[kind] === true, or selector === true for both.
   export const pickerElsewhere = (node, kind) =>
     Boolean(node && typeof node === "object" && (
       (node.content?.mod === "dg-nav" && (node.content?.props?.[kind] ?? node.content?.props?.selector) === true)
       || (Array.isArray(node.children) && node.children.some((c) => pickerElsewhere(c, kind)))));
   ```
2. main.js: import `pickerElsewhere` in place of `selectorElsewhere` (`:16`); `:1758-1759` per Decision 7 (comment: "A dg-nav block holds a picker (foot row or icon column): the header or the profile row leaves it out."); `:1855` `picker && !serverAway`; `:1859` `!collapsed && !profileAway`.
3. machines.test.mjs: rename the import and the test to "pickerElsewhere: a dg-nav block holding a picker"; keep the six cases with `"server"` as kind (same results); add: `foot({ part: "foot", selector: true })` is true for `"profile"` too; `foot({ part: "foot", server: true })` true for `"server"`, false for `"profile"`; `foot({ part: "foot", selector: true, profile: false })` false for `"profile"`, true for `"server"`.

### T3 Settings rows and docs (Target text)

1. `dg-settings/mods/dg-settings/main.js:1260`: replace the `st-layout-selector` row with these two lines (same indentation):
   ```js
   this.row(t, "Where the server picker sits", "Local or a server.", segmented(t, "st-layout-server", [{ value: "top", label: "Top of the side bar" }, { value: "foot", label: "Foot of the side bar" }, { value: "rail", label: "Bottom of the icon column" }], cur.server, patch("server"))),
   this.row(t, "Where the profile picker sits", "Personal or Work.", segmented(t, "st-layout-profile", [{ value: "top", label: "Top of the side bar" }, { value: "foot", label: "Foot of the side bar" }, { value: "rail", label: "Bottom of the icon column" }], cur.profile, patch("profile"))),
   ```
2. `dg-nav/README.md:101`: replace the paragraph with: "The home side bar can end with a 36 px footer block `sidebar-foot` (`dg-nav` with `content.props.part: "foot"`). Three rows of Settings > Style > Layout fill it: **Where the server picker sits** and **Where the profile picker sits** (each Top of the side bar, Foot of the side bar or Bottom of the icon column) and **Where Settings and Add machine sit** (Foot of the side bar, Bottom of the icon column). Any of them can share a spot. Bottom of the icon column needs the rail (left or right edge); without it the choice falls back to the foot. In a Spaces home, Top keeps that picker in the Spaces list (the machine chips or dropdown in its header, the profile pills under it); at the foot or in the column dg-nav draws a compact button instead (the profile's letters, the server's letters; the server button only with a machine besides this computer), Spaces hides that picker, and each pick is handed to Spaces (`space-folders.machinePick`, `space-folders.profilePick`). In a Chat home, Top is a `sidebar-head` block above the list. Where the server button sits next to Settings, Add machine is in its popup instead of a + button."
3. `dg-nav/README.md:118`: replace `(where the pickers sit, after the profile button; next to Settings it replaces Add machine)` with `(where the server picker sits, after the profile button when both share a spot; next to Settings it replaces Add machine)`.
4. `dg-nav/RECIPE.md:13`: replace `the profile and server buttons when the pickers do` with `the profile button when the profile picker sits there, the server button when the server picker does`.
5. `dg-nav/RECIPE.md:55`: replace `` `selector` and `buttons` (from `hostsOf` in compose.js: which host draws the server and profile pickers, `head`, `foot`, `rail` or `list` for the Spaces list's own pills, and which draws `` with `` `server`, `profile` and `buttons` (from `hostsOf` in compose.js: which host draws the server picker and which the profile picker, each `head`, `foot`, `rail` or `list` for the Spaces list's own chips or pills, and which draws ``.
6. `dg-nav/RECIPE.md:57`: replace the sentence starting `compose.js writes a mark only where the choice differs:` up to `so the presets' trees did not change.` with: "compose.js writes a mark only where the choice differs: `buttons: false` on a row without the buttons; for the pickers, `true` on a row or the rail holding one in a Spaces home and `false` on a Chat row without one, written as `selector` when both pickers need it and as `server` or `profile` when one does (a per-picker prop wins over `selector` when read); so the presets' trees did not change." In the same paragraph replace `` `server` only in a Chat home or with `many` `` with `` `profile` where the profile picker sits, `server` where the server picker sits, only in a Chat home or with `many` ``.
7. `dg-nav/RECIPE.md:70`: replace `after the profile button wherever the pickers sit` with `wherever the server picker sits, after the profile button when both share a spot`.
8. `dg-nav/RECIPE.md:102`: replace `` the `selector` and `buttons` props `` with `` the `selector`, `server`, `profile` and `buttons` props ``.
9. `dg-settings/README.md:51`: replace `where the server and profile pickers sit (top or foot of the side bar, bottom of the icon column),` with `where the server picker sits and where the profile picker sits (each top or foot of the side bar, bottom of the icon column),`.
10. `dg-settings/RECIPE.md:17`: replace `the pickers row (`st-layout-selector`: top, foot, rail)` with `the server picker row (`st-layout-server`: top, foot, rail), the profile picker row (`st-layout-profile`: top, foot, rail)`, and `(an old layout's `switcher` reads as the two, `normalize`)` with `(an old layout's `switcher` or `selector` reads as these, `normalize`)`.
11. `dg-spaces/README.md:61`: replace the last sentence `With the server and profile pickers set to the foot or the icon column, the header shows "Spaces", the profile pills are hidden, and dg-nav's compact buttons pick instead; Spaces still applies each pick.` with `With the server picker set to the foot or the icon column, the header shows "Spaces" in place of the chips or dropdown; with the profile picker there, the profile pills are hidden; dg-nav's compact buttons pick instead, and Spaces still applies each pick.`
12. `dg-spaces/RECIPE.md:13`: replace the text before `the machine filter still applies.` with: "- **Pickers elsewhere:** `pickerElsewhere(layout(), kind)` (machines.js, `kind` = `server` or `profile`) is true when a `dg-nav` block in the layout has `content.props[kind]: true`, or no `kind` prop and `content.props.selector: true`. With the server picker elsewhere the header shows "Spaces" in place of the chips or dropdown; with the profile picker elsewhere the `profile-switch` row is not drawn; " (the rest of the line stays).

## Tests

- T1: compose tests (presets equal fixtures and read back with the new keys; every placement round-trips; old switcher and old selector inputs and trees read; marks only where they differ, per picker) and nav tests (features per placement; `hostParts` per picker incl. a Spaces home with one picker on the rail). Edge cases: a Chat home with one picker on top (head row with a `false` mark), no icon column (each `rail` falls back to `foot`).
- T2: `pickerElsewhere` cases in T2.3 (edge: a per-picker `false` beside `selector: true`, a non-dg-nav block, null, deep nesting).
- T3: n/a: a row edit and text; V8 and V9 check the ids and wording.

## Manual steps

Validated by build/tests only, NOT tested live, until these are done (the mods under `~/.config/herdr-app/mods` link to this repo; restart Herdr):
- M1 Presets: pick Workbench, Rail, Chat in Settings > Style > Layout; each looks as before and both picker rows show the same value.
- M2 Spaces home: server picker to Foot, profile picker Top: the foot row shows the server letters (with a second machine), the Spaces header shows "Spaces", the profile pills stay. Swap them: profile letters at the foot, chips back in the header, pills gone. Both to Bottom of the icon column: both buttons at the column's bottom.
- M3 Picks: from the foot or column buttons, pick a server and cycle a profile: the Spaces list follows.
- M4 Chat home: server Top, profile Bottom of the icon column: a head row with the server button, the profile button at the column's bottom.
- M5 No icons (icons in the tab bar or none): the column choices fall back to the foot.

## Todo

- [x] T1 builder, reading, tests, regeneration (V1, V2, V3, V4, V5)
- [x] T2 Spaces hides each picker on its own (V6, V7)
- [x] T3 Settings rows and docs (V8, V9)
- [ ] M1-M5 live checks done by the person

## As built at close

(empty until close)

## Baseline
```text
39d86f7bf8b582256af6676e49acbc4776a1b7e4
?? docs/mockups/usage-all-agents.html
?? docs/tasks/plan-picker-split.md
```

## As built

No deviations; no escalations. T1 loop indent in compose.test.mjs is non-standard (kept to preserve nested lines).
Planner: strong/high, 201680 tokens, explorers 6, follow-ups 0, consult 0, plan-review skipped.
