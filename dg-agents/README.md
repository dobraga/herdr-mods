# Agents

See every running agent and which one needs you.

![Agents: running agents grouped by space, with status badges and sub-agent trees](preview.png)

With many agents running, you lose track of which one is waiting for you. This sidebar list shows every agent grouped by space, most urgent first, with its status on the icon: a spinner while working, a green dot when done, a "Needs you" pill when blocked. Sub-agents hang under their parent in a tree, and the sidebar can shrink to a narrow numbered rail. It is Herdr's own agents list with the status moved onto the icon.

Derived from Herdr's agents mod (Apache-2.0), see [NOTICE](../NOTICE).

## Highlights

- **Most urgent space first.** Needs you, then done, working and idle, so the agent that waits sits on top.
- **Status on the icon.** A spinner while working, a green dot when done, a "Needs you" pill when blocked. OpenCode/AGY agents with running background shells keep the spinner even after reporting idle/done (`dg-tabs` publishes them).
- **Sub-agents in a tree.** Agents started with `hc run --bg` and native Claude Code sub-agents appear under their parent.
- **Alerts for the Inbox.** An agent waiting for 10 minutes, a critical usage window or a low disk becomes a card.
- **A numbered rail.** Drag the sidebar under 160 px and it shrinks to one number per space.

## Quick start

1. Install the mod (see below).
2. Put `{ "mod": "dg-agents" }` in a layout block under your sidebar.
3. Start an agent in any pane: it shows up in the list with its status.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-agents

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-agents
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod has `"place": "none"`, so a layout block must place it. Add a block like this inside a node with `"id": "sidebar"` and a pixel `size`:

```json
{
  "id": "agents",
  "type": "block",
  "size": { "weight": 1 },
  "min": 90,
  "content": { "mod": "dg-agents" }
}
```

</details>

## Usage

- Each row shows the agent icon, its space and tab (or title), and the time since its last state change.
- Status: a spinner badge on the icon while working, a green dot when done, a "Needs you" pill when blocked. Idle agents show only a dimmed name.
- Click a row to focus that agent's pane. Hover a row to pin it; pinned agents move to a "Pinned" group.
- Agents with sub-agents show a tree. Sub-agents started with `hc run --bg` appear automatically; native Claude Code sub-agents (the `Agent` tool) need the hook below. Click the icon or chevron to fold it; click a group header to fold the group (folds are not saved).
- Agents are grouped by space, and the spaces are ordered by their most urgent agent: needs you, then done, working, idle; ties go to the latest change. There is no sort menu.
- When dg-spaces' machine switch (chips or dropdown) is shown, the list keeps only the chosen machine's agents (this computer's agents for "this computer"); with no choice, all agents show. Native sub-agents are read from the chosen machine too; on a remote, clicking one focuses its parent terminal.
- Drag the sidebar under 160px to get a numbered rail; the "»" button restores the previous width.
- The order shown also drives Herdr's agent-jump keys.

## Alerts for the Inbox

Agents watches what needs a look and publishes it as alerts for the Inbox to show (it no longer draws them itself): a usage window at critical, low or full disk (from the status bar's `status.signals`), an agent waiting for you for 10 minutes, idle or done for 3 hours (dropped after 24 hours), or working for 45. It publishes every undismissed card as `agents.alerts` once a second, also while another side panel hides the Agents list, and owns the dismissals: the Inbox's × sends `dg-agents.dismiss-alert:<id>` and the card stays hidden until its agent changes state or its usage window resets. The Inbox shows the first three cards and counts the rest. Needs `dg-status-bar` for the usage and disk cards and `dg-inbox` to show them. It also publishes `agents.attention` = `{blocked, done, count}` (agents blocked or in error, and finished ones not yet looked at, on the shown machine) for the rail's Spaces pin.

## Requirements

- Herdr's shipped `workspace-chrome` mod, whose SVG icons it loads (missing files leave blank icons).
- A layout node with `"id": "sidebar"` and a pixel size, so the rail and "»" can resize it.
- It runs no programs and makes no network requests.

See [RECIPE.md](RECIPE.md) for how it is built.

## Native Claude Code sub-agents (optional)

Claude Code runs its own sub-agents inside the Claude process, so Herdr can't see them. `hooks/subagent-state.js` records them per terminal and the mod draws them under their parent (click opens Herdr's terminal peek on a helper terminal (`view-<id>`) that follows its transcript; finished ones disappear after a minute). Running background shells show under their agent too, with a terminal icon and the command as name; they refresh when the agent's turn ends. Needs `node`. Add to `~/.claude/settings.json`:

```json
"hooks": {
  "SubagentStart": [{ "hooks": [{ "type": "command", "command": "node /path/to/herdr-mods/dg-agents/hooks/subagent-state.js" }] }],
  "SubagentStop":  [{ "hooks": [{ "type": "command", "command": "node /path/to/herdr-mods/dg-agents/hooks/subagent-state.js" }] }]
}
```

State lives in `~/.claude/herdr-subagents/`. The hook reads `HC_TERMINAL_ID`, so it only works for Claude started inside a Herdr terminal.
