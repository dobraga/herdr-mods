# Dashboard

Read every agent's conversation and answer it from one chat page.

![Dashboard: projects on the left, the selected agent's conversation on the right](preview.png)

You do not have to hunt through terminals to see which agent finished. Dashboard lists your projects by urgency, shows the selected agent's conversation as chat bubbles and lets you type a reply. A strip under the header counts what needs you. It is the `dashboard` view of [dg-nav](../dg-nav) and opens as a page tab, from the Dashboard rail icon or `ctrl-space 6`; × or `ctrl-w` closes it. Nothing is added by hand: start an agent and its row appears.

## Highlights

- **Projects by urgency.** Blocked first, then waiting, working and idle, each row with the last answer and the time in its state.
- **A real conversation.** Your messages and the agent's answers are bubbles, with runs of tool calls folded into one line you can open.
- **Unread counts.** Each project shows how many answers you have not seen, and the count survives a restart.
- **Reply from the page.** Type and press Enter: the text goes to the agent with `hc send`, and a waiting agent is never typed into.
- **A summary strip.** Agents per state, failing tasks, approvals, pull requests, Inbox items and your highest Claude usage.

## Quick start

1. Install the mod (see below) and use a layout whose `views` stack has a `dashboard` child holding `dg-dashboard` (`dg-workbench-layout` has it).
2. Start one or two agents, then open Dashboard from the rail (or `ctrl-space 6`).
3. Click a project, type a message and press Enter. The agent gets it, and its answer shows in the thread.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-dashboard

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-dashboard
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

Dashboard has `"place": "none"`: a layout places it, as the `dashboard` child of the `views` stack that [dg-nav](../dg-nav) switches:

```json
{ "id": "dashboard", "type": "block", "content": { "mod": "dg-dashboard" } }
```

</details>

## Usage

- The sidebar lists **projects** by urgency: Blocked, Waiting (finished while you were away), Working, Idle, by the project's most urgent agent; within a state the longest wait first. A project row shows an avatar letter, the project name, the time in the current state of its latest agent, a one-line preview (the last answer, else the last screen line, else the state) and a badge with its unread count. A project with two or more agents lists them below it, one indented row each. The selected row is highlighted. The open thread is not remembered across restarts: the most urgent agent opens.
- The **thread** shows the conversation read from the agent's screen: your messages on the right, the agent's answers on the left as selectable Markdown (Claude Code draws Markdown in the terminal, so lists and code may look plain), and consecutive tool calls folded into one `▸ N tool calls` line that a click opens and closes. It opens on the newest message and follows it while you are at the end. An agent that is not Claude Code shows its screen lines. The header holds the state, the branch, `#number` of the pull request (green, red or yellow by its checks) and `+added −deleted · files` of the folder's uncommitted diff.
- **Unread** counts the agent's answers after the last one you saw on that thread. Opening a thread marks its answers seen; the mark is saved per agent in `dashboard.json`, so counts survive a restart. It compares answer texts: two identical answers in a row count once, and a seen answer that scrolled out of the last 300 lines counts as 1.
- The **strip** under the header counts agents per state, failing tasks, task runs waiting for your approval, pull requests that need you, Inbox items that need you, and the highest of the Claude 5h and 7d usage. "—" means the number is not available (never 0): the other mod is not running, its data is old, or it belongs to another machine.
- Type in the message box and press Enter (or click **Send**): the text is sent with `hc send`, never forced. A waiting agent (a question or a permission dialog) gets nothing typed and the thread says "Agent is waiting for you": answer it in its terminal. Esc clears the box. Each thread keeps its own draft. A text that starts with a dash, such as `--force hello`, is sent as text.
- A card follows its agent by space and label (pane name, else tab name). An agent restarted in a new terminal keeps its card; a new agent adopts the card of its space whose agent is gone. A card whose agent is not running is hidden, not deleted (at most 200 are kept).
- The screen, the diff and the store are read only while Dashboard is the shown view. The open thread's screen is read every 2 s while it changes, the others every 10 s.
- An older version wrote a `cards/` folder of Markdown answers next to `dashboard.json`. Nothing reads it now; you can delete it.

## Requirements

- `hc` (herdr-core), which Herdr uses for its terminals.
- Claude Code agents for the conversation view; other agents (Codex, pi and the like) show their screen lines.
- Files: `~/.config/herdr-app/data/dashboard/dashboard.json` (the cards and their seen marks; the old `cards.json` is read once, to migrate, and never written again).
- `git` in the agents' folders. Other mods fill the strip (dg-status-bar for pull requests and usage, dg-prs, dg-inbox, dg-tasks); a missing one shows "—".
- Works without dg-nav (it then counts as always shown).

See [RECIPE.md](RECIPE.md) for how it is built.
