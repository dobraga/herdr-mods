# herdr-mods

Run all your projects, agents, files, Git changes and pull requests from one [Herdr](https://herdr.dev) window, with mods you can install one at a time.

![The workbench layout with the Rail preset: spaces in folders, agents by urgency, an icon rail with a side bar and a status bar](dg-workbench-layout/preview.png)

**What you get.** One layout, `dg-workbench-layout`, whose parts you place in Settings > Style > Layout: the nav as a left rail, a right rail, a strip in the tab bar or off; Git, Tasks, Inbox and Skills in the left side bar, the right panel or (Skills, Dashboard, Usage) a page tab; the agents list as Spaces or as the Chat list. You start from one of the presets Workbench, Rail and Chat: Workbench (Spaces on the left, the tools in a right panel, the nav as a strip in the tab bar), Rail (an icon rail that switches a resizable side bar with spaces in folders, every running agent ranked by urgency, Files, Git, Tasks and Inbox, with Dashboard, Usage and Skills as closable page tabs) and Chat (an icon bar, your agents listed by project (`dg-herd`) and the agent's own terminal in the centre). Every placement adds a file viewer and editor and a status bar with branch, PR and CI state.

[Install](#install) · [The layout](#the-layout) · [Mods](#whats-here) · [Tour](#the-tour) · [Development](#development)

## What's here

Each mod is a top-level folder with a `README.md` (everything it does), a `RECIPE.md` (a brief an agent can rebuild it from) and, where the demo shoots one, a `preview.png`. `dg-workbench-layout` is a layout, not a mod.

| Mod | In short |
|---|---|
| [`dg-spaces`](dg-spaces/README.md) | Group your spaces into colored folders and filter them by profile |
| [`dg-agents`](dg-agents/README.md) | See every running agent and which one needs you |
| [`dg-inbox`](dg-inbox/README.md) | One ranked list of everything that needs you |
| [`dg-notes`](dg-notes/README.md) | Per-space raw Markdown notes in the sidebar, with auto-save and one-click File View opening |
| [`dg-files`](dg-files/README.md) | Browse the folder you work in as a tree beside your terminals |
| [`dg-file-view`](dg-file-view/README.md) | Open any file in Herdr and see it the right way |
| [`dg-file-picker`](dg-file-picker/README.md) | Quick Open popup (`Ctrl+P`): fuzzy-find files or browse paths on disk |
| [`dg-changes`](dg-changes/README.md) | Stage, commit and push your Git changes without leaving Herdr |
| [`dg-prs`](dg-prs/README.md) | Every open pull request you care about, one click from your code |
| [`dg-skills`](dg-skills/README.md) | See every skill, MCP server and plugin your agents have here |
| [`dg-tasks`](dg-tasks/README.md) | Run and schedule the work of your project from one panel |
| [`dg-tabs`](dg-tabs/README.md) | See every tab and what its agent is doing |
| [`dg-herd`](dg-herd/README.md) | Your agents by project in a Chat list, with the active agent's header above its terminal |
| [`dg-nav`](dg-nav/README.md) | Switch panels and open full pages from one slim icon column |
| [`dg-usage`](dg-usage/README.md) | See your plan limits and what Claude sessions cost |
| [`dg-dashboard`](dg-dashboard/README.md) | Read every agent's conversation and answer it from one chat page |
| [`dg-new-tab`](dg-new-tab/README.md) | Start a terminal or any agent with one keystroke |
| [`dg-new-menu`](dg-new-menu/README.md) | A short plus menu with only the agents you have installed |
| [`dg-status-bar`](dg-status-bar/README.md) | Branch, agents, usage and system load in one bottom bar |
| [`dg-ports`](dg-ports/README.md) | A plug button at the right end of the status bar that counts the TCP ports your spaces are listening on. Click it for a popup that lists them by space, with Open in browser and Stop on every row |
| [`dg-workspace-chrome`](dg-workspace-chrome/README.md) | Search, settings and a collapse toggle at the edges of your sidebar |
| [`dg-settings`](dg-settings/README.md) | Every mod setting in one dialog that saves as you click |
| [`dg-desktop-toast`](dg-desktop-toast/README.md) | Desktop alerts from Herdr while you work in another app |
| [`dg-session-restore`](dg-session-restore/README.md) | Get your Claude conversations back after a restart |
| [`dg-workbench-layout`](dg-workbench-layout/README.md) | Spaces, agents, files and git beside your terminals |

Eight are modified forks of Herdr's own mods (Apache-2.0, see [NOTICE](NOTICE)). Mods work together through shared state; each recipe lists what it assumes.
The diff view in `dg-file-view` is adapted from [herdr-powertools](https://github.com/stefanoginella/herdr-powertools) (Apache-2.0, see [NOTICE](NOTICE)).
The commit history in `dg-changes` is adapted from the `git-panel` package of [herdr-powertools](https://github.com/stefanoginella/herdr-powertools) (Apache-2.0, see [NOTICE](NOTICE)).

## The tour

### Rail, side bar and pages

**The rail picks the side bar; pages open as tabs.** The icon rail (`dg-nav`) lists Spaces, Files, Git, Tasks and Inbox, then Dashboard, Usage and Skills, then Settings and Add machine. Git has Changes, History and PRs chips; the Git icon and the PRs chip show a pin for PRs that need attention, and the Spaces icon shows a pin for agents that are blocked or finished-unseen. A side item shows its panel in the resizable side bar; clicking the current side icon again collapses the side bar. Dashboard, Usage and Skills open as page tabs in the tab bar over the main area, so the side bar and the Inbox stay visible. × or `ctrl-w` closes the page in front, and opening a page that is already open focuses its tab. Terminals show when no page is shown, and your terminals keep running under a page. Keys `ctrl-space 1` to `ctrl-space 8` pick Spaces, Files, Git, Tasks, Inbox, Dashboard, Usage and Skills in that order, `ctrl-space 9` opens Git on the PRs chip, and `ctrl-space 0` toggles the side bar. Alerts sit at the top of the Inbox panel. [More](dg-nav/README.md)

![dg-nav](dg-nav/preview.png)

### Spaces and agents

**Projects in folders.** `dg-spaces` groups spaces in colored folders and profiles, and pins spaces to the top or into sections of your own; `dg-agents` lists every running agent under it, by urgency (Needs you, Done, Working, Idle), with up to three alert cards for a usage window at critical, low disk, or an agent that has waited too long.

![dg-spaces](dg-spaces/preview.png)
![dg-agents](dg-agents/preview.png)

### Changes and pull requests

**Files, changes, history and PRs of the folder.** The Changes view (`dg-changes`) browses the folder's files in its Files tab, separates staged from unstaged and shows the commit graph (click a commit's file for its diff). The PRs view (`dg-prs`) lists GitHub and Bitbucket Cloud pull requests across profiles. The lazy file tree's icons come from `dg-files`, Quick Open (`dg-file-picker`, `Ctrl+P`) pops up to find a file, and `dg-file-view` opens it as editor, Markdown, image, audio, video, PDF or git diff.

![dg-changes](dg-changes/preview.png)
![dg-prs](dg-prs/preview.png)
![dg-file-picker](dg-file-picker/preview.png)
![dg-file-view](dg-file-view/preview.png)

### Tasks and inbox

**What runs on a schedule, and what needs you.** `dg-tasks` runs scripts and scheduled tasks. `dg-inbox` is one ranked list of blocked or finished agents, PR alerts and task runs, with ask cards to answer a waiting agent from the list. [More](dg-inbox/README.md)

![dg-tasks](dg-tasks/preview.png)
![dg-inbox](dg-inbox/preview.png)

### Dashboard

**Your agents as a chat.** `dg-dashboard` lists your projects on the left, each with its agents, the last answer, the time in its current state and a count of unread answers. Click one to read the agent's conversation as bubbles and to message it; a message is typed into the agent's terminal, except when the agent is waiting for you. [More](dg-dashboard/README.md)

![dg-dashboard](dg-dashboard/preview.png)

### Usage and skills

**How much of your plans you have used, and what it cost.** `dg-usage` shows plan limits as bars with a pace tick, and Claude Code token use and estimated cost from your local session logs. `dg-skills` inventories skills, MCP servers and plugins, and each global skill shows its load count and an estimated cost over 30 days.

![dg-usage](dg-usage/preview.png)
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
![dg-session-restore](dg-session-restore/preview.png)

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

The mods are built for [dg-workbench-layout](dg-workbench-layout/README.md). After `./install.sh --setup`, pick `dg-workbench-layout` in Herdr's own Settings, on its Look page (Ctrl+, then Native settings). `./install.sh --setup` copies that one layout (a copy, because Settings > Style > Layout rewrites it; it never overwrites a file of yours) and moves the old `-rail` and `-chat` layouts aside. If you already have a `keys.json`, merge `dg-workbench-layout/keys.json` into it by hand. `tools/sync-layout.sh` generates the layout from `dg-nav/mods/dg-nav/compose.js` and builds the keys from `setup/keys.json`, which the dotfiles repo owns (`tools/sync-setup.sh` copies it).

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

### Chat placement

The Chat preset is a 44 px icon bar (`dg-nav`, with a server switcher at the bottom), a left panel with your agents grouped by project (`dg-herd`, plus Git, PRs and Tasks), and in the centre a header for the active agent (`dg-herd`), the tab bar and the agent's real terminal pane, with the status bar and Ports under it. The tab bar's + opens the new-agent popover of `dg-herd`. Keys: `ctrl-space 1` opens the home list in every placement, `ctrl-tab` and `ctrl-shift-tab` switch tabs, `ctrl-p` is Quick Open. Pick it as the List and Header in Settings > Style > Layout.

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
uv run tools/slides/render.py          # turn full-window shots into 1920x1080 <name>/preview.png slides
```

### Previews without real data

`tools/demo/` runs Herdr in a throwaway fake home (`/dev/shm/fh`) and its own herdr-core session (`HC_SESSION=demo`), with mock projects, agents, PRs, skills and usage, so previews never show real data:

```sh
ZOOM=2.0 tools/demo/setup.sh   # build the fake home (2x zoom for slide shots)
tools/demo/run.sh &            # open the demo window
tools/demo/populate.sh         # mock spaces, tabs and agents
OUT=/dev/shm/slideshots tools/demo/shoot.sh        # full-window shots (or: shoot.sh <mod>...)
uv run tools/slides/render.py                      # turn the shots into 1920x1080 <mod>/preview.png slides
```

`CROP=1 tools/demo/shoot.sh` crops a plain screenshot into `<mod>/preview.png` instead. The slide text lives in `tools/slides/slides.json`.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
