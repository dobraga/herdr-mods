# Search in Project

A popup that drops from the top of the Herdr window with a search box. Type a few letters and it lists every matching line in the active space's folder, grouped by file. Press Enter and the file opens in a `dg-file-view` tab with the cursor on that line and the find bar set to your text.

## Quick start

1. Add the mod (see [Install](#install)) and make sure `dg-file-view` is also installed.
2. Bind the keys in `keys.json` (the block under [Install](#install)).
3. Press Ctrl+Shift+F, type at least two characters, arrow to a match, and press Enter.

## Install

Ask your agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-project-search

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-project-search
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it. `./install.sh` with no name installs every mod, which is what the shipped layout keys expect.

The mod takes no layout slot (`"place": "none"`). It is opened on demand, so bind keys in your `keys.json`:

```json
{
  "global": {
    "ctrl-shift-f": "mod.open:dg-project-search"
  },
  "terminal": {
    "ctrl-shift-f": "mod.open:dg-project-search",
    "ctrl-f": "terminal.search"
  }
}
```

The `terminal` section is needed because a key bound there wins over `global`: without it, Ctrl+Shift+F inside a terminal would still open the terminal's own find. The block moves the terminal find to Ctrl+F. **Ctrl+F then no longer reaches programs running in a terminal** (readline forward-char, `less` and `vim` page forward, `fzf`). If you rely on those, bind the terminal find to another key instead, for example `"ctrl-alt-f": "terminal.search"`.

</details>

## Usage

- Open it with the key you bound (`mod.open:dg-project-search`). The search box is focused at once.
- The folder searched is the focused pane's working directory (falling back to the space's folder). In a git repo the search runs from the repo root.
- Nothing runs until the query has at least 2 characters. Results appear a moment after you stop typing.
- Three toggles sit in the search box: `Aa` match case (Alt+C), `.*` regular expression (Alt+R), `W` whole word (Alt+W). All are off at the start and are not remembered.
- Results are grouped by file: a header with the file name, its folder and the match count, then one row per match with the line number and the line text, hits highlighted. Up to 500 matches are shown; past that it says "500+ matches, refine the query".
- Keys: Down / Ctrl+N and Up / Ctrl+P move over the matches (wrapping); Enter opens; Shift+Enter or Ctrl+Enter pins the tab; Esc closes. Mouse: click opens, double click or Shift+click pins.
- Opening a match shows the file in `dg-file-view` with the cursor on that line and your text in its find bar. A Markdown file opens in source view so the line is visible.
- Ignore list: the names in `files-tabs.settings` (`quickOpenIgnore`, set in Settings > Files as "Ignored names") are skipped. The default hides `*.pyc`, `__pycache__`, `.venv`, `venv`, `node_modules`, `.git`, `.DS_Store` and the mypy, pytest and ruff caches. The Settings > Files toggle "Use the ignore list in Search and Files" (on by default) turns the list off for this search and for the Files panel; when off, only your `.gitignore` rules apply. Quick Open always uses the list.
- The header shows which engine ran, `rg` or `git grep`.

## Requirements

- Sibling mod: `dg-file-view` (opens the file; an older version without the jump support opens it at the top). `dg-settings` is optional, for the ignore list and its toggle. The `files` and `workspace-chrome` mods supply its icons.
- `rg` (ripgrep) is used when it is on the machine. Without it the search falls back to `git grep`, which works only inside a git repo; outside one you get "Install ripgrep (rg) to search outside a git repo".
- It runs those programs on the machine of the focused pane, makes no network requests and writes nothing to disk except the open-file state shared with `dg-file-view`.

See [RECIPE.md](RECIPE.md) for how it is built.
