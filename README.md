# herdr-mods

Keep your projects, agents, files, Git changes and pull requests in one [Herdr](https://herdr.dev) window. Install the whole workbench or pick the mods you need.

![The left-rail layout (dg-workbench-layout-rail): spaces in folders, agents by urgency, an icon rail with a side bar and a status bar](dg-workbench-layout/preview.png)

**What you get.** The default layout, `dg-workbench-layout`, keeps Spaces on the left and puts the tools in a right panel (Skills included) with the nav as a strip in the tab bar. The left-rail layout, `dg-workbench-layout-rail`, has an icon rail that switches a resizable side bar (spaces in folders, every running agent ranked by urgency, Files, Git, Tasks and Inbox), and Dashboard, Usage and Skills that open as closable page tabs in the tab bar. Also a file viewer and editor, and a status bar with branch, PR and CI state.

[Install](#install) · [The layout](#the-layout) · [Mods](#whats-here) · [Tour](#the-tour) · [Development](#development)

## What's here

Each mod is a top-level folder with a `README.md` (everything it does), a `RECIPE.md` (a brief an agent can rebuild it from) and, where the demo shoots one, a `preview.png`. `dg-workbench-layout` is a layout, not a mod.

| Mod | In short |
|---|---|
| [`dg-spaces`](dg-spaces/README.md) | The sidebar's spaces, rebuilt around folders and profiles |
| [`dg-agents`](dg-agents/README.md) | Every running agent, grouped by space or sorted by urgency |
| [`dg-inbox`](dg-inbox/README.md) | One ranked list of what needs you: blocked agents, PR alerts, task runs, ask cards |
| [`dg-files`](dg-files/README.md) | Icons and the tab menu of the file tree (the tree itself is the Files tab of `dg-changes`) |
| [`dg-file-view`](dg-file-view/README.md) | One tab per file: code editor, Markdown, image, audio, video, PDF, git diff |
| [`dg-changes`](dg-changes/README.md) | Files, Git changes and commit history of the active space: a file tree, changes staged apart from unstaged, and a commit history with a lane graph |
| [`dg-prs`](dg-prs/README.md) | Your open GitHub and Bitbucket Cloud pull requests across profiles |
| [`dg-skills`](dg-skills/README.md) | Skills, MCP servers and plugins configured for the folder (Claude, Antigravity, Codex, Gemini) |
| [`dg-tasks`](dg-tasks/README.md) | Scripts and scheduled tasks for the folder (needs the scheduler) |
| [`dg-tabs`](dg-tabs/README.md) | The top tab bar |
| [`dg-nav`](dg-nav/README.md) | The icon rail: side items (Spaces, Files, Git, Tasks, Inbox) pick the side bar's panel, and page items (Dashboard, Usage, Skills) open as page tabs in the tab bar |
| [`dg-usage`](dg-usage/README.md) | A full page of plan limits and Claude Code token use and cost, by day, space, session, model or skill |
| [`dg-dashboard`](dg-dashboard/README.md) | A chat view of your agents: projects on the left, each agent's conversation and a message box on the right |
| [`dg-new-tab`](dg-new-tab/README.md) · [`dg-new-menu`](dg-new-menu/README.md) | The new-tab dialog and the "+" menu |
| [`dg-status-bar`](dg-status-bar/README.md) | Bottom bar: branch, PR and CI, agents, usage, load |
| [`dg-ports`](dg-ports/README.md) | A plug button in the status bar counting the ports your spaces listen on; its popup opens or stops them |
| [`dg-workspace-chrome`](dg-workspace-chrome/README.md) | The strip at the top of the sidebar and its Settings footer |
| [`dg-settings`](dg-settings/README.md) | A modal Settings with a section list for these mods; Herdr's own settings open from its Native settings entry |
| [`dg-desktop-toast`](dg-desktop-toast/README.md) | A replacement for Herdr's notification toast |
| [`dg-session-restore`](dg-session-restore/README.md) | Offers to resume Claude sessions after a restart |
| [`dg-workbench-layout`](dg-workbench-layout/README.md) | The layout that puts them all together |

Eight are modified forks of Herdr's own mods (Apache-2.0, see [NOTICE](NOTICE)). Mods work together through shared state; each recipe lists what it assumes.
The diff view in `dg-file-view` is adapted from [herdr-powertools](https://github.com/stefanoginella/herdr-powertools) (Apache-2.0, see [NOTICE](NOTICE)).
The commit history in `dg-changes` is adapted from the `git-panel` package of [herdr-powertools](https://github.com/stefanoginella/herdr-powertools) (Apache-2.0, see [NOTICE](NOTICE)).

## The tour

### Rail, side bar and pages

**The rail picks the side bar; pages open as tabs.** The icon rail (`dg-nav`) lists Spaces, Files, Git, Tasks and Inbox, then Dashboard, Usage and Skills, then Settings and Add machine. Git has Changes, History and PRs chips; the Git icon and the PRs chip show a pin for PRs that need attention, and the Spaces icon shows a pin for agents that are blocked or finished-unseen. A side item shows its panel in the resizable side bar; clicking the current side icon again collapses the side bar. Dashboard, Usage and Skills open as page tabs in the tab bar over the main area, so the side bar and the Inbox stay visible. × or `ctrl-w` closes the page in front, and opening a page that is already open focuses its tab. Terminals show when no page is shown, and your terminals keep running under a page. Keys `ctrl-space 1` to `ctrl-space 8` pick Spaces, Files, Git, Tasks, Inbox, Dashboard, Usage and Skills in that order, `ctrl-space 9` opens Git on the PRs chip, and `ctrl-space 0` toggles the side bar. Alerts sit at the top of the Inbox panel. [More](dg-nav/README.md)

### Spaces and agents

**Projects in folders.** `dg-spaces` groups spaces in colored folders and profiles, and pins spaces to the top or into sections of your own; `dg-agents` lists every running agent under it, by urgency (Needs you, Done, Working, Idle), with up to three alert cards for a usage window at critical, low disk, or an agent that has waited too long.

![dg-spaces](dg-spaces/preview.png)
![dg-agents](dg-agents/preview.png)

### Changes and pull requests

**Files, changes, history and PRs of the folder.** The Changes view (`dg-changes`) browses the folder's files in its Files tab, separates staged from unstaged and shows the commit graph (click a commit's file for its diff). The PRs view (`dg-prs`) lists GitHub and Bitbucket Cloud pull requests across profiles. The lazy file tree's icons come from `dg-files`, Go to file (Ctrl+P) in the Files tab finds a file, and `dg-file-view` opens it as editor, Markdown, image, audio, video, PDF or git diff.

![dg-changes](dg-changes/preview.png)
![dg-prs](dg-prs/preview.png)
![dg-file-view](dg-file-view/preview.png)

### Tasks and inbox

**What runs on a schedule, and what needs you.** `dg-tasks` runs scripts and scheduled tasks. `dg-inbox` is one ranked list of blocked or finished agents, PR alerts and task runs, with ask cards to answer a waiting agent from the list. [More](dg-inbox/README.md)

![dg-tasks](dg-tasks/preview.png)
![dg-inbox](dg-inbox/preview.png)

### Dashboard

**Your agents as a chat.** `dg-dashboard` lists your projects on the left, each with its agents, the last answer, the time in its current state and a count of unread answers. Click one to read the agent's conversation as bubbles and to message it; a message is typed into the agent's terminal, except when the agent is waiting for you. [More](dg-dashboard/README.md)

### Usage and skills

**How much of your plans you have used, and what it cost.** `dg-usage` shows plan limits as bars with a pace tick, and Claude Code token use and estimated cost from your local session logs. `dg-skills` inventories skills, MCP servers and plugins, and each global skill shows its load count and an estimated cost over 30 days.

![dg-skills](dg-skills/preview.png)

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
./install.sh --check         # list mods not linked and dead links
./install.sh --uninstall     # remove the links and the scheduler service
```

Mods (`<name>/mods/<name>/`) are symlinked into `~/.config/herdr-app/mods/`, so `git pull` updates them. A real folder with the same name is moved to `~/.config/herdr-app/.backups/mods/`.

### The layout

The mods are built for [dg-workbench-layout](dg-workbench-layout/README.md). After `./install.sh --setup`, pick `dg-workbench-layout` in Herdr's own Settings, on its Look page (Ctrl+, then Native settings). `./install.sh --setup` also links `dg-workbench-layout-rail` (an icon rail with a side bar); `dg-workbench-layout` (Spaces on the left, the tools in a right panel) is the default and Settings > Style > Layout switches between them. If you already have a `keys.json`, merge `dg-workbench-layout/keys.json` into it by hand. `setup/` and `tools/sync-layout.sh` keep that folder in step with the dotfiles repo, which owns the default layout and `keys.json` (the rail layout lives in this repo).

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

## Repository layout

```
dg-inbox/
  mods/dg-inbox/   main.js, mod.json, ...
  tests/           the mod's tests
  README.md        what it does
  RECIPE.md        brief an agent can rebuild it from
  preview.png
tools/             Tasks scheduler, fork checks, preview tooling (not mods)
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
