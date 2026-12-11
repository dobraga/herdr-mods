# Workspace Status Usage

A status bar along the bottom of the window (a chrome-colored strip with a top border). On the left it shows the computer name, git branch (with a PR chip when the branch has an open PR), the agent count, subscription usage for Claude Code, Antigravity and OpenCode as tiny rings/bars, a pull-requests button and a live CPU/memory/disk/GPU/network strip. On the right sit a now-playing media pill and the command-palette key hint. Hovering the usage, system and media items opens a card; clicking pins it.

![Workspace Status Usage](preview.png)

Derived from Herdr's workspace-status mod (Apache-2.0), see ../NOTICE.

## What you see

One full-size row, `px 14`, `gap 16`, items centered, background `t.chrome`, 1px top border `t.border`, text 11.8px `t.muted`. Left to right:

1. **Computer:** `monitor` icon + "This computer", or `server` icon + the remote machine name (icons from the shipped `workspace-chrome` mod).
2. **Branch:** `branch` icon + branch name. If the branch has an open PR: a chip (`t.raised` background, 1px border) with `#<number>`, then `✓ CI` (green, `ansi2`), `✕ CI` (red, `ansi1`) or `● CI` (`t.working`), then `✓ <approvals>` or `! chg` (changes requested, red).
3. **Agents:** a 6px dot (`t.dim`) + "N agents" (only the agents of the machine picked in the spaces dropdown, `space-folders.machine`), plus "· K needs you" in `t.blocked` when any agent is blocked.
4. **Usage pill:** brand icon (`claude` 13px, `agy` 10px, `opencode` 11px) then items separated by `·`. Each item is a label colored by severity, plus a gauge (default a 12px ring in 5% steps; alternatives a 26x4 bar with a 1px pace tick, or text only) and optionally `↻<reset>` (e.g. `↻6d`) in 10.5px `t.dim`.
   - Claude focused: `Ctx NN%`, `5h NN%`, `7d NN%`. Antigravity focused: `Ctx`, `5h`, `W` for the model's quota group. OpenCode focused: `Ctx` (if present), `5h`, `W`, `M` (`<1%` when the member's allowance is below a whole percent). None focused: Claude `5h`/`7d`, Antigravity worst-case `5h`/`W`, then OpenCode `5h`/`W` (when signed in).
5. **PRs button:** 6px dot (working / red if failing CI or changes requested / `t.blocked` if reviews are waiting / green if configured / dim) + "PRs" + a count (`<mine> · <n> rev` when reviews are waiting, else the total).
6. **System pill:** per metric an icon (13px, `t.dim`) and a fixed-width value: CPU %, memory %, Herdr memory (`1.2G`), disk %, GPU % (only if an NVIDIA GPU answers), network `down/up` rate (`1.2M/340K`). Percent colors: >= critical red, >= warn `t.blocked`, else `t.muted`. Numbers use figure-space padding so the row does not jitter.
7. A flexible spacer, then the **media pill** (this computer only, and only while a player exists): prev/play-pause/next 12px buttons and `Title · Artist` truncated to 30 chars.
8. **Palette hint** at the far right, `t.dim`: the real `app.palette` key rendered like `Ctrl+Shift+P  commands` (mac glyphs on macOS), or just "commands" when unbound.

Cards (anchored `top_center` popups, `t.popover` background, 10px radius, shadow, 12px lift above the bar):
- **Subscription Usage** (356px wide): header with "pinned" badge, Refresh and close; a Claude Code section (tier badge, `5h session` and `7d weekly` meters 310x5 with `resets 3d 2h` text, `NN% used`, a pace tick, scoped weekly model limits, "Extra usage used / limit"); an Antigravity section with one block per model group, 5h first; an OpenCode section (`Go` / `Go Teams` / `Go Plus` badge, `5h rolling`, `Weekly`, `Monthly` meters with one decimal below 10%, plus any Console budgets). Footer "Updated 3m ago / Click status bar to pin".
- **System** (two cards per row, 282px columns): CPU (60-sample area sparkline, cores + load average, top 5 processes), Memory (used/total, swap, top 5 by RSS), Herdr (memory of Herdr and everything it runs, split by Claude sessions / other agents / chat hosts / Herdr app / shells / other), Disk (used/total, free, top folders under `$HOME`), GPU (util sparkline, VRAM, temperature), Network (down and up sparklines).
- **Media** (340px): art (or brand icon), title/artist, close, seek bar (316px, click to seek), times, prev/play-pause/next, volume -/+ with percent when volume is known.

