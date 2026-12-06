# Plan: dg-session-restore hibernates idle Claude sessions (opt-in)

Status: checks pass (V1, V2, V3, V4, V5, V6, owns) on 2026-12-06; validated by checks only, NOT tested live.

## Scope
- Repo `/home/dobraga/src/herdr-mods`, branch `main` (the session creates branch `feat/session-hibernate` before the baseline; T1 and T2 start on it).
- New files: `dg-session-restore/mods/dg-session-restore/hibernate.js`, `dg-session-restore/tests/hibernate.test.mjs`.
- Touched: `dg-session-restore` (new pure `hibernate.js` + tests, wiring in `main.js`, docs) and `dg-settings` (new "Sessions" section that writes the opt-in setting).
- Changed ranges (behaviour change: yes for all): `dg-session-restore/mods/dg-session-restore/main.js:8-31` (imports, fields, 1 s focus timer), `main.js:64-114` (hibernate pass in `tick`), new methods after `main.js:182`; `dg-settings/mods/dg-settings/main.js:35-48` (SECTIONS), `main.js:122-134` (init loader list), `main.js:324` (new section code next to Inbox), `main.js:1811-1816` (load on click), `main.js:1914-1916` (render switch); docs `dg-session-restore/README.md:36-39`, `dg-session-restore/RECIPE.md:20-66,93-106` (behaviour change: no, docs), `dg-settings/RECIPE.md:3,11,16,21,26,41,48` (no, docs).
- Prerequisites: HEAD `97038e1`; `git status --porcelain` empty, so every owned path is clean (2026-12-05); tools `node`, `herdr-app`, `hc` on PATH (`which`, 2026-12-05). Open plans naming owned paths: `plan-session-restore` (pins the snapshot shape and `restore.js` exports; this plan changes neither), `plan-project-search` (pins `files-tabs.settings` in `dg-settings/main.js`; untouched here).

## Diagrams
```mermaid
stateDiagram-v2
  [*] --> Running: Claude in a kept terminal
  Running --> Hibernated: setting on, tab unfocused >= N min, idle >= N min, no shell/monitor/subagent; record entry, SIGTERM Claude
  Hibernated --> Running: its tab gets focus; idle shell -> hc send "claude --resume <id>"
  Hibernated --> [*]: terminal finished/absent, or Claude already running again (entry dropped)
  Running --> Running: any blocker (focused, busy, unseen "done", running shell, monitor, subagent)
```
```mermaid
flowchart LR
  S[dg-settings Sessions section] -->|writes| F[(data/dg-session-restore/settings.json)]
  F -->|read every 15 s tick| M[dg-session-restore main.js]
  M -->|hc ls / hc get, sessions/pid.json, ps --ppid, find subagents| B{blocker in hibernate.js}
  B -->|null| H[(data/dg-session-restore/hibernated.json)] --> K[kill -TERM claude pid]
  T[1 s timer: focused&#40;&#41;.tab] -->|matches an entry| W[hc send resumeLine]
```

## Decisions
- Opt-in: setting `{"hibernate": {"enabled": false, "idleMinutes": 30}}` in `~/.config/herdr-app/data/dg-session-restore/settings.json`, off by default; idle choices 10/20/30/60 min. (spec: Settings contract)
- dg-settings gets a new section `sessions` ("Sessions", icon `frame/settings/refresh.svg`) with a toggle and idle pills, saved like the Inbox section (raw object kept, unknown keys survive). (spec: T2 detail)
- dg-session-restore reads the settings file on every 15 s tick, as the Inbox reads its file (`dg-settings/mods/dg-settings/main.js:325`); no `shared()` key, because dg-settings is an overlay that only runs while open. (spec: Context)
- Eligibility is one pure `blocker(input)` in new `hibernate.js` returning `null` or a reason; any read error means "do not hibernate". (spec: Eligibility rules)
- Idle = Herdr row `status === "idle"` (not `done` = unseen result, not `working`) AND `~/.claude/sessions/<pid>.json` `status === "idle"` for >= N min (`statusUpdatedAt`). (spec: Context)
- Unfocused = terminal label `herdr.tab` differs from `focused().tab` and that tab was last seen focused >= N min ago (in-memory map, mod start counts as "seen"). (spec: Context)
- Never hibernate while the session has a running shell or monitor: a direct child of the Claude pid whose args contain `/shell-snapshots/snapshot-` (Bash tool, background Bash and Monitor all run that way; MCP servers do not match). (spec: Context)
- Never hibernate while a subagent is active: any `~/.claude/projects/<projectDir(cwd)>/<sessionId>/subagents/agent-*.jsonl` modified within the last N min; subagents' own shells are caught by the child rule. (spec: Context)
- Stop = `kill -TERM <claude pid>` after re-reading its sessions file (same `sessionId`, still idle); `hibernate()` holds `acting` for its whole run and re-checks focus and idle right before the kill; entry written to `hibernated.json` before the kill (undone when Claude survives it), and the address dropped from `snapshot.json` so restart auto-resume never fires for it. (spec: T1 detail)
- Wake = 1 s timer reads `focused()` (no `hc` call); for entries of that tab: idle shell -> transcript check -> `hc send` the existing `resumeLine`; Claude already running or terminal gone -> drop. Wake works even with the setting off. (spec: T1 detail)
- `restore.js` and the snapshot format stay unchanged. (spec: Context)

