# Plan: Git groups Changes and PRs, pages open as tabs, Spaces gets a pin

Status: draft, waiting for approval (2026-12-11).

## Goal

Three changes. Git: the rail lists Spaces, Files, Git, Tasks, Inbox, then Dashboard, Usage, Skills; Git holds Changes, History and PRs behind one chip row, with a PR pin on the rail and the PRs chip. Page tabs: pages open as closable tabs beside terminals. Spaces pin: Spaces shows a pin when agents need you.

## Approach

The rail stays the one owner of what is shown; other mods draw and ask it.

- No live spike: the rail spike already tried every layout move used here; live behaviour is checked by hand.
- Git keeps two side-bar panels, Changes and PRs, both drawing the same chip row on top. Alternative, one mod draws it: a stack shows one child, so the row would vanish.
- Files stays in the Changes panel; the rail now remembers Files across restarts. Alternative, a second Changes copy: doubles git polling.
- The status bar publishes the PR pin count; Agents publishes the Spaces count.
- The tab bar moves above the page area and draws page tabs; the rail keeps the open list. Alternative, real Herdr tabs: per space, no full-page look.
- `ctrl-w` closes the page in front, else the active tab. Alternative, unchanged: it would close the hidden terminal tab.

## Steps

- T1 Rail: Git item, pins, page tab list, keys, layout
- T2 Git chip row in Changes and PRs; PR pin count
- T3 Tab bar draws, selects and closes page tabs
- T4 Agents publishes the count of agents needing you
- T5 READMEs and tour; previous rail plan archived

## Tests

- V1 Rail, layout and keys tests pass; keys synced.
- V2 Chip, look copy and PR count tests pass.
- V3 Page tab tests pass.
- V4 Agent attention tests pass.
- V5 Docs current; old plan archived; all suites pass.
- Manual: rail clicks, tooltips, keys, `ctrl-w`.
- Manual: Git chips, both pins, status bar PR button.
- Manual: open, refocus and close page tabs.
- Manual: Spaces pin shows and hides.
- Manual: panel widths; earlier alerts, usage, dashboard, pins steps.

## Risks

- `ctrl-w` goes through the rail: without the rail mod it stops closing tabs.
- Other open plans edit the same Changes, tab bar, keys, rail and look files: merge conflicts.

## Open questions

