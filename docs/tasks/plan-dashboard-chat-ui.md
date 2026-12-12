# Plan: Dashboard becomes a chat app: projects on the left, a chat thread on the right

Status: draft, waiting for approval.

## Goal

Dashboard looks like a messaging app: projects on the left (agents, last message, time in the current state, unread count), the selected agent's chat on the right with bubbles and a message box. No wrapper prompt or answer file; nothing is typed into an agent waiting for you.

## Approach

The cards grid becomes a split view. The screen reading, message parser and safe send from the last change stay. New pure helpers group agents by project, count unread answers and fold tool lines.

```mermaid
flowchart LR
  R["hc read (each agent)"] --> P["parseChat"] --> S["Sidebar: projects, agents, preview, unread"]
  P --> T["Thread: bubbles, folded tool lines"]
  I["Message box"] --> M["sendMessage (never forced)"] --> H["hc send"]
```

- A project's agents are indented rows under it; tabs above the thread were rejected.
- Projects sort by their most urgent agent, as the cards did; sorting by latest message was rejected.
- Unread = answers after the last one you saw, saved per agent; Herdr's "finished while away" state was rejected.
- One message box, made at start, with a draft per thread; the pool of 8 goes.
- The request, Ask update, answer file and side cards go; the summary strip stays.
- The open thread is re-read every 2 s at most, the others every 10 s as before.

## Steps

- T1 Archive the earlier chat plan; relax plan-dashboard-v2's cards checks
- T2 Chat layout: model, view, tests and docs

## Tests

- V1 Model tests pass: projects, unread, seen, store cleanup, folded tools, safe send.
- V2 Herdr's check passes; one box and one scroll handle made at start; wrapper prompt and answer file gone.
- V3 Other open plans' Dashboard checks still pass.
- V4 READMEs and RECIPE describe the chat layout, without Ask update.
- V5 The earlier chat plan is archived as superseded; plan-dashboard-v2 no longer checks the grid.
- Manual: sidebar rows, previews, times, badges.
- Manual: bubbles, Markdown, folded tool lines, scroll to newest.
- Manual: Enter sends; drafts kept per thread.
- Manual: a waiting agent gets nothing typed.
- Manual: `--force hello` arrives as text.
- Manual: unread clears on open and survives a restart.
- Manual: a non-Claude agent shows its screen lines.

## Risks

- Bubbles approximate Markdown: the screen holds Claude Code's drawn text.
- Unread compares answer texts; repeats count once, a scrolled-off seen answer counts 1.
- One extra `hc read` every 2 s for the open thread while it changes.

## Open questions

