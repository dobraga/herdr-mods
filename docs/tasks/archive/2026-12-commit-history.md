# Plan: commit history and commit diffs in dg-changes

Status: IMPLEMENTED on branch feat/changes-history (commits bbfaf54..6f98c97); T1-T9 done and verified (102 bun tests, 95 node tests, herdr-app check passes for both mods); live check steps 1-7 done by the person (2026-12-01); archived.

## Scope

Repo `herdr-mods`, branch `feat/changes-history` (created off `main` before group 1). Touched: `dg-changes` (new modules + `main.js`), `dg-file-view` (commit diff source only), `NOTICE`, root `README.md`, both mods' `README.md`/`RECIPE.md`. Not touched: `dg-changes/mods/dg-changes/repos.js` (kept identical to the copy in `dg-prs`), `dg-prs`, any other mod.

### Context (evidence)

- `dg-changes/main.js` (992 lines) lists Staged/Changes per repo. `openFileTab` (`dg-changes/main.js` l.78-131) matches a live slot on `(root, path, kind, on, stage)` and otherwise retargets the space's preview slot (`Object.assign`, l.117). `activeOpenDiff` (`dg-changes/main.js` l.133) highlights the open row.
- Mods import sibling files: `dg-changes/main.js` imports `./repos.js`; `dg-file-view/main.js` imports `./diff-model.js`, `./git-guard.js` and 5 more. So new UI can live in new files, and tasks on different files can run in parallel.
- `dg-file-view` `load()` (l.1107-1196) builds the diff args inline from `slot.stage` (`staged` → `--cached`, `changes` → none, null → `HEAD`); `slotKey` (l.698) is `kind:root:path:on:stage`; a key change resets `mode` and the diff (l.2723); `initialSlot` is built from `props()` (l.452); the watch reloads on folder changes (l.840); Diff/File chips at l.2986; gap totals use `COUNT_INDEX` (`dg-file-view/mods/dg-file-view/main.js` l.49, used at l.1180); hunk staging is gated on `stage` being `changes`/`staged` (l.1157).
- Virtual lists: `v_virtual_list(id, count, sizes[], key, render)` takes per-item heights; handlers inside the renderer throw, clicks go through `on_item_click(key)` (no click count). `dg-file-view` bumps a version in the list id when sizes change (l.3297).
- Tests: `bun test dg-changes/tests dg-file-view/tests` passes today (55 tests, 5 files; bun runs the `node:test` `.mjs` files). `herdr-app check dg-changes/mods/dg-changes` prints `check passed` (plus a harmless WARN about stranded timers).
- Upstream: Apache-2.0, Copyright 2026 Stefano Ginella. Source: `stefanoginella/herdr-powertools`, `packages/git-panel/mods/git-panel/{git,lanes,hub,main}.js`. A copy is at `/tmp/claude-1000/-home-dobraga-src-herdr-mods/27a884a1-3898-4463-8ef1-588d42ca07e4/scratchpad/up/`; if it is gone, re-fetch with `gh api repos/stefanoginella/herdr-powertools/contents/<path> --jq .content | base64 -d`. T1 records the upstream commit sha (`gh api repos/stefanoginella/herdr-powertools/commits/main --jq .sha`) in the `NOTICE` paragraph. Files: `git.js` (pure parsers), `lanes.js` (pure `layout`), `main.js` (`read` stamp gating l.335-385, `history` l.453, `load` details l.477, `cell`/`path`/`pill`/`author`/`graphRow` l.823-911).

### Terms

