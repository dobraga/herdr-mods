# Plan: Explorer stops failing with "execs are running already"

Status: draft, waiting for approval (2026-12-11).

## Goal

The Explorer's Changes tab never replaces a repo's files with "16 execs are running already". Our busiest mods cap their simultaneous programs and quietly retry refused calls.

## Approach

Herdr runs at most 16 programs at once per machine, shared by all mods, and refuses the 17th. Our mods start one call per repo, space or PR repo at the same time. Calls take longer on Windows, so more of them overlap.

- A small shared helper, copied into each mod like the look helper, runs at most N calls at once per mod and machine. The rest wait in order. A refused call is retried 4 times, waiting longer each time. Alternative: the machine helper. Rejected: it wraps nothing, and two of the mods lack it.
- One limiter per mod. Alternative: one for all our mods. Rejected: a shared runtime is unproven, and one slow fetch would block every mod.
- On a busy refresh the Explorer keeps the last good list and re-reads in 2 s. Background fetches run one at a time.
- The status bar and PRs keep what they showed when a call is refused for being busy.

## Steps

- T1 Shared limiter, tests and copy check
- T2 Explorer uses it, keeps last list, serial fetch
- T3 Status bar uses it; forge sync survives busy
- T4 Spaces and PRs use it; PRs keep repo list

## Tests

- V1 Limiter: cap, order, machine, retry, broken timer, timeout.
- V2 Every copy matches the source.
- V3 Explorer tests and Herdr's check pass.
- V4 Explorer uses the limiter and handles busy.
- V9 Earlier Explorer checks still hold.
- V5 Status bar copy, tests and check pass.
- V6 Status bar is wired; earlier checks still hold.
- V7 Spaces copy, tests, check and wiring.
- V8 PRs copy, tests, check and wiring; earlier checks still hold.
- Manual: Windows, several repos, all panels shown, 5 minutes: no error, and lists stay.
- Manual: Linux, with Herdr's slots filled by sleeping `hc exec` calls, the Explorer list stays.
- Manual: popup and reload during a load: nothing hangs.

## Risks

- Busy for over about 3 s, a call still fails; panels keep content and retry.
- Mods outside the Gate still start many calls at once.
- A lent timer that never fires costs one call [UNVERIFIED: Manual step 3].

## Open questions

- Gate: scope A (Explorer and status bar: T1-T3) or B (A plus Spaces and PRs: T1-T4; recommended, because they start the most calls at once)? Also accept the numbers in the spec's Open questions (full)?
- A follow-up plan for the other mods? Default: yes, after the Windows check.
- Ask Herdr to queue calls instead of refusing them? Default: no.
- Windows git native or in WSL? Default: works either way (limit is per machine).

# Spec

Terms: Herdr = the desktop terminal app these mods run in; core = herdr-core, the per-machine process that runs `exec` calls and refuses a call while 16 are running ("`herdr.exec`: 16 execs are running already"); `exec(cmd, args, {cwd, on, timeout})` = Herdr's call that runs a program on a machine (`on` = machine name, empty or null = this computer); `hc` = Herdr's CLI and its `hc(args)` call; slot = one running `exec` counted by a limiter; lane = one limiter's per-machine counter and FIFO queue; limiter = the function `limited(exec, opts)` from the new shared file `exec-limit.js` returns; busy error = the core's refusal or the limiter's own queue timeout (`isBusy`); Explorer = `dg-changes`; status bar = `dg-status-bar`; Spaces = `dg-spaces`; PRs = `dg-prs`; `look.js`, `machine-io.js` = shared helpers kept as byte copies in several mods (see `dg-changes/tests/look-copies.test.js`, plan-machine-follow); RECIPE.md = each mod's design notes; `herdr-app check <dir>` = Herdr's mod validator ("check passed"); `cx.sleep(ms)` = a view's timer wait (the runtime has no `setTimeout`); `useSleep` = the limiter's call that lends it a view's timer; R = the number of repos the Explorer finds for a space (`find <folder> -mindepth 2 -maxdepth 2 -name .git`, plus the focused repo); plan-* = other plans in `docs/tasks/`; Gate = the first Open question; forge = GitHub or Bitbucket; `syncForge` = the status bar's read of the person's pull-request and CI state through the forge helper (`dg-status-bar/mods/dg-status-bar/main.js:675`); `forge.state` = its last good result; `forgeLastSync` = when it last ran (0 makes the next tick sync); tick = `maybeSyncForge`, run every 15 s (`main.js:257`), which syncs once `forgeLastSync` is older than `forge.state.pollIntervalSec` (default 90 s, `main.js:649-654`); `sh()` = `sysstats.js:97`, runs one `exec` and returns null on a throw or non-zero exit.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/powertools-learnings` (reused, no new branch). Only the tasks the Gate picks run: Gate A = T1, T2, T3; Gate B = T1, T2, T3, T4. T5 always runs last.

- T1: new files only (`dg-changes/mods/dg-changes/exec-limit.js`, `dg-changes/tests/exec-limit.test.mjs`, `dg-changes/tests/exec-limit-copies.test.js`). Behaviour change: no.
- T2: `dg-changes/mods/dg-changes/main.js:5` (import), after `:14` (limiter const), `:97-98` (new `BUSY_RETRY_MS` beside `AUTO_FETCH_MS`), `:174-223` (`init` lends the timer just before `:187`, after its popup returns; new `close()` right after `init`), `:259-276` (`autoFetch` serial), `:387` (`loadRepo` catch), `:417-441` (`refresh`: busy re-poll after `:431`, catch `:439`), `:1259` and `:1386` (render text for a busy first load); `dg-changes/mods/dg-changes/files-tree.js:6` (import) and after `:9` (limiter const); `dg-changes/RECIPE.md` `## Watch out` (`:98-115`, one bullet appended). Behaviour change: yes.
- T3: new `dg-status-bar/mods/dg-status-bar/exec-limit.js` (copy); `dg-status-bar/mods/dg-status-bar/main.js:14` (import), after `:38` (limiter const), `:219` (`init` lends the timer right after `if (checking()) return;`; new `close()` right after `init`), `:675-716` (`syncForge`: `let busy` before `cx.spawn`, catch `:708-710`, finally); `dg-status-bar/RECIPE.md` `## Watch out` (`:111-125`, one bullet). Behaviour change: yes.
- T4: new `dg-spaces/mods/dg-spaces/exec-limit.js` and `dg-prs/mods/dg-prs/exec-limit.js` (copies); `dg-spaces/mods/dg-spaces/main.js:18` (import), after `:18` (limiter const), `:351` (`init` lends the timer after its overlay returns; new `close()` right after `init`); `dg-prs/mods/dg-prs/main.js:4` (import), after `:9` (limiter const), `:18` (`init` lends the timer; new `close()`), `:130-132` (`refreshSession` catch); `dg-spaces/RECIPE.md` `## Watch out` (`:86-98`) and `dg-prs/RECIPE.md` `## Watch out` (`:65-78`), one bullet each. Behaviour change: yes.
- Not touched: `machine-io.js` (all 7 copies), `repos.js` (copy pinned by `dg-changes/tests/test_herdr_repos.test.js:5`), `dg-prs/mods/dg-prs/detail-view.js` and `forge-helper.py` (pinned by `git diff --quiet cab3318`), `sysstats.js`, every other mod, `docs/tasks/plan-session-hibernate.spec.md` (uncommitted, another plan) and every other plan.

