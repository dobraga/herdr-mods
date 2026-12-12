# Dashboard

The `dashboard` view, opened as a page tab in the tab bar: a chat app over the running agents. A sidebar lists projects (one per Herdr space with a bound agent) in urgency order; the thread on the right shows the selected agent's conversation, read from its screen, and a message box that types into the agent's terminal with `hc send`, which refuses an agent that is waiting for the person. A summary strip sits under the header.

## What you see

A page-tab view on `surface(t)` (look.js, a page: no card frame), 13px text. From top to bottom:

- **Header** (look.js `header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard", subtitle })`): `N agents · M projects`.
- **Strip** (bottom border, wraps): `tag` chips `Blocked`, `Waiting`, `Working`, `Idle`, `Failing tasks`, `Approvals`, `PRs`, `Inbox`, `Usage N%`. A missing source shows `—`, never 0. A chip with a zero or missing value is muted.
- **Error line** (12px, `ansi1`): only after a failed save.
- **Body**: with no bound agent, "No agents running". Otherwise an `h_flex` of the sidebar and the thread.
- **Sidebar** (`SIDEBAR_W = 280` px, `flex_none`, scrolls, right border), from `groupProjects(bound)`:
  - a project row: a 32px round avatar with the first letter of the name, an 8px status dot (colour of its most urgent agent: `blocked` red, `done` yellow, `working` accent, `idle` dim), the name (13px semibold), the time in the current state of its latest agent (`span(since)`: `now`, `5m`, `2h`, `3d`), a preview line and a badge with the summed unread count. The preview is the first line of the latest agent's last answer, else the last screen line (`lastLine`), else the state label.
  - a project with two or more agents also has one indented row per agent (dot, label, time, badge).
  - the selected row is on `t.selected` (as `dg-agents/mods/dg-agents/main.js:370`), the others get `t.hover` on hover. In a one-agent project the project row is the selected one; in a larger one, the agent row.