- `herdr-app check <mod dir>`: Herdr's mod validator, run from the repo root (see `dg-changes/RECIPE.md`, section "Done when"). Pass = exit 0 and it prints `check passed`.
- herdr, mod: Herdr is the host app; a mod is a folder under the repo root (e.g. `dg-changes/mods/dg-changes/`) with a `mod.json` and JS files, installed by `./install.sh <mod>` (links it into `~/.config/herdr-app/mods`).
- gpui / `gpui-kit`: the UI toolkit mods import (`import { View, div, svg } from "gpui-kit"`); its API types are in `dg-changes/mods/dg-changes/gpui-kit.d.ts`. `v_virtual_list` and `window.paint_path` (`gpui-kit.d.ts` l.20530) are part of it.
- `exec`: `import { exec } from "herdr"`, used in `dg-changes/mods/dg-changes/main.js` as `exec("git", args, {cwd, on, timeout})`; `on` is the remote machine name or null.
- `file-view.slots`: shared map (`shared("file-view.slots")`) written by `dg-changes/main.js` `openFileTab` and read by `dg-file-view`; one entry per file tab.
- Tiers cheap/mid/strong: model tiers as defined in the plan-tasks skill.

### Design decisions

1. **UI**: the header title becomes a `Changes | History` chip pair. Mode in `localStorage` key `dg-changes.mode` (try/catch, default `changes`). Changes mode is unchanged. History mode replaces branch bar, list, footer and commit box with: repo chips (multi-repo only), then the history list.
2. **Repo**: History shows one repo: `this.historyRoot`, default `repos[0]` (the focused repo, `mergeRepoRoots` (`dg-changes/mods/dg-changes/repos.js` l.36) puts it first). With 2+ repos a wrapping row of repo-name chips picks another; the choice lives per context (reset when the context changes), not persisted.
3. **New modules** in `dg-changes/mods/dg-changes/`:
   - `git-log.js` (pure, ported `git.js`): `READ`, `logArgs`, `parseLog`, `refArgs`, `parseRefs`, `parseNumstat`, `parseNameStatus`, `ago`, `initials`, `when`, `hash`; ours: `pills(refs, {branch, head})` → `Map<sha, pill[]>` (upstream `history()` l.462-472: a head synced with its upstream hides the remote pill; current first; detached HEAD pill).
   - `lanes.js` (pure, ported `layout`, `TOP/MID/BOTTOM`); ours: `passing(row)` → `[{lane, color}]` of the lanes going on below a row (lines ending at `BOTTOM`, deduped), to draw straight lines through expanded detail items.
   - `slots.js` (pure): `sameTarget(slot, target)` compares `root, path, kind, on??null, stage??null, commit?.sha??null`; `retarget(target)` returns the fields a reused preview slot gets, always including `commit: target.commit ?? null` (so a commit tab reused for a staged file loses its commit). Both are extracted from `openFileTab` (l.78-131), whose inline matching is removed, not duplicated.
   - `history.js` (no herdr/gpui imports, `exec` injected, node-testable): state, git reads, item list (contract below).
   - `history-view.js` (gpui): draws the item list. Does not import herdr's `window`, so the global `window.paint_path` is reachable [UNVERIFIED: live step 1]. Fallback if `window.paint_path` is not reachable from `history-view.js`: draw each lane segment as an absolutely positioned 1px div (vertical and horizontal; a diagonal is two segments). Live step 1 decides which is used.
4. **`history.js` contract**:
   - Constants: `PAGE = 500`, `MOST = 5000`, `ROW = 26`, `FILE_ROW = 24`, `MSG_LINE = 17`, `MSG_MAX = 8`, `FILES = 300`, `DETAILS = 60`, `WORK = "work"`.
   - `newHistory()` → `{root, on, stamp, limit: PAGE, more, commits, rows, width, pills, index, details: Map, empty, open: null, dirty: 0, version}`.
   - `sync(h, exec, {root, on, head, branch, dirty})` → `true` when the items changed. Root/on change resets `h`. Runs `for-each-ref` (`refArgs`, `READ` flags); `stamp = hash(refs):head:branch:limit`. Only when the stamp changed: `git log` (`logArgs(limit, Boolean(head))`), `parseLog`, `pills`, `more = commits.length >= limit && limit < MOST`. A `dirty` change alone rebuilds the layout with no git call. With `dirty > 0` and a HEAD, the layout input gets `{sha: WORK, parents: [head], loose: true}` on top. `version++` on every rebuild.
   - `loadMore(h)` → `limit = min(MOST, limit + PAGE)`, clears `stamp`; false when nothing more.
   - `detail(h, exec, sha)` → cached (≤ `DETAILS`, oldest dropped) `{loading, body, files: [{path, mark, add, del, binary}], from, error}`. `from` = first parent, else the empty tree from `hash-object -t tree /dev/null` (once per state). Reads `show -s --format=%B`, `diff --name-status -z --no-renames from sha`, `diff --numstat -z --no-renames from sha`.
   - `items(h)` → `{keys, sizes, list}` (same length). Entries `{key, kind, size, ...}`: `work` (key `work`, size `ROW`), `commit` (key = sha, `i` = commit index), then for `h.open`: `msg` (key `m:<sha>`, size `10 + MSG_LINE * (min(lines, MSG_MAX) + 1)`; also the loading/error state), `file` (key `f:<sha>:<n>`, `FILE_ROW`), `more-files` (key `x:<sha>`, when > `FILES`); last `more` (key `more`, `ROW`) when `h.more`. Detail entries carry `through = passing(rows[i])`.

