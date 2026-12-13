# Plan: Dashboard bubbles turn an agent's drawn screen back into Markdown

Status: draft, waiting for approval (2026-12-12).

## Goal
Agent bubbles in the Dashboard thread show real Markdown tables, dash bullets and whole paragraphs, rebuilt from the screen text the agent's terminal UI drew. Unread badges work as today. Nothing is lost: what cannot be rebuilt shows as before.

## Approach
One pure function in the chat module rewrites an agent message's screen text in one pass; the thread builder applies it to agent bubbles only.

- **Tables:** a box-drawn table becomes a pipe table with a header row. Row pieces the terminal wrapped are glued back by counting bars; rows drawn over several lines merge cell by cell. Anything unclear keeps its original lines. Alternative: split cells by character position; rejected, wrapping destroys positions.
- **Paragraphs:** two prose lines join only when the next line's first word could not have fit on the previous one. Lists, code, table rows and blank lines are never joined. Alternative: join all adjacent prose lines; rejected, it merges short lines written on purpose.
- **Bullets:** a leading "•" becomes "-".
- **Where it runs:** when the thread is drawn, cached per screen read, so unread counting keeps the raw text. Alternative: rewrite in the screen parser; rejected, every card would show one false unread after the update.
- **Parser fix:** a wrapped table row continuing at column 0 (after a pane resize) no longer ends the message.

## Steps
- T1 Normalizer, thread wiring, parser fix, tests and recipe notes

## Tests
- V1 New chat tests pass: wide wrapped table, column-0 rows, multi-line cells, fallbacks, bullets, paragraphs, speed, raw unread text.
- V2 All Dashboard tests still pass.
- V3 The chat module has no imports; view and unread code untouched; mod validator passes.
- V4 The recipe describes the normalizer and the raw-text unread rule, keeping words other plans pin.
- Manual: in a narrow pane, ask Claude Code for the five-model table; the bubble shows a table.
- Manual: bullets show as a list; wrapped paragraphs read as one block.
- Manual: no card gains an unread badge from the update alone.
- Manual: narrow the pane after a table is drawn; table or raw lines, nothing missing, no status line in the bubble.

## Risks
- Paragraph joining is a heuristic: a short line written on purpose after a near-full line can join it ; a false join only merges two short lines written on purpose into one paragraph line; accepted because the join is only needed if `TextView.markdown` shows soft-wrapped lines apart [UNVERIFIED: M2 checks it; if the renderer already joins them, the join can be dropped].
- A table wider than twice the pane can wrap a border into a piece of only "─", which the parser may take for the input-box rule (already true today).
- Validated by tests only, NOT tested live.