- **Thread** (`flex_1`):
  - header: status dot, `spaceName · label` (13px semibold), a meta line (`STATE_LABEL · age`, or `Sending…`, or the last send's error), and the branch (`meta` chip), `#number` of the PR (`tag`, green, red or yellow by `ciState`) and `+add −del · N files` of the folder's diff (only when files > 0).
  - banner (12px, one line): `WAITING — answer it in its terminal` (`ansi3`) while the agent is `blocked`, or the last send's error (`ansi1`).
  - messages (`v_flex().id("dash-thread")`, scrolls, `track_scroll(this.threadScroll)`): the `chatItems` of the screen. Your messages are right-aligned bubbles on `t.selected` (plain text); the agent's are left-aligned bubbles on `t.raised` with a border, `TextView.markdown("md-<id>-<index>", text).selectable(true)`; consecutive tool calls are one dim line `▸ N tool calls · <first line>`, which a click opens (`▾`, one line per call). Bubbles are at most 80% of the thread's width (never under 240). With no message, the tail of the screen in monospace.
  - composer: the one `Input` on `this.input` (Enter sends, Esc clears and blurs) and a `Send` button (`accent`, off while sending).

## How it behaves

- **D1 identity**: a saved card is `{id, space, spaceName, label, seen, updatedAt}`; `label` = `pane_name || tab_name || ""` of its agent. `bindCards(saved, agents, now)` runs every tick: an agent takes the first unused card with the same space and label; else the oldest unused card of its space whose key no live agent has (adoption: the card takes the agent's label); else a new card (`c-` + `Date.now().toString(36)`, a millisecond later when taken). Unbound cards are hidden, never deleted; the store keeps at most 200, dropping the oldest unbound. `spaceName` follows the agent.
- **D2 order and projects**: `orderCards`: `blocked`, `done` (Waiting), `working`, `idle`, then unknown; within a state the oldest `since` first, then name. `groupProjects(bound)` groups that order by space: the projects in the order each space first appears, a project's agents in the same order, its `latest` the agent with the largest finite `since` (the first on a tie). Clicking a project selects its first agent.
- **D3 selection**: `this.selected` is a card id, in memory only. When it is not bound, a tick selects the first project's first agent. Every change goes through `select(id, cx)`: the box's text is saved in `this.drafts` under the old id, the new id's draft is loaded, the new card's screen is read at once and the thread scrolls to its end.
- **D4 unread**: `seen` is `seenKey(text)`, the first `SEEN_CHARS = 200` characters of the last agent message the person saw on a card. `unreadCount(messages, seen)`: null is 0; with no agent message 0; an empty `seen` counts all; else the agent messages after the last one whose key equals or starts with `seen` (a partial text taken while it streamed); 1 when none matches. `markSeen(cards, id, text)` stores the key and leaves `updatedAt` alone. Each tick, a card with a null `seen` whose agent is not working takes its last answer as a baseline (so nothing is unread at first), and the selected card takes its current last answer; the marks of a tick are saved at once.
- **D5 live data** (only while the view is shown; the ticker is 1 s):
  - status, `since`, space and label from `agents()`; branch and folder from the agent's own pane (`panes()`, `AgentInfo.pane`); machine from `spaces()` (`SpaceInfo.machine`, null or empty is local).
  - screen: `["read", "--lines", String(HISTORY_LINES), agent.address]` (300 lines) through `screen = limited((_c, args) => hc(args), { max: 2 })`, for every bound agent (the sidebar needs each preview and count), when its status changed, or its `seq` changed and the last read is `SELECTED_MS = 2_000` old for the selected agent or `SCREEN_MS` (10 s) old for the others. The one stdout feeds `lastLine` and `parseChat`. A read is forced on selection and after a send.
  - diff: `git --no-optional-locks diff --shortstat HEAD` per distinct (machine, folder), through `exec = limited(hostExec, { max: 2 })`, when a bound agent's status changed or the last diff is 30 s old. `parseShortstat` gives `{files, add, del}`. Both calls get `on` from the agent's space machine. A busy error (`isBusy`) keeps the old value and the next tick tries again. `init` lends the view's timer to both limiters (`this.offSleep = exec.useSleep(...)` and the screen one) and `close()` releases both.
  - PR: `forgeOf(shared("forge.state"), machine)` (null for another machine's state), then `prFor(prs, branch, cwd)`.
- **D6 send**: one `InputState`, made in `init` before the `checking()` return (the toolkit cannot make one in render or after an await). Enter and Send call `send(cx)`: `sendMessage(address, text, send)` with `send = (terminal, body) => hc(sendArgs(terminal, body))` (`["send", address, "--", text]`: the text after `--` is never a flag), run in a task of its own, never forced. Blank text sends nothing; a null address is "No agent"; a non-zero exit is "Agent is waiting for you". On success the box and that card's draft clear and the screen is read again; on an error the text stays and the error shows. The send status is per card and clears on the next keystroke or send. A waiting agent needs no pre-check: `hc send` refuses it.
- **D7 thread scroll**: `this.threadScroll` is a `ScrollHandle` made in `init`. In `render`, a key of the selected card, the item count and the last item's text length decides: when it changed and the selection changed or the area was at its end (`offset().y + viewport_size().height >= content_size().height - 1`, from the last layout), `scroll_to_item(childCount - 1)`. The position is read in render, so following the end may lag a frame.
- **D8 store**: `~/.config/herdr-app/data/dashboard/dashboard.json` = `{version: 2, cards}`. `parseStore` drops `request`, `expanded` and `askedAt` of older files. When the file is missing, the old `cards.json` (version 1) is read once and migrated (id and space kept, label empty so the first agent of the space adopts it), then saved as `dashboard.json`; `cards.json` is never written again. Nothing makes, watches or cleans a `cards` folder; an old one can be deleted.
- **D9 strip data**: `summary({agents, tasks, prs, inbox, usage, now})`, all from keys other mods set:
  - `tasks.runs` (`{at, on, runs, tasks}`, set by dg-tasks): the latest run per task gives failing and approvals (`waiting`); ignored when `at` is over 90 s old.
  - `prs.count` (`{attention, review, failingCi, changesRequested}`, dg-status-bar), used only when `forgeOf` accepts `forge.state`.
  - `inbox.count` (`{needsYou, alerts}`, dg-inbox).
  - `usage.data` (dg-status-bar): `usageOf(data, now, machine)` is null when `updatedAt` is over 10 min old or its machine differs from `shared("space-folders.machine") ?? ""`.
  - `nav.view` (dg-nav): shown or not.
  Missing, stale or another machine's data is `—`.
- Shown or not: a 1 s ticker reads `shared("nav.view")`. When it becomes `dashboard` (or is unset, without dg-nav) the mod reads the store; when another view is shown the ticker does nothing else. While shown, the ticker redraws when a card's status, name, seen mark or the strip data changes, and every 30 s (for the ages).
- Writes run one after another; the expected content is the text last read or written, and when another window changed the file the write retries once against the file's current text. A failed save shows the error line and a "Dashboard not saved" warning toast.

## Built from

Files in `mods/dg-dashboard/`:
- `mod.json`: `{ "place": "none", "title": "Dashboard" }`.
- `main.js`: the `Dashboard` view (default export): ticker, selection, reads, store, send, render.
- `cards.js`: pure model: `parseStore`, `serializeStore`, `STORE_VERSION`, `labelOf`, `bindCards`, `orderCards`, `groupProjects`, `seenKey`, `unreadCount`, `markSeen`, `newId`, `sendArgs`, `sendMessage(address, text, send)`, and the constants `MAX_SAVED`, `SEEN_CHARS`, `URGENCY`, `STATE_LABEL`, `NO_AGENT`, `WAITING`.
- `chat.js`: pure: `parseChat(screen)` (`{messages, tail}`: `you`, `agent` and `tool` messages from the `❯`, `●` markers; tool output after `⎿` dropped; the input box cut off), `lastResponse(messages)`, `chatItems(messages)` (you and agent messages, consecutive tool messages merged into one `{kind: "tools", lines}`).
- `live.js`: pure parsers: `lastLine`, `parseShortstat`, `prFor`, `forgeOf`, `taskCounts`, `usageOf`, `prRows`, `summary` (the view uses `lastLine`, `parseShortstat`, `prFor`, `forgeOf`, `usageOf` and `summary`).
- `look.js`: byte copy of `dg-changes/mods/dg-changes/look.js` (`dg-changes/tests/look-copies.test.js` checks it).
- `exec-limit.js`: byte copy of `dg-changes/mods/dg-changes/exec-limit.js` (`exec-limit-copies.test.js` globs it).
- `dashboard.svg`: a copy of `dg-nav/mods/dg-nav/icons/dashboard.svg`, the header tile.

Tests (`bun test dg-dashboard/tests`): `cards.test.mjs` (binding by restart and adoption, the 200 cap, order, v1 migration and the dropped fields, `groupProjects`, `unreadCount`, `markSeen`, `sendMessage` with an injected `send`: exact arguments, refusal, null address, failed start, `sendArgs`); `chat.test.mjs` (`parseChat`, `lastResponse`, `chatItems`); `live.test.mjs` (the parsers, one fixture for `prRows` against `pr-attention`). No test runs `hc` or `git`.

Imports: `gpui-kit` (`View`, `div`), `gpui-base` (`h_flex`, `v_flex`, `InputState`, `Input`, `TextView`, `ScrollHandle`), `fs/promises` (`mkdir`), `herdr` (`agents`, `appHome`, `checking`, `exec`, `hc`, `notify`, `panes`, `readTextFile`, `settings`, `shared`, `spaces`, `theme`, `writeTextFile`). The message-box `InputState` and the thread's `ScrollHandle` are made in `init` before the `checking()` return; `init` starts nothing else under `herdr-app check`.

`shared()` keys: reads `nav.view`, `tasks.runs`, `prs.count`, `inbox.count`, `usage.data`, `forge.state`, `space-folders.machine`. Writes none.

## Watch out

- **Runs programs**: `hc read --lines 300 <address>` (300 history lines per read, per agent: every 2 s at most for the open thread, every 10 s for the others) and `git diff --shortstat` while the view is shown (each at most 2 at once, per machine); `hc send <terminal> -- <text>` on Send or Enter only, free text, never forced. **Network**: none. **Files**: only `~/.config/herdr-app/data/dashboard/`.
- Claude Code draws Markdown in the terminal: code fences and `#` marks are gone and lines are hard-wrapped, so a bubble approximates the answer. Other agents show their screen lines.
- Unread is a text heuristic: two identical answers in a row count once; a seen answer that scrolled out of the 300 lines counts 1. A streaming answer is partial, so no baseline is taken while an agent is working.
- `TextView` ids are by message index; they can shift when old messages scroll off the 30 the parser keeps.
- `hc send` waits for a draft the person is typing in that terminal (up to 60 s), so a thread can show `Sending…` for a while.
- The strip chips do not open their panels on click; they are read-only.
