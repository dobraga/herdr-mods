# Herd

The agent parts of the Chat layout (`dg-workbench-layout-chat`), one mod with three roles chosen by the block's `props().role`: `list` (default), the Chat panel of the side bar; `header`, the centre header above the tab bar; `new`, the new-agent popover (opened with `openOverlay`; drawn by a later version, empty for now). The centre shows the agent's real pane (the layout's `main` block with `content.tab: "active"`), not a copy.

## What you see

- **List** (`list.js`, on `panel(t, { id: "herd-list" })`, 13px text):
  - header (look.js `header`): tile `WC + "layers.svg"`, title "Chat", subtitle `<machine label> · <n> agents · <m> projects` (`machineLabel(sel)`: `""` or null is "This PC"), and an accent **New** button (`WC + "plus.svg"`).
  - rows (`v_flex().id("herd-rows")`, scrolls), one per `projectsOf(spaces(), agents(), sel)` row, `px 14 py 9`, gap 10; the active space's row on `t.selected`, the others `t.hover` on hover:
    - a 34px lead tile (`agentTile`): the lead's `program.icon`, `svg(icon)` in `t.foreground` when `program.tint`, else `image(icon)` (as dg-tabs), `WC + "terminal.svg"` without an icon, and an 11px state dot bottom-right (blocked `ansi1`, working `t.working`, done `t.done`, idle `t.muted`) ringed in the row's background;
    - the space name (13px semibold) and the lead's age right (`ageOf(since, now)`, 11.5px muted);
    - one muted 12.5px line, `rowLine(lead, live)`;
    - with 2+ agents, a row of 24px agent tiles (no dot);
    - a 24px dashed `+` on the right, drawn only while the row is hovered (`on_hover` keeps `this.hovered`; gpui has no group hover).
  - a space with no agent: a 34px tile with `WC + "folder.svg"` and "No agent".
  - no row: look.js `emptyState`, "No projects on this server." / "Use New to open an agent."
- **Header** (`header.js`, `h_flex().id("herd-header")`, full block, `px 14`, on the Style surface): a 42px agent tile with a 12px state dot (no agent: `WC + "terminal.svg"` dim), the space name (14px semibold), the muted `tab_name || program.name`, and a muted 12px line `meta.join(" · ")` = `State · age · branch · PR #n · machine label`. No agent: muted "No agent in this tab". No usage line.

## How it behaves

- **Rows** (`projectsOf(spaces, agents, sel)`, pure): `sel` = `shared("space-folders.machine")` when it is a string, else null (every machine). Spaces whose `machine ?? ""` equals `sel`; agents whose address prefix (`agentMachine`: `vps/t7` is `vps`, `t7` is `""`) equals `sel`, grouped by `agent.space` = `space.id` (remote ids carry the `vps/` prefix on both sides). Each row `{space, name, folder, machine, branch, agents, lead}`: agents by `URGENCY = ["blocked", "done", "working", "idle"]` (unknown last), then the newest `since` first (null last); `lead` the first. Rows with a lead by the lead's rank, then the lead's newest `since`; spaces with no agent last, in `spaces()` order.
- **Row line** (`rowLine(lead, live)`): `"idle"` for an idle lead; else the first line of `lastResponse(live.chat.messages)`; else `live.line`; else `STATE_LABEL[status]` (`Blocked`, `Waiting`, `Working`, `Idle`). No lead: "No agent".
- **Clicks**: a row runs `space.select {id}`, then `tab.select {id: lead.tab}` when it has a lead, then `dg-nav.view:terminals`. `+` opens the popover for that row's space, New for the active space: `openOverlay({mod: "dg-herd", kind: "popup", width: 360, height: 440, props: {role: "new", space}})` (`POPOVER` in list.js).
- **Ticker** (list, 1 s):
  - publishes `shared("herd.blocked")` = `blockedByMachine(agents())` (`{"": n, vps: m}`, blocked agents per machine over every agent, machines with none left out), only when it changed (compared as sorted entries). It keeps publishing while the panel is hidden, so dg-nav's Chat badge stays right on other panels. Only the list role publishes.
  - reads screens only while `shared("nav.view")?.side === "chat"` and not `collapsed` (hidden stack children keep running, `dg-nav/RECIPE.md`). Only each row's lead: when its status changed, or its `seq` changed and the last read is `SCREEN_MS` (10 s) old. `hc read --lines 300 <address>` with `{on}` = the space's machine (null for this computer), through `screen = limited((_c, args) => hc(args), { max: 2 })`; the one stdout feeds `lastLine` (live.js) and `parseChat` (chat.js). A busy error (`isBusy`) keeps the old value and the next tick retries. The read state lives in `this.live` by lead address and is dropped when that agent is no longer a lead.
  - redraws when the selected machine or a row's space, lead, lead status or agent count changed, and every 30 s (the ages).
- **Header** (`headerOf({agent, space, pane, pr, now})`, pure, returns `{icon, tint, status, title, subtitle, meta}`): the space is `focused().space` (else the active space); the tab is that space's active tab (else `focused().tab`); its agent is the one with `focused` in that tab, else the tab's most urgent. Branch from the agent's own pane (`panes()`; none without a pane); PR = `prFor(forgeOf(shared("forge.state"), machine)?.prs ?? [], branch, cwd)`. A 1 s timer redraws when the fields change (the age).
- Under `herdr-app check` (`checking()`): no timer, no limiter timer, no `setShared`, no read; render draws only the empty frame.

## Built from

Files in `mods/dg-herd/`:
- `mod.json`: `{"place": "none", "title": "Herd", "overlay": {"kind": "popup", "width": 360, "height": 440}}`.
- `main.js`: the `Herd` view (default export); `init` reads `props()?.role` and builds a `List` or a `Header` (the role pattern of herdr-chat's `new-chat/main.js`); `role === "new"` builds a `New` (the popover); `close()` releases the limiter's timer.
- `list.js`: the `List` controller (ticker, reads, publish, render) and the shared drawing helpers `stateColor`, `programIcon`, `agentTile`.
- `header.js`: the `Header` controller.
- `new-agent.js`: the `New` controller of the popover (role `new`): agent tiles from `knownAgents({on: sel})` filtered `installed && agent !== false`, project chips (the spaces of the selected machine, plus "Other folder…" with a path input), model chips, a prompt input, Cancel and Open. Reads `data/herdr-chat/state.json` once at open (`readTextFile`), remembers the agent in `localStorage` `herd.lastAgent`, then `run(...launchSpec(...))` and `closeOverlay(props().overlay)`.
- `launch.js`: pure, no `herdr` import: `ALIAS`/`norm` (`claude-code` to `claude`, `antigravity` to `agy`), `readChatEnabled(text)` (true unless `enabled: false`), `MODELS`, `modelArgs`, `chatMode`, `chatId`, `launchSpec(input)` returning `[command, args]`: chat mode gives `tab.new {name, space, mod: "chat", props: {chat: "c-xxxxxxxx", provider, cwd}}`; a TUI in an existing project gives `tab.new {name, space, argv, task?}`; "Other folder…" gives `space.new {folder, machine, argv, task?}`. `argv` ends with `--model <id>` for Claude Code with a picked model, and the tab name then reads `Claude Code · Opus 5.5`.
- `model.js`: pure, no `herdr` import: `URGENCY`, `STATE_LABEL`, `agentMachine`, `projectsOf`, `blockedByMachine`, `ageOf`, `rowLine`, `machineLabel`, `headerOf`.
- `chat.js`: verbatim copy of `dg-dashboard/mods/dg-dashboard/chat.js` (`parseChat`, `lastResponse`, `chatItems`).
- `live.js`: `lastLine`, `prFor`, `forgeOf` only, moved from `dg-dashboard/mods/dg-dashboard/live.js`.
- `look.js`: byte copy of `dg-changes/mods/dg-changes/look.js` (`dg-changes/tests/look-copies.test.js` checks it).
- `exec-limit.js`: byte copy of `dg-changes/mods/dg-changes/exec-limit.js` (`dg-changes/tests/exec-limit-copies.test.js` finds it by itself).

Tests (`node --test dg-herd/tests/`): `launch.test.mjs` (`norm`, `readChatEnabled`, every `launchSpec` branch), `model.test.mjs` (row order, the empty space last, the `sel` filter, `blockedByMachine`, `ageOf`, `rowLine`, `machineLabel`, `headerOf` with and without a PR), `chat.test.mjs` and `live.test.mjs` (the dashboard's cases for the moved functions). No test runs `hc`.

Imports: `gpui-kit` (`View`, `div`, `svg`, `image`), `gpui-base` (`h_flex`, `v_flex`), `herdr` (`agents`, `checking`, `focused`, `hc`, `openOverlay`, `panes`, `props`, `run`, `setShared`, `shared`, `spaces`, `theme`).

`shared()` keys: reads `space-folders.machine` (the selected machine, from dg-nav in the Chat layout), `nav.view` (shown panel, from dg-nav), `forge.state` (PRs, from dg-status-bar), `style.settings` (through look.js). Writes `herd.blocked`.

## Watch out

- **Runs programs**: `hc read --lines 300 <address>` per lead agent (one per project, not one per agent), only while the Chat panel is shown and the side bar open, at most every 10 s per agent while its screen changes, at most 2 at once per machine. **Network**: none. **Files**: none.
- Without dg-nav (`nav.view` unset) no screen is read, so rows show the state label instead of the last answer.
- The header and the list are separate blocks of one mod, so each has its own `Herd` instance; only the list publishes `herd.blocked`.
- `chat.js` is a verbatim copy and `live.js` a reduced one of dg-dashboard's; when dg-dashboard is removed these become the only copies.
- Claude Code draws Markdown in the terminal, so the row's last answer is its first plain line; other agents show their last screen line.