Prerequisites: HEAD `e27a0dc` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` is clean for every owned path; the only dirty files are `docs/tasks/plan-session-hibernate.spec.md` (modified) and the untracked `docs/tasks/archive/2026-12-remote-media-preview.md`, `docs/tasks/plan-exec-limit.md` (this plan, owned by T5) and `docs/tasks/plan-spaces-picker.md`; none of the others is owned. Tools on PATH: `bun`, `rg`, `cmp`, `herdr-app` (`which`, 2026-12-11). Baseline (2026-12-11): `bun test` passes for dg-changes (76), dg-status-bar (62), dg-spaces (19) and dg-prs (15); `herdr-app check` passes for all four mods. Open plans naming an owned path: (1) `plan-machine-follow` (checks pass, not closed). Its check 2 pins the 7 `machine-io.js` copies with `cmp` (none touched). Check 6 pins in status bar `main.js` the `./machine-io.js` import, `forgeFailure(` and no direct `python3` sync; it is copied into V6 here. Check 9 pins in PRs `main.js` `helperError`, `forgeFor(` and `pythonRunner(` (copied into V8). Check 25 pins `detail-view.js` and `forge-helper.py` unchanged since `cab3318` (copied into V8; both untouched). It also names `dg-spaces` main.js (implemented, no check). (2) `plan-powertools-learnings` (checks pass, open for manual steps). Checks 5 and 12 run the whole dg-changes and dg-status-bar test folders, which now include T1's tests. Check 6 pins search in Explorer `main.js` (copied into V9). Check 13 pins status bar `pollSys` (`window()?.active === false`, `pollDelay(`, `sampleFailed(`); T6 is implemented and stays as it is (copied into V6). Check 14 equals plan-machine-follow check 6. (3) `plan-visual-polish-explorer-skills-inbox` (checks pass, open for manual steps). Checks 4 and 6 pin Explorer `main.js` look and actions (copied into V9). Checks 21-23 pin PRs `main.js` (copied into V8). Check 1 is the `look.js` copy test (untouched). (4) `plan-settings-rework` and `plan-tasks-detail-look` (checks pass, open for manual steps): they name dg-spaces, dg-prs or dg-changes `main.js` as context only, with no check on them. (5) `plan-orca-top5` (not started): its tasks own `dg-spaces` main.js and RECIPE and `dg-prs` RECIPE. Merge conflicts only. (6) `plan-unify-files-changes` (implemented): owns Explorer `main.js` and `files-tree.js`; its checks pin modes in `files-model.js` (untouched). (7) `plan-spaces-picker` (draft, same branch): owns `dg-spaces/mods/dg-spaces/main.js` (`:13-18` imports and many render ranges) and `dg-spaces/RECIPE.md`; its checks 4-6 pin look, profile-chip and RECIPE text in those files, none of which T4 changes. T4 must not run at the same time as its tasks; if both are approved, T4 runs after it and the worker finds the edit points by text, because line numbers shift.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 `exec-limit.js` (full text below), its unit tests, the copy test that finds every copy | medium | mid | Create `dg-changes/mods/dg-changes/exec-limit.js`; Create `dg-changes/tests/exec-limit.test.mjs`; Create `dg-changes/tests/exec-limit-copies.test.js` | - | 1 | V1, V2 |
| T2 Explorer: limiter in `main.js` and `files-tree.js`, lent timer, keep-last-good and 2 s re-poll on busy, serial `autoFetch`, busy text, RECIPE | medium | mid | Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/mods/dg-changes/files-tree.js`; Modify `dg-changes/RECIPE.md` | T1 | 2 | V3, V4, V9 |
| T3 Status bar: copy, limiter (max 3), lent timer, `syncForge` keeps state on busy, RECIPE | low | cheap | Create `dg-status-bar/mods/dg-status-bar/exec-limit.js`; Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/RECIPE.md` | T1 | 2 | V5, V6 |
| T4 Spaces and PRs: copies, limiter (4 and 3), lent timer, PRs keep `sessionRepos` on busy, RECIPEs | low | cheap | Create `dg-spaces/mods/dg-spaces/exec-limit.js`; Modify `dg-spaces/mods/dg-spaces/main.js`; Modify `dg-spaces/RECIPE.md`; Create `dg-prs/mods/dg-prs/exec-limit.js`; Modify `dg-prs/mods/dg-prs/main.js`; Modify `dg-prs/RECIPE.md` | T1 | 2 | V7, V8 |
| T5 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-exec-limit.md` | T1, T2, T3, T4 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-exec-limit.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Under Gate A, T4 does not run; T5 then depends on T1, T2 and T3, and V7 and V8 are dropped from the Checks block under `## As built`.

## Checks

```verify
V1: bun test dg-changes/tests/exec-limit.test.mjs
V2: bun test dg-changes/tests/exec-limit-copies.test.js
V3: bun test dg-changes/tests && herdr-app check dg-changes/mods/dg-changes 2>&1 | grep -q 'check passed'
V4: rg -q 'exec as hostExec' dg-changes/mods/dg-changes/main.js && rg -q 'exec as hostExec' dg-changes/mods/dg-changes/files-tree.js && rg -q 'const exec = limited\(hostExec, \{ max: 4 \}\)' dg-changes/mods/dg-changes/main.js && rg -q 'const exec = limited\(hostExec\)' dg-changes/mods/dg-changes/files-tree.js && rg -q 'this\.offSleep = exec\.useSleep\(' dg-changes/mods/dg-changes/main.js && rg -q 'this\.offSleep\?\.\(\)' dg-changes/mods/dg-changes/main.js && rg -q 'isBusy\(e\)' dg-changes/mods/dg-changes/main.js && rg -q 'BUSY_RETRY_MS = 2000' dg-changes/mods/dg-changes/main.js && rg -q 'Busy, trying again' dg-changes/mods/dg-changes/main.js && ! rg -q 'Promise\.all\(due\.map' dg-changes/mods/dg-changes/main.js && rg -q 'exec-limit' dg-changes/RECIPE.md
V5: cmp dg-changes/mods/dg-changes/exec-limit.js dg-status-bar/mods/dg-status-bar/exec-limit.js && bun test dg-status-bar/tests && herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed'
V6: rg -q 'exec as hostExec' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'const exec = limited\(hostExec, \{ max: 3 \}\)' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'this\.offSleep = exec\.useSleep\(' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'this\.offSleep\?\.\(\)' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'isBusy\(e\)' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'exec-limit' dg-status-bar/RECIPE.md && rg -q 'window\(\)\?\.active === false' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'pollDelay\(' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'sampleFailed\(' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'from "./machine-io.js"' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'forgeFailure\(' dg-status-bar/mods/dg-status-bar/main.js && ! rg -q 'exec\("python3", \[helper, "sync"\]' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'machine-io' dg-status-bar/RECIPE.md
V7: cmp dg-changes/mods/dg-changes/exec-limit.js dg-spaces/mods/dg-spaces/exec-limit.js && bun test dg-spaces/tests && herdr-app check dg-spaces/mods/dg-spaces 2>&1 | grep -q 'check passed' && rg -q 'exec as hostExec' dg-spaces/mods/dg-spaces/main.js && rg -q 'const exec = limited\(hostExec, \{ max: 4 \}\)' dg-spaces/mods/dg-spaces/main.js && rg -q 'this\.offSleep = exec\.useSleep\(' dg-spaces/mods/dg-spaces/main.js && rg -q 'this\.offSleep\?\.\(\)' dg-spaces/mods/dg-spaces/main.js && rg -q 'exec-limit' dg-spaces/RECIPE.md
V8: cmp dg-changes/mods/dg-changes/exec-limit.js dg-prs/mods/dg-prs/exec-limit.js && bun test dg-prs/tests/machine-io.test.mjs dg-prs/tests/space-match.test.mjs && herdr-app check dg-prs/mods/dg-prs 2>&1 | grep -q 'check passed' && rg -q 'exec as hostExec' dg-prs/mods/dg-prs/main.js && rg -q 'const exec = limited\(hostExec, \{ max: 3 \}\)' dg-prs/mods/dg-prs/main.js && rg -q 'this\.offSleep = exec\.useSleep\(' dg-prs/mods/dg-prs/main.js && rg -q 'this\.offSleep\?\.\(\)' dg-prs/mods/dg-prs/main.js && rg -q 'isBusy\(e\)' dg-prs/mods/dg-prs/main.js && rg -q 'exec-limit' dg-prs/RECIPE.md && ! rg -qi 'remoteOnlyProf|accounts are set on this computer' dg-prs/mods/dg-prs/main.js && rg -q 'helperError' dg-prs/mods/dg-prs/main.js && rg -q 'forgeFor\(' dg-prs/mods/dg-prs/main.js && rg -q 'pythonRunner\(' dg-prs/mods/dg-prs/main.js && rg -q 'machine-io' dg-prs/RECIPE.md && git diff --quiet b3f4df6 -- dg-prs/mods/dg-prs/forge-helper.py dg-prs/mods/dg-prs/detail-view.js && rg -q 'from "\./look\.js"' dg-prs/mods/dg-prs/main.js && rg -q 'segmented\(t, "prs-tab"' dg-prs/mods/dg-prs/main.js && rg -q 'cardRow\(t, `pr-row-' dg-prs/mods/dg-prs/main.js && rg -q 'this\.openProfilesModal\(activeProf\)' dg-prs/mods/dg-prs/main.js && rg -q 'this\.loadDetail\(pr, cx\)' dg-prs/mods/dg-prs/main.js
V9: rg -q 'from "\./look\.js"' dg-changes/mods/dg-changes/main.js && rg -q 'segmented\(t, "changes-mode"' dg-changes/mods/dg-changes/main.js && rg -q 'emptyState\(t, \{' dg-changes/mods/dg-changes/main.js && rg -q 'this\.syncGit\(r, action, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.stage\(r, f\.path, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.commit\(r, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'this\.openBranchMenu\(r, cx\)' dg-changes/mods/dg-changes/main.js && rg -q 'changes-mode-search' dg-changes/mods/dg-changes/main.js && rg -q 'dg-changes\.ask' dg-changes/mods/dg-changes/main.js && rg -q 'from "\./search-view\.js"' dg-changes/mods/dg-changes/main.js && rg -q 'jump = \{' dg-changes/mods/dg-changes/main.js && git diff --quiet e27a0dc -- dg-changes/mods/dg-changes/repos.js dg-prs/mods/dg-prs/repos.js
```

## Diagram

```mermaid
flowchart LR
  C["mod code: exec(cmd, args, {on})<br/>(unchanged call sites)"] --> L{"lane for 'on'<br/>running < max?"}
  L -->|no| Q["FIFO queue<br/>(dropped with NO_SLOT after 20 s)"] --> L
  L -->|yes| H["Herdr exec on the core"]
  H -->|"refused: 'execs are running already'"| S{"retries left and<br/>a timer lent?"}
  S -->|yes| W["free the slot, sleep 200 ms x 2^i (+ up to 100)"] --> F["front of the queue"] --> L
  S -->|no| E["reject: busy error<br/>(panel keeps last good, re-polls)"]
  H -->|"done or other error"| R["release slot, start next in queue"]
```

## Decisions

1. **The limit lives in herdr-core, is 16 per machine, and is shared by every caller.** The core binary (`~/.local/bin/herdr-core`, `hc 0.1.23`) carries the source path `crates/herdr-core/src/exec.rs` and the message "… execs are running already". It was found by grepping the binary's bytes on 2026-12-11. The app's bundled Spaces mod (herdr-app 0.1.21) says "All at once, a few hundred spaces run out of the app's open files … or past a machine core's 16 running execs" and pools its own git calls with `AT_ONCE = 6`. Our `dg-spaces/mods/dg-spaces/main.js:218-220` has the same note. The docs give no limit, no queue option and no error shape (`~/.config/herdr-app/herdr.d.ts:10-14`, `~/.config/herdr-app/AGENTS.md:1449-1452`). The call rejects (the person sees "Error: `herdr.exec`: 16 execs are running already"), so callers see an exception, not an exit code. So the limit counts every mod, Herdr's own panels and `hc exec`, per machine (`on`). A per-mod limiter therefore needs a retry for calls refused because of other callers.
2. **A new shared file, not `machine-io.js`.** `machine-io.js` never wraps `exec`: each of its functions takes `exec` as an argument (`dg-prs/mods/dg-prs/machine-io.js:35-87`). The Explorer and Spaces have no copy of it. Its 7 copies are pinned by `cmp` in plan-machine-follow check 2. Mods pass their limited `exec` into `pythonRunner`, `readOn` and `tasksOn`, so those calls get the limit with `machine-io.js` unchanged. `exec-limit.js` follows the `look.js` pattern: the source is in `dg-changes` and a bun copy test reads the copies (`dg-changes/tests/look-copies.test.js:1-12`). Unlike that test, it finds copies by globbing `*/mods/*/exec-limit.js`, so it is right under either Gate.
3. **The limiter wraps the call, so call sites don't change.** Each file that imports `exec` from `herdr` imports it as `hostExec` and declares `const exec = limited(hostExec, …)`. `limited` keeps one limiter per `hostExec` function (a `WeakMap`), so `main.js` and `files-tree.js` in the Explorer share the same slots. The repo has no `setTimeout` (`~/.config/herdr-app/AGENTS.md:39,1280`), so a view lends its timer with `exec.useSleep((ms) => cx.sleep(ms))` in `init` and takes it back in `close()` (`gpui-kit.d.ts:390,568-573`). `close()` runs for the application root only, so `init` lends the timer after its popup and overlay early returns (Explorer after `contextMenu` and `branchMenu`, Spaces after its overlays, status bar after `checking()`; PRs has no popup branch), and a popup copy never lends one. The limiter uses the oldest timer still lent, which belongs to the long-lived panel. With no timer lent, a refused call is not retried. `dg-inbox/mods/dg-inbox/main.js:69-70` already waits on its init `cx` timer from other tasks.
4. **One lane per machine.** The core limit is per machine, so the lane key is `opts.on || ""`. A busy remote machine never blocks local calls.
5. **Numbers (Gate).** Explorer 4, Spaces 4, status bar 3, PRs 3, which totals 14 of the core's 16 and leaves 2 for other mods, Herdr's panels and `hc`. Retries: 4, after `200 × 2^i` ms plus `floor(random × backoff/2)` ms, 0-99 at the default 200 (at most 3.4 s in total). The jitter keeps mods from retrying in lockstep. A call that waits in the queue longer than `wait = 20000` ms is rejected with `NO_SLOT` when a slot frees (checked lazily, because there is no timer). Every `exec` timeout ends within 600 s (`AGENTS.md:1451`), so slots always come free. A refused call gives its slot back while it sleeps and rejoins the front of the queue when the wait ends, so a timer that never settles loses only that call, never a slot.
6. **Busy is not an error the person sees.**
   - Explorer `loadRepo` (`main.js:387`): on `isBusy(e)` it returns the last good entry for that root (`this.repos`, same machine (`this.on === on`), no error) as `{ ...prev, busy: true }`, or `{ ...base, busy: true }` on a first load. `refresh` then sets `state.pollAt = Math.min(state.pollAt, Date.now() + BUSY_RETRY_MS)`. Its outer catch (`:439`) sets the same re-poll instead of `this.error`, and `this.waiting = true` when no repos are shown yet (a busy `discoverRepoRoots`). A busy first load shows a dim "Busy, trying again…" where "No uncommitted changes" (`:1259`, `:1386`) or "No folder" (`:1269`) would be.
   - Status bar `syncForge`: on busy it keeps `forge.state` and sets `forgeLastSync = 0`, so the next tick (`main.js:257`, every 15 s) syncs again. `pollSys` is unchanged: `sh()` turns a final refusal into a missing figure, and plan-powertools-learnings T6 (`docs/tasks/plan-powertools-learnings.md:26`, the `pollSys` back-off after failed samples) handles that.
   - PRs `refreshSession`: on busy it keeps `sessionRepos`; the 10 s timer re-reads.
7. **Background fetch runs one repo at a time.** `autoFetch` (`main.js:270`) ran `git fetch --prune` for every due repo at once, each with a 60 s timeout. Under a cap of 4, that would hold every slot for up to a minute. Run serially, a fetch holds one slot, and `refresh` keeps 3.
8. **Windows.** The limit and the code are the same on every OS. What changes is how long each call runs. Starting a process costs more on Windows: creating the process, `git.exe` starting up, antivirus checks, and `powershell` for the Files listing (`dg-changes/mods/dg-changes/files-tree.js:26`) [UNVERIFIED: Manual step 1 shows the effect, not the timings]. Calls in flight = start rate × duration, so the same fan-out that stays under 16 on Linux goes over on Windows. The fix bounds the count whatever each call's duration.

## Open questions (full)

- Gate: scope and numbers.
  - Scope A: Explorer and status bar (T1, T2, T3).
  - Scope B, recommended: A plus Spaces and PRs (T1-T4). Spaces can run 18 calls at once, and PRs run 2 per repo every 10 s (Context).
  - Numbers: Explorer 4, Spaces 4, status bar 3 and PRs 3 calls at once per machine (14 of the 16).
  - Retries: 4, after 200, 400, 800 and 1600 ms, plus up to 100 ms each.
  - At most 20 s waiting in the queue.
  - The Explorer re-reads 2 s after a busy refresh.
- A follow-up plan for dg-tasks, dg-file-picker, dg-skills, dg-settings, dg-inbox, dg-agents, dg-files, dg-file-view and dg-tabs (`hc`)? Default: yes, after Manual step 1 on Windows.
- Ask Herdr to queue calls instead of refusing them (app feedback)? Default: no, unless the person wants to.
- Does the Windows setup run git natively or in a WSL machine? Default: both work, because lanes are per `on` machine.

## Alternatives considered

- **Limiter inside `machine-io.js`:** rejected (Decision 2). It wraps nothing, two target mods lack it, and changing it touches 7 pinned copies.
- **One limiter for all our mods on `globalThis`:** rejected for now. There is evidence that mods share a JavaScript VM: Herdr's bundled `changes/main.js` says "The panels share data in one VM", and `dg-files`/`dg-changes` share `globalThis[Symbol.for("herdr.repoStatus.v2")]` (`dg-changes/mods/dg-changes/main.js:36-37`). It is still [UNVERIFIED] across all mods. State on `globalThis` survives code reloads (`AGENTS.md:1146-1150`), and one mod's 60 s fetch would hold slots the others need. It can come back as a follow-up if per-mod caps prove too loose.
- **Retry only, no cap:** rejected. While the core is full, retries add load and never bound the fan-out.
- **Pool each fan-out site (like Spaces' `AT_ONCE`):** rejected. It fixes one site at a time, misses other mods' load, and Spaces still reaches 18 with its pool (Context).
- **Ask Herdr to queue instead of refusing:** outside this repo (Open question).

## Non-goals

- Mods outside the Gate: dg-tasks (`main.js:223,240,492` fan-outs), dg-file-picker (`main.js:234`), dg-skills, dg-settings, dg-inbox, dg-agents, dg-files, dg-file-view, dg-tabs (`hc label` per terminal, `main.js:138`). They get a follow-up plan.
- `hc(...)` calls: they are not wrapped. Whether they count toward the core's 16 is [UNVERIFIED].
- `dg-prs/mods/dg-prs/detail-view.js`: pinned unchanged; its calls run only on person actions.
- Changing `exec` timeouts, the Spaces `AT_ONCE` pool, or how many git calls one repo needs.

## Risks

- A refusal that lasts past about 3.4 s of retries still rejects. Panels keep their last content (Decision 6). User actions (commit, stage) show the error as today.
- A lent timer that never settles (a root copy closing) leaves its call pending, but not its slot (Decision 5) [UNVERIFIED: Manual step 3]. Only root copies lend one, `close()` takes it back first, and the limiter prefers the oldest.
- `files-tree.js` is limited but `dg-files` is not (outside the Gate), and the `repoStatus` scans are shared with it (`main.js:37`). History and the Files tab show their own error once retries run out (accepted).
- A refused call rejoins the front of the queue after its wait, so it may run before calls queued later (intended).

## Rollback

Revert the task commits (`git revert`), or delete the `exec-limit.js` copies and restore the `exec` import in each touched file; no state is stored.

## Context

- Core message and limit: `herdr-core` binary bytes, `crates/herdr-core/src/exec.rs` and "execs are running already" (grep, 2026-12-11). Bundled Spaces: "past a machine core's 16 running execs", `AT_ONCE = 6`. `dg-spaces/mods/dg-spaces/main.js:218-220`.
- No timers: `~/.config/herdr-app/AGENTS.md:39,1280`. `cx.sleep`: `gpui-kit.d.ts:390`. `close(cx)`: `gpui-kit.d.ts:568-573`, `AGENTS.md:1285-1296`.
- Worst-case simultaneous `exec` per mod (read from code, 2026-12-11):
  - Explorer: R `loadRepo`s at once (`dg-changes/mods/dg-changes/main.js:423`), each running up to 7 calls in a row (`:57,348-376`); `autoFetch` runs R fetches at once, 60 s each (`:270`), every 30 s when due (`:222`, `AUTO_FETCH_MS` 5 min at `:97`); History 3 at once (`history.js:155`, the commit-log reader of the History tab). Peak about 2R + 4.
  - Spaces: 6 workers (`dg-spaces/mods/dg-spaces/main.js:522`) × 3 calls (`:553-557`), so 18, when many places are due (startup, `checkNew` every 250 ms at `:398`).
  - PRs: 2 × R every 10 s (`dg-prs/mods/dg-prs/main.js:39,118-120`).
  - Status bar: `readStats` 2-3 on Linux, about 6 on macOS (`sysstats.js:112-117`, the CPU, RAM, disk and network readers); `readDetail` 3-4 when the card is open (`sysstats.js:235,244`); `pollMedia` 1 + 6 per player (`media.js:41,123-125`, MPRIS media-player reads through `busctl`); usage 3 (`main.js:349`); forge 1 for up to 35 s (`main.js:688-689`).
  - Tasks: 4, then 2, plus 1 per agent candidate (`dg-tasks/mods/dg-tasks/main.js:223,240,492`).
  - With R = 8, Explorer and PRs alone reach 32 [counts from code, not measured].
- The shown error: `loadRepo` catches everything as `{ ...base, error: String(e) }` with `files: []` (`main.js:336,387`), and `refresh` replaces `this.repos` (`:434`). Render shows `r.error` in red (`:1255`, `:1386`). That is the "0 files" plus red text the person sees.
- PRs wipe `sessionRepos` on any error (`dg-prs/mods/dg-prs/main.js:130-131`). Status bar `syncForge` turns any throw into `forgeFailure` (`main.js:708-710`).
- The `exec-limit.js` text below passed a scratch bun test the planner wrote outside the repo (with the full Tests list below: 15 pass, 0 fail, bun 1.3.11, 2026-12-11, after the round-2 review change). T1 still writes the full test file.
- Tests run with `bun test <mod>/tests` (`README.md:157`). Copy tests are byte-equality bun tests (`dg-changes/tests/look-copies.test.js`, `files-copies.test.js`). `install.sh:40-55` symlinks whole mod folders, so a new file needs no install change.

## exec-limit.js (full text, T1)

```js
// exec-limit.js: at most `max` exec calls of this mod run at once on each machine; the others wait their turn (FIFO).
// Herdr's core refuses a call while 16 run on that machine, counting every mod ("`herdr.exec`: 16 execs are running already"),
// so a call refused that way is tried again after a short wait, when a view lent its timer (useSleep).
// Source of truth: dg-changes/mods/dg-changes/exec-limit.js. The copies in other mods are byte-identical (dg-changes/tests/exec-limit-copies.test.js).

export const LIMIT = { max: 4, retries: 4, backoff: 200, wait: 20000 };
export const NO_SLOT = "exec-limit: no free slot";

const text = (e) => String(e?.message ?? e);
export const isLimitError = (e) => /execs are running already/.test(text(e));
// Busy: the core's limit, or this queue's wait ran out. Callers keep what they showed and try again later.
export const isBusy = (e) => isLimitError(e) || text(e).startsWith(NO_SLOT);

const made = new WeakMap();

// limited(exec, opts): a function with exec's signature. The same `exec` always gets the same limiter, so every file
// of a mod shares its slots; opts (max, retries, backoff ms, wait ms, now, random) update its settings.
// run.useSleep((ms) => cx.sleep(ms)) lends a view's timer (the runtime has no setTimeout) and returns the call that
// takes it back; the oldest timer still lent is used. With no timer lent, a refused call is not retried.
// A refused call gives its slot back while it waits, and goes to the front of the queue after the wait, so a timer
// that never settles loses only that call; a timer that throws rejects only that call, with the busy error.
export function limited(exec, opts = {}) {
  let hit = made.get(exec);
  if (!hit) {
    const cfg = { ...LIMIT, now: () => Date.now(), random: Math.random };
    const lanes = new Map();
    const sleepers = [];
    const next = (lane) => {
      while (lane.running < cfg.max && lane.queue.length) {
        const job = lane.queue.shift();
        if (!job.tries && cfg.now() - job.at > cfg.wait) job.reject(new Error(`${NO_SLOT} after ${cfg.wait} ms`));
        else { lane.running++; start(lane, job); }
      }
    };
    const start = async (lane, job) => {
      let value, error, failed = false;
      try { value = await exec(...job.args); } catch (e) { error = e; failed = true; }
      lane.running--;
      const sleep = sleepers[0];
      if (!failed) job.resolve(value);
      else if (isLimitError(error) && job.tries < cfg.retries && sleep) {
        const ms = cfg.backoff * 2 ** job.tries + Math.floor(cfg.random() * cfg.backoff / 2);
        job.tries++;
        new Promise((done) => done(sleep(ms))).then(() => { lane.queue.unshift(job); next(lane); }, () => job.reject(error));
      } else job.reject(error);
      next(lane);
    };
    const run = (...args) => new Promise((resolve, reject) => {
      const key = args[2]?.on || "";
      let lane = lanes.get(key);
      if (!lane) lanes.set(key, (lane = { running: 0, queue: [] }));
      lane.queue.push({ args, resolve, reject, at: cfg.now(), tries: 0 });
      next(lane);
    });
    run.useSleep = (sleep) => {
      sleepers.push(sleep);
      return () => { const i = sleepers.indexOf(sleep); if (i >= 0) sleepers.splice(i, 1); };
    };
    made.set(exec, (hit = { run, cfg }));
  }
  Object.assign(hit.cfg, opts);
  return hit.run;
}
```

## Task detail

### T1 exec-limit
Create `dg-changes/mods/dg-changes/exec-limit.js` with exactly the text above. Create `dg-changes/tests/exec-limit.test.mjs` (`bun:test`; each test builds a fresh fake `exec`, so the `WeakMap` gives a fresh limiter). The fake records `{cmd, args, opts}` and returns a deferred the test settles. Pass `now` and `random: () => 0` through `opts`. Create `dg-changes/tests/exec-limit-copies.test.js` (`bun:test`). It reads the source, then for every directory `d` at the repo root with a file `d/mods/d/exec-limit.js` (other than `dg-changes`) it expects that file's text to equal the source. It also asserts that the source matches `export function limited`, `export const isBusy`, `export const isLimitError`, `export const LIMIT` and `export const NO_SLOT`.

### T2 Explorer
- `main.js:5`: `exec,` becomes `exec as hostExec,`. After the last import (`:14`): `import { limited, isBusy } from "./exec-limit.js";` and `const exec = limited(hostExec, { max: 4 });`. The same in `files-tree.js:6`/after `:9`, with `const exec = limited(hostExec);` (import only `limited`). No other call site changes.
- Beside `AUTO_FETCH_MS` (`:97`): `const BUSY_RETRY_MS = 2000; // after a refresh refused as busy (exec-limit.js)`.
- `init`, after the `contextMenu` and `branchMenu` early returns and just before `this.repos = [];` (`:187`; popup copies never get `close()`): `this.offSleep = exec.useSleep((ms) => cx.sleep(ms));`. Right after `init` ends, add `close() { this.offSleep?.(); }`.
- `autoFetch` (`:262-275`): drop the up-front `for (const r of due) state.fetchedAt.set(r.root, now);` (`:267`). Replace the `Promise.all(due.map(...))` with `for (const r of due) { if (!this.current(state)) break; state.fetchedAt.set(r.root, Date.now()); await exec("git", ["fetch", "--prune"], { cwd: r.root, on, timeout: 60000 }).catch(() => null); }`, so a repo is marked right before its own fetch. Add `this.fetching` to the guard condition at `:262`, set it true in `cx.spawn` and false in the `finally`, so a 30 s tick does not start a second loop while one runs.
- `loadRepo` catch (`:387`): `catch (e) { if (isBusy(e)) { const prev = this.on === on ? this.repos.find((x) => x.root === root && !x.error) : null; return { ...(prev ?? base), busy: true }; } return { ...base, error: String(e) }; }`.
- `refresh`: next to `this.loading = true;` (`:416`) add `this.waiting = false;`. After the `scans.length` block (`:428-431`), `if (repos.some((r) => r.busy)) state.pollAt = Math.min(state.pollAt, Date.now() + BUSY_RETRY_MS);`. Catch (`:439`): `catch (e) { if (this.current(state)) { if (isBusy(e)) { state.pollAt = Date.now() + BUSY_RETRY_MS; this.waiting = !this.repos.length; } else this.error = String(e); } }`.
- `emptyPane` (`:1265`): between the `this.error` and `this.loading` branches add `this.waiting ? div().p(14).text_size(12).text_color(t.dim).child("Busy, trying again…") :`.
- Render `:1259`: the empty text becomes `r.busy ? "Busy, trying again…" : "No uncommitted changes"`. At `:1386`, before the `emptyState`, `single.busy && !single.files.length ? [div().p(8).text_color(t.dim).child("Busy, trying again…")] :`.
- `RECIPE.md` `## Watch out`, one bullet: "Every `exec` goes through `exec-limit.js` (byte copy; source here): at most 4 at once per machine, FIFO, and Herdr's 'execs are running already' refusal retried 4 times (200 ms doubling). A busy refresh keeps the last list and re-reads in 2 s; background fetches run one repo at a time."

### T3 Status bar
`cp dg-changes/mods/dg-changes/exec-limit.js dg-status-bar/mods/dg-status-bar/exec-limit.js`. `main.js:14` `exec,` becomes `exec as hostExec,`. After `:38`: import `{ limited, isBusy }` and `const exec = limited(hostExec, { max: 3 });`. `init`, right after `if (checking()) return;` (`:219`): `this.offSleep = exec.useSleep((ms) => cx.sleep(ms));`. Add `close() { this.offSleep?.(); }` right after `init`. `syncForge`: add `let busy = false;` before `cx.spawn`. The catch becomes `catch (e) { if (isBusy(e)) busy = true; else if (machineOn(shared("space-folders.machine")) === on) setShared("forge.state", forgeFailure(on, e?.message, shared("forge.state"))); }`. In `finally`, `this.forgeLastSync = busy || machineOn(shared("space-folders.machine")) !== on ? 0 : Date.now();`. `pollSys` is untouched. RECIPE `## Watch out` bullet: "`exec` goes through `exec-limit.js` (copy of dg-changes'): at most 3 at once per machine, busy refusals retried; a busy forge sync keeps the last PR state and retries on the next tick."

### T4 Spaces and PRs
Copy `exec-limit.js` into both mods. Spaces `main.js:18`: `exec` becomes `exec as hostExec` in the import. After it: `import { limited } from "./exec-limit.js";` and `const exec = limited(hostExec, { max: 4 });`. In `init`, just before `if (shared("space-folders.profile") === undefined)` (`:351`, after the overlay returns): `this.offSleep = exec.useSleep((ms) => cx.sleep(ms));`, plus `close() { this.offSleep?.(); }` right after `init`. `check()` already keeps what it showed on a throw. PRs `main.js:4`: the same, with `max: 3`, importing `{ limited, isBusy }`, after `:9`, as the first line of `init` (`:18`; it has no popup branch). The `refreshSession` catch becomes `catch (e) { if (this.sessionKey === key && !isBusy(e)) this.sessionRepos = []; }`. Each RECIPE `## Watch out` gets one bullet naming `exec-limit.js`, its max and the retry.

## Tests

- T1: in `exec-limit.test.mjs`:
  - (a) cap: max 2, 5 calls, never more than 2 pending in the fake; all 5 resolve in order.
  - (b) FIFO: max 1, calls a, b, c start in that order.
  - (c) lanes: max 1, a call with `{on: "vps"}` starts while a local one runs.
  - (d) retry: the fake rejects twice with `Error("\`herdr.exec\`: 16 execs are running already")`, then resolves. The result comes back after 3 calls, and the lent sleep got 200 and 400.
  - (e) no retry on another error (`Error("cannot start git")`): rejects after 1 call, sleep not called.
  - (f) no timer lent: the limit error rejects after 1 call.
  - (g) retries used up: after 5 calls the limit error rejects, and `isBusy` is true for it.
  - (h) queue timeout: max 1, `now` controlled. The second call queues at 0. `now` moves to 25000, the first resolves, and the second rejects with a message starting `NO_SLOT`; the fake ran once.
  - (i) `limited(f) === limited(f)`, and two files sharing `f` share slots.
  - (j) `opts.timeout` and `cwd` reach the fake unchanged.
  - (k) `useSleep`'s return value takes the timer back, so no retry after it; with two lent, the first is used.
  - (l) `isLimitError`/`isBusy` on strings, Errors, `null`.
  - (m) stuck timer: max 1, call a is refused once and its lent sleep never settles: call b still runs and resolves, and a stays pending.
  - (m2) order: max 1, calls a, b, c, a refused once. The sleep settles after b resolved and c started: the run order is a, b, c, a.
  - (n) a lent sleep that throws: the refused call rejects with the busy error after 1 call, and the next call still runs.
  - Copy test: passes with only the source, and with copies once they exist.
- T2: n/a for unit tests: the changes are in the View class (state and render). V3 (whole suite plus check), V4, V9 and Manual steps 1-3 cover it.
- T3: n/a for unit tests: View wiring only. V5 (suite, including plan-powertools `sys-poll.test.js`) and V6.
- T4: n/a for unit tests: View wiring only. V7 and V8.

## Manual steps

1. Windows: open a space whose folder holds several repos, with the Explorer (Changes), Spaces, status bar and PRs shown. Leave it 5 minutes, switching spaces a few times. The Explorer never shows "execs are running already", and each repo keeps its file list. "Busy, trying again…" may flash on a first load only.
2. Linux, for the retry path: `for i in $(seq 15); do hc exec --timeout 30 sleep 20 & done`, then click Refresh in the Explorer at once. The list stays, then updates within about 20 s. Whether `hc exec` counts toward the core's 16 is [UNVERIFIED]; if no list ever shows "Busy", the step proves nothing.
3. While the Explorer loads (switch to a space with many repos), open and close the branch popup a few times, then reload the mod by saving `main.js`. Nothing stays on "Busy" or loading forever.

## Todo

- [ ] T1 limiter, unit tests, copy test (V1, V2)
- [ ] T2 Explorer wired, busy keeps last list, serial fetch (V3, V4, V9)
- [ ] T3 status bar wired, forge busy (V5, V6)
- [ ] T4 Spaces and PRs wired (V7, V8)
- [ ] Manual step 1 on Windows
- [ ] Manual step 2 on Linux
- [ ] Manual step 3 popups and reload

## As built at close

Planner: opus/high, 215965 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/4/- (round 1) then 2 majors (round 2) fixed without re-review

Deviations (validated by checks only, NOT tested live):
- Gate answer: scope B (T1-T4: Explorer, status bar, Spaces, PRs); numbers as in the plan.
- T1 ships 12 tests in `exec-limit.test.mjs` plus 2 in the copy test (the plan's scratch run had 15).
- T3: `close()` sits right after `init` (before `setupContextWatch`), not after `syncForge`.
- T4 ran after the Spaces restyle plan's T2; anchors were located by text.
- Person still to do: Manual step 1 on Windows, step 2 on Linux, step 3 (popups and reload), `git pull` of this branch in the Windows clone.

## Baseline
```text
e27a0dc2e267d483a8e6b57b160a673fe52eb2b0
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-exec-limit.md
?? docs/tasks/plan-spaces-picker.md
```
