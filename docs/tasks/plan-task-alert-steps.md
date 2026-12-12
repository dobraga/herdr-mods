# Plan: Alert and condition steps in Tasks workflows

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, owns) on 2026-12-12; validated by checks only, NOT tested live.

## Goal

Workflows gain an alert step (info or warn) shown when the run ends, and a condition step that checks an earlier step's exit code or output and runs its Yes or its No steps. Both are drawn and edited on the canvas; the skill explains them.

## Approach

Both steps run inside the engine and never fail. A branch is a Yes/No tag on steps placed right after their condition, so the step list stays flat; the canvas draws them in two lanes.

```mermaid
flowchart TD
  T[Trigger] --> S1[Command: backup]
  S1 --> C{If: s1 exit code is 0}
  C -- Yes --> A1[Info alert: Backup done]
  C -- No --> A2[Warning alert: Backup failed]
  A1 --> J[Command: clean up]
  A2 --> J
```

- **One alert kind with a level:** two kinds would repeat every rule for one word.
- **Alerts show at run end** (toast, Inbox row, card): mid-run alerts need the scheduler to write partial runs.
- **A condition compares one field of an earlier step:** readable on its card; a shell test is opaque.
- **Branches as tags on flat steps:** nested step lists would break retries, step ids and history.
- **One level only:** no condition inside a branch, no side-by-side steps in a branch.
- **Checking a failure needs "keep going" on the checked step:** a stopped run skips the condition.

## Steps

- T1 Engine and scheduler run alert and condition steps, with tests
- T2 Inbox shows a run's alerts on its row
- T3 The herdr-tasks skill describes the new steps
- T4 Tasks panel draws, edits and announces the new steps

## Tests

- V1 Engine tests pass; alerts, conditions, branches, retries covered.
- V2 Earlier plans' engine checks still pass.
- V3 Inbox tests pass; alert rows covered.
- V4 Earlier plans' Inbox checks still pass.
- V5 The skill names the new steps.
- V6 Canvas model tests pass; lanes and new cards covered.
- V7 Tasks mod passes Herdr's check; editor, icons, toasts wired.
- V8 Every earlier plan check that passed before still passes.
- Manual: run a branched workflow down both paths; see toasts and Inbox rows.
- Manual: add, switch and remove branch steps in the editor.
- Manual: Approve and retry a branched run; side panel; themes.

## Risks

- After Approve or a retry, the run lists only alerts that ran again.
- A remote machine with an old herdr-tasks runs both branches until updated.

## Open questions

- Gate: Conditions: one level of Yes/No branches, one column of steps each, testing one earlier step's field with is, is not, contains, does not contain, is empty, is not empty. Enough?
- Q1: Alert toasts under every notification setting except off? Default: yes.
- Q2: A warn puts the run's Inbox row under Review, not Needs you now? Default: yes.
- Q3: Refuse a saved task with an alert step as a step elsewhere? Default: yes.
- Q4: A "matches pattern" test? Default: no.
- Q5: The dotfiles skill file already has uncommitted edits; T3 adds to them uncommitted? Default: yes.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*` Herdr loads; Tasks / dg-tasks = the Tasks panel mod; Inbox / dg-inbox = the Inbox panel mod; herdr-tasks = the bun scheduler CLI and daemon in `tools/tasks` (`~/.local/bin/herdr-tasks` links to the checkout); workflow = a saved task `{kind: "workflow", steps, schedule}`; step = one entry of `steps`; layer = steps that run together (`levelsOf`); engine = `workflows.js`, pure, one copy in `tools/tasks/src` and a byte-identical copy in `dg-tasks/mods/dg-tasks` (`cmp`); run record = one folded `herdr-tasks history` entry; step record = one entry of a run record's `steps` (`{id, status, exit_code, tail, reason, message}`, `tools/tasks/src/exec.ts:170-173`); alert step = `{kind: "alert", level, message}`; condition step = `{kind: "condition", check: {step, field, op, value?}}`; branch = a step's `branch: {of: <condition id>, on: "yes"|"no"}`; branch step = a step with `branch`; region = the contiguous branch steps right after their condition; lane = the Yes or No column of a region on the canvas; pass slot = an empty canvas slot (`type: "pass"`) that keeps a shorter lane's line going; join step = the first step after a region; canvas = the node-graph view (`renderCanvas`, model in `graph.js`); editor = the Tasks mod in its own tab with `props().editor`; side panel = the editor's right column (`stepSide`); `announce` = the Tasks panel's run toasts (`dg-tasks/mods/dg-tasks/main.js:320-345`); `notify` = Herdr's toast call and also the Tasks setting `failures|late|all|off`; NEEDS YOU NOW / REVIEW / NEW FOR YOU = Inbox sections 0 / 1 / 2 (`dg-inbox/mods/dg-inbox/items.js:107-108`); tone = an Inbox row's colour key (`error`, `blocked`, `accent`, `done`); `runsAlone`, `checkHolds`, `describeCheck`, `OPS`, `FIELD_WORDS`, `needsValue`, `LEVELS` = new engine exports (T1); `branchEnd`, `dropBranch` = new `graph.js` helpers (T4); guard check = a V line here that runs other open plans' checks by id from their files (V2, V4, V8); set-word rule = `plan-workflow-canvas` checks 4, 5 and 17: no whole word "set"/"sets" after a quote or backtick in `main.js`, `graph.js`, `store.js`, `exec.ts`, `history.ts`, `tasks.ts`, `cli.ts`, nor in `dg-tasks/README.md` / `RECIPE.md`; dotfiles = the second repo `/home/dobraga/src/dotfiles` holding the herdr-tasks skill (`~/.claude/skills/herdr-tasks` links there); open plans named here = files `docs/tasks/plan-<stem>.md`: plan-workflow-canvas, plan-inbox-task-approvals, plan-inbox-task-reject, plan-machine-follow, plan-panel-style, plan-perf-resources, plan-powertools-learnings, plan-rail-git-tabs, plan-rail-style, plan-tasks-detail-look, plan-visual-polish-explorer-skills-inbox, plan-browser-via-main-pc, plan-spaces-picker.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/task-alert-steps` (already created from `main`; both at `cab07fc`). Also two files in dotfiles (T3). Re-read the cited ranges if those files changed since `cab07fc`.

Touched:
- `tools/tasks/src/workflows.js:11-15` (header), `:18-25` (`FIELDS`), `:30` (`textOf`), `:35-47` (`levelsOf`, new `runsAlone`, `LEVELS`, `OPS`, `FIELD_WORDS`, `needsValue`, `checkHolds`, `describeCheck` after it), `:119-122` (`insertionFor`), `:124-161` (`validateWorkflow`), `:171-259` (`runWorkflow`). Behaviour change: yes. `dg-tasks/mods/dg-tasks/workflows.js` becomes a copy of it. Behaviour change: yes.
- `tools/tasks/src/tasks.ts:9-29` (`Step` type). Behaviour change: no.
- `tools/tasks/src/exec.ts:5` (import), after `:80` (alert refusal), `:159` (hooks), `:171` (`level`). Behaviour change: yes.
- `tools/tasks/src/history.ts:34` (step type gains `level`). Behaviour change: no.
- `tools/tasks/test/workflows.test.ts` (import `:2`, new `describe` at the end), `tools/tasks/test/exec.test.ts` (new tests at the end). Behaviour change: no.
- `dg-inbox/mods/dg-inbox/items.js:146-147`. Behaviour change: yes. `dg-inbox/tests/inbox.test.mjs` (one test at the end), `dg-inbox/README.md:55` (line after), `dg-inbox/RECIPE.md:26`, `:40` (line after). Behaviour change: no.
- `/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md:3`, `:15`, `:48`, after `:55`; `/home/dobraga/src/dotfiles/skills/herdr-tasks/evals/triggers.jsonl` (one line at the end). Behaviour change: no (docs; the description is the skill trigger text).
- `dg-tasks/mods/dg-tasks/graph.js:5`, `:20-49`, `:56-65`, new helpers at the end. Behaviour change: yes. `dg-tasks/tests/graph.test.mjs:3` and new tests at the end. Behaviour change: no.
- `dg-tasks/mods/dg-tasks/main.js:18-19` (imports), `:320-345` (`announce`), `:541-562` (`stepEditor`), `:564-577` (`stepsOut`), `:612-619` (`addStep`), `:1059-1064` (`taskRow` step summary), `:1199-1206` (`nodeIcon`), `:1208-1221` (`canvasBand`), `:1223-1286` (`renderCanvas`), `:1288-1302` (`addMenu`), `:1405-1466` (`stepSide`). Behaviour change: yes. New `dg-tasks/mods/dg-tasks/info.svg`, `triangle-alert.svg`, `split.svg`.
- `dg-tasks/README.md:7`, `:46` (line after), `:52`; `dg-tasks/RECIPE.md:24`, `:31`, `:37` (line after). Behaviour change: no.

Not touched: `tools/tasks/src/cli.ts`, `daemon.ts`, `scheduler.ts` (they store whatever `executeTask` returns), `dg-inbox/mods/dg-inbox/main.js` (tone `blocked` and `accent` already have colours, `main.js:558`), `store.js`, any other open plan file.

