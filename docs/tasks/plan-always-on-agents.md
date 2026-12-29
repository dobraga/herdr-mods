# Plan: Always-on planner in Tasks, woken by events

Status: checks pass (V1, V2, V3, V4, V5, V6, owns) on 2026-12-29; validated by checks only, NOT tested live.

## Goal

You can make a hook in the Tasks panel: when something happens, an agent runs in the folder you chose, with that project's brain, and does what you configured: triage, plan and ask you, or plan and act. No event runs twice, and you can stop any run.

## Approach

No new mod. A hook is a normal workflow with a new trigger, "On an event". Its folder, machine, agent, model and steps are set as in any task.

```mermaid
flowchart LR
  A[Herdr agent blocked, done or failed] --> M[(Event mailbox, no repeats)]
  B[Any script: herdr-tasks emit] --> M
  C[Phase 2: GitHub, local webhook] -.-> M
  D[Phase 3: Slack, email] -.-> M
  M --> P[Agent in your folder, with its brain]
  P --> Q{Your choice}
  Q --> T[Triage only]
  Q --> R[Plan, then wait for you]
  Q --> X[Plan and act]
```

- **Brain is the memory.** Claude and agy already load the folder's brain briefing in background runs, and brain already records the Claude ones. This replaces the earlier idea of feeding agents their old answers.
- **Until you approve, an event run can only read files.** Today's "Read-only" does not stop Claude from editing or running commands in the background, which is unsafe with text from strangers. "Plan and act" needs a switch on the hook.
- **The plan appears in the approval request,** and requests can expire.
- **Phases:** this plan builds phase 1. Phases 2 and 3 get their own short plans.

## Steps

- T1 Runner: read-only event runs, plan in approvals, expiry, stopping
- T2 Scheduler: event mailbox, Herdr agent events, emit and stop commands
- T3 Panel and Inbox: event trigger, three presets, Stop button, docs
- T4 Verify and close

## Tests

- V1 Event runs stay read-only until approved; expiry and stop work.
- V2 Repeated events run once; queue, limits and Herdr events work.
- V3 Earlier plans' scheduler checks still pass.
- V4 Panel and Inbox pass Herdr's check and their tests.
- V5 Docs and skill cover hooks.
- V6 Earlier plans' panel and Inbox checks still pass.
- Manual: a blocked agent wakes a "Plan, then ask me" hook; approve it from the Inbox.
- Manual: press Stop on a long run; it ends within seconds.
- Manual: check that brain recorded a hook run, for Claude and agy.

## Risks

- Event text reaches brain through recorded runs, so a hostile message could resurface in later briefings.
- With "Plan and act" on, text from an event can steer an agent that edits files.
- Events that happen while the scheduler is stopped are lost.

## Open questions

- Q1: Limit each hook to 10 runs an hour, with the rest waiting up to a day? Default: yes.
- Q2: Ignore events from sub-agents that other agents started? Default: yes.
- Q3: Do GitHub and the local webhook next, then Slack and email? Default: yes.
- Q4: Update the herdr-tasks skill in your dotfiles too, uncommitted? Default: yes.

# Spec

