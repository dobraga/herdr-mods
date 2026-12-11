# Plan: faster file open, clicks before background work, fewer idle programs and redraws

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

A file opens sooner, and a timing log shows where its time goes. Explorer clicks run before queued background work. Idle Herdr starts fewer programs and redraws less; unused code is gone.

## Approach

Measured here: Herdr adds about 73 ms to every program it starts; opening a diff starts six in a row. Idle, Herdr started 324 to 646 programs a minute, and the Inbox redraws the whole window 2.5 times a second.

- File open: an opt-in timing log; the diff's independent git reads run together and the repo root is remembered.
- Clicks first: the Explorer's queue (from the exec-limit plan) serves clicks before waiting background calls; this extends that queue. Opening a file never waits in that queue.
- Background reads that only feed the screen pause while another app is in front, as system figures already do.
- The Inbox redraws only when a card comes or goes, an agent's status or sequence changes, or an error shows. Unused helpers and one unused file go.

## Steps

- T1 File view: timing log, fewer serial git calls
- T2 Explorer queue serves clicks first
- T3 Inbox redraws only on change
- T4 Status bar: media poll pauses when hidden
- T5 PRs: branch reread pauses in background
- T6 Skills: rescan pauses in background
- T7 Remove unused helpers and file

## Tests

- V1 File view: tests, check, log, parallel reads.
- V2 Queue: click order tests, equal copies, clicks marked.
- V3 Inbox: tests, check, redraw on change only.
- V4 Status bar: tests, check, media gate.
- V5 PRs: tests, check, background gate.
- V6 Skills: tests, check, gate, 5 min report.
- V7 Unused code gone; tests and checks pass.
- Manual: timing log of 5 diff and 5 file opens.
- Manual: programs and CPU over 60 s idle, before and after.
- Manual: Inbox, media pill, PR branch, Skills still update.
- Manual: Explorer commit during a refresh starts at once.

## Risks

- Paused figures can be one tick old after returning to Herdr.
- The 73 ms is Herdr's own; this shortens the chain only.

## Open questions

- Gate: run all seven (recommended; T1 and T2 first, they answer the slow file open), or which?
- M10: The Explorer Files tab folder expand (`files-tree.js`) shares the limiter and is a click. Include it in T2? Default: no; T2 stays at the eight `main.js` calls.
- Report the 73 ms to Herdr with the log numbers? Default: yes, by the person.
- File view behind the limiter, retrying when Herdr is busy? Default: in the exec-limit follow-up plan.
- Draw the Explorer changes list lazily? Default: no.
- One shared copy of helpers five mods repeat? Default: no.
- Pause Tasks and Inbox run reads in background? Default: no, they toast.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; core = herdr-core, the per-machine process that runs `exec` calls (refuses the 17th at once); `exec(cmd, args, {cwd, on, timeout})` = Herdr's call that runs one program; `hc` = Herdr's CLI (`hc exec` runs one program through the core); mod = a plugin folder `dg-*/mods/dg-*`; Explorer = `dg-changes`; file view = `dg-file-view`; status bar = `dg-status-bar`; PRs = `dg-prs`; Inbox = `dg-inbox`; Skills = `dg-skills`; Tasks = `dg-tasks`; tab bar = `dg-tabs`; limiter = the function `limited(exec, opts)` of `exec-limit.js` returns (byte copies in dg-changes, dg-prs, dg-spaces, dg-status-bar; source dg-changes; FIFO per machine; built by plan-exec-limit); lane = one limiter's per-machine counter and queue; click call = an `exec` started by a person's action (click, key, typed search); background call = any other (refresh, poll, fetch, scan); `exec.user` = the new limiter entry for click calls (T2); `cx.notify()` = asks Herdr to redraw, and every redraw of a mod redraws the whole window (`~/.config/herdr-app/AGENTS.md:1298-1299`); `window()?.active` = false while another app is in front; RECIPE = a mod's `RECIPE.md` design notes; `herdr-app check <dir>` = Herdr's mod validator ("check passed"); trace file = `~/.config/herdr-app/data/dg-file-view/open-trace.jsonl`, written only while `~/.config/herdr-app/data/dg-file-view/trace-on` exists; herdr-sample = the measurement script under Manual steps; `gpui-kit.d.ts` = editor type stubs copied into each mod (git-ignored); `icon-map.js` = the icon lookup file copied byte for byte into four mods; `skill_usage.py` = the script Skills runs for its usage report; `machine-io.js` = the per-machine exec and file helper copied into several mods; `files-tree.js` = the Explorer Files tab tree; `history-view.js` = the Explorer commit history list; `media.js` = the status bar's media-player reader; `herdr-tasks history` and `ls` = Tasks CLI calls (`tools/tasks/src/cli.ts`) that list runs and tasks; F1-F15 = findings below; plan-exec-limit, plan-spaces-picker, plan-session-hibernate, plan-powertools-learnings, plan-machine-follow, plan-visual-polish-explorer-skills-inbox, plan-orca-top5 = plans in `docs/tasks/`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/powertools-learnings` (reused, no new branch). Ranges (line numbers at HEAD `2adac79`; workers find each by its text):

