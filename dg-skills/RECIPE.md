# Skills

A side-panel inventory of everything an AI coding setup has configured for the folder you are working in: skills, MCP servers and installed plugins, across Claude, Antigravity, Codex and Gemini. Each row says where it comes from (project, global or plugin), you can filter by text, scope and tool, and a click opens a skill's `SKILL.md` in the file viewer. On the local machine it also maintains your global skills (state, pin, archive, restore, weekly check, doctor) through `skill_usage.py`.

dg-skills never edits files itself. Maintenance actions run `skill_usage.py`, and its tasks are synced through `herdr-tasks own`.

![Skills](preview.png)

The layout block and panel id stay `loadout` (what `dg-tabs` enables and what remembered panels use); only the name and label are "Skills".

## What you see

A rounded (10px) card filling its pane, `theme().background`, 1px `theme().border`, 13px text. Top to bottom:

1. **Header**, 42px: "Skills" (semibold) on the left; the active folder's last path segment, right-aligned, 12px `dim`; a refresh chip (`↻`, shows `…` while scanning).
2. **Filter block** (10px padding, 6px gaps): a 26px filter input (placeholder "Filter skills and MCP servers…"); a chip row `All / Project / Global / Plugin`; a second chip row `All tools` plus one chip per detected tool (Claude, Antigravity, Codex, Gemini, Shared). The tool row only appears when more than one tool is detected.
3. **Tab strip**: `Skills N`, `MCPs N`, `Plugins N`, 26px tall, active tab has a 2px `accent` underline. The MCPs count includes claude.ai connectors.
4. **Scrolling body**:
   - Skills and MCP rows: bold 12.5px name, a scope badge (11px-high pill, 10.5px text, tinted 15% of its colour: project/local `ansi2`, plugin `ansi5`, global `ansi4`; text `project`, `project (local)`, `global`, `global · builtin`, `plugin: <name>`), the tool names joined by ` · ` on the right, and a 11.5px `dim` description (skills) or `transport · target` (MCPs), truncated to one line.
   - Plugin rows: name, version badge, `N skills · M MCPs`, and `marketplace · scope`.
   - Under MCPs, a "CLAUDE.AI CONNECTORS (n)" heading with rows of a status dot (8px, colours under How it behaves), name and status text.
   - "None found", "Scanning…" or a red error line when applicable.
   - On the Skills tab, local machine only, when `~/.claude/hooks/skill_usage.py` exists (see Maintenance below): a **MAINTENANCE** card above the list and an **ARCHIVED (n)** group after it; global skill rows carry a state badge and a `N uses · last used …` line.

Rows are sorted project/local first, then global, then plugin.

## Maintenance

A card (`chrome` background, 1px `border`, 6px radius, 8px padding) at the top of the Skills body.

- **Collapsed**, one wrapping row: a `▸ MAINTENANCE` toggle, one chip per state with a non-zero count (`3 active`, `1 stale`, ...; a click filters the skills list through `passesFilter`, a second click clears it), `last weekly check: <age>` (newest `check` line of the log, `never` without one), `auto-archive on|off`, and an 8px doctor dot with its text (`all ok`, `N warnings`, `N failing`, `doctor: no data`): `ansi2`, `ansi3`, `ansi1`, `dim`.
- **Expanded** (`▾`): a DOCTOR list (status dot, check id, detail, and `fix: ...` under each warn or fail); an ACTIONS row with `Auto-archive: on|off`, `Propose consolidation` and `Refresh`, and a one-line explanation; RECENT ACTIVITY with the last 10 log lines, newest first. A transient message (8 s) shows under the header after each action; `Maintenance data unavailable: <reason>` shows when `report` or its JSON fails.
- **Skill rows.** A row gets an entry when it is global and its folder is `<skills_dir>/<name>` (directly, through `~/.claude/skills` or `~/.gemini/skills`, or a per-skill symlink into it): a state badge (`active` `ansi2`, `stale` `ansi3`, `archive` `ansi1`, `pinned` `ansi4`, `scheduled` `ansi5`, tinted like the scope badge) next to the scope badge, and a dim `N uses · last used 3d ago` / `never used` line.
- **ⓘ details** add `Pin`/`Unpin` and `Archive`. Archive is two-step: the first click arms it (`Archive` becomes a red `Confirm archive` and a note, disarmed after 5 s), the second runs `prune --apply <name> --reason dg-skills`. It is disabled with the reason beside it: "unpin first" (pinned) or "used by a scheduled task" (scheduled).
- **ARCHIVED (n)**: a collapsible group (open by default) at the end of the list, one row per `trash` entry (name, `archived <age>`, `Restore`), newest first. Hidden while a state filter is on, filtered by the text box.

