# Plan: Task runs waiting for approval show up in the Inbox, with Approve

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

A task run stopped at an approval step is a card in the Inbox's NEEDS YOU NOW, counted in the badge and scoped to its space profile. Approve continues the run; the card goes. No Reject.

## Approach

The Inbox already reads the task run history every 30 seconds, per machine and profile. A waiting run becomes an ask card; Approve runs the command the Tasks panel runs.

- **Source:** the Inbox's own history read, not a shared key from the Tasks panel: already loaded, right machine, profile rule included. A shared key is a second copy that can go stale, and needs the Tasks panel's timers to run while hidden (unverified).
- **Ask card, not task row:** every ask rule applies unchanged (always shown, counted while waiting, never auto-seen). A task row would need four rule exceptions.
- **Message:** the engine records the approval step's message on the waiting step. Reading the task store from the Inbox would tie it to the Tasks panel's file format.
- **No Reject:** the engine has no reject, skip or cancel. Dismiss only hides the card; Reject needs a new run status and flag, a plan of its own.

## Steps

- T1 Engine records the approval message on the waiting step
- T2 Inbox: approval card, Approve, badge and profile, docs
- T3 (verify row)

## Tests

- V1 Engine tests pass; message recorded; engine copies identical.
- V2 Tasks mod still checks; its tests pass.
- V3 A waiting run is a counted, profile-scoped ask with its step.
- V4 Card and Approve wired; no Reject button.
- V5 Inbox docs describe approval cards.
- V6 Perf plan's Inbox checks still hold.
- V7 Visual-polish plan's Inbox handlers kept.
- Manual: waiting run shows a card with its message; badge goes up.
- Manual: Approve continues the run, removes the card.
- Manual: card follows the active profile.
- Manual: approved in Tasks leaves the Inbox; a late Approve shows an error.
- Manual: Dismiss hides the card; the run still waits.
- Manual: Approve on a remote machine.
- Manual: scheduled run shows its message after a scheduler restart.

## Risks

- Up to 30 seconds late to appear, and to leave after an approval made in Tasks.
- Runs already waiting show "Waiting for approval" without their message.
- A waiting run beyond the newest 100 history records drops out.

## Open questions

