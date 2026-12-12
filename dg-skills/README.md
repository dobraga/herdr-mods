# Skills

See every skill, MCP server and plugin your agents have here.

![Skills: skills, MCP servers and plugins of the active folder with scope badges and a Maintenance line](preview.png)

Each AI coding tool keeps its skills, MCP servers and plugins in different places, so it is hard to know what an agent will have in a given folder. Skills scans the folder you are working in and your home configs, and lists them in one view. A maintenance section shows which global skills are used and which went stale.

It is a page tab on the left-rail layout and a right-panel tool on the default right-panel layout. It never edits files itself: maintenance actions run `skill_usage.py`, plugin Enable/Disable runs `claude plugin enable|disable --scope ...`, and its tasks are synced through `herdr-tasks own`.

## Highlights

- **One inventory for four tools.** Claude, Antigravity, Codex and Gemini skills, MCP servers and plugins, shown only for tools whose CLI is found.
- **Know where each one comes from.** Every row carries a project, global, plugin or builtin badge, with filters by text, scope and tool.
- **Open the skill itself.** A click opens its `SKILL.md` as a rendered tab, and the info icon shows paths and a copy button.
- **Plugins on and off.** Enable or Disable a Claude plugin at user, project or local scope after a confirm click.
- **Find stale skills.** The Maintenance line counts active, stale and archive skills, with Pin, Archive and Restore for global ones.
- **Connector status.** MCP servers and claude.ai connectors show connected, needs sign-in, disabled or failed.

## Quick start

