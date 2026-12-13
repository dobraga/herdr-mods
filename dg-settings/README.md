# Settings

Every mod setting in one dialog that saves as you click.

![Settings: a dialog with a left nav and the Style page showing look presets](preview.png)

Each mod keeps its options in its own file, and editing JSON by hand gets old fast. Settings is one 900x640 dialog with a nav on the left and a page per mod. Herdr's own settings open from the Native settings entry at the bottom of the nav.

## Highlights

- **One page per mod.** Files & Explorer, Status bar, Ports, Tasks, Inbox, Sessions, Spaces, Style, Herdr Chat and GitHub & Bitbucket.
- **Changes apply as you click.** Toggles, pills and steppers take effect at once and are written to disk.
- **Restyle every panel together.** Pick the Workbench or Herdr look (the Look presets also restyle list rows and tiles), or set Corners, Density, Header, Frame, Surface and Accent yourself.
- **Place each part of the window.** Style > Layout places the nav, the home list, Git, Tasks, Inbox and Skills, or applies the Workbench, Rail or Chat preset, and rewrites the layout live.
- **GitHub login from the browser.** Log in with a one-time code, filter orgs and repos, then Save & Sync.

## Quick start

1. Install the mod (see below).
2. Open it with `ctrl-,` (if you bound it) or `herdr-app do mod.open --name dg-settings`.
3. Pick a page, for example Files & Explorer, and change a setting; it applies right away.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-settings

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-settings
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod is an overlay dialog (`place: none`), so it needs no layout slot. Bind a key in `~/.config/herdr-app/keys.json`:

```json
{ "global": { "ctrl-,": "mod.open:dg-settings" } }
```

</details>

## Usage

- Sections: Files & Explorer, Status bar, Ports, Tasks, Inbox, Sessions, Spaces, Style, Herdr Chat, GitHub & Bitbucket. "Native settings" at the bottom of the nav opens Herdr's own settings; its dot shows when an update is ready.
- Files & Explorer: accordion, follow active, material icons, close previews, tab width, diff tint, the Diff layout default (Auto, Unified, Split), and "Ignored names".
- Spaces: the sidebar style (Tree or Compact) the machine switcher (Auto, Chips, Dropdown) and Folders (Manual, Accordion).
- Style: Layout (Start from Workbench, Rail or Chat, then where the icons sit (left column, right column, tab bar, none), the home list and its header, where the server and profile pickers sit (top or foot of the side bar, bottom of the icon column), where Settings and Add machine sit (foot of the side bar, bottom of the icon column), the left side bar at start, and Left, Right, Centre or Off for each panel; every change rewrites `dg-workbench-layout.json` and Herdr reloads it live); Look (Workbench or Herdr: a preset that sets Corners, Density, Header, Frame and Surface at once; neither is lit when the five differ from both; Frame also makes list rows cards or flat rows, and Header tinted or outlined tiles); Corners, Density, Header, Frame (Card, Flat) and Surface (Background, Chrome, Surface, Raised: a colour of the current theme) for every panel's shared look (`data/style/settings.json`, shared `style.settings`); Accent: Theme or a custom `#rrggbb`, written to Herdr's `settings.json` as `colors.accent`.
- Ports: Show live ports (on unless turned off) and Scan every 2, 4 or 10 s, for dg-ports.
- Sessions: resume sessions after a restart, and hibernate idle Claude sessions after 10, 20, 30 or 60 minutes.
- GitHub & Bitbucket: edit profiles, log in to GitHub from the browser with a one-time code, filter orgs and repos, Test, then "Save & Sync".
- Machine switch (dg-spaces, chips or dropdown): GitHub & Bitbucket (profiles and accounts), Tasks settings and the Inbox profile list follow the chosen machine; the rest is this computer's.
- Herdr Chat: toggles, plus "Open Chat Launcher". It sets `global."ctrl-t"` in `keys.json` to `mod.open:new-chat` or `tab.new`.
- Files & Explorer, Status bar, Ports, Tasks, Inbox, Sessions: toggles, pills and steppers; each saves its own `data/<mod>/settings.json` in the app home (Style: `data/style/settings.json`). Files also has "Ignored names" and a "Use the ignore list in Search and Files" toggle (`ignoreEverywhere`, on unless set to false; Quick Open always uses the list).
- Esc closes the dialog. Open on a given section with the `section` prop (for example `files`, `git`, `tasks`).

## Requirements

- Companion mods in the same repo, since it reads their settings and icons: `dg-prs` (its `forge-helper.py` powers the GitHub & Bitbucket tab, which shows errors without it), `dg-spaces`, `dg-status-bar`, `dg-files`, `dg-tasks`, `dg-inbox`, `new-chat`.
- Programs it runs: `python3` and `gh` (GitHub tab), and optionally `claude` and `agy` (Inbox tab, via `--help`).
- Network: only through the helper script.
- Outside its folder it writes `keys.json`, other mods' `data/` files and `~/.config/herdr-space-folders.json`.
- Some defaults are the author's taste: a fixed Claude model list.

See [RECIPE.md](RECIPE.md) for how it is built.
