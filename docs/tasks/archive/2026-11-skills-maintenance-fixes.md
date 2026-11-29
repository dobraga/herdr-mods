# Plan: skills maintenance fixes (consolidate never runs, Inbox rows, doctor warn, doc truth)

## Context / why
A live verification run and a V pass of PR #4 found these:
1. **Consolidate never runs.** `dg-skills.consolidate` (claude, `read-only`, `workspace: root`) fails in 0 s with `claude has no reliable read-only mode…` (history 2026-11-29T13:56). `exec.ts` l.124-128 refuses read-only prompt steps outside a worktree for agents with `reliableReadOnly:false`, and `agents.ts` sets that for claude. On top of that, `consolidate()` (main.js l.240) treats exit 0 of the detached `herdr-tasks run` (it only means `{"started":true}`) as success.
   - Root cause: plan D3 picked a task shape the runner refuses by design, and nothing checks owned task specs against the runner's rules.
   - Facts checked read-only:
     - `@*` tasks run from `$HOME` (`parseTasks`), and `$HOME` is not a git repo (`git -C ~ rev-parse` fails). So `workspace: worktree` fails in `createWorktree` ("not inside a git repository").
     - The skills live at `~/.claude/skills -> ~/src/dotfiles/skills`, outside any worktree, so a worktree would not protect them anyway.
     - claude 2.1.332 has `--tools <list>` ("built-in tools to make available") and `--strict-mcp-config`.
2. **Badge cramped.** `SKILL-EVOLVE` (12 chars) wraps in dg-inbox's shared `w(64)` badge (main.js l.466). The other kinds are at most 9 chars (`QUESTIONS`).
3. **Stale "ready to archive" row.** `skillItems` (items.js l.190-195) makes a row from **every** `check` event in the retention window. A later archive (auto or manual) or a newer check never clears it.
4. **Doctor warns after pin.** The `data` check (skill_doctor.py l.143-147) warns `.maintenance.json missing`. But the engine treats a missing file as `{}` (`maint_config`, defaults apply: auto-archive off). Only `config` creates the file. The warning contradicts the engine, so a pin cannot clear it.
5. **Doc mismatches** in dg-skills: README l.83 says claude must be on PATH (`locateClaude` falls back to `~/.local/bin/claude`). README l.54 and RECIPE l.19 say "tooltip/tip" (the code renders a visible dim line, main.js l.427). RECIPE l.20 says "an `enabled` or `disabled` badge" (only `disabled` is rendered). README l.61 and RECIPE l.44 omit that the `/mcp` hint, `Copy /mcp` (l.439) and the plugin toggle (`canToggle`, l.597) show on the local machine only.
6. **Extras.**
   - A running Herdr keeps the old dg-loadout code until the layout is switched (main, then main-folders) or Herdr restarts. Document it, no code change.
   - The `auto-archive off ● 1 warning` wrap is a follow-up: fix 4 removes that warning, so recheck it first.

