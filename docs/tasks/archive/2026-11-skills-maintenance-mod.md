# Plan: skill maintenance in Herdr (dg-loadout -> dg-skills, weekly check, auto-archive, consolidation, doctor, alerts)

## Context / why
- dotfiles `b8d6162` + `d640e43` added the engine:
  - `.claude/hooks/skill_usage.py`: record from Claude and AGY hooks, `report`, `prune [--apply names]`. State is computed from `skills/.usage.json`, pins live in `skills/.pinned`, stale at 14 d, archive at 30 d, and archiving moves a skill to `skills/.trash/<UTC-ts>/<name>/`.
  - `.claude/hooks/skill-nudge.py`: a Claude Stop hook that sends a user-only `systemMessage` after 40 tool calls or a correction.
- The **maintenance** half is missing:
  - nobody runs `report` unless `/skill-evolve` step 6 gets that far;
  - nothing shows skill state, restores from `.trash` or checks the install without a shell;
  - the AGY nudge was dropped (plan-agy-learning-loop F-b: AGY has no user-only channel; F-c: `transcriptPath` is current at Stop; F-d: hooks are sync).
- hermes-agent `agent/curator.py` (read-only, never run) is the reference:
  - what it has: a 7 d interval gate, a `paused` flag, cron-referenced skills treated as pinned, a run report under `logs/curator/`, and LLM consolidation OFF by default;
  - what we mirror: all of the above, with auto-archive and consolidation opt-in;
  - what we drop: the idle gate (our job is a cheap command).
- **Split:** the engine stays in dotfiles (it must work in Claude/AGY without Herdr). Herdr is UI, scheduler and alert surface only, and it calls `skill_usage.py` instead of re-implementing thresholds.

## Scope
- `~/src/dotfiles`, branch `master`, no commit unless asked. Leave the dirty `herdr-app/keys.json` and `.claude/hooks/notify.log.*` alone.
  - Engine: `.claude/hooks/skill_usage.py`, new `.claude/hooks/skill_doctor.py`, `.claude/hooks/skill-nudge.py`, `tests/test_skill_{usage,doctor,nudge}.py`, `.gitignore`, `.gemini/hooks.json`, `skills/skill-evolve/SKILL.md`, and the generated `~/.gemini/config/hooks.json`.
  - Rename touchpoints: `herdr-app/layouts/main-folders.json`, `herdr-app/README.md`.
- `~/src/herdr-mods`, new branch `feat/skills-maintenance` off `main` (create it before the first edit):
  - `dg-loadout/` renamed to `dg-skills/`, and `dg-inbox/`;
  - `tools/tasks/` (new `own` subcommand) and `install.sh`;
  - the rename touchpoints listed in D1, and this plan.
- Runtime data (not in git): `skills/.maintenance.log`, `skills/.maintenance.json`, `~/.local/state/skill-learning/nudges/`, the `dg-skills.*` tasks in `~/.config/herdr-app/data/tasks/tasks.json`, and the mod symlink `~/.config/herdr-app/mods/dg-skills`.

## Non-goals
- No new tab, panel, `dg-tabs` button or layout block. Only the existing block's `mod` value changes.
- No silent change to skills: consolidation never applies without the user's yes, and auto-archive is off by default.
- No Antigravity in-chat nudge (no user-only channel), no `dg-settings` section, no preview re-shoot.

## Design decisions
**D1. Rename `dg-loadout` -> `dg-skills`, and add the maintenance UI as a section of its Skills screen.**
- The mod now manages skills, not only lists them. MCPs and Plugins stay as they are. The panel title and button label become "Skills".
- The internal layout block and panel id stays `loadout`, so remembered panels and `workspace.panels` keep working.
- Touchpoints, all owned by task R:
  - in herdr-mods: `git mv dg-loadout dg-skills`, then `mods/dg-skills/mod.json` (title), `dg-skills/README.md` and `RECIPE.md`, `dg-tabs/mods/dg-tabs/main.js` l. 466 (label, `mods/dg-skills/loadout.svg`), `dg-tabs/README.md` and `RECIPE.md`, root `README.md` (l. 7, 25, 68-72), `dg-workbench-layout/README.md` and `RECIPE.md`, `dg-file-view/RECIPE.md` l. 69, the `dg-tasks/mods/dg-tasks/main.js` l. 96 comment, `tools/crop.py`, `tools/demo/shoot.sh`, `tools/slides/slides.json`;
  - in dotfiles: `herdr-app/layouts/main-folders.json` l. 180 (`"mod": "dg-skills"`) and `herdr-app/README.md` l. 19 and 69, then `tools/sync-setup.sh && tools/sync-layout.sh` regenerates `setup/` and `dg-workbench-layout/`;
  - on this machine: `./install.sh --uninstall dg-loadout && ./install.sh dg-skills` (task I).