- T1: `dg-file-view/mods/dg-file-view/main.js:4` (import `appHome`), `:455` `init` (trace flag, init time, `this.tops`), `:889` `commitMode` (trace carrier), `:1122-1240` `load` (timing steps, parallel reads, root cache), `:2832` `render` (renamed `renderBody`, new thin `render`); `dg-file-view/RECIPE.md` `## Watch out` (`:75-96`, one bullet). Behaviour change: yes (diff reads run together; trace only when switched on).
- T2: `dg-changes/mods/dg-changes/exec-limit.js:1-63` (whole file; copied over the three other copies); `dg-changes/tests/exec-limit.test.mjs` (tests appended); `dg-changes/mods/dg-changes/main.js:467`, `:606`, `:619`, `:633`, `:821`, `:852`, `:889`, `:913` (`exec(` becomes `exec.user(`); `dg-changes/RECIPE.md` `## Watch out` (one bullet). Behaviour change: yes.
- T3: `dg-inbox/mods/dg-inbox/main.js:160-185` (`scan`); `dg-inbox/RECIPE.md` `## Watch out` (`:80-100`, one bullet). Behaviour change: yes.
- T4: `dg-status-bar/mods/dg-status-bar/main.js:397-398` (`pollMedia` head); `dg-status-bar/RECIPE.md` `## Watch out` (`:111-125`, one bullet). Behaviour change: yes.
- T5: `dg-prs/mods/dg-prs/main.js:4` (import `window`), `:42` (timer); `dg-prs/RECIPE.md` `## Watch out` (`:65-78`, one bullet). Behaviour change: yes.
- T6: `dg-skills/mods/dg-skills/main.js:7` (import `window`), `:69` (new `MAINT_TTL` after `CONN_TTL`), `:126` (timer), `:145` (`m.at`); `dg-skills/RECIPE.md` `## Maintenance` (`:26-35`, one sentence). Behaviour change: yes.
- T7: `dg-tabs/mods/dg-tabs/main.js:22-46` (`tabStatusBadge`), `:57-58` (`folderKey`, `localId`), `:60-93` (`place`, `rule`, `reach`, `deepest`, `folderOf`); `dg-tabs/RECIPE.md:73`; `dg-inbox/mods/dg-inbox/items.js:136` (`unseenCount`); `dg-tasks/mods/dg-tasks/detect.js:104-105` (`defaultScript` and its comment); delete `dg-tasks/mods/dg-tasks/match.js`; `dg-tasks/RECIPE.md:49`, `:76`. Behaviour change: no.
- Not touched: `machine-io.js`, `look.js`, `repos.js` copies, `dg-spaces/mods/dg-spaces/main.js`, `dg-changes/mods/dg-changes/files-tree.js`, `dg-session-restore`, every other mod, `docs/tasks/plan-session-hibernate.spec.md` (dirty, another plan) and every other plan.

Prerequisites: HEAD `2adac79` (`git rev-parse --short HEAD`, 2026-12-11; it commits plan-exec-limit's code and plan-spaces-picker's restyle). `git status --short` is clean for every owned path; the only dirty files are `docs/tasks/plan-session-hibernate.spec.md` (modified) and `docs/tasks/archive/2026-12-remote-media-preview.md` (untracked), neither owned. Tools on PATH: `bun`, `rg`, `cmp`, `herdr-app`, `hc`, `python3` (`which`, 2026-12-11). Baseline (run by the planner at `2adac79`): `bun test` passes for dg-inbox (46), dg-status-bar (62), dg-skills (45), dg-tabs (5), dg-tasks (10), dg-prs `machine-io` and `space-match` (15), dg-file-view (69), dg-changes (90); `herdr-app check` passes for dg-inbox, dg-status-bar, dg-skills, dg-tabs, dg-tasks, dg-prs, dg-file-view, dg-changes, dg-spaces. Open plans naming owned paths (checks of other plans are named "check N"): (1) `plan-exec-limit` (in `docs/tasks/`, code committed in `2adac79`, not closed: Status still draft, manual steps open) owns every `exec-limit.js` copy, `exec-limit.test.mjs`, Explorer `main.js` and RECIPE, status bar `main.js` and RECIPE, PRs `main.js` and RECIPE. Its checks 1-2 (limiter tests, copy test) keep passing: T2 only appends tests and keeps the copies equal (V2 runs both). Its check 4 pins `const exec = limited(hostExec, { max: 4 })` and the serial fetch in Explorer `main.js` (kept, copied into V2); check 6 pins status bar `limited(hostExec, { max: 3 })`, `pollDelay(`, `sampleFailed(`, `forgeFailure(` (copied into V4); check 8 pins PRs `exec as hostExec`, `helperError`, `pythonRunner(` (copied into V5). This plan extends that plan's queue (T2) instead of reopening it: that plan is implemented, and T2 changes no behaviour its checks cover. (2) `plan-spaces-picker` (in `docs/tasks/`, committed in `2adac79`, not closed) owns `dg-spaces` files and `look.js` copies; this plan touches only `dg-spaces/mods/dg-spaces/exec-limit.js` (T2 copy). (3) `plan-powertools-learnings` (checks pass, open for manual steps): checks 10-11 pin file view `on_size_change`, `commitMode(`, `modeWanted` and the RECIPE words "until the new content" (kept; the code pins copied into V1); checks 12-13 pin status bar tests and the `pollSys` gate (copied into V4); check 7 runs tab bar tests (V7 runs them too); check 6 pins Explorer search code (untouched); `dg-changes/RECIPE.md` gets one appended bullet. (4) `plan-machine-follow` (checks pass): check 6 status bar `./machine-io.js`, `forgeFailure(`; check 9 PRs `helperError`, `forgeFor(`, `pythonRunner(`; checks 16-18 Inbox tests, `tasksOn(`, `runs = [], notifs = [] }` in `items.js` and `machine-io` in `dg-inbox/RECIPE.md`; checks 19-21 Skills tests and its `machine-io` import. None of those lines change; V3-V7 rerun or copy them. (5) `plan-visual-polish-explorer-skills-inbox` (checks pass): check 10 pins Skills `this.refreshMaint(cx)` and `this.refresh(cx, true, true)` (kept, copied into V6); checks 11-14 pin Inbox look and answer handlers and `items.js` (untouched lines); checks 3 and 5 pin Explorer files (untouched). (6) `plan-tasks-detail-look` (checks pass): check 6 pins words in `dg-tasks/RECIPE.md` (Detail view, `trash.svg`, `pause.svg`); T7 drops only its lines 49 and 76. (7) `plan-project-search` (implemented on another branch): names `dg-file-view/RECIPE.md` as context; T1 appends one bullet. (8) `plan-orca-top5` (not started): owns Inbox and tab bar files; merge conflicts only. (9) `plan-session-hibernate`: not touched.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 File view: opt-in open trace (init, each read, commit, render), status/HEAD/branch reads in parallel, repo root cached, RECIPE | medium | mid | Modify `dg-file-view/mods/dg-file-view/main.js`; Modify `dg-file-view/RECIPE.md` | - | 1 | V1 |
| T2 Limiter: `exec.user` queues click calls before background calls; tests; copies; eight Explorer click calls use it; RECIPE | medium | mid | Modify `dg-changes/mods/dg-changes/exec-limit.js`; Modify `dg-prs/mods/dg-prs/exec-limit.js`; Modify `dg-spaces/mods/dg-spaces/exec-limit.js`; Modify `dg-status-bar/mods/dg-status-bar/exec-limit.js`; Modify `dg-changes/tests/exec-limit.test.mjs`; Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/RECIPE.md` | - | 1 | V2 |
| T3 Inbox `scan` redraws only when a card came or went, an agent's status or sequence changed, or an error showed; drop unused `agentList`; RECIPE | low | cheap | Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-inbox/RECIPE.md` | - | 1 | V3 |
| T4 Status bar `pollMedia` skips when the media pill is off or another app is in front; RECIPE | low | cheap | Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/RECIPE.md` | - | 1 | V4 |
| T5 PRs 10 s branch reread skips while another app is in front; RECIPE | low | cheap | Modify `dg-prs/mods/dg-prs/main.js`; Modify `dg-prs/RECIPE.md` | - | 1 | V5 |
| T6 Skills 30 s rescan skips while another app is in front; maintenance report only when open or 5 min old; RECIPE | low | cheap | Modify `dg-skills/mods/dg-skills/main.js`; Modify `dg-skills/RECIPE.md` | - | 1 | V6 |
| T7 Delete unused code: tab bar helpers, `unseenCount`, `defaultScript`, `match.js`; RECIPE lines | low | cheap | Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `dg-tabs/RECIPE.md`; Modify `dg-inbox/mods/dg-inbox/items.js`; Modify `dg-tasks/mods/dg-tasks/detect.js`; Delete `dg-tasks/mods/dg-tasks/match.js`; Modify `dg-tasks/RECIPE.md` | - | 1 | V7 |
| T8 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-perf-resources.md` | T1, T2, T3, T4, T5, T6, T7 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-perf-resources.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Priority (impact against risk, from the findings): T1 and T2 high impact (the slow file open the person reported; Explorer clicks), medium risk; T3 high impact, low risk; T4 and T5 medium impact, low risk; T6 low to medium impact, low risk; T7 low impact (simpler code), low risk. Group 1 owns are disjoint (T2 and T4 touch different status bar files, T2 and T5 different PRs files, T3 and T7 different Inbox files).