#### Interfaces

All new modules are ES modules in `dg-changes/mods/dg-changes/` (`diff-args.js` in `dg-file-view/mods/dg-file-view/`). Ported ones copy the upstream signatures (`git.js`, `lanes.js` in the scratchpad copy above).

- `git-log.js`: `READ: string[]` (git `-c` flags for read-only calls); `logArgs(limit, head = true) -> string[]`; `parseLog(text) -> [{sha, parents: [sha], author, time (seconds), subject}]`, newest first; `refArgs: string[]`; `parseRefs(text, remoteNames = []) -> {heads: [{name, sha, upstream, ahead, behind, gone, time, remote, remoteBranch, checkedOut, subject}], remotes: [{name, remote, branch, sha, subject, time}], tags: [{name, sha, time}]}`; `parseNumstat(text) -> {[path]: {add, del, binary}}`; `parseNameStatus(text) -> [{path, mark}]`; `ago(seconds, now?) -> string`; `initials(name) -> string`; `when(seconds) -> string`; `hash(text) -> string`; ours: `pills(refs, {branch, head}) -> Map<sha, [{kind: "branch"|"remote"|"tag"|"detached", name, current?}]>`.
- `lanes.js`: `TOP = 0, MID = 1, BOTTOM = 2`; `layout(commits: [{sha, parents, loose?}]) -> {rows: [{lane, color, lines: [fromLane, fromY, toLane, toY, color, loose]}], width}` (`width` = number of lane columns); ours: `passing(row) -> [{lane, color}]`.
- `slots.js`: `sameTarget(slot, target) -> boolean`; `retarget(target) -> object` (fields to assign to a reused slot).
- `history.js`: receives `exec` as `git(args) -> Promise<{code, stdout, stderr}>`, already bound to `{cwd: root, on}` (`main.js` wraps `exec("git", args, {cwd, on, timeout})`); it never imports herdr. `newHistory()` fields: `root: string`, `on: string|null`, `stamp: string`, `limit: number`, `more: boolean`, `commits: [parseLog entry]`, `rows` (the `layout` rows), `width: number` (lane columns), `pills: Map<sha, pill[]>`, `index: Map<sha, row position>`, `details: Map<sha, detail>`, `empty: boolean`, `open: sha|null`, `dirty: number`, `version: number`. `sync(h, git, {root, on, head, branch, dirty}) -> Promise<boolean>`; `loadMore(h) -> boolean`; `detail(h, git, sha) -> Promise<detail>`; `items(h) -> {keys: string[], sizes: number[], list: item[]}`. Constants as listed above.
- `diff-args.js`: `diffArgs(slot, rel, {whole, hasHead}) -> string[]`; `countSpec(slot, rel) -> string|null`; `slotKey(slot, ...) -> string` (decision 10).
5. **Rows** (`history-view.js`, adapted from upstream `cell`/`path`/`pill`/`author`/`graphRow`): lane cell `PAD = 9`, `LANE = 12`, at most `LANES = 6` columns (wider lanes drawn on the last one, as upstream does with 9), paths cached in a module `Map` (cleared past 4000); HEAD a ring, merge/WORK hollow, others dots. Then up to 2 pills (`max_w("45%")`, `+N`), subject (`flex_1`, truncate; merges `muted`), author initials circle, `ago`. Each row is pinned to the list viewport width (`VirtualListScrollHandle.viewport_size().width`) so subjects truncate in a narrow panel [ACK: live step 5]. `msg` shows the message lines (each truncated, at most `MSG_MAX`, then `…`) and `author · when · short sha`. `file` rows look like Changes rows (status letter colour, dir dim + name, `+N/−N`), highlighted when that commit file is the active tab. The WORK row reads `Uncommitted changes (N)`, N = number of distinct paths across the repo's staged and changes lists already held in `main.js` repo state (a path in both counts once), passed to `sync` as `dirty` (the count N itself; `dirty > 0` adds the WORK row). Short sha = 7 characters. Repo chips reuse the multi-repo block header chip style, sit in the History header, and a click sets `historyRoot`. If `historyRoot` is no longer in `repos`, fall back to the focused repo (else the first) and reset the history state.
6. **Clicks** (`on_item_click`, routed in `main.js`): `commit` toggles `h.open` and starts `detail`; `work` switches to Changes mode; `file` opens the commit diff (preview); the same file key clicked again within 400 ms pins it; the last-click state is a module-level `{key, at}` in `dg-changes/main.js`, not reset by an `h.version` bump [ACK: live step 2]; `more` calls `loadMore` then refreshes. A key from an older `version` is ignored. The list id is `changes-history-<version>`, as in `dg-file-view` [UNVERIFIED: scroll offset survives an id bump, live step 2; fallback `scroll_to_item(commit index)`, used when the scroll offset is lost after an id bump (live step 2)].
7. **Refresh gating**: History never has its own timer or watch. After each Changes refresh completes (`refresh(cx, force)`, `dg-changes/main.js` l.299, which sets the 10 s `pollAt` at l.317 and l.323; watch-dirty, 10 s poll, after an op, on refocus), and only while mode is `history` and the window is active, `main.js` calls `sync` for `historyRoot` with `head` (`loadRepo` now keeps `rev-parse --verify HEAD` stdout), `branch` and `dirty`. So idle cost is one `for-each-ref` per refresh; the log only re-runs when refs/HEAD/limit moved. Switching to History or picking another repo calls `sync` at once. A commit made in a terminal touches `.git`, which the root watch sees [ACK: live step 4]; a linked worktree's refs live outside the root, so it catches up on the 10 s poll.
8. **Remote (`on`)**: every read passes `on`; no watch, so the existing 10 s poll drives `sync`. `hash-object` runs on the remote too.
9. **Commit diff tab**: dg-changes opens `openFileTab({kind: "diff", stage: "commit", commit: {sha, from, title}, name: "<file> @ <short sha>", ...})`. `openFileTab` uses `sameTarget`/`retarget`, so staged/changes matching is unchanged (unit-tested). `activeOpenDiff` also returns `sha`; a commit tab never highlights a Changes row (`"commit"` is neither section).
10. **`dg-file-view` commit source**: new pure `diff-args.js`: `diffArgs(slot, rel, {whole, hasHead})` returns today's arrays byte-for-byte for `staged`/`changes`/null and, for `stage === "commit"`, `["--literal-pathspecs", "diff", "--full-index", "--src-prefix=a/", "--dst-prefix=b/", "--no-renames", ...whole, "--no-ext-diff", "--no-textconv", "--no-color", commit.from, commit.sha, "--", rel]`; `countSpec(slot, rel)` → `":rel"` (staged), `"<sha>:rel"` (commit), null (worktree, keeps `awk`); T4's tests assert the staged and worktree specs are unchanged. In `main.js`: `initialSlot` copies `p.commit`; `slotKey` composition moves into `diff-args.js` (pure helper, with a test that staged, changes and HEAD keys are unchanged) and appends `commit?.sha`, as does the diff `key`; main.js behaviour (slotKey, load skip, header, chips, watch gating) is validated by build/tests only, NOT tested live; see live steps 3-5; for commit slots `load()` skips the status/`fresh` probe, uses `diffArgs`, counts lines with `COUNT_BLOB` (`git cat-file blob "$1" | awk 'END {print NR}'`); `COUNT_INDEX` and the worktree `awk` path stay exactly as they are, and `COUNT_BLOB` is added and used only when `slot.stage === "commit"`, and the empty message reads "No changes to this file in this commit"; the watch does not reload commit slots (immutable); Diff/File chips are hidden for commit slots; the header shows `short sha · title` (dim). Hunk staging stays off through the existing gate (`dg-file-view/mods/dg-file-view/main.js` l.1157, `slot.stage === "changes" || "staged"`). Gap expansion and `w` work unchanged (old blob from the `--full-index` header).
11. **Licence**: `git-log.js`, `lanes.js`, `history.js`, `history-view.js` start with `Adapted from herdr-powertools (github.com/stefanoginella/herdr-powertools, packages/git-panel, Apache-2.0, Copyright 2026 Stefano Ginella); changed: …`. `NOTICE`, root `README.md` and `dg-changes/README.md` name them.