- Read-only note, updated: *dg-skills never edits files itself. Maintenance actions run `skill_usage.py`, and its tasks are synced through `herdr-tasks own`.*

**D2. Engine contract (E1). JSON on stdout. Without `--json` the text output is unchanged.**
- `report --json` -> `{"v":1,"skills_dir","generated_at","stale_days","archive_days","auto_archive","skills":[{"name","uses","last_used"|null,"first_seen","age_days","state"}],"trash":[{"id":"<UTC-ts>/<name>","name","archived_at"}]}`.
  - `state` is one of `active|stale|archive|pinned|scheduled`.
  - `trash` lists only `^\d{8}T\d{6}Z$/<NAME_RE>/SKILL.md`; other dirs are ignored.
- `prune` semantics:
  - `--apply` without names still moves only archive-due skills;
  - **`--apply name...` moves any installed skill**, active or stale too, but refuses `pinned` ("unpin first") and `scheduled` ("referenced by a scheduled task");
  - `--reason TEXT` is copied into the log;
  - `--json` -> `{"candidates","moved":[{"name","id"}],"skipped":[{"name","why"}]}`.
- **`prune --auto`** (the weekly job):
  - always logs a `check` line (`stale`, `archive_due`, `doctor_fail`);
  - when `auto_archive` is on, it also moves the archive-due skills and logs `{"event":"archive","auto":true,"moved":[{name,id}]}`;
  - pinned and scheduled skills are never candidates.
- New `config auto_archive on|off` writes `skills/.maintenance.json` (default off, gitignored).
- New `restore <id>`: refuses a bad id or an existing `skills/<name>`. It re-seeds the usage entry, so the skill gets a fresh 30-day grace.
- New `pin <name>` / `unpin <name>`: they rewrite `.pinned` and keep its comments; a missing file starts from `DEFAULT_PINS`.
- New `doctor [--json]` delegates to `skill_doctor.py` (D6).
- **Scheduled exemption:**
  - a skill is `scheduled` when `/<name>` or `skills/<name>/` (token-bounded) appears in a task **that has a schedule** (paused ones included), in the files of `SKILL_PROTECT_FILES` (`:`-separated, default `~/.config/herdr-app/data/tasks/tasks.json`);
  - a missing file means no exemption, never an error.
- **Log:** `skills/.maintenance.log` (JSONL, gitignored) gets `check`, `archive`, `restore`, `pin`, `unpin` and `config` lines. Writes happen under `.usage.lock`, and the file keeps its last 200 lines. Plain `report --json` never logs.

**D3. Tasks the mod owns, synced on install and update, removed on uninstall.**
- Herdr has no per-mod install hook. The lifecycle is `install.sh` (`link_mod` / `uninstall_all`), and `git pull` updates a linked mod without re-running it. So:
  1. New `herdr-tasks own <owner> <file>` (tools/tasks):
     - reads `{"folder":"@*","tasks":[...]}` and upserts each task under `folders[folder]`;
     - every id must start with `<owner>.`, and ids with that prefix that are no longer in the file are removed;
     - managed fields (name, kind, command, prompt, agent, permission, workspace) are overwritten, while user fields (`schedule`, `paused`, `catchUpMinutes`) are kept once the task exists;
     - the write is atomic (`setPaused` pattern) and skipped when nothing changed;
     - `own <owner> --remove` deletes them all.
  2. `install.sh`:
     - after `install_tasks`, for each linked mod with `mods/<name>/tasks.json`, it runs `herdr-tasks own <name> <file>`, or warns when bun or herdr-tasks is missing;
     - `uninstall_all` runs `own <name> --remove`.
  3. `dg-skills` runs the same idempotent `own` on init, so a `git pull` updates the tasks on the next Herdr start.
