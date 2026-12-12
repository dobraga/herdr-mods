# Skills

An inventory opened as a page tab of everything an AI coding setup has configured for the folder you are working in: skills, MCP servers and installed plugins, across Claude, Antigravity, Codex and Gemini. Each row says where it comes from (project, global or plugin), you can filter by text, scope and tool, and a click opens a skill's `SKILL.md` in the file viewer. On the local machine it also maintains your global skills (state, pin, archive, restore, weekly check, doctor) through `skill_usage.py`.

dg-skills never edits files itself. Maintenance actions run `skill_usage.py`; plugin Enable/Disable runs `claude plugin enable|disable --scope …`, which writes `enabledPlugins` in that settings file; its tasks are synced through `herdr-tasks own`.

![Skills](preview.png)

The layout block id is `skills`: the mod is the `skills` view of the `views` stack (dg-nav). Only the shared key `shared("loadout.tab")` and the icon file `loadout.svg` keep the old name.

## What you see

A rounded (10px) card filling its pane, `theme().background`, 1px `theme().border`, 13px text. Top to bottom:

1. **Header**, 46px: a `loadout.svg` tile, "Skills" (semibold) and a dim subtitle `<machine or "This computer"> · <folder>`; a quiet refresh icon button (`↻`, shows `…` while scanning).
2. **Controls block** (14px padding, 8px gaps): a segmented control `Skills N`, `MCPs N`, `Plugins N` (the MCPs count includes claude.ai connectors; counts show when above 0); a 28px search field with a search icon (placeholder "Filter skills and MCP servers…"); a pill row `All / Project / Global / Plugin / Builtin`; a second pill row `All tools` plus one pill per detected tool (Claude, Antigravity, Codex, Gemini, Shared). The tool row only appears when more than one tool is detected.
3. **Scrolling body**:
   - Skills, MCP and plugin rows are cards with a 28px tinted tile (file, server or layers icon in the scope colour, `dim` when off); a skill has a chevron details button. The header line is a flex row: bold 12.5px name on the left (`flex_1`, `min_w(0)`, truncates first when narrow) and a `flex_none` right-aligned cluster of badges and tool names. Bold 12.5px name, a scope badge (11px-high pill, 10.5px text, tinted 15% of its colour: project/local `ansi2`, plugin `ansi5`, global `ansi4`; text `project`, `project (local)`, `global`, `builtin`, `plugin: <name>`), the tool names joined by ` · `, and a 11.5px `dim` description (skills) or `transport · target` (MCPs), truncated to one line. A disabled row (see below) is dimmed (`text_color(dim)`) with a `disabled` badge (`ansi1` tint); a visible dim line under the row carries the reason.
   - Plugin rows: name, version badge, a `disabled` badge (only when off; no badge when enabled), `N skills · M MCPs`, and `marketplace · scope`.
   - Under MCPs, a "CLAUDE.AI CONNECTORS (n)" heading with rows of a status dot (8px, colours under How it behaves), name and status text.
   - Empty states (tile, title, hint): "No skills found", "No MCP servers found", "No plugins found", "No connectors found"; "Scanning…" or a red error line when applicable.
   - On the Skills tab, when `~/.claude/hooks/skill_usage.py` exists (see Maintenance below): a **MAINTENANCE** card above the list and an **ARCHIVED (n)** group after it; global skill rows carry a state badge and a `N uses · last used …` line.

Rows are sorted by `sortRows(rows, stateOf)` (scan.js): project/local first (rank 0), then personal global incl. Shared (rank 1), then plugin (rank 2), then builtin last (rank 3, label `builtin`); inside each rank, pinned, then scheduled, then the rest (`stateRank`; `stateOf(row)` is the report state from `matchSkill`, rows without an entry count as other), each block A-Z by name (`localeCompare`, base sensitivity). The MCP tab uses the same sort.

## Maintenance

A card (`cardRow`, no hover) at the top of the Skills body.