## Checks

```verify
V1: F=dg-file-view/mods/dg-file-view/main.js; bun test dg-file-view/tests && herdr-app check dg-file-view/mods/dg-file-view 2>&1 | grep -q 'check passed' && rg -qF 'open-trace.jsonl' $F && rg -qF 'trace-on' $F && rg -qF 'this.tops = new Map()' $F && rg -qF 'renderBody(cx)' $F && ! rg -qF 'const status = isCommit ? null : await git([' $F && ! rg -qF 'const ref = await git(["symbolic-ref", "-q", "HEAD"]);' $F && rg -q 'commitMode\(' $F && rg -q 'modeWanted' $F && rg -q 'on_size_change' $F && rg -q 'open-trace' dg-file-view/RECIPE.md
V2: E=dg-changes/mods/dg-changes/exec-limit.js; M=dg-changes/mods/dg-changes/main.js; bun test dg-changes/tests && for m in dg-changes dg-status-bar dg-spaces dg-prs; do cmp -s $E $m/mods/$m/exec-limit.js && herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done && rg -qF 'run.user = ' $E && rg -qF 'test("click calls start before queued background calls"' dg-changes/tests/exec-limit.test.mjs && test "$(rg -c 'exec\.user\(' $M)" = 8 && rg -qF 'const exec = limited(hostExec, { max: 4 });' $M && rg -qF 'await exec("git", ["fetch", "--prune"]' $M && rg -q 'exec\.user' dg-changes/RECIPE.md
V3: F=dg-inbox/mods/dg-inbox/main.js; bun test dg-inbox/tests && herdr-app check dg-inbox/mods/dg-inbox 2>&1 | grep -q 'check passed' && ! rg -q 'agentList' $F && rg -qF 'if (changed) cx.notify();' $F && ! rg -qF 'finally { this.scanning = false; cx.notify(); }' $F && rg -q 'tasksOn\(' $F && rg -q 'redraws only when' dg-inbox/RECIPE.md
V4: F=dg-status-bar/mods/dg-status-bar/main.js; bun test dg-status-bar/tests && herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed' && rg -qF 'if (!cfg.showMedia) {' $F && rg -qF 'if (this.mediaBusy || window()?.active === false) return;' $F && ! rg -qF 'if (this.mediaBusy) return;' $F && rg -q 'pollDelay\(' $F && rg -q 'sampleFailed\(' $F && rg -q 'forgeFailure\(' $F && rg -qF 'const exec = limited(hostExec, { max: 3 });' $F && rg -q 'media poll' dg-status-bar/RECIPE.md
V5: F=dg-prs/mods/dg-prs/main.js; bun test dg-prs/tests/machine-io.test.mjs dg-prs/tests/space-match.test.mjs && herdr-app check dg-prs/mods/dg-prs 2>&1 | grep -q 'check passed' && rg -qF 'cx.timer.every(10000, (cx) => { if (window()?.active !== false) this.refreshSession(cx, true); });' $F && rg -q 'theme, window \} from "herdr"' $F && rg -q 'exec as hostExec' $F && rg -q 'helperError' $F && rg -q 'pythonRunner\(' $F && rg -q 'forgeFor\(' $F && rg -q 'another app' dg-prs/RECIPE.md
V6: F=dg-skills/mods/dg-skills/main.js; bun test dg-skills/tests && herdr-app check dg-skills/mods/dg-skills 2>&1 | grep -q 'check passed' && rg -qF 'const MAINT_TTL = 5 * 60 * 1000;' $F && rg -qF 'if (this.maintOpen || Date.now() - (this.maint.at ?? 0) >= MAINT_TTL) this.refreshMaint(cx);' $F && rg -qF 'm.at = Date.now();' $F && rg -qF 'if (window()?.active === false) return;' $F && rg -q 'this\.refresh\(cx, true, true\)' $F && rg -q 'from "./machine-io.js"' $F && rg -q 'every 5 min' dg-skills/RECIPE.md
V7: test ! -e dg-tasks/mods/dg-tasks/match.js && ! rg -q 'match\.js' dg-tasks/RECIPE.md && ! rg -q '\b(tabStatusBadge|folderKey|localId|folderOf|deepest)\b' dg-tabs/mods/dg-tabs/main.js && ! rg -q '^function (place|rule|reach)\(' dg-tabs/mods/dg-tabs/main.js && ! rg -q 'tabStatusBadge' dg-tabs/RECIPE.md && ! rg -q 'unseenCount' dg-inbox/mods/dg-inbox/items.js && rg -q 'runs = \[\], notifs = \[\] \}' dg-inbox/mods/dg-inbox/items.js && ! rg -q 'defaultScript' dg-tasks/mods/dg-tasks/detect.js && bun test dg-tabs/tests dg-inbox/tests dg-tasks/tests && for m in dg-tabs dg-inbox dg-tasks; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
```

