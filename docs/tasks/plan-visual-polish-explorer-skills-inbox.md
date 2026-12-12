# Plan: every panel gets the Tasks look (UI sweep, wave 1)

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, V16, V17, V18, V19, V20, V21, V22, V23, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

Explorer, Skills, Inbox, PRs and the Tasks form match the Tasks list: header tile, segmented switch, cards, tinted chips, labelled icon buttons, empty states. Clicks behave as today, except Explorer discard: its first click is ignored while a git command runs or the list loads.

## Approach

All 19 mods were ranked by gap (spec table); the five worst get one task each, the rest wait for wave 2.

- One helper file copied into four mods, a test keeps copies identical (inline helpers drifted).
- The Tasks form keeps Tasks' own helpers; Tasks was restyled on 2026-12-11.
- Explorer's mode switch gets a second header row (368 px).
- Row actions become icon buttons; buttons whose words matter stay text.
- Untouched: Files tree, PR detail (both pinned elsewhere).

## Steps

- T1 Shared look file, four identical copies, copy test
- T2 Explorer: header, modes, branch bar, lists, History, Search, empties
- T3 Skills: header, tabs, filters, cards, maintenance, empty states
- T4 Inbox: frame, header, sources, cards, icon actions, empties
- T5 Tasks form: kind switch, section cards, step cards, icon buttons
- T6 PRs list: header, tabs, filters, cards, empty states

## Tests

- V1 Look copies identical, all helpers exported.
- V2 Explorer tests, check pass.
- V3 Search wired.
- V4 Explorer new look.
- V5 History, Search new look.
- V6 Explorer handlers kept.
- V7 Skills tests, check pass.
- V8 Skills follows machine.
- V9 Skills new look.
- V10 Skills handlers kept.
- V11 Inbox tests, check pass.
- V12 Inbox follows machine.
- V13 Inbox new look.
- V14 Inbox handlers kept.
- V15 Tasks tests, check pass.
- V16 Tasks follows machine.
- V17 Tasks list look kept.
- V18 Form look new, detail kept.
- V19 Form, detail handlers kept.
- V20 PRs tests, check pass.
- V21 PRs machine code, detail pin kept.
- V22 PRs new look.
- V23 PRs handlers kept.
- Manual: each panel at 368 px, dark and light theme.
- Manual: hover, every action, every empty state.

## Risks

- Explorer's list loses about 38 px [UNVERIFIED: Manual step 1].
- Row actions are icon-only until hovered.
- The Orca plan also edits Inbox and PRs; the later one merges by hand.

## Open questions

- Gate: Which panels, and one shared helper file? Recommended: all five, shared. Else a subset (drop rows) or inline helpers (no T1).
- Wave 2 (Settings, Spaces picker, popups, tab labels)? Default: follow-up plan.
- Branch bar in History too? Default: no, it adds Fetch, Pull and Push there.
- Restyle the Files tree? Default: no.
- Move the Tasks list and detail onto the shared file? Default: later, own plan.
- Drop the unused `look.js` options (`button` icon/tip, `pill` tip, `segmented` option tip, `meta` icon)? Default: no (dropping re-edits about 25 call sites [UNVERIFIED: not counted]).

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`, symlinked into `~/.config/herdr-app/mods/`, which loads files only from its own folder; Explorer = the `dg-changes` mod (panel button "Explorer", `dg-tabs/mods/dg-tabs/main.js:468`), modes Files / Changes / History / Search; Skills = the `dg-skills` mod (root id `loadout`); Inbox = `dg-inbox`; PRs = `dg-prs` (list in `main.js`, detail in `detail-view.js`); Tasks = `dg-tasks`; Tasks form = `renderForm` and `renderStep` in `dg-tasks/mods/dg-tasks/main.js`, the new/edit task screen; Tasks look = the list restyle of commit `8799112` (card rows, tinted tiles, segmented filter, Run pill, quiet icon buttons, meta chips) plus the detail restyle of `7209160`; wave 1 = this plan, wave 2 = the follow-up of the Gate's second question; look.js = the new shared helper file, one byte-identical copy per panel mod, source copy in `dg-changes`; helper names `WC`, `tint`, `tile`, `header`, `iconButton`, `segmented`, `pill`, `meta`, `tag`, `statusLetter`, `caption`, `emptyState`, `button`, `cardRow`, `field` = its exports (full text in Task detail T1); `WC` = the prefix `mods/workspace-chrome/`, icons (lucide) of Herdr's built-in workspace-chrome mod in `~/.config/herdr-app/mods/workspace-chrome/`; `tint(color, alpha)` = a theme hex colour plus a 2-digit alpha suffix; theme colours `accent`, `ansi1` (red), `ansi2` (green), `blocked`/`working` (yellow), `dim`, `muted`, `foreground`, `background`, `chrome`, `raised`, `surface`, `selected`, `hover`, `border`, `input`, `solid`, `solid_foreground` = fields of `theme()`; gpui-kit / gpui-base = Herdr's UI toolkit imports (`div`, `svg`, `h_flex`, `v_flex`, `.tooltip(text)`, typed in each mod's `gpui-kit.d.ts`); `herdr-app check <dir>` = Herdr's mod validator; RECIPE = a mod's `RECIPE.md`, the description its look and behaviour are rebuilt from; upstream = `stefanoginella/herdr-powertools` (Apache-2.0), read from a read-only clone in the session scratchpad, never run; Quick Actions = upstream package `packages/quick-actions` (`ui.js` holds its shared helpers); machine = the computer a space is connected to (`this.on` / `context.on`), "This computer" when local; plan-powertools-learnings, plan-machine-follow, plan-orca-top5, plan-tasks-detail-look, plan-git-diff, plan-unify-files-changes = other plans in `docs/tasks/`; `kindIcon(r, t, colorOverride, size = 14, small = false)` = method of Tasks (`dg-tasks/mods/dg-tasks/main.js:757`) returning the icon of a task kind (a 28 px tinted tile, or the bare icon when `small`); Tasks `iconButton(id, iconPath, tip, onClick, color)` = method at `dg-tasks/mods/dg-tasks/main.js:628`, a 24 px quiet button drawing an svg, or a text glyph when `iconPath` does not end in `.svg` (added by T5 step 6; not the look.js function of the same name); `needsYouCount(items, profile = null)` = function in `dg-inbox/mods/dg-inbox/items.js:137`, the number of rows that need the user; `rank(items, { filter, showSeen, profile })` = function in `dg-inbox/mods/dg-inbox/items.js:128`, the visible Inbox rows in order; `folderName(path)` = function in `dg-changes/mods/dg-changes/files-model.js:79`, the last segment of a folder path ("" when missing); `this.meta(iconPath, text)` = method of Tasks (`dg-tasks/mods/dg-tasks/main.js:655`), the small framed chip; `machine-io.js` = the helper copied into several mods that runs commands and reads files on the machine a space is connected to (plan-machine-follow); "keep machine-io" means leave its import and RECIPE lines as they are.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/powertools-learnings` (exists; the session reuses it, no new branch). Looks only.

- Create `look.js` in `dg-changes`, `dg-skills`, `dg-inbox`, `dg-prs` (identical) and `dg-changes/tests/look-copies.test.js`. Behaviour change: no.
- `dg-changes/mods/dg-changes/main.js:1-13` (import), `:1040-1528` (render: `syncBtn`, `actBtn`, `branchBar`, `sections`, `commitBox`, `repoBlock`, `chip`, `historyPane`, header, empty states, note). Behaviour change: yes (one nuance, D6).
- `dg-changes/mods/dg-changes/history-view.js:27-30` (import), `:139-187` (rows), `:193-194` (empty). Behaviour change: no.
- `dg-changes/mods/dg-changes/search-view.js:24-27` (import), `:65-91` (rows, toggles), `:142-155` (field, empty). Behaviour change: no.
- `dg-skills/mods/dg-skills/main.js:5-11` (import), `:377-735` (every render method). Behaviour change: no.
- `dg-inbox/mods/dg-inbox/main.js:9-15` (import), `:465-595` (`render`). Behaviour change: no. Create `dg-inbox/mods/dg-inbox/eye.svg`, `eye-off.svg` (copies of the `dg-changes` ones).
- `dg-tasks/mods/dg-tasks/main.js:1026-1130` (`renderStep`, `renderForm`), `:632` (the child of `iconButton` also draws a text glyph), plus `segmented` (`:646-652`, looks only: no border or weight change on the selected option), plus two new methods `formCard`, `fieldFrame` placed after `switch_` (`:719-723`). Behaviour change: no.
- `dg-prs/mods/dg-prs/main.js:1-8` (import), `:138-215` (`renderPrCard`), `:276-526` (list render: `iconBtn`, `filterChip`, header, filters, search, error banner, empty states, captions). Behaviour change: no.
- RECIPE "What you see" sections: `dg-changes/RECIPE.md:7-20`, `dg-skills/RECIPE.md:11-36`, `dg-inbox/RECIPE.md:7-17`, `dg-tasks/RECIPE.md:7-27` (form paragraph only), `dg-prs/RECIPE.md:7-23`, plus one "Shared look" line in the "Built from" of the four look.js mods. Behaviour change: no (docs).
- Not touched: `dg-changes/mods/dg-changes/files-tree.js`, `dg-files`, `dg-prs/mods/dg-prs/detail-view.js`, the Tasks list, detail, header and `render` (`dg-tasks/mods/dg-tasks/main.js:599-1025`, except `segmented` `:646-652`, the `iconButton` child `:632` and the new methods `formCard`, `fieldFrame`, all T5), every `machine-io.js`, every non-render file, every existing test, README files, preview images, every wave-2 mod, `docs/tasks/plan-session-hibernate.spec.md`.

