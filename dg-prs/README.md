# Pull Requests

Every open pull request you care about, one click from your code.

![Pull Requests: cards with CI, review and conflict tags and the active branch pinned on top](preview.png)

Checking pull requests means a browser tab per repo and per account. Pull Requests lists the open ones from GitHub and Bitbucket Cloud in one panel. A card shows what blocks each, and a click opens its detail without leaving Herdr.

## Highlights

- **GitHub and Bitbucket together.** One list covers your profiles on both, with chips for All, Mine and Review.
- **Status on every card.** CI, review state, conflicts, comment counts and diff size show before you open anything.
- **Your branch on top.** The PR for the branch checked out in this space is pinned under "Active branch".
- **Detail in place.** A click shows checks, reviewers, recent comments and the description.
- **Jump into the work.** Go to the PR's space, make a worktree for it or hand it to an agent with a prompt copied to the clipboard.

## Quick start

1. Install the mod and its companions (see Install and Requirements).
2. Log in to GitHub with `gh auth login` (and/or set a Bitbucket token), then configure your profiles from the gear button in the panel.
3. Dock the panel in a layout block (see below) and click refresh: your PRs show up as cards.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-prs

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-prs
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod has `"place": "none"`, so it is not placed by itself. Dock it in a layout as a block:

```json
{ "id": "prs", "type": "block", "content": { "mod": "dg-prs" } }
```

</details>

## Usage

- Open it from the layout block above (or from another mod that docks it, such as `dg-tabs`).
- Git chip row: with the rail (`dg-nav`) the first row is the chips `Changes | History | PRs` (PRs chosen). Changes and History go to the Git panel of `dg-changes` in that mode; the PRs chip shows the red count of PRs that need you (a review asked, failing CI or changes requested; `prs.count` from `dg-status-bar`).
- Header: refresh (`↻`, spins while syncing) and settings (opens the `dg-settings` dialog on the "git" section).
- Chips `All`, `Mine` and `Review` filter by role; when the workspace has several git repos, extra chips filter by repo. The search box matches title, repo, branch, author and `#number`.
- The profile shown follows the active profile of `dg-spaces`; the panel has no switcher of its own.
- Click a card to see checks, reviewers, comments and the description. Buttons: `Open`, `Copy URL`, `Copy branch`, `Go to Space`, `Worktree`, and `Agent` (Claude or Antigravity, as chat or TUI). `Go to Space` finds the PR's space on the machine chosen in the sidebar; worktrees are made on this computer only. The list, accounts and details come from the chosen machine (it needs python3, and gh for GitHub logins).
- The chat buttons only copy a prompt about the PR to the clipboard; you paste it into the new chat tab.
- The active branch is re-detected every 10 s from the repos of the current space.
- Settings are stored in `~/.config/herdr-forge.json` (profiles, may hold Bitbucket tokens, mode 0600).

## Requirements

- Companion mods in this repo: `dg-status-bar` (runs the sync and provides the PR data, without it the panel shows "Not synced yet"), `dg-spaces` (profiles) and `dg-settings` (configuration). Icons come from `workspace-chrome`. Install them with `./install.sh <name>`.
- Programs on PATH: `python3` (3.9+), `git`, `find`, and `gh` logged in for GitHub. `claude` or `agy` for the agent buttons.
- Network: the helper calls the GitHub GraphQL API (via the `gh` token) and the Bitbucket Cloud REST API (token from `BB_USER`/`BB_EMAIL` and `BB_TOKEN` env vars or stored config).
- Files outside the mod folder: reads and writes `~/.config/herdr-forge.json` and `~/.cache/herdr-forge/`; reads `~/.config/herdr-space-folders.json`, `~/.env`, `~/.config/gh/hosts.yml`; scans `~/src/*` and your space folders for git repos. Review before installing.

See [RECIPE.md](RECIPE.md) for how it is built.
