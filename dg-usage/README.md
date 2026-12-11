# Usage

A page tab for how much of your plans you have used, and what your Claude sessions cost.

Usage is the `usage` view of [dg-nav](../dg-nav). The top shows your plan limits as bars with a pace tick: Claude's 5-hour and 7-day windows and Antigravity's limits. Below them it shows Claude Code token usage read from your local session logs: totals, a bar per day for the last 30 days, and a table grouped by space, session, model, skill or provider. Every cost is an estimate ("est."), from list prices.

## Quick start

1. Install the mod (see below) and use a layout whose `views` stack has a `usage` child holding `dg-usage` (`dg-workbench-layout` has it).
2. Click Usage on the rail, or press `ctrl-space 7`. It opens as a page tab; × or `ctrl-w` closes it.
3. Pick a period (Today, 7 days, 30 days) and a grouping. The first scan of 30 days of logs takes around 10 seconds. Later scans read only what is new.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-usage

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-usage
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

Usage has `"place": "none"`: a layout places it, as the `usage` child of the `views` stack described in [dg-nav](../dg-nav/README.md).

</details>

## Usage

- **Plan limits.** Claude comes from the status bar's usage data (the same numbers as its popup). Antigravity comes from `agy usage --json`. Each limit is a bar colored with the status bar's color mode: green on pace, amber ahead of pace, red well ahead of pace or at 90 %. The tick marks how much of the window has elapsed. If `agy` fails or times out, the last good bars stay, labelled stale.
- **Tokens and cost.** The totals show input, output, cache read, cache write and the estimated cost. The daily bars cover the last 30 days. The table groups by:
  - **Space**: the space whose folder holds the session's working folder.
  - **Session**: a live Claude session takes its terminal's title. Others show their folder and a short id.
  - **Model**, **Skill** (loads, estimated tokens and cost), or **Provider**.
- **Provider filter.** Only Claude has token data on this machine. Codex, OpenCode and Antigravity show "n/a" with the reason.
- **When it runs.** It scans and runs `agy` when you open the page, then every 10 minutes while the page stays open. It does nothing while another view is shown. Refresh forces a new scan now.
- The status bar's usage popup links here ("Usage page →").

## Requirements

- `python3` (standard library only) for the scanner. `agy` is optional: without it the Antigravity limits show "n/a".
- The status bar ([dg-status-bar](../dg-status-bar)) for Claude's plan limits.
- Files it reads: `~/.claude/projects/**/*.jsonl` (read-only) and `~/.claude/sessions/<pid>.json`. It writes only its cache, `~/.cache/herdr-usage/ledger.json`.
- No network of its own. `agy` asks its own service for the limits.

See [RECIPE.md](RECIPE.md) for how it is built.
