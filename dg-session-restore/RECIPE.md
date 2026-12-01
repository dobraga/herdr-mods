# Session Restore

After a restart, Herdr restores each pane as a shell in its last folder, but the
Claude program in it is gone. This mod records the Claude session id of every
Claude pane, and after a restart offers one click to run
`claude --resume <id>` in each pane that lost it.

## What you see

A card in the bottom-end corner of the window, shown only when a restart left
Claude panes behind (otherwise it renders nothing and takes no space):

- Header: `N Claude sessions were stopped by a restart`.
- One read-only line per session, showing its location (`where`).
- Two buttons: `Resume all` and `Dismiss`.

After a successful resume, a toast says `Resumed N`. If one `hc send` fails, a
toast says `Could not resume <where>` and that row stays.

## How it behaves

- Tick every 15 s via `cx.timer.every`, plus once 2 s after start. Each tick
  runs `hc ls --all --json` and `hc get <address> --json` for candidates. If
  `hc ls` fails, the tick writes nothing.
- Candidate: a live terminal with a `herdr.space` label whose `agent` is
  `claude` or `claude-code`, plus every address already in the snapshot.
- Claude is in the foreground when `foreground.name` or the basename of
  `foreground.argv[0]` is `claude`. Its session comes from
  `~/.claude/sessions/<foreground.pid>.json` (`sessionId`, `cwd`). No
  `sessionId` means nothing is recorded.
- Boot id: read once from `/proc/sys/kernel/random/boot_id` (null if it fails).
- Rules (in the pure `next`):
  - Claude running now: upsert the entry with the new `sessionId`, `shellPid`
    and the current boot id.
  - Terminal finished or absent: drop. Terminal not yet live: keep, not lost.
  - Live, same boot id and same shell pid, Claude not running: drop (the person
    quit Claude; never resumed).
  - Live, idle shell (`foreground.pid === pid`), boot id or shell pid differs:
    lost. Listed on the card.
  - Live, another program in the foreground: keep, offered once idle.
- Snapshot `~/.config/herdr-app/data/dg-session-restore/snapshot.json`,
  `{version: 1, sessions: {<address>: {sessionId, cwd, shellPid, bootId, where, savedAt}}}`,
  written only when the JSON changed (`mkdir -p` first).
- `Resume all` re-checks each target is an idle shell right before sending. For
  each: check the transcript exists (`test -s` on
  `~/.claude/projects/<cwd with non-alphanumerics as "-">/<id>.jsonl`); if not,
  toast `nothing to resume` and drop it. Else `hc send <address>
  "cd '<cwd>' && command claude --resume <id>"` (POSIX single-quote escaping).
- `Dismiss` clears the whole lost list and removes those entries from the
  snapshot.
- No auto-resume, no palette command, no settings.

## Built from

- `mod.json`: `{"place": "none", "title": "Session restore"}`. It is shown only
  through a layout floating block.
- `restore.js`: pure, no `herdr` or `gpui-kit` imports, tested with `bun test`.
  Exports `parseSession(text)`, `isClaude(info)`,
  `next(prev, {rows, gets, sessions}, bootId, now)` returning `{snapshot, lost}`,
  `projectDir(cwd)`, `shellQuote(s)`, `resumeLine(entry)`.
- `main.js`: one floating view, its tick and I/O, the card.
- Imports: `View, div` from `gpui-kit`; `props, hc, exec, readTextFile,
  writeTextFile, notify` from `herdr`.
- Programs run: `hc` (`ls`, `get`, `send`), `exec` for `cat` on the boot id and
  `test -s` on a transcript. No network access.
- Layout hook: the layout's `floating` list holds
  `{"id": "session-restore", "edge": "bottom", "align": "end", "content": {"mod": "dg-session-restore"}}`.
  The mod does not write the layout.
- Shipped mods used: none. `shared()` keys: none.
- Art: none.

## Watch out

- It runs `hc` on every tick (15 s). Keep the interval; do not poll faster.
- It writes one file, the snapshot, under `~/.config/herdr-app/data/dg-session-restore/`.
  It reads `~/.claude/sessions/` and `~/.claude/projects/` and never writes there.
- `boot_id` is needed: pids restart low after a reboot, so a shell pid alone can
  repeat. If the boot id is null, the mod relies on the shell pid only.
- Never resume a pane whose Claude was quit: the rule above must drop it first.
- The pane must still be an idle shell at click time (`foreground.pid === pid`);
  a busy pane is skipped, not interrupted.
- Session files are written by Claude Code and are not a public API; if a
  Claude update changes them, resume stops finding sessions and the card stays
  empty.
- The transcript directory name is the cwd with every non-alphanumeric character
  replaced by `-`; a different encoding silently breaks the transcript check.
- `Resume all` sends text to a shell with `hc send`; the text is only the quoted
  `cd` and `claude --resume` command built by `resumeLine`, never user input.
- Non-POSIX shells (nushell) are not supported; `&&` and `command` differ.

## Done when

- `bun test dg-session-restore/tests` reports 0 failures (the `restore.js` rules
  and fixtures).
- `herdr-app check dg-session-restore/mods/dg-session-restore` passes.
- With the floating block in the layout, the card renders nothing while every
  Claude pane is running.
- The snapshot holds one entry per running Claude pane with the same `sessionId`
  as `~/.claude/sessions/<pid>.json`; no card is visible.
- After a quit `/exit`, the entry leaves the snapshot within 20 s.
- After a core restart with Claude running in a pane, the card lists that pane
  within 20 s.
- `Resume all` runs `cd '<cwd>' && command claude --resume <id>` in each listed
  pane, the old conversation shows, and the toast says `Resumed N`.
- `Dismiss` closes the card and removes those entries from the snapshot.
- A pane with a busy program (for example `vim`) is not offered until it is idle.