- The tasks, in `dg-skills/mods/dg-skills/tasks.json`:
  - `dg-skills.weekly`: command `~/.claude/hooks/skill_usage.py prune --auto`, cron `0 9 * * 1`, `catchUpMinutes` 1440;
  - `dg-skills.consolidate`: a prompt task (claude, `permission: read-only`, `workspace: root`, **no schedule**). Its prompt says: "follow /skill-evolve § Consolidate: propose merges of near-duplicate skills from `skill_usage.py report --json` and their SKILL.md; edit nothing."
- Pause and edit stay in dg-tasks (hermes `paused` = herdr-tasks Pause).
- Superseded in part by plan-skills-maintenance-fixes: `dg-skills.consolidate` is a command task running `claude -p` with `--tools Read,Grep,Glob --strict-mcp-config` (no permission or workspace), because the runner refuses claude read-only outside a worktree.

**D4. Consolidation: opt-in, user-triggered, reviewed (hermes default OFF).**
- It runs only from the "Propose consolidation" button (`herdr-tasks run dg-skills.consolidate`) or from dg-tasks.
- The read-only agent writes a proposal (umbrella, absorbed skills, the rules moved, evidence) as the run output, and the Inbox shows the run.
- Applying happens in a chat with `/skill-evolve`. A new § Consolidate (E3) asks for the user's yes per merge. Each merge edits the umbrella, which shows as a git diff because dotfiles tracks skills. The absorbed skills are archived with `prune --apply <name> --reason "consolidated into X"`, so `.trash` is the backup and `restore` undoes it.
- Superseded in part by plan-skills-maintenance-fixes: consolidate is a command task running `claude -p --tools Read,Grep,Glob --strict-mcp-config` on the report, not a read-only agent; the button reports failed, running or done from `herdr-tasks history`.

**D5. Nudge markers (E2). The hook side is tiny and fails open.**
- Location: `~/.local/state/skill-learning/nudges/<tool>-<safe-session>.json` (`SKILL_NUDGE_DIR` overrides it for tests).
- Content: `{"v":1,"tool":"claude|agy","session","cwd","calls","corrections","why","at"}`, written atomically when the nudge fires, and deleted by the producer once it sees a new skill-evolve review. Consumers only read.
- Claude: the `systemMessage` stays as it is, and the marker is added.
- AGY: `skill-nudge.py --agy` runs on **Stop**. It scans `transcriptPath` (agy-plan D3/F-c) and always prints exactly `{}`.

**D6. Doctor.** `skill_doctor.py` returns `{"checks":[{"id","status":"pass|warn|fail","detail","fix"}]}` and exits 1 on any fail. Herdr checks are warn-only and skipped when `~/.config/herdr-app` is absent. The checks:
- `claude-hooks`: `~/.claude/settings.json` has `skill_usage.py record` on PostToolUse `Skill` and on UserPromptSubmit, and `skill-nudge.py` on Stop.
- `agy-hooks`: `skill-learning` in `~/.gemini/config/hooks.json` has `record --agy` on PostToolUse and PreInvocation and `skill-nudge.py --agy` on Stop, and is not `enabled:false`.
- `scripts`: `skill_usage.py`, `skill_doctor.py` and `skill-nudge.py` exist and are executable through `~/.claude/hooks/` and `~/.gemini/hooks/`.
- `skills-links`: `~/.claude/skills` and `~/.gemini/skills` resolve to `skills_dir()`.
- `data`: `.pinned`, `.usage.json` and `.maintenance.json` parse (missing = warn); `.trash` and the nudge dir are writable or can be created.
- `tasks`: a scheduled task runs `skill_usage.py prune --auto`.
- `inbox`: `mods/dg-inbox` exists and `sources.skills` is not false.
- `mod`: `mods/dg-skills` is linked and no stale `mods/dg-loadout` link is left.
- Superseded in part by plan-skills-maintenance-fixes: a missing `.maintenance.json` is no longer a warning (the engine applies defaults); a malformed one still fails.

**D7. dg-skills Skills screen.**
- A collapsible **MAINTENANCE** section sits above the list:
  - collapsed, one line: state counts (a click filters the list), the age of the last weekly check, auto-archive on/off, and a doctor dot;
  - expanded: doctor rows with fix hints, an auto-archive toggle (`config`), a "Propose consolidation" button, and the last 10 log lines.
