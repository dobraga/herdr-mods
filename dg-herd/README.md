# Herd

Your agents by project, and the agent you are looking at, in the Chat layout.

Herd is the agent part of the Chat layout (`dg-workbench-layout-chat`). The side bar's Chat panel lists every project (Herdr space) on the selected server, most urgent first, each with its lead agent, how long it has been in that state and its last answer. Click a project and its agent's real terminal opens in the centre, under a header that says which agent it is, what it is doing, the branch, the pull request and the server. Nothing is added by hand: open a space or start an agent and its row appears.

## Highlights

- **Projects by urgency.** Blocked first, then waiting (finished while you were away), working and idle, each row led by its most urgent agent.
- **Follows the Look choice.** Settings > Style > Look draws the rows as cards with tinted tiles (Workbench) or flat rows with outlined tiles (Herdr), like every other panel.
- **One line per project.** The first line of the lead agent's last answer, else its last screen line, else its state.
- **The real terminal.** A click selects the space and the lead agent's tab and shows the terminals: no copy of the conversation, the agent's own pane.
- **Follows the server.** Only the projects of the server picked in the icon bar (dg-nav) are listed.
- **A centre header.** The active tab's agent icon and state, the project, the tab name, then state, age, branch, `PR #n` and the server.
- **A blocked count for the icon bar.** Herd publishes the number of blocked agents per server, which dg-nav shows on the Chat icon and the server button.

## Quick start

1. Install the mod (see below) and use the Chat layout (`dg-workbench-layout-chat`, Settings > Style > Layout > Chat), which places Herd twice: as the `chat` panel of the side bar and as the `herd-header` block above the tab bar.
2. Start an agent in one or two spaces. Each space gets a row in the Chat panel.
3. Click a row: its agent's terminal opens in the centre and the header names it.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-herd

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-herd
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

Herd has `"place": "none"`: a layout places it, once per role, with block props:

```json
{ "id": "chat", "type": "block", "content": { "mod": "dg-herd", "props": { "role": "list" } } }
{ "id": "herd-header", "type": "block", "size": { "px": 56 }, "content": { "mod": "dg-herd", "props": { "role": "header" } } }
```

</details>

## Usage

- **Rows.** One per space on the selected server (all servers when none is selected). A row shows the lead agent's icon with a state dot (red blocked, the theme's working and done colours, grey idle), the project name, the lead's age (`now`, `5m`, `2h`, `3d`) and one muted line: `idle` for an idle agent, else the first line of its last answer, else its last screen line, else its state. A project with two or more agents also shows a row of small agent icons. A space with no agent shows a folder and "No agent", at the end of the list. The active space's row is highlighted.
- **Order.** By the lead agent's state (Blocked, Waiting, Working, Idle), then the most recent change first. Within a project the agents are in the same order, and the first is the lead.
- **Click a row** to select its space and its lead agent's tab, and show the terminals.
- **New** (top right) and the dashed **+** that appears on a hovered row open the new-agent popover, for the active space or for that row's space.
- **New-agent popover** (New, or a row's **+**): pick an agent (the installed ones on the selected server; the last one used is preselected), a project (a space of that server, or "Other folder…" with a path), a model (Claude Code only: Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5; else "Agent default") and an optional first prompt, then Open (Enter) or Cancel (Esc). With herdr-chat on, on this computer, for Claude Code, Codex or Antigravity in an existing project, it opens a chat tab (model and prompt are set in the chat); otherwise it opens the agent's terminal in a new tab, or in a new project for "Other folder…". A picked model shows in the tab name.
- **Header** (above the tab bar): the active tab of the focused space. Its agent is the focused one when it is in that tab, else the tab's most urgent. The line under the name reads `State · age · branch · PR #n · server`. A tab with no agent says "No agent in this tab".
- **Last answers** are read from the lead agent's screen (`hc read`), only while the Chat panel is shown and the side bar is open: when the agent's state changes, and at most every 10 s while its screen changes.

## Requirements

- `hc` (herdr-core), which Herdr uses for its terminals.
- [dg-nav](../dg-nav) for the icon bar, the server choice (`space-folders.machine`) and the shown panel (`nav.view`); without dg-nav the list follows `space-folders.machine` as another mod sets it (every server when unset) and no last answer is read.
- The pull request in the header comes from the `forge.state` key that dg-status-bar publishes; without it the header has no `PR #n`.
- Claude Code agents for the last answer; other agents show their last screen line.

See [RECIPE.md](RECIPE.md) for how it is built.
