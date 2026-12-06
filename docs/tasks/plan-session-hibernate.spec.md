# Spec: dg-session-restore hibernates idle Claude sessions (opt-in)

Plan: [plan-session-hibernate.md](plan-session-hibernate.md)

Terms: Herdr = the desktop app whose mods live in this repo; mod = a Herdr plugin `<mod>/mods/<mod>/{main.js,mod.json}`; dg-session-restore = this repo's mod that records terminal -> Claude session and auto-resumes after a restart; dg-settings = this repo's Settings dialog mod; `hc` = Herdr core CLI (`hc ls`, `hc get`, `hc send`); kept terminal = a core terminal that survives program loss and gets a shell back; `herdr.tab` / `herdr.space` = core terminal labels naming its tab and space; `focused()` = herdr API returning the current `{space, tab, ...}`; sessions file = `~/.claude/sessions/<pid>.json` written by Claude Code; shell snapshot = `~/.claude/shell-snapshots/snapshot-*.sh`, sourced by every shell Claude's Bash and Monitor tools start; hibernate = stop an idle Claude program in its kept terminal and resume it later; `appHome()` = `~/.config/herdr-app`; `verify_plan.py` = the plan-tasks closing script; `herdr-app` = the Herdr CLI on PATH, `herdr-app check <mod dir>` validates a mod and exits 0 when clean; `RECIPE.md` = a mod's design note next to its README.md (sections What you see / How it behaves / Built from / Watch out / Done when); `gpui-kit` = the mod UI library (types and imports, UI code only); `canSend(info)` = `restore.js:44`, true only when `info.state === "live"` and the foreground pid equals the shell pid (an idle shell); `dropEntries(addrs)` = the existing method at `main.js:122` that removes addresses from `snapshot.json` only (it never touches `hibernated.json`).

## Context
Evidence gathered 2026-12-05 on this machine (Claude Code 2.1.337).

- Current tick: every 15 s plus 2 s after start (`dg-session-restore/mods/dg-session-restore/main.js:11,29-30`); reads `hc ls --all --json` (`main.js:69`), `hc get <a> --json` (`main.js:80`) and the sessions file of the foreground pid (`main.js:90`); `next()` builds the snapshot (`main.js:99`); then auto-resumes lost sessions without prompting (`main.js:109-113`, commit 97038e1).
- `next()` drops an entry when Claude was quit in the same boot and shell (`restore.js:113-115`), so a hibernated session would vanish from `snapshot.json` on the next tick. Hence a separate `hibernated.json`.
- Reusable pure helpers in `restore.js`: `parseSession` (l.7), `isClaude` (l.19), `projectDir` (l.28), `resumeLine` (l.38), `canSend` (l.44). Tests import them from `../mods/dg-session-restore/restore.js` with `node:test` and `node:assert/strict` (`dg-session-restore/tests/restore.test.mjs:1-3`).
- Herdr row status: `hc ls --json` rows carry `status` = `idle` | `done` | `working` (seen live: t17b `idle`, t170 `done`, t1bd `working`, `hc ls --json`, 2026-12-05); `done` = finished turn not yet seen. `hc get t17b --json` gives `pid` 4810 (shell), `foreground.pid` 7459 `claude`, labels `herdr.space`, `herdr.tab` (`tb7c6...`), `where`.
- Sessions file fields (read `~/.claude/sessions/7436.json`, `550686.json`): `pid, sessionId, cwd, status ("idle"|"busy"), statusUpdatedAt (ms), updatedAt, ...`.
- Running shells and monitors: `ps --ppid 550686 -o pid,args` (2026-12-05) showed MCP servers (`bun run .../revu/src/cli.ts mcp`, `node -e ...`) plus one `/usr/bin/zsh -c source /home/dobraga/.claude/shell-snapshots/snapshot-zsh-...sh ...` per running Bash command, background Bash (pid 635439, parent of `sleep 10`) and Monitor (pid 652397, parent of `sleep 25`, started with the Monitor tool for this probe). So the pattern `/shell-snapshots/snapshot-` matches Bash, background Bash and Monitor, and never the MCP servers.
- Subagents run in-process (no own pid); their transcripts are `~/.claude/projects/<projectDir(cwd)>/<sessionId>/subagents/agent-<id>.jsonl` (+ `.meta.json`), appended while they work (mtimes 23:33:xx while explorers ran, `ls -la`, 2026-12-05). Their Bash/Monitor children are children of the same Claude pid, so the child rule covers them too.
- Focus: `focused()` returns `{space, tab, pane, terminal, ...}` and is live (`~/.config/herdr-app/herdr.d.ts:290-302`); there is no focus event, mods poll (dg-tabs reads `spaces()`/`tab.active`, `dg-tabs/mods/dg-tabs/main.js:161-183`).
- dg-settings: SECTIONS list `dg-settings/mods/dg-settings/main.js:35-48`; Inbox settings keep a raw object and write `data/inbox/settings.json` debounced 400 ms (`main.js:325-389`); `row(t,title,about,control)` `main.js:708`, `toggle(t,id,on,onClick)` `main.js:771`; Inbox-style pills helper inside `inboxTab` (`main.js:427,465-469`); section click loaders `main.js:1811-1816`; render switch `main.js:1896-1918`. Files settings use `setShared` (`main.js:548-555`) but that writer only runs while the dialog is open.
- `hc --help`: `kill <t> end its program`; `send <t> <text> paste text and press enter`; `draft_wait` holds sends while a draft is typed.
- `exec(command, args, {timeout})` (`herdr.d.ts:14`); `/usr/bin/kill`, `/usr/bin/ps` exist (`ls`, 2026-12-05).
- Consultants: none asked (strong planner, per planner.md "May ask"). explorer-4 (idle/stop question) did not reply; its facts were confirmed directly by the commands above.