- Global skill rows whose folder is `<skills_dir>/<name>` (through `~/.claude/skills` or `~/.gemini/skills`) get a state badge plus uses and last used.
- The ⓘ details get Pin/Unpin and Archive (second click confirms; disabled with "unpin first" when pinned, and with "used by a scheduled task" when scheduled).
- An **ARCHIVED (n)** group at the end lists the trash with Restore.
- Shown only on the local machine (not `on`) and when `~/.claude/hooks/skill_usage.py` exists. The pure logic lives in `usage.js`.
- It honours `shared("loadout.tab")` = `{tab:"skills", section:"maintenance", seq}`.

**D8. Alerts = a `skills` source in dg-inbox (confirmed).** Polled every 30 s; setting `sources.skills` (default true); chip `Skills`. Rows, all in REVIEW:
- each marker within `retentionDays` -> `SKILL-EVOLVE` (`<cwd basename> · <tool>`, "N tool calls, M corrections since the last review: run /skill-evolve"), id `tool:session:at`;
- each log `check` with a non-empty `archive_due` -> `SKILLS`, "N skills ready to archive: a, b";
- each `archive` with `auto:true` -> `SKILLS`, "Auto-archived a, b. Restore: Skills > Archived, or `skill_usage.py restore <id>`";
- a `check` with `doctor_fail > 0` -> `SKILLS`, "Skill doctor: N failing".
- Superseded in part by plan-skills-maintenance-fixes: the ready-to-archive row comes only from the latest check, minus names moved by a later archive or pinned by a later pin; the nudge kind is `EVOLVE` (was `SKILL-EVOLVE`).

A click runs `layout.select {stack:"panel-body", child:"loadout"}` plus the shared key from D7. Each new row raises a toast unless `notify` is `off`, never on the first scan. The Inbox writes neither the markers nor the log.

## Open questions (recommended answer first)
1. **Name:** *Rec: `dg-skills`, panel label "Skills", internal block and panel id kept as `loadout`.* Alternative: rename the id too, which means editing the dg-tabs enabled list and resets remembered panels.
2. **Upsert vs user edits:** *Rec: managed fields are overwritten; `schedule`, `paused` and `catchUpMinutes` are kept once the task exists.* Alternative: overwrite everything, which undoes a cron the user changed in dg-tasks on every start.
3. **Explicit archive of a skill used by a scheduled task:** *Rec: refuse, like pinned.* Alternative: allow it with a confirm, but the next run of that task loses the skill.
4. **Consolidation apply path:** *Rec: proposal from a read-only task, then apply in chat via `/skill-evolve` with a yes per merge.* Alternative: a second `edit`-permission task applies an approved proposal unattended.

