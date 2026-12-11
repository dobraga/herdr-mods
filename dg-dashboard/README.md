# Dashboard

A page of cards, one per agent you follow, each showing the agent's own short status report.

Dashboard is the `dashboard` view of [dg-nav](../dg-nav). It opens as a page tab in the tab bar, from the Dashboard rail icon or `ctrl-space 6`; × or `ctrl-w` closes it. Each card names an agent, shows the last answer it wrote for that card, and holds a request such as "Summarize what you are working on and what is left". **Ask update** types that request into the agent's terminal; the agent writes its answer to the card's file and the card updates by itself.

## Quick start

1. Install the mod (see below) and use a layout whose `views` stack has a `dashboard` child holding `dg-dashboard` (`dg-workbench-layout` has it).
2. Start one or two agents, then open Dashboard from the rail (or `ctrl-space 6`). The first time, it makes one card per running agent.
3. Click **Ask update** on a card. When the agent replies "done", its answer shows on the card.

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

- **+ Card** lists the running agents that have no card yet; click one to add its card at the end.
- On each card: ◀ ▶ move it, **S**, **M**, **L** size it (1×1, 2 wide, 2×2), **×** removes it.
- Click the request line to edit it in the strip at the bottom; Enter or **Save** keeps it, Esc cancels.
- **Ask update** sends the request with `hc send`. It never forces the send: when the agent is waiting for you (a question or a permission dialog), nothing is typed and the card says "Agent is waiting for you". Answer the agent, then ask again.
- The card body is the first 12 lines of the answer as plain text ("…" when longer); "No answer yet" until the agent writes one.
- A card whose agent has closed says "agent gone" and its Ask update is off; remove it or keep it for its last answer.
- The grid has 1 to 4 columns, one per 320 px of width.
- The cards folder is watched only while Dashboard is the shown view.

## Requirements

- `hc` (herdr-core), which Herdr uses for its terminals.
- Agents that can write a file when asked (Claude Code, Codex, pi and the like).
- Files: `~/.config/herdr-app/data/dashboard/cards.json` (the cards) and `~/.config/herdr-app/data/dashboard/cards/<id>.md` (each card's answer, written by the agent).
- Works without dg-nav (it then counts as always shown).

See [RECIPE.md](RECIPE.md) for how it is built.