## Open questions
- Join a list item's own wrapped continuation lines? Default: no, list items stay untouched as asked.
- Also turn "◦" and "▪" into "-"? Default: no, only "•" was reported.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`; Dashboard = the `dg-dashboard` mod (projects on the left, an agent's chat thread on the right); `hc read --lines 300 <address>` = Herdr's command that prints a terminal's screen plus 300 history lines; `herdr-app check <dir>` = Herdr's mod validator, prints `check passed`; `TextView.markdown(id, text)` = the gpui-base Markdown view used for agent bubbles (`main.js:437`); bubble = one thread item drawn by `main.js:429-438`; screen text = the plain text `hc read` returns (what the agent's TUI drew, not its Markdown source); box table = a table drawn with the light box characters `┌ ┬ ┐ ├ ┼ ┤ └ ┴ ┘ │ ─`; piece = one physical screen line of a row the terminal wrapped; `seen` = the first 200 characters of the last agent message the person saw, stored per card in `dashboard.json` (`cards.js:153-174`); unread = `unreadCount(messages, seen)` (`cards.js:159`); layer 1 = this screen-only normalizer for every agent; layer 2 = reading Claude Code's JSONL transcripts for exact Markdown (follow-up, not here); plan-dashboard-chat-ui, plan-dashboard-v2, plan-gallery-marketing, plan-rail-git-tabs, plan-usage-opus-and-powertools = other open plans in `docs/tasks/`; Ink = the terminal UI library Claude Code draws with, whose word wrap sets the join rule; gpui-base = the host app's UI toolkit module that provides `TextView`; box character = one of `┌┬┐├┼┤└┴┘│─`; `firstWordLen(B)` = the length of B trimmed, up to its first whitespace.

## Scope
- Repo `C:\Users\dougl\src\herdr-mods`, branch `main` (work on `main`, no branch, no commit by the worker; the session commits).
- `dg-dashboard/mods/dg-dashboard/chat.js:39-53` (parseChat loop: keep column-0 lines of an open box table, behaviour change: yes), `:66-79` (chatItems: agent text normalized, memo per messages array, behaviour change: yes), new code appended after `:79` (`screenMarkdown` and private helpers, behaviour change: yes, addition), header comment `:1-2` (behaviour change: no).
- `dg-dashboard/tests/chat.test.mjs`: import at `:3` gains `screenMarkdown`; 8 cases appended after `:61` (behaviour change: no). Existing test names stay (plan-dashboard-chat-ui V1 pins `chatItems: consecutive tool messages become one group; you and agent messages stay apart`).
- `dg-dashboard/RECIPE.md:53` (chat.js line), `:59` (tests line), `:68` (Claude Code Markdown note), `:69` (unread note) (behaviour change: no, docs).
- Not touched: `main.js`, `cards.js` (V3 asserts it).
- Prerequisites: HEAD `2d8dbf3`; `git status --short` of every owned path is empty (clean, 2026-12-12); tools: `bun` 1.4.5, `herdr-app` (validator), `git`, `grep`, `python3` 3.12; baseline `bun test dg-dashboard/tests` = 31 pass, 0 fail (run 2026-12-12); `herdr-app check dg-dashboard/mods/dg-dashboard` prints `check passed` (run 2026-12-12). Open plans naming owned paths: plan-dashboard-chat-ui (its check 1 runs `bun test dg-dashboard/tests` and pins the `chatItems` test name above; its check 4 pins in RECIPE.md the words `groupProjects unreadCount markSeen chatItems SIDEBAR_W SELECTED_MS ScrollHandle tasks.runs dashboard.json` and forbids `askPrompt|layoutRows|Ask update|agents\.alerts|MAX_COMPOSERS`); plan-dashboard-v2 (its checks 5 and 10 run `bun test dg-dashboard/tests`; its check 10 pins `TextView\.markdown\(` in `main.js`, untouched); plan-gallery-marketing (owns `dg-dashboard/RECIPE.md` in T2; its check 4 re-runs every other plan's README/RECIPE checks, so this plan's V4 joins that set); plan-rail-git-tabs (draft; T5 owns `dg-dashboard/RECIPE.md:3`, `:7`, outside this plan's ranges); plan-usage-opus-and-powertools (lists the paths in an as-built git status only, pins nothing).

## Task Table
| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Normalizer, thread wiring, parser fix, tests and recipe notes | medium | mid | Modify `dg-dashboard/mods/dg-dashboard/chat.js`; Modify `dg-dashboard/tests/chat.test.mjs`; Modify `dg-dashboard/RECIPE.md` | - | 1 | V1, V2, V3, V4 |
| T2 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-dashboard-screen-markdown.md` | T1 | 2 | `python3 -I C:/Users/dougl/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-dashboard-screen-markdown.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks
```verify
V1: T=dg-dashboard/tests/chat.test.mjs; bun test $T && grep -qF 'test("screenMarkdown: a wide box table wrapped by the terminal becomes a pipe table' $T && grep -qF 'test("screenMarkdown: a wrapped row continued at column 0 stays in the message and in the table' $T && grep -qF 'test("screenMarkdown: rows drawn over several lines merge their cells per column' $T && grep -qF 'test("screenMarkdown: an unfinished or ambiguous table keeps its original lines' $T && grep -qF 'test("screenMarkdown: leading bullets become dashes' $T && grep -qF 'test("screenMarkdown: hard-wrapped paragraph lines join; lists, code, tables and breaks stay' $T && grep -qF 'test("screenMarkdown: unchanged text, idempotent, and linear on a large screen' $T && grep -qF 'test("chatItems: agent text is normalized; parseChat messages and lastResponse stay raw' $T
V2: bun test dg-dashboard/tests
V3: D=dg-dashboard/mods/dg-dashboard; ! grep -qE '^[[:space:]]*import[[:space:]]' $D/chat.js && grep -qE '^export function screenMarkdown\(' $D/chat.js && git diff --quiet 2d8dbf3 -- $D/main.js $D/cards.js && herdr-app check $D 2>&1 | grep -q 'check passed'
V4: C=dg-dashboard/RECIPE.md; grep -qF 'screenMarkdown' $C && ! grep -qF 'so a bubble approximates the answer' $C && grep -qiF 'raw screen text' $C && grep -qF 'JSONL' $C && for w in groupProjects unreadCount markSeen chatItems SIDEBAR_W SELECTED_MS ScrollHandle tasks.runs dashboard.json; do grep -qF "$w" $C || exit 1; done && ! grep -qE 'askPrompt|layoutRows|Ask update|agents\.alerts|MAX_COMPOSERS' $C
```

## Decisions
1. **One exported pure function `screenMarkdown(text)` in `chat.js`, no imports.** Input: one agent message's text as `parseChat` produced it (lines already stripped of the 2-space message indent, `chat.js:50`). Output: a string. Never throws on any string; non-string input is coerced with `String(x ?? "")`. Linear: one pre-pass for the width W, one main pass; a failed table block is the lines from `┌` up to but NOT including the line that made it fail (end of text, blank line, or a line that is neither a border piece, a content piece nor a continuation); the block is emitted verbatim and scanning resumes AT the failing line, which is scanned as a normal line (so a `• x` right after a broken block becomes `- x`); lines of a failed block never take part in a paragraph join, as A or as B.
2. **Main pass, per line, in this order:**
   - Fence: a line matching `/^\s*(```|~~~)/` toggles fence state; fence lines and lines inside are emitted verbatim (no bullets, tables or joins).
   - Box table: a line whose `trimStart()` begins with `┌` starts a table attempt (Decision 3). On success the rows are emitted, with one blank line inserted before and after when the neighbouring emitted line is not blank (some Markdown renderers do not let a table interrupt a paragraph). On failure every line of the block is emitted verbatim.
   - Bullet: `/^(\s*)•(\s|$)/` becomes `$1-$2`.
   - Paragraph join (Decision 4), else emit the line.
3. **Box table rebuild (light square set only)** [UNVERIFIED: not seen on a live screen; manual step M5 records it]**:**
   - Border piece = a line made only of `─┌┬┐├┼┤└┴┘` and spaces. A border is complete when its trimmed text ends with `┐`, `┤` or `┘`. Pieces of one border join with `""` (trimmed).
   - Columns = count of `┬` in the completed top border + 1. Fewer than 2 columns = failure (a one-column box is a UI frame, not a table).
   - Content row: starts at a piece whose trimmed text begins with `│`. Pieces are appended until the joined text holds exactly columns + 1 `│` and ends with `│`. Join rule: `""` when the previous piece ends with `│` or the next begins with `│`, else `" "` (Claude Code's Ink word-wrap drops the space at the break) [UNVERIFIED: not seen on a live screen; manual step M5 records it]. More bars than columns + 1, or columns + 1 bars without a trailing `│` = failure.
   - Cells = split on `│`, drop the empty first and last, trim, collapse inner whitespace to one space, escape `|` as `\|`.
   - Separator borders (`├`) split logical rows. If the table has 2 or more separators, all content rows between two separators merge into one logical row; the group above the first separator is the header row, cell texts joined per column with `" "` (empty parts skipped): Claude Code draws multi-line cells this way [UNVERIFIED: not seen on a live screen; manual step M5 records it]. If it has exactly 1 separator, the rows above it merge into the header and each content row below is its own row. With 0 separators, the first content row is the header.
   - End: the completed bottom border (`└ … ┘`). Failure if the text ends first, a blank line appears, or a line is neither a border piece, a content piece, nor a continuation of the current incomplete piece.
   - Output: `| h1 | h2 |`, `| --- | --- |`, then one `| … |` line per row, prefixed with the top line's leading whitespace.
4. **Paragraph join.** W = the longest line (in characters, `[...line].length`) of the input text. Join line B onto the previously emitted line A with one space when all hold: W ≥ 40; A and B are not blank; A is a prose line (not a list item `/^\s*([-*+]|\d+[.)])\s/`, not a heading `#`, not starting with `|`, `>` or a box character, indent < 4, not inside a fence, not table output); B starts no block (same tests, and not a fence or a box character); B has the same indent as A; and `lastLen(A) + 1 + firstWordLen(B) > W`, where `lastLen` is the length of A's last physical line (so chains work). Reason: if B's first word had fit, the terminal would not have broken there. W is never larger than the real pane text width, so every real wrap passes; a false join only merges two short lines written on purpose into one paragraph line; accepted because the join is only needed if `TextView.markdown` shows soft-wrapped lines apart [UNVERIFIED: M2 checks it; if the renderer already joins them, the join can be dropped].
5. **Wiring in `chatItems`, memoized.** Agent items get `text: screenMarkdown(m.text)`; `you` and `tools` items are unchanged. A module-level `WeakMap` keyed by the messages array returns the same items array on repeat calls: `main.js:427` calls `chatItems` on every render, while `parseChat` makes a new array only on each screen read (every 2 s for the open thread, `RECIPE.md:67`). Callers must not mutate the returned items (no caller does: `main.js:429-445`).
6. **Unread and `seen` use the raw text.** `parseChat` messages stay raw, so `lastResponse` (`main.js:128`, `:360`), `markSeen` and `unreadCount` (`main.js:355`, `cards.js:159-174`) are unchanged. Why: the stored `seen` values in `dashboard.json` are raw prefixes; normalized keys would miss them and every card would show 1 false unread (`RECIPE.md:69`: a seen text no longer found counts 1); and both sides of the comparison must come from the same text, which parseChat already gives.
7. **parseChat keeps column-0 table continuations.** In the loop at `chat.js:39-52`, once a line pushed into an agent message begins (trimmed) with `┌`, that message is "in a table" until a pushed line's trimmed text ends with `┘` (or the message ends). While in a table, a non-blank line that does not start with whitespace, is not a `❯`/`●` marker, and either begins with a box character (`┌┬┐├┼┤└┴┘│─`) or contains `│` is pushed (unstripped) instead of ending the message (`chat.js:45`); any other column-0 line ends the message as today. The check runs after the `cur.cut` test: once `⎿` has set `cur.cut`, no column-0 line is kept. Reason: after a pane resize the terminal reflows long rows with continuations at column 0 [UNVERIFIED: the real wrap form is checked by manual step M4/M5]; today they end the message and the rest of the table is lost.

## Alternatives considered
- Layer 2, Claude Code JSONL transcripts: exact Markdown, but Claude-only, needs file access and session mapping; follow-up as asked.
- Normalizing inside `parseChat`: changes `seen` keys (Decision 6) and the existing `parseChat` deepEqual tests (`chat.test.mjs:20-35`).
- Column positions to split cells: the terminal wrap breaks positions; bar counting is position-free.
- Caching per message text in a Map: needs eviction; a WeakMap on the messages array frees itself and covers the render loop, which is where the repeated work is.
- Rounded `╭╮╰╯`, heavy and double box sets: Claude Code uses them for UI frames, not Markdown tables [UNVERIFIED: not seen on a live screen; manual step M5 records it]; rebuilding them risks turning a frame into a table.

## Non-goals
- Restoring code fences, headings or emphasis that the agent's TUI removed.
- The sidebar preview (`main.js:360`) and `you` bubbles stay raw.
- No change to `main.js`, `cards.js`, the read interval or `MAX_TEXT`.

## Risks
- Paragraph false joins (Decision 4), accepted.
- A border wrapped into a piece of only `─` (table wider than 2x the pane) may match `RULE` (`chat.js:4`) and cut the screen; already true today, accepted.
- `MAX_TEXT` (`chat.js:7`) can cut a long table: it then keeps its raw lines (test 4 covers it).
- A wrapped cell piece at column 0 that starts with `❯ ` or `● ` would still start a new message; rare, accepted.

## Rollback
`git revert` the T1 commit; no data or store format changes (`dashboard.json` untouched).

## Context
- `dg-dashboard/mods/dg-dashboard/main.js:235-238`: `hc read --lines 300` then `parseChat(r.stdout)` into `l.chat`.
- `main.js:427`, `:437`: `chatItems(l.chat?.messages)` on every render; agent text into `TextView.markdown`.
- `main.js:128`, `:355`, `:360`: `markSeen(..., lastResponse(chat.messages))`, `unreadCount(messages, card.seen)`, preview first line.
- `cards.js:153-174`: `seenKey` (200 chars), `unreadCount`, `markSeen`.
- `chat.js:4` RULE, `:7` MAX_TEXT, `:39-52` message loop, `:45` column-0 line ends a message, `:50` 2-space strip, `:66-79` chatItems.
- `chat.test.mjs:1-61`: 6 existing tests, `node:test` API under `bun test`.
- `RECIPE.md:53`, `:59`, `:67-69`.
- Explorers (explorer-1..3, haiku/low): main.js wiring, RECIPE/test command, open-plan pins and lessons.md (no rule on chat or markdown). No consultant: the planner runs on the strong tier.
- Reading live agent screens with `hc read` to confirm the real wrap form was denied by the permission check; the wrap form stays [UNVERIFIED] (manual step M5).

## Task detail
### T1
Edit `chat.js` per Decisions 1-7: append `screenMarkdown` and its private helpers after `chatItems`; change `chatItems` (Decision 5); change the `parseChat` loop (Decision 7); update the header comment to mention the normalizer. Then add the 8 tests below to `chat.test.mjs` (exact names, V1) and edit `RECIPE.md`:
- `:53` chat.js line: add `screenMarkdown(text)` (box tables to pipe tables, hard-wrapped paragraph lines joined, `•` to `-`; a table it cannot rebuild keeps its lines), `chatItems` gives agent items normalized text and is memoized per messages array, and `parseChat` keeps column-0 lines of an open box table.
- `:59` tests line: `chat.test.mjs` also covers `screenMarkdown`.
- `:68` replace with: Claude Code draws Markdown in the terminal; `screenMarkdown` rebuilds box tables, joins hard-wrapped paragraph lines and turns `•` into `-`, but code fences and `#` marks stay gone and a table it cannot rebuild shows its screen lines; exact Markdown would need Claude Code's JSONL transcripts (layer 2, a follow-up). Other agents get the same pass on their screen lines.
- after `:69` add a new bullet: unread and `seen` use the raw screen text, not the normalized bubble text, so stored `seen` values keep matching.
Run V1-V4.

Fixture A (test 1), a Claude Code screen in a 60-column pane: the table is 90 columns wide and Ink word-wrapped at 58 with a 2-space indent. Use these literal lines, preceded by `"● Here are the results:"`, `""` and followed by `""`, `"  Nova Sonic is not supported."`, `"✻ Churned for 3s"`, `R`, `"❯ "`, `R`:
```text
"  ┌────────────────┬───────────────────────────────────┬────",
"  ─────────────────┬─────────────┐",
"  │ model          │ path                              │",
"  tokens in/out       │ latency     │",
"  ├────────────────┼───────────────────────────────────┼────",
"  ─────────────────┼─────────────┤",
"  │ haiku-5.5      │ native                            │",
"  about 950 / 55      │ 1–2 s       │",
"  ├────────────────┼───────────────────────────────────┼────",
"  ─────────────────┼─────────────┤",
"  │ sonnet-5.5     │ native                            │",
"  about 950 / 55      │ 1–1.5 s     │",
"  ├────────────────┼───────────────────────────────────┼────",
"  ─────────────────┼─────────────┤",
"  │ luna-6         │ native                            │",
"  about 425 / 78      │ about 1.2 s │",
"  ├────────────────┼───────────────────────────────────┼────",
"  ─────────────────┼─────────────┤",
"  │ ergo-1         │ native                            │",
"  about 510 / 198–454 │ about 2 s   │",
"  ├────────────────┼───────────────────────────────────┼────",
"  ─────────────────┼─────────────┤",
"  │ nova-sonic-2.5 │ unsupported (ValidationException) │ 0 /",
"  0               │ about 0.5 s │",
"  └────────────────┴───────────────────────────────────┴────",
"  ─────────────────┴─────────────┘",
```
Expected agent bubble text (via `chatItems(parseChat(screen).messages)`):
```text
Here are the results:

| model | path | tokens in/out | latency |
| --- | --- | --- | --- |
| haiku-5.5 | native | about 950 / 55 | 1–2 s |
| sonnet-5.5 | native | about 950 / 55 | 1–1.5 s |
| luna-6 | native | about 425 / 78 | about 1.2 s |
| ergo-1 | native | about 510 / 198–454 | about 2 s |
| nova-sonic-2.5 | unsupported (ValidationException) | 0 / 0 | about 0.5 s |

Nova Sonic is not supported.
```
(Generated 2026-12-12 (a synthetic fixture, not a captured screen) by a scratch script drawing the table with cell padding 1 and word-wrapping at 58; the `0 /` + `0` break inside a cell is intended.)

## Tests
- T1, `chat.test.mjs`, exact names:
  1. `screenMarkdown: a wide box table wrapped by the terminal becomes a pipe table`: Fixture A through `parseChat` + `chatItems` gives the expected text exactly; `screenMarkdown` on the unwrapped 13-line table gives the same 7 table lines.
  2. `screenMarkdown: a wrapped row continued at column 0 stays in the message and in the table`: the 13 unwrapped table lines (indent 2), each cut every 58 characters with continuations at column 0 and no trimming, in a screen like Fixture A. One agent message holds the table and `Nova Sonic is not supported.`; the bubble has 7 lines starting with `|`; with all whitespace removed, every cell text of the five models appears; `✻ Churned` is not in it. Also a `✻ Churned…` line after an unclosed table still ends the message.
  3. `screenMarkdown: rows drawn over several lines merge their cells per column`: a 2-column table with a separator between every row where one row's second cell spans 2 lines gives `| alpha | wraps in the cell |`; a table with only the header separator gives one row per content line.
  4. `screenMarkdown: an unfinished or ambiguous table keeps its original lines`: no bottom border (cut with `…`), a row with an extra `│`, a blank line inside, and a one-column box each come back unchanged line for line; a `• x` line after the broken block still becomes `- x`.
  5. `screenMarkdown: leading bullets become dashes`: `• one`, `• two`, `  • nested` become `- one`, `- two`, `  - nested`; `a • b` and a `•` inside a fence are unchanged.
  6. `screenMarkdown: hard-wrapped paragraph lines join; lists, code, tables and breaks stay`: a paragraph wrapped at about 60 columns joins into one line; `Done.` then `Next.` stay apart; list items, a fenced block, a 4-space indented block, pipe rows and blank lines are unchanged; a text whose longest line is under 40 characters is returned unchanged.
  7. `screenMarkdown: unchanged text, idempotent, and linear on a large screen`: `""` gives `""`; plain short text comes back equal; `screenMarkdown(screenMarkdown(x)) === screenMarkdown(x)` for Fixture A's agent text; 20,000 lines alternating `┌──┬──` and `x` return unchanged in under 1,000 ms.
  8. `chatItems: agent text is normalized; parseChat messages and lastResponse stay raw`: for Fixture A, the parseChat agent message and `lastResponse` still contain `┌`; the chatItems agent text equals `screenMarkdown(raw)`; calling `chatItems` twice on the same array returns the same object (`===`).
- The 6 existing tests run unchanged (V2).
- T2: n/a: the session runs verify_plan.py.

## Manual steps
Validated by tests only, NOT tested live. After installing the mod in Herdr (`herdr-app` mod reload or restart):
- M1: In a Claude Code terminal about 60 columns wide, ask for the five-model table from Fixture A; open its card in the Dashboard: the bubble shows a rendered table with 5 rows.
- M2: Ask for a bulleted list and a long paragraph: the bubble shows a list and unbroken paragraphs.
- M3: After the update, no card shows a new unread badge for an answer already seen.
- M4: Narrow the pane after a table is drawn, wait for the next read: the bubble shows a table or the raw lines, no text missing, and the `✻` status line is not inside the bubble.
- M5: Run `hc read --lines 300 <terminal>` on a pane with a wide table and record the box characters, whether every row has a separator, how a wrapped cell breaks (space kept or dropped) and the wrap form (wrapped pieces at column 2 for Ink or column 0 for reflow); both are handled, but record what you see in As built.

## Todo
- [ ] T1 normalizer, chatItems wiring, parseChat fix (V1, V3)
- [ ] T1 tests in chat.test.mjs (V1, V2)
- [ ] T1 RECIPE.md notes (V4)
- [ ] M1-M5 live checks (none)
- [ ] T2 verify and close

## As built at close
