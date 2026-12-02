# Plan: Files tab in dg-changes (unify dg-files into the Changes panel)

Status: implemented on branch feat/unify-files-changes (uncommitted at this moment; the orchestrator commits right after). T1-T7 verified: all Verification lines 1-8 and every task check pass (bun test 67 pass 0 fail; herdr-app check passes for dg-changes, dg-files, dg-tabs, dg-file-picker). NOT tested live: manual steps 0-10 and the preview.png regeneration are open for the person.

## Scope
- Repo `herdr-mods`. The work goes on a **new branch off `main`**: `git switch -c feat/unify-files-changes main`, done by the orchestrating session before T1. The current branch `feat/agents-native-subagents` belongs to another plan (untracked `docs/tasks/plan-agents-native-subagents.md`). Do not commit that file on the new branch. Untracked files carry over on `git switch`, so this plan file comes along.
- `main` and the current branch do not differ in any file this plan touches (`git diff --stat main -- dg-changes dg-files dg-tabs dg-file-picker dg-workbench-layout setup tools README.md NOTICE forks.json dg-spaces` is empty). The line numbers below are from `main`.
- Touched (exact paths in the Task Table):
  - `dg-changes/` (new modules, `main.js`, tests, README, RECIPE)
  - `dg-tabs/` (panel buttons + docs)
  - `dg-file-picker/` (reveal target + docs)
  - the layout copies `setup/main-folders.json` and `dg-workbench-layout/layouts/dg-workbench-layout.json`, plus that folder's README and RECIPE
  - `dg-files/README.md` and `dg-files/RECIPE.md` (docs only)
  - `tools/demo/shoot.sh` (it selects the removed `files` child)
  - root `README.md` and `NOTICE`
- Not touched:
  - `dg-files/mods/**` and `dg-files/tests/**`: the code stays as it is.
  - `dg-file-view`, `dg-spaces`, `dg-settings`, `dg-project-search`, `dg-skills`, `forks.json`, `tools/**` except `tools/demo/shoot.sh`, `install.sh`.
  - The person's live layout `~/src/dotfiles/herdr-app/layouts/main-folders.json`: copying the new layout there is a manual step, see Verification.

## Diagrams
```mermaid
flowchart LR
  T1 --> T2a --> T2b
  T2b --> T3
  T2b --> T4
  T2b --> T5
  T2b --> T6
  T3 --> T7
  T4 --> T7
  T5 --> T7
  T6 --> T7
```

```mermaid
flowchart LR
  subgraph Before
    F[dg-files panel: Files tree] ~~~ C[dg-changes panel: Changes, History]
  end
  subgraph After
    U[dg-changes panel: Files / Changes / History modes]
  end
  F --> U
  C --> U
```

## Decisions
1. dg-changes gets a third mode, Files, next to Changes and History; the mode stays in the same `localStorage` key `dg-changes.mode`, and old code reads `"files"` as `"changes"`, so rolling back is safe (default later set to Files, see Open questions 2 and 4) (spec: Design)
2. The tree code is copied into dg-changes as `files-tree.js` (`FileTree`) with helpers injected from `main.js`, not imported: mods cannot import each other (spec: Design)
3. The tree runs only in Files mode (the 500 ms timer calls `tree.refreshIfDue(cx)` only then); the settings seed still runs once in the panel `init` in every mode (spec: Design)
4. Assets stay in dg-files; `ignore.js`, `icon-for.js` and `icon-map.js` are byte-identical copies, enforced by a test (spec: Design)
5. In Files mode the panel shows `branchBar(r)` for `r = repoFor(repos, cwd)` only when that repo has no `error`; otherwise no bar and the tree fills the body (spec: Design)
6. All three modes show `folderName(location().cwd)` in the header (12px, `dim`, truncated); the `N files` chip stays (header order later changed, see As built b) (spec: Design)
7. Tree rows open dg-changes' own context-menu popup with an added `isDir` field; the dg-files popup is not used from dg-changes (spec: Design)
8. A `files-tabs.reveal` for this space with `seq` above `revealSince` and the last applied seq sets mode Files in `render` with no `notify`; manual step 5 is a gate before the PR (spec: Design)
9. One panel: the `files` child is removed from `panel-body` and `active` becomes `"changes"`, edited in `setup/main-folders.json` then `tools/sync-layout.sh`; the live dotfiles layout is updated by hand (manual step 0) (spec: Design)
10. dg-tabs shows one panel button: `files` maps to `changes` with duplicates removed and the `Files` button is dropped (renamed Explorer by Open question 1) (spec: Design)
11. dg-files stays a standalone mod with its code frozen; it still hosts the icons, the tab popup used by dg-tabs and `folder.svg` (spec: Design)
12. Attribution: `NOTICE` gets a paragraph crediting dg-files / Herdr `files` (Apache-2.0), the dg-changes README and RECIPE say the same, and `forks.json` is unchanged (spec: Design)

