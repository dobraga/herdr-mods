# Plan: everything follows the chosen machine

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, owns) on 2026-12-06; validated by checks only, NOT tested live.

## Goal

With a remote chosen in the machine dropdown, PRs, accounts, profiles, tasks, Inbox, skills maintenance and sub-agents use that machine. Otherwise nothing changes.

## Approach

Mods reach a remote only by running commands there, so one shared helper reads, writes and runs on a machine.

- PRs: the PR script is copied to the remote and runs there. Not run here, because the tokens live on the remote.
- Settings: profiles, accounts and Tasks settings follow. The window's own settings stay here.
- Tasks, Inbox and Skills call the scheduler and the skills script there. When missing, a note names the machine.
- The unreachable "No account for this profile here" note goes. The no-accounts message names the machine.

## Steps

- T1 Shared machine helper and "Remote machines" README section
- T2 Status bar runs the PR sync on the chosen machine
- T3 PRs panel shows that machine's PRs and errors
- T4 Settings edits that machine's profiles, accounts, Tasks settings
- T5 Tasks uses the space machine's store and scheduler
- T6 Inbox shows that machine's runs, nudges, PR alerts
- T7 Skills maintenance and toggles run on the machine
- T8 Agents reads that machine's sub-agents

## Tests

- V1 Helper reads, writes, stages, runs
- V2 Helper copies are identical
- V3 README lists remote needs
- V4 Status-bar state helpers pass
- V5 Status bar loads
- V6 Status bar syncs through the helper
- V7 PR state filter passes
- V8 PRs loads
- V9 Old note gone, helper used
- V10 Settings profile lookup passes
- V11 Settings loads
- V12 Settings uses the chosen machine
- V13 Tasks notes pass
- V14 Tasks loads
- V15 Tasks remote hiding gone
- V16 Inbox filters pass
- V17 Inbox loads
- V18 Inbox runs from the machine
- V19 Skills loads
- V20 Skills tests pass
- V21 Skills remote skip gone
- V22 Agents key prefix passes
- V23 Agents loads
- V24 Agents reads the remote index
- V25 PR script and detail view unchanged
- Manual: spec steps 1-10

## Risks

- After a pick, PRs show loading until the remote answers (up to 35 s).
- One ssh call per PR poll (90 s).
- Inbox shows only the chosen machine's runs and nudges.

## Open questions

- Gate: who installs the scheduler on a remote? (a) The person, guided by a panel hint (recommended). (b) An install button. Either way bun must be installed there.
- python3 and gh on a remote are installed by the person. Default: yes.
- Copy accounts from this computer? Default: no.
- Only GitHub & Bitbucket, Tasks settings and the Inbox section's profile list follow. Default: yes.
- PR alerts come only from the chosen machine. Default: yes.
- Fix dg-session-restore for remote panes? Default: separate plan.
- A remote sub-agent click focuses its parent. Default: yes.

# Spec

Terms: machine = a computer added with `hc machine add`, reached over ssh through herdr-core; this computer = `null` in herdr APIs and `""` in shared keys; `space-folders.machine` = the shared key dg-spaces writes (`""` this computer, a name, or `null` when the dropdown is hidden); `on` = the `exec`/`readTextFile` option naming the machine; herdr-core = Herdr's core that runs `exec` on a machine; `machine-io.js` = the new pure helper (read, write, stage, run on a machine), one source in dg-prs and copies in six mods; `forge-helper.py` = dg-prs' stdlib-only Python script that stores GitHub/Bitbucket accounts (`~/.config/herdr-forge.json`), reads tokens (`gh auth token` or `~/.env`), scans `~/.config/herdr-space-folders.json` folders and syncs PRs; staged helper = a copy of `forge-helper.py` at `~/.cache/herdr-mods/forge-helper-<fnv1a>.py` on a remote; `forge.state` = the shared PR state the status bar writes (`prs`, `byBranch`, `summaryByProfile`, `configuredProfiles`, `errors`, `events`, `pollIntervalSec`, now plus `machine` and `helperError`); `forge.notifs` = the persisted PR alerts (now with `machine`); `herdr-tasks` = the bun scheduler in `tools/tasks` (data `~/.config/herdr-app/data/tasks/`, systemd/launchd login service); `skill_usage.py` = the dotfiles skills-maintenance script at `~/.claude/hooks/skill_usage.py`; native sub-agents = the `~/.claude/herdr-subagents/index.json` records dg-agents shows; `herdr-app check` = loads a mod headless and fails on errors; `dg-*` = the mod folders at the repo root; `plan-machine-selector`, `plan-orca-top5`, `plan-session-hibernate`, `plan-project-search` = other plans in `docs/tasks/`; fnv1a = 32-bit FNV-1a hash as 8 hex chars; `appHome()` = the `herdr` API that returns this computer's Herdr app home (`~/.config/herdr-app`).

## Scope

Repo `herdr-mods`, branch `feat/machine-follow` off `main`, worked in a new git worktree `../herdr-mods-machine-follow`. The session creates it before the baseline with `git worktree add ../herdr-mods-machine-follow -b feat/machine-follow main`, after the archive commit below, and confirms `git rev-parse --short main^` is `cab3318`, and moves this plan file into the worktree. Every worker runs there.

- New: `machine-io.js` in dg-prs (source) and byte-identical copies in dg-status-bar, dg-settings, dg-tasks, dg-inbox, dg-skills, dg-agents; `dg-prs/tests/machine-io.test.mjs`; `dg-settings/mods/dg-settings/machine.js`; `dg-settings/tests/machine.test.mjs`.
- Changed, behaviour change: yes (ranges are where to look; a site the spec names outside them is in scope):
  - `dg-status-bar/mods/dg-status-bar/main.js`:1-30, 200-255, 628-685, 725-740; `dg-status-bar/mods/dg-status-bar/machine-env.js` (new exports at the end).
  - `dg-prs/mods/dg-prs/main.js`:1-10, 64-90, 214-242, 348, 430-485; `dg-prs/mods/dg-prs/space-match.js` (new export at the end).
  - `dg-settings/mods/dg-settings/profiles-dialog.js`:1-10, 69-100, 232-340, 360-372, 380-720; `dg-settings/mods/dg-settings/main.js`:28-32, 118-125, 285-325, 355-365, 430-435 and the `git`/`tasks` section renders (find the sites with `rg -n 'profilesCtrl|loadTasksSettings|updateTasksSettings' dg-settings/mods/dg-settings/main.js`).
  - `dg-tasks/mods/dg-tasks/main.js`:1-20, 150-175, 210-250, 285-320, 480-540, 676-690, 745-785; `dg-tasks/mods/dg-tasks/scope.js` (new exports).
  - `dg-inbox/mods/dg-inbox/main.js`:10-15, 28-75, 115-140, 375-410, 428-440; `dg-inbox/mods/dg-inbox/items.js`:218-226.
  - `dg-skills/mods/dg-skills/main.js`:1-25, 69-82, 100-160, 185-300.
  - `dg-agents/mods/dg-agents/main.js`:1-10, 95-130, 228-235; `dg-agents/mods/dg-agents/machine.js` (new export).
- Tests changed: `dg-status-bar/tests/machine-env.test.js`, `dg-prs/tests/space-match.test.mjs`, `dg-tasks/tests/machine.test.mjs`, `dg-inbox/tests/machine.test.mjs` (the remote-runs case flips: runs are kept), `dg-agents/tests/machine.test.mjs`.
- Docs, behaviour change: no: `README.md` (new "Remote machines" section next to the herdr-tasks paragraph at line 116), and README.md + RECIPE.md of the seven mods.
- Not touched: `dg-prs/mods/dg-prs/forge-helper.py`, `dg-prs/mods/dg-prs/detail-view.js` (V25), `install.sh`, `tools/tasks/`, and every mod listed under Audit as "already follows" or "app-local".