## Settings contract
File `~/.config/herdr-app/data/dg-session-restore/settings.json` (written by dg-settings, read by dg-session-restore):
```json
{ "hibernate": { "enabled": false, "idleMinutes": 30 } }
```
- Missing file, bad JSON, `enabled` not `true` -> off. `idleMinutes` not in `[10, 20, 30, 60]` -> 30.
- Other top-level keys are preserved by dg-settings on save.

## Hibernated file
`~/.config/herdr-app/data/dg-session-restore/hibernated.json`: `{version: 1, entries: {<address>: {sessionId, cwd, where, space, tab, at}}}`. Written with the same `mkdir -p` + `writeTextFile(file, text, onDisk)` + one retry pattern as `save()` (`main.js:49-61`).

## Eligibility rules
`blocker(input)` in `hibernate.js` returns the first matching reason, else `null`. `input = {settings, row, info, session, focusedTab, lastFocusedAt, now, children, subagentRecent}`; `idleMs = settings.idleMinutes * 60000`.
1. `settings.enabled !== true` -> `"off"`
2. `!isClaude(info)` or `info.foreground.pid === info.pid` -> `"not-claude"`
3. no `info.labels["herdr.tab"]` or no `info.labels["herdr.space"]` -> `"no-tab"`
4. `focusedTab` null/undefined or `herdr.tab === focusedTab` -> `"focused"`
5. `now - lastFocusedAt < idleMs` -> `"recently-focused"`
6. `row.status !== "idle"` -> `"not-idle"` (covers `working`, `done`, anything new)
7. `!session` or `!session.cwd` or `session.status !== "idle"` or `session.pid !== info.foreground.pid` or `!(now - session.statusUpdatedAt >= idleMs)` -> `"busy"`
8. `children === null` (ps failed) or `childBlocks(children)` -> `"running-shell"`
9. `subagentRecent !== false` (true or unknown) -> `"subagent"`

Other exports: `parseSettings(text)` -> `{enabled, idleMinutes}`; `parseActivity(text)` -> `{pid, sessionId, status, statusUpdatedAt}` or `null`; `childBlocks(psText)` -> true when any line contains `/shell-snapshots/snapshot-`; `parseHibernated(text)` -> `{version:1, entries}` (empty on any error); `wakeTargets(hib, tab)` -> addresses whose entry `tab` equals `tab`. No herdr / gpui-kit imports (may import from `./restore.js`).