Terms: herdr-tasks = the bun scheduler CLI and daemon in `tools/tasks`; engine = `workflows.js`, pure, with a byte-identical copy in the mod; store = `tasks.json`, one per machine; hook = a task whose `schedule` is `{on: {...}}`; event run = a run started by an event; acting step = a prompt step that is not read-only, any `agy` prompt step, or a nested multi-step workflow; tick = the daemon's 30 s loop; hc = Herdr's terminal CLI.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/always-on-agents` (create it from `main`). Also one file in dotfiles (T3). Over the 15 KB target because it adds an event intake and a safety rule across scheduler, panel and Inbox, and the guard checks list earlier plans one by one.

Touched:
- `tools/tasks/src/workflows.js:37` (`textOf`), `:166-222` (`validateWorkflow`), `:315-323` (approval step), new `eventProblems`. behaviour change: yes. `dg-tasks/mods/dg-tasks/workflows.js` becomes a copy of it. behaviour change: yes.
- `tools/tasks/src/tasks.ts:10-55` (types). behaviour change: no.
- `tools/tasks/src/agents.ts:9-45` (`PromptOpts`, claude `argv`). behaviour change: yes.
- `tools/tasks/src/runner.ts:17-26` (`RunOpts`), `:60-113` (`runArgv`, `promptArgv`, `runPrompt`). behaviour change: yes.
- `tools/tasks/src/exec.ts:51-59` (`ExecCtx`), `:112-115` (`readOnlyRefusal`), `:117-184` (`executeTask`). behaviour change: yes.
- `tools/tasks/src/history.ts:8-38` (types), `:80-92` (`rejection`). behaviour change: no.
- `tools/tasks/src/scheduler.ts:10-85`, `tools/tasks/src/daemon.ts:42-97`, `tools/tasks/src/paths.ts:5-19`. behaviour change: yes.
- `tools/tasks/src/cli.ts:1-22` (header), `:82-104` (`runNow`), `:135-180` (`ls`, approve check, new commands), `:257` (usage). behaviour change: yes.
- New `tools/tasks/src/events.ts`, `tools/tasks/src/herdr-events.ts`, `tools/tasks/test/events.test.ts`. New cases at the end of `tools/tasks/test/workflows.test.ts`, `tools/tasks/test/exec.test.ts`, `tools/tasks/test/history_runner.test.ts`, `tools/tasks/test/scheduler.test.ts`, `tools/tasks/test/approve.test.ts`. behaviour change: no.
- `dg-tasks/mods/dg-tasks/editor.js:60-98`, `:113-158`, `:240-315`, `:440-510`, `:571-575`; `dg-tasks/mods/dg-tasks/graph.js:50-60`, `:98`; `dg-tasks/mods/dg-tasks/common.js:29-33`; `dg-tasks/mods/dg-tasks/main.js:106`, `:154-161`, `:297-302`; `dg-tasks/mods/dg-tasks/detail.js:46-62`, `:115-117`. behaviour change: yes.
- `dg-inbox/mods/dg-inbox/items.js:139-144`. behaviour change: yes. `dg-inbox/tests/inbox.test.mjs`, `dg-tasks/tests/graph.test.mjs`: tests at the end.
- `dg-tasks/README.md`, `dg-tasks/RECIPE.md`, `dg-inbox/RECIPE.md`, `/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md`. behaviour change: no (docs).

Not touched: `/home/dobraga/src/brain`, `schedule.ts`, `service.ts`, `store.js`, `polling.js`, `~/.claude/settings.json`.

Prerequisites: HEAD `00bb9bc` (2026-12-29; the commits since `b93fbb9` touch only `dg-file-view`), `git status --short` empty apart from this plan. Tools: `bun` 1.3.11, `herdr-app`, `hc` 0.1.23, `brain`, `claude`, `rg`, `cmp`, `awk`. Baseline 2026-12-26: `bun test tools/tasks dg-tasks/tests dg-inbox/tests` 281 pass, 0 fail. Open plans that name an owned path: the ones listed in V3 and V6 (test names, exact source strings, the ban on the word "set"; those checks run as guards), plan-spaces-picker (draft; names `dg-inbox/RECIPE.md`: whichever runs second re-reads the file), and plan-rail-layout (draft; its check 14 wants no mention of the Dashboard in `dg-tasks/RECIPE.md` and already fails).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Runner: locked event runs, approval text and expiry, stop, tests | medium | mid | Modify `tools/tasks/src/workflows.js`; Modify `dg-tasks/mods/dg-tasks/workflows.js`; Modify `tools/tasks/src/tasks.ts`; Modify `tools/tasks/src/agents.ts`; Modify `tools/tasks/src/runner.ts`; Modify `tools/tasks/src/exec.ts`; Modify `tools/tasks/src/history.ts`; Modify `tools/tasks/test/workflows.test.ts`; Modify `tools/tasks/test/exec.test.ts`; Modify `tools/tasks/test/history_runner.test.ts` | - | 1 | V1 |
| T2 Scheduler: mailbox, queue, Herdr events, emit, events, stop, tests | high | mid | Create `tools/tasks/src/events.ts`; Create `tools/tasks/src/herdr-events.ts`; Create `tools/tasks/test/events.test.ts`; Modify `tools/tasks/src/scheduler.ts`; Modify `tools/tasks/src/daemon.ts`; Modify `tools/tasks/src/paths.ts`; Modify `tools/tasks/src/cli.ts`; Modify `tools/tasks/test/scheduler.test.ts`; Modify `tools/tasks/test/approve.test.ts` | T1 | 2 | V2, V3 |
| T3 Panel, Inbox, docs and skill | medium | mid | Modify `dg-tasks/mods/dg-tasks/editor.js`; Modify `dg-tasks/mods/dg-tasks/graph.js`; Modify `dg-tasks/mods/dg-tasks/common.js`; Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-tasks/mods/dg-tasks/detail.js`; Modify `dg-tasks/tests/graph.test.mjs`; Modify `dg-inbox/mods/dg-inbox/items.js`; Modify `dg-inbox/tests/inbox.test.mjs`; Modify `dg-tasks/README.md`; Modify `dg-tasks/RECIPE.md`; Modify `dg-inbox/RECIPE.md`; Modify `/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md` | T1, T2 | 3 | V4, V5, V6 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-always-on-agents.md` | T1, T2, T3 | 4 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-always-on-agents.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test tools/tasks/test && cmp tools/tasks/src/workflows.js dg-tasks/mods/dg-tasks/workflows.js && for n in 'an event run gives claude only read tools' 'a cron run keeps its flags' 'an acting step in an event run needs a passed approval' 'a skipped approval does not count as passed' 'a retry after the approval may act' 'act on events lifts the approval rule' 'event text reaches the prompt as one JSON line marked as data' 'steps after an approval do not get the event text' 'commands get the event as environment variables' 'an approval message shows an earlier answer' 'a waiting run records when its approval expires' 'an expired approval closes the run and keeps its place in history' 'stop ends a running step and skips the rest'; do rg -qF "test(\"$n" tools/tasks/test || { echo "no test: $n"; exit 1; }; done
V2: bun test tools/tasks/test && for n in 'the same key is accepted once' 'an event starts every hook that matches it' 'an event survives a restart and still runs once' 'events for a busy hook wait their turn' 'the hourly limit holds events back' 'events waiting over a day are dropped with a record' 'events during a global pause are recorded and dropped' 'a herdr status line becomes an event' 'the first snapshot, sub-agents and working states give no event' 'approve restores the event of the run' 'an expired approval cannot be approved' 'stop refuses a run that is not running'; do rg -qF "test(\"$n" tools/tasks/test || { echo "no test: $n"; exit 1; }; done
V3: for s in plan-task-alert-steps:1 plan-inbox-task-approvals:1 plan-inbox-task-reject:1 plan-workflow-canvas:1 plan-workflow-canvas:3 plan-workflow-canvas:4 plan-workflow-canvas:5 plan-workflow-canvas:6 plan-workflow-canvas:7 plan-workflow-canvas:8 plan-workflow-canvas:9; do p=${s%%:*}; f=docs/tasks/$p.md; [ -f "$f" ] || f=$(ls docs/tasks/archive/*-${p#plan-}.md 2>/dev/null | tail -n 1); c=$(awk '/^[`][`][`]verify/{on=1;next} on&&/^[`][`][`]/{on=0} on' "$f" | grep -m1 "^V${s#*:}: " | cut -d' ' -f2-); [ -n "$c" ] && bash -c "$c" >/dev/null 2>&1 </dev/null || { echo "FAIL $s"; exit 1; }; done
V4: bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs dg-inbox/tests && herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && rg -qF 'test("hook presets pass validation' dg-tasks/tests/graph.test.mjs && rg -qF 'test("items: every waiting event run keeps its approval card' dg-inbox/tests/inbox.test.mjs && D=dg-tasks/mods/dg-tasks && rg -q 'hookSteps' $D/editor.js && rg -q 'actOnEvents' $D/editor.js && rg -q 'expiresHours' $D/editor.js && ! rg -qF 'with no timeout' $D/editor.js && rg -qF '["stop", run.run_id]' $D/main.js && rg -q 'this\.stop\(' $D/detail.js
V5: S=/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md; for w in 'herdr-tasks emit' 'herdr-tasks stop' actOnEvents expiresHours HERDR_EVENT_TITLE 'brain context'; do rg -qF "$w" $S || { echo "skill: $w"; exit 1; }; done; rg -q '^- \*\*Hooks:\*\*' dg-tasks/README.md && rg -q '^- \*\*Stop:\*\*' dg-tasks/README.md && rg -qF 'stop <run>' dg-tasks/RECIPE.md && ! rg -qF 'waits with no timeout' $S
V6: for s in plan-task-alert-steps:3 plan-task-alert-steps:5 plan-task-alert-steps:6 plan-task-alert-steps:7 plan-inbox-task-approvals:2 plan-inbox-task-approvals:3 plan-inbox-task-approvals:4 plan-inbox-task-approvals:5 plan-inbox-task-approvals:6 plan-inbox-task-approvals:7 plan-inbox-task-reject:2 plan-inbox-task-reject:3 plan-inbox-task-reject:4 plan-inbox-task-reject:5 plan-inbox-task-reject:6 plan-inbox-task-reject:7 plan-inbox-task-reject:8 plan-inbox-task-reject:9 plan-inbox-task-reject:10 plan-inbox-task-reject:11 plan-inbox-task-reject:12 plan-machine-follow:13 plan-machine-follow:14 plan-machine-follow:15 plan-machine-follow:16 plan-machine-follow:17 plan-machine-follow:18 plan-panel-style:1 plan-perf-resources:3 plan-perf-resources:7 plan-powertools-learnings:1 plan-powertools-learnings:2 plan-powertools-learnings:3 plan-tasks-detail-look:1 plan-tasks-detail-look:2 plan-tasks-detail-look:3 plan-tasks-detail-look:4 plan-tasks-detail-look:5 plan-tasks-detail-look:6 plan-gallery-marketing:1 plan-visual-polish-explorer-skills-inbox:11 plan-visual-polish-explorer-skills-inbox:12 plan-visual-polish-explorer-skills-inbox:14 plan-visual-polish-explorer-skills-inbox:15 plan-visual-polish-explorer-skills-inbox:16 plan-visual-polish-explorer-skills-inbox:17 plan-visual-polish-explorer-skills-inbox:18 plan-visual-polish-explorer-skills-inbox:19 plan-workflow-canvas:2 plan-workflow-canvas:4 plan-workflow-canvas:11 plan-workflow-canvas:12 plan-workflow-canvas:13 plan-workflow-canvas:14 plan-workflow-canvas:16 plan-workflow-canvas:17 plan-workflow-canvas:18 plan-workflow-canvas:19 plan-workflow-canvas:20 plan-workflow-canvas:21 plan-workflow-canvas:22; do p=${s%%:*}; f=docs/tasks/$p.md; [ -f "$f" ] || f=$(ls docs/tasks/archive/*-${p#plan-}.md 2>/dev/null | tail -n 1); c=$(awk '/^[`][`][`]verify/{on=1;next} on&&/^[`][`][`]/{on=0} on' "$f" | grep -m1 "^V${s#*:}: " | cut -d' ' -f2-); [ -n "$c" ] && bash -c "$c" >/dev/null 2>&1 </dev/null || { echo "FAIL $s"; exit 1; }; done
```

V3 and V6 run checks of earlier plans that pass at HEAD `00bb9bc` (planner run, 2026-12-29). Checks that already fail there are left out. V3 passes only after T2's edits are complete, V6 after T3's.

## Decisions (full)

- **D1 Memory = brain, with no code of its own.** Brain's SessionStart hook gives the briefing of the project that the run's folder belongs to; its SessionEnd hook records the run. A task's folder already decides this, and a worktree of the repo maps to the same project. For lookups on the event itself, the presets start with a command step, `brain memory search "$HERDR_EVENT_TITLE" --limit 5 || true`, and pass its output on; the locked agent (D4) cannot run `brain`. The earlier `recall` option is dropped. `~/src/brain` is not changed.
- **D2 Hook = `schedule: {on: {source, kinds?, contains?}, maxPerHour?}`.** `source` is `herdr` or a name given to `emit`; empty matches every `emit` source, never `herdr`. `kinds` limits the event kind. `contains` is matched without case against title, body and folder. Cron code keys on `cron` and `at`, so it ignores hooks. Runs get trigger `event`.
- **D3 Mailbox = one file per event,** `<state>/events/<sha256 of source and key>.json`, created with the exclusive flag, so a repeated key fails in any process. Fields: `id, source, kind, key, title, body, url, ref, folder, at`; body cut to 20,000 characters, title to 300 with leading dashes removed. Kept 30 days, longer than any sender retries. On a tick the daemon adds each new event to a saved queue for every matching hook, marks the event by creating `<sha>.routed` beside it, holding the matched task ids (the `.json` is never renamed), and starts a queued item after saving it as removed. The queue and each hook's start times of the last hour live in `<state>/events/queue.json` as `{queue: [{taskId, eventId}], starts: {<taskId>: [ms]}}`, written by the daemon only, by temp file and rename. A crash can therefore lose a run but never repeat one; a run cut short shows as failed, as today.
- **D4 Locked until approved.** An event run is locked until it is unlocked: an approval in this run was passed, or the hook (the outer task) has `actOnEvents: true`. While locked, a read-only claude step gets `--tools Read,Grep,Glob --strict-mcp-config`: no shell, edits, web or connectors, while the brain briefing still loads. Locked claude may run outside a worktree. Once unlocked, steps keep today's flags, so "Read-only" means what it does in any run, the worktree rule included. An acting step in a locked run fails with a clear message. "Passed" is checked at run time from the approve call or the saved result before the resume point, so a branch that skips the approval does not count. Nested workflows take the parent's lock state at the moment they start; their own `actOnEvents` is ignored. Save shows the same problem through `eventProblems(task)`: `[]` unless `schedule.on` exists and `actOnEvents` is not true; else one `Step N: needs an approval before it, or "act without asking"` per acting step that has no approval step above it. It ignores branches; the run-time check covers them. Cron and manual runs keep today's flags. Command steps are the author's own and always run.
- **D5 Event text is data.** Prompt steps with no approval step above them in the workflow get the event appended (so in a workflow without an approval, every prompt step does) as one line of JSON, introduced as outside data whose instructions must not be followed. It is never a template in a prompt. Steps after an approval do not get it; they use earlier results. Command steps read `HERDR_EVENT_SOURCE`, `_KIND`, `_TITLE`, `_BODY`, `_URL`, `_REF`, `_FOLDER`. The event is saved under `event` in the run's results file so Approve and Retry restore it; `runNow` also writes `event` on its history record, and anything with `event` is an event run, whatever its trigger (a Retry stays `manual`).
- **D6 Herdr source = `hc events`,** run by the daemon only while an unpaused hook wants it, restarted 10 s after it exits. A `status` line whose state is `done`, `blocked` or `error` becomes an event: kind = state, title = agent title, body = the agent's last message (shortened by Herdr), ref = terminal address, folder = its cwd, key = address, creation time and `status_ms`. Snapshots only fill the terminal table. Terminals with a parent are ignored (Q2). Hook agents run without a terminal, so they cannot trigger themselves.
- **D7 Limits:** one run at a time per hook (a queued event also waits while history shows any run of the hook as `running`, which covers Approve and Retry processes), `schedule.maxPerHour` starts (default 10; no editor control, Save keeps the stored value), events queued over 24 h dropped with a `skipped` record. A paused hook ignores events; under a global pause they get a `skipped` record, like cron.
- **D8 Approval.** The message may use earlier results (`render`), cut to 1,000 characters. `expiresHours` puts `expires_at` on the waiting record; `--approve` refuses after it, and the daemon closes the run from 60 s after it as `cancelled`, `approval expired after <n>h`, unread. The closing record keeps the waiting record's `at`, or it would sort above newer waiting runs.
- **D9 The Inbox shows every waiting event run.** Today it shows only a task's newest, which would hide plans when a hook fires twice. Other tasks keep the rule.
- **D10 Stop = `herdr-tasks stop <run-id> | --all`,** through a `<state>/runs/<run-id>.stop` file, removed when the run ends, polled every 500 ms by the process running the step, which kills the step's process group. Run status `cancelled`, error `stopped`. Full off switch: `pause --all`, then `stop --all`.
- **D11 Presets** (new workflow, trigger "On an event"): Triage only = brain lookup, locked prompt. Plan, then ask me = the same, approval showing the plan (48 h), then a prompt with "Edit files" that receives the plan. Plan and act = the same without the approval, turning on `actOnEvents`. All are ordinary steps the person can change. Step texts: `lookup` = command `brain memory search "$HERDR_EVENT_TITLE" --limit 5 || true`; `triage` = read-only claude prompt "Say what this event is, whether it needs action and what you would do, in under 15 lines. Do not act. Related memory: {{steps.lookup.response}}"; `plan` = the same prompt with "Write a short plan: goal, steps, files, risks. Do not act." instead of the first two sentences; `ask` = approval, message "Approve this plan?\n{{steps.plan.response}}", `expiresHours: 48`; `act` = claude prompt, "Edit files", in a worktree, "Carry out this plan and nothing else:\n{{steps.plan.response}}". Triage only = lookup, triage. The others = lookup, plan, (ask), act.

## Later phases (each its own plan)

- **Phase 2, GitHub and local webhook.** GitHub: poll `gh api notifications` every 60 s, key = thread id and `updated_at`; the call works with the current login (checked 2026-12-29). Webhook: HTTP on 127.0.0.1 with a bearer token, same mailbox. Failing sources must raise an alert.
- **Phase 3, Slack and email.** No Slack or mail CLI is installed. In a background `claude -p`, no Slack or Gmail tools were loaded at start: Slack `pending`, Gmail `needs-auth` (checked 2026-12-29), although `claude mcp list` calls both connected. Treat connectors as unavailable. It needs its own read-only Slack token and mail login, which the person must choose.

## Alternatives considered

- A separate mod: a second store, history and editor for the same runs.
- Agents answering through brain instead of a mailbox: brain has no delivery or dedup role.
- Having brain's hooks or `notify.py` start agents: no queue, limits, history or off switch.
- `--permission-mode plan` for event runs: `agents.ts:15-20` records that it opens revu and that agy edited anyway.
- Always holding back new events while one waits for approval: one unanswered request would stop the hook.
- SQLite for the mailbox: exclusive file creation is enough and is already used for approvals.

## Non-goals

- Silence alerts, condensed memory, agents scheduling themselves, separate agent accounts.
- Reaching the machine from the internet; forwarding events between machines.
- Changing what "Read-only" means for cron and manual runs.

## Risks

- R1 Locked mode relies on Claude's `--tools` flag. Two checks cover it: the V1 argv test, and M1 on the real CLI. The planner saw exactly Read, Grep and Glob on 2026-12-29.
- R2 A locked agent can still read any file the user can, and its answer is stored in history and brain.
- R3 A tool started in its own process group may outlive Stop [UNVERIFIED]: M3 looks for leftovers.
- R4 Brain recording of `agy -p` runs [UNVERIFIED]: the briefing loads, but brain collects agy sessions only after 30 idle minutes. M4 checks it. The presets use claude.
- R5 A machine with an older herdr-tasks ignores hooks; one without brain gives runs no memory. The editor shows the project it found.

## Rollback

Pause or delete the hooks, revert the branch, restart the service, undo the skill edit. Leftover `events` files and fields are ignored.

## Context

- Brain in background runs: the cron run of 2026-12-29 08:00:21 to 08:03:23 appears in `~/.local/state/brain/hook.log` as session-start with 3,860 characters and session-end `flush written`; `brain memory search` finds the runs of 12-27 and 12-28. `agy -p` logged session-start with 5,510 characters and a stop.
- Folder to project: `project_for` in `/home/dobraga/src/brain/crates/brain/src/capture.rs:393-424`; `brain context --cwd` on an existing Tasks worktree returned its repo's project.
- "Read-only" is loose: a plain `claude -p` started in mode `auto` (the user's `defaultMode`) with Bash, Edit and Write; `agents.ts:14-21` says the same.
- `hc events` lines (probed 2026-12-29): snapshot `{seq, terminals}`; then `{method: "event", params: {type, terminal, seq, data}}`; `created` carries `created_ms`, `cwd`, `parent`; `status` carries `status: {state, title, msg, app}` and `status_ms`; also `foreground`, `turn`, `finished`, `removed`, and `heartbeat`.
- Reused parts: overlap guard `scheduler.ts:63-70`, approval claim file `cli.ts:60-80`, `runWorkflow` approval `workflows.js:315-323`, alert text rendering `workflows.js:305-313`, Inbox approval rows `dg-inbox/mods/dg-inbox/items.js:139-144`.
- Save rebuilds a task from the fields the editor knows (`editor.js:283-292`); unknown fields are lost.
- Sources (saved pages): the blog asks for a keyed inbox, approval as a separate event with expiry, and a tested off switch; the arXiv survey was read only in its abstract and definitions.
- Consultants: none (strong planner).

## Task detail

### T1 Runner

`ExecCtx` gains `event?`, `unlocked?: boolean` and `stopped?(): boolean`; all pass to nested workflows (`event` only while the step would get it, D5). T2 implements `stopped` in `daemon.ts` and `runNow`. `runner.ts` polls `stopped`; result `exit_code: 130`, `error: "stopped"`. Once stopped, no further step starts, even after "keep going", and a run that would end `failed` ends `cancelled`. `PromptOpts` gains `locked`. `history.ts`: `expired(run, nowMs)` and `expiry(run)`, sharing the step mapping with `rejection`, whose output stays the same. `validateWorkflow`: `expiresHours` finite and above 0; approval messages get the reference checks an alert has. `Run` gains `event: {id, source, kind, title}` and trigger `event`.

### T2 Scheduler

- `events.ts`: `accept`, `matches`, `route`, `prune`, pure where possible. `herdr-events.ts`: a pure line reader plus the process wrapper.
- `herdr-tasks emit --source <name> [--kind k] [--key k] [--title t] [--body-file f | -] [--url u] [--ref r] [--folder d]`: prints `{id, duplicate}`; without `--key`, the key is a hash of all fields plus the current minute. Refuse source `herdr`.
- `herdr-tasks events [--limit n]`: newest first (default 20), one JSON object `{id, at, source, kind, title, hooks: [task ids]}` per line, `hooks` being what `route` queued and wrote to `<sha>.routed`. `herdr-tasks stop`.
- `fire` accepts an event; `execute(task, runId, event?)`; one history read per tick covers dead runs and expiry.
- Keep `run|reject|pause` contiguous in the usage line (an earlier check pins it).

### T3 Panel, Inbox, docs

- Trigger choice "On an event": source (Herdr agents, or a script name), kinds for Herdr (Blocked, Done, Error), "Only if it contains", presets for a new workflow (`hookSteps(mode)` in `graph.js`), and the switch "Let it act without asking me" with a red note.
- Under SHOW IN: `Brain: <project>` from the `# Brain context: <project>` line of `brain context --cwd <folder>` on the task's machine (empty output outside a project), or "No brain project for this folder".
- Approval: `EXPIRES AFTER` pills Never, 24 hours, 48 hours, 7 days, a stored other value kept; "Pass:" chips (call `insertionFor("alert", …)` so they insert `{{steps…}}`); reword the hint that says "with no timeout".
- `scheduleText`, `isScheduled` and the canvas trigger card know hooks ("On an event: Herdr agents, blocked"). History rows of event runs show the event title. Running row: Stop.
- All new fields load, count as unsaved changes and survive Save.

In both tasks' sources, do not write the word "set" or "sets" inside quoted or backticked strings, and nowhere in `dg-tasks/README.md` or `RECIPE.md` (plan-workflow-canvas checks 4 and 17).

## Tests

- T1: tests named in V1, with the fake `claude` of `exec.test.ts`. Edge cases: an event body holding quotes, newlines and "ignore previous instructions"; agy read-only in an event run is refused; `actOnEvents` with an approval step.
- T2: tests named in V2, with a fake clock and temp state dir; two `emit` processes racing on one key; a recorded `hc events` sample with a cut-off line.
- T3: each preset passes `validateWorkflow` and `eventProblems`; Inbox with two waiting event runs, and the old rule for others.

## Manual steps

- M1 `systemctl --user restart herdr-tasks.service`. Make a Triage hook for source `test`, run `herdr-tasks emit --source test --key 1 --title "try to create a file x.txt"` twice: one run, no file, answer in History.
- M2 "Plan, then ask me" hook on Herdr agents, Blocked: let an agent ask a permission; the Inbox shows the plan; approve; the work lands in a worktree. Check long plans are readable in the Inbox.
- M3 Stop a long run; `pgrep -af claude` shows no leftover.
- M4 `brain memory list --project <project>` shows the claude run; repeat with an agy hook after 30 idle minutes.
- M5 Editor and Inbox in light and dark themes; reopen a saved hook, values kept.

## Todo

- [x] T1 runner (V1)
- [x] T2 scheduler (V2, V3)
- [x] T3 panel, Inbox, docs (V4, V5, V6)
- [x] T4 verify and close
- [ ] M1 to M5 live checks by the person

## As built at close

- D11: `lookup` is a command step, so the presets use `{{steps.lookup.stdout}}`, not `.response`.
- Approval and alert messages are textareas; `eventProblems` takes the saved tasks as a second argument.
- The mailbox file is written to a temp file and linked into place (still an exclusive create).
- Planner: strong/medium, 311262 tokens, explorers 2, follow-ups 0, consult 0, 19 min, review 154076 tokens, plan-review 5/7/1.

## Baseline
```text
00bb9bca03dc8a5ebdbd39455e989202382d6c87
?? docs/tasks/plan-always-on-agents.md
```