Prerequisites: HEAD `cab07fc` (`git rev-parse --short HEAD`, 2026-12-12), `main` at the same commit, `git status --short` shows only the untracked plan file (so every owned path is clean); the three svg files do not exist. Dotfiles HEAD `d81d05d` (`master`); `git -C /home/dobraga/src/dotfiles status --short skills/herdr-tasks` shows ` M skills/herdr-tasks/SKILL.md` (23 insertions, 15 deletions, the uncommitted output of plan-workflow-canvas T5); `evals/triggers.jsonl` is clean. Tools: `bun`, `herdr-app`, `rg`, `cmp`, `awk`, `python3`. Baseline 2026-12-12 (explorer-5): `bun test tools/tasks/test` 171 pass, 0 fail, 15 files; `bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs` 27 pass, 5 files; `bun test dg-inbox/tests` 61 pass, 4 files; `herdr-app check dg-tasks/mods/dg-tasks` passes. Open plans whose checks name an owned path (planner, `awk` over each verify block, 2026-12-12), all run at HEAD: plan-inbox-task-approvals checks 1-7 pass (pins `message: s\.message` in `exec.ts`, `message\?: string` in `history.ts`, `runs = \[\], notifs = \[\] \}` in `items.js`, `cmp` of the engine copies); plan-inbox-task-reject checks 2-12 pass, check 1 fails at HEAD (its `run-inline\|reject\|seen` usage pin in `cli.ts`, not owned here); plan-machine-follow checks 2, 3 and 13-18 pass; plan-panel-style checks 1 and 4 pass, check 3 fails at HEAD; plan-perf-resources checks 3 and 7 pass; plan-powertools-learnings checks 1-3 pass (`KIND_ICON`, `segmented\(`); plan-rail-git-tabs (draft) checks 2 and 5 pass; plan-rail-style checks 1 and 4 pass; plan-tasks-detail-look checks 1-6 pass (RECIPE wording); plan-visual-polish-explorer-skills-inbox checks 11, 12 and 14-19 pass (`this\.segmented\("kind"`, `"Form view"`), check 13 fails at HEAD; plan-workflow-canvas checks 1-21 pass (test names, set-word rule, `cmp`, RECIPE wording), check 22 fails at HEAD (dotfiles skill lacks `run-inline`); plan-browser-via-main-pc check 5 and plan-spaces-picker check 2 fail at HEAD and pin nothing owned. None of these checks pins text this plan removes or counts or lists a mod's files (their svg pins are `test -f` of existing files; plan-panel-style's `for m in` loops run `cmp` of `look.js` and `herdr-app check` per mod; its check 3 fails at HEAD on other mods' code, not on files), so no open plan needs repinning; `docs/tasks/lessons.md` has no repin rule (`grep -i 'file set\|repin'`, empty). Open plans whose owns name an owned path (planner, Task Table rows, 2026-12-12): plan-workflow-canvas, plan-inbox-task-approvals, plan-inbox-task-reject, plan-machine-follow, plan-perf-resources, plan-powertools-learnings, plan-tasks-detail-look, plan-visual-polish-explorer-skills-inbox, plan-panel-style (all checks pass: their work is in HEAD), plan-spaces-picker (draft, `dg-inbox/RECIPE.md`), plan-orca-top5 (legacy draft, dg-inbox `items.js`, tests, README, RECIPE) and plan-exec-limit (draft, names `main.js` lines as a follow-up only); for the drafts, whichever runs second rebases; V2, V4 and V8 run the 72 that pass at HEAD (the V8 loop exits 0 at HEAD, planner, 2026-12-12, 30 s).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Engine and scheduler: alert and condition steps, branches, refusal of nested alerts, tests | high | mid | Modify `tools/tasks/src/workflows.js`; Modify `dg-tasks/mods/dg-tasks/workflows.js`; Modify `tools/tasks/src/tasks.ts`; Modify `tools/tasks/src/exec.ts`; Modify `tools/tasks/src/history.ts`; Modify `tools/tasks/test/workflows.test.ts`; Modify `tools/tasks/test/exec.test.ts` | - | 1 | V1, V2 |
| T2 Inbox: a run's alert steps on its row, warn under REVIEW, test and docs | medium | cheap | Modify `dg-inbox/mods/dg-inbox/items.js`; Modify `dg-inbox/tests/inbox.test.mjs`; Modify `dg-inbox/README.md`; Modify `dg-inbox/RECIPE.md` | - | 1 | V3, V4 |
| T3 Skill docs: alert, condition and branch in the herdr-tasks skill | low | cheap | Modify `/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md`; Modify `/home/dobraga/src/dotfiles/skills/herdr-tasks/evals/triggers.jsonl` | - | 1 | V5 |
| T4 Tasks mod: canvas lanes and new cards, editor fields and menu, toasts, icons, docs | high | strong | Modify `dg-tasks/mods/dg-tasks/graph.js`; Modify `dg-tasks/tests/graph.test.mjs`; Modify `dg-tasks/mods/dg-tasks/main.js`; Create `dg-tasks/mods/dg-tasks/info.svg`; Create `dg-tasks/mods/dg-tasks/triangle-alert.svg`; Create `dg-tasks/mods/dg-tasks/split.svg`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md` | T1, T2 | 2 | V6, V7, V8 |
| T5 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-task-alert-steps.md` | T1, T2, T3, T4 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-task-alert-steps.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

T4 depends on T2 only because V8 runs the Inbox checks too.

## Checks

