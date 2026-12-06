# Plan: a machine dropdown above the profile chips, everything follows it

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, V16, V17, V18, V19, V20, V21, V22, owns) on 2026-12-06; validated by checks only, NOT tested live.

## Scope

Repo `herdr-mods`, branch `feat/machine-selector` off `main`, worked in a new git worktree `../herdr-mods-machine-selector` (keeps the main checkout clean). A dropdown above the Personal|Work chips of `dg-spaces` picks the machine (this computer or one added with `hc machine add`). It shows only with 2+ choices. With it shown, spaces, profiles, agents, PRs, Inbox, Tasks and the status bar (except the media player) follow the chosen machine. Files, Changes, file view and Skills already follow the active space, which picking a machine selects (verified, no change).

- New: `dg-spaces/mods/dg-spaces/machines.js`, `dg-agents/mods/dg-agents/machine.js`, `dg-prs/mods/dg-prs/space-match.js`, `dg-status-bar/mods/dg-status-bar/machine-env.js`, and a test per mod: `dg-spaces/tests/machines.test.mjs`, `dg-agents/tests/machine.test.mjs`, `dg-prs/tests/space-match.test.mjs`, `dg-inbox/tests/machine.test.mjs`, `dg-tasks/tests/machine.test.mjs`, `dg-status-bar/tests/machine-env.test.js`.
- Changed, behaviour change: yes. (Line ranges are where to look: a site outside them that the spec names is in scope, and the owns check is by file.)
  - `dg-spaces/mods/dg-spaces/main.js`:1-11, 55-83, 121-131, 173-175, 310-351, 380-384, 470-476, 688-761, 794-875, 945-955, 1010-1020, 1055-1135, 1201-1245, 1285, 1337, 1359-1370, 1445-1618.
  - `dg-agents/mods/dg-agents/main.js`:5, 290-300, 370.
  - `dg-prs/mods/dg-prs/main.js`:39-47; `dg-prs/mods/dg-prs/detail-view.js`:1-10, 50-68, 280-290.
  - `dg-inbox/mods/dg-inbox/items.js`:56-64, 72-76 and the end of the file (new `forMachine` export); `dg-inbox/mods/dg-inbox/main.js`:428-437.
  - `dg-tasks/mods/dg-tasks/scope.js` (new export); `dg-tasks/mods/dg-tasks/main.js`:91-101, 178-190, 210-250, 285-295, 745-765, 1010-1011.
  - `dg-status-bar/mods/dg-status-bar/main.js`:14-15, 85-180, 237-279, 325-345, 515-530, 770-790.
- Docs, behaviour change: no. README.md and RECIPE.md of each of the six mods above (ranges in spec Task detail).
- Not touched (verified to follow the active space): `dg-changes`, `dg-files`, `dg-file-view`, `dg-skills`. Also not touched: `dg-settings`, `dg-tabs`, `dg-workspace-chrome`, `dg-status-bar/mods/dg-status-bar/media.js`.

Prerequisites: Base: `main` at `ba4d6e7` (`97038e1` plus the hibernate commit, which touches only dg-session-restore, dg-settings and docs, none of it owned here). `git status --short` (2026-12-06): every owned path is clean. The main checkout is on `main` with only `docs/tasks` changes. Tools: `bun` 1.3.11, `herdr-app`, `rg`. Before group 1 the session runs `git worktree add ../herdr-mods-machine-selector -b feat/machine-selector main` and confirms `git rev-parse --short main` is `ba4d6e7`; every worker then runs in that worktree. On 2026-12-06 (the owned files are identical at `97038e1` and `ba4d6e7`), `herdr-app check` passes for all six mods, and `bun test` passes for `dg-inbox/tests/inbox.test.mjs` (29), `dg-tasks/tests/scope.test.mjs` (2), `dg-status-bar/tests/segments.test.js` (12) and `dg-spaces/tests/` (12). Live steps 2-9 need a second computer with Herdr reachable over ssh. Open plans:
- `plan-orca-top5` (not started) owns `dg-spaces` and `dg-agents` main.js/README/RECIPE, `dg-inbox/mods/dg-inbox/{items,main}.js`, `dg-inbox/tests/inbox.test.mjs`, `dg-prs/mods/dg-prs/detail-view.js` and the dg-prs/dg-inbox docs. Whichever plan lands second rebases.
- `plan-session-restore` (implemented, not archived) names `dg-inbox/mods/dg-inbox/main.js` and `dg-status-bar/mods/dg-status-bar/segments/`.