## Task Table
| task | effort | model | owns (files) | depends on | group |
|---|---|---|---|---|---|
| E1 `skill_usage.py` per D2: `--json`, new prune semantics, `--auto`, `--reason`, `config`, `restore`, `pin`/`unpin`, scheduled exemption, log, `doctor` dispatch (lazy import). Tests: each subcommand, pinned/scheduled refusals, auto on and off, bad or colliding restore id, odd `.trash` dirs, comment-preserving pin, text output unchanged. `.gitignore` += `.maintenance.log`, `.maintenance.json` | high | mid | dotfiles `.claude/hooks/skill_usage.py`, `tests/test_skill_usage.py`, `.gitignore` | - | A |
| E2 `skill-nudge.py` per D5: Claude marker write/delete; `--agy` Stop branch printing `{}`. Tests on a synthetic AGY transcript: threshold, correction only in `<USER_REQUEST>`, 3 boundary forms, no repeat, marker removed after a review, fail-open | med | mid | dotfiles `.claude/hooks/skill-nudge.py`, `tests/test_skill_nudge.py` | - | A |
| E4 `skill_doctor.py` per D6 (`run(home) -> checks`, `main`) + tests against a fake HOME (each check pass/warn/fail, Herdr absent = skipped) | med | mid | dotfiles `.claude/hooks/skill_doctor.py`, `tests/test_skill_doctor.py` | - | A |
| E3 Add `"Stop":[{"type":"command","command":"~/.gemini/hooks/skill-nudge.py --agy","timeout":5}]` to `skill-learning`; run `python3 .gemini/merge_hooks.py .gemini/hooks.json ~/.gemini/config/hooks.json`. skill-evolve: § Consolidate (D4), step 6 names the dg-skills Maintenance section and `doctor`, "When to run" names the AGY marker shown in the Inbox | med | mid | dotfiles `.gemini/hooks.json`, `skills/skill-evolve/SKILL.md`, `~/.gemini/config/hooks.json` (generated) | E1, E2, E4 | B |
| T1 `herdr-tasks own <owner> <file>` / `--remove` per D3 (pure `syncOwned(store, owner, spec)` in `tasks.ts`, CLI in `cli.ts`, header usage line) + tests: upsert, idempotent no-write, user fields kept, stale owned ids removed, foreign ids untouched, `--remove` | med | mid | `tools/tasks/src/tasks.ts`, `tools/tasks/src/cli.ts`, `tools/tasks/test/own.test.ts` | - | C |
| R Rename `dg-loadout` -> `dg-skills`, every touchpoint in D1 (both repos), then run the two sync scripts. No behaviour change | low | cheap | `dg-loadout/`->`dg-skills/` (all files), `dg-tabs/mods/dg-tabs/main.js`, `dg-tabs/README.md`, `dg-tabs/RECIPE.md`, `README.md`, `dg-workbench-layout/**`, `setup/main-folders.json`, `dg-file-view/RECIPE.md`, `dg-tasks/mods/dg-tasks/main.js`, `tools/crop.py`, `tools/demo/shoot.sh`, `tools/slides/slides.json`; dotfiles `herdr-app/layouts/main-folders.json`, `herdr-app/README.md` | - | C |
| M1 `dg-skills/mods/dg-skills/usage.js` (pure: parse report, doctor, prune and log JSON; match skill rows to report entries; D7 badges and groups; age labels; button enablement) + `dg-skills/tests/usage.test.mjs`; `dg-skills/mods/dg-skills/tasks.json` (D3) | med | mid | `dg-skills/mods/dg-skills/usage.js`, `dg-skills/mods/dg-skills/tasks.json`, `dg-skills/tests/usage.test.mjs` | R, E1, E4 | D |
| M3 dg-inbox `skills` source (D8): row builder in `items.js`, polling/click/toast in `main.js`, `sources.skills` default, `Skills` chip; `tests/skills.test.mjs`; README/RECIPE | med | mid | `dg-inbox/mods/dg-inbox/items.js`, `dg-inbox/mods/dg-inbox/main.js`, `dg-inbox/tests/skills.test.mjs`, `dg-inbox/README.md`, `dg-inbox/RECIPE.md` | E1, E2 | D |
| I `install.sh` per D3 (sync `own` after `install_tasks`, `--remove` on uninstall, warn without bun); then on this machine `./install.sh --uninstall dg-loadout && ./install.sh dg-skills` | low | mid | `install.sh`; machine: `~/.config/herdr-app/mods/dg-{loadout,skills}` links, `dg-skills.*` tasks in `tasks.json` | T1, R | D |
| M2 dg-skills Maintenance section, row badges and actions, Archived group, `own` on init, `loadout.tab` key (D7); README/RECIPE (updated read-only note, programs run, tasks owned) | high | mid | `dg-skills/mods/dg-skills/main.js`, `dg-skills/README.md`, `dg-skills/RECIPE.md` | M1, I | E |
| V verify: run every Verification command, send failures to the owner | low | cheap | read-only | E1-E4, T1, R, M1-M3, I | F |