## How it behaves

- **Agent status:** only `blocked` is shown: the "needs you" text turns `t.blocked`. The count of all agents is always shown. Working/done/idle are not distinguished here.
- **Usage pill** hover opens the card (and refreshes if data is older than 60s); leaving closes it after 260ms unless pinned; click pins; click again unpins and closes. Same pattern for the system and media pills. A 500ms safety timer closes an unpinned card when the mouse is outside both pill and card.
- **Usage refresh:** at start, every 3 minutes, on card hover when stale, and when `shared("usage.refreshReq")` changes. On error the last good data is kept. The pill brand icon turns `t.working` while loading.
- **Colors:** `colorMode: "pace"` (default) compares usage with how much of the window has elapsed (warn above the tick, red 15 points above it or at 90%); `"threshold"` uses `warn` (60) and `critical` (90). Context percent uses `ctxWarn`/`ctxCritical`.
- **Context percent** comes from `~/.cache/herdr-statusline/<terminal>.json` (`agent`, `ctx_pct`, `model`, `updated_at`), re-read when that folder changes, every 3s, and when focus moves. A focused chat pane resolves to the hidden terminal hosting its agent. OpenCode has no statusline script: its `Ctx` comes from the terminal's `ses_…` report plus `GET /api/experimental/session/<ses>/context/usage` (`estimatedTotal / window.limit`), polled every 10s while it is focused.
- **Machine:** system stats, usage and the agent count follow `shared("space-folders.machine")` (empty is this computer): sampling and usage credentials/quota/`agy`/`opencode` run on that machine through `{ on }` (`machine-env.js`; the platform comes from `uname -s`, cached per machine; CPU deltas reset on a switch); the Anthropic fetch still runs here; `usage.data.machine` marks whose data it is and a mismatch triggers a refresh. Media, branch, PR and computer segments stay on this computer.
- **System sampling:** every `sysInterval` seconds (2/3/5/10, default 3), every 1.4s while the card is open. Sampling runs only while Herdr is the active window; after a failed sample (no CPU, memory or disk) it waits 2^n × the interval, at most 5 min, and keeps the last figures. Process/disk detail is read only while the card is open. The folder scan (`du`) runs at most once per `diskInterval` minutes (5/10/30/60) while the card is open and shows "Scanning folders…".
- **PR sync machine:** the sync follows `space-folders.machine`: `forge-helper.py sync` runs on that machine through `machine-io.js` (staged once per content hash on a remote, needs `python3` there). `forge.state.machine` tags the result (missing = this computer), `forge.state` is cleared when the machine changes, a failure writes an empty state with `helperError`, and each `forge.notifs[].machine` records where the PR event came from.
- **PR sync:** 1.5s after start, then every `forge.state.pollIntervalSec` (default 90s), and when `shared("forge.refreshReq")` changes. New events from the helper become toasts (`notify`, action `workspace-status-usage.open-pr:<prKey>`) and are prepended to `forge.notifs` (max 50). Clicking the PR chip, the PRs button or such a toast runs `dg-nav.view:prs`.
- **Branch** comes from the space or its panes; otherwise `git rev-parse --abbrev-ref HEAD` is run in the space's cwd (on the remote machine if any).
- **Media:** polled every 2s. Linux: MPRIS over `busctl --user`; macOS: `nowplaying-cli`. A playing player beats a paused one; no player hides the pill. Commands go through `shared("media.cmdReq")`. Volume falls back to `wpctl set-volume @DEFAULT_AUDIO_SINK@`.
- **Settings** (JSON, defaults in `usage-settings.js`) are re-read on each refresh: `style` ring|bar|text, `warn`, `critical`, `showReset`, `showPace`, `colorMode`, `showPercent`, `ctxWarn`, `ctxCritical`, per-item `showComputer/Branch/Agents/Prs/System/Cpu/Mem/Herdr/Disk/Gpu/Net/Battery/Usage/Media/Procs/Spark`, `sysInterval`, `diskInterval`, `diskTop` (3/5/10). The effective config is also published as `shared("usage.settings")` and merged live on render.

## Status bar segments

Segments are the pluggable meters. Each one is a module in `mods/dg-status-bar/segments/<id>.js` (default export), and `segments/index.js` holds the ordered `REGISTRY`. Today: `cpu`, `mem`, `gpu`, `battery` (group `system`) and `usage` (group `item`).