## Task detail
### T1 hibernate.js, tests, main.js wiring, session-restore docs
1. Create `hibernate.js` per Eligibility rules.
2. `main.js` init (l.14-31): import `focused` from `herdr` and `blocker, parseSettings, parseActivity, parseHibernated, wakeTargets` from `./hibernate.js`; fields `this.settings = {enabled:false, idleMinutes:30}`, `this.hib = {version:1, entries:{}}`, `this.hibOnDisk = null`, `this.seenAt = new Map()` (tab -> ms), `this.startedAt = Date.now()`; `load()` also reads `hibernated.json`; add `cx.timer.every(1000, (c) => void this.watchFocus(c))` (after the `checking()` return).
3. `watchFocus(cx)`: `f = focused()`; if `f?.tab`, `seenAt.set(f.tab, Date.now())`; if `!this.acting` and `wakeTargets(this.hib, f.tab).length`, call `wake(f.tab, cx)`. No `hc` call otherwise.
4. `tick` (l.64-114): read `settings.json` with `parseSettings` each tick; `tick` also keeps `acts[addr] = parseActivity(text)` next to `sessions[addr]` (cwd always comes from `parseSession`, never from `parseActivity`). After `next()` and `save()`, still inside the `try` (so `busy` stays held and two passes never overlap) and only when `rows` is non-empty (an early tick before terminals return must not prune), prune `hib.entries` whose address is absent or `finished` in `rows`; if settings are on and `!this.acting`, `await this.hibernatePass(rows, gets, sessions, acts, cx)` there, before the `finally`.
5. `hibernatePass(rows, gets, sessions, acts, cx)`: first `focusedTab = focused()?.tab`; skip the whole pass unless some live address in `gets` has `labels["herdr.tab"] === focusedTab` (proves the focus id and the label are the same id; otherwise nothing is hibernated); skip sessionIds in `this.refused`. For each live address in `gets` with a Claude foreground: build input with `children: []`, `subagentRecent: false` first (cheap pre-check); only if that returns `null`, run `exec("ps", ["--ppid", String(fgPid), "-o", "args="])` (code != 0 -> `children = null`) and `exec("sh", ["-c", 'test -f "$1/$3.jsonl" || exit 3; test -d "$1/$3/subagents" || exit 0; find "$1/$3/subagents" -maxdepth 1 -name "agent-*.jsonl" -mmin "-$2" -print -quit', "sh", projectDirPath, String(idleMinutes), sessionId])` with `projectDirPath = ${home()}/.claude/projects/${projectDir(cwd)}` (code != 0, including 3 = transcript not found, -> unknown, which blocks; code 0 with empty stdout -> false, since a session with no `subagents` directory never ran a subagent; stdout non-empty -> true), then call `blocker` again. `lastFocusedAt = seenAt.get(tab) ?? startedAt`.
6. `hibernate(addr, info, session, cx)` sets `this.acting = true` for its whole run (released in `finally`; `watchFocus` skips while `acting`): re-read the sessions file; abort unless same `sessionId` and `status === "idle"`; abort when `focused()?.tab` equals the terminal's `herdr.tab`; write the entry (with `at = Date.now()`) to `hibernated.json`; `exec("kill", ["-TERM", String(fgPid)])`; then `dropEntries([addr])`; wait 3 s and `hc get` again: when `isClaude(info)` is still true (kill returned 0 but Claude ignored SIGTERM), remove the entry, add the `sessionId` to `this.refused` (in-memory `Set`, never retried this boot) and notify `{level:"error", title:"Claude did not exit in <where>"}`. Any other failure -> `notify({level:"error", title:"Could not hibernate <where>"})` and remove the entry.
7. `wake(tab, cx)` (sets `acting`): per target: `hc get`; not live -> drop; `isClaude(info)` -> keep when `Date.now() - entry.at < 15000` (Claude is still exiting), else drop (already running); `!canSend(info)` -> keep, retry on next focus; transcript `test -s ${home()}/.claude/projects/${projectDir(cwd)}/${sessionId}.jsonl` fails (or the entry has no `cwd`) -> warning toast `Nothing to resume in <where>` and drop; else `hc send addr resumeLine(entry)` and drop; send failure -> error toast, keep. Runs whatever the setting says.
8. Docs: README "How it behaves" gets a "Hibernate (optional)" paragraph and fixes the stale line 39 ("Nothing is resumed on its own, and there are no settings") to describe auto-resume and the Sessions setting; RECIPE "How it behaves" (rules, files, 1 s focus timer), "Built from" (`hibernate.js` exports, `ps`/`kill`/`find`, `focused`), "Watch out" (private formats, SIGTERM), "Done when" (live steps M1-M5); drop RECIPE l.51 "No auto-resume ... no settings". Keep the existing `bun test` wording and add `hibernate.test.mjs` to it (both runners run the `node:test` files).

### T2 dg-settings Sessions section
1. SECTIONS (`main.js:35-48`): insert `{ id: "sessions", title: "Sessions", icon: "frame/settings/refresh.svg" }` after `inbox`.
2. Near the Inbox code (`main.js:324`): `sessionsSettingsFile()` = `${appHome()}/data/dg-session-restore/settings.json`; `loadSessionsSettings()` keeps the raw object (`{}` on error); `updateSessions(mutate, cx)` mirrors `updateInbox` (`main.js:371-389`): deep copy, mutate, debounced 400 ms write after `fs.mkdir(.., {recursive:true})`, error toast `Failed to save Sessions settings`.
3. `sessionsTab(t)`: heading "Sessions"; row "Hibernate idle sessions" ("Stops an idle Claude session whose tab you have not looked at for a while and resumes it when you return to the tab. Sessions with a running command, monitor or subagent, or a result you have not seen, are never stopped.") with `this.toggle(t, "st-sess-hib", on, ...)` where `on = raw.hibernate?.enabled === true`; row "Idle for" with pills 10/20/30/60 min (ids `st-sess-idle-<n>`, default 30), dimmed (`opacity(0.55)`) when off.
4. Click loader (`main.js:1811-1816`) and render switch (`main.js:1914-1916`) gain the `sessions` case. Opening on `props().section === "sessions"` also loads it (the init loader list, `main.js:122-134`).
5. RECIPE: add Sessions to the section lists (l.3, 11, 21), describe it in l.16 (toggle, idle pills, 400 ms debounce), the file in l.26 and in the files list (l.41), and name `dg-session-restore` as the reader in the sibling-mods list (l.48).

