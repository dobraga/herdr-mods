# Plan: Reject for task approval steps, in the engine, the Tasks panel and the Inbox

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

A run waiting at an approval step can be rejected from the Tasks panel or the Inbox card. The run ends as cancelled, its later steps never run, and both views show it as finished.

## Approach

Reject is a small engine command that writes one history line for the waiting run and starts nothing. The Tasks canvas and the Inbox card get a Reject button next to Approve.

```mermaid
stateDiagram-v2
  [*] --> waiting: run reaches the approval step
  waiting --> running: Approve (same run goes on)
  waiting --> cancelled: Reject (later steps stay skipped)
  running --> done
  running --> failed
```

- **Own command, not a flag on run:** Reject runs no step and answers at once. A flag on run would bypass all that run does.
- **Status "cancelled", reason "rejected at step ...":** the engine already declares this status and the Tasks panel already dims it as finished. A new "rejected" status means more changes for the same picture.
- **Step records:** the approval step and the steps it held back stay "skipped", with "rejected" as the reason. The workflow engine does not change.
- **The step is required:** a stale card cannot reject a later approval step of the same run.
- **Recorded as seen:** no unread row and no engine toast (the Tasks panel's own Reject action raises a 'Rejected' toast, D2).

## Steps

- T1 Engine: `reject` command ends a waiting run as cancelled
- T2 Tasks panel: Reject button on the approval card; docs
- T3 Inbox: Reject on the approval card; docs; approve plan checks
- T4 (verify row)

## Tests

- V1 Engine tests pass; reject and its refusals covered.
- V2 Workflow-canvas word rules hold.
- V3 Workflow-canvas approval checks hold.
- V4 Tasks mod checks; Reject on the canvas; docs updated.
- V5 Workflow-canvas word rules hold.
- V6 Workflow-canvas canvas checks hold.
- V7 Inbox tests pass; Reject wired; docs updated.
- V8 Approve plan card check holds; Reject is present.
- V9 Approve plan docs check holds, with the new text.
- V10 Perf plan's Inbox checks hold.
- V11 Visual-polish plan's Inbox handlers kept.
- V12 Approve plan's checks amended and noted.
- Manual: Reject in Tasks ends the run; canvas shows why.
- Manual: Reject in the Inbox removes the card and lowers the badge.
- Manual: Reject after Approve elsewhere shows an error.
- Manual: Reject on a remote machine.

## Risks

- Reject is final in the UI; to change your mind, run the task again, or restart from the approval step with `herdr-tasks run <task> --from <step> --retry-of <run>`.
- A remote machine with an older herdr-tasks errors on Reject until updated.
- A prompt run's worktree, if it has one, stays after Reject (as after a failure).

## Open questions

- Status: reuse "cancelled" instead of a new "rejected" status? Default: "cancelled".
- Confirm: Reject acts on one click, like Approve? Default: yes, no confirmation.
- Approve plan: T3 rewrites its two checks that forbid a Reject button? Default: yes.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*` that Herdr loads; dg-inbox = the Inbox panel mod; dg-tasks = the Tasks panel mod; herdr-tasks = the task scheduler CLI in `tools/tasks` (bun), linked to `~/.local/bin/herdr-tasks` (no build); workflow = a task made of steps in layers; approval step = a step `kind: "approval"` that stops the run with status `"waiting"` (step record `{id, status: "waiting", reason: "waiting for approval", message?}`, the later steps `skipped` with reason `"waiting for approval"`); history = the append-only `history.jsonl`, whose readers fold all lines of a run id into one record, later fields winning (`latest`); canvas = the workflow graph dg-tasks draws (`renderCanvas`, `graph.js`); approval card = the dg-inbox APPROVE ask card for a waiting run; `herdr-app check` = Herdr's static check of a mod folder; approve plan = `plan-inbox-task-approvals` (`docs/tasks/plan-inbox-task-approvals.md`; the Approve-only Inbox card, PR #15); machine = a space's host (local or remote) whose `herdr-tasks` the Inbox and Tasks call (`tasksOn`); ANSWERED = the Inbox section (`main.js:673`) of answers the person gave, capped at 100, cleared by its Clear link; `seenRun` (`:435`) = `herdr-tasks seen <run id>` on the run's machine; `loadRuns` (`:142`) = re-reads `herdr-tasks history` and `ls` into the Inbox's run list; `must` (`:371`) = throws with the CLI's output unless it exited 0; `markAllSeen` (`:472`) = marks the items seen in the Inbox state, and `seenRun` for each task run; `--retry-of <run>` = resumes at a step with that run's results and worktree.

## Scope

Work in `/home/dobraga/src/herdr-mods`, create `feat/inbox-task-reject` from `main` (`git switch -c feat/inbox-task-reject main`); `main` was at `5248626` (includes PR #15) when this plan was written. Re-read the cited line ranges if those files changed since.

Touched:
- `tools/tasks/src/history.ts`: new `rejection` after `markSeen` (`:62-65`). Behaviour change: yes (new function).
- `tools/tasks/src/cli.ts:8` (new header line after it), `:24` (import), new `case "reject"` between the `run` case (ends `:143`) and `case "run-inline"` (`:145`), `:235` (usage). Behaviour change: yes (new command).
- `tools/tasks/test/approve.test.ts`: new `describe("reject")` at the end (after `:64`). Behaviour change: no.
- `dg-tasks/mods/dg-tasks/main.js:436-441` (new `reject` after `approve`), `:1224-1231` (approval card pills), `:1424` (editor help text). Behaviour change: yes.
- `dg-tasks/README.md:46`, `dg-tasks/RECIPE.md:56`, `:90`. Behaviour change: no.
- `dg-inbox/mods/dg-inbox/main.js:4` (header comment), `:38` (comment of `approving`), `:373-397` (`approve` becomes a wrapper, new `reject` and `decide`), `:592` (comment), `:595` (`busy`), `:608` (buttons). Behaviour change: yes.
- `dg-inbox/tests/inbox.test.mjs` (one new test at the end, after `:393`), `dg-inbox/README.md:55`, `dg-inbox/RECIPE.md:40`. Behaviour change: no.
- `docs/tasks/plan-inbox-task-approvals.md:88-89` (its checks 4 and 5) and its `## As built` (`:303-308`, one new bullet). Behaviour change: no (plan text).

Not touched: `tools/tasks/src/workflows.js` and its copy `dg-tasks/mods/dg-tasks/workflows.js` (no new step status), `tools/tasks/src/exec.ts`, `dg-tasks/mods/dg-tasks/graph.js` (it already shows the reason of a skipped step), `dg-inbox/mods/dg-inbox/items.js` (a cancelled run already maps to a task row), the scheduler daemon.

Prerequisites: `main` at `5248626` (includes PR #15, the approve plan's work); `git status --short` is empty for every owned path (2026-12-11). Dependency: the approve plan's engine and mod edits (`tools/tasks/src/exec.ts`, `history.ts`, `workflows.js`, `dg-tasks/mods/dg-tasks/workflows.js`) were still being changed when this plan was written; on 2026-12-11 (`md5sum`, planner) those four files and the approve plan were byte-identical to HEAD `5248626`, so this plan is written against that merged state. If any of them changes before execution, re-read the ranges above and the approve plan's checks before T1 and T3. Tools: `bun` (`~/.local/bin/bun`), `herdr-app`, `rg`, `cmp`. Baseline 2026-12-11 (planner's explorer): `bun test tools/tasks/test` 149 pass, 0 fail, 14 files; `bun test dg-inbox/tests` 56 pass, 0 fail, 4 files; `bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs` 26 pass, 0 fail, 5 files; `plan-workflow-canvas` checks 4, 5, 7, 13 and the approve plan's checks 4 to 7 exit 0 at HEAD (planner, `bash -c`). Open plans that pin owned paths: `plan-inbox-task-approvals` (`docs/tasks/plan-inbox-task-approvals.md`; check 4 forbids `"Reject"` in dg-inbox `main.js`, check 5 needs `no Reject` in dg-inbox RECIPE: T3 amends both, Open question 3; its checks 6 and 7 are copied here as V10 and V11); `plan-workflow-canvas` (`docs/tasks/plan-workflow-canvas.md`; check 4: no quoted text with the whole word "set"/"sets" in dg-tasks `main.js`; check 5: the same in `cli.ts` and `history.ts`, and `cmp` of the two `workflows.js`; check 7: approval test names in `approve.test.ts`, `is not waiting` and `--approve` in `cli.ts`; check 13: `approve-${`, `"--approve"`, the `FINISHED` set and `waiting for approval` in dg-tasks `main.js`; copied here as V5, V2, V3, V6); `plan-perf-resources` (`docs/tasks/plan-perf-resources.md`) checks 3 and 7, `plan-machine-follow` checks 16 and 18, `plan-panel-style` check 3 (all dg-inbox tests and `herdr-app check`, `tasksOn(` in `main.js`, `runs = [], notifs = [] }` in `items.js`, untouched); `plan-tasks-detail-look` checks 2 to 5, `plan-powertools-learnings` checks 2 and 3 (dg-tasks `main.js` strings outside the edited ranges); `plan-visual-polish-explorer-skills-inbox` (`docs/tasks/plan-visual-polish-explorer-skills-inbox.md`) check 14 (copied as V11); `plan-spaces-picker` (draft, pins `dg-inbox/RECIPE.md:48`, untouched); `plan-orca-top5` (legacy draft, also plans approvals in dg-inbox: whichever runs second rebases).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Engine: `herdr-tasks reject <run> --step <step>` ends a waiting run as cancelled, with tests | low | mid | Modify `tools/tasks/src/history.ts`; Modify `tools/tasks/src/cli.ts`; Modify `tools/tasks/test/approve.test.ts` | - | 1 | V1, V2, V3 |
| T2 Tasks panel: Reject pill on the waiting approval card, `reject` action, help text and docs | low | mid | Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md` | - | 1 | V4, V5, V6 |
| T3 Inbox: Reject on the approval card through a shared `decide`, a test, docs, and the approve plan's two checks (`docs/tasks/plan-inbox-task-approvals.md`) | medium | mid | Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-inbox/tests/inbox.test.mjs`; Modify `dg-inbox/README.md`; Modify `dg-inbox/RECIPE.md`; Modify `docs/tasks/plan-inbox-task-approvals.md` | - | 1 | V7, V8, V9, V10, V11, V12 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-inbox-task-reject.md` | T1, T2, T3 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-inbox-task-reject.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

T2 and T3 call the command T1 adds, but their checks do not run it, so the three run side by side; the live steps need all three.

## Checks

```verify
V1: bun test tools/tasks/test && rg -q 'test\("reject ends a waiting run as cancelled' tools/tasks/test/approve.test.ts && rg -q 'test\("rejecting a run that is not waiting, or at another step, is refused' tools/tasks/test/approve.test.ts && rg -q 'export function rejection' tools/tasks/src/history.ts && rg -q 'case "reject"' tools/tasks/src/cli.ts && rg -q 'herdr-tasks reject <run-id> --step <step>' tools/tasks/src/cli.ts && rg -q 'run\|reject\|pause' tools/tasks/src/cli.ts
V2: ! rg -q '["\x60][^"\x60]*\b[Ss]ets?\b' tools/tasks/src/tasks.ts tools/tasks/src/exec.ts tools/tasks/src/cli.ts tools/tasks/src/history.ts tools/tasks/src/schedule.ts tools/tasks/src/scheduler.ts && cmp dg-tasks/mods/dg-tasks/workflows.js tools/tasks/src/workflows.js && ! rg -q 'sync-mod' tools/tasks/src/workflows.js && rg -q 'from "\./workflows\.js"' tools/tasks/src/exec.ts && ! rg -q 'kind === "(command|script|prompt|set)"' tools/tasks/src/exec.ts && ! rg -q 'the task has no command' tools/tasks/src/exec.ts && rg -q '"steps"' tools/tasks/src/tasks.ts
V3: bun test tools/tasks/test/workflows.test.ts tools/tasks/test/exec.test.ts tools/tasks/test/approve.test.ts tools/tasks/test/history_runner.test.ts && rg -q 'test\("approve continues the same run' tools/tasks/test/approve.test.ts && rg -q 'test\("approving a run that is not waiting is refused' tools/tasks/test/approve.test.ts && rg -q 'test\("a waiting run is not an orphan' tools/tasks/test/history_runner.test.ts && rg -q 'is not waiting' tools/tasks/src/cli.ts && rg -q 'test\("an approval step stops the run as waiting' tools/tasks/test/workflows.test.ts && rg -q 'test\("approve resumes at the approval step' tools/tasks/test/workflows.test.ts && rg -q 'test\("a waiting workflow resumes with approve' tools/tasks/test/exec.test.ts && rg -q 'test\("a nested workflow with an approval step is refused' tools/tasks/test/exec.test.ts && rg -q '"waiting"' tools/tasks/src/history.ts && rg -q -- '--approve' tools/tasks/src/cli.ts
V4: F=$(echo dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js); herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs && rg -q '\["reject", run\.run_id, "--step", stepId\]' $F && rg -q 'this\.reject\(r, lastRun, n\.stepId, cx\)' $F && rg -q 'reject-\$\{n\.stepId\}' $F && rg -q 'or Reject \(the run ends as cancelled\)' $F && rg -q 'reject <run> --step <step>' dg-tasks/RECIPE.md && rg -q 'Reject on its card ends the run as cancelled' dg-tasks/RECIPE.md && rg -q 'Approve or Reject' dg-tasks/README.md
V5: ! rg -q '["\x60][^"\x60]*\b[Ss]ets?\b' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js dg-tasks/mods/dg-tasks/store.js dg-tasks/mods/dg-tasks/graph.js && ! rg -q 'const KINDS' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '\["workflow", "Workflows"\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'mods/dg-tasks/workflow\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && test -f dg-tasks/mods/dg-tasks/workflow.svg
V6: rg -q 'renderCanvas\(r, t, cx' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'from "\./graph\.js"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'paint_path' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'dash_array' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'border_dashed\(\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '^const FORCE_FALLBACK = (false|true);' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '!FORCE_FALLBACK && !paintBroken' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'FORCE_FALLBACK' dg-tasks/mods/dg-tasks/graph.js && rg -q 'mods/dg-tasks/zap\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'mods/dg-tasks/user-check\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && test -f dg-tasks/mods/dg-tasks/zap.svg && test -f dg-tasks/mods/dg-tasks/user-check.svg && rg -q '"--approve"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'approve-\$\{' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'FINISHED = new Set\(\["done", "failed", "cancelled", "waiting"\]\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'waiting for approval' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js
V7: F=dg-inbox/mods/dg-inbox/main.js; bun test dg-inbox/tests && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && rg -q 'test\("items: a rejected run is a read task row, not an approval' dg-inbox/tests/inbox.test.mjs && rg -q '\["reject", d\.runId, "--step", d\.stepId\]' $F && rg -q '  decide\(item, args, answer, cx\) \{' $F && rg -q 'Rejecting…' $F && rg -q 'herdr-tasks reject <run> --step <step>' dg-inbox/RECIPE.md && ! rg -q 'no Reject' dg-inbox/RECIPE.md dg-inbox/README.md && rg -q 'with Approve and Reject' dg-inbox/README.md
V8: F=dg-inbox/mods/dg-inbox/main.js; herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && rg -q 'const approvalCard = \(i\) =>' $F && rg -q 'if \(i\.kind === "APPROVE"\) return approvalCard\(i\);' $F && rg -q 'if \(i\.group === "asks"\) return askCard\(i\);' $F && rg -q '"--retry-of", d\.runId, "--approve"' $F && rg -q 'this\.approving = new Map\(\)' $F && rg -q 'tasksOn\(exec, this\.runsOn, args\)' $F && rg -q '"Approve"' $F && rg -q '"Reject"' $F
V9: rg -q 'Task approvals' dg-inbox/RECIPE.md && rg -q -- '--approve' dg-inbox/RECIPE.md && rg -q 'herdr-tasks reject' dg-inbox/RECIPE.md && rg -q 'Approve' dg-inbox/README.md
V10: F=dg-inbox/mods/dg-inbox/main.js; bun test dg-inbox/tests && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && ! rg -q 'agentList' $F && rg -qF 'if (changed) cx.notify();' $F && ! rg -qF 'finally { this.scanning = false; cx.notify(); }' $F && rg -q 'tasksOn\(' $F && rg -q 'redraws only when' dg-inbox/RECIPE.md
V11: rg -q 'this\.answer\(c, \{ option: o\.n \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, \{ checked: c\.picks \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, \{ nav: "back" \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, c\.lastAnswer, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.dismiss\(i, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.markSeen\(i, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.markAllSeen\(unseen, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'run\("agent\.focus", \{ terminal: c\.address \}\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.open\(i\)' dg-inbox/mods/dg-inbox/main.js
V12: P=docs/tasks/plan-inbox-task-approvals.md; ! rg -q "! rg -q '.Reject.' " $P && ! rg -q "rg -q 'no Reject' dg-inbox" $P && rg -qF "&& rg -q '\"Reject\"' \$F" $P && rg -q "rg -q 'herdr-tasks reject' dg-inbox/RECIPE.md" $P && rg -q 'plan-inbox-task-reject' $P
```

The session runs checks with `bash -c` from the repo root. V2, V3, V5 and V6 are verbatim copies of `plan-workflow-canvas` (`docs/tasks/plan-workflow-canvas.md`) checks 5, 7, 4 and 13; V10 and V11 of the approve plan's (`docs/tasks/plan-inbox-task-approvals.md`) checks 6 and 7; V8 and V9 are the approve plan's checks 4 and 5 as T3 rewrites them. All the copies exit 0 at HEAD `5248626` (planner, 2026-12-11). V1 passes only after T1, V4 after T2, V7, V8, V9 and V12 after T3.

## Decisions (full)

- **D1 A new `reject` subcommand: `herdr-tasks reject <run-id> --step <step-id>`.** `run --approve` re-checks, detaches a child and runs `executeTask` (`tools/tasks/src/cli.ts:128-143`, `:64-81`); Reject runs no step, so none of that applies: it reads the folded record (`latest`, `history.ts:51-60`), checks it, appends one line and prints `{run_id, status: "cancelled"}`, all in the calling process. The Inbox and Tasks get a plain success or error at once (no 60 s "sent" window is needed, though the shared mark still hides the card until `loadRuns` runs). Refusals: no run id (`reject needs a run id and --step <approval step>`), no `--step` (`reject needs --step <approval step>`), the run's latest record is missing or not `waiting` (`run <id> is not waiting`), or its waiting step is not `--step` (`run <id> is not waiting at step <step>`). Each exits 1 via `die` (`cli.ts:43`) and writes nothing.
- **D2 The run becomes `"cancelled"`, reason `rejected at step <step>`, `seen: true`.** `"cancelled"` is in `Status` (`history.ts:8`) and written nowhere today (explorer-1); dg-tasks already counts it as finished (`FINISHED`, `dg-tasks/mods/dg-tasks/main.js:68`), so the canvas reads the rejected run as the task's last run (`:1210`), and its history and inbox rows colour any other status dim (`:1064`, `:1164`); dg-tasks' RECIPE already lists `cancelled (dim)` (`dg-tasks/RECIPE.md:31`). Its toasts skip it: only `waiting`, `failed`, `missed` and `done` raise one (`main.js:310-329`); the panel's Reject action raises its own "Rejected" toast like Approve's (`main.js:440`). In dg-inbox a cancelled run is a `task-<run>` row, section 2, title `<name> cancelled`, body the reason (`dg-inbox/mods/dg-inbox/items.js:135-136`), and `read` because `seen` is true, so it never counts as new. `seen: true` because the person made the choice. A new `"rejected"` status was rejected: it needs the `Status` type, `FINISHED` and three colour maps in dg-tasks, for a word the reason already carries (Open question 1).
- **D3 Step records: the waiting step becomes `skipped` with reason `rejected`; steps skipped with reason `waiting for approval` get reason `approval rejected`; others stay.** The record's `steps` replaces the earlier array (top-level field merge, `history.ts:56`). Step statuses stay `done | failed | skipped | waiting` (`tools/tasks/src/workflows.js:178`), so neither `workflows.js` copy changes, and the canvas already shows the reason of a skipped step under its card with a dim dot (`dg-tasks/mods/dg-tasks/graph.js:26`, `main.js:1213`). The approval step keeps its `message`.
- **D4 `--step` is required and must be the run's waiting step.** One run can wait at more than one approval step over time (Approve continues the same run id, `cli.ts:68-70`); a card or canvas drawn before an Approve would otherwise reject the next approval. (Approve itself only checks that `--from` is an approval step and the run waits, `cli.ts:136-138`; not changed here, see Todo follow-up.)
- **D5 Tasks panel: a Reject pill beside the live Approve pill on the canvas approval card**, only while the run waits there (`main.js:1224-1231`), calling `reject(r, run, stepId, cx)` = `this.act(cx, ["reject", run.run_id, "--step", stepId], toast "Rejected")`, the same path as `approve` (`main.js:437-441`, `act` at `:364-370`, which runs the CLI on the panel's machine and refreshes). The editor's help text under an approval step names Reject (`main.js:1424`).
- **D6 Inbox: `approve` and a new `reject` share one `decide(item, args, answer, cx)`**, the current body of `approve` (`dg-inbox/mods/dg-inbox/main.js:377-397`) with the CLI args and the ANSWERED text (`Approved` / `Rejected`) as parameters. The `approving` mark gains `answer` while sending, so the pressed button reads "Approving…" or "Rejecting…" and both are off. `items.js` is unchanged: `sentApproval` and `pruneMarks` (`items.js:86-92`) key on the run and step, not on the verdict, and a cancelled run no longer makes an approval card (`items.js:128`).
- **D7 No confirmation step.** Approve has none either; a wrong Reject costs a new run of the task (Open question 2).

## Alternatives considered

- `herdr-tasks run <task> --from <step> --retry-of <run> --reject`: mirrors Approve's arguments, but `run` always detaches and executes (`cli.ts:140-141`); Reject would need its own exit before both, inside a case that is about running.
- A `"rejected"` run status: see D2.
- A step status `"rejected"`: needs both `workflows.js` copies (kept byte-identical by `plan-workflow-canvas` check 5), `graph.js` (reason shown only for skipped and failed) and the dot colour map, for a word the reason carries.
- An "on reject" branch to other steps: the engine has no branches (layers only, `when` is a skip gate, explorer-2); out of scope.
- Reject deletes the run's saved results and worktree: they let a person look at what ran; `herdr-tasks worktrees prune` already removes clean ones.

## Non-goals

- Branching on Reject, a reject reason typed by the person, or a timeout that rejects.
- Changing Approve's checks (D4 note).
- The `herdr-tasks` skill (outside this repo) learning `reject`: a follow-up.
- Any change to `workflows.js`, `exec.ts`, `graph.js`, `items.js` or the daemon.

## Risks

- Reject is final; Approve then answers `run <id> is not waiting`. The run's saved results stay, so `herdr-tasks run <task> --from <step> --retry-of <run>` can start it again from the approval step [ACK]: not exercised by a check.
- A remote machine whose `herdr-tasks` predates T1 answers `reject` with the usage line and exit 2 (`cli.ts:234-236`): the Inbox card and the Tasks note show that error until the machine is updated.
- A race with Approve: Approve's detached child re-checks `waiting` before it appends `running` (`cli.ts:133-141`), and Reject checks the folded record; the first line written wins and the other is refused, except within the child's few milliseconds between its check and its append [ACK]: Manual 3 covers the visible part.
- A prompt run's worktree stays after Reject, as after a failure.
- New strings in `cli.ts`, `history.ts` and dg-tasks `main.js` must not contain the whole word "set" or "sets" after a quote on the same line (`plan-workflow-canvas` checks 4 and 5; here V5, V2).

## Rollback

Revert the branch's commits. A history line with `status: "cancelled"` stays valid for older readers (the status is declared; older dg-tasks and dg-inbox show it as a dim finished row).

## Context

- Cross-plan checks: find each with `rg -n '^## Checks' <path>`.
- `tools/tasks/src/cli.ts:7-8` header lines for `run`; `:24` history import; `:40-46` `flag`, `opt`, `json`, `die`, `[cmd, sub]`; `:53-61` `detach`; `:64-81` `runNow` (approve keeps the run id, `:68-70`); `:128-143` `run` case and `--approve` checks; `:145` `case "run-inline"`; `:234-236` default usage, exit 2 for an unknown command.
- `tools/tasks/src/history.ts:8` `Status`; `:11-39` `Run` (steps type `:34`); `:43-46` `append`; `:51-60` `latest` (field merge `:56`); `:62-65` `markSeen`.
- `tools/tasks/src/workflows.js:178` step statuses; `:213-214` skip reasons; `:221-230` approval step; `:257` run status.
- `tools/tasks/test/approve.test.ts:9-23` `setup()` (workflow `w`: `s1` command, `s2` approval, `s3` command); `:25-47` approve test; `:50-63` refusal test.
- `dg-tasks/mods/dg-tasks/main.js:68` `FINISHED`; `:310-329` `announce`; `:357-360` `waitingRun`; `:364-370` `act`; `:436-441` `approve`; `:1064`, `:1164` status colours; `:1208-1231` `renderCanvas`, `dot`, approval pill; `:1424` editor help text.
- `dg-tasks/mods/dg-tasks/graph.js:23-28` `stepNode` (reason for skipped/failed).
- `dg-inbox/mods/dg-inbox/items.js:81-92` `waitingStep`, `approvalKey`, `sentApproval`, `pruneMarks`; `:125-136` tasks loop.
- `dg-inbox/mods/dg-inbox/main.js:4` header; `:38` `approving`; `:371` `must`; `:373-397` approving section; `:592-610` `approvalCard`.
- `dg-inbox/mods/dg-inbox/look.js:181` `button(t, id, label, onClick, { kind = "plain", icon, tip, off, h, wide })`.
- `dg-inbox/tests/inbox.test.mjs:5` imports (has `sentApproval`, `pruneMarks`, `needsYouCount`); `:337-338` `waiting` fixture and `apItems`; `:341-393` approval tests.
- `docs/tasks/plan-inbox-task-approvals.md:88-89` its checks 4 and 5; `:303-308` its As built.
- Consultants: none (strong planner, `planner.md` May ask).

## Task detail

### T1 Engine: `reject`

1. `tools/tasks/src/history.ts`, after `markSeen` (`:62-65`), add:
   ```ts
   /**
    * The history line that ends a run waiting at approval step `stepId` because the person rejected it: the run is
    * "cancelled" and already seen, its approval step and the steps it held back stay skipped with a "rejected" reason.
    * Returns the refusal text instead when the run does not wait at that step.
    */
   export function rejection(run: Run | undefined, runId: string, stepId: string): (Partial<Run> & { run_id: string }) | string {
     if (!run || run.status !== "waiting") return `run ${runId} is not waiting`;
     const at = (run.steps ?? []).find((s) => s.status === "waiting");
     if (!at || at.id !== stepId) return `run ${runId} is not waiting at step ${stepId}`;
     const steps = (run.steps ?? []).map((s) => (s === at ? { ...s, status: "skipped", reason: "rejected" }
       : s.status === "skipped" && s.reason === "waiting for approval" ? { ...s, reason: "approval rejected" } : s));
     return { run_id: runId, task: run.task, name: run.name, status: "cancelled", reason: `rejected at step ${stepId}`, seen: true, steps };
   }
   ```
2. `tools/tasks/src/cli.ts:24`: `import { append, latest, markSeen, newRunId, rejection } from "./history.ts";`
3. After header line `:8`, add: `//   herdr-tasks reject <run-id> --step <step>   end a run waiting at that approval step: it becomes "cancelled" and the steps after it do not run`
4. Between the `run` case and `case "run-inline"`, add:
   ```ts
       case "reject": {
         // Reject: a run waiting at an approval step ends there as "cancelled". Nothing runs, so it answers at once.
         const runId = sub ?? die("reject needs a run id and --step <approval step>");
         const step = opt("--step") ?? die("reject needs --step <approval step>");
         const rec = rejection(latest(p.history).find((r) => r.run_id === runId), runId, step);
         if (typeof rec === "string") die(rec);
         append(p.history, rec);
         json({ run_id: runId, status: "cancelled" });
         return;
       }
   ```
5. `:235`: the usage text becomes `usage: herdr-tasks daemon|ls|history|run|run-inline|reject|seen|next|service|version (see the header of src/cli.ts)`.
6. `tools/tasks/test/approve.test.ts`, at the end, add `describe("reject", ...)` with the two tests in Tests (T1), using `setup()`.

Keep every existing line `plan-workflow-canvas` check 7 pins (`is not waiting`, `--approve`, the two approve test names). Run V1, V2, V3 last.

### T2 Tasks panel

1. `dg-tasks/mods/dg-tasks/main.js`, after `approve` (`:436-441`), add:
   ```js
  // End a run that waits at an approval step (`herdr-tasks reject`): it becomes "cancelled" and the steps after it do not run.
  reject(r, run, stepId, cx) {
    if (this.isRunning(r.id)) return;
    this.note = null;
    this.act(cx, ["reject", run.run_id, "--step", stepId], () => notify({ title: "Rejected", body: r.name, level: "info" }));
  }
   ```
2. In `renderCanvas`, replace the approval block (`:1224-1231`, from `if (n.type === "approval") {` to its closing `}`) with:
   ```js
      if (n.type === "approval") {
        const waiting = n.status === "waiting" && lastRun;
        const pill = (id) => h_flex().id(id).h(24).px(8).items_center().justify_center().rounded(7).text_size(12).font_medium();
        el.child(h_flex().gap(6).child(waiting
          ? pill(`approve-${n.stepId}`).bg(t.foreground).text_color(t.background).cursor_pointer().hover((s) => s.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.approve(r, lastRun, n.stepId, cx)).child("Approve")
          : pill(`approve-${n.stepId}`).bg(t.raised).text_color(t.dim).tooltip("Waits here when the workflow reaches this step").child("Approve"))
          .when(Boolean(waiting), (row) => row.child(pill(`reject-${n.stepId}`).bg(t.raised).text_color(t.foreground).cursor_pointer().hover((s) => s.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.reject(r, lastRun, n.stepId, cx)).child("Reject"))));
      }
   ```
   Check `.when(` exists on elements in this file (`section`, `main.js:950-953`); keep the rest of `card` as is.
3. `:1424`: the help text becomes `"The workflow stops here and waits, with no timeout, until someone presses Approve (the same run goes on) or Reject (the run ends as cancelled)."`
4. `dg-tasks/README.md:46`: `- **Approve or Reject:** an approval step stops the run as "waiting for approval" until you press Approve or Reject on its card; Approve lets the same run go on, Reject ends it as cancelled and the steps after it do not run.`
5. `dg-tasks/RECIPE.md:56`: in the `herdr-tasks` list, after `` `run <id> [--from <step> --retry-of <run> [--approve]]`, `` add `` `reject <run> --step <step>`, ``.
6. `dg-tasks/RECIPE.md:90`: after that bullet add `- Reject on its card ends the run as cancelled (reason "rejected at step <id>"); the canvas shows the approval and later steps skipped, "rejected".`

Run V4, V5, V6 last.

### T3 Inbox

`dg-inbox/mods/dg-inbox/main.js`:
1. `:4`: `except for answering an agent and approving a task run` becomes `except for answering an agent and approving or rejecting a task run` (rest of the line unchanged).
2. `:38`: the comment becomes `// approval key (`approve-<run id>-<step id>`) -> { state: "sending" | "sent" | "failed", answer?, error?, at? } for the Approve and Reject buttons`.
3. Replace `:373-397` (from `// ---- approving a task run ----` to the end of `approve`) with:
   ```js
  // ---- approving or rejecting a task run ----

  // Approve continues a run that waits at an approval step, on the machine its history was read from (as `seenRun` does).
  approve(item, cx) {
    const d = item.data;
    this.decide(item, ["run", d.task, "--from", d.stepId, "--retry-of", d.runId, "--approve"], "Approved", cx);
  }

  // Reject ends it there (`herdr-tasks reject`): the run becomes "cancelled" and the steps after the approval do not run.
  reject(item, cx) {
    const d = item.data;
    this.decide(item, ["reject", d.runId, "--step", d.stepId], "Rejected", cx);
  }

  // One CLI call for Approve or Reject. Approve's CLI detaches, so the history can still say "waiting" for a moment:
  // a fresh "sent" mark hides the card (see items()). `answer` goes to ANSWERED and names the busy button.
  decide(item, args, answer, cx) {
    const d = item.data;
    if (!d.stepId || this.approving.get(item.key)?.state === "sending") return;
    this.approving.set(item.key, { state: "sending", answer });
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await this.must(this.runsOn ? await tasksOn(exec, this.runsOn, args) : await exec(this.bin, args));
        this.approving.set(item.key, { state: "sent", at: Date.now() });
        this.state.answered = [...this.state.answered, { at: Date.now(), agent: "herdr-tasks", space: d.name, question: d.message ?? "Approval", answer }].slice(-100);
        this.saveState();
        cx.notify();
        await this.sleep(1500);
      } catch (e) {
        this.approving.set(item.key, { state: "failed", error: String(e?.message ?? e).slice(0, 200) });
      }
      await this.loadRuns(); // a run approved or rejected elsewhere no longer waits: its card goes
      cx.notify();
    });
  }
   ```
4. `:592`: the comment becomes `// A task run waiting at an approval step (items.js): Approve continues it, Reject ends it as cancelled; Dismiss only hides the card.`
5. `:608`: replace the Approve line with:
   ```js
      if (d.stepId) col.child(h_flex().mt(2).gap(6)
        .child(button(t, `${i.key}-approve`, busy && a.answer === "Approved" ? "Approving…" : "Approve", (x) => this.approve(i, x), { kind: "primary", off: busy }))
        .child(button(t, `${i.key}-reject`, busy && a.answer === "Rejected" ? "Rejecting…" : "Reject", (x) => this.reject(i, x), { off: busy })));
   ```
   Keep every call form the approve plan's check 4 (`docs/tasks/plan-inbox-task-approvals.md`) and the visual-polish check 14 (`docs/tasks/plan-visual-polish-explorer-skills-inbox.md`) pin (V8, V11).

Docs:
6. `dg-inbox/RECIPE.md:40`: replace `; there is no Reject (herdr-tasks has none), so Dismiss only hides the card.` with `; Reject runs \`herdr-tasks reject <run> --step <step>\`, which ends the run as \`cancelled\` (the steps after it do not run; the run then shows as a read task row). Dismiss only hides the card.`
7. `dg-inbox/README.md:55`: `- Task runs waiting at an approval step show as cards in Needs you now, with Approve and Reject (Reject ends the run as cancelled; Dismiss only hides the card).`

Test:
8. `dg-inbox/tests/inbox.test.mjs`, at the end, the test in Tests (T3).

Approve plan (`docs/tasks/plan-inbox-task-approvals.md`):
9. `:88` (its check 4): replace the final `&& ! rg -q '"Reject"' $F` with `&& rg -q '"Reject"' $F` (V8 here is the result).
10. `:89` (its check 5): replace `rg -q 'no Reject' dg-inbox/RECIPE.md` with `rg -q 'herdr-tasks reject' dg-inbox/RECIPE.md` (V9 here is the result).
11. Under its `## As built`, add the bullet `- Later: plan-inbox-task-reject added Reject; its check 4 now requires "Reject" in main.js and its check 5 reads the new RECIPE text.` Change nothing else in that file.

Run V7 to V12 last.

## Tests

- T1, in `tools/tasks/test/approve.test.ts`, `describe("reject")`:
  - "reject ends a waiting run as cancelled": `cli("run", "w", "--wait")` waits; `cli("reject", run_id, "--step", "s2")` exits 0, empty stderr, stdout `{run_id, status: "cancelled"}`; the last history line has `status: "cancelled"`, `reason: "rejected at step s2"`, `seen: true`; its steps as `id:status:reason` are `s1:done:`, `s2:skipped:rejected`, `s3:skipped:approval rejected`; `history --task w` has one run, `cancelled`; a later `run w --from s2 --retry-of <run> --approve --wait` exits 1 with `is not waiting`.
  - "rejecting a run that is not waiting, or at another step, is refused" (edges): with a waiting run, `reject <run>` without `--step` says `reject needs --step`; `--step s1` exits 1 with `run <run> is not waiting at step s1`; `reject nope --step s2` says `run nope is not waiting`; `reject` alone says `reject needs a run id`; history line count unchanged; then a good reject adds exactly one line, and a second one exits 1 with `is not waiting`.
  - The existing 149 tests stay green (V1, V3).
- T2: no unit test reaches `main.js` rendering; `herdr-app check` and the 26 dg-tasks tests (V4), the pins V5 and V6; live in Manual 1.
- T3, in `dg-inbox/tests/inbox.test.mjs`:
  - "items: a rejected run is a read task row, not an approval": `const rejected = { ...waiting, status: "cancelled", reason: "rejected at step s2", seen: true, steps: [{ id: "s1", status: "done" }, { id: "s2", status: "skipped", reason: "rejected", message: "Ship it?" }, { id: "s3", status: "skipped", reason: "approval rejected" }] }`; `apItems({ runs: [rejected] })` has no `approve-` item; item `task-r9` has section 2, `read` true, title `Deploy cancelled`, body `rejected at step s2`; `needsYouCount(items)` is 0 (edge); `pruneMarks([rejected], marks)` drops a `"sent"` mark for `approve-r9-s2` (edge).
  - The existing 56 dg-inbox tests stay green (V7, V10).

## Manual steps

Validated by build/tests only, NOT tested live. After `./install.sh dg-inbox dg-tasks` on the branch and a Herdr restart (`herdr-tasks` is a link to the checkout, so `reject` is live at once):
1. In Tasks, make a workflow: command `echo a`, approval step with message `Ship it?`, command `echo b`; run it. The approval card on the canvas shows Approve and Reject. Press Reject: toast "Rejected"; History shows one run, `cancelled`, dim; the canvas shows the approval and `echo b` cards skipped with reason `rejected` / `approval rejected`; `echo b` never ran.
2. Run it again; within 30 s the Inbox shows the APPROVE card with Approve and Reject; press Reject: the button reads "Rejecting…", the card goes, the nav badge goes down, ANSWERED shows `<task> · Rejected`, and a read row `<task> cancelled` appears.
3. Run it again and approve it in Tasks; before the Inbox refreshes, press Reject on its card: the card shows `run <id> is not waiting`, then goes.
4. Select a remote machine with an up-to-date `herdr-tasks` and a waiting run: Reject ends it there.
5. Look at both cards in dark and light themes.

## Todo

- [x] T1 Engine `reject` command and tests (V1, V2, V3)
- [x] T2 Tasks panel Reject and docs (V4, V5, V6)
- [x] T3 Inbox Reject, test and docs (V7, V10, V11)
- [x] T3 Approve plan checks amended (V8, V9, V12)
- [ ] Manual 1-5 checked live
- [ ] Follow-up: the `herdr-tasks` skill (outside the repo) mentions `reject`; Approve could also check that `--from` is the waiting step (D4)

## As built
- T3 also trimmed trailing blank lines at the end of `docs/tasks/plan-inbox-task-approvals.md` (not asked for; 3 insertions, 2 deletions in total there).
- Plan-review round 2 left three Majors open (Approach says "rejected" where D3, T1 and the tests say "approval rejected"; V10/V11 source stated three ways; some cited plans lack a path). Text only, no code effect.
Planner: opus/high, ~181k tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/4/7 (round 1, applied), 0/3/3 (round 2, not fixed)

## Baseline
```text
52486260e607c0a55db66f192ae6aea5528cd559
 M dg-agents/README.md
 M dg-agents/RECIPE.md
 M dg-agents/mods/dg-agents/alerts.js
 M dg-agents/tests/alerts.test.mjs
?? docs/tasks/plan-inbox-task-reject.md
```