- **Collapsed**, one wrapping row: a chevron `MAINTENANCE` toggle, one chip per state with a non-zero count (`3 active`, `1 stale`, ...; a click filters the skills list through `passesFilter`, a second click clears it), `last weekly check: <age>` (newest `check` line of the log, `never` without one), `auto-archive on|off`, and an 8px doctor dot with its text (`all ok`, `N warnings`, `N failing`, `doctor: no data`): `ansi2`, `ansi3`, `ansi1`, `dim`.
- **Expanded** (`▾`): a DOCTOR list (status dot, check id, detail, and `fix: ...` under each warn or fail); an ACTIONS row with `Auto-archive: on|off`, `Propose consolidation` and `Refresh`, and a one-line explanation; RECENT ACTIVITY with the last 10 log lines, newest first. A transient message (8 s) shows under the header after each action; `Maintenance data unavailable: <reason>` shows when `report` or its JSON fails.
- **Skill rows.** A row gets an entry when it is global and its folder is `<skills_dir>/<name>` (directly, through `~/.claude/skills` or `~/.gemini/skills`, or a per-skill symlink into it): a state badge only for non-default states (`stale` `ansi3`, `archive` `ansi1`, `pinned` `ansi4`, `scheduled` `ansi5`, tinted like the scope badge; no badge for `active`), and a dim `N uses · last used 3d ago` / `never used` line (also for `active` rows).
- **ⓘ details** add `Pin`/`Unpin` and `Archive`. Archive is two-step: the first click arms it (`Archive` becomes a red `Confirm archive` and a note, disarmed after 5 s), the second runs `prune --apply <name> --reason dg-skills`. It is disabled with the reason beside it: "unpin first" (pinned) or "used by a scheduled task" (scheduled).
- **ARCHIVED (n)**: a collapsible group (open by default) at the end of the list, one row per `trash` entry (name, `archived <age>`, `Restore`), newest first. Hidden while a state filter is on, filtered by the text box.

The report is rebuilt on open, on Refresh, and every 5 min otherwise (every 30 s while the section is open); nothing is rescanned while another app is in front.

## How it behaves

