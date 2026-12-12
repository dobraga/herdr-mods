# Plan: Dashboard cards show the conversation and send messages

Status: superseded by plan-dashboard-chat-ui (2026-12-12): implemented in e6f0d07, checks V1-V4 passed there (planner run); its manual checks moved to plan-dashboard-chat-ui.

## Goal

An expanded agent card shows the conversation read from the agent's screen (your messages, its answers, its tool lines) and a text box: Enter types the text into the agent. A collapsed card shows the agent's last answer. Nothing is typed while the agent waits for you.

## Approach

The Dashboard already reads each agent's screen; it now reads 300 lines of history too, in the same call, and splits them into messages. Sending uses the same command as Ask update.

- Source: the screen, not session files (your decision). Parsing knows Claude Code's markers; when nothing parses, the expanded card shows the screen's last lines and the collapsed card the Markdown answer, as today.
- Collapsed card: the last answer replaces the Markdown answer (which moves to the expanded card). Alternative: both; rejected, the card would double in height.
- Text box: one per expanded card, from a pool of 8 made at start (the toolkit cannot make one later). Alternative: the bottom request strip; rejected, you asked for a box on the card.
- Ask update, the request and the Markdown answer stay on the expanded card, under the text box.

## Steps

- T1 Message parser, safe send, conversation and text box on cards, docs

## Tests

- V1 Parser and send tests pass (messages, draft ignored, tool output dropped, dash-safe send, refusal).
- V2 The mod passes Herdr's check and reads history, parses it and sends safely.
- V3 The checks other open plans hold on the Dashboard still pass.
- V4 README and RECIPE describe the conversation, the text box and the read.
- Manual: expand a Claude Code card: messages in order; collapsed shows the last answer.
- Manual: type a message and press Enter: the agent gets it, the box clears, the conversation updates.
- Manual: agent in a permission dialog: Enter types nothing and the card says it is waiting for you.
- Manual: a message starting with `--force` is typed as text.
- Manual: a non-Claude agent shows its screen lines; a ninth expanded card shows the pool note.

## Risks

- The parser follows Claude Code's current screen; a format change falls back to plain screen lines.
- Reading 300 lines instead of one screen makes each read larger (still one call per agent, at most every 10 s, only while the Dashboard is shown).
- A reply whose first word is followed by `(`, like `Bash(…)`, is shown as a tool line.

## Open questions

- Gate B1: Commit T1 on `main` directly, or branch first and open a PR? Default: commit on `main` (recent history does this); Rollback then means reverting that commit.
- Should codex and pi get their own markers? Default: no, they show screen lines until their screens are captured.
- Collapsed card when both a last answer and a Markdown answer exist? Default: the last answer.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; Dashboard = the `dg-dashboard` mod, the `dashboard` page view of dg-nav; `hc` = Herdr's CLI (`hc read <t> --lines N` prints the screen plus N history lines, `hc send <t> <text>` pastes text and presses Enter, refusing a blocked agent unless `--force`); card = one Dashboard agent card (store entry `{id, space, spaceName, label, request, expanded, askedAt?, updatedAt}`); extra = the Markdown an agent writes to `cards/<id>.md` on Ask update; live entry = the per-card object in `this.live` of `main.js` (`{status, seq, readAt, reading, line}`); message = `{ role: "you" | "agent" | "tool", text }` parsed from a screen; tail = the last 40 lines of a screen above its input box; input box = the agent's own prompt area between the last two rule lines of a Claude Code screen; composer = a text box on an expanded card, an `InputState` lent from the pool; pool = the 8 `InputState`s made in `init`; `InputState`/`Input`/`TextView` = gpui-base widgets (`gpui-kit.d.ts:21457-21504`); plan-dashboard-v2, plan-rail-git-tabs = other open plans in `docs/tasks/`; Ask update = the expanded card's button that sends the card's request to the agent with `hc send`; `herdr-app check <dir>` = Herdr's mod validator.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (the session branches first if the person wants a PR). Only `dg-dashboard` changes.

