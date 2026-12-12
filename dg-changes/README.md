# Changes

Stage, commit and push your Git changes without leaving Herdr.

![Changes: the changed files of a repo, split into Staged and Changes with +N/-N counts](preview.png)

You edit code in one place and review it in another. Changes lists every changed file of the active space beside your terminals, so you can open a diff, stage it and commit it in a few clicks. The same view also holds a file tree, project search and the commit history.

## Highlights

- **Stage, commit and push in place.** Stage, unstage, discard (two clicks), commit, then fetch, pull or push from the branch bar.
- **One click to a diff.** A click on a file opens its diff as a preview tab, and a double click pins it.
- **Every repo of the space.** A folder that holds several repos gets one collapsible block per repo, each with `+N`/`-N` counts.
- **A commit history graph.** History draws lanes, branch and tag pills and author initials, and `Load more` pages the log.
- **Search and go to file.** `Ctrl+Shift+F` searches the project and `Ctrl+P` jumps to a file by fuzzy name.
- **Branches and background fetch.** Click the branch name to switch, and repos with an upstream are fetched every 5 minutes.

Derived from Herdr's changes mod (Apache-2.0), see [NOTICE](../NOTICE). The Files tab is ported from `dg-files`, itself derived from Herdr's files mod (Apache-2.0). The commit history (History mode) is adapted from [herdr-powertools](https://github.com/stefanoginella/herdr-powertools)'s `git-panel` (Apache-2.0).

## Quick start

1. Install the mod (see below), together with `dg-file-view`, which renders the diffs.
2. Mount `dg-changes` in a layout block (this mod has no slot of its own).
3. Open a space inside a git repo with edits: the files appear under Staged / Changes. Click one to see its diff.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-changes

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-changes
./install.sh dg-file-view
./install.sh dg-files
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod's `place` is `none`, so the layout has to mount it. Add a block to your layout (the author's layout puts it in a stack):

```json
{ "id": "changes", "type": "block", "content": { "mod": "dg-changes" } }
```

</details>

## Usage

- **Git chip row:** when the rail shows Git (side `changes`), the first row is the chip row `Changes | History | PRs` (shared with `dg-prs`, built by `git-chips.js`): Changes and History switch this panel's mode, PRs shows the PRs panel; the PRs chip carries the red count pill of `prs.count` (PRs that need you) and Changes the file count. The `Files | Changes | History | Search` row below applies to the other cases (Files shows `Files | Search`; with no rail all four).
- **Header:** the `Files | Changes | History | Search` chips, the folder's base name (in every mode), file count, and the total `+N` / `-N` of all changes. With several repos there is an "Expand all" / "Collapse all" button.
- **Files tab:** a lazy tree of the focused folder, folders first, with `A`/`M`/`D`/`U` git marks inside a repo. Click a folder to expand it (with `accordion` on, opening one closes its siblings); click a file to open it as a preview tab, double click to pin it; right click gives "Open with…" (local files only), "Copy relative path" and "Copy full path". The tree follows the active file tab. When the folder is inside a repo, that repo's branch bar shows above the tree; in a parent folder of several repos there is no bar.
- **Go to file (Quick Open):** a field at the top of the Files tab. `Ctrl+P` (bound to `dg-tabs.quickopen`) shows Files and puts the keyboard in it, from any chip or pane; a click in the field does the same. While you type, a list replaces the tree: fuzzy file names (`!neg`, `'exact`, `^prefix`, `suffix$`), or a folder path starting with `~` or `/`. Up/Down (or `Ctrl+N`/`Ctrl+P`) move the selection, Enter on a file opens it as a preview tab and the list stays open with its query (Shift, Ctrl or Cmd+Enter pins it), Enter or Tab on a folder goes inside it (a breadcrumb row shows where, `Backspace` on an empty query goes up one folder), and Shift+Enter on a folder closes the list and expands that folder in the tree. Esc clears the query, then closes the list and gives the keyboard back to the terminal you came from.  `Ctrl+P` while the list is open keeps the query and focuses the field.
- **Files | Changes | History | Search:** the header chips switch mode (remembered, except Search; Files opens by default). History shows the repo's commit graph: lanes, branch and tag pills, author initials and age, with an `Uncommitted changes` row on top when there are changes. Click a commit to expand its message and files, click a file to open that commit's diff (double click pins the tab), and `Load more` at the end pages the log. With several repos, repo chips pick the one shown.
- **Search:** `Ctrl+Shift+F` (or the `Search` chip) searches the project in the view: type at least 2 characters, results are grouped by file with the hit highlighted, and `Aa` / `ab` / `.*` toggle case, whole word and regex. Up/Down move the selection, Enter opens the match at its line (Shift+Enter pins the tab), a click on a file row folds it, and Esc clears the query, then gives the keyboard back to the terminal you came from. The view never reopens in Search after a restart.
- **Repos:** follows the focused pane's folder. If the space folder holds several repos (`<folder>/*/.git`), each gets its own collapsible block; repos without changes start collapsed.
- **Changed files:** click opens a diff preview tab, double click pins it, right click gives "Copy relative path", "Copy full path" and (local only) "Open with...".
- **Stage / unstage:** the `+` / `-` buttons on a row or on the section header (all files).
- **Discard:** the `↩` button is two-step. The first click turns it into a check mark, the second one discards (untracked files are deleted).
- **Commit:** type a message and press Enter or click Commit. It needs a message and at least one staged file.
- **Fetch, Pull, Push:** icon buttons (↻ ↓ ↑, tooltips name them) in the branch bar, with ahead/behind counts. Push on a branch without upstream runs `git push -u origin <branch>`. Repos with an upstream are also fetched silently every 5 minutes.
- **Branches:** click the branch name to filter and switch (local, or remote-only branches).
- **PR chip:** if a companion mod publishes the branch's open PR, a `PR #N` chip shows its CI/review state; clicking it opens the PRs view.

## Requirements

- `git` on the PATH of the machine the space runs on (also `find`, to discover repos). Works on remote machines too. The Files tab also runs `sh` (or `powershell` on Windows) to list folders.
- [`dg-file-view`](../dg-file-view) in this repo, to render the diffs. Without it a click opens a tab that never renders.
- [`dg-files`](../dg-files) in this repo, installed under that name, for the Files tab's icons, chevrons and folder/file icons. Without it those images are missing; the tree still lists and opens files.
- Optional: `dg-status-bar` (publishes the PR state) and `dg-prs` (target of the PR chip click, needs `dg-nav` and a layout whose side bar has a `prs` panel). Opening a file always shows Terminals through `dg-nav.view:terminals`, so the diff or file tab is in view even when a page is open. With the rail, the Files and Changes icons pick the panel's mode: Files shows the Files and Search chips, Changes shows the Changes and History chips (the chip row wraps in a narrow side bar); without `dg-nav` all four chips show.
- It runs `git` in your repos and talks to their remotes with your own git credentials (fetch, pull, push). Discard is destructive and only guarded by the two-click confirm.
- The mod name is hard-coded for its popups: keep the folder named `dg-changes`.

See [RECIPE.md](RECIPE.md) for how it is built.
