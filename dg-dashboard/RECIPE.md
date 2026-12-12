# Dashboard

The `dashboard` view, opened as a page tab in the tab bar: one live card per running agent in urgency order, a summary strip and read-only side cards. A card shows the agent's state, branch, PR, diff size, last screen line, the agent's last answer and the Markdown the agent wrote; an expanded card shows the conversation and a message box; "Ask update" and the box type the card's request into the agent's terminal with `hc send`, which refuses an agent that is waiting for the person.

## What you see

A page-tab view on `surface(t)` (look.js, a page: no card frame), 13px text.

- **Header** (look.js `header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard", subtitle })`): `N agents · most urgent first`.
- **Strip** (under the header, bottom border, wraps): `tag` chips `Blocked`, `Waiting`, `Working`, `Idle`, `Failing tasks`, `Approvals`, `PRs`, `Inbox`, `Usage N%`. A missing source shows `—`, never 0. A chip with a zero or missing value is muted.
- **Error line** (12px, `ansi1`): only after a failed save.
- **Grid** (scrolls, 14px padding, 10px gaps): `layoutRows(ids, gridColumns(width), expanded)`; `gridColumns` = `clamp(floor(width / 320), 1, 4)`. The ids are the agent cards in `orderCards` order, then the side cards. An expanded card takes a row of its own. Empty: "No agents running".
- **Agent card** (look radius 9, `surface` fill, border; `accent` border while its request is edited), 10px padding, 6px gaps:
  - top row: an 8px status dot (`blocked` red, `done` yellow, `working` accent, `idle` dim), `spaceName · label` (13px semibold, truncated), an expand icon button (`chevron-right.svg` collapsed, `chevron-down.svg` expanded, from workspace-chrome `WC`; that folder has no `chevron-up`).
  - meta line (11px dim): the state label (`Blocked`, `Waiting`, `Working`, `Idle`) and its age (`span(since)`: `now`, `5m`, `2h`, `3d`), `asked 5m ago` when expanded; `Sending…` while a send runs; the last send's error in red.
  - tag row: the branch (`meta` chip), `#number` of the PR (`tag`, green, red or yellow by `ciState`), `+add −del · N files` of the folder's diff (only when files > 0).
  - last line of the screen: 11px, dim, one line, in the settings' monospace font.
  - last answer (collapsed, when the screen has one): `lastResponse(chat.messages)`, one `div` per line, monospace 11.5px, `max_h(96)`; it replaces the extra while collapsed.
  - expanded: the conversation (newest 20 messages of `parseChat`: `You` blocks on `background`, agent text, one dim line per tool call; with no message, the tail), then the composer: an `Input` on one of the pool of `MAX_COMPOSERS = 8` `InputState`s (Enter sends, Esc clears; a card without a slot says "Collapse another card to message this one").
  - extra: the Markdown the agent wrote, `TextView.markdown("md-<id>", text)`; collapsed `max_h(96).overflow_hidden()`, expanded in full. Nothing when the file is missing and the card is collapsed; "No answer yet" when expanded.
  - expanded only: the request line (`field` height, framed in `input`, tooltip "Edit the request"; a click puts it in the composer strip) and `Ask update` (`button`, kind `accent`, off while sending).
- **Side cards** (same frame, one grid cell each, hidden with no data): Inbox (needs-you count, first 5 `agents.alerts` cards: text and sub), Tasks (up to 5 failing, waiting or running tasks of the latest run per task), Pull requests (up to 5 that need the person, with the reason), Usage (Claude 5h and 7d %).
- **Composer strip** (only while editing, top border): muted `Request · <title>`, an `accent`-framed input, `Cancel` and `Save`. Enter saves, Esc cancels.

## How it behaves