## Diagrams

```mermaid
flowchart LR
  HC["hc machine ls --json + spaces()[].machine"] --> CH["machineChoices(): '' + remote names"]
  CH -->|"length > 1"| DD["Dropdown above chips"]
  CH -->|"length <= 1"| OLD["No dropdown: everything as today"]
  DD -->|pick| SEL["shared space-folders.machine<br/>'' = this computer, null = hidden"]
  DD -->|"select a space there"| ACT["active space"]
  SEL --> L1["dg-spaces list + chips, dg-agents, dg-inbox, status-bar stats/usage/agents"]
  ACT --> L2["Files, Changes, Skills, Tasks scripts, PR session repos, status-bar branch"]
  SP["dg-spaces publishes space-folders.branches<br/>{spaceId: {machine, key}}"] --> PR["dg-prs: PR -> space on the chosen machine"]
```

## Decisions

- Show rule: the choices are this computer (`""`), every non-temporary machine in `hc machine ls --json` and every `space.machine`. The dropdown renders only with 2+ choices, so one added machine already shows it. With fewer, every mod behaves as today because the key is `null`. (spec: Detection)
- New shared key `space-folders.machine`: `""` or a machine name while the dropdown shows, `null` otherwise. Every reader treats `null` as "no filter". (spec: Shared state)
- dg-spaces: the dropdown row, a list of only the chosen machine, a profile list per machine (inherited from this computer until edited), and follow-focus for the machine as well. (spec: Dropdown, Profiles, Follow focus)
- dg-spaces drops machine headers, `machines.folded`, a folder collecting a whole machine, and the `nested` indent at every listed site. It publishes `space-folders.branches`. (spec: Removed code, Branches)
- Picking a machine selects its last shown space, else its first. Files, Changes, file view, Skills and Tasks scripts follow through the active space and need no change. (spec: Follow by space)
- dg-agents, dg-inbox and the status-bar agent count keep only agents whose address prefix matches the key (`vps/t7`; no prefix means this computer). (spec: Agents, Inbox, Status bar)
- dg-prs: PR to space is keyed by machine and space through `space-folders.branches`, limited to the chosen machine. The profile list comes from the chosen machine. On a remote, the worktree button stays off. (spec: PRs)
- dg-inbox: a remote agent's profile is read from its own machine's file. Task runs show only for this computer. Desktop notifications stay global. (spec: Inbox)
- dg-tasks: scripts are detected on the active space's machine. Saved and scheduled tasks are local-only and hidden on a remote. Profile names come from the chosen machine. (spec: Tasks)
- dg-status-bar: system stats, usage and the agent count follow the key through one `on` threaded into `env`. The media player stays local, and the branch, PR and computer label already follow the active space. (spec: Status bar)

## Alternatives considered

- Keep machine headers, with a dropdown that only scrolls: rejected, because each machine would not get its own profiles and agents.
- Every panel reads `space-folders.machine` and ignores the active space: rejected. Files, Changes and Skills already resolve `on` from the active space, and two sources could disagree.
- Key PRs by `<machine>:<repo>::<branch>` inside `forge-helper.py`: rejected. PRs are the same on GitHub for every machine, and only the PR-to-space link depends on the machine.
- Run `herdr-tasks` on remotes: rejected. The scheduler is a local login service (`tools/tasks/src/service.ts:1`).

## Non-goals

