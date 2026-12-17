# Agents (custom)

A sidebar list of every running agent, grouped by space or sorted by urgency (Needs you, Done, Working, Idle). It is Herdr's own agents list with one change: each row's agent icon carries its status as a small badge (a spinner while working, a green dot when done) instead of a separate status glyph on the right. Sub-agents hang under their parent in a tree, and the sidebar can shrink to a narrow numbered rail.

Agents watches what needs a look and publishes it as alerts for the Inbox to show (it no longer draws them itself): a usage window at critical, low or full disk (from the status bar's `status.signals`), an agent waiting for you for 10 minutes, idle or done for 3 hours (dropped after 24 hours), or working for 45. It publishes every undismissed card as `agents.alerts` once a second, also while another side panel hides the Agents list, and owns the dismissals: the Inbox's × sends `dg-agents.dismiss-alert:<id>` and the card stays hidden until its agent changes state or its usage window resets. The Inbox shows the first three cards and counts the rest. Needs `dg-status-bar` for the usage and disk cards and `dg-inbox` to show them. It also publishes `agents.attention` = `{blocked, done, count}` (agents blocked or in error, and finished ones not yet looked at, on the shown machine) for the rail's Spaces pin.

![Agents (custom)](preview.png)

## What you see

A full-height column (`size_full`) drawn by look.js `panel(t, { part: "bottom" })` (the Style page's Surface and Frame; the bottom of the Spaces card), a 1px top border `t.border`, base text 13px. It has no mod `place` of its own (`"place": "none"`), so a layout block places it.

- **Header (41px, wide mode only):** "Agents" at 11.5px, medium, `t.dim`, 16px side padding.
- **Alert cards (published, not drawn here):** `publishAlerts(now)` builds the cards and runs `setShared("agents.alerts", {cards, more: 0})` when they changed; `render` calls it and so does a 1 s timer set in `init`, which keeps running while another side panel hides this one. `cards` = every undismissed card, uncapped (`liveAlerts`), each `{id, kind, text, sub, action}`: `id` = `alertKey` (`kind:id:since`), `text` and `sub` (`kind · state age`) as the card showed them, `action` = `{go, terminal}` (usage: `go: "usage"`; an agent kind: `go: "terminals"` and the terminal address; disk: both null); `more` is unused (0). The Inbox (`dg-inbox`) draws the first 3, then "+N more", and runs `agent.focus {terminal}` then `dg-nav.view:<go>` on a click. `alerts.js` (pure: `allAlerts`, `buildAlerts`, `liveAlerts`, `alertKey`) holds the rules: usage = a `status.signals.usage` item at level `critical`; disk low = free under min(10% of total, 5 GB), full = under min(2%, 1 GB); waiting = `blocked` for 10 min; idle = `idle` or `done` for 3 h, expiring after 24 h; long run = `working` for 45 min (the age is the same state-since that drives the row's time). Usage and disk are skipped when `signals.machine` differs from a machine picked in Spaces. Dismissal has one owner: `init` loops on `nextCommand()` and handles `dismiss-alert:<id>` (the Inbox runs `dg-agents.dismiss-alert:<id>`), adds the id to `localStorage` key `alerts.dismissed` (a list of `kind:id:since` keys, pruned when the alert is gone) and republishes.
- **List:** scrolling area with 8px side padding, always-visible scrollbar.
  - **Group headers (30px):** label at 11px medium plus a count. The label is `t.dim`. A "Pinned" group comes first if anything is pinned. Folded, the header adds a right chevron, and in Grouped mode the most urgent status mark.
  - **Agent row (30px, rounded 8):** 16px agent icon, then a name (max 200px, truncated; 120px when a detail follows), then optional dim `· detail`, then a machine name (10px, dim) for agents on other machines (address like `vps/t7`), a fold chevron with child count if it has sub-agents, and at right either the time since its last state change (11px, dim; `<1m`, `5m`, `2h`, `3d`) or, on hover, a pin button. The focused row is filled `t.selected`; an idle unfocused row's name is `t.muted`.
  - **Row name:** for pinned rows, the space name plus `· <tab title or agent title>`; otherwise the tab/agent title alone (the space is the header above).
  - **Sub-agent row (26px):** indented 39px, 14px icon, name at 12.5px, tree lines (`├`, `└`, `│`) drawn with 1.5px `t.input` borders, status at right. The sub-agent whose terminal is focused is filled `t.raised`.
- **Empty state:** "No agent status yet. Agents show up here when they report their status. Older versions and agents inside tmux may not."
- **Rail (sidebar narrower than 160px):** no header; each agent is a 26px row with its 1-based index right-aligned and a 14px status mark; a "»" button (28px high) at the bottom.

## How it behaves

Status looks (per agent, from `agents()` with `withShells(agents(), shared("tabs.busyShells"))` from `busy.js`; an idle/done agent whose terminal has a running background shell count from `dg-tabs` becomes working, blocked stays blocked):
- **working:** a 10px spinner (900ms spin, `t.working`) pinned at the bottom-right corner of the agent icon (offset -4px). If the program has no icon, a 12px spinner in the status slot at right.
- **blocked:** a "Needs you" pill (`t.blocked` at 15% fill, 10.5px semibold) at right. Under a "Needs you" header (Priority mode, not pinned) it shortens to a 14px square with `!`.
- **done:** a 7px dot in `t.done` at the icon's bottom-right (offset -2px) with a 1px ring matching the row background. With no icon it shows as a dot at right.
- **idle:** a 7px ring (`t.idle`, else `t.dim`) at right, shown only when the program has no icon (an icon row shows nothing at right for idle).
- Sub-agents without a pane use the raw status (`error` becomes blocked, `done` becomes idle); kept sub-agents (with a pane) keep their own status.

Ordering and grouping:
- Priority sorts by urgency rank (blocked 4, done 3, working 2, idle 1), then most recent state change, then `seq` descending. A parent's rank is the highest of itself and its live sub-agents (a sub-agent's done counts as idle). Pinned agents always come first.
- Grouped puts agents under their space name; adjacent agents of one space share a header.
- Done and idle count as the same state for the "since" timer, so looking at a finished agent does not reset it. Timer text refreshes every 30s.
- The order shown is published with `setAgentOrder` so Herdr's agent-jump keys follow it.

Clicks:
- Row click: `pane.focus` on the agent's pane. Sub-agent with a pane: `pane.focus`; without: `terminal.peek`.
- Click the agent icon of a row with sub-agents: fold or unfold its tree. The chevron does the same. Group header click: fold or unfold the group. Folds are in memory only.
- Hover a row: pin button appears (`terminal.pin`, toggles). Pinned state is kept by Herdr as the terminal label `herdr.pinned`.
- Grouped by space only; spaces ordered by their most urgent agent (blocked, done, working, idle), then latest change. No sort menu, no machine badge on rows.
- Rail: row click focuses; "»" widens the sidebar back to its previous width (default 268px).

## Built from

Files: `main.js` (one `View` class, default export), `busy.js` (pure: `busyStatus`, `withShells`, tested in `tests/busy.test.mjs`), `mod.json` = `{ "place": "none", "title": "Agents" }`. Also ships `jsconfig.json` and `gpui-kit.d.ts` for editor typing only (not needed at run time). No `props` roles.

Imports: `gpui-kit` (`View, div, image, svg`), `gpui-base` (`v_flex, h_flex`), `herdr` (`agents, terminals, panes, focused, spaces, run, theme, shared, setShared, setAgentOrder, openOverlay, closeOverlay, props, window, layout`).

Herdr commands via `run`: `pane.focus`, `terminal.peek`, `terminal.pin`, `layout.resize`.

`shared()` keys: `sidebar.width`, `sidebar.collapsed` (written for older mods; the rail is detected from the sidebar's width). Written: `agents.alerts` = `{cards, more}` (above) and `agents.attention` = `{blocked, done, count}` (from the pure `attentionOf(rows)` in `alerts.js`, published by `publishAlerts` before the alerts early return, only when it changed). Reads `status.signals` (from dg-status-bar), `space-folders.machine` (from dg-spaces): a string keeps only that machine's agents (`""` = this computer); `null` or unset shows all; and `tabs.busyShells` (from dg-tabs, optional: `{terminalAddress: runningShellCount}` overlays idle/done agents in `publishAlerts` and `render` as working). Local storage: `changed` (each agent's last state and timestamp, pruned after 30 days) `alerts.dismissed` (dismissed alert keys) and `pins` (legacy pending pins, migrated to `terminal.pin`). Native sub-agents come from the chosen machine's `~/.claude/herdr-subagents/index.json`, read through `machine-io.js` (`readOn`, at most every 10 s on a remote) and keyed `<machine>/<terminal>`; the viewer is this computer's, so on a remote a click focuses the parent terminal.

Shipped assets used: `mods/workspace-chrome/{clock,layers,check,spinner,chevron-down,chevron-right,pin,pin-off}.svg` (sizes 10 to 14px). Agent icons come from `program.icon` of each agent (an SVG tinted to the text color if `program.tint`, otherwise an image). No art of its own.

Programs run: none. Network: none. Files read outside its folder: none directly (assets above are loaded by path from the Herdr home).

Layout assumption: a layout node with `id: "sidebar"` and a pixel `size` (read through `layout()`; resized with `layout.resize`). The shipped layout places this mod as `{ "mod": "dg-agents" }` in a block under that sidebar.

Differences from upstream agents (the shipped mod, same file layout):
- The agent icon is wrapped in a relatively positioned box that carries a working spinner (10px) or a done dot (7px) in its bottom-right corner.
- The right-hand status is rendered only for `blocked`, or when the program has no icon (upstream always renders it).
- Nothing else differs (`mod.json`, helpers, tree and rail are identical).

Derived from Herdr's agents mod (Apache-2.0), see ../NOTICE.

## Watch out

- Needs the shipped `workspace-chrome` mod's SVGs (`mods/workspace-chrome/*.svg`); a missing file leaves blank icons.
- `sidebar.width` and `sidebar.collapsed` are shared with `dg-workspace-chrome`, which also toggles the rail with the same keys. The two stay consistent only because both use the same logic (rail means sidebar under 160px; 76px on macOS for the traffic lights, 44px elsewhere).
- Idle agents with an icon show no status mark at all; only the icon and the dimmed name tell them apart. This is intentional.
- Done agents lose the "done" look once looked at (done and idle are treated as one for timing, and Herdr reports idle after focus).
- Stale `changed` entries are only pruned when some state changes and the agent has been gone for 30+ days.
- Visual changes were validated only by static check, not live; open the sidebar to verify.

## Done when

- `herdr-app check mods/dg-agents` passes.
- The sidebar shows an "Agents" header and agent rows; with no agents it shows the empty-state text.
- A working agent shows a spinning badge on its icon; a done agent a green dot; a blocked agent a "Needs you" pill; an idle agent only a dimmed name.
- Spaces are ordered by urgency: a space with an agent that needs you or is done moves to the top.
- Clicking a row focuses that agent's pane; hovering shows a pin button that moves the row into "Pinned".
- An agent with live sub-agents shows a tree with `├` and `└` lines, and clicking its icon or chevron folds it.
- Dragging the sidebar under 160px switches to the numbered rail; "»" restores the previous width.
- The mod makes no network requests and runs no programs.
