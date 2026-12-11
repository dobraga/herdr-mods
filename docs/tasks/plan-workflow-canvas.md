# Plan: Every task is a workflow, drawn and edited as a node graph

Status: checks V1-V22 and owns pass on 2026-12-11; validated by checks only, NOT tested live.

## Goal

Every task is a workflow (a trigger plus steps) run by one engine in `herdr-tasks`. Old tasks load intact; Detail shows a node graph; New and Edit open an editor tab.

## Approach

- Old tasks load as workflows, saved back after a backup; a one-off rewrite misses `own`-synced tasks.
- One run path: commands and prompts are one-step workflows, run in place when referenced.
- Approval: the run waits, survives restarts, and Approve continues it once.
- Side-by-side steps (Gate): up to 3 per layer.
- Editor tab: canvas with "+" buttons, side panel, problems on nodes; no drag.

## Steps

- T1 Every task loads as a workflow; one run path
- T2 Approval continues its run; side by side, run-once, scripts
- T3 Panel: labels, canvas, step reasons, Approve, scripts
- T4 Workflow editor in a tab, problems marked on nodes
- T5 Skill speaks of workflows
- T6 (verify row)

## Tests

- V1 Scheduler tests pass.
- V2 Tasks check and tests pass.
- V3 One engine file.
- V4 No "set" in panel strings.
- V5 One run path.
- V6 Old tasks load.
- V7 Approval waits, survives restarts, continues once.
- V8 Side by side works.
- V9 Run-once trigger.
- V10 Script runs.
- V11 Panel migration, backup.
- V12 Canvas model, reasons.
- V13 Canvas wired.
- V14 Tab runs, labels.
- V15 Editor tab, node problems.
- V16 Editor side panel.
- V17 Docs, per-step timeout.
- V18 List look kept.
- V19 Machine follow kept.
- V20 Form helpers kept.
- V21 Handlers kept.
- V22 Skill updated.
- Manual: canvas, dark and light.
- Manual: Approve a waiting run.
- Manual: old tasks load and save.
- Manual: editor tab.
- Manual: remote machine.
- Manual: restart the scheduler.

## Risks

- An old `herdr-tasks` fails workflows until reinstalled or restarted.
- Side-by-side agents share a worktree.
- Lines use percent coordinates [UNVERIFIED: Manual 1].
- Script ▶ runs headless, with timeout.
- Two Approve clicks at once can both pass.

## Open questions