The session runs each check with `bash -c` from the repo root. On the baseline V1-V7 fail on their new patterns and pass on every kept pin.

## Findings (full)

Measured or read on 2026-12-11 at `2adac79` unless noted. Impact and risk are the planner's judgement from the evidence.

| id | finding | evidence | impact | risk of the fix | goes to |
|---|---|---|---|---|---|
| F1 | Every program Herdr starts costs about 73 ms on top of the program itself | `hc exec true` 73-75 ms (5 runs); `hc exec sleep 0.1` 174 ms, `sleep 0.2` 273 ms; 4 parallel `hc exec true` 81 ms; `hc machine ls --json` and `hc --version` 2 ms; direct `git rev-parse --show-toplevel` 2 ms (bash `date +%s%N` timing). A mod's `exec` is assumed to pay the same [UNVERIFIED: T1 trace] | high: every serial chain of calls | none here (Herdr core) | T1, Open question |
| F2 | A diff open runs six calls strictly one after another | `dg-file-view/mods/dg-file-view/main.js:1159` toplevel, `:1172` status, `:1173` HEAD, `:1191` diff, `:1206` branch, `:1229` line count. The same six commands take 21-22 ms in a shell (3 runs, bash, this repo, `dg-changes/mods/dg-changes/main.js`); status, HEAD and branch together 3 ms. So about 6 x 73 = 440 ms of Herdr overhead before the diff shows [UNVERIFIED: T1 trace]. A plain file open is one `readTextFile` (`:1274`), no program | high: the slow open the person reports | medium | T1 |
| F3 | Opening a file never waits in the exec-limit queue | `dg-file-view` has no `exec-limit.js` (`ls dg-*/mods/*/exec-limit.js`: dg-changes, dg-prs, dg-spaces, dg-status-bar) and imports `exec` from `herdr` (`main.js:4`). The Explorer opens files with `openFileTab` (`dg-changes/mods/dg-changes/main.js:105`), from `pick` (`:495`), `historyClick` (`:757`) and `files-tree.js:240`, none of which runs `exec` first. So queue wait is 0 for a file open, by construction | finding only | - | T1 trace records it as 0 |
| F4 | Explorer clicks wait FIFO behind background calls | The limiter is one FIFO per machine (`exec-limit.js:28-35`, `:50-55`), max 4 (`main.js:17`). A refresh runs one `loadRepo` per repo (`main.js:439`), each up to 7 calls in a row (`:346-391`); with R repos up to 7R calls can be queued, each at least 73 ms (F1), ahead of a commit, stage, branch list or search. Click calls: `:467`, `:606`, `:619`, `:633`, `:821`, `:852`, `:889`, `:913` [wait size UNVERIFIED: Manual step 5] | high for Explorer actions | medium | T2 |
| F5 | Idle Herdr starts hundreds of programs a minute | herdr-sample, 60 s, 3 runs: 324 (107 git, 87 sh, 34 head, 23 busctl, 10 df, 10 find, 8 ps, 7 + 7 bun `tools/tasks/src/cli.ts` ls and history, 2 + 2 python3 `skill_usage.py`), 376, 646 (255 git, 185 busctl with a media player open, 96 sh, 31 head, 14 find); herdr-app CPU 3.5 %, 5.3 %, 6.0 %. A 30 s attribution by working folder showed Explorer status and diff reads, Spaces branch reads across spaces' repos, and `rev-parse` from PRs and Tasks. Samples were taken while Herdr was the window in use [UNVERIFIED] | medium | - | T4-T6, Manual step 2 |
| F6 | The Inbox redraws the whole window every 400 ms | Timer `dg-inbox/mods/dg-inbox/main.js:62`; `scan` ends with `cx.notify()` in `finally` whatever happened (`:184`); a redraw redraws the whole window (`AGENTS.md:1298-1299`); its render ranks all items once per filter chip (`:573`). `this.agentList` is written (`:165`) and never read | high (2.5 redraws a second, always) | low | T3 |
| F7 | Media polling runs when its pill is off and while Herdr is in the background | Timer every 2 s (`dg-status-bar/mods/dg-status-bar/main.js:262`); `pollMedia` guards only `mediaBusy` (`:397-398`); `readPlayers` runs `busctl --user --no-legend list` plus 6 `busctl get-property` per player (`media.js:41-43`, `:122-125`); the pill is gated on `cfg.showMedia` only when drawn (`main.js:1012`). Measured 23-24 busctl a minute with no player, 185 with one (F5) | medium | low | T4 |
| F8 | PRs reread repos and branches every 10 s, also in background | `dg-prs/mods/dg-prs/main.js:42`; `refreshSession` (`:111`) runs `discoverRepoRoots` (`repos.js:56-70`: up to 2 `rev-parse` and 1 `find`) and 2 git calls per repo; render already rereads on a focus or folder change (`:244`) | medium | low | T5 |
| F9 | Skills rescan and rebuild the maintenance report every 30 s, also in background and with the section closed | `dg-skills/mods/dg-skills/main.js:126`; the scan is one `sh` script (`:28`); `refreshMaint` (`:140-170`) runs `test` plus `skill_usage.py report` and `doctor` (40-60 ms CPU and 20 MB each, `/usr/bin/time`); the report also feeds skill rows (`:307-308`), so it cannot stop entirely | low to medium | low | T6 |
| F10 | Unused code | `dg-tabs/mods/dg-tabs/main.js:22` `tabStatusBadge`, `:57` `folderKey`, `:58` `localId`, `:60-93` `place`, `rule`, `reach`, `deepest`, `folderOf` (each named only at its definition or inside that block; `dg-tabs/RECIPE.md:73` already says "Safe to omit"; Herdr's own `tabs/main.js` has none of them); `dg-inbox/mods/dg-inbox/items.js:136` `unseenCount`; `dg-tasks/mods/dg-tasks/detect.js:105` `defaultScript`; `dg-tasks/mods/dg-tasks/match.js` imported nowhere (`rg 'match\.js'`; `dg-tasks/RECIPE.md:49`, `:76`). No test imports any of them | low (simpler code) | low | T7 |
| F11 | Already paused in background, no change | Explorer `main.js:262`, `:299`; Files `dg-files/mods/dg-files/main.js:28`, `:187`; status bar `pollSys` `main.js:545` (plan-powertools-learnings T6) | - | - | - |
| F12 | Cheap or deliberate polls, no change | Agents 2 s `readNative` reads one file, no redraw when unchanged (explorer-2); Tasks 1 s `syncContext` compares memory only (explorer-3); Spaces 250 ms `checkNew` is a fork of Herdr's own mod and already limits its fallback git to an active window (`dg-spaces/mods/dg-spaces/main.js:474`); status bar 3 s `readContext` (`main.js:300`) reads one small file and backs up the local folder watch (`:318`) for remote machines | low | - | Non-goals |
| F13 | Tasks and Inbox both start `herdr-tasks history` and `ls` (bun, about 55 MB each) every 30 s | Inbox `main.js:64`, `:124`; Tasks `main.js:165`, `:240`; `/usr/bin/time`: 30 ms, 54-58 MB each. Both toast finished runs, so they keep running in background | low | medium (shared state between mods) | Open question |
| F14 | Lists drawn whole | Only Explorer history is virtual (`history-view.js:209`); the Explorer changes list (`main.js:1150`, at most 1000 entries per repo, `:387`, `:391`), Skills plugins (`dg-skills/.../main.js:686`), Tasks (`:841`, `:846`) and Inbox (`:560`) draw every row (explorer-5) | low unless a repo has hundreds of changes | medium | Open question |
| F15 | Size and memory | `gpui-kit.d.ts` (830 KB, 18 copies) is git-ignored (`.gitignore`) and editor-only (`dg-agents/RECIPE.md:45`); `icon-map.js` (84 KB, 4 byte copies, `dg-changes/tests/files-copies.test.js`) loads once per mod; herdr-app RSS 77 MB after 18 h (`ps`, 2026-12-11), no sign of a leak; small helpers repeated across mods: `openFileTab` 5, `location` 5, `joinPath` 4, `find` 4, `narrow` 3, `tryJson` 4 within Skills (explorer-6) | low | medium (another byte-copied file) | Open question, Non-goals |

## Decisions

1. **File open: measure in the mod, and shorten the chain now (T1).** F1 and F2 already show where most time goes (about 73 ms per program, six in a row), so the fix does not wait for the log. The trace splits one open into: time from the copy's `init` to `load` (a new tab), each read (`exec` or `readTextFile`) with its ms, time to `commitMode`, and the JS time of the first `render` after it. Queue wait is recorded as 0 because the file view has no limiter (F3). Drawing time on screen (paint) is not visible to a mod; the render figure is JS time only. The trace is off unless the file `trace-on` exists, so normal use pays one file read per copy at `init`.
2. **Parallel reads and a root cache (T1).** After the toplevel, `status`, `rev-parse --verify HEAD` and, only when a stage view will be offered (`changes` or `staged`, not whole-file, not a commit), `symbolic-ref` run in one `Promise.all`. The toplevel is remembered per `(on, slot.root)` in `this.tops` and dropped when the diff call fails. Serial levels go from 6 to 4, or 3 on a cache hit. The line count stays after the diff (it needs the diff's result).
3. **Clicks first in the queue, extending plan-exec-limit (T2).** `run.user(cmd, args, opts)` puts the job before the first background job waiting in its lane; background jobs keep FIFO among themselves; a job retried after the busy error goes back at the front of its own kind (click calls first, then background calls). No reserved slot (Approach). The limiter is per mod, so this orders the Explorer's own calls; across mods the core still counts 16 per machine, and the file view keeps its 2-slot headroom from plan-exec-limit's numbers (14 of 16). It belongs with that plan's queue, but that plan is implemented and committed (`2adac79`), so the change is a task here that keeps every one of its checks. The person asked for manual actions to jump the queue; the wait it removes is not yet measured, so Manual step 5 runs before T2 lands and again after.
4. **Which Explorer calls are clicks.** `openBranchMenu` (`:467`), `grep` (`:606`, `:619`, `:633`, typed search), `syncGit` (`:821`), `gitOp` (`:852`: stage, unstage, discard), `commit` (`:889`), the branch switch in the popup (`:913`). History (`historyGit`, `:733`) stays background: refresh also reloads it.
5. **Inbox redraw (T3).** `scan` sets `changed` when it deletes a card, after each `inspect` (a status or sequence change), and in `catch`; `finally` redraws only then. Agent status shown elsewhere in the panel still redraws: Herdr reruns `render` when agents change (`AGENTS.md:1270-1272`), and the 60 s timer (`main.js:65`) still redraws times.
6. **Background gate (T4-T6).** The repo's rule is `window()?.active === false` (F11, accepted in plan-powertools-learnings). Only reads that feed the screen pause: media, PR branches, Skills rescan. Tasks and Inbox run reads, forge sync and Inbox scans are not paused, because they toast (F13). `active` (another app in front) is used, not `visible`, as plan-powertools-learnings decided: the polls pause when the window is not the one in use, not only when hidden.
7. **Media pill off (T4).** With `cfg.showMedia` false, `pollMedia` clears `media.state` once (and closes the card), then returns at once; turning it on again sets the state on the next tick.
8. **Skills report (T6).** The 30 s timer rebuilds the maintenance report only while its section is open or when the last try is 5 min old (`MAINT_TTL`); `refreshMaint` stamps `m.at` when it starts, so a failing report is not retried every 30 s.
9. **Unused code (T7).** Deleted, not commented out; RECIPE lines that list it go.

```mermaid
flowchart LR
  C["click in Explorer / Files tab"] -->|"openFileTab: shared slot, no exec"| V["file view copy: init (new tab)"]
  V --> L["load(): seq, watch"]
  L --> T{"toplevel cached?"}
  T -->|no| R1["exec git rev-parse (~73 ms)"] --> P
  T -->|yes| P["Promise.all: status | HEAD | symbolic-ref"]
  P --> D["exec git diff"] --> N["exec line count"] --> M["commitMode"] --> RB["render (JS time traced)"]
```

## Alternatives considered

- **Wait for the trace before changing the reads:** rejected (Decision 1); the chain cost is already measured with `hc exec`, and the trace still shows before and after when it lands first in the task.
- **Put the file view behind a limiter now:** rejected here; plan-exec-limit's Open question already gives the other mods a follow-up plan, and a limiter would only add a wait to calls that are all clicks.
- **A slot kept for clicks (`reserve`):** rejected (Approach); it also changes plan-exec-limit's pinned `{ max: 4 }` line.
- **One limiter for all mods with global priority:** rejected; plan-exec-limit rejected a shared runtime as unproven.
- **Slower timers instead of the background gate:** rejected (Approach).
- **Moving Inbox `scan` into `render`:** rejected; `inspect` is async and reads the screen, which render must not await.
- **Sharing Tasks' run list with the Inbox through a shared key:** rejected for now (F13 Open question); the Inbox must work without the Tasks panel.

## Non-goals

- Herdr's per-program overhead (F1) itself; the Spaces 250 ms check, Agents 2 s read, Tasks 1 s context check and status bar 3 s context read (F12); the Explorer's own 10 s poll and watch (upstream design, `AGENTS.md:1480-1481`); lazy lists (F14); a shared helper file (F15); `gpui-kit.d.ts` copies (git-ignored); `dg-session-restore` timers (plan-session-hibernate); concurrency caps (plan-exec-limit).

## Risks

- After coming back to Herdr, the media pill, PR branches and the Skills list can be one tick old (2 s, 10 s, 30 s).
- An Inbox change that `scan` does not flag shows at the next agent change or the 60 s redraw.
- Parallel reads add one `symbolic-ref` call when a stage view follows, and three calls run at once instead of one (within the core's 16).
- The trace file grows while switched on; it keeps the last 200 lines.
- In stage views the branch is read before the diff instead of after it, so a checkout in the gap moves by one diff call; `guard()` still refuses a stage after the checkout moved.
- Skill rows that use the maintenance report can be up to 5 min old while its section is closed (open it or press Refresh to rebuild).

## Rollback

`git revert` the task commits; delete `~/.config/herdr-app/data/dg-file-view/trace-on` and `open-trace.jsonl`. No other state is stored.

## Context

- Herdr docs: timers keep running while hidden (`~/.config/herdr-app/AGENTS.md:1151-1154`, `:1307-1310`); render reruns on live data (`:1270-1272`); every redraw redraws the whole window (`:1298-1299`); `window()` `active`/`visible` (`~/.config/herdr-app/herdr.d.ts:331-345`); lazy lists (`AGENTS.md:1337-1340`); `console.log` exists but its output place is not documented (`AGENTS.md:1494`), hence a trace file.
- Limiter as built: `dg-changes/mods/dg-changes/exec-limit.js:1-63`; its 12 tests `dg-changes/tests/exec-limit.test.mjs:14-154` (fresh fake `exec` per test, `flush()` helper at `:6`).
- Explorer: `const exec = limited(hostExec, { max: 4 })` `main.js:17`; serial fetch `:280`.
- Research subagents: 6 (the status bar timers one sent no reply, so the planner read them directly; Inbox and Agents; Spaces, Tasks, Files, Explorer, Skills ticks; Herdr docs; list rendering; repeated and unused code). No consultant (strong planner). The file-open findings (F1-F4) were added on the person's request during planning and measured by the planner.

## Task detail

### T1 File view

In `dg-file-view/mods/dg-file-view/main.js`:
1. Add `appHome` to the `herdr` import (`:4`; `checking`, `readTextFile` and `writeTextFile` are already imported there) and add `import * as fs from "fs/promises";` (as `dg-inbox/mods/dg-inbox/main.js:11` does).
2. `init` (`:455`): `this.initAt = Date.now(); this.firstLoad = true; this.tops = new Map(); this.curTrace = null; this.traceOpen = null;` and `this.tracing = checking() ? Promise.resolve(false) : readTextFile(`${appHome()}/data/dg-file-view/trace-on`).then((t) => t !== null, () => false);` (`readTextFile` resolves `null` when the file is absent, so only an existing `trace-on` turns the trace on) (a promise: `load` awaits it in step 4, so the first open is traced too).
3. Helpers on the class: `traceStep(tr, name, t0)` pushes `[name, Date.now() - t0]` when `tr`; `traceWrite(entry)` appends `JSON.stringify(entry)` as one line to `${appHome()}/data/dg-file-view/open-trace.jsonl`, all inside one `try { ... } catch {}` (errors are ignored): `await fs.mkdir(folder, { recursive: true })`; `previous = await readTextFile(file).catch(() => null)`; text = the last 199 lines of `previous` plus the new line; `await writeTextFile(file, text, previous)`; if that throws (another copy wrote first), read the file again and write once more with the new `previous`.
4. `load` (`:1122`): as the first statement inside the `cx.spawn(async (cx) => { ... })` callback of `load`, before its `try` (so the `open-with` branch waits for it too), `const tracing = await this.tracing; if (seq !== this.loadSeq) return;` (a stale load returns and the newer load resets `this.loading`, as the other stale returns do). When `tracing`, create `tr = { at: Date.now(), path: slot.path, mode, on, sinceInit: this.firstLoad ? Date.now() - this.initAt : null, queueMs: 0, steps: [] }` and set `this.curTrace = tr`; otherwise `this.curTrace = null`. Set `this.firstLoad = false` always. Time every `exec` and `readTextFile` of the load with `traceStep` (names: `toplevel`, `status`, `head`, `branch`, `diff`, `count`, `read`). At the start of `commitMode(mode)` (`:889`): `const tr = this.curTrace; if (tr) { tr.toCommit = Date.now() - tr.at; this.curTrace = null; this.traceOpen = tr; }` (every exit that stores content calls `commitMode` after its seq check, so a stale load never commits another load's trace). A load that ends before any `commitMode` writes no entry; that is accepted.
5. Diff branch (`:1157-1236`): `const topKey = `${on ?? ""}\0${slot.root}``; use `this.tops.get(topKey)` when present, else run today's `rev-parse --show-toplevel` and store a good answer. Replace the serial `status`/`head` lines (`:1172-1173`) with one `Promise.all` of `status`, `head` and, when `wantRef` (`!isCommit && !this.diffWhole && (slot.stage === "changes" || slot.stage === "staged")`), `symbolic-ref -q HEAD` (else `null`); for a commit keep `status = null`, `head = { code: 1, stdout: "" }`. The later `const ref = await git(["symbolic-ref", ...])` (`:1206`) uses that result instead. When the diff call fails (`r.code !== 0`), `this.tops.delete(topKey)` before throwing. Write this step last: the session commits T1 in two commits, trace first (steps 1-4, 6), parallel reads and the RECIPE bullet second (steps 5, 7), so the person can measure before and after.
6. Rename `render(cx)` (`:2832`) to `renderBody(cx)` and add `render(cx) { const tr = this.traceOpen; if (!tr) return this.renderBody(cx); this.traceOpen = null; const t0 = Date.now(); const el = this.renderBody(cx); tr.renderMs = Date.now() - t0; tr.total = Date.now() - tr.at; this.traceWrite(tr); return el; }`.
7. RECIPE `## Watch out`, one bullet: "Open timing: create `~/.config/herdr-app/data/dg-file-view/trace-on` and each load appends one line to `data/dg-file-view/open-trace.jsonl` (sinceInit, steps in ms, toCommit, renderMs = JS time only, queueMs 0: no limiter here). A diff open reads status, HEAD and branch together and remembers the repo root; each program Herdr starts costs about 73 ms."

### T2 Limiter priority

1. In `dg-changes/mods/dg-changes/exec-limit.js`: replace `const run = (...args) => new Promise(...)` with `const enqueue = (args, user) => new Promise((resolve, reject) => { ...same lane lookup...; const job = { args, resolve, reject, at: cfg.now(), tries: 0, user }; if (user) { const i = lane.queue.findIndex((j) => !j.user); lane.queue.splice(i < 0 ? lane.queue.length : i, 0, job); } else lane.queue.push(job); next(lane); });`, then `const run = (...args) => enqueue(args, false);` and `run.user = (...args) => enqueue(args, true);`. A job retried after the busy error goes back at the front of its own kind: a click call with `unshift`, a background call just before the first background job waiting (behind every queued click call), so clicks stay first. Extend the file comment: "`run.user(...)`: a click call; it waits only behind earlier click calls, never behind queued background calls." The retry line (`exec-limit.js:44`, `lane.queue.unshift(job); next(lane);`) becomes `if (job.user) lane.queue.unshift(job); else { const i = lane.queue.findIndex((j) => !j.user); lane.queue.splice(i < 0 ? lane.queue.length : i, 0, job); } next(lane);`.
2. Append to `dg-changes/tests/exec-limit.test.mjs` (same `fake()`/`flush()` style): `test("click calls start before queued background calls", ...)` (max 1: background a runs, b and c queue, then `run.user` u; after a resolves the next call is u, then b, c); `test("click calls keep their own order", ...)` (two `user` calls start in the order made); `test("a click call is retried on the busy error like any other", ...)` (lent sleep, rejects once with the limit message, then resolves); `test("a retried background call goes behind queued click calls", ...)` (max 1: background a refused once and retried, click u queued; u starts before a's retry); `test("run.user shares the slots of run", ...)` (max 1: a running background call holds the click call).
3. `cp` the source over `dg-prs/mods/dg-prs/exec-limit.js`, `dg-spaces/mods/dg-spaces/exec-limit.js`, `dg-status-bar/mods/dg-status-bar/exec-limit.js`.
4. In `dg-changes/mods/dg-changes/main.js`, change `exec(` to `exec.user(` at exactly the eight calls of Decision 4 (find them by method: `openBranchMenu`, three in `grep`, `syncGit`, `gitOp`, `commit`, the branch switch in the popup (`:913`)); nothing else.
5. RECIPE `## Watch out`, one bullet: "Click calls (branch list, search, sync, stage/unstage/discard, commit, branch switch) go through `exec.user`, so they start before refresh, fetch and history calls waiting in `exec-limit.js`."

### T3 Inbox

`scan` (`dg-inbox/mods/dg-inbox/main.js:160-185`): add `let changed = false;` after `this.scanning = true;` with the comment `// redraw only when something changed: every redraw repaints the whole window`; delete `this.agentList = list;` and any other mention of `agentList` in the file; in the card loop, `{ this.cards.delete(key); this.release(key); changed = true; }`; after `await this.inspect(a);` add `changed = true;` (`inspect` runs only when the agent's `status:seq` signature changed, `:176-179`); `catch (e) { this.error = String(e?.message ?? e); changed = true; }`; `finally { this.scanning = false; if (changed) cx.notify(); }`. RECIPE `## Watch out`, one bullet: "The 400 ms scan redraws only when a card came or went or an error showed (a redraw repaints the whole window); agent status redraws come from Herdr itself."

### T4 Status bar

Replace the first line of `pollMedia` (`if (this.mediaBusy) return;`) with:

```js
    // Pill off or another app in front: no busctl calls (1 list + 6 per player every 2 s).
    if (!cfg.showMedia) {
      if (this.mediaSig) { this.mediaSig = ""; setShared("media.state", null); this.closeMediaCard(); }
      return;
    }
    if (this.mediaBusy || window()?.active === false) return;
```

RECIPE `## Watch out`, one bullet: "The media poll (busctl every 2 s) stops while the media pill is off or another app is in front."

### T5 PRs

Add `window` at the end of the `herdr` import (`... spaces, theme, window } from "herdr"`). Line `:42` becomes `cx.timer.every(10000, (cx) => { if (window()?.active !== false) this.refreshSession(cx, true); });`. RECIPE `## Watch out`, one bullet: "The 10 s branch reread is skipped while another app is in front; a focus or folder change still rereads at once."

### T6 Skills

Add `window` to the `herdr` import (`:7`). After `const CONN_TTL` (`:69`): `const MAINT_TTL = 5 * 60 * 1000;`. Replace the timer (`:126`) with:

```js
    // Skipped while another app is in front. The maintenance report (two python3 runs) is rebuilt only while its
    // section is open, or when the last try is 5 min old (skill rows use it too).
    cx.timer.every(30000, (cx) => {
      if (window()?.active === false) return;
      this.refresh(cx, true);
      if (this.maintOpen || Date.now() - (this.maint.at ?? 0) >= MAINT_TTL) this.refreshMaint(cx);
    });
```

In `refreshMaint`, right after `m.loading = true;` (`:145`): `m.at = Date.now();`. RECIPE `## Maintenance`, one sentence: "The report is rebuilt on open, on Refresh, and every 5 min otherwise (every 30 s while the section is open); nothing is rescanned while another app is in front."

### T7 Unused code

Delete from `dg-tabs/mods/dg-tabs/main.js` the functions `tabStatusBadge`, `place`, `rule`, `reach`, `deepest`, `folderOf` and the consts `folderKey`, `localId` (keep `find`, `clean`); drop `dg-tabs/RECIPE.md:73`. Delete `export const unseenCount` (`dg-inbox/mods/dg-inbox/items.js:136`) and `defaultScript` with its comment (`dg-tasks/mods/dg-tasks/detect.js:104-105`). `git rm dg-tasks/mods/dg-tasks/match.js`; drop `dg-tasks/RECIPE.md:49` and `:76`. Before deleting, `rg -n '\b<name>\b'` each name repo-wide (excluding `*.d.ts` and `docs/`) and stop if any use outside its definition appears.

## Tests

- T1: no new unit test: the changes are inside the View's async `load` and `render`. Runs the 69 file view tests and `herdr-app check` (V1). Happy path and edge cases are live (Manual steps 1, 3): a diff in Changes and in Staged (stage view keeps working: guard expects the branch), a commit diff, an untracked file, a repo moved away (cache dropped on failure), trace off (no file written).
- T2: five new limiter tests (happy path: click before background; edges: order among clicks, retry, retried background call behind clicks, shared slots); the existing 12 and the copy test still pass (V2).
- T3: n/a for new unit tests (View method); V3 runs the 46 Inbox tests; edge cases live (Manual step 3: a blocked agent's card appears and goes).
- T4: n/a (View method); V4 runs the 62 status bar tests including `test_herdr_media.test.js`; edge live: pill off, then on.
- T5: n/a (one timer line); V5.
- T6: n/a (timer and stamp); V6 runs the 45 Skills tests; edge live: open the maintenance section, report refreshes each 30 s.
- T7: n/a (deletions); V7 runs tab bar, Inbox and Tasks tests and checks.

## Manual steps

Measurement script (save as `herdr-sample.py` in any scratch folder, run `python3 -I herdr-sample.py 60` with Herdr open and idle, the person not typing):

```python
# herdr-sample.py: herdr-app CPU and the programs Herdr starts, over N seconds.
import os, sys, time, collections
dur = float(sys.argv[1]) if len(sys.argv) > 1 else 60
def stat(p): return open(f"/proc/{p}/stat").read().rsplit(")", 1)[1].split()
def comm(p):
    try: return open(f"/proc/{p}/comm").read().strip()
    except OSError: return ""
herdr = {p for p in os.listdir("/proc") if p.isdigit() and comm(p) in ("herdr-app", "herdr-core")}
app = next(p for p in herdr if comm(p) == "herdr-app")
cpu = lambda: sum(map(int, stat(app)[11:13]))
c0, t0, seen, base = cpu(), time.time(), {}, set(os.listdir("/proc"))
while time.time() - t0 < dur:
    for p in os.listdir("/proc"):
        if not p.isdigit() or p in base or p in seen: continue
        try:
            if stat(p)[1] in herdr: seen[p] = comm(p)
        except OSError: pass
    time.sleep(0.005)
hz = os.sysconf("SC_CLK_TCK")
print(f"herdr-app CPU {100 * (cpu() - c0) / hz / dur:.1f}% over {dur:.0f} s; {len(seen)} programs started")
for name, n in collections.Counter(seen.values()).most_common(15): print(n, name)
```

1. File open: `touch ~/.config/herdr-app/data/dg-file-view/trace-on`, open 5 diffs (Explorer, Changes) and 5 plain files, then read `open-trace.jsonl`: compare `steps` (each read in ms), `toCommit`, `renderMs`, `sinceInit` for a new tab. Expect diff `toCommit` near 3-4 x 73 ms on Linux; a large `renderMs` or `sinceInit` points at drawing or tab start instead. Repeat on Windows. Remove `trace-on` after. Run it on each of the two T1 commits (trace only, then parallel reads) to get before and after.
2. Idle cost: run herdr-sample for 60 s with Herdr in front before the change (numbers in F5) and after; then once with another app in front for 60 s: busctl and the PRs/Skills programs should be near 0.
3. Inbox: make an agent ask a question (blocked): its card appears within a second and goes once answered. Status bar: turn the media pill off in Settings, busctl stops (herdr-sample); on again, the pill comes back. PRs: switch branch in a terminal, the PRs panel shows it within 10 s. Skills: open the maintenance section, it refreshes.
4. Tab bar, Inbox, Tasks panels look and work as before (T7 deleted only unused code).
5. Explorer: in a space with several repos, click Refresh and at once Commit (or Stage) in one repo: the action starts without waiting for the other repos' reads. Run it before T2 lands too (on `2adac79`'s limiter) and note how long the click waits both times.

## Todo

- [x] T1 file view trace, parallel reads, root cache (V1)
- [x] T2 click calls first in the Explorer queue (V2)
- [x] T3 Inbox redraws only on change (V3)
- [x] T4 status bar media poll gate (V4)
- [x] T5 PRs background gate (V5)
- [x] T6 Skills background gate and 5 min report (V6)
- [x] T7 unused code removed (V7)
- [ ] Manual step 1 file-open trace (Linux and Windows)
- [ ] Manual step 2 idle cost before and after
- [ ] Manual steps 3-4 panels still update
- [ ] Manual step 5 Explorer click during refresh

## As built at close

- No escalations; every task passed its check on the first run. T1 left steps 1-7 in one working tree, so the two-commit split (trace first, parallel reads second) is left to the commit step. HEAD moved from `2adac79` to `8891c60` (an unrelated Spaces commit) during execution; no owned path changed.
- Added beyond the task text: `dg-skills/RECIPE.md` line 48 ("every 30 s") now says every 30 s while the section is open, every 5 min otherwise.
- Open WARNs, not compared with the baseline: `herdr-app check` prints "a reload stranded script tasks ... cx.timer.every" for `dg-prs` (T5) and `dg-tasks` (T7); `dg-tasks` also warns "mod exec'd `herdr-tasks`".
- Planner: opus/high, 280583 tokens, explorers 6, follow-ups 0, consult 0, plan-review 1 blocker/8 majors/0 nits (round 1 and 2, all applied or contested).

## Baseline
```text
2adac790dff1aeabc7bff607a31cbeef7d7ab22d
 M dg-settings/README.md
 M dg-settings/RECIPE.md
 M dg-settings/mods/dg-settings/main.js
 M dg-spaces/README.md
 M dg-spaces/RECIPE.md
 M dg-spaces/mods/dg-spaces/machines.js
 M dg-spaces/mods/dg-spaces/main.js
 M dg-spaces/tests/machines.test.mjs
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-machine-chips.md
?? docs/tasks/plan-perf-resources.md
```
