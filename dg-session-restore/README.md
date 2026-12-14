# Resume Claude

Get your Claude conversations back after a restart.

![Resume Claude: a card listing Claude sessions that a restart stopped, with Resume all](preview.png)

After a restart, Herdr brings back your spaces, tabs and panes, but each Claude pane is a plain shell. This mod remembers which Claude conversation ran in each pane and, after a restart, resumes them for you. If a pane could not be resumed, a small card at the bottom of the window lists it and offers Resume all.

## Highlights

- **It remembers every Claude pane.** Every 15 seconds it saves each pane's session id, and drops a pane when Claude quits.
- **Resumes after a restart.** Each pane runs `claude --resume <id>` in its old folder, with no click needed.
- **A card for what is left.** Panes that could not be resumed stay on a card with Resume all and Dismiss.
- **Hibernate idle sessions.** Optional: stop a Claude you have not looked at for 10 to 60 minutes.
- **Wakes when you return.** Focus a hibernated tab and its conversation comes back.

## Quick start

1. Install the mod (see below).
2. Add the floating block to the root of your layout (see below).
3. Work as usual with Claude in a few panes. Restart the core or reboot.
4. Each pane runs `claude --resume <id>` and shows its old conversation. A pane that could not be resumed stays on the card: click **Resume all** to try again.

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
- After a restart, panes listed on the card are resumed automatically (no click needed); the card only stays for panes that could not be resumed. Two settings live under Settings > Sessions: **Resume sessions after restart** (on by default; off means nothing is resumed on its own and the card keeps its Resume all button) and Hibernate (off by default).

### Hibernate (optional)

Turn on **Hibernate idle sessions** in Settings > Sessions (idle time 10, 20, 30 or 60 minutes, default 30). An idle Claude session in a tab you have not looked at for that long is stopped (`kill -TERM`; the pane keeps its shell). When you focus that tab again, the mod types `claude --resume <id>` and the old conversation comes back.

A session is never stopped while it is working, has a result you have not seen, runs a Bash command or monitor, has had a subagent write in the last idle period, or is in the tab you are looking at. Hibernated panes are listed in `~/.config/herdr-app/data/dg-session-restore/hibernated.json` (`claude --resume <id>` by hand if a pane is ever closed). Turning the setting off stops new hibernation; tabs already hibernated still wake when you focus them. A half-typed prompt and a `/loop` timer in a hibernated session are lost.

## Limits

- Only Claude Code sessions. `agy`, Codex and Pi panes are not resumed, and neither are herdr-chat chat panes.
- Only panes with a Herdr space label, and sub-agents started without `--keep`.
- Only local machines, and only POSIX-like shells (bash, zsh, sh) and nushell (sent as `cd r'<dir>'; claude --resume <id>`). Other shells (fish, PowerShell) are not supported.
- Layout (spaces, tabs, splits) is not touched; Herdr restores it already.
- Only the program is lost on restart, so only Claude panes are offered.
- The snapshot is written only after the core answers; if `hc` is down, nothing is recorded.

See [RECIPE.md](RECIPE.md) for how it is built.
