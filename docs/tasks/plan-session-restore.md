# Plan: dg-session-restore (resume Claude sessions after a reboot)

Status: implemented on branch `feat/session-restore` (uncommitted until the orchestrator commits; dotfiles layout commit e48634d local, not pushed); verified: bun test 21 pass/0 fail, node --test 21 pass, herdr-app check exit 0, herdr-app status shows float `session-restore` with errors [], three layouts identical, snapshot=6 expected=6 (T5, 13 lines PASS); NOT tested live: card, Resume all, Dismiss, restart/reboot, `/clear` check (live steps 1-6 left to the person).

## Research findings

Evidence gathered on 2026-12-01 (Herdr app + herdr-core on this machine, Claude Code 2.1.334). Nothing that stops the server or kills terminals was run.

1. **Herdr already restores spaces, tabs, panes and shells after a reboot.** So the mod does not snapshot or recreate layout.
   - `hc --help`: `server start|stop|status|restart — stop parks kept terminals; next core start gives them shells`; `keep <t> — replace lost programs with a shell (also run --keep)`. `hc keep --help`: "Keep a live terminal after loss". `hc server --help`: `restart — Restart the core (e.g. after an update); programs keep running`. `hc run --help`: `--keep  Replace lost programs with a shell in place, never re-run the original command`.
   - `~/.config/herdr-app/AGENTS.md` l.139-142: "Terminal panes are kept by their machine's core (`keep: true`). A lost terminal (core crash, reboot, logout) gets a shell in its last folder, with the same address; its original command is never run again. Splits and mod panes stay."
   - Layout is persisted by the core: `~/.local/state/herdr-core/default/docs.json` key `herdr-app.value.spaces[]` holds `{folder, id, tabs[{id, name, root{children[{content{terminal: "t170"}}]}}]}` (AGENTS.md l.101-103: "Each machine keeps its spaces, tabs and splits in its core's `herdr-app` document").
   - Terminals are persisted in `~/.local/state/herdr-core/default/terminals.json` (`keep`, `last_cwd`, `labels.herdr.space/herdr.tab`, `restart_after_ms`, `restart_delay_ms`).
   - Proven across a real reboot: `last reboot` shows a boot at 2026-11-30 08:13; `terminals.json` has `t5g` (created 2026-11-23, `ml-tagging / 3`) and `t6n` (created 2026-11-24) with `program_started_ms` = 2026-11-30T08:15:06, same address and same `herdr.space`/`herdr.tab` labels.
   - What is lost: the program. Every live terminal today is `keep: true` (`hc get t17g --json`), and the Claude panes come back as a plain shell. So the only gap is "run `claude --resume <id>` in the restored shell".
2. **A mod can create spaces/tabs/panes** (`run("space.new"|"tab.new"|"pane.split", …)`, `herdr.d.ts` l.62-75; AGENTS.md l.597-629; shell form `herdr-app do tab.new --argv '["claude"]'`, AGENTS.md l.736), and can run `hc` directly (`hc(args)`, `herdr.d.ts` l.17) and any program (`exec`, `herdr.d.ts` l.14). Not needed here (finding 1). What is needed:
   - `hc send <t> <text>` "paste text and press enter" (`hc --help`).
   - A mod copy that always runs without a visible panel: the layout's floating block "sizes to its content (render nothing to hide it)" (AGENTS.md l.434-436). Precedent: herdr-chat's `new-chat` mod "As the layout's empty floating block (props {role: "commands"}) … always on screen at no size" (`~/.config/herdr-app/mods/new-chat/main.js` l.11-12, class `Commands` l.253-284 with `cx.timer.every`). `herdr-app status` shows it as `floats["new-chat-commands"]` with bounds `[13, 1019, 0, 0]`. A copy "stays alive while its block is in the layout" (AGENTS.md l.946-949).
   - The active layout is `main-folders` (`herdr-app status`), a symlink to `~/src/dotfiles/herdr-app/layouts/main-folders.json`; `setup/main-folders.json` is copied from it (`tools/sync-setup.sh`) and `dg-workbench-layout/layouts/dg-workbench-layout.json` from setup (`tools/sync-layout.sh`). All three are identical today. A layout that names a missing mod does not load (`dg-workbench-layout/RECIPE.md` l.38).
