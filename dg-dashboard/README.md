# Dashboard

A live page of cards, one per running agent, most urgent first, with a summary strip and side cards for what else needs you.

Dashboard is the `dashboard` view of [dg-nav](../dg-nav). It opens as a page tab in the tab bar, from the Dashboard rail icon or `ctrl-space 6`; × or `ctrl-w` closes it. Each card follows one agent: its state and how long it has been in it, its branch, its pull request, the size of its uncommitted diff, the last line of its screen and the agent's last answer (else a short Markdown answer the agent wrote). Expanded, it shows the conversation and a message box. Nothing is added by hand: start an agent and its card appears.

## Quick start

1. Install the mod (see below) and use a layout whose `views` stack has a `dashboard` child holding `dg-dashboard` (`dg-workbench-layout` has it).
2. Start one or two agents, then open Dashboard from the rail (or `ctrl-space 6`).
3. Click a card's chevron to expand it, then **Ask update**. When the agent replies "done", its answer shows on the card.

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

- Cards are ordered by urgency: Blocked, Waiting (finished while you were away), Working, Idle; within a state the longest wait first. Rows have 1 to 4 columns, one per 320 px of width.
- The **strip** under the header counts agents per state, failing tasks, task runs waiting for your approval, pull requests that need you, Inbox items that need you, and the highest of the Claude 5h and 7d usage. "—" means the number is not available (never 0): the other mod is not running, its data is old, or it belongs to another machine.
- **Side cards** follow the agent cards: Inbox (what needs you), Tasks (failing, waiting and running), Pull requests (needing you) and Usage. A side card with no data is hidden. They are read-only.
- On a card: the chevron expands it to a row of its own (saved per card), showing the conversation read from the agent's screen, a message box, the full Markdown answer, the request and **Ask update**. Collapsed, a card shows the agent's last answer (else the Markdown answer), cut at about 96 px.
- The tag row shows the branch, `#number` of the pull request (green, red or yellow by its checks) and `+added −deleted · files` of the folder's uncommitted diff.
- A card follows its agent by space and label (pane name, else tab name). An agent restarted in a new terminal keeps its card; a new agent adopts the card of its space whose agent is gone. A card whose agent is not running is hidden, not deleted (at most 200 are kept).
- Click the request line (expanded cards) to edit it in the strip at the bottom; Enter or **Save** keeps it, Esc cancels.
- **Ask update** sends the request with `hc send`. It never forces the send: when the agent is waiting for you (a question or a permission dialog), nothing is typed and the card says "Agent is waiting for you". Answer the agent, then ask again.
- Type in an expanded card's message box and press Enter: the text is sent with `hc send`, never forced (a waiting agent gets nothing typed and the card says "Agent is waiting for you"). Esc clears the box. At most 8 cards have a box at once; the others say to collapse another card.
- The screen, the diff and the cards folder are read only while Dashboard is the shown view.

## Requirements

- `hc` (herdr-core), which Herdr uses for its terminals.
- Agents that can write a file when asked (Claude Code, Codex, pi and the like).
- Files: `~/.config/herdr-app/data/dashboard/dashboard.json` (the cards; the old `cards.json` is read once, to migrate, and never written again) and `~/.config/herdr-app/data/dashboard/cards/<id>.md` (each card's answer, written by the agent).
- `git` in the agents' folders. Other mods fill the strip and the side cards (dg-status-bar for pull requests and usage, dg-prs, dg-inbox, dg-agents, dg-tasks); a missing one shows "—" or hides its card.
- Works without dg-nav (it then counts as always shown).

See [RECIPE.md](RECIPE.md) for how it is built.
