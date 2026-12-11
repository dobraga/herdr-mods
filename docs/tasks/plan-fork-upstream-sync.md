# Plan: merge Herdr's newer mods into five forks

Status: draft, waiting for approval (2026-12-11).

## Goal

The Changes, Files, status bar, sidebar header and New menu forks carry what Herdr changed in their original mods since the last merge, keep every customization, and the fork checker reports all forks up to date.

## Approach

Each fork is merged by its own worker, side by side, then one small step records the merge for all five at once.

- Compare the current Herdr mod with the fork, since the old Herdr version is gone (not in git, no backup, fingerprints not recomputable). A difference the fork's history added or its notes list is a customization; anything else is a Herdr change and is taken. Alternative: an old Herdr release; rejected, nothing ties a release to the fingerprints.
- Herdr's Files changes also go into the Files tab inside Changes, as its notes require. Alternative: Files fork only; rejected, the copies would drift.
- The fork record is updated once at the end: the checker rewrites the whole file, so parallel writes would clash.
- A Herdr change that does not fit a fork is skipped and named in the report.
- Work stays on the current branch, as asked.

## Steps

- T1 Changes fork takes Herdr's Changes updates
- T2 Files fork and the Files tab take Herdr's Files updates
- T3 Status bar fork takes Herdr's status updates
- T4 Sidebar header and New menu forks take Herdr's updates
- T5 Fork record marks all five as merged
- T6 Verify and close

## Tests

- V1 The Changes fork still loads in Herdr.
- V2 Every Changes test passes.
- V3 Changes keeps its quick open, diff tabs, command limiter and shared scan cache.
- V4 The Files fork still loads in Herdr.
- V5 Every Files test passes.
- V6 The shared Files helpers stay identical in both mods.
- V7 Files keeps its ignore rules, icons and file tabs.
- V8 The status bar fork still loads in Herdr.
- V9 Every status bar test passes.
- V10 The status bar keeps its usage cards, PR pin and command limiter.
- V11 The sidebar header loads and keeps its rail toggle, Settings target and look.
- V12 The New menu loads, its tests pass and it keeps its agent filter and saved state name.
- V13 The fork checker reports every fork up to date.
- Manual: reload Herdr; the Changes, Files, status bar, sidebar header and New menu each render and work as before.
- Manual: for each Herdr change a worker ported, try it once in the app.

## Risks

- A customization older than the first commit can be mistaken for a Herdr change; the reports list every change for review.
- Line numbers cited by other open plans will shift.

## Open questions

- Run this before the approved Git panel layout plan (same Changes file)? Default: yes; that plan re-reads the file.
- E1: `~/src/herdr-mods-quick-open` (branch `feat/quick-open-files-tab`, plan-quick-open-files-tab) also edits dg-changes `main.js` and `files-tree.js`; should it be merged before this plan runs? Default: run this plan first on `feat/openbot-top5` and let that branch rebase afterwards.

# Spec

Terms: fork = a `dg-*` mod copied from a mod Herdr ships, listed in `forks.json`; upstream = the shipped mod at `~/.config/herdr-app/mods/<name>/`; `forks.json` = map of fork to upstream name and the upstream `main.js` hash last merged (`upstream_main_js`); check-forks.sh = `tools/check-forks.sh`, flags forks whose upstream hash differs, and `--sync <fork>...` copies the current hash from installed.json into `forks.json`; installed.json = `~/.config/herdr-app/installed.json`, Herdr's per-file hashes of shipped mods (hash scheme unknown); RECIPE = a mod's `RECIPE.md`, with a "Differences from upstream" list; Herdr = the desktop app these mods run in; `herdr-app check` = Herdr's mod loader check; import commit = `5cafd65`, the repo's first commit ("initial import of 17 Herdr mods"); hunk = one block of `diff -u`; files tab = the Files mode inside dg-changes (`files-tree.js`, `files-model.js`), ported from dg-files; command limiter = the `exec as hostExec` import plus `limited(hostExec, { max: N })` wrapper (from `exec-limit.js`) that caps concurrent shell commands, kept for every exec call in dg-changes and dg-status-bar.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (work directly on it, as the request names it; the session commits at close).

