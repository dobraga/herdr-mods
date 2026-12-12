# Status bar

Branch, agents, usage and system load in one bottom bar.

![Status bar: branch and PR chip, agent count, usage rings and system stats](preview.png)

You should not have to open three tools to learn whether an agent is stuck or a limit is close. The status bar sits at the bottom of the window and shows your branch, how many agents run and how many need you, your subscription usage and the load on the machine. Hover any item for a detail card; click to pin it.

## Highlights

- **Usage rings at a glance.** Claude Code 5h and 7d limits fill as rings; hover for the card with per-model limits.
- **Know when an agent needs you.** The bar counts your agents and adds "needs you" when one is blocked.
- **Branch and PR chip with CI.** The open PR for your branch shows its CI state and review mark.
- **Live system strip.** CPU, memory, disk, GPU and network, with sparklines and top processes on hover.
- **Now-playing pill.** Skip, pause, seek and set volume from its hover card.

Derived from Herdr's workspace-status mod (Apache-2.0), see [NOTICE](../NOTICE).

## Quick start

1. Install the mod (see below), together with `dg-prs` if you want the PR parts.
2. Mount `dg-status-bar` in a layout block (this mod has no slot of its own).
3. Open Herdr: the bar appears. With Claude Code credentials present, the `5h` / `7d` usage rings fill in; hover them to open the Subscription Usage card.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-status-bar

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-status-bar
./install.sh dg-prs
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod's `place` is `none`, so the layout has to mount it. Add a block at the bottom of your layout (the author's layout uses a 28px-high block):

```json
{ "id": "status", "type": "block", "size": { "px": 28 }, "content": { "mod": "dg-status-bar" } }
```

</details>

## Usage

- **Bar:** computer (or remote machine), branch, "N agents" (with "K needs you" when an agent is blocked), usage pill, PRs button, system pill, media pill, palette hint.
- **Machine:** pick a machine in the Spaces dropdown and the system stats, usage pill and agent count show that machine; media stays on this computer.
- **Usage:** hover to open the card (5h session, 7d weekly, per-model limits, Claude Code, Antigravity and OpenCode); click to pin, click again to close; the card ends with a "Usage page →" link that opens the Usage view. Refresh is automatic every 3 minutes. The bar also publishes `status.signals` (usage windows with their pace level, and free disk sampled every 10 minutes) for the alert cards at the top of the Inbox.
- **System:** hover for sparklines and top processes (CPU, memory, Herdr memory, disk, GPU, network).
- **Media:** prev / play-pause / next buttons, a seek bar and volume in the card.
- **PRs:** click the PR chip or the PRs button (tooltip "Open Pull Requests") to open the PRs side panel through the icon rail (`dg-nav`); new PR events arrive as toasts. It also publishes `prs.count` (`{attention, review, failingCi, changesRequested}`: the PRs that need you in the active profile, a PR counted once), the red pin on the Git rail item and the PRs chip.
- **Settings:** a JSON file at `<appHome>/data/workspace-status-usage/settings.json`, re-read on each refresh. Keys include `style` (`ring`, `bar`, `text`), `warn`, `critical`, `colorMode` (`threshold`, `pace`), `showReset`, per-item switches such as `showSystem`, `showMedia`, `showPrs`, and `showBattery`, and `sysInterval` / `diskInterval`.
- **Saved settings:** the file path and key names are unchanged. Only an explicit `false` turns a segment off; a missing, `"false"`, `0` or `null` value keeps it on. Saved keys this version does not know (for example from a segment that is not loaded) are kept when Settings saves.
- **Not pluggable yet:** herdr memory, disk and network (inline in the System pill and card), computer, branch, agents, PRs and media. CPU, memory, GPU and battery are segments; see [RECIPE.md](RECIPE.md#status-bar-segments) to add one.

## Requirements

- **Network:** sends your Claude Code OAuth token to `api.anthropic.com`, and the OpenCode token (read from the local server) to `opencode.ai` for the member's Go usage. The PR helper talks to GitHub / Bitbucket.
- **Reads outside its folder:** `~/.claude/.credentials.json` (or the macOS Keychain entry), `~/.cache/agy-statusline/quota.json`, `~/.cache/herdr-statusline/`, `/proc`, and home-folder sizes via `du`. It creates `~/.cache/herdr-statusline/`.
- **Remote machines:** the PR chip and counts follow the machine chosen in the Spaces dropdown; the PR sync runs there (needs `python3`, and `gh` for GitHub logins).
- **Programs it runs:** `git`, `python3` (runs `dg-prs`'s `forge-helper.py`), `agy`, `opencode`, `ps`, `df`, `du`, `uptime`, `top`, `nvidia-smi`, `busctl` and `wpctl` (Linux), `nowplaying-cli` (macOS). Optional ones simply hide their part.
- **Sibling mods:** `dg-prs` for the PR chip, counts and toasts; `dg-settings` to edit settings; `dg-spaces` for the PR profile. It needs `dg-nav` for the PR links, and the `media-card` icons for media button icons.

See [RECIPE.md](RECIPE.md) for how it is built.
