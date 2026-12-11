# dg-workbench-layout

![dg-workbench-layout in Herdr](preview.png)

A Herdr layout for working with several projects and agents at once. A sidebar groups your spaces in colored folders and lists every running agent by urgency. A nav at the top of the sidebar switches the main area between full-page views (Terminals, Changes, PRs, Tasks, Inbox, Dashboard, Usage and Skills), and a status bar at the bottom shows the branch, PR and CI state, agent count, usage and system load.

It is built from the `dg-*` mods of this repo, each installed from its own folder.

## Quick start

1. Install the layout and its mods (see below).
2. Pick `dg-workbench-layout` in Herdr's own Settings (Ctrl+, then Native settings, Look page).
3. Open a project in a space, and click Changes, PRs, Tasks, Inbox or Skills in the nav to open that view; Terminals brings the terminals back. In the Changes view, the Files, Changes and History chips switch its mode.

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
{ "global": { "ctrl-p": "mod.open:dg-file-picker", "ctrl-t": "mod.open:dg-new-tab", "ctrl-,": "mod.open:dg-settings" } }
```

</details>

## Usage

- **Sidebar:** the nav on top (`dg-nav`), spaces in folders (`dg-spaces`), agents by urgency below (`dg-agents`), Settings and Add machine at the bottom (`dg-workspace-chrome`).
- **Views:** one at a time in the main area, picked in the nav. Terminals is the tab bar (`dg-tabs`) over the terminal panes, with an optional Changes split on its right (the nav's `split` button). Changes (`dg-changes`) holds the Files tree, the changes and the history; PRs, Tasks, Inbox, Dashboard, Usage and Skills each fill the area. Each view follows the focused terminal's folder, so every space shows its own files, changes and pull requests.
- **Status bar:** branch, PR chip and CI state, agent count, Claude and Antigravity usage, and CPU, memory, disk and network (`dg-status-bar`).
- **Keys:** `ctrl-space 1` to `ctrl-space 8` the views in nav order, `ctrl-p` Quick Open, `ctrl-t` new tab, `ctrl-,` Settings, `alt-up` and `alt-down` previous and next space.

## Requirements

- The `dg-*` mods of this repo (`./install.sh --setup` links them all; the agent install adds each from its folder).
- [herdr-chat](https://github.com/dobraga/herdr-chat) for `new-chat` and `chat-menu`, which the layout uses for the floating new-chat block and the terminal menu. Without `new-chat` Herdr shows its own layout and lists what is missing.
- `bun` for the Tasks scheduler (`./install.sh` installs it as a login service); `gh` for the PRs view.
- Written against Herdr 0.1.10 layouts.

See [RECIPE.md](RECIPE.md) for how it is built.
