# Ports

A plug button at the right end of the status bar that counts the TCP ports your spaces are listening on. Click it for a popup that lists them by space, with Open in browser and Stop on every row.

## Quick start

1. Install the mod (see below).
2. Our layouts already hold the block (`status-row`). Restart or reload Herdr.
3. Start a dev server in a space; the count on the plug goes up within a few seconds.

## Install

Ask your agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-ports

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-ports
```

This links the mod into `~/.config/herdr-app/mods`. Run `git pull` to update it, and run `./install.sh` again after a pull that adds a mod.

For your own layout, replace the `status` block with this row (the bar keeps the width, the plug takes 56 px):

```json
{
  "id": "status-row",
  "type": "row",
  "size": { "px": 28 },
  "children": [
    { "id": "status", "type": "block", "size": { "weight": 1 }, "content": { "mod": "dg-status-bar" } },
    { "id": "ports", "type": "block", "size": { "px": 56 }, "content": { "mod": "dg-ports" } }
  ]
}
```

</details>

## Usage

- The plug button shows how many listening ports belong to your spaces; the tooltip adds how many other processes listen.
- Click it for the popup: one caption per space (click it to go to that space), then one row per port with the process name and the address it listens on.
  - Open in browser opens `http://localhost:<port>` (only for ports on this computer).
  - Stop sends SIGTERM to the process, with no confirmation. The row goes at once and the next scan confirms it.
- "Other processes" (folded) lists the ports that belong to no space.
- A port belongs to the space whose git checkout holds the folder the listener runs in (the space's folder or any of its panes' folders; the deepest checkout wins).
- Settings > Status bar > Ports turns the scan on or off (off: no scanning and no button) and sets Scan every 2, 4 or 10 s (4 s by default). The scan pauses while the Herdr window is not active.
- Machines: this computer and each machine that holds spaces are scanned; Open is hidden on a port of another machine.

## Requirements

- Linux or macOS with `lsof` or `ss`, and `git`, on the PATH (of each machine you scan). Windows and WSL are not supported.
- Settings are stored in `~/.local/share/herdr-app/data/dg-ports/settings.json` (written by Settings > Status bar > Ports).
- No network access.

See [RECIPE.md](RECIPE.md) for how it is built.
