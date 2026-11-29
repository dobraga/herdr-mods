# Plan: the five best Orca ideas, in Herdr mods

Repo `herdr-mods`, branch `feat/orca-top5` (off `main`; see Q1). Scope:
- New: `dg-review-notes`, `dg-jump`, `dg-checkpoint` (a convention with an agent skill, not a mod).
- Changed: `dg-file-view`, `dg-inbox`, `dg-prs`, `dg-agents`, `dg-spaces`, `dg-tabs`, `setup/keys.json` (and its generated copy `dg-workbench-layout/keys.json`), the root `README.md` and `NOTICE`.
- Not touched: `dg-changes`, `dg-status-bar`, `dg-files`, `dg-file-picker`, `dg-settings`, `dg-tasks`, `tools/`, `install.sh`.

## Context

We compared Orca (`stablyai/orca`, MIT, Copyright 2026 Lovecast Inc., commit `960f98d4`) with our mods. Five ideas are worth taking, in priority order.

| # | Orca | Ours today |
|---|---|---|
| 1 | Annotate AI Diff: `+` in the gutter, `c` on a line, Shift for a range; notes batched and sent to the worktree's agent; `sentAt`, which an edit clears; Resolve (`src/shared/file-review/diff-comment-*.ts`, `diff-comments-format.ts`) | `dg-file-view` diff has no notes. Review feedback is typed into the agent by hand. |
| 2 | Worktree checkpoints: the agent writes a status and a one-line comment (`orca worktree set --comment … --workspace-status`), shown on the card | `dg-spaces` and `dg-agents` show only the status from the agent's own report |
| 3 | Needs-you board: approvals first and never folded, a cap of 5 and "Show N more" (only when ≥ 2 would hide, never the focused row: `src/shared/bots/needs-you-fold.ts`), a "Recommended" tag, a "Type your answer" pill, a reply preview | `dg-inbox` lists everything; `★` marks a recommended option; every card always shows a text box (pool of 8); DONE rows show the terminal title |
| 4 | Send PR context, failing checks and comments straight to the agent | `dg-prs` "Agent ▾" copies the prompt to the clipboard (chat) or starts a new TUI tab |
| 5 | Jump palette (Cmd-J): 6 recent sessions by attention with digit keys, frozen order; search across worktrees, tabs and PRs (`#123`) | `dg-file-picker` (Ctrl+P) finds files only; Herdr's own `picker` (Ctrl+Shift+K) goes to tabs |

Conventions this plan relies on, all already in the repo:
- **No imports across mods.** A module two mods share is kept as identical copies, and a test asserts they are identical. Example: `dg-changes/tests/test_herdr_repos.test.js` ("mods keep identical copies of repos.js").
- **Pure modules carry the logic** and are tested with `node:test`, so they run under both `node --test` and `bun test`. `main.js` only wires and renders.
- **gpui and runtime limits:**
  - A `v_virtual_list` renderer cannot hold `on_click`; clicks go through `on_item_click(key, cx)`, which carries no modifiers.
  - `InputState.new` works only in `init`.
  - There is no `setTimeout`, so waits use `cx.timer.after`.
  - A click's `cx` dies at the first `await`, so the work runs in `cx.spawn`.
  - `writeTextFile(path, text, expected)` refuses a stale write.
- **`hc`:**
  - `hc send <t> <text>` pastes the text and presses Enter. It refuses a blocked agent unless `--force`, and it waits for a person's unfinished draft.
  - `hc label <t> k=v` sets terminal labels, which `terminals()[i].labels` shows live.
  - An agent's own terminal is `$HC_TERMINAL_ID`.
  - The labels `herdr.space` and `herdr.tab` are already on every terminal.

## Goal

1. Review an agent's diff in `dg-file-view` with line notes, then send the batch to that space's agent in one action, in Orca's format.
2. Agents leave a one-line checkpoint that `dg-spaces`, `dg-agents` and `dg-inbox` show as a dimmed line.
3. `dg-inbox` folds a long Needs-you list the way Orca does and answers with less noise.
4. `dg-prs` sends PR context, failing CI logs and unresolved comments straight into the space's agent.
5. `dg-jump` jumps to the agent, space or PR that needs you, by keyboard, ranked by a single attention module shared with `dg-agents` and `dg-tabs`.

## Non-goals (not copied from Orca)

