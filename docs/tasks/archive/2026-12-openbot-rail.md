# Plan: an icon rail and a resizable side bar replace the text nav

Status: superseded by plan-rail-git-tabs on 2026-12-11; manual M1-M8 moved or carried
Superseded by: plan-rail-git-tabs

## Goal

A 44 px icon rail picks what a resizable side bar shows (Spaces, Files, Changes, PRs, Tasks, Inbox) while terminals stay beside it. Dashboard, Usage and Skills are full pages. Alert cards live at the top of the Inbox.

## Approach

```mermaid
flowchart LR
  R[Rail: icons, tooltips, badges] -- side item --> S{{Side bar: Spaces, Files, Changes, PRs, Tasks, Inbox}}
  R -- page item --> M{{Main: Terminals or Dashboard, Usage, Skills}}
  S -. any side item, space or tab change .-> M
```

- Live spike first, as last time: can a side-bar stack switch, resize, collapse and keep its state? Alternative, build blind: rejected, the layout API is undocumented.
- Files and Changes share the one Changes mod; the rail picks which tabs it shows. Alternative, two copies: doubles git polling, the thing we are removing.
- The rail mod keeps its name and command, so other mods barely change. Alternative, a new mod: every caller would change.
- Agents builds and publishes every alert card and owns the dismissal; the Inbox draws the first 3 and counts them in its badge.
- The editable nav sections, the split and the second Changes copy are deleted.

## Steps

- T1 Spike: side-bar stack, resize, collapse, rail look (live)
- T2 Rail mod, new layout and keys
- T3 Changes: no split copy; tabs follow Files or Changes
- T4 Alert cards: Agents builds, publishes and dismisses; the Inbox draws
- T5 Tab bar, file picker, status bar, brand use the rail
- T6 READMEs, root tour, old plan archived, old mockup marked

## Tests

- V1 Spike verdicts written; your layout restored.
- V2 Rail and layout tests; keys synced; old nav gone.
- V3 Changes tests; no split code left.
- V4 Alert and dismiss tests run in Agents; Inbox counts tested.
- V5 Callers use the new ids; tests pass.
- V6 Docs current; old plan archived; all suites pass.
- Manual: hover, keys, collapse, drag, restart.
- Manual: every side panel at 220, 280, 480 px.
- Manual: a page, then a space click returns to terminals.
- Manual: old plan's alerts, Usage, Dashboard, pins checks.

## Risks

- Hover and drag cannot be automated; they are checked by hand.
- The quick-open plan, running on another branch, edits the same Changes and tab-bar files: merge conflicts later.

## Open questions

- Should the side bar remember its panel, width and collapsed state across restarts? Default: yes.
- Switching space by keyboard while a page is shown returns to terminals too? Default: yes.
- Archive the old plan as superseded, its open manual steps moved here? Default: yes.
- E1: Alert cards architecture (see M5). Default: dg-agents owns the alert pipeline and the dismissal, publishes all undismissed cards as `shared("agents.alerts")` from a 1 s timer that runs while hidden; dg-inbox only draws and runs `dg-agents.dismiss-alert:<id>`. Tell the person at the gate.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `hc` = Herdr's terminal CLI; `herdr-app` = the app CLI (`do <command>`, `status`, `shot`, `check <mod dir>`, which prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; layout = the JSON tree in `setup/main-folders.json`, copied byte for byte to `dg-workbench-layout/layouts/dg-workbench-layout.json` by `tools/sync-layout.sh` (which also writes `dg-workbench-layout/keys.json` from `setup/keys.json`); `.state` = Herdr's per-layout click state `~/.config/herdr-app/layouts/.state/<name>.json` (stack picks, resized sizes); stack = a layout node showing one child at a time, switched by `layout.select {stack, child}`; rail = the new 44 px block `rail` drawn by `dg-nav`; side bar = the layout column `sidebar`, holding the stack `sidebar-body`; side item = a rail item whose content is in the side bar (spaces, files, changes, prs, tasks, inbox); page = a rail item that replaces the main area (dashboard, usage, skills); `views` = the main-area stack (children terminals, dashboard, usage, skills); `nav.view` = the shared key dg-nav writes, `{id, side, collapsed, at}`; split = the old hidden column `side` beside the terminal pane with a second dg-changes (`props.side`), deleted here; mode = dg-changes' tab (`files`, `changes`, `history`, `search`); caps = the pair `{show: "select"|"hide-show", collapse: "hide"|"resize-zero"}` that T1's verdicts give the layout ops; `dg-changes.ask` = the shared key other mods set to ask dg-changes for a mode; `inbox.count` = the shared key dg-inbox writes; `status.signals` = the shared key dg-status-bar writes (usage levels, disk); alerts = the cards built by `alerts.js` from `status.signals` and `agents()`; `focused()` = Herdr's current `{space, tab, ...}`; `layout.show {id}` = show a hidden layout node; `layout.hide {id}` = hide a node; `layout.resize {id, px}` = set a node's size in px; `layout()` = returns the layout tree with the stack picks (all four as exercised in `docs/research/views-spike.md`; the T1 verdicts here settle any behaviour that document leaves open); RECIPE = a mod's `RECIPE.md`; spike = a time-boxed live test whose output is a findings file; verdict line = `Verdict <name>: <value>`; old plan = `plan-openbot-top5`; mockup = `docs/mockups/openbot-rail.html` (the authority; it supersedes `docs/mockups/openbot-top5.html`); plan stems (plan-openbot-top5, plan-quick-open-files-tab, plan-tasks-detail-look, plan-workflow-canvas, plan-orca-top5, plan-perf-resources, plan-exec-limit, plan-spaces-picker, plan-settings-rework, plan-unify-files-changes, plan-visual-polish-explorer-skills-inbox, plan-powertools-learnings, plan-project-search, plan-session-restore, plan-machine-follow, plan-machine-chips, plan-browser-via-main-pc, plan-session-hibernate, plan-git-diff) = files `docs/tasks/<stem>.md`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (PR #13 open), HEAD `210e1de`. The session commits the untracked mockup `docs/mockups/openbot-rail.html` (unchanged; no task edits it) together with this plan before `verify_plan.py --baseline`.

