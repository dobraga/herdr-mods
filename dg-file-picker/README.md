# Quick Open

![Quick Open in Herdr](preview.png)

A popup that drops from the top of the Herdr window (`Ctrl+P`) with a search box and a list of the files in the active space's folder, including gitignored files. Type a few letters, arrow to a file, press Enter, and it opens in a file tab. Typing a path that starts with `~` or `/` browses any folder on the machine instead.

## Quick start

1. Add the mod (see [Install](#install)) and make sure `dg-file-view` is also installed.
2. Bind `Ctrl+P` in `keys.json`: `"global": {"ctrl-p": "mod.open:dg-file-picker"}` (or `"dg-tabs.quickopen"`, which opens this popup).
3. Press `Ctrl+P`, type part of a file name, and press Enter.

## Install

Ask your agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-file-picker

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-file-picker
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod takes no layout slot (`"place": "none"`). It is opened on demand, so bind a key in your `keys.json`:

```json
{
  "global": {
    "ctrl-p": "mod.open:dg-file-picker"
  }
}
```

</details>

## Usage

- Open it with `Ctrl+P` (`mod.open:dg-file-picker`, or `dg-tabs.quickopen`). The search box is focused at once.
- The folder searched is the focused pane's working directory (falling back to the sidebar preview folder, any pane cwd, then the space's folder). In a git repo it lists tracked, untracked and gitignored files (excluding deleted working-tree files and entries matching `quickOpenIgnore`).
- Search tokens are separated by spaces and all must match: `!x` excludes, `'x` exact substring, `^x` starts with, `x$` ends with, `^x$` exact match, anything else is a fuzzy match.
- Start the query with `~` or `/` (or paste a `file://` URL) to browse the disk; `dir/partial` filters that folder.
- Open files are drawn in `accent`; a preview file's row also has a subtle `accent` tint. Material file icons come from `dg-files` when `files-tabs.settings.materialIcons` is not `false`.
- Keys: Down / `Ctrl+N` and Up / `Ctrl+P` move (wrapping); Enter opens (once: only the search box handles it); Shift/Ctrl/Cmd+Enter pins a file; Tab or Enter on a folder enters it (breadcrumb clips from the left so the current folder stays visible); Backspace on an empty box goes up; Esc closes.
- Mouse: click opens a file or enters a folder; double click on a file or Shift/Ctrl/Cmd+click pins a file; click `×` in the search box to clear the query.
- Shift+Enter on a folder closes the popup and reveals it in the Files tab of `dg-changes` via `files-tabs.reveal` and `dg-nav.view:files` (needs `dg-changes` and `dg-nav`).
- Settings: the ignore list is read from `files-tabs.settings` (`quickOpenIgnore`, an array of names or `*.ext` globs), usually set by the `dg-settings` mod. The default hides `*.pyc`, `__pycache__`, `.venv`, `venv`, `node_modules`, `.git`, `.DS_Store` and the mypy, pytest and ruff caches.
- Up to 10000 files are indexed.

## Requirements

- Sibling mods: `dg-file-view` (shows the opened file), `dg-files` (Material and fallback icons), `dg-changes` (folder reveal in its Files tab), `dg-nav` (switches to `terminals` on file open and `files` on folder reveal), `dg-settings` (optional, for the ignore setting). The `workspace-chrome` mod supplies the search and clear icons.
- `git` on the machine; `rg` and POSIX `sh`, `find` and `ls` are used as fallbacks (`powershell` on Windows, untested).
- It runs those programs and can list folders outside the space when you type `~` or `/` paths. It makes no network requests and writes nothing to disk.

See [RECIPE.md](RECIPE.md) for how it is built.