- GitHub/Bitbucket accounts per machine, and dg-settings' profile editor, stay on this computer.
- No dropdown in the rail, and no "Add machine" entry (the dg-workspace-chrome footer has one).
- dg-tabs gets no change: it shows the active space's tabs.

## Risks

- A chosen machine with no space: the active space stays on the old machine, so Files, Changes, Skills and Tasks keep showing it. dg-spaces shows "New space there".
- `dg-files`/`main.js:67`, `dg-project-search` and `dg-file-picker` take `on` from the focused terminal's address prefix when no pane is focused, and from the active space otherwise: right after a pick the terminal source can still name the old machine until focus moves. V22 pins only the space source.
- Usage on a remote reads that machine's `~/.claude/.credentials.json` with `exec` and `{ on }` and calls the API from this computer. It shows the error state if the file is missing or not JSON.
- dg-tabs and the status bar look the active profile up in `forge.state.summaryByProfile`: a profile that exists only on a remote has no entry, so no PR summary shows for it (same cause as Open question 5).
- `main.js` of dg-spaces is 1,618 lines (`wc -l`, 2026-12-06), and no test renders it. V3, V7 and the live steps guard it.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 dg-spaces: dropdown, per-machine view and profiles, branches key, docs | high | mid | Create `dg-spaces/mods/dg-spaces/machines.js`; Create `dg-spaces/tests/machines.test.mjs`; Modify `dg-spaces/mods/dg-spaces/main.js`; Modify `dg-spaces/README.md`; Modify `dg-spaces/RECIPE.md` | – | 1 | V1, V3, V5, V6, V7, V8, V22 |
| T2 dg-agents: filter agents by the chosen machine, docs | low | cheap | Create `dg-agents/mods/dg-agents/machine.js`; Create `dg-agents/tests/machine.test.mjs`; Modify `dg-agents/mods/dg-agents/main.js`; Modify `dg-agents/README.md`; Modify `dg-agents/RECIPE.md` | – | 1 | V2, V4, V9 |
| T3 dg-prs: PR to space by machine and space, docs | medium | mid | Create `dg-prs/mods/dg-prs/space-match.js`; Create `dg-prs/tests/space-match.test.mjs`; Modify `dg-prs/mods/dg-prs/main.js`; Modify `dg-prs/mods/dg-prs/detail-view.js`; Modify `dg-prs/README.md`; Modify `dg-prs/RECIPE.md` | – | 1 | V10, V11, V12 |
| T4 dg-inbox: machine filter and remote profiles, docs | low | mid | Modify `dg-inbox/mods/dg-inbox/items.js`; Create `dg-inbox/tests/machine.test.mjs`; Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-inbox/README.md`; Modify `dg-inbox/RECIPE.md` | – | 1 | V13, V14, V15 |
| T5 dg-tasks: remote detection, local-only scheduler note, docs | medium | mid | Modify `dg-tasks/mods/dg-tasks/scope.js`; Create `dg-tasks/tests/machine.test.mjs`; Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md` | – | 1 | V16, V17, V18 |
| T6 dg-status-bar: stats, usage, agents follow the machine, docs | medium | mid | Create `dg-status-bar/mods/dg-status-bar/machine-env.js`; Create `dg-status-bar/tests/machine-env.test.js`; Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/README.md`; Modify `dg-status-bar/RECIPE.md` | – | 1 | V19, V20, V21 |
| T7 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-machine-selector.md`; Modify `docs/tasks/plan-machine-selector.spec.md` | T1, T2, T3, T4, T5, T6 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-machine-selector.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-spaces/tests/machines.test.mjs
V2: bun test dg-agents/tests/machine.test.mjs
V3: herdr-app check dg-spaces/mods/dg-spaces
V4: herdr-app check dg-agents/mods/dg-agents
V5: bun test dg-spaces/tests/
V6: rg -q 'from "./machines.js"' dg-spaces/mods/dg-spaces/main.js && rg -q 'showMachinePicker\(' dg-spaces/mods/dg-spaces/main.js && rg -q 'space-folders\.branches' dg-spaces/mods/dg-spaces/main.js
V7: ! rg -n 'machines\.folded|machineFolder|machineSection|guests|this\.folded|indent\([^)]*,|nested = false|nested, |r\.nested' dg-spaces/mods/dg-spaces/main.js
V8: rg -q 'space-folders\.machine' dg-spaces/README.md && rg -q 'space-folders\.branches' dg-spaces/RECIPE.md && rg -q 'machineNames' dg-spaces/RECIPE.md && ! rg -q 'machineMenu' dg-spaces/RECIPE.md
V9: rg -q 'from "./machine.js"' dg-agents/mods/dg-agents/main.js && rg -q 'space-folders\.machine' dg-agents/RECIPE.md
V10: bun test dg-prs/tests/space-match.test.mjs
V11: herdr-app check dg-prs/mods/dg-prs
V12: rg -q 'from "./space-match.js"' dg-prs/mods/dg-prs/detail-view.js && ! rg -q 'if \(s\.machine\) continue' dg-prs/mods/dg-prs/detail-view.js && rg -q 'space-folders\.branches' dg-prs/RECIPE.md
V13: bun test dg-inbox/tests/machine.test.mjs dg-inbox/tests/inbox.test.mjs
V14: herdr-app check dg-inbox/mods/dg-inbox
V15: rg -q 'space-folders\.machine' dg-inbox/mods/dg-inbox/main.js && rg -q 'space-folders\.machine' dg-inbox/RECIPE.md
V16: bun test dg-tasks/tests/machine.test.mjs dg-tasks/tests/scope.test.mjs
V17: herdr-app check dg-tasks/mods/dg-tasks
V18: rg -q 'on: space\?\.machine \?\? null' dg-tasks/mods/dg-tasks/main.js && rg -q 'on this computer only' dg-tasks/mods/dg-tasks/main.js && rg -q 'space-folders\.machine' dg-tasks/RECIPE.md
V19: bun test dg-status-bar/tests/machine-env.test.js dg-status-bar/tests/segments.test.js
V20: herdr-app check dg-status-bar/mods/dg-status-bar
V21: rg -q 'from "./machine-env.js"' dg-status-bar/mods/dg-status-bar/main.js && git diff --quiet 97038e1 -- dg-status-bar/mods/dg-status-bar/media.js && rg -q 'space-folders\.machine' dg-status-bar/RECIPE.md
V22: rg -q 'space\?\.machine \?\? null' dg-changes/mods/dg-changes/main.js && rg -q 'space\?\.machine \?\? null' dg-files/mods/dg-files/main.js && rg -q 'space\?\.machine \?\? null' dg-skills/mods/dg-skills/main.js && rg -q 'readTextFile\(fullPath, \{ on' dg-file-view/mods/dg-file-view/main.js
```

## Rollback

`git revert` the branch's commits (or delete the worktree and branch before merge). There is no data migration. A `profiles` key that a remote file gains is ignored by the old code. The local storage keys `space-folders.machine` and `space-folders.profileByMachine`, and the shared keys `space-folders.machine` (same name, different store), `space-folders.machinePick` and `space-folders.branches`, are then unused.

## Open questions

- Confirm the reading of "more than one machine": this computer counts, so one added machine shows the dropdown. Default: yes.
- When the chosen remote is not connected, block profile add, rename and delete there. Default: yes, blocked (spec: Profiles).
- Should GitHub/Bitbucket accounts be set per machine? Default: no, they stay keyed by profile id on this computer.
- Should desktop notifications for asks also follow the chosen machine? Default: no. An agent on another machine that needs you still notifies.
- When the active profile exists only on a remote machine, dg-prs has no PRs and no account for it (PRs and accounts come from this computer's scan). What should it show? Default: the empty state with the note "No account for this profile here (accounts are set on this computer)".

Spec: [plan-machine-selector.spec.md](plan-machine-selector.spec.md)
