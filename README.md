# herdr-mods

Keep your projects, agents, files, Git changes and pull requests in one [Herdr](https://herdr.dev) window. Install the whole workbench or pick the mods you need.

![The dg-workbench-layout: spaces in folders, agents by urgency, a tab bar with tool panels and a status bar](dg-workbench-layout/preview.png)

**What you get.** A sidebar of spaces grouped in folders, every running agent ranked by urgency, a tab bar with Explorer (files, changes, history), PRs, Loadout, Tasks and Inbox panels, a file viewer and editor, and a status bar with branch, PR and CI state.

[Install](#install) · [The layout](#the-layout) · [Mods](#whats-here) · [Tour](#the-tour) · [Development](#development)

## What's here

Each mod is a top-level folder with a `README.md` (everything it does), a `RECIPE.md` (a brief an agent can rebuild it from) and a `preview.png`.

| Mod | In short |
|---|---|
| [`dg-spaces`](dg-spaces/README.md) | The sidebar's spaces, rebuilt around folders and profiles |
| [`dg-agents`](dg-agents/README.md) | Every running agent, grouped by space or sorted by urgency |
| [`dg-inbox`](dg-inbox/README.md) | One ranked list of what needs you: blocked agents, PR alerts, task runs, ask cards |
| [`dg-files`](dg-files/README.md) | Icons and the tab menu of the file tree (the tree itself is the Files tab of `dg-changes`) |
| [`dg-file-view`](dg-file-view/README.md) | One tab per file: code editor, Markdown, image, audio, video, PDF, git diff |
| [`dg-file-picker`](dg-file-picker/README.md) | Ctrl+P popup to find a file in the active space |
| [`dg-project-search`](dg-project-search/README.md) | Ctrl+Shift+F popup to search text in the whole folder and open the match at its line |
| [`dg-changes`](dg-changes/README.md) | Files, Git changes and commit history of the active space: a file tree, changes staged apart from unstaged, and a commit history with a lane graph |
| [`dg-prs`](dg-prs/README.md) | Your open GitHub and Bitbucket Cloud pull requests across profiles |
| [`dg-skills`](dg-skills/README.md) | Skills, MCP servers and plugins configured for the folder (Claude, Antigravity, Codex, Gemini) |
| [`dg-tasks`](dg-tasks/README.md) | Scripts and scheduled tasks for the folder (needs the scheduler) |
| [`dg-tabs`](dg-tabs/README.md) | The top tab bar |
| [`dg-new-tab`](dg-new-tab/README.md) · [`dg-new-menu`](dg-new-menu/README.md) | The new-tab dialog and the "+" menu |
| [`dg-status-bar`](dg-status-bar/README.md) | Bottom bar: branch, PR and CI, agents, usage, load |
| [`dg-workspace-chrome`](dg-workspace-chrome/README.md) | The strip at the top of the sidebar and its Settings footer |
| [`dg-settings`](dg-settings/README.md) | A modal Settings with a left nav, replacing the native one |
| [`dg-desktop-toast`](dg-desktop-toast/README.md) | A replacement for Herdr's notification toast |
| [`dg-session-restore`](dg-session-restore/README.md) | Offers to resume Claude sessions after a restart |
| [`dg-workbench-layout`](dg-workbench-layout/README.md) | The layout that puts them all together |

Eight are modified forks of Herdr's own mods (Apache-2.0, see [NOTICE](NOTICE)). Mods work together through shared state; each recipe lists what it assumes.
The diff view in `dg-file-view` is adapted from [herdr-powertools](https://github.com/stefanoginella/herdr-powertools) (Apache-2.0, see [NOTICE](NOTICE)).
The commit history in `dg-changes` is adapted from the `git-panel` package of [herdr-powertools](https://github.com/stefanoginella/herdr-powertools) (Apache-2.0, see [NOTICE](NOTICE)).

## The tour

### Spaces and agents

**Projects in folders.** `dg-spaces` groups spaces in colored folders and profiles; `dg-agents` lists every running agent under it, by urgency (Needs you, Done, Working, Idle).

![dg-spaces](dg-spaces/preview.png)
![dg-agents](dg-agents/preview.png)

### Inbox

**One list of what needs you.** Blocked or finished agents, PR alerts and task runs, with ask cards to answer a waiting agent from the list. [More](dg-inbox/README.md)

![dg-inbox](dg-inbox/preview.png)

### Files and the file viewer

**Browse, find, open.** The lazy tree is the Files tab of `dg-changes` (its icons come from `dg-files`), `dg-file-picker` finds a file with Ctrl+P, `dg-project-search` finds text inside files with Ctrl+Shift+F and jumps to the line, and `dg-file-view` opens it the right way: editor, Markdown, image, audio, video, PDF or git diff.

![dg-files](dg-files/preview.png)
![dg-file-picker](dg-file-picker/preview.png)
![dg-file-view](dg-file-view/preview.png)

### Git and pull requests

**Files, changes, history and PRs of the folder.** `dg-changes` browses the folder's files in its Files tab, separates staged from unstaged and shows the commit graph (click a commit's file for its diff), and `dg-prs` lists GitHub and Bitbucket Cloud pull requests across profiles.

![dg-changes](dg-changes/preview.png)
![dg-prs](dg-prs/preview.png)

### Loadout and tasks

**What your AI setup has, and what runs on a schedule.** `dg-skills` inventories skills, MCP servers and plugins; `dg-tasks` runs scripts and scheduled tasks.

![dg-skills](dg-skills/preview.png)
![dg-tasks](dg-tasks/preview.png)

### Window chrome

**Tabs, status bar, menus and toasts.**

![dg-tabs](dg-tabs/preview.png)
![dg-status-bar](dg-status-bar/preview.png)
![dg-new-tab](dg-new-tab/preview.png)
![dg-new-menu](dg-new-menu/preview.png)
![dg-workspace-chrome](dg-workspace-chrome/preview.png)
![dg-settings](dg-settings/preview.png)
![dg-desktop-toast](dg-desktop-toast/preview.png)

*Every picture comes from the demo workspace (see [Previews without real data](#previews-without-real-data)): fictional projects, agents and PRs.*

## Install

Ask your Herdr agent to add `herdr.dev/mods/dobraga/herdr-mods--<name>`. It reads the recipe and every file first, and tells you if a mod reaches the network or runs programs.

Or clone the repo and link the mods:

```sh
git clone https://github.com/dobraga/herdr-mods.git ~/src/herdr-mods
cd ~/src/herdr-mods
./install.sh                 # every mod, plus the Tasks scheduler (needs bun)
./install.sh dg-inbox dg-prs # only some mods
./install.sh --no-tasks      # every mod, without the scheduler
./install.sh --setup         # also the layout and, if you have none, its keys.json
./install.sh --uninstall     # remove the links and the scheduler service
```

Mods (`<name>/mods/<name>/`) are symlinked into `~/.config/herdr-app/mods/`, so `git pull` updates them. A real folder with the same name is moved to `~/.config/herdr-app/.backups/mods/`.

### The layout

The mods are built for [dg-workbench-layout](dg-workbench-layout/README.md). After `./install.sh --setup`, pick `dg-workbench-layout` in Settings > Look. If you already have a `keys.json`, merge `dg-workbench-layout/keys.json` into it by hand. `setup/` and `tools/sync-layout.sh` keep that folder in step with the dotfiles repo, which owns the layout.

### The Tasks scheduler

`dg-tasks` is only the panel. Scheduled tasks run in `herdr-tasks`, a small [bun](https://bun.sh) program in `tools/tasks`. `./install.sh` links it to `~/.local/bin/herdr-tasks` and installs it as a login service (systemd user unit on Linux, launchd agent on macOS). Without it the panel still lists and runs scripts, but shows "Scheduler stopped" and scheduled tasks never run.

```sh
herdr-tasks service status   # is the scheduler running?
herdr-tasks daemon           # run it by hand if the service could not be installed
```

## Remote machines

A remote added with `hc machine add` needs a few things for each panel to follow it. Nothing is installed there for you except the PR helper, which the panels copy over on first use.

- PRs and accounts: `python3`. `forge-helper.py` is copied to `~/.cache/herdr-mods/forge-helper-<hash>.py` automatically. For GitHub logins or tokens it also needs `gh`, or tokens in that machine's `~/.env`.
- Tasks, Inbox task runs and skills consolidation: `herdr-tasks` there. Clone herdr-mods on the remote and run `./install.sh dg-tasks` (needs bun).
- Skills maintenance: `~/.claude/hooks/skill_usage.py` there.
- Fallback: each panel names what is missing and on which machine. An unreachable machine shows the error.

### Browser of the main PC for agents on a remote

The `browser-use` skill on a remote can drive a Chrome on the main PC (the computer running the Herdr app) instead of the remote's own Chrome, which stops at "Allow remote debugging?" when nobody is there to click. `tools\main-pc-browser.ps1` (Windows) keeps a dedicated Chrome listening on the PC's `127.0.0.1:9333` and an ssh reverse tunnel, so the remote's `127.0.0.1:9333` reaches it. Neither end listens on the network.

1. On the remote, point browser-use at it. Every agent and task there reads this file:
   ```sh
   f=~/.config/browser-harness/agent-workspace/.env; grep -qxF 'BU_CDP_URL=http://127.0.0.1:9333' "$f" 2>/dev/null || printf '\nBU_CDP_URL=http://127.0.0.1:9333\n' >> "$f"
   ```
2. Optional, on the remote: have sshd drop dead tunnels within 45 s. Without it the tunnel still comes back by itself, but only after the old session times out, which can take hours after the PC sleeps (sudo; it applies to every ssh session there):
   ```sh
   printf 'ClientAliveInterval 15\nClientAliveCountMax 3\n' | sudo tee /etc/ssh/sshd_config.d/50-herdr-tunnel.conf && sudo systemctl reload ssh
   ```
3. On the main PC, copy `tools\main-pc-browser.ps1` to a folder it can stay in. Check that `ssh <remote> true` works without a password, where `<remote>` is the ssh target Herdr uses for the remote. The key must have no passphrase, or be loaded in the Windows `ssh-agent` service, because the logon task has no terminal to ask. If Chrome is not in `Program Files`, add `-Chrome <path to chrome.exe>` to the command below. Then run this in PowerShell:
   ```powershell
   powershell -ExecutionPolicy Bypass -File main-pc-browser.ps1 -Server <remote> -Install
   ```
   It registers and starts the logon task "Herdr main PC browser". A Chrome window opens with an empty profile: log in there once to the sites agents need. `-Uninstall` removes the task and the tunnel.
   To use your everyday Brave (with its logins) instead, install with `-Brave`: it opens Brave with `--remote-debugging-port=9333` on its normal profile. If Brave is already open without that port, close it fully; the task starts it with the port and notes `brave-without-port` in `%LOCALAPPDATA%\HerdrBrowser\main-pc-browser.log` until then. Anything on the remote can then drive all your Brave tabs and logins.
4. Check from the remote: `curl -s http://127.0.0.1:9333/json/version` prints the Chrome version and a `ws://127.0.0.1:9333/...` URL.

While the main PC is off or asleep, browser-use on the remote fails at once with "BU_CDP_URL=http://127.0.0.1:9333 refused the connection". While the tunnel is up, any program on the remote can drive that Chrome, so log in there only to what agents need.

## Repository layout

```
dg-inbox/
  mods/dg-inbox/   main.js, mod.json, ...
  tests/           the mod's tests
  README.md        what it does
  RECIPE.md        brief an agent can rebuild it from
  preview.png
tools/             Tasks scheduler, fork checks, preview tooling, main PC browser tunnel (not mods)
install.sh
```

## Keeping forks in sync

`forks.json` lists the mods forked from Herdr's own. After a Herdr update:

```sh
tools/check-forks.sh                 # forks whose upstream mod changed
# diff ~/.config/herdr-app/mods/<upstream>/main.js against <fork>/mods/<fork>/main.js, merge, then:
tools/check-forks.sh --sync <fork>   # or: --sync all
```

## Development

```sh
bun test */tests/                      # JS tests, of every mod (or one: bun test dg-inbox/tests)
cd tools/tasks && bun test             # scheduler tests
herdr-app check <name>/mods/<name>     # load a mod once
uv run tools/crop.py <mod> shot.png    # crop a full-window shot into <name>/preview.png
```

### Previews without real data

`tools/demo/` runs Herdr in a throwaway fake home (`/dev/shm/fh`) and its own herdr-core session (`HC_SESSION=demo`), with mock projects, agents, PRs, skills and usage, so previews never show real data:

```sh
tools/demo/setup.sh      # build the fake home
tools/demo/run.sh &      # open the demo window
tools/demo/populate.sh   # mock spaces, tabs and agents
tools/demo/shoot.sh      # shoot and crop every preview (or: shoot.sh <mod>...)
```

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