- **D1 identity**: a saved card is `{id, space, spaceName, label, request, expanded, askedAt?, updatedAt}`; `label` = `pane_name || tab_name || ""` of its agent. `bindCards(saved, agents, now)` runs every tick: an agent takes the first unused card with the same space and label; else the oldest unused card of its space whose key no live agent has (adoption: the card takes the agent's label); else a new card (`c-` + `Date.now().toString(36)`, a millisecond later when taken). Unbound cards are hidden, never deleted; the store keeps at most 200, dropping the oldest unbound (and its `.md`). `spaceName` follows the agent. Default request: "Summarize what you are working on and what is left".
- **D2 order**: `orderCards`: `blocked`, `done` (Waiting), `working`, `idle`, then unknown; within a state the oldest `since` first, then name. There is no manual layout.
- **D4 live data** (only while the view is shown; the ticker is 1 s):
  - status, `since`, space and label from `agents()`; branch and folder from the agent's own pane (`panes()`, `AgentInfo.pane`); machine from `spaces()` (`SpaceInfo.machine`, null or empty is local).
  - screen: `hc read --lines 300 <address>` (`HISTORY_LINES`) through `screen = limited((_c, args) => hc(args), { max: 2 })`, called as `screen("hc", ["read", "--lines", "300", address], { on })`, when the agent's status changed, or its `seq` changed and the last read is 10 s old. The one stdout feeds `lastLine(stdout)` (the last line above the input box) and `parseChat(stdout)`. A read is forced when a card is expanded and after a send.
  - diff: `git --no-optional-locks diff --shortstat HEAD` per distinct (machine, folder), through `exec = limited(hostExec, { max: 2 })`, when a bound agent's status changed or the last diff is 30 s old. `parseShortstat` gives `{files, add, del}`. Both calls get `on` from the agent's space machine. A busy error (`isBusy`) keeps the old value and the next tick tries again. `init` lends the view's timer to both limiters (`this.offSleep = exec.useSleep(...)` and the screen one) and `close()` releases both.
  - PR: `forgeOf(shared("forge.state"), machine)` (null for another machine's state), then `prFor(prs, branch, cwd)`: same `sourceBranch` and a `localPath` that is the folder or a parent; none for no branch or a default branch.
  - Ask update: `askUpdate(card, path, address, send)` with the bound agent's `address` (null gives "No agent") and `send = (terminal, text) => hc(sendArgs(terminal, text))` (`["send", address, "--", text]`: the text after `--` is never a flag), run in a task of its own. The prompt is `Dashboard card "<spaceName · label>" (<id>): <request>. Write the answer as short Markdown, at most 12 lines, to <path>, replacing the file. Reply "done" in chat.` with `<path>` = `cards/<id>.md`. Exit 0 sets `askedAt`; any other exit shows "Agent is waiting for you"; a failed start shows its message. Never forced.
  - Message box: `sendMessage(address, text, send)` (blank sends nothing; null address "No agent"; non-zero exit "Agent is waiting for you"); `askUpdate` is `sendMessage` with the card's prompt. On success the box clears and the screen is read again; on error the text stays and the meta line shows the error. Free text, never forced.
- **D5 strip and side cards**: `summary({agents, tasks, prs, inbox, usage, now})`, all from keys other mods set:
  - `tasks.runs` (`{at, on, runs, tasks}`, set by dg-tasks): the latest run per task gives failing and approvals (`waiting`); `taskCounts` ignores it when `at` is over 90 s old (this view has no poll of its own to fall back on).
  - `prs.count` (`{attention, review, failingCi, changesRequested}`, dg-status-bar), used only when `forgeOf` accepts `forge.state`; `forge.state.prs` feeds the PR side card (`prRows`, the predicate of `pr-attention.js`).
  - `inbox.count` (`{needsYou, alerts}`, dg-inbox) and `agents.alerts` (`{cards, more}`, dg-agents).
  - `usage.data` (dg-status-bar): `usageOf(data, now, machine)` is null when `updatedAt` is over 10 min old or its machine differs from `shared("space-folders.machine") ?? ""`.
  - `nav.view` (dg-nav): shown or not.
  Missing, stale or another machine's data is `—` in the strip and a hidden side card.
- **D6 store**: `~/.config/herdr-app/data/dashboard/dashboard.json` = `{version: 2, cards}`. When it is missing, the old `cards.json` (version 1) is read once and migrated (id, space, request and askedAt kept, label empty so the first agent of the space adopts it), then saved as `dashboard.json`; `cards.json` is never written again, so going back a version still works. `cards/<id>.md` stays, written by the agent, read up to 1 MiB, 20000 characters drawn.
- **D7 expand**: `toggleExpanded` flips a card's `expanded`; it saves at once. The request line and Ask update show only when expanded.
- Shown or not: a 1 s ticker reads `shared("nav.view")`. When it becomes `dashboard` (or is unset, without dg-nav) the mod makes the cards folder, reads the store and the extras and starts a `watchFolder` loop on the cards folder; every batch re-reads the extras. When another view is shown it cancels the watch and the ticker does nothing else. A rejected watch re-reads after 10 s. While shown, the ticker redraws when a card's status, name or the strip data changes, and every 30 s (for the ages).
- Writes run one after another; the expected content is the text last read or written, and when another window changed the file the write retries once against the file's current text. A failed save shows the error line and a "Dashboard not saved" warning toast.

## Built from

Files in `mods/dg-dashboard/`:
- `mod.json`: `{ "place": "none", "title": "Dashboard" }`.
- `main.js`: the `Dashboard` view (default export): ticker, reads, watch loop, store, render.
- `cards.js`: pure model: `parseStore`, `serializeStore`, `STORE_VERSION`, `labelOf`, `bindCards`, `orderCards`, `layoutRows`, `toggleExpanded`, `newId`, `setRequest`, `markAsked`, `gridColumns`, `askPrompt`, `sendArgs`, `sendMessage(address, text, send)`, `askUpdate(card, path, address, send)`, and the constants `MIN_CARD_PX`, `MAX_COLUMNS`, `MAX_SAVED`, `BODY_LINES`, `URGENCY`, `STATE_LABEL`, `DEFAULT_REQUEST`, `NO_ANSWER`, `NO_AGENT`, `WAITING`.
- `chat.js`: pure: `parseChat(screen)` (`{messages, tail}`: `you`, `agent` and `tool` messages from the `❯`, `●` markers; tool output after `⎿` dropped; the input box cut off), `lastResponse(messages)`.
- `live.js`: pure parsers: `lastLine`, `parseShortstat`, `prFor`, `forgeOf`, `taskCounts`, `usageOf`, `prRows`, `summary`.
- `look.js`: byte copy of `dg-changes/mods/dg-changes/look.js` (`dg-changes/tests/look-copies.test.js` checks it).
- `exec-limit.js`: byte copy of `dg-changes/mods/dg-changes/exec-limit.js` (`exec-limit-copies.test.js` globs it).
- `dashboard.svg`: a copy of `dg-nav/mods/dg-nav/icons/dashboard.svg`, the header tile.

Tests (`bun test dg-dashboard/tests`): `cards.test.mjs` (binding by restart and adoption, the 200 cap, order, v1 migration, rows, expand toggle, request, `askUpdate` and `sendMessage` with an injected `send`: exact arguments, refusal, null address, failed start, `sendArgs`); `chat.test.mjs` (`parseChat`, `lastResponse`); `live.test.mjs` (the parsers, one fixture for `prRows` against `pr-attention`). No test runs `hc` or `git`.

Imports: `gpui-kit` (`View`, `div`), `gpui-base` (`h_flex`, `v_flex`, `InputState`, `Input`, `TextView`), `fs/promises` (`mkdir`, `unlink`), `herdr` (`agents`, `appHome`, `checking`, `exec`, `hc`, `notify`, `panes`, `readTextFile`, `settings`, `shared`, `spaces`, `theme`, `watchFolder`, `writeTextFile`). The request `InputState` and the pool of 8 message-box `InputState`s are made in `init` before the `checking()` return; `init` starts nothing else under `herdr-app check`.

`shared()` keys: reads `nav.view`, `tasks.runs`, `prs.count`, `inbox.count`, `usage.data`, `forge.state`, `agents.alerts`, `space-folders.machine`. Writes none.

## Watch out

- **Runs programs**: `hc read --lines 300 <address>` (300 history lines per read, at most every 10 s per agent) and `git diff --shortstat` while the view is shown (each at most 2 at once, per machine); `hc send <terminal> -- <text>` on a click or Enter only, free text, never forced. **Network**: none. **Files**: only `~/.config/herdr-app/data/dashboard/`.
- The agent decides whether to follow the request; the file is whatever it writes there.
- `hc send` waits for a draft the person is typing in that terminal (up to 60 s), so a card can show `Sending…` for a while.
- The side cards and strip chips do not open their panels on click; they are read-only.