## How it behaves

- On open, and every 30 s, it rescans the active folder; it also rescans when the focused pane, space or machine changes. The refresh chip forces a rescan.
- Folder: the focused pane's `cwd`, else the focus `cwd`, else the first pane's `cwd` in the active space, else the space folder. Works on remote machines (`on`).
- Filter text matches name, description, target and label (case-insensitive). Scope chip `Project` also includes "local" (per-project entries in `~/.claude.json`). Tool chips filter by which tool owns the entry.
- Skill row click: opens its `SKILL.md` in a dg-file-view tab (Markdown preview). Reuses a tab already showing the file, else the preview slot, else makes a new tab. The small `ⓘ` toggles details instead: all paths, symlink targets (`→ target`), `Copy path` (button reads "Copied" for 1.2 s) and `Open`.
- MCP row click: expands to show env and header key names (values never shown, "values hidden"), config file paths, `Copy path`, `Open`.
- Plugin row click expands: install path, `Show skills` / `Show MCPs` (fills the filter with the plugin name, sets scope Plugin, switches tab), `Copy path`.
- Connectors dot: connected `ansi2`, needs sign-in `ansi3` (falls back to `muted`), failed `ansi1`. Rows needing sign-in are collapsed under a "Needs sign-in (n)" toggle (opened automatically while filtering). Status is cached 5 minutes per machine and fetched after the file scan, so tabs never wait on it.
- Maintenance data (`refreshMaint`): `test -f ~/.claude/hooks/skill_usage.py`, then `report --json` and `doctor --json` in parallel and `readTextFile(<skills_dir>/.maintenance.log)`. It runs on init, every 30 s, on the section's `Refresh`, on a `loadout.tab` request and after every action. A request while one is running reruns once afterwards; nothing blocks the UI (`cx.spawn`). Not run on a remote space (`on`), where the section and badges are hidden and any state filter is cleared.
- Actions (`act`): one at a time (the buttons ignore clicks while one runs). Each runs `skill_usage.py <cmd> ... --json`, shows the outcome as the transient message (failures print `{"error": ...}` with exit 1, or come back in `skipped[].why`), then refreshes the maintenance data and rescans the skills. `Propose consolidation` runs `herdr-tasks run dg-skills.consolidate`.
- `shared("loadout.tab") = {tab: "skills", section: "maintenance", seq}` (written by dg-inbox on a click): a new `seq` switches to the Skills tab, expands MAINTENANCE and scrolls to it (`ScrollHandle.scroll_to_item`) and refreshes. On init, a request younger than 15 s (the Inbox clicked before this view existed) is honoured; an older one is ignored.
- Redaction: MCP args like `--token=x` show as `--token=•••`; known secret-looking values (`sk-`, `ghp_`, `github_pat_`, `xox*-`, `AIza`, `ya29.`, `eyJ`) become `•••`; URL userinfo and query strings are hidden.

## Built from

Files in `mods/dg-skills/`:

- `mod.json`: `{"place": "none", "title": "Skills"}`. It is a panel body mounted by another mod, not placed by itself. No `props` roles are read.
- `main.js`: the `Skills` view (default export, extends `View`). Imports `gpui-kit` (`View`, `div`), `gpui-base` (`v_flex`, `h_flex`, `Input`, `InputState`, `ScrollHandle`), `herdr`, `scan.js` and `usage.js`.
- `scan.js`: pure helpers plus the shell script: `TOOLS`, `buildSpecs`, `SCAN_SCRIPT`, `flattenSpecs`, `parseRecords`, `parseFrontmatter`, `describeServer`, `parseCodexToml` (minimal TOML for `[mcp_servers.NAME]`), `buildInventory`, `buildPlugins`, `parseMcpList`, `pluginSpecs`.
- `usage.js`: pure logic for the Maintenance UI, no I/O and never throws: `parseReport`, `parseDoctor`, `parsePrune`, `parseLog`, `matchSkill`, `badge`, `actions`, `archiveClick`, `doctorView`, `stateCounts`, `passesFilter`, `archivedRows`, `maintenanceView`, `lastLines`, `ageLabel`, `lastCheck`. Tested in `tests/usage.test.mjs`.
- `tasks.json`: the tasks this mod owns, `{"folder": "@*", "tasks": [...]}`: `dg-skills.weekly` (command `~/.claude/hooks/skill_usage.py prune --auto`, cron `0 9 * * 1`, `catchUpMinutes` 1440) and `dg-skills.consolidate` (a read-only claude prompt task, `workspace: root`, no schedule, run only from the button or from Tasks).
- `loadout.svg`: 24x24 stroke icon of three stacked layers (used as the panel button icon by `dg-tabs`).