- Cloud or remote triggers, Orca Bots (Slack, Linear, Gmail and webhook triggers), "Look around" and its server-side "Up next" suggestions.
- Mobile apps, phone push, paired servers, per-machine notification routing.
- Design mode, browser and simulator tabs, the plugin and skill marketplace, the computer-use tool.
- Markdown-source notes (Orca's `source: "markdown"`, `Excerpt:`), notes on the old (deleted) side (Orca v1 is `side: "modified"` only too), and syncing notes between devices (`mergeDiffCommentMutation`).
- Jump-palette extras: host/project filter chips, "Create worktree" row, Shift+Enter split, GitLab `!123`.
- New preview screenshots (`preview.png`) for the new mods. They need the demo window (`tools/demo/shoot.sh`) and are left as a user follow-up.

## Design

### 1. dg-review-notes (new mod) + the dg-file-view margin

**Store.** One file per space, at `~/.config/herdr-app/data/review-notes/<space-key>.json`.
- `<space-key>` is the space id with `/` replaced by `__`, since a remote id is `machine/sp…`.
- The file holds `{ "version": 1, "notes": [Note] }`.
- A Note is a subset of Orca's `DiffComment`:

```
{ id, spaceId, root, filePath, stage, startLine?, lineNumber, lineText, body,
  createdAt, updatedAt?, sentAt?, resolvedAt?, side: "modified" }
```

- `filePath` is relative to the space folder, or absolute when the file lies outside it. `root` is the git root, which lets the diff find its notes again.
- `lineNumber` and `startLine` are new-side line numbers, and the range is inclusive. `lineText` is the text of the anchored line when the note was made, which detects a stale note.

**`notes.js`** is pure and kept in two identical copies: `dg-review-notes/mods/dg-review-notes/notes.js` and `dg-file-view/mods/dg-file-view/notes.js`. It exports:
- `parseNotes(text)` and `serializeNotes(doc)`, tolerant of a missing or broken file.
- `spaceKey(id)`.
- `applyOp(notes, op, now)`, where `op` is one of:
  - `add {note}`
  - `edit {id, body}`: sets `updatedAt` and **clears `sentAt`**
  - `resolve {id}` / `reopen {id}`
  - `delete {id}`
  - `markSent {snapshots}`: sets `sentAt` only on notes whose `id`, `body`, `lineNumber`, `startLine` and `updatedAt` still equal the snapshot, as Orca's `matchesDeliveredDiffComment` does. An edit made during a send therefore stays unsent.
- `formatNote(n)` and `formatNotes(list)`, mirroring Orca's `formatDiffComment` exactly:
  - `File: <filePath>`
  - then `Line: N`, or `Lines: A-B` when `startLine` differs
  - then `User comment: "<body>"`, with `\` → `\\`, `"` → `\"`, CR → `\r`, LF → `\n`
  - notes are joined by a blank line.
- `batchPrompt(list)`: a one-line preamble (`Review notes on your changes (N). Please address each:`), a blank line, then `formatNotes`. See Q4.
- `sendable(notes)`: unresolved notes without `sentAt`. `resendable(notes)`: all unresolved notes.
- `notesForDiff(notes, {root, filePath})`.
- `interleaveNotes(rows, notes)`: inserts `{kind: "note", note, text}` rows after the row whose new-side line (`next`, or `right.n` in split) equals `lineNumber`.
  - A note whose line is not in the diff goes into one `{kind: "note-orphans", notes, text}` row at the top.
  - A note row whose anchored line text now differs from `lineText` gets `outdated: true`.
  - Rows without `left`/`right` are already drawn full width by `layoutSplit`, so `diff-layout.js` needs no change.

**Writes.** Both mods write through one helper in `notes.js`: `mutate(read, write, op)`.
- It reads the file, applies the op, and writes with `expected =` the text it read.
- On a stale write it retries once, applying the same op to the fresh read.
- Both mods `watchFolder` the `review-notes` dir and re-read when it changes.

**dg-file-view (diff mode only):**
- **Cursor.** A click on a `+` or ` ` line row (through the existing `onDiffItem`) sets the note cursor to that row and opens the composer for it. A click on a `-` row shows the notice "Notes go on new lines". See Q3.
- **Range.** Shift+click extends the range from the cursor; the range must stay inside the cursor's hunk. `on_item_click` has no modifiers, so Shift is read from the diff container's `on_mouse_down` event (`e.modifiers.shift`) and kept in `this.shiftDown`. That needs a spike, and keys are the fallback.
- **Keys.** `c` opens the composer on the cursor line. Shift+Up / Shift+Down extend the range, and Up / Down move the cursor. These keys act only in diff mode, without Ctrl, Alt or Cmd, and never while an input has focus.
- **Gutter.** Each line row shows a dim `+` in its gutter on hover and on the cursor row; the selected range gets the `selected` tint.
- **Composer.** One `InputState` is made in `init`. The composer is a strip pinned to the bottom of the diff, like `diffNotice`.
  - It shows `Line 42` or `Lines 40-45`, the input, and `Save` / `Cancel`. Enter saves, Esc cancels. Notes are single-line in v1, and the format escapes newlines anyway.
  - A click on a note row opens the composer to edit it, with `Delete` added.
- **Note rows** are drawn full width:
  - a raised background, `💬` (or `▍` if the font lacks it), the body, and a dim tail: `sent 5m`, `resolved`, `outdated`
  - resolved notes are drawn at 50 % opacity.
- **Header chip.** `Notes N` opens the dg-review-notes popup with `openOverlay({ mod: "dg-review-notes", props: { spaceId } })`.
- **Rebuild.** `buildDiffRows` calls `interleaveNotes` after `prepareDiffRows`. A change to the notes rebuilds the rows, which bumps `diffVersion` as today.
- **Gating.** Notes are offered only when the slot has a `spaceId` and the diff is not `diffMessage`. They work in whole-file mode (`W`) too, where line numbers are the file's own.

**dg-review-notes:**
- `mod.json` declares a popup overlay, as `dg-file-picker` does: `{place: "none", title: "Review notes", overlay: {kind: "popup", at: "top", offset: 40, width: 640, height: 0.7}}`.
- `main.js`:
  - The space is `props().spaceId`, or else the active space. The popup lists that space's notes grouped by file, unresolved first.
  - Each note shows `Lines A-B`, the body, and `sent 5m` / `resolved` / `outdated`.
  - Each note has the actions `Open` (opens the file's diff through the existing `file-view.slots` contract: same slot shape as `dg-changes` writes), `Edit` (inline input, one `InputState` made in `init`), `Resolve` / `Reopen`, and `Delete`.
  - **Send button.** It reads `Send N notes to <agent>`, where N = `sendable().length`. When N = 0 and some are unresolved, it reads `Resend M`. `<agent>` is the space's agent in `agents()` (`a.space === spaceId`):
    - one agent: send to it directly
    - several: a small menu, focused agent first
    - none: `Start Claude with these notes`, which runs `run("tab.new", {space, argv: ["claude"], task: prompt})` as `dg-prs` does.
  - **Sending.** The send runs `hc(["send", address, batchPrompt(list)])` in `cx.spawn`, with the status `Sending…`.
    - A blocked agent is refused with the message "<agent> is waiting on a dialog; answer it first", and `--force` is never used.
    - On exit code 0 the popup applies `markSent` with the snapshots taken before the send.
    - On failure it shows stderr and marks nothing.
  - Esc closes the popup.

### 2. dg-checkpoint (convention + readers)

**Writing.** The agent runs:

```
hc label "$HC_TERMINAL_ID" checkpoint.status=in-progress "checkpoint.note=reproduced auth failure; testing fix" checkpoint.at=$(date +%s)
```

- Statuses mirror Orca: `todo`, `in-progress`, `in-review`, `completed`, plus `blocked`. Any other word is shown as is.
- `checkpoint.note` is one line; readers cut it at 140 characters.
- `checkpoint.status=` (empty) clears it.

**Skill.** `dg-checkpoint/skill/SKILL.md` (new) is Orca's "Worktree checkpoints" page rewritten for `hc label`:
- when to checkpoint: a slice finished, a hypothesis settled, a blocker hit, a phase change
- the format: the first line is the action plus the next step
- read before writing: `hc get "$HC_TERMINAL_ID" --json | jq .labels`
- not on every tool call.

`dg-checkpoint/README.md` tells the user to link it with `ln -s ~/src/herdr-mods/dg-checkpoint/skill ~/.claude/skills/herdr-checkpoint`, or to paste it into AGENTS.md for Codex or Pi. `install.sh` is not changed (Q6).

**`checkpoint.js`** is pure and kept in three identical copies, in `dg-spaces`, `dg-agents` and `dg-inbox`. It exports:
- `readCheckpoint(labels, now)` → `{status, note, at, age}` or null
- `spaceCheckpoint(terminals, spaceId, now)`: the newest checkpoint among live terminals whose `labels["herdr.space"]` matches. For a remote space the label has no machine prefix, so the address prefix is compared too.
- `checkpointLine(cp, now)` → `in-progress · reproduced auth failure · 12m`
- `STALE_MS` = 24 h. An older checkpoint is still shown, at 50 % opacity (Q5).

**Readers.** All read `terminals()` (live):
- **dg-spaces:** a second dimmed 11px line under the space row when `spaceCheckpoint` is non-null. The row height becomes `rowHeight({tree, note})` = 46 / 44 instead of 30 / 28. Compact and rail views are unchanged.
- **dg-agents:** a second dimmed line under the agent row (height 30 → 44) with that agent's own checkpoint (`readCheckpoint(terminal.labels)` by address). Collapsed and rail views are unchanged.
- **dg-inbox:** AGENT and DONE rows, and Up next rows, show the same dimmed line.

### 3. dg-inbox polish

These go in `items.js`, pure:
- **Approvals.** `buildItems` sets `approval: true` on asks whose `kind === "APPROVAL"`.
- **Fold.** `needsYouFold(rows, {expanded, focusedKey})` is a port of Orca's `needsYouFold` with `NEEDS_YOU_CAP = 5`:
  - approvals first, never hidden
  - `shown = max(5, approvals)`
  - it folds only when `ordered.length - shown >= 2`
  - the focused row always stays
  - it returns `{ordered, visible, hidden, folds}`.
  - It applies to the NEEDS YOU NOW section only; REVIEW and NEW FOR YOU are unchanged.
- **Reply preview.** `buildItems({…, replies})`: a DONE row's body is the first non-empty line of `replies.get(address)`, cut at 140 characters, and falls back to the title as today.
- **Up next.** `upNext(agents, {limit: 5})`: working agents, then idle ones, newest `seq` first, shown only when nothing is in NEEDS YOU NOW. It gives back address, title and status.

And in `main.js`:
- **Fold footer.** A `Show N more` / `Show less` link under NEEDS YOU NOW, driven by `this.needsYouExpanded`.
- **Focused row.** `this.focusedKey` is the card whose text box is open, or the card being sent, or the last clicked row.
- **Recommended.** A recommended option drops `  ★` and gets a small dim `Recommended` tag after its label, as in the Orca screenshot. It stays primary (solid).
- **Type your answer.** The always-visible text box becomes a `✎ Type your answer` pill. A click lends an `InputState` from the pool and focuses it, and the box shows with `Send` and `Cancel`.
  - `Cancel`, or sending, returns the input to the pool.
  - A text card with several questions keeps the box open (it is the main control there).
  - Effect: the pool of 8 limits open boxes, not cards.
- **Replies.** `inspect()` already reads a done agent's screen. It stores `lastMessage(screen)` in `this.replies` before the `plainText` gate.
- **Empty state.** `Nothing needs you.` plus an `UP NEXT` heading and the `upNext` rows (click → `agent.focus`). When there are no agents, only the first line shows.

### 4. dg-prs: send to the space's agent

**`agent-prompts.js`** (new, pure). `buildPrPrompt` moves here from `detail-view.js`; `detail-view.js` imports it and keeps its export name. New:
- `runIdFromUrl(url)`: the GitHub Actions `/actions/runs/<id>`, else null.
- `truncateLog(text, {lines: 80, chars: 12000})`: keeps the tail of each job section and the overall head.
- `failingChecksPrompt(pr, logs)`: names, URLs and the truncated `--log-failed` output per run, and names and URLs only for checks without a run id (Bitbucket, external CI).
- `unresolvedPrompt(pr, threads)`: `File: path` / `Line: N` / `Reviewer: x` / `Comment: "…"` per thread, in the same escaping as review notes.

**`forge-helper.py`:**
- New command `failed-logs --profile P --repo owner/name --run-id N`. It runs `gh run view N --repo R --log-failed` with the profile's token (`resolve_gh_cli_token`, `GH_TOKEN` / `GH_HOST` in the child env), with a 60 s timeout. It returns `{ok, log}` or `{ok: false, error}`.
- `fetch_github_detail` returns a new `unresolved` list: every unresolved review thread (`reviewThreads(first: 50)`), each with `path`, `line` (`line ?? originalLine`), author, text and url. The existing `comments` (capped at 10) stays unchanged.
- Bitbucket returns `unresolved` = inline comments with no `resolution`, best effort.
- The new code follows the file's existing style. The repo's Python rules (`pathlib`, typing) apply to new code only.

**detail-view.js:**
- `Agent ▾` keeps its menu:
  - "Send to `<agent>`" for each live agent in `matchingSpace` (it runs `hc send` with `buildPrPrompt` and needs no clipboard)
  - `New Claude TUI` and `New Antigravity TUI` (unchanged, `task: prompt`).
  - The two `Chat` entries (the clipboard plus a toast) are removed (Q7).
- `Send failing checks`: shown when there is an agent in `matchingSpace` and a check with `status === "failure"`. It calls `failed-logs` for each run id (at most 3 runs), then `hc send`.
- `Send unresolved comments`: shown when `detail.unresolved` is non-empty and there is an agent.
- With no matching space or agent, these buttons are drawn disabled with the tooltip "No agent in this PR's space".
- Every send runs in `cx.spawn`, shows `Sending…` and then `Sent to <agent>` or the error in `panel.wtStatus`, and refuses a blocked agent.

### 5. dg-jump (new mod) + a shared attention module

**`attention.js`** is pure and kept in three identical copies: `dg-jump`, `dg-agents` and `dg-tabs`. It exports:
- `RANK = {blocked: 4, done: 3, working: 2, idle: 1}`
- `rankOf(status)`
- `topStatus(statuses)`: blocked > done > working, else null
- `countByStatus(agents, key)`: Map of key → `{blocked, done, working}`
- `compareAttention(x, y, {rank = rankOf(x.status), since = () => 0})`: rank desc, then `since` desc, then `seq` desc
- `recentSessions(agents, {focusedAddress, limit: 6})`: needs-you, then done, then working, then idle. The focused agent is left out when it is idle (Orca's rule).

The users of the module:
- `dg-agents` replaces its `RANK` and its sort comparator with these, and keeps its own `urgency` (kid ranks) and `since`, so its order is unchanged.
- `dg-tabs` replaces the `blockedByTab` and `doneByTab` loops with `countByTab`, and its border and status colors with `topStatus`. The pixels are unchanged.

**`jump.js`** (new, pure) exports:
- `buildEntries({spaces, agents, prs})`: one entry per space (name, folder, branch), per agent (`space · tab`, title, app), and per PR from `shared("forge.state").prs` (`#number title`, repo, branch).
- `search(entries, query)`:
  - `#123` matches a PR number exactly
  - otherwise a case-insensitive subsequence score, where a prefix beats a word start, which beats a scatter
  - agents first, then spaces, then PRs within an equal score
  - capped at 50.

**`main.js`:**
- **Layout.** A popup with the same `mod.json` overlay as `dg-file-picker`. The input placeholder is `Jump to agent, space or #PR…`.
- **Empty query.**
  - A `RECENT` section takes `recentSessions(agents(), …)`. It is computed once in `init`, so its membership and order are frozen while the popup is open, though the status badges stay live.
  - Each row shows `⌃1`…`⌃6`, a status badge (the same glyphs as `dg-agents`: spinner, `!`, done dot), `space · tab`, the age, and the checkpoint line if present.
  - A `SPACES` section follows, in `spaces()` order.
- **Typed query.** The `search` results, grouped by kind.
- **Keys.**
  - Up / Down / Ctrl+N / Ctrl+P move; Enter goes; Esc closes.
  - Ctrl+1–6 jump to a recent row. Global `ctrl-1..9` is `tab.select`, so the spike in T12 checks which one wins in an overlay. If the global binding wins, plain `1`–`6` act on an empty query (Q8).
- **Go.**
  - agent → `agent.focus {terminal}`
  - space → `space.select {id}`
  - PR → `space.select` of the space whose branch is the PR's (the same matching rule as `findSpaceForPr` in `dg-prs`), else `setShared("forge.focusPrKey", {key, seq})` + `layout.select {stack: "panel-body", child: "prs"}` + `layout.show {id: "panel"}`, as `dg-inbox` `open()` does.
- **Binding.** `ctrl-shift-j: mod.open:dg-jump` in `setup/keys.json` under `layout:main-folders`, then `tools/sync-layout.sh` regenerates `dg-workbench-layout/keys.json`. The plain `ctrl-j` key is not used, because Claude Code reads it as newline (Q2).

## Risks

- **Clicks in the virtual list carry no modifiers.** Shift+click range depends on reading Shift from the container's `on_mouse_down`. If that event does not fire before `on_item_click`, the range is keyboard-only (Shift+Up/Down), and the README says so.
- **Keys in the diff.** `c`, Up and Down must not fire while the composer input or the find bar has focus, and must not clash with `s` / `w`. Mitigation: they are handled only when `mode === "diff"` and no input is focused, with a regression check in the manual steps.
- **Note rows and `sizes`.** Note rows change the row count. They are inserted in `buildDiffRows`, which already bumps `diffVersion`, so the list id changes. A `diff-layout` style test covers `interleaveNotes` length and order.
- **Two writers on one JSON file** (`dg-file-view` and `dg-review-notes`). Mitigation: `mutate()` with expected-content writes, one retry on the fresh read, and `watchFolder` reloads.
- **`hc send`:**
  - it pastes multi-line text. It is fine for Claude Code, Codex and Pi, but a plain shell would run each line, so the agent picker lists agents only (`agents()`).
  - It waits for a person's draft (`draft_wait`, up to 60 s), so the UI shows `Sending…` and never blocks render.
  - A blocked agent is refused, never forced.
- **Wrong line numbers after the agent edits.** Notes are anchored to new-side numbers. If the file changes, a note whose anchored line text is no longer the same is shown as `outdated`. It is not moved, unlike Orca's tracking.
- **Row height changes** in `dg-spaces` and `dg-agents` (30 → 44/46): drag and drop and the fold math must use the per-row height. `dg-spaces` uses `rowHeight()` only in `row()` today; T5 checks every other fixed-height assumption, such as scroll-to-active.
- **`gh run view --log-failed`** needs the `gh` CLI and an account that can read the repo; external CI has no run id. Logs are truncated to 12 k characters so they do not flood the agent's context.
- **Forks.** `dg-agents`, `dg-spaces` and `dg-tabs` are forks of Herdr's mods (`forks.json`). The added lines make the next `tools/check-forks.sh` merge a little larger; that is accepted.
- **Overlap with Herdr's `picker`** (Ctrl+Shift+K): `dg-jump` covers the same ground with PRs and recents. Both are kept; replacing the binding is Q2.
- **Pre-existing failures.** `uv run --with pytest pytest dg-file-view/tests` already fails 3 media and open-with tests on `main`. No task touches that Python, so it is not in Verification.

## Open questions for the user

1. **Branches.** One branch `feat/orca-top5` and one PR (the default), or one branch and PR per feature (`feat/review-notes`, `feat/checkpoint`, …), merged in the table's group order?
2. **Jump binding.** `ctrl-shift-j` (the default), or rebind `ctrl-shift-k` from Herdr's `picker` to `dg-jump`? The `ctrl-j` key in the layout context would take newline away from Claude Code. `setup/keys.json` is owned by the dotfiles repo (`tools/sync-setup.sh`), so the same line must go there too.
3. **Notes on deleted lines.** Orca v1 doesn't allow them. Keep that, or anchor a `-` line to the next new-side line?
4. **Batch preamble.** Send Orca's `formatDiffComments` output bare, or with the one-line preamble (the default)?
5. **Stale checkpoints.** Dim after 24 h (the default), or hide?
6. **Installing the skill.** Should `install.sh` link `dg-checkpoint/skill` into `~/.claude/skills/herdr-checkpoint`? The default is no, and the README says how.
7. **dg-prs chat entries.** Drop `Claude Chat` / `Antigravity Chat` (clipboard) entirely (the default), or keep them below the "Send to" entries?
8. **Digit keys in dg-jump** if the overlay cannot take Ctrl+1–6: plain `1`–`6` on an empty query (the default), or Alt+1–6 (which is `space.select` globally too)?

## Task table

| # | task | effort | model | owns (files) | depends on | group |
|---|---|---|---|---|---|---|
| T1 | `notes.js` (both copies identical): parse/serialize, `spaceKey`, `applyOp` (edit clears `sentAt`, `markSent` by snapshot), `formatNote(s)` byte-for-byte Orca format, `batchPrompt`, `sendable`/`resendable`, `notesForDiff`, `interleaveNotes` (unified + split, orphans row, `outdated`), `mutate` with one retry. Header credits Orca (MIT). Tests cover: escaping of `\ " \r \n`, `Line`/`Lines` label, edit clears `sentAt`, edited-during-send stays unsent, interleave order and length in both layouts, orphan row, retry on stale write, and an identity test of the two copies. | med | mid (Sonnet) | `dg-review-notes/mods/dg-review-notes/notes.js` (new), `dg-file-view/mods/dg-file-view/notes.js` (new), `dg-review-notes/tests/notes.test.mjs` (new) | – | 1 |
| T2 | `dg-checkpoint` convention: `checkpoint.js` (three identical copies: `readCheckpoint`, `spaceCheckpoint` with the remote prefix, `checkpointLine`, `STALE_MS`) + tests (parse, clear, newest wins, remote space, line text, identity of copies), `skill/SKILL.md`, `README.md`, `RECIPE.md` | low | mid (Sonnet) | `dg-checkpoint/README.md` (new), `dg-checkpoint/RECIPE.md` (new), `dg-checkpoint/skill/SKILL.md` (new), `dg-checkpoint/tests/checkpoint.test.mjs` (new), `dg-spaces/mods/dg-spaces/checkpoint.js` (new), `dg-agents/mods/dg-agents/checkpoint.js` (new), `dg-inbox/mods/dg-inbox/checkpoint.js` (new) | – | 1 |
| T3 | `attention.js` (three identical copies: `RANK`, `rankOf`, `topStatus`, `countByStatus`, `compareAttention`, `recentSessions`) + tests (order, ties by `since` then `seq`, focused idle left out, focused working kept, limit 6, identity of copies) | low | mid (Sonnet) | `dg-jump/mods/dg-jump/attention.js` (new), `dg-agents/mods/dg-agents/attention.js` (new), `dg-tabs/mods/dg-tabs/attention.js` (new), `dg-jump/tests/attention.test.mjs` (new) | – | 1 |
| T4 | dg-inbox polish: `items.js` gets `approval`, `needsYouFold` (Orca port, header credit), `replies` → DONE body, `upNext`. `main.js` gets the Show N more / Show less footer, `focusedKey`, the `Recommended` tag instead of `★`, the `Type your answer` pill (pool lent on open), the `replies` capture in `inspect()`, and the `UP NEXT` empty state. Tests cover: fold with 0/1/2+ hidden, approvals beyond the cap, focused row kept, expanded, DONE preview and fallback, `upNext` order. README and RECIPE are updated. | med | mid (Sonnet) | `dg-inbox/mods/dg-inbox/items.js`, `dg-inbox/mods/dg-inbox/main.js`, `dg-inbox/tests/inbox.test.mjs`, `dg-inbox/README.md`, `dg-inbox/RECIPE.md` | – | 1 |
| T5 | dg-prs: `agent-prompts.js` (move `buildPrPrompt`, add `runIdFromUrl`, `truncateLog`, `failingChecksPrompt`, `unresolvedPrompt`) + tests. `forge-helper.py`: `failed-logs` command, `unresolved` list (GitHub `first: 50` threads with `line`; Bitbucket without `resolution`) + pytest with mocked `subprocess`/HTTP. `detail-view.js`: Send to `<agent>` entries, Chat entries removed, `Send failing checks` and `Send unresolved comments` via `hc send` in `cx.spawn`, disabled with a tooltip when there is no agent. README and RECIPE are updated. | med | mid (Sonnet) | `dg-prs/mods/dg-prs/agent-prompts.js` (new), `dg-prs/mods/dg-prs/detail-view.js`, `dg-prs/mods/dg-prs/forge-helper.py`, `dg-prs/tests/agent-prompts.test.mjs` (new), `dg-prs/tests/test_herdr_forge.py`, `dg-prs/README.md`, `dg-prs/RECIPE.md` | – | 1 |
| T6 | dg-file-view margin notes: add the `appHome` and `openOverlay` imports, notes load and `watchFolder`, `interleaveNotes` in `buildDiffRows`, note and orphan row drawing in `unifiedRow` (split reuses it), cursor and range (click, Shift via container `on_mouse_down` spike, Shift+Up/Down), `+` gutter glyph, `c` key, the composer strip (one `InputState` in `init`, Save/Cancel/Delete, Enter/Esc), the `Notes N` header chip opening `dg-review-notes`, and `mutate` writes. README (Usage: Notes) and RECIPE (new behaviour, files under `data/review-notes`, Done-when) are updated. | high | strong (Opus) | `dg-file-view/mods/dg-file-view/main.js`, `dg-file-view/README.md`, `dg-file-view/RECIPE.md` | T1 | 2 |
| T7 | dg-review-notes popup: `mod.json` (popup overlay), `main.js` (list by file, Open/Edit/Resolve/Reopen/Delete, Send N / Resend M to the space's agent or a menu, `Start Claude with these notes`, blocked agent refused, `markSent` after exit 0, Esc), README, RECIPE | med | mid (Sonnet) | `dg-review-notes/mods/dg-review-notes/main.js` (new), `dg-review-notes/mods/dg-review-notes/mod.json` (new), `dg-review-notes/README.md` (new), `dg-review-notes/RECIPE.md` (new) | T1 | 2 |
| T8 | dg-spaces checkpoint line: a dimmed second line, `rowHeight({tree, note})`, and a check of every other fixed-height use (drag, scroll-to-active); stale at 50 %. README and RECIPE are updated. | med | mid (Sonnet) | `dg-spaces/mods/dg-spaces/main.js`, `dg-spaces/README.md`, `dg-spaces/RECIPE.md` | T2 | 2 |
| T9 | dg-agents: the checkpoint line under the agent row (30 → 44, not in collapsed or rail views), plus `RANK` and the sort comparator replaced by `attention.js` with the order unchanged. README and RECIPE are updated. | med | mid (Sonnet) | `dg-agents/mods/dg-agents/main.js`, `dg-agents/README.md`, `dg-agents/RECIPE.md` | T2, T3 | 2 |
| T10 | dg-tabs: `countByStatus` + `topStatus` replace the inline blocked and done maps and color choice, with pixels unchanged. A RECIPE note is added. | low | cheap (Haiku) | `dg-tabs/mods/dg-tabs/main.js`, `dg-tabs/RECIPE.md` | T3 | 2 |
| T11 | dg-inbox checkpoint line on AGENT, DONE and Up next rows (`readCheckpoint` by address from `terminals()`). The RECIPE gets a `terminals()` labels read. | low | mid (Sonnet) | `dg-inbox/mods/dg-inbox/main.js`, `dg-inbox/RECIPE.md` | T2, T4 | 2 |
| T12 | dg-jump: `jump.js` (`buildEntries`, `search` with `#123`) + tests. `mod.json` (popup). `main.js`: frozen RECENT (6), SPACES, search results, keys including a spike on whether Ctrl+1–6 reach the overlay (fallback: digits on an empty query), and Go for agent, space and PR. `setup/keys.json` gets `ctrl-shift-j`, then run `tools/sync-layout.sh`. README and RECIPE are new. | high | mid (Sonnet) | `dg-jump/mods/dg-jump/main.js` (new), `dg-jump/mods/dg-jump/mod.json` (new), `dg-jump/mods/dg-jump/jump.js` (new), `dg-jump/tests/jump.test.mjs` (new), `dg-jump/README.md` (new), `dg-jump/RECIPE.md` (new), `setup/keys.json`, `dg-workbench-layout/keys.json` | T3 | 2 |
| T13 | Docs and licence: the root README (mods table: `dg-review-notes`, `dg-jump`, `dg-checkpoint`; the tour; the Orca credit line), `NOTICE` (an Orca MIT paragraph: `notes.js` format and `markSent` rule from `diff-comments-format.ts` / `diff-comment-mutation.ts`, `needsYouFold` from `needs-you-fold.ts`, the checkpoint skill text from the "Worktree checkpoints" docs), and the `dg-workbench-layout/RECIPE.md` mod list | low | cheap (Haiku) | `README.md`, `NOTICE`, `dg-workbench-layout/RECIPE.md` | T1-T12 | 3 |
| T14 | Verify: run every command in Verification and send each failure to its owning task (read-only) | low | cheap (Haiku) | – | T1-T13 | 4 |

Shared files, serialized on purpose:
- `dg-inbox/mods/dg-inbox/main.js` and `dg-inbox/RECIPE.md`: T4, then T11.
- `dg-agents/mods/dg-agents/main.js`: T9 only. Its two new modules come from T2 and T3.
- `dg-file-view/mods/dg-file-view/notes.js` is made by T1 and only read by T6.
- The three copies of `attention.js` and of `checkpoint.js` are written by T3 and T2 only. Later tasks must not edit them; a change goes back to the owner, and the identity tests catch any drift.

## Verification

All commands run from the repo root.

| command | owner on failure |
|---|---|
| `bun test $(ls -d */tests/)` (all JS tests, including the new `notes`, `checkpoint`, `attention`, `jump` and `agent-prompts` tests and the identity tests; baseline on `main`: 162 pass) | by file: T1, T2, T3, T4, T5, T12 |
| `node --test dg-review-notes/tests/*.test.mjs dg-checkpoint/tests/*.test.mjs dg-jump/tests/*.test.mjs dg-inbox/tests/*.test.mjs dg-prs/tests/*.test.mjs` | by file: T1, T2, T3 / T12, T4, T5 |
| `uv run --with pytest pytest -q dg-prs/tests` (baseline: 9 pass) | T5 |
| `uvx ruff check dg-prs/mods/dg-prs/forge-helper.py dg-prs/tests` reports no more than the 13 findings it reports on `main` | T5 |
| `herdr-app check dg-file-view/mods/dg-file-view` | T6 |
| `herdr-app check dg-review-notes/mods/dg-review-notes` | T7 |
| `herdr-app check dg-spaces/mods/dg-spaces` | T8 |
| `herdr-app check dg-agents/mods/dg-agents` | T9 |
| `herdr-app check dg-tabs/mods/dg-tabs` | T10 |
| `herdr-app check dg-inbox/mods/dg-inbox` | T11 → T4 |
| `herdr-app check dg-prs/mods/dg-prs` | T5 |
| `herdr-app check dg-jump/mods/dg-jump` | T12 |
| `tools/sync-layout.sh && git diff --exit-code dg-workbench-layout/` (keys and layout in sync with `setup/`) | T12 |
| `git diff --name-only main` lists only files in some row's owns column (and `docs/tasks/plan-orca-top5.md`) | the task whose area the stray file is in |
| `git diff --stat main -- dg-changes dg-status-bar dg-files dg-file-picker dg-settings dg-tasks tools install.sh` prints nothing | the task that touched it |
| `grep -l "stablyai/orca" NOTICE README.md dg-review-notes/mods/dg-review-notes/notes.js dg-file-view/mods/dg-file-view/notes.js dg-inbox/mods/dg-inbox/items.js` lists all five | T13 (docs), T1 (`notes.js` headers), T4 (`items.js` header) |

Not run: `uv run --with pytest pytest dg-file-view/tests`, which fails 3 media and open-with tests on `main` already and whose Python is not touched.

**Validated by build/tests only, NOT tested live.** Manual checks in Herdr (after `./install.sh dg-review-notes dg-jump` and a Herdr reload):
1. **Notes in the diff.** In `dg-changes`, open a modified file from Changes.
   - Hover a `+` line: a `+` shows in the gutter.
   - Click it: the composer shows `Line N`. Type a note and press Enter: a note row appears under that line.
   - Shift+click a line below in the same hunk (or press Shift+Down): the composer shows `Lines A-B`.
   - Press `c`: the composer opens on the cursor line.
   - Esc cancels.
   - Check that `s`, `w` and Ctrl+F still work, and that typing `c` in the composer types a `c`.
2. **Split view.** Switch to Split (`s`): note rows are full width, and scrolling a long diff shows no overlap.
   - Edit the file in a terminal so the anchored line changes: the note shows `outdated`.
   - Open the file in whole-file mode (`w`): the notes are still there.
3. **The popup.** Click `Notes N`: the popup lists the notes by file. Then:
   - With one Claude agent in the space, click `Send N notes to <agent>`. The agent receives one message in the `File:` / `Line:` / `User comment: "…"` format, and the notes show `sent now`.
   - Edit one note: its `sent` tag goes away, and the button reads `Send 1 note`.
   - Resolve one: it dims, and it is not part of the next send.
   - With the agent waiting on a permission dialog, Send shows "waiting on a dialog", and nothing is typed.
   - In a space with no agent, `Start Claude with these notes` opens a Claude tab with the prompt.
4. **Checkpoint.** In an agent terminal, run:

   ```
   hc label "$HC_TERMINAL_ID" checkpoint.status=in-progress "checkpoint.note=testing fix" checkpoint.at=$(date +%s)
   ```

   - The space row in `dg-spaces` and the agent row in `dg-agents` show `in-progress · testing fix · now`, dimmed, with no row overlap and with drag and drop still working.
   - `checkpoint.status=` clears it.
5. **Inbox.** Make 8 or more needs-you items, at least one of them a permission prompt.
   - The approval is first, 5 rows show, and `Show N more` is the footer.
   - With exactly 6 items no footer shows (a single hidden row is not folded).
   - A recommended option shows a `Recommended` tag, not `★`.
   - `Type your answer` opens a box, Send works, and the box closes.
   - A DONE row shows the agent's last reply.
   - With nothing pending, `UP NEXT` lists the working agents with their checkpoint line.
6. **PRs.** Open a PR whose branch has a space with an agent.
   - `Agent ▾` → `Send to <agent>` types the PR prompt into it, with no clipboard toast.
   - On a PR with failing GitHub Actions, `Send failing checks` sends the truncated failed log.
   - On a PR with unresolved threads, `Send unresolved comments` sends `File`/`Line`/`Comment` blocks.
   - With no matching space, the buttons are disabled with the tooltip.
7. **Jump.** Press Ctrl+Shift+J: RECENT shows up to 6 agents, needs-you first.
   - An agent changing state while the popup is open does not reorder the rows.
   - Ctrl+2 (or `2`, per Q8) jumps to row 2.
   - Type a space name, then an agent's tab name, then `#<pr number>`; Enter goes to each.
   - Esc closes the popup.
   - The `dg-agents` priority order and the `dg-tabs` status dots look exactly as before.

## Todo

- [ ] Q1-Q8 answered (or the defaults accepted)
- [ ] T1 notes.js (two copies) + tests
- [ ] T2 dg-checkpoint convention, checkpoint.js (three copies), skill + tests
- [ ] T3 attention.js (three copies) + tests
- [ ] T4 dg-inbox polish (fold, Recommended, Type your answer, reply preview, Up next) + tests
- [ ] T5 dg-prs send to agent, failing checks, unresolved comments + tests
- [ ] T6 dg-file-view margin notes, composer, Notes chip
- [ ] T7 dg-review-notes popup and Send
- [ ] T8 dg-spaces checkpoint line
- [ ] T9 dg-agents checkpoint line + attention.js
- [ ] T10 dg-tabs attention.js
- [ ] T11 dg-inbox checkpoint line
- [ ] T12 dg-jump popup + jump.js + keys
- [ ] T13 root README, NOTICE, layout RECIPE
- [ ] T14 verify (all Verification commands pass)
- [ ] Manual Herdr checks 1-7 done by the user
- [ ] preview.png for dg-review-notes and dg-jump shot by the user (`tools/demo/shoot.sh`)
