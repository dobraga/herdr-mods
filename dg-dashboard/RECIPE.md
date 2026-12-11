# Dashboard

The `dashboard` view, opened as a page tab in the tab bar: a grid of cards, one per agent the person follows. Each card shows a Markdown file the agent writes (as plain text) and a request; "Ask update" types the request into the agent's terminal with `hc send`, which refuses an agent that is waiting for the person.

## What you see

A page-tab view on the theme `background`, 13px text.

- **Header** (46px, bottom border): bold 14px "Dashboard" over a dim 11px line `N cards · ask an agent for an update`, and a `+ Card` button (26px, `raised`, border) on the right.
- **Agent list** (only after `+ Card`, 14px side margin, `popover` background, 8px radius): one 28px row per running agent without a card: its terminal title, then dim `<space name> · <status>`; a click adds the card and closes the list. With none: "Every agent has a card." or "No agent is running."
- **Error line** (12px, `ansi1`): only after a failed save.
- **Grid** (scrolls, 14px padding): `gridColumns(width)` = `clamp(floor(width / 320), 1, 4)` columns of equal width, 10px gaps, rows of 330px. Cards are placed by `packGrid` in array order, each at the first free spot (top to bottom, left to right); a 2-wide card is 1 wide in a 1-column grid. Empty: "No cards yet" over "Use + Card to add one for a running agent."
- **Card** (9px radius, `surface` fill, border; `accent` border while its request is being edited), 10px padding, 6px gaps:
  - top row: the title (13px semibold, truncated), then 20px mini buttons `◀` `▶` `S` `M` `L` `×` with tooltips (Move left, Move right, Small (1×1), Wide (2×1), Large (2×2), Remove the card); the current size has a `selected` fill and `accent` border.
  - meta line (11px): `agent gone` (red) when no agent has its address; `Sending…` while a send runs; the last send's error (red), such as "Agent is waiting for you"; otherwise the agent's status and `asked 5m ago`.
  - body: the first 12 lines of `cards/<id>.md`, one 12px line each, "…" as a 13th line when longer, dim "No answer yet" when the file is missing or empty. No Markdown rendering. Lines that do not fit the card are clipped.
  - request line (28px, framed in `input`, muted text, truncated, tooltip "Edit the request"): a click puts it in the composer strip.
  - `Ask update` (26px, `accent` text and border): off (45% opacity) when the agent is gone or a send is running; reads `Sending…` meanwhile.
- **Composer strip** (46px, top border, only while editing): muted `Request · <title>`, an `accent`-framed input, `Cancel` and `Save`. Enter saves, Esc cancels.

## How it behaves

- Store: `~/.config/herdr-app/data/dashboard/cards.json` = `{version: 1, cards: [{id, space, terminal, title, request, cols: 1|2, rows: 1|2, askedAt?, updatedAt}]}`. `terminal` is the agent's address from `agents()` (what `hc` takes), `space` its space id, `title` its terminal title when the card is added (else `space · tab`). Card `id` = `c-` + `Date.now().toString(36)`, a millisecond later when taken. Default request: "Summarize what you are working on and what is left".
- Bodies: `~/.config/herdr-app/data/dashboard/cards/<id>.md`, written by the agent. Removing a card deletes its file.
- Shown or not: a 1 s ticker reads `shared("nav.view")` (from dg-nav). When it becomes `dashboard` (or is unset, without dg-nav) the mod makes the cards folder, reads the store and the bodies, and starts a `watchFolder` loop on the cards folder; every batch re-reads the bodies. When another view is shown it cancels the watch, and the ticker does nothing else. A rejected watch re-reads after 10 s and tries again. While shown, the ticker redraws when the agents' addresses or statuses change, and every 30 s (for "asked 5m ago").
- Seeding: when the store has no cards on the first load of a session, one card per running agent (`seedCards`); with no agents yet, the ticker retries while shown. It happens once per session, so removing the last card does not bring them back until Herdr restarts.
- Ask update: `askUpdate(card, path, agents(), send)` with `send = (terminal, prompt) => hc(["send", terminal, prompt])`, run in a task of its own. The prompt is `Dashboard card "<title>" (<id>): <request>. Write the answer as short Markdown, at most 12 lines, to <path>, replacing the file. Reply "done" in chat.` with `<path>` the card's body file. Exit 0 sets `askedAt`; any other exit (hc refuses a blocked agent) shows "Agent is waiting for you"; a failed start shows its message. The send is never forced. A card with no live agent is not sent.
- Moves, sizes, removals and request edits save at once. Writes run one after another; the expected content is the text last read or written, and when another window changed the file the write retries once against the file's current text. A failed save shows the error line and a "Dashboard not saved" warning toast.

## Built from

Files in `mods/dg-dashboard/`:
- `mod.json`: `{ "place": "none", "title": "Dashboard" }` (a copy of dg-tasks' with the title changed).
- `main.js`: the `Dashboard` view (default export): ticker, watch loop, store, render.
- `cards.js`: pure model: `parseCards`, `serializeCards`, `newId`, `addCard(cards, agent, now)`, `seedCards(agents, now, cards = [])`, `agentsWithoutCard`, `moveCard(cards, id, -1|1)`, `resizeCard(cards, id, "S"|"M"|"L")`, `removeCard`, `setRequest`, `markAsked(cards, id, now)`, `sizeOf`, `gridColumns(width)`, `packGrid(cards, columns)`, `askPrompt(card, path)`, `bodyPreview(text)`, `askUpdate(card, path, agents, send)`, and the constants `MIN_CARD_PX`, `MAX_COLUMNS`, `BODY_LINES`, `SIZES`, `DEFAULT_REQUEST`, `NO_ANSWER`, `WAITING`.

Tests (`bun test dg-dashboard/tests`): `cards.test.mjs`: add, seed (skips agents with a card, distinct ids), move at both edges, resize, remove, request, round trip, `gridColumns` at 300, 700 and 1400 px, `packGrid`, the prompt text, the body preview, and `askUpdate` with an injected `send` (exact arguments, refusal, gone agent, failed start). No test runs `hc`.

Imports: `gpui-kit` (`View`, `div`), `gpui-base` (`h_flex`, `v_flex`, `InputState`, `Input`), `fs/promises` (`mkdir`, `unlink`), `herdr` (`agents`, `appHome`, `checking`, `hc`, `notify`, `readTextFile`, `shared`, `theme`, `watchFolder`, `writeTextFile`). The one `InputState` is made in `init` before the `checking()` return; `init` starts nothing else under `herdr-app check`.

`shared()` keys: reads `nav.view` (`{id, side, collapsed, at}`, from dg-nav). Writes none.

## Watch out

- **Runs programs**: `hc send <terminal> <prompt>` on a click only, never forced. **Network**: none. **Files**: only `~/.config/herdr-app/data/dashboard/`.
- The agent decides whether to follow the request; the file is whatever it writes there (read up to 1 MiB, 12 lines shown).
- `hc send` waits for a draft the person is typing in that terminal (up to 60 s), so a card can show `Sending…` for a while.
- A card follows its terminal address: an agent restarted in a new terminal is "agent gone"; add a new card for it.
