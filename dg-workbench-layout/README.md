# Workbench

Spaces, agents, files and git beside your terminals.

![Workbench: Spaces and agents on the left, terminals in the middle, a tools panel and a status bar](preview.png)

Working on several projects with several agents means a lot of windows. Workbench is a Herdr layout that puts them in one place: your spaces and running agents, the tools for the folder you are in, your terminals, and a status bar. It comes in three shapes, a left icon rail, a right tools panel and a Chat layout (an icon bar, your agents by project and the agent's own terminal), both built from the `dg-*` mods of this repo.

## Highlights

- **Every project and agent in view.** The Spaces panel groups your spaces in folders and lists the running agents by urgency.
- **Tools for the folder you are in.** Files, Git (changes, history and PRs), Tasks and Inbox follow the focused terminal.
- **Three shapes, one switch.** Choose the left icon rail, the right tools panel or the Chat layout in Settings, Style.
- **Pages as tabs.** Dashboard, Usage and Skills open as page tabs under the tab bar, and a terminal brings you back.
- **One status bar.** Branch, PR and CI state, agent count, usage, system load and listening ports sit along the bottom.
- **Keys for everything.** `ctrl-space 1` to `8` open the rail's views and `ctrl-space 0` folds the side bar.

The rest of this page describes the left-rail layout, `dg-workbench-layout-rail`.

## Quick start

1. Install the layout and its mods (see below).
2. Pick `dg-workbench-layout-rail` (or `dg-workbench-layout` for the right panel) in Herdr's own Settings (Ctrl+, then Native settings, Look page). `dg-workbench-layout` is the default: Spaces on the left and the tools (Skills included) in a right panel. `dg-workbench-layout-rail` is the icon-rail layout described here; Settings > Style > Layout (dg-settings) switches between them. Coming from the old names? `dg-workbench-layout` (the rail) is now the right panel and the rail is `dg-workbench-layout-rail`; `dg-workbench-layout-panel` is gone, so pick `dg-workbench-layout`. `./install.sh --setup` drops the old `-panel` link; nothing else is migrated.
3. Open a project in a space, and click Files, Git, Tasks or Inbox on the rail to show that panel in the side bar beside the terminals; click the picked icon again to fold the side bar. Click Dashboard, Usage or Skills to open that page as a page tab under the tab bar; a terminal tab or any side icon brings the terminals back, and × or `ctrl-w` closes the page tab.

## Install

Copy this prompt into your Herdr agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/dobraga/herdr-mods/tree/main/dg-workbench-layout

[RECIPE.md](RECIPE.md) guides the install. The agent reads every file first, copies the layout to `layouts/`, adds each mod from its folder in this repo to `mods/`, and never overwrites a mod with the same name.

<details>
<summary>Install by hand</summary>

From a clone of the repository:

```sh
git clone https://github.com/dobraga/herdr-mods.git ~/src/herdr-mods
cd ~/src/herdr-mods
./install.sh --setup
```

This links every `dg-*` mod into `~/.config/herdr-app/mods/`, links the layout as `~/.config/herdr-app/layouts/dg-workbench-layout.json`, and links `keys.json` if you have none. `git pull` updates all of it. If you already have a `keys.json`, merge [keys.json](keys.json) into it:

```json
{ "global": { "ctrl-t": "mod.open:dg-new-tab", "ctrl-,": "mod.open:dg-settings" } }
```

</details>

## Usage

- **Rail** (`dg-nav`): five side icons (Spaces, Files, Git, Tasks, Inbox), three page icons, then Settings and Add machine at the bottom. Spaces shows a red count of the agents that need you, Git of the PRs that need you, Inbox of its items; Usage a red dot when a plan limit is critical.
- **Side bar** (280 px, drag its edge from 220 to 480): one panel at a time. Spaces is the brand row (`dg-workspace-chrome`) over spaces in folders (`dg-spaces`) and agents by urgency (`dg-agents`); Files and Git's Changes and History are one `dg-changes` in its Files, Changes or History mode, Git's PRs is `dg-prs`; Tasks (`dg-tasks`) and Inbox (`dg-inbox`) fill it. Each panel follows the focused terminal's folder, so every space shows its own files, changes and pull requests.
- **Main area:** the tab bar (`dg-tabs`) on top, then the terminal panes or a page (`dg-dashboard`, `dg-usage`, `dg-skills`) edge to edge under it. An open page has a page tab after the terminal tabs; switching tab or space returns to the terminals and the page tabs stay open.
- **Status bar:** branch, PR chip and CI state, agent count, Claude and Antigravity usage, and CPU, memory, disk and network (`dg-status-bar`).
- **Ports:** a plug button at the right end of the status bar (`dg-ports`) with the count of listening ports of your spaces; click it for the list. After a pull that adds a mod, run `./install.sh`.
- **Keys:** `ctrl-space 1` to `ctrl-space 8` the rail's icons in order (Spaces, Files, Git, Tasks, Inbox, Dashboard, Usage, Skills), `ctrl-space 9` Git on PRs, `ctrl-space 0` folds the side bar, `ctrl-w` closes the shown page tab, else the terminal tab (`dg-nav.close`), `ctrl-p` Quick Open, `ctrl-t` new tab, `ctrl-,` Settings, `alt-up` and `alt-down` previous and next space.

## Requirements

- The `dg-*` mods of this repo (`./install.sh --setup` links them all; the agent install adds each from its folder).
- [herdr-chat](https://github.com/dobraga/herdr-chat) for `new-chat` and `chat-menu`, which the layout uses for the floating new-chat block and the terminal menu. Without `new-chat` Herdr shows its own layout and lists what is missing.
- `bun` for the Tasks scheduler (`./install.sh` installs it as a login service); `gh` for the PRs panel.
- Written against Herdr 0.1.10 layouts.

See [RECIPE.md](RECIPE.md) for how it is built.

## Chat layout

`dg-workbench-layout-chat` (`layouts/dg-workbench-layout-chat.json`) reuses the rail's window, status bar and terminal pane and changes what surrounds them:

- **Icon bar** (`dg-nav`, 44 px): Chat, Files, Git and Tasks, then Settings and a server switcher.
- **Left panel** (300 px, 220 to 480): Chat (`dg-herd`, your agents grouped by project and ranked by urgency), Files and Git's changes (`dg-changes`), PRs (`dg-prs`) and Tasks (`dg-tasks`).
- **Centre:** the active agent's header (`dg-herd`), the tab bar (`dg-tabs`, whose + opens the `dg-herd` new-agent popover), then the agent's real terminal pane.
- **Bottom:** the status bar (`dg-status-bar`) and Ports (`dg-ports`).
- **Keys:** `ctrl-space 1` Chat, `ctrl-tab` and `ctrl-shift-tab` next and previous tab, `ctrl-p` Quick Open.