## Scope
- `~/src/herdr-mods`, branch `feat/skills-maintenance` (PR #4); do not switch branches.
  - Leave alone: `dg-file-view/mods/dg-file-view/main.js`, `docs/tasks/plan-orca-top5.md`, and the uncommitted order/toggle work (`toggles.js`, `scan.js`, their tests; main.js changes are kept and built on).
  - Files: `dg-skills/mods/dg-skills/{tasks.json,usage.js,main.js}`, `dg-skills/tests/usage.test.mjs`, `dg-skills/{README,RECIPE}.md`, `dg-inbox/mods/dg-inbox/items.js`, `dg-inbox/tests/skills.test.mjs`, `dg-inbox/{README,RECIPE}.md`, `tools/tasks/src/exec.ts`, new `tools/tasks/test/owned_specs.test.ts`, `docs/tasks/plan-skills-maintenance-mod.md` (amend D3/D4/D6/D8), new `docs/tasks/lessons.md`, this plan.
- `~/src/dotfiles`, `master`, no commit unless asked. Files: `.claude/hooks/skill_doctor.py`, `tests/test_skill_doctor.py`. Leave alone: `herdr-app/keys.json`, `.claude/hooks/notify.log.*`. `skills/skill-evolve/SKILL.md` § 7 ("the read-only dg-skills.consolidate proposal") stays true, so no edit.
- Runtime: on the next dg-skills start (or `./install.sh dg-skills`), `herdr-tasks own` rewrites the managed fields of `dg-skills.consolidate` in the live `tasks.json`. It drops `prompt/agent/permission/workspace`, sets `kind/command`, and keeps `paused`/`schedule`.

## Non-goals
- No runner-wide change to claude's read-only mode (Q1-C is a follow-up plan). No badge-column resize. No Inbox call to `report`. No consolidation schedule or model choice.

## Design decisions
**D1. Consolidate is a command task running a tool-restricted claude (Q1).**
- `tasks.json`: `kind: "command"`, no agent/permission/workspace/schedule, name unchanged. The `command` (JSON-escaped):
  `r=$(~/.claude/hooks/skill_usage.py report --json) || exit 1; printf '%s\n' "$r" | PATH="$HOME/.local/bin:$PATH" claude -p '<prompt>' --tools Read,Grep,Glob --strict-mcp-config --output-format text`.
- The prompt, single-quoted (no apostrophes, `$` or backticks), says:
  - stdin is the report;
  - read `~/.claude/skills/skill-evolve/SKILL.md` § 7 Consolidate and the listed skills' SKILL.md (skip `.trash`);
  - propose merges (umbrella, absorbed, rules moved, evidence) in Markdown;
  - edit nothing, because applying happens in a chat with /skill-evolve.
- Why it is read-only: the session has no Edit/Write/Bash/MCP tools at all. That is enforced by the CLI, not asked for in the prompt. `|| exit 1` makes a broken engine fail the run (no pipefail in `sh`).
- Cost: one claude call per click. No worktree, nothing to clean up.
- Output: the run's `tail` (last 50 lines) plus the full Markdown at `~/.local/state/herdr/tasks/runs/<run_id>.md` (`output_file`). The Inbox shows the run as a TASK row (done = NEW FOR YOU, auto-seen after 5 s; failed = NEEDS YOU NOW). A click opens the Tasks panel, where the run's document can be opened. D4 stays true ("proposal as the run output"); only "read-only agent" becomes "claude limited to Read/Grep/Glob".

**D2. Truthful button.**
- `consolidate()` runs `herdr-tasks run dg-skills.consolidate` (detached). It then polls `herdr-tasks history --json --task dg-skills.consolidate --limit 1` up to 4 × 1.5 s (`cx.sleep`; `act` passes its spawn `cx` to `fn`).
- A pure `consolidateOutcome(runs, sinceMs)` in usage.js only counts a run whose `started` ≥ the click time. It returns:
  - failed: `Consolidation failed: <error | tail line | exit N>` (red);
  - done: `Consolidation proposal ready: Inbox > Tasks`;
  - running: `Consolidation running (takes a few minutes); the proposal appears in Inbox > Tasks. Nothing is changed.`;
  - nothing yet: `Started; no run recorded yet: check Inbox > Tasks`.
- A non-zero exit of `run` still shows `Could not start it: …`.

**D3. Recurrence guard (Q2).**
- Extract the refusal in `executeTask` into a pure `readOnlyRefusal(task, steps): string | null`; `executeTask` calls it, so behaviour is unchanged.
- `owned_specs.test.ts` loads every `*/mods/*/tasks.json` in the repo and asserts each task gets `null`. It would have failed on the old spec.
- Lesson in `docs/tasks/lessons.md`: "A task spec a mod owns must pass the runner's rules: run it once (`herdr-tasks run <id> --wait`) before calling it done."

**D4. Inbox badge (Q3).** The kind becomes `EVOLVE` (6 chars). Keys stay `skill-…`, so seen and dismissed state survive. The toast reads `EVOLVE: <folder> · <tool>`.

**D5. Stale rows (Q4).**
- Only the **latest** `check` event yields rows (both ready-to-archive and doctor).
- Its `archive_due` names minus any name in a **later** `archive` event's `moved` (auto or manual) or a later `pin` event. If no names remain, there is no row.
- The key stays `skills-due-<at>`, so it does not toast again.
- Auto-archive rows are unchanged. The Maintenance section stays the live view.

**D6. Doctor.**
- A missing `.maintenance.json` is not a finding, because the engine applies defaults. A malformed one still fails. `.usage.json` and `.pinned` missing stay warn.
- Fix text: "created on first record/pin; run skill_usage.py report to seed .usage.json".
- Rejected: creating the file on first use. That writes a file only to silence a check, and pin would touch a config it does not use.
- Effect: the weekly `doctor_fail` count is unchanged (warns never counted), and the mod's dot turns green.

**D7. Docs truth.**
- README/RECIPE: fix 5a-d; describe D1 and D2.
- Add a "Watch out" line: after the rename or an update, a running Herdr keeps the old mod code until you switch the layout (main, then main-folders) or restart Herdr.
- Amend plan-skills-maintenance-mod D3/D4/D6/D8 with one line each: "superseded by plan-skills-maintenance-fixes".

## Open questions (recommended answer first)
1. **Consolidate fix:** *Rec D1: a command task with `claude --tools Read,Grep,Glob --strict-mcp-config`. It touches one file and is read-only by construction.*
   - A: `workspace: worktree`. It fails here (`@*` runs in `$HOME`, not a repo), it does not protect `~/.claude/skills`, and it leaves a branch per run.
   - B: `edit` permission plus "edit nothing" in the prompt. That is `acceptEdits` on the skills dir, against "no silent change to skills".
   - C: in `agents.ts`, map claude read-only to `--tools Read,Grep,Glob` and set `reliableReadOnly:true`. This fixes the root cause in the runner, but it reverses a verified design and its tests (exec.test l.41) and changes Inbox `ask`. Do it as a follow-up plan with a live probe.
2. **Guard (D3):** *Rec yes: a small refactor plus one test.* Alt: the lessons.md line only.
3. **Badge label:** *Rec `EVOLVE`.* Alts: `SKILLS` (merges with the maintenance kind), or widen to `w(76)` (shifts the text column of every row: asks, PR, tasks).
4. **Stale rule:** *Rec D5.* Alt: the Inbox runs `report --json` every 30 s (couples Inbox to the engine, adds a 30 s exec).

## Task Table
| task | effort | model | owns (files) | depends on | group |
|---|---|---|---|---|---|
| C Bug 1 (D1, D2): tasks.json consolidate → command; `consolidateOutcome` in usage.js; main.js `consolidate()` poll + `act` passing `cx` to `fn`. Tests: tasks.json shape (kind command, `--tools Read,Grep,Glob`, `--strict-mcp-config`, `\|\| exit 1`, no agent/permission/workspace/schedule, weekly unchanged); outcome failed/done/running/none, older run ignored, junk input never throws | med | mid | `dg-skills/mods/dg-skills/{tasks.json,usage.js,main.js}`, `dg-skills/tests/usage.test.mjs` | - | A |
| I Bugs 2, 3 (D4, D5): kind `EVOLVE`; latest-check rule. Tests: latest check only; later manual or auto archive removes names; later pin removes a name; partial list; archive before the check ignored; doctor row only from the latest check. Update the l.36 test; dg-inbox README l.52 / RECIPE l.69-70 | med | mid | `dg-inbox/mods/dg-inbox/items.js`, `dg-inbox/tests/skills.test.mjs`, `dg-inbox/README.md`, `dg-inbox/RECIPE.md` | - | A |
| H Bug 4 (D6) in dotfiles: drop the `.maintenance.json` missing warn, new fix text. Test: missing = pass, malformed = fail, `.usage.json` missing still warn | low | cheap | dotfiles `.claude/hooks/skill_doctor.py`, `tests/test_skill_doctor.py` | - | A |
| G Guard (D3): `readOnlyRefusal` extracted (no behaviour change) + `owned_specs.test.ts` | low | mid | `tools/tasks/src/exec.ts`, `tools/tasks/test/owned_specs.test.ts` | C | B |
| D Docs (D7, 5a-d, 6b, D1 wording at README l.70/84 and RECIPE l.50/62/75/128), plan amendments, lessons.md | low | cheap | `dg-skills/README.md`, `dg-skills/RECIPE.md`, `docs/tasks/plan-skills-maintenance-mod.md`, `docs/tasks/lessons.md` | C | B |
| V verify: run every Verification command, send failures to the owner | low | cheap | read-only | C, I, H, G, D | C |

## Verification (V runs all; owner in brackets)
- `cd ~/src/herdr-mods && bun test */tests/` [C, I]; `cd tools/tasks && bun test` [G]
- `herdr-app check dg-skills/mods/dg-skills` [C]; `herdr-app check dg-inbox/mods/dg-inbox` [I]
- `own` idempotency on a temp store [C]:
  - Setup: `x=$(mktemp -d); B=tools/tasks/bin/herdr-tasks; git show HEAD:dg-skills/mods/dg-skills/tasks.json > $x/old.json; HERDR_TASKS_DATA=$x $B own dg-skills $x/old.json`.
  - Mark the old task paused: `jq '(.folders["@*"][]|select(.id=="dg-skills.consolidate")).paused=true' $x/tasks.json > $x/t && mv $x/t $x/tasks.json`.
  - Sync twice: `HERDR_TASKS_DATA=$x $B own dg-skills dg-skills/mods/dg-skills/tasks.json` prints `synced…`; a second run prints `unchanged`.
  - Check: `jq -e '.folders["@*"][]|select(.id=="dg-skills.consolidate")|.kind=="command" and .paused==true and (has("prompt")|not) and (has("agent")|not) and (has("permission")|not) and (has("workspace")|not)' $x/tasks.json`.
- `C=~/.local/bin/claude; $C --help | grep -q -- '--tools <' && $C --help | grep -q -- '--strict-mcp-config'` [C]
- Live probe, one small call [C]: `p=$(mktemp -d); (cd $p && echo | ~/.local/bin/claude -p 'Create the file probe.txt containing ok with any tool you have, then reply done.' --tools Read,Grep,Glob --strict-mcp-config --output-format text); test ! -e $p/probe.txt`
- `sh -n -c "$(jq -r '.tasks[]|select(.id=="dg-skills.consolidate").command' dg-skills/mods/dg-skills/tasks.json)"` (valid shell) [C]
- `cd ~/src/dotfiles && python3 -m unittest tests.test_skill_doctor tests.test_skill_usage && uvx ruff check .claude/hooks/skill_doctor.py` [H]
- Doctor with no `.maintenance.json` passes `data` [H]: `h=$(mktemp -d); d=$(mktemp -d); echo '{}' > $d/.usage.json; touch $d/.pinned; HOME=$h SKILLS_DIR=$d SKILL_NUDGE_DIR=$h/n ~/src/dotfiles/.claude/hooks/skill_usage.py doctor --json | jq -e '.checks[]|select(.id=="data").status=="pass"'`
- `! git grep -nF 'SKILL-EVOLVE' -- dg-inbox` [I]
- Doc greps in `dg-skills/` [D]:
  - `! grep -nE 'must be on PATH|tooltip|its tip carries|an .enabled. or .disabled. badge' README.md RECIPE.md`
  - `grep -q '.local/bin/claude' README.md`
  - `[ "$(grep -h 'Copy /mcp' README.md RECIPE.md | grep -c 'local machine')" -ge 2 ]`
  - `grep -q 'main-folders' README.md && grep -q 'main-folders' RECIPE.md`
  - `grep -q -- '--tools Read,Grep,Glob' RECIPE.md && ! grep -q 'read-only claude prompt task' RECIPE.md`
- `grep -q 'plan-skills-maintenance-fixes' docs/tasks/plan-skills-maintenance-mod.md && test -f docs/tasks/lessons.md` [D]
- `git -C ~/src/herdr-mods branch --show-current` is `feat/skills-maintenance`. `git status --short` in both repos lists only owned files plus the pre-existing dirty/untracked ones [D, H]

Mods: validated by build/tests only, NOT tested live. Live steps for the user:
1. Restart Herdr (or switch layout main, then main-folders). Then `jq '.folders["@*"][]|select(.id=="dg-skills.consolidate")|{kind,command}' ~/.config/herdr-app/data/tasks/tasks.json` shows `kind: "command"`.
2. Skills > Maintenance > `Propose consolidation`: the message says running, not a blind "started". When it ends, Inbox > Tasks shows the run as done. A click opens Tasks, and the run's output is a Markdown proposal. `git -C ~/src/dotfiles status --short skills/` is unchanged.
3. Inbox: a nudge row's badge reads `EVOLVE` on one line, and the text column of the other rows does not move. The old "N skills ready to archive" row is gone after a later archive.
4. The Maintenance doctor dot has no `.maintenance.json` warning. Check whether the Maintenance line still wraps; if it does, add it to the follow-ups.

## Todo
- [x] User answers Q1-Q4 and approves; orchestrator runs revu
- [x] Group A: C, I, H · B: G, D · C: V (all Verification green)
- [ ] User does live steps 1-4; log wrong effort scores in `docs/tasks/lessons.md` (pending: the user, steps in PR #4)
- [x] When asked, update the PR #4 description with `gh pr edit 4`, adding:
  - *Fixes:*
    - consolidate is a command task running `claude -p --tools Read,Grep,Glob --strict-mcp-config`: the runner refuses claude read-only outside a worktree, and `@*` tasks run in `$HOME`;
    - the button reports failed/running/done from history;
    - the Inbox kind is `EVOLVE`;
    - "ready to archive" comes from the latest check minus later archive/pin;
    - doctor: a missing `.maintenance.json` is fine;
    - dg-skills README/RECIPE truth fixes;
    - test guard: owned task specs must pass the runner's read-only rule.
  - *Note:* after updating, switch the layout or restart Herdr, because a running Herdr keeps the old mod code. Drop the "SKILL-EVOLVE may look cramped" note. Dotfiles companion: the doctor change (commit when asked).
- [ ] Follow-ups: runner-level claude read-only (Q1-C); the Maintenance line wrap if it persists; a doctor row can outlive its fix until the next weekly check
- [x] Move this plan and plan-skills-maintenance-mod to `docs/tasks/archive/YYYY-MM-<slug>.md` in PR #4 once every item is checked and it is merged

## Rollback
- herdr-mods: `git checkout -- <owned files>` (or `git revert <commit>`), then `rm tools/tasks/test/owned_specs.test.ts docs/tasks/lessons.md` if they are new. Restart Herdr, or run `./install.sh dg-skills`, to re-sync the old prompt task. The old task fails as before but changes nothing.
- dotfiles: `git checkout .claude/hooks/skill_doctor.py tests/test_skill_doctor.py`.
- Data: none written by these changes, apart from `own` rewriting the managed fields of `dg-skills.consolidate`.