- Gate Z3: plan-rail-git-tabs T5 also edits dg-dashboard/README.md :5, :10 and RECIPE.md :3, :7, the lines this plan rewrites. Which lands first? Default: this plan's T2 re-reads both files at its start and rewrites only what it owns; rail-git-tabs T5 runs after and re-reads too.
- Drop the side cards (Inbox, Tasks, Pull requests, Usage)? Default: yes, their counts stay on the strip.
- Add an "Open terminal" button for a waiting agent? Default: no.
- Remember the selected thread across restarts? Default: no, the most urgent agent opens.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; Dashboard = the `dg-dashboard` mod, the `dashboard` page view of dg-nav; `hc` = Herdr's CLI (`hc read --lines N <address>` prints the screen plus N history lines; `hc send <address> -- <text>` pastes text and presses Enter, refusing an agent that is blocked unless `--force`); card = one entry of the store `dashboard.json`, following one agent by space and label; bound = `[{card, agent}]` pairs from `bindCards`; project = a Herdr space with at least one bound agent; thread = the right pane for the selected card; seen = the first 200 characters of the last agent message the person saw on a card; live entry = the per-card object in `this.live` of `main.js` (`{status, seq, readAt, reading, line, chat}`); message = `{role: "you" | "agent" | "tool", text}` from `parseChat`; item = one entry of `chatItems` (a you or agent message, or a group of consecutive tool lines); tail = the last 40 screen lines above the input box; strip = the summary chips under the header; side cards = the Inbox, Tasks, Pull requests and Usage cards after the agent cards; extra = the Markdown an agent wrote to `cards/<id>.md` on Ask update; Ask update = the button that sent `askPrompt` (the wrapper prompt) to the agent; pool = the 8 `InputState`s of `main.js:67-71`; `InputState`/`Input`/`TextView`/`ScrollHandle` = gpui-base widgets (`gpui-kit.d.ts:21402-21413`, `:21500`, `:20786-20797`); `herdr-app check <dir>` = Herdr's mod validator; `verify_plan.py` = plan-tasks' check runner; plan-dashboard-v2, plan-rail-git-tabs = open plans in `docs/tasks/`; plan-dashboard-chat = the plan for commit `e6f0d07` (conversation and message box on cards).

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main`. Commit on `main` as recent history does, one commit per task. Only `dg-dashboard`, the root `README.md` row and blurb, and the plan files named in T1 and T3 change.

- `dg-dashboard/mods/dg-dashboard/cards.js:1-60` (header comment, constants, `setRequest`, `markAsked`, `gridColumns`, `askPrompt`, `askUpdate` removed; `sendArgs`, `sendMessage` kept as is), `:69-82` (`cleanSaved`: `seen` in, `request`/`expanded`/`askedAt` out), `:128-135` (new card shape), `:162-178` (`layoutRows`, `toggleExpanded` removed), plus the new `groupProjects`, `SEEN_CHARS`, `seenKey`, `unreadCount`, `markSeen`. Behaviour change: yes.
- `dg-dashboard/mods/dg-dashboard/chat.js`: new export `chatItems` appended after `:64`. `parseChat` and `lastResponse` are unchanged. Behaviour change: no (addition).
- `dg-dashboard/mods/dg-dashboard/main.js:1-544`: render and state rewritten (split view). Reads (`poll`, `readScreen`, `readDiff`), the store I/O (`load`, `queueSave`, `write`) and `model`'s strip data are kept. Behaviour change: yes.
- `dg-dashboard/tests/cards.test.mjs:14-69`, `:138-164`: the tests of the removed exports go, and so do the removed names in the import at lines 4-6 and `request: DEFAULT_REQUEST` in the `card1` (line 10) and `saved` (line 91) fixtures; the `parseStore`/`bindCards` assertions change to the new card shape under the same names; new cases are appended. `dg-dashboard/tests/chat.test.mjs`: one case appended after `:48`.
- Docs (behaviour change: no): `dg-dashboard/README.md:3`, `:5` (the sentence from "Each card follows"), `:11`, `:38-47`, `:52-54`; `dg-dashboard/RECIPE.md:1-71` rewritten; `README.md:29`, `:72`.
- `docs/tasks/plan-dashboard-chat.md:3`, `:161-168` then moved to `docs/tasks/archive/2026-12-dashboard-chat.md`; `docs/tasks/plan-dashboard-v2.md:108` (`V5`), `:113` (`V10`), `:262-269` (one As built line).
- Not touched: `live.js` (`prRows` stays, now unused by the view), `look.js`, `exec-limit.js`, `dashboard.svg`, `mod.json`, `tests/live.test.mjs`, other mods.

Prerequisites: HEAD `e6f0d07` (`git rev-parse --short HEAD`, 2026-12-12). Every owned path is clean in git status (unrelated edits elsewhere are fine). Tools: `bun` 1.3.11, `herdr-app`, `rg` 15.1.0, `awk`, `git`; `hc` for the manual steps. Baseline on 2026-12-12 at `e6f0d07` (planner run): `bun test dg-dashboard/tests` gave 34 pass, 0 fail, and `herdr-app check dg-dashboard/mods/dg-dashboard` gave "check passed". plan-dashboard-chat's checks `V1`-`V4` all pass at `e6f0d07`. Open plans that name owned paths: plan-dashboard-chat. Its checks `V1`-`V4` pin the pool, `askUpdate`-free sends and the docs. T1 archives it. plan-dashboard-v2: `V5` pins the test names in `cards.test.mjs` and `live.test.mjs`, including `layoutRows:` and `toggleExpanded:`, and no `herdr`/`gpui` import in `cards.js` or `live.js`. `V10` pins these strings in `main.js`: `TextView.markdown(`, `layoutRows(`, `["read", `, `"--shortstat"`, `exec as hostExec`, `this.offSleep = exec.useSleep(`, `dashboard.json`, the `header(` line, `bindCards(`, `orderCards(`, and seven `shared("<key>")` reads including `agents.alerts`. It also pins `page tab` in `dg-dashboard/README.md` and `tasks.runs` and `dashboard.json` in `RECIPE.md`. T1 drops only the `layoutRows`, `toggleExpanded` and `agents.alerts` pins. plan-rail-git-tabs. Its `V5` pins `page tab` and `ctrl-space 6` in `dg-dashboard/README.md`, forbids `ctrl-space 9`, and runs `bun test dg-dashboard/tests`. Other open plans own or pin other lines of the root `README.md` (none of their checks pins lines 29 or 72: planner `rg` of their verify blocks for `Ask update|page of cards|card per agent`, 2026-12-12): plan-browser-via-main-pc (the Browser of the main PC section), plan-machine-follow and plan-settings-rework (`## Remote machines`, Native settings, install lines), plan-powertools-learnings and plan-quick-open-files-tab (search and `Go to file` lines), plan-project-search (no `dg-project-search`), plan-rail-git-tabs (`Spaces, Files, Git, Tasks and Inbox`), plan-rail-layout-defaults (`dg-workbench-layout-rail`). plan-dashboard-v2 also owns `dg-dashboard/README.md` (covered above).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Archive plan-dashboard-chat as superseded; narrow plan-dashboard-v2 checks 5 and 10 | low | cheap | Delete `docs/tasks/plan-dashboard-chat.md`; Create `docs/tasks/archive/2026-12-dashboard-chat.md`; Modify `docs/tasks/plan-dashboard-v2.md` | - | 1 | V5 |
| T2 Chat layout: model, view, tests, docs | high | mid | Modify `dg-dashboard/mods/dg-dashboard/cards.js`; Modify `dg-dashboard/mods/dg-dashboard/chat.js`; Modify `dg-dashboard/mods/dg-dashboard/main.js`; Modify `dg-dashboard/tests/cards.test.mjs`; Modify `dg-dashboard/tests/chat.test.mjs`; Modify `dg-dashboard/README.md`; Modify `dg-dashboard/RECIPE.md`; Modify `README.md` | T1 | 2 | V1, V2, V3, V4 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-dashboard-chat-ui.md` | T1, T2 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-dashboard-chat-ui.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: T=dg-dashboard/tests; D=dg-dashboard/mods/dg-dashboard; bun test $T && rg -q 'test\("groupProjects: one project per space in urgency order; its agents in urgency order' $T/cards.test.mjs && rg -q 'test\("unreadCount: agent messages after the seen one; null seen is 0; empty seen counts all; a seen text no longer on screen is 1' $T/cards.test.mjs && rg -q 'test\("markSeen: keeps the first 200 characters, leaves the other cards and updatedAt alone' $T/cards.test.mjs && rg -q 'test\("parseStore: request, expanded and askedAt are dropped; seen is kept' $T/cards.test.mjs && rg -q 'test\("chatItems: consecutive tool messages become one group; you and agent messages stay apart' $T/chat.test.mjs && rg -q 'test\("sendMessage: a refusal is Agent is waiting for you; a null address is No agent' $T/cards.test.mjs && rg -q 'test\("sendArgs: the text goes after -- so a leading dash is never a flag' $T/cards.test.mjs && ! rg -q 'askPrompt|askUpdate|setRequest|markAsked|layoutRows|toggleExpanded|gridColumns|DEFAULT_REQUEST|NO_ANSWER' $D/main.js $D/cards.js $D/chat.js $T && ! rg -q 'from "(herdr|gpui-kit|gpui-base)"' $D/chat.js $D/cards.js
V2: D=dg-dashboard/mods/dg-dashboard; C=$(rg -n -m1 'if \(checking\(\)\) return;' $D/main.js | cut -d: -f1); herdr-app check $D 2>&1 | grep -q 'check passed' && test "$(rg -c 'InputState\.new\(' $D/main.js)" = 1 && test "$(rg -c 'ScrollHandle\.new\(' $D/main.js)" = 1 && test "$(rg -n -m1 'InputState\.new\(' $D/main.js | cut -d: -f1)" -lt "$C" && test "$(rg -n -m1 'ScrollHandle\.new\(' $D/main.js | cut -d: -f1)" -lt "$C" && rg -q 'track_scroll\(this\.threadScroll\)' $D/main.js && rg -q 'scroll_to_item\(' $D/main.js && rg -q 'const SIDEBAR_W = 280;' $D/main.js && rg -q 'const SELECTED_MS = 2_000;' $D/main.js && rg -qF '["read", "--lines", String(HISTORY_LINES), agent.address]' $D/main.js && for f in 'groupProjects(' 'unreadCount(' 'markSeen(' 'chatItems(' 'parseChat(' 'lastResponse(' 'sendMessage(' 'hc(sendArgs(' 'TextView.markdown(' '.selectable(true)' 'WAITING'; do rg -qF "$f" $D/main.js || exit 1; done && ! rg -q 'watchFolder|bodyPath|cardsDir|MAX_COMPOSERS|this\.pool|Ask update|Write the answer|agents\.alerts|unlink' $D/main.js && ! rg -qF '"--force"' $D/main.js $D/cards.js $D/chat.js
V3: for p in plan-dashboard-v2:V5 plan-dashboard-v2:V10 plan-rail-git-tabs:V5; do f=docs/tasks/${p%%:*}.md; id=${p#*:}; test -f $f || continue; l=$(awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' $f | rg "^$id: "); test -n "$l" || exit 1; bash -c "${l#*: }" >/dev/null 2>&1 </dev/null || { echo "pin failed: $p"; exit 1; }; done
V4: R=dg-dashboard/README.md; C=dg-dashboard/RECIPE.md; rg -qi 'project' $R && rg -qi 'unread' $R && rg -qF 'Agent is waiting for you' $R && rg -qi 'page tab' $R && rg -qF 'ctrl-space 6' $R && ! rg -q 'Ask update|cards/<id>\.md|[Ss]ide cards' $R && for w in groupProjects unreadCount markSeen chatItems SIDEBAR_W SELECTED_MS ScrollHandle tasks.runs dashboard.json; do rg -qF "$w" $C || exit 1; done && ! rg -q 'askPrompt|layoutRows|Ask update|agents\.alerts|MAX_COMPOSERS' $C && ! rg -q 'Ask update' README.md && rg -q 'dg-dashboard' README.md
V5: A=docs/tasks/archive/2026-12-dashboard-chat.md; V=docs/tasks/plan-dashboard-v2.md; test -f $A && test ! -e docs/tasks/plan-dashboard-chat.md && rg -q '^Status: superseded by plan-dashboard-chat-ui' $A && ! rg -q '^\s*[-*] \[ \]' $A && ! awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' $V | rg -q 'layoutRows|toggleExpanded|agents\.alerts' && awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' $V | rg -q '^V5: bun test dg-dashboard/tests' && awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' $V | rg -q '^V10: ' && rg -q 'plan-dashboard-chat-ui' $V
```

The session runs each check with `bash -c` from the repo root. V3 skips any plan that has been archived since. V5 reads files that T1 writes, and V3 reads plan-dashboard-v2's `V5`/`V10` lines as T1 changed them, which is why T2 depends on T1.

## Decisions

1. **D1 Layout.** From top to bottom: `header(...)` (kept as is, with the subtitle `N agents · M projects`), the strip (kept), the error line (kept), then the body. With no bound agent, the body is the current empty state. Otherwise it is an `h_flex` holding the sidebar (`SIDEBAR_W = 280` px, `flex_none`, scrolls, right border) and the thread (`flex_1`). The side cards, the request line, Ask update, the extra, the composer strip and the cards folder watch are all removed.
2. **D2 Projects (`groupProjects(bound)`, pure, in `cards.js`).**
   - Input is `bound` in `orderCards` order. The output is `[{space, name, agents, latest}]`, in the order each space first appears.
   - `name` is `card.spaceName || space`. `agents` are that space's bound pairs, in input order. `latest` is the pair with the largest finite `agent.since`; on a tie, or when none is finite, it is the first pair.
   - A project row shows: a 32 px round avatar with the first letter of `name` uppercased; an 8 px status dot coloured by `agents[0].agent.status`; `name`; the time in the current state, `span(latest.agent.since)` (can differ from the preview's time); a preview; and the summed unread badge.
   - The preview is the first line of `lastResponse(latest's chat)`. If that is empty, it is the live entry's `line`. If that is also empty, it is `STATE_LABEL[status]`.
   - A project with 2 or more agents shows one indented row per agent (dot, `label || "agent"`, time, badge).
   - Clicking a project row selects `agents[0]`. Clicking an agent row selects that agent.
   - The selected row gets the `t.selected` background (as `dg-agents/mods/dg-agents/main.js:370`); the others get the `t.hover` background on hover. In a project with one agent the project row is the selected one; in a project with several, the agent row is.
3. **D3 Selection.** `this.selected` is a card id, kept in memory only. On each tick, if it is not bound, it becomes the first project's first agent (or `null` when there is none). Every selection change (a click, a tick re-selection, the first selection at start) goes through `select(id, cx)`, which saves the box's text in `this.drafts` under the old id, loads the new id's draft (or `""`), sets the new card's `l.status = null` so its screen is read at once, and clears `this.scrollKey`.
4. **D4 Unread (`SEEN_CHARS = 200`, `seenKey`, `unreadCount`, `markSeen`, pure, in `cards.js`).**
   - A card gains `seen: string | null`. A new card has `null`.
   - `seenKey(t)` is `String(t ?? "").slice(0, 200)`.
   - `unreadCount(messages, seen)` works like this:
     - `seen == null` gives 0.
     - Otherwise it takes the agent messages' `seenKey(text)` list; an empty list gives 0.
     - If `seen === ""` it returns `length`.
     - Otherwise it finds `i`, the last index whose key equals `seenKey(seen)` or starts with it (a partial text seen while streaming). If `i >= 0` it returns `length - 1 - i`. Otherwise it returns 1.
   - `markSeen(cards, id, text)` returns the same array when that card's `seen` already equals `seenKey(text)`. Otherwise it returns a new array where only that card has `seen` changed; `updatedAt` stays untouched.
   - In `tick`, once a card has a parsed chat, it is marked seen in two cases. When `seen` is `null` and the agent status is not `working`, it gets `lastResponse(chat)` (the baseline, so nothing is unread at first; while the agent is working no baseline is taken, so `seen` stays null and the count is 0, since a streaming answer is partial). When `isShown()` (`main.js:99-102`: `shared("nav.view")` has no id or the id of the Dashboard view, the same check as today) and the card is the selected one, it gets the current `lastResponse`. All such marks of one tick are saved in one `queueSave`.
5. **D5 Thread.**
   - The header row (`px(PAD)`, bottom border) holds the status dot, `spaceName · label` (13 px semibold), the meta line (`STATE_LABEL · span(since)`, or `Sending…`, or the last error), and the branch, PR and diff tags: the branch as a `meta` with the git-branch icon; the PR as a tag `#<number>` coloured by `ciColor[pr.ciState]` (else `t.muted`); the diff as `+add −del · N file(s)` in 11 px muted text, only when files > 0 (as on the cards, `main.js:446-449`).
   - The banner is one line of 12 px text, coloured `t.ansi3`. It shows when `agent.status === "blocked"` (text `WAITING` + `" — answer it in its terminal"`) or when the last send failed (that error, coloured `t.ansi1`).
   - The messages area is `v_flex().id("dash-thread").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.threadScroll).px(PAD).py(10).gap(8)`. Its direct children are the `chatItems(chat.messages)` items:
     - `you`: right-aligned (`h_flex().w_full().justify_end()`) bubble on `t.selected`, plain text with one div per line, 12.5 px.
     - `agent`: left-aligned bubble on `t.raised` with a `t.border` border, `TextView.markdown("md-<cardId>-<index>", text).selectable(true)`, 12.5 px.
     - `tools`: one dim 11 px monospace line, `▸ N tool call(s) · <first line>`, truncated. Clicking it toggles the key `<cardId>\0<first line>` in the in-memory `this.openTools`. When open it shows `▾` and then one line per tool call.
   - Bubbles have `max_w(max(240, floor((width - SIDEBAR_W - 2*PAD) * 0.8)))` and a `s.r(12)` radius.
   - With no message, the only child is the tail, drawn as today (`main.js:416`): one 11.5 px dim monospace div per line of the tail (an empty line is a space).
   - Stick to the end: in `render`, `key = selected + "\0" + items.length + "\0" + (last item text length)`. When `key !== this.scrollKey`, the handle scrolls if the selection changed or the area was at its end (`offset().y + viewport_size().height >= content_size().height - 1`, read from the last layout). It then calls `this.threadScroll.scroll_to_item(childCount - 1)` and stores the key. `childCount` is the number of direct children the thread renders: one per item, or 1 when only the tail shows. `width` is `this.width` (`main.js:536`).
   - The composer row (`px(PAD).py(8)`, top border) holds an input field (`Input.new(this.input)`, framed in `t.input`, `t.accent` while sending; Esc clears and blurs) and `button(t, "dash-send", "Send" | "Sending…", send, {kind: "accent", off: sending})`.
6. **D6 Send.** One `InputState`, made in `init` before `checking()` returns (the toolkit cannot make one in render or after an await; this replaces the pool). Its `submit` event and Send both call `send(cx)`, which does what `sendFrom` does today for the selected card (`main.js:364-380`).
   - It calls `sendMessage(address, this.input.value(), (terminal, text) => hc(sendArgs(terminal, text)))`, unchanged and never forced.
   - On `ok`, it clears the box and that card's draft and sets `l.status = null`.
   - On an error, the text stays and the error shows in the banner. The send status is per card: it clears on the next keystroke or send, and never shows on another card's thread.
   - A blocked agent gets nothing typed: `hc send` refuses it and `sendMessage` maps the refusal to `WAITING`, the existing tested guard. There is no extra pre-check.
7. **D7 Reads.** Today `poll` reads a screen when the agent's status changed, or its `seq` changed and the last read is 10 s old; a folder's diff is read when a bound agent's status changed or the last diff is 30 s old. `poll` is unchanged, except that the time between reads on a `seq` change is `SELECTED_MS = 2_000` for the selected card and `SCREEN_MS` (10 s) for the others. Every bound agent is still read, because the sidebar needs its preview and unread count. `HISTORY_LINES` stays 300.
8. **D8 Store.**
   - The file `dashboard.json` and `STORE_VERSION = 2` stay. A card is `{id, space, spaceName, label, seen, updatedAt}`. `parseStore` drops `request`, `expanded` and `askedAt`, so old files still load. The v1 migration keeps `id` and `space`.
   - `start` only loads: no `cards` folder is made, watched or cleaned, and dropped cards no longer unlink a body.
   - The old `cards/` folder is left on disk. The README says it can be deleted.
   - `model(now)` returns only `{summary}`, so `agents.alerts` is no longer read.
9. **D9 Plans.** plan-dashboard-chat is implemented (`e6f0d07`; its checks `V1`-`V4` pass there, planner run on 2026-12-12) and its UI is replaced here, so T1 archives it as superseded. plan-dashboard-v2 stays open for its Tasks and Inbox manual checks. T1 drops only its pins on the removed grid (`layoutRows`, `toggleExpanded`) and on the side cards (`agents.alerts`).

## Alternatives considered

- **Agents as tabs above the thread:** rejected. It adds a second navigation row and hides the other agents' unread counts. Sub-rows show everything in one list.
- **Order projects by recency:** rejected. A blocked agent would drop down the list, and urgency order is the Dashboard's tested rule (`orderCards`).
- **Unread = Herdr's `done` status:** rejected. Viewing the thread here does not clear it (`herdr.d.ts:188-189`: it clears only when the terminal is looked at), and it has no count.
- **Keep the pool of 8 boxes:** rejected. Only one thread is shown at a time, so one box plus per-card drafts is enough.
- **`TextareaState` (multi-line) composer:** rejected. Enter would insert a newline (`gpui-kit.d.ts:21551-21570`), and `hc send` sends one message. The one-line `Input` stays as today.
- **Virtual list with `scroll_to_bottom`:** rejected. It is built for long uniform lists, and the parser keeps at most 30 messages (`chat.js:6`). `ScrollHandle.scroll_to_item` works on a plain scroll area (`gpui-kit.d.ts:21403-21407`).
- **Read agent session files instead of the screen:** rejected by the person. The screen read (`hc read`) stays.
- **Keep the wrapper prompt and answer file:** rejected by the person.
- **Archive plan-dashboard-v2 too:** rejected. It still has open manual boxes for Tasks and Inbox (`plan-dashboard-v2.md:254-258`).

## Non-goals

- Starting agents or new projects from the Dashboard.
- Markers for codex or pi screens (they show the tail, as today).
- Clicking the strip chips, and an "Open terminal" button (see Open questions).
- Deleting the old `cards/` folder.

## Risks

- **Lossy Markdown.** Claude Code draws Markdown in the terminal: code fences and `#` marks are gone, and lines are hard-wrapped. `TextView.markdown` joins the wrapped lines into paragraphs, which helps, but lists and code may look plain [UNVERIFIED: Manual 2].
- **Unread is a text heuristic** (D4). Two identical answers in a row count once. A seen answer that scrolled out of the 300-line history counts as 1.
- **The scroll position is read in render** from the last layout's values. The typings say to read it "in an event handler or a task after layout" (`gpui-kit.d.ts:21386`), so following the end may lag by one frame or fail [UNVERIFIED: Manual 2]. The fallback is that a selection change always scrolls.
- **`TextView` ids by message index** can shift as old messages scroll off. If the toolkit caches by id, a bubble could show stale text [UNVERIFIED: Manual 2].
- **Cost.** One `hc read` every 2 s for the selected agent while it changes and the view is shown. This has not been measured [UNVERIFIED: Manual 3].

## Rollback

Revert the T2 commit (the view, model, tests and docs come back as at `e6f0d07`), then the T1 commit (the plan moves back out of the archive and the v2 pins come back). The store stays readable both ways: a version 2 store written by the new code just has no `request` field, and the old code then falls back to its default request.

## Context

- The cards view: `dg-dashboard/mods/dg-dashboard/main.js:52-90` (init, pool `:67-71`), `:124-141` (tick), `:169-217` (poll, readScreen), `:236-264` (start, watch loop), `:346-380` (ask, sendFrom), `:382-543` (render).
- Model and send: `cards.js:39-60` (`askPrompt`, `sendArgs`, `sendMessage`, `askUpdate`), `:69-82` (`cleanSaved`), `:109-160` (`bindCards`, `orderCards`), `:162-178` (`layoutRows`, `toggleExpanded`).
- Parser: `chat.js:20-57` (`parseChat`, at most 30 messages), `:60-64` (`lastResponse`).
- Toolkit: `gpui-kit.d.ts:21402-21413` (`ScrollHandle`: `scroll_to_item`, create in init), `:21386-21398` (`ScrollPosition`), `:21500` (`InputState.new` options: placeholder, value), `:21551-21570` (`TextareaState`), `:20786` (`selectable`), `:20797` (`markdown(id, text)`), `:1083` (`track_scroll`).
- Host: `~/.config/herdr-app/herdr.d.ts:104` (`Status`), `:180-210` (`AgentInfo`: `since`, `seq`, `space_name`, `pane_name`, `app`), `:134-160` (`SpaceInfo`).
- Patterns: `dg-agents/mods/dg-agents/main.js:370` (selected row on `t.selected`), `dg-skills/mods/dg-skills/main.js:116`, `:711`, `:740` (a `ScrollHandle` made in init, `scroll_to_item`, `track_scroll`), `dg-tasks/mods/dg-tasks/editor.js:452-455` (a fixed-width side panel next to a `flex_1` scroller).
- Docs: `dg-dashboard/README.md:3-57`, `dg-dashboard/RECIPE.md:1-71`, `README.md:29`, `:72`.
- Pins: `docs/tasks/plan-dashboard-v2.md:108` (`V5`), `:113` (`V10`); `docs/tasks/plan-rail-git-tabs.md:99` (`V5`); `docs/tasks/plan-dashboard-chat.md:72-76` (`V1`-`V4`).
- Lessons: `docs/tasks/lessons.md` (click handlers take `(_e, cx)`; `herdr-app check` never clicks, so clicks are checked live).
- Consultants: none. The planner runs on strong (opus/high), so per the planner rules plan-review gives the second read.

## Task detail

### T1 Archive plan-dashboard-chat; narrow plan-dashboard-v2 (low, cheap)

1. In `docs/tasks/plan-dashboard-chat.md`:
   - Replace line 3 with `Status: superseded by plan-dashboard-chat-ui (2026-12-12): implemented in e6f0d07, checks V1-V4 passed there (planner run); its manual checks moved to plan-dashboard-chat-ui.`
   - In `## Todo`, change `- [ ] T1` to `- [x] T1`, and change each `- [ ] Manual N <text>` to `- [-] Manual N <text> (superseded by plan-dashboard-chat-ui)`.
   - Under `## As built` add `Superseded by plan-dashboard-chat-ui: the cards view is replaced by a chat layout; archived without a live check.`

Deviations (T2): added `input.on("change")` with a `programmatic` flag so the send error clears on the next keystroke (D6); `markSeenCards()` holds the D4 marking; the thread shows "Reading the screen…" before the first read; `gen`/`watch` fields dropped. T1 left plan-dashboard-v2 V5/V10 to T2, which ran them (pass). Open-question defaults applied (no side cards, no Open terminal button, selection not remembered). Thread/sidebar rendering is validated by build/tests only, NOT tested live.

Planner: opus/high, tokens not reported, explorers 4, follow-ups 0, consult 0, plan-review 0/12/3 (round 2: 3 majors left as text fixes)
2. Run `git mv docs/tasks/plan-dashboard-chat.md docs/tasks/archive/2026-12-dashboard-chat.md`.
3. In `docs/tasks/plan-dashboard-v2.md`:
   - In the `V5:` line, delete exactly ` && rg -q 'test\("layoutRows: an expanded card takes a row of its own' dg-dashboard/tests/cards.test.mjs` and ` && rg -q 'test\("toggleExpanded: adds an id, removes it again and returns a new array' dg-dashboard/tests/cards.test.mjs`.
   - In the `V10:` line, delete exactly ` && rg -q 'layoutRows\(' $D/main.js` and the word ` agents.alerts` from the `for k in …` list.
   - Change nothing else in those lines. Under `Deviations` in `## As built` add `- 2026-12-12: V5 and V10 narrowed by plan-dashboard-chat-ui (the cards grid and side cards became a chat layout): dropped the layoutRows, toggleExpanded and agents.alerts pins.`
4. Run V5, then run plan-dashboard-v2's `V5` and `V10` as now amended. Both must still pass at `e6f0d07`, before T2.

### T2 Chat layout (high, mid)

Follow D1-D8 exactly.
- `cards.js`:
  - Update the header comment and the store line (`cards: [{ id, space, spaceName, label, seen, updatedAt }]`).
  - Remove `MIN_CARD_PX`, `MAX_COLUMNS`, `BODY_LINES`, `DEFAULT_REQUEST`, `NO_ANSWER`, `setRequest`, `markAsked`, `gridColumns`, `askPrompt`, `askUpdate`, `layoutRows`, `toggleExpanded`.
  - Keep `touch` only if it is still used.
  - Add `groupProjects`, `SEEN_CHARS`, `seenKey`, `unreadCount`, `markSeen` (D2, D4) with JSDoc-style one-line comments in the file's voice.
- `chat.js`: append `chatItems(messages)`. It returns `[{kind: "you" | "agent", text} | {kind: "tools", lines: string[]}]`, merging consecutive `tool` messages in order. A non-array gives `[]`.
- `main.js`:
  - Imports: drop `watchFolder`; add `ScrollHandle` from `gpui-base`; import `WAITING` and `STATE_LABEL` from `cards.js` (defined there at `cards.js:14` and `:67`), and the new helpers.
  - Constants: drop `GAP`, `RETRY_MS`, `SIDE_ROWS`, `EXTRA_MAX`, `MAX_COMPOSERS`, `SHOWN_MESSAGES`; add `SIDEBAR_W = 280` and `SELECTED_MS = 2_000`.
  - `init` (before `if (checking()) return;`): `this.input = InputState.new({ placeholder: "Message the agent (Enter sends)" })` with `submit` calling `this.send(cx)`; `this.threadScroll = ScrollHandle.new()`; `this.scrollKey = ""`; `this.selected = null`; `this.drafts = new Map()`; `this.openTools = new Set()`. Keep the store fields; drop `cardsDir`, `extras`, `editing`, `slots`, `pool`.
  - Remove `bodyPath`, `loadExtras`, the watch loop, `lend`, `toggle`, `edit`, `saveRequest`, `cancelEdit`, `ask`, `sendFrom`, the side cards, the grid and the composer strip.
  - Add `select`, `send` and the D2/D4 tick step.
  - V2 counts code text: write `InputState.new(` and `ScrollHandle.new(` once each (not in comments), and no `Ask update`, `unlink` or `agents.alerts` anywhere in `main.js`, comments included.
  - Click handlers take `(_e, cx)` (lessons.md). Clicks inside the composer use `on_mouse_down("left", stop)` as today.
  - Keep the `header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard", subtitle })` call text, `this.offSleep = exec.useSleep(`, `exec as hostExec`, `"--shortstat"`, `bindCards(`, `orderCards(`, `TextView.markdown(`, and the six `shared("<key>")` reads that plan-dashboard-v2's `V10` pins, minus `agents.alerts` (`nav.view`, `tasks.runs`, `prs.count`, `inbox.count`, `usage.data`, `forge.state`; six in all).
- Tests:
  - In `cards.test.mjs`, remove the tests of the removed exports: lines 14, 30, 39, 46, 55, 60, 150 and 157. Also remove the removed names from the import at lines 4-6 and `request: DEFAULT_REQUEST` from the `card1` (line 10) and `saved` (line 91) fixtures.
  - Keep every other test name. Change the assertions of `parseStore: a version 1 store migrates` (expect `{id, space, spaceName: "", label: "", seen: null, updatedAt}`) and of the `bindCards` cases to the new card shape.
  - Append the four V1 cases to `cards.test.mjs` and the `chatItems` case to `chat.test.mjs`.
- Docs:
  - `dg-dashboard/README.md`: the intro, quick start step 3, Usage and Requirements describe the sidebar (its time is time in the current state), the thread, unread, the composer and the `Agent is waiting for you` guard. Keep `page tab` and `ctrl-space 6`. Say the old `cards/` folder can be deleted. Do not write `Ask update`, `cards/<id>.md` or `side cards`.
  - `dg-dashboard/RECIPE.md`: rewrite it for D1-D8 in its current section layout (What you see, Decisions, Built from, Watch out). Keep `tasks.runs` and `dashboard.json`.
  - `README.md:29`: `A chat view of your agents: projects on the left, each agent's conversation and a message box on the right`.
  - `README.md:72`: rewrite the blurb in the same voice, without `Ask update`.

## Tests

- T1: n/a, it is a docs move. V5 checks it, and step 4 re-runs plan-dashboard-v2's `V5` and `V10`.
- T2, `cards.test.mjs`:
  - `groupProjects`: two spaces, three agents. The project order follows the first appearance in urgency order. `latest` is the largest `since`, and with no finite `since` it is the first pair. A space name that is empty falls back to the space id.
  - `unreadCount`: `null` gives 0; `""` with two agent messages gives 2; seen equal to the last gives 0; seen equal to the first of three gives 2; a seen that is not on screen gives 1; tool and you messages are ignored; a seen text that is a prefix of a message (a partial baseline) counts as seen.
  - `markSeen`: a 300-character text is stored as 200 characters; the same text gives the same array; `updatedAt` is unchanged.
  - `parseStore`: an object with request, expanded and askedAt loses them and keeps `seen`; a non-string `seen` gives `null`.
  - The existing `sendMessage`/`sendArgs` cases are kept as is (refusal, null address, blank, `--`).
- T2, `chat.test.mjs`: `chatItems` with you, tool, tool, agent, tool gives you, tools[2], agent, tools[1]. A non-array gives `[]`.

## Manual steps

Validated by build and tests only, NOT tested live. Run these after T2 with at least three agents: two Claude Code agents in one space and one in another.

1. **Sidebar.** Open Dashboard (`ctrl-space 6`). There is one row per project, with an avatar letter, name, time, a preview of the last answer and the most urgent project first. The project with two agents shows two indented agent rows. The selected row is highlighted.
2. **Thread.** Click each row. Your messages are on the right and the agent's on the left. The agent's Markdown is rendered and its text can be selected. Consecutive tool calls show as one `▸ N tool calls` line, which a click opens and closes. The thread opens scrolled to the newest message. A new answer scrolls into view when you were at the end, and does not move the view when you had scrolled up.
3. **Send.** Type a message and press Enter (or click Send). The agent gets it, the box clears, and the thread shows it within about 2 s. Type a draft, switch thread and come back: the draft is still there.
4. **Waiting agent.** Put an agent in a permission dialog. Its thread shows `Agent is waiting for you — answer it in its terminal`. Enter types nothing and the text stays.
5. **Leading dash.** Send `--force hello`. The agent receives the text `--force hello`.
6. **Unread.** While viewing agent A, let agent B answer. B's row and its project show a badge of 1. Opening B clears it. Restart Herdr: the counts are the same as before.
7. **Other agents.** A non-Claude agent, if you have one, shows its screen tail in the thread and its last screen line as the preview. With no agents, the empty state shows.

## Todo

- [ ] T1 Archive plan-dashboard-chat; narrow plan-dashboard-v2 pins (V5)
- [ ] T2 Chat layout: model, view, tests, docs (V1, V2, V3, V4)
- [ ] Manual 1 Sidebar
- [ ] Manual 2 Thread
- [ ] Manual 3 Send
- [ ] Manual 4 Waiting agent
- [ ] Manual 5 Leading dash
- [ ] Manual 6 Unread
- [ ] Manual 7 Other agents

## As built

## Baseline
```text
cb7f04190dab6e39dd3761fdae01e7f132b09c94
?? docs/tasks/plan-dashboard-chat-ui.md
?? docs/tasks/plan-usage-opus-and-powertools.md
```