3. **`agy` has a resume flag**: `~/.local/bin/agy --help` → `--conversation  Resume a previous conversation by ID`, `-r`/`--resume` aliases, `-c/--continue`. There is no known way to get the running conversation id of an `agy` TUI (herdr-chat's `host/providers/agy/tui.ts` l.1-5: "Continue as chat for Antigravity: not supported in v1"). Out of scope (Non-goals).
4. **Claude session id per terminal, exact, without a hook.**
   - Claude Code writes `~/.claude/sessions/<pid>.json` = `{pid, sessionId, cwd, startedAt, version, kind, …}` (read `~/.claude/sessions/1215460.json`). `hc get <t> --json` gives the terminal's shell `pid` and `foreground {argv, cwd, name, pid}`.
   - Checked on all 5 live Claude panes: `foreground.pid` → `sessions/<pid>.json` → `sessionId` resolved every one (t17d, t170, t17b launched by `tab.new` with argv `zsh -ic '"$@"; exec "$0" -i' zsh claude`; t16q, t17c with `claude` typed in zsh), and the transcript `~/.claude/projects/<encoded cwd>/<sessionId>.jsonl` exists (checked for t17d, t17c).
   - The same file is what herdr-chat already relies on (`~/src/herdr-chat/host/providers/claude/tui.ts` l.6-20; project dir encoding `realpath.replace(/[^A-Za-z0-9]/g, "-")`, `host/providers/claude/sessions.ts` l.24).
   - A SessionStart hook would also work: Claude's environment has `HC_TERMINAL_ID=t17g` and `HC_TERMINAL_SOCKET` (`env` in this session; no `HERDR_*` variable exists). No mod registers Claude hooks: hooks live in `~/.claude/settings.json`, a symlink into the dotfiles repo (`ls -la ~/.claude/settings.json`), which has uncommitted edits today (`git -C ~/src/dotfiles status`). Rejected (Alternatives).
   - `claude --help`: `-r, --resume [value]  Resume a conversation by session ID`.
   - The zsh wrappers `claude()`/`agy()` (`~/.zshrc` l.121-157) open a herdr-chat tab only when called with no arguments (`$# -eq 0`, l.128); `command claude …` bypasses them in any case.
5. **Mod conventions** (from `README.md` "Repository layout", `install.sh`, `git ls-files dg-desktop-toast dg-tabs`): `<mod>/mods/<mod>/{main.js, mod.json, *.js}`, `<mod>/tests/*.test.mjs` (`node:test`, also run by `bun test`), `<mod>/README.md`, `<mod>/RECIPE.md` (sections What you see / How it behaves / Built from / Watch out / Done when), `<mod>/preview.png`; `gpui-kit.d.ts` and `jsconfig.json` are gitignored. `install.sh` finds mods by `*/mods/*/mod.json` (`list_mods`), so it needs no change. Data goes under `~/.config/herdr-app/data/<mod>/`, created with `exec("mkdir", ["-p", dir])` before `writeTextFile` (`dg-inbox/mods/dg-inbox/main.js` l.92-95). `herdr-app check <dir>` validates a mod.

**Consequence (radical simplicity):** the asked design (snapshot spaces/tabs/panes, recreate them, open shells) is already done by Herdr. The mod shrinks to: remember which kept terminal runs which Claude session; after a restart, offer one button that types `claude --resume <id>` into those restored shells.

## Terms and prerequisites

- `hc`: the Herdr CLI that talks to herdr-core (`ls`, `get`, `send`, `label`, `server`, `keep`, `run`; `hc --help`).
- `herdr-app`: the Herdr desktop app CLI (`ls`, `do`, `status`, `check <mod folder>`, `shot`; `herdr-app --help`).
- herdr-core: the background process that keeps terminals alive and persists layout in `~/.local/state/herdr-core/default/docs.json` and terminals in `~/.local/state/herdr-core/default/terminals.json` (finding 1).
- Mod runtime API: typed in `~/.config/herdr-app/herdr.d.ts` (`exec` l.14, `hc` l.17, `readTextFile` l.29, `writeTextFile` l.32, `notify({title, body?, level?, timeout?})` l.450) and `~/.config/herdr-app/gpui-kit.d.ts` (view builders such as `div()`); the timer is `cx.timer.every(ms, fn)` (precedent `dg-files/mods/dg-files/main.js` l.182). T3 uses exactly these names.
- `mod.json` `place` values (`~/.config/herdr-app/AGENTS.md` l.919): `"right" | "left" | "top" | "bottom" | "none"`. This repo's mods use `none`, as in `dg-desktop-toast/mods/dg-desktop-toast/mod.json`.
- Floating block: an entry of `floating` in a layout file that shows one mod copy at an edge (`edge`, `align`); it sizes to its content, so a mod that renders nothing is invisible (AGENTS.md l.434-436 of `~/.config/herdr-app/AGENTS.md`). "Mod copy": one running instance of a mod, bound to one block.
- `dg-workbench-layout`: folder of this repo holding the shared layout (`layouts/dg-workbench-layout.json`) and its `RECIPE.md`; `tools/` at the repo root holds `sync-setup.sh` and `sync-layout.sh`, which copy the layout from dotfiles to `setup/` and then to `dg-workbench-layout/`.
- herdr-chat: separate repo `~/src/herdr-chat`; its chat panes are terminals of agent `claude` whose foreground is `node` (`herdr-chat-host`), told apart from a real Claude TUI by `foreground.name`/`argv[0]` being `claude` (Design 2.3).
- Terminal state in `hc ls --all`: `live` = has a running program or shell; any other state = finished or restart pending (Design 4).
- What keeps a mod copy alive: `~/.config/herdr-app/AGENTS.md` l.946-949 (it stays alive while its block is in the layout). What reloads the layout: editing the shown layout file (a symlink into dotfiles) hot-reloads it.
- `herdr-tasks`: bun scheduler service that runs scheduled tasks (root `README.md` l.114). Tasks panel: `dg-tasks`, the side panel listing, running and scheduling a folder's tasks. Inbox: `dg-inbox`, one ranked list of everything that needs you. `dg-status-bar`: status bar of system-stat pills at the bottom of the window. `dg-desktop-toast`: in-app toast replacement that also sends desktop notifications (READMEs of each folder).
- Unqualified "AGENTS.md" in this plan always means `~/.config/herdr-app/AGENTS.md`.
- Prerequisites: `bun`, `node`, `jq`, `hc` and `herdr-app` on PATH; a running Herdr with the `main-folders` layout; the `claude` CLI; `~/src/dotfiles` on branch `master`.

## Scope

- Repo `herdr-mods`, branch `feat/session-restore` (created off `main` before group 1).
  - Create: `dg-session-restore/` (mod, tests, README, RECIPE).
  - Modify: `README.md` (mod table row), `setup/main-folders.json` and `dg-workbench-layout/layouts/dg-workbench-layout.json` (by the sync scripts only), `dg-workbench-layout/RECIPE.md` (floating block + mods list).
- Repo `dotfiles` (`~/src/dotfiles`, branch `master`, written `dotfiles:<path>` below): Modify `dotfiles:herdr-app/layouts/main-folders.json` only (one floating block). Its other uncommitted changes (`.claude/settings.json`, …) are not touched and not committed.
- Outside repos: `./install.sh dg-session-restore` adds the symlink `~/.config/herdr-app/mods/dg-session-restore`; at run time the mod writes `~/.config/herdr-app/data/dg-session-restore/snapshot.json`.
- Not touched: `install.sh`, `~/.claude/settings.json`, any other mod, herdr-core state files.

### Design

1. **Module split**: `restore.js` is pure (no `herdr`/`gpui-kit` imports, node-testable); `main.js` is the floating view and the I/O.
2. **Tick** (every 15 s, `cx.timer.every`, plus once 2 s after start):
   1. `hc(["ls", "--all", "--json"])`; if it fails, skip the tick and write nothing (core not up yet).
   2. Candidates = live terminals with a `herdr.space` label whose `agent` is `claude` or `claude-code`, plus every address already in the snapshot. For each: `hc(["get", addr, "--json"])`.
   3. For a candidate whose `foreground` is Claude (`foreground.name === "claude"` or basename of `foreground.argv[0]` is `claude`) and `foreground.pid !== pid`: read `~/.claude/sessions/<foreground.pid>.json` (`readTextFile`). Without a `sessionId` it is not recorded (no guessing).
   4. Boot id: `exec("cat", ["/proc/sys/kernel/random/boot_id"])` once at start (null if it fails).
   5. `next(prev, {rows, gets, sessions}, bootId, now)` → `{snapshot, lost}` (shapes in Data contract); `writeTextFile` only when the JSON changed (`mkdir -p` first).
3. **Snapshot** `~/.config/herdr-app/data/dg-session-restore/snapshot.json`: `{version: 1, sessions: {<address>: {sessionId, cwd, shellPid, bootId, where, savedAt}}}` (`cwd` and `where` as defined in the Data contract).

### Data contract

T1 and T3 both use these shapes.

- `rows` = the `.terminals` array of `hc ls --all --json` (fields `address`, `agent`, `state`, `where`, `cwd`).
- `gets` = object address -> `hc get <address> --json` result (fields `pid`, `foreground.pid`, `labels.where`, `status`).
- `sessions` = object foreground-pid (string) -> `parseSession(text)`.
- `parseSession(text)` returns `{sessionId, cwd}`, or `null` on bad JSON or a missing `sessionId`.
- `next(prev, {rows, gets, sessions}, bootId, now)` returns `{snapshot, lost}`; `lost` is an array of `{address, sessionId, cwd, where}`.
- `where` = `gets[address].labels.where`, falling back to the `hc ls` `where` (which is truncated).
- `cwd` = the session file `cwd` (the transcript project directory is derived from it), falling back to the live terminal `cwd`. `resumeLine` and `projectDir` use that `cwd`.
- T1 fixtures are built from these shapes: one `rows` fixture and one `gets` fixture copied from real output with ids anonymised.
4. **Rules in `next`** (per snapshot address / candidate):
   - Claude running in it now → upsert the entry (new `sessionId`, `shellPid = pid`, current `bootId`).
   - Terminal finished or absent from `hc ls --all` → drop. Terminal not yet `live` (restart pending) → keep, not lost.
   - Live, same `bootId` and same `shellPid`, Claude not running → drop (the person quit Claude; never resume it).
   - Live, `foreground.pid === pid` (idle shell), and (`bootId` differs or `shellPid` differs) → **lost**: kept in the snapshot, listed in `lost`. Boot id is needed because pids restart low after a reboot (`t5g` got pid 4115 at boot), so a pid alone can repeat. If either `bootId` is null, rely on `shellPid` alone.
   - Live, shell differs, another program in the foreground → keep, not lost yet (the person is using it; offered once it is idle).
5. **Card** (the floating block, bottom-end): renders nothing (`div()`) when `lost` is empty. Otherwise a small card: header "N Claude sessions were stopped by a restart", one read-only line per session (`where`), two buttons `Resume all` and `Dismiss`.
   - `Resume all` re-checks each target is an idle shell (`foreground.pid === pid`) right before `hc send`; if it is not, skip it and leave its row. On an `hc send` error show the toast "Could not resume <where>" and keep the row; on success remove the row and show "Resumed N". Toasts use `notify({title, level})` from `herdr` (`herdr.d.ts` l.450).
   - `Dismiss` clears the whole lost list and drops those entries from the snapshot.
   - The floating block JSON (used by T2 and T4): `{"id": "session-restore", "edge": "bottom", "align": "end", "content": {"mod": "dg-session-restore"}}`.
6. **Resume one entry** (run by `Resume all` for each row): check the transcript exists (`exec("test", ["-s", <projects dir>/<id>.jsonl])`, dir encoding as finding 4); if not, toast "nothing to resume" and drop it. Else `hc(["send", addr, resumeLine(entry)])`, `resumeLine` = `cd '<cwd>' && command claude --resume <id>` with POSIX single-quote escaping. The next tick sees Claude running and updates the entry.
7. No auto-resume, no palette command, no settings.

## Alternatives considered

- **Snapshot spaces/tabs/panes and recreate them with `space.new`/`tab.new`/`pane.split`**: rejected; the core already persists the layout (`docs.json`) and kept terminals come back as shells with the same address (finding 1, proven by `t5g`/`t6n` across the 2026-11-30 reboot). Recreating would duplicate every space.
- **Claude SessionStart hook writing terminal → session id**: rejected; needs an entry in `~/.claude/settings.json`, which lives in the dotfiles repo with uncommitted edits, and a process on every Claude start, while `~/.claude/sessions/<pid>.json` already gives the exact id (5/5 panes, finding 4). Kept as the pivot if live step 5 shows the pid file does not follow `/clear`.
- **Fallback: newest `~/.claude/projects/<encoded-cwd>/*.jsonl` by mtime**: rejected; two Claude sessions in one folder get the same id (today `dotfiles` has `t164` and `t17d`). A pane without a pid file is not recorded instead of guessed.
- **Kill the restored shell and start a new terminal (`hc run --keep --label herdr.space=… --label herdr.tab=… -- claude --resume …`)**: rejected; a new address means a new pane, the old pane closes, and the order in the tab changes. `hc send` keeps the address, the pane and the shell under Claude (as before the reboot).
- **Auto-resume at startup**: rejected; `hc server stop` also parks terminals (finding 1), and resuming every session at once without asking loads transcripts of up to several MB each (`cecdf3bc….jsonl` is 5.5 MB). The card is one click.
- **A scheduled `herdr-tasks` job every minute instead of a mod**: rejected; it writes a run to the Tasks history every minute (noise in Tasks and Inbox), needs bun and the scheduler, and still needs a UI for the button.
- **A panel or a status-bar segment**: rejected; a panel costs layout space for a card that shows a few times a month, and `dg-status-bar` segments are system-stat pills (`dg-status-bar/mods/dg-status-bar/segments/`), not actions.
- **Store the session id as a terminal label (`hc label`)**: rejected; the label stays after a normal quit, so lost-detection still needs the previous shell pid and boot id, i.e. the same polling and a snapshot of prior state, and every update becomes an `hc` subprocess. Whether custom labels survive a reboot is `[UNVERIFIED]`; check: set a label on a kept terminal, `hc server stop && hc server start`, read it back (scheduled with the live steps).
- **`mod.json` `"place": "bottom"`** (auto-docked on first sight): rejected; Herdr writes the block into the shown layout file (a symlink into dotfiles) as a full row, outside our control.

## Non-goals

Restoring layout (Herdr does it); resuming `agy`, Codex or Pi TUIs (`agy --resume` exists, but no way to read the running conversation id); herdr-chat chat panes (their own host); sub-agents started with `hc run` without `--keep` or without a `herdr.space` label (no restored terminal to type into); remote machines (`on`); shells other than POSIX-like ones (nu: `&&` and `command` differ); macOS boot id; a `preview.png` (a card that only shows after a restart; shot by the person after live step 4 if wanted).

## Risks

- **New module and a new always-on floating block in the layout**: a mod error shows in `herdr-app status` `errors`; a layout naming a missing mod does not load (`dg-workbench-layout/RECIPE.md` l.38), so T3 installs the mod before editing the layout.
- **Undocumented Claude file** `~/.claude/sessions/<pid>.json`: a future Claude version may drop or rename it. Then nothing is recorded (no wrong resume); pivot to the SessionStart hook (Alternatives).
- **`/clear` or `/resume` inside Claude** may change the session without the pid file following [UNVERIFIED: live step 5]. Worst case it resumes the pre-`/clear` session.
- **Typing into the wrong program**: `hc send` only runs when the terminal is an idle shell (`foreground.pid === pid`), checked again right before sending.
- **Polling cost**: one `hc ls` plus one `hc get` per Claude pane every 15 s (5 panes today); timers keep running while hidden (AGENTS.md l.949).
- **Pid reuse after reboot**: handled by the boot id (Design 4).
- A session started and lost within the 15 s poll interval is not recorded.
- **UI is validated by build/tests only, NOT tested live**; see Verification.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 `restore.js` (pure: `parseSession(text)`, `isClaude(info)`, `next(prev, {rows, gets, sessions}, bootId, now)` → `{snapshot, lost}` per Design 4 and the Data contract, `projectDir(cwd)`, `shellQuote(s)`, `resumeLine(entry)`) + tests | med | mid | Create `dg-session-restore/mods/dg-session-restore/restore.js`; Create `dg-session-restore/tests/restore.test.mjs` | – | 1 | `bun test dg-session-restore/tests` reports 0 fail |
| T2 Docs: mod `README.md` (Quick start, Install incl. the floating block JSON from Design 5, how it behaves, limits = Non-goals), `RECIPE.md` (What you see / How it behaves / Built from / Watch out / Done when), root `README.md` table row `\| [`dg-session-restore`](dg-session-restore/README.md) \| Offers to resume Claude sessions after a restart \|` | low | cheap | Create `dg-session-restore/README.md`; Create `dg-session-restore/RECIPE.md`; Modify `README.md` | – | 1 | `grep -c "\[`dg-session-restore`\](dg-session-restore/README.md)" README.md` prints ≥ 1 and `grep -l "Done when" dg-session-restore/RECIPE.md` prints the path |
| T3 `main.js` floating view (tick, I/O, card per Design 5: `Resume all`/`Dismiss`, re-check idle shell before `hc send`, toasts via `notify`) + `mod.json` (`{"place": "none", "title": "Session restore"}`) | med | mid | Create `dg-session-restore/mods/dg-session-restore/main.js`; Create `dg-session-restore/mods/dg-session-restore/mod.json` | T1 | 2 | `herdr-app check dg-session-restore/mods/dg-session-restore` exits 0 (success line `check passed: <dir>`, seen on `dg-desktop-toast/mods/dg-desktop-toast`) |
| T4 Install and layout: `./install.sh dg-session-restore`; add `{"id": "session-restore", "edge": "bottom", "align": "end", "content": {"mod": "dg-session-restore"}}` to `floating` in the dotfiles layout; run `tools/sync-setup.sh && tools/sync-layout.sh`; add the mod to the mods list at `dg-workbench-layout/RECIPE.md` l.33 and a bullet for the block under its layout nodes list; in dotfiles stage only the layout file (`git -C ~/src/dotfiles add herdr-app/layouts/main-folders.json`), commit with message `feat(layout): add dg-session-restore floating block`, no push | low | cheap | Modify `dotfiles:herdr-app/layouts/main-folders.json`; Modify `setup/main-folders.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Modify `dg-workbench-layout/RECIPE.md`; Modify `setup/keys.json` and `dg-workbench-layout/keys.json` (regenerated by the sync scripts; expect no diff) | T3 | 3 | with Herdr running the `main-folders` layout: `herdr-app status \| jq -e '.floats["session-restore"] != null and (.errors \| length == 0)'` prints `true`; `git -C ~/src/dotfiles show --name-only --format= HEAD` prints exactly `herdr-app/layouts/main-folders.json` |
| T5 Verify: run every task check and every Verification command, report pass/fail with output per line (read-only) | low | cheap | – | T1-T4 | 4 | every Verification line passes |

The orchestrating session creates branch `feat/session-restore` off `main` before group 1. Diff review (fresh `mid` reviewer) after T3.

## Tests

- **T1** (`node:test` in `restore.test.mjs`, fixtures are `rows`/`gets` shaped objects per the Data contract):
  - happy: a Claude candidate with a sessions file is recorded `{sessionId, cwd, shellPid, bootId}`; after a reboot (new `bootId`, idle shell, same address) it is in `lost`; after `hc server stop/start` (same boot, new `shellPid`, idle shell) it is in `lost`; after a resume (Claude running again) it is updated and not lost; `resumeLine({cwd: "/a b", sessionId: "x"})` is `cd '/a b' && command claude --resume x`.
  - edge: same boot and shell, Claude quit → dropped; same boot, reused pid, idle shell → not lost; new boot with the same pid → lost; terminal finished or absent → dropped; terminal not yet live → kept, not lost; new shell busy with another program → kept, not lost; foreground Claude without a sessions file → not recorded; `herdr-chat-host` terminal (`agent: "claude"`, foreground `node`) → not recorded; cwd with a `'` is escaped (`'\''`); `projectDir("/home/u/src/a.b")` → `-home-u-src-a-b`; `parseSession` of invalid JSON → null; `where` falls back to the `hc ls` `where` when `labels.where` is missing, and `cwd` falls back to the live terminal `cwd` when the session file has none; a null `bootId` (previous or current) → decided on `shellPid` alone.
- **T2**: n/a: docs; checked by its grep.
- **T3**: n/a for unit tests: imports `gpui-kit`/`herdr`, not runnable under node; logic it calls is tested in T1; checked by `herdr-app check` and live steps.
- **T4**: n/a: JSON and install; checked by `herdr-app status` and the `jq` lines in Verification.
- **T5**: n/a: read-only verification.

## Verification

All from the `herdr-mods` repo root.

| command | expected | owner on failure |
|---|---|---|
| `bun test dg-session-restore/tests` | 0 fail | T1 |
| `node --test dg-session-restore/tests/*.test.mjs` | all pass | T1 |
| `herdr-app check dg-session-restore/mods/dg-session-restore` | exit 0 (success line `check passed: <dir>`) | T3 |
| `grep -nE "from \"(herdr\|gpui-kit\|gpui-base)\"" dg-session-restore/mods/dg-session-restore/restore.js` | prints nothing | T1 |
| `jq -e '[.floating[] \| select(.content.mod == "dg-session-restore")] \| length == 1' ~/src/dotfiles/herdr-app/layouts/main-folders.json setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json` | `true` three times | T4 |
| `cmp setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && cmp setup/main-folders.json ~/src/dotfiles/herdr-app/layouts/main-folders.json` | exit 0 | T4 |
| `test -L ~/.config/herdr-app/mods/dg-session-restore && echo ok` | `ok` | T4 |
| `herdr-app status \| jq -e '.floats["session-restore"] != null and (.errors \| length == 0)'` | `true` | T3 (error names the mod) else T4 |
| `git -C ~/src/dotfiles show --name-only --format= HEAD` | prints exactly `herdr-app/layouts/main-folders.json` | T4 |
| `git status --porcelain` compared against the Task Table owns plus `docs/tasks/plan-session-restore.md` | no extra paths | T5 reports it |
| after one tick (≥ 20 s with T4 done): the script block below | `snapshot=N expected=N` | T3 |

```sh
expected=0
for a in $(hc ls --json | jq -r '.terminals[] | select((.agent=="claude" or .agent=="claude-code")) | .address'); do
  g=$(hc get "$a" --json)
  echo "$g" | jq -e '.labels["herdr.space"] != null' >/dev/null || continue
  p=$(echo "$g" | jq -r '.foreground.pid')
  [ -f ~/.claude/sessions/$p.json ] && expected=$((expected+1))
done
snapshot=$(jq '.sessions | length' ~/.config/herdr-app/data/dg-session-restore/snapshot.json)
echo "snapshot=$snapshot expected=$expected"
```

The same candidate rule as Design 2.2 (agent `claude` or `claude-code`, a `herdr.space` label, a sessions file for the foreground pid) is used everywhere in this plan.

**Validated by build/tests only, NOT tested live** until the person runs these steps (after T4, Herdr running the `main-folders` layout):

1. Wait 20 s, then `jq . ~/.config/herdr-app/data/dg-session-restore/snapshot.json`: one entry per Claude pane, with the same `sessionId` as `~/.claude/sessions/<pid>.json` for that pane. No card is visible.
2. In a scratch pane, start `claude`, send one message, quit with `/exit`. Within 20 s its entry is gone from the snapshot.
3. In a scratch pane, start `claude`, send one message, leave it open. Restart the core: `hc server stop && hc server start` (this ends every program in every terminal; do it when nothing is running), or reboot. Expected: the panes come back as shells, and within 20 s the card lists every Claude pane that was running.
4. Click `Resume all`: every listed pane runs `cd '<cwd>' && command claude --resume <id>` and shows the old conversation, and the toast says "Resumed N". `Dismiss` on a new restart: the card closes and those entries leave the snapshot.
5. `/clear` check: in a scratch Claude pane note `sessionId` in `~/.claude/sessions/<pid>.json`, run `/clear` and one message, read it again. If the id did not change, record it in `docs/tasks/lessons.md` and re-plan with the SessionStart hook (Alternatives).
6. Busy pane: after step 3, run `vim` in a restored pane before clicking: that row is not offered until vim exits.

## Todo

- [x] Person approves this plan (approved via revu round 1, session 770cf12004ad)
- [x] Create branch `feat/session-restore` off `main`; commit the herdr-mods work on it (PR pending `/ship`; the dotfiles commit stays local)
- [x] T1 `restore.js` + tests (group 1)
- [x] T2 docs (group 1)
- [x] T3 `main.js` + `mod.json` (group 2), then diff review
- [x] T4 install, dotfiles layout, sync, workbench RECIPE (group 3)
- [x] T5 verify (group 4)
- [ ] Live steps 1-6 by the person
- [ ] PR merged; plan moved to `docs/tasks/archive/YYYY-MM-session-restore.md`

## Rollback

- herdr-mods: `git checkout main && git branch -D feat/session-restore` (or revert the merge commit).
- dotfiles: `git -C ~/src/dotfiles revert <layout commit>`, where the commit is `git -C ~/src/dotfiles log -1 --format=%H -- herdr-app/layouts/main-folders.json` (the layout hot-reloads without the block); then `tools/sync-setup.sh && tools/sync-layout.sh` in herdr-mods if it was merged.
- Install: `rm ~/.config/herdr-app/mods/dg-session-restore` (the symlink; not `./install.sh --uninstall`, whose `uninstall_all` also unlinks `layouts/dg-workbench-layout.json`, `install.sh` l.111-112); remove the block from the layout first, or the layout stops loading.
- Data: `rm -r ~/.config/herdr-app/data/dg-session-restore`. Nothing else is written; herdr-core state and Claude files are only read.

## Open questions

- M7: Should the block ship in the public `setup/main-folders.json` and `dg-workbench-layout`, or only in your dotfiles layout with the README showing how to add it?
  - Decided by proceeding: block shipped in public setup/ and dg-workbench-layout as written in T4; the person can still revert.

## As built (deviations)

- (a) Plan-review round-2 findings left unresolved, and how they were handled:
  - Restart-pending state values are not observable (real data only has `live` and `finished`), so `next` drops `finished`/absent and keeps any other non-live state.
  - Boot id kept.
  - Polling inference kept (no loss event found in `hc`).
- (b) T1 added `canSend(info)` and `candidates(rows, snapshot, gets?)` exports beyond the plan. `savedAt` is kept when unchanged. A live terminal with no `hc get` result is kept and never lost.
- (c) T3's diff review (2 rounds) widened T3 owns to `restore.js` and `restore.test.mjs` for one fix pass: Dismiss/Resume race guard; idle re-check moved to `canSend`; null-cwd skip with warning toast; write retry once; one failed `hc get` skips that terminal. 4 Nits left: unserialised saves; Dismiss skips rows hidden 60 s after resume; no `hc send` timeout; dead `dismissed meanwhile` check.
- (d) After a successful resume the snapshot entry is kept and the row is hidden 60 s.
- (e) `[UNVERIFIED]` tags still open: custom labels surviving reboot (label alternative); `/clear` following the pid file (live step 5).