- `dg-changes/mods/dg-changes/main.js` (whole file, merge), behaviour change: yes.
- `dg-files/mods/dg-files/main.js` (whole file, merge), behaviour change: yes.
- `dg-changes/mods/dg-changes/files-tree.js`, `dg-changes/mods/dg-changes/files-model.js` (only the ranges an upstream `files` change maps to), behaviour change: yes.
- `dg-status-bar/mods/dg-status-bar/main.js`, `dg-workspace-chrome/mods/dg-workspace-chrome/main.js`, `dg-new-menu/mods/dg-new-menu/main.js` (merge), behaviour change: yes.
- RECIPE "Differences from upstream" sections, edited only when the merge adds or removes a difference: `dg-changes/RECIPE.md:89-100`, `dg-files/RECIPE.md:67-71`, `dg-status-bar/RECIPE.md:98`, `dg-workspace-chrome/RECIPE.md:58`, `dg-new-menu/RECIPE.md:51`, behaviour change: no (docs).
- `forks.json:2-24` (the five `upstream_main_js` values for dg-changes, dg-files, dg-status-bar, dg-workspace-chrome, dg-new-menu), behaviour change: no.
- Untouched on purpose: `dg-changes/mods/dg-changes/quick-open-panel.js` (the person reports uncommitted edits there), every other file in the five mods (`ignore.js`, `icon-for.js`, `icon-map.js`, `look.js`, `exec-limit.js`, tests), the three other forks (dg-agents, dg-spaces, dg-tabs), `tools/check-forks.sh`, files under `~/.config/herdr-app`.