Contract (all fields optional except `id`, `key`, `group`, `order`, `title`, `about`, `defaultOn`):
- `id`: unique name. `key`: the saved settings key (`showCpu`, `showGpu`, ...), unique and present in `defaults()`. Never rename a key that users have saved.
- `group`: `"system"` puts the segment in the System monitor pill and card, gated by `showSystem`, and makes `readStats` sample it. `"item"` is not looped over by the system pill; `usage` is still mounted directly by `main.js`.
- `order`: sort position. System gaps are reserved for the inline items (herdr 30, disk 40, net 70).
- `sample(env, prev)`: returns this segment's slice of the snapshot, merged into `s` with `Object.assign`. `env` is `{ mac, exec, readTextFile, herdr, segments }`. Keep slice keys clear of `at`, `net`, `disk`, `herdr`, `down`, `up`.
- `pill(s, t, ui)`: element, or `null` to show nothing. `card(s, t, hist, detail, ui)`: section element, or `null`. `hist` holds sparkline history, `detail` the on-demand processes and cores.
- `settings`: sub-setting descriptors, each `{ key, kind, title, about, default }` plus:
  - `toggle`: boolean.
  - `choice`: `options: [{ value, label }]`.
  - `stepper`: number with `min`, `max`, `step`, `unit`, and optional `before` / `after` (another key, kept 5 points apart, e.g. warn before critical).

  `describe()` drops the functions and publishes the rest as `status.segments`. `dg-settings` builds its rows from that list, so a descriptor's `key` is saved in `settings.json` like a segment key.

Render kit: `pill` gets `ui` as its third argument and `card` as its fifth. `ui` is built in `sys-card.js` and has `div, svg, h_flex, v_flex, cfg, pctColor, pillPct, bar, spark, head, procs, section`. Segment files must not import `gpui-kit` (or `gpui-base`), so they load in `usage-settings.js` and the tests. Pure helpers such as `sysstats.js` are fine.

### Add a segment

1. Copy `segments/gpu.js` to `segments/<id>.js` and set `id`, `key` (a new `showX`), `order`, `title`, `about`, `defaultOn`, `sample`, `pill` and `card`.
2. In `segments/index.js`, add `import x from "./x.js";` and `x` to the `REGISTRY` array. That is the only other file.
3. Nothing else needs wiring: `defaults()` and `applySettings` pick up the key, `readStats` samples it, the system pill and card loop over it, and the Settings tab shows a toggle (plus one row per `settings` descriptor) from `status.segments`.
4. Check with `cd ~/src/herdr-mods && bun test dg-status-bar dg-settings`, then restart Herdr and flip the toggle.

## Built from

Files (all in `mods/dg-status-bar/`):
- `mod.json`: `{ "place": "none", "cloned_from": { "name": "workspace-status", "version": "0.1.16" } }`. The bar is placed by the layout, not by the mod.
- `main.js`: the `WorkspaceStatusUsage` View (render, timers, forge sync, usage fetch, popups).
- `usage-card.js`, `sys-card.js`, `media-card.js`: pure element builders for the three cards. `sys-card.js` also builds the `ui` render kit.
- `usage-settings.js`: `cfg` defaults, `applySettings` (segment keys come from the registry), `usageColor`.
- `segments/`: one module per pluggable segment and `index.js` (the registry); see "Status bar segments" above.
- `sysstats.js`: parsers and `readStats`/`readDetail`/`readDiskTop` for Linux and macOS.
- `battery.js`: battery % and charging state (Linux `/sys/class/power_supply/BAT0|BAT1`, macOS `pmset -g batt`); `null` when the machine has no battery, which hides the segment.
- `media.js`: MPRIS / `nowplaying-cli` readers and commands.
- `opencode-usage.js`: `fetchOpencodeUsage`, `parseOpencodeUsage` and `parseOpencodeGoStatus`, querying `opencode api GET /api/experimental/usage/limits` (with `--standalone` fallback) for Console budgets and `opencode api GET /api/credential` + `https://opencode.ai/console/api/go/status` for the signed-in member's Go meters (Go Teams has one allowance per member; the public usage route reports the workspace's zeros).
- `agent-focus.js`: `resolveFocusedAgent`, maps the focused terminal or chat pane to `claude`, `agy`, or `opencode`.
- `icons/`: 9 small monochrome SVGs (`agy`, `claude`, `cpu`, `disk`, `gpu`, `herdr`, `memory`, `net`, `opencode`). `rings/`: `track.svg` + `arc-5.svg` ... `arc-100.svg` (5% steps) used for the ring gauge, tinted with `text_color`.