## Verification (V runs all; owner in brackets)
Fixture: `d=$(mktemp -d); mkdir $d/demo; printf -- '---\nname: demo\n---\n' > $d/demo/SKILL.md; S=~/src/dotfiles/.claude/hooks/skill_usage.py; E="env SKILLS_DIR=$d SKILL_PROTECT_FILES=/nonexistent"; O="SKILL_STALE_DAYS=0 SKILL_ARCHIVE_DAYS=0"`.
- `cd ~/src/dotfiles && python3 -m unittest discover -s tests -p 'test_skill_*.py'` [E1, E2, E4]; `python3 -m unittest discover -s tests` [E3]; `uvx ruff check .claude/hooks/skill_usage.py .claude/hooks/skill_doctor.py .claude/hooks/skill-nudge.py` [E1, E2, E4]
- `$E $S report --json | jq -e '.v==1 and .skills[0].state=="active" and .auto_archive==false'`; `$E $S report | head -1 | grep -q '^skill '` [E1]
- Explicit archive of an active skill: `id=$($E $S prune --apply demo --json | jq -r '.moved[0].id'); $E $S restore "$id" --json | jq -e '.restored=="demo"'; test -f $d/demo/SKILL.md` [E1]
- Pinned refused: `$E $S pin demo && $E $S prune --apply demo --json | jq -e '.moved==[] and (.skipped[0].why|test("unpin"))' && $E $S unpin demo && grep -q '^#' $d/.pinned` [E1]
- Scheduled: `t=$(mktemp); echo '{"folders":{"@*":[{"id":"x","name":"x","kind":"prompt","prompt":"/demo now","schedule":{"cron":"0 9 * * 1"},"paused":true}]}}' > $t; SKILLS_DIR=$d SKILL_PROTECT_FILES=$t $O $S report --json | jq -e '.skills[0].state=="scheduled"'` [E1]
- Auto off, then on: `$E $O $S prune --auto --json | jq -e '.moved==[]'; tail -1 $d/.maintenance.log | jq -e '.event=="check"'; $E $S config auto_archive on; $E $O $S prune --auto --json | jq -e '.moved[0].name=="demo"'; tail -1 $d/.maintenance.log | jq -e '.event=="archive" and .auto==true'` [E1]
- `h=$(mktemp -d); HOME=$h $S doctor --json | jq -e '(.checks|length)>=8 and any(.checks[]; .status=="fail")'; test "$(HOME=$h $S doctor >/dev/null; echo $?)" = 1` [E4]
- `n=$(mktemp -d); printf '{"session_id":"t","transcript_path":"/nonexistent","stop_hook_active":false}' | SKILL_NUDGE_DIR=$n ~/src/dotfiles/.claude/hooks/skill-nudge.py; echo rc=$?` prints only `rc=0` [E2]
- `printf '{"conversationId":"c","hookEventName":"Stop","transcriptPath":"/nonexistent"}' | ~/src/dotfiles/.claude/hooks/skill-nudge.py --agy; echo rc=$?` prints `{}` then `rc=0` [E2]
- `cd ~/src/dotfiles && jq -e '.["skill-learning"].Stop[0].command=="~/.gemini/hooks/skill-nudge.py --agy"' .gemini/hooks.json && jq -e '.["skill-learning"].Stop and .["orca-status"]' ~/.gemini/config/hooks.json && grep -q '## .*Consolidate' skills/skill-evolve/SKILL.md` [E3]
- `cd ~/src/herdr-mods/tools/tasks && bun test` [T1]; `x=$(mktemp -d); for i in 1 2; do HERDR_TASKS_DATA=$x bin/herdr-tasks own dg-skills ../../dg-skills/mods/dg-skills/tasks.json; md5sum $x/tasks.json; done` prints the same hash twice, `jq -e '[.folders["@*"][].id]|sort==["dg-skills.consolidate","dg-skills.weekly"]' $x/tasks.json`, then `HERDR_TASKS_DATA=$x bin/herdr-tasks own dg-skills --remove && jq -e '.folders["@*"]|length==0' $x/tasks.json` [T1, M1]
- `cd ~/src/herdr-mods && test ! -e dg-loadout && test -f dg-skills/mods/dg-skills/mod.json && ! grep -rIl 'dg-loadout' --exclude-dir=.git --exclude-dir=docs . && grep -c '"mod": "dg-skills"' setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json ~/src/dotfiles/herdr-app/layouts/main-folders.json` (1 each) [R]
- `cd ~/src/herdr-mods && bun test dg-skills/tests` [M1]; `bun test dg-inbox/tests` [M3]; `bun test */tests/` [M2]
- `herdr-app check dg-skills/mods/dg-skills` [M2]; `herdr-app check dg-inbox/mods/dg-inbox` [M3]; `herdr-app check dg-tabs/mods/dg-tabs` [R]
- `test -L ~/.config/herdr-app/mods/dg-skills && test ! -e ~/.config/herdr-app/mods/dg-loadout && jq -e '[.folders["@*"][]|select(.id|startswith("dg-skills."))]|length==2' ~/.config/herdr-app/data/tasks/tasks.json` [I]
- `~/.claude/hooks/skill_usage.py doctor --json | jq -e '[.checks[]|select(.status=="fail")]|length==0'` (real install) [E3, I]
- `git -C ~/src/herdr-mods branch --show-current` is `feat/skills-maintenance`; in both repos `git status --short` lists only owned files, plus the pre-existing untracked files (dotfiles: `herdr-app/keys.json`, `notify.log.*`; herdr-mods: `docs/tasks/plan-orca-top5.md`) [M2, E3]