Prerequisites: HEAD `f52d363`; `git status --short --untracked-files=all -- dg-changes dg-files dg-status-bar dg-workspace-chrome dg-new-menu forks.json` is empty (run 2026-12-11), so every owned path is clean, and `quick-open-panel.js` showed no edit at that time [UNVERIFIED: the edits may live in another worktree such as `~/src/herdr-mods-quick-open`; the baseline from `verify_plan.py --baseline` records the real state]. If the baseline does show edits to quick-open-panel.js, leave them as they are (do not stage, revert or open the file) and say so in As built. `tools/check-forks.sh` (run 2026-12-11) flags exactly these five forks. Tools: bun 1.3.11, `herdr-app` (`herdr-app check` printed `check passed` for all five mods on 2026-12-11), rg, git, python3. Baseline tests (run 2026-12-11): `bun test dg-changes/tests` 132 tests 0 fail; `bun test dg-files/tests` 7 pass 0 fail; `bun test dg-status-bar/tests` 93 tests 0 fail; `bun test dg-new-menu/tests` 2 tests 0 fail; dg-workspace-chrome has no tests dir. Open plans naming owned paths: `plan-exec-limit` (draft; V4, V6, V9 pin `exec as hostExec`, the `limited(hostExec, …)` limiters in dg-changes `main.js`/`files-tree.js` and dg-status-bar `main.js`, and the `./look.js` import; V3 and V10 here keep them), `plan-git-panel-layout` (approved draft; T2 owns dg-changes `main.js`; V2 runs dg-changes tests and `herdr-app check`), `plan-rail-git-tabs` (draft; owns dg-changes and dg-status-bar `main.js`; V2 runs their tests and checks), `plan-spaces-picker` (draft at its Gate; names dg-changes and dg-workspace-chrome `main.js` and `forks.json`), `plan-workflow-canvas` (draft; names dg-changes `main.js`). Plans already marked checks-pass or implemented but not archived (`plan-machine-follow`, `plan-panel-style`, `plan-perf-resources`, `plan-powertools-learnings`, `plan-quick-open-files-tab`, `plan-rail-layout-choice`, `plan-rail-style`, `plan-settings-rework`, `plan-tasks-detail-look`, `plan-unify-files-changes`, `plan-visual-polish-explorer-skills-inbox`, `plan-machine-chips`, `plan-project-search`, `plan-session-restore`, `plan-orca-top5`) cite line numbers in owned files that will shift; none of their checks is re-run here.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Merge upstream `changes` into dg-changes `main.js` | high | strong | Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/RECIPE.md` | - | 1 | V1, V3 |
| T2 Merge upstream `files` into dg-files `main.js` and the files tab | high | mid | Modify `dg-files/mods/dg-files/main.js`; Modify `dg-files/RECIPE.md`; Modify `dg-changes/mods/dg-changes/files-tree.js`; Modify `dg-changes/mods/dg-changes/files-model.js` | - | 1 | V4, V5, V6, V7 |
| T3 Merge upstream `workspace-status` into dg-status-bar `main.js` | medium | mid | Modify `dg-status-bar/mods/dg-status-bar/main.js`; Modify `dg-status-bar/RECIPE.md` | - | 1 | V8, V9, V10 |
| T4 Merge upstream `workspace-chrome` and `new-menu` into their forks | low | mid | Modify `dg-workspace-chrome/mods/dg-workspace-chrome/main.js`; Modify `dg-workspace-chrome/RECIPE.md`; Modify `dg-new-menu/mods/dg-new-menu/main.js`; Modify `dg-new-menu/RECIPE.md` | - | 1 | V11, V12 |
| T5 Record the merge: `tools/check-forks.sh --sync` for the five forks | low | cheap | Modify `forks.json` | T1, T2, T3, T4 | 2 | V1, V2, V13 |
| T6 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-fork-upstream-sync.md` | T1, T2, T3, T4, T5 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-fork-upstream-sync.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: herdr-app check dg-changes/mods/dg-changes 2>&1 | grep -q 'check passed'
V2: bun test dg-changes/tests
V3: rg -q 'from "\./quick-open-panel\.js"' dg-changes/mods/dg-changes/main.js && rg -q 'from "\./files-tree\.js"' dg-changes/mods/dg-changes/main.js && rg -q 'mod: "dg-file-view"' dg-changes/mods/dg-changes/main.js && rg -q 'exec as hostExec' dg-changes/mods/dg-changes/main.js && rg -q 'herdr\.repoStatus\.v2' dg-changes/mods/dg-changes/main.js
V4: herdr-app check dg-files/mods/dg-files 2>&1 | grep -q 'check passed'
V5: bun test dg-files/tests
V6: cmp dg-files/mods/dg-files/ignore.js dg-changes/mods/dg-changes/ignore.js && cmp dg-files/mods/dg-files/icon-for.js dg-changes/mods/dg-changes/icon-for.js && cmp dg-files/mods/dg-files/icon-map.js dg-changes/mods/dg-changes/icon-map.js
V7: rg -q 'from "\./ignore\.js"' dg-files/mods/dg-files/main.js && rg -q 'from "\./icon-for\.js"' dg-files/mods/dg-files/main.js && rg -q 'mod: "dg-file-view"' dg-files/mods/dg-files/main.js
V8: herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed'
V9: bun test dg-status-bar/tests
V10: rg -q 'from "\./usage-card\.js"' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'from "\./pr-attention\.js"' dg-status-bar/mods/dg-status-bar/main.js && rg -q 'const exec = limited\(hostExec, \{ max: 3 \}\)' dg-status-bar/mods/dg-status-bar/main.js
V11: herdr-app check dg-workspace-chrome/mods/dg-workspace-chrome 2>&1 | grep -q 'check passed' && rg -q 'dg-nav\.toggle-side' dg-workspace-chrome/mods/dg-workspace-chrome/main.js && rg -q 'name: "dg-settings"' dg-workspace-chrome/mods/dg-workspace-chrome/main.js && rg -q 'from "\./look\.js"' dg-workspace-chrome/mods/dg-workspace-chrome/main.js
V12: herdr-app check dg-new-menu/mods/dg-new-menu 2>&1 | grep -q 'check passed' && bun test dg-new-menu/tests && rg -q 'from "\./filter\.js"' dg-new-menu/mods/dg-new-menu/main.js && rg -q '"new-menu-custom\.agents"' dg-new-menu/mods/dg-new-menu/main.js
V13: tools/check-forks.sh
```

Every check except V13 passed on HEAD `f52d363` (run 2026-12-11); V13 fails until T5.

## Decisions

1. **Two-way merge, no base.** The upstream version each fork was last merged from is not recoverable: the import commit already holds diverged copies (dg-status-bar 1041 lines at import vs a 75-line upstream (1052 now); dg-new-menu, dg-workspace-chrome as `*-custom` copies), `~/.config/herdr-app` is not a git repo and keeps no old copies, nothing else on disk holds the upstream mods, and installed.json hashes are not sha256/sha1/md5/git-blob prefixes, so the old `upstream_main_js` values cannot be matched to any file (explorers 1-6, 2026-12-11). Each worker therefore classifies every hunk of `diff -u ~/.config/herdr-app/mods/<upstream>/main.js <fork main.js>`:
   - **Customization (keep the fork side):** the fork lines were added or changed by a commit after the import commit (`git log -L <start>,<end>:<fork main.js>` or `git blame`), or the RECIPE "Differences from upstream" list or a `dg-` name/id/path explains them.
   - **Upstream change (take it):** the fork lines are unchanged since the import commit and the RECIPE does not explain the difference; take upstream's version, rewritten to the fork's names (mod ids, `hostExec` + `limited(...)` exec, `look.js` styling, `dg-*` targets).
   - **Both:** port upstream's intent into the fork's code.
   - Where the fork is a rewrite (dg-status-bar, most of dg-changes), list upstream's functions and behaviours one by one. Port an upstream item only if it fixes a bug or adds behaviour and does not contradict a RECIPE "Differences from upstream" line. An ambiguous item, or a hunk that would delete 20 or more fork-only lines, is not applied: report it as `skipped: needs review` with the hunk's line range.
2. **dg-files changes also go to the files tab** (`dg-changes/RECIPE.md:106`: a tree fix goes to both `dg-files/.../main.js` and `files-tree.js`; `forks.json` maps only dg-files to `files`). T2 owns both, so T1 never touches the tree files. `ignore.js`, `icon-for.js` and `icon-map.js` stay byte-identical (V6); upstream `files` has none of them, so no task edits them.
3. **One `--sync` at the end.** `check-forks.sh --sync` loads and rewrites all of `forks.json` (`tools/check-forks.sh:10-14`), so T5 runs `tools/check-forks.sh --sync dg-changes dg-files dg-status-bar dg-workspace-chrome dg-new-menu` once after group 1. Workers never run `--sync`.
4. **Fork names and saved state stay.** Keys and ids such as `new-menu-custom.agents`, `dg-changes.mode`, class names (`WorkspaceChromeCustom`, `NewMenuCustom`) and asset paths are not renamed back to upstream's, so saved state and the layout keep working.
5. **The shared scan cache stays compatible.** dg-changes and upstream `changes` share `globalThis[Symbol.for("herdr.repoStatus.v2")]` (`~/.config/herdr-app/mods/changes/main.js:6`; `dg-changes/RECIPE.md:99`). If upstream changed the shape of a cache entry or bumped the key, T1 follows it exactly; V3 pins the current key. If the key is bumped, the session updates V3 to the new key before T6.
6. **Skipped upstream changes are reported, not forced.** Each worker's final report lists every upstream change as `ported`, `already present` or `skipped: <reason>`; the session copies that list under `## As built`. A RECIPE "Differences from upstream" line is added or removed only when a difference appears or disappears.
7. **Tiers.** T1 strong/high: upstream 336 lines against a 1494-line fork with many modules, no base, shared cache (explorer-1). T2 mid/high: upstream 290 vs fork 601 lines, two targets. T3 mid/medium: upstream is 75 lines (explorer-3), the work is a behaviour checklist. T4 mid/low: 56 and 109-line upstreams; both small, one worker. T5 cheap/low: one command.

