# Notes

A per-space raw Markdown note editor in the side bar that saves each space to its own `.md` file and opens it in `dg-file-view` on demand.

## What you see

- A `panel` (`id: "dg-notes"`) from `look.js` with a `header` ("Notes", subtitle showing `<file>.md` and `Saving…` / `Unsaved` / `Conflict on disk`), and an **Open in File View** `iconButton` on the right.
- When `style().header === "plain"`, a slim 24 px strip below the header displays `<file>.md` and save state.
- Below the header: an optional conflict banner (`Reload` / `Overwrite`) or error banner, then a full-height `Editor` (`language: "md"`, `line_numbers: false`, `folding: false`, `soft_wrap: true`). Without an active space, an `emptyState` is shown.

## How it behaves

- **File naming (`notes.js`):** `noteFileName(space)` maps `space.name === "~"` to `home.md`, otherwise `slugify(space.name) || slugify(space.id) || "note"` plus `@<slug(space.machine)>` when `space.machine` is set.
- **Storage path (`notes.js`):** `resolveNotesDir(shared("notes.settings"), appHome(), home())` defaults to `${appHome()}/data/notes/spaces` and expands `~` / `~/...`.
- **Sync & Undo isolation:** when the active space or folder changes, `scheduleSync` flushes any dirty edits for the previous file, ensures the directory exists, watches it with `watchFolder`, reads the target `.md` (empty string when absent), releases the previous `EditorState`, and creates a fresh `EditorState`.
- **Auto-save & conflicts:** typing sets `dirty` and schedules a 600 ms timer; blur, `Ctrl/Cmd+S`, space switches, and **Open in File View** flush immediately via `writeTextFile(path, text, expected)`. Optimistic-concurrency mismatches surface the **Reload** / **Overwrite** banner. External edits while clean reload automatically.
- **Open as file:** `openInFileView` flushes/creates the file on disk and opens it in `dg-file-view` via `file-view.slots` + `tab.new`.

## Built from

- `notes.js`: pure helpers (`DEFAULT_NOTES_SUBDIR`, `slugify`, `noteFileName`, `cleanNotesSettings`, `resolveNotesDir`, `isConflictError`).
- `main.js`: `Notes` view (`init`, `scheduleSync`, `watch`, `flushNow`, `openInFileView`, `render`).
- `look.js`: byte copy of `dg-changes/mods/dg-changes/look.js` (never edit here; guarded by `dg-changes/tests/look-copies.test.js`).
- `notes.svg`, `open-file.svg`: 24×24 stroke icons.

## Done when

- `bun test dg-notes/tests` passes and `herdr-app check dg-notes/mods/dg-notes` prints "check passed".
- Switching spaces loads/saves each space's own `.md` file without losing edits.
- Clicking **Open in File View** opens the `.md` file in a `dg-file-view` tab.