## Alternatives considered
- **Import dg-files' tree from dg-changes.** Rejected: mods cannot import each other. Each one is a separate symlink under `~/.config/herdr-app/mods`, and the repo's precedent is identical copies (`repos.js`, `icon-for.js`).
- **Move all of dg-files (code and 1128 icons) into dg-changes and delete dg-files.** Rejected for size and breakage:
  - dg-tabs opens `dg-files` popups (l.365); dg-tabs and dg-spaces load `mods/dg-files/icons/`; dg-file-picker loads `mods/dg-files/folder.svg`.
  - That means four more mods, `forks.json`/`check-forks.sh` (one upstream per fork) and the demo tools all change, and existing installs end up with a dangling `dg-files` link.
- **Mount dg-changes twice (the `files` child with `props: {mode: "files"}`).** Rejected:
  - Both copies would run the full Changes refresh. That is discovery, 3× `rev-parse`, `rev-list`, 2× `numstat` per repo every 10 s, plus auto-fetch, so the git load doubles.
  - The commit inputs and modes would split between the two copies, and the person would still have two panels, not one.
- **Keep dg-files mounted and add cross-panel chips that switch stack children.** Rejected: the branch bar needs dg-changes' repo data and actions (branch, ahead/behind, PR chip, Fetch/Pull/Push, branch picker). dg-files would need its own copy of all of that, and the two headers would have to stay in sync.
- **Keep both dg-tabs buttons, using a shared mode-request key.** Deferred (Open question 1): it adds a new cross-mod contract for a cosmetic gain.

## Non-goals
- No change to dg-files code or tests, no retiring of dg-files, no change to its icons.
- No tree inside multi-repo blocks, no new settings, no keyboard keys.
- No changes to dg-file-view, dg-spaces, dg-settings, dg-project-search, dg-skills, `tools/` (crop, slides, and demo apart from `shoot.sh`), `forks.json` or `install.sh`.
- No regenerated `preview.png` by an agent (manual step).
- No edit to the dotfiles repo by an agent.

