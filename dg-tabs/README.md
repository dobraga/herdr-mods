# Tabs (folders)

![Tabs (folders) in Herdr](preview.png)

A top tab bar for Herdr's window. It lists the tabs of the active space (or of the whole Spaces group, when the `dg-spaces` mod groups tabs across spaces). Each tab shows a program or file-type icon, a live title and a close button, with a colored border and corner dot when an agent in that tab is blocked or done, and a spinner while it works.

The bar also holds a "+" dg-new-tab button, and window buttons (the views of the main area are in the icon rail, `dg-nav`). Dragging a tab onto another tab or onto the content joins them as a split.

Pages opened from the icon rail (Dashboard, Usage, Skills) also show here as page tabs after the terminal and file tabs, with an icon, a title and a close button. Clicking a page tab shows that page; closing it returns to the tab before. Clicking a terminal or file tab while a page is shown goes back to Terminals. A page opened from the rail is a preview (italic) until you double-click its tab to pin it; see the rail's README. Page tabs cannot be dragged or renamed.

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
- "+" opens the `dg-new-menu` popup. Window buttons (minimize, maximize, close) appear only when the window reports them.
- Settings read from `files-tabs.settings` (written by dg-settings): `closePreview`, `materialIcons`, `tabMaxWidth` (default 170px).

## Requirements

- The layout needs a node with id `sidebar` (the tab bar reads its width). The `search` command needs `dg-nav` and its `changes` view.
- Optional sibling mods in this repo, each degrading to nothing when absent: `dg-new-menu`, `dg-files`, `dg-file-view`, `dg-spaces`, `dg-inbox`, `dg-prs`, `dg-skills`, `dg-tasks`.
- Programs it runs: `hc` on PATH (installed with Herdr), only when a tab is dragged into a split. It runs `hc label` and pipes JSON to `hc connect` through `/bin/sh`, and rewrites the live `herdr-app` layout document. No network access, and no files read outside its folder.
- Material file icons (`icons/*.svg`) are not shipped in this folder; set `files-tabs.settings.materialIcons` to `false` to get the plain file icon.

See [RECIPE.md](RECIPE.md) for how it is built.