## Alternatives considered

- Rebuild the base from an old Herdr release: rejected, the hash scheme is unknown, so no release can be proven to match `upstream_main_js`, and the forks were already diverged at import.
- Each worker runs `--sync` for its own fork: rejected, five parallel rewrites of `forks.json` race (Decision 3).
- Copy upstream over the fork and re-apply customizations: rejected, the customizations are larger than upstream for dg-changes and dg-status-bar and are documented only partly.
- Map `files` to dg-changes too in `forks.json`: rejected, the checker supports one upstream per fork and plan-unify-files-changes kept it that way.

## Non-goals

- Merging dg-agents, dg-spaces or dg-tabs (up to date on 2026-12-11).
- Upstream files other than `main.js` (SVGs, `mod.json`), except that T4 confirms the `mods/workspace-chrome/<icon>.svg` names the fork uses still exist upstream.
- Touching `quick-open-panel.js`, `look.js`, `exec-limit.js` or tests.

## Risks

- A customization made before the import commit can be misread as an upstream change (Decision 1); the As built list is the review point.
- dg-workspace-chrome loads icons from the upstream folder; an upstream rename breaks them silently (T4 checks).
- Line numbers cited by the open plans in Prerequisites shift; plan-git-panel-layout must re-read dg-changes `main.js`.
- `~/src/herdr-mods-quick-open` (branch feat/quick-open-files-tab, plan-quick-open-files-tab) also edits dg-changes `main.js` and `files-tree.js`; merging it later will conflict with this plan's changes.

## Rollback

`git checkout f52d363 -- dg-changes/mods/dg-changes/main.js dg-changes/mods/dg-changes/files-tree.js dg-changes/mods/dg-changes/files-model.js dg-changes/RECIPE.md dg-files dg-status-bar dg-workspace-chrome dg-new-menu forks.json`, or revert the close commit.

## Context

