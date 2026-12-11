# File View

![File View in Herdr](preview.png)

A Herdr tab that opens one file and shows it the right way: editable code with find, a rendered Markdown preview, an image/SVG viewer, an audio player, a video poster with storyboard, a PDF page viewer, a git diff, or an "Open with" screen for files it cannot show.

It has no panel of its own. Other mods (file picker, changes list, and so on) open it, so a click on a file lands in one consistent viewer instead of an external app.

## Quick start

1. Install the mod (see below) and reload Herdr.
2. Install a mod that opens files, for example `./install.sh dg-file-picker` or `./install.sh dg-changes`.
3. Open a file from it. A `.md` file opens as a rendered preview, a `.js` file as editable code.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-file-view

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-file-view
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it. The folder must stay named `dg-file-view`, because its helper scripts are called by that path. It needs no layout slot and no key (`"place": "none"`): other mods open it with `tab.new`.

</details>

## Usage

- **Code files**: edit in place. `Ctrl/Cmd+S` saves; a dot in the header marks unsaved edits. If the file changed on disk you get "File changed on disk" with Overwrite and Reload.
- **Find**: `Ctrl/Cmd+F` in code, Markdown and PDF; `F3` / `Shift+F3` step through matches, `Esc` closes.
- **Open at a line**: a caller can ask for a line and a text to find. Pass top-level props `line` (1-based) and `query` with `tab.new`, or, to move a tab that is already open, write `jump: {path, line, query, seq}` into its slot in `file-view.slots` (a new `seq` each time, e.g. `Date.now()`). The cursor goes to the start of the line and, with a query, the find bar opens with it and centers the first match from that line on. Markdown and SVG switch to the source. The jump is applied once and then removed from the slot. Used by Explorer Search (`dg-changes`).
- **Markdown and SVG**: open as Preview; the Code chip shows the source.
- **Diff**: shows `git diff HEAD` for one file (a commit diff is listed separately below), with Diff / File chips to switch. Changed words are highlighted on top of the line tint. Unified and Split chips (or `s`) pick the layout. The default comes from Settings > Files "Diff layout" (Auto by default: splits side by side when both sides fit and the file is not new, deleted or untracked); a chip click lasts until that setting changes or Herdr restarts. Unchanged lines between hunks are folded: click "Show N of M unchanged lines" to reveal 80 more (640 at most), or "Hide". `w` (or Whole file) shows the whole file. In the Changes and Staged tabs, click a hunk's header to Stage or Unstage it. That is not offered in the combined view or in whole-file mode, and it refuses during a rebase or merge or if the file changed since it was shown. On a remote checkout the other stage tab stays stale until you reload it. Diff code adapted from [herdr-powertools](https://github.com/stefanoginella/herdr-powertools) (Apache-2.0). Tint strength comes from the `diffTint` setting written by `dg-settings`.
- **Commit diff**: a read-only diff of one file in one commit, opened from the History list of `dg-changes`. The tab is named after the file and the header shows `short sha · title` in dim text. Diff and File chips are hidden, there is no hunk staging, and the view does not reload when the folder changes (a commit does not change). Gap expansion and `w` work as in other diffs. The git args come from `diff-args.js`.
- **Images**: Fit, 100%, zoom, Reveal in Files, Copy path.
- **Audio**: waveform, seek, speed, volume. `Space` plays/pauses, Left/Right seek 5 s.
- **Video**: poster frame and 8-thumbnail storyboard (no playback, no sound).
- **PDF**: one page at a time, Prev/Next, zoom, text search, Copy text, Text mode. Arrow keys, PageUp/PageDown or `j`/`k` turn pages.
- **Open with**: for binary, non-UTF-8 or too-large files. Type to filter apps, `Enter` launches, "Set default" changes the default app.
- **Header buttons**: Open with, Reload (icon).

## Requirements

- `git` for diffs.
- `python3` with Pillow (optional but wanted) and PyGObject `gi` (Gio/GLib for Open with, GStreamer for audio).
- `ffmpeg` / `ffprobe` for audio info, video frames, and HEIC/AVIF images.
- Poppler (`pdfinfo`, `pdftoppm`, `pdftotext`) for PDFs; without it they fall back to Open with.
- `gio` / `xdg-open` / `gtk-launch` (Linux desktop) to launch and reveal files.
- Icons come from the shipped `changes`, `files` and `workspace-chrome` mods; they are blank if missing.
- Reads any file a caller points it to, and writes only the file you edit (plus the git index, when you stage or unstage a hunk). Preview images are cached under the app's `data/file-view-cache/` (pruned to 90 files / 80 MB).
- No network access beyond a token-guarded audio helper on `127.0.0.1`, which quits when the view closes or after 10 idle minutes.

See [RECIPE.md](RECIPE.md) for how it is built.

## Mermaid diagrams

The Markdown preview draws ```` ```mermaid ```` blocks with [`mmdr`](https://github.com/1jehuang/mermaid-rs-renderer), a Rust program with no browser: `cargo install mermaid-rs-renderer`. Without it, diagrams stay as code.

## Test file

`samples/markdown-test.md` exercises the Markdown preview: text styles, nested lists, task lists, tables, code blocks, Mermaid diagrams, images, HTML and footnotes. Open it in a file view and use Ctrl+F.
