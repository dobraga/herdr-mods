# Session Restore

After a restart, Herdr restores each pane as a shell in its last folder, but the
Claude program in it is gone. This mod records the Claude session id of every
Claude pane, and after a restart runs `claude --resume <id>` in each pane that
lost it (a card with Resume all keeps any pane that could not be resumed).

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
- Auto-resume: after a tick, lost sessions not yet tried are resumed without a
  prompt (same path as `Resume all`; failures stay on the card).
- Hibernate (opt-in, off by default): `~/.config/herdr-app/data/dg-session-restore/settings.json`
  `{"hibernate": {"enabled": false, "idleMinutes": 30}}`, written by dg-settings,
  read on every tick (bad file or `idleMinutes` not in 10/20/30/60: off / 30).
  After the snapshot is saved, if on, each live Claude pane is checked by the pure
  `blocker(input)` in `hibernate.js`, first match wins: setting off, not Claude,
  no `herdr.tab`/`herdr.space` label, tab is the focused tab, tab seen focused
  less than N min ago, Herdr row status not `idle` (`working`, unseen `done`),
  sessions file not `idle` for N min or pid mismatch, a direct child of Claude
  whose args contain `/shell-snapshots/snapshot-` (Bash, background Bash,
  Monitor) or `ps` failed, a `subagents/agent-*.jsonl` modified in the last N min
  or unknown. The cheap checks run first; `ps` and `find` run only for a
  candidate. The pass is skipped unless some live terminal's `herdr.tab` label
  equals `focused().tab`.
- `hibernate()` re-reads the sessions file (same `sessionId`, still idle),
  re-checks focus, writes the entry to `hibernated.json`
  (`{version: 1, entries: {<address>: {sessionId, cwd, where, space, tab, at}}}`),
  sends `kill -TERM <claude pid>`, drops the address from the snapshot (so a
  restart never auto-resumes it), waits 3 s and re-reads the terminal. If Claude
  is still there: entry removed, session added to an in-memory refused set,
  error toast `Claude did not exit in <where>`. Any other failure: error toast
  `Could not hibernate <where>` and the entry is removed.
- A 1 s timer reads `focused()` (no `hc` call), records when each tab was last
  seen, and wakes the focused tab's entries: not live: drop; Claude running:
  keep for 15 s after `at` (still exiting), then drop; shell busy: keep, retry
  after 5 s; no transcript (`test -s`): toast `Nothing to resume in <where>` and
  drop; else `hc send <address> "cd '<cwd>' && command claude --resume <id>"` and
  drop. It runs whatever the setting says. Entries whose terminal is absent or
  not `live` in `hc ls` are pruned each tick (only when `hc ls` returned rows).
- `acting` is held for the whole of `hibernate()` and `wake()`; the tick and
  the focus timer skip while it is set.
- No palette command.

## Built from

- `mod.json`: `{"place": "none", "title": "Session restore"}`. It is shown only
  through a layout floating block.
- `restore.js`: pure, no `herdr` or `gpui-kit` imports, tested with `bun test`
  (or `node --test`; `restore.test.mjs` and `hibernate.test.mjs` use `node:test`).
  Exports `parseSession(text)`, `isClaude(info)`,
  `next(prev, {rows, gets, sessions}, bootId, now)` returning `{snapshot, lost}`,
  `projectDir(cwd)`, `shellQuote(s)`, `resumeLine(entry)`.
- `hibernate.js`: pure, same rules. Exports `blocker(input)` (reason or `null`),
  `parseSettings(text)`, `parseActivity(text)`, `childBlocks(psText)`,
  `parseHibernated(text)`, `wakeTargets(hib, tab)`.
- `main.js`: one floating view, its tick and I/O, the card.
- Imports: `View, div` from `gpui-kit`; `hc, exec, readTextFile, writeTextFile,
  notify, focused, home, appHome` from `herdr`.
- Programs run: `hc` (`ls`, `get`, `send`), `exec` for `cat` on the boot id,
  `test -s` on a transcript, and for hibernate `ps --ppid <pid> -o args=`,
  `find ... -mmin` under the session's `subagents` folder, `kill -TERM`, `sleep`.
  No network access.
- Layout hook: the layout's `floating` list holds
  `{"id": "session-restore", "edge": "bottom", "align": "end", "content": {"mod": "dg-session-restore"}}`.
  The mod does not write the layout.
- Shipped mods used: none. `shared()` keys: none.
- Art: none.

## Watch out

- It runs `hc` on every tick (15 s). Keep the interval; do not poll faster. The
  1 s focus timer must not call `hc` unless the focused tab has a hibernated
  entry.
- It writes two files, `snapshot.json` and `hibernated.json`, under
  `~/.config/herdr-app/data/dg-session-restore/`; it reads `settings.json` there.
  It reads `~/.claude/sessions/` and `~/.claude/projects/` and never writes there.
- Hibernate depends on private Claude Code formats: the sessions file fields
  (`pid`, `status`, `statusUpdatedAt`), the `/shell-snapshots/snapshot-` path in
  Bash/Monitor child args, and `projects/<dir>/<id>/subagents/agent-*.jsonl`. If
  one changes, `blocker` fails safe (nothing is hibernated).
- `kill -TERM` is the stop signal; Claude's handling of it is checked live. A
  half-typed prompt and `/loop` or ScheduleWakeup timers are lost on hibernate.
  `focused().tab` is assumed to equal the `herdr.tab` label; the pass checks it.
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
- Nushell is detected by the idle shell's name (`isNu`) and gets `cd r'<dir>'; claude --resume <id>` (raw strings, no `&&`/`command`). Other non-POSIX shells are not supported.

## Done when

- `bun test dg-session-restore/tests` reports 0 failures (the `restore.js` rules
  and fixtures).
- `herdr-app check dg-session-restore/mods/dg-session-restore` passes.
- With the floating block in the layout, the card renders nothing while every
  Claude pane is running.
- The snapshot holds one entry per running Claude pane with the same `sessionId`
  as `~/.claude/sessions/<pid>.json`; no card is visible.
- After a quit `/exit`, the entry leaves the snapshot within 20 s.
- After a core restart with Claude running in a pane, the pane is resumed within
  20 s (with Resume sessions after restart off, the card lists it instead).
- `Resume all` runs `cd '<cwd>' && command claude --resume <id>` in each listed
  pane, the old conversation shows, and the toast says `Resumed N`.
- `Dismiss` closes the card and removes those entries from the snapshot.
- A pane with a busy program (for example `vim`) is not offered until it is idle.
- `bun test dg-session-restore/tests` (or `node --test`) also runs
  `hibernate.test.mjs` with 0 failures.
- Live steps for Hibernate (see the plan spec, M1-M5): Settings > Sessions
  toggle on and 10 min writes `settings.json`; an idle unfocused Claude tab
  becomes a shell after 10 min and `claude --resume <id>` runs when focused; a
  tab with a running `sleep`, a Monitor or a background subagent is left alone;
  a tab on a permission prompt is left alone; a typed draft is noted, not
  guaranteed.