Changed ranges at `210e1de` (workers find each by its text; line numbers are a guide):
- T1: new files only.
- T2: `dg-nav/mods/dg-nav/main.js:1-258` and `dg-nav/mods/dg-nav/nav.js:1-174` (rewritten), `dg-nav/mods/dg-nav/mod.json` (title only), `dg-nav/tests/nav.test.mjs:1-206` and `dg-nav/tests/layout.test.mjs:1-93` (rewritten), `dg-nav/README.md:1-66`, `dg-nav/RECIPE.md:1-61` (rewritten); `setup/main-folders.json:25-275` (the `sidebar` and `work` children of `root`; root keys `:1-24` and the floating entries unchanged) and its copy `dg-workbench-layout/layouts/dg-workbench-layout.json`; `setup/keys.json:51-58` (the `ctrl-space` lines) and its copy `dg-workbench-layout/keys.json:51-58`; `dg-workbench-layout/README.md` and `dg-workbench-layout/RECIPE.md` (every hit of the doc `rg` below, including `RECIPE.md:29`, `:44`). Behaviour change: yes.
- T3: `dg-changes/mods/dg-changes/main.js:105-108` (`openFileTab`), `:185-186` (`this.side`), `:224`, `:502` (`!this.side`), `:1297`, `:1378-1384` (mode chips); `dg-changes/mods/dg-changes/files-model.js` (new export appended); `dg-changes/README.md:62`; `dg-changes/RECIPE.md:43`, `:68`, `:105`. Behaviour change: yes.
- T4: `dg-agents/mods/dg-agents/main.js:5` (import `nextCommand`), `:8`, `:100-117` (`init`: dismiss command loop, new 1 s timer), `:205-248`, `:375-392` and `:455-463` (inputs moved into `publishAlerts(now)`), `:583`, `:610` (card drawing removed; the card build, `alerts.dismissed` and its pruning stay and move into `publishAlerts`); `dg-agents/mods/dg-agents/alerts.js` (one new pure export); `dg-agents/tests/alerts.test.mjs` (new tests); `dg-agents/README.md`, `dg-agents/RECIPE.md:5`, `:14`, `:54`; `dg-inbox/mods/dg-inbox/main.js:56-60` (timers), `:372-374` (`visible`), `:457-466` (`render` head and `inbox.count`); `dg-inbox/README.md`, `dg-inbox/RECIPE.md:3`, `:56`, `:90`. `alerts.js` and its test STAY in dg-agents. `dg-agents/mods/dg-agents/mod.json` stays (`{"place": "none", "title": "Agents"}`): mods declare no commands there, they loop on `nextCommand()` (`dg-nav/mods/dg-nav/main.js:17`, `:62-67`; `dg-tabs/mods/dg-tabs/main.js:56`). Behaviour change: yes.
- T5: `dg-tabs/mods/dg-tabs/main.js:58`; `dg-tabs/README.md:60`; `dg-tabs/RECIPE.md:30`, `:53`; `dg-file-picker/mods/dg-file-picker/main.js:573`; `dg-file-picker/RECIPE.md:25`, `:37`, `:49`; `dg-status-bar/mods/dg-status-bar/main.js:904`; `dg-status-bar/README.md`, `dg-status-bar/RECIPE.md:118`; `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:17-24` (`toggleSidebar`); `dg-workspace-chrome/README.md:56`; `dg-workspace-chrome/RECIPE.md:31-33`, `:81`. Behaviour change: yes.
- T6: `README.md:5-7`, `:28`, `:45-47` (tour); `dg-dashboard/README.md`, `dg-dashboard/RECIPE.md`, `dg-files/README.md`, `dg-files/RECIPE.md`, `dg-skills/README.md`, `dg-skills/RECIPE.md`, `dg-tasks/README.md`, `dg-tasks/RECIPE.md`, `dg-usage/README.md` (wording only); `docs/mockups/openbot-top5.html:1-2` (a superseded note); `docs/tasks/plan-openbot-top5.md` moved to `docs/tasks/archive/2026-12-openbot-top5.md` with a superseded block. Behaviour change: no.
- New files: `docs/research/rail-spike.md`, `docs/research/spike-rail-layout.json` (T1); `dg-nav/mods/dg-nav/icons/{dashboard,usage,skills}.svg` (T2); `dg-changes/tests/side-mode.test.mjs` (T3); `dg-inbox/mods/dg-inbox/counts.js` and `dg-inbox/tests/counts.test.mjs` (T4); `docs/tasks/archive/2026-12-openbot-top5.md`, moved from `docs/tasks/plan-openbot-top5.md` (T6).
- Doc rule for every owned README and RECIPE: run `rg -n -i 'left nav|full-page view|views.? stack|changes split|terminals split|toggle-split|nav\.json|nav section|props\.side|side: true|alert card' <file>` and rewrite every stale hit to the rail, side bar and page wording of Decisions 2-4. `dg-settings` is not touched (its "left nav" is its own dialog's).
- Not touched: `dg-spaces`, `dg-prs`, `dg-tasks` code, `dg-dashboard`, `dg-usage` and `dg-skills` code (they read `nav.view.id`, which keeps its meaning for pages), `dg-status-bar` signals and disk sampler, `tools/demo/shoot.sh` (its `view <id>` ids stay valid), `docs/research/views-spike.md`, every other plan except the old plan.

Prerequisites: `~/.config/herdr-app/layouts/` exists (`ls -d`, 2026-12-11; T1 creates only the spike symlink in it); HEAD `210e1de` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` (2026-12-11) is clean for every owned path; the dirty paths are `docs/tasks/plan-session-hibernate.spec.md` (M), `docs/mockups/openbot-rail.html`, `docs/tasks/archive/2026-12-remote-media-preview.md`, `docs/tasks/plan-quick-open-files-tab.md`, `docs/tasks/plan-workflow-canvas.md` (all ??); this plan owns none of them. Tools on PATH: `bun`, `herdr-app`, `rg`, `python3`, `cmp`, `sed` (`which`, 2026-12-11); T1 also needs the running Herdr window. Baseline (planner, 2026-12-11, at `210e1de`), `bun test <mod>/tests` pass/fail: dg-nav 33/0, dg-changes 95/0, dg-inbox 46/0, dg-agents 12/0, dg-tabs 5/0, dg-status-bar 85/0, dg-spaces 36/0, dg-dashboard 16/0, dg-usage 28/0, dg-skills 50/0, dg-prs 15/0, dg-tasks 10/0 (dg-file-picker, dg-workspace-chrome and dg-workbench-layout have no tests); `herdr-app check` passes for dg-nav, dg-changes, dg-inbox, dg-agents, dg-tabs, dg-file-picker, dg-status-bar, dg-workspace-chrome, dg-spaces, dg-prs, dg-tasks, dg-dashboard, dg-usage, dg-skills, dg-settings; the two layout files are byte-equal and the two keys files are equal after the `sed` of `tools/sync-layout.sh` (`cmp`, 2026-12-11). Open plans that name owned paths: (1) `plan-openbot-top5` (checks pass, manual M1-M8 open, not archived) owns almost every file here; T6 archives it as superseded (Decision 10). (2) `plan-quick-open-files-tab` (approved, running in the worktree `/home/dobraga/src/herdr-mods-quick-open` off `main`) owns `dg-changes/mods/dg-changes/main.js`, `dg-changes/README.md`, `dg-changes/RECIPE.md`, `dg-tabs/mods/dg-tabs/main.js`, `dg-tabs/RECIPE.md`, `dg-file-picker/mods/dg-file-picker/main.js`, `dg-file-picker/RECIPE.md`, `setup/keys.json`, `dg-workbench-layout/keys.json`, `dg-workbench-layout/README.md` and `README.md`; its `askChanges` still names `panel-body`; whichever merges second resolves the conflict, and its `askChanges` must then run `dg-nav.view:files` (Risk). This plan does not touch `ctrl-p`. (3) `plan-perf-resources` pins Inbox `if (changed) cx.notify();` and `tasksOn(` (copied into V4) and status bar `if (!cfg.showMedia) {`, `pollDelay(` (copied into V5). (4) `plan-exec-limit` pins `const exec = limited(hostExec, { max: 3 });` in the status bar `main.js` (copied into V5) and names `dg-changes/RECIPE.md` (other lines). (5) `plan-tasks-detail-look` and `plan-workflow-canvas` (drafts) share `dg-tasks/README.md` and `dg-tasks/RECIPE.md` with T6 (wording lines only). (6) `plan-orca-top5` (not started) owns dg-agents, dg-tabs files, `README.md` and `setup/keys.json`: merge conflicts only; its panel assumptions are stale. (7) `plan-spaces-picker`, `plan-settings-rework`, `plan-unify-files-changes`, `plan-visual-polish-explorer-skills-inbox`, `plan-powertools-learnings`, `plan-project-search`, `plan-session-restore`, `plan-machine-follow`, `plan-machine-chips`, `plan-browser-via-main-pc`, `plan-session-hibernate`, `plan-git-diff` (implemented, checks pass or drafts) name other lines of `README.md`, the RECIPEs, the layout or the keys files; this plan keeps those lines (the `session-restore` floating entry and `ctrl-shift-e` included).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Spike: side-bar stack, resize, collapse, state kept, rail rendering, panel widths, main switch, hidden timers (live); record verdicts | medium | strong | Create `docs/research/rail-spike.md`; Create `docs/research/spike-rail-layout.json` | - | 1 | V1 |
| T2 dg-nav rewritten as the rail (model, commands, badges, icons); new layout; keys; layout README and RECIPE | high | strong | Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-nav/mods/dg-nav/nav.js`; Modify `dg-nav/mods/dg-nav/mod.json`; Create `dg-nav/mods/dg-nav/icons/dashboard.svg`; Create `dg-nav/mods/dg-nav/icons/usage.svg`; Create `dg-nav/mods/dg-nav/icons/skills.svg`; Modify `dg-nav/tests/nav.test.mjs`; Modify `dg-nav/tests/layout.test.mjs`; Modify `dg-nav/README.md`; Modify `dg-nav/RECIPE.md`; Modify `setup/main-folders.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `dg-workbench-layout/README.md`; Modify `dg-workbench-layout/RECIPE.md` | T1 | 2 | V2 |
| T3 dg-changes: split copy and `props.side` removed; every file open returns to Terminals; mode chips and mode follow the rail's Files or Changes | medium | mid | Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/mods/dg-changes/files-model.js`; Create `dg-changes/tests/side-mode.test.mjs`; Modify `dg-changes/README.md`; Modify `dg-changes/RECIPE.md` | T1 | 2 | V3 |
| T4 dg-agents owns the alert pipeline and dismissal: `publishAlerts(now)` from `render` and a 1 s timer publishes all undismissed cards as `agents.alerts`, command `dg-agents.dismiss-alert:<id>`; dg-inbox draws the first 3 at its top; Inbox count from `counts.js` and its own timer; Inbox visibility reads the side bar | medium | mid | Create `dg-inbox/mods/dg-inbox/counts.js`; Create `dg-inbox/tests/counts.test.mjs`; Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-inbox/README.md`; Modify `dg-inbox/RECIPE.md`; Modify `dg-agents/mods/dg-agents/main.js`; Modify `dg-agents/mods/dg-agents/alerts.js`; Modify `dg-agents/tests/alerts.test.mjs`; Modify `dg-agents/README.md`; Modify `dg-agents/RECIPE.md` | T1 | 2 | V4 |
| T5 Tab bar search and file picker reveal open Files; status bar PR highlight reads the side bar; brand toggle collapses the side bar | low | mid | Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `dg-tabs/README.md`; Modify `dg-tabs/RECIPE.md`; Modify `dg-file-picker/mods/dg-file-picker/main.js`; Modify `dg-file-picker/RECIPE.md`; Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/README.md`; Modify `dg-status-bar/RECIPE.md`; Modify `dg-workspace-chrome/mods/dg-workspace-chrome/main.js`; Modify `dg-workspace-chrome/README.md`; Modify `dg-workspace-chrome/RECIPE.md` | T1 | 2 | V5 |
| T6 Root README tour and mod row; page and panel READMEs; old mockup marked superseded; old plan archived with the check and manual-step mapping | low | cheap | Modify `README.md`; Modify `dg-dashboard/README.md`; Modify `dg-dashboard/RECIPE.md`; Modify `dg-files/README.md`; Modify `dg-files/RECIPE.md`; Modify `dg-skills/README.md`; Modify `dg-skills/RECIPE.md`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md`; Modify `dg-usage/README.md`; Modify `docs/mockups/openbot-top5.html`; Delete `docs/tasks/plan-openbot-top5.md`; Create `docs/tasks/archive/2026-12-openbot-top5.md` | T2, T3, T4, T5 | 3 | V6 |
| T7 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-openbot-rail.md` | T1, T2, T3, T4, T5, T6 | 4 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-openbot-rail.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Order: group 1 (T1), then the stop rules below, then group 2 (T2, T3, T4, T5 in parallel; owns are disjoint; the layout and its callers land in one commit), group 3 (T6), group 4 (T7).

Stop rules from T1's verdicts, so no worker has to choose:
- `side-stack: no` or `main-keeps-side: no` or `rail-render: no`: the session stops before group 2, writes the shift under `## As built at close`, and re-plans with the person.
- `side-stack: hide-show`: T2 builds the side panels as sibling blocks in `sidebar`, one shown at a time with `layout.show`/`layout.hide`, using the tree T1 records under `## Chosen tree`.
- Any verdict `needs-live`: the session runs Manual M1 with the person before group 2.
- `side-resize: handle`: `sidebar` gets `resizable: true`, `min: 220`, `max: 480`. `side-resize: resize-only` or `no`: `sidebar` stays `resizable: false` at 280 px (min 220 and max 480 stay in the tree even when `resizable` is false); the session tells the person that dragging is not possible.
- The verdicts `side-stack` and `side-collapse` give `caps = {show, collapse}` (`select` or `hide-show`; `hide` or `resize-zero`); T2 passes `caps` to `layoutOps`.
- `side-collapse: hide`: collapse is `layout.hide {id: "sidebar"}`, reopen `layout.show`. `resize-zero`: collapse is `layout.resize {id: "sidebar", px: 0}` after storing the width in `state.width` (persisted, see below), reopen restores it. `no`: no collapse; a click on the selected icon does nothing and `ctrl-space 0` is not bound.
- `side-state-kept: no`: dg-nav keeps `{side, collapsed}` in `localStorage` key `rail.state` and re-applies it in `init`. `yes`: `side` and `collapsed` come from `layout()`. Either way, under `resize-zero` dg-nav also persists `{width}` in `rail.state` and restores it in `init` (default 280), because a zero-sized node has no width to read.
- `side-width-fit: partial`: a clipping `dg-changes` is fixed in T3 (chip row wraps); any other clipping mod is listed in Manual M3 and left for a follow-up plan.
- `hidden-timers: paused`: the session stops before T4 and re-plans the Inbox badge source and the alert publishing: both the dg-agents 1 s `publishAlerts` timer and the dg-inbox count timer need to run while their panel is hidden. If T1 shows they cannot, report back instead of moving them.

## Checks

```verify
V1: F=docs/research/rail-spike.md; rg -q '^Verdict side-stack: (select|hide-show|no|needs-live)$' $F && rg -q '^Verdict side-resize: (handle|resize-only|no|needs-live)$' $F && rg -q '^Verdict side-collapse: (hide|resize-zero|no|needs-live)$' $F && rg -q '^Verdict side-state-kept: (yes|no|needs-live)$' $F && rg -q '^Verdict rail-render: (yes|no|needs-live)$' $F && rg -q '^Verdict side-width-fit: (yes|partial|needs-live)$' $F && rg -q '^Verdict main-keeps-side: (yes|no|needs-live)$' $F && rg -q '^Verdict hidden-timers: (run|paused|needs-live)$' $F && for m in dg-spaces dg-agents dg-changes dg-prs dg-tasks dg-inbox; do rg -q "^Fit $m: (ok|clips .+|needs-live)\$" $F || exit 1; done && rg -q '^Tooltip: (seen|needs-live)$' $F && rg -q '^Restored layout: ' $F && python3 -I -c 'import json,sys; json.load(open(sys.argv[1]))' docs/research/spike-rail-layout.json && test ! -e "$HOME/.config/herdr-app/layouts/spike-rail.json" && test ! -e "$HOME/.config/herdr-app/mods/spike-rail"
V2: bun test dg-nav/tests/nav.test.mjs dg-nav/tests/layout.test.mjs && herdr-app check dg-nav/mods/dg-nav 2>&1 | grep -q 'check passed' && cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && sed 's/"layout:main-folders"/"layout:dg-workbench-layout"/' setup/keys.json | cmp -s - dg-workbench-layout/keys.json && rg -qF '"ctrl-space 1": "dg-nav.view:spaces"' setup/keys.json && rg -qF '"ctrl-space 9": "dg-nav.view:skills"' setup/keys.json && rg -qF '"ctrl-shift-e": "pane.split:down"' setup/keys.json && ! rg -qF '"dg-nav.view:terminals"' setup/keys.json && ! rg -q 'side-changes|"side": true|"sidebar-footer"|"id": "nav"' setup/main-folders.json && ! rg -q 'toggle-split|nav\.json|nav\.model|renameSection' dg-nav/mods/dg-nav/main.js dg-nav/mods/dg-nav/nav.js && for i in dashboard usage skills; do test -s dg-nav/mods/dg-nav/icons/$i.svg || exit 1; done
V3: bun test dg-changes/tests/side-mode.test.mjs dg-changes/tests && herdr-app check dg-changes/mods/dg-changes 2>&1 | grep -q 'check passed' && F=dg-changes/mods/dg-changes/main.js && ! rg -q 'props\(\)\.side|p\.side|this\.side\b' $F && rg -qF 'modeForSide(' $F && rg -qF 'export function modeForSide' dg-changes/mods/dg-changes/files-model.js && rg -qF 'export function chipsForSide' dg-changes/mods/dg-changes/files-model.js && ! rg -q -i 'terminals split|side: true|props\.side' dg-changes/README.md dg-changes/RECIPE.md
V4: bun test dg-inbox/tests/counts.test.mjs dg-inbox/tests dg-agents/tests && test -e dg-agents/mods/dg-agents/alerts.js && test -e dg-agents/tests/alerts.test.mjs && A=dg-agents/mods/dg-agents/main.js && rg -qF 'setShared("agents.alerts"' $A && rg -qF 'dismiss-alert' $A && rg -qF 'publishAlerts(' $A && rg -q 'timer\.every\(1000' $A && ! rg -qF 'ag-alerts' $A && F=dg-inbox/mods/dg-inbox/main.js && rg -qF 'from "./counts.js"' $F && rg -qF 'shared("agents.alerts")' $F && rg -qF 'dg-agents.dismiss-alert:' $F && ! rg -qF 'alerts.dismissed' $F && rg -qF 'nav?.side === "inbox"' $F && ! rg -qF 'id === "inbox"' $F && rg -qF 'if (changed) cx.notify();' $F && rg -q 'tasksOn\(' $F && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && herdr-app check dg-agents/mods/dg-agents 2>&1 | grep -q 'check passed'
V5: rg -qF 'dg-nav.view:files' dg-tabs/mods/dg-tabs/main.js && ! rg -qF 'dg-nav.view:changes' dg-tabs/mods/dg-tabs/main.js dg-tabs/README.md dg-tabs/RECIPE.md && rg -qF 'dg-nav.view:files' dg-file-picker/mods/dg-file-picker/main.js && ! rg -qF 'dg-nav.view:changes' dg-file-picker/mods/dg-file-picker/main.js dg-file-picker/RECIPE.md && F=dg-status-bar/mods/dg-status-bar/main.js && rg -qF 'nav?.side === "prs"' $F && rg -qF 'const exec = limited(hostExec, { max: 3 });' $F && rg -qF 'if (!cfg.showMedia) {' $F && rg -q 'pollDelay\(' $F && rg -qF 'dg-nav.toggle-side' dg-workspace-chrome/mods/dg-workspace-chrome/main.js && bun test dg-tabs/tests dg-status-bar/tests && for m in dg-tabs dg-file-picker dg-status-bar dg-workspace-chrome; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
V6: rg -qF '[`dg-nav`](dg-nav/README.md)' README.md && rg -q -i 'rail' README.md && ! rg -q -i 'left nav|changes split|terminals split|toggle-split|nav section' README.md dg-nav dg-workbench-layout dg-changes dg-inbox dg-agents dg-tabs dg-file-picker dg-status-bar dg-workspace-chrome dg-dashboard dg-files dg-skills dg-tasks dg-usage --glob '*.md' && test ! -e docs/tasks/plan-openbot-top5.md && rg -q '^Superseded by: plan-openbot-rail' docs/tasks/archive/2026-12-openbot-top5.md && rg -qF 'Superseded by openbot-rail.html' docs/mockups/openbot-top5.html && bun test dg-nav/tests dg-changes/tests dg-inbox/tests dg-agents/tests dg-tabs/tests dg-status-bar/tests dg-spaces/tests dg-dashboard/tests dg-usage/tests dg-skills/tests dg-prs/tests dg-tasks/tests
```

## Decisions

1. **Spike first (T1), same method as the old plan's T1.** The layout node fields (`resizable`, `min`, `max`, `hidden`) are not typed in `gpui-kit.d.ts` (`layout()` returns `unknown`, `dg-nav/mods/dg-nav/gpui-kit.d.ts:22674`; layout commands exist only as a comment, `:22451-22452`), so the side bar's resize, collapse and state are [UNVERIFIED] until V1. `tooltip(text)` exists (`:989`) [UNVERIFIED on screen; Manual M2 hovers].
2. **Layout.** `root` children become: `rail` (block, 44 px, `window_drag: true`, mod dg-nav), `sidebar` (column, 280 px, min 220, max 480, `resizable` per T1; children: the stack `sidebar-body`), `work` (unchanged apart from `views`). `sidebar-body` children, in order: `spaces` (a column: `brand` 46 px with `window_drag: true` and mod `dg-workspace-chrome` (no props; it replaces the shipped `workspace-chrome` so T5 can rewire its toggle), then `sidebar-lists` with `spaces` (dg-spaces) and `agents` (dg-agents) as today, `setup/main-folders.json:58-84`), `changes` (dg-changes, the only instance, serving both Files and Changes), `prs` (dg-prs), `tasks` (dg-tasks), `inbox` (dg-inbox). `views` children: `terminals` (the dg-tabs bar and `work-body` holding only `main`; `side` is deleted), `dashboard`, `usage`, `skills`. Deleted nodes: `nav` (308 px, `:47-55`), `sidebar-footer` (`:86-96`; Settings and Add machine move to the rail), `side` and `side-changes` (`:164-180`), and the `views` children `changes`, `prs`, `tasks`, `inbox`. Root keys (`:1-24`) and floating entries stay.
3. **What each id does** (`dg-nav.view:<id>`, keys, rail clicks). State = `{side, page, collapsed, width, focus}`; `page` null means Terminals; `width` is kept only for `resize-zero` (`caps.collapse`); `focus` (the `{space, tab}` baseline) exists only while a page is shown.
    - Side ids `spaces`, `files`, `changes`, `prs`, `tasks`, `inbox`: select the `sidebar-body` child (`files` and `changes` both select `changes`), reopen the side bar if collapsed, and set `page` to null (Terminals). The command never collapses.
    - A rail click on a side icon: if a page is shown, or the icon is not the current side, same as the command; else (current side, Terminals shown) toggle `collapsed`.
    - Page ids `dashboard`, `usage`, `skills`: select that `views` child; the side bar is untouched (a page covers only the main area, so the Inbox panel stays visible and keeps rendering). A rail click on the shown page does nothing more.
    - `terminals`: select `views` → `terminals`; side bar untouched. Kept for dg-changes, dg-file-picker, alert clicks and `tools/demo/shoot.sh`.
    - `dg-nav.toggle-side`: collapse or reopen; main untouched.
    - Unknown ids are ignored.
    - While a page is shown, dg-nav reads `focused()` every 500 ms; a change of `space` or `tab` selects Terminals (Open question 2). The baseline `{space, tab}` is read from `focused()` when a page is selected and kept in `state.focus` (cleared when Terminals return); the comparison is a pure `focusChanged(a, b)` in `nav.js` (null or undefined on either side means no change) and is unit-tested; `main.js` dispatches `{type: 'focus-change'}` only when it returns true.
    - dg-nav publishes `nav.view` = `{id: page ?? "terminals", side, collapsed, at}` after every change. Page mods keep reading `nav.view.id` (`dg-dashboard/mods/dg-dashboard/main.js:64`, `dg-usage/mods/dg-usage/main.js:58`, `dg-skills/mods/dg-skills/main.js:141`), unchanged. Side readers use `side` and `collapsed`.
    - In `init`, dg-nav reads the current picks from `layout()` (`views` active, `sidebar-body` active, `sidebar` hidden or width), because `.state` keeps old picks (`docs/research/views-spike.md` notes); a pick that no longer exists (e.g. an old `views` → `changes`) becomes Terminals. `side` and `collapsed`: from `layout()` picks when `side-state-kept: yes`, from `localStorage rail.state` when `no`. `width`: under `caps.collapse = resize-zero` dg-nav ALWAYS writes `{width}` to `rail.state` and restores it here (default 280), even when `side-state-kept: yes`. `page` and `focus` are never persisted: after a restart it is Terminals.
4. **Rail rendering** (mockup lines 85-100). Top: the Herdr logo (`image("frame/welcome/herdr.png")`, as `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:47`). Then the six side icons, a 1 px separator, the three page icons, a filler, Settings (`run("mod.open", {name: "dg-settings"})`, with the accent dot when `updates().app.ready`, as `:44-45`) and Add machine (`run("mod.open", {name: "machine-add"})`, `:46`). Each icon is 44×40 with `.tooltip("<Label> (Ctrl+Space <n>)")` (Settings: `Settings (Ctrl+,)`, `setup/keys.json:60`; Add machine: no key). The current side icon (side bar open, Terminals shown) gets a 2 px accent bar on its left edge; the current side icon while collapsed or under a page gets a lighter color only; the shown page icon gets the bar. Badges: Inbox shows a red count `inbox.count.needsYou + inbox.count.alerts` when above 0; Usage shows a red dot when any `status.signals.usage[].level` is `critical` (today's `usageCritical`, `dg-nav/mods/dg-nav/nav.js:174`). The rail reuses shipped icons: files `mods/workspace-chrome/files.svg`, changes `mods/dg-changes/changes.svg`, prs `mods/dg-prs/pull-request.svg`, tasks `mods/dg-tasks/tasks.svg`, inbox `mods/dg-inbox/inbox.svg`, spaces `mods/workspace-chrome/layers.svg` (checked with `rg`, `dg-nav/mods/dg-nav/nav.js:10-15` and `dg-settings/mods/dg-settings/main.js:29-36`). Only `dashboard.svg`, `usage.svg` and `skills.svg` are new files in `dg-nav/mods/dg-nav/icons/`, copied from the mockup's paths (`stroke="currentColor"`, 24×24 viewBox) and loaded with `svg("mods/dg-nav/icons/<id>.svg")` (T1 checks that form); Settings and Add machine reuse `mods/workspace-chrome/settings.svg` and `plus.svg`.
5. **Keys** (`setup/keys.json:51-58` replaced): `ctrl-space 1`..`ctrl-space 9` = `dg-nav.view:` spaces, files, changes, prs, tasks, inbox, dashboard, usage, skills (the mockup's tooltips); `ctrl-space 0` = `dg-nav.toggle-side` (dropped on `side-collapse: no`). Free at `210e1de`: the only other `ctrl-space` keys are `shift-n`, `shift-p` (`setup/keys.json:98-99`). `ctrl-shift-e` stays `pane.split:down` (`:62`), `ctrl-shift-f` stays `dg-tabs.search` (`:50`). No key for Terminals: any side key returns to it.
6. **One dg-changes serves Files and Changes.** dg-changes reads `shared("nav.view")` in its existing poll and keeps `this.navSide`. The pure `modeForSide(side, mode)` in `files-model.js`: `files` → mode stays if `files` or `search`, else `files`; `changes` → stays if `changes` or `history`, else `changes`; anything else (no dg-nav) → mode unchanged. `chipsForSide(side)` returns the chips shown: `files` → Files, Search; `changes` → Changes, History; else all four (`main.js:1380-1383`). A `dg-changes.ask` still wins for its own mode (`main.js:1054-1058`). `props.side` is gone, so every file open runs `dg-nav.view:terminals` (`main.js:105-108`, `:224`, `:502`): a page may be shown while Files is open beside it.
7. **dg-agents owns the whole alert pipeline and the dismissal; dg-inbox draws.** dg-agents has no scan timer: it builds the cards inside `render` (`:583`, inputs `onList` after `track(list, now)` at `:386`, `label` at `:463`). T4 extracts from `render` a method `publishAlerts(now)` that computes `onList` (`onMachine(agents(), shared("space-folders.machine"))` after `track`), `label`, the cards from `alerts.js` and the pruning of `alerts.dismissed`, then runs `setShared("agents.alerts", {cards, more: 0})`. `cards` = ALL undismissed cards, uncapped (the `MAX_CARDS` cap of `buildAlerts` is not applied: a new pure export of `alerts.js` returns `allAlerts` minus dismissed), each `{id, kind, text, sub, action}` where `id` = `alertKey`, `action` = `{go, terminal}` as today's `c.go` and `c.terminal`; `more` is unused. `render` calls `publishAlerts(Date.now())` and so does a new `cx.timer.every(1000, ...)` in `init`, which runs while dg-agents is hidden behind another side panel; `setShared` runs only when the cards changed. Dismissal has one owner: dg-agents keeps the `alerts.dismissed` `localStorage` key and its pruning (`:105`, `:213-216`); `init` adds a loop `for (;;) cmd = String(await nextCommand())` (the pattern of `dg-nav/mods/dg-nav/main.js:62-67`, guarded by `checking()`; dg-agents has one instance, `setup/main-folders.json:80`) that handles `dismiss-alert:<id>` by adding `<id>` to the set, writing the key and calling `publishAlerts`. mod.json needs no change (mods declare no commands there). The card drawing leaves dg-agents render (`:205-248`, `:583`, `:610`). dg-inbox reads `shared("agents.alerts")`, draws the first 3 cards and its own "+N more" row under an "Alerts" header (drawing code moved from `dg-agents/mods/dg-agents/main.js:205-248`); its × runs `run("dg-agents.dismiss-alert:<id>")` and never touches `alerts.dismissed`. Clicks: usage → `dg-nav.view:usage`; agent kinds → `agent.focus {terminal}` then `dg-nav.view:terminals`; disk → none.
8. **Inbox count from a timer.** `inbox.count` = `{needsYou, alerts}` (the unused `asks` field is removed); `alerts` = `agents.alerts.cards.length` (all undismissed cards, not the 3 drawn; it already holds the usage and disk cards built from `status.signals`, so they are not counted twice). A pure function `inboxCounts({items, alerts})` (`alerts` = the cards array) → `{needsYou, alerts}` is exported from `dg-inbox/mods/dg-inbox/counts.js`; `main.js` calls it from `render` and from a new separate 1 s timer that runs without the `visible()` guard (`autoSeen` keeps its guard, `dg-inbox/mods/dg-inbox/main.js:60`), and `setShared` runs only when the value changed. Today it is set only in `render` (`:466`), which may not run while the panel is hidden [UNVERIFIED; settled by Manual M5 (watch the Inbox badge with another panel selected)]. `visible()` (`:372-374`) becomes `const nav = shared("nav.view"); return nav?.side === "inbox" && !nav?.collapsed;` (the side bar is still shown beside a page, so it is visible: a page covers only the main area, so the Inbox panel stays visible and keeps rendering).
9. **Other callers.** `dg-tabs.search` sets `dg-changes.ask` `{mode: "search"}` and runs `dg-nav.view:files` (`dg-tabs/mods/dg-tabs/main.js:58`). The file picker's folder reveal runs `dg-nav.view:files` (`dg-file-picker/mods/dg-file-picker/main.js:573`); its file opens keep `dg-nav.view:terminals`. The status bar's PR button highlight becomes `const nav = shared("nav.view"); const prsPanelOpen = nav?.side === "prs" && !nav?.collapsed;` (`dg-status-bar/mods/dg-status-bar/main.js:904`); its `dg-nav.view:prs` clicks (`:239`, `:953`, `:1035`) now open the PRs side panel unchanged. `dg-workspace-chrome`'s `toggleSidebar` runs `dg-nav.toggle-side` when `find(layout(), "rail")` exists, else today's 44 px logic. These callers keep running `dg-nav.view:<id>` with ids that still exist and need no edit: dg-changes `:1130`, dg-file-picker `:77/:89/:98` (except `:573` above), dg-inbox `:431-436` (`:373` is `visible()`, edited by T4). Their tests stay as they are. Unchanged and still valid: dg-spaces and dg-changes PR chips (`dg-nav.view:prs`), dg-inbox rows (`prs|tasks|skills`), the usage card (`usage`), `tools/demo/shoot.sh:20`.
10. **Old plan superseded.** T6 moves `docs/tasks/plan-openbot-top5.md` to `docs/tasks/archive/2026-12-openbot-top5.md` (`git mv`), sets its Status to `superseded by plan-openbot-rail on <date>; M1-M8 moved or obsolete`, ticks its manual box with that text, and adds under its `## As built at close` a block starting `Superseded by: plan-openbot-rail` with the mapping below (here `old #n` is the old plan's check `V<n>`; in the archived file write it as `V<n>`, and this plan's checks as `plan-openbot-rail V<n>`). Old checks this plan changes: old #4 (keys `ctrl-space 1` = terminals, `nav` block) → V2; old #5 (`dg-nav.view:changes` in dg-tabs) → V5, and its Inbox part → V4; old #7 (`dg-agents/tests/alerts.test.mjs`) → V4; old #11 (README tour) → V6; old #3 (old mockup ids) stays true, the mockup is kept and marked superseded; old #1, #2, #6, #8, #9, #10 and #12 are unchanged. Old manual steps: M1, M2, M4 obsolete (M4's page part → new M4); M3 → new M2; M5 → new M5; M6 → new M6; M7 → new M7; M8 → new M8.
11. **The old mockup stays.** `docs/mockups/openbot-top5.html` gets an HTML comment and a one-line banner `Superseded by openbot-rail.html` after `<body>`; its ids stay (old V3).
12. **Branch** `feat/openbot-top5`; the work joins PR #13.

## Alternatives considered

- Keep the text nav, narrower: the person rejected it after use (308 px of sidebar, Spaces and Agents hidden).
- Two dg-changes instances for Files and Changes: doubles git polling per space (`plan-perf-resources`), the root cause the split already had.
- A new rail mod beside dg-nav: every caller of `dg-nav.view:<id>` (71 hits, explorer, 2026-12-11) would change; keeping the mod and command keeps them.
- Alerts drawn in dg-agents: the mockup puts them in the Inbox, and the Agents list now hides behind other side panels.
- Space clicks call `dg-nav.view:terminals` from dg-spaces: misses keyboard space switching and spreads layout knowledge; dg-nav watching `focused()` covers every path in one mod.
- Persist state in `nav.json`: Herdr's `.state` may already keep it (T1); `localStorage` is the fallback, no file format to keep.

## Non-goals

- Redesigning dg-prs, dg-tasks or dg-inbox for 220-480 px beyond what T1 finds clipping in dg-changes.
- Removing the old narrow-sidebar code in dg-agents, dg-spaces and dg-workspace-chrome (under 160 px it never triggers with `min: 220`).
- macOS traffic-light padding with the rail (`dg-tabs/mods/dg-tabs/main.js:287`).
- New `preview.png` images and `tools/demo/shoot.sh` crops.
- Usage, Dashboard, per-skill cost, pins and sections, Settings extras and `status.signals`: kept as built.

## Risks

- Hover tooltips and drag-resize cannot be driven from the CLI: T1 can only shoot them; Manual M2 confirms.
- `.state` holds old picks (`views` → `changes`); dg-nav maps them to Terminals in `init` (Decision 3).
- Merge with `plan-quick-open-files-tab` (other branch): conflicts in dg-changes, dg-tabs, keys and README; its `askChanges` must run `dg-nav.view:files`.
- Hidden side panels keep polling (`docs/research/views-spike.md`, `hidden-timers: run`), as they did as views.

## Rollback

Group 2 is one commit and T6 another on `feat/openbot-top5`; revert them to get the text nav back. `install.sh` links `~/.config/herdr-app/layouts/dg-workbench-layout.json` to `dg-workbench-layout/layouts/dg-workbench-layout.json` (`install.sh:62-70`); the person's live Herdr may instead use the `~/src/dotfiles` copy (not touched by this plan). Reverting `setup/` and `dg-workbench-layout/` and restarting Herdr restores it. `localStorage` key `rail.state` and the old `~/.config/herdr-app/data/nav/nav.json` can be deleted safely.

## Context

- Layout today: `setup/main-folders.json:25-33` (`sidebar` 268 px, min 44, max 480, `resizable: false`), `:36-43` (`brand`, shipped `workspace-chrome`, `window_drag`), `:47-54` (`nav` 308 px), `:58-84` (`sidebar-lists`), `:86-96` (`sidebar-footer`, dg-workspace-chrome `footer: true`), `:101-108` (`work`, `views`), `:164-180` (`side`).
- dg-nav today: `dg-nav/mods/dg-nav/nav.js:8-174` (sections model, `navHeight`, `parseCommand`, `viewOfCommand`, `inboxBadge`, `usageCritical`); `main.js:56-146` (`nav.json`, `nav.model`, `layout.select` of `views`, `layout.show` of `side`, `layout.resize` of `nav`).
- Callers: `dg-tabs/mods/dg-tabs/main.js:58`; `dg-changes/mods/dg-changes/main.js:105-108`, `:185-186`, `:224`, `:502`, `:1130`; `dg-file-picker/mods/dg-file-picker/main.js:77`, `:89`, `:98`, `:573`; `dg-status-bar/mods/dg-status-bar/main.js:239`, `:904`, `:953`, `:1035`; `dg-inbox/mods/dg-inbox/main.js:373`, `:431-436`; `dg-agents/mods/dg-agents/main.js:232`; `dg-spaces/mods/dg-spaces/main.js:1473`; `dg-status-bar/mods/dg-status-bar/usage-card.js:265`, `:280`.
- Alerts: `dg-agents/mods/dg-agents/alerts.js:6-51` (`MAX_CARDS`, `alertKey`, `allAlerts`, `buildAlerts`); `main.js:8`, `:105`, `:205-248`, `:583`, `:610`; tests `dg-agents/tests/alerts.test.mjs:3-54`. Inbox: `dg-inbox/mods/dg-inbox/main.js:56-60` (timers), `:372-374`, `:457-466`.
- dg-changes modes: `main.js:19-29` (`MODE_KEY`), `:509-522` (`setMode`), `:1054-1058` (`takeAsk`), `:1380-1383` (chips).
- Brand and footer: `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:15-24` (`narrow`, `toggleSidebar`), `:35-46` (footer rows).
- API: `gpui-kit.d.ts:989` (`tooltip`), `:748` (`on_size_change`), `:22451-22452` (layout commands), `:22521` (`spaces`), `:22663` (`focused`), `:22751` (`updates`).
- Previous spike: `docs/research/views-spike.md` (stack works; hidden views keep timers; `.state` keeps picks; resize of a block persists in `.state`).
- Consultants: none; the planner runs on the strong tier, which consults nobody. Explorers: 6, cheap tier (one did not reply in time; its facts were read directly).

## Task detail

### T1 Spike (live)
Read `dg-nav/mods/dg-nav/gpui-kit.d.ts` (layout comment `:22451`, `tooltip`, `focused`), `docs/research/views-spike.md` (its method and safeguards), `setup/main-folders.json` and the mockup.
1. Write `docs/research/spike-rail-layout.json`: the layout of Decision 2, with stand-ins: `rail` = a throwaway mod `spike-rail` written in the scratchpad (three icons from the mockup as SVG files, plus a check that a path of the form `mods/spike-rail/icons/<id>.svg` renders, one `.tooltip()`, one red badge, one 2 px accent bar, clicks that run `layout.select` on `sidebar-body` and `layout.hide`/`show` of `sidebar`), `dashboard` and `usage` = dg-tasks stand-ins as last time; the rest are the real mods.
2. Note the current layout (`herdr-app status`). Symlink the spike file as `~/.config/herdr-app/layouts/spike-rail.json` and the throwaway mod folder as `~/.config/herdr-app/mods/spike-rail`; `herdr-app check` it; `herdr-app do layout.switch {"name":"spike-rail"}`. Set an EXIT trap that switches back and removes both symlinks.
3. Test, recording `herdr-app status` errors and one `herdr-app shot` per step in the scratchpad, never in the repo:
   - (a) `layout.select {stack: "sidebar-body", child: <each>}`; `side-stack: select`. If it fails, try sibling blocks with `layout.show`/`hide` → `hide-show`.
   - (b) With `sidebar` `resizable: true`: is a divider drawn (shot), and do `layout.resize {id: "sidebar", px: 150|300|600}` clamp to 220-480 (`.state`)? → `side-resize: handle|resize-only|no`. Then `layout.hide`/`show {id: "sidebar"}`, else `layout.resize` to 0 → `side-collapse`. Switch to `main-folders` and back to `spike-rail`: are `sidebar-body` pick, hidden and width kept (`.state`)? → `side-state-kept`.
   - (c) The rail at 44 px: icons tinted by `text_color`, badge, accent bar, separator, clicks reach the icons in a `window_drag` block (shot) → `rail-render`; a line `Tooltip: seen|needs-live`.
   - (d) At 220, 280 and 480 px, shoot each side panel; one line `Fit <mod>: ok|clips <what>|needs-live` for dg-spaces, dg-agents, dg-changes, dg-prs, dg-tasks, dg-inbox → `side-width-fit`.
   - (e) `layout.select {stack: "views", child: "dashboard"}` then back: the side bar's pick and width are unchanged, `hc ls --json` lists the same terminals, and `hc send` of `echo spike` to a scratch terminal you start works → `main-keeps-side`.
   - (f) The `/proc` sampler of the old spike for `herdr-tasks` processes while `tasks` and `inbox` are hidden → `hidden-timers`.
4. Restore: switch to the noted layout, remove both symlinks, kill and remove only the scratch terminal. Never use `--force`; never type into a terminal you did not start.

Write `docs/research/rail-spike.md` with every verdict line V1 reads, `Restored layout: <name>`, evidence per step, and `## Chosen tree` holding the exact working JSON of `sidebar` and `work`. If no window is running, every verdict is `needs-live` and the file lists M1's steps.

### T2 dg-nav as the rail; layout; keys
The session edits this text to the branch chosen by the T1 verdicts before dispatch; T2 implements and tests only that branch, no dead modes.
- `nav.js` (pure, replaces the sections model): `ITEMS` (`{id, label, kind: "side"|"page", key}` in rail order), `SIDE_IDS`, `PAGE_IDS`, `panelOf(id)` (`files` → `changes`), `parseCommand(cmd)` (`view:<id>`, `toggle-side`; else null), `reduce(state, action)` for `{type: "view", id}`, `{type: "click", id}`, `{type: "toggle-side"}`, `{type: "focus-change"}` per Decision 3, `layoutOps(prev, next, caps)` with `caps = {show: "select"|"hide-show", collapse: "hide"|"resize-zero"}` → the `[command, args]` list (for `resize-zero` the width is kept in `state.width`, default 280 when none), `focusChanged(a, b)`, `stateFromLayout(tree)`, `navView(state, at)`, `tooltipOf(item)`, `inboxBadge(count)` (needsYou + alerts), `usageCritical(signals)` (kept).
- `main.js`: renders Decision 4; its `nextCommand` loop handles `view:<id>` and `toggle-side`; a 500 ms `focused()` watch only while a page is shown; `localStorage` `rail.state` holds `{side, collapsed}` only on `side-state-kept: no`, and `{width}` always under `resize-zero`. Delete the sections UI, menus, `nav.json`, `nav.model`, `toggle-split`, `next-view`, `prev-view` and the self-resize.
- `mod.json`: title `Rail`; name unchanged.
- Layout: copy T1's `## Chosen tree` into `setup/main-folders.json` per Decision 2 and the stop rules, then run `tools/sync-layout.sh`. Keys per Decision 5 in `setup/keys.json`; the script regenerates the copy.
- `layout.test.mjs` asserts: root children `rail`, `sidebar`, `work` in order; `rail` 44 px, dg-nav, `window_drag`; `sidebar` 280 px, min 220, max 480; `sidebar-body` children and mods per Decision 2; `brand` uses `dg-workspace-chrome`; `views` children `terminals`, `dashboard`, `usage`, `skills`; exactly one dg-changes block; no node `nav`, `side`, `panel`, `sidebar-footer`.
- README and RECIPE: rewrite for the rail (items, ids table of Decision 3, keys, badges, `nav.view` shape), following `dg-inbox/README.md`'s pattern; the doc rule in Scope for the two dg-workbench-layout docs.

### T3 dg-changes
Add `modeForSide` and `chipsForSide` to `files-model.js` (Decision 6). In `main.js`: drop `this.side` and `props().side`; `openFileTab(args)` always runs `dg-nav.view:terminals`; read `shared("nav.view")?.side` into `this.navSide` in `render`, next to the poll that already reads `shared()` (`shared("files-tabs.reveal")` at `main.js:1038`, `shared("dg-changes.ask")` at `:1054`), call `setMode(modeForSide(...))` on a change, and render `chipsForSide(this.navSide)`. If T1 says `Fit dg-changes: clips`, let the chip row wrap. Docs per the Scope rule (`README.md:62`, `RECIPE.md:43`, `:68`, `:105`).

### T4 Alerts: Agents owns, the Inbox draws
`alerts.js` and its test stay in dg-agents (Decision 7). In dg-agents: extract `publishAlerts(now)` from `render` (inputs `onList`, `label`, `track`, cards, pruning), call it from `render` and from a new `cx.timer.every(1000, ...)` that runs while hidden, publish `setShared("agents.alerts", {cards, more: 0})` with all undismissed cards, add the `dismiss-alert:<id>` command loop, remove the card drawing and its two call lines; keep the `status.signals` read and `alerts.dismissed`. Add the pure `alerts.js` export and its tests. In dg-inbox: read `agents.alerts`, draw the first 3 and "+N more", run `dg-agents.dismiss-alert:<id>` on ×, never touch `alerts.dismissed`; add `counts.js` and the separate count timer (Decision 8). Docs per the Scope rule; dg-agents docs say it publishes all cards, owns the dismissal and no longer draws them; dg-inbox docs add the cards and the new `inbox.count` shape.

### T5 Callers
Edits of Decision 9, each one line or a small block. Docs per the Scope rule; `dg-file-picker/RECIPE.md:25`, `:37`, `:49` and the dg-tabs lines name `files`; dg-workspace-chrome docs describe the rail case of the toggle.

### T6 Docs and the old plan
- `README.md`: line 7 and the tour section `### Left nav and views` (`:45-47`) become `### Rail, side bar and pages`, describing Decisions 2-5 in the tour's style; the `dg-nav` row (`:28`) describes the rail.
- The page and panel READMEs and RECIPEs in owns: the Scope doc rule (dg-dashboard, dg-usage, dg-skills are pages opened from the rail; dg-files and dg-tasks content is a side-bar panel).
- `docs/mockups/openbot-top5.html` and the old plan: Decisions 10 and 11.

## Tests

- T1: n/a, a spike. V1 checks the verdicts, the restore and that both symlinks are gone.
- T2 `nav.test.mjs`:
  - happy: `focusChanged` true when `space` or `tab` differs, false when either side is null or undefined; `view:files` from a page → side `files`, page null, panel `changes`; a click on the current side with Terminals shown collapses, a second reopens; `view:usage` keeps the side bar; `toggle-side`; `focus-change` while a page is shown → Terminals; `inboxBadge({needsYou: 1, alerts: 2})` = 3; tooltip text `Files (Ctrl+Space 2)`.
  - edge: unknown id → no change; a side command while collapsed reopens and never collapses; `stateFromLayout` with an old `views` pick `changes` → Terminals; missing `inbox.count` → no badge.
  - `layout.test.mjs`: the tree assertions in T2 detail.
- T3 `side-mode.test.mjs`: `modeForSide` for each side and mode, `search` kept under `files`, `history` kept under `changes`, unknown side unchanged; `chipsForSide` for both sides and none. Existing suites pass.
- T4: the existing `dg-agents/tests/alerts.test.mjs` tests stay and pass; new tests there cover the uncapped undismissed export (more than 3 cards all returned, a dismissed id dropped, a stale dismissed id pruned); the dg-agents suite grows from 12. The `dg-agents.dismiss-alert:` write path is exercised live by M5. `dg-inbox/tests/counts.test.mjs` tests `inboxCounts({items, alerts})` → `{needsYou, alerts}`.
- T5: existing dg-tabs and dg-status-bar suites; V5's `rg`.
- T6: V6 (docs, archive, every touched suite).

## As built
- T1 verdicts: select, handle, hide, state kept; `rail-render` and `Tooltip` stayed `needs-live`, so T2 was built on the documented `stop_propagation` opt-out and M1 is checked live with M2. If clicks start a window drag, drop `window_drag` from the rail.
- T4: dg-agents also got a 1 s timer that runs `track()` itself; `inbox.count` is published by a separate 1 s timer in dg-inbox. Both run while hidden (M5 checks the cost).
- Known caveats: Files comes back as Changes after an app restart (the layout cannot tell them apart; fix needs `rail.state`); the id `spaces` appears twice in the layout (container and dg-spaces block; rename the inner one if Herdr complains, which loses the saved split); dg-tasks and dg-inbox chip rows clip at 220-280 px (M3, follow-up plan); `segmented()` in `look.js` never wraps.
- dg-agents `toggleSidebar` now runs `dg-nav.toggle-side` when a rail exists (session edit, `dg-agents/mods/dg-agents/main.js`).
Planner: strong/medium, 208k tokens, explorers 6, follow-ups 0, consult 0, plan-review 1/15/7.

## Manual steps

- M1 (only if a T1 verdict is `needs-live`): run T1 steps 2-4 with the person watching, then fill in the verdicts.
- M2 (from old M3): restart Herdr. Hover every rail icon (label and shortcut), press `ctrl-space 1`-`9` and `0`, click the current side icon twice (collapse, reopen), drag the side bar edge to both limits, restart and check that side item, width and collapsed state are kept; `herdr-app status` shows no errors and terminals keep running.
- M3 (replaces old M4's panel part): at 220, 280 and 480 px open Spaces (Pinned, sections, folders, Agents), Files (filter, open a file: terminals come back), Changes and History, PRs, Tasks, Inbox: nothing clips.
- M4 (old M4's page part): open Dashboard, Usage and Skills full width, then click a space: Terminals come back and the side bar is unchanged.
- M5 (old M5): one workday with the alert cards at the top of the Inbox: count per kind, false alarms; the Inbox badge equals all undismissed alerts plus needs-you; the Usage dot shows when a window is critical; with another panel selected the Inbox badge still updates; dismiss a card in the Inbox, it disappears and stays gone after restart.
- M6 (old M6): Usage Today total against Claude's `/cost` for one session, within 10 %.
- M7 (old M7): Dashboard: add a card, Ask update, the card fills in under a minute; on a blocked agent the refusal shows.
- M8 (old M8): pin a space, make a section, move a folder into it, switch the dg-spaces Folders setting `folderFold` (the setting that keeps one folder group open) between Manual and Accordion.
- Old M1 and M2 are obsolete (the old spike said `stack`; the old mockup is superseded).

## Todo

- [x] T1 spike verdicts (V1)
- [x] T2 rail, layout, keys (V2)
- [x] T3 dg-changes follows the rail (V3)
- [x] T4 alerts in the Inbox (V4)
- [x] T5 callers (V5)
- [x] T6 docs, old plan archived (V6)
- [ ] Manual M1-M8 (live)

## As built at close

## Baseline
```text
7966ec8a6b7c4fc654c2730d7c891f4296d369c0
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-quick-open-files-tab.md
?? docs/tasks/plan-workflow-canvas.md
```

## Mapping

Superseded by plan-rail-git-tabs (2026-12-11). Old ids map to the new plan as follows (old checks are `V<n>`, new ones `plan-rail-git-tabs V<n>`):

- Old check 2 (keys `ctrl-space 4` = prs ... `9` = skills; the `work` and `terminals` layout tests) → plan-rail-git-tabs V1.
- Old checks 5 and 6 name `dg-file-picker`, retired in PR #12, so their `dg-file-picker` clauses are void. The rest of check 5 (`dg-nav.view:files` in dg-tabs, the status bar pins, `dg-nav.toggle-side`) is carried by plan-rail-git-tabs V2, V3 and V5; check 6's file list loses `dg-file-picker`.
- Old checks 1, 3 (`modeForSide`, `chipsForSide` kept) and 4 (the dg-agents suite grows) still hold.
- Manual steps: M1 → M1 (the rail spike recorded `rail-render: needs-live`, so it applies); M2 → M2 (new key map, Git, `ctrl-w`); M3 → M6 (adds the Git chip row); M4 → M4 (pages are tabs); M5-M8 → M7 (carried unchanged).