## Alternatives considered

- **A separate History mod/panel**: rejected; the user chose one panel, and a second mod would repeat repo discovery, the scan cache and the refresh loop, and need a layout change.
- **Vendor upstream git-panel whole**: rejected; it brings branch ops, stashes, GitHub and the message writer (non-goals) and diffs in a `git-diff` split pane, not `dg-file-view` tabs.
- **Upstream's lower split detail pane**: rejected; the user chose inline expand, and the narrow sidebar has no height for a splitter.
- **New slot `kind: "commit"`**: rejected; `effectiveMode()` returns `slot.kind`, so every `mode === "diff"` path (`effectiveMode()` is at `dg-file-view/mods/dg-file-view/main.js` l.859) (layout, gaps, keys, chips) would need a second branch. `stage: "commit"` reuses the whole diff path.
- **`gpui-kit` `list` (measured heights) so messages wrap**: rejected; it has no scroll handle to read the viewport width (needed to pin row width), and per-item sizes with `v_virtual_list` is the pattern already proven in `dg-file-view`.
- **`git log --graph` text**: rejected; ASCII art in a proportional 12 px font is unreadable and has no lane colours; `layout()` is 50 pure lines.
- **Re-read the log on every refresh**: rejected; agents touch files constantly, and `git log -n500` per watch event costs far more than one `for-each-ref`.
- **Hard-coded empty tree `4b825dc…`**: rejected; wrong in SHA-256 repos. `hash-object -t tree /dev/null` once per repo.
- **Auto-load the next page at scroll end (upstream `nearEnd`)**: rejected; it needs a pixel heuristic on content size; a `Load more` item is one click and no heuristic.