- `dg-dashboard/mods/dg-dashboard/chat.js`: new, pure (`parseChat`, `lastResponse`).
- `dg-dashboard/mods/dg-dashboard/cards.js:39-52`: `askUpdate` calls the new `sendMessage` (behaviour change: yes, its `hc send` argv gains `--`; results are the same); new exports `sendMessage`, `sendArgs`.
- `dg-dashboard/mods/dg-dashboard/main.js:14-36` (imports, constants), `:47-83` (`init`: pool, `this.slots`), `:112-128` (`tick`: lend the pool), `:168-183` (`readScreen`: `--lines`, `parseChat`), `:280-325` (`toggle` forces a read; `ask` uses `sendArgs`; new `sendFrom`), `:357-396` (`agentCard`). Behaviour change: yes.
- `dg-dashboard/tests/chat.test.mjs`: new. `dg-dashboard/tests/cards.test.mjs`: cases appended after `:69` (existing cases unchanged).
- `dg-dashboard/README.md:5`, `:11`, `:41`, `:45` and `dg-dashboard/RECIPE.md:3`, `:17-19`, `:29`, `:32`, `:50-51`, `:56`, `:58`, `:64-66` plus new lines (docs; behaviour change: no).
- Not touched: `live.js` (`lastLine` stays as it is), `look.js`, `exec-limit.js`, `dashboard.svg`, the store format, other mods.

Prerequisites: HEAD `83b1e21` (`git rev-parse --short HEAD`, 2026-12-12); `git status --short` clean, so every owned path is clean. Tools: `bun` 1.3.11, `herdr-app`, `rg`, `awk`; `hc` for the manual steps. Baseline 2026-12-12 at `83b1e21` (planner): `bun test dg-dashboard/tests` 26 pass, 0 fail; `herdr-app check dg-dashboard/mods/dg-dashboard` passed. Open plans naming owned paths: plan-dashboard-v2 (check 5 pins the test names of `cards.test.mjs` and `live.test.mjs` and no `herdr`/`gpui` import in `cards.js`, `live.js`; check 10 pins in `main.js` `TextView.markdown(`, `["read", `, `exec as hostExec`, `this.offSleep = exec.useSleep(`, `dashboard.json`, the header line, seven `shared("<key>")` reads, `bindCards(`, `orderCards(`, `layoutRows(`, `"--shortstat"`, and `page tab` in `README.md`, `tasks.runs` and `dashboard.json` in `RECIPE.md`); plan-rail-git-tabs (check 5 pins `page tab` and `ctrl-space 6` in `dg-dashboard/README.md`, no `ctrl-space 9`, and runs `bun test dg-dashboard/tests` with eleven other suites). All three pass at `83b1e21` (planner run, 2026-12-12); V3 re-runs them.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Chat parser, dash-safe send, conversation and composer on cards, docs | medium | mid | Create `dg-dashboard/mods/dg-dashboard/chat.js`; Modify `dg-dashboard/mods/dg-dashboard/cards.js`; Modify `dg-dashboard/mods/dg-dashboard/main.js`; Create `dg-dashboard/tests/chat.test.mjs`; Modify `dg-dashboard/tests/cards.test.mjs`; Modify `dg-dashboard/README.md`; Modify `dg-dashboard/RECIPE.md` | - | 1 | V1, V2, V3, V4 |
| T2 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-dashboard-chat.md` | T1 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-dashboard-chat.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: T=dg-dashboard/tests; bun test $T && rg -q 'test\("parseChat: you, agent and tool messages from a Claude Code screen' $T/chat.test.mjs && rg -q 'test\("parseChat: the input box and its draft are not a message' $T/chat.test.mjs && rg -q 'test\("parseChat: tool output after ⎿ is dropped' $T/chat.test.mjs && rg -q 'test\("parseChat: a screen with no markers gives no messages and its tail' $T/chat.test.mjs && rg -q 'test\("lastResponse: the last agent message; none gives empty' $T/chat.test.mjs && rg -q 'test\("sendMessage: sends the trimmed text once; blank text sends nothing' $T/cards.test.mjs && rg -q 'test\("sendMessage: a refusal is Agent is waiting for you; a null address is No agent' $T/cards.test.mjs && rg -q 'test\("sendArgs: the text goes after -- so a leading dash is never a flag' $T/cards.test.mjs && ! rg -q 'from "(herdr|gpui-kit|gpui-base)"' dg-dashboard/mods/dg-dashboard/chat.js dg-dashboard/mods/dg-dashboard/cards.js
V2: D=dg-dashboard/mods/dg-dashboard; herdr-app check $D 2>&1 | grep -q 'check passed' && rg -qF '["read", "--lines", String(HISTORY_LINES), agent.address]' $D/main.js && rg -q 'const HISTORY_LINES = 300;' $D/main.js && rg -q 'const MAX_COMPOSERS = 8;' $D/main.js && rg -q 'parseChat\(' $D/main.js && rg -q 'lastResponse\(' $D/main.js && rg -q 'sendMessage\(' $D/main.js && rg -q 'hc\(sendArgs\(' $D/main.js && ! rg -q 'hc\(\["send"' $D/main.js && ! rg -qF '"--force"' $D/main.js $D/cards.js $D/chat.js && test "$(rg -n -m1 'InputState\.new\(\{ placeholder: "Message the agent' $D/main.js | cut -d: -f1)" -lt "$(rg -n -m1 'if \(checking\(\)\) return;' $D/main.js | cut -d: -f1)" && rg -q 'sendFrom\(' $D/main.js
V3: for p in plan-dashboard-v2:V5 plan-dashboard-v2:V10 plan-rail-git-tabs:V5; do f=docs/tasks/${p%%:*}.md; id=${p#*:}; test -f $f || continue; l=$(awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' $f | rg "^$id: "); test -n "$l" || exit 1; bash -c "${l#*: }" >/dev/null 2>&1 </dev/null || { echo "pin failed: $p"; exit 1; }; done
V4: rg -qi 'last answer' dg-dashboard/README.md && rg -qi 'message' dg-dashboard/README.md && rg -q 'Enter' dg-dashboard/README.md && rg -qF -- '--lines' dg-dashboard/RECIPE.md && rg -q 'chat\.js' dg-dashboard/RECIPE.md && rg -q 'parseChat' dg-dashboard/RECIPE.md && rg -q 'sendArgs' dg-dashboard/RECIPE.md && rg -q 'MAX_COMPOSERS|pool' dg-dashboard/RECIPE.md
```

