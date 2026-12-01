# Session Restore

After a restart, Herdr brings back your spaces, tabs and panes, and gives each Claude pane a plain shell in its last folder. This mod remembers which Claude conversation was running in each pane. When a restart leaves Claude panes as idle shells, a small card at the bottom of the window offers to resume them all with one click.

## Quick start

1. Install the mod (see below).
2. Add the floating block to the root of your layout (see below).
3. Work as usual with Claude in a few panes. Restart the core or reboot.
4. Click **Resume all** on the card. Each pane runs `claude --resume <id>` and shows its old conversation.

## Install

Ask your agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-session-restore

Or from a clone of this repo:

```sh
./install.sh dg-session-restore
```

Then add this block to the `floating` list of your layout (the file your Herdr layout points at, for example `main-folders.json`):

```json
{"id": "session-restore", "edge": "bottom", "align": "end", "content": {"mod": "dg-session-restore"}}
```

The block is invisible until a restart leaves Claude sessions behind. Herdr does not load a layout that names a mod that is not installed, so install the mod first.

## How it behaves

- Every 15 seconds (and 2 seconds after start) the mod reads the terminals from `hc` and, for each Claude pane, the session id from `~/.claude/sessions/<pid>.json`. It saves them to `~/.config/herdr-app/data/dg-session-restore/snapshot.json`. Nothing is shown while things are normal.
- A pane whose Claude is quit is removed from the snapshot, so it is never offered.
- After a restart, a pane that is an idle shell but was running Claude is listed on the card: `N Claude sessions were stopped by a restart`, one line per pane with its location.
- **Resume all** sends `cd '<folder>' && command claude --resume <id>` to each listed pane that is still an idle shell. Panes that are busy are skipped and stay listed. A toast reports `Resumed N`.
- **Dismiss** closes the card and removes those entries from the snapshot.
- Nothing is resumed on its own, and there are no settings.

## Limits

- Only Claude Code sessions. `agy`, Codex and Pi panes are not resumed, and neither are herdr-chat chat panes.
- Only panes with a Herdr space label, and sub-agents started without `--keep`.
- Only local machines, and only POSIX-like shells (bash, zsh, sh). Nushell is not supported.
- Layout (spaces, tabs, splits) is not touched; Herdr restores it already.
- Only the program is lost on restart, so only Claude panes are offered.
- The snapshot is written only after the core answers; if `hc` is down, nothing is recorded.

See [RECIPE.md](RECIPE.md) for how it is built.