## Tests
- T1 `dg-session-restore/tests/hibernate.test.mjs` (`node:test`), test names exactly:
  - `off by default` (`parseSettings(null)`, bad JSON, `{}` -> enabled false, 30; `idleMinutes: 7` -> 30)
  - `eligible idle unfocused session` (all clear, children are MCP lines -> `null`)
  - `focused tab blocks` / `recently focused blocks`
  - `working or unseen done blocks` (row status `working`, `done`)
  - `busy or recently idle session blocks` (session `busy`; `statusUpdatedAt` 5 min ago with 30; pid mismatch)
  - `running shell or monitor blocks` (children text with `/usr/bin/zsh -c source /home/u/.claude/shell-snapshots/snapshot-zsh-1-x.sh ...`; also `children: null`)
  - `recent subagent blocks` (`subagentRecent: true` and `undefined`)
  - `no tab label blocks`, `not claude blocks`
  - `parseActivity and parseHibernated tolerate junk`, `wakeTargets matches tab`
  - Existing `restore.test.mjs` still passes (V1).
- T2: n/a for new unit tests (UI rows only, no pure helper added); runs existing dg-settings tests (V4) and `herdr-app check` (V3).

## Manual steps (live, for the person)
- M1: Settings -> Sessions: toggle on, pick 10 min; `cat ~/.config/herdr-app/data/dg-session-restore/settings.json` shows `{"hibernate":{"enabled":true,"idleMinutes":10}}`.
- M2: leave an idle Claude tab unfocused > 10 min (look at its result first): its pane shows a shell, `hibernated.json` has the entry; focus the tab: `claude --resume <id>` runs and the old conversation shows.
- M3: in another Claude tab start a long Bash (`sleep 1200`), a Monitor, and a background subagent; switch away > 10 min: none is hibernated.
- M4: leave a Claude tab on a permission prompt > 10 min: not hibernated (record `hc ls --json` status).
- M5: type a draft in an idle Claude tab, switch away > 10 min: note whether the draft survives resume.
- M6: toggle off: nothing new hibernates; already hibernated tabs still wake on focus.
- M7: record `focused().tab` and the focused terminal's `herdr.tab` label from `hc get <addr> --json` (they must be equal, otherwise `hibernatePass` hibernates nothing); also start a `/loop` or ScheduleWakeup timer in a Claude tab, switch away > 10 min and note whether it is hibernated.

## Todo
- [x] T1 hibernate.js rules and tests [V1, V5]
- [x] T1 main.js loads in Herdr [V2]
- [x] T2 Sessions section writes the setting and loads [V3, V4, V6]
- [ ] M1-M2 live: setting saved, hibernate and wake on focus
- [ ] M3 live: shells, monitors, subagents block hibernation
- [ ] M4-M7 live: permission prompt, draft, toggle off, focus id, timers

## As built
Planner: strong/high, 116937 tokens, explorers 5, follow-ups 0, consult 0, plan-review 2/10/10 (round 2 left 3 wording Majors, resolved in T1's brief, see below).

- Round-2 wording fixes given to T1 instead of editing the plan: wake keeps a running-Claude entry for 15 s after `entry.at` (plan l.18/l.40 are stale); prune drops on an absent address or `state !== "live"` (no `finished` field); `blocker`'s `session` = `{...parseSession, ...parseActivity}`.
- T1 deviations: `ps --ppid` exit 1 with empty output means "no children" (every other failure still blocks); 5 s `wakeRetryAt` throttle after a kept wake; `pruneHib`/`hibernatePass` skip while `acting`; `sessions`/`acts` keyed by `String(foreground.pid)`; the 3 s wait uses `exec("sleep", ["3"])`; a persistent `hc send` failure repeats the error toast every 5 s.
- T2 deviations: the "Idle for" row is wrapped in a dimming `div`; the Sessions section shows the settings-file path and an error line like Inbox.
- Validated by build/tests only, NOT tested live: M1-M7 are left to the person.

## Baseline
```text
97038e1e13808073f64e6a1a5b0bc13ae96135b4
?? docs/tasks/plan-machine-selector.md
?? docs/tasks/plan-machine-selector.spec.md
?? docs/tasks/plan-session-hibernate.md
?? docs/tasks/plan-session-hibernate.spec.md
```
