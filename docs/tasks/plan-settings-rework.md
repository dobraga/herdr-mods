# Plan: Settings shows only our mods, Herdr's own settings one click away

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

Ctrl+, opens Settings with one page per mod of this repo, in the Tasks look (header, captioned cards, switches, segmented choices). Herdr's own pages move to a "Native settings" entry. Every setting saves the same value to the same file.

## Approach

```mermaid
flowchart LR
  N[Nav: one item per mod] --> P[Files & Explorer, Status bar, Tasks, Inbox, Sessions, Spaces, Herdr Chat, GitHub & Bitbucket]
  P --> D[(each mod's own settings file, unchanged)]
  X[Native settings entry] --> H[Herdr's own Settings: Look, Keyboard, Machines, Alerts, Updates, Privacy]
```

- Delete the six copied Herdr pages: Herdr's own Settings has all their rows, and copies drift.
- Our one row inside Look (Spaces list style) moves to a new Spaces page.
- Draw with the UI sweep plan's look.js, copied unchanged.
- Left nav stays; no search box: eight short pages.
- GitHub & Bitbucket keeps its own editor.

## Steps

- T1 Delete Herdr's copied pages; nav, Native settings entry
- T2 Restyle pages in the Tasks look; Spaces page; look.js copy
- T3 README and RECIPE describe the new dialog

## Tests

- V1 The look helper copy matches its source.
- V2 Herdr check and the existing Settings tests pass.
- V3 Herdr's pages are gone; Native settings opens Herdr's own.
- V4 Every page of ours, and the pins of earlier plans, remain.
- V5 Files, Tasks and Status bar save exactly as before.
- V6 Inbox, Sessions, Chat, Spaces and GitHub save exactly as before.
- V7 Pages use the new look.
- V8 Docs describe the new dialog.
- Manual: open Settings with Ctrl+, in dark and light themes; walk every page and change one setting on each.
- Manual: Native settings opens Herdr's own Settings; the update dot shows there when an update is ready.

## Risks

- Ctrl+, no longer opens on Look: layouts, themes and fonts are one click further (Native settings).
- GitHub & Bitbucket keeps its older look until a follow-up.

## Open questions

- Gate: What should "Native settings" be? Recommended: (A) one nav entry opening Herdr's own Settings; the six copied pages (Look, Keyboard, Machines, Alerts, Updates, Privacy) are deleted. Else (B) a small "Herdr" group, one link per native page; or (C) keep the copies, only restyled.
- Copy the UI sweep plan's committed look.js? Default: yes; if that plan drops it, re-plan.
- Native Updates has no per-row Check now or closing hourly-check sentence (ours do); keep them somewhere? Default: no.
- Restyle the GitHub & Bitbucket editor too? Default: no, a follow-up plan.
- Add a Skills page? Default: no; its one setting (auto-archive) stays in the Skills panel.
- Which page opens first? Default: Files & Explorer.
- Inbox On/Off pill pairs become switches (same saved values, new switch ids)? Default: yes.
- Retake the README screenshot? Default: after your live check, not here.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`, symlinked into `~/.config/herdr-app/mods/`, which loads files only from its own folder; Settings = the `dg-settings` mod, a 900x640 overlay dialog opened by `ctrl-,` (`mod.open:dg-settings`); native Settings = Herdr's built-in Settings dialog (`~/.config/herdr-app/frame/settings/main.js`), opened by the command `app.settings {section?}`; native pages = Look, Keyboard (macOS only), Machines, Alerts, Updates, Privacy, the six sections both dialogs have; page = one nav section of Settings (`SECTIONS` entry); Tasks look = the restyle of commits `8799112` (Tasks list) and `7209160` (Tasks detail); UI sweep plan = `plan-visual-polish-explorer-skills-inbox` (draft, wave 1, Settings left to its wave 2); look.js = the shared helper file that plan's T1 created (committed, tracked by `git ls-files`) at `dg-changes/mods/dg-changes/look.js` (source copy, exports `WC`, `tint`, `tile`, `header`, `iconButton`, `segmented`, `pill`, `meta`, `tag`, `statusLetter`, `caption`, `emptyState`, `button`, `cardRow`, `field`; full text in that plan's "Task detail / T1"); `WC` = `mods/workspace-chrome/`, the lucide icons of Herdr's built-in workspace-chrome mod; profiles controller = `ProfilesDialogController` in `dg-settings/mods/dg-settings/profiles-dialog.js`, the GitHub & Bitbucket page; `machine-io.js` = shared remote read/write helper, byte copies pinned by plan-machine-follow; `herdr-app check <dir>` = Herdr's mod validator; RECIPE = a mod's `RECIPE.md`; theme fields (`t.accent`, `t.border`, `t.dim`, `t.muted`, `t.foreground`, `t.background`, `t.chrome`, `t.raised`, `t.surface`, `t.selected`, `t.hover`, `t.input`, `t.ansi1`) = fields of `theme()`; plan-powertools-learnings, plan-machine-follow, plan-orca-top5, plan-tasks-detail-look, plan-session-hibernate, plan-project-search, plan-git-diff, plan-unify-files-changes, plan-browser-via-main-pc = other plans in `docs/tasks/`; `hc` = the Herdr command-line client imported today by dg-settings to run commands on machines; wave 1 / wave 2 = the UI sweep plan's grouping: wave 1 restyles Explorer, Skills, Inbox, PRs and the Tasks form; wave 2 (Settings, Spaces picker, popups) is the later work this plan is.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/powertools-learnings` (exists; the session reuses it, no new branch). Looks and organization only, plus the removal of the native pages (Gate A). Scope, D1 and D2 assume Gate answer A; B or C would revise them before any task runs.

