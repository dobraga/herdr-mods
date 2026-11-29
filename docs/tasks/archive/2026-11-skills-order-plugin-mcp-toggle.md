# Plan: dg-skills skill order + Builtin chip, and plugin / MCP enable-disable (Claude Code)

## Context / why
- The Skills list is ordered by `section()` (main.js l.420): rank project/local=0, global=1, plugin=2, then **scan order**. The AGY builtin skills (`~/.gemini/antigravity-cli/builtin/skills`, label `builtin`) rank as global, so they mix with personal skills. The user wants: local, then personal global, then plugin, then builtin **last**, sorted by name inside each group, plus a `Builtin` chip.
- dg-skills can list plugins and MCP servers, but it cannot show or change whether they are on. Today:
  - `buildPlugins` ignores `enabledPlugins`, so code-review and prism (both `false` in `~/.claude/settings.json`) look the same as claude-mem;
  - `describeServer` parses `disabled`, but main.js never shows it (no `disabled` in main.js);
  - `parseMcpList` maps the CLI status `⊘ Disabled for this project` to `failed`.
- Facts checked read-only (claude 2.1.332, `--help` and docs):
  - **Plugins have a CLI.** `claude plugin enable|disable <plugin> [-s user|project|local] [--json]` ([plugins/cli-reference § plugin enable / disable](https://code.claude.com/docs/en/plugins/cli-reference)). `--scope` names the settings file it writes: user `~/.claude/settings.json`, project `.claude/settings.json`, local `.claude/settings.local.json` ([settings § Settings files](https://code.claude.com/docs/en/settings)). Without `--scope` the CLI auto-detects in the order local, project, user. A scope with higher precedence than the install scope writes an override; a lower one fails ("installed at project scope, not user"). Already in the goal state exits 1 with `failureCode: "already_in_goal_state"`. The `--json` last line has `command`, `outcome` (`ok|failed`), `message`, `scope` and `failureCode`.
  - **Effect timing.** A running session applies the change only after `/reload-plugins` ("Run it yourself after plugin changes that happen outside the panel, such as a `claude plugin` command you ran in another terminal", [cli-reference § /reload-plugins](https://code.claude.com/docs/en/plugins/cli-reference)). New sessions pick it up. The plugin's MCP servers connect or disconnect when the change applies ([mcp](https://code.claude.com/docs/en/mcp)).
  - **MCP servers have NO enable/disable CLI.** `claude mcp --help` lists add/add-json/get/list/login/logout/remove/reset-project-choices/serve only. The docs describe disabling only as the `/mcp` panel toggle. That toggle writes `projects[<path>].disabledMcpServers` in `~/.claude.json`, the opt-out list for user, plugin, managed and claude.ai servers; `enabledMcpServers` is for default-off built-ins ([mcp § Disabling a server without removing it](https://code.claude.com/docs/en/mcp)). `.mcp.json` approval is a different pair of keys, `enabledMcpjsonServers` / `disabledMcpjsonServers` (any settings file, [settings-reference](https://code.claude.com/docs/en/settings-reference)). The settings docs say Claude Code writes `~/.claude.json` "for itself; you don't need to edit it".
  - `claude plugin list --json` (0.65 s) returns `{id, scope, enabled, installPath, projectPath}` per install, and includes six `*@builtin` plugins with `installPath: null`.
  - `~/.claude/settings.json` is a **symlink into dotfiles**. It survived earlier `false` writes, and user-scope toggles show up as a dotfiles git diff.
- Builtin skills on disk:
  - verified: AGY `~/.gemini/antigravity-cli/builtin/skills` (already scanned);
  - not on disk: the Claude Code bundled skills and `@builtin` plugins (inside the ELF binary, `installPath: null`), and the synced plugins (`~/.claude/plugins/synced/<bucket>` holds only metadata here);
  - unverifiable here: `~/.codex/skills/.system` (Codex and Gemini are not installed). Also, `SCAN_SCRIPT`'s `"$path"/*/` glob skips dot-dirs, so a `.system` folder would need its own spec;
  - absent here: `~/.agents/skills`. It stays global personal with tool `Shared`.
  - Everything not verified goes to follow-ups.

## Scope
- Repo `~/src/herdr-mods`, branch **`feat/skills-maintenance`** (PR #4); do not switch branches. Leave the dirty `dg-file-view/mods/dg-file-view/main.js` and the untracked `docs/tasks/plan-orca-top5.md` alone.
- Files: `dg-skills/mods/dg-skills/{scan.js,main.js}`, new `dg-skills/mods/dg-skills/toggles.js`, new `dg-skills/tests/{scan,toggles}.test.mjs`, `dg-skills/{README,RECIPE}.md`, this plan. Only if Q2 = B: dotfiles `.claude/hooks/claude_mcp_toggle.py` + `tests/test_claude_mcp_toggle.py`.
- Runtime side effects (only on the user's click): `enabledPlugins` in the chosen Claude settings file, written by `claude plugin`.

## Non-goals (follow-ups, with what each needs)
- **Codex**: per-skill `[[skills.config]] enabled=false` / MCP `enabled=false` in `~/.codex/config.toml`. It needs a Codex CLI command (none known), or the TOML parser to read `enabled`. Also add a `~/.codex/skills/.system` spec (label `builtin`) once it is verified on a machine with Codex.
- **AGY**: MCP `disabled: true` in `~/.gemini/config/mcp_config.json` (shown read-only in v1, D4), plugins under `~/.gemini/antigravity-cli/builtin/plugins`. Toggling needs an `agy` CLI command or a dotfiles helper like Q2-B.
- **Gemini CLI**: `gemini extensions enable|disable` and `mcp.excluded` in settings. Verify on a machine where it is installed.
- **Claude `@builtin` plugins and synced plugins** (from `claude plugin list --json`), and Claude bundled skills (no on-disk listing).
- Remote machines (`on`): toggles hidden in v1 (Q5). Managed-scope plugins and `defaultEnabled:false` manifests: not modelled (Q4).

## Design decisions
**D1. Order.** A pure `rowRank(r)` in scan.js: project/local 0, global without `builtin` (incl. Shared) 1, plugin 2, `label==="builtin"` 3. `sortRows(rows)` sorts by rank, then `name.localeCompare(…, {sensitivity:"base"})`, then label. `section()` calls it; the MCP tab uses the same function, so its order is unchanged apart from sorting by name.
**D2. Chips.** `SCOPES` becomes All / Project / Global / Plugin / **Builtin**. A pure `scopeMatches(r, scope)`: Project also matches local; Global matches global but not builtin; Builtin matches `label==="builtin"`. The `global · builtin` badge stays.
**D3. Plugin state (pure, `toggles.js`).**
- `pluginState(records, cwd, plugin)` reads `enabledPlugins` from the three settings records the scan already reads (`~/.claude/settings.json`, `<cwd>/.claude/settings.json`, `<cwd>/.claude/settings.local.json`; no new exec).
- It returns `{values:{user,project,local}, installScope, effective, winner}`. Precedence is local > project > user; an unset plugin counts as enabled.
- `scopeChoices(state)` returns only the scopes at or above the install scope (user install: user/project/local; project: project/local; local: local).
- The default choice is `winner ?? installScope`, i.e. what CLI auto-detect would touch.
**D4. MCP state (pure).** `mcpState(records, cwd, row)` returns `{off, why}`:
- `"disabled for this project (/mcp)"` when `projects[cwd].disabledMcpServers` in `~/.claude.json` names the row. For plugin rows it matches both `<server>` and `plugin:<plugin>:<server>`; the plugin form is unverified, live step 4 checks it;
- `"rejected (.mcp.json)"` for a project row named in a `disabledMcpjsonServers`;
- `"disabled in config"` for `cfg.disabled===true` (AGY);
- `"plugin disabled"` for rows of a disabled plugin.
- `parseMcpList` gains a `disabled` status.
**D5. `annotate(inv, records, cwd)`** (toggles.js) adds `enabled/state/choices` to `inv.plugins` and `off/why` to MCP rows. Skill and MCP rows of a disabled plugin get `pluginOff`. They stay listed, dimmed (`text_color(dim)`), with a `disabled` badge (ansi1 tint), and the badge tip carries the `why`.
**D6. Toggle (Claude plugins only).**
- Expanded plugin row: an `Enable…`/`Disable…` button. The first click shows scope chips (`user · all projects`, `project · team, committed file`, `local · only me, here`) with the default preselected, plus `Confirm disable at <scope>`. It disarms after 8 s (pure `toggleClick`, same pattern as `archiveClick`).
- `pluginToggleArgs(id, enable, scope)` returns `["plugin", enable?"enable":"disable", id, "--scope", scope, "--json"]`. The run is `exec("claude", args, {cwd: loc.cwd, timeout: 60000})` inside `cx.spawn`, one at a time, and it does not reuse `act()` because that is maintenance-only.
- `parseToggleResult(stdout, code)` reads the last JSON line: `ok`, or `already_in_goal_state`, counts as success. Anything else is shown in red as `<id>: <message|stderr first line|exit N>`.
- On success: `Disabled prism (scope: local). Running Claude sessions: run /reload-plugins; new sessions pick it up.` Then a rescan and a forced connector refresh.
- `project` scope adds the hint "edits .claude/settings.json (committed)".
**D7. MCP toggle.** Per Q2: v1 rec A, no writer. Claude MCP rows get a hint, "Claude Code has no CLI to disable a server: use /mcp in a Claude session (per project)", and a `Copy /mcp` button.
**D8. Logging.** Toggles are not logged by the mod (it never writes) nor in `maintenance.log` (engine-owned, skill-only events). The record is the settings file itself; user scope is in dotfiles git. Q3 covers the alternative.
**D9. Docs truth.** The README/RECIPE line becomes: *"dg-skills never edits files itself. Maintenance actions run `skill_usage.py`; plugin Enable/Disable runs `claude plugin enable|disable --scope …`, which writes `enabledPlugins` in that settings file; its tasks are synced through `herdr-tasks own`."* RECIPE "Watch out" drops "cannot … enable or disable … servers", keeps that MCP toggling is not possible from the mod, and adds the `~/.claude.json` 400 KB cap risk (the file is 243 KB today; past the cap, MCP state silently disappears).

## Open questions (recommended answer first)
1. **Default scope in the confirm:** *Rec: the scope that decides the value now (what CLI auto-detect picks); `local` offered as "only me, here".* Alt: always default `local` (safer, but it leaves the user/project value in place).
2. **MCP toggle writer:** *Rec A: none in v1. Show state plus the `/mcp` hint, and revisit when `claude mcp` gains enable/disable (the verify task checks the help).* Alt B: a dotfiles `claude_mcp_toggle.py <add|remove> <cwd> <name>`:
   - it edits only `projects[<cwd>].disabledMcpServers`, under `fcntl` lock with an mtime compare-and-swap;
   - it backs up to `~/.claude/backups/.claude.json.dg-skills.<ts>`, writes atomically (`os.replace`) and re-reads to verify;
   - the risk: running sessions rewrite `~/.claude.json` and may drop the change.
3. **Log toggles?** *Rec: no (D8).* Alt: a `skill_usage.py note --event plugin-toggle` subcommand in dotfiles, called after success.
4. **State source:** *Rec: parse the settings records already scanned (no extra spawn, gives per-scope values for D3).* Alt: also run `claude plugin list --json` for the authoritative merged `enabled` (managed, `defaultEnabled`, `@builtin`).
5. **Remote machines:** *Rec: toggles local only (like Maintenance); state badges shown everywhere.* Alt: `exec(..., {on})` on remote too.

## Task Table
| task | effort | model | owns (files) | depends on | group |
|---|---|---|---|---|---|
| P1 Order and chips (D1, D2) + `parseMcpList` `disabled` status, pure in scan.js; `tests/scan.test.mjs` (rank incl. builtin last and Shared as global, name sort, scope chips, MCP list statuses) | low | cheap | `dg-skills/mods/dg-skills/scan.js`, `dg-skills/tests/scan.test.mjs` | - | A |
| P2 `toggles.js` (D3-D6 pure: `pluginState`, `scopeChoices`, `mcpState`, `annotate`, `toggleClick`, `pluginToggleArgs`, `parseToggleResult`, effect/hint texts) + `tests/toggles.test.mjs` (precedence, override choices per install scope, project-install row filtered by cwd, plugin-off propagation, both disabled-name forms, JSON last line, already_in_goal_state, garbage input never throws) | med | mid | `dg-skills/mods/dg-skills/toggles.js`, `dg-skills/tests/toggles.test.mjs` | - | A |
| H (only if Q2 = B) `claude_mcp_toggle.py` per Q2-B + unittest on a temp HOME (add/remove/idempotent/backup/CAS refuse/bad JSON refuse) | med | mid | dotfiles `.claude/hooks/claude_mcp_toggle.py`, `tests/test_claude_mcp_toggle.py` | - | A |
| M main.js: `sortRows`/`scopeMatches`/Builtin chip; `annotate` in `scan()`; dimmed rows and `disabled` badges; plugin toggle with scope confirm, runner, messages; MCP `/mcp` hint + Copy (or the H call if Q2 = B); connector `disabled` dot | high | mid | `dg-skills/mods/dg-skills/main.js` | P1, P2 (H) | B |
| D README/RECIPE: order, Builtin chip, disabled badges, toggle + scopes + `/reload-plugins`, MCP limitation, D9 note, programs run (`claude plugin enable/disable`), Done-when lines | low | cheap | `dg-skills/README.md`, `dg-skills/RECIPE.md` | P1, P2 | B |
| V verify: run every Verification command, send failures to the owner | low | cheap | read-only | P1, P2, M, D (H) | C |

## Verification (V runs all; owner in brackets)
- `cd ~/src/herdr-mods && bun test dg-skills/tests` [P1, P2]; `bun test */tests/` [M]
- `herdr-app check dg-skills/mods/dg-skills` [M]
- `C=~/.local/bin/claude; $C plugin disable --help | grep -q -- '--scope' && $C plugin enable --help | grep -q -- '--json'` [P2]: the flags `pluginToggleArgs` emits exist
- `! ~/.local/bin/claude mcp --help | grep -Eq '^  (enable|disable) '` [P2]: still no MCP toggle CLI. If this fails, report it: Q2 should be revisited
- `grep -q 'claude plugin enable' dg-skills/README.md && grep -q 'claude plugin enable' dg-skills/RECIPE.md && ! grep -q 'cannot edit, enable or disable' dg-skills/RECIPE.md` [D]
- `grep -q '"Builtin"\|title: "Builtin"' dg-skills/mods/dg-skills/main.js && grep -q 'from "./toggles.js"' dg-skills/mods/dg-skills/main.js` [M]
- If H: `cd ~/src/dotfiles && python3 -m unittest tests.test_claude_mcp_toggle && uvx ruff check .claude/hooks/claude_mcp_toggle.py` [H]
- `git -C ~/src/herdr-mods branch --show-current` is `feat/skills-maintenance`. `git status --short` lists only owned files plus the pre-existing `dg-file-view/mods/dg-file-view/main.js` and `docs/tasks/plan-orca-top5.md` [M]

Mods: validated by build/tests only, NOT tested live. Live steps for the user (open the Skills panel):
1. Skills tab: project skills first, then personal global (incl. Shared), A-Z, then `plugin: …`, then `global · builtin` last. `Builtin` shows only those; `Global` hides them.
2. Plugins tab: code-review and prism are dimmed with `disabled`, and claude-mem is normal. Their skills and MCP rows (Show skills / Show MCPs) are dimmed with "plugin disabled".
3. `mkdir -p /tmp/dg-tog` and open a space there.
   1. Plugins > prism > `Enable…`: the chips offer user/project/local, with user preselected. Pick `local` and confirm. The message names scope local and `/reload-plugins`, and `jq .enabledPlugins /tmp/dg-tog/.claude/settings.local.json` shows `"prism@prism": true`.
   2. Do `Disable…` > local: `false`.
   3. Check `test -L ~/.claude/settings.json` (still a symlink) and `git -C ~/src/dotfiles diff --stat .claude/settings.json` (unchanged).
   4. `rm -rf /tmp/dg-tog`.
4. In a Claude session in `~/src/dotfiles`, toggle a plugin server (claude-mem `mcp-search`) off in `/mcp`. In dg-skills (↻), its MCP row shows "disabled for this project". Check the stored name with `jq '.projects["/home/dobraga/src/dotfiles"].disabledMcpServers' ~/.claude.json`, and report it if it is not `<server>` or `plugin:<plugin>:<server>`. Toggle it back on.
5. MCPs > connectors in the dotfiles space: the claude.ai connectors disabled there show as disabled, not failed. A Claude MCP row shows the `/mcp` hint, and `Copy /mcp` copies it.
6. Failure path: in a folder that is not a git repo, try `project` scope on a user-installed plugin. Any CLI refusal shows red with the CLI message, and nothing else changes.

## Todo
- [x] User answers Q1-Q5 and approves; orchestrator runs revu
- [x] Group A: P1, P2 (+H if Q2 = B) · B: M, D · C: V (all Verification green)
- [ ] User does live steps 1-6; log wrong effort scores in `docs/tasks/lessons.md` (pending: the user, steps in PR #4)
- [x] Update the PR #4 description (order + Builtin chip, plugin toggles, MCP limitation, "validated by build/tests only") with `gh pr edit 4` when asked
- [x] When every item is checked and PR #4 is merged, move this plan to `docs/tasks/archive/YYYY-MM-skills-order-plugin-mcp-toggle.md` in that PR

## Rollback
- Code: `git revert <commit>` on `feat/skills-maintenance` (or `git checkout HEAD~1 -- dg-skills/`), then `rm dg-skills/mods/dg-skills/toggles.js dg-skills/tests/{scan,toggles}.test.mjs` if they are uncommitted. The symlinked mod picks it up on the next start.
- Settings changed by a toggle: toggle back in the UI or run `claude plugin enable|disable <id> --scope <same scope>`. User scope can also go through `git -C ~/src/dotfiles checkout .claude/settings.json`.
- If H shipped: remove the helper; restore `~/.claude.json` from `~/.claude/backups/.claude.json.dg-skills.<ts>` only if `/mcp` cannot undo it.