- Gate: Side-by-side steps run at once (two agents). Keep, or drop (delete V8, trim V16)?
- M1: `run-inline` contradicts the detected-script change. Keep it (D8, V10, T2, T3) or drop it (scripts open a terminal tab; delete D8, V10, `inline.test.ts`, V14's `runScript` parts)? Default: keep.
- M6: dg-inbox shows a `waiting` run as done (`dg-inbox/mods/dg-inbox/items.js:111-114`), so nobody is called to act. Add an accent tone for `waiting` in dg-inbox, or accept only the toast and panel? Default: accept.
- Drop `--approve` (retry from an approval step approves)? Default: keep.
- Script ▶ runs as a background workflow? Default: yes.
- New branch `feat/workflows`? Default: yes.
- Automatic retries, approval timeout or Reject, per-step timeouts? Default: none.
- Save step results as they finish (resume, live dots)? Default: no.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`, symlinked into `~/.config/herdr-app/mods/`; Tasks = the `dg-tasks` mod (panel); `herdr-tasks` = the bun scheduler CLI and daemon in `tools/tasks` (`~/.local/bin/herdr-tasks` links to `tools/tasks/bin/herdr-tasks`); workflow = a saved task `{kind: "workflow", steps, schedule}`, the only kind after this plan; trigger = what starts a workflow, stored as `schedule`: `null` (manual), `{cron}` or `{at}` (once, ISO time); step = one entry of `steps`: `command` (`command`, `cwd`), `prompt` (`prompt`, `agent`, `model`, `effort`, `permission`), `task` (reference `ref` to another saved workflow, optional `input`), `approval` (`message`), plus `when`, `onFailure`, `parallel`; legacy kinds = the stored task kinds `command`, `script`, `prompt`, `set` from before this plan, and step kind `set` (nested); one-step workflow = a workflow whose only step is a `command` or `prompt` step (`soleStep`); layer = steps that run together (a step plus the side-by-side steps after it); side-by-side step = a step with `parallel: true`; approval step = a step that stops the run as `waiting` until approved; engine = `workflows.js` (today `sets.js`), the pure validate/migrate/run module, one copy in `tools/tasks/src` and one in the mod; store = `~/.config/herdr-app/data/tasks/tasks.json` (`{version: 1, folders: {<folder>: [task]}, pins}`); history = the run records of `herdr-tasks history` (`this.runs`, newest first, `main.js:135`); retry = `herdr-tasks run <id> --from <step> --retry-of <run>` (`cli.ts:108-113`); inline run = `herdr-tasks run-inline '<task json>'`, a run of an unsaved workflow (used for detected scripts); detected script = an entry found in package.json, Makefile, justfile or pyproject (`detect.js`), never stored; canvas = the node-graph view of a workflow (read-only in Detail, editable in the editor); editor = the Tasks mod opened in its own tab with `props().editor` set; side panel = the editor's right column that edits the selected node; `own` = `herdr-tasks own`, by which a mod syncs the tasks it owns (`tasks.ts:83-143`); `paint_path` = `window.paint_path(path, color)` with `PathBuilder` (`gpui-kit.d.ts:20425-20440, 20530`); `FORCE_FALLBACK` = a constant in `main.js` that turns `paint_path` off; gpui-kit / gpui-base = Herdr's UI toolkit imports; `herdr-app check <dir>` = Herdr's mod validator; `run(cmd, args)` = Herdr's command call (`~/.config/herdr-app/herdr.d.ts:55-80`, `tab.new {mod, props}` opens a tab whose only pane is a mod); `props()`, `panes()` = Herdr functions (`herdr.d.ts:253-254, 521-527`); lucide = the icon set of the workspace-chrome icons; `WC` = `"mods/workspace-chrome/"` (`main.js:72`); `kindIcon`, `iconButton`, `runPill`, `section`, `meta`, `pills`, `segmented`, `dropdown`, `formCard`, `fieldFrame`, `pickModel`, `pickEffort`, `pickScript`, `preview`, `act`, `edit`, `retryFrom`, `runInTab`, `runRow` = existing panel helpers in `dg-tasks/mods/dg-tasks/main.js`; `human(cron)` = preset name or raw cron (`main.js:76`); RECIPE = `dg-tasks/RECIPE.md`; dotfiles = the second repo `/home/dobraga/src/dotfiles` (herdr-tasks skill; `~/.claude/skills/herdr-tasks` links there); openbot = the design the rail redesign copies, with mockups in `docs/mockups/openbot-rail.html`; reference picture = openbot's "Workflows" card (Trigger "Every Monday at 9:00", four agent cards in two layers of two, Approval "Post the report?" with Approve, dashed lines); plan-powertools-learnings, plan-machine-follow, plan-visual-polish-explorer-skills-inbox, plan-tasks-detail-look, plan-exec-limit, plan-perf-resources, plan-openbot-top5, plan-panel-style = other plans in `docs/tasks/`. Gate = an open question the person must answer before execution starts. workflowbuilder = `synergycodes/workflowbuilder`, a web node-graph workflow editor; Temporal = `temporalio/temporal`, a durable workflow engine (both research sources only, nothing installed); orphan = a history run still `running` (`orphans`, `tools/tasks/src/history.ts:77`), closed as failed by the daemon at start and on its 30 s tick (`tools/tasks/src/daemon.ts:62-63, 88`); results file = `<state>/runs/<run-id>.json`, a run's step results, worktree and branch (`daemon.ts:103-111`), read by a retry; `problemsByNode` = the `graph.js` helper of D11 that maps validation problems to canvas nodes.

## Scope

Repo `/home/dobraga/src/herdr-mods`, new branch `feat/workflows` from `main` at `fdc5e7c` (T1 runs `git switch -c feat/workflows`). Second repo `/home/dobraga/src/dotfiles`, branch `master`, edited by T5 and left uncommitted. Five worker tasks, all serial.

Changed ranges (line numbers at `fdc5e7c`):

- `tools/tasks/src/sets.js` (1-173): `git mv` to `tools/tasks/src/workflows.js`, edited per D1-D6. `dg-tasks/mods/dg-tasks/workflows.js` is created by `cp` (T1, T2), `dg-tasks/mods/dg-tasks/sets.js` deleted by T3. Behaviour change: yes.
- `tools/tasks/src/tasks.ts:1-58, 64-65, 83`: kind unions, `parseTasks` migrates, `scheduledTasks` counts `at`, `MANAGED_FIELDS` gains `steps`. Behaviour change: yes.
- `tools/tasks/src/exec.ts:1-178`: one run path (the command-only branch `:162-176` goes), inlining of referenced one-step workflows, approval and layers, `waiting`. Behaviour change: yes.
- `tools/tasks/src/cli.ts:2-16, 74-75, 80-125`: help, `--approve`, `run-inline`. Behaviour change: yes.
- `tools/tasks/src/history.ts:8, 29, 33`: `Status` gains `waiting`. Behaviour change: yes.
- `tools/tasks/src/schedule.ts:10-16, 60-108` and `tools/tasks/src/scheduler.ts:41-43`: `at` triggers. Behaviour change: yes.
- `dg-tasks/mods/dg-tasks/store.js:1-13, 38-44`: `parseStore` migrates; `needsBackup`; `scheduled` counts `at`. Behaviour change: yes.
- `dg-tasks/mods/dg-tasks/main.js`: T3 `:9-18` imports, `:791, :912, :936` schedule text, `:65-76` constants, `:262-285` `announce`, `:306` `isScheduled`, `:318-338` `saveStore` backup, `:339-390` run paths, `:758-800` status colour/text and filters, `:854-915` rows, `:916-1021` `renderDetail`, new `approve`, `renderCanvas`, `runScript`; T4 `:132-200` `init`/`render` editor mode, `:392-472` `edit`/`stepEditor`/`stepsOut`/`pickable`, `:540-596` `preview`/`save`, `:738-750` header, `:1039-1153` form replaced by `renderEditor`/`renderSide`. Behaviour change: yes.
- Tests: `tools/tasks/test/sets.test.ts` → `workflows.test.ts`; `exec.test.ts`, `owned_specs.test.ts`, `schedule.test.ts` and `tools/tasks/test/scheduler.test.ts` edited; `tools/tasks/test/history_runner.test.ts` gains one test after `:31` (behaviour change: no); new `tools/tasks/test/inline.test.ts`, `tools/tasks/test/approve.test.ts`, `dg-tasks/tests/migrate.test.mjs`, `dg-tasks/tests/graph.test.mjs`.
- New `dg-tasks/mods/dg-tasks/graph.js`, `workflow.svg`, `zap.svg`, `user-check.svg`.
- Docs: `dg-tasks/README.md`, `dg-tasks/RECIPE.md` (T4); dotfiles `skills/herdr-tasks/SKILL.md`, `evals/triggers.jsonl` (T5). Behaviour change: no.
- Not touched: `dg-inbox` (a waiting run already shows there, `dg-inbox/mods/dg-inbox/items.js:112-114`), `daemon.ts`, `service.ts`, `import.ts` (it keeps writing kind `prompt`, which loads as a workflow), `machine-io.js`, `scope.js`, `detect.js`, `docs/tasks/plan-session-hibernate.spec.md`.

Prerequisites: branch start point `git switch -c feat/workflows main`. `main` is `fdc5e7c` (`git rev-parse --short main`, re-checked 2026-12-11 in the amendment round; the working tree was then on `feat/openbot-top5` at `92175e7`, 27 commits ahead of `main`, `git log --oneline main..HEAD | wc -l`). `git status --short` is empty for every owned path; `tools/tasks/test/approve.test.ts` does not exist. Dirty files that are not owned: `docs/tasks/plan-session-hibernate.spec.md` (M), and untracked `docs/research/`, `docs/tasks/archive/2026-12-remote-media-preview.md`, `docs/tasks/plan-openbot-top5.md` and this plan. Dotfiles HEAD `d81d05d`, `master`, `git status --short skills/herdr-tasks` empty. Tools on PATH: `bun`, `herdr-app`, `rg`, `cmp`, `git`, `python3`. Baseline 2026-12-11 (planner): `bun test tools/tasks/test` 114 pass, 0 fail, 12 files; `bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs` 13 pass, 0 fail; `herdr-app check dg-tasks/mods/dg-tasks` prints `check passed`. V18-V21 pass on the baseline (planner, 2026-12-11). Stored tasks with kind `set` on this machine: 0 (`grep -c '"kind": "set"' ~/.config/herdr-app/data/tasks/tasks.json`, 2026-12-11). `dg-skills/mods/dg-skills/tasks.json` owns 2 tasks of kind `command` (`grep -o '"kind": *"[a-z]*"'`). Open plans naming an owned path: (1) `plan-powertools-learnings` (checks pass, open): check 2 is copied verbatim as V18. (2) `plan-machine-follow` (open): check 15 is copied as V19. (3) `plan-visual-polish-explorer-skills-inbox` (open): checks 18 and 19 are copied as V20 and V21. They pin the form helper names (`this.segmented("kind"`, `this.segmented("when"`, `pickModel(f, v, cx)`, `pickEffort(f, v, cx)`, `pickScript(f, sc, cx)`, `f.steps.splice(i, 1)`, `this.preview(cx)`, ``rm-${e.id}``, RECIPE "Form view"). The editor keeps them (D11), so those plans' checks keep passing. (4) `plan-tasks-detail-look` (open): covered by V2, V20 and V21. Its check 6 pins RECIPE wording (`**Detail view:**.*code card`, `trash.svg`, `pause.svg`, `chevron-left`, `tooltip`, `` `settings` ``), which T4 keeps. (5) `plan-exec-limit` (draft) names `main.js:223,240,492` as a later follow-up; not owned. (6) `plan-perf-resources` check 7 runs `bun test dg-tasks/tests` and pins `detect.js`, which is untouched. (7) `plan-openbot-top5` (draft) leaves `dg-tasks` untouched. (8) `plan-panel-style` (checks pass) landed on `feat/openbot-top5`, not on `main` (`git cat-file -e main:dg-tasks/mods/dg-tasks/look.js` fails, 2026-12-11). There it adds `dg-tasks/mods/dg-tasks/look.js`, the import `import { panel } from "./look.js";` after `main.js:12` and the root `panel(t, { id: "tasks" })` in `render` (`main.js:605`), plus README and RECIPE lines; its V3 pins those two strings and runs `bun test dg-tasks/tests` and `herdr-app check`. This plan branches from `main`, where neither string exists. T3 and T4 do not rewrite the list root line (editor mode returns `renderEditor` before it), so a later merge keeps both; the merge, not this plan, re-runs plan-panel-style V3.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Engine file, migration of every legacy kind, one run path, `own` syncs steps | medium | mid | Delete `tools/tasks/src/sets.js`; Create `tools/tasks/src/workflows.js`; Create `dg-tasks/mods/dg-tasks/workflows.js`; Modify `tools/tasks/src/tasks.ts`; Modify `tools/tasks/src/exec.ts`; Modify `tools/tasks/src/cli.ts`; Modify `tools/tasks/src/history.ts`; Delete `tools/tasks/test/sets.test.ts`; Create `tools/tasks/test/workflows.test.ts`; Modify `tools/tasks/test/exec.test.ts`; Modify `tools/tasks/test/owned_specs.test.ts` | - | 1 | V1, V2, V5, V6, V18, V19, V20, V21 |
| T2 Approval (continues its own run, once), side-by-side steps, `at` trigger, `--approve`, `run-inline` | high | mid | Modify `tools/tasks/src/workflows.js`; Modify `dg-tasks/mods/dg-tasks/workflows.js`; Modify `tools/tasks/src/tasks.ts`; Modify `tools/tasks/src/exec.ts`; Modify `tools/tasks/src/cli.ts`; Modify `tools/tasks/src/history.ts`; Modify `tools/tasks/src/schedule.ts`; Modify `tools/tasks/src/scheduler.ts`; Modify `tools/tasks/test/workflows.test.ts`; Modify `tools/tasks/test/exec.test.ts`; Modify `tools/tasks/test/schedule.test.ts`; Modify `tools/tasks/test/scheduler.test.ts`; Modify `tools/tasks/test/history_runner.test.ts`; Create `tools/tasks/test/inline.test.ts`; Create `tools/tasks/test/approve.test.ts` | T1 | 2 | V1, V2, V5, V7, V8, V9, V10 |
| T3 Panel read side: migration and backup, labels, read-only canvas with step reasons, Approve, waiting, scripts and single-command tab runs | high | mid | Delete `dg-tasks/mods/dg-tasks/sets.js`; Modify `dg-tasks/mods/dg-tasks/store.js`; Modify `dg-tasks/mods/dg-tasks/main.js`; Create `dg-tasks/mods/dg-tasks/graph.js`; Create `dg-tasks/tests/migrate.test.mjs`; Create `dg-tasks/tests/graph.test.mjs`; Create `dg-tasks/mods/dg-tasks/workflow.svg`; Create `dg-tasks/mods/dg-tasks/zap.svg`; Create `dg-tasks/mods/dg-tasks/user-check.svg` | T2 | 3 | V2, V3, V4, V11, V12, V13, V14, V18, V19, V20, V21 |
| T4 Editor in its own tab: canvas with "+" buttons, side panel, problems on their node, New = trigger + one empty step; docs | medium | strong | Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-tasks/mods/dg-tasks/graph.js`; Modify `dg-tasks/tests/graph.test.mjs`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md` | T3 | 4 | V2, V3, V4, V12, V13, V15, V16, V17, V18, V19, V20, V21 |
| T5 Skill: workflows, triggers, approval, side by side, `--approve`, `run-inline` | low | cheap | Modify `/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md`; Modify `/home/dobraga/src/dotfiles/skills/herdr-tasks/evals/triggers.jsonl` | T4 | 5 | V22 |
| T6 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-workflow-canvas.md` | T1, T2, T3, T4, T5 | 6 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-workflow-canvas.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test tools/tasks/test && test ! -e tools/tasks/test/sets.test.ts && test -f tools/tasks/test/workflows.test.ts && test ! -e tools/tasks/src/sets.js
V2: herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs
V3: cmp dg-tasks/mods/dg-tasks/workflows.js tools/tasks/src/workflows.js && test ! -e dg-tasks/mods/dg-tasks/sets.js && rg -q 'from "\./workflows\.js"' dg-tasks/mods/dg-tasks/main.js && rg -q 'from "\./workflows\.js"' dg-tasks/mods/dg-tasks/store.js
V4: ! rg -q '["\x60][^"\x60]*\b[Ss]ets?\b' dg-tasks/mods/dg-tasks/main.js dg-tasks/mods/dg-tasks/store.js dg-tasks/mods/dg-tasks/graph.js && ! rg -q 'const KINDS' dg-tasks/mods/dg-tasks/main.js && rg -q '\["workflow", "Workflows"\]' dg-tasks/mods/dg-tasks/main.js && rg -q 'mods/dg-tasks/workflow\.svg' dg-tasks/mods/dg-tasks/main.js && test -f dg-tasks/mods/dg-tasks/workflow.svg
V5: ! rg -q '["\x60][^"\x60]*\b[Ss]ets?\b' tools/tasks/src/tasks.ts tools/tasks/src/exec.ts tools/tasks/src/cli.ts tools/tasks/src/history.ts tools/tasks/src/schedule.ts tools/tasks/src/scheduler.ts && cmp dg-tasks/mods/dg-tasks/workflows.js tools/tasks/src/workflows.js && ! rg -q 'sync-mod' tools/tasks/src/workflows.js && rg -q 'from "\./workflows\.js"' tools/tasks/src/exec.ts && ! rg -q 'kind === "(command|script|prompt|set)"' tools/tasks/src/exec.ts && ! rg -q 'the task has no command' tools/tasks/src/exec.ts && rg -q '"steps"' tools/tasks/src/tasks.ts
V6: bun test tools/tasks/test/workflows.test.ts tools/tasks/test/exec.test.ts tools/tasks/test/owned_specs.test.ts && rg -q 'test\("a stored set loads as a workflow' tools/tasks/test/workflows.test.ts && rg -q 'test\("a stored command loads as a one-step workflow' tools/tasks/test/workflows.test.ts && rg -q 'test\("a stored prompt loads as a one-step workflow' tools/tasks/test/workflows.test.ts && rg -q 'test\("a one-step command workflow runs through the workflow engine' tools/tasks/test/exec.test.ts && rg -q 'test\("a referenced one-step prompt runs in place with its input' tools/tasks/test/exec.test.ts && rg -q 'test\("an owned command task loads as a workflow after a panel save' tools/tasks/test/owned_specs.test.ts && rg -q 'migrateTask' tools/tasks/src/tasks.ts
V7: bun test tools/tasks/test/workflows.test.ts tools/tasks/test/exec.test.ts tools/tasks/test/approve.test.ts tools/tasks/test/history_runner.test.ts && rg -q 'test\("approve continues the same run' tools/tasks/test/approve.test.ts && rg -q 'test\("approving a run that is not waiting is refused' tools/tasks/test/approve.test.ts && rg -q 'test\("a waiting run is not an orphan' tools/tasks/test/history_runner.test.ts && rg -q 'is not waiting' tools/tasks/src/cli.ts && rg -q 'test\("an approval step stops the run as waiting' tools/tasks/test/workflows.test.ts && rg -q 'test\("approve resumes at the approval step' tools/tasks/test/workflows.test.ts && rg -q 'test\("a waiting workflow resumes with approve' tools/tasks/test/exec.test.ts && rg -q 'test\("a nested workflow with an approval step is refused' tools/tasks/test/exec.test.ts && rg -q '"waiting"' tools/tasks/src/history.ts && rg -q -- '--approve' tools/tasks/src/cli.ts
V8: bun test tools/tasks/test/workflows.test.ts && rg -q 'test\("side-by-side steps run at the same time' tools/tasks/test/workflows.test.ts && rg -q 'test\("a side-by-side step cannot use a result from its own layer' tools/tasks/test/workflows.test.ts && rg -q 'test\("retry from a side-by-side step reruns its whole layer' tools/tasks/test/workflows.test.ts && rg -q 'test\("a layer holds at most 3 steps' tools/tasks/test/workflows.test.ts
V9: bun test tools/tasks/test/schedule.test.ts && rg -q 'test\("an at trigger fires once at its time' tools/tasks/test/schedule.test.ts && rg -q 'test\("an at trigger missed beyond catch-up is recorded missed' tools/tasks/test/schedule.test.ts && rg -q 'test\("nextRun of an at trigger is its time until it fired' tools/tasks/test/schedule.test.ts && rg -q 'schedule\?\.at' tools/tasks/src/scheduler.ts && rg -q 'test\("an edited at fires again' tools/tasks/test/schedule.test.ts
V10: bun test tools/tasks/test/inline.test.ts && rg -q 'test\("run-inline runs a one-step workflow and records it in history' tools/tasks/test/inline.test.ts && rg -q 'test\("run-inline refuses an invalid workflow' tools/tasks/test/inline.test.ts && rg -q 'run-inline' tools/tasks/src/cli.ts
V11: bun test dg-tasks/tests/migrate.test.mjs && rg -q 'test\("a stored set loads as a workflow' dg-tasks/tests/migrate.test.mjs && rg -q 'test\("stored commands and prompts load as one-step workflows' dg-tasks/tests/migrate.test.mjs && rg -q 'test\("a store with legacy kinds needs a backup, a converted one does not' dg-tasks/tests/migrate.test.mjs && rg -q 'migrateTask' dg-tasks/mods/dg-tasks/store.js && rg -q 'tasks\.json\.pre-workflows' dg-tasks/mods/dg-tasks/main.js
V12: bun test dg-tasks/tests/graph.test.mjs && rg -q 'test\("edges: one to many fans out' dg-tasks/tests/graph.test.mjs && rg -q 'test\("edges: equal layers run in lanes' dg-tasks/tests/graph.test.mjs && rg -q 'test\("nodes: trigger first, then one row per layer' dg-tasks/tests/graph.test.mjs && rg -q 'test\("nodes: status comes from the last finished run' dg-tasks/tests/graph.test.mjs && rg -q 'test\("nodes: a skipped or failed step carries its reason' dg-tasks/tests/graph.test.mjs && ! rg -q 'gpui' dg-tasks/mods/dg-tasks/graph.js
V13: rg -q 'renderCanvas\(r, t, cx' dg-tasks/mods/dg-tasks/main.js && rg -q 'from "\./graph\.js"' dg-tasks/mods/dg-tasks/main.js && rg -q 'paint_path' dg-tasks/mods/dg-tasks/main.js && rg -q 'dash_array' dg-tasks/mods/dg-tasks/main.js && rg -q 'border_dashed\(\)' dg-tasks/mods/dg-tasks/main.js && rg -q '^const FORCE_FALLBACK = (false|true);' dg-tasks/mods/dg-tasks/main.js && rg -q '!FORCE_FALLBACK && !paintBroken' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'FORCE_FALLBACK' dg-tasks/mods/dg-tasks/graph.js && rg -q 'mods/dg-tasks/zap\.svg' dg-tasks/mods/dg-tasks/main.js && rg -q 'mods/dg-tasks/user-check\.svg' dg-tasks/mods/dg-tasks/main.js && test -f dg-tasks/mods/dg-tasks/zap.svg && test -f dg-tasks/mods/dg-tasks/user-check.svg && rg -q '"--approve"' dg-tasks/mods/dg-tasks/main.js && rg -q 'approve-\$\{' dg-tasks/mods/dg-tasks/main.js && rg -q 'FINISHED = new Set\(\["done", "failed", "cancelled", "waiting"\]\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'waiting for approval' dg-tasks/mods/dg-tasks/main.js
V14: rg -q '"run-inline"' dg-tasks/mods/dg-tasks/main.js && rg -q 'runScript\(s, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'soleStep\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'stab-\$\{key\}' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.runInTab\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'scheduleText' dg-tasks/mods/dg-tasks/main.js
V15: bun test dg-tasks/tests/graph.test.mjs && rg -q 'test\("a new workflow starts with a trigger and one empty step' dg-tasks/tests/graph.test.mjs && rg -q 'test\("removing the first step of a layer keeps the layer' dg-tasks/tests/graph.test.mjs && rg -q 'test\("insert after a layer starts a new layer' dg-tasks/tests/graph.test.mjs && rg -q 'test\("problems map to their node by step number' dg-tasks/tests/graph.test.mjs && rg -q 'mod: "dg-tasks"' dg-tasks/mods/dg-tasks/main.js && rg -q 'props\(\)\.editor' dg-tasks/mods/dg-tasks/main.js && rg -q 'renderEditor\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'p\.pane === props\(\)\.pane' dg-tasks/mods/dg-tasks/main.js && rg -q '"tab\.close"' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'kind: "form"' dg-tasks/mods/dg-tasks/main.js && rg -q 'me\?\.tab' dg-tasks/mods/dg-tasks/main.js
V16: rg -q '\["approval", ' dg-tasks/mods/dg-tasks/main.js && rg -q 'kind: "approval"' dg-tasks/mods/dg-tasks/main.js && rg -q 'Alongside the step above' dg-tasks/mods/dg-tasks/main.js && rg -q 'Once at a time' dg-tasks/mods/dg-tasks/main.js && rg -q 'renderSide\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'add-\$\{' dg-tasks/mods/dg-tasks/main.js && rg -q 'Shares the worktree' dg-tasks/mods/dg-tasks/main.js && rg -q 'problemsByNode\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'f\.checked' dg-tasks/mods/dg-tasks/main.js
V17: ! rg -i '\bsets?\b' dg-tasks/README.md dg-tasks/RECIPE.md | rg -v 'legacy kind' | rg -q . && rg -q '\*\*Workflows:\*\*' dg-tasks/RECIPE.md && rg -q 'graph\.js' dg-tasks/RECIPE.md && rg -q 'workflows\.js' dg-tasks/RECIPE.md && rg -q 'Approve' dg-tasks/RECIPE.md && rg -q 'canvas' dg-tasks/RECIPE.md && rg -q 'own tab' dg-tasks/RECIPE.md && rg -q 'pre-workflows' dg-tasks/RECIPE.md && rg -q 'Approve' dg-tasks/README.md && rg -q 'Workflows' dg-tasks/README.md && rg -q 'own tab' dg-tasks/README.md && rg -q '\*\*Detail view:\*\*.*code card' dg-tasks/RECIPE.md && rg -q 'tooltip' dg-tasks/RECIPE.md && rg -q 'trash\.svg' dg-tasks/RECIPE.md && rg -q 'pause\.svg' dg-tasks/RECIPE.md && rg -q 'chevron-left' dg-tasks/RECIPE.md && rg -q '`settings`' dg-tasks/RECIPE.md && rg -q 'The timeout applies to each step' dg-tasks/RECIPE.md && rg -q 'continues the same run' dg-tasks/RECIPE.md
V18: test -f dg-tasks/mods/dg-tasks/play.svg && rg -q 'mods/dg-tasks/play\.svg' dg-tasks/mods/dg-tasks/main.js && rg -q 'iconButton\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'segmented\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'KIND_ICON' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'child\(KIND_GLYPH\[r\.kind\]' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'child\(KIND_GLYPH\.script\)' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'Glyphs: `▸` script' dg-tasks/RECIPE.md
V19: ! rg -q 'on this computer only|this\.on \? \[\]' dg-tasks/mods/dg-tasks/main.js && ! rg -q '!this\.on\b' dg-tasks/mods/dg-tasks/main.js && rg -q 'tasksOn\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'writeOn\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'machine-io' dg-tasks/RECIPE.md
V20: rg -q '  formCard\(id' dg-tasks/mods/dg-tasks/main.js && rg -q '  fieldFrame\(' dg-tasks/mods/dg-tasks/main.js && rg -q 'border_color\(v === value \? t\.input : t\.background\)' dg-tasks/mods/dg-tasks/main.js && ! rg -U -q 'segmented\(id, options, value, pick\) \{\n(?:.*\n){0,6}?.*font_semibold' dg-tasks/mods/dg-tasks/main.js && rg -q 'iconPath\.endsWith\("\.svg"\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.segmented\("kind"' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.segmented\("when"' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.iconButton\(`rm-\$\{e\.id\}`' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'this\.button\(`(up|down|rm)-' dg-tasks/mods/dg-tasks/main.js && rg -q 'Form view' dg-tasks/RECIPE.md && test -f dg-tasks/mods/dg-tasks/trash.svg && test -f dg-tasks/mods/dg-tasks/pause.svg && rg -q 'mods/dg-tasks/trash\.svg' dg-tasks/mods/dg-tasks/main.js && rg -q 'mods/dg-tasks/pause\.svg' dg-tasks/mods/dg-tasks/main.js && rg -q 'chevron-left\.svg' dg-tasks/mods/dg-tasks/main.js && rg -q 'chevron-down\.svg' dg-tasks/mods/dg-tasks/main.js && rg -q 'square-pen\.svg' dg-tasks/mods/dg-tasks/main.js && rg -q '\.tooltip\(tip\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'runPill\("d-run"' dg-tasks/mods/dg-tasks/main.js && rg -q 'd-run-more' dg-tasks/mods/dg-tasks/main.js && rg -q 'runPill\(`retry-' dg-tasks/mods/dg-tasks/main.js && rg -q 'label = "Run"' dg-tasks/mods/dg-tasks/main.js && rg -q 'settings\(\)\.font_family' dg-tasks/mods/dg-tasks/main.js && rg -q 'statusText\(r\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.section\("HISTORY"' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'this\.button\("(back|d-run|d-run-more|d-sched|d-pause|d-pin|d-edit|d-del)"' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'this\.button\(`retry-' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'KIND_GLYPH\[ref\.kind\]' dg-tasks/mods/dg-tasks/main.js && ! rg -q 'no tooltip API' dg-tasks/mods/dg-tasks/main.js
V21: rg -q 'this\.save\(cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.pickModel\(f, v, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.pickEffort\(f, v, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.pickScript\(f, sc, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'f\.steps\.splice\(i, 1\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.preview\(cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.remove\(r, deleting, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.runRow\(r, cx, true\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.runMenu = this\.runMenu === r\.id \? null : r\.id' dg-tasks/mods/dg-tasks/main.js && rg -q 'id\("d-run-tab"\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.retryFrom\(r, h\.run, failedStep, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.togglePause\(r, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'this\.open\(h\.run, cx\)' dg-tasks/mods/dg-tasks/main.js && rg -q 'status !== "running"\)\.slice\(0, 30\)' dg-tasks/mods/dg-tasks/main.js && rg -q '"d-del"' dg-tasks/mods/dg-tasks/main.js && rg -q 'Confirm delete' dg-tasks/mods/dg-tasks/main.js && rg -q 'terminal, not in History' dg-tasks/mods/dg-tasks/main.js
V22: rg -q '^\| workflow \|' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q '^## Workflows' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q -- '--approve' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q 'run-inline' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q 'approval' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q 'parallel' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q '"at"' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q 'legacy kind' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && ! rg -q '^\| (set|command|prompt) \|' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && ! rg -q '^## Sets' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q 'The timeout applies to each step' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q 'continues the same run' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && rg -q 'workflow' /home/dobraga/src/dotfiles/skills/herdr-tasks/evals/triggers.jsonl && python3 -I -c 'import json,sys; [json.loads(l) for l in open(sys.argv[1]) if l.strip()]' /home/dobraga/src/dotfiles/skills/herdr-tasks/evals/triggers.jsonl
```

The session runs checks with `bash -c` from the repo root. V18-V21 are verbatim copies of plan-powertools-learnings check 2, plan-machine-follow check 15 and plan-visual-polish-explorer-skills-inbox checks 18 and 19. V4 and V5 flag any quoted or backticked string that holds the word set, sets, Set or Sets. Identifiers such as `new Set(`, `set_value` and `setShared` do not match, and `workflows.js` is not scanned because `migrateTask` names the legacy kind `"set"`. V15 and V16 only hold after T4, so T3 does not cite them. If the Gate drops side-by-side steps, the session deletes V8 and removes `&& rg -q 'Alongside the step above' dg-tasks/mods/dg-tasks/main.js` from V16. If the Gate drops `--approve`, the session removes `&& rg -q -- '--approve' tools/tasks/src/cli.ts` from V7 and `&& rg -q '"--approve"' dg-tasks/mods/dg-tasks/main.js` from V13 and `&& rg -q -- '--approve' /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md` from V22, and a retry from an approval step approves. If the Gate drops `run-inline`, the session deletes V10 and `inline.test.ts`, removes the `run-inline` and `runScript(s, cx)` parts of V14 and V22, and T3 keeps `runInTab` for scripts.

## Decisions (full)

- **D1 One task kind.** After `migrateTask`, every task has `kind: "workflow"`, `steps` (at least 1), and `schedule` (`null`, `{cron}` or `{at}`). Task-level fields kept: `id`, `name`, `workspace`, `catchUpMinutes`, `timeoutMinutes`, `paused`, `pinned`. Step kinds: `command`, `prompt`, `task`, `approval`, and internally `workflow` (a resolved nested reference). Every user string says "workflow" or "task": KIND segment and filter, messages ("The workflow has no steps.", reason "workflow stopped", "edit the workflow and pick another", "which would loop back into this workflow", "workflows are nested too deeply (limit 5)", "(runs the workflow \"<name>\")"). Internal names: `validateSet` → `validateWorkflow`, `runSet` → `runWorkflow`, `FIELDS.set` → `FIELDS.workflow`, `setId` → `workflowId`. Source: the request.
- **D2 Migration (`migrateTask` in the engine).**
  - `set` becomes `workflow`, and step kind `set` becomes `workflow`.
  - `command` and `script` become `{..., kind: "workflow", steps: [{id: "s1", kind: "command", command, ...(cwd ? {cwd} : {})}]}`, without the top-level `command` and `cwd`.
  - `prompt` becomes `{..., kind: "workflow", steps: [{id: "s1", kind: "prompt", prompt, agent, model?, effort?, permission: permission ?? "read-only"}]}`, without the top-level `prompt`, `agent`, `model`, `effort` and `permission`. `workspace` stays on the task.
  - A legacy kind wins over any stale `steps` (an `own` sync can leave both).
  - `workflow` is returned with nested `set` steps converted. Unknown kinds come back unchanged and fail validation as today.
  - `parseTasks` (`tasks.ts:55`) and `parseStore` (`store.js:10`) apply it, so no other code sees a legacy kind; `executeTask` and `run-inline` apply it too.
  - The panel writes converted tasks on its next save. Before the first write that converts anything, `saveStore` copies the raw file to `tasks.json.pre-workflows`, once (D10).
  - `MANAGED_FIELDS` (`tasks.ts:83`) gains `steps`, so a mod's `own` spec without `steps` clears stale ones. `own` specs may keep legacy kinds (documented as "legacy kind").
  - The remote store read (`main.js:224`) goes through `parseStore` [UNVERIFIED: T3 confirms at `main.js:224-240`].
- **D3 One engine file.** `git mv tools/tasks/src/sets.js tools/tasks/src/workflows.js`, then `cp` it to `dg-tasks/mods/dg-tasks/workflows.js` at the end of T1 and of T2. T3 deletes the mod's `sets.js` and moves the imports. Line 3 says "kept byte-identical by hand with the copy in dg-tasks (cmp in the plan)", because `scripts/sync-mod.sh` does not exist. Exports: `ID_RE`, `FIELDS`, `textOf`, `assignIds`, `envName`, `envFor`, `referencesIn`, `availableVars`, `insertionFor`, `render`, `validateWorkflow`, `runWorkflow`, `migrateTask`, `soleStep(task)` (the step when `steps` has exactly one `command` or `prompt` step, else `null`), and `levelsOf` (T2).
- **D4 One run path.** `executeTask` starts with `task = migrateTask(task)` and runs every task through `runWorkflow`. The command-only branch (`exec.ts:162-176`, "the task has no command") is deleted.
  - Output: a one-step workflow's `tail` is that step's output tail (as prompts are today) and its run document keeps the one-step "Input/Output" layout (`runDocument`, `exec.ts:89-98`). A multi-step workflow shows the step outline.
  - `resolveSteps`: a referenced workflow whose `soleStep` is a command or prompt is inlined as that step, as today (`exec.ts:77-78`). Its `input` is appended to a prompt, its `cwd` is placed by folder, and `when`, `onFailure` and `parallel` come from the referencing step. Templates and `$HERDR_<ID>_<FIELD>` variables therefore keep their fields. Any other referenced workflow nests as `kind: "workflow"`.
  - The worktree rule is unchanged: a new worktree only when `workspace === "worktree"` and a prompt step exists. Migrated commands have no `workspace`, so they run in the folder.
  - Timeouts (Temporal lesson, wording only): the task's timeout (`timeoutMinutes`, else the default, `exec.ts:38-39`) applies to each step separately, as today (`exec.ts:146`, one `runCommand` per step). Side-by-side steps each get their own; an approval step waits with no timeout. A per-step override and a whole-run cap are deferred (Non-goals, Open question). RECIPE and SKILL.md say `The timeout applies to each step` (V17, V22).
- **D5 Approval step.** Shape `{ id, kind: "approval", message?, when? }`; `FIELDS.approval = ["response", "exit_code", "failed"]`.
  - Placement: anywhere except as a side-by-side step or right before one. `message` is plain text: it is not templated, and `referencesIn` does not scan it.
  - `runWorkflow` never calls `execStep` for it. With `hooks.approve === step.id` it is `done` with `{ response: "approved", exit_code: 0, failed: false }`. Otherwise it records `waiting` ("waiting for approval") and every later step `skipped` ("waiting for approval"). An unmet `when` skips the step, and the run continues.
  - Workflow status: `failed`, else `waiting`, else `done`. `Status` (`history.ts:8`) gains `waiting`. `executeTask` keeps `error` undefined for a waiting run and saves the results as today.
  - `resolveSteps` refuses a nested workflow that holds an approval step: `step <id> uses "<name>", which has an approval step; approvals work only in the workflow you run`.
  - CLI: `run <id> --from <step> --retry-of <run> --approve` (approve = from). It dies with `--approve needs --from <approval step> and --retry-of <run>` or `step <step> is not an approval step`. A waiting run exits 0. `cli.ts:120` exits 0 for `done` and `waiting`. The "is not waiting" and "not an approval step" checks run before the detach branch in `cli.ts`, so a refusal exits 1 in the foreground.
  - Panel: `approve(r, run, stepId, cx)` mirrors `retryFrom` (`main.js:364-368`) and adds `"--approve"`, with a notify "Approved". `FINISHED` gains `"waiting"`. The status colour of `waiting` is `t.accent` everywhere (row dot, chip, history row). `statusText(r)` gives `"waiting for approval"`. `announce()` (`main.js:262-285`) always toasts a waiting run.
  - A new run starts fresh, and a waiting run is not running.
  - Approve continues the same run (Temporal lesson: a signal goes to the waiting execution, which keeps one durable record). With `--approve`, before any `append`, `cli.ts` reads `latest(p.history)` for `<run>`. Unless its `task` is `<id>` and its status is `waiting`, it dies with `run <run> is not waiting` (exit 1), so a second Approve is refused. Then `run_id = <run>` instead of `newRunId` (`cli.ts:105`): it appends `{ run_id, task, name, status: "running", pid: process.pid, seen: false }` (so `started` and `trigger` stay, and the final result shows unread), seeds results and worktree from the results file as a retry does (`cli.ts:110-114`), and writes the results file, run document and final record under that same id (`cli.ts:117-118`). History, Inbox (one item per run, key `task-<run_id>`, `dg-inbox/mods/dg-inbox/items.js:111-114`) and the panel then show one run going waiting → running → done, and no stale waiting record is left. `--retry-of` without `--approve` still starts a new run.
  - Restarts: a waiting run is not `running`, so `orphans` never closes it at daemon start (`daemon.ts:62-63`) or on a tick (`daemon.ts:88`); it can be approved after any restart. `test("a waiting run is not an orphan", …)` pins it.
  - Two Approve calls that both read `waiting` before either appends can both continue the run (a window of milliseconds); accepted, no lock.
- **D6 Side-by-side steps (Gate).** `parallel: true` means "runs alongside the step above". `levelsOf(steps)` returns layers as arrays of indices.
  - Validation messages:
    - "Step 1: the first step has nothing to run alongside."
    - "an approval step runs on its own" (an approval step is never parallel, and neither is the step after it).
    - "Step N: at most 3 steps can run side by side."
    - "refers to a step in its own layer; steps side by side cannot use each other's results" (references must point to an earlier layer).
  - `when` looks at the previous layer: `prev_ok` needs all of it `done`; `prev_output` also needs their joined `stdout`/`response` to be non-empty.
  - Running: a layer's runnable steps run with `Promise.all`, each in today's try/catch, and records stay in step order. `onFailure: "stop"` stops the later layers. `hooks.from` snaps to the start of its layer.
  - `exec.ts`: `resolveSteps` copies `parallel`, and `docSteps` is filled by step index.
  - Without this decision (Gate "drop"): no `parallel` field, `levelsOf` gives one step per layer, no "Alongside" choice, and V8 is deleted.
- **D7 `at` trigger.** `schedule: { at: "<ISO>" }` runs once.
  - `SchedTask` gains `at?: string` and `plan()` handles it. A task seen for the first time with `at` in the past fires if inside the catch-up window, else is recorded missed (same as cron); one in the future waits. When `now >= at` and `state.last[id] !== at`, it fires, or is recorded missed if later than the catch-up window, same rule as cron (`effectiveCatchUp`, `tools/tasks/src/schedule.ts:36`); then `state.last[id] = at`.
  - `nextRun` of an `at` task is `at` until it fired, then `null`. `scheduler.ts:41-43` and `scheduledTasks` accept `cron` or `at`. Pause works as for cron. Editing `at` to a new value fires again, because `state.last[id] !== at`.
  - The panel parses `YYYY-MM-DD HH:MM` (local time) into ISO and refuses a time in the past ("Pick a time in the future.").
- **D8 Inline runs for detected scripts.** `herdr-tasks run-inline '<json>' [--wait]` takes a task object `{id, name, folder, steps}`, applies `migrateTask` and `validateWorkflow` (exit 1 with the first problem), and runs it like `run`: detached unless `--wait`, history appended under the given `id`, results and run document saved. Detached, it re-spawns itself as `run-inline '<json>' --wait`, and validation runs before the spawn. The run code is shared through one function in `cli.ts`, so `run` and `run-inline` do not duplicate it. The panel's `runScript(s, cx)` sends `{id: "script:<source>:<name>", name: s.name, folder: s.dir ?? this.folder, steps: [{id: "s1", kind: "command", command: s.command}]}` through `act`, so the run follows the machine. The ▶ pill on a script row calls it. A quiet `iconButton` with id `` `stab-${key}` `` and tip "Run in new tab" keeps `runInTab` for scripts.
- **D9 Canvas.**
  - Model (`graph.js`, pure, no gpui import): `centerPct(i, n)` = ((2 * i + 1) / (2 * n)) * 100, a number of percent; `edgesBetween(a, b)` = an array of `[i, j]` index pairs from a layer of `a` cards to the next of `b` (lanes `[i, i]` when `a === b`, every pair otherwise); `canvasModel({ task, lastRun, running, taskById, scheduleText })` (`lastRun` = a history run or null, `running` = boolean, `taskById` = id → task, `scheduleText` = task → string) → `{ layers }`, the trigger first, then `levelsOf(task.steps)`.
  - Node: `{ key, type: "trigger" | "step" | "approval", stepId, title, text, icon, status, missing, reason }`. `reason` is the `lastRun.steps[].reason` of a `skipped` or `failed` step (`history.ts:34`), else `null` (workflowbuilder lesson: each node shows running, done, failed, skipped or waiting, not only the run).
  - Texts:
    - Trigger: "Trigger" with "Run by hand", `human(cron)` (plus " · paused") or "Once at <local time>".
    - Command step: "Command" with its text.
    - Prompt step: the agent name with the prompt.
    - Task step: the referenced name, with `input` or that workflow's sole-step text or "N steps".
    - Missing reference: "Task deleted" with "Pick another task in Edit" (`missing: true`).
    - Approval: "Approval" with `message || "Continue?"`.
  - Icons: `"trigger"`, `"approval"`, `"command"`, `"workflow"`, `"missing"` or `"agent:<id>"`.
  - Status: while running, the trigger is `running` and the steps are `null`; otherwise each step takes its status from `lastRun.steps` by id.
  - Look (`renderCanvas(r, t, cx, opts)` in `main.js`):
    - Frame: `v_flex().mx(8).my(3).px(10).py(14).rounded(12).border_1().border_color(t.border).bg(t.canvas ?? t.background)`, given a fixed `w(560)` and centred in the editor.
    - Rows: `h_flex().w_full().gap(8).justify_center()`. A lone card is `.w("72%")`, wider rows use `.flex_1().min_w(0)`.
    - Card: `p(10).gap(6).rounded(12).border_1()`, with border `t.ansi1` if missing, `t.accent` if selected in the editor, else `t.border`, and `bg(t.surface ?? t.raised)`.
    - Header: a 20 px icon tile (`zap.svg`, `user-check.svg`, `WC + "terminal.svg"`, `workflow.svg`, `WC + "file-text.svg"` in red, or the agent logo via `kindIcon`), the title truncated 12.5 px semibold, and a 10 px status dot: filled done `t.ansi2`, failed `t.ansi1`, waiting `t.accent`, running `t.working`; a `t.dim` ring otherwise.
    - Body: `text_size(12).text_color(t.muted).max_h(34).overflow_hidden()`. When `reason` is set, one more line under it: `text_size(11).text_color(t.dim)`, truncated, the reason text (for example "workflow stopped" or "waiting for approval"). A `skipped` step's dot is filled `t.dim`.
    - Approval card: a pill `` approve-${stepId} `` "Approve". When waiting it is white (`bg(t.foreground)`, `text_color(t.background)`) and clicking calls `approve`. Otherwise it is dim with the tooltip "Waits here when the workflow reaches this step".
    - In Detail, cards do not react to clicks.
  - In Detail the canvas sits under the caption `this.section("STEPS", n, t)`. The COMMAND code card (with `settings().font_family`) still follows it for a one-step command workflow.
- **D10 Dashed lines and `FORCE_FALLBACK`.**
  - Between layers sits a band `div().relative().w_full().h(26)`. For each pair from `edgesBetween`, a line runs from `(centerPct(i, a), 0)` to `(centerPct(j, b), "100%")`: `PathBuilder.stroke(1.2)…dash_array([4, 4])`, colour `t.dim`, drawn with `window.paint_path(path, t.dim).absolute().top(0).left(0).size_full()`. Paths are cached by key.
  - The guard follows `dg-changes/mods/dg-changes/history-view.js:40-85`. `main.js` owns `const FORCE_FALLBACK = false;` at module scope (and only there, not in `graph.js`), with `const painter = () => (!FORCE_FALLBACK && !paintBroken && typeof window !== "undefined" && typeof window?.paint_path === "function" ? window : null);`. V13 checks both.
  - Fallback: per child card, `div().absolute().top(0).h_full().left(centerPct(j, b)).w(0).border_l(1).border_dashed().border_color(t.dim)`.
  - If Manual 1 shows wrong lines, the session sets `FORCE_FALLBACK = true` and re-runs V13, rather than switching to pixel coordinates. Centres in rows of 2 or 3 cards are off by at most 4 px (gap 8), which is accepted.
  - The backup in `saveStore`: when the raw text last read has any task whose kind is not `workflow` (`needsBackup(text)` in `store.js`) and no `tasks.json.pre-workflows` exists, the raw text is written there first (local: `writeTextFile`; remote: `writeOn`).
- **D11 Editor in its own tab.**
  - Opening: `edit(task, cx, preset)` keeps its call sites (`main.js:748, 839, 859, 869, 889, 977, 980`). In the panel it calls `run("tab.new", { name: task ? \`Edit ${task.name}\` : "New workflow", space: <active space id>, mod: "dg-tasks", props: { editor: { id: task?.id ?? null, folder: this.folder, on: this.on, preset } } })`. That is the documented `tab.new {mod, props}` (`herdr.d.ts:64-65`), already used by `dg-changes/mods/dg-changes/main.js:171`. `space` is the id of `spaces().find((s) => s.active)` (`main.js:96`); with no active space the panel toasts `No active space` and opens nothing. That a `place: "none"` mod can be the pane of its own tab is [UNVERIFIED: Manual 4]; if it is not, the session stops after T3 and reports it.
  - Editor mode: `init` reads `props()?.editor`, loads the store, scripts and agents as today, and builds `this.form` from the task (or from `newDraft()`). `render` returns `renderEditor(t, cx)`. The in-panel `view.kind === "form"` is removed.
  - Save: validate (`validateWorkflow`, references exist, `at` in the future, name set; see Problems below), write the store with the same `persist`/`saveStore` path (`on` from props), then close its own tab: `const me = panes().find((p) => p.pane === props().pane); run("tab.close", { id: me?.tab })`. If me?.tab is missing, it toasts "Could not close this tab" and does not call tab.close. The pattern is `herdr.d.ts:253-254`; that it closes the right tab is [UNVERIFIED: Manual 4]. Cancel closes the same way.
  - Layout: a toolbar row (name input `fieldFrame`, Cancel, Save `this.save(cx)`), then `h_flex().size_full()`. Left: a scrollable area with the editable canvas, the frame `w(560)` centred. Right: the side panel `w(340).border_l(1)`, `renderSide(t, cx)`.
  - Canvas editing:
    - Clicking a card selects it (`f.selected = "trigger" | step id`).
    - Each band between layers has a 20 px "+" circle centred (`left("50%").ml(-10)`, id `` add-${k} ``) that inserts a new layer after layer k. A "+" also follows the last layer.
    - Each step row with fewer than 3 cards, and no approval in it, ends in a "+" (`` add-side-${k} ``) that adds a side-by-side step (Gate).
    - A "+" opens a small menu: Command, Prompt, Saved task, Script, Approval. The menu is a `dropdown` like `d-run-more`. The new step is selected.
  - Connections follow layers: an arbitrary graph is a non-goal, because the engine runs layers.
  - Reordering: the side panel's ↑/↓ `iconButton`s (`` up-${e.id} ``, `` down-${e.id} ``) and the "Alongside" choice. The toolkit has no drag-and-drop for elements; dragging by hand from `on_mouse_move` is a non-goal (explorer, `gpui-kit.d.ts:738-820`).
  - Side panel, trigger selected: `this.segmented("when", [["manual", "Run manually"], ["cron", "On a schedule"], ["at", "Once at a time"]], …)`; cron presets, input and `this.preview(cx)`; the `at` input; the catch-up dropdown; SHOW IN pills; RUNS IN pills (shown when any prompt step exists).
  - Side panel, step selected:
    - Kind: `this.segmented("kind", [["command", "Command"], ["prompt", "Prompt"], ["task", "Saved task"], ["approval", "Approval"]], …)`.
    - Command: a textarea, a subfolder input and a PREVIEW. Prompt: AGENT pills, MODEL via `this.pickModel(f, v, cx)`, EFFORT via `this.pickEffort(f, v, cx)`, PERMISSION pills, the prompt textarea and the variable chips (today's `renderStep` code; `renderStep` and `pickable` are in `dg-tasks/mods/dg-tasks/main.js`; confirm each with `rg -n` before editing). Saved task: a `dropdown` of `pickable(f)` and the input textarea. Approval: a MESSAGE input. A step with `parallel` set shows one dim line: `Shares the worktree with the other steps in its layer.`
    - For every step: `RUN THIS STEP` (`when`, i > 0), `IF THIS STEP FAILS` (not for approval), and RUN pills `` sp-${e.id} `` "After the step above" / "Alongside the step above" (Gate), ↑ ↓, and remove `` this.iconButton(`rm-${e.id}`, …) `` → `f.steps.splice(i, 1); normalizeParallel(f.steps)`.
  - Adding the Script entry calls `this.pickScript(f, sc, cx)`, which adds a command step.
  - Here `f` is the editor state, and step editors carry the same field names the form used (`model`, `effort`, `agent`), so `pickModel` and `pickEffort` work unchanged on a step editor passed as `f`.
  - Pure helpers in `graph.js`: `newDraft()` gives `{ name: "", schedule: null, steps: [{ id: "s1", kind: "command", command: "" }], selected: "s1" }`. `normalizeParallel(steps)` clears `parallel` on step 0 and after an approval step. `insertAt(steps, index, step, parallel)` returns new steps. `layerEnd(steps, k)` gives the index after layer k.
  - Presets: a script row click gives `{ name, steps: [command step] }`. Schedule buttons give `{ select: "trigger" }`.
  - Problems on their node (workflowbuilder lesson: errors show inline on the node and its field; today Save shows only `problems[0]` in one banner, `main.js:569-572, 1149`):
    - `problemsByNode(problems, steps)` in `graph.js` maps each problem that starts `Step N:` to `steps[N-1].id`, every other to `"workflow"`, and returns `{ [key]: string[] }`. Every step problem of `validateWorkflow` starts `Step N:` (1-based, as `validateSet` does today, `sets.js:87-104`); D6's messages keep that prefix.
    - The editor gathers the same problems Save checks: `validateWorkflow`, missing references (`main.js:571`), plus `"trigger"` for an `at` time in the past and `"workflow"` for an empty name.
    - Save sets `f.checked = true`. While any problem exists it saves nothing and selects the first node with one (step order; the trigger first).
    - Once `f.checked`, every render recomputes them: a card with problems gets border `t.ansi1` (as a missing reference does), the side panel lists the selected node's problems at its top in today's error style (`main.js:1149`), and the toolbar shows `1 problem` or `N problems` in `t.ansi1` before Save, with any `workflow` problem as its tooltip. Before the first Save nothing is marked, so a new draft is not red.
- **D12 Panel list and detail.**
  - `KINDS` goes. `CHIPS` = All, Scripts, Workflows, Scheduled (`["workflow", "Workflows"]`).
  - `KIND_ICON` = `{ script, command: WC + "terminal.svg", workflow: "mods/dg-tasks/workflow.svg" }`. `kindIcon(r)` picks the agent logo for a sole prompt step, terminal for a sole command step, else the workflow icon.
  - Row detail: a sole command shows its text, a sole prompt shows `agent · model · text`, others show the step names joined by "→" plus " · N steps".
  - `runRow(r, cx, inTab)` runs in a tab only when `soleStep(r)?.kind === "command"`; "Run in new tab" (`d-run-more`, `d-run-tab`) shows for those only. `isScheduled` and `store.scheduled` count `at`.
  - Detail fields: Trigger, Folder, Runs in (when any prompt step), Steps (count).
- **D13 Branch, repos, commits.** T1 creates `feat/workflows`. The session commits once per task, except T3 and T4, which are committed together after T4's checks pass, so Edit is never broken on `feat/workflows` after its checks. T5 edits dotfiles `master` and does not commit. Between T3 and T4 the in-panel form is not used: V18-V21 pin names by `rg` only, and the session runs no manual check until T4's checks pass.

## Alternatives considered

- Keep command and prompt as kinds and add workflow next to them: the request removes the distinction.
- A one-shot `herdr-tasks migrate` rewrite: tasks that other mods sync in through `own` would come back in a legacy kind, so the read path is needed anyway.
- Nest every referenced task as a sub-workflow: `{{steps.x.stdout}}`, `stderr` and extra prompt `input` would change meaning; inlining a sole step keeps them.
- A separate editor mod: mods load files only from their own folder, so it would need copies of `workflows.js`, `graph.js`, `store.js` and `machine-io.js`; the same mod with `props().editor` needs none.
- The editor as an overlay (`herdr.d.ts:477`): the request asks for a tab, and `tab.new {mod}` exists.
- Free node placement with drag: there is no drag API, and dragging by hand from mouse moves is custom work. Layer layout needs no stored positions.
- Arbitrary connections (draw.io edges): the engine runs layers, so edges between non-adjacent layers would not mean anything.
- An approval that blocks in the scheduler: a restart loses it. Resuming reuses `--from/--retry-of`.
- Pixel line coordinates: the panel width is unknown at render time.
- A cron-to-English describer: the trigger reuses `human(cron)`.
- Approve as a new run seeded from the waiting one (this plan's first D5): the waiting record stayed `waiting` in History and Inbox forever, and a second Approve started a second continuation.
- A node palette panel with drag onto the canvas (workflowbuilder's left sidebar): no element drag API; the "+" menu on the canvas is the palette.
- Stored edges with source, target and branch handles (workflowbuilder's node/edge JSON): the engine runs layers, so edges are derived, never stored.
- Property forms generated from a JSON Schema per node type (workflowbuilder uses JSONForms): four step kinds; the hand-written side panel is smaller.
- One banner with the first problem at Save (today, `main.js:572`): the person fixes one problem at a time and cannot see which node it is on.
- Deterministic replay of workflow code (Temporal): steps are data, not code; the results file plus `--from` already resumes a run.
- Heartbeats for long steps (Temporal): commands and agent CLIs have no heartbeat channel; the per-step timeout and pid reaping (`daemon.ts:88`) cover a hung step.

## Non-goals

Drag, zoom and free placement; arbitrary edges; a canvas inside the old in-panel form (the form is gone); Reject or timeout for approvals; a version guard for older schedulers; changes to dg-inbox; more than 3 steps per layer; live per-step progress; repeating `at` triggers; renaming history fields.

Deferred from the workflowbuilder and Temporal research (each is an Open question with default no):

- Automatic step retries with backoff (Temporal's retry policy: 1 s initial interval, coefficient 2.0, unlimited attempts by default). Prompt steps are not idempotent and cost tokens, and Retry from a step already exists (`cli.ts:108-114`); a policy would need attempt records in history.
- Per-step timeout overrides and a whole-run cap (Temporal's Start-To-Close and Schedule-To-Close). Today's per-step task timeout (D4) covers hung steps.
- Saving step results while a run is in progress. A run cut by a restart is closed as failed ("interrupted", `daemon.ts:63`) with no results file (written only at the end, `cli.ts:117`), so Retry from a step refuses it (`cli.ts:111`); checkpoints would fix that and give live dots on the canvas (workflowbuilder streams node events).
- A run lock shared by `run` and the scheduler (Temporal's default conflict policy refuses a second open run). The scheduler already skips an overlap (`scheduler.ts:66-67`); a CLI run can overlap a scheduled one, as today.


## Risks

- Version skew: an older `herdr-tasks` (on a remote machine, or the local service before restart) treats every saved workflow as an empty command and fails it. The cause is `exec.ts:117`, which falls through to the command path. Reinstall on remotes (Manual 5) and restart the local service (Manual 6). The mod and the scheduler come from the same checkout here (`~/.local/bin/herdr-tasks` → `tools/tasks/bin/herdr-tasks`).
- Rollback after the panel saved: old code cannot read the converted store; restore `tasks.json.pre-workflows` (see Rollback).
- Side-by-side agents share one worktree; accepted, and the editor says so.
- Line placement depends on percent coordinates in `paint_path` [UNVERIFIED: Manual 1]; `FORCE_FALLBACK` is the switch.
- Script ▶ now runs headless with the task timeout, so long-running dev servers stop; "Run in new tab" stays (Open question).
- Two Approve calls in the same instant can both pass the `waiting` check and continue the run twice (D5); accepted, no lock.
- The editor tab is a second Tasks instance, with its own refresh polling.
- Explorers 1, 3 and 4 never replied, so the planner read those files directly. CLI-wide wording beyond the ranges read is caught only by V5.

## Rollback

`git revert` the task commits on `feat/workflows` (or drop the branch). Data: `cp ~/.config/herdr-app/data/tasks/tasks.json.pre-workflows ~/.config/herdr-app/data/tasks/tasks.json`; anything created or edited after the upgrade is lost from that copy. Then restart the scheduler (Manual 6). Dotfiles: `git -C /home/dobraga/src/dotfiles checkout -- skills/herdr-tasks`.

## Context

- Engine: `tools/tasks/src/sets.js:1-173`, identical to the mod copy (`cmp`, 2026-12-11). Sequential `runSet` `:130-173`, retry hooks `:135-145`, `when` `:147-153`, validation `:81-109`, `FIELDS` `:16-21`. Line 3 names a missing `scripts/sync-mod.sh`.
- Store and `own`: `tasks.ts:1-58, 83-143`; `store.js:7-13, 38-44`.
- Run path: `exec.ts:62-84` (`resolveSteps`, inlining `:77-78`), `:100-104` (prompt as a one-step set), `:113-160` (set/prompt path), `:162-176` (command path, removed by D4). `cli.ts:80-125` (`run`, detach, retry, results). `daemon.ts:72-75` (scheduled runs save results). `history.ts:8`.
- Scheduling: `schedule.ts:10-16` (`SchedTask`, cron only), `:60` (`plan`), `:106` (`nextRun`); `scheduler.ts:41-43`. No one-shot trigger exists today.
- Service: `service.ts:17` `LABEL = "dev.herdr.tasks"`, `:18` `UNIT = "herdr-tasks.service"`. `install` runs `systemctl --user enable --now` (`:82`), which does not restart a running unit. `status()` (`:97-109`) prints no restart command.
- Panel: the entry points to the form all call `edit` (`main.js:748, 839, 859, 869, 889, 977, 980`). Script ▶ is `runInTab` (`:865` → `:339-345`). Command tasks run in a tab only through `runRow(r, cx, true)` (`:378-382`); otherwise `herdr-tasks run` (`:357-361`). Runs are newest first (`:135`). `retryFrom` is `:364-368`. The panel has no automations.yaml merge (explorer 2; the `store.js:2` comment is stale and T3 rewrites it).
- Herdr: `tab.new {name?, space?, mod, props?, focus?}` opens a tab whose only pane is a mod (`herdr.d.ts:64-65`); prior use is `dg-changes/mods/dg-changes/main.js:171`. Finding one's own pane is `herdr.d.ts:253-254`, and `props()` is `:521-527`.
- Toolkit: `absolute`/`left`/`top` `gpui-kit.d.ts:1408,1482,1494`; `rounded` `:1456`; `border_dashed` `:1712`; `PathBuilder` `:20425-20440`; `paint_path` `:20530`; `%` lengths `:22123`; `%` path coordinates `:22135`; `overflow_scroll` `:1131`; mouse events `:477-483, 738-792`. There is no element drag-and-drop (only `drag_paths`/`on_drop` for files, `:818-820`, and dock tabs, `:1346-1351`) and no line clamp.
- Prior art for lines: `dg-changes/mods/dg-changes/history-view.js:23-85`.
- Reference picture: `/home/dobraga/.local/state/herdr-core/default/files/t1d7/herdr-paste-1797008824274390500.png`.
- Run semantics today (explorers, amendment round 2026-12-11): `timeoutMinutes` limits each step's process, not the run (`exec.ts:38-39, 146`; `runner.ts:20, 60`). The daemon closes every `running` record as failed at start (`daemon.ts:62-63`) and, every 30 s, those whose pid is dead (`:88`); reads never close them (`history.ts:77`). One history line per change, merged by `run_id` (`history.ts:42-60`); the results file is written only when a run ends (`cli.ts:117`), and a retry seeds the steps before `--from` from it (`cli.ts:110-114`, `sets.js:140-143`). `onFailure` is only `stop` or `continue` (`sets.js:94`); nothing retries automatically. The scheduler skips a task already running in-process (`scheduler.ts:66-67`); the CLI does not check. `validateSet` returns every problem, each `Step N:`-prefixed (`sets.js:81-108`), but Save shows only the first in one banner (`main.js:569-572, 1149`).
- Research (researcher, 2026-12-11; read-only docs, nothing cloned). workflowbuilder: left palette with drag to the canvas (`apps/docs/.../features/node-library.mdx`); right properties panel opened by selection, forms from a JSON Schema per node type (`properties-sidebar.mdx`); "failures surface as inline errors on the node and the affected field" (`node-schemas/data-schema.md`), plus graph checks such as a reference to a removed connection (`apps/demo/.../plugins/validation/README.md`); model `nodes[{id, data:{type, properties}}]`, `edges[{id, source, target, sourceHandle}]`, and per-node run events (start, complete, fail, skip, waiting) streamed to the canvas (`guides/use-with-temporal.mdx`). Temporal (`temporalio/documentation`, `docs/encyclopedia/...`): retry policy defaults 1 s / 2.0 / 100× / unlimited / none non-retryable (`retry-policies.mdx`); Start-To-Close per attempt, Schedule-To-Close for the whole activity, heartbeats for long ones (`detecting-activity-failures.mdx`); Signals are asynchronous writes to a running workflow (`workflow-message-passing.mdx`); the Event History is "a complete and durable log" (`event-history.mdx`); "Temporal recommends that Activities be idempotent" (`activity-definition.mdx`); the default Workflow Id conflict policy fails a second open run (`workflowid-runid.mdx`).
- Lessons and verdicts (amendment round). Adopt now: (1) Approve continues the same waiting run, once (Temporal signals, one durable record, idempotent approve): D5, V7. (2) A waiting run survives restarts (durable state, not an orphan): D5, V7. (3) Problems shown on their node, in the side panel and as a toolbar count (workflowbuilder inline validation): D11, V15, V16. (4) Each node shows its own status and the reason of a skipped or failed step (workflowbuilder node status): D9, V12. (5) Timeout wording: per step, approval untimed (Temporal timeouts): D4, V17, V22. Already in the plan: selection-driven side panel (workflowbuilder properties panel); approval as a durable wait rather than a blocked process (Temporal signals); the history as the run record and `--from`/`--retry-of` as resume (Temporal event history). Defer (Non-goals, Open questions): automatic retries with backoff; per-step timeouts and a whole-run cap; step checkpoints for resume after a crash and live dots; a run lock; approval timeout or Reject (already open). Reject (Alternatives considered): drag palette; stored edges and branch handles; JSON-Schema forms; deterministic replay; heartbeats; Workflow Id reuse policies (run ids are already unique, `history.ts:40`).
- Explorers: 6 started (haiku/low). Replies came from 2 (set UI strings; follow-up: run paths, tabs, automations), 5 (toolkit; follow-up: no drag-and-drop) and 6 (docs, open plans, agent icons). Explorers 1, 3 and 4 never replied. The planner read `herdr.d.ts:55-80`, `service.ts`, `paths.ts`, `schedule.ts:1-30`, `exec.ts`, `cli.ts:1-125` and `main.js` ranges directly. Amendment round: 4 explorers (haiku/low: timeouts and restarts; history and retry reuse; `onFailure` and overlaps; panel validation display), all replied; 1 researcher (sonnet/low). Consultants: none (strong planner). Plan-review round 1 fixes are kept (D5 `statusText`, `announce`, plain `message`, unmet `when`; V17's docs pattern; the M9 question). The round-2 majors are fixed: Manual 6 names the real restart commands, and `FORCE_FALLBACK` has one owner (`main.js`, D10) and a check (V13).

## Task detail

### T1 Engine file, migration, one run path

1. `git switch -c feat/workflows`. Run `git mv tools/tasks/src/sets.js tools/tasks/src/workflows.js` and `git mv tools/tasks/test/sets.test.ts tools/tasks/test/workflows.test.ts`.
2. Engine: D1 wording, D3 line 3 and exports, `migrateTask` (D2, under `// legacy kind: tasks saved before workflows`), `soleStep`. Validation allows step kinds `command`, `prompt`, `workflow`, `task`. Then `cp tools/tasks/src/workflows.js dg-tasks/mods/dg-tasks/workflows.js`; the mod still imports `sets.js` until T3.
3. `tasks.ts`: types (`Task.kind` is `"workflow"`; the legacy kinds appear only in the input type of `migrateTask`), `parseTasks` migrates, and `MANAGED_FIELDS` gains `"steps"`.
4. `exec.ts`: D4. `cli.ts` and `history.ts` comments and help say workflow (`cli.ts:2-16`). Reword every comment or string that holds the word set, including `tasks.ts:10-11` and `cli.ts:108`, so V5 passes.
5. Tests:
   - `workflows.test.ts`: the renamed cases, plus `test("a stored set loads as a workflow", …)`, `test("a stored command loads as a one-step workflow", …)` (with `cwd`, and stale `steps` ignored) and `test("a stored prompt loads as a one-step workflow", …)` (permission defaults to read-only, workspace kept).
   - `exec.test.ts`: kind literals become `workflow`, plus `test("a one-step command workflow runs through the workflow engine", …)` (exit code, tail and document as before) and `test("a referenced one-step prompt runs in place with its input", …)`.
   - `owned_specs.test.ts`: the import path, plus `test("an owned command task loads as a workflow after a panel save", …)`. Sync a command spec into a store whose task already has `kind: "workflow"` and `steps`; `parseTasks` then gives one command step from the spec's command.
6. Run V1, V2, V5, V6, V18-V21.

### T2 Approval, side by side, `at`, inline runs

1. Engine: D5 and D6 in `validateWorkflow` and `runWorkflow`, `levelsOf`, `FIELDS.approval`; then `cp` to the mod.
2. `history.ts`: `waiting`. `tasks.ts`: `Step` gains `approval`, `message`, `parallel`, and `schedule` gains `at`.
3. `exec.ts`: `ExecCtx.approve`, `waiting` passed through, `resolveSteps` copies `parallel` and refuses nested approvals, `docSteps` by index.
4. `cli.ts`: `--approve` (D5), which checks `latest` for a `waiting` run of this task first and then continues under that run id; `run-inline` (D8), sharing the run function with `run`; help lines for both. `list` prints `cron: null` and `at: <ISO>` for an at task, and `next` is its `at` time while unfired and not paused. `Task.schedule` (`tasks.ts:29`) becomes `{ cron: string } | { at: string }`.
5. `schedule.ts` and `scheduler.ts`: D7.
6. Tests:
   - `workflows.test.ts`: `"an approval step stops the run as waiting"`, `"approve resumes at the approval step"`, `"side-by-side steps run at the same time"` (each `execStep` awaits a promise released only when both started), `"a side-by-side step cannot use a result from its own layer"`, `"retry from a side-by-side step reruns its whole layer"`, `"a layer holds at most 3 steps"`, and a `prev_ok` case over a mixed layer.
   - `exec.test.ts`: `"a waiting workflow resumes with approve"` and `"a nested workflow with an approval step is refused"`.
   - `schedule.test.ts`: `"an at trigger fires once at its time"`, `"an at trigger missed beyond catch-up is recorded missed"` and `"nextRun of an at trigger is its time until it fired"`, `"an edited at fires again"`.
   - `approve.test.ts`: spawn the CLI as `inline.test.ts` does, with `HERDR_TASKS_HOME` a temp dir whose `.config/herdr-app/data/tasks/tasks.json` (`paths.ts:7, 10`) holds one workflow `{id: "w", name: "w", folder: <temp dir>, schedule: null, steps: [s1 command `echo a`, s2 approval, s3 command `echo b`]}`. `"approve continues the same run"`: `run w --wait` exits 0 and `history.jsonl` holds one run, `waiting`; `run w --from s2 --retry-of <run> --approve --wait` exits 0; `latest` still holds exactly that one run id, status `done`, with `s3` done. `"approving a run that is not waiting is refused"`: the same approve again exits 1, stderr holds `is not waiting`, and the history line count is unchanged.
   - `history_runner.test.ts`: `"a waiting run is not an orphan"` (`orphans` of a file holding one `waiting` record is empty).
   - `inline.test.ts`: spawn `bun tools/tasks/src/cli.ts run-inline '<json>' --wait` with `HERDR_TASKS_HOME` set to a temp dir (`paths.ts:5`), for `"run-inline runs a one-step workflow and records it in history"` (exit 0, `history.jsonl` holds the id) and `"run-inline refuses an invalid workflow"` (empty steps, exit 1, stderr names the problem).
7. Run V1, V2, V5, V7-V10.

### T3 Panel read side

1. `git rm dg-tasks/mods/dg-tasks/sets.js`. Imports in `main.js` and `store.js` come from `./workflows.js`. `store.js`: `parseStore` migrates (D2), `needsBackup(text)`, `scheduled` counts `at`, and the header comment is rewritten.
2. `main.js`: D12, D5's panel parts, D8's `runScript` and `stab-` button, D9 and D10 (`renderCanvas`, `approve`, `FORCE_FALLBACK`, backup in `saveStore`), and `waiting` in `statusColor`, `statusText` and history rows. In T3, `main.js:791, 912, 936` call `human(r.schedule.cron)`; replace with `scheduleText(r)`, which returns `human(cron)` or `Once at YYYY-MM-DD HH:mm` (local time) for an at task. In the old form, mechanically rename every `"set"`/`Set` string and comparison to `"workflow"`/`Workflow` (KINDS entry, `f.kind` comparisons, labels); no behaviour change. T4 replaces the form.
3. Create `graph.js` (D9 model) and the SVGs, using the lucide markup with stroke `currentColor` and the standard 24-unit header. `workflow.svg`: `<rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/>`. `zap.svg`: `<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>`. `user-check.svg`: `<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>`.
4. Tests:
   - `migrate.test.mjs` (imports `../mods/dg-tasks/store.js`): `"a stored set loads as a workflow"`, `"stored commands and prompts load as one-step workflows"` (pins kept), `"a store with legacy kinds needs a backup, a converted one does not"`.
   - `graph.test.mjs`: `"edges: one to many fans out"`, `"edges: equal layers run in lanes"`, `"nodes: trigger first, then one row per layer"`, `"nodes: status comes from the last finished run"` (also running and missing), `"nodes: a skipped or failed step carries its reason"` (a done step has `reason: null`).
5. Confirm D2's remote read; if it does not go through `parseStore`, route it through `parseStore` and say so in the hand-back.
6. Run V2-V4, V11-V14, V18-V21.

### T4 Editor tab and docs

1. `main.js`: D11. `edit` opens the tab. Editor mode goes in `init`/`render`. Add `renderEditor` and `renderSide`, and turn `stepEditor`/`stepsOut` (and `KIND_GLYPH`, all in `dg-tasks/mods/dg-tasks/main.js`; confirm each with `rg -n` before editing) into the unified step model (`command`, `prompt`, `task`, `approval`, plus `when`, `onFailure`, `parallel`, and the textarea/input states). `save` writes `{id, name, kind: "workflow", steps, schedule, workspace?, catchUpMinutes?, paused: false, pinned?}` and closes the tab. Remove the in-panel form view and `KIND_GLYPH` uses that no longer apply. Keep every helper name that V20 and V21 pin.
2. `graph.js`: `newDraft`, `normalizeParallel`, `insertAt`, `layerEnd`, `problemsByNode` (D11). `graph.test.mjs`: `"a new workflow starts with a trigger and one empty step"`, `"removing the first step of a layer keeps the layer"` (the next step becomes the layer head), `"insert after a layer starts a new layer"`, `"problems map to their node by step number"` (a `Step 2:` problem goes to the second step's id; a problem without the prefix goes to `workflow`).
   In `main.js`, the editor's problem marks, side-panel list, toolbar count and `f.checked` follow D11 "Problems on their node".
3. Docs:
   - README: kinds become "every task is a workflow", New and Edit open the editor in its own tab, plus Approve, run-once triggers, side-by-side steps, and scripts running as one-step workflows.
   - RECIPE: a `**Workflows:**` paragraph (steps, layers, approval, `--approve`, `at`, the legacy kind conversion with backup `tasks.json.pre-workflows`), with the sentences "The timeout applies to each step (side-by-side steps each their own; an approval step waits with no timeout)." and "Approve continues the same run; a second Approve is refused." A `**Form view (workflow editor, own tab):**` paragraph. The Detail view paragraph keeps "code card" and adds the canvas. The module list adds `workflows.js` and `graph.js`. Art adds the three SVGs.
   - Keep every wording that V17 lists.
   - Reword every line that `rg -i '\bsets?\b' dg-tasks/README.md dg-tasks/RECIPE.md` lists (16 lines: README 4, RECIPE 12; the list below names the main ones: RECIPE Filter, Inbox glyph, row preview, Detail, Form view, Run, Retry, the Sets paragraph, the module line, the Art line, the Tests line): set becomes workflow and `sets.js` becomes `workflows.js`; a line may keep the word only if it says `legacy kind`.
4. Run V2-V4, V12, V13, V15-V21.

### T5 Skill

1. `SKILL.md`:
   - Description and table: one row `| workflow | trigger (manual, cron, "at") plus steps: command, prompt, saved task, approval; parallel steps side by side | background |`, plus the script row.
   - `## Workflows`: step shapes, layers (max 3, earlier-layer references, shared worktree), approval and `waiting`, and "legacy kind `command`/`prompt`/`set` is read as `workflow`; the panel saves it back after a backup `tasks.json.pre-workflows`".
   - CLI block adds `--approve` ("continues the same run"; refused with `is not waiting` otherwise) and `run-inline`.
   - The same timeout sentence as RECIPE: "The timeout applies to each step (side-by-side steps each their own; an approval step waits with no timeout)."
   - Troubleshooting: a `waiting` run needs Approve; restart the service after upgrading (`systemctl --user restart herdr-tasks.service`).
   - Store fields: replace `command`/`prompt` with `steps` and `schedule: {cron}|{at}|null`.
2. `triggers.jsonl`: the `set` prompts say workflow; add `{"prompt": "approve the waiting Herdr workflow", "should_trigger": true}`.
3. Run V22.

## Tests

- T1: migration of every legacy kind (happy: set, command, prompt; edge: stale `steps`, missing permission, an owned command after a panel save); the one run path (exit code, tail and document unchanged for one command; a referenced prompt inlined with its input). V1, V2, V5, V6, V18-V21.
- T2: approval (waits, resumes, nested refused; continues the same run id; a second approve refused; a waiting run is not an orphan); layers (concurrency, own-layer reference, retry snap, max 3, `prev_ok` over a mixed layer); `at` (fires once, missed, `nextRun`); inline (runs and records; edge: invalid workflow). V1, V2, V5, V7-V10.
- T3: panel migration and backup detection (edge: an already-converted store needs no backup); graph model (fan-out, lanes, rows, statuses, running, missing; edge: skipped and failed reasons). V2-V4, V11-V14, V18-V21.
- T4: editor pure ops (new draft, remove a layer head, insert after a layer; problems by step number, edge: an unprefixed problem); UI wiring by `rg`. V2-V4, V12, V13, V15-V21.
- T5: n/a: docs only; V22 checks the wording and that `triggers.jsonl` parses.

## Manual steps

1. Open Tasks at its default width, dark and light theme, on a workflow with a schedule, a prompt, a command, a nested workflow, layers of 2 and 3 and an approval. Check the same workflow in the editor tab: cards in rows, dashed lines meeting the card centres, rings before any run. If the lines are wrong, set `FORCE_FALLBACK = true` (D10).
2. Run it: the trigger dot is yellow while running, and the run ends "waiting" (accent) in History and in the panel's Inbox tab, with a toast. Approve on the canvas: the rest runs, the dots update, and History keeps one row for the run (waiting, then done) while its Inbox item turns into the result. A skipped step shows its reason under its text.
3. With a backup of `tasks.json`, put in one task of each legacy kind (`command`, `prompt`, `set`). After installing, each shows as a workflow and runs as before. After any save, `tasks.json.pre-workflows` holds the old text and `tasks.json` says `"kind": "workflow"`. The dg-skills owned tasks still run after their next sync.
4. Click `+`: a tab "New workflow" opens with a Trigger card and one empty command step selected. Add a Prompt by "+" between layers, an Approval and a side-by-side step, then Save: the tab closes and the panel lists it. Edit reopens it, and Cancel closes the tab. Clear a command and Save: nothing is saved, that card turns red, the side panel lists the problem and the toolbar says `1 problem`; fix it and the marks clear. Also check Schedule → "Once at a time" with a past time (refused) and a time 2 minutes ahead (runs once). Script ▶ runs in History, and its terminal button opens a tab.
5. On a remote machine: run `./install.sh dg-tasks` there, then run and edit a workflow from the panel on that machine.
6. Restart the local scheduler so it loads the new engine. Linux: `systemctl --user restart herdr-tasks.service` (unit name `service.ts:18`; `herdr-tasks service install` runs `enable --now`, which does not restart a running unit). macOS: `launchctl kickstart -k gui/$(id -u)/dev.herdr.tasks` (label `service.ts:17`) [UNVERIFIED: not tried on macOS]. Then `herdr-tasks service status` shows `active: true`. Restart once more while a run is waiting: it stays waiting, and Approve still continues it.

## Todo

- [x] T1 Engine file, migration, one run path (V1, V2, V5, V6, V18, V19, V20, V21)
- [x] T2 Approval, side by side, at, inline (V1, V2, V5, V7, V8, V9, V10)
- [x] T3 Panel read side (V2, V3, V4, V11, V12, V13, V14, V18, V19, V20, V21)
- [x] T4 Editor tab and docs (V2, V3, V4, V12, V13, V15, V16, V17, V18, V19, V20, V21)
- [x] T5 Skill (V22)
- [ ] T6 Verify and close (verify_plan.py)
- [ ] Manual steps 1-6 (live)

## As built at close

- Ran in the worktree `../herdr-mods-workflows` on `feat/workflows` (not `git switch -c`), so the session on `feat/openbot-top5` stayed untouched. Commits: 79169e2 (T1), 8a4f0d6 (T2), 17d84b3 (T3 and T4 together, D13). T5 is uncommitted in dotfiles; `triggers.jsonl` there is gitignored.
- Deviation: T2 added one test in `tools/tasks/test/scheduler.test.ts`, outside its owns; the session accepts it.
- Deviation: V4's clause `! rg -q '["(command|prompt|set)", "(Command|Prompt|Set)"]'` contradicted D11's KIND control (`["command", "Command"], ["prompt", "Prompt"], ...`), which V16 and V20 also need. The session replaced it with `! rg -q 'const KINDS' dg-tasks/mods/dg-tasks/main.js`.
- T3 kept a full PROMPT box under the canvas for a one-step prompt workflow; the toast for a waiting run shows even when notifications are off.
- T4: Save re-reads `tasks.json` before writing; `validTask` in `store.js` is unused.
- T5 fixed by the session: a layer holds at most 3 steps (the worker wrote 3 layers).
- Validated by build and tests only, NOT tested live. Manual 1-6 stay open.
Planner: opus/high, tokens not recorded, explorers 5, follow-ups 0, consult 0, plan-review 0/10/5 then 0/1/1 (round 2).

## Baseline
```text
549e1dcdbdb768ad6bc0be84d68f2bc867f9dea7
```