- Create `dg-settings/mods/dg-settings/look.js` (byte copy of `dg-changes/mods/dg-changes/look.js`) and `dg-settings/tests/look-copy.test.mjs`. Behaviour change: no.
- `dg-settings/mods/dg-settings/main.js:1` (header comment), `:3-33` (imports), `:37-51` (`SECTIONS`), `:71-155` (`init`: default page, loaders, timers). Behaviour change: yes (default page, no native pages, initial page loads its settings).
- `main.js:221-285` (`usageTab`), `:524-542` (`sessionsTab`), `:569-598` (`ignoredNames`), `:775-855` (`heading`, `row`, `button`, `stepper`, `toggle`), `:859-915` (`herdrChat`), `:919-1024` (`filesTab`), `:1028-1082` (`tasksTab`), `:1331-1351` (`sidebarStylePicker`, moved to the Spaces page). Behaviour change: no (same handler calls, same files).
- `main.js:438-492` (`inboxTab`). Behaviour change: yes (control type and ids only: pill pair to switch, ids `st-inbox-<x>-On` / `-Off` become `st-inbox-<x>`; same keys, same values written).
- `main.js:157-163` (`file`, `keysFile`: `file` deleted, `keysFile` kept), `:642-648` (`resolveRealPath`, kept for the Chat tab), `:650-707` (`loadPreviews`, `load`, `change`, `save`: deleted), `:1086-1330` and `:1353-1865` (native pages and their helpers: deleted). Behaviour change: yes (native pages gone).
- `main.js:1866-2024` (`render`: nav, footer, page switch, Esc). Behaviour change: yes (nav, Native settings entry style, update dot moves to it).
- Not touched: `profiles-dialog.js`, `agent-models.js`, `machine.js`, `machine-io.js`, `segment-rows.js`, `mod.json`, `gpui-kit.d.ts`, existing tests, `preview.png`, every other mod, `docs/tasks/plan-session-hibernate.spec.md`, the UI sweep plan and its files.
- Docs: `dg-settings/README.md:1-58`, `dg-settings/RECIPE.md` (whole file), root `README.md:31` and `:111`. Behaviour change: no (docs).

