# Tasks

Run and schedule the work of your project from one panel.

![Tasks: detected scripts and saved workflows with schedules, status and a workflow canvas](preview.png)

Project scripts, agent prompts and cron jobs usually live in different places, and nothing tells you what ran last night. Tasks finds the scripts of the folder you are working in, lets you chain them into workflows, and shows what ran, what failed and what waits for you. It is the Tasks panel of the side bar, opened from the rail (`dg-nav`, `ctrl-space 4`). A separate program, `herdr-tasks`, does the scheduling and background runs; the panel is its front end.

## Highlights

- **Scripts found for you.** npm, bun, pnpm, yarn, make, just and pyproject scripts show up, and `▶` runs one in a new tab.
- **Workflows on a canvas.** Chain commands, agent prompts, saved tasks, approvals, alerts and conditions as cards, side by side or in sequence.
- **Schedule it your way.** Run by hand, on a cron expression with a live "Next:" preview, or once at a chosen time.
- **Start on an event.** A blocked or finished agent, or any script, can start a workflow that only reads until you approve.
- **Approve before it goes on.** An approval step pauses the run until you press Approve or Reject on its card.
- **See what happened.** The last 30 runs show per task, failures raise a toast, and "Retry from <step>" picks a failed run up.

## Quick start

1. Run `./install.sh dg-tasks` from a clone of this repo (needs [bun](https://bun.sh) for the scheduler).
2. Put the mod in a layout slot (see Install) and restart Herdr.
3. Open a space in a project folder: its scripts show under SCRIPTS. Press `▶` on one to open a tab running it, or `+` to make your own workflow.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-tasks

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-tasks
```

This links the mod into `~/.config/herdr-app/mods` (`git pull` updates it) and also installs the `herdr-tasks` scheduler (`~/.local/bin/herdr-tasks` plus its login service). Use `--no-tasks` to skip the scheduler.

The mod ships with `"place": "none"`, so it is not placed anywhere by default. Add it as a block in a layout:

```json
{ "id": "tasks", "type": "block", "content": { "mod": "dg-tasks" } }
```

</details>

## Usage

- **Scripts:** detected from `package.json`, `Makefile`, `justfile` and `pyproject.toml`, each with a source badge. Nothing runs when the view opens.
- **Remote machine:** with a remote space active, scripts are detected on that machine; the store, settings and `herdr-tasks` scheduler are that machine's too (needs `./install.sh dg-tasks` there; a remote refreshes every 30 s and after each action).
- **Workflows:** every task is a workflow. Tasks saved before workflows (commands, prompts and chains of them, each a legacy kind) load as workflows; the old file is kept once as `tasks.json.pre-workflows`.
- **Filters:** All, Scripts, Workflows, Scheduled.
- **`+` and Edit:** open the workflow editor in its own tab: the canvas on the left (click a card to edit it, `+` to add a step: Command, Prompt, Saved task, Script or Approval), the selected card's fields on the right, and Cancel / Save on top. A new workflow starts with a trigger and one empty step. Save checks everything first and marks each problem on its card, then closes the tab.
- **Steps:** a step can run after the step above or alongside it (up to 3 side by side; side-by-side prompt steps share one worktree). Later steps can use earlier results.
- **Approve or Reject:** an approval step stops the run as "waiting for approval" until you press Approve or Reject on its card; Approve lets the same run go on, Reject ends it as cancelled and the steps after it do not run.
- **Hooks:** the trigger "On an event" starts a workflow when a Herdr agent turns blocked, done or error, or when a script runs `herdr-tasks emit --source <name>`; "Only if it contains" filters on the title, message and folder. Until an approval in the run is passed, a Claude prompt step can only read files and a prompt step that would act fails; command steps always run. "Let it act without asking me" lifts this, so text from an event can steer an agent that edits files. New hooks can start from three presets: Triage only; Plan, then ask me; Plan and act. Under SHOW IN the editor names the brain project the folder belongs to. A hook runs one event at a time, 10 an hour by default, and events that happen while the scheduler is stopped are lost.
- **Stop:** a running run has a Stop button in the detail view's History (`herdr-tasks stop <run>` or `stop --all`); it ends as cancelled. To switch hooks off, run `herdr-tasks pause --all` and then `herdr-tasks stop --all`.
- **Expiry:** an approval step can expire after 24 hours, 48 hours or 7 days; left unanswered, the run ends as cancelled.
- **Alerts and conditions:** an alert step shows a message at level info or warn when the run ends (a toast, the run's Inbox row and its card). A condition step checks an earlier step's exit code or output and runs either its Yes steps or its No steps, drawn as two lanes under its card.
- **`▶`:** runs a workflow through `herdr-tasks` in the background (Running… and History, like a scheduled run). A detected script's `▶` opens a new tab named after it that runs it in its folder (not in History).
- **Clock button / trigger:** run manually, on a schedule (presets or a cron expression, with a live "Next:" preview) or once at a time (`YYYY-MM-DD HH:MM`), with a catch-up option for missed runs.
- **Star:** pins a task or script to the top.
- **Detail view:** Run (▾ on a one-command workflow: "Run in new tab"), Schedule, Pause/Resume, Pin, Edit, Delete (asks for a second click), the workflow canvas with each step's last status, plus the last 30 runs. A failed workflow of several steps offers "Retry from <step>".
- **Inbox / Next:** unread finished runs and upcoming scheduled tasks. Clicking a run marks it read and opens its output.
- **Toasts:** failed and missed runs raise a toast; a run waiting for approval always does, and each alert step a run passed raises one unless the setting is `off`. The `notify` setting is `failures` (default), `late`, `all` or `off`, stored in `data/tasks/settings.json` under the Herdr app home (the Settings mod has a Tasks section for it).
- **Storage:** tasks are saved in `data/tasks/tasks.json` under the Herdr app home. Run history lives in `~/.local/state/herdr/tasks`.
- If the scheduler is stopped, a banner with a Start button appears. Without `herdr-tasks`, running in a tab still works but scheduling is off.

## Requirements

- `herdr-tasks` (installed by `./install.sh dg-tasks`, needs bun) for schedules and background runs.
- Companion mods `dg-file-view` (opens run output) and `dg-spaces` (space and profile folders), plus `dg-settings` for the settings section.
- `brain` is optional: with it, the editor names the folder's project and the hook presets look up earlier memories.
- `claude` or `agy` on PATH for prompt tasks. Scheduled prompts run an agent unattended; "Full access" disables its safety prompts.
- The mod runs programs on its own: `herdr-tasks`, `git`, `sh`, `mkdir` and the agent CLIs (`--help`, `models`). Clicking Run executes whatever command is stored.
- It makes no network calls itself, but the agents and commands it launches may.
- It reads project files of the active folder and reads and writes the files listed under Usage.

See [RECIPE.md](RECIPE.md) for how it is built.