Prerequisites: HEAD `10763da` (`git rev-parse --short HEAD`, 2026-12-11; `7209160` restyled only `dg-tasks` list/detail, `10763da` only `dg-file-view`). `git status --short` is empty for every owned path; the only other dirty files are `docs/tasks/plan-session-hibernate.spec.md` (modified) and `docs/tasks/archive/2026-12-remote-media-preview.md` (untracked), neither owned. Tools on PATH: `bun`, `herdr-app`, `rg`, `cmp`, `git`, `bash`. Baseline 2026-12-11 (run by the planner): `bun test dg-changes/tests dg-skills/tests dg-inbox/tests` 163 pass, 0 fail, 14 files; `bun test dg-tasks/tests dg-prs/tests` 0 fail, 25 tests, 4 files; `herdr-app check` passed for all five mods; V3, V8, V12, V16, V17, V21 and every handler check (V6, V10, V14, V19, V23) pass on 2026-12-11. Open plans naming an owned path: (1) `plan-powertools-learnings` (checks pass, open for live Manual steps): owns `dg-changes/mods/dg-changes/main.js`, `search-view.js`, `dg-changes/RECIPE.md` and `dg-tasks/mods/dg-tasks/main.js`, `dg-tasks/RECIPE.md` (implemented in `8799112`); its check 6 is V3 verbatim, its check 5 is V2, its check 1 is V15, its check 2 is V17. (2) `plan-tasks-detail-look` (checks pass, not archived): owns `dg-tasks/mods/dg-tasks/main.js` and `dg-tasks/RECIPE.md` (implemented in `7209160`); its checks 2, 4, 5 pin the list and detail (V17, V18's second half, V19's second half, verbatim). (3) `plan-machine-follow` (checks pass, not closed): T6/T7 own the Inbox and Skills `main.js` and RECIPEs, T1-T3 the PRs files; its checks 15-21 and 1, 7, 8, 9, 25 are copied as V7, V8, V11, V12, V16, V20, V21. Its check 2 (`cmp` of `machine-io.js` copies) is untouched. (4) `plan-orca-top5` (legacy, not implemented, branch `feat/orca-top5`): T4 and T11 edit `dg-inbox/mods/dg-inbox/main.js` and `RECIPE.md`; item 4 edits `dg-prs` ("Agent ▾" send-to-agent); textual conflict only (Risks). (5) `plan-git-diff`, `plan-unify-files-changes` (legacy, other branches): their `git diff main -- dg-changes` checks are already stale on this branch since `8799112`.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Shared look.js: write the dg-changes copy and the copy test verbatim, copy it to dg-skills, dg-inbox, dg-prs | low | cheap | Create `dg-changes/mods/dg-changes/look.js`; Create `dg-skills/mods/dg-skills/look.js`; Create `dg-inbox/mods/dg-inbox/look.js`; Create `dg-prs/mods/dg-prs/look.js`; Create `dg-changes/tests/look-copies.test.js` | - | 1 | V1 |
| T2 Explorer restyle: header, segmented modes, branch bar, sections, rows, commit box, repo blocks, History and Search views, empty states, RECIPE | medium | mid | Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/mods/dg-changes/history-view.js`; Modify `dg-changes/mods/dg-changes/search-view.js`; Modify `dg-changes/RECIPE.md` | T1 | 2 | V1, V2, V3, V4, V5, V6 |
| T3 Skills restyle: header, segmented tabs, field, pills, cards, maintenance, archived, plugins, connectors, empty states, RECIPE | medium | mid | Modify `dg-skills/mods/dg-skills/main.js`; Modify `dg-skills/RECIPE.md` | T1 | 2 | V1, V7, V8, V9, V10 |
| T4 Inbox restyle: frame, header, segmented sources, captions, cards, icon actions, ask cards, empty state, eye icons, RECIPE | medium | mid | Modify `dg-inbox/mods/dg-inbox/main.js`; Create `dg-inbox/mods/dg-inbox/eye.svg`; Create `dg-inbox/mods/dg-inbox/eye-off.svg`; Modify `dg-inbox/RECIPE.md` | T1 | 2 | V1, V11, V12, V13, V14 |
| T5 Tasks form restyle: title tile, segmented kind and when, section cards, field frames, step cards with icon buttons, footer, RECIPE | medium | mid | Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-tasks/RECIPE.md` | - | 2 | V15, V16, V17, V18, V19 |
| T6 PRs list restyle: header, segmented tabs, repo pills, field, cards, tags, captions, empty states, RECIPE | medium | mid | Modify `dg-prs/mods/dg-prs/main.js`; Modify `dg-prs/RECIPE.md` | T1 | 2 | V1, V20, V21, V22, V23 |
| T7 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-visual-polish-explorer-skills-inbox.md` | T1, T2, T3, T4, T5, T6 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-visual-polish-explorer-skills-inbox.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-changes/tests/look-copies.test.js
V2: bun test dg-changes/tests && herdr-app check dg-changes/mods/dg-changes 2>&1 | grep -q 'check passed'
V3: rg -q '"search"' dg-changes/mods/dg-changes/files-model.js && rg -q 'export function takeAsk' dg-changes/mods/dg-changes/files-model.js && rg -q 'changes-mode-search' dg-changes/mods/dg-changes/main.js && rg -q 'dg-changes\.ask' dg-changes/mods/dg-changes/main.js && rg -q 'from "\./search-view\.js"' dg-changes/mods/dg-changes/main.js && rg -q 'jump = \{' dg-changes/mods/dg-changes/main.js && ! rg -q 'closeOverlay' dg-changes/mods/dg-changes/search-view.js && rg -q 'Files \| Changes \| History \| Search' dg-changes/RECIPE.md
V4: rg -q 'from "\./look\.js"' dg-changes/mods/dg-changes/main.js && rg -q 'header\(t, \{' dg-changes/mods/dg-changes/main.js && rg -q 'title: "Explorer"' dg-changes/mods/dg-changes/main.js && rg -q 'segmented\(t, "changes-mode"' dg-changes/mods/dg-changes/main.js && rg -q 'id: "changes-mode-files"' dg-changes/mods/dg-changes/main.js && rg -q 'caption\(t, ' dg-changes/mods/dg-changes/main.js && rg -q 'statusLetter\(t, ' dg-changes/mods/dg-changes/main.js && rg -q 'emptyState\(t, \{' dg-changes/mods/dg-changes/main.js && rg -q 'pill\(t, `history-repo-' dg-changes/mods/dg-changes/main.js && ! rg -q 'const (chip|syncBtn|actBtn) = ' dg-changes/mods/dg-changes/main.js && ! rg -q '\.child\("✕"\)' dg-changes/mods/dg-changes/main.js
V5: rg -q 'from "\./look\.js"' dg-changes/mods/dg-changes/history-view.js && rg -q 'statusLetter\(t, ' dg-changes/mods/dg-changes/history-view.js && rg -q 'emptyState\(t, \{' dg-changes/mods/dg-changes/history-view.js && rg -q 'from "\./look\.js"' dg-changes/mods/dg-changes/search-view.js && rg -q 'field\(t, ' dg-changes/mods/dg-changes/search-view.js && rg -q 'emptyState\(t, \{' dg-changes/mods/dg-changes/search-view.js && rg -q 'Match case \(Alt\+C\)' dg-changes/mods/dg-changes/search-view.js && rg -q 'look\.js' dg-changes/RECIPE.md
V6: rg -q 'this\.syncGit\(r, "fetch", cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.syncGit\(r, "pull", cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.syncGit\(r, "push", cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.syncGit\(r, action, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.stage\(r, f\.path, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.stage\(r, null, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.unstage\(r, f\.path, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.unstage\(r, null, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.discard\(r, f, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.discard\(r, null, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.commit\(r, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.openBranchMenu\(r, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.toggleShowIgnored\(cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.pickHistoryRepo\(r\.root, cx\)' dg-changes/mods/dg-changes/main.js
V7: herdr-app check dg-skills/mods/dg-skills 2>&1 | grep -q 'check passed' && bun test dg-skills/tests/scan.test.mjs dg-skills/tests/toggles.test.mjs dg-skills/tests/usage.test.mjs
V8: ! rg -q 'if \(location\(\)\.on\) return|this\.local\b' dg-skills/mods/dg-skills/main.js && rg -q 'from "./machine-io.js"' dg-skills/mods/dg-skills/main.js && rg -q 'machine-io' dg-skills/RECIPE.md
V9: rg -q 'from "\./look\.js"' dg-skills/mods/dg-skills/main.js && rg -q 'header\(t, \{' dg-skills/mods/dg-skills/main.js && rg -q 'segmented\(t, "lo-tab"' dg-skills/mods/dg-skills/main.js && rg -q 'field\(t, ' dg-skills/mods/dg-skills/main.js && rg -q 'pill\(t, `lo-scope-' dg-skills/mods/dg-skills/main.js && rg -q 'cardRow\(t, ' dg-skills/mods/dg-skills/main.js && rg -q 'emptyState\(t, \{' dg-skills/mods/dg-skills/main.js && rg -q 'iconButton\(t, "lo-refresh"' dg-skills/mods/dg-skills/main.js && ! rg -q 'border_b\(2\)' dg-skills/mods/dg-skills/main.js && ! rg -q '"ⓘ"' dg-skills/mods/dg-skills/main.js && ! rg -q '  chip\(t, id, label' dg-skills/mods/dg-skills/main.js && rg -q 'look\.js' dg-skills/RECIPE.md
V10: rg -q 'this\.pinToggle\(entry, cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.archive\(entry, cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.restore\(r, cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.toggleEvent\(\{ type: "confirm" \}, cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.consolidate\(cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.setAutoArchive\(!view\.autoArchive, cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.refreshMaint\(cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.refresh\(cx, true, true\)' dg-skills/mods/dg-skills/main.js && rg -q 'this\.copy\(paths\[0\], id, cx\)' dg-skills/mods/dg-skills/main.js && rg -q 'openSkill\(\)' dg-skills/mods/dg-skills/main.js
V11: herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && bun test dg-inbox/tests/machine.test.mjs dg-inbox/tests/inbox.test.mjs dg-inbox/tests/skills.test.mjs
V12: rg -q 'tasksOn\(' dg-inbox/mods/dg-inbox/main.js && rg -q 'runs = \[\], notifs = \[\] \}' dg-inbox/mods/dg-inbox/items.js && rg -q 'machine-io' dg-inbox/RECIPE.md
V13: rg -q 'from "\./look\.js"' dg-inbox/mods/dg-inbox/main.js && rg -q 'header\(t, \{' dg-inbox/mods/dg-inbox/main.js && rg -q 'title: "Inbox"' dg-inbox/mods/dg-inbox/main.js && rg -q 'segmented\(t, "f"' dg-inbox/mods/dg-inbox/main.js && rg -q 'cardRow\(t, ' dg-inbox/mods/dg-inbox/main.js && rg -q 'caption\(t, ' dg-inbox/mods/dg-inbox/main.js && rg -q 'emptyState\(t, \{' dg-inbox/mods/dg-inbox/main.js && rg -q 'mods/dg-inbox/eye\.svg' dg-inbox/mods/dg-inbox/main.js && rg -q 'mods/dg-inbox/eye-off\.svg' dg-inbox/mods/dg-inbox/main.js && rg -q 'rounded\(10\)' dg-inbox/mods/dg-inbox/main.js && ! rg -q '\.w\(64\)' dg-inbox/mods/dg-inbox/main.js && cmp dg-inbox/mods/dg-inbox/eye.svg dg-changes/mods/dg-changes/eye.svg && cmp dg-inbox/mods/dg-inbox/eye-off.svg dg-changes/mods/dg-changes/eye-off.svg && rg -q 'look\.js' dg-inbox/RECIPE.md
V14: rg -q 'this\.answer\(c, \{ option: o\.n \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, \{ checked: c\.picks \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, \{ nav: "back" \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, c\.lastAnswer, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.dismiss\(i, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.markSeen\(i, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.markAllSeen\(unseen, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'run\("agent\.focus", \{ terminal: c\.address \}\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.open\(i\)' dg-inbox/mods/dg-inbox/main.js
V15: herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && bun test dg-tasks/tests
V16: ! rg -q 'on this computer only|this\.on \? \[\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q '!this\.on\b' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'tasksOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'writeOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'machine-io' dg-tasks/RECIPE.md
V17: test -f dg-tasks/mods/dg-tasks/play.svg && rg -q 'mods/dg-tasks/play\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'iconButton\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'segmented\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'KIND_ICON' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'child\(KIND_GLYPH\[r\.kind\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'child\(KIND_GLYPH\.script\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'Glyphs: `▸` script' dg-tasks/RECIPE.md
V18: rg -q '  formCard\(id' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '  fieldFrame\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'border_color\(v === value \? t\.input : t\.background\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -U -q 'segmented\(id, options, value, pick\) \{\n(?:.*\n){0,6}?.*font_semibold' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'iconPath\.endsWith\("\.svg"\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.segmented\("kind"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.segmented\("when"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.iconButton\(`rm-\$\{e\.id\}`' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'this\.button\(`(up|down|rm)-' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'Form view' dg-tasks/RECIPE.md && test -f dg-tasks/mods/dg-tasks/trash.svg && test -f dg-tasks/mods/dg-tasks/pause.svg && rg -q 'mods/dg-tasks/trash\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'mods/dg-tasks/pause\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'chevron-left\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'chevron-down\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'square-pen\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '\.tooltip\(tip\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'runPill\("d-run"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'd-run-more' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'runPill\(`retry-' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'label = "Run"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'settings\(\)\.font_family' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'statusText\(r\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.section\("HISTORY"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'this\.button\("(back|d-run|d-run-more|d-sched|d-pause|d-pin|d-edit|d-del)"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'this\.button\(`retry-' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'KIND_GLYPH\[ref\.kind\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'no tooltip API' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js
V19: rg -q 'this\.save\(cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.pickModel\(f, v, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.pickEffort\(f, v, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.pickScript\(f, sc, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'f\.steps\.splice\(i, 1\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.preview\(cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.remove\(r, deleting, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.runRow\(r, cx, true\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.runMenu = this\.runMenu === r\.id \? null : r\.id' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'id\("d-run-tab"\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.retryFrom\(r, h\.run, failedStep, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.togglePause\(r, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.open\(h\.run, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'status !== "running"\)\.slice\(0, 30\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '"d-del"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'Confirm delete' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'terminal, not in History' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js
V20: herdr-app check dg-prs/mods/dg-prs 2>&1 | grep -q 'check passed' && bun test dg-prs/tests/machine-io.test.mjs dg-prs/tests/space-match.test.mjs
V21: ! rg -qi 'remoteOnlyProf|accounts are set on this computer' dg-prs/mods/dg-prs/main.js && rg -q 'helperError' dg-prs/mods/dg-prs/main.js && rg -q 'forgeFor\(' dg-prs/mods/dg-prs/main.js && rg -q 'pythonRunner\(' dg-prs/mods/dg-prs/main.js && rg -q 'machine-io' dg-prs/RECIPE.md && git diff --quiet b3f4df6 -- dg-prs/mods/dg-prs/forge-helper.py dg-prs/mods/dg-prs/detail-view.js
V22: rg -q 'from "\./look\.js"' dg-prs/mods/dg-prs/main.js && rg -q 'header\(t, \{' dg-prs/mods/dg-prs/main.js && rg -q 'title: "PRs"' dg-prs/mods/dg-prs/main.js && rg -q 'segmented\(t, "prs-tab"' dg-prs/mods/dg-prs/main.js && rg -q 'id: "prs-tab-rev"' dg-prs/mods/dg-prs/main.js && rg -q 'pill\(t, `prs-repo-' dg-prs/mods/dg-prs/main.js && rg -q 'field\(t, ' dg-prs/mods/dg-prs/main.js && rg -q 'cardRow\(t, `pr-row-' dg-prs/mods/dg-prs/main.js && rg -q 'tag\(t, ' dg-prs/mods/dg-prs/main.js && rg -q 'caption\(t, ' dg-prs/mods/dg-prs/main.js && rg -q 'emptyState\(t, \{' dg-prs/mods/dg-prs/main.js && ! rg -q 'const (iconBtn|filterChip) = ' dg-prs/mods/dg-prs/main.js && rg -q 'look\.js' dg-prs/RECIPE.md
V23: rg -q 'this\.openProfilesModal\(activeProf\)' dg-prs/mods/dg-prs/main.js && rg -q 'setShared\("forge\.refreshReq", Date\.now\(\)\)' dg-prs/mods/dg-prs/main.js && rg -q 'this\.renderPrCard\(pr, t, !effectiveProf, true, cx\)' dg-prs/mods/dg-prs/main.js && rg -q 'this\.renderPrCard\(pr, t, !effectiveProf, false, cx\)' dg-prs/mods/dg-prs/main.js && rg -q 'this\.loadDetail\(pr, cx\)' dg-prs/mods/dg-prs/main.js && rg -q 'this\.searchInput' dg-prs/mods/dg-prs/main.js
```

The session runs checks with `bash -c` from the repo root. Copies of earlier checks: V2 = plan-powertools-learnings 5; V3 = plan-powertools-learnings 6 (verbatim); V7 = plan-machine-follow 19 + 20 (joined, with the `grep -q 'check passed'` V2 uses); V8 = plan-machine-follow 21; V11 = plan-machine-follow 16 + 17; V12 = plan-machine-follow 18; V15 = plan-tasks-detail-look 1; V16 = plan-machine-follow 15; V17 = plan-tasks-detail-look 2; V18's part after `test -f dg-tasks/mods/dg-tasks/trash.svg` = plan-tasks-detail-look 4; V19's part from `this\.remove` = plan-tasks-detail-look 5; V20 = plan-machine-follow 8 + 1 + 7; V21 = plan-machine-follow 9 + 25. V6, V10, V14, V19, V23 pass on the baseline too: they guard that each restyle keeps every handler call.

## Audit (full)

Every mod folder ranked by visual gap against the Tasks look, from grep counts (tooltips, hover, borders, svg, tints, glyph buttons, empty texts per mod, 2026-12-11) and spot reads by the planner (Context lines).

| rank | mod | surface | gap | wave |
|---|---|---|---|---|
| 1 | Inbox | panel | high: no frame or header, grey fixed-width kind badges (`main.js:492`), bordered text Seen/Dismiss on every row, round filter chips, plain "Nothing needs you." | 1 (T4) |
| 2 | Skills | panel | high: header without tile, underline tabs (`:724-729`), flat rows, borderless grey text chips as buttons, ⓘ ▸ glyphs, "None found" | 1 (T3) |
| 3 | Explorer | panel | high: chips instead of a header title, bordered 20 px chips, bordered Fetch/Pull/Push, plain status letters, ✕ glyph, text empty states, History and Search rows with no hover, unlabelled search toggles | 1 (T2) |
| 4 | Tasks form | panel view | high: one long label column, ↑ ↓ ✕ text buttons (`:1036-1038`), two field styles (`:1059-1061`), Kind and When as pills, no cards | 1 (T5) |
| 5 | PRs | panel | medium: header without tile or subtitle, `All (n)` bordered chips, ↻ glyph, chrome cards with background hover, grey Draft/profile pills, three different empty states | 1 (T6) |
| 6 | Settings | 900×640 dialog | medium: mirrors Herdr's native Settings rows; On/Off pill pairs (`main.js:447`) beside switch toggles (`:841-853`), plain bordered buttons, nav without icons | 2 |
| 7 | File picker | popup | low-medium: text title with a long hint and a text "esc" button, grey open/preview chips | 2 |
| 8 | New tab, New menu | popups | low: rows already 36/31 px with selected and hover; bordered key badges | 2 |
| 9 | Session restore | small card | low: bordered text buttons | 2 |
| 10 | Tabs | tab bar | low: panel toggle buttons without hover labels (1 tooltip in the mod) | 2 |
| 11 | File view | tab viewer | low: restyled in `8799112`, `7ba66f2`, `10763da` | none |
| 12 | Desktop toast | toast | low: own slim toast look | none |
| 13 | Status bar | bottom bar and hover cards | low: native bar look | none |
| 14 | Spaces, Agents, Workspace chrome | sidebar | Spaces: wave 2 by the user's decision (2026-12-11): one-row header (server picker left, folder-plus and gear right), segmented profile switch, card space rows; its two header "+" buttons are already gone (bc933a2). Agents, Workspace chrome: n/a, forks of Herdr's sidebar mods | Spaces: wave 2 |
| 15 | Files | legacy panel | n/a: its tree stays in sync with Explorer's Files mode (D11) | none |
| 16 | Workbench layout | layout only | n/a: no UI | none |
| - | Tasks list and detail | panel | done in `8799112` and `7209160` | done |

## Decisions (full)

- **D1 Looks only.** Every handler, element id a handler or another mod relies on (`changes-mode-*`, `changes-branch-*`, `commit-*`, `git-fetch-*`/`-pull-*`/`-push-*`, `lo-tab-*`, `lo-scope-*`, `lo-tool-*`, `lo-maint*`, `f-*`, `show-seen`, `seen-all`, `inbox-scroll`, `changes-list`, `prs-tab-*`, `prs-repo-*`, `pr-row-*`, `prs-list`, `prs-refresh`, `prs-settings`, `kind-*`, `f-cancel`, `f-save`, `step-*`), state field, text the user acts on and data source stays. Only layout, colour, icons, captions and empty-state copy change. Source: the request ("keep behaviour unchanged").
- **D2 One shared `look.js`, copied.** A mod loads files only from its own folder (`plan-machine-follow` D "One helper, copied"), so a shared module is copied byte for byte, like `machine-io.js` (7 copies, `cmp` in plan-machine-follow check 2) and `ignore.js`/`icon-for.js`/`icon-map.js` (`dg-changes/tests/files-copies.test.js:5-9`). Source copy: `dg-changes/mods/dg-changes/look.js` (the largest user; its tests folder already holds a copy test). Upstream Quick Actions does the same inside one package (`packages/quick-actions/mods/quick-actions/ui.js:10-91`: `tint`, `button`, `iconButton`, `segmented`, each taking `t` first).
- **D3 Helper shapes follow Tasks.** Sizes, radii and colours are those of `dg-tasks/mods/dg-tasks/main.js` (`:612-617` button, `:628-633` iconButton with tooltip, `:646-652` segmented, `:655-660` meta, `:725-736` header tile, `:769-772` section caption, `:820-826` empty state, `:841-879` card rows). Two deliberate fixes: segmented options all keep a 1 px border and one weight (Tasks' selected option adds a border and goes semibold, which nudges its neighbours; T5 fixes Tasks' own `segmented` the same way), and `button` gains `accent` and `wide`.
- **D4 Helper names avoid collisions.** `history-view.js` already defines `tint` (`:112`) and `pill` (`:122`); `dg-skills` imports `badge` from `./usage.js` (`main.js:11`) and has methods `section`, `badge`, `chip`; `dg-inbox` has a local `card` (`main.js:213`); `dg-changes/main.js:1155` has a local `header`. So the exports are `tag` (status chip), `caption` (list caption), `cardRow` (card), `statusLetter` (git letter); `history-view.js` imports only `statusLetter`, `emptyState`, `WC`; the local `header` in `sections` is renamed `head`. `dg-prs/main.js` has none of the names.
- **D5 One switch control.** A mode or view switch at the top of a panel is `segmented` (Explorer modes; Skills tabs, moved above the filter; Inbox sources; PRs All/Mine/Review; Tasks form Kind and When). Secondary filters are `pill` chips (Skills scope and tool, Explorer History repos, PRs repos, Skills maintenance state counts, plugin scope choices). Counts show only when > 0.
- **D6 Icon buttons.** `iconButton` is 24 px, no border, hover background, `.tooltip(tip)`, stops click propagation, and takes an optional `spin` (ms) that turns an svg icon (the PRs loading spinner, `.spin(900)`). Explorer stage and unstage use `WC + "plus.svg"`/`"minus.svg"`, discard keeps `↩` (no undo icon in WC), armed discard `WC + "check.svg"` in red; dismiss buttons `WC + "x.svg"`; Inbox seen `WC + "check.svg"`, mark all seen `WC + "circle-check.svg"`, open terminal `WC + "terminal.svg"`; Skills details `WC + "chevron-right.svg"`/`"chevron-down.svg"`; Skills and PRs refresh keep `↻` (PRs keeps its spinner while loading); Tasks step move `↑`/`↓` glyphs (WC has no chevron-up), remove `mods/dg-tasks/trash.svg`. Explorer passes `disabled: !canAct`: a disabled button ignores the click; every git handler already returns while busy (`main.js:788,826`), so only the discard arm-click during a running command is now ignored too.
- **D7 Headers.** `header(t, { icon, title, subtitle, right })`, 46 px like Tasks. Explorer: `changes.svg`, "Explorer", `<machine or "This computer"> · <folder>`, mode switch on a second row (no border between). Skills: `loadout.svg`, "Skills", same subtitle form. Inbox: `inbox.svg`, "Inbox", `<n> need you` or "Nothing needs you". PRs: `pull-request.svg`, "PRs", `<profile name> · <n> open`. The Explorer mode row adds about 38 px [UNVERIFIED: measured in Manual step 1].
- **D8 Cards where rows carry actions or two lines.** Skills skill, MCP and plugin rows, Inbox rows and PR rows are `cardRow`s; Skills and Inbox rows get a 28 px tinted `tile` (Skills: `WC + "file-text.svg"` skill, `"server.svg"` MCP, `"layers.svg"` plugin, scope colour, `t.dim` when off; Inbox: `WC + "terminal.svg"` asks and AGENT, `"circle-check.svg"` DONE, `"git-compare.svg"` PR, `"clock.svg"` TASK, `"layers.svg"` skills, tone colour). PR cards keep their 12 px provider icon (three dense lines already). Explorer file rows stay 28 px flat hover rows with a `statusLetter`.
- **D9 Tinted chips for light themes.** Status and kind chips are `tag`s (text in the colour on a 15 % tint) instead of colour text on grey (`dg-inbox/main.js:492`, PR Draft/profile pills); git letters get the same tint.
- **D10 Empty states.** `emptyState(t, { icon, title, hint, action })`: 36 px tile, title, dim hint, an existing button only (PRs "Configure GitHub / Bitbucket"); no new actions (D1). Loading stays a one-line dim text.
- **D11 Files tree untouched.** `files-tree.js` rows must stay in sync with `dg-files` (`dg-changes/RECIPE.md:101`).
- **D12 Inbox frame.** Inbox gets the root frame of Tasks, Skills, Explorer and PRs (`rounded(10)`, 1 px border, `overflow_hidden`, text 13).
- **D13 Tasks form keeps Tasks' helpers.** The form uses `this.segmented` (fixed in T5 so the selected option no longer shifts its neighbours; the list filter gets the same looks-only change), `this.iconButton`, `this.section`, `this.button`, `this.pills`, `this.dropdown`, `this.range` and two new small methods that match look.js: `formCard(id)` (a column card: `p(10)`, `gap(8)`, 9 px radius, 1 px border, surface background, no margin, no hover; otherwise the look of `cardRow`) and `fieldFrame()` (= `field` without icon, 28 px). No look.js copy in `dg-tasks`: its local `tint` (`:71`) and methods share the helper names, and the list and detail stay as committed.
- **D14 PR detail untouched.** `detail-view.js` is pinned by plan-machine-follow check 25 (`git diff --quiet b3f4df6`; was `cab3318` until main's overnight review pass `b3f4df6` changed both files), copied into V21.
- **D15 Wave 2 later.** Settings (rank 6; its own plan-settings-rework), the Spaces picker (server picker, segmented profile switch, card space rows; user decision 2026-12-11) and the small popups and tab-bar tooltips. They go to a follow-up plan (Open question) so this one stays at one task per mod.

## Alternatives considered

- **Helpers inline per mod:** rejected; hand copies drift (the inconsistency this plan fixes), and no test can compare them.
- **A top-level shared folder imported by relative path:** rejected; each mod is symlinked alone into `~/.config/herdr-app/mods/` and loads only its own folder.
- **Moving the Tasks list and detail onto `look.js` now:** rejected; restyled in `7209160` on 2026-12-11, helpers are methods using `theme()`, no visible gain.
- **Explorer header in one row (tile, segmented, counts):** rejected; segmented with four modes is about 245 px [UNVERIFIED: Manual step 1], the counts chip and `+N −N` about 110 px, over the 340 px inside a 368 px panel (`setup/main-folders.json:145` sets the panel to 368 px, less 2 × 14 px header padding). Fallback: if the Explorer's four-option row overflows 340 px, shorten the labels; decided at Manual step 1.
- **Fetch/Pull/Push as icon buttons:** rejected; WC has no fetch/pull/push icons and the labels carry `↓N`/`↑N`.
- **Settings in wave 1:** rejected; it copies the native Settings look on purpose and needs its own audit (D15).

## Non-goals

`files-tree.js` and `dg-files`; the Tasks list, detail, header and `render` (except `segmented`, the `iconButton` child at `:632` and the new methods `formCard`, `fieldFrame`, all T5); `dg-prs/mods/dg-prs/detail-view.js`; popups (branch picker, context menus, Files menu, file picker, new tab, new menu); wave-2 and "none" mods of the Audit; any new action, filter or shortcut; README text and preview images; parsing or data code.

## Risks

- Explorer list height: about 38 px lost [UNVERIFIED: Manual step 1] (D7).
- Icon-only row actions rely on hover labels.
- Files tree status letters stay plain (D11).
- `plan-orca-top5` T4/T11 rewrite parts of the same Inbox `render` and its item 4 the PRs files; the second to land merges by hand.
- Hover on rows inside `v_virtual_list` (History, Search) [UNVERIFIED]: no virtual row uses `.hover` today; Manual step 2 checks it; if it has no effect, nothing else breaks.
- Light theme: yellow (`blocked`/`working`) on its own tint may stay faint; Manual step 1.
- Five mid workers run in parallel on disjoint files; each reads one mod.

## Rollback

`git revert` the plan's commit, or `git checkout 10763da -- dg-changes dg-skills dg-inbox dg-tasks dg-prs` and `git rm` the four `look.js` copies, `dg-changes/tests/look-copies.test.js`, `dg-inbox/mods/dg-inbox/eye.svg`, `eye-off.svg`.

## Context

- Tasks helpers: `dg-tasks/mods/dg-tasks/main.js:71` `tint`, `:612-617` `button`, `:619-625` `pills`, `:628-633` `iconButton`, `:636-643` `runPill`, `:646-652` `segmented`, `:655-660` `meta`, `:700-717` `dropdown`, `:719-723` `switch_`, `:725-736` header, `:769-772` `section`, `:820-826` empty state, `:841-879` card rows; form `:1026-1054` `renderStep`, `:1056-1130` `renderForm`.
- Upstream: `packages/quick-actions/mods/quick-actions/ui.js:10-91`, `list.js:104-116` (empty state: tile, title, hint, buttons).
- Explorer: header `dg-changes/mods/dg-changes/main.js:1406-1469` (mode chips `:1336-1352`, `:1419-1422`; count chip `:1465`; eye toggle `:1452-1463`; Collapse all `:1426-1445`); `syncBtn` `:1048-1063`; `actBtn` `:1065-1081`; `branchBar` `:1083-1147`; `sections` `:1149-1213`; `commitBox` `:1215-1255`; `repoBlock` `:1261-1327`; `historyPane` `:1355-1380`; empty texts `:1330`, `:1496-1499`; note `:1504-1526`. History rows `history-view.js:139-187`, empty `:194`. Search toggles `search-view.js:82-91`, rows `:65-80`, field `:144-152`, summary `:93-101`.
- Copy pattern: `dg-changes/tests/files-copies.test.js:1-15`; `dg-changes/RECIPE.md:101` (tree sync rule).
- Skills: `dg-skills/mods/dg-skills/main.js:377-381` `chip`, `:383-400` badges, `:402-493` `row`, `:495-501` `section`, `:505-560` `maintenance`, `:563-581` `archived`, `:584-609` `toggleControls` (local `tint` `:600`), `:611-637` `pluginRow`, `:639-664` `connectors`, `:704-733` root, header, filters, underline tabs.
- Inbox: `dg-inbox/mods/dg-inbox/main.js:478-492` `chip`, `btn`, `link`, `badge`; `:494-550` `askCard`; `:552-568` `row`; `:570` heading; `:577-594` root, filters, empty text, Answered footer; `items.js:83` `SECTIONS`, `:94-186` kinds and tones; `main.js:17` `FILTERS`.
- PRs: `dg-prs/mods/dg-prs/main.js:138-215` `renderPrCard`; `:276-307` `iconBtn`, `filterChip`; `:309-348` root and header; `:356-394` tabs, repo chips, search; `:397-424` error banner; `:439-517` empty and config cards; `:520-526` captions and cards.
- Icons in WC (listed 2026-12-11): `check`, `circle-check`, `chevron-down`, `chevron-left`, `chevron-right`, `clock`, `file-text`, `folder`, `git-branch`, `git-compare`, `layers`, `minus`, `plus`, `search`, `server`, `settings`, `spinner`, `terminal`, `x` (all `.svg`). Mod icons: `dg-changes/mods/dg-changes/changes.svg`, `eye.svg`, `eye-off.svg`; `dg-skills/mods/dg-skills/loadout.svg`; `dg-inbox/mods/dg-inbox/inbox.svg`; `dg-prs/mods/dg-prs/pull-request.svg`, `github.svg`, `bitbucket.svg`; `dg-tasks/mods/dg-tasks/tasks.svg`, `trash.svg`, `clock.svg`, `play.svg`.
- Toolkit: `justify_start`, `text_center`, `font_normal`, `font_medium`, `min_h`, `max_w`, `opacity`, `tooltip` present in `dg-changes/mods/dg-changes/gpui-kit.d.ts` (identical in `dg-skills` and `dg-inbox`, `cmp` 2026-12-11).
- Sources: explorers 1-6 (Explorer header, Explorer rows, Skills, Inbox, copy pattern, open plans); the planner read the Inbox `render`, the Tasks form, the PRs list and spot lines of every other mod itself (explorer cap reached; the scope grew mid-plan). No consultant (strong planner).

## Task detail

### T1 Shared look.js

1. Create `dg-changes/mods/dg-changes/look.js` with exactly this text:

```js
// look.js: the panel look the Tasks list got in commit 8799112 (header tile, segmented control, quiet icon buttons,
// tinted chips, card rows, empty states), shared by Explorer (dg-changes), Skills (dg-skills), Inbox (dg-inbox) and
// PRs (dg-prs). A mod loads files only from its own folder, so this file is copied byte for byte into each of them;
// dg-changes/tests/look-copies.test.js checks the copies. Edit the dg-changes copy, then copy it over.
// Every helper takes the theme `t` first and returns an element the caller may keep chaining. No state, no herdr calls.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

/** Icons of Herdr's built-in workspace-chrome mod (lucide), e.g. WC + "x.svg". */
export const WC = "mods/workspace-chrome/";

/** A theme hex colour plus a 2-digit alpha ("1a" 10 %, "1f" 12 %, "26" 15 %, "33" 20 %, "4d" 30 %); other colours pass through. */
export const tint = (c, a = "1f") => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? c + a : c);

// An icon ending in .svg is drawn as an svg; anything else (↻, ↩) as a text glyph of about the same size.
const glyph = (icon, size, color, spin = 0) => {
  if (!String(icon).endsWith(".svg")) return div().flex_none().text_size(size + 1).text_color(color).child(String(icon));
  const el = svg(icon).size(size).flex_none().text_color(color);
  return spin > 0 ? el.spin(spin) : el;
};

/** A rounded square tinted with `color`, the icon centred in `color`. Header 26/14, row 28/14, empty state 36/18. */
export function tile(t, icon, color = t.accent, size = 28, iconSize = 14) {
  return div().size(size).flex_none().flex().items_center().justify_center().rounded(size >= 36 ? 10 : 8).bg(tint(color, "1f"))
    .child(glyph(icon, iconSize, color));
}

/** Panel header, 46 px: tile, title, dim subtitle, then `right` (elements; null entries are skipped). */
export function header(t, { icon, title, subtitle = "", right = [], border = true }) {
  return h_flex().h(46).flex_none().px(14).gap(8).items_center()
    .when(border, (el) => el.border_b(1).border_color(t.border))
    .child(tile(t, icon, t.accent, 26, 14))
    .child(v_flex().flex_1().min_w(0)
      .child(div().truncate().text_size(14).font_semibold().child(title))
      .when(Boolean(subtitle), (el) => el.child(div().truncate().text_size(11).text_color(t.dim).child(subtitle))))
    .children(right.filter(Boolean));
}

/** Quiet square icon button: no border, hover background, a hover label. `disabled`: dimmed and the click does nothing. `spin` (ms): an svg icon turns once every `spin` ms (a spinner). */
export function iconButton(t, id, icon, tip, onClick, { color = null, disabled = false, size = 24, spin = 0 } = {}) {
  return div().id(id).tooltip(tip).size(size).flex_none().flex().items_center().justify_center().rounded(6)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .when(!disabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
    .child(glyph(icon, 13, disabled ? t.dim : color ?? t.muted, spin));
}

/**
 * One framed row of options, the chosen one raised. options: [{ value, label, id?, count?, tip? }]; an option's id
 * defaults to `${id}-${value}`. Every option keeps a 1 px border and one weight, so switching moves nothing. The row never
 * wraps; it overflows only if the labels are too wide.
 */
export function segmented(t, id, options, value, pick) {
  return h_flex().flex_none().p(3).gap(2).rounded(8).bg(t.background).border_1().border_color(t.border)
    .children(options.map((o) => {
      const on = o.value === value;
      return h_flex().id(o.id ?? `${id}-${o.value}`).h(24).px(9).gap(5).items_center().rounded(6).text_size(11.5).font_medium().cursor_pointer()
        .border_1().border_color(on ? t.input : t.background).bg(on ? t.raised : t.background).text_color(on ? t.foreground : t.muted)
        .hover((s) => s.bg(on ? t.raised : t.hover).text_color(t.foreground))
        .when(Boolean(o.tip), (el) => el.tooltip(o.tip))
        .on_click((_e, cx) => pick(o.value, cx))
        .child(String(o.label))
        .when(o.count > 0, (el) => el.child(div().text_size(10.5).text_color(t.dim).child(String(o.count))));
    }));
}

/** A small filter chip, 22 px; the chosen one has an accent border. The click does not reach the row under it. */
export function pill(t, id, label, on, onClick, tip = null) {
  return h_flex().id(id).h(22).px(8).flex_none().items_center().rounded(6).text_size(11.5).cursor_pointer()
    .bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted)
    .border_1().border_color(on ? t.accent : t.border)
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .when(Boolean(tip), (el) => el.tooltip(tip))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
    .child(String(label));
}

/** A small framed meta chip, 18 px: an optional 10 px icon and a short text. */
export function meta(t, icon, text) {
  return h_flex().h(18).px(6).gap(4).flex_none().max_w(200).items_center().rounded(5).bg(t.background).border_1().border_color(t.border)
    .text_size(10.5).text_color(t.muted)
    .when(Boolean(icon), (el) => el.child(glyph(icon, 10, t.dim)))
    .child(div().truncate().child(String(text)));
}

/** A tinted status chip, 16 px: text in `color` on a 15 % tint of it. */
export function tag(t, text, color = t.muted) {
  return h_flex().h(16).px(6).flex_none().items_center().rounded(4).bg(tint(color, "26")).text_color(color)
    .text_size(10.5).font_medium().child(String(text));
}

/** A 16 px tinted square holding one git status letter (M, A, D, U). */
export function statusLetter(t, text, color = t.muted) {
  return div().size(16).flex_none().flex().items_center().justify_center().rounded(4).bg(tint(color, "26"))
    .text_color(color).text_size(10).font_semibold().child(String(text));
}

/** A list caption: small dim capitals, a count chip when count > 0, then `right` pushed to the end. */
export function caption(t, label, count = 0, { right = [], px = 14, id = null } = {}) {
  return (id ? h_flex().id(id) : h_flex()).flex_none().px(px).pt(12).pb(4).gap(6).items_center()
    .text_size(11).font_semibold().text_color(t.dim)
    .child(label)
    .when(count > 0, (el) => el.child(div().px(5).rounded(4).bg(t.raised).child(String(count))))
    .when(right.some(Boolean), (el) => el.child(div().flex_1()).children(right.filter(Boolean)));
}

/** Centred empty state: a 36 px tile, a title, a dim hint and an optional action element. */
export function emptyState(t, { icon, title, hint = "", color = t.accent, action = null }) {
  return v_flex().flex_none().w_full().px(14).py(22).gap(8).items_center()
    .child(tile(t, icon, color, 36, 18))
    .child(div().max_w(280).text_size(13).font_semibold().text_center().child(title))
    .when(Boolean(hint), (el) => el.child(div().max_w(280).text_size(12).text_color(t.dim).text_center().child(hint)))
    .when(Boolean(action), (el) => el.child(action));
}

/**
 * A text button, 26 px. kind: "plain" | "primary" | "accent" | "danger". `off`: same size, dimmed, the click does
 * nothing. `wide`: full width, label at the left, grows for wrapped text (answer options).
 */
export function button(t, id, label, onClick, { kind = "plain", icon = null, tip = null, off = false, h = 26, wide = false } = {}) {
  const primary = kind === "primary", accent = kind === "accent";
  const fg = primary ? t.solid_foreground : accent ? t.accent : kind === "danger" ? t.ansi1 : t.foreground;
  const base = h_flex().id(id).px(9).gap(6).flex_none().items_center().rounded(7).text_size(12).font_medium().text_color(fg)
    .bg(primary ? t.solid : accent ? tint(t.accent, "1a") : t.raised)
    .border_1().border_color(primary ? t.solid : accent ? tint(t.accent, "4d") : t.border);
  return (wide ? base.w_full().min_h(h).py(4).justify_start() : base.h(h).justify_center())
    .when(Boolean(tip), (el) => el.tooltip(tip))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .when(off, (el) => el.opacity(0.45))
    .when(!off, (el) => el.cursor_pointer().hover((s) => s.opacity(0.85)).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
    .when(Boolean(icon), (el) => el.child(glyph(icon, 12, fg)))
    .child(wide ? div().flex_1().min_w(0).child(label) : label);
}

/** A card: 9 px radius, surface background. A row (items centred) by default, `col` for a column; `hover`: the border darkens. */
export function cardRow(t, id, { col = false, hover = true } = {}) {
  return (col ? v_flex().id(id).gap(6) : h_flex().id(id).gap(10).items_center())
    .flex_none().mx(8).my(3).px(10).py(8).rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised)
    .when(hover, (el) => el.hover((s) => s.border_color(t.input)));
}

/** The frame of a one-line field, 28 px, with an optional leading icon; add the Input as its child. */
export function field(t, icon = null, { focus = false } = {}) {
  return h_flex().h(28).px(8).gap(6).items_center().rounded(7).border_1().border_color(focus ? t.accent : t.input).bg(t.background)
    .when(Boolean(icon), (el) => el.child(glyph(icon, 13, t.dim)));
}
```

2. `cp dg-changes/mods/dg-changes/look.js` to `dg-skills/mods/dg-skills/look.js`, `dg-inbox/mods/dg-inbox/look.js` and `dg-prs/mods/dg-prs/look.js`.
3. Create `dg-changes/tests/look-copies.test.js` with exactly this text:

```js
// look.js is copied byte for byte into dg-skills, dg-inbox and dg-prs; the dg-changes copy is the source.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/look.js`, import.meta.url), "utf8");
const src = read("dg-changes");

for (const mod of ["dg-skills", "dg-inbox", "dg-prs"]) {
  test(`${mod} keeps an identical copy of dg-changes look.js`, () => {
    expect(read(mod)).toBe(src);
  });
}

test("look.js exports every shared helper", () => {
  const names = ["WC", "tint", "tile", "header", "iconButton", "segmented", "pill", "meta", "tag", "statusLetter", "caption", "emptyState", "button", "cardRow", "field"];
  for (const name of names) expect(src).toMatch(new RegExp(`export (function|const) ${name}\\b`));
});
```

4. Run V1.

### T2 Explorer restyle

Read the Explorer Context lines first. Import in `main.js`: `import { WC, tint, header, iconButton, segmented, pill, meta, statusLetter, caption, emptyState, button } from "./look.js";` (drop names you do not use). `folderName` is already imported from `./files-model.js` at `main.js:9` (`import { parseMode, revealTarget, repoFor, folderName, takeAsk } from "./files-model.js";`): leave that line as it is. Keep every handler call of V6 written exactly as today.

1. **Header** (`:1406-1469`): `header(t, { icon: "mods/dg-changes/changes.svg", title: "Explorer", subtitle: \`${this.on ?? "This computer"} · ${folderName(loc.cwd)}\`, border: false, right: [...] })`. `right`, in order: when Changes mode and multi, `iconButton(t, "changes-toggle-all", WC + (allCollapsed ? "chevron-right.svg" : "chevron-down.svg"), allCollapsed ? "Expand all repos" : "Collapse all repos", (cx) => { for (const r of repos) this.collapsed[r.root] = !allCollapsed; cx.notify(); })`; when Files mode, with `const shown = shared("files-tabs.settings")?.showIgnored === true;`, `iconButton(t, "files-toggle-ignored", \`mods/dg-changes/${shown ? "eye" : "eye-off"}.svg\`, shown ? "Hide ignored files" : "Show ignored files (dimmed)", (cx) => this.toggleShowIgnored(cx), { color: shown ? t.foreground : t.muted })`; `meta(t, null, multi ? \`${fileCount} files · ${repos.length} repos\` : \`${fileCount} files\`)`; the `+add` (`t.ansi2`) and `−del` (`t.ansi1`) texts at 11 px as today.
2. **Mode row**, right under the header: `h_flex().flex_none().px(14).pb(10).border_b(1).border_color(t.border).child(segmented(t, "changes-mode", [{ value: "files", label: "Files", id: "changes-mode-files" }, { value: "changes", label: "Changes", id: "changes-mode-changes", count: fileCount }, { value: "history", label: "History", id: "changes-mode-history" }, { value: "search", label: "Search", id: "changes-mode-search" }], this.mode, (v, cx) => this.setMode(v, cx)))`. Delete the `chip` const (`:1336-1352`).
3. **History repo chips** (`:1370`): `pill(t, \`history-repo-${r.root}\`, r.name, r.root === hr?.root, (cx) => this.pickHistoryRepo(r.root, cx))`, row `px(14)`.
4. **Branch bar** (`:1083-1147`): keep `h(34)`, `px(14)`; branch name text 12, `font_medium`, `t.foreground`; the PR chip keeps its colours with `rounded(6)`. Delete `syncBtn`; Fetch/Pull/Push are `button(t, \`git-${action}-${r.root}\`, label, (cx) => this.syncGit(r, action, cx), { h: 24, kind: highlight ? "accent" : "plain", off: !canSync })` for three calls (write each with its literal id and `this.syncGit(r, "fetch" | "pull" | "push", cx)`, as V6 needs), with `const syncing = this.syncAction?.root === r.root ? this.syncAction.action : null` as today: Fetch: label `syncing === "fetch" ? "Fetching…" : "Fetch"`, never highlighted; Pull: label `syncing === "pull" ? "Pulling…" : r.behind > 0 ? \`↓${r.behind} Pull\` : "Pull"`, highlight `r.behind > 0`; Push: label `syncing === "push" ? "Pushing…" : r.ahead > 0 ? \`↑${r.ahead} Push\` : "Push"`, highlight `r.ahead > 0 || !r.hasUpstream`.
5. **Sections** (`:1149-1213`): rename the local `header` to `head`, built with `caption(t, title.toUpperCase(), list.length, { id: \`section-${section}-${r.root}\`, px: 8, right: [the discard-all icon button (changes section only), the stage-all or unstage-all icon button] })`. Delete `actBtn`; every action is `iconButton(t, id, icon, tip, handler, { disabled: !canAct, size: 22 })` with today's ids, tips and handlers: `discard-all-${r.root}` (changes section only; tip armed("*") ? `Click again to discard ALL changes in ${r.name}` : `Discard all changes in ${r.name}`; `(cx) => this.discard(r, null, cx)`), `unstage-all-${r.root}` ("Unstage all"; `this.unstage(r, null, cx)`), `stage-all-${r.root}` ("Stage all"; `this.stage(r, null, cx)`), per row `discard-${r.root}-${f.path}` (changes section and `f.status !== "U"`; tip armed(f.path) ? "Click again to discard" : "Discard changes"; `this.discard(r, f, cx)`), `unstage-${r.root}-${f.path}` ("Unstage"; `this.unstage(r, f.path, cx)`), `stage-${r.root}-${f.path}` ("Stage"; `this.stage(r, f.path, cx)`); icons: stage `WC + "plus.svg"`, unstage `WC + "minus.svg"`, discard `"↩"`, armed discard `WC + "check.svg"` with `color: t.ansi1`. The status letter is `statusLetter(t, f.status, f.status === "A" ? t.ansi2 : f.status === "D" || f.status === "U" ? t.ansi1 : t.blocked)`. Rows keep `h(28)`, hover and selected backgrounds, `rounded(6)`.
6. **Commit box** (`:1215-1255`): input frame `rounded(7)`, border `this.typing === r.root ? t.accent : t.input`, `bg(t.background)`, height 32, the rest as today. Commit: `button(t, \`commit-${r.root}\`, this.syncAction?.root === r.root && this.syncAction.action === "commit" ? "Committing…" : "Commit", (cx) => this.commit(r, cx), { h: 32, kind: enabled ? "primary" : "plain", off: !enabled })`.
7. **Repo block** (`:1261-1327`): `rounded(9)`; the `▸/▾` text becomes `svg(WC + (collapsed ? "chevron-right.svg" : "chevron-down.svg")).size(12).flex_none().text_color(t.dim)`; the hover quick action is `button(t, \`repo-quick-${r.root}\`, this.syncAction?.root === r.root ? "…" : label, (cx) => this.syncGit(r, action, cx), { h: 22, off: !canSync })` (`[action, label]` chosen as today: Pull when `r.behind > 0`, Push when `r.ahead > 0 || !r.hasUpstream`, else Fetch); the count chip is `div().tooltip(\`${count} changed file${count === 1 ? "" : "s"}\`).child(meta(t, null, String(count)))`.
8. **Empty states**: one local `const emptyPane = () => this.error ? emptyState(t, { icon: WC + "folder.svg", color: t.ansi1, title: this.error, hint: this.error === "Not a git repository" ? "Open a folder inside a git repository to see its changes." : "" }) : this.loading ? div().p(14).text_size(12).text_color(t.dim).child("Loading changes…") : emptyState(t, { icon: WC + "folder.svg", title: "No folder", hint: "Focus a pane in a folder to see its files and changes." });` used at `:1375` (`!hr`) and `:1499` (`!repos.length`); drop `emptyText` if unused. Single repo with no files (`:1496`): `emptyState(t, { icon: WC + "circle-check.svg", color: t.ansi2, title: "No uncommitted changes", hint: \`Working tree clean on ${single.branch || "HEAD"}.\` })`. The multi-repo line (`:1324`) stays a dim line.
9. **Note** (`:1504-1526`): the `✕` becomes `iconButton(t, "changes-note-dismiss", WC + "x.svg", "Dismiss", (cx) => { this.note = null; cx.notify(); })`.
10. **`history-view.js`**: `import { WC, statusLetter, emptyState } from "./look.js";` (not `tint`/`pill`: local names). `commitRow`, `workRow`, `fileRow`, `moreRow` get `.hover((s) => s.bg(t.hover))` after their selected/open background; `fileRow`'s letter is `statusLetter(t, it.mark, it.mark === "A" ? t.ansi2 : it.mark === "D" || it.mark === "U" ? t.ansi1 : t.blocked)`; "Load more" text `t.accent`. In `historyBody`, `h.empty` returns `div().flex_1().min_h(0).child(emptyState(t, { icon: WC + "git-branch.svg", title: "No commits yet" }))`; "Reading the repository…" stays a dim line.
11. **`search-view.js`**: `import { WC, tint, meta, field, emptyState } from "./look.js";`. Query field: `field(t, WC + "search.svg", { focus: true }).flex_1().min_w(0).child(Input.new(input).flex_1().h_full().text_size(12).text_color(t.foreground))`. `toggle(id, label, on, t, fn, tip)`: no border when off (hover `t.hover`), on = `bg(tint(t.accent, "26"))` and `text_color(t.accent)`, plus `.tooltip(tip)`; tips "Match case (Alt+C)", "Whole word (Alt+W)", "Regex (Alt+R)". `headRow` count is `meta(t, null, String(r.g.matches.length))`; `headRow` and `matchRow` get `.hover((e) => e.bg(t.hover))` (match row: before its selected background). With no list: if `s.error` or `s.busy`, the blank filler as today; else `div().flex_1().min_h(0).child(emptyState(t, s.query.length < MIN_QUERY ? { icon: WC + "search.svg", title: "Search this folder", hint: "Alt+C match case · Alt+W whole word · Alt+R regex" } : { icon: WC + "search.svg", title: "No matches", hint: "Try fewer words, or turn off case, word or regex." }))`. The summary line stays.
12. **RECIPE** `dg-changes/RECIPE.md` "What you see" (`:7-20`): rewrite the Header, Branch bar, List, Multi-repo, Commit box, Empty states and History/Search look lines (keep the literal `Files | Changes | History | Search`); add to "Built from": "Shared look: `look.js` (header, segmented, icon buttons, chips, cards, empty states), source copy here, byte-identical copies in dg-skills, dg-inbox and dg-prs, checked by `tests/look-copies.test.js`; `files-tree.js` keeps the dg-files look."
13. Run V1-V6.

### T3 Skills restyle

Import: add `svg` to the `gpui-kit` import; `import { WC, tile, header, iconButton, segmented, pill, tag, caption, emptyState, button, cardRow, field } from "./look.js";` (drop unused; `badge` stays the `./usage.js` import). Keep every handler call of V10 written exactly as today.

1. **Header** (`:704-711`): root as today; `header(t, { icon: "mods/dg-skills/loadout.svg", title: "Skills", subtitle: \`${this.context?.on ?? "This computer"} · ${folder}\`, right: [iconButton(t, "lo-refresh", this.loading || this.conn.loading ? "…" : "↻", "Refresh", (cx) => this.refresh(cx, true, true))] })`.
2. **Controls** (`:712-730`): one `v_flex().flex_none().px(14).pt(10).pb(10).gap(8).border_b(1).border_color(t.border)` holding, in order: `segmented(t, "lo-tab", TABS.map((x) => ({ value: x.id, label: x.title, count: counts[x.id] })), this.tab, (v, cx) => { this.tab = v; cx.notify(); })`; `field(t, WC + "search.svg").child(Input.new(this.input).flex_1().h_full().text_size(12).text_color(t.foreground))`; the scope row of `pill(t, \`lo-scope-${s.id}\`, s.title, this.scope === s.id, (cx) => { this.scope = s.id; cx.notify(); })`; the tool row (same rule as today) of `pill(t, \`lo-tool-${x.id}\`, …)`. The underline tab row goes. Body `py(4)` instead of `p(6)`.
3. **Methods**: delete `chip`; `badge(t, scope, label)` keeps its name and text rule and returns `tag(t, text, this.scopeColor(t, scope))`, with a new `scopeColor(t, scope)` returning `scope === "project" || scope === "local" ? t.ansi2 : scope === "plugin" ? (t.ansi5 ?? t.accent) : (t.ansi4 ?? t.accent)` (the rule of `:384`); `disabledBadge` returns `tag(t, "disabled", t.ansi1)`; `stateBadge` returns `tag(t, b.text, this.stateColor(t, b.state))`.
4. **`row`** (`:402-493`): `cardRow(t, id, { col: true }).cursor_pointer().on_click((_e, cx) => (skill ? openSkill() : toggle(cx)))`; first child `h_flex().gap(10).items_center().min_w(0)` with `tile(t, skill ? WC + "file-text.svg" : WC + "server.svg", off ? t.dim : this.scopeColor(t, r.scope))`, a `v_flex().flex_1().min_w(0).gap(3)` with today's name line (name 12.5 `font_medium`, `t.dim` when off; tools text `toolNames.join(" · ")`, then badges) and description line, and for skills `iconButton(t, \`${id}-info\`, WC + (open ? "chevron-down.svg" : "chevron-right.svg"), open ? "Hide details" : "Details", (cx) => toggle(cx), { color: open ? t.foreground : t.muted })`. The `why`, `bd.tip` and expanded parts follow with `pl(38)`. Each `btn(...)` becomes `button(t, \`${id}-<bid>\`, label, (cx) => body, { h: 24 })` without the `cx.stop_propagation()` (button does it), with today's labels and bodies: `mcp-copy` (`this.copied === \`${id}-mcp\` ? "Copied" : \`Copy ${MCP_COPY}\``; `this.copy(MCP_COPY, \`${id}-mcp\`, cx)`), `copy` (`this.copied === id ? "Copied" : "Copy path"`; `this.copy(paths[0], id, cx)`), `open` ("Open"; the `openFileTab` call of today's handler), `pin` (`act.pin.label`; `if (!busy) this.pinToggle(entry, cx)`), `archive` (`act.archive.label`; `if (!busy) this.archive(entry, cx)`); armed Archive `kind: "danger"`; the disabled Archive is `button(…, { h: 24, off: true })`.
5. **`section`** (`:495-501`): empty → `emptyState(t, { icon: id === "skills" ? WC + "file-text.svg" : WC + "server.svg", title: id === "skills" ? "No skills found" : "No MCP servers found", hint: "Try another scope or tool, or clear the filter." })`.
6. **`maintenance`** (`:505-560`): the box is `cardRow(t, "lo-maint", { col: true, hover: false }).mb(6)` with `gap(4)`; the toggle row keeps id `lo-maint-toggle`, its `▾/▸` becomes `svg(WC + (open ? "chevron-down.svg" : "chevron-right.svg")).size(11).flex_none().text_color(t.dim)`; state counts are `pill(t, \`lo-state-${c.key}\`, …)`; `btn` becomes `button(t, <id>, <label>, <handler>, { h: 24, kind: on ? "accent" : "plain" })`.
7. **`archived`** (`:563-581`): chevron as in 6; Restore is `button(t, \`lo-arch-${i}-restore\`, "Restore", (cx) => { if (!busy) this.restore(r, cx); }, { h: 24 })`.
8. **`toggleControls`** (`:584-609`): delete the local `tint`; Enable…/Disable… (label `this.togBusy === pid ? "…" : \`${enable ? "Enable" : "Disable"}…\``, handler `(cx) => { if (!busy) this.toggleEvent({ type: "open", id: pid, enable, choices: p.choices, scope: p.defaultScope }, cx); }`) and Cancel (`this.toggleEvent({ type: "cancel" }, cx)`) are `button(…, { h: 24 })`; scope choices are `pill`; Confirm is `button(t, \`${id}-confirm\`, \`Confirm ${word} at ${armed.scope}\`, (cx) => { if (!busy) this.toggleEvent({ type: "confirm" }, cx); }, { h: 24, kind: enable ? "accent" : "danger" })`.
9. **`pluginRow`** (`:611-637`): like 4 with `tile(t, WC + "layers.svg", off ? t.dim : this.scopeColor(t, "plugin"))`, no info button; buttons as in 4. The plugins tab empty line is `emptyState(t, { icon: WC + "layers.svg", title: "No plugins found", hint: "Try another scope or tool, or clear the filter." })`.
10. **`connectors`** (`:639-664`): `caption(t, "CLAUDE.AI CONNECTORS", all.length, { px: 8, right: [c.loading ? div().text_size(11).font_normal().child("checking…") : null] })`; status text is `tag(t, x.status === "auth" ? "needs sign-in" : x.status === "failed" ? "failed" : x.status === "disabled" ? "disabled" : "connected", x.status === "connected" ? t.ansi2 : x.status === "auth" ? (t.ansi3 ?? t.muted) : x.status === "disabled" ? t.dim : t.ansi1)` (the colour the dot has today); "Needs sign-in" toggle uses the chevron svg; the empty line reads "No connectors found".
11. **RECIPE** `dg-skills/RECIPE.md` "What you see" (`:11-36`): header, segmented tabs on top, search field, scope and tool pills, cards with tiles, maintenance card, empty states; keep `machine-io`; add the "Shared look" line to "Built from" (copy of `dg-changes/mods/dg-changes/look.js`, must stay identical).
12. Run V1, V7-V10.

### T4 Inbox restyle

Import: `import { WC, tile, header, iconButton, segmented, tag, caption, emptyState, button, cardRow, field } from "./look.js";`. `cp` `eye.svg` and `eye-off.svg` from `dg-changes/mods/dg-changes/` into `dg-inbox/mods/dg-inbox/`. Keep every handler call of V14 (the last argument may be renamed).

1. **Root** (`:577`): `v_flex().size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(13)`.
2. **Header**: compute `unseen` and `const needs = needsYouCount(all, profile)` before the return (reuse `needs` in the `setShared` call). `header(t, { icon: "mods/dg-inbox/inbox.svg", title: "Inbox", subtitle: needs > 0 ? \`${needs} need you\` : "Nothing needs you", right: [iconButton(t, "show-seen", this.showSeen ? "mods/dg-inbox/eye.svg" : "mods/dg-inbox/eye-off.svg", this.showSeen ? "Hide seen" : "Show seen", (cx) => { this.showSeen = !this.showSeen; cx.notify(); }, { color: this.showSeen ? t.foreground : t.muted }), unseen.length > 0 ? iconButton(t, "seen-all", WC + "circle-check.svg", "Mark all seen", (cx) => this.markAllSeen(unseen, cx)) : null] })`.
3. **Sources**: `h_flex().flex_none().px(14).pt(10).pb(6).child(segmented(t, "f", chips.map(([id, label]) => ({ value: id, label, count: rank(all, { filter: id, showSeen: this.showSeen, profile }).length })), this.filter, (v, cx) => { this.filter = v; cx.notify(); }))`. Delete `chip`.
4. **Helpers**: `const toneColor = (tone) => t[tone] ?? (tone === "error" ? t.ansi1 : tone === "done" ? t.ansi2 : t.muted);` (today's rule, `:492`); `const kindIcon = (i) => i.kind === "DONE" ? WC + "circle-check.svg" : i.group === "prs" ? WC + "git-compare.svg" : i.group === "tasks" ? WC + "clock.svg" : i.group === "skills" ? WC + "layers.svg" : WC + "terminal.svg";`. Delete `badge`; `btn(id, label, fn, primary, danger, off)` becomes `button(t, id, label, fn, { kind: primary ? "primary" : danger ? "danger" : "plain", off })`.
5. **Rows** (`:552-568`): `cardRow(t, i.key).items_start().cursor_pointer().on_click((_e, c) => { this.open(i); if (!i.seen) this.markSeen(i, c); }).opacity(i.seen ? 0.6 : 1)` with `tile(t, kindIcon(i), toneColor(i.tone))`; a `v_flex().flex_1().min_w(0).gap(3)` with today's title/time line (title `font_medium` truncated; `since(i.time)` dim 11 px) and a second line `h_flex().gap(6).items_center().min_w(0)` holding `tag(t, i.kind, toneColor(i.tone))` and the body (12 px `t.muted`, truncated); then `v_flex().gap(2).flex_none()` with, when not seen, `iconButton(t, \`${i.key}-seen\`, WC + "check.svg", "Mark seen", (cx) => this.markSeen(i, cx))`, and `iconButton(t, \`${i.key}-dismiss\`, WC + "x.svg", "Dismiss", (cx) => this.dismiss(i, cx))`.
6. **Ask cards** (`:494-550`): `cardRow(t, i.key, { hover: false }).items_start()` with `tile(t, WC + "terminal.svg", toneColor(i.tone))` and the column. The title line ends with `iconButton(t, \`${c.key}-term\`, WC + "terminal.svg", "Open terminal", () => run("agent.focus", { terminal: c.address }), { disabled: busy })` and `iconButton(t, \`${c.key}-dismiss\`, WC + "x.svg", "Dismiss", (x) => this.dismiss(i, x), { disabled: busy })`; both leave the bottom button row. Under the title, `tag(t, i.kind, toneColor(i.tone))` leads the step/tabs line. Options: `button(t, \`${c.key}-o${o.n}\`, \`${o.n}. ${o.label}${o.recommended ? "  ★" : ""}\`, (x) => this.answer(c, { option: o.n }, x), { wide: true, kind: o.recommended ? "primary" : "plain", off: busy })`; checkbox options: label `${c.picks.includes(o.n) ? "☑" : "☐"}  ${o.label}${o.recommended ? "  ★" : ""}`, handler `(x) => { c.touched = true; c.picks = c.picks.includes(o.n) ? c.picks.filter((n) => n !== o.n) : [...c.picks, o.n]; x.notify(); }`, `{ wide: true, kind: "plain", off: busy }` (wide like the other options: the code at `dg-inbox/mods/dg-inbox/main.js:494-550` gives checkbox options no different layout). Text input frame: `field(t).flex_1().min_w(0).when(busy, (el) => el.opacity(0.45)).child(Input.new(input).w_full().h_full().text_size(12).text_color(t.foreground))`. Send, Confirm, Back, Next, Continue, Retry and the text-question option buttons use `button` with `off: busy`, and today's labels, kinds and handlers: Send (`c.mode === "text" && c.questions.length > 1 ? \`Send answers (${c.drafts.filter(Boolean).length}/${c.questions.length})\` : "Send"`; `sendText`), Confirm (`Confirm (${c.picks.length})`; `this.answer(c, { checked: c.picks }, x)`; primary), "‹ Back" (`this.answer(c, { nav: "back" }, x)`), "Next ›" (`{ nav: "next" }`), Continue (`{ text: "continue" }`; primary), Retry (`this.answer(c, c.lastAnswer, x)`; primary). The step/tabs line is always shown: it holds the tag, then `${c.step.n}/${c.step.total}` when `c.step` and the `✔`/`○` tab labels when `c.tabs` has entries, as today.
7. **Captions**: `heading` becomes `caption(t, name, n)`; the Answered footer caption is `caption(t, "ANSWERED", this.state.answered.length, { right: [link("clear-answered", "Clear", (c) => { this.state.answered = []; this.saveState(); c.notify(); })] })` (keep `link` for it).
8. **Empty** (`:588`): `emptyState(t, { icon: "mods/dg-inbox/inbox.svg", title: "Nothing needs you", hint: "Agent questions, pull request alerts and task runs show up here." })`.
9. **RECIPE** `dg-inbox/RECIPE.md` "What you see" (`:7-17`): frame, header (tile, need-you subtitle, eye and mark-all-seen icon buttons), segmented sources, captions, cards with tone tiles and kind tags, icon actions, ask cards, empty state; keep `machine-io`; add the "Shared look" line to "Built from".
10. Run V1, V11-V14.

### T5 Tasks form restyle

Only `renderStep` (`:1026-1054`), `renderForm` (`:1056-1130`) and `segmented` (`:646-652`) change, plus two new methods after `switch_` (`:719-723`). Keep every handler call of V19 and every element id (`kind-*`, `f-cancel`, `f-save`, `step-*`, `chip-*`, the dropdown and pills ids).

1. **New methods**: `formCard(id) { const t = theme(); return v_flex().id(id).flex_none().p(10).gap(8).rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised); }` and `fieldFrame() { const t = theme(); return h_flex().h(28).px(8).items_center().rounded(7).border_1().border_color(t.input).bg(t.background); }`.
2. **Fields**: `input(state)` is `this.fieldFrame().child(Input.new(state).w_full().h_full().text_size(12).text_color(t.foreground))`; `area(state)` keeps its Textarea with `rounded(7)`, border `t.input`, `bg(t.background)`.
3. **Title** (`:1064`): `h_flex().gap(10).items_center()` with a 28 px tile like `kindIcon` (`this.kindIcon({ kind: f.kind, agent: f.agent }, t, t.accent)`) and a `v_flex` of the title (15 `font_semibold`) and a dim 11 px line `f.id ? "Editing a saved task" : "Saved in this folder unless you pick otherwise below"`.
4. **Kind**: `this.segmented("kind", KINDS, f.kind, (v, cx) => { f.kind = v; cx.notify(); })` (ids stay `kind-<v>`).
5. **Section cards**, in order, each `this.formCard(<id>)` holding its labels and controls as today (`:1066-1116`). `f-what`: the KIND label and `this.segmented("kind"…)` (step 4), NAME, then the part for `f.kind` (values `command`, `prompt`, `set`, `KINDS` at `:66`): `set` shows the steps label, the step cards, the '+ Add a step…' dropdown at the bottom of the list and the "Nothing to add yet" note; `command` shows COMMAND and, when the command is not blank, PREVIEW; `prompt` (the agent branch) shows AGENT, MODEL, THINKING (EFFORT) when levels exist, RUNS IN, PERMISSION with its note, PROMPT. The empty-agent message ("Loading agents…" or "No agent executable found on the PATH.") sits directly under AGENT, inside `f-what`; it is the only message placed under its field. `f-where`: SHOW IN. `f-when`: WHEN with `this.segmented("when", [["manual", "Run manually"], ["cron", "On a schedule"]], …)` and today's handler, presets, cron field, next runs, catch-up and the note. Agent, runs-in, permission, show-in and presets stay `this.pills`. The form-level `f.error` is not inside a card (step 7).
6. **Step cards** (`renderStep`): `this.formCard(\`step-${e.id}\`)` with the border `t.ansi1` when the task is gone (as today); ↑ ↓ are `this.iconButton(\`up-${e.id}\`, "↑", "Move up", move(-1))` and `this.iconButton(\`down-${e.id}\`, "↓", "Move down", move(1))`; remove is `this.iconButton(\`rm-${e.id}\`, "mods/dg-tasks/trash.svg", "Remove step", (cx) => { f.steps.splice(i, 1); cx.notify(); }, t.ansi1)`. Note: `iconButton` draws an svg, so the ↑/↓ glyphs need the method to accept a glyph: change only the child of `iconButton` (`:632`) to `iconPath.endsWith(".svg") ? svg(iconPath).size(13).flex_none().text_color(color ?? t.muted) : div().flex_none().text_size(14).text_color(color ?? t.muted).child(iconPath)` (behaviour change: no; list and detail pass svg paths). Every other `iconButton(` call in `dg-tasks/mods/dg-tasks/main.js` passes an svg path (checked 2026-12-11 with `rg -n 'iconButton\(' dg-tasks/mods/dg-tasks/main.js`: `:729` back, `:855` pin and `:856` schedule of script rows, `:875` pin and `:876` schedule of task rows, `:964` schedule, `:965` pause, `:966` pin, `:967` edit, `:974` delete of the detail, plus the definition `:628`), so the glyph branch is used only by the new up/down buttons. The step title line drops `[${e.id}]` into a `this.meta(null, e.id)` chip.
7. **Error and footer**: `f.error` stays one standalone box directly above the footer row, outside every card (as `:1127` today), shown only when `f.error` is set; it is `div().p(8).rounded(7).bg(tint(t.ansi1, "1a")).text_size(12).text_color(t.ansi1)`; the footer row gets `pt(10).border_t(1).border_color(t.border)`, Cancel and Save as today.
8. **RECIPE** `dg-tasks/RECIPE.md` "What you see": the paragraph about the form becomes a bullet starting `**Form view:**` describing the title tile, segmented Kind and When, the three section cards, field frames, step cards with icon buttons, footer.
9. **Segmented fix** (`:646-652`): the selected option no longer adds a border or semibold weight, so neighbours do not shift: every option gets `.border_1().border_color(v === value ? t.input : t.background)` and `font_medium()` (match `look.js`: the same box size for every option); the rest of the method stays. This affects the list filter too (looks only).
10. Run V15-V19. V18 pins the segmented fix (new `border_color(v === value ? t.input : t.background)` and no `font_semibold` in the method) and the glyph branch (`iconPath.endsWith(".svg")`).

### T6 PRs list restyle

Import: `import { WC, header, iconButton, segmented, pill, meta, tag, caption, emptyState, button, cardRow, field } from "./look.js";`. Keep every handler call of V23 and ids `prs-refresh`, `prs-settings`, `prs-tab-*`, `prs-repo-*`, `prs-list`, `pr-row-*`, `prs-fix-cfg`, `prs-error-cfg`, `prs-empty-cfg`. Do not touch `detail-view.js`.

1. **Header** (`:321-348`): `header(t, { icon: "mods/dg-prs/pull-request.svg", title: "PRs", subtitle: \`${activeProfName} · ${scopedPrs.length} open\`, right: [iconButton(t, "prs-refresh", loading ? WC + "spinner.svg" : "↻", "Refresh PRs", () => setShared("forge.refreshReq", Date.now()), { color: loading ? t.working : null, spin: loading ? 900 : 0 }), iconButton(t, "prs-settings", WC + "settings.svg", "Configure profiles & GitHub/Bitbucket", () => this.openProfilesModal(activeProf))] })`. Delete `iconBtn`.
2. **Filters** (`:356-394`): `v_flex().flex_none().px(14).pt(10).pb(10).gap(8).border_b(1).border_color(t.border)` with `segmented(t, "prs-tab", [{ value: "all", label: "All", count: scopedPrs.length }, { value: "mine", label: "Mine", count: mineCount }, { value: "review", label: "Review", id: "prs-tab-rev", count: revCount }], this.tab, (v, cx) => { this.tab = v; cx.notify(); })` (ids `prs-tab-all`, `prs-tab-mine`, and `prs-tab-rev` for Review: the Review option passes `id: "prs-tab-rev"`, no rename, D1), repo `pill`s (`prs-repo-all`: `(cx) => { this.repoFilter = null; cx.notify(); }`; `prs-repo-${r.root}` for each `r` of `sessionRepos.filter((r) => r.repoSlug)`, label `r.name`, on when `this.repoFilter === r.repoSlug`: `(cx) => { this.repoFilter = this.repoFilter === r.repoSlug ? null : r.repoSlug; cx.notify(); }`), and `field(t, WC + "search.svg").child(Input.new(this.searchInput).flex_1().text_size(12).text_color(t.foreground))`. Delete `filterChip`.
3. **Error banner** (`:397-424`): "Fix config" is `button(t, "prs-fix-cfg", "Fix config", () => this.openProfilesModal(activeProf), { h: 22 })`.
4. **List** (`:426-526`): container `py(6)` (no px, no gap: cards bring their margins). The helper-error card and the no-accounts card become `emptyState(t, { icon: WC + "settings.svg", color, title, hint, action: button(t, id, "Configure GitHub / Bitbucket", () => this.openProfilesModal(activeProf), { kind: "primary" }) })`: error card `color: t.ansi1`, title `Pull requests could not load on ${sel || "this computer"}`, hint `${String(state.helperError)} A remote needs python3 (and gh for GitHub logins).`, id `prs-error-cfg`; no-accounts card `color: t.accent`, title `No forge accounts enabled for ${activeProfName}${sel ? \` on ${sel}\` : ""}`, hint "Link GitHub or Bitbucket Cloud to your profiles to track open PRs, CI status, reviews, and alerts.", id `prs-empty-cfg`. The no-match line is `emptyState(t, { icon: "mods/dg-prs/pull-request.svg", title: loading ? "Syncing pull requests…" : "No matching open pull requests" })`. Captions: `caption(t, multiRepo ? "ACTIVE BRANCHES" : "ACTIVE BRANCH", activeBranchPrs.length, { px: 12 })` with `text_color(t.accent)` chained, and `caption(t, "OTHER PULL REQUESTS", restPrs.length, { px: 12 })`.
5. **Card** (`renderPrCard`, `:138-215`): `cardRow(t, \`pr-row-${pr.key}\`, { col: true }).gap(5).cursor_pointer().when(isActiveBranch, (el) => el.border_color(t.accent).bg(t.selected)).on_click((_e, cx) => { this.selectedKey = pr.key; this.showAgentPicker = false; this.showDescription = false; this.loadDetail(pr, cx); cx.notify(); })`; Draft and profile pills are `meta(t, null, "Draft")` and `meta(t, null, profName)`; the chips are `tag(t, ciMark, ciColor)` (when `ciMark`), `tag(t, revText, revColor)` and `tag(t, "Conflict", t.ansi1)` (when `pr.conflicts === true`), using the existing consts of `renderPrCard`; the rest as today.
6. **RECIPE** `dg-prs/RECIPE.md` "What you see" (`:7-23`): header with tile, subtitle, refresh and settings icon buttons; segmented All/Mine/Review with counts; repo pills; search field; cards with tags and meta chips; empty states; keep `machine-io`; add the "Shared look" line to "Built from".
7. Run V1, V20-V23.

## Tests

- T1: V1 runs the new test: happy path, the three copies equal the source; edge, a missing or renamed export fails the export test.
- T2-T6: n/a new unit tests: the views need Herdr's runtime (gpui imports), which bun cannot load. Each runs its mod's existing tests and `herdr-app check` (V2, V7, V11, V15, V20), its earlier-plan guards (V3, V8, V12, V16, V17, V21), its look check with negative patterns as the edge case (V4, V5, V9, V13, V18, V22) and its handler guard (V6, V10, V14, V19, V23).

## Manual steps

Validated by checks only, NOT tested live, until these are done after `herdr-app` reloads the mods:

1. Each panel at its default 368 px, dark then light theme: no overflow or wrapping header; Explorer modes, Skills tabs, Inbox sources and PRs tabs fit one row; tiles, tags and status letters readable (yellow included); note the Explorer list height loss and that the PRs refresh icon spins while syncing.
2. Hover: every Explorer file, History commit/file and Search match row lights up; every icon button shows its label.
3. Explorer: switch modes; stage, unstage, discard (two clicks), stage all, discard all; Fetch, Pull, Push; branch menu; PR chip; commit; multi-repo collapse and quick action; History repo pills and commit click; Search toggles by click and Alt+C/W/R, Enter, Escape; eye toggle in Files.
4. Skills: tabs, filter, scope and tool pills; click a skill opens SKILL.md; details chevron; Copy path, Open, Pin, Archive (two clicks), Restore; maintenance open, auto-archive, consolidation, refresh; plugin Enable/Disable with scope and Confirm; connectors.
5. Inbox: sources; answer an option, a multi-select Confirm, a typed answer, Back/Next; Open terminal; Dismiss; Mark seen; Show/Hide seen; Mark all seen; Clear answered.
6. Tasks form: new command, prompt and set; Kind and When switches; agent, model, effort, permission; add, move and remove steps; Pass chips; schedule presets and cron preview; Cancel and Save; edit an existing task.
7. PRs: tabs, repo pills, search; open a PR card and come back; refresh; settings; the error and no-account cards' button.
8. Empty states: empty folder, clean repo, repo with no commits, Search with 1 and with unmatched characters, Skills filter that matches nothing, empty Inbox, PRs with no match.

## Todo

- [x] T1 Shared look.js and copy test (V1)
- [x] T2 Explorer restyle (V1, V2, V3, V4, V5, V6)
- [x] T3 Skills restyle (V1, V7, V8, V9, V10)
- [x] T4 Inbox restyle (V1, V11, V12, V13, V14)
- [x] T5 Tasks form restyle (V15, V16, V17, V18, V19)
- [x] T6 PRs list restyle (V1, V20, V21, V22, V23)
- [ ] Manual steps 1-8 done in Herdr, dark and light

## As built

Planner: opus/high, 336172 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/9/- (round 1) then 8 majors (round 2) fixed without re-review

Deviations (validated by checks only, NOT tested live):
- Inbox: the plan's `link` for the "Answered" Clear action is kept; `stop`, `chip`, `btn`, `badge` removed.
- Explorer: Search empty state written as two literal `emptyState(t, {...})` calls to satisfy V5; the unused `svg` import and `FIELD_H` were dropped from search-view.js.
- Tasks form: the Form view RECIPE bullet starts `**Form view (...)**`; the list filter got the same looks-only `segmented` change.
- PRs: the Review tab keeps id `prs-tab-rev`; `herdr-app check` prints an unrelated `cx.timer.every` WARN (not investigated).
- Baseline: `docs/tasks/plan-settings-rework.md` (another plan, written in parallel) was added to the baseline by the session.
- Person still to do: Manual steps 1-8 (live), `git pull` of this branch in the Windows clone.


## Baseline
```text
bc933a251b6a2cc2462008b5f23c536c02daec46
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-visual-polish-explorer-skills-inbox.md
?? docs/tasks/plan-settings-rework.md
```