## Risks
- **Duplicate tree code drifts** (`dg-files/main.js` vs `files-tree.js`). Mitigations: the identical-copy test for `ignore.js`/`icon-for.js`/`icon-map.js`, and a sync note in both RECIPEs (design 11).
- **Mode switch during render.**
- **Header crowding.**
- **Saved layout state.**
- **Hidden dependency.** The Files tab draws icons from `mods/dg-files/`. Without dg-files installed the images are missing, as they already are today in dg-tabs and dg-spaces. The dg-changes README Requirements section says so.
- **Before manual step 0.** The live layout still mounts dg-files and dg-changes side by side. Both work, and the tree simply shows twice.
- **Extra work.** The tree timer is gated to Files mode, so Changes and History do not run the tree refresh; in Files mode the Changes refresh and the tree listing both run. That this costs no more than today (both panels' copies poll even when hidden) is not measured.

## Task Table

Tiers: Claude Code (cheap = Haiku, mid = Sonnet, strong = Opus). All paths are repo-relative. Every check runs from the repo root.

| # | task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|---|
| T1 | Pure model + copies. `files-model.js`: `MODES`, `parseMode`, `marksFrom(stdout, top, limit)` (dg-files l.293-296) parses the output of `git --no-optional-locks -c core.fsmonitor=false status --porcelain=v1 -z --no-renames --untracked-files=all` into `{"<top>/<relPath>": "A"|"M"|"D"|"U"}` and stops at `limit` entries; `sortEntries(entries)` (l.227 sort) takes `[{name, dir}]` and returns a new array, folders first then `localeCompare` by name; `accordionClose(folders, path)` (l.346-353) takes a `Set` of open folder paths and returns an array of paths to close; `revealTarget(rev, {spaceId, root, lastSeq, since})` → `{dir, seq}` or null (l.426-440 plus the `since` guard), where `dir` is relative with `/` separators; `repoFor(repos, cwd)` takes dg-changes' repo objects and returns the repo object with the longest path-prefix `root` of `cwd`, or null; `folderName(path)`. Byte-identical copies of dg-files' `ignore.js`, `icon-for.js`, `icon-map.js`. Tests. | med | mid | Create `dg-changes/mods/dg-changes/files-model.js`; Create `dg-changes/mods/dg-changes/ignore.js`; Create `dg-changes/mods/dg-changes/icon-for.js`; Create `dg-changes/mods/dg-changes/icon-map.js`; Create `dg-changes/tests/files-model.test.mjs`; Create `dg-changes/tests/files-copies.test.js` | – | 1 | `bun test dg-changes/tests` exits 0 with 0 fail, and `cmp dg-changes/mods/dg-changes/icon-map.js dg-files/mods/dg-files/icon-map.js` exits 0 |
| T2a | Files tree. `files-tree.js` `FileTree` (ported tree, injected helpers, `body(t, cx)`, settings seed), per the interface in design 2. Header comment credits dg-files / Herdr `files`. | high | strong | Create `dg-changes/mods/dg-changes/files-tree.js` | T1 | 2 | `herdr-app check dg-changes/mods/dg-changes 2>&1 \| grep -q "check passed" && bun test dg-changes/tests` exits 0 |
| T2b | Wire Files mode in `main.js` (design 1-8): 3 chips and `parseMode`, timer gating, the `tree` created in the panel `init` only, the reveal → mode switch before the mode branch, Files body = `branchBar(repoFor(...))` + `tree.body`, the folder name in the header in all modes, `isDir` in the context menu. Needs `appHome` and `readTextFile` imported for `loadSettingsSeed`. | high | strong | Modify `dg-changes/mods/dg-changes/main.js` | T2a | 2 (after T2a) | `herdr-app check dg-changes/mods/dg-changes 2>&1 \| grep -q "check passed" && bun test dg-changes/tests dg-files/tests && grep -q 'changes-mode-files' dg-changes/mods/dg-changes/main.js` exits 0 |
| T3 | dg-tabs: in `dg-tabs/mods/dg-tabs/main.js` map `files` → `changes` in `basePanels` (l.387-389, dedupe) and in `syncPanel` (l.237-261) before comparing the stored value with `body.active`; leave `enabled` unchanged; delete `panelButton("files", "Files", "mods/files/file.svg")` (l.463) and any now-unused reference to that icon; update the docs: README/RECIPE panel list becomes "Changes (with its Files / Changes / History modes)", the `panel-body` children list loses `files`, and the "Settings read from" wording no longer names a Files panel. | low | cheap | Modify `dg-tabs/mods/dg-tabs/main.js`; Modify `dg-tabs/README.md`; Modify `dg-tabs/RECIPE.md` | T2b | 3 | `herdr-app check dg-tabs/mods/dg-tabs 2>&1 \| grep -q "check passed" && ! grep -qF 'panelButton("files"' dg-tabs/mods/dg-tabs/main.js` exits 0 |
| T4 | dg-file-picker: Shift+Enter reveal selects `child: "changes"`; docs say the folder is revealed in dg-changes' Files tab. | low | cheap | Modify `dg-file-picker/mods/dg-file-picker/main.js`; Modify `dg-file-picker/README.md`; Modify `dg-file-picker/RECIPE.md` | T2b | 3 | `herdr-app check dg-file-picker/mods/dg-file-picker 2>&1 \| grep -q "check passed" && ! grep -rqE 'child: ?"files"' dg-file-picker` exits 0 |
| T5 | Layout: in `setup/main-folders.json` remove the `files` child of `panel-body` and set `active: "changes"`; run `tools/sync-layout.sh`; update the dg-workbench-layout README (step 3 button list, Panels) and RECIPE (panel stack list, the mods list keeps `dg-files` "for icons and the tab menu", Done when). | low | cheap | Modify `setup/main-folders.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Modify `dg-workbench-layout/keys.json` (regenerated by `tools/sync-layout.sh`, expected no diff); Modify `dg-workbench-layout/README.md`; Modify `dg-workbench-layout/RECIPE.md`; Modify `tools/demo/shoot.sh` (l.44 `panel files` → `panel changes`; the `dg-files` shot goes to `panel changes` too) | T2b | 3 | the layout script in Verification 5, run exactly as written there (a heredoc to `python3 -I -`), prints `ok`, and `cmp setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json` exits 0 |
| T6 | Docs and attribution. dg-changes README (intro, Usage: a "Files tab" item, folder name, reveal, Requirements: `dg-files` for icons) and RECIPE (What you see, How it behaves, Built from: the new files, the `files-tabs.*` keys, the settings seed file, `sh`/`powershell` listing; Differences from upstream; Watch out: sync with dg-files; Done when). dg-files README and RECIPE (workbench note, still hosts icons and popup, sync note). Root README (table rows for dg-files and dg-changes, the "Files and the file viewer" and "Git" paragraphs). NOTICE paragraph (design 12). | med | cheap | Modify `dg-changes/README.md`; Modify `dg-changes/RECIPE.md`; Modify `dg-files/README.md`; Modify `dg-files/RECIPE.md`; Modify `README.md`; Modify `NOTICE` | T2b | 3 | `grep -qF 'files-tree.js' NOTICE && grep -qF 'Files tab' dg-changes/README.md && grep -qF 'dg-changes' dg-files/README.md && grep -qF 'files-tree.js' dg-files/RECIPE.md` exits 0 |
| T7 | Verify (read-only): run every task's check and every Verification command, report pass/fail with evidence per line, and report each failure with the id of the task whose `owns` contains the failing file; the orchestrating session re-runs that task's worker. | low | cheap | – (read-only) | T1-T6 | 4 | every line of Verification passes |

## Rollback
- Code: revert the branch's commits (or do not merge). dg-files is unchanged, so restoring the layout brings the old Files panel back as it was.
- Live layout: `git -C ~/src/dotfiles checkout herdr-app/layouts/main-folders.json` (or copy `main`'s `setup/main-folders.json` back).
- State left behind is harmless:
  - `localStorage` `dg-changes.mode = "files"` is read as `"changes"` by the old code (`dg-changes/mods/dg-changes/main.js` l.13 on `main`).
  - dg-tabs' stored per-space panel `"changes"` is valid in the old code.
  - `files-tabs.settings` is unchanged.

## Open questions
1. **Decided:** the user chose one dg-tabs button, renamed "Explorer" with a folder icon (panel id stays `changes`, mod folder stays dg-changes). The two-button option was not taken.
2. **Decided:** the panel opens on Files by default (a remembered mode wins).
3. dg-files stays standalone with its code frozen (this plan). Should its own panel be retired later, leaving only the icons and the tab popup? **Still open.**
4. **Decided** together with questions 1-2: open on Files by default, one Explorer button. The tasks text (Design 1, T1 test, T3) was written for the old default `changes` and is superseded by the As built section.

Spec: [plan-unify-files-changes.spec.md](plan-unify-files-changes.spec.md)
