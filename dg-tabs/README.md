# Tabs

See every tab and what its agent is doing.

![Tabs: a top tab bar with agent status dots, file tabs and page tabs](preview.png)

With many terminals and agents open, you lose track of which tab needs you. Tabs puts one bar at the top of the window: each tab shows its program, a live title and a colored dot when an agent is blocked or done, or a spinner while it works. You can drag a tab onto another to split the view.

## Highlights

- **Agent status on every tab.** A colored dot marks an agent that is blocked or done, and a spinner shows one at work. For OpenCode and AGY, a running background shell keeps the spinner on even after the agent reports idle/done.
- **Drag a tab to split.** Drop it on the middle of another tab, or below the bar, to join them side by side.
- **Pages next to your tabs.** Dashboard, Usage and Skills open as page tabs after the terminal and file tabs.
- **Live titles and file icons.** An agent tab follows its agent's title; a file tab shows a file-type icon.
- **Previews tidy themselves.** An unpinned file preview closes when you switch to another tab.

Derived from Herdr's tabs mod (Apache-2.0), see [NOTICE](../NOTICE).

## Quick start

1. Install the mod (see below).
2. Put `{"mod": "dg-tabs"}` in the content of a layout block at the top of the window.
3. Open a few tabs: the bar lists them, click one to select it.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-tabs

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-tabs
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod has `"place": "none"`, so it is placed by a layout node. Example (a 42px bar):

```json
{
  "id": "tabs",
  "type": "block",
  "size": { "px": 42 },
  "window_drag": true,
  "content": { "mod": "dg-tabs" }
}
```

Optional keys for next/previous tab:

```json
"ctrl-tab": "dg-tabs.next",
"ctrl-shift-tab": "dg-tabs.prev"
```

</details>

## Usage

- Click a tab to select it (its space is selected first if different). Double-click renames it; on a file preview tab it pins it.
- Right-click opens the tab menu (a file tab shows a file-specific menu). The x closes the tab without a prompt.
- Mouse wheel or touchpad pans the strip only; it never changes the selected tab.
- `dg-tabs.next` / `dg-tabs.prev` select the next or previous tab, wrapping.
- Drag a tab onto the edge of another tab to reorder. Drop it on the middle of a tab in the same space, or below the bar, to join it as a split to the right (hold Shift, or release in the bottom of the content, for a split below). A failed merge shows a "Tab not moved" toast.
- `Ctrl+Shift+F` (the `search` command) opens the Files side panel in Search mode through `dg-nav.view:files`.
- Pages opened from the icon rail (`dg-nav`) show after the file tabs. A page opened from the rail is a preview (italic) until you double-click its tab to pin it. Click a page tab to show it; closing it returns to the tab before. Page tabs cannot be dragged or renamed.
- "+" opens the `dg-new-menu` popup. Window buttons (minimize, maximize, close) appear only when the window reports them.
- Settings read from `files-tabs.settings` (written by dg-settings): `closePreview`, `materialIcons`, `tabMaxWidth` (default 170px).

## Requirements

- The layout needs a node with id `sidebar` (the tab bar reads its width). The `search` command needs `dg-nav` and its `changes` view.
- Optional sibling mods in this repo, each degrading to nothing when absent: `dg-new-menu`, `dg-files`, `dg-file-view`, `dg-spaces`, `dg-inbox`, `dg-prs`, `dg-skills`, `dg-tasks`.
- Programs it runs: `hc` on PATH (installed with Herdr): `hc label` and `/bin/sh` piping JSON to `hc connect` when a tab is dragged into a split (rewrites the live `herdr-app` layout document), and `hc get <terminal> --json` every 2 s to read its title and process for the background-shell check. That check also reads OpenCode's `~/.local/share/opencode/opencode.db` with `sqlite3` and AGY transcripts under `~/.gemini/antigravity-cli/brain/<uuid>/.system_generated/logs/transcript.jsonl` with `tail`, finding AGY's open conversation through `lsof` (or `/proc` on Linux). It publishes `shared("tabs.busyShells")` for `dg-agents`. Local machines only; no network access.
- Material file icons (`icons/*.svg`) are not shipped in this folder; set `files-tabs.settings.materialIcons` to `false` to get the plain file icon.

See [RECIPE.md](RECIPE.md) for how it is built.
