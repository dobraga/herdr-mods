# Files

Browse the folder you work in as a tree beside your terminals.

![Files: a file tree with folder icons and git status letters beside each name](preview.png)

You jump between terminals and files all day, and an external editor pulls you out of Herdr. Files shows the folder of the focused pane as a tree beside your terminals. A click opens a file as a tab in the main area, so no external editor is needed.

## Highlights

- **Preview or pin.** A click opens a file as a reusable preview tab, and a double click pins it.
- **Lazy tree.** Folders load when you expand them, and an accordion option closes the ones off your path.
- **Git marks at a glance.** Rows show `A`, `M`, `D` or `U` inside a git repository.
- **Follows your file.** Switching to a file tab expands its folders and highlights its row.
- **Material icons.** Folders and files get Material-style icons, or plain ones when you turn them off.

In the workbench it opens from the rail, through the Files tab of [`dg-changes`](../dg-changes/README.md). Mounted in your own layout it is a side panel.

## Quick start

1. Install the mod (see below) together with `dg-file-view`, the mod that shows the opened files.
2. Put `dg-files` in a panel slot of your layout.
3. Click a file in the tree: it opens as a preview tab.

## Install

Ask your agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-files

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-files
./install.sh dg-file-view
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod has `"place": "none"`, so it does not appear by itself. Add it to a block of your layout:

```json
{
  "id": "files",
  "type": "block",
  "content": { "mod": "dg-files" }
}
```

</details>

> The workbench layout no longer mounts this mod as a panel: it shows the same tree through the Files tab of [`dg-changes`](../dg-changes/README.md), which opens from the rail (`dg-nav`). `dg-files` stays installed, because it hosts the icons that `dg-changes` loads and the tab right-click popup that `dg-tabs` opens. You can still mount it in your own layout.

## Usage

- The tree shows "Files" and the base name of the current folder. The folder is the focused pane's working directory; switching pane or space re-roots the tree.
- Click a folder to expand or collapse it. With `accordion` on (default), opening a folder closes the open folders that are not on its path.
- Click a file to open it as a preview tab; double-click to pin it.
- Right-click a row for "Open with…" (local files only), "Copy relative path" and "Copy full path".
- Rows show `A`, `M`, `D` or `U` git marks inside a git repository.
- With `followActive` on (default), switching to a file tab expands its folders and highlights its row.
- Settings `accordion`, `materialIcons` (off gives plain folder and file icons) and `followActive` are read from the shared `files-tabs.settings` value, seeded from `<appHome>/data/files-tabs/settings.json` if that file exists. Each is on unless set to `false`.
- With `ignoreEverywhere` on (default), names in the "Ignored names" list (`quickOpenIgnore`, Settings → Files) are hidden from the tree, folders with their contents. Turn it off to show everything.
- At most 500 entries per folder and 5,000 in total are listed.
- The mod defines no keys.

## Requirements

- The `dg-file-view` mod, installed under that name, to display opened files.
- `git` and `sh` on the machine of the focused pane (`powershell` on Windows). They run repeatedly while the window is focused, about every 10 seconds and on file changes.
- It reads folder listings and git status of the folders you browse (names only, not file contents) and the optional settings file above.
- It does not use the network.

Derived from Herdr's files mod (Apache-2.0), see [NOTICE](../NOTICE).

See [RECIPE.md](RECIPE.md) for how it is built.