- Assumed (page tabs): pages open as tabs in the tab bar, close like file tabs (× or `ctrl-w`); reopening focuses the tab; closing the last returns to your terminal tab. Default: yes.
- Assumed (Spaces pin): the Spaces pin counts blocked or finished-unseen agents, hidden while Spaces is open over Terminals. Default: yes.
- Keep open page tabs across restarts? Default: no.
- `ctrl-space 9` opens Git on PRs? Default: yes.
- Archive the previous rail plan, moving its manual steps here? Default: yes.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `herdr-app` = its CLI (`check <mod dir>` prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; layout = the JSON tree `setup/main-folders.json`, copied byte for byte to `dg-workbench-layout/layouts/dg-workbench-layout.json` by `tools/sync-layout.sh` (which also writes `dg-workbench-layout/keys.json` from `setup/keys.json`); `.state` = Herdr's per-layout click state (stack picks, sizes, hidden); stack = a layout node showing one child, switched by `layout.select {stack, child}`; rail = the 44 px block `rail` drawn by dg-nav; side bar = the column `sidebar` holding the stack `sidebar-body` (children `spaces`, `changes`, `prs`, `tasks`, `inbox`); side id = a value of `nav.view.side` (`spaces`, `files`, `changes`, `prs`, `tasks`, `inbox`); rail item = an icon on the rail (`spaces`, `files`, `git`, `tasks`, `inbox`, `dashboard`, `usage`, `skills`); Git = the rail item grouping side ids `changes` and `prs`; page = `dashboard`, `usage` or `skills`, a child of the main-area stack `views` (with `terminals`); page tab = a tab-bar entry for an open page, drawn by dg-tabs; `nav.view` = the shared key dg-nav writes; `prs.count` = the new shared key with the PR pin count (T2); `agents.attention` = the new shared key with the agents needing the person (T4); `forge.state` = the shared PR state dg-status-bar writes (`prs`, `summaryByProfile`, `byBranch`); `dg-changes.ask` = the shared key `{mode, at}` that asks dg-changes for a mode; `look.js` = the shared look helpers (it reads `style()`, the Style page settings), source `dg-changes/mods/dg-changes/look.js`, byte copies in dg-skills, dg-inbox, dg-prs, dg-settings, dg-spaces, dg-nav and dg-workspace-chrome (7 copies, 8 files with the source; `dg-changes/tests/look-copies.test.js` and the `look-copy.test.mjs` of dg-settings and dg-spaces guard them); git chip row = the segmented control Changes · History · PRs; pin = the red count pill dg-nav already draws on Inbox (`badgeOf` in `dg-nav/mods/dg-nav/main.js:118-121`: `min_w(14).h(14).px(3)`, `text_size(9.5).font_semibold()`, `bg(t.ansi1)`); `rail.state` = a dg-nav `localStorage` key; `shared("space-folders.profile")` = the active profile id (a string), or `null` for all profiles, written by dg-spaces (`dg-spaces/mods/dg-spaces/main.js:384-386` at start from `localStorage`, `:750` on a pick) and cleared by dg-settings (`dg-settings/mods/dg-settings/profiles-dialog.js:385`); `window_drag: true` = layout node property that makes an empty part of the block drag the window; controls inside opt out with `.on_mouse_down("left", stop_propagation)` (`~/.config/herdr-app/AGENTS.md:316-318`); icon paths such as `mods/dg-prs/pull-request.svg` = relative to the Herdr data folder, as in the other mods' `svg("mods/...")` calls, not the repo root; rail spike = `docs/research/rail-spike.md`; `install.sh` = the repo script that links the repo layout into `~/.config/herdr-app/layouts/`; old plan = `plan-openbot-rail`; plan stems (plan-openbot-rail, plan-rail-style, plan-exec-limit, plan-visual-polish-explorer-skills-inbox, plan-spaces-picker, plan-settings-rework, plan-machine-chips, plan-perf-resources, plan-quick-open-files-tab, plan-powertools-learnings, plan-machine-follow, plan-orca-top5, plan-session-hibernate, plan-unify-files-changes, plan-tasks-detail-look, plan-workflow-canvas, plan-project-search, plan-session-restore, plan-browser-via-main-pc, plan-git-diff) = files `docs/tasks/<stem>.md` (plan-session-hibernate and plan-unify-files-changes also have a `.spec.md`).

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (PR #13 open), HEAD `092d260`. The work joins PR #13.

Changed ranges at `092d260` (workers find each by its text; line numbers are a guide):
- T1: `dg-nav/mods/dg-nav/nav.js:1-127` and `dg-nav/mods/dg-nav/main.js:1-135` (reworked; the rail pin `badgeOf` at `:118-121` moves its corner from `rounded(7)` to `rounded(style().r(7))`), `dg-nav/tests/nav.test.mjs`, `dg-nav/tests/layout.test.mjs:75-99` (work and terminals tests) and its key assertions; `setup/main-folders.json:130-158` (`work`, `views` → `terminals`: the `tabs` block moves out of `terminals` to be `work`'s first child) and its copy `dg-workbench-layout/layouts/dg-workbench-layout.json`; `setup/keys.json:51-60` (`ctrl-space`) and `:65-76` (`ctrl-w`, `ctrl-shift-w`) and their copy `dg-workbench-layout/keys.json`; `dg-nav/README.md:40-75`, `dg-nav/RECIPE.md:1-71`, `dg-workbench-layout/README.md:42-50`, `dg-workbench-layout/RECIPE.md:28`, `:51`. Behaviour change: yes.
- T2: `dg-changes/mods/dg-changes/look.js:75-96` (`segmented`: doc comment `:75-80`, function `:81-96`; it gets one `badge` line and a condition on its `count` line at `:92`) and its 7 byte copies (dg-skills, dg-inbox, dg-prs, dg-settings, dg-spaces, `dg-nav/mods/dg-nav/look.js`, `dg-workspace-chrome/mods/dg-workspace-chrome/look.js`); `dg-changes/mods/dg-changes/main.js:1405-1437` (header and mode chip row); `dg-prs/mods/dg-prs/main.js:283-314` (header and filter row); `dg-status-bar/mods/dg-status-bar/main.js:878-905` (`prSummary` at `:881-903` reads its totals from the new `prTotals` and derives `alert`); docs `dg-changes/README.md:44-48`, `:56`, `dg-changes/RECIPE.md`, `dg-prs/README.md`, `dg-prs/RECIPE.md`, `dg-status-bar/README.md`, `dg-status-bar/RECIPE.md` (one paragraph each). Behaviour change: yes.
- T3: `dg-tabs/mods/dg-tabs/main.js:202-287` (`item`: active state and click), `:319-321` (the scroll strip gets page tabs); `dg-tabs/README.md:7`, `dg-tabs/RECIPE.md` (a page tab section). Behaviour change: yes.
- T4: `dg-agents/mods/dg-agents/main.js:230-257` (`publishAlerts`; the new publish goes above the early return at `:254`); `dg-agents/mods/dg-agents/alerts.js` (one new export); `dg-agents/tests/alerts.test.mjs` (new tests; 9 today); `dg-agents/README.md`, `dg-agents/RECIPE.md` (shared keys). Behaviour change: yes.
- T5: `README.md:7`, `:27-28`, `:44-47`; `dg-dashboard/README.md:5`, `:10`; `dg-dashboard/RECIPE.md:3`, `:7`; `dg-usage/README.md:3`, `:10`; `dg-usage/RECIPE.md` (only lines hit by the doc rule); `dg-skills/README.md:5`, `:15`, `:41`; `dg-skills/RECIPE.md:3`, `:96`; `docs/tasks/plan-openbot-rail.md` moved to `docs/tasks/archive/2026-12-openbot-rail.md`. Behaviour change: no.
- New files: `dg-changes/mods/dg-changes/git-chips.js`, `dg-prs/mods/dg-prs/git-chips.js` (byte copy), `dg-changes/tests/git-chips.test.mjs`, `dg-status-bar/mods/dg-status-bar/pr-attention.js`, `dg-status-bar/tests/pr-attention.test.mjs` (T2); `dg-tabs/mods/dg-tabs/pages.js`, `dg-tabs/tests/pages.test.mjs` (T3).
- Doc rule (T1, T2, T3, T4, T5 docs they own): run `rg -n -i 'ctrl-space [0-9]|full.page|main area|Changes, PRs|page item|cover' <file>` and rewrite every stale hit to the wording of the Decisions of the task's row: T1 Decisions 1-5, T2 Decisions 6-7, T3 Decision 8, T4 Decisions 5-6 (the Spaces pin and `agents.attention`), T5 Decision 9. After T5, `rg -n 'ctrl-space [0-9]' --glob '*.md' --glob '*.json' --glob '*.sh' --glob '!docs/tasks/**'` (the owned files plus the mod and layout docs; `docs/tasks/` keeps old plans' text and is excluded) must show only the new map: fix stale hits in owned files. Follow-up outside this plan: `dg-tasks/README.md:5` says `ctrl-space 5` (Tasks becomes 4).
- Not touched: `dg-nav/mods/dg-nav/icons/skills.svg` (already an open book, commit `99df620`; the person's decision), the page mods' code (`dg-dashboard`, `dg-usage`, `dg-skills` read `nav.view.id`, which keeps its meaning), dg-inbox, dg-spaces, the Quick Open files of dg-changes (`quick-open.js`, `quick-open-panel.js`; `dg-file-picker` is deleted and Quick Open runs `dg-nav.view:files`), `docs/research/*`, `tools/demo/shoot.sh` (ids still valid).

Prerequisites: HEAD `092d260` (`git rev-parse --short HEAD`, 2026-12-11; PR #12 Quick Open and the Style page (`plan-rail-style`, shared `style()` in every `look.js`) already landed and are committed). `git status --short` (2026-12-11) shows no dirty owned path; the dirty paths are `docs/tasks/plan-session-hibernate.spec.md` (M), `docs/tasks/archive/2026-12-remote-media-preview.md`, `docs/tasks/plan-workflow-canvas.md` and this plan file (??); this plan owns none of them except itself (T6). An earlier status of the same day also listed edits to `main.js` of dg-agents, dg-spaces and dg-workspace-chrome and to `setup/main-folders.json` from another session; they are gone at the latest check, so workers re-run `git status --short` before editing. Tools on PATH: `bun`, `herdr-app`, `rg`, `python3`, `cmp`, `sed`, `git`. Baseline `bun test <mod>/tests` pass/fail (re-run at `092d260`, 2026-12-11): dg-nav 40/0, dg-changes 120/0, dg-prs 15/0, dg-tabs 5/0, dg-status-bar 85/0, dg-agents 15/0, dg-inbox 49/0, dg-skills 50/0, dg-spaces 36/0, dg-settings 22/0, dg-dashboard 16/0, dg-usage 28/0, dg-tasks 10/0 (dg-workspace-chrome has no tests). `herdr-app check` passes for dg-nav, dg-changes, dg-prs, dg-tabs, dg-status-bar, dg-agents, dg-inbox, dg-skills, dg-spaces, dg-settings, dg-dashboard, dg-usage, dg-workspace-chrome (`dg-file-picker` is deleted). The two layout files are byte-equal and the keys files match after the `sed` of V1; the 8 `look.js` files are byte-equal (`md5sum`, `rg --files -g look.js`, 2026-12-11, at `092d260`). The live window loads `~/.config/herdr-app/layouts/main-folders.json`, a link to the `~/src/dotfiles` copy (`ls -l`, 2026-12-11), so the manual steps need `install.sh` or a switch to `dg-workbench-layout` first. Open plans that name owned paths: (1) `plan-openbot-rail` (checks pass, manual M1-M8 open) owns most files here. Its check 2 pins `"ctrl-space 9": "dg-nav.view:skills"`, which this plan changes. T5 archives it as superseded (Decision 9). (2) `plan-exec-limit` (draft) check 9 pins `segmented(t, "changes-mode"` in dg-changes `main.js`; kept (Files mode keeps it). (3) `plan-visual-polish-explorer-skills-inbox` checks 4 and 22 pin dg-changes `header(t, {` and `title: "Explorer"`, and dg-prs `header(t, {`, `title: "PRs"`, `segmented(t, "prs-tab"`; all kept. (4) `plan-spaces-picker` (draft at its Gate), `plan-settings-rework` and `plan-machine-chips` own `look.js` copies; spaces-picker checks 1 and 2 pin `o.menu(cx)`, `bg(o.dot)` and equal copies; kept (T2 adds the badge to all 8 files). (5) `plan-perf-resources` pins status bar `if (!cfg.showMedia) {` and `pollDelay(`; `plan-exec-limit` pins `const exec = limited(hostExec, { max: 3 });`. Both are copied into V2. (6) `plan-quick-open-files-tab` is merged into this branch (PR #12, at HEAD): `dg-changes/mods/dg-changes/quick-open.js` exists and `ctrl-p` is `dg-tabs.quickopen` (`setup/keys.json:104`, untouched); no conflict left. (7) `plan-powertools-learnings` check 8 pins `"ctrl-shift-f": "dg-tabs.search"` (untouched). (8) `plan-machine-follow`, `plan-orca-top5`, `plan-session-hibernate` (spec modified by another session, names dg-tabs `main.js`), `plan-unify-files-changes`, `plan-tasks-detail-look`, `plan-workflow-canvas`, `plan-project-search`, `plan-session-restore`, `plan-browser-via-main-pc`, `plan-git-diff` name other lines of the same files. Those lines are kept; merge conflicts only. (9) `plan-browser-via-main-pc`, `plan-project-search`, `plan-session-restore`, `plan-settings-rework`, `plan-perf-resources`, `plan-exec-limit`, `plan-spaces-picker`, `plan-visual-polish-explorer-skills-inbox`, `plan-machine-follow`, `plan-powertools-learnings` and `plan-openbot-rail` also share `README.md`, `dg-changes/RECIPE.md` or `dg-workbench-layout/RECIPE.md` (other lines; wording only).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 dg-nav: Git rail item (PR icon, PR pin), Spaces pin, open page list and close commands, `rail.state`; tab bar moved above `views`; keys renumbered and `ctrl-w`; dg-nav and layout docs | high | strong | Modify `dg-nav/mods/dg-nav/nav.js`; Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-nav/tests/nav.test.mjs`; Modify `dg-nav/tests/layout.test.mjs`; Modify `dg-nav/README.md`; Modify `dg-nav/RECIPE.md`; Modify `setup/main-folders.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `dg-workbench-layout/README.md`; Modify `dg-workbench-layout/RECIPE.md` | - | 1 | V1 |
| T2 Git chip row drawn by dg-changes and dg-prs from one shared builder; `segmented` badge in all 8 look.js files (T2 owns every copy, T1 owns dg-nav `main.js` only); dg-status-bar publishes `prs.count` (`prTotals` shared with `prSummary`) | medium | mid | Create `dg-changes/mods/dg-changes/git-chips.js`; Create `dg-prs/mods/dg-prs/git-chips.js`; Create `dg-changes/tests/git-chips.test.mjs`; Modify `dg-changes/mods/dg-changes/look.js`; Modify `dg-skills/mods/dg-skills/look.js`; Modify `dg-inbox/mods/dg-inbox/look.js`; Modify `dg-prs/mods/dg-prs/look.js`; Modify `dg-settings/mods/dg-settings/look.js`; Modify `dg-spaces/mods/dg-spaces/look.js`; Modify `dg-nav/mods/dg-nav/look.js`; Modify `dg-workspace-chrome/mods/dg-workspace-chrome/look.js`; Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-prs/mods/dg-prs/main.js`; Create `dg-status-bar/mods/dg-status-bar/pr-attention.js`; Create `dg-status-bar/tests/pr-attention.test.mjs`; Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-changes/README.md`; Modify `dg-changes/RECIPE.md`; Modify `dg-prs/README.md`; Modify `dg-prs/RECIPE.md`; Modify `dg-status-bar/README.md`; Modify `dg-status-bar/RECIPE.md` | - | 1 | V2 |
| T3 dg-tabs draws page tabs (icon, title, ×) from `nav.view.pages`, selects and closes them through dg-nav; a terminal tab click returns to Terminals | medium | mid | Create `dg-tabs/mods/dg-tabs/pages.js`; Create `dg-tabs/tests/pages.test.mjs`; Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `dg-tabs/README.md`; Modify `dg-tabs/RECIPE.md` | - | 1 | V3 |
| T4 dg-agents publishes `agents.attention` (blocked and finished-unseen agents on the shown machine) | low | mid | Modify `dg-agents/mods/dg-agents/alerts.js`; Modify `dg-agents/mods/dg-agents/main.js`; Modify `dg-agents/tests/alerts.test.mjs`; Modify `dg-agents/README.md`; Modify `dg-agents/RECIPE.md` | - | 1 | V4 |
| T5 Root README tour and mod rows; page mod docs say page tab and new keys; old plan archived with the check and manual-step mapping | low | cheap | Modify `README.md`; Modify `dg-dashboard/README.md`; Modify `dg-dashboard/RECIPE.md`; Modify `dg-usage/README.md`; Modify `dg-usage/RECIPE.md`; Modify `dg-skills/README.md`; Modify `dg-skills/RECIPE.md`; Delete `docs/tasks/plan-openbot-rail.md`; Create `docs/tasks/archive/2026-12-openbot-rail.md` | T1, T2, T3, T4 | 2 | V5 |
| T6 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-rail-git-tabs.md` | T1, T2, T3, T4, T5 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-rail-git-tabs.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Order: group 1 (T1, T2, T3, T4 in parallel; owns are disjoint; the shared-key contracts are fixed in Decisions 2-6, so no task waits on another's code), then group 2 (T5), then group 3 (T6). Group 1 lands as one commit.

Stop rules:
- No spike (Decision 1). If a group 1 worker finds that a primitive named in Decision 1 does not behave as the rail spike recorded, it stops and reports; the session writes the shift under `## As built at close` and re-plans with the person.
- If `bun test dg-changes/tests dg-settings/tests dg-spaces/tests` fails after T2 because another branch changed a `look.js` copy, T2 stops; it never edits only some of the 8 files.
- After group 1, every baseline suite passes with the baseline count or more (new tests only add).

## Checks

```verify
V1: bun test dg-nav/tests/nav.test.mjs dg-nav/tests/layout.test.mjs && herdr-app check dg-nav/mods/dg-nav 2>&1 | grep -q 'check passed' && cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && sed -e 's/"layout:main-folders"/"layout:dg-workbench-layout"/' -e 's/"layout:main-folders-panel"/"layout:dg-workbench-layout-panel"/' setup/keys.json | cmp -s - dg-workbench-layout/keys.json && K=setup/keys.json && rg -qF '"ctrl-space 1": "dg-nav.view:spaces"' $K && rg -qF '"ctrl-space 2": "dg-nav.view:files"' $K && rg -qF '"ctrl-space 3": "dg-nav.view:git"' $K && rg -qF '"ctrl-space 4": "dg-nav.view:tasks"' $K && rg -qF '"ctrl-space 5": "dg-nav.view:inbox"' $K && rg -qF '"ctrl-space 6": "dg-nav.view:dashboard"' $K && rg -qF '"ctrl-space 7": "dg-nav.view:usage"' $K && rg -qF '"ctrl-space 8": "dg-nav.view:skills"' $K && rg -qF '"ctrl-space 9": "dg-nav.view:prs"' $K && rg -qF '"ctrl-space 0": "dg-nav.toggle-side"' $K && rg -qF '"ctrl-w": "dg-nav.close"' $K && rg -qF '"ctrl-shift-w": "dg-nav.close"' $K && rg -qF '"ctrl-shift-f": "dg-tabs.search"' $K && N=dg-nav/mods/dg-nav/nav.js && rg -qF 'id: "git"' $N && rg -qF 'mods/dg-prs/pull-request.svg' $N && rg -qF 'export function spacesBadge' $N && rg -qF 'export function prsBadge' $N && rg -qF 'close-page:' $N && M=dg-nav/mods/dg-nav/main.js && rg -qF '"rail.state"' $M && rg -qF 'shared("prs.count")' $M && rg -qF 'shared("agents.attention")' $M && rg -qF 'tab.close' $M && rg -qF 'rounded(style().r(7))' $M && git diff --quiet 99df620 -- dg-nav/mods/dg-nav/icons/skills.svg && rg -qF 'dg-nav.view:git' dg-nav/README.md && rg -qF 'dg-nav.close' dg-nav/README.md && rg -qF 'ctrl-space 9' dg-nav/README.md && rg -qF 'dg-nav.close' dg-workbench-layout/README.md
V2: bun test dg-changes/tests dg-prs/tests dg-status-bar/tests dg-skills/tests dg-inbox/tests dg-spaces/tests dg-settings/tests && for m in dg-changes dg-prs dg-status-bar dg-skills dg-inbox dg-spaces dg-settings dg-nav dg-workspace-chrome; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done && L=dg-changes/mods/dg-changes/look.js && for m in dg-skills dg-inbox dg-prs dg-settings dg-spaces dg-nav dg-workspace-chrome; do cmp -s $L $m/mods/$m/look.js || exit 1; done && rg -qF 'o.badge > 0' $L && rg -qF 'min_w(14).h(14).px(3)' $L && rg -qF 'rounded(s.r(7))' $L && rg -qF 'text_size(9.5).font_semibold()' $L && ! rg -qF 'rounded(7)' $L && rg -q 'o\.menu\(cx\)' $L && rg -q 'bg\(o\.dot\)' $L && cmp -s dg-changes/mods/dg-changes/git-chips.js dg-prs/mods/dg-prs/git-chips.js && rg -qF 'readFileSync' dg-changes/tests/git-chips.test.mjs && rg -qF 'export function gitChipOptions' dg-changes/mods/dg-changes/git-chips.js && C=dg-changes/mods/dg-changes/main.js && rg -qF 'gitChipOptions(' $C && rg -qF 'shared("prs.count")' $C && rg -qF 'pickGitChip(' $C && rg -q 'segmented\(t, "changes-mode"' $C && rg -qF 'title: "Explorer"' $C && P=dg-prs/mods/dg-prs/main.js && rg -qF 'gitChipOptions(' $P && rg -qF 'shared("prs.count")' $P && rg -qF 'pickGitChip(' $P && rg -qF 'run("dg-nav.view:changes")' $P && rg -qF 'mode: "history"' $P && rg -q 'segmented\(t, "prs-tab"' $P && rg -qF 'title: "PRs"' $P && S=dg-status-bar/mods/dg-status-bar/main.js && rg -qF 'from "./pr-attention.js"' $S && rg -qF 'setShared("prs.count"' $S && rg -qF 'export function prAttention' dg-status-bar/mods/dg-status-bar/pr-attention.js && rg -qF 'export function prTotals' dg-status-bar/mods/dg-status-bar/pr-attention.js && rg -qF 'prTotals(' $S && rg -qF 'nav?.side === "prs"' $S && rg -qF 'const exec = limited(hostExec, { max: 3 });' $S && rg -qF 'if (!cfg.showMedia) {' $S && rg -q 'pollDelay\(' $S && rg -qF 'prs.count' dg-status-bar/README.md && rg -q -i 'chip' dg-prs/README.md
V3: bun test dg-tabs/tests && herdr-app check dg-tabs/mods/dg-tabs 2>&1 | grep -q 'check passed' && rg -qF 'export function pageTabs' dg-tabs/mods/dg-tabs/pages.js && rg -qF 'export function pageClickAction' dg-tabs/mods/dg-tabs/pages.js && rg -qF 'export function closeAction' dg-tabs/mods/dg-tabs/pages.js && rg -qF 'export function pageShown' dg-tabs/mods/dg-tabs/pages.js && rg -qF 'export function tabDrawnActive' dg-tabs/mods/dg-tabs/pages.js && T=dg-tabs/mods/dg-tabs/main.js && rg -qF 'from "./pages.js"' $T && rg -qF 'dg-nav.close-page:' $T && rg -qF 'dg-nav.view:terminals' $T && rg -qF 'pageClickAction(' $T && rg -qF 'run("tab.close", { id: c.id, confirmed: true })' $T && rg -q -i 'page tab' dg-tabs/README.md && rg -q -i 'page tab' dg-tabs/RECIPE.md
V4: bun test dg-agents/tests && herdr-app check dg-agents/mods/dg-agents 2>&1 | grep -q 'check passed' && rg -qF 'export function attentionOf' dg-agents/mods/dg-agents/alerts.js && A=dg-agents/mods/dg-agents/main.js && rg -qF 'setShared("agents.attention"' $A && rg -qF 'setShared("agents.alerts"' $A && rg -qF 'this.attentionJson' $A && test "$(rg -nF 'setShared("agents.attention"' $A | head -1 | cut -d: -f1)" -lt "$(rg -nF 'if (json === this.alertsJson) return;' $A | head -1 | cut -d: -f1)" && rg -q 'timer\.every\(1000' $A && rg -qF 'attentionOf' dg-agents/tests/alerts.test.mjs && rg -qF 'agents.attention' dg-agents/README.md
V5: rg -qF 'Spaces, Files, Git, Tasks and Inbox' README.md && ! rg -qF 'Files, Changes, PRs, Tasks' README.md && for f in README.md dg-dashboard/README.md dg-usage/README.md dg-skills/README.md; do rg -q -i 'page tab' $f || exit 1; done && rg -qF 'ctrl-space 6' dg-dashboard/README.md && rg -qF 'ctrl-space 7' dg-usage/README.md && ! rg -qF 'ctrl-space 8' dg-usage/README.md && rg -qF 'ctrl-space 8' dg-skills/README.md && ! rg -qF 'ctrl-space 9' dg-skills/README.md dg-skills/RECIPE.md dg-dashboard/README.md && test ! -e docs/tasks/plan-openbot-rail.md && rg -q '^Superseded by: plan-rail-git-tabs' docs/tasks/archive/2026-12-openbot-rail.md && bun test dg-nav/tests dg-changes/tests dg-prs/tests dg-tabs/tests dg-status-bar/tests dg-agents/tests dg-inbox/tests dg-skills/tests dg-spaces/tests dg-settings/tests dg-dashboard/tests dg-usage/tests dg-tasks/tests
```

## Decisions

1. **No live spike.** Every primitive this plan uses was run live already:
   - `layout.select` on `sidebar-body` and on `views` from a mod (rail spike steps 2 and 9, verdicts `side-stack: select`, `main-keeps-side: yes`);
   - count badges and dots drawn on rail icons (rail spike step 6, the Inbox "2" and the Usage dot);
   - mods running `dg-nav.view:<id>` (shipped callers, e.g. `dg-tabs/mods/dg-tabs/main.js:58`);
   - `run("tab.close", { id, confirmed: true })` from a mod (`dg-tabs/mods/dg-tabs/main.js:285`);
   - keys bound to mod commands (`setup/keys.json:51-60`).

   What only a live window shows (the tab bar drawn over a page, clicks inside the `window_drag` rail and tab bar (Terms), tooltips) is in Manual steps. The old plan's M1 (`rail-render: needs-live`) is carried as M1.
2. **Rail items, side ids and `nav.view`.**
   - `ITEMS` in rail order: `spaces` (Spaces, key 1, `mods/workspace-chrome/layers.svg`), `files` (Files, 2, `mods/workspace-chrome/files.svg`), `git` (Git, 3, `mods/dg-prs/pull-request.svg`, the person's choice), `tasks` (4), `inbox` (5), then pages `dashboard` (6), `usage` (7), `skills` (8, icon `mods/dg-nav/icons/skills.svg` unchanged). Icon paths are relative to the Herdr data folder, as in the other mods' `svg("mods/...")` calls (`nav.js:13-23`), not the repo root.
   - `side` keeps holding the panel's side id: `spaces`, `files`, `changes`, `prs`, `tasks` or `inbox` (`SIDE_IDS`, unchanged). So `nav?.side === "prs"` in the status bar (`dg-status-bar/mods/dg-status-bar/main.js:905`) still means "Git panel on the PRs chip", and dg-inbox's `nav?.side === "inbox"` is unchanged.
   - `groupOf(side)` returns `git` for `changes` and `prs`, else the side itself. The Git icon is current when `groupOf(side) === "git"`.
   - State becomes `{side, git, page, pages, collapsed, focus}`. `git` is the last Git side id (`changes` or `prs`, default `changes`); `pages` lists the open page ids in open order. `page` is `null` when Terminals is in front (`nav.view.id` is then `"terminals"`); `focus` is the `{space, tab}` seen when the shown page was opened or re-shown, and `null` when `page` is `null`.
   - Commands (`dg-nav.<cmd>`, parsed by `parseCommand`):
     - `view:<side id>`: sets `side`, `collapsed: false`, `page: null` and `focus: null` (the panel shows, the side bar opens, the main area returns to Terminals; open pages stay in `pages`), and also sets `git` when the id is `changes` or `prs`.
     - New `view:git`: the same as `view:<state.git>`.
     - `view:<page>` appends the page to `pages` if it is missing and shows it (`page` = the id, `focus` = the `{space, tab}` seen now). An open page that is not shown is shown again and re-captures `focus`; the page already shown changes nothing.
     - `view:terminals`: sets `page: null` and `focus: null`; `pages` stay open. It is idempotent: when `prev.page === null` it emits no layout ops, so the focus watch and a tab click can both fire it (T1 tests this in `nav.test.mjs`).
     - New `close-page:<page>`: removes the page from `pages`. If it was shown, the main area shows the open page that was left of it (`focus` kept), else the one right of it, else Terminals: a `close-page` that empties `pages` sets `page: null` and `focus: null`. The Herdr active tab never changes, so with no page left you are back on the terminal tab you had.
     - New `close`: if a page is shown, `close-page:<shown>`; else `run("tab.close", { id, confirmed: true })` with `id` = the active tab of the active space from `spaces()` (the form `dg-tabs/mods/dg-tabs/main.js:183` and `:285` use), and nothing when there is none.
     - Unknown ids are ignored.
   - A click on the Git icon toggles `collapsed` when `groupOf(side) === "git"` and no page is shown; otherwise it is `view:git`. A click on another side icon toggles `collapsed` when that icon is the current `side` and no page is shown, otherwise it is `view:<id>`. A click on a page icon is `view:<page>`: it opens the page tab, or focuses it when already open.
   - The 500 ms `focused()` watch (`dg-nav/mods/dg-nav/main.js:52-66`) stays: a change of space or tab while a page is shown returns to Terminals, and the page tabs stay open. A page picked outside dg-nav (a `views` pick in `layout()` that is not in `pages`) is appended to `pages` by `stateFromLayout`.
   - `nav.view` = `{id, side, collapsed, pages, at}`. `id` = the shown page or `"terminals"` (unchanged meaning, so the page mods are unchanged: `dg-usage/mods/dg-usage/main.js:58`, `dg-skills/mods/dg-skills/main.js:141`, `dg-dashboard/mods/dg-dashboard/main.js:64`). `pages` = `[{id, label, icon}]` from `ITEMS`, in open order. `sameView` also compares the page ids.
   - `rail.state` (`localStorage`, JSON `{side, git}`) is written whenever either changes. `init` passes it as `prev` to `stateFromLayout`, so Files and Changes come back right after a restart; this fixes the old plan's known caveat. Pages are never persisted: after a start, `pages` is empty and the main area is Terminals (`init` selects `terminals` in `views` when another child was picked, `main.js:28-31`).
3. **Layout.** In `work`, the `tabs` block (42 px, `window_drag`, dg-tabs) moves out of `views` → `terminals` to become `work`'s first child, so `work` = `tabs`, `views`, `status` and `terminals` = `work-body` only. A page then fills the area under the tab bar, edge to edge, with no pane frame (the full-page look). `sidebar-body` is unchanged: Git uses its `changes` and `prs` children. `layout.test.mjs` asserts `work` children `["tabs", "views", "status"]`, `terminals` children `["work-body"]`, `tabs` on dg-tabs with `window_drag`, the `sidebar-body` children unchanged, and the key lines of V1.
4. **Keys** (`setup/keys.json:51-60` and `:65-76`). `ctrl-space 1`..`8` = `dg-nav.view:` spaces, files, git, tasks, inbox, dashboard, usage, skills; `ctrl-space 9` = `dg-nav.view:prs` (Git on the PRs chip; Open question 4; on "no", the line is removed and V1's `ctrl-space 9` part is dropped by the session); `ctrl-space 0` = `dg-nav.toggle-side`. `ctrl-w` and `ctrl-shift-w` become the string `"dg-nav.close"` (today both are `tab.close` with `{confirmed: true}`, which would close the hidden terminal tab while a page is shown). Tooltips are `<Label> (Ctrl+Space <n>)`, so Git shows `Git (Ctrl+Space 3)`. `tools/sync-layout.sh` regenerates the copy. The map 1..9, 0 is documented in `dg-nav/README.md` (the ids table, `:61-73` today) and in one line of `dg-workbench-layout/README.md:48` and `RECIPE.md:28` (T1), and in the tour `README.md:46` (T5).
5. **Pins.**
   - Git (rail): `prsBadge(count)` = `prs.count.attention` when above 0, drawn as the Inbox pill.
   - Spaces (rail): `spacesBadge(att, state)` = `agents.attention.count`, except 0 while `state.side === "spaces" && !state.collapsed && state.page === null` (`page === null` means Terminals is in front, Decision 2). So it shows when another side item is picked, when the side bar is collapsed, or when a page is in front.
   - Inbox keeps `inboxBadge` (needsYou + alert cards), so alert cards are never counted in the Spaces pin. On purpose, the Spaces pin fires immediately on `blocked` and on unseen `done` (a reply needs the person now), without the `WAITING_MS` / `IDLE_MS` delays of the alert cards (`dg-agents/mods/dg-agents/alerts.js:7-8`), and it is a count of agents, not of Inbox items. A blocked agent can show in both the Spaces pin and the Inbox "needs you" count, and the two numbers may differ: that is intended, they are separate lists, as the person asked.
   - Usage keeps its critical dot.
   - All three badge functions are pure and exported from `nav.js`.
6. **Shared keys.**
   - `prs.count` (T2) = `{attention, review, failingCi, changesRequested}`, from the pure `prAttention(forgeState, profile)` in `dg-status-bar/mods/dg-status-bar/pr-attention.js`. `profile` = `shared("space-folders.profile")` (Terms; `null` = all profiles).
     - Totals: the pure `prTotals(forgeState, profile)` (exported from `pr-attention.js`) returns `{total, mine, review, failingCi, changesRequested, configured}`: the `summaryByProfile[profile]` fields when it exists, else the sum over all profiles (`configured` = any profile configured); an absent `summaryByProfile` gives zeros and `configured: false`. `prSummary` in `render` (`dg-status-bar/mods/dg-status-bar/main.js:881-903`) calls it, passes `total`, `mine`, `review` and `configured` through, and derives its boolean `alert` = `failingCi > 0 || changesRequested > 0`. `prAttention` takes `review`, `failingCi` and `changesRequested` from the same `prTotals`, so the two cannot drift. `pr-attention.test.mjs` asserts the six fields.
     - The per-PR rules behind those fields are `dg-prs/mods/dg-prs/forge-helper.py:2027-2034`: `review` = `isReviewRequested && !isMine`, `failingCi` = `ciState === "failure"`, `changesRequested` = `reviewState === "changes_requested"`.
     - `attention` = the number of distinct PRs with any of the three, so one PR is never counted twice. `forgeState.prs` is used only for this dedupe: the PRs whose `profileId` is `profile` when `summaryByProfile[profile]` exists, else all PRs. When `forgeState.prs` is absent, `attention` = the largest of the three totals (a lower bound that keeps "above 0 exactly when any total is above 0").
     - The rail pin and the PRs chip pin both show `prs.count.attention`; the status bar button's alert and review state come from the same `prTotals`, so all three agree on whether a PR needs you. `pr-attention.test.mjs` asserts this on one fixture.
     - The status bar calls it in `render` with `shared("forge.state")` and `shared("space-folders.profile")`, and runs `setShared("prs.count", ...)` only when the JSON changed. dg-prs publishes nothing today (its only `setShared` calls are `forge.*` requests). The status bar is always shown, so the count stays live while the PRs panel is hidden.
   - `agents.attention` (T4) = `{blocked, done, count}`, from the pure `attentionOf(rows)` in `dg-agents/mods/dg-agents/alerts.js`.
     - `blocked` counts status `blocked` or `error` (`dg-agents/mods/dg-agents/main.js:70` shows `error` as blocked); `done` counts status `done`, which Herdr turns into idle once the agent is looked at (`main.js:191-192`); `count = blocked + done`.
     - `publishAlerts(now)` (`main.js:230-257`, run by render and the 1 s timer at `:125`, also while hidden) computes `attentionOf(rows)` from the `rows` built from `onList` (the agents of the shown machine) and publishes `agents.attention` BEFORE the early return `if (json === this.alertsJson) return;` (`:254`), with its own last-JSON field: `this.attentionJson` (compare the JSON of `attentionOf(rows)`, call `setShared("agents.attention", ...)` only when it changed). Placed after the return, an unchanged alert-card list would freeze the Spaces pin. `agents.alerts` is kept exactly as is (the `setShared("agents.alerts", { cards, more: 0 })` line at `:256`); V4 asserts it is still there, that `this.attentionJson` exists and that the attention publish line sits above the early return.
7. **Git chip row.**
   - `git-chips.js` (source in dg-changes, byte copy in dg-prs, like `look.js`) exports `gitChipOptions({changes, prs})` → the three `segmented` options: `{value: "changes", label: "Changes", id: "git-chip-changes", count: changes}`, `{value: "history", label: "History", id: "git-chip-history"}`, `{value: "prs", label: "PRs", id: "git-chip-prs", badge: prs}`.
   - `look.js` `segmented` gets one line: when `o.badge > 0`, a pill drawn after the chip label that uses the rail pin's calls (`badgeOf`, `dg-nav/mods/dg-nav/main.js:118-121`) through the shared style: `min_w(14).h(14).px(3)`, `.rounded(s.r(7))` (`s = style()` is already in `segmented`; never a literal `rounded(7)`), `bg(t.ansi1)`, `text_size(9.5).font_semibold().text_color(t.background)`. It replaces the chip's optional `count` when `badge > 0` (the `count` line gets that condition); the `dot` stays as is. T1 moves the rail pin's own corner to `style().r(7)`, so both follow the Style page corners. T2 owns all 8 files (the source and 7 byte copies, including `dg-nav/mods/dg-nav/look.js` and `dg-workspace-chrome/mods/dg-workspace-chrome/look.js`): edit the source, `cp` it over the others, `cmp`. T1 owns dg-nav `main.js` only.
   - Both mods draw the row as their FIRST row (above their own header), with `segmented(t, "git-chips", ...)`, so it stays at the same place when the chip switches the side-bar child.
   - dg-changes draws it when `this.navSide === "changes"`, with value `this.mode` (`changes` or `history`): a click on Changes or History runs `setMode` as today; a click on PRs runs `run("dg-nav.view:prs")`. Each mod's chip click handler is the method `pickGitChip(value, cx)`. In that case its own `changes-mode` row is not drawn. With side `files` it keeps today's Files · Search row (`chipsForSide`, unchanged), and with no `nav.view` all four modes.
   - dg-prs draws it when `shared("nav.view")` exists, with value `prs`. A click on Changes runs `setShared("dg-changes.ask", {mode: "changes", at: Date.now()})` then `run("dg-nav.view:changes")`; History does the same with `mode: "history"`. dg-changes applies the ask after `modeForSide` in the same render (`dg-changes/mods/dg-changes/main.js:1064-1094`), so the ask wins.
   - dg-prs keeps its header and its All/Mine/Review row under the chip row. dg-changes keeps its `Explorer` header under it.
   - The PRs chip pin and the rail Git pin both read `prs.count.attention` (Decision 6).
   - `git-chips.test.mjs` also holds the copy guard: the two `git-chips.js` files are byte-equal, like `dg-changes/tests/look-copies.test.js`.
8. **Page tabs in dg-tabs.**
   - Pure functions in `dg-tabs/mods/dg-tabs/pages.js` (all tested in `pages.test.mjs`):
     - `pageTabs(navView)` returns `[{id, label, icon, active}]` from `navView.pages` (`active` = `navView.id === id`); `pageShown(navView)` is true when `navView.id` is a listed page.
     - `pageClickAction(tab, pageShown)`, with `tab` = `{kind: "terminal" | "file" | "page", id, active}`, returns the dg-nav command a click needs: `"terminals"` (`dg-nav.view:terminals`) for a terminal or file tab while a page is shown, `"focus-page"` (`dg-nav.view:<id>`) for a page tab that is not the shown page, else `"none"` (a click on the active tab with no page shown, or on the shown page's tab).
     - `closeAction(tab)` returns `"close-page"` (`dg-nav.close-page:<id>`) for a page tab and `"tab.close"` (`run("tab.close", {id, confirmed: true})`) for a terminal or file tab.
     - `tabDrawnActive(isActive, pageShown)` is `isActive && !pageShown`.
   - `main.js` draws them after the terminal and file tabs, inside the same scroll strip, with the same height, border and active style as a file tab: `svg(icon)` 13 px, the label, and the ×. No drag, rename or context menu.
     - Click (mouse up, after `on_mouse_down` stop) → `pageClickAction`, then `run("dg-nav.view:<id>")` for a page tab.
     - × → `closeAction`, then `run("dg-nav.close-page:<id>")`.
   - While a page is shown, no terminal tab is drawn active (`tabDrawnActive`), and a click on any terminal or file tab also runs `run("dg-nav.view:terminals")` (today a click on the active tab does nothing, `main.js:266`). The focus watch of dg-nav can fire `view:terminals` at the same time: it is idempotent (Decision 2).
   - Middle-click: file tabs have none today (`main.js:233-286`), so page tabs have none either (Non-goals).
9. **Old plan.** T5 moves `docs/tasks/plan-openbot-rail.md` to `docs/tasks/archive/2026-12-openbot-rail.md` (`git mv`). It does not rewrite the archived body. It sets `Status:` to `superseded by plan-rail-git-tabs on <date>; manual M1-M8 moved or carried` AND adds a separate line `Superseded by: plan-rail-git-tabs` right under it (V5 greps the second line). It appends one `## Mapping` block at the end with this mapping of old V/M ids to new ones (in the archived file, write old checks as `V<n>` and this plan's as `plan-rail-git-tabs V<n>`):
   - Old checks changed: old check 2 (keys `ctrl-space 4` = prs … `9` = skills, the `work`/`terminals` layout tests) → this plan's V1. Old checks 5 and 6 name `dg-file-picker`, retired in PR #12 (`dg-file-picker/` is deleted), so their `dg-file-picker` clauses are void: the rest of check 5 (`dg-nav.view:files` in dg-tabs, the status bar pins, `dg-nav.toggle-side`) is carried by this plan's V2, V3 and V5, and check 6's file list loses `dg-file-picker`.
   - Old checks still true: checks 1, 3 (`modeForSide`, `chipsForSide` kept) and 4 (dg-agents suite grows).
   - Old manual steps: M1 was conditional (only if a T1 verdict was `needs-live`); the rail spike recorded `rail-render: needs-live` (`docs/research/rail-spike.md:14`), so it applies and is carried as M1 here. M2 → M2 (new key map, Git, `ctrl-w`); M3 → M6 (adds the Git chip row); M4 → M4 (pages are tabs now); M5-M8 → M7 (carried unchanged).
10. **Branch** `feat/openbot-top5`, PR #13.

## Alternatives considered

- A stack inside the Git panel, with one mod drawing the chips: a stack shows one child, so the row disappears on the other chip. A separate chip block above it would need a second dg-nav or dg-prs instance, and command routing to two instances is untested.
- Files and Git as separate side-bar children, each with its own dg-changes: doubles git polling per space (`plan-perf-resources`). `rail.state` fixes the restart caveat for the price of one `localStorage` key.
- Pages as real Herdr tabs (`tab.new` with a mod, as file tabs do, `dg-changes/mods/dg-changes/main.js:170`): they would be per space, sit inside the pane frame (no full-page look), persist with the session, and the page mods would need a new "am I shown" test.
- The page tab list owned by dg-tabs: then two mods would write the main-area state. dg-nav already owns `page`, so it also owns `pages`.
- `prs.count` published by dg-prs: its render may not run while the panel is hidden. The status bar always renders and already reads `forge.state`.
- Summing `summaryByProfile` fields: counts a PR twice when it has failing CI and changes requested.
- Leaving `ctrl-w` as `tab.close`: with a page in front it closes the hidden terminal tab without confirmation.

## Non-goals

- Middle-click to close any tab; reordering or dragging page tabs; per-space page tabs.
- Persisting open page tabs across restarts (Open question 3).
- The dg-tasks and dg-inbox chip rows that clip at 220-280 px (old plan caveat, M6 lists them).
- A new skills icon (done in `99df620`).

## Risks

- `ctrl-w` depends on dg-nav. If dg-nav is missing from the layout, `ctrl-w` does nothing (not destructive).
- Merges with `plan-spaces-picker` and `plan-session-hibernate` (dg-tabs, dg-changes, dg-nav `main.js`, keys, `look.js`); the `segmented` badge line must reach all 8 `look.js` files that exist after the merge.
- `done` as "finished and not seen" relies on Herdr resetting it when the agent is looked at (`dg-agents/mods/dg-agents/main.js:191-192` comment) [ACK]; Manual M5 tests it.
- The Spaces pin and the Inbox count can differ for the same agent (Decision 5): intended.

## Rollback

Group 1 is one commit and T5 another on `feat/openbot-top5`; revert them. The `localStorage` key `rail.state` and the shared keys `prs.count` and `agents.attention` can be left; nothing else reads them.

## Context

- Rail model and drawing: `dg-nav/mods/dg-nav/nav.js:13-127`, `dg-nav/mods/dg-nav/main.js:25-135` (badge pill `:118-121`).
- Layout: `setup/main-folders.json:25-34` (rail), `:48-127` (`sidebar-body`), `:130-229` (`work` from `:131`, `views`, `terminals` with `tabs` at `:148`, `work-body` `:159`, `status` `:221`); tests `dg-nav/tests/layout.test.mjs:23-99`.
- Keys: `setup/keys.json:51-60`, `:65-76`.
- dg-changes: `files-model.js:84-96` (`modeForSide`, `chipsForSide`), `main.js:1064-1094` (nav side, reveal, ask), `:1405-1437` (header, `changes-mode` row), `:1176` (`dg-nav.view:prs`); Quick Open is `quick-open.js` and `quick-open-panel.js`.
- dg-prs: `main.js:215-218` (`forge.state`), `:283-314` (header, `prs-tab` row); `forge-helper.py:1994-2034` (summary rules).
- Status bar: `main.js:878-905` (`prSummary` `:881-903`, `prsPanelOpen` `:905`), `:1024-1057` (PR button).
- dg-tabs: `main.js:185-186` (active), `:202-287` (tab item, close `:285`), `:319-321` (strip); file tabs are Herdr tabs whose lead pane is dg-file-view (`:209-211`).
- dg-agents: `main.js:70`, `:125`, `:191-192`, `:230-257`; dg-inbox `counts.js:2-6`.
- Page gates: `dg-usage/mods/dg-usage/main.js:58`, `dg-skills/mods/dg-skills/main.js:141`, `dg-dashboard/mods/dg-dashboard/main.js:64`.
- Rail spike: `docs/research/rail-spike.md:10-25` (verdicts), steps 6 and 9.
- Explorers: 6 (cheap tier; three replied, the planner read the other facts directly). Consultants: none (strong planner).

## Task detail

### T1 dg-nav, layout, keys
- `nav.js`: implement Decisions 2, 4 and 5:
  - data: `ITEMS`, `SIDE_IDS`, `PAGE_IDS`, `groupOf`;
  - commands: `parseCommand` (`view:`, `close-page:`, `close`, `toggle-side`); `reduce` for `view`, `click`, `close-page`, `toggle-side`, `focus-change` (`close` is resolved in `main.js`: `close-page` when a page is shown, else the tab close);
  - layout: `layoutOps` (unchanged branches, plus `views` when `page` changes), `stateFromLayout(tree, prev)` (keeps `git` and `pages` from `prev` and appends an unlisted page pick);
  - publishing: `navView` (adds `pages`), `sameView`, `tooltipOf`;
  - badges: `inboxBadge`, `prsBadge`, `spacesBadge`, `usageCritical`.
- `main.js`:
  - `init` reads `rail.state` and loops on commands, including `close`;
  - `apply` writes `rail.state` when `side` or `git` changed;
  - draw the Git icon current per `groupOf` and the badges of Decision 5. `close` with no page uses `spaces()` (import it from `"herdr"`).
- Layout per Decision 3 in `setup/main-folders.json`, then `tools/sync-layout.sh`. Keys per Decision 4 in `setup/keys.json`; the script regenerates the copy.
- Docs: the dg-nav README ids table and keys (Decision 4, `nav.view` shape, `dg-nav.close`, `close-page`, the pins); RECIPE items and icons (Git uses `mods/dg-prs/pull-request.svg`); dg-workbench-layout README and RECIPE key lines; the Scope doc rule.

### T2 Git chip row and the PR count
- Add `badge` to `segmented` in `dg-changes/mods/dg-changes/look.js`, then copy the file over the 7 copies (dg-skills, dg-inbox, dg-prs, dg-settings, dg-spaces, dg-nav, dg-workspace-chrome; `cp`, then `cmp`).
- Create `git-chips.js` (Decision 7) and its byte copy in dg-prs.
- Edit dg-changes and dg-prs `main.js` per Decision 7.
- Create `pr-attention.js` (Decision 6: `prTotals`, `prAttention`), make `prSummary` in the status bar call `prTotals`, and publish `prs.count` from the status bar `render`.
- Badge pill per Decision 7 (`min_w(14).h(14).px(3)`, `rounded(s.r(7))`, `t.ansi1`, `text_size(9.5).font_semibold()` as the rail pin, replaces `count` when `badge > 0`); in the same step T1 moves the rail pin corner to `style().r(7)`.
- Docs: dg-changes and dg-prs README/RECIPE describe the Git chip row and the pin; dg-status-bar README/RECIPE list `prs.count`.

### T3 Page tabs
Create `pages.js` (`pageTabs`, `pageShown`, `pageClickAction`, `closeAction`, `tabDrawnActive`) and edit `main.js` to call them, per Decision 8. The `dg-tabs.search` line (`main.js:58`) is kept. Docs: the bar holds page tabs next to terminal and file tabs, closed with × or `ctrl-w`.

### T4 Agent attention
Add `attentionOf(rows)` to `alerts.js`. In `publishAlerts`, publish `agents.attention` per Decision 6 from the same `rows`, above the alert-card early return, with its own `this.attentionJson`. Docs list the key and its shape. `agents.alerts` is kept exactly as is; V4 asserts the existing publish line is still there.

### T5 Docs and the old plan
- `README.md`:
  - line 7 and the tour paragraph `:46`: the rail lists "Spaces, Files, Git, Tasks and Inbox", then Dashboard, Usage and Skills, which open as page tabs in the tab bar; Git has Changes, History and PRs chips; the keys of Decision 4;
  - the `dg-nav` row `:27`;
  - the `dg-usage` row `:28` ("page tab").
- Page mod docs: each README says it opens as a page tab from the rail; keys `ctrl-space 6` (Dashboard), `7` (Usage) and `8` (Skills); the Scope doc rule for the RECIPEs.
- The old plan: Decision 9 (set `Status:` to the superseded text, add the separate `Superseded by: plan-rail-git-tabs` line and append `## Mapping`; leave the body).
- The Scope doc rule, including the `ctrl-space [0-9]` sweep (it excludes `docs/tasks/`), as the last step.

## Tests

- T1 `nav.test.mjs`:
  - happy: `view:git` with `git` = `prs` selects `prs`; a Git click while on `changes` with Terminals collapses; `view:usage` appends to `pages` and shows it; a second `view:usage` does not duplicate it; `close-page` of the shown middle page shows its left neighbour; closing the last page gives Terminals with `page: null` and `focus: null`; `focus-change` keeps `pages`; `prsBadge({attention: 2})` = 2; `spacesBadge({count: 3}, {side: "tasks"})` = 3; tooltip `Git (Ctrl+Space 3)`; `view:terminals` with `prev.page === null` emits no layout ops; `view:<page>` of an open page that is not shown re-captures `focus`.
  - edge: `spacesBadge` = 0 with Spaces open and Terminals shown, and 3 when collapsed or a page is shown; `close-page` of an unopened page changes nothing; `stateFromLayout` with prev side `files` and pick `changes` keeps `files`; an unlisted `views` pick is appended; missing keys give no badge; `parseCommand("close")`.
  - `layout.test.mjs`: Decision 3's assertions and the keys of V1.
- T2: `git-chips.test.mjs`: the three options, the badge only on PRs, zero counts. `pr-attention.test.mjs`: the profile scope, the all-profiles fallback, a PR with failing CI and changes requested counted once in `attention`, an empty or missing `forge.state` gives zeros; `prTotals` returns the six fields `{total, mine, review, failingCi, changesRequested, configured}` (profile scope, all-profiles sum, absent state); `prSummary`'s `alert` is `failingCi > 0 || changesRequested > 0`; `prAttention` and `prTotals` agree on one fixture (`review`, and `attention > 0` exactly when `review` or an alert total is above 0). `git-chips.test.mjs` also checks the two copies are byte-equal. The existing look-copy tests (`dg-changes/tests/look-copies.test.js`, dg-settings and dg-spaces copy tests) pass.
- T3 `pages.test.mjs`: `pageTabs` order and `active`; empty or missing `nav.view` gives `[]`; `pageShown` false for `terminals`; `pageClickAction`: a terminal tab, and a file tab (`kind: "file"`), while a page is shown give `terminals`; the active tab with no page gives `none`; the shown page's own tab gives `none`; an unshown page tab gives `focus-page`; `closeAction`: a page tab gives `close-page` (×), a terminal tab `tab.close`; `tabDrawnActive` is false for every terminal tab while a page is shown. V3 runs these (`bun test dg-tabs/tests`), not only greps.
- T4 `alerts.test.mjs` (9 tests today; with `machine.test.mjs` the dg-agents suite is 15): `attentionOf` counts blocked, error and done; working and idle are not counted; an empty list gives zeros; rows that raise no alert card (a fresh `blocked`) still count, so the count never depends on the card list. The ordering in `publishAlerts` (attention above the early return, own `attentionJson`) is covered by V4's greps. `agents.alerts` still published (V4). The existing 9 tests and the 15 of the suite pass.
- T5: V5 (docs, archive, every touched suite).

## Manual steps

Before these, run `install.sh` (or `herdr-app do layout.switch {"name":"dg-workbench-layout"}`) and restart Herdr: the live `main-folders` is the dotfiles copy.
- M1 (old M1): click every rail icon. Clicks are not swallowed by the window drag; tooltips show `<Label> (Ctrl+Space <n>)`.
- M2 (from old M2):
  - press `ctrl-space 1`-`9` and `0`;
  - the Git icon is the pull-request icon and Skills is the open book;
  - pick Files, restart Herdr: Files (not Changes) comes back;
  - `ctrl-w` on a terminal tab closes it as before.
- M3:
  - Git opens on Changes, and the chip row stays in place on History and PRs;
  - with a PR that has review requested or failing CI, the rail Git pin and the PRs chip pin show the same count;
  - the status bar PR button is highlighted only on the PRs chip, and its click opens Git on PRs.
- M4 (replaces old M4):
  - open Dashboard from the rail: a Dashboard tab appears after the terminal tabs and the page fills the area under the tab bar;
  - open Usage, then click Dashboard on the rail: its tab is focused, not duplicated;
  - close Usage with ×, Dashboard with `ctrl-w`: you are back on the same terminal tab, and no terminal was closed;
  - a click on a terminal tab or a space while a page shows returns to Terminals, and the page tabs stay.
- M5:
  - with an agent blocked or finished and Tasks picked, the Spaces icon shows the pin with the count;
  - with Spaces picked and Terminals shown it hides; collapsed or with a page in front it shows;
  - looking at the finished agent clears it from the count.
- M6 (old M3): at 220, 280 and 480 px every side panel, including the Git chip row in Changes and PRs.
- M7 (old M5-M8, unchanged):
  - alert cards in the Inbox and the Inbox badge;
  - Usage Today against `/cost` within 10 %;
  - a Dashboard card fills in under a minute;
  - pins, sections and `folderFold`.

## Todo

- [ ] T1 rail, layout, keys (V1)
- [ ] T2 Git chip row and PR count (V2)
- [ ] T3 page tabs (V3)
- [ ] T4 agent attention (V4)
- [ ] T5 docs, old plan archived (V5)
- [ ] Manual M1-M7 (live)

## As built at close
- Session edit in `dg-nav/mods/dg-nav/main.js` (T1's file): after our own layout ops the state is trusted for 1 s (`settleUntil`), so a stale `layout()` cannot re-add a page tab just closed. M4 checks it live: close Usage with the x, its tab must not return.
- Gaps for the manual steps: the tab strip does not auto-scroll to an active page tab that is off-screen (M4); dg-prs shows no file count on its Changes chip (cosmetic); `dg-tasks/README.md:5` still says `ctrl-space 5` (Tasks is 4), fixed after the verify run.
- Open question 4 (`ctrl-space 9` opens PRs) kept its default, yes.

## Baseline
```text
973a8e5dd55731e7c23956510bd65db48ac766d2
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-workflow-canvas.md
```