## Non-goals

Refs and stash views, GitHub CI marks, branch/commit context menus and ops (checkout, reset, cherry-pick, tag), the message writer, rename detection, commit search or filter, per-file history, one merged graph across repos, branch bar or commit box in History mode, persisting the History repo choice.

## Risks

- **Slot regressions**: a reused preview slot that kept `commit` would show a commit diff for a staged file. `retarget` always sets `commit` and is unit-tested; `sameTarget` tests pin staged/changes behaviour.
- **sizes vs count**: `items()` returns keys and sizes from one build (tested equal length) and the list id carries `version`.
- **Renderer rules**: no handlers or state inside the list renderer; everything routes through keys. Duplicate keys throw: keys are shas, prefixed detail keys, `work`, `more` (tested unique).
- **Big repos**: `PAGE = 500` bounds the first read; `MOST = 5000` bounds memory; details cache 60.
- **Truncated limit**: a branch whose parents fall past the page ends at the bottom edge (tested in `lanes`).
- **UI is validated by build/tests only, NOT tested live**; see Live check steps.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Port `git-log.js` (decision 3) + `pills` + tests | low | mid | Create `dg-changes/mods/dg-changes/git-log.js`; Create `dg-changes/tests/git-log.test.mjs` | – | 1 | `bun test dg-changes/tests/git-log.test.mjs` reports 0 fail |
| T2 Port `lanes.js` `layout` + `passing` + tests | low | mid | Create `dg-changes/mods/dg-changes/lanes.js`; Create `dg-changes/tests/lanes.test.mjs` | – | 1 | `bun test dg-changes/tests/lanes.test.mjs` reports 0 fail |
| T3 `slots.js` `sameTarget`/`retarget` + tests | low | cheap | Create `dg-changes/mods/dg-changes/slots.js`; Create `dg-changes/tests/slots.test.mjs` | – | 1 | `bun test dg-changes/tests/slots.test.mjs` reports 0 fail |
| T4 `dg-file-view` commit source (decision 10) | med | mid | Create `dg-file-view/mods/dg-file-view/diff-args.js`; Create `dg-file-view/tests/diff-args.test.mjs`; Modify `dg-file-view/mods/dg-file-view/main.js` | – | 1 | `bun test dg-file-view/tests && herdr-app check dg-file-view/mods/dg-file-view` reports 0 fail and `check passed` |
| T5 `history.js` (decision 4, 7, 8) + tests on a temp repo with a real-git `exec` | high | mid | Create `dg-changes/mods/dg-changes/history.js`; Create `dg-changes/tests/history.test.mjs` | T1, T2 | 2 | `bun test dg-changes/tests/history.test.mjs` reports 0 fail |
| T6 `history-view.js` rows, lane cell, pills, detail items (decision 5) | med | mid | Create `dg-changes/mods/dg-changes/history-view.js` | T1, T2 | 2 | `node --check dg-changes/mods/dg-changes/history-view.js` exits 0 |
| T7 Wire `main.js`: mode chips + localStorage, repo chips, `head` in `loadRepo`, `sync` after refresh, item click routing, `openFileTab` via `slots.js` with `commit` (`sameTarget`/`retarget` extracted from `openFileTab` l.78-131, its inline matching removed, not duplicated), `activeOpenDiff` sha | high | strong | Modify `dg-changes/mods/dg-changes/main.js` | T3, T4, T5, T6 | 3 | `herdr-app check dg-changes/mods/dg-changes && bun test dg-changes/tests` reports `check passed` and 0 fail |
| T8 Docs: NOTICE paragraph (git-panel files), root README credit line, `dg-changes` README Usage + RECIPE (modules, History behaviour, Done when), `dg-file-view` README Diff bullet + RECIPE (commit diff, `diff-args.js`) | low | cheap | Modify `NOTICE`; Modify `README.md`; Modify `dg-changes/README.md`; Modify `dg-changes/RECIPE.md`; Modify `dg-file-view/README.md`; Modify `dg-file-view/RECIPE.md` | T7 | 4 | `grep -L "git-panel" NOTICE README.md dg-changes/README.md dg-changes/RECIPE.md; grep -L "commit diff" dg-file-view/README.md dg-file-view/RECIPE.md` prints nothing; the text must contain the literal strings `git-panel` (NOTICE, README.md, dg-changes README.md and RECIPE.md) and `commit diff` (dg-file-view README.md and RECIPE.md) |
| T9 Verify: run every task's check and every Verification command, report pass/fail with output per line, report failures to the orchestrating session, which routes them to the task whose group last ran (read-only) | low | cheap | – | T1-T8 | 5 | every line below passes |

