# Plan: Dashboard v2, and a Tasks cleanup

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, owns) on 2026-12-12; validated by checks only, NOT tested live.

## Goal

The Dashboard shows every running agent live (state, last line, branch, PR, diff, idle time) by urgency, with a summary strip and Tasks, PRs, Usage and Inbox cards, in the shared look. Tasks is split into smaller files, limits its program calls, shares its runs with the Inbox and uses the shared header.

## Approach

The Dashboard uses what Herdr knows about each agent plus two reads (screen, git diff) only while shown. Cards follow the space and tab, so a restarted agent keeps its card. Details: spec Context.

```mermaid
flowchart LR
  H["Herdr: agents, panes, spaces"] --> D["Dashboard"]
  T["Tasks: polls herdr-tasks"] -->|"tasks.runs"| D
  T -->|"tasks.runs"| I["Inbox"]
  I -->|"own poll when tasks.runs is stale"| X["herdr-tasks"]
  SB["Status bar"] -->|"prs.count, usage.data, forge.state"| D
  I -->|"inbox.count"| D
  A["Agents"] -->|"agents.alerts"| D
```

- Cards come and go by themselves, by urgency; manual order, sizes and "+ Card" go.
- One new shared key, from Tasks; the Inbox falls back to its own poll.
- Store and split: see spec Decisions D6 and D9.

## Steps

- T1 Split Tasks into list, detail, editor, polling and common files
- T2 Dashboard model: binding, order, live-data parsers, summary
- T3 Inbox uses Tasks' shared runs, else polls itself
- T4 Tasks: limiter for every program call, publishes its runs
- T5 Tasks header and detail view use the shared look
- T6 Drop the inline script run
- T7 Dashboard view: live cards, strip, Markdown, expand, header
- T8 Tasks and Inbox docs

## Tests

- V1 Tasks split into five files.
- V2 Every Tasks method kept, once.
- V3 Tasks tests pass; files import what they use.
- V4 Related open plans' checks still pass.
- V5 Dashboard model tests pass.
- V6 Inbox shared runs and fallback.
- V7 Tasks publishes; calls limited.
- V8 Tasks shared look.
- V9 Inline run gone.
- V10 Dashboard view wired.
- V11 Docs.
- Manual: Dashboard live, themes, densities.
- Manual: agent restarted in a new tab.
- Manual: Inbox without the Tasks panel.
- Manual: every Tasks view and action.
- Manual: script row opens a tab.

## Risks

- See the spec's `## Risks`.

## Open questions

