# Plan: native Claude Code sub-agents in dg-agents

Repo `herdr-mods`, branch `main` (new branch `feat/agents-native-subagents` at implementation). Scope: `dg-agents/mods/dg-agents/main.js`, `dg-agents/README.md`, one new hook script, install docs.

## Problem
`dg-agents` draws a tree only for terminals Herdr knows with `parent` (started via `hc run --bg`). Native sub-agents (Claude Code `Agent` tool) live inside the Claude process, so `terminals()` never returns them (`main.js:175`). Result: the parent row shows no children.

## Decision
Use Claude Code `SubagentStart` / `SubagentStop` hooks to write one small JSON per sub-agent; the mod reads them and injects synthetic rows into `tree()`. No file watcher, no Python daemon (see discussion: exec is request/response, adds a dependency, hurts Windows portability).

## Design
1. **Hook script** `dg-agents/hooks/subagent-state.js` (portable: a Node or POSIX sh one-liner; decide in T1). Reads hook JSON on stdin (`session_id`, `agent_id`, `agent_type`, hook event, cwd) and writes `<state-dir>/<terminal>/<agent_id>.json` = `{agentId, type, description, status: "working"|"done", startedAt, endedAt}`; Stop sets `done`. `<state-dir>` = `~/.claude/herdr-subagents`.
2. **Mapping to a terminal**: `~/.claude/sessions/<pid>.json` holds `pid, sessionId, cwd`. Preferred: match the terminal's pid if `terminals()` exposes it (T0 verifies). Fallback: match by `cwd`, newest session.
3. **Mod**: poll (2-3 s, only while the list is visible) the state dir via `readTextFile`/`exec`; build synthetic entries `{address: "native:<agentId>", parent: <terminal address>, state: "live", status, name: description || type}` merged into `all` before `tree()`. Rows without a pane: click focuses the parent. Drop `done` entries after ~60 s.
4. **Install**: `install.sh` / README document adding the hook to `~/.claude/settings.json` (not auto-edited).

## Open questions (resolve in T0)
- Does a Herdr terminal record expose `pid`? (`terminals()` is `Record<string, any>`; inspect live.)
- Do `SubagentStart`/`Stop` hooks fire for `requestShape: "background"` agents and carry `agent_id`/`description`? (The transcripts show `SubagentStop` hook runs, so Stop yes; check Start payload.)
- Remote machines: `on:` option for `readTextFile`; out of scope for v1 unless trivial.

## Tasks
| # | Task | Effort | Model | Files | Group |
|---|------|--------|-------|-------|-------|
| T0 | Spike: dump a terminal record and hook payloads live; answer open questions | low | sonnet | none (scratchpad) | A |
| T1 | Hook script + state-file format | low | sonnet | `dg-agents/hooks/*` | B |
| T2 | Mod: poll, map to terminal, synthetic rows, cleanup | medium | sonnet | `dg-agents/mods/dg-agents/main.js` | B (after T1 format fixed) |
| T3 | README + install instructions | low | haiku | `dg-agents/README.md`, `install.sh` | C |
| T4 | Verify live and report | low | main | none | D |

## Verification
Validated by build/tests only unless T4 runs live. Live steps: install the hook, start Claude in a Herdr pane, spawn a background `Agent`, confirm the row appears under the parent with a spinner, turns done on stop, disappears after ~60 s; confirm `hc run --bg` children still render.

## Todo
- [x] T0 spike (terminal env has HC_TERMINAL_ID: no pid mapping needed)
- [x] T1 hook script
- [x] T2 mod changes
- [x] T3 docs
- [x] T4 live check (user confirmed the peek works)

## Follow-up (approved): see what a native agent is doing
- [x] Hook records `file` per record (sub-agent transcript jsonl, or the shell's task output file).
- [x] Mod reads the description from `<agent>.meta.json` once it exists (not available at Start).
- [x] Click on a native row opens a `dialog` overlay of `dg-agents` itself (not the shipped `agents` mod, which would draw the plain list) with flat props with the newest activity first (task, text, tool calls, results; shells: last output lines), refreshed every 1.5 s. Reads the whole jsonl via `readTextFile` while open; large transcripts (MBs) are the known cost.
- [x] Live check by the user.

### Revision: peek instead of a custom window
The overlay was replaced by `terminal.peek` on a helper terminal: the mod runs `hc run --bg --no-parent --no-notify --rm --name view-<id> -- node hooks/subagent-state.js view <file> <agent|shell> <record>` (script path from `~/.claude/herdr-subagents/script.path`, written by the hook) and peeks it. The viewer follows the jsonl (or the shell's output file) and stays open 10 min after the record is `done`, then exits. Gains scrolling, copy and keep-as-tab for free.

### Markdown viewer (done, verified live)
The viewer renders agent text as Markdown with ANSI (headings, code, bold, quotes), keeps line breaks, and shows the `SubagentHandback` report (how background agents answer) as text. All items of this plan are done and verified by the user; archive it when PR #10 merges.
