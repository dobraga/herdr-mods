# Inbox

One ranked list of everything that needs you.

![Inbox: Needs you now, Review and New for you rows with an agent question and its answer options](preview.png)

Agents block on prompts, pull requests change and scheduled runs finish, all in different tabs. Inbox gathers them in a single side panel, under the alert cards dg-agents raises (usage, disk, a waiting, idle or long-running agent). You can answer a permission prompt or a multiple-choice question from a waiting agent with one click, right from its card.

## Highlights

- **One list for everything.** Agents, pull-request alerts, task runs, skill nudges and ask cards, with filter chips and counts.
- **Ranked by urgency.** Rows sit under Needs you now, Review and New for you, newest first.
- **Answer without switching tabs.** Click an option or type an answer, and the keys go to the agent's terminal.
- **Approve task runs here.** A run waiting at an approval step shows Approve and Reject on its card.
- **Alerts and a rail badge.** Alert cards sit on top, and the rail badge counts what needs you.

## Quick start

1. Install the mod (see below) and make sure your layout has the side bar's `sidebar-body` stack described under Install.
2. Open Herdr and click the Inbox icon in the rail (`dg-nav`, Ctrl+Space 5). With nothing pending it shows `Nothing needs you.`
3. When an agent blocks on a prompt, an `APPROVAL`, `QUESTION` or `DECISION` card appears. Click an option to answer it.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-inbox

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-inbox
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

Inbox has `"place": "none"`: it is not placed on its own, it is a child of the side bar's stack (`sidebar-body`) that `dg-nav` switches from the rail. In the author's layout it is a block in that stack:

```json
{ "id": "inbox", "type": "block", "content": { "mod": "dg-inbox" } }
```

The `dg-nav` rail lists it as the Inbox icon and shows the badge (rows that need you plus alert cards). No `keys.json` entry is needed.

</details>

## Usage

- Filter chips: `All`, `Asks`, `Agents`, `PRs`, `Tasks`, `Skills`, each with a count. A chip is hidden when its source is turned off in settings.
- Rows are grouped as `NEEDS YOU NOW`, `REVIEW` and `NEW FOR YOU`, newest first.
- With the machine switch in dg-spaces (chips or dropdown), agents, asks, task runs, skill nudges and PR alerts all show for the chosen machine only.
- Alert cards sit under an `ALERTS` header: the first three, then `+N more`. Click one to open Usage or focus the agent; × asks `dg-agents` to dismiss it (`dg-agents` owns the dismissals).
- Click a row to open it (focus the agent, show the PR or the task) and mark it seen.
- `Seen` marks one row, `Mark all seen` marks all, `Dismiss` hides a row, `Show seen` / `Hide seen` toggles seen rows.
- Ask cards: click a numbered option, or type under `Other answer` and press `Send`. Recommended options are marked with a star. Multi-question dialogs have `‹ Back`, `Next ›` and `Continue`. Answering presses keys in the agent's terminal.
- If an answer is not delivered, the card shows `Retry` and `Open terminal`.
- A toast appears once per agent request. Setting `notify`: `asks` (default), `all` or `off`.
- Informational rows are marked seen after the view has been shown for a few seconds (default 5). Asks, failures and review requests never are.
- Settings (sources, notify, auto-seen, plain-text detection, retention days) live in `~/.config/herdr-app/data/inbox/settings.json`. The `dg-settings` mod has an Inbox section that edits it.
- Seen, dismissed and answered marks are stored in `~/.config/herdr-app/data/inbox/state.json`. Answers are also logged under `decisions/<space>.md` (when `decisionsLog` is on).
- Skills source (`sources.skills`, on by default, polled every 30 s): rows in REVIEW from the skill-maintenance hooks. `EVOLVE` for each nudge marker (`<folder> · <tool>`, "N tool calls, M corrections since the last review: run /skill-evolve"), and `SKILLS` for a weekly check with skills ready to archive, an auto-archive, or failing doctor checks. Only the latest weekly check yields rows, and skills a later archive or pin already dealt with leave its "ready to archive" list (no names left, no row). Rows older than `retentionDays` are dropped. A click opens the Skills view (`dg-skills`) on its Maintenance section. Each new row raises a toast unless `notify` is `off`, never on the first read after start. Inbox only reads `~/.local/state/skill-learning/nudges/*.json` and `<~/.claude/skills resolved>/.maintenance.log`; it never writes them.
- Task runs waiting at an approval step show as cards in Needs you now, with Approve and Reject (Reject ends the run as cancelled; Dismiss only hides the card).
- A finished task run whose workflow passed alert steps shows their messages on its row, tagged INFO or WARN; a warn alert puts the row under Review.

## Requirements

- `hc` on PATH: Inbox reads agent terminals and types keys and text into them. Only Claude Code, Codex, Pi and Antigravity agents are read, and detection is heuristic, so a UI change in an agent can break cards (it then shows as a plain `AGENT` row).
- `herdr-tasks` (optional): needed for the Tasks source and the plain-text classifier. Install it with `./install.sh dg-tasks` (requires bun).
- Network: Inbox has no direct network access. The optional plain-text detection (`asks.plainText`, off by default) calls a model through `herdr-tasks ask`, at most 6 calls per minute.
- Companion mods (the other sources show nothing without them; asks and agents still work): `dg-nav` hosts the panel, `dg-agents` provides the alert cards, `dg-status-bar` provides PR alerts, `dg-prs`, `dg-tasks` and `dg-skills` are the views opened from rows, `dg-spaces` provides profiles.
- Files outside the mod folder: only `~/.config/herdr-app/data/inbox/`.

See [RECIPE.md](RECIPE.md) for how it is built.