- Strip and side cards read-only? Default: yes.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`; Tasks = the `dg-tasks` mod; Inbox = `dg-inbox`; Dashboard = `dg-dashboard`, the `dashboard` page view of dg-nav; `herdr-tasks` = the bun scheduler CLI in `tools/tasks` (about 55 MB per call, plan-perf-resources F13); `hc` = Herdr's CLI (`hc read <terminal>` prints a terminal's screen); shared key = a value set with `setShared(key, v)` and read with `shared(key)` (`~/.config/herdr-app/herdr.d.ts:530-533`), the only way mods talk; `tasks.runs` = the new shared key of D3; look.js = the shared panel helpers, byte-copied per mod from `dg-changes/mods/dg-changes/look.js`; exec-limit.js = the per-mod limiter, byte-copied from `dg-changes/mods/dg-changes/exec-limit.js`; limiter = `limited(hostExec, {max})`, with `.user` for clicks and `.useSleep` (`exec-limit.js:23-38`); `herdr-app check <dir>` = Herdr's mod validator; inline run = `herdr-tasks run-inline '<json>'` (`tools/tasks/src/cli.ts:145-155`), used by the script row ▶ (`runScript`); agent states = Herdr's `Status` `blocked`, `done` (shown "Waiting"), `working`, `idle` (`herdr.d.ts:104`); saved card = a Dashboard store entry `{id, space, spaceName, label, request, askedAt?, expanded, updatedAt}`; bound card = a saved card plus the live agent it follows; extra = the Markdown an agent writes to `cards/<id>.md` on Ask update; method group = an object of methods (`listMethods`, `detailMethods`, `editorMethods`, `pollingMethods`) installed on the Tasks class with `Object.assign(Tasks.prototype, ...)`; pins = the checks of other open plans in `docs/tasks/` that name files this plan edits; plan-workflow-canvas, plan-powertools-learnings, plan-tasks-detail-look, plan-visual-polish-explorer-skills-inbox, plan-machine-follow, plan-perf-resources, plan-exec-limit, plan-panel-style, plan-rail-style, plan-rail-git-tabs, plan-spaces-picker = other plans in `docs/tasks/`; plan-inbox-task-approvals = the separate plan merged as PR #15 (commit `5248626`, in main; it added the waiting-run Approve cards to `dg-inbox/mods/dg-inbox/main.js` and `items.js`, and edited `dg-inbox/RECIPE.md`, `dg-inbox/README.md` and `dg-tasks/mods/dg-tasks/workflows.js`); dotfiles = the second repo `/home/dobraga/src/dotfiles` (herdr-tasks skill); machine = the host a space runs on (local or a remote added with `hc machine add`), `space-folders.machine` is the shared key dg-spaces sets with the selected machine, and `on` is the exec option that runs a call on a machine (`''` = local); `gpui-kit` and `gpui-base` = the UI libraries Herdr provides to mods (element builders like `div`, `h_flex`, `v_flex`, inputs and `TextView.markdown`), typed by each mod's gitignored `gpui-kit.d.ts`.

## Scope

Repo `/home/dobraga/src/herdr-mods-dashboard-v2` (a worktree), branch `feat/dashboard-v2`, fast-forwarded to `main` at `5248626` (was `13ef856`). Second repo: dotfiles, branch `master`, one file edited by T6 and left uncommitted. Line numbers below are at `5248626`; `dg-tasks/mods/dg-tasks/main.js` and `tools/tasks/src/cli.ts` are unchanged since `13ef856`, and the Inbox cites were re-checked.

- `dg-tasks/mods/dg-tasks/main.js:1-1487`: T1 moves code out (behaviour change: no); T5 `:902-913` header (behaviour change: yes, look only).
- New `dg-tasks/mods/dg-tasks/{list,detail,editor,polling,common}.js` (T1); T4 edits `polling.js` and `editor.js` and creates `exec-limit.js` (copy of the dg-changes file; behaviour change: yes, limiter and publish); T5 edits `detail.js` (look only); T6 edits `list.js` (script ▶).
- `dg-tasks/RECIPE.md` (T1 file map; T8 `:32`, `:56`, `:71` and new lines), `dg-tasks/README.md` (T8). Behaviour change: no.
- `dg-inbox/mods/dg-inbox/main.js:142-154` `loadRuns`, `:394`, `:461`, `:482` (T3, behaviour change: yes); new `dg-inbox/mods/dg-inbox/shared-runs.js`; `dg-inbox/RECIPE.md` (T8).
- `dg-dashboard/mods/dg-dashboard/cards.js:1-156` (T2 adds, T7 removes the old layout functions), new `live.js` (T2), `main.js:1-327` rewritten (T7), new copies `dg-dashboard/mods/dg-dashboard/look.js` and `exec-limit.js` (T7), `README.md`, `RECIPE.md` (T7). Behaviour change: yes.
- `dg-changes/tests/look-copies.test.js:1`, `:8` (T7 adds `dg-dashboard`). Behaviour change: no.
- `tools/tasks/src/cli.ts:9`, `:63`, `:145-155`, `:235`; `tools/tasks/test/inline.test.ts` deleted; dotfiles `skills/herdr-tasks/SKILL.md:37`, `:76` (T6, behaviour change: yes).
- Tests (behaviour change: no): new `dg-tasks/tests/split.test.mjs`, `dg-dashboard/tests/live.test.mjs`, `dg-inbox/tests/shared-runs.test.mjs`; `dg-dashboard/tests/cards.test.mjs` (T2 adds cases, T7 removes the old layout cases). New `dg-dashboard/mods/dg-dashboard/dashboard.svg` (a copy of the rail icon).
- Other plans' check lines only (pins, behaviour change: no): T1 widens the Tasks file path in the `verify` blocks of `docs/tasks/plan-workflow-canvas.md`, `docs/tasks/plan-powertools-learnings.md`, `docs/tasks/plan-tasks-detail-look.md`, `docs/tasks/plan-visual-polish-explorer-skills-inbox.md`, `docs/tasks/plan-machine-follow.md`; T6 trims plan-workflow-canvas checks 10, 14 and 22 (as that plan's own note on dropping `run-inline` says, `plan-workflow-canvas.md:139`).
- Not touched: `tools/tasks/src` apart from `cli.ts`, dg-status-bar, dg-agents, dg-prs, dg-usage, dg-nav (all needed keys exist), `dg-inbox/mods/dg-inbox/items.js`, the Inbox approval cards (plan-inbox-task-approvals, merged); T3 builds on the merged `main.js` and `items.js`.

Prerequisites: HEAD `5248626` (`git rev-parse --short HEAD`, 2026-12-12; PR #15 is merged and `feat/dashboard-v2` was fast-forwarded to it). plan-inbox-task-approvals is merged (shares `dg-inbox/RECIPE.md`, which T8 edits after its added line). T3 must build on the merged `dg-inbox/mods/dg-inbox/main.js` and `items.js` (they added the waiting-run cards): read `git diff 13ef856 5248626 -- dg-inbox dg-tasks tools/tasks` first. `dg-tasks/mods/dg-tasks/workflows.js` and `tools/tasks/src/{exec.ts,history.ts,workflows.js}` changed by one line each; this plan cites no line of them, and the line cites into `dg-tasks/mods/dg-tasks/main.js` and `tools/tasks/src/cli.ts` are unchanged. `git status --short` shows only the untracked plan file, so every owned path is clean. Dotfiles HEAD `d81d05d`; `skills/herdr-tasks/SKILL.md` is already modified (`M`, uncommitted) before this plan: T6 edits only its lines 37 and 76. Tools: `bun`, `herdr-app`, `rg`, `cmp`, `git`, `awk`, `comm`, `python3`; `hc` for the manual steps. Baseline 2026-12-12 at `5248626` (planner, `bun test <mod>/tests` and `herdr-app check`): dg-tasks 26 pass (with `highlight.test.mjs`), dg-dashboard 16, dg-inbox 56, dg-changes 132, dg-prs 15, dg-usage 28, dg-agents 16, `tools/tasks/test` 149, all 0 fail, every check passed. Already failing on `13ef856` and not fixed here: plan-powertools-learnings check 8, plan-visual-polish-explorer-skills-inbox check 13, plan-rail-style check 2, plan-panel-style checks 2 and 3 (planner run of every verify line, 2026-12-11). Open plans naming owned paths: plan-workflow-canvas (checks 2-4 and 10-22 pin Tasks files; all pass; T1 widens, T6 trims); plan-powertools-learnings checks 1-3, plan-tasks-detail-look checks 1-6, plan-visual-polish-explorer-skills-inbox checks 11-19, plan-machine-follow checks 2 and 13-18 (pin `dg-tasks/mods/dg-tasks/main.js` strings and Inbox strings; T1 widens; V4 re-runs them all); plan-perf-resources check 3 (pins `dg-inbox/mods/dg-inbox/main.js`: no `agentList`, `if (changed) cx.notify();`, `tasksOn(`), check 7 (`dg-tasks/RECIPE.md` has no `match.js`); plan-exec-limit check 2 (every `exec-limit.js` copy identical; names Tasks `main.js:223,240,492` as a follow-up, done here by T4); plan-panel-style check 3 (pins `import { panel } from "./look.js";` and `panel(t, { id: "tasks" })` in Tasks `main.js`; kept by T1 and T5); plan-rail-style check 1 (look.js copies); plan-spaces-picker (draft, edits every look.js and `look-copies.test.js`; whichever lands second copies look.js into `dg-dashboard` too, the copy test enforces it); plan-rail-git-tabs check 5 (`page tab` in `dg-dashboard/README.md`, kept by T7).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Split Tasks main.js into method groups; widen pins | high | mid | Modify `dg-tasks/mods/dg-tasks/main.js`; Create `dg-tasks/mods/dg-tasks/list.js`; Create `dg-tasks/mods/dg-tasks/detail.js`; Create `dg-tasks/mods/dg-tasks/editor.js`; Create `dg-tasks/mods/dg-tasks/polling.js`; Create `dg-tasks/mods/dg-tasks/common.js`; Create `dg-tasks/tests/split.test.mjs`; Modify `dg-tasks/RECIPE.md`; Modify `docs/tasks/plan-workflow-canvas.md`; Modify `docs/tasks/plan-powertools-learnings.md`; Modify `docs/tasks/plan-tasks-detail-look.md`; Modify `docs/tasks/plan-visual-polish-explorer-skills-inbox.md`; Modify `docs/tasks/plan-machine-follow.md` | - | 1 | V1, V2, V3, V4 |
| T2 Dashboard model: store v2, binding, order, rows, live parsers, summary | medium | mid | Modify `dg-dashboard/mods/dg-dashboard/cards.js`; Create `dg-dashboard/mods/dg-dashboard/live.js`; Modify `dg-dashboard/tests/cards.test.mjs`; Create `dg-dashboard/tests/live.test.mjs` | - | 1 | V5 |
| T3 Inbox reads `tasks.runs`, else polls | medium | cheap | Modify `dg-inbox/mods/dg-inbox/main.js`; Create `dg-inbox/mods/dg-inbox/shared-runs.js`; Create `dg-inbox/tests/shared-runs.test.mjs` | - | 1 | V6 |
| T4 Tasks limiter and `tasks.runs` publisher | medium | mid | Modify `dg-tasks/mods/dg-tasks/polling.js`; Modify `dg-tasks/mods/dg-tasks/editor.js`; Create `dg-tasks/mods/dg-tasks/exec-limit.js` | T1 | 2 | V3, V4, V7 |
| T5 Tasks header and detail on look.js | medium | cheap | Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-tasks/mods/dg-tasks/detail.js` | T1 | 2 | V3, V4, V8 |
| T6 Drop the inline run | medium | cheap | Modify `tools/tasks/src/cli.ts`; Delete `tools/tasks/test/inline.test.ts`; Modify `dg-tasks/mods/dg-tasks/list.js`; Modify `/home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md`; Modify `docs/tasks/plan-workflow-canvas.md` | T1 | 2 | V2, V3, V4, V9 |
| T7 Dashboard view: live cards, strip, side cards, Markdown, expand, look.js | high | mid | Modify `dg-dashboard/mods/dg-dashboard/main.js`; Modify `dg-dashboard/mods/dg-dashboard/cards.js`; Modify `dg-dashboard/tests/cards.test.mjs`; Create `dg-dashboard/mods/dg-dashboard/look.js`; Create `dg-dashboard/mods/dg-dashboard/exec-limit.js`; Create `dg-dashboard/mods/dg-dashboard/dashboard.svg`; Modify `dg-changes/tests/look-copies.test.js`; Modify `dg-dashboard/README.md`; Modify `dg-dashboard/RECIPE.md` | T2 | 2 | V5, V10 |
| T8 Tasks and Inbox docs | low | cheap | Modify `dg-tasks/RECIPE.md`; Modify `dg-tasks/README.md`; Modify `dg-inbox/RECIPE.md` | T3, T4, T5, T6 | 3 | V4, V11 |
| T9 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-dashboard-v2.md` | T1, T2, T3, T4, T5, T6, T7, T8 | 4 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-dashboard-v2.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: F=dg-tasks/mods/dg-tasks; for m in list detail editor polling common; do test -f $F/$m.js || exit 1; done && rg -qF 'Object.assign(Tasks.prototype, pollingMethods, listMethods, detailMethods, editorMethods);' $F/main.js && test $(wc -l < $F/main.js) -le 600 && rg -q '^export const listMethods = \{' $F/list.js && rg -q '^export const detailMethods = \{' $F/detail.js && rg -q '^export const editorMethods = \{' $F/editor.js && rg -q '^export const pollingMethods = \{' $F/polling.js && rg -q '^  startPolling\(cx\) \{' $F/polling.js && rg -q 'this\.startPolling\(cx\)' $F/main.js && rg -qF 'import { panel } from "./look.js";' $F/main.js && rg -qF 'panel(t, { id: "tasks" })' $F/main.js && rg -q 'polling\.js' dg-tasks/RECIPE.md && rg -q 'editor\.js' dg-tasks/RECIPE.md
V2: F=dg-tasks/mods/dg-tasks; P='^  (?:async )?([A-Za-z_]\w*)\(.*\) \{'; B=$(git show 5248626:$F/main.js | rg -o "$P" -r '$1' | rg -v '^runScript$' | sort -u); A=$(cat $F/main.js $F/list.js $F/detail.js $F/editor.js $F/polling.js $F/common.js | rg -o "$P" -r '$1' | sort); test -z "$(comm -23 <(echo "$B") <(echo "$A" | sort -u))" && test -z "$(echo "$A" | uniq -d)"
V3: herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && bun test dg-tasks/tests dg-tasks/mods/dg-tasks/highlight.test.mjs && rg -q 'test\("every module imports or declares the top-level names it uses' dg-tasks/tests/split.test.mjs && rg -q 'test\("main\.js installs the four method groups' dg-tasks/tests/split.test.mjs
V4: S=' plan-powertools-learnings:8 plan-visual-polish-explorer-skills-inbox:13 '; for p in plan-workflow-canvas plan-powertools-learnings plan-tasks-detail-look plan-visual-polish-explorer-skills-inbox plan-machine-follow plan-perf-resources plan-exec-limit; do awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' docs/tasks/$p.md > /tmp/pins-$p.txt; rg -q 'dg-tasks/mods/dg-tasks/main\.js' /tmp/pins-$p.txt && exit 1; while IFS= read -r l; do id=${l%%:*}; case "$S" in *" $p:${id#V} "*) continue;; esac; bash -c "${l#*: }" >/dev/null 2>&1 </dev/null || { echo "pin failed: $p $id"; exit 1; }; done < <(rg '^V[0-9]+: ' /tmp/pins-$p.txt); done
V5: bun test dg-dashboard/tests && rg -q 'test\("bindCards: an agent restarted in a new terminal keeps its card' dg-dashboard/tests/cards.test.mjs && rg -q 'test\("bindCards: a new agent adopts the card of its space whose agent is gone' dg-dashboard/tests/cards.test.mjs && rg -q 'test\("bindCards: an agent with no card gets one; the store keeps at most 200' dg-dashboard/tests/cards.test.mjs && rg -q 'test\("orderCards: blocked, waiting, working, idle; the longest wait first' dg-dashboard/tests/cards.test.mjs && rg -q 'test\("parseStore: a version 1 store migrates' dg-dashboard/tests/cards.test.mjs && rg -q 'test\("layoutRows: an expanded card takes a row of its own' dg-dashboard/tests/cards.test.mjs && rg -q 'test\("lastLine: the last line above the input box' dg-dashboard/tests/live.test.mjs && rg -q 'test\("lastLine: a screen without rules gives its last non-blank line' dg-dashboard/tests/live.test.mjs && rg -q 'test\("parseShortstat' dg-dashboard/tests/live.test.mjs && rg -q 'test\("prFor: same branch and a checkout under the folder' dg-dashboard/tests/live.test.mjs && rg -q 'test\("prFor: no branch or a default branch gives null' dg-dashboard/tests/live.test.mjs && rg -q 'test\("taskCounts: the latest run per task; stale or missing is null' dg-dashboard/tests/live.test.mjs && rg -q 'test\("summary: missing keys give null, never 0' dg-dashboard/tests/live.test.mjs && rg -q 'test\("toggleExpanded: adds an id, removes it again and returns a new array' dg-dashboard/tests/cards.test.mjs && rg -q 'test\("prRows: keeps the PRs that pr-attention counts, on one fixture' dg-dashboard/tests/live.test.mjs && rg -q 'test\("usageOf: an updatedAt over 10 minutes old gives null' dg-dashboard/tests/live.test.mjs && rg -q 'test\("usageOf: another machine gives null; the empty machine is local' dg-dashboard/tests/live.test.mjs && rg -q 'test\("forgeOf: a forge state of another machine gives null; the empty machine is local' dg-dashboard/tests/live.test.mjs && ! rg -q 'from "(herdr|gpui-kit|gpui-base)"' dg-dashboard/mods/dg-dashboard/live.js dg-dashboard/mods/dg-dashboard/cards.js
V6: F=dg-inbox/mods/dg-inbox/main.js; bun test dg-inbox/tests && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && rg -q 'test\("runsFromShared: fresh runs of the same machine are used' dg-inbox/tests/shared-runs.test.mjs && rg -q 'test\("runsFromShared: stale, missing, broken or another machine gives null' dg-inbox/tests/shared-runs.test.mjs && rg -qF 'runsFromShared(shared("tasks.runs"), on, Date.now())' $F && rg -qF 'from "./shared-runs.js"' $F && rg -qF 'run(["history", "--limit", "100"])' $F && rg -qF 'this.loadRuns({ own: true })' $F && rg -q 'tasksOn\(' $F && ! rg -q 'agentList' $F && rg -qF 'if (changed) cx.notify();' $F && ! rg -q 'from "(herdr|gpui-kit|gpui-base)"' dg-inbox/mods/dg-inbox/shared-runs.js
V7: F=dg-tasks/mods/dg-tasks; cmp dg-changes/mods/dg-changes/exec-limit.js $F/exec-limit.js && bun test dg-changes/tests/exec-limit-copies.test.js && for f in polling editor; do rg -q 'exec as hostExec' $F/$f.js && rg -qF 'const exec = limited(hostExec, { max: 3 });' $F/$f.js || exit 1; ! { rg 'from "herdr"' $F/$f.js | sed 's/exec as hostExec//' | rg -q '\bexec\b'; } || exit 1; done && ! rg -q 'import \{[^}]*\bexec\b[^}]*\} from "herdr"' $F/main.js $F/list.js $F/detail.js $F/common.js && rg -qF 'setShared("tasks.runs", {' $F/polling.js && rg -q 'this\.offSleep = exec\.useSleep\(' $F/polling.js && rg -q 'this\.offSleep\?\.\(\)' $F/polling.js && rg -q 'isBusy\(e\)' $F/polling.js && rg -q 'exec\.user' $F/polling.js
V8: F=dg-tasks/mods/dg-tasks; rg -qF 'import { header as panelHeader } from "./look.js";' $F/main.js && rg -qF 'panelHeader(t, { icon: "mods/dg-tasks/tasks.svg", title: "Tasks"' $F/main.js && ! rg -q 'h_flex\(\)\.h\(46\)' $F/main.js && rg -qF 'import { style } from "./look.js";' $F/detail.js && ! rg -q '\.rounded\([0-9]+\)' $F/detail.js && ! rg -q '\.h\(24\)' $F/detail.js && rg -q '\.rounded\(s\.r\(' $F/detail.js
V9: ! rg -q 'run-inline' tools/tasks/src dg-tasks/mods/dg-tasks /home/dobraga/src/dotfiles/skills/herdr-tasks/SKILL.md && test ! -e tools/tasks/test/inline.test.ts && ! rg -q 'runScript' dg-tasks/mods/dg-tasks && ! rg -q 'stab-\$\{key\}' dg-tasks/mods/dg-tasks/list.js && rg -qF 'this.runInTab(s.name, s.command, s.dir, cx)' dg-tasks/mods/dg-tasks/list.js && bun test tools/tasks/test && ! awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' docs/tasks/plan-workflow-canvas.md | rg -q 'run-inline|runScript|stab-|^V10: '
V10: D=dg-dashboard/mods/dg-dashboard; cmp dg-changes/mods/dg-changes/look.js $D/look.js && cmp dg-changes/mods/dg-changes/exec-limit.js $D/exec-limit.js && cmp dg-nav/mods/dg-nav/icons/dashboard.svg $D/dashboard.svg && rg -q '"dg-dashboard"' dg-changes/tests/look-copies.test.js && bun test dg-changes/tests/look-copies.test.js dg-changes/tests/exec-limit-copies.test.js dg-dashboard/tests && herdr-app check $D 2>&1 | grep -q 'check passed' && rg -qF 'header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard"' $D/main.js && rg -q 'TextView\.markdown\(' $D/main.js && for k in tasks.runs prs.count inbox.count usage.data forge.state agents.alerts nav.view; do rg -qF "shared(\"$k\")" $D/main.js || exit 1; done && rg -q 'bindCards\(' $D/main.js && rg -q 'orderCards\(' $D/main.js && rg -q 'layoutRows\(' $D/main.js && rg -qF '["read", ' $D/main.js && rg -qF '"--shortstat"' $D/main.js && rg -q 'exec as hostExec' $D/main.js && rg -q 'this\.offSleep = exec\.useSleep\(' $D/main.js && rg -qF 'dashboard.json' $D/main.js && ! rg -q 'ROW_PX|moveCard|resizeCard|packGrid|seedCards|agentsWithoutCard|"agent gone"|dash-add' $D/main.js $D/cards.js && rg -qi 'page tab' dg-dashboard/README.md && rg -q 'tasks\.runs' dg-dashboard/RECIPE.md && rg -q 'dashboard\.json' dg-dashboard/RECIPE.md
V11: ! rg -q 'run-inline' dg-tasks/RECIPE.md dg-tasks/README.md && rg -q 'tasks\.runs' dg-tasks/RECIPE.md && rg -q 'tasks\.runs' dg-inbox/RECIPE.md && rg -q 'exec-limit\.js' dg-tasks/RECIPE.md && rg -q 'polling\.js' dg-tasks/RECIPE.md && rg -qi 'run in new tab|new tab' dg-tasks/README.md
```

The session runs each check with `bash -c` from the repo root. V4 runs every check of seven open plans (as amended by T1 and T6), skipping the two that already fail on `13ef856`; it also fails if any of them still names `dg-tasks/mods/dg-tasks/main.js` alone. V4 uses scratch files under /tmp (not owned files); if a pin on Tasks `main.js` alone appears in a plan, widen it as T1 does.

## Open questions (full)

- The summary chips and side cards do not open their panel on click. Default: read-only in this plan.

## Decisions

- **Decisions from the person (2026-12-12):** Gate: drop the inline script run (`run-inline`; the Gate default). Z1: keep T3 (Inbox reads `tasks.runs`, with its own poll as fallback). Z2: keep T6 in this plan. I2 resolved: PR #15 (inbox task approvals, `5248626`) is merged into main and `feat/dashboard-v2` was fast-forwarded to it, so T3 and T8 build on the merged Inbox.

1. **D1 Card identity (T2, T7).** A saved card is keyed by `space` (Herdr space id) and `label` = `pane_name || tab_name || ""` of its agent (`herdr.d.ts:180-208`). `bindCards(saved, agents, now)` runs every tick: (a) an agent takes the first unused saved card with the same space and label; (b) else the oldest unused saved card of its space whose key no live agent has (adoption: the card takes the agent's label); (c) else a new saved card. `spaceName` follows the agent. Unbound saved cards are hidden, never deleted, so a restarted agent finds its card again; the store keeps at most 200, dropping the oldest unbound (and its `.md`). Today's cards key on the terminal address (`cards.js:6`, `:65`) and say "agent gone" (`main.js:263`).
2. **D2 Urgency order, no manual layout (T2, T7).** Order: `blocked`, `done` ("Waiting"), `working`, `idle`, then unknown; within a state the oldest `since` first, then name. Rows of `gridColumns(width)` cards; an expanded card takes a full row. The fixed 330 px rows, S/M/L sizes, ◀ ▶ moves, × remove, "+ Card" picker and once-per-session seeding go (`main.js:22`, `:74-77`, `:245-256`, `:273-277`, `cards.js:64-106`, `:110-134`).
3. **D3 `tasks.runs`, one publisher (T4, T3, T7).** Tasks, after each successful `ls` + `history` (`main.js:284-289`), sets `tasks.runs = { at: Date.now(), on: this.on ?? null, runs: this.runs, tasks: (this.list?.tasks ?? []).map((t) => ({ id: t.id, folder: t.folder })) }`. The editor tab never polls (`main.js:282`), so it never publishes. The Inbox uses it when `at` is at most 45 s old and `on` equals its own machine (`onOf(shared("space-folders.machine"))`, `dg-inbox/.../main.js:145`), taking the first 100 runs; otherwise it runs its own two calls as today (`:147`). The 45 s here and the Dashboard's 90 s in D5 differ on purpose, one per consumer: the Inbox has its own poll to fall back on, so it wants fresher data; the Dashboard has none and shows "—" past 90 s. After a write (a run marked seen, `:461` and `:482`, or approved, `:394`) the Inbox always polls itself, since the shared copy is older than the write. The Inbox does not publish. Saves up to two `herdr-tasks` processes per 30 s (`plan-perf-resources.md:123`).
4. **D4 Dashboard live data (T7).** Status, idle time (`since`, epoch milliseconds per its comment at `herdr.d.ts:194`), space and label from `agents()`; branch and folder from the agent's own pane (`AgentInfo.pane` matched in `panes()`, `herdr.d.ts:224-237`); machine from `spaces()`. Two reads, only while the view is shown: the screen (`hc read <address>`, via `hc`, at most 2 at once) when the agent's status changed, or its `seq` changed (`seq` is the agent's change counter from `AgentInfo`; its comment in `herdr.d.ts` reads "Higher = changed more recently.") and the last read is 10 s old; and `git --no-optional-locks diff --shortstat HEAD` per distinct (machine, folder) when a bound agent's status changed or the last diff is 30 s old (limiter, max 2). A busy error keeps the old value. PR: from `shared("forge.state").prs` by `sourceBranch` and `localPath` (`forge-helper.py:1195-1210`). `prFor(prs, branch, cwd)` takes no machine: main.js first checks the agent's space machine with `forgeOf(shared("forge.state"), machine)` (the semantics of dg-prs `forgeFor`, `dg-prs/mods/dg-prs/space-match.js:15`; null when the key is another machine's) and calls `prFor` only on a non-null state; otherwise show no PR tag. `exec("git", ..., {cwd, on})` and `hc read` get `on` from the agent's space machine. The agent-written Markdown stays as the card's extra, with Ask update: today's button (`dg-dashboard/README.md` Usage), where `askUpdate` sends `hc send <terminal> <prompt>` asking the agent to write its answer to `~/.config/herdr-app/data/dashboard/cards/<id>.md`; the prompt text stays as today's `cards.js`.
5. **D5 Summary strip and side cards (T2, T7).** Strip: agents per state (from `agents()`), failing tasks and pending approvals (latest run per task `failed` / `waiting`, from `tasks.runs`), PRs needing you (`prs.count.attention`, `dg-status-bar/.../main.js:890`, `pr-attention.js:31-38`), Inbox needs-you (`inbox.count.needsYou`, `dg-inbox/.../main.js:81`, `counts.js:5-7`), usage (highest of Claude 5h and 7d `utilization` in `usage.data`, `dg-status-bar/.../main.js:377`). Missing key = "—", never 0. Age rule: `tasks.runs` 90 s by `at` (per consumer on purpose, see the 45 s of the Inbox in D3); `usage.data` by its `updatedAt` over 10 min, applied inside `usageOf(data, now, machine)`; the others carry no timestamp and are shown as is. Machine rule: `machine` is the shared `space-folders.machine` value (`''` = local; main.js passes `shared("space-folders.machine") ?? ""`). The strip is global, so it compares to that value: `usageOf` gives null when `(data.machine ?? "") !== machine`, and the PR chip uses `prs.count` only when `forgeOf(shared("forge.state"), machine)` is not null; another machine shows "—". Side cards after the agent cards, in order Inbox (needs-you count, first 5 `agents.alerts` cards), Tasks (up to 5 failing, waiting or running tasks), PRs (up to 5 needing you), Usage (5h and 7d %); a side card with no data is hidden. Only `tasks.runs` is new; every other key exists.
6. **D6 Store file (T7).** `~/.config/herdr-app/data/dashboard/dashboard.json` (new, `{version: 2, cards}`); when it is missing, `~/.config/herdr-app/data/dashboard/cards.json` (v1, read once) is migrated (card id, space and request kept; label empty, so rule 1b adopts it). `cards.json` is never written again. `cards/<id>.md` stays.
7. **D7 Markdown and expand (T7).** The extra is drawn with `TextView.markdown(id, text)` (gpui-base, as `dg-prs/mods/dg-prs/detail-view.js:436`): collapsed `max_h(96).overflow_hidden()`, expanded full. The request strip and Ask update show only when expanded. `expanded` is saved per card.
8. **D8 Look (T5, T7).** Dashboard: look.js copy, `header(t, {icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard", subtitle})` (`look.js:78-88`), root background `surface(t)` (a page, so no card frame). Tasks: the header calls look.js `header`, imported as `panelHeader` in a second import line `import { header as panelHeader } from "./look.js";` (the pinned `import { panel } from "./look.js";` stays); Back or "+" go in `right`; in `detail.js` every `.rounded(N)` becomes `.rounded(s.r(N))` and every `.h(24)` becomes `.h(s.control)`, with `const s = style();` at the top of each method that needs it. Nothing else changes in the detail view.
9. **D9 Split (T1).** Method placement below (Task detail T1); a top-level declaration used by one module moves into it, one used by two or more goes to `common.js` (exported). Methods are written as shorthand methods (not arrows) inside `export const <group>Methods = { ... }`, two-space indented, and installed after the class with `Object.assign(Tasks.prototype, pollingMethods, listMethods, detailMethods, editorMethods);`. `init` lines 199-208 become `startPolling(cx)` in `polling.js`, called from `init`. Code is moved, not edited.
10. **D10 Limiter in Tasks (T4).** Copy of exec-limit.js; `polling.js` and `editor.js` each `import { exec as hostExec } from "herdr"` and `const exec = limited(hostExec, { max: 3 });` (the same host function gives one shared limiter, `exec-limit.js:17-18`). `startPolling` lends the timer (`this.offSleep = exec.useSleep((ms) => cx.sleep(ms))`); `close() { this.offSleep?.(); }` joins `pollingMethods`. `cli(args, user = false)` runs `exec.user` when `user`; `act` passes `true`. In `load`, a busy error (`isBusy(e)`) keeps `this.list`, `this.runs` and `this.error` as they are. Same pattern as dg-prs (`main.js:12`, `:21`, `:46`) and plan-exec-limit.
11. **D11 Inline run (T6, decided: drop).** Evidence: 0 of 339 history runs have a `script:` task id (`herdr-tasks history --limit 100000`, oldest 2026-11-23, run 2026-12-11; the inline run shipped in `c2b51cf`/`13ef856` on 2026-12-11, so the window is short); the script row already has a terminal button that runs the same command in a tab (`main.js:1033-1034`); a headless run with a timeout cuts long dev commands. Drop: the ▶ pill calls `runInTab`, the separate `stab-` button goes, `run-inline` leaves the CLI, its test, the skill and plan-workflow-canvas's checks.

## Alternatives considered

- **Inbox also publishes `tasks.runs`:** rejected; its 100-run list and Tasks' 300-run list would replace each other, and the Inbox would read its own copy as fresh.
- **dg-spaces or dg-status-bar publish per-space git data for the Dashboard:** rejected; it adds work to panels that run all the time for a view that is mostly hidden.
- **Dashboard reads screens through the Inbox:** rejected; the Inbox reads only `blocked`/`done` agents of supported apps (`dg-inbox/.../main.js:200-206`).
- **Keep the packed grid with fixed 330 px rows:** rejected; Markdown and expanded cards have no fixed height.
- **Split Tasks into separate View classes:** rejected; every method uses `this` state, so classes would mean a rewrite, not a move.
- **A lint step (`no-undef`) for the split:** rejected for now; no linter is installed and fetching one needs a package download. The split test covers top-level names.
- **Manual layout kept (sizes, moves, "+ Card"):** rejected; cards follow urgency and Herdr's agent list, so a fixed hand-made layout goes stale and cannot hold Markdown of varying height (D2).
- **Rewrite Tasks in place instead of splitting first:** rejected; a 1487-line file would put every later Tasks task in one file with no parallel work; moving code first keeps each task small (D9).
- **Key cards on the terminal address:** rejected; a restarted agent gets a new address and loses its card, so cards key on space and tab or pane label (D1).
- **Dashboard runs its own `herdr-tasks` calls:** rejected; one more ~55 MB process per poll, when Tasks already holds the runs and can share them (D3).

## Non-goals

- Changes to the Inbox approval cards (plan-inbox-task-approvals, merged in PR #15).
- Clicks on the strip or side cards; focusing an agent from its card.
- Other mods' fan-outs (plan-exec-limit follow-up list apart from Tasks).
- Fixing the already failing checks of other plans.
- Lazy lists in Tasks (plan-perf-resources F14).

## Risks

- `lastLine` is tuned on Claude Code's screen (input box between two rules); pi or codex may show a footer line [UNVERIFIED: Manual 1].
- `hc read` per agent costs one process; 10 s per agent at most while the Dashboard is shown, none while hidden [UNVERIFIED: cost not measured, Manual 1].
- The split can miss an import that only fails at run time; V3's split test checks top-level names, Manual 4 runs every view.
- `tasks.runs` holds up to 300 runs with their output tails in memory, replaced each poll.
- A second merge with plan-spaces-picker or plan-rail-git-tabs touches the same Dashboard docs and look.js copies.
- Cards of closed spaces stay hidden in the store (at most 200).
- Adoption (D1 b) lets a new agent in a space inherit a gone agent's card and request; the old agent cannot reclaim it. Accepted: one card per space label; manual step 2 also covers a second agent in the same space.

## Rollback

Revert the branch commits. The Dashboard's old code reads `cards.json`, which this plan never writes. The skill line in dotfiles is restored with `git -C /home/dobraga/src/dotfiles checkout -p skills/herdr-tasks/SKILL.md` (only the two hunks of T6). Re-adding `run-inline` is a revert of T6's commit.

## Context

- Moved from the plan's Approach: Tasks is split first, so later Tasks changes land in separate files in parallel; the split moves methods into groups on the same class (D9); the Dashboard store is a new file and the old one stays for rollback (D6). Z2 detail moved from Open questions: the dotfiles file `skills/herdr-tasks/SKILL.md` is already dirty, and T6 is last in its group and independent, so it can be cut without affecting other tasks.
- Dashboard today: `dg-dashboard/mods/dg-dashboard/main.js:13` (imports), `:22` (`ROW_PX = 330`), `:57` (1 s tick), `:63-66` (`nav.view`), `:74-77`, `:117-121` (seeding), `:205` (`hc send`), `:240-245` (own 46 px header), `:258-289` (card), `:263` ("agent gone"); `cards.js:5-6` (store v1, keyed by terminal), `:10` (`BODY_LINES`), `:64-76`, `:80-134`, `:136-156`; 16 tests in `dg-dashboard/tests/cards.test.mjs` (explorer `dv2-explorer-2`).
- Host API: `~/.config/herdr-app/herdr.d.ts:104` (`Status`), `:134-153` (`SpaceInfo.machine`, `.branch`), `:180-210` (`AgentInfo`: `address`, `pane`, `space`, `space_name`, `tab_name`, `pane_name`, `status`, `since`, `seq`), `:224-237` (`PaneInfo.cwd`, `.branch`), `:14`, `:17` (`exec`, `hc`); `hc read --help`: `--lines`, default screen only.
- Existing keys: `agents.attention`, `agents.alerts` (`dg-agents/mods/dg-agents/main.js:254`, `:264`); `inbox.count` (`dg-inbox/mods/dg-inbox/main.js:81`); `prs.count` (`dg-status-bar/mods/dg-status-bar/main.js:890`); `usage.data` (`:377`); `forge.state` with `prs[].sourceBranch`, `localPath`, `number`, `title`, `ciState`, `reviewState`, `isReviewRequested`, `isMine` (`dg-prs/mods/dg-prs/forge-helper.py:1195-1210`, `:2055-2056`); no `tasks.*` key (`rg 'setShared\("tasks' dg-*/mods`, 2026-12-11).
- dg-agents reads no screen, branch, PR or diff (explorer `dv2-explorer-3`); the only screen reader is the Inbox (`dg-inbox/mods/dg-inbox/main.js:228-231`).
- Inbox polling: `dg-inbox/mods/dg-inbox/main.js:60` (30 s), `:142-154` (`loadRuns`), `:435` (`seenRun`), `:394`, `:461`, `:482` (reloads after an approve or a seen).
- Tasks: `dg-tasks/mods/dg-tasks/main.js:14` (`import { panel }`), `:168-209` (`init`), `:206` (30 s), `:208` (1 s context), `:211-306` (polling), `:265-270` (4-call fan-out), `:282-295` (`ls` + `history`), `:364-403` (`act`, `saveStore`, `persist`), `:405-416` (`runInTab`), `:443-450` (`runScript`), `:611-672` (agent probes, `:625`, `:634` fan-outs), `:764-774` (`render`), `:902-913` (header), `:1021-1038` (`scriptRow`), `:1086-1299` (detail, 18 `.rounded(N)`, 3 `.h(24)`, `rg -c`, 2026-12-11); 85 class methods (`rg -c '^  (?:async )?([A-Za-z_]\w*)\(.*\) \{'`, 2026-12-11).
- look.js: copies in 10 mods, identical (`sha256sum`, explorer `dv2-explorer-4`); copy list `dg-changes/tests/look-copies.test.js:1`, `:8`; `header` `look.js:78-88`, `style` `:26-37`, `surface` `:40`.
- exec-limit.js: copies in dg-changes, dg-prs, dg-spaces, dg-status-bar; the copy test globs `*/mods/*/exec-limit.js` (`dg-changes/tests/exec-limit-copies.test.js:14-17`), so a new copy needs no test edit; `.user`, `.useSleep` at `exec-limit.js:36-38`.
- Inline run: `tools/tasks/src/cli.ts:9`, `:63`, `:145-155`, `:235`; `tools/tasks/test/inline.test.ts:19-38`; `dg-tasks/RECIPE.md:32`, `:56`, `:71`; dotfiles `skills/herdr-tasks/SKILL.md:37`, `:76`; decided as D8 / M1 in `docs/tasks/plan-workflow-canvas.md:185`, `:68`.
- Earlier decisions: Tasks, Dashboard and Usage headers left out of the shared look (`docs/tasks/plan-rail-style.md:42`, `:47`, `:127`); sharing runs rejected "for now" (`docs/tasks/plan-perf-resources.md:157`); Tasks fan-outs named as a follow-up (`docs/tasks/plan-exec-limit.md:145`, `:170`).
- Planner tier strong (opus), so no consultant (planner rules). Explorers `dv2-explorer-1` (shared keys) and `dv2-explorer-5` (Tasks map) did not reply before the plan was written; the planner confirmed those facts by `rg` and by reading the cited lines.

## Task detail

### T1 Split Tasks main.js
Move, do not edit. Placement (lines at `5248626`, unchanged since `13ef856`):
- `polling.js` (`pollingMethods`): new `startPolling(cx)` holding `init` lines 199-208 verbatim; `locate` 211, `cli` 216, `syncContext` 223, `refresh` 240, `load` 260, `watch` 301, `announce` 310, `act` 364, `saveStore` 373, `persist` 393, `loadAgents` 611, `discoverAgents` 617, `probe` 646.
- `list.js` (`listMethods`): `runScript` 444, `renderList` 961, `scriptRow` 1021, `taskRow` 1040, `inboxRow` 1063, `nextRow` 1077.
- `detail.js` (`detailMethods`): `renderDetail` 1086, `nodeIcon` 1181, `canvasBand` 1190, `renderCanvas` 1208, `togglePin` 1284, `togglePause` 1288, `remove` 1292.
- `editor.js` (`editorMethods`): `edit` 478, `openEditor` 485, `closeEditor` 514, `stepEditor` 523, `stepsOut` 546, `taskById` 560, `stepKind` 566, `reaches` 573, `scriptStep` 582, `pickScript` 588, `addStep` 594, `pickable` 603, `preview` 673, `triggerProblems` 691, `editorProblems` 700, `save` 714, `pickModel` 827, `pickEffort` 837, `range` 849, `dropdown` 865, `switch_` 884, `formCard` 891, `fieldFrame` 897, `addMenu` 1268, `editorBits` 1300, `renderEditor` 1309, `renderSide` 1340, `triggerSide` 1354, `stepSide` 1385, `promptFields` 1449.
- `main.js` keeps the class with `init` (calling `this.startPolling(cx)` where lines 199-208 were) and every other method, then the `Object.assign` line.
- Top-level declarations (lines 23-166, 1473-1487): used by one module, move there; used by two or more, `export` from `common.js`. Each module imports only what it uses from `herdr`, `gpui-kit`, `gpui-base` and the local files.
- Pins: in the `verify` blocks only of the five plans in owns, replace every `dg-tasks/mods/dg-tasks/main.js` with `dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js` (bash brace expansion). No other line of those plans changes.
- RECIPE: the file list gains one line per new file (what it holds, as above).
- `dg-tasks/tests/split.test.mjs` (bun, reads files as text): test "every module imports or declares the top-level names it uses" (the top-level names of `main.js` at `5248626`, written out in the test: its imports and its top-level `const`, `let`, `function`, `class` names; in each of the six files, after removing `//` comments and `"..."` / `'...'` strings, a name used as `(?<![\w$.])NAME\b(?!\s*:)` must be imported or declared in that file); test "main.js installs the four method groups" (the `Object.assign` line and the four imports).

### T2 Dashboard model
Add to `cards.js` (keep every current export until T7): `STORE_VERSION = 2`, `parseStore(text)` returns `{version: 2, cards: [...]}` (v2, and v1 migrated per D6; `cards: []` on bad text), `serializeStore(cards)` (`JSON.stringify({ version: 2, cards }, null, 2) + "\n"`), `labelOf(agent)`, `bindCards(saved, agents, now)` returning `{ bound: [{ card, agent }], saved, changed }` (D1, cap 200, the dropped ids in `dropped`), `URGENCY`, `STATE_LABEL` (`blocked` Blocked, `done` Waiting, `working` Working, `idle` Idle), `orderCards(bound)` (D2), `layoutRows(ids, columns, expanded)` (`expanded` is an array of card ids; array of id rows; an expanded id is a row alone), `toggleExpanded(expanded, id)` (array of card ids in, a new array out). New pure `live.js`: `lastLine(screen, max = 160)` (rule line = a trimmed line of 10+ characters from `─━═`; with two or more rule lines, cut the screen at the second last; return the last non-blank line, trimmed, cut to `max` with "…"; empty gives ""), `parseShortstat(stdout)` (`{ files, add, del }`, all 0 for empty output), `prFor(prs, branch, cwd)` (no machine; null for no branch, `main`, `master`, `HEAD`, `(detached)`; among `sourceBranch === branch`, the one whose `localPath` is `cwd` or a parent of it, else null; no fallback to the only one), `forgeOf(state, machine)` (the machine check of D4, the semantics of dg-prs `forgeFor`: null for no state or when `(state.machine ?? "") !== machine`, else the state; main.js calls it before `prFor`), `taskCounts(value, now, maxAge = 90000)` (null when missing, malformed or older than `maxAge`; latest run per task from `runs` newest first; `{ failing, waiting, running, rows }`, `rows` up to 5 of those, newest first, `{ task, name, status, started }`), `usageOf(data, now, machine)` (null when `data` is missing, its `updatedAt` is over 10 min older than `now`, or `(data.machine ?? "") !== machine`; else reads `data.claude.fiveHour.utilization` and `data.claude.sevenDay.utilization`, as `dg-status-bar/mods/dg-status-bar/usage-card.js:139-140`, and gives `{ fiveHour, sevenDay }`), `prRows(forgeState, max = 5)` (keeps a PR when `(isReviewRequested && !isMine) || ciState === "failure" || reviewState === "changes_requested"`, the same predicate as `dg-status-bar/mods/dg-status-bar/pr-attention.js:31-38`, with a test that runs both on one fixture (V5); `{ key, title, repoShort, number, reason }`), `summary({agents, tasks, prs, inbox, usage, now})` (`now` is for the 90 s age of `tasks`; `prs` = the `prs.count` object `{attention, review, failingCi, changesRequested}` from `prAttention`, `dg-status-bar/mods/dg-status-bar/pr-attention.js`; `inbox` = the `inbox.count` object `{needsYou, alerts}`, `dg-inbox/mods/dg-inbox/counts.js`; `tasks` = the `tasks.runs` value; `{ blocked, waiting, working, idle, failing, approvals, prs, inbox, usage }`, null where a key is missing). The `lastLine` fixture is written in the test (not a captured screen): a few text lines, `✻ Worked for 3s`, a rule, `❯ `, a rule, two footer lines; expected `✻ Worked for 3s`.

### T3 Inbox
`shared-runs.js`: `runsFromShared(value, on, now, maxAge = 45000)` returns null unless `value` is an object with an array `runs`, a number `at` with `now - at <= maxAge`, and `(value.on ?? null) === (on ?? null)`; else `{ runs: value.runs.slice(0, 100), taskFolder: new Map((value.tasks ?? []).map((t) => [t.id, t.folder])) }`. In `loadRuns({ own = false } = {})`, after `on` is known: unless `own`, use `runsFromShared(shared("tasks.runs"), on, Date.now())` when not null (set `this.runsOn`, `this.runs`, `this.taskFolder`, return); else the current code. The shared path keeps the `pruneMarks(this.runs, this.approving)` call that the merged `loadRuns` makes (`:151`). Every `loadRuns` that follows a write calls `this.loadRuns({ own: true })`: the Approve reload (`:394`) and the two seen reloads (`:461`, `:482`). The existing `tasksOn(` call and `run(["history", "--limit", "100"])` stay.

### T4 Tasks limiter and publisher
D10 and D3. The publish line goes right after `this.announce();` in `load`. `cli`'s new second parameter is the only signature change; `act` is the only caller passing `true`.

### T5 Tasks look
D8. Header right: `back ? this.iconButton("back", WC + "chevron-left.svg", "Back", ...) : this.button("new", "+", t, ...)` as today; subtitle is today's `where`. `section` and the list rows are not changed.

### T6 Drop the inline run
`cli.ts`: delete the `run-inline` case (`:145-155`), its help line (`:9`), its name in the usage line (`:235`) and in the comment at `:63`. Delete `tools/tasks/test/inline.test.ts`. `list.js`: delete `runScript`; the `srun-${key}` pill calls `this.runInTab(s.name, s.command, s.dir, cx)` with `running` false; delete the `stab-${key}` icon button. Dotfiles `SKILL.md`: delete line 37; line 76 says `` `run` `` only. plan-workflow-canvas: delete its check 10 line, remove check 10 from its Task Table and Todo citations, remove the `"run-inline"`, `runScript\(s, cx\)` and `stab-\$\{key\}` parts (each `rg -q ...` with its `&&`) from its check 14, and the `run-inline` part from its check 22.

### T7 Dashboard view
D1-D8. The Inbox side card reads `agents.alerts` as `{cards, more}` (first 5 cards). `exec` = `limited(hostExec, { max: 2 })`, and the `git` and `hc read` calls get `on` from the agent's space machine; screen reads `limited((_c, args) => hc(args), { max: 2 })` called as `("hc", ["read", address])`; both lend the timer in `init`, both are released in `close()`. Card: status dot and `spaceName · label`, state label and idle time, expand button (`chevron-down` / `chevron-up` from `WC`); a row of tags (branch, `#number` coloured by `ciState`, `+add −del · files`); the last line, monospace, dim, one line; the extra (D7). Strip under the header. Remove from `cards.js` and its tests what main.js no longer uses (`addCard`, `seedCards`, `agentsWithoutCard`, `moveCard`, `resizeCard`, `removeCard`, `sizeOf`, `SIZES`, `packGrid`, `parseCards`, `serializeCards`, `bodyPreview`); `askUpdate(card, path, address, send)` takes the bound agent's address (null gives "No agent"). Copies: `cp` look.js, exec-limit.js and `dg-nav/mods/dg-nav/icons/dashboard.svg`; add `"dg-dashboard"` to the list at `look-copies.test.js:8` and to its header comment. README and RECIPE describe D1-D8, the store file, `tasks.runs` and the reads; README keeps "page tab".

### T8 Docs
`dg-tasks/RECIPE.md`: `:32` the script ▶ opens a terminal tab (no `run-inline`); `:56` drops `run-inline '<json>'` and adds that every program call goes through `exec-limit.js` (max 3, clicks first); `:71` ("The ▶ on a script now needs `herdr-tasks` too, through `run-inline`...") is rewritten the same way; one line on `tasks.runs` (D3 shape, who reads it). `dg-tasks/README.md`: the script ▶ runs it in a new tab. `dg-inbox/RECIPE.md`: one line on `tasks.runs` and the fallback.

## Tests

- T1: `split.test.mjs` (both tests); every existing Tasks test; edge: a module that uses a helper it did not import fails the first test.
- T2: `cards.test.mjs` gains the V5 cases (restart in a new terminal, adoption, new card and the 200 cap, order with ties, v1 migration, expanded row, `toggleExpanded`); `live.test.mjs` the V5 cases (rule and no-rule screens, empty `shortstat`, PR match and default branch, `forgeOf` of another machine gives null, `usageOf` stale or of another machine gives null, `prRows` agrees with `pr-attention`, stale `tasks.runs`, missing keys as null).
- T3: `shared-runs.test.mjs` (fresh same machine; stale, missing, broken, other machine); edge: `value.tasks` missing gives an empty map.
- T4: n/a for new unit tests (the limiter has its own in dg-changes); V7 and every Tasks test.
- T5: n/a: look only; V3, V4, V8.
- T6: `bun test tools/tasks/test` without the inline test; V4 re-runs plan-workflow-canvas as trimmed.
- T7: the remaining `cards.test.mjs` cases for `askUpdate` (address null; refused send; ok); copy tests.
- T8: n/a: docs; V11.

## Manual steps

Validated by build/tests only, NOT tested live. The person checks:
1. Dashboard with 3+ agents (one Claude Code, one other agent if any): states, idle time, last line, branch, PR, diff, order; dark and light theme; Style density compact and comfortable; header matches Spaces and Inbox.
2. Close an agent and start it again in a new tab of the same space: its card returns with its request and extra.
3. Remove the Tasks panel from the layout (or stop it), wait 60 s: the Inbox still lists runs; with Tasks back, `herdr-tasks` runs from the Inbox stop (e.g. `pgrep -fa 'herdr-tasks history --limit 100'` over a minute).
4. Tasks: list, detail (canvas, history), editor tab (new, edit, save), Run, Retry, Approve, pause, pin, delete; a remote machine if one is set.
5. Script row: ▶ opens a terminal tab (decided: drop).

## Todo

- [x] T1 split (V1, V2, V3, V4)
- [x] T2 Dashboard model (V5)
- [x] T3 Inbox shared runs (V6)
- [x] T4 Tasks limiter and publisher (V3, V4, V7)
- [x] T5 Tasks look (V3, V4, V8)
- [x] T6 Drop the inline run (V2, V3, V4, V9)
- [x] T7 Dashboard view (V5, V10)
- [x] T8 Docs (V4, V11)
- [ ] Manual 1 Dashboard live
- [ ] Manual 2 Agent restart keeps its card
- [ ] Manual 3 Inbox without Tasks
- [ ] Manual 4 Tasks views and actions
- [ ] Manual 5 Script row opens a tab

## As built

Deviations (validated by checks only, NOT tested live):
- T7 used `chevron-right` (collapsed) and `chevron-down` (expanded): workspace-chrome has no `chevron-up.svg`.
- T2: `summary` takes `usage` as the result of `usageOf`; `orderCards` breaks urgency ties by oldest `since`, then `"<space> <label>"`.
- T1: `split.test.mjs` also blanks template-literal text and has a third test of the scanner itself; the `FORCE_FALLBACK` note in `dg-tasks/RECIPE.md` now says `detail.js`.
- T3: every reload after a write (Approve, two seen reloads) calls `loadRuns({ own: true })`; the merged `pruneMarks` call is kept (PR #15 merged first, base `5248626`).
- T6: a first edit of `cli.ts` removed extra cases and was redone from HEAD (no escalation); `dotfiles` `SKILL.md` edited, not committed.
- Gates answered "go" 2026-12-12: drop `run-inline`, keep T3, keep T6 here.
- T8 located the RECIPE mentions with `rg` (lines shifted after T1).

Planner: opus/high, 270672 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/11/3 then 0/4/4

## Baseline
```text
52486260e607c0a55db66f192ae6aea5528cd559
?? docs/tasks/plan-dashboard-v2.md
```
