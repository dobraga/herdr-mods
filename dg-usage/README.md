# Usage

See your plan limits and what every agent costs.

![Usage: plan limit bars with a pace tick, daily cost bars and a table of costs by space](preview.png)

You find out about a plan limit when it stops you. Usage shows, for each agent, when its limit window will run dry and which spaces are burning it. Below that it reads your local Claude Code, Codex, OpenCode and Antigravity logs: totals, a stacked bar per day for the last 30 days, and a table grouped by space, session, model, skill or provider. A Coverage card says what each agent lets us read. Every cost is an estimate ("est."), from list prices. It is the `usage` view of [dg-nav](../dg-nav) and opens as a page tab.

## Highlights

- **Limits with a projection.** Claude, Codex, OpenCode and Antigravity windows, with a headline such as "runs dry in 1d 6h" and a curve of use so far.
- **Which space burns it.** Each window is split by space, and "Burning now" lists the spaces active in the last hour.
- **Four agents, one ledger.** Tokens (input, output, reasoning, cache) and est. cost across Claude Code, Codex, OpenCode and Antigravity.
- **A Coverage card.** It shows what each agent lets us read, and why a cell is partial or missing, never a silent zero.
- **Group it your way.** By space, session, model, skill or provider.
- **Local and light.** It scans your own logs when the page is open, then reads only what is new.

## Quick start

1. Install the mod (see below) and use a layout whose `views` stack has a `usage` child holding `dg-usage` (`dg-workbench-layout` has it).
2. Click Usage on the rail, or press `ctrl-space 7`. It opens as a page tab; × or `ctrl-w` closes it.
3. Pick a period (Today, 7 days, 30 days) and a grouping. The first scan of 30 days of logs takes around 12 seconds on a large history; later scans read only what is new (under a second).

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

- **Plan limits.** Claude and OpenCode come from the status bar's usage data (the same numbers as its popup), Codex from the rate limits in its own logs, Antigravity from `agy usage --json`. For each agent the page picks its weekly window (OpenCode: the one heading highest) and draws a track split by space, a projection to the reset and a curve. The headline turns red when the window would run dry, amber when tight. If `agy` fails or times out, the last good numbers stay, labelled stale. OpenCode without limits shows the month's spend instead.
- **Tokens and cost.** Six totals: input, output, reasoning, cache read, cache write and est. cost. Reasoning is a part of output; agents that do not report it say "not reported". Below them: two daily charts stacked by provider — Tokens (every agent, input + output + cache write) and Cost (priced models only) — and two Share cards, Token share and Cost share. A warning names every model with tokens but no price: its tokens are counted, its cost is unknown. The table groups by:
  - **Space**: the space whose folder holds the session's working folder.
  - **Session**: a live Claude session takes its terminal's title. Others show their title or folder and a short id, with the model and cache.
  - **Model**, **Skill** (loads, estimated tokens and cost; Claude only), or **Provider**.
- **Provider filter.** A provider with no data shows "n/a" with the reason ("no data on this machine", "no activity in the last 30 days").
- **Coverage.** A grid of tokens, cost, model, per session, plan limits and source per agent, with the reason under every partial or missing cell. Antigravity's tokens are partial: its transcripts carry no reasoning, and the IDE's own conversations are binary and not counted.
- **Estimates.** Prices are list prices from a table in the scanner. A few internal Antigravity model names are priced as their nearest public model, and the Coverage card says so. A model with no price counts tokens with no cost, shown as unpriced and named in the warning above the charts.
- **When it runs.** It scans and runs `agy` when you open the page, then every 10 minutes while the page stays open. It does nothing while another view is shown. Refresh forces a new scan now.
- **Machine.** The page follows the server picker: the scanner, `agy`, the session names and the spaces are those of the chosen machine, and the toolbar shows `on this computer` or `on <name>`. Each machine keeps its own state, so switching never mixes data, and the status bar's limits show only when it read the same machine. See the Requirements for what that machine needs.
- The status bar's usage popup links here ("Usage page →").

## Requirements

- `python3` (standard library only) for the scanner, on the chosen machine (the server picker): on a remote machine without it the page says `python3 is not installed there`. `agy` is optional, also on the chosen machine: without it the Antigravity limits show "n/a".
- The status bar ([dg-status-bar](../dg-status-bar)) for Claude's and OpenCode's plan limits.
- Files it reads, on the chosen machine, all read-only: `~/.claude/projects/**/*.jsonl` and `~/.claude/sessions/<pid>.json` (Claude); `~/.codex/sessions/**/*.jsonl` and `~/.codex/archived_sessions/*.jsonl` (Codex); `~/.local/share/opencode/opencode.db` (OpenCode); `~/.gemini/antigravity-cli/brain/*/.system_generated/logs/transcript.jsonl`, `~/.gemini/antigravity-cli/conversation_summaries.db` and `history.jsonl` (Antigravity); and the existence of `~/.gemini/antigravity/conversations` (an IDE note). It writes only its cache, `~/.cache/herdr-usage/ledger.json`.
- No network of its own. `agy` asks its own service for the limits.
- The Codex and OpenCode readers were tested on synthetic fixtures only (this machine has no Codex data and an empty OpenCode database), so check the page against your own numbers.

See [RECIPE.md](RECIPE.md) for how it is built.