## Alternatives considered
- `hc send <t> /exit`: rejected, it pastes into a draft and presses enter, so a half-typed prompt would be submitted.
- `hc kill <t>`: rejected, it "ends its program" (`hc --help`), i.e. the terminal's shell, not only Claude.
- Keep hibernated entries inside `snapshot.json`: rejected, `next()` rebuilds `sessions` each tick and drops quit-in-same-shell entries (`restore.js:115`); would need `restore.js` and its tests changed.
- `shared()` key for the setting (dg-changes pattern): rejected, the writer only lives while the Settings dialog is open.
- Only the Herdr status or only the sessions file: rejected, Herdr gives "seen" (`done` vs `idle`), the file gives the idle timestamp; both are needed.

## Non-goals
- agy, Codex, Pi and herdr-chat panes; remote machines; SIGKILL fallback; a toast or card for hibernation; changing restart auto-resume (97038e1).

## Risks
- Claude's SIGTERM handling is not verified [UNVERIFIED], checked by manual step M2 (transcript intact, resume works).
- A permission prompt might report `idle` [UNVERIFIED]; manual step M4. Herdr row status is expected to be non-`idle` then.
- A half-typed prompt in an unfocused idle session is lost on hibernate [ACK]; manual step M5 records what happens.
- A background subagent silent for >= N min with no running shell would be hibernated [ACK]; manual step M3 starts one.
- `focused().tab` is assumed to equal the `herdr.tab` label [UNVERIFIED]; `hibernatePass` hibernates nothing unless one live terminal's label equals `focused().tab`; manual step M7.
- A `kill` that returns 0 while Claude keeps running is undone (entry removed, session added to an in-memory refused set, error toast).
- The terminal must stay kept (its shell survives the kill) [UNVERIFIED]; if the pane closes, the entry is pruned and the session can only be resumed by hand with `claude --resume <id>`; manual step M2.
- A session waiting on a `/loop` or ScheduleWakeup timer reports `idle` and would be hibernated, losing the timer [ACK]; manual step M7.
- `~/.claude/sessions/*.json` and `shell-snapshots` are private Claude Code formats; a change makes `blocker` fail safe (no hibernate), not unsafe.

## Task Table
| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 hibernate.js, tests, main.js wiring, session-restore docs | high | mid | Create `dg-session-restore/mods/dg-session-restore/hibernate.js`; Create `dg-session-restore/tests/hibernate.test.mjs`; Modify `dg-session-restore/mods/dg-session-restore/main.js`; Modify `dg-session-restore/README.md`; Modify `dg-session-restore/RECIPE.md` | – | 1 | V1, V2, V5 |
| T2 dg-settings Sessions section writing the hibernate setting | medium | mid | Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/RECIPE.md` | – | 1 | V3, V4, V6 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-session-hibernate.md`; Modify `docs/tasks/plan-session-hibernate.spec.md` | T1, T2 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-session-hibernate.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks
```verify
V1: node --test dg-session-restore/tests/restore.test.mjs dg-session-restore/tests/hibernate.test.mjs
V2: herdr-app check dg-session-restore/mods/dg-session-restore
V3: herdr-app check dg-settings/mods/dg-settings
V4: node --test dg-settings/tests/agent-models.test.mjs dg-settings/tests/segment-rows.test.mjs
V5: grep -q 'running shell or monitor blocks' dg-session-restore/tests/hibernate.test.mjs && grep -q 'recent subagent blocks' dg-session-restore/tests/hibernate.test.mjs && grep -q 'off by default' dg-session-restore/tests/hibernate.test.mjs
V6: grep -q 'data/dg-session-restore' dg-settings/mods/dg-settings/main.js && grep -q 'id: "sessions"' dg-settings/mods/dg-settings/main.js
```

## Rollback
`git revert` the feature commit (or delete branch `feat/session-hibernate`); delete `~/.config/herdr-app/data/dg-session-restore/{settings,hibernated}.json`. Sessions hibernated at that moment are resumed by hand with `claude --resume <id>` from `hibernated.json`.

## Open questions
Defaults apply unless the person answers at the gate.
- Should a `done` session (finished turn you have not looked at) also hibernate? Default: no, only `idle` (seen) sessions.
- Idle choices and default? Default: 10/20/30/60 min, 30.
- Toast when sessions hibernate? Default: no, silent (errors still toast).
- M11: Should sessions waiting on a `/loop` or ScheduleWakeup timer (idle, but a SIGTERM would drop the timer) also be blocked? No detection signal was found for them. Default: accept as an [ACK] risk and record the result in manual step M7.

Spec: [plan-session-hibernate.spec.md](plan-session-hibernate.spec.md)
