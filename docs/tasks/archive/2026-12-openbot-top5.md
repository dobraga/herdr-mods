# Plan: a left nav replaces the right panel, plus Usage, alerts, Dashboard, skill usage and pins (ideas from openbot)

Status: superseded by plan-openbot-rail on 2026-12-11; M1-M8 moved or obsolete. Earlier: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

No right panel: left-sidebar sections open full-page views, Terminals first. Usage: tokens and estimated cost per period, space, session, model, skill. Sidebar adds alert cards, pins, sections.

## Approach

```mermaid
flowchart LR
  subgraph Sidebar
    N[Nav sections]
    S[Spaces: pinned, sections, folders]
    A[Agents with alert cards]
  end
  subgraph Main
    V{{Views}} --> T[Terminals and tab bar]
    V --> C[Changes] & P[PRs] & K[Tasks] & I[Inbox]
    V --> D[Dashboard] & U[Usage] & SK[Skills]
  end
  N -- open view --> V
  SB[Status bar] -- usage, pace, disk --> A
```

- Spikes first: can the main area swap to full-page mods? Do Claude's logs give per-session and per-skill tokens?
- One nav mod alone knows the layout; others ask it for a view.
- Usage scans Claude's session logs; Herdr has no per-agent tokens.
- Alerts reuse the pace rule; "Ask update" types a prompt into its terminal.

## Steps

- T1 Spike: can the main area swap views (live)
- T2 Spike: tokens, sessions, skill loads in Claude logs
- T3 HTML mockup of the final layout
- T4 Nav mod, layout without right panel, keys
- T5 Tab bar, Changes, picker, Inbox use the nav
- T6 Usage page
- T7 Sidebar alert cards
- T8 Pinned spaces and sections
- T9 Dashboard page with Ask update
- T10 Skills page: loads, tokens, cost
- T11 Root README
- T13 Settings keeps pins, sections

## Tests

- V1 Spike verdicts written; your layout restored.
- V2 Data verdicts written; no log text copied.
- V3 Mockup has every view and sidebar part.
- V4 Nav and layout tests; no right panel; keys synced.
- V5 Moved mods pass tests, never name the panel.
- V6 Scanner, page and pace tests; card links to Usage.
- V7 Alert and signal tests.
- V8 Pin and section tests.
- V9 Dashboard tests; never forces a send.
- V10 Skill cost tests; scanner copies identical.
- V11 README lists new mods; no panel reference left.
- V12 Settings save keeps pins, sections.
- Manual: switch every view; terminals keep running.
- Manual: Ask update fills a card.
- Manual: Usage today against `/cost`.
- Manual: old panel views at full width.

## Risks

- Between T4 and group 4 the layout names missing mods; run them back to back.
- Costs are estimates (list prices, Claude only).

## Open questions