```verify
V1: bun test tools/tasks/test && cmp tools/tasks/src/workflows.js dg-tasks/mods/dg-tasks/workflows.js && rg -q 'test\("an alert step records its level and its message' tools/tasks/test/workflows.test.ts && rg -q 'test\("a condition step runs the yes branch and skips the no branch' tools/tasks/test/workflows.test.ts && rg -q 'test\("a condition step runs the no branch; the step after the branches still sees a success' tools/tasks/test/workflows.test.ts && rg -q 'test\("condition checks compare one field of an earlier step' tools/tasks/test/workflows.test.ts && rg -q 'test\("alert, condition and branch problems are found before saving' tools/tasks/test/workflows.test.ts && rg -q 'test\("a condition step and a branch step run on their own' tools/tasks/test/workflows.test.ts && rg -q 'test\("retry inside a branch keeps the condition answer' tools/tasks/test/workflows.test.ts && rg -q 'test\("alert and condition steps reach the run record' tools/tasks/test/exec.test.ts && rg -q 'test\("a saved task with an alert step cannot be used as a step' tools/tasks/test/exec.test.ts && rg -q 'export function checkHolds' tools/tasks/src/workflows.js && rg -q 'export function describeCheck' tools/tasks/src/workflows.js && rg -q 'export const runsAlone' tools/tasks/src/workflows.js && rg -q 'level: s\.level' tools/tasks/src/exec.ts && rg -q 'which has an alert step' tools/tasks/src/exec.ts && rg -q 'level\?: "info" \| "warn"' tools/tasks/src/history.ts && rg -q '"alert" \| "condition"' tools/tasks/src/tasks.ts
V2: for s in plan-inbox-task-approvals:1 plan-inbox-task-reject:2 plan-inbox-task-reject:3 plan-workflow-canvas:1 plan-workflow-canvas:3 plan-workflow-canvas:5 plan-workflow-canvas:6 plan-workflow-canvas:7 plan-workflow-canvas:8 plan-workflow-canvas:9 plan-workflow-canvas:10; do p=${s%%:*}; f=docs/tasks/$p.md; [ -f "$f" ] || f=$(ls docs/tasks/archive/*-${p#plan-}.md 2>/dev/null | tail -n 1); c=$(awk '/^[`][`][`]verify/{on=1;next} on&&/^[`][`][`]/{on=0} on' "$f" | grep -m1 "^V${s#*:}: " | cut -d' ' -f2-); [ -n "$c" ] && bash -c "$c" >/dev/null 2>&1 </dev/null || { echo "FAIL $s"; exit 1; }; done
V3: bun test dg-inbox/tests && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && rg -q 'test\("items: a run with alert steps shows them on its row; warn goes to REVIEW' dg-inbox/tests/inbox.test.mjs && rg -q 'kind: alerts\.length \? \(warn \? "WARN" : "INFO"\) : "TASK"' dg-inbox/mods/dg-inbox/items.js && rg -q 'runs = \[\], notifs = \[\] \}' dg-inbox/mods/dg-inbox/items.js && rg -q 'alert steps' dg-inbox/README.md && rg -q 'Task alerts' dg-inbox/RECIPE.md && rg -q 'warn alert step to REVIEW' dg-inbox/RECIPE.md
V4: for s in plan-inbox-task-approvals:3 plan-inbox-task-approvals:4 plan-inbox-task-approvals:5 plan-inbox-task-approvals:6 plan-inbox-task-approvals:7 plan-inbox-task-reject:7 plan-inbox-task-reject:8 plan-inbox-task-reject:9 plan-inbox-task-reject:10 plan-inbox-task-reject:11 plan-inbox-task-reject:12 plan-machine-follow:16 plan-machine-follow:17 plan-machine-follow:18 plan-perf-resources:3 plan-rail-git-tabs:2 plan-rail-style:1 plan-rail-style:4 plan-visual-polish-explorer-skills-inbox:11 plan-visual-polish-explorer-skills-inbox:12 plan-visual-polish-explorer-skills-inbox:14; do p=${s%%:*}; f=docs/tasks/$p.md; [ -f "$f" ] || f=$(ls docs/tasks/archive/*-${p#plan-}.md 2>/dev/null | tail -n 1); c=$(awk '/^[`][`][`]verify/{on=1;next} on&&/^[`][`][`]/{on=0} on' "$f" | grep -m1 "^V${s#*:}: " | cut -d' ' -f2-); [ -n "$c" ] && bash -c "$c" >/dev/null 2>&1 </dev/null || { echo "FAIL $s"; exit 1; }; done
V5: S=/home/dobraga/src/dotfiles/skills/herdr-tasks; rg -q 'approval, alert and condition steps' $S/SKILL.md && rg -q '^\| workflow \|.*approval, alert, condition' $S/SKILL.md && rg -q '`alert` \(`level`' $S/SKILL.md && rg -q '`condition` \(`check`' $S/SKILL.md && rg -q '"branch"' $S/SKILL.md && rg -q 'branch not taken' $S/SKILL.md && rg -q 'alert step cannot be used' $S/SKILL.md && rg -q 'warning alert' $S/evals/triggers.jsonl && python3 -I -c 'import json,sys; [json.loads(l) for l in open(sys.argv[1]) if l.strip()]' $S/evals/triggers.jsonl
V6: bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs && rg -q 'test\("canvas: a condition draws its yes and no lanes; a short lane passes through' dg-tasks/tests/graph.test.mjs && rg -q 'test\("canvas: edges fan out of a condition, run in lanes and fan into the next row' dg-tasks/tests/graph.test.mjs && rg -q 'test\("canvas: insert points skip the branch rows' dg-tasks/tests/graph.test.mjs && rg -q 'test\("nodes: an alert card shows its level and the message of the last run' dg-tasks/tests/graph.test.mjs && rg -q 'test\("editing: removing a condition frees its branch steps; branch steps never run alongside' dg-tasks/tests/graph.test.mjs && rg -q 'export function branchEnd' dg-tasks/mods/dg-tasks/graph.js && rg -q 'export function dropBranch' dg-tasks/mods/dg-tasks/graph.js && ! rg -q 'gpui' dg-tasks/mods/dg-tasks/graph.js
V7: herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && test -f dg-tasks/mods/dg-tasks/info.svg && test -f dg-tasks/mods/dg-tasks/triangle-alert.svg && test -f dg-tasks/mods/dg-tasks/split.svg && rg -q 'mods/dg-tasks/info\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'mods/dg-tasks/triangle-alert\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'mods/dg-tasks/split\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '"add-alert-info"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '"add-alert-warn"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '"add-condition"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'model\.edges\[k - 1\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'model\.rows\[k' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'n\.type === "pass"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'n\.type === "condition"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'dropBranch\(f\.steps' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'branchEnd' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '\["condition", "If"\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '\["alert", "Alert"\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 's\.level === "warn" \? "warning" : "info"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.segmented\("kind"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'f\.steps\.splice\(i, 1\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '\*\*Alerts and conditions:\*\*' dg-tasks/README.md && rg -q '\*\*Alerts and conditions:\*\*' dg-tasks/RECIPE.md && rg -q 'Info alert, Warning alert, Condition' dg-tasks/RECIPE.md
V8: for s in plan-inbox-task-approvals:1 plan-inbox-task-approvals:2 plan-inbox-task-approvals:3 plan-inbox-task-approvals:4 plan-inbox-task-approvals:5 plan-inbox-task-approvals:6 plan-inbox-task-approvals:7 plan-inbox-task-reject:2 plan-inbox-task-reject:3 plan-inbox-task-reject:4 plan-inbox-task-reject:5 plan-inbox-task-reject:6 plan-inbox-task-reject:7 plan-inbox-task-reject:8 plan-inbox-task-reject:9 plan-inbox-task-reject:10 plan-inbox-task-reject:11 plan-inbox-task-reject:12 plan-machine-follow:2 plan-machine-follow:3 plan-machine-follow:13 plan-machine-follow:14 plan-machine-follow:15 plan-machine-follow:16 plan-machine-follow:17 plan-machine-follow:18 plan-panel-style:1 plan-panel-style:4 plan-perf-resources:3 plan-perf-resources:7 plan-powertools-learnings:1 plan-powertools-learnings:2 plan-powertools-learnings:3 plan-rail-git-tabs:2 plan-rail-git-tabs:5 plan-rail-style:1 plan-rail-style:4 plan-tasks-detail-look:1 plan-tasks-detail-look:2 plan-tasks-detail-look:3 plan-tasks-detail-look:4 plan-tasks-detail-look:5 plan-tasks-detail-look:6 plan-visual-polish-explorer-skills-inbox:11 plan-visual-polish-explorer-skills-inbox:12 plan-visual-polish-explorer-skills-inbox:14 plan-visual-polish-explorer-skills-inbox:15 plan-visual-polish-explorer-skills-inbox:16 plan-visual-polish-explorer-skills-inbox:17 plan-visual-polish-explorer-skills-inbox:18 plan-visual-polish-explorer-skills-inbox:19 plan-workflow-canvas:1 plan-workflow-canvas:2 plan-workflow-canvas:3 plan-workflow-canvas:4 plan-workflow-canvas:5 plan-workflow-canvas:6 plan-workflow-canvas:7 plan-workflow-canvas:8 plan-workflow-canvas:9 plan-workflow-canvas:10 plan-workflow-canvas:11 plan-workflow-canvas:12 plan-workflow-canvas:13 plan-workflow-canvas:14 plan-workflow-canvas:15 plan-workflow-canvas:16 plan-workflow-canvas:17 plan-workflow-canvas:18 plan-workflow-canvas:19 plan-workflow-canvas:20 plan-workflow-canvas:21; do p=${s%%:*}; f=docs/tasks/$p.md; [ -f "$f" ] || f=$(ls docs/tasks/archive/*-${p#plan-}.md 2>/dev/null | tail -n 1); c=$(awk '/^[`][`][`]verify/{on=1;next} on&&/^[`][`][`]/{on=0} on' "$f" | grep -m1 "^V${s#*:}: " | cut -d' ' -f2-); [ -n "$c" ] && bash -c "$c" >/dev/null 2>&1 </dev/null || { echo "FAIL $s"; exit 1; }; done
```

The session runs checks with `bash -c` from the repo root. V2, V4 and V8 are guard checks: each reads the named check line from the other plan's verify block (or from its `docs/tasks/archive/YYYY-MM-<stem>.md` copy once archived) and runs it, and prints `FAIL <plan>:<id>` on the first failure. V2 lists the checks that name `tools/tasks`, V4 those that name only `dg-inbox`, V8 all 72 that pass at HEAD (Scope, Prerequisites). V1, V2 pass only after T1, V3, V4 after T2, V5 after T3, V6 to V8 after T4. V7 names the six files of the split `main.js` (merge of `origin/main` 7d55cb8, which moved its code into `list.js`, `detail.js`, `editor.js`, `polling.js` and `common.js`).

## Decisions (full)

- **D1 One kind `alert` with `level: "info" | "warn"`** (missing level = info). Stored `{id, kind: "alert", level, message, when?, parallel?, branch?}`; no `onFailure` (it cannot fail). Two kinds (`info`, `warn`) were rejected: every list of kinds, the editor, the canvas and the docs would carry both for one word of difference, and a level switch on one card is simpler to edit.
- **D2 An alert runs inside the engine, like an approval step** (`runWorkflow`, no `execStep`, `tools/tasks/src/workflows.js:222-231` is the model). Its `message` gets `{{steps.<id>.<field>}}` filled in with `render` (text, never a shell; validation checks the references as for a prompt, via `textOf`). It is `done` with result `{response: <message>, exit_code: 0, failed: false}` and its step record carries `level` and the filled-in `message` (`exec.ts:171` already copies `message`; T1 adds `level`). It never stops or fails the run. `FIELDS.alert = ["response"]`.
- **D3 Where an alert shows (all at run end or when the run stops to wait):** (a) history: the step record (`level`, `message`, `tail`); (b) the alert card on the canvas shows the last run's message; (c) the Tasks panel raises one toast per alert record (`level: "info"` or `"warning"`) for every new run record it announces, unless the `notify` setting is `off` (Q1); (d) the Inbox keeps one row per run: kind `INFO` or `WARN` instead of `TASK`, the messages joined into its body, a warn moves a finished run from NEW FOR YOU to REVIEW with tone `blocked` (the warning-PR convention, `items.js:131`), a failed or missed run stays in NEEDS YOU NOW (Q2). Nothing in dg-inbox keys on kind `TASK` (planner, `grep -rn '"TASK"\|kind ===' dg-inbox/mods dg-inbox/tests`: only `items.js:147` sets it; `kindIcon` and filters use `group`), and `autoSeenItems` (`items.js:179`) still auto-sees section-2 rows, so an info row behaves like a finished run while a warn row (section 1) waits to be seen; (e) the run's Markdown document gets a section for each alert and condition (D10). History is written only when a run ends or waits (`cli.ts:103`, `scheduler.ts:80`), so nothing shows mid-run (R1). The kept records of a resumed run (Approve, retry) carry no `level`, so an alert is not announced twice and the final run record lists only alerts that ran again (R2).
- **D4 One kind `condition` with `check: {step, field, op, value?}`.** `step` = the id of a step in an earlier layer; `field` one of that step's `FIELDS` (any field for a `task` step, whose kind is known only at run time, as references do today, `workflows.js:157`); `op` one of `OPS`: `equals` (is), `not_equals` (is not), `contains`, `not_contains` (does not contain), `empty` (is empty), `not_empty` (is not empty); `value` only for the first four. `checkHolds` compares trimmed text (`String(v).trim()`; `exit_code` 0 reads `"0"`, `failed` reads `"true"`/`"false"`; a step that did not run reads `""`). Result `{response: "yes" | "no", exit_code: 0, failed: false}`, `FIELDS.condition = ["response"]`; it runs inside the engine and never fails. `describeCheck` gives the card text, e.g. `s1 exit code is "0"`. A regex op was left out (Q4). A failing step stops the run unless its IF THIS STEP FAILS is "keep going", so a condition on a step's exit code reaches its No branch only when that step keeps going; the run still ends failed. A skipped checked step reads "", so "exit code is 0" answers No.
- **D5 Branches are a tag on flat steps:** `branch: {of: <condition id>, on: "yes" | "no"}`. Rules (validation): the condition is a `condition` step above; every step between the condition and a branch step is a branch step of the same condition (a region; yes and no steps in any order); the first step without that branch is the join. At run time a branch step whose condition answered the other way is `skipped` with reason `branch not taken`; one whose condition has no result (skipped or not reached) is skipped with `condition did not run`. For `when`, the "previous layer" is the nearest earlier layer that is not only `branch not taken` records, so a join step with `prev_ok` (the existing `when` value: run only if every step of the previous layer succeeded) sees the path that ran. On a resumed run (`hooks.from` (the step index a retried run starts from; `seed` holds the results by step id kept from the earlier run)), a kept branch step with no result whose condition's kept answer differs is recorded `branch not taken` again, so the same rule holds on retry.
- **D6 `runsAlone(step)` = approval, condition or any branch step.** `levelsOf` never joins such a step to the layer above, nor a step to a layer whose last step runs alone; `normalizeParallel` clears `parallel` on them; validation explains it (`a condition step runs on its own.`, `a step in a branch runs on its own.`; the approval text stays). So each region row on the canvas holds one yes and one no step.
- **D7 One level only, and no alerts through nesting.** A condition step cannot carry `branch` (`a condition cannot sit inside a branch.`). A `task` step that references a workflow with an alert step is refused when that step runs (one level deep, as the approval check), like approval steps (`exec.ts:80`): a nested workflow's step records never reach history, so its alerts would vanish (Q3). A nested workflow may hold conditions.
- **D8 Canvas model:** `canvasModel` returns `{layers, edges, rows}`. `layers` as today, except that a condition's region becomes rows of two slots `[yes[k] or pass slot, no[k] or pass slot]` (Yes left, No right; first row labelled `Yes` / `No`). `edges[k]` = the `[i, j]` pairs between row k and k + 1: lanes between two region rows, every pair when exactly one of the two is a region row (out of the condition, into the join), else `edgesBetween` (unchanged). `rows[k] = {end, side, branch}`: `end` = the step index after row k where the band "+" below it inserts (null inside a region and under a condition that has one), `side` = whether the row may get a step alongside (no `runsAlone` step), `branch` = region row. `main.js` draws edges from `model.edges` and places "+" from `model.rows`; it no longer computes them.
- **D9 Editor:** the add menu gains `Info alert`, `Warning alert` and `Condition` (not alongside, not in a branch); the condition card in the editor holds `+ Yes` and `+ No` pills that open the same menu to add a step at the end of that lane (`branchEnd`); a new condition checks the step above it by default (`exit_code` is `0`). Side panel: KIND segmented gains `Alert` and `If`; alert: LEVEL pills and MESSAGE with "Pass:" chips (templates); condition: CHECK STEP, FIELD and TEST dropdowns and a VALUE input; branch step: BRANCH pills (Yes / No). RUN pills and IF THIS STEP FAILS are hidden where they do not apply. Removing a condition, or changing its kind, clears `branch` on its branch steps (`dropBranch`), so they become plain steps. Picking a CHECK STEP sets FIELD to the first of that step's fields (an alert or condition has only response). The up and down buttons may move a step out of its region; validation shows the problem.
- **D10 The run's Markdown document** gets a section for each alert (input: the message as written, output: as filled in) and condition (input: `describeCheck`, output: yes/no), through the `onEnd` hook, which `runWorkflow` now also calls for these two kinds (`exec.ts:144-159` fills `docSteps` only in `execStep` today).
- **D11 Storage:** no schema version change; new optional step fields (`level`, `check`, `branch`) in `tasks.json`, and `level` on step records in `history.jsonl`. Older readers ignore them.

## Alternatives considered

- Two kinds `info` and `warn`: D1.
- An alert as an option of other steps ("on failure, warn"): needs no new card but cannot say anything after a success, and the condition plus an alert step covers "on failure".
- Desktop notifications from the daemon (`notify-send`): the scheduler has no notification code (explorer-1) and it would add an OS dependency; Herdr's toasts and the Inbox already reach the person.
- One Inbox row per alert: new keys, new seen handling (`markSeen` marks by run, `dg-inbox/mods/dg-inbox/main.js:481-488`) for the same information the run row can carry.
- Alerts mid-run (append a partial history line on each alert): changes `cli.ts`, the daemon and how readers fold runs; not asked.
- A condition as a shell command (exit 0 = yes): opaque on the card; a command step followed by a condition on its `exit_code` does the same.
- Nested step lists (`yes: [...]`, `no: [...]`): breaks `--from <step>` by index, flat step ids, `levelsOf`, the step records and the editor's flat list.
- New `when` values (`if_yes`, `if_no`) that look at the previous layer: a branch could hold only one step.
- A general graph layout with edges that skip rows: a large change to `renderCanvas` for a case the two lanes cover.

## Non-goals

- Conditions inside a branch, side-by-side steps in a branch, loops or jumps, else-if (a second condition after the join does it).
- An alert level that fails or stops the run; mid-run alerts; daemon notifications.
- Changes to `cli.ts`, the daemon, `dg-inbox/mods/dg-inbox/main.js`, or any other open plan.
- Fixing the checks that already fail at HEAD (plan-inbox-task-reject check 1, plan-panel-style check 3, plan-visual-polish-explorer-skills-inbox check 13, plan-workflow-canvas check 22).

## Risks

- R1 Alerts appear only when the run ends or waits [ACK]: Manual 2 shows when.
- R2 After Approve or a retry, the final run record lists only alerts from steps that ran again (kept records have no `level`); the earlier waiting record raised its toasts already [ACK]: Manual 4. Alerts that ran before an approval step reach only the toast, not the Inbox row.
- R3 A saved task with an alert step cannot be a step of another workflow (D7).
- R4 A remote machine whose herdr-tasks predates T1 runs an alert or condition step as an empty command (`textOf` gives `""`, `exec.ts:156`) and runs both branches. herdr-tasks there must be updated with the mods [ACK]: Manual 5.
- R5 The KIND segmented has six choices in a 340 px side panel (`dg-tasks/RECIPE.md:24`) and may be tight [UNVERIFIED]: Manual 5 looks at it; if it overflows, the labels stay and the session reports it.
- R6 New strings must follow the set-word rule (V8 runs plan-workflow-canvas checks 4, 5 and 17).
- R7 Editing in two tabs: unchanged from today.

## Rollback

Revert the branch's commits; dotfiles: `git -C /home/dobraga/src/dotfiles diff skills/herdr-tasks` and undo the T3 lines by hand (the file holds other uncommitted changes). Workflows saved with alert or condition steps then fail validation on Save ("unknown kind") and an older herdr-tasks runs them as empty commands (R4): remove those steps first.

## Context

- `tools/tasks/src/workflows.js:11-25` header and `FIELDS`; `:30` `textOf`; `:39-47` `levelsOf`; `:112-122` `availableVars`, `insertionFor`; `:125-161` `validateWorkflow` (kinds `:136`, empty text `:138`, parallel `:142-145`, references `:152-158`); `:164-169` `render`; `:186-259` `runWorkflow` (kept layers `:197-208`, `before` `:209`, skip gates `:214-221`, approval `:222-232`, run and `onEnd` `:235-250`).
- `tools/tasks/src/tasks.ts:9-29` `Step`.
- `tools/tasks/src/exec.ts:62` `is`; `:70-92` `resolveSteps` (approval refusal `:80`); `:144-159` `docSteps` and `runWorkflow` call; `:170-176` step records and results.
- `tools/tasks/src/history.ts:34` step record type.
- `tools/tasks/test/workflows.test.ts:2` imports; `:5-6` `cmd`, `prompt`; `:75` `fake`; `:202-249` approval tests. `tools/tasks/test/exec.test.ts:6-7` imports; `:21` `prompt` task helper; `:230` "a waiting workflow resumes with approve"; `:249` "a nested workflow with an approval step is refused".
- `dg-inbox/mods/dg-inbox/items.js:107-108` sections; `:131` PR tones; `:135-148` task runs; `:169` `needsYouCount`. `dg-inbox/mods/dg-inbox/main.js:558` `toneColor`. `dg-inbox/tests/inbox.test.mjs:337-338` `waiting`, `apItems`.
- `dg-tasks/mods/dg-tasks/graph.js:5` import; `:14-18` `edgesBetween`; `:21-37` `node`, `stepNode`; `:44-49` `canvasModel`; `:60-65` `normalizeParallel`; `:74-85` `insertAt`, `layerEnd`.
- `dg-tasks/mods/dg-tasks/main.js:18-19` imports; `:72-73` `WHEN`, `ON_FAIL`; `:76-77` `WC`, `KIND_ICON`; `:86-93` `painter`, `edgePath`; `:320-345` `announce`; `:541-562` `stepEditor`; `:564-577` `stepsOut`; `:585-589` `stepKind`; `:612-619` `addStep`; `:802` `pills(id, options, value, t, pick)`; `:829` `segmented(id, options, value, pick)`; `:884` `dropdown(id, options, value, f, t, pick)`; `:1199-1206` `nodeIcon`; `:1208-1221` `canvasBand`; `:1223-1286` `renderCanvas` (card `:1233-1255`, `plus` `:1257-1262`, rows `:1265-1279`); `:1288-1302` `addMenu`; `:1320-1326` `editorBits`; `:1405-1466` `stepSide`.
- `dg-tasks/mods/dg-tasks/user-check.svg` (lucide icon file format to copy).
- `/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md:3` description, `:15` workflow row, `:48-55` Workflows bullets; `evals/triggers.jsonl:1` line format.
- Consultants: none (strong planner, `planner.md` May ask). Explorers 1-6 answered; facts above were re-read by the planner where a Decision rests on them.

## Task detail

### T1 Engine and scheduler

`tools/tasks/src/workflows.js` (then `cp tools/tasks/src/workflows.js dg-tasks/mods/dg-tasks/workflows.js`; never edit the copy by hand):
1. Header `:11-15`: list the kinds `"alert" | "condition"`, the fields `level?: "info" | "warn"`, `check?: { step, field, op, value? }`, `branch?: { of, on: "yes" | "no" }`, and the results `alert -> { response (the message, results filled in), exit_code, failed }`, `condition -> { response: "yes" | "no", exit_code, failed }`.
2. `FIELDS`: add `alert: ["response"]` and `condition: ["response"]`, each with a one-line comment.
3. `textOf`: `(s.kind === "prompt" ? s.prompt : s.kind === "task" ? s.input : s.kind === "alert" ? s.message : s.kind === "condition" ? "" : s.command) ?? ""`.
4. Before `levelsOf`, add:
   ```js
   /** A step that never runs side by side: an approval, a condition, or a step of a condition's branch. */
   export const runsAlone = (s) => s?.kind === "approval" || s?.kind === "condition" || Boolean(s?.branch);
   ```
   and in `levelsOf` use `const joins = i > 0 && s?.parallel === true && !runsAlone(s) && !runsAlone(steps[i - 1]);`; its comment names approval, condition and branch steps.
5. After `levelsOf`, add:
   ```js
   export const LEVELS = ["info", "warn"];
   // What a condition can test, with the words the canvas and the editor show.
   export const OPS = [["equals", "is"], ["not_equals", "is not"], ["contains", "contains"], ["not_contains", "does not contain"], ["empty", "is empty"], ["not_empty", "is not empty"]];
   export const FIELD_WORDS = { exit_code: "exit code", stdout: "output", stderr: "errors", response: "answer", failed: "failed" };
   /** Whether a test compares with a value (is empty / is not empty do not). */
   export const needsValue = (op) => op !== "empty" && op !== "not_empty";

   /** Whether a condition's check holds for the recorded results; values are compared as trimmed text, a step that did not run reads as "". */
   export function checkHolds(check, results) {
     const v = results[check?.step]?.[check?.field];
     const have = v === undefined || v === null ? "" : String(v).trim();
     const want = String(check?.value ?? "").trim();
     switch (check?.op) {
       case "equals": return have === want;
       case "not_equals": return have !== want;
       case "contains": return have.includes(want);
       case "not_contains": return !have.includes(want);
       case "empty": return have === "";
       case "not_empty": return have !== "";
       default: return false;
     }
   }

   /** A check in words for the condition card, e.g. `s1 exit code is "0"`. */
   export function describeCheck(check) {
     if (!check?.step) return "Pick a step to check";
     const op = OPS.find(([k]) => k === check.op)?.[1] ?? String(check.op ?? "?");
     return `${check.step} ${FIELD_WORDS[check.field] ?? check.field} ${op}${needsValue(check.op) ? ` ${JSON.stringify(String(check.value ?? ""))}` : ""}`;
   }
   ```
6. `insertionFor`: a template for `targetKind === "prompt" || targetKind === "alert"`, else the environment variable.
7. `validateWorkflow`, inside the `forEach`:
   - `:136` kinds list adds `"alert", "condition"`.
   - `:138` becomes: skip when kind is `task`, `workflow`, `approval` or `condition`; message `${s.kind === "prompt" ? "the prompt" : s.kind === "alert" ? "the message" : "the command"} is empty.`
   - After it: `if (s.kind === "alert" && !LEVELS.includes(s.level ?? "info")) problems.push(`${at}: unknown alert level "${s.level}".`);`
   - Condition:
     ```js
     if (s.kind === "condition") {
       const c = s.check ?? {};
       const j = c.step ? steps.findIndex((x) => x.id === c.step) : -1;
       if (!c.step) problems.push(`${at}: the condition has no step to check.`);
       else if (j === -1) problems.push(`${at}: the condition checks "${c.step}", a step that does not exist.`);
       else if (layerOf(j) >= layerOf(i)) problems.push(`${at}: the condition can only check a step of an earlier layer.`);
       else if (FIELDS[steps[j].kind] && !FIELDS[steps[j].kind].includes(c.field)) problems.push(`${at}: a ${steps[j].kind} step has no "${c.field}" (it has ${FIELDS[steps[j].kind].join(", ")}).`);
       if (!OPS.some(([k]) => k === c.op)) problems.push(`${at}: unknown test "${c.op}".`);
       if (s.branch) problems.push(`${at}: a condition cannot sit inside a branch.`);
     }
     ```
   - Branch:
     ```js
     if (s.branch) {
       const c = steps.findIndex((x) => x.id === s.branch.of);
       if (c === -1 || c >= i || steps[c].kind !== "condition") problems.push(`${at}: its branch belongs to "${s.branch.of}", which is not a condition step above it.`);
       else if (steps.slice(c + 1, i).some((x) => x.branch?.of !== s.branch.of)) problems.push(`${at}: a branch step must come right after its condition or another step of the same condition.`);
       if (s.branch.on !== "yes" && s.branch.on !== "no") problems.push(`${at}: a branch is "yes" or "no", not "${s.branch.on}".`);
     }
     ```
   - Parallel block `:142-145`: keep the approval message, then add `else if (s.kind === "condition" || steps[i - 1].kind === "condition") problems.push(`${at}: a condition step runs on its own.`);` and `else if (s.branch || steps[i - 1].branch) problems.push(`${at}: a step in a branch runs on its own.`);`.
   - Place the new blocks before the command-reference block (`:147-151`, which `return`s).
8. `runWorkflow`:
   - Kept layers (`:199-207`): compute `const notTaken = !kept && step.branch && results[step.branch.of] && results[step.branch.of].response !== step.branch.on;` and record `{ id: step.id, status: "skipped", reason: "branch not taken", kept: true }` in that case, else the record as today.
   - Replace `:209` with:
     ```js
     // For `when`, the previous layer is the nearest earlier one that is not only steps of a branch that was not taken.
     let back = li - 1;
     while (back >= 0 && layers[back].every((i) => records[i]?.reason === "branch not taken")) back--;
     const before = back >= 0 ? layers[back].map((i) => records[i]) : [];
     ```
   - After the `waiting` line (`:215`):
     ```js
     if (step.branch) {
       const c = results[step.branch.of];
       if (!c) { records[i] = { id: step.id, status: "skipped", reason: "condition did not run" }; continue; }
       if (c.response !== step.branch.on) { records[i] = { id: step.id, status: "skipped", reason: "branch not taken" }; continue; }
     }
     ```
   - After the `when` block, before the approval block:
     ```js
     if (step.kind === "condition") {
       const result = { response: checkHolds(step.check, snapshot) ? "yes" : "no", exit_code: 0, failed: false };
       results[step.id] = result;
       records[i] = { id: step.id, status: "done", result };
       hooks.onEnd?.(step, i, records[i]);
       continue;
     }
     if (step.kind === "alert") {
       const message = render(step.message, snapshot).trim();
       const result = { response: message, exit_code: 0, failed: false };
       results[step.id] = result;
       records[i] = { id: step.id, status: "done", result, level: step.level === "warn" ? "warn" : "info", message };
       hooks.onEnd?.(step, i, records[i]);
       continue;
     }
     ```
   - The doc comment above `runWorkflow` gains bullets for condition, alert, branch skips and the `when` look-back.

`tools/tasks/src/tasks.ts:13`: `kind: "command" | "prompt" | "task" | "workflow" | "approval" | "alert" | "condition";`, and add `level?: "info" | "warn";`, `check?: { step: string; field: string; op: string; value?: string };`, `branch?: { of: string; on: "yes" | "no" };` with one-line comments; the `message` comment says it is also an alert's text.

`tools/tasks/src/exec.ts`:
1. `:5` import adds `describeCheck`.
2. After `:80`: `if ((t.steps ?? []).some((x) => is(x, "alert"))) return `step ${st.id} uses "${t.name}", which has an alert step; alerts work only in the workflow you run`;`
3. `:159` hooks object adds:
   ```ts
   // Alert and condition steps run inside the engine (no execStep); they still get a section in the run document.
   onEnd: (step: Step, i: number, rec: any) => {
     if (is(step, "alert") || is(step, "condition")) docSteps[i] = { step, input: is(step, "alert") ? String(step.message ?? "") : describeCheck(step.check), output: String(rec.result?.response ?? ""), status: rec.status };
   },
   ```
4. `:171`: `id: s.id, status: s.status, exit_code: s.result?.exit_code, reason: s.reason, message: s.message, level: s.level,`

`tools/tasks/src/history.ts:34`: add `level?: "info" | "warn"` to the step type (keep `message?: string`).

Tests: Tests (T1). Keep every test name and string the other plans pin (V2). No new quoted string may hold the whole word "set" or "sets". Run V1, V2 last.

### T2 Inbox

1. `dg-inbox/mods/dg-inbox/items.js:146-147` become:
   ```js
      const bad = r.status === "failed" || r.status === "missed";
      // Alert steps the run passed (`level` info or warn): their messages join the row; a warn moves a finished run to REVIEW.
      const alerts = (r.steps ?? []).filter((x) => x.level && x.status === "done");
      const warn = alerts.some((x) => x.level === "warn");
      out.push({ key: `task-${r.run_id}`, group: "tasks", section: bad ? 0 : warn ? 1 : 2, kind: alerts.length ? (warn ? "WARN" : "INFO") : "TASK", tone: bad ? "error" : warn ? "blocked" : alerts.length ? "accent" : "done", title: `${r.name ?? r.task} ${r.status}`, body: [r.error || r.reason, ...alerts.map((x) => x.message)].filter(Boolean).join(" · "), time: toMs(r.at), read: Boolean(r.seen), profiles: folderProfiles(r.task), data: { runId: r.run_id, task: r.task, status: r.status, outputFile: r.output_file } });
   ```
2. `dg-inbox/tests/inbox.test.mjs`, at the end: the test in Tests (T2).
3. `dg-inbox/README.md`, after `:55`: `- A finished task run whose workflow passed alert steps shows their messages on its row, tagged INFO or WARN; a warn alert puts the row under Review.`
4. `dg-inbox/RECIPE.md:26`: `done agents and warning PR alerts to REVIEW` becomes `done agents, warning PR alerts and task runs with a warn alert step to REVIEW`.
5. `dg-inbox/RECIPE.md`, after `:40`: `- **Task alerts**: a task run whose \`steps\` hold alert records (\`level\` "info" or "warn", status done) stays one row (\`task-<run id>\`): kind INFO or WARN instead of TASK, body the error or reason then each alert message, joined by " · "; a warn alert moves a finished run to REVIEW (tone blocked), an info alert keeps it in NEW FOR YOU (tone accent), a failed or missed run stays in NEEDS YOU NOW. Seen and Dismiss work as for any task row.`

Run V3, V4 last.

### T3 Skill docs (dotfiles)

Edit in place; do not commit, do not touch other lines (the file holds uncommitted changes from plan-workflow-canvas).
1. `SKILL.md:3`: `saved workflows (command, prompt, saved task and approval steps)` becomes `saved workflows (command, prompt, saved task, approval, alert and condition steps)`.
2. `:15`: `steps: command, prompt, saved task, approval;` becomes `steps: command, prompt, saved task, approval, alert, condition;`.
3. `:48`: after `` `approval` (`{id, kind: "approval", message?, when?}`) `` insert `` , `alert` (`level`: `info` | `warn`, `message`), `condition` (`check`: `{step, field, op, value?}`) ``.
4. After `:55`, add three bullets:
   - `` - Alert: `{id, kind: "alert", level: "info"|"warn", message}`. The message may use `{{steps.<id>.<field>}}` (text, never a shell). It never fails; the run goes on. When the run ends (or waits), the Tasks panel raises one toast per alert (unless notifications are `off`), the run's Inbox row shows the messages tagged INFO or WARN (warn: under Review), and history keeps `level` and `message` on the step record. A saved task with an alert step cannot be used as a step of another workflow. ``
   - `` - Condition: `{id, kind: "condition", check: {step, field, op, value?}}` compares one field (`exit_code`, `stdout`, `stderr`, `response`, `failed`) of a step in an earlier layer, `op` `equals` | `not_equals` | `contains` | `not_contains` | `empty` | `not_empty`, as trimmed text (a step that did not run reads as empty). Its `response` is `yes` or `no`. A failing step stops the run unless its IF THIS STEP FAILS is "keep going", so a condition on a step's exit code reaches its No branch only when that step keeps going; the run still ends failed. ``
   - `` - Branches: a step with `"branch": {"of": "<condition id>", "on": "yes"|"no"}` runs only when that condition answered `on`, else it is skipped ("branch not taken"). Branch steps come right after their condition (yes and no in any order); the first step without that branch joins both paths, and its `when` looks at the path that ran. No condition inside a branch; approval, condition and branch steps never run side by side. ``
5. `evals/triggers.jsonl`, new last line: `{"prompt": "add a step to my Herdr workflow that raises a warning alert when the backup output contains ERROR", "should_trigger": true}`

Run V5 last.

### T4 Tasks mod

`dg-tasks/mods/dg-tasks/graph.js`:
1. Import `levelsOf, soleStep, textOf, runsAlone, describeCheck` from `./workflows.js`.
2. `stepNode(step, ctx, extra = {})`: merge `extra` into the node; add before the prompt line:
   ```js
   if (step.kind === "alert") return base("alert", step.level === "warn" ? "Warning" : "Info", rec?.message ?? step.message ?? "", step.level === "warn" ? "alert-warn" : "alert-info");
   if (step.kind === "condition") return base("condition", "If", describeCheck(step.check), "condition");
   ```
3. `canvasModel` returns `{ layers, edges, rows }` (D8):
   ```js
   export function canvasModel({ task, lastRun, running, taskById, scheduleText }) {
     const steps = task.steps ?? [];
     const ctx = { lastRun, running, taskById };
     const layers = [[node("trigger", "trigger", null, "Trigger", task.schedule ? `${scheduleText(task)}${task.paused ? " · paused" : ""}` : "Run by hand", "trigger", running ? "running" : null)]];
     const rows = [{ end: 0, side: false, branch: false }];
     const levels = levelsOf(steps);
     for (let L = 0; L < levels.length; L++) {
       const layer = levels[L];
       const head = steps[layer[0]];
       if (layer.length === 1 && head?.kind === "condition") {
         const ci = layer[0];
         const end = branchEnd(steps, ci);
         layers.push([stepNode(head, ctx, { branchEnd: end })]);
         rows.push({ end: end === ci + 1 ? ci + 1 : null, side: false, branch: false });
         const region = steps.slice(ci + 1, end);
         const yes = region.filter((s) => s.branch.on === "yes"), no = region.filter((s) => s.branch.on === "no");
         const n = Math.max(yes.length, no.length);
         for (let k = 0; k < n; k++) {
           const slot = (list, on) => {
             const label = k === 0 ? (on === "yes" ? "Yes" : "No") : null;
             return list[k] ? stepNode(list[k], ctx, { lane: on, label }) : node(`pass-${head.id}-${on}-${k}`, "pass", null, "", "", null, null, { lane: on, label });
           };
           layers.push([slot(yes, "yes"), slot(no, "no")]);
           rows.push({ end: k === n - 1 ? end : null, side: false, branch: true });
         }
         L += end - ci - 1; // each branch step is a layer of its own (runsAlone)
         continue;
       }
       layers.push(layer.map((i) => stepNode(steps[i], ctx)));
       rows.push({ end: layer[layer.length - 1] + 1, side: !layer.some((i) => runsAlone(steps[i])), branch: false });
     }
     const edges = layers.slice(1).map((b, k) => {
       const a = layers[k];
       if (rows[k].branch && rows[k + 1].branch) return edgesBetween(2, 2);
       if (rows[k].branch || rows[k + 1].branch) return a.flatMap((_x, i) => b.map((_y, j) => [i, j]));
       return edgesBetween(a.length, b.length);
     });
     return { layers, edges, rows };
   }
   ```
   Update its doc comment.
4. `normalizeParallel`: `if (s.parallel && (i === 0 || runsAlone(s) || runsAlone(steps[i - 1]))) s.parallel = false;`; its comment names condition and branch steps.
5. New helpers at the end:
   ```js
   /** The index right after the branch steps of the condition at index `ci` (where "+ Yes" and "+ No" add a step). */
   export function branchEnd(steps, ci) {
     let j = ci + 1;
     while (j < steps.length && steps[j]?.branch?.of === steps[ci]?.id) j++;
     return j;
   }

   /** Call when condition `id` goes away: its branch steps become plain steps. Changes the steps in place and returns them. */
   export function dropBranch(steps, id) {
     for (const s of steps) if (s.branch?.of === id) s.branch = null;
     return steps;
   }
   ```

`dg-tasks/mods/dg-tasks/main.js`:
1. Imports: from `./workflows.js` add `runsAlone, OPS, FIELD_WORDS, needsValue`; from `./graph.js` add `branchEnd, dropBranch` and drop `edgesBetween` if nothing uses it after step 4.
2. `announce`, after the `taskVisible` line and before the `waiting` line:
   ```js
   // Each alert step the run passed raises its own toast, unless notifications are off.
   if (mode !== "off") for (const s of r.steps ?? []) if (s.level && s.status === "done") notify({ title: `${r.name ?? r.task}: ${s.level === "warn" ? "warning" : "info"}`, body: String(s.message ?? "").slice(0, 160), level: s.level === "warn" ? "warning" : "info" });
   ```
   Add the alert toasts to the comment above `announce`.
3. `stepEditor`: kinds list adds `"alert", "condition"`; new fields `level: st.level === "warn" ? "warn" : "info"`, `check: { step: st.check?.step ?? null, field: st.check?.field ?? "exit_code", op: st.check?.op ?? "equals", value: notify_(InputState.new({ placeholder: "a value, e.g. 0", value: st.check?.value ?? "0" })) }`, `branch: st.branch ? { of: st.branch.of, on: st.branch.on } : null`; the `message` placeholder is `"What to say, e.g. Backup failed: {{steps.s1.stderr}}"` for an alert, else `"Continue?"`.
4. `canvasBand(pairs, a, b, t)`: draws `pairs` instead of `edgesBetween(a, b)`; the fallback is unchanged.
5. `stepsOut`: `common` adds `...(e.branch ? { branch: { of: e.branch.of, on: e.branch.on } } : {})` and keeps `onFailure` only when the kind is not `approval`, `alert` or `condition`; add `if (e.kind === "alert") return { ...common, kind: "alert", level: e.level, message: e.message.value().trim() };` and `if (e.kind === "condition") return { ...common, kind: "condition", check: { step: e.check.step, field: e.check.field, op: e.check.op, ...(needsValue(e.check.op) ? { value: e.check.value.value().trim() } : {}) } };`.
6. `addStep`: after `stepEditor`, `if (at.branch) e.branch = { ...at.branch };` and `if (e.kind === "condition" && !e.check.step) e.check.step = f.steps[at.index - 1]?.id ?? null;`.
7. `taskRow` step summary (`:1064`): an alert step reads `Info` or `Warning`, a condition step `If` (before the `prompt` / `$` fallback).
   `nodeIcon`: `alert-info` -> `mods/dg-tasks/info.svg` in `t.accent`; `alert-warn` -> `mods/dg-tasks/triangle-alert.svg` in `t.ansi3`; `condition` -> `mods/dg-tasks/split.svg` in `t.muted`.
8. `renderCanvas`:
   - Band before row k: `this.canvasBand(model.edges[k - 1], model.layers[k - 1].length, layer.length, t)`; its "+" only when `model.rows[k - 1].end !== null`, with index `model.rows[k - 1].end` (replaces `layerEnd(steps, k - 2)`).
   - Side "+": `ed && model.rows[k].side && layer.length < 3`, index `model.rows[k].end` (replaces the approval test and `layerEnd(steps, k - 1)`).
   - `card(n)`: when `n.type === "pass"`, return an empty `div().flex_1().min_w(0).self_stretch().relative()` holding a dashed vertical line at 50% (`border_l(1).border_dashed().border_color(t.dim)`, full height) and, when `n.label`, the label as dim 11 px text; no click. Any node with `n.label` shows it as a 10 px semibold line above its title (`Yes` in `t.ansi2`, `No` in `t.ansi1`).
   - When `n.type === "condition"` and `ed`: a row of two pills (`h(22)`, `rounded(7)`, `text_size(11)`, `bg(t.raised)`), `+ Yes` id `add-branch-${n.stepId}-yes` and `+ No` id `add-branch-${n.stepId}-no`, with `on_mouse_down` stopping propagation; a click toggles `ed.f.menu = { key, index: n.branchEnd, parallel: false, branch: { of: n.stepId, on } }`. After that row, render `this.addMenu(ed.f, t)` when `ed.f.menu?.key` starts with `add-branch-${n.stepId}-` for a node of the row.
9. `addMenu`: after the Approval entry, add `entry("add-alert-info", ico("mods/dg-tasks/info.svg"), "Info alert", "shows a message", (cx) => this.addStep(f, { kind: "alert", level: "info", message: "" }, cx))` and `entry("add-alert-warn", ico("mods/dg-tasks/triangle-alert.svg"), "Warning alert", "flags the run", (cx) => this.addStep(f, { kind: "alert", level: "warn", message: "" }, cx))`, then, when `!at?.parallel && !at?.branch`, `entry("add-condition", ico("mods/dg-tasks/split.svg"), "Condition", "yes or no branches", (cx) => this.addStep(f, { kind: "condition" }, cx))`. Update its comment.
10. `stepSide`:
    - KIND segmented options: `[["command", "Command"], ["prompt", "Prompt"], ["task", "Saved task"], ["approval", "Approval"], ["alert", "Alert"], ["condition", "If"]]`; its pick: `const was = e.kind; e.kind = v; if (was === "condition" && v !== "condition") dropBranch(f.steps, e.id); if (v === "condition") e.branch = null; normalizeParallel(f.steps); cx.notify();`.
    - After KIND, when `e.branch`: `label("BRANCH")` and `this.pills(`br-${e.id}`, [["yes", "Yes"], ["no", "No"]], e.branch.on, t, (v, cx) => { e.branch.on = v; cx.notify(); })`.
    - Before the final `else` (approval): `else if (e.kind === "alert")`: `label("LEVEL")`, `this.pills(`lv-${e.id}`, [["info", "Info"], ["warn", "Warning"]], e.level, t, ...)`, `label("MESSAGE")`, `input(e.message)`, and the dim line `Shown when the run ends: a toast, the run's Inbox row and this card. It never stops the workflow.`; `else if (e.kind === "condition")`: `const earlier = availableVars(this.stepsOut(f).map((x, j) => ({ ...x, kind: this.stepKind(f.steps[j]) ?? "command" })), i);`, `const picked = earlier.find((v) => v.id === e.check.step);`, then `label("CHECK STEP")` + `this.dropdown(`ck-${e.id}`, [["", "Pick a step…"], ...earlier.map((v) => [v.id, `${v.id} · ${v.kind}`])], e.check.step ?? "", f, t, (v, cx) => { e.check.step = v || null; cx.notify(); })`, `label("FIELD")` + `this.dropdown(`cf-${e.id}`, (picked?.fields ?? Object.keys(FIELD_WORDS)).map((k) => [k, FIELD_WORDS[k] ?? k]), e.check.field, f, t, ...)`, `label("TEST")` + `this.dropdown(`co-${e.id}`, OPS, e.check.op, f, t, ...)`, `label("VALUE")` + `input(e.check.value)` only when `needsValue(e.check.op)`, and the dim line `Yes when the test holds: the steps under Yes run and the steps under No are skipped. Add them with + Yes and + No on its card.`
    - Chips target: `e.kind === "alert" ? ["alert", e.message]` added before the existing choices.
    - RUN pills condition: `i > 0 && !runsAlone(e) && !runsAlone(f.steps[i - 1])`.
    - IF THIS STEP FAILS only when `!["approval", "alert", "condition"].includes(e.kind)`.
    - Remove button: before `keepLayer`, `if (e.kind === "condition") dropBranch(f.steps, e.id);` (keep `f.steps.splice(i, 1)` as written).

Icons (lucide, same header as `user-check.svg`: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">`, one line, then `</svg>`):
- `info.svg`: `<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>`
- `triangle-alert.svg`: `<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>`
- `split.svg`: `<path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3"/><path d="m15 9 6-6"/>`

Docs (no whole word "set"/"sets"):
- `dg-tasks/README.md:7`: `(shell commands, agent prompts, other saved tasks, approvals)` becomes `(shell commands, agent prompts, other saved tasks, approvals, alerts and conditions)`.
- After `:46`: `- **Alerts and conditions:** an alert step shows a message at level info or warn when the run ends (a toast, the run's Inbox row and its card). A condition step checks an earlier step's exit code or output and runs either its Yes steps or its No steps, drawn as two lanes under its card.`
- `:52`: `a run waiting for approval always does.` becomes `a run waiting for approval always does, and each alert step a run passed raises one unless the setting is \`off\`.`
- `dg-tasks/RECIPE.md:24`: the menu list `Command, Prompt, Saved task, Approval (not alongside), then each detected script` becomes `Command, Prompt, Saved task, Approval (not alongside), Info alert, Warning alert, Condition (not alongside, not in a branch), then each detected script`; `and no approval (adds a step alongside)` becomes `and no approval, condition or branch step (adds a step alongside)`; `a KIND segmented (Command, Prompt, Saved task, Approval)` becomes `a KIND segmented (Command, Prompt, Saved task, Approval, Alert, If)`; `or a MESSAGE input.` becomes `or a MESSAGE input (approval); or LEVEL pills (Info / Warning) and a MESSAGE input (alert); or CHECK STEP, FIELD and TEST dropdowns and a VALUE input (condition); a branch step also has BRANCH pills (Yes / No).`; `(not for approval)` becomes `(not for approval, alert or condition)`. Keep `Form view` and every other phrase.
- `:31`: append ` Each alert step of a run raises an info or warning toast unless \`notify\` is \`off\`.`
- After `:37`: `- **Alerts and conditions:** an \`alert\` step (\`{id, kind: "alert", level: "info"|"warn", message}\`) runs inside the engine: \`message\` gets \`{{steps.<id>.<field>}}\` filled in (text, never a shell), the step is done and never fails, and its step record keeps \`level\` and the filled-in \`message\`. When the run ends or waits, the panel raises one toast per alert, the run's Inbox row shows the messages, and the alert card shows the last run's message. A saved task with an alert step cannot be a step of another workflow. A \`condition\` step (\`{id, kind: "condition", check: {step, field, op, value?}}\`) compares one field of a step of an earlier layer (\`op\`: equals, not_equals, contains, not_contains, empty, not_empty; trimmed text; a step that did not run reads as empty) and answers \`yes\` or \`no\`. Steps with \`branch: {of, on: "yes"|"no"}\` come right after their condition and run only on that answer, else they are skipped ("branch not taken"); the first step without that branch joins both paths and its \`when\` looks at the path that ran. No condition inside a branch; approval, condition and branch steps never run side by side (\`runsAlone\`). The canvas draws a condition as an If card, then its branch steps in two lanes (Yes left, No right; a shorter lane is a dashed pass-through), then the join (\`canvasModel\` returns \`edges\` and \`rows\`). In the editor the If card has + Yes and + No; removing a condition, or changing its kind, frees its branch steps (\`dropBranch\`).`

Tests: Tests (T4). Run V6, V7, V8 last.

## Tests

- T1, `tools/tasks/test/workflows.test.ts`, new `describe("alert and condition steps")` (import `checkHolds`, `describeCheck`, `runsAlone`; helpers `alert = (message, extra = {}) => ({ kind: "alert", level: "info", message, ...extra })`, `cond = (check, extra = {}) => ({ kind: "condition", check, ...extra })`):
  - "an alert step records its level and its message, with results filled in": `[cmd "echo hi" s1, alert "said {{steps.s1.stdout}}" a1 level warn]`, fake exec; a1 record `{status: "done", level: "warn", message: "said hi"}`, `result.response` "said hi"; `execStep` never called for a1; run `done`. Edge: a missing level records `info`.
  - "a condition step runs the yes branch and skips the no branch": s1 exit 0; c1 `{step: "s1", field: "exit_code", op: "equals", value: "0"}`; y1 `branch {of: "c1", on: "yes"}`, n1 `on: "no"`; c1 result `yes`, y1 done, n1 skipped `branch not taken`; run done.
  - "a condition step runs the no branch; the step after the branches still sees a success": order `s1, c1, n1 (no), y1 (yes), j (when prev_ok)` with s1 stdout "" and c1 `not_empty` -> `no`; n1 done, y1 skipped `branch not taken`, j done (look-back past y1). Edge: c1 skipped by its own `when` -> y1 and n1 `condition did not run`, j with `prev_ok` skipped.
  - "condition checks compare one field of an earlier step": a table over all six ops with `checkHolds` (trimmed text, `exit_code` 0 equals "0", missing result reads empty, unknown op false); `describeCheck({step: "s1", field: "exit_code", op: "equals", value: "0"})` is `s1 exit code is "0"`, `op: "empty"` has no value, no step gives `Pick a step to check`.
  - "alert, condition and branch problems are found before saving": empty alert message (`the message is empty`), unknown level, condition with no step, unknown step, a step of the same layer, a field the step does not have, unknown test, a branch whose `of` is not a condition above, a branch step after a plain step (not contiguous), `on: "maybe"`, a condition with a branch; a valid branched workflow gives `[]`; a `{{steps.a1.response}}` reference in a prompt to an alert is valid.
  - "a condition step and a branch step run on their own": `levelsOf` keeps `parallel: true` on a condition, after a condition and on branch steps out of the layer above; `runsAlone` true for approval, condition, branch; validation names `a condition step runs on its own.` and `a step in a branch runs on its own.`.
  - "retry inside a branch keeps the condition answer": a run with `from` at y2 (second yes step) and `seed` holding s1, c1 (`yes`), y1; n1 is recorded `branch not taken` (kept), y2 runs, the join with `prev_ok` runs.
  - The existing 171 tests stay green.
- T1, `tools/tasks/test/exec.test.ts`:
  - "alert and condition steps reach the run record": a workflow `s1` command `echo ok`, `c1` `{step: "s1", field: "stdout", op: "contains", value: "ok"}`, `a1` warn alert `found {{steps.s1.stdout}}` on yes, `a2` info alert on no; `executeTask` gives status done, step record a1 `{status: "done", level: "warn", message: "found ok"}`, a2 skipped `branch not taken`, c1 tail `yes`; `output` holds a section for c1 and a1.
  - "a saved task with an alert step cannot be used as a step" (edge): `resolveSteps` (or `executeTask` with `ctx.tasks`) on a workflow whose `task` step references a two-step workflow with an alert fails with `which has an alert step`; one with a condition and no alert resolves.
- T2, `dg-inbox/tests/inbox.test.mjs`, "items: a run with alert steps shows them on its row; warn goes to REVIEW": runs `done` with steps `[{s1 done}, {a1 done level warn message "Disk 91% full"}]` -> item `task-<id>` section 1, kind `WARN`, tone `blocked`, body `Disk 91% full`; a `done` run with one info alert -> section 2, kind `INFO`, tone `accent`; a `failed` run with error `step s1 failed` and a warn alert -> section 0, tone `error`, kind `WARN`, body `step s1 failed · <message>`; a skipped alert record (status skipped) is not listed (edge); `needsYouCount` counts only the failed run (edge). The existing 61 tests stay green.
- T3: n/a: docs only; V5 checks the text and that the eval file parses.
- T4, `dg-tasks/tests/graph.test.mjs` (import `branchEnd`, `dropBranch`):
  - "canvas: a condition draws its yes and no lanes; a short lane passes through": steps `s1, c1, y1 (yes), y2 (yes), n1 (no), j`; layer keys `[["trigger"], ["s1"], ["c1"], ["y1", "n1"], ["y2", "pass-c1-no-1"], ["j"]]`; the first region row has labels `Yes`/`No`, the second none; the pass slot has type `pass`, lane `no`; c1 has type `condition`, title `If`, text `s1 exit code is "0"`, `branchEnd` 5. Edge: a condition with no branch steps draws no region row.
  - "canvas: edges fan out of a condition, run in lanes and fan into the next row": for the workflow above `edges` are `[[0,0]]`, `[[0,0]]`, `[[0,0],[0,1]]`, `[[0,0],[1,1]]`, `[[0,0],[1,0]]`; a plain workflow's `edges` equal `edgesBetween` of each pair.
  - "canvas: insert points skip the branch rows": `rows.map((r) => r.end)` is `[0, 1, null, null, 5, 6]`, `side` false for the condition and region rows; for a plain workflow `end` equals `layerEnd`.
  - "nodes: an alert card shows its level and the message of the last run": an info alert's node (type `alert`, title `Info`, icon `alert-info`, text the template) and, with a last run whose record has `message: "said hi"`, text `said hi`; a warn alert has title `Warning`, icon `alert-warn`; a not-taken branch step shows status `skipped`, reason `branch not taken`.
  - "editing: removing a condition frees its branch steps; branch steps never run alongside": `dropBranch` clears `branch` of c1's steps only and leaves another condition's; `branchEnd(steps, 1)` is 5 for the workflow above and `ci + 1` for a condition with no branch steps (edge); `normalizeParallel` clears `parallel` on a branch step, a condition and the step after a condition.
  - The existing 27 tests stay green. `main.js`: no unit test reaches its rendering: `herdr-app check` (V7) and Manual 1-5.

## Manual steps

Validated by build/tests only, NOT tested live. After `./install.sh dg-tasks dg-inbox` on the branch and a Herdr restart (herdr-tasks is a link to the checkout):
1. New workflow: command `ls /nonexistent` (if it fails: keep going), condition `s1 exit code is 0`, `+ Yes` an info alert `Listing worked`, `+ No` a warning alert `Listing failed: {{steps.s1.stderr}}`, then a command `echo done`. The canvas shows the If card, two lanes labelled Yes and No and lines joining into `echo done`. Save, run: the No lane's alert is done, the Yes lane's skipped "branch not taken", `echo done` ran.
2. After the run: a warning toast "<name>: warning" with the stderr text; the Inbox shows the row tagged WARN under Review; the run document has sections for the condition and the alert. Change s1 to `ls /` and run: an info toast, the row tagged INFO under New for you.
3. Editor: switch a branch step from Yes to No; add a second Yes step (the shorter lane shows a dashed pass-through); remove the condition (its steps become plain steps, no problems); a branch step moved above its condition shows a problem on its card.
4. Put an approval step after the join; run; Approve: the run goes on, no second alert toast. Retry from a branch step: the condition's answer is kept.
5. A remote machine with an updated herdr-tasks runs the workflow the same way. The KIND segmented fits the side panel; check cards and lanes in dark and light themes.

## Todo

- [x] T1 Engine: alert, condition, branches, look-back, retry; scheduler records and run document; nested alert refusal; tests (V1, V2)
- [x] T2 Inbox row for alerts, test, docs (V3, V4)
- [x] T3 Skill docs and eval line (V5)
- [x] T4 Canvas model, lanes and new cards (V6)
- [x] T4 Editor, menu, side panel, toasts, icons, docs (V7)
- [x] T4 Earlier plans' checks still pass (V8)
- [ ] Manual 1-5 checked live
- [ ] Follow-up: dotfiles skill lacks `run-inline` (plan-workflow-canvas check 22) and `reject`; commit the dotfiles changes when the person asks

## As built

(filled in at close)

## Baseline
```text
cab07fc8915c0c30252d9e433b082cbfa0b6d79a
?? docs/tasks/plan-task-alert-steps.md
```

## As built

- T4: picking a CHECK STEP also sets FIELD to that step's first field (`pickCheckStep`, plan-review round 2 Major); a new condition checks `exit_code` when the step above has it, else its first field; a branch step whose `on` is not "no" is drawn in the Yes lane; a saved task's field list falls back to every `FIELD_WORDS` entry when empty. No escalations. Validated by tests and `herdr-app check` only, not live.
- Plan-review dropped two plan-summary Risk lines to meet the 500-word lint (both stay in the spec as R1, R3).

Planner: strong/high, 285971 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/1/1 (round 2)
