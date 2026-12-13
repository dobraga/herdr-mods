# Notes

A raw Markdown scratchpad in the sidebar, one `.md` file per space, with auto-save and one-click opening in `dg-file-view`.

## Quick start

1. Install the mod (`./install.sh dg-notes`) and reload Herdr.
2. Open **Notes** from the rail (`Ctrl+Space n`), or place it Left / Right / Off in **Settings → Layout & Style**.
3. Type raw Markdown in the sidebar — it saves automatically to `~/.config/herdr-app/data/notes/spaces/<space>.md`.
4. Click **Open in File View** in the panel header to open the `.md` as a regular Herdr tab.

## Usage

- **One note per space:** switching spaces flushes any unsaved edits for the previous space and loads the active space's `.md` file (`home.md` for `~`, `<slug>@<machine>.md` for remote spaces).
- **Raw Markdown editor:** plain Markdown editing with syntax colouring, soft wrap and no live preview render.
- **Auto-save & disk sync:** edits save automatically 600 ms after typing stops (and immediately on `Ctrl/Cmd+S` or blur). External edits on disk reload automatically while you have no unsaved edits, or prompt **Reload** / **Overwrite** on conflict.
- **Configurable folder:** set a custom directory in **Settings → Daily Work → Notes** (saved in `data/notes/settings.json`).

## Requirements

- Local filesystem access under `~/.config/herdr-app/data/notes/` (or the configured folder).
- `dg-file-view` for the **Open in File View** button.
- No network access and no background programs.

See [RECIPE.md](RECIPE.md) for how it is built.