Prerequisites: HEAD `8c193b3` (`git rev-parse --short HEAD`, 2026-12-11). Local changes in owned paths: none in dg-settings (`git status --short dg-settings` is empty). `dg-changes/mods/dg-changes/look.js` is committed and tracked (`git ls-files`), and the UI sweep plan's directories (`dg-changes`, `dg-skills`, `dg-inbox`, `dg-prs`, `dg-tasks`) are clean; the only paths with local changes are `docs/tasks/plan-session-hibernate.spec.md` (modified) and `docs/tasks/archive/2026-12-remote-media-preview.md` (untracked), none owned. `git log --oneline -1 -- dg-settings/mods/dg-settings/main.js` shows `68a4399`, so every `main.js` range below was taken on the current file (re-checked 2026-12-11; if the log shows a newer commit, re-locate each range by method name). T2 copies look.js from HEAD (`git show HEAD:dg-changes/mods/dg-changes/look.js`, or the clean working file), and the copy test compares against the dg-changes file. Re-check with `git ls-files` before T2. Tools on PATH (`which`, 2026-12-11): `node`, `bun`, `herdr-app`, `rg`, `cmp`. Baseline 2026-12-11 (planner): `node --test` of the three existing dg-settings test files 13 pass, 0 fail; `herdr-app check dg-settings/mods/dg-settings` passed; V5 and V6 pass on the baseline (guards), V1, V2 (no copy test yet), V3, V4, V7 fail (they assert the new state); V8 fails as a whole, though some of its sub-patterns (`app\.settings`, `machine-io`, `diff layout`, `^## Remote machines`, `! rg dg-project-search`) already pass today. Open plans naming an owned path or overlapping: (1) `plan-visual-polish-explorer-skills-inbox` (draft): owns `dg-changes/mods/dg-changes/look.js` and `dg-changes/tests/look-copies.test.js`; its D2 rule "one look.js, copied byte for byte, edit the dg-changes copy" is followed here: this plan depends on its T1, copies the file unchanged and adds its own copy test inside `dg-settings/tests` (it does not edit that plan's test or file list); its D15 leaves Settings to wave 2, which this plan is; if its look.js text changes later, re-copy (V1 catches drift). (2) `plan-machine-follow` (checks pass, not closed): its check 12 pins `profilesOn\(` in `main.js`, `space-folders\.machine` in `profiles-dialog.js` and `machine-io` in `dg-settings/RECIPE.md`; its check 2 `cmp`s `dg-settings/mods/dg-settings/machine-io.js` (untouched); its checks 10 and 11 run the dg-settings tests and check; its check 3 greps root `README.md` (`## Remote machines`, `install.sh dg-tasks`, `herdr-mods/forge-helper`). Copied into V2, V4, V8. (3) `plan-session-hibernate` (checks pass): its check 6 pins `data/dg-session-restore` and `id: "sessions"` in `main.js`; its checks 3 and 4 run check and tests. Copied into V4 and V2. Its `.spec.md` is not touched. (4) `plan-browser-via-main-pc` (check 5 greps the browser section of root `README.md`) and `plan-powertools-learnings` (check 15: no `dg-project-search` in root `README.md`; it owns `dg-tasks` only otherwise): T3 edits only root `README.md:31` and `:111`. (5) `plan-project-search` (legacy, branch `feat/project-search`): it edited root `README.md` and `dg-settings/mods/dg-settings/main.js` (the ignore toggle, kept by V5); its branch-diff check is stale on this branch. (6) `plan-orca-top5` (legacy, branch `feat/orca-top5`): its last check `git diff --stat main -- ... dg-settings ...` is already non-empty on this branch (`68a4399` touched dg-settings); no textual overlap. (7) `plan-tasks-detail-look`: owns `dg-tasks` only (the Tasks look this plan imitates); nothing pinned here. `plan-git-diff`, `plan-unify-files-changes`: legacy, other branches; mention dg-settings only in prose.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Settings rework, part 1: delete native pages and dead code, new SECTIONS and `openSection`, nav with Native settings entry, Spaces page moved as is | high | mid | Modify `dg-settings/mods/dg-settings/main.js` | - | 1 | V3, V4, V5, V6 |
| T2 Settings rework, part 2: copy look.js and its test, restyle the mod pages and the nav, Spaces page in the Tasks look | medium | mid | Create `dg-settings/mods/dg-settings/look.js`; Create `dg-settings/tests/look-copy.test.mjs`; Modify `dg-settings/mods/dg-settings/main.js` | T1 | 2 | V1, V2, V5, V6, V7 |
| T3 Docs: dg-settings README and RECIPE, root README lines 31 and 111, dg-workbench-layout README and install.sh | medium | cheap | Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md`; Modify `README.md`; Modify `dg-workbench-layout/README.md`; Modify `install.sh` | T2 | 3 | V8 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-settings-rework.md` | T1, T2, T3 | 4 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-settings-rework.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: node --test dg-settings/tests/look-copy.test.mjs
V2: test -f dg-settings/tests/look-copy.test.mjs && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && node --test dg-settings/tests/agent-models.test.mjs dg-settings/tests/machine.test.mjs dg-settings/tests/segment-rows.test.mjs dg-settings/tests/look-copy.test.mjs && cmp dg-prs/mods/dg-prs/machine-io.js dg-settings/mods/dg-settings/machine-io.js
V3: ! rg -q '^  (async )?(look|keyboard|machines|loadMachines|machineAction|olderCore|machineRow|alerts|updates|privacy|report|layoutPicker|appearancePicker|themePicker|fontButton|fontList|preview|loadPreviews|change|save)\(' dg-settings/mods/dg-settings/main.js && ! rg -q 'option_as_alt|telemetry\(\)|app\.zoom_in|"machine", "ls"|settings\(\)|layout\.switch|app\.theme' dg-settings/mods/dg-settings/main.js && ! rg -q 'this\.button\(t, "st-native-settings"' dg-settings/mods/dg-settings/main.js && [ "$(rg -c 'run\("app\.settings"' dg-settings/mods/dg-settings/main.js)" = 1 ] && rg -Uq 'id\("st-native-settings"\)(.|\n){0,900}run\("app\.settings"\)' dg-settings/mods/dg-settings/main.js && rg -q 'id\("st-native-dot"\)' dg-settings/mods/dg-settings/main.js && rg -q '"Native settings"' dg-settings/mods/dg-settings/main.js && rg -q 'run\("app\.feedback"\)' dg-settings/mods/dg-settings/main.js
V4: rg -q 'id: "files"' dg-settings/mods/dg-settings/main.js && rg -q 'id: "usage"' dg-settings/mods/dg-settings/main.js && rg -q 'id: "tasks"' dg-settings/mods/dg-settings/main.js && rg -q 'id: "inbox"' dg-settings/mods/dg-settings/main.js && rg -q 'id: "sessions"' dg-settings/mods/dg-settings/main.js && rg -q 'id: "spaces"' dg-settings/mods/dg-settings/main.js && rg -q 'id: "chat"' dg-settings/mods/dg-settings/main.js && rg -q 'id: "git"' dg-settings/mods/dg-settings/main.js && ! rg -q 'id: "(look|keyboard|machines|alerts|updates|privacy)"' dg-settings/mods/dg-settings/main.js && rg -q 'profilesOn\(' dg-settings/mods/dg-settings/main.js && rg -q 'data/dg-session-restore' dg-settings/mods/dg-settings/main.js && rg -q 'space-folders\.machine' dg-settings/mods/dg-settings/profiles-dialog.js && rg -q 'selectProfile: p\.selectProfile' dg-settings/mods/dg-settings/main.js
V5: rg -q 'updateFilesSettings\(\{ accordion: !st\.accordion \}' dg-settings/mods/dg-settings/main.js && rg -q 'updateFilesSettings\(\{ followActive: !st\.followActive \}' dg-settings/mods/dg-settings/main.js && rg -q 'updateFilesSettings\(\{ materialIcons: !st\.materialIcons \}' dg-settings/mods/dg-settings/main.js && rg -q 'updateFilesSettings\(\{ closePreview: !st\.closePreview \}' dg-settings/mods/dg-settings/main.js && rg -q 'tabMaxWidth: Math\.max\(80, tabW - 10\)' dg-settings/mods/dg-settings/main.js && rg -q 'tabMaxWidth: Math\.min\(400, tabW \+ 10\)' dg-settings/mods/dg-settings/main.js && rg -q 'diffTint: Math\.max\(0, tint - 1\)' dg-settings/mods/dg-settings/main.js && rg -q 'diffTint: Math\.min\(30, tint \+ 1\)' dg-settings/mods/dg-settings/main.js && rg -q 'ignoreEverywhere: st\.ignoreEverywhere === false' dg-settings/mods/dg-settings/main.js && rg -q 'this\.resetIgnored\(cx\)' dg-settings/mods/dg-settings/main.js && rg -q 'this\.removeIgnored\(name, cx\)' dg-settings/mods/dg-settings/main.js && rg -q 'updateTasksSettings\(\{ timeoutMinutes: \w+' dg-settings/mods/dg-settings/main.js && rg -q 'updateTasksSettings\(\{ catchUpMinutes: \w+' dg-settings/mods/dg-settings/main.js && rg -q 'updateTasksSettings\(\{ notify: v \}' dg-settings/mods/dg-settings/main.js && rg -q 'updateUsageSettings\(\{ sysInterval: \w+' dg-settings/mods/dg-settings/main.js && rg -q 'updateUsageSettings\(\{ diskInterval: \w+' dg-settings/mods/dg-settings/main.js && rg -q 'updateUsageSettings\(\{ diskTop: \w+' dg-settings/mods/dg-settings/main.js && rg -q 'updateUsageSettings\(\{ \[d\.key\]: \w+' dg-settings/mods/dg-settings/main.js && rg -q 'stepValue\(d, st, -1\)' dg-settings/mods/dg-settings/main.js && rg -q 'stepValue\(d, st, 1\)' dg-settings/mods/dg-settings/main.js && rg -q 'setShared\("usage\.settings", out\)' dg-settings/mods/dg-settings/main.js
V6: rg -q '"asks\.enabled"' dg-settings/mods/dg-settings/main.js && rg -q '"asks\.plainText"' dg-settings/mods/dg-settings/main.js && rg -q 'sources\.\$\{k\}' dg-settings/mods/dg-settings/main.js && rg -q '"autoSeen"' dg-settings/mods/dg-settings/main.js && rg -q '"autoSeenSeconds"' dg-settings/mods/dg-settings/main.js && rg -q '"asks\.decisionsLog"' dg-settings/mods/dg-settings/main.js && rg -q '"retentionDays"' dg-settings/mods/dg-settings/main.js && rg -q 'set\(o, "notify", v\)' dg-settings/mods/dg-settings/main.js && rg -q 'updateInbox\(\(o\) => \{ if \(o\.profiles\) delete o\.profiles\[tg\.id\]; \}' dg-settings/mods/dg-settings/main.js && rg -q 'set\(o, `\$\{tg\.path\}\.agent`, a\)' dg-settings/mods/dg-settings/main.js && rg -q 'o\.autoResume = !autoOn' dg-settings/mods/dg-settings/main.js && rg -q 'h\.enabled = !on' dg-settings/mods/dg-settings/main.js && rg -q 'h\.idleMinutes = \w+' dg-settings/mods/dg-settings/main.js && rg -q 'updateChatState\(\{ enabled: !st\.enabled \}' dg-settings/mods/dg-settings/main.js && rg -q 'cliIntercept: !st\.cliIntercept' dg-settings/mods/dg-settings/main.js && rg -q 'run\("mod\.open", \{ name: "new-chat" \}\)' dg-settings/mods/dg-settings/main.js && rg -q 'setShared\("space-folders\.settings", next\)' dg-settings/mods/dg-settings/main.js && rg -q 'data/space-folders/settings\.json' dg-settings/mods/dg-settings/main.js && rg -q 'this\.profilesCtrl\.render\(cx\)' dg-settings/mods/dg-settings/main.js && rg -q 'this\.profilesCtrl\.ensureLoaded\(cx\)' dg-settings/mods/dg-settings/main.js
V7: rg -q 'from "\./look\.js"' dg-settings/mods/dg-settings/main.js && rg -q 'header\(t, \{' dg-settings/mods/dg-settings/main.js && rg -q 'caption\(t, ' dg-settings/mods/dg-settings/main.js && rg -q 'cardRow\(t, ' dg-settings/mods/dg-settings/main.js && rg -q 'segmented\(t, "st-files-diff-layout"' dg-settings/mods/dg-settings/main.js && rg -q 'updateFilesSettings\(\{ diffLayout: v \}' dg-settings/mods/dg-settings/main.js && rg -q 'segmented\(t, "st-tasks-timeout"' dg-settings/mods/dg-settings/main.js && rg -q 'segmented\(t, "st-sidebar"' dg-settings/mods/dg-settings/main.js && rg -q 'set\(o, path, !on\)' dg-settings/mods/dg-settings/main.js && ! rg -q '\[\[true, "On"\], \[false, "Off"\]\]' dg-settings/mods/dg-settings/main.js && ! rg -q '^  (heading|button)\(' dg-settings/mods/dg-settings/main.js && ! rg -q 'const (pill|layoutPill) = ' dg-settings/mods/dg-settings/main.js
V8: rg -q 'Native settings' dg-settings/README.md && rg -q 'app\.settings' dg-settings/RECIPE.md && rg -q 'look\.js' dg-settings/RECIPE.md && rg -q 'machine-io' dg-settings/RECIPE.md && rg -q 'Spaces' dg-settings/RECIPE.md && rg -qi 'diff layout' dg-settings/RECIPE.md && ! rg -q 'Keyboard \(macOS only\)' dg-settings/README.md dg-settings/RECIPE.md && ! rg -q 'replacing the native one' README.md && rg -q 'Native settings' README.md && ! rg -q 'Settings > Look' README.md && rg -q '^## Remote machines' README.md && ! rg -q 'dg-project-search' README.md && ! rg -q 'Settings > Look' dg-workbench-layout/README.md install.sh
```

The session runs checks with `bash -c` from the repo root. Copies of earlier checks: V2's `herdr-app check` and test run = plan-machine-follow checks 10 and 11 and plan-session-hibernate checks 3 and 4; V2's `cmp` = the dg-settings part of plan-machine-follow check 2; V4's `profilesOn\(` and `space-folders\.machine` = plan-machine-follow check 12 (part); V4's `id: "sessions"` and `data/dg-session-restore` = plan-session-hibernate check 6; V8's last two = plan-machine-follow check 3 (part) and plan-powertools-learnings check 15 (part). V5 and V6 pass on the baseline (planner, 2026-12-11): they guard that the restyle keeps each save call (same key, same value; the value variable may be renamed, D7).

## Decisions (full)

- **D1 Native = the six pages Herdr's own Settings has.** `~/.config/herdr-app/frame/settings/main.js:10-15` lists look, keyboard (macOS), machines, alerts, updates, privacy, the same ids as `dg-settings/mods/dg-settings/main.js:38-41,49-50`. Its Look has every row ours has (font weight `:646`, cell width and scroll speed `:651-652`, appearance `:469-473`, layouts `:333`), its Keyboard `option_as_alt` (`:684-696`), its Alerts the sounds (`:968-979`). The only row of ours on our Look page is "Spaces list style" (`main.js:1331-1351`, writes `space-folders.settings` and `data/space-folders/settings.json`; the native file has no "sidebar" or "space-folders", `rg`, 2026-12-11). Deleting the copies loses no setting.
- **D2 Native settings entry = `run("app.settings")`.** Herdr documents `app.settings {section?}` (`~/.config/herdr-app/AGENTS.md:890-891`); Settings already calls it from a footer button (`main.js:1962-1965`). It stays a footer item under the nav, drawn like a nav row: icon `WC + "settings.svg"`, label "Native settings", a dim `↗` at the right, tooltip "Herdr's own settings: Look, Keyboard, Machines, Alerts, Updates, Privacy", and the 7 px accent dot (`.id("st-native-dot")`; the old Updates row's dot, `main.js:1878`, `:1917`) when an update is ready. The row has `.id("st-native-settings")` (V3 pins both). Click: `this.close(); run("app.settings");` as today. "Send feedback" stays below it, same shape, icon `WC + "square-pen.svg"`.
- **D3 One page per mod, ids kept.** `SECTIONS` becomes, in order: `files` "Files & Explorer" (`WC + "files.svg"`; dg-changes, dg-files, dg-file-view, dg-tabs read `files-tabs.settings`), `usage` "Status bar" (`WC + "panel-bottom.svg"`; dg-status-bar), `tasks` "Tasks" (`mods/dg-tasks/tasks.svg`), `inbox` "Inbox" (`mods/dg-inbox/inbox.svg`), `sessions` "Sessions" (`WC + "terminal.svg"`; dg-session-restore), `spaces` "Spaces" (`WC + "sidebar.svg"`; dg-spaces), `chat` "Herdr Chat" (`frame/welcome/messages.svg`; Ctrl+T between new-chat and dg-new-tab), `git` "GitHub & Bitbucket" (`mods/dg-prs/pull-request.svg`; dg-prs). The Spaces page holds one row on purpose: that row (`Spaces list style`) has to live somewhere once the native Look page is gone. Existing ids stay because callers pass `section: "git"` (`dg-prs/mods/dg-prs/main.js:57-61`, `dg-spaces/mods/dg-spaces/main.js:1008`, `:1690`) and plan-session-hibernate pins `id: "sessions"`. No caller passes a native id (explorer-2); an unknown or native id opens the default page.
- **D4 Default page `files`, and the opened page loads.** Today `init` loads only `load()` (the native Look data), `loadChatState()` and, when `section` is `machines` or `sessions`, the `machines` or `sessions` loader (`main.js:132-139`), and the other pages load on nav click (`:1905-1912`), so opening with `section: "files"` showed defaults until a click. One method `openSection(id, cx)` (sets `this.section`, runs that page's loader exactly as `:1905-1912` do, minus machines) serves `init` and the nav click. `sidebarStylePicker` reads the in-memory `shared("space-folders.settings")`, filled only by `Spaces.init` in `dg-spaces/mods/dg-spaces/main.js:355-358` (it reads `data/space-folders/settings.json` once when the shared value is still `undefined`, when the sidebar view starts), nothing in Settings fills it; if the sidebar has not started or the read is pending when the page draws, the picker shows the default "tree". So the Spaces page has its own loader, run by `openSection("spaces")`: if `shared("space-folders.settings") === undefined`, read that file and `setShared` it (errors ignored, `{}` on empty); the `git` page keeps `profilesCtrl.ensureLoaded`; `machines` loading goes away with the page.
- **D5 Shared look.js, copied, not edited.** Follows the UI sweep plan's D2 (one source in `dg-changes`, byte copies, a test). Settings adds its own test file in `dg-settings/tests` (node:test, like the other three there) comparing its copy to the dg-changes source, so neither plan edits the other's files. Settings-only controls stay local methods: `toggle` (36x20 switch, `main.js:842-855`), `stepper` (`:815-840`), `inboxDropdown`, `inboxRange`.
- **D6 Page anatomy (Tasks look).** Body padding 28/22 as today. Top: `header(t, { icon, title, subtitle, border: false })` with the nav icon and a subtitle naming what it configures (D3 list; Tasks adds `· <machine>` when `this.tasksOn`). Literal subtitles: Files & Explorer "Folder tree, file tabs, the Diff view and ignored names"; Status bar "What the bottom bar shows and how often it samples"; Tasks "Time limit, catch-up and notifications of runs"; Inbox "Asks, the detection model and what the Inbox lists"; Sessions "Resume and hibernate Claude sessions"; Spaces "How the space sidebar is listed"; Herdr Chat "Native chat for AI agents and the Ctrl+T key"; GitHub & Bitbucket has no header (D10). Then per group a `caption(t, "<Group>", 0, { px: 2 })` and one card: `cardRow(t, "<id>-card", { col: true, hover: false }).mx(0).px(14).py(2).gap(0)` holding rows with a 1 px `t.border` divider between rows (none after the last). Row: title 13.5 px `font_medium`, about 12 px `t.dim` line-height 17 px, control at the right (`row(t, title, about, control)` keeps its signature, loses its bottom border). Errors: a tinted banner (`tint(t.ansi1, "1a")` background, `t.ansi1` text, rounded 7) above the cards, same text. Footer: the dim "Settings file: …" line as today.
- **D7 Choice controls.** Single choices become `segmented(t, "<old id prefix>", options, value, (v, cx) => <same call>)` (the callback's value parameter is named exactly `v`, so V5 and V6 match the value with `\w+`; the `notify: v` and `diffLayout: v` pins stay literal) so option ids stay (`st-files-diff-layout-auto`, `st-tasks-timeout-60`, `st-sidebar-tree`, …). No `o.id` is needed: every option id today is `<prefix>-<value>`, which is `segmented`'s default `${id}-${o.value}`. Prefixes: `st-files-diff-layout`, `st-tasks-timeout`, `st-tasks-catch` (values -1, 30, 120, 360, 720, 1440; `st-tasks-catch--1` stays), `st-tasks-notify`, `st-${seg.id}-${d.key}` (Status bar choice descriptors), `st-sys-int`, `st-disk-int`, `st-disk-top`, `st-inbox-notify`, `st-inbox-autoseen-s`, `st-inbox-ret`, `st-sess-idle`, `st-sidebar`. Applies to: Diff layout, Tasks time limit, catch-up and notifications, Status bar choice descriptors, refresh, folder scan and folders listed, Inbox toasts, seen after and retention, Sessions idle, Spaces list style. Inbox On/Off pill pairs (`main.js:447`) become switches: `const on = get(path, d); this.toggle(t, id, on, (_e, cx) => this.updateInbox((o) => set(o, path, !on), cx))`; the handler writes the explicit value drawn at render (`on` read once in the same render), as the pill pair did, never a fresh read; same keys, same values saved; the ids `st-inbox-<x>-On` / `-Off` become the switch id `st-inbox-<x>`. Inbox per-profile agent choices (Use default, Claude Code, Antigravity) use look.js `pill` with today's ids and handlers. The local `pill` / `layoutPill` builders and the `heading` and `button` methods are deleted; buttons use look.js `button(t, id, label, (cx) => …)`.
- **D8 Nav (restyled in T2; T1 keeps today's nav look).** 212 px column, `t.chrome` background (fallback `t.background`), right border. Top: `tile(t, WC + "settings.svg", t.accent, 26, 14)` + "Settings" (14 px semibold) + "Your mods" (11 px dim). Items: 32 px rows, 15 px icon, 13 px label; chosen: `t.selected` background, accent icon, foreground text; hover `t.hover`. Spacer, 1 px divider, then the two footer rows (D2).
- **D9 Dead code goes with the pages.** Deleted: native page methods and helpers (`preview`, `layoutPicker`, `appearancePicker`, `themePicker`, `fontButton`, `fontList`, `look`, `keyboard`, `loadMachines`, `machineAction`, `olderCore`, `machineRow`, `machines`, `alerts`, `updates`, `report`, `privacy`), `file`, `load`, `change`, `save`, `loadPreviews`, their state fields (`picking`, `filter`, `fontInput`, `renameInput`, `person`, `raw`, `broken`, `previews`, `previewsOf`, `showData`, `machine*`, `asked`), both timers (`main.js:142-154`), the `overlay.close` / `picking` / `machineEdit` branches of `render`, the constants `LOOKS`, `APPEARANCES`, `DEFAULT_FONT`, `DEFAULT_UI_FONT`, and every import left unused (`hc`, `themes`, `fonts`, `telemetry`, `settings`, `layouts`, `playSound`, `window`, `image`, `Popup` if unused). Kept: `resolveRealPath` and `keysFile` (Chat tab), `updates` (D2 dot), `run`, `closeOverlay`. Esc closes the dialog.
- **D10 GitHub & Bitbucket untouched inside.** The page still renders `this.profilesCtrl.render(cx)` full height without the page header (it has its own rail); `profiles-dialog.js` (1533 lines, pinned by plan-machine-follow check 12) is not edited.

## Alternatives considered

- **Keep native pages as a collapsed "Herdr" group:** rejected by default (Gate B/C); copies drift from Herdr's own (the native file already differs, e.g. its `appearancePicker` is a segmented control, `frame/settings/main.js:469-470`), and they mix the two setups the request separates.
- **One deep link per native page:** Gate B; six rows of links add little over one entry whose dialog has its own nav.
- **Segmented top nav instead of the left nav:** rejected; eight items at 900 px wrap, and the GitHub & Bitbucket editor needs full height.
- **Search box:** rejected; eight pages, each under about 15 rows (`main.js` page bodies), the nav already shows them all.
- **Local helpers in main.js:** rejected; contradicts the UI sweep plan's D2 and drifts.
- **Edit the UI sweep plan's copy test to add dg-settings:** rejected; it is that plan's file (the request forbids editing it), so the test lives in `dg-settings/tests`.
- **Split main.js per page:** rejected; more files, no gain for a one-dialog mod; deletion already halves it [UNVERIFIED: `wc -l` after T1].

## Non-goals

`profiles-dialog.js` restyle; any new setting (Skills auto-archive stays in the Skills panel); changing a saved key, file path, default or clamp; `mod.json` size; `preview.png`; the native Settings itself; key bindings.

## Risks

- Ctrl+, opens Files & Explorer; layouts, themes, fonts, machines and updates need one more click (Native settings).
- GitHub & Bitbucket keeps its older look beside restyled pages (D10).
- Accepted gap, not owned: the comment at `dg-spaces/mods/dg-spaces/main.js:20` may still name the old Settings Look page.
- If the UI sweep plan's look.js text changes later, V1 fails until re-copied.
- `cardRow(...).mx(0)` overriding the helper's margin relies on later style calls winning [UNVERIFIED: Manual step 1].

## Rollback

`git revert` the task commits (not `git checkout 68a4399`).

## Context

- Settings: `dg-settings/mods/dg-settings/main.js:37-51` `SECTIONS`; `:71-155` `init`; `:221-285` `usageTab`; `:438-492` `inboxTab` (On/Off pairs `:447`); `:524-542` `sessionsTab`; `:569-598` `ignoredNames`; `:775-855` pieces; `:859-915` `herdrChat`; `:919-1024` `filesTab` (Diff layout `:1001-1008`, from `68a4399`); `:1028-1082` `tasksTab`; `:1086-1352` Look helpers (`sidebarStylePicker` `:1331-1351`); `:1353-1865` native pages; `:1866-2024` `render` (Native settings button `:1962-1965`, update dot `:1917`).
- Docs: `dg-settings/README.md:5` ("replaces the native Settings window"), `:39-50` Usage; `dg-settings/RECIPE.md:9-14`, `:21`, `:31-41`; root `README.md:31`, `:111`.
- Native: `~/.config/herdr-app/AGENTS.md:890-891` (`app.settings {section?}`); `~/.config/herdr-app/frame/settings/main.js:10-15` (sections); `~/.config/herdr-app/keys.json:52` (`ctrl-,` → `mod.open:dg-settings`).
- Callers: `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:44` (no props); `dg-prs/mods/dg-prs/main.js:57-61`, `dg-spaces/mods/dg-spaces/main.js:1008`, `:1690` (`section: "git"`, `selectProfile`, 900x640).
- Tasks look: `dg-tasks/mods/dg-tasks/main.js:612-660` (button, iconButton, segmented, meta), `:769` section caption, `:844`, `:864` card rows (rounded 9, border, `t.surface`).
- UI sweep plan: `docs/tasks/plan-visual-polish-explorer-skills-inbox.md:13` (shared file), `:65`, `:173` (Settings in wave 2), `:219-368` (look.js text), `:373-391` (its copy test).
- Icons (listed 2026-12-11): `~/.config/herdr-app/mods/workspace-chrome/` has `files.svg`, `panel-bottom.svg`, `terminal.svg`, `sidebar.svg`, `settings.svg`, `square-pen.svg`; `~/.config/herdr-app/frame/welcome/messages.svg` exists.
- Native parity (read 2026-12-11; ours `main.js:1494-1710` machines, `:1736-1798` updates, `:1802-1862` privacy; native `frame/settings/main.js:705-981` machines, `:985-1068` updates, `:1074-1131` privacy). Machines, ours vs native: heading and subtitle, This computer, one row per machine (Update, Rename, Remove, login copy, logout warning), Reading machines, No other machines, errors, Add a machine: same in both; native adds the WSL picker and Restart (Windows only). Updates, ours: Herdr row (What's new, Restart to update, per-row Check now), herdr-core row (Check now, Try again, Update herdr-core), closing sentence "Herdr looks for both every hour..."; native: Update mode (Automatic, Notify only, Off), Check for updates row, Herdr row (What's new, Download, Restart to update), herdr-core row. Ours has and native lacks: the per-row Check now buttons and the closing sentence (Open question, default: drop). Privacy: Share anonymous usage data, What we send, queued, draft and last-sent reports: same in both.

## Task detail

### T1 Settings rework, part 1: delete, nav, Native settings entry

Read the Context lines of `main.js` first, then D1-D4, D9.

1. `main.js`: add `const WC = "mods/workspace-chrome/";` after the imports (D2 and the nav icons use it; T2 removes this line when it imports `WC` from `./look.js`, so T1 leaves the dialog working on its own). Header comment → `// Settings for this repo's mods (one page per mod); Herdr's own settings open from "Native settings" (app.settings).` `SECTIONS` per D3 (no native ids); `init` and `openSection` per D4 (default `files`).
2. Delete per D9 (native page methods and helpers, `file`, `load`, `change`, `save`, `loadPreviews`, state fields, both timers, the `overlay.close` / `picking` / `machineEdit` branches, constants, unused imports). Keep `resolveRealPath`, `keysFile`, `updates`, `run`, `closeOverlay`.
3. Add a Spaces loader to `openSection` (D4: when `shared("space-folders.settings")` is `undefined`, read `data/space-folders/settings.json` and `setShared` it, as `Spaces.init` does) and move `sidebarStylePicker` unchanged into `spacesTab(t)`: `this.heading(t, "Sidebar")` and `this.row(t, "Spaces list style", "Tree: a header per worktree, a split tab one pane per line. Compact: one line per tab, a split tab's panes as icons, a worktree's branch on the right.", this.sidebarStylePicker(t))`; the page switch in `render` calls it for `spaces`. T2 restyles it.
4. `render`: nav items from `SECTIONS`, click calls `openSection`; the footer `this.button(t, "st-native-settings", ...)` becomes a nav-style row per D2 (`.id("st-native-settings")`, the dot `.id("st-native-dot")`, click `this.close(); run("app.settings");`), "Send feedback" a row of the same shape; the `git` page as D10. The nav keeps today's look until T2.
5. Run V3, V4, V5, V6 and `herdr-app check dg-settings/mods/dg-settings`.

### T2 Settings rework, part 2: look.js copy and the Tasks look

Read D5-D8, then the Context lines of `main.js`.

1. `cp dg-changes/mods/dg-changes/look.js dg-settings/mods/dg-settings/look.js` (stop and report if the source is missing). Create `dg-settings/tests/look-copy.test.mjs` with exactly:

```js
// look.js is a byte copy of dg-changes/mods/dg-changes/look.js (the source); never edit it here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/look.js`, import.meta.url), "utf8");