Diff review (fresh `mid` reviewer, as in plan-tasks section 4) is run by the orchestrating session after T4, T5 and T7 (high effort or 2+ production files); a Blocker or Major blocks the next group. The orchestrating session creates branch `feat/changes-history` off `main` before T1.

## Tests

- **T1**: happy: `parseLog`/`parseRefs`/`parseNameStatus`/`parseNumstat` on real `git` output of a temp repo (2 branches, a tag, a merge, a subject with tabs/unicode); `pills` puts the current head first and hides a remote synced with its head. Edge: empty log text → `[]`; detached HEAD gets a `HEAD` pill; `initials("dependabot[bot]") === "DE"`; `ago(0) === ""`.
- **T2**: happy: linear history is one lane; a merge opens a second lane and closes it at the shared parent. Edge: octopus merge (3 parents); a parent missing from the page leaves a line ending at `BOTTOM`; `loose` WORK row on top gives dashed (`loose = 1`) lines down to HEAD; `passing` dedupes and excludes ended lanes.
- **T3**: happy: same root/path/kind/on/stage and no commit match (today's behaviour); staged vs changes do not match. Edge: two commit targets with different `sha` do not match; `on` undefined equals null; `retarget` of a non-commit target sets `commit: null`.
- **T4**: happy: `diffArgs` for `staged`, `changes`, null (with and without HEAD) equals today's inline arrays exactly; a commit slot's args run in a temp repo give the commit's hunk for that file. Edge: root commit with `from` = empty tree shows the file as all added; a file not changed in that commit gives empty output; `whole` adds `-U100000`; `countSpec` for staged, commit, worktree.
- **T5**: happy: `sync` on a temp repo reads commits, pills and layout; a second `sync` with nothing moved does not run `log` (count `exec` calls); a new commit changes the stamp and re-reads. Edge: `dirty` flip rebuilds with the WORK row and no `log` call; repo with no commits (`head` null) gives no WORK row and no error; `loadMore` stops at `MOST` and when fewer than `limit` came back; `detail` of the root commit uses the empty tree; cache drops the oldest past 60; `items()` keys unique and `keys.length === sizes.length`, with `open` and `more`; root change resets state.
- **T6**: n/a: imports `gpui-kit`, not runnable under node; checked by `node --check`, T7's `herdr-app check` and live steps 1-3, 5.
- **T7**: runs the existing suite (`bun test dg-changes/tests`, includes `repos.js` identity) and `herdr-app check`; the new logic it calls is tested in T3/T5; UI routing is covered by live steps.
- **T8**: n/a: docs; checked by its grep.

## Verification

All from the repo root.

| command | expected | owner on failure |
|---|---|---|
| `bun test dg-changes/tests dg-file-view/tests` | 0 fail | T1-T5 by file, else T7 |
| `node --test dg-changes/tests/*.test.mjs dg-file-view/tests/*.test.mjs` | all pass | T1-T5 by file |
| `herdr-app check dg-changes/mods/dg-changes` | `check passed` | T7 (T6 if the error names `history-view.js`) |
| `herdr-app check dg-file-view/mods/dg-file-view` | `check passed` | T4 |
| `git diff --stat main -- dg-changes/mods/dg-changes/repos.js dg-prs` | prints nothing | T7 |
| `grep -L "herdr-powertools" NOTICE README.md dg-changes/README.md dg-changes/mods/dg-changes/git-log.js dg-changes/mods/dg-changes/lanes.js dg-changes/mods/dg-changes/history.js dg-changes/mods/dg-changes/history-view.js` | prints nothing | T8 (docs), T1/T2/T5/T6 (headers) |
| `grep -L "git-panel" NOTICE README.md dg-changes/README.md dg-changes/RECIPE.md; grep -L "commit diff" dg-file-view/README.md dg-file-view/RECIPE.md` (same file list as T8) | prints nothing | T8 |
| `git status --porcelain \| awk '{print $2}'` compared against an explicit allowlist of every path in the Task Table owns plus `docs/tasks/plan-commit-history.md` | no extra lines | T9 reports the path to the orchestrating session, which routes it to the task whose group last ran |

Python tests (`open-with`) are not run: no Python file changes.

**Validated by build/tests only, NOT tested live.** Live check steps for the person (after `herdr-app` reload, both mods installed). Setup: install with `./install.sh dg-changes` and `./install.sh dg-file-view` from the repo root (links them into `~/.config/herdr-app/mods`; see `README.md` Install and `dg-changes/README.md` Install), then restart or reload `herdr-app`. To watch git calls run `GIT_TRACE=1` in the terminal that launched the app, or `ps -eo args | grep 'git .*log'` during the action.
1. In a repo with merges and tags, click `History`: lanes with colours and curves, HEAD ring, merge hollow, pills (current branch filled), initials, `ago`. Reload Herdr: History is still selected.
2. Scroll down, click a commit: message and files expand under it, the lanes go on through the expansion, the scroll position stays. Click a file: a preview tab `file @ abc1234` shows that commit's diff, with no Stage hunk buttons and no Diff/File chips; click another file: same tab retargets; double-click: pinned tab. Expand gaps and press `w`: both work.
3. Edit a file: `Uncommitted changes (1)` appears on top, dashed to HEAD; click it: Changes mode. In Changes, open the same file's unstaged and staged diffs: they open as before and the earlier commit preview tab is reused without the commit.
4. Commit in a terminal: History shows the new commit within a few seconds without a click. Leave the window idle: no repeated `git log` (check with `GIT_TRACE` or `ps` if in doubt).
5. Narrow the panel to ~240 px: subjects truncate, lanes stay at most 6 wide, nothing overflows. Open the first commit of a repo: files show as all added.
6. In a folder with several repos: repo chips switch the History repo. On a remote space (`on`): History loads and updates within ~10 s of a commit there.
7. Scroll to the end of a repo with > 500 commits: `Load more` adds the next 500.

## Todo

- [x] Create branch `feat/changes-history` off `main`
- [x] T1 git-log.js + tests
- [x] T2 lanes.js + tests
- [x] T3 slots.js + tests
- [x] T4 dg-file-view commit source
- [x] T5 history.js + tests
- [x] T6 history-view.js
- [x] T7 main.js wiring
- [x] T8 NOTICE + READMEs + RECIPEs
- [x] T9 verify (all Verification commands pass)
- [x] Live check steps 1-7 done by the person (tested live by the person, 2026-12-01)

After the live steps pass, this file moves to `docs/tasks/archive/2026-12-plan-commit-history.md` in the same PR.

## As built (deviations)

- (a) `history.js` adds an exported `resolve(h, key)`, extra state (`tree`, `head`, `branch`, `logged`, `gen`) and `items().width`; `detail()` checks the git exit code (error + retry). Commit items carry `open`; msg/file/more-files items carry `color` (the commit's lane colour).
- (b) `history-view.js` exports one entry `historyBody({h, t, scroll, activeKey, onClick})`, discards `cx` from `on_item_click`, and has the 1px-div fallback when `window.paint_path` is unavailable.
- (c) `dg-changes/main.js` keeps init's AsyncContext (`this.acx`) for notify/spawn in click handlers [UNVERIFIED: live step 2; fix is `(key, cx) => onClick?.(key, cx)` in `history-view.js`]. Opening a commit does not bump `h.version` (if live step 2 shows layout glitches, bump it on open/detail).
- (d) `slots.js` `retarget()` does not set `preview`/`updatedAt`; `main.js` adds them.
- (e) Follow-up requested by the person after seeing it: the open commit row gets the selected background and bold subject, and its message/file rows are grouped with a raised background and a 2px lane-colour bar (option 1 of 3; options 2 "dim the others" and 3 "sticky header" not built).
- (f) Diff reviews of T4, T5, T7 had no Blockers; T5's two Majors (detail exit codes, gen-race tests) were fixed.

## Rollback

Everything lives on `feat/changes-history`; before merge, drop the branch. After merge, `git revert -m 1 <merge sha>` restores both mods together. Revert them together: a reverted `dg-file-view` with the new `dg-changes` would show a commit slot as `git diff HEAD`. Leftovers are harmless: the `dg-changes.mode` localStorage key is ignored, and stale `commit` fields in `file-view.slots` are pruned with their tabs. No data or index is written by History.

## Open questions

- M10: `passing(row)` and the `through` field only draw lane lines across expanded detail rows; the goal does not need them. Keep the visual continuity (extra export and draw path), or drop `passing`/`through` and leave the expanded rows without lane lines? Decision (2026-12-01): kept as built (the plan was approved with them); revisit after the live check.
- M11: the details cache (60), the path `Map` cleared past 4000, `MOST = 5000` and `loadMore` have no measured need. Keep the upstream-like behaviour for safety on large repos, or start with `PAGE` paging and the per-commit read only, and add the caches and the cap if a real repo needs them? Decision (2026-12-01): kept as built (the plan was approved with them); revisit after the live check.