Mods: validated by build/tests only, NOT tested live. Live steps for the user (open the Inbox panel once first, because a mod starts on first show):
1. The panel button reads "Skills". The MAINTENANCE line shows counts that match `skill_usage.py report`, and the doctor dot is green (expand it: no fail rows).
2. Pin a stale skill: its badge becomes pinned and `grep -x <name> ~/.claude/skills/.pinned` matches. Archive on it is disabled ("unpin first"). Unpin it.
3. `mkdir ~/.claude/skills/zz-test && printf -- '---\nname: zz-test\ndescription: test\n---\n' > ~/.claude/skills/zz-test/SKILL.md`. Refresh: zz-test is active. Archive it (two clicks): it moves to ARCHIVED (`ls ~/.claude/skills/.trash/*/zz-test`). Restore brings it back.
4. Auto-archive:
   1. Turn the toggle on, then set `"zz-test":{"uses":0,"first_seen":"2026-01-01T00:00:00Z"}` in `.usage.json` (jq to a tmp file, then mv).
   2. In Tasks, Run now on "dg-skills.weekly": zz-test moves to `.trash`, and Inbox shows "Auto-archived zz-test …" with a toast. The click opens Skills > Maintenance.
   3. Turn the toggle off, then `rm -rf ~/.claude/skills/zz-test ~/.claude/skills/.trash/*/zz-test`.
5. Click "Propose consolidation": the run appears in Inbox > Tasks, and its output is a proposal. `git -C ~/src/dotfiles status --short skills/` is unchanged.
6. `hc run --bg --name nudge-c --cwd /tmp -- env SKILL_NUDGE_CALLS=3 claude`, then `hc send nudge-c "run pwd, ls, date and whoami as separate commands"`.
   - A `claude-*.json` marker appears in `~/.local/state/skill-learning/nudges/`, plus an Inbox SKILL-EVOLVE row and a toast.
   - After `hc send nudge-c "/skill-evolve"` and that turn, the marker is gone.
7. Same with `-- env SKILL_NUDGE_CALLS=3 ~/.local/bin/agy` (name `nudge-a`): an `agy-*.json` marker appears, the AGY TUI shows no warning, and the `hc` status is not `error`. Then `hc kill nudge-c; hc kill nudge-a`.
8. `./install.sh --uninstall dg-skills`: the `dg-skills.*` tasks are gone from Tasks. `./install.sh dg-skills` brings them back.

## Todo
- [x] User answers Q1-Q4 and approves; orchestrator runs revu again
- [x] Create branch `feat/skills-maintenance` in herdr-mods
- [x] Group A: E1, E2, E4 · B: E3 · C: T1, R · D: M1, M3, I · E: M2 · F: V (all Verification green)
- [ ] User does live steps 1-8; log any wrong effort score in `docs/tasks/lessons.md` (pending: the user, steps in PR #4)
- [x] PR for herdr-mods; dotfiles commit only when asked
- [x] Move this plan to `docs/tasks/archive/YYYY-MM-skills-maintenance-mod.md` in the same PR once merged

## Rollback
- herdr-mods:
  1. `./install.sh --uninstall dg-skills` (this also removes the `dg-skills.*` tasks);
  2. `git checkout main`;
  3. `./install.sh dg-loadout dg-inbox`.
- dotfiles:
  1. `git checkout .claude/hooks/ tests/ .gitignore .gemini/hooks.json skills/skill-evolve/SKILL.md herdr-app/layouts/main-folders.json herdr-app/README.md`, then `rm .claude/hooks/skill_doctor.py tests/test_skill_doctor.py`.
  2. `merge_hooks.py` never deletes keys, so also run `jq 'del(.["skill-learning"].Stop)'` on `~/.gemini/config/hooks.json` (to a tmp file, then mv), or set `"enabled": false` on the key.
- Data:
  - `rm -rf ~/.local/state/skill-learning`.
  - `skills/.maintenance.{log,json}` can stay: with auto-archive off they do nothing.
  - Archived skills stay in `skills/.trash/<ts>/<name>`; bring them back with `skill_usage.py restore <id>` or `mv`.
  - Without `--json`, the engine CLI output is unchanged.