Shipped mods used (assets only): `workspace-chrome` (`server`, `monitor`, `branch` svgs), `pane` (`close.svg`). Also `media-card` (`mods/media-card/icons/*.svg`: `prev`, `next`, `play`, `pause`, `volume`, `volume-mute`, `spotify`, `music`), which is not shipped by Herdr and is not part of this repo.

Herdr API used: `spaces, agents, panes, terminals, focused, theme, run, window, keys, exec, readTextFile, watchFolder, home, appHome, notify, nextCommand, layout, shared, setShared, checking`; commands `run("app.palette")`, `run("dg-nav.view:prs")`; mod command `open-pr[:<prKey>]` via `nextCommand`; `Popup` from `gpui-base`.

Programs run (via `exec`): `git` (`config --get remote.origin.url`, `rev-parse --abbrev-ref HEAD`), `python3 ~/.config/herdr-app/mods/dg-prs/forge-helper.py sync` (on a remote: `sh -c` via `machine-io.js`), `agy -p /usage --output-format json`, `opencode api GET /api/experimental/usage/limits` and `/api/credential` (via `sh -c` with `--standalone` fallback), `security find-generic-password` (macOS Keychain fallback), `mkdir -p ~/.cache/herdr-statusline`, `busctl`, `wpctl`, `nowplaying-cli`, `nvidia-smi`, `ps`, `df`, `du`, `sh -c`, `getconf`, `uptime`, `top`, `vm_stat`, `sysctl`, `netstat`.