The session runs each check with `bash -c` from the repo root. V3 skips a plan that was archived meanwhile (its pins no longer bind).

## Decisions

1. **D1 One read, with history (T1).** `readScreen` calls `screen("hc", ["read", "--lines", String(HISTORY_LINES), agent.address], { on })` with `HISTORY_LINES = 300`, for every card, on the same trigger as today (`main.js:148`: status changed, or `seq` changed and the last read is 10 s old). From the one stdout it sets `l.line = lastLine(stdout)` (unchanged) and `l.chat = parseChat(stdout)`. A read is forced (`l.status = null` on the live entry) when a card is expanded (`toggle`) and after a successful send, so the conversation shows the new turn without waiting 10 s. `hc read --lines <N>` prints N history lines above the screen (`hc read --help`, 2026-12-12).
2. **D2 Parser `chat.js` (T1).** `parseChat(screen)` returns `{ messages, tail }`:
   - Lines: `\r\n` to `\n`, split, each `trimEnd`. Rule = trimmed line matching `/^[─━═]{10,}$/` (the `live.js:4` rule). With two or more rules the lines are cut at the second last rule (the input box and the footer below it go, as `lastLine` does, `live.js:14`); with fewer than two rules all lines are kept (as `lastLine` does, `live.js:14`).
   - `tail` = the last 40 of the kept lines, joined with `\n`, outer blank lines trimmed.
   - Walk the kept lines with a current block (or none). A line starting at column 0 with `❯ ` or `> ` starts a `you` block (text after the marker); with `● ` or `⏺ ` starts an `agent` block. Any other non-blank line at column 0 (status lines such as `✻ …`, `※ recap: …`, banners) ends the current block and starts none. A line starting with whitespace continues the current block (lost when there is none), with its first two spaces removed; a line whose trimmed text starts with `⎿` sets the block's `cut` flag (the `⎿` line itself is dropped), and from then on the block drops every line until the next column-0 line. Blank lines inside a block are kept.
   - A finished block: text = its lines joined with `\n`, outer blank lines trimmed; empty text is dropped. An `agent` block whose first line matches `/^[A-Za-z_][\w.:-]*\(/` or contains `(ctrl+o to expand)` becomes `{ role: "tool", text: <first line> }`.
   - Only the last 30 messages are returned; each text over 4000 characters is cut to 3999 and `…`.
   - `lastResponse(messages)` = the text of the last `agent` message, or `""`.
   Markers come from a live Claude Code screen (`hc read t1cx --lines 150`, 2026-12-12: `❯` user lines at column 0, `●` answers, `  ⎿` tool output, `✻`/`※` status lines, the input box between the last two rules holding an unsent draft) and agree with dg-inbox `lastMessage` (`dg-inbox/mods/dg-inbox/asks.js:106-118`). The Dashboard keeps its own copy: mods do not import each other.
