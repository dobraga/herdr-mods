# Tasks

![Tasks in Herdr](preview.png)

A view that lists, runs and schedules the tasks of the folder you are working in. It is the Tasks panel of the side bar, opened from the rail (`dg-nav`, `ctrl-space 4`).

Tasks follows the active space and shows the scripts it finds in that folder (npm, bun, pnpm, yarn, make, just, pyproject). You can also save your own shell commands, agent prompts and chained "sets" of them, run them now or on a cron schedule, and see what ran, what failed and what is coming next. Scheduling and background runs are done by a separate program, `herdr-tasks`; the view is its front end.

## Quick start

1. Run `./install.sh dg-tasks` from a clone of this repo (needs [bun](https://bun.sh) for the scheduler).
2. Put the mod in a layout slot (see Install) and restart Herdr.
3. Open a space in a project folder: its scripts show under SCRIPTS. Press `▶` on one to run it in a new tab, or `+` to save your own task.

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
- **Filters:** All, Scripts, Commands, Prompts, Sets, Scheduled.
- **`+`:** new task. Kinds are Command, Prompt (agent, model, effort, permission) and Set (ordered steps that pass results along).
- **`▶`:** on a saved task runs it through `herdr-tasks` in the background (Running… and History, like a scheduled run); on a detected script it opens a new tab (`sh -c`).
- **Clock button / WHEN:** run manually or on a schedule (presets or a cron expression, with a live "Next:" preview and a catch-up option for missed runs).
- **Star:** pins a task or script to the top.
- **Detail view:** Run (▾ on a command: "Run in new tab"), Schedule, Pause/Resume, Pin, Edit, Delete (asks for a second click), plus the last 30 runs. A failed set offers "Retry from <step>".
- **Inbox / Next:** unread finished runs and upcoming scheduled tasks. Clicking a run marks it read and opens its output.
- **Toasts:** failed and missed runs raise a toast. The `notify` setting is `failures` (default), `late`, `all` or `off`, stored in `data/tasks/settings.json` under the Herdr app home (the Settings mod has a Tasks section for it).
- **Storage:** tasks are saved in `data/tasks/tasks.json` under the Herdr app home. Run history lives in `~/.local/state/herdr/tasks`.
- If the scheduler is stopped, a banner with a Start button appears. Without `herdr-tasks`, running in a tab still works but scheduling is off.

## Requirements

- `herdr-tasks` (installed by `./install.sh dg-tasks`, needs bun) for schedules and background runs.
- Companion mods `dg-file-view` (opens run output) and `dg-spaces` (space and profile folders), plus `dg-settings` for the settings section.
- `claude` or `agy` on PATH for prompt tasks. Scheduled prompts run an agent unattended; "Full access" disables its safety prompts.
- The mod runs programs on its own: `herdr-tasks`, `git`, `sh`, `mkdir` and the agent CLIs (`--help`, `models`). Clicking Run executes whatever command is stored.
- It makes no network calls itself, but the agents and commands it launches may.
- It reads project files of the active folder and reads and writes the files listed under Usage.

See [RECIPE.md](RECIPE.md) for how it is built.