`shared()` keys:
- Written: `usage.data`, `usage.loading`, `usage.settings`, `usage.open|pinned|pillHovered|cardHovered`, `sys.stats|hist|detail|diskTop|diskScanning|open|pinned|pillHovered|cardHovered`, `media.state|open|pinned|hovered|cardHovered|cmdReq`, `forge.state`, `forge.loading`, `forge.notifs`, `forge.focusPrKey` (`{ key, seq }`), `prs.count` (`{ attention, review, failingCi, changesRequested }` from the pure `prAttention(forgeState, profile)` in `pr-attention.js`, published from `render` only when its JSON changed; `attention` is the number of distinct PRs with a review asked, failing CI or changes requested, the pin of the rail Git item and the PRs chip; the PR button's alert and review state come from the same `prTotals`), `status.signals` (`{ machine, usage: [{ label, pct, pace, level, reset }], disk: { free, total } | null, at }`, built by the pure `signals.js` after each usage refresh and each disk sample; the disk comes from `readDiskBytes` in `sysstats.js`, the `df` half of `readDetail`, every 10 minutes whether or not the popup is open). Read: `nav.view` (`{ id, side, collapsed, at }`, from `dg-nav`; the PRs button is highlighted while `side` is `prs` and the side bar is not collapsed).
- Read: `usage.refreshReq`, `forge.refreshReq`, `forge.state` (`pollIntervalSec`, `byBranch["<provider:owner/repo>::<branch>"]` with `key, number, title, ciState, reviewState, approvals`; `summaryByProfile[<profile>]` with `total, mine, review, failingCi, changesRequested, configured`), `space-folders.profile`.

Network: `fetch("https://api.anthropic.com/api/oauth/usage")` with the Claude Code OAuth access token (header `anthropic-beta: oauth-2025-04-20`). The PR helper talks to GitHub/Bitbucket.

Files read outside the mod folder: `~/.claude/.credentials.json`, `~/.cache/agy-statusline/quota.json`, `~/.cache/herdr-statusline/<terminal>.json` (folder watched), `<appHome>/data/workspace-status-usage/settings.json`, `/proc/stat`, `/proc/meminfo`, `/proc/net/dev`, `~/` (via `du`), `<appHome>/mods/dg-prs/forge-helper.py` (executed). Writes: only creates `~/.cache/herdr-statusline/`.

### Differences from upstream workspace-status

Upstream (0.1.16) is a ~30-line view: computer, branch, agent count, spacer, palette hint, with no settings, no popups and no network. This fork adds:
- Renamed class and mod `dg-status-bar`; `mod.json` keeps `place: none` and `cloned_from`.
- Per-item visibility, ring/bar/text style and thresholds from `data/workspace-status-usage/settings.json`.
- Claude and Antigravity subscription usage pill and card, pace ticks, context-percent from `herdr-statusline`.
- Focused-agent resolution (`agent-focus.js`), including chat-host terminals.
- Git branch fallback via `git`, PR chip, PRs button with summary, forge sync, toasts and `forge.*` shared state.
- System pill and card (`sysstats.js`, `sys-card.js`), including GPU, Herdr memory tree and top folders.
- Battery % in the system pill (`battery.js`, `showBattery`): amber at 30%, red at 15% while discharging, bolt icon while charging.
- Media pill and card (`media.js`, `media-card.js`).
- Click-to-pin popups with a hover safety timer; the palette hint gets a pointer cursor; the agent label is always "agents" (upstream pluralizes: "1 agent", "needs"/"need").

## Watch out

- `exec` goes through `exec-limit.js` (copy of dg-changes'): at most 3 at once per machine, busy refusals retried; a busy forge sync keeps the last PR state and retries on the next tick.
- **Reaches the network** (Anthropic OAuth usage endpoint with the person's Claude token, plus GitHub/Bitbucket via the PR helper) and **runs many programs** (see list). It **reads outside its folder**: Claude credentials, `~/.cache/*`, `/proc`, home directory sizes. Tell the person before adding it.
- Requires siblings and non-Herdr programs when you want the matching part: `dg-prs` (supplies `forge-helper.py`, which needs `python3`; without it the PR chip, PRs counts and toasts stay empty); `dg-settings` (writes the settings file and `usage.settings`, and sets `forge.refreshReq`); `dg-spaces` (sets `space-folders.profile`). `dg-nav` must be installed (it owns the views; PR links run `dg-nav.view:prs`), and `media-card` icons must exist or media button icons render blank. Optional: `agy` CLI, `nvidia-smi`, `busctl`/`wpctl` (Linux), `nowplaying-cli` (macOS), a statusline script writing `~/.cache/herdr-statusline/<terminal>.json` and `~/.cache/agy-statusline/quota.json`.
- Provided to siblings: `forge.state` (read by `dg-spaces`, `dg-tabs`, `dg-changes`), `forge.focusPrKey`, `usage.*`, `sys.*`, `media.*`. Without this mod those PR chips and badges go blank.
- `usage-card.js` loads `icons/claude.svg` and `icons/antigravity.svg` with a relative path, but the folder ships `claude.svg` and `agy.svg` only: the Antigravity header icon in the card is missing and the relative path may not resolve. Use `mods/dg-status-bar/icons/<name>.svg` like the rest of the code.
- The PR button, branch chip and toasts depend on `dg-nav` and its `prs` side panel existing; clicks do nothing otherwise.
- `usage-settings.js` header comment lists only five keys; the real list is in `cfg`.
- The `agy -p /usage` call has a 25s timeout and runs every 3 minutes; "not installed" (exit 127 or ENOENT) hides the Antigravity part. An expired Claude token shows "Claude OAuth token expired (run claude)"; the mod never refreshes the token.
- The token is read from `~/.claude/.credentials.json`, else the macOS Keychain entry "Claude Code-credentials". It is only sent to `api.anthropic.com`.
- Seeking uses click position inside a 316px bar; `e.x` and `e.bounds.x` must exist. macOS media has no volume or album art.
- Disk scan (`du -kx -d1 $HOME`, plus `~/Library` on macOS) can take tens of seconds (timeout 5 min). GPU polling stops after the first `nvidia-smi` failure.
- Under `checking()` (the `herdr-app check` dry run) no timers, exec or fetches run.
- Fixed widths (`w(30)`, `w(34)`, `w(62)`) assume digits are figure-space padded; do not switch to proportional padding.
- The media poll (busctl every 2 s) stops while the media pill is off or another app is in front.

## Done when

- `herdr-app check mods/dg-status-bar` passes.
- The bar shows computer, branch, "N agents" and the palette hint with the actual bound key; a blocked agent adds "· K needs you".
- With Claude credentials present, the usage pill shows `5h`/`7d` percents with ring gauges; hover opens the Subscription Usage card, click pins it, close or second click unpins.
- Setting `"style": "bar"` or `"text"` in `data/workspace-status-usage/settings.json` changes the gauge on the next refresh; `"showSystem": false` hides the system pill.
- The system pill shows CPU, memory, Herdr memory, disk and network values that update every ~3s; hovering opens the System card with sparklines and top processes.
- With a branch that has an open PR (and `dg-prs` present), the chip shows `#N` plus CI state; clicking it opens the PRs view.
- With a media player running, the pill shows controls and title, and play/pause works from the pill and card.
- With no network or no credentials, the bar still renders and the card shows an error text instead of crashing.