3. **D3 Collapsed card (T1).** Below the last line (unchanged), when `lastResponse(l.chat?.messages ?? [])` is not empty: that text, one `div` per line (an empty line is `" "`), monospace (`font`), 11.5 px, `t.foreground`, inside `div().flex_none().max_h(96).overflow_hidden()`. Otherwise the extra as today (`main.js:385-386`, collapsed `max_h(96)`). Multi-line text is drawn one row per line because no mod relies on `\n` inside a `div` (explorer-1 follow-up: `dg-file-view/mods/dg-file-view/main.js:436-438` splits lines; `TextView.markdown` would re-render terminal output such as box tables).
4. **D4 Expanded card (T1), top to bottom.** Title row, meta, tags, last line (as today); the conversation; the composer; the extra in full (`TextView.markdown`, as today) or `NO_ANSWER`; the request line and Ask update (as today, `main.js:388-395`). Conversation: when `l.chat?.messages.length`, the newest 20 messages, preceded by a dim 11 px line `N earlier messages` when more exist; `you` = a block with `t.background` fill, `s.r(7)` radius, 8/4 px padding, a muted 11 px label `You` above the text; `agent` = the text, `t.foreground`; `tool` = one truncated 11 px `t.dim` line. Text rows as in D3 at 12 px, monospace. With no messages: the `tail` lines, 11.5 px `t.dim` monospace; with no read yet, nothing.
5. **D5 Composer pool (T1).** `MAX_COMPOSERS = 8`. In `init`, before `if (checking()) return;`, `this.pool = Array.from({ length: MAX_COMPOSERS }, (_, i) => { const s = InputState.new({ placeholder: "Message the agent (Enter sends)" }); s.on("submit", (_e, cx) => this.sendFrom(i, cx)); return s; })` and `this.slots = new Map()` (card id to pool index). Same pattern as dg-inbox (`dg-inbox/mods/dg-inbox/main.js:45-47`: "InputState.new cannot run in render or after an await"); an expanded card restored from the store gets no click, so lazy creation on click would miss it. `tick`, after `orderCards`: a slot whose card is no longer bound or no longer expanded is freed and its input cleared (`set_value("")`); each bound expanded card without a slot, in the order `orderCards` gives (`cards.js:147`: Blocked, Waiting, Working, Idle; within a state the longest wait first), takes the lowest free index. The redraw signature `sig` in `tick` (`main.js:126`) includes the slot map (`[...this.slots]`), so a slot change redraws. A card without a slot shows, in place of the composer, a dim 11 px line `Collapse another card to message this one`. The composer row: `h_flex` with `s.field` height, `s.r(7)` radius, border `t.input` (`t.accent` while sending), `Input.new(this.pool[i]).w_full().text_size(12.5)`, and `on_key_down` Esc: `set_value("")`, `blur()`, `cx.stop_propagation()` (the input emits no Esc event, explorer-1). The composer row has `.on_mouse_down("left", stop)` as the request line does (`main.js:393`), so a click focuses the input and never toggles the card; the Esc handler tests `e.key === "escape"` (`main.js:443`).
6. **D6 Send (T1).** `cards.js`: `sendArgs(address, text) = ["send", address, "--", text]`; `sendMessage(address, text, send)`: blank `text` (after `trim`) returns `{ ok: false, error: null }` and calls nothing; null address returns `{ ok: false, error: NO_AGENT }`; else `send(address, text.trim())`: exit 0 is `{ ok: true }`, another exit `{ ok: false, error: WAITING }`, a throw `{ ok: false, error: <message, 200 chars> }`. `askUpdate` becomes `sendMessage(address, askPrompt(card, path), send)` with the same results (its tests stay as they are). `main.js` passes `send = (terminal, text) => hc(sendArgs(terminal, text))` to both. `sendFrom(i, cx)`: the card owning slot `i`; skipped when none or when `this.status.get(id)?.sending`; sets `sending`, then in `cx.spawn` runs `sendMessage(address, this.pool[i].value(), send)`; ok: `set_value("")` on that input (if it is still that card's slot) and `l.status = null`; error: the text stays, the meta line shows the error (the existing `status` map, `main.js:371`). `{ ok: false, error: null }` changes nothing. No `--force` anywhere: `hc send` refusing a blocked agent is the one rule, as for Ask update (`README.md:45`). Evidence for `--`: `hc send <missing> "--force"` fails with `required arguments were not provided: <TEXT>` (parsed as the flag), `hc send <missing> -- "--force hello"` reaches the terminal lookup (`not_found`) (planner, 2026-12-12).

## Alternatives considered

- **Session transcripts (`~/.claude/projects/*.jsonl`) as the source:** rejected by the person; the screen works for every agent app and every machine the Dashboard already reads.
- **A second `hc read` with history only for expanded cards:** rejected; two processes per agent where one with 300 lines serves both views.
- **Parse with `TextView.markdown`:** rejected; the screen is already rendered (box tables, wrapped lines), Markdown would mangle it.
- **One composer in the bottom strip (like the request editor):** rejected; the person asked for a box on the expanded card.
- **Create an `InputState` on the expand click:** rejected; cards saved as expanded open without a click, and `InputState.new` cannot run after an await (`dg-inbox/mods/dg-inbox/main.js:45`).
- **Skip the send when the agent is blocked (waiting for the person):** rejected as a second rule; `hc send` already refuses and the card shows `WAITING`, as Ask update does.
- **Share dg-inbox's `asks.js`:** rejected; mods do not import each other, and `lastMessage` reads only the last 80 lines.

## Non-goals

- Markers for codex, pi or other apps (Open question).
- Multi-line messages, Shift+Enter, history of sent messages.
- Answering a question or permission dialog from the card (the Inbox does that).
- The remote-machine argument of `hc` (`screen` drops `on`, `main.js:27`): unchanged.

## Risks

- Claude Code changes its markers: `parseChat` finds no message and the card shows the tail [UNVERIFIED: Manual 1].
- Read size: 300 history lines per read instead of one screen [UNVERIFIED: cost not measured, Manual 1]; still one process per agent, at most every 10 s, only while shown.
- An answer whose first line looks like `Name(…)` is drawn as a tool line.
- `hc send` waits up to 60 s for a draft the person is typing in that terminal (`RECIPE.md:66`); the card shows `Sending…` meanwhile.
- Terminal-wrapped lines are drawn as separate rows; a narrow collapsed card wraps them again.
- A screen whose history scrolled every rule away keeps the input box, so an unsent draft can show as a message.

## Rollback

Revert the T1 commit. The store format does not change, so no data migrates back.

## Context

- Dashboard today: `main.js:27` (`screen` limiter), `:59-60` (the one `InputState`, made before `checking()`), `:148` (read trigger), `:168-183` (`readScreen`), `:310-325` (`ask`, `hc(["send", terminal, prompt])` at `:317`), `:357-396` (`agentCard`; extra collapsed `max_h(96)` at `:385`); `cards.js:39-52` (`askPrompt`, `askUpdate`), `:14-15` (`WAITING`, `NO_AGENT`); `live.js:4`, `:10-21` (`lastLine`).
- Tests: `dg-dashboard/tests/cards.test.mjs:46-69` (the `askUpdate` cases: exact `(address, prompt)` arguments, refusal, null address, failed start).
- Host: `~/.config/herdr-app/herdr.d.ts:17` (`hc(args)`), `:180-207` (`AgentInfo.app`, `seq`, `address`); `gpui-kit.d.ts:21457-21504` (`InputState`: `value`, `set_value`, `on("submit" | "focus" | "blur" | …)`, `Input.new`), explorer-1.
- Screen parsing elsewhere: `dg-inbox/mods/dg-inbox/asks.js:8` (rules), `:106-118` (`lastMessage`), `:197` (`SUPPORTED_APPS`), explorer-3; dg-inbox does not parse user lines.
- Input pools and lazy inputs: `dg-inbox/mods/dg-inbox/main.js:45-47`, `dg-changes/mods/dg-changes/main.js:318-336`, `dg-settings/mods/dg-settings/main.js:336-342` (explorer-1 follow-up).
- Pins: explorer-2 (plan-dashboard-v2 checks 5 and 10; plan-rail-git-tabs check 5; other plans name the Dashboard in prose only).
- Planner tier strong (opus/high): no consultant (planner rules). Explorers: 3, follow-ups: 1.

## Task detail

### T1 Chat parser, dash-safe send, conversation and composer, docs
- `chat.js` per D2 (pure, no `herdr`/`gpui` import, header comment as `live.js:1-2`).
- `cards.js` per D6; header comment and the `askUpdate` comment updated.
- `main.js` per D1, D3-D6: import `parseChat`, `lastResponse` from `./chat.js` and `sendMessage`, `sendArgs` from `./cards.js`; constants `HISTORY_LINES = 300`, `MAX_COMPOSERS = 8`; file header comment names the conversation and the composer. Keep every string plan-dashboard-v2 check 10 pins (Prerequisites).
- `README.md`: line 5 and `:41` say an expanded card shows the conversation and a message box, a collapsed card the last answer (else the Markdown answer); a Usage bullet: type in the box, Enter sends with `hc send`, never forced (waiting agent: nothing typed, "Agent is waiting for you"), at most 8 cards with a box at once; keep `page tab` and `ctrl-space 6`.
- `RECIPE.md`: the agent card section (`:13-19`) gains the conversation, the composer and the collapsed last answer; `:29` the read is `hc read --lines 300 <address>` and feeds `lastLine` and `parseChat`; `:32` the send goes through `sendArgs` (`--` before the text); Built from lists `chat.js` (`parseChat`, `lastResponse`) and the new `cards.js` exports; Tests names `chat.test.mjs`; Imports note says the pool of 8 `InputState`s is made in `init` before the `checking()` return; Watch out adds the 300-line read and the free-text send.

## Tests

- T1 `chat.test.mjs` (fixtures written in the test, no captured screen): (1) a screen with a `❯ fix the bug` line plus a two-space continuation, a `● Read(src/a.js)` line with `  ⎿  Read 10 lines`, a `● Done. Two files changed.` answer with a continuation and a blank line inside, a `✻ Worked for 3s` line, then a rule, `❯ unsent draft`, a rule and a footer: messages `you`, `tool` (`Read(src/a.js)`), `agent` (two lines), nothing from the status line; (2) the same screen: no message holds `unsent draft`; (3) a `you` block followed by `  ⎿  4 skills available`, a blank and `  Listed 1 directory`: the `you` text has neither; (4) a screen of plain shell lines: `messages` empty, `tail` = its last 40 lines; edge: empty string gives `{ messages: [], tail: "" }`; (5) `lastResponse` picks the last `agent`, skips a later `you` and `tool`, `[]` gives `""`. Edge: 35 messages keep the last 30; a 5000-character answer is cut to 4000 with `…`. `cards.test.mjs`: `sendMessage` sends `("t1", "hi")` once for `"  hi  "`, blank sends nothing and returns `{ ok: false, error: null }`; refusal gives `WAITING`, null address `NO_AGENT`, a throw its message; `sendArgs("t1", "--force x")` equals `["send", "t1", "--", "--force x"]`. Existing 26 tests unchanged and passing.

## Manual steps

Validated by build/tests only, NOT tested live. The person checks:
1. Dashboard with a Claude Code agent that has answered: collapsed card shows its last answer (cut); expand: your messages, its answers and tool lines in order, no draft from its input box; dark and light theme.
2. Type a message in the expanded card's box, press Enter: the agent receives it, the box clears, the conversation shows the new turn within a few seconds; Esc clears the box.
3. With the agent in a permission dialog or question: Enter types nothing, the card says "Agent is waiting for you", the text stays.
4. Send `--force hello`: the agent receives the text `--force hello`.
5. A non-Claude agent, if any: expanded shows its screen lines, collapsed its Markdown answer as before. Expand nine cards: the ninth says "Collapse another card to message this one".

## Todo

- [x] T1 Chat parser, dash-safe send, conversation and composer, docs (V1, V2, V3, V4)
- [-] Manual 1 Conversation and last answer (superseded by plan-dashboard-chat-ui)
- [-] Manual 2 Send with Enter (superseded by plan-dashboard-chat-ui)
- [-] Manual 3 Waiting agent gets nothing (superseded by plan-dashboard-chat-ui)
- [-] Manual 4 Leading dash sent as text (superseded by plan-dashboard-chat-ui)
- [-] Manual 5 Other agents and the pool limit (superseded by plan-dashboard-chat-ui)

## As built

Superseded by plan-dashboard-chat-ui: the cards view is replaced by a chat layout; archived without a live check.

## Baseline
```text
0952ab11a001a1f9f025dd0f7f93a1fd184c721a
?? docs/tasks/plan-dashboard-chat.md
```