Prerequisites: HEAD `cab3318` before the archive commit (`git rev-parse --short HEAD`, 2026-12-06). Order: archive commit on `main`, then `git worktree add`, then the baseline. `git status --short`: every owned path is clean; the only change is `docs/tasks/plan-session-hibernate.spec.md`. Tools: `bun` 1.3.11, `herdr-app` (`~/.local/bin`), `rg`, `cmp`, local `python3` 3.14.3. Baseline on 2026-12-06: `herdr-app check` passes for dg-prs, dg-status-bar, dg-settings, dg-tasks, dg-inbox, dg-skills, dg-agents; `bun test dg-prs/tests/space-match.test.mjs dg-status-bar/tests/machine-env.test.js dg-settings/tests/ dg-tasks/tests/ dg-inbox/tests/ dg-skills/tests/ dg-agents/tests/` = 115 pass, 0 fail, 13 files. Live steps need a second computer with Herdr reachable over ssh. Open plans naming owned paths: `plan-machine-selector` (merged at `cab3318`, not archived; shares the seven mods' files and docs: its V18 requires `on this computer only` in dg-tasks main.js and its V13 runs `dg-inbox/tests/machine.test.mjs`, which pins runs dropped on a remote; this plan reverses both, so the session first runs `python3 -I /home/dobraga/.claude/skills/plan-tasks/archive_plan.py docs/tasks/plan-machine-selector.md` and commits the renames, and only then takes the baseline; that archive is the one `docs/tasks` change beyond the hibernate spec); `plan-orca-top5` (not started; owns dg-agents main.js/README/RECIPE and dg-inbox items.js/main.js/tests/docs; whichever lands second rebases); `plan-session-hibernate` (checks pass, not archived; owns `dg-settings/mods/dg-settings/main.js` and `dg-settings/RECIPE.md`; its Sessions section is untouched here); `plan-project-search` (implemented; pins `files-tabs.settings` in dg-settings main.js and edits `README.md`; neither pin is touched here, the new README section is separate).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Shared machine helper, copies, tests, README section | medium | mid | Create `dg-prs/mods/dg-prs/machine-io.js`; Create `dg-prs/tests/machine-io.test.mjs`; Create `dg-status-bar/mods/dg-status-bar/machine-io.js`; Create `dg-settings/mods/dg-settings/machine-io.js`; Create `dg-tasks/mods/dg-tasks/machine-io.js`; Create `dg-inbox/mods/dg-inbox/machine-io.js`; Create `dg-skills/mods/dg-skills/machine-io.js`; Create `dg-agents/mods/dg-agents/machine-io.js`; Modify `README.md` | – | 1 | V1, V2, V3 |
| T2 Status bar: PR sync on the chosen machine, docs | medium | mid | Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/mods/dg-status-bar/machine-env.js`; Modify `dg-status-bar/tests/machine-env.test.js`; Modify `dg-status-bar/README.md`; Modify `dg-status-bar/RECIPE.md` | T1 | 2 | V2, V4, V5, V6 |
| T3 PRs panel: machine state, detail, empty states, docs | medium | mid | Modify `dg-prs/mods/dg-prs/main.js`; Modify `dg-prs/mods/dg-prs/space-match.js`; Modify `dg-prs/tests/space-match.test.mjs`; Modify `dg-prs/README.md`; Modify `dg-prs/RECIPE.md` | T1 | 2 | V7, V8, V9, V25 |
| T4 Settings: profiles, accounts, Tasks settings per machine, docs | high | mid | Modify `dg-settings/mods/dg-settings/profiles-dialog.js`; Modify `dg-settings/mods/dg-settings/main.js`; Create `dg-settings/mods/dg-settings/machine.js`; Create `dg-settings/tests/machine.test.mjs`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | T1 | 2 | V2, V10, V11, V12 |
| T5 Tasks: store and scheduler on the space's machine, docs | medium | mid | Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-tasks/mods/dg-tasks/scope.js`; Modify `dg-tasks/tests/machine.test.mjs`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md` | T1 | 2 | V2, V13, V14, V15 |
| T6 Inbox: runs, skills, PR alerts per machine, docs | low | mid | Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-inbox/mods/dg-inbox/items.js`; Modify `dg-inbox/tests/machine.test.mjs`; Modify `dg-inbox/README.md`; Modify `dg-inbox/RECIPE.md` | T1 | 2 | V2, V16, V17, V18 |
| T7 Skills: maintenance and toggles on the machine, docs | low | mid | Modify `dg-skills/mods/dg-skills/main.js`; Modify `dg-skills/README.md`; Modify `dg-skills/RECIPE.md` | T1 | 2 | V2, V19, V20, V21 |
| T8 Agents: native sub-agents from the chosen machine, docs | low | mid | Modify `dg-agents/mods/dg-agents/main.js`; Modify `dg-agents/mods/dg-agents/machine.js`; Modify `dg-agents/tests/machine.test.mjs`; Modify `dg-agents/README.md`; Modify `dg-agents/RECIPE.md` | T1 | 2 | V2, V22, V23, V24 |
| T9 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-machine-follow.md` | T1, T2, T3, T4, T5, T6, T7, T8 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-machine-follow.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-prs/tests/machine-io.test.mjs
V2: cmp dg-prs/mods/dg-prs/machine-io.js dg-status-bar/mods/dg-status-bar/machine-io.js && cmp dg-prs/mods/dg-prs/machine-io.js dg-settings/mods/dg-settings/machine-io.js && cmp dg-prs/mods/dg-prs/machine-io.js dg-tasks/mods/dg-tasks/machine-io.js && cmp dg-prs/mods/dg-prs/machine-io.js dg-inbox/mods/dg-inbox/machine-io.js && cmp dg-prs/mods/dg-prs/machine-io.js dg-skills/mods/dg-skills/machine-io.js && cmp dg-prs/mods/dg-prs/machine-io.js dg-agents/mods/dg-agents/machine-io.js
V3: rg -q '^## Remote machines' README.md && rg -q 'install.sh dg-tasks' README.md && rg -q 'herdr-mods/forge-helper' README.md
V4: bun test dg-status-bar/tests/machine-env.test.js dg-status-bar/tests/segments.test.js
V5: herdr-app check dg-status-bar/mods/dg-status-bar
V6: rg -q 'from "./machine-io.js"' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'forgeFailure\(' dg-status-bar/mods/dg-status-bar/main.js && ! rg -q 'exec\("python3", \[helper, "sync"\]' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'machine-io' dg-status-bar/RECIPE.md
V7: bun test dg-prs/tests/space-match.test.mjs
V8: herdr-app check dg-prs/mods/dg-prs
V9: ! rg -qi 'remoteOnlyProf|accounts are set on this computer' dg-prs/mods/dg-prs/main.js && rg -q 'helperError' dg-prs/mods/dg-prs/main.js && rg -q 'forgeFor\(' dg-prs/mods/dg-prs/main.js && rg -q 'pythonRunner\(' dg-prs/mods/dg-prs/main.js && rg -q 'machine-io' dg-prs/RECIPE.md
V10: bun test dg-settings/tests/machine.test.mjs dg-settings/tests/agent-models.test.mjs dg-settings/tests/segment-rows.test.mjs
V11: herdr-app check dg-settings/mods/dg-settings
V12: ! rg -q 'exec\("python3", \[this\.helperPath' dg-settings/mods/dg-settings/profiles-dialog.js && rg -q 'space-folders\.machine' dg-settings/mods/dg-settings/profiles-dialog.js && rg -q 'profilesOn\(' dg-settings/mods/dg-settings/main.js && rg -q 'machine-io' dg-settings/RECIPE.md
V13: bun test dg-tasks/tests/machine.test.mjs dg-tasks/tests/scope.test.mjs
V14: herdr-app check dg-tasks/mods/dg-tasks
V15: ! rg -q 'on this computer only|this\.on \? \[\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q '!this\.on\b' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'tasksOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'writeOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'machine-io' dg-tasks/RECIPE.md
V16: bun test dg-inbox/tests/machine.test.mjs dg-inbox/tests/inbox.test.mjs dg-inbox/tests/skills.test.mjs
V17: herdr-app check dg-inbox/mods/dg-inbox
V18: rg -q 'tasksOn\(' dg-inbox/mods/dg-inbox/main.js && rg -q 'runs = \[\], notifs = \[\] \}' dg-inbox/mods/dg-inbox/items.js && rg -q 'machine-io' dg-inbox/RECIPE.md
V19: herdr-app check dg-skills/mods/dg-skills
V20: bun test dg-skills/tests/scan.test.mjs dg-skills/tests/toggles.test.mjs dg-skills/tests/usage.test.mjs
V21: ! rg -q 'if \(location\(\)\.on\) return|this\.local\b' dg-skills/mods/dg-skills/main.js && rg -q 'from "./machine-io.js"' dg-skills/mods/dg-skills/main.js && rg -q 'machine-io' dg-skills/RECIPE.md
V22: bun test dg-agents/tests/machine.test.mjs
V23: herdr-app check dg-agents/mods/dg-agents
V24: rg -q 'nativeOn\(' dg-agents/mods/dg-agents/main.js && rg -q 'readOn\(' dg-agents/mods/dg-agents/main.js && rg -q 'machine-io' dg-agents/RECIPE.md
V25: git diff --quiet b3f4df6 -- dg-prs/mods/dg-prs/forge-helper.py dg-prs/mods/dg-prs/detail-view.js
```

## Diagram

```mermaid
flowchart LR
  KEY["space-folders.machine<br/>'' / name / null"] --> SB["dg-status-bar syncForge"]
  SB -->|"on = null"| LOC["python3 forge-helper.py sync (here)"]
  SB -->|"on = vps"| STG["machine-io pythonRunner:<br/>stage ~/.cache/herdr-mods/forge-helper-hash.py once,<br/>sh -c 'python3 ...' with on"]
  LOC --> FS["forge.state {machine, helperError?}"]
  STG --> FS
  FS --> PRS["dg-prs (forgeFor: drop stale)"]
  FS --> OTHER["dg-tabs, dg-spaces PR chip (state reset on pick)"]
  SB --> NOT["forge.notifs[].machine"] --> INB["dg-inbox forMachine"]
  KEY --> SET["dg-settings: profiles + accounts via the helper on that machine, Tasks settings"]
  ACT["active space machine"] --> TSK["dg-tasks, dg-skills: tasksOn / sh with on"]
```

## Approach (full)

Mods run only on this computer and reach a remote through `exec` with `on`, the only remote primitive (no remote write, no long-running remote process). `machine-io.js` reads, writes and runs on a machine through `sh`, with paths relative to that machine's home; each mod that needs it gets a byte-identical copy.

- PRs: `forge-helper.py` is staged once on the remote (named by content hash) and runs there, so accounts, tokens (gh or `~/.env`) and the repo scan are that machine's. `forge.state` carries its machine. Alternative: run the helper here against the remote's files; rejected because the tokens live on the remote.
- The remote needs only python3 for PRs (and gh for gh logins). `herdr-tasks` must be installed there for Tasks (Gate). Each panel names what is missing and on which machine.
- Settings: profiles, accounts and Tasks settings follow the dropdown. The Herdr app's own settings (look, keys, layouts, chat, files, status bar, inbox classifier, sessions) stay on this computer because they drive this window.
- Tasks, Inbox runs and skills maintenance call `herdr-tasks` and `skill_usage.py` on the machine; when missing or unreachable they show a note instead of hiding the section.
- dg-prs' "No account for this profile here" note is deleted (unreachable: the no-accounts branch fires first); accounts now live on each machine, and "No forge accounts enabled" names the machine.

## Open questions (full)

- Gate: who installs `herdr-tasks` (needs bun) on a remote? (a) The person: clone herdr-mods there and run `./install.sh dg-tasks`; the panels show that hint (recommended, no extra task). (b) The plan adds an "Install on <machine>" button that copies `tools/tasks` over with `writeOn` and runs `herdr-tasks service install` there (one more task; bun is still required there).
- python3 and gh on a remote: the person installs them; `forge-helper.py` itself is staged automatically. Default: yes.
- Accounts start empty on each remote. Add "Copy accounts from this computer"? Default: no; the empty state's Settings button opens that machine's accounts.
- Settings that follow: only GitHub & Bitbucket (profiles, accounts, PR poll and notifications), Tasks, and the Inbox section's profile list. Default: yes.
- PR notifications come only from the chosen machine (one sync at a time). Default: yes.
- dg-session-restore reads this computer's Claude session files even for a remote pane (Audit). Default: fix it in a separate plan.
- On a remote, clicking a native sub-agent focuses its parent terminal, because the viewer runs only here. Default: yes.

## Decisions

- **Remote primitive.** Only `exec` and `readTextFile` take `on` (`dg-prs/mods/dg-prs/gpui-kit.d.ts:22373-22376, 22389-22390`); `writeTextFile`, `watchFolder` and `run` are local only (22393, 22915, 22282). So every remote write and run goes through `exec("sh", ["-c", script, "sh", ...args], { on })`, and content travels as an argument (the pattern `profiles-dialog.js:326` already uses to write the folders file). Paths are relative to the machine's home (`$HOME/<rel>` inside the script; `exec` with `on` starts in that home, gpui-kit.d.ts:22375).
- **One helper, copied.** `machine-io.js` (full text below) is the single source in dg-prs; T1 copies it byte for byte into six mods and V2 runs `cmp`. Mods load only from their own folder, and the previous plan kept per-mod copies too (`plan-machine-selector.spec.md` Agents).
- **Local path unchanged.** With `on` null every mod keeps today's call (`exec("python3", [localPath, ...])`, `exec(this.bin, ...)`, `readTextFile`/`writeTextFile` on `appHome()` paths). Only a remote goes through `sh`.
- **PRs run on the machine.** The status bar (which owns the sync, `dg-status-bar/mods/dg-status-bar/main.js:654-685`) runs the helper with `on = machineOn(shared("space-folders.machine"))`. On a remote the helper is staged once per content hash and run with `python3`. `forge-helper.py` needs only the stdlib (`forge-helper.py:9-29`) and already reports a missing gh (`forge-helper.py:1066-1067`). The result is tagged `machine`; a failure writes `forgeFailure(...)` with `helperError`. `forge.state` is set to `null` when the machine changes, so dg-tabs and the dg-spaces PR chip never show the old machine's PRs.
- **Accounts per machine.** Accounts (`~/.config/herdr-forge.json`), tokens and the scan root (`~/.config/herdr-space-folders.json`) are read by the helper on its machine (`forge-helper.py:107-119`). dg-settings' accounts UI runs the same helper on the chosen machine, so nothing is copied between machines.
- **dg-prs empty states.** `remoteOnlyProf` (`dg-prs/mods/dg-prs/main.js:240`) and its note (479) are deleted. The `!inScopeConfigured` branch (436-445) fired first, so the note could never show; with accounts per machine it has no meaning left. A new first branch shows `helperError`. The no-accounts title names the remote.
- **Settings scope.** Only the `git` section (profiles and accounts) and the `tasks` section (the settings file the remote's `herdr-tasks` reads, `dg-settings/mods/dg-settings/main.js:289-296`) follow the dropdown. The Inbox section's profile list follows it too; its file stays local because the classifier runs here (`dg-inbox/mods/dg-inbox/main.js:249-257`). Every other section is the Herdr app's own file under `appHome()`.
- **Tasks machine.** dg-tasks keeps the active space's machine (`this.on`, `dg-tasks/mods/dg-tasks/main.js:101,183`), as Files, Changes and Skills do. The store (`tasks.json`), settings and `herdr-tasks` CLI go to that machine. The scheduler is reached by `command -v herdr-tasks || ~/.local/bin/herdr-tasks` there (the same lookup as `main.js:166-169`). `watchFolder` is local only, so a remote refreshes on the 30 s timer and after each action.
- **Inbox.** Runs (`herdr-tasks history/ls/seen`) and skill nudges/log come from the chosen machine. `forge.notifs` are filtered by their `machine` (missing = `""`). Ask toasts, the classifier and `state.json` stay local.
- **Skills.** `skill_usage.py` report/doctor/commands, the maintenance log, consolidation (`herdr-tasks run dg-skills.consolidate`) and plugin toggles (`claude plugin ...`) run with `on = location().on` (`dg-skills/mods/dg-skills/main.js:18`). `syncTasks` stays local: on a remote, `install.sh` already runs `herdr-tasks own` for each mod (`install.sh:33`).
- **Agents.** Native sub-agents are read from the chosen machine's `~/.claude/herdr-subagents/index.json`. Keys are prefixed `<machine>/` to match Herdr's remote addresses (`dg-agents/mods/dg-agents/main.js:133` joins on `t.address`). The viewer (`node <script> view`, 228-245) is local, so on a remote a click focuses the parent terminal.

## Alternatives considered

- Run `forge-helper.py` here with the remote's files read over `exec`: rejected. Tokens come from `gh auth token` or `~/.env` on the machine that runs it (`forge-helper.py:1066-1080, 117-119`), and gh logins happen there.
- Send the script with every call (`python3 -c "<82 KB>"`): rejected. That is 82,406 bytes (`wc -c`, 2026-12-06) per 90 s poll, and herdr-core's argument limit is unknown. Staging writes it once.
- Ask the person to install herdr-mods on the remote for PRs too: rejected. python3 is enough, and staging is automatic.
- Sync every machine at once and keep one `forge.state` per machine: rejected. It costs N ssh calls per poll, and the request is to follow the chosen machine.
- A shared module across mods (symlink or cross-mod import): rejected. Mods load from their own folder, so copies plus `cmp` are used.
- dg-tasks follows the dropdown key instead of the active space: rejected. It would break the follow-by-space rule the previous plan set (`plan-machine-selector.spec.md` Follow by space).
- Auto-install `herdr-tasks` on the remote: left to the Gate question.

## Non-goals

- The Herdr app's own settings (Look, Keyboard, Machines, Alerts, Chat, Files, Status bar, Inbox classifier, Sessions, Updates, Privacy) stay on this computer.
- PR worktrees stay on this computer (`detail-view.js` unchanged, V25); the remote note there stays.
- Desktop toasts, ask toasts, the Inbox classifier and Inbox `state.json` stay local.
- dg-session-restore remote panes (Open question; default: separate plan).
- `watchFolder` on a remote (polling instead).
- Deleting a profile in dg-spaces (`dg-spaces/mods/dg-spaces/main.js:795-798`) still removes the account on this computer only; a remote's account stays until removed in Settings → GitHub & Bitbucket with that machine chosen.
- Installing python3, gh, bun or `herdr-tasks` on a remote (Gate and Open question).

## Risks

- `exec` argument size through herdr-core: chunks are 48 KiB [UNVERIFIED]; manual step 2 checks staging. If it fails, lower `CHUNK` (one constant, re-copy, V2).
- Account tokens saved to a remote travel as one `sh` argument while a chunk is written, so they are visible in that machine's process list for that moment; the written files are mode 600 (`umask 077` in `writeOn`). The local path keeps the temp file as today.
- gh device login on a remote: `forge-helper.py` starts `gh auth login` detached (`start_new_session=True`, `forge-helper.py:36-49, 634`). Whether herdr-core lets it outlive the `exec` is [UNVERIFIED]; manual step 5 checks it. The fallback is the existing error text plus "run `gh auth login` in a terminal on <machine>".
- Native sub-agent index keys on a remote are assumed to be that machine's own addresses (an address like `t7`) [UNVERIFIED]; manual step 9 checks it.
- A staged helper is cached per machine for the session; a `git pull` here takes effect after Herdr reloads the mod. Old staged copies are removed when a new hash is staged.
- After a pick, PRs show loading until the remote's sync answers (up to 35 s, the sync timeout).
- Each remote PR sync is one ssh call per poll (`pollIntervalSec`, 90 s by default).
- Inbox shows only the chosen machine's task runs and skill nudges; local runs are hidden while a remote is chosen.
- Tasks follows the active space's machine and Settings → Tasks follows the dropdown; they differ only while the chosen machine has no space.

## Rollback

`git revert` the branch (or delete the worktree and branch before merge). No data migration. Old code ignores `forge.state.machine`, `forge.state.helperError` and `forge.notifs[].machine`. Staged files in a remote's `~/.cache/herdr-mods/` can be deleted by hand.

## Audit (every dg-* mod)

- Already follow, no change: dg-changes, dg-files, dg-project-search, dg-file-picker (every `exec` passes `on`, explorer-m6 and `plan-machine-selector.spec.md` V22); dg-file-view (each slot's `on`); dg-new-menu (active space machine, `dg-new-menu/mods/dg-new-menu/main.js:28`); dg-spaces (the source of the key; its delete-profile call stays local, see Non-goals); dg-tabs and the dg-spaces PR chip (read `forge.state`, which follows after T2: `dg-tabs/mods/dg-tabs/main.js:396`, `dg-spaces/mods/dg-spaces/main.js:1207`); dg-status-bar stats, usage and agent count (previous plan); dg-workspace-chrome, dg-new-tab, dg-workbench-layout (no state reads).
- App-local by design, no change: dg-changes/dg-files `appHome()/data/files-tabs/settings.json` (UI prefs, `dg-changes/mods/dg-changes/main.js:194-209`, `dg-files/mods/dg-files/main.js:339`); dg-file-view open-with helper and media daemon (local apps, `open-with-ui.js:12-16`, `media-ui.js:64`); dg-tabs `hc connect` (talks to this Herdr, `dg-tabs/mods/dg-tabs/main.js:14`); dg-desktop-toast `notify-send` (`main.js:40`); dg-session-restore's own snapshot files.
- Change in this plan: dg-status-bar PR sync (T2), dg-prs (T3), dg-settings (T4), dg-tasks (T5), dg-inbox (T6), dg-skills (T7), dg-agents native sub-agents (T8).
- Needs a change, not in this plan: dg-session-restore reads `~/.claude/sessions/<pid>.json` and `~/.claude/projects` on this computer even for a remote pane (`dg-session-restore/mods/dg-session-restore/main.js:126, 218-219, 242, 329, 398`). That is per pane, not the dropdown (Open question).

## Context

- Request (Portuguese): "quero que tudo siga para a maquina escolhida, setup, prs, skills, tasks, inbox todos os mods". It builds on `plan-machine-selector` (merged at `cab3318`), whose Non-goals kept accounts, the profile editor, saved and scheduled tasks and skills maintenance on this computer.
- Remote APIs: `exec(command, args, { cwd, on, timeout })` runs "on that machine ... through herdr-core, its home by default" and rejects when "the machine is unreachable" (`gpui-kit.d.ts:22373-22376`). `readTextFile(path, { on })` (22389-22390). `knownAgents({ on })` (22399). `writeTextFile` has no `on` (22393). `install.sh` installs only mod links, layout/keys and `herdr-tasks` when bun exists (`install.sh:81-90`); nothing is installed on a remote.
- dg-prs: `loadDetail` runs `exec("python3", [helper, "detail", ...])` locally (`main.js:64-80`); `state = shared("forge.state")` (216); `configured = state.configuredProfiles` (237); `remoteOnlyProf` (240); empty states at 436-445 ("No forge accounts enabled for") and 473-479 ("No account for this profile here ..."); `profileList()` already per machine (39-42). Worktree flow `detail-view.js:96-127` (local).
- dg-status-bar: `maybeSyncForge` (628-633), `persistForgeEvents` (635-651), `syncForge` (653-685) with `exec("python3", [helper, "sync"], { timeout: 35000 })` (661); timer every 15 s (253); `forge.refreshReq` check (735); `machineOn` in `machine-env.js`.
- `forge-helper.py`: stdlib only (9-29); config path 107-109; folders 112-114; `~/.env` 117-119; cache `~/.cache/herdr-forge` 122-124 (snapshot per machine, so events do not repeat across machines); `gh auth token` 1065-1083; sync output 2063-2072.
- dg-settings: `ProfilesDialogController` (`profiles-dialog.js:69-100`) with `helperPath` (74), local profiles `shared("space-folders")?.[""]` (93); `loadAll` (232-290) cats the folders file and runs `get-config` and `gh-login-status`; `writeSpaceFoldersProfiles` (299-333); 11 `exec("python3", [this.helperPath, ...])` sites (`rg -n 'this.helperPath'`, 2026-12-06: 12 hits = the definition at 74 plus 241, 242, 370, 387, 425, 494, 531, 558, 571, 646, 707); `--from-file` temp files under `appHome()/data/prs-panel` (641-646, 701-707). main.js: `SECTIONS` (35-49), controller construction (120), Tasks settings file and load/save (289-325), Inbox profile targets (359, 433).
- dg-tasks: `locate` (166-169), `cli` (171-175), `syncContext` (178-188), `load` (213-250) with the store, settings and scheduler reads, `saveStore` (312-315), agent probes (480-515), `next` (536), remote guards at 290, 293, 294, 683, 750, 758, 775, 780, 782 (explorer-m3).
- dg-inbox: `locate` (70-73), `loadRuns` (115-122), `loadSkills` (125-139) with `nudgeDir` (30), `seen` (384, 405), `items()` with `forMachine` (430-437); `forMachine` (`items.js:221-226`); `newSkillItems(null, ...)` returns `[]` (`items.js:217`).
- dg-skills: `location()` with `on` (12-21); `locateTasks`/`locateClaude` (69-82); `refreshMaint` with the remote skip (138-160, 141); `skillCmd` (189-195); consolidation (238-250); plugin toggle (270-280); `this.py` (100).
- dg-agents: `readNative` (105-115) every 2 s (102); `fetchDescriptions` (118-128); native rows joined on `t.address` (133); `openDetail` viewer (228-245); `herdr` import has no `exec` (5).
- Explorers: m1 (dg-prs flow), m2 (dg-settings IO), m3 (dg-tasks/herdr-tasks), m5 (remote APIs, install.sh) and m6 (mod audit) answered. m4 (dg-skills, dg-inbox) gave no reply, so the planner read those files itself for the lines above. Consultants: none asked (strong planner).

## machine-io.js (full text, T1)

```js
// machine-io.js: read, write and run on a machine through exec's `on` (null or "" = this computer).
// `rel` paths are relative to that machine's home, so no mod needs a remote's $HOME.
// Source of truth: dg-prs/mods/dg-prs/machine-io.js. The copies in other mods are byte-identical (cmp in the plan checks).

export const CHUNK = 49152;
export const STAGE_DIR = ".cache/herdr-mods";
export const PY = 'cd "$HOME" || exit 1; command -v python3 >/dev/null 2>&1 || { echo "python3 is not installed there" >&2; exit 127; }; f=$1; shift; exec python3 "$f" "$@"';
export const TASKS = 'b=$(command -v herdr-tasks 2>/dev/null) || b="$HOME/.local/bin/herdr-tasks"; [ -x "$b" ] || { echo "herdr-tasks is not installed there" >&2; exit 127; }; exec "$b" "$@"';

const first = (s) => String(s ?? "").trim().split("\n")[0];

export const onOf = (sel) => (typeof sel === "string" && sel ? sel : null);

export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// Splits text into pieces of at most `size` UTF-8 bytes, never inside a code point.
export function chunks(text, size = CHUNK) {
  const out = [];
  let cur = "", n = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    const b = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (n + b > size && cur) { out.push(cur); cur = ""; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out;
}

export const sh = (exec, on, script, args = [], opts = {}) => exec("sh", ["-c", script, "sh", ...args], { ...opts, on: onOf(on) });

export async function readOn(exec, on, rel) {
  const r = await sh(exec, on, 'f="$HOME/$1"; [ -f "$f" ] || exit 3; cat -- "$f"', [rel]);
  if (r.code === 3) return null;
  if (r.code !== 0) throw new Error(first(r.stderr) || `cannot read ~/${rel} (exit ${r.code})`);
  return r.stdout;
}

export async function writeOn(exec, on, rel, text) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const parts = chunks(String(text ?? ""));
  for (let i = 0; i < parts.length; i++) {
    const script = i === 0 ? 'umask 077; f="$HOME/$1.$3.tmp"; mkdir -p "$(dirname "$f")" && printf %s "$2" > "$f"' : 'printf %s "$2" >> "$HOME/$1.$3.tmp"';
    const r = await sh(exec, on, script, [rel, parts[i], id]);
    if (r.code !== 0) throw new Error(first(r.stderr) || `cannot write ~/${rel} (exit ${r.code})`);
  }
  const r = await sh(exec, on, 'mv -f "$HOME/$1.$2.tmp" "$HOME/$1"', [rel, id]);
  if (r.code !== 0) throw new Error(first(r.stderr) || `cannot write ~/${rel} (exit ${r.code})`);
}

const split = (name) => { const d = name.lastIndexOf("."); return d > 0 ? [name.slice(0, d), name.slice(d)] : [name, ""]; };

export const stagedName = (name, text) => { const [stem, ext] = split(name); return `${stem}-${fnv1a(text)}${ext}`; };

// Copies `text` to ~/STAGE_DIR/<stem>-<hash><ext> on the machine unless it is already there; removes older copies.
export async function stageOn(exec, on, name, text) {
  const rel = `${STAGE_DIR}/${stagedName(name, text)}`;
  if ((await sh(exec, on, '[ -s "$HOME/$1" ]', [rel])).code === 0) return rel;
  const [stem, ext] = split(name);
  await sh(exec, on, 'for g in "$HOME/$1/$2"-*"$3"; do [ "$g" = "$HOME/$1/$4" ] || rm -f "$g"; done', [STAGE_DIR, stem, ext, stagedName(name, text)]);
  await writeOn(exec, on, rel, text);
  return rel;
}

// A runner for a python script of this mod: here it runs in place; on a machine it is staged once and run there.
export async function pythonRunner(exec, readTextFile, on, localPath, cache = {}) {
  const m = onOf(on);
  if (!m) return (args, opts = {}) => exec("python3", [localPath, ...args], opts);
  cache[m] ??= (async () => {
    const text = await readTextFile(localPath);
    if (!text) throw new Error(`${localPath} is missing`);
    return stageOn(exec, m, localPath.split("/").pop(), text);
  })();
  let rel;
  try { rel = await cache[m]; } catch (e) { delete cache[m]; throw e; }
  return async (args, opts = {}) => {
    const r = await sh(exec, m, PY, [rel, ...args], opts);
    if (r.code === 2 && /can't open file/.test(r.stderr ?? "")) delete cache[m];
    return r;
  };
}

export const tasksOn = (exec, on, args, opts = {}) => sh(exec, on, TASKS, args, opts);
```

## Task detail

### T1 machine-io
Create `dg-prs/mods/dg-prs/machine-io.js` with exactly the text above, then copy it with `cp` into `dg-status-bar/mods/dg-status-bar/`, `dg-settings/mods/dg-settings/`, `dg-tasks/mods/dg-tasks/`, `dg-inbox/mods/dg-inbox/`, `dg-skills/mods/dg-skills/`, `dg-agents/mods/dg-agents/`. Write `dg-prs/tests/machine-io.test.mjs` (cases in Tests) with a fake `exec(cmd, args, opts)` that records calls and answers from a queue. In `README.md`, add `## Remote machines` right after the code block that follows the herdr-tasks paragraph (lines 116-121), before `## Repository layout`. It says what a remote added with `hc machine add` needs for each panel to follow it:
- PRs and accounts: python3 (`forge-helper.py` is copied to `~/.cache/herdr-mods/forge-helper-<hash>.py` automatically), plus gh for gh logins or tokens in that machine's `~/.env`.
- Tasks, Inbox task runs and skills consolidation: `herdr-tasks` there (clone herdr-mods, run `./install.sh dg-tasks`, needs bun).
- Skills maintenance: `~/.claude/hooks/skill_usage.py` there.
- Fallback: each panel names what is missing and on which machine; an unreachable machine shows the error.

Write the README for Gate answer (a) (the person installs `herdr-tasks`); the Gate is answered before execution starts, and answer (b) revises the plan first. Run V1, V2, V3.

### T2 dg-status-bar
- `machine-env.js` new exports: `export const forgeStale = (state, on) => Boolean(state) && (state.machine ?? "") !== (on ?? "");` and `export function forgeFailure(on, message, prev)`, which returns `{ machine: on ?? "", prs: [], byBranch: {}, summaryByProfile: {}, configuredProfiles: [], errors: {}, events: [], helperError: String(message || "forge-helper failed"), pollIntervalSec: prev?.pollIntervalSec ?? 90, updatedAt: new Date().toISOString() }`.
- `main.js`: import `pythonRunner` from `./machine-io.js` and `forgeStale`, `forgeFailure` from `./machine-env.js`; init `this.forgeOn = undefined; this.forgeHelpers = {};`.
- `maybeSyncForge`: sync when `machineOn(shared("space-folders.machine")) !== this.forgeOn` or the interval has passed. Next to the `forge.refreshReq` check (735), also call `this.syncForge(cx)` when the machine differs from `this.forgeOn`.
- `syncForge`: `const on = machineOn(shared("space-folders.machine"))` (`machineOn` returns `sel` when it is a non-empty string, else `null`, so `""`, `null` and unset all mean this computer; `machine-env.js:3`). If `on !== this.forgeOn`, then `this.forgeOn = on`, and if `forgeStale(shared("forge.state"), on)`, `setShared("forge.state", null)`. Then `const run = await pythonRunner(exec, readTextFile, on, helper, this.forgeHelpers); const res = await run(["sync"], { timeout: 35000 });`.
  - If `machineOn(shared("space-folders.machine")) !== on` after the await, drop the result.
  - On `code 0` with stdout: `data = { ...JSON.parse(res.stdout), machine: on ?? "" }`, set `forge.state`, persist the events and notify as today.
  - Otherwise, and in `catch (e)`: `setShared("forge.state", forgeFailure(on, first line of res.stderr or e.message, shared("forge.state")))`.
  - In `finally`, if the machine changed during the sync, set `this.forgeLastSync = 0`.
- `persistForgeEvents(events, on)` adds `machine: on ?? ""` to each entry.
- Docs: RECIPE (sync section) says the PR sync follows `space-folders.machine` through `machine-io.js`, and lists `forge.state.machine`, `helperError` and `forge.notifs[].machine`. README: one usage line.
- Run V2, V4, V5, V6.

### T3 dg-prs
- `space-match.js`: `export const forgeFor = (state, sel) => (!state ? null : typeof sel !== "string" || (state.machine ?? "") === sel ? state : null);`.
- `main.js`:
  - Import `readTextFile` from `herdr`, and `pythonRunner`, `onOf` from `./machine-io.js`.
  - At line 216: `const fs0 = forgeFor(shared("forge.state"), shared("space-folders.machine")); const state = fs0 ?? {}; const loading = Boolean(shared("forge.loading")) || !fs0;`.
  - `loadDetail` (64-90): `const on = onOf(shared("space-folders.machine")); const run = await pythonRunner(exec, readTextFile, on, helper, (this.helpers ??= {})); const res = await run(["detail", ...same args]);`. `detailCache` is keyed `${on ?? ""}|${pr.key}` at its reads and writes (the read at 348 in the `renderDetailView` call included).
  - Delete `remoteOnlyProf` (240) and the comment above it (239), and use `loading ? "Syncing pull requests…" : "No matching open pull requests"` at 479.
  - Before the `!inScopeConfigured` branch (436), add one shown when `state.helperError && filtered.length === 0`: title `Pull requests could not load on ${sel || "this computer"}`, body `state.helperError`, a dim hint "A remote needs python3 (and gh for GitHub logins).", and the same Settings button as the no-accounts branch.
  - The no-accounts branch gets `&& !state.helperError`, and its title becomes `No forge accounts enabled for ${activeProfName}${sel ? ` on ${sel}` : ""}`, with `sel = shared("space-folders.machine")`.
- `detail-view.js` and `forge-helper.py` stay unchanged (V25).
- Docs: RECIPE says PRs, accounts and details come from the chosen machine through `machine-io.js`, drops "accounts are set on this computer", and names the `helperError` state. README: one usage line.
- Run V7, V8, V9, V25.

### T4 dg-settings
- `machine.js` (pure):
  - `export function profilesOn(sf, m, defaults)` returns a copy (`.map((x) => ({ ...x }))`) of `sf?.[m ?? ""]?.profiles` when it is a non-empty array, else `sf?.[""]?.profiles` when non-empty, else `defaults`.
  - `export const machineLabel = (m) => (m ? m : "This computer");`.
- `profiles-dialog.js`:
  - Imports: `readTextFile` from `herdr`; `onOf`, `pythonRunner`, `sh`, `writeOn`, `STAGE_DIR` from `./machine-io.js`; `profilesOn`, `machineLabel` from `./machine.js`.
  - Constructor: `this.machine = onOf(shared("space-folders.machine")); this.helpers = {};`. Initial profiles: `profilesOn(shared("space-folders"), this.machine, DEFAULT_PROFILES)`.
  - New method `async helper(args, opts = {}) { return (await pythonRunner(exec, readTextFile, this.machine, this.helperPath, this.helpers))(args, opts); }`. Replace every `exec("python3", [this.helperPath, ...rest])` with `this.helper([...rest])`; find them with `rg -n 'this.helperPath' dg-settings/mods/dg-settings/profiles-dialog.js`.
  - The folders-file `cat` (240, 302) and write (326) pass `{ on: this.machine }`.
  - `writeSpaceFoldersProfiles` reads and writes `sfAll[this.machine ?? ""]` instead of `sfAll[""]`, then calls `setShared("space-folders", { ...sfAll, [this.machine ?? ""]: next })`.
  - `--from-file` (641-646, 701-707): when `this.machine`, write the JSON with `writeOn(exec, this.machine, rel, text)`, where `rel = `${STAGE_DIR}/.${kind}-${Date.now()}.json`` and `kind` is `test` or `save`. Pass `rel` (PY runs from `$HOME`), and in `finally` run `sh(exec, this.machine, 'rm -f "$HOME/$1"', [rel])`. With no machine, keep today's local temp file.
  - New `switchMachine(m, cx)`: sets `this.machine = m`, resets `profiles` (via `profilesOn`), `draftForge = {}`, `ghInfo = { installed: true, accounts: [] }`, `ghLogin = null`, `loaded = false`, `loading = true`, then calls `this.loadAll(cx)`.
  - The dialog shows one dim 11px line at the top, `Profiles and accounts of ${machineLabel(this.machine)}`, when `this.machine`.
- `main.js`:
  - Import `onOf`, `readOn`, `writeOn` from `./machine-io.js` and `profilesOn`, `machineLabel` from `./machine.js`.
  - In `render`, when `onOf(shared("space-folders.machine")) !== this.profilesCtrl.machine`, call `this.profilesCtrl.switchMachine(that, cx)`.
  - Tasks settings: `const m = onOf(shared("space-folders.machine"))`. When `m` is set, `loadTasksSettings` reads `readOn(exec, m, ".config/herdr-app/data/tasks/settings.json")` and `updateTasksSettings` writes it with `writeOn`; with no machine, as today. Store `this.tasksOn = m`. The Tasks section reloads when the key differs from `this.tasksOn`, and shows `Tasks settings of ${machineLabel(m)}` when `m` is set.
  - Inbox profile targets (359, 433): `profilesOn(shared("space-folders"), onOf(shared("space-folders.machine")), [])`.
- Docs: RECIPE says which sections follow the dropdown (`git`, `tasks`, Inbox's profile list) through `machine-io.js`, and that every other section is this computer's. README: one usage line.
- Run V2, V10, V11, V12.

### T5 dg-tasks
- `scope.js`: `export const TASKS_REL = ".config/herdr-app/data/tasks";` and `export function tasksNote(on, message)`:
  - Not-installed text (`/not installed there|ENOENT|not found|No such file/i`) with `on`: `herdr-tasks is not installed on ${on}: scheduling and background runs are off there. Install it on that machine (clone herdr-mods, run ./install.sh dg-tasks; needs bun).`
  - The same text with no `on`: today's local message (main.js:245).
  - `/unreachable|connect/i` with `on`: `Cannot reach ${on}: ${message}`.
  - Anything else: `message`.
- `main.js`:
  - Import `tasksOn`, `readOn`, `writeOn` from `./machine-io.js` and `TASKS_REL`, `tasksNote` from `./scope.js`.
  - `cli(args)`: `const r = this.on ? await tasksOn(exec, this.on, args) : await exec(this.bin, args);`. `next` (536) goes through `cli`.
  - `load()`:
    - Store: `on ? readOn(exec, on, `${TASKS_REL}/tasks.json`).catch(() => "") : readTextFile(this.cmdFile)...`; settings the same with `settings.json`.
    - Set `this.storeOn = on` together with `this.store`.
    - The scheduler block runs when `on || this.bin`, and errors map through `tasksNote(on, msg)`.
  - `saveStore()`: if `this.storeOn !== this.on`, return without writing. With `this.on`, use `writeOn(exec, this.on, `${TASKS_REL}/tasks.json`, serializeStore(this.store))` with no change check (last write wins; one person edits the store); with no machine, as today (the optimistic `readTextFile` check).
  - Agent probes (480-515): `knownAgents({ on: this.on })`; `probe(bin)` becomes `probe(bin, on)`, and its `command -v` check and probe `exec` calls pass `{ on }`. `agentList`, `models`, `efforts`, `variants` and `agentsAt` are reset in `syncContext` when `this.on` changes, so they never mix machines.
  - `load()` and the probes capture `this.on` when they start and drop their result if `this.on` differs when it lands, as the status-bar sync does.
  - Remove every remote guard: lines 290, 293, 294 (`this.on ? [] :`, `&& !this.on`), 683, 750, 758 (the note line), 775, 780, 782. V15 checks that no `!this.on` is left.
  - The banner's Start (`service install`) works through `cli`.
  - `watch()` stays local, with the comment "a remote refreshes on the 30 s timer".
- Tests: replace nothing; add cases (see Tests).
- Docs: RECIPE says the store, settings and scheduler are the active space's machine's (through `machine-io.js`), names the install hint, and drops the "this computer's only" watch-out. README: one usage line.
- Run V2, V13, V14, V15.

### T6 dg-inbox
- `items.js` `forMachine` becomes `export function forMachine({ agents = [], asks = [], runs = [], notifs = [] }, sel)`. With no string `sel` it returns all four unchanged. Otherwise it filters agents and asks by `addrMachine` as today, keeps `runs` (already the chosen machine's), and filters `notifs.filter((n) => (n.machine ?? "") === sel)`. The JSDoc drops "Task runs live on this computer only".
- `main.js`:
  - Import `onOf`, `sh`, `tasksOn` from `./machine-io.js`.
  - `loadRuns`: `const on = onOf(shared("space-folders.machine")); const run = (args) => (on ? tasksOn(exec, on, args) : exec(this.bin, args));`, used for `history` and `ls`; then `this.runsOn = on`. `seen` (384, 405) uses `this.runsOn` the same way.
  - `loadSkills` with `on`:
    - `dir` = trimmed stdout of `sh(exec, on, 'readlink -f "$HOME/.claude/skills"')`; the log comes from `readTextFile(`${dir}/.maintenance.log`, { on })`.
    - Markers come from one call, `sh(exec, on, 'd="$HOME/.local/state/skill-learning/nudges"; for f in "$d"/*.json; do [ -f "$f" ] && { printf "\\036"; cat -- "$f"; }; done')`, split on `"\x1e"`, empty parts dropped, each passed to `parseMarker`.
    - With no machine, as today.
  - In the 1 s `autoSeen` timer, when `shared("space-folders.machine")` differs from `this.lastSel`: set `this.lastSel` to it, `this.runs = []`, `this.skills = []`, `this.skillKeys = null` (so no toasts for the other machine's old items, `items.js:217`), then run `loadRuns()` and `loadSkills()`, then `cx.notify()`.
  - `items()` passes `notifs` into `forMachine` and uses the result.
- Docs: RECIPE says runs, skill nudges and PR alerts follow the chosen machine through `machine-io.js`, and the classifier, toasts and `state.json` stay here. README: one usage line.
- Run V2, V16, V17, V18.

### T7 dg-skills
- Import `sh`, `tasksOn` from `./machine-io.js`.
- `refreshMaint`:
  - `const on = location().on;` and delete line 141's return.
  - When `on` differs from `this.maintMachine` (`maintOn` already names a getter at `dg-skills/mods/dg-skills/main.js:299`; never assign to it), reset `report`, `doctor`, `log`, `error` and `exists` first, then set `this.maintMachine = on`.
  - `refreshMaint` captures `location().on` when it starts and drops its result if `location().on` differs when it lands.
  - `exists`: with `on`, `(await sh(exec, on, '[ -f "$HOME/.claude/hooks/skill_usage.py" ]')).code === 0`.
  - A new method `py(args, opts)` is `on ? sh(exec, on, 'exec "$HOME/.claude/hooks/skill_usage.py" "$@"', args, opts) : exec(this.py, args, opts)`, with `on` passed in. `report`, `doctor` and `skillCmd` use it with `location().on` captured when the action starts.
  - The log is read with `readTextFile(path, { on })`.
- Consolidation (238-250): with `on`, `tasksOn(exec, on, [...same args], { timeout })`; the `history --json --task dg-skills.consolidate` poll (246) uses `tasksOn` the same way, and `this.bin` and `locateTasks` are used only when `on` is null.
- Plugin toggle (274): with `on`, `sh(exec, on, 'b=$(command -v claude 2>/dev/null) || b="$HOME/.local/bin/claude"; exec "$b" "$@"', pluginToggleArgs(id, enable, scope), { cwd, timeout: 60000 })`.
- Delete `this.local` and every gate on it (about lines 109, 259, 294, 299, 449, 607, 657, 664, 667). The getter `maintOn` (299) becomes `this.maint.exists === true`. the maintenance card, the MCP copy button, `canToggle` and the `stateFilter` reset all behave as in the local case on a remote. Find them with `rg -n 'location\(\)\.on|local machine only|this\.local' dg-skills/mods/dg-skills/main.js`, and update those comments.
- `syncTasks` stays local.
- Docs: RECIPE says maintenance, consolidation and plugin toggles run on the active space's machine through `machine-io.js`, and that `syncTasks` is this computer's. README: one usage line.
- Run V2, V19, V20, V21.

### T8 dg-agents
- `machine.js`: `export const nativeOn = (index, sel) => (typeof sel === "string" && sel ? Object.fromEntries(Object.entries(index ?? {}).map(([k, v]) => [`${sel}/${k}`, v])) : index ?? {});`.
- `main.js`:
  - Add `exec` to the `herdr` import, `readOn` from `./machine-io.js` and `nativeOn` from `./machine.js`.
  - `readNative(cx)`: `const sel = shared("space-folders.machine"); const on = typeof sel === "string" && sel ? sel : null;`.
    - With `on`, read at most every 10 s (`this.nativeAt`) via `readOn(exec, on, ".claude/herdr-subagents/index.json")`. With no machine, read as today.
    - Compare `${on ?? ""}|${raw}` with `this.nativeRaw` (a `null` raw, no index file, counts as `{}`), set `this.native = nativeOn(parsed, on)` and `this.nativeOn = on`.
    - `script.path` stays a local read.
  - `fetchDescriptions` reads with `readTextFile(path, { on: this.nativeOn })`.
  - `openDetail(k)`: when `this.nativeOn`, call `run("pane.focus", { terminal: k.parent })` and return.
- Docs: RECIPE says native sub-agents come from the chosen machine through `machine-io.js`, and that the viewer is this computer's. README: one usage line.
- Run V2, V22, V23, V24.

### T9
Run by the session, see the plan row.

## Tests

- T1 `dg-prs/tests/machine-io.test.mjs` (imports `../mods/dg-prs/machine-io.js`):
  - `onOf(null)`, `onOf("")` and `onOf(undefined)` give `null`; `onOf("vps")` gives `"vps"`.
  - `fnv1a("")` is `"811c9dc5"`; `fnv1a("a")` is `"e40c292c"`; the output is always 8 hex chars.
  - `chunks("", 4)` gives `[""]`; `chunks("abcdefghij", 4)` gives `["abcd", "efgh", "ij"]`; `chunks("aaa😀b", 4)` has first piece `"aaa"` and joins back to the input.
  - `readOn`: the call is `exec("sh", ["-c", <script>, "sh", "x/y"], { on: "vps" })`; code 3 gives `null`, code 0 gives stdout, code 1 throws with stderr's first line.
  - `writeOn` with `"a".repeat(CHUNK + 1)` makes 3 calls: the first script contains `> "$f"`, the second `>>`, the third `mv -f`; all have `on: "vps"`, and the first two pass the same random id as their last argument. A nonzero code throws.
  - `stageOn`: when the `[ -s` call returns 0, there is one call and it returns `.cache/herdr-mods/forge-helper-<fnv1a(text)>.py`. When it returns 1, the calls are test, `rm -f`, write, `mv`, and the `rm` call's args are `[STAGE_DIR, stem, ext, stagedName(name, text)]`.
  - `pythonRunner(exec, read, null, "/x/forge-helper.py")` returns a runner that calls `exec("python3", ["/x/forge-helper.py", "sync"], { timeout: 1 })` and never calls `read`.
  - With `"vps"`, two runners made on the same `cache` stage once (`read` called once), and the runner calls `exec("sh", ["-c", PY, "sh", rel, "sync"], { timeout: 1, on: "vps" })`. A run answering code 2 with `can't open file` clears `cache.vps`. A rejected staging leaves no cache entry.
  - `tasksOn(exec, "vps", ["ls"])` calls `exec("sh", ["-c", TASKS, "sh", "ls"], { on: "vps" })`.
- T2 `dg-status-bar/tests/machine-env.test.js` (extend):
  - `forgeStale(null, "vps")` is false; `forgeStale({}, null)` is false (missing machine = this computer); `forgeStale({ machine: "" }, "vps")` is true; `forgeStale({ machine: "vps" }, "vps")` is false.
  - `forgeFailure("vps", "boom", { pollIntervalSec: 30 })` has `machine "vps"`, `helperError "boom"`, `pollIntervalSec 30`, empty `prs`. `forgeFailure(null, "", null)` has `machine ""`, `helperError "forge-helper failed"`, `pollIntervalSec 90`.
  - The existing cases and `segments.test.js` still pass.
- T3 `dg-prs/tests/space-match.test.mjs` (extend):
  - `forgeFor(null, "vps")` is `null`.
  - `forgeFor(s, null)` is `s`.
  - `forgeFor({ machine: "vps" }, "vps")` is the state and `forgeFor({ machine: "vps" }, "")` is `null`.
  - `forgeFor({}, "")` is the state (old state = this computer).
- T4 `dg-settings/tests/machine.test.mjs`:
  - `profilesOn({ "": { profiles: L } }, "vps", D)` equals `L` but is a new array of new objects; with `vps: { profiles: R }` it gives `R`; `vps: { profiles: [] }` falls back to `L`; `profilesOn({}, null, D)` gives `D`.
  - `machineLabel(null)` and `machineLabel("")` give `"This computer"`; `machineLabel("vps")` gives `"vps"`.
  - The existing `agent-models` and `segment-rows` tests still pass.
- T5 `dg-tasks/tests/machine.test.mjs` (extend):
  - `TASKS_REL` is `".config/herdr-app/data/tasks"`.
  - `tasksNote("vps", "herdr-tasks is not installed there")` contains `not installed on vps` and `./install.sh dg-tasks`. `tasksNote(null, "spawn ENOENT")` contains `herdr-tasks is not installed:`.
  - `tasksNote("vps", "the machine is unreachable")` starts with `Cannot reach vps`. `tasksNote(null, "other")` is `"other"`.
- T6 `dg-inbox/tests/machine.test.mjs` (update):
  - `forMachine(src, "vps")` now keeps `runs` (flipped from the previous plan) and keeps only notifs with `machine: "vps"`.
  - `forMachine(src, "")` keeps notifs with `machine ""` or no `machine`.
  - `forMachine(src, null)` returns all four unchanged.
  - `inbox.test.mjs` and `skills.test.mjs` still pass.
- T7 n/a: no pure module changes (the shell runners are covered by T1). `herdr-app check` and the three existing dg-skills test files (V19, V20) guard it.
- T8 `dg-agents/tests/machine.test.mjs` (extend):
  - `nativeOn({ t7: [r] }, "vps")` gives `{ "vps/t7": [r] }`.
  - `nativeOn(idx, "")`, `nativeOn(idx, null)` and `nativeOn(idx, undefined)` give `idx`; `nativeOn(null, null)` gives `{}`.

## Manual steps

Live, for the person (validated by build/tests only until done). They need a remote `vps` added with `hc machine add`, with python3 and herdr-mods' `./install.sh dg-tasks` run there.
1. This computer chosen: PRs, Settings, Tasks, Inbox, Skills and Agents look as before.
2. Pick `vps`: within one status-bar tick, PRs show loading, then `vps`'s PRs or "No forge accounts enabled for <profile> on vps". `~/.cache/herdr-mods/forge-helper-<hash>.py` exists on `vps` with the same bytes as the local file (`sha256sum` on both).
3. On `vps`, uninstall or rename python3: PRs show "Pull requests could not load on vps" with "python3 is not installed there".
4. Settings → GitHub & Bitbucket with `vps` chosen: the top line reads "Profiles and accounts of vps". Add a Bitbucket token, save, and `~/.config/herdr-forge.json` on `vps` changes while the local one does not.
5. Start a GitHub login there: the device code shows, and finishing in the browser lists the account (the gh detached-login risk). If it fails, `gh auth login` in a `vps` terminal works.
6. Tasks in a `vps` space: saved tasks and the scheduler list `vps`'s. Create a scheduled task, and `herdr-tasks ls` on `vps` shows it. Without herdr-tasks there, the note names `vps` and `./install.sh dg-tasks`.
7. Inbox with `vps` chosen: task runs of `vps` show, local runs do not, and PR alerts from the `vps` sync show.
8. Skills in a `vps` space: maintenance shows `vps`'s report when `skill_usage.py` exists there, and a plugin toggle changes `vps`'s Claude settings.
9. Agents with `vps` chosen: a Claude in a `vps` pane that starts a native sub-agent shows it under its parent (key prefix check), and a click focuses the parent.
10. Disconnect `vps` (stop ssh): PRs, Tasks and Settings show an error naming `vps`, and picking this computer restores everything.

## Todo

- [x] T1 machine-io helper, copies, tests, README section (V1, V2, V3)
- [x] T2 dg-status-bar PR sync on the chosen machine, docs (V2, V4, V5, V6)
- [x] T3 dg-prs machine state, detail, empty states, docs (V7, V8, V9, V25)
- [x] T4 dg-settings profiles, accounts, Tasks settings per machine, docs (V2, V10, V11, V12)
- [x] T5 dg-tasks store and scheduler on the machine, docs (V2, V13, V14, V15)
- [x] T6 dg-inbox runs, skills, PR alerts per machine, docs (V2, V16, V17, V18)
- [x] T7 dg-skills maintenance and toggles on the machine, docs (V2, V19, V20, V21)
- [x] T8 dg-agents native sub-agents from the chosen machine, docs (V2, V22, V23, V24)
- [ ] Live steps 1-10 (the person)

## As built

Planner: strong/high, 215304 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/18/3 (round 1, applied), 1/2/1 (round 2, fixed without a re-check). No task failed a check, so none was escalated.

Deviations, none changed a check:
- T6: the first version sent the local case through `sh -c` too, against "Local path unchanged"; the session sent it back and `loadSkills` now keeps the original `readlink`, `ls` and `readTextFile` calls when `on` is null. (A worker slip, not a failed check.)
- T7: `py(on, args, opts)` takes `on` first. `matchSkill(r, report, home())` still uses this computer's home, so the per-skill badge matching on a remote may not line up (check in live step 8).
- T5: the cron preview calls `tasksOn`/`exec` directly (it needs stdout even on a non-zero exit); the scheduler result inside `load()` is also dropped when `this.on` changed.
- T4: stale `loadAll`/`loadTasksSettings` results are dropped; a failed remote Tasks settings read shows its error in the tab; `--from-file` temp cleanup is an `rmTemp` helper (the local temp file is still not cleaned, as before).
- T2: the `render` machine check is an `else if` after the `forge.refreshReq` check.
- T1: README section placed immediately before `## Repository layout` (the plan's line numbers had drifted).
- The `plan-machine-selector` plan was archived by hand with its live steps unticked (`archive_plan.py` refused), and the plan file was moved into the worktree `../herdr-mods-machine-follow` (branch `feat/machine-follow`, base `main` at `0f663c1`).

## Baseline
```text
0f663c1b498222b879d4a6c0fcc36bb8ca25f294
?? docs/tasks/plan-machine-follow.md
```