`herdr` functions used: `spaces`, `panes`, `focused`, `exec`, `theme`, `run`, `shared`, `setShared`, `home`, `appHome`, `readTextFile`, `checking`. Commands via `run`: `tab.select {id}`, `tab.rename {id,name}`, `tab.new {name, space, mod: "dg-file-view", props}`. Timers: `cx.timer.every(30000)`, `cx.timer.after(1200 / 5000 / 8000)`; `cx.write_to_clipboard`.

Programs run through `exec` (optionally `on` a remote machine):

- `sh -c <SCAN_SCRIPT>`: loops over (kind, tool, scope, label, path) groups; prints NUL-separated records. Reads `ls`-style listings of skill folders, `head -n 30` of each `SKILL.md`, `readlink` of each skill folder, and `head -c 400000` of config files.
- `sh -c 'command -v claude/agy/codex/gemini'`: tool chips are offered only for executables that exist (`Shared` is always allowed).
- `sh -c 'command -v claude && timeout 45 claude mcp list'`: the claude.ai connector list. Only when the Claude CLI is present.
- `test -f <file>`: whether `~/.claude/hooks/skill_usage.py` (and, on init, the installed `tasks.json`) exists.
- `~/.claude/hooks/skill_usage.py` (local machine only): `report --json` and `doctor --json` on every maintenance refresh; on a click, `prune --apply <name> --reason dg-skills --json`, `restore <id> --json`, `pin|unpin <name> --json`, `config auto_archive on|off --json`. It is the only writer: it moves skills to `.trash`, edits `.pinned` and `.maintenance.json`, and appends `.maintenance.log`.
- `herdr-tasks` (found on PATH, else `~/.local/bin/herdr-tasks`, like dg-tasks and dg-inbox): `own dg-skills <appHome>/mods/dg-skills/tasks.json` once on init (idempotent; fail-open; skipped in `herdr-app check`) so a `git pull` updates the tasks on the next start, and `run dg-skills.consolidate` on the button.

Paths scanned (`~` expanded by the shell; `<cwd>` is the active folder):

- Skills: `<cwd>/.claude/skills`, `~/.claude/skills`, `~/.gemini/skills`, `~/.gemini/antigravity-cli/builtin/skills` (label `builtin`), `<cwd>/.codex/skills`, `~/.codex/skills`, `<cwd>/.gemini/skills`, `<cwd>/.agents/skills`, `~/.agents/skills`. A skill is a subfolder containing `SKILL.md`; name and description come from its YAML frontmatter (folded `>`/`|` blocks supported).
- MCP JSON (`mcpServers` key): `<cwd>/.mcp.json`, `<cwd>/.claude/settings.json`, `<cwd>/.claude/settings.local.json`, `~/.claude/settings.json`, `~/.gemini/config/mcp_config.json`, `<cwd>/.gemini/settings.json`, `~/.gemini/settings.json`.
- `~/.claude.json`: global `mcpServers` plus `projects[<cwd>].mcpServers` (scope "local").
- `~/.codex/config.toml`: `[mcp_servers.*]` tables.
- `~/.claude/plugins/installed_plugins.json`, then per installed plugin (project-scoped installs only when `projectPath` equals the folder) `<installPath>/skills` and `<installPath>/.mcp.json`.

Dedupe: skills by scope+label+name, MCPs by scope+name, merging tools and paths.

Shared state and sibling mods:

- Reads `shared("loadout.tab")` (see How it behaves). Needs `mods/dg-inbox` only if you want its click to land here.
- Reads and writes `shared("file-view.slots")` (the same slot map the `dg-files` and `dg-file-view` mods use) and opens tabs with `mod: "dg-file-view"` and props `{slotId, spaceId, tabId: null, kind: "file", path, root, on, name, preview: true, updatedAt, beforeTabs}`. Needs `mods/dg-file-view` (and ideally `dg-files`) present; without them skill/Open clicks create a tab for a missing mod.
- Provides: the `dg-skills` panel. `dg-tabs` lists it as a panel button (`panelButton("loadout", "Skills", "mods/dg-skills/loadout.svg")`) when `dg-skills` is in its enabled panels.