1. Install the mod (see below).
2. Add it as a block in the `views` stack of your layout (see "Place it").
3. Open Skills with its icon (`ctrl-space 8`): a page tab on the left rail, the right panel on the default right-panel layout. It lists the skills of the focused folder, with a `project` or `global` badge.
4. Optional, for maintenance: have `~/.claude/hooks/skill_usage.py` (the skill usage engine from the author's dotfiles) and `herdr-tasks` installed. Without the script the Maintenance section is simply not shown.

## Install

Ask your agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-skills

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-skills
```

This links the mod into `~/.config/herdr-app/mods`; run `git pull` to update it.

**Place it.** dg-skills has `"place": "none"`, so it does not show up by itself. It is a view: add it as a block in the `views` stack of a left-rail layout, or at the end of `panel-body` in the right-panel layout (see [dg-nav](../dg-nav/README.md)), for example:

```json
{ "id": "skills", "type": "block", "content": { "mod": "dg-skills" } }
```

The block id is `skills`: it is the `skills` view of dg-nav, opened with its icon or `ctrl-space 8`. In the left-rail layout (`dg-workbench-layout-rail`) it sits in the `views` stack next to Terminals, Dashboard and Usage and opens as a page tab; in the default right-panel layout (`dg-workbench-layout`) it is the last child of `panel-body` and opens in the right panel. It scans only while shown (the page, or the open panel on Skills).

</details>

## Usage

- Header: the active folder's name and a refresh chip (`↻`). It rescans on open, every 30 s, and when the focused pane, space or machine changes.
- Layout: the name and description are on the left; the badges (scope, `disabled`, state) and tool names are right-aligned in the row.
- Order: project and local skills first, then personal global skills (including Shared), then plugin skills, then builtin skills last. Inside each group, pinned skills come first, then scheduled ones, then the rest; each block is sorted A-Z by name.
- Filter box and chips: narrow by text (name, description, target), scope (`All / Project / Global / Plugin / Builtin`) and tool. `Global` hides builtin skills; `Builtin` shows only them. The tool row appears only when more than one tool is detected.
- Tabs: `Skills`, `MCPs` (including claude.ai connectors) and `Plugins`, each with a count.
- Click a skill to open its `SKILL.md` in a dg-file-view tab. The `ⓘ` icon shows paths, symlink targets, `Copy path` and `Open` (and, for global skills, Pin/Unpin and Archive, see Maintenance).
- Click an MCP row to see env and header key names (values are hidden), config paths and `Copy path`. Secret-looking arguments are shown as `•••`.
- Click a plugin row for its install path, `Show skills` / `Show MCPs` and `Copy path`.
- Disabled items are dimmed and carry a `disabled` badge. A visible dim line under the row says why: a plugin turned off in Claude's settings, an MCP server disabled for this project (`/mcp`), rejected in `.mcp.json`, or disabled in config (Antigravity). A skill or MCP server of a disabled plugin shows "plugin disabled".
- **Plugins: Enable / Disable** (Claude plugins, local machine only). The expanded plugin row has an `Enable…` or `Disable…` button. The first click shows scope chips and a `Confirm … at <scope>` button, which disarms after 8 s:
  - `user · all projects` (`~/.claude/settings.json`), `project · team, committed file` (`.claude/settings.json`, which is committed to the repo), `local · only me, here` (`.claude/settings.local.json`).
  - Only scopes at or above the install scope are offered: a user install offers user, project and local; a project install offers project and local; a local install offers local only.
  - The preselected scope is the one that decides the value now (what the CLI would pick: local, then project, then user), else the install scope.
  - The mod runs `claude plugin enable|disable <id> --scope <scope> --json` in the active folder, one at a time (60 s timeout). "Already in that state" counts as success. A failure shows in red with the CLI's message and changes nothing.
  - On success: "Disabled prism (scope: local). Running Claude sessions: run /reload-plugins; new sessions pick it up." Running sessions need `/reload-plugins`; new sessions pick the change up. The list then rescans.
- **MCP servers cannot be toggled from the mod.** Claude Code has no CLI to disable a server. Turn it off or on in a Claude session with `/mcp`; that choice is stored per project. The MCP row of a Claude server shows that hint, with a `Copy /mcp` button. The row shows the current state. The `/mcp` hint, `Copy /mcp` and the plugin Enable/Disable toggle show on the local machine only (for Claude rows).
- Connectors show a status dot: connected, needs sign-in (collapsed under "Needs sign-in"), disabled for this project (dimmed, not failed), or failed. Status is cached for 5 minutes.
- No settings: nothing is stored by the mod. The one switch it has, auto-archive, lives in `skills/.maintenance.json` and is set through `skill_usage.py`.

## Maintenance

Shown on the active space's machine (a remote needs `skill_usage.py` and `herdr-tasks` there) and only when `~/.claude/hooks/skill_usage.py` exists. The data comes from `skill_usage.py report --json`, `doctor --json` and `<skills_dir>/.maintenance.log`; it refreshes on open, every 30 s, on the section's `Refresh` button and after each action, and never blocks the panel. If the data cannot be read, the section shows a neutral "Maintenance data unavailable" line.

- **MAINTENANCE line** above the Skills list, collapsed by default: a count per state (`active`, `stale`, `archive`, `pinned`, `scheduled`; click one to filter the list to it, click again to clear), `last weekly check: 3d ago`, `auto-archive on|off`, and a doctor dot (green all ok, yellow warnings, red failing). Click `MAINTENANCE` to expand.
- **Expanded**: the doctor rows with a fix hint for each warning or failure, an `Auto-archive: on|off` toggle (`skill_usage.py config auto_archive`), `Propose consolidation` (runs the `dg-skills.consolidate` task: `claude -p` limited to `Read,Grep,Glob` reads the usage report and writes a Markdown proposal as the run output, visible in Inbox > Tasks; nothing is changed; the button reports failed, running or done from `herdr-tasks history`), and the last 10 activity lines of the log.
- **Badges.** A global skill that lives in your skills folder (also through `~/.claude/skills` or `~/.gemini/skills`) gets a dim `N uses · last used 3d ago` line, and a state badge only when the state is not `active`: `stale` is unused for 14 days, `archive` for 30 days, `pinned` is kept by `skills/.pinned`, `scheduled` is named by a task that has a schedule.
- **Cost line.** Under a global skill's uses line, `14 loads (30d) · ~21K tok · ~$0.31`: loads in the last 30 days, estimated tokens (the characters of the skill text, divided by 4) and an estimated cost at the session model's input price, read from your Claude session logs by `usage-scan.py` (a copy of the scanner in [dg-usage](../dg-usage); keep the two identical). It is matched by skill name, and the line is left out for an unknown skill or when the scan failed. The scan runs when the view is open and then every 5 minutes, and pauses while another view is shown.
- **Actions**, in the `ⓘ` details of such a skill: `Pin` / `Unpin`, and `Archive` (the second click confirms, it disarms after 5 s). Archive is disabled with "unpin first" for a pinned skill and "used by a scheduled task" for a scheduled one.
- **ARCHIVED (n)** group at the end of the list: skills moved to `<skills_dir>/.trash`, newest first, each with `Restore` (the skill gets a fresh 30-day grace). The group follows the text filter and hides while a state filter is on.
- The weekly check is the `dg-skills.weekly` task (Mondays 9:00, run by `herdr-tasks`, pausable in Tasks). It logs a check, and archives due skills only when auto-archive is on.
- The Inbox can open this section: it sets `shared("loadout.tab") = {tab: "skills", section: "maintenance", seq}`, and dg-skills switches to the Skills tab, expands Maintenance and scrolls to it.

## Requirements

- Opening skills needs the `dg-file-view` mod (and ideally `dg-files`) from this repo: `./install.sh dg-file-view dg-files`.
- Runs `sh`, `head`, `readlink` and `timeout` on each scan. The `claude`, `agy`, `codex` and `gemini` CLIs are optional; a tool counts only when its CLI is found (`command -v <cli>` or `~/.local/bin/<cli>`). Its skills, MCP servers, plugins and chip are hidden otherwise, so a leftover `~/.codex` does not show Codex. `Shared` is always allowed.
- Maintenance needs `~/.claude/hooks/skill_usage.py` (and the `skill_doctor.py` next to it) from your dotfiles, `python3`, and `herdr-tasks` (`./install.sh dg-tasks`) for the weekly check and the consolidation button.
- Reads files outside its folder: skill folders and configs under `~/.claude`, `~/.claude.json`, `~/.gemini`, `~/.codex` and `~/.agents`, plus `.claude`, `.codex`, `.gemini`, `.agents` and `.mcp.json` in the active folder. Secret values are redacted in the UI.
- Plugin Enable/Disable runs `claude plugin enable|disable --scope <scope> --json` (the `claude` CLI is found on PATH, else at `~/.local/bin/claude`). Toggles are not logged by the mod: the settings file is the record, and user-scope changes show as a git diff in your dotfiles.
- Maintenance also runs `skill_usage.py` (`report`, `doctor`, and on a click `prune --apply`, `restore`, `pin`, `unpin`, `config`) and `herdr-tasks` (`own`, `run`), and reads `<skills_dir>/.maintenance.log`. It owns two tasks, `dg-skills.weekly` and `dg-skills.consolidate`, synced from `mods/dg-skills/tasks.json` by `install.sh` and on every start (your schedule and pause choices are kept); `./install.sh --uninstall dg-skills` removes them.
- Network, indirectly: with the `claude` CLI present it runs `claude mcp list`, which contacts your configured MCP servers and claude.ai connectors (about 16 s, 45 s timeout).

**Watch out.** After the rename or an update, a running Herdr keeps the old mod code until you switch the layout (dg-workbench-layout, then back, or dg-workbench-layout-rail) or restart Herdr.

See [RECIPE.md](RECIPE.md) for how it is built.