- Source: history read (this plan) instead of a Tasks-panel shared key (the request's design)? Default: history read.
- Delay: keep the 30-second refresh? Default: yes (10 seconds is one line).
- Reject: leave it out for now? Default: yes; a later plan adds it to the engine.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*` that Herdr loads; dg-inbox = the Inbox panel mod; dg-tasks = the Tasks panel mod; herdr-tasks = the task scheduler CLI in `tools/tasks` (bun), linked to `~/.local/bin/herdr-tasks`; workflow = a task made of steps; approval step = a workflow step (`kind: "approval"`, optional `message`) that stops the run with status `"waiting"` until `herdr-tasks run <task> --from <step> --retry-of <run> --approve` continues it; ask card = an Inbox row of group `"asks"`, something waiting on the person, drawn as a card with actions; space profile = a group of spaces (personal, work...) from space-folders, the Inbox shows only the active profile's rows (`inProfile`); shared key = a value every mod reads with `shared(key)` and writes with `setShared(key, value)`; `inbox.count` = the shared key with the Inbox badge numbers `{needsYou, alerts}`; WC = the icon path prefix exported by dg-inbox `look.js`; `herdr-app check` = Herdr's static check of a mod folder. dg-nav = the left-rail/strip mod; it shows the Inbox badge from `inbox.count` and opens views with `run("dg-nav.view:<id>")`. machine = a space's host (local or a remote machine) whose `herdr-tasks history` the Inbox reads.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/inbox-task-approvals`.

Touched:
- `tools/tasks/src/workflows.js:228` and the byte-identical copy `dg-tasks/mods/dg-tasks/workflows.js:228`: the waiting record gains `message`. Behaviour change: yes (additive field).
- `tools/tasks/src/exec.ts:167-170`: the history step record keeps `message`. Behaviour change: yes (additive field).
- `tools/tasks/src/history.ts:34`: type only. Behaviour change: no.
- `tools/tasks/test/workflows.test.ts:205-240`, `tools/tasks/test/exec.test.ts:225-250`: one new test each. Behaviour change: no.
- `dg-inbox/mods/dg-inbox/items.js:74-78` (new `waitingStep` after `profilesOfFolder`) and `:110-117` (tasks loop). Behaviour change: yes: a waiting run is an ask card, no longer a `task-<id>` row in NEW FOR YOU.
- `dg-inbox/mods/dg-inbox/main.js:4` (header comment), `:36-37` (init), `:141-151` (`loadRuns`), `:368` (new `approve` after `must`), `:475-484` (`items`), `:505-564` (new `approvalCard`, route in `row`). Behaviour change: yes.
- `dg-inbox/tests/inbox.test.mjs` (new tests at the end), `dg-inbox/README.md`, `dg-inbox/RECIPE.md` (new bullets). Behaviour change: no.

Not touched: `dg-tasks/mods/dg-tasks/main.js` (its toast and Approve stay), `dg-nav` (it reads `inbox.count` as before), any shared key.

Prerequisites: branch first: `git switch -c feat/inbox-task-approvals main`; HEAD `13ef856` on `main` (includes PR #14, the workflows); `git status --short` is empty for every owned path (2026-12-11). Tools: `bun` (`~/.local/bin/bun`), `herdr-app`, `rg`, `cmp`. Baseline 2026-12-11 (planner): `bun test dg-inbox/tests` 49 pass, 0 fail, 4 files; `bun test tools/tasks/test` 147 pass, 0 fail, 14 files; `bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs` 26 pass, 0 fail; `herdr-app check` passes for `dg-inbox` and `dg-tasks`; the two `workflows.js` copies are identical. Open plans that pin owned paths: `plan-workflow-canvas` (its checks 3 and 5 `cmp` the two `workflows.js` copies; checks 6 and 7 pin test names in `workflows.test.ts` and `exec.test.ts`; check 5 forbids quoted strings with "set" in `history.ts` and `exec.ts`); `plan-perf-resources` (its check 3 is copied here as V6; its check 7 pins `runs = [], notifs = [] }` in `items.js`); `plan-visual-polish-explorer-skills-inbox` (its check 12 pins `tasksOn(` in `main.js` and `machine-io` in RECIPE; its check 14 is copied here as V7; its check 13 already fails at HEAD because `rounded(10)` is gone from `main.js`, not caused by this plan); `plan-machine-follow` (its check 16 runs `inbox.test.mjs`, check 18 is like check 12 above); `plan-panel-style` checks 3 and 4 and `plan-rail-style` check 4 (all dg-inbox tests and `herdr-app check`); `plan-spaces-picker` (draft: its check 2 pins `Inbox, PRs, Settings and Spaces panels` in `dg-inbox/RECIPE.md:48` after its own edit; T2 only adds a bullet and leaves line 48 alone); `plan-orca-top5` (legacy draft, no Status: its T4 also plans approvals in `items.js` and changes `main.js`, README and RECIPE: whichever runs second must rebase onto the other). `~/.local/bin/herdr-tasks` links to `tools/tasks/bin/herdr-tasks` (no build): `herdr-tasks run` and `history` use the new engine at once; the scheduler daemon needs `systemctl --user restart herdr-tasks.service` for scheduled runs to record `message`.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Engine records the approval step's message on its waiting step record | low | cheap | Modify `tools/tasks/src/workflows.js`; Modify `dg-tasks/mods/dg-tasks/workflows.js`; Modify `tools/tasks/src/exec.ts`; Modify `tools/tasks/src/history.ts`; Modify `tools/tasks/test/workflows.test.ts`; Modify `tools/tasks/test/exec.test.ts` | - | 1 | V1, V2 |
| T2 Inbox: a waiting run is an approval ask card with Approve, counted and profile-scoped; docs | medium | mid | Modify `dg-inbox/mods/dg-inbox/items.js`; Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-inbox/tests/inbox.test.mjs`; Modify `dg-inbox/README.md`; Modify `dg-inbox/RECIPE.md` | - | 1 | V3, V4, V5, V6, V7 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-inbox-task-approvals.md` | T1, T2 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-inbox-task-approvals.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test tools/tasks/test && cmp tools/tasks/src/workflows.js dg-tasks/mods/dg-tasks/workflows.js && rg -q 'test\("a waiting approval step carries its message, and none without one' tools/tasks/test/workflows.test.ts && rg -q 'test\("a waiting run keeps the approval message on its step' tools/tasks/test/exec.test.ts && rg -q 'message\?: string' tools/tasks/src/history.ts && rg -q 'message: s\.message' tools/tasks/src/exec.ts
V2: herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs
V3: bun test dg-inbox/tests && rg -q 'test\("items: a waiting run is an approval ask with its step and message' dg-inbox/tests/inbox.test.mjs && rg -q 'test\("items: an approval stays shown and counted when seen; dismiss hides it' dg-inbox/tests/inbox.test.mjs && rg -q 'test\("items: an approval follows the profiles of its task folder' dg-inbox/tests/inbox.test.mjs && rg -q 'test\("items: a waiting run with no waiting step has no step id' dg-inbox/tests/inbox.test.mjs && rg -q 'test\("items: approvals come from the tasks source' dg-inbox/tests/inbox.test.mjs && rg -q 'export function waitingStep' dg-inbox/mods/dg-inbox/items.js && rg -q 'runs = \[\], notifs = \[\] \}' dg-inbox/mods/dg-inbox/items.js
V4: F=dg-inbox/mods/dg-inbox/main.js; herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && rg -q 'const approvalCard = \(i\) =>' $F && rg -q 'if \(i\.kind === "APPROVE"\) return approvalCard\(i\);' $F && rg -q 'if \(i\.group === "asks"\) return askCard\(i\);' $F && rg -q '"--retry-of", d\.runId, "--approve"' $F && rg -q 'this\.approving = new Map\(\)' $F && rg -q 'tasksOn\(exec, this\.runsOn, args\)' $F && rg -q '"Approve"' $F && rg -q '"Reject"' $F
V5: rg -q 'Task approvals' dg-inbox/RECIPE.md && rg -q -- '--approve' dg-inbox/RECIPE.md && rg -q 'herdr-tasks reject' dg-inbox/RECIPE.md && rg -q 'Approve' dg-inbox/README.md
V6: F=dg-inbox/mods/dg-inbox/main.js; bun test dg-inbox/tests && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && ! rg -q 'agentList' $F && rg -qF 'if (changed) cx.notify();' $F && ! rg -qF 'finally { this.scanning = false; cx.notify(); }' $F && rg -q 'tasksOn\(' $F && rg -q 'redraws only when' dg-inbox/RECIPE.md
V7: rg -q 'this\.answer\(c, \{ option: o\.n \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, \{ checked: c\.picks \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, \{ nav: "back" \}, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.answer\(c, c\.lastAnswer, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.dismiss\(i, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.markSeen\(i, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.markAllSeen\(unseen, \w+\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'run\("agent\.focus", \{ terminal: c\.address \}\)' dg-inbox/mods/dg-inbox/main.js && rg -q 'this\.open\(i\)' dg-inbox/mods/dg-inbox/main.js
```

The session runs checks with `bash -c` from the repo root. V6 is a verbatim copy of `plan-perf-resources` check 3 and V7 of `plan-visual-polish-explorer-skills-inbox` check 14; both passed at HEAD `13ef856` (planner, 2026-12-11). V1 and V2 pass only after T1; V3 to V7 only after T2.

## Decisions (full)

- **D1 Data source: the Inbox's own `herdr-tasks history` read.** The request's design was: dg-tasks publishes its waiting runs to a shared key that the Inbox reads and renders. dg-inbox already runs `history --limit 100` and `ls` every 30 s on the selected machine (`main.js:141-151`, timer `main.js:59`), and maps each run to the profiles of the spaces working in its task's folder (`items.js:74-78`, `main.js:480`). A waiting run is already in `this.runs`; today it renders as a plain `task-<id>` row "<name> waiting" in NEW FOR YOU (`items.js:110-117`: not failed or missed, so section 2). The request's design (dg-tasks publishes waiting runs to a shared key) was rejected: it duplicates data dg-inbox already has, needs a writer that runs while the Tasks panel is hidden (dg-tasks' refresh timers live in its panel view, `dg-tasks/mods/dg-tasks/main.js:206-208`, and whether a hidden panel's timers run is not decided in this repo: [UNVERIFIED], Manual 4 would show it), needs machine tagging (dg-tasks reads one machine, dg-inbox follows `space-folders.machine`), and a persisted shared value can be stale after a restart. The scoping rule is the task-run one, `profilesOfFolder` (folder to spaces to profiles), not `profileOfSpace`: a run has a folder, not a space.
- **D2 Item shape: group `"asks"`, kind `"APPROVE"`, key `approve-<run_id>-<step_id>`, section 0, tone `"blocked"`.** With group `"asks"` the existing rules do the work, unchanged: `rank` keeps section-0 asks even when seen (`items.js:128-134`), `needsYouCount` counts asks whether seen or not (`items.js:136`), so `inbox.count` and the dg-nav badge follow (`main.js:70-83`); `autoSeenItems` and `markAllSeen` skip asks (`items.js:144`, `main.js:444`); a dismissal hides only that card (`items.js:120`, `at >= i.time`). `profiles: folderProfiles(r.task)` gives the profile rule through `inProfile` (`items.js:125`), so the badge and the list stay consistent. The waiting run no longer makes a `task-<id>` row. Only a task's newest run counts as waiting: an older waiting run of the same task is skipped (history is newest first). The key differs from `task-<id>`, so a dismissal of the approval does not hide the run's later done/failed row. It appears under the `Asks` chip and `All`, not `Tasks`. It is gated by `settings.sources.tasks` (its data source; `loadRuns` returns nothing when that is off).
- **D3 Step id and message come from the run record.** `history` prints each run's `steps` (`tools/tasks/src/history.ts:34`, written by `exec.ts:167-170`), and the waiting one is `{id, status: "waiting", reason: "waiting for approval"}` (`workflows.js:228`). The approval step's `message` is only in the task definition (`workflows.js:11`); `ls` does not print steps (`cli.ts:112-116`). T1 adds `message` to that record (both `workflows.js` copies, which must stay byte-identical, and the history mapping in `exec.ts`). A run with no waiting step record has `stepId: null`: the card shows without Approve (Open Tasks and Dismiss only).
- **D4 Approve: the same CLI call as dg-tasks, on the run's machine.** `["run", d.task, "--from", d.stepId, "--retry-of", d.runId, "--approve"]` (as `dg-tasks/mods/dg-tasks/main.js:437-440`), through `tasksOn(exec, this.runsOn, args)` for a remote machine or `exec(this.bin, args)` here, like `seenRun` (`main.js:406`). The CLI checks the run is still waiting and detaches (`cli.ts:131-140`); the child appends `running` under the same run id (`cli.ts:68-70`). So after a successful call the card is hidden by a local `"sent"` mark for up to 60 s while the history may still say waiting, then `loadRuns` (after 1.5 s) drops marks of runs that no longer wait. A failure (for example `run <id> is not waiting` after an approval in Tasks) shows on the card, and `loadRuns` then removes the card when the run no longer waits. Approving adds a line to ANSWERED (`<task name> · Approved`); no decisions-log file (that log is per agent space).
- **D5 No Reject.** The engine has no reject, skip, cancel or dismiss for a waiting run: `--approve` is the only way on (`cli.ts:131-140`), and the `"cancelled"` status is declared (`history.ts:8`) but nothing writes it (ita-exp-3). Dismiss stays, and hides the card only.
- **D6 No new toast.** dg-tasks already notifies "<name> is waiting for approval" (`dg-tasks/mods/dg-tasks/main.js:318`); the Inbox adds none.

## Alternatives considered

- Shared key `tasks.waiting` published by dg-tasks (the request's design): rejected in D1 (duplicate source, unverified hidden-panel timers, machine tagging, staleness).
- Waiting runs as `group: "tasks"` rows in section 0: they would need exceptions in `rank`, `needsYouCount`, `autoSeenItems` and `markAllSeen`, and the row click (`markSeen`) would hide the card while it still waits.
- Inbox reads the approval message from the task store file or `ls`: `ls` has no steps, and reading `tasks.json` ties the Inbox to dg-tasks' store format and machine paths.
- A faster history poll or a folder watch for the history file: not needed for a first version (Open question 2); dg-tasks' `watchFolder` is local-only.

## Non-goals

- A Reject or Skip action, or any new engine status or flag.
- Changes to dg-tasks' panel, its toast, or its Approve.
- A new shared key, or a change to `inbox.count` or dg-nav.
- Settings changes (no new source toggle).

## Risks

- Up to 30 s delay both ways (D1, Open question 2).
- Runs that were already waiting have no `message`; the card says "Waiting for approval".
- `history --limit 100` (`main.js:146`): a waiting run older than the newest 100 runs is not listed [ACK]; Manual 1 uses a fresh run.
- The scheduler daemon runs scheduled tasks in-process (`tools/tasks/src/daemon.ts:72`), so scheduled runs record `message` only after it restarts [UNVERIFIED: Manual 7].
- The waiting step's `message` is persisted in `history.jsonl` and printed by `history`; it is the person's own task text, no new exposure.
- A dismissed approval card comes back after `retentionDays` (14) while its run still waits, because the engine has no reject; accepted: it is a reminder of a run that never went on. Also an approval whose task was deleted or changed shows the Approve error and stays until the run is replaced (newest-run rule) or dismissed.

## Rollback

Revert the branch's commits (or do not merge). `message` is an additive field: older readers ignore it, and history lines written with it stay valid.

## Context

- `dg-inbox/mods/dg-inbox/items.js:74-78` `profilesOfFolder`; `:89` `buildItems` signature; `:110-117` tasks loop; `:120` dismissal rule; `:125` `inProfile`; `:128-134` `rank`; `:136` `needsYouCount`; `:144` `autoSeenItems`; `:221` `forMachine` (runs pass through).
- `dg-inbox/mods/dg-inbox/main.js:36-37` init of `runs`/`runsOn`; `:59` 30 s `loadRuns` timer; `:63-83` `publishCount` and `inbox.count`; `:141-151` `loadRuns`; `:326-368` `answer`/`deliver`/`must`; `:406` `seenRun`; `:437-441` `dismiss`; `:457-469` `open`; `:475-484` `items`; `:503` `kindIcon` (`WC + "clock.svg"`); `:505-561` `askCard`; `:563-577` `row`.
- `dg-inbox/mods/dg-inbox/counts.js:5-7` `inboxCounts`.
- `dg-inbox/tests/inbox.test.mjs:5` imports; `:133-148` fixtures; `:150-185` item tests.
- `tools/tasks/src/workflows.js:11` step fields (`message?`); `:221-230` approval step; `:228` waiting record.
- `tools/tasks/src/exec.ts:167-170` history step mapping.
- `tools/tasks/src/history.ts:8` statuses; `:34` `steps` type.
- `tools/tasks/src/cli.ts:63-80` `runNow`; `:126-141` `run` with `--approve` checks and detach.
- `tools/tasks/test/workflows.test.ts:202-226` approval tests; `tools/tasks/test/exec.test.ts:225-243`.
- `dg-tasks/mods/dg-tasks/main.js:206-208` timers; `:318` toast; `:357-359` `waitingRun`; `:437-440` `approve`.
- `dg-inbox/mods/dg-inbox/machine-io.js:87` `tasksOn`.

The code blocks in T2 use helpers of dg-inbox `main.js` and `items.js` (`sleep`, `saveState`, `state.answered`, `bin`, `runsOn`, `tasksOn`, `iconButton`, `button`, `cardRow`, `tile`, `tag`, `since`, `toneColor`): before writing, T2 reads their definitions and imports in those two files; where a real signature differs from the block, follow the real one.

## Task detail

### T1 Engine records the approval message

1. `tools/tasks/src/workflows.js:228`, replace the line with:
   `          records[i] = { id: step.id, status: "waiting", reason: "waiting for approval", ...(String(step.message ?? "").trim() ? { message: String(step.message).trim() } : {}) };`
   Then `cp tools/tasks/src/workflows.js dg-tasks/mods/dg-tasks/workflows.js` (the copies must stay byte-identical).
2. `tools/tasks/src/exec.ts:168`: `      id: s.id, status: s.status, exit_code: s.result?.exit_code, reason: s.reason, message: s.message,`
3. `tools/tasks/src/history.ts:34`: add `message?: string` to the step type: `steps?: { id: string; status: string; exit_code?: number; tail?: string; reason?: string; message?: string }[];`
4. `tools/tasks/test/workflows.test.ts`, inside `describe("approval steps"` (after the test "an approval step stops the run as waiting"):
   ```ts
   test("a waiting approval step carries its message, and none without one", async () => {
     const res = await runWorkflow(steps, exec);
     expect(res.steps[1]).toMatchObject({ id: "s2", status: "waiting", message: "ship it?" });
     const bare = await runWorkflow(assignIds([cmd("a"), approval(), cmd("b")]), exec);
     expect(bare.steps[1].message).toBeUndefined();
   });
   ```
5. `tools/tasks/test/exec.test.ts`, inside `describe("approval steps"` (after "a waiting workflow resumes with approve"):
   ```ts
   test("a waiting run keeps the approval message on its step", async () => {
     const first = await executeTask(wf());
     expect(first.steps?.[1]).toMatchObject({ id: "s2", status: "waiting", message: "go on?" });
   });
   ```
Do not add quoted strings with the word "set" to `exec.ts` or `history.ts` (`plan-workflow-canvas` check 5). Run V1 and V2 last.

### T2 Inbox approval card

`items.js`:
1. After `profilesOfFolder` (`items.js:78`), add:
   ```js
   /** The step a waiting run stopped at, and the approval step's message, from the run's step records (null when it has none). */
   export function waitingStep(run) {
     const s = (Array.isArray(run?.steps) ? run.steps : []).find((x) => x?.status === "waiting");
     return { stepId: typeof s?.id === "string" ? s.id : null, message: str(s?.message, "") || null };
   }
   ```
2. In the tasks loop (`items.js:111-112`), right after `if (r.status === "running" || r.status === "skipped") continue;`, add:
   ```js
      // A run waiting at an approval step is an ask: NEEDS YOU NOW until it is approved or dismissed, seen or not.
      if (r.status === "waiting") {
        const { stepId, message } = waitingStep(r);
        // Only the task's newest run counts: an earlier entry of the same task (history is newest first) supersedes this waiting one.
        if (runs.slice(0, runs.indexOf(r)).some((x) => x.task === r.task)) continue;
        out.push({ key: `approve-${r.run_id}-${stepId}`, group: "asks", section: 0, kind: "APPROVE", tone: "blocked", title: r.name ?? r.task, body: message ?? "Waiting for approval", time: toMs(r.at), profiles: folderProfiles(r.task), data: { runId: r.run_id, task: r.task, name: r.name ?? r.task, stepId, message } });
        continue;
      }
   ```
   Keep `forMachine`'s signature line unchanged (`runs = [], notifs = [] }`, pinned by other plans).

`main.js`:
3. Line 4: `// It is a read layer over the other mods, except for answering an agent and approving a task run that waits at an approval step. It runs nothing on open; the only model call is the`
4. In `init`, after `this.runsOn = null;`: `    this.approving = new Map(); // approval key (`approve-<run id>-<step id>`) -> { state: "sending" | "sent" | "failed", error?, at? } for the Approve buttons`
5. In `loadRuns`, after `if (r.code === 0) this.runs = JSON.parse(r.stdout);`:
   ```js
      // An approval mark is forgotten once its run no longer waits (items.js `pruneMarks`).
      pruneMarks(this.runs, this.approving);
   ```
6. After `async must(r) {...}` (`main.js:368`), add:
   ```js
  // ---- approving a task run ----

  // Approve continues a run that waits at an approval step, on the machine its history was read from (as `seenRun` does).
  // The CLI detaches, so the history can still say "waiting" for a moment: a fresh "sent" mark hides the card (see items()).
  approve(item, cx) {
    const d = item.data;
    if (!d.stepId || this.approving.get(item.key)?.state === "sending") return;
    this.approving.set(item.key, { state: "sending" });
    cx.notify();
    cx.spawn(async (cx) => {
      const args = ["run", d.task, "--from", d.stepId, "--retry-of", d.runId, "--approve"];
      try {
        await this.must(this.runsOn ? await tasksOn(exec, this.runsOn, args) : await exec(this.bin, args));
        this.approving.set(item.key, { state: "sent", at: Date.now() });
        this.state.answered = [...this.state.answered, { at: Date.now(), agent: "herdr-tasks", space: d.name, question: d.message ?? "Approval", answer: "Approved" }].slice(-100);
        this.saveState();
        cx.notify();
        await this.sleep(1500);
      } catch (e) {
        this.approving.set(item.key, { state: "failed", error: String(e?.message ?? e).slice(0, 200) });
      }
      await this.loadRuns(); // a run approved elsewhere no longer waits: its card goes
      cx.notify();
    });
  }
   ```
7. In `items()`, pass `runs: this.runs.filter((r) => !sentApproval(r, this.approving, Date.now()))` to `forMachine` instead of `runs: this.runs`, and add the method next to `approve`:
   ```js
  // items.js, both exported pure functions: `sentApproval` is true while an Approve went through less than 60 s ago and the history has not caught up yet; `pruneMarks` drops marks whose run no longer waits.
  export function sentApproval(run, marks, now) { const a = marks.get(`approve-${run.run_id}-${waitingStep(run).stepId}`); return run.status === "waiting" && a?.state === "sent" && now - a.at < 60_000; }
  export function pruneMarks(runs, marks) { const live = new Set(runs.filter((r) => r.status === "waiting").map((r) => `approve-${r.run_id}-${waitingStep(r).stepId}`)); for (const k of [...marks.keys()]) if (!live.has(k)) marks.delete(k); }
   ```
8. In `render`, after `askCard` (`main.js:561`), add:
   ```js
    // A task run waiting at an approval step (items.js): Approve continues it. No Reject: herdr-tasks has none; Dismiss only hides the card.
    const approvalCard = (i) => {
      const d = i.data;
      const a = this.approving.get(i.key);
      const busy = a?.state === "sending";
      const col = v_flex().flex_1().min_w(0).gap(4);
      col.child(h_flex().gap(8).items_center()
        .child(div().flex_1().min_w(0).truncate().font_medium().child(i.title))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(since(i.time)))
        .child(iconButton(t, `${i.key}-tasks`, WC + "clock.svg", "Open Tasks", () => run("dg-nav.view:tasks"), { disabled: busy }))
        .child(iconButton(t, `${i.key}-dismiss`, WC + "x.svg", "Dismiss", (x) => this.dismiss(i, x), { disabled: busy })));
      col.child(h_flex().gap(8).items_center().text_size(11).text_color(t.dim)
        .child(tag(t, i.kind, toneColor(i.tone)))
        .when(Boolean(d.stepId), (el) => el.child(div().child(`step ${d.stepId}`))));
      col.child(div().text_size(12).text_color(t.foreground).child(i.body));
      if (a?.error) col.child(div().text_size(11.5).text_color(t.ansi1).child(a.error));
      if (d.stepId) col.child(h_flex().mt(2).gap(6).child(button(t, `${i.key}-approve`, busy ? "Approving…" : "Approve", (x) => this.approve(i, x), { kind: "primary", off: busy })));
      return cardRow(t, i.key, { hover: false }).items_start().child(tile(t, WC + "clock.svg", toneColor(i.tone))).child(col);
    };
   ```
9. In `row` (`main.js:563-564`), insert before `if (i.group === "asks") return askCard(i);` the line `      if (i.kind === "APPROVE") return approvalCard(i);`. Keep every existing call form pinned by V7.

Docs:
10. `dg-inbox/RECIPE.md`: add the bullet under `## How it behaves`: `- **Task approvals**: a run of \`herdr-tasks history\` with status \`waiting\` is an ask card (kind APPROVE, key \`approve-<run id>-<step id>\`, profile from its task's folder like other task runs). Approve runs \`herdr-tasks run <task> --from <step> --retry-of <run> --approve\` on the run's machine; there is no Reject (herdr-tasks has none), so Dismiss only hides the card. The card shows the approval step's message when the run recorded one.`
11. `dg-inbox/README.md`: add the line as a bullet under `## Usage`: `- Task runs waiting at an approval step show as cards in Needs you now, with Approve (no Reject: Dismiss only hides the card).`

Tests: see the Tests section. Run V3 to V7 last.

## Tests

- T1: `workflows.test.ts` "a waiting approval step carries its message, and none without one" (happy path plus the no-message edge case); `exec.test.ts` "a waiting run keeps the approval message on its step" (the message survives the history mapping). The existing approval tests still pass (V1, V2).
- T2, in `dg-inbox/tests/inbox.test.mjs` (import `waitingStep` and `autoSeenItems` if needed), with the fixture `const waiting = { run_id: "r9", task: "deploy", name: "Deploy", status: "waiting", at: "2026-12-10T10:00:00Z", steps: [{ id: "s1", status: "done" }, { id: "s2", status: "waiting", reason: "waiting for approval", message: "Ship it?" }, { id: "s3", status: "skipped", reason: "waiting for approval" }] };`:
  - "items: a waiting run is an approval ask with its step and message": item `approve-r9-s2` has group `asks`, section 0, kind `APPROVE`, body `Ship it?`, `data.stepId` `s2`, `data.task` `deploy`; there is no `task-r9` item.
  - "items: an approval stays shown and counted when seen; dismiss hides it": with `state.seen["approve-r9-s2"]` set, `rank` still lists it, `needsYouCount` is 1 and `autoSeenItems` does not include it; with `state.dismissed["approve-r9-s2"]` set at or after its time, `rank` hides it and the count is 0.
  - "items: an approval follows the profiles of its task folder": `folderProfiles: () => ["work"]`: `needsYouCount(items, "work")` is 1, `needsYouCount(items, "personal")` is 0, `needsYouCount(items)` is 1; with `folderProfiles: () => null` it counts under any profile.
  - "items: a waiting run with no waiting step has no step id" (edge): a waiting run without `steps`: `data.stepId` is null and the body is `Waiting for approval`.
  - "items: approvals come from the tasks source" (edge): `normalizeSettings({ sources: { tasks: false } })` gives no `approve-r9-s2` item.
  - "items: a superseded waiting run gives no approval card": two runs of task `deploy`, the older `waiting`, the newer `done`: no `approve-` item.
  - "sentApproval and pruneMarks": a mark younger than 60 s hides the card; an older mark does not; a mark for another step of the same run does not hide it; `pruneMarks` drops marks whose run no longer waits.
- The existing 49 dg-inbox tests stay green (V3, V6).

## Manual steps

Validated by build/tests only, NOT tested live. After `./install.sh dg-inbox dg-tasks` on the branch and a Herdr restart:
1. (Prerequisites: the herdr-tasks link and the scheduler restart come first.) In Tasks, make a workflow: command `echo a`, approval step with message `Ship it?`, command `echo b`; run it. Within 30 s the Inbox shows an APPROVE card titled with the task name, `step s2`, body `Ship it?`, in NEEDS YOU NOW; the nav Inbox badge goes up by one.
2. Press Approve: the button reads "Approving…", the card goes; Tasks shows the run continuing and then done; ANSWERED shows `<task> · Approved`; the badge goes down.
3. With the task's folder used by a space of profile A, switch to profile B: the card is hidden and "1 more in other profiles" shows; switch back: it is there.
4. Start another waiting run and approve it in the Tasks panel: within 30 s the Inbox card goes. Repeat, but press Approve in the Inbox before it refreshes: the card shows `run <id> is not waiting`, then goes.
5. Dismiss a card: it goes, and the run still waits in Tasks.
6. Select a remote machine with a waiting run: Approve continues it on that machine.
7. Restart the scheduler (`./install.sh dg-tasks` re-installs its service) [UNVERIFIED], let a scheduled workflow with an approval step wait: its card shows the message.
8. Look at the card in dark and light themes.

## Todo

- [x] T1 Engine records the approval message (V1, V2)
- [x] T2 Inbox approval card, Approve, count, profile (V3, V4, V6, V7)
- [x] T2 Inbox docs (V5)
- [ ] Manual 1-8 checked live

## As built

- T2: `sentApproval`, `pruneMarks` and a small `approvalKey(run)` live in `items.js` (imported by `main.js`), as D-step 7's comment says, not in `main.js`. `pruneMarks(runs, marks)` takes no `now`.
- T1: none. Workers ran at planned tiers, no escalations. Tests: dg-inbox 56, tools/tasks 149, dg-tasks 26 pass.
- Later: plan-inbox-task-reject added Reject; its check 4 now requires "Reject" in main.js and its check 5 reads the new RECIPE text.

Planner: opus/high, ~178k tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/8/5 (round 1 only)

## Baseline
```text
13ef8562327e69ec1123677344c45b26c8a451ca
?? docs/tasks/plan-inbox-task-approvals.md
```