Art: one SVG icon, no images, no network assets.

## Watch out

- **Runs programs.** Every scan spawns `sh` (and the `claude` CLI for connectors) via `exec`, every 30 s while the pane is mounted, plus on every focus/space change.
- **Tasks owned.** `dg-skills.weekly` and `dg-skills.consolidate` live in the shared Tasks store (`~/.config/herdr-app/data/tasks/tasks.json`), written by `herdr-tasks own`, not by this mod: managed fields (name, kind, command, prompt, agent, permission, workspace) are overwritten on each sync, while your `schedule`, `paused` and `catchUpMinutes` are kept. `./install.sh --uninstall dg-skills` removes them.
- **Reads outside its own folder.** It reads the home-directory config of several tools (see list above), including `~/.claude.json`, which can be large (capped at 400000 bytes per file) and holds MCP env/header key names. Secret values are redacted in the UI and never leave the module, but the files are read.
- **Network: indirectly.** The mod itself makes no requests, but `claude mcp list` contacts each configured claude.ai connector and MCP server to check health. It takes ~16 s and has a 45 s timeout, so it runs after the scan and is cached 5 minutes per machine (forced on the refresh chip).
- **Non-Herdr programs:** `sh`, `head`, `readlink`, `timeout`; optional `claude`, `agy`, `codex`, `gemini` CLIs. None are required: absent tools just produce no chips and no connectors.
- A skills folder alone does not enable a tool chip: the executable must be on PATH. `Shared` (`.agents/skills`) is shown regardless.
- dg-skills never edits files itself: it cannot edit, enable or disable skills or servers. Maintenance actions run `skill_usage.py`, whose changes are to `.pinned`, `.maintenance.json`, `.maintenance.log` and the move to or from `.trash`; its tasks are synced through `herdr-tasks own`.
- Archive moves a skill out of `<skills_dir>`, so every tool that reads it loses the skill at once; `Restore` undoes it. A pinned skill, or one named by a scheduled task, is refused by the engine as well, not only by the disabled button.
- Without `skill_usage.py`, or on a remote machine, there is no Maintenance, badge, action or ARCHIVED group.
- The Codex TOML parser is minimal: only `command`, `url`, `args` (quoted strings), and key names under `.env` / `.headers` / `.http_headers`.
- `claude mcp list` output is parsed by a regex for lines starting `claude.ai <name>: <url> - <status>`; other CLI output formats show no connectors.
- No folder (empty space) shows "No folder in active space".
- `place: "none"`: it needs a host (panel stack) to show up, for example `dg-tabs`.

## Done when

- `herdr-app check mods/dg-skills` passes, and `bun test dg-skills/tests` is green.
- Mounted in a pane, the header shows "Skills" and the active folder's name, and the Skills tab lists skills from `~/.claude/skills` with a `global` badge.
- A skill in `<cwd>/.claude/skills` shows a `project` badge and sorts above global ones.
- Typing in the filter narrows rows by name or description; `Project`/`Global`/`Plugin` chips narrow by scope.
- Clicking a skill row opens its `SKILL.md` in a dg-file-view tab; clicking it again reuses that tab.
- Expanding an MCP row shows env/header key names but no values; a `--token=...` arg renders as `--token=•••`.
- The Plugins tab lists entries from `installed_plugins.json` with skill and MCP counts, and `Show skills` filters to that plugin.
- With the `claude` CLI present, the MCPs tab shows the claude.ai connectors section within about 20 s; without it, no such section is populated and no error appears for the files scan.
- The tool-chip row is hidden when only one tool is detected.
- With `skill_usage.py` present, the MAINTENANCE line shows state counts that match `skill_usage.py report`, the last weekly check and the doctor dot; clicking a count filters the list.
- Pin makes the badge `pinned` and disables Archive ("unpin first"); a skill used by a scheduled task shows `scheduled` and Archive says "used by a scheduled task".
- Archive needs two clicks and moves the skill to ARCHIVED (`<skills_dir>/.trash/<ts>/<name>`); Restore brings it back.
- The auto-archive toggle flips `config auto_archive`; `Propose consolidation` starts a run you can see in Inbox > Tasks and changes no skill.
- An Inbox click on a skills row opens Skills with MAINTENANCE expanded and in view.
- `herdr-tasks ls` lists `dg-skills.weekly` and `dg-skills.consolidate` after the mod has started once.
- The mod writes no file itself (only `shared("file-view.slots")` and tabs change); every change in `~/.claude/skills` goes through `skill_usage.py`.