- `tools/check-forks.sh:10-18` (sync rewrites the whole file; stale test compares installed.json `main.js` hash).
- `forks.json:2-24` (the five stale entries).
- `README.md:150-155` (merge procedure).
- `dg-changes/RECIPE.md:89-100` (differences from upstream changes), `:106` (keep files tab in sync with dg-files).
- `dg-files/RECIPE.md:67-71`, `dg-status-bar/RECIPE.md:98`, `dg-workspace-chrome/RECIPE.md:58`, `dg-new-menu/RECIPE.md:51` (differences lists).
- `~/.config/herdr-app/mods/changes/main.js:6` (shared cache key v2).
- Explorer findings 2026-12-11: line counts fork/upstream: dg-changes 1494/336, dg-files 601/290, dg-status-bar 1052/75, dg-new-menu 83/109; upstream file dates 2026-12-05 (workspace-chrome 2026-12-09).
- Planner ran as strong; no consultant (planner rules), no `[UNVERIFIED]` advice gap.

## Task detail

- **T1:** Read upstream `changes/main.js` in full, `dg-changes/RECIPE.md:89-106` and `git log --oneline -- dg-changes/mods/dg-changes/main.js`. Classify hunks (Decision 1); upstream's inline diff view, settings and single-repo layout are documented differences, so changes inside them are skipped unless they fix the shared scan, watch, poll or back-off logic, which is kept from upstream (`RECIPE.md:99`). Do not open `quick-open-panel.js`, `files-tree.js` or `files-model.js` for edit. Report the change list (Decision 6).
- **T2:** Read upstream `files/main.js`, `dg-files/RECIPE.md:67-71`, `dg-changes/RECIPE.md:97,106`, and `git log -p --follow` of the fork (base at import was `mods/files-tabs/main.js`). Merge into `dg-files/.../main.js`, then port each tree-related change (listing, git marks, watch/poll, rows, accordion, reveal, follow) into `files-tree.js` (view and IO) or `files-model.js` (pure helpers). Keep the fork's `dg-file-view` tab opening, context menu, icons and settings. Report the change list with the target file per change. T2 never edits `dg-changes/RECIPE.md`; if a files-tab difference appears or disappears, T2 reports the exact RECIPE line and the session applies it under As built before T6.
- **T3:** Read upstream `workspace-status/main.js` (75 lines) and `dg-status-bar/RECIPE.md:98-`. For each upstream behaviour, find the fork equivalent; port only items that meet the Decision 1 rule. Keep `exec as hostExec` with `limited(hostExec, { max: 3 })` for any new exec call. Report the change list.
- **T4:** dg-workspace-chrome: keep the panel/header from `look.js`, the rail toggle, `dg-settings` and the update dot rule (`RECIPE.md:58-`); take other upstream changes; confirm every icon name the fork passes to `mods/workspace-chrome/<icon>.svg` exists in `~/.config/herdr-app/mods/workspace-chrome/`. dg-new-menu: keep `filter.js`, the `new-menu-custom` key and id, and its position-based hints and shortcut keys 1-9 (RECIPE wins over upstream). Upstream's `formatShortcut` is absent from the fork: take it only if it does not change those hints, else skip it and report it. Report both change lists. Rewrite `dg-workspace-chrome/RECIPE.md`'s "Differences from upstream" list to the real differences (it says "Nothing else differs" but the fork is 68 lines against 56).
- **T5:** Run `tools/check-forks.sh --sync dg-changes dg-files dg-status-bar dg-workspace-chrome dg-new-menu`, then `git diff forks.json` must show only those five hash values changed.

## Tests

- T1: V1, V3 (V2 runs once in T5, after T1 and T2 both finish); edge: V2 includes `side-mode`, `slots` and `quick-open` tests that pin fork behaviour. No new tests (tests are not owned); a ported pure helper with no test is reported as a follow-up.
- T2: V4, V5, V6, V7; edge: V6 fails if a copy drifts.
- T3: V8, V9, V10.
- T4: V11, V12; edge: icon names are built dynamically, so there is no V; T4's report lists each icon name and the `ls ~/.config/herdr-app/mods/workspace-chrome/` result that proves it exists.
- T5: V1, V2, V13; edge: `git diff forks.json` limited to five values.

## Manual steps

1. Reload Herdr. Open the Changes panel (Changes, History, Files modes), the Files panel, look at the status bar, the sidebar header (Spaces title, collapse button, Settings), and the New menu; each renders as before.
2. For each `ported` item in As built, try it once in the app.

## Todo

- [ ] dg-changes merged and loads (V1, V3)
- [ ] dg-files and files tab merged (V4, V5, V6, V7)
- [ ] dg-status-bar merged (V8, V9, V10)
- [ ] dg-workspace-chrome and dg-new-menu merged (V11, V12)
- [ ] forks.json synced (V1, V2, V13)
- [ ] Manual step 1 done by the person
- [ ] Manual step 2 done by the person

## As built