test("dg-settings keeps an identical copy of dg-changes look.js", () => {
  assert.equal(read("dg-settings"), read("dg-changes"));
});
```

2. `main.js`: delete the local `const WC = ...` from T1 and import from `./look.js` only the names used (expected: `WC`, `tint`, `tile`, `header`, `segmented`, `pill`, `caption`, `cardRow`, `button`).
3. Spaces page (`spacesTab`): card "Sidebar", row "Spaces list style" with today's text, its control `segmented(t, "st-sidebar", [{ value: "tree", label: "Tree" }, { value: "compact", label: "Compact" }], cur, (v, cx) => pick(v, cx))`, `pick` unchanged.
4. Restyle every page per D6 and D7; the nav per D8; the footer rows keep their T1 shape. Groups and rows:
   - Files & Explorer: "Tree" (Close other folders when opening one; Follow the active file tab; Material file icons), "Tabs" (Close preview tabs when switching; Tab title max width), "Diff" (Diff highlight opacity; Diff layout: `segmented(t, "st-files-diff-layout", [{ value: "auto", label: "Auto" }, { value: "unified", label: "Unified" }, { value: "split", label: "Split" }], st.diffLayout ?? "auto", (v, cx) => this.updateFilesSettings({ diffLayout: v }, cx))`), "Ignored names" (Use the ignore list in Search and Files, then `ignoredNames` inside the same card, its own top border removed).
   - Status bar: "Items" (Computer name, Branch & PR, Agents, the generated item segments, Pull requests, System monitor, Media player), "Usage gauges" (the per-segment `settingRow` groups), "System monitor" (the `grid2` cells, Refresh every, Top processes in popup, Sparklines in popup, Folders listed, Folder scan every; `group` dimming kept).
   - Tasks: "Runs" (Time limit per run, Catch-up window, Notifications).
   - Inbox: "Asks" (Ask cards, Detect plain-text questions), "Agent and model for detection" (one chooser row per target), "What the Inbox shows" (Agents, Asks, PR alerts, Task runs, Toasts, Mark info as seen, Seen after, Decisions log, Keep seen and dismissed).
   - Sessions: "Resume" (Resume sessions after restart), "Hibernate" (Hibernate idle sessions, Idle for).
   - Herdr Chat: "Herdr Chat" (Enable Herdr Chat, Open chat from terminal commands, Chat launcher), then the status, the error and the "Active Ctrl+T" line.
   Keep every text, id prefix and save call (same key and value; the callback value is named `v`, D7); V5 and V6 list the calls that must stay.
5. Run V1, V2, V5, V6, V7.

### T3 Docs

Rewrite to match `main.js` after T2 (read its `SECTIONS`, `render` and page methods, not the whole file): `dg-settings/README.md` intro (Settings for the dg-* mods; Herdr's own settings via "Native settings"), Quick start step 3 (pick a page, e.g. Files & Explorer), Usage (pages D3, Native settings entry, Spaces page, Diff layout pills, machine dropdown line kept, section ids), Requirements (drop `hc` Machines and writes to `settings.json`). `dg-settings/RECIPE.md`: "What you see" (nav D8, page anatomy D6, controls D7, pages and groups T2 step 4), "How it behaves" (default `files`, `openSection`, Native settings `app.settings`, update dot, no `settings.json` writes, no layout/theme/zoom/update commands), "Built from" (add `look.js`: "byte copy of `dg-changes/mods/dg-changes/look.js`, checked by `tests/look-copy.test.mjs`; never edit it here"; keep the `machine-io.js` line; trim imports, commands, icons, programs and files to what remains), "Watch out" and "Done when" (drop native-only items; Done when opens on Files & Explorer). Root `README.md:31` → "A modal Settings for these mods with a left nav; Herdr's own settings open from its Native settings entry"; `:111` → "pick `dg-workbench-layout` in Herdr's own Settings, on its Look page (Ctrl+, then Native settings)" (no literal `Settings > Look`, V8 forbids it). `dg-workbench-layout/README.md:12` (step 2) and `install.sh:71` (the echo) say the same: pick the layout in Herdr's own Settings (Ctrl+, then Native settings, Look page), no literal `Settings > Look`. Run V8.

## Tests

- T1: V3 (native pages and their commands gone; the Native settings row, its dot, feedback kept; the old `this.button` entry gone), V4 (every page id, no native id, earlier pins), V5 and V6 (each save call unchanged; they pass on the baseline).
- T2: V1 (copy identical; edge: fails when the source changes), V2 (Herdr check and the three existing test files plus the new one; `machine-io.js` copy untouched), V5 and V6 again, V7 (new look present, old builders gone; edge: the Inbox switch writes the inverse of the value drawn at render, `!on`).
- T3: V8 (docs name the entry, look.js, machine-io, Spaces, Diff layout; no Keyboard section; root README updated, no `Settings > Look`, its pinned sections kept).

## Manual steps

1. Ctrl+, in a dark theme: the dialog opens on Files & Explorer; nav shows eight items, then Native settings and Send feedback; cards have even margins (checks the `cardRow` margin override). Repeat in a light theme.
2. On each page change one setting and check its file (`~/.config/herdr-app/data/<mod>/settings.json`) or effect: Files diff layout Split, Status bar refresh 5s, Tasks catch-up 6 h, Inbox Ask cards off and on, Sessions idle 20 min, Spaces Compact (sidebar changes live), Herdr Chat toggle (`keys.json` `ctrl-t`).
3. GitHub & Bitbucket: open from the PRs panel's settings button: the page opens with that profile selected.
4. Native settings: Herdr's own Settings opens and the dialog closes; with an update pending, the dot shows on that row.
5. Esc closes the dialog.

## Todo

- [x] T1 Settings rework, part 1 (V3, V4, V5, V6)
- [x] T2 Settings rework, part 2 (V1, V2, V5, V6, V7)
- [x] T3 Docs (V8)
- [ ] Manual steps 1-5 (live)

## As built

Planner: opus/high, 197700 tokens, explorers 6, follow-ups 0, consult 0, plan-review 1/9/- (round 1) then 6 majors (round 2) fixed without re-review

Deviations (validated by checks only, NOT tested live):
- Gate answer: A (single Native settings entry, copies deleted); the Native Updates "Check now" rows and hourly-check sentence were not kept (user: "mantem sem Check now").
- T1 defined a local `const WC` that T2 removed when it imported `WC` from `./look.js`.
- T2: the local `tint` in `filesTab` shadows the imported `tint` (valid JS; V5 needs that name); the "Usage gauges" card is skipped when empty; "Ignored names" keeps its inner title.
- T3: install.sh shellcheck SC2155 warnings at :50 and :65 are pre-existing, not touched; the `dg-spaces/mods/dg-spaces/main.js:20` comment still says "Settings -> Look" (accepted gap).
- Person still to do: Manual steps (live), `git pull` of this branch in the Windows clone.


## Baseline
```text
8c193b32e178690557d4245b850a14832c6f194e
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-settings-rework.md
```