- On open, and every 30 s, it rescans the active folder; it also rescans when the focused pane, space or machine changes. The refresh chip forces a rescan.
- Folder: the focused pane's `cwd`, else the focus `cwd`, else the first pane's `cwd` in the active space, else the space folder. Works on remote machines (`on`).
- Filter text matches name, description, target and label (case-insensitive). Scope chip `Project` also includes "local" (per-project entries in `~/.claude.json`). `Global` (`scopeMatches`) excludes builtin skills; `Builtin` shows only `label === "builtin"`; the `builtin` badge stays. Tool chips filter by which tool owns the entry.
- Disabled state (`annotate` in toggles.js, pure): `pluginState` reads `enabledPlugins` from the three Claude settings records the scan already reads (`~/.claude/settings.json`, `<cwd>/.claude/settings.json`, `<cwd>/.claude/settings.local.json`); precedence is local > project > user, and an unset plugin counts as enabled. Skill and MCP rows of a disabled plugin get `pluginOff` ("plugin disabled"). `mcpState` also marks an MCP row disabled when `projects[<cwd>].disabledMcpServers` in `~/.claude.json` names it (plugin servers match `<server>` or `plugin:<plugin>:<server>`; the plugin form is unverified), when a project `.mcp.json` row is in `disabledMcpjsonServers` ("rejected (.mcp.json)"), or when config says `disabled: true` (Antigravity). The CLI status `⊘ Disabled for this project` parses to `disabled`, not `failed`.
- Plugin Enable/Disable (Claude plugins, on the active space's machine, `toggles.js`): the first click on `Enable…`/`Disable…` shows scope chips (`user · all projects`, `project · team, committed file`, `local · only me, here`; only scopes at or above the install scope, see `scopeChoices`) and `Confirm … at <scope>`. The default is `winner ?? installScope`. It disarms after 8 s (`toggleClick`). The confirm runs `claude plugin enable|disable <id> --scope <scope> --json` through `exec` in the active folder (60 s timeout) inside `cx.spawn`, one at a time; it does not reuse `act()`. `parseToggleResult` reads the last JSON line: `ok` and `already_in_goal_state` are success, anything else shows red as `<id>: <message | stderr first line | exit N>`. On success the message is "Disabled prism (scope: local). Running Claude sessions: run /reload-plugins; new sessions pick it up.", then a rescan and a forced connector refresh. The `project` scope adds the hint "edits .claude/settings.json (committed)".
- MCP servers are not toggled by the mod: Claude Code has no CLI for it, and the only switch is `/mcp` in a Claude session (per project). Claude MCP rows show the hint "Claude Code has no CLI to disable a server: use /mcp in a Claude session (per project)" and a `Copy /mcp` button (`cx.write_to_clipboard`); the hint, the button and the plugin toggle show on every machine. There is no MCP writer in v1.
- Skill row click: opens its `SKILL.md` in a dg-file-view tab (Markdown preview). Reuses a tab already showing the file, else the preview slot, else makes a new tab. The small `ⓘ` toggles details instead: all paths, symlink targets (`→ target`), `Copy path` (button reads "Copied" for 1.2 s) and `Open`.
- MCP row click: expands to show env and header key names (values never shown, "values hidden"), config file paths, `Copy path`, `Open`.
- Plugin row click expands: install path, `Show skills` / `Show MCPs` (fills the filter with the plugin name, sets scope Plugin, switches tab), `Copy path`.
- Connectors dot: connected `ansi2`, needs sign-in `ansi3` (falls back to `muted`), failed `ansi1`. Rows needing sign-in are collapsed under a "Needs sign-in (n)" toggle (opened automatically while filtering). Status is cached 5 minutes per machine and fetched after the file scan, so tabs never wait on it.
- Maintenance data (`refreshMaint`): `test -f ~/.claude/hooks/skill_usage.py`, then `report --json` and `doctor --json` in parallel and `readTextFile(<skills_dir>/.maintenance.log)`. It runs on init, every 30 s while the section is open (every 5 min otherwise), on the section's `Refresh`, on a `loadout.tab` request and after every action. A request while one is running reruns once afterwards; nothing blocks the UI (`cx.spawn`). On a remote space (`on`) it runs there through `machine-io.js` (`sh`; `readTextFile(..., { on })` for the log); a machine change resets the data first and a result that lands after the machine changed is dropped. Consolidation (`tasksOn`) and plugin toggles (`sh` running `claude`) also run on the active space's machine; `syncTasks` is this computer's only (`install.sh` runs `herdr-tasks own` on a remote).
- Actions (`act`): one at a time (the buttons ignore clicks while one runs). Each runs `skill_usage.py <cmd> ... --json`, shows the outcome as the transient message (failures print `{"error": ...}` with exit 1, or come back in `skipped[].why`), then refreshes the maintenance data and rescans the skills. `Propose consolidation` runs `herdr-tasks run dg-skills.consolidate` (detached; exit 0 only means started), then polls `herdr-tasks history --json --task dg-skills.consolidate --limit 1` up to 4 times, 1.5 s apart (`consolidateOutcome` in usage.js, only runs started at or after the click count). It reports failed, running or done; the wording for each is in usage.js.
- `shared("loadout.tab") = {tab: "skills", section: "maintenance", seq}` (written by dg-inbox on a click): a new `seq` switches to the Skills tab, expands MAINTENANCE and scrolls to it (`ScrollHandle.scroll_to_item`) and refreshes. On init, a request younger than 15 s (the Inbox clicked before this view existed) is honoured; an older one is ignored.
- Redaction: MCP args like `--token=x` show as `--token=•••`; known secret-looking values (`sk-`, `ghp_`, `github_pat_`, `xox*-`, `AIza`, `ya29.`, `eyJ`) become `•••`; URL userinfo and query strings are hidden.

## Built from

Files in `mods/dg-skills/`:

- `mod.json`: `{"place": "none", "title": "Skills"}`. It is a view mounted by the layout (the `skills` block of the `views` stack), not placed by itself. No `props` roles are read.
- `look.js`: Shared look, a copy of `dg-changes/mods/dg-changes/look.js` (header, segmented, pill, tag, cards, empty states); it must stay identical (`dg-changes/tests/look-copies.test.js`).
- `main.js`: the `Skills` view (default export, extends `View`). Imports `gpui-kit` (`View`, `div`), `gpui-base` (`v_flex`, `h_flex`, `Input`, `InputState`, `ScrollHandle`), `herdr`, `scan.js` and `usage.js`.
- `scan.js`: pure helpers plus the shell script: `TOOLS`, `buildSpecs`, `SCAN_SCRIPT`, `flattenSpecs`, `parseRecords`, `parseFrontmatter`, `describeServer`, `parseCodexToml` (minimal TOML for `[mcp_servers.NAME]`), `buildInventory`, `buildPlugins`, `parseMcpList`, `pluginSpecs`.
- `usage.js`: pure logic for the Maintenance UI, no I/O and never throws: `parseReport`, `parseDoctor`, `parsePrune`, `parseLog`, `matchSkill`, `badge`, `actions`, `archiveClick`, `doctorView`, `stateCounts`, `passesFilter`, `archivedRows`, `maintenanceView`, `lastLines`, `ageLabel`, `lastCheck`. Tested in `tests/usage.test.mjs`.
- `tasks.json`: the tasks this mod owns, `{"folder": "@*", "tasks": [...]}`: `dg-skills.weekly` (command `~/.claude/hooks/skill_usage.py prune --auto`, cron `0 9 * * 1`, `catchUpMinutes` 1440) and `dg-skills.consolidate` (a command task, no schedule, run only from the button or from Tasks). Its command is `skill_usage.py report --json | claude -p '<prompt>' --tools Read,Grep,Glob --strict-mcp-config --output-format text`, with `|| exit 1` so a failed report fails the run. The session has no Edit, Write, Bash or MCP tools, so it is read-only by construction; the prompt asks it to edit nothing too. The proposal is the run output: the last 50 lines show in history, and the full Markdown is in the run's output file.
- `loadout.svg`: 24x24 stroke icon of three stacked layers (the mod's icon).

`herdr` functions used: `spaces`, `panes`, `focused`, `exec`, `theme`, `run`, `shared`, `setShared`, `home`, `appHome`, `readTextFile`, `checking`. Commands via `run`: `tab.select {id}`, `tab.rename {id,name}`, `tab.new {name, space, mod: "dg-file-view", props}`. Timers: `cx.timer.every(30000)`, `cx.timer.after(1200 / 5000 / 8000)`; `cx.write_to_clipboard`.

Programs run through `exec` (optionally `on` a remote machine):

- `sh -c <SCAN_SCRIPT>`: loops over (kind, tool, scope, label, path) groups; prints NUL-separated records. Reads `ls`-style listings of skill folders, `head -n 30` of each `SKILL.md`, `readlink` of each skill folder, and `head -c 400000` of config files.
- Inside the scan script: `has()` is `command -v <cli>` or an executable `~/.local/bin/<cli>` (agy may only be a shell function). A spec whose tool has no CLI is skipped, so it emits no `T`, `S` or `F` record; `buildInventory` also ignores records of a tool without a `T` record. `Shared` is always allowed.
- `sh -c 'command -v claude && timeout 45 claude mcp list'`: the claude.ai connector list. Only when the Claude CLI is present.
- `test -f <file>`: whether `~/.claude/hooks/skill_usage.py` (and, on init, the installed `tasks.json`) exists.
- `~/.claude/hooks/skill_usage.py` (local machine only): `report --json` and `doctor --json` on every maintenance refresh; on a click, `prune --apply <name> --reason dg-skills --json`, `restore <id> --json`, `pin|unpin <name> --json`, `config auto_archive on|off --json`. It is the only writer: it moves skills to `.trash`, edits `.pinned` and `.maintenance.json`, and appends `.maintenance.log`.
- `claude plugin enable|disable <id> --scope <user|project|local> --json` (local machine only, on the user's confirm click): writes `enabledPlugins` in the chosen settings file (`~/.claude/settings.json`, `<cwd>/.claude/settings.json` or `<cwd>/.claude/settings.local.json`). It is the only writer for plugin state.
- `herdr-tasks` (found on PATH, else `~/.local/bin/herdr-tasks`, like dg-tasks and dg-inbox): `own dg-skills <appHome>/mods/dg-skills/tasks.json` once on init (idempotent; fail-open; skipped in `herdr-app check`) so a `git pull` updates the tasks on the next start, and `run dg-skills.consolidate` on the button.

Paths scanned (`~` expanded by the shell; `<cwd>` is the active folder):

- Skills: `<cwd>/.claude/skills`, `~/.claude/skills`, `~/.gemini/skills`, `~/.gemini/antigravity-cli/builtin/skills` (label `builtin`), `<cwd>/.codex/skills`, `~/.codex/skills`, `<cwd>/.gemini/skills`, `<cwd>/.agents/skills`, `~/.agents/skills`. A skill is a subfolder containing `SKILL.md`; name and description come from its YAML frontmatter (folded `>`/`|` blocks supported).
- MCP JSON (`mcpServers` key): `<cwd>/.mcp.json`, `<cwd>/.claude/settings.json`, `<cwd>/.claude/settings.local.json`, `~/.claude/settings.json`, `~/.gemini/config/mcp_config.json`, `<cwd>/.gemini/settings.json`, `~/.gemini/settings.json`.
- `~/.claude.json`: global `mcpServers` plus `projects[<cwd>].mcpServers` (scope "local").
- `~/.codex/config.toml`: `[mcp_servers.*]` tables.
- `~/.claude/plugins/installed_plugins.json`, then per installed plugin (project-scoped installs only when `projectPath` equals the folder) `<installPath>/skills` and `<installPath>/.mcp.json`.

Cost line (`usage.js`: `skillCost(ledger, name)` -> `{loads, tokensEst, costEst}` or null; `costLine(entry)` -> `"N loads (30d) · ~T tok · ~$C"`, tokens and cost dropped when null): `refreshCost` runs `python3 -I mods/dg-skills/usage-scan.py --max-age 60` (a byte copy of `dg-usage/mods/dg-usage/usage-scan.py`, same default arguments so both share one cache) on init and on the 30 s timer when `shown()` and the last scan is 5 min old (`MAINT_TTL`); the line sits under the uses line of a row whose `matchSkill` entry has a ledger skill of the same name. No line when the ledger is missing.

Dedupe: skills by scope+label+name, MCPs by scope+name, merging tools and paths.

Shared state and sibling mods:

- Reads `shared("nav.view")` (`{id}`; the token scan runs only while it is `skills`).
- Reads `shared("loadout.tab")` (see How it behaves). Needs `mods/dg-inbox` only if you want its click to land here.
- Reads and writes `shared("file-view.slots")` (the same slot map the `dg-files` and `dg-file-view` mods use) and opens tabs with `mod: "dg-file-view"` and props `{slotId, spaceId, tabId: null, kind: "file", path, root, on, name, preview: true, updatedAt, beforeTabs}`. Needs `mods/dg-file-view` (and ideally `dg-files`) present; without them skill/Open clicks create a tab for a missing mod.
- Provides: the `dg-skills` view. `dg-nav` shows it as the `skills` view (page tab from the rail entry, `ctrl-space 8`) when the layout's `views` stack has a `skills` block holding `dg-skills`.

Art: one SVG icon, no images, no network assets.

## Watch out

- **Runs programs.** Every scan spawns `sh` (and the `claude` CLI for connectors) via `exec`, every 30 s while the pane is mounted, plus on every focus/space change.
- **Tasks owned.** `dg-skills.weekly` and `dg-skills.consolidate` live in the shared Tasks store (`~/.config/herdr-app/data/tasks/tasks.json`), written by `herdr-tasks own`, not by this mod: managed fields (name, kind, command, prompt, agent, permission, workspace) are overwritten on each sync, while your `schedule`, `paused` and `catchUpMinutes` are kept. `./install.sh --uninstall dg-skills` removes them.
- **Reads outside its own folder.** It reads the home-directory config of several tools (see list above), including `~/.claude.json`, which holds MCP env/header key names. Secret values are redacted in the UI and never leave the module, but the files are read.
- **`~/.claude.json` read cap (400 KB).** Each config file is read with `head -c 400000`. The file is about 243 KB today. Past the cap the scan truncates it, the JSON no longer parses, and MCP state (the `/mcp` disabled list, project MCP rows) silently disappears: no error, the rows just look enabled. If MCP rows look wrong, check the file size first.
- **Toggles are not logged.** The mod writes no log line for a plugin toggle, and `maintenance.log` is engine-owned (skill events only). The settings file is the record: `~/.claude/settings.json` is a symlink into dotfiles, so user-scope toggles show as a `git -C ~/src/dotfiles diff`.
- **Network: indirectly.** The mod itself makes no requests, but `claude mcp list` contacts each configured claude.ai connector and MCP server to check health. It takes ~16 s and has a 45 s timeout, so it runs after the scan and is cached 5 minutes per machine (forced on the refresh chip).
- **Non-Herdr programs:** `sh`, `head`, `readlink`, `timeout`; optional `claude`, `agy`, `codex`, `gemini` CLIs. None are required: absent tools just produce no chips and no connectors.
- A skills folder alone does not make a tool present: its CLI must be found (`command -v` or `~/.local/bin/<cli>`), otherwise its skills, MCP servers, plugins, project-scoped skills and chip are all hidden (a leftover `~/.codex` does not show Codex). `Shared` (`.agents/skills`) is shown regardless.
- dg-skills never edits files itself. Maintenance actions run `skill_usage.py`, whose changes are to `.pinned`, `.maintenance.json`, `.maintenance.log` and the move to or from `.trash`. Plugin Enable/Disable runs `claude plugin enable|disable`, which writes `enabledPlugins`. Its tasks are synced through `herdr-tasks own`.
- **MCP limitation.** The mod cannot turn an MCP server on or off, because Claude Code has no CLI for it. Use `/mcp` in a Claude session (per project). The mod shows the state and a `Copy /mcp` button.
- Archive moves a skill out of `<skills_dir>`, so every tool that reads it loses the skill at once; `Restore` undoes it. A pinned skill, or one named by a scheduled task, is refused by the engine as well, not only by the disabled button.
- Without `skill_usage.py`, or on a remote machine, there is no Maintenance, badge, action or ARCHIVED group.
- The Codex TOML parser is minimal: only `command`, `url`, `args` (quoted strings), and key names under `.env` / `.headers` / `.http_headers`.
- `claude mcp list` output is parsed by a regex for lines starting `claude.ai <name>: <url> - <status>`; other CLI output formats show no connectors.
- No folder (empty space) shows "No folder in active space".
- `place: "none"`: it needs a layout to show up: the `skills` block of the `views` stack that `dg-nav` switches.

- **Watch out.** After the rename or an update, a running Herdr keeps the old mod code until you switch the layout (dg-workbench-layout, then back, or dg-workbench-layout-rail) or restart Herdr.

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
- The auto-archive toggle flips `config auto_archive`; `Propose consolidation` starts a run you can see in Inbox > Tasks, reports failed, running or done in the message, and changes no skill.
- Skill order: project/local, then personal global (incl. Shared), then plugin, then builtin last; A-Z inside each group. `Builtin` shows only builtin skills and `Global` hides them.
- A disabled plugin shows a `disabled` badge, and its row and its skills and MCP rows are dimmed with "plugin disabled". A disabled MCP server (per project in `/mcp`) is dimmed with its reason, not shown as failed.
- Plugin Enable/Disable: the confirm offers only scopes at or above the install scope, with the default preselected. A success message says `/reload-plugins` for running sessions. The settings file changes, and a rescan shows the new state.
- The MCP row of a Claude server shows the `/mcp` hint, and `Copy /mcp` copies it. No MCP state is changed by the mod.
- An Inbox click on a skills row opens Skills with MAINTENANCE expanded and in view.
- `herdr-tasks ls` lists `dg-skills.weekly` and `dg-skills.consolidate` after the mod has started once.
- The mod writes no file itself (only `shared("file-view.slots")` and tabs change); every change in `~/.claude/skills` goes through `skill_usage.py`.