- None open. Approved 2026-12-11: Gate A, the other defaults kept (T1 switches the window, pause after the mockup, space click keeps the view, copies of scanner and pace.js, editable nav, Dashboard kept), and Usage covers Codex, OpenCode and Antigravity too. Default: none.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `hc` = Herdr's terminal CLI (`hc send <terminal> <text>` pastes the text and presses Enter, and refuses a blocked agent unless `--force`); `herdr-app` = the app CLI (`do <command>`, `status`, `shot`, `ls`, `check <mod dir>`, which prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; layout = the JSON tree in `setup/main-folders.json`, copied byte for byte to `dg-workbench-layout/layouts/dg-workbench-layout.json` by `tools/sync-layout.sh`; stack = a layout node that shows one child at a time, switched by `layout.select {stack, child}`; right panel = the layout node `panel` and its stack `panel-body` (children changes, prs, loadout, tasks, inbox); view = one child of the new `views` stack; nav = the new mod `dg-nav`; Terminals view = the dg-tabs bar plus the terminal pane; split = the optional column `side` beside the terminal pane (Gate); `shared(key)`/`setShared(key, v)` = Herdr's state shared across mods; `nextCommand()` = a mod's command queue, fed by `run("<mod>.<cmd>[:<arg>]")` and by keys; `layout()` = the live layout tree; `run("layout.show|hide|toggle|resize|select")` = Herdr's layout commands (`dg-tabs/mods/dg-tabs/gpui-kit.d.ts:22451-22452`); `gpui-kit.d.ts`, `jsconfig.json` = editor stubs, git-ignored (`.gitignore`); openbot = the reference app at `/tmp/claude-1000/s/695186799078/scratchpad/openbot/repo` (untrusted, read-only, never run; if the folder is gone, run `git clone --depth 1 https://github.com/nightly-labs/openbot` into an empty folder; no task needs it, the Context lines that cite it are background only; no code is copied, so NOTICE is unchanged); pace = the percent of a usage window already elapsed (`paceOf`), compared with the used percent by `usageColor`; Claude session log = `~/.claude/projects/<cwd with non-alphanumerics as ->/<sessionId>.jsonl`; session file = `~/.claude/sessions/<pid>.json` (sessionId, cwd, status, statusUpdatedAt); statusline cache = `~/.cache/herdr-statusline/<terminal>.json` (ctx_pct, model), written by a script outside the repo; `skill_usage.py` = the hook `~/.claude/hooks/skill_usage.py`, which counts skill uses into `skills/.usage.json`; scanner = the new `usage-scan.py`; ledger = the scanner's cache `~/.cache/herdr-usage/ledger.json`; RECIPE = a mod's `RECIPE.md` (a brief an agent can rebuild it from); Loadout = today's name of the dg-skills panel, which becomes the Skills view; Spaces = `dg-spaces`, Agents = `dg-agents`, status bar = `dg-status-bar`, tab bar = `dg-tabs`, Changes = `dg-changes`, file picker = `dg-file-picker`, Inbox = `dg-inbox`, PRs = `dg-prs`, Tasks = `dg-tasks`, Skills = `dg-skills`; Manual/Accordion fold = the Spaces setting `space-folders.settings.folderFold`: Manual lets the person open and close folders, Accordion keeps only the active space's folder open and a click on a collapsed folder selects its first space; spike = a time-boxed test whose output is a findings file; verdict line = a line `Verdict <name>: <value>` in a findings file; `docs/research/` = new folder for findings; plan stems (plan-spaces-picker, plan-exec-limit, plan-perf-resources, plan-settings-rework, plan-orca-top5, plan-machine-follow, plan-machine-chips, plan-powertools-learnings, plan-visual-polish-explorer-skills-inbox, plan-unify-files-changes, plan-session-restore, plan-project-search, plan-session-hibernate) = files `docs/tasks/<stem>.md`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5`, made from `main` at `fdc5e7c` before T1.

- New: `dg-nav`, `dg-usage`, `dg-dashboard`, `docs/research/` (three files), `docs/mockups/openbot-top5.html`.
- Changed, as ranges at `fdc5e7c` (workers find each by its text; the README and RECIPE line numbers are only the minimum: in every owned README and RECIPE run `rg -n -i 'panel-body|right panel|tool panel|loadout|workspace.panels' <file>` and rewrite every hit, except `shared("loadout.tab")` and `loadout.svg`, which keep their names):
  - T4: `setup/main-folders.json:1-240` (the sidebar gets a `nav` block after `brand`; the `work` subtree becomes the views tree that T1 records under `## Chosen tree` in `docs/research/views-spike.md`; the `panel` node is deleted); `dg-workbench-layout/layouts/dg-workbench-layout.json` (regenerated copy); `setup/keys.json` and `dg-workbench-layout/keys.json` (new lines in the global block near `:46-52`); `dg-workbench-layout/README.md:44-45`; `dg-workbench-layout/RECIPE.md` (each `panel-body` line). Behaviour change: yes.
  - T5: `dg-tabs/mods/dg-tabs/main.js:60` (search command), `:172-200` (`syncPanel`), `:319-364` (panel buttons, with `inboxBadge` at `:361` and `prBadge` at `:364`), `:405-409` (their calls), `:326` (the `workspace.panels` read); `dg-tabs/RECIPE.md:38`, `:55`; `dg-tabs/README.md` (panel buttons text); `dg-changes/mods/dg-changes/main.js:1115-1124` and each `run("tab.new"` file-open call; `dg-changes/RECIPE.md:68`; `dg-changes/README.md` (each `panel-body` line); `dg-file-picker/mods/dg-file-picker/main.js:95`, `:565-575`; `dg-file-picker/RECIPE.md:37`; `dg-inbox/mods/dg-inbox/main.js:376-384` (`visible`), `:436-448`; `dg-inbox/RECIPE.md:56`, `:77`; `dg-inbox/README.md` (each `panel-body` line); `tools/demo/shoot.sh:20`; `tools/demo/setup.sh:114` (stop seeding `workspace.panels`). Behaviour change: yes.
  - T6: `dg-status-bar/mods/dg-status-bar/usage-settings.js:28-36` (`usageColor` built on `paceLevel`; no behaviour change); `dg-status-bar/mods/dg-status-bar/segments/usage.js:5-6`, `:26-31` (`WINDOW_MS`, `paceOf` move to `pace.js` and are re-exported; no behaviour change); `dg-status-bar/mods/dg-status-bar/usage-card.js` (one link row at the card's end; behaviour change: yes).
  - T7: `dg-status-bar/mods/dg-status-bar/main.js:240-252` (`open-pr`), `:375-395` (after `usage.data` is set), `:555-567` (the popup-only `du` scan `scanDisk`/`readDiskTop`, left as it is; a new 10-minute `df` sampler is added beside it), `:874-877` (`prsPanelOpen`), `:926-927` (PR click handler), `:1008-1014` (PR toggle button and its tooltip "Toggle Pull Requests panel"); `dg-status-bar/mods/dg-status-bar/sysstats.js` (the `df` call inside `readDetail`, `:236-237`, and `:251`); `dg-status-bar/README.md:43`; `dg-status-bar/RECIPE.md:86`; `dg-agents/mods/dg-agents/main.js:325-500` (list build and render); `dg-agents/README.md`; `dg-agents/RECIPE.md:49-57`. Behaviour change: yes.
  - T8: `dg-spaces/mods/dg-spaces/main.js:61-72` (folder data), `:626` (`reorder`), `:930-975` (folder render), `:1312-1322` (PR chip), `:1515-1530` (row and accent bar), plus the space and folder right-click menus; `dg-spaces/README.md:56`; `dg-spaces/RECIPE.md:46`, `:65`. Behaviour change: yes.
  - T10: `dg-skills/mods/dg-skills/main.js` (Loadout row render near `:418` and its refresh); `dg-skills/mods/dg-skills/usage.js` (new exports appended); `dg-skills/README.md`; `dg-skills/RECIPE.md`. Behaviour change: yes.
  - T13: `dg-settings/mods/dg-settings/profiles-dialog.js` (`writeSpaceFoldersProfiles`, `:332`), `dg-settings/mods/dg-settings/machine.js` (new pure `mergeSpaceFolders`). Behaviour change: no (stops losing `pinnedSpaces`, `sections`, a folder's `section`).
  - T11: `README.md` (mod table and tour); `dg-files/README.md`, `dg-files/RECIPE.md`, `dg-tasks/README.md`, `dg-tasks/RECIPE.md` (only wording that calls the view a right panel; no code). Behaviour change: no.
- Not touched: `dg-file-view`, `dg-prs`, the code of `dg-tasks` (neither names the panel in code: `rg '"panel-body"'` at `fdc5e7c`), `dg-session-restore`, `dg-workspace-chrome`, `install.sh` (it lists mods by glob, `install.sh:38-42`), `NOTICE`, every other plan.

- New files, all created by this plan: `docs/research/views-spike.md`, `docs/research/spike-views-layout.json` (T1); `docs/research/usage-data.md` (T2); `docs/mockups/openbot-top5.html` (T3); `dg-nav/mods/dg-nav/mod.json`, `dg-nav/mods/dg-nav/main.js`, `dg-nav/mods/dg-nav/nav.js`, `dg-nav/tests/nav.test.mjs`, `dg-nav/tests/layout.test.mjs`, `dg-nav/README.md`, `dg-nav/RECIPE.md` (T4); `dg-usage/mods/dg-usage/mod.json`, `dg-usage/mods/dg-usage/main.js`, `dg-usage/mods/dg-usage/ledger.js`, `dg-usage/mods/dg-usage/usage-scan.py`, `dg-usage/mods/dg-usage/pace.js`, `dg-usage/mods/dg-usage/agy-limits.js`, `dg-usage/tests/agy-limits.test.mjs`, `dg-usage/tests/ledger.test.mjs`, `dg-usage/tests/scan.test.mjs`, `dg-usage/tests/fixtures/projects/-tmp-demo/s1.jsonl`, `dg-usage/tests/fixtures/home/.codex/sessions/2026/12/01/rollout-demo.jsonl`, `dg-usage/tests/fixtures/home/.gemini/antigravity/conversations/demo.db` (OpenCode's SQLite file is built in the test), `dg-usage/README.md`, `dg-usage/RECIPE.md`, `dg-status-bar/mods/dg-status-bar/pace.js`, `dg-status-bar/tests/pace.test.js` (T6); `dg-status-bar/mods/dg-status-bar/signals.js`, `dg-status-bar/tests/signals.test.js`, `dg-agents/mods/dg-agents/alerts.js`, `dg-agents/tests/alerts.test.mjs` (T7); `dg-spaces/mods/dg-spaces/pins.js`, `dg-spaces/tests/pins.test.mjs` (T8); `dg-dashboard/mods/dg-dashboard/mod.json`, `dg-dashboard/mods/dg-dashboard/main.js`, `dg-dashboard/mods/dg-dashboard/cards.js`, `dg-dashboard/tests/cards.test.mjs`, `dg-dashboard/README.md`, `dg-dashboard/RECIPE.md` (T9); `dg-skills/mods/dg-skills/usage-scan.py`, `dg-skills/tests/skill-cost.test.mjs` (T10); `dg-settings/tests/profiles-keep-extras.test.mjs` (T13).

Prerequisites: HEAD `fdc5e7c` (`git rev-parse --short HEAD`, 2026-12-11). Before T1 the session runs `git switch -c feat/openbot-top5` from `main` (the two dirty files named below stay uncommitted and untouched). `git status --short` is clean for every owned path; the only dirty files are `docs/tasks/plan-session-hibernate.spec.md` (M) and `docs/tasks/archive/2026-12-remote-media-preview.md` (??), and this plan owns neither. Tools on PATH: `bun`, `herdr-app`, `rg`, `python3`, `cmp`, `sed` (`which`, 2026-12-11); T1 also needs a running Herdr window. Baseline (planner, 2026-12-11, at `fdc5e7c`): `bun test <mod>/tests` pass/fail is dg-tabs 5/0, dg-changes 95/0, dg-inbox 46/0, dg-status-bar 75/0, dg-agents 6/0, dg-spaces 27/0, dg-skills 45/0; `herdr-app check` passes for dg-tabs, dg-changes, dg-inbox, dg-status-bar, dg-agents, dg-spaces, dg-skills, dg-file-picker, dg-prs and dg-tasks; the two layout files are byte-equal (`cmp`), and the two keys files are equal after the `sed` in `tools/sync-layout.sh`. Open plans that name owned paths (`grep -l` over `docs/tasks/plan-*.md`, 2026-12-11): (1) `plan-spaces-picker` (draft, code committed) owns `dg-spaces/mods/dg-spaces/main.js`, `machines.js`, `dg-spaces/README.md`, `dg-spaces/RECIPE.md` and `dg-changes/RECIPE.md`; its code is already at `fdc5e7c`, so T8 does not wait. (2) `plan-exec-limit` (draft, code committed) pins `const exec = limited(hostExec, { max: 3 });` in the status bar `main.js` (copied into V7) and names `dg-changes/RECIPE.md` and `README.md` (other lines). (3) `plan-perf-resources` (checks pass, not closed) pins status bar `if (!cfg.showMedia) {` and `pollDelay(` (copied into V7), Inbox `if (changed) cx.notify();` and `tasksOn(` (copied into V5), Skills `const MAINT_TTL = 5 * 60 * 1000;` (copied into V10), and names `dg-changes/RECIPE.md` (T5 edits only `:68`). (4) `plan-settings-rework` (checks pass) owns `README.md` and `dg-workbench-layout/README.md` (T4 and T11 edit other lines); the Settings > Spaces `folderFold` picker lives in `dg-settings` (stays untouched; T13 edits only the profile writer), and T8 keeps the meaning of `space-folders.settings.folderFold`. (5) `plan-orca-top5` (no status, not started) owns dg-agents, dg-spaces and dg-tabs files, `README.md` and `setup/keys.json`, which gives merge conflicts only; its panel assumptions go stale and it should use `dg-nav.view:<id>`. (6) `plan-unify-files-changes` (implemented) pins the `changes` panel child, which keeps its id as the `changes` view. (7) `plan-session-restore` (implemented) names the layout and `dg-workbench-layout/keys.json`; its `session-restore` floating entry stays in the layout untouched. (8) `plan-machine-follow`, `plan-machine-chips`, `plan-powertools-learnings`, `plan-visual-polish-explorer-skills-inbox`, `plan-project-search` and `plan-browser-via-main-pc` (checks pass or implemented) pin lines in the status bar, Spaces, Agents, Skills, the tab bar, `dg-changes/RECIPE.md`, the layout and `README.md`; this plan keeps those lines, except the right panel nodes and panel buttons, which T4 and T5 remove on purpose. (9) `plan-session-hibernate`: T7's idle alert only focuses the agent; hibernation stays with that plan. (10) `plan-tasks-detail-look`, `plan-workflow-canvas` and `plan-quick-open-files-tab` (untracked drafts; the last shares `README.md`) share `dg-tasks/RECIPE.md` and `dg-tasks/README.md` with T11; T11 edits only the panel wording there, so they conflict on docs lines only.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Spike: test live whether the main area can swap between the Terminals view and a full-page mod; record verdicts | medium | strong | Create `docs/research/views-spike.md`; Create `docs/research/spike-views-layout.json` | - | 1 | V1 |
| T2 Spike: tokens per session, skill loads, the session link and the scan cost in Claude logs; record verdicts | medium | mid | Create `docs/research/usage-data.md` | - | 1 | V2 |
| T3 Self-contained HTML mockup of the final layout with all five features and the split | medium | mid | Create `docs/mockups/openbot-top5.html` | T1, T2 | 2 | V3 |
| T4 dg-nav mod (nav model, persisted order and fold, view routing, badges, split toggle); new layout; keys; layout README | high | strong | Create `dg-nav/mods/dg-nav/mod.json`; Create `dg-nav/mods/dg-nav/main.js`; Create `dg-nav/mods/dg-nav/nav.js`; Create `dg-nav/tests/nav.test.mjs`; Create `dg-nav/tests/layout.test.mjs`; Create `dg-nav/README.md`; Create `dg-nav/RECIPE.md`; Modify `setup/main-folders.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Modify `setup/keys.json`; Modify `dg-workbench-layout/keys.json`; Modify `dg-workbench-layout/README.md`; Modify `dg-workbench-layout/RECIPE.md` | T1, T3 | 3 | V4 |
| T5 Tab bar, Changes, file picker, Inbox and the demo script open views through dg-nav; panel buttons and per-space panel memory removed | medium | mid | Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `dg-tabs/RECIPE.md`; Modify `dg-tabs/README.md`; Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/RECIPE.md`; Modify `dg-changes/README.md`; Modify `dg-file-picker/mods/dg-file-picker/main.js`; Modify `dg-file-picker/RECIPE.md`; Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-inbox/RECIPE.md`; Modify `dg-inbox/README.md`; Modify `tools/demo/shoot.sh`; Modify `tools/demo/setup.sh` | T4 | 4 | V5 |
| T6 dg-usage page (scanner, ledger views, plan limits with pace); shared `pace.js`; usage card link | high | strong | Create `dg-usage/mods/dg-usage/mod.json`; Create `dg-usage/mods/dg-usage/main.js`; Create `dg-usage/mods/dg-usage/ledger.js`; Create `dg-usage/mods/dg-usage/usage-scan.py`; Create `dg-usage/mods/dg-usage/pace.js`; Create `dg-usage/mods/dg-usage/agy-limits.js`; Create `dg-usage/tests/agy-limits.test.mjs`; Create `dg-usage/tests/ledger.test.mjs`; Create `dg-usage/tests/scan.test.mjs`; Create `dg-usage/tests/fixtures/projects/-tmp-demo/s1.jsonl`; Create `dg-usage/tests/fixtures/home/.codex/sessions/2026/12/01/rollout-demo.jsonl`; Create `dg-usage/tests/fixtures/home/.gemini/antigravity/conversations/demo.db`; Create `dg-usage/README.md`; Create `dg-usage/RECIPE.md`; Create `dg-status-bar/mods/dg-status-bar/pace.js`; Create `dg-status-bar/tests/pace.test.js`; Modify `dg-status-bar/mods/dg-status-bar/usage-settings.js`; Modify `dg-status-bar/mods/dg-status-bar/segments/usage.js`; Modify `dg-status-bar/mods/dg-status-bar/usage-card.js` | T2, T4 | 4 | V6 |
| T7 Status bar publishes usage and disk signals; Agents shows alert cards; status bar PR links use dg-nav | high | mid | Create `dg-status-bar/mods/dg-status-bar/signals.js`; Create `dg-status-bar/tests/signals.test.js`; Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/mods/dg-status-bar/sysstats.js`; Modify `dg-status-bar/README.md`; Modify `dg-status-bar/RECIPE.md`; Create `dg-agents/mods/dg-agents/alerts.js`; Create `dg-agents/tests/alerts.test.mjs`; Modify `dg-agents/mods/dg-agents/main.js`; Modify `dg-agents/README.md`; Modify `dg-agents/RECIPE.md` | T4, T6 | 5 | V7 |
| T8 Spaces: Pinned section, named sections that group folders, menus; PR chip uses dg-nav | high | strong | Create `dg-spaces/mods/dg-spaces/pins.js`; Create `dg-spaces/tests/pins.test.mjs`; Modify `dg-spaces/mods/dg-spaces/main.js`; Modify `dg-spaces/README.md`; Modify `dg-spaces/RECIPE.md` | T4 | 4 | V8 |
| T9 dg-dashboard page: agent cards, move, resize, remove, request, Ask update | high | strong | Create `dg-dashboard/mods/dg-dashboard/mod.json`; Create `dg-dashboard/mods/dg-dashboard/main.js`; Create `dg-dashboard/mods/dg-dashboard/cards.js`; Create `dg-dashboard/tests/cards.test.mjs`; Create `dg-dashboard/README.md`; Create `dg-dashboard/RECIPE.md` | T4 | 4 | V9 |
| T10 Skills page: loads, estimated tokens and cost per skill from a copy of the scanner | medium | mid | Create `dg-skills/mods/dg-skills/usage-scan.py`; Create `dg-skills/tests/skill-cost.test.mjs`; Modify `dg-skills/mods/dg-skills/main.js`; Modify `dg-skills/mods/dg-skills/usage.js`; Modify `dg-skills/README.md`; Modify `dg-skills/RECIPE.md` | T6 | 5 | V10 |
| T11 Root README: three new mods, the tour describes the left nav | low | cheap | Modify `README.md`; Modify `dg-files/README.md`; Modify `dg-files/RECIPE.md`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md` | T5, T7, T8, T9, T10 | 6 | V11 |
| T13 Settings keeps pins and sections when it saves profiles | low | mid | Modify `dg-settings/mods/dg-settings/profiles-dialog.js`; Modify `dg-settings/mods/dg-settings/machine.js`; Create `dg-settings/tests/profiles-keep-extras.test.mjs` | T8 | 5 | V12 |
| T12 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-openbot-top5.md` | T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11, T13 | 7 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-openbot-top5.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Recommended order and parallel groups:
- 1: T1 and T2 together. Both are read-mostly. T1 touches the live window, T2 only reads logs.
- 2: T3, then a pause for the person's review (Open question).
- 3: T4 alone. It is the foundation every later group needs.
- 4: T5, T6, T8 and T9 in parallel, with disjoint owns. T6 and T7 both own status bar files, so T7 runs after T6, in group 5.
- 5: T7, T10 and T13 in parallel.
- 6: T11.
- 7: T12.

Stop rules, so no worker has to choose:
- T1 verdict `no-go`: the session stops before T3, writes the shift under `## As built at close`, and re-plans with the person.
- T1 verdict `needs-live`: the session runs Manual step M1 with the person before T3.
- T2 verdict `per-session-tokens: no-go`: the session stops before T6 and re-plans T6 and T10.
- T2 verdict `per-skill-loads: no-go`: T10 shows only `skill_usage.py` uses, and the mockup marks tokens and cost "n/a".
- T2 verdict `dedupe-key: no-go`: the session stops before T6 and re-plans T6 and T10 (counts would double).
- T2 verdict `skill-load-size: no-go`: T10 and the Usage Skill group show loads only, with tokens and cost "n/a".
- T2 verdict `session-link: no-go`: Usage names sessions by id (decision 9).
- T2 verdict `antigravity-limits: no-go`: Usage shows Antigravity limits as "n/a".
- T2 verdict `<provider>-usage: no-go`: the scanner skips that provider and Usage shows it as "n/a"; the other providers still ship.

## Checks

```verify
V1: F=docs/research/views-spike.md; rg -q '^Verdict main-area-swap: (stack|hide-main|no-go|needs-live)$' $F && rg -q '^Verdict second-changes-instance: (yes|no|needs-live)$' $F && rg -q '^Verdict hidden-view-timers: (run|paused|needs-live)$' $F && rg -q '^Verdict mod-command-arg: (yes|no|needs-live)$' $F && rg -q '^Verdict block-resize: (yes|no|needs-live)$' $F && rg -q '^Restored layout: ' $F && python3 -I -c 'import json,sys; json.load(open(sys.argv[1]))' docs/research/spike-views-layout.json && test ! -e "$HOME/.config/herdr-app/layouts/spike-views.json"
V2: F=docs/research/usage-data.md; for k in per-session-tokens dedupe-key per-skill-loads skill-load-size session-link codex-usage opencode-usage antigravity-usage antigravity-limits; do rg -q "^Verdict $k: (go|no-go)\$" $F || exit 1; done && rg -q '^Measured scan time: [0-9]' $F && rg -q '^Log volume: [0-9]' $F && ! rg -q '"(text|content|thinking)":' $F
V3: F=docs/mockups/openbot-top5.html; for id in nav alerts pins-sections split view-terminals view-changes view-prs view-tasks view-inbox view-dashboard view-usage view-skills; do rg -qF "id=\"$id\"" $F || exit 1; done && ! rg -q '(src|href)="(https?:)?//' $F && ! rg -q 'url\((https?:)?//' $F && ! rg -qF 'id="right-panel"' $F
V4: bun test dg-nav/tests/nav.test.mjs dg-nav/tests/layout.test.mjs && herdr-app check dg-nav/mods/dg-nav 2>&1 | grep -q 'check passed' && cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && sed 's/"layout:main-folders"/"layout:dg-workbench-layout"/' setup/keys.json | cmp -s - dg-workbench-layout/keys.json && ! rg -qF '"panel-body"' setup/main-folders.json && rg -qF '"mod": "dg-nav"' setup/main-folders.json && rg -qF '"ctrl-space 1": "dg-nav.view:terminals"' setup/keys.json && rg -qF '"ctrl-shift-e": "pane.split:down"' setup/keys.json
V5: ! rg -q 'workspace.panels' tools/demo/setup.sh && ! rg -q 'panel-body|id: "panel" |, "panel"\)|--id panel' dg-tabs/mods dg-changes/mods dg-file-picker/mods dg-inbox/mods tools/demo/shoot.sh dg-tabs/RECIPE.md dg-changes/RECIPE.md dg-file-picker/RECIPE.md dg-inbox/RECIPE.md && rg -qF 'dg-nav.view:changes' dg-tabs/mods/dg-tabs/main.js && rg -qF 'shared("nav.view")' dg-inbox/mods/dg-inbox/main.js && rg -qF 'if (changed) cx.notify();' dg-inbox/mods/dg-inbox/main.js && rg -q 'tasksOn\(' dg-inbox/mods/dg-inbox/main.js && bun test dg-tabs/tests dg-changes/tests dg-inbox/tests && for m in dg-tabs dg-changes dg-file-picker dg-inbox; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
V6: bun test dg-usage/tests/ledger.test.mjs dg-usage/tests/scan.test.mjs dg-usage/tests/agy-limits.test.mjs dg-status-bar/tests/pace.test.js dg-status-bar/tests && cmp -s dg-status-bar/mods/dg-status-bar/pace.js dg-usage/mods/dg-usage/pace.js && rg -qF 'dg-nav.view:usage' dg-status-bar/mods/dg-status-bar/usage-card.js && herdr-app check dg-usage/mods/dg-usage 2>&1 | grep -q 'check passed' && herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed'
V7: F=dg-status-bar/mods/dg-status-bar/main.js; bun test dg-status-bar/tests/signals.test.js dg-agents/tests/alerts.test.mjs dg-status-bar/tests dg-agents/tests && rg -qF 'setShared("status.signals"' $F && rg -qF 'dg-nav.view:prs' $F && ! rg -qF '"panel-body"' dg-status-bar dg-agents && rg -qF 'const exec = limited(hostExec, { max: 3 });' $F && rg -qF 'if (!cfg.showMedia) {' $F && rg -q 'pollDelay\(' $F && herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed' && herdr-app check dg-agents/mods/dg-agents 2>&1 | grep -q 'check passed'
V8: bun test dg-spaces/tests/pins.test.mjs dg-spaces/tests && rg -qF 'from "./pins.js"' dg-spaces/mods/dg-spaces/main.js && rg -qF 'dg-nav.view:prs' dg-spaces/mods/dg-spaces/main.js && ! rg -qF '"panel-body"' dg-spaces && herdr-app check dg-spaces/mods/dg-spaces 2>&1 | grep -q 'check passed'
V9: bun test dg-dashboard/tests/cards.test.mjs && rg -qF '"send"' dg-dashboard/mods/dg-dashboard/main.js && ! rg -qF -- '--force' dg-dashboard/mods/dg-dashboard && herdr-app check dg-dashboard/mods/dg-dashboard 2>&1 | grep -q 'check passed'
V10: bun test dg-skills/tests/skill-cost.test.mjs dg-skills/tests && cmp -s dg-usage/mods/dg-usage/usage-scan.py dg-skills/mods/dg-skills/usage-scan.py && rg -qF 'const MAINT_TTL = 5 * 60 * 1000;' dg-skills/mods/dg-skills/main.js && herdr-app check dg-skills/mods/dg-skills 2>&1 | grep -q 'check passed'
V11: for m in dg-nav dg-usage dg-dashboard; do rg -qF "[\`$m\`]($m/README.md)" README.md || exit 1; done && ! rg -q 'panel-body' --glob '!docs/**' . && bun test dg-nav/tests dg-usage/tests dg-dashboard/tests dg-tabs/tests dg-changes/tests dg-inbox/tests dg-status-bar/tests dg-agents/tests dg-spaces/tests dg-skills/tests
V12: bun test dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed'
```

## Decisions

1. **Spikes first, both in group 1.** T1 (layout) gates every later task. T2 (data) gates T6 and T10. Their verdict lines drive the stop rules under the Task Table.
2. **The main area is one stack of views.** `views` is a stack under the `work` column, above the status bar. Its children, in order: `terminals` (a column holding `tabs` = dg-tabs and `work-body` = the terminal pane plus the hidden `side` split), `changes` (dg-changes), `prs` (dg-prs), `tasks` (dg-tasks), `inbox` (dg-inbox), `dashboard` (dg-dashboard), `usage` (dg-usage), `skills` (dg-skills). The view ids keep the old panel ids where they existed; `loadout` becomes `skills`. If T1's verdict is `hide-main`, T4 builds the fallback tree that T1 step 4 records in `docs/research/views-spike.md` instead.
3. **dg-nav is the only mod that knows layout ids.** Every other mod opens a view with `run("dg-nav.view:<id>")` and reads the shown view from `shared("nav.view")` (`{id, at}`). Today six mods hard-code `panel-body` (`rg '"panel-body"'` at `fdc5e7c`: dg-tabs, dg-inbox, dg-file-picker, dg-spaces, dg-changes, dg-status-bar); that coupling is the root cause the plan removes. Every task that owns a README or RECIPE also rewrites its `panel-body` and "panel" wording for views (V11 checks that none is left).
4. **Nav model.** Sections `{id, name, folded, items: [viewId]}`, persisted at `~/.config/herdr-app/data/nav/nav.json` as `{version: 1, sections}`. The defaults are: Work (Terminals, Changes, PRs, Tasks), Agents (Inbox, Dashboard), Insights (Usage, Skills). `normalize` drops unknown ids, appends missing views to the last section, and keeps `terminals` present. Sections fold with a chevron. A right-click menu offers Move up, Move down, Rename, New section and Delete (its items move to the section above), and per item Move to section. No drag (see Alternatives). Badges: Inbox shows `shared("inbox.count").needsYou`; Usage shows a red dot when any `status.signals` usage item has level `critical`. The nav sizes its own block with `run("layout.resize", {id: "nav", px: navHeight(model)})`. When narrow (under 120 px, an estimate chosen so labels never clip, from `on_size_change`) it shows icons only.
5. **Keys.** The global block gets `ctrl-space 1` to `ctrl-space 8`, which map to `dg-nav.view:<id>` in the default order (terminals, changes, prs, tasks, inbox, dashboard, usage, skills). No key toggles the split: `ctrl-shift-e` stays `pane.split:down` (`setup/keys.json:54`), and the split toggles from a button on the Terminals nav row and from `run("dg-nav.toggle-split")`. `ctrl-1..`, `alt-1..`, `ctrl-shift-e` and `ctrl-shift-f` are taken (`setup/keys.json:3-24`, `:50`, `:54`). `ctrl-shift-f` still runs `dg-tabs.search`, which now opens the `changes` view.
6. **Split (Gate, default A).** `side` is a hidden column (368 px, the old panel's width) beside the terminal pane. It holds a second dg-changes instance with `props: {side: true}`. `dg-nav.toggle-split` shows or hides it. With option C, T4 leaves `side` out. With option B, the session re-plans T4 and T5 first (the `side` instance would hold any view); this plan is written for A.
7. **Space click keeps the view** (Open question default). Changes and PRs already follow the active space.
8. **Token usage comes from Claude's session logs only.** Codex, OpenCode and Antigravity have no readable token data here (T2 no-go). The scanner is Python with the standard library only (`sqlite3` for OpenCode, opened read-only). It takes `--providers claude,codex,opencode,antigravity` (default all) and keeps a reader only for providers whose T2 token verdict is go, so today only Claude; every ledger row (day, session) carries a `provider` field; skills stay Claude only. Each run reads only the bytes added to each log since the last run (it keeps per-file size, mtime and offset), skips bad lines, and de-duplicates by the key T2 names. It aggregates per day, model, session and skill, keeps 30 days, and returns the ledger at once when it is younger than `--max-age` seconds. Prices sit in a table inside the scanner, copied, per model, from the pricing table of the `claude-api` skill (load it with the Skill tool; the table lists input, output, cache read and cache write dollars per million tokens) on the day T6 runs, with that date in a comment; a model missing from the table is counted for tokens only, with a null cost. A skill load's tokens are the characters of its tool result divided by 4 (a rough estimate); its cost uses the session model's input price. Every cost is labelled "est.". T2's `Measured scan time:` decides the cache: if a full 30-day scan takes under 2 s, T6 builds the scanner without per-file offsets (a full scan, still with `--max-age`) and drops the "appended line counted on the second run only" test.
9. **Usage page** (`usage` view). Period buttons: Today, 7 days, 30 days. Group-by buttons: Space, Session, Model, Skill, Provider, plus a provider filter. Below them: a totals row (input, output, cache read, cache write, est. cost), 30 daily bars, and the grouped table. The page has two parts. Plan limits, on top: Claude from `shared("usage.data")` as today; Antigravity from `agy usage --json`, run by dg-usage with `exec("agy", ["usage", "--json"])` when the view is shown and then every 10 minutes while shown, never more often (it costs about 5 s), with a stale-data label if it fails or times out. Both are bars with the same pace colors (percent used = 100 minus remaining) and the reset time. Token usage, below, stays Claude only: Codex, OpenCode and Antigravity show "n/a" in the token table with the reason (no data on this machine). Keep the Provider group-by. A session is matched to a space by its cwd. Live sessions are named after their agent's terminal title through the session file, only if T2's `session-link` is `go`. The scanner runs when the view is shown, then every 10 minutes while it stays shown.
10. **Pace logic moves to `pace.js`**, with no behaviour change. It holds `WINDOW_MS`, `PACE_MARGIN`, `paceOf` and `paceLevel(pct, pace, {colorMode, warn, critical})` (`colorMode` is the existing setting, `"pace"` or `"threshold"`, read in `usage-settings.js:15`), which returns `"critical" | "warn" | "ok"`. `usageColor` maps the level to a color. dg-usage keeps a byte copy, checked by `cmp` in V6.
11. **Alerts.** The status bar publishes `status.signals` = `{machine, usage: [{label, pct, pace, level, reset}], disk: {free, total} | null, at}`, built by the pure `signals.js`. Disk is sampled with the existing `df` reader every 10 minutes, whether or not the popup is open. dg-agents `alerts.js` turns signals plus `agents()` into cards, at most 3, then "+N more", drawn above the agent list. The kinds and thresholds come from openbot's storage card and our own data:
    - usage: level `critical`.
    - disk low: free < min(10 % of total, 5 GB). Disk full: free < min(2 %, 1 GB).
    - waiting: `blocked` for 10 min or more.
    - idle: `idle` or `done` for 60 min or more.
    - long run: `working` for 45 min or more.

    The minute thresholds are [ACK]; Manual M5 counts the cards over one workday. Dismissing a card hides it until its key or state-since changes (kept in `localStorage`). Clicks: usage → `dg-nav.view:usage`; agent kinds → `agent.focus {terminal}` + `dg-nav.view:terminals`; disk → no action.
12. **Pins and sections in Spaces.** They are stored per machine in `~/.config/herdr-space-folders.json` as new optional keys: `pinnedSpaces: [spaceId]` (not `pins`, which dg-agents already uses in `localStorage`), `sections: [{id, name, folded}]`, and `section` on a folder. A file without them renders exactly as today. Order on screen: Pinned (only when pins exist), then sections in list order with their folders, then folders without a section, with no header. A pinned space shows only under Pinned and goes back to its folder when unpinned (`of` is unchanged). The accent bar and the Manual/Accordion fold apply as today; sections fold by hand only. Menus: space → Pin/Unpin; folder → Move to section ▸ (sections, New section…, None); section header → Rename, Move up, Move down, Delete (its folders lose `section`). The pure ops live in `pins.js`.
13. **Dashboard.**
    - Store: `~/.config/herdr-app/data/dashboard/cards.json` = `{version: 1, cards: [{id, space, terminal, title, request, cols: 1|2, rows: 1|2, askedAt?, updatedAt}]}`. Each card's body is the Markdown file `~/.config/herdr-app/data/dashboard/cards/<id>.md`, which the agent writes; the mod watches that folder.
    - Grid: `clamp(floor(width / 320), 1, 4)` columns (320 px is an estimated minimum card width), in array order.
    - Buttons per card: ◀ ▶ (move), S, M, L (1×1, 2×1, 2×2), × (remove), Ask update, and an editable request. The request uses one composer strip whose `InputState` is made in `init`.
    - Feeding: when the store is empty, one card per running agent. "+ Card" lists agents that have no card yet.
    - Details: card `id` = `c-` + `Date.now().toString(36)`; `title` = the agent's terminal title and `space` = its space id, both read from `agents()` when the card is added. The body is shown as plain text, the first 12 lines of the Markdown file, with no Markdown rendering; a missing or empty file shows "No answer yet", and more than 12 lines end with "…". `addCard(cards, agent, now)` and `seedCards(agents, now)` return the new array. The `mod.json` of dg-dashboard and dg-usage copies `dg-tasks/mods/dg-tasks/mod.json` with `name` and `title` changed.
    - Ask update sends `hc send <terminal> <prompt>`, never `--force`. The prompt is: `Dashboard card "<title>" (<id>): <request>. Write the answer as short Markdown, at most 12 lines, to <path>, replacing the file. Reply "done" in chat.` A refusal shows "Agent is waiting for you". A card whose terminal is gone shows "agent gone" and disables Ask update.
14. **Skills page.** dg-skills becomes the `skills` view. Each skill row adds "N loads (30d) · ~T tok · ~$C", from its byte copy of the scanner (identical, checked by `cmp`). Skills are matched by name with the existing `matchSkill` (`dg-skills/mods/dg-skills/usage.js:146`). The `skill_usage.py` badge stays.
15. **Old panel mods render full width as they are.** They get no redesign in this plan (Manual M4 checks them).
16. **Branch** `feat/openbot-top5` off `main`.

## Alternatives considered

- Keep the right panel and only add the five features: the person chose Option A (left nav, full-page views).
- Each mod selects layout nodes itself (today's way): this is the coupling that breaks on every layout change. Rejected for decision 3.
- Drag to reorder nav sections, cards and sections: gpui drag across a list is unverified here, and menu moves are deterministic and testable. Rejected for v1.
- Usage page as a popup overlay (`openOverlay`, as dg-settings does): the person asked for full-page views.
- Per-agent tokens from Herdr: `AgentInfo` has no token field (`dg-agents/mods/dg-agents/gpui-kit.d.ts:22541-22571`).
- Usage from the statusline cache: it holds only `ctx_pct` and `model` (`dg-status-bar/mods/dg-status-bar/main.js:334`, `segments/usage.js:64`), and its writer lives outside the repo.
- Scanner in JS inside Herdr: it would read whole multi-MB files through `readTextFile` on every refresh. A Python helper with an offset cache matches how `skill_usage.py` is already run (`dg-skills/mods/dg-skills/main.js:205`).
- Alerts in the sidebar footer: the footer is a fixed 69 px block (`setup/main-folders.json`, `sidebar-footer` `size.px`).
- Alerts inside the Inbox: the Inbox is now a view and not always shown; the sidebar always is.
- Nav sections and space sections as one model: spaces carry live status, folders, machines and the accent bar that only dg-spaces draws. Both kinds keep the same header look instead.
- A split that can hold any view (Gate B): it doubles every mod's background polling (see plan-perf-resources).

## Non-goals

- Remote machines in Usage and in the Skills costs: local logs only. Alerts follow the machine the status bar shows.
- A redesign of Changes, PRs, Tasks or Inbox for full width.
- Settings pages for the nav, alerts or dashboard; the thresholds are constants.
- New `preview.png` screenshots (they need `tools/demo/shoot.sh` and the person).
- Copying openbot code. It is a reference only, so NOTICE is unchanged.

## Risks

- Losing terminals side by side with Changes. Mitigated by the split (Gate); with C, a file opened from the Changes view switches to Terminals.
- Hidden views may keep polling (T1 `hidden-view-timers`). If they run, plan-perf-resources' gains shrink. In that case T4 gates the new mods' timers on `shared("nav.view")`.
- The layout names mods that do not exist yet between T4 and group 4. Groups 3 and 4 run back to back, before any live use.
- Claude's log format may change. The scanner skips unknown lines, and V6 runs on synthetic fixtures.
- Provider log formats (Codex, OpenCode, Antigravity) may change; each reader skips what it does not understand.
- `agy usage` output may change; `parseAgyUsage` returns null and Usage shows "n/a".
- Privacy: T2 and the fixtures must contain no log text. V2 rejects `"text"`, `"content"` and `"thinking"` keys.

## Rollback

Each group is one commit on `feat/openbot-top5`. To undo, revert the commits, or drop the branch before merging. The layout is a symlink into the repo (`install.sh:62-70`), so reverting `setup/` and `dg-workbench-layout/` and restarting Herdr brings the right panel back. The new data files (`nav/`, `dashboard/`, the ledger) can be deleted safely.

## Context

- Panel nodes and layout ids: `setup/main-folders.json` (`panel`, `panel-body`, children changes, prs, loadout, tasks, inbox; `sidebar-footer` 69 px); `tools/sync-layout.sh:8` copies it.
- Layout commands: `dg-tabs/mods/dg-tabs/gpui-kit.d.ts:22451-22453`. Mod commands with an argument: `dg-status-bar/mods/dg-status-bar/main.js:244-250` (`open-pr:<key>`).
- Code that names the panel: `dg-tabs/mods/dg-tabs/main.js:60,172-200,319-360`; `dg-inbox/mods/dg-inbox/main.js:376-384,436-448`; `dg-file-picker/mods/dg-file-picker/main.js:570-571`; `dg-spaces/mods/dg-spaces/main.js:1319-1320`; `dg-changes/mods/dg-changes/main.js:1121-1122`; `dg-status-bar/mods/dg-status-bar/main.js:248-249,874-877`; `tools/demo/shoot.sh:20`.
- Usage today: `dg-status-bar/mods/dg-status-bar/main.js:82,108-142` (OAuth usage, 5h/7d, account-wide); `segments/usage.js:6,27-33` (`WINDOW_MS`, `paceOf`); `usage-settings.js:31-35` (`PACE_MARGIN`, `usageColor`); `sysstats.js:83,118` (`parseDf`); `main.js:555-567` (disk sample only while the popup is open).
- Agent data: `AgentInfo` status, `since`, app, pane, tab, space (`gpui-kit.d.ts:22465-22571`), with no tokens. Session link: `dg-session-restore/mods/dg-session-restore/main.js:116-126` (`hc get --json` → `~/.claude/sessions/<pid>.json`), `restore.js:29` (project dir naming).
- Skill uses: `dg-skills/mods/dg-skills/main.js:106,205` runs `skill_usage.py`; `usage.js:35,165-171` (`uses`, `badge`). No tokens are tracked.
- Spaces data: `dg-spaces/mods/dg-spaces/main.js:26,61-72,91-92,626,936-969,1523`; `machines.js:33-34` (`foldedView`); `dg-settings/mods/dg-settings/main.js:896-933` (Folders picker).
- Sending into a terminal: `dg-inbox/mods/dg-inbox/main.js:316-318,372-373` (`hc send`, `hc keys`).
- openbot (read-only): `packages/contracts/src/ipc-dashboard.ts:42-51` (card `{id, agentId, title, body, cols, rows, request?, refresh?, updatedAt}`, order = array order); `src/renderer/src/features/dashboard/dashboard-prompt.ts:5`; `src/backend/database/usage-report.ts:18,42-43,129,158-209` (tables `agent_usage_records`, `agent_usage_activity`, `agent_usage_skill_loads`; aggregates per day, model, agent, skill; `estimated_cost_usd`); `src/renderer/src/features/sidebar/storage-card.ts:18-19` (disk thresholds); `sidebar-pins-storage.ts:11-12` (pin `{kind, id}`); `packages/contracts/src/ipc-sidebar-layout.ts:7-9` (section `{id, name, parentId?}`).
- Consultants: none. The planner runs on the strong tier, which consults nobody (planner rules). Explorers: 6, cheap tier.

## Task detail

### T1 Spike: main-area view swap (live)
Read `dg-tabs/mods/dg-tabs/gpui-kit.d.ts` (layout node schema, stack, `layout.*`, `run`), `herdr-app --help`, `herdr-app commands` and `setup/main-folders.json`.
1. Write `docs/research/spike-views-layout.json`: a copy of the layout with the views tree from decision 2. Use the shipped mods: `changes` = dg-changes, `prs` = dg-prs, `skills` = dg-skills, `usage` and `dashboard` = dg-tasks as stand-ins. Add the `side` column holding a second dg-changes with `props: {side: true}`.
2. Note the current layout name (`herdr-app status`). Symlink the spike file to `~/.config/herdr-app/layouts/spike-views.json`, then run `herdr-app do layout.switch` with that name.
3. Test, recording `herdr-app status` errors and one `herdr-app shot` per step under the scratchpad, never in the repo:
   - `layout.select {stack: "views", child: "prs"}` and back to `terminals`. Check that `hc ls` lists the same terminals, that typing into the focused terminal works (`hc send` of `echo spike` to a scratch terminal you start), and that dg-tabs shows.
   - `layout.show`/`hide {id: "side"}` with both dg-changes instances live.
   - Whether a hidden view's mod keeps its timers, from `herdr-app status` or the mod's own log.
   - `herdr-app do dg-tabs.search` and a mod command with `:arg`.
   - `layout.resize {id: "nav", px: 120}` on a sidebar block.
4. If the stack tree fails, try the fallback, `hide-main`: keep `work-body` as a row (`main`, `side`, and a `views` stack hidden with weight 1). A non-terminal view hides `tabs`, `main` and `side` and shows `views`; Terminals reverses that.
5. Switch back to the noted layout and remove the symlink.

Write `docs/research/views-spike.md` with the verdict lines V1 reads, `Restored layout: <name>`, and, under a heading `## Chosen tree`, the exact working JSON of the chosen tree (node ids, sizes, weights, `props`), for `stack` or for the `hide-main` fallback. If no window is running, every verdict is `needs-live` and the file lists M1's steps.

### T2 Spike: data in Claude logs
Read-only. Use `python3 -I` one-off scripts in the scratchpad, never in the repo.
- `Log volume:` the number of files and MB under `~/.claude/projects` modified in the last 30 days.
- Whether assistant lines carry `message.usage` (input, output, cache read, cache creation) and `message.model`. Whether usage repeats per content block, and which key de-duplicates it (`message.id`, or `requestId`): write the line `Dedupe key: <name>` and `Verdict dedupe-key: go`, or `Verdict dedupe-key: no-go` when no key works.
- How a skill load appears: `Skill` tool_use `input.skill` and its tool_result size, plus slash-command skills → `per-skill-loads`, `skill-load-size`.
- Whether `~/.claude/sessions/<pid>.json` exists for live Claude terminals (`hc get <id> --json` foreground pid) → `session-link`.
- `Measured scan time:` a full 30-day scan, then a second, incremental scan.
- For each of Codex, OpenCode and Antigravity find where it keeps session data on this machine (look under `~/.codex`, `~/.local/share/opencode` (opencode.db is SQLite), `~/.gemini` and `~/.config` / `~/.local/share` for antigravity or agy; read-only, field names and counts only, never message text) and whether it records tokens per session and a model; write `Verdict codex-usage: go|no-go`, `Verdict opencode-usage: go|no-go`, `Verdict antigravity-usage: go|no-go`, each followed by a line `<Provider> source: <path pattern and format>`. Also write `Verdict antigravity-limits: go|no-go` and `Antigravity limits source: <command and shape>`: the session already measured `agy usage --json` (see the file), so T2 keeps those two lines if present and checks that the command still runs read-only.
- Whether `skills/.usage.json` keeps per-use timestamps.

Record field names and counts only, never message text. Write one line `Verdict <name>: go|no-go` for each of per-session-tokens, dedupe-key, per-skill-loads, skill-load-size and session-link. Write `docs/research/usage-data.md`.

### T3 Mockup
One self-contained HTML file: inline CSS and JS, no network, dark theme. Copy the colors from the `preview.png` images (`dg-spaces/preview.png`, `dg-agents/preview.png`, `dg-status-bar/preview.png`) and the layout widths from `setup/main-folders.json` (sidebar 268 px, status bar 28 px). Clearly fake sample data.
- `#nav`: the three default sections, with badges and a fold chevron.
- `#alerts`: one card of each kind.
- `#pins-sections`: Pinned, a named section, folders, and the accent bar.
- Agents list.
- A main area with `#view-terminals` (tab bar, a fake terminal, and the `#split` Changes column toggle), `#view-changes`, `#view-prs`, `#view-tasks`, `#view-inbox`, `#view-dashboard` (cards with ◀ ▶ S M L × Ask update), `#view-usage` (periods, group-by with a Provider button, a provider filter, totals, daily bars, plan limits with the pace tick, as a Plan limits block with a Claude row and an Antigravity row) and `#view-skills` (rows with loads, tokens and cost).
- The status bar.

Clicking a nav item switches views; the split toggle shows and hides the Changes column. Fields that T2 marks `no-go` show "n/a". Draw no right panel.

### T4 dg-nav and layout
- `nav.js` (pure): `VIEWS`, `DEFAULT_SECTIONS`, `normalize(raw)`, `parseNav`/`serializeNav`, the ops (`toggleFold`, `moveSection`, `moveItem`, `renameSection`, `addSection`, `deleteSection`), `rows(model)`, `navHeight(model, narrow)`, `viewOfCommand(cmd)` (`view:<id>` → id, unknown → null).
- `main.js`: renders the rows. Its `nextCommand` loop handles `view:<id>`, `toggle-split`, `next-view` and `prev-view`. It selects views per the T1 verdict, sets `shared("nav.view")`, and writes `nav.json` with `writeTextFile` (stale-write retry once).
- `mod.json`: `{place: "none", title: "Nav"}`. Icons reuse existing assets by path (for example `mods/dg-inbox/inbox.svg`, `mods/dg-tasks/tasks.svg`) or text glyphs; no new svg files.
- Layout: read `docs/research/views-spike.md` (`## Chosen tree`), copy that tree into `setup/main-folders.json` under `work` keeping its node ids, add the `nav` block (mod dg-nav) right after `brand` as T1 tested it, then run `tools/sync-layout.sh`. Add the keys from decision 5 to `setup/keys.json`; the script regenerates the keys copy.
- `layout.test.mjs` reads `setup/main-folders.json` and asserts:
  - no `panel` and no `panel-body`.
  - a `nav` block with mod dg-nav right after `brand`.
  - the views tree of the verdict, with children in decision 2's order and each child's mod.
  - `side` (unless Gate C) holding dg-changes `props.side === true`, hidden.
- README and RECIPE follow the repo pattern (`dg-inbox/README.md`, `dg-inbox/RECIPE.md`).

### T5 Move the old panel users to dg-nav
- dg-tabs: delete the panel buttons (`:319-364`, their calls at `:405-409` and the `inboxBadge` (`:361`) and `prBadge` (`:364`) helpers they use), `syncPanel`, the `panels` localStorage and the read of `shared("workspace.panels")` (`:326`). The `search` command sets `dg-changes.ask` and runs `dg-nav.view:changes`.
- dg-changes: the PR link runs `dg-nav.view:prs`. When not `props.side`, every file open (`run("tab.new"`) is followed by `dg-nav.view:terminals`.
- dg-file-picker: `:570-571` becomes `dg-nav.view:changes`, and the `run("tab.new"` file open at `:95` is followed by `dg-nav.view:terminals`.
- dg-inbox: `visible()` becomes `shared("nav.view")?.id === "inbox"`; `:439-447` become `dg-nav.view:prs|tasks|skills`.
- `tools/demo/shoot.sh` `panel()` runs `act dg-nav.view:"$1"`.
- `tools/demo/setup.sh:114` stops seeding `workspace.panels`. The `shared("loadout.tab")` key that dg-inbox sets for dg-skills keeps its name; only the view id changes from `loadout` to `skills`.
- Update each RECIPE and README line named in Scope (`rg -l panel-body` at `fdc5e7c` lists 22 files; every one is owned by T4, T5, T6, T7, T8 or T10). In each owned file rewrite every hit of the Scope `rg -n -i` (pattern with `workspace.panels`; except `shared("loadout.tab")` and `loadout.svg`, which keep their names), not only the named lines.

### T6 dg-usage
- `usage-scan.py`: `--providers claude,codex,opencode,antigravity` (default all; one reader per provider whose T2 verdict is go, each row (day, session) carries `provider`, skills Claude only; standard library only, `sqlite3` read-only for OpenCode), `--projects` (default `~/.claude/projects`), `--cache` (default `~/.cache/herdr-usage/ledger.json`, written to a temp file in the same folder and renamed, so a half write is never read), `--days 30`, `--max-age 600`. It prints the ledger JSON `{generatedAt, days: {date: {model: {in, out, cacheRead, cacheWrite, cost}}}, sessions: {id: {cwd, first, last, model, in, out, cacheRead, cacheWrite, cost}}, skills: {name: {loads, tokensEst, costEst, last, byDay: {date: loads}}}}`.
- `ledger.js` (pure): `filterPeriod`, `filterProvider`, `groupBy(kind)` (kinds include provider), `totals`, `dailyBars`, `spaceOfCwd(cwd, spaces)`, `fmtTokens`, `fmtCost`.
- `agy-limits.js` (pure): `parseAgyUsage(text)` reads the JSON of `agy usage --json` (`status: "SUCCESS"`, `command.data.groups[].buckets[]` with `window`, `remaining_fraction`, `reset_time`, `disabled`) and returns `[{group, window, pctUsed, resetsAt, disabled}]` (`pctUsed` = 100 minus remaining percent); null on any non-SUCCESS or unparsable input. Confirm the shape against one real run. `agy-limits.test.mjs` uses a synthetic JSON fixture inline.
- `main.js` renders decision 9 and runs the scanner with `exec("python3", ["-I", <modDir>/usage-scan.py, ...])`.
- Status bar: create `pace.js` (decision 10), import it from `usage-settings.js` and `segments/usage.js` (re-exporting `WINDOW_MS` and `paceOf`), and add a "Usage page →" row to `usage-card.js` running `dg-nav.view:usage`.
- Write the fixtures by hand, with synthetic lines only: one small one per provider under `dg-usage/tests/fixtures/`; the OpenCode SQLite file is built inside `scan.test.mjs`, not committed. `scan.test.mjs` covers each provider.

### T7 Alerts
- `signals.js` (pure): `buildSignals(usageData, cfg, disk, machine, now)` using `paceLevel`.
- Status bar `main.js`: after each usage refresh and disk sample, `setShared("status.signals", …)`. The disk sampler runs every 10 minutes independent of the popup. It calls the `df` part of `readDetail` (`sysstats.js:236-237`, `:251`, `parseDfBytes`) without `ps`; if that cannot be split out, add `readDiskBytes()` to `sysstats.js` beside it. `open-pr`, `prsPanelOpen`, the PR click handler and the PR toggle button (tooltip becomes "Open Pull Requests") use `dg-nav.view:prs` and `shared("nav.view")`.
- `alerts.js` (pure): `buildAlerts(signals, agents, now, dismissed)` and `alertKey`.
- Agents `main.js` draws the cards above the list, with dismiss and click actions per decision 11.
- The status bar README Usage bullet names T6's "Usage page →" link.

### T8 Pins and sections
- `pins.js` (pure): `readExtras(folderData)`, `pin`/`unpin`, `addSection`, `renameSection`, `moveSection`, `deleteSection`, `setFolderSection`, `sidebarOrder(folders, extras, spaces)`.
- `main.js`: render per decision 12. Reuse the existing folder-rename input for section names. The PR chip `:1319-1320` runs `dg-nav.view:prs`.

### T9 Dashboard
- `cards.js` (pure): `parseCards`/`serializeCards`, `addCard`, `moveCard(id, -1|1)`, `resizeCard(id, size)`, `removeCard`, `setRequest`, `markAsked`, `gridColumns(width)`, `askPrompt(card, path)`, `seedCards(agents)`.
- `main.js` per decision 13: `watchFolder` on the cards folder, and sending through `hc(["send", terminal, prompt])`.

### T10 Skills page
Copy the scanner byte for byte. Add `skillCost(ledger, name)` and `costLine(entry)` to `usage.js`. Show the line in each skill row, refreshed with the existing 5-minute maintenance cadence (`MAINT_TTL`). In `dg-skills/README.md` and `dg-skills/RECIPE.md`, the wording that says the block id stays `loadout` (`README.md:41`, `RECIPE.md:9`) becomes the `skills` view; run the Scope `rg -n -i` (pattern with `workspace.panels`; except `shared("loadout.tab")` and `loadout.svg`, which keep their names) and rewrite every hit.

### T13 Settings keeps pins and sections
- Root cause: `writeSpaceFoldersProfiles` rebuilt the file from `list`, `of`, `spaceProfiles`, `profiles` and dropped other keys. Fix: always read the file, then `mergeSpaceFolders(onDisk, shared, profiles, deletedId)` spreads every existing key and replaces only `list` (profile cleanup), `spaceProfiles`, `profiles`, `at`.
- `profiles-keep-extras.test.mjs`: pins, sections, a folder's `section` and unknown keys survive a save and a profile delete; a file without them is written as before.

### T11 Root README
Add mod table rows for dg-nav, dg-usage and dg-dashboard in the `[`dg-x`](dg-x/README.md)` form. Replace "a tab bar with tool panels" and the panel sentences in the tour with the left nav and views. In the `dg-files` and `dg-tasks` READMEs and RECIPEs, run `rg -n -i 'right panel|tool panel' <file>` and reword each hit to say the view opens from the left nav.

## Tests

- T1: n/a, a spike. V1 checks the verdicts and that the layout was restored.
- T2: n/a, a spike. V2 checks the verdicts and that no text was copied.
- T3: V3 checks the ids and no outside links. Then open the file in a browser (Manual M2).
- T4 `nav.test.mjs`:
  - happy: defaults normalize; moving an item between sections; a fold changes `navHeight`; `view:usage` → `usage`.
  - edge: unknown ids dropped, missing views appended, `terminals` cannot be deleted, a broken JSON file → defaults.
  - `layout.test.mjs`: the tree assertions in T4 detail.
- T5: the existing dg-tabs, dg-changes and dg-inbox suites. V5 checks with `rg` that no panel reference is left.
- T6 `scan.test.mjs` (runs `python3 -I` on the fixture in a temporary folder):
  - happy: totals per day and model.
  - edge: a duplicate message counted once; a bad line skipped; an appended line counted on the second run only (offset cache); `--max-age` returns the cached ledger.
  - `ledger.test.mjs`: period filter, groupBy each kind, an empty ledger. `pace.test.js`: `paceLevel` in pace and threshold mode, and `pace == null`.
- T7 `signals.test.js`: a critical, warn or ok level; disk null. `alerts.test.mjs`: each kind at and just under its threshold; dismissed until the state changes; more than 3 → "+N".
- T8 `pins.test.mjs`: pin and unpin keep `of`; delete a section clears the folders' `section`; a file without extras → today's order; Accordion untouched.
- T9 `cards.test.mjs`: add, move at both edges, resize, remove; the prompt text holds the path and the request; `gridColumns` at 300, 700 and 1400 px; seeding skips agents that already have a card.
- T10 `skill-cost.test.mjs`: a known skill → the cost line; an unknown skill → no line; a missing ledger → no line.
- T11: V11 (README rows, no `panel-body` anywhere, every touched suite).

## Manual steps

- M1 (if T1 says `needs-live`): run T1 steps 2-5 with the person watching, then fill in the verdicts.
- M2: open `docs/mockups/openbot-top5.html` in a browser, click every nav item and the split toggle, and approve or adjust before group 3.
- M3: after group 4, restart Herdr. Press ctrl-space 1-8, check that terminals keep running and typing works after coming back, and check that `herdr-app status` shows no errors.
- M4: open Changes, PRs, Tasks, Inbox and Skills full width; nothing overflows or clips.
- M5: one workday with the alert cards: note the count per kind and any false alarm, then tune the thresholds.
- M6: compare the Usage Today total with Claude's `/cost` for one session, within 10 %.
- M7: Dashboard: add a card, Ask update, and check that the card fills in under a minute; on a blocked agent, check that the refusal shows.
- M8: pin a space, make a section, move a folder into it, switch Accordion on and off.

## Todo

- [x] T1 spike verdicts (V1)
- [x] T2 data verdicts (V2)
- [x] T3 mockup (V3)
- [x] T4 nav and layout (V4)
- [x] T5 moved panel users (V5)
- [x] T6 Usage page (V6)
- [x] T7 alert cards (V7)
- [x] T8 pins and sections (V8)
- [x] T9 Dashboard (V9)
- [x] T10 Skills costs (V10)
- [x] T11 README (V11)
- [x] T13 Settings keeps pins and sections (V12)
- [x] Manual M1-M8 (live): superseded by plan-openbot-rail on 2026-12-11; M1-M8 moved or obsolete

## As built at close

Superseded by: plan-openbot-rail (2026-12-11). Checks: old V4 → plan-openbot-rail V2; old V5 → plan-openbot-rail V5, and its Inbox part → plan-openbot-rail V4; old V7 → plan-openbot-rail V4; old V11 → plan-openbot-rail V6; V3 stays true (the mockup is kept and marked superseded); V1, V2, V6, V8, V9, V10 and V12 are unchanged. Manual: M1, M2 and M4 obsolete (M4's page part → plan-openbot-rail M4); M3 → plan-openbot-rail M2; M5 → plan-openbot-rail M5; M6 → plan-openbot-rail M6; M7 → plan-openbot-rail M7; M8 → plan-openbot-rail M8.

Deviations, as run (2026-12-11, branch `feat/openbot-top5`, commits 798c392, 92fdd96, 1c106ef, e3fa1d9, f86f605):
- Approval added: Gate A; Usage for Codex, OpenCode and Antigravity. T2 found no token data for those three (`no-go`), so only Antigravity plan limits (`agy usage --json`, verdict `antigravity-limits: go`) ship; token columns show "n/a".
- T13 added (Settings kept erasing pins and sections on a profile save); its check is V12.
- T1 verdict `stack`. T4 deviations: nav block 308 px with `window_drag`, new shared key `nav.model`. No key toggles the split.
- T6: scanner rewritten to pass ruff and complexipy; extra ledger fields; skill size from the `isMeta` line; Refresh button.
- T8: the space right-click is the mod's own popup. T9: `packGrid` for the grid. T5: every file open returns to Terminals.
- Baseline corrected: `docs/tasks/plan-quick-open-files-tab.md` is another session's untracked draft that appeared during the run; it is not this plan's change.
- Not tested live: M1-M8 stay open for the person.

Planner: strong/high, tokens n/a, explorers 6, follow-ups 0, consult 0, plan-review 2/22/7 in round 1 (3 majors open after round 2, fixed in the approval edit).

## Baseline
```text
fdc5e7cf79311f9c20888187b8e11e9280eabac2
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-openbot-top5.md
?? docs/tasks/plan-workflow-canvas.md
?? docs/tasks/plan-quick-open-files-tab.md
```
